// Single source of truth for resolving catalog base_path / deliverable document paths.
// All results are canonical repo-root-relative paths: POSIX separators, no leading slash.
//
// A leading slash in a catalog base_path or item path means "anchored at the repo root"
// and is normalized away here so agents and tools resolve the path from the run CWD
// (repo root for in-place runs, worktree root otherwise) rather than the filesystem root.
//
// A `<repo>:<path>` value anchors at the root of a declared repository and stays qualified, so
// the result is the same string exec `targets` / `paths` accept. Relative children of a
// qualified base remain in that repository; a leading `/` re-anchors at the project repository.
// Whether the prefix is declared is checked by validateDctDoc and repo-resolver.ts.

const REPO_PREFIX = /^([a-z0-9-]+):(.*)$/;

/** True for a resolved catalog path anchored at a declared repository (`<repo>:<path>`). */
export function isRepoQualifiedPath(value: string): boolean {
  return REPO_PREFIX.test(value);
}

function join(base: string, child: string): string {
  if (!base) return child;
  const match = REPO_PREFIX.exec(base);
  if (match && match[2].replace(/^\.?\/?$/, "") === "") return `${match[1]}:${child}`;
  return `${base}/${child}`;
}

function anchor(value: string): string | undefined {
  if (value.startsWith("/")) return value.slice(1);
  if (REPO_PREFIX.test(value)) return value;
  return undefined;
}

// Combine a parent base_path with a section's base_path. A child starting with `/`
// re-anchors at the repo root (parent is discarded), a `<repo>:` child anchors at that
// repository, otherwise it is appended.
export function resolveBasePath(parentBase: string, childBase: string | undefined): string {
  if (!childBase) return parentBase;
  return anchor(childBase) ?? join(parentBase, childBase);
}

// Resolve a deliverable item's document path against its section base_path. An item
// without a path resolves to the section base; an item path starting with `/` or `<repo>:`
// re-anchors as in resolveBasePath.
export function resolveDeliverablePath(sectionBase: string, itemPath: string | undefined): string {
  if (!itemPath) return sectionBase;
  return anchor(itemPath) ?? join(sectionBase, itemPath);
}

// Deprecated deliverables remain in the catalog after being moved to a trash directory.
// Callers that discover active documents use this segment-based check so similarly named
// paths (for example, `trash-bin`) remain eligible.
export function isTrashedPath(repoRelativePath: string): boolean {
  return repoRelativePath.split("/").includes("trash");
}
