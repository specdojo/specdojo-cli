import { createHash } from "node:crypto";
import { existsSync, lstatSync, readFileSync, readlinkSync, realpathSync, statSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { expandShortPathNames } from "./comparable-path.js";

// A working tree's `.git` names the Git directory that every Git command run there reads. An agent
// that rewrites it (or the `commondir` inside the directory it names) makes the runner's next Git
// command read a config the agent wrote, and `core.fsmonitor`, `diff.external` and the like run a
// command of the agent's choice. Everything here reads files only and never starts Git, so it can
// be checked before the first Git command after an agent exits.

export type GitPointerSnapshot = Readonly<{
  /** Nearest `.git` at or above the root, which is the one Git would use; "" when there is none. */
  entry: string;
  /** `dir`, `file:<content>`, `link:<target>`, `other` or `missing`. */
  dotGit: string;
  /** Real path of the Git directory; "" when it cannot be resolved. */
  gitDir: string;
  /** Real path of the common directory (config, hooks, refs); "" when it cannot be resolved. */
  commonDir: string;
  /** `commondir` and `gitdir` inside the Git directory as written; null when the file is absent. */
  commondirFile: string | null;
  gitdirFile: string | null;
  /** Digest of `config.worktree`, which `git config --local` does not list; null when absent. */
  worktreeConfig: string | null;
}>;

function nearestDotGit(root: string): string {
  let current = resolve(root);
  for (;;) {
    const candidate = join(current, ".git");
    try {
      lstatSync(candidate);
      return candidate;
    } catch {
      // No entry here; Git looks in the parent next.
    }
    const parent = dirname(current);
    if (parent === current) return "";
    current = parent;
  }
}

function realPath(path: string): string {
  try {
    return expandShortPathNames(realpathSync.native(path));
  } catch {
    return "";
  }
}

function fileText(path: string): string | null {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
}

/** The directory a `.git` file names (`gitdir: <path>`, relative to the file's directory). */
function gitDirOfFile(entry: string, content: string): string {
  const match = /^gitdir: (.+?)\r?\n*$/su.exec(content);
  return match?.[1] ? resolve(dirname(entry), match[1]) : "";
}

export function readGitPointer(root: string): GitPointerSnapshot {
  const entry = nearestDotGit(root);
  const empty = { gitDir: "", commonDir: "", commondirFile: null, gitdirFile: null };
  if (entry === "") return { entry, dotGit: "missing", ...empty, worktreeConfig: null };

  let dotGit = "other";
  let gitDir = "";
  try {
    const stats = lstatSync(entry);
    if (stats.isSymbolicLink()) dotGit = `link:${readlinkSync(entry)}`;
    const target = stats.isSymbolicLink() ? statSync(entry) : stats;
    if (target.isDirectory()) {
      if (!stats.isSymbolicLink()) dotGit = "dir";
      gitDir = entry;
    } else if (target.isFile()) {
      const content = readFileSync(entry, "utf8");
      if (!stats.isSymbolicLink()) dotGit = `file:${content}`;
      gitDir = gitDirOfFile(entry, content);
    }
  } catch {
    // Unreadable: the snapshot keeps `other` and no Git directory, which never equals a good one.
  }
  if (gitDir === "") return { entry, dotGit, ...empty, worktreeConfig: null };

  const commondirFile = fileText(join(gitDir, "commondir"));
  const worktreeConfig = fileText(join(gitDir, "config.worktree"));
  return {
    entry,
    dotGit,
    gitDir: realPath(gitDir),
    commonDir: realPath(commondirFile === null ? gitDir : resolve(gitDir, commondirFile.trim())),
    commondirFile,
    gitdirFile: fileText(join(gitDir, "gitdir")),
    worktreeConfig:
      worktreeConfig === null ? null : createHash("sha256").update(worktreeConfig).digest("hex"),
  };
}

export function gitPointerChanged(before: GitPointerSnapshot, after: GitPointerSnapshot): boolean {
  return JSON.stringify(before) !== JSON.stringify(after);
}

function oneLine(value: string | null): string {
  return value === null ? "(absent)" : JSON.stringify(value.trim());
}

/** Lines for a block record. The content of `config.worktree` is not printed, only that it differs. */
export function describeGitPointerChange(
  before: GitPointerSnapshot,
  after: GitPointerSnapshot,
): string {
  const rows: Array<[label: string, was: string, is: string]> = [
    [".git entry", before.entry || "(none)", after.entry || "(none)"],
    [".git", oneLine(before.dotGit), oneLine(after.dotGit)],
    ["git dir", before.gitDir || "(unresolved)", after.gitDir || "(unresolved)"],
    ["common dir", before.commonDir || "(unresolved)", after.commonDir || "(unresolved)"],
    ["commondir file", oneLine(before.commondirFile), oneLine(after.commondirFile)],
    ["gitdir file", oneLine(before.gitdirFile), oneLine(after.gitdirFile)],
    [
      "config.worktree",
      before.worktreeConfig === null ? "(absent)" : "(present)",
      after.worktreeConfig === null
        ? "(absent)"
        : after.worktreeConfig === before.worktreeConfig
          ? "(present)"
          : "(present, content differs)",
    ],
  ];
  return rows
    .filter(([, was, is]) => was !== is)
    .map(([label, was, is]) => `${label}:\n  before: ${was}\n  after:  ${is}`)
    .join("\n");
}

/**
 * Why Git must not be run in a linked worktree of `repoRoot`, judged without a snapshot (a resumed
 * run has none): its `.git` must name a directory directly under `<common dir>/worktrees/` of
 * `repoRoot`, and that directory must use the same common directory. Undefined when the worktree
 * is in order, does not exist, or the layout of `repoRoot` itself cannot be read from files.
 */
export function linkedWorktreeGitPointerProblem(
  repoRoot: string,
  worktreePath: string,
): string | undefined {
  if (!existsSync(worktreePath)) return undefined;
  const trusted = readGitPointer(repoRoot);
  if (trusted.commonDir === "") return undefined;
  const pointer = readGitPointer(worktreePath);
  const expectedEntry = join(resolve(worktreePath), ".git");
  // The main working tree itself: its own `.git` is the repository. A worktree placed inside the
  // main working tree whose `.git` was removed resolves to the same Git directory through the
  // parent, and Git run there would act on the main repository, so its own entry is required.
  if (
    pointer.gitDir !== "" &&
    pointer.gitDir === trusted.gitDir &&
    pointer.entry === expectedEntry
  ) {
    return undefined;
  }
  if (pointer.entry !== expectedEntry) {
    return `${expectedEntry} is missing, so Git would use ${pointer.entry || "no repository"}`;
  }
  if (!pointer.dotGit.startsWith("file:")) {
    return `${expectedEntry} is not the pointer file that git worktree add writes`;
  }
  const worktreesDir = join(trusted.commonDir, "worktrees");
  if (pointer.gitDir === "" || dirname(pointer.gitDir) !== worktreesDir) {
    return `${expectedEntry} names ${pointer.gitDir || "an unreadable directory"}, which is not under ${worktreesDir}${sep}`;
  }
  if (pointer.commonDir !== trusted.commonDir) {
    return `${join(pointer.gitDir, "commondir")} names ${pointer.commonDir || "an unreadable directory"} instead of ${trusted.commonDir}`;
  }
  return undefined;
}

export function gitPointerRepairHint(worktreePath: string): string {
  return (
    `Do not run git in ${worktreePath}. Inspect the files there, then delete the directory ` +
    "and run `git worktree prune` in the main working tree, or restore `.git` by hand."
  );
}

// Roots where a changed pointer was found in this process. The runner keeps recording after a
// block (evidence, result, state), and those steps must not reach Git in such a root.
const refusedRoots = new Map<string, string>();
// Common directories (real paths) whose config changed. The config, the attributes and the hooks in
// one are read by Git in every working tree of the repository, so all of them are refused.
const refusedCommonDirs = new Map<string, string>();
// Set when the global config changed: it applies to Git in every repository.
let refusedEverywhere: string | undefined;

export function refuseGitIn(root: string, reason: string): void {
  refusedRoots.set(resolve(root), reason);
}

/**
 * Refuse Git in `root` and in every other working tree of its repository (the main one and the
 * linked ones). Call it while `.git` of `root` is known to be unchanged: the repository is the
 * common directory that `.git` names. When that cannot be read, only `root` is refused.
 */
export function refuseGitInRepository(root: string, reason: string): void {
  refuseGitIn(root, reason);
  const { commonDir } = readGitPointer(root);
  if (commonDir !== "") refusedCommonDirs.set(commonDir, reason);
}

/** Refuse Git in every directory for the rest of this process. */
export function refuseGitEverywhere(reason: string): void {
  refusedEverywhere = reason;
}

/**
 * The reason Git is refused in `cwd`, else undefined: Git is refused everywhere, `cwd` is a refused
 * root or a path below one, or `cwd` belongs to a refused repository. Reads files only.
 */
export function refusedGitReason(cwd: string): string | undefined {
  if (refusedEverywhere === undefined && refusedRoots.size === 0 && refusedCommonDirs.size === 0) {
    return undefined;
  }
  const target = resolve(cwd);
  const refused = (reason: string): string => `git was not run in ${target}: ${reason}`;
  if (refusedEverywhere !== undefined) return refused(refusedEverywhere);
  for (const [root, reason] of refusedRoots) {
    if (target === root || target.startsWith(root + sep)) return refused(reason);
  }
  if (refusedCommonDirs.size === 0) return undefined;
  const reason = refusedCommonDirs.get(readGitPointer(target).commonDir);
  return reason === undefined ? undefined : refused(reason);
}

/** For tests: forget what earlier cases refused. */
export function clearRefusedGitRoots(): void {
  refusedRoots.clear();
  refusedCommonDirs.clear();
  refusedEverywhere = undefined;
}
