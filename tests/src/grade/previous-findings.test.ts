import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyGradeSubmission,
  buildGradeSubmissionFromAnalysis,
} from "../../../src/grade/apply.js";
import type { GradeSubmission } from "../../../src/grade/core.js";
import { registerGradeCommand } from "../../../src/grade/grade.js";
import { renderGradePlan } from "../../../src/grade/plan.js";
import {
  holdRecheckLevels,
  holdRecheckVerdict,
  mergeRecheck,
  restatedFindingNotes,
} from "../../../src/grade/previous-findings.js";
import {
  readGradeResultForDocument,
  writeGradeResult,
  type GradeResult,
} from "../../../src/grade/result.js";
import { loadViewpoints } from "../../../src/grade/targets.js";
import {
  resolveGradingPlanActor as resolveActor,
  type runAgentPlan,
} from "../../../src/exec/agent-plan.js";
import type { ReviewViewpointsDoc } from "../../../src/review/types.js";
import { dump, load } from "../../../src/shared/yaml.js";
import { writeGradeRunFixture } from "../../helpers/grade-run-fixture.js";
import { buildValidator } from "../../helpers/schema.js";

const originalCwd = process.cwd();
const validateResult = buildValidator("docs/specdojo/schemas/v1/grade-result.schema.yaml");
const DOCUMENT = "document.md";
const FRONTMATTER =
  "---\nspecdojo:\n  id: test:document\n  type: project\n  status: draft\n  rulebook: none\n---\n\n";
const BODY = "# Example\n\n## 1. Scope\n\nThe owner approves it.\n\nThe limit is ten.\n";

type Finding = { severity: "major" | "minor"; message: string; quote?: string; line?: number };

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-previous-findings-"));
  writeGradeRunFixture(root);
  writeDocument(BODY);
  process.chdir(root);
});

afterEach(() => {
  vi.restoreAllMocks();
  process.exitCode = undefined;
  process.chdir(originalCwd);
  rmSync(root, { recursive: true, force: true });
});

function writeDocument(body: string): void {
  writeFileSync(join(root, DOCUMENT), `${FRONTMATTER}${body}`, "utf8");
}

function markers(level: number, findings: Finding[]): string {
  return [
    "[VIEWPOINT vp-content]",
    `LEVEL: ${level}`,
    ...findings.flatMap((finding) => [
      `FINDING ${finding.severity} line=${finding.line ?? 5}: ${finding.message}`,
      ...(finding.quote ? [`QUOTE: ${finding.quote}`] : []),
    ]),
    "[END VIEWPOINT]",
    "",
  ].join("\n");
}

function convert(level: number, findings: Finding[]): GradeSubmission {
  return buildGradeSubmissionFromAnalysis({
    executorOutput: markers(level, findings),
    viewpoints: loadViewpoints("test"),
    target: "deliverable",
    expectedPath: DOCUMENT,
  }).submission!;
}

function readResult(): GradeResult {
  return readGradeResultForDocument({ documentPath: DOCUMENT, project: "test" })!;
}

async function apply(
  level: number,
  findings: Finding[],
  options: { withoutPreviousFindings?: boolean } = {},
): Promise<{ result: GradeResult; notes: string[] }> {
  const notes: string[] = [];
  await applyGradeSubmission({
    submission: convert(level, findings),
    viewpoints: loadViewpoints("test"),
    target: "deliverable",
    project: "test",
    gradedBy: "actual-grader",
    resultsDirectory: "execution/grade/results",
    onNote: (note) => notes.push(note),
    ...options,
  });
  const result = readResult();
  expect(validateResult(result), JSON.stringify(validateResult.errors)).toBe(true);
  return { result, notes };
}

const major: Finding = {
  severity: "major",
  message: "承認の時点がありません。",
  quote: "The owner approves it.",
};
const minor: Finding = {
  severity: "minor",
  message: "上限の根拠がありません。",
  quote: "The limit is ten.",
};

