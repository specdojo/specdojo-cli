import { registerGradeResultPaths } from "./register-grade-scope.js";
import { unescapeMarkdownCell } from "../../shared/text.js";
import { readPlanFile } from "../../shared/plan-conventions.js";
import { executorStageResumeHint } from "../evidence.js";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { registerExecutionBlockReason } from "../../register/execution.js";
import { type PjrItem, type RegisterPaths } from "../../register/register.js";
import { loadConfig, type MemberRoster } from "../../shared/specdojo-config.js";
import { type ExecDefaultsConfig } from "../agent-config.js";
import { failedParentValidationReason } from "../parent-validation.js";
import { integratedRepoNames, mergedRepoNames } from "../pipeline-state.js";
import { resolveProductBranches } from "../product-branches.js";
import {
  adoptForeignWaitRecords,
  countForeignCommits,
  findForeignWaitRecords,
} from "../register-foreign-wait.js";
import {
  findResumableRegisterRun,
  registerResumeCommand,
  resolveRegisterResumeArtifacts,
  type RegisterResumeTarget,
} from "../register-resume.js";
import { execOutputLocale } from "../messages/index.js";
import { productCommitRequests } from "../product-commit-language.js";
import {
  requireRunnableRegisterItem,
  resolveRegisterRunTarget,
  registerProductTargetHints,
  sanitizeRegisterConclusion,
  ticketPathFromItem,
  type RegisterItemSummary,
} from "../register.js";
import {
  syncTaskWorktreesWithIntegrationTargets,
  type IntegrationConflictResolver,
  type IntegrationTargetSync,
  type UncommittedChangeResolver,
} from "../repo-integration.js";
import { readResultFrontmatterSnapshot } from "../results.js";
import { qualifyTaskId } from "../shared.js";
import {
  configuredProductRepos,
  missingProductWorktrees,
  resumeIntegrationBranches,
  withProductWorktrees,
  type ProductRepo,
} from "../task-repos.js";
import { mergeSyncBranchesWithReport, registerItemIntakeNeeds } from "./sync-intake.js";
import { currentBranch, isExecBranchMergedIntoCurrent } from "../worktree-ops.js";
import { findExecWorktree, type ExecWorktree } from "../worktree.js";
import {
  refreshParentValidationsForReporterResume,
  runAgentPipeline,
  runReporterStage,
} from "./agent-pipeline.js";
import { expandPromptRefs } from "./agent.js";
import { executorResumeWorktreeBlocker, stoppedInIntegration } from "./integration-resume.js";
import { integrateLogPath, repoRelativePath } from "./mode-shared.js";
import { appendGitFailureLog } from "../../shared/git.js";
import { readOnlyWorktreeCheck, withReadOnlyRemovedPrompt } from "./read-only-item.js";
import {
  registerReporterManagedPaths,
  spawnRegisterTransition,
  type RegisterRunContext,
} from "./register-core.js";
import {
  copyRepoPaths,
  mergeRegisterTicketEdits,
  overlayRegisterTicketLifecycle,
  rebuildRootRegisterViews,
  registerBookkeepingPaths,
  registerTransitionPaths,
} from "./register-state.js";
import { restoreStagedRegisterTicketResponse } from "./register-sync.js";
import { finalizeRegisterWorktreeRun, runSingleRegisterItemWorktree } from "./register-worktree.js";
import { appendResumeNotesToPlan, nextResumeNotes } from "./resume-notes.js";
import {
  isWorktreeCleanupInProgress,
  worktreeCleanupInProgressReason,
} from "../worktree-cleanup-lock.js";
import {
  rateLimitRecoveryReason,
  resolveAgentOverride,
  resolvePinnedRateLimitRunOptions,
  type AgentRunCandidate,
  type AsyncLock,
  type RunOpts,
} from "./shared.js";

// reporter 再開に使う agent を解決する。--reporter-by を優先し、省略時は再開対象 run の
// pipeline-state に記録された reporter actor（通常は前回と同じ agent）へフォールバックする。
export function resolveRegisterResumeReporter(
  roster: MemberRoster | null,
  opts: Pick<RunOpts, "reporterBy">,
  execDefaults: ExecDefaultsConfig,
  recordedActor: string | null,
):
  | { kind: "command"; candidate: AgentRunCandidate & { actor: string } }
  | { kind: "error"; message: string } {
  const nickname = (opts.reporterBy ?? recordedActor ?? "").trim();
  if (!nickname) {
    return {
      kind: "error",
      message: "reporter agent is unknown for this run; specify --reporter-by <nickname>",
    };
  }
  const resolution = resolveAgentOverride("edit", nickname, {}, roster, execDefaults, "reporter");
  if (resolution.kind === "error") {
    return { kind: "error", message: resolution.message.replace(/^--by/, "--reporter-by") };
  }
  if (resolution.kind !== "command") {
    return {
      kind: "error",
      message: `reporter agent not found in agent-members.yaml: ${nickname}`,
    };
  }
  return {
    kind: "command",
    candidate: {
      command: resolution.command,
      actor: resolution.actor ?? nickname,
      provider: resolution.provider,
    },
  };
}

