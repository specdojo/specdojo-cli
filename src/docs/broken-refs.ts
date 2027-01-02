// Finds document references that point to no existing document, across the product documents and
// the documents of one project. Read-only: ids are collected from the files, not from a possibly
// stale .specdojo/doc-index.json, and nothing is written.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { parseSpecdojoNamespace } from "../shared/frontmatter-namespace.js";
import { stripMarkdownCode } from "../shared/markdown-code.js";
import { specdojoPackageRootDir } from "../shared/package-paths.js";
import { resolveDocIdAcrossRepos } from "../shared/repo-ref.js";
import {
  repoResolverContextForProject,
  requireAvailable,
  resolveRepoCheckout,
  resolveRepoLocation,
  type RepoResolverContext,
} from "../shared/repo-resolver.js";
import {
  getProjectExecutionPath,
  getProjectRegisterPath,
  loadConfig,
  selectConfigProjectId,
  type SpecDojoConfig,
} from "../shared/specdojo-config.js";
import { load } from "../shared/yaml.js";
import { collectBundledDocumentIds } from "./bundled-doc-ids.js";
import {
  assertControlGeneratedIndexes,
  collectDocIndexEntries,
  parseWikiRef,
} from "./doc-index.js";
import { collectRepoDocIndexes, type RepoDocIndexes } from "./repo-doc-ids.js";

export type DocReference = {
  /** 1-based line number in the whole file, frontmatter included. */
  line: number;
  id: string;
  /** `wikilink`, or the metadata field that holds the id (e.g. `based_on`, `relations.verifies`). */
  source: string;
};

/**
 * `ambiguous`: two or more declared repositories have the id. `wrong-prefix`: the id exists only
 * without its project prefix (a product document written like a project document).
 */
export type BrokenReason = "not-found" | "ambiguous" | "wrong-prefix";

/** `document` is repository-relative; documents of a declared repository are `<repo>:<path>`. */
export type BrokenReference = DocReference & { document: string; reason: BrokenReason };

export type UnverifiedReference = DocReference & { document: string; reason: string };

export type BrokenRefsReport = {
  project: string | null;
  documents: number;
  references: number;
  total: number;
  broken: BrokenReference[];
  /** References to a project whose documents are not available locally; not counted in `total`. */
  unverified: UnverifiedReference[];
  /** Documents whose metadata could not be parsed, so their references are not fully checked. */
  unreadable: { document: string; message: string }[];
};

// ---- reference extraction ----------------------------------------------

/** Metadata fields that hold document ids. `derived_from` / `depends_on` hold register item ids. */
const REFERENCE_FIELDS = [
  "rulebook",
  "recipe",
  "sample",
  "template",
  "part_of",
  "based_on",
  "supersedes",
  "targets",
  "target_rulebook",
  "sources",
  "relations.satisfies",
  "relations.verifies",
  "relations.implements",
] as const;

