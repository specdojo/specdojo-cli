import { describe, expect, it } from "vitest";
import { parseRoutineDoc, type RoutineDoc } from "../../../src/routine/definition.js";
import {
  DEFAULT_ROUTINE_LEASE_TTL,
  routineLeaseSlot,
  routineLeaseTtlMs,
} from "../../../src/routine/sync.js";
import { isPushRaceRejection } from "../../../src/shared/register-branch.js";

const action = { kind: "job" as const, job: "job-x" };

describe("routine occurrence lease (PJR-XZZM)", () => {
  it("names a cron occurrence by its scheduled time and a manual run by the latest one", () => {
    const doc: RoutineDoc = {
      id: "rtn-x",
      trigger: { cron: "0 19 * * *", timezone: "UTC" },
      action,
    };
    expect(routineLeaseSlot(doc, new Date("2026-12-11T19:00:00Z"), false)).toBe(
      "2026-12-11T19:00:00Z",
    );
    expect(routineLeaseSlot(doc, new Date("2026-12-12T03:21:40Z"), true)).toBe(
      "2026-12-11T19:00:00Z",
    );
  });

  it("names an interval occurrence by the start of its window, the same on every machine", () => {
    const doc: RoutineDoc = { id: "rtn-x", interval: "30m", action };
    expect(routineLeaseSlot(doc, new Date("2026-12-11T10:44:59Z"), false)).toBe(
      "2026-12-11T10:30:00Z",
    );
    expect(routineLeaseSlot(doc, new Date("2026-12-11T10:30:00Z"), true)).toBe(
      "2026-12-11T10:30:00Z",
    );
  });

  it("uses policy.lease_ttl and falls back to the default", () => {
    expect(DEFAULT_ROUTINE_LEASE_TTL).toBe("6h");
    expect(routineLeaseTtlMs({ id: "rtn-x", interval: "1d", action })).toBe(6 * 3_600_000);
    expect(
      routineLeaseTtlMs({ id: "rtn-x", interval: "1d", policy: { lease_ttl: "90m" }, action }),
    ).toBe(90 * 60_000);
  });

  it("validates policy.lease_ttl in the routine file", () => {
    const base = { id: "rtn-x", interval: "1d", action };
    expect(
      parseRoutineDoc({ ...base, policy: { lease_ttl: "2h" } }, "rtn-x.yaml").doc?.policy,
    ).toEqual({ lease_ttl: "2h" });
    expect(
      parseRoutineDoc({ ...base, policy: { lease_ttl: "soon" } }, "rtn-x.yaml").errors,
    ).toEqual(["rtn-x.yaml: policy.lease_ttl must be <positive integer><unit> with unit m|h|d|w"]);
  });

  it("defaults to leases and accepts only a boolean policy.lease", () => {
    const base = { id: "rtn-x", interval: "1d", action };
    expect(parseRoutineDoc(base, "rtn-x.yaml").doc?.policy?.lease).toBeUndefined();
    for (const lease of [true, false]) {
      expect(parseRoutineDoc({ ...base, policy: { lease } }, "rtn-x.yaml").doc?.policy?.lease).toBe(
        lease,
      );
    }
    expect(parseRoutineDoc({ ...base, policy: { lease: "false" } }, "rtn-x.yaml").errors).toContain(
      "rtn-x.yaml: policy.lease must be a boolean",
    );
  });

  it("treats both a moved remote and a raced ref update as a lost push", () => {
    expect(isPushRaceRejection("!\tHEAD:refs/heads/b\t[rejected] (fetch first)")).toBe(true);
    expect(isPushRaceRejection("!\tHEAD:refs/heads/b\t[rejected] (non-fast-forward)")).toBe(true);
    expect(
      isPushRaceRejection("!\tHEAD:refs/heads/b\t[remote rejected] (incorrect old value provided)"),
    ).toBe(true);
    expect(
      isPushRaceRejection(
        "!\tHEAD:refs/heads/b\t[remote rejected] (cannot lock ref 'refs/heads/b')",
      ),
    ).toBe(true);
    expect(isPushRaceRejection("fatal: Could not read from remote repository.")).toBe(false);
    expect(
      isPushRaceRejection("!\tHEAD:refs/heads/b\t[remote rejected] (pre-receive hook declined)"),
    ).toBe(false);
  });
});
