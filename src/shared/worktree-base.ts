import { isAbsolute, resolve } from "node:path";
import { gitResult } from "./git.js";

/** `run.worktree_base` when the project does not set it, relative to the main checkout. */
export const DEFAULT_WORKTREE_BASE = "../worktrees";

/**
 * Directory under `worktree_base` that holds the dedicated worktrees of the sync branches when
 * `sync_worktree_root` is not set (PJR-37YQ). Exec worktree names never take this name, so
 * removing exec worktrees never reaches it.
 */
export const SYNC_WORKTREE_DIRNAME = ".sync";

/**
 * Resolves the base directory of the exec worktrees. An explicit CLI override stays relative to
 * the invoking checkout; the configured value and the default use the main checkout, also from a
 * linked worktree.
 */
export function resolveWorktreeBase(
  repoRoot: string,
  override: string | undefined,
  configured: string | undefined,
): string {
  const value = override?.trim() || configured?.trim() || DEFAULT_WORKTREE_BASE;
  if (isAbsolute(value)) return resolve(value);
  if (override?.trim()) return resolve(repoRoot, value);
  const listed = gitResult(repoRoot, ["worktree", "list", "--porcelain"]);
  const mainPath =
    listed.status === 0 ? String(listed.stdout ?? "").match(/^worktree (.+)$/m)?.[1] : undefined;
  return resolve(mainPath ?? repoRoot, value);
}
