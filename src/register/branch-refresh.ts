import { gitOutput, gitResult } from "../shared/git.js";
import {
  branchPushCommand,
  inRegisterBranchLock,
  registerBranchWorktree,
} from "../shared/register-branch.js";
import type { SyncBranchKind } from "../shared/specdojo-config.js";
import {
  assertCheckPassed,
  describeDryRun,
  describeRange,
  forEachSyncBranch,
  hasObject,
  hasViolations,
  isAncestor,
  loadState,
  remoteBranchTip,
  runCheck,
  short,
  syncBranch,
  trackRemoteBranch,
  type BranchState,
  type RegisterBranchPushOptions,
  type RegisterBranchPushOutcome,
} from "./branch-push.js";

function missingBranchError(state: BranchState): Error {
  return new Error(
    `${state.target.branch} does not exist yet; create it with ` +
      `\`${branchPushCommand(state.target)}\` before taking in ${state.integrationBranch}.`,
  );
}

/**
 * The routine branch came later than register and exec-events (PJR-XZZM), so a project may not
 * have it yet. The first routine run or `register branch-push` creates it; until then the
 * refresh skips it instead of stopping.
 */
function routineNotCreated(state: BranchState, dryRun = false): RegisterBranchPushOutcome {
  return {
    action: "refresh",
    lines: [
      ...(dryRun ? ["Dry run: nothing is changed."] : []),
      `${state.target.branch} does not exist yet; skipped. The first routine run creates it, ` +
        `or create it with \`${branchPushCommand(state.target)}\`.`,
    ],
    wouldStop: false,
  };
}

function integrationLabel(state: BranchState): string {
  return `${state.target.remote}/${state.integrationBranch}`;
}

/**
 * リモートの統合ブランチを取り、リモート追跡の ref も更新する。専用ブランチの検査（`register
 * branch-check`）は、この ref にある commit の取り込みだけを許す。
 */
function fetchIntegration(state: BranchState): string {
  const { target, integrationBranch } = state;
  if (!remoteBranchTip(target, integrationBranch)) {
    throw new Error(
      `${integrationLabel(state)} does not exist; push ${integrationBranch} to ${target.remote} ` +
        `before taking it in to ${target.branch}.`,
    );
  }
  const trackingRef = `refs/remotes/${target.remote}/${integrationBranch}`;
  gitOutput(target.repoRoot, [
    "fetch",
    "--",
    target.remote,
    `+refs/heads/${integrationBranch}:${trackingRef}`,
  ]);
  return gitOutput(target.repoRoot, ["rev-parse", trackingRef]).trim();
}

function conflictPaths(worktree: string): string[] {
  return gitOutput(worktree, ["diff", "--name-only", "--diff-filter=U", "-z"])
    .split("\0")
    .filter(Boolean);
}

/** 取り込みの merge を作る。衝突したら merge をやめて、手元を merge の前に戻す。 */
function mergeIntegration(state: BranchState, worktree: string, integration: string): void {
  const { target, integrationBranch } = state;
  const message = `chore(register): merge ${integrationBranch} into ${target.branch}`;
  const merge = gitResult(worktree, ["merge", "--no-ff", "--no-edit", "-m", message, integration]);
  if (merge.status === 0) return;
  const conflicts = conflictPaths(worktree);
  // The worktree was clean before the merge, so aborting only discards the merge attempt.
  gitResult(worktree, ["merge", "--abort"]);
  throw new Error(
    `Taking in ${integrationLabel(state)} to ${target.branch} failed and was aborted; nothing ` +
      `was pushed.` +
      (conflicts.length
        ? `\nConflicting files:\n${conflicts.map((path) => `  ${path}`).join("\n")}\n` +
          `Bookkeeping files were probably changed directly on ${integrationBranch}; restore them ` +
          `there from ${target.branch} with \`specdojo register branch-merge\` and retry.`
        : `\n${String(merge.stdout ?? "")}${String(merge.stderr ?? "")}`.trim()),
  );
}

/** 押し出せなかった取り込みの merge を手元から外す。記帳は先に push 済みなので失われない。 */
function undoMerge(worktree: string, before: string): void {
  gitOutput(worktree, ["reset", "--keep", before]);
}

/**
 * 専用ブランチの記帳を先に push してから、リモートの統合ブランチを `--no-ff` で取り込んで push
 * する。呼び出し側が専用ブランチのロックを持つ。取り込みの merge は rebase せず、push が拒まれたら
 * 手元から外して再実行を促す（`pull --rebase` は merge を平らにして develop の commit を作り直すため）。
 */
