import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { expandPlanConventions } from "../shared/plan-conventions.js";
import { dirname } from "node:path";
import type { CriteriaItem } from "../catalog/types.js";
import { isAuthoringApproach, type AuthoringKind } from "../kata/authoring.js";
import { resolveDeliverableSchemaRef, type KataRefs } from "../kata/kata.js";
import { registerInputSection } from "../register/input.js";
import { isPlanningApproach } from "../register/planning.js";
import type { ReviewGradeOutcome } from "../review/grade.js";
import type { ReviewViewpoint } from "../review/types.js";
import { isRepoQualifiedPath } from "../shared/catalog-paths.js";
import { documentHeading } from "../shared/document-headings.js";
import { sharedTranslator } from "../shared/messages/index.js";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../shared/output-locale.js";
import { isBundledPackagePath } from "../shared/package-paths.js";
import { DEFAULT_PROJECT_CONTEXT, specdojoRootDir } from "../shared/specdojo-config.js";
import { formatMarkdownFile } from "./format.js";
import { execOutputLocale } from "./messages/index.js";
import { assertPlanMarkdownlint } from "./plan-markdownlint.js";
import {
  applicableReviewCriteria,
  buildInPlaceStem,
  crossDeliverableTargetDetails,
  deliverableBasedOn,
  deliverableBrief,
  deliverableCatalogDomain,
  deliverableDependsOn,
  deliverableFilePath,
  deliverableKataRefs,
  deliverableName,
  deliverableOverview,
  deliverablePath,
  doneCriteriaChecklist,
  doneCriteriaGoals,
  doneCriteriaItems,
  execDocId,
  findDeliverableInfo,
  frontmatter,
  gradeFindingsText,
  gradeFindingTargetPath,
  gradeResultRef,
  implementationEvidence,
  injectCommonConventions,
  kataRefState,
  kataRefTargetKind,
  loadPlanTemplate,
  loadRoles,
  loadViewpoints,
  localizedViewpoints,
  MISSING,
  ownerRoleFields,
  phaseDescriptionText,
  projectContextSection,
  repoRelativePath,
  reviewDoneCriteriaRows,
  reviewGradeSummaryText,
  reviewGradeTargetKind,
  rulebookIncludesText,
  targetDocIds,
  targetDocIdsForTask,
  type DeliverableInfo,
  type PlanTask,
  type ResolvedDeliverable,
} from "./plans-core.js";
import { kataCauseFindingsText } from "./plans-kata-findings.js";
import { kataReviewSummary, scheduleKataReviewSubjects } from "./review-kata.js";
import type { RoleDefinition } from "./role-types.js";
import { isRunRecordPath, resultForPlan, taskRecordPaths } from "./run-records.js";
import { expandTemplate } from "./shared.js";
import type { Approach, ExecPlanMeta, ReadyTaskView, TaskMode, TaskOrigin } from "./types.js";

const EDITABLE_KATA_KINDS_BY_APPROACH: Partial<Record<Approach, readonly (keyof KataRefs)[]>> = {
  bootstrap: ["rulebook", "recipe", "sample", "template"],
  "rulebook-maintenance": ["rulebook"],
  "recipe-maintenance": ["recipe"],
  "sample-maintenance": ["sample"],
  "template-maintenance": ["template"],
};

function assertEditableKataRefs(
  taskId: string,
  approach: Approach | undefined,
  refs: KataRefs,
): void {
  const kinds = approach ? EDITABLE_KATA_KINDS_BY_APPROACH[approach] : undefined;
  if (!kinds) return;
  const rootDir = specdojoRootDir();
  for (const kind of kinds) {
    const refPath = refs[kind];
    if (refPath === MISSING || isRepoQualifiedPath(refPath)) continue;
    const normalized = refPath.replaceAll("\\", "/");
    if (normalized.startsWith("node_modules/") || isBundledPackagePath(rootDir, refPath)) {
      throw new Error(
        `${taskId}: approach ${approach} cannot edit bundled package kata (${refPath}); ` +
          `eject it with "specdojo kata eject" or declare the SpecDojo repository in projects.<id>.repos`,
      );
    }
  }
}

