import { withPlanConventionsFiles } from "../../shared/plan-conventions.js";
import { appendScopeWaitNotes } from "./change-scope.js";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { documentHeading } from "../../shared/document-headings.js";
import { repoRelative } from "../../shared/git.js";
import { sharedTranslator } from "../../shared/messages/index.js";
import type { OutputLocale } from "../../shared/output-locale.js";
import { execOutputLocale } from "../messages/index.js";
import { changedGradeSources } from "../../grade/changed-sources.js";
import {
  ensureReviewGrade,
  reviewGradeFreshness,
  type ReviewGradeOutcome,
} from "../../review/grade.js";
import { reviewTranslator } from "../../review/messages/index.js";
import { findDeliverableInfo, reviewGradeSummaryText } from "../plans-core.js";
import {
  enforceKataReviewVerdict,
  kataReviewSummary,
  scheduleKataReviewSubjects,
} from "../review-kata.js";
import {
  getOutputLocale,
  loadConfig,
  type AgentProvider,
  type MemberRoster,
  type ProjectMember,
} from "../../shared/specdojo-config.js";
import { autoSelectHint, resolveMemberCommand, type ExecDefaultsConfig } from "../agent-config.js";
import {
  canCompleteTask,
  checkpointEventPaths,
  claimOwnerOf,
  eventsPublishedToSyncBranch,
  foldEventsToState,
  readAllEventFiles,
} from "../events.js";
import { gradeCheckpointPaths } from "../grade-checkpoint.js";
import { pipelineStateLocation, type PipelineStageRole } from "../pipeline-state.js";
import {
  buildInPlaceStem,
  finalizeResultSectionsForDeliverable,
  generateSinglePlan,
  reviewGradeSubject,
  targetDocIdsForScheduledTask,
} from "../plans.js";
import type { RegisterResumeTarget } from "../register-resume.js";
import { captureReviewSubjects, type ReviewSubjectHash } from "../review-subject.js";
import { isResultUnfilled, readResultFrontmatterSnapshot, scaffoldResult } from "../results.js";
import {
  findRunRecord,
  recordPathForRead,
  recordRef,
  recordStem,
  taskRecordPaths,
} from "../run-records.js";
import { buildInitialStateFromStrategy } from "../schedule/initial.js";
import { buildScheduleIndex } from "../schedule/schedule.js";
import { qualifyTaskId } from "../shared.js";
import {
  configuredProductRepos,
  plannedProjectWorktreePath,
  preflightProductBranches,
  productBranchForTask,
} from "../task-repos.js";
import {
  type AgentStageRole,
  type ReadyTaskView,
  type ScheduleIndex,
  type StateSnapshot,
  type TaskMode,
} from "../types.js";
import {
  checkpointAndEnsureWorktree,
  discardStaleExecWorktree,
  refreshWorktreeCheckpoint,
} from "../worktree-ops.js";
import { findExecWorktree, worktreeNameFromTaskId, type ExecWorktree } from "../worktree.js";
import {
  buildExecutorPrompt,
  executorRequirements,
  loadPrompt,
  pathInsideWorktree,
  reportProductWorktrees,
  reporterRequirements,
  resolveReporterAgentCandidates,
} from "./agent.js";
import { integrateLogPath, spawnClaim, spawnRelease } from "./mode-shared.js";
import {
  collectBusyActors,
  pinnedExecutor,
  pinnedReporter,
  resolveAgentOverride,
  resolveExecDefaultsPath,
  resolvePinnedRateLimitRunOptions,
  resolveTaskPhaseContext,
  selectCandidates,
  type AgentRunCandidate,
  type ModeAgentOverrides,
  type PinnedRateLimitRunOptions,
  type ResolvedRequirements,
  type RunOpts,
  type RunResult,
  type StageAgentOverrides,
} from "./shared.js";

export type PreparedTask = {
  onScopeIntegrated?: () => Promise<void>;
  task: ReadyTaskView;
  // The actor that ran the latest agent stage. Fallback and stage overrides may replace it.
  actor: string;
  // The actor that holds the claim this runner made or resumed. Lifecycle events (complete /
  // block) use it so a stage run by another agent still passes the same-actor guard.
  claimActor: string;
  agentCandidates: AgentRunCandidate[];
  plan: string;
  prompt: string;
  worktree: ExecWorktree;
  resultPath?: string;
  resultScaffold?: Record<string, unknown>;
  // Root-side copies of the execution checkpoint (plan / result / claim event). The exec branch
  // holds the commit; the root keeps these uncommitted until the merge releases them.
  checkpointPaths?: string[];
  priorLimitAttempts?: number;
  pipelineRunId?: string;
  pipelineResumeStage?: PipelineStageRole;
  pipelineStateRef?: string;
  initialChangeTargets?: readonly string[];
  resumeHandoff?: readonly string[];
  reporterCandidates?: AgentRunCandidate[];
  executorRateLimitOptions?: PinnedRateLimitRunOptions;
  reporterRateLimitOptions?: PinnedRateLimitRunOptions;
  // Runner-side grade before the review plan; a failed grade blocks completion (PJR-M18B).
  reviewGradeOutcome?: ReviewGradeOutcome;
  // Grade sidecars refreshed into a resumed review worktree. Executor evidence from before the
  // refresh judged an older grade, so the reporter must not reuse it (PJR-ZSRD).
  reviewGradeRefreshed?: readonly string[];
  // Review subjects of the integration checkout when the review started (PJR-XFPZ).
  reviewSubjects?: ReviewSubjectHash[];
};

