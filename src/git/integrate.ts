import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { updateDistBuildFailureMarker } from "../exec/post-integration.js";
import { execRunLockPath } from "../exec/run/lock.js";
import { productIntegrationTarget, resolveProductIntegrationBranch } from "../exec/task-repos.js";
import { resolveProjectIntegrationBranch } from "../register/cross-project.js";
import { registerLifecyclePoolPath } from "../register/lifecycle-lock.js";
import { AGENT_ROLE_GUIDANCE, isAgentRoleEnvironment } from "../shared/agent-role.js";
import { CrossProcessMutex, isLiveLock, readLockOwner } from "../shared/cross-process-lock.js";
import { gitEnvironment } from "../shared/git-environment.js";
import { gitOutput, gitResult, summarizeGitHookFailure } from "../shared/git.js";
import { npmExecutable, spawnInvocation } from "../shared/platform-spawn.js";
import { hasRefspecSyntax } from "../shared/preview-branch.js";
import { isRunLogPath } from "../shared/run-records.js";
import {
  getProjectRepos,
  loadConfig,
  requireRepoRoot,
  selectConfigProjectId,
} from "../shared/specdojo-config.js";
import { gitExecutionPath, runGitChild } from "./git.js";

export type GitIntegrateOptions = {
  project?: string;
  /** Declared product repository (`projects.<id>.repos[].name`); omitted means the project repository. */
  repo?: string;
  body?: string;
  bodyFile?: string;
  build?: boolean;
  cwd?: string;
};

/** Exit code when the branch was integrated but the build after it failed. */
export const INTEGRATED_BUILD_FAILED_EXIT_CODE = 2;

const PROTECTED_TARGETS = new Set(["main", "master"]);
const UNFINISHED_OPERATIONS = ["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD"] as const;
const SHOWN_PATHS = 10;

type IntegrationTarget = {
  root: string;
  label: string;
  branch: string;
  /** Whether `repos[].setup.build` lets this repository be built (default true, as in exec). */
  buildable: boolean;
};

/** The same form Git and the runner's product integration give a merge commit. */
export function integrationSubject(source: string, target: string): string {
  return `Merge branch '${source}' into ${target}`;
}

function assertSource(source: string): void {
  if (source.length === 0 || source.startsWith("-") || hasRefspecSyntax(source)) {
    throw new Error(`git integrate: invalid branch: ${source || "(empty)"}`);
  }
  if (source.startsWith("exec/")) {
    throw new Error(
      `git integrate refuses ${source}: exec branches are integrated by the runner (exec resume)`,
    );
  }
  if (/^project\/[^/]+\/sync\//u.test(source)) {
    throw new Error(`git integrate refuses ${source}: use specdojo register branch-merge`);
  }
}

function resolveTarget(
  projectRoot: string,
  projectId: string,
  repoName: string | undefined,
): IntegrationTarget {
  const { config, configPath } = loadConfig(projectRoot);
  const project = config?.projects[projectId];
  if (!project) throw new Error(`Unknown project in ${configPath}: ${projectId}`);
  if (repoName === undefined) {
    return {
      root: projectRoot,
      label: "project repository",
      branch: resolveProjectIntegrationBranch(projectId, project),
      buildable: false,
    };
  }
  const repo = getProjectRepos(project).find((candidate) => candidate.name === repoName);
  if (!repo) {
    throw new Error(
      `git integrate --repo must name a repository declared in projects.${projectId}.repos: ${repoName}`,
    );
  }
  const root = gitOutput(requireRepoRoot(projectRoot, repo), [
    "rev-parse",
    "--show-toplevel",
  ]).trim();
  // The same choice as `exec run` (without its run-scoped `--integration-branch`):
  // `repos[].integration_branch`, else the branch checked out in the repository.
  const branch = productIntegrationTarget({
    repoRoot: root,
    integrationBranch: resolveProductIntegrationBranch(repo, new Map()),
  });
  if (branch === "HEAD") {
    throw new Error(
      `git integrate: ${root} is on a detached HEAD; check out the integration branch of ` +
        `repository ${repo.name}, or set projects.${projectId}.repos[].integration_branch`,
    );
  }
  return {
    root,
    label: `repository ${repo.name}`,
    branch,
    buildable: repo.setup?.build ?? true,
  };
}

