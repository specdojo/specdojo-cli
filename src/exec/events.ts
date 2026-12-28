import { extname, join, resolve } from "node:path";
import { writeFileSync } from "node:fs";
import {
  type CurrentState,
  type ExecEventType,
  type ExecEventV1,
  type ExecState,
  type ScheduleIndex,
  type SchedulerLockOptions,
  type StateSnapshot,
} from "./types.js";
import {
  collectRepeatable,
  ensureDir,
  isUtcIsoSeconds,
  listFilesRecursive,
  nowUtcIsoSeconds,
  parseKeyValuePairs,
  randomHex,
  readJson,
  requireNonEmpty,
  sleepMs,
  toArtifactPath,
} from "./shared.js";
import { eventsDirForProject, executionRootForProject } from "./project.js";
import { recordJson } from "../shared/record-paths.js";
import { eventFilePrefix, eventOrderName, eventTaskDirectoryName } from "./event-paths.js";
import { execEventsCommitMessage, scheduleTaskLabeler } from "./commit-message.js";
import { execOutputLocale, execTranslator } from "./messages/index.js";
import {
  formatLockOwner,
  LOCK_POLL_MS,
  LOCK_STALE_MS,
  readLockOwner,
  releaseLock,
  tryAcquireLock,
  type LockHandle,
} from "../shared/cross-process-lock.js";
import {
  formatWaitDuration,
  gitOutput,
  indexLockWaitMilliseconds,
  repoRelative,
  restoreIndexAfterPathspecCommit,
  worktreeStatusPaths,
} from "../shared/git.js";
import {
  inRegisterBranchSync,
  pushRegisterBranch,
  execEventsBranchForSchedule,
} from "../shared/register-branch.js";
import { ensureSyncWorktreeRegisterIndexes } from "../register/sync-worktree-index.js";

export { collectRepeatable };

export function validateEventShape(obj: unknown, source: string): string[] {
  const errs: string[] = [];
  function err(msg: string): void {
    errs.push(`${source}: ${msg}`);
  }

  if (!obj || typeof obj !== "object") {
    err("not a JSON object");
    return errs;
  }
  const o = obj as Record<string, unknown>;
  if (o.v !== 1) err("v must be 1");
  if (typeof o.ts !== "string" || !isUtcIsoSeconds(o.ts)) {
    err("ts must be UTC ISO seconds like 2026-03-05T03:10:00Z");
  }
  const allowed = new Set<ExecEventType>([
    "claim",
    "note",
    "block",
    "unblock",
    "complete",
    "reopen",
    "release",
    "cancel",
    "link",
    "estimate",
  ]);
  if (typeof o.type !== "string" || !allowed.has(o.type as ExecEventType)) {
    err(`type must be one of ${Array.from(allowed).join(", ")}`);
  }
  if (typeof o.task_id !== "string" || o.task_id.trim() === "") {
    err("task_id must be non-empty string");
  }
  if (typeof o.by !== "string" || o.by.trim() === "") err("by must be non-empty string");
  if (typeof o.msg !== "string") err("msg must be string");
  if (
    o.refs !== undefined &&
    (typeof o.refs !== "object" || o.refs === null || Array.isArray(o.refs))
  ) {
    err("refs must be object if provided");
  }
  if (
    o.meta !== undefined &&
    (typeof o.meta !== "object" || o.meta === null || Array.isArray(o.meta))
  ) {
    err("meta must be object if provided");
  }
  return errs;
}

export function isExecEventV1(value: unknown, source: string): value is ExecEventV1 {
  return validateEventShape(value, source).length === 0;
}

type SimpleTaskState = "todo" | "doing" | "blocked" | "done" | "cancelled";

function advanceTaskState(state: SimpleTaskState, event: ExecEventV1): SimpleTaskState {
  if (event.type === "claim") return "doing";
  if (event.type === "block") return "blocked";
  if (event.type === "unblock") return "doing";
  if (event.type === "complete") return "done";
  if (event.type === "reopen") return state === "done" ? "todo" : state;
  if (event.type === "release") {
    return state === "doing" || state === "blocked" ? "todo" : state;
  }
  if (event.type === "cancel") {
    if (state === "todo") return "cancelled";
    if (state === "doing" || state === "blocked") return "todo";
    return "cancelled";
  }
  return state;
}

function resumesPipelineBlock(block: ExecEventV1, unblock: ExecEventV1): boolean {
  return (
    block.type === "block" &&
    unblock.type === "unblock" &&
    typeof block.meta?.pipeline_stage === "string" &&
    typeof block.meta?.pipeline_state_ref === "string" &&
    block.meta.pipeline_stage === unblock.meta?.pipeline_stage &&
    block.meta.pipeline_state_ref === unblock.meta?.pipeline_state_ref
  );
}

