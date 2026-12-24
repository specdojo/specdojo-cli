// Deterministic DCT generator: turns an agent-authored dct-plan-<domain>.yaml plus the domain's
// DCT template(s) into dct-<domain>.yaml (or the dct-<domain>-<part>.yaml files of a physically
// split domain). The agent decides which instances exist and what the placeholders mean; every
// structural rule (min_size, placeholder expansion, part_of, domain, base_path, physical split,
// section order) is reused from the catalog scaffold implementation so no second expansion
// implementation exists.

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import type { OutputLocale } from "../shared/output-locale.js";
import { load } from "../shared/yaml.js";
import { catalogTranslator, type CatalogTranslator } from "./messages/index.js";
import { collectCatalogLocalIds, validateDctDoc } from "./build.js";
import {
  collectTemplateEntries,
  diffPlanText,
  loadTemplatesForDomain,
  planFileName,
  validateDctPlan,
  type DctPlan,
  type DctPlanDeliverable,
  type LoadedTemplateForDomain,
} from "./plan.js";
import {
  catalogFileNameFromTemplate,
  dumpDctDoc,
  scaffoldDoc,
  type PlannedInstance,
  type ProjectSize,
  type ScaffoldPlanOverlay,
  type ScaffoldVariables,
} from "./scaffold.js";
import type { DctDeliverableItem, DctDoc, DctSection, DctTemplateDoc } from "./types.js";

export type GeneratedCatalogFile = {
  /** Absolute output path. */
  path: string;
  fileName: string;
  doc: DctDoc;
  content: string;
};

export type CatalogWriteOutcome = {
  path: string;
  written: boolean;
  /** Set when the write was suppressed instead of performed. */
  skippedReason?: "exists" | "dry-run" | "unchanged";
  diff: string[];
};

export type GenerateCatalogResult = {
  files: GeneratedCatalogFile[];
  errors: string[];
  warnings: string[];
};

function newOverlay(): ScaffoldPlanOverlay {
  return {
    instances: new Map(),
    excluded: new Set(),
    applied: new Set(),
    unresolved: [],
  };
}

function variablesFor(plan: DctPlan, deliverable: DctPlanDeliverable): ScaffoldVariables {
  const variables: ScaffoldVariables = {};
  for (const variable of plan.variables ?? []) variables[variable.name] = variable.value;
  for (const variable of deliverable.variables ?? []) variables[variable.name] = variable.value;
  return variables;
}

// A single synthetic template used for plan validation. A physically split domain has one
// template per part, but the plan references template entries by local_id only, so validation
// works against the union of every part.
function mergeTemplates(templates: LoadedTemplateForDomain[]): DctTemplateDoc {
  const first = templates[0].template;
  const groups: DctSection[] = templates.flatMap(({ template }) => template.groups ?? []);
  return { ...first, groups };
}

function collectDocLocalIds(doc: DctDoc): string[] {
  const ids: string[] = [];
  const walk = (sections: DctSection[]): void => {
    for (const section of sections) {
      for (const item of section.deliverables ?? []) ids.push(item.local_id);
      if (section.groups) walk(section.groups);
    }
  };
  walk(doc.groups);
  return ids;
}

// Blocking conditions that must stop generation before anything is written. A plan is an agent
// judgment, so an unanswered question or a low-confidence instance is a reason to stop rather
// than to emit a partially guessed catalog.
function collectPlanBlockers(plan: DctPlan, t: CatalogTranslator): string[] {
  const errors: string[] = [];
  const planFile = planFileName(plan.domain);
  if (plan.deliverables.length === 0) {
    errors.push(t("generate.noDeliverables", { plan: planFile }));
  }
  for (const { topic, question, blocking, next_action: nextAction } of plan.open_questions) {
    if (!blocking) continue;
    errors.push(
      t("generate.blockingQuestion", { plan: planFile, topic, question }) +
        (nextAction ? ` / next: ${nextAction}` : ""),
    );
  }
  return errors;
}

