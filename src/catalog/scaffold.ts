import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, sep } from "node:path";
import { dump, load } from "../shared/yaml.js";
import {
  isDctCatalogFileName,
  type DctDeliverableItem,
  type DctDoc,
  type DctKind,
  type DctSection,
  type DctTemplateDoc,
} from "./types.js";
import { practiceLocalId } from "../shared/practice-id.js";
import {
  specdojoLocalizedDirectoryPaths,
  type SpecdojoResolutionRoots,
} from "../docs/template-resolution.js";

/** Catalog sizes in ascending order. A larger size contains every smaller one. */
export const PROJECT_SIZES = ["small", "medium", "large", "full"] as const;
export type ProjectSize = (typeof PROJECT_SIZES)[number];
export type ScaffoldVariables = Record<string, string>;

export function isProjectSize(value: unknown): value is ProjectSize {
  return (PROJECT_SIZES as readonly unknown[]).includes(value);
}

/** A deliverable in the selected size that waits for a name (local_id keeps a placeholder). */
export type PendingDeliverable = {
  localId: string;
  name: string;
  domain: string;
  /** Placeholder names in the local_id, such as TERM. */
  placeholders: string[];
  /** The catalog file it belongs to exists, so adding it by scaffold needs --force. */
  hasCatalogFile: boolean;
};

// One deliverable instance decided by a DCT plan. The catalog structure (section, base_path,
// done_criteria, rulebook) still comes from the template entry it is derived from; only the
// identity fields below are decided by the agent judgment.
export type PlannedInstance = {
  local_id: string;
  name: string;
  kind: DctKind;
  /** Merged plan-wide and deliverable-level placeholder values. */
  variables: ScaffoldVariables;
  depends_on?: string[];
  overview?: string;
};

// Plan-driven overlay applied on top of the template expansion. Template entries are replaced
// by their planned instances, and entries the plan excluded are dropped. Everything else
// (placeholder handling, section structure) stays with the scaffold rules. The size only selects
// the entries to start from, so it does not hold back an instance the plan decided to adopt.
export type ScaffoldPlanOverlay = {
  /** Template entry local_id (unexpanded) -> instances emitted in its place. */
  instances: Map<string, PlannedInstance[]>;
  /** Template entry local_ids dropped because the plan excluded them. */
  excluded: Set<string>;
  /** Filled during scaffolding: template entries whose instances were emitted. */
  applied: Set<string>;
  /** Filled during scaffolding: fields that still hold a placeholder after expansion. */
  unresolved: { localId: string; field: string; value: string }[];
};

type LoadedTemplate = {
  filename: string;
  /** Template with the given variables filled in. */
  template: DctTemplateDoc;
  /** What the template contributes at the selected size. */
  doc: DctDoc;
};

const PLACEHOLDER_RE = /_([A-Z][A-Z0-9_]*)_/g;

// js-yaml serializes all non-empty arrays in block style.
// Restore flow style for the `roles` field to match template formatting.
function applyFlowStyleRoles(yamlStr: string): string {
  return yamlStr.replace(/^(\s+roles):\n(\s+- [^\n]+\n)+/gm, (match, rolesPrefix) => {
    const items = [...match.matchAll(/^\s+- (.+)$/gm)].map((m) => m[1].trim());
    return `${rolesPrefix}: [${items.join(", ")}]\n`;
  });
}

// Single serialization used by every catalog writer so plan-driven generation and template
// scaffolding produce byte-identical formatting for the same document.
export function dumpDctDoc(doc: DctDoc): string {
  const out = dump(doc, {
    lineWidth: 120,
    noRefs: true,
    quoteStyle: "single",
    forceQuotes: false,
  });
  return applyFlowStyleRoles(out);
}

function sizeRank(size: string | undefined): number {
  const rank = (PROJECT_SIZES as readonly string[]).indexOf(size ?? "");
  // An entry without min_size belongs to `full` only, so forgetting it never grows a small set.
  return rank >= 0 ? rank : PROJECT_SIZES.length - 1;
}