// stale な running executor を既存 worktree 上で再実行するときの agent を解決する。
// --executor-by を優先し、省略時は pipeline-state に記録された actor を引き継ぐ。
export function resolveRegisterResumeExecutor(
  roster: MemberRoster | null,
  opts: Pick<RunOpts, "executorBy">,
  execDefaults: ExecDefaultsConfig,
  recordedActor: string | null,
):
  | { kind: "command"; candidate: AgentRunCandidate & { actor: string } }
  | { kind: "error"; message: string } {
  const nickname = (opts.executorBy ?? recordedActor ?? "").trim();
  if (!nickname) {
    return {
      kind: "error",
      message: "executor agent is unknown for this run; specify --executor-by <nickname>",
    };
  }
  const resolution = resolveAgentOverride("edit", nickname, {}, roster, execDefaults, "executor");
  if (resolution.kind === "error") {
    return { kind: "error", message: resolution.message.replace(/^--by/, "--executor-by") };
  }
  if (resolution.kind !== "command") {
    return {
      kind: "error",
      message: `executor agent not found in agent-members.yaml: ${nickname}`,
    };
  }
  return {
    kind: "command",
    candidate: {
      command: resolution.command,
      actor: resolution.actor ?? nickname,
      provider: resolution.provider,
    },
  };
}

// PJR-EWZG: 再開の前の同期で、項目自身の記帳ファイルの競合は統合先（waiting の記録）を採る。
// ただし個票は、wait の commit が結果なしでやり直されたり失敗したりして統合先に executor の
// 本文が無い場合も、exec branch の本文（executor が書いた対応結果など）を保ち、frontmatter の
// 状態の欄だけを統合先に揃える。
// PJR-XQHG: wait の後の同期が止まると、worktree には wait の commit と同じ中身の実行の記録と、
// runner が状態の欄を書いた個票が未 commit で残る。runRecordRelPaths（run のディレクトリと plan /
// result）の未 commit の内容は取り込みの外へ避けて戻し、個票の未 commit の内容は取り込み後の個票と
// 3 方向で合わせる。executor の成果物は従来どおり stash で守り、衝突すれば理由を示して止まる。
export function registerResumeConflictPaths(
  repoRoot: string,
  bookkeepingPaths: readonly string[],
  ticketRelPath: string | null,
  runRecordRelPaths: readonly string[] = [],
): {
  projectTheirsPaths: string[];
  projectResolvedPaths: Map<string, IntegrationConflictResolver>;
  projectRunnerOwnedPaths: string[];
  projectUncommittedResolvers: Map<string, UncommittedChangeResolver>;
} {
  const relPaths = bookkeepingPaths.map((path) => repoRelativePath(repoRoot, path));
  const projectResolvedPaths = new Map<string, IntegrationConflictResolver>();
  const projectUncommittedResolvers = new Map<string, UncommittedChangeResolver>();
  if (ticketRelPath) {
    projectResolvedPaths.set(ticketRelPath, (execContent, targetContent) =>
      overlayRegisterTicketLifecycle(execContent, targetContent, ticketRelPath),
    );
    projectUncommittedResolvers.set(ticketRelPath, (contents) =>
      mergeRegisterTicketEdits({ cwd: repoRoot, ticketRelPath, ...contents }),
    );
  }
  return {
    projectTheirsPaths: relPaths.filter((path) => path !== ticketRelPath),
    projectResolvedPaths,
    projectRunnerOwnedPaths: [...runRecordRelPaths],
    projectUncommittedResolvers,
  };
}

// PJR-TJ56: 統合の段で止まった register の run を executor へ戻せない worktree の状態を調べる。
// 決まりは schedule（PJR-ED0K）と共通で、統合先の取り込みと register の遷移より前に確かめる。
export function registerExecutorResumeBlocker(params: {
  projectId: string;
  itemId: string;
  worktree: ExecWorktree;
  target: RegisterResumeTarget;
  context: { repoRoot: string; schedulePath: string; executionPath: string };
}): string | undefined {
  const { projectId, itemId, target, context } = params;
  if (target.stage !== "executor" || !stoppedInIntegration(target.state)) return undefined;
  return executorResumeWorktreeBlocker({
    taskId: itemId,
    worktree: withProductWorktrees(
      params.worktree,
      configuredProductRepos(context.schedulePath),
      qualifyTaskId(projectId, itemId),
    ),
    context,
    integrationCommand: registerResumeCommand(itemId),
    executorCommand: registerResumeCommand(itemId, "executor"),
  });
}

// 再開する run の統合先を確かめる。記録と違う指定は、そのブランチが存在するかより先に、両方の名前を
// 示して断る。続けて、宣言済みのリポジトリとローカルブランチの存在を確かめる。
export function resumeRunIntegrationBranches(
  schedulePath: string,
  target: RegisterResumeTarget,
  requested: RunOpts["integrationBranch"],
): void {
  configuredProductRepos(
    schedulePath,
    resumeIntegrationBranches(target.state.integration_branches, requested),
  );
}

