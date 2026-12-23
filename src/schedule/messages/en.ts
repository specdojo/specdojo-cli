// schedule の英語の文の表。訳語は用語集の englishName と docs/en の文書にそろえる。
import type { TranslatedMessages } from "../../shared/messages.js";
import type { ja } from "./ja.js";

export const en = {
  "track.title": "Schedule track ({track})",
  "track.completedTask": "Already completed",

  "strategy.title": "Schedule strategy ({track})",
  "strategy.bootstrapNote":
    "Relies on the kata prepared in the initial setup (bootstrap) of the representative deliverable",

  "gate.firstPass": "First pass completed",
  "gate.refinePass": "Refinement completed",
  "gate.reviewPass": "Review completed",
  "milestone.domain": "Domain completed",
  "crossPass.dedup": "Choose authoritative sources and remove duplication across deliverables",

  "phase.bootstrap": "Initial setup of the representative deliverable and kata",
  "phase.retrofit": "Investigate the implementation and update the draft",
  "phase.context": "Create the scaffold and fill in the context",
  "phase.draftGuided": "Draft (following the kata)",
  "phase.draftRecipe": "Draft (led by the recipe)",
  "phase.draftFreeform": "Draft (no kata available)",
  "phase.rulebookMaintenance": "Revise the rulebook",
  "phase.recipeMaintenance": "Revise the recipe",
  "phase.sampleMaintenance": "Revise the sample",
  "phase.templateMaintenance": "Revise the template",
  "phase.refine": "Refine and check consistency",
  "phase.condense": "Remove redundancy",
  "phase.review": "Review of the finished version",
  "phase.reviewRetrofit": "Review of the finished version (against the implementation)",
  "phase.finalize": "Finalize",

  "approach.improveNeedsTarget": "improve-kata requires kata_target",
  "approach.kataNotNeeded": "{kind} is not-needed",
  "approach.improveKata": "improve the {kind}",
  "approach.confirmDeliverable": "a human confirms the deliverable",
  "approach.confirmWithKata": "a human confirms the deliverable and its kata set",
  "approach.confirmNeedsScope": "confirm-with-kata-set requires bootstrap_scope",
  "approach.deduplicate": "remove duplication across the deliverables",
  "approach.reflectEvidence": "reflect the resolved implementation evidence",
  "approach.noEvidence": "no resolved evidence_refs",
  "approach.bootstrapNeedsScope": "bootstrap-kata-set requires bootstrap_scope",
  "approach.scopeHasNotNeeded": "bootstrap_scope contains a not-needed kata",
  "approach.scopeAllUsable": "everything in bootstrap_scope is already usable",
  "approach.bootstrapKata": "set up the kata set (deliverable exists: {exists})",
  "approach.ungradedKata": "kata without a grade: {kinds}",
  "approach.draftWithContext": "a human fills in the context in the scaffold before drafting",
  "approach.contextNeedsKata": "draft-with-context requires all needed kata to be usable",
  "approach.allKataUsable": "all needed kata are usable",
  "approach.recipeUsable": "the recipe is usable",
  "approach.noUsableRecipe": "no usable recipe",
  "approach.assumedUsable": "assumed bundled kata without a grade record to be usable: {kinds}",
  "approach.ruleOutsideScope": "approach_rules: local_id '{localId}' is not in the scope",
  "approach.duplicateRule": "approach_rules: local_id '{localId}' is duplicated",
  "approach.missingIntent": "{localId}: no intent is declared in approach_rules",
  "approach.brokenReference": "{localId}: the declared {kind} does not exist",
  "approach.undecided": "{localId}: cannot derive the approach ({reasons})",

  "scope.unreadableCatalog":
    "{file}: cannot be included in the scope because its id / domain cannot be read.",
  "scope.domainWithoutCatalog":
    "{source}: there is no dct-*.yaml for domain '{domain}' of track '{track}' (excluded from the scope).",
  "scope.invalidLocalIds": "scope.catalogs: local_ids of {path} must be a non-empty string array.",
  "scope.catalogNotFound": "scope.catalogs: catalog not found: {path}",
  "scope.unresolved":
    "cannot resolve the scope of track '{track}'. Prepare the domains of an epic and dct-<domain>.yaml, or define scope.catalogs in the existing strategy first.",
  "scope.noGroups": "{path}: groups is missing.",
  "scope.unknownLocalId":
    "{catalogId}: '{localId}' in scope.local_ids does not exist in the catalog.",

  "crossDependency.unknown":
    "{field}: local_id '{localId}' is not in any catalog next to the scope catalogs, nor among the completed deliverables. Fix the spelling, or delete the entry if it is not needed.",
  "crossDependency.unreadableCatalogs": "It may be in a catalog that cannot be read ({files}).",
  "crossDependency.outsideTrack":
    "{field}: local_id '{localId}' is not in the scope of this track. The dependency does not affect the order of the generated track.",

  "owner.unknownRole": "owner '{owner}' does not exist in pm-roles.yaml ({localId}).",
  "owner.unknownRoleFor": "{label} owner '{owner}' does not exist in pm-roles.yaml.",
  "owner.outsideScope": "--owner {localId} refers to a deliverable outside the scope (ignored).",
  "owner.undetermined":
    "cannot determine the owner role of these deliverables: {localIds}. Specify it with --owner <local_id>=<ROLE> or --default-owner <ROLE> (done_criteria.roles are review viewpoints, not owners).",
  "owner.rolesPathNotFound": "roles_path not found: {path}",

  "document.kataNotNeeded":
    "{localId}: {kind}-maintenance is not generated because {kind} is declared not-needed.",
  "document.ownerUnresolved": "{localId}: the owner is not resolved.",
  "document.undefinedPhaseSet": "a profile refers to the undefined phase_set '{name}'.",
  "document.gateOwnerUndetermined":
    "cannot determine the owner of the phase gates. Specify it with --gate-owner <ROLE> or --default-owner <ROLE>.",
  "document.singleDedup":
    "only one deliverable is set to cross-deliverable-dedup ({localId}). A cross-deliverable pass needs two or more deliverables. Review the decision.",
  "document.dedupWithoutAuthor":
    "there is no preceding phase to place cross-deliverable-dedup after. The track needs a deliverable with an author phase (bootstrap / retrofit / draft).",
  "document.passOwnerUndetermined":
    "cannot determine the owner of the cross-deliverable pass (the owners of the target deliverables are {owners}). Specify it with --owner {track}-dedup=<ROLE>.",
  "document.bootstrapCycle":
    "bootstrap ordering: {bootstrapId} depends on {localId}, so the reverse wait is not generated.",
  "document.milestoneOwnerUndetermined":
    "cannot determine the owner of the group milestones. Specify it with --milestone-owner <ROLE> or --default-owner <ROLE>.",
  "document.noOwnerRules": "owner_rules would be empty. No deliverable has a decided approach.",

  "generate.projectMismatch":
    "project id '{actual}' of the generated strategy does not match '{expected}'.",
  "generate.duplicateMilestone": "Milestone ID '{id}' is duplicated in {first} and {second}.",
  "generate.duplicateLocalId": "local_id '{localId}' is duplicated in {first} and {second}.",
  "generate.noProfile": "{localId}: no strategy profile was selected.",
} as const satisfies TranslatedMessages<typeof ja>;
