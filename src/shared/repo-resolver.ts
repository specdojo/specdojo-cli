// Common resolution of repository-qualified references. Every consumer (catalog base_path /
// path, evidence_refs, doc index and wikilinks, exec targets / paths) passes through here so a
// `<repo>:<path>` value names the same repository, the same checkout and the same permission.
//
// The result answers three questions:
// - identity: the project repository, a declared `repos[]` entry, or an `external_projects` alias
// - revision: the exec task worktree of that repository, or the main working tree that is the
//   integration target
// - access: read-only reference, or a location exec may change
//
// Read references never upgrade to write. A write is granted only for the project repository and
// for a declared repository whose task worktree belongs to the current exec task, so a read-only
// reference can never edit another checkout.

import { existsSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { isRepoQualifiedPath } from "./catalog-paths.js";
import { repositoryIdentityRoot } from "./local-config.js";
import { parseRepoRef, type ParseRepoRefOptions, type RepoQualifiedRef } from "./repo-ref.js";
import {
  getProjectRepos,
  isMultiRepoProjectWorktree,
  loadConfig,
  resolveExternalProjectRoot,
  resolveRepoRoot,
  selectConfigProjectId,
  type SpecDojoExternalProjectConfig,
  type SpecDojoRepoConfig,
} from "./specdojo-config.js";

export type RepoIdentity =
  | { kind: "project" }
  | { kind: "repo"; name: string }
  | { kind: "external"; alias: string; projectId: string };

/** `task-worktree`: the checkout of the running exec task. `working-tree`: the main checkout. */
export type RepoRevision = "task-worktree" | "working-tree";

export type RepoAccess = "read" | "write";

export type RepoResolverContext = {
  /** SpecDojo root of the current process (main checkout or exec task worktree). */
  rootDir: string;
  repos: readonly Pick<SpecDojoRepoConfig, "name" | "path">[];
  externalProjects?: Readonly<
    Record<string, Pick<SpecDojoExternalProjectConfig, "path" | "project_id">>
  >;
  /** `evidence.exclude` of the project: paths that a directory evidence does not read. */
  evidenceExclude?: readonly string[];
};

export type ResolvedRepoLocation = {
  identity: RepoIdentity;
  revision: RepoRevision;
  access: RepoAccess;
  /** Absolute root of the repository checkout that the reference resolves to. */
  root: string;
  /** Repository-relative POSIX path (`.` for the root). */
  path: string;
  absolutePath: string;
  /** False when the checkout is missing (not cloned, wrong `path`). */
  available: boolean;
};

/**
 * Build the resolver context of one project from the SpecDojo config under `rootDir`. A missing
 * config or project yields no declared repositories, so single-repository setups resolve every
 * value to the project repository.
 */
export function repoResolverContextForProject(
  rootDir: string,
  projectId: string | undefined,
): RepoResolverContext {
  const { config } = loadConfig(rootDir);
  const id = projectId?.trim() || process.env.SPECDOJO_PROJECT?.trim();
  const projects = id
    ? [config?.projects[id]]
    : Object.keys(config?.projects ?? {})
        .sort()
        .map((key) => config?.projects[key]);
  // Without a project, the repositories of every project are visible; a name declared with two
  // different paths is ambiguous and rejected rather than silently picking one checkout.
  const repos = new Map<string, SpecDojoRepoConfig>();
  for (const project of projects) {
    for (const repo of project ? getProjectRepos(project) : []) {
      const existing = repos.get(repo.name);
      if (existing && existing.path !== repo.path) {
        throw new Error(
          `Repository "${repo.name}" is declared with different paths (${existing.path}, ${repo.path}); ` +
            `select the project with --project or SPECDOJO_PROJECT`,
        );
      }
      repos.set(repo.name, repo);
    }
  }
  // Always the exclusions of one project, chosen like the trace commands choose it: grade without
  // --project must record the same hash that trace stale compares.
  const evidenceExclude =
    config?.projects[selectConfigProjectId(config, projectId, rootDir)]?.evidence?.exclude;
  return {
    rootDir,
    repos: [...repos.values()],
    externalProjects: config?.external_projects,
    ...(evidenceExclude ? { evidenceExclude } : {}),
  };
}

/**
 * Absolute path of a resolved catalog path for reading or checking the file. A `<repo>:<path>`
 * value resolves inside its declared repository (read access) and requires the checkout; any
 * other value is a project-repository path.
 */
export function resolveCatalogFilePath(context: RepoResolverContext, value: string): string {
  if (!isRepoQualifiedPath(value)) return resolve(context.rootDir, value.replace(/^\/+/, ""));
  const location = resolveRepoPathValue(context, value);
  requireAvailable(location, value);
  return location.absolutePath;
}

function identityLabel(identity: RepoIdentity): string {
  if (identity.kind === "project") return "the project repository";
  if (identity.kind === "repo") return `repository "${identity.name}"`;
  return `external project "${identity.alias}"`;
}

function isDirectory(path: string): boolean {
  return existsSync(path) && statSync(path).isDirectory();
}

/**
 * Reject a path that resolves outside the repository root, including through a symlink of an
 * existing ancestor, so a declared repository cannot be used to reach another checkout.
 */
function assertInsideRoot(root: string, absolutePath: string, value: string, label: string): void {
  const outside = (from: string, to: string): boolean => {
    const rel = relative(from, to);
    return rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel);
  };
  if (outside(root, absolutePath)) {
    throw new Error(`Invalid repository path "${value}": the path escapes ${label}`);
  }
  if (!existsSync(absolutePath) || !existsSync(root)) return;
  if (outside(realpathSync(root), realpathSync(absolutePath))) {
    throw new Error(`Invalid repository path "${value}": the path escapes ${label} via a symlink`);
  }
}

