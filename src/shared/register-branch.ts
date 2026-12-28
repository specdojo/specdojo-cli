import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import {
  acquirePoolSlotSync,
  CrossProcessMutex,
  delay,
  LOCK_POLL_MS,
  releaseLock,
  tryAcquirePoolSlot,
  type LockHandle,
  type SyncWaitOptions,
} from "./cross-process-lock.js";
import { CommitRolledBackError } from "./commit-rollback.js";
import {
  formatGitResultFailure,
  gitOutput,
  gitResult,
  repoRelative,
  worktreeStatusPaths,
} from "./git.js";
import {
  syncRemoteGitOutput,
  syncRemoteGitResult,
  type SyncRemoteGitResult,
} from "./git-network.js";
import { sharedTranslator } from "./messages/index.js";
import type { OutputLocale } from "./output-locale.js";
import {
  DEFAULT_SYNC_FETCH_TIMEOUT_SECONDS,
  getOutputLocale,
  getProjectExecutionPath,
  getProjectRegisterPath,
  getProjectSchedulePath,
  loadConfig,
  specdojoRootDir,
  SYNC_BRANCH_KINDS,
  type SpecDojoProjectConfig,
  type SyncBranchKind,
} from "./specdojo-config.js";
import { resolveWorktreeBase, SYNC_WORKTREE_DIRNAME } from "./worktree-base.js";
import { assertWorktreeBaseWritable } from "./worktree-base-access.js";

/**
 * A dedicated branch that publishes bookkeeping. `scope` lists the repo-relative directories the
 * branch may change.
 */
export type RegisterBranchTarget = {
  repoRoot: string;
  projectId: string;
  kind: SyncBranchKind;
  branch: string;
  remote: string;
  registerPath: string;
  eventsPath: string;
  scope: string[];
  /** Limit of one Git command that communicates with the remote (PJR-APTB, PJR-9S0T). */
  fetchTimeoutSeconds: number;
  /** Language of the guidance: `output_locale` of the config that enabled `sync`. */
  locale: OutputLocale;
};

/**
 * Name and remote of the branch that carries the project's register tickets, or undefined when
 * `sync` is not enabled. Pure: does not consult Git or validate names.
 */
export function registerSyncBranchName(
  projectId: string,
  project: Pick<SpecDojoProjectConfig, "sync">,
): { branch: string; remote: string } | undefined {
  const sync = project.sync?.enabled ? project.sync : undefined;
  if (!sync) return undefined;
  const remote = sync.remote?.trim() || "origin";
  const branch = sync.branches?.register?.branch?.trim() || `project/${projectId}/sync/register`;
  return { branch, remote };
}

// The targets are resolved several times per command, and every resolution would start Git for the
// same few names. The rules depend on the name alone, except for `@{-1}`, which Git expands from
// the checkout history of the repository.
const validBranchNames = new Set<string>();

function validatedBranch(repoRoot: string, setting: string, branch: string): string {
  if (validBranchNames.has(branch)) return branch;
  if (gitResult(repoRoot, ["check-ref-format", "--branch", branch]).status !== 0) {
    throw new Error(`Invalid ${setting}: ${branch}`);
  }
  if (!branch.includes("@{")) validBranchNames.add(branch);
  return branch;
}

/**
 * Every sync branch of the project in intake order (register, exec-events, then routine), or an
 * empty array when `sync` is not enabled. `repoRoot` selects a repository other than the current
 * one.
 */
