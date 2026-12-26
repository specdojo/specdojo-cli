import { resolve } from "node:path";
import type {
  GradeExecution,
  GradeSameAgentPolicy,
  GradeWorktree,
  GradeWorktreeRuntime,
} from "../shared/agent-plan.js";
import {
  gitOutput,
  gitResult,
  gitResultAsync,
  summarizeGitHookFailure,
  worktreeStatusPaths,
} from "../shared/git.js";
import {
  getProjectExecutionPath,
  getProjectSchedulePath,
  loadConfig,
} from "../shared/specdojo-config.js";
import {
  defaultExecDefaultsPath,
  loadExecDefaultsConfig,
  resolveGradeExecution,
  resolveGradeSameAgentPolicy,
} from "./agent-config.js";
import {
  acquireSchedulerLockAsync,
  integrationLockTiming,
  releaseSchedulerLock,
} from "./events.js";
import { assertNoLeftoverStagedChanges, suspendStagedChanges } from "./merge-staged-changes.js";
import { configuredWorktreeBase } from "./run/shared.js";
import {
  ensureExecWorktree,
  resolveWorktreeBase,
  type NpmCiRunner,
  type WorktreeArtifactBuilder,
} from "./worktree.js";
import { abortMerge } from "./worktree-ops-merge.js";

function projectConfig(projectId: string) {
  const project = loadConfig().config?.projects[projectId];
  if (!project) throw new Error(`Unknown project: ${projectId}`);
  return project;
}

/** `run.grade_execution` of the exec-defaults that grading already uses for its actor. */
export function resolveGradeExecutionSetting(opts: {
  project: string;
  execDefaultsPath?: string;
}): GradeExecution {
  const project = projectConfig(opts.project);
  return resolveGradeExecution(
    loadExecDefaultsConfig(
      opts.execDefaultsPath ?? defaultExecDefaultsPath(),
      getProjectExecutionPath(project),
    ),
  );
}

/** `run.grade_same_agent` of the same exec-defaults (PJR-K609). */
export function resolveGradeSameAgentSetting(opts: {
  project: string;
  execDefaultsPath?: string;
}): GradeSameAgentPolicy {
  const project = projectConfig(opts.project);
  return resolveGradeSameAgentPolicy(
    loadExecDefaultsConfig(
      opts.execDefaultsPath ?? defaultExecDefaultsPath(),
      getProjectExecutionPath(project),
    ),
  );
}

/** Task id of a grade run worktree; project-qualified like exec task worktrees. */
export function gradeWorktreeTaskId(projectId: string, runId: string): string {
  return `${projectId}:grade-${runId}`;
}

function mergeInProgress(repoRoot: string): boolean {
  return gitResult(repoRoot, ["rev-parse", "--verify", "--quiet", "MERGE_HEAD"]).status === 0;
}

function branchTip(repoRoot: string, branch: string): string {
  return gitOutput(repoRoot, ["rev-parse", "--verify", `refs/heads/${branch}^{commit}`]).trim();
}

/**
 * Replace the grade branch commits with one commit carrying the run summary. The per-document
 * commits only exist so an interrupted run keeps its finished documents on the branch.
 */
function squashGradeBranch(
  repoRoot: string,
  branch: string,
  base: string,
  message: string,
): { squashed: string; previousTip: string } {
  const tip = branchTip(repoRoot, branch);
  const tree = gitOutput(repoRoot, ["rev-parse", "--verify", `${tip}^{tree}`]).trim();
  const squashed = gitOutput(repoRoot, ["commit-tree", tree, "-p", base, "-m", message]).trim();
  gitOutput(repoRoot, [
    "update-ref",
    "-m",
    "specdojo: squash grade branch before integration",
    `refs/heads/${branch}`,
    squashed,
    tip,
  ]);
  return { squashed, previousTip: tip };
}

function restoreGradeBranch(
  repoRoot: string,
  branch: string,
  squash: { squashed: string; previousTip: string },
): void {
  const result = gitResult(repoRoot, [
    "update-ref",
    "-m",
    "specdojo: restore grade branch after failed integration",
    `refs/heads/${branch}`,
    squash.previousTip,
    squash.squashed,
  ]);
  if (result.status !== 0) {
    process.stderr.write(
      `grade run: warning: could not restore ${branch} to ${squash.previousTip.slice(0, 12)}: ` +
        `${String(result.stderr ?? "").trim()}\n`,
    );
  }
}

function zeroSeparated(repoRoot: string, args: string[]): string[] {
  return gitOutput(repoRoot, args).split("\0").filter(Boolean);
}

/**
 * Merge the grade branch into the branch checked out at repoRoot. The branch is squashed into
 * one commit first; when repoRoot has not moved since the worktree was created the result is a
 * fast-forward, otherwise a `--no-ff` merge with the same message.
 */
