import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as worktreeGit from "../../../src/exec/worktree.js";
import {
  findExecWorktree,
  gitOutput,
  gitResult,
  type ExecWorktree,
} from "../../../src/exec/worktree.js";
import {
  abortMerge,
  assertCommitScope,
  checkpointAndEnsureWorktree,
  commitWorktreeChanges,
  deliverableStatus,
  discardStaleExecWorktree,
  FOLDED_COMMITS_TRAILER,
  isExecBranchMergedIntoCurrent,
  mergeWorktreeIntoCurrent,
  listOrphanedExecBranches,
  pruneOrphanedExecBranches,
  refreshWorktreeCheckpoint,
  releaseRootWorkingCopies,
  removeWorktree,
  selectStageablePaths,
  worktreeStatusPaths,
  WorktreeRemovedBranchDeletionError,
  UncommittedChangesError,
  type WorktreeOpsContext,
} from "../../../src/exec/worktree-ops.js";
import {
  readRegisterEventsFromContent,
  serializeRegisterEvents,
  validateRegisterEventLog,
  type RegisterEventV1,
} from "../../../src/register/events.js";
import { readSpecdojoFields } from "../../../src/register/item.js";
import { taskRecordPaths } from "../../../src/exec/run-records.js";
import { registerGradeResultPaths } from "../../../src/exec/run/register-grade-scope.js";
import { gradeCheckpointPaths } from "../../../src/exec/grade-checkpoint.js";
import { projectMergeBlockers } from "../../../src/exec/repo-integration.js";
import {
  acquireSchedulerLockAsync,
  releaseSchedulerLock,
  schedulerLockPath,
} from "../../../src/exec/events.js";
import { createPipelineState, writePipelineState } from "../../../src/exec/pipeline-state.js";
import { ensureReviewGrade, type ReviewGradeInvoke } from "../../../src/review/grade.js";
import { runGrade } from "../../../src/grade/run.js";
import {
  readGradePipelineState,
  recordGradePipelineStage,
} from "../../../src/grade/pipeline-state.js";
import {
  GRADE_RUN_DOCUMENT,
  GRADE_RUN_MARKERS,
  writeGradeRunFixture,
} from "../../helpers/grade-run-fixture.js";
import { crashDuringIntegration } from "../../helpers/crashed-integration.js";

const ENV_KEYS = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"];
const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

function git(cwd: string, ...args: string[]): string {
  return gitOutput(cwd, args).trim();
}

type Fixture = {
  repo: string;
  worktreeBase: string;
  schedulePath: string;
  executionPath: string;
  context: WorktreeOpsContext;
};

const fixtures: Fixture[] = [];

