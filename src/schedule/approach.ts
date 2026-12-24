// Deterministic approach selection for schedule strategy generation. Task intent is declared in
// sch-strategy-<track>.yaml; deliverable/Kata facts and stored grades are read on every run.

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { load } from "../shared/yaml.js";
import { collectResolvedDeliverables, type ResolvedDeliverable } from "../catalog/build.js";
import { resolveBasePath } from "../catalog/paths.js";
import type { DctDoc, DctKind } from "../catalog/types.js";
import { readYaml } from "../shared/fs.js";
import { readSpecdojoNamespace } from "../docs/frontmatter-namespace.js";
import { validateGradedMarkdown } from "../grade/grade.js";
import { readGradeResultForDocument, validateGradeResult } from "../grade/result.js";
import { KATA_MISSING, loadRulebookRefs, resolveKataRefs, type KataRefs } from "../kata/kata.js";
import type { Approach } from "../shared/agent-types.js";
import { isRepoQualifiedPath } from "../shared/catalog-paths.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { isBundledPackagePath } from "../shared/package-paths.js";
import { repoResolverContextForProject, resolveCatalogFilePath } from "../shared/repo-resolver.js";
import { scheduleTranslator } from "./messages/index.js";

export type KataKindKey = keyof KataRefs;
export const KATA_KINDS: readonly KataKindKey[] = ["rulebook", "recipe", "sample", "template"];

export type TaskIntent =
  | "author-deliverable"
  | "draft-with-context"
  | "bootstrap-kata-set"
  | "reflect-implementation"
  | "deduplicate-across-deliverables"
  | "improve-kata"
  | "confirm-deliverable"
  | "confirm-with-kata-set";

export type ApproachRule = {
  local_ids: string[];
  intent: TaskIntent;
  kata_target?: KataKindKey;
  bootstrap_scope?: KataKindKey[];
};

export type StrategyScope = {
  strategyId: string;
  track: string;
  projectId: string;
  catalogs: Array<{ id: string; path: string; local_ids?: string[] }>;
  includeKinds: DctKind[];
};

type GradeFact = { verdict: "pass" | "needs-work" | "fail" };
type KataDeclaration =
  "declared" | "conventional" | "none" | "undecided" | "not-needed" | "unresolved";
type KataFact = {
  declaration: KataDeclaration;
  exists: boolean;
  broken_reference: boolean;
  /** npm package から解決された配布物の Kata（eject していないもの）。 */
  bundled: boolean;
  grade?: GradeFact;
};
type DeliverableFacts = {
  deliverableExists: boolean;
  resolvedEvidenceCount: number;
  kata: Record<KataKindKey, KataFact>;
};
type EffectiveUsability = "usable" | "unusable" | "unknown" | "absent" | "not-needed";
type RecommendedApproach = Approach | "undecided";

