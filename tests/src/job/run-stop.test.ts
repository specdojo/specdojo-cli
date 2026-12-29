import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { recordJobRunStop } from "../../../src/job/job.js";

const roots: string[] = [];

afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop()!, { recursive: true, force: true });
});

const STOP =
  "agent-git-state-write: Git state changes detected; fields=local-config; " +
  "agent must not change Git state";

function runRecord(attempts: unknown[]): string {
  const root = mkdtempSync(join(tmpdir(), "specdojo-job-run-stop-"));
  roots.push(root);
  const path = join(root, "job-run.json");
  writeFileSync(
    path,
    `${JSON.stringify({ version: 1, run_id: "job-sample", updated_at: "2026-12-01T00:00:00.000Z", attempts }, null, 2)}\n`,
    "utf8",
  );
  return path;
}

function lastAttempt(path: string): { status?: string; reason?: string } {
  const record = JSON.parse(readFileSync(path, "utf8")) as {
    attempts: { status?: string; reason?: string }[];
  };
  return record.attempts.at(-1)!;
}

describe("recordJobRunStop", () => {
  it("keeps why the parent stopped in the last attempt of the run record", () => {
    const path = runRecord([
      { attempt: 1, started_at: "2026-12-01T00:00:00.000Z", status: "failed", reason: "first" },
      { attempt: 2, started_at: "2026-12-01T00:10:00.000Z", status: "succeeded" },
    ]);

    expect(recordJobRunStop(path, STOP, new Date("2026-12-02T00:00:00.000Z"))).toBe(true);

    const record = JSON.parse(readFileSync(path, "utf8")) as {
      updated_at: string;
      attempts: { reason?: string }[];
    };
    expect(record.updated_at).toBe("2026-12-02T00:00:00.000Z");
    expect(record.attempts[0]?.reason).toBe("first");
    // The state the child recorded stays; only the reason is added.
    expect(lastAttempt(path)).toMatchObject({ status: "succeeded", reason: STOP });
  });

  it("adds to the reason the child recorded and does not repeat itself", () => {
    const path = runRecord([
      {
        attempt: 1,
        started_at: "2026-12-01T00:00:00.000Z",
        status: "failed",
        reason: "command failed",
      },
    ]);

    expect(recordJobRunStop(path, STOP)).toBe(true);
    expect(recordJobRunStop(path, STOP)).toBe(true);

    expect(lastAttempt(path).reason).toBe(`command failed; ${STOP}`);
  });

  it("returns false without throwing when there is no record to write to", () => {
    expect(recordJobRunStop(join(tmpdir(), "specdojo-missing", "job-run.json"), STOP)).toBe(false);
    const empty = runRecord([]);
    const before = readFileSync(empty, "utf8");
    expect(recordJobRunStop(empty, STOP)).toBe(false);
    expect(readFileSync(empty, "utf8")).toBe(before);
  });
});
