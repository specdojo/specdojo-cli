import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createPipelineState,
  updatePipelineStage,
  writePipelineState,
} from "../../../../src/exec/pipeline-state.js";
import { captureReviewSubjects } from "../../../../src/exec/review-subject.js";
import { runWithRetry } from "../../../../src/exec/run/agent.js";
import { spawnBlock, spawnComplete } from "../../../../src/exec/run/mode-shared.js";
import type { PreparedTask } from "../../../../src/exec/run/schedule-prepare.js";
import { runPreparedTask } from "../../../../src/exec/run/schedule-task.js";
import { REVIEW_STOP_REASON_CASES, reviewedResult } from "./review-stop-reason-cases.js";

vi.mock(import("../../../../src/exec/run/agent.js"), async (importOriginal) => ({
  ...(await importOriginal()),
  runWithRetry: vi.fn(),
}));
vi.mock(import("../../../../src/exec/run/mode-shared.js"), async (importOriginal) => ({
  ...(await importOriginal()),
  spawnBlock: vi.fn(),
  spawnComplete: vi.fn(),
}));
vi.mock(import("../../../../src/exec/worktree-ops.js"), async (importOriginal) => ({
  ...(await importOriginal()),
  isExecBranchMergedIntoCurrent: vi.fn(() => false),
}));

const TASK_ID = "T-001";
const DOC = "docs/a.md";
const RUN = "execution/runs/schedule/T-001/run-1";
const RESULT =
  "---\nspecdojo:\n  id: prj-test:xrr-run-1\n  type: exec-result\n  task_id: T-001\n  mode: review\n" +
  '  status: in_progress\n  project_id: prj-test\n  started_at: "2026-12-26T00:00:00Z"\n' +
  "  agent: reviewer\n---\n\n" +
  "# Review Result\n\n## 1. 評価結果の確認\n\nOK\n\n## 2. 判定理由\n\n- OK\n\n" +
  "## 3. 改善\n\n- なし\n\n- verdict: complete\n\n## 4. approach の確認\n\nOK\n";

let repo: string;
let worktree: string;

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function preparedReview(overrides: Partial<PreparedTask> = {}): PreparedTask {
  return {
    task: {
      id: TASK_ID,
      mode: "review",
      schedule_file: "sch-track-test.yaml",
      fifo_rank: 1,
      critical_first_rank: 1,
    },
    actor: "reviewer",
    claimActor: "reviewer",
    agentCandidates: [{ command: "review", actor: "reviewer" }],
    plan: "plan",
    prompt: "prompt",
    worktree: { path: worktree, branch: "exec/test", name: "test", created: false },
    resultPath: join(repo, RUN, "result.md"),
    reviewSubjects: captureReviewSubjects([DOC], repo, {
      projectId: "prj-test",
      executionPath: join(repo, "execution"),
    }),
    ...overrides,
  };
}

function run(prepared: PreparedTask): ReturnType<typeof runPreparedTask> {
  return runPreparedTask(
    prepared,
    "prj-test",
    repo,
    join(repo, "schedule"),
    join(repo, "execution"),
    undefined,
    {},
    false,
  );
}

/** The review agent records `content`; `during` is what happens while it runs. */
function reviewAgent(during: () => void, content = RESULT): void {
  vi.mocked(runWithRetry).mockImplementation(async () => {
    write(join(worktree, RUN, "result.md"), content);
    during();
    return {
      result: "success",
      exitCode: 0,
      stdout: "",
      stderr: "",
      attempts: 1,
      actor: "reviewer",
      rateLimitEvents: [],
    };
  });
}

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "specdojo-review-recheck-"));
  worktree = join(repo, "worktree");
  mkdirSync(join(repo, "schedule"), { recursive: true });
  for (const directory of [repo, worktree]) {
    write(join(directory, DOC), "# A\n");
    write(join(directory, RUN, "result.md"), RESULT);
  }
  vi.spyOn(process.stdout, "write").mockReturnValue(true);
  vi.spyOn(process.stderr, "write").mockReturnValue(true);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.mocked(runWithRetry).mockReset();
  vi.mocked(spawnBlock).mockReset();
  vi.mocked(spawnComplete).mockReset();
  rmSync(repo, { recursive: true, force: true });
});

