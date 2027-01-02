import {
  copyFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
  type Dirent,
} from "node:fs";
import { createHash } from "node:crypto";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { readSpecdojoNamespace } from "./frontmatter-namespace.js";

function pathSegment(value: string): string {
  const segment = value.trim().replace(/[^A-Za-z0-9._-]/g, "_");
  if (!segment || segment === "." || segment === "..")
    throw new Error(`Invalid run record identity: ${value}`);
  return segment;
}

export const RUN_ORIGINS = ["register", "schedule", "job"] as const;
export type RunOrigin = (typeof RUN_ORIGINS)[number];
export type RecordKind = "plan" | "result";

export function runRecordsDirectory(executionPath: string): string {
  return join(executionPath, "runs");
}

/**
 * Accept only an exact origin/item/run directory produced by the path policy. Both the short
 * run directory (`<UTC>-<rand>`) and the legacy one that repeats the item ID are accepted.
 */
export function runRecordLocation(executionPath: string, directory: string) {
  const parts = relative(runRecordsDirectory(executionPath), directory).split(/[\\/]/);
  if (parts.length !== 3 || !RUN_ORIGINS.includes(parts[0] as RunOrigin)) return undefined;
  try {
    if (parts.some((part) => pathSegment(part) !== part)) return undefined;
  } catch {
    return undefined;
  }
  const paths = recordPathsIn(join(runRecordsDirectory(executionPath), ...parts));
  return resolve(paths.directory) === resolve(directory) ? paths : undefined;
}

// The part of a run ID that follows the item ID: `<UTC>-<rand>[-<sequence>]`
// (`buildInPlaceStem` uses seconds, the pipeline run ID also keeps milliseconds). A Job run
// uses its scheduled time and the 12-digit idempotency hash; its review run adds `-review`.
const SHORT_RUN_DIRECTORY = /^\d{8}T\d{6}(?:\d{3})?Z-[A-Za-z0-9]+(?:-\d+)?(?:-review)?$/;

// Job run ID (PJR-HXZ9): `<Job definition ID>-<scheduled UTC>-<idempotency hash>[-review]`.
const JOB_RUN_ID = /^(job-[a-z0-9-]+?)-(\d{8}T\d{6}Z)-([0-9a-f]{12})(-review)?$/;
// Job run ID before PJR-HXZ9: `JBR-<slug>-<idempotency hash>[-review]`.
const LEGACY_JOB_RUN_ID = /^JBR-([A-Za-z0-9-]+?)-([0-9a-f]{12})(-review)?$/;

/** Whether a run ID names a Job run, in the current or the legacy (`JBR-`) form. */
export function isJobRunId(runId: string): boolean {
  return JOB_RUN_ID.test(runId) || LEGACY_JOB_RUN_ID.test(runId);
}

/** ISO 8601 basic form of a UTC time in seconds (`20261205T190000Z`). */
export function compactUtc(iso: string): string {
  const time = new Date(iso);
  if (!Number.isFinite(time.getTime())) throw new Error(`Invalid UTC time: ${iso}`);
  return time
    .toISOString()
    .replace(/\.\d{3}Z$/, "Z")
    .replace(/[-:]/g, "");
}

/**
 * Run ID of a Job run (PJR-HXZ9): the Job definition ID, the scheduled time and the first
 * 12 hex digits of the idempotency key hash. No random part is added, so the same key and
 * scheduled time always name the same run.
 */
export function jobRunId(jobId: string, scheduledAt: string, idempotencyHash: string): string {
  if (!/^job-[a-z0-9-]+$/.test(jobId)) throw new Error(`Invalid Job definition ID: ${jobId}`);
  if (!/^[0-9a-f]{12}$/.test(idempotencyHash))
    throw new Error(`Invalid Job idempotency hash: ${idempotencyHash}`);
  return `${jobId}-${compactUtc(scheduledAt)}-${idempotencyHash}`;
}

/**
 * Directory of the fixed-name run, whose run ID is its item ID (PJR-XSZY). `exec claim`
 * creates it for a human task (and an agent task without a run record) and reuses it when the
 * task is claimed again. The constant name keeps the path short whatever the task ID length.
 */
export const FIXED_RUN_DIRECTORY = "fixed";

/** Whether a run ID names the item's fixed-name run. Legacy Job runs (`JBR-…`) keep their name. */
function isFixedNameRun(item: string, run: string): boolean {
  return run.toLowerCase() === item.toLowerCase() && !LEGACY_JOB_RUN_ID.test(run);
}

