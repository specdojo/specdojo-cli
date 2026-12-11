import { existsSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";
import { gitOutput, gitResult } from "./git.js";
import {
  isInBranchScope,
  isInSyncScope,
  resolveSyncBranchTargets,
  withSyncRepositoryLockSync,
  type RegisterBranchTarget,
} from "./register-branch.js";
import { isRunRecordPath } from "./run-records.js";

/** Outcome per sync branch; `source` is the sync branch, `branch` the current branch. */
export type RegisterBranchMergeOutcome =
  | { status: "on-register-branch"; source: string; branch: string }
  | { status: "up-to-date"; source: string; branch: string }
  | { status: "merged"; source: string; branch: string; commit: string }
  // The routine branch is created by the first routine run or `register branch-push`.
  | { status: "absent"; source: string; branch: string }
  // Routine records in the working tree differ from what the branch would bring in; the intake
  // waits until the next routine run publishes them.
  | { status: "deferred"; source: string; branch: string; paths: string[] };

export type RegisterMergeOutcome =
  { status: "disabled" } | { status: "checked"; branches: RegisterBranchMergeOutcome[] };

const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";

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
 * does not exist yet or while unpublished routine records would be overwritten.
 */
export function mergeRegisterBranch(projectId: string): RegisterMergeOutcome {
  const targets = resolveSyncBranchTargets(projectId);
  if (!targets.length) return { status: "disabled" };
  const branch = currentBranch(targets[0]!.repoRoot);
  if (!branch) throw new Error("Register merge requires a checked-out branch (HEAD is detached).");
  // A sync branch must never receive another sync branch's bookkeeping.
  if (targets.some((target) => target.branch === branch)) {
    return {
      status: "checked",
      branches: targets.map((target) => ({
        status: "on-register-branch",
        source: target.branch,
        branch,
      })),
    };
  }
  return { status: "checked", branches: targets.map((target) => mergeOneBranch(target, branch)) };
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
  return gitOutput(target.repoRoot, ["ls-remote", "--heads", target.remote, ref])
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

function mergeOneBranch(target: RegisterBranchTarget, branch: string): RegisterBranchMergeOutcome {
  const worktree = target.repoRoot;
  const isRegisterPath = (path: string): boolean => isInBranchScope(target, path);
  if (revision(worktree, "MERGE_HEAD")) {
    throw new Error("Register merge cannot start while another merge is in progress.");
  }
  clearRunRecordIndexDrift(worktree);
  if (target.kind === "routine") return mergeRoutineBranch(target, branch);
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
  return mergeFetched(target, branch, remoteHead);
}

function fetchSyncBranch(target: RegisterBranchTarget): string {
  // The branch writers fetch into the same FETCH_HEAD under the repository lock (PJR-8AT2).
  return withSyncRepositoryLockSync(target, () => {
    gitOutput(target.repoRoot, ["fetch", "--", target.remote, `refs/heads/${target.branch}`]);
    return gitOutput(target.repoRoot, ["rev-parse", "FETCH_HEAD"]).trim();
  });
}

function mergeRoutineBranch(
  target: RegisterBranchTarget,
  branch: string,
): RegisterBranchMergeOutcome {
  if (!hasRemoteBranch(target)) return { status: "absent", source: target.branch, branch };
  const remoteHead = fetchSyncBranch(target);
  if (isAncestor(target.repoRoot, remoteHead, "HEAD")) {
    return { status: "up-to-date", source: target.branch, branch };
  }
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
  const outside = splitPaths(
    gitOutput(worktree, ["diff", "--name-only", "-z", "--no-renames", `HEAD...${remoteHead}`]),
  ).filter((path) => !isRegisterPath(path));
  if (outside.length) {
    throw new Error(
      `Register branch ${target.branch} changes paths outside bookkeeping; refusing to merge: ` +
        outside.join(", "),
    );
  }

  const message = `chore(register): merge ${target.branch} into ${branch}`;
  const merge = gitResult(worktree, ["merge", "--no-ff", "--no-edit", "-m", message, remoteHead]);
  if (merge.status !== 0) {
    // The index was clean before the merge, so aborting only discards the merge attempt.
    if (revision(worktree, "MERGE_HEAD")) gitResult(worktree, ["merge", "--abort"]);
    throw new Error(
      `Register merge into ${branch} failed and was aborted. Register files were probably changed ` +
        `directly on ${branch}; restore them from ${target.branch} and retry.\n` +
        `${String(merge.stdout ?? "")}${String(merge.stderr ?? "")}`.trim(),
    );
  }
  return {
    status: "merged",
    source: target.branch,
    branch,
    commit: gitOutput(worktree, ["rev-parse", "HEAD"]).trim(),
  };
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
    violations.push(
      ...violationsFor(
        targets,
        commit.slice(0, 12),
        changed,
        (path) => blobAt(worktree, commit, path),
        otherParents,
        refs,
      ),
    );
  }
  return { status: "checked", violations };
}
