import { closeSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cancelQueue,
  createQueueRecord,
  loadQueueRecord,
  queueLockPath,
  queueRecordPath,
  runQueue,
  writeQueueRecord,
} from "../../../src/exec/queue.js";
import type * as SharedFs from "../../../src/shared/fs.js";

const fsHooks = vi.hoisted(() => ({
  beforeWrite: undefined as undefined | (() => void),
}));
vi.mock("../../../src/shared/fs.js", async (importOriginal) => {
  const actual = await importOriginal<typeof SharedFs>();
  return {
    ...actual,
    writeJsonAtomic: (path: string, data: unknown) => {
      fsHooks.beforeWrite?.();
      actual.writeJsonAtomic(path, data);
    },
  };
});

// PJR-JQYA: runner の保存と `exec queue cancel` が重なっても、取り消しと記録を失わない。
let root: string;
let executionPath: string;
let recordPath: string;
let lockDir: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-queue-cancel-"));
  executionPath = join(root, "execution");
  recordPath = queueRecordPath(executionPath, "nightly");
  lockDir = queueLockPath(executionPath, "nightly");
  writeQueueRecord(recordPath, newRecord("2026-11-18T00:00:00.000Z"));
});

afterEach(() => {
  fsHooks.beforeWrite = undefined;
  rmSync(root, { recursive: true, force: true });
});

function newRecord(now: string) {
  return createQueueRecord({
    queueId: "nightly",
    projectId: "prj-0001",
    steps: [
      { spec: "grade run --kind rulebook", onFailure: "stop" },
      { spec: "post-integration build-dist", onFailure: "stop" },
    ],
    now,
  });
}

describe("exec queue cancel next to a running queue", () => {
  it("keeps a cancellation that arrives while the runner saves the record", async () => {
    const started: number[] = [];

    const record = await runQueue({
      recordPath,
      lockDir,
      execute: async (step) => {
        started.push(step.index);
        // 段の後の保存が、今の記録を読んだ後・書く前に取り消しが届く。
        fsHooks.beforeWrite = () => {
          fsHooks.beforeWrite = undefined;
          cancelQueue(recordPath, "user cancelled");
        };
        return { exitCode: 0, summary: "exit code 0" };
      },
      log: () => undefined,
    });

    expect(started).toEqual([1]);
    expect(record).toMatchObject({ state: "cancelled", reason: "user cancelled" });
    expect(loadQueueRecord(recordPath).steps[0]).toMatchObject({ status: "succeeded" });
  });

  it("keeps a cancellation that arrives while the queue stops at a failed step", async () => {
    await runQueue({
      recordPath,
      lockDir,
      execute: async () => {
        fsHooks.beforeWrite = () => {
          fsHooks.beforeWrite = undefined;
          cancelQueue(recordPath, "user cancelled");
        };
        return { exitCode: 1, summary: "exit code 1" };
      },
      log: () => undefined,
    });

    expect(loadQueueRecord(recordPath)).toMatchObject({
      state: "cancelled",
      reason: "user cancelled",
    });
  });

  // Windows は開いたままのファイルを置き換えられない（fs.test.ts が、閉じるまで待つことを確かめる）。
  const posixIt = it.skipIf(process.platform === "win32");
  posixIt("replaces the record instead of writing into the file a reader has open", () => {
    const before = readFileSync(recordPath, "utf8");
    const reader = openSync(recordPath, "r");
    try {
      writeQueueRecord(recordPath, { ...loadQueueRecord(recordPath), reason: "next" });

      // 同じファイルを上書きすると、読んでいる途中の側が書きかけの中身を読みうる。
      expect(readFileSync(reader, "utf8")).toBe(before);
    } finally {
      closeSync(reader);
    }
    expect(loadQueueRecord(recordPath).reason).toBe("next");
    expect(readdirSync(dirname(recordPath))).toEqual(["nightly.json"]);
  });

  it("does not apply an old cancellation to a new queue with the same id", () => {
    cancelQueue(recordPath, "user cancelled");
    rmSync(recordPath);
    writeQueueRecord(recordPath, newRecord("2026-11-19T00:00:00.000Z"));

    expect(loadQueueRecord(recordPath).state).toBe("pending");
  });
});