export type PlanGenPaths = {
  catalogPath?: string;
  rolesPath?: string;
  viewpointsPath?: string;
  projectContext?: string[];
};

export function findClaimEventPath(
  schedulePath: string,
  taskId: string,
  worktreeRef?: { repoRoot: string; worktreePath: string },
): string | null {
  const claims = readAllEventFiles(schedulePath).filter(
    (item) => item.event.task_id === taskId && item.event.type === "claim",
  );
  // Sync-published claims live in the sync worktree and never in the exec worktree, so the
  // latest claim on the sync branch is the one this run holds (PJR-3Z3D).
  if (
    worktreeRef &&
    existsSync(worktreeRef.worktreePath) &&
    !eventsPublishedToSyncBranch(schedulePath)
  ) {
    for (let i = claims.length - 1; i >= 0; i -= 1) {
      const candidate = claims[i]!.path;
      if (
        existsSync(pathInsideWorktree(worktreeRef.repoRoot, worktreeRef.worktreePath, candidate))
      ) {
        return candidate;
      }
    }
  }
  return claims[claims.length - 1]?.path ?? null;
}

// review フェーズの前段で runner が対象文書へ grade を実行する（PJR-KCMH、PJR-2ZVS 3.6）。
// executor には実行させない。評価結果が最新（内容と、依存先・型などの根拠が
// 評価の時点と同じ）なら再実行しない。
// grade は失敗すると再試行する。それでも失敗した場合も review は止めず、結果を plan に示すが、
// runner はそのタスクを done にせず blocked にする（PJR-M18B）。
export async function gradeBeforeReviewPlan(params: {
  task: ReadyTaskView;
  projectId: string | undefined;
  catalogPath: string | undefined;
  repoRoot: string;
  dryRun: boolean;
  by?: string;
  execDefaultsPath?: string;
}): Promise<ReviewGradeOutcome | undefined> {
  const { task, projectId } = params;
  if ((task.mode ?? "edit") !== "review" || !projectId) return undefined;
  const locale = getOutputLocale(loadConfig(params.repoRoot).config);
  const subject = reviewGradeSubject(params.catalogPath ?? "", task, projectId);
  if (!subject) {
    process.stdout.write("  [grade] skipped: grade subject is not resolvable\n");
  }
  if (subject)
    process.stdout.write(`  [grade] checking ${subject.path} (--target ${subject.target})\n`);
  const outcome: ReviewGradeOutcome = subject
    ? await ensureReviewGrade({
        taskId: qualifyTaskId(projectId, task.id),
        projectId,
        subjectPath: subject.path,
        target: subject.target,
        repoRoot: params.repoRoot,
        dryRun: params.dryRun,
        by: params.by,
        execDefaultsPath: params.execDefaultsPath,
        locale,
        checkSources: changedGradeSources,
      })
    : { action: "not-run", detail: reviewTranslator(locale)("grade.unresolvedPath") };
  const deliverable =
    task.local_id && params.catalogPath
      ? findDeliverableInfo(params.catalogPath, task.local_id)
      : null;
  for (const kata of scheduleKataReviewSubjects(task, deliverable, projectId)) {
    if (kata.path === subject?.path && subject?.target === "kata") continue;
    process.stdout.write(`  [grade] checking ${kata.label}: ${kata.path} (--target kata)\n`);
    const kataOutcome = await ensureReviewGrade({
      taskId: qualifyTaskId(projectId, task.id),
      projectId,
      subjectPath: kata.path === "_MISSING_" ? "" : kata.path,
      target: "kata",
      repoRoot: params.repoRoot,
      dryRun: params.dryRun,
      by: params.by,
      execDefaultsPath: params.execDefaultsPath,
      locale,
      checkSources: changedGradeSources,
    });
    if (kataOutcome.action === "failed" || kataOutcome.action === "not-run") {
      process.stdout.write(`  [grade] ${kata.label}: ${kataOutcome.detail}\n`);
    }
  }
  const summary =
    outcome.action === "skipped"
      ? "skipped: the stored grade is current (content and sources unchanged)"
      : outcome.action === "executed"
        ? `executed: run id ${outcome.runId}`
        : outcome.action === "failed"
          ? `failed after ${outcome.attempts} attempt(s): run id ${outcome.runId}; ${outcome.detail}`
          : `not run: ${outcome.detail}`;
  process.stdout.write(`  [grade] ${summary}\n`);
  return outcome;
}