export async function integrateGradeWorktree(opts: {
  repoRoot: string;
  project: string;
  worktree: GradeWorktree;
  message: string;
}): Promise<void> {
  const { repoRoot, worktree } = opts;
  const schedulePath = resolve(repoRoot, getProjectSchedulePath(projectConfig(opts.project)));
  const lock = await acquireSchedulerLockAsync(schedulePath, {
    actor: `grade-merge:${worktree.branch}`,
    ...integrationLockTiming(),
  });
  try {
    assertNoLeftoverStagedChanges(repoRoot);
    if (mergeInProgress(repoRoot))
      throw new Error(`A merge is already in progress in ${repoRoot}; finish or abort it first`);
    const base = gitOutput(repoRoot, ["merge-base", "HEAD", worktree.branch]).trim();
    const pending = Number.parseInt(
      gitOutput(repoRoot, ["rev-list", "--count", `${base}..${worktree.branch}`]).trim(),
      10,
    );
    if (!Number.isFinite(pending) || pending < 1) return;
    const mergePaths = new Set(
      zeroSeparated(repoRoot, [
        "diff",
        "--no-renames",
        "--name-only",
        "-z",
        `${base}..${worktree.branch}`,
      ]),
    );
    const overlap = worktreeStatusPaths(repoRoot).filter((path) => mergePaths.has(path));
    if (overlap.length > 0)
      throw new Error(`Current worktree changes overlap grade results: ${overlap.join(", ")}`);
    const squash = squashGradeBranch(repoRoot, worktree.branch, base, opts.message);
    const head = gitOutput(repoRoot, ["rev-parse", "--verify", "HEAD^{commit}"]).trim();
    const args =
      head === base
        ? ["merge", "--ff-only", worktree.branch]
        : ["merge", "--no-ff", "-m", opts.message, worktree.branch];
    const restoreStaged = suspendStagedChanges(repoRoot);
    let merged = false;
    try {
      const result = await gitResultAsync(repoRoot, args);
      if (result.status === 0) {
        merged = true;
        return;
      }
      const summary = summarizeGitHookFailure(`${result.stdout ?? ""}\n${result.stderr ?? ""}`);
      if (mergeInProgress(repoRoot)) {
        const aborted = abortMerge(repoRoot);
        if (aborted.status !== 0)
          throw new Error(
            `git merge failed: ${summary}; automatic git merge --abort failed; run git merge --abort manually in ${repoRoot}`,
          );
      }
      throw new Error(`git merge failed: ${summary}`);
    } finally {
      restoreStaged();
      if (!merged) restoreGradeBranch(repoRoot, worktree.branch, squash);
    }
  } finally {
    releaseSchedulerLock(lock);
  }
}

/** Remove an integrated grade worktree. Refuses while it has changes that are not ignored. */
export function removeGradeWorktree(opts: { repoRoot: string; worktree: GradeWorktree }): void {
  const { repoRoot, worktree } = opts;
  const dirty = worktreeStatusPaths(worktree.path);
  if (dirty.length > 0)
    throw new Error(`Grade worktree has uncommitted changes: ${dirty.join(", ")}`);
  if (gitResult(repoRoot, ["merge-base", "--is-ancestor", worktree.branch, "HEAD"]).status !== 0)
    throw new Error(`Grade branch is not integrated into HEAD: ${worktree.branch}`);
  // Only ignored files (node_modules, generated pages, run state) remain; they are rebuilt.
  gitOutput(repoRoot, ["worktree", "remove", "--force", worktree.path]);
  gitOutput(repoRoot, ["branch", "-d", worktree.branch]);
}

/** Runtime for `grade run --worktree`, built from the exec worktree parts. */
export function createGradeWorktreeRuntime(overrides?: {
  installDependencies?: NpmCiRunner;
  generateArtifacts?: WorktreeArtifactBuilder;
}): GradeWorktreeRuntime {
  return {
    prepare: async ({ repoRoot, project, runId }) => {
      const schedulePath = resolve(repoRoot, getProjectSchedulePath(projectConfig(project)));
      const worktreeBase = resolveWorktreeBase(
        repoRoot,
        undefined,
        configuredWorktreeBase(schedulePath),
      );
      const worktree = await ensureExecWorktree({
        repoRoot,
        worktreeBase,
        taskId: gradeWorktreeTaskId(project, runId),
        installDependencies: overrides?.installDependencies,
        generateArtifacts: overrides?.generateArtifacts,
      });
      return { path: worktree.path, branch: worktree.branch, created: worktree.created };
    },
    integrate: integrateGradeWorktree,
    remove: removeGradeWorktree,
  };
}
