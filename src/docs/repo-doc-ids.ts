// Doc ids of the repositories a project declares in `repos`, resolved with the same rule as the
// docs site (packages/docs-site/.vitepress/product-repos.ts): the project index wins, `<repo>:<id>`
// names one repository, and an unqualified id found in two or more repositories is ambiguous.

import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { resolveDocIdAcrossRepos } from "../shared/repo-ref.js";
import {
  requireAvailable,
  resolveRepoCheckout,
  resolveRepoLocation,
  type RepoResolverContext,
} from "../shared/repo-resolver.js";
import { collectDocIndexEntries } from "./doc-index.js";

/** Doc id → repository-relative path, per declared repository name. */
export type RepoDocIndexes = ReadonlyMap<string, Readonly<Record<string, string>>>;

function isDirectory(path: string): boolean {
  return existsSync(path) && statSync(path).isDirectory();
}

/**
 * Collect the doc ids under `docs/` of every declared repository that is available locally.
 * A repository that is not cloned contributes no ids here; an explicit `<repo>:<id>` reference to
 * it fails in resolveDocIdPath instead, so an unverifiable reference is never silently accepted.
 */
export function collectRepoDocIndexes(context: RepoResolverContext): RepoDocIndexes {
  const indexes = new Map<string, Record<string, string>>();
  for (const repo of [...context.repos].sort((a, b) => a.name.localeCompare(b.name))) {
    const { root } = resolveRepoCheckout(context, { kind: "repo", name: repo.name });
    const docsDir = resolve(root, "docs");
    if (!isDirectory(docsDir)) continue;
    indexes.set(
      repo.name,
      collectDocIndexEntries(docsDir, root, undefined, { includeBundledKata: false }),
    );
  }
  return indexes;
}

/**
 * Resolve a doc id (wikilink or exec `targets` value) to a path. Returns the project-repository
 * path for project ids and `<repo>:<path>` for ids of a declared repository, or undefined when no
 * repository has the id. Throws for an ambiguous id and for `<repo>:<id>` of a repository that is
 * not available locally.
 */
export function resolveDocIdPath(
  id: string,
  projectEntries: Readonly<Record<string, string>>,
  context: RepoResolverContext,
  repoIndexes: RepoDocIndexes = collectRepoDocIndexes(context),
): string | undefined {
  const separator = id.indexOf(":");
  const prefix = separator > 0 ? id.slice(0, separator) : undefined;
  if (prefix && context.repos.some((repo) => repo.name === prefix) && !repoIndexes.has(prefix)) {
    const location = resolveRepoLocation(context, { kind: "repo", repo: prefix, path: "." });
    requireAvailable(location, id);
  }
  const resolved = resolveDocIdAcrossRepos(id, {
    project: new Set(Object.keys(projectEntries)),
    repos: new Map(
      [...repoIndexes.entries()].map(([name, entries]) => [name, new Set(Object.keys(entries))]),
    ),
  });
  if (!resolved) return undefined;
  if (resolved.owner.kind === "project") return projectEntries[resolved.id];
  const path = repoIndexes.get(resolved.owner.repo)?.[resolved.id];
  return path === undefined ? undefined : `${resolved.owner.repo}:${path.replace(/^\/+/, "")}`;
}