type EventOrderState = {
  state: SimpleTaskState;
  lastBy?: string;
  lastBlock?: ExecEventV1;
};

function advanceEventOrderState(cur: EventOrderState, event: ExecEventV1): EventOrderState {
  return {
    state: advanceTaskState(cur.state, event),
    lastBy: event.by,
    lastBlock: event.type === "block" ? event : cur.lastBlock,
  };
}

function isTransitionValidForState(
  state: SimpleTaskState,
  lastBy: string | undefined,
  lastBlock: ExecEventV1 | undefined,
  candidate: ExecEventV1,
  remaining: readonly { path: string; event: ExecEventV1 }[],
): boolean {
  const { type } = candidate;
  if (type === "note" || type === "estimate" || type === "link") return true;
  if (state === "todo") {
    if (type === "cancel") return true;
    if (type !== "claim") return false;
    const otherClaims = remaining.filter(
      (item) => item.event !== candidate && item.event.type === "claim",
    );
    if (otherClaims.length === 0) return true;
    const isResumeClaim = candidate.meta?.pipeline_resume_claimed === "true";
    if (
      isResumeClaim &&
      otherClaims.some((item) => item.event.meta?.pipeline_resume_claimed !== "true")
    ) {
      return false;
    }
    const actorReleasedOrBlocked = (actor: string): boolean =>
      remaining.some(
        (item) =>
          (item.event.type === "release" || item.event.type === "block") && item.event.by === actor,
      );
    if (
      !actorReleasedOrBlocked(candidate.by) &&
      otherClaims.some((item) => actorReleasedOrBlocked(item.event.by))
    ) {
      return false;
    }
    return true;
  }
  if (state === "doing") {
    if (type !== "block" && type !== "complete" && type !== "release" && type !== "cancel") {
      return false;
    }
    // A resume identifies the block it follows. Prefer that block over a later failure in
    // the same second, regardless of the random suffix in either block's filename.
    if (type === "block") {
      const resumedBlocks = remaining.filter((item) =>
        remaining.some((other) => resumesPipelineBlock(item.event, other.event)),
      );
      if (resumedBlocks.length > 0 && !resumedBlocks.some((item) => item.event === candidate)) {
        return false;
      }
    }
    if (
      lastBy &&
      candidate.by !== lastBy &&
      remaining.some(
        (item) =>
          (item.event.type === "block" ||
            item.event.type === "complete" ||
            item.event.type === "release" ||
            item.event.type === "cancel") &&
          item.event.by === lastBy,
      )
    ) {
      return false;
    }
    if (
      type === "complete" &&
      remaining.some((item) => item.event.type === "unblock") &&
      !remaining.some((item) => item.event.type === "reopen") &&
      remaining.some((item) => item.event.type === "block" && (!lastBy || item.event.by === lastBy))
    ) {
      return false;
    }
    return true;
  }
  if (state === "blocked") {
    if (
      type === "unblock" &&
      lastBlock &&
      !resumesPipelineBlock(lastBlock, candidate) &&
      remaining.some((item) => resumesPipelineBlock(lastBlock, item.event))
    ) {
      return false;
    }
    return type === "unblock" || type === "release" || type === "cancel";
  }
  if (state === "done") {
    return type === "reopen";
  }
  return false;
}

function orderSameTimestampEventsByState(items: { path: string; event: ExecEventV1 }[]): void {
  const taskStates = new Map<string, EventOrderState>();
  for (let start = 0; start < items.length;) {
    const ts = items[start]!.event.ts;
    let end = start + 1;
    while (end < items.length && items[end]!.event.ts === ts) end += 1;

    if (end - start === 1) {
      const { event } = items[start]!;
      const cur = taskStates.get(event.task_id) ?? { state: "todo" as SimpleTaskState };
      taskStates.set(event.task_id, advanceEventOrderState(cur, event));
      start = end;
      continue;
    }

    const byTask = new Map<string, number[]>();
    for (let i = start; i < end; i += 1) {
      const taskId = items[i]!.event.task_id;
      const indices = byTask.get(taskId);
      if (indices) indices.push(i);
      else byTask.set(taskId, [i]);
    }

    for (const [taskId, indices] of byTask.entries()) {
      let cur = taskStates.get(taskId) ?? { state: "todo" as SimpleTaskState };
      if (indices.length === 1) {
        const { event } = items[indices[0]!]!;
        taskStates.set(taskId, advanceEventOrderState(cur, event));
        continue;
      }
      const remaining = indices.map((idx) => items[idx]!);
      for (const targetIdx of indices) {
        const validIdx = remaining.findIndex((candidate) =>
          isTransitionValidForState(
            cur.state,
            cur.lastBy,
            cur.lastBlock,
            candidate.event,
            remaining,
          ),
        );
        const [chosen] = remaining.splice(validIdx >= 0 ? validIdx : 0, 1);
        items[targetIdx] = chosen!;
        cur = advanceEventOrderState(cur, chosen!.event);
      }
      taskStates.set(taskId, cur);
    }

    start = end;
  }
}

