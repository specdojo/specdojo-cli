import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ProviderConcurrencyGate } from "../../../src/exec/agent-config.js";
import { EXEC_STOP_EXIT_CODE } from "../../../src/exec/stop-request.js";
import {
  appendQueueSteps,
  createQueueRecord,
  formatQueueSummary,
  loadQueueRecord,
  parseQueueRecord,
  queueLockPath,
  queueRecordPath,
  queueStepLaneLabel,
  removeQueueStep,
  runQueue,
  writeQueueRecord,
  type QueueStepInput,
} from "../../../src/exec/queue.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});
const step = (lane: string): QueueStepInput => ({
  lane,
  spec: "exec run --register PJR-AAAA",
  onFailure: "stop",
});
function fixture(onLaneFailure: "stop" | "continue" = "stop") {
  const root = mkdtempSync(join(tmpdir(), "specdojo-lanes-"));
  roots.push(root);
  const path = queueRecordPath(root, "lanes");
  writeQueueRecord(
    path,
    createQueueRecord({
      queueId: "lanes",
      projectId: "p",
      parallel: 2,
      onLaneFailure,
      steps: [step("a"), step("a"), step("b"), step("b")],
    }),
  );
  return {
    path,
    root,
    run: (execute: Parameters<typeof runQueue>[0]["execute"], maxParallel?: number) =>
      runQueue({
        recordPath: path,
        lockDir: queueLockPath(root, "lanes"),
        execute,
        maxParallel,
        log: () => undefined,
      }),
  };
}
const ok = { exitCode: 0, summary: "ok" };
const tick = () => new Promise((resolve) => setTimeout(resolve, 10));