/**
 * Directory name of a run below its item directory (PJR-ZXC8). A run ID that starts with the
 * item ID (`PJR-AB12-<UTC>-<rand>` under `PJR-AB12/`, `job-x-<UTC>-<hash>` under `job-x/`)
 * drops the repeated item ID so the path stays within the Windows 260-character limit. A run
 * ID equal to the item ID takes `FIXED_RUN_DIRECTORY` (PJR-XSZY). Other run IDs are kept.
 */
export function runDirectoryName(itemId: string, runId: string): string {
  const item = pathSegment(itemId);
  const run = pathSegment(runId);
  if (isFixedNameRun(item, run)) return FIXED_RUN_DIRECTORY;
  const prefix = `${item}-`;
  if (
    run.length <= prefix.length ||
    run.slice(0, prefix.length).toLowerCase() !== prefix.toLowerCase()
  )
    return run;
  const rest = run.slice(prefix.length);
  return SHORT_RUN_DIRECTORY.test(rest) ? rest : run;
}

/**
 * Identifier part of a run directory that once had the item ID as its whole name (old schedule
 * runs whose run ID was the task ID, PJR-0E58). It is derived from the old name only, so the
 * migration is repeatable and readers can find the moved directory from the old name.
 */
export function itemNamedRunIdentifier(runName: string): string {
  return createHash("sha256").update(runName, "utf8").digest("hex").slice(0, 8);
}

/** `<UTC>-<identifier>` directory for a run that was named by its item ID (PJR-0E58). */
export function itemNamedRunDirectory(runName: string, startedAt: string): string {
  return `${compactUtc(startedAt)}-${itemNamedRunIdentifier(runName)}`;
}

/**
 * The directory that `runs/<origin>/<item>/<item>/` moved to, when that old directory is gone
 * and exactly one `<UTC>-<identifier>` directory derived from the old name exists.
 */
function movedItemNamedRun(itemDirectory: string, run: string): string | undefined {
  if (run !== basename(itemDirectory) || !existsSync(itemDirectory)) return undefined;
  if (existsSync(join(itemDirectory, run))) return undefined;
  const pattern = new RegExp(`^\\d{8}T\\d{6}Z-${itemNamedRunIdentifier(run)}$`);
  const moved = readdirSync(itemDirectory).filter((name) => pattern.test(name));
  return moved.length === 1 ? join(itemDirectory, moved[0]!) : undefined;
}

/** Whether a run directory below `itemId` holds the run `runId` (short or legacy name). */
export function isRunDirectoryOf(itemId: string, runId: string, directoryName: string): boolean {
  if (runId === directoryName) return true;
  if (
    runId === itemId &&
    new RegExp(`^\\d{8}T\\d{6}Z-${itemNamedRunIdentifier(runId)}$`).test(directoryName)
  )
    return true;
  try {
    return runDirectoryName(itemId, runId) === directoryName;
  } catch {
    return false;
  }
}

const RUN_REF_IN_PATH =
  /^(.*[\\/]runs[\\/](?:register|schedule|job)[\\/]([^\\/]+)[\\/])([^\\/]+)((?:[\\/].*)?)$/;

/**
 * Resolve a path recorded before `exec shorten-run-dirs` (PJR-ZXC8). Exec events are
 * append-only and keep the legacy run directory (`<item>/<item>-<UTC>-<rand>/`); when that
 * path is gone, the same file in the short directory is returned. Otherwise the path is
 * returned unchanged.
 */
export function resolveRunRecordRef(path: string): string {
  if (existsSync(path)) return path;
  const match = RUN_REF_IN_PATH.exec(path);
  if (!match) return path;
  const [, itemDirectory = "", item = "", run = "", rest = ""] = match;
  const legacyJob = LEGACY_JOB_RUN_ID.exec(item);
  if (legacyJob) return resolveLegacyJobRef(path, itemDirectory, legacyJob, run, rest);
  const itemNamed = movedItemNamedRun(itemDirectory.replace(/[\\/]$/, ""), run);
  if (itemNamed) return existsSync(`${itemNamed}${rest}`) ? `${itemNamed}${rest}` : path;
  let short: string;
  try {
    short = runDirectoryName(item, run);
  } catch {
    return path;
  }
  if (short === run) return path;
  const candidate = `${itemDirectory}${short}${rest}`;
  return existsSync(candidate) ? candidate : path;
}

