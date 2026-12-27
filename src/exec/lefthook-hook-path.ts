import { createHash } from "node:crypto";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, join, relative, sep } from "node:path";
import { gitResult } from "./worktree.js";

// PJR-V4KJ: lefthook writes the absolute path of the binary that installed a hook into two lines of
// it. All worktrees share the hooks, so an install from another worktree changes only that path.
// The path is run by every commit, so its shape is not enough to ignore a change: the new path must
// also hold the binary the main working tree had before the agent started, outside the agent's
// worktrees. A path lefthook had to quote (spaces and so on) is not matched, and stays a change.
const LEFTHOOK_PATH_LINES =
  /^([ \t]*elif )(\/[\w@%+=:,./-]*\/node_modules\/(lefthook-[a-z0-9]+-[a-z0-9]+)\/bin\/lefthook)( -h >\/dev\/null 2>&1\n[ \t]*then\n[ \t]*)\2( "\$@"\n)/mu;

/** A hook that lefthook wrote with the path of its binary. */
export type LefthookHook = Readonly<{
  binary: string;
  /** Name of the platform package that holds the binary (`lefthook-<os>-<arch>`). */
  packageName: string;
  /** Digest of the content without the path. */
  maskedDigest: string;
}>;

function sha256(value: string | Uint8Array): string {
  return createHash("sha256").update(value).digest("hex");
}

export function parseLefthookHook(content: Uint8Array): LefthookHook | null {
  // latin1 keeps every byte, so contents that differ never share a masked digest.
  const text = Buffer.from(content).toString("latin1");
  const match = LEFTHOOK_PATH_LINES.exec(text);
  if (!match) return null;
  const [, , binary, packageName] = match as unknown as [string, string, string, string];
  const masked = text.replace(LEFTHOOK_PATH_LINES, "$1<lefthook>$4<lefthook>$5");
  return { binary, packageName, maskedDigest: sha256(masked) };
}

function fileDigest(path: string): string | null {
  try {
    return statSync(path).isFile() ? sha256(readFileSync(path)) : null;
  } catch {
    return null;
  }
}

/** Digest per platform package of the lefthook binaries in the main working tree. */
export function mainLefthookDigests(
  repoRoot: string,
  packageNames: readonly string[],
): Record<string, string> {
  const digests: Record<string, string> = {};
  if (packageNames.length === 0) return digests;
  // The first entry is always the main working tree.
  const result = gitResult(repoRoot, ["worktree", "list", "--porcelain"]);
  const stdout = result.status === 0 && typeof result.stdout === "string" ? result.stdout : "";
  const main = /^worktree (.+)$/mu.exec(stdout)?.[1];
  if (!main) return digests;
  for (const name of new Set(packageNames)) {
    const value = fileDigest(join(main, "node_modules", name, "bin", "lefthook"));
    if (value !== null) digests[name] = value;
  }
  return digests;
}

function isInside(root: string, path: string): boolean {
  const rest = relative(root, path);
  return rest !== ".." && !rest.startsWith(`..${sep}`) && !isAbsolute(rest);
}

/**
 * Whether two hooks differ only in the path of the lefthook binary, and the new path is safe to
 * run: outside `agentRoots` (also through symbolic links), with the content in `trusted`.
 */
export function isTrustedLefthookPathChange(
  before: LefthookHook | undefined,
  after: LefthookHook | undefined,
  trusted: Readonly<Record<string, string>>,
  agentRoots: readonly string[],
): boolean {
  if (!before || !after) return false;
  if (before.maskedDigest !== after.maskedDigest) return false;
  if (before.packageName !== after.packageName) return false;
  const expected = trusted[after.packageName];
  if (expected === undefined) return false;
  try {
    const target = realpathSync(after.binary);
    const inAgentRoot = agentRoots.some(
      (root) => isInside(root, after.binary) || isInside(realpathSync(root), target),
    );
    return !inAgentRoot && fileDigest(target) === expected;
  } catch {
    // The binary is gone (its worktree was removed) or cannot be resolved.
    return false;
  }
}