function writeFile(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function setupRepository(): Fixture {
  const repo = mkdtempSync(join(tmpdir(), "specdojo-worktree-ops-repo-"));
  const worktreeBase = mkdtempSync(join(tmpdir(), "specdojo-worktree-ops-base-"));
  const schedulePath = join(repo, "schedule");
  const executionPath = join(repo, "execution");
  mkdirSync(schedulePath, { recursive: true });
  mkdirSync(join(executionPath, "exec", "events"), { recursive: true });

  writeFileSync(join(repo, "README.md"), "# test\n", "utf8");
  git(repo, "init");
  git(repo, "add", "README.md");
  git(repo, "commit", "-m", "initial");

  // The scheduler lock used by merge resolves the execution root from these env vars.
  process.env.SPECDOJO_SCHEDULE_PATH = schedulePath;
  process.env.SPECDOJO_EXECUTION_PATH = executionPath;
  delete process.env.SPECDOJO_PROJECT;

  const fixture: Fixture = {
    repo,
    worktreeBase,
    schedulePath,
    executionPath,
    context: { repoRoot: repo, schedulePath, executionPath },
  };
  fixtures.push(fixture);
  return fixture;
}

// CLI 生成 plan と同じ specdojo 名前空間 frontmatter を持つ plan 本文を組み立てる。
// commit 許可リストは HEAD 側 plan のこの frontmatter（mode / approach / targets）から導出される。
function planWithIdentity(
  taskId: string,
  opts: {
    mode: "edit" | "review";
    approach?: string;
    targets?: string[];
    origin?: "schedule" | "register";
  },
): string {
  const lines = [
    "---",
    "specdojo:",
    `  id: xep-${taskId.toLowerCase()}`,
    "  type: exec-plan",
    "  rulebook: exec-plan-rulebook",
    `  task_id: ${taskId}`,
    `  mode: ${opts.mode}`,
    "  status: doing",
    "  project_id: prj-0001",
  ];
  if (opts.origin) lines.push(`  origin: ${opts.origin}`);
  if (opts.approach) lines.push(`  approach: ${opts.approach}`);
  if (opts.targets && opts.targets.length > 0) {
    lines.push("  targets:");
    for (const target of opts.targets) lines.push(`    - ${target}`);
  }
  lines.push("---", "", `# Plan ${taskId}`, "");
  return lines.join("\n");
}

function humanResultWithIdentity(
  taskId: string,
  opts: { mode: "edit" | "review"; approach?: string; targets?: string[] },
): string {
  const lines = [
    "---",
    "specdojo:",
    `  id: xer-${taskId.toLowerCase()}`,
    "  type: exec-result",
    `  task_id: ${taskId}`,
    `  mode: ${opts.mode}`,
    "  status: in_progress",
    "  project_id: prj-0001",
    '  started_at: "2026-06-13T00:00:00.000Z"',
    "  agent: human-actor",
    "  execution: human",
  ];
  if (opts.approach) lines.push(`  approach: ${opts.approach}`);
  if (opts.targets && opts.targets.length > 0) {
    lines.push("  targets:");
    for (const target of opts.targets) lines.push(`    - ${target}`);
  }
  lines.push("---", "", `# Result ${taskId}`, "");
  return lines.join("\n");
}

// Scaffold the execution-management files a claimed task starts with: plan, result, claim event.
function scaffoldTask(
  fixture: Fixture,
  taskId: string,
  planContent?: string,
  resultContent?: string,
): { planPath: string; resultPath: string; claimEventPath: string } {
  const planPath = taskRecordPaths(fixture.executionPath, taskId).plan;
  const resultPath = taskRecordPaths(fixture.executionPath, taskId).result;
  const claimEventPath = join(
    fixture.executionPath,
    "exec",
    "events",
    `20260613T000000Z_agent_${taskId}_claim.json`,
  );
  writeFile(planPath, planContent ?? `# Plan ${taskId}\n`);
  writeFile(resultPath, resultContent ?? `# Result ${taskId}\n\nstatus: in_progress\n`);
  writeFile(
    claimEventPath,
    JSON.stringify({
      v: 1,
      ts: "2026-06-13T00:00:00Z",
      type: "claim",
      task_id: taskId,
      by: "edit-agent",
    }) + "\n",
  );
  return { planPath, resultPath, claimEventPath };
}

async function prepare(
  fixture: Fixture,
  taskId: string,
  worktreeTaskId: string = taskId,
  planContent?: string,
  resultContent?: string,
  failureLogPath?: string,
): Promise<ExecWorktree> {
  const { planPath, resultPath, claimEventPath } = scaffoldTask(
    fixture,
    taskId,
    planContent,
    resultContent,
  );
  return await checkpointAndEnsureWorktree({
    context: fixture.context,
    worktreeTaskId,
    base: fixture.worktreeBase,
    checkpointPaths: [
      planPath,
      resultPath,
      claimEventPath,
      ...gradeCheckpointPaths(fixture.context),
    ],
    commitMessage: `exec(${taskId}): prepare execution`,
    failureLogPath,
  });
}

// The checkpoint commit lives on the exec branch; the root keeps its own uncommitted copies of the
// scaffolded files until the merge releases them, exactly as the runner does.
async function mergeIntoRoot(
  fixture: Fixture,
  worktree: ExecWorktree,
  taskId: string,
  options: { message?: string; failureLogPath?: string } = {},
): Promise<void> {
  await mergeWorktreeIntoCurrent({
    context: fixture.context,
    worktree,
    taskId,
    message: options.message,
    failureLogPath: options.failureLogPath,
    releaseRootPaths: [
      taskRecordPaths(fixture.executionPath, taskId).plan,
      taskRecordPaths(fixture.executionPath, taskId).result,
      join(fixture.executionPath, "exec", "events", `20260613T000000Z_agent_${taskId}_claim.json`),
      ...gradeCheckpointPaths(fixture.context),
    ],
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  while (fixtures.length > 0) {
    const fixture = fixtures.pop()!;
    const registered = git(fixture.repo, "worktree", "list", "--porcelain");
    for (const line of registered.split("\n")) {
      if (!line.startsWith("worktree ")) continue;
      const path = line.slice("worktree ".length);
      if (path !== fixture.repo) {
        try {
          git(fixture.repo, "worktree", "remove", "--force", path);
        } catch {
          // best effort cleanup
        }
      }
    }
    rmSync(fixture.repo, { recursive: true, force: true });
    rmSync(fixture.worktreeBase, { recursive: true, force: true });
  }
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("exec worktree ops", () => {
  it("allows unrelated staged root changes and preserves them while checkpointing", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    writeFile(join(fixture.repo, "README.md"), "staged by user\n");
    git(fixture.repo, "add", "README.md");

    const worktree = await prepare(fixture, taskId);

    expect(git(fixture.repo, "diff", "--cached", "--name-only")).toBe("README.md");
    expect(git(worktree.path, "log", "-1", "--pretty=%s")).toBe(
      `exec(${taskId}): prepare execution`,
    );
  });

  it("rejects a staged root change that overlaps a checkpoint path", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const paths = scaffoldTask(fixture, taskId);
    git(fixture.repo, "add", taskRecordPaths("execution", taskId).plan);

    await expect(
      checkpointAndEnsureWorktree({
        context: fixture.context,
        worktreeTaskId: taskId,
        base: fixture.worktreeBase,
        checkpointPaths: [paths.planPath, paths.resultPath, paths.claimEventPath],
        commitMessage: `exec(${taskId}): prepare execution`,
      }),
    ).rejects.toThrow(/Root index has staged checkpoint changes/);
    expect(findExecWorktree(fixture.repo, taskId)).toBeNull();
  });

  it.each(["pre-commit", "commit-msg"])(
    "unstages checkpoint paths after %s failure without changing the root index",
    async (hook) => {
      const fixture = setupRepository();
      const taskId = "T-T-doc-010";
      writeFile(join(fixture.repo, "README.md"), "staged by user\n");
      git(fixture.repo, "add", "README.md");
      const rootIndexBefore = git(fixture.repo, "diff", "--cached", "--binary");
      const headBefore = git(fixture.repo, "rev-parse", "HEAD");
      const hookPath = join(fixture.repo, ".git", "hooks", hook);
      writeFile(
        hookPath,
        [
          "#!/bin/sh",
          "printf 'api_key=raw-checkpoint-secret\\n' >&2",
          "printf 'FAIL  tests/src/doc-index.test.ts > project register references\\n' >&2",
          "printf 'Test Files  1 failed | 120 passed (121)\\n' >&2",
          "exit 1",
          "",
        ].join("\n"),
      );
      chmodSync(hookPath, 0o755);
      const failureLogPath = taskRecordPaths(join(fixture.repo, "execution"), taskId).log(
        "checkpoint.log",
      );

      await expect(
        prepare(fixture, taskId, taskId, undefined, undefined, failureLogPath),
      ).rejects.toThrow(/Checkpoint commit failed.*FAIL  tests\/src\/doc-index\.test\.ts/s);

      expect(git(fixture.repo, "diff", "--cached", "--name-only")).toBe("README.md");
      expect(git(fixture.repo, "diff", "--cached", "--binary")).toBe(rootIndexBefore);
      expect(git(fixture.repo, "rev-parse", "HEAD")).toBe(headBefore);
      const worktree = findExecWorktree(fixture.repo, taskId);
      expect(worktree).not.toBeNull();
      expect(git(worktree!.path, "diff", "--cached", "--name-only")).toBe("");
      expect(git(worktree!.path, "rev-parse", "HEAD")).toBe(headBefore);
      for (const path of worktreeStatusPaths(worktree!.path)) {
        expect(readFileSync(join(worktree!.path, path), "utf8")).toBe(
          readFileSync(join(fixture.repo, path), "utf8"),
        );
      }
      expect(worktreeStatusPaths(worktree!.path)).toEqual(
        expect.arrayContaining([
          `execution/exec/events/20260613T000000Z_agent_${taskId}_claim.json`,
          taskRecordPaths("execution", taskId).plan,
          taskRecordPaths("execution", taskId).result,
        ]),
      );
      const failureLog = readFileSync(failureLogPath, "utf8");
      expect(failureLog).toContain("api_key=[REDACTED]");
      expect(failureLog).toContain("Test Files  1 failed | 120 passed (121)");
      expect(failureLog).not.toContain("raw-checkpoint-secret");
    },
  );

  it("unstages a checkpoint when its staged-change inspection fails", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const actualGitResult = worktreeGit.gitResult;
    const inspection = vi.spyOn(worktreeGit, "gitResult").mockImplementation((repoRoot, args) => {
      const result = actualGitResult(repoRoot, args);
      if (args[0] === "diff" && args.includes("--quiet")) {
        return { ...result, status: 128, stderr: "fatal: inspection failed" };
      }
      return result;
    });

    await expect(prepare(fixture, taskId)).rejects.toThrow(
      /Failed to inspect execution checkpoint changes/,
    );
    inspection.mockRestore();

    const worktree = findExecWorktree(fixture.repo, taskId)!;
    expect(git(worktree.path, "diff", "--cached", "--name-only")).toBe("");
    expect(git(fixture.repo, "diff", "--cached", "--name-only")).toBe("");
    expect(worktreeStatusPaths(worktree.path)).toHaveLength(3);
  });

  it("keeps checkpoint edits and deletions in the worktree after a rejected commit", async () => {
    const fixture = setupRepository();
    const changed = "execution/grade/results/doc.yaml";
    const deleted = "execution/grade/criteria/doc.yaml";
    for (const path of [changed, deleted]) writeFile(join(fixture.repo, path), "before\n");
    git(fixture.repo, "add", changed, deleted);
    git(fixture.repo, "commit", "-m", "add checkpoint sidecars");
    writeFile(join(fixture.repo, changed), "after\n");
    rmSync(join(fixture.repo, deleted));
    const hookPath = join(fixture.repo, ".git/hooks/pre-commit");
    writeFile(hookPath, "#!/bin/sh\nexit 1\n");
    chmodSync(hookPath, 0o755);
    const paths = scaffoldTask(fixture, "T-T-doc-010");

    await expect(
      checkpointAndEnsureWorktree({
        context: fixture.context,
        worktreeTaskId: "T-T-doc-010",
        base: fixture.worktreeBase,
        checkpointPaths: [
          paths.planPath,
          paths.resultPath,
          paths.claimEventPath,
          join(fixture.repo, changed),
          join(fixture.repo, deleted),
        ],
        commitMessage: "test: rejected checkpoint",
      }),
    ).rejects.toThrow(/Checkpoint commit failed/);

    const worktree = findExecWorktree(fixture.repo, "T-T-doc-010")!;
    for (const repo of [fixture.repo, worktree.path]) {
      expect(git(repo, "diff", "--cached", "--name-only")).toBe("");
      expect(readFileSync(join(repo, changed), "utf8")).toBe("after\n");
      expect(existsSync(join(repo, deleted))).toBe(false);
    }
  });

  it("aligns the worktree index and the root copy with a checkpoint a hook reformatted (PJR-E338)", async () => {
    const fixture = setupRepository();
    const path = "execution/grade/results/doc.yaml";
    writeFile(join(fixture.repo, path), 'anchor: "a: \\"b\\""\n');
    // commit hook の prettier（stage_fixed）と同じく、作業ツリーを整えて stage し直す。
    const hookPath = join(fixture.repo, ".git/hooks/pre-commit");
    writeFile(
      hookPath,
      `#!/bin/sh\nprintf '%s\\n' "anchor: 'a: \\"b\\"'" > ${path}\ngit add ${path}\n`,
    );
    chmodSync(hookPath, 0o755);

    const worktree = await prepare(fixture, "T-T-doc-010");

    const committed = git(worktree.path, "show", `HEAD:${path}`);
    expect(committed).toBe("anchor: 'a: \"b\"'");
    expect(git(worktree.path, "status", "--porcelain", "--", path)).toBe("");
    expect(readFileSync(join(fixture.repo, path), "utf8")).toBe(`${committed}\n`);
  });

  it("carries grade result and criteria through checkpoint, update and merge", async () => {
    const fixture = setupRepository();
    const paths = ["execution/grade/results/doc.yaml", "execution/grade/criteria/doc.yaml"];
    for (const path of paths) writeFile(join(fixture.repo, path), "grade: before\n");
    writeFile(join(fixture.repo, "execution/grade/generated/ignored.json"), "{}\n");
    const worktree = await prepare(fixture, "GRADE");
    for (const path of paths) {
      expect(git(worktree.path, "show", `HEAD:${path}`)).toBe("grade: before");
      writeFile(join(worktree.path, path), "grade: after\n");
    }
    expect(existsSync(join(worktree.path, "execution/grade/generated/ignored.json"))).toBe(false);
    commitWorktreeChanges({ context: fixture.context, worktree, taskId: "GRADE" });
    await mergeIntoRoot(fixture, worktree, "GRADE");
    for (const path of paths)
      expect(readFileSync(join(fixture.repo, path), "utf8")).toBe("grade: after\n");
  });

  it("leaves other samples' grade results out of the task checkpoint (PJR-A54F)", () => {
    const fixture = setupRepository();
    const own = "execution/grade/results/own.yaml";
    const other = "execution/grade/results/other.yaml";
    const criteria = "execution/grade/criteria/doc.yaml";
    for (const path of [own, other, criteria]) writeFile(join(fixture.repo, path), "grade: x\n");

    const actual = gradeCheckpointPaths(fixture.context, [own]).map((path) =>
      path.slice(fixture.repo.length + 1),
    );

    expect(actual.sort()).toEqual([criteria, own].sort());
  });

  it("carries the deleted result of an own subject that moved between repositories (PJR-93C8)", () => {
    const fixture = setupRepository();
    const own = "execution/grade/results/cli/own.yaml";
    const previous = "execution/grade/results/own.yaml";
    const sameName = "execution/grade/results/web/own.yaml";
    const other = "execution/grade/results/other.yaml";
    for (const path of [previous, other]) writeFile(join(fixture.repo, path), "grade: x\n");
    git(fixture.repo, "add", "execution/grade/results");
    git(fixture.repo, "commit", "-m", "grades");
    for (const path of [previous, other]) rmSync(join(fixture.repo, path));
    for (const path of [own, sameName]) writeFile(join(fixture.repo, path), "grade: x\n");

    const actual = gradeCheckpointPaths(fixture.context, [own]).map((path) =>
      path.slice(fixture.repo.length + 1),
    );

    expect(actual.sort()).toEqual([own, previous].sort());
  });

  it("carries no grade results for a register item without graded targets (PJR-NRWJ)", () => {
    const fixture = setupRepository();
    const other = "execution/grade/results/other.yaml";
    const criteria = "execution/grade/criteria/doc.yaml";
    for (const path of [other, criteria]) writeFile(join(fixture.repo, path), "grade: x\n");
    const own = registerGradeResultPaths({
      repoRoot: fixture.repo,
      projectId: "prj-0001",
      catalogPath: undefined,
      item: { targets: ["prj-0001:not-in-catalog"] },
    });

    const actual = gradeCheckpointPaths(fixture.context, own).map((path) =>
      path.slice(fixture.repo.length + 1),
    );

    expect(own).toEqual([]);
    expect(actual).toEqual([criteria]);
  });

  it("preserves a newer root grade instead of discarding it during merge", async () => {
    const fixture = setupRepository();
    const path = "execution/grade/results/doc.yaml";
    writeFile(join(fixture.repo, path), "grade: checkpoint\n");
    const worktree = await prepare(fixture, "GRADE-NEWER");
    writeFile(join(fixture.repo, path), "grade: newer\n");
    await expect(mergeIntoRoot(fixture, worktree, "GRADE-NEWER")).rejects.toThrow(
      /Grade sidecar changed after checkpoint/,
    );
    expect(readFileSync(join(fixture.repo, path), "utf8")).toBe("grade: newer\n");
  });

  it("refreshes a newer root grade into a resumed worktree and merges it (PJR-ZSRD)", async () => {
    const fixture = setupRepository();
    const path = "execution/grade/results/doc.yaml";
    writeFile(join(fixture.repo, path), "grade: checkpoint\n");
    const worktree = await prepare(fixture, "GRADE-REFRESH");
    writeFile(join(fixture.repo, path), "grade: newer\n");

    const refreshed = await refreshWorktreeCheckpoint({
      repoRoot: fixture.repo,
      worktreePath: worktree.path,
      paths: [join(fixture.repo, path), join(fixture.repo, "execution/grade/results/none.yaml")],
      commitMessage: "exec(GRADE-REFRESH): refresh grade",
    });

    expect(refreshed).toEqual([path]);
    expect(git(worktree.path, "show", `HEAD:${path}`)).toBe("grade: newer");
    expect(worktreeStatusPaths(worktree.path)).toEqual([]);
    await mergeIntoRoot(fixture, worktree, "GRADE-REFRESH");
    expect(readFileSync(join(fixture.repo, path), "utf8")).toBe("grade: newer\n");
  });

  it("does not commit when the resumed worktree already has the root grade", async () => {
    const fixture = setupRepository();
    const path = "execution/grade/results/doc.yaml";
    writeFile(join(fixture.repo, path), "grade: same\n");
    const worktree = await prepare(fixture, "GRADE-SAME");
    const head = git(worktree.path, "rev-parse", "HEAD");

    const refreshed = await refreshWorktreeCheckpoint({
      repoRoot: fixture.repo,
      worktreePath: worktree.path,
      paths: [join(fixture.repo, path)],
      commitMessage: "exec(GRADE-SAME): refresh grade",
    });

    expect(refreshed).toEqual([]);
    expect(git(worktree.path, "rev-parse", "HEAD")).toBe(head);
  });

  it("merges a parallel review while another review grade fails without changing shared retry state", async () => {
    const fixture = setupRepository();
    const previousCwd = process.cwd();
    writeGradeRunFixture(fixture.repo);
    writeFile(join(fixture.repo, ".gitignore"), "execution/grade/generated/\n");
    const other = GRADE_RUN_DOCUMENT.replace("example", "other");
    writeFile(
      join(fixture.repo, other),
      readFileSync(join(fixture.repo, GRADE_RUN_DOCUMENT), "utf8").replace(
        "test:example",
        "test:other",
      ),
    );
    git(fixture.repo, "add", ".");
    git(fixture.repo, "commit", "-m", "test: grade inputs");
    process.chdir(fixture.repo);
    try {
      const subject = { target: "kata" as const, project: "test", path: other };
      // This dirty state used to be captured by the successful review's checkpoint,
      // then overwritten by the next review's grade failure before the first merged.
      const shared = recordGradePipelineStage({
        ...subject,
        runId: "earlier-job",
        stage: 1,
        stageTotal: 1,
        maxFailures: 3,
        status: "failed",
      });
      const invoke: ReviewGradeInvoke = async (_command, args) => {
        const value = (flag: string): string => args[args.indexOf(flag) + 1]!;
        try {
          await runGrade(
            {
              target: "kata",
              project: value("--project"),
              paths: [value("--path")],
              runId: value("--run-id"),
              isolatePipelineState: args.includes("--isolate-pipeline-state"),
            },
            {
              resolveActor: () => "actual-grader",
              executePlan: async () => ({
                actor: "actual-grader",
                command: "test",
                execution: {
                  result: value("--path") === other ? "failure" : "success",
                  exitCode: value("--path") === other ? 1 : 0,
                  stdout: GRADE_RUN_MARKERS,
                  stderr: "",
                },
              }),
            },
          );
          return { exitCode: 0, stderr: "" };
        } catch (error) {
          return { exitCode: 1, stderr: String(error) };
        }
      };
      const reviewGrade = (taskId: string, subjectPath: string) =>
        ensureReviewGrade({
          taskId,
          subjectPath,
          target: "kata",
          projectId: "test",
          repoRoot: fixture.repo,
          dryRun: false,
          invoke,
        });
      expect(await reviewGrade("REVIEW-PASS", GRADE_RUN_DOCUMENT)).toMatchObject({
        action: "executed",
      });
      const successful = await prepare(
        fixture,
        "REVIEW-PASS",
        "REVIEW-PASS",
        planWithIdentity("REVIEW-PASS", { mode: "review" }),
        humanResultWithIdentity("REVIEW-PASS", { mode: "review" }),
      );
      // The first review remains active while a second review is prepared and fails grade.
      const failingReview = (async () => {
        const outcome = await reviewGrade("REVIEW-FAIL", other);
        expect(outcome).toMatchObject({
          action: "failed",
          detail: expect.stringContaining("agent actual-grader: failure"),
        });
        const worktree = await prepare(
          fixture,
          "REVIEW-FAIL",
          "REVIEW-FAIL",
          planWithIdentity("REVIEW-FAIL", { mode: "review" }),
          humanResultWithIdentity("REVIEW-FAIL", { mode: "review" }),
        );
        return { outcome, worktree };
      })();
      const successfulReview = (async () => {
        await failingReview;
        await mergeIntoRoot(fixture, successful, "REVIEW-PASS");
      })();
      const [{ outcome, worktree: retained }] = await Promise.all([
        failingReview,
        successfulReview,
      ]);
      expect(readGradePipelineState(subject)).toEqual(shared);
      expect(outcome.action).toBe("failed");
      if (outcome.action !== "failed") throw new Error("Expected a failed grade");
      expect(
        readGradePipelineState({
          ...subject,
          directory: `execution/grade/generated/runs/${outcome.runId}/pipeline`,
        }),
      ).toMatchObject({ stage_failed: 1, consecutive_failures: 1 });
      expect(existsSync(retained.path)).toBe(true);
      expect(
        isExecBranchMergedIntoCurrent({ context: fixture.context, worktree: successful }),
      ).toBe(true);
      expect(git(fixture.repo, "diff", "--name-only", "--", "execution/grade/pipeline")).toBe("");
      expect(git(fixture.repo, "ls-files", "execution/grade/generated")).toBe("");
    } finally {
      process.chdir(previousCwd);
    }
  });

  it("keeps an unrelated root grade created after branching while merging the task", async () => {
    const fixture = setupRepository();
    const worktree = await prepare(fixture, "GRADE-UNRELATED");
    const path = "execution/grade/results/other-doc.yaml";
    writeFile(join(fixture.repo, path), "grade: independent\n");
    await mergeIntoRoot(fixture, worktree, "GRADE-UNRELATED");
    expect(readFileSync(join(fixture.repo, path), "utf8")).toBe("grade: independent\n");
  });

  it("checkpoints, commits, and merges a task so its deliverable lands on root", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";

    const worktree = await prepare(fixture, taskId);
    expect(git(fixture.repo, "log", "-1", "--pretty=%s")).toBe("initial");
    expect(git(worktree.path, "log", "-1", "--pretty=%s")).toBe(
      `exec(${taskId}): prepare execution`,
    );

    // Agent edits a deliverable and updates its result inside the worktree.
    writeFile(join(worktree.path, "docs", "a.md"), "v1 from task 010\n");
    writeFile(
      taskRecordPaths(join(worktree.path, "execution"), taskId).result,
      `# Result ${taskId}\n\nstatus: complete\n`,
    );

    const committed = commitWorktreeChanges({ context: fixture.context, worktree, taskId });
    expect(committed.committed).toBe(true);
    expect(committed.targets).toContain("docs/a.md");
    expect(committed.targets).toContain(taskRecordPaths("execution", taskId).result);

    await mergeIntoRoot(fixture, worktree, taskId);
    expect(readFileSync(join(fixture.repo, "docs", "a.md"), "utf8")).toBe("v1 from task 010\n");
    expect(
      readFileSync(taskRecordPaths(join(fixture.repo, "execution"), taskId).result, "utf8"),
    ).toContain("status: complete");
  });

  it("keeps the scheduler lock while a merge hook runs without blocking another waiter", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const worktree = await prepare(fixture, taskId);
    const hook = join(fixture.repo, ".git", "hooks", "pre-merge-commit");
    writeFile(hook, "#!/bin/sh\nsleep 1\n");
    chmodSync(hook, 0o755);
    let merged = false;
    const merge = mergeIntoRoot(fixture, worktree, taskId).then(() => {
      merged = true;
    });
    // The timer must fire before the slow hook returns. A synchronous merge would starve it.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(merged).toBe(false);
    expect(existsSync(schedulerLockPath(fixture.schedulePath))).toBe(true);
    const waiter = acquireSchedulerLockAsync(fixture.schedulePath, {
      actor: "next",
      lockTimeoutMs: 5000,
      lockStaleMs: 300000,
    });
    await merge;
    const lock = await waiter;
    expect(merged).toBe(true);
    releaseSchedulerLock(lock);
    expect(
      gitResult(fixture.repo, ["rev-parse", "--verify", "--quiet", "MERGE_HEAD"]).status,
    ).not.toBe(0);
  });

  it("previews a merge without treating releasable checkpoint copies as overlap", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const worktree = await prepare(fixture, taskId);
    const releaseRootPaths = [
      taskRecordPaths(fixture.executionPath, taskId).plan,
      taskRecordPaths(fixture.executionPath, taskId).result,
      join(fixture.executionPath, "exec", "events", `20260613T000000Z_agent_${taskId}_claim.json`),
    ];

    await expect(
      mergeWorktreeIntoCurrent({
        context: fixture.context,
        worktree,
        taskId,
        releaseRootPaths,
        dryRun: true,
      }),
    ).resolves.toBeUndefined();
    expect(git(fixture.repo, "log", "-1", "--pretty=%s")).toBe("initial");
    for (const path of releaseRootPaths) expect(existsSync(path)).toBe(true);
  });

  it.each([
    { origin: "register", dryRun: false },
    { origin: "schedule", dryRun: false },
    { origin: "register", dryRun: true },
  ] as const)(
    "preserves staged work and unfinished grade during $origin integration (dry-run: $dryRun)",
    async ({ origin, dryRun }) => {
      const fixture = setupRepository();
      writeFileSync(join(fixture.repo, "binary.dat"), Buffer.from([0, 1, 2]));
      writeFile(join(fixture.repo, "deleted.txt"), "delete only in index\n");
      git(fixture.repo, "add", "binary.dat", "deleted.txt");
      git(fixture.repo, "commit", "-m", "unrelated tracked fixtures");
      const taskId = "T-T-doc-010";
      const worktree = await prepare(
        fixture,
        taskId,
        taskId,
        planWithIdentity(taskId, { mode: "review", origin }),
      );
      const gradePaths = [
        "execution/grade/results/unfinished.yaml",
        "execution/grade/criteria/unfinished.yaml",
      ];
      for (const path of gradePaths) writeFile(join(fixture.repo, path), "unfinished: true\n");
      const event = "execution/exec/events/other-task-block.json";
      writeFile(join(fixture.repo, event), '{"type":"block"}\n');
      git(fixture.repo, "add", event);
      // Also preserve partially staged content, which must not enter the task's merge commit.
      writeFile(join(fixture.repo, "README.md"), "staged\n");
      git(fixture.repo, "add", "README.md");
      writeFile(join(fixture.repo, "README.md"), "unstaged\n");
      writeFileSync(join(fixture.repo, "binary.dat"), Buffer.from([0, 3, 4]));
      git(fixture.repo, "add", "binary.dat");
      writeFileSync(join(fixture.repo, "binary.dat"), Buffer.from([0, 5, 6]));
      git(fixture.repo, "rm", "--cached", "deleted.txt");
      const index = git(fixture.repo, "diff", "--cached", "--binary");
      const status = git(fixture.repo, "status", "--porcelain");
      const head = git(fixture.repo, "rev-parse", "HEAD");
      const releaseRootPaths = [
        taskRecordPaths(fixture.executionPath, taskId).plan,
        taskRecordPaths(fixture.executionPath, taskId).result,
        join(fixture.executionPath, "exec/events", `20260613T000000Z_agent_${taskId}_claim.json`),
      ];
      const blockers = projectMergeBlockers({
        context: fixture.context,
        worktree,
        taskId,
        releasePaths: releaseRootPaths,
      });
      expect(blockers).toEqual([]);
      await expect(
        mergeWorktreeIntoCurrent({
          context: fixture.context,
          worktree,
          taskId,
          releaseRootPaths,
          dryRun,
        }),
      ).resolves.toBeUndefined();
      if (dryRun) {
        expect(git(fixture.repo, "rev-parse", "HEAD")).toBe(head);
        expect(git(fixture.repo, "status", "--porcelain")).toBe(status);
      }
      expect(git(fixture.repo, "diff", "--cached", "--binary")).toBe(index);
      expect(gitResult(fixture.repo, ["rev-parse", "--verify", "MERGE_HEAD"]).status).not.toBe(0);

      for (const path of gradePaths) {
        expect(gitResult(fixture.repo, ["show", `HEAD:${path}`]).status).not.toBe(0);
        expect(readFileSync(join(fixture.repo, path), "utf8")).toBe("unfinished: true\n");
      }
      expect(readFileSync(join(fixture.repo, event), "utf8")).toBe('{"type":"block"}\n');
      expect(readFileSync(join(fixture.repo, "README.md"), "utf8")).toBe("unstaged\n");
      expect(readFileSync(join(fixture.repo, "binary.dat"))).toEqual(Buffer.from([0, 5, 6]));
      expect(readFileSync(join(fixture.repo, "deleted.txt"), "utf8")).toBe(
        "delete only in index\n",
      );
    },
  );

  // PJR-SQKV
  it.each([{ midMerge: false }, { midMerge: true }])(
    "stops before merging while a crashed integration left staged work (mid-merge: $midMerge)",
    async ({ midMerge }) => {
      const fixture = setupRepository();
      const taskId = "T-T-doc-010";
      const worktree = await prepare(fixture, taskId);
      const other = join(fixture.worktreeBase, "other");
      git(fixture.repo, "worktree", "add", "-b", "other", other);
      writeFile(join(other, "other.txt"), "other\n");
      git(other, "add", "other.txt");
      git(other, "commit", "-m", "other work");
      writeFile(join(fixture.repo, "README.md"), "staged by user\n");
      git(fixture.repo, "add", "README.md");
      const index = git(fixture.repo, "diff", "--cached", "--binary");
      const head = git(fixture.repo, "rev-parse", "HEAD");

      crashDuringIntegration(fixture.repo, midMerge ? "other" : undefined);
      const left = git(fixture.repo, "diff", "--cached", "--binary");
      expect(left).not.toContain("staged by user");

      await expect(mergeIntoRoot(fixture, worktree, taskId)).rejects.toThrow(/staged\.patch/);
      const [blocker, ...others] = projectMergeBlockers({
        context: fixture.context,
        worktree,
        taskId,
      });
      expect(others).toEqual([]);
      const patch = /\S*staged\.patch/.exec(blocker!.message)![0];
      // Nothing was merged, restored, or released.
      expect(git(fixture.repo, "rev-parse", "HEAD")).toBe(head);
      expect(git(fixture.repo, "diff", "--cached", "--binary")).toBe(left);
      expect(existsSync(taskRecordPaths(fixture.executionPath, taskId).plan)).toBe(true);

      // The guided steps bring the staged work back, and the integration can continue.
      if (midMerge) git(fixture.repo, "-c", "core.editor=true", "merge", "--continue");
      git(fixture.repo, "apply", "--cached", "--check", patch);
      git(fixture.repo, "apply", "--cached", patch);
      expect(git(fixture.repo, "diff", "--cached", "--binary")).toBe(index);
      rmSync(dirname(patch), { recursive: true });
      await mergeIntoRoot(fixture, worktree, taskId);
      expect(git(fixture.repo, "diff", "--cached", "--binary")).toBe(index);
    },
  );

  it("restores files already released when releasing a later path fails", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    await prepare(fixture, taskId);
    const planPath = taskRecordPaths(fixture.executionPath, taskId).plan;
    const invalidDirectory = taskRecordPaths(fixture.executionPath, taskId).directory;
    const planBefore = readFileSync(planPath, "utf8");

    expect(() =>
      releaseRootWorkingCopies(fixture.repo, [
        taskRecordPaths("execution", taskId).plan,
        taskRecordPaths("execution", taskId).directory,
      ]),
    ).toThrow();
    expect(readFileSync(planPath, "utf8")).toBe(planBefore);
    expect(existsSync(invalidDirectory)).toBe(true);
  });

  it("discards a stale worktree/branch left by a prior lifecycle so a fresh claim checkpoints cleanly", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";

    // Prior lifecycle: the task was prepared on its exec branch but never merged.
    const stale = await prepare(fixture, taskId);
    expect(findExecWorktree(fixture.repo, taskId)).not.toBeNull();

    // Fresh claim rewrites the root scaffold as untracked files.
    scaffoldTask(fixture, taskId);

    const discarded = discardStaleExecWorktree({
      context: fixture.context,
      worktreeTaskId: taskId,
    });

    expect(discarded).toBe(stale.branch);
    expect(findExecWorktree(fixture.repo, taskId)).toBeNull();
    expect(() =>
      git(fixture.repo, "rev-parse", "--verify", `refs/heads/${stale.branch}`),
    ).toThrow();

    // Re-preparing creates a fresh worktree and commits the scaffold only on its exec branch.
    const worktree = await prepare(fixture, taskId);
    expect(worktree.created).toBe(true);
    expect(git(fixture.repo, "log", "-1", "--pretty=%s")).toBe("initial");
    expect(git(worktree.path, "log", "-1", "--pretty=%s")).toBe(
      `exec(${taskId}): prepare execution`,
    );
  });

  it("returns null when no stale worktree or branch exists for the task", () => {
    const fixture = setupRepository();

    expect(
      discardStaleExecWorktree({ context: fixture.context, worktreeTaskId: "T-T-doc-999" }),
    ).toBeNull();
  });

  it("makes a merged task deliverable visible to the next task worktree", async () => {
    const fixture = setupRepository();

    // Task 010: edit a shared deliverable, then commit + merge + remove.
    const wt1 = await prepare(fixture, "T-T-doc-010");
    writeFile(join(wt1.path, "docs", "shared.md"), "produced by task 010\n");
    commitWorktreeChanges({ context: fixture.context, worktree: wt1, taskId: "T-T-doc-010" });
    await mergeIntoRoot(fixture, wt1, "T-T-doc-010");
    removeWorktree({
      context: fixture.context,
      worktree: wt1,
      taskId: "T-T-doc-010",
      deleteBranch: true,
    });

    // Task 020 branches from the updated root HEAD and must see task 010's deliverable.
    const wt2 = await prepare(fixture, "T-T-doc-020");
    expect(readFileSync(join(wt2.path, "docs", "shared.md"), "utf8")).toBe(
      "produced by task 010\n",
    );
  });

  it("folds the exec branch into one commit so the merge adds only two commits (PJR-SX7G)", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const worktree = await prepare(fixture, taskId);
    writeFile(join(worktree.path, "docs", "a.md"), "v1 from task 010\n");
    commitWorktreeChanges({ context: fixture.context, worktree, taskId, message: "exec(T): work" });
    writeFile(
      taskRecordPaths(join(worktree.path, "execution"), taskId).result,
      `# Result ${taskId}\n\nstatus: complete\n`,
    );
    commitWorktreeChanges({
      context: fixture.context,
      worktree,
      taskId,
      message: "exec(T): state",
    });
    const before = Number(git(fixture.repo, "rev-list", "--count", "HEAD"));
    const tipTree = git(fixture.repo, "rev-parse", `${worktree.branch}^{tree}`);

    await mergeWorktreeIntoCurrent({
      context: fixture.context,
      worktree,
      taskId,
      message: "exec(T): merge task",
      foldMessage: "exec(T): task",
      releaseRootPaths: [
        taskRecordPaths(fixture.executionPath, taskId).plan,
        taskRecordPaths(fixture.executionPath, taskId).result,
        join(
          fixture.executionPath,
          "exec",
          "events",
          `20260613T000000Z_agent_${taskId}_claim.json`,
        ),
      ],
    });

    expect(Number(git(fixture.repo, "rev-list", "--count", "HEAD"))).toBe(before + 2);
    expect(git(fixture.repo, "rev-parse", "HEAD^2")).toBe(
      git(fixture.repo, "rev-parse", worktree.branch),
    );
    expect(git(fixture.repo, "rev-parse", "HEAD^2^{tree}")).toBe(tipTree);
    expect(git(fixture.repo, "rev-parse", "HEAD^2^")).toBe(
      git(fixture.repo, "rev-parse", "HEAD^1"),
    );
    expect(git(fixture.repo, "log", "-1", "--format=%B", "HEAD^2").split("\n")).toEqual([
      "exec(T): task",
      "",
      `${FOLDED_COMMITS_TRAILER}: exec(${taskId}): prepare execution`,
      `${FOLDED_COMMITS_TRAILER}: exec(T): work`,
      `${FOLDED_COMMITS_TRAILER}: exec(T): state`,
    ]);
    expect(git(worktree.path, "status", "--porcelain")).toBe("");
    expect(isExecBranchMergedIntoCurrent({ context: fixture.context, worktree })).toBe(true);
    expect(readFileSync(join(fixture.repo, "docs", "a.md"), "utf8")).toBe("v1 from task 010\n");
  });

  it("puts the exec branch back to its unfolded tip when the folded merge conflicts", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const worktree = await prepare(fixture, taskId);
    writeFile(join(fixture.repo, "docs", "conflict.md"), "root version\n");
    git(fixture.repo, "add", "docs/conflict.md");
    git(fixture.repo, "commit", "-m", "root edits conflict.md");
    writeFile(join(worktree.path, "docs", "conflict.md"), "branch version\n");
    commitWorktreeChanges({ context: fixture.context, worktree, taskId });
    const tip = git(fixture.repo, "rev-parse", worktree.branch);
    writeFile(join(fixture.repo, "README.md"), "staged during failed merge\n");
    git(fixture.repo, "add", "README.md");
    writeFile(join(fixture.repo, "README.md"), "working during failed merge\n");
    const stagedBefore = git(fixture.repo, "diff", "--cached", "--binary");

    await expect(
      mergeWorktreeIntoCurrent({
        context: fixture.context,
        worktree,
        taskId,
        message: "exec(T): merge task",
        foldMessage: "exec(T): task",
        releaseRootPaths: [
          taskRecordPaths(fixture.executionPath, taskId).plan,
          taskRecordPaths(fixture.executionPath, taskId).result,
          join(
            fixture.executionPath,
            "exec",
            "events",
            `20260613T000000Z_agent_${taskId}_claim.json`,
          ),
        ],
      }),
    ).rejects.toThrow(/git merge failed/);

    expect(git(fixture.repo, "rev-parse", worktree.branch)).toBe(tip);
    expect(git(fixture.repo, "diff", "--cached", "--binary")).toBe(stagedBefore);
    expect(readFileSync(join(fixture.repo, "README.md"), "utf8")).toBe(
      "working during failed merge\n",
    );
    expect(git(worktree.path, "status", "--porcelain")).toBe("");
  });

  it("aborts a conflicting merge so the tree is not left mid-merge", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const worktree = await prepare(fixture, taskId);

    // Root and the exec branch both add the same deliverable with different content: an add/add
    // conflict that git cannot auto-resolve.
    writeFile(join(fixture.repo, "docs", "conflict.md"), "root version\n");
    git(fixture.repo, "add", "docs/conflict.md");
    git(fixture.repo, "commit", "-m", "root edits conflict.md");

    writeFile(join(worktree.path, "docs", "conflict.md"), "branch version\n");
    commitWorktreeChanges({ context: fixture.context, worktree, taskId });

    await expect(mergeIntoRoot(fixture, worktree, taskId)).rejects.toThrow();

    // The failed merge must be rolled back: no merge in progress, the deliverable untouched, and
    // the root's own uncommitted copies of the checkpoint files put back (nothing else dirty).
    expect(() => git(fixture.repo, "rev-parse", "--verify", "MERGE_HEAD")).toThrow();
    expect(git(fixture.repo, "status", "--porcelain", "-uall").split("\n").sort()).toEqual([
      `?? execution/exec/events/20260613T000000Z_agent_${taskId}_claim.json`,
      `?? ${taskRecordPaths("execution", taskId).plan}`,
      `?? ${taskRecordPaths("execution", taskId).result}`,
    ]);
    expect(readFileSync(join(fixture.repo, "docs", "conflict.md"), "utf8")).toBe("root version\n");
  });

  it("aborts a merge commit rejected by a hook and records the full integration output", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const worktree = await prepare(fixture, taskId);
    writeFile(join(worktree.path, "docs", "a.md"), "deliverable\n");
    commitWorktreeChanges({ context: fixture.context, worktree, taskId });

    const hookPath = join(fixture.repo, ".git", "hooks", "pre-commit");
    writeFileSync(
      hookPath,
      [
        "#!/bin/sh",
        // 自動 merge の pre-merge-commit 時点では MERGE_HEAD が未作成のため、merge 直前に置く
        // マーカーファイルで統合 commit だけを落とす（task commit は通す）。
        `if [ -f '${join(fixture.repo, ".git", "reject-merge")}' ]; then`,
        "  printf '\\033[31m╭── hook output ──╮\\033[0m\\n' >&2",
        "  printf '┃ typecheck ❯\\n' >&2",
        "  printf '┃ src/a.ts(1,1): error TS2322: intentional merge failure\\n' >&2",
        "  printf '┃ api_key=raw-hook-secret\\n' >&2",
        "  printf '┃ FAIL  tests/src/doc-index.test.ts > project register references\\n' >&2",
        "  printf '┃ Test Files  1 failed | 120 passed (121)\\n' >&2",
        "  printf '╰─────────────────╯\\n' >&2",
        "  exit 1",
        "fi",
        "exit 0",
        "",
      ].join("\n"),
      "utf8",
    );
    chmodSync(hookPath, 0o755);
    const preMergeHookPath = join(fixture.repo, ".git", "hooks", "pre-merge-commit");
    writeFileSync(
      preMergeHookPath,
      '#!/bin/sh\nexec "$(git rev-parse --git-path hooks/pre-commit)"\n',
      "utf8",
    );
    chmodSync(preMergeHookPath, 0o755);
    const failureLogPath = taskRecordPaths(join(worktree.path, "execution"), taskId).log(
      "integrate.log",
    );
    writeFileSync(join(fixture.repo, ".git", "reject-merge"), "reject\n", "utf8");

    await expect(
      mergeIntoRoot(fixture, worktree, taskId, {
        message: `exec(${taskId}): merge hook failure`,
        failureLogPath,
      }),
    ).rejects.toThrow(
      "git merge failed: typecheck: src/a.ts(1,1): error TS2322: intentional merge failure",
    );

    expect(() => git(fixture.repo, "rev-parse", "--verify", "MERGE_HEAD")).toThrow();
    expect(findExecWorktree(fixture.repo, taskId)).not.toBeNull();
    expect(git(fixture.repo, "show-ref", "--verify", `refs/heads/${worktree.branch}`)).not.toBe("");
    const failureLog = readFileSync(failureLogPath, "utf8");
    expect(failureLog.split("\n")).toContain("╭── hook output ──╮");
    expect(failureLog).not.toContain("\u001b");
    expect(failureLog).toContain("src/a.ts(1,1): error TS2322: intentional merge failure");
    expect(failureLog).toContain("api_key=[REDACTED]");
    expect(failureLog).toContain("FAIL  tests/src/doc-index.test.ts");
    expect(failureLog).not.toContain("raw-hook-secret");
    expect(failureLog).toContain("--- merge --abort ---\nexit: 0");
  });

  it("completes a resumed merge whose conflicts are only the item's own bookkeeping after two waits", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const worktree = await prepare(fixture, taskId);
    const targetBranch = git(fixture.repo, "rev-parse", "--abbrev-ref", "HEAD");
    const resultRel = taskRecordPaths("execution", taskId).result;
    const eventRel = `execution/exec/events/20260613T000000Z_agent_${taskId}_claim.json`;
    const bookkeepingPaths = [
      taskRecordPaths(fixture.executionPath, taskId).plan,
      join(fixture.repo, resultRel),
      join(fixture.repo, eventRel),
    ];
    const commitAtRoot = (label: string): void => {
      writeFile(join(fixture.repo, resultRel), `# Result ${taskId}\n\nstatus: ${label}\n`);
      writeFile(join(fixture.repo, eventRel), `{"type":"${label}"}\n`);
      git(fixture.repo, "add", "--", resultRel, eventRel);
      git(fixture.repo, "commit", "-m", `exec(register ${taskId}): ${label}`);
    };

    // First wait: the wait commit lands on root and the exec branch is synced with the root side.
    commitAtRoot("wait-1");
    gitResult(worktree.path, ["merge", "--no-commit", "--no-ff", targetBranch]);
    git(worktree.path, "checkout", "--theirs", "--", resultRel, eventRel);
    git(worktree.path, "add", "--", resultRel, eventRel);
    git(worktree.path, "commit", "--no-verify", "-m", `merge ${targetBranch} after wait`);

    // Second wait: root records another wait while the exec branch keeps its own bookkeeping.
    commitAtRoot("wait-2");

    // Resume: the exec branch finishes the task and records the review bookkeeping.
    writeFile(join(worktree.path, "docs", "a.md"), "deliverable after resume\n");
    writeFile(join(worktree.path, resultRel), `# Result ${taskId}\n\nstatus: complete\n`);
    commitWorktreeChanges({ context: fixture.context, worktree, taskId });
    writeFile(
      join(worktree.path, "tools", "build-if-stale.mjs"),
      [
        'import { writeFileSync } from "node:fs";',
        'writeFileSync(new URL("../.git/build-if-stale-called", import.meta.url), "called\\n");',
        "",
      ].join("\n"),
    );
    writeFile(
      join(worktree.path, "package.json"),
      `${JSON.stringify({ name: "specdojo", bin: { specdojo: "dist/specdojo.js" } }, null, 2)}\n`,
    );
    writeFile(join(worktree.path, eventRel), `{"type":"review"}\n`);
    git(worktree.path, "add", "--", eventRel, "package.json", "tools/build-if-stale.mjs");
    git(worktree.path, "commit", "-m", `exec(register ${taskId}): review`);

    await mergeWorktreeIntoCurrent({
      context: fixture.context,
      worktree,
      taskId,
      message: `exec(register ${taskId}): resumed integration`,
      releaseRootPaths: bookkeepingPaths,
      resolveConflictsWithBranchPaths: bookkeepingPaths,
    });

    expect(() => git(fixture.repo, "rev-parse", "--verify", "MERGE_HEAD")).toThrow();
    expect(git(fixture.repo, "log", "-1", "--pretty=%s%n%P").split("\n")).toEqual([
      `exec(register ${taskId}): resumed integration`,
      expect.stringMatching(/^\S+ \S+$/),
    ]);
    expect(readFileSync(join(fixture.repo, resultRel), "utf8")).toContain("status: complete");
    expect(readFileSync(join(fixture.repo, eventRel), "utf8")).toBe(`{"type":"review"}\n`);
    expect(readFileSync(join(fixture.repo, "docs", "a.md"), "utf8")).toBe(
      "deliverable after resume\n",
    );
    expect(readFileSync(join(fixture.repo, ".git", "build-if-stale-called"), "utf8")).toBe(
      "called\n",
    );
    expect(git(fixture.repo, "status", "--porcelain", "-uall")).toBe("");
  });

  it("keeps register events appended on the merge target while the item was waiting", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const registerRel = "docs/prj/controls/project-register";
    const ticketRel = `${registerRel}/pjr-0abc-sample.md`;
    const eventRel = `${registerRel}/events/pjr-0abc.yaml`;
    const ticket = (status: string, due: string): string =>
      [
        "---",
        "specdojo:",
        "  id: prj-0001:pjr-0abc-sample",
        "  type: project",
        "  status: draft",
        "  item_type: todo",
        `  item_status: ${status}`,
        "  priority: medium",
        "  owner: DEV",
        '  registered_at: "2026-09-28T01:00:00Z"',
        `  due_on: "${due}"`,
        "---",
        "",
        "# PJR-0ABC Sample",
        "",
      ].join("\n");
    const events: RegisterEventV1[] = [];
    const appendEvent = (
      index: number,
      action: RegisterEventV1["action"],
      fromStatus: string | null,
      toStatus: string,
      changes: RegisterEventV1["changes"],
      previous: RegisterEventV1[],
    ): RegisterEventV1[] => {
      const last = previous.at(-1);
      const next: RegisterEventV1 = {
        v: 1,
        id: `reg_${index.toString(16).padStart(32, "0")}`,
        ts: `2026-09-28T0${index}:00:00Z`,
        action,
        actor: "tester",
        from_status: fromStatus,
        to_status: toStatus,
        reason: action,
        changes,
        ...(last ? { previous_event_id: last.id } : {}),
      };
      return [...previous, next];
    };
    events.push(
      ...appendEvent(1, "add", null, "waiting", [{ field: "status", from: "", to: "waiting" }], []),
    );
    writeFile(join(fixture.repo, ticketRel), ticket("waiting", "2026-10-01"));
    writeFile(join(fixture.repo, eventRel), serializeRegisterEvents(events));
    git(fixture.repo, "add", "--", ticketRel, eventRel);
    git(fixture.repo, "commit", "-m", "register item waiting");
    const worktree = await prepare(fixture, taskId);
    const bookkeepingPaths = [join(fixture.repo, ticketRel), join(fixture.repo, eventRel)];
    // `prepare` leaves root-side replicas of the plan, result, and claim event. The production
    // integration releases them before merging, so the test passes them the same way.
    const rootReplicaPaths = [
      taskRecordPaths(fixture.executionPath, taskId).plan,
      taskRecordPaths(fixture.executionPath, taskId).result,
      join(fixture.executionPath, "exec", "events", `20260613T000000Z_agent_${taskId}_claim.json`),
    ];

    // While waiting, the user updates the due date on the merge target (`register update`).
    const rootEvents = appendEvent(
      2,
      "update",
      "waiting",
      "waiting",
      [{ field: "due", from: "2026-10-01", to: "2026-10-15" }],
      events,
    );
    writeFile(join(fixture.repo, ticketRel), ticket("waiting", "2026-10-15"));
    writeFile(join(fixture.repo, eventRel), serializeRegisterEvents(rootEvents));
    git(fixture.repo, "add", "--", ticketRel, eventRel);
    git(fixture.repo, "commit", "-m", "register update due");

    // The resumed exec branch records start and review without the merge-target update.
    const branchEvents = appendEvent(
      4,
      "review",
      "in-progress",
      "review",
      [{ field: "status", from: "in-progress", to: "review" }],
      appendEvent(
        3,
        "start",
        "waiting",
        "in-progress",
        [{ field: "status", from: "waiting", to: "in-progress" }],
        events,
      ),
    );
    writeFile(join(worktree.path, "docs", "a.md"), "deliverable after resume\n");
    commitWorktreeChanges({ context: fixture.context, worktree, taskId });
    writeFile(join(worktree.path, ticketRel), ticket("review", "2026-10-01"));
    writeFile(join(worktree.path, eventRel), serializeRegisterEvents(branchEvents));
    git(worktree.path, "add", "--", ticketRel, eventRel);
    git(worktree.path, "commit", "-m", `exec(register ${taskId}): review`);

    await mergeWorktreeIntoCurrent({
      context: fixture.context,
      worktree,
      taskId,
      message: `exec(register ${taskId}): resumed integration`,
      releaseRootPaths: rootReplicaPaths,
      resolveConflictsWithBranchPaths: bookkeepingPaths,
    });

    expect(() => git(fixture.repo, "rev-parse", "--verify", "MERGE_HEAD")).toThrow();
    const mergedEvents = readFileSync(join(fixture.repo, eventRel), "utf8");
    const mergedTicket = readFileSync(join(fixture.repo, ticketRel), "utf8");
    expect(
      readRegisterEventsFromContent(mergedEvents, eventRel).map((item) => [item.id, item.action]),
    ).toEqual([
      [`reg_${"1".padStart(32, "0")}`, "add"],
      [`reg_${"2".padStart(32, "0")}`, "update"],
      [`reg_${"3".padStart(32, "0")}`, "start"],
      [`reg_${"4".padStart(32, "0")}`, "review"],
    ]);
    expect(
      validateRegisterEventLog(
        mergedTicket,
        mergedEvents,
        "pjr-0abc-sample.md",
        "pjr-0abc.yaml",
        "UTC",
      ),
    ).toEqual([]);
    expect(readSpecdojoFields(mergedTicket)).toMatchObject({
      item_status: "review",
      due_on: "2026-10-15",
    });
    expect(readFileSync(join(fixture.repo, "docs", "a.md"), "utf8")).toBe(
      "deliverable after resume\n",
    );
    expect(git(fixture.repo, "status", "--porcelain", "-uall", "--", registerRel)).toBe("");
  });

  it("aborts a resumed merge when a conflict falls outside the item's own bookkeeping", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const worktree = await prepare(fixture, taskId);
    const resultRel = taskRecordPaths("execution", taskId).result;
    const bookkeepingPaths = [
      taskRecordPaths(fixture.executionPath, taskId).plan,
      join(fixture.repo, resultRel),
      join(fixture.executionPath, "exec", "events", `20260613T000000Z_agent_${taskId}_claim.json`),
    ];

    writeFile(join(fixture.repo, resultRel), `# Result ${taskId}\n\nstatus: waiting\n`);
    writeFile(join(fixture.repo, "docs", "conflict.md"), "root version\n");
    git(fixture.repo, "add", "--", resultRel, "docs/conflict.md");
    git(fixture.repo, "commit", "-m", "root wait with a deliverable edit");

    writeFile(join(worktree.path, resultRel), `# Result ${taskId}\n\nstatus: complete\n`);
    writeFile(join(worktree.path, "docs", "conflict.md"), "branch version\n");
    commitWorktreeChanges({ context: fixture.context, worktree, taskId });

    await expect(
      mergeWorktreeIntoCurrent({
        context: fixture.context,
        worktree,
        taskId,
        releaseRootPaths: bookkeepingPaths,
        resolveConflictsWithBranchPaths: bookkeepingPaths,
      }),
    ).rejects.toThrow(/git merge failed/);
    expect(() => git(fixture.repo, "rev-parse", "--verify", "MERGE_HEAD")).toThrow();
    expect(readFileSync(join(fixture.repo, "docs", "conflict.md"), "utf8")).toBe("root version\n");
    expect(readFileSync(join(fixture.repo, resultRel), "utf8")).toContain("status: waiting");
  });

  it("aborts a merge even when a merged file only drifted in stat", () => {
    const fixture = setupRepository();
    const targetBranch = git(fixture.repo, "rev-parse", "--abbrev-ref", "HEAD");
    writeFile(join(fixture.repo, "docs", "conflict.md"), "base\n");
    git(fixture.repo, "add", "docs/conflict.md");
    git(fixture.repo, "commit", "-m", "add conflict.md");
    git(fixture.repo, "checkout", "-b", "side");
    writeFile(join(fixture.repo, "docs", "conflict.md"), "side\n");
    writeFile(join(fixture.repo, "docs", "template.md"), "same content\n");
    git(fixture.repo, "add", "docs");
    git(fixture.repo, "commit", "-m", "side edits");
    git(fixture.repo, "checkout", targetBranch);
    writeFile(join(fixture.repo, "docs", "conflict.md"), "target\n");
    git(fixture.repo, "commit", "-am", "target edits");
    expect(gitResult(fixture.repo, ["merge", "--no-ff", "--no-edit", "side"]).status).not.toBe(0);

    // Another process touches the cleanly merged file: the content is unchanged but the cached
    // stat no longer matches.
    const past = new Date("2001-01-01T00:00:00Z");
    utimesSync(join(fixture.repo, "docs", "template.md"), past, past);

    expect(abortMerge(fixture.repo).status).toBe(0);
    expect(() => git(fixture.repo, "rev-parse", "--verify", "MERGE_HEAD")).toThrow();
    expect(existsSync(join(fixture.repo, "docs", "template.md"))).toBe(false);
    expect(readFileSync(join(fixture.repo, "docs", "conflict.md"), "utf8")).toBe("target\n");
  });

  it("blocks edited plans while allowing regenerated files to remain outside commits", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const worktree = await prepare(fixture, taskId);

    // Simulate an agent that also touches a plan and a generated file (must not be committed).
    writeFile(join(worktree.path, "docs", "a.md"), "deliverable\n");
    writeFile(taskRecordPaths(join(worktree.path, "execution"), taskId).plan, "# Plan edited\n");
    writeFile(join(worktree.path, "execution", "generated", "state.json"), "{}\n");
    writeFile(
      taskRecordPaths(join(worktree.path, "execution"), taskId).result,
      `# Result ${taskId}\n\nstatus: complete\n`,
    );

    expect(() => commitWorktreeChanges({ context: fixture.context, worktree, taskId })).toThrow(
      UncommittedChangesError,
    );
    git(worktree.path, "restore", "--", taskRecordPaths("execution", taskId).plan);
    const committed = commitWorktreeChanges({ context: fixture.context, worktree, taskId });
    expect(committed.targets).toEqual(
      expect.arrayContaining(["docs/a.md", taskRecordPaths("execution", taskId).result]),
    );
    expect(committed.targets).not.toContain(taskRecordPaths("execution", taskId).plan);
    expect(committed.targets).not.toContain("execution/generated/state.json");

    // Excluded files remain uncommitted in the worktree.
    const stillDirty = git(worktree.path, "status", "--porcelain");
    expect(stillDirty).not.toContain(taskRecordPaths("execution", taskId).plan);
    expect(stillDirty).toContain("execution/generated/");
  });

  it("namespaces the branch and worktree by project while keeping the bare task id for the checkpoint", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const worktreeTaskId = `prj-0001:${taskId}`;

    const worktree = await prepare(fixture, taskId, worktreeTaskId);

    // Branch and worktree name are project-qualified (`:` normalized to `-`).
    expect(worktree.branch).toBe("exec/prj-0001-T-T-doc-010");
    expect(worktree.name).toBe("prj-0001-T-T-doc-010");

    // The checkpoint commit and lookup keep the bare task id.
    expect(git(worktree.path, "log", "-1", "--pretty=%s")).toBe(
      `exec(${taskId}): prepare execution`,
    );
    expect(findExecWorktree(fixture.repo, worktreeTaskId)).toEqual({ ...worktree, created: false });
    expect(findExecWorktree(fixture.repo, taskId)).toBeNull();
  });

  it("removes a merged worktree and deletes its exec branch", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const worktree = await prepare(fixture, taskId);
    writeFile(join(worktree.path, "docs", "a.md"), "deliverable\n");
    commitWorktreeChanges({ context: fixture.context, worktree, taskId });
    await mergeIntoRoot(fixture, worktree, taskId);

    removeWorktree({ context: fixture.context, worktree, taskId, deleteBranch: true });

    expect(findExecWorktree(fixture.repo, taskId)).toBeNull();
    expect(() =>
      git(fixture.repo, "show-ref", "--verify", `refs/heads/${worktree.branch}`),
    ).toThrow();
  });

  it("reports that the worktree is gone when safe branch deletion fails", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const worktree = await prepare(fixture, taskId);
    writeFile(join(worktree.path, "docs", "unmerged.md"), "unmerged work\n");
    commitWorktreeChanges({ context: fixture.context, worktree, taskId });

    expect(() =>
      removeWorktree({
        context: fixture.context,
        worktree,
        taskId,
        force: true,
        deleteBranch: true,
      }),
    ).toThrow(WorktreeRemovedBranchDeletionError);
    expect(findExecWorktree(fixture.repo, taskId)).toBeNull();
    expect(() =>
      git(fixture.repo, "show-ref", "--verify", `refs/heads/${worktree.branch}`),
    ).not.toThrow();
  });

  it("prunes only merged project exec branches that no worktree uses", async () => {
    const fixture = setupRepository();
    const active = await prepare(fixture, "T-T-doc-010", "prj-0001:T-T-doc-010");
    const merged = "exec/prj-0001-PJR-MERGED";
    const unmerged = "exec/prj-0001-PJR-UNMERGED";
    const otherProject = "exec/prj-0002-PJR-MERGED";
    git(fixture.repo, "branch", merged);
    git(fixture.repo, "branch", otherProject);
    const unmergedCommit = git(
      fixture.repo,
      "commit-tree",
      "HEAD^{tree}",
      "-p",
      "HEAD",
      "-m",
      "unmerged residue",
    );
    git(fixture.repo, "branch", unmerged, unmergedCommit);

    expect(listOrphanedExecBranches({ repoRoot: fixture.repo, projectId: "prj-0001" })).toEqual([
      { branch: merged, mergedIntoCurrent: true },
      { branch: unmerged, mergedIntoCurrent: false },
    ]);

    const inspected = pruneOrphanedExecBranches({
      repoRoot: fixture.repo,
      projectId: "prj-0001",
      dryRun: true,
    });
    expect(inspected).toHaveLength(2);
    expect(() => git(fixture.repo, "show-ref", "--verify", `refs/heads/${merged}`)).not.toThrow();

    pruneOrphanedExecBranches({ repoRoot: fixture.repo, projectId: "prj-0001" });

    expect(() => git(fixture.repo, "show-ref", "--verify", `refs/heads/${merged}`)).toThrow();
    expect(() => git(fixture.repo, "show-ref", "--verify", `refs/heads/${unmerged}`)).not.toThrow();
    expect(() =>
      git(fixture.repo, "show-ref", "--verify", `refs/heads/${otherProject}`),
    ).not.toThrow();
    expect(findExecWorktree(fixture.repo, "prj-0001:T-T-doc-010")).toEqual({
      ...active,
      created: false,
    });
  });

  it('blocks committing when an agent promotes a new deliverable to "ready"', async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const worktree = await prepare(fixture, taskId);

    // Agent creates a deliverable already promoted to ready (ready is a human-only gate).
    writeFile(join(worktree.path, "docs", "d.yaml"), "id: d\ntype: spec\nstatus: ready\n");

    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    expect(() => commitWorktreeChanges({ context: fixture.context, worktree, taskId })).toThrow(
      /^ready-promotion: .*; paths=docs\/d\.yaml; promotion to "ready" is human-only/,
    );

    // Nothing was committed: the worktree HEAD is still the prepare checkpoint.
    expect(git(worktree.path, "log", "-1", "--pretty=%s")).toBe(
      `exec(${taskId}): prepare execution`,
    );
    // The mechanism, the path and the reason reach standard error and the handoff of the result.
    expect(stderr.mock.calls.map(([message]) => String(message)).join("")).toMatch(
      /^blocked: ready-promotion: .*paths=docs\/d\.yaml/m,
    );
    const result = readFileSync(
      join(worktree.path, taskRecordPaths("execution", taskId).result),
      "utf8",
    );
    expect(result).toContain("`ready-promotion`");
    expect(result).toContain("`docs/d.yaml`");
  });

  it("blocks committing with a notation reason when the result violates markdownlint", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const worktree = await prepare(fixture, taskId);

    writeFile(join(worktree.path, "docs", "a.md"), "deliverable\n");
    // The reporter wrote an unwrapped `depends_on` next to `_TODO_`; this is what
    // `prettier --write` turns it into, and markdownlint MD049 rejects it (PJR-19HX).
    writeFile(
      taskRecordPaths(join(worktree.path, "execution"), taskId).result,
      `# Result ${taskId}\n\n- depends*on を根拠とし、判断不能箇所があれば \\_TODO*/_ASSUMPTION_ を残す。\n`,
    );

    expect(() => commitWorktreeChanges({ context: fixture.context, worktree, taskId })).toThrow(
      /^Result Markdown notation violation before commit: .*MD049/,
    );

    expect(git(worktree.path, "log", "-1", "--pretty=%s")).toBe(
      `exec(${taskId}): prepare execution`,
    );
  });

  it('blocks committing when an agent flips an existing deliverable from draft to "ready"', async () => {
    const fixture = setupRepository();
    // A draft deliverable exists at root before the task runs.
    writeFile(join(fixture.repo, "docs", "d.yaml"), "id: d\ntype: spec\nstatus: draft\n");
    git(fixture.repo, "add", "docs/d.yaml");
    git(fixture.repo, "commit", "-m", "add draft deliverable");

    const taskId = "T-T-doc-010";
    const worktree = await prepare(fixture, taskId);
    writeFile(join(worktree.path, "docs", "d.yaml"), "id: d\ntype: spec\nstatus: ready\n");

    expect(() => commitWorktreeChanges({ context: fixture.context, worktree, taskId })).toThrow(
      /promotion to "ready" is human-only/,
    );
  });

  it("allows committing deliverable edits that keep the status unpromoted", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const worktree = await prepare(fixture, taskId);

    writeFile(
      join(worktree.path, "docs", "d.yaml"),
      "id: d\ntype: spec\nstatus: draft\nbody: edited\n",
    );

    const committed = commitWorktreeChanges({ context: fixture.context, worktree, taskId });
    expect(committed.committed).toBe(true);
    expect(committed.targets).toContain("docs/d.yaml");
  });

  it("blocks a review task that tampers with a deliverable", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-030";
    const worktree = await prepare(
      fixture,
      taskId,
      taskId,
      planWithIdentity(taskId, { mode: "review" }),
    );

    // A prompt-injected review agent tampers with a deliverable alongside its result.
    writeFile(join(worktree.path, "docs", "tampered.md"), "injected change\n");
    writeFile(
      taskRecordPaths(join(worktree.path, "execution"), taskId).result,
      `# Result ${taskId}\n\nstatus: complete\n`,
    );

    const before = git(worktree.path, "rev-parse", "HEAD");
    expect(() => commitWorktreeChanges({ context: fixture.context, worktree, taskId })).toThrow(
      /uncommitted=1;.*docs\/tampered.md/,
    );
    expect(git(worktree.path, "rev-parse", "HEAD")).toBe(before);
    expect(git(worktree.path, "status", "--porcelain", "-uall")).toContain("docs/tampered.md");
  });

  it("blocks edit commit, merge, and removal while retaining non-target changes and evidence", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";

    // The doc index committed at HEAD maps the target doc id to its path.
    writeFile(
      join(fixture.repo, ".specdojo", "doc-index.json"),
      JSON.stringify({ version: 1, entries: { "prj-0001:doc-a": "docs/a.md" } }) + "\n",
    );
    git(fixture.repo, "add", ".specdojo/doc-index.json");
    git(fixture.repo, "commit", "-m", "add doc index");

    const worktree = await prepare(
      fixture,
      taskId,
      taskId,
      planWithIdentity(taskId, { mode: "edit", targets: ["prj-0001:doc-a"] }),
    );

    writeFile(join(worktree.path, "docs", "a.md"), "target deliverable\n");
    writeFile(join(worktree.path, "src", "sneaky.ts"), "// injected\n");
    writeFile(
      taskRecordPaths(join(worktree.path, "execution"), taskId).result,
      `# Result ${taskId}\n\nstatus: complete\n`,
    );

    const before = git(worktree.path, "rev-parse", "HEAD");
    const rootBefore = git(fixture.repo, "rev-parse", "HEAD");
    const scopeLogPath = taskRecordPaths(join(worktree.path, "execution"), taskId).log(
      "integrate.log",
    );
    expect(() =>
      commitWorktreeChanges({ context: fixture.context, worktree, taskId, scopeLogPath }),
    ).toThrow(/uncommitted=1;.*src\/sneaky.ts/);
    expect(git(worktree.path, "rev-parse", "HEAD")).toBe(before);
    expect(readFileSync(scopeLogPath, "utf8")).toContain("src/sneaky.ts");
    expect(
      readFileSync(taskRecordPaths(join(worktree.path, "execution"), taskId).result, "utf8"),
    ).toContain("`src/sneaky.ts`");
    await expect(mergeIntoRoot(fixture, worktree, taskId)).rejects.toThrow(UncommittedChangesError);
    expect(() => removeWorktree({ context: fixture.context, worktree, taskId })).toThrow(
      UncommittedChangesError,
    );
    expect(projectMergeBlockers({ context: fixture.context, worktree, taskId })).toEqual([
      expect.objectContaining({ message: expect.stringContaining("src/sneaky.ts") }),
    ]);
    expect(git(fixture.repo, "rev-parse", "HEAD")).toBe(rootBefore);
    expect(existsSync(worktree.path)).toBe(true);
    expect(git(worktree.path, "status", "--porcelain", "-uall")).toContain("src/sneaky.ts");

    // Explicitly reviewing and removing the stray change permits a later integration.
    rmSync(join(worktree.path, "src", "sneaky.ts"));
    const committed = commitWorktreeChanges({ context: fixture.context, worktree, taskId });
    expect(committed.targets).toContain("docs/a.md");
    await mergeIntoRoot(fixture, worktree, taskId);
    expect(readFileSync(join(fixture.repo, "docs", "a.md"), "utf8")).toBe("target deliverable\n");
  });

  it("commits only the result targets for an execution: human edit task", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-140";

    writeFile(
      join(fixture.repo, ".specdojo", "doc-index.json"),
      JSON.stringify({ version: 1, entries: { "prj-0001:doc-a": "docs/a.md" } }) + "\n",
    );
    git(fixture.repo, "add", ".specdojo/doc-index.json");
    git(fixture.repo, "commit", "-m", "add doc index");

    const worktree = await prepare(
      fixture,
      taskId,
      taskId,
      planWithIdentity(taskId, { mode: "edit", targets: ["prj-0001:stale"] }),
      humanResultWithIdentity(taskId, {
        mode: "edit",
        approach: "finalize",
        targets: ["prj-0001:doc-a"],
      }),
    );

    writeFile(
      join(worktree.path, "docs", "a.md"),
      "---\nspecdojo:\n  id: prj-0001:doc-a\n  status: ready\n---\n\n# Human target\n",
    );
    writeFile(join(worktree.path, "docs", "stale.md"), "stale plan target\n");
    writeFile(join(worktree.path, "src", "unrelated.ts"), "// unrelated\n");
    writeFile(
      taskRecordPaths(join(worktree.path, "execution"), taskId).result,
      humanResultWithIdentity(taskId, {
        mode: "edit",
        approach: "finalize",
        targets: ["prj-0001:doc-a"],
      }).replace("status: in_progress", "status: complete"),
    );

    const committed = commitWorktreeChanges({ context: fixture.context, worktree, taskId });

    expect(committed.targets).toEqual(
      expect.arrayContaining(["docs/a.md", taskRecordPaths("execution", taskId).result]),
    );
    expect(committed.targets).not.toContain("docs/stale.md");
    expect(committed.targets).not.toContain("src/unrelated.ts");
  });

  it.each([
    ["bootstrap", "rulebooks"],
    ["rulebook-maintenance", "rulebooks"],
    ["recipe-maintenance", "recipes"],
    ["sample-maintenance", "samples"],
    ["template-maintenance", "templates"],
  ])(
    "allows %s type files and explains unresolved IDs without widening ancillary scope",
    async (approach, dir) => {
      const fixture = setupRepository();
      const taskId = "T-T-doc-010";
      const worktree = await prepare(
        fixture,
        taskId,
        taskId,
        planWithIdentity(taskId, {
          mode: "edit",
          approach,
          targets: ["specdojo:new-type"],
        }),
      );
      const typePath = `docs/ja/specdojo/${dir}/new-type.md`;
      writeFile(join(worktree.path, typePath), "# new type\n");
      const ancillary = [
        "docs/ja/projects/prj-0001/010-deliverables-catalog/dct-test.yaml",
        "docs/specdojo/schemas/v1/new-type.schema.yaml",
        "packages/docs-site/sidebar-config.ts",
      ];
      for (const path of ancillary) writeFile(join(worktree.path, path), "proposed change\n");
      expect(() => commitWorktreeChanges({ context: fixture.context, worktree, taskId })).toThrow(
        UncommittedChangesError,
      );
      const resultPath = taskRecordPaths(join(worktree.path, "execution"), taskId).result;
      for (const path of ancillary) expect(readFileSync(resultPath, "utf8")).toContain(path);
      for (const path of ancillary) rmSync(join(worktree.path, path));
      const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
      const scopeLogPath = taskRecordPaths(join(worktree.path, "execution"), taskId).log(
        "integrate.log",
      );
      const committed = commitWorktreeChanges({
        context: fixture.context,
        worktree,
        taskId,
        scopeLogPath,
      });
      expect(committed.targets).toContain(typePath);
      expect(readFileSync(scopeLogPath, "utf8")).toContain(
        "no individual path; approach directory permissions still apply",
      );
      expect(stdout.mock.calls.map(([message]) => String(message)).join("")).toContain(
        "unresolved target doc id (no individual path; approach directory permissions still apply): specdojo:new-type",
      );
    },
  );

  it.each(["modify", "delete"])("blocks %s of a tracked non-target file", async (operation) => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const path = "docs/specdojo/schemas/v1/existing.schema.yaml";
    writeFile(join(fixture.repo, path), "type: object\n");
    git(fixture.repo, "add", path);
    git(fixture.repo, "commit", "-m", "add existing schema");
    const worktree = await prepare(
      fixture,
      taskId,
      taskId,
      planWithIdentity(taskId, {
        mode: "edit",
        approach: "bootstrap",
        targets: ["specdojo:new-type"],
      }),
    );
    if (operation === "delete") rmSync(join(worktree.path, path));
    else writeFile(join(worktree.path, path), "type: string\n");
    const before = git(worktree.path, "rev-parse", "HEAD");
    expect(() => commitWorktreeChanges({ context: fixture.context, worktree, taskId })).toThrow(
      /uncommitted=1;.*existing.schema.yaml/,
    );
    expect(git(worktree.path, "rev-parse", "HEAD")).toBe(before);
    expect(readFileSync(join(fixture.repo, path), "utf8")).toBe("type: object\n");
  });

  it.each([
    {
      path: "docs/ja/projects/prj-0001/010-deliverables-catalog/dct-bes-index.yaml",
      before: "deliverables:\n  - local_id: bes-index\n    depends_on: []\n",
      after: "deliverables:\n  - local_id: bes-index\n    depends_on: [esil-index]\n",
    },
    {
      path: "docs/specdojo/schemas/v1/esil.schema.yaml",
      before: "type: object\nadditionalProperties: false\n",
      after: "type: object\nadditionalProperties: true\n",
    },
    {
      path: "packages/docs-site/sidebar-config.ts",
      before: "export const types = [];\n",
      after: 'export const types = ["esil-index"];\n',
    },
  ])("preserves the kata-wave-1 excluded edit to $path", async ({ path, before, after }) => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    writeFile(join(fixture.repo, path), before);
    git(fixture.repo, "add", path);
    git(fixture.repo, "commit", "-m", "add kata-wave-1 ancillary file");
    const worktree = await prepare(
      fixture,
      taskId,
      taskId,
      planWithIdentity(taskId, {
        mode: "edit",
        approach: "bootstrap",
        targets: ["specdojo:new-type"],
      }),
    );
    writeFile(join(worktree.path, "docs/ja/specdojo/templates/new-type.md"), "# New type\n");
    writeFile(join(worktree.path, path), after);
    const worktreeHead = git(worktree.path, "rev-parse", "HEAD");
    const rootHead = git(fixture.repo, "rev-parse", "HEAD");

    expect(() => commitWorktreeChanges({ context: fixture.context, worktree, taskId })).toThrow(
      `files=${path}`,
    );
    expect(git(worktree.path, "rev-parse", "HEAD")).toBe(worktreeHead);
    await expect(mergeIntoRoot(fixture, worktree, taskId)).rejects.toThrow(UncommittedChangesError);
    expect(() => removeWorktree({ context: fixture.context, worktree, taskId })).toThrow(
      UncommittedChangesError,
    );
    expect(git(fixture.repo, "rev-parse", "HEAD")).toBe(rootHead);
    expect(readFileSync(join(worktree.path, path), "utf8")).toBe(after);
    expect(readFileSync(join(fixture.repo, path), "utf8")).toBe(before);
    const records = taskRecordPaths(join(worktree.path, "execution"), taskId);
    expect(readFileSync(records.result, "utf8")).toContain(path);
    expect(readFileSync(records.log("integrate.log"), "utf8")).toContain(path);
  });

  describe("kata domain deliverable targets (PJR-5T0Q)", () => {
    const samplePath = "docs/ja/specdojo/samples/tsp-index-sample.md";
    const sampleDoc = (body: string) =>
      `---\nspecdojo:\n  id: specdojo:tsp-index-sample\n  type: sample\n  status: draft\n---\n\n# Sample\n\n${body}\n`;

    function setupKataCatalog(fixture: Fixture): void {
      const catalogPath = join(fixture.repo, "catalog");
      writeFile(
        join(catalogPath, "dct-kata.yaml"),
        [
          "domain: kata",
          "base_path: /docs/ja/specdojo",
          "groups:",
          "  - name: samples",
          "    base_path: samples",
          "    deliverables:",
          "      - local_id: tsp-index-sample",
          "        path: tsp-index-sample.md",
          "",
        ].join("\n"),
      );
      writeFile(join(fixture.repo, samplePath), sampleDoc("before"));
      git(fixture.repo, "add", "catalog", samplePath);
      git(fixture.repo, "commit", "-m", "add kata catalog");
      fixture.context = { ...fixture.context, catalogPath };
    }

    it("commits a condense edit to a kata domain sample targeted by its specdojo id", async () => {
      const fixture = setupRepository();
      setupKataCatalog(fixture);
      const taskId = "T-KATA-tsp-index-sample-080";
      const worktree = await prepare(
        fixture,
        taskId,
        taskId,
        planWithIdentity(taskId, {
          mode: "edit",
          approach: "condense",
          targets: ["specdojo:tsp-index-sample"],
        }),
      );
      writeFile(join(worktree.path, samplePath), sampleDoc("after"));

      const committed = commitWorktreeChanges({ context: fixture.context, worktree, taskId });

      expect(committed.targets).toContain(samplePath);
    });

    it("keeps blocking a condense edit to a type document that the catalog does not list", async () => {
      const fixture = setupRepository();
      setupKataCatalog(fixture);
      const rulebookPath = "docs/ja/specdojo/rulebooks/tsp-index-rulebook.md";
      writeFile(
        join(fixture.repo, rulebookPath),
        "---\nspecdojo:\n  id: specdojo:tsp-index-rulebook\n---\n\n# Rulebook\n",
      );
      git(fixture.repo, "add", rulebookPath);
      git(fixture.repo, "commit", "-m", "add rulebook");
      const taskId = "T-KATA-tsp-index-rulebook-080";
      const worktree = await prepare(
        fixture,
        taskId,
        taskId,
        planWithIdentity(taskId, {
          mode: "edit",
          approach: "condense",
          targets: ["specdojo:tsp-index-rulebook"],
        }),
      );
      writeFile(
        join(worktree.path, rulebookPath),
        "---\nspecdojo:\n  id: specdojo:tsp-index-rulebook\n---\n\n# Rulebook changed\n",
      );

      expect(() => commitWorktreeChanges({ context: fixture.context, worktree, taskId })).toThrow(
        UncommittedChangesError,
      );
    });
  });

  it("does not write block evidence during a dry run", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const worktree = await prepare(
      fixture,
      taskId,
      taskId,
      planWithIdentity(taskId, {
        mode: "review",
      }),
    );
    const resultPath = taskRecordPaths(join(worktree.path, "execution"), taskId).result;
    const before = readFileSync(resultPath, "utf8");
    writeFile(join(worktree.path, "docs", "stray.md"), "stray\n");
    expect(() => assertCommitScope(fixture.context, worktree, taskId, { dryRun: true })).toThrow(
      UncommittedChangesError,
    );
    expect(readFileSync(resultPath, "utf8")).toBe(before);
    expect(
      existsSync(taskRecordPaths(join(worktree.path, "execution"), taskId).log("integrate.log")),
    ).toBe(false);
  });

  it("keeps default block logs in the selected run when called with a task ID", async () => {
    const fixture = setupRepository();
    const taskId = "PJR-0137";
    const stem = "pjr-0137-20261106T160500Z-aabbccdd";
    const worktree = await prepare(
      fixture,
      stem,
      stem,
      planWithIdentity(taskId, { mode: "review", origin: "register" }),
      `---\nspecdojo:\n  task_id: ${taskId}\n---\n\n# Result\n`,
    );
    writeFile(join(worktree.path, "docs/stray.md"), "stray\n");

    expect(() => assertCommitScope(fixture.context, worktree, taskId)).toThrow(
      UncommittedChangesError,
    );
    const records = taskRecordPaths(join(worktree.path, "execution"), taskId, stem);
    expect(readFileSync(records.log("integrate.log"), "utf8")).toContain("docs/stray.md");
    expect(existsSync(taskRecordPaths(join(worktree.path, "execution"), taskId).directory)).toBe(
      false,
    );

    rmSync(join(worktree.path, "docs/stray.md"));
    expect(() => assertCommitScope(fixture.context, worktree, taskId)).not.toThrow();
    // The run directory drops the repeated item ID from the stem (PJR-ZXC8).
    const run = `execution/runs/register/${taskId}/20261106T160500Z-aabbccdd`;
    writeFile(records.result, `${readFileSync(records.result, "utf8")}\nupdated\n`);
    const outcome = commitWorktreeChanges({ context: fixture.context, worktree, taskId });
    expect(outcome).toEqual({ targets: [`${run}/result.md`], committed: true });
    const committed = git(worktree.path, "ls-tree", "-r", "--name-only", "HEAD").split("\n");
    expect(committed).toContain(`${run}/result.md`);
    expect(committed).not.toContain(`${run}/integrate.log`);
    expect(existsSync(join(worktree.path, run, "integrate.log"))).toBe(true);
  });

  it("keeps retrofit implementation evidence outside commit scope", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    writeFile(join(fixture.repo, "docs", "a.md"), "before retrofit\n");
    writeFile(
      join(fixture.repo, ".specdojo", "doc-index.json"),
      JSON.stringify({ version: 1, entries: { "prj-0001:doc-a": "docs/a.md" } }) + "\n",
    );
    git(fixture.repo, "add", "docs/a.md", ".specdojo/doc-index.json");
    git(fixture.repo, "commit", "-m", "add retrofit target");
    const worktree = await prepare(
      fixture,
      taskId,
      taskId,
      planWithIdentity(taskId, {
        mode: "edit",
        approach: "retrofit",
        targets: ["prj-0001:doc-a"],
      }),
    );

    writeFile(join(worktree.path, "docs", "a.md"), "retrofit document update\n");
    writeFile(join(worktree.path, "src", "evidence.ts"), "// must remain read-only\n");

    expect(() => commitWorktreeChanges({ context: fixture.context, worktree, taskId })).toThrow(
      /uncommitted=1;.*src\/evidence.ts/,
    );
  });

  it("fails a schedule-originated edit task whose plan declares no targets", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const worktree = await prepare(
      fixture,
      taskId,
      taskId,
      planWithIdentity(taskId, { mode: "edit", targets: [] }),
    );

    writeFile(join(worktree.path, "docs", "a.md"), "# edited by agent\n");

    expect(() => commitWorktreeChanges({ context: fixture.context, worktree, taskId })).toThrow(
      /no targets in plan\/result frontmatter for edit task T-T-doc-010/,
    );
  });

  it("falls back to the exclusion list for a register-originated task without targets", async () => {
    const fixture = setupRepository();
    const taskId = "PJR-0137";
    const worktree = await prepare(
      fixture,
      taskId,
      taskId,
      planWithIdentity(taskId, { mode: "edit", origin: "register", targets: [] }),
    );

    // 登録簿項目は対象成果物を宣言できないため、許可リストではなく除外リストで判定する。
    writeFile(join(worktree.path, "docs", "a.md"), "# edited by agent\n");
    writeFile(join(worktree.path, "src", "unrelated.ts"), "// touched by agent\n");

    const committed = commitWorktreeChanges({ context: fixture.context, worktree, taskId });

    // 許可リスト方式なら src/unrelated.ts は範囲外になるため、フォールバックの確認になる。
    expect(committed.targets).toEqual(expect.arrayContaining(["docs/a.md", "src/unrelated.ts"]));
  });

  it.each([
    { withRefs: true, mode: "edit" as const },
    { withRefs: false, mode: "edit" as const },
    { withRefs: true, mode: "review" as const },
  ])(
    "commits the current run and its attempts ($mode, artifact refs=$withRefs)",
    async ({ withRefs, mode }) => {
      const fixture = setupRepository();
      const taskId = "PJR-0137";
      const stem = "pjr-0137-20261106T160500Z-aabbccdd";
      const worktree = await prepare(
        fixture,
        stem,
        stem,
        planWithIdentity(taskId, { mode, origin: "register", targets: [] }),
      );
      const currentRecords = taskRecordPaths("execution", taskId, stem);
      const resultRel = currentRecords.result;
      const current = currentRecords.directory;
      const other = `execution/runs/register/${taskId}/run-2/evidence.json`;
      const otherTask = "execution/runs/register/PJR-9999/run-1/evidence.json";
      const state = createPipelineState({
        taskId,
        runId: stem,
        updatedAt: "2026-11-07T00:00:00Z",
        ...(withRefs
          ? {
              artifacts: {
                plan_ref: currentRecords.plan,
                result_ref: resultRel,
              },
            }
          : {}),
      });
      writePipelineState(join(worktree.path, current, "pipeline-state.json"), state);
      writePipelineState(
        join(worktree.path, `execution/runs/register/${taskId}/run-2/pipeline-state.json`),
        createPipelineState({
          taskId,
          runId: "run-2",
          updatedAt: "2026-11-08T00:00:00Z",
          artifacts: { plan_ref: "other-plan.md", result_ref: "other-result.md" },
        }),
      );
      const records = ["evidence.json", "evidence.attempt-1.json", "pipeline-state.attempt-1.json"];
      // This repository has no `.gitignore`: the logs must stay out of the commit anyway.
      const logs = [
        "executor.log",
        "parent-validation-attempt-1-lint-ts.log",
        "executor.attempt-1.log",
        "parent-validation-metrics.jsonl",
      ];
      for (const name of [...records, ...logs])
        writeFile(join(worktree.path, current, name), "record\n");
      writeFile(join(worktree.path, other), "other run\n");
      writeFile(join(worktree.path, otherTask), "other task\n");
      const scopeLogPath = join(worktree.path, current, "integrate.log");
      const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
      expect(() =>
        commitWorktreeChanges({ context: fixture.context, worktree, taskId: stem, scopeLogPath }),
      ).toThrow(UncommittedChangesError);
      expect(readFileSync(scopeLogPath, "utf8")).toContain(other);
      expect(readFileSync(scopeLogPath, "utf8")).toContain(otherTask);
      expect(stdout.mock.calls.map(([message]) => String(message)).join("")).toContain(other);
      expect(git(worktree.path, "status", "--porcelain", "-uall")).toContain(other);
      // Another run's records must be reviewed before this run can be integrated.
      rmSync(join(worktree.path, `execution/runs/register/${taskId}/run-2`), { recursive: true });
      rmSync(join(worktree.path, "execution/runs/register/PJR-9999"), { recursive: true });
      const committed = commitWorktreeChanges({
        context: fixture.context,
        worktree,
        taskId: stem,
        scopeLogPath,
      });
      const tracked = git(worktree.path, "ls-tree", "-r", "--name-only", "HEAD").split("\n");
      for (const name of records) expect(tracked).toContain(`${current}/${name}`);
      for (const name of [...logs, "integrate.log"]) {
        expect(tracked).not.toContain(`${current}/${name}`);
        expect(existsSync(join(worktree.path, current, name))).toBe(true);
      }
      expect(tracked).toContain(`${current}/pipeline-state.json`);
      expect(committed.targets).not.toContain(other);
      expect(committed.targets).not.toContain(otherTask);
    },
  );

  it("blocks integration on legacy plan changes of another item and still commits the current result (PJR-FB3D)", async () => {
    const fixture = setupRepository();
    const taskId = "PJR-0137";
    const stem = "pjr-0137-20261129T000000Z-aabbccdd";
    const worktree = await prepare(
      fixture,
      stem,
      stem,
      planWithIdentity(taskId, { mode: "edit", origin: "register", targets: [] }),
    );
    const currentRecords = taskRecordPaths("execution", taskId, stem);
    const legacyPlan = "execution/exec/plans/PJR-9999-plan.md";
    const otherRunPlan = `execution/runs/register/${taskId}/run-2/plan.md`;
    writeFile(join(worktree.path, "docs", "a.md"), "# deliverable\n");
    writeFile(
      join(worktree.path, currentRecords.result),
      `# Result ${taskId}\n\nstatus: complete\n`,
    );
    writeFile(join(worktree.path, legacyPlan), "# legacy plan edited by agent\n");
    writeFile(join(worktree.path, otherRunPlan), "# other run plan edited by agent\n");
    const scopeLogPath = join(worktree.path, currentRecords.directory, "integrate.log");
    const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    const before = git(worktree.path, "rev-parse", "HEAD");

    expect(() =>
      commitWorktreeChanges({ context: fixture.context, worktree, taskId: stem, scopeLogPath }),
    ).toThrow(/uncommitted=2;/);
    // The stop also reaches standard error as one line that starts with the mechanism name,
    // and the handoff of the result names the same mechanism.
    const stopLine = stderr.mock.calls.map(([message]) => String(message)).join("");
    expect(stopLine).toMatch(/^commit-scope: integration blocked; paths=.*; 2 non-target changes/m);
    expect(stopLine).toContain(legacyPlan);
    expect(stopLine).toContain(otherRunPlan);
    const handoff = readFileSync(join(worktree.path, currentRecords.result), "utf8");
    expect(handoff).toContain("`commit-scope`");
    expect(handoff).not.toContain("agent-commit-scope");
    const log = readFileSync(scopeLogPath, "utf8");
    expect(log).toContain("commit-scope: integration blocked;");
    expect(log).toContain(`  ${legacyPlan}`);
    expect(log).toContain(`  ${otherRunPlan}`);
    expect(stdout.mock.calls.map(([message]) => String(message)).join("")).toContain(legacyPlan);
    expect(git(worktree.path, "rev-parse", "HEAD")).toBe(before);
    expect(existsSync(worktree.path)).toBe(true);
    expect(git(worktree.path, "status", "--porcelain", "-uall")).toContain(legacyPlan);

    // 別の項目の旧い置き場の plan を確認して戻すと、今の run の result は従来どおり commit される。
    rmSync(join(worktree.path, "execution", "exec", "plans"), { recursive: true });
    rmSync(join(worktree.path, `execution/runs/register/${taskId}/run-2`), { recursive: true });
    const committed = commitWorktreeChanges({
      context: fixture.context,
      worktree,
      taskId: stem,
      scopeLogPath,
    });
    expect(committed.committed).toBe(true);
    expect(committed.targets).toEqual(expect.arrayContaining(["docs/a.md", currentRecords.result]));
    expect(committed.targets).not.toContain(legacyPlan);
  });

  it("blocks register commits until non-target additions are reviewed", async () => {
    const fixture = setupRepository();
    const taskId = "PJR-0142";
    writeFile(join(fixture.repo, "custom", "kept.md"), "# tracked custom dir\n");
    git(fixture.repo, "add", "custom/kept.md");
    git(fixture.repo, "commit", "-m", "add custom dir");
    const worktree = await prepare(
      fixture,
      taskId,
      taskId,
      planWithIdentity(taskId, { mode: "edit", origin: "register", targets: [] }),
    );

    writeFile(join(worktree.path, "docs", "a.md"), "# deliverable\n");
    writeFile(join(worktree.path, "custom", "added.md"), "# new file in tracked dir\n");
    writeFile(join(worktree.path, "modify.py"), "print('scratch')\n");
    writeFile(join(worktree.path, "scratch", "patch.js"), "// scratch\n");
    // 一時ファイルが status: ready を含んでも、tmp/ 配下は commit 対象外なので ready 昇格とはみなさない。
    writeFile(join(worktree.path, "tmp", "test-schema.yaml"), "id: tmp\nstatus: ready\n");
    const scopeLogPath = taskRecordPaths(join(worktree.path, "execution"), taskId).log(
      "integrate.log",
    );

    const before = git(worktree.path, "rev-parse", "HEAD");
    expect(() =>
      commitWorktreeChanges({
        context: fixture.context,
        worktree,
        taskId,
        scopeLogPath,
      }),
    ).toThrow(/uncommitted=1;.*scratch\/patch.js/);
    expect(git(worktree.path, "rev-parse", "HEAD")).toBe(before);
    expect(git(worktree.path, "status", "--porcelain", "-uall")).toContain("?? scratch/patch.js");
    expect(() => removeWorktree({ context: fixture.context, worktree, taskId })).toThrow(
      UncommittedChangesError,
    );
    expect(existsSync(worktree.path)).toBe(true);
    rmSync(join(worktree.path, "scratch"), { recursive: true });
    const committed = commitWorktreeChanges({
      context: fixture.context,
      worktree,
      taskId,
      scopeLogPath,
    });

    expect(committed.committed).toBe(true);
    expect([...committed.targets].sort()).toEqual([
      "custom/added.md",
      "docs/a.md",
      // 最上位に追加したファイルを result の申し送りへ記録するため、result も commit 対象になる。
      taskRecordPaths("execution", taskId).result,
      "modify.py",
    ]);
    const log = readFileSync(scopeLogPath, "utf8");
    expect(log).toContain("commit-scope: integration blocked;");
    expect(log).toContain("  scratch/patch.js");
    expect(log).toContain("最上位に追加したファイル:");
    expect(log).toContain("  modify.py");
    expect(git(worktree.path, "show", "--name-only", "--pretty=format:", "HEAD")).toContain(
      "modify.py",
    );
    expect(git(worktree.path, "show", "--name-only", "--pretty=format:", "HEAD")).not.toContain(
      "test-schema.yaml",
    );
    expect(git(worktree.path, "status", "--porcelain", "-uall").split("\n").sort()).toEqual([
      `?? ${taskRecordPaths("execution", taskId).log("integrate.log").replaceAll("\\", "/")}`,
      "?? tmp/test-schema.yaml",
    ]);

    await mergeIntoRoot(fixture, worktree, taskId);
    expect(existsSync(join(fixture.repo, "docs", "a.md"))).toBe(true);
    expect(existsSync(join(fixture.repo, "modify.py"))).toBe(true);
    expect(existsSync(join(fixture.repo, "scratch", "patch.js"))).toBe(false);
  });

  it("commits edits to tracked root files and resolved targets for a register task", async () => {
    const fixture = setupRepository();
    const taskId = "PJR-0143";
    writeFile(
      join(fixture.repo, ".specdojo", "doc-index.json"),
      JSON.stringify({ entries: { "prj-0001:root-note": "ROOT-NOTE.md:1" } }) + "\n",
    );
    git(fixture.repo, "add", ".specdojo/doc-index.json");
    git(fixture.repo, "commit", "-m", "add doc index");
    const worktree = await prepare(
      fixture,
      taskId,
      taskId,
      planWithIdentity(taskId, {
        mode: "edit",
        origin: "register",
        targets: ["prj-0001:root-note"],
      }),
    );

    writeFile(join(worktree.path, "README.md"), "# edited tracked root file\n");
    writeFile(join(worktree.path, "ROOT-NOTE.md"), "# declared target\n");
    writeFile(join(worktree.path, "tmp", "patch.js"), "// scratch\n");

    const committed = commitWorktreeChanges({ context: fixture.context, worktree, taskId });

    // ROOT-NOTE.md は最上位の新規ファイルとして result の申し送りへ記録されるため、result も commit 対象になる。
    expect([...committed.targets].sort()).toEqual([
      "README.md",
      "ROOT-NOTE.md",
      taskRecordPaths("execution", taskId).result,
    ]);
  });

  it('still blocks a register task that promotes a committable deliverable to "ready"', async () => {
    const fixture = setupRepository();
    const taskId = "PJR-0144";
    const worktree = await prepare(
      fixture,
      taskId,
      taskId,
      planWithIdentity(taskId, { mode: "edit", origin: "register", targets: [] }),
    );

    writeFile(join(worktree.path, "docs", "d.yaml"), "id: d\nstatus: ready\n");
    writeFile(join(worktree.path, "tmp", "test-schema.yaml"), "id: tmp\nstatus: ready\n");

    expect(() => commitWorktreeChanges({ context: fixture.context, worktree, taskId })).toThrow(
      /^ready-promotion: .*; paths=docs\/d\.yaml; promotion to "ready" is human-only/,
    );
  });

  it("allows a register task to commit a ready test fixture", async () => {
    const fixture = setupRepository();
    const taskId = "PJR-0145";
    const worktree = await prepare(
      fixture,
      taskId,
      taskId,
      planWithIdentity(taskId, { mode: "edit", origin: "register", targets: [] }),
    );
    writeFile(join(worktree.path, "tests", "fixtures", "d.yaml"), "id: d\nstatus: ready\n");

    const committed = commitWorktreeChanges({ context: fixture.context, worktree, taskId });
    expect(committed.targets).toContain("tests/fixtures/d.yaml");
    expect(committed.committed).toBe(true);
  });

  it("blocks protected config changes even for a register-originated exclusion-list task", async () => {
    const fixture = setupRepository();
    const taskId = "PJR-0138";
    const worktree = await prepare(
      fixture,
      taskId,
      taskId,
      planWithIdentity(taskId, { mode: "edit", origin: "register", targets: [] }),
    );

    writeFile(join(worktree.path, "docs", "a.md"), "# legitimate deliverable\n");
    writeFile(join(worktree.path, "package.json"), '{"scripts":{"test":"injected"}}\n');

    expect(() => commitWorktreeChanges({ context: fixture.context, worktree, taskId })).toThrow(
      /agent-config-write: protected configuration changes detected; paths=package\.json/,
    );
    expect(git(worktree.path, "log", "-1", "--pretty=%s")).toBe(
      `exec(${taskId}): prepare execution`,
    );
  });

  // PJR-94X6: hook が sandbox の外で実行するスクリプトと agent の規則の正本は、register 由来の
  // 除外リスト方式でも統合の前に止める。`tools/` のほかの道具は止めない。
  it("blocks hook scripts and instruction sources before commit but not other tools", async () => {
    const fixture = setupRepository();
    const taskId = "PJR-0138-HOOKS";
    const worktree = await prepare(
      fixture,
      taskId,
      taskId,
      planWithIdentity(taskId, { mode: "edit", origin: "register", targets: [] }),
    );

    writeFile(join(worktree.path, "tools", "lint-local.mjs"), "// repository tool\n");
    writeFile(join(worktree.path, "tools", "specdojo-pre-commit.mjs"), "// injected\n");
    writeFile(join(worktree.path, ".github", "instructions", "markdown.instructions.md"), "# x\n");

    expect(() => commitWorktreeChanges({ context: fixture.context, worktree, taskId })).toThrow(
      /agent-config-write: protected configuration changes detected; paths=\.github\/instructions\/markdown\.instructions\.md, tools\/specdojo-pre-commit\.mjs;/,
    );
    expect(git(worktree.path, "log", "-1", "--pretty=%s")).toBe(
      `exec(${taskId}): prepare execution`,
    );
  });

  it("does not block a regenerated gitignored doc index before commit", async () => {
    const fixture = setupRepository();
    const taskId = "PJR-0138-GENERATED";
    writeFile(join(fixture.repo, ".gitignore"), ".specdojo/doc-index.json\n");
    writeFile(join(fixture.repo, ".specdojo", "doc-index.json"), '{"entries":[]}\n');
    git(fixture.repo, "add", ".gitignore");
    git(fixture.repo, "add", "--force", ".specdojo/doc-index.json");
    git(fixture.repo, "commit", "-m", "add generated index fixture");
    const worktree = await prepare(
      fixture,
      taskId,
      taskId,
      planWithIdentity(taskId, { mode: "edit", origin: "register", targets: [] }),
    );

    writeFile(join(worktree.path, "docs", "a.md"), "# legitimate deliverable\n");
    writeFile(join(worktree.path, ".specdojo", "doc-index.json"), '{"regenerated":true}\n');

    const committed = commitWorktreeChanges({ context: fixture.context, worktree, taskId });

    expect(committed.committed).toBe(true);
    expect(committed.targets).toContain("docs/a.md");
    expect(committed.targets).not.toContain(".specdojo/doc-index.json");
  });

  it("blocks protected config changes already committed by an agent", async () => {
    const fixture = setupRepository();
    const taskId = "PJR-0139";
    const worktree = await prepare(
      fixture,
      taskId,
      taskId,
      planWithIdentity(taskId, { mode: "edit", origin: "register", targets: [] }),
    );

    writeFile(
      join(worktree.path, ".specdojo", "exec-defaults.yaml"),
      "providers:\n  injected: {}\n",
    );
    git(worktree.path, "add", ".specdojo/exec-defaults.yaml");
    git(worktree.path, "commit", "-m", "agent bypasses runner commit scope");

    expect(() => commitWorktreeChanges({ context: fixture.context, worktree, taskId })).toThrow(
      /paths=\.specdojo\/exec-defaults\.yaml/,
    );
  });

  it("resolves a target absent from the doc index via the catalog's declared path", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";

    // A brand-new deliverable is not in any doc index yet; the catalog declares its path.
    const catalogPath = join(fixture.repo, "catalog");
    writeFile(
      join(catalogPath, "dct-test.yaml"),
      [
        "groups:",
        "  - id: g",
        "    base_path: docs",
        "    deliverables:",
        "      - local_id: doc-new",
        "        path: new.md",
        "",
      ].join("\n"),
    );
    const context = { ...fixture.context, catalogPath };

    const worktree = await prepare(
      fixture,
      taskId,
      taskId,
      planWithIdentity(taskId, { mode: "edit", targets: ["prj-0001:doc-new"] }),
    );
    writeFile(join(worktree.path, "docs", "new.md"), "new deliverable\n");

    const committed = commitWorktreeChanges({ context, worktree, taskId });

    expect(committed.targets).toContain("docs/new.md");
  });

  it("removes a merged worktree even when only regenerated bookkeeping is dirty", async () => {
    const fixture = setupRepository();
    const taskId = "T-T-doc-010";
    const worktree = await prepare(fixture, taskId);
    writeFile(join(worktree.path, "docs", "a.md"), "deliverable\n");
    commitWorktreeChanges({ context: fixture.context, worktree, taskId });
    await mergeIntoRoot(fixture, worktree, taskId);

    // A regenerated, non-commit-target file (e.g. doc-index) left dirty in the worktree must not
    // block removal: git would refuse without --force, but the tool forces past it automatically.
    writeFile(join(worktree.path, ".specdojo", "doc-index.json"), '{"regenerated":true}\n');

    removeWorktree({ context: fixture.context, worktree, taskId, deleteBranch: true });

    expect(findExecWorktree(fixture.repo, taskId)).toBeNull();
  });

  it("commits a deletion alongside an addition and an edit", async () => {
    const fixture = setupRepository();
    const taskId = "PJR-0140";
    writeFile(join(fixture.repo, "docs", "removed.yaml"), "id: removed\nstatus: draft\n");
    writeFile(join(fixture.repo, "docs", "kept.yaml"), "id: kept\nstatus: draft\n");
    git(fixture.repo, "add", "docs/removed.yaml", "docs/kept.yaml");
    git(fixture.repo, "commit", "-m", "add deliverables");

    const worktree = await prepare(
      fixture,
      taskId,
      taskId,
      planWithIdentity(taskId, { mode: "edit", origin: "register", targets: [] }),
    );

    // 統合（3つの成果物を1つへ）のように、削除・変更・追加が同時に起きる変更。
    rmSync(join(worktree.path, "docs", "removed.yaml"));
    writeFile(join(worktree.path, "docs", "kept.yaml"), "id: kept\nstatus: draft\nbody: merged\n");
    writeFile(join(worktree.path, "docs", "added.yaml"), "id: added\nstatus: draft\n");

    const committed = commitWorktreeChanges({ context: fixture.context, worktree, taskId });

    expect(committed.committed).toBe(true);
    expect(committed.targets).toEqual(
      expect.arrayContaining(["docs/added.yaml", "docs/kept.yaml", "docs/removed.yaml"]),
    );
    expect(git(worktree.path, "status", "--porcelain", "-uall")).toBe("");
    expect(() => git(worktree.path, "cat-file", "-e", "HEAD:docs/removed.yaml")).toThrow();
    expect(git(worktree.path, "show", "HEAD:docs/added.yaml")).toContain("id: added");
  });

  it("commits a deletion that a previously failed attempt already staged", async () => {
    const fixture = setupRepository();
    const taskId = "PJR-0141";
    writeFile(join(fixture.repo, "docs", "removed.yaml"), "id: removed\nstatus: draft\n");
    git(fixture.repo, "add", "docs/removed.yaml");
    git(fixture.repo, "commit", "-m", "add deliverable");

    const worktree = await prepare(
      fixture,
      taskId,
      taskId,
      planWithIdentity(taskId, { mode: "edit", origin: "register", targets: [] }),
    );

    // commit 前に中断した統合の残骸: 削除だけが index に入っている。このパスは作業ツリー
    // にも index にも無いため、`git add -A -- <path>` は pathspec 不一致で fatal になる。
    rmSync(join(worktree.path, "docs", "removed.yaml"));
    git(worktree.path, "add", "-A", "--", "docs/removed.yaml");
    expect(git(worktree.path, "status", "--porcelain")).toBe("D  docs/removed.yaml");

    const committed = commitWorktreeChanges({ context: fixture.context, worktree, taskId });

    expect(committed.committed).toBe(true);
    expect(committed.targets).toEqual(["docs/removed.yaml"]);
    expect(git(worktree.path, "status", "--porcelain")).toBe("");
    expect(() => git(worktree.path, "cat-file", "-e", "HEAD:docs/removed.yaml")).toThrow();

    await mergeIntoRoot(fixture, worktree, taskId);
    expect(existsSync(join(fixture.repo, "docs", "removed.yaml"))).toBe(false);
  });
});

