// Compares the exec events with what Git holds since the base commit, and the runs of the schedule
// tasks with their events.
import { posix } from "node:path";
import { readSpecdojoNamespace } from "../shared/frontmatter-namespace.js";
import {
  FIXED_RUN_DIRECTORY,
  itemNamedRunIdentifier,
  runDirectoryName,
} from "../shared/run-records.js";
import { classifyEventPath, eventRelativePath } from "./event-paths.js";
import { isExecEventV1, validateEventShape } from "./events.js";
import type { FileVersion } from "./records-audit-history.js";
import { auditChange } from "./records-audit-register.js";
import type { AuditPart, AuditViolation } from "./records-audit-types.js";
import type { ExecEventType, ExecEventV1 } from "./types.js";

const STARTS: readonly ExecEventType[] = ["claim", "unblock"];
const ENDS: readonly ExecEventType[] = ["complete", "block", "release", "cancel"];
const STATE_EVENTS: ReadonlySet<ExecEventType> = new Set([...STARTS, ...ENDS, "reopen"]);

// ---- events ------------------------------------------------------------

/** Name of a run directory that is the same before and after the record migrations. */
function canonicalRunName(item: string, run: string): string {
  let name: string;
  try {
    name = runDirectoryName(item, run);
  } catch {
    return run;
  }
  return new RegExp(`^\\d{8}T\\d{6}Z-${itemNamedRunIdentifier(item)}$`).test(name)
    ? FIXED_RUN_DIRECTORY
    : name;
}