const NO_REFERENCE_VALUES = new Set(["none", "not-needed", "undecided"]);
const DOC_ID_RE = /^[a-z0-9][a-z0-9:_-]*$/;
/** Selectors of `targets` that name a catalog domain or a schedule track, not a document. */
const TARGET_SELECTOR_RE = /^(?:domain|track):/;
const WIKILINK_RE = /\[\[([^\]\n]+)\]\]/g;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function fieldValues(metadata: Record<string, unknown>, field: string): string[] {
  const value = field
    .split(".")
    .reduce<unknown>((current, key) => asRecord(current)[key], metadata);
  return (Array.isArray(value) ? value : [value]).filter(
    (entry): entry is string => typeof entry === "string",
  );
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Line of `id` at or after the line of its field; the field line when the id is not found. */
function metadataLine(lines: readonly string[], field: string, id: string): number {
  const key = field.split(".").at(-1)!;
  const fieldIndex = lines.findIndex((line) => new RegExp(`^\\s*${key}:`).test(line));
  const from = Math.max(fieldIndex, 0);
  const idRe = new RegExp(`(?<![\\w:-])${escapeRegExp(id)}(?![\\w:-])`);
  const offset = lines.slice(from).findIndex((line) => idRe.test(line.replace(/^\s*[\w-]+:/, "")));
  return from + Math.max(offset, 0) + 1;
}

function metadataReferences(content: string, metadata: Record<string, unknown>): DocReference[] {
  const lines = content.split("\n");
  return REFERENCE_FIELDS.flatMap((field) =>
    fieldValues(metadata, field)
      .map((value) => value.trim())
      // `targets` and `sources` may also hold paths, which DOC_ID_RE rejects by `/` and `.`.
      .filter((id) => DOC_ID_RE.test(id) && !NO_REFERENCE_VALUES.has(id))
      .filter((id) => field !== "targets" || !TARGET_SELECTOR_RE.test(id))
      .map((id) => ({ line: metadataLine(lines, field, id), id, source: field })),
  );
}

function wikilinkReferences(content: string, isYaml: boolean): DocReference[] {
  const text = isYaml ? content.replace(/^[ \t]*#.*$/gm, "") : content;
  const references: DocReference[] = [];
  stripMarkdownCode(text)
    .split("\n")
    .forEach((line, index) => {
      for (const match of line.matchAll(WIKILINK_RE)) {
        // `[[id\|title]]` in a table cell leaves the escape on the id.
        // `[[id#heading]]` is judged by its document only.
        const id = parseWikiRef(match[1]!).id.replace(/\\$/, "").split("#")[0]!.trim();
        // `[[...]]`, `[[specdojo:]]`, `[[id]]` and `[[<id>]]` describe the notation, not a document.
        if (!/\p{L}/u.test(id) || id === "id" || /[<>{}]|\.\.\.|:$/.test(id)) continue;
        // In YAML, `[[a, b]]` is a nested sequence.
        if (isYaml && !DOC_ID_RE.test(id)) continue;
        references.push({ line: index + 1, id, source: "wikilink" });
      }
    });
  return references;
}

/** The wikilinks outside code, then the document ids in the metadata. Throws on invalid YAML. */
export function extractDocReferences(content: string, isYaml: boolean): DocReference[] {
  const links = wikilinkReferences(content, isYaml);
  const parsed = asRecord(isYaml ? load(content) : parseSpecdojoNamespace(content));
  // OpenAPI-style documents keep their metadata under x-spec-meta.
  const metadata =
    isYaml && parsed["x-spec-meta"] !== undefined ? asRecord(parsed["x-spec-meta"]) : parsed;
  return [...links, ...metadataReferences(content, metadata)];
}

// ---- documents to check ------------------------------------------------

const DOCUMENT_RE = /\.(?:md|ya?ml)$/;
// `generated` holds copies derived from the checked documents, so a reference would count twice.
const SKIP_DIRS = new Set(["node_modules", "dist", "out", "generated", "trash"]);

function listDocuments(dir: string, excluded: (absolutePath: string) => boolean): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        return entry.name.startsWith(".") || SKIP_DIRS.has(entry.name) || excluded(path)
          ? []
          : listDocuments(path, excluded);
      }
      return entry.isFile() && DOCUMENT_RE.test(entry.name) ? [path] : [];
    })
    .sort();
}

/** Product documents: `docs/` apart from `specdojo/` (kata) and `projects/`, at most one locale deep. */
function listProductDocuments(repoRoot: string, projectDirs: ReadonlySet<string>): string[] {
  const docsDir = join(repoRoot, "docs");
  return listDocuments(docsDir, (path) => {
    if (projectDirs.has(path)) return true;
    const segments = relative(docsDir, path).split(/[\\/]/);
    return segments.length <= 2 && ["specdojo", "projects"].includes(segments.at(-1)!);
  });
}

function projectBaseDir(rootDir: string, config: SpecDojoConfig, projectId: string): string | null {
  const base = config.projects[projectId]?.base_path?.trim();
  return base ? resolve(rootDir, base) : null;
}

type CheckedDocument = { path: string; label: string; repo?: string };

