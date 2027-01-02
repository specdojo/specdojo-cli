// `orchestrator brief` のうち、統括を宣言した設定で、用意の終わっていない project を数える部分。
//
// 統括（`coordinator`）を宣言していない設定では何も返さず、brief の表示を変えない。判定は手元の
// 設定・ブランチ・作業ツリーだけで行い、通信も書き込みもしない。「すでにあるか」は統合ブランチの中身で
// 見る。別の端末で用意した project（リモート追跡だけがある）を、用意が要る物として数えないため。

import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { coordinatorCodexRulesPath } from "../coordinator/scaffold-files.js";
import { gitProbe } from "../shared/git.js";
import { listWorktrees } from "../shared/git-worktrees.js";
import { registerSyncBranchName } from "../shared/register-branch.js";
import {
  readConfigUnvalidated,
  resolveProjectIntegrationBranch,
  type SpecDojoConfig,
  type SpecDojoProjectConfig,
} from "../shared/specdojo-config.js";
import {
  getProjectMembersPath,
  getProjectPlaybookPath,
  getProjectRolesPath,
} from "../shared/specdojo-project-paths.js";

const STABLE_BRANCH = "main";
const CONFIG_RELATIVE_PATH = ".specdojo/specdojo.config.json";

/** 用意の段。この順に進めるため、次の一手もこの順で選ぶ。 */
const SETUP_STEPS = ["config", "switch", "prepare", "commit", "remote", "sync"] as const;

export type ProjectSetupStep =
  /** 設定がまだ `main` に入っていない。`initial` は、どの project も始めていない最初の導入。 */
  | {
      step: "config";
      initial: boolean;
      base: string;
      /** `main` に入れない、project の文書の置き場。 */
      excluded: string[];
      /** `sync` を使うかを、まだ書いていない project。 */
      syncUndecided: string[];
    }
  /** 統括を動かすリポジトリ本体を、統括の統合ブランチへ切り替える。`from` は新しく作るときの元。 */
  | { step: "switch"; path: string; branch: string; from?: string }
  | { step: "prepare"; missing: string }
  | { step: "commit"; path: string; branch: string; files: string[] }
  | { step: "remote"; remote: string }
  | { step: "sync"; remote: string; branch: string; integrationBranch: string };

export type ProjectSetupRemaining = { projectId: string } & ProjectSetupStep;

export type BriefSetupFacts = {
  /** 用意を確かめた project の数。対象が統括なら、統括と、同じ設定にある管理する project。 */
  total: number;
  remaining: ProjectSetupRemaining[];
};

/** 確かめる project。統括の宣言に関わらない project なら空。 */
function setupScope(config: SpecDojoConfig, projectId: string): string[] {
  const project = config.projects[projectId];
  if (project?.coordinator) {
    const managed = project.coordinator.manages.filter((id) => Object.hasOwn(config.projects, id));
    return [...new Set([projectId, ...managed])];
  }
  const coordinator = project?.coordinated_by?.project;
  return coordinator && config.projects[coordinator]?.coordinator ? [projectId] : [];
}

