import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyGradeSubmission,
  buildGradeSubmissionFromAnalysis,
} from "../../../src/grade/apply.js";
import { registerGradeCommand } from "../../../src/grade/grade.js";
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
import { GRADE_RUN_MARKERS, writeGradeRunFixture } from "../../helpers/grade-run-fixture.js";
import { buildValidator } from "../../helpers/schema.js";

const originalCwd = process.cwd();
const validateResult = buildValidator("docs/specdojo/schemas/v1/grade-result.schema.yaml");
const DOCUMENT = "document.md";
const PENDING = "_UNDECIDED_: 上限の値。決める人: `PO`、決める時機: 受入試験の前。";
const INCOMPLETE = "_UNDECIDED_: 上限の値。";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-pending-decisions-"));
  writeGradeRunFixture(root);
  const file = join(root, "viewpoints.yaml");
  const definitions = load(readFileSync(file, "utf8")) as ReviewViewpointsDoc;
  definitions.viewpoints!.push({
    ...definitions.viewpoints![0]!,
    id: "vp-qe-config-validity",
    evaluation: "deterministic",
  });
  writeFileSync(file, dump(definitions), "utf8");
  process.chdir(root);
});

afterEach(() => {
  vi.restoreAllMocks();
  process.exitCode = undefined;
  process.chdir(originalCwd);
  rmSync(root, { recursive: true, force: true });
});

function writeDocument(line: string, status = "draft"): void {
  writeFileSync(
    join(root, DOCUMENT),
    `---\nspecdojo:\n  id: test:document\n  type: project\n  status: ${status}\n  rulebook: none\n---\n\n# Example\n\n## 1. Scope\n\n${line}\n`,
    "utf8",
  );
}

const readResult = (): GradeResult =>
  readGradeResultForDocument({ documentPath: DOCUMENT, project: "test" })!;

async function apply(): Promise<GradeResult> {
  await applyGradeSubmission({
    submission: buildGradeSubmissionFromAnalysis({
      executorOutput: GRADE_RUN_MARKERS,
      viewpoints: loadViewpoints("test"),
      target: "deliverable",
      expectedPath: DOCUMENT,
    }).submission!,
    viewpoints: loadViewpoints("test"),
    target: "deliverable",
    project: "test",
    gradedBy: "actual-grader",
    resultsDirectory: "execution/grade/results",
  });
  const result = readResult();
  expect(validateResult(result), JSON.stringify(validateResult.errors)).toBe(true);
  return result;
}

async function runGrade(args: string[]): Promise<{ stdout: string; stderr: string }> {
  const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  const program = new Command();
  registerGradeCommand(program, { executePlan: vi.fn<typeof runAgentPlan>(), resolveActor });
  await program.parseAsync(["grade", ...args], { from: "user" });
  const text = (mock: typeof stdout): string =>
    mock.mock.calls.map(([chunk]) => String(chunk)).join("");
  return { stdout: text(stdout), stderr: text(stderr) };
}

const LIST = ["list", "--target", "deliverable", "--path", DOCUMENT];

describe("pending decisions in the grade result", () => {
  it.each(["draft", "ready"])("keeps the verdict of a pending %s document", async (status) => {
    writeDocument(PENDING, status);
    const result = await apply();
    expect(result.pending_decisions).toEqual([{ marker: "_UNDECIDED_", line: 5, anchor: PENDING }]);
    expect(result.findings).toEqual([]);
    expect(result.verdict).toBe("pass");
  });

  it.each(["draft", "ready"])("keeps an omission of a %s document as major", async (status) => {
    writeDocument(INCOMPLETE, status);
    const result = await apply();
    expect(result).not.toHaveProperty("pending_decisions");
    expect(result.findings).toMatchObject([{ severity: "major", line: 5 }]);
    expect(result.verdict).toBe("needs-work");
  });

  it("clears the record once the decision is written", async () => {
    writeDocument(PENDING);
    await apply();
    writeDocument("上限は 10 件とする。");
    expect(await apply()).not.toHaveProperty("pending_decisions");
  });

  it("lists the pending decisions on stderr only", async () => {
    writeDocument(PENDING);
    await apply();
    const { stdout, stderr } = await runGrade(LIST);
    expect(stdout).toBe(`${DOCUMENT}\n`);
    expect(stderr).toContain("pending-decisions: document.md: _UNDECIDED_ 1; verdict=pass");
  });

  it("does not list a document that only has omissions", async () => {
    writeDocument(INCOMPLETE);
    await apply();
    expect((await runGrade(LIST)).stderr).not.toContain("pending-decisions:");
  });

  it.each([
    ["an unknown marker", [{ marker: "_TODO_", line: 5, anchor: "x" }]],
    ["a missing line", [{ marker: "_UNDECIDED_", anchor: "x" }]],
    ["a value that is not a list", "x"],
  ])("rejects %s", async (_label, pending_decisions) => {
    writeDocument(PENDING);
    const broken = { ...(await apply()), pending_decisions } as unknown as GradeResult;
    await writeGradeResult("execution/grade/results/test.document.yaml", broken);
    expect(readResult).toThrow("pending_decisions");
  });
});
