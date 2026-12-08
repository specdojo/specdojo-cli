import { describe, expect, it } from "vitest";
import { fifoComparator } from "../../../../src/exec/schedule/fifo.js";
import { orderReadyIds, selectNextTask } from "../../../../src/exec/schedule/ready.js";
import { defaultScheduleCalendar } from "../../../../src/shared/schedule-index.js";
import type { ExecEventV1, ScheduleIndex, ScheduleNode } from "../../../../src/exec/types.js";

function schedule(tasks: Array<Partial<ScheduleNode> & { id: string }>): ScheduleIndex {
  return {
    nodes: new Map<string, ScheduleNode>(
      tasks.map((task) => [
        task.id,
        {
          kind: "task",
          duration_days: 1,
          depends_on: [],
          schedule_file: "track-a.yaml",
          ...task,
        },
      ]),
    ),
    files: [],
    start_date: null,
    calendar: defaultScheduleCalendar(),
    section_labels: {},
    file_start_dates: new Map(),
  };
}

function event(id: string, type: ExecEventV1["type"], day: number) {
  return {
    event: {
      v: 1 as const,
      task_id: id,
      type,
      ts: `2026-12-${String(day).padStart(2, "0")}T00:00:00Z`,
      by: "test",
      msg: type,
    },
  };
}

describe("FIFO Ready arrival order", () => {
  it("uses the last predecessor completion, ignoring subsequent notes", () => {
    const context = {
      schedule: schedule([
        { id: "A", depends_on: ["P", "Q"] },
        { id: "Z", depends_on: ["P"] },
      ]),
      events: [event("P", "complete", 1), event("Q", "complete", 3), event("P", "note", 5)],
    };
    expect(orderReadyIds(["A", "Z"], null, "fifo", context)).toEqual(["Z", "A"]);
    expect(selectNextTask(["A", "Z"], null, "critical-first", context)).toBe("Z");
    expect(
      orderReadyIds(["Z", "A"], null, "fifo", {
        ...context,
        events: [...context.events].reverse(),
      }),
    ).toEqual(["Z", "A"]);
  });

  it("orders roots by plan regardless of their first activity or missing events", () => {
    const context = {
      schedule: schedule([{ id: "Z" }, { id: "A" }, { id: "B" }, { id: "C", depends_on: ["P"] }]),
      events: [event("A", "note", 1), event("Z", "note", 5), event("P", "complete", 2)],
    };
    expect(orderReadyIds(["C", "B", "A", "Z"], null, "fifo", context)).toEqual([
      "Z",
      "A",
      "B",
      "C",
    ]);
  });

  it("uses the latest reopen for roots returned to Ready", () => {
    const context = {
      schedule: schedule([{ id: "A" }, { id: "Z" }]),
      events: [
        event("A", "note", 1),
        event("Z", "note", 2),
        event("A", "reopen", 2),
        event("A", "complete", 3),
        event("A", "reopen", 4),
        event("Z", "reopen", 3),
        event("Z", "note", 5),
      ],
    };
    expect(["A", "Z"].sort(fifoComparator(context))).toEqual(["Z", "A"]);
  });

  it("derives gate and milestone completion from their predecessor tasks", () => {
    const context = {
      schedule: schedule([
        { id: "A", depends_on: ["M"] },
        { id: "Z", depends_on: ["P"] },
        { id: "M", kind: "milestone", depends_on: ["G"] },
        { id: "G", kind: "gate", depends_on: ["P", "Q"] },
      ]),
      events: [event("P", "complete", 1), event("Q", "complete", 3)],
    };
    expect(orderReadyIds(["A", "Z"], null, "fifo", context)).toEqual(["Z", "A"]);
  });

  it("uses reopen when it is later than predecessor completion", () => {
    const context = {
      schedule: schedule([
        { id: "A", depends_on: ["P"] },
        { id: "Z", depends_on: ["Q"] },
      ]),
      events: [event("P", "complete", 1), event("A", "reopen", 4), event("Q", "complete", 3)],
    };
    expect(["A", "Z"].sort(fifoComparator(context))).toEqual(["Z", "A"]);
  });

  it("waits for a predecessor completed again after the task was reopened", () => {
    const context = {
      schedule: schedule([
        { id: "A", depends_on: ["P"] },
        { id: "Z", depends_on: ["Q"] },
      ]),
      events: [
        event("P", "complete", 1),
        event("A", "reopen", 2),
        event("Q", "complete", 3),
        event("P", "complete", 4),
      ],
    };
    expect(["A", "Z"].sort(fifoComparator(context))).toEqual(["Z", "A"]);
  });

  it.each([false, true])(
    "breaks equal times by plan (with predecessors: %s)",
    (withPredecessors) => {
      const depends_on = withPredecessors ? ["P", "Q"] : [];
      const context = {
        schedule: schedule([
          { id: "Z", phase_suffix: "020", depends_on },
          { id: "Y", phase_suffix: "010", depends_on },
          { id: "X", phase_suffix: "010", depends_on },
          { id: "a", phase_suffix: "020", schedule_file: "track-b.yaml", depends_on },
        ]),
        events: [event("P", "complete", 1), event("Q", "complete", 1)],
      };
      expect(["a", "X", "Y", "Z"].sort(fifoComparator(context))).toEqual(["Y", "X", "Z", "a"]);
    },
  );

  it("uses initial completion dates and places roots first", () => {
    const context = {
      schedule: schedule([{ id: "A", depends_on: ["P"] }, { id: "Z" }]),
      events: [],
      initialTasks: { P: { state: "done" as const, last_ts: "2026-12-01T00:00:00Z" } },
    };
    expect(["A", "Z"].sort(fifoComparator(context))).toEqual(["Z", "A"]);
  });
});