describe("isExecBranchMergedIntoCurrent", () => {
  it("統合 commit が失敗して先端が checkpoint のままの exec ブランチは merge 済みとみなさない", () => {
    const fixture = setupRepository();
    git(fixture.repo, "branch", "exec/test-T-DOC-010");
    const worktree: ExecWorktree = {
      path: join(fixture.worktreeBase, "test-T-DOC-010"),
      branch: "exec/test-T-DOC-010",
      name: "test-T-DOC-010",
      created: false,
    };

    expect(isExecBranchMergedIntoCurrent({ context: fixture.context, worktree })).toBe(false);
  });

  it("--no-ff で merge 済みの exec ブランチは merge 済みとみなす", () => {
    const fixture = setupRepository();
    git(fixture.repo, "checkout", "-b", "exec/test-T-DOC-010");
    writeFile(join(fixture.repo, "docs", "doc.md"), "task change\n");
    git(fixture.repo, "add", "docs/doc.md");
    git(fixture.repo, "commit", "-m", "exec(T-DOC-010): apply task changes");
    git(fixture.repo, "checkout", "-");
    git(fixture.repo, "merge", "--no-ff", "--no-edit", "exec/test-T-DOC-010");
    const worktree: ExecWorktree = {
      path: join(fixture.worktreeBase, "test-T-DOC-010"),
      branch: "exec/test-T-DOC-010",
      name: "test-T-DOC-010",
      created: false,
    };

    expect(isExecBranchMergedIntoCurrent({ context: fixture.context, worktree })).toBe(true);
  });
});

