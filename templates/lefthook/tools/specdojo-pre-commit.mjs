import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = process.cwd();

export function cleanGitEnvironment() {
  const env = { ...process.env };
  for (const name of [
    "GIT_ALTERNATE_OBJECT_DIRECTORIES",
    "GIT_COMMON_DIR",
    "GIT_DIR",
    "GIT_GRAFT_FILE",
    "GIT_IMPLICIT_WORK_TREE",
    "GIT_INDEX_FILE",
    "GIT_NAMESPACE",
    "GIT_NO_REPLACE_OBJECTS",
    "GIT_OBJECT_DIRECTORY",
    "GIT_PREFIX",
    "GIT_QUARANTINE_PATH",
    "GIT_REPLACE_REF_BASE",
    "GIT_SHALLOW_FILE",
    "GIT_WORK_TREE",
  ]) {
    delete env[name];
  }
  return env;
}

// 道具（node_modules）の置き場。今の作業ツリーに無ければ、共通の .git の親（主の作業ツリー）を使う。
// 作業する場所と検査するファイルは常に今の作業ツリーのままで、道具だけを借りる。
let cachedToolRoot;
export function toolRoot() {
  if (cachedToolRoot !== undefined) return cachedToolRoot;
  cachedToolRoot = repoRoot;
  if (existsSync(join(repoRoot, "node_modules"))) return cachedToolRoot;
  const result = spawnSync("git", ["rev-parse", "--git-common-dir"], {
    cwd: repoRoot,
    env: cleanGitEnvironment(),
    encoding: "utf8",
  });
  if (result.error || result.status !== 0) return cachedToolRoot;
  const mainRoot = dirname(resolve(repoRoot, result.stdout.trim()));
  if (mainRoot !== repoRoot && existsSync(join(mainRoot, "node_modules"))) {
    cachedToolRoot = mainRoot;
  }
  return cachedToolRoot;
}

export function specdojoCli() {
  return join(toolRoot(), "node_modules", "specdojo", "dist", "specdojo.js");
}

