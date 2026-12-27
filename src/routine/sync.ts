// Lease coordination is isolated from the daily reports merged into develop (PJR-EKTN).
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pushRegisterBranchForProject } from "../register/branch-push.js";
import {
  gitOutput,
  repoRelative,
  restoreIndexAfterPathspecCommit,
  worktreeStatusPaths,
} from "../shared/git.js";
import { syncRemoteGitOutput, type SyncRemoteGitResult } from "../shared/git-network.js";
import {
  fetchRemoteBranch,
  inRegisterBranchSync,
  isPushRaceRejection,
  pullSyncWorktree,
  pushSyncWorktree,
  resolveRoutineBranchTarget,
  resolveRoutineLeaseTarget,
  withSyncRepositoryLockSync,
  type RegisterBranchTarget,
} from "../shared/register-branch.js";
import { getProjectExecutionPath, loadConfig } from "../shared/specdojo-config.js";
import { resolveProjectIntegrationBranch } from "../register/cross-project.js";
import { cronOccurrences, parseIntervalMs, type RoutineDoc } from "./definition.js";

/**
 * How long an occurrence stays taken without a completion mark. A machine that stopped while
 * running loses the occurrence after this time, and another machine may take it again.
 * Six hours: the long routines (an exec cycle with agents, the nightly integration tests) run
 * for hours, so a shorter limit would let a second machine start while the first one still
 * works; a daily occurrence of a stopped machine is still taken over on the same day.
 */
export const DEFAULT_ROUTINE_LEASE_TTL = "6h";

/** Environment variable that names this machine in the leases (tests and shared hosts). */
export const ROUTINE_HOST_ENV = "SPECDOJO_ROUTINE_HOST";

export type RoutineLease = {
  v: 1;
  routine_id: string;
  /** The occurrence: the cron time, or the start of the interval window. */
  slot: string;
  state: "running" | "done";
  host: string;
  pid: number;
  token: string;
  acquired_at: string;
  expires_at: string;
  completed_at?: string;
  result?: string;
  /** True when `routine run --force` ran the occurrence without taking the lease. */
  forced?: boolean;
};

export type RoutineSync = {
  target: RegisterBranchTarget;
  /** Repo-relative directory of the lease marks (`<execution>/routines/leases`). */
  leasesPath: string;
  host: string;
};

export type RoutineLeaseOutcome =
  | { kind: "acquired"; lease: RoutineLease }
  | { kind: "done"; lease: RoutineLease }
  | { kind: "held"; lease: RoutineLease }
  | { kind: "unavailable"; reason: string };

function isoSeconds(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/u, "Z");
}

function slotName(slot: string): string {
  return slot.replace(/[-:]/gu, "");
}

/** The routine sync of the project, or undefined when `sync` is not enabled (or legacy). */
export function resolveRoutineSync(projectId: string): RoutineSync | undefined {
  const target = resolveRoutineLeaseTarget(projectId);
  if (!target) return undefined;
  const { config } = loadConfig(target.repoRoot);
  const project = config?.projects[projectId];
  if (!project) return undefined;
  const leases = resolve(target.repoRoot, getProjectExecutionPath(project), "routines", "leases");
  return {
    target,
    leasesPath: repoRelative(target.repoRoot, leases),
    host: process.env[ROUTINE_HOST_ENV]?.trim() || hostname(),
  };
}

/** The lease time of a routine (`policy.lease_ttl`, default {@link DEFAULT_ROUTINE_LEASE_TTL}). */
export function routineLeaseTtlMs(doc: RoutineDoc): number {
  return parseIntervalMs(doc.policy?.lease_ttl ?? DEFAULT_ROUTINE_LEASE_TTL);
}

/**
 * The occurrence a run takes. A cron routine takes its scheduled time; a manual run of a cron
 * routine takes the latest occurrence. An interval routine takes the start of the interval window
 * (counted from the Unix epoch), so every machine names the same occurrence.
 */