/**
 * A legacy Job run (`runs/job/JBR-<slug>-<hash>/<run>/`) moved by `exec shorten-run-dirs` to
 * `runs/job/job-<slug>/<UTC>-<hash>[-review]/` (PJR-HXZ9). The scheduled time is not part of
 * the legacy ID, so the moved directory is found by its idempotency hash.
 */
function resolveLegacyJobRef(
  path: string,
  itemDirectory: string,
  legacy: RegExpExecArray,
  run: string,
  rest: string,
): string {
  const [, slug = "", hash = ""] = legacy;
  const jobDirectory = join(dirname(itemDirectory), `job-${slug.toLowerCase()}`);
  if (!existsSync(jobDirectory)) return path;
  // A review run named by its own `<UTC>-<rand>` run ID keeps its name.
  const own = join(jobDirectory, run);
  if (SHORT_RUN_DIRECTORY.test(run) && existsSync(`${own}${rest}`)) return `${own}${rest}`;
  const names = readdirSync(jobDirectory);
  const find = (suffix: string): string | undefined => {
    const pattern = new RegExp(`^\\d{8}T\\d{6}Z-${hash}${suffix}$`);
    const moved = names.filter((name) => pattern.test(name));
    return moved.length === 1 ? `${join(jobDirectory, moved[0]!)}${rest}` : undefined;
  };
  // An attempt the state did not refer to keeps its number (`<UTC>-<hash>-attempt-<n>`).
  const candidates = run.endsWith("-review")
    ? [find("-review")]
    : /^attempt-\d+$/.test(run)
      ? [find(`-${run}`), find("")]
      : [find("")];
  return candidates.find((candidate) => candidate !== undefined && existsSync(candidate)) ?? path;
}

function recordPathsIn(directory: string) {
  return {
    directory,
    plan: join(directory, "plan.md"),
    result: join(directory, "result.md"),
    evidence: join(directory, "evidence.json"),
    state: join(directory, "pipeline-state.json"),
    log: (name: string) => join(directory, basename(name)),
  };
}

export function planConventionsDirectory(executionPath: string): string {
  return join(executionPath, "conventions");
}

export function planConventionsPath(executionPath: string, hash: string): string {
  if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error(`Invalid conventions SHA-256: ${hash}`);
  return join(planConventionsDirectory(executionPath), `${hash}.txt`);
}

/**
 * All managed execution record paths. New runs use the short directory from
 * `runDirectoryName`; a run that already exists under its legacy name (the full run ID)
 * keeps that directory so in-flight and resumed runs stay in one place.
 */
export function runRecordPaths(
  executionPath: string,
  origin: RunOrigin,
  itemId: string,
  runId: string,
) {
  if (!RUN_ORIGINS.includes(origin)) throw new Error(`Invalid run origin: ${origin}`);
  const itemDirectory = runItemDirectory(executionPath, origin, itemId);
  const short = join(itemDirectory, runDirectoryName(itemId, runId));
  const legacy = join(itemDirectory, pathSegment(runId));
  const directory = short !== legacy && !existsSync(short) && existsSync(legacy) ? legacy : short;
  if (existsSync(directory)) return recordPathsIn(directory);
  // A run named by its item ID may have moved to `<UTC>-<identifier>` (PJR-0E58).
  return recordPathsIn(movedItemNamedRun(itemDirectory, basename(legacy)) ?? directory);
}

export function recordIdentity(taskId: string, origin?: RunOrigin) {
  const local = taskId.replace(/^[^:]+:/, "");
  const inferred =
    origin ??
    (/^pjr-/i.test(local)
      ? "register"
      : /^JBR-/i.test(local) || JOB_RUN_ID.test(local)
        ? "job"
        : "schedule");
  // A Job run lives below its definition ID; a legacy `JBR-` run keeps its own directory.
  const jobItem = (): string => JOB_RUN_ID.exec(local)?.[1] ?? local.replace(/-review$/, "");
  const itemId =
    inferred === "register"
      ? (local.match(/^pjr-[a-z0-9]+/i)?.[0] ?? local).toUpperCase()
      : inferred === "job"
        ? jobItem()
        : local;
  return { origin: inferred, itemId };
}

export function runItemDirectory(executionPath: string, origin: RunOrigin, itemId: string): string {
  return join(runRecordsDirectory(executionPath), origin, pathSegment(itemId));
}

export function taskRecordPaths(
  executionPath: string,
  taskId: string,
  runId = taskId,
  origin?: RunOrigin,
) {
  const identity = recordIdentity(taskId, origin);
  return runRecordPaths(executionPath, identity.origin, identity.itemId, runId);
}