function configAt(rootDir: string, ref: string, prefix: string): SpecDojoConfig | undefined {
  const shown = gitProbe(rootDir, ["show", `${ref}:${prefix}${CONFIG_RELATIVE_PATH}`]);
  if (shown.status !== 0) return undefined;
  try {
    const parsed = JSON.parse(shown.stdout) as SpecDojoConfig | null;
    return parsed && typeof parsed.projects === "object" ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/** 作業ツリーにある、`main` に入れない文書の置き場。最上位を指す値は除けないため飛ばす。 */
export function documentRoots(rootDir: string, config: SpecDojoConfig): string[] {
  return Object.values(config.projects)
    .map((project) =>
      String(project.base_path ?? "")
        .trim()
        .replaceAll("\\", "/")
        .replace(/^(?:\.\/+)+/u, "")
        .replace(/\/+$/u, ""),
    )
    .filter((path) => path !== "" && path !== "." && existsSync(resolve(rootDir, path)));
}

/** 最初の commit のコマンド。`excluded` は、`main` に入れない文書の置き場。 */
export function firstCommitCommand(excluded: readonly string[]): string {
  const paths = excluded.map((path) => ` ":(exclude)${path}"`).join("");
  return `git add .${paths} && git commit -m "chore: initialize SpecDojo project"`;
}

/** 統括の用意の残りを集める。統括の宣言に関わらない project では undefined。 */
export function collectSetupFacts(
  rootDir: string,
  config: SpecDojoConfig,
  targetId: string,
): BriefSetupFacts | undefined {
  const scope = setupScope(config, targetId);
  if (scope.length === 0) return undefined;
  const shownPrefix = gitProbe(rootDir, ["rev-parse", "--show-prefix"]);
  if (shownPrefix.status !== 0) return undefined;
  const prefix = shownPrefix.stdout;

  const refs = gitProbe(rootDir, [
    "for-each-ref",
    "--format=%(refname)",
    "refs/heads",
    "refs/remotes",
  ])
    .stdout.split(/\r?\n/u)
    .filter(Boolean);
  const known = new Set(refs);
  const refOf = (branch: string): string | undefined =>
    known.has(`refs/heads/${branch}`)
      ? `refs/heads/${branch}`
      : refs.find((ref) => ref.replace(/^refs\/remotes\/[^/]+\//u, "") === branch);
  const branchOf = (id: string): string => resolveProjectIntegrationBranch(id, config.projects[id]);
  const worktrees = listWorktrees(rootDir);
  const primary = worktrees[0];
  const treeOf = (branch: string) =>
    worktrees.find((tree) => tree.branch === branch && existsSync(tree.path));

  // 手元の設定の差し替えは commit しないため、共有の設定どうしを比べる。
  const shared = readConfigUnvalidated(rootDir) ?? config;
  const hasMain = known.has(`refs/heads/${STABLE_BRANCH}`);
  const base = hasMain ? STABLE_BRANCH : "HEAD";
  const committed = configAt(rootDir, hasMain ? `refs/heads/${STABLE_BRANCH}` : "HEAD", prefix);
  // 素の `git status` は index の控えを書き直すため、読むだけに保つ指定を付ける。
  const status = gitProbe(rootDir, [
    "--no-optional-locks",
    "status",
    "--porcelain",
    "--",
    CONFIG_RELATIVE_PATH,
  ]);
  const configEdited = status.stdout !== "";
  const configPending = (id: string): boolean => {
    const entry = committed?.projects[id];
    return entry === undefined || (configEdited && !isDeepStrictEqual(entry, shared.projects[id]));
  };
  const head = gitProbe(rootDir, ["symbolic-ref", "--quiet", "--short", "HEAD"]).stdout;
  const integrationBranches = Object.keys(config.projects).map(branchOf);
  const initial =
    (!hasMain || head === STABLE_BRANCH) &&
    integrationBranches.every((branch) => refOf(branch) === undefined);

  /**
   * 統括はリポジトリ本体で動かす。ほかの project が本体を使っているとき（統合ブランチが本体に出て
   * いるか、どの作業ツリーにも出ていない）は、本体を動かさず、統括を隣の作業ツリーに置く。
   */
  const runsInPrimary = (id: string): boolean =>
    config.projects[id]!.coordinator !== undefined &&
    primary !== undefined &&
    Object.keys(config.projects).every((other) => {
      if (other === id) return true;
      const branch = branchOf(other);
      return primary.branch !== branch && !(known.has(`refs/heads/${branch}`) && !treeOf(branch));
    });

  const stepOf = (id: string, project: SpecDojoProjectConfig): ProjectSetupStep | undefined => {
    const branch = branchOf(id);
    const ref = refOf(branch);
    if (!ref) {
      if (configPending(id)) {
        return {
          step: "config",
          initial,
          base: initial && head ? head : base,
          // 統合ブランチそのもので始めた（`develop` など）ときは、文書も同じ commit に入れる。
          excluded: integrationBranches.includes(head) ? [] : documentRoots(rootDir, config),
          syncUndecided: scope.filter(
            (other) => config.projects[other]!.sync?.enabled === undefined,
          ),
        };
      }
      return runsInPrimary(id)
        ? { step: "switch", path: join(primary!.path, prefix), branch, from: base }
        : { step: "prepare", missing: "integration branch" };
    }

    const tree = treeOf(branch);
    const treeRoot = tree && join(tree.path, prefix);
    const inBranch = (path: string): boolean =>
      gitProbe(rootDir, ["cat-file", "-e", `${ref}:${prefix}${path.replaceAll("\\", "/")}`])
        .status === 0;
    const onDisk = (path: string): boolean =>
      treeRoot !== undefined && existsSync(join(treeRoot, path));
    const required = [getProjectRolesPath(project), getProjectMembersPath(project)].filter(
      (path): path is string => path !== undefined,
    );
    if (required.some((path) => !inBranch(path) && !onDisk(path))) {
      return !tree && runsInPrimary(id)
        ? { step: "switch", path: join(primary!.path, prefix), branch }
        : { step: "prepare", missing: "member roster and role definitions" };
    }
    // 統括の運用メモと Codex の rule は、置いてあるのに commit していないときだけ数える。
    const optional = project.coordinator
      ? [getProjectPlaybookPath(project), coordinatorCodexRulesPath(project.base_path ?? ".")]
      : [];
    const files = [...required, ...optional].filter((path) => onDisk(path) && !inBranch(path));
    if (files.length > 0) return { step: "commit", path: treeRoot!, branch, files };

    const sync = registerSyncBranchName(id, project);
    if (!sync || refOf(sync.branch)) return undefined;
    const remotes = gitProbe(rootDir, ["remote"]).stdout.split(/\r?\n/u);
    return remotes.includes(sync.remote)
      ? { step: "sync", ...sync, integrationBranch: branch }
      : { step: "remote", remote: sync.remote };
  };

  const remaining = scope.flatMap((projectId) => {
    const step = stepOf(projectId, config.projects[projectId]!);
    return step ? [{ projectId, ...step }] : [];
  });
  remaining.sort((a, b) => SETUP_STEPS.indexOf(a.step) - SETUP_STEPS.indexOf(b.step));
  return { total: scope.length, remaining };
}

/** 残っているものの短い名前。 */
export function setupStepLabel(remaining: ProjectSetupRemaining): string {
  switch (remaining.step) {
    case "config":
      return `config not in ${remaining.base}`;
    case "switch":
      return remaining.from ? "integration branch" : "integration branch not checked out";
    case "prepare":
      return remaining.missing;
    case "commit":
      return "uncommitted project files";
    case "remote":
      return "remote repository";
    case "sync":
      return "sync branches";
  }
}

/** 残りの 1 つを進める文とコマンド。 */
export function setupStepAction(remaining: ProjectSetupRemaining): {
  message: string;
  command: string;
} {
  const { projectId } = remaining;
  switch (remaining.step) {
    case "config": {
      if (!remaining.initial) {
        return {
          message: `the settings of ${projectId} are not in ${remaining.base} yet; commit the config on a branch cut from ${remaining.base} and have the user merge it, because the integration branch starts from ${remaining.base}`,
          command: `git diff ${remaining.base} -- ${CONFIG_RELATIVE_PATH}`,
        };
      }
      const decide =
        remaining.syncUndecided.length > 0
          ? `first write whether to use sync for ${remaining.syncUndecided.join(", ")}; then `
          : "";
      return {
        message: `${decide}have the user review the files and commit the shared config and foundation on ${remaining.base} (the orchestrator does not commit on main)${remaining.excluded.length > 0 ? "; project documents are left out and committed on each integration branch later" : ""}`,
        command: firstCommitCommand(remaining.excluded),
      };
    }
    case "switch":
      return {
        message: `the coordinator ${projectId} runs in the repository folder ${remaining.path}; switch that folder to the integration branch ${remaining.branch}`,
        command: remaining.from
          ? `git switch -c ${remaining.branch} ${remaining.from}`
          : `git switch ${remaining.branch}`,
      };
    case "prepare":
      return {
        message: `${projectId} still needs: ${remaining.missing}; create what is missing`,
        command: `npx specdojo project prepare --project ${projectId}`,
      };
    case "commit": {
      const files = remaining.files.map((path) => ` "${path}"`).join("");
      return {
        message: `commit the project files of ${projectId} on ${remaining.branch}`,
        command: `git -C "${remaining.path}" add --${files} && git -C "${remaining.path}" commit -m "chore: prepare ${projectId}"`,
      };
    }
    case "remote":
      return {
        message: `sync of ${projectId} is enabled but the remote ${remaining.remote} is not registered; have the user create the remote repository, then register it`,
        command: `git remote add ${remaining.remote} <url>`,
      };
    case "sync":
      return {
        message: `sync of ${projectId} is enabled but ${remaining.branch} is neither local nor remote-tracking; once ${remaining.remote} has main and ${remaining.integrationBranch} with the sync setting, create the sync branches`,
        command: `npx specdojo register branch-push --project ${projectId}`,
      };
  }
}
