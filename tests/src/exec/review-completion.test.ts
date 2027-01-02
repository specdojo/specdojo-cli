import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  reviewCompletionBlockReason,
  reviewResultVerdict,
  reviewTaskBlockReason,
} from "../../../src/exec/review-completion.js";

function reviewResult(verdict: string): string {
  return `---\nspecdojo:\n  type: exec-result\n  mode: review\n---\n\n# Review\n\n## 3. 判定\n\n- verdict: ${verdict}\n`;
}

describe("reviewCompletionBlockReason", () => {
  it("blocks with the failure detail and next action when grade still failed after retries", () => {
    const actual = reviewCompletionBlockReason({
      verdict: "complete",
      gradeOutcome: {
        action: "failed",
        runId: "review-T-1-a3",
        detail: "docs/a.md: exit 1: CAUSE requires a preceding FINDING",
        attempts: 3,
      },
    });

    expect(actual).toBe(
      "review grade failed after 3 attempt(s): docs/a.md: exit 1: CAUSE requires a preceding FINDING" +
        "; need=fix the grade failure (for example the grade output format) and re-run the review task" +
        "; ref=grade run review-T-1-a3" +
        "; scope=completion of this review task and the tasks that depend on it" +
        "; owner=undetermined (the task has no owner; decide who supplies the missing grade)",
    );
  });

  it("records the stop scope and the supplementing owner of a failed grade", () => {
    const actual = reviewCompletionBlockReason({
      verdict: "complete",
      gradeOutcome: { action: "failed", runId: "review-T-1-a3", detail: "exit 1", attempts: 3 },
      hold: { taskId: "T-1-REVIEW", owner: "QE" },
    });

    expect(actual).toMatch(
      /; ref=grade run review-T-1-a3; scope=completion of review task T-1-REVIEW and the tasks that depend on it; owner=QE$/,
    );
  });

  it("records the stop scope and the supplementing owner of a grade-unavailable verdict", () => {
    const actual = reviewCompletionBlockReason({
      verdict: "grade-unavailable",
      hold: { taskId: "T-1-REVIEW", owner: "QE" },
    });

    expect(actual).toMatch(
      /^review verdict is grade-unavailable; need=\S.*; scope=completion of review task T-1-REVIEW and the tasks that depend on it; owner=QE$/,
    );
  });

  it("states that the owner is undetermined when the task has none", () => {
    const actual = reviewCompletionBlockReason({
      verdict: "grade-unavailable",
      hold: { taskId: "T-1-REVIEW", owner: " " },
    });

    expect(actual).toMatch(/; owner=undetermined \(the task has no owner; /);
  });

  it.each(["grade-stale", "changed-during-review"] as const)(
    "does not add a stop scope to a %s verdict, which is not ungradable",
    (verdict) => {
      const actual = reviewCompletionBlockReason({
        verdict,
        hold: { taskId: "T-1-REVIEW", owner: "QE" },
      });

      expect(actual).not.toMatch(/scope=|owner=/);
    },
  );

  it.each(["grade-stale", "grade-unavailable", "changed-during-review"] as const)(
    "blocks a review whose verdict is %s",
    (verdict) => {
      const actual = reviewCompletionBlockReason({ verdict });

      expect(actual).toMatch(new RegExp(`^review verdict is ${verdict}; need=\\S`));
    },
  );

  it.each(["complete", "complete-with-findings", "incomplete"] as const)(
    "does not block a review whose verdict is %s and whose grade succeeded",
    (verdict) => {
      const actual = reviewCompletionBlockReason({
        verdict,
        gradeOutcome: { action: "executed", runId: "review-T-1" },
      });

      expect(actual).toBeUndefined();
    },
  );

  it("blocks an incomplete review that no human finalize task follows", () => {
    const actual = reviewCompletionBlockReason({
      verdict: "incomplete",
      laterFinalizeTaskIds: [],
      unmetItems: "done_criteria 2 の根拠が\n  本文にない。",
    });

    expect(actual).toBe(
      "review verdict is incomplete and no human finalize task follows this review for the same subject" +
        "; fix=done_criteria 2 の根拠が 本文にない。" +
        "; need=fix the unmet items, then release the claim of the review task and run the review again" +
        "; when the fix does not fit this task, register it yourself with `specdojo register add` " +
        "(no register item is created automatically)",
    );
  });

  it("points to the review result when the unmet items are not recorded, and shortens long ones", () => {
    const unrecorded = reviewCompletionBlockReason({
      verdict: "incomplete",
      laterFinalizeTaskIds: [],
    });
    const long = reviewCompletionBlockReason({
      verdict: "incomplete",
      laterFinalizeTaskIds: [],
      unmetItems: "x".repeat(500),
    });

    expect(unrecorded).toContain("; fix=the unmet items recorded in the review result; need=");
    expect(long).toContain(`; fix=${"x".repeat(400)}...; need=`);
  });

  it("leaves an incomplete review to the human finalize task that follows it", () => {
    const actual = reviewCompletionBlockReason({
      verdict: "incomplete",
      laterFinalizeTaskIds: ["T-1-FINALIZE"],
    });

    expect(actual).toBeUndefined();
  });

  it.each(["complete", "complete-with-findings"] as const)(
    "does not block a %s review that no human finalize task follows",
    (verdict) => {
      const actual = reviewCompletionBlockReason({ verdict, laterFinalizeTaskIds: [] });

      expect(actual).toBeUndefined();
    },
  );

  it("keeps the reason of a pending verdict when no human finalize task follows", () => {
    const actual = reviewCompletionBlockReason({
      verdict: "grade-stale",
      laterFinalizeTaskIds: [],
    });

    expect(actual).toMatch(/^review verdict is grade-stale; need=/);
  });
});

describe("reviewTaskBlockReason", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "specdojo-review-completion-"));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("reads grade-stale from the review result and blocks the review task", async () => {
    const resultPath = path.join(dir, "result.md");
    await writeFile(resultPath, reviewResult("grade-stale"), "utf8");

    const actual = reviewTaskBlockReason({ mode: "review", resultPath });

    expect(reviewResultVerdict(resultPath)).toBe("grade-stale");
    expect(actual).toMatch(/^review verdict is grade-stale; need=run `specdojo grade run`/);
  });

  it("does not inspect results of edit tasks", async () => {
    const resultPath = path.join(dir, "result.md");
    await writeFile(resultPath, reviewResult("grade-stale"), "utf8");

    const actual = reviewTaskBlockReason({ mode: "edit", resultPath });

    expect(actual).toBeUndefined();
  });

  it("blocks an incomplete review without a later human finalize task, with the unmet items", async () => {
    const resultPath = path.join(dir, "result.md");
    await writeFile(
      resultPath,
      "# Review Result\n\n## 2. 判断根拠\n\n- 根拠\n\n## 3. 未充足事項・改善指示\n\n" +
        "- 完了条件 2 が未充足。\n- 表を直す。\n\n## 4. approach に応じた確認\n\n- 確認した。\n\n" +
        "## 5. decision\n\n- verdict: incomplete\n",
      "utf8",
    );

    const actual = reviewTaskBlockReason({
      mode: "review",
      resultPath,
      laterFinalizeTaskIds: () => [],
    });

    expect(actual).toContain("; fix=完了条件 2 が未充足。 表を直す。; need=");
  });

  it("completes an incomplete review when a human finalize task follows or no schedule is given", async () => {
    const resultPath = path.join(dir, "result.md");
    await writeFile(resultPath, reviewResult("incomplete"), "utf8");

    expect(
      reviewTaskBlockReason({ mode: "review", resultPath, laterFinalizeTaskIds: () => ["T-140"] }),
    ).toBeUndefined();
    expect(reviewTaskBlockReason({ mode: "review", resultPath })).toBeUndefined();
    expect(
      reviewTaskBlockReason({ mode: "review", resultPath, laterFinalizeTaskIds: () => undefined }),
    ).toBeUndefined();
  });

  it("looks up the later finalize tasks only when the verdict is incomplete or unreadable", async () => {
    const resultPath = path.join(dir, "result.md");
    await writeFile(resultPath, reviewResult("complete-with-findings"), "utf8");
    let calls = 0;

    const actual = reviewTaskBlockReason({
      mode: "review",
      resultPath,
      laterFinalizeTaskIds: () => {
        calls += 1;
        return [];
      },
    });

    expect(actual).toBeUndefined();
    expect(calls).toBe(0);
  });

  it.each([
    {
      name: "no verdict line",
      content: "# Review\n",
      stated: "review result has no verdict; need=",
    },
    {
      name: "an empty verdict",
      content: "# Review\n\n- verdict:\n",
      stated: "review result has no verdict; need=",
    },
    {
      name: "an unknown verdict",
      content: reviewResult("approve"),
      stated: "review result has an unknown verdict: approve; need=",
    },
    {
      name: "a verdict followed by other text",
      content: reviewResult("complete (see above)"),
      stated: "review result has an unknown verdict: complete (see above); need=",
    },
  ])("blocks a scheduled review with $name", async ({ content, stated }) => {
    const resultPath = path.join(dir, "result.md");
    await writeFile(resultPath, content, "utf8");

    // 後ろに人の確定のタスクがあっても止める。
    for (const later of [[], ["T-140"]]) {
      const actual = reviewTaskBlockReason({
        mode: "review",
        resultPath,
        laterFinalizeTaskIds: () => later,
      });

      expect(actual).toContain(stated);
      expect(actual).toContain("run the review again");
    }
  });

  it("leaves an unreadable verdict alone outside a schedule and for edit tasks", async () => {
    const resultPath = path.join(dir, "result.md");
    await writeFile(resultPath, reviewResult("approve"), "utf8");

    expect(reviewTaskBlockReason({ mode: "review", resultPath })).toBeUndefined();
    expect(
      reviewTaskBlockReason({ mode: "review", resultPath, laterFinalizeTaskIds: () => undefined }),
    ).toBeUndefined();
    expect(
      reviewTaskBlockReason({ mode: "edit", resultPath, laterFinalizeTaskIds: () => [] }),
    ).toBeUndefined();
  });

  it("ignores a verdict placeholder that is not a review verdict", async () => {
    const resultPath = path.join(dir, "result.md");
    await writeFile(resultPath, reviewResult("_TODO_"), "utf8");

    expect(reviewResultVerdict(resultPath)).toBeUndefined();
  });
});
