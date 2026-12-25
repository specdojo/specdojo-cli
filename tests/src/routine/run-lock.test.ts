// PJR-GCW9: the routine run lock survives a long run, and a state write keeps other runs' records.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parseRoutineDoc } from "../../../src/routine/definition.js";
import {
  acquireRoutineLock,
  releaseRoutineLock,
  ROUTINE_LEGACY_LOCK_STALE_MS,
  writeRoutineStateEntry,
} from "../../../src/routine/routine.js";
import { readLockOwner, type LockHandle } from "../../../src/shared/cross-process-lock.js";
import { writeJson } from "../../../src/shared/fs.js";

const dirs: string[] = [];
const handles: LockHandle[] = [];

function lockPath(): string {
  const dir = mkdtempSync(join(tmpdir(), "specdojo-routine-lock-"));
  dirs.push(dir);
  return join(dir, ".locks", "routine-run.lock");
}

function age(path: string, ms: number): void {
  const at = new Date(Date.now() - ms);
  utimesSync(path, at, at);
}

afterEach(() => {
  for (const handle of handles.splice(0)) releaseRoutineLock(handle);
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("routine run lock (PJR-GCW9)", () => {
  it("records its owner and refuses a second run while the owner lives", () => {
    const lockDir = lockPath();
    handles.push(acquireRoutineLock(lockDir));

    expect(readLockOwner(lockDir)).toMatchObject({ actor: "routine-run", pid: process.pid });
    expect(() => acquireRoutineLock(lockDir)).toThrow(/Another routine run is in progress/);
  });

  it("keeps a lock created hours ago while the heartbeat of its owner refreshes it", async () => {
    const lockDir = lockPath();
    handles.push(acquireRoutineLock(lockDir, { heartbeatMs: 50 }));
    age(lockDir, 2 * ROUTINE_LEGACY_LOCK_STALE_MS);
    await new Promise((resolveWait) => setTimeout(resolveWait, 1_500));

    expect(() => acquireRoutineLock(lockDir)).toThrow(/Another routine run is in progress/);
  });

  it("takes over the lock of an owner that stopped, and releases only its own lock", () => {
    const lockDir = lockPath();
    const crashed = acquireRoutineLock(lockDir);
    // The owner stopped without releasing: its heartbeat is gone and the lock is no longer fresh.
    crashed.heartbeat.kill();
    age(lockDir, 60_000);

    const next = acquireRoutineLock(lockDir);
    handles.push(next);
    expect(readLockOwner(lockDir)?.token).toBe(next.token);
    releaseRoutineLock(crashed);
    expect(existsSync(lockDir)).toBe(true);
  });

  it("applies the former one hour limit to a lock written by an older version", () => {
    const lockDir = lockPath();
    mkdirSync(lockDir, { recursive: true });
    age(lockDir, ROUTINE_LEGACY_LOCK_STALE_MS - 60_000);
    expect(() => acquireRoutineLock(lockDir)).toThrow(/Another routine run is in progress/);

    age(lockDir, ROUTINE_LEGACY_LOCK_STALE_MS + 60_000);
    handles.push(acquireRoutineLock(lockDir));
    expect(readLockOwner(lockDir)?.pid).toBe(process.pid);
  });
});

describe("routine state write (PJR-GCW9)", () => {
  it("writes one routine and keeps the records another run wrote since the state was read", () => {
    const stateDirectory = mkdtempSync(join(tmpdir(), "specdojo-routine-state-"));
    dirs.push(stateDirectory);
    const paths = { stateDirectory, statePath: join(stateDirectory, "routine-state.json") };
    const mine = { last_run: "2026-12-26T01:00:00Z", last_result: "running" as const };
    const other = { last_run: "2026-12-26T02:00:00Z", last_result: "success" as const };
    // Read at startup, before another run recorded rtn-b.
    const state = { routines: { "rtn-a": mine } };
    writeJson(paths.statePath, { routines: { "rtn-a": mine, "rtn-b": other } });

    const done = { ...mine, last_result: "success" as const };
    writeRoutineStateEntry(paths, state, "rtn-a", done);

    const expected = { routines: { "rtn-a": done, "rtn-b": other } };
    expect(JSON.parse(readFileSync(paths.statePath, "utf8"))).toEqual(expected);
    expect(state).toEqual(expected);
  });
});

describe("routine file keys (PJR-GCW9)", () => {
  const base = { id: "rtn-x", interval: "1d", action: { kind: "job", job: "job-x" } };

  it("rejects the unknown keys that routine.schema.yaml forbids", () => {
    expect(
      parseRoutineDoc({ ...base, polcy: { missed_run: "skip" } }, "rtn-x.yaml").errors,
    ).toEqual(["rtn-x.yaml: routine file has unknown key(s): polcy"]);
    expect(
      parseRoutineDoc({ ...base, policy: { missed_runs: "skip" } }, "rtn-x.yaml").errors,
    ).toEqual(["rtn-x.yaml: policy has unknown key(s): missed_runs"]);
    const trigger = { cron: "0 9 * * *", timezone: "UTC", tz: "UTC" };
    expect(
      parseRoutineDoc({ id: "rtn-x", action: base.action, trigger }, "rtn-x.yaml").errors,
    ).toEqual(["rtn-x.yaml: trigger has unknown key(s): tz"]);
  });

  it("accepts every key of the schema", () => {
    const policy = { missed_run: "all", overlap: "skip", lease: false, lease_ttl: "2h" };
    const doc = { ...base, name: "n", description: "d", enabled: true, policy };
    expect(parseRoutineDoc(doc, "rtn-x.yaml").errors).toEqual([]);
  });
});
