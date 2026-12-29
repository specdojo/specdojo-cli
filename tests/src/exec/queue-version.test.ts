import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LockHandle } from "../../../src/shared/cross-process-lock.js";
import { writeActiveQueueSummary } from "../../../src/exec/queue-command.js";
import {
  appendQueueSteps,
  cancelQueue,
  createQueueRecord,
  listQueueRecords,
  parseQueueRecord,
  queueLockPath,
  queueRecordPath,
  removeQueueStep,
  runQueue,
} from "../../../src/exec/queue.js";

const roots: string[] = [];

afterEach(() => {
  vi.restoreAllMocks();
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

/** Write the raw JSON of a record, as another version of the CLI would have left it. */
function writeRaw(record: unknown): { executionPath: string; path: string } {
  const executionPath = mkdtempSync(join(tmpdir(), "specdojo-queue-version-"));
  roots.push(executionPath);
  const path = queueRecordPath(executionPath, "nightly");
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(record));
  return { executionPath, path };
}

function run(executionPath: string, path: string) {
  const execute = vi.fn(async () => ({ exitCode: 0, summary: "exit code 0" }));
  const acquire = vi.fn(
    (lockDir: string): LockHandle =>
      ({ lockDir, token: "test", heartbeat: { kill: () => true } }) as unknown as LockHandle,
  );
  const result = runQueue({
    recordPath: path,
    lockDir: queueLockPath(executionPath, "nightly"),
    execute,
    acquire,
    release: () => undefined,
    log: () => undefined,
  });
  return { execute, acquire, result };
}

const step = (index: number, status = "pending") => ({
  index,
  kind: "exec-run",
  argv: ["exec", "run", "--auto", "--project", "p"],
  on_failure: "stop",
  status,
});

/** A version 1 record from before lanes were added. */
const oldRecord = {
  version: 1,
  queue_id: "nightly",
  project_id: "p",
  created_at: "2026-11-18T00:00:00.000Z",
  updated_at: "2026-11-18T00:00:00.000Z",
  state: "pending",
  steps: [step(1), step(2)],
};

const NEWER =
  /newer than this specdojo CLI: .*nightly\.json \(record version 2, supported version 1\); update the specdojo CLI/;

describe("queue record version", () => {
  it("does not run or change a record of a newer version", async () => {
    // Only the version is known; the rest of a newer record may have any shape.
    const { executionPath, path } = writeRaw({ version: 2, plan: [] });
    const before = readFileSync(path, "utf8");

    const { execute, acquire, result } = run(executionPath, path);

    await expect(result).rejects.toThrow(NEWER);
    expect(acquire).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
    await expect(
      appendQueueSteps(path, [{ spec: "exec run --auto", onFailure: "stop" }]),
    ).rejects.toThrow(NEWER);
    await expect(removeQueueStep(path, 1)).rejects.toThrow(NEWER);
    expect(() => cancelQueue(path, "stop")).toThrow(NEWER);
    expect(readFileSync(path, "utf8")).toBe(before);
  });

  it("refuses a newer version even when the rest looks like version 1", async () => {
    const { executionPath, path } = writeRaw({ ...oldRecord, version: 2 });
    const { execute, result } = run(executionPath, path);

    await expect(result).rejects.toThrow(NEWER);
    expect(execute).not.toHaveBeenCalled();
  });

  it("reports a newer record in the queue list and in the exec status summary", () => {
    const { executionPath } = writeRaw({ ...oldRecord, version: 2 });
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

    expect(listQueueRecords(executionPath)).toEqual({
      records: [],
      errors: [expect.stringMatching(NEWER)],
    });
    writeActiveQueueSummary(executionPath);
    expect(stderr).toHaveBeenCalledWith(expect.stringMatching(NEWER));
  });

  it("does not call a missing or malformed version newer", () => {
    for (const version of [undefined, null, 0, 1.5, "2"])
      expect(() => parseQueueRecord({ ...oldRecord, version }, "bad")).toThrow(
        /^Invalid queue record: bad$/,
      );
  });

  it("names an unknown value and suggests an update", () => {
    const hint = (value: string) => `(${value}; if a newer specdojo CLI wrote this queue, update`;
    expect(() => parseQueueRecord({ ...oldRecord, state: "paused" }, "q")).toThrow(
      hint('unknown state "paused"'),
    );
    expect(() => parseQueueRecord({ ...oldRecord, steps: [step(1, "skipped")] }, "q")).toThrow(
      hint('unknown step status "skipped"'),
    );
    expect(() =>
      parseQueueRecord({ ...oldRecord, steps: [{ ...step(1), kind: "notify" }] }, "q"),
    ).toThrow(hint('unknown step kind "notify"'));
    expect(() =>
      parseQueueRecord({ ...oldRecord, steps: [{ ...step(1), on_failure: "retry" }] }, "q"),
    ).toThrow(hint('unknown step on_failure "retry"'));
  });
});

describe("version 1 queue records", () => {
  it("runs a record from before lanes and keeps its version and unknown keys", async () => {
    const { executionPath, path } = writeRaw({ ...oldRecord, note: "kept" });
    const { execute, result } = run(executionPath, path);

    await expect(result).resolves.toMatchObject({ state: "succeeded" });
    expect(execute).toHaveBeenCalledTimes(2);
    expect(JSON.parse(readFileSync(path, "utf8"))).toMatchObject({ version: 1, note: "kept" });
  });

  it("runs a record with lanes and a removed step without raising its version", async () => {
    const { executionPath, path } = writeRaw({
      ...oldRecord,
      parallel: 2,
      on_lane_failure: "continue",
      lanes: { docs: { defaults: ["--executor-by", "editor"] } },
      steps: [{ ...step(1), lane: "docs" }, step(2, "removed"), step(3)],
    });
    const { execute, result } = run(executionPath, path);

    await expect(result).resolves.toMatchObject({ version: 1, state: "succeeded" });
    expect(execute).toHaveBeenCalledTimes(2);
    expect(JSON.parse(readFileSync(path, "utf8"))).toMatchObject({ version: 1 });
  });

  it("appends to an existing record without raising its version", async () => {
    const { path } = writeRaw(oldRecord);

    await appendQueueSteps(path, [{ spec: "exec run --auto", onFailure: "stop" }]);

    const saved = JSON.parse(readFileSync(path, "utf8"));
    expect(saved.version).toBe(1);
    expect(saved.steps).toHaveLength(3);
  });

  it("writes new records as version 1", () => {
    expect(
      createQueueRecord({
        queueId: "nightly",
        projectId: "p",
        steps: [{ spec: "exec run --auto", onFailure: "stop" }],
      }).version,
    ).toBe(1);
  });
});