export type StrategyDeliverableApproach = {
  local_id: string;
  catalog_id: string;
  approach: Approach;
  not_needed_kata?: KataKindKey[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function resolveFactFilePath(
  repoRoot: string,
  projectId: string,
  targetPath: string,
): string | undefined {
  if (!isRepoQualifiedPath(targetPath)) return resolve(repoRoot, targetPath);
  try {
    return resolveCatalogFilePath(
      repoResolverContextForProject(repoRoot, projectId || undefined),
      targetPath,
    );
  } catch {
    return undefined;
  }
}

function readGrade(repoRoot: string, relPath: string, projectId: string): GradeFact | undefined {
  const filePath = resolveFactFilePath(repoRoot, projectId, relPath);
  if (!filePath || !existsSync(filePath)) return undefined;
  try {
    const content = readFileSync(filePath, "utf8");
    const stored = readGradeResultForDocument({
      documentPath: filePath,
      project: projectId,
      rootDir: repoRoot,
    });
    if (stored) {
      if (validateGradeResult(stored, content, relPath, "kata").length > 0) return undefined;
      return { verdict: stored.verdict };
    }
    let metadata: Record<string, unknown>;
    if (relPath.endsWith(".md")) {
      if (validateGradedMarkdown(content, relPath).length > 0) return undefined;
      metadata = readSpecdojoNamespace(content);
    } else {
      const parsed = relPath.endsWith(".json") ? JSON.parse(content) : load(content);
      if (!isRecord(parsed)) return undefined;
      metadata = isRecord(parsed.specdojo) ? parsed.specdojo : parsed;
    }
    const grade = metadata.grade;
    if (
      !isRecord(grade) ||
      (grade.verdict !== "pass" && grade.verdict !== "needs-work" && grade.verdict !== "fail")
    ) {
      return undefined;
    }
    return { verdict: grade.verdict };
  } catch {
    return undefined;
  }
}

function kataFact(
  repoRoot: string,
  projectId: string,
  kind: KataKindKey,
  rulebookId: string | undefined,
  refs: KataRefs,
  declaredId: string | undefined,
): KataFact {
  const refPath = refs[kind];
  const path = refPath === KATA_MISSING ? undefined : refPath;
  const declared = kind === "rulebook" ? rulebookId : declaredId;
  let declaration: KataDeclaration;
  if (declared === "not-needed") declaration = "not-needed";
  else if (declared === "undecided") declaration = "undecided";
  else if (declared === "none") declaration = "none";
  else if (declared) declaration = "declared";
  else if (path) declaration = "conventional";
  else declaration = "unresolved";
  const resolvedPath = path ? resolveFactFilePath(repoRoot, projectId, path) : undefined;
  const exists = resolvedPath ? existsSync(resolvedPath) : false;
  const grade = path && exists ? readGrade(repoRoot, path, projectId) : undefined;
  return {
    declaration,
    exists,
    broken_reference: declaration === "declared" && !exists,
    bundled: !!path && exists && !isRepoQualifiedPath(path) && isBundledPackagePath(repoRoot, path),
    ...(grade ? { grade } : {}),
  };
}

export function collectApproachFacts(opts: { repoRoot: string; scope: StrategyScope }): {
  deliverables: Array<{ local_id: string; catalog_id: string; facts: DeliverableFacts }>;
  errors: string[];
  warnings: string[];
} {
  const deliverables: Array<{ local_id: string; catalog_id: string; facts: DeliverableFacts }> = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const seen = new Set<string>();
  for (const catalogRef of opts.scope.catalogs) {
    const catalogPath = resolve(opts.repoRoot, catalogRef.path.replace(/^\//, ""));
    if (!existsSync(catalogPath)) {
      errors.push(`Catalog not found: ${catalogRef.path}`);
      continue;
    }
    const doc = readYaml(catalogPath) as DctDoc | null;
    if (!doc?.groups) {
      errors.push(`${catalogRef.path}: missing groups field`);
      continue;
    }
    const collected: ResolvedDeliverable[] = [];
    collectResolvedDeliverables(doc.groups, resolveBasePath("", doc.base_path), collected);
    const selectedLocalIds = catalogRef.local_ids ? new Set(catalogRef.local_ids) : null;
    for (const { item, resolvedPath } of collected) {
      if (!opts.scope.includeKinds.includes(item.kind)) continue;
      if (selectedLocalIds && !selectedLocalIds.has(item.local_id)) continue;
      if (seen.has(item.local_id)) {
        warnings.push(`Duplicate local_id in scope (kept first): ${item.local_id}`);
        continue;
      }
      seen.add(item.local_id);
      const kataRoots = { repositoryRoot: opts.repoRoot, projectId: opts.scope.projectId };
      const refs = resolveKataRefs(item.rulebook, item.kind, kataRoots);
      const declared =
        item.rulebook && !["none", "undecided", "not-needed"].includes(item.rulebook)
          ? loadRulebookRefs(item.rulebook, kataRoots)
          : {};
      const derived =
        item.kind === "generated"
          ? "not-needed"
          : item.rulebook === "undecided" || item.rulebook === "not-needed"
            ? item.rulebook
            : undefined;
      const kata = {
        rulebook: kataFact(
          opts.repoRoot,
          opts.scope.projectId,
          "rulebook",
          item.kind === "generated" ? "not-needed" : item.rulebook,
          refs,
          undefined,
        ),
        recipe: kataFact(
          opts.repoRoot,
          opts.scope.projectId,
          "recipe",
          item.rulebook,
          refs,
          derived ?? declared.recipe,
        ),
        sample: kataFact(
          opts.repoRoot,
          opts.scope.projectId,
          "sample",
          item.rulebook,
          refs,
          derived ?? (Array.isArray(declared.sample) ? declared.sample[0] : declared.sample),
        ),
        template: kataFact(
          opts.repoRoot,
          opts.scope.projectId,
          "template",
          item.rulebook,
          refs,
          derived ?? declared.template,
        ),
      };
      const deliverableFsPath = item.path
        ? resolveFactFilePath(opts.repoRoot, opts.scope.projectId, resolvedPath)
        : undefined;
      deliverables.push({
        local_id: item.local_id,
        catalog_id: catalogRef.id,
        facts: {
          deliverableExists: !!deliverableFsPath && existsSync(deliverableFsPath),
          resolvedEvidenceCount: (item.evidence_refs ?? []).filter((evidence) => {
            const cleaned = evidence.path.replace(/^\//, "");
            const fsPath = resolveFactFilePath(opts.repoRoot, opts.scope.projectId, cleaned);
            return !!fsPath && existsSync(fsPath);
          }).length,
          kata,
        },
      });
    }
  }
  deliverables.sort((left, right) => left.local_id.localeCompare(right.local_id));
  return { deliverables, errors, warnings };
}

const MAINTENANCE_APPROACH: Record<KataKindKey, Approach> = {
  rulebook: "rulebook-maintenance",
  recipe: "recipe-maintenance",
  sample: "sample-maintenance",
  template: "template-maintenance",
};

export function resolveRecommendedApproach(input: {
  intent: TaskIntent;
  usability: Record<KataKindKey, EffectiveUsability>;
  deliverableExists: boolean;
  resolvedEvidenceCount: number;
  kataTarget?: KataKindKey;
  bootstrapScope?: KataKindKey[];
  locale?: OutputLocale;
}): { approach: RecommendedApproach; reasons: string[] } {
  const t = scheduleTranslator(input.locale);
  switch (input.intent) {
    case "improve-kata":
      if (!input.kataTarget)
        return { approach: "undecided", reasons: [t("approach.improveNeedsTarget")] };
      if (input.usability[input.kataTarget] === "not-needed")
        return {
          approach: "undecided",
          reasons: [t("approach.kataNotNeeded", { kind: input.kataTarget })],
        };
      return {
        approach: MAINTENANCE_APPROACH[input.kataTarget],
        reasons: [t("approach.improveKata", { kind: input.kataTarget })],
      };
    case "confirm-deliverable":
      return { approach: "finalize", reasons: [t("approach.confirmDeliverable")] };
    case "confirm-with-kata-set":
      return input.bootstrapScope?.length
        ? { approach: "bootstrap-finalize", reasons: [t("approach.confirmWithKata")] }
        : { approach: "undecided", reasons: [t("approach.confirmNeedsScope")] };
    case "deduplicate-across-deliverables":
      return { approach: "cross-deliverable-dedup", reasons: [t("approach.deduplicate")] };
    case "reflect-implementation":
      return input.resolvedEvidenceCount > 0
        ? { approach: "retrofit", reasons: [t("approach.reflectEvidence")] }
        : { approach: "undecided", reasons: [t("approach.noEvidence")] };
    case "bootstrap-kata-set": {
      const scope = input.bootstrapScope ?? [];
      if (scope.length === 0)
        return { approach: "undecided", reasons: [t("approach.bootstrapNeedsScope")] };
      if (scope.some((kind) => input.usability[kind] === "not-needed"))
        return { approach: "undecided", reasons: [t("approach.scopeHasNotNeeded")] };
      if (scope.every((kind) => input.usability[kind] === "usable"))
        return { approach: "undecided", reasons: [t("approach.scopeAllUsable")] };
      return {
        approach: "bootstrap",
        reasons: [t("approach.bootstrapKata", { exists: String(input.deliverableExists) })],
      };
    }
    case "draft-with-context":
    case "author-deliverable": {
      const required = KATA_KINDS.filter((kind) => input.usability[kind] !== "not-needed");
      const unknown = required.filter((kind) => input.usability[kind] === "unknown");
      if (unknown.length)
        return {
          approach: "undecided",
          reasons: [t("approach.ungradedKata", { kinds: unknown.join(", ") })],
        };
      if (input.intent === "draft-with-context") {
        return required.every((kind) => input.usability[kind] === "usable")
          ? { approach: "draft", reasons: [t("approach.draftWithContext")] }
          : { approach: "undecided", reasons: [t("approach.contextNeedsKata")] };
      }
      if (required.every((kind) => input.usability[kind] === "usable"))
        return { approach: "fully-guided", reasons: [t("approach.allKataUsable")] };
      if (input.usability.recipe === "usable")
        return { approach: "recipe-guided", reasons: [t("approach.recipeUsable")] };
      return { approach: "freeform", reasons: [t("approach.noUsableRecipe")] };
    }
  }
}

// grade の記録が無い配布物の Kata は、版とともに検証済みのものとして usable とみなす。
// eject した Kata と project が書いた Kata は、これまでどおり grade を求める。
function isAssumedUsableBundledKata(fact: KataFact): boolean {
  return fact.declaration !== "not-needed" && fact.exists && fact.bundled && !fact.grade;
}

function usability(fact: KataFact): EffectiveUsability {
  if (fact.declaration === "not-needed") return "not-needed";
  if (!fact.exists) return "absent";
  if (isAssumedUsableBundledKata(fact)) return "usable";
  if (!fact.grade) return "unknown";
  return fact.grade.verdict === "pass" ? "usable" : "unusable";
}

export function deriveApproaches(opts: {
  facts: ReturnType<typeof collectApproachFacts>["deliverables"];
  rules: ApproachRule[];
  locale?: OutputLocale;
}): { deliverables: StrategyDeliverableApproach[]; errors: string[]; warnings: string[] } {
  const t = scheduleTranslator(opts.locale);
  const errors: string[] = [];
  const warnings: string[] = [];
  const byId = new Map(opts.facts.map((item) => [item.local_id, item]));
  const ruleById = new Map<string, ApproachRule>();
  for (const rule of opts.rules) {
    for (const localId of rule.local_ids) {
      if (!byId.has(localId)) errors.push(t("approach.ruleOutsideScope", { localId }));
      if (ruleById.has(localId)) errors.push(t("approach.duplicateRule", { localId }));
      ruleById.set(localId, rule);
    }
  }
  const deliverables: StrategyDeliverableApproach[] = [];
  for (const item of opts.facts) {
    const rule = ruleById.get(item.local_id);
    if (!rule) {
      errors.push(t("approach.missingIntent", { localId: item.local_id }));
      continue;
    }
    for (const kind of KATA_KINDS) {
      const fact = item.facts.kata[kind];
      if (fact.broken_reference)
        errors.push(t("approach.brokenReference", { localId: item.local_id, kind }));
    }
    const decision = resolveRecommendedApproach({
      intent: rule.intent,
      usability: Object.fromEntries(
        KATA_KINDS.map((kind) => [kind, usability(item.facts.kata[kind])]),
      ) as Record<KataKindKey, EffectiveUsability>,
      deliverableExists: item.facts.deliverableExists,
      resolvedEvidenceCount: item.facts.resolvedEvidenceCount,
      ...(rule.kata_target ? { kataTarget: rule.kata_target } : {}),
      ...(rule.bootstrap_scope ? { bootstrapScope: rule.bootstrap_scope } : {}),
      locale: opts.locale,
    });
    const assumedUsable = KATA_KINDS.filter((kind) =>
      isAssumedUsableBundledKata(item.facts.kata[kind]),
    );
    const reasons = assumedUsable.length
      ? [...decision.reasons, t("approach.assumedUsable", { kinds: assumedUsable.join(", ") })]
      : decision.reasons;
    if (decision.approach === "undecided") {
      errors.push(
        t("approach.undecided", { localId: item.local_id, reasons: reasons.join(" / ") }),
      );
      continue;
    }
    if (assumedUsable.length) {
      warnings.push(`${item.local_id}: approach ${decision.approach} (${reasons.join(" / ")})`);
    }
    deliverables.push({
      local_id: item.local_id,
      catalog_id: item.catalog_id,
      approach: decision.approach,
      not_needed_kata: KATA_KINDS.filter(
        (kind) => item.facts.kata[kind].declaration === "not-needed",
      ),
    });
  }
  return { deliverables, errors, warnings };
}
