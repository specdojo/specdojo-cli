import { AGENT_ROLE_ENV } from "../../shared/agent-role.js";
import { readRegisterSnapshotFromRefs } from "../../register/ref-snapshot.js";
import { loadRegisterItems, resolveRegisterPaths } from "../../register/register.js";
import {
  resolveRegisterBranchTarget,
  resolveSyncBranchTargets,
} from "../../shared/register-branch.js";
import {
  fetchSyncBranch,
  intakeLabel,
  mergeRegisterBranch,
  type RegisterMergeOptions,
} from "../../shared/register-merge.js";
import { unescapeMarkdownCell } from "../../shared/text.js";
import { CrossProcessMutex, isLiveLock, readLockOwner } from "../slot-lock.js";
import { resolveProjectPaths } from "../project.js";
import { execLifecyclePoolPath, execRunLockPath, inheritsExecRunLock } from "./lock.js";
import { type RunOpts } from "./shared.js";

/** Merges the sync branches into the current branch and prints each merge. */
export function mergeSyncBranchesWithReport(
  projectId: string,
  label: string,
  options: RegisterMergeOptions = {},
): void {
  const outcome = mergeRegisterBranch(projectId, options);
  for (const entry of outcome.status === "checked" ? outcome.branches : []) {
    if (entry.status === "merged") {
      process.stdout.write(
        `  [${label}] merged sync branch ${entry.source}: ${entry.commit.slice(0, 12)}\n`,
      );
    } else if (entry.status === "postponed") {
      process.stdout.write(
        `  [${label}] left ${entry.paths.length} bookkeeping file(s) of ${entry.source} for a ` +
          `later intake: not about this item\n`,
      );
    }
  }
}

/**
 * For the intake before one register item starts (PJR-CRMQ): the incoming bookkeeping is needed
 * only when it is about the item itself or an item it depends on, whose state decides whether it
 * may start. A file that names no item (anything but a ticket or an event file) counts as needed.
 * Bookkeeping of other items, and the exec events and routine reports, which a register item does
 * not read, wait for the next intake that needs them; the run start and the intake after the
 * integration take everything in.
 */
export function registerItemIntakeNeeds(item: {
  id: string;
  dependsOn?: readonly string[];
}): NonNullable<RegisterMergeOptions["needs"]> {
  const relevant = new Set(
    [item.id, ...(item.dependsOn ?? [])].map((ref) => ref.slice(ref.lastIndexOf(":") + 1)),
  );
  return (target, incoming) =>
    target.kind === "register" &&
    incoming.some((path) => {
      const label = intakeLabel(target, path);
      return !/^PJR-[0-9A-Z]{4}$/u.test(label) || relevant.has(label);
    });
}

export type SyncIntakeOptions = {
  projectId: string | undefined;
  executionPath: string;
  // Prefix of the printed lines: run, resume, cycle or plan.
  label: string;
  dryRun?: boolean;
  by?: string;
};

// An in-place agent runs on the current HEAD, and the runner blocks it when HEAD moves
// (agent-git-state). Runs are kept apart by the exec-run lock, but `exec plan` does not take it.
// A shareable run (register worktree mode) never has an agent on the root HEAD.
function isExclusiveRunElsewhere(executionPath: string): boolean {
  const lock = execRunLockPath(executionPath);
  return (
    isLiveLock(lock) &&
    readLockOwner(lock)?.shareable !== true &&
    !inheritsExecRunLock(executionPath)
  );
}

/**
 * Takes the sync branches in to the current branch before a command reads tasks or tickets
 * (PJR-CFND). It runs under the project's lifecycle lock, so it never overlaps an integration of a
 * worktree run. Does nothing without `sync`. Throws when the intake fails; the
 * caller must then start nothing. Register worktree runs also repeat the intake per item.
 */
