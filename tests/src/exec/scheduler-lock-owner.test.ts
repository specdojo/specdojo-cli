import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  acquireSchedulerLock,
  acquireSchedulerLockAsync,
  releaseSchedulerLock,
  schedulerLockPath,
} from "../../../src/exec/events.js";
import { readLockOwner, tryRemoveStaleLock } from "../../../src/shared/cross-process-lock.js";

vi.mock("../../../src/exec/project.js", () => ({
  executionRootForProject: (path: string) => path,
}));

// PJR-93PN: 統合のロックを、生きている持ち主から取り上げない。
let root: string;
let lockDir: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "scheduler-owner-"));
  lockDir = schedulerLockPath(root);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function ageLock(ageMs: number): void {
  const past = new Date(Date.now() - ageMs);
  utimesSync(lockDir, past, past);
}

function writeLock(owner: Record<string, unknown>): void {
  mkdirSync(lockDir, { recursive: true });
  writeFileSync(join(lockDir, "owner.json"), JSON.stringify(owner));
}

const options = { actor: "waiter", lockTimeoutMs: 300, lockStaleMs: 300_000 };

describe("scheduler lock ownership", () => {
  it("keeps a lock held longer than the stale threshold while its owner is alive", async () => {
    const lock = acquireSchedulerLock(root, { ...options, actor: "merge" });
    try {
      // 長い hook の途中で、作った時刻が 5 分より前になった状態。heartbeat が時刻を進める。
      ageLock(400_000);
      await vi.waitFor(() => expect(Date.now() - statSync(lockDir).mtimeMs).toBeLessThan(30_000), {
        timeout: 10_000,
        interval: 200,
      });
      await expect(acquireSchedulerLockAsync(root, options)).rejects.toThrow(/Owner: .*"merge"/s);
    } finally {
      releaseSchedulerLock(lock);
    }
    expect(existsSync(lockDir)).toBe(false);
  });

  it("does not take a live lock even when the stale threshold is shorter than the heartbeat", async () => {
    const lock = acquireSchedulerLock(root, { ...options, actor: "merge" });
    ageLock(4_000);

    await expect(acquireSchedulerLockAsync(root, { ...options, lockStaleMs: 1 })).rejects.toThrow(
      /Failed to acquire scheduler lock/,
    );
    releaseSchedulerLock(lock);
  });

  it("does not remove the lock of the next owner on release", () => {
    const lock = acquireSchedulerLock(root, { ...options, actor: "first" });
    rmSync(lockDir, { recursive: true });
    writeLock({ actor: "next", pid: 1, token: "next-token", acquired_at_utc: "" });

    releaseSchedulerLock(lock);

    expect(readLockOwner(lockDir)?.actor).toBe("next");
  });

  it("takes over a lock whose heartbeat stopped", () => {
    writeLock({ actor: "crashed", pid: 1, token: "crashed-token", acquired_at_utc: "" });
    ageLock(60_000);

    const lock = acquireSchedulerLock(root, { ...options, lockStaleMs: 30_000 });

    expect(readLockOwner(lockDir)?.actor).toBe("waiter");
    releaseSchedulerLock(lock);
  });

  it("waits five minutes before taking over a lock of a version without a heartbeat", () => {
    writeLock({ actor: "old version", pid: 1, acquired_at_utc: "" });
    ageLock(60_000);
    expect(() => acquireSchedulerLock(root, { ...options, lockStaleMs: 30_000 })).toThrow(
      /Failed to acquire scheduler lock/,
    );

    ageLock(301_000);
    releaseSchedulerLock(acquireSchedulerLock(root, { ...options, lockStaleMs: 30_000 }));
    expect(existsSync(lockDir)).toBe(false);
  });

  it("fails at once instead of blocking the thread of the process that holds the lock", () => {
    const lock = acquireSchedulerLock(root, { ...options, actor: "merge" });
    const startedAt = Date.now();

    expect(() => acquireSchedulerLock(root, { ...options, lockTimeoutMs: 5_000 })).toThrow(
      /this process already holds it/,
    );
    expect(Date.now() - startedAt).toBeLessThan(2_000);
    releaseSchedulerLock(lock);
  });

  it("lets only one process take over a stale lock at a time", () => {
    writeLock({ actor: "crashed", pid: 1, token: "crashed-token", acquired_at_utc: "" });
    ageLock(60_000);
    mkdirSync(`${lockDir}.takeover`);

    expect(tryRemoveStaleLock(lockDir)).toBe(false);
    expect(existsSync(lockDir)).toBe(true);

    rmSync(`${lockDir}.takeover`, { recursive: true });
    expect(tryRemoveStaleLock(lockDir)).toBe(true);
    expect(existsSync(`${lockDir}.takeover`)).toBe(false);
  });
});