export function resolveSyncBranchTargets(
  projectId: string,
  repoRoot: string = specdojoRootDir(),
): RegisterBranchTarget[] {
  const { config } = loadConfig(repoRoot);
  const project = config?.projects[projectId];
  const sync = project?.sync?.enabled ? project.sync : undefined;
  if (!project || !sync) return [];
  const remote = sync.remote?.trim() || "origin";
  // Only named remotes are accepted; never treat the setting as a URL or a Git option.
  if (!/^(?!-)[^\s:]+$/.test(remote)) throw new Error(`Invalid sync.remote: ${remote}`);
  if (!gitOutput(repoRoot, ["remote"]).trim().split(/\r?\n/).includes(remote)) {
    throw new Error(
      `Register remote ${remote} is not configured; add a named remote before enabling sync.`,
    );
  }
  const registerSetting = getProjectRegisterPath(project);
  if (!registerSetting) throw new Error(`project_register_path not set for ${projectId}`);
  const registerPath = repoRelative(repoRoot, resolve(repoRoot, registerSetting));
  const eventsPath = repoRelative(
    repoRoot,
    resolve(repoRoot, getProjectExecutionPath(project), "exec", "events"),
  );
  const fetchTimeoutSeconds = sync.fetch_timeout_seconds ?? DEFAULT_SYNC_FETCH_TIMEOUT_SECONDS;
  const base = {
    repoRoot,
    projectId,
    remote,
    registerPath,
    eventsPath,
    fetchTimeoutSeconds,
    locale: getOutputLocale(config),
  };
  const routineScope = routineRecordScope(repoRoot, getProjectExecutionPath(project));
  const targets = SYNC_BRANCH_KINDS.map((kind): RegisterBranchTarget => {
    const configured = validatedBranch(
      repoRoot,
      `sync.branches.${kind}.branch`,
      sync.branches?.[kind]?.branch?.trim() || `project/${projectId}/sync/${kind}`,
    );
    // The old routine branch remains the lease store. A fresh report branch has no lease
    // commits in its ancestry, including when upgrading a repository with unpublished leases.
    const branch = kind === "routine" ? `${configured}-reports` : configured;
    return {
      ...base,
      kind,
      branch: validatedBranch(repoRoot, `sync.branches.${kind}.branch`, branch),
      scope:
        kind === "register" ? [registerPath] : kind === "exec-events" ? [eventsPath] : routineScope,
    };
  });
  const leaseBranch = targets
    .find((target) => target.kind === "routine")!
    .branch.slice(0, -"-reports".length);
  if (targets.some((target) => target.branch === leaseBranch)) {
    throw new Error(
      `sync routine lease and report/register/event branches must name different branches: ${leaseBranch}`,
    );
  }
  for (const [index, target] of targets.entries()) {
    const other = targets.slice(0, index).find((earlier) => earlier.branch === target.branch);
    if (other) {
      throw new Error(
        `sync.branches.${other.kind} and sync.branches.${target.kind} must name different branches: ` +
          target.branch,
      );
    }
  }
  return targets;
}

/** Only daily report snapshots are merged into the integration branch. */
export function routineRecordScope(repoRoot: string, executionPath: string): string[] {
  return [repoRelative(repoRoot, resolve(repoRoot, executionPath, "reports"))];
}

/** The original routine branch coordinates occurrences and is never merged by branch-merge. */
export function resolveRoutineLeaseTarget(projectId: string): RegisterBranchTarget | undefined {
  const reports = resolveRoutineBranchTarget(projectId);
  if (!reports) return undefined;
  const { config } = loadConfig(reports.repoRoot);
  const project = config!.projects[projectId];
  return {
    ...reports,
    branch: reports.branch.slice(0, -"-reports".length),
    scope: [
      repoRelative(
        reports.repoRoot,
        resolve(reports.repoRoot, getProjectExecutionPath(project), "routines", "leases"),
      ),
    ],
  };
}

/** The branch that carries register tickets and events, or undefined when sync is disabled. */
export function resolveRegisterBranchTarget(
  projectId: string,
  repoRoot?: string,
): RegisterBranchTarget | undefined {
  return resolveSyncBranchTargets(projectId, repoRoot).find((target) => target.kind === "register");
}

/** The branch that carries `execution/exec/events/`, or undefined when sync is disabled. */
export function resolveExecEventsBranchTarget(projectId: string): RegisterBranchTarget | undefined {
  return resolveSyncBranchTargets(projectId).find((target) => target.kind === "exec-events");
}

/** The branch that carries daily routine reports, or undefined when `sync` is disabled. */
export function resolveRoutineBranchTarget(projectId: string): RegisterBranchTarget | undefined {
  return resolveSyncBranchTargets(projectId).find((target) => target.kind === "routine");
}

