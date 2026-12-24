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

  "phaseText.bootstrap":
    "Decide from the conditions for creating kata which ones are needed, and create the representative deliverable and the needed rulebook / recipe / sample / template in the same task. Declare the three kinds that are not needed as not-needed in the frontmatter of the rulebook, and keep the structure, terms, and level of detail of the set consistent. If the representative already exists, correct only what is needed to match the kata, and do not make business decisions. Do not guess at premises you cannot decide; leave them in the result.",
  "phaseText.retrofit":
    "Investigate the current behavior from evidence_refs in the deliverables catalog, and compare it with the intended specification shown by the existing deliverables, the decision records, and the project context, and with done_criteria. Reflect what matches in the deliverable. Do not adjust the deliverable to the implementation unconditionally where they differ; record the differences in the result.",
  "phaseText.context":
    "A person records the start with exec claim, and creates the scaffold with deliverable scaffold --project <project-id> --target <doc-id>. An existing deliverable is not overwritten. In the body, write the fixed premises, the constraints, and how much of the research and selection is left to the agent, marked with `_CONTEXT_:`. Record the target and what was written in the result, and hand it to draft with exec complete.",
  "phaseText.draftGuided":
    "Write the draft following the rulebook / recipe / sample / template that are declared as needed and ready. Treat the available kata as the authoritative source. Do not write content whose basis you cannot confirm; leave it in the result as a point to check.",
  "phaseText.draftRecipe":
    "Write the draft with the available recipe as the main guide. There is no usable sample or template, so decide the structure by comparing the steps of the recipe with done_criteria in the deliverables catalog.",
  "phaseText.draftFreeform":
    "Write the draft without any kata to follow. Base it on done_criteria in the deliverables catalog, the corresponding schema, and similar existing deliverables. State in the result which documents you used and which points you could not decide.",
  "phaseText.refine":
    "Refine the existing draft conservatively, referring to the kata that are ready and to the preceding and neighboring deliverables. Check the boundaries of responsibility and that information is passed along depends_on, and correct only what is missing or inconsistent so that done_criteria are met.",
  "phaseText.condense":
    "Remove redundancy in one document by deleting, merging, or replacing text with references. Keep the background, constraints, exceptions, and done criteria needed for decisions, and keep the meaning. Add no new content. Record in the result what you changed, what you kept, and why.",
  "phaseText.review":
    "Check the finished version against the kata, done_criteria, and the preceding deliverables without changing it. Record the judgment and the candidates for correction in the review result with their basis.",
  "phaseText.reviewRetrofit":
    "Check the finished version against the current behavior shown by evidence_refs, the intended specification, and done_criteria without changing it. Judge what matches the implementation, what differs, and what was not checked, and record the basis and the candidates for correction in the review result.",
  "phaseText.finalize":
    "The responsible role makes a final check of the review results and done_criteria, and finalizes the deliverable. For a bootstrap target, also check the rulebook / recipe / sample / template created in the same task.",
  "phaseText.rulebookMaintenance":
    "Revise the rules and decision criteria of the rulebook based on how the representative deliverable turned out. The recipe, sample, and template are brought into line in later phases. Do not change the deliverable itself in this phase. If the target is not-needed when this runs, change nothing, record that in the result, and complete the task.",
  "phaseText.recipeMaintenance":
    "Bring the recipe into line with the revised rulebook. Keep it to questions and steps, and do not redefine rules of the rulebook. Do not change the deliverable itself in this phase. If the target is not-needed when this runs, change nothing, record that in the result, and complete the task.",
  "phaseText.sampleMaintenance":
    "Revise the sample as a finished example that follows the revised rulebook. Use the shared sample context, do not simply copy the representative deliverable, and include the situations and exceptions that matter for decisions. Do not change the deliverable itself in this phase. If the target is not-needed when this runs, change nothing, record that in the result, and complete the task.",
  "phaseText.templateMaintenance":
    "Bring the template into line with the revised rulebook. Keep it to the skeleton, align the required sections, items, and table column names, and do not copy explanations or finished examples into it. Do not change the deliverable itself in this phase. If the target is not-needed when this runs, change nothing, record that in the result, and complete the task.",
  "phaseText.kataPolicy":
    "Follow the section structure of the [[specdojo:rulebook-authoring-standard|Rulebook Authoring Standard]], and put the finished example in the sample instead of a section of the rulebook. Number the Markdown headings of levels 2 to 4 at each level, and give the decision criteria, good examples, and bad examples per section in the writing guidance. Make the sample about as substantial as the [[specdojo:clis-sample|finished example of a CLI specification]]; for YAML, give it enough content for its format. Decide whether a recipe and a template are needed, declare their IDs or not-needed in the frontmatter of the rulebook, and leave the reason in the result. Do not repeat details of values, syntax, or structure from the implementation, schemas, or references; refer to the authoritative source.",
  "phaseText.dedup":
    "Look across the target deliverables for the same facts, procedures, or definitions repeated in several documents. Choose the authoritative source for each piece of information, and reduce the other documents to the summary they need and a reference. Keep the responsibility and done_criteria of each deliverable, and make the terms and the handovers consistent.",
} as const satisfies TranslatedMessages<typeof ja>;
