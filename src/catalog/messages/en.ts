import type { TranslatedMessages } from "../../shared/messages.js";
import type { ja } from "./ja.js";

export const en = {
  "document.title": "Deliverables Catalog: {domain}",
  "document.domain": "Domain: `{domain}`",

  "column.domain": "Domain",
  "column.name": "Name",
  "column.catalog": "Deliverables catalog",
  "column.overview": "Overview",

  "deliverable.unwritten": "Write the body",

  "read.noGroups": "it has no groups list",

  "validate.reExportOnly":
    "evidence_refs path contains only re-exports: {path}; reference the implementation body",

  "validate.deprecatedDocument":
    "points at a deprecated document ({path}); remove the item or point it at the successor",

  "basedOn.missingCheckout":
    'repository "{repo}" is not available locally (resolved to {root}). Clone it, or fix the path under repos in the SpecDojo configuration',
  "basedOn.unresolvedRepository":
    "cannot resolve the repository of the document whose based_on is checked ({path}): {reason}",
  "basedOn.documentNotFound": "document whose based_on is checked was not found ({path})",
  "basedOn.unreadable": "cannot check based_on because the YAML cannot be read ({path}): {reason}",
  "basedOn.unresolved":
    "cannot resolve based_on '{ref}' (it matches neither a deliverable in the project nor a global ID)",
  "basedOn.self": "based_on refers to the document itself",
  "basedOn.outsideClosure":
    "based_on '{ref}' ({id}) is not in the transitive closure of depends_on. To keep it as a basis, add '{dependency}' to depends_on of this item in the catalog. If that would make the dependencies circular, remove it from based_on and refer to it in the body instead",

  "plan.title": "Deliverables Catalog Decision Plan ({domain})",
  "plan.question": "Decide the deliverable instances of domain '{domain}'",
  "plan.reason": "The agent has not made its decision yet, so the deliverable instances are open",
  "plan.nextAction": "Have an agent decide by following the instructions from {command}",
  "plan.existingCatalog":
    "Existing catalog. When you drop an existing local_id, record the reason in exclusions",

  "scaffold.pendingHeading":
    "Documents you can create once you decide their names (not in the catalog yet):",
  "scaffold.nameValue": "name",
  "scaffold.pendingName":
    "Replace <name> with a short word for the subject, in lowercase letters, digits, and hyphens (e.g. order).",
  "scaffold.pendingForce":
    "Commands with --force rewrite the current catalog file from the template. Commit first if you edited it by hand.",
  "scaffold.pendingMore":
    "For a second document of the same kind, copy the entry in dct-*.yaml and change local_id, name, and path.",
  "scaffold.undeclaredDomains":
    "Declare every domain that has a catalog file under domains in dct-index.yaml as well (not declared: {domains}).",
  "scaffold.nothingInSize": "domain '{domain}' has no documents to create at size '{size}'.",
  "scaffold.wouldDrop":
    "{path}: not rewritten because these documents would disappear from the catalog: {ids}. Raise the size (--size full for everything), or add the entries to this file by hand.",

  "generate.noDeliverables":
    "{plan}: cannot generate because deliverables is empty (have an agent decide first).",
  "generate.blockingQuestion": "{plan}: blocking open_questions remain ({topic}): {question}",
  "generate.duplicateTemplateEntry":
    "template_local_id '{id}' is defined in both {first} and {second}. Do not repeat a local_id across physically split templates.",
  "generate.unknownTemplateEntry":
    "{localId}: template_local_id '{id}' does not exist in the templates of domain '{domain}'.",
  "generate.kindMismatch":
    "{localId}: kind '{kind}' does not match kind '{templateKind}' of template entry '{id}'.",
  "generate.unknownExclusion":
    "exclusions: template_local_id '{id}' does not exist in the templates (ignored).",
  "generate.unresolvedPlaceholder":
    "{file}: {localId}: unresolved placeholder in {field} '{value}'",
  "generate.nothingToWrite": "{file}: not written because there are no deliverables to generate.",
  "generate.instanceDropped":
    "{localId}: template entry '{id}' is not generated, so the instance could not be written (check its kind).",
  "generate.duplicateLocalId": "local_id '{id}' is duplicated in {first} and {second}.",
  "generate.undecidedEntry":
    "{file}: template entry '{id}' has no explicit decision in deliverables or exclusions of the plan. Record it in deliverables to adopt it, or in exclusions to exclude it.",
  "generate.localIdInOtherDomain":
    "local_id '{id}' already exists in the catalog of another domain. Make it unique within the project.",
  "generate.notWritten": "Not written ({domain}): stopped because of validation errors.",
  "generate.varWithPlan":
    "--var cannot be combined with --plan. The placeholder values come from variables (with evidence) in dct-plan-<domain>.yaml.",

  "prompt.input.data-flow": "Data flow (main basis for the decisions)",
  "prompt.input.upstream-deliverable": "Upstream deliverable",
  "prompt.input.existing-catalog": "Existing catalog (baseline)",
  "prompt.input.template": "Template",
  "prompt.input.other": "Other",
  "prompt.title": "# Instructions for deciding the deliverables of a catalog ({domain})",
  "prompt.intro":
    "For the domain `{domain}` of project {project}, read only the input documents below and decide the deliverables that are needed, the placeholder values, the candidates that are not adopted, and the matters that are still open.",
  "prompt.output.heading": "## 1. Output",
  "prompt.output.path": "- Write to: `{path}`",
  "prompt.output.schema": "- Schema to follow: `{path}` (do not add fields outside its structure)",
  "prompt.output.yamlOnly":
    "- Output only YAML. Explain your decisions in `rationale` and `open_questions`.",
  "prompt.output.notCatalog":
    "- Do not write the deliverables catalog itself (`dct-<domain>.yaml`). The template and the generator are responsible for `groups`, `base_path`, and `done_criteria`.",
  "prompt.input.heading": "## 2. Inputs",
  "prompt.input.templateLine": "- Template: `{path}` (id: `{id}`)",
  "prompt.input.missing":
    "- No input documents could be resolved. Make no decisions, and report that the inputs are missing.",
  "prompt.input.line": "- {label}: `{path}`",
  "prompt.input.only":
    "Do not base decisions on any other document. If you need more input, write the documents you need in `open_questions`.",
  "prompt.steps.heading": "## 3. How to decide",
  "prompt.steps.read":
    "1. Read the data flow documents and list the business areas, the processing units, and the kinds of information that appear.",
  "prompt.steps.instances":
    "2. For each entry of the template, decide which deliverables this domain needs.",
  "prompt.steps.pattern":
    "3. Decide `iteration_pattern`. Use `pattern-a` to repeat the entries for several business areas, and `pattern-b` to split one business area into a fixed `local_id` for each processing unit.",
  "prompt.steps.patternA":
    "4. With `pattern-a`, write the value, the evidence, and the reason in `variables` for each placeholder (such as `_TERM_`), and make `local_id` match the expanded value.",
  "prompt.steps.patternB":
    "5. With `pattern-b`, do not use `variables`. Give each processing unit a fixed `local_id`, and write the template entry it comes from in `template_local_id`.",
  "prompt.steps.exclusions":
    "6. For template entries and business areas you do not adopt, write the candidate and the reason in `exclusions`.",
  "prompt.steps.open":
    "7. When the inputs give no evidence for a placeholder, for whether something is needed, or for a name or a dependency, do not decide it. Write the reason and the next action in `open_questions`.",
  "prompt.rules.heading": "## 4. Rules for the decisions",
  "prompt.rules.evidence":
    "- Give at least one `evidence`, the ID or path of an input document, for every entry in `deliverables[]` and `variables[]`.",
  "prompt.rules.noGuess":
    "- Do not decide anything by guessing. For a decision you are not sure of, set `confidence: low` and also add an entry to `open_questions`.",
  "prompt.rules.localId":
    "- Write `local_id` in kebab-case, leave no placeholder in it, and make it unique within the project.",
  "prompt.rules.dependsOn":
    "- In `depends_on`, write only a `local_id` in this plan or in an existing catalog.",
  "prompt.rules.existingCatalog":
    "- This domain already has a catalog ({paths}). If you drop an existing `local_id`, write the reason in `exclusions`.",
  "prompt.rules.existingPlan":
    "- A previous result `{path}` exists. Do not replace it unconditionally; write the reasons for the update in `notes` so that the differences can be reviewed.",
  "prompt.finish.heading": "## 5. Final check",
  "prompt.finish.fix":
    "If the validation returns errors, do not fill in values by guessing. Correct the reported fields or move them to `open_questions`.",
} as const satisfies TranslatedMessages<typeof ja>;