/** The sync branch selected by kind. */
export function resolveSyncBranchTarget(
  projectId: string,
  kind: SyncBranchKind,
): RegisterBranchTarget | undefined {
  if (kind === "register") return resolveRegisterBranchTarget(projectId);
  if (kind === "exec-events") return resolveExecEventsBranchTarget(projectId);
  return resolveRoutineBranchTarget(projectId);
}

/** True when `path` (repo-relative) is published through one of the project's sync branches. */
export function isInSyncScope(targets: readonly RegisterBranchTarget[], path: string): boolean {
  return targets.some((target) => isInBranchScope(target, path));
}

export function isInBranchScope(target: RegisterBranchTarget, path: string): boolean {
  return target.scope.some((prefix) => path.startsWith(`${prefix}/`));
}

export function execEventsBranchForSchedule(
  schedulePath: string,
): RegisterBranchTarget | undefined {
  const repoRoot = specdojoRootDir();
  const { config } = loadConfig(repoRoot);
  const entry = Object.entries(config?.projects ?? {}).find(
    ([, project]) => resolve(repoRoot, getProjectSchedulePath(project)) === resolve(schedulePath),
  );
  return entry ? resolveExecEventsBranchTarget(entry[0]) : undefined;
}

export function assertRegisterBranchPaths(
  target: RegisterBranchTarget,
  paths: readonly string[],
): void {
  const outside = paths.filter((path) => !isInBranchScope(target, path));
  if (outside.length) {
    throw new Error(
      `Sync branch ${target.branch} cannot include paths outside ${target.scope.join(", ")}: ` +
        outside.join(", "),
    );
  }
}

function branchStoragePaths(target: RegisterBranchTarget): {
  storage: string;
  pool: string;
  metadataPool: string;
  worktreeRoot: string;
  worktree: string;
} {
  const commonDir = resolve(
    target.repoRoot,
    gitOutput(target.repoRoot, ["rev-parse", "--git-common-dir"]).trim(),
  );
  const key = createHash("sha256").update(target.branch).digest("hex").slice(0, 16);
  // Sync branches live under specdojo/sync/<kind>.
  const branchPath = join("sync", target.kind, key);
  const storage = join(commonDir, "specdojo", branchPath);
  const place = syncWorktreePlace(target, commonDir, branchPath);
  // Each branch has its own lock, so a register write no longer waits for the exec-events writes
  // of a run's integration (PJR-8AT2). The repository-wide lock is kept only for the short steps
  // that share the main worktree's metadata across branches and projects: the fetch into
  // FETCH_REF, branch creation and `git worktree add`.
  // The locks stay in the common directory even when the worktree moves (PJR-P05C), so every
  // process of the repository shares them whatever local config it reads.
  return {
    storage,
    pool: join(storage, "lock"),
    metadataPool: join(commonDir, "specdojo", "register", "lock"),
    worktreeRoot: place.root,
    worktree: join(place.root, place.directory, "worktree"),
  };
}

/**
 * Where the branch's worktree goes: under `sync_worktree_root` of the local config when it is
 * set, otherwise under `<worktree_base>/.sync/` of the project (PJR-37YQ). One root may serve
 * several repositories, so each gets its own directory.
 */
function syncWorktreePlace(
  target: RegisterBranchTarget,
  commonDir: string,
  branchPath: string,
): { root: string; directory: string } {
  const { config, syncWorktreeRoot: root } = loadConfig(target.repoRoot);
  const repository = createHash("sha256").update(commonDir).digest("hex").slice(0, 16);
  if (!root) {
    const worktreeBase = resolveWorktreeBase(
      target.repoRoot,
      undefined,
      config?.projects[target.projectId]?.run?.worktree_base,
    );
    return {
      root: worktreeBase,
      directory: join(SYNC_WORKTREE_DIRNAME, repository, branchPath),
    };
  }
  const mainRoot = dirname(commonDir);
  const fromMain = relative(mainRoot, root);
  if (!fromMain || (!fromMain.startsWith("..") && !isAbsolute(fromMain))) {
    throw new Error(
      `sync_worktree_root (${root}) must be outside the main working tree ${mainRoot}; ` +
        `fix .specdojo/specdojo.local.config.json.`,
    );
  }
  return { root, directory: join(repository, branchPath) };
}

