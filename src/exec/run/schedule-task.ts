import { relative, resolve, sep } from "node:path";
import { ChangeScopeGate } from "./change-scope.js";
import { type ExecDefaultsConfig } from "../agent-config.js";
import {
  enforceExecutorReportContract,
  executorStageResumeHint,
  recordExecutorEvidence,
  recordReporterFailureOutput,
  recordReporterStderrOutput,
  writeExecutorEvidence,
} from "../evidence.js";
import { integrationCommitSkipHooks } from "../commit-hook-skips.js";
import { integratedCommitRange, runPostIntegration } from "../post-integration.js";
import { reviewTaskBlockReason } from "../review-completion.js";
import { limitEventMeta, type AgentLimitSignal } from "../limit.js";
import {
  createPipelineState,
  integratedRepoNames,
  loadPipelineResumeCheckpoint,
  pipelineStateLocation,
  updatePipelineStage,
  writePipelineState,
  type PipelineState,
} from "../pipeline-state.js";
import {
  commitProductWorktrees,
  integrateTaskRepositories,
  withTaskIntegrationLock,
  PROJECT_REPO_NAME,
  projectMergeBlockers,
  RepoIntegrationError,
} from "../repo-integration.js";
import {
  deriveReporterFacts,
  evidenceForReporter,
  runReporterWithFormatRetry,
} from "../reporter.js";
import {
  readResultFrontmatterSnapshot,
  renderReporterResult,
  updateResultStatus,
} from "../results.js";
import {
  recordPathForRead,
  runLogPath,
  snapshotRunAttempt,
  taskRecordPaths,
} from "../run-records.js";
import { emptyExecutorRunFailure } from "../executor-outcome-checks.js";
import { withProductRepoPrompt } from "../task-repos.js";
import { branchOwnedRunRecordPaths } from "../trailing-records.js";
import { type AgentStageRole } from "../types.js";
import {
  assertCommitScope,
  commitTargetPaths,
  commitWorktreeChangesAsync,
  currentBranch,
  isExecBranchMergedIntoCurrent,
  mergeWorktreeIntoCurrent,
  releaseRootWorkingCopies,
  removeWorktree,
  taskTargetsAtHead,
  WorktreeRemovedBranchDeletionError,
  worktreeStatusPaths,
} from "../worktree-ops.js";
import { gitOutput } from "../worktree.js";
import { repoRelative } from "../../shared/git.js";
import { syncTaskWorktreesWithIntegrationTargets } from "../repo-integration-sync.js";
import { refreshParentValidationsForReporterResume } from "./agent-pipeline.js";
import { DeferredCleanup, runWithDeferredCleanup } from "./deferred-cleanup.js";
import {
  agentEnvironment,
  appendParentValidationsToExecutorEvidence,
  buildExecutorPrompt,
  extractBlockReason,
  pathInsideWorktree,
  pruneVanishedInitialChangeTargets,
  recordExcludedCoverageTargets,
  resumedTargetCoverageFailure,
  runWithRetry,
} from "./agent.js";
import {
  commitSubject,
  integrateLogPath,
  pipelineRecoveryMeta,
  recordIntegrateStage,
  recordRepoIntegration,
  repoRelativePath,
  spawnBlock,
  spawnComplete,
  stageActorMeta,
} from "./mode-shared.js";
import {
  downgradeUnfilledResult,
  enforceScheduleKataReview,
  readCompletionPreflight,
  type PreparedTask,
} from "./schedule-prepare.js";
import { type AsyncLock, type RateLimitRecoveryEvent, type RunResult } from "./shared.js";
import { execLifecyclePoolPath } from "./lock.js";
import { CrossProcessMutex } from "../../shared/cross-process-lock.js";
import { resultMarkdownlintValidator } from "../result-markdownlint.js";

// 統合の段（commit・merge・記帳）は root の index と HEAD を書き換える。register ... --commit と
// specdojo git -- commit は project の lifecycle ロックの下で stage・commit（hook を含む）を行う。
// grade run --commit も同じロックで反映と commit を行う。統合の間は他の記帳による index の
// 更新を防ぎ、無関係な stage の一時保存・復元を守る。process 内の準備との排他は外側が担う。
export function withExecLifecycleMutex(
  inner: AsyncLock | undefined,
  executionPath: string,
  owner: { actor: string; label: string },
): AsyncLock {
  const mutex = new CrossProcessMutex(execLifecyclePoolPath(executionPath), owner, {
    onWait: () =>
      process.stdout.write("  Waiting for the register lifecycle lock held by another operation\n"),
  });
  return {
    runExclusive: <T>(fn: () => Promise<T> | T): Promise<T> =>
      inner ? inner.runExclusive(() => mutex.runExclusive(fn)) : mutex.runExclusive(fn),
  };
}

