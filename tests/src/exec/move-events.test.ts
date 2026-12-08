import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { legacyEventFilePrefix } from "../../../src/exec/event-paths.js";
import { validateExecEventRecords } from "../../../src/exec/event-records.js";
import { foldEventsToState, readEventFilesFromDirectory } from "../../../src/exec/events.js";
import {
  applyEventMoves,
  formatEventMoves,
  planEventMoves,
} from "../../../src/exec/move-events.js";
import type { ExecEventV1, ScheduleIndex, ScheduleNode } from "../../../src/exec/types.js";

const EVENTS = "execution/exec/events";
const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function setup(): { root: string; events: string } {
  const root = mkdtempSync(join(tmpdir(), "specdojo-move-events-"));
  roots.push(root);
  const events = join(root, EVENTS);
  mkdirSync(events, { recursive: true });
  return { root, events };
}

function event(overrides: Partial<ExecEventV1>): ExecEventV1 {
  return {
    v: 1,
    ts: "2026-11-03T13:43:27Z",
    type: "claim",
    task_id: "T-001",
    by: "opus-executor",
    msg: "msg",
    ...overrides,
  };
}

function writeLegacy(events: string, value: ExecEventV1, suffix: string): string {
  const name = `${legacyEventFilePrefix(value)}${suffix}`;
  writeFileSync(join(events, name), `${JSON.stringify(value, null, 2)}\n`, "utf8");
  return name;
}

function schedule(ids: string[]): ScheduleIndex {
  const nodes = new Map<string, ScheduleNode>();
  for (const id of ids) {
    nodes.set(id, {
      id,
      depends_on: [],
      kind: "task",
      duration_days: 1,
      schedule_file: "/dummy/sch-test.yaml",
    });
  }
  return {
    nodes,
    files: ["/dummy/sch-test.yaml"],
    start_date: null,
    calendar: {
      timezone: "UTC",
      workdays: new Set([1, 2, 3, 4, 5]),
      holidays: new Set<string>(),
      work_hours_per_day: 8,
    },
    section_labels: {},
    file_start_dates: new Map(),
  };
}

// `exec status` 相当: 並べた event の列と、そこから組み立てたタスクの状態。
function statusOf(events: string, ids: string[]) {
  const items = readEventFilesFromDirectory(events);
  return {
    order: items.map(({ event: value }) => JSON.stringify(value)),
    tasks: foldEventsToState(items, schedule(ids), "schedule").tasks,
  };
}

describe("planEventMoves", () => {
  it("maps each legacy event to <task>/<UTC>-<rand>[-<n>].json and keeps 4-hex names", () => {
    const { root, events } = setup();
    writeLegacy(events, event({}), "0123abcd.json");
    writeLegacy(events, event({}), "0123abcd-1.json");
    writeLegacy(events, event({ task_id: "PJR-AB12", type: "note", by: "indie" }), "1a2b.json");

    const plan = planEventMoves(root, events);

    expect(plan.moves).toEqual([
      {
        from: `${EVENTS}/20261103T134327Z_indie_PJR-AB12_note_1a2b.json`,
        to: `${EVENTS}/PJR-AB12/20261103T134327Z-1a2b.json`,
      },
      {
        from: `${EVENTS}/20261103T134327Z_opus-executor_T-001_claim_0123abcd-1.json`,
        to: `${EVENTS}/T-001/20261103T134327Z-0123abcd-1.json`,
      },
      {
        from: `${EVENTS}/20261103T134327Z_opus-executor_T-001_claim_0123abcd.json`,
        to: `${EVENTS}/T-001/20261103T134327Z-0123abcd.json`,
      },
    ]);
    expect(plan.skipped).toEqual([]);
  });

  it("skips names outside the legacy rule and destinations that collide", () => {
    const { root, events } = setup();
    writeFileSync(join(events, "manual.json"), JSON.stringify(event({})), "utf8");
    writeLegacy(events, event({}), "0011aabb.json");
    writeLegacy(events, event({ by: "sol-executor", type: "release" }), "0011aabb.json");

    const plan = planEventMoves(root, events);

    expect(plan.moves).toHaveLength(1);
    expect(plan.skipped.map((entry) => entry.reason)).toEqual([
      "destination exists: execution/exec/events/T-001/20261103T134327Z-0011aabb.json",
      "file name does not follow <UTC>_<by>_<task>_<type>_<rand>[-<n>].json",
    ]);
  });

  it("counts events already in task directories and plans nothing for them", () => {
    const { root, events } = setup();
    mkdirSync(join(events, "T-001"));
    writeFileSync(
      join(events, "T-001", "20261103T134327Z-0011aabb.json"),
      JSON.stringify(event({})),
      "utf8",
    );

    const plan = planEventMoves(root, events);

    expect(plan).toEqual({ moves: [], skipped: [], alreadyMoved: 1 });
  });

  it("reports each source and destination in dry-run output", () => {
    const { root, events } = setup();
    writeLegacy(events, event({}), "0123abcd.json");

    const output = formatEventMoves(planEventMoves(root, events), true, {
      branch: "sync/exec-events",
      worktree: "/sync/worktree",
      pushCommand: "specdojo register branch-push --project sample --sync exec-events",
      projectId: "sample",
    });

    expect(output).toBe(
      [
        "[dry-run] exec events: 1 to move, 0 skipped, 0 already in task directories",
        `move: ${EVENTS}/20261103T134327Z_opus-executor_T-001_claim_0123abcd.json -> ${EVENTS}/T-001/20261103T134327Z-0123abcd.json`,
        "note: events are published through sync/exec-events; the moves run in its worktree /sync/worktree. Commit them in that worktree, publish them with `specdojo register branch-push --project sample --sync exec-events`, then take them in on the integration branch with `specdojo register branch-merge --project sample`",
        "",
      ].join("\n"),
    );
    expect(existsSync(join(events, "T-001"))).toBe(false);
  });
});

