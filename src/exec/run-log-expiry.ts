import { existsSync, lstatSync, readdirSync, readFileSync, rmdirSync, rmSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { legacyJobRunStatePath, JOB_RUN_STATE_FILE } from "../job/run-state.js";
import type { JobRunRecord } from "../job/definition.js";
import { resolveRegisterPaths } from "../register/core.js";
import { readRegisterEventsFromContent, registerEventFilePath } from "../register/events.js";
import { CELL_NONE, loadRegisterItemDocs, TERMINAL_STATUSES_SET } from "../register/item.js";
import { isSamePlace } from "../shared/comparable-path.js";
import { gitOutput, repoRelative } from "../shared/git.js";
import { logRetentionDays } from "../shared/run-log-retention.js";
import {
  isRunLogPath,
  recordIdentity,
  RUN_ORIGINS,
  runItemDirectory,
  runRecordsDirectory,
  type RunOrigin,
} from "../shared/run-records.js";
import { loadConfig, specdojoRootDir } from "../shared/specdojo-config.js";
import { foldEventsToState, readAllEventFiles } from "./events.js";
import { resolveProjectPaths } from "./project.js";
import { qualifyTaskId, safeSlug } from "./shared.js";
import { trialsRoot } from "./trial-layout.js";
import type { ScheduleIndex } from "../shared/schedule-index.js";
import { listRegisteredWorktrees, worktreeNameFromTaskId } from "./worktree.js";

// run のログと計測は手元だけに残るため、項目が閉じて日数がたったものを消す。消してよいと確かめられない
// もの（状態が読めない、記録が無い、Git が追跡している、作業ツリーが残っている）は残す。

export type RunLogExpiry = { files: number; runs: number };

type LogDirectory = {
  /** `trial` is a comparison pair below exec/trials/. */
  origin: RunOrigin | "trial";
  item: string;
  /** Run directory name, or the comparison id of a trial. */
  run: string;
  directory: string;
  logs: string[];
};

const DAY_MS = 86_400_000;
const STOPPED_STAGE_STATUSES = new Set(["running", "failed", "blocked", "rate_limited"]);
// `deferred` は後で再開する状態のため、閉じたとは扱わない。
const CLOSED_REGISTER_STATUSES = new Set(
  [...TERMINAL_STATUSES_SET].filter((status) => status !== "deferred"),
);

function subdirectories(path: string): string[] {
  if (!existsSync(path)) return [];
  return readdirSync(path, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
}

function logFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(directory, entry.name))
    .filter(isRunLogPath);
}

function logDirectories(executionPath: string, origins: readonly RunOrigin[]): LogDirectory[] {
  const found: LogDirectory[] = [];
  const add = (entry: Omit<LogDirectory, "logs">): void => {
    const logs = logFiles(entry.directory);
    if (logs.length > 0) found.push({ ...entry, logs });
  };
  for (const origin of origins) {
    const root = join(runRecordsDirectory(executionPath), origin);
    for (const item of subdirectories(root))
      for (const run of subdirectories(join(root, item)))
        add({ origin, item, run, directory: join(root, item, run) });
  }
  // A comparison belongs to a register item or a schedule task.
  if (!origins.includes("register") || !origins.includes("schedule")) return found;
  const trials = trialsRoot(executionPath);
  for (const item of subdirectories(trials))
    for (const run of subdirectories(join(trials, item)))
      for (const pair of subdirectories(join(trials, item, run)))
        add({ origin: "trial", item, run, directory: join(trials, item, run, pair) });
  return found;
}

/** When an item closed (epoch ms), or why there is no such time: it is open, or none is recorded. */
export type ItemClosing = number | "open" | "unknown";

/** Closing of each register item. */
export function registerItemClosings(projectId: string): Map<string, ItemClosing> {
  const { projectRegisterPath } = resolveRegisterPaths({ project: projectId });
  const closings = new Map<string, ItemClosing>();
  for (const { id, item } of loadRegisterItemDocs(projectRegisterPath)) {
    if (!CLOSED_REGISTER_STATUSES.has(item.status)) {
      closings.set(id, "open");
      continue;
    }
    const eventsPath = registerEventFilePath(projectRegisterPath, id);
    const events = existsSync(eventsPath)
      ? readRegisterEventsFromContent(readFileSync(eventsPath, "utf8"), eventsPath)
      : [];
    const transition = events.filter((event) => event.from_status !== event.to_status).at(-1);
    const completedAt = item.completedAt === CELL_NONE ? undefined : item.completedAt;
    const time = Date.parse(
      (transition?.to_status === item.status ? transition.ts : completedAt) ?? "",
    );
    closings.set(id, Number.isFinite(time) ? time : "unknown");
  }
  return closings;
}