export function refreshBranch(state: BranchState): RegisterBranchPushOutcome {
  const { target } = state;
  if (!state.localTip && !state.remoteTip) {
    if (target.kind === "routine") return routineNotCreated(state);
    throw missingBranchError(state);
  }
  const lines = [...(state.localTip ? syncBranch(state) : trackRemoteBranch(state)).lines];
  const worktree = registerBranchWorktree(target).worktree;
  if (!worktree) throw new Error(`Register worktree for ${target.branch} was not found.`);
  const integration = fetchIntegration(state);
  const before = gitOutput(worktree, ["rev-parse", "HEAD"]).trim();
  const label = `${integrationLabel(state)} (${short(integration)})`;
  if (isAncestor(worktree, integration, before)) {
    lines.push(`${target.branch} already contains ${label}; nothing to take in.`);
    return { action: "refresh", lines, wouldStop: false };
  }

  mergeIntegration(state, worktree, integration);
  const after = gitOutput(worktree, ["rev-parse", "HEAD"]).trim();
  const check = runCheck(state, after, before);
  if (hasViolations(check)) undoMerge(worktree, before);
  assertCheckPassed(state, check);
  const range = describeRange(state, after, before);
  const push = gitResult(worktree, [
    "push",
    "--porcelain",
    "--",
    target.remote,
    `HEAD:refs/heads/${target.branch}`,
  ]);
  if (push.status !== 0) {
    undoMerge(worktree, before);
    throw new Error(
      `Pushing the intake of ${label} to ${target.remote}/${target.branch} failed; the merge was ` +
        `removed locally and the bookkeeping is kept.\n` +
        `${String(push.stdout ?? "")}${String(push.stderr ?? "")}`.trim() +
        `\nRerun \`specdojo register branch-refresh --project ${target.projectId}` +
        `${target.kind === "legacy" ? "" : ` --sync ${target.kind}`}\`.`,
    );
  }
  lines.push(
    `Took in ${label} to ${target.branch} (${short(after)}).`,
    `Pushed to ${target.remote}/${target.branch}: ${range}`,
  );
  return { action: "refresh", lines, wouldStop: false };
}

/** `--dry-run`。記帳の push の見込み（`register branch-push --dry-run` と同じ）と取り込みの有無。 */
export function describeRefreshDryRun(state: BranchState): RegisterBranchPushOutcome {
  const { target } = state;
  if (!state.localTip && !state.remoteTip) {
    if (target.kind === "routine") return routineNotCreated(state, true);
    return {
      action: "refresh",
      lines: ["Dry run: nothing is changed.", missingBranchError(state).message],
      wouldStop: true,
    };
  }
  const publish = describeDryRun(state);
  const lines = [...publish.lines];
  const integration = remoteBranchTip(target, state.integrationBranch);
  if (!integration) {
    lines.push(`${integrationLabel(state)} does not exist; the intake would stop.`);
    return { action: "refresh", lines, wouldStop: true };
  }
  const label = `${integrationLabel(state)} (${short(integration)})`;
  const tip = state.localTip ?? state.remoteTip!;
  if (
    hasObject(target.repoRoot, integration) &&
    hasObject(target.repoRoot, tip) &&
    isAncestor(target.repoRoot, integration, tip)
  ) {
    lines.push(`${target.branch} already contains ${label}; nothing to take in.`);
  } else {
    lines.push(
      `Would take in ${label} to ${target.branch} with a --no-ff merge, check the merge and push it.`,
    );
  }
  return { action: "refresh", lines, wouldStop: publish.wouldStop };
}

/**
 * `register branch-refresh`（PJR-QJ33）の 1 本分。取り込みと push は専用ブランチのロックの中で行う。
 */
export async function refreshSyncBranchForProject(
  projectId: string,
  timeZone: string,
  options: RegisterBranchPushOptions = {},
  kind: SyncBranchKind = "register",
): Promise<RegisterBranchPushOutcome> {
  const initial = loadState(projectId, timeZone, kind);
  // --dry-run は読むだけにし、ロックのファイルも作らない。
  if (options.dryRun) return describeRefreshDryRun(initial);
  return inRegisterBranchLock(initial.target, () =>
    // ロックを待つ間に別の同期がブランチや worktree を作っていることがある。
    refreshBranch(loadState(projectId, timeZone, kind)),
  );
}

/** `register branch-refresh` の入口。ブランチの順と止まり方は `register branch-push` と同じ。 */
export async function refreshSyncBranchesForProject(
  projectId: string,
  timeZone: string,
  options: RegisterBranchPushOptions & { sync?: SyncBranchKind } = {},
): Promise<RegisterBranchPushOutcome[]> {
  return forEachSyncBranch(projectId, timeZone, options, refreshSyncBranchForProject);
}