export function routineLeaseSlot(doc: RoutineDoc, scheduledAt: Date, manual: boolean): string {
  if (doc.trigger) {
    if (!manual) return isoSeconds(scheduledAt);
    const latest = cronOccurrences({ ...doc, policy: undefined }, undefined, scheduledAt)[0];
    return isoSeconds(latest ?? scheduledAt);
  }
  const interval = doc.interval ? parseIntervalMs(doc.interval) : 60_000;
  return isoSeconds(new Date(Math.floor(scheduledAt.getTime() / interval) * interval));
}

function leaseRelativePath(sync: RoutineSync, routineId: string, slot: string): string {
  return `${sync.leasesPath}/${routineId}/${slotName(slot)}.json`;
}

function readLease(worktree: string, path: string): RoutineLease | undefined {
  const absolute = join(worktree, path);
  if (!existsSync(absolute)) return undefined;
  try {
    return JSON.parse(readFileSync(absolute, "utf8")) as RoutineLease;
  } catch {
    // A broken mark is treated as an expired one and taken over.
    return undefined;
  }
}

function writeLease(worktree: string, path: string, lease: RoutineLease): void {
  const absolute = join(worktree, path);
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, `${JSON.stringify(lease, null, 2)}\n`, "utf8");
}

/**
 * Commits exactly `paths` in the sync worktree. A pre-commit hook may format the files; the
 * formatted content is folded into the same commit, as the exec-events writer does.
 */
function commitPaths(worktree: string, paths: readonly string[], message: string): void {
  if (paths.length === 0) return;
  gitOutput(worktree, ["add", "-A", "--", ...paths]);
  gitOutput(worktree, ["commit", "--only", "-m", message, "--", ...paths]);
  restoreIndexAfterPathspecCommit(worktree, [...paths]);
  for (let attempt = 0; attempt < 3; attempt++) {
    const remaining = worktreeStatusPaths(worktree, paths);
    if (remaining.length === 0) return;
    gitOutput(worktree, ["add", "-A", "--", ...remaining]);
    gitOutput(worktree, ["commit", "--only", "--amend", "--no-edit", "--", ...remaining]);
    restoreIndexAfterPathspecCommit(worktree, remaining);
  }
}

function isRejected(result: SyncRemoteGitResult): boolean {
  return isPushRaceRejection(`${result.stdout}\n${result.stderr}`);
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Creates the lease branch from the remote integration tip on first use. Existing branches
 * retain their old completion marks; no report or watch records are published here.
 */
export async function prepareRoutineBranch(
  sync: RoutineSync,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const { target } = sync;
  let reason = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const ref = `refs/heads/${target.branch}`;
      if (syncRemoteGitOutput(target, ["ls-remote", "--heads", target.remote, ref]).trim()) {
        return { ok: true };
      }
      const { config } = loadConfig(target.repoRoot);
      const integration = resolveProjectIntegrationBranch(
        target.projectId,
        config!.projects[target.projectId],
      );
      withSyncRepositoryLockSync(target, () => {
        const head = fetchRemoteBranch(target, integration);
        syncRemoteGitOutput(target, ["push", "--porcelain", "--", target.remote, `${head}:${ref}`]);
      });
      return { ok: true };
    } catch (error) {
      reason = describeError(error);
    }
  }
  return { ok: false, reason };
}

/**
 * Takes the occurrence `slot` of `routineId`. Fetches the routine branch, and when the occurrence
 * is free (no mark, or a running mark past its time limit) commits a running mark and pushes it
 * without force, so the push is a fast-forward. Only the machine whose push succeeds runs the
 * occurrence; a rejected push fetches again and reads the mark that won.
 */