// 登録簿の専用ブランチを統合先へ取り込む。取り込むのは、再開する項目か依存先の記帳が増えている
// ときだけで、ほかの項目の記帳と exec のイベント・routine の報告は、次に要る取り込みに回す。sync を
// 使わない project では何もしない。取り込めない場合は理由を返し、呼び出し側は状態を変えずに再開を
// 拒否する。
async function intakeRegisterBranchBeforeResume(
  projectId: string,
  item: { id: string; dependsOn?: readonly string[] },
  lifecycleLock?: AsyncLock,
): Promise<string | null> {
  const intake = (): string | null => {
    try {
      mergeSyncBranchesWithReport(projectId, "resume", { needs: registerItemIntakeNeeds(item) });
      return null;
    } catch (error) {
      return `register branch merge failed before resume: ${error instanceof Error ? error.message : String(error)}`;
    }
  };
  return lifecycleLock ? lifecycleLock.runExclusive(intake) : intake();
}

// 再開する run の実行の記録（run のディレクトリ、plan、result）の repo 相対パス。
function runRecordRelPaths(stateRef: string, planRef: string, resultRef: string): string[] {
  return [...new Set([dirname(stateRef), planRef, resultRef])];
}

// 統合段だけの再開。executor と reporter が成功済みで、commit → merge → worktree 撤去のいずれかが
// 失敗した run を、agent を1つも起動せずに統合からやり直す。worktree の成果物と evidence をそのまま
// 使い、成功なら通常実行と同じ review 遷移、merge 前の失敗なら waiting へ戻す。すでに merge
// 済みなら review を維持して cleanup だけを再試行する（失敗時も worktree は保持する）。
export async function resumeRegisterIntegration(params: {
  context: RegisterRunContext;
  opts: RunOpts;
  registerPaths: RegisterPaths;
  item: PjrItem;
  ticketPath: string | null;
  worktree: ExecWorktree;
  target: RegisterResumeTarget;
  stem: string;
  worktreeResultPath: string;
  actor: string;
  bookkeepingPaths: () => readonly string[];
  begin: (actor: string, transitionReason: string) => Promise<RegisterItemSummary | null>;
  lifecycleLock?: AsyncLock;
  // 再開前に統合先の最新を worktree へ取り込んだか（PJR-GENJ）。取り込んだ場合は親検証をやり直す。
  syncedIntegrationTargets?: boolean;
}): Promise<RegisterItemSummary> {
  const { item, worktree, target, worktreeResultPath, actor } = params;

  // This entry point must also reject inconsistent persisted state before any lifecycle or Git
  // mutation, including the cleanup path for a branch that was already merged.
  if (
    target.stage !== "integrate" ||
    target.state.stages.executor.status !== "succeeded" ||
    target.state.stages.reporter.status !== "succeeded" ||
    target.state.run_id !== target.runId ||
    target.state.task_id !== item.id ||
    target.evidence.stage.status !== "succeeded" ||
    target.evidence.completion_status === "incomplete" ||
    target.evidence.run_id !== target.runId ||
    target.evidence.task_id !== item.id
  ) {
    const reason = `integration requires succeeded executor/reporter stages and matching executor evidence for run ${target.runId}`;
    process.stderr.write(`resume refused: ${item.id}: ${reason}\n`);
    return {
      id: item.id,
      title: item.title,
      outcome: "failure",
      transition: "none",
      commit: "off",
      reason,
    };
  }

  process.stdout.write(
    `Register item: ${item.id} — ${unescapeMarkdownCell(item.title)}  [${item.type}]\n`,
  );
  process.stdout.write(
    `  Resuming integration from run ${target.runId} (reporter result: ${params.stem}-result.md)\n` +
      `  CWD: ${worktree.path}\n  Actor: ${actor} (runner-owned integration)\n`,
  );

  // waiting のまま統合しないよう、通常実行と同じく in-progress へ戻してから統合する。ただし
  // merge 済みで worktree 撤去だけを再試行する場合は、root はすでに review なので遷移を
  // 再記録しない（finalize は cleanup だけを行う）。
  let validationFailure: string | undefined;
  if (
    !isExecBranchMergedIntoCurrent({
      context: {
        repoRoot: params.context.repoRoot,
        schedulePath: params.context.schedulePath,
        executionPath: params.context.executionPath,
      },
      worktree,
    })
  ) {
    const beginFailure = await params.begin(actor, "integration resumed");
    if (beginFailure) return beginFailure;

    // PJR-GENJ: 統合先の最新を取り込んだ worktree で親検証をやり直し、失敗なら統合せず waiting へ
    // 戻す。前回の親検証が失敗・未記録の場合も同じく検証してから統合する。
    if (target.stage === "integrate") {
      const evidence = await refreshParentValidationsForReporterResume({
        execDefaults: params.context.execDefaults,
        cwd: worktree.path,
        productWorktrees: worktree.repos,
        evidence: target.evidence,
        evidencePath: resolve(worktree.path, target.evidenceRef),
        force: params.syncedIntegrationTargets,
        stageLabel: "integration",
      });
      validationFailure = failedParentValidationReason(evidence.validations);
    }
  }

  // reporter が記入済みの result をそのまま使う。agent は起動しないため、成果は success 扱いで
  // 統合だけを実行する（result が未記入なら finalize 側の downgrade が blocked に落とす）。
  const resultScaffold = readResultFrontmatterSnapshot(worktreeResultPath);
  return finalizeRegisterWorktreeRun({
    context: params.context,
    opts: params.opts,
    registerPaths: params.registerPaths,
    item,
    ticketPath: params.ticketPath,
    worktree,
    stem: params.stem,
    worktreeResultPath,
    resultScaffold,
    agentResult: validationFailure ? "failure" : "success",
    stderr: validationFailure ?? "",
    ...(validationFailure ? { runnerBlockReason: validationFailure } : {}),
    actor,
    bookkeepingPaths: params.bookkeepingPaths,
    pipelineStatePath: target.statePath,
    resumedIntegration: true,
    lifecycleLock: params.lifecycleLock,
  });
}

