import { registerGradeResultPaths } from "./register-grade-scope.js";
import { unescapeMarkdownCell } from "../../shared/text.js";
import { readPlanFile } from "../../shared/plan-conventions.js";
import { mergeRegisterBranch } from "../../shared/register-merge.js";
import { publishRegisterTicket } from "./register-sync.js";
import { executorStageResumeHint } from "../evidence.js";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { isAuthoringApproach } from "../../kata/authoring.js";
import { registerDependencyBlockReason } from "../../register/dependency.js";
import { type PjrItem, type RegisterPaths } from "../../register/register.js";
import {
  loadConfig,
  resolveAgentMember,
  type AgentProvider,
} from "../../shared/specdojo-config.js";
import { integrationCommitSkipHooks } from "../commit-hook-skips.js";
import { gradeCheckpointPaths } from "../grade-checkpoint.js";
import {
  createPipelineState,
  pipelineStateLocation,
  readPipelineState,
  recordedRunCommitBodies,
  updatePipelineStage,
  writePipelineState,
  type PipelineState,
} from "../pipeline-state.js";
import { integratedCommitRange, runPostIntegration } from "../post-integration.js";
import { buildInPlaceStem } from "../plans.js";
import { resolveProductBranches } from "../product-branches.js";
import { appendGitFailureLog } from "../../shared/git.js";
import { registerProductMessage, resolveRerunCommitPlan } from "../register-product-message.js";
import { findResumableRegisterRun, type RegisterResumeArtifacts } from "../register-resume.js";
import {
  generateRegisterPlan,
  requireRunnableRegisterItem,
  resolveRegisterRunTarget,
  registerProductTargetHints,
  sanitizeRegisterConclusion,
  ticketPathFromItem,
  type RegisterItemSummary,
} from "../register.js";
import {
  commitProductWorktrees,
  integrateTaskRepositories,
  withTaskIntegrationLock,
  PROJECT_REPO_NAME,
  projectMergeBlockers,
  RepoIntegrationError,
} from "../repo-integration.js";
import {
  productIntegrationTrace,
  recordResultTrace,
  registerProjectMergeMessage,
  traceKey,
} from "../repo-trace.js";
import { readResultFrontmatterSnapshot, scaffoldResult, updateResultStatus } from "../results.js";
import {
  recordPathForRead,
  recordRef,
  runEvidencePath,
  runLogPath,
  taskRecordPaths,
} from "../run-records.js";
import { qualifyTaskId } from "../shared.js";
import {
  configuredProductRepos,
  integrationBranchOverrideRecord,
  productCommitBodyRequests,
  reserveProductBranches,
  withProductRepoPrompt,
} from "../task-repos.js";
import {
  checkpointAndEnsureWorktree,
  assertCommitScope,
  commitTargetPaths,
  commitWorktreeChangesAsync,
  discardStaleExecWorktree,
  isExecBranchMergedIntoCurrent,
  mergeWorktreeIntoCurrent,
  removeWorktree,
  taskTargetsAtHead,
  WorktreeRemovedBranchDeletionError,
  UncommittedChangesError,
  worktreeStatusPaths,
} from "../worktree-ops.js";
import {
  findExecWorktree,
  gitOutput,
  type ExecWorktree,
  type ProductWorktree,
} from "../worktree.js";
import {
  isWorktreeCleanupInProgress,
  releaseWorktreeCleanupLock,
  tryAcquireWorktreeCleanupLock,
  worktreeCleanupInProgressReason,
} from "../worktree-cleanup-lock.js";
import { runAgentPipeline } from "./agent-pipeline.js";
import { DeferredCleanup, runWithDeferredCleanup } from "./deferred-cleanup.js";
import {
  agentEnvironment,
  expandPromptRefs,
  extractBlockReason,
  pathInsideWorktree,
  reportProductWorktrees,
  runWithRetry,
} from "./agent.js";
import {
  commitSubject,
  integrateLogPath,
  recordIntegrateStage,
  recordRepoIntegration,
  repoRelativePath,
} from "./mode-shared.js";
import {
  isRegisterPipelineRequested,
  registerReporterManagedPaths,
  registerRunnerManagedPaths,
  resolveRegisterCommand,
  resolveRegisterPipelineCommand,
  spawnRegisterTransition,
  type RegisterRunContext,
} from "./register-core.js";
import { runRegisterPostReview } from "./register-post-review.js";
import { prepareRegisterForceRestart } from "./register-restart.js";
import {
  commitRegisterStateAsync,
  rebuildRootRegisterViews,
  registerPathsInsideWorktree,
  registerWaitSummary,
} from "./register-state.js";
import { downgradeUnfilledResult } from "./schedule-prepare.js";
import { appendScopeWaitNotes } from "./change-scope.js";
import { appendResumeNotesToPlan, nextResumeNotes } from "./resume-notes.js";
import {
  rateLimitRecoveryReason,
  resolvePinnedRateLimitRunOptions,
  type AsyncLock,
  type RunOpts,
  type RunResult,
} from "./shared.js";

// 全体再実行が既存 run の未統合成果を破棄しないための保護。既存 worktree に再開可能な run
// （executor 成功済みで reporter か統合が未完了）が残っている場合だけ理由を返し、呼び出し側が
// 破壊的操作（discardStaleExecWorktree）の手前で中断できるようにする。--force-restart で無効化できる。
export function protectResumableRegisterWorktree(
  context: RegisterRunContext,
  opts: RunOpts,
  taskId: string,
  worktreeTaskId: string,
): string | null {
  if (opts.forceRestart) return null;
  const worktree = findExecWorktree(context.repoRoot, worktreeTaskId);
  if (!worktree) return null;
  const lookup = findResumableRegisterRun({
    repoRoot: context.repoRoot,
    worktreePath: worktree.path,
    executionPath: context.executionPath,
    taskId,
  });
  if (lookup.kind !== "resumable") return null;
  const { stage, runId } = lookup.target;
  const stopped =
    stage === "integrate"
      ? `run ${runId} finished the reporter but not the integration`
      : stage === "reporter"
        ? `executor already succeeded in run ${runId}`
        : `executor was interrupted in run ${runId}`;
  return (
    `refusing to re-run ${taskId}: ${stopped}; ` +
    `its changes are still unintegrated in ${worktree.path}. ` +
    `Resume the ${stage} stage with --resume, or discard the worktree with --force-restart.`
  );
}