export function acquireRoutineLease(
  sync: RoutineSync,
  params: { routineId: string; slot: string; ttlMs: number; now?: () => Date },
): RoutineLeaseOutcome {
  const now = params.now ?? (() => new Date());
  const path = leaseRelativePath(sync, params.routineId, params.slot);
  const { target } = sync;
  try {
    return inRegisterBranchSync(target, (worktree) => {
      for (let attempt = 0; attempt < 3; attempt++) {
        const current = readLease(worktree, path);
        const at = now();
        if (current?.state === "done") return { kind: "done", lease: current };
        if (current?.state === "running" && Date.parse(current.expires_at) > at.getTime()) {
          return { kind: "held", lease: current };
        }
        const lease: RoutineLease = {
          v: 1,
          routine_id: params.routineId,
          slot: params.slot,
          state: "running",
          host: sync.host,
          pid: process.pid,
          token: randomBytes(6).toString("hex"),
          acquired_at: isoSeconds(at),
          expires_at: isoSeconds(new Date(at.getTime() + params.ttlMs)),
        };
        const base = gitOutput(worktree, ["rev-parse", "HEAD"]).trim();
        writeLease(worktree, path, lease);
        const verb = current ? "take over" : "take";
        commitPaths(worktree, [path], `chore(routine): ${verb} ${params.routineId} ${params.slot}`);
        const push = pushSyncWorktree(target, worktree);
        if (push.status === 0) return { kind: "acquired", lease };
        // Drop only the mark commit so a failed take leaves nothing to publish.
        gitOutput(worktree, ["reset", "--hard", base]);
        if (!isRejected(push)) {
          throw new Error(
            `push of the routine lease failed: ${`${push.stdout}${push.stderr}`.trim()}`,
          );
        }
        pullSyncWorktree(target, worktree);
      }
      throw new Error(`the routine lease of ${params.routineId} ${params.slot} kept moving`);
    });
  } catch (error) {
    return { kind: "unavailable", reason: describeError(error) };
  }
}

export type RoutinePublishResult = { published: string[] };

/** Publish only the completion mark. Done occurrences are retained without expiry. */
export function publishRoutineRecords(
  sync: RoutineSync,
  params: {
    message: string;
    completion?: { lease: RoutineLease; result: string; forced?: boolean };
    now?: () => Date;
  },
): RoutinePublishResult {
  if (!params.completion) return { published: [] };
  const { target } = sync;
  const completion = params.completion;
  const path = leaseRelativePath(sync, completion.lease.routine_id, completion.lease.slot);
  return inRegisterBranchSync(target, (worktree) => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const current = readLease(worktree, path);
      // An expired lease may have been taken by another host. Never complete its occurrence.
      if (!completion.forced && current?.token !== completion.lease.token) {
        throw new Error(`routine lease was replaced: ${completion.lease.routine_id}`);
      }
      const base = gitOutput(worktree, ["rev-parse", "HEAD"]).trim();
      writeLease(worktree, path, {
        ...completion.lease,
        state: "done",
        completed_at: isoSeconds((params.now ?? (() => new Date()))()),
        result: completion.result,
        ...(completion.forced ? { forced: true } : {}),
      });
      commitPaths(worktree, [path], params.message);
      if (pushSnapshot(target, worktree, base)) return { published: [path] };
    }
    throw new Error("routine completion kept racing; retry the routine sync");
  });
}

/**
 * Gives back an occurrence this machine took but did not run (a busy skip that is retried), by
 * removing its running mark. The occurrence is free again at once, for this machine's next
 * `routine run --due` and for the other clones. A mark that another host has taken over meanwhile
 * is left alone. Returns false when there was no mark of this run to remove.
 */
export function releaseRoutineLease(sync: RoutineSync, lease: RoutineLease): boolean {
  const { target } = sync;
  const path = leaseRelativePath(sync, lease.routine_id, lease.slot);
  return inRegisterBranchSync(target, (worktree) => {
    for (let attempt = 0; attempt < 3; attempt++) {
      if (readLease(worktree, path)?.token !== lease.token) return false;
      const base = gitOutput(worktree, ["rev-parse", "HEAD"]).trim();
      rmSync(join(worktree, path), { force: true });
      commitPaths(
        worktree,
        [path],
        `chore(routine): release ${lease.routine_id} ${lease.slot} (busy)`,
      );
      if (pushSnapshot(target, worktree, base)) return true;
    }
    throw new Error("routine lease release kept racing; the mark expires with its time limit");
  });
}

