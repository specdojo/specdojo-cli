import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { load } from "../shared/yaml.js";
import { resolveBasePath, resolveDeliverablePath } from "./paths.js";
import type {
  DctDeliverableItem,
  DctDoc,
  DctKind,
  DctSection,
  DctValidationResult,
} from "./types.js";
import { isDctCatalogFileName } from "./types.js";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../shared/output-locale.js";
import { catalogTranslator, type CatalogTranslator } from "./messages/index.js";
import { readSpecdojoNamespace } from "../docs/frontmatter-namespace.js";
import { isYamlDocument, parseYamlMetadata } from "../shared/document-metadata.js";
import { isRepoQualifiedPath, isTrashedPath } from "../shared/catalog-paths.js";
import { resolveRepoPathValue, type RepoResolverContext } from "../shared/repo-resolver.js";
import type { KnownDocumentIds } from "./known-document-ids.js";

export type ResolvedDeliverable = {
  item: DctDeliverableItem;
  resolvedPath: string; // repo-relative path (no leading slash) to the deliverable document
};

// Walk all deliverables, resolving each one's document path using the
// leading-slash base_path convention (same rules as renderSections / dct build).
export function collectResolvedDeliverables(
  sections: DctSection[],
  parentBase: string,
  out: ResolvedDeliverable[],
): void {
  for (const section of sections) {
    const sectionBase = resolveBasePath(parentBase, section.base_path);
    for (const item of section.deliverables ?? []) {
      out.push({ item, resolvedPath: resolveDeliverablePath(sectionBase, item.path) });
    }
    if (section.groups) collectResolvedDeliverables(section.groups, sectionBase, out);
  }
}

// A deliverable node in the project-global catalog graph, keyed by canonical id
// (`<project_id>:<local_id>`). depends_on is resolved to canonical ids.
type CatalogNode = {
  fullId: string;
  projectId: string;
  localId: string;
  kind: DctKind;
  dependsOn: string[]; // canonical ids
  filePath: string;
  resolvedDocPath?: string; // repo-relative document path (work items with path only)
};

// Builds the project-global graph across all dct-*.yaml in the catalog directory.
// depends_on references are same-project local_ids, so they resolve to
// `<project_id>:<dep>`; this lets the graph span multiple catalog files.
function buildCatalogGraph(catalogPath: string): Map<string, CatalogNode> {
  const nodes = new Map<string, CatalogNode>();
  const files = readdirSync(catalogPath).filter(isDctCatalogFileName).sort();

  for (const f of files) {
    const filePath = join(catalogPath, f);
    let doc: DctDoc;
    try {
      doc = load(readFileSync(filePath, "utf8")) as DctDoc;
    } catch {
      continue;
    }
    if (!doc || !Array.isArray(doc.groups) || !doc.project_id) continue;

    const projectId = doc.project_id;
    const deliverables: ResolvedDeliverable[] = [];
    collectResolvedDeliverables(doc.groups, resolveBasePath("", doc.base_path), deliverables);

    for (const { item, resolvedPath } of deliverables) {
      const fullId = `${projectId}:${item.local_id}`;
      nodes.set(fullId, {
        fullId,
        projectId,
        localId: item.local_id,
        kind: item.kind,
        dependsOn: (item.depends_on ?? []).map((dep) => `${projectId}:${dep}`),
        filePath,
        resolvedDocPath: item.path ? resolvedPath : undefined,
      });
    }
  }
  return nodes;
}

// Transitive closure of a node's depends_on edges over the project-global graph.
function transitiveDependsOn(startId: string, nodes: Map<string, CatalogNode>): Set<string> {
  const seen = new Set<string>();
  const stack = [...(nodes.get(startId)?.dependsOn ?? [])];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined || seen.has(current)) continue;
    seen.add(current);
    for (const dep of nodes.get(current)?.dependsOn ?? []) {
      if (!seen.has(dep)) stack.push(dep);
    }
  }
  return seen;
}

type RefResolution =
  | { kind: "catalog"; fullId: string } // same-project catalog deliverable (closure-checked)
  | { kind: "external" } // global / product / other-project / non-catalog project doc
  | { kind: "unresolved" }; // matches nothing known

