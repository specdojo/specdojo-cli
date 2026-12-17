import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  applyGradeSubmission,
  buildGradeSubmissionFromAnalysis,
  parseGradeExecutorAnalysis,
  validateGradeReporterFidelity,
  validateGradeSubmission,
} from "../../../src/grade/apply.js";
import { renderGradePlan, renderGradeReporterPlan } from "../../../src/grade/plan.js";
import { readGradeResultForDocument } from "../../../src/grade/result.js";
import { loadViewpoints } from "../../../src/grade/targets.js";
import type { StoredGradeFinding } from "../../../src/shared/grade-result.js";
import { writeGradeRunFixture } from "../../helpers/grade-run-fixture.js";
import { buildValidator } from "../../helpers/schema.js";

const originalCwd = process.cwd();
const validateResult = buildValidator("docs/specdojo/schemas/v1/grade-result.schema.yaml");
const FRONTMATTER =
  "---\nspecdojo:\n  id: test:document\n  type: project\n  status: draft\n  rulebook: none\n---\n\n";
const BODY = [
  "# Example", // 1
  "",
  "## 1. Table", // 3
  "",
  "| name | value |", // 5
  "| ---- | ----- |",
  "| a    | same  |", // 7
  "| b    | same  |",
  "",
  "## 2. Text", // 10
  "",
  "Only here.", // 12
  "",
].join("\n");

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-finding-location-"));
  writeGradeRunFixture(root);
  writeDocument(BODY);
  process.chdir(root);
});

afterEach(() => {
  process.chdir(originalCwd);
  rmSync(root, { recursive: true, force: true });
});

function writeDocument(body: string): void {
  writeFileSync(join(root, "document.md"), `${FRONTMATTER}${body}`, "utf8");
}

function markers(line: number, quote?: string): string {
  return `[VIEWPOINT vp-content]\nLEVEL: 3\nFINDING minor line=${line}: 例を足す。\n${quote !== undefined ? `QUOTE: ${quote}\n` : ""}[END VIEWPOINT]\n`;
}

function convert(executorOutput: string) {
  return buildGradeSubmissionFromAnalysis({
    executorOutput,
    viewpoints: loadViewpoints("test"),
    target: "deliverable",
    expectedPath: "document.md",
  }).submission!;
}

async function apply(
  line: number,
  quote?: string,
): Promise<{ finding: StoredGradeFinding; score: number; notes: string[] }> {
  const notes: string[] = [];
  await applyGradeSubmission({
    submission: convert(markers(line, quote)),
    viewpoints: loadViewpoints("test"),
    target: "deliverable",
    project: "test",
    gradedBy: "actual-grader",
    resultsDirectory: "execution/grade/results",
    onLocationNote: (note) => notes.push(note),
  });
  const result = readGradeResultForDocument({ documentPath: "document.md", project: "test" })!;
  expect(validateResult(result), JSON.stringify(validateResult.errors)).toBe(true);
  return { finding: result.findings[0], score: result.score, notes };
}

