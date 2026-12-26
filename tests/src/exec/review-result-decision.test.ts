import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { translateRecordedMessage } from "../../../src/exec/messages/index.js";
import {
  failedReviewResultContent,
  overriddenReviewResultContent,
  reviewImprovementsText,
  reviewRationaleText,
} from "../../../src/exec/review-result-decision.js";
import { renderReviewReporterBody } from "../../../src/exec/result-reporter-body.js";
import { renderWatchDiagnosisBody } from "../../../src/exec/watch-diagnosis.js";
import type { ExecEvidence } from "../../../src/exec/evidence.js";
import type { ReviewReporterOutput } from "../../../src/exec/reporter-output.js";
import type { OutputLocale } from "../../../src/shared/output-locale.js";

// 日本語の期待値は、文を表へ移す前の実装（job run と統合後 review）の文面。
const TEMPLATE = readFileSync(
  new URL("../../../docs/ja/specdojo/exec-templates/xrr-template.md", import.meta.url),
  "utf8",
);
const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/u;

function renderedReview(locale: OutputLocale): string {
  return renderReviewReporterBody(
    {
      schema_version: 1,
      mode: "review",
      grade_check: "Fresh.",
      rationale: ["All criteria are met."],
      improvements: [],
      approach: "Checked.",
      verdict: "complete",
    } as ReviewReporterOutput,
    { changes: [], validations: [] } as unknown as ExecEvidence,
    locale,
  );
}

describe("review results decided by the runner", () => {
  it.each([
    {
      subject: "job",
      expected: [
        "job run の review を完了できなかった: agent failed",
        "- runner が review を完了できなかったため統合不可と判断した。",
        "- agent failed",
        "job run の出力は変更していない。",
      ],
    },
    {
      subject: "post",
      expected: [
        "統合後 review を完了できなかった: agent failed",
        "- runner が統合後 review を完了できなかった。",
        "- agent failed",
        "統合済みの出力は変更していない。",
      ],
    },
  ] as const)("fills the scaffold of a failed $subject review", ({ subject, expected }) => {
    const ja = failedReviewResultContent(TEMPLATE, "agent\nfailed", subject);
    for (const line of expected) expect(ja.split("\n")).toContain(line);
    expect(ja).toContain("## 1. 評価結果の確認");
    expect(ja).toContain("- verdict: incomplete");
    expect(ja).not.toContain("_TODO_");

    const en = failedReviewResultContent(TEMPLATE, "agent\nfailed", subject, "en");
    expect(en.split("\n").filter((line) => JAPANESE_RE.test(line))).toEqual([]);
    expect(en).toContain("- verdict: incomplete");
    expect(en).not.toContain("_TODO_");
    expect(en.match(/^## /gmu)).toHaveLength(5);
  });

  it.each(["job", "post"] as const)("fills a failed %s review made from English", (subject) => {
    const template = readFileSync(
      new URL("../../../docs/en/specdojo/exec-templates/xrr-template.md", import.meta.url),
      "utf8",
    );

    // 雛形の言語が違っても、同じ設定なら同じ result になる。
    for (const locale of ["ja", "en"] as const)
      expect(failedReviewResultContent(template, "agent\nfailed", subject, locale)).toBe(
        failedReviewResultContent(TEMPLATE, "agent\nfailed", subject, locale),
      );
  });

  it.each(["ja", "en"] as const)("overrides the verdict of a review written in %s", (written) => {
    const content = renderedReview(written);
    const ja = overriddenReviewResultContent(content, "grade-stale", "hash differs", "ja");
    const en = overriddenReviewResultContent(content, "grade-stale", "hash differs", "en");

    expect(ja).toContain("\n- runner 判定: hash differs\n\n## 4. ");
    expect(en).toContain("\n- Runner decision: hash differs\n\n## 4. ");
    expect(en).toContain("- verdict: grade-stale");
    // 同じ理由は、書いた言語が違っても 1 回だけ残す。
    expect(overriddenReviewResultContent(ja, "grade-stale", "hash differs", "en")).toBe(ja);
    expect(reviewRationaleText(content)).toBe("All criteria are met.");
  });
});

describe("reviewImprovementsText", () => {
  it("reads the unmet items on one line in either language", () => {
    const ja =
      "## 3. 未充足事項・改善指示\n\n- 条件 2 が未充足。\n- 表を直す。\n\n## 4. approach に応じた確認\n";
    const en =
      "## 3. Unmet items and improvement instructions\n\n- Criterion 2 is unmet.\n\n## 4. Checks for the approach\n";

    expect(reviewImprovementsText(ja)).toBe("条件 2 が未充足。 表を直す。");
    expect(reviewImprovementsText(en)).toBe("Criterion 2 is unmet.");
  });

  it("returns nothing for the scaffold placeholder or a missing section", () => {
    expect(reviewImprovementsText(TEMPLATE)).toBe("");
    expect(reviewImprovementsText("## 2. 判断根拠\n\n- 根拠\n")).toBe("");
  });
});

describe("diagnoses recorded in the other language", () => {
  const cases = [
    "診断中。未完了のままなら人が実行記録を確認する。",
    "診断の完了前に見張りが中断した。再診断は同じ止まりにつき 1 回まで。",
    "5 秒の上限で停止。人が記録を確認してください。",
    "診断失敗（exit=1）: boom",
  ];

  it.each(cases)("reports the fixed text %s in English", (proposal) => {
    const line = {
      target: { kind: "schedule-task", id: "T-1" },
      by: "agent",
      status: "failed",
      started_at: "2026-11-14T00:00:00Z",
      proposal,
    } as const;
    expect(renderWatchDiagnosisBody([line], [])).toContain(`>     ${proposal}`);
    expect(renderWatchDiagnosisBody([line], [], "en")).not.toMatch(JAPANESE_RE);
  });

  it("keeps a text that the watch did not write", () => {
    expect(translateRecordedMessage("自由な文", ["watch.diagnosis.running"], "en")).toBe(
      "自由な文",
    );
  });
});