// register 項目1件の再開。途中で止まった run を、既存 worktree と evidence を保持したまま
// 止まった段からやり直す。running のまま残った executor は同じ plan/result と worktree 上で
// 再実行し、reporter 段の再開は reporter だけを起動する。統合段は agent を起動せずに
// commit → merge → worktree 撤去だけをやり直す。入力は対象 run の
// `pipeline-state.json`（plan / result の参照と stage 状態）と `evidence.json`（executor の記録）で、
// 成功後の commit → merge → register review は通常実行と同じ finalizeRegisterWorktreeRun を通す。
// 再開できない場合（worktree 不在、入力成果物欠損など）は破壊的操作を行わず理由を返す。
export async function resumeSingleRegisterItemWorktree(
  context: RegisterRunContext,
  opts: RunOpts,
  pjrId: string,
  lifecycleLock?: AsyncLock,
): Promise<RegisterItemSummary> {
  const { projectId, schedulePath, executionPath, repoRoot } = context;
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
  const ticketPath = ticketPathFromItem(item, registerPaths.projectRegisterPath);
  requireRunnableRegisterItem(item);

  // 再開できない場合は register の状態も worktree も変更せず、理由だけを返す。
  const refuse = (reason: string): RegisterItemSummary => {
    process.stderr.write(`resume refused: ${item.id}: ${reason}\n`);
    return {
      id: item.id,
      title: item.title,
      outcome: "failure",
      transition: "none",
      commit: "off",
      reason: sanitizeRegisterConclusion(reason),
    };
  };

  const worktreeTaskId = qualifyTaskId(projectId, item.id);
  const foundWorktree = findExecWorktree(repoRoot, worktreeTaskId);
  // 前の統合の後の撤去がロックの外で進んでいる間は、同じ worktree を再開しない（PJR-NHT7）。
  if (isWorktreeCleanupInProgress(executionPath, worktreeTaskId)) {
    return refuse(worktreeCleanupInProgressReason(worktreeTaskId));
  }
  const lookup = findResumableRegisterRun({
    repoRoot,
    worktreePath: foundWorktree?.path ?? repoRoot,
    executionPath,
    taskId: item.id,
    ...(opts.resumeFrom === "executor" ? { resumeFrom: "executor" } : {}),
  });
  if (lookup.kind !== "resumable")
    return refuse(
      foundWorktree ? lookup.reason : `no exec worktree to resume for ${item.id}; ${lookup.reason}`,
    );
  const target = lookup.target;
  // Reject a changed target before intake, lifecycle writes, sync or agent startup.
  try {
    resumeRunIntegrationBranches(schedulePath, target, opts.integrationBranch);
  } catch (error) {
    return refuse(error instanceof Error ? error.message : String(error));
  }

  const executorBlocker = foundWorktree
    ? registerExecutorResumeBlocker({
        projectId,
        itemId: item.id,
        worktree: foundWorktree,
        target,
        context: { repoRoot, schedulePath, executionPath },
      })
    : undefined;
  if (executorBlocker) return refuse(executorBlocker);
  // PJR-XQHG: worktree を統合先と同期する前に、登録簿の専用ブランチを統合先へ取り込む。後回しに
  // すると、waiting の間に登録簿へ入った個票の記録が exec branch に届かない。executor は古い個票を
  // 書き直し、統合の段の個票の公開が古い基準で 3 方向に合わせて衝突する。
  // PJR-KCDX: run の開始時に全体を取り込み済みなので、ここで要るのはこの項目と依存先の記帳だけ。
  const intakeFailure = await intakeRegisterBranchBeforeResume(projectId, item, lifecycleLock);
  if (intakeFailure) return refuse(intakeFailure);
  if (target.stage === "prepare") {
    const artifacts = resolveRegisterResumeArtifacts({
      repoRoot,
      worktreePath: foundWorktree?.path ?? repoRoot,
      executionPath,
      taskId: item.id,
      state: target.state,
    });
    if (
      !artifacts ||
      !existsSync(resolve(repoRoot, artifacts.planRef)) ||
      !existsSync(resolve(repoRoot, artifacts.resultRef))
    ) {
      return refuse(
        `preparation plan/result is missing for run ${target.runId}; restore the run records before resuming`,
      );
    }
    const executor = resolveRegisterResumeExecutor(
      context.roster,
      opts,
      context.execDefaults,
      target.state.stages.executor.actor,
    );
    if (executor.kind === "error") return refuse(executor.message);
    const reporter = resolveRegisterResumeReporter(
      context.roster,
      opts,
      context.execDefaults,
      target.state.stages.reporter.actor,
    );
    if (reporter.kind === "error") return refuse(reporter.message);
    let overrides: ReturnType<typeof resumeIntegrationBranches>;
    try {
      overrides = resumeIntegrationBranches(
        target.state.integration_branches,
        opts.integrationBranch,
      );
    } catch (error) {
      return refuse(error instanceof Error ? error.message : String(error));
    }
    // A preparation fix may have been committed on the integration branch after the wait.
    // Missing product worktrees are created by preparation; sync only those already present.
    if (foundWorktree) {
      try {
        const worktree = withProductWorktrees(
          foundWorktree,
          configuredProductRepos(schedulePath, overrides),
          worktreeTaskId,
        );
        syncTaskWorktreesWithIntegrationTargets({
          worktree: { ...worktree, repos: worktree.repos?.filter((repo) => existsSync(repo.path)) },
          projectTarget: currentBranch(repoRoot),
          message: `exec(register ${item.id}): merge integration target before preparation resume`,
          ...registerResumeConflictPaths(
            repoRoot,
            [
              resolve(repoRoot, artifacts.planRef),
              resolve(repoRoot, artifacts.resultRef),
              resolve(repoRoot, target.stateRef),
              ...registerTransitionPaths(registerPaths, ticketPath),
            ],
            ticketPath ? repoRelativePath(repoRoot, ticketPath) : null,
            runRecordRelPaths(target.stateRef, artifacts.planRef, artifacts.resultRef),
          ),
        });
      } catch (error) {
        return refuse(
          `cannot sync the worktree before preparation resume: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    process.stdout.write(
      `  Resuming preparation of run ${target.runId} before starting the executor\n`,
    );
    return runSingleRegisterItemWorktree(
      context,
      {
        ...opts,
        executorBy: executor.candidate.actor,
        reporterBy: reporter.candidate.actor,
        integrationBranch: [...overrides].map(([repo, branch]) => `${repo}=${branch}`),
      },
      pjrId,
      lifecycleLock,
      { state: target.state, artifacts },
    );
  }
  if (!foundWorktree)
    return refuse(`no exec worktree to resume for ${item.id}; run the item again instead`);

  // PJR-XRAB: run 開始時の --integration-branch を checkpoint から引き継ぐ。再開時に別の統合先を
  // 指定することは認めない（run の途中で統合先が変わると、開始点と統合先が食い違う）。
  let products: ProductRepo[];
  let integrationBranchOverrides: Record<string, string> | undefined;
  try {
    const overrides = resumeIntegrationBranches(
      target.state.integration_branches,
      opts.integrationBranch,
    );
    products = resolveProductBranches(configuredProductRepos(schedulePath, overrides), {
      projectId,
      taskId: worktreeTaskId,
      item,
      ticketPath,
      projectConfig: loadConfig().config?.projects[projectId],
      overrides: opts.branch,
      resume: true,
    });
    integrationBranchOverrides = overrides.size > 0 ? Object.fromEntries(overrides) : undefined;
  } catch (error) {
    return refuse(error instanceof Error ? error.message : String(error));
  }
  // PJR-98G4: プロダクトの worktree も揃っていることを再開の条件にする。欠けたまま再開すると、
  // agent がプロダクト側の変更先を失う。
  const worktree = withProductWorktrees(foundWorktree, products, worktreeTaskId);
  const missingProducts = missingProductWorktrees(products, worktree);
  if (missingProducts.length > 0) {
    return refuse(
      `product worktrees are missing for ${item.id}: ${missingProducts.join(", ")}; ` +
        `run the item again instead`,
    );
  }

  // PJR-97KE: job の worktree の中で止まった子の run は、wait の記録が job の branch にしかない。
  // 本体から再開する場合は、register の遷移と agent の起動より前に、その記録を本体へ取り込む。
  const foreignWait = findForeignWaitRecords({ repoRoot, worktree, itemId: item.id });
  if (foreignWait) {
    const adopt = async (): Promise<string | null> => {
      try {
        const count = countForeignCommits(repoRoot, foreignWait);
        await adoptForeignWaitRecords({
          repoRoot,
          schedulePath,
          itemId: item.id,
          records: foreignWait,
        });
        process.stdout.write(
          `  [resume] merged the wait records of ${item.id} from ${foreignWait.target} ` +
            `(${foreignWait.commit.slice(0, 12)}, ${count} commit(s) not yet in ${currentBranch(repoRoot)})\n`,
        );
        rebuildRootRegisterViews(projectId, item.id);
        return null;
      } catch (error) {
        return (
          `cannot bring the wait records of run ${target.runId} from ${foreignWait.target} ` +
          `into the current branch: ${error instanceof Error ? error.message : String(error)}; ` +
          `resolve it and resume again, resume inside the worktree of ${foreignWait.target}, ` +
          `or discard the run with --force-restart (without --resume)`
        );
      }
    };
    const adoptFailure = lifecycleLock ? await lifecycleLock.runExclusive(adopt) : await adopt();
    if (adoptFailure) return refuse(adoptFailure);
  }

  const artifacts = resolveRegisterResumeArtifacts({
    repoRoot,
    worktreePath: worktree.path,
    executionPath,
    taskId: item.id,
    state: target.state,
  });
  if (!artifacts)
    return refuse(
      `cannot restore the plan/result of run ${target.runId}; ` +
        `discard the run with --force-restart (without --resume)`,
    );

  const worktreeResultPath = resolve(worktree.path, artifacts.resultRef);
  if (!existsSync(worktreeResultPath)) {
    return refuse(
      `result not found in the worktree: ${artifacts.resultRef}; ` +
        `discard the run with --force-restart (without --resume)`,
    );
  }

  // root 側の実行管理ファイル。plan / result は前回の wait commit で統合ブランチに入っている。
  // begin は個票と event を root へ写し、派生ビューを再生成する。その後の差分を拾うため、
  // 再開開始前に集合を固定せず finalize の直前に評価する。
  const bookkeepingPaths = (): string[] =>
    registerBookkeepingPaths({
      repoRoot,
      executionPath,
      registerPaths,
      planPath: resolve(repoRoot, artifacts.planRef),
      resultPath: resolve(repoRoot, artifacts.resultRef),
      ticketPath,
      ownGradeResultPaths: registerGradeResultPaths({
        repoRoot,
        projectId,
        catalogPath: context.catalogPath,
        item,
      }),
    });

  // waiting のまま再開しないよう、通常実行と同じく in-progress へ戻す。遷移は exec branch
  // 側の worktree で記録し（統合ブランチに独立した resume commit を作らない）、成功時は
  // review とともに merge commit へ畳み込む。再び失敗した場合は finalize が start / wait を
  // root の wait commit 1件へまとめる。root には個票・イベントを未 commit のまま写し、
  // 実行中の状態が root からも見えるようにする（merge 前に解放する）。
  const begin = async (
    actor: string,
    transitionReason: string,
  ): Promise<RegisterItemSummary | null> => {
    const start = (): RegisterItemSummary | null => {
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
      if (
        !spawnRegisterTransition(
          projectId,
          ["start", "--id", item.id, "--by", actor, "--reason", transitionReason],
          worktree.path,
        )
      ) {
        return refuse(`register start failed: ${item.id}`);
      }
      copyRepoPaths(
        worktree.path,
        repoRoot,
        repoRoot,
        registerTransitionPaths(registerPaths, ticketPath),
      );
      rebuildRootRegisterViews(projectId, item.id);
      return null;
    };
    return lifecycleLock ? lifecycleLock.runExclusive(start) : start();
  };

  // PJR-GENJ / PJR-PG6W: どの段の再開でも、親検証または agent の起動前に統合先の最新を exec
  // branch と worktree へ取り込む。wait 後に統合先で直した不具合や、人が適用した保護対象設定を
  // executor に反映するためである。register の遷移（begin）より前に行い、取り込めない場合は状態を
  // 変えずに再開を拒否する。merge 済みで撤去だけが残る統合再開は取り込まない。
  // PJR-6RN3: 前回の統合段で統合済み（merged / unchanged）と記録されたプロダクトも取り込まない。
  // 取り込むと exec branch に新しい merge commit ができ、統合段がそのプロダクトを再び統合する。
  // PJR-AC7B: executor へ戻す場合は unchanged のプロダクトも変更し得るため、取り込んでから始める。
  let syncedIntegrationTargets = false;
  if (
    !isExecBranchMergedIntoCurrent({
      context: { repoRoot, schedulePath, executionPath },
      worktree,
    })
  ) {
    let synced: IntegrationTargetSync[];
    try {
      const projectTarget = currentBranch(repoRoot);
      process.stdout.write(
        `  Syncing integration targets before ${target.stage} resume: ${item.id}\n`,
      );
      synced = syncTaskWorktreesWithIntegrationTargets({
        worktree,
        projectTarget,
        message: `exec(register ${item.id}): merge integration target before resume`,
        ...registerResumeConflictPaths(
          repoRoot,
          bookkeepingPaths(),
          ticketPath ? repoRelativePath(repoRoot, ticketPath) : null,
          runRecordRelPaths(target.stateRef, artifacts.planRef, artifacts.resultRef),
        ),
        integratedProducts:
          target.stage === "executor"
            ? mergedRepoNames(target.state)
            : integratedRepoNames(target.state),
      });
    } catch (error) {
      return refuse(
        `cannot sync the worktree with the integration target before resume: ` +
          `${error instanceof Error ? error.message : String(error)}; ` +
          `resolve it in ${worktree.path} and resume again`,
      );
    }
    for (const entry of synced) {
      process.stdout.write(
        `  [sync] ${entry.repo}: ${entry.status} (${entry.target})` +
          `${entry.detail ? ` — ${entry.detail}` : ""}\n`,
      );
    }
    syncedIntegrationTargets = synced.some((entry) => entry.status === "merged");
    // PJR-J834: 計算し直した翻訳元の版を run の記録に残す。統合だけの再開では、続く統合の commit が
    // この記録を含める。
    const recomputed = synced.filter((entry) => (entry.translationSources?.length ?? 0) > 0);
    if (target.stage === "integrate" && recomputed.length > 0) {
      appendGitFailureLog(integrateLogPath(target.statePath), [
        `=== ${new Date().toISOString()} translation source versions ===`,
        ...recomputed.map(
          (entry) =>
            `${entry.repo}: recomputed translation source versions after merging ` +
            `${entry.target} into the exec branch: ${entry.translationSources?.join(", ")}`,
        ),
        "",
      ]);
    }
  }

  if (target.stage === "integrate") {
    // 統合は runner の作業だが、register の遷移とイベントには実行者が必要になる。前回 run の
    // reporter（無ければ executor）を引き継ぎ、--reporter-by で明示指定もできる。
    const actor = (
      opts.reporterBy ??
      target.state.stages.reporter.actor ??
      target.state.stages.executor.actor ??
      ""
    ).trim();
    if (!actor) {
      return refuse(
        `the actor of run ${target.runId} is unknown; specify --reporter-by <nickname>`,
      );
    }
    return resumeRegisterIntegration({
      context,
      opts,
      registerPaths,
      item,
      ticketPath,
      worktree,
      target,
      stem: artifacts.stem,
      worktreeResultPath,
      actor,
      bookkeepingPaths,
      begin,
      lifecycleLock,
      syncedIntegrationTargets,
    });
  }

  // plan は原則として root（統合ブランチ）の checkpoint 済みファイルを正本にする。
  // ただし --resume-from executor の再開では、利用者が worktree 内で直した plan を
  // 優先して読み込む。runAgentPipeline へ渡す planPath は plan_ref の計算基準になるため
  // root 側のパスを維持する。
  const planPath = resolve(repoRoot, artifacts.planRef);
  const worktreePlanPath = resolve(worktree.path, artifacts.planRef);
  const promptPlanPath =
    target.stage === "executor" && existsSync(worktreePlanPath) ? worktreePlanPath : planPath;
  if (!existsSync(promptPlanPath))
    return refuse(
      `plan not found for the resumed run: ${artifacts.planRef}; merge the branch that holds ` +
        `the wait commit of run ${target.runId} into ${currentBranch(repoRoot)} and resume again, ` +
        `or discard the run with --force-restart (without --resume)`,
    );
  let prompt = expandPromptRefs(readPlanFile(promptPlanPath));

  if (target.stage === "executor") {
    // PJR-5F1Y: --resume-note は worktree の plan（統合で plan の変更を許す executor 再開の入力）へ
    // 足す。root の plan は wait commit の checkpoint のまま残す。
    const resumeNotes = (opts.resumeNote ?? []).map((note) => note.trim()).filter(Boolean);
    if (resumeNotes.length > 0 && promptPlanPath !== worktreePlanPath) {
      return refuse(
        `plan not found in the worktree: ${artifacts.planRef}; --resume-note requires the plan ` +
          `of run ${target.runId} in the worktree`,
      );
    }
    const executor = resolveRegisterResumeExecutor(
      context.roster,
      opts,
      context.execDefaults,
      target.state.stages.executor.actor,
    );
    if (executor.kind === "error") return refuse(executor.message);
    const reporter = resolveRegisterResumeReporter(
      context.roster,
      opts,
      context.execDefaults,
      target.state.stages.reporter.actor,
    );
    if (reporter.kind === "error") return refuse(reporter.message);

    // Validate recovery options before beginning the resume or appending --resume-note.
    const executorRateLimitOptions = resolvePinnedRateLimitRunOptions(
      opts,
      context.execDefaults,
      context.roster,
      "executor",
      executor.candidate,
    );
    const reporterRateLimitOptions = resolvePinnedRateLimitRunOptions(
      opts,
      context.execDefaults,
      context.roster,
      "reporter",
      reporter.candidate,
    );

    // PJR-SQKP: 対応結果を退避した直後に runner が落ちた run では、個票が HEAD に戻ったままになる。
    // executor が前の対応結果の続きを書けるよう、登録簿の状態を変える前に個票へ戻す。
    try {
      restoreStagedRegisterTicketResponse(worktree.path);
    } catch (error) {
      return refuse(error instanceof Error ? error.message : String(error));
    }

    process.stdout.write(
      `Register item: ${item.id} — ${unescapeMarkdownCell(item.title)}  [${item.type}]\n`,
    );
    process.stdout.write(
      `  Resuming executor from run ${target.runId} in the existing run directory\n` +
        `  CWD: ${worktree.path}\n  Agent: ${executor.candidate.actor} (executor)\n`,
    );

    const beginFailure = await begin(executor.candidate.actor, "executor resumed");
    if (beginFailure) return beginFailure;

    const resumeNoteEntry =
      resumeNotes.length > 0 ? { at: new Date().toISOString(), notes: resumeNotes } : undefined;
    if (resumeNoteEntry) {
      appendResumeNotesToPlan(worktreePlanPath, resumeNoteEntry);
      prompt = expandPromptRefs(readPlanFile(worktreePlanPath));
      process.stdout.write(
        `  [resume] added ${resumeNotes.length} resume note(s) to ${artifacts.planRef}\n`,
      );
    }
    const recordedResumeNotes = nextResumeNotes(target.state.resume_notes, resumeNoteEntry);
    if (!item.readOnly) prompt = withReadOnlyRemovedPrompt(prompt);

    const resultScaffold = readResultFrontmatterSnapshot(worktreeResultPath);
    const outcome = await runAgentPipeline({
      repoRoot,
      cwd: worktree.path,
      schedulePath,
      executionPath,
      taskId: item.id,
      executor: executor.candidate,
      reporterCandidates: [reporter.candidate],
      planPath,
      planPrompt: prompt,
      resultPath: worktreeResultPath,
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
      resumedExecutor: true,
      runId: target.runId,
      initialChangeTargets: target.initialChanges,
      resumeHandoff: target.handoff,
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
      ...(recordedResumeNotes.length > 0 ? { resumeNotes: recordedResumeNotes } : {}),
      executorRateLimitOptions,
      reporterRateLimitOptions,
    });

    return finalizeRegisterWorktreeRun({
      context,
      opts,
      registerPaths,
      item,
      ticketPath,
      worktree,
      stem: artifacts.stem,
      worktreeResultPath,
      resultScaffold,
      agentResult: outcome.runResult,
      stderr: outcome.blockReason ?? "",
      runnerBlockReason: outcome.blockReason,
      actor: executor.candidate.actor,
      bookkeepingPaths,
      pipelineStatePath: resolve(worktree.path, outcome.stateRef),
      transitionReason: rateLimitRecoveryReason(outcome.rateLimitEvents) || undefined,
      resumedExecutor: true,
      lifecycleLock,
    });
  }

  const reporter = resolveRegisterResumeReporter(
    context.roster,
    opts,
    context.execDefaults,
    target.state.stages.reporter.actor,
  );
  if (reporter.kind === "error") return refuse(reporter.message);

  process.stdout.write(
    `Register item: ${item.id} — ${unescapeMarkdownCell(item.title)}  [${item.type}]\n`,
  );
  process.stdout.write(
    `  Resuming reporter from run ${target.runId} (executor evidence: ${target.evidenceRef})\n` +
      `  CWD: ${worktree.path}\n  Agent: ${reporter.candidate.actor} (reporter)\n`,
  );

  const beginFailure = await begin(reporter.candidate.actor, "reporter resumed");
  if (beginFailure) return beginFailure;

  const evidence = await refreshParentValidationsForReporterResume({
    execDefaults: context.execDefaults,
    cwd: worktree.path,
    productWorktrees: worktree.repos,
    evidence: target.evidence,
    evidencePath: resolve(worktree.path, target.evidenceRef),
    force: syncedIntegrationTargets,
  });

  const resultScaffold = readResultFrontmatterSnapshot(worktreeResultPath);
  const outcome = await runReporterStage({
    repoRoot,
    cwd: worktree.path,
    schedulePath,
    executionPath,
    reporterCandidates: [reporter.candidate],
    planPrompt: prompt,
    resultPath: worktreeResultPath,
    registerPaths: registerReporterManagedPaths(registerPaths),
    executorResumeHint: executorStageResumeHint({ kind: "register", itemId: item.id }),
    execDefaults: context.execDefaults,
    evidence,
    evidencePath: resolve(worktree.path, target.evidenceRef),
    state: target.state,
    statePath: target.statePath,
    providerConcurrencyGate: context.providerConcurrencyGate,
    rateLimitOptions: resolvePinnedRateLimitRunOptions(
      opts,
      context.execDefaults,
      context.roster,
      "reporter",
      reporter.candidate,
    ),
    productWorktrees: worktree.repos,
  });

  return finalizeRegisterWorktreeRun({
    context,
    opts,
    registerPaths,
    item,
    ticketPath,
    worktree,
    stem: artifacts.stem,
    worktreeResultPath,
    resultScaffold,
    agentResult: outcome.runResult,
    stderr: outcome.blockReason ?? "",
    actor: reporter.candidate.actor,
    bookkeepingPaths,
    pipelineStatePath: target.statePath,
    transitionReason:
      rateLimitRecoveryReason(outcome.state.stages.reporter.rate_limit_events ?? []) || undefined,
    lifecycleLock,
  });
}