function expectChangedDuringReview(checkout: string): void {
  expect(spawnComplete).not.toHaveBeenCalled();
  expect(spawnBlock).toHaveBeenCalledOnce();
  const [, taskId, by, reason, meta] = vi.mocked(spawnBlock).mock.calls[0]!;
  expect([taskId, by]).toEqual([TASK_ID, "reviewer"]);
  expect(reason).toContain(`changed-during-review`);
  expect(reason).toContain(`${DOC} (${checkout})`);
  expect(reason).toContain("specdojo exec release --task T-001 --by reviewer");
  // どの段からも再開させない。
  expect(meta).not.toHaveProperty("pipeline_stage");
  expect(readFileSync(join(worktree, RUN, "result.md"), "utf8")).toMatch(
    /^- verdict: changed-during-review$/m,
  );
}

describe("runPreparedTask review subject check", () => {
  it.each([
    ["integration checkout", () => write(join(repo, DOC), "# A changed\n")],
    ["task worktree", () => write(join(worktree, DOC), "# A changed\n")],
  ])("blocks a complete review when the subject changed in the %s", async (checkout, during) => {
    reviewAgent(during);

    const result = await run(preparedReview());

    expect(result).toBe("failure");
    expectChangedDuringReview(checkout);
  });

  it("does not stop a review that changed only its own result", async () => {
    reviewAgent(() => undefined);

    await run(preparedReview());

    // The fixture has no schedule, so the run stops later, at the completion preflight.
    const stderr = vi.mocked(process.stderr.write).mock.calls.map(([chunk]) => String(chunk));
    expect(stderr.join("")).toContain("completion preflight failed");
    expect(spawnBlock).not.toHaveBeenCalled();
    expect(readFileSync(join(worktree, RUN, "result.md"), "utf8")).toMatch(
      /^- verdict: complete$/m,
    );
  });

  it("compares a resumed integration with the start recorded in the pipeline state", async () => {
    const at = "2026-12-26T00:00:00Z";
    const started = preparedReview().reviewSubjects!;
    let state = createPipelineState({ taskId: TASK_ID, runId: "run-1", updatedAt: at });
    for (const stage of ["executor", "reporter"] as const) {
      state = updatePipelineStage(state, stage, { status: "succeeded", attempts: 1 }, at);
    }
    writePipelineState(join(worktree, RUN, "pipeline-state.json"), {
      ...state,
      review_subjects: started,
    });
    write(join(repo, DOC), "# A changed\n");

    const result = await run(
      preparedReview({
        reviewSubjects: undefined,
        pipelineRunId: "run-1",
        pipelineResumeStage: "integrate",
        pipelineStateRef: `${RUN}/pipeline-state.json`,
      }),
    );

    expect(result).toBe("failure");
    expect(runWithRetry).not.toHaveBeenCalled();
    expectChangedDuringReview("integration checkout");
  });
});

describe("runPreparedTask review verdict check", () => {
  it.each([
    ["no verdict", "", "review result has no verdict; need="],
    [
      "an unknown verdict",
      "- verdict: approve\n",
      "review result has an unknown verdict: approve; need=",
    ],
  ])("blocks instead of completing a review with %s", async (_name, line, stated) => {
    reviewAgent(() => undefined, RESULT.replace("- verdict: complete\n", line));

    const result = await run(preparedReview());

    expect(result).toBe("failure");
    expect(spawnComplete).not.toHaveBeenCalled();
    expect(spawnBlock).toHaveBeenCalledOnce();
    const [, taskId, by, reason] = vi.mocked(spawnBlock).mock.calls[0]!;
    expect([taskId, by]).toEqual([TASK_ID, "reviewer"]);
    expect(reason).toContain(stated);
    const recorded = readFileSync(join(worktree, RUN, "result.md"), "utf8");
    expect(recorded).toContain("status: blocked");
    expect(recorded).toContain("block_reason:");
  });
});

describe("runPreparedTask overlapping stop reasons", () => {
  it.each(REVIEW_STOP_REASON_CASES)("keeps the first reason: $name", async (stop) => {
    reviewAgent(
      () => {
        if (stop.changesSubject) write(join(repo, DOC), "# A changed\n");
      },
      reviewedResult(RESULT, stop),
    );

    const result = await run(
      preparedReview(stop.gradeOutcome ? { reviewGradeOutcome: stop.gradeOutcome } : {}),
    );

    expect(result).toBe("failure");
    expect(spawnBlock).toHaveBeenCalledOnce();
    for (const text of stop.expected) {
      expect(vi.mocked(spawnBlock).mock.calls[0]![3]).toContain(text);
    }
  });
});
