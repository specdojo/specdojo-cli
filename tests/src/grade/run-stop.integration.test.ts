import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  GRADE_RUN_STOP_EXIT_CODE,
  GradeRunStoppedError,
  runGrade,
  type GradeRunOptions,
} from "../../../src/grade/run.js";
import type { GradeAgentRuntime } from "../../../src/shared/agent-plan.js";
import { gitOutput } from "../../../src/shared/git.js";
import {
  createGradeWorktreeRuntime,
  resolveGradeExecutionSetting,
} from "../../../src/exec/grade-worktree.js";
import { watchGradeStop } from "../../../src/exec/grade-stop.js";
import {
  EXEC_QUEUE_ID_ENV,
  readStopRequest,
  requestStop,
  listStopRecords,
  stopRecordsDirectory,
  type StopTarget,
} from "../../../src/exec/stop-request.js";
import {
  GRADE_RUN_DOCUMENT,
  GRADE_RUN_MARKERS,
  writeGradeRunFixture,
} from "../../helpers/grade-run-fixture.js";

const SECOND_DOCUMENT = "docs/ja/specdojo/rulebooks/second-rulebook.md";
const THIRD_DOCUMENT = "docs/ja/specdojo/rulebooks/third-rulebook.md";
const originalCwd = process.cwd();
let workspace: string;
let root: string;
const git = (cwd: string, ...args: string[]) => gitOutput(cwd, args).trim();
const success = {
  actor: "grader",
  command: "test",
  execution: { result: "success" as const, exitCode: 0, stdout: GRADE_RUN_MARKERS, stderr: "" },
};
const executePlan = vi.fn<GradeAgentRuntime["executePlan"]>();
let rootStatusDuringRun: string[] = [];
const runtime: GradeAgentRuntime = {
  executePlan,
  resolveActor: () => "grader",
  resolveExecution: resolveGradeExecutionSetting,
  worktree: createGradeWorktreeRuntime({
    installDependencies: () => undefined,
    generateArtifacts: () => undefined,
  }),
  watchStop: (opts) => watchGradeStop({ ...opts, write: () => undefined }),
};
const request = (overrides: Partial<GradeRunOptions> = {}): GradeRunOptions => ({
  target: "kata",
  project: "test",
  paths: [GRADE_RUN_DOCUMENT, SECOND_DOCUMENT, THIRD_DOCUMENT],
  runId: "nightly",
  execution: "worktree",
  ...overrides,
});
const executionPath = () => join(root, "execution");
const resultFiles = () =>
  git(root, "ls-files", "--", "execution/grade/results").split("\n").filter(Boolean);
const askStop = (target: StopTarget) =>
  requestStop({ executionPath: executionPath(), target, message: "pause for the night" });
// The agent of the given call runs `during` and then succeeds; the others succeed at once.
const duringCall = (call: number, during: () => void) => {
  let calls = 0;
  executePlan.mockImplementation(async () => {
    calls += 1;
    rootStatusDuringRun.push(git(root, "status", "--porcelain"));
    if (calls === call) during();
    return success;
  });
};
// The agent of the given call receives SIGTERM, waits for the abort, and reports it.
const terminatedAt = (call: number) => {
  let calls = 0;
  executePlan.mockImplementation(async (opts) => {
    calls += 1;
    if (calls !== call) return success;
    process.emit("SIGTERM");
    expect(opts.signal?.aborted).toBe(true);
    return {
      ...success,
      execution: { result: "failure", exitCode: null, stdout: "", stderr: "", aborted: true },
    };
  });
};

beforeEach(() => {
  workspace = mkdtempSync(join(tmpdir(), "specdojo-grade-stop-"));
  root = join(workspace, "repo");
  mkdirSync(root);
  writeGradeRunFixture(root);
  const source = readFileSync(join(root, GRADE_RUN_DOCUMENT), "utf8");
  writeFileSync(
    join(root, SECOND_DOCUMENT),
    source.replace("test:example-rulebook", "test:second-rulebook"),
  );
  writeFileSync(
    join(root, THIRD_DOCUMENT),
    source.replace("test:example-rulebook", "test:third-rulebook"),
  );
  writeFileSync(join(root, ".gitignore"), "execution/grade/generated/\nexecution/exec/.locks/\n");
  git(root, "init");
  git(root, "add", ".");
  git(root, "commit", "-m", "initial");
  process.chdir(root);
  rootStatusDuringRun = [];
  executePlan.mockReset();
  executePlan.mockResolvedValue(success);
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  vi.spyOn(process.stderr, "write").mockImplementation(() => true);
});
afterEach(() => {
  process.chdir(originalCwd);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(workspace, { recursive: true, force: true });
});