describe("restated previous findings", () => {
  it("keeps the wording and severity of a finding quoted from the current document", async () => {
    await apply(2, [major]);
    writeDocument(BODY.replace("## 1. Scope", "Added.\n\n## 1. Scope"));
    const { result, notes } = await apply(3, [{ ...major, severity: "minor" }]);
    expect(result.findings).toEqual([
      expect.objectContaining({
        severity: "major",
        message: major.message,
        line: 7,
        anchor: "The owner approves it.",
      }),
    ]);
    expect(result.viewpoints["vp-content"].level).toBe(2);
    expect(result.previous_findings).toEqual({ shown: 1, restated: 1, dropped: 0 });
    expect(notes).toEqual([]);
  });

  it.each([
    ["no quote", undefined, "no-quote"],
    ["a quote missing from the document", "The owner approves it.", "quote-not-found"],
  ])("drops a restated finding with %s and keeps the others", async (_name, quote, reason) => {
    const { result: before } = await apply(2, [major, minor]);
    writeDocument(BODY.replace("The owner approves it.", "The owner approves it on Friday"));
    const { result, notes } = await apply(2, [{ ...major, quote }, minor]);
    expect(result.findings.map((finding) => finding.message)).toEqual([minor.message]);
    expect(result.finding_counts).toMatchObject({ major: 0, minor: 1 });
    // 外した major は残った minor より重い。直ったとは言えないため、level と verdict を良くしない。
    expect(result.viewpoints["vp-content"].level).toBe(2);
    expect(result).toMatchObject({ score: before.score, verdict: before.verdict });
    expect(result.recheck).toEqual([
      {
        viewpoint: "vp-content",
        level: 2,
        findings: [{ severity: "major", reason, message: major.message }],
      },
    ]);
    expect(result.level_corrections).toBeUndefined();
    expect(result.previous_findings).toEqual({ shown: 2, restated: 2, dropped: 1 });
    expect(notes).toEqual([
      expect.stringContaining(
        `document.md: dropped a previous finding (vp-content, major, ${reason})`,
      ),
      expect.stringContaining("dropped 1 of 2 restated previous findings"),
      expect.stringContaining("recheck needed for vp-content (level 2)"),
    ]);
  });

  it("keeps a lower declared level that the dropped finding did not cause", async () => {
    await apply(2, [major, minor]);
    const { result } = await apply(1, [{ ...major, quote: undefined }, minor]);
    expect(result.viewpoints["vp-content"].level).toBe(1);
  });

  it.each([
    [3, minor, undefined, "no-quote"],
    [3, minor, "The limit was ten.", "quote-not-found"],
    [2, major, undefined, "no-quote"],
    [2, major, "The owner approved it.", "quote-not-found"],
    [1, major, undefined, "no-quote"],
    [1, major, "The owner approved it.", "quote-not-found"],
  ])(
    "holds level %i for a recheck when every finding is dropped (%#)",
    async (level, finding, quote, reason) => {
      const { result: before } = await apply(level, [finding]);
      const { result, notes } = await apply(level, [{ ...finding, quote }]);
      expect(result.findings).toEqual([]);
      expect(result.finding_counts).toMatchObject({ major: 0, minor: 0 });
      expect(result.viewpoints["vp-content"].level).toBe(level);
      expect(result.recheck).toEqual([
        {
          viewpoint: "vp-content",
          level,
          findings: [{ severity: finding.severity, reason, message: finding.message }],
        },
      ]);
      expect(result).toMatchObject({ score: before.score, verdict: before.verdict });
      expect(notes.at(-1)).toContain(`recheck needed for vp-content (level ${level})`);
      expect(notes.at(-1)).toContain(
        "specdojo grade run --project test --target deliverable --path document.md --run-id <new-run-id> --without-previous-findings",
      );
    },
  );

  it("keeps the previous severity of a dropped finding restated as a lighter one", async () => {
    await apply(2, [major]);
    const { result } = await apply(3, [{ ...major, severity: "minor", quote: undefined }]);
    expect(result.recheck).toMatchObject([{ level: 2, findings: [{ severity: "major" }] }]);
    expect(result.viewpoints["vp-content"].level).toBe(2);
    expect(result.verdict).not.toBe("pass");
  });

  it("does not ask for a recheck when a finding as heavy as the dropped one is left", async () => {
    await apply(2, [major, minor]);
    const { result } = await apply(2, [major, { ...minor, quote: undefined }]);
    expect(result.recheck).toBeUndefined();
    expect(result.viewpoints["vp-content"].level).toBe(2);
  });

  it.each([
    ["a clean grade", 4, [], 4],
    ["a grade with a new finding", 3, [minor], 3],
  ] as const)("clears the recheck with %s without the previous findings", async (...args) => {
    const [, level, findings, expected] = args;
    await apply(2, [major]);
    await apply(2, [{ ...major, quote: undefined }]);
    const { result, notes } = await apply(level, [...findings], { withoutPreviousFindings: true });
    expect(result.recheck).toBeUndefined();
    expect(result.viewpoints["vp-content"].level).toBe(expected);
    expect(notes).toEqual([]);
  });

  it("keeps the recheck in a grade that is shown other previous findings", async () => {
    const { result: before } = await apply(3, [minor]);
    const lost = { severity: "major" as const, reason: "no-quote" as const, message: "A" };
    before.recheck = [{ viewpoint: "vp-content", level: 2, findings: [lost] }];
    await writeGradeResult("execution/grade/results/test.document.yaml", before);
    const { result } = await apply(3, [minor]);
    expect(result.recheck).toEqual(before.recheck);
    expect(result.viewpoints["vp-content"].level).toBe(2);
    expect(result.verdict).toBe("needs-work");
  });

  it("reads an earlier result without the recheck field", async () => {
    await apply(3, [minor]);
    expect(readResult()).not.toHaveProperty("recheck");
    expect((await apply(3, [minor])).result.recheck).toBeUndefined();
  });

  it("rejects a malformed recheck", async () => {
    const { result } = await apply(3, [minor]);
    const broken = { ...result, recheck: [{ viewpoint: "vp-content" }] } as unknown as GradeResult;
    await writeGradeResult("execution/grade/results/test.document.yaml", broken);
    expect(readResult).toThrow("invalid recheck");
  });

  it("lists the recheck and its command on stderr only", async () => {
    await apply(2, [major]);
    await apply(2, [{ ...major, quote: undefined }]);
    const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const program = new Command();
    registerGradeCommand(program, { executePlan: vi.fn<typeof runAgentPlan>(), resolveActor });
    await program.parseAsync(["grade", "list", "--target", "deliverable", "--path", DOCUMENT], {
      from: "user",
    });
    expect(stdout.mock.calls.map(([text]) => String(text)).join("")).toBe(`${DOCUMENT}\n`);
    const listed = stderr.mock.calls.map(([text]) => String(text)).join("");
    expect(listed).toContain("recheck: document.md: vp-content (level 2)");
    expect(listed).toContain("--without-previous-findings");
  });

  it("keeps a new finding without a quote", async () => {
    await apply(3, [minor]);
    const { result } = await apply(3, [
      { severity: "minor", message: "新しい指摘です。", quote: undefined },
    ]);
    expect(result.findings).toHaveLength(1);
    expect(result.previous_findings).toEqual({ shown: 1, restated: 0, dropped: 0 });
  });

  it("matches a Japanese restatement of an English finding", async () => {
    const { result: first } = await apply(2, [major]);
    first.findings[0].message = "The approval timing is missing.";
    await writeGradeResult("execution/grade/results/test.document.yaml", first);
    expect((await apply(3, [{ ...major, severity: "minor" }])).result.findings[0]).toMatchObject({
      severity: "major",
      message: major.message,
    });
    await writeGradeResult("execution/grade/results/test.document.yaml", first);
    const { result } = await apply(2, [{ ...major, quote: undefined }]);
    expect(result.previous_findings).toEqual({ shown: 1, restated: 1, dropped: 1 });
  });

  it("omits the counts when the previous grade had no findings", async () => {
    await apply(4, []);
    expect((await apply(3, [minor])).result.previous_findings).toBeUndefined();
  });
});