type BranchStorage = {
  pool: string;
  metadataPool: string;
  worktreeRoot: string;
  worktree: string;
};

function branchStorage(target: RegisterBranchTarget): BranchStorage {
  const paths = branchStoragePaths(target);
  mkdirSync(paths.storage, { recursive: true });
  return {
    pool: paths.pool,
    metadataPool: paths.metadataPool,
    worktreeRoot: paths.worktreeRoot,
    worktree: paths.worktree,
  };
}

const BRANCH_LOCK_OWNER = { actor: "SpecDojo", label: "register sync" } as const;

function branchMutex(target: RegisterBranchTarget, pool: string): CrossProcessMutex {
  return new CrossProcessMutex(pool, BRANCH_LOCK_OWNER, {
    onWait: () => process.stdout.write(`Waiting for the sync branch lock of ${target.branch}\n`),
  });
}

function metadataMutex(pool: string): CrossProcessMutex {
  return new CrossProcessMutex(pool, BRANCH_LOCK_OWNER, {
    onWait: () => process.stdout.write("Waiting for the repository lock of the sync branches\n"),
  });
}

/** The worktree that has the register branch checked out, and where the sync would create one. */
export function registerBranchWorktree(target: RegisterBranchTarget): {
  worktree: string | undefined;
  fallback: string;
} {
  return {
    worktree: worktreeForBranch(target) ?? rebasingWorktreeForBranch(target),
    fallback: branchStoragePaths(target).worktree,
  };
}

/** A stopped rebase detaches HEAD, so the worktree is found through the rebase's head-name. */
function rebasingWorktreeForBranch(target: RegisterBranchTarget): string | undefined {
  const detached: string[] = [];
  let path: string | undefined;
  for (const line of gitOutput(target.repoRoot, ["worktree", "list", "--porcelain", "-z"]).split(
    "\0",
  )) {
    if (line.startsWith("worktree ")) path = line.slice(9);
    if (line === "detached" && path && existsSync(path)) detached.push(path);
  }
  return detached.find((worktree) =>
    ["rebase-merge", "rebase-apply"].some((name) => {
      const headName = resolve(
        worktree,
        gitOutput(worktree, ["rev-parse", "--git-path", `${name}/head-name`]).trim(),
      );
      return (
        existsSync(headName) &&
        readFileSync(headName, "utf8").trim() === `refs/heads/${target.branch}`
      );
    }),
  );
}

/** True while a rebase is stopped in the worktree (for example on a conflict). */
export function isRegisterRebaseInProgress(worktree: string): boolean {
  return ["rebase-merge", "rebase-apply"].some((name) =>
    existsSync(resolve(worktree, gitOutput(worktree, ["rev-parse", "--git-path", name]).trim())),
  );
}

/** Clears the marker left by a failed sync once the bookkeeping has been published. */
export function clearRegisterRecovery(worktree: string): void {
  const marker = recoveryMarker(worktree);
  if (existsSync(marker)) unlinkSync(marker);
}

/**
 * Runs `operation` under the lock shared with every register sync, without preparing the
 * worktree. `register branch-push` uses it to create, publish and recover the branch itself.
 */
export async function inRegisterBranchLock<T>(
  target: RegisterBranchTarget,
  operation: () => Promise<T> | T,
): Promise<T> {
  const storage = branchStorage(target);
  // branch-push creates, fetches and recovers the branch from the main worktree throughout, so it
  // also holds the repository-wide lock. The order (branch, then repository) matches
  // inRegisterBranch, so the two cannot deadlock.
  return branchMutex(target, storage.pool).runExclusive(() =>
    metadataMutex(storage.metadataPool).runExclusive(async () => operation()),
  );
}

