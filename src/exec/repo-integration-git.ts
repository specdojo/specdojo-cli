import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readlinkSync } from "node:fs";
import { resolve } from "node:path";
import { gitOutput, gitResult } from "./worktree.js";
import { PROJECT_REPO_WORKTREE_DIRNAME } from "../shared/specdojo-config.js";

/** Name under which the project repository is recorded in `stages.integrate.repos`. */
export const PROJECT_REPO_NAME = PROJECT_REPO_WORKTREE_DIRNAME;

export function zeroSeparated(cwd: string, args: string[]): string[] {
  return gitOutput(cwd, args).split("\0").filter(Boolean);
}

export function gitText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function dirtyPaths(cwd: string): Set<string> {
  return new Set([
    ...zeroSeparated(cwd, ["diff", "--no-renames", "--name-only", "-z"]),
    ...zeroSeparated(cwd, ["diff", "--cached", "--no-renames", "--name-only", "-z"]),
    ...zeroSeparated(cwd, ["ls-files", "--others", "--exclude-standard", "-z"]),
  ]);
}

// プロダクト側でも生成物として再生成されるため commit 対象にしないパス。
const PRODUCT_EXCLUDED_PATHS: ReadonlySet<string> = new Set([".specdojo/doc-index.json"]);

export function isProductExcludedPath(path: string): boolean {
  const normalized = path.replaceAll("\\", "/");
  if (PRODUCT_EXCLUDED_PATHS.has(normalized)) return true;
  if (normalized === "tmp" || normalized.startsWith("tmp/")) return true;
  return false;
}

/**
 * PJR-C7XK: fingerprint of what a commit of a product worktree would contain: the tree at HEAD and
 * the mode and content of every uncommitted file. Staging does not change it. Returns undefined
 * when the content cannot be read, which callers must treat as "unknown", not as "unchanged".
 */
export function productContentFingerprint(cwd: string): string | undefined {
  try {
    const hash = createHash("sha256");
    hash.update(gitOutput(cwd, ["rev-parse", "--verify", "HEAD^{tree}"]).trim());
    const paths = [...dirtyPaths(cwd)].filter((path) => !isProductExcludedPath(path)).sort();
    for (const path of paths) {
      const file = resolve(cwd, path);
      const stat = lstatSync(file, { throwIfNoEntry: false });
      if (!stat) {
        hash.update(`\0${path}\0missing`);
        continue;
      }
      const isLink = stat.isSymbolicLink();
      const kind = isLink ? "link" : stat.mode & 0o100 ? "executable" : "file";
      const content = isLink ? readlinkSync(file) : readFileSync(file);
      hash.update(`\0${path}\0${kind}\0`);
      hash.update(createHash("sha256").update(content).digest("hex"));
    }
    return hash.digest("hex");
  } catch {
    return undefined;
  }
}

export function mergeInProgress(cwd: string): boolean {
  return gitResult(cwd, ["rev-parse", "--verify", "--quiet", "MERGE_HEAD"]).status === 0;
}

export function branchExists(repoRoot: string, branch: string): boolean {
  return (
    gitResult(repoRoot, ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`]).status === 0
  );
}