// Generates the catalog document(s) for one plan. Nothing is written here: the caller inspects
// `errors` first so a plan that fails any check leaves the working tree untouched.
export function generateCatalogsFromPlan(opts: {
  catalogPath: string;
  templatesPath: string;
  repoRoot: string;
  projectId: string;
  size: ProjectSize;
  plan: DctPlan;
  repoContext?: Parameters<typeof validateDctDoc>[4];
  locale?: OutputLocale;
}): GenerateCatalogResult {
  const { catalogPath, templatesPath, repoRoot, projectId, size, plan, repoContext } = opts;
  const t = catalogTranslator(opts.locale);
  const errors: string[] = [...collectPlanBlockers(plan, t)];
  const warnings: string[] = [];

  const templates = loadTemplatesForDomain(templatesPath, plan.domain, repoRoot);
  if (templates.length === 0) {
    errors.push(`No DCT template found for domain '${plan.domain}' in ${templatesPath}.`);
    return { files: [], errors, warnings };
  }

  // Template entry -> owning template file. A duplicated local_id across parts would make the
  // output file ambiguous, so it is an error rather than a first-match win.
  const entryOwner = new Map<string, { template: LoadedTemplateForDomain; file: string }>();
  for (const loaded of templates) {
    const entries: Map<string, DctDeliverableItem> = collectTemplateEntries(
      loaded.template.groups ?? [],
    );
    for (const localId of entries.keys()) {
      const previous = entryOwner.get(localId);
      if (previous) {
        errors.push(
          t("generate.duplicateTemplateEntry", {
            id: localId,
            first: previous.file,
            second: loaded.file,
          }),
        );
        continue;
      }
      entryOwner.set(localId, { template: loaded, file: loaded.file });
    }
  }

  const planValidation = validateDctPlan(plan, {
    template: mergeTemplates(templates),
    knownLocalIds: collectCatalogLocalIds(catalogPath),
  });
  errors.push(...planValidation.errors);
  warnings.push(...planValidation.warnings);

  // Overlay per template file, keeping the plan order inside each template entry.
  const overlays = new Map<string, ScaffoldPlanOverlay>();
  for (const loaded of templates) overlays.set(loaded.file, newOverlay());

  for (const deliverable of plan.deliverables) {
    const owner = entryOwner.get(deliverable.template_local_id);
    if (!owner) {
      errors.push(
        t("generate.unknownTemplateEntry", {
          localId: deliverable.local_id,
          id: deliverable.template_local_id,
          domain: plan.domain,
        }),
      );
      continue;
    }
    const templateEntry = collectTemplateEntries(owner.template.template.groups ?? []).get(
      deliverable.template_local_id,
    );
    if (templateEntry && templateEntry.kind !== deliverable.kind) {
      errors.push(
        t("generate.kindMismatch", {
          localId: deliverable.local_id,
          kind: deliverable.kind,
          id: deliverable.template_local_id,
          templateKind: templateEntry.kind,
        }),
      );
      continue;
    }
    const overlay = overlays.get(owner.file)!;
    const instances = overlay.instances.get(deliverable.template_local_id) ?? [];
    const instance: PlannedInstance = {
      local_id: deliverable.local_id,
      name: deliverable.name,
      kind: deliverable.kind,
      variables: variablesFor(plan, deliverable),
      ...(deliverable.depends_on ? { depends_on: deliverable.depends_on } : {}),
      ...(deliverable.overview ? { overview: deliverable.overview } : {}),
    };
    instances.push(instance);
    overlay.instances.set(deliverable.template_local_id, instances);
  }

  // Exclusions bound to a template entry drop that entry from the generated catalog. Exclusions
  // without a template entry are documentation of rejected candidates only.
  for (const exclusion of plan.exclusions) {
    if (!exclusion.template_local_id) continue;
    const owner = entryOwner.get(exclusion.template_local_id);
    if (!owner) {
      warnings.push(t("generate.unknownExclusion", { id: exclusion.template_local_id }));
      continue;
    }
    overlays.get(owner.file)!.excluded.add(exclusion.template_local_id);
  }

  const files: GeneratedCatalogFile[] = [];
  for (const loaded of templates) {
    const overlay = overlays.get(loaded.file)!;
    const doc = scaffoldDoc(loaded.template, projectId, size, {}, overlay);
    for (const unresolved of overlay.unresolved) {
      errors.push(t("generate.unresolvedPlaceholder", { file: loaded.file, ...unresolved }));
    }
    if (doc.groups.length === 0) {
      warnings.push(t("generate.nothingToWrite", { file: loaded.file }));
      continue;
    }
    const fileName = catalogFileNameFromTemplate(loaded.file);
    files.push({
      path: join(catalogPath, fileName),
      fileName,
      doc,
      content: dumpDctDoc(doc),
    });
  }

  const applied = new Set<string>();
  for (const overlay of overlays.values()) {
    for (const localId of overlay.applied) applied.add(localId);
  }
  const dropped = plan.deliverables.filter(
    (deliverable) =>
      entryOwner.has(deliverable.template_local_id) && !applied.has(deliverable.template_local_id),
  );
  for (const deliverable of dropped) {
    errors.push(
      t("generate.instanceDropped", {
        localId: deliverable.local_id,
        id: deliverable.template_local_id,
      }),
    );
  }

  // Cross-file checks: the generated documents must not collide with each other or with the
  // catalogs of other domains that stay in place.
  const generatedFileNames = new Set(files.map((file) => file.fileName));
  const otherDomainLocalIds = collectCatalogLocalIdsExcept(catalogPath, generatedFileNames);
  const seen = new Map<string, string>();
  const plannedLocalIds = new Set(plan.deliverables.map((deliverable) => deliverable.local_id));
  const decidedEntries = new Set(
    [...plan.deliverables, ...plan.exclusions].map((entry) => entry.template_local_id),
  );
  for (const file of files) {
    const generatedLocalIds = collectDocLocalIds(file.doc);
    // The size may not select an entry that the current catalog holds. Dropping it is a decision,
    // so it has to be in the plan.
    const current = existsSync(file.path) ? collectDocLocalIdsFromFile(file.path) : [];
    for (const localId of current) {
      if (generatedLocalIds.includes(localId) || decidedEntries.has(localId)) continue;
      if (entryOwner.has(localId)) {
        errors.push(t("generate.undecidedEntry", { file: file.fileName, id: localId }));
      }
    }
    for (const localId of generatedLocalIds) {
      const previous = seen.get(localId);
      if (previous) {
        errors.push(
          t("generate.duplicateLocalId", { id: localId, first: previous, second: file.fileName }),
        );
        continue;
      }
      seen.set(localId, file.fileName);
      if (!plannedLocalIds.has(localId)) {
        errors.push(t("generate.undecidedEntry", { file: file.fileName, id: localId }));
      }
      if (otherDomainLocalIds.has(localId)) {
        errors.push(t("generate.localIdInOtherDomain", { id: localId }));
      }
    }
  }

  const knownLocalIds = new Set([...otherDomainLocalIds, ...seen.keys()]);
  for (const file of files) {
    const result = validateDctDoc(
      file.doc,
      file.path,
      knownLocalIds,
      repoRoot,
      repoContext,
      undefined,
      opts.locale,
    );
    errors.push(...result.errors);
    warnings.push(...result.warnings);
  }

  return { files, errors, warnings };
}

