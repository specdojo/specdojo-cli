import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { writeJsonAtomic } from "../shared/fs.js";
import {
  isLiveLock,
  releaseLock,
  tryAcquireLock,
  type LockHandle,
  delay,
} from "../shared/cross-process-lock.js";
import { parseIntegrationBranchOverrides } from "./task-repos.js";
import { EXEC_STOP_EXIT_CODE } from "./stop-request.js";

/**
 * Exec queue: an ordered reservation of existing specdojo commands (PJR-1565).
 *
 * A step is one of a fixed set of command kinds. Its argv is passed to the specdojo CLI without a
 * shell, so a queue cannot run arbitrary shell. Each lane awaits its previous child process;
 * different lanes may run concurrently up to the configured limit.
 */

/**
 * Version of the queue record. Raise it when a key changes its meaning, type or requiredness, when
 * a key is deleted or renamed, or when an added key is a constraint that is unsafe to ignore (an
 * older CLI ignores unknown keys). Do not raise it for a key that is safe to ignore, or for a new
 * value below (an older CLI refuses the record). See the record-event-versioning guide.
 */
const QUEUE_RECORD_VERSION = 1;

const STEP_KINDS = ["grade", "exec-run", "exec-resume", "post-integration"] as const;
const FAILURE_POLICIES = ["stop", "continue"] as const;
const STEP_STATUSES = ["pending", "running", "succeeded", "failed", "removed"] as const;
const QUEUE_STATES = [
  "pending",
  "running",
  "stopped",
  "succeeded",
  "completed_with_failures",
  "cancelled",
] as const;

export type QueueStepKind = (typeof STEP_KINDS)[number];
export type QueueOnFailure = (typeof FAILURE_POLICIES)[number];
export type QueueStepStatus = (typeof STEP_STATUSES)[number];
export type QueueState = (typeof QUEUE_STATES)[number];

export type QueueStep = {
  index: number;
  lane?: string;
  kind: QueueStepKind;
  /** specdojo CLI argv for `grade` / `exec-run` / `exec-resume`; `["build-dist"]` for `post-integration`. */
  argv: string[];
  on_failure: QueueOnFailure;
  status: QueueStepStatus;
  started_at?: string;
  completed_at?: string;
  exit_code?: number | null;
  summary?: string;
};

export type QueueLane = { defaults: string[] };
export type QueueStepInput = { spec: string; onFailure: QueueOnFailure; lane?: string };

export type QueueRecord = {
  version: typeof QUEUE_RECORD_VERSION;
  queue_id: string;
  project_id: string;
  created_at: string;
  updated_at: string;
  state: QueueState;
  steps: QueueStep[];
  lanes?: Record<string, QueueLane>;
  parallel?: number;
  on_lane_failure?: QueueOnFailure;
  /** 1-based index of the step that stopped the queue. */
  stopped_step?: number;
  reason?: string;
};

export type QueueStepOutcome = { exitCode: number | null; summary: string };
export type QueueStepExecutor = (step: QueueStep, record: QueueRecord) => Promise<QueueStepOutcome>;

/**
 * `exec stop --queue` hooks (PJR-32PN). `pending` returns the request message while a request is
 * open; `finish` is called once when the queue stops for it, with the step it stopped at.
 */
export type QueueStopHooks = {
  pending: () => string | undefined;
  finish: (stoppedStep: number) => void;
};

const QUEUE_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;
const FINISHED_STATES: readonly QueueState[] = [
  "succeeded",
  "completed_with_failures",
  "cancelled",
];
const APPEND_POLL_MS = 500;
const REJECTED_EXEC_RUN_OPTIONS = ["--job", "--plan"];
const EXEC_RUN_TARGET_OPTIONS = ["--register", "--register-filter", "--auto", "--task"];

export function queuesDirectory(executionPath: string): string {
  return join(executionPath, "queues");
}

