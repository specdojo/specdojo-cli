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

  "basedOn.missingCheckout":
    'repository "{repo}" is not available locally (resolved to {root}). Clone it, or fix the path under repos in the SpecDojo configuration',
  "basedOn.unresolvedRepository":
    "cannot resolve the repository of the document whose based_on is checked ({path}): {reason}",
  "basedOn.documentNotFound": "document whose based_on is checked was not found ({path})",
  "basedOn.unresolved":
    "cannot resolve based_on '{ref}' (it matches neither a deliverable in the project nor a global ID)",
  "basedOn.self": "based_on refers to the document itself",
  "basedOn.outsideClosure":
    "based_on '{ref}' ({id}) is not in the transitive closure of depends_on (a basis document must be a preceding deliverable)",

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
} as const satisfies TranslatedMessages<typeof ja>;
