// `projects.<id>.evidence.exclude` (PJR-10A1): generated directories that a directory evidence does
// not read. Nothing is excluded by default, because that would change every recorded baseline.
import { relative, sep } from "node:path";
import { normalizeRepoRelativePath, parseRepoRef, type RepoQualifiedRef } from "./repo-ref.js";
import {
  resolveRepoCheckout,
  type RepoResolverContext,
  type ResolvedRepoLocation,
} from "./repo-resolver.js";

/** `projects.<id>.evidence`. */
export type SpecDojoEvidenceConfig = {
  /**
   * Paths left out of the hash of a directory evidence and of `trace touched`. Written like
   * `evidence_refs[].path`: repository-relative, or `<repo>:<path>` for a declared repository.
   */
  exclude?: string[];
};

const EVIDENCE_KEYS = new Set(["exclude"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Parse one entry to its repository and normalized path. Throws with the reason when invalid. */
function parseExclude(
  value: string,
  repoNames: readonly string[],
): { ref: RepoQualifiedRef; path: string } {
  if (/[*?]/u.test(value)) {
    throw new Error(`"${value}": globs are not supported; write the path of the directory`);
  }
  const ref = parseRepoRef(value, repoNames, { pathOnly: true });
  const path =
    ref.kind === "repo" ? ref.path : normalizeRepoRelativePath(value, ref.value, "project");
  if (path === ".") throw new Error(`"${value}" must not be the repository root`);
  return { ref, path };
}

/** Problems of `projects.<projectId>.evidence`, one message each (empty when valid). */
export function validateEvidenceConfig(
  projectId: string,
  evidence: unknown,
  repoNames: readonly string[],
): string[] {
  if (evidence === undefined) return [];
  const at = `projects.${projectId}.evidence`;
  if (!isRecord(evidence)) return [`${at} must be an object with exclude`];
  const errors = Object.keys(evidence)
    .filter((key) => !EVIDENCE_KEYS.has(key))
    .sort()
    .map((key) => `${at}: unknown key "${key}"`);
  const exclude = evidence.exclude;
  if (exclude === undefined) return errors;
  if (!Array.isArray(exclude)) return [...errors, `${at}.exclude must be an array of paths`];
  const seen = new Set<string>();
  exclude.forEach((value: unknown, index) => {
    if (typeof value !== "string" || !value.trim()) {
      errors.push(`${at}.exclude[${index}] must be a non-empty path`);
      return;
    }
    try {
      const { ref, path } = parseExclude(value, repoNames);
      const key = ref.kind === "repo" ? `${ref.repo}:${path}` : path;
      if (seen.has(key)) errors.push(`${at}.exclude lists "${key}" more than once`);
      seen.add(key);
    } catch (error) {
      errors.push(
        `${at}.exclude[${index}]: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  });
  return errors;
}

/**
 * Excluded paths strictly below an evidence, relative to it. An evidence that is itself an excluded
 * path, or lies inside one, gets none: the catalog names it on purpose, so it is read.
 */
export function excludedPathsIn(
  context: RepoResolverContext,
  evidence: ResolvedRepoLocation,
): string[] {
  const base = relative(evidence.root, evidence.absolutePath).split(sep).join("/");
  const prefix = base === "" ? "" : `${base}/`;
  const repoNames = context.repos.map((repo) => repo.name);
  return (context.evidenceExclude ?? []).flatMap((value) => {
    const { ref, path } = parseExclude(value, repoNames);
    const { root } = resolveRepoCheckout(
      context,
      ref.kind === "repo" ? { kind: "repo", name: ref.repo } : { kind: "project" },
    );
    return root === evidence.root && path.startsWith(prefix) && path !== base
      ? [path.slice(prefix.length)]
      : [];
  });
}
