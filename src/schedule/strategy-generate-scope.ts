import { existsSync } from "node:fs";
import { relative, resolve } from "node:path";
import { collectResolvedDeliverables } from "../catalog/build.js";
import { resolveBasePath } from "../catalog/paths.js";
import type { DctDoc } from "../catalog/types.js";
import { collectCatalogFilesByDomain } from "../shared/catalog-files.js";
import { readYaml } from "../shared/fs.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { resolveTrackDomains } from "../register/track-domains.js";
import { scheduleTranslator } from "./messages/index.js";

export type StrategyCatalogRef = {
  id: string;
  /** Repository-root absolute path as required by sch-strategy.schema.yaml (leading slash). */
  path: string;
  /** Optional per-catalog deliverable selection. Omission keeps the legacy all-items behavior. */
  local_ids?: string[];
  domain: string;
  title?: string;
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toRepoAbsolute(absolutePath: string, repoRoot: string): string {
  return `/${relative(repoRoot, absolutePath).replace(/\\/g, "/")}`;
}

// ---- scope resolution ---------------------------------------------------------

// The catalog may be written in another language than the output, so every form is accepted
// regardless of `output_locale`.
// i18n-exempt: 書かれた題名を読み取る形で、画面にも文書にも出さない。
const CATALOG_TITLE_PATTERNS = [
  /^成果物カタログ（(.+)）$/,
  /^Deliverables? Catalog: (.+)$/i,
  /^Deliverables? Catalog \((.+)\)$/i,
];

// Artifact label shown in the timeline for gates and milestones. Catalog titles follow
// `成果物カタログ（<name>）`, or `Deliverables Catalog: <name>` / `Deliverables Catalog (<name>)`
// in English; anything else is left unset rather than guessed.
export function artifactNameFromCatalogTitle(title: string | undefined): string | undefined {
  for (const pattern of CATALOG_TITLE_PATTERNS) {
    const match = title?.match(pattern);
    if (match) return match[1];
  }
  return undefined;
}

export type ScopeResolution = {
  catalogs: StrategyCatalogRef[];
  source: "strategy" | "epic" | "timeline";
  warnings: string[];
  errors: string[];
};

// Resolves the catalogs a track covers. An existing strategy is authoritative (a human may have
// narrowed the scope on purpose); otherwise epic domains, then the legacy track plan decide what belongs
// to the track, and every catalog file of those domains (including physical splits) is included.
export function resolveTrackScopeCatalogs(opts: {
  repoRoot: string;
  catalogPath: string;
  timelinePath: string;
  registerPath?: string;
  track: string;
  existingStrategy?: Record<string, unknown> | null;
  locale?: OutputLocale;
}): ScopeResolution {
  const t = scheduleTranslator(opts.locale);
  const { repoRoot, catalogPath, track } = opts;
  const warnings: string[] = [];
  const errors: string[] = [];

  const byDomain = collectCatalogFilesByDomain(catalogPath);
  const refFor = (filePath: string, localIds?: string[]): StrategyCatalogRef | null => {
    const doc = readYaml(filePath) as DctDoc | null;
    if (!doc?.id || !doc.domain) {
      errors.push(t("scope.unreadableCatalog", { file: filePath }));
      return null;
    }
    return {
      id: doc.id,
      path: toRepoAbsolute(filePath, repoRoot),
      ...(localIds ? { local_ids: localIds } : {}),
      domain: doc.domain,
      ...(doc.title ? { title: doc.title } : {}),
    };
  };

  const resolved = resolveTrackDomains(opts);
  errors.push(...resolved.errors);
  const timelineCatalogs: StrategyCatalogRef[] = [];
  for (const domain of resolved.source === "strategy" ? [] : resolved.domains) {
    const files = byDomain.get(domain) ?? [];
    if (files.length === 0)
      warnings.push(t("scope.domainWithoutCatalog", { source: resolved.source, track, domain }));
    for (const filePath of files) {
      const ref = refFor(filePath);
      if (ref) timelineCatalogs.push(ref);
    }
  }

  const existingScope = isRecord(opts.existingStrategy?.scope)
    ? opts.existingStrategy.scope
    : undefined;
  const existingCatalogs = Array.isArray(existingScope?.catalogs) ? existingScope.catalogs : [];
  if (Array.isArray(existingScope?.catalogs)) {
    const catalogs: StrategyCatalogRef[] = [];
    for (const entry of existingCatalogs) {
      if (!isRecord(entry) || typeof entry.path !== "string") continue;
      let localIds: string[] | undefined;
      if (entry.local_ids !== undefined) {
        if (
          !Array.isArray(entry.local_ids) ||
          entry.local_ids.length === 0 ||
          entry.local_ids.some((localId) => typeof localId !== "string" || localId.length === 0)
        ) {
          errors.push(t("scope.invalidLocalIds", { path: entry.path }));
        } else {
          localIds = entry.local_ids as string[];
        }
      }
      const filePath = resolve(repoRoot, entry.path.replace(/^\//, ""));
      if (!existsSync(filePath)) {
        errors.push(t("scope.catalogNotFound", { path: entry.path }));
        continue;
      }
      const ref = refFor(filePath, localIds);
      if (ref) catalogs.push(ref);
    }
    return { catalogs, source: "strategy", warnings, errors };
  }

  if (timelineCatalogs.length === 0) {
    errors.push(t("scope.unresolved", { track }));
  }
  return { catalogs: timelineCatalogs, source: resolved.source, warnings, errors };
}

export type CatalogDeliverable = {
  local_id: string;
  catalog_id: string;
  depends_on: string[];
};

// Deliverables of the scoped catalogs, in catalog order. `include_kinds` mirrors the strategy
// scope (work by default).
export function collectScopeDeliverables(opts: {
  repoRoot: string;
  catalogs: StrategyCatalogRef[];
  includeKinds: string[];
  locale?: OutputLocale;
}): { deliverables: CatalogDeliverable[]; errors: string[] } {
  const t = scheduleTranslator(opts.locale);
  const errors: string[] = [];
  const deliverables: CatalogDeliverable[] = [];
  for (const catalog of opts.catalogs) {
    const filePath = resolve(opts.repoRoot, catalog.path.replace(/^\//, ""));
    const doc = readYaml(filePath) as DctDoc | null;
    if (!doc?.groups) {
      errors.push(t("scope.noGroups", { path: catalog.path }));
      continue;
    }
    const collected: Array<{ item: { local_id: string; kind: string; depends_on?: string[] } }> =
      [];
    collectResolvedDeliverables(doc.groups, resolveBasePath("", doc.base_path), collected as never);
    const catalogLocalIds = new Set(collected.map(({ item }) => item.local_id));
    for (const localId of catalog.local_ids ?? []) {
      if (!catalogLocalIds.has(localId)) {
        errors.push(t("scope.unknownLocalId", { catalogId: catalog.id, localId }));
      }
    }
    const selectedLocalIds = catalog.local_ids ? new Set(catalog.local_ids) : null;
    for (const { item } of collected) {
      if (!opts.includeKinds.includes(item.kind)) continue;
      if (selectedLocalIds && !selectedLocalIds.has(item.local_id)) continue;
      deliverables.push({
        local_id: item.local_id,
        catalog_id: catalog.id,
        depends_on: item.depends_on ?? [],
      });
    }
  }
  return { deliverables, errors };
}

// ---- owner resolution ---------------------------------------------------------

export type OwnerResolution = {
  owners: Map<string, string>;
  errors: string[];
  warnings: string[];
};

// Owner derivation rule, in priority order:
//   1. explicit --owner <local_id>=<ROLE>
//   2. the owner already recorded in the existing strategy's owner_rules
//   3. --default-owner <ROLE>
// `done_criteria.roles` is deliberately not consulted: those are review viewpoints, not the
// role that performs the work. When no rule applies, generation stops instead of guessing.
export function resolveDeliverableOwners(opts: {
  localIds: string[];
  overrides: Map<string, string>;
  previous: Map<string, string>;
  defaultOwner?: string;
  knownRoles?: Set<string>;
  locale?: OutputLocale;
}): OwnerResolution {
  const t = scheduleTranslator(opts.locale);
  const owners = new Map<string, string>();
  const errors: string[] = [];
  const warnings: string[] = [];
  const unresolved: string[] = [];

  for (const localId of opts.localIds) {
    const owner = opts.overrides.get(localId) ?? opts.previous.get(localId) ?? opts.defaultOwner;
    if (!owner) {
      unresolved.push(localId);
      continue;
    }
    if (opts.knownRoles && opts.knownRoles.size > 0 && !opts.knownRoles.has(owner)) {
      errors.push(t("owner.unknownRole", { owner, localId }));
      continue;
    }
    owners.set(localId, owner);
  }

  for (const localId of opts.overrides.keys()) {
    if (opts.localIds.includes(localId)) continue;
    warnings.push(t("owner.outsideScope", { localId }));
  }

  if (unresolved.length > 0) {
    errors.push(t("owner.undetermined", { localIds: unresolved.join(", ") }));
  }

  return { owners, errors, warnings };
}

export function loadKnownRoles(repoRoot: string, rolesPath: string | undefined): Set<string> {
  if (!rolesPath) return new Set();
  const filePath = resolve(repoRoot, rolesPath);
  if (!existsSync(filePath)) return new Set();
  const doc = readYaml(filePath);
  if (!isRecord(doc) || !Array.isArray(doc.roles)) return new Set();
  const codes = doc.roles
    .map((role) => (isRecord(role) && typeof role.code === "string" ? role.code : ""))
    .filter(Boolean);
  return new Set(codes);
}