/** Branches that are never an integration target, whether configured or checked out. */
function assertTarget(branch: string): void {
  if (PROTECTED_TARGETS.has(branch)) {
    throw new Error(
      `git integrate never merges into ${branch}; promote to it with a reviewed pull request`,
    );
  }
  if (branch.startsWith("exec/") || /^project\/[^/]+\/sync\//u.test(branch)) {
    throw new Error(
      `git integrate never merges into ${branch}; exec and sync branches are written by the runner`,
    );
  }
}

function hasBuildScript(root: string): boolean {
  const path = join(root, "package.json");
  if (!existsSync(path)) return false;
  const manifest = JSON.parse(readFileSync(path, "utf8")) as { scripts?: { build?: unknown } };
  return typeof manifest.scripts?.build === "string";
}

function assertBuildable(target: IntegrationTarget): void {
  if (!target.buildable) {
    throw new Error(
      `git integrate --build needs --repo with repos[].setup.build enabled; the ${target.label} has no build setting`,
    );
  }
  if (!hasBuildScript(target.root)) {
    throw new Error(
      `git integrate --build: no build script in ${join(target.root, "package.json")}`,
    );
  }
}

function readBody(options: GitIntegrateOptions, cwd: string): string | undefined {
  const body =
    options.bodyFile === undefined
      ? options.body
      : readFileSync(resolve(cwd, options.bodyFile), "utf8");
  if (body === undefined) return undefined;
  const text = body.trim();
  if (!text) throw new Error("git integrate: the body is empty");
  return text;
}

function revision(root: string, name: string): string | undefined {
  const result = gitResult(root, ["rev-parse", "--verify", "--quiet", name]);
  return result.status === 0 ? String(result.stdout).trim() : undefined;
}

function changedPaths(root: string, args: string[]): string[] {
  return gitOutput(root, args).split("\0").filter(Boolean);
}

function shownPaths(paths: readonly string[]): string {
  const more = paths.length - SHOWN_PATHS;
  return `${paths.slice(0, SHOWN_PATHS).join(", ")}${more > 0 ? `, +${more} more` : ""}`;
}

/** Tracked files that differ from HEAD, in the index or in the working tree. */
function trackedChanges(root: string): string[] {
  const names = ["--no-renames", "--name-only", "-z"];
  return [
    ...new Set([
      ...changedPaths(root, ["diff", "--cached", ...names]),
      ...changedPaths(root, ["diff", ...names]),
    ]),
  ];
}

function untrackedFiles(root: string): string[] {
  // Run logs stay untracked by design, also where `.gitignore` does not list them yet.
  return changedPaths(root, ["ls-files", "--others", "--exclude-standard", "-z"]).filter(
    (path) => !isRunLogPath(path),
  );
}

/**
 * A run that does not share the exec-run lock may have its agent in the main working tree, where a
 * merge changes the HEAD the runner compares. Worktree runs share the lock and are not affected.
 */
function assertNoExclusiveRun(executionPath: string): void {
  const lock = execRunLockPath(executionPath);
  if (!isLiveLock(lock)) return;
  const owner = readLockOwner(lock);
  if (owner?.shareable === true) return;
  throw new Error(
    "git integrate: an exec run that may use the main working tree is active " +
      `(${owner?.actor ?? "owner unavailable"}); retry after it ends`,
  );
}