describe("grade run stopped by exec stop", () => {
  it("finishes the running document, integrates the graded ones, exits 76 and resumes", async () => {
    const head = git(root, "rev-parse", "HEAD");
    duringCall(2, () => askStop({ kind: "grade", runId: "nightly" }));

    const stopped = runGrade(request(), runtime);

    await expect(stopped).rejects.toBeInstanceOf(GradeRunStoppedError);
    await expect(stopped).rejects.toMatchObject({ exitCode: GRADE_RUN_STOP_EXIT_CODE });
    expect(executePlan).toHaveBeenCalledTimes(2);
    expect(rootStatusDuringRun).toEqual(["", ""]);
    expect(git(root, "log", "-1", "--format=%B")).toBe(
      [
        "chore(grade): record nightly (2 documents)",
        "",
        "Stopped by exec stop (grade run nightly): pause for the night",
        "Graded 2, remaining 1; rerun --run-id nightly",
        "",
        `- ${GRADE_RUN_DOCUMENT}`,
        `- ${SECOND_DOCUMENT}`,
      ].join("\n"),
    );
    expect(resultFiles()).toHaveLength(2);
    expect(git(root, "status", "--porcelain")).toBe("");
    expect(readStopRequest(executionPath(), { kind: "grade", runId: "nightly" })).toBeUndefined();

    executePlan.mockClear();
    await runGrade(request(), runtime);

    expect(executePlan).toHaveBeenCalledTimes(1);
    expect(git(root, "rev-list", "--count", `${head}..HEAD`)).toBe("2");
    expect(git(root, "log", "-1", "--format=%s")).toBe(
      "chore(grade): record nightly (3 documents)",
    );
    expect(resultFiles()).toHaveLength(3);
  });

  it("stops at exec stop --queue when it runs as a queue step and leaves the request to the queue", async () => {
    vi.stubEnv(EXEC_QUEUE_ID_ENV, "night");
    duringCall(1, () => askStop({ kind: "queue", queueId: "night" }));

    const stopped = runGrade(request(), runtime);

    await expect(stopped).rejects.toMatchObject({ exitCode: GRADE_RUN_STOP_EXIT_CODE });
    expect(executePlan).toHaveBeenCalledTimes(1);
    expect(resultFiles()).toHaveLength(1);
    expect(readStopRequest(executionPath(), { kind: "queue", queueId: "night" })).toBeDefined();
  });

  it("is not stopped by a project-wide exec stop, which belongs to exec run --auto", async () => {
    duringCall(1, () => expect(() => askStop({ kind: "project" })).toThrow(/Nothing to stop/));

    await runGrade(request(), runtime);

    expect(executePlan).toHaveBeenCalledTimes(3);
  });

  it("records the stop under exec/stops when it grades in place", async () => {
    duringCall(1, () => askStop({ kind: "grade", runId: "nightly" }));

    const stopped = runGrade(request({ execution: "in-place", commit: true }), runtime);

    await expect(stopped).rejects.toMatchObject({ exitCode: GRADE_RUN_STOP_EXIT_CODE });
    const [stop] = listStopRecords(executionPath());
    expect(relative(stopRecordsDirectory(executionPath()), stop!.path)).toMatch(
      /^grade-nightly[\\/]\d{8}T\d{6}Z-[0-9a-f]{8}\.json$/,
    );
    expect(stop!.record).toMatchObject({
      target: { kind: "grade", runId: "nightly" },
      message: "pause for the night",
      stopped_by: "grade-run",
      graded_documents: 1,
      remaining_documents: [SECOND_DOCUMENT, THIRD_DOCUMENT],
    });
    expect(git(root, "log", "-1", "--format=%s")).toBe("chore(grade): record nightly");
  });
});

describe("grade run stopped by SIGTERM", () => {
  it("stops the running agent, integrates the graded documents and resumes the interrupted one", async () => {
    const head = git(root, "rev-parse", "HEAD");
    const listeners = process.listenerCount("SIGTERM");
    terminatedAt(2);
    const twoDocuments = request({ paths: [GRADE_RUN_DOCUMENT, SECOND_DOCUMENT] });

    const stopped = runGrade(twoDocuments, runtime);

    await expect(stopped).rejects.toMatchObject({ exitCode: GRADE_RUN_STOP_EXIT_CODE });
    expect(git(root, "log", "-1", "--format=%B")).toBe(
      [
        "chore(grade): record nightly (1 document)",
        "",
        "Stopped by SIGTERM",
        "Graded 1, remaining 1; rerun --run-id nightly",
        "",
        `- ${GRADE_RUN_DOCUMENT}`,
      ].join("\n"),
    );
    expect(resultFiles()).toHaveLength(1);
    expect(git(root, "status", "--porcelain")).toBe("");
    expect(process.listenerCount("SIGTERM")).toBe(listeners);

    executePlan.mockReset();
    executePlan.mockResolvedValue(success);
    await runGrade(twoDocuments, runtime);

    expect(executePlan).toHaveBeenCalledTimes(1);
    expect(git(root, "rev-list", "--count", `${head}..HEAD`)).toBe("2");
    expect(resultFiles()).toHaveLength(2);
    expect(existsSync(join(workspace, "worktrees", "test-grade-nightly"))).toBe(false);
  });
});