export function readAllEventFiles(projectPath: string): { path: string; event: ExecEventV1 }[] {
  const target = execEventsBranchForSchedule(projectPath);
  if (target) {
    return inRegisterBranchSync(target, (worktree) =>
      readEventFilesFromDirectory(join(worktree, target.eventsPath)),
    );
  }
  return readEventFilesFromDirectory(eventsDirForProject(projectPath));
}

/** True when the project's events are written to a sync branch worktree, not under the repo root. */
export function eventsPublishedToSyncBranch(projectPath: string): boolean {
  return !!execEventsBranchForSchedule(projectPath);
}

/**
 * Event paths that belong in an exec checkpoint. An event published through a sync branch
 * (`sync` exec-events) lives in the sync worktree, often outside the repo
 * root, and is recorded by the sync branch itself, so the exec branch never commits it (PJR-3Z3D).
 */
export function checkpointEventPaths(
  projectPath: string,
  eventPaths: readonly (string | null | undefined)[],
): string[] {
  if (eventsPublishedToSyncBranch(projectPath)) return [];
  return eventPaths.filter((path): path is string => !!path);
}

/** Reads and orders the events of one directory the same way task state is folded. */
export function readEventFilesFromDirectory(dir: string): { path: string; event: ExecEventV1 }[] {
  const files = listFilesRecursive(dir).filter((p) => extname(p).toLowerCase() === ".json");

  const items: { path: string; event: ExecEventV1 }[] = [];
  for (const f of files) {
    const raw = readJson(f);
    // Events are the SSOT for task state. A malformed file must not be folded in
    // silently as undefined fields; report it with the failing path instead.
    if (!isExecEventV1(raw, f)) {
      throw new Error(
        `Invalid exec event file: ${validateEventShape(raw, f).join("; ")}. ` +
          `Run: specdojo exec validate`,
      );
    }
    items.push({ path: f, event: raw });
  }

  // Within the same timestamp, order by logical event sequence to prevent
  // e.g. 'cancel' (alphabetically before 'claim') from being processed first.
  const typeOrder: Record<string, number> = {
    claim: 1,
    note: 2,
    block: 3,
    complete: 3,
    estimate: 3,
    link: 3,
    unblock: 4,
    reopen: 4,
    release: 5,
    cancel: 5,
  };
  items.sort((a, b) => {
    if (a.event.ts < b.event.ts) return -1;
    if (a.event.ts > b.event.ts) return 1;
    const orderA = typeOrder[a.event.type] ?? 99;
    const orderB = typeOrder[b.event.type] ?? 99;
    if (orderA !== orderB) return orderA - orderB;
    // Compare the legacy file names so moving events into task directories keeps the order.
    const nameA = eventOrderName(a.path, a.event);
    const nameB = eventOrderName(b.path, b.event);
    if (nameA !== nameB) return nameA < nameB ? -1 : 1;
    return a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
  });
  orderSameTimestampEventsByState(items);

  return items;
}

export function buildEvent(type: ExecEventType, o: Record<string, unknown>): ExecEventV1 {
  const task_id = requireNonEmpty("task", o.task);
  const by = requireNonEmpty("by", o.by);
  const msg = requireNonEmpty("msg", o.msg);

  const refs = parseKeyValuePairs(o.ref as string[] | undefined);
  const metaPairs = parseKeyValuePairs(o.meta as string[] | undefined);
  const meta = metaPairs
    ? (Object.fromEntries(Object.entries(metaPairs)) as Record<string, unknown>)
    : undefined;

  const e: ExecEventV1 = { v: 1, ts: nowUtcIsoSeconds(), type, task_id, by, msg };
  if (o.runId) e.run_id = String(o.runId);
  if (refs) e.refs = refs;
  if (meta) e.meta = meta;
  return e;
}

