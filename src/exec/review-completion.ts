import { existsSync, readFileSync } from "node:fs";
import type { ReviewGradeOutcome } from "../review/grade.js";
import { isReviewVerdict, type ReviewVerdict } from "../review/types.js";

// review の verdict のうち、タスクの完了可否を判断していない（保留を表す）値。review result を
// 記録できても、runner はこの verdict のタスクを done にせず blocked にする（PJR-M18B）。
export const PENDING_REVIEW_VERDICTS: ReadonlySet<ReviewVerdict> = new Set<ReviewVerdict>([
  "grade-stale",
  "grade-unavailable",
  "changed-during-review",
]);

const PENDING_VERDICT_NEXT_ACTION: Readonly<Record<string, string>> = {
  "grade-stale":
    "run `specdojo grade run` for the review subject until it succeeds, then re-run the review task",
  "grade-unavailable":
    "repair the unreadable grade result sidecar or re-run `specdojo grade run`, then re-run the review task",
  "changed-during-review":
    "re-run the review task against the current content of the review subject",
};

/** What the runner knows about the review task when it records that the subject is ungradable. */
export type ReviewHoldContext = {
  taskId?: string | undefined;
  /** Owner of the review task in the schedule (the role assigned when the schedule was built). */
  owner?: string | undefined;
};

/**
 * Stop scope and supplementing owner of an ungradable subject, as `; scope=...; owner=...`
 * appended to the block reason (PJR-VJP2). The block reason stays free text, so reasons recorded
 * before these fields were added are read as before. Only the completion of the review task is
 * held; the runner does not stop the deliverable or other tasks itself.
 */
export function reviewHoldScopeAndOwner(context: ReviewHoldContext = {}): string {
  const taskId = context.taskId?.trim();
  const owner = context.owner?.trim();
  const scope = taskId
    ? `completion of review task ${taskId} and the tasks that depend on it`
    : "completion of this review task and the tasks that depend on it";
  return (
    `; scope=${scope}` +
    `; owner=${owner || "undetermined (the task has no owner; decide who supplies the missing grade)"}`
  );
}

/** Read the review verdict recorded in a review result. */
export function reviewResultVerdict(resultPath: string): ReviewVerdict | undefined {
  if (!existsSync(resultPath)) return undefined;
  const value = readFileSync(resultPath, "utf8").match(/^- verdict:\s*(\S+)\s*$/m)?.[1];
  return isReviewVerdict(value) ? value : undefined;
}

/**
 * Decide whether a review task must be blocked instead of completed. A grade that still failed
 * after its retries, or a pending verdict, leaves the subject without a usable grade.
 * Returns the block reason with the next action, or undefined when completion may proceed.
 */
export function reviewCompletionBlockReason(params: {
  verdict: ReviewVerdict | undefined;
  gradeOutcome?: ReviewGradeOutcome;
  hold?: ReviewHoldContext;
}): string | undefined {
  const { verdict, gradeOutcome } = params;
  if (gradeOutcome?.action === "failed") {
    return (
      `review grade failed after ${gradeOutcome.attempts} attempt(s): ${gradeOutcome.detail}` +
      `; need=fix the grade failure (for example the grade output format) and re-run the review task` +
      `; ref=grade run ${gradeOutcome.runId}` +
      reviewHoldScopeAndOwner(params.hold)
    );
  }
  if (verdict && PENDING_REVIEW_VERDICTS.has(verdict)) {
    // 鮮度不足と review 中の変更は評価し直せば進むため、停止範囲と補完担当は評価不能にだけ残す。
    const hold = verdict === "grade-unavailable" ? reviewHoldScopeAndOwner(params.hold) : "";
    return `review verdict is ${verdict}; need=${PENDING_VERDICT_NEXT_ACTION[verdict]}${hold}`;
  }
  return undefined;
}

/** Read the result verdict and decide the block reason for a review-mode task. */
export function reviewTaskBlockReason(params: {
  mode: string | undefined;
  resultPath: string;
  gradeOutcome?: ReviewGradeOutcome;
  hold?: ReviewHoldContext;
}): string | undefined {
  if (params.mode !== "review") return undefined;
  return reviewCompletionBlockReason({
    verdict: reviewResultVerdict(params.resultPath),
    ...(params.gradeOutcome ? { gradeOutcome: params.gradeOutcome } : {}),
    ...(params.hold ? { hold: params.hold } : {}),
  });
}