describe("applyEventMoves", () => {
  it("keeps the task states and the event order after the move", () => {
    const { root, events } = setup();
    // 同じ秒に executor を替える release と claim、同じ秒の block の衝突、別タスクの同じ秒の event。
    writeLegacy(events, event({ ts: "2026-11-03T13:43:20Z" }), "ffff0000.json");
    writeLegacy(
      events,
      event({ type: "release", meta: { pipeline_resume_released: "true" } }),
      "ffffffff.json",
    );
    writeLegacy(
      events,
      event({ by: "sol-executor", meta: { pipeline_resume_claimed: "true" } }),
      "00000000.json",
    );
    writeLegacy(events, event({ by: "sol-executor", type: "block", msg: "a" }), "9a13.json");
    writeLegacy(events, event({ type: "note", msg: "b" }), "0011.json");
    writeLegacy(events, event({ task_id: "T-002", by: "indie" }), "abcd0123.json");
    writeLegacy(events, event({ task_id: "T-002", by: "indie", type: "cancel" }), "abcd0123.json");
    const before = statusOf(events, ["T-001", "T-002"]);

    applyEventMoves(root, planEventMoves(root, events));

    expect(statusOf(events, ["T-001", "T-002"])).toEqual(before);
    expect(before.tasks["T-001"]).toMatchObject({ state: "blocked", claimed_by: "sol-executor" });
    expect(before.tasks["T-002"]).toMatchObject({ state: "todo" });
    expect(
      validateExecEventRecords({ repoRoot: root, executionPath: join(root, "execution") }),
    ).toEqual([]);
  });

  it("moves the file without changing its contents", () => {
    const { root, events } = setup();
    const name = writeLegacy(events, event({}), "0123abcd.json");
    const content = readFileSync(join(events, name), "utf8");

    applyEventMoves(root, planEventMoves(root, events));

    expect(existsSync(join(events, name))).toBe(false);
    expect(readFileSync(join(events, "T-001", "20261103T134327Z-0123abcd.json"), "utf8")).toBe(
      content,
    );
  });

  it("refuses to overwrite a destination created after planning", () => {
    const { root, events } = setup();
    writeLegacy(events, event({}), "0123abcd.json");
    const plan = planEventMoves(root, events);
    mkdirSync(join(events, "T-001"));
    writeFileSync(join(events, "T-001", "20261103T134327Z-0123abcd.json"), "{}", "utf8");

    expect(() => applyEventMoves(root, plan)).toThrow(
      /Event destination already exists: execution\/exec\/events\/T-001\/20261103T134327Z-0123abcd\.json/,
    );
  });
});

// prj-0001 の昔の event（約 4,000 件）を一時ディレクトリへ写して移し、移す前後で並び順とタスクの
// 状態が同じことを確かめる。記録を別リポジトリへ移した後（置き場が無い）は飛ばす。
const prj0001Events = join(
  import.meta.dirname,
  "../../../docs/ja/projects/prj-0001/execution/exec/events",
);

describe.skipIf(!existsSync(prj0001Events))("prj-0001 exec events", () => {
  it("keep the order and task states after moving a copy into task directories", () => {
    const { root, events } = setup();
    cpSync(prj0001Events, events, { recursive: true });
    const ids = [...new Set(readEventFilesFromDirectory(events).map((item) => item.event.task_id))];
    const before = statusOf(events, ids);
    const plan = planEventMoves(root, events);

    applyEventMoves(root, plan);

    expect(plan.skipped).toEqual([]);
    expect(statusOf(events, ids)).toEqual(before);
    expect(readdirSync(events).filter((name) => name.endsWith(".json"))).toEqual([]);
  });
});