type FinalizeRegisterWorktreeParams = {
  context: RegisterRunContext;
  opts: RunOpts;
  registerPaths: RegisterPaths;
  item: PjrItem;
  ticketPath: string | null;
  worktree: ExecWorktree;
  stem: string;
  worktreeResultPath: string;
  resultScaffold: Record<string, unknown>;
  agentResult: RunResult;
  stderr: string;
  actor: string;
  // root 側の実行管理ファイル（plan / result / 個票 / イベント）。merge 前に解放し、失敗時は
  // wait commit にまとめる。関数を渡した場合はロックを取った後に評価する。
  bookkeepingPaths: readonly string[] | (() => readonly string[]);
  // pipeline 実行の run state（統合段の記録先）。単一 agent 実行では未指定。
  pipelineStatePath?: string;
  transitionReason?: string;
  // 統合段の再試行。前回の attempt が merge 済みで後段だけ失敗した場合に備え、
  // 取り込み済みの exec ブランチを再 merge せず後続の手順を続ける。
  resumedIntegration?: boolean;
  // executor 段から再開した run の場合に true。worktree 内で直した plan を
  // commitWorktreeChanges でコミット対象に含める。
  resumedExecutor?: boolean;
  // runner 自身が判定した失敗理由（統合再開前の親検証の失敗など）。agent の stderr から理由を
  // 抜き出さず、この文言を waiting の理由にする。
  runnerBlockReason?: string;
  // exec-lifecycle のロック。統合と記帳はこの中で行い、worktree の撤去はロックの外で行う。
  lifecycleLock?: AsyncLock;
};

// register worktree 実行の Phase 3（成果物統合と状態遷移）。成功なら worktree の成果物を
// commit → worktree 側で register review → 統合ブランチへ merge commit 1件 → worktree 撤去、
// 失敗なら worktree を保持したまま waiting へ戻す（wait commit 1件）。通常実行・reporter 再開・
// 統合再開で同じ後処理を通す。統合ブランチの first-parent に増えるのは、成功時の merge commit
// （start → review の遷移事象、plan / result、成果物を含む）か失敗時の wait commit だけになる。
// 撤去は lifecycleLock の外で行い、その後の派生ビューの再生成と post-review はロックを取り直して
// 行う（PJR-NHT7）。
export function finalizeRegisterWorktreeRun(
  params: FinalizeRegisterWorktreeParams,
): Promise<RegisterItemSummary> {
  return runWithDeferredCleanup(params.lifecycleLock, () => integrateRegisterWorktreeRun(params));
}

