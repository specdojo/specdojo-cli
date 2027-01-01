import { mergeRegisterBranch } from "../../shared/register-merge.js";
import {
  clearStagedRegisterTicketResponse,
  restoreStagedRegisterTicketResponse,
  stageRegisterTicketResponse,
  TicketResponseConflictError,
} from "./register-sync.js";
import { registerEventMessage } from "../../register/commit-message.js";
import { resolveRegisterBranchTarget } from "../../shared/register-branch.js";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { type PjrItem, type RegisterPaths } from "../../register/register.js";
import { loadConfig } from "../../shared/specdojo-config.js";
import { assertTaskGitConfigUnchanged } from "../agent-git-state.js";
import { integrationCommitSkipHooks, productCommitHooks } from "../commit-hook-skips.js";
import {
  readPipelineState,
  recordedRunCommitBodies,
  recordedRunCommitSubjects,
  recordedRunFinalMessage,
} from "../pipeline-state.js";
import { integratedCommitRange, runPostIntegration } from "../post-integration.js";
import { recordGitConfigRecheckBlock } from "../protection-handoff.js";
import { appendGitFailureLog } from "../../shared/git.js";
import { namesStagedBackup } from "../merge-staged-changes.js";
import { assertNoPrivateRepoContent } from "../private-repo-gate.js";
import {
  registerProductCommitMessage,
  registerProductMessage,
} from "../register-product-message.js";
import { sanitizeRegisterConclusion, type RegisterItemSummary } from "../register.js";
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
import { updateResultStatus } from "../results.js";
import { recordPathForRead, runEvidencePath, runLogPath, taskRecordPaths } from "../run-records.js";
import { qualifyTaskId } from "../shared.js";
import {
  assertCommitScope,
  CommitTargetsMissingError,
  commitTargetPaths,
  commitWorktreeChangesAsync,
  isExecBranchMergedIntoCurrent,
  mergeWorktreeIntoCurrent,
  removeWorktree,
  taskTargetsAtHead,
  WorktreeRemovedBranchDeletionError,
  UncommittedChangesError,
} from "../worktree-ops.js";
import { gitOutput, type ExecWorktree, type ProductWorktree } from "../worktree.js";
import {
  isWorktreeCleanupInProgress,
  releaseWorktreeCleanupLock,
  tryAcquireWorktreeCleanupLock,
  worktreeCleanupInProgressReason,
} from "../worktree-cleanup-lock.js";
import { DeferredCleanup, runWithDeferredCleanup } from "./deferred-cleanup.js";
import { extractBlockReason, pathInsideWorktree } from "./agent.js";
import {
  commitSubject,
  integrateLogPath,
  recordIntegrateStage,
  recordRepoIntegration,
  repoRelativePath,
} from "./mode-shared.js";
import { spawnRegisterTransition, type RegisterRunContext } from "./register-core.js";
import { readOnlyReasonMaxLength, readOnlyWorktreeCheck } from "./read-only-item.js";
import { runRegisterPostReview } from "./register-post-review.js";
import {
  commitRegisterStateAsync,
  rebuildRootRegisterViews,
  registerPathsInsideWorktree,
  registerWaitSummary,
} from "./register-state.js";
import { downgradeUnfilledResult } from "./schedule-prepare.js";
import { withTranslationSourceNote } from "../translation-source-conflict.js";
import {
  parentRevalidation,
  pendingTranslationSources,
  recomputeTranslationSourcesBeforeIntegration,
} from "./integration-translation-sources.js";
import { type AsyncLock, type RunOpts, type RunResult } from "./shared.js";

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
    // PJR-KCDX: review への遷移は専用ブランチにある。統合先の個票を今読むのは post-review だけ
    // なので、それが無ければ取り込みを run の終わりの 1 回にまとめる。統合先の個票は変わらない
    // ため、派生ビューの作り直しもその取り込みの後に回す。
    const intakeDeferred = !context.postReview && context.deferredIntake?.applies === true;
    const rebuildViews = (): void => {
      if (!intakeDeferred) rebuildRootRegisterViews(projectId, item.id);
    };
    if (intakeDeferred) {
      context.deferredIntake?.postpone(item.id);
    } else {
      try {
        // Intake must succeed before removing the worktree needed for integration resume.
        mergeRegisterBranch(projectId);
      } catch (error) {
        return blockedInReview(error, "register intake failed");
      }
    }
    const worktreeTaskId = qualifyTaskId(projectId, item.id);
    const cleanupLock = tryAcquireWorktreeCleanupLock(executionPath, worktreeTaskId, actor);
    if (!cleanupLock) {
      rebuildViews();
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
            rebuildViews();
            return blockedInReview(outcome.error, "integrate cleanup failed");
          }
          process.stderr.write(`Warning: ${outcome.error.message}; run exec worktree prune.\n`);
        }
        rebuildViews();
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
  const { result: filledResult, unfilledBlock } = downgradeUnfilledResult(
    agentResult,
    worktreeResultPath,
    "edit",
    params.resultScaffold,
  );
  // PJR-65DF: 調べるだけの項目は、統合の直前にもう一度確かめる。reporter や単独の agent の変更、
  // 統合だけの再開で残っていた変更をここで止める。統合済みの撤去のやり直しは対象にしない。
  // 対応結果は、統合の再開では退避中のことがあるため、executor の段を持たない単独の agent だけ見る。
  const readOnlyCheck =
    item.readOnly &&
    filledResult === "success" &&
    !(params.resumedIntegration && isExecBranchMergedIntoCurrent({ context: wtContext, worktree }))
      ? readOnlyWorktreeCheck({
          repoRoot,
          executionPath,
          registerPaths,
          item,
          ticketPath,
          cwd: worktree.path,
          products: worktree.repos ?? [],
        })
      : undefined;
  const readOnlyFailure =
    readOnlyCheck?.changesFailure() ??
    (params.pipelineStatePath ? undefined : readOnlyCheck?.responseFailure());
  const effectiveResult: RunResult = readOnlyFailure ? "failure" : filledResult;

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
    // PJR-3KWM: executor の報告にある本文は、`repos[].commit_body` を false にしていない
    // リポジトリの commit に入る（PJR-7VTQ で既定が true）。
    const commitBodies =
      (worktree.repos?.length ?? 0) > 0
        ? recordedRunCommitBodies(worktree.path, params.pipelineStatePath)
        : new Map<string, string>();
    // PJR-5VSS: 題名の案も同じ報告から取る。
    const commitSubjects =
      (worktree.repos?.length ?? 0) > 0
        ? recordedRunCommitSubjects(worktree.path, params.pipelineStatePath)
        : new Map<string, string>();
    const productMessageBase = (product: ProductWorktree) => {
      const repoConfig = projectConfig?.repos?.find((repo) => repo.name === product.name);
      return { projectId, item, ticketPath, projectConfig, product, repoConfig };
    };
    // 題名の案を使わない文。commit-msg hook が案を拒んだときに使う（PJR-SQKP）。
    const productFallbackMessage = (product: ProductWorktree): string =>
      registerProductCommitMessage({
        ...productMessageBase(product),
        projectRoot: repoRoot,
        body: commitBodies.get(product.name),
      }).message;
    const productMessage = (product: ProductWorktree, kind: "commit" | "merge"): string => {
      const base = productMessageBase(product);
      if (kind === "merge") return registerProductMessage({ ...base, kind });
      // PJR-AHZK・PJR-5VSS: 流し直しの形と題名の案の使い方は、作業ブランチの履歴を見て決める。
      const { message, notes } = registerProductCommitMessage({
        ...base,
        projectRoot: repoRoot,
        body: commitBodies.get(product.name),
        reportedSubject: commitSubjects.get(product.name),
      });
      for (const text of notes) {
        const note = `${product.name}: ${text}`;
        process.stdout.write(`  [integrate] ${note}\n`);
        appendGitFailureLog(scopeLogPath, [
          `=== ${new Date().toISOString()} product commit message ===`,
          note,
          "",
        ]);
      }
      return message;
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
    let pendingResponse: string | undefined;
    // 記帳の commit の本文に入れる、executor の報告の要約。
    const runSummary = recordedRunFinalMessage(worktree.path, params.pipelineStatePath);
    const commitProjectWorktree = (productRootNewFiles: string[] = []) =>
      commitWorktreeChangesAsync({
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
    try {
      const productNames = (worktree.repos ?? []).map((product) => product.name);
      try {
        // PJR-WNF1: commit の段の最初の Git より前に、全リポジトリの設定を比べ直す。
        assertTaskGitConfigUnchanged(worktree, "commit");
        assertCommitScope(wtContext, worktree, stem, {
          scopeLogPath,
          allowEditedPlan: params.resumedExecutor === true,
        });
        // 個票の対応結果はこの後で退避するため、個票が残っているうちに確かめる。
        assertNoPrivateRepoContent({
          worktreePath: worktree.path,
          integrationRoot: repoRoot,
          executionRel: repoRelativePath(repoRoot, executionPath),
          logPath: scopeLogPath,
        });
        const productOutcomes = commitProductWorktrees({
          worktree,
          message: (product) => productMessage(product, "commit"),
          fallbackMessage: productFallbackMessage,
          targets: taskTargetsAtHead(wtContext, worktree, stem),
          scopeLogPath,
          failureLogPath: integrateLogPath(params.pipelineStatePath),
          resultPath: worktreeResultPath,
          resolveHooks: (product) =>
            productCommitHooks({
              pipeline: context.execDefaults.pipeline,
              worktreePath: worktree.path,
              pipelineStatePath: params.pipelineStatePath,
              product,
            }),
        });
        const productRootNewFiles = productOutcomes.flatMap((outcome) =>
          outcome.rootNewFiles.map((path) => `${outcome.repo}:${path}`),
        );
        // PJR-797D: 個票の対応結果は退避し、review への遷移と同じ commit で専用ブランチへ載せる。
        pendingResponse = stageRegisterTicketResponse(projectId, worktree.path, worktreeTicketPath);
        await commitProjectWorktree(productRootNewFiles);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const repo =
          productNames.find((name) => message.startsWith(`${name}:`)) ?? PROJECT_REPO_NAME;
        recordRepoIntegration(params.pipelineStatePath, repo, {
          status: "failed",
          error: message,
        });
        if (error instanceof UncommittedChangesError) throw error;
        // PJR-6HDC: 入らなかったファイルの一覧を block_reason に残すため、包まずに渡す。
        if (error instanceof CommitTargetsMissingError) throw error;
        throw new RepoIntegrationError({
          repo,
          cause: message,
          integrated: [],
          pending: [...productNames, PROJECT_REPO_NAME],
        });
      }

      // PJR-J834: 統合先との衝突が翻訳元の版（`source_hash`）の行だけなら、統合先を取り込んで
      // 合わさった原文から計算し直し、親の検証で確かめてから統合へ進む。
      await recomputeTranslationSourcesBeforeIntegration({
        context: wtContext,
        worktree,
        message: `exec(register ${item.id}): merge integration target before integration`,
        projectOwnedPaths: bookkeepingPaths,
        revalidate: parentRevalidation({
          execDefaults: context.execDefaults,
          worktree,
          pipelineStatePath: params.pipelineStatePath,
        }),
        commitProject: () => commitProjectWorktree(),
        record: (repo, patch) => recordRepoIntegration(params.pipelineStatePath, repo, patch),
        logPath: integrateLogPath(params.pipelineStatePath),
      });
      // 再開の前の取り込みで計算し直したものも含めて、統合の commit の本文に残す。
      const recomputedSources = pendingTranslationSources({ context: wtContext, worktree });

      let executor = actor;
      let reporter = "-";
      if (params.pipelineStatePath && existsSync(params.pipelineStatePath)) {
        const state = readPipelineState(params.pipelineStatePath);
        executor = state.stages.executor.actor ?? executor;
        reporter = state.stages.reporter.actor ?? reporter;
      }
      const mergeMessage = withTranslationSourceNote(
        registerProjectMergeMessage({
          subject,
          executor,
          reporter,
          projectId,
          itemId: item.id,
          summary: runSummary,
        }),
        recomputedSources.all,
      );
      // 専用ブランチでは、対応結果の転記と review への遷移を 1 件の commit にする（PJR-797D）。
      // 遷移の後で止まった run の再開では、同じ遷移を二重に記録しない。
      const syncReviewArgs = resolveRegisterBranchTarget(projectId)
        ? [
            "--skip-if-review",
            ...(pendingResponse ? ["--response-file", pendingResponse] : []),
            ...registerEventMessage({
              projectId,
              id: item.id,
              title: item.title,
              event: "run-review",
              locale: registerPaths.locale,
              from: "in-progress",
              to: "review",
              reason: params.transitionReason,
              summary: runSummary,
            })
              .split("\n\n")
              .flatMap((paragraph) => ["-m", paragraph]),
          ]
        : [];
      // PJR-P8SX: 統合の commit を非同期にしたため、統合と直後の HEAD の取得を、同じ process の
      // 他のタスクの統合と排他にする。
      outputCommit = await withTaskIntegrationLock(async () => {
        await integrateTaskRepositories({
          worktree,
          mergeMessage,
          productMergeMessage: (product) =>
            withTranslationSourceNote(
              productMessage(product, "merge"),
              recomputedSources.products.get(product.name) ?? [],
            ),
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
                  ...syncReviewArgs,
                ],
                worktree.path,
              )
            ) {
              throw new Error(`register review transition failed: ${item.id}`);
            }
            // 専用ブランチが対応結果を受け取ったので、退避を消す。
            clearStagedRegisterTicketResponse(worktree.path);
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
              // start の checkpoint・成果物・review の commit を、統合先の先端に載せた 1 件の commit に
              // して fast-forward で入れる（PJR-797D）。1 件にできないとき（記帳ファイルの衝突など）は、
              // 畳んだ 1 件と merge commit の 2 件で統合する（PJR-SX7G）。
              linear: true,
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
      // 遷移の前に止まった場合は、退避した対応結果を worktree の個票へ戻す。waiting の間は未 commit の
      // 個票の編集として残り、再開で改めて転記される。
      try {
        restoreStagedRegisterTicketResponse(worktree.path);
      } catch (restoreError) {
        process.stderr.write(
          `warning: could not put the pending ticket response of ${item.id} back into the worktree: ` +
            `${restoreError instanceof Error ? restoreError.message : String(restoreError)}\n`,
        );
      }
      const message = error instanceof Error ? error.message : String(error);
      const stagedBackup = namesStagedBackup(message);
      // Show it before the wait commit, which fails while the crashed merge is still unfinished.
      if (stagedBackup) process.stderr.write(`${message}\n`);
      const keepsWhole =
        stagedBackup ||
        error instanceof TicketResponseConflictError ||
        error instanceof UncommittedChangesError ||
        error instanceof CommitTargetsMissingError;
      const reason = sanitizeRegisterConclusion(
        `integrate failed: ${message}`,
        keepsWhole ? 4000 : undefined,
      );
      const integrateFailedAt = new Date().toISOString();
      recordIntegrateStage(params.pipelineStatePath, integrateFailedAt, () => ({
        status: "failed",
        completed_at: integrateFailedAt,
      }));
      // PJR-WNF1: commit・統合の直前の比べ直しが止めたときは、見つけた欄を申し送りへ残す。
      recordGitConfigRecheckBlock({ resultPath: worktreeResultPath, worktree, reason });
      await updateResultStatus(worktreeResultPath, "blocked", completedAt, reason);
      process.stdout.write(`  Blocked: ${item.id} (worktree kept: ${worktree.path})\n`);
      const scopeError = error instanceof UncommittedChangesError;
      const summary = waitSummary(reason, keepsWhole ? 4000 : undefined);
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
  const runnerBlockReason = readOnlyFailure ?? params.runnerBlockReason;
  const baseReason = runnerBlockReason
    ? runnerBlockReason
    : unfilledBlock
      ? "agent exited 0 but result is incomplete or its frontmatter differs from the scaffold (treated as blocked)"
      : agentResult === "rate_limit"
        ? "rate limit reached"
        : extractBlockReason(params.stderr);
  const reason = [baseReason, params.transitionReason].filter(Boolean).join("; ");
  const reasonMaxLength = readOnlyReasonMaxLength(reason);
  await updateResultStatus(
    worktreeResultPath,
    "blocked",
    completedAt,
    sanitizeRegisterConclusion(reason, reasonMaxLength),
  );
  process.stdout.write(
    `run failed: ${item.id} (status: waiting; worktree kept: ${worktree.path})\n`,
  );
  return waitSummary(reason, reasonMaxLength);
}