// Every document that the review judges: the graded subject, the targets of a task on a set of
// deliverables, and the kata of a kata schedule. Empty for tasks that are not reviews.
export function reviewSubjectPaths(params: {
  task: ReadyTaskView;
  projectId: string | undefined;
  catalogPath: string | undefined;
}): string[] {
  const { task, projectId, catalogPath } = params;
  if ((task.mode ?? "edit") !== "review") return [];
  const deliverableOf = (localId: string | undefined): ReturnType<typeof findDeliverableInfo> =>
    localId && catalogPath ? findDeliverableInfo(catalogPath, localId) : null;
  const paths = [
    reviewGradeSubject(catalogPath ?? "", task, projectId)?.path,
    ...(task.target_local_ids ?? []).map((localId) => deliverableOf(localId)?.resolvedPath),
    ...scheduleKataReviewSubjects(task, deliverableOf(task.local_id), projectId).map(
      (kata) => kata.path,
    ),
  ].filter((path): path is string => !!path && path !== "_MISSING_");
  return [...new Set(paths)];
}

// Root-side grade sidecars of the deliverable and kata subjects that the review judges.
export function reviewGradeSidecarPaths(params: {
  task: ReadyTaskView;
  projectId: string;
  catalogPath: string | undefined;
  repoRoot: string;
}): string[] {
  const { task, projectId } = params;
  const deliverable =
    task.local_id && params.catalogPath
      ? findDeliverableInfo(params.catalogPath, task.local_id)
      : null;
  const subjectPaths = [
    reviewGradeSubject(params.catalogPath ?? "", task, projectId)?.path,
    ...scheduleKataReviewSubjects(task, deliverable, projectId).map((kata) => kata.path),
  ].filter((path): path is string => !!path && path !== "_MISSING_");
  const sidecars = subjectPaths.flatMap((subjectPath) => {
    const freshness = reviewGradeFreshness({ subjectPath, projectId, rootDir: params.repoRoot });
    return "sidecarPath" in freshness && freshness.sidecarPath ? [freshness.sidecarPath] : [];
  });
  return [...new Set(sidecars)].sort();
}

// Repo-relative result sidecars of this task's own subjects. Tasks without a project own none.
function taskGradeResultPaths(params: {
  task: ReadyTaskView;
  projectId: string | undefined;
  catalogPath: string | undefined;
  repoRoot: string;
}): string[] {
  if (!params.projectId) return [];
  return reviewGradeSidecarPaths({ ...params, projectId: params.projectId }).map((path) =>
    repoRelative(params.repoRoot, resolve(params.repoRoot, path)),
  );
}

/**
 * A resumed review reuses the exec branch, which still holds the grade from its first checkpoint.
 * Bring the grade the runner just checked into the branch so the review agent and the completion
 * check judge the same grade as the runner (PJR-ZSRD). Returns the refreshed repo-relative paths.
 */
export async function refreshReviewGradeCheckpoint(params: {
  task: ReadyTaskView;
  projectId: string | undefined;
  catalogPath: string | undefined;
  repoRoot: string;
  worktree: ExecWorktree;
  failureLogPath?: string;
}): Promise<string[]> {
  const { task, projectId } = params;
  if ((task.mode ?? "edit") !== "review" || !projectId) return [];
  const refreshed = await refreshWorktreeCheckpoint({
    repoRoot: params.repoRoot,
    worktreePath: params.worktree.path,
    paths: reviewGradeSidecarPaths({ ...params, projectId }),
    commitMessage: `exec(${task.id}): refresh grade before resumed review`,
    failureLogPath: params.failureLogPath,
  });
  for (const path of refreshed) process.stdout.write(`  [grade] refreshed in worktree: ${path}\n`);
  return refreshed;
}

// The stored plan keeps the grade summary of its first run. Tell the resumed review which grade
// the runner checked now so it does not judge from the outdated section.
export function resumedReviewGradeNote(
  task: ReadyTaskView,
  projectId: string,
  catalogPath: string | undefined,
  outcome: ReviewGradeOutcome | undefined,
  locale: OutputLocale = execOutputLocale(),
): string {
  const subject = reviewGradeSubject(catalogPath ?? "", task, projectId);
  const deliverable =
    task.local_id && catalogPath ? findDeliverableInfo(catalogPath, task.local_id) : null;
  const summary = [
    subject ? reviewGradeSummaryText(projectId, subject.path, outcome, locale) : "",
    kataReviewSummary(scheduleKataReviewSubjects(task, deliverable, projectId), projectId, locale),
  ]
    .filter(Boolean)
    .join("\n\n");
  return [
    `## ${documentHeading("resumedGrade", locale)}`,
    "",
    sharedTranslator(locale)("plan.resume.grade", {
      section: documentHeading("gradeResult", locale),
    }),
    "",
    summary,
  ].join("\n");
}