/**
 * Runs the short `operation` under the branch lock and the repository lock, so it cannot move a
 * remote-tracking ref in the middle of a writer's fetch or pull. Returns false without running it
 * when the locks stay busy for `timeoutMs` or `cancelled` becomes true. Never prints (the caller
 * may share the terminal with a TUI), and never holds one lock while waiting for the other, so it
 * does not block the writers.
 */
export async function tryInRegisterBranchLocks(
  target: RegisterBranchTarget,
  timeoutMs: number,
  operation: () => Promise<void>,
  cancelled: () => boolean = () => false,
): Promise<boolean> {
  const storage = branchStorage(target);
  const owner = { actor: "SpecDojo", label: "register fetch" };
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (cancelled()) return false;
    const branch = tryAcquirePoolSlot(storage.pool, 1, owner);
    if (branch) {
      try {
        const metadata = tryAcquirePoolSlot(storage.metadataPool, 1, owner);
        if (metadata) {
          try {
            await operation();
            return true;
          } finally {
            releaseLock(metadata);
          }
        }
      } finally {
        releaseLock(branch);
      }
    }
    if (Date.now() >= deadline) return false;
    await delay(LOCK_POLL_MS);
  }
}

function worktreeForBranch(target: RegisterBranchTarget): string | undefined {
  let path: string | undefined;
  for (const line of gitOutput(target.repoRoot, ["worktree", "list", "--porcelain", "-z"]).split(
    "\0",
  )) {
    if (line.startsWith("worktree ")) path = line.slice(9);
    if (line === `branch refs/heads/${target.branch}`) return path;
  }
  return undefined;
}

function assertClean(worktree: string): void {
  const dirty = worktreeStatusPaths(worktree);
  if (dirty.length) {
    throw new Error(`Register worktree has uncommitted changes: ${dirty.join(", ")}`);
  }
  if (isRegisterRebaseInProgress(worktree))
    throw new Error("Register worktree has an unfinished rebase");
}

function recoveryMarker(worktree: string): string {
  return resolve(
    worktree,
    gitOutput(worktree, ["rev-parse", "--git-path", "specdojo-register-recovery"]).trim(),
  );
}

function assertRecovered(worktree: string, remoteHead: string): void {
  const marker = recoveryMarker(worktree);
  if (!existsSync(marker)) return;
  if (gitResult(worktree, ["merge-base", "--is-ancestor", "HEAD", remoteHead]).status !== 0) {
    throw new Error(
      "A previous register sync failed with unpublished bookkeeping. Recover and push it before another operation.",
    );
  }
  unlinkSync(marker);
}

function assertOutgoingCommits(
  target: RegisterBranchTarget,
  worktree: string,
  remoteHead: string,
): void {
  const commits = gitOutput(worktree, ["rev-list", "--parents", `${remoteHead}..HEAD`]).trim();
  for (const line of commits ? commits.split("\n") : []) {
    const [commit, parent] = line.split(" ");
    // Inspect each commit, rather than a net diff that could hide an unrelated edit and revert.
    const paths = gitOutput(
      worktree,
      parent
        ? ["diff", "--name-only", "-z", parent, commit!]
        : ["diff-tree", "--root", "--no-commit-id", "--name-only", "-r", "-z", commit!],
    );
    assertRegisterBranchPaths(target, paths.split("\0").filter(Boolean));
  }
}

/**
 * Runs `operation` under the repository-wide lock without taking any branch lock. Develop's intake
 * fetches each sync branch into the same ref as the branch writers, so it holds this lock only for
 * that fetch.
 */
export function withSyncRepositoryLockSync<T>(target: RegisterBranchTarget, operation: () => T): T {
  const acquired = acquirePoolSlotSync(
    branchStorage(target).metadataPool,
    1,
    { actor: "SpecDojo", label: "register intake" },
    { timeoutMs: REGISTER_BRANCH_SYNC_WAIT_MS },
  );
  if (acquired.kind !== "acquired") {
    const seconds = (acquired.waitedMs / 1000).toFixed(1);
    throw new Error(
      `The repository lock of the sync branches is still busy after waiting ${seconds}s; retry the intake of ${target.branch}.`,
    );
  }
  try {
    return operation();
  } finally {
    releaseLock(acquired.handle);
  }
}