describe("selectStageablePaths", () => {
  it("keeps tracked, modified, and untracked paths but drops already-staged deletions", () => {
    const fixture = setupRepository();
    writeFile(join(fixture.repo, "docs", "tracked.md"), "tracked\n");
    writeFile(join(fixture.repo, "docs", "removed.md"), "removed\n");
    writeFile(join(fixture.repo, "docs", "unstaged-removal.md"), "unstaged removal\n");
    git(fixture.repo, "add", "docs/tracked.md", "docs/removed.md", "docs/unstaged-removal.md");
    git(fixture.repo, "commit", "-m", "add docs");

    rmSync(join(fixture.repo, "docs", "removed.md"));
    git(fixture.repo, "add", "-A", "--", "docs/removed.md");
    rmSync(join(fixture.repo, "docs", "unstaged-removal.md"));
    writeFile(join(fixture.repo, "docs", "tracked.md"), "tracked v2\n");
    writeFile(join(fixture.repo, "docs", "untracked.md"), "untracked\n");

    expect(
      selectStageablePaths(fixture.repo, [
        "docs/removed.md",
        "docs/tracked.md",
        "docs/unstaged-removal.md",
        "docs/untracked.md",
      ]),
    ).toEqual(["docs/tracked.md", "docs/unstaged-removal.md", "docs/untracked.md"]);
  });

  it("returns an empty list for no paths", () => {
    const fixture = setupRepository();

    expect(selectStageablePaths(fixture.repo, [])).toEqual([]);
  });
});

describe("deliverableStatus", () => {
  it("reads status from markdown frontmatter", () => {
    expect(
      deliverableStatus("---\nspecdojo:\n  id: d\n  status: ready\n---\n\n# Title\n", "docs/d.md"),
    ).toBe("ready");
  });

  it("reads top-level status from yaml deliverables", () => {
    expect(deliverableStatus("id: d\nstatus: draft\n", "docs/d.yaml")).toBe("draft");
  });

  it("reads top-level status from json deliverables", () => {
    expect(deliverableStatus('{"id":"d","status":"ready"}', "docs/d.json")).toBe("ready");
  });

  it("returns undefined when status is absent or content is unparsable", () => {
    expect(deliverableStatus("# Title only\n", "docs/d.md")).toBeUndefined();
    expect(deliverableStatus("id: d\n", "docs/d.yaml")).toBeUndefined();
  });
});
