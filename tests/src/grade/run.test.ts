import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dump } from "js-yaml";
import { Command } from "commander";
import { registerGradeCommand } from "../../../src/grade/grade.js";
import {
  type runAgentPlan,
  resolveGradingPlanActor as resolveGradeRunActor,
} from "../../../src/exec/agent-plan.js";
import {
  GRADE_RUN_PARTIAL_EXIT_CODE,
  GRADE_RUN_RATE_LIMIT_EXIT_CODE,
  GradeRunIncompleteError,
  runGrade,
  type GradeRunOptions,
} from "../../../src/grade/run.js";
import { discoverGradeTargets } from "../../../src/grade/target-discovery.js";
import { loadViewpoints, resolveSafeMarkdownPath } from "../../../src/grade/targets.js";
import {
  readGradePipelineState,
  recordGradePipelineStage,
} from "../../../src/grade/pipeline-state.js";
import { gradeContentHash, readGradeResultForDocument } from "../../../src/grade/result.js";
import { renderGradePlan } from "../../../src/grade/plan.js";
import { validateGradeResultForDocument } from "../../../src/grade/markdown.js";
import { ensureReviewGrade, reviewGradeFreshness } from "../../../src/review/grade.js";
import { releaseLock, tryAcquireLock } from "../../../src/shared/cross-process-lock.js";
import {
  GRADE_RUN_DOCUMENT,
  GRADE_RUN_MARKERS,
  writeGradeRunFixture,
} from "../../helpers/grade-run-fixture.js";

const executePlan = vi.fn<typeof runAgentPlan>();
const grade = (options: GradeRunOptions) =>
  runGrade(options, { executePlan, resolveActor: resolveGradeRunActor });

const originalCwd = process.cwd();
let root: string;
const options: GradeRunOptions = {
  target: "kata",
  project: "test",
  paths: [GRADE_RUN_DOCUMENT],
  runId: "native-test",
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-grade-run-"));
  writeGradeRunFixture(root);
  process.chdir(root);
  executePlan.mockReset();
  executePlan.mockResolvedValue({
    actor: "actual-grader",
    command: "test",
    execution: { result: "success", exitCode: 0, stdout: GRADE_RUN_MARKERS, stderr: "" },
  });
});
afterEach(() => {
  process.chdir(originalCwd);
  rmSync(root, { recursive: true, force: true });
});