// Read instead of FETCH_HEAD, which a fetch outside the lock (an editor's auto fetch) overwrites.
const FETCH_REF = "refs/specdojo/register-intake";

/**
 * Fetches `branch` of the sync remote and returns its head; no branch or file changes. The caller
 * holds the repository-wide lock, because every such fetch goes through the same ref.
 */
export function fetchRemoteBranch(target: RegisterBranchTarget, branch: string): string {
  // Fetch the exact ref even if a single-branch clone has a narrower fetch refspec.
  const refspec = `+refs/heads/${branch}:${FETCH_REF}`;
  syncRemoteGitOutput(target, ["fetch", "--", target.remote, refspec]);
  const head = gitOutput(target.repoRoot, ["rev-parse", "--verify", FETCH_REF]).trim();
  gitResult(target.repoRoot, ["update-ref", "-d", FETCH_REF]);
  return head;
}

/**
 * The remote head the branch's worktree last saw, private to that worktree. Unlike FETCH_HEAD, a
 * fetch that is stopped or fails halfway leaves it as it was, so unpublished commits are still
 * told apart from published ones.
 */
export const SYNC_REMOTE_HEAD_REF = "refs/worktree/specdojo-remote-head";

/** Fetches the sync branch in its own worktree, under the branch lock only. */
export function fetchSyncWorktree(target: RegisterBranchTarget, worktree: string): string {
  const refspec = `+refs/heads/${target.branch}:${SYNC_REMOTE_HEAD_REF}`;
  syncRemoteGitOutput({ ...target, repoRoot: worktree }, ["fetch", "--", target.remote, refspec]);
  return gitOutput(worktree, ["rev-parse", "--verify", SYNC_REMOTE_HEAD_REF]).trim();
}

/** Pushes HEAD of `worktree` to the sync branch, without force. */
export function pushSyncWorktree(
  target: RegisterBranchTarget,
  worktree: string,
): SyncRemoteGitResult {
  return syncRemoteGitResult({ ...target, repoRoot: worktree }, [
    "push",
    "--porcelain",
    "--",
    target.remote,
    `HEAD:refs/heads/${target.branch}`,
  ]);
}

/**
 * The local half of `git pull --rebase`, for a head that is already fetched. It is kept apart from
 * the fetch so that the time limit never stops a rebase halfway.
 */
export function rebaseOntoRemoteHead(
  target: RegisterBranchTarget,
  worktree: string,
  remoteHead: string,
): ReturnType<typeof gitResult> {
  if (gitResult(worktree, ["merge-base", "--is-ancestor", "HEAD", remoteHead]).status === 0) {
    return gitResult(worktree, ["merge", "--ff-only", "--quiet", remoteHead]);
  }
  // Like pull, leave out commits that the remote-tracking ref had before and no longer has.
  const tracking = `refs/remotes/${target.remote}/${target.branch}`;
  const tracked = gitResult(worktree, ["rev-parse", "--verify", "--quiet", tracking]);
  const upstream =
    String(tracked.stdout ?? "").trim() === remoteHead ? ["--fork-point", tracking] : [remoteHead];
  return gitResult(worktree, ["rebase", "--no-autostash", ...upstream]);
}

function assertRebased(result: ReturnType<typeof gitResult>): void {
  if (result.status !== 0) throw new Error(formatGitResultFailure(["rebase"], result));
}

/** Fetches the sync branch in its worktree and rebases the local commits onto it. */
export function pullSyncWorktree(target: RegisterBranchTarget, worktree: string): void {
  assertRebased(rebaseOntoRemoteHead(target, worktree, fetchSyncWorktree(target, worktree)));
}

/**
 * The steps that touch the main worktree's metadata, run under the repository-wide lock. Two
 * branches fetched from the same main worktree at once would overwrite each other's FETCH_REF.
 */