// Resolves a based_on reference per specdojo:id-and-file-naming-standard §5.2.
// Bare references resolve to the same project first, then to a global/product id.
function resolveReference(
  ref: string,
  projectId: string,
  nodes: Map<string, CatalogNode>,
  knownIds: KnownDocumentIds,
): RefResolution {
  if (ref.includes(":")) {
    if (nodes.has(ref)) {
      return ref.startsWith(`${projectId}:`)
        ? { kind: "catalog", fullId: ref }
        : { kind: "external" };
    }
    return knownIds.has(ref) ? { kind: "external" } : { kind: "unresolved" };
  }

  const sameProjectId = `${projectId}:${ref}`;
  if (nodes.has(sameProjectId)) return { kind: "catalog", fullId: sameProjectId };
  if (knownIds.has(sameProjectId)) return { kind: "external" }; // same project, not a catalog deliverable
  if (knownIds.has(ref)) return { kind: "external" }; // global / product doc
  return { kind: "unresolved" };
}

// Reads the document id and based_on list from a deliverable document: the frontmatter of
// Markdown, or the root (`x-spec-meta` for external formats) of a standalone YAML file.
// Returns null when the document file does not exist; throws when the YAML cannot be parsed.
function readBasedOn(docFsPath: string): { id: string | undefined; basedOn: string[] } | null {
  if (!existsSync(docFsPath)) return null;
  const content = readFileSync(docFsPath, "utf8");
  const metadata = isYamlDocument(docFsPath)
    ? (parseYamlMetadata(content) ?? {})
    : readSpecdojoNamespace(content);
  const id = typeof metadata.id === "string" ? metadata.id : undefined;
  const based = metadata.based_on;
  if (!Array.isArray(based)) return { id, basedOn: [] };
  return { id, basedOn: based.filter((value): value is string => typeof value === "string") };
}

// 文書の id が catalog の project 以外の名前空間で修飾されている場合（kata ドメインの
// specdojo:<name>-sample など）、その based_on は文書自身の世界（sample の共通サンプル
// 文脈）の ID を指すため、catalog の project の deliverable として解決・閉包検査しない。
function isForeignNamespaceDocument(id: string | undefined, projectId: string): boolean {
  return !!id && id.includes(":") && !id.startsWith(`${projectId}:`);
}

type DocumentLocation = { kind: "file"; path: string } | { kind: "unresolvable"; reason: string };

// Locates a deliverable document for reading. A `<repo>:<path>` value resolves inside its
// declared repository; an undeclared repository or a checkout missing locally is reported with
// its cause instead of as a missing document, so the based_on check does not silently lapse.
function locateDocument(
  resolvedDocPath: string,
  rootDir: string,
  repoContext: Pick<RepoResolverContext, "repos" | "externalProjects"> | undefined,
  t: CatalogTranslator,
): DocumentLocation {
  if (!isRepoQualifiedPath(resolvedDocPath)) {
    return { kind: "file", path: join(rootDir, resolvedDocPath) };
  }
  const context: RepoResolverContext = {
    rootDir,
    repos: repoContext?.repos ?? [],
    externalProjects: repoContext?.externalProjects,
  };
  try {
    const location = resolveRepoPathValue(context, resolvedDocPath);
    if (!location.available) {
      const repoName = location.identity.kind === "repo" ? location.identity.name : resolvedDocPath;
      return {
        kind: "unresolvable",
        reason: t("basedOn.missingCheckout", { repo: repoName, root: location.root }),
      };
    }
    return { kind: "file", path: location.absolutePath };
  } catch (error) {
    return { kind: "unresolvable", reason: error instanceof Error ? error.message : String(error) };
  }
}

// Warns about catalog items that point at a deprecated or trashed document, whatever their kind.
export function validateDeprecatedDocuments(
  catalogPath: string,
  rootDir: string,
  repoContext?: Pick<RepoResolverContext, "repos" | "externalProjects">,
  locale: OutputLocale = DEFAULT_OUTPUT_LOCALE,
): DctValidationResult {
  const t = catalogTranslator(locale);
  const warnings: string[] = [];

  for (const node of buildCatalogGraph(catalogPath).values()) {
    const path = node.resolvedDocPath;
    if (!path) continue;
    let isDeprecated = isTrashedPath(path);
    if (!isDeprecated) {
      const location = locateDocument(path, rootDir, repoContext, t);
      if (location.kind === "file" && /\.(md|ya?ml)$/i.test(location.path)) {
        isDeprecated = isDeprecatedDocument(location.path);
      }
    }
    if (isDeprecated) {
      warnings.push(
        `${node.filePath}: ${node.localId}: ${t("validate.deprecatedDocument", { path })}`,
      );
    }
  }
  return { ok: true, errors: [], warnings };
}