function assertReady(target: IntegrationTarget): void {
  const { root, branch } = target;
  const current = gitResult(root, ["symbolic-ref", "--quiet", "--short", "HEAD"]);
  const name = current.status === 0 ? String(current.stdout).trim() : undefined;
  if (name !== branch) {
    throw new Error(
      `git integrate: ${root} is on ${name ?? "a detached HEAD"}, ` +
        `not on ${branch}, the integration branch of the ${target.label}`,
    );
  }
  const unfinished = UNFINISHED_OPERATIONS.find((ref) => revision(root, ref) !== undefined);
  if (unfinished) {
    throw new Error(
      `git integrate: an unfinished Git operation (${unfinished}) is left in ${root}`,
    );
  }
  const dirty = [...trackedChanges(root), ...untrackedFiles(root)];
  if (dirty.length > 0) {
    throw new Error(`git integrate: ${root} has uncommitted changes: ${shownPaths(dirty)}`);
  }
}

/**
 * Return the working tree to `before` after a merge that made no commit, and describe what was
 * done. The tree was clean before the merge, so what differs comes from the merge or its hooks; a
 * difference `merge --abort` cannot undo is saved as a patch first, in case someone else wrote it.
 */
function restoreBeforeMerge(root: string, before: string): string {
  if (revision(root, "HEAD") !== before) {
    return (
      `HEAD of ${root} moved from ${before}, so nothing was restored; ` +
      "check git log and git status"
    );
  }
  const notes = [`restored ${root} to ${before}`];
  if (revision(root, "MERGE_HEAD")) gitResult(root, ["merge", "--abort"]);
  if (revision(root, "MERGE_HEAD") || trackedChanges(root).length > 0) {
    const name = `specdojo-integrate-${Date.now()}.patch`;
    const patch = resolve(root, gitOutput(root, ["rev-parse", "--git-path", name]).trim());
    writeFileSync(patch, gitOutput(root, ["diff", "--binary", before]));
    const reset = gitResult(root, ["reset", "--hard", before]);
    if (reset.status !== 0) {
      return (
        `could not restore ${root}; run git merge --abort or git reset --hard ${before} there ` +
        `(changes saved in ${patch})`
      );
    }
    notes.push(`changes left by the merge or its hooks saved in ${patch}`);
  }
  const untracked = untrackedFiles(root);
  if (untracked.length > 0) notes.push(`untracked files kept: ${shownPaths(untracked)}`);
  return notes.join("; ");
}

async function mergeOrRestore(root: string, tip: string, messages: string[]): Promise<void> {
  const before = gitOutput(root, ["rev-parse", "HEAD"]).trim();
  const output: Buffer[] = [];
  // Merge the checked commit in the working tree of the target. Moving the branch from outside it
  // (git fetch <src>:<dst>, git branch -f) would stop the agents of other runs.
  const code = await runGitChild(
    [
      "merge",
      "--no-ff",
      "--no-squash",
      "--commit",
      "--no-edit",
      ...messages.flatMap((message) => ["-m", message]),
      tip,
    ],
    root,
    true,
    (chunk) => {
      output.push(chunk);
      process.stderr.write(chunk);
    },
  );
  if (code === 0 && revision(root, "HEAD^2") === tip) return;
  const conflicts = changedPaths(root, [
    "diff",
    "--no-renames",
    "--name-only",
    "--diff-filter=U",
    "-z",
  ]);
  const cause =
    conflicts.length > 0
      ? `conflicts in ${shownPaths([...new Set(conflicts)])}`
      : summarizeGitHookFailure(Buffer.concat(output).toString("utf8"));
  throw new Error(
    `git integrate failed (git exit ${code}): ${cause}\n${restoreBeforeMerge(root, before)}`,
  );
}

function runBuild(root: string): Promise<number> {
  return new Promise((resolveExit) => {
    const { command, args, options } = spawnInvocation(npmExecutable(), ["run", "build"]);
    // Asynchronous, so that the lifecycle lock stays alive while the build runs.
    const child = spawn(command, args, {
      cwd: root,
      env: gitEnvironment(),
      stdio: "inherit",
      ...options,
    });
    child.once("error", (error) => {
      process.stderr.write(`${error.message}\n`);
      resolveExit(1);
    });
    child.once("close", (code) => {
      resolveExit(code ?? 1);
    });
  });
}