async function integrateRegisterWorktreeRun(
  params: FinalizeRegisterWorktreeParams,
): Promise<RegisterItemSummary | DeferredCleanup<RegisterItemSummary>> {
  const { context, registerPaths, item, ticketPath, worktree, stem, agentResult, actor } = params;
  const { projectId, schedulePath, executionPath, repoRoot } = context;
  const wtContext = { repoRoot, schedulePath, executionPath };
  const postIntegration = (baseCommit: string, outputCommit: string) =>
    runPostIntegration({
      entries: context.execDefaults.pipeline?.post_integration,
      repoRoot,
      baseCommit,
      outputCommit,
      logPath: runLogPath(
        resolve(repoRoot, repoRelativePath(worktree.path, params.worktreeResultPath)),
        "post-integration.log",
      ),
    });
  const suppliedBookkeepingPaths =
    typeof params.bookkeepingPaths === "function"
      ? params.bookkeepingPaths()
      : params.bookkeepingPaths;
  // The wait commit must contain the saved executor evidence as well as plan/result/state.
  // Keep these paths in the shared bookkeeping set for both wait synchronization and resume
  // integration. Never manufacture evidence for a run that stopped before the executor.
  const pipelineRecords = params.pipelineStatePath
    ? [params.pipelineStatePath, runEvidencePath(params.pipelineStatePath)]
        .filter((path) => existsSync(path))
        .map((path) => resolve(repoRoot, repoRelativePath(worktree.path, path)))
    : [];
  const bookkeepingPaths = [...new Set([...suppliedBookkeepingPaths, ...pipelineRecords])];
  const worktreeRegisterPaths = registerPathsInsideWorktree(repoRoot, worktree.path, registerPaths);
  const worktreeTicketPath = ticketPath
    ? pathInsideWorktree(repoRoot, worktree.path, ticketPath)
    : null;
  const waitSummary = (reason: string, reasonMaxLength?: number): RegisterItemSummary =>
    registerWaitSummary({
      repoRoot,
      projectId,
      registerPaths,
      item,
      ticketPath,
      reason,
      reasonMaxLength,
      actor,
      worktree,
      bookkeepingPaths,
    });
  const postReview = async (
    baseCommit: string,
    outputCommit: string,
  ): Promise<RegisterItemSummary | undefined> => {
    if (!context.postReview) return undefined;
    if (!ticketPath) {
      throw new Error(`register post-review requires an item ticket: ${item.id}`);
    }
    const reviewed = await runRegisterPostReview({
      context,
      opts: params.opts,
      registerPaths,
      item,
      ticketPath,
      stem,
      editPlanPath: recordPathForRead(context.executionPath, "plan", stem),
      editResultPath: resolve(repoRoot, repoRelativePath(worktree.path, params.worktreeResultPath)),
      baseCommit,
      outputCommit,
      worktreePath: worktree.path,
      editPipelineStatePath: params.pipelineStatePath,
    });
    process.stdout.write(
      `post-review done: ${item.id} (verdict transition: ${reviewed.transition})\n`,
    );
    return {
      id: item.id,
      title: item.title,
      outcome: reviewed.outcome,
      transition: reviewed.transition,
      commit: reviewed.commit ?? `committed ${outputCommit.slice(0, 12)}`,
      reason: reviewed.reason,
    };
  };
  const blockedInReview = (error: unknown, prefix: string): RegisterItemSummary => {
    const reason = sanitizeRegisterConclusion(
      `${prefix}: ${error instanceof Error ? error.message : String(error)}`,
      error instanceof UncommittedChangesError ? 4000 : undefined,
    );
    const integrateFailedAt = new Date().toISOString();
    recordIntegrateStage(params.pipelineStatePath, integrateFailedAt, () => ({
      status: "failed",
      completed_at: integrateFailedAt,
    }));
    process.stdout.write(`  Blocked: ${item.id} (worktree kept: ${worktree.path})\n`);
    return {
      id: item.id,
      title: item.title,
      outcome: "failure",
      transition: "review",
      commit: "incomplete",
      reason,
      ...(error instanceof UncommittedChangesError ? { uncommittedFiles: error.files.length } : {}),
    };
  };
  // merge の後の撤去をロックの外へ回す。root はすでに review で、撤去だけが失敗した場合は
  // review を維持して `--resume` で cleanup だけをやり直す。撤去後の branch 削除だけが失敗した
  // 場合は、成果の統合を取り消さず cleanup 警告として扱う。worktree ごとのロックは
  // exec-lifecycle のロックの中で取り、同じ項目の再実行・再開が撤去と重ならないようにする。
  const deferCleanup = (
    baseCommit: string,
    outputCommit: string,
  ): RegisterItemSummary | DeferredCleanup<RegisterItemSummary> => {
    try {
      // Intake must succeed before removing the worktree needed for integration resume.
      mergeRegisterBranch(projectId);
    } catch (error) {
      return blockedInReview(error, "register intake failed");
    }
    const worktreeTaskId = qualifyTaskId(projectId, item.id);
    const cleanupLock = tryAcquireWorktreeCleanupLock(executionPath, worktreeTaskId, actor);
    if (!cleanupLock) {
      rebuildRootRegisterViews(projectId, item.id);
      return blockedInReview(
        new Error(worktreeCleanupInProgressReason(worktreeTaskId)),
        "integrate cleanup failed",
      );
    }
    return new DeferredCleanup<RegisterItemSummary>(
      () => {
        try {
          removeWorktree({ context: wtContext, worktree, taskId: stem, deleteBranch: true });
        } finally {
          releaseWorktreeCleanupLock(cleanupLock);
        }
      },
      async (outcome) => {
        if (!outcome.ok) {
          if (!(outcome.error instanceof WorktreeRemovedBranchDeletionError)) {
            rebuildRootRegisterViews(projectId, item.id);
            return blockedInReview(outcome.error, "integrate cleanup failed");
          }
          process.stderr.write(`Warning: ${outcome.error.message}; run exec worktree prune.\n`);
        }
        rebuildRootRegisterViews(projectId, item.id);
        const reviewed = await postReview(baseCommit, outputCommit);
        if (reviewed) return reviewed;
        const sha = outputCommit.slice(0, 12);
        process.stdout.write(
          `run done: ${item.id} (status: review — confirm and close with "register close")\n`,
        );
        return {
          id: item.id,
          title: item.title,
          outcome: "success",
          transition: "review",
          commit: `committed ${sha}`,
        };
      },
    );
  };

  const completedAt = new Date().toISOString();
  const worktreeResultPath = params.worktreeResultPath;
  const scopeLogPath =
    integrateLogPath(params.pipelineStatePath) ??
    taskRecordPaths(
      resolve(worktree.path, repoRelativePath(repoRoot, executionPath)),
      item.id,
      stem,
    ).log("integrate.log");
  const { result: effectiveResult, unfilledBlock } = downgradeUnfilledResult(
    agentResult,
    worktreeResultPath,
    "edit",
    params.resultScaffold,
  );

  if (effectiveResult === "success") {
    // A prior integration attempt may have completed the merge and failed only while removing the
    // worktree. The register item and result at root are already in their final review/complete
    // state, so an integration resume must only clean up. Replaying start/review or advancing the
    // exec branch here would force a second merge commit for the same task.
    if (
      params.resumedIntegration &&
      isExecBranchMergedIntoCurrent({ context: wtContext, worktree })
    ) {
      await params.opts.onScopeIntegrated?.();
      const worktreeTaskId = qualifyTaskId(projectId, item.id);
      if (isWorktreeCleanupInProgress(executionPath, worktreeTaskId)) {
        return blockedInReview(
          new Error(worktreeCleanupInProgressReason(worktreeTaskId)),
          "integrate cleanup failed",
        );
      }
      const { baseCommit, outputCommit } = integratedCommitRange(repoRoot, worktree.branch);
      try {
        assertCommitScope(wtContext, worktree, stem, { scopeLogPath });
        const lifecyclePaths = new Set(
          [worktreeResultPath, params.pipelineStatePath]
            .filter((path): path is string => !!path)
            .map((path) => repoRelativePath(worktree.path, path)),
        );
        const dirtyTargets = commitTargetPaths(wtContext, worktree, stem);
        const unexpected = dirtyTargets.filter((path) => !lifecyclePaths.has(path));
        if (unexpected.length > 0) {
          throw new Error(`already-merged worktree has new task changes: ${unexpected.join(", ")}`);
        }
        if (dirtyTargets.length > 0) {
          gitOutput(worktree.path, [
            "restore",
            "--source=HEAD",
            "--staged",
            "--worktree",
            "--",
            ...dirtyTargets,
          ]);
        }
        process.stdout.write(
          `  [integrate] already merged: ${worktree.branch} (skipping transitions, commit, and merge)\n`,
        );
      } catch (error) {
        return blockedInReview(error, "integrate cleanup failed");
      }
      await postIntegration(baseCommit, outputCommit);
      return deferCleanup(baseCommit, outputCommit);
    }

    await updateResultStatus(worktreeResultPath, "complete", completedAt);
    const baseCommit = gitOutput(repoRoot, ["rev-parse", "HEAD"]).trim();
    const subject = commitSubject(`exec(register ${item.id}): `, item.title);
    // PJR-30SW: プロダクト側の commit と merge commit、プロジェクト側の merge commit に
    // `Refs: <project-id>:<item-id>` を付ける（PJR-1SXK）。
    const itemTraceKey = traceKey(projectId, item.id);
    const projectConfig =
      (worktree.repos?.length ?? 0) > 0
        ? loadConfig(repoRoot).config?.projects[projectId]
        : undefined;
    // PJR-3KWM: executor の報告にある本文は、`repos[].commit_body` のリポジトリの commit にだけ入る。
    const commitBodies =
      (worktree.repos?.length ?? 0) > 0
        ? recordedRunCommitBodies(worktree.path, params.pipelineStatePath)
        : new Map<string, string>();
    const productMessage = (product: ProductWorktree, kind: "commit" | "merge"): string => {
      const repoConfig = projectConfig?.repos?.find((repo) => repo.name === product.name);
      // PJR-AHZK: 流し直しの commit は `repos[].rerun_commit` で「(run N)」か `fixup!` にする。
      const rerun =
        kind === "commit"
          ? resolveRerunCommitPlan({
              repoPath: product.path,
              projectId,
              itemId: item.id,
              repoConfig,
            })
          : undefined;
      if (rerun?.shape === "numbered" && rerun.fallbackReason) {
        const note = `${product.name}: ${rerun.fallbackReason}`;
        process.stdout.write(`  [integrate] ${note}\n`);
        appendGitFailureLog(scopeLogPath, [
          `=== ${new Date().toISOString()} rerun_commit fallback ===`,
          note,
          "",
        ]);
      }
      return registerProductMessage({
        body: kind === "commit" ? commitBodies.get(product.name) : undefined,
        projectId,
        item,
        ticketPath,
        projectConfig,
        product,
        kind,
        priorCommitCount: rerun && rerun.shape !== "first" ? rerun.priorCommitCount : 0,
        fixupOf: rerun?.shape === "fixup" ? rerun.fixupOf : undefined,
        repoConfig,
      });
    };
    const integrateStartedAt = new Date().toISOString();
    recordIntegrateStage(params.pipelineStatePath, integrateStartedAt, (current) => ({
      status: "running",
      actor,
      attempts: (current?.attempts ?? 0) + 1,
      started_at: integrateStartedAt,
      completed_at: null,
    }));
    let outputCommit: string;
    try {
      const productNames = (worktree.repos ?? []).map((product) => product.name);
      try {
        assertCommitScope(wtContext, worktree, stem, {
          scopeLogPath,
          allowEditedPlan: params.resumedExecutor === true,
        });
        const productOutcomes = commitProductWorktrees({
          worktree,
          message: (product) => productMessage(product, "commit"),
          targets: taskTargetsAtHead(wtContext, worktree, stem),
          scopeLogPath,
          failureLogPath: integrateLogPath(params.pipelineStatePath),
          resultPath: worktreeResultPath,
        });
        const productRootNewFiles = productOutcomes.flatMap((outcome) =>
          outcome.rootNewFiles.map((path) => `${outcome.repo}:${path}`),
        );
        await publishRegisterTicket(projectId, worktree.path, worktreeTicketPath);
        await commitWorktreeChangesAsync({
          context: wtContext,
          worktree,
          taskId: stem,
          message: subject,
          scopeLogPath,
          failureLogPath: integrateLogPath(params.pipelineStatePath),
          productsIntegratedByCaller: true,
          productRootNewFiles,
          allowEditedPlan: params.resumedExecutor === true,
          skipHooks: integrationCommitSkipHooks({
            pipeline: context.execDefaults.pipeline,
            worktreePath: worktree.path,
            pipelineStatePath: params.pipelineStatePath,
          }),
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const repo =
          productNames.find((name) => message.startsWith(`${name}:`)) ?? PROJECT_REPO_NAME;
        recordRepoIntegration(params.pipelineStatePath, repo, {
          status: "failed",
          error: message,
        });
        if (error instanceof UncommittedChangesError) throw error;
        throw new RepoIntegrationError({
          repo,
          cause: message,
          integrated: [],
          pending: [...productNames, PROJECT_REPO_NAME],
        });
      }

      let executor = actor;
      let reporter = "-";
      if (params.pipelineStatePath && existsSync(params.pipelineStatePath)) {
        const state = readPipelineState(params.pipelineStatePath);
        executor = state.stages.executor.actor ?? executor;
        reporter = state.stages.reporter.actor ?? reporter;
      }
      const mergeMessage = registerProjectMergeMessage({
        subject,
        executor,
        reporter,
        projectId,
        itemId: item.id,
      });
      // PJR-P8SX: 統合の commit を非同期にしたため、統合と直後の HEAD の取得を、同じ process の
      // 他のタスクの統合と排他にする。
      outputCommit = await withTaskIntegrationLock(async () => {
        await integrateTaskRepositories({
          worktree,
          mergeMessage,
          productMergeMessage: (product) => productMessage(product, "merge"),
          checkProject: () =>
            projectMergeBlockers({
              context: wtContext,
              worktree,
              taskId: stem,
              releasePaths: bookkeepingPaths,
              ownedPaths: bookkeepingPaths,
            }),
          beforeProjectMerge: async () => {
            // review は exec branch 側（worktree）で記録し、最後の project merge commit に
            // 同梱する。統合ブランチで遷移すると first-parent に独立した commit が増える。
            if (
              !spawnRegisterTransition(
                projectId,
                [
                  "review",
                  "--id",
                  item.id,
                  "--by",
                  actor,
                  ...(params.transitionReason ? ["--reason", params.transitionReason] : []),
                ],
                worktree.path,
              )
            ) {
              throw new Error(`register review transition failed: ${item.id}`);
            }
            // プロダクトの統合後・プロジェクトの統合前に、統合先の commit snapshot を result の
            // trace 表へ記録し、プロジェクト側の merge commit に同梱する。宣言の無い project では
            // 記録せず、result は従来どおりになる。
            const products = worktree.repos ?? [];
            const tracePaths: string[] = [];
            if (products.length > 0 && existsSync(worktreeResultPath)) {
              recordResultTrace({
                resultPath: worktreeResultPath,
                traceKey: itemTraceKey,
                traces: products.map(productIntegrationTrace),
              });
              tracePaths.push(worktreeResultPath);
            }
            const integrateCompletedAt = new Date().toISOString();
            recordIntegrateStage(params.pipelineStatePath, integrateCompletedAt, () => ({
              status: "succeeded",
              completed_at: integrateCompletedAt,
            }));
            await commitRegisterStateAsync(
              worktree.path,
              worktreeRegisterPaths,
              `exec(register ${item.id}): review`,
              worktreeTicketPath,
              [...(params.pipelineStatePath ? [params.pipelineStatePath] : []), ...tracePaths],
              integrateLogPath(params.pipelineStatePath),
            );
          },
          mergeProject: () =>
            mergeWorktreeIntoCurrent({
              context: wtContext,
              worktree,
              taskId: stem,
              message: mergeMessage,
              // start の checkpoint・成果物・review の commit を 1 件に畳み、統合先に入る commit を
              // 畳んだ 1 件と merge commit の 2 件にする（PJR-SX7G）。
              foldMessage: subject,
              releaseRootPaths: [...bookkeepingPaths],
              // waiting を複数回経た項目では、wait 時の同期後も統合先と exec branch の双方で
              // 記帳ファイルが変わる。項目自身の記帳ファイルだけの競合は exec branch 側で解決する。
              resolveConflictsWithBranchPaths: [...bookkeepingPaths],
              failureLogPath: integrateLogPath(params.pipelineStatePath),
            }),
          record: (repo, patch) => recordRepoIntegration(params.pipelineStatePath, repo, patch),
          failureLogPath: integrateLogPath(params.pipelineStatePath),
          lockPath: schedulePath,
        });
        return gitOutput(repoRoot, ["rev-parse", "HEAD"]).trim();
      });
    } catch (error) {
      // The merge may already have succeeded and only a later step failed. Root now contains the
      // complete result and review transition; adding a wait commit would create a second
      // first-parent entry and a resume would create a third. Keep review intact and let
      // integration resume perform cleanup only.
      if (isExecBranchMergedIntoCurrent({ context: wtContext, worktree })) {
        await params.opts.onScopeIntegrated?.();
        rebuildRootRegisterViews(projectId, item.id);
        return blockedInReview(error, "integrate failed");
      }
      const reason = sanitizeRegisterConclusion(
        `integrate failed: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof UncommittedChangesError ? 4000 : undefined,
      );
      const integrateFailedAt = new Date().toISOString();
      recordIntegrateStage(params.pipelineStatePath, integrateFailedAt, () => ({
        status: "failed",
        completed_at: integrateFailedAt,
      }));
      await updateResultStatus(worktreeResultPath, "blocked", completedAt, reason);
      process.stdout.write(`  Blocked: ${item.id} (worktree kept: ${worktree.path})\n`);
      const scopeError = error instanceof UncommittedChangesError;
      const summary = waitSummary(reason, scopeError ? 4000 : undefined);
      return {
        ...summary,
        commit: "incomplete",
        ...(scopeError ? { uncommittedFiles: error.files.length } : {}),
      };
    }

    await postIntegration(baseCommit, outputCommit);
    await params.opts.onScopeIntegrated?.();
    // post-review の差分範囲は、撤去を待つ間に別項目の commit が積まれても変わらないよう、
    // merge の直後の HEAD で固定する。
    return deferCleanup(baseCommit, outputCommit);
  }

  // 失敗 / rate limit: worktree は保持し（調査・再開のため）、waiting へ遷移する。
  const baseReason = params.runnerBlockReason
    ? params.runnerBlockReason
    : unfilledBlock
      ? "agent exited 0 but result is incomplete or its frontmatter differs from the scaffold (treated as blocked)"
      : agentResult === "rate_limit"
        ? "rate limit reached"
        : extractBlockReason(params.stderr);
  const reason = [baseReason, params.transitionReason].filter(Boolean).join("; ");
  await updateResultStatus(
    worktreeResultPath,
    "blocked",
    completedAt,
    sanitizeRegisterConclusion(reason),
  );
  process.stdout.write(
    `run failed: ${item.id} (status: waiting; worktree kept: ${worktree.path})\n`,
  );
  return waitSummary(reason);
}

// register 項目1件の worktree 実行。成果物は worktree に隔離し、短い setup/finalize だけを
// lifecycleLock で直列化する。start の checkpoint と成功時の review は exec branch に置き、
// project develop の first-parent には task 単位の merge commit だけを追加する。失敗時は
// start を含む管理成果物を root へ戻し、wait 遷移と同じ commit にまとめる。
export async function runSingleRegisterItemWorktree(
  context: RegisterRunContext,
  opts: RunOpts,
  pjrId: string,
  lifecycleLock?: AsyncLock,
  preparation?: { state: PipelineState; artifacts: RegisterResumeArtifacts },
): Promise<RegisterItemSummary> {
  const { projectId, schedulePath, executionPath, repoRoot, worktreeBase } = context;
  const wtContext = { repoRoot, schedulePath, executionPath };
  const { registerPaths, item } = resolveRegisterRunTarget(projectId, pjrId);
  const dependencyReason = registerDependencyBlockReason(registerPaths, item);
  if (dependencyReason)
    return {
      id: item.id,
      title: item.title,
      outcome: "skipped",
      transition: "none",
      commit: "skipped",
      reason: dependencyReason,
    };
  // 状態遷移の書き込み先（登録項目の正本）。commit 対象に必ず含める。
  const ticketPath = ticketPathFromItem(item, registerPaths.projectRegisterPath);
  requireRunnableRegisterItem(item);

  const pipelineMode = isRegisterPipelineRequested(opts);
  const pipelineAgents = pipelineMode
    ? resolveRegisterPipelineCommand(context.roster, opts, context.execDefaults)
    : undefined;
  // agent（result frontmatter へ記録する actor）は executor 側にする。Schedule の
  // agent_pipeline（scaffoldResult 呼び出し時に executor の actor を渡す）と揃える。
  const { command, actor, provider } = pipelineAgents
    ? {
        command: pipelineAgents.executor.command,
        actor: pipelineAgents.executor.actor,
        provider: pipelineAgents.executor.provider,
      }
    : {
        ...resolveRegisterCommand(item, context.roster, opts, context.execDefaults),
        provider: undefined as AgentProvider | undefined,
      };
  const resolvedProvider = provider ?? resolveAgentMember(context.roster, actor)?.provider;
  const stem = preparation?.state.run_id ?? buildInPlaceStem(pjrId.toUpperCase());
  const worktreeTaskId = qualifyTaskId(projectId, item.id);
  const pipelineRunId = pipelineAgents ? stem : undefined;
  // PJR-98G4: repos を宣言した project では、プロダクトの worktree も同じタスクの下に作る。
  // PJR-XRAB: --integration-branch は設定の integration_branch より優先する。
  const products = resolveProductBranches(
    configuredProductRepos(schedulePath, opts.integrationBranch),
    {
      projectId,
      taskId: worktreeTaskId,
      item,
      ticketPath,
      projectConfig: loadConfig().config?.projects[projectId],
      overrides: opts.branch,
      resume: !!preparation,
    },
  );
  const integrationBranchOverrides = integrationBranchOverrideRecord(opts.integrationBranch);
  let preparationState: PipelineState | undefined;

  // Phase 1: plan/result 生成 → register start → checkpoint → worktree 作成（root で直列化）。
  const setup = async (): Promise<
    | {
        worktree: ExecWorktree;
        planPath: string;
        resultPath: string;
        resultScaffold: Record<string, unknown>;
        prompt: string;
        bookkeepingPaths: string[];
      }
    | RegisterItemSummary
  > => {
    // PJR-1JF6・PJR-VKY2: sync（register_sync）の project では、develop の作業の前に専用の
    // ブランチ（register → exec-events の順）を一方向に取り込む。未設定なら何もしない。
    // 取り込めないときは worktree を作らずに止める。
    try {
      const intake = mergeRegisterBranch(projectId);
      for (const entry of intake.status === "checked" ? intake.branches : []) {
        if (entry.status === "merged") {
          process.stdout.write(
            `  [run] merged sync branch ${entry.source}: ${entry.commit.slice(0, 12)}\n`,
          );
        }
      }
    } catch (error) {
      const message = `register branch merge failed: ${error instanceof Error ? error.message : String(error)}`;
      process.stderr.write(`${message}\n`);
      return {
        id: item.id,
        title: item.title,
        outcome: "failure",
        transition: "none",
        commit: "off",
        reason: sanitizeRegisterConclusion(message),
      };
    }
    // Recheck after acquiring the lifecycle lock: dependencies may change while waiting.
    const current = resolveRegisterRunTarget(projectId, pjrId);
    const reason = registerDependencyBlockReason(current.registerPaths, current.item);
    if (reason)
      return {
        id: item.id,
        title: item.title,
        outcome: "skipped",
        transition: "none",
        commit: "skipped",
        reason,
      };
    // 前の run の統合の後の撤去がロックの外で進んでいる間は、同じ worktree を破棄しない。
    if (isWorktreeCleanupInProgress(executionPath, worktreeTaskId)) {
      const busy = worktreeCleanupInProgressReason(worktreeTaskId);
      process.stderr.write(`${busy}\n`);
      return {
        id: item.id,
        title: item.title,
        outcome: "failure",
        transition: "none",
        commit: "off",
        reason: sanitizeRegisterConclusion(busy),
      };
    }
    // executor が成功した run の worktree を、全体再実行が破棄しないよう保護する。
    // discardStaleExecWorktree は worktree と exec ブランチを強制削除するため、未コミットの
    // executor 成果が失われる。この場合は何も壊さずに中断し、再開か明示的な破棄を促す。
    const protection = preparation
      ? null
      : protectResumableRegisterWorktree(context, opts, item.id, worktreeTaskId);
    if (protection) {
      process.stderr.write(`${protection}\n`);
      return {
        id: item.id,
        title: item.title,
        outcome: "failure",
        transition: "none",
        commit: "off",
        reason: sanitizeRegisterConclusion(protection),
      };
    }

    if (!preparation && opts.forceRestart) {
      await prepareRegisterForceRestart({
        repoRoot,
        executionPath,
        taskId: item.id,
        worktreePath: findExecWorktree(repoRoot, worktreeTaskId)?.path,
      });
    }
    const discarded = preparation
      ? null
      : discardStaleExecWorktree({ context: wtContext, worktreeTaskId, products });
    if (discarded) process.stdout.write(`  [run] discarded stale worktree/branch: ${discarded}\n`);

    reserveProductBranches(products, worktreeTaskId);

    const { planPath } = preparation
      ? { planPath: resolve(repoRoot, preparation.artifacts.planRef) }
      : await generateRegisterPlan({
          executionPath,
          projectId,
          ...(context.catalogPath ? { catalogPath: context.catalogPath } : {}),
          ...(context.rolesPath ? { rolesPath: context.rolesPath } : {}),
          ...(context.viewpointsPath ? { viewpointsPath: context.viewpointsPath } : {}),
          ...(context.projectContext ? { projectContext: context.projectContext } : {}),
          registerPaths,
          item,
          stem,
        });
    if (!preparation) appendScopeWaitNotes(planPath, opts.changeScopeWaits);
    const resumeNoteEntry =
      preparation && opts.resumeNote?.length
        ? { at: new Date().toISOString(), notes: opts.resumeNote }
        : undefined;
    if (resumeNoteEntry) appendResumeNotesToPlan(planPath, resumeNoteEntry);
    const prompt = expandPromptRefs(readPlanFile(planPath));
    const { resultPath, supersededPaths } = preparation
      ? {
          resultPath: resolve(repoRoot, preparation.artifacts.resultRef),
          supersededPaths: [],
        }
      : await scaffoldResult({
          executionPath,
          taskId: item.id,
          mode: "edit",
          projectId,
          origin: "register",
          planRef: recordRef(executionPath, planPath),
          agent: actor,
          startedAt: new Date().toISOString(),
          stem,
          ...(item.approach ? { approach: item.approach } : {}),
          ...(item.targets && item.targets.length > 0
            ? {
                targets: isAuthoringApproach(item.approach)
                  ? item.targets.slice(0, 1)
                  : item.targets,
              }
            : {}),
        });
    const resultScaffold = readResultFrontmatterSnapshot(resultPath);

    process.stdout.write(
      `Register item: ${item.id} — ${unescapeMarkdownCell(item.title)}  [${item.type}]\n`,
    );
    process.stdout.write(`  Agent: ${actor}\n`);
    if (!spawnRegisterTransition(projectId, ["start", "--id", item.id, "--by", actor])) {
      throw new Error(`register start failed: ${item.id}`);
    }

    const checkpointRel = registerRunnerManagedPaths(
      repoRoot,
      registerPaths,
      planPath,
      resultPath,
      worktreeStatusPaths(repoRoot),
      ticketPath,
      supersededPaths,
    );
    const checkpointPaths = [
      ...checkpointRel.map((rel) => resolve(repoRoot, rel)),
      ...gradeCheckpointPaths(
        { repoRoot, executionPath },
        registerGradeResultPaths({
          repoRoot,
          projectId,
          catalogPath: context.catalogPath,
          item,
        }),
      ),
    ];
    const preparationLocation = pipelineRunId
      ? pipelineStateLocation({
          repoRoot,
          worktreePath: repoRoot,
          executionPath,
          taskId: item.id,
          runId: pipelineRunId,
        })
      : undefined;
    if (preparationLocation) {
      const startedAt = new Date().toISOString();
      preparationState = updatePipelineStage(
        preparation?.state ??
          createPipelineState({
            taskId: item.id,
            runId: pipelineRunId!,
            updatedAt: startedAt,
            executorActor: actor,
            reporterActor: pipelineAgents?.reporterCandidates[0]?.actor,
            artifacts: {
              plan_ref: repoRelativePath(repoRoot, planPath),
              result_ref: repoRelativePath(repoRoot, resultPath),
            },
            ...(integrationBranchOverrides
              ? { integrationBranches: integrationBranchOverrides }
              : {}),
          }),
        "prepare",
        {
          status: "running",
          actor,
          started_at: startedAt,
          completed_at: null,
          attempts: (preparation?.state.stages.prepare?.attempts ?? 0) + 1,
        },
        startedAt,
      );
      if (resumeNoteEntry)
        preparationState.resume_notes = nextResumeNotes(
          preparationState.resume_notes,
          resumeNoteEntry,
        );
      writePipelineState(preparationLocation.path, preparationState);
      checkpointPaths.push(preparationLocation.path);
    }
    const checkpointFailureLogPath = pipelineRunId
      ? integrateLogPath(
          pipelineStateLocation({
            repoRoot,
            worktreePath: repoRoot,
            executionPath,
            taskId: item.id,
            runId: pipelineRunId,
          }).path,
        )
      : undefined;
    try {
      const worktree = await checkpointAndEnsureWorktree({
        context: wtContext,
        worktreeTaskId,
        base: worktreeBase,
        checkpointPaths,
        commitMessage: `exec(register ${item.id}): start`,
        products,
        failureLogPath: checkpointFailureLogPath,
        resumeCheckpoint: !!preparation,
      });
      if (preparationState && preparationLocation) {
        const completedAt = new Date().toISOString();
        preparationState = updatePipelineStage(
          preparationState,
          "prepare",
          { status: "succeeded", completed_at: completedAt },
          completedAt,
        );
        writePipelineState(resolve(worktree.path, preparationLocation.ref), preparationState);
      }
      const setupAction = worktree.created ? "setup" : "reuse";
      process.stdout.write(
        `  [run] ${setupAction}: worktree ${worktree.path} (${worktree.branch})\n`,
      );
      reportProductWorktrees(worktree);
      return {
        worktree,
        planPath,
        resultPath,
        resultScaffold,
        prompt,
        bookkeepingPaths: checkpointPaths,
      };
    } catch (error) {
      if (preparationState && preparationLocation) {
        const failedAt = new Date().toISOString();
        preparationState = updatePipelineStage(
          preparationState,
          "prepare",
          { status: "failed", completed_at: failedAt },
          failedAt,
        );
        writePipelineState(preparationLocation.path, preparationState);
        const existing = findExecWorktree(repoRoot, worktreeTaskId);
        if (existing)
          writePipelineState(resolve(existing.path, preparationLocation.ref), preparationState);
      }
      // checkpoint 失敗時は exec branch に commit が無く、root の実行管理ファイルが正本のまま。
      // start を巻き戻して waiting にし、その状態を root の wait commit 1件にまとめる
      // （作りかけの worktree は次回実行の discardStaleExecWorktree が片付ける）。
      return registerWaitSummary({
        repoRoot,
        projectId,
        registerPaths,
        item,
        ticketPath,
        reason: `checkpoint failed: ${error instanceof Error ? error.message : String(error)}`,
        actor,
        bookkeepingPaths: [
          ...checkpointPaths,
          ...(checkpointFailureLogPath && existsSync(checkpointFailureLogPath)
            ? [checkpointFailureLogPath]
            : []),
        ],
      });
    }
  };

  const prepared = lifecycleLock ? await lifecycleLock.runExclusive(setup) : await setup();
  if ("outcome" in prepared) return prepared;
  opts.onScopePrepared?.();
  const { worktree, planPath, resultPath, resultScaffold, prompt, bookkeepingPaths } = prepared;

  // Phase 2: agent を worktree 内で実行（ロック外・並列可能な長時間部分）。
  const env = agentEnvironment(
    repoRoot,
    worktree.path,
    schedulePath,
    executionPath,
    worktree.repos,
  );
  let agentResult: RunResult;
  let stderr = "";
  // pipeline 実行のみ run state を持つ。統合段の記録先として Phase 3 へ渡す。
  let pipelineStatePath: string | undefined;
  let pipelineBlockReason: string | undefined;
  let transitionReason: string | undefined;
  let completionActor = actor;
  if (pipelineAgents) {
    process.stdout.write(
      `Running ${item.id} in worktree (executor/reporter pipeline)\n  CWD: ${worktree.path}\n`,
    );
    const worktreeResultPathForPipeline = pathInsideWorktree(repoRoot, worktree.path, resultPath);
    const pipelineOutcome = await runAgentPipeline({
      repoRoot,
      cwd: worktree.path,
      schedulePath,
      executionPath,
      taskId: item.id,
      executor: pipelineAgents.executor,
      reporterCandidates: pipelineAgents.reporterCandidates,
      planPath,
      planPrompt: prompt,
      resultPath: worktreeResultPathForPipeline,
      registerPaths: registerReporterManagedPaths(registerPaths),
      executorResumeHint: executorStageResumeHint({ kind: "register", itemId: item.id }),
      execDefaults: context.execDefaults,
      productTargetHints: registerProductTargetHints(item),
      providerConcurrencyGate: context.providerConcurrencyGate,
      productWorktrees: worktree.repos,
      productCommitBodies:
        (worktree.repos?.length ?? 0) > 0
          ? productCommitBodyRequests(
              worktree.repos,
              loadConfig(repoRoot).config?.projects[projectId]?.repos,
            )
          : undefined,
      ...(integrationBranchOverrides ? { integrationBranchOverrides } : {}),
      runId: pipelineRunId,
      preparationStage: preparationState?.stages.prepare,
      resumeNotes: preparationState?.resume_notes,
      executorRateLimitOptions: opts.executorBy
        ? resolvePinnedRateLimitRunOptions(
            opts,
            context.execDefaults,
            context.roster,
            "executor",
            pipelineAgents.executor,
          )
        : undefined,
      reporterRateLimitOptions: opts.reporterBy
        ? resolvePinnedRateLimitRunOptions(
            opts,
            context.execDefaults,
            context.roster,
            "reporter",
            pipelineAgents.reporterCandidates[0]!,
          )
        : undefined,
    });
    agentResult = pipelineOutcome.runResult;
    stderr = pipelineOutcome.blockReason ?? "";
    pipelineBlockReason = pipelineOutcome.blockReason;
    pipelineStatePath = resolve(worktree.path, pipelineOutcome.stateRef);
    transitionReason = rateLimitRecoveryReason(pipelineOutcome.rateLimitEvents) || undefined;
  } else {
    process.stdout.write(`Running ${item.id} in worktree: ${command}\n  CWD: ${worktree.path}\n`);
    const outcome = await runWithRetry(
      [{ command, actor, provider: resolvedProvider }],
      withProductRepoPrompt(prompt, worktree.repos),
      context.execDefaults,
      worktree.path,
      env,
      pathInsideWorktree(repoRoot, worktree.path, resultPath),
      resolvePinnedRateLimitRunOptions(opts, context.execDefaults, context.roster, "executor", {
        command,
        actor,
        provider: resolvedProvider,
      }),
    );
    agentResult = outcome.result;
    stderr = outcome.stderr;
    completionActor = outcome.actor ?? actor;
    transitionReason = rateLimitRecoveryReason(outcome.rateLimitEvents) || undefined;
  }

  // Phase 3: 成果物統合と状態遷移（root で直列化）。通常実行と再開経路で共通化する。
  // worktree の撤去は finalize がロックの外で行う。
  return finalizeRegisterWorktreeRun({
    context,
    opts,
    registerPaths,
    item,
    ticketPath,
    worktree,
    stem,
    worktreeResultPath: pathInsideWorktree(repoRoot, worktree.path, resultPath),
    resultScaffold,
    agentResult,
    stderr,
    actor: completionActor,
    bookkeepingPaths,
    pipelineStatePath,
    runnerBlockReason: pipelineBlockReason,
    transitionReason,
    lifecycleLock,
  });
}