function prepareRepositoryMetadata(
  target: RegisterBranchTarget,
  storage: BranchStorage,
): { worktree: string; remoteHead: string } {
  const remoteHead = fetchRemoteBranch(target, target.branch);
  if (
    gitResult(target.repoRoot, ["show-ref", "--verify", "--quiet", `refs/heads/${target.branch}`])
      .status !== 0
  ) {
    gitOutput(target.repoRoot, ["branch", "--", target.branch, remoteHead]);
  }
  let worktree = worktreeForBranch(target);
  if (!worktree) {
    worktree = storage.worktree;
    assertWorktreeBaseWritable(storage.worktreeRoot, {
      target: dirname(worktree),
      locale: target.locale,
    });
    gitOutput(target.repoRoot, ["worktree", "add", "--", worktree, target.branch]);
  }
  return { worktree, remoteHead };
}

/** The steps inside the branch's own worktree, run under the branch lock only. */
function prepareWorktree(
  target: RegisterBranchTarget,
  worktree: string,
  remoteHead: string,
): string {
  gitOutput(worktree, ["update-ref", SYNC_REMOTE_HEAD_REF, remoteHead]);
  assertClean(worktree);
  assertRecovered(worktree, remoteHead);
  // Never rebase unrelated, locally accumulated product commits onto the register branch.
  assertOutgoingCommits(target, worktree, remoteHead);
  assertRebased(rebaseOntoRemoteHead(target, worktree, remoteHead));
  return worktree;
}

/**
 * True when a push lost to another writer of the same branch: the remote moved on (`fetch first`,
 * `non-fast-forward`), or two pushes raced on the remote's ref update (`incorrect old value
 * provided`, `cannot lock ref`, as a local bare remote or a hosting service reports it).
 */
export function isPushRaceRejection(output: string): boolean {
  return (
    /\[rejected\].*\((?:fetch first|non-fast-forward)\)/iu.test(output) ||
    /\[remote rejected\].*\((?:incorrect old value provided|cannot lock ref[^)]*)\)/iu.test(output)
  );
}

export function pushRegisterBranch(
  target: RegisterBranchTarget,
  worktree: string,
  afterRebase?: () => void,
): void {
  for (let attempt = 0; attempt < 3; attempt++) {
    assertClean(worktree);
    assertOutgoingCommits(target, worktree, SYNC_REMOTE_HEAD_REF);
    const result = pushSyncWorktree(target, worktree);
    if (result.status === 0) return;
    const output = `${result.stdout}\n${result.stderr}`;
    if (!isPushRaceRejection(output)) {
      throw new Error(`Register push failed: ${output.trim()}`);
    }
    if (attempt === 2)
      throw new Error(`Register push still rejected after retries: ${output.trim()}`);
    assertClean(worktree);
    pullSyncWorktree(target, worktree);
    afterRebase?.();
  }
}

/** The `register branch-push` command that publishes or recovers exactly this sync branch. */
export function branchPushCommand(target: RegisterBranchTarget): string {
  return `specdojo register branch-push --project ${target.projectId} --sync ${target.kind}`;
}

function recoveryError(target: RegisterBranchTarget, worktree: string, error: unknown): Error {
  const cause = error instanceof Error ? error.message : String(error);
  // Prevent a later unrelated command from accidentally publishing an unresolved claim or
  // a partial mutation. The marker clears once manual recovery is clean and present remotely.
  let hasLocalBookkeeping = false;
  let dirty: string[] = [];
  if (existsSync(join(worktree, ".git"))) {
    dirty = worktreeStatusPaths(worktree);
    // A rolled back write left nothing to recover, so the next writer must not be stopped
    // (PJR-HPF7). Commits that were already waiting for a push are not this write's either.
    if (error instanceof CommitRolledBackError && dirty.length === 0) return error;
    if (
      dirty.length ||
      gitResult(worktree, ["merge-base", "--is-ancestor", "HEAD", SYNC_REMOTE_HEAD_REF]).status ===
        1
    ) {
      hasLocalBookkeeping = true;
      writeFileSync(
        recoveryMarker(worktree),
        "Recover unpublished register bookkeeping before continuing.\n",
      );
    }
  }
  const t = sharedTranslator(target.locale);
  const { branch, remote } = target;
  const command = branchPushCommand(target);
  if (!hasLocalBookkeeping) {
    return new Error(`${cause}\n${t("sync.nothingLeft", { worktree, branch, command })}`, {
      cause: error,
    });
  }
  const unlisted = dirty.filter((path) => !cause.includes(path));
  const uncommitted = unlisted.length
    ? `${t("sync.uncommitted", { paths: unlisted.join(", ") })}\n`
    : "";
  return new Error(
    `${cause}\n${uncommitted}${t("sync.preserved", { worktree, branch, remote, command })}`,
    { cause: error },
  );
}

