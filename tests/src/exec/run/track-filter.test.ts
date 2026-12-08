import { mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerRunCommand } from "../../../../src/exec/run/register-command.js";
import { runBatchMode } from "../../../../src/exec/run/schedule-mode.js";
import { prepareSingleTask, type PreparedTask } from "../../../../src/exec/run/schedule-prepare.js";
import { runPreparedTaskSafely } from "../../../../src/exec/run/schedule-task.js";
import {
  spawnIndexBuild,
  spawnRefresh,
  spawnValidate,
} from "../../../../src/exec/run/mode-shared.js";
import type { ReadyTaskView } from "../../../../src/exec/types.js";
import {
  createQueueRecord,
  queueLockPath,
  queueRecordPath,
  runQueue,
  writeQueueRecord,
} from "../../../../src/exec/queue.js";
import {
  EXEC_QUEUE_ID_ENV,
  EXEC_STOP_EXIT_CODE,
  finishStopRequest,
  readStopRequest,
  requestStop,
} from "../../../../src/exec/stop-request.js";

vi.mock(import("../../../../src/exec/run/schedule-prepare.js"), async (importOriginal) => ({
  ...(await importOriginal()),
  prepareSingleTask: vi.fn(),
}));
vi.mock(import("../../../../src/exec/run/schedule-task.js"), async (importOriginal) => ({
  ...(await importOriginal()),
  runPreparedTaskSafely: vi.fn(),
}));
vi.mock(import("../../../../src/exec/run/mode-shared.js"), async (importOriginal) => ({
  ...(await importOriginal()),
  spawnIndexBuild: vi.fn(() => true),
  spawnRefresh: vi.fn(() => true),
  spawnValidate: vi.fn(() => true),
}));

const originalCwd = process.cwd();
let repo: string;
let output: string[];
const selectedTrack = "data-flow-uc-rewrite";

function task(id: string, track: string): ReadyTaskView {
  return {
    id,
    schedule_file: `sch-track-${track}.yaml`,
    fifo_rank: 1,
    critical_first_rank: 1,
  };
}

const other = task("T-LAUNCH-other-105", "launch");
// A custom ID ensures filtering uses the schedule file, not a task ID prefix.
const first = task("custom-task", selectedTrack);
const second = task("T-DATA-FLOW-UC-REWRITE-second-010", selectedTrack);

function writeReady(tasks: ReadyTaskView[]): void {
  writeFileSync(
    join(repo, "execution/generated/ready.json"),
    JSON.stringify({
      schedule_path: "schedule",
      execution_path: "execution",
      generated_dir: "execution/generated",
      ready_count: tasks.length,
      default_strategy: "critical-first",
      strategies: {
        "critical-first": {
          next_task_id: tasks[0]?.id ?? null,
          ordered_task_ids: tasks.map((t) => t.id),
        },
        fifo: {
          next_task_id: tasks.at(-1)?.id ?? null,
          ordered_task_ids: tasks.map((t) => t.id).reverse(),
        },
      },
      tasks,
    }),
  );
}

function prepared(task: ReadyTaskView): PreparedTask {
  return {
    task,
    actor: "test-agent",
    claimActor: "test-agent",
    agentCandidates: [],
    plan: "plan.md",
    prompt: "test",
    worktree: { path: join(repo, "worktree"), branch: "exec/test", name: "test", created: false },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("SPECDOJO_SCHEDULE_PATH", undefined);
  vi.stubEnv("SPECDOJO_EXECUTION_PATH", undefined);
  repo = mkdtempSync(join(tmpdir(), "specdojo-auto-track-"));
  mkdirSync(join(repo, ".specdojo"));
  mkdirSync(join(repo, "schedule"));
  mkdirSync(join(repo, "execution/generated"), { recursive: true });
  writeFileSync(
    join(repo, ".specdojo/specdojo.config.json"),
    JSON.stringify({
      version: 1,
      current_project: "test",
      projects: { test: { schedule_path: "schedule", execution_path: "execution" } },
    }),
  );
  for (const track of [selectedTrack, "launch", "empty"]) {
    writeFileSync(
      join(repo, `schedule/sch-track-${track}.yaml`),
      `kind: track\ntrack: ${track}\ntasks: []\n`,
    );
  }
  process.chdir(repo);
  process.exitCode = undefined;
  output = [];
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    output.push(String(chunk));
    return true;
  });
  vi.spyOn(process.stderr, "write").mockReturnValue(true);
  vi.mocked(prepareSingleTask).mockImplementation(async (task) => prepared(task));
  vi.mocked(runPreparedTaskSafely).mockImplementation(async (prepared) => ({
    prepared,
    result: "success",
  }));
  vi.mocked(spawnRefresh).mockReturnValue(true);
  writeReady([other, first, second]);
});

afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = undefined;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(repo, { recursive: true, force: true });
});

describe("exec run --auto --track", () => {
  it("rejects invalid strategy at the CLI before validate or refresh", async () => {
    const program = new Command();
    registerRunCommand(program.command("exec"));
    await program.parseAsync(["exec", "run", "--auto", "--strategy", "manual"], { from: "user" });
    expect(process.exitCode).toBe(1);
    expect(output.join("")).toContain(
      "Invalid --strategy value: manual. Use one of: critical-first|fifo.",
    );
    expect(spawnValidate).not.toHaveBeenCalled();
    expect(spawnRefresh).not.toHaveBeenCalled();
  });
  it.each(["missing", "broken", "empty"])(
    "rejects an invalid strategy before a %s Ready view",
    async (view) => {
      const path = join(repo, "execution/generated/ready.json");
      if (view === "missing") rmSync(path);
      else if (view === "broken") writeFileSync(path, "{}");
      else writeReady([]);
      await expect(runBatchMode({ auto: true, strategy: "manual", dryRun: true })).rejects.toThrow(
        "Invalid --strategy value: manual. Use one of: critical-first|fifo.",
      );
      expect(prepareSingleTask).not.toHaveBeenCalled();
    },
  );

  it("rejects a broken view before treating an empty track as no candidates", async () => {
    writeFileSync(join(repo, "execution/generated/ready.json"), "{}");
    await expect(runBatchMode({ auto: true, track: "empty", dryRun: true })).rejects.toThrow(
      "Invalid ready.json",
    );
    expect(prepareSingleTask).not.toHaveBeenCalled();
  });
  it("resumes a stopped queue after a failed task without rerunning it", async () => {
    const executionPath = join(repo, "execution");
    const recordPath = queueRecordPath(executionPath, "nightly");
    writeQueueRecord(
      recordPath,
      createQueueRecord({
        queueId: "nightly",
        projectId: "test",
        steps: [{ spec: "exec run --auto --loop", onFailure: "continue" }],
      }),
    );
    writeReady([first, second, other]);
    const calls: string[] = [];
    vi.mocked(runPreparedTaskSafely).mockImplementation(async (p) => {
      calls.push(p.task.id);
      if (p.task.id === first.id) {
        writeReady([second, other]);
        return { prepared: p, result: "failure" };
      }
      if (p.task.id === second.id) {
        requestStop({
          executionPath,
          target: { kind: "queue", queueId: "nightly" },
          message: "pause",
        });
        writeReady([other]);
      } else writeReady([]);
      return { prepared: p, result: "success" };
    });
    const stop = {
      pending: () => readStopRequest(executionPath, { kind: "queue", queueId: "nightly" })?.message,
      finish: (step: number) => {
        const request = readStopRequest(executionPath, { kind: "queue", queueId: "nightly" });
        if (request)
          finishStopRequest(executionPath, request, { stopped_by: "queue", queue_step: step });
      },
    };
    const execute = async () => {
      vi.stubEnv(EXEC_QUEUE_ID_ENV, "nightly");
      process.exitCode = undefined;
      await runBatchMode({ project: "test", loop: true, parallel: "1" });
      const exitCode = Number(process.exitCode ?? 0);
      process.exitCode = undefined;
      return { exitCode, summary: `exit code ${exitCode}` };
    };
    const params = {
      recordPath,
      lockDir: queueLockPath(executionPath, "nightly"),
      execute,
      stop,
      log: () => undefined,
    };
    const stopped = await runQueue(params);
    expect(stopped.state).toBe("stopped");
    expect(stopped.steps[0]).toMatchObject({ status: "pending", exit_code: EXEC_STOP_EXIT_CODE });
    expect(calls).toEqual([first.id, second.id]);
    const resumed = await runQueue(params);
    expect(resumed.state).toBe("succeeded");
    expect(calls).toEqual([first.id, second.id, other.id]);
  });
  it("prepares overlapping schedule targets only after the first integration", async () => {
    const one = { ...first, local_id: "shared" };
    const two = { ...second, local_id: "shared" };
    mkdirSync(join(repo, "docs"));
    writeFileSync(
      join(repo, "docs/shared.md"),
      "---\nspecdojo:\n  id: test:shared\n  type: architecture\n  status: draft\n---\n\n# Shared\n",
    );
    writeReady([one, two]);
    const calls: string[] = [];
    vi.mocked(prepareSingleTask).mockImplementation(async (task) => {
      calls.push(`prepare:${task.id}`);
      return prepared(task);
    });
    vi.mocked(runPreparedTaskSafely).mockImplementation(async (p) => {
      calls.push(`integrate:${p.task.id}`);
      return { prepared: p, result: "success" };
    });
    await runBatchMode({
      project: "test",
      track: selectedTrack,
      parallel: "2",
    });
    expect(calls).toEqual([
      `prepare:${one.id}`,
      `integrate:${one.id}`,
      `prepare:${two.id}`,
      `integrate:${two.id}`,
    ]);
    expect(vi.mocked(prepareSingleTask).mock.calls[1]?.[19]?.changeScopeWaits).toMatchObject([
      { item: two.id, blocker: one.id },
    ]);
    expect(output.join("")).toContain(`[scope] waiting: ${two.id}`);
    expect(process.exitCode).toBeUndefined();
  });

  it("does not prepare an overlapping schedule target after integration failure", async () => {
    writeReady([first, second]);
    vi.mocked(runPreparedTaskSafely).mockImplementation(async (p) => ({
      prepared: p,
      result: "failure",
    }));
    await runBatchMode({
      project: "test",
      track: selectedTrack,
      parallel: "2",
      unknownScope: "serialize",
    });
    expect(vi.mocked(prepareSingleTask).mock.calls.map(([task]) => task.id)).toEqual([first.id]);
    expect(process.exitCode).toBe(1);
  });

  it.each([
    { failure: "result", loop: false },
    { failure: "throw", loop: false },
    { failure: "result", loop: true },
    { failure: "throw", loop: true },
  ])(
    "retains the scope barrier when schedule preparation fails ($failure, loop=$loop)",
    async ({ failure, loop }) => {
      writeReady([first, second]);
      if (failure === "throw") {
        vi.mocked(prepareSingleTask).mockRejectedValue(new Error("plan generation failed"));
      } else {
        vi.mocked(prepareSingleTask).mockResolvedValue("failure");
      }
      await runBatchMode({
        project: "test",
        track: selectedTrack,
        parallel: "2",
        unknownScope: "serialize",
        loop,
      });
      expect(vi.mocked(prepareSingleTask).mock.calls.map(([task]) => task.id)).toEqual([first.id]);
      expect(runPreparedTaskSafely).not.toHaveBeenCalled();
      expect(output.join("")).toContain(`[scope] waiting: ${second.id}`);
      expect(process.exitCode).toBe(1);
      expect(
        readdirSync(join(repo, "execution/exec/.locks/change-scopes")).filter((name) =>
          /\.(json|lock)$/.test(name),
        ),
      ).toEqual([]);

      // The failure barrier belongs to the finished run; a later run can prepare the next task.
      process.exitCode = undefined;
      writeReady([second]);
      vi.mocked(prepareSingleTask).mockImplementation(async (task) => prepared(task));
      await runBatchMode({ project: "test", unknownScope: "serialize" });
      expect(vi.mocked(prepareSingleTask).mock.calls.map(([task]) => task.id)).toEqual([
        first.id,
        second.id,
      ]);
      expect(runPreparedTaskSafely).toHaveBeenCalledTimes(1);
      expect(process.exitCode).toBeUndefined();
    },
  );

  it.each([
    { dryRun: true, parallel: "3", strategy: "critical-first", expected: [first, second] },
    { dryRun: false, parallel: "3", strategy: "critical-first", expected: [first, second] },
    { dryRun: false, parallel: "1", strategy: "fifo", expected: [second] },
  ])("filters before preparation ($dryRun, $parallel, $strategy)", async (opts) => {
    await runBatchMode({ project: "test", track: selectedTrack, ...opts });

    expect(vi.mocked(prepareSingleTask).mock.calls.map(([task]) => task)).toEqual(opts.expected);
    expect(vi.mocked(runPreparedTaskSafely).mock.calls.map(([p]) => p.task)).toEqual(opts.expected);
    expect(process.exitCode).toBeUndefined();
  });

  it("does not prepare another track after every selected task fails setup", async () => {
    vi.mocked(prepareSingleTask).mockRejectedValue(new Error("checkpoint failed"));

    await runBatchMode({ project: "test", track: selectedTrack, parallel: "3" });

    expect(vi.mocked(prepareSingleTask).mock.calls.map(([task]) => task)).toEqual([first, second]);
    expect(runPreparedTaskSafely).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(1);
  });

  it("selects tasks from a .yml track schedule", async () => {
    renameSync(
      join(repo, `schedule/sch-track-${selectedTrack}.yaml`),
      join(repo, `schedule/sch-track-${selectedTrack}.yml`),
    );
    const ymlTask = { ...first, schedule_file: `schedule/sch-track-${selectedTrack}.yml` };
    writeReady([other, ymlTask]);

    await runBatchMode({ project: "test", track: selectedTrack, parallel: "3" });

    expect(vi.mocked(prepareSingleTask).mock.calls.map(([task]) => task)).toEqual([ymlTask]);
    expect(process.exitCode).toBeUndefined();
  });

  it("keeps the track restriction after execution failure and loop refresh", async () => {
    writeReady([first, other]);
    vi.mocked(runPreparedTaskSafely).mockImplementation(async (prepared) => ({
      prepared,
      result: "failure",
    }));
    vi.mocked(spawnRefresh).mockImplementation(() => {
      writeReady([other]);
      return true;
    });

    await runBatchMode({ project: "test", track: selectedTrack, loop: true, parallel: "3" });

    expect(spawnIndexBuild).toHaveBeenCalledOnce();
    expect(spawnRefresh).toHaveBeenCalledOnce();
    expect(vi.mocked(prepareSingleTask).mock.calls.map(([task]) => task)).toEqual([first]);
    expect(runPreparedTaskSafely).toHaveBeenCalledOnce();
    expect(process.exitCode).toBe(1);
  });

  it.each([true, false])(
    "rejects an unknown track before preparation (dry-run: %s)",
    async (dryRun) => {
      await expect(runBatchMode({ project: "test", track: "missing", dryRun })).rejects.toThrow(
        /Unknown schedule track: missing/,
      );
      expect(prepareSingleTask).not.toHaveBeenCalled();
      expect(runPreparedTaskSafely).not.toHaveBeenCalled();
    },
  );

  it("exits successfully when a known track has no Ready tasks", async () => {
    await runBatchMode({ project: "test", track: "empty", loop: true });

    expect(prepareSingleTask).not.toHaveBeenCalled();
    expect(output.join("")).toContain("no ready tasks");
    expect(process.exitCode).toBeUndefined();
  });

  it("preserves selection across tracks when --track is omitted", async () => {
    await runBatchMode({ project: "test", parallel: "3" });

    expect(vi.mocked(prepareSingleTask).mock.calls.map(([task]) => task)).toEqual([
      other,
      first,
      second,
    ]);
  });

  it.each([{ args: [] }, { args: ["--task", first.id] }, { args: ["--register", "PJR-AB12"] }])(
    "rejects --track without --auto ($args)",
    async ({ args }) => {
      const program = new Command();
      registerRunCommand(program.command("exec"));
      await program.parseAsync(["exec", "run", "--track", selectedTrack, ...args], {
        from: "user",
      });

      expect(output.join("")).toContain("--track requires --auto");
      expect(process.exitCode).toBe(1);
      expect(prepareSingleTask).not.toHaveBeenCalled();
    },
  );
});