function projectRevision(rootDir: string): RepoRevision {
  const root = resolve(rootDir);
  return repositoryIdentityRoot(root) === root ? "working-tree" : "task-worktree";
}

/** Locate the checkout of one repository identity for the current process. */
export function resolveRepoCheckout(
  context: RepoResolverContext,
  identity: RepoIdentity,
): { root: string; revision: RepoRevision } {
  if (identity.kind === "project") {
    return { root: resolve(context.rootDir), revision: projectRevision(context.rootDir) };
  }
  if (identity.kind === "repo") {
    const repo = context.repos.find((candidate) => candidate.name === identity.name);
    if (!repo) throw new Error(`Undeclared repository "${identity.name}"`);
    return {
      root: resolveRepoRoot(context.rootDir, repo),
      revision: isMultiRepoProjectWorktree(context.rootDir) ? "task-worktree" : "working-tree",
    };
  }
  const external = context.externalProjects?.[identity.alias];
  if (!external) throw new Error(`Undeclared external project "${identity.alias}"`);
  return { root: resolveExternalProjectRoot(context.rootDir, external), revision: "working-tree" };
}

/**
 * Refuse a write that would change a checkout other than the current task's. External projects
 * are read-only. A declared repository is writable from its main checkout (in-place runs) and
 * from the multi-repository project worktree (its sibling task worktree), but not from a
 * single-repository task worktree, where the declared path still points at the main checkout.
 */
export function assertRepoWritable(context: RepoResolverContext, identity: RepoIdentity): void {
  if (identity.kind === "project") return;
  if (identity.kind === "external") {
    throw new Error(`${identityLabel(identity)} is read-only; exec cannot change it`);
  }
  const root = resolve(context.rootDir);
  if (repositoryIdentityRoot(root) !== root && !isMultiRepoProjectWorktree(root)) {
    throw new Error(
      `${identityLabel(identity)} resolves to its main checkout from this task worktree; ` +
        `run the task with a worktree that includes "${identity.name}" to change it`,
    );
  }
}

/**
 * Resolve one reference to a location. Project-side values (`kind: "project"`) are
 * project-repository paths; a leading `/` is the repository root as in catalog paths.
 */
export function resolveRepoLocation(
  context: RepoResolverContext,
  ref: RepoQualifiedRef,
  access: RepoAccess = "read",
): ResolvedRepoLocation {
  const identity: RepoIdentity =
    ref.kind === "repo" ? { kind: "repo", name: ref.repo } : { kind: "project" };
  const rawPath = ref.kind === "repo" ? ref.path : ref.value.replace(/^\/+/, "") || ".";
  if (access === "write") assertRepoWritable(context, identity);
  const { root, revision } = resolveRepoCheckout(context, identity);
  const absolutePath = resolve(root, rawPath);
  const value = ref.kind === "repo" ? `${ref.repo}:${ref.path}` : ref.value;
  assertInsideRoot(root, absolutePath, value, identityLabel(identity));
  return {
    identity,
    revision,
    access,
    root,
    path: rawPath,
    absolutePath,
    available: isDirectory(root),
  };
}

/** Parse and resolve a `<repo>:<path>` or project-relative path value. */
export function resolveRepoPathValue(
  context: RepoResolverContext,
  value: string,
  options: ParseRepoRefOptions & { access?: RepoAccess } = {},
): ResolvedRepoLocation {
  const ref = parseRepoRef(
    value,
    context.repos.map((repo) => repo.name),
    { pathOnly: options.pathOnly ?? true },
  );
  return resolveRepoLocation(context, ref, options.access ?? "read");
}

/**
 * Require the checkout to be present. A missing repository is an error for any operation that
 * reads or checks its files: a check that silently passes would hide unverifiable references.
 */
export function requireAvailable(location: ResolvedRepoLocation, value: string): void {
  if (location.available) return;
  throw new Error(
    `${identityLabel(location.identity)} for "${value}" is not available locally ` +
      `(resolved to ${location.root}); clone it or fix its path in the SpecDojo config`,
  );
}