export function queueRecordPath(executionPath: string, queueId: string): string {
  return join(queuesDirectory(executionPath), `${queueId}.json`);
}

/** Runtime lock under `exec/.locks/`, which Git already ignores. */
export function queueLockPath(executionPath: string, queueId: string): string {
  return join(executionPath, "exec", ".locks", `queue-${queueId}.lock`);
}

export function validateQueueId(queueId: string): string {
  if (!QUEUE_ID_PATTERN.test(queueId)) {
    throw new Error(
      `Invalid queue id: ${queueId} (use lowercase letters, digits and hyphens, up to 64 characters)`,
    );
  }
  return queueId;
}

// 新しい queue の ID の付け方（PJR-NKM7）: `<YYYYMMDD>-<topic>`（例: `20261206-night-grade`）。
// 日付を頭に置き、ファイル名の並びが作った日の順になるようにする。既存の ID は変えずに使える。
const QUEUE_ID_NAMING = /^\d{8}-[a-z0-9][a-z0-9-]*$/;

/**
 * `exec queue add` の案内。ID が `<YYYYMMDD>-<topic>` の形でなければ、`now` の UTC の日付を
 * 頭に付けた ID を勧める文を返す。形に合っていれば undefined。
 */
export function queueIdNamingAdvice(queueId: string, now: Date = new Date()): string | undefined {
  if (QUEUE_ID_NAMING.test(queueId)) return undefined;
  const date = now.toISOString().slice(0, 10).replaceAll("-", "");
  const topic = queueId.replace(/(?:^|-)\d{4}-\d{2}-\d{2}(?=-|$)/g, "").replace(/^-+|-+$/g, "");
  const suggestion = `${date}-${topic || "queue"}`.slice(0, 64).replace(/-+$/, "");
  return (
    `Queue id ${queueId} does not follow <YYYYMMDD>-<topic>; ` +
    `name new queues like ${suggestion} so they sort by the day they were made`
  );
}

function hasOption(argv: readonly string[], option: string): boolean {
  return argv.some((token) => token === option || token.startsWith(`${option}=`));
}

/**
 * Parse one `--step` value. The value is split on whitespace only; quoting is not supported, and
 * the leading words select the step kind from the allowlist.
 */
