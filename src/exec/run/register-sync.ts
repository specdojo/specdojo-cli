import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import {
  mergeRegisterTicketResponse,
  readRegisterTicketResponse,
  writeRegisterTicketResponse,
} from "../../register/ticket-response.js";
import {
  assertRegisterBranchPaths,
  inRegisterBranch,
  isInSyncScope,
  pushRegisterBranch,
  resolveRegisterBranchTarget,
  resolveSyncBranchTargets,
} from "../../shared/register-branch.js";
import { gitOutput, repoRelative, worktreeStatusPaths } from "../../shared/git.js";
import {
  CommitRollback,
  gitOutputWithHookFailure,
  rollBackFailedCommit,
} from "../../shared/commit-rollback.js";
import { ensureSyncWorktreeRegisterIndexes } from "../../register/sync-worktree-index.js";
import { stabilizeCommitTargets } from "../worktree-ops.js";

const PENDING_RESPONSE_FILE = "specdojo-ticket-response.json";

// 退避先は task worktree の git の管理領域に置く。作業ツリーの外なので exec の commit と
// commit 範囲の検査に入らず、worktree を保持している間は残り、撤去とともに消える。
function pendingResponsePath(sourceRoot: string): string {
  return join(
    gitOutput(sourceRoot, ["rev-parse", "--absolute-git-dir"]).trim(),
    PENDING_RESPONSE_FILE,
  );
}

/**
 * PJR-797D: set the executor's ticket edit aside before the exec commit, so that it is published
 * in the same register-branch commit as the review transition (`register review
 * --response-file`). The worktree ticket is put back to HEAD, as the exec commit must not carry
 * it. Returns the pending file when a response waits to be published, including one left by an
 * attempt that stopped before the review transition.
 */
export function stageRegisterTicketResponse(
  projectId: string,
  sourceRoot: string,
  ticketPath: string | null,
): string | undefined {
  const target = resolveRegisterBranchTarget(projectId);
  if (!target || !ticketPath) return undefined;
  const path = repoRelative(sourceRoot, ticketPath);
  assertRegisterBranchPaths(target, [path]);
  const source = resolve(sourceRoot, path);
  if (!existsSync(source)) throw new Error(`Executor deleted register ticket: ${path}`);
  const base = gitOutput(sourceRoot, ["show", `HEAD:${path}`]);
  const edited = readFileSync(source, "utf8");
  const pending = pendingResponsePath(sourceRoot);
  if (edited !== base) {
    // 前の試行の退避が残っていれば、今回の編集と合わせて失わない。
    const earlier = readRegisterTicketResponse(pending);
    const combined =
      earlier && earlier.path === path && earlier.base === base
        ? mergeRegisterTicketResponse(sourceRoot, earlier.edited, { path, base, edited })
        : edited;
    writeRegisterTicketResponse(pending, { path, base, edited: combined });
    gitOutput(sourceRoot, ["restore", "--source=HEAD", "--staged", "--worktree", "--", path]);
  }
  assertNoSyncedRegisterChanges(projectId, sourceRoot);
  return existsSync(pending) ? pending : undefined;
}

/**
 * Put a response that was set aside back into the worktree ticket (the integration stopped before
 * the review transition published it). The waiting state then keeps it as an uncommitted ticket
 * edit, the same as a run that stopped before the integration stage.
 */
export function restoreStagedRegisterTicketResponse(sourceRoot: string): void {
  const pending = pendingResponsePath(sourceRoot);
  const response = readRegisterTicketResponse(pending);
  if (!response) return;
  writeFileSync(resolve(sourceRoot, response.path), response.edited, "utf8");
  rmSync(pending, { force: true });
}

/** Drop the pending response after the register branch has taken it. */
export function clearStagedRegisterTicketResponse(sourceRoot: string): void {
  rmSync(pendingResponsePath(sourceRoot), { force: true });
}

/** Publish validated ticket edits before the exec commit; retain the source on any failure. */
export async function publishRegisterTicket(
  projectId: string,
  sourceRoot: string,
  ticketPath: string | null,
): Promise<void> {
  const target = resolveRegisterBranchTarget(projectId);
  if (!target || !ticketPath) return;
  const path = repoRelative(sourceRoot, ticketPath);
  assertRegisterBranchPaths(target, [path]);
  const source = resolve(sourceRoot, path);
  if (!existsSync(source)) throw new Error(`Executor deleted register ticket: ${path}`);
  const base = gitOutput(sourceRoot, ["show", `HEAD:${path}`]);
  const edited = readFileSync(source, "utf8");
  if (edited === base) {
    assertNoSyncedRegisterChanges(projectId, sourceRoot);
    return;
  }

  await inRegisterBranch(target, async (worktree) => {
    const destination = resolve(worktree, path);
    const current = readFileSync(destination, "utf8");
    const merged = mergeRegisterTicketResponse(worktree, current, { path, base, edited });
    if (merged !== current) {
      // The edit stays in the source worktree, so a failed commit is undone here; otherwise it
      // would stop every later register write and run (PJR-HPF7).
      const rollback = new CommitRollback(worktree);
      rollback.capture([path]);
      try {
        writeFileSync(destination, merged, "utf8");
        ensureSyncWorktreeRegisterIndexes(worktree);
        gitOutput(worktree, ["add", "--", path]);
        rollback.beforeCommit();
        gitOutputWithHookFailure(worktree, [
          "commit",
          "-m",
          `exec(register): publish response for ${basename(path)}`,
          "--",
          path,
        ]);
        rollback.afterCommit();
        stabilizeCommitTargets(worktree, () =>
          worktreeStatusPaths(worktree).filter((changed) => changed === path),
        );
      } catch (error) {
        throw rollBackFailedCommit(
          rollback,
          `Register commit failed for the response in ${path}`,
          error,
        );
      }
    }
    pushRegisterBranch(target, worktree);
  });
  // Restore only after the remote has acknowledged the response. Product edits stay untouched.
  gitOutput(sourceRoot, ["restore", "--source=HEAD", "--staged", "--worktree", "--", path]);
  assertNoSyncedRegisterChanges(projectId, sourceRoot);
}

function assertNoSyncedRegisterChanges(projectId: string, sourceRoot: string): void {
  const paths = worktreeStatusPaths(sourceRoot).filter((path) =>
    isSyncedRegisterPath(projectId, sourceRoot, path),
  );
  if (paths.length)
    throw new Error(`Register edits cannot enter an exec commit: ${paths.join(", ")}`);
}

/** True for paths published through any sync branch (register or exec-events). */
export function isSyncedRegisterPath(projectId: string, repoRoot: string, path: string): boolean {
  const targets = resolveSyncBranchTargets(projectId);
  if (!targets.length) return false;
  return isInSyncScope(targets, repoRelative(repoRoot, resolve(repoRoot, path)));
}