export function writeEventFile(
  projectPath: string,
  event: ExecEventV1,
  dependencies: { randomHex?: (bytes: number) => string } = {},
): string {
  const target = execEventsBranchForSchedule(projectPath);
  if (!target) return writeEventToDirectory(eventsDirForProject(projectPath), event, dependencies);
  // 題名に使うタスクの名前は、専用ブランチの lock を取る前に schedule から読む。
  const message = execEventsCommitMessage({
    events: [
      {
        taskId: event.task_id,
        type: event.type,
        label: scheduleTaskLabeler(projectPath, target.locale)(event.task_id),
      },
    ],
    projectId: target.projectId,
    locale: target.locale,
  });
  return inRegisterBranchSync(target, (worktree) => {
    const execDir = join(worktree, target.eventsPath);
    const assertClaimAvailable = (exclude?: string): void => {
      if (event.type !== "claim") return;
      let state: SimpleTaskState = "todo";
      for (const item of readEventFilesFromDirectory(execDir)) {
        if (item.path !== exclude && item.event.task_id === event.task_id) {
          state = advanceTaskState(state, item.event);
        }
      }
      if (state !== "todo") {
        throw new Error(
          `Cannot publish claim for ${event.task_id}: exec-events branch state is ${state}. Inspect concurrent claims before retrying.`,
        );
      }
    };
    assertClaimAvailable();
    const path = writeEventToDirectory(execDir, event, dependencies);
    const relativePath = repoRelative(worktree, path);
    ensureSyncWorktreeRegisterIndexes(worktree);
    gitOutput(worktree, ["add", "--", relativePath]);
    gitOutput(worktree, ["commit", "--only", "-m", message, "--", relativePath]);
    restoreIndexAfterPathspecCommit(worktree, [relativePath]);
    for (
      let attempt = 0;
      attempt < 3 && worktreeStatusPaths(worktree).includes(relativePath);
      attempt++
    ) {
      gitOutput(worktree, ["add", "--", relativePath]);
      gitOutput(worktree, ["commit", "--only", "--amend", "--no-edit", "--", relativePath]);
      restoreIndexAfterPathspecCommit(worktree, [relativePath]);
    }
    pushRegisterBranch(target, worktree, () => assertClaimAvailable(path));
    return path;
  });
}