describe("native grade run", () => {
  it("fails by default when busy, and waits for the same project lock when requested", async () => {
    const lockPath = join(root, "execution/grade/generated/run.lock");
    mkdirSync(join(root, "execution/grade/generated"), { recursive: true });
    const lock = tryAcquireLock(lockPath, { actor: "other-grader" });
    expect(lock).not.toBeNull();
    try {
      await expect(grade(options)).rejects.toThrow("grade run is busy");
      const waiting = grade({ ...options, ifBusy: "wait", isolatePipelineState: true });
      expect(executePlan).not.toHaveBeenCalled();
      releaseLock(lock!);
      await expect(waiting).resolves.toMatchObject({ documents: [{ status: "complete" }] });
      expect(executePlan).toHaveBeenCalledTimes(1);
      expect(existsSync(lockPath)).toBe(false);
    } finally {
      if (lock) releaseLock(lock);
    }
  });

  it("rejects an unknown busy policy without starting an agent", async () => {
    await expect(grade({ ...options, ifBusy: "skip" as "wait" })).rejects.toThrow(
      "Invalid --if-busy",
    );
    expect(executePlan).not.toHaveBeenCalled();
  });

  it.each(["top-level.yaml", "external.yml"])(
    "grades YAML %s and reuses its result in review",
    async (name) => {
      const path = `docs/ja/specdojo/samples/${name}`;
      const content = name.endsWith(".yml")
        ? "---\nopenapi: 3.1.0\nx-spec-meta:\n  id: test:yaml\n  type: api\n  status: draft\n  rulebook: none\npaths: {}\n"
        : "# source\nid: test:yaml\ntype: data\nstatus: draft\nrulebook: none\nfields: []\n";
      mkdirSync(join(root, "docs/ja/specdojo/samples"), { recursive: true });
      writeFileSync(join(root, path), content);
      const reviewInvoke = vi.fn().mockResolvedValue({ exitCode: 0, stderr: "" });
      expect(
        await ensureReviewGrade({
          taskId: "REVIEW-YAML",
          projectId: "test",
          subjectPath: path,
          target: "kata",
          repoRoot: root,
          dryRun: false,
          invoke: reviewInvoke,
        }),
      ).toMatchObject({ action: "executed" });
      expect(reviewInvoke).toHaveBeenCalledWith(
        process.execPath,
        expect.arrayContaining(["grade", "run", "--path", path]),
        root,
      );
      expect(discoverGradeTargets({ target: "kata", project: "test" })).toContain(join(root, path));
      const plan = renderGradePlan({
        target: "kata",
        projectId: "test",
        path,
        viewpoints: loadViewpoints("test"),
        embedDocuments: true,
      });
      expect(plan).toContain(`1 | ${content.split("\n")[0]}`);
      expect(plan).toContain("元の YAML ファイルの1始まりの行番号");
      executePlan.mockResolvedValue({
        actor: "actual-grader",
        command: "test",
        execution: {
          result: "success",
          exitCode: 0,
          stdout:
            "[VIEWPOINT vp-content]\nLEVEL: 3\nFINDING minor line=2: 内容を確認する。\n[END VIEWPOINT]\n",
          stderr: "",
        },
      });
      const result = await grade({ ...options, paths: [path], kind: "sample" });
      expect(result.documents[0]?.status).toBe("complete");
      const stored = readGradeResultForDocument({ documentPath: path, project: "test" });
      expect(stored).toMatchObject({
        document: "test:yaml",
        content_hash: gradeContentHash(content),
        findings: [{ line: 2, anchor: content.split("\n")[1] }],
      });
      expect(readFileSync(join(root, path), "utf8")).toBe(content);
      expect(validateGradeResultForDocument({ path, target: "kata", project: "test" })).toEqual([]);
      expect(
        discoverGradeTargets({ target: "kata", project: "test", paths: [path], changedOnly: true }),
      ).toEqual([]);
      expect(
        reviewGradeFreshness({ subjectPath: path, projectId: "test", rootDir: root }).state,
      ).toBe("fresh");
      const invoke = vi.fn();
      expect(
        await ensureReviewGrade({
          taskId: "REVIEW-YAML",
          projectId: "test",
          subjectPath: path,
          target: "kata",
          repoRoot: root,
          dryRun: false,
          invoke,
        }),
      ).toEqual({ action: "skipped" });
      expect(invoke).not.toHaveBeenCalled();
      recordGradePipelineStage({
        target: "kata",
        project: "test",
        path,
        runId: "retry",
        stage: 1,
        stageTotal: 1,
        maxFailures: 3,
        status: "failed",
      });
      expect(readGradePipelineState({ target: "kata", project: "test", path })?.content_hash).toBe(
        gradeContentHash(content),
      );
      writeFileSync(join(root, path), `${content}\n`);
      expect(readGradePipelineState({ target: "kata", project: "test", path })).toBeUndefined();
      expect(
        reviewGradeFreshness({ subjectPath: path, projectId: "test", rootDir: root }).state,
      ).toBe("stale");
    },
  );

  it("skips YAML without metadata with a reason", () => {
    const path = "docs/ja/specdojo/rulebooks/unrelated.yaml";
    writeFileSync(join(root, path), "settings: {}\n");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      expect(discoverGradeTargets({ target: "kata", project: "test", paths: [path] })).toEqual([]);
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining("YAML grade target requires metadata id"),
      );
      expect(warn).not.toHaveBeenCalledWith(expect.stringContaining("Markdown frontmatter"));
    } finally {
      warn.mockRestore();
    }
  });

  it("forwards CLI executor and exec-defaults options to the agent runtime", async () => {
    const resolveActor = vi.fn().mockReturnValue("actual-grader");
    const program = new Command();
    registerGradeCommand(program, { executePlan, resolveActor });
    await program.parseAsync([
      "node",
      "specdojo",
      "grade",
      "run",
      "--target",
      "kata",
      "--path",
      GRADE_RUN_DOCUMENT,
      "--run-id",
      "cli-options",
      "--isolate-pipeline-state",
      "--by",
      "grader-alias",
      "--exec-defaults",
      "custom-defaults.yaml",
    ]);
    expect(resolveActor).toHaveBeenCalledWith(
      expect.objectContaining({
        by: "grader-alias",
        isolatePipelineState: true,
        execDefaultsPath: "custom-defaults.yaml",
      }),
    );
    expect(executePlan).toHaveBeenCalledWith(
      expect.objectContaining({
        nickname: "actual-grader",
        execDefaultsPath: "custom-defaults.yaml",
      }),
    );
    expect(
      readGradeResultForDocument({ documentPath: GRADE_RUN_DOCUMENT, project: "test" }),
    ).toMatchObject({ graded_by: "actual-grader" });
  });

  it("collects repeated --by entries and forwards --parallel", async () => {
    const resolveActor = vi.fn().mockReturnValue("actual-grader");
    const program = new Command();
    registerGradeCommand(program, { executePlan, resolveActor });
    await program.parseAsync([
      "node",
      "specdojo",
      "grade",
      "run",
      "--target",
      "kata",
      "--path",
      GRADE_RUN_DOCUMENT,
      "--run-id",
      "parallel-cli",
      "--parallel",
      "3",
      "--by",
      "grader-alias",
      "--by",
      "actual-grader",
      "--by",
      "grader-alias",
      "--dry-run",
    ]);
    expect(resolveActor.mock.calls.map(([opts]) => opts.by)).toEqual([
      "grader-alias",
      "actual-grader",
      "grader-alias",
    ]);
    expect(executePlan).not.toHaveBeenCalled();
  });

  it("still forwards the deprecated --stage-1-executor alias as --by", async () => {
    const resolveActor = vi.fn().mockReturnValue("actual-grader");
    const program = new Command();
    registerGradeCommand(program, { executePlan, resolveActor });
    vi.spyOn(process.stderr, "write").mockReturnValue(true);
    try {
      await program.parseAsync([
        "node",
        "specdojo",
        "grade",
        "run",
        "--target",
        "kata",
        "--path",
        GRADE_RUN_DOCUMENT,
        "--run-id",
        "stage-1-alias",
        "--isolate-pipeline-state",
        "--stage-1-executor",
        "grader-alias",
      ]);
      expect(resolveActor).toHaveBeenCalledWith(expect.objectContaining({ by: "grader-alias" }));
    } finally {
      vi.mocked(process.stderr.write).mockRestore();
    }
  });

  it("dry-run selects the kind and resolves aliases without writing or executing", async () => {
    expect(resolveGradeRunActor({ project: "test", by: "grader-alias" })).toBe("actual-grader");
    const result = await grade({
      ...options,
      kind: "rulebook",
      by: "grader-alias",
      dryRun: true,
    });
    expect(result.documents.map((item) => item.path)).toEqual([GRADE_RUN_DOCUMENT]);
    expect(executePlan).not.toHaveBeenCalled();
    expect(existsSync("execution")).toBe(false);
    expect((await grade({ ...options, kind: "recipe", dryRun: true })).documents).toEqual([]);
  });

  it("writes canonical grade with the actual actor and never reapplies completed stages", async () => {
    await grade({ ...options, by: "grader-alias" });
    const first = readGradeResultForDocument({ documentPath: GRADE_RUN_DOCUMENT, project: "test" });
    expect(first).toMatchObject({ graded_by: "actual-grader", score: 100, verdict: "pass" });
    await grade({ ...options, by: "grader-alias" });
    expect(executePlan).toHaveBeenCalledTimes(1);
    expect(
      readGradeResultForDocument({ documentPath: GRADE_RUN_DOCUMENT, project: "test" }),
    ).toEqual(first);
    expect(
      readGradePipelineState({ target: "kata", project: "test", path: GRADE_RUN_DOCUMENT }),
    ).toBeUndefined();
  });

  it("freezes filtered selection and resumes only failed documents", async () => {
    const other = GRADE_RUN_DOCUMENT.replace("example", "other");
    writeFileSync(
      other,
      readFileSync(GRADE_RUN_DOCUMENT, "utf8").replace("test:example", "test:other"),
    );
    const request = { ...options, paths: [GRADE_RUN_DOCUMENT, other], changedOnly: true };
    executePlan.mockResolvedValueOnce({
      actor: "actual-grader",
      command: "test",
      execution: { result: "success", exitCode: 0, stdout: GRADE_RUN_MARKERS, stderr: "" },
    });
    executePlan.mockRejectedValueOnce(new Error("interrupted"));
    await expect(grade(request)).rejects.toThrow(/other-rulebook.md: interrupted/);
    expect(readGradePipelineState({ target: "kata", project: "test", path: other })).toMatchObject({
      stage_failed: 1,
      consecutive_failures: 1,
    });
    const stored = readGradeResultForDocument({
      documentPath: GRADE_RUN_DOCUMENT,
      project: "test",
    });
    await grade(request);
    expect(executePlan).toHaveBeenCalledTimes(3);
    expect(
      readGradeResultForDocument({ documentPath: GRADE_RUN_DOCUMENT, project: "test" }),
    ).toEqual(stored);
  });

  it("recovers an interruption after canonical apply without applying or executing twice", async () => {
    await grade(options);
    const first = readGradeResultForDocument({ documentPath: GRADE_RUN_DOCUMENT, project: "test" });
    const statePath = "execution/grade/generated/runs/native-test/run.json";
    const state = JSON.parse(readFileSync(statePath, "utf8"));
    state.documents[0].status = "pending";
    delete state.documents[0].resultHash;
    writeFileSync(statePath, JSON.stringify(state));
    recordGradePipelineStage({
      target: "kata",
      project: "test",
      path: GRADE_RUN_DOCUMENT,
      runId: "native-test",
      stage: 1,
      stageTotal: 1,
      maxFailures: 3,
      status: "failed",
    });
    await grade(options);
    expect(executePlan).toHaveBeenCalledTimes(1);
    expect(
      readGradeResultForDocument({ documentPath: GRADE_RUN_DOCUMENT, project: "test" }),
    ).toEqual(first);
    expect(
      readGradePipelineState({ target: "kata", project: "test", path: GRADE_RUN_DOCUMENT }),
    ).toBeUndefined();
  });

  it("ends a run with completed and failed documents as partial (exit code 2)", async () => {
    const other = GRADE_RUN_DOCUMENT.replace("example", "other");
    writeFileSync(
      other,
      readFileSync(GRADE_RUN_DOCUMENT, "utf8").replace("test:example", "test:other"),
    );
    executePlan.mockResolvedValueOnce({
      actor: "actual-grader",
      command: "test",
      execution: { result: "success", exitCode: 0, stdout: GRADE_RUN_MARKERS, stderr: "" },
    });
    executePlan.mockRejectedValueOnce(new Error("interrupted"));
    const failure = await grade({ ...options, paths: [GRADE_RUN_DOCUMENT, other] }).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(GradeRunIncompleteError);
    expect(failure).toMatchObject({
      exitCode: GRADE_RUN_PARTIAL_EXIT_CODE,
      message: expect.stringMatching(/completed=1 failed=1/),
    });
  });

  it("ends a run without any completed document with exit code 1", async () => {
    executePlan.mockRejectedValueOnce(new Error("interrupted"));
    await expect(grade(options)).rejects.toMatchObject({ exitCode: 1 });
  });

  it("stops at a rate limit with exit code 75 and resumes the same run id", async () => {
    executePlan.mockResolvedValueOnce({
      actor: "actual-grader",
      command: "test",
      execution: { result: "rate_limit", exitCode: 1, stdout: "", stderr: "limit" },
    });
    await expect(grade(options)).rejects.toMatchObject({
      exitCode: GRADE_RUN_RATE_LIMIT_EXIT_CODE,
      message: expect.stringMatching(/rate limit[\s\S]*grade run remaining: /),
    });
    expect(
      readGradePipelineState({ target: "kata", project: "test", path: GRADE_RUN_DOCUMENT }),
    ).toBeUndefined();
    await grade(options);
    expect(executePlan).toHaveBeenCalledTimes(2);
    expect(
      readGradeResultForDocument({ documentPath: GRADE_RUN_DOCUMENT, project: "test" }),
    ).toMatchObject({ graded_by: "actual-grader" });
  });

  it("stops immediately at a rate limit without running subsequent documents when --kata is not specified", async () => {
    const other = GRADE_RUN_DOCUMENT.replace("example", "other");
    writeFileSync(
      other,
      readFileSync(GRADE_RUN_DOCUMENT, "utf8").replace("test:example", "test:other"),
    );
    executePlan.mockResolvedValueOnce({
      actor: "actual-grader",
      command: "test",
      execution: { result: "rate_limit", exitCode: 1, stdout: "", stderr: "limit" },
    });
    await expect(grade({ ...options, paths: [GRADE_RUN_DOCUMENT, other] })).rejects.toMatchObject({
      exitCode: GRADE_RUN_RATE_LIMIT_EXIT_CODE,
      message: expect.stringMatching(/rate limit[\s\S]*grade run remaining: /),
    });
    expect(executePlan).toHaveBeenCalledTimes(1);
  });

  describe("--fallback-by", () => {
    const rateLimit = {
      actor: "primary",
      command: "test",
      execution: { result: "rate_limit" as const, exitCode: 1, stdout: "", stderr: "limit" },
    };
    const resolveActor = (opts: { by?: string }) => opts.by ?? "primary";
    const run = (extra: Partial<GradeRunOptions>) =>
      runGrade(
        { ...options, by: "primary", ...extra },
        { executePlan, resolveActor: (opts) => resolveActor(opts) },
      );

    it("continues the same run id with the fallback grader and records who graded", async () => {
      executePlan.mockResolvedValueOnce(rateLimit);
      executePlan.mockImplementationOnce(async (input) => ({
        actor: input.nickname,
        command: "test",
        execution: { result: "success", exitCode: 0, stdout: GRADE_RUN_MARKERS, stderr: "" },
      }));
      const result = await run({ fallbackBy: "backup" });
      expect(executePlan.mock.calls.map(([input]) => input.nickname)).toEqual([
        "primary",
        "backup",
      ]);
      expect(result.documents[0]).toMatchObject({ status: "complete", actor: "backup" });
      expect(
        readGradeResultForDocument({ documentPath: GRADE_RUN_DOCUMENT, project: "test" }),
      ).toMatchObject({ graded_by: "backup" });
    });

    it("stops with exit code 75 when the fallback grader also hits a rate limit", async () => {
      executePlan.mockResolvedValueOnce(rateLimit);
      executePlan.mockResolvedValueOnce({ ...rateLimit, actor: "backup" });
      await expect(run({ fallbackBy: "backup" })).rejects.toMatchObject({
        exitCode: GRADE_RUN_RATE_LIMIT_EXIT_CODE,
        message: expect.stringMatching(/agent=backup[\s\S]*grade run remaining: /),
      });
      expect(executePlan).toHaveBeenCalledTimes(2);
    });

    it("rejects a fallback equal to the primary grader before running an agent", async () => {
      await expect(run({ fallbackBy: "primary" })).rejects.toThrow(/must differ/);
      await expect(run({ fallbackBy: " " })).rejects.toThrow(/Invalid --fallback-by/);
      expect(executePlan).not.toHaveBeenCalled();
    });
  });

  it("compares each Kata document with the same-kind prj-overview document", async () => {
    const reference = "docs/ja/specdojo/rulebooks/prj-overview-rulebook.md";
    writeFileSync(
      reference,
      readFileSync(GRADE_RUN_DOCUMENT, "utf8").replace("test:example", "test:prj-overview"),
    );
    await grade({ ...options, referencePerKind: true });
    const planPath = executePlan.mock.calls[0]?.[0].planPath;
    expect(planPath).toBeDefined();
    expect(readFileSync(planPath!, "utf8")).toContain("prj-overview-rulebook.md");
    await expect(
      grade({ ...options, runId: "both", referencePerKind: true, reference }),
    ).rejects.toThrow(/either --reference or --reference-per-kind/);
    await expect(
      grade({ ...options, runId: "deliverable", target: "deliverable", referencePerKind: true }),
    ).rejects.toThrow(/only valid for kata/);
  });

  it("rejects context changes and run-id reuse with different options", async () => {
    await grade(options);
    await expect(grade({ ...options, kind: "all" })).rejects.toThrow(/configuration changed/);
    writeFileSync(GRADE_RUN_DOCUMENT, `${readFileSync(GRADE_RUN_DOCUMENT, "utf8")}\nChanged.\n`);
    await expect(grade(options)).rejects.toThrow(/context changed/);
    expect(executePlan).toHaveBeenCalledTimes(1);
  });

  describe("unreadable agent output (PJR-3AZS)", () => {
    const output = (stdout: string) => ({
      actor: "actual-grader",
      command: "test",
      execution: { result: "success" as const, exitCode: 0, stdout, stderr: "" },
    });
    const statePath = "execution/grade/generated/runs/native-test/run.json";
    const stageDirectory = "execution/grade/generated/runs/native-test/1/stage-1";
    const unreadable = "[END VIEWPOINT]\n";

    it("reruns the document once and records the retry and its reason", async () => {
      executePlan.mockResolvedValueOnce(output(unreadable));
      const log = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
      try {
        const result = await grade(options);
        expect(result.documents[0]).toMatchObject({
          status: "complete",
          retries: [{ reason: "line 1: unexpected END VIEWPOINT marker", actor: "actual-grader" }],
        });
        expect(log.mock.calls.map(([line]) => String(line)).join("")).toContain(
          `grade run: retry ${GRADE_RUN_DOCUMENT} (1/1) after unreadable output from actual-grader: line 1: unexpected END VIEWPOINT marker`,
        );
      } finally {
        log.mockRestore();
      }
      expect(executePlan).toHaveBeenCalledTimes(2);
      expect(JSON.parse(readFileSync(statePath, "utf8")).documents[0].retries).toHaveLength(1);
      expect(readFileSync(`${stageDirectory}/executor-output.attempt-1.txt`, "utf8")).toBe(
        unreadable,
      );
      expect(readFileSync(`${stageDirectory}/executor-output.txt`, "utf8")).toBe(GRADE_RUN_MARKERS);
      expect(
        readGradeResultForDocument({ documentPath: GRADE_RUN_DOCUMENT, project: "test" }),
      ).toMatchObject({ verdict: "pass" });
    });

    it("counts a failure without creating a grade when the rerun is unreadable too", async () => {
      executePlan.mockResolvedValue(output("invalid analysis"));
      await expect(grade(options)).rejects.toThrow(
        /grade run incomplete[\s\S]*unreadable output after 1 retry:\n\$analysis: No VIEWPOINT markers/,
      );
      expect(executePlan).toHaveBeenCalledTimes(2);
      expect(
        readGradeResultForDocument({ documentPath: GRADE_RUN_DOCUMENT, project: "test" }),
      ).toBeUndefined();
      expect(
        readGradePipelineState({ target: "kata", project: "test", path: GRADE_RUN_DOCUMENT }),
      ).toMatchObject({ stage_failed: 1, consecutive_failures: 1 });
    });

    it("does not rerun readable output with a rubric mistake", async () => {
      executePlan.mockResolvedValueOnce(
        output("[VIEWPOINT vp-unknown]\nLEVEL: 4\nVerified.\n[END VIEWPOINT]\n"),
      );
      await expect(grade(options)).rejects.toThrow(/unknown or non-applicable viewpoint/);
      expect(executePlan).toHaveBeenCalledTimes(1);
      expect(JSON.parse(readFileSync(statePath, "utf8")).documents[0].retries).toBeUndefined();
    });

    it("does not rerun agent failures", async () => {
      executePlan.mockResolvedValueOnce({
        actor: "actual-grader",
        command: "test",
        execution: { result: "failure", exitCode: 1, stdout: unreadable, stderr: "boom" },
      });
      await expect(grade(options)).rejects.toThrow(/agent actual-grader: failure exit=1/);
      expect(executePlan).toHaveBeenCalledTimes(1);
    });
  });

  it("isolates retry limits and completion from shared and other run state", async () => {
    const subject = { target: "kata" as const, project: "test", path: GRADE_RUN_DOCUMENT };
    const shared = recordGradePipelineStage({
      ...subject,
      runId: "shared-failure",
      stage: 1,
      stageTotal: 1,
      maxFailures: 1,
      status: "failed",
    });
    const request = {
      ...options,
      isolatePipelineState: true,
      workDir: "execution/grade/generated/custom-review",
      maxStageFailures: 2,
    };
    const directory = `${request.workDir}/pipeline`;
    executePlan.mockRejectedValueOnce(new Error("agent failed"));
    await expect(grade(request)).rejects.toThrow(/agent failed/);
    expect(readGradePipelineState({ ...subject, directory })).toMatchObject({
      stage_failed: 1,
      consecutive_failures: 1,
    });
    const invalid = {
      actor: "actual-grader",
      command: "test",
      execution: {
        result: "success" as const,
        exitCode: 0,
        stdout: "invalid analysis",
        stderr: "",
      },
    };
    // The unreadable output is rerun once within the same run and still counts as one failure.
    executePlan.mockResolvedValueOnce(invalid).mockResolvedValueOnce(invalid);
    await expect(grade(request)).rejects.toThrow(/grade run incomplete/);
    expect(readGradePipelineState({ ...subject, directory })).toMatchObject({
      consecutive_failures: 2,
    });
    await expect(grade(request)).rejects.toThrow(/stage failure limit reached/);
    expect(executePlan).toHaveBeenCalledTimes(3);
    // A new review run starts independently, even for the same document.
    await grade({ ...options, runId: "another-review", isolatePipelineState: true });
    expect(readGradePipelineState(subject)).toEqual(shared);
    expect(readGradePipelineState({ ...subject, directory })?.consecutive_failures).toBe(2);
    expect(executePlan).toHaveBeenCalledTimes(4);
  });

  it("removes only its private failure state when an isolated run resumes successfully", async () => {
    const request = { ...options, isolatePipelineState: true };
    const subject = { target: "kata" as const, project: "test", path: GRADE_RUN_DOCUMENT };
    const directory = `execution/grade/generated/runs/${request.runId}/pipeline`;
    executePlan.mockRejectedValueOnce(new Error("interrupted"));
    await expect(grade(request)).rejects.toThrow(/interrupted/);
    expect(readGradePipelineState(subject)).toBeUndefined();
    expect(readGradePipelineState({ ...subject, directory })?.stage_failed).toBe(1);
    await grade(request);
    expect(readGradePipelineState({ ...subject, directory })).toBeUndefined();
    await grade(request);
    expect(executePlan).toHaveBeenCalledTimes(2);
  });

  it("rejects work directories outside the repository", async () => {
    await expect(grade({ ...options, workDir: "..", dryRun: true })).rejects.toThrow(
      /inside the repository/,
    );
    expect(executePlan).not.toHaveBeenCalled();
  });

  it("falls back to packaged common viewpoints when viewpoints_path is absent", () => {
    writeFileSync(
      ".specdojo/specdojo.config.json",
      JSON.stringify({ version: 1, current_project: "test", projects: { test: {} } }),
    );
    expect(loadViewpoints("test").id).toBe("specdojo:pm-review-viewpoints");
  });

  it("accepts only declared sibling roots, rejects traversal and symlink escapes", () => {
    const products = join(root, "products");
    mkdirSync(products);
    const allowed = join(products, "allowed");
    const outside = join(products, "outside");
    mkdirSync(allowed);
    mkdirSync(outside);
    writeFileSync(join(allowed, "doc.md"), readFileSync(GRADE_RUN_DOCUMENT, "utf8"));
    writeFileSync(join(outside, "doc.md"), "outside");
    // Project root beside both product directories.
    const projectRoot = join(products, "project");
    writeGradeRunFixture(projectRoot);
    const configPath = join(projectRoot, ".specdojo/specdojo.config.json");
    const config = JSON.parse(readFileSync(configPath, "utf8"));
    config.projects.test.repos = [{ name: "allowed", path: "../allowed" }];
    config.projects.other = { repos: [{ name: "outside", path: "../outside" }] };
    writeFileSync(configPath, JSON.stringify(config));
    process.chdir(projectRoot);
    expect(
      discoverGradeTargets({
        target: "deliverable",
        project: "test",
        paths: ["../allowed/doc.md"],
      }),
    ).toEqual([join(allowed, "doc.md")]);
    expect(() => resolveSafeMarkdownPath("../outside/doc.md")).toThrow(/outside repository/);
    expect(resolveSafeMarkdownPath("../outside/doc.md", projectRoot, "other")).toBe(
      join(outside, "doc.md"),
    );
    expect(() => resolveSafeMarkdownPath("../allowed/../outside/doc.md")).toThrow(
      /outside repository/,
    );
    symlinkSync(join(outside, "doc.md"), join(allowed, "escaped.md"));
    expect(() => resolveSafeMarkdownPath("../allowed/escaped.md")).toThrow(/outside repository/);
    process.chdir(root);
  });

  it("grades declared sibling deliverables with criteria sidecars and resumes failures", async () => {
    // A nested project lets ../product remain inside the disposable fixture.
    const projectRoot = join(root, "project");
    writeGradeRunFixture(projectRoot);
    const product = join(root, "product");
    mkdirSync(product);
    writeFileSync(
      join(product, "document.md"),
      readFileSync(GRADE_RUN_DOCUMENT, "utf8").replace("test:example-rulebook", "test:deliverable"),
    );
    const configPath = join(projectRoot, ".specdojo/specdojo.config.json");
    const config = JSON.parse(readFileSync(configPath, "utf8"));
    config.projects.test.repos = [{ name: "product", path: "../product" }];
    config.current_project = "other";
    config.projects.other = {};
    writeFileSync(configPath, JSON.stringify(config));
    writeFileSync(
      join(projectRoot, "catalog/dct-docs.yaml"),
      dump({
        id: "test:dct-docs",
        type: "catalog",
        status: "draft",
        rulebook: "none",
        base_path: "../product",
        groups: [
          {
            title: "Documents",
            deliverables: [
              {
                local_id: "document",
                name: "Document",
                kind: "document",
                path: "document.md",
                done_criteria: [
                  { text: "Content verified", roles: ["QE"], viewpoint: "vp-content" },
                ],
              },
            ],
          },
        ],
      }),
    );
    process.chdir(projectRoot);
    const request: GradeRunOptions = {
      target: "deliverable",
      project: "test",
      paths: ["../product/document.md"],
      runId: "product",
    };
    executePlan.mockRejectedValueOnce(new Error("interrupted"));
    await expect(grade(request)).rejects.toThrow(/interrupted/);
    expect(
      readGradePipelineState({
        target: "deliverable",
        project: "test",
        path: "../product/document.md",
      }),
    ).toMatchObject({ document: "../product/document.md" });
    executePlan.mockResolvedValueOnce({
      actor: "actual-grader",
      command: "test",
      execution: {
        result: "success",
        exitCode: 0,
        stdout: `${GRADE_RUN_MARKERS}[DONE_CRITERIA]\nDC-001: satisfied: Content verified.\n[END DONE_CRITERIA]\n`,
        stderr: "",
      },
    });
    await grade(request);
    expect(
      readGradeResultForDocument({ documentPath: "../product/document.md", project: "test" }),
    ).toMatchObject({ graded_by: "actual-grader", done_criteria: { satisfied: 1 } });
  });

  it("resumes same-id documents across repositories without replacing completed results", async () => {
    const projectRoot = join(root, "project");
    writeGradeRunFixture(projectRoot);
    const configPath = join(projectRoot, ".specdojo/specdojo.config.json");
    const config = JSON.parse(readFileSync(configPath, "utf8"));
    config.projects.test.repos = [
      { name: "api", path: "../api-checkout" },
      { name: "web", path: "../web-checkout" },
    ];
    writeFileSync(configPath, JSON.stringify(config));
    const content = readFileSync(GRADE_RUN_DOCUMENT, "utf8").replace(
      "test:example-rulebook",
      "shared-document",
    );
    for (const repo of ["api-checkout", "web-checkout"]) {
      mkdirSync(join(root, repo));
      writeFileSync(join(root, repo, "document.md"), content);
    }
    writeFileSync(join(projectRoot, "document.md"), content);
    process.chdir(projectRoot);
    const request: GradeRunOptions = {
      target: "deliverable",
      project: "test",
      paths: ["document.md", "../api-checkout/document.md", "../web-checkout/document.md"],
      runId: "same-id-repos",
    };
    const success = {
      actor: "actual-grader",
      command: "test",
      execution: { result: "success", exitCode: 0, stdout: GRADE_RUN_MARKERS, stderr: "" },
    } as const;
    executePlan.mockResolvedValueOnce(success);
    executePlan.mockRejectedValueOnce(new Error("interrupted"));
    await expect(grade(request)).rejects.toThrow(/interrupted/);
    expect(executePlan).toHaveBeenCalledTimes(3);
    const completed = request.paths!.flatMap((path) => {
      const stored = readGradeResultForDocument({ documentPath: path, project: "test" });
      return stored ? [{ path, stored }] : [];
    });
    expect(completed).toHaveLength(2);

    await grade(request);
    expect(executePlan).toHaveBeenCalledTimes(4);
    for (const { path, stored } of completed) {
      expect(readGradeResultForDocument({ documentPath: path, project: "test" })).toEqual(stored);
    }
    for (const path of request.paths!) {
      expect(readGradeResultForDocument({ documentPath: path, project: "test" })).toMatchObject({
        document: "shared-document",
        path,
      });
    }
    for (const result of [
      "shared-document.yaml",
      "api/shared-document.yaml",
      "web/shared-document.yaml",
    ]) {
      expect(existsSync(join(projectRoot, "execution/grade/results", result))).toBe(true);
    }
    await grade(request);
    expect(executePlan).toHaveBeenCalledTimes(4);
  });

  describe("batch kata grading (--kata)", () => {
    function setupKata(name: string, withSample = true): { rulebook: string; sample?: string } {
      const rulebookRel = `docs/ja/specdojo/rulebooks/${name}-rulebook.md`;
      const rulebookPath = join(root, rulebookRel);
      mkdirSync(dirname(rulebookPath), { recursive: true });
      writeFileSync(
        rulebookPath,
        `---\nspecdojo:\n  id: test:${name}-rulebook\n  type: rulebook\n  status: draft\n  rulebook: none\n---\n\n# ${name} Rulebook\n`,
        "utf8",
      );
      let sampleRel: string | undefined;
      if (withSample) {
        sampleRel = `docs/ja/specdojo/samples/${name}-sample.md`;
        const samplePath = join(root, sampleRel);
        mkdirSync(dirname(samplePath), { recursive: true });
        writeFileSync(
          samplePath,
          `---\nspecdojo:\n  id: test:${name}-sample\n  type: sample\n  status: draft\n  rulebook: test:${name}-rulebook\n---\n\n# ${name} Sample\n`,
          "utf8",
        );
      }
      return { rulebook: rulebookRel, sample: sampleRel };
    }

    it("evaluates rulebook and sample pairs in order for multiple kata", async () => {
      setupKata("alpha");
      setupKata("beta");
      const stdoutSpy = vi.spyOn(process.stdout, "write");

      const result = await grade({
        target: "kata",
        project: "test",
        runId: "kata-batch-success",
        kata: ["alpha", "beta"],
      });

      expect(executePlan).toHaveBeenCalledTimes(4);
      expect(result.documents.map((d) => d.path)).toEqual([
        "docs/ja/specdojo/rulebooks/alpha-rulebook.md",
        "docs/ja/specdojo/samples/alpha-sample.md",
        "docs/ja/specdojo/rulebooks/beta-rulebook.md",
        "docs/ja/specdojo/samples/beta-sample.md",
      ]);
      expect(result.documents.every((d) => d.status === "complete")).toBe(true);

      const stdoutOutput = stdoutSpy.mock.calls.map((c) => String(c[0])).join("");
      expect(stdoutOutput).toContain("kata results:\n");
      expect(stdoutOutput).toContain("alpha: 完了 (complete)\n");
      expect(stdoutOutput).toContain("beta: 完了 (complete)\n");
      stdoutSpy.mockRestore();
    });

    it("rejects unknown kata names before execution", async () => {
      setupKata("alpha");

      await expect(
        grade({
          target: "kata",
          project: "test",
          runId: "kata-unknown",
          kata: ["alpha", "unknown-one", "unknown-two"],
        }),
      ).rejects.toThrow("Unknown kata: unknown-one, unknown-two");

      expect(executePlan).not.toHaveBeenCalled();
    });

    it("does not skip remaining kata on failure and exits with code 2 for mixed results", async () => {
      setupKata("alpha");
      setupKata("beta");
      const stdoutSpy = vi.spyOn(process.stdout, "write");

      // alpha-rulebook fails
      executePlan.mockResolvedValueOnce({
        actor: "actual-grader",
        command: "test",
        execution: { result: "failure", exitCode: 1, stdout: "", stderr: "failed" },
      });
      // alpha-sample succeeds
      executePlan.mockResolvedValueOnce({
        actor: "actual-grader",
        command: "test",
        execution: { result: "success", exitCode: 0, stdout: GRADE_RUN_MARKERS, stderr: "" },
      });
      // beta-rulebook succeeds
      executePlan.mockResolvedValueOnce({
        actor: "actual-grader",
        command: "test",
        execution: { result: "success", exitCode: 0, stdout: GRADE_RUN_MARKERS, stderr: "" },
      });
      // beta-sample succeeds
      executePlan.mockResolvedValueOnce({
        actor: "actual-grader",
        command: "test",
        execution: { result: "success", exitCode: 0, stdout: GRADE_RUN_MARKERS, stderr: "" },
      });

      await expect(
        grade({
          target: "kata",
          project: "test",
          runId: "kata-mixed-failure",
          kata: ["alpha", "beta"],
        }),
      ).rejects.toMatchObject({
        exitCode: GRADE_RUN_PARTIAL_EXIT_CODE,
        message: expect.stringMatching(/grade run incomplete: completed=3 failed=1/),
      });

      // All 4 documents were evaluated without skipping beta
      expect(executePlan).toHaveBeenCalledTimes(4);

      const stdoutOutput = stdoutSpy.mock.calls.map((c) => String(c[0])).join("");
      expect(stdoutOutput).toContain("kata results:\n");
      expect(stdoutOutput).toContain("alpha: 失敗 (failed)\n");
      expect(stdoutOutput).toContain("beta: 完了 (complete)\n");
      stdoutSpy.mockRestore();
    });

    it("does not skip remaining kata on rate limit and exits with code 75", async () => {
      setupKata("alpha");
      setupKata("beta");
      const stdoutSpy = vi.spyOn(process.stdout, "write");

      // alpha-rulebook rate-limited
      executePlan.mockResolvedValueOnce({
        actor: "actual-grader",
        command: "test",
        execution: { result: "rate_limit", exitCode: 1, stdout: "", stderr: "rate limited" },
      });
      // alpha-sample succeeds
      executePlan.mockResolvedValueOnce({
        actor: "actual-grader",
        command: "test",
        execution: { result: "success", exitCode: 0, stdout: GRADE_RUN_MARKERS, stderr: "" },
      });
      // beta-rulebook succeeds
      executePlan.mockResolvedValueOnce({
        actor: "actual-grader",
        command: "test",
        execution: { result: "success", exitCode: 0, stdout: GRADE_RUN_MARKERS, stderr: "" },
      });
      // beta-sample succeeds
      executePlan.mockResolvedValueOnce({
        actor: "actual-grader",
        command: "test",
        execution: { result: "success", exitCode: 0, stdout: GRADE_RUN_MARKERS, stderr: "" },
      });

      await expect(
        grade({
          target: "kata",
          project: "test",
          runId: "kata-rate-limit",
          kata: ["alpha", "beta"],
        }),
      ).rejects.toMatchObject({
        exitCode: GRADE_RUN_RATE_LIMIT_EXIT_CODE,
        message: expect.stringMatching(/grade run stopped by rate limit/),
      });

      // Did not skip remaining kata
      expect(executePlan).toHaveBeenCalledTimes(4);

      const stdoutOutput = stdoutSpy.mock.calls.map((c) => String(c[0])).join("");
      expect(stdoutOutput).toContain("kata results:\n");
      expect(stdoutOutput).toContain("alpha: 未実行 (pending)\n");
      expect(stdoutOutput).toContain("beta: 完了 (complete)\n");
      stdoutSpy.mockRestore();
    });

    it("rejects --kata when target is deliverable", async () => {
      await expect(
        grade({
          target: "deliverable",
          project: "test",
          runId: "kata-err-target",
          kata: ["alpha"],
        }),
      ).rejects.toThrow("--kata is only valid for kata");
    });

    it("rejects both --path and --kata specified together", async () => {
      setupKata("alpha");
      await expect(
        grade({
          target: "kata",
          project: "test",
          runId: "kata-err-both",
          paths: ["docs/ja/specdojo/rulebooks/alpha-rulebook.md"],
          kata: ["alpha"],
        }),
      ).rejects.toThrow("Use either --path or --kata");
    });
  });
});