export async function runPreparedTask(
  prepared: PreparedTask,
  projectId: string | undefined,
  repoRoot: string,
  schedulePath: string,
  executionPath: string,
  catalogPath: string | undefined,
  execDefaults: ExecDefaultsConfig,
  dryRun: boolean,
  lifecycleLock?: AsyncLock,
): Promise<RunResult> {
  if (dryRun) return "success";

  const worktreeResultPath = prepared.resultPath
    ? pathInsideWorktree(repoRoot, prepared.worktree.path, prepared.resultPath)
    : undefined;
  // A resumed worktree may legitimately contain runner-owned blocked lifecycle fields that differ
  // from the root checkpoint. Use the actual pre-run result for this attempt's exact comparison,
  // while retaining the root scaffold below to reject changes to immutable fields across attempts.
  const attemptResultScaffold = worktreeResultPath
    ? readResultFrontmatterSnapshot(worktreeResultPath)
    : undefined;

  process.stdout.write(`  CWD: ${prepared.worktree.path}\n`);
  let result: RunResult = "success";
  let stderr = "";
  let exitCode: number | null = 0;
  let stdout = "";
  let attempts = 0;
  let limit: AgentLimitSignal | undefined;
  let executorEvidenceRef: string | undefined;
  let executorEvidencePath: string | undefined;
  let executorEvidence: ReturnType<typeof recordExecutorEvidence>["evidence"] | undefined;
  let pipelineFailureStage: AgentStageRole = "executor";
  let pipelineBlockReason: string | undefined;
  let reporterLimit: AgentLimitSignal | undefined;
  let reporterAttempts = 0;
  let reporterActor = prepared.reporterCandidates?.[0]?.actor;
  const reporterRateLimitEvents: RateLimitRecoveryEvent[] = [];
  let pipelineState: PipelineState | undefined;
  let pipelineStatePath: string | undefined;
  let pipelineStateRef: string | undefined;
  let resumeReporter = false;
  let resumeIntegration = false;

  if (!prepared.pipelineRunId) {
    process.stdout.write(`  Running: ${prepared.agentCandidates[0]?.command ?? ""}\n`);
    const outcome = await runWithRetry(
      prepared.agentCandidates,
      withProductRepoPrompt(prepared.prompt, prepared.worktree.repos),
      execDefaults,
      prepared.worktree.path,
      agentEnvironment(
        repoRoot,
        prepared.worktree.path,
        schedulePath,
        executionPath,
        prepared.worktree.repos,
        prepared.task.mode,
      ),
      worktreeResultPath,
      prepared.executorRateLimitOptions,
    );
    result = outcome.result;
    stderr = outcome.stderr;
    exitCode = outcome.exitCode;
    stdout = outcome.stdout;
    attempts = outcome.attempts;
    limit = outcome.limit;
    prepared.actor = outcome.actor ?? prepared.actor;
  }

  if (prepared.pipelineRunId && prepared.pipelineStateRef) {
    const checkpoint = loadPipelineResumeCheckpoint({
      worktreePath: prepared.worktree.path,
      stateRef: prepared.pipelineStateRef,
      taskId: prepared.task.id,
    });
    if (checkpoint) {
      pipelineState = checkpoint.state;
      pipelineStatePath = checkpoint.statePath;
      pipelineStateRef = prepared.pipelineStateRef;
      if (prepared.pipelineResumeStage === "integrate") {
        if (
          checkpoint.state.stages.executor.status !== "succeeded" ||
          checkpoint.state.stages.reporter.status !== "succeeded"
        ) {
          throw new Error(
            `integration resume requires succeeded executor and reporter stages for ${prepared.task.id}`,
          );
        }
        executorEvidenceRef = checkpoint.state.stages.executor.artifact_ref ?? undefined;
        resumeIntegration = true;
        process.stdout.write(
          `  Resuming runner-owned integration from pipeline state: ${prepared.pipelineStateRef}\n`,
        );
      } else if (
        prepared.pipelineResumeStage === "reporter" &&
        checkpoint.evidence &&
        checkpoint.state.stages.executor.artifact_ref &&
        !prepared.reviewGradeRefreshed?.length
      ) {
        executorEvidence = checkpoint.evidence;
        executorEvidenceRef = checkpoint.state.stages.executor.artifact_ref;
        executorEvidencePath = resolve(prepared.worktree.path, executorEvidenceRef);
        resumeReporter = true;
        process.stdout.write(
          `  Resuming reporter from persisted executor evidence: ${executorEvidenceRef}\n`,
        );
        executorEvidence = await refreshParentValidationsForReporterResume({
          execDefaults,
          cwd: prepared.worktree.path,
          productWorktrees: prepared.worktree.repos,
          evidence: executorEvidence,
          evidencePath: executorEvidencePath,
        });
      } else if (prepared.pipelineResumeStage === "reporter") {
        process.stdout.write(
          prepared.reviewGradeRefreshed?.length
            ? "  Grade changed after the persisted review executor ran; starting a new executor run.\n"
            : "  Persisted executor evidence is invalid; starting a new executor run.\n",
        );
        pipelineState = undefined;
        pipelineStatePath = undefined;
        pipelineStateRef = undefined;
      }
    }
  }

  if (prepared.pipelineResumeStage === "integrate" && !resumeIntegration) {
    throw new Error(
      `pipeline state is missing or invalid for integration resume: ${prepared.task.id}`,
    );
  }

  if (prepared.pipelineRunId && !pipelineState) {
    const now = new Date().toISOString();
    const location = pipelineStateLocation({
      repoRoot,
      worktreePath: prepared.worktree.path,
      executionPath,
      taskId: prepared.task.id,
      runId: prepared.pipelineRunId,
    });
    pipelineState = createPipelineState({
      taskId: prepared.task.id,
      runId: prepared.pipelineRunId,
      updatedAt: now,
      executorActor: prepared.agentCandidates[0]?.actor ?? prepared.actor,
      reporterActor: prepared.reporterCandidates?.[0]?.actor,
      artifacts: {
        plan_ref: relative(repoRoot, recordPathForRead(executionPath, "plan", prepared.task.id))
          .split(sep)
          .join("/"),
        result_ref: worktreeResultPath
          ? relative(prepared.worktree.path, worktreeResultPath).split(sep).join("/")
          : "",
      },
    });
    pipelineStatePath = location.path;
    pipelineStateRef = location.ref;
    writePipelineState(pipelineStatePath, pipelineState);
  }

  if (
    prepared.pipelineRunId &&
    !resumeReporter &&
    !resumeIntegration &&
    pipelineState &&
    pipelineStatePath
  ) {
    if (prepared.pipelineResumeStage === "executor") snapshotRunAttempt(pipelineStatePath);
    const executorStartedAt = new Date().toISOString();
    pipelineState = updatePipelineStage(
      pipelineState,
      "executor",
      {
        status: "running",
        actor: prepared.agentCandidates[0]?.actor ?? prepared.actor,
        started_at: executorStartedAt,
        completed_at: null,
      },
      executorStartedAt,
    );
    writePipelineState(pipelineStatePath, pipelineState);
    process.stdout.write(`  Running executor: ${prepared.agentCandidates[0]?.command ?? ""}\n`);
    // PJR-FGKB: drop lower-bound paths that vanished before resume and record them in evidence.
    const resumedCoverage =
      prepared.pipelineResumeStage === "executor"
        ? pruneVanishedInitialChangeTargets({
            plan: prepared.plan,
            initialChangeTargets: prepared.initialChangeTargets ?? [],
            worktreePath: prepared.worktree.path,
            productWorktrees: prepared.worktree.repos,
          })
        : { targets: [...(prepared.initialChangeTargets ?? [])], excluded: [] };
    const executorPrompt =
      prepared.pipelineResumeStage === "executor"
        ? buildExecutorPrompt(prepared.plan, execDefaults.pipeline?.parent_validations, {
            resumed: true,
            existingChanges: worktreeStatusPaths(prepared.worktree.path),
            initialChangeTargets: resumedCoverage.targets,
            resumeHandoff: prepared.resumeHandoff,
          })
        : prepared.prompt;
    const executorOutcome = await runWithRetry(
      prepared.agentCandidates,
      withProductRepoPrompt(executorPrompt, prepared.worktree.repos),
      execDefaults,
      prepared.worktree.path,
      agentEnvironment(
        repoRoot,
        prepared.worktree.path,
        schedulePath,
        executionPath,
        prepared.worktree.repos,
        prepared.task.mode,
      ),
      worktreeResultPath,
      prepared.executorRateLimitOptions,
    );
    result = executorOutcome.result;
    stderr = executorOutcome.stderr;
    exitCode = executorOutcome.exitCode;
    stdout = executorOutcome.stdout;
    attempts = executorOutcome.attempts;
    limit = executorOutcome.limit;
    prepared.actor = executorOutcome.actor ?? prepared.actor;
    const recorded = recordExecutorEvidence({
      repoRoot,
      worktreePath: prepared.worktree.path,
      executionPath,
      taskId: prepared.task.id,
      runId: pipelineState.run_id,
      actor: executorOutcome.actor ?? prepared.actor,
      status:
        result === "success" ? "succeeded" : result === "rate_limit" ? "rate_limited" : "failed",
      startedAt: executorStartedAt,
      completedAt: new Date().toISOString(),
      exitCode,
      attempts,
      stdout,
      stderr,
      productWorktrees: prepared.worktree.repos,
      rateLimitEvents: executorOutcome.rateLimitEvents,
    });
    executorEvidenceRef = relative(prepared.worktree.path, recorded.evidencePath)
      .split(sep)
      .join("/");
    executorEvidencePath = recorded.evidencePath;
    executorEvidence = recorded.evidence;
    recordExcludedCoverageTargets(executorEvidence, executorEvidencePath, resumedCoverage.excluded);
    const coverageFailure =
      result === "success"
        ? resumedTargetCoverageFailure({
            resumed: prepared.pipelineResumeStage === "executor",
            plan: prepared.plan,
            evidence: executorEvidence,
            evidencePath: executorEvidencePath,
            initialChangeTargets: resumedCoverage.targets,
            resumeHint: executorStageResumeHint({ kind: "schedule", taskId: prepared.task.id }),
          })
        : undefined;
    if (result === "success" && coverageFailure) {
      result = "failure";
      stderr = coverageFailure;
      pipelineBlockReason = coverageFailure;
    }
    // PJR-B0TV: an edit executor that exited 0 without changes or a final message did nothing.
    const emptyRunFailure =
      result === "success"
        ? emptyExecutorRunFailure({
            mode: prepared.task.mode,
            evidence: recorded.evidence,
            stderr,
            resumeHint: executorStageResumeHint({ kind: "schedule", taskId: prepared.task.id }),
          })
        : undefined;
    if (emptyRunFailure) {
      recorded.evidence.completion_status = "incomplete";
      recorded.evidence.block_reason = emptyRunFailure;
      writeExecutorEvidence(recorded.evidencePath, recorded.evidence);
      process.stdout.write(`  Warning: ${emptyRunFailure}\n`);
      result = "failure";
      stderr = emptyRunFailure;
      pipelineBlockReason = emptyRunFailure;
    }
    const executorCompletedAt = new Date().toISOString();
    pipelineState = updatePipelineStage(
      pipelineState,
      "executor",
      {
        status:
          result === "success"
            ? "succeeded"
            : executorOutcome.protectionBlock || coverageFailure || emptyRunFailure
              ? "blocked"
              : result === "rate_limit"
                ? "rate_limited"
                : "failed",
        attempts: pipelineState.stages.executor.attempts + attempts,
        actor: executorOutcome.actor ?? prepared.actor,
        completed_at: executorCompletedAt,
        artifact_ref: executorEvidenceRef,
        ...(executorOutcome.rateLimitEvents.length > 0
          ? { rate_limit_events: executorOutcome.rateLimitEvents }
          : {}),
      },
      executorCompletedAt,
    );
    writePipelineState(pipelineStatePath, pipelineState);
    process.stdout.write(`  Executor evidence: ${executorEvidenceRef}\n`);
    if (result === "success") {
      executorEvidence = await appendParentValidationsToExecutorEvidence({
        execDefaults,
        cwd: prepared.worktree.path,
        productWorktrees: prepared.worktree.repos,
        evidence: executorEvidence,
        evidencePath: executorEvidencePath,
      });
    }
  }

  // PJR-1GCD: a missing approach-required field (e.g. `condense_records`) is an executor failure.
  // Checked before the reporter so fresh runs and reporter resumes both stop at the executor stage.
  if (
    prepared.pipelineRunId &&
    result === "success" &&
    !resumeIntegration &&
    executorEvidence &&
    executorEvidencePath
  ) {
    const contractFailure = enforceExecutorReportContract({
      evidence: executorEvidence,
      evidencePath: executorEvidencePath,
      contract: { approach: prepared.task.approach, mode: prepared.task.mode ?? "edit" },
      resumeHint: executorStageResumeHint({ kind: "schedule", taskId: prepared.task.id }),
    });
    if (contractFailure) {
      result = "failure";
      stderr = contractFailure;
      pipelineBlockReason = contractFailure;
      if (pipelineState && pipelineStatePath) {
        const blockedAt = new Date().toISOString();
        pipelineState = updatePipelineStage(
          pipelineState,
          "executor",
          { status: "blocked", completed_at: blockedAt },
          blockedAt,
        );
        writePipelineState(pipelineStatePath, pipelineState);
      }
      process.stdout.write(`  Executor report rejected before the reporter: ${contractFailure}\n`);
    }
  }

  if (prepared.pipelineRunId && result === "success" && !resumeIntegration) {
    pipelineFailureStage = "reporter";
    if (
      !executorEvidence ||
      !worktreeResultPath ||
      !prepared.reporterCandidates?.length ||
      !pipelineState ||
      !pipelineStatePath
    ) {
      result = "failure";
      pipelineBlockReason = "reporter stage could not start because its managed inputs are missing";
      stderr = pipelineBlockReason;
    } else {
      const reporterEvidence = evidenceForReporter(executorEvidence, {
        repoRoot,
        worktreePath: prepared.worktree.path,
        executionPath,
        resultPath: worktreeResultPath,
      });
      const reporterStartedAt = new Date().toISOString();
      pipelineState = updatePipelineStage(
        pipelineState,
        "reporter",
        {
          status: "running",
          actor: prepared.reporterCandidates[0].actor ?? null,
          started_at: reporterStartedAt,
          completed_at: null,
        },
        reporterStartedAt,
      );
      writePipelineState(pipelineStatePath, pipelineState);
      process.stdout.write(`  Running reporter: ${prepared.reporterCandidates[0].command}\n`);
      const reporter = await runReporterWithFormatRetry({
        plan: prepared.plan,
        evidence: reporterEvidence,
        mode: prepared.task.mode ?? "edit",
        validateOutput: resultMarkdownlintValidator({
          repoRoot: prepared.worktree.path,
          resultPath: worktreeResultPath,
          evidence: reporterEvidence,
        }),
        invoke: async (reporterPrompt) => {
          const outcome = await runWithRetry(
            prepared.reporterCandidates ?? [],
            reporterPrompt,
            execDefaults,
            prepared.worktree.path,
            agentEnvironment(
              repoRoot,
              prepared.worktree.path,
              schedulePath,
              executionPath,
              prepared.worktree.repos,
              prepared.task.mode,
            ),
            worktreeResultPath,
            prepared.reporterRateLimitOptions,
            "reporter",
          );
          reporterAttempts += outcome.attempts;
          reporterActor = outcome.actor ?? reporterActor;
          reporterRateLimitEvents.push(...outcome.rateLimitEvents);
          if (outcome.limit) reporterLimit = outcome.limit;
          return { result: outcome.result, stdout: outcome.stdout, stderr: outcome.stderr };
        },
      });
      if (reporterRateLimitEvents.length > 0 && executorEvidence && executorEvidencePath) {
        executorEvidence.rate_limit_events = [
          ...(executorEvidence.rate_limit_events ?? []),
          ...reporterRateLimitEvents,
        ];
        reporterEvidence.rate_limit_events = executorEvidence.rate_limit_events;
        writeExecutorEvidence(executorEvidencePath, executorEvidence);
      }
      if (reporter.result === "success") {
        if (executorEvidencePath) {
          executorEvidence = recordReporterStderrOutput({
            worktreePath: prepared.worktree.path,
            evidencePath: executorEvidencePath,
            evidence: executorEvidence,
            invocationOutputs: reporter.invocationOutputs,
          });
        }
        try {
          await renderReporterResult(worktreeResultPath, reporter.output, reporterEvidence);
          const facts = deriveReporterFacts(reporterEvidence, {
            mode: prepared.task.mode ?? "edit",
          });
          result = facts.outcome === "complete" ? "success" : "failure";
          pipelineBlockReason = facts.block_reason || undefined;
          if (pipelineBlockReason) stderr = pipelineBlockReason;
          process.stdout.write(
            `  Reporter complete: ${reporterActor ?? "reporter"} (format attempts: ${reporter.formatAttempts})\n`,
          );
          if (result === "success") {
            const reporterCompletedAt = new Date().toISOString();
            pipelineState = updatePipelineStage(
              pipelineState,
              "reporter",
              {
                status: "succeeded",
                attempts: pipelineState.stages.reporter.attempts + reporterAttempts,
                actor: reporterActor ?? null,
                completed_at: reporterCompletedAt,
                artifact_ref: relative(prepared.worktree.path, worktreeResultPath)
                  .split(sep)
                  .join("/"),
                ...(reporterRateLimitEvents.length > 0
                  ? { rate_limit_events: reporterRateLimitEvents }
                  : {}),
              },
              reporterCompletedAt,
            );
            writePipelineState(pipelineStatePath, pipelineState);
          }
        } catch (error) {
          result = "failure";
          pipelineBlockReason =
            error instanceof Error
              ? `reporter result rendering failed: ${error.message}`
              : String(error);
          stderr = pipelineBlockReason;
        }
      } else {
        result = reporter.result;
        pipelineBlockReason = reporter.reason;
        stderr = reporter.reason;
        if (executorEvidencePath) {
          executorEvidence = recordReporterFailureOutput({
            worktreePath: prepared.worktree.path,
            evidencePath: executorEvidencePath,
            evidence: executorEvidence,
            invocationOutputs: reporter.invocationOutputs,
          });
        }
      }
      if (result !== "success") {
        const reporterCompletedAt = new Date().toISOString();
        pipelineState = updatePipelineStage(
          pipelineState,
          "reporter",
          {
            status: result === "rate_limit" ? "rate_limited" : "failed",
            attempts: pipelineState.stages.reporter.attempts + reporterAttempts,
            actor: reporterActor ?? null,
            completed_at: reporterCompletedAt,
            artifact_ref:
              reporter.result === "success"
                ? relative(prepared.worktree.path, worktreeResultPath).split(sep).join("/")
                : pipelineState.stages.reporter.artifact_ref,
            ...(reporterRateLimitEvents.length > 0
              ? { rate_limit_events: reporterRateLimitEvents }
              : {}),
          },
          reporterCompletedAt,
        );
        writePipelineState(pipelineStatePath, pipelineState);
      }
    }
  }

  const failedStageActor = (): string =>
    pipelineFailureStage === "reporter" ? (reporterActor ?? prepared.actor) : prepared.actor;

  const finalize = async (): Promise<RunResult | DeferredCleanup<RunResult>> => {
    if (result === "success" && worktreeResultPath) {
      enforceScheduleKataReview({
        task: prepared.task,
        catalogPath,
        resultPath: worktreeResultPath,
        projectId,
        rootDir: prepared.worktree.path,
      });
      const reviewBlockReason = reviewTaskBlockReason({
        mode: prepared.task.mode,
        resultPath: worktreeResultPath,
        ...(prepared.reviewGradeOutcome ? { gradeOutcome: prepared.reviewGradeOutcome } : {}),
      });
      if (reviewBlockReason) {
        result = "failure";
        pipelineBlockReason = reviewBlockReason;
        stderr = reviewBlockReason;
        process.stdout.write(`  Review not completed: ${reviewBlockReason}\n`);
      }
    }
    const completedAt = new Date().toISOString();
    const context = {
      repoRoot,
      schedulePath,
      executionPath,
      ...(catalogPath ? { catalogPath } : {}),
    };
    const downgraded = downgradeUnfilledResult(
      result,
      worktreeResultPath,
      prepared.task.mode ?? "edit",
      attemptResultScaffold,
      prepared.resultScaffold,
    );
    const effectiveResult: RunResult = downgraded.result;
    const unfilledBlock = downgraded.unfilledBlock;

    if (effectiveResult === "success") {
      // Validate the same state/actor constraints as `exec complete` before touching Git. In
      // particular, resume --by may run a different agent from the one that owns the claim; if we
      // merged first, the subsequent complete command would reject that actor and leave schedule
      // state at doing even though the deliverables had already landed and the worktree was gone.
      const completionPreflight = readCompletionPreflight(
        schedulePath,
        prepared.task.id,
        prepared.claimActor,
      );
      if (!completionPreflight.ok) {
        const reason = `completion preflight failed: ${completionPreflight.reason ?? "unknown reason"}`;
        process.stderr.write(`${reason}\n`);
        process.stdout.write(
          `  Blocked before integration: ${prepared.task.id} (worktree kept: ${prepared.worktree.path})\n`,
        );
        return "failure";
      }

      // 統合の段の失敗を block として記帳する。merge の前の失敗と、merge の後の撤去の失敗で共通。
      const blockIntegration = async (error: unknown): Promise<RunResult> => {
        const reason = integrationBlockReason(
          prepared.task.id,
          error instanceof Error ? error.message : String(error),
          prepared.worktree.path,
        );
        const integrateFailedAt = new Date().toISOString();
        recordIntegrateStage(pipelineStatePath, integrateFailedAt, () => ({
          status: "failed",
          completed_at: integrateFailedAt,
        }));
        if (worktreeResultPath)
          await updateResultStatus(worktreeResultPath, "blocked", completedAt, reason);
        spawnBlock(projectId, prepared.task.id, prepared.claimActor, reason, {
          ...(pipelineStateRef
            ? pipelineRecoveryMeta({
                stage: "integrate",
                evidenceRef: executorEvidenceRef,
                stateRef: pipelineStateRef,
                runId: pipelineState?.run_id ?? prepared.pipelineRunId,
              })
            : { limit_deferred: "false" }),
          ...stageActorMeta(prepared.claimActor, prepared.actor),
        });
        process.stderr.write(`${reason}\n`);
        process.stdout.write(
          `  Blocked: ${prepared.task.id} (worktree kept: ${prepared.worktree.path})\n`,
        );
        return "failure";
      };
      // A previous attempt may have merged successfully and failed only while removing the
      // worktree. In that case the branch is already contained in HEAD: do not create another
      // commit or merge. Discard only runner-owned lifecycle diffs left by the failure handler,
      // then continue with removal and completion.
      const alreadyMerged =
        resumeIntegration &&
        isExecBranchMergedIntoCurrent({ context, worktree: prepared.worktree });
      try {
        assertCommitScope(context, prepared.worktree, prepared.task.id, {
          scopeLogPath: integrateLogPath(pipelineStatePath),
          allowEditedPlan: prepared.pipelineResumeStage === "executor",
        });
        if (alreadyMerged) {
          const lifecyclePaths = new Set(
            [worktreeResultPath, pipelineStatePath]
              .filter((path): path is string => !!path)
              .map((path) => relative(prepared.worktree.path, path).split(sep).join("/")),
          );
          const dirtyTargets = commitTargetPaths(context, prepared.worktree, prepared.task.id);
          const unexpected = dirtyTargets.filter((path) => !lifecyclePaths.has(path));
          if (unexpected.length > 0) {
            throw new Error(
              `already-merged worktree has new task changes: ${unexpected.join(", ")}`,
            );
          }
          if (dirtyTargets.length > 0) {
            gitOutput(prepared.worktree.path, [
              "restore",
              "--source=HEAD",
              "--staged",
              "--worktree",
              "--",
              ...dirtyTargets,
            ]);
          }
          // The merged versions are already at root HEAD; drop the root's stale working copies
          // of the checkpoint files so they do not linger as reverse diffs.
          releaseRootWorkingCopies(
            repoRoot,
            (prepared.checkpointPaths ?? []).map((path) => repoRelativePath(repoRoot, path)),
          );
          process.stdout.write(
            `  [integrate] already merged: ${prepared.worktree.branch} (skipping commit and merge)\n`,
          );
          await runPostIntegration({
            entries: execDefaults.pipeline?.post_integration,
            repoRoot,
            ...integratedCommitRange(repoRoot, prepared.worktree.branch),
            logPath: runLogPath(
              prepared.resultPath ??
                taskRecordPaths(executionPath, prepared.task.id, prepared.pipelineRunId).result,
              "post-integration.log",
            ),
          });
        } else {
          // Record completion and integration start before the first commit. The succeeded state
          // is committed on the project exec branch before its merge, so successful runs retain a
          // durable integrate checkpoint after all worktrees are removed.
          if (worktreeResultPath)
            await updateResultStatus(worktreeResultPath, "complete", completedAt);
          const integrateStartedAt = new Date().toISOString();
          recordIntegrateStage(pipelineStatePath, integrateStartedAt, (current) => ({
            status: "running",
            actor: prepared.actor,
            attempts: (current?.attempts ?? 0) + 1,
            started_at: integrateStartedAt,
            completed_at: null,
          }));
          const mergeMessage = commitSubject(
            `exec(${prepared.task.id}): `,
            prepared.task.name?.trim() || "apply task changes",
          );
          const productNames = (prepared.worktree.repos ?? []).map((product) => product.name);
          try {
            // PJR-DF5Z: 統合だけの再試行では、commit の hook が worktree を作った時点の古い土台で走り、
            // 統合先で直した fixture に届かず同じ失敗を繰り返す。commit の前に統合先を取り込む。
            // 取り込みの衝突は、ファイル名を含むメッセージで統合の失敗として止める。
            if (resumeIntegration) {
              syncIntegrationTargetsBeforeCommit({
                prepared,
                state: pipelineState,
                repoRoot,
                executionPath,
              });
            }
            const productOutcomes = commitProductWorktrees({
              worktree: prepared.worktree,
              message: mergeMessage,
              targets: taskTargetsAtHead(context, prepared.worktree, prepared.task.id),
              scopeLogPath: integrateLogPath(pipelineStatePath),
              failureLogPath: integrateLogPath(pipelineStatePath),
              resultPath: worktreeResultPath,
            });
            const productRootNewFiles = productOutcomes.flatMap((outcome) =>
              outcome.rootNewFiles.map((path) => `${outcome.repo}:${path}`),
            );
            await commitWorktreeChangesAsync({
              context,
              worktree: prepared.worktree,
              taskId: prepared.task.id,
              scopeLogPath: integrateLogPath(pipelineStatePath),
              failureLogPath: integrateLogPath(pipelineStatePath),
              productsIntegratedByCaller: true,
              productRootNewFiles,
              allowEditedPlan: prepared.pipelineResumeStage === "executor",
              skipHooks: integrationCommitSkipHooks({
                pipeline: execDefaults.pipeline,
                worktreePath: prepared.worktree.path,
                pipelineStatePath,
              }),
            });
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            const repo =
              productNames.find((name) => message.startsWith(`${name}:`)) ?? PROJECT_REPO_NAME;
            recordRepoIntegration(pipelineStatePath, repo, {
              status: "failed",
              error: message,
            });
            throw new RepoIntegrationError({
              repo,
              cause: message,
              integrated: [],
              pending: [...productNames, PROJECT_REPO_NAME],
            });
          }

          // PJR-P8SX: 統合の commit を非同期にしたため、統合の前後の HEAD の取得と統合を、同じ
          // process の他のタスクの統合と排他にする。
          const { baseCommit, outputCommit } = await withTaskIntegrationLock(async () => {
            const integrationBase = gitOutput(repoRoot, ["rev-parse", "HEAD"]).trim();
            await integrateTaskRepositories({
              worktree: prepared.worktree,
              mergeMessage,
              checkProject: () =>
                projectMergeBlockers({
                  context,
                  worktree: prepared.worktree,
                  taskId: prepared.task.id,
                  releasePaths: prepared.checkpointPaths,
                }),
              beforeProjectMerge: async () => {
                if (!pipelineStatePath) return;
                const integrateCompletedAt = new Date().toISOString();
                recordIntegrateStage(pipelineStatePath, integrateCompletedAt, () => ({
                  status: "succeeded",
                  completed_at: integrateCompletedAt,
                }));
                await commitWorktreeChangesAsync({
                  context,
                  worktree: prepared.worktree,
                  taskId: prepared.task.id,
                  failureLogPath: integrateLogPath(pipelineStatePath),
                  productsIntegratedByCaller: true,
                  allowEditedPlan: prepared.pipelineResumeStage === "executor",
                });
              },
              mergeProject: () =>
                mergeWorktreeIntoCurrent({
                  context,
                  worktree: prepared.worktree,
                  taskId: prepared.task.id,
                  message: mergeMessage,
                  // prepare の checkpoint・成果物・統合段の state の commit を 1 件に畳む（PJR-SX7G）。
                  foldMessage: mergeMessage,
                  releaseRootPaths: prepared.checkpointPaths,
                  // 失敗・延期の後の記帳 commit が root の作業コピーを先に統合ブランチへ入れている
                  // 場合、同じ run の記録は両側の追加として競合する。exec branch 側を最新とする。
                  resolveConflictsWithBranchPaths: [
                    ...(prepared.checkpointPaths ?? []),
                    ...branchOwnedRunRecordPaths({
                      repoRoot,
                      executionPath,
                      branch: prepared.worktree.branch,
                      taskId: prepared.task.id,
                    }),
                  ],
                  failureLogPath: integrateLogPath(pipelineStatePath),
                }),
              record: (repo, patch) => recordRepoIntegration(pipelineStatePath, repo, patch),
              failureLogPath: integrateLogPath(pipelineStatePath),
              lockPath: schedulePath,
            });
            return {
              baseCommit: integrationBase,
              outputCommit: gitOutput(repoRoot, ["rev-parse", "HEAD"]).trim(),
            };
          });
          await runPostIntegration({
            entries: execDefaults.pipeline?.post_integration,
            repoRoot,
            baseCommit,
            outputCommit,
            logPath: runLogPath(
              prepared.resultPath ??
                taskRecordPaths(executionPath, prepared.task.id, prepared.pipelineRunId).result,
              "post-integration.log",
            ),
          });
        }
      } catch (error) {
        if (isExecBranchMergedIntoCurrent({ context, worktree: prepared.worktree })) {
          await prepared.onScopeIntegrated?.();
          await new ChangeScopeGate(executionPath).clearIntegrated(prepared.task.id);
        }
        return blockIntegration(error);
      }
      await prepared.onScopeIntegrated?.();
      await new ChangeScopeGate(executionPath).clearIntegrated(prepared.task.id);
      // PJR-NHT7: 撤去はロックの外で行い、完了の記帳はロックを取り直して行う。
      return new DeferredCleanup<RunResult>(
        () =>
          removeWorktree({
            context,
            worktree: prepared.worktree,
            taskId: prepared.task.id,
            deleteBranch: true,
          }),
        async (outcome) => {
          if (!outcome.ok) {
            if (!(outcome.error instanceof WorktreeRemovedBranchDeletionError)) {
              return blockIntegration(outcome.error);
            }
            // The task changes are already merged and the worktree is gone. Keep task completion
            // independent from branch housekeeping, but make the residue and recovery command clear.
            process.stderr.write(`Warning: ${outcome.error.message}; run exec worktree prune.\n`);
          }
          spawnComplete(projectId, prepared.task.id, prepared.claimActor);
          process.stdout.write(`  Done: ${prepared.task.id}\n`);
          return "success";
        },
      );
    } else if (effectiveResult === "rate_limit") {
      // Keep the worktree for the due-time resume path; do not merge partial changes.
      const activeLimit = pipelineFailureStage === "reporter" ? reporterLimit : limit;
      const activeAttempts = pipelineFailureStage === "reporter" ? reporterAttempts : attempts;
      const totalAttempts = (prepared.priorLimitAttempts ?? 0) + activeAttempts;
      const reason = activeLimit
        ? `${activeLimit.kind} reached${activeLimit.resume_at ? `; resume_at=${activeLimit.resume_at}` : ""}`
        : (pipelineBlockReason ?? "rate limit reached");
      if (worktreeResultPath)
        await updateResultStatus(worktreeResultPath, "blocked", completedAt, reason);
      const rateLimitActorMeta = stageActorMeta(prepared.claimActor, failedStageActor());
      spawnBlock(
        projectId,
        prepared.task.id,
        prepared.claimActor,
        reason,
        activeLimit
          ? {
              ...limitEventMeta(activeLimit, {
                attempts: totalAttempts,
                worktree: prepared.worktree.path,
              }),
              ...rateLimitActorMeta,
              ...(prepared.pipelineRunId
                ? pipelineRecoveryMeta({
                    stage: pipelineFailureStage,
                    evidenceRef: executorEvidenceRef,
                    stateRef: pipelineStateRef,
                    runId: pipelineState?.run_id ?? prepared.pipelineRunId,
                  })
                : {}),
            }
          : {
              limit_deferred: "false",
              ...rateLimitActorMeta,
              ...(prepared.pipelineRunId
                ? pipelineRecoveryMeta({
                    stage: pipelineFailureStage,
                    evidenceRef: executorEvidenceRef,
                    stateRef: pipelineStateRef,
                    runId: pipelineState?.run_id ?? prepared.pipelineRunId,
                  })
                : {}),
            },
      );
      process.stdout.write(
        activeLimit?.auto_resume
          ? `  Deferred: ${prepared.task.id} until ${activeLimit.resume_at} (worktree kept: ${prepared.worktree.path})\n`
          : `  Rate limited: ${prepared.task.id}; automatic resume unavailable (worktree kept: ${prepared.worktree.path})\n`,
      );
    } else {
      const blockReason = unfilledBlock
        ? "agent exited 0 but result is incomplete or its frontmatter differs from the scaffold (treated as blocked)"
        : (pipelineBlockReason ?? extractBlockReason(stderr));
      if (worktreeResultPath)
        await updateResultStatus(worktreeResultPath, "blocked", completedAt, blockReason);
      spawnBlock(projectId, prepared.task.id, prepared.claimActor, blockReason, {
        limit_deferred: "false",
        ...stageActorMeta(prepared.claimActor, failedStageActor()),
        ...(prepared.pipelineRunId
          ? pipelineRecoveryMeta({
              stage: pipelineFailureStage,
              evidenceRef: executorEvidenceRef,
              stateRef: pipelineStateRef,
              runId: pipelineState?.run_id ?? prepared.pipelineRunId,
            })
          : {}),
      });
      process.stdout.write(
        `  ${unfilledBlock ? "Blocked (result incomplete or frontmatter changed)" : "Failed"}: ${prepared.task.id} (worktree kept: ${prepared.worktree.path})\n`,
      );
    }

    return effectiveResult;
  };

  return runWithDeferredCleanup(
    withExecLifecycleMutex(lifecycleLock, executionPath, {
      actor: prepared.claimActor,
      label: `integrate ${prepared.task.id}`,
    }),
    finalize,
  );
}

