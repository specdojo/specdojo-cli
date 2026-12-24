import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dump } from "js-yaml";
import {
  GRADE_RUN_PARTIAL_EXIT_CODE,
  GradeRunIncompleteError,
  runGrade,
  type GradeRunOptions,
} from "../../../src/grade/run.js";
import type { GradeAgentRuntime } from "../../../src/shared/agent-plan.js";
import { gitOutput } from "../../../src/shared/git.js";
import {
  createGradeWorktreeRuntime,
  resolveGradeExecutionSetting,
} from "../../../src/exec/grade-worktree.js";
import {
  GRADE_RUN_DOCUMENT,
  GRADE_RUN_MARKERS,
  writeGradeRunFixture,
} from "../../helpers/grade-run-fixture.js";
import { crashDuringIntegration } from "../../helpers/crashed-integration.js";

const SECOND_DOCUMENT = "docs/ja/specdojo/rulebooks/second-rulebook.md";
const originalCwd = process.cwd();
let workspace: string;
let root: string;
const git = (cwd: string, ...args: string[]) => gitOutput(cwd, args).trim();
const success = {
  actor: "grader",
  command: "test",
  execution: {
    result: "success" as const,
    exitCode: 0,
    stdout: GRADE_RUN_MARKERS,
    stderr: "",
  },
};
const failure = {
  actor: "grader",
  command: "test",
  execution: { result: "failure" as const, exitCode: 1, stdout: "", stderr: "boom" },
};
const executePlan = vi.fn<GradeAgentRuntime["executePlan"]>();
// Root status observed while each agent runs; the run must not touch the current working tree.
let rootStatusDuringRun: string[] = [];
const runtime: GradeAgentRuntime = {
  executePlan,
  resolveActor: () => "grader",
  resolveExecution: resolveGradeExecutionSetting,
  worktree: createGradeWorktreeRuntime({
    installDependencies: () => undefined,
    generateArtifacts: () => undefined,
  }),
};
const request = (overrides: Partial<GradeRunOptions> = {}): GradeRunOptions => ({
  target: "kata",
  project: "test",
  paths: [GRADE_RUN_DOCUMENT, SECOND_DOCUMENT],
  runId: "nightly",
  ...overrides,
});
const worktreePath = (runId: string) => join(workspace, "worktrees", `test-grade-${runId}`);
const resultFiles = (cwd: string) =>
  git(cwd, "ls-files", "--", "execution/grade/results").split("\n").filter(Boolean);

beforeEach(() => {
  workspace = mkdtempSync(join(tmpdir(), "specdojo-grade-worktree-"));
  root = join(workspace, "repo");
  mkdirSync(root);
  writeGradeRunFixture(root);
  writeFileSync(
    join(root, SECOND_DOCUMENT),
    readFileSync(join(root, GRADE_RUN_DOCUMENT), "utf8").replace(
      "test:example-rulebook",
      "test:second-rulebook",
    ),
  );
  writeFileSync(join(root, ".gitignore"), "execution/grade/generated/\nexecution/exec/.locks/\n");
  git(root, "init");
  git(root, "add", ".");
  git(root, "commit", "-m", "initial");
  process.chdir(root);
  rootStatusDuringRun = [];
  executePlan.mockReset();
  executePlan.mockImplementation(async () => {
    rootStatusDuringRun.push(git(root, "status", "--porcelain"));
    return success;
  });
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
});
afterEach(() => {
  process.chdir(originalCwd);
  vi.restoreAllMocks();
  rmSync(workspace, { recursive: true, force: true });
});

