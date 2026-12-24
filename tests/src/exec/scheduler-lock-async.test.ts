import { existsSync, mkdtempSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  acquireSchedulerLock,
  acquireSchedulerLockAsync,
  integrationLockTiming,
  releaseSchedulerLock,
} from "../../../src/exec/events.js";

vi.mock("../../../src/exec/project.js", () => ({
  executionRootForProject: (path: string) => path,
}));
const roots: string[] = [];
afterEach(() => {
  vi.useRealTimers();
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("asynchronous scheduler lock", () => {
  it("lets the holder release the same lock while another task waits", async () => {
    vi.useFakeTimers();
    const root = mkdtempSync(join(tmpdir(), "scheduler-async-"));
    roots.push(root);
    const options = { actor: "first", lockTimeoutMs: 1000, lockStaleMs: 300000 };
    const first = acquireSchedulerLock(root, options);
    let acquired = false;
    const second = acquireSchedulerLockAsync(root, { ...options, actor: "second" }).then((lock) => {
      acquired = true;
      return lock;
    });
    await vi.advanceTimersByTimeAsync(100);
    expect(acquired).toBe(false);
    expect(existsSync(first.lockDir)).toBe(true);
    releaseSchedulerLock(first);
    await vi.advanceTimersByTimeAsync(100);
    const next = await second;
    expect(next.lockDir).toBe(first.lockDir);
    releaseSchedulerLock(next);
    expect(existsSync(first.lockDir)).toBe(false);
  });

  it("preserves the holder and timeout error when the lock stays occupied", async () => {
    vi.useFakeTimers();
    const root = mkdtempSync(join(tmpdir(), "scheduler-async-"));
    roots.push(root);
    const first = acquireSchedulerLock(root, {
      actor: "holder",
      lockTimeoutMs: 100,
      lockStaleMs: 300000,
    });
    const second = acquireSchedulerLockAsync(root, {
      actor: "waiter",
      lockTimeoutMs: 100,
      lockStaleMs: 300000,
    });
    const rejected = expect(second).rejects.toThrow(
      "Failed to acquire scheduler lock within 100 ms",
    );
    await vi.advanceTimersByTimeAsync(200);
    await rejected;
    expect(existsSync(first.lockDir)).toBe(true);
    releaseSchedulerLock(first);
  });

  it("reports the owner periodically while it waits for a long integration", async () => {
    vi.useFakeTimers();
    const root = mkdtempSync(join(tmpdir(), "scheduler-async-"));
    roots.push(root);
    const written: string[] = [];
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
      // 言語を引くときの設定の警告（隣のリポジトリが無い CI など）は数えない。
      if (String(chunk).includes("scheduler.lock")) written.push(String(chunk));
      return true;
    });
    const first = acquireSchedulerLock(root, { actor: "merge", ...integrationLockTiming() });
    // 持ち主の heartbeat は別の process で実時間を書き、偽の時計より古い時刻へ戻しうる。
    // 終わるのを待ってから、下の utimesSync で heartbeat の代わりをする。
    const heartbeatExited = new Promise((resolve) => first.heartbeat.once("exit", resolve));
    first.heartbeat.kill("SIGKILL");
    await heartbeatExited;
    const second = acquireSchedulerLockAsync(root, { actor: "next", ...integrationLockTiming() });
    for (let elapsed = 0; elapsed < 70_000; elapsed += 10_000) {
      const now = new Date();
      utimesSync(first.lockDir, now, now);
      await vi.advanceTimersByTimeAsync(10_000);
    }
    releaseSchedulerLock(first);
    await vi.advanceTimersByTimeAsync(200);
    releaseSchedulerLock(await second);
    stderr.mockRestore();

    expect(written).toHaveLength(2);
    expect(written[0]).toContain("30s");
    expect(written[0]).toContain("40m");
    expect(written[0]).toContain("merge");
  });
});
