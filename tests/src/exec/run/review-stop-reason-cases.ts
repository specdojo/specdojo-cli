// review の止まる理由が重なる組み合わせと、残るべき理由。隔離した実行（runPreparedTask）と隔離しない
// 実行（runInPlaceMode）のテストが同じ表を使い、残る理由の順がそろっていることを確かめる。
import type { ReviewGradeOutcome } from "../../../../src/review/grade.js";

export type ReviewStopReasonCase = {
  name: string;
  /** Verdict line that the review agent records; empty to leave the line out. */
  verdictLine: string;
  gradeOutcome?: ReviewGradeOutcome;
  /** The review subject changes while the review runs. */
  changesSubject: boolean;
  /** The agent rewrites the result frontmatter, so the result no longer matches its scaffold. */
  breaksFrontmatter: boolean;
  /** Texts that the remaining reason contains. */
  expected: readonly string[];
};

const SUBJECT_CHANGED = "the content of the review subject changed after the review started";
const RESULT_INCOMPLETE = "agent exited 0 but result is incomplete";

const HOLDS: readonly Pick<
  ReviewStopReasonCase,
  "name" | "verdictLine" | "gradeOutcome" | "expected"
>[] = [
  {
    name: "a failed grade",
    verdictLine: "- verdict: complete",
    gradeOutcome: { action: "failed", attempts: 2, detail: "bad format", runId: "grade-run-1" },
    expected: ["review grade failed after 2 attempt(s): bad format; need="],
  },
  {
    name: "a pending verdict",
    verdictLine: "- verdict: grade-stale",
    expected: ["review verdict is grade-stale; need="],
  },
  {
    name: "an incomplete verdict without a later finalize task",
    verdictLine: "- verdict: incomplete",
    expected: ["review verdict is incomplete and no human finalize task follows", "; need="],
  },
  {
    name: "no verdict",
    verdictLine: "",
    expected: ["review result has no verdict; need="],
  },
  {
    name: "an unknown verdict",
    verdictLine: "- verdict: approve",
    expected: ["review result has an unknown verdict: approve; need="],
  },
  {
    // The same marker also makes the result unfilled.
    name: "an unfilled verdict",
    verdictLine: "- verdict: _TODO_",
    expected: ["review result has an unknown verdict: _TODO_; need="],
  },
];

const OVERLAPS = [
  { name: "alone", changesSubject: false, breaksFrontmatter: false },
  { name: "with a changed subject", changesSubject: true, breaksFrontmatter: false },
  { name: "with a changed frontmatter", changesSubject: false, breaksFrontmatter: true },
  { name: "with both", changesSubject: true, breaksFrontmatter: true },
] as const;

export const REVIEW_STOP_REASON_CASES: readonly ReviewStopReasonCase[] = [
  ...HOLDS.flatMap((hold) =>
    OVERLAPS.map((overlap) => ({ ...hold, ...overlap, name: `${hold.name} ${overlap.name}` })),
  ),
  {
    name: "a changed subject alone",
    verdictLine: "- verdict: complete",
    changesSubject: true,
    breaksFrontmatter: false,
    expected: ["review verdict is changed-during-review", SUBJECT_CHANGED],
  },
  {
    name: "a changed subject with a changed frontmatter",
    verdictLine: "- verdict: complete",
    changesSubject: true,
    breaksFrontmatter: true,
    expected: [SUBJECT_CHANGED],
  },
  {
    name: "a changed frontmatter alone",
    verdictLine: "- verdict: complete",
    changesSubject: false,
    breaksFrontmatter: true,
    expected: [RESULT_INCOMPLETE],
  },
];

/** What the review agent leaves in the result for one case. */
export function reviewedResult(
  scaffold: string,
  stop: Pick<ReviewStopReasonCase, "verdictLine" | "breaksFrontmatter">,
): string {
  const reviewed = scaffold.replace(/^- verdict:.*$/mu, stop.verdictLine);
  return stop.breaksFrontmatter ? reviewed.replace(/^ {2}agent:.*$/mu, "  agent: other") : reviewed;
}