export function taskEvidencePaths(executionPath: string, taskId: string, runId: string) {
  const records = taskRecordPaths(executionPath, taskId, runId);
  return { directory: records.directory, evidence: records.evidence, state: records.state };
}

export function runRecordPrefixes(executionPath: string, taskId: string, runId: string): string[] {
  return [`${taskRecordPaths(executionPath, taskId, runId).directory.replaceAll("\\", "/")}/`];
}

type OnUnreadable = (path: string, error: unknown) => void;

/** With `onUnreadable`, a directory that cannot be read is reported and skipped. */
function filesBelow(path: string, onUnreadable?: OnUnreadable): string[] {
  if (!existsSync(path)) return [];
  let entries: Dirent[];
  try {
    entries = readdirSync(path, { withFileTypes: true });
  } catch (error) {
    if (!onUnreadable) throw error;
    onUnreadable(path, error);
    return [];
  }
  return entries
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      const child = join(path, entry.name);
      if (entry.isDirectory()) return filesBelow(child, onUnreadable);
      return entry.isFile() ? [child] : [];
    });
}

export function listRunRecords(
  executionPath: string,
  kind: RecordKind,
  onUnreadable?: OnUnreadable,
): string[] {
  return filesBelow(join(executionPath, "runs"), onUnreadable).filter(
    (path) => basename(path) === `${kind}.md`,
  );
}

/**
 * One-shot snapshot of the run record tree. Build one per generation and discard it;
 * it never refreshes, so it must not outlive the run that created it.
 */
export class RunRecordIndex {
  private readonly files: string[];
  private readonly namespaces = new Map<string, Record<string, unknown> | undefined>();
  private readonly times = new Map<string, number>();

  constructor(
    private readonly executionPath: string,
    onUnreadable?: OnUnreadable,
  ) {
    this.files = filesBelow(join(executionPath, "runs"), onUnreadable);
  }

  find(kind: RecordKind, taskOrStem: string): string | undefined {
    const identity = recordIdentity(taskOrStem);
    const itemDirectory = runItemDirectory(this.executionPath, identity.origin, identity.itemId);
    const itemPrefix = `${itemDirectory}${sep}`;
    const itemFiles = this.files.filter((path) => path.startsWith(itemPrefix));
    const scope = itemFiles.length > 0 || existsSync(itemDirectory) ? itemFiles : this.files;
    const matches = scope
      .filter((path) => basename(path) === `${kind}.md`)
      .filter(
        (path) => matchesRunName(path, taskOrStem) || this.namespace(path)?.task_id === taskOrStem,
      );
    return matches
      .sort((a, b) => this.time(kind, a) - this.time(kind, b) || a.localeCompare(b))
      .at(-1);
  }

  private namespace(path: string): Record<string, unknown> | undefined {
    if (!this.namespaces.has(path)) {
      try {
        this.namespaces.set(path, readSpecdojoNamespace(readFileSync(path, "utf8")));
      } catch {
        this.namespaces.set(path, undefined);
      }
    }
    return this.namespaces.get(path);
  }

  private time(kind: RecordKind, path: string): number {
    const cached = this.times.get(path);
    if (cached !== undefined) return cached;
    let value: number | undefined;
    if (kind === "result") {
      const started = this.namespace(path)?.started_at;
      const timestamp = startedAtMillis(started);
      if (Number.isFinite(timestamp)) value = timestamp;
    }
    if (value === undefined) {
      const stat = statSync(path);
      value = stat.birthtimeMs || stat.mtimeMs;
    }
    this.times.set(path, value);
    return value;
  }
}

/** Read started_at as milliseconds whether YAML parsed it as a Date or kept it as a string. */
function startedAtMillis(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  return typeof value === "string" ? Date.parse(value) : NaN;
}