function collectDocuments(
  context: RepoResolverContext,
  config: SpecDojoConfig | null,
  projectId: string | undefined,
): CheckedDocument[] {
  const { rootDir } = context;
  const label = (root: string, path: string): string => relative(root, path).replace(/\\/g, "/");
  const projectDirs = new Set<string>();
  for (const id of Object.keys(config?.projects ?? {})) {
    const base = projectBaseDir(rootDir, config!, id);
    if (base) projectDirs.add(base);
    projectDirs.add(resolve(rootDir, getProjectExecutionPath(config!.projects[id]!)));
  }

  const paths = listProductDocuments(rootDir, projectDirs);
  if (config && projectId) {
    const base = projectBaseDir(rootDir, config, projectId);
    if (!base || !existsSync(base)) {
      throw new Error(
        `Project documents of ${projectId} not found: ` +
          (base ? `${label(rootDir, base)} does not exist` : "base_path is not set"),
      );
    }
    const project = config.projects[projectId]!;
    const records = new Set([resolve(rootDir, getProjectExecutionPath(project))]);
    // The register events are an append-only log that copies the text of the items.
    const registerPath = getProjectRegisterPath(project);
    if (registerPath) records.add(resolve(rootDir, registerPath, "events"));
    paths.push(...listDocuments(base, (path) => records.has(path)));
  }
  const documents: CheckedDocument[] = paths.map((path) => ({ path, label: label(rootDir, path) }));

  for (const repo of context.repos) {
    // Without the checkout its documents would silently drop out of the count.
    requireAvailable(
      resolveRepoLocation(context, { kind: "repo", repo: repo.name, path: "." }),
      `${repo.name}:docs`,
    );
    const { root } = resolveRepoCheckout(context, { kind: "repo", name: repo.name });
    for (const path of listProductDocuments(root, new Set())) {
      documents.push({ path, label: `${repo.name}:${label(root, path)}`, repo: repo.name });
    }
  }
  return documents;
}

// ---- resolution --------------------------------------------------------

type Resolution = "found" | BrokenReason | { unverified: string };

function isDirectory(path: string): boolean {
  return existsSync(path) && statSync(path).isDirectory();
}

/**
 * Same rule as `index lookup` (project first, then the declared repositories), extended with the
 * documents bundled in SpecDojo and the external projects. A document of a declared repository
 * sees the ids of its own repository first, as it does when that repository is read alone.
 */
function createResolver(
  context: RepoResolverContext,
  config: SpecDojoConfig | null,
  repoIndexes: RepoDocIndexes,
): (id: string, fromRepo: string | undefined) => Resolution {
  const { rootDir } = context;
  const project = new Set([
    ...Object.keys(collectDocIndexEntries(resolve(rootDir, "docs"), rootDir)),
    ...collectBundledDocumentIds(specdojoPackageRootDir()),
  ]);
  const repos = new Map(
    [...repoIndexes].map(([name, entries]) => [name, new Set(Object.keys(entries))]),
  );
  // A string is the reason why the ids are not available.
  const externalIds = new Map<string, Set<string> | string>();

  const collectExternalIds = (alias: string, projectId: string): Set<string> | string => {
    const { root } = resolveRepoCheckout(context, { kind: "external", alias, projectId });
    const docsDir = resolve(root, "docs");
    if (!isDirectory(docsDir)) {
      return `documents of external project ${projectId} are not available locally`;
    }
    const entries = collectDocIndexEntries(docsDir, root, undefined, { includeBundledKata: false });
    return new Set(Object.keys(entries));
  };

  /** Resolve `<project_id>:<local>` or `<alias>:<local>` outside the documents of this checkout. */
  const resolveInOtherProject = (prefix: string, localId: string): Resolution => {
    const external = Object.entries(context.externalProjects ?? {}).find(
      ([alias, entry]) => entry.project_id === prefix || alias === prefix,
    );
    if (external) {
      const [alias, { project_id: projectId }] = external;
      const ids = externalIds.get(alias) ?? collectExternalIds(alias, projectId);
      externalIds.set(alias, ids);
      if (typeof ids === "string") return { unverified: ids };
      return ids.has(`${projectId}:${localId}`) ? "found" : "not-found";
    }
    if (config?.projects[prefix]) {
      // A project configured here may keep its documents on another branch.
      const base = projectBaseDir(rootDir, config, prefix);
      if (!base || !isDirectory(base)) {
        return { unverified: `documents of project ${prefix} are not in this checkout` };
      }
    }
    return "not-found";
  };

  const isProjectId = (prefix: string): boolean =>
    config?.projects[prefix] !== undefined ||
    Object.values(context.externalProjects ?? {}).some((entry) => entry.project_id === prefix);

  return (id, fromRepo) => {
    if (fromRepo !== undefined && repos.get(fromRepo)?.has(id)) return "found";
    try {
      if (resolveDocIdAcrossRepos(id, { project, repos })) return "found";
    } catch {
      return "ambiguous";
    }
    const separator = id.indexOf(":");
    if (separator <= 0) return "not-found";
    const prefix = id.slice(0, separator);
    const localId = id.slice(separator + 1);
    const resolution = resolveInOtherProject(prefix, localId);
    if (resolution !== "not-found" || !isProjectId(prefix)) return resolution;
    const existsWithoutPrefix =
      project.has(localId) || [...repos.values()].some((ids) => ids.has(localId));
    return existsWithoutPrefix ? "wrong-prefix" : "not-found";
  };
}