describe("recheck carried over from the previous grade", () => {
  const lost = (message: string, severity: "blocker" | "major" | "minor" = "major") => ({
    severity,
    reason: "no-quote" as const,
    message,
  });
  const previous = [{ viewpoint: "vp-a", level: 2, findings: [lost("A")] }];
  const viewpointIds = new Set(["vp-a", "vp-b"]);

  it("stays while the previous findings are shown and merges the same viewpoint", () => {
    const merge = (current: typeof previous, shownCount = 1, ids = viewpointIds) =>
      mergeRecheck({ previous, current, shownCount, viewpointIds: ids });
    expect(merge([])).toEqual(previous);
    expect(merge([{ viewpoint: "vp-a", level: 1, findings: [lost("A"), lost("B")] }])).toEqual([
      { viewpoint: "vp-a", level: 1, findings: [lost("A"), lost("B")] },
    ]);
    expect(merge([], 0)).toEqual([]);
    expect(merge([], 1, new Set(["vp-b"]))).toEqual([]);
  });

  it("holds the level of its viewpoint only", () => {
    const levels = holdRecheckLevels(
      [
        { id: "vp-a", level: 4 },
        { id: "vp-b", level: 4 },
      ],
      previous,
    ).map(({ level }) => level);
    expect(levels).toEqual([2, 4]);
  });

  it.each([
    ["pass", "blocker", "fail"],
    ["pass", "major", "needs-work"],
    ["fail", "major", "fail"],
    ["pass", "minor", "pass"],
  ] as const)("turns %s with a lost %s into %s", (verdict, severity, expected) => {
    const recheck = [{ viewpoint: "vp-a", level: 0, findings: [lost("A", severity)] }];
    expect(holdRecheckVerdict(verdict, recheck)).toBe(expected);
  });
});