/** Closing of each schedule task that has events, by the name of its run directory. */
export function scheduleTaskClosings(
  executionPath: string,
  schedulePath: string,
  recorded: ReturnType<typeof readAllEventFiles>,
): Map<string, ItemClosing> {
  const events = recorded.map(({ path, event }) => {
    const { itemId } = recordIdentity(event.task_id, "schedule");
    const key = basename(runItemDirectory(executionPath, "schedule", itemId));
    return { path, event: { ...event, task_id: key } };
  });
  const nodes = new Map(events.map(({ event }) => [event.task_id, {}]));
  const { tasks } = foldEventsToState(events, { nodes } as unknown as ScheduleIndex, schedulePath);
  const closings = new Map<string, ItemClosing>();
  for (const { event } of events) {
    const state = tasks[event.task_id]?.state;
    if (state !== "done" && state !== "cancelled") {
      closings.set(event.task_id, "open");
      continue;
    }
    if (event.type !== "complete" && event.type !== "cancel") continue;
    const time = Date.parse(event.ts);
    if (Number.isFinite(time)) closings.set(event.task_id, time);
  }
  return closings;
}

/** When the job run of a run directory ended. The review directory shares the run's record. */
function jobRunEndedAt(executionPath: string, entry: LogDirectory): number | undefined {
  const run = entry.run.replace(/-review$/, "");
  const current = join(dirname(entry.directory), run, JOB_RUN_STATE_FILE);
  const runId = run.startsWith(`${entry.item}-`) ? run : `${entry.item}-${run}`;
  const legacy = legacyJobRunStatePath(executionPath, runId);
  const path = [current, legacy].find((candidate) => existsSync(candidate));
  if (!path) return undefined;
  const record = JSON.parse(readFileSync(path, "utf8")) as JobRunRecord;
  if (record.state === "running") return undefined;
  const times = [
    ...(record.attempts ?? []).map((attempt) => attempt.completed_at),
    record.review?.reviewed_at,
  ]
    .map((value) => Date.parse(value ?? ""))
    .filter(Number.isFinite);
  const ended = times.length > 0 ? Math.max(...times) : Date.parse(record.updated_at ?? "");
  return Number.isFinite(ended) ? ended : undefined;
}

/** A run that stopped before its end. An unreadable state counts as stopped. */
function isStoppedRun(directory: string): boolean {
  const path = join(directory, "pipeline-state.json");
  if (!existsSync(path)) return false;
  try {
    const stages = (JSON.parse(readFileSync(path, "utf8")) as { stages?: object }).stages ?? {};
    return Object.values(stages).some((stage) =>
      STOPPED_STAGE_STATUSES.has((stage as { status?: string }).status ?? ""),
    );
  } catch {
    return true;
  }
}

