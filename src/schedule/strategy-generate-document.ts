import type { Approach } from "../shared/agent-types.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { compareInFixedLocale } from "../shared/text.js";
import type { ApproachRule } from "./approach.js";
import { inEveryLocale, scheduleTranslator } from "./messages/index.js";
import {
  AUTHOR_PHASE_SETS,
  PHASE_SET_ORDER,
  profileFor,
  renderPhase,
  STRATEGY_PHASE_SETS,
} from "./strategy-profiles.js";
import {
  artifactNameFromCatalogTitle,
  type StrategyCatalogRef,
} from "./strategy-generate-scope.js";

export type StrategyDeliverable = {
  local_id: string;
  catalog_id: string;
  approach: Approach;
  not_needed_kata?: Array<"rulebook" | "recipe" | "sample" | "template">;
};

export type PreservedStrategyFields = {
  status?: string;
  title?: string;
  settings?: Record<string, unknown>;
  initial_state?: Record<string, unknown>;
  cross_domain_dependencies?: Array<{ dependent: string; requires: string; note?: string }>;
  gateOwner?: string;
  milestoneOwner?: string;
  passOwner?: string;
  /** Hand-declared cross_deliverable_passes entries that use cross-deliverable-check. */
  checkPasses?: Array<Record<string, unknown>>;
  ownerByLocalId: Map<string, string>;
  approachRules: ApproachRule[];
};

export type BuildStrategyInput = {
  projectId: string;
  track: string;
  catalogs: StrategyCatalogRef[];
  deliverables: StrategyDeliverable[];
  dependsOn: Map<string, string[]>;
  owners: Map<string, string>;
  gateOwner: string;
  milestoneOwner: string;
  passOwnerOverride?: string;
  bootstrapOrdering: boolean;
  includeKinds: string[];
  preserved: PreservedStrategyFields;
  /** Language of the generated names and messages; agent instructions stay in Japanese. */
  locale?: OutputLocale;
};

export type BuildStrategyResult = {
  doc: Record<string, unknown>;
  warnings: string[];
  errors: string[];
};

function phaseSetsOf(deliverable: StrategyDeliverable): string[] {
  return profileFor(deliverable.approach).phase_sets.filter(
    (name) => !deliverable.not_needed_kata?.some((kind) => name === `${kind}-maintenance-pass`),
  );
}

function orderPhaseSets(names: Iterable<string>): string[] {
  const unique = [...new Set(names)];
  return unique.sort(
    (left, right) => PHASE_SET_ORDER.indexOf(left) - PHASE_SET_ORDER.indexOf(right),
  );
}

// Transitive catalog dependency check used to keep generated bootstrap ordering acyclic.
function dependsTransitively(
  from: string,
  target: string,
  dependsOn: Map<string, string[]>,
): boolean {
  const seen = new Set<string>();
  const stack = [...(dependsOn.get(from) ?? [])];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current === target) return true;
    if (seen.has(current)) continue;
    seen.add(current);
    stack.push(...(dependsOn.get(current) ?? []));
  }
  return false;
}