// ---- public API --------------------------------------------------------

export function findBrokenRefs(rootDir: string, projectOption?: string): BrokenRefsReport {
  const { config } = loadConfig(rootDir);
  const hasProjects = Object.keys(config?.projects ?? {}).length > 0;
  // A product repository may have no project of its own; only its product documents are checked.
  const projectId =
    hasProjects || projectOption
      ? selectConfigProjectId(config, projectOption, rootDir) || undefined
      : undefined;
  if (hasProjects && !projectId) throw new Error("Select the project with --project <id>");
  if (projectId && !config?.projects[projectId]) throw new Error(`Unknown project: ${projectId}`);

  const context: RepoResolverContext = projectId
    ? repoResolverContextForProject(rootDir, projectId)
    : { rootDir, repos: [], externalProjects: config?.external_projects };
  const documents = collectDocuments(context, config, projectId);
  // Without the generated register index, every item's `part_of` would look broken.
  assertControlGeneratedIndexes(resolve(rootDir, "docs"), rootDir);
  const resolveId = createResolver(context, config, collectRepoDocIndexes(context));

  const report: BrokenRefsReport = {
    project: projectId ?? null,
    documents: documents.length,
    references: 0,
    total: 0,
    broken: [],
    unverified: [],
    unreadable: [],
  };
  for (const { path, label, repo } of documents) {
    let references: DocReference[];
    try {
      references = extractDocReferences(readFileSync(path, "utf8"), !path.endsWith(".md"));
    } catch (error) {
      const message = error instanceof Error ? error.message.split("\n")[0]! : String(error);
      report.unreadable.push({ document: label, message });
      continue;
    }
    report.references += references.length;
    for (const reference of references.sort((a, b) => a.line - b.line)) {
      const resolution = resolveId(reference.id, repo);
      if (resolution === "found") continue;
      const entry = { document: label, ...reference };
      if (typeof resolution === "string") report.broken.push({ ...entry, reason: resolution });
      else report.unverified.push({ ...entry, reason: resolution.unverified });
    }
  }
  report.total = report.broken.length;
  return report;
}

/** True when a reference is broken or a document could not be checked. */
export function brokenRefsFailed(report: BrokenRefsReport): boolean {
  return report.total > 0 || report.unreadable.length > 0;
}

export function formatBrokenRefs(report: BrokenRefsReport): string {
  const describe = (entry: BrokenReference | UnverifiedReference): string =>
    `${entry.document}:${entry.line}: ${entry.id} (${entry.source}, ${entry.reason})`;
  const documentCount = new Set(report.broken.map((entry) => entry.document)).size;
  const lines = report.broken.map(describe);
  if (report.unverified.length > 0) {
    lines.push(
      `Unverified references (not counted): ${report.unverified.length}`,
      ...report.unverified.map((entry) => `  ${describe(entry)}`),
    );
  }
  if (report.unreadable.length > 0) {
    lines.push(
      `Unreadable documents: ${report.unreadable.length}`,
      ...report.unreadable.map((entry) => `  ${entry.document}: ${entry.message}`),
    );
  }
  lines.push(
    `Broken references: ${report.total} in ${documentCount} documents ` +
      `(checked ${report.references} references in ${report.documents} documents)`,
  );
  return `${lines.join("\n")}\n`;
}