// 統合の段の再試行で commit の前に、統合先（project は root の現在ブランチ）の直しを exec branch へ
// 取り込む。未 commit の成果は取り込みの前に控えて戻す。run の記録は exec branch 側を採る。
function syncIntegrationTargetsBeforeCommit(params: {
  prepared: PreparedTask;
  state: PipelineState | undefined;
  repoRoot: string;
  executionPath: string;
}): void {
  const { prepared, repoRoot } = params;
  const taskId = prepared.task.id;
  const projectTarget = currentBranch(repoRoot);
  const oursPaths = [
    ...new Set(
      [prepared.worktree.branch, projectTarget].flatMap((branch) =>
        branchOwnedRunRecordPaths({
          repoRoot,
          executionPath: params.executionPath,
          branch,
          taskId,
        }).map((path) => repoRelative(repoRoot, path)),
      ),
    ),
  ].sort();
  process.stdout.write(`  Syncing integration targets before integration commit: ${taskId}\n`);
  const synced = syncTaskWorktreesWithIntegrationTargets({
    worktree: prepared.worktree,
    projectTarget,
    message: `exec(${taskId}): merge integration target before integration retry`,
    projectOursPaths: oursPaths,
    integratedProducts: params.state ? integratedRepoNames(params.state) : undefined,
  });
  for (const entry of synced) {
    process.stdout.write(
      `  [sync] ${entry.repo}: ${entry.status} (${entry.target})` +
        `${entry.detail ? ` — ${entry.detail}` : ""}\n`,
    );
  }
}

