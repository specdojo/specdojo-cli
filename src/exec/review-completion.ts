import { existsSync, readFileSync } from "node:fs";
import type { ReviewGradeOutcome } from "../review/grade.js";
import { isReviewVerdict, REVIEW_VERDICTS, type ReviewVerdict } from "../review/types.js";
import { reviewImprovementsText } from "./review-result-decision.js";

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

/** Text on the verdict line of a review result; empty when the line or its value is missing. */
function recordedVerdictText(resultPath: string): string {
  if (!existsSync(resultPath)) return "";
  return (
    readFileSync(resultPath, "utf8")
      .match(/^- verdict:(.*)$/m)?.[1]
      ?.trim() ?? ""
  );
}

const RECORDED_VERDICT_LIMIT = 100;

/** Block reason of a review that recorded no verdict, or a value that is not a review verdict. */
function unreadableVerdictReason(recorded: string): string {
  const text = recorded.replace(/\s+/gu, " ").trim();
  const shown =
    text.length > RECORDED_VERDICT_LIMIT ? `${text.slice(0, RECORDED_VERDICT_LIMIT)}...` : text;
  return (
    (shown ? `review result has an unknown verdict: ${shown}` : "review result has no verdict") +
    `; need=release the claim of the review task and run the review again so that the result has ` +
    `a line \`- verdict: <value>\` with one of ${REVIEW_VERDICTS.join(", ")} and nothing after it`
  );
}

const UNMET_ITEMS_LIMIT = 400;

/**
 * Block reason of an `incomplete` review that no person confirms afterwards (PJR-7TJR). It names
 * what to fix and how to register the fix; the runner creates no register item itself.
 */
function unconfirmedIncompleteReason(unmetItems: string | undefined): string {
  const unmet = (unmetItems ?? "").replace(/\s+/gu, " ").trim();
  const fix = unmet.length > UNMET_ITEMS_LIMIT ? `${unmet.slice(0, UNMET_ITEMS_LIMIT)}...` : unmet;
  return (
    `review verdict is incomplete and no human finalize task follows this review for the same subject` +
    `; fix=${fix || "the unmet items recorded in the review result"}` +
    `; need=fix the unmet items, then release the claim of the review task and run the review again` +
    `; when the fix does not fit this task, register it yourself with \`specdojo register add\` ` +
    `(no register item is created automatically)`
  );
}

/**
 * Decide whether a review task must be blocked instead of completed. A grade that still failed
 * after its retries, or a pending verdict, leaves the subject without a usable grade. An
 * `incomplete` verdict is left to the person who confirms the subject afterwards; when no such
 * task follows, the review is blocked so that the unmet subject is not recorded as done. A
 * scheduled review without a readable verdict made no decision, so it is blocked as well.
 * Returns the block reason with the next action, or undefined when completion may proceed.
 */
export function reviewCompletionBlockReason(params: {
  verdict: ReviewVerdict | undefined;
  gradeOutcome?: ReviewGradeOutcome;
  hold?: ReviewHoldContext;
  /**
   * Human finalize tasks that follow this review for the same subject. Omit it when the caller
   * has no schedule to look at; an `incomplete` verdict then completes as before.
   */
  laterFinalizeTaskIds?: readonly string[];
  /** Unmet items recorded in the review result, for the block reason. */
  unmetItems?: string;
  /**
   * Text on the verdict line (empty when there is none) of a scheduled review whose `verdict` is
   * undefined. Omit it for a review outside a schedule, which then completes as before.
   */
  unreadableVerdict?: string;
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
  if (verdict === undefined && params.unreadableVerdict !== undefined) {
    return unreadableVerdictReason(params.unreadableVerdict);
  }
  if (verdict && PENDING_REVIEW_VERDICTS.has(verdict)) {
    // 鮮度不足と review 中の変更は評価し直せば進むため、停止範囲と補完担当は評価不能にだけ残す。
    const hold = verdict === "grade-unavailable" ? reviewHoldScopeAndOwner(params.hold) : "";
    return `review verdict is ${verdict}; need=${PENDING_VERDICT_NEXT_ACTION[verdict]}${hold}`;
  }
  if (verdict === "incomplete" && params.laterFinalizeTaskIds?.length === 0) {
    return unconfirmedIncompleteReason(params.unmetItems);
  }
  return undefined;
}

/** Read the result verdict and decide the block reason for a review-mode task. */
export function reviewTaskBlockReason(params: {
  mode: string | undefined;
  resultPath: string;
  gradeOutcome?: ReviewGradeOutcome;
  hold?: ReviewHoldContext;
  /**
   * Looks up the human finalize tasks that follow this review for the same subject. It is
   * called only for an `incomplete` or unreadable verdict. Omit it, or return undefined, for a
   * task outside a schedule: no finalize task can follow it, so its absence is no reason to block
   * (PJR-4C46), and an unreadable verdict is left to the person who ran the review (PJR-R9C2).
   */
  laterFinalizeTaskIds?: () => readonly string[] | undefined;
}): string | undefined {
  if (params.mode !== "review") return undefined;
  const verdict = reviewResultVerdict(params.resultPath);
  const laterFinalizeTaskIds =
    verdict === undefined || verdict === "incomplete" ? params.laterFinalizeTaskIds?.() : undefined;
  return reviewCompletionBlockReason({
    verdict,
    ...(params.gradeOutcome ? { gradeOutcome: params.gradeOutcome } : {}),
    ...(params.hold ? { hold: params.hold } : {}),
    ...(laterFinalizeTaskIds && verdict === undefined
      ? { unreadableVerdict: recordedVerdictText(params.resultPath) }
      : {}),
    ...(laterFinalizeTaskIds && verdict === "incomplete"
      ? {
          laterFinalizeTaskIds,
          unmetItems: reviewImprovementsText(readFileSync(params.resultPath, "utf8")),
        }
      : {}),
  });
}