/**
 * Serializes all writers sharing this branch across linked worktrees. Keeps the worktree on failure.
 * `operation` receives a worktree whose whole status was verified clean after the lock was taken,
 * so it may rely on that instead of scanning the worktree again.
 */
export async function inRegisterBranch<T>(
  target: RegisterBranchTarget,
  operation: (worktree: string) => Promise<T>,
): Promise<T> {
  const storage = branchStorage(target);
  return branchMutex(target, storage.pool).runExclusive(async () => {
    let worktree = worktreeForBranch(target) ?? storage.worktree;
    try {
      const prepared = await metadataMutex(storage.metadataPool).runExclusive(() =>
        prepareRepositoryMetadata(target, storage),
      );
      worktree = prepareWorktree(target, prepared.worktree, prepared.remoteHead);
      return await operation(worktree);
    } catch (error) {
      throw recoveryError(target, worktree, error);
    }
  });
}

/**
 * How long a synchronous writer waits for the branch lock. One `register ... --commit` holds it
 * for a fetch, a rebase and a push, which normally takes seconds and rarely more than a minute.
 */
export const REGISTER_BRANCH_SYNC_WAIT_MS = 120_000;

/**
 * Event APIs are synchronous, so they block the thread while another process holds the branch
 * lock, up to `waitMs`. A lock held by an async writer in this process cannot be released while
 * the thread is blocked; that case fails at once.
 */
export function inRegisterBranchSync<T>(
  target: RegisterBranchTarget,
  operation: (worktree: string) => T,
  wait: Partial<Pick<SyncWaitOptions, "timeoutMs" | "pollMs" | "sleep" | "now">> = {},
): T {
  const storage = branchStorage(target);
  const timeoutMs = wait.timeoutMs ?? REGISTER_BRANCH_SYNC_WAIT_MS;
  const now = wait.now ?? Date.now;
  const startedAt = now();
  // The branch lock and the repository lock share one wait limit.
  const acquire = (pool: string): LockHandle => {
    const remaining = Math.max(0, timeoutMs - (now() - startedAt));
    const acquired = acquirePoolSlotSync(
      pool,
      1,
      { actor: "SpecDojo", label: "schedule sync" },
      { ...wait, timeoutMs: remaining },
    );
    if (acquired.kind === "acquired") return acquired.handle;
    const seconds = ((now() - startedAt) / 1000).toFixed(1);
    const reason =
      acquired.kind === "timeout"
        ? `is still busy after waiting ${seconds}s (limit ${timeoutMs / 1000}s)`
        : `is busy in this process (waited ${seconds}s)`;
    throw new Error(`Register branch ${target.branch} ${reason}; retry the schedule operation.`);
  };
  const handle = acquire(storage.pool);
  let worktree = worktreeForBranch(target) ?? storage.worktree;
  try {
    const metadata = acquire(storage.metadataPool);
    let prepared: { worktree: string; remoteHead: string };
    try {
      prepared = prepareRepositoryMetadata(target, storage);
    } finally {
      releaseLock(metadata);
    }
    worktree = prepareWorktree(target, prepared.worktree, prepared.remoteHead);
    return operation(worktree);
  } catch (error) {
    throw recoveryError(target, worktree, error);
  } finally {
    releaseLock(handle);
  }
}
