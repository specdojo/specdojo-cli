import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dump, load } from "js-yaml";
import { findDocumentEditors, matchGraderWithEditor } from "../../../src/grade/editor.js";
import { parseGradeResult, readGradeResultForDocument } from "../../../src/grade/result.js";
import { runGrade } from "../../../src/grade/run.js";
import type { GradeAgentRuntime, GradeSameAgentPolicy } from "../../../src/shared/agent-plan.js";
import { loadMemberRoster, loadConfig } from "../../../src/shared/specdojo-config.js";
import {
  GRADE_RUN_DOCUMENT,
  GRADE_RUN_MARKERS,
  writeGradeRunFixture,
} from "../../helpers/grade-run-fixture.js";

// PJR-K609: the grader is compared with the agent that wrote the document before grading.

const originalCwd = process.cwd();
let directory: string;
let root: string;
const executePlan = vi.fn<GradeAgentRuntime["executePlan"]>();
const runtime = (policy?: GradeSameAgentPolicy): GradeAgentRuntime => ({
  resolveActor: ({ by }) => by ?? "actual-grader",
  executePlan,
  ...(policy ? { resolveSameAgentPolicy: () => policy } : {}),
});
const request = (by?: string) => ({
  target: "kata" as const,
  project: "test",
  paths: [GRADE_RUN_DOCUMENT],
  runId: "editor-match",
  ...(by ? { by } : {}),
});

type EvidenceOptions = {
  run: string;
  actor: string;
  completedAt: string;
  changes?: Array<{ path: string; status: string }>;
  attemptChanges?: Array<{ path: string; status: string }>;
  status?: string;
  role?: string;
};

function writeEvidence(options: EvidenceOptions): void {
  const path = join(root, "execution/runs/register/PJR-TEST", options.run, "evidence.json");
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(
    path,
    JSON.stringify({
      schema_version: 1,
      task_id: "PJR-TEST",
      run_id: `PJR-TEST-${options.run}`,
      stage: {
        role: options.role ?? "executor",
        actor: options.actor,
        status: options.status ?? "succeeded",
        started_at: options.completedAt,
        completed_at: options.completedAt,
        exit_code: 0,
        attempts: 1,
      },
      changes: options.changes ?? [{ path: GRADE_RUN_DOCUMENT, status: "M" }],
      ...(options.attemptChanges ? { attempt_changes: options.attemptChanges } : {}),
    }),
  );
}

const editors = (documentPaths: string[] = [GRADE_RUN_DOCUMENT]) =>
  findDocumentEditors({
    documentPaths,
    executionPath: "execution",
    projectId: "test",
    rootDir: root,
  });

const stderrText = (spy: { mock: { calls: unknown[][] } }): string =>
  spy.mock.calls.map((call) => String(call[0])).join("");

