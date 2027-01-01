import { existsSync } from "node:fs";
import { PJR_ID_RE } from "../../register/item.js";
import { foldEventsToState, readAllEventFiles } from "../events.js";
import { productBranchExists, existingProductTaskBranch } from "../product-branch-records.js";
import { resolveRegisterRunTarget } from "../register.js";
import { isProductExcludedPath, zeroSeparated } from "../repo-integration-git.js";
import { buildInitialStateFromStrategy } from "../schedule/initial.js";
import { buildScheduleIndex } from "../schedule/schedule.js";
import { qualifyTaskId } from "../shared.js";
import {
  configuredProductReposForProject,
  findProductWorktrees,
  productIntegrationTarget,
  withRunIntegrationBranch,
} from "../task-repos.js";
import {
  execBranchExists,
  findExecWorktree,
  gitOutput,
  gitResult,
  worktreeNameFromTaskId,
} from "../worktree.js";
import { isItemBookkeepingPath, type ScopeOwnerInspection } from "./change-scope.js";

/** One checkout or branch that may hold work the stopped run has not integrated. */
type TaskWork = {
  repo: string;
  repoRoot: string;
  branch: string;
  target: string;
  /** Absent when only the branch is left. */
  path?: string;
};

// Register and schedule runs share the reservation directory. Either entry point must be able
// to inspect an owner started from the other, using current state rather than ready.json.
export function inspectScopeOwner(params: {
  item: string;
  projectId: string | undefined;
  repoRoot: string;
  schedulePath: string;
}): ScopeOwnerInspection {
  const { item, projectId } = params;
  const releaseCommand = `specdojo exec slots${projectId ? ` --project ${projectId}` : ""} --release-scope ${item}`;
  let removed = false;
  try {
    const { state, active, removed: gone } = ownerState(params);
    removed = gone;
    const work = taskWork(params);
    const kept = [
      ...work.map((entry) =>
        entry.path
          ? `worktree ${entry.repo}: ${entry.path}`
          : `branch ${entry.repo}: ${entry.branch}`,
      ),
      ...(active ? [`state: ${state}`] : []),
    ];
    let changes: string[] | undefined;
    let inspected = false;
    return {
      releasable: kept.length === 0,
      removed,
      detail: kept.length > 0 ? `left by the stopped run: ${kept.join(", ")}` : "nothing is left",
      releaseCommand,
      changes: () => {
        if (!inspected) changes = remainingChanges(work);
        inspected = true;
        return changes;
      },
    };
  } catch (error) {
    // Unknown state or an unavailable worktree registry cannot prove a reservation is unused.
    const reason = (error instanceof Error ? error.message : String(error)).split("\n")[0];
    return {
      releasable: false,
      removed,
      detail: `could not be inspected: ${reason}`,
      releaseCommand,
      changes: () => undefined,
    };
  }
}

/** Current state of the owner. `active` covers running and stopped (waiting, blocked) ones. */
function ownerState(params: {
  item: string;
  projectId: string | undefined;
  schedulePath: string;
}): { state: string; active: boolean; removed: boolean } {
  const { item, projectId, schedulePath } = params;
  if (PJR_ID_RE.test(item)) {
    if (!projectId) throw new Error("the project id is unknown");
    const { status } = resolveRegisterRunTarget(projectId, item).item;
    return {
      state: status,
      active: status === "in-progress" || status === "waiting",
      removed: false,
    };
  }
  const schedule = buildScheduleIndex(schedulePath);
  const removed = !schedule.nodes.has(item);
  // Events of a task that left the schedule are skipped by the fold, so add it back for the lookup.
  const nodes = new Map(schedule.nodes);
  if (removed)
    nodes.set(item, {
      id: item,
      name: item,
      kind: "task",
      duration_days: 0,
      depends_on: [],
      schedule_file: "",
    });
  const snapshot = foldEventsToState(
    readAllEventFiles(schedulePath),
    { ...schedule, nodes },
    schedulePath,
    buildInitialStateFromStrategy(schedulePath, schedule),
  );
  const state = snapshot.tasks[item]?.state ?? "todo";
  return { state, active: state === "doing" || state === "blocked", removed };
}

function taskWork(params: {
  item: string;
  projectId: string | undefined;
  repoRoot: string;
}): TaskWork[] {
  const { item, projectId, repoRoot } = params;
  const taskId = qualifyTaskId(projectId, item);
  const work: TaskWork[] = [];
  const worktree = findExecWorktree(repoRoot, taskId);
  if (worktree || execBranchExists(repoRoot, taskId)) {
    const branch = worktree?.branch ?? `exec/${worktreeNameFromTaskId(taskId)}`;
    work.push({ repo: "project", repoRoot, branch, target: "HEAD", path: worktree?.path });
  }
  for (const declared of configuredProductReposForProject(projectId)) {
    if (!existsSync(declared.repoRoot))
      throw new Error(`product repository "${declared.name}" does not exist: ${declared.repoRoot}`);
    const branch = existingProductTaskBranch(declared.repoRoot, taskId);
    // A name reserved by a run that stopped before creating the branch holds no work.
    if (!branch || !productBranchExists(declared.repoRoot, branch)) continue;
    const product = withRunIntegrationBranch(declared, taskId);
    work.push({
      repo: product.name,
      repoRoot: product.repoRoot,
      branch,
      target: productIntegrationTarget(product),
      path: findProductWorktrees([declared], taskId)[0]?.path,
    });
  }
  return work;
}

/**
 * Files the stopped run changed and has not integrated, as `<repo>:<path>`. Undefined when they
 * cannot be determined, which includes a task whose project worktree and branch are both gone.
 */
function remainingChanges(work: readonly TaskWork[]): string[] | undefined {
  if (!work.some((entry) => entry.repo === "project")) return undefined;
  try {
    const paths = work.flatMap((entry) =>
      changedFiles(entry)
        .filter(
          (path) =>
            !isItemBookkeepingPath(path) &&
            !isProductExcludedPath(path) &&
            !/(?:^|\/)generated\//.test(path),
        )
        .map((path) => `${entry.repo}:${path}`),
    );
    return [...new Set(paths)].sort();
  } catch {
    return undefined;
  }
}

function changedFiles({ repoRoot, branch, target, path }: TaskWork): string[] {
  const targetCommit = gitOutput(repoRoot, ["rev-parse", "--verify", `${target}^{commit}`]).trim();
  const diff = ["diff", "--name-only", "-z", "--no-renames", "--no-ext-diff"];
  if (!path) {
    const base = gitOutput(repoRoot, ["merge-base", targetCommit, `refs/heads/${branch}`]).trim();
    return zeroSeparated(repoRoot, [...diff, base, `refs/heads/${branch}`, "--"]);
  }
  // While the target is being merged into the task branch, its incoming files are staged too.
  // Compare with the merged commit so that only the files of this task remain.
  const merging = gitResult(path, ["rev-parse", "--verify", "--quiet", "MERGE_HEAD"]);
  const base =
    merging.status === 0 && typeof merging.stdout === "string"
      ? merging.stdout.trim()
      : gitOutput(path, ["merge-base", targetCommit, "HEAD"]).trim();
  return [
    ...zeroSeparated(path, [...diff, base, "--"]),
    ...zeroSeparated(path, [...diff, "--cached", base, "--"]),
    ...zeroSeparated(path, ["ls-files", "--others", "--exclude-standard", "-z"]),
  ];
}