/** Find the latest run for an item, or a run with the requested stem. */
export function findRunRecord(
  executionPath: string,
  kind: RecordKind,
  taskOrStem: string,
  index?: RunRecordIndex,
): string | undefined {
  if (index) return index.find(kind, taskOrStem);
  const identity = recordIdentity(taskOrStem);
  const itemDirectory = runItemDirectory(executionPath, identity.origin, identity.itemId);
  const newFiles = filesBelow(
    existsSync(itemDirectory) ? itemDirectory : join(executionPath, "runs"),
  ).filter((path) => basename(path) === `${kind}.md`);
  const matches = newFiles.filter((path) => {
    if (matchesRunName(path, taskOrStem)) return true;
    try {
      return readSpecdojoNamespace(readFileSync(path, "utf8")).task_id === taskOrStem;
    } catch {
      return false;
    }
  });
  const latest = (paths: string[]) =>
    paths
      .sort((a, b) => {
        const time = (path: string) => {
          if (kind === "result") {
            try {
              const started = readSpecdojoNamespace(readFileSync(path, "utf8")).started_at;
              const timestamp = startedAtMillis(started);
              if (Number.isFinite(timestamp)) return timestamp;
            } catch {
              /* Fall back to the file timestamp for malformed historical records. */
            }
          }
          return statSync(path).birthtimeMs || statSync(path).mtimeMs;
        };
        return time(a) - time(b) || a.localeCompare(b);
      })
      .at(-1);
  return latest(matches);
}

export function recordPathForRead(
  executionPath: string,
  kind: RecordKind,
  taskOrStem: string,
): string {
  return (
    findRunRecord(executionPath, kind, taskOrStem) ??
    taskRecordPaths(executionPath, taskOrStem)[kind]
  );
}

export function isRunRecordPath(path: string): boolean {
  return /(?:^|\/)runs\/(?:register|schedule|job)\/[^/]+\/[^/]+\//.test(path.replaceAll("\\", "/"));
}

/** Metrics of the parent validations, appended while they run (load and memory included). */
export const VALIDATION_METRICS_FILE = "parent-validation-metrics.jsonl";

function isRunLogName(name: string): boolean {
  return name.endsWith(".log") || name === VALIDATION_METRICS_FILE;
}

/**
 * Logs and metrics of a run or a trial. They stay on the machine that ran the agent and never
 * enter a commit; the evidence keeps the summary, the times and the end of a failed output.
 */
export function isRunLogPath(path: string): boolean {
  const normalized = path.replaceAll("\\", "/");
  return (
    isRunLogName(normalized.slice(normalized.lastIndexOf("/") + 1)) &&
    (isRunRecordPath(normalized) || /(?:^|\/)exec\/trials\/(?:[^/]+\/){3}[^/]+$/.test(normalized))
  );
}

/** Whether a run directory holds nothing but logs, as left by a run whose records are not here. */
export function isLogOnlyRunDirectory(directory: string): boolean {
  if (!existsSync(directory)) return false;
  const entries = readdirSync(directory, { withFileTypes: true });
  return entries.length > 0 && entries.every((entry) => entry.isFile() && isRunLogName(entry.name));
}

/**
 * Run ID of a record. A short run directory (`<UTC>-<rand>`) gets its item ID back as written
 * (`PJR-AB12-<UTC>-<rand>`, `job-x-<UTC>-<hash>`, `<task ID>-<UTC>-<rand>`), so the stem
 * keeps the doc id unique and maps back to the same directory through `runRecordPaths`.
 * The run ID kept in the run's `pipeline-state.json` wins, so a run recorded with the
 * lowercase register prefix before PJR-HXZ9 (`pjr-ab12-…`) keeps its own run ID.
 */
export function recordStem(path: string): string {
  if (!isRunRecordPath(path)) return basename(path).replace(/-(plan|result)\.md$/, "");
  const run = basename(dirname(path));
  const item = basename(dirname(dirname(path)));
  // The fixed-name run keeps the stem it had as `<item>/<item>/` (PJR-XSZY).
  if (run === FIXED_RUN_DIRECTORY) return item;
  if (!SHORT_RUN_DIRECTORY.test(run)) return run;
  const recorded = recordedRunId(dirname(path));
  if (recorded && isRunDirectoryOf(item, recorded, run)) return recorded;
  return `${item}-${run}`;
}

function recordedRunId(directory: string): string | undefined {
  const state = join(directory, "pipeline-state.json");
  if (!existsSync(state)) return undefined;
  try {
    const runId: unknown = JSON.parse(readFileSync(state, "utf8")).run_id;
    return typeof runId === "string" ? runId : undefined;
  } catch {
    // A malformed state is diagnosed by its reader; the directory name still names the run.
    return undefined;
  }
}

