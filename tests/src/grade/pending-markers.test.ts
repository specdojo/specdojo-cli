import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseGradeDocument } from "../../../src/grade/core.js";
import { scanDecisionMarkers } from "../../../src/grade/pending-markers.js";
import { deterministicResults } from "../../../src/grade/plan.js";
import type { ReviewViewpointsDoc } from "../../../src/review/types.js";

const VIEWPOINTS: ReviewViewpointsDoc = {
  id: "test:viewpoints",
  type: "standard",
  status: "draft",
  viewpoints: [
    {
      id: "vp-qe-config-validity",
      role: "QE",
      category: "quality",
      title: "Config",
      check: "Config",
      evidence: "Config",
      default_severity: "major",
      evaluation: "deterministic",
    },
  ],
};

function markdown(body: string, status = "draft"): ReturnType<typeof parseGradeDocument> {
  return parseGradeDocument(
    `---\nspecdojo:\n  id: test:doc\n  type: requirement\n  status: ${status}\n---\n\n${body}`,
    "doc.md",
  );
}

function findingsOf(document: ReturnType<typeof parseGradeDocument>, locale?: "ja" | "en") {
  const [result] = deterministicResults(document, VIEWPOINTS, "deliverable", locale);
  return result?.findings ?? [];
}

function counts(body: string): { pending: number; incomplete: number } {
  const scan = scanDecisionMarkers(markdown(body));
  return { pending: scan.pending.length, incomplete: scan.incomplete.length };
}

describe("markers waiting for a decision", () => {
  it.each([
    ["a paragraph", "_UNDECIDED_: 上限の時間。決める人: `PO`、決める時機: 試用の 1 か月目の後。"],
    ["a list item", "- _ASSUMPTION_: 1 名で運用する。決める人: PO、決める時機: 公開の前。"],
    [
      "child list items",
      "- _UNDECIDED_: 上限の時間\n  - 決める人: `PO`\n  - 決める時機: 公開の前\n",
    ],
    ["labels in parentheses", "上限は _UNDECIDED_（決める人: `PO`、決める時機: 公開の前）とする。"],
    ["English labels", "_UNDECIDED_: The limit. Decided by: `PO`; decided when: before release."],
    [
      "table columns",
      "| 論点 | 当面の扱い | 決定期限 | 担当 |\n| --- | --- | --- | --- |\n| _UNDECIDED_: 上限 | 記録だけ | 公開の前 | `PO` |\n",
    ],
    [
      "English table columns",
      "| Issue | Decided by | Decision deadline |\n| --- | --- | --- |\n| _UNDECIDED_: limit | `PO` | Before release |\n",
    ],
    [
      "labels in a table cell",
      "| 論点 | 当面の扱い |\n| --- | --- |\n| _UNDECIDED_: 上限 | 記録だけ。決める人: `PO`、決める時機: 公開の前 |\n",
    ],
  ])("reads who decides and when from %s", (_label, body) => {
    expect(counts(body)).toEqual({ pending: 1, incomplete: 0 });
    expect(findingsOf(markdown(body))).toEqual([]);
  });

  it.each([
    ["nothing is written", "_UNDECIDED_: 上限の時間。"],
    ["only the decider is written", "_ASSUMPTION_: 1 名。決める人: `PO`。"],
    ["only the timing is written", "_ASSUMPTION_: 1 名。決める時機: 公開の前。"],
    ["a value is a blank", "_UNDECIDED_: 上限。決める人: 未定、決める時機: 公開の前。"],
    ["a value is a placeholder", "_UNDECIDED_: 上限。決める人: _TODO_、決める時機: 公開の前。"],
    ["the labels only explain the notation", "_UNDECIDED_: 上限。`決める人: PO、決める時機: 後`"],
    [
      "a table cell is blank",
      "| 論点 | 決定期限 | 担当 |\n| --- | --- | --- |\n| _UNDECIDED_: 上限 | - | `PO` |\n",
    ],
    [
      "the columns are about measuring, not deciding",
      "| 要件 | 判定時期 | 担当 |\n| --- | --- | --- |\n| _ASSUMPTION_: 95% | 毎月 | `PO` |\n",
    ],
  ])("stays major when %s", (_label, body) => {
    expect(counts(body)).toEqual({ pending: 0, incomplete: 1 });
    expect(findingsOf(markdown(body)).map(({ severity }) => severity)).toEqual(["major"]);
  });

  it("does not lend the decision of one marker to another in the same paragraph", () => {
    const body = "_UNDECIDED_: 上限。_ASSUMPTION_: 1 名。決める人: `PO`、決める時機: 公開の前。";
    const scan = scanDecisionMarkers(markdown(body));
    expect(scan.incomplete.map(({ marker }) => marker)).toEqual(["_UNDECIDED_"]);
    expect(scan.pending.map(({ marker }) => marker)).toEqual(["_ASSUMPTION_"]);
  });

  it("links a marker to the decision that names its ID, including a range of IDs", () => {
    const row = (id: string): string => `| \`${id}\` | _UNDECIDED_: 秒以内 |\n`;
    const body =
      `| ID | 基準 |\n| --- | --- |\n${row("nfr-perf-001")}${row("nfr-perf-003")}${row("nfr-perf-004")}\n` +
      "| 論点 | 当面の扱い | 直す要件ID |\n| --- | --- | --- |\n" +
      "| _UNDECIDED_: 応答時間 | 決める人: `PO`、決める時機: 公開の前 | `nfr-perf-001`〜`nfr-perf-003` |\n";
    const scan = scanDecisionMarkers(markdown(body));
    expect(scan.pending).toHaveLength(3);
    expect(scan.incomplete.map(({ anchor }) => anchor)).toEqual([row("nfr-perf-004").trim()]);
  });

  it("applies a decision shared by one marker only within its chapter", () => {
    const shared = "この章の `_ASSUMPTION_` は、決める人: `PO`、決める時機: 試用の終わり。";
    const body = `## 1. 前提\n\n${shared}\n\n- _ASSUMPTION_: 1 名\n- _UNDECIDED_: 上限\n\n## 2. 基準\n\n- _ASSUMPTION_: 95%\n`;
    const scan = scanDecisionMarkers(markdown(body));
    expect(scan.pending.map(({ anchor }) => anchor)).toEqual(["- _ASSUMPTION_: 1 名"]);
    expect(scan.incomplete.map(({ anchor }) => anchor)).toEqual([
      "- _UNDECIDED_: 上限",
      "- _ASSUMPTION_: 95%",
    ]);
  });

  it("reads markers of a YAML document from comments and values", () => {
    const document = parseGradeDocument(
      "id: test:data\ntype: data\nstatus: draft\nrulebook: none\n" +
        "# _ASSUMPTION_: 通貨は円だけ。\n# 決める人: PO、決める時機: 公開の前。\n" +
        "timeout_seconds: _UNDECIDED_ # 決める人: ARC、決める時機: 公開の前\n" +
        "max_parallel: _UNDECIDED_\n",
      "data.yaml",
    );
    const scan = scanDecisionMarkers(document);
    expect(scan.pending.map(({ line }) => line)).toEqual([5, 7]);
    expect(scan.incomplete.map(({ line }) => line)).toEqual([8]);
  });
});

