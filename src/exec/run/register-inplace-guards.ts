import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import {
  commitScopeViolation,
  readyPromotionViolation,
  recordCommitScopeBlock,
  recordReadyPromotionBlock,
} from "../protection-handoff.js";
import { selectRegisterCommitPaths } from "../register.js";
import {
  deliverableStatus,
  inPlaceRegisterOutOfScope,
  readyPromotedPaths,
} from "../worktree-ops.js";
import { repoRelativePath } from "./mode-shared.js";

// in-place の登録簿の run は worktree の commit を通らない。runner が commit する
// （`--register-commit`）ときに限り、worktree の commit の前と同じ確かめを commit の前に行う。
// runner が commit しない in-place の実行は、人が commit の前に差分を確かめる前提で、ここを通らない。

/** A guard stopped the commit of an in-place register run; the message is the stop reason. */
export class InPlaceCommitGuardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InPlaceCommitGuardError";
  }
}

/**
 * Documents that already were `ready` in the working tree before the agent started, among the
 * paths that were dirty then. A person's own promotion that is not committed yet is not the
 * agent's, so the check before the commit leaves these paths out.
 */
export function readyDocsBeforeAgent(
  repoRoot: string,
  preexisting: readonly string[],
): Set<string> {
  const ready = new Set<string>();
  for (const relPath of preexisting) {
    if (!relPath.replaceAll("\\", "/").startsWith("docs/")) continue;
    try {
      const absPath = resolve(repoRoot, relPath);
      if (!statSync(absPath).isFile()) continue;
      if (deliverableStatus(readFileSync(absPath, "utf8"), relPath) === "ready") ready.add(relPath);
    } catch {
      // 読めないものは「前から ready」と扱わない（確かめる側へ倒す）。
    }
  }
  return ready;
}

/**
 * Before the runner commits an in-place register run: stop on changes outside the commit scope and
 * on a promotion to `ready` among the changes the agent made. Changes that were in the working
 * tree before the agent started are not judged. The stop is written to standard error and to the
 * handoff of the result, and thrown as `InPlaceCommitGuardError`.
 */
export function assertInPlaceRegisterCommitGuards(params: {
  repoRoot: string;
  executionPath: string;
  resultPath: string;
  taskId: string;
  targets: readonly string[];
  ticketPath?: string | null;
  preexisting: readonly string[];
  readyBefore: ReadonlySet<string>;
  currentPaths: readonly string[];
  runnerManaged: readonly string[];
}): void {
  const { repoRoot, resultPath } = params;
  const managed = new Set(params.runnerManaged);
  const commitPaths = selectRegisterCommitPaths(
    params.preexisting,
    params.currentPaths,
    params.runnerManaged,
  );
  const agentPaths = commitPaths.filter((path) => !managed.has(path));

  const outOfScope = inPlaceRegisterOutOfScope({
    repoRoot,
    executionRel: repoRelativePath(repoRoot, params.executionPath),
    resultRel: repoRelativePath(repoRoot, resultPath),
    taskId: params.taskId,
    targets: params.targets,
    paths: agentPaths,
  });
  if (outOfScope.length > 0) {
    const reason = commitScopeViolation(outOfScope, true);
    process.stderr.write(`${reason}\n`);
    recordCommitScopeBlock({ resultPath, paths: outOfScope, reason, inPlace: true });
    throw new InPlaceCommitGuardError(reason);
  }

  // runner が管理するパスのうち、agent が本文を書くのは個票だけである。plan・result と、
  // もとから `ready` で生成される派生ビューは確かめない。
  const ticketRel = params.ticketPath ? repoRelativePath(repoRoot, params.ticketPath) : undefined;
  const candidates = [
    ...agentPaths,
    ...(ticketRel && commitPaths.includes(ticketRel) ? [ticketRel] : []),
  ].filter((path) => !params.readyBefore.has(path));
  const promoted = readyPromotedPaths(repoRoot, candidates);
  if (promoted.length > 0) {
    const reason = readyPromotionViolation(promoted);
    process.stderr.write(`blocked: ${reason}\n`);
    recordReadyPromotionBlock({ resultPath, paths: promoted, reason });
    throw new InPlaceCommitGuardError(reason);
  }
}