function isDeprecatedDocument(path: string): boolean {
  if (!existsSync(path)) return false;
  try {
    const content = readFileSync(path, "utf8");
    if (/\.md$/i.test(path)) return readSpecdojoNamespace(content).status === "deprecated";
    return parseYamlMetadata(content)?.status === "deprecated";
  } catch {
    // Unreadable metadata says nothing about the status.
    return false;
  }
}

// Validates the invariant: every same-project catalog deliverable referenced in
// a document's based_on must lie within that deliverable's transitive depends_on
// closure (project-global). A basis document must be produced before the document
// based on it, so it has to be a (transitive) prerequisite in the WBS.
//
// References are resolved per specdojo:id-and-file-naming-standard §5.2:
//   - bare refs resolve to the same project first, then to a global/product id;
//   - `<project_id>:<local_id>` and other-project refs use the explicit id.
// `knownIds` is the universe of valid document ids (see knownDocumentIds); a
// reference that resolves to neither a catalog deliverable nor a known id is
// reported as an error (typo detection / resolve-or-error).
// `repoContext` declares the repositories that `<repo>:<path>` document paths resolve into.
export function validateBasedOn(
  catalogPath: string,
  rootDir: string,
  knownIds: KnownDocumentIds,
  repoContext?: Pick<RepoResolverContext, "repos" | "externalProjects">,
  locale: OutputLocale = DEFAULT_OUTPUT_LOCALE,
): DctValidationResult {
  const t = catalogTranslator(locale);
  const errors: string[] = [];
  const warnings: string[] = [];

  const nodes = buildCatalogGraph(catalogPath);

  for (const node of nodes.values()) {
    if (node.kind !== "work" || !node.resolvedDocPath) continue;

    const where = `${node.filePath}: ${node.localId}`;
    const path = node.resolvedDocPath;
    const location = locateDocument(path, rootDir, repoContext, t);
    if (location.kind === "unresolvable") {
      const { reason } = location;
      warnings.push(`${where}: ${t("basedOn.unresolvedRepository", { path, reason })}`);
      continue;
    }
    let doc: ReturnType<typeof readBasedOn>;
    try {
      doc = readBasedOn(location.path);
    } catch (error) {
      // The schema check reports broken YAML; here, only tell that based_on was not checked.
      const reason = (error instanceof Error ? error.message : String(error)).split("\n")[0] ?? "";
      warnings.push(`${where}: ${t("basedOn.unreadable", { path, reason })}`);
      continue;
    }
    if (doc === null) {
      warnings.push(`${where}: ${t("basedOn.documentNotFound", { path })}`);
      continue;
    }
    if (isForeignNamespaceDocument(doc.id, node.projectId)) continue;
    const basedOn = doc.basedOn;

    const closure = transitiveDependsOn(node.fullId, nodes);
    for (const ref of basedOn) {
      const resolution = resolveReference(ref, node.projectId, nodes, knownIds);

      if (resolution.kind === "unresolved") {
        errors.push(`${where}: ${t("basedOn.unresolved", { ref })}`);
        continue;
      }
      if (resolution.kind === "external") continue; // 他プロジェクト/グローバル参照は閉包検査の対象外

      if (resolution.fullId === node.fullId) {
        errors.push(`${where}: ${t("basedOn.self")}`);
        continue;
      }
      if (!closure.has(resolution.fullId)) {
        // depends_on は同じ project の local_id で書くため、足す値として local_id を示す。
        const dependency = nodes.get(resolution.fullId)?.localId ?? ref;
        errors.push(
          `${where}: ${t("basedOn.outsideClosure", { ref, id: resolution.fullId, dependency })}`,
        );
      }
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}