// 統合の段の失敗の理由（検査の名前・commit の対象外のパス・merge の失敗など、失敗した操作の
// メッセージ）に、worktree の成果を保ったまま続ける次の操作を足す。block の理由と result の
// 両方へ同じ文を残す（PJR-ED0K）。
export function integrationBlockReason(
  taskId: string,
  cause: string,
  worktreePath: string,
): string {
  return (
    `integration failed: ${cause.trim() || "unknown error"}; worktree kept: ${worktreePath}; ` +
    `next: fix the artifacts with exec resume --task ${taskId} --resume-from executor ` +
    `(syncs the integration target first), or retry only the integration with ` +
    `exec resume --task ${taskId}`
  );
}

export type PreparedTaskOutcome = {
  prepared: PreparedTask;
  result: RunResult;
};

export async function runPreparedTaskSafely(
  prepared: PreparedTask,
  projectId: string | undefined,
  repoRoot: string,
  schedulePath: string,
  executionPath: string,
  catalogPath: string | undefined,
  execDefaults: ExecDefaultsConfig,
  dryRun: boolean,
  lifecycleLock?: AsyncLock,
): Promise<PreparedTaskOutcome> {
  try {
    const result = await runPreparedTask(
      prepared,
      projectId,
      repoRoot,
      schedulePath,
      executionPath,
      catalogPath,
      execDefaults,
      dryRun,
      lifecycleLock,
    );
    return { prepared, result };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`[run] error: ${prepared.worktree.name}: ${message}\n`);
    const block = async (): Promise<void> => {
      if (!dryRun) {
        const completedAt = new Date().toISOString();
        if (prepared.resultPath)
          await updateResultStatus(prepared.resultPath, "blocked", completedAt);
        spawnBlock(projectId, prepared.task.id, prepared.claimActor, `runner error: ${message}`, {
          limit_deferred: "false",
          ...stageActorMeta(prepared.claimActor, prepared.actor),
        });
      }
    };
    if (lifecycleLock) await lifecycleLock.runExclusive(block);
    else await block();
    return { prepared, result: "failure" };
  }
}