export function enforceScheduleKataReview(params: {
  task: ReadyTaskView;
  catalogPath: string | undefined;
  resultPath: string;
  projectId: string | undefined;
  rootDir: string;
}): void {
  if (params.task.mode !== "review" || !params.projectId) return;
  const deliverable =
    params.task.local_id && params.catalogPath
      ? findDeliverableInfo(params.catalogPath, params.task.local_id)
      : null;
  enforceKataReviewVerdict(
    params.resultPath,
    scheduleKataReviewSubjects(params.task, deliverable, params.projectId),
    params.projectId,
    params.rootDir,
  );
}

export async function prepareSingleTask(
  task: ReadyTaskView,
  projectId: string | undefined,
  repoRoot: string,
  schedulePath: string,
  executionPath: string,
  roster: MemberRoster | null,
  localIdToPhaseSets: Map<string, string[]>,
  phaseSetSuffixToId: Map<string, string>,
  agentNicknameOverride: string | undefined,
  modeAgentOverrides: ModeAgentOverrides,
  stageAgentOverrides: StageAgentOverrides,
  actorOverride: string | undefined,
  dryRun: boolean,
  skipClaim: boolean,
  worktreeBase: string,
  planGenPaths: PlanGenPaths,
  execDefaults: ExecDefaultsConfig,
  hasProviderCapacity?: (provider?: AgentProvider) => boolean,
  pipelineResume?: {
    stage?: AgentStageRole;
    stateRef?: string;
    executorTarget?: Extract<RegisterResumeTarget, { stage: "executor" }>;
    worktree?: ExecWorktree;
  },
  rateLimitOverrides: Pick<
    RunOpts,
    | "onRateLimit"
    | "fallbackExecutorBy"
    | "fallbackReporterBy"
    | "ignoreFallbackToSameAgent"
    | "execDefaults"
    | "agentConfig"
    | "changeScopeWaits"
  > = {},
): Promise<PreparedTask | RunResult | "deferred"> {
  const mode = task.mode ?? "edit";
  process.stdout.write(`Task: ${task.id}${task.name ? ` — ${task.name}` : ""}  [${mode}]\n`);

  if (!task.agent_pipeline && (stageAgentOverrides.executor || stageAgentOverrides.reporter)) {
    process.stdout.write("  --executor-by / --reporter-by require an agent_pipeline task.\n");
    return "failure";
  }

  // Mode-specific overrides (--edit-by / --review-by) let nightly batch runs route edit and
  // review to different agents (e.g. local LLMs) without editing the roster. They take an agent
  // nickname whose command is resolved from agent-members.yaml; a mode without an override falls back
  // to normal auto-selection.
  // A human task runs automatically only with an explicit per-task agent (--by, a stage executor
  // override, or an agent pinned on the task). Mode-level --edit-by / --review-by apply to every
  // task of that mode and must not pull human tasks into plan generation.
  const hasExplicitAgent = Boolean(
    agentNicknameOverride ||
    stageAgentOverrides.executor ||
    pinnedExecutor(task) ||
    (pipelineResume && skipClaim),
  );
  if ((task.execution ?? "agent") === "human" && !hasExplicitAgent) {
    process.stdout.write(
      `  Task "${task.name ?? task.id}" (${task.id}) has execution: human.\n` +
        `  This task requires human execution. Use --by <nickname> to override.\n`,
    );
    return "failure";
  }

  const overrideResolution = resolveAgentOverride(
    mode,
    task.agent_pipeline
      ? (stageAgentOverrides.executor ?? agentNicknameOverride ?? pinnedExecutor(task))
      : (agentNicknameOverride ?? pinnedExecutor(task)),
    modeAgentOverrides,
    roster,
    execDefaults,
    task.agent_pipeline ? "executor" : undefined,
  );
  if (overrideResolution.kind === "error") {
    process.stdout.write(`  ${overrideResolution.message}\n`);
    return "failure";
  }
  const agentCandidates: AgentRunCandidate[] =
    overrideResolution.kind === "command"
      ? [
          {
            command: overrideResolution.command,
            actor: overrideResolution.actor,
            provider: overrideResolution.provider,
          },
        ]
      : [];
  let actor = actorOverride ?? "auto-agent";
  if (
    overrideResolution.kind === "command" &&
    overrideResolution.actor &&
    (!skipClaim || (Boolean(stageAgentOverrides.executor) && pipelineResume?.stage !== "reporter"))
  ) {
    actor = overrideResolution.actor;
  }

  if (agentCandidates.length === 0) {
    // Human tasks cannot be run automatically without an explicit registered agent override.
    if ((task.execution ?? "agent") === "human") {
      process.stdout.write(
        `  Task "${task.name ?? task.id}" (${task.id}) has execution: human.\n` +
          `  This task requires human execution. Use --by <nickname> to override.\n`,
      );
      return "failure";
    }

    const phaseCtx = resolveTaskPhaseContext(task, localIdToPhaseSets, phaseSetSuffixToId);
    if (!phaseCtx) {
      process.stdout.write(
        `  Cannot resolve phase context for "${task.name ?? task.id}": not found in sch-strategy files\n`,
      );
      return "failure";
    }

    const requirements: ResolvedRequirements = executorRequirements(task) ?? {
      capabilities: task.capabilities ?? [],
      proficiency: task.proficiency,
    };

    const busyActors = collectBusyActors(schedulePath);
    const candidates = selectCandidates(requirements, roster, mode, busyActors, execDefaults);
    if (candidates.length === 0) {
      process.stdout.write(
        `  No agents found for mode: ${mode}, capabilities: [${requirements.capabilities.join(", ")}]${requirements.proficiency ? `, proficiency: ${requirements.proficiency}` : ""}${requirements.stage_role ? `, stage_role: ${requirements.stage_role}` : ""}${autoSelectHint(execDefaults)}\n`,
      );
      return "failure";
    }

    // Per-provider concurrency caps (exec-defaults providers.<name>.max_concurrency) drop any
    // candidate whose provider already reached its limit this round. If a non-capped provider
    // remains it becomes the primary; if every candidate's provider is at capacity, defer the
    // task to a later round before claiming or setting up its worktree.
    const available = hasProviderCapacity
      ? candidates.filter((c) => hasProviderCapacity(c.provider))
      : candidates;
    if (available.length === 0) {
      process.stdout.write(
        `  [run] deferred: ${task.id} — all candidate providers at concurrency cap this round\n`,
      );
      return "deferred";
    }

    // Expand each candidate's launch command. A broken provider template (unresolved
    // placeholder, ambiguous command_params) skips that candidate with a warning so a
    // misconfigured provider does not block fallback to other providers.
    const runnable: ProjectMember[] = [];
    for (const candidate of available) {
      try {
        const command = resolveMemberCommand(execDefaults, candidate);
        if (!command) continue;
        agentCandidates.push({
          command,
          actor: candidate.nickname,
          provider: candidate.provider,
        });
        runnable.push(candidate);
      } catch (error) {
        process.stdout.write(
          `  Skipping ${candidate.nickname}: ${error instanceof Error ? error.message : String(error)}\n`,
        );
      }
    }
    if (runnable.length === 0) {
      process.stdout.write(
        `  No agent with a resolvable command for mode: ${mode} (check providers.<provider>.command_template in exec-defaults.yaml)\n`,
      );
      return "failure";
    }
    if (!actorOverride) actor = runnable[0].nickname;
    process.stdout.write(
      `  Phase: ${phaseCtx.phaseSet}/${phaseCtx.phaseId}  Mode: ${mode}  Agent: ${runnable[0].nickname}\n`,
    );
  }

  let reporterCandidates: AgentRunCandidate[] | undefined;
  let reporterPinned = false;
  if (task.agent_pipeline) {
    const requirements = reporterRequirements(task);
    const reporterNickname = stageAgentOverrides.reporter ?? pinnedReporter(task);
    reporterPinned = !!reporterNickname || !!pipelineResume;
    reporterCandidates = resolveReporterAgentCandidates(
      task,
      roster,
      execDefaults,
      collectBusyActors(schedulePath),
      reporterNickname,
    );
    if (reporterCandidates.length === 0) {
      process.stdout.write(
        `  No agents found for reporter stage${requirements?.proficiency ? `, proficiency: ${requirements.proficiency}` : ""}\n`,
      );
      return "failure";
    }
  }

  const executorRateLimitOptions =
    overrideResolution.kind === "command" || !!pipelineResume
      ? resolvePinnedRateLimitRunOptions(
          rateLimitOverrides,
          execDefaults,
          roster,
          "executor",
          agentCandidates[0],
        )
      : undefined;
  const reporterRateLimitOptions =
    reporterPinned && reporterCandidates?.[0]
      ? resolvePinnedRateLimitRunOptions(
          rateLimitOverrides,
          execDefaults,
          roster,
          "reporter",
          reporterCandidates[0],
        )
      : undefined;

  // A resumed claim stays with the actor that already holds it, even when a stage override
  // selects another agent to run.
  const claimActor = skipClaim ? (actorOverride ?? actor) : actor;

  // The runner grades before any review agent starts, including an executor resume (PJR-ZSRD).
  const reviewGradeOutcome = await gradeBeforeReviewPlan({
    task,
    projectId,
    catalogPath: planGenPaths.catalogPath,
    repoRoot,
    dryRun,
    by: agentCandidates[0]?.actor,
    execDefaultsPath: resolveExecDefaultsPath(rateLimitOverrides, schedulePath),
  });
  const subjectPaths = dryRun
    ? []
    : reviewSubjectPaths({ task, projectId, catalogPath: planGenPaths.catalogPath });
  const reviewSubjects = captureReviewSubjects(subjectPaths, repoRoot, {
    projectId,
    executionPath,
  });
  const withResumedGradeNote = (text: string, refreshed: readonly string[]): string =>
    refreshed.length > 0 && projectId
      ? `${text.trimEnd()}\n\n${resumedReviewGradeNote(task, projectId, planGenPaths.catalogPath, reviewGradeOutcome)}\n`
      : text;

  if (pipelineResume?.executorTarget) {
    const { executorTarget, worktree } = pipelineResume;
    if (!worktree) throw new Error(`no exec worktree to resume executor for ${task.id}`);
    const worktreeExecutionPath = pathInsideWorktree(repoRoot, worktree.path, executionPath);
    const refreshed = dryRun
      ? []
      : await refreshReviewGradeCheckpoint({
          task,
          projectId,
          catalogPath: planGenPaths.catalogPath,
          repoRoot,
          worktree,
        });
    const storedPlan = loadPrompt(worktreeExecutionPath, task.id);
    const planPrompt = storedPlan ? withResumedGradeNote(storedPlan, refreshed) : storedPlan;
    const resultPath = recordPathForRead(executionPath, "result", task.id);
    const worktreeResultPath = pathInsideWorktree(repoRoot, worktree.path, resultPath);
    if (!planPrompt || !existsSync(resultPath) || !existsSync(worktreeResultPath)) {
      throw new Error(`plan or result is missing for executor resume: ${task.id}`);
    }
    const claimEventPath = findClaimEventPath(schedulePath, task.id, {
      repoRoot,
      worktreePath: worktree.path,
    });
    if (!claimEventPath) throw new Error(`claim event is missing for executor resume: ${task.id}`);
    reportProductWorktrees(worktree);
    return {
      task,
      actor,
      claimActor,
      agentCandidates,
      plan: planPrompt,
      prompt: buildExecutorPrompt(planPrompt, execDefaults.pipeline?.parent_validations),
      worktree,
      resultPath,
      resultScaffold: readResultFrontmatterSnapshot(resultPath),
      checkpointPaths: withPlanConventionsFiles([
        recordPathForRead(executionPath, "plan", task.id),
        resultPath,
        ...checkpointEventPaths(schedulePath, [claimEventPath]),
        ...gradeCheckpointPaths(
          { repoRoot, executionPath },
          taskGradeResultPaths({
            task,
            projectId,
            catalogPath: planGenPaths.catalogPath,
            repoRoot,
          }),
        ),
      ]),
      pipelineRunId: executorTarget.runId,
      pipelineResumeStage: "executor",
      pipelineStateRef: executorTarget.stateRef,
      initialChangeTargets: executorTarget.initialChanges,
      resumeHandoff: executorTarget.handoff,
      reporterCandidates,
      executorRateLimitOptions,
      reporterRateLimitOptions,
      ...(reviewGradeOutcome ? { reviewGradeOutcome } : {}),
      ...(refreshed.length > 0 ? { reviewGradeRefreshed: refreshed } : {}),
      ...(reviewSubjects.length > 0 ? { reviewSubjects } : {}),
    };
  }

  // Plans are generated on demand here; `exec refresh` does not manage them.
  const existingPlan = skipClaim ? findRunRecord(executionPath, "plan", task.id) : null;
  const plannedPath =
    existingPlan ?? taskRecordPaths(executionPath, task.id, buildInPlaceStem(task.id)).plan;
  if (!dryRun && !existingPlan)
    await generateSinglePlan({
      executionPath,
      projectId: projectId ?? "",
      catalogPath: planGenPaths.catalogPath ?? "",
      rolesPath: planGenPaths.rolesPath,
      viewpointsPath: planGenPaths.viewpointsPath,
      projectContext: planGenPaths.projectContext,
      task,
      ...(reviewGradeOutcome ? { reviewGradeOutcome } : {}),
    });

  if (!dryRun)
    appendScopeWaitNotes(
      recordPathForRead(executionPath, "plan", task.id),
      rateLimitOverrides.changeScopeWaits,
    );
  const planPrompt = dryRun ? "" : (loadPrompt(executionPath, task.id) ?? "");
  if (!dryRun && !planPrompt) {
    process.stdout.write(`  Plan not found for ${task.id}.\n`);
    return "failure";
  }
  const prompt =
    task.agent_pipeline && !dryRun
      ? buildExecutorPrompt(planPrompt, execDefaults.pipeline?.parent_validations)
      : planPrompt;
  const pipelineRunId =
    task.agent_pipeline && !dryRun
      ? recordStem(recordPathForRead(executionPath, "plan", task.id))
      : undefined;

  const worktreeTaskId = qualifyTaskId(projectId, task.id);
  const worktreeName = worktreeNameFromTaskId(worktreeTaskId);
  // PJR-98G4: repos を宣言した project では <base>/<task>/project/ と <base>/<task>/<repo>/ を作る。
  const products = configuredProductRepos(schedulePath).map((product) => ({
    ...product,
    branch: productBranchForTask(product, worktreeTaskId, skipClaim),
  }));
  preflightProductBranches(products, worktreeTaskId);

  if (dryRun) {
    const worktree: ExecWorktree = {
      path: plannedProjectWorktreePath(worktreeBase, worktreeTaskId, products),
      branch: `exec/${worktreeName}`,
      name: worktreeName,
      created: false,
    };
    process.stdout.write(`  [run] would setup: worktree ${worktree.path} (${worktree.branch})\n`);
    for (const product of products) {
      process.stdout.write(
        `  [run] would setup: worktree ${join(worktreeBase, worktreeName, product.name)} ` +
          `(${productBranchForTask(product, worktreeTaskId)} in ${product.repoRoot})\n`,
      );
    }
    const claimMsg = skipClaim
      ? `  [dry-run] already claimed: ${task.id} as ${actor} (skip claim)`
      : `  [dry-run] would claim: ${task.id} as ${actor}`;
    process.stdout.write(claimMsg + "\n");
    process.stdout.write(`  [dry-run] Command: ${agentCandidates[0]?.command ?? ""}\n`);
    process.stdout.write(`  [dry-run] CWD: ${worktree.path}\n`);
    process.stdout.write(`  [dry-run] Plan: ${plannedPath}\n`);
    return {
      task,
      actor,
      claimActor,
      agentCandidates,
      plan: planPrompt,
      prompt,
      worktree,
      pipelineRunId,
      pipelineResumeStage: pipelineResume?.stage,
      pipelineStateRef: pipelineResume?.stateRef,
      reporterCandidates,
      executorRateLimitOptions,
      reporterRateLimitOptions,
      ...(reviewGradeOutcome ? { reviewGradeOutcome } : {}),
    };
  }

  if (skipClaim) {
    process.stdout.write(`  Already claimed: ${task.id} as ${actor}\n`);
  } else {
    process.stdout.write(`  Claiming: ${task.id} as ${actor}\n`);
    if (!spawnClaim(projectId, task.id, actor)) {
      process.stdout.write(`  Claim failed: ${task.id}\n`);
      return "failure";
    }
  }

  const planRef = recordRef(executionPath, recordPathForRead(executionPath, "plan", task.id));
  const startedAt = new Date().toISOString();
  const finalizeSections =
    task.approach === "finalize" || task.approach === "bootstrap-finalize"
      ? finalizeResultSectionsForDeliverable(
          planGenPaths.catalogPath ?? "",
          task.local_id,
          task.approach,
        )
      : undefined;
  const targets = targetDocIdsForScheduledTask(
    planGenPaths.catalogPath ?? "",
    task,
    projectId ?? "",
  );
  const { resultPath } = await scaffoldResult({
    executionPath,
    taskId: task.id,
    mode: task.mode ?? "edit",
    projectId: projectId ?? "",
    planRef,
    agent: actor,
    startedAt,
    ...(task.approach ? { approach: task.approach } : {}),
    ...(targets ? { targets } : {}),
    ...(finalizeSections ? { finalizeSections } : {}),
  });

  // Keep the execution checkpoint visible at root, but commit it only on the exec branch. The
  // successful merge later brings plan/result/claim and deliverables to root in one first-parent
  // commit (see runPreparedTask).
  const existingWorktree = skipClaim ? findExecWorktree(repoRoot, worktreeTaskId) : null;
  const claimEventPath = findClaimEventPath(
    schedulePath,
    task.id,
    existingWorktree ? { repoRoot, worktreePath: existingWorktree.path } : undefined,
  );
  if (!claimEventPath) {
    process.stdout.write(`  Claim event not found for ${task.id}\n`);
    return "failure";
  }

  const checkpointPaths = withPlanConventionsFiles([
    recordPathForRead(executionPath, "plan", task.id),
    resultPath,
    ...checkpointEventPaths(schedulePath, [claimEventPath]),
    ...gradeCheckpointPaths(
      { repoRoot, executionPath },
      taskGradeResultPaths({ task, projectId, catalogPath: planGenPaths.catalogPath, repoRoot }),
    ),
  ]);
  const checkpointFailureLogPath = pipelineRunId
    ? integrateLogPath(
        pipelineStateLocation({
          repoRoot,
          worktreePath: repoRoot,
          executionPath,
          taskId: task.id,
          runId: pipelineRunId,
        }).path,
      )
    : undefined;
  let worktree: ExecWorktree;
  try {
    // A fresh claim (not a resume) of a task that still owns an exec worktree/branch means a prior
    // lifecycle left residue. Discard it so the checkpoint commit below runs and the root scaffold
    // is committed instead of stranded as untracked changes that later trip the merge-back guard.
    // It runs inside the try because saving the residue can fail, which must release the claim.
    if (!skipClaim) {
      const discarded = discardStaleExecWorktree({
        context: { repoRoot, schedulePath, executionPath },
        worktreeTaskId,
        products,
      });
      if (discarded) {
        process.stdout.write(`  [run] discarded stale worktree/branch: ${discarded}\n`);
      }
    }
    worktree = await checkpointAndEnsureWorktree({
      context: { repoRoot, schedulePath, executionPath },
      worktreeTaskId,
      base: worktreeBase,
      checkpointPaths,
      commitMessage: `exec(${task.id}): prepare execution`,
      products,
      failureLogPath: checkpointFailureLogPath,
    });
  } catch (error) {
    // We claimed this task in this call (skipClaim is false); the checkpoint failed, so release the
    // claim (doing → todo). Otherwise the task is stranded in "doing" with no worktree and drops out
    // of ready.json. Resumed tasks (skipClaim) were already doing, so leave their state untouched.
    if (!skipClaim) {
      spawnRelease(projectId, task.id, actor, "rollback: checkpoint failed");
      process.stdout.write(`  Claim rolled back (checkpoint failed): ${task.id}\n`);
    }
    throw error;
  }
  const setupAction = worktree.created ? "setup" : "reuse";
  process.stdout.write(`  [run] ${setupAction}: worktree ${worktree.path} (${worktree.branch})\n`);
  reportProductWorktrees(worktree);
  // A fresh claim checkpoints the current grade; a resume keeps the branch and needs a refresh.
  const reviewGradeRefreshed = skipClaim
    ? await refreshReviewGradeCheckpoint({
        task,
        projectId,
        catalogPath: planGenPaths.catalogPath,
        repoRoot,
        worktree,
        failureLogPath: checkpointFailureLogPath,
      })
    : [];

  return {
    task,
    actor,
    claimActor,
    agentCandidates,
    plan: withResumedGradeNote(planPrompt, reviewGradeRefreshed),
    prompt: withResumedGradeNote(prompt, reviewGradeRefreshed),
    worktree,
    resultPath,
    resultScaffold: readResultFrontmatterSnapshot(resultPath),
    checkpointPaths,
    pipelineRunId,
    pipelineResumeStage: pipelineResume?.stage,
    pipelineStateRef: pipelineResume?.stateRef,
    reporterCandidates,
    executorRateLimitOptions,
    reporterRateLimitOptions,
    ...(reviewGradeOutcome ? { reviewGradeOutcome } : {}),
    ...(reviewGradeRefreshed.length > 0 ? { reviewGradeRefreshed } : {}),
    ...(reviewSubjects.length > 0 ? { reviewSubjects } : {}),
  };
}