/** Whether a worktree of the run's item (or of the job run or comparison) remains. */
export function worktreeChecker(
  repoRoot: string,
  projectId: string,
): (entry: Pick<LogDirectory, "origin" | "item" | "run">) => boolean {
  const names = listRegisteredWorktrees(repoRoot)
    .filter((worktree) => !isSamePlace(repoRoot, worktree.path))
    .flatMap((worktree) => {
      // The project worktree of a multi-repository task is `<task-name>/project/`.
      const directory =
        basename(worktree.path) === "project" ? dirname(worktree.path) : worktree.path;
      return [basename(directory), worktree.branch?.replace(/^exec\//, "") ?? ""];
    });
  const remaining = new Set(names);
  const has = (id: string): boolean =>
    [id, qualifyTaskId(projectId, id)].some((value) =>
      remaining.has(worktreeNameFromTaskId(value)),
    );
  return (entry) => {
    if (entry.origin === "job") {
      const run = entry.run.replace(/-review$/, "");
      return has(run.startsWith(`${entry.item}-`) ? run : `${entry.item}-${run}`) || has(run);
    }
    if (has(entry.item)) return true;
    if (entry.origin !== "trial") return false;
    const prefix = worktreeNameFromTaskId(qualifyTaskId(projectId, `trial:${entry.run}`));
    return names.some((name) => name.startsWith(`${prefix}-`));
  };
}

/**
 * Remove the untracked run logs and metrics of items that closed `retentionDays` or more ago (of job
 * runs that ended that long ago). Every other record stays, including `job-run.json`.
 */
export function expireRunLogs(params: {
  repoRoot: string;
  projectId: string;
  schedulePath: string;
  executionPath: string;
  retentionDays: number;
  origins?: readonly RunOrigin[];
  now?: Date;
}): RunLogExpiry {
  const { repoRoot, projectId, schedulePath, executionPath } = params;
  const removed: RunLogExpiry = { files: 0, runs: 0 };
  const candidates = logDirectories(executionPath, params.origins ?? RUN_ORIGINS);
  if (candidates.length === 0) return removed;

  const directories = [runRecordsDirectory(executionPath), trialsRoot(executionPath)].map((path) =>
    repoRelative(repoRoot, path),
  );
  const tracked = new Set(
    gitOutput(repoRoot, ["--literal-pathspecs", "ls-files", "-z", "--", ...directories]).split(
      "\0",
    ),
  );
  const hasWorktree = worktreeChecker(repoRoot, projectId);
  const cutoff = (params.now ?? new Date()).getTime() - params.retentionDays * DAY_MS;

  let registerItems: Map<string, ItemClosing> | undefined;
  let scheduleTasks: Map<string, ItemClosing> | undefined;
  const register = (item: string): ItemClosing | undefined =>
    (registerItems ??= registerItemClosings(projectId)).get(item);
  const schedule = (item: string): ItemClosing | undefined =>
    (scheduleTasks ??= scheduleTaskClosings(
      executionPath,
      schedulePath,
      readAllEventFiles(schedulePath),
    )).get(item);
  const closedAt = (entry: LogDirectory): ItemClosing | undefined => {
    if (entry.origin === "job") return jobRunEndedAt(executionPath, entry);
    if (entry.origin === "register") return register(entry.item);
    if (entry.origin === "schedule") return schedule(entry.item);
    return /^PJR-/.test(entry.item)
      ? register(entry.item)
      : schedule(safeSlug(recordIdentity(entry.item, "schedule").itemId));
  };

  // 読めない状態が 1 つあっても、ほかの項目の片付けは続ける。
  const warned = new Set<string>();
  for (const entry of candidates) {
    try {
      const closed = closedAt(entry);
      if (typeof closed !== "number" || closed > cutoff) continue;
      if (isStoppedRun(entry.directory) || hasWorktree(entry)) continue;
      let files = 0;
      for (const path of entry.logs) {
        if (tracked.has(repoRelative(repoRoot, path))) continue;
        if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) continue;
        rmSync(path, { force: true });
        files += 1;
      }
      if (files === 0) continue;
      removed.files += files;
      removed.runs += 1;
      // 空になった run のディレクトリは、記録の欠けと数えられないように消す。
      if (readdirSync(entry.directory).length === 0) rmdirSync(entry.directory);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (warned.has(message)) continue;
      warned.add(message);
      process.stderr.write(`Warning: could not remove expired run logs: ${message}\n`);
    }
  }
  return removed;
}

/** The cleanup at the start of `exec run`. It never stops the run. */
export function expireRunLogsForRun(
  opts: { project?: string },
  origins?: readonly RunOrigin[],
): void {
  try {
    const { config } = loadConfig();
    const paths = resolveProjectPaths({ project: opts.project });
    // パスを環境変数で直接指定した実行は、どの登録簿で閉じたかを確かめられないため消さない。
    const { projectId } = paths;
    if (!projectId) return;
    const retentionDays = logRetentionDays(config?.projects[projectId]);
    if (retentionDays === null) return;
    const { files, runs } = expireRunLogs({
      repoRoot: specdojoRootDir(),
      projectId,
      schedulePath: paths.schedulePath,
      executionPath: paths.executionPath,
      retentionDays,
      origins,
    });
    if (files > 0) {
      process.stdout.write(
        `[run] removed ${files} expired log file(s) of ${runs} run(s) ` +
          `(closed ${retentionDays} or more days ago)\n`,
      );
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`Warning: could not remove expired run logs: ${message}\n`);
  }
}