beforeEach(() => {
  directory = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-grade-editor-")));
  root = join(directory, "project");
  writeGradeRunFixture(root);
  process.chdir(root);
  // A second agent that runs the same model: the model is not what makes two agents the same.
  const rosterPath = ".specdojo/agent-members.yaml";
  const roster = load(readFileSync(rosterPath, "utf8")) as {
    members: Array<Record<string, unknown>>;
  };
  roster.members[0]!.model = "shared-model";
  roster.members.push({ ...roster.members[0], nickname: "other-writer" });
  writeFileSync(rosterPath, dump(roster));
  executePlan.mockReset();
  executePlan.mockImplementation(async ({ nickname }) => ({
    actor: nickname === "grader-alias" ? "actual-grader" : nickname,
    command: "test",
    execution: { result: "success", exitCode: 0, stdout: GRADE_RUN_MARKERS, stderr: "" },
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
  process.chdir(originalCwd);
  rmSync(directory, { recursive: true, force: true });
});

describe("findDocumentEditors", () => {
  it("returns the executor of the latest run that changed the document", () => {
    writeEvidence({ run: "r1", actor: "actual-grader", completedAt: "2026-01-01T00:00:00.000Z" });
    writeEvidence({ run: "r2", actor: "other-writer", completedAt: "2026-01-02T00:00:00.000Z" });

    expect(editors().get(GRADE_RUN_DOCUMENT)).toEqual({
      actor: "other-writer",
      runId: "PJR-TEST-r2",
      completedAt: "2026-01-02T00:00:00.000Z",
    });
  });

  it("has no writer for a document that no run record names", () => {
    writeEvidence({
      run: "r1",
      actor: "actual-grader",
      completedAt: "2026-01-01T00:00:00.000Z",
      changes: [{ path: "docs/ja/specdojo/rulebooks/another-rulebook.md", status: "M" }],
    });

    expect(editors().size).toBe(0);
  });

  it("ignores failed stages, other stage roles, and deletions", () => {
    const completedAt = "2026-01-01T00:00:00.000Z";
    writeEvidence({ run: "failed", actor: "actual-grader", completedAt, status: "failed" });
    writeEvidence({ run: "reporter", actor: "actual-grader", completedAt, role: "reporter" });
    writeEvidence({
      run: "deleted",
      actor: "actual-grader",
      completedAt,
      changes: [{ path: GRADE_RUN_DOCUMENT, status: "D" }],
    });
    mkdirSync(join(root, "execution/runs/register/PJR-TEST/broken"), { recursive: true });
    writeFileSync(
      join(root, "execution/runs/register/PJR-TEST/broken/evidence.json"),
      `{ "${GRADE_RUN_DOCUMENT}`,
    );

    expect(editors().size).toBe(0);
  });

  it("counts the files of the attempt, not what was already changed in the working tree", () => {
    writeEvidence({
      run: "r1",
      actor: "actual-grader",
      completedAt: "2026-01-01T00:00:00.000Z",
      changes: [{ path: GRADE_RUN_DOCUMENT, status: "M" }],
      attemptChanges: [{ path: "docs/ja/specdojo/rulebooks/another-rulebook.md", status: "M" }],
    });

    expect(editors().size).toBe(0);
  });

  it("takes the new path of a rename and a `<repo>:<path>` of a declared repository", () => {
    const configPath = join(root, ".specdojo/specdojo.config.json");
    const config = JSON.parse(readFileSync(configPath, "utf8"));
    config.projects.test.repos = [{ name: "cli", path: "../specdojo-cli" }];
    writeFileSync(configPath, JSON.stringify(config));
    const cliDocument = "docs/ja/specdojo/rulebooks/cli-rulebook.md";
    const cliAbsolute = join(directory, "specdojo-cli", cliDocument);
    mkdirSync(dirname(cliAbsolute), { recursive: true });
    writeFileSync(cliAbsolute, "---\nspecdojo:\n  id: specdojo:cli-rulebook\n---\n");
    writeEvidence({
      run: "r1",
      actor: "other-writer",
      completedAt: "2026-01-01T00:00:00.000Z",
      changes: [
        { path: `docs/ja/old-rulebook.md -> ${GRADE_RUN_DOCUMENT}`, status: "R" },
        { path: `cli:${cliDocument}`, status: "A" },
      ],
    });

    const found = editors([GRADE_RUN_DOCUMENT, cliAbsolute]);
    expect(found.get(GRADE_RUN_DOCUMENT)?.actor).toBe("other-writer");
    expect(found.get(cliAbsolute)?.actor).toBe("other-writer");
  });
});

describe("matchGraderWithEditor", () => {
  const editor = (actor: string) => ({
    actor,
    runId: "PJR-TEST-r1",
    completedAt: "2026-01-01T00:00:00.000Z",
  });
  const roster = () => loadMemberRoster(root, loadConfig(root).config!.projects.test!);

  it("matches the same roster agent, also when either side is an alias", () => {
    const expected = { editor: "actual-grader", run_id: "PJR-TEST-r1" };
    for (const [grader, actor] of [
      ["actual-grader", "actual-grader"],
      ["grader-alias", "actual-grader"],
      ["actual-grader", "grader-alias"],
    ] as const) {
      expect(matchGraderWithEditor({ grader, editor: editor(actor), roster: roster() })).toEqual(
        expected,
      );
    }
  });

  it("does not match another agent that runs the same model", () => {
    expect(
      matchGraderWithEditor({
        grader: "actual-grader",
        editor: editor("other-writer"),
        roster: roster(),
      }),
    ).toBeUndefined();
  });

  it("does not compare a person, an unknown writer, or a missing roster", () => {
    expect(
      matchGraderWithEditor({ grader: "actual-grader", editor: editor("indie"), roster: roster() }),
    ).toBeUndefined();
    expect(
      matchGraderWithEditor({ grader: "actual-grader", editor: undefined, roster: roster() }),
    ).toBeUndefined();
    expect(
      matchGraderWithEditor({
        grader: "actual-grader",
        editor: editor("actual-grader"),
        roster: null,
      }),
    ).toBeUndefined();
  });
});

describe("grade run with the agent that wrote the document", () => {
  const stored = () =>
    readGradeResultForDocument({ documentPath: GRADE_RUN_DOCUMENT, project: "test" });

  it("warns, grades, and records the match by default", async () => {
    writeEvidence({ run: "r1", actor: "actual-grader", completedAt: "2026-01-01T00:00:00.000Z" });
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    const result = await runGrade(request(), runtime());

    expect(result.documents[0]?.status).toBe("complete");
    expect(executePlan).toHaveBeenCalledTimes(1);
    expect(stderrText(stderr)).toContain(
      `warning: grade run: ${GRADE_RUN_DOCUMENT}: the grader is the agent that wrote the document (written by actual-grader in exec run PJR-TEST-r1)`,
    );
    expect(stored()).toMatchObject({
      graded_by: "actual-grader",
      editor_match: { editor: "actual-grader", run_id: "PJR-TEST-r1" },
    });
  });

  it("treats an alias as its agent", async () => {
    writeEvidence({ run: "r1", actor: "actual-grader", completedAt: "2026-01-01T00:00:00.000Z" });
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    await runGrade(request("grader-alias"), runtime("warn"));

    expect(stderrText(stderr)).toContain("the grader is the agent that wrote the document");
    expect(stored()?.editor_match).toEqual({ editor: "actual-grader", run_id: "PJR-TEST-r1" });
  });

  it("ends before any agent starts when the setting is stop", async () => {
    writeEvidence({ run: "r1", actor: "actual-grader", completedAt: "2026-01-01T00:00:00.000Z" });

    await expect(runGrade(request(), runtime("stop"))).rejects.toThrow(
      `grade run: not started: ${GRADE_RUN_DOCUMENT}: written by actual-grader in exec run PJR-TEST-r1, a grader of this run (run.grade_same_agent: stop)`,
    );

    expect(executePlan).not.toHaveBeenCalled();
    expect(stored()).toBeUndefined();
    expect(existsSync(join(root, "execution/grade/generated/runs/editor-match/run.json"))).toBe(
      false,
    );
  });

  it("stops for the fallback grader too, and reports instead of stopping in a dry run", async () => {
    writeEvidence({ run: "r1", actor: "other-writer", completedAt: "2026-01-01T00:00:00.000Z" });
    const withFallback = { ...request(), fallbackBy: "other-writer" };

    await expect(runGrade(withFallback, runtime("stop"))).rejects.toThrow("grade run: not started");

    const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    await runGrade({ ...withFallback, dryRun: true }, runtime("stop"));
    expect(stderrText(stdout)).toContain(
      `[dry-run] same-agent=stop ${GRADE_RUN_DOCUMENT}: written by other-writer in exec run PJR-TEST-r1`,
    );
    expect(executePlan).not.toHaveBeenCalled();
  });

  it.each([
    ["another agent with the same model", "other-writer"],
    ["a person", "indie"],
  ])("grades without a warning when %s wrote the document", async (_label, actor) => {
    writeEvidence({ run: "r1", actor, completedAt: "2026-01-01T00:00:00.000Z" });
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    const result = await runGrade(request(), runtime("stop"));

    expect(result.documents[0]?.status).toBe("complete");
    expect(stderrText(stderr)).not.toContain("wrote the document");
    expect(stored()?.graded_by).toBe("actual-grader");
    expect(stored()?.editor_match).toBeUndefined();
  });

  it("grades without the check when the writer is unknown", async () => {
    const resolveSameAgentPolicy = vi.fn(() => "stop" as const);

    const result = await runGrade(request(), { ...runtime(), resolveSameAgentPolicy });

    expect(result.documents[0]?.status).toBe("complete");
    expect(resolveSameAgentPolicy).not.toHaveBeenCalled();
    expect(stored()?.editor_match).toBeUndefined();
  });

  it("goes by the latest writer", async () => {
    writeEvidence({ run: "r1", actor: "actual-grader", completedAt: "2026-01-01T00:00:00.000Z" });
    writeEvidence({ run: "r2", actor: "other-writer", completedAt: "2026-01-02T00:00:00.000Z" });

    await runGrade(request(), runtime("stop"));

    expect(stored()?.editor_match).toBeUndefined();
  });
});

describe("editor_match in a stored result", () => {
  const result = (editorMatch: unknown): string =>
    dump({
      version: 1,
      document: "test:example-rulebook",
      path: GRADE_RUN_DOCUMENT,
      target: "kata",
      rubric: "grade-rubric-v1",
      verdict: "pass",
      score: 100,
      graded_at: "2026-01-01T00:00:00.000Z",
      graded_by: "actual-grader",
      editor_match: editorMatch,
      content_hash: "0".repeat(64),
      categories: {},
      viewpoints: {},
      finding_counts: { blocker: 0, major: 0, minor: 0, note: 0 },
      findings: [],
    });

  it("is read with and without the run id", () => {
    expect(parseGradeResult(result({ editor: "actual-grader" }), "r.yaml").editor_match).toEqual({
      editor: "actual-grader",
    });
    expect(
      parseGradeResult(result({ editor: "actual-grader", run_id: "PJR-TEST-r1" }), "r.yaml")
        .editor_match?.run_id,
    ).toBe("PJR-TEST-r1");
  });

  it("is rejected without the agent", () => {
    expect(() => parseGradeResult(result({ run_id: "PJR-TEST-r1" }), "r.yaml")).toThrow(
      "invalid editor_match",
    );
  });
});
