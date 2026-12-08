import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  checkExecEventRecord,
  listLegacyEventReadings,
  validateExecEventRecords,
} from "../../../src/exec/event-records.js";
import { eventOrderName } from "../../../src/exec/event-paths.js";
import type { ExecEventV1 } from "../../../src/exec/types.js";

const EVENTS = "execution/exec/events";
const claim = {
  v: 1,
  ts: "2026-12-01T16:54:39Z",
  type: "claim",
  task_id: "T-A-doc-010",
  by: "opus-executor",
  msg: "auto-run",
  meta: {
    claim_owner: "",
    planned_owner: "BA",
    claim_run: { pid: 2135322, lock_token: "2135322-088584b36584c966" },
  },
};
const claimName = "20261201T165439Z_opus-executor_T-A-doc-010_claim_d76dd742.json";
const check = (name: string, event: unknown) =>
  checkExecEventRecord(`${EVENTS}/${name}`, JSON.stringify(event));
const checkIn = (relativePath: string, event: unknown) =>
  checkExecEventRecord(`${EVENTS}/${relativePath}`, JSON.stringify(event), relativePath);

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("checkExecEventRecord", () => {
  it("accepts an event whose file name follows its ts, by, task_id and type", () => {
    expect(check(claimName, claim)).toEqual([]);
  });

  it("accepts the legacy 4-hex random part and a collision suffix", () => {
    const name = "20261201T165439Z_opus-executor_T-A-doc-010_claim_d76d-1.json";

    expect(check(name, claim)).toEqual([]);
  });

  it("accepts unknown meta keys given with --meta and the string form of a flag", () => {
    const unblock = {
      ...claim,
      type: "unblock",
      by: "indie",
      meta: { take_over: "true", ticket: "PJR-0001" },
    };

    expect(check("20261201T165439Z_indie_T-A-doc-010_unblock_0011aabb.json", unblock)).toEqual([]);
  });

  it("slugs by and task_id in the expected file name", () => {
    const event = { ...claim, by: "a b", task_id: "PJR/X" };

    expect(check("20261201T165439Z_a-b_PJR_X_claim_0011aabb.json", event)).toEqual([]);
  });

  it("rejects a file name whose type differs from the event", () => {
    const issues = check("20261201T165439Z_opus-executor_T-A-doc-010_block_d76dd742.json", claim);

    expect(issues).toEqual([
      expect.objectContaining({
        reason: "event-filename",
        message: expect.stringContaining("exec/events/T-A-doc-010/20261201T165439Z-"),
      }),
    ]);
  });

  it("accepts an event in its task directory named by ts and an 8-hex random part", () => {
    expect(checkIn("T-A-doc-010/20261201T165439Z-d76dd742.json", claim)).toEqual([]);
    expect(checkIn("T-A-doc-010/20261201T165439Z-d76dd742-2.json", claim)).toEqual([]);
  });

  it("accepts a moved legacy event that keeps its 4-hex random part", () => {
    expect(checkIn("T-A-doc-010/20261201T165439Z-d76d.json", claim)).toEqual([]);
  });

  it.each([
    ["another task directory", "T-B-doc-010/20261201T165439Z-d76dd742.json"],
    ["another second", "T-A-doc-010/20261201T165440Z-d76dd742.json"],
    ["a legacy name in the task directory", `T-A-doc-010/${claimName}`],
    ["a task-directory name directly below events", "20261201T165439Z-d76dd742.json"],
    ["a nested directory", "T-A-doc-010/x/20261201T165439Z-d76dd742.json"],
  ])("rejects %s", (_label, relativePath) => {
    expect(checkIn(relativePath, claim).map((issue) => issue.reason)).toEqual(["event-filename"]);
  });

  it("rejects a random part that is neither 8 nor 4 hex digits", () => {
    const issues = check("20261201T165439Z_opus-executor_T-A-doc-010_claim_d76dd7.json", claim);

    expect(issues.map((issue) => issue.reason)).toEqual(["event-filename"]);
  });

  it.each([
    ["a newer version", { ...claim, v: 2 }, "/v must be equal to constant"],
    ["a missing msg", { ...claim, msg: undefined }, "must have required property 'msg'"],
    ["an unknown top-level key", { ...claim, extra: 1 }, "must NOT have additional properties"],
    ["an unknown type", { ...claim, type: "pause" }, "/type must be equal to one of"],
    ["a blank actor", { ...claim, by: " " }, "/by must match pattern"],
    ["milliseconds in ts", { ...claim, ts: "2026-12-01T16:54:39.000Z" }, "/ts must match"],
    [
      "a claim_run without a lock token",
      { ...claim, meta: { claim_run: { pid: 1 } } },
      "/meta/claim_run must have required property 'lock_token'",
    ],
  ])("rejects %s with the failing schema path", (_label, event, message) => {
    const issues = check(claimName, event);

    expect(issues).toEqual([
      expect.objectContaining({
        path: `${EVENTS}/${claimName}`,
        reason: "invalid-event",
        message: expect.stringContaining(message),
      }),
    ]);
  });

  it("rejects a file that is not JSON", () => {
    const issues = checkExecEventRecord(`${EVENTS}/${claimName}`, "{");

    expect(issues).toEqual([
      expect.objectContaining({
        reason: "invalid-event",
        message: expect.stringContaining("not valid JSON"),
      }),
    ]);
  });
});

