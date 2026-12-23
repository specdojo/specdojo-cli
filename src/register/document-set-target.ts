// Targets of the cross-deliverable-check approach: two or more existing documents that one register
// item reads as a set. Any deliverable-like document is accepted (catalog entry, indexed document,
// or a document of a declared repository), because a set can be checked before a catalog exists.

import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { resolveDeliverableByDocId, type DeliverableInfo } from "../catalog/document-target.js";
import { collectDocIndexEntries } from "../docs/doc-index.js";
import { readSpecdojoNamespace } from "../docs/frontmatter-namespace.js";
import {
  collectRepoDocIndexes,
  resolveDocIdPath,
  type RepoDocIndexes,
} from "../docs/repo-doc-ids.js";
import type { Approach } from "../shared/agent-types.js";
import { isRepoQualifiedPath } from "../shared/catalog-paths.js";
import { isBundledPackagePath } from "../shared/package-paths.js";
import { repoResolverContextForProject, resolveCatalogFilePath } from "../shared/repo-resolver.js";
import { load } from "../shared/yaml.js";

export const MIN_DOCUMENT_SET_TARGETS = 2;

const KATA_TYPES = new Set(["rulebook", "recipe", "template"]);

/** Approaches whose register item takes a set of documents instead of exactly one. */
export function isDocumentSetApproach(approach: string | undefined): boolean {
  return approach === ("cross-deliverable-check" satisfies Approach);
}

export type DocumentSetTarget = {
  /** Doc id of the document, or the target value as given when the document has no id. */
  id: string;
  /** Repository-relative path, or `<repo>:<path>` for a declared repository. */
  path: string;
  /** Catalog entry, when the document is a catalog deliverable. */
  info?: DeliverableInfo;
};

function documentMetadata(path: string): Record<string, unknown> {
  const text = readFileSync(path, "utf8");
  if (/\.mdx?$/.test(path)) return readSpecdojoNamespace(text);
  const parsed = load(text);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  const record = parsed as Record<string, unknown>;
  return (record.specdojo ?? record) as Record<string, unknown>;
}

export function resolveDocumentSetTargets(opts: {
  repoRoot: string;
  projectId: string;
  catalogPath?: string;
  approach: string;
  targets: readonly string[];
}): DocumentSetTarget[] {
  const { repoRoot, projectId, approach } = opts;
  const context = repoResolverContextForProject(repoRoot, projectId || undefined);
  let entries: Record<string, string> | undefined;
  let repoIndexes: RepoDocIndexes | undefined;

  const catalogInfo = (target: string): DeliverableInfo | undefined => {
    if (!opts.catalogPath) return undefined;
    try {
      return resolveDeliverableByDocId(opts.catalogPath, projectId, target, repoRoot).info;
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.startsWith("catalog deliverable target not found")
      ) {
        return undefined;
      }
      throw error;
    }
  };
  const indexedPath = (target: string): string => {
    entries ??= collectDocIndexEntries(resolve(repoRoot, "docs"), repoRoot, undefined, {
      resourceRoots: { repositoryRoot: repoRoot, projectId },
    });
    repoIndexes ??= collectRepoDocIndexes(context);
    const found = resolveDocIdPath(target, entries, context, repoIndexes);
    if (!found) {
      throw new Error(`Target document id is not resolvable via the document index: ${target}`);
    }
    return found.replace(/:\d+$/, "");
  };
  const isDeclaredRepoPath = (target: string): boolean =>
    target.includes("/") && context.repos.some((repo) => target.startsWith(`${repo.name}:`));

  const byPath = new Map<string, DocumentSetTarget>();
  for (const target of [...new Set(opts.targets.map((value) => value.trim()).filter(Boolean))]) {
    const info = isDeclaredRepoPath(target) ? undefined : catalogInfo(target);
    const path = isDeclaredRepoPath(target) ? target : (info?.resolvedPath ?? indexedPath(target));
    const absolutePath = resolveCatalogFilePath(context, path);
    if (!existsSync(absolutePath) || !statSync(absolutePath).isFile()) {
      throw new Error(`Approach "${approach}" requires existing documents: ${target} (${path})`);
    }
    if (
      !isRepoQualifiedPath(path) &&
      (path.startsWith("node_modules/") || isBundledPackagePath(repoRoot, path))
    ) {
      throw new Error(
        `Approach "${approach}" cannot edit the bundled package document ${target} (${path})`,
      );
    }
    const metadata = documentMetadata(absolutePath);
    if (typeof metadata.type === "string" && KATA_TYPES.has(metadata.type)) {
      throw new Error(`Target ${target} is a kata, not a deliverable`);
    }
    const id = typeof metadata.id === "string" && metadata.id.trim() ? metadata.id.trim() : target;
    byPath.set(path, { id, path, ...(info ? { info } : {}) });
  }
  const resolved = [...byPath.values()];
  if (resolved.length < MIN_DOCUMENT_SET_TARGETS) {
    throw new Error(
      `Approach "${approach}" requires at least ${MIN_DOCUMENT_SET_TARGETS} --target documents (received ${resolved.length})`,
    );
  }
  return resolved;
}