// local_ids declared by the catalogs that are not regenerated by this run.
function collectCatalogLocalIdsExcept(catalogPath: string, skip: Set<string>): Set<string> {
  if (!existsSync(catalogPath)) return new Set();
  const all = collectCatalogLocalIds(catalogPath);
  if (skip.size === 0) return all;
  const skipped = new Set<string>();
  for (const fileName of skip) {
    const filePath = join(catalogPath, fileName);
    if (!existsSync(filePath)) continue;
    for (const localId of collectDocLocalIdsFromFile(filePath)) skipped.add(localId);
  }
  return new Set([...all].filter((localId) => !skipped.has(localId)));
}

function collectDocLocalIdsFromFile(filePath: string): string[] {
  let doc: DctDoc | null = null;
  try {
    doc = load(readFileSync(filePath, "utf8")) as DctDoc;
  } catch {
    return [];
  }
  return doc && Array.isArray(doc.groups) ? collectDocLocalIds(doc) : [];
}

// Writes the generated catalogs. Existing files are protected: without `force` the write is
// skipped and the diff is returned for review. Nothing is written when any file is blocked, so
// a domain never ends up half regenerated.
export function writeGeneratedCatalogs(opts: {
  catalogPath: string;
  files: GeneratedCatalogFile[];
  force: boolean;
  dryRun: boolean;
}): CatalogWriteOutcome[] {
  const { catalogPath, files, force, dryRun } = opts;
  const outcomes: CatalogWriteOutcome[] = [];

  const planned = files.map((file) => {
    const exists = existsSync(file.path);
    const current = exists ? readFileSync(file.path, "utf8") : "";
    const diff = diffPlanText(current, file.content);
    const unchanged = exists && diff.length === 0;
    const blocked = exists && !unchanged && !force;
    return { file, exists, diff, unchanged, blocked };
  });

  const anyBlocked = planned.some((entry) => entry.blocked);

  const writable = !dryRun && !anyBlocked ? planned.filter((entry) => !entry.unchanged) : [];
  let stagingDir: string | null = null;
  const staged = new Map<string, string>();

  try {
    if (writable.length > 0) {
      mkdirSync(catalogPath, { recursive: true });
      stagingDir = mkdtempSync(join(catalogPath, ".specdojo-catalog-generate-"));
      for (const entry of writable) {
        const temporaryPath = join(stagingDir, entry.file.fileName);
        writeFileSync(temporaryPath, entry.file.content, "utf8");
        staged.set(entry.file.path, temporaryPath);
      }
    }
    for (const entry of planned) {
      if (entry.unchanged) {
        outcomes.push({
          path: entry.file.path,
          written: false,
          skippedReason: "unchanged",
          diff: [],
        });
        continue;
      }
      if (entry.blocked) {
        outcomes.push({
          path: entry.file.path,
          written: false,
          skippedReason: "exists",
          diff: entry.diff,
        });
        continue;
      }
      if (dryRun || anyBlocked) {
        outcomes.push({
          path: entry.file.path,
          written: false,
          skippedReason: dryRun ? "dry-run" : "exists",
          diff: entry.diff,
        });
        continue;
      }
      const temporaryPath = staged.get(entry.file.path);
      if (!temporaryPath) {
        throw new Error(`internal error: staged catalog is missing for ${entry.file.path}`);
      }
      renameSync(temporaryPath, entry.file.path);
      outcomes.push({ path: entry.file.path, written: true, diff: entry.diff });
    }
  } finally {
    if (stagingDir) rmSync(stagingDir, { recursive: true, force: true });
  }

  return outcomes;
}