export function runNode(entry, args) {
  if (!existsSync(entry)) {
    process.stdout.write(`[specdojo-hook] skipped: ${entry} is unavailable; run npm install.\n`);
    return 0;
  }
  const result = spawnSync(process.execPath, [entry, ...args], {
    cwd: repoRoot,
    env: cleanGitEnvironment(),
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

function stagedFiles() {
  const result = spawnSync("git", ["diff", "--cached", "--name-only", "-z", "--diff-filter=ACMR"], {
    cwd: repoRoot,
    env: cleanGitEnvironment(),
    encoding: "utf8",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    process.stderr.write(result.stderr || "Unable to inspect staged files.\n");
    process.exit(result.status ?? 1);
  }
  return result.stdout
    .split("\0")
    .filter(Boolean)
    .map((file) => file.replaceAll("\\", "/"));
}

export function configuredProjects() {
  const configPath = join(repoRoot, ".specdojo", "specdojo.config.json");
  if (!existsSync(configPath)) return [];
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  if (!config.projects || typeof config.projects !== "object") return [];
  return Object.entries(config.projects).map(([id, project]) => ({ id, project }));
}

function configuredPath(project, key) {
  const relativePath = typeof project[key] === "string" ? project[key].trim() : "";
  if (!relativePath) return undefined;
  const basePath = typeof project.base_path === "string" ? project.base_path.trim() : "";
  return posix
    .normalize(
      basePath
        ? `${basePath.replaceAll("\\", "/")}/${relativePath.replaceAll("\\", "/")}`
        : relativePath.replaceAll("\\", "/"),
    )
    .replace(/^\.\//, "");
}

function isWithin(file, directory) {
  return file === directory || file.startsWith(`${directory}/`);
}

function runSpecDojoForChangedProjects(key, args) {
  const changed = stagedFiles();
  const projects = configuredProjects().filter(({ project }) => {
    const directory = configuredPath(project, key);
    return directory && changed.some((file) => isWithin(file, directory));
  });
  if (projects.length === 0) return 0;
  for (const { id } of projects) {
    const status = runNode(specdojoCli(), [...args, "--project", id]);
    if (status !== 0) return status;
  }
  return 0;
}

function currentBranch() {
  const result = spawnSync("git", ["symbolic-ref", "--short", "-q", "HEAD"], {
    cwd: repoRoot,
    env: cleanGitEnvironment(),
    encoding: "utf8",
  });
  if (result.error || result.status !== 0) return undefined;
  return result.stdout.trim() || undefined;
}

// project の登録簿の専用ブランチ（sync の branches、既定名を含む）の名前を返す。
// sync が有効でない project では空になる。
export function syncBranchNamesOf(id, project) {
  const names = [];
  if (project.sync?.enabled !== true) return names;
  for (const kind of ["register", "exec-events", "routine"]) {
    const configured = project.sync.branches?.[kind]?.branch;
    names.push(
      typeof configured === "string" && configured.trim()
        ? configured.trim()
        : `project/${id}/sync/${kind}`,
    );
  }
  return names;
}

function syncBranchNames() {
  return new Set(configuredProjects().flatMap(({ id, project }) => syncBranchNamesOf(id, project)));
}

// sync を使う project ごとに、専用ブランチの外で個票・イベントを直接変える
// commit を止める。専用ブランチの上では CLI が通す。sync を使わない project では何もしない。
function runRegisterBranchGuard() {
  let projects;
  try {
    projects = configuredProjects().filter(
      ({ id, project }) => syncBranchNamesOf(id, project).length > 0,
    );
  } catch {
    process.stdout.write("[specdojo-hook] skipped register-branch-guard: unreadable config.\n");
    return 0;
  }
  for (const { id } of projects) {
    const status = runNode(specdojoCli(), [
      "register",
      "branch-guard",
      "--project",
      id,
      "--staged",
    ]);
    if (status !== 0) return status;
  }
  return 0;
}

// 設定を読めない場合や detached HEAD では false を返し、検査を今までどおり流す。
function isSyncBranchCommit() {
  try {
    const branch = currentBranch();
    return branch !== undefined && syncBranchNames().has(branch);
  } catch {
    return false;
  }
}

function skipOnSyncBranch(command) {
  if (!isSyncBranchCommit()) return false;
  process.stdout.write(
    `[specdojo-hook] skipped ${command}: the register sync branch is checked by the CLI before commit.\n`,
  );
  return true;
}

function getIgnoreModule() {
  const tryPaths = [
    join(toolRoot(), "node_modules", "markdownlint-cli", "markdownlint.js"),
    join(toolRoot(), "package.json"),
  ];
  for (const candidatePath of tryPaths) {
    if (existsSync(candidatePath)) {
      try {
        const req = createRequire(candidatePath);
        return req("ignore");
      } catch {
        // Continue searching
      }
    }
  }
  return null;
}

function parseSimpleIgnore(content) {
  const rules = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));

  return (file) => {
    const normalized = posix.normalize(file.replaceAll("\\", "/")).replace(/^\.\//, "");
    for (const rule of rules) {
      const isNegated = rule.startsWith("!");
      const pattern = (isNegated ? rule.slice(1) : rule).replace(/^\.\//, "");
      let matches = false;
      if (pattern.endsWith("/")) {
        matches = normalized === pattern.slice(0, -1) || normalized.startsWith(pattern);
      } else {
        matches =
          normalized === pattern ||
          normalized.endsWith(`/${pattern}`) ||
          normalized.startsWith(`${pattern}/`);
      }
      if (matches) {
        return !isNegated;
      }
    }
    return false;
  };
}

function getIgnoreFilter(ignoreFileName) {
  const ignorePath = join(repoRoot, ignoreFileName);
  if (!existsSync(ignorePath)) return () => false;
  const content = readFileSync(ignorePath, "utf8");
  const ignoreFactory = getIgnoreModule();
  if (ignoreFactory) {
    const ig = ignoreFactory().add(content);
    return (file) => ig.ignores(posix.normalize(file.replaceAll("\\", "/")).replace(/^\.\//, ""));
  }
  return parseSimpleIgnore(content);
}

function filterFiles(candidateFiles, ignoreFileName) {
  if (candidateFiles.length === 0) return [];
  const isIgnored = getIgnoreFilter(ignoreFileName);
  return candidateFiles.filter((file) => !isIgnored(file));
}

function isMarkdownFile(file) {
  return /\.(md|markdown)$/i.test(file);
}

function runCommand(command, files) {
  switch (command) {
    case "git-lock-warning":
      // A warning must never block a user's commit, including with an older installed CLI.
      runNode(specdojoCli(), ["git", "--warn-unlocked"]);
      return 0;
    case "prettier": {
      const targetFiles = filterFiles(files, ".prettierignore");
      return targetFiles.length === 0
        ? 0
        : runNode(join(toolRoot(), "node_modules", "prettier", "bin", "prettier.cjs"), [
            "--write",
            "--",
            ...targetFiles,
          ]);
    }
    case "markdownlint": {
      const targetFiles = filterFiles(files.filter(isMarkdownFile), ".markdownlintignore");
      if (targetFiles.length === 0) return 0;
      // docs-lint があれば lint:md と同じ独自の規則（文書サイトの組み立てを止める書き方など）も加える。
      const docsLint = join(
        toolRoot(),
        "node_modules",
        "@specdojo",
        "docs-lint",
        "bin",
        "specdojo-docs-lint.js",
      );
      return existsSync(docsLint)
        ? runNode(docsLint, ["markdownlint", "--", ...targetFiles])
        : runNode(join(toolRoot(), "node_modules", "markdownlint-cli", "markdownlint.js"), [
            "--",
            ...targetFiles,
          ]);
    }
    case "register-build":
      return skipOnSyncBranch(command)
        ? 0
        : runSpecDojoForChangedProjects("project_register_path", ["register", "build"]);
    case "catalog-validate":
      return skipOnSyncBranch(command)
        ? 0
        : runSpecDojoForChangedProjects("catalog_path", ["catalog", "validate"]);
    case "register-branch-guard":
      return runRegisterBranchGuard();
    default:
      process.stderr.write(`Unknown SpecDojo hook command: ${command ?? "(missing)"}\n`);
      return 1;
  }
}

// 直接起動されたかを実パスで比べる（/tmp のようなシンボリックリンク越しでも一致させる）。
export function isEntryPoint(moduleUrl) {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(moduleUrl));
  } catch {
    return false;
  }
}

// specdojo-pre-push.mjs がこのファイルの部品を import するため、直接起動されたときだけ流す。
if (isEntryPoint(import.meta.url)) {
  process.exit(runCommand(process.argv[2], process.argv.slice(3)));
}
