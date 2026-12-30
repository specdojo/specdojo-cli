import { readFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import type { ExecDefaultsConfig, ProviderConcurrencyGate } from "../agent-config.js";
import {
  enforceExecutorReportContract,
  executorCompletionFailure,
  recordExecutorEvidence,
  recordParentValidationFailureOutput,
  recordReporterFailureOutput,
  recordReporterStderrOutput,
  snapshotWorktreeChanges,
  writeExecutorEvidence,
  type ExecEvidence,
} from "../evidence.js";
import {
  failedParentValidationReason,
  hasRecordedParentValidations,
  parentValidationRoots,
  parentValidationSelectionForEvidence,
  replaceParentValidationResults,
} from "../parent-validation.js";
import {
  createPipelineState,
  pipelineStateLocation,
  updatePipelineStage,
  writePipelineState,
  type PipelineResumeNote,
  type PipelineState,
  type PipelineStageState,
} from "../pipeline-state.js";
import {
  deriveReporterFacts,
  evidenceForReporter,
  runReporterWithFormatRetry,
  type ReporterEvidence,
} from "../reporter.js";
import { mechanicalEditReporterOutput } from "../mechanical-result.js";
import { execOutputLocale } from "../messages/index.js";
import { readResultFrontmatterSnapshot, renderReporterResult } from "../results.js";
import {
  isRunRecordPath,
  recordStem,
  snapshotRunAttempt,
  VALIDATION_METRICS_FILE,
} from "../run-records.js";
import { randomHex } from "../shared.js";
import {
  emptyExecutorRunFailure,
  executorOutcomeFailure,
  targetedProductRepos,
} from "../executor-outcome-checks.js";
import {
  withProductCommitLanguagePrompt,
  type ProductCommitLanguageRequest,
} from "../product-commit-language.js";
import {
  withProductCommitSubjectPrompt,
  type ProductCommitSubjectRequest,
} from "../product-commit-subject.js";
import {
  productHasPendingWork,
  withProductRepoPrompt,
  type ProductCommitBodyRequest,
} from "../task-repos.js";
import type { TaskMode } from "../types.js";
import { worktreeStatusPaths } from "../worktree-ops.js";
import type { ProductWorktree } from "../worktree.js";
import {
  agentEnvironment,
  appendParentValidationsToExecutorEvidence,
  buildExecutorPrompt,
  extractBlockReason,
  pruneVanishedInitialChangeTargets,
  recordExcludedCoverageTargets,
  resumedTargetCoverageFailure,
  runConfiguredParentValidationBatch,
  runWithRetry,
} from "./agent.js";
import { withReadOnlyItemPrompt, type ReadOnlyItemCheck } from "./read-only-item.js";
import type {
  AgentRunCandidate,
  PinnedRateLimitRunOptions,
  RateLimitRecoveryEvent,
  RunResult,
} from "./shared.js";
import { resultMarkdownlintValidator } from "../result-markdownlint.js";

export async function refreshParentValidationsForReporterResume(params: {
  execDefaults: ExecDefaultsConfig;
  cwd: string;
  productWorktrees?: readonly ProductWorktree[];
  evidence: ExecEvidence;
  evidencePath: string;
  // 再開前に統合先の最新を取り込んだ場合は、記録済みの結果が成功でも検証し直す（PJR-GENJ）。
  force?: boolean;
  stageLabel?: string;
}): Promise<ExecEvidence> {
  const configuredEntries = params.execDefaults.pipeline?.parent_validations;
  const force = params.force === true && (configuredEntries?.length ?? 0) > 0;
  if (
    !force &&
    hasRecordedParentValidations(params.evidence.validations, configuredEntries) &&
    !failedParentValidationReason(params.evidence.validations)
  ) {
    return params.evidence;
  }

  process.stdout.write(
    `  Refreshing parent validations before ${params.stageLabel ?? "reporter"} resume` +
      `${force ? " (integration targets were merged into the worktree)" : ""}.\n`,
  );
  const parentValidationBatch = await runConfiguredParentValidationBatch(
    params.execDefaults,
    parentValidationRoots(params.cwd, params.productWorktrees),
    {
      label: params.evidence.task_id,
      metricsPath: join(dirname(params.evidencePath), VALIDATION_METRICS_FILE),
      // 統合先を取り込んだ後は executor の変更以外も入るため、変更の種類で選ばずすべて流す。
      ...(force ? {} : { selection: parentValidationSelectionForEvidence(params.evidence) }),
    },
  );
  const evidenceWithValidations = replaceParentValidationResults(
    params.evidence,
    parentValidationBatch.validations,
  );
  const evidence = recordParentValidationFailureOutput({
    worktreePath: params.cwd,
    evidencePath: params.evidencePath,
    evidence: evidenceWithValidations,
    failureOutputs: parentValidationBatch.failureOutputs,
  });
  if (parentValidationBatch.failureOutputs.length === 0) {
    writeExecutorEvidence(params.evidencePath, evidence);
  }
  process.stdout.write(
    `  Refreshed executor evidence: ${relative(params.cwd, params.evidencePath).split(sep).join("/")}\n`,
  );
  return evidence;
}

// PJR-T01P: 決まった形の edit result は reporter を起動せずに runner が作る。作れない場合や
// 描画に失敗した場合は undefined を返し、呼び出し側は従来どおり reporter を起動する。
async function writeMechanicalResult(params: {
  enabled: boolean;
  mode: TaskMode;
  resultPath: string;
  evidence: ReporterEvidence;
}): Promise<boolean> {
  if (!params.enabled) return false;
  const locale = execOutputLocale();
  const output = mechanicalEditReporterOutput(params.evidence, params.mode, locale);
  if (!output) return false;
  try {
    await renderReporterResult(params.resultPath, output, params.evidence, { locale });
    return true;
  } catch (error) {
    process.stdout.write(
      `  Mechanical result failed; running the reporter instead: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    return false;
  }
}

const DEFAULT_EXECUTOR_RESUME_HINT =
  "resume the executor stage with --resume-from executor (add --executor-by <nickname> to switch the executor agent)";

// register pipeline の reporter 段だけを実行する。executor 直後の通常経路と、executor が
// 成功したまま reporter だけが失敗した run の再開経路の双方から共有し、reporter 起動・
// result 描画・pipeline-state 更新のみを担う（register の状態遷移と commit は呼び出し側）。
export async function runReporterStage(params: {
  repoRoot: string;
  cwd: string;
  schedulePath: string;
  executionPath: string;
  reporterCandidates: AgentRunCandidate[];
  planPrompt: string;
  resultPath: string;
  registerPaths?: readonly string[];
  execDefaults: ExecDefaultsConfig;
  evidence: ExecEvidence;
  evidencePath: string;
  state: PipelineState;
  statePath: string;
  providerConcurrencyGate?: ProviderConcurrencyGate;
  productWorktrees?: readonly ProductWorktree[];
  /** reporter が返す出力の mode。省略時は edit（job run の review だけが review を渡す）。 */
  mode?: TaskMode;
  rateLimitOptions?: PinnedRateLimitRunOptions;
  /** Recovery command recorded when the executor evidence breaks the approach contract. */
  executorResumeHint?: string;
}): Promise<{
  exitCode: 0 | 1;
  runResult: RunResult;
  blockReason?: string;
  state: PipelineState;
}> {
  const { repoRoot, cwd, schedulePath, executionPath, reporterCandidates, execDefaults } = params;
  // PJR-1GCD: an envelope missing an approach-required field is an executor failure. Checking it
  // here also covers reporter-only resumes of evidence recorded before this check existed.
  const resultApproach = readResultFrontmatterSnapshot(params.resultPath).approach;
  const contractFailure = enforceExecutorReportContract({
    evidence: params.evidence,
    evidencePath: params.evidencePath,
    contract: {
      ...(typeof resultApproach === "string" ? { approach: resultApproach } : {}),
      mode: params.mode ?? "edit",
    },
    resumeHint: params.executorResumeHint ?? DEFAULT_EXECUTOR_RESUME_HINT,
  });
  if (contractFailure) {
    const blockedAt = new Date().toISOString();
    const state = updatePipelineStage(
      params.state,
      "executor",
      { status: "blocked", completed_at: blockedAt },
      blockedAt,
    );
    writePipelineState(params.statePath, state);
    process.stdout.write(`  Executor report rejected before the reporter: ${contractFailure}\n`);
    return { exitCode: 1, runResult: "failure", blockReason: contractFailure, state };
  }
  const env = agentEnvironment(
    repoRoot,
    cwd,
    schedulePath,
    executionPath,
    params.productWorktrees,
    params.mode,
  );
  const reporterEvidence = evidenceForReporter(params.evidence, {
    repoRoot,
    worktreePath: cwd,
    executionPath,
    resultPath: params.resultPath,
    ...(params.registerPaths ? { registerPaths: params.registerPaths } : {}),
  });
  let state = params.state;

  const mechanical = await writeMechanicalResult({
    enabled: execDefaults.pipeline?.mechanical_result === true,
    mode: params.mode ?? "edit",
    resultPath: params.resultPath,
    evidence: reporterEvidence,
  });
  if (mechanical) {
    const completedAt = new Date().toISOString();
    state = updatePipelineStage(
      state,
      "reporter",
      {
        status: "succeeded",
        // register の遷移と再開は reporter の actor を実行者として使うため、割り当てた reporter を
        // 記録する。runner が書いたことは result の「進め方」とログに残る。
        actor: reporterCandidates[0]?.actor ?? null,
        started_at: completedAt,
        completed_at: completedAt,
        artifact_ref: relative(cwd, params.resultPath).split(sep).join("/"),
      },
      completedAt,
    );
    writePipelineState(params.statePath, state);
    process.stdout.write(
      "  Reporter skipped: the runner wrote the result from executor evidence (pipeline.mechanical_result).\n",
    );
    return { exitCode: 0, runResult: "success", state };
  }

  const reporterStartedAt = new Date().toISOString();
  state = updatePipelineStage(
    state,
    "reporter",
    {
      status: "running",
      actor: reporterCandidates[0]?.actor ?? null,
      started_at: reporterStartedAt,
      completed_at: null,
    },
    reporterStartedAt,
  );
  writePipelineState(params.statePath, state);
  process.stdout.write(`  Running reporter: ${reporterCandidates[0]?.command ?? ""}\n`);

  let reporterAttempts = 0;
  let reporterActor = reporterCandidates[0]?.actor;
  const rateLimitEvents: RateLimitRecoveryEvent[] = [];
  const runReporter = () =>
    runReporterWithFormatRetry({
      plan: params.planPrompt,
      evidence: reporterEvidence,
      mode: params.mode ?? "edit",
      validateOutput: resultMarkdownlintValidator({
        repoRoot: cwd,
        resultPath: params.resultPath,
        evidence: reporterEvidence,
      }),
      // 形式のやり直しの上限に達したら、設定した代わりの reporter（fallback_reporter_by）で 1 回だけやり直す。
      ...(params.rateLimitOptions?.fallbackCandidate
        ? {
            fallbackInvoke: async (reporterPrompt: string) => {
              const fallback = params.rateLimitOptions?.fallbackCandidate;
              if (!fallback) throw new Error("fallback reporter candidate is not configured");
              const outcome = await runWithRetry(
                [fallback],
                reporterPrompt,
                execDefaults,
                cwd,
                env,
                params.resultPath,
                undefined,
                "reporter",
              );
              reporterAttempts += outcome.attempts;
              reporterActor = outcome.actor ?? fallback.actor;
              rateLimitEvents.push(...outcome.rateLimitEvents);
              process.stdout.write(
                `  Reporter format retries exhausted; retried once with fallback reporter: ${fallback.actor}\n`,
              );
              return { result: outcome.result, stdout: outcome.stdout, stderr: outcome.stderr };
            },
          }
        : {}),
      invoke: async (reporterPrompt) => {
        const reporterOutcome = await runWithRetry(
          reporterCandidates,
          reporterPrompt,
          execDefaults,
          cwd,
          env,
          params.resultPath,
          params.rateLimitOptions,
          "reporter",
        );
        reporterAttempts += reporterOutcome.attempts;
        reporterActor = reporterOutcome.actor ?? reporterActor;
        rateLimitEvents.push(...reporterOutcome.rateLimitEvents);
        return {
          result: reporterOutcome.result,
          stdout: reporterOutcome.stdout,
          stderr: reporterOutcome.stderr,
        };
      },
    });
  const reporter = params.providerConcurrencyGate
    ? await params.providerConcurrencyGate.run(
        reporterCandidates[0]?.provider,
        runReporter,
        `${params.evidence.task_id} reporter`,
      )
    : await runReporter();
  if (rateLimitEvents.length > 0) {
    params.evidence.rate_limit_events = [
      ...(params.evidence.rate_limit_events ?? []),
      ...rateLimitEvents,
    ];
    reporterEvidence.rate_limit_events = params.evidence.rate_limit_events;
    writeExecutorEvidence(params.evidencePath, params.evidence);
  }

  let exitCode: 0 | 1 = 1;
  let blockReason: string | undefined;
  if (reporter.result === "success") {
    recordReporterStderrOutput({
      worktreePath: cwd,
      evidencePath: params.evidencePath,
      evidence: params.evidence,
      invocationOutputs: reporter.invocationOutputs,
    });
    try {
      await renderReporterResult(params.resultPath, reporter.output, reporterEvidence);
      const facts = deriveReporterFacts(reporterEvidence, { mode: params.mode ?? "edit" });
      exitCode = facts.outcome === "complete" ? 0 : 1;
      blockReason = facts.block_reason || undefined;
      process.stdout.write(
        `  Reporter complete: ${reporterCandidates[0]?.actor ?? "reporter"} (format attempts: ${reporter.formatAttempts})\n`,
      );
    } catch (error) {
      exitCode = 1;
      blockReason =
        error instanceof Error
          ? `reporter result rendering failed: ${error.message}`
          : String(error);
    }
  } else {
    blockReason = reporter.reason;
    recordReporterFailureOutput({
      worktreePath: cwd,
      evidencePath: params.evidencePath,
      evidence: params.evidence,
      invocationOutputs: reporter.invocationOutputs,
    });
  }

  const reporterCompletedAt = new Date().toISOString();
  state = updatePipelineStage(
    state,
    "reporter",
    {
      status:
        exitCode === 0 ? "succeeded" : reporter.result === "rate_limit" ? "rate_limited" : "failed",
      attempts: state.stages.reporter.attempts + reporterAttempts,
      actor: reporterActor ?? null,
      completed_at: reporterCompletedAt,
      artifact_ref:
        reporter.result === "success"
          ? relative(cwd, params.resultPath).split(sep).join("/")
          : state.stages.reporter.artifact_ref,
      ...(rateLimitEvents.length > 0 ? { rate_limit_events: rateLimitEvents } : {}),
    },
    reporterCompletedAt,
  );
  writePipelineState(params.statePath, state);

  const runResult: RunResult =
    exitCode === 0 ? "success" : reporter.result === "rate_limit" ? "rate_limit" : "failure";
  return { exitCode, runResult, blockReason, state };
}

/**
 * Plan text for deciding the targeted product repositories: the plan file as written, before
 * the common conventions section (`readPlanFile`) and `[[id]]` references (`expandPromptRefs`)
 * are expanded. Expanded references such as `cli:docs/...` in the conventions section are not
 * targets (PJR-A9S4). Falls back to the prompt when the plan file cannot be read.
 */
export function planTextForTargets(planPath: string, planPrompt: string): string {
  try {
    return readFileSync(planPath, "utf8");
  } catch {
    return planPrompt;
  }
}

export function editOutcomeFailure(params: {
  mode: TaskMode;
  output: string;
  planPath: string;
  planPrompt: string;
  productWorktrees: readonly ProductWorktree[];
  hints: readonly string[];
  resumeHint: string;
}): string | undefined {
  if (params.mode !== "edit") return undefined;
  const targeted = targetedProductRepos({
    productNames: params.productWorktrees.map((product) => product.name),
    plan: planTextForTargets(params.planPath, params.planPrompt),
    hints: params.hints,
  });
  const unchanged = params.productWorktrees
    .filter((product) => targeted.includes(product.name) && !productHasPendingWork(product))
    .map((product) => product.name);
  return executorOutcomeFailure({
    output: params.output,
    unchangedTargetedRepos: unchanged,
    resumeHint: params.resumeHint,
  });
}

// 1件の plan/result を executor→reporter の2段階で実行する。register 項目と job run の
// 双方が使い、in-place（cwd: repoRoot）・worktree（cwd: worktree.path）から共有する。
// evidence・pipeline-state の記録先は
// Schedule タスクの pipeline と同じ run ディレクトリにすることで、
// 監査証跡のフォーマットを実行経路によらず統一する。state には plan / result の参照も
// 記録し、reporter だけが失敗した場合に `--resume` が入力を復元できるようにする。
export async function runAgentPipeline(params: {
  repoRoot: string;
  cwd: string;
  schedulePath: string;
  executionPath: string;
  taskId: string;
  executor: AgentRunCandidate & { actor: string };
  reporterCandidates: AgentRunCandidate[];
  planPath: string;
  planPrompt: string;
  resultPath: string;
  registerPaths?: readonly string[];
  execDefaults: ExecDefaultsConfig;
  resumedExecutor?: boolean;
  initialChangeTargets?: readonly string[];
  resumeHandoff?: readonly string[];
  providerConcurrencyGate?: ProviderConcurrencyGate;
  productWorktrees?: readonly ProductWorktree[];
  /** Run-scoped `--integration-branch` values to record in the checkpoint for resume. */
  integrationBranchOverrides?: Readonly<Record<string, string>>;
  /** Resume instructions recorded in the checkpoint (earlier entries plus this resume's). */
  resumeNotes?: readonly PipelineResumeNote[];
  runId?: string;
  preparationStage?: PipelineStageState;
  /** reporter が返す出力の mode。省略時は edit。 */
  mode?: TaskMode;
  executorRateLimitOptions?: PinnedRateLimitRunOptions;
  reporterRateLimitOptions?: PinnedRateLimitRunOptions;
  /** Recovery command recorded when the executor evidence breaks the approach contract. */
  executorResumeHint?: string;
  /**
   * Register `target_path` / `targets` values. A `<repo>:<path>` value marks the product
   * repository as a target that the executor must change (PJR-QQRH).
   */
  productTargetHints?: readonly string[];
  /** Product repositories whose commits take an executor-written body (PJR-3KWM). */
  productCommitBodies?: readonly ProductCommitBodyRequest[];
  /** Product repositories whose commits take an executor-written subject (PJR-5VSS). */
  productCommitSubjects?: readonly ProductCommitSubjectRequest[];
  /** Language of those bodies and subjects per product repository (PJR-5VSS). */
  productCommitLanguages?: readonly ProductCommitLanguageRequest[];
  /**
   * Set for a register item declared read-only (PJR-65DF): the agent is told to change nothing,
   * unchanged products are not a failure, and changed files or missing ticket results are.
   */
  readOnlyItem?: ReadOnlyItemCheck;
}): Promise<{
  exitCode: 0 | 1;
  runResult: RunResult;
  blockReason?: string;
  stateRef: string;
  evidenceRef?: string;
  rateLimitEvents: RateLimitRecoveryEvent[];
}> {
  const {
    repoRoot,
    cwd,
    schedulePath,
    executionPath,
    taskId,
    executor,
    reporterCandidates,
    planPrompt,
    resultPath,
    execDefaults,
  } = params;
  const readOnly = params.readOnlyItem !== undefined;
  const startedAt = new Date().toISOString();
  const runId = isRunRecordPath(params.planPath)
    ? recordStem(params.planPath)
    : (params.runId ?? `${new Date().toISOString().replace(/[-:.]/g, "")}-${randomHex(4)}`);
  const stateLocation = pipelineStateLocation({
    repoRoot,
    worktreePath: cwd,
    executionPath,
    taskId,
    runId,
  });
  if (params.resumedExecutor) snapshotRunAttempt(stateLocation.path);
  let state = createPipelineState({
    taskId,
    runId,
    updatedAt: startedAt,
    executorActor: executor.actor,
    reporterActor: reporterCandidates[0]?.actor,
    // plan は root（統合ブランチ）で生成して checkpoint 済みのため、repo 相対パスが
    // worktree 内の相対パスと一致する。result は cwd（in-place は root、worktree 実行は
    // worktree）からの相対で、evidence の artifact_ref と同じ基準に揃える。
    artifacts: {
      plan_ref: relative(repoRoot, params.planPath).split(sep).join("/"),
      result_ref: relative(cwd, resultPath).split(sep).join("/"),
    },
    ...(params.integrationBranchOverrides
      ? { integrationBranches: { ...params.integrationBranchOverrides } }
      : {}),
    ...(params.resumeNotes?.length
      ? { resumeNotes: params.resumeNotes.map((entry) => ({ ...entry, notes: [...entry.notes] })) }
      : {}),
  });
  if (params.preparationStage) state.stages.prepare = params.preparationStage;
  state = updatePipelineStage(
    state,
    "executor",
    { status: "running", started_at: startedAt },
    startedAt,
  );
  writePipelineState(stateLocation.path, state);

  const env = agentEnvironment(
    repoRoot,
    cwd,
    schedulePath,
    executionPath,
    params.productWorktrees,
    params.mode,
    readOnly,
  );
  // PJR-FGKB: a lower-bound path the earlier attempt created and that was removed before resume
  // has nothing left to account for; drop it and record the exclusion in the evidence.
  const resumedCoverage = params.resumedExecutor
    ? pruneVanishedInitialChangeTargets({
        plan: planPrompt,
        initialChangeTargets: params.initialChangeTargets ?? [],
        worktreePath: cwd,
        productWorktrees: params.productWorktrees,
      })
    : { targets: [...(params.initialChangeTargets ?? [])], excluded: [] };
  const repoPrompt = withProductRepoPrompt(
    buildExecutorPrompt(planPrompt, execDefaults.pipeline?.parent_validations, {
      mode: params.mode ?? "edit",
      ...(readOnly ? { readOnly } : {}),
      resumed: params.resumedExecutor,
      ...(params.resumedExecutor ? { existingChanges: worktreeStatusPaths(cwd) } : {}),
      ...(params.resumedExecutor ? { initialChangeTargets: resumedCoverage.targets } : {}),
      ...(params.resumedExecutor ? { resumeHandoff: params.resumeHandoff ?? [] } : {}),
    }),
    params.productWorktrees,
    readOnly ? undefined : params.productCommitBodies,
  );
  const executorPrompt = readOnly
    ? withReadOnlyItemPrompt(repoPrompt, true)
    : withProductCommitLanguagePrompt(
        withProductCommitSubjectPrompt(repoPrompt, params.productCommitSubjects),
        params.productCommitLanguages,
      );
  const changesBeforeAttempt = snapshotWorktreeChanges(cwd, params.productWorktrees);
  const runExecutor = () =>
    runWithRetry(
      [executor],
      executorPrompt,
      execDefaults,
      cwd,
      env,
      resultPath,
      params.executorRateLimitOptions,
    );
  const outcome = params.providerConcurrencyGate
    ? await params.providerConcurrencyGate.run(executor.provider, runExecutor, `${taskId} executor`)
    : await runExecutor();
  const recorded = recordExecutorEvidence({
    repoRoot,
    worktreePath: cwd,
    executionPath,
    taskId,
    runId,
    actor: outcome.actor ?? executor.actor,
    status:
      outcome.result === "success"
        ? "succeeded"
        : outcome.result === "rate_limit"
          ? "rate_limited"
          : "failed",
    startedAt,
    completedAt: new Date().toISOString(),
    exitCode: outcome.exitCode,
    attempts: outcome.attempts,
    stdout: outcome.stdout,
    stderr: outcome.stderr,
    changesBeforeAttempt,
    productWorktrees: params.productWorktrees,
    rateLimitEvents: outcome.rateLimitEvents,
  });
  recordExcludedCoverageTargets(recorded.evidence, recorded.evidencePath, resumedCoverage.excluded);
  const completionFailure =
    outcome.result === "success" ? executorCompletionFailure(recorded.evidence) : undefined;
  const coverageFailure =
    outcome.result === "success" && !completionFailure
      ? resumedTargetCoverageFailure({
          resumed: !!params.resumedExecutor,
          plan: planPrompt,
          evidence: recorded.evidence,
          evidencePath: recorded.evidencePath,
          initialChangeTargets: resumedCoverage.targets,
          resumeHint: params.executorResumeHint ?? DEFAULT_EXECUTOR_RESUME_HINT,
        })
      : undefined;
  // PJR-QQRH: a complete report cannot override tool-permission denials in the output or a
  // targeted product repository left unchanged. The evidence is marked incomplete so resume
  // selects the executor stage, as with the approach contract.
  // PJR-B0TV: an edit executor that exited 0 without changes or a final message did nothing.
  // PJR-65DF: a read-only item changes no product, so its targets are not checked. Changed files
  // are reported before anything else: nothing of such a run may be integrated.
  const outcomeFailure =
    outcome.result === "success" && !completionFailure && !coverageFailure
      ? (params.readOnlyItem?.changesFailure() ??
        emptyExecutorRunFailure({
          mode: params.mode,
          evidence: recorded.evidence,
          stderr: outcome.stderr,
          resumeHint: params.executorResumeHint ?? DEFAULT_EXECUTOR_RESUME_HINT,
        }) ??
        editOutcomeFailure({
          mode: params.mode ?? "edit",
          output: `${outcome.stdout}\n${outcome.stderr}`,
          planPath: params.planPath,
          planPrompt,
          productWorktrees: readOnly ? [] : (params.productWorktrees ?? []),
          hints: params.productTargetHints ?? [],
          resumeHint: params.executorResumeHint ?? DEFAULT_EXECUTOR_RESUME_HINT,
        }) ??
        params.readOnlyItem?.responseFailure())
      : undefined;
  if (outcomeFailure) {
    recorded.evidence.completion_status = "incomplete";
    recorded.evidence.block_reason = outcomeFailure;
    writeExecutorEvidence(recorded.evidencePath, recorded.evidence);
    process.stdout.write(`  Warning: ${outcomeFailure}\n`);
  }
  const executorResult: RunResult =
    completionFailure || coverageFailure || outcomeFailure ? "failure" : outcome.result;
  const evidenceRef = relative(cwd, recorded.evidencePath).split(sep).join("/");
  const executorCompletedAt = new Date().toISOString();
  state = updatePipelineStage(
    state,
    "executor",
    {
      status:
        executorResult === "success"
          ? "succeeded"
          : outcome.protectionBlock || completionFailure || coverageFailure || outcomeFailure
            ? "blocked"
            : executorResult === "rate_limit"
              ? "rate_limited"
              : "failed",
      attempts: outcome.attempts,
      actor: outcome.actor ?? executor.actor,
      completed_at: executorCompletedAt,
      artifact_ref: evidenceRef,
      ...(outcome.rateLimitEvents.length > 0 ? { rate_limit_events: outcome.rateLimitEvents } : {}),
    },
    executorCompletedAt,
  );
  writePipelineState(stateLocation.path, state);
  process.stdout.write(`  Executor evidence: ${evidenceRef}\n`);

  if (executorResult !== "success") {
    const blockReason =
      completionFailure ??
      coverageFailure ??
      outcomeFailure ??
      (executorResult === "rate_limit"
        ? "executor rate limit reached"
        : extractBlockReason(outcome.stderr));
    return {
      exitCode: 1,
      runResult: executorResult,
      blockReason,
      stateRef: stateLocation.ref,
      evidenceRef,
      rateLimitEvents: outcome.rateLimitEvents,
    };
  }

  recorded.evidence = await appendParentValidationsToExecutorEvidence({
    execDefaults,
    cwd,
    repoRoot,
    productWorktrees: params.productWorktrees,
    evidence: recorded.evidence,
    evidencePath: recorded.evidencePath,
  });

  const reporterOutcome = await runReporterStage({
    repoRoot,
    cwd,
    schedulePath,
    executionPath,
    reporterCandidates,
    planPrompt,
    resultPath,
    registerPaths: params.registerPaths,
    execDefaults,
    evidence: recorded.evidence,
    evidencePath: recorded.evidencePath,
    state,
    statePath: stateLocation.path,
    providerConcurrencyGate: params.providerConcurrencyGate,
    productWorktrees: params.productWorktrees,
    mode: params.mode,
    rateLimitOptions: params.reporterRateLimitOptions,
    ...(params.executorResumeHint ? { executorResumeHint: params.executorResumeHint } : {}),
  });

  return {
    exitCode: reporterOutcome.exitCode,
    runResult: reporterOutcome.runResult,
    blockReason: reporterOutcome.blockReason,
    stateRef: stateLocation.ref,
    evidenceRef,
    rateLimitEvents: recorded.evidence.rate_limit_events ?? [],
  };
}