describe("restated finding warning", () => {
  const warns = (restated: number, submitted: number): boolean =>
    restatedFindingNotes({ dropped: [], restated, submitted }, true).length > 0;

  it.each([
    [5, 5, true],
    [4, 4, false],
    [9, 10, true],
    [8, 9, false],
    [19, 20, true],
    [17, 19, false],
  ])("for %i of %i restated findings: %s", (restated, submitted, expected) => {
    expect(warns(restated, submitted)).toBe(expected);
  });

  it("leaves the verdict and score as they are and says whether the document changed", async () => {
    const findings = Array.from({ length: 5 }, (_, index) => ({
      ...minor,
      message: `指摘 ${index} です。`,
    }));
    const { result: first } = await apply(3, findings);
    const { result, notes } = await apply(3, findings);
    expect(result).toMatchObject({ score: first.score, verdict: first.verdict });
    expect(result.findings).toEqual(first.findings);
    expect(notes).toEqual([
      expect.stringContaining("5 of 5 findings repeat the previous wording (the document did not"),
    ]);
    writeDocument(`${BODY}\nAdded.\n`);
    expect((await apply(3, findings)).notes).toEqual([
      expect.stringContaining("(the document changed since the previous grade)"),
    ]);
  });
});

describe("previous findings of a viewpoint that does not apply", () => {
  const stale = "目次から章を見つけられません。";

  // vp-flow は、rulebook を宣言しないこの文書には適用しない。
  async function seed(rules: string[]): Promise<void> {
    const path = join(root, "viewpoints.yaml");
    const doc = load(readFileSync(path, "utf8")) as ReviewViewpointsDoc;
    const base = doc.viewpoints![0];
    doc.viewpoints!.push(
      { ...base, id: "vp-flow", document_kinds: { unclassified: "exclude" } },
      { ...base, id: "vp-arc-document-structure", evaluation: "deterministic" },
    );
    writeFileSync(path, dump(doc), "utf8");
    const { result } = await apply(2, [major]);
    const [finding] = result.findings;
    result.findings = rules.map((rule, index) => ({
      ...finding,
      id: `F00${index + 1}`,
      rule,
      ...(rule === "vp-content" ? {} : { message: stale, message_ja: stale }),
    }));
    await writeGradeResult("execution/grade/results/test.document.yaml", result);
  }

  const renderPlan = () =>
    renderGradePlan({
      target: "deliverable",
      path: DOCUMENT,
      viewpoints: loadViewpoints("test"),
      projectId: "test",
    });

  it("shows only the findings of the viewpoints the grader answers", async () => {
    await seed(["vp-flow", "vp-content", "vp-flow"]);
    const plan = renderPlan();
    expect(plan).toContain(major.message);
    expect(plan).not.toContain("vp-flow");
    expect(plan).not.toContain(stale);
  });

  it("records and reports the findings left out", async () => {
    await seed(["vp-flow", "vp-content", "vp-flow"]);
    const { result, notes } = await apply(2, [major]);
    expect(result.previous_findings).toEqual({
      shown: 1,
      restated: 1,
      dropped: 0,
      not_applicable: { "vp-flow": 2 },
    });
    const note = `document.md: left out a previous finding (vp-flow, major, viewpoint-not-applicable): "${stale}"`;
    expect(notes).toEqual([note, note]);
  });

  it("treats the wording of a finding left out as a new finding", async () => {
    await seed(["vp-flow"]);
    const { result } = await apply(3, [{ severity: "minor", message: stale }]);
    expect(result.findings).toMatchObject([{ severity: "minor", message: stale }]);
    expect(result.previous_findings).toEqual({
      shown: 0,
      restated: 0,
      dropped: 0,
      not_applicable: { "vp-flow": 1 },
    });
  });

  it("neither shows nor counts a finding of an applicable mechanical check", async () => {
    await seed(["vp-arc-document-structure"]);
    expect(renderPlan()).not.toContain(stale);
    const { result, notes } = await apply(4, []);
    expect(result.previous_findings).toBeUndefined();
    expect(notes).toEqual([]);
  });

  it("warns about the findings left out in grade plan", async () => {
    await seed(["vp-flow", "vp-content"]);
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const program = new Command();
    registerGradeCommand(program, { executePlan: vi.fn<typeof runAgentPlan>(), resolveActor });
    await program.parseAsync(
      ["grade", "plan", "--target", "deliverable", "--path", DOCUMENT, "--out", "plans"],
      { from: "user" },
    );
    const warnings = stderr.mock.calls.map(([text]) => String(text)).join("");
    expect(warnings.match(/left out a previous finding \(vp-flow/g)).toHaveLength(1);
  });
});

describe("grading without the previous findings", () => {
  const planOptions = () => ({
    target: "deliverable" as const,
    path: DOCUMENT,
    viewpoints: loadViewpoints("test"),
    projectId: "test",
  });

  it("requires a quote for a restated finding in the plan and does not show the line text", async () => {
    await apply(2, [major]);
    const plan = renderGradePlan(planOptions());
    expect(plan).toContain(major.message);
    expect(plan).not.toContain("The owner approves it.");
    expect(plan).toContain("その行から写した `QUOTE` を必ず示す");
  });

  it("renders the same plan as a first grade", async () => {
    const first = renderGradePlan(planOptions());
    await apply(2, [major]);
    expect(renderGradePlan(planOptions())).not.toBe(first);
    expect(renderGradePlan({ ...planOptions(), withoutPreviousFindings: true })).toBe(first);
  });

  it("treats the same wording as an independent finding", async () => {
    await apply(2, [major]);
    const { result, notes } = await apply(3, [{ ...major, severity: "minor", quote: undefined }], {
      withoutPreviousFindings: true,
    });
    expect(result.findings[0]).toMatchObject({ severity: "minor", message: major.message });
    expect(result.previous_findings).toEqual({ shown: 0, restated: 0, dropped: 0 });
    expect(notes).toEqual([]);
  });

  it.each([
    [[], true],
    [["--without-previous-findings"], false],
  ])("grade run %j shows the previous findings: %s", async (flags, expected) => {
    await apply(2, [major]);
    let plan = "";
    const executePlan = vi.fn<typeof runAgentPlan>(async (options) => {
      plan = readFileSync(options.planPath, "utf8");
      return {
        actor: "actual-grader",
        command: "test",
        execution: {
          result: "success",
          exitCode: 0,
          stdout: markers(3, [{ ...major, severity: "minor", quote: undefined }]),
          stderr: "",
        },
      };
    });
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const program = new Command();
    registerGradeCommand(program, { executePlan, resolveActor });
    await program.parseAsync(
      ["grade", "run", "--target", "deliverable", "--path", DOCUMENT, "--run-id", "r1", ...flags],
      { from: "user" },
    );
    expect(plan.includes(major.message)).toBe(expected);
    expect(readResult().findings).toHaveLength(expected ? 0 : 1);
    const warnings = stderr.mock.calls.map(([text]) => String(text)).join("");
    expect(warnings.match(/dropped a previous finding/g) ?? []).toHaveLength(expected ? 1 : 0);
  });
});