const RUN_REFERENCE =
  /runs\/(register|schedule|job)\/([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+)(?![A-Za-z0-9._-])/g;

/** Content to compare. The record migrations rename the run directories that an event refers to. */
function comparable(value: unknown): string {
  return (JSON.stringify(value) ?? "").replace(
    RUN_REFERENCE,
    (_match, origin: string, item: string, run: string) =>
      `runs/${origin}/${item}/${canonicalRunName(item, run)}`,
  );
}

function parseJson(content: string): unknown {
  try {
    return JSON.parse(content) as unknown;
  } catch {
    return undefined;
  }
}

function differences(before: unknown, now: unknown): string[] {
  const record = (value: unknown): Record<string, unknown> =>
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const left = record(before);
  const right = record(now);
  return [...new Set([...Object.keys(left), ...Object.keys(right)])]
    .filter((key) => comparable(left[key]) !== comparable(right[key]))
    .map((key) => `${key}: ${auditChange(left[key], right[key])}`);
}

function localTaskId(taskId: string): string {
  return taskId.replace(/^[^:]+:/, "");
}

/** Problem of an event in the fields that every event must have. */
function requiredFieldProblem(value: unknown): string | undefined {
  const errors = validateEventShape(value, "event");
  const message = (value as { msg?: unknown } | null | undefined)?.msg;
  if (typeof message === "string" && message.trim() === "")
    errors.push("event: msg must be non-empty string");
  return errors.length > 0 ? errors.join("; ") : undefined;
}

export type ExecEventsAudit = AuditPart & { events: ExecEventV1[] };

/** `eventsPath` is the repository-relative `exec/events` directory. */
export function auditExecEvents(options: {
  eventsPath: string;
  base: readonly FileVersion[];
  versions: readonly FileVersion[];
  current: readonly FileVersion[];
}): ExecEventsAudit {
  const { eventsPath } = options;
  const violations: AuditViolation[] = [];
  const count = { changes: 0, missing: 0 };
  const current = new Map(options.current.map((file) => [file.path, file]));

  /** Where `exec move-events` puts the event, or its own path when it cannot be moved. */
  const movedPath = (path: string, event: unknown): string => {
    if (!isExecEventV1(event, path)) return path;
    const classified = classifyEventPath(posix.relative(eventsPath, path), event);
    return classified
      ? posix.join(eventsPath, eventRelativePath(event, classified.suffix).replaceAll("\\", "/"))
      : path;
  };

  const known = new Set<string>();
  const atBase = new Set<string>();
  for (const version of [...options.base, ...options.versions]) {
    const before = parseJson(version.content);
    const target = movedPath(version.path, before);
    if (!version.commit) atBase.add(version.path).add(target);
    // The first content that Git holds is what was recorded.
    if (known.has(target) || known.has(version.path)) continue;
    known.add(target).add(version.path);
    const now = current.get(version.path) ?? current.get(target);
    const event = isExecEventV1(before, version.path) ? before : undefined;
    const where = {
      id: event?.task_id ?? posix.basename(posix.dirname(version.path)),
      ...(version.commit && { commit: version.commit }),
    };
    if (!now) {
      violations.push({
        ...where,
        kind: "event-deleted",
        file: version.path,
        detail: event
          ? `event (${event.type} by ${event.by} at ${event.ts}) was deleted`
          : "the event was deleted",
      });
      continue;
    }
    if (now.content === version.content) continue;
    const after = parseJson(now.content);
    const changed =
      before === undefined || after === undefined
        ? ["the file is not valid JSON"]
        : differences(before, after);
    if (changed.length > 0)
      violations.push({
        ...where,
        kind: "event-rewritten",
        file: now.path,
        detail: `the event was rewritten: ${changed.join("; ")}`,
      });
  }

  const events: ExecEventV1[] = [];
  for (const file of options.current) {
    const value = parseJson(file.content);
    if (isExecEventV1(value, file.path)) events.push(value);
    if (atBase.has(file.path)) continue;
    const problem = requiredFieldProblem(value);
    const isStateChange = !isExecEventV1(value, file.path) || STATE_EVENTS.has(value.type);
    if (isStateChange) count.changes += 1;
    if (!problem) continue;
    if (isStateChange) count.missing += 1;
    violations.push({
      kind: "event-invalid",
      id: posix.basename(posix.dirname(file.path)),
      file: file.path,
      detail: value === undefined ? "the event is not valid JSON" : problem,
    });
  }
  return { violations, count, events };
}

// ---- runs --------------------------------------------------------------

type Run = {
  key: string;
  task: string;
  file: string;
  start: number;
  end: number;
  outcome: "finished" | "stopped" | "open";
};

function timeOf(value: unknown): number {
  return value instanceof Date
    ? value.getTime()
    : typeof value === "string"
      ? Date.parse(value)
      : NaN;
}

/** Stages of a pipeline state with their times, or an empty list when there is none. */
function stagesOf(state: FileVersion | undefined): Record<string, unknown>[] {
  const stages = (parseJson(state?.content ?? "") as { stages?: unknown } | undefined)?.stages;
  return stages && typeof stages === "object"
    ? Object.values(stages).filter(
        (stage): stage is Record<string, unknown> => typeof stage === "object" && stage !== null,
      )
    : [];
}

/** Runs below `runs/schedule/` that have a result with a start time. */
function readRuns(files: readonly FileVersion[]): Run[] {
  const states = new Map(
    files
      .filter((file) => posix.basename(file.path) === "pipeline-state.json")
      .map((file) => [posix.dirname(file.path), file]),
  );
  const runs: Run[] = [];
  for (const file of files) {
    if (posix.basename(file.path) !== "result.md") continue;
    let result: Record<string, unknown>;
    try {
      result = readSpecdojoNamespace(file.content);
    } catch {
      continue; // `exec validate` reports unreadable results.
    }
    const directory = posix.dirname(file.path);
    const item = posix.basename(posix.dirname(directory));
    const stages = stagesOf(states.get(directory));
    const starts = [result.started_at, ...stages.map((stage) => stage.started_at)]
      .map(timeOf)
      .filter(Number.isFinite);
    if (starts.length === 0) continue;
    const ends = [result.completed_at, ...stages.map((stage) => stage.completed_at)]
      .map(timeOf)
      .filter(Number.isFinite);
    const statuses = stages.map((stage) => stage.status);
    const start = Math.min(...starts);
    runs.push({
      key: `${item}/${canonicalRunName(item, posix.basename(directory))}`,
      task: typeof result.task_id === "string" ? localTaskId(result.task_id) : item,
      file: file.path,
      start,
      end: Math.max(start, ...ends),
      outcome: statuses.includes("running")
        ? "open"
        : statuses.some((status) => status === "blocked" || status === "failed")
          ? "stopped"
          : result.status === "complete" && statuses.every((status) => status === "succeeded")
            ? "finished"
            : "open",
    });
  }
  return runs;
}

/** A period in which a task was in progress. `closed` is false when no event ended it. */
type Interval = { start: number; end: number; closed: boolean };

const TYPE_ORDER = new Map<ExecEventType, number>([
  ["claim", 1],
  ["block", 2],
  ["complete", 2],
  ["unblock", 3],
  ["reopen", 3],
  ["release", 4],
  ["cancel", 4],
]);

function workIntervals(events: readonly ExecEventV1[]): Interval[] {
  const intervals: Interval[] = [];
  let open: Interval | undefined;
  const sorted = [...events].sort(
    (a, b) =>
      (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0) ||
      (TYPE_ORDER.get(a.type) ?? 0) - (TYPE_ORDER.get(b.type) ?? 0),
  );
  for (const event of sorted) {
    const at = Date.parse(event.ts);
    if (STARTS.includes(event.type)) {
      if (open) open.end = at;
      open = { start: at, end: Infinity, closed: false };
      intervals.push(open);
    } else if (open && ENDS.includes(event.type)) {
      open.end = at;
      open.closed = true;
      open = undefined;
    }
  }
  return intervals;
}

// The runner writes the claim and the records one after the other, and event times have no
// fraction of a second.
const TIME_TOLERANCE_MS = 60_000;

/**
 * Runs that have records but no event for their start, or for their completion or stop. Only the
 * runs that are new or moved on since the base are judged. A change that was made without a run
 * and never recorded leaves nothing to compare with, so it cannot be found.
 */
export function auditRuns(options: {
  base: readonly FileVersion[];
  current: readonly FileVersion[];
  events: readonly ExecEventV1[];
}): AuditPart {
  const violations: AuditViolation[] = [];
  const count = { changes: 0, missing: 0 };
  const byTask = new Map<string, ExecEventV1[]>();
  for (const event of options.events) {
    const task = localTaskId(event.task_id);
    const events = byTask.get(task);
    if (events) events.push(event);
    else byTask.set(task, [event]);
  }
  const before = new Map(readRuns(options.base).map((run) => [run.key, run.outcome]));
  for (const run of readRuns(options.current)) {
    if (before.get(run.key) === run.outcome) continue;
    const intervals = workIntervals(byTask.get(run.task) ?? []).filter(
      (interval) =>
        interval.start <= run.end + TIME_TOLERANCE_MS &&
        interval.end >= run.start - TIME_TOLERANCE_MS,
    );
    const missing: string[] = [];
    if (intervals.length === 0) missing.push("start (claim)");
    if (run.outcome !== "open" && !intervals.some((interval) => interval.closed))
      missing.push(run.outcome === "finished" ? "completion (complete)" : "stop (block)");
    for (const what of missing) {
      count.changes += 1;
      count.missing += 1;
      violations.push({
        kind: "run-event-missing",
        id: run.task,
        file: run.file,
        detail: `the run has records, but the task has no event for its ${what}`,
      });
    }
  }
  return { violations, count };
}