// min_size of a section applies to everything inside it: an entry may raise it, not lower it.
function narrowMinSize(outer: string | undefined, own: string | undefined): string | undefined {
  if (!outer || !own) return own ?? outer;
  return sizeRank(own) > sizeRank(outer) ? own : outer;
}

function meetsSize(minSize: string | undefined, target: ProjectSize): boolean {
  return sizeRank(minSize) <= sizeRank(target);
}

// Entries whose local_id retains an uppercase placeholder (e.g. pjr-_NNNN_-_TERM_)
// are excluded from the scaffolded project document.
function isPatternId(id: string): boolean {
  return /_[A-Z][A-Z0-9_]*_/.test(id);
}

function expandTemplateValue<T>(value: T, variables: ScaffoldVariables): T {
  if (typeof value === "string") {
    return value.replace(PLACEHOLDER_RE, (placeholder, name: string) => {
      return Object.hasOwn(variables, name) ? variables[name] : placeholder;
    }) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => expandTemplateValue(item, variables)) as T;
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, expandTemplateValue(item, variables)]),
    ) as T;
  }
  return value;
}

function collectUnnamed(
  sections: DctSection[],
  size: ProjectSize,
  outerMinSize?: string,
): DctDeliverableItem[] {
  return sections.flatMap((section) => {
    const minSize = narrowMinSize(outerMinSize, section.min_size);
    return [
      ...(section.deliverables ?? []).filter(
        (item) =>
          isPatternId(item.local_id) && meetsSize(narrowMinSize(minSize, item.min_size), size),
      ),
      ...collectUnnamed(section.groups ?? [], size, minSize),
    ];
  });
}

function flattenDeliverables(sections: DctSection[]): DctDeliverableItem[] {
  return sections.flatMap((section) => [
    ...(section.deliverables ?? []),
    ...flattenDeliverables(section.groups ?? []),
  ]);
}

// local_ids of a catalog on disk. An unreadable file has none; `catalog validate` reports it.
function readCatalogLocalIds(path: string): string[] {
  try {
    const doc = load(readFileSync(path, "utf8")) as DctDoc | null;
    return flattenDeliverables(Array.isArray(doc?.groups) ? doc.groups : []).map(
      (item) => item.local_id,
    );
  } catch {
    return [];
  }
}

// Whether the catalog already holds a named document of this pattern (br-order for br-_TERM_).
function matchesPattern(patternId: string, localId: string): boolean {
  return new RegExp(`^${patternId.replace(PLACEHOLDER_RE, ".+")}$`).test(localId);
}

// Rewrites depends_on so it never names a deliverable outside the selected size. A reference to
// such a deliverable is replaced by what that deliverable itself depends on, which keeps the order
// between the remaining ones. IDs no template knows are kept, so `catalog validate` reports them.
function dropUnavailableDependencies(
  doc: DctDoc,
  available: Set<string>,
  templateDependencies: Map<string, string[]>,
): void {
  const resolveDependency = (id: string, visited: Set<string>): string[] => {
    if (available.has(id) || !templateDependencies.has(id)) return isPatternId(id) ? [] : [id];
    if (visited.has(id)) return [];
    visited.add(id);
    return templateDependencies.get(id)!.flatMap((next) => resolveDependency(next, visited));
  };
  for (const item of flattenDeliverables(doc.groups)) {
    if (!item.depends_on || item.depends_on.length === 0) continue;
    const visited = new Set([item.local_id]);
    const resolved = item.depends_on.flatMap((id) => resolveDependency(id, visited));
    const dependsOn = [...new Set(resolved)].filter((id) => id !== item.local_id);
    if (dependsOn.length > 0) item.depends_on = dependsOn;
    else delete item.depends_on;
  }
}

function filterDeliverable(item: DctDeliverableItem): DctDeliverableItem {
  const { min_size: _ms, depends_on, ...rest } = item;
  if (!depends_on) return rest;
  // Remove depends_on references that point to pattern entries.
  const filtered = depends_on.filter((id) => !isPatternId(id));
  return filtered.length > 0 ? { ...rest, depends_on: filtered } : rest;
}