export function buildStrategyDocument(input: BuildStrategyInput): BuildStrategyResult {
  const warnings: string[] = [];
  const errors: string[] = [];
  const trackUpper = input.track.toUpperCase();
  const t = scheduleTranslator(input.locale);

  const maintenanceKind = (
    approach: Approach,
  ): "rulebook" | "recipe" | "sample" | "template" | undefined => {
    const match = approach.match(/^(rulebook|recipe|sample|template)-maintenance$/);
    return match?.[1] as "rulebook" | "recipe" | "sample" | "template" | undefined;
  };
  const eligibleDeliverables = input.deliverables.filter((deliverable) => {
    const kind = maintenanceKind(deliverable.approach);
    if (!kind || !deliverable.not_needed_kata?.includes(kind)) return true;
    errors.push(t("document.kataNotNeeded", { localId: deliverable.local_id, kind }));
    return false;
  });

  const sorted = [...eligibleDeliverables].sort((left, right) =>
    compareInFixedLocale(left.local_id, right.local_id),
  );

  // Group by the effective sequence too: the same approach can omit different not-needed Kata.
  const groups = new Map<
    string,
    { owner: string; approach: Approach; sequence: string[]; localIds: string[] }
  >();
  for (const deliverable of sorted) {
    const owner = input.owners.get(deliverable.local_id);
    if (!owner) {
      errors.push(t("document.ownerUnresolved", { localId: deliverable.local_id }));
      continue;
    }
    const sequence = phaseSetsOf(deliverable);
    const key = JSON.stringify([owner, deliverable.approach, sequence]);
    const group = groups.get(key) ?? {
      owner,
      approach: deliverable.approach,
      sequence,
      localIds: [],
    };
    group.localIds.push(deliverable.local_id);
    groups.set(key, group);
  }
  const orderedGroups = [...groups.values()].sort((left, right) =>
    left.owner === right.owner
      ? compareInFixedLocale(left.approach, right.approach) ||
        compareInFixedLocale(left.sequence.join(","), right.sequence.join(","))
      : compareInFixedLocale(left.owner, right.owner),
  );

  // The most common profile becomes default_phase_sets so rules that follow it stay compact.
  const bySequence = new Map<string, { sequence: string[]; count: number }>();
  for (const deliverable of sorted) {
    const sequence = phaseSetsOf(deliverable);
    const key = JSON.stringify(sequence);
    const entry = bySequence.get(key) ?? { sequence, count: 0 };
    entry.count++;
    bySequence.set(key, entry);
  }
  const defaultSequence =
    [...bySequence.entries()].sort((left, right) =>
      right[1].count === left[1].count
        ? compareInFixedLocale(left[0], right[0])
        : right[1].count - left[1].count,
    )[0]?.[1].sequence ?? [];

  const usedPhaseSets = orderPhaseSets(sorted.flatMap(phaseSetsOf));
  const phaseSets: Record<string, unknown> = {};
  for (const name of usedPhaseSets) {
    const definition = STRATEGY_PHASE_SETS[name];
    if (!definition) {
      errors.push(t("document.undefinedPhaseSet", { name }));
      continue;
    }
    phaseSets[name] = definition.map((phase) => renderPhase(phase, t));
  }

  const ownerRules = orderedGroups.map((group) => {
    const sequence = group.sequence;
    const sameAsDefault =
      sequence.length === defaultSequence.length &&
      sequence.every((name, index) => name === defaultSequence[index]);
    const finalizeApproach = profileFor(group.approach).finalize_approach;
    return {
      local_ids: [...group.localIds].sort(),
      owner: group.owner,
      ...(sameAsDefault ? {} : { phase_sets: sequence.map((name) => ({ phase_set: name })) }),
      ...(finalizeApproach === "bootstrap-finalize"
        ? { phase_overrides: [{ phase: "finalize", approach: "bootstrap-finalize" }] }
        : {}),
    };
  });

  // --- phase gates -------------------------------------------------------------
  const countUsing = (phaseSetName: string): number =>
    sorted.filter((d) => phaseSetsOf(d).includes(phaseSetName)).length;

  const authorPhaseSets = orderPhaseSets(
    usedPhaseSets.filter((name) => AUTHOR_PHASE_SETS.includes(name)),
  );
  const catalogScope = { catalogs: input.catalogs.map((catalog) => catalog.id) };
  const artifactName =
    input.catalogs.length === 1 ? artifactNameFromCatalogTitle(input.catalogs[0].title) : undefined;
  const withArtifact = artifactName ? { artifact_name: artifactName } : {};

  const dedupLocalIds = sorted
    .filter((d) => d.approach === "cross-deliverable-dedup")
    .map((d) => d.local_id);

  const authorPassDeliverables = sorted.filter((d) =>
    phaseSetsOf(d).some((name) => AUTHOR_PHASE_SETS.includes(name)),
  ).length;

  const firstPassGateId = `G-${trackUpper}-first-pass`;
  const gates: Array<Record<string, unknown>> = [];
  const needsFirstPassGate =
    authorPhaseSets.length > 0 && (authorPassDeliverables >= 2 || dedupLocalIds.length >= 2);
  if (needsFirstPassGate) {
    gates.push({
      id: firstPassGateId,
      name: t("gate.firstPass"),
      ...withArtifact,
      after_phase_sets: authorPhaseSets,
      owner: input.gateOwner,
      scope: catalogScope,
    });
  }
  if (countUsing("refine-pass") >= 2) {
    gates.push({
      id: `G-${trackUpper}-refine-pass`,
      name: t("gate.refinePass"),
      ...withArtifact,
      after_phase_sets: ["refine-pass"],
      owner: input.gateOwner,
      scope: catalogScope,
    });
  }
  const reviewPhaseSets = orderPhaseSets(
    usedPhaseSets.filter((name) => name === "review-pass" || name === "retrofit-review-pass"),
  );
  if (reviewPhaseSets.length > 0 && sorted.length >= 2) {
    gates.push({
      id: `G-${trackUpper}-review-pass`,
      name: t("gate.reviewPass"),
      ...withArtifact,
      after_phase_sets: reviewPhaseSets,
      owner: input.gateOwner,
      scope: catalogScope,
    });
  }
  if (gates.length > 0 && !input.gateOwner) {
    errors.push(t("document.gateOwnerUndetermined"));
  }

  // --- cross-deliverable pass --------------------------------------------------
  const crossPasses: Array<Record<string, unknown>> = [];
  if (dedupLocalIds.length === 1) {
    errors.push(t("document.singleDedup", { localId: dedupLocalIds[0] }));
  } else if (dedupLocalIds.length >= 2) {
    if (!needsFirstPassGate) {
      errors.push(t("document.dedupWithoutAuthor"));
    }
    const passOwners = new Set(
      dedupLocalIds.map((localId) => input.owners.get(localId) ?? "").filter(Boolean),
    );
    const passOwner =
      input.passOwnerOverride ?? (passOwners.size === 1 ? [...passOwners][0] : undefined);
    if (!passOwner) {
      errors.push(
        t("document.passOwnerUndetermined", {
          owners: [...passOwners].join(", "),
          track: input.track,
        }),
      );
    } else {
      crossPasses.push({
        id: `${input.track}-dedup`,
        name: t("crossPass.dedup"),
        ...withArtifact,
        task_suffix: "060",
        duration_days: 0.5,
        owner: passOwner,
        after_gate: firstPassGateId,
        before_phase_set: "refine-pass",
        execution: "agent",
        mode: "edit",
        approach: "cross-deliverable-dedup",
        agent_pipeline: {
          stages: [
            { stage_role: "executor", proficiency: "expert" },
            { stage_role: "reporter", proficiency: "normal" },
          ],
        },
        // i18n-exempt: agent への指示の文（PJR-BRCG）。
        description:
          "対象成果物を横断し、同じ事実・手順・定義が複数文書へ重複していないか確認する。" +
          "各情報の正本を選び、他の文書は必要な要約と参照へ整理する。各成果物の固有責務と " +
          "done_criteria は維持し、用語と受け渡しを統一する。\n",
        scope: { local_ids: [...dedupLocalIds].sort() },
      });
    }
  }
  crossPasses.push(...(input.preserved.checkPasses ?? []));

  // --- cross domain dependencies ----------------------------------------------
  // A note generated in another language follows the current one; a handwritten note is kept.
  const bootstrapNote = t("strategy.bootstrapNote");
  const generatedNotes = inEveryLocale((translate) => translate("strategy.bootstrapNote"));
  const crossDeps: Array<{ dependent: string; requires: string; note?: string }> = (
    input.preserved.cross_domain_dependencies ?? []
  ).map((dep) =>
    dep.note !== undefined && generatedNotes.includes(dep.note)
      ? { ...dep, note: bootstrapNote }
      : dep,
  );
  const declared = new Set(crossDeps.map((dep) => JSON.stringify([dep.dependent, dep.requires])));
  if (input.bootstrapOrdering) {
    const bootstrapIds = sorted
      .filter((d) => d.approach === "bootstrap")
      .map((d) => d.local_id)
      .sort();
    for (const deliverable of sorted) {
      if (deliverable.approach === "bootstrap") continue;
      if (deliverable.approach === "finalize" || deliverable.approach === "bootstrap-finalize") {
        continue;
      }
      for (const bootstrapId of bootstrapIds) {
        const catalogOf = sorted.find((d) => d.local_id === bootstrapId)?.catalog_id;
        if (catalogOf !== deliverable.catalog_id) continue;
        if ((input.dependsOn.get(deliverable.local_id) ?? []).includes(bootstrapId)) continue;
        if (dependsTransitively(bootstrapId, deliverable.local_id, input.dependsOn)) {
          warnings.push(
            t("document.bootstrapCycle", { bootstrapId, localId: deliverable.local_id }),
          );
          continue;
        }
        const key = JSON.stringify([deliverable.local_id, bootstrapId]);
        if (declared.has(key)) continue;
        declared.add(key);
        crossDeps.push({
          dependent: deliverable.local_id,
          requires: bootstrapId,
          note: bootstrapNote,
        });
      }
    }
  }

  // --- group milestones --------------------------------------------------------
  const groupMilestones = input.catalogs.map((catalog) => {
    const label = artifactNameFromCatalogTitle(catalog.title);
    const sameDomainCount = input.catalogs.filter((item) => item.domain === catalog.domain).length;
    const catalogLocalId = catalog.id.includes(":")
      ? catalog.id.split(":").slice(1).join(":")
      : catalog.id;
    const milestoneSuffix =
      sameDomainCount > 1 ? catalogLocalId.replace(/^dct-/, "") : catalog.domain;
    return {
      catalog_id: catalog.id,
      milestone: {
        id: `M-${trackUpper}-${milestoneSuffix}`,
        name: t("milestone.domain"),
        ...(label ? { artifact_name: label } : {}),
        owner: input.milestoneOwner,
      },
    };
  });
  if (groupMilestones.length > 0 && !input.milestoneOwner) {
    errors.push(t("document.milestoneOwnerUndetermined"));
  }

  // A default title generated in another language follows the current one, like the notes above.
  const { title } = input.preserved;
  const generatedTitles = inEveryLocale((translate) =>
    translate("strategy.title", { track: input.track }),
  );
  const isHandwrittenTitle = title !== undefined && !generatedTitles.includes(title);

  const doc: Record<string, unknown> = {
    kind: "strategy",
    id: `${input.projectId}:sch-strategy-${input.track}`,
    type: "project",
    status: input.preserved.status ?? "draft",
    title: isHandwrittenTitle ? title : t("strategy.title", { track: input.track }),
    rulebook: "specdojo:sch-rulebook",
    track: input.track,
    ...(input.preserved.settings && Object.keys(input.preserved.settings).length > 0
      ? { settings: input.preserved.settings }
      : {}),
    scope: {
      catalogs: input.catalogs.map((catalog) => ({
        id: catalog.id,
        path: catalog.path,
        ...(catalog.local_ids ? { local_ids: catalog.local_ids } : {}),
      })),
      include_kinds: input.includeKinds,
    },
    approach_rules: input.preserved.approachRules,
    phase_sets: phaseSets,
    ...(defaultSequence.length > 0
      ? { default_phase_sets: defaultSequence.map((name) => ({ phase_set: name })) }
      : {}),
    owner_rules: ownerRules,
    ...(crossPasses.length > 0 ? { cross_deliverable_passes: crossPasses } : {}),
    ...(gates.length > 0 ? { phase_gates: gates } : {}),
    ...(crossDeps.length > 0 ? { cross_domain_dependencies: crossDeps } : {}),
    ...(groupMilestones.length > 0 ? { group_milestones: groupMilestones } : {}),
    ...(input.preserved.initial_state ? { initial_state: input.preserved.initial_state } : {}),
  };

  if (ownerRules.length === 0) {
    errors.push(t("document.noOwnerRules"));
  }

  return { doc, warnings, errors };
}