describe("validateExecEventRecords", () => {
  it("checks only JSON files and reports repository-relative paths", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-event-records-"));
    roots.push(root);
    const events = join(root, EVENTS);
    mkdirSync(events, { recursive: true });
    writeFileSync(join(events, claimName), JSON.stringify(claim), "utf8");
    writeFileSync(join(events, "broken.json"), "{}", "utf8");
    writeFileSync(join(events, "PJR-AB12.jsonl"), "{", "utf8");
    mkdirSync(join(events, "T-A-doc-010"));
    writeFileSync(
      join(events, "T-A-doc-010", "20261201T165439Z-d76dd742.json"),
      JSON.stringify(claim),
      "utf8",
    );
    mkdirSync(join(events, "T-B"));
    writeFileSync(
      join(events, "T-B", "20261201T165439Z-d76dd742.json"),
      JSON.stringify(claim),
      "utf8",
    );

    const issues = validateExecEventRecords({
      repoRoot: root,
      executionPath: join(root, "execution"),
    });

    expect(issues.map((issue) => [issue.path, issue.reason])).toEqual([
      [`${EVENTS}/T-B/20261201T165439Z-d76dd742.json`, "event-filename"],
      [`${EVENTS}/broken.json`, "invalid-event"],
    ]);
  });
});

// prj-0001 の既存の exec のイベント（約 4,000 件）が v1 の schema を通り、読み替えに頼るものが
// 決まった集合に閉じていることを確かめる。記録を別リポジトリへ移した後（PJR-S3PZ）は置き場が無く飛ばす。
const repoRoot = join(import.meta.dirname, "../../..");
// project-docs-boundary: allow — prj-0001 の実際の記録を確かめ、記録が無いリポジトリでは飛ばす。
const prj0001Execution = join(repoRoot, "docs/ja/projects/prj-0001/execution");
const prj0001Events = join(prj0001Execution, "exec/events");

describe.skipIf(!existsSync(prj0001Events))("prj-0001 exec events", () => {
  it("all pass exec-event.schema.yaml and the file name rule", () => {
    const issues = validateExecEventRecords({ repoRoot, executionPath: prj0001Execution });

    expect(issues).toEqual([]);
  });

  it("rely on legacy readings only for the enumerated cancels and 4-hex file names", () => {
    const readings = listLegacyEventReadings(prj0001Events);

    // release が入る前（2026-06-29 より前）に、doing・blocked から todo へ戻した cancel。
    expect(
      readings
        .filter((item) => item.reading === "cancel-from-in-flight")
        // The legacy name identifies the event before and after `exec move-events` (PJR-G2CC).
        .map((item) =>
          eventOrderName(item.path, JSON.parse(readFileSync(item.path, "utf8")) as ExecEventV1),
        )
        .sort(),
    ).toEqual([
      "20260623T230607Z_indie_T-LAUNCH-pm-organization-010_cancel_da48.json",
      "20260624T140216Z_codex-expert-edit-agent_T-LAUNCH-pm-organization-010_cancel_5a20.json",
      "20260625T141125Z_claude-expert-edit-agent_T-LAUNCH-prj-comparison-of-alternatives-010_cancel_4a8d.json",
      "20260625T141125Z_codex-expert-edit-agent_T-LAUNCH-pm-plan-010_cancel_c700.json",
      "20260627T072452Z_indie_T-LAUNCH-pm-organization-080-I01_cancel_3b72.json",
      "20260628T055017Z_indie_T-LAUNCH-pm-roles-080-I01_cancel_3ea0.json",
      "20260628T055100Z_indie_T-LAUNCH-pm-members-070-I02_cancel_f847.json",
      "20260628T055140Z_indie_T-LAUNCH-pm-members-010_cancel_abaa.json",
      "20260628T130023Z_codex-expert-edit-agent_T-LAUNCH-pm-quality-management-plan-080-I01_cancel_12bc.json",
      "20260628T141802Z_indie_T-LAUNCH-pm-members-070-I02_cancel_d619.json",
    ]);
    // 乱数を 8 桁へ広げる前のファイル名。今の CLI は 4 桁を書かないため、件数は増えない。
    const shortNames = readings
      .filter((item) => item.reading === "short-random-suffix")
      .map((item) => basename(item.path));
    expect(shortNames).toHaveLength(700);
    expect(shortNames.every((name) => name < "20261001T000000Z")).toBe(true);
  });
});