export function parseQueueStepSpec(
  spec: string,
  onFailure: QueueOnFailure,
  index: number,
  projectId: string,
): QueueStep {
  const where = `step ${index}`;
  const allTokens = spec.trim().split(/\s+/).filter(Boolean);
  // `exec queue status` prints steps as `specdojo exec run ...`, so accept that spelling too.
  const tokens = allTokens[0] === "specdojo" ? allTokens.slice(1) : allTokens;
  if (tokens.some((token) => /["'`\\]/.test(token))) {
    throw new Error(`${where}: quotes and backslashes are not supported (no shell is used)`);
  }
  const head = tokens.slice(0, 2).join(" ");
  const rest = tokens.slice(2);
  const base = { index, on_failure: onFailure, status: "pending" as const };
  const withProject = (argv: string[]): string[] =>
    hasOption(argv, "--project") ? argv : [...argv, "--project", projectId];
  if (head === "grade run") {
    return { ...base, kind: "grade", argv: withProject(["grade", "run", ...rest]) };
  }
  if (head === "exec run") {
    const rejected = REJECTED_EXEC_RUN_OPTIONS.find((option) => hasOption(rest, option));
    if (rejected) throw new Error(`${where}: exec run ${rejected} is not supported in a queue`);
    if (!EXEC_RUN_TARGET_OPTIONS.some((option) => hasOption(rest, option))) {
      throw new Error(
        `${where}: exec run needs one of ${EXEC_RUN_TARGET_OPTIONS.join(", ")} (register or schedule)`,
      );
    }
    return { ...base, kind: "exec-run", argv: withProject(["exec", "run", ...rest]) };
  }
  if (head === "exec resume") {
    // A queue step resumes one schedule task; resuming everything or by due time has no fixed target.
    if (!hasOption(rest, "--task")) {
      throw new Error(`${where}: exec resume needs --task <task-id> in a queue`);
    }
    const rejected = ["--due", "--dry-run"].find((option) => hasOption(rest, option));
    if (rejected) throw new Error(`${where}: exec resume ${rejected} is not supported in a queue`);
    return { ...base, kind: "exec-resume", argv: withProject(["exec", "resume", ...rest]) };
  }
  if (head === "post-integration build-dist" && rest.length === 0) {
    return { ...base, kind: "post-integration", argv: ["build-dist"] };
  }
  throw new Error(
    `${where}: unsupported step: ${spec.trim() || "(empty)"} (allowed: "grade run ...", "exec run ...", "exec resume --task <task-id>", "post-integration build-dist")`,
  );
}

export function createQueueRecord(params: {
  queueId: string;
  projectId: string;
  steps: ReadonlyArray<QueueStepInput>;
  lanes?: Record<string, QueueLane>;
  parallel?: number;
  onLaneFailure?: QueueOnFailure;
  now?: string;
}): QueueRecord {
  validateQueueId(params.queueId);
  if (params.steps.length === 0) throw new Error("A queue needs at least one --step");
  validateQueueSettings(params.parallel, params.lanes);
  const now = params.now ?? new Date().toISOString();
  return {
    version: QUEUE_RECORD_VERSION,
    queue_id: params.queueId,
    project_id: params.projectId,
    created_at: now,
    updated_at: now,
    state: "pending",
    steps: params.steps.map((step, offset) =>
      makeStep(step, offset + 1, params.projectId, params.lanes),
    ),
    ...(params.lanes ? { lanes: params.lanes } : {}),
    ...(params.parallel ? { parallel: params.parallel } : {}),
    ...(params.onLaneFailure ? { on_lane_failure: params.onLaneFailure } : {}),
  };
}

const DEFAULT_OPTIONS = [
  "--executor-by",
  "--reporter-by",
  "--fallback-executor-by",
  "--fallback-reporter-by",
  "--integration-branch",
  "--on-rate-limit",
];

function validateQueueSettings(parallel: unknown, lanes: unknown): void {
  if (
    parallel !== undefined &&
    (!Number.isSafeInteger(parallel) || Number(parallel) < 1 || Number(parallel) > 32)
  ) {
    throw new Error("Queue --parallel must be an integer from 1 to 32");
  }
  if (lanes === undefined) return;
  if (!isRecord(lanes)) throw new Error("Invalid queue lanes");
  for (const [name, lane] of Object.entries(lanes)) {
    validateQueueId(name);
    if (!isRecord(lane) || !Array.isArray(lane.defaults) || lane.defaults.length % 2 !== 0)
      throw new Error(`Invalid defaults for lane ${name}`);
    for (let i = 0; i < lane.defaults.length; i += 2) {
      if (
        !DEFAULT_OPTIONS.includes(String(lane.defaults[i])) ||
        typeof lane.defaults[i + 1] !== "string" ||
        !lane.defaults[i + 1] ||
        /\s/.test(lane.defaults[i + 1]) ||
        lane.defaults[i + 1].startsWith("-")
      ) {
        throw new Error(`Invalid defaults for lane ${name}`);
      }
      if (lane.defaults[i] === "--integration-branch")
        parseIntegrationBranchOverrides(lane.defaults[i + 1]);
      if (
        lane.defaults[i] === "--on-rate-limit" &&
        !["stop", "wait", "fallback"].includes(lane.defaults[i + 1])
      )
        throw new Error(`Invalid rate-limit policy for lane ${name}`);
    }
  }
}

function makeStep(
  input: QueueStepInput,
  index: number,
  projectId: string,
  lanes?: Record<string, QueueLane>,
): QueueStep {
  const step = parseQueueStepSpec(input.spec, input.onFailure, index, projectId);
  if (input.lane) step.lane = validateQueueId(input.lane);
  // Resolve defaults once, so appending to a lane cannot change an existing reservation.
  if (step.kind === "exec-run") {
    const defaults = lanes?.[input.lane ?? "default"]?.defaults ?? [];
    const register =
      hasOption(step.argv, "--register") || hasOption(step.argv, "--register-filter");
    const singleAgent = hasOption(step.argv, "--by");
    for (let i = 0; i < defaults.length; i += 2) {
      const option = defaults[i];
      const value = defaults[i + 1];
      // `exec run` rejects these combinations, so the lane default does not apply to the step.
      if (option === "--integration-branch" && !register) continue;
      if (option === "--executor-by" && singleAgent) continue;
      const explicit =
        option === "--integration-branch"
          ? step.argv.some(
              (token, offset) =>
                (token === option &&
                  step.argv[offset + 1]?.split("=")[0] === value.split("=")[0]) ||
                token.startsWith(`${option}=${value.split("=")[0]}=`),
            )
          : hasOption(step.argv, option);
      if (!explicit) step.argv.push(option, value);
    }
    // Integration targets exist only in worktree mode; do not depend on run.register_execution.
    if (
      register &&
      defaults.includes("--integration-branch") &&
      !hasOption(step.argv, "--worktree") &&
      !hasOption(step.argv, "--in-place")
    ) {
      step.argv.push("--worktree");
    }
  }
  return step;
}

/** Short record lock shared by live edits and the scheduler's claims/completions. */
async function updateQueue(
  path: string,
  update: (record: QueueRecord) => void,
): Promise<QueueRecord> {
  const record = loadQueueRecord(path);
  const lockDir = `${queueLockPath(executionPathOfRecord(path), record.queue_id)}.edit`;
  mkdirSync(dirname(lockDir), { recursive: true });
  let handle: LockHandle | null = null;
  while (!handle) {
    handle = tryAcquireLock(lockDir, { actor: "exec-queue-edit" });
    if (!handle) await delay(10);
  }
  try {
    const latest = loadQueueRecord(path);
    update(latest);
    latest.updated_at = new Date().toISOString();
    writeQueueRecord(path, latest);
    return latest;
  } finally {
    releaseLock(handle);
  }
}

export async function appendQueueSteps(
  path: string,
  steps: readonly QueueStepInput[],
  lanes?: Record<string, QueueLane>,
): Promise<QueueRecord> {
  if (!steps.length) throw new Error("Append needs at least one --step");
  return updateQueue(path, (record) => {
    if (isQueueFinished(record))
      throw new Error(`Queue ${record.queue_id} is already ${record.state}`);
    validateQueueSettings(record.parallel, lanes);
    const merged = { ...record.lanes };
    for (const [name, lane] of Object.entries(lanes ?? {})) {
      const defaults = [...(merged[name]?.defaults ?? [])];
      for (let i = 0; i < lane.defaults.length; i += 2) {
        const option = lane.defaults[i];
        const value = lane.defaults[i + 1];
        for (let j = defaults.length - 2; j >= 0; j -= 2) {
          if (
            defaults[j] === option &&
            (option !== "--integration-branch" ||
              defaults[j + 1].split("=")[0] === value.split("=")[0])
          )
            defaults.splice(j, 2);
        }
        defaults.push(option, value);
      }
      merged[name] = { defaults };
    }
    const start = Math.max(0, ...record.steps.map((step) => step.index));
    record.steps.push(
      ...steps.map((step, offset) => makeStep(step, start + offset + 1, record.project_id, merged)),
    );
    record.lanes = merged;
  });
}

export async function removeQueueStep(path: string, index: number): Promise<QueueRecord> {
  return updateQueue(path, (record) => {
    if (isQueueFinished(record))
      throw new Error(`Queue ${record.queue_id} is already ${record.state}`);
    const step = record.steps.find((entry) => entry.index === index);
    if (!step || step.status !== "pending") throw new Error(`Step ${index} is not pending`);
    step.status = "removed";
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isQueueStep(value: unknown): value is QueueStep {
  return (
    isRecord(value) &&
    typeof value.index === "number" &&
    (STEP_KINDS as readonly string[]).includes(String(value.kind)) &&
    Array.isArray(value.argv) &&
    value.argv.every((token) => typeof token === "string") &&
    (FAILURE_POLICIES as readonly string[]).includes(String(value.on_failure)) &&
    (STEP_STATUSES as readonly string[]).includes(String(value.status)) &&
    (value.lane === undefined ||
      (typeof value.lane === "string" && QUEUE_ID_PATTERN.test(value.lane)))
  );
}

/**
 * Name the first value this CLI does not know. New values do not raise the record version, so this
 * is how a reader learns that a newer CLI may have written the record.
 */
function unknownQueueValue(value: Record<string, unknown>): string | undefined {
  const unknown = (label: string, entry: unknown, known: readonly string[]): string | undefined =>
    typeof entry === "string" && !known.includes(entry)
      ? `unknown ${label} ${JSON.stringify(entry)}`
      : undefined;
  const state = unknown("state", value.state, QUEUE_STATES);
  if (state || !Array.isArray(value.steps)) return state;
  for (const step of value.steps.filter(isRecord)) {
    const found =
      unknown("step kind", step.kind, STEP_KINDS) ??
      unknown("step status", step.status, STEP_STATUSES) ??
      unknown("step on_failure", step.on_failure, FAILURE_POLICIES);
    if (found) return found;
  }
  return undefined;
}

export function parseQueueRecord(value: unknown, source: string): QueueRecord {
  // Check the version first: the rest of a newer record may have any shape.
  if (isRecord(value) && Number.isSafeInteger(value.version)) {
    const version = Number(value.version);
    if (version > QUEUE_RECORD_VERSION) {
      throw new Error(
        `Queue record is newer than this specdojo CLI: ${source} ` +
          `(record version ${version}, supported version ${QUEUE_RECORD_VERSION}); ` +
          "update the specdojo CLI to read or run this queue",
      );
    }
  }
  if (
    !isRecord(value) ||
    value.version !== QUEUE_RECORD_VERSION ||
    typeof value.queue_id !== "string" ||
    typeof value.project_id !== "string" ||
    typeof value.created_at !== "string" ||
    typeof value.updated_at !== "string" ||
    !(QUEUE_STATES as readonly string[]).includes(String(value.state)) ||
    !Array.isArray(value.steps) ||
    !value.steps.every(isQueueStep)
  ) {
    const unknown =
      isRecord(value) && value.version === QUEUE_RECORD_VERSION
        ? unknownQueueValue(value)
        : undefined;
    throw new Error(
      `Invalid queue record: ${source}` +
        (unknown
          ? ` (${unknown}; if a newer specdojo CLI wrote this queue, update the specdojo CLI)`
          : ""),
    );
  }
  validateQueueSettings(value.parallel, value.lanes);
  if (
    value.on_lane_failure !== undefined &&
    !["stop", "continue"].includes(String(value.on_lane_failure))
  ) {
    throw new Error(`Invalid queue failure policy: ${source}`);
  }
  const indices = value.steps.map((step) => step.index);
  if (
    indices.some((index) => !Number.isSafeInteger(index) || index < 1) ||
    new Set(indices).size !== indices.length
  ) {
    throw new Error(`Invalid queue step indices: ${source}`);
  }
  return value as QueueRecord;
}

/**
 * A cancellation has its own file, because the runner keeps rewriting the record while the queue
 * runs. `created_at` ties it to one queue: a later queue with the same id is not cancelled.
 */
type QueueCancellation = { created_at: string; reason: string };

function executionPathOfRecord(recordPath: string): string {
  return dirname(dirname(recordPath));
}

function queueCancellationPath(recordPath: string, queueId: string): string {
  return join(executionPathOfRecord(recordPath), "exec", ".locks", `queue-${queueId}.cancel.json`);
}

function withCancellation(recordPath: string, record: QueueRecord): QueueRecord {
  if (isQueueFinished(record)) return record;
  const path = queueCancellationPath(recordPath, record.queue_id);
  if (!existsSync(path)) return record;
  const cancellation = readQueueJson(path) as Partial<QueueCancellation> | null;
  if (cancellation?.created_at !== record.created_at) return record;
  return { ...record, state: "cancelled", reason: String(cancellation.reason ?? "") };
}

function readQueueJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(`Invalid queue record JSON: ${path}`, { cause: error });
  }
}

export function loadQueueRecord(path: string): QueueRecord {
  if (!existsSync(path)) throw new Error(`Queue not found: ${path}`);
  return withCancellation(path, parseQueueRecord(readQueueJson(path), path));
}

export function writeQueueRecord(path: string, record: QueueRecord): void {
  mkdirSync(dirname(path), { recursive: true });
  writeJsonAtomic(path, record);
}

export function listQueueRecords(executionPath: string): {
  records: QueueRecord[];
  errors: string[];
} {
  const directory = queuesDirectory(executionPath);
  if (!existsSync(directory)) return { records: [], errors: [] };
  const records: QueueRecord[] = [];
  const errors: string[] = [];
  for (const name of readdirSync(directory)
    .filter((entry) => entry.endsWith(".json"))
    .sort()) {
    try {
      records.push(loadQueueRecord(join(directory, name)));
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  return { records, errors };
}

export function isQueueFinished(record: QueueRecord): boolean {
  return FINISHED_STATES.includes(record.state);
}

export function queueStepDisplay(step: QueueStep): string {
  return step.kind === "post-integration"
    ? "post-integration build-dist"
    : `specdojo ${step.argv.join(" ")}`;
}

/** `[lane] ` for a queue whose steps use two or more lanes; empty for a single-lane queue. */
export function queueStepLaneLabel(record: QueueRecord, step: QueueStep): string {
  const lanes = new Set(record.steps.map((entry) => entry.lane ?? "default"));
  return lanes.size > 1 ? `[${step.lane ?? "default"}] ` : "";
}

/** Steps to run on this invocation: unfinished steps, plus the failed step that stopped it. */
function stepNeedsRun(step: QueueStep): boolean {
  if (step.status === "succeeded" || step.status === "removed") return false;
  return !(step.status === "failed" && step.on_failure === "continue");
}

/**
 * Wait until a running step ends, or until steps are appended: an appended step of an idle lane
 * must start without waiting for the other lanes.
 */
function waitForStepEndOrAppend(
  active: ReadonlyMap<number, Promise<void>>,
  recordPath: string,
  knownSteps: number,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setInterval(() => {
      try {
        if (loadQueueRecord(recordPath).steps.length === knownSteps) return;
        clearInterval(timer);
        resolve();
      } catch (error) {
        clearInterval(timer);
        reject(error);
      }
    }, APPEND_POLL_MS);
    void Promise.race(active.values())
      .then(resolve, reject)
      .finally(() => clearInterval(timer));
  });
}

export class QueueBusyError extends Error {
  constructor(queueId: string, lockDir: string) {
    super(`Queue ${queueId} is already running (lock: ${lockDir})`);
    this.name = "QueueBusyError";
  }
}

/**
 * Run a queue's steps in order. A stopped queue resumes at the failed step, and a step left
 * `running` by a runner that died is run again. Cancellation is checked before each step.
 */
export async function runQueue(params: {
  recordPath: string;
  lockDir: string;
  execute: QueueStepExecutor;
  log?: (line: string) => void;
  acquire?: (lockDir: string) => LockHandle | null;
  release?: (handle: LockHandle) => void;
  stop?: QueueStopHooks;
  maxParallel?: number;
}): Promise<QueueRecord> {
  const log = params.log ?? ((line: string) => process.stdout.write(line));
  const initial = loadQueueRecord(params.recordPath);
  const acquire =
    params.acquire ??
    ((lockDir: string) =>
      tryAcquireLock(lockDir, { actor: "exec-queue", label: `queue ${initial.queue_id}` }));
  const release = params.release ?? releaseLock;
  if (isQueueFinished(initial)) {
    log(`[queue] ${initial.queue_id}: already ${initial.state}\n`);
    return initial;
  }
  mkdirSync(dirname(params.lockDir), { recursive: true });
  const handle = acquire(params.lockDir);
  if (!handle) throw new QueueBusyError(initial.queue_id, params.lockDir);
  const active = new Map<number, Promise<void>>();
  try {
    let record = await updateQueue(params.recordPath, (latest) => {
      if (latest.state === "cancelled") return;
      latest.state = "running";
      delete latest.stopped_step;
      delete latest.reason;
      for (const step of latest.steps) if (step.status === "running") step.status = "pending";
    });
    const blockedLanes = new Set<string>();
    let halted = false;
    let stopFinishStep: number | undefined;
    const laneOf = (step: QueueStep) => step.lane ?? "default";
    // A lane failure under `on_lane_failure: continue` records the step and reason at once, but
    // keeps the queue `running` while other lanes still run; the finalize step settles `stopped`.
    const stopAt = (latest: QueueRecord, step: QueueStep, reason: string, settle = true): void => {
      if (latest.state === "cancelled") return;
      if (settle) latest.state = "stopped";
      latest.stopped_step ??= step.index;
      latest.reason ??= reason;
    };
    while (true) {
      record = await updateQueue(params.recordPath, (latest) => {
        if (latest.state === "cancelled") return;
        const pending = latest.steps.filter(
          (step) => stepNeedsRun(step) && !active.has(step.index),
        );
        const message = params.stop?.pending();
        if (message !== undefined && pending.length) {
          halted = true;
          stopAt(latest, pending[0], `stopped by exec stop: ${message}`);
          stopFinishStep ??= pending[0].index;
        }
        if (halted) return;
        const busyLanes = new Set(
          latest.steps.filter((step) => active.has(step.index)).map(laneOf),
        );
        for (const step of pending) {
          if (active.size >= Math.min(latest.parallel ?? 1, params.maxParallel ?? 32)) break;
          const lane = laneOf(step);
          if (busyLanes.has(lane) || blockedLanes.has(lane)) continue;
          step.status = "running";
          step.started_at = new Date().toISOString();
          delete step.completed_at;
          delete step.exit_code;
          delete step.summary;
          busyLanes.add(lane);
          log(`[queue] ${latest.queue_id}: step ${step.index} start: ${queueStepDisplay(step)}\n`);
          // Start after this claim has been saved and its short lock released.
          const execution = Promise.resolve()
            .then(async () => {
              let outcome: QueueStepOutcome;
              try {
                outcome = await params.execute(step, latest);
              } catch (error) {
                outcome = {
                  exitCode: null,
                  summary: error instanceof Error ? error.message : String(error),
                };
              }
              await updateQueue(params.recordPath, (current) => {
                const saved = current.steps.find((entry) => entry.index === step.index)!;
                const stopped = outcome.exitCode === EXEC_STOP_EXIT_CODE;
                saved.status = stopped
                  ? "pending"
                  : outcome.exitCode === 0
                    ? "succeeded"
                    : "failed";
                saved.completed_at = new Date().toISOString();
                saved.exit_code = outcome.exitCode;
                saved.summary = stopped
                  ? `stopped by exec stop (${outcome.summary})`
                  : outcome.summary;
                log(
                  `[queue] ${current.queue_id}: step ${saved.index} ${saved.status}: ${saved.summary}\n`,
                );
                if (stopped || (saved.status === "failed" && saved.on_failure === "stop")) {
                  blockedLanes.add(lane);
                  const halt = stopped || (current.on_lane_failure ?? "stop") === "stop";
                  if (halt) halted = true;
                  stopAt(
                    current,
                    saved,
                    stopped
                      ? `stopped by exec stop${params.stop?.pending() !== undefined ? `: ${params.stop.pending()}` : ""}`
                      : `step ${saved.index} failed: ${outcome.summary}`,
                    halt,
                  );
                  if (stopped) stopFinishStep ??= saved.index;
                }
              });
            })
            .finally(() => {
              active.delete(step.index);
            });
          active.set(step.index, execution);
        }
      });
      if (active.size) {
        await waitForStepEndOrAppend(active, params.recordPath, record.steps.length);
        continue;
      }
      // Finalize under the edit lock: an append either joins this run or sees a finished queue.
      let more = false;
      record = await updateQueue(params.recordPath, (latest) => {
        if (latest.state === "cancelled") return;
        more =
          !halted &&
          latest.steps.some((step) => stepNeedsRun(step) && !blockedLanes.has(laneOf(step)));
        if (more) return;
        if (latest.state !== "stopped")
          latest.state =
            latest.stopped_step !== undefined
              ? "stopped"
              : latest.steps.some((step) => step.status === "failed")
                ? "completed_with_failures"
                : "succeeded";
      });
      if (!more) break;
    }
    // Keep the request visible to every child until all running lanes have drained.
    if (stopFinishStep !== undefined) params.stop?.finish(stopFinishStep);
    log(`[queue] ${record.queue_id}: ${record.state}\n`);
    return record;
  } finally {
    await Promise.allSettled(active.values());
    release(handle);
  }
}

/** Mark a queue cancelled. A running runner stops before its next step. */
export function cancelQueue(recordPath: string, reason: string): QueueRecord {
  const record = loadQueueRecord(recordPath);
  if (record.state === "succeeded" || record.state === "completed_with_failures") {
    throw new Error(`Queue ${record.queue_id} is already ${record.state}`);
  }
  const path = queueCancellationPath(recordPath, record.queue_id);
  mkdirSync(dirname(path), { recursive: true });
  writeJsonAtomic(path, { created_at: record.created_at, reason } satisfies QueueCancellation);
  record.state = "cancelled";
  record.reason = reason;
  record.updated_at = new Date().toISOString();
  // A running runner writes the record itself, with the steps it has finished.
  if (!isLiveLock(queueLockPath(executionPathOfRecord(recordPath), record.queue_id))) {
    writeQueueRecord(recordPath, record);
  }
  return record;
}

/** One-line progress for `exec queue status` and `exec status`. */
export function formatQueueSummary(
  record: QueueRecord,
  lockDir: string,
  stopRequest?: string,
): string {
  const done = record.steps.filter(
    (step) => step.status === "succeeded" || step.status === "failed" || step.status === "removed",
  ).length;
  const running = record.steps.filter((step) => step.status === "running");
  // A record left `running` without a live lock means the runner died; `exec queue run` resumes it.
  const state =
    record.state === "running" && !isLiveLock(lockDir)
      ? "running (runner not alive)"
      : record.state;
  const parts = [`${record.queue_id}`, state, `${done}/${record.steps.length}`];
  for (const step of running) parts.push(`current=step ${step.index}: ${queueStepDisplay(step)}`);
  if (record.stopped_step !== undefined) parts.push(`stopped=step ${record.stopped_step}`);
  if (record.reason) parts.push(`reason=${record.reason}`);
  if (stopRequest !== undefined) parts.push(`stop=requested (${stopRequest})`);
  return parts.join("\t");
}
