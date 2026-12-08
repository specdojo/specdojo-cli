import type { CurrentState, ExecEventV1, ScheduleIndex } from "../types.js";

/** JavaScript's string order (UTF-16 code units), independent of the host locale. */
export function compareTaskIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export type ReadyOrderContext = {
  schedule: ScheduleIndex;
  events: { event: ExecEventV1 }[];
  initialTasks?: Record<string, CurrentState>;
};

/** Build FIFO comparison once, using events rather than the last activity timestamp. */
export function fifoComparator(context?: ReadyOrderContext): (a: string, b: string) => number {
  if (!context) return compareTaskIds;
  const { schedule, events, initialTasks = {} } = context;
  const completed = new Map<string, string>();
  const reopened = new Map<string, string>();
  for (const [id, state] of Object.entries(initialTasks)) {
    if (state.state === "done" && state.last_ts) completed.set(id, state.last_ts);
  }
  // Taking the latest time makes the result independent of the caller's event array order.
  for (const { event } of events) {
    const id = event.task_id;
    const target =
      event.type === "complete" ? completed : event.type === "reopen" ? reopened : null;
    if (target && (!target.has(id) || event.ts > target.get(id)!)) target.set(id, event.ts);
  }

  const position = new Map<string, number>();
  const trackCounts = new Map<string, number>();
  const readyAt = new Map<string, string>();
  // Roots are Ready from the outset. Missing historical completion times use the same baseline.
  const unknown = "";
  const completionTimes = new Map<string, string>();
  function completionTime(id: string, visiting = new Set<string>()): string {
    if (completionTimes.has(id)) return completionTimes.get(id)!;
    if (visiting.has(id)) return unknown;
    const node = schedule.nodes.get(id);
    if (!node || node.kind === "task") return completed.get(id) ?? unknown;
    // Gates and milestones satisfy dependencies automatically, without their own complete event.
    visiting.add(id);
    const times = node.depends_on.map((dep) => completionTime(dep, visiting));
    visiting.delete(id);
    const time = times.length ? times.sort().at(-1)! : unknown;
    completionTimes.set(id, time);
    return time;
  }
  for (const node of schedule.nodes.values()) {
    const index = trackCounts.get(node.schedule_file) ?? 0;
    position.set(node.id, index);
    trackCounts.set(node.schedule_file, index + 1);
    const dependencyTimes = node.depends_on.map((id) => completionTime(id));
    const base = dependencyTimes.length ? dependencyTimes.sort().at(-1)! : unknown;
    const reopen = reopened.get(node.id) ?? unknown;
    readyAt.set(node.id, base > reopen ? base : reopen);
  }
  return (a, b) =>
    compareTaskIds(readyAt.get(a) ?? unknown, readyAt.get(b) ?? unknown) ||
    compareTaskIds(
      schedule.nodes.get(a)?.phase_suffix ?? "",
      schedule.nodes.get(b)?.phase_suffix ?? "",
    ) ||
    (position.get(a) ?? 0) - (position.get(b) ?? 0) ||
    compareTaskIds(a, b);
}
