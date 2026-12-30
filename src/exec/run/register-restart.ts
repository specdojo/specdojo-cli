import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { isSamePlace } from "../../shared/comparable-path.js";
import { gitOutput, gitResultAsync, repoRelative, worktreeStatusPaths } from "../../shared/git.js";
import { isRunLogPath, runItemDirectory } from "../run-records.js";
import { missingRunRecords } from "../validate-records.js";
import { assertHookCommitSucceeded } from "../worktree-ops.js";

// Called under the lifecycle lock, before discarding the old worktree. A wait commit can contain
// only part of a run; dropping its worktree must not leave that incomplete record on the target.
export async function prepareRegisterForceRestart(input: {
  repoRoot: string;
  executionPath: string;
  taskId: string;
  worktreePath?: string;
}): Promise<void> {
  const { repoRoot, executionPath, taskId, worktreePath } = input;
  if (worktreePath && isSamePlace(repoRoot, worktreePath)) {
    throw new Error("Refusing to discard the merge-target worktree as stale residue.");
  }
  const itemDirectory = runItemDirectory(executionPath, "register", taskId);
  const itemRef = repoRelative(repoRoot, itemDirectory);
  const tracked = gitOutput(repoRoot, ["ls-tree", "-r", "--name-only", "-z", "HEAD", "--", itemRef])
    .split("\0")
    .filter(Boolean);
  const trackedSet = new Set(tracked);
  const directories = [...new Set(tracked.map((file) => file.slice(0, file.lastIndexOf("/"))))];
  const incomplete = directories.filter(
    (directory) =>
      missingRunRecords(executionPath, join(repoRoot, directory), {
        isFile: (file) => trackedSet.has(repoRelative(repoRoot, file)),
      }).length > 0,
  );
  const paths = tracked.filter((file) =>
    incomplete.some((directory) => file.startsWith(`${directory}/`)),
  );

  // Never delete a user's edits or staged changes on the integration target.
  const dirty = worktreeStatusPaths(repoRoot, incomplete);
  if (dirty.length > 0) {
    throw new Error(
      `Cannot discard incomplete run records with local changes: ${dirty.join(", ")}`,
    );
  }

  if (worktreePath) {
    const worktreeItem = join(worktreePath, itemRef);
    const lost = new Set(worktreeStatusPaths(worktreePath, [itemRef]));
    if (existsSync(worktreeItem)) {
      for (const entry of readdirSync(worktreeItem, { recursive: true, withFileTypes: true })) {
        if (entry.isDirectory()) continue;
        const ref = relative(worktreePath, join(entry.parentPath, entry.name)).replaceAll(
          "\\",
          "/",
        );
        // Untracked logs are copied to the integration target before the worktree is removed.
        if (!trackedSet.has(ref) && isRunLogPath(ref)) continue;
        if (!trackedSet.has(ref) || paths.includes(ref)) lost.add(ref);
      }
    }
    // A record whose identical copy stays on the integration target is not lost (PJR-1V39).
    for (const ref of [...lost]) {
      const kept = join(repoRoot, ref);
      const discarded = join(worktreePath, ref);
      if (paths.includes(ref) || !existsSync(kept) || !existsSync(discarded)) continue;
      if (readFileSync(kept).equals(readFileSync(discarded))) lost.delete(ref);
    }
    if (lost.size > 0) {
      process.stderr.write(
        `Warning: --force-restart will discard worktree run records (including evidence):\n` +
          [...lost]
            .sort()
            .map((file) => `  ${file}\n`)
            .join(""),
      );
    }
  }
  if (paths.length === 0) return;

  process.stderr.write(
    `Warning: --force-restart removes incomplete run records from the integration target ` +
      `(previous versions remain in Git history):\n${paths.map((file) => `  ${file}\n`).join("")}`,
  );
  const before = gitOutput(repoRoot, ["rev-parse", "HEAD"]).trim();
  try {
    gitOutput(repoRoot, ["rm", "--", ...paths]);
    const commit = await gitResultAsync(repoRoot, [
      "commit",
      "-m",
      `exec(register ${taskId}): discard incomplete run records`,
      "--",
      ...paths,
    ]);
    assertHookCommitSucceeded(
      commit,
      undefined,
      "git commit restart records",
      "restart record cleanup failed",
    );
  } catch (error) {
    // A failed hook must leave the old worktree resumable and the target records intact.
    if (gitOutput(repoRoot, ["rev-parse", "HEAD"]).trim() === before) {
      gitOutput(repoRoot, ["restore", "--source=HEAD", "--staged", "--worktree", "--", ...paths]);
    }
    throw error;
  }
}