// Materializes one planned instance from its template entry. The instance-level variables are
// expanded first; anything the variables do not cover falls back to rewriting the template
// local_id (e.g. `path: cdfd-_TERM_.md` -> `cdfd-deprecation.md` for a fixed local_id).
function materializeInstance(
  templateItem: DctDeliverableItem,
  instance: PlannedInstance,
  projectId: string,
  overlay: ScaffoldPlanOverlay,
): DctDeliverableItem {
  const templateLocalId = templateItem.local_id;
  const expanded = expandTemplateValue(templateItem, {
    ...instance.variables,
    PROJECT_ID: projectId,
  });
  const { min_size: _ms, depends_on, ...rest } = expanded;

  const rewrite = (value: string): string => value.split(templateLocalId).join(instance.local_id);

  const item: DctDeliverableItem = {
    ...rest,
    local_id: instance.local_id,
    name: instance.name,
    ...(rest.path !== undefined ? { path: rewrite(rest.path) } : {}),
    ...(instance.overview !== undefined ? { overview: instance.overview } : {}),
  };

  const dependsOn =
    instance.depends_on && instance.depends_on.length > 0
      ? [...instance.depends_on]
      : (depends_on ?? []).filter((id) => !isPatternId(id));
  if (dependsOn.length > 0) item.depends_on = dependsOn;

  for (const [field, value] of [
    ["local_id", item.local_id],
    ["path", item.path ?? ""],
    ...dependsOn.map((id, index) => [`depends_on[${index}]`, id] as const),
  ] as Array<[string, string]>) {
    if (isPatternId(value)) {
      overlay.unresolved.push({ localId: instance.local_id, field, value });
    }
  }

  return item;
}

function filterSection(
  section: DctSection,
  size: ProjectSize,
  projectId: string,
  overlay?: ScaffoldPlanOverlay,
  outerMinSize?: string,
): DctSection | null {
  const { min_size: ownMinSize, ...rest } = section;
  const minSize = narrowMinSize(outerMinSize, ownMinSize);

  const result: DctSection = {};
  if (rest.name !== undefined) result.name = rest.name;
  if (rest.base_path !== undefined) result.base_path = rest.base_path;
  if (rest.note !== undefined) result.note = rest.note;

  if (rest.deliverables) {
    const deliverables: DctDeliverableItem[] = [];
    for (const item of rest.deliverables) {
      const instances = overlay?.instances.get(item.local_id);
      if (overlay && instances) {
        overlay.applied.add(item.local_id);
        for (const instance of instances) {
          deliverables.push(materializeInstance(item, instance, projectId, overlay));
        }
        continue;
      }
      if (overlay?.excluded.has(item.local_id)) continue;
      if (!meetsSize(narrowMinSize(minSize, item.min_size), size)) continue;
      if (isPatternId(item.local_id)) continue;
      deliverables.push(filterDeliverable(item));
    }
    if (deliverables.length > 0) result.deliverables = deliverables;
  }

  if (rest.groups) {
    const groups = rest.groups
      .map((g) => filterSection(g, size, projectId, overlay, minSize))
      .filter((g): g is DctSection => g !== null);
    if (groups.length > 0) result.groups = groups;
  }

  if (!result.deliverables && !result.groups) return null;

  return result;
}

// Catalog file name derived from a template file name. Physical splits keep their part suffix
// (dct-data-model-bdd-template.yaml -> dct-data-model-bdd.yaml).
export function catalogFileNameFromTemplate(templateFileName: string): string {
  return templateFileName.replace(/-template(\.yaml)$/, "$1");
}