export async function intakeSyncBranches(options: SyncIntakeOptions): Promise<void> {
  const { projectId, executionPath, label } = options;
  if (!projectId) return;
  const targets = resolveSyncBranchTargets(projectId);
  if (targets.length === 0) return;
  const branches = targets.map((target) => target.branch).join(", ");
  if (options.dryRun) {
    process.stdout.write(
      `[dry-run] would merge the sync branches into the current branch first: ${branches}\n`,
    );
    return;
  }
  if (Object.hasOwn(process.env, AGENT_ROLE_ENV)) {
    process.stdout.write(
      `[${label}] sync branch intake skipped: an agent must not change its checkout's HEAD\n`,
    );
    return;
  }
  const mutex = new CrossProcessMutex(
    execLifecyclePoolPath(executionPath),
    { actor: options.by ?? `exec-${label}`, label: "sync branch intake" },
    {
      onWait: () =>
        process.stdout.write(
          "  Waiting for the register lifecycle lock held by another operation\n",
        ),
    },
  );
  await mutex.runExclusive(() => {
    if (isExclusiveRunElsewhere(executionPath)) {
      process.stdout.write(
        `[${label}] sync branch intake skipped: another exec run uses this checkout; ` +
          `reading the current files\n`,
      );
      return;
    }
    try {
      mergeSyncBranchesWithReport(projectId, label);
    } catch (error) {
      const cause = error instanceof Error ? error.message : String(error);
      throw new Error(
        `[${label}] sync branch intake failed: ${cause}\n` +
          `Nothing was started or claimed after the failure. Fix the cause above, ` +
          `confirm with "specdojo register branch-merge --project ${projectId}", ` +
          `then run the same command again.`,
        { cause: error },
      );
    }
  });
}

/** The intake at the start of exec run / resume / cycle, with the project resolved from `opts`. */
export async function intakeSyncBranchesForRun(
  opts: RunOpts,
  label: "run" | "resume" | "cycle",
): Promise<void> {
  const paths = resolveProjectPaths({ project: opts.project });
  await intakeSyncBranches({
    projectId: paths.projectId ?? opts.project ?? process.env.SPECDOJO_PROJECT,
    executionPath: paths.executionPath,
    label,
    dryRun: opts.dryRun,
    by: opts.by,
  });
}

/**
 * For a dry run, which does not take the sync branches in: reports the requested items that only
 * the register sync branch has, and returns their IDs. The branch is fetched, so an item another
 * clone published is found too, but HEAD and the working tree stay as they are. Items found
 * nowhere are left to the caller's own lookup. Does nothing without `sync`.
 */
export function reportItemsAwaitingIntake(
  projectId: string,
  requestedIds: readonly string[],
): ReadonlySet<string> {
  const target = resolveRegisterBranchTarget(projectId);
  if (!target) return new Set();
  const local = new Set(
    loadRegisterItems(resolveRegisterPaths({ project: projectId })).map((view) => view.id),
  );
  const missing = new Set(requestedIds.filter((id) => !local.has(id)));
  if (missing.size === 0) return missing;
  let commit: string;
  try {
    commit = fetchSyncBranch(target);
  } catch (error) {
    const cause = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Register item not found in the current branch: ${[...missing].join(", ")}\n` +
        `Could not check the sync branch ${target.branch}: ${cause}`,
      { cause: error },
    );
  }
  const { items } = readRegisterSnapshotFromRefs(
    target.repoRoot,
    [commit],
    target.registerPath,
    missing,
  );
  for (const { id, item } of items) {
    process.stdout.write(
      `[dry-run] register item: ${id} — ${unescapeMarkdownCell(item.title)}  [${item.type}]\n` +
        `[dry-run]   only on the sync branch ${target.branch}; the run finds it after the intake. ` +
        `Its agents and plan are not shown here; take the branch in with ` +
        `"specdojo register branch-merge --project ${projectId}" to see them.\n`,
    );
  }
  return new Set(items.map(({ id }) => id));
}