/** A rejected push discards only this attempt, then reads the winning snapshot again. */
function pushSnapshot(target: RegisterBranchTarget, worktree: string, base: string): boolean {
  const push = pushSyncWorktree(target, worktree);
  if (push.status === 0) return true;
  gitOutput(worktree, ["reset", "--hard", base]);
  if (!isRejected(push)) throw new Error(`routine push failed: ${push.stderr}`);
  pullSyncWorktree(target, worktree);
  return false;
}

/** Freeze one snapshot per UTC calendar day. Later changes wait for the next day's publish. */
export async function publishDailyRoutineReports(
  projectId: string,
  date: string,
): Promise<RoutinePublishResult> {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date
  ) {
    throw new Error("--date must be a valid UTC date (YYYY-MM-DD)");
  }
  const target = resolveRoutineBranchTarget(projectId);
  if (!target) throw new Error("routine publish requires sync.enabled: true");
  // Initial creation may race with another clone's first daily publication.
  for (let attempt = 0; ; attempt++) {
    try {
      await pushRegisterBranchForProject(projectId, "UTC", {}, "routine");
      break;
    } catch (error) {
      if (attempt >= 1) throw error;
    }
  }
  const reportsPath = target.scope[0]!;
  const marker = `${reportsPath}/.published/${date}.json`;
  // Only this clone's pending files are copied; reports on the old lease branch are historical.
  const records = worktreeStatusPaths(target.repoRoot, target.scope)
    .filter(
      (path) =>
        !path.startsWith(`${reportsPath}/.published/`) &&
        existsSync(resolve(target.repoRoot, path)),
    )
    .map((path) => [path, readFileSync(resolve(target.repoRoot, path))] as const);
  return inRegisterBranchSync(target, (worktree) => {
    for (let attempt = 0; attempt < 3; attempt++) {
      if (existsSync(join(worktree, marker))) return { published: [] };
      const base = gitOutput(worktree, ["rev-parse", "HEAD"]).trim();
      const changed: string[] = [];
      const copied = new Map<string, Buffer>();
      for (const [path, content] of records) {
        const destination = join(worktree, path);
        if (existsSync(destination) && readFileSync(destination).equals(content)) continue;
        mkdirSync(dirname(destination), { recursive: true });
        writeFileSync(destination, content);
        changed.push(path);
        copied.set(path, content);
      }
      if (!changed.length) return { published: [] };
      mkdirSync(dirname(join(worktree, marker)), { recursive: true });
      writeFileSync(
        join(worktree, marker),
        `${JSON.stringify({ date, reports: changed }, null, 2)}\n`,
      );
      commitPaths(worktree, [...changed, marker], `chore(routine): reports ${date}`);
      if (pushSnapshot(target, worktree, base)) {
        // Preserve formatted copies so branch-merge recognizes them, without losing a concurrent edit.
        for (const path of changed) {
          const source = resolve(target.repoRoot, path);
          const committed = readFileSync(join(worktree, path));
          if (existsSync(source) && readFileSync(source).equals(copied.get(path)!))
            writeFileSync(source, committed);
        }
        return { published: changed };
      }
    }
    throw new Error("daily report publication kept racing; retry routine publish");
  });
}

/** The lease of a `--force` run: never pushed as running, only recorded with the completion. */
export function forcedRoutineLease(
  sync: RoutineSync,
  routineId: string,
  slot: string,
  startedAt: Date,
): RoutineLease {
  return {
    v: 1,
    routine_id: routineId,
    slot,
    state: "running",
    host: sync.host,
    pid: process.pid,
    token: randomBytes(6).toString("hex"),
    acquired_at: isoSeconds(startedAt),
    expires_at: isoSeconds(startedAt),
    forced: true,
  };
}
