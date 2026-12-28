import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  mergeRegisterTicketResponse,
  readRegisterTicketResponse,
  writeRegisterTicketResponse,
  type RegisterTicketResponse,
} from "../../register/ticket-response.js";
import {
  assertRegisterBranchPaths,
  isInSyncScope,
  resolveRegisterBranchTarget,
  resolveSyncBranchTargets,
} from "../../shared/register-branch.js";
import { gitOutput, repoRelative, worktreeStatusPaths } from "../../shared/git.js";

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
    let earlier = readRegisterTicketResponse(pending);
    // in-place の run は退避先を項目の間で共有する。別の個票の退避が残っていれば、その個票へ戻す。
    // 戻した編集は、下の検査が「exec の commit に入れられない記帳」として知らせる。
    if (earlier && earlier.path !== path) {
      restoreStagedRegisterTicketResponse(sourceRoot);
      earlier = undefined;
    }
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

/**
 * For a run without a task worktree (in-place): publish the executor's ticket edit in the same
 * register-branch commit as the transition that `transition` records (PJR-KCDX). The edit is set
 * aside, `transition` receives the arguments that hand it to `register review` (none without
 * `sync`, or when the ticket was not edited), and the edit is dropped once the transition has taken
 * it. When the transition fails or throws, the edit goes back into the ticket of `sourceRoot`, so
 * neither the response nor the transition is published alone and the response is not lost.
 */
export async function transitionWithRegisterTicketResponse(
  projectId: string,
  sourceRoot: string,
  ticketPath: string | null,
  transition: (responseArgs: string[]) => boolean | Promise<boolean>,
): Promise<boolean> {
  let pending: string | undefined;
  try {
    pending = stageRegisterTicketResponse(projectId, sourceRoot, ticketPath);
  } catch (error) {
    // 取り置きの後の検査で止まったときも、対応結果を作業ツリーの個票へ戻す。合わせられない
    // ときは、取り置きと個票の両方が残っている。
    try {
      restoreStagedRegisterTicketResponse(sourceRoot);
    } catch {
      // The staging error below already names both copies.
    }
    throw error;
  }
  let recorded = false;
  try {
    recorded = await transition(pending ? ["--response-file", pending] : []);
  } finally {
    if (recorded) clearStagedRegisterTicketResponse(sourceRoot);
    else if (pending) restoreStagedRegisterTicketResponse(sourceRoot);
  }
  return recorded;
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