describe("placeholder finding", () => {
  const PENDING = "_UNDECIDED_: 上限。決める人: `PO`、決める時機: 公開の前。";

  it("records pending markers with their lines instead of reporting them", () => {
    const document = markdown(`# Title\n\n${PENDING}\n`);
    expect(findingsOf(document)).toEqual([]);
    const [entry] = scanDecisionMarkers(document).pending;
    expect(entry).toEqual({ marker: "_UNDECIDED_", line: expect.any(Number), anchor: PENDING });
    expect(document.body.split("\n")[entry!.line - 1]).toBe(PENDING);
  });

  it("keeps one major finding for everything the writer has to fill in", () => {
    const body = `# Title\n\n${PENDING}\n\n_ASSUMPTION_: 1 名\n\n_TODO_: 担当を書く\n`;
    for (const locale of ["ja", "en"] as const) {
      const findings = findingsOf(markdown(body), locale);
      expect(findings).toHaveLength(1);
      expect(findings[0]!.severity).toBe("major");
      expect(findings[0]!.message).toContain("_TODO_");
      expect(findings[0]!.message).toContain("_ASSUMPTION_");
      expect(findings[0]!.message).not.toContain("_UNDECIDED_");
    }
  });

  it.each([
    ["a pending marker", PENDING, []],
    ["a marker without who decides and when", "_ASSUMPTION_: 1 名", ["major"]],
    ["_TODO_", "_TODO_: 担当を書く", ["major"]],
  ])("judges %s of a ready document as in a draft", (_label, line, severities) => {
    for (const status of ["draft", "ready"]) {
      const findings = findingsOf(markdown(`# Title\n\n${line}\n`, status));
      expect(findings.map(({ severity }) => severity)).toEqual(severities);
    }
  });
});

// 型の書き方と判定が食い違わないことを、見本を成果物として検査して確かめる。
describe.each(["ja", "en"])("samples of nfr, sac, bac and imp in %s", (locale) => {
  const directory = join(import.meta.dirname, "../../../docs", locale, "specdojo/samples");
  const samples = readdirSync(directory).filter((name) =>
    /^(?:nfr-|sac-|bac-|imp-|kinuya-accounting-bac-).*\.md$/.test(name),
  );

  it.each(samples)("%s has only markers waiting for a decision", (name) => {
    const path = join(directory, name);
    const scan = scanDecisionMarkers(parseGradeDocument(readFileSync(path, "utf8"), path));
    expect(scan.todoLines).toEqual([]);
    expect(scan.incomplete.map(({ line, anchor }) => `${line}: ${anchor}`)).toEqual([]);
  });
});
