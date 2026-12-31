import { registerGradeResultPaths } from "./register-grade-scope.js";
import { unescapeMarkdownCell } from "../../shared/text.js";
import { readPlanFile } from "../../shared/plan-conventions.js";
import { mergeSyncBranchesWithReport, registerItemIntakeNeeds } from "./sync-intake.js";
import { executorStageResumeHint } from "../evidence.js";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { isAuthoringApproach } from "../../kata/authoring.js";
import { registerExecutionBlockReason } from "../../register/execution.js";
import {
  loadConfig,
  resolveAgentMember,
  type AgentProvider,
} from "../../shared/specdojo-config.js";
import { gradeCheckpointPaths } from "../grade-checkpoint.js";
import {
  createPipelineState,
  pipelineStateLocation,
  updatePipelineStage,
  writePipelineState,
  type PipelineState,
} from "../pipeline-state.js";
import { buildInPlaceStem } from "../plans.js";
import { resolveProductBranches } from "../product-branches.js";
import { execOutputLocale } from "../messages/index.js";
import { productCommitRequests } from "../product-commit-language.js";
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
import { readResultFrontmatterSnapshot, scaffoldResult } from "../results.js";
import { recordRef } from "../run-records.js";
import { qualifyTaskId } from "../shared.js";
import {
  configuredProductRepos,
  integrationBranchOverrideRecord,
  reserveProductBranches,
  withProductRepoPrompt,
} from "../task-repos.js";
import {
  checkpointAndEnsureWorktree,
  discardStaleExecWorktree,
  worktreeStatusPaths,
} from "../worktree-ops.js";
import { findExecWorktree, type ExecWorktree } from "../worktree.js";
import {
  isWorktreeCleanupInProgress,
  worktreeCleanupInProgressReason,
} from "../worktree-cleanup-lock.js";
import { runAgentPipeline } from "./agent-pipeline.js";
import {
  agentEnvironment,
  expandPromptRefs,
  pathInsideWorktree,
  reportProductWorktrees,
  runWithRetry,
} from "./agent.js";
import { integrateLogPath, repoRelativePath } from "./mode-shared.js";
import {
  isRegisterPipelineRequested,
  registerReporterManagedPaths,
  registerRunnerManagedPaths,
  resolveRegisterCommand,
  resolveRegisterPipelineCommand,
  spawnRegisterTransition,
  type RegisterRunContext,
} from "./register-core.js";
import { prepareRegisterForceRestart } from "./register-restart.js";
import { keepInterruptedRunRecords, supersededRunRecordPaths } from "./superseded-records.js";
import { registerWaitSummary } from "./register-state.js";
import { appendScopeWaitNotes } from "./change-scope.js";
import { readOnlyWorktreeCheck, withReadOnlyItemPrompt } from "./read-only-item.js";
import { appendResumeNotesToPlan, nextResumeNotes } from "./resume-notes.js";
import {
  rateLimitRecoveryReason,
  resolvePinnedRateLimitRunOptions,
  type AsyncLock,
  type RunOpts,
  type RunResult,
} from "./shared.js";
import { finalizeRegisterWorktreeRun } from "./register-finalize.js";

export { finalizeRegisterWorktreeRun };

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
  const executionReason = registerExecutionBlockReason(registerPaths, item);
  if (executionReason)
    return {
      id: item.id,
      title: item.title,
      outcome: "skipped",
      transition: "none",
      commit: "skipped",
      reason: executionReason,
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
    // PJR-1JF6・PJR-VKY2: sync の project では、develop の作業の前に専用の
    // ブランチ（register → exec-events の順）を一方向に取り込む。未設定なら何もしない。
    // 取り込めないときは worktree を作らずに止める。
    // PJR-CRMQ: run の開始時に全体を取り込み済みなので、ここで取り込むのは、この項目か依存先の
    // 記帳が増えたときだけにする。並行する他の項目の着手などは、統合の後の取り込みでまとめて入る。
    try {
      mergeSyncBranchesWithReport(projectId, "run", { needs: registerItemIntakeNeeds(item) });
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
    const reason = registerExecutionBlockReason(current.registerPaths, current.item);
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

    if (!preparation) {
      const staleWorktreePath = findExecWorktree(repoRoot, worktreeTaskId)?.path;
      if (staleWorktreePath) {
        keepInterruptedRunRecords({
          repoRoot,
          executionPath,
          taskId: item.id,
          worktreePath: staleWorktreePath,
        });
      }
      if (opts.forceRestart) {
        await prepareRegisterForceRestart({
          repoRoot,
          executionPath,
          taskId: item.id,
          worktreePath: staleWorktreePath,
        });
      }
    }
    const discarded = preparation
      ? null
      : discardStaleExecWorktree({
          context: wtContext,
          worktreeTaskId,
          products,
          keepBackup: !opts.forceRestart,
        });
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
    // 置き換えた run は result だけでなく plan・状態の記録もそろえて commit する（PJR-1V39）。
    const supersededRecords = supersededRunRecordPaths(repoRoot, supersededPaths);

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
      supersededRecords,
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
    undefined,
    item.readOnly === true,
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
      ...(item.readOnly
        ? {
            readOnlyItem: readOnlyWorktreeCheck({
              repoRoot,
              executionPath,
              registerPaths,
              item,
              ticketPath,
              cwd: worktree.path,
              products: worktree.repos ?? [],
            }),
          }
        : {}),
      providerConcurrencyGate: context.providerConcurrencyGate,
      productWorktrees: worktree.repos,
      ...((worktree.repos?.length ?? 0) > 0
        ? productCommitRequests({
            products: worktree.repos,
            repos: loadConfig(repoRoot).config?.projects[projectId]?.repos,
            projectId,
            itemId: item.id,
            outputLocale: execOutputLocale(repoRoot),
            projectRoot: repoRoot,
          })
        : {}),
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
      withReadOnlyItemPrompt(withProductRepoPrompt(prompt, worktree.repos), item.readOnly === true),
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
