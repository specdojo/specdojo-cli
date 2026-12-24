import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  renameSync,
  rmSync,
} from "node:fs";
import { hostname } from "node:os";
import { join, relative, resolve } from "node:path";
import {
  isLiveLock,
  LOCK_HEARTBEAT_MS,
  readLockOwner,
  releaseLock,
  tryCreateLock,
} from "../shared/cross-process-lock.js";
import { gitOutput, gitResult, literalPathspecs } from "../shared/git.js";
import { randomHex } from "../shared/random.js";
import { quoteShellWord } from "../shared/spawn-self.js";
import { execOutputLocale, execTranslator } from "./messages/index.js";

const BACKUP_DIRECTORY = "merge-staged";
const PATCH_NAME = "staged.patch";

// The backups this process is using. An owner with this PID but not in here is an older process.
const activeBackups = new Set<string>();

/**
 * `<git-common-dir>/specdojo/merge-staged/<checkout>/<id>/staged.patch`. The index belongs to one
 * checkout, so the backups of the main and linked worktrees are kept apart. The checkout is named
 * by its Git directory relative to the common one, which stays the same when a container mounts the
 * repository at another path.
 */
function backupRoot(checkout: string): string {
  const directory = (option: string): string =>
    realpathSync(resolve(checkout, gitOutput(checkout, ["rev-parse", option]).trim()));
  const common = directory("--git-common-dir");
  const key = createHash("sha256")
    .update(relative(common, directory("--git-dir")))
    .digest("hex")
    .slice(0, 16);
  return join(common, "specdojo", BACKUP_DIRECTORY, key);
}

/** Identifies the machine and PID namespace in which the owner's PID has a meaning. */
function processHost(): string {
  try {
    return `${hostname()} ${readlinkSync("/proc/self/ns/pid")}`;
  } catch {
    return hostname();
  }
}

function processExists(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

/**
 * Whether the integration that made the backup is still running. A dead PID settles it at once;
 * otherwise the heartbeat does, because the PID may have been reused or belong to another host.
 */
function isInUse(directory: string): boolean {
  if (activeBackups.has(directory)) return true;
  const owner = readLockOwner(directory);
  const sameHost = owner !== null && owner.label === processHost();
  if (sameHost && (owner.pid === process.pid || !processExists(owner.pid))) return false;
  if (isLiveLock(directory)) return true;
  if (!sameHost) return false;
  // After the machine slept, this process can look before the owner's heartbeat runs again.
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2 * LOCK_HEARTBEAT_MS);
  return isLiveLock(directory);
}

function recoveryGuide(checkout: string, patch: string, directory: string): string {
  const translate = execTranslator(execOutputLocale());
  const git = `git -C ${quoteShellWord(checkout)}`;
  const mergeOpen =
    gitResult(checkout, ["rev-parse", "--verify", "--quiet", "MERGE_HEAD"]).status === 0;
  return translate("stagedBackup.steps", {
    git,
    mergeState: mergeOpen
      ? translate("stagedBackup.mergeOpen", { git })
      : translate("stagedBackup.noMerge"),
    patch: quoteShellWord(patch),
    directory,
  });
}

/**
 * The guidance to stop with when an earlier integration of this checkout crashed and left the
 * user's staged work in a backup. It is never restored automatically: the user may have changed the
 * index since, and the two would be mixed. Check this before anything else of the integration, whose
 * own errors (an unfinished merge, overlapping changes) would hide where the staged work is.
 */
export function leftoverStagedChanges(checkout: string): string | undefined {
  const root = backupRoot(checkout);
  if (!existsSync(root)) return undefined;
  for (const name of readdirSync(root).sort()) {
    const directory = join(root, name);
    if (isInUse(directory)) continue;
    const patch = join(directory, PATCH_NAME);
    if (!existsSync(patch)) {
      // It crashed before the patch was complete, which is before the index was touched.
      rmSync(directory, { recursive: true, force: true });
      continue;
    }
    const translate = execTranslator(execOutputLocale());
    return `${translate("stagedBackup.left", { patch })}\n${recoveryGuide(checkout, patch, directory)}`;
  }
  return undefined;
}

export function assertNoLeftoverStagedChanges(checkout: string): void {
  const guidance = leftoverStagedChanges(checkout);
  if (guidance) throw new Error(guidance);
}

/** Whether a failure tells where the staged work is; such a message must not be shortened. */
export function namesStagedBackup(message: string): boolean {
  return message.includes(BACKUP_DIRECTORY) && message.includes(PATCH_NAME);
}

// Call only after rejecting dirty paths that overlap the incoming merge. A merge requires a
// clean index, but unrelated staged work belongs to its original author. Save the index delta
// (including binary data and partial staging), clear only those entries, then put it back without
// touching working files. No stash is used: grade may still be writing unrelated working files.
export function suspendStagedChanges(repoRoot: string): () => void {
  const paths = gitOutput(repoRoot, ["diff", "--cached", "--no-renames", "--name-only", "-z"])
    .split("\0")
    .filter(Boolean);
  if (!paths.length) return () => undefined;
  const root = backupRoot(repoRoot);
  mkdirSync(root, { recursive: true });
  const directory = join(root, `${Date.now()}-${randomHex(4)}`);
  // The backup is a lock directory, so that its heartbeat tells a running integration from a
  // crashed one.
  const lock = tryCreateLock(directory, { actor: "merge-staged", label: processHost() });
  if (!lock) throw new Error(`Staged changes backup already exists: ${directory}`);
  activeBackups.add(directory);
  const patch = join(directory, PATCH_NAME);
  const release = (): void => {
    releaseLock(lock);
    activeBackups.delete(directory);
  };
  try {
    // Git writes the file itself: decoding the patch here would damage text that is not UTF-8.
    const partial = `${patch}.partial`;
    gitOutput(repoRoot, [
      "diff",
      "--cached",
      "--binary",
      "--full-index",
      "--no-renames",
      "--no-color",
      "--src-prefix=a/",
      "--dst-prefix=b/",
      "--no-ext-diff",
      "--no-textconv",
      `--output=${partial}`,
    ]);
    // Only a complete patch gets the final name, and only then is the index cleared.
    renameSync(partial, patch);
    gitOutput(repoRoot, ["reset", "--quiet", "--", ...literalPathspecs(paths)]);
  } catch (error) {
    release();
    throw error;
  }
  return () => {
    try {
      gitOutput(repoRoot, ["apply", "--cached", "--whitespace=nowarn", patch]);
    } catch (error) {
      // Keep the patch as a recovery source if an external Git writer ignored the lifecycle lock.
      lock.heartbeat.kill();
      activeBackups.delete(directory);
      const translate = execTranslator(execOutputLocale());
      throw new Error(
        `${translate("stagedBackup.restoreFailed", { patch })}\n${recoveryGuide(repoRoot, patch, directory)}`,
        { cause: error },
      );
    }
    release();
  };
}
