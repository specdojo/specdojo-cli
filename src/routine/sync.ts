// routine の記録を sync/routine の専用ブランチへ記帳し、同じブランチで回ごとの実行を取り合う
// （PJR-XZZM）。複数のマシンで同じ回を二重に実行しないよう、回ごとの「実行中」の印を
// fast-forward だけの push で取り、push が通ったマシンだけが実行する。
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pushRegisterBranchForProject } from "../register/branch-push.js";
import {
  gitOutput,
  gitResult,
  repoRelative,
  restoreIndexAfterPathspecCommit,
  worktreeStatusPaths,
} from "../shared/git.js";
import {
  inRegisterBranchSync,
  isPushRaceRejection,
  pushRegisterBranch,
  resolveRoutineBranchTarget,
  type RegisterBranchTarget,
} from "../shared/register-branch.js";
import { getProjectExecutionPath, loadConfig } from "../shared/specdojo-config.js";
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

/** Lease marks older than this are removed when a routine publishes its records. */
const LEASE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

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
  const target = resolveRoutineBranchTarget(projectId);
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

function isRejected(result: ReturnType<typeof gitResult>): boolean {
  return isPushRaceRejection(`${String(result.stdout ?? "")}\n${String(result.stderr ?? "")}`);
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Creates the routine branch on its first use, tracks it from the remote, or publishes records
 * a failed run left behind. A failure means the remote cannot be used for this run.
 */
export async function prepareRoutineBranch(
  sync: RoutineSync,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  let reason = "";
  // Two machines may create the branch at once; the loser tracks the winner's branch on retry.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await pushRegisterBranchForProject(sync.target.projectId, "UTC", {}, "routine");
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
        const push = gitResult(worktree, [
          "push",
          "--porcelain",
          "--",
          target.remote,
          `HEAD:refs/heads/${target.branch}`,
        ]);
        if (push.status === 0) return { kind: "acquired", lease };
        // Drop only the mark commit so a failed take leaves nothing to publish.
        gitOutput(worktree, ["reset", "--hard", base]);
        if (!isRejected(push)) {
          throw new Error(
            `push of the routine lease failed: ` +
              `${String(push.stdout ?? "")}${String(push.stderr ?? "")}`.trim(),
          );
        }
        gitOutput(worktree, [
          "pull",
          "--rebase",
          "--no-autostash",
          "--",
          target.remote,
          target.branch,
        ]);
      }
      throw new Error(`the routine lease of ${params.routineId} ${params.slot} kept moving`);
    });
  } catch (error) {
    return { kind: "unavailable", reason: describeError(error) };
  }
}

function scopeRecordPaths(target: RegisterBranchTarget): string[] {
  return worktreeStatusPaths(target.repoRoot, target.scope).filter((path) =>
    existsSync(resolve(target.repoRoot, path)),
  );
}

function expiredLeasePaths(worktree: string, sync: RoutineSync, now: Date): string[] {
  const root = join(worktree, sync.leasesPath);
  if (!existsSync(root)) return [];
  const paths: string[] = [];
  for (const routine of readdirSync(root, { withFileTypes: true })) {
    if (!routine.isDirectory()) continue;
    for (const file of readdirSync(join(root, routine.name))) {
      const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z\.json$/u.exec(file);
      if (!match) continue;
      const [, y, mo, d, h, mi, s] = match;
      const slot = Date.parse(`${y}-${mo}-${d}T${h}:${mi}:${s}Z`);
      if (now.getTime() - slot > LEASE_RETENTION_MS) {
        paths.push(`${sync.leasesPath}/${routine.name}/${file}`);
      }
    }
  }
  return paths;
}

export type RoutinePublishResult = { published: string[] };

/**
 * Publishes the routine records of the working tree and, when given, the completion mark of an
 * occurrence. The records stay in the working tree so that later runs still read them (the
 * watch scan compares with its earlier events); `register branch-merge` removes the copies that
 * equal the branch before it merges. A copy a hook reformatted on the branch is replaced by the
 * branch content, so that the intake recognizes it.
 */
export function publishRoutineRecords(
  sync: RoutineSync,
  params: {
    message: string;
    completion?: { lease: RoutineLease; result: string; forced?: boolean };
    now?: () => Date;
  },
): RoutinePublishResult {
  const { target } = sync;
  const now = params.now ?? (() => new Date());
  const records = scopeRecordPaths(target);
  const copied = new Map<string, Buffer>();
  return inRegisterBranchSync(target, (worktree) => {
    const changed: string[] = [];
    for (const path of records) {
      const content = readFileSync(resolve(target.repoRoot, path));
      const destination = join(worktree, path);
      if (existsSync(destination) && readFileSync(destination).equals(content)) continue;
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, content);
      copied.set(path, content);
      changed.push(path);
    }
    if (params.completion) {
      const { lease } = params.completion;
      const path = leaseRelativePath(sync, lease.routine_id, lease.slot);
      writeLease(worktree, path, {
        ...lease,
        state: "done",
        completed_at: isoSeconds(now()),
        result: params.completion.result,
        ...(params.completion.forced ? { forced: true } : {}),
      });
      changed.push(path);
    }
    const expired = expiredLeasePaths(worktree, sync, now()).filter(
      (path) => !changed.includes(path),
    );
    for (const path of expired) rmSync(join(worktree, path), { force: true });
    const paths = [...changed, ...expired];
    if (paths.length === 0) return { published: [] };
    commitPaths(worktree, paths, params.message);
    pushRegisterBranch(target, worktree);
    for (const [path, content] of copied) {
      const source = resolve(target.repoRoot, path);
      const committed = readFileSync(join(worktree, path));
      if (!committed.equals(content) && readFileSync(source).equals(content)) {
        writeFileSync(source, committed);
      }
    }
    return { published: [...copied.keys()] };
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
