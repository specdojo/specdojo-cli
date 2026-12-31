// `specdojo project add`: すでにある設定へ project を 1 つ足す。
//
// 書く前に、ID・変更対象のリポジトリの場所・統合先のブランチをすべて確かめ、誤りがあれば何も書かない。
// 書くのは今の作業ツリーの設定と、その配置から導く `.gitignore`・`.gitattributes` だけで、commit と
// push はしない。統合ブランチや作業ツリーの用意は `project prepare` が行う。

import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { applyEdits, modify } from "jsonc-parser";
import { validateProjectId, validateProjectName } from "../init/init.js";
import { initTranslator } from "../init/messages/index.js";
import { defaultProjectEntry } from "../init/project-files.js";
import { comparableRealPath } from "../shared/comparable-path.js";
import { gitProbe } from "../shared/git.js";
import { decidedTimeZone, detectHostTimeZone } from "../shared/host-time-zone.js";
import { repositoryIdentityRoot } from "../shared/local-config.js";
import { sharedTranslator } from "../shared/messages/index.js";
import {
  defaultWorktreeBase,
  getOutputLocale,
  loadConfig,
  projectGitignoreLayout,
  readConfigUnvalidated,
  resolveExternalProjectRoot,
  resolveRepoRoot,
  validateExternalProjects,
  validateProjectRepos,
  type SpecDojoConfig,
  type SpecDojoProjectConfig,
  type SpecDojoRepoConfig,
} from "../shared/specdojo-config.js";
import {
  ensureGitattributes,
  formatGitattributesReport,
} from "../shared/specdojo-gitattributes.js";
import {
  ensureGitignore,
  formatGitignoreReport,
  gitignorePatternsForLayouts,
} from "../shared/specdojo-gitignore.js";
import { projectTranslator, type ProjectTranslator } from "./messages/index.js";

const CONFIG_RELATIVE_PATH = ".specdojo/specdojo.config.json";

export type ProjectAddOptions = {
  project: string;
  name: string;
  /** `<name>=<path>`。`path` は SpecDojo のルートからの相対。 */
  repo?: readonly string[];
  /** `<name>=<branch>`。 */
  repoBranch?: readonly string[];
  /** `--sync [remote]` で true かリモートの名前、`--no-sync` で false。省けば書かない（未決定）。 */
  sync?: boolean | string;
  dryRun?: boolean;
};

export type ProjectAddPlan = {
  configPath: string;
  config: SpecDojoConfig;
  entry: SpecDojoProjectConfig;
  /** 書き換えた後の設定ファイルの内容。足した project のほかは元の書き方を残す。 */
  content: string;
  warnings: string[];
  notes: string[];
};

/** `<name>=<value>` の並びを読む。値に `=` があってもよいよう、最初の `=` で分ける。 */
function parsePairs(
  values: readonly string[],
  option: "--repo" | "--repo-branch",
  t: ProjectTranslator,
): Map<string, string> {
  const pairs = new Map<string, string>();
  for (const value of values) {
    const at = value.indexOf("=");
    const name = value.slice(0, Math.max(at, 0)).trim();
    const rest = value.slice(at + 1).trim();
    if (at < 0 || !name || !rest) {
      throw new Error(
        t(option === "--repo" ? "add.repoFormat" : "add.repoBranchFormat", { value }),
      );
    }
    if (pairs.has(name)) throw new Error(t("add.repoTwice", { option, name }));
    pairs.set(name, rest);
  }
  return pairs;
}

function parseRepos(options: ProjectAddOptions, t: ProjectTranslator): SpecDojoRepoConfig[] {
  const paths = parsePairs(options.repo ?? [], "--repo", t);
  const branches = parsePairs(options.repoBranch ?? [], "--repo-branch", t);
  for (const name of branches.keys()) {
    if (!paths.has(name)) throw new Error(t("add.repoBranchUnknown", { name }));
  }
  return [...paths].map(([name, path]) => {
    const branch = branches.get(name);
    return { name, path, ...(branch ? { integration_branch: branch } : {}) };
  });
}