// Extract project_id from resolved catalog path (e.g. .../projects/prj-0001/...)
export function deriveProjectId(catalogPath: string): string | null {
  // Windows のパスは `\` 区切りで届くため、`/` に揃えてから照合する（PJR-03EC）。
  const normalized = sep === "\\" ? catalogPath.replaceAll("\\", "/") : catalogPath;
  const m = normalized.match(/\/projects\/([^/]+)\//);
  return m ? m[1] : null;
}

export function scaffoldDoc(
  template: DctTemplateDoc,
  projectId: string,
  size: ProjectSize,
  variables: ScaffoldVariables = {},
  overlay?: ScaffoldPlanOverlay,
): DctDoc {
  const expanded = expandTemplateValue(template, { ...variables, PROJECT_ID: projectId });

  const groups = expanded.groups
    .map((g) => filterSection(g, size, projectId, overlay))
    .filter((g): g is DctSection => g !== null);

  const doc: DctDoc = {
    id: `${projectId}:${practiceLocalId(expanded.id).replace(/-template$/, "")}`,
    type: "project",
    status: expanded.status,
    ...(expanded.title ? { title: expanded.title } : {}),
    ...(expanded.rulebook ? { rulebook: expanded.rulebook } : {}),
    ...(expanded.part_of && expanded.part_of.length > 0 ? { part_of: expanded.part_of } : {}),
    project_id: projectId,
    domain: expanded.domain,
    ...(expanded.base_path ? { base_path: expanded.base_path } : {}),
    groups,
  };

  return doc;
}

// Catalog templates by file name. Earlier directories win, so callers list the repository
// before the bundled package and the selected language before the default one.
export function catalogTemplateFiles(directories: string[]): Map<string, string> {
  const files = new Map<string, string>();
  for (const directory of directories) {
    for (const file of readdirSync(directory).filter((entry) => /^dct-.+\.yaml$/.test(entry))) {
      if (!files.has(file)) files.set(file, join(directory, file));
    }
  }
  return files;
}

export type ScaffoldOutcome = {
  written: string[];
  skipped: string[];
  errors: string[];
  /** Files left as they are because the rewrite would remove these local_ids. */
  wouldDrop: { path: string; localIds: string[] }[];
  pending: PendingDeliverable[];
  /** Domains with a catalog file after this run, in template order. */
  domains: string[];
  /** Requested domains that have nothing to create at this size. */
  emptyDomains: string[];
};

export function runScaffold(opts: {
  catalogPath: string;
  templatesPath: string;
  size: ProjectSize;
  projectId: string | null;
  force: boolean;
  domains?: string[];
  variables?: ScaffoldVariables;
  resourceRoots?: SpecdojoResolutionRoots;
  /** Decide the outcome without writing anything. */
  dryRun?: boolean;
}): ScaffoldOutcome {
  const { catalogPath, templatesPath, size, force } = opts;
  const errors: string[] = [];
  const outcome: ScaffoldOutcome = {
    written: [],
    skipped: [],
    errors,
    wouldDrop: [],
    pending: [],
    domains: [],
    emptyDomains: [],
  };

  const projectId = opts.projectId ?? deriveProjectId(catalogPath);
  if (!projectId) {
    errors.push(
      `Cannot derive project_id from catalog_path: ${catalogPath}\n` +
        `Use --project-id <id> to specify it explicitly.`,
    );
    return outcome;
  }

  const templateFiles = catalogTemplateFiles(
    opts.resourceRoots
      ? specdojoLocalizedDirectoryPaths("docs/ja/specdojo/templates", opts.resourceRoots)
      : [templatesPath],
  );

  if (templateFiles.size === 0) {
    errors.push(`No dct-*.yaml template files found in: ${templatesPath}`);
    return outcome;
  }

  const loaded: LoadedTemplate[] = [];
  for (const [f, templatePath] of [...templateFiles].sort(([a], [b]) => a.localeCompare(b))) {
    try {
      const raw = readFileSync(templatePath, "utf8");
      const template = load(raw) as DctTemplateDoc;
      if (template?.status === "deprecated") continue;
      loaded.push({
        filename: f,
        template: expandTemplateValue(template, {
          ...(opts.variables ?? {}),
          PROJECT_ID: projectId,
        }),
        doc: scaffoldDoc(template, projectId, size, opts.variables),
      });
    } catch (err) {
      errors.push(`${templatePath}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  if (errors.length > 0) return outcome;

  const requestedDomains = [...new Set((opts.domains ?? []).map((d) => d.trim()).filter(Boolean))];
  const availableDomains = [...new Set(loaded.map(({ template }) => template.domain))].sort();
  const unknownDomains = requestedDomains.filter((domain) => !availableDomains.includes(domain));
  if (unknownDomains.length > 0) {
    errors.push(
      `Unknown --domain: ${unknownDomains.join(", ")}. Available: ${availableDomains.join(", ")}`,
    );
    return outcome;
  }

  const templateDependencies = new Map(
    loaded.flatMap(({ template }) =>
      flattenDeliverables(template.groups).map(
        (item) => [item.local_id, item.depends_on ?? []] as const,
      ),
    ),
  );
  // What the catalog holds after this run: files that stay on disk, and otherwise the entries of
  // the selected size (including domains that are not requested this time).
  const available = new Set<string>();
  const writes: { path: string; loaded: LoadedTemplate }[] = [];
  const unnamed: { loaded: LoadedTemplate; hasCatalogFile: boolean }[] = [];
  const kept = new Set(
    existsSync(catalogPath) ? readdirSync(catalogPath).filter(isDctCatalogFileName) : [],
  );

  for (const entry of loaded) {
    const { domain } = entry.template;
    const fileName = catalogFileNameFromTemplate(entry.filename);
    const path = join(catalogPath, fileName);
    const isSelected = requestedDomains.length === 0 || requestedDomains.includes(domain);
    const localIds = flattenDeliverables(entry.doc.groups).map((item) => item.local_id);
    const isEmpty = localIds.length === 0;
    const exists = kept.has(fileName);

    if (exists && isSelected && force && !isEmpty) {
      const dropped = readCatalogLocalIds(path).filter((id) => !localIds.includes(id));
      if (dropped.length > 0) outcome.wouldDrop.push({ path, localIds: dropped });
      else kept.delete(fileName);
    } else if (exists && isSelected) {
      outcome.skipped.push(path);
    }

    if (!kept.has(fileName)) {
      for (const id of localIds) available.add(id);
      if (isSelected && !isEmpty) writes.push({ path, loaded: entry });
      if (isSelected) unnamed.push({ loaded: entry, hasCatalogFile: !isEmpty });
    } else if (isSelected && readCatalogLocalIds(path).length === 0) {
      // Earlier versions wrote a file without entries when nothing had a name yet.
      unnamed.push({ loaded: entry, hasCatalogFile: true });
    }
    if (isSelected && (kept.has(fileName) || !isEmpty) && !outcome.domains.includes(domain)) {
      outcome.domains.push(domain);
    }
  }
  for (const fileName of kept) {
    for (const id of readCatalogLocalIds(join(catalogPath, fileName))) available.add(id);
  }

  const named = [...available].filter((id) => !templateDependencies.has(id));
  outcome.pending = unnamed.flatMap(({ loaded: { template }, hasCatalogFile }) =>
    collectUnnamed(template.groups, size)
      .filter((item) => !named.some((id) => matchesPattern(item.local_id, id)))
      .map((item) => ({
        localId: item.local_id,
        name: item.name,
        domain: template.domain,
        placeholders: [...item.local_id.matchAll(PLACEHOLDER_RE)].map((match) => match[1]),
        hasCatalogFile,
      })),
  );
  outcome.emptyDomains = requestedDomains.filter(
    (domain) =>
      !outcome.domains.includes(domain) &&
      !outcome.pending.some((pending) => pending.domain === domain),
  );

  for (const { path, loaded: entry } of writes) {
    try {
      dropUnavailableDependencies(entry.doc, available, templateDependencies);
      if (!opts.dryRun) {
        mkdirSync(catalogPath, { recursive: true });
        writeFileSync(path, dumpDctDoc(entry.doc), "utf8");
      }
      outcome.written.push(path);
    } catch (err) {
      errors.push(`${path}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return outcome;
}