describe("grade run in a worktree", () => {
  it.each([1, 2])(
    "grades documents with %s workers and integrates them as one commit",
    async (parallel) => {
      const head = git(root, "rev-parse", "HEAD");

      await runGrade(request({ execution: "worktree", parallel }), runtime);

      expect(executePlan).toHaveBeenCalledTimes(2);
      expect(
        executePlan.mock.calls.every(
          ([opts]) => opts.capacityExecutionPath === join(root, "execution"),
        ),
      ).toBe(true);
      expect(rootStatusDuringRun).toEqual(["", ""]);
      expect(git(root, "rev-list", "--count", `${head}..HEAD`)).toBe("1");
      expect(git(root, "log", "-1", "--format=%B")).toBe(
        `chore(grade): record nightly (2 documents)\n\n- ${GRADE_RUN_DOCUMENT}\n- ${SECOND_DOCUMENT}`,
      );
      expect(resultFiles(root)).toHaveLength(2);
      expect(git(root, "status", "--porcelain")).toBe("");
      expect(existsSync(worktreePath("nightly"))).toBe(false);
      expect(git(root, "branch", "--list", "exec/test-grade-nightly")).toBe("");
    },
  );

  it("follows run.grade_execution: worktree when neither option is given", async () => {
    const defaults = join(workspace, "exec-defaults.yaml");
    writeFileSync(defaults, dump({ run: { grade_execution: "worktree" } }));
    const head = git(root, "rev-parse", "HEAD");

    await runGrade(request({ execDefaultsPath: defaults }), runtime);

    expect(rootStatusDuringRun).toEqual(["", ""]);
    expect(git(root, "rev-list", "--count", `${head}..HEAD`)).toBe("1");
    expect(git(root, "log", "-1", "--format=%s")).toBe(
      "chore(grade): record nightly (2 documents)",
    );
  });

  it("integrates the finished documents when the run stops, then resumes with the same run id", async () => {
    executePlan.mockResolvedValueOnce(success).mockResolvedValueOnce(failure);
    const head = git(root, "rev-parse", "HEAD");

    const stopped = runGrade(request({ execution: "worktree" }), runtime);

    await expect(stopped).rejects.toBeInstanceOf(GradeRunIncompleteError);
    await expect(stopped).rejects.toMatchObject({ exitCode: GRADE_RUN_PARTIAL_EXIT_CODE });
    expect(git(root, "log", "-1", "--format=%s")).toBe("chore(grade): record nightly (1 document)");
    expect(resultFiles(root)).toHaveLength(1);
    expect(git(root, "status", "--porcelain")).toBe("");

    await runGrade(request({ execution: "worktree" }), runtime);

    expect(executePlan).toHaveBeenCalledTimes(3);
    expect(git(root, "rev-list", "--count", `${head}..HEAD`)).toBe("2");
    expect(git(root, "log", "-1", "--format=%s")).toBe(
      "chore(grade): record nightly (2 documents)",
    );
    expect(resultFiles(root)).toHaveLength(2);
    expect(existsSync(worktreePath("nightly"))).toBe(false);
  });

  it("stops without integrating when the integration branch changed the same result", async () => {
    await runGrade(request({ execution: "worktree", runId: "first" }), runtime);
    const [resultPath] = resultFiles(root);
    executePlan.mockImplementationOnce(async () => {
      writeFileSync(join(root, resultPath!), "changed: on the integration branch\n");
      git(root, "commit", "-am", "integration branch change");
      return success;
    });
    const second = request({ execution: "worktree", runId: "second", paths: [GRADE_RUN_DOCUMENT] });

    const run = runGrade(second, runtime);

    await expect(run).rejects.toThrow(/could not integrate exec\/test-grade-second/);
    await expect(run).rejects.toThrow(/git worktree remove --force/);
    expect(git(root, "log", "-1", "--format=%s")).toBe("integration branch change");
    expect(git(root, "status", "--porcelain")).toBe("");
    expect(existsSync(worktreePath("second"))).toBe(true);
    expect(git(root, "log", "-1", "--format=%s", "exec/test-grade-second")).toBe(
      "chore(grade): record second",
    );
  });

  // PJR-SQKV
  it("does not integrate while a crashed integration left staged work", async () => {
    writeFileSync(join(root, "unrelated.txt"), "keep staged\n");
    git(root, "add", "unrelated.txt");
    crashDuringIntegration(root);
    const head = git(root, "rev-parse", "HEAD");

    const run = runGrade(request({ execution: "worktree" }), runtime);

    await expect(run).rejects.toThrow(/staged\.patch/);
    expect(git(root, "rev-parse", "HEAD")).toBe(head);
    expect(existsSync(worktreePath("nightly"))).toBe(true);
  });

  it.each([
    { name: "--in-place", overrides: { execution: "in-place" as const } },
    { name: "no setting", overrides: {} },
  ])("keeps grading in the current working tree with $name", async ({ overrides }) => {
    const head = git(root, "rev-parse", "HEAD");

    await runGrade(request({ ...overrides, commit: true }), runtime);

    expect(git(root, "log", "--format=%s", `${head}..HEAD`).split("\n")).toEqual([
      "chore(grade): record nightly",
      "chore(grade): record nightly",
    ]);
    expect(existsSync(join(workspace, "worktrees"))).toBe(false);
  });
});