/** 場所が Git のリポジトリの最上位で、統合先のブランチが手元にあることを確かめる。 */
function repoProblem(
  rootDir: string,
  repo: SpecDojoRepoConfig,
  t: ProjectTranslator,
): string | undefined {
  const root = resolveRepoRoot(rootDir, repo);
  const at = { name: repo.name, path: repo.path, root };
  if (!existsSync(root) || !statSync(root).isDirectory()) return t("add.repoMissing", at);
  const top = gitProbe(root, ["rev-parse", "--show-toplevel"]);
  if (top.status !== 0 || comparableRealPath(top.stdout) !== comparableRealPath(root)) {
    return t("add.repoNotGit", at);
  }
  const branch = repo.integration_branch;
  if (branch === undefined) return undefined;
  const ref = gitProbe(root, ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`]);
  return ref.status === 0
    ? undefined
    : t("add.repoBranchMissing", { name: repo.name, branch, root });
}

/**
 * `external_projects` の先にある同じ ID の project。先の設定が読めれば、宣言した `project_id` のほかの
 * project とも比べる。宣言していないリポジトリは調べない。
 */
function externalWarnings(
  rootDir: string,
  config: SpecDojoConfig,
  projectId: string,
  t: ProjectTranslator,
): { warnings: string[]; notes: string[] } {
  const warnings: string[] = [];
  const notes: string[] = [];
  const ownRoot = repositoryIdentityRoot(rootDir);
  for (const [alias, external] of Object.entries(config.external_projects ?? {})) {
    const root = resolveExternalProjectRoot(rootDir, external);
    // 同じリポジトリの別の作業ツリーを指す別名は、ID が重なるリポジトリではない。
    if (existsSync(root) && repositoryIdentityRoot(root) === ownRoot) continue;
    const declared = readConfigUnvalidated(root);
    const ids = new Set([external.project_id, ...Object.keys(declared?.projects ?? {})]);
    const values = { alias, path: external.path };
    if (ids.has(projectId))
      warnings.push(t("add.externalSameId", { project: projectId, ...values }));
    else if (!declared) notes.push(t("add.externalUnreadable", values));
  }
  return { warnings, notes };
}

/** `sync` を使うかの答え。答えが無ければ書かず、`orchestrator brief` が後で聞けるようにする。 */
function syncEntry(sync: ProjectAddOptions["sync"]): Pick<SpecDojoProjectConfig, "sync"> {
  if (sync === undefined) return {};
  const remote = typeof sync === "string" ? sync.trim() : "";
  return {
    sync: { enabled: sync !== false, ...(remote && remote !== "origin" ? { remote } : {}) },
  };
}

/** 書く内容を決める。誤りがあれば、何も書く前に投げる。 */
export function planProjectAdd(rootDir: string, options: ProjectAddOptions): ProjectAddPlan {
  const { configPath, config: effective } = loadConfig(rootDir);
  if (!effective) throw new Error(projectTranslator("en")("config.missing", { path: configPath }));
  // 手元の設定の差し替えを共有の設定へ書かないよう、共有の設定だけを読み直す。
  const original = readFileSync(configPath, "utf8");
  const shared = JSON.parse(original) as SpecDojoConfig;
  const locale = getOutputLocale(shared);
  const t = projectTranslator(locale);

  const projectId = options.project.trim();
  const known = Object.keys(shared.projects);
  if (known.includes(projectId)) throw new Error(t("add.exists", { project: projectId }));
  const initText = initTranslator(locale);
  validateProjectId(projectId, initText);
  const name = validateProjectName(options.name, initText).trim();
  if (Object.hasOwn(effective.external_projects ?? {}, projectId)) {
    throw new Error(t("add.aliasExists", { project: projectId }));
  }

  const repos = parseRepos(options, t);
  const entry: SpecDojoProjectConfig = {
    name,
    ...defaultProjectEntry(projectId, {
      register: true,
      catalog: false,
      exec: false,
      // 作業ツリーの中で足しても、置き場の名前は主の作業ツリーから決める。
      worktreeBase: defaultWorktreeBase(repositoryIdentityRoot(rootDir)),
      timeZone: decidedTimeZone(detectHostTimeZone()),
    }),
    ...syncEntry(options.sync),
    ...(repos.length > 0 ? { repos } : {}),
  };
  const config: SpecDojoConfig = {
    ...shared,
    projects: { ...shared.projects, [projectId]: entry },
  };

  const ids = [...known, projectId];
  // 足した ID が、前からある project の `repos` の名前と重なることもあるため、全 project を確かめる。
  const invalid = [
    ...ids.flatMap((id) => validateProjectRepos(id, config.projects[id], ids, rootDir)),
    ...validateExternalProjects(config.external_projects, ids, rootDir),
  ];
  const problems =
    invalid.length > 0 ? invalid : repos.flatMap((repo) => repoProblem(rootDir, repo, t) ?? []);
  if (problems.length > 0) {
    throw new Error([t("add.invalid"), ...problems.map((line) => `  - ${line}`)].join("\n"));
  }

  const external = externalWarnings(rootDir, effective, projectId, t);
  const edits = modify(original, ["projects", projectId], entry, {
    formattingOptions: {
      insertSpaces: true,
      tabSize: 2,
      eol: original.includes("\r\n") ? "\r\n" : "\n",
    },
  });
  return {
    configPath,
    config,
    entry,
    content: applyEdits(original, edits),
    warnings: external.warnings,
    notes: [
      ...external.notes,
      ...repos
        .filter((repo) => repo.integration_branch === undefined)
        .map((repo) => t("add.repoNoBranch", { name: repo.name })),
    ],
  };
}

export function runProjectAdd(rootDir: string, options: ProjectAddOptions): void {
  const plan = planProjectAdd(rootDir, options);
  const dryRun = !!options.dryRun;
  const locale = getOutputLocale(plan.config);
  const t = projectTranslator(locale);
  const project = options.project.trim();
  for (const warning of plan.warnings) process.stderr.write(`${warning}\n`);
  if (dryRun) {
    process.stdout.write(
      `${t("add.planned", { project })}\n${JSON.stringify({ [project]: plan.entry }, null, 2)}\n`,
    );
  } else {
    writeFileSync(plan.configPath, plan.content, "utf8");
  }
  process.stdout.write(
    `${sharedTranslator(locale)(dryRun ? "scaffold.wouldUpdate" : "scaffold.updated", { path: CONFIG_RELATIVE_PATH })}\n`,
  );
  const layouts = Object.values(plan.config.projects).map(projectGitignoreLayout);
  const gitignore = ensureGitignore(rootDir, gitignorePatternsForLayouts(layouts), {
    dryRun,
    locale,
  });
  process.stdout.write(formatGitignoreReport(gitignore, dryRun, locale));
  const gitattributes = ensureGitattributes(rootDir, { dryRun, locale });
  process.stdout.write(formatGitattributesReport(gitattributes, dryRun, locale));
  for (const note of plan.notes) process.stdout.write(`${note}\n`);
  if (dryRun) return;
  process.stdout.write(
    `${t("add.next")}\n  1. ${t("add.nextCommit")}\n  2. ${t("add.nextPrepare", { project })}\n`,
  );
}
