import { existsSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";
import { gitOutput, gitResult } from "./git.js";
import { syncRemoteGitOutput } from "./git-network.js";
import {
  fetchRemoteBranch,
  isInBranchScope,
  isInSyncScope,
  resolveSyncBranchTargets,
  resolveRoutineLeaseTarget,
  withSyncRepositoryLockSync,
  type RegisterBranchTarget,
} from "./register-branch.js";
import { isRunRecordPath } from "./run-records.js";
import { loadConfig, specdojoRootDir } from "./specdojo-config.js";

/** Outcome per sync branch; `source` is the sync branch, `branch` the current branch. */
export type RegisterBranchMergeOutcome =
  | { status: "on-register-branch"; source: string; branch: string }
  | { status: "up-to-date"; source: string; branch: string }
  // `resolved`: routine records whose conflict was resolved with the routine branch's version.
  | { status: "merged"; source: string; branch: string; commit: string; resolved?: string[] }
  // The routine branch is created by the first routine run or `register branch-push`.
  | { status: "absent"; source: string; branch: string }
  // Routine records in the working tree differ from what the branch would bring in; the intake
  // waits until the next routine run publishes them.
  | { status: "deferred"; source: string; branch: string; paths: string[] }
  // The branch moved on (for example `register branch-refresh` took the integration branch in),
  // but a merge would not change any file here; no merge commit is made (PJR-CRMQ).
  | { status: "unchanged"; source: string; branch: string }
  // The caller does not need the incoming bookkeeping now; a later intake takes it in (PJR-CRMQ).
  | { status: "postponed"; source: string; branch: string; paths: string[] };

export type RegisterMergeOutcome =
  { status: "disabled" } | { status: "checked"; branches: RegisterBranchMergeOutcome[] };

export type RegisterMergeOptions = {
  /**
   * Whether the bookkeeping a sync branch would bring in (`incoming`, repo-relative paths inside
   * its scope) is needed now. When it answers false the branch is left for a later intake
   * (`postponed`). Without it every difference is taken in.
   */
  needs?: (target: RegisterBranchTarget, incoming: readonly string[]) => boolean;
};

const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";

/** Labels named in an intake subject before the rest is counted. */
const INTAKE_SUBJECT_LABELS = 3;

/**
 * What a bookkeeping file belongs to: the register item (`PJR-XXXX`) of a ticket or its event
 * file, otherwise the first path segment below the branch's scope (the task of an exec event, the
 * file of a routine report).
 */
export function intakeLabel(target: RegisterBranchTarget, path: string): string {
  const name = path.slice(path.lastIndexOf("/") + 1);
  if (target.kind === "register") {
    const item = /^pjr-([0-9a-z]{4})[-.]/u.exec(name);
    return item ? `PJR-${item[1]!.toUpperCase()}` : name;
  }
  const prefix = target.scope.find((scope) => path.startsWith(`${scope}/`));
  return prefix ? path.slice(prefix.length + 1).split("/")[0]! : name;
}

/** The distinct labels of `paths`, sorted. */
export function intakeLabels(target: RegisterBranchTarget, paths: readonly string[]): string[] {
  return [...new Set(paths.map((path) => intakeLabel(target, path)))].sort();
}

/** `PJR-AB12, PJR-CD34, PJR-EF56 +2`: the first labels and the number of the others. */
export function summarizeIntake(target: RegisterBranchTarget, paths: readonly string[]): string {
  const labels = intakeLabels(target, paths);
  const shown = labels.slice(0, INTAKE_SUBJECT_LABELS).join(", ");
  const rest = labels.length - INTAKE_SUBJECT_LABELS;
  return rest > 0 ? `${shown} +${rest}` : shown;
}

/** Subject of the intake merge: the branches, then what the bookkeeping is about. */
export function intakeSubject(
  target: RegisterBranchTarget,
  branch: string,
  paths: readonly string[],
): string {
  const summary = summarizeIntake(target, paths);
  return `chore(register): merge ${target.branch} into ${branch}${summary ? ` (${summary})` : ""}`;
}

function splitPaths(output: string): string[] {
  return output.split("\0").filter(Boolean);
}

function currentBranch(worktree: string): string | undefined {
  const result = gitResult(worktree, ["symbolic-ref", "--quiet", "--short", "HEAD"]);
  return result.status === 0 ? String(result.stdout).trim() : undefined;
}

function revision(worktree: string, spec: string): string | undefined {
  const result = gitResult(worktree, ["rev-parse", "--verify", "--quiet", `${spec}^{commit}`]);
  return result.status === 0 ? String(result.stdout).trim() : undefined;
}

function isAncestor(worktree: string, ancestor: string, descendant: string): boolean {
  return gitResult(worktree, ["merge-base", "--is-ancestor", ancestor, descendant]).status === 0;
}

/**
 * Merges every remote sync branch into the current branch, one way and with `--no-ff`, in the
 * order register, exec-events, then routine. A sync branch only adds bookkeeping on top of develop,
 * so a merge never conflicts unless develop edited a synced file directly; that case is aborted
 * and reported, and the later sync branches are not merged. The routine branch is skipped while it
 * does not exist yet or while unpublished routine records would be overwritten. A branch whose
 * merge would change no file is left as it is, and so is one the caller does not need now
 * (`options.needs`).
 */
export function mergeRegisterBranch(
  projectId: string,
  options: RegisterMergeOptions = {},
): RegisterMergeOutcome {
  const targets = resolveSyncBranchTargets(projectId);
  if (!targets.length) return { status: "disabled" };
  const branch = currentBranch(targets[0]!.repoRoot);
  if (!branch) throw new Error("Register merge requires a checked-out branch (HEAD is detached).");
  // A sync branch must never receive another sync branch's bookkeeping.
  if (
    targets.some((target) => target.branch === branch) ||
    resolveRoutineLeaseTarget(projectId)?.branch === branch
  ) {
    return {
      status: "checked",
      branches: targets.map((target) => ({
        status: "on-register-branch",
        source: target.branch,
        branch,
      })),
    };
  }
  return {
    status: "checked",
    branches: targets.map((target) => mergeOneBranch(target, branch, options)),
  };
}

/** Paths the sync branch changed since it last shared history with HEAD. */
function incomingPaths(worktree: string, remoteHead: string): string[] {
  return splitPaths(
    gitOutput(worktree, ["diff", "--name-only", "-z", "--no-renames", `HEAD...${remoteHead}`]),
  );
}

/** True when merging `remoteHead` into HEAD would give HEAD's own tree. */
function mergeChangesNothing(worktree: string, remoteHead: string): boolean {
  const merged = gitResult(worktree, [
    "merge-tree",
    "--write-tree",
    "--no-messages",
    "HEAD",
    remoteHead,
  ]);
  if (merged.status !== 0) return false;
  const tree = String(merged.stdout).split("\n")[0]!.trim();
  return tree !== "" && tree === gitOutput(worktree, ["rev-parse", "HEAD^{tree}"]).trim();
}

/**
 * The outcome when no merge commit is made although the branch is not contained in HEAD, or
 * undefined when the merge goes on. Paths outside the scope are left to the merge, which refuses
 * them.
 */
function intakeWithoutMerge(
  target: RegisterBranchTarget,
  branch: string,
  remoteHead: string,
  options: RegisterMergeOptions,
): RegisterBranchMergeOutcome | undefined {
  const worktree = target.repoRoot;
  if (mergeChangesNothing(worktree, remoteHead)) {
    return { status: "unchanged", source: target.branch, branch };
  }
  if (!options.needs) return undefined;
  const incoming = incomingPaths(worktree, remoteHead);
  if (!incoming.length || incoming.some((path) => !isInBranchScope(target, path))) return undefined;
  if (options.needs(target, incoming)) return undefined;
  return { status: "postponed", source: target.branch, branch, paths: incoming };
}

export type PendingSyncIntake = {
  source: string;
  /** Bookkeeping files of the sync branch that HEAD does not have yet. */
  paths: string[];
  /** What they are about, as in the intake subject. */
  summary: string;
};

/**
 * Bookkeeping the sync branches hold and `commit` (default HEAD) has not taken in, judged from
 * the refs already here (the local sync branch and its remote-tracking ref); nothing is fetched or
 * changed. Used where the integration branch should carry the latest bookkeeping (a push, a
 * rebuild of the register views) to tell a forgotten intake (PJR-CRMQ).
 */
export function pendingSyncIntake(
  projectId: string,
  repoRoot?: string,
  commit = "HEAD",
): PendingSyncIntake[] {
  const targets = resolveSyncBranchTargets(projectId, repoRoot);
  if (!targets.length) return [];
  const worktree = targets[0]!.repoRoot;
  const head = revision(worktree, commit);
  if (!head) return [];
  return targets.flatMap((target) => {
    const paths = new Set<string>();
    for (const ref of [
      `refs/remotes/${target.remote}/${target.branch}`,
      `refs/heads/${target.branch}`,
    ]) {
      const tip = revision(worktree, ref);
      if (!tip || isAncestor(worktree, tip, head)) continue;
      const diff = gitResult(worktree, [
        "diff",
        "--name-only",
        "-z",
        "--no-renames",
        `${head}...${tip}`,
      ]);
      if (diff.status !== 0) continue;
      for (const path of splitPaths(String(diff.stdout))) {
        if (isInBranchScope(target, path)) paths.add(path);
      }
    }
    if (!paths.size) return [];
    const list = [...paths].sort();
    return [{ source: target.branch, paths: list, summary: summarizeIntake(target, list) }];
  });
}

/**
 * One warning line per sync branch with bookkeeping that is not taken in yet. Only the project's
 * integration branch is expected to carry the latest bookkeeping, so any other `branch` (default:
 * the current one), such as an exec or feature branch, gets no warning.
 */
export function pendingSyncIntakeWarnings(
  projectId: string,
  options: { repoRoot?: string; commit?: string; branch?: string } = {},
): string[] {
  const { repoRoot, commit = "HEAD" } = options;
  const root = repoRoot ?? specdojoRootDir();
  const project = loadConfig(root).config?.projects[projectId];
  if (!project?.sync?.enabled) return [];
  const integration = project.integration_branch?.trim() || `project/${projectId}/develop`;
  if ((options.branch ?? currentBranch(root)) !== integration) return [];
  return pendingSyncIntake(projectId, root, commit).map(
    (entry) =>
      `${entry.source} holds bookkeeping that is not taken in yet (${entry.paths.length} file(s): ` +
      `${entry.summary}); take it in with "specdojo register branch-merge --project ${projectId}"`,
  );
}

/**
 * A merge needs a clean index. A runner's pathspec commit (`git commit -- <path>`) runs the
 * pre-commit formatting in a temporary index, so a run record can stay staged with its
 * pre-format content while HEAD and the working tree hold the formatted one (PJR-QKZT). Such a
 * run record is reset to HEAD here; it carries no work, because the working tree equals HEAD.
 * Any other staged change belongs to someone else, so the merge stops and names the paths.
 */
function clearRunRecordIndexDrift(worktree: string): void {
  const staged = splitPaths(
    gitOutput(worktree, ["diff", "--cached", "--name-only", "-z", "--no-renames"]),
  );
  if (!staged.length) return;
  const literal = (path: string): string => `:(top,literal)${path}`;
  const differsFromHead = new Set(
    splitPaths(
      gitOutput(worktree, [
        "diff",
        "--name-only",
        "-z",
        "--no-renames",
        "HEAD",
        "--",
        ...staged.map(literal),
      ]),
    ),
  );
  const drift = staged.filter((path) => isRunRecordPath(path) && !differsFromHead.has(path));
  const others = staged.filter((path) => !drift.includes(path));
  if (others.length) {
    throw new Error(
      `Register merge requires no staged changes; commit or unstage them first: ` +
        `${others.join(", ")}. To unstage without changing the files, run ` +
        `specdojo git -- restore --staged -- <path> for each listed path` +
        (drift.length
          ? `; stale staged run records equal to HEAD can be unstaged the same way: ${drift.join(", ")}`
          : "") +
        ".",
    );
  }
  gitOutput(worktree, ["reset", "--quiet", "--", ...drift.map(literal)]);
  process.stderr.write(
    `warning: unstaged ${drift.length} run record(s) whose staged content differed from HEAD ` +
      `while the working tree matched HEAD: ${drift.join(", ")}\n`,
  );
}

function dirtyScopePaths(target: RegisterBranchTarget): string[] {
  return splitPaths(
    gitOutput(target.repoRoot, [
      "status",
      "--porcelain=v1",
      "-z",
      "--untracked-files=all",
      "--no-renames",
    ]),
  )
    .map((record) => record.slice(3))
    .filter((path) => isInBranchScope(target, path));
}

/** True when the branch exists locally or as a remote-tracking ref; never reaches the remote. */
function isBranchKnown(target: RegisterBranchTarget): boolean {
  return [`refs/heads/${target.branch}`, `refs/remotes/${target.remote}/${target.branch}`].some(
    (ref) => revision(target.repoRoot, ref) !== undefined,
  );
}

function hasRemoteBranch(target: RegisterBranchTarget): boolean {
  const ref = `refs/heads/${target.branch}`;
  // The remote was validated as a named remote, so it cannot be read as an option.
  return syncRemoteGitOutput(target, ["ls-remote", "--heads", target.remote, ref])
    .split(/\r?\n/u)
    .some((line) => line.endsWith(`\t${ref}`));
}

/**
 * A routine run publishes its records to the routine branch and leaves the same files in the
 * working tree so that later runs (for example the watch scan) still read them. Before the
 * intake, a working-tree copy equal to what the branch brings in is removed (untracked) or
 * restored to HEAD (tracked), so the merge can write it. A copy with other content is not
 * published yet; the intake of the routine branch then waits for the next routine run.
 */
function prepareRoutineIntake(
  target: RegisterBranchTarget,
  remoteHead: string,
): { deferred: string[] } {
  const worktree = target.repoRoot;
  const incoming = new Set(
    splitPaths(
      gitOutput(worktree, ["diff", "--name-only", "-z", "--no-renames", `HEAD...${remoteHead}`]),
    ),
  );
  const touched = dirtyScopePaths(target).filter((path) => incoming.has(path));
  const deferred: string[] = [];
  const tracked: string[] = [];
  const untracked: string[] = [];
  for (const path of touched) {
    const absolute = resolve(worktree, path);
    const remoteBlob = blobAt(worktree, remoteHead, path);
    const localBlob = existsSync(absolute)
      ? gitOutput(worktree, ["hash-object", "--", path]).trim()
      : undefined;
    if (!remoteBlob || remoteBlob !== localBlob) {
      deferred.push(path);
      continue;
    }
    (blobAt(worktree, "HEAD", path) ? tracked : untracked).push(path);
  }
  if (deferred.length) return { deferred };
  if (tracked.length) {
    gitOutput(worktree, [
      "restore",
      "--source=HEAD",
      "--staged",
      "--worktree",
      "--",
      ...tracked.map((path) => `:(top,literal)${path}`),
    ]);
  }
  for (const path of untracked) unlinkSync(resolve(worktree, path));
  return { deferred: [] };
}

function mergeOneBranch(
  target: RegisterBranchTarget,
  branch: string,
  options: RegisterMergeOptions,
): RegisterBranchMergeOutcome {
  const worktree = target.repoRoot;
  const isRegisterPath = (path: string): boolean => isInBranchScope(target, path);
  if (revision(worktree, "MERGE_HEAD")) {
    throw new Error("Register merge cannot start while another merge is in progress.");
  }
  clearRunRecordIndexDrift(worktree);
  if (target.kind === "routine") return mergeRoutineBranch(target, branch, options);
  const dirty = splitPaths(
    gitOutput(worktree, [
      "status",
      "--porcelain=v1",
      "-z",
      "--untracked-files=all",
      "--no-renames",
    ]),
  )
    .map((record) => record.slice(3))
    .filter(isRegisterPath);
  if (dirty.length) {
    throw new Error(
      `Register files have uncommitted changes on ${branch}; they belong to ${target.branch}: ` +
        dirty.join(", "),
    );
  }

  const remoteHead = fetchSyncBranch(target);
  if (isAncestor(worktree, remoteHead, "HEAD")) {
    return { status: "up-to-date", source: target.branch, branch };
  }
  return (
    intakeWithoutMerge(target, branch, remoteHead, options) ??
    mergeFetched(target, branch, remoteHead)
  );
}

/** Fetches the published head of a sync branch; no branch or file changes. */
export function fetchSyncBranch(target: RegisterBranchTarget): string {
  // The branch writers fetch under the same repository lock (PJR-8AT2).
  return withSyncRepositoryLockSync(target, () => fetchRemoteBranch(target, target.branch));
}

function mergeRoutineBranch(
  target: RegisterBranchTarget,
  branch: string,
  options: RegisterMergeOptions,
): RegisterBranchMergeOutcome {
  if (!hasRemoteBranch(target)) return { status: "absent", source: target.branch, branch };
  const remoteHead = fetchSyncBranch(target);
  if (isAncestor(target.repoRoot, remoteHead, "HEAD")) {
    return { status: "up-to-date", source: target.branch, branch };
  }
  const skipped = intakeWithoutMerge(target, branch, remoteHead, options);
  if (skipped) return skipped;
  const { deferred } = prepareRoutineIntake(target, remoteHead);
  if (deferred.length)
    return { status: "deferred", source: target.branch, branch, paths: deferred };
  return mergeFetched(target, branch, remoteHead);
}

function mergeFetched(
  target: RegisterBranchTarget,
  branch: string,
  remoteHead: string,
): RegisterBranchMergeOutcome {
  const worktree = target.repoRoot;
  const isRegisterPath = (path: string): boolean => isInBranchScope(target, path);
  const incoming = incomingPaths(worktree, remoteHead);
  const outside = incoming.filter((path) => !isRegisterPath(path));
  if (outside.length) {
    throw new Error(
      `Register branch ${target.branch} changes paths outside bookkeeping; refusing to merge: ` +
        outside.join(", "),
    );
  }

  const message = intakeSubject(target, branch, incoming);
  const merge = gitResult(worktree, ["merge", "--no-ff", "--no-edit", "-m", message, remoteHead]);
  let resolved: string[] = [];
  if (merge.status !== 0) {
    const routineResolution =
      target.kind === "routine" ? resolveRoutineConflicts(target, remoteHead, message) : undefined;
    if (!routineResolution) {
      // The index was clean before the merge, so aborting only discards the merge attempt.
      if (revision(worktree, "MERGE_HEAD")) gitResult(worktree, ["merge", "--abort"]);
      throw new Error(
        `Register merge into ${branch} failed and was aborted. Register files were probably changed ` +
          `directly on ${branch}; restore them from ${target.branch} and retry.\n` +
          `${String(merge.stdout ?? "")}${String(merge.stderr ?? "")}`.trim(),
      );
    }
    resolved = routineResolution;
  }
  return {
    status: "merged",
    source: target.branch,
    branch,
    commit: gitOutput(worktree, ["rev-parse", "HEAD"]).trim(),
    ...(resolved.length ? { resolved } : {}),
  };
}

/**
 * Routine records committed on the integration branch before it took the routine branch in (for
 * example by hand, before an upgrade started publishing them) conflict with the copies the routine
 * branch publishes, add/add included (PJR-6W0G). The routine branch is the source of truth for its
 * scope, so each conflicted routine record takes the routine branch's version (or its deletion)
 * and the merge is concluded. Returns the resolved paths, or undefined when the merge stopped for
 * another reason or a conflicted path lies outside the routine scope; the caller then aborts.
 */
function resolveRoutineConflicts(
  target: RegisterBranchTarget,
  remoteHead: string,
  message: string,
): string[] | undefined {
  const worktree = target.repoRoot;
  if (revision(worktree, "MERGE_HEAD") !== remoteHead) return undefined;
  const conflicted = [
    ...new Set(
      splitPaths(
        gitOutput(worktree, ["diff", "--name-only", "-z", "--no-renames", "--diff-filter=U"]),
      ),
    ),
  ];
  if (!conflicted.length || conflicted.some((path) => !isInBranchScope(target, path))) {
    return undefined;
  }
  const literal = (path: string): string => `:(top,literal)${path}`;
  const kept = conflicted.filter((path) => blobAt(worktree, remoteHead, path) !== undefined);
  const removed = conflicted.filter((path) => !kept.includes(path));
  if (kept.length) gitOutput(worktree, ["checkout", remoteHead, "--", ...kept.map(literal)]);
  if (removed.length) {
    gitOutput(worktree, ["rm", "--quiet", "--force", "--", ...removed.map(literal)]);
  }
  const remaining = gitOutput(worktree, ["diff", "--name-only", "-z", "--diff-filter=U"]);
  if (splitPaths(remaining).length) return undefined;
  // A clean merge commits without the pre-commit hook; formatting hooks must not rewrite the
  // routine branch's version here either, or the guard would see a direct edit.
  const commit = gitResult(worktree, ["commit", "--no-verify", "--no-edit", "-m", message]);
  if (commit.status !== 0) return undefined;
  return conflicted;
}

export type RegisterGuardMode = { kind: "staged" } | { kind: "range"; range: string };

export type RegisterGuardResult =
  { status: "disabled" } | { status: "checked"; violations: string[] };

function blobAt(worktree: string, commit: string, path: string): string | undefined {
  const result = gitResult(worktree, ["rev-parse", "--verify", "--quiet", `${commit}:${path}`]);
  return result.status === 0 ? String(result.stdout).trim() : undefined;
}

function stagedBlob(worktree: string, path: string): string | undefined {
  const line = String(gitOutput(worktree, ["ls-files", "--stage", "-z", "--", path]))
    .split("\0")
    .find(Boolean);
  return line ? line.split(" ")[1] : undefined;
}

function registerRefs(
  targets: readonly RegisterBranchTarget[],
  extra: readonly string[],
): string[] {
  const candidates = [
    ...targets.flatMap((target) => [
      `refs/remotes/${target.remote}/${target.branch}`,
      `refs/heads/${target.branch}`,
    ]),
    ...extra,
  ];
  const repoRoot = targets[0]!.repoRoot;
  return [...new Set(candidates.flatMap((ref) => revision(repoRoot, ref) ?? []))];
}

/**
 * Register content a parent carries: the newest register commit already merged into that parent.
 * A register-branch commit is its own base; develop's base is the last merged register commit.
 */
function registerBases(worktree: string, parent: string, refs: readonly string[]): string[] {
  return refs.flatMap((ref) => {
    const result = gitResult(worktree, ["merge-base", parent, ref]);
    return result.status === 0 ? [String(result.stdout).trim()] : [];
  });
}

function violationsFor(
  targets: readonly RegisterBranchTarget[],
  label: string,
  changed: readonly string[],
  blobOf: (path: string) => string | undefined,
  otherParents: readonly string[],
  refs: readonly string[],
): string[] {
  const worktree = targets[0]!.repoRoot;
  const bases = otherParents.flatMap((parent) => registerBases(worktree, parent, refs));
  return changed
    .filter((path) => isInSyncScope(targets, path))
    .filter((path) => {
      const blob = blobOf(path);
      return !bases.some((base) => blobAt(worktree, base, path) === blob);
    })
    .map((path) => `${label}: ${path}`);
}

/**
 * Detects direct edits of synced files (register and exec events) outside the sync branches.
 * A change is allowed only when its content equals what a merged-in parent received from a
 * sync branch. On a sync branch itself, its scope is enforced by `register branch-check`.
 */
export function checkRegisterGuard(
  projectId: string,
  mode: RegisterGuardMode,
): RegisterGuardResult {
  const all = resolveSyncBranchTargets(projectId);
  if (!all.length) return { status: "disabled" };
  // The routine records belong to the routine branch only once it exists here (created by the
  // first routine run, or fetched). Until then, for example while the records migration of an
  // upgrade moves them, they are changed on the integration branch as before (PJR-XZZM).
  const targets = all.filter((target) => target.kind !== "routine" || isBranchKnown(target));
  const worktree = targets[0]!.repoRoot;

  if (mode.kind === "staged") {
    const branch = currentBranch(worktree);
    if (targets.some((target) => target.branch === branch)) {
      return { status: "checked", violations: [] };
    }
    const head = revision(worktree, "HEAD");
    const changed = splitPaths(
      gitOutput(worktree, [
        "diff",
        "--cached",
        "--name-only",
        "-z",
        "--no-renames",
        head ?? EMPTY_TREE,
      ]),
    );
    const mergeHead = revision(worktree, "MERGE_HEAD");
    const parents = mergeHead ? [mergeHead] : [];
    const refs = registerRefs(targets, parents);
    return {
      status: "checked",
      violations: violationsFor(
        targets,
        "staged",
        changed,
        (path) => stagedBlob(worktree, path),
        parents,
        refs,
      ),
    };
  }

  const refs = registerRefs(targets, []);
  const routine = targets.find((target) => target.kind === "routine");
  const beforeRoutineIntake = routine ? routineIntakeDetector(routine) : undefined;
  const lines = gitOutput(worktree, ["rev-list", "--parents", mode.range, "--"]).trim();
  const violations: string[] = [];
  for (const line of lines ? lines.split("\n") : []) {
    const [commit, firstParent, ...otherParents] = line.split(" ") as [string, ...string[]];
    // Commits made on a sync branch itself are the source of truth.
    if (refs.some((ref) => isAncestor(worktree, commit, ref))) continue;
    const changed = splitPaths(
      gitOutput(worktree, [
        "diff",
        "--name-only",
        "-z",
        "--no-renames",
        firstParent ?? EMPTY_TREE,
        commit,
      ]),
    );
    // Routine records committed before the integration branch first took the routine branch in
    // were the way to keep them until then; only the register and exec-events scopes apply.
    const exempt =
      routine &&
      beforeRoutineIntake &&
      changed.some((path) => isInBranchScope(routine, path)) &&
      beforeRoutineIntake(commit);
    violations.push(
      ...violationsFor(
        targets,
        commit.slice(0, 12),
        exempt ? changed.filter((path) => !isInBranchScope(routine, path)) : changed,
        (path) => blobAt(worktree, commit, path),
        otherParents,
        refs,
      ),
    );
  }
  return { status: "checked", violations };
}

function revisionLines(worktree: string, args: readonly string[]): string[] {
  return gitOutput(worktree, ["rev-list", ...args, "--"])
    .split("\n")
    .filter(Boolean);
}

/**
 * Answers whether a commit's history contains no intake of the routine branch, that is, whether
 * the commit entered the integration branch before the routine branch was first taken in
 * (PJR-6W0G). The boundary is the history, not the commit time: a record may be committed by hand
 * after the routine branch received its first record but before any intake.
 *
 * An intake is a merge whose non-first parent is one of the routine branch's own commits and not
 * already in its first parent. The routine branch's own commits are its first-parent chain down
 * to where it was created from the integration branch; below that point the chain is the checked
 * commit's own first-parent history, which is cut off so that, for example, a feature branch that
 * merged the integration branch in is not taken for an intake.
 */
function routineIntakeDetector(target: RegisterBranchTarget): (commit: string) => boolean {
  const worktree = target.repoRoot;
  const chains = [`refs/remotes/${target.remote}/${target.branch}`, `refs/heads/${target.branch}`]
    .filter((ref) => revision(worktree, ref) !== undefined)
    .map((ref) => revisionLines(worktree, ["--first-parent", ref]));
  const cache = new Map<string, boolean>();
  return (commit) => {
    const known = cache.get(commit);
    if (known !== undefined) return known;
    const own = new Set(revisionLines(worktree, ["--first-parent", commit]));
    const routineCommits = new Set(
      chains.flatMap((chain) => {
        const fork = chain.findIndex((entry) => own.has(entry));
        return fork < 0 ? chain : chain.slice(0, fork);
      }),
    );
    const before = !revisionLines(worktree, ["--merges", "--parents", commit]).some((line) => {
      const [merge, firstParent, ...others] = line.split(" ") as [string, string, ...string[]];
      if (routineCommits.has(merge)) return false;
      return others.some(
        (parent) => routineCommits.has(parent) && !isAncestor(worktree, parent, firstParent),
      );
    });
    cache.set(commit, before);
    return before;
  };
}