function writeEventToDirectory(
  execDir: string,
  event: ExecEventV1,
  dependencies: { randomHex?: (bytes: number) => string },
): string {
  // `<task>/<UTC>-<rand>[-<n>].json` (PJR-G2CC): `by` and `type` live only in the contents.
  const taskDir = join(execDir, eventTaskDirectoryName(event.task_id));
  ensureDir(taskDir);

  const makeRandomHex = dependencies.randomHex ?? randomHex;
  const base = `${eventFilePrefix(event)}${makeRandomHex(4)}`;
  // `msg`・`meta`（`limit_worktree` など）の絶対パスは印へ置き換える（PJR-J6YD）。
  const contents = recordJson(event);

  for (let sequence = 0; ; sequence += 1) {
    const filename = `${base}${sequence === 0 ? "" : `-${sequence}`}.json`;
    const fullpath = join(taskDir, filename);
    try {
      // `wx` preserves the append-only event contract even if another writer wins the name.
      writeFileSync(fullpath, contents, { encoding: "utf8", flag: "wx" });
      return fullpath;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
}

// The actor that owns the claim of a doing/blocked task. Snapshots built before claimed_by existed
// (or hand-built ones) fall back to last_by.
export function claimOwnerOf(state: CurrentState | undefined): string | undefined {
  return state?.claimed_by ?? state?.last_by;
}

// `exec unblock --take-over` records take_over=true so the unblocking (human) actor becomes the claim
// owner. A plain unblock keeps the existing owner so the agent run can resume and complete.
export function isTakeOverEvent(event: ExecEventV1): boolean {
  const value = event.meta?.take_over;
  return value === true || value === "true";
}

export function foldEventsToState(
  events: { path: string; event: ExecEventV1 }[],
  schedule: ScheduleIndex,
  projectPath: string,
  initialTasks?: Record<string, CurrentState>,
): StateSnapshot {
  const tasks: Record<string, CurrentState> = initialTasks ? { ...initialTasks } : {};

  function ensure(id: string): CurrentState {
    if (!tasks[id]) tasks[id] = { state: "todo" };
    return tasks[id];
  }

  for (const { event } of events) {
    if (!schedule.nodes.has(event.task_id)) continue;
    const cur = ensure(event.task_id);
    const previousOwner = claimOwnerOf(cur);
    cur.last_ts = event.ts;
    cur.last_by = event.by;
    cur.last_type = event.type;
    cur.last_msg = event.msg;
    if (event.refs) cur.refs = event.refs;
    if (event.meta) cur.meta = event.meta;

    if (event.type === "claim") cur.state = "doing";
    else if (event.type === "block") cur.state = "blocked";
    else if (event.type === "unblock")
      cur.state = "doing"; // resume work; same actor continues
    else if (event.type === "complete") cur.state = "done";
    else if (event.type === "reopen") {
      // reopen corrects an erroneous completion without deleting the complete event.
      // Other states are left untouched (the command guard prevents emitting them).
      if (cur.state === "done") cur.state = "todo";
    } else if (event.type === "release") {
      // release returns an in-flight attempt to todo so the task can be re-executed.
      //   doing   → todo (claim released)
      //   blocked → todo (blocked attempt abandoned)
      // Other states are left untouched (the command guard prevents emitting them).
      if (cur.state === "doing" || cur.state === "blocked") cur.state = "todo";
    } else if (event.type === "cancel") {
      // Legacy cancel is state-dependent, kept for backward compatibility with events written
      // before `release` existed. New cancel commands run only from todo (→ cancelled); the
      // doing/blocked → todo transitions are now recorded as `release` events.
      //   todo    → cancelled (task permanently abandoned)
      //   doing   → todo      (legacy: claim released)
      //   blocked → todo      (legacy: attempt abandoned)
      if (cur.state === "todo") cur.state = "cancelled";
      else if (cur.state === "doing" || cur.state === "blocked") cur.state = "todo";
      else cur.state = "cancelled";
    }

    if (cur.state === "doing" || cur.state === "blocked") {
      const movesClaim =
        event.type === "claim" || (event.type === "unblock" && isTakeOverEvent(event));
      cur.claimed_by = movesClaim ? event.by : (previousOwner ?? event.by);
    } else {
      delete cur.claimed_by;
    }
  }

  for (const id of schedule.nodes.keys()) ensure(id);

  return {
    schedule_path: toArtifactPath(projectPath),
    tasks,
  };
}

export function isDependencySatisfied(
  schedule: ScheduleIndex,
  snapshot: StateSnapshot,
  nodeId: string,
  visiting = new Set<string>(),
): boolean {
  const node = schedule.nodes.get(nodeId);
  if (!node) return false;

  if (node.kind === "task") {
    return (snapshot.tasks[nodeId]?.state ?? "todo") === "done";
  }

  if (visiting.has(nodeId)) return false;
  visiting.add(nodeId);
  const ok = node.depends_on.every((dep) =>
    isDependencySatisfied(schedule, snapshot, dep, visiting),
  );
  visiting.delete(nodeId);
  return ok;
}

export function computeReadyIds(schedule: ScheduleIndex, snapshot: StateSnapshot): string[] {
  function stateOf(id: string): ExecState {
    return snapshot.tasks[id]?.state ?? "todo";
  }

  const ready: string[] = [];
  for (const n of schedule.nodes.values()) {
    if (n.kind !== "task") continue;
    const st = stateOf(n.id);
    if (st === "done" || st === "cancelled" || st === "doing" || st === "blocked") continue;
    if (n.depends_on.every((d) => isDependencySatisfied(schedule, snapshot, d))) ready.push(n.id);
  }
  ready.sort();
  return ready;
}

export function findDoingTasksForActor(snapshot: StateSnapshot, actor: string): string[] {
  return Object.entries(snapshot.tasks)
    .filter(([, st]) => st.state === "doing" && claimOwnerOf(st) === actor)
    .map(([taskId]) => taskId)
    .sort();
}

export function canClaimTask(
  schedule: ScheduleIndex,
  snapshot: StateSnapshot,
  taskId: string,
  actorOwner?: string,
  allowOwnerMismatch = false,
): { ok: boolean; reason?: string } {
  const node = schedule.nodes.get(taskId);
  if (!node) return { ok: false, reason: `task not found in schedule: ${taskId}` };
  if (node.kind !== "task") return { ok: false, reason: `cannot claim non-task node: ${taskId}` };

  if (node.owner && actorOwner && !allowOwnerMismatch && actorOwner !== node.owner) {
    return {
      ok: false,
      reason:
        `task assigned to owner ${node.owner}; acting owner is ${actorOwner ?? "(unspecified)"}. ` +
        `Use --owner ${node.owner}, SPECDOJO_OWNER=${node.owner}, or --allow-owner-mismatch.`,
    };
  }

  const cur = snapshot.tasks[taskId];
  const state = cur?.state ?? "todo";

  if (state === "doing") return { ok: false, reason: `task already doing: ${taskId}` };
  if (state === "done") return { ok: false, reason: `task already done: ${taskId}` };
  if (state === "cancelled") return { ok: false, reason: `task cancelled: ${taskId}` };
  if (state === "blocked") return { ok: false, reason: `task blocked: ${taskId}` };

  for (const dep of node.depends_on) {
    if (!isDependencySatisfied(schedule, snapshot, dep)) {
      return { ok: false, reason: `dependency not satisfied: ${dep}` };
    }
  }

  return { ok: true };
}

// A human actor may override the "owned by another actor" guard by passing
// --force, e.g. to release/complete/block a task held by a stuck agent.
// Release has a separate, verified stopped-run exception for the orchestrator.
export type ForceOverride = {
  isHuman?: boolean;
  force?: boolean;
};

export type StoppedClaimRun = { pid: number; lock_token: string };
export type ReleaseOverride = ForceOverride & { stoppedRun?: StoppedClaimRun };

function canOverrideCrossActor(override?: ForceOverride): boolean {
  return !!override?.isHuman && !!override?.force;
}

function crossActorReason(lastBy: string | undefined): string {
  return (
    `task is being worked on by another actor: ${lastBy ?? "(unknown)"}` +
    ` (a human may override with --force)`
  );
}

export function canCompleteTask(
  schedule: ScheduleIndex,
  snapshot: StateSnapshot,
  taskId: string,
  actor: string,
  override?: ForceOverride,
): { ok: boolean; reason?: string } {
  const node = schedule.nodes.get(taskId);
  if (!node) return { ok: false, reason: `task not found in schedule: ${taskId}` };
  if (node.kind !== "task")
    return { ok: false, reason: `cannot complete non-task node: ${taskId}` };

  const cur = snapshot.tasks[taskId];
  const state = cur?.state ?? "todo";

  if (state === "todo") return { ok: false, reason: `task not started: ${taskId}` };
  if (state === "blocked") return { ok: false, reason: `task is blocked: ${taskId}` };
  if (state === "done") return { ok: false, reason: `task already done: ${taskId}` };
  if (state === "cancelled") return { ok: false, reason: `task cancelled: ${taskId}` };

  if (state !== "doing") return { ok: false, reason: `task is not doing: ${taskId}` };
  if (claimOwnerOf(cur) !== actor && !canOverrideCrossActor(override)) {
    return { ok: false, reason: crossActorReason(claimOwnerOf(cur)) };
  }

  return { ok: true };
}

// Reopening reverses a terminal completion and can invalidate dependency decisions. It is therefore
// human-only and is rejected while any downstream task is already in-flight or complete. Traversal
// passes through milestone/gate nodes so transitive task dependencies are guarded as well.
export function canReopenTask(
  schedule: ScheduleIndex,
  snapshot: StateSnapshot,
  taskId: string,
  isHuman: boolean,
): { ok: boolean; reason?: string } {
  const node = schedule.nodes.get(taskId);
  if (!node) return { ok: false, reason: `task not found in schedule: ${taskId}` };
  if (node.kind !== "task") return { ok: false, reason: `cannot reopen non-task node: ${taskId}` };
  if (!isHuman) return { ok: false, reason: `reopen requires a human actor: ${taskId}` };

  const state = snapshot.tasks[taskId]?.state ?? "todo";
  if (state !== "done") return { ok: false, reason: `task is not done: ${taskId} (${state})` };

  const reverseDependencies = new Map<string, string[]>();
  for (const candidate of schedule.nodes.values()) {
    for (const dependencyId of candidate.depends_on) {
      const dependents = reverseDependencies.get(dependencyId) ?? [];
      dependents.push(candidate.id);
      reverseDependencies.set(dependencyId, dependents);
    }
  }

  const visited = new Set<string>([taskId]);
  const queue = [...(reverseDependencies.get(taskId) ?? [])];
  const conflicting: string[] = [];
  while (queue.length > 0) {
    const dependentId = queue.shift() as string;
    if (visited.has(dependentId)) continue;
    visited.add(dependentId);

    const dependent = schedule.nodes.get(dependentId);
    if (!dependent) continue;
    if (dependent.kind === "task") {
      const dependentState = snapshot.tasks[dependentId]?.state ?? "todo";
      if (dependentState === "doing" || dependentState === "blocked" || dependentState === "done") {
        conflicting.push(`${dependentId} (${dependentState})`);
      }
    }
    queue.push(...(reverseDependencies.get(dependentId) ?? []));
  }

  if (conflicting.length > 0) {
    conflicting.sort((a, b) => a.localeCompare(b));
    return {
      ok: false,
      reason: `downstream task(s) must be reopened or released first: ${conflicting.join(", ")}`,
    };
  }

  return { ok: true };
}

export function canBlockTask(
  schedule: ScheduleIndex,
  snapshot: StateSnapshot,
  taskId: string,
  actor: string,
  override?: ForceOverride,
): { ok: boolean; reason?: string } {
  const node = schedule.nodes.get(taskId);
  if (!node) return { ok: false, reason: `task not found in schedule: ${taskId}` };
  if (node.kind !== "task") return { ok: false, reason: `cannot block non-task node: ${taskId}` };

  const cur = snapshot.tasks[taskId];
  const state = cur?.state ?? "todo";

  if (state === "todo") return { ok: false, reason: `task not started: ${taskId}` };
  if (state === "blocked") return { ok: false, reason: `task already blocked: ${taskId}` };
  if (state === "done") return { ok: false, reason: `task already done: ${taskId}` };
  if (state === "cancelled") return { ok: false, reason: `task cancelled: ${taskId}` };

  if (state !== "doing") return { ok: false, reason: `task is not doing: ${taskId}` };
  if (claimOwnerOf(cur) !== actor && !canOverrideCrossActor(override)) {
    return { ok: false, reason: crossActorReason(claimOwnerOf(cur)) };
  }

  return { ok: true };
}

export function canUnblockTask(
  schedule: ScheduleIndex,
  snapshot: StateSnapshot,
  taskId: string,
  takeOver?: { requested: boolean; isHuman: boolean },
): { ok: boolean; reason?: string } {
  const node = schedule.nodes.get(taskId);
  if (!node) return { ok: false, reason: `task not found in schedule: ${taskId}` };
  if (node.kind !== "task") return { ok: false, reason: `cannot unblock non-task node: ${taskId}` };

  const cur = snapshot.tasks[taskId];
  const state = cur?.state ?? "todo";

  if (state === "todo") return { ok: false, reason: `task is not blocked: ${taskId}` };
  if (state === "doing") return { ok: false, reason: `task is not blocked: ${taskId}` };
  if (state === "done") return { ok: false, reason: `task already done: ${taskId}` };
  if (state === "cancelled") return { ok: false, reason: `task cancelled: ${taskId}` };

  if (state !== "blocked") return { ok: false, reason: `task is not blocked: ${taskId}` };
  // Taking over moves the claim away from its owner, so it is limited to humans like --force.
  if (takeOver?.requested && !takeOver.isHuman) {
    return { ok: false, reason: `--take-over requires a human actor: ${taskId}` };
  }

  return { ok: true };
}

// release returns a doing/blocked task to todo for re-execution. Only the claiming actor may
// release it. Humans may force; the orchestrator additionally needs verified stopped-run evidence.
export function canReleaseTask(
  schedule: ScheduleIndex,
  snapshot: StateSnapshot,
  taskId: string,
  actor: string,
  override?: ReleaseOverride,
): { ok: boolean; reason?: string } {
  const node = schedule.nodes.get(taskId);
  if (!node) return { ok: false, reason: `task not found in schedule: ${taskId}` };
  if (node.kind !== "task") return { ok: false, reason: `cannot release non-task node: ${taskId}` };

  const cur = snapshot.tasks[taskId];
  const state = cur?.state ?? "todo";

  if (state === "todo") return { ok: false, reason: `task not started: ${taskId}` };
  if (state === "done") return { ok: false, reason: `task already done: ${taskId}` };
  if (state === "cancelled") return { ok: false, reason: `task cancelled: ${taskId}` };

  if (state !== "doing" && state !== "blocked") {
    return { ok: false, reason: `task is not doing or blocked: ${taskId}` };
  }
  const stoppedRunOverride =
    actor === "specdojo-orchestrator" && !!override?.force && !!override.stoppedRun;
  if (claimOwnerOf(cur) !== actor && !canOverrideCrossActor(override) && !stoppedRunOverride) {
    return { ok: false, reason: crossActorReason(claimOwnerOf(cur)) };
  }

  return { ok: true };
}

// cancel permanently terminates a not-yet-started task (todo → cancelled). In-flight tasks
// (doing/blocked) are returned to todo with `release`, not cancel.
export function canCancelTask(
  schedule: ScheduleIndex,
  snapshot: StateSnapshot,
  taskId: string,
): { ok: boolean; reason?: string } {
  const node = schedule.nodes.get(taskId);
  if (!node) return { ok: false, reason: `task not found in schedule: ${taskId}` };
  if (node.kind !== "task") return { ok: false, reason: `cannot cancel non-task node: ${taskId}` };

  const cur = snapshot.tasks[taskId];
  const state = cur?.state ?? "todo";

  if (state === "done") return { ok: false, reason: `task already done: ${taskId}` };
  if (state === "cancelled") return { ok: false, reason: `task already cancelled: ${taskId}` };
  if (state === "doing" || state === "blocked") {
    return {
      ok: false,
      reason: `task is ${state}; use \`release\` to return it to todo: ${taskId}`,
    };
  }

  return { ok: true };
}

function schedulerLockDir(projectPath: string): string {
  return join(executionRootForProject(projectPath), "exec", ".locks", "scheduler.lock");
}

// 統合・記帳・状態遷移を直列化するロック。merge の hook や build の間も持ち主の heartbeat が続く
// ため、生きている持ち主のロックは取り上げない（PJR-93PN）。
export type SchedulerLock = LockHandle;

// heartbeat を持たない旧版の specdojo が作ったロックは token が無く、作った時刻しか手掛かりが無い。
// 旧版と同じ 5 分を待ってから取り上げる。
const LEGACY_LOCK_STALE_MS = 300_000;
// index.lock の解放を待つ時間とは別に、merge の hook と統合後の build に見込む時間。
const INTEGRATION_WORK_ALLOWANCE_MS = 20 * 60 * 1000;
const LOCK_NOTICE_INTERVAL_MS = 30_000;

// この process が持つロックの token。同期の待機は event loop を止め、同じ process の持ち主が
// 解放できなくなるため、待たずに失敗させる。
const heldSchedulerLockTokens = new Set<string>();

/** runner が統合と順番に動くときの待ち方。上限は、正常な統合が終わるまでの長さに合わせる。 */
export function integrationLockTiming(): Omit<SchedulerLockOptions, "actor"> {
  return {
    lockTimeoutMs: indexLockWaitMilliseconds() + INTEGRATION_WORK_ALLOWANCE_MS,
    lockStaleMs: LOCK_STALE_MS,
  };
}

function schedulerLockStaleMs(lockDir: string, requestedMs: number): number {
  // heartbeat の間隔より短い値を渡されても、生きている持ち主のロックを古いとみなさない。
  const minimumMs = readLockOwner(lockDir) === null ? LEGACY_LOCK_STALE_MS : LOCK_STALE_MS;
  return Number.isFinite(requestedMs) ? Math.max(requestedMs, minimumMs) : minimumMs;
}

function* schedulerLockAttempts(
  projectPath: string,
  opts: SchedulerLockOptions,
  blocksThread: boolean,
): Generator<void, SchedulerLock> {
  const lockDir = schedulerLockDir(projectPath);
  ensureDir(resolve(lockDir, ".."));

  const start = Date.now();
  let nextNoticeMs = LOCK_NOTICE_INTERVAL_MS;

  while (true) {
    const lock = tryAcquireLock(
      lockDir,
      { actor: opts.actor },
      { staleMs: schedulerLockStaleMs(lockDir, opts.lockStaleMs) },
    );
    if (lock) {
      heldSchedulerLockTokens.add(lock.token);
      return lock;
    }

    const owner = readLockOwner(lockDir);
    const heldByThisProcess =
      blocksThread && owner !== null && heldSchedulerLockTokens.has(owner.token);
    const waitedMs = Date.now() - start;
    if (heldByThisProcess || waitedMs > opts.lockTimeoutMs) {
      const reason = heldByThisProcess
        ? "Failed to acquire scheduler lock: this process already holds it."
        : `Failed to acquire scheduler lock within ${opts.lockTimeoutMs} ms.`;
      throw new Error(`${reason}\nLock: ${lockDir}\nOwner: ${formatLockOwner(lockDir)}`);
    }
    if (waitedMs >= nextNoticeMs) {
      nextNoticeMs = waitedMs + LOCK_NOTICE_INTERVAL_MS;
      const message = execTranslator(execOutputLocale())("schedulerLock.waiting", {
        elapsed: formatWaitDuration(waitedMs),
        limit: formatWaitDuration(opts.lockTimeoutMs),
        owner: owner?.actor ?? "-",
        lock: lockDir,
      });
      process.stderr.write(`${message}\n`);
    }

    yield;
  }
}

// Both entry points use the same acquisition, stale-lock and timeout policy.
export function acquireSchedulerLock(
  projectPath: string,
  opts: SchedulerLockOptions,
): SchedulerLock {
  const attempts = schedulerLockAttempts(projectPath, opts, true);
  let step = attempts.next();
  while (!step.done) {
    sleepMs(LOCK_POLL_MS);
    step = attempts.next();
  }
  return step.value;
}

export async function acquireSchedulerLockAsync(
  projectPath: string,
  opts: SchedulerLockOptions,
): Promise<SchedulerLock> {
  const attempts = schedulerLockAttempts(projectPath, opts, false);
  let step = attempts.next();
  while (!step.done) {
    await new Promise((resolve) => setTimeout(resolve, LOCK_POLL_MS));
    step = attempts.next();
  }
  return step.value;
}

/** 自分が持ち主のときだけ消す。取り上げられた後に、次の持ち主のロックを消さない。 */
export function releaseSchedulerLock(lock: SchedulerLock): void {
  heldSchedulerLockTokens.delete(lock.token);
  releaseLock(lock);
}

export function schedulerLockPath(projectPath: string): string {
  return schedulerLockDir(projectPath);
}