function buildEditPlanMarkdown(
  template: string,
  task: PlanTask,
  deliverable: DeliverableInfo | null,
  roleMap: Map<string, RoleDefinition>,
  vpMap: Map<string, ReviewViewpoint>,
  projectId: string,
  catalogPath: string,
  projectContext: readonly string[],
  resultRef: string,
  stem: string,
  crossDeliverables: Map<string, DeliverableInfo> = new Map(),
  planOverrides?: {
    origin?: TaskOrigin;
    targets?: readonly string[];
    refs?: KataRefs;
    authoring?: AuthoringPlanFields;
    targetDetails?: string;
    registerInput?: readonly string[];
    additionalConditions?: string;
  },
  locale: OutputLocale = DEFAULT_OUTPUT_LOCALE,
): string {
  const t = sharedTranslator(locale);
  const cpm = task.cpm;
  const onCriticalPath = cpm !== undefined && cpm.slack === 0;
  const targets = planOverrides?.targets
    ? [...planOverrides.targets]
    : targetDocIdsForTask(projectId, task, deliverable, crossDeliverables);
  // A catalog task whose deliverable the catalog no longer resolves would fall back to a doc id
  // that names nothing, and the agent would run against zero targets. Stop before writing the
  // plan instead (PJR-WAXV). Tasks without local_id (free-form plans) keep their behavior.
  if (
    task.local_id &&
    !deliverable &&
    !planOverrides?.targets &&
    !task.target_local_ids?.length &&
    catalogPath &&
    planOverrides?.origin !== "register"
  ) {
    throw new Error(
      `${task.id}: deliverable ${task.local_id} was not found in the catalog (${catalogPath}); ` +
        `check the catalog paths and the declared repos`,
    );
  }

  const meta: ExecPlanMeta = {
    id: execDocId(projectId, "xep", stem),
    type: "exec-plan",
    rulebook: "none",
    task_id: task.id,
    ...(task.name ? { name: task.name } : {}),
    mode: "edit",
    status: "ready",
    project_id: projectId,
    ...(planOverrides?.origin ? { origin: planOverrides.origin } : {}),
    ...(task.owner ? { owner: task.owner } : {}),
    ...(onCriticalPath ? { on_critical_path: true as const } : {}),
    ...(task.approach ? { approach: task.approach } : {}),
    ...(targets.length > 0 ? { targets } : {}),
  };

  const criteria: CriteriaItem[] = deliverable?.deliverable.done_criteria ?? [];
  const ownerRole = ownerRoleFields(
    task.owner,
    roleMap,
    localizedViewpoints(vpMap, locale),
    deliverable?.deliverable.rulebook,
    locale,
  );
  const refs = planOverrides?.refs ?? deliverableKataRefs(deliverable, task.approach, projectId);
  assertEditableKataRefs(task.id, task.approach, refs);
  const usesOptionalImplementationEvidence =
    task.approach === "draft" ||
    task.approach === "fully-guided" ||
    task.approach === "recipe-guided";
  const evidence = implementationEvidence(deliverable, locale);
  const values: Record<string, string> = {
    _FRONTMATTER_: frontmatter(meta),
    _TASK_ID_: task.id,
    _PHASE_DESCRIPTION_: phaseDescriptionText(task),
    _DELIVERABLE_NAME_: deliverableName(deliverable),
    _DELIVERABLE_DEPENDS_ON_: deliverableDependsOn(
      deliverable,
      projectId,
      catalogPath,
      usesOptionalImplementationEvidence,
      locale,
    ),
    _DELIVERABLE_BASED_ON_: deliverableBasedOn(deliverable, locale),
    _REGISTER_INPUT_: planOverrides?.registerInput?.length
      ? t("plan.ticketInput.reference", { heading: documentHeading("ticketInput", locale) })
      : t("plan.none"),
    _DELIVERABLE_BRIEF_: deliverableBrief(deliverable),
    _PROJECT_CONTEXT_: projectContextSection(
      projectContext,
      deliverable,
      task.approach,
      projectId,
      locale,
    ),
    _DELIVERABLE_OVERVIEW_: deliverableOverview(deliverable),
    _IMPLEMENTATION_EVIDENCE_: usesOptionalImplementationEvidence
      ? evidence === MISSING
        ? t("plan.evidence.none")
        : evidence
      : deliverable?.catalogless
        ? t("plan.catalogless.evidence")
        : evidence,
    _DELIVERABLE_PATH_: deliverablePath(deliverable),
    _RESULT_REF_: resultRef,
    _RULEBOOK_REF_: refs.rulebook,
    _RULEBOOK_STATE_: kataRefState(refs.rulebook, projectId),
    _RULEBOOK_INCLUDES_: rulebookIncludesText(
      deliverable?.deliverable.rulebook,
      kataRefTargetKind(deliverable?.deliverable.kind, task.approach),
      projectId,
    ),
    _RECIPE_REF_: refs.recipe,
    _RECIPE_STATE_: kataRefState(refs.recipe, projectId),
    _SAMPLE_REF_: refs.sample,
    _SAMPLE_STATE_: kataRefState(refs.sample, projectId),
    _TEMPLATE_REF_: refs.template,
    _TEMPLATE_STATE_: kataRefState(refs.template, projectId),
    _OWNER_ROLE_LABEL_: ownerRole.label,
    _OWNER_ROLE_NOTE_: ownerRole.note,
    _OWNER_ROLE_VIEWPOINTS_: ownerRole.viewpoints,
    _DONE_CRITERIA_GOALS_: deliverable?.catalogless
      ? t("plan.catalogless.criteria")
      : doneCriteriaGoals(criteria, task.owner, locale),
    _DONE_CRITERIA_CHECKLIST_: doneCriteriaChecklist(criteria),
    _DONE_CRITERIA_ITEMS_: doneCriteriaItems(criteria),
    _GRADE_FINDINGS_: gradeFindingsText(
      projectId,
      gradeFindingTargetPath(task.approach, deliverable, refs),
      task.approach === "fully-guided",
      locale,
    ),
    _KATA_CAUSE_FINDINGS_: task.approach?.endsWith("-maintenance")
      ? kataCauseFindingsText(
          projectId,
          task.approach.replace(/-maintenance$/, "") as keyof KataRefs,
          gradeFindingTargetPath(task.approach, deliverable, refs),
          locale,
        )
      : `- ${t("plan.none")}`,
    _TARGET_DELIVERABLES_:
      planOverrides?.targetDetails ??
      crossDeliverableTargetDetails(
        projectId,
        task.target_local_ids ?? [],
        crossDeliverables,
        catalogPath,
      ),
    _AUTHORING_KATA_ID_: planOverrides?.authoring?.id ?? MISSING,
    _AUTHORING_KATA_KIND_: planOverrides?.authoring?.kind ?? MISSING,
    _AUTHORING_KATA_PATH_: planOverrides?.authoring?.path ?? MISSING,
    _AUTHORING_STANDARD_ID_: planOverrides?.authoring?.standardId ?? MISSING,
    _AUTHORING_STANDARD_PATH_: planOverrides?.authoring?.standardPath ?? MISSING,
    _AUTHORING_EXEMPLARS_:
      planOverrides?.authoring?.exemplars
        .map(
          (example) =>
            `- ${t("plan.authoring.exemplar", {
              id: example.id,
              name: example.name,
              path: example.path,
              label: t(
                example.catalog
                  ? "plan.authoring.currentReference"
                  : "plan.authoring.referenceUpdate",
              ),
              reference: example.currentReference,
            })}`,
        )
        .join("\n") || `- ${t("plan.authoring.noExemplar")}`,
  };
  const effectiveTemplate = deliverable?.catalogless
    ? template
        .split("\n")
        .filter(
          (line) =>
            !(["recipe", "sample", "template"] as const).some(
              (kind) => refs[kind] === MISSING && line.includes(`_${kind.toUpperCase()}_REF_`),
            ),
        )
        .join("\n")
    : template;
  const hasBrief = Boolean(deliverable?.deliverable.brief?.trim());
  const templateWithoutBrief = hasBrief
    ? effectiveTemplate
    : effectiveTemplate
        .split("\n")
        .filter((line) => !line.includes("_DELIVERABLE_BRIEF_"))
        .join("\n");
  const visibleTemplate =
    planOverrides?.origin === "register" && !planOverrides.registerInput?.length
      ? templateWithoutBrief
          .split("\n")
          .filter((line) => !line.includes("_REGISTER_INPUT_"))
          .join("\n")
      : templateWithoutBrief;
  let body = expandTemplate(visibleTemplate, values);
  if (deliverable?.catalogless && task.approach === "retrofit") {
    body = body.replace(t("plan.evidence.fromCatalog"), t("plan.evidence.fromTicket"));
  }
  const inputSection = registerInputSection(planOverrides?.registerInput, locale);
  if (inputSection) {
    body = body.includes("_COMMON_CONVENTIONS_")
      ? body.replace("_COMMON_CONVENTIONS_", `${inputSection}\n_COMMON_CONVENTIONS_`)
      : `${body.trimEnd()}\n\n${inputSection}`;
  }
  if (!planOverrides?.additionalConditions) return body;
  const section = [
    `## ${documentHeading("ticketConditions", locale)}`,
    "",
    t(
      isPlanningApproach(task.approach)
        ? "plan.ticket.planningConditions"
        : deliverable?.catalogless
          ? "plan.ticket.cataloglessConditions"
          : "plan.ticket.catalogConditions",
    ),
    "",
    planOverrides.additionalConditions.trim(),
    "",
  ].join("\n");
  return body.includes("_COMMON_CONVENTIONS_")
    ? body.replace("_COMMON_CONVENTIONS_", `${section}\n_COMMON_CONVENTIONS_`)
    : `${body.trimEnd()}\n\n${section}`;
}