// An agent can exit 0 without doing the work (e.g. a permission-denied tool call is fed back as a
// tool error and the model ends its turn normally). The agent's core duty is to fill the result while
// preserving its scaffold frontmatter, so treat an incomplete or modified result as a block on exit 0. This
// mirrors the in-place guard in runInPlaceMode; on the worktree path it also prevents an empty task
// from being committed, merged, and unblocking downstream tasks. Only a successful run is reconsidered;
// rate-limit and failure outcomes pass through unchanged.
export function downgradeUnfilledResult(
  agentResult: RunResult,
  resultPath: string | undefined,
  mode: TaskMode,
  scaffoldFrontmatter?: Record<string, unknown>,
  originalScaffoldFrontmatter?: Record<string, unknown>,
): { result: RunResult; unfilledBlock: boolean } {
  if (
    agentResult === "success" &&
    resultPath &&
    isResultUnfilled(resultPath, mode, scaffoldFrontmatter, originalScaffoldFrontmatter)
  ) {
    return { result: "failure", unfilledBlock: true };
  }
  return { result: agentResult, unfilledBlock: false };
}

export function checkCompletionBeforeIntegration(
  schedule: ScheduleIndex,
  snapshot: StateSnapshot,
  taskId: string,
  actor: string,
): { ok: boolean; reason?: string } {
  return canCompleteTask(schedule, snapshot, taskId, actor);
}

// `otherClaimOwner` is set when the task is still doing but another actor holds its claim.
export function readCompletionPreflight(
  schedulePath: string,
  taskId: string,
  actor: string,
): { ok: boolean; reason?: string; otherClaimOwner?: string } {
  try {
    const schedule = buildScheduleIndex(schedulePath);
    const events = readAllEventFiles(schedulePath);
    const initialTasks = buildInitialStateFromStrategy(schedulePath, schedule);
    const snapshot = foldEventsToState(events, schedule, schedulePath, initialTasks);
    const check = checkCompletionBeforeIntegration(schedule, snapshot, taskId, actor);
    const taskState = snapshot.tasks[taskId];
    const owner = taskState?.state === "doing" ? claimOwnerOf(taskState) : undefined;
    return !check.ok && owner && owner !== actor ? { ...check, otherClaimOwner: owner } : check;
  } catch (error) {
    return {
      ok: false,
      reason: `could not validate current task state: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}