describe("grade apply finding location", () => {
  it("moves the line to the only line that has the quote without changing the score", async () => {
    const plain = await apply(11);
    const quoted = await apply(5, "Only here.");
    expect(quoted.finding).toMatchObject({ line: 12, anchor: "Only here.", quote: "Only here." });
    expect(quoted.finding.message).toBe(plain.finding.message);
    expect(quoted.score).toBe(plain.score);
    expect(quoted.notes).toEqual([]);
  });

  it("takes the match nearest to the declared line", async () => {
    expect((await apply(7, "same")).finding.line).toBe(7);
    expect((await apply(9, "same")).finding.line).toBe(8);
  });

  it.each(["`Only here.`", "「Only here.」", "12 | Only here.", "Only he…"])(
    "accepts the decorated quote %s",
    async (quote) => {
      const { finding, notes } = await apply(1, quote);
      expect(finding.line).toBe(12);
      expect(notes).toEqual([]);
    },
  );

  it("keeps the declared line and reports a quote missing from the document", async () => {
    const { finding, notes } = await apply(8, "Not in the document");
    expect(finding).toMatchObject({ line: 8, anchor: "| b    | same  |" });
    expect(finding.quote).toBeUndefined();
    expect(notes).toEqual([expect.stringContaining("quote not found in the document")]);
    expect(notes[0]).toContain("document.md: F001 (vp-content)");
  });

  it.each([
    [6, 7],
    [9, 8],
    [2, 1],
    [11, 12],
    [99, 12],
  ])("records content instead of the contentless line %i", async (declared, recorded) => {
    const { finding, notes } = await apply(declared);
    expect(finding.line).toBe(recorded);
    expect(finding.anchor).toBe(BODY.split("\n")[recorded - 1]);
    expect(notes).toEqual([]);
  });

  it("ignores a quote without a finding or text, and rejects one that is not a string", () => {
    const viewpoint = parseGradeExecutorAnalysis(
      "[VIEWPOINT vp-content]\nQUOTE: early\nLEVEL: 3\nFINDING minor line=1: 例。\nQUOTE:\n[END VIEWPOINT]\n",
    ).viewpoints[0];
    expect(viewpoint.findings).toEqual([{ severity: "minor", line: 1, message: "例。" }]);
    const submission = convert(markers(1, "Example"));
    Object.assign(submission.documents[0].viewpoints[0].findings![0], { quote: 1 });
    expect(
      validateGradeSubmission(submission, loadViewpoints("test"), "deliverable").map(
        (issue) => issue.message,
      ),
    ).toEqual(["quote must be a string when present"]);
  });

  it("requires a reporter to keep the quote", () => {
    const executorOutput = markers(12, "Only here.");
    const submission = convert(executorOutput);
    const options = {
      executorOutput,
      submission,
      viewpoints: loadViewpoints("test"),
      target: "deliverable" as const,
      expectedPath: "document.md",
    };
    expect(validateGradeReporterFidelity(options)).toEqual([]);
    delete submission.documents[0].viewpoints[0].findings![0].quote;
    expect(validateGradeReporterFidelity(options)).toEqual([
      expect.objectContaining({ message: expect.stringContaining("quote executor=") }),
    ]);
  });
});

describe("grade plan finding location", () => {
  const options = () => ({
    target: "deliverable" as const,
    path: "document.md",
    viewpoints: loadViewpoints("test"),
    projectId: "test",
  });

  function priorFindings(): Array<Record<string, unknown>> {
    const json = renderGradePlan(options()).match(
      /### 3\.1\. 前回の指摘\n[\s\S]*?```json\n([\s\S]*?)\n```/,
    )?.[1];
    return JSON.parse(json ?? "[]") as Array<Record<string, unknown>>;
  }

  it.each([false, true])(
    "asks for the target line and a quote (embedded: %s)",
    (embedDocuments) => {
      const plan = renderGradePlan({ ...options(), embedDocuments });
      expect(plan).toContain("指摘の対象そのものの行番号 `line`");
      expect(plan).not.toContain("対象直前");
      expect(plan).toContain("Frontmatter とその直後の空行を除く本文の1始まりの行番号");
      expect(plan).toContain("足すべき章の見出しの行を示す");
      expect(plan).toContain("QUOTE: <対象の行から写した短い引用>");
      expect(plan.includes("H1 より前の行数を引く")).toBe(!embedDocuments);
    },
  );

  it("tells a reporter to copy the quote", () => {
    expect(renderGradeReporterPlan(options())).toContain("finding の `quote` に一字一句コピー");
  });

  it("shows the current line of a previous finding that moved", async () => {
    await apply(12);
    writeDocument(BODY.replace("## 1. Table", "Added.\n\n## 1. Table"));
    expect(priorFindings()).toEqual([
      {
        severity: "minor",
        rule: "vp-content",
        line: 14,
        anchor: "Only here.",
        message: "例を足す。",
      },
    ]);
  });

  it("marks a previous finding whose line is gone instead of showing a line", async () => {
    await apply(12);
    writeDocument(BODY.replace("Only here.", "Rewritten."));
    expect(priorFindings()).toEqual([
      {
        severity: "minor",
        rule: "vp-content",
        location: "changed-after-previous-grade",
        previous_anchor: "Only here.",
        message: "例を足す。",
      },
    ]);
  });
});
