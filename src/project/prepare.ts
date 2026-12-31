// `specdojo project prepare`: 設定にある project の統合ブランチ・作業ツリー・人の名簿・登録簿を用意する。
//
// 止まる理由になるものは、何も作る前にすべて確かめる。用意は段ごとに「すでにあるか」を実物で見て決め、
// 進み具合を別に記録しない。途中で失敗しても、同じコマンドを流し直せば残りだけを作る。
// commit と push はしない。

import { existsSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { validateNickname } from "../init/init.js";
import { initTranslator } from "../init/messages/index.js";
import {
  firstMemberRoles,
  humanRoster,
  registerViewFiles,
  roleDefinitions,
  writeNewFile,
} from "../init/project-files.js";
import { isSamePlace } from "../shared/comparable-path.js";
import { gitOutput, gitProbe, worktreeStatusPaths } from "../shared/git.js";
import {
  LOCAL_CONFIG_RELATIVE_PATH,
  readLocalUserNickname,
  repositoryIdentityRoot,
} from "../shared/local-config.js";
import { setLocalUserNickname } from "../shared/local-user-config.js";
import { sharedTranslator } from "../shared/messages/index.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { registerSyncBranchName } from "../shared/register-branch.js";
import {
  getOutputLocale,
  loadConfig,
  loadMemberRoster,
  readConfigUnvalidated,
  resolveProjectIntegrationBranch,
  type SpecDojoConfig,
} from "../shared/specdojo-config.js";
import {
  getProjectMembersPath,
  getProjectRegisterPath,
  getProjectRolesPath,
} from "../shared/specdojo-project-paths.js";
import { projectTranslator, type ProjectTranslator } from "./messages/index.js";

const STABLE_BRANCH = "main";
const CONFIG_RELATIVE_PATH = ".specdojo/specdojo.config.json";

export type ProjectPrepareOptions = {
  project: string;
  /** `--no-worktree` で false。 */
  worktree?: boolean;
  worktreePath?: string;
  startPoint?: string;
  nickname?: string;
  dryRun?: boolean;
};

type BranchPlan =
  | { kind: "exists"; ref: string }
  /** リモート追跡ブランチだけがある。`from` は `origin/project/...` の形。 */
  | { kind: "track"; ref: string; from: string }
  | { kind: "create"; ref: string; from: string };

type TreePlan =
  { kind: "exists"; path: string } | { kind: "create"; path: string } | { kind: "none" };

export type ProjectPreparePlan = {
  projectId: string;
  rootDir: string;
  /** Git の最上位から SpecDojo のルートまで（`""` か `sub/`）。 */
  prefix: string;
  branch: string;
  branchPlan: BranchPlan;
  treePlan: TreePlan;
  /** 統合ブランチに入っている（入る）設定。名簿と登録簿の置き場はこの設定で決める。 */
  config: SpecDojoConfig;
  nickname: string | undefined;
  /** `--nickname` で渡され、手元の設定にまだ無いか。 */
  savesNickname: boolean;
  displayName: string;
  locale: OutputLocale;
};

function hasRef(rootDir: string, ref: string): boolean {
  return gitProbe(rootDir, ["show-ref", "--verify", "--quiet", ref]).status === 0;
}

function remoteTrackingBranches(rootDir: string, branch: string): string[] {
  const refs = gitProbe(rootDir, [
    "for-each-ref",
    "--format=%(refname)",
    `refs/remotes/*/${branch}`,
  ]);
  return refs.stdout.split(/\r?\n/u).filter(Boolean);
}

/** 登録済みの作業ツリー。先頭が主の作業ツリーになる（Git の決まり）。 */
function listWorktrees(rootDir: string): Array<{ path: string; branch?: string }> {
  return gitOutput(rootDir, ["worktree", "list", "--porcelain", "-z"])
    .split("\0\0")
    .map((record) => record.split("\0"))
    .flatMap((lines) => {
      const path = lines.find((line) => line.startsWith("worktree "))?.slice("worktree ".length);
      const branch = lines.find((line) => line.startsWith("branch refs/heads/"));
      return path
        ? [{ path: resolve(path), branch: branch?.slice("branch refs/heads/".length) }]
        : [];
    });
}

/**
 * 統合ブランチの元。`main` があればそこから分ける。無ければ `orchestrator brief` の段階 1 と同じく、
 * 今の commit から分ける。
 */
function planBranch(
  rootDir: string,
  branch: string,
  startPoint: string | undefined,
  t: ProjectTranslator,
): BranchPlan {
  const local = `refs/heads/${branch}`;
  if (hasRef(rootDir, local)) return { kind: "exists", ref: local };
  const remotes = remoteTrackingBranches(rootDir, branch);
  const remote = remotes.find((ref) => ref.startsWith("refs/remotes/origin/")) ?? remotes[0];
  if (remote) return { kind: "track", ref: remote, from: remote.slice("refs/remotes/".length) };
  if (gitProbe(rootDir, ["rev-parse", "--verify", "--quiet", "HEAD"]).status !== 0) {
    throw new Error(t("prepare.noCommit"));
  }
  const requested = startPoint?.trim();
  const usesMain = !requested && hasRef(rootDir, `refs/heads/${STABLE_BRANCH}`);
  const start = requested || (usesMain ? `refs/heads/${STABLE_BRANCH}` : "HEAD");
  const commit = gitProbe(rootDir, [
    "rev-parse",
    "--verify",
    "--quiet",
    "--end-of-options",
    `${start}^{commit}`,
  ]);
  if (commit.status !== 0) throw new Error(t("prepare.startPointMissing", { ref: start }));
  return {
    kind: "create",
    ref: commit.stdout,
    from: requested || (usesMain ? STABLE_BRANCH : t("prepare.currentCommit")),
  };
}

function isOccupied(path: string): boolean {
  if (!existsSync(path)) return false;
  return !statSync(path).isDirectory() || readdirSync(path).length > 0;
}

function planTree(
  rootDir: string,
  projectId: string,
  branch: string,
  options: ProjectPrepareOptions,
  t: ProjectTranslator,
): TreePlan {
  const worktrees = listWorktrees(rootDir);
  const current = worktrees.find((tree) => tree.branch === branch);
  if (current) {
    if (existsSync(current.path)) return { kind: "exists", path: current.path };
    throw new Error(t("prepare.worktreeMissing", { branch, path: current.path }));
  }
  if (options.worktree === false) return { kind: "none" };
  const main = worktrees[0]?.path ?? repositoryIdentityRoot(rootDir);
  const path = options.worktreePath?.trim()
    ? resolve(options.worktreePath.trim())
    : join(dirname(main), `${basename(main)}-${projectId}`);
  if (isOccupied(path) || worktrees.some((tree) => isSamePlace(tree.path, path))) {
    throw new Error(t("prepare.pathTaken", { path }));
  }
  return { kind: "create", path };
}

/** ブランチか commit に入っている設定。無いか読めなければ null。 */
function configAt(rootDir: string, ref: string, prefix: string): SpecDojoConfig | null {
  const shown = gitProbe(rootDir, ["show", `${ref}:${prefix}${CONFIG_RELATIVE_PATH}`]);
  if (shown.status !== 0) return null;
  try {
    const parsed = JSON.parse(shown.stdout) as SpecDojoConfig | null;
    return parsed && typeof parsed.projects === "object" ? parsed : null;
  } catch {
    return null;
  }
}

/** 用意した後の SpecDojo のルート。作業ツリーが無ければ undefined。 */
function workRoot(plan: Pick<ProjectPreparePlan, "treePlan" | "prefix">): string | undefined {
  return plan.treePlan.kind === "none" ? undefined : join(plan.treePlan.path, plan.prefix);
}

/** 作業ツリーがまだ無いときは、出てくるはずのファイルをブランチの中身で確かめる。 */
function targetHas(
  plan: Pick<ProjectPreparePlan, "rootDir" | "treePlan" | "branchPlan" | "prefix">,
  path: string,
): boolean {
  if (plan.treePlan.kind === "exists") return existsSync(join(workRoot(plan)!, path));
  const object = `${plan.branchPlan.ref}:${plan.prefix}${path.replaceAll("\\", "/")}`;
  return gitProbe(plan.rootDir, ["cat-file", "-e", object]).status === 0;
}

/** 今の作業ツリーか主の作業ツリーの名簿に同じ人がいれば、その表示名を使う。 */
function displayNameOf(rootDir: string, config: SpecDojoConfig, nickname: string): string {
  for (const root of new Set([rootDir, repositoryIdentityRoot(rootDir)])) {
    for (const project of Object.values(config.projects)) {
      try {
        const member = loadMemberRoster(root, project)?.members.find(
          (candidate) => candidate.type === "human" && candidate.nickname === nickname,
        );
        if (member) return member.display_name;
      } catch {
        // この作業ツリーに無い名簿と読めない名簿は飛ばす。
      }
    }
  }
  return nickname;
}

/** 何をするかを決める。止まる理由があれば、何も作る前に投げる。 */
export function planProjectPrepare(
  rootDir: string,
  options: ProjectPrepareOptions,
): ProjectPreparePlan {
  const { configPath, config: current } = loadConfig(rootDir);
  if (!current) throw new Error(projectTranslator("en")("config.missing", { path: configPath }));
  const locale = getOutputLocale(current);
  const t = projectTranslator(locale);
  const projectId = options.project.trim();
  if (!Object.hasOwn(current.projects, projectId)) {
    throw new Error(t("prepare.unknownProject", { project: projectId, path: configPath }));
  }
  if (options.worktree === false && options.worktreePath?.trim()) {
    throw new Error(t("prepare.pathWithoutWorktree"));
  }
  const prefix = gitProbe(rootDir, ["rev-parse", "--show-prefix"]);
  if (prefix.status !== 0) throw new Error(t("prepare.notGit", { path: rootDir }));

  const branch = resolveProjectIntegrationBranch(projectId, current.projects[projectId]);
  const branchPlan = planBranch(rootDir, branch, options.startPoint, t);
  const treePlan = planTree(rootDir, projectId, branch, options, t);
  const base = { rootDir, prefix: prefix.stdout, branchPlan, treePlan };
  const config =
    treePlan.kind === "exists"
      ? readConfigUnvalidated(workRoot(base)!)
      : configAt(rootDir, branchPlan.ref, base.prefix);
  if (!config || !Object.hasOwn(config.projects, projectId)) {
    throw new Error(
      branchPlan.kind === "create"
        ? t("prepare.startWithoutProject", { ref: branchPlan.from, project: projectId })
        : t("prepare.branchWithoutProject", { branch, project: projectId }),
    );
  }

  const membersPath = getProjectMembersPath(config.projects[projectId]);
  const needsRoster = membersPath !== undefined && !targetHas(base, membersPath);
  const saved = readLocalUserNickname(rootDir);
  const given = options.nickname?.trim() || undefined;
  if (given) validateNickname(given, initTranslator(locale));
  if (needsRoster && given && saved && given !== saved) {
    throw new Error(t("prepare.nicknameDiffers", { nickname: given, saved }));
  }
  const nickname = given ?? saved;
  if (needsRoster && !nickname) throw new Error(t("prepare.nicknameMissing"));
  return {
    ...base,
    projectId,
    branch,
    config,
    nickname,
    savesNickname: given !== undefined && saved === undefined,
    displayName: nickname ? displayNameOf(rootDir, current, nickname) : "",
    locale,
  };
}

function say(line: string): void {
  process.stdout.write(`${line}\n`);
}

function prepareBranch(plan: ProjectPreparePlan, dryRun: boolean, t: ProjectTranslator): void {
  const { branch, branchPlan } = plan;
  if (branchPlan.kind === "exists") {
    say(t("prepare.branchExists", { branch }));
    return;
  }
  if (!dryRun) {
    gitOutput(
      plan.rootDir,
      branchPlan.kind === "track"
        ? ["branch", "--track", branch, branchPlan.ref]
        : ["branch", "--no-track", branch, branchPlan.ref],
    );
  }
  say(
    t(dryRun ? "prepare.branchPlanned" : "prepare.branchCreated", {
      branch,
      start: branchPlan.from,
    }),
  );
}

function prepareTree(plan: ProjectPreparePlan, dryRun: boolean, t: ProjectTranslator): void {
  const { treePlan } = plan;
  if (treePlan.kind === "none") {
    say(t("prepare.worktreeOmitted"));
  } else if (treePlan.kind === "exists") {
    say(t("prepare.worktreeExists", { path: treePlan.path }));
  } else {
    if (!dryRun) {
      gitOutput(plan.rootDir, ["worktree", "add", "--", treePlan.path, plan.branch]);
    }
    say(t(dryRun ? "prepare.worktreePlanned" : "prepare.worktreeCreated", { path: treePlan.path }));
  }
}

/** ロール定義・人の名簿・登録簿の表示を、無いものだけ書く。 */
function prepareFiles(
  plan: ProjectPreparePlan,
  root: string,
  dryRun: boolean,
  t: ProjectTranslator,
): void {
  const { projectId, config, locale } = plan;
  const project = config.projects[projectId];
  const answers = {
    projectId,
    projectName: project.name?.trim() || projectId,
    nickname: plan.nickname ?? "",
    displayName: plan.displayName,
  };
  const initText = initTranslator(locale);
  const rolesPath = getProjectRolesPath(project);
  const membersPath = getProjectMembersPath(project);
  const write = (path: string, content: () => string): void => {
    if (targetHas(plan, path)) {
      say(sharedTranslator(locale)("scaffold.skipped", { path }));
      return;
    }
    writeNewFile(root, path, content(), dryRun, locale);
  };
  const missing = (key: string): void => say(t("prepare.pathUnset", { project: projectId, key }));

  say(t("prepare.files", { path: root }));
  if (rolesPath) write(rolesPath, () => roleDefinitions(answers, initText));
  else missing("roles_path");
  if (membersPath) {
    write(membersPath, () => humanRoster(answers, firstMemberRoles(root, rolesPath), initText));
  } else missing("members_path");
  if (getProjectRegisterPath(project)) {
    for (const view of registerViewFiles(root, config, projectId, locale)) {
      write(view.path, () => view.content);
    }
  } else missing("project_register_path");
}

function saveNickname(
  plan: ProjectPreparePlan,
  root: string,
  dryRun: boolean,
  t: ProjectTranslator,
): void {
  if (!plan.savesNickname || !plan.nickname) return;
  const text = sharedTranslator(plan.locale);
  const path = LOCAL_CONFIG_RELATIVE_PATH;
  if (dryRun) {
    const exists = existsSync(join(repositoryIdentityRoot(plan.rootDir), path));
    say(text(exists ? "scaffold.wouldUpdate" : "scaffold.wouldWrite", { path }));
    return;
  }
  try {
    const { created } = setLocalUserNickname(root, plan.nickname);
    say(text(created ? "scaffold.created" : "scaffold.updated", { path }));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${t("prepare.nicknameNotSaved", { nickname: plan.nickname, reason })}\n`);
  }
}

function nextSteps(plan: ProjectPreparePlan, t: ProjectTranslator): string[] {
  const { projectId, branch, config } = plan;
  const root = workRoot(plan);
  if (!root) return [t("prepare.nextSwitch", { branch, project: projectId })];
  const project = config.projects[projectId];
  const documents = [getProjectRolesPath(project), getProjectMembersPath(project)].filter(
    (path): path is string => path !== undefined,
  );
  const uncommitted = documents.filter((path) => worktreeStatusPaths(root, [path]).length > 0);
  const needsInstall =
    existsSync(join(root, "package.json")) && !existsSync(join(root, "node_modules"));
  const sync = registerSyncBranchName(projectId, project);
  const syncReady =
    sync !== undefined &&
    (hasRef(plan.rootDir, `refs/heads/${sync.branch}`) ||
      remoteTrackingBranches(plan.rootDir, sync.branch).length > 0);
  return [
    ...(uncommitted.length > 0
      ? [t("prepare.nextCommit", { path: root, branch, files: uncommitted.join(" ") })]
      : []),
    ...(needsInstall
      ? [
          t("prepare.nextInstall", {
            path: root,
            command: existsSync(join(root, "package-lock.json")) ? "npm ci" : "npm install",
          }),
        ]
      : []),
    ...(sync && !syncReady
      ? [t("prepare.nextSync", { path: root, branch, remote: sync.remote, project: projectId })]
      : []),
    t("prepare.nextBrief", { path: root }),
  ];
}

export function runProjectPrepare(rootDir: string, options: ProjectPrepareOptions): void {
  const plan = planProjectPrepare(rootDir, options);
  const dryRun = !!options.dryRun;
  const t = projectTranslator(plan.locale);
  prepareBranch(plan, dryRun, t);
  prepareTree(plan, dryRun, t);
  // ブランチの中身がファイルとして出たので、以後は作業ツリーで「すでにあるか」を確かめる。
  const { treePlan } = plan;
  const ready: ProjectPreparePlan =
    !dryRun && treePlan.kind === "create"
      ? { ...plan, treePlan: { kind: "exists", path: treePlan.path } }
      : plan;
  const root = workRoot(ready);
  if (root) {
    prepareFiles(ready, root, dryRun, t);
    saveNickname(ready, root, dryRun, t);
  } else {
    say(t("prepare.filesPending", { branch: plan.branch }));
  }
  if (dryRun) return;
  say(t("prepare.next"));
  nextSteps(ready, t).forEach((step, index) => say(`  ${index + 1}. ${step}`));
}