// review plan は成果物を再評価しない。grade の評価結果（サイドカー）の位置と完了条件を示し、
// 評価結果を事実として受け取ってタスクの完了可否を判断させる（bps-task-completion）。
function buildReviewPlanMarkdown(
  template: string,
  task: PlanTask,
  deliverable: DeliverableInfo | null,
  criteria: CriteriaItem[],
  vpMap: Map<string, ReviewViewpoint>,
  projectId: string,
  catalogPath: string,
  projectContext: readonly string[],
  resultRef: string,
  stem: string,
  reviewGradeOutcome?: ReviewGradeOutcome,
  locale: OutputLocale = DEFAULT_OUTPUT_LOCALE,
): string {
  const cpm = task.cpm;
  const onCriticalPath = cpm !== undefined && cpm.slack === 0;

  const targets = targetDocIds(projectId, deliverable, task.approach, task.local_id);

  const meta: ExecPlanMeta = {
    id: execDocId(projectId, "xrp", stem),
    type: "exec-plan",
    rulebook: "none",
    task_id: task.id,
    ...(task.name ? { name: task.name } : {}),
    mode: "review",
    status: "ready",
    project_id: projectId,
    ...(task.owner ? { owner: task.owner } : {}),
    ...(onCriticalPath ? { on_critical_path: true as const } : {}),
    ...(task.approach ? { approach: task.approach } : {}),
    ...(targets.length > 0 ? { targets } : {}),
  };

  const refs = deliverableKataRefs(deliverable, task.approach, projectId);
  const applicableCriteria = applicableReviewCriteria(
    criteria,
    vpMap,
    deliverable?.deliverable.rulebook,
  );
  const gradeSubjectPath = gradeFindingTargetPath(task.approach, deliverable, refs);
  const values: Record<string, string> = {
    _FRONTMATTER_: frontmatter(meta),
    _TASK_ID_: task.id,
    _PHASE_DESCRIPTION_: phaseDescriptionText(task),
    _DELIVERABLE_NAME_: deliverableName(deliverable),
    _DELIVERABLE_DEPENDS_ON_: deliverableDependsOn(deliverable, projectId, catalogPath),
    _DELIVERABLE_BASED_ON_: deliverableBasedOn(deliverable, locale),
    _REGISTER_INPUT_: sharedTranslator(locale)("plan.none"),
    _DELIVERABLE_BRIEF_: deliverableBrief(deliverable),
    _PROJECT_CONTEXT_: projectContextSection(
      projectContext,
      deliverable,
      task.approach,
      projectId,
      locale,
    ),
    _DELIVERABLE_OVERVIEW_: deliverableOverview(deliverable),
    _IMPLEMENTATION_EVIDENCE_: implementationEvidence(deliverable, locale),
    _DELIVERABLE_PATH_: deliverablePath(deliverable),
    _RESULT_REF_: resultRef,
    _RULEBOOK_REF_: refs.rulebook,
    _RULEBOOK_INCLUDES_: rulebookIncludesText(
      deliverable?.deliverable.rulebook,
      kataRefTargetKind(deliverable?.deliverable.kind, task.approach),
      projectId,
    ),
    _RECIPE_REF_: refs.recipe,
    _SAMPLE_REF_: refs.sample,
    _TEMPLATE_REF_: refs.template,
    _GRADE_SUBJECT_PATH_: gradeSubjectPath,
    _GRADE_TARGET_: reviewGradeTargetKind({
      approach: task.approach,
      subjectPath: gradeSubjectPath,
      catalogDomain: task.local_id
        ? deliverableCatalogDomain(catalogPath, task.local_id)
        : undefined,
    }),
    _GRADE_RESULT_PATH_: gradeResultRef(projectId, gradeSubjectPath),
    _GRADE_SUMMARY_: [
      reviewGradeSummaryText(projectId, gradeSubjectPath, reviewGradeOutcome, locale),
      kataReviewSummary(
        scheduleKataReviewSubjects(task, deliverable, projectId),
        projectId,
        locale,
      ),
    ]
      .filter(Boolean)
      .join("\n\n"),
    _DONE_CRITERIA_ROWS_: reviewDoneCriteriaRows(applicableCriteria),
  };
  const hasBrief = Boolean(deliverable?.deliverable.brief?.trim());
  const visibleTemplate = hasBrief
    ? template
    : template
        .split("\n")
        .filter((line) => !line.includes("_DELIVERABLE_BRIEF_"))
        .join("\n");
  return expandTemplate(visibleTemplate, values);
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

// Shared per-task plan rendering. Used by the full generatePlans loop and the
// single-task generateSinglePlan (manual re-run support).
type PlanGenContext = {
  executionPath: string;
  projectId: string;
  catalogPath: string;
  vpMap: Map<string, ReviewViewpoint>;
  roleMap: Map<string, RoleDefinition>;
  projectContext: string[];
  templateCache: Map<string, string>;
  // 求める言語（`output_locale`）。雛形が無い文書は、見つかった雛形の言語で作る。
  locale: OutputLocale;
  // runner が review の前段で行った grade の結果。review plan にだけ反映する。
  reviewGradeOutcome?: ReviewGradeOutcome;
};

// A `<repo>:<path>` deliverable is looked up inside its declared repository; an undeclared or
// missing repository counts as a missing document.
function deliverableFileExists(resolvedPath: string, projectId: string): boolean {
  try {
    return existsSync(deliverableFilePath(resolvedPath, projectId));
  } catch {
    return false;
  }
}

export type AuthoringPlanFields = {
  id: string;
  kind: AuthoringKind;
  path: string;
  standardId: string;
  standardPath: string;
  exemplars: Array<{
    id: string;
    name: string;
    path: string;
    currentReference: string;
    catalog: boolean;
  }>;
};

async function writeTaskPlan(
  ctx: PlanGenContext,
  task: PlanTask,
  override?: {
    deliverable?: DeliverableInfo | null;
    outPath?: string;
    stem?: string;
    origin?: TaskOrigin;
    targets?: readonly string[];
    refs?: KataRefs;
    authoring?: AuthoringPlanFields;
    targetDetails?: string;
    registerInput?: readonly string[];
    additionalConditions?: string;
  },
): Promise<string> {
  const mode: TaskMode = task.mode ?? "edit";
  if (
    (isAuthoringApproach(task.approach) || isPlanningApproach(task.approach)) &&
    override?.origin !== "register"
  ) {
    throw new Error(
      `Approach ${task.approach} is register-only because schedule targets cannot express its target contract`,
    );
  }
  const localId = task.local_id;
  const targetLocalIds = [...new Set(task.target_local_ids ?? [])];
  const crossDeliverables = new Map<string, DeliverableInfo>();
  for (const targetLocalId of targetLocalIds) {
    const info = ctx.catalogPath ? findDeliverableInfo(ctx.catalogPath, targetLocalId) : null;
    if (info) crossDeliverables.set(targetLocalId, info);
  }
  const deliverable =
    override?.deliverable !== undefined
      ? override.deliverable
      : localId && ctx.catalogPath
        ? findDeliverableInfo(ctx.catalogPath, localId)
        : null;
  // Keep the existing document-id convention, with a unique stem for each retained run.
  const stem = override?.stem ?? buildInPlaceStem(task.id);
  const records = taskRecordPaths(ctx.executionPath, task.id, stem, override?.origin ?? "schedule");
  const outPath = override?.outPath ?? records.plan;
  mkdirSync(dirname(outPath), { recursive: true });
  const resultRef = repoRelativePath(
    isRunRecordPath(outPath) ? resultForPlan(outPath) : records.result,
  );
  const criteria: CriteriaItem[] = deliverable?.deliverable.done_criteria ?? [];
  if ((task.execution ?? "agent") === "human") {
    throw new Error(
      `Task ${task.id} has execution: human; claim it to create and use its result instead of a plan.`,
    );
  }
  const planTask: PlanTask = { ...task, mode };
  if (
    task.approach === "retrofit" &&
    !deliverable?.catalogless &&
    implementationEvidence(deliverable) === MISSING
  ) {
    throw new Error(
      `Task ${task.id} uses approach: retrofit but the target deliverable has no evidence_refs.`,
    );
  }
  if (
    task.approach === "condense" &&
    (mode !== "edit" ||
      !deliverable?.resolvedPath ||
      !deliverableFileExists(deliverable.resolvedPath, ctx.projectId) ||
      (
        override?.targets ??
        targetDocIdsForTask(ctx.projectId, task, deliverable, crossDeliverables)
      ).length !== 1)
  ) {
    throw new Error(
      `Task ${task.id} uses condense; exactly one existing deliverable and edit mode are required`,
    );
  }
  if (
    task.approach === "cross-deliverable-check" &&
    (mode !== "edit" || (override?.targets ?? targetLocalIds).length < 2)
  ) {
    throw new Error(
      `Task ${task.id} uses cross-deliverable-check; edit mode and at least two documents are required ` +
        `(declare it in cross_deliverable_passes or a register item with two or more targets)`,
    );
  }
  const { text: template, locale } = loadPlanTemplate(
    mode,
    task.approach,
    ctx.templateCache,
    ctx.locale,
  );

  const body =
    mode === "review"
      ? buildReviewPlanMarkdown(
          template,
          planTask,
          deliverable,
          criteria,
          ctx.vpMap,
          ctx.projectId,
          ctx.catalogPath,
          ctx.projectContext,
          resultRef,
          stem,
          ctx.reviewGradeOutcome,
          locale,
        )
      : buildEditPlanMarkdown(
          template,
          planTask,
          deliverable,
          ctx.roleMap,
          ctx.vpMap,
          ctx.projectId,
          ctx.catalogPath,
          ctx.projectContext,
          resultRef,
          stem,
          crossDeliverables,
          override,
          locale,
        );
  const schemaRef = resolveDeliverableSchemaRef(deliverable?.resolvedPath, {
    projectId: ctx.projectId,
  });
  const storage = { executionPath: ctx.executionPath, planPath: outPath };
  const content = `${injectCommonConventions(body, schemaRef, ctx.templateCache, mode, storage, locale).replace(/[\r\n]+$/u, "")}\n`;

  if (task.schedule_file && override?.origin !== "register") {
    await assertPlanMarkdownlint(
      specdojoRootDir(),
      task.id,
      outPath,
      expandPlanConventions(content, dirname(outPath)),
    );
  }

  writeFileSync(outPath, content, "utf8");
  await formatMarkdownFile(outPath);
  return outPath;
}

// Generate the plan for a single agent task without touching other plan files,
// the index, or task state. Human tasks are result-only and are rejected here.
export async function generateSinglePlan(opts: {
  executionPath: string;
  projectId: string;
  catalogPath: string;
  rolesPath?: string;
  viewpointsPath?: string;
  projectContext?: readonly string[];
  task: ReadyTaskView;
  outPath?: string;
  stem?: string;
  reviewGradeOutcome?: ReviewGradeOutcome;
}): Promise<string> {
  if ((opts.task.execution ?? "agent") === "human") {
    throw new Error(
      `Task ${opts.task.id} has execution: human; claim it to create and use its result instead of a plan.`,
    );
  }
  const ctx = newPlanGenContext(opts);
  if (opts.reviewGradeOutcome) ctx.reviewGradeOutcome = opts.reviewGradeOutcome;
  const override =
    opts.outPath || opts.stem
      ? {
          ...(opts.outPath ? { outPath: opts.outPath } : {}),
          ...(opts.stem ? { stem: opts.stem } : {}),
        }
      : undefined;
  return await writeTaskPlan(ctx, { ...opts.task, mode: opts.task.mode ?? "edit" }, override);
}

// Generate a plan directly from a catalog deliverable, independent of the
// schedule. The slug (`<domain>-<local_id>`) names the plan unless `outPath`
// overrides it. CPM is absent for ad-hoc targets; owner is absent unless the
// caller resolves it (e.g. from sch-strategy owner_rules via a track).
export async function generateDeliverablePlan(opts: {
  executionPath: string;
  projectId: string;
  catalogPath: string;
  rolesPath?: string;
  viewpointsPath?: string;
  projectContext?: readonly string[];
  target: ResolvedDeliverable;
  mode?: TaskMode;
  approach?: Approach;
  owner?: string;
  outPath?: string;
  stem?: string;
}): Promise<string> {
  const ctx = newPlanGenContext(opts);
  const task: PlanTask = {
    id: opts.target.slug,
    local_id: opts.target.localId,
    name: opts.target.info.deliverable.name,
    mode: opts.mode ?? "edit",
    ...(opts.approach ? { approach: opts.approach } : {}),
    ...(opts.owner ? { owner: opts.owner } : {}),
    schedule_file: "",
    fifo_rank: 0,
    critical_first_rank: 0,
  };
  return await writeTaskPlan(ctx, task, {
    deliverable: opts.target.info,
    ...(opts.outPath ? { outPath: opts.outPath } : {}),
    ...(opts.stem ? { stem: opts.stem } : {}),
  });
}

// Register items with an approach use the same template and catalog/kata resolution as
// schedule tasks, while keeping register identity and target coverage in the plan metadata.
export async function generateRegisterApproachPlan(opts: {
  executionPath: string;
  projectId: string;
  catalogPath: string;
  rolesPath?: string;
  viewpointsPath?: string;
  projectContext?: readonly string[];
  taskId: string;
  title: string;
  description: string;
  owner?: string;
  approach: Approach;
  targets: readonly string[];
  deliverable?: DeliverableInfo | null;
  refs?: KataRefs;
  authoring?: AuthoringPlanFields;
  /** Rendered target list of a document-set approach. */
  targetDetails?: string;
  registerInput?: readonly string[];
  additionalConditions: string;
  outPath?: string;
  stem: string;
}): Promise<string> {
  const ctx = newPlanGenContext(opts);
  const task: PlanTask = {
    id: opts.taskId,
    name: opts.title,
    description: opts.description,
    mode: "edit",
    approach: opts.approach,
    ...(opts.deliverable ? { local_id: opts.deliverable.deliverable.local_id } : {}),
    ...(opts.owner ? { owner: opts.owner } : {}),
    schedule_file: "",
    fifo_rank: 0,
    critical_first_rank: 0,
  };
  return await writeTaskPlan(ctx, task, {
    deliverable: opts.deliverable ?? null,
    origin: "register",
    targets: opts.targets,
    ...(opts.refs ? { refs: opts.refs } : {}),
    ...(opts.authoring ? { authoring: opts.authoring } : {}),
    ...(opts.targetDetails !== undefined ? { targetDetails: opts.targetDetails } : {}),
    registerInput: opts.registerInput,
    additionalConditions: opts.additionalConditions,
    ...(opts.outPath ? { outPath: opts.outPath } : {}),
    stem: opts.stem,
  });
}

function newPlanGenContext(opts: {
  executionPath: string;
  projectId: string;
  catalogPath: string;
  rolesPath?: string;
  viewpointsPath?: string;
  projectContext?: readonly string[];
}): PlanGenContext {
  return {
    executionPath: opts.executionPath,
    projectId: opts.projectId,
    catalogPath: opts.catalogPath,
    vpMap: opts.viewpointsPath
      ? loadViewpoints(opts.viewpointsPath)
      : new Map<string, ReviewViewpoint>(),
    roleMap: loadRoles(opts.rolesPath),
    projectContext: [
      ...(opts.projectContext ??
        (opts.projectId ? DEFAULT_PROJECT_CONTEXT : ([] as readonly string[]))),
    ],
    templateCache: new Map<string, string>(),
    locale: execOutputLocale(),
  };
}
