import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import {
  mergeRegisterTicketResponse,
  readRegisterTicketResponse,
  writeRegisterTicketResponse,
  type RegisterTicketResponse,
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

/** Both sides of a ticket response conflict are kept; the message names where each one is. */
export class TicketResponseConflictError extends Error {}

// 退避した対応結果を今の個票へ 3 方向で合わせる。合わせられないときは、どちらも上書きせずに残し、
// 場所を示して止める。退避は JSON なので、人が読める写しを並べて置く。
function mergePendingResponse(
  sourceRoot: string,
  pending: string,
  current: string,
  response: RegisterTicketResponse,
): string {
  try {
    return mergeRegisterTicketResponse(sourceRoot, current, response);
  } catch (error) {
    const readable = pending.replace(/\.json$/u, ".md");
    writeFileSync(readable, response.edited, "utf8");
    throw new TicketResponseConflictError(
      `earlier ticket response conflicts with the current ticket; both are kept: ` +
        `current ${resolve(sourceRoot, response.path)}, earlier ${readable}; ` +
        `copy what is needed into the current ticket, delete ${pending}, and resume`,
      { cause: error },
    );
  }
}

/**
 * PJR-797D: set the executor's ticket edit aside before the exec commit, so that it is published
 * in the same register-branch commit as the review transition (`register review
 * --response-file`). The worktree ticket is put back to HEAD, as the exec commit must not carry
 * it. Returns the pending file when a response waits to be published, including one left by an
 * attempt that stopped before the review transition. Throws, keeping both, when that earlier
 * response conflicts with the current edit.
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
    // 前の試行の退避が残っていれば、今回の編集と合わせて失わない。退避の後に HEAD の個票が進んで
    // いても、退避した時点の版からの差として合わせる（PJR-SQKP）。
    const earlier = readRegisterTicketResponse(pending);
    const combined = earlier
      ? mergePendingResponse(sourceRoot, pending, edited, { ...earlier, path })
      : edited;
    writeRegisterTicketResponse(pending, { path, base, edited: combined });
    gitOutput(sourceRoot, ["restore", "--source=HEAD", "--staged", "--worktree", "--", path]);
  }
  assertNoSyncedRegisterChanges(projectId, sourceRoot);
  return existsSync(pending) ? pending : undefined;
}

/**
 * Put a response that was set aside back into the worktree ticket: when the integration stopped
 * before the review transition published it, and before an executor is resumed in a worktree where
 * the runner died in between (PJR-SQKP). The ticket then holds it as an uncommitted edit, the same
 * as a run that stopped before the integration stage. A ticket that was edited meanwhile is merged
 * with it; on a conflict this throws and leaves both in place.
 */
export function restoreStagedRegisterTicketResponse(sourceRoot: string): void {
  const pending = pendingResponsePath(sourceRoot);
  const response = readRegisterTicketResponse(pending);
  if (!response) return;
  const ticket = resolve(sourceRoot, response.path);
  const current = existsSync(ticket) ? readFileSync(ticket, "utf8") : response.base;
  const restored =
    current === response.base
      ? response.edited
      : mergePendingResponse(sourceRoot, pending, current, response);
  writeFileSync(ticket, restored, "utf8");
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
