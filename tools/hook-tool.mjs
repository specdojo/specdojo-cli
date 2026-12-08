#!/usr/bin/env node
// pre-commit の Prettier・Mermaid・D2 の検査を、リポジトリの外の同期用 worktree でも動かす入口（PJR-4J1Y）。
// Node 標準だけで動く。親の階層に node_modules が無い linked worktree では、主の作業ツリーの
// 依存を探して各道具へ委譲する。通常の作業ツリーでは今までと同じ依存を使う。
// 使い方: node tools/hook-tool.mjs <prettier|lint-mermaid|lint-d2> [args...]
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const GIT_ENV_NAMES = [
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
];

export function mainWorktreeRoot(root = repoRoot) {
  const env = { ...process.env };
  // hook が export した相対パスに左右されず、この入口を含むリポジトリだけを見る。
  for (const name of GIT_ENV_NAMES) delete env[name];
  const result = spawnSync("git", ["rev-parse", "--git-common-dir"], {
    cwd: root,
    env,
    encoding: "utf8",
  });
  if (result.error || result.status !== 0 || !result.stdout.trim()) return undefined;
  const commonDir = path.resolve(root, result.stdout.trim());
  return path.basename(commonDir) === ".git" ? path.dirname(commonDir) : undefined;
}

// 通常の探し方（この作業ツリーと親の階層）を先に、主の作業ツリーを最後に試す。
export function dependencyRoots(root = repoRoot, mainRoot = mainWorktreeRoot(root)) {
  const roots = [];
  for (let directory = root; ; directory = path.dirname(directory)) {
    roots.push(directory);
    if (path.dirname(directory) === directory) break;
  }
  if (mainRoot && !roots.includes(mainRoot)) roots.push(mainRoot);
  return roots;
}

export function packageBin(packageName, binName, roots = dependencyRoots()) {
  for (const directory of roots) {
    const manifestPath = path.join(directory, "node_modules", packageName, "package.json");
    if (!existsSync(manifestPath)) continue;
    const { bin } = JSON.parse(readFileSync(manifestPath, "utf8"));
    const relativeBin = typeof bin === "string" ? bin : bin?.[binName];
    if (!relativeBin) throw new Error(`${packageName} does not declare the ${binName} command`);
    return path.join(path.dirname(manifestPath), relativeBin);
  }
  throw new Error(`${packageName} is not installed (needed for ${binName})`);
}

function run(args, env = process.env) {
  const result = spawnSync(process.execPath, args, { cwd: process.cwd(), env, stdio: "inherit" });
  if (result.error) {
    console.error(`hook-tool: ${result.error.message}`);
    return 1;
  }
  if (result.signal) {
    console.error(`hook-tool: child process terminated by ${result.signal}`);
    return 1;
  }
  return result.status ?? 1;
}

// 自作の検査は、ESM の解決を主の作業ツリーへ（register）、CJS の require を NODE_PATH で補う。
function runLocalTool(script, args, mainRoot) {
  const env = { ...process.env };
  if (mainRoot && mainRoot !== repoRoot) {
    env.SPECDOJO_FALLBACK_ROOT = mainRoot;
    env.NODE_PATH = [
      path.join(mainRoot, "node_modules"),
      path.join(mainRoot, "packages", "docs-site", "node_modules"),
      path.join(mainRoot, "packages", "docs-lint", "node_modules"),
      process.env.NODE_PATH,
    ]
      .filter(Boolean)
      .join(path.delimiter);
    // 入口から bin、src へと子プロセスをたどるため、--import は NODE_OPTIONS で子孫へ渡す。
    const registerUrl = pathToFileURL(
      path.join(repoRoot, "tools", "hook-tool-fallback-register.mjs"),
    ).href;
    env.NODE_OPTIONS = [process.env.NODE_OPTIONS, `--import ${registerUrl}`]
      .filter(Boolean)
      .join(" ");
  }
  return run([path.join(repoRoot, "tools", script), ...args], env);
}

export function main(argv) {
  const [tool, ...args] = argv;
  try {
    if (tool === "prettier") return run([packageBin("prettier", "prettier"), ...args]);
    if (tool === "lint-mermaid") return runLocalTool("lint-mermaid.mjs", args, mainWorktreeRoot());
    if (tool === "lint-d2") return runLocalTool("lint-d2.mjs", args, mainWorktreeRoot());
  } catch (error) {
    console.error(`hook-tool: ${error.message}`);
    return 1;
  }
  console.error("Usage: node tools/hook-tool.mjs <prettier|lint-mermaid|lint-d2> [args...]");
  return 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
