import { mkdirSync, mkdtempSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LOCK_HEARTBEAT_MS,
  readLockOwner,
  releaseLock,
  tryCreateLock,
  tryRemoveStaleLock,
  type LockHandle,
} from "../../../src/shared/cross-process-lock.js";

// PJR-JQYA: 生きている持ち主のロックを、heartbeat の一時的な失敗や端末の sleep で失わない。
let root: string;
let lockDir: string;
let handle: LockHandle | undefined;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-lock-heartbeat-"));
  lockDir = join(root, "test.lock");
});

afterEach(() => {
  vi.useRealTimers();
  if (handle) releaseLock(handle);
  handle = undefined;
  rmSync(root, { recursive: true, force: true });
});

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const exited = (lock: LockHandle): Promise<void> =>
  new Promise((resolve) => {
    if (lock.heartbeat.exitCode !== null) resolve();
    else lock.heartbeat.once("exit", () => resolve());
  });

function setAge(ageMs: number): void {
  const past = new Date(Date.now() - ageMs);
  utimesSync(lockDir, past, past);
}

async function waitForHeartbeat(): Promise<void> {
  setAge(60_000);
  await vi.waitFor(() => expect(Date.now() - statSync(lockDir).mtimeMs).toBeLessThan(30_000), {
    timeout: 10_000,
    interval: 50,
  });
}

describe("lock heartbeat", () => {
  it("keeps refreshing the lock after a temporary failure", async () => {
    handle = tryCreateLock(lockDir, { actor: "owner" }, 50)!;
    await waitForHeartbeat();
    const owner = readLockOwner(lockDir);

    writeFileSync(join(lockDir, "owner.json"), "{");
    await pause(500);
    writeFileSync(join(lockDir, "owner.json"), JSON.stringify(owner));

    await waitForHeartbeat();
  });

  it("ends when another owner took the lock", async () => {
    handle = tryCreateLock(lockDir, { actor: "owner" }, 50)!;
    await waitForHeartbeat();

    writeFileSync(
      join(lockDir, "owner.json"),
      JSON.stringify({ actor: "next", pid: 1, token: "next-token" }),
    );

    await exited(handle);
    expect(readLockOwner(lockDir)?.actor).toBe("next");
  });

  it("ends when the lock disappeared", async () => {
    handle = tryCreateLock(lockDir, { actor: "owner" }, 50)!;
    await waitForHeartbeat();

    rmSync(lockDir, { recursive: true, force: true });

    await exited(handle);
  });
});

describe("takeover after a sleep of the machine", () => {
  const writeForeignLock = (): void => {
    mkdirSync(lockDir);
    writeFileSync(
      join(lockDir, "owner.json"),
      JSON.stringify({ actor: "other", pid: 2_147_483_646, token: "other-token" }),
    );
  };

  it("gives the owner time to refresh the lock before taking it over", () => {
    writeForeignLock();
    const start = Date.now();
    vi.useFakeTimers({ toFake: ["Date"], now: start });
    expect(tryRemoveStaleLock(lockDir)).toBe(false);

    // 待つ側が先に起き、持ち主の heartbeat はまだ動いていない。
    vi.setSystemTime(start + 3_600_000);
    expect(tryRemoveStaleLock(lockDir)).toBe(false);

    vi.setSystemTime(start + 3_600_000 + LOCK_HEARTBEAT_MS);
    setAge(0);
    vi.setSystemTime(start + 3_600_000 + LOCK_HEARTBEAT_MS * 3);
    expect(tryRemoveStaleLock(lockDir)).toBe(false);
    expect(readLockOwner(lockDir)?.actor).toBe("other");
  });

  it("takes the lock over when the owner does not come back", () => {
    writeForeignLock();
    const start = Date.now();
    vi.useFakeTimers({ toFake: ["Date"], now: start });
    expect(tryRemoveStaleLock(lockDir)).toBe(false);
    vi.setSystemTime(start + 3_600_000);
    expect(tryRemoveStaleLock(lockDir)).toBe(false);

    vi.setSystemTime(start + 3_600_000 + LOCK_HEARTBEAT_MS * 2);

    expect(tryRemoveStaleLock(lockDir)).toBe(true);
  });

  it("takes over a crashed owner's lock without delay while polling continues", () => {
    writeForeignLock();
    const start = Date.now();
    vi.useFakeTimers({ toFake: ["Date"], now: start });
    for (let elapsed = 0; elapsed < 30_000; elapsed += 1_000) {
      vi.setSystemTime(start + elapsed);
      expect(tryRemoveStaleLock(lockDir)).toBe(false);
    }

    vi.setSystemTime(start + 31_000);

    expect(tryRemoveStaleLock(lockDir)).toBe(true);
  });
});