describe("queue lanes", () => {
  it("resolves defaults per lane with per-step and per-repository overrides", () => {
    const record = createQueueRecord({
      queueId: "q",
      projectId: "p",
      lanes: {
        a: {
          defaults: [
            "--executor-by",
            "editor",
            "--reporter-by",
            "reporter",
            "--fallback-executor-by",
            "backup",
            "--fallback-reporter-by",
            "report-backup",
            "--on-rate-limit",
            "fallback",
            "--integration-branch",
            "cli=topic",
            "--integration-branch",
            "web=other",
          ],
        },
      },
      steps: [
        {
          ...step("a"),
          spec: "exec run --register PJR-AAAA --executor-by=custom --integration-branch=cli=custom",
        },
        step("b"),
        { spec: "grade run", lane: "a", onFailure: "stop" },
      ],
    });
    expect(record.steps[0].argv).toEqual(
      expect.arrayContaining([
        "--executor-by=custom",
        "--reporter-by",
        "reporter",
        "--fallback-executor-by",
        "backup",
        "--fallback-reporter-by",
        "report-backup",
        "--on-rate-limit",
        "fallback",
        "--integration-branch=cli=custom",
        "web=other",
      ]),
    );
    expect(record.steps[0].argv).not.toContain("editor");
    expect(record.steps[0].argv).not.toContain("cli=topic");
    expect(record.steps[1].argv).not.toContain("--executor-by");
    expect(record.steps[2].argv).not.toContain("--reporter-by");
  });

  it("skips lane defaults that the step cannot take", () => {
    const record = createQueueRecord({
      queueId: "q",
      projectId: "p",
      lanes: {
        a: { defaults: ["--executor-by", "editor", "--integration-branch", "cli=topic"] },
      },
      steps: [
        step("a"),
        { ...step("a"), spec: "exec run --task T-1" },
        { ...step("a"), spec: "exec run --register PJR-AAAA --by solo" },
        { ...step("a"), spec: "exec run --register PJR-AAAA --in-place" },
        step("b"),
      ],
    });
    const [register, schedule, single, inPlace, otherLane] = record.steps.map(
      (entry) => entry.argv,
    );
    // Integration targets need worktree mode, also when the project default is in-place.
    expect(register).toEqual(expect.arrayContaining(["cli=topic", "--worktree"]));
    expect(schedule).toContain("editor");
    expect(schedule).not.toContain("--integration-branch");
    expect(schedule).not.toContain("--worktree");
    expect(single).not.toContain("--executor-by");
    expect(inPlace).not.toContain("--worktree");
    expect(otherLane).not.toContain("--worktree");
  });

  it("starts a step appended to an idle lane while another lane is still running", async () => {
    const { path, run } = fixture();
    for (const index of [2, 3, 4]) await removeQueueStep(path, index);
    let release!: () => void;
    const appendedStarted = new Promise<void>((resolve) => (release = resolve));
    const record = await run(async (entry) => {
      if (entry.index === 1) {
        // Step 1 ends only after the appended step has started.
        await appendQueueSteps(path, [step("c")]);
        await appendedStarted;
      } else release();
      return ok;
    });
    expect(record.steps[4].status).toBe("succeeded");
    expect(record.state).toBe("succeeded");
  });

  it("labels steps with their lane only when the queue uses two or more lanes", () => {
    const labels = (...lanes: string[]) => {
      const steps = lanes.map(step);
      const record = createQueueRecord({ queueId: "q", projectId: "p", steps });
      delete record.steps[0].lane;
      return record.steps.map((entry) => queueStepLaneLabel(record, entry));
    };
    expect(labels("default", "default")).toEqual(["", ""]);
    expect(labels("default", "b")).toEqual(["[default] ", "[b] "]);
  });

  it("bounds concurrency and keeps each lane ordered", async () => {
    const { run } = fixture();
    const events: string[] = [];
    const lanes = new Set<string>();
    let peak = 0;
    const record = await run(async (entry) => {
      expect(lanes.has(entry.lane!)).toBe(false);
      lanes.add(entry.lane!);
      peak = Math.max(peak, lanes.size);
      events.push(`start ${entry.index}`);
      await tick();
      events.push(`end ${entry.index}`);
      lanes.delete(entry.lane!);
      return ok;
    });
    expect(peak).toBe(2);
    expect(events.indexOf("end 1")).toBeLessThan(events.indexOf("start 2"));
    expect(events.indexOf("end 3")).toBeLessThan(events.indexOf("start 4"));
    expect(record.state).toBe("succeeded");
  });

  it("honors the existing project slot cap below the requested lane count", async () => {
    const { run } = fixture();
    let active = 0;
    let peak = 0;
    await run(async () => {
      peak = Math.max(peak, ++active);
      await tick();
      active--;
      return ok;
    }, 1);
    expect(peak).toBe(1);
  });

  it.each(["stop", "continue"] as const)(
    "applies %s across lanes and resumes only unfinished work",
    async (policy) => {
      const { run } = fixture(policy);
      const started: number[] = [];
      const stopped = await run(async (entry) => {
        started.push(entry.index);
        if (entry.index === 1) return { exitCode: 1, summary: "failed a" };
        await tick();
        return ok;
      });
      expect(stopped.state).toBe("stopped");
      expect(started).not.toContain(2);
      expect(started.includes(4)).toBe(policy === "continue");
      expect(stopped.steps.some((entry) => entry.status === "running")).toBe(false);
      started.length = 0;
      const resumed = await run(async (entry) => {
        started.push(entry.index);
        return ok;
      });
      expect(resumed.state).toBe("succeeded");
      expect(started).toContain(1);
      expect(started).toContain(2);
      expect(started).not.toContain(3);
      expect(started.includes(4)).toBe(policy === "stop");
    },
  );

  it.each([
    ["continue", "running"],
    ["stop", "stopped"],
  ] as const)(
    "under %s, shows the queue %s while another lane runs after a lane failure",
    async (policy, expected) => {
      const { path, root, run } = fixture(policy);
      let shown: string | undefined;
      const record = await run(async (entry) => {
        if (entry.index === 1) return { exitCode: 1, summary: "failed a" };
        if (entry.index === 3) {
          while (loadQueueRecord(path).steps[0].status !== "failed") await tick();
          shown = formatQueueSummary(loadQueueRecord(path), queueLockPath(root, "lanes"));
        }
        return ok;
      });
      const fields = shown!.split("\t");
      expect(fields[1]).toBe(expected);
      expect(fields).toContain("current=step 3: specdojo exec run --register PJR-AAAA --project p");
      expect(fields).toContain("stopped=step 1");
      // The state settles to `stopped` once no lane is left running.
      expect(record.state).toBe("stopped");
      expect(record.stopped_step).toBe(1);
      expect(record.steps[3].status).toBe(policy === "continue" ? "succeeded" : "pending");
    },
  );

  it("preserves concurrent appends and removes only pending steps while running", async () => {
    const { path, run } = fixture();
    const started: number[] = [];
    const record = await run(async (entry) => {
      started.push(entry.index);
      if (entry.index === 1) {
        await expect(removeQueueStep(path, 1)).rejects.toThrow(/not pending/);
        await Promise.all([
          appendQueueSteps(path, [step("a")]),
          appendQueueSteps(path, [step("c")]),
          removeQueueStep(path, 2),
        ]);
      }
      await tick();
      return ok;
    });
    expect(record.state).toBe("succeeded");
    expect(started.sort((a, b) => a - b)).toEqual([1, 3, 4, 5, 6]);
    expect(loadQueueRecord(path).steps[1].status).toBe("removed");
    await expect(appendQueueSteps(path, [step("d")])).rejects.toThrow(/already succeeded/);
    await expect(removeQueueStep(path, 5)).rejects.toThrow(/already succeeded/);
  });

  it("keeps a stop request open until every active lane has drained", async () => {
    let message: string | undefined;
    let drained = false;
    const finished: number[] = [];
    const { path } = fixture();
    // Use an independent queue path so stop hooks can be supplied directly.
    const record = await runQueue({
      recordPath: path,
      lockDir: `${path}.runner`,
      log: () => undefined,
      execute: async (entry) => {
        if (entry.index === 1) {
          message = "pause";
          return { exitCode: EXEC_STOP_EXIT_CODE, summary: "pause" };
        }
        await tick();
        expect(message).toBe("pause");
        expect(finished).toEqual([]);
        drained = true;
        return ok;
      },
      stop: {
        pending: () => message,
        finish: (index) => {
          expect(drained).toBe(true);
          finished.push(index);
          message = undefined;
        },
      },
    });
    expect(record.state).toBe("stopped");
    expect(finished).toHaveLength(1);
  });

  it("shares provider slots between lanes using independent gates", async () => {
    const { path, run } = fixture();
    const config = { providers: { codex: { max_concurrency: 1 } } };
    const gates = [
      new ProviderConcurrencyGate(config, `${path}.providers`, () => undefined),
      new ProviderConcurrencyGate(config, `${path}.providers`, () => undefined),
    ];
    let active = 0;
    let peak = 0;
    await run(async (entry) =>
      gates[entry.lane === "a" ? 0 : 1].run("codex", async () => {
        peak = Math.max(peak, ++active);
        await tick();
        active--;
        return ok;
      }),
    );
    expect(peak).toBe(1);
  });

  it("inherits lane defaults on append without changing reserved steps", async () => {
    const { path } = fixture();
    await appendQueueSteps(path, [step("a")], { a: { defaults: ["--executor-by", "first"] } });
    const record = await appendQueueSteps(path, [step("a")]);
    expect(record.steps[0].argv).not.toContain("first");
    expect(record.steps[4].argv).toContain("first");
    expect(record.steps[5].argv).toContain("first");
  });

  it("accepts old records and rejects invalid concurrency, defaults and duplicate indices", () => {
    const old = createQueueRecord({ queueId: "q", projectId: "p", steps: [step("a")] });
    delete old.steps[0].lane;
    expect(parseQueueRecord(old, "old")).toEqual(old);
    for (const parallel of [0, -1, 1.5, 33, "2"])
      expect(() => parseQueueRecord({ ...old, parallel }, "bad")).toThrow(/parallel/);
    expect(() =>
      parseQueueRecord({ ...old, lanes: { a: { defaults: ["--plan", "secret"] } } }, "bad"),
    ).toThrow(/defaults/);
    expect(() => parseQueueRecord({ ...old, steps: [old.steps[0], old.steps[0]] }, "bad")).toThrow(
      /indices/,
    );
  });
});
