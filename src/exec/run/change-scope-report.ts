import { isLiveLock, readLockOwner } from "../slot-lock.js";
import {
  changeScopesDir,
  lockOwnerExited,
  readReservations,
  type Reservation,
  type ScopeOwnerInspection,
} from "./change-scope.js";

const MAX_LISTED_PATHS = 5;

function listPaths(paths: readonly string[]): string {
  const rest = paths.length - MAX_LISTED_PATHS;
  return `${paths.slice(0, MAX_LISTED_PATHS).join(", ")}${rest > 0 ? ` (+${rest} more)` : ""}`;
}

function describeScope(scope: Reservation["scope"]): string {
  if (scope.readOnly) return "none (read-only)";
  return scope.paths.length ? listPaths(scope.paths) : "unknown";
}

function describeStopped(item: string, owner: ScopeOwnerInspection, exited: boolean): string[] {
  if (owner.releasable)
    return [
      exited
        ? "next: nothing is left; the next run releases it"
        : `next: nothing is left, but its process may still exist; if it has ended, run: ${owner.releaseCommand}`,
    ];
  const changes = exited ? owner.changes() : undefined;
  const held = !changes
    ? "could not be determined; the whole reserved scope is held"
    : changes.length
      ? listPaths(changes)
      : "none; no item waits for it";
  return [
    owner.detail,
    `files still changed: ${held}`,
    owner.removed
      ? `next: no longer in the schedule; if its changes are not needed, run: ${owner.releaseCommand}`
      : `next: resume ${item} and integrate it`,
  ];
}

/** Reservations of the project and the items each one keeps waiting. Takes no lock. */
export function formatChangeScopeReport(
  executionPath: string,
  inspect: (item: string) => ScopeOwnerInspection,
): string {
  const reservations = readReservations(changeScopesDir(executionPath));
  const lines = [`change scope reservations: ${reservations.length}`];
  for (const { lockPath, record } of reservations) {
    const live = isLiveLock(lockPath);
    const pid = live ? readLockOwner(lockPath)?.pid : undefined;
    lines.push(`  ${record.item}: ${live ? `running${pid ? ` (pid ${pid})` : ""}` : "stopped"}`);
    lines.push(`    reserved: ${describeScope(record.scope)}`);
    if (!live)
      lines.push(
        ...describeStopped(record.item, inspect(record.item), lockOwnerExited(lockPath)).map(
          (line) => `    ${line}`,
        ),
      );
    for (const waiter of record.waiters ?? [])
      lines.push(`    waiting: ${waiter.item} — ${waiter.overlap} (since ${waiter.at})`);
  }
  return `${lines.join("\n")}\n`;
}