async function buildAfterMerge(root: string, commit: string): Promise<number> {
  const code = await runBuild(root);
  // A failed tsc can leave a dist that looks current; the marker keeps the freshness check honest.
  if (code === 0 || existsSync(join(root, "dist"))) {
    updateDistBuildFailureMarker(root, code !== 0, commit);
  }
  if (code === 0) {
    process.stdout.write("Build: passed\n");
    return 0;
  }
  process.stderr.write(
    `git integrate: the branch is integrated, but npm run build failed (exit ${code}); ` +
      `fix it and run npm run build in ${root}\n`,
  );
  return INTEGRATED_BUILD_FAILED_EXIT_CODE;
}

/** Keep this process alive on a signal: the Git child ends, then the merge is undone here. */
async function surviveSignals<T>(run: () => Promise<T>): Promise<T> {
  const signals = ["SIGINT", "SIGTERM", "SIGHUP", "SIGQUIT"] as const;
  const ignore = (): void => {};
  for (const signal of signals) process.on(signal, ignore);
  try {
    return await run();
  } finally {
    for (const signal of signals) process.off(signal, ignore);
  }
}

/**
 * `specdojo git integrate <branch>`: merge a local work branch into the integration branch checked
 * out in the repository, under the lifecycle lock the runner uses for its own integration. It never
 * pushes, never targets `main` and never rewrites a commit.
 */
export async function runGitIntegrate(
  source: string,
  options: GitIntegrateOptions = {},
): Promise<number> {
  if (isAgentRoleEnvironment()) {
    throw new Error(
      `git integrate is forbidden during executor/reporter execution. ${AGENT_ROLE_GUIDANCE}`,
    );
  }
  assertSource(source);
  const cwd = options.cwd ?? process.cwd();
  const body = readBody(options, cwd);
  const projectRoot = gitOutput(cwd, ["rev-parse", "--show-toplevel"]).trim();
  const executionPath = gitExecutionPath(projectRoot, options.project);
  const { config } = loadConfig(projectRoot);
  const projectId = config && selectConfigProjectId(config, options.project, projectRoot);
  if (!projectId) throw new Error("git integrate: no project is configured");
  const target = resolveTarget(projectRoot, projectId, options.repo);
  assertTarget(target.branch);
  if (source === target.branch) {
    throw new Error(`git integrate: ${source} is the integration branch itself`);
  }
  if (options.build) assertBuildable(target);
  const mutex = new CrossProcessMutex(
    registerLifecyclePoolPath(executionPath),
    { actor: "specdojo-git", label: "git integrate" },
    {
      onWait: () =>
        process.stderr.write("Waiting for the exec-lifecycle lock held by another operation\n"),
    },
  );
  return mutex.runExclusive(async () => {
    // Checked under the lock, so that no integration of a run changes the answers.
    assertNoExclusiveRun(executionPath);
    assertReady(target);
    const { root } = target;
    const tip = revision(root, `refs/heads/${source}^{commit}`);
    if (!tip) {
      throw new Error(`git integrate: no local branch ${source} in the ${target.label} (${root})`);
    }
    if (gitResult(root, ["merge-base", "--is-ancestor", tip, "HEAD"]).status === 0) {
      process.stdout.write(`${source} is already integrated into ${target.branch}\n`);
      return 0;
    }
    const subject = integrationSubject(source, target.branch);
    await surviveSignals(() =>
      mergeOrRestore(root, tip, body === undefined ? [subject] : [subject, body]),
    );
    const commit = gitOutput(root, ["rev-parse", "HEAD"]).trim();
    process.stdout.write(`Integrated: ${subject}\nCommit: ${commit}\nNothing was pushed\n`);
    if (options.build) return buildAfterMerge(root, commit);
    if (target.buildable && hasBuildScript(root)) {
      process.stdout.write(`Build: not run (use --build, or run npm run build in ${root})\n`);
    }
    return 0;
  });
}
