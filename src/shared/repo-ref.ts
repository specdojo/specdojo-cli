// Pure parsing for repository-qualified references (`<repo>:<path>`) and repository-qualified
// doc ids. Filesystem placement, revision and access are resolved in repo-resolver.ts; this
// module stays free of config and filesystem imports so specdojo-config.ts can depend on it.

import { posix } from "node:path";

/** Repository names, external-project aliases and the prefix of a `<repo>:<path>` value. */
export const REPO_NAME_PATTERN = /^[a-z0-9-]+$/;

/**
 * A `targets` / `paths` / catalog path value split by repository. `repo` means the value had the
 * `<repo>:<path>` form with a declared repository name; `project` means the value is unchanged
 * (a doc id for targets, a project-repository path for paths).
 */
export type RepoQualifiedRef =
  { kind: "repo"; repo: string; path: string } | { kind: "project"; value: string };

export type ParseRepoRefOptions = {
  /**
   * Path-only contexts (catalog `base_path` / `path`, `evidence_refs[].path`, job `paths`) set
   * this. A `<prefix>:` that looks like a repository name but is not declared is then an error
   * instead of being passed through, because a doc id can never appear there.
   */
  pathOnly?: boolean;
};

/**
 * Normalize the path part of a `<repo>:<path>` value. Rejects empty, absolute and escaping paths
 * so a reference can never leave the repository it names.
 */
export function normalizeRepoRelativePath(value: string, rawPath: string, repo: string): string {
  const slashPath = rawPath.replaceAll("\\", "/");
  if (slashPath.trim().length === 0) {
    throw new Error(`Invalid repository path "${value}": the path after "${repo}:" is empty`);
  }
  if (posix.isAbsolute(slashPath) || /^[A-Za-z]:\//.test(slashPath)) {
    throw new Error(
      `Invalid repository path "${value}": the path must be relative to repository "${repo}"`,
    );
  }
  const normalized = posix.normalize(slashPath).replace(/\/+$/, "");
  if (normalized === ".." || normalized.startsWith("../")) {
    throw new Error(`Invalid repository path "${value}": the path escapes repository "${repo}"`);
  }
  return normalized === "" ? "." : normalized;
}

/**
 * Split a value by repository. The value is a repository path only when the prefix before the
 * first `:` is a declared repository name; any other value (including doc ids such as
 * `prj-0001:foo` and un-prefixed values) is returned unchanged as `project` unless `pathOnly`
 * rejects an undeclared repository prefix.
 */
export function parseRepoRef(
  value: string,
  repoNames: readonly string[],
  options: ParseRepoRefOptions = {},
): RepoQualifiedRef {
  const trimmed = value.trim();
  const separator = trimmed.indexOf(":");
  if (separator <= 0) return { kind: "project", value: trimmed };

  const prefix = trimmed.slice(0, separator);
  if (!repoNames.includes(prefix)) {
    if (options.pathOnly && REPO_NAME_PATTERN.test(prefix)) {
      const declared = repoNames.length > 0 ? repoNames.join(", ") : "none";
      throw new Error(
        `Undeclared repository "${prefix}" in "${value}": declare it in projects.<project-id>.repos ` +
          `(declared: ${declared})`,
      );
    }
    return { kind: "project", value: trimmed };
  }
  return {
    kind: "repo",
    repo: prefix,
    path: normalizeRepoRelativePath(value, trimmed.slice(separator + 1), prefix),
  };
}

/** Format a parsed reference back to the canonical `<repo>:<path>` / project-path string. */
export function formatRepoRef(ref: RepoQualifiedRef): string {
  return ref.kind === "repo" ? `${ref.repo}:${ref.path}` : ref.value;
}

/** Where a doc id was found: the project repository or a declared repository. */
export type DocIdOwner = { kind: "project" } | { kind: "repo"; repo: string };

export type DocIdSources = {
  /** Doc ids of the project repository (the `.specdojo/doc-index.json` keys). */
  project: ReadonlySet<string>;
  /** Doc ids found in each declared repository, keyed by repository name. */
  repos: ReadonlyMap<string, ReadonlySet<string>>;
};

export type ResolvedDocId = { owner: DocIdOwner; id: string };

/**
 * Resolve a wikilink / `targets` doc id across the project repository and declared repositories.
 *
 * - `<repo>:<id>` with a declared repository name looks only in that repository.
 * - Any other id looks in the project repository first; the project index is the canonical
 *   namespace, so single-repository projects resolve exactly as before.
 * - An id absent from the project but present in two or more declared repositories is ambiguous
 *   and rejected; the caller must write `<repo>:<id>`.
 *
 * Returns null when no source has the id (an unresolved link, handled by the caller as today).
 */
export function resolveDocIdAcrossRepos(id: string, sources: DocIdSources): ResolvedDocId | null {
  const trimmed = id.trim();
  const separator = trimmed.indexOf(":");
  if (separator > 0) {
    const prefix = trimmed.slice(0, separator);
    const repoIds = sources.repos.get(prefix);
    if (repoIds) {
      const localId = trimmed.slice(separator + 1);
      return repoIds.has(localId) ? { owner: { kind: "repo", repo: prefix }, id: localId } : null;
    }
  }
  if (sources.project.has(trimmed)) return { owner: { kind: "project" }, id: trimmed };

  const owners = [...sources.repos.entries()]
    .filter(([, ids]) => ids.has(trimmed))
    .map(([repo]) => repo)
    .sort();
  if (owners.length > 1) {
    throw new Error(
      `Ambiguous doc id "${trimmed}": found in repositories ${owners.join(", ")}; ` +
        `write "<repo>:${trimmed}" to choose one`,
    );
  }
  return owners.length === 1 ? { owner: { kind: "repo", repo: owners[0] }, id: trimmed } : null;
}