/** Whether a record under runs/ belongs to a run named by a stem or a run ID. */
function matchesRunName(path: string, name: string): boolean {
  if (recordStem(path) === name) return true;
  return (
    isRunRecordPath(path) &&
    isRunDirectoryOf(basename(dirname(dirname(path))), name, basename(dirname(path)))
  );
}
export function resultForPlan(planPath: string): string {
  return isRunRecordPath(planPath)
    ? join(dirname(planPath), "result.md")
    : planPath.replace(/-plan\.md$/, "-result.md");
}
export function recordRef(executionPath: string, path: string): string {
  return relative(executionPath, path).replaceAll("\\", "/");
}
export function runnerRecordPrefixes(executionPath: string): string[] {
  return [planConventionsDirectory(executionPath), join(executionPath, "runs")].map(
    (path) => `${path.replaceAll("\\", "/")}/`,
  );
}
export function taskRecordPrefixes(executionPath: string, taskId: string): string[] {
  const identity = recordIdentity(taskId);
  return [
    planConventionsDirectory(executionPath),
    runItemDirectory(executionPath, identity.origin, identity.itemId),
  ].map((path) => `${path.replaceAll("\\", "/")}/`);
}
export function resumeStatePaths(executionPath: string, taskId: string): string[] {
  const identity = recordIdentity(taskId);
  return filesBelow(runItemDirectory(executionPath, identity.origin, identity.itemId)).filter(
    (path) => basename(path) === "pipeline-state.json",
  );
}
export function runEvidencePath(statePath: string): string {
  return join(dirname(statePath), "evidence.json");
}
export function runLogPath(statePath: string, name: string): string {
  return join(dirname(statePath), basename(name));
}

export function executionRecordLink(file: string, kind: RecordKind): string {
  return join(
    "..",
    "exec",
    file.includes("/") ? file : `${kind === "plan" ? "plans" : "results"}/${file}`,
  ).replaceAll("\\", "/");
}

export function isPlanOrResultRecord(path: string): boolean {
  // Recognize obsolete names for commit-scope protection without reading that layout.
  return (
    /(?:^|\/)exec\/(?:plans|results)\//.test(path.replaceAll("\\", "/")) ||
    (isRunRecordPath(path) && /\/(plan|result)\.md$/.test(path.replaceAll("\\", "/")))
  );
}
export function isOtherRunRecord(path: string, resultPath: string): boolean {
  return isRunRecordPath(path) && dirname(path) !== dirname(resultPath);
}

/** Archive a checkpoint; keep original logs only when the next stage retains their refs. */
export function snapshotRunAttempt(
  statePath: string,
  retainedLogRefs: readonly { path: string }[] = [],
): void {
  if (!existsSync(statePath)) return;
  const directory = dirname(statePath);
  let attempt = 1;
  while (existsSync(join(directory, `pipeline-state.attempt-${attempt}.json`))) attempt++;
  const names = readdirSync(directory).filter(
    (file) =>
      !file.includes(".attempt-") &&
      (file === "pipeline-state.json" || file === "evidence.json" || file.endsWith(".log")),
  );
  const retainedLogs = new Set(
    retainedLogRefs.map((ref) => basename(ref.path.replaceAll("\\", "/"))),
  );
  const archivedLogs = new Map<string, string>();
  for (const name of names.filter((file) => file.endsWith(".log"))) {
    archivedLogs.set(name, `${name.slice(0, -4)}.attempt-${attempt}.log`);
  }
  for (const name of names) {
    const dot = name.lastIndexOf(".");
    const destination = join(
      directory,
      `${name.slice(0, dot)}.attempt-${attempt}${name.slice(dot)}`,
    );
    if (name.endsWith(".log") && !retainedLogs.has(name)) {
      renameSync(join(directory, name), destination);
    } else {
      copyFileSync(join(directory, name), destination);
    }
    if (name === "evidence.json") {
      try {
        const evidence = JSON.parse(readFileSync(destination, "utf8"));
        if (Array.isArray(evidence.log_refs)) {
          evidence.log_refs = evidence.log_refs.map((ref: { path: string }) => {
            const refName = basename(ref.path.replaceAll("\\", "/"));
            const archivedName = archivedLogs.get(refName);
            return {
              ...ref,
              path: archivedName
                ? `${ref.path.slice(0, -refName.length)}${archivedName}`
                : ref.path,
            };
          });
          writeFileSync(destination, `${JSON.stringify(evidence, null, 2)}\n`);
        }
      } catch {
        /* Preserve malformed evidence verbatim for diagnosis. */
      }
    }
  }
}

export function resolveRunPlanRef(executionPath: string, ref: string): string {
  return ref.replaceAll("\\", "/").startsWith("runs/") ? resolve(executionPath, ref) : resolve(ref);
}
