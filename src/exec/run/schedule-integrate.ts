import { relative, sep } from "node:path";
import { type ExecDefaultsConfig } from "../agent-config.js";
import { assertTaskGitConfigUnchanged } from "../agent-git-state.js";
import { integrationCommitSkipHooks, productCommitHooks } from "../commit-hook-skips.js";
import { integratedCommitRange, runPostIntegration } from "../post-integration.js";
import { type ExecEvidence } from "../evidence.js";
import { failedParentValidationReason } from "../parent-validation.js";
import { integratedRepoNames, type PipelineState } from "../pipeline-state.js";
import {
  commitProductWorktrees,
  integrateTaskRepositories,
  withTaskIntegrationLock,
  PROJECT_REPO_NAME,
  projectMergeBlockers,
  RepoIntegrationError,
} from "../repo-integration.js";
import { runEvidencePath, runLogPath, taskRecordPaths } from "../run-records.js";
import { branchOwnedRunRecordPaths } from "../trailing-records.js";
import {
  assertCommitScope,
  commitTargetPaths,
  commitWorktreeChangesAsync,
  currentBranch,
  mergeWorktreeIntoCurrent,
  releaseRootWorkingCopies,
  taskTargetsAtHead,
  type WorktreeOpsContext,
} from "../worktree-ops.js";
import { gitOutput, type ProductWorktree } from "../worktree.js";
import { repoRelative } from "../../shared/git.js";
import { syncTaskWorktreesWithIntegrationTargets } from "../repo-integration-sync.js";
import { refreshParentValidationsForReporterResume } from "./agent-pipeline.js";
import {
  integrateLogPath,
  recordIntegrateStage,
  recordRepoIntegration,
  repoRelativePath,
} from "./mode-shared.js";
import { type PreparedTask } from "./schedule-prepare.js";
import {
  parentRevalidation,
  pendingTranslationSources,
  recomputeTranslationSourcesBeforeIntegration,
} from "./integration-translation-sources.js";

// 統合の段（schedule の task の commit・merge・統合の後の処理）。runPreparedTask の finalize から
// 呼ぶ。run の局所の状態は書き換えず、記帳と block の判断は呼び出し側に残す。

// The exec branch is already in HEAD: discard only runner-owned lifecycle diffs and run the
// post-integration entries without another commit or merge.
export async function finishAlreadyMergedIntegration(params: {
  prepared: PreparedTask;
  context: WorktreeOpsContext;
  repoRoot: string;
  executionPath: string;
  execDefaults: ExecDefaultsConfig;
  worktreeResultPath: string | undefined;
  pipelineStatePath: string | undefined;
}): Promise<void> {
  const {
    prepared,
    context,
    repoRoot,
    executionPath,
    execDefaults,
    worktreeResultPath,
    pipelineStatePath,
  } = params;
  const lifecyclePaths = new Set(
    [worktreeResultPath, pipelineStatePath]
      .filter((path): path is string => !!path)
      .map((path) => relative(prepared.worktree.path, path).split(sep).join("/")),
  );
  const dirtyTargets = commitTargetPaths(context, prepared.worktree, prepared.task.id);
  const unexpected = dirtyTargets.filter((path) => !lifecyclePaths.has(path));
  if (unexpected.length > 0) {
    throw new Error(`already-merged worktree has new task changes: ${unexpected.join(", ")}`);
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
}

// 統合の段の開始（試行の回数を含む）を pipeline-state に残す。
export function recordIntegrationStart(pipelineStatePath: string | undefined, actor: string): void {
  const startedAt = new Date().toISOString();
  recordIntegrateStage(pipelineStatePath, startedAt, (current) => ({
    status: "running",
    actor,
    attempts: (current?.attempts ?? 0) + 1,
    started_at: startedAt,
    completed_at: null,
  }));
}

/**
 * Before an integration-only retry commits anything, merge the integration targets into the exec
 * branches and run the parent validations on the result, as a resumed register item does. Nothing
 * is validated again when there was nothing to merge and the recorded validations passed. Throws
 * when the targets cannot be merged or a validation fails; the caller blocks the task. Runs outside
 * the lifecycle lock because the validations can take minutes.
 */
export async function prepareIntegrationRetry(params: {
  prepared: PreparedTask;
  context: WorktreeOpsContext;
  execDefaults: ExecDefaultsConfig;
  pipelineState: PipelineState | undefined;
  pipelineStatePath: string;
  evidence: ExecEvidence | undefined;
}): Promise<void> {
  const { prepared, context, execDefaults, pipelineStatePath, evidence } = params;
  const { worktree, task } = prepared;
  assertCommitScope(context, worktree, task.id, {
    scopeLogPath: integrateLogPath(pipelineStatePath),
  });
  recordIntegrationStart(pipelineStatePath, prepared.actor);
  const validates = (execDefaults.pipeline?.parent_validations?.length ?? 0) > 0;
  // 取り込んだ後に止めると、次の再試行では取り込むものが無く、検証しないまま統合してしまう。
  if (validates && !evidence) {
    throw new Error(
      "the executor evidence of this run is missing or invalid, so the parent validations " +
        "cannot be checked before the integration",
    );
  }
  let merged: boolean;
  try {
    // PJR-WNF1: 取り込みの最初の Git より前に、全リポジトリの設定を比べ直す。
    assertTaskGitConfigUnchanged(worktree, "commit");
    // PJR-DF5Z: 統合だけの再試行では、commit の hook が worktree を作った時点の古い土台で走り、
    // 統合先で直した fixture に届かず同じ失敗を繰り返す。commit の前に統合先を取り込む。
    // 取り込みの衝突は、ファイル名を含むメッセージで統合の失敗として止める。
    merged = syncIntegrationTargetsBeforeCommit({
      prepared,
      state: params.pipelineState,
      repoRoot: context.repoRoot,
      executionPath: context.executionPath,
    });
  } catch (error) {
    throw uncommittedIntegrationError(prepared, pipelineStatePath, error);
  }
  if (!validates || !evidence) return;
  // PJR-C4YW: 前の再試行で検証に落ちた場合、取り込みは済んでいて今回は何も入らない。変更の種類で
  // 絞ると、落ちた検証を流さずに通してしまうため、このときもすべて流す。
  const refreshed = await refreshParentValidationsForReporterResume({
    execDefaults,
    cwd: worktree.path,
    productWorktrees: worktree.repos,
    evidence,
    evidencePath: runEvidencePath(pipelineStatePath),
    force: merged || failedParentValidationReason(evidence.validations) !== undefined,
    stageLabel: "integration",
  });
  const failure = failedParentValidationReason(refreshed.validations);
  if (failure) throw new Error(failure);
}

// どのリポジトリも統合していない間の失敗を、失敗したリポジトリの記録とともに組み立てる。
function uncommittedIntegrationError(
  prepared: PreparedTask,
  pipelineStatePath: string | undefined,
  error: unknown,
): RepoIntegrationError {
  const productNames = (prepared.worktree.repos ?? []).map((product) => product.name);
  const message = error instanceof Error ? error.message : String(error);
  const repo = productNames.find((name) => message.startsWith(`${name}:`)) ?? PROJECT_REPO_NAME;
  recordRepoIntegration(pipelineStatePath, repo, { status: "failed", error: message });
  return new RepoIntegrationError({
    repo,
    cause: message,
    integrated: [],
    pending: [...productNames, PROJECT_REPO_NAME],
  });
}

// Commit the product worktrees and the project worktree. A commit failure becomes a
// RepoIntegrationError that names the failed repository.
export async function commitTaskWorktrees(params: {
  prepared: PreparedTask;
  context: WorktreeOpsContext;
  execDefaults: ExecDefaultsConfig;
  pipelineStatePath: string | undefined;
  worktreeResultPath: string | undefined;
  mergeMessage: string;
}): Promise<void> {
  const { prepared, context, execDefaults, pipelineStatePath, worktreeResultPath, mergeMessage } =
    params;
  try {
    // PJR-WNF1: commit の段の最初の Git より前に、全リポジトリの設定を比べ直す。
    assertTaskGitConfigUnchanged(prepared.worktree, "commit");
    const productOutcomes = commitProductWorktrees({
      worktree: prepared.worktree,
      message: mergeMessage,
      targets: taskTargetsAtHead(context, prepared.worktree, prepared.task.id),
      scopeLogPath: integrateLogPath(pipelineStatePath),
      failureLogPath: integrateLogPath(pipelineStatePath),
      resultPath: worktreeResultPath,
      resolveHooks: (product) =>
        productCommitHooks({
          pipeline: execDefaults.pipeline,
          worktreePath: prepared.worktree.path,
          pipelineStatePath,
          product,
        }),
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
    throw uncommittedIntegrationError(prepared, pipelineStatePath, error);
  }
}

// PJR-J834: 統合先との衝突が翻訳元の版（`source_hash`）の行だけなら、統合先を取り込んで合わさった
// 原文から計算し直し、親の検証で確かめる。統合の commit の本文に残すファイルを返す。
export async function recomputeTaskTranslationSources(params: {
  prepared: PreparedTask;
  context: WorktreeOpsContext;
  execDefaults: ExecDefaultsConfig;
  pipelineStatePath: string | undefined;
}): Promise<ReturnType<typeof pendingTranslationSources>> {
  const { prepared, context, pipelineStatePath } = params;
  const worktree = prepared.worktree;
  await recomputeTranslationSourcesBeforeIntegration({
    context,
    worktree,
    message: `exec(${prepared.task.id}): merge integration target before integration`,
    projectOwnedPaths: [],
    revalidate: parentRevalidation({
      execDefaults: params.execDefaults,
      worktree,
      pipelineStatePath,
    }),
    commitProject: () =>
      commitWorktreeChangesAsync({
        context,
        worktree,
        taskId: prepared.task.id,
        failureLogPath: integrateLogPath(pipelineStatePath),
        productsIntegratedByCaller: true,
        allowEditedPlan: prepared.pipelineResumeStage === "executor",
      }),
    record: (repo, patch) => recordRepoIntegration(pipelineStatePath, repo, patch),
    logPath: integrateLogPath(pipelineStatePath),
  });
  return pendingTranslationSources({ context, worktree });
}

// PJR-P8SX: 統合の commit を非同期にしたため、統合の前後の HEAD の取得と統合を、同じ
// process の他のタスクの統合と排他にする。
export async function mergeTaskWorktrees(params: {
  prepared: PreparedTask;
  context: WorktreeOpsContext;
  repoRoot: string;
  schedulePath: string;
  executionPath: string;
  pipelineStatePath: string | undefined;
  // プロダクトの merge commit の文。
  productMessage: string;
  // プロダクトごとに文を変えるとき（計算し直した翻訳元の版の記録を足すとき）に渡す。
  productMergeMessage?: (product: ProductWorktree) => string;
  // プロジェクトに入る 1 件の commit の文と、その形にできないときに畳む commit の題名。
  projectMessage: string;
  foldMessage: string;
}): Promise<{ baseCommit: string; outputCommit: string }> {
  const {
    prepared,
    context,
    repoRoot,
    schedulePath,
    executionPath,
    pipelineStatePath,
    productMessage,
    projectMessage,
    foldMessage,
  } = params;
  return withTaskIntegrationLock(async () => {
    const integrationBase = gitOutput(repoRoot, ["rev-parse", "HEAD"]).trim();
    await integrateTaskRepositories({
      worktree: prepared.worktree,
      mergeMessage: productMessage,
      productMergeMessage: params.productMergeMessage,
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
          // PJR-FF88: 登録簿の項目と同じく、統合先の先端に載せた 1 件の commit で入れる。
          // その形にできないときは、exec ブランチの commit を畳んで merge commit で入れる。
          linear: true,
          message: projectMessage,
          foldMessage,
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
}

// 統合の段の再試行で commit の前に、統合先（project は root の現在ブランチ）の直しを exec branch へ
// 取り込む。未 commit の成果は取り込みの前に控えて戻す。run の記録は exec branch 側を採る。
// 新しい commit を取り込んだかを返す。
function syncIntegrationTargetsBeforeCommit(params: {
  prepared: PreparedTask;
  state: PipelineState | undefined;
  repoRoot: string;
  executionPath: string;
}): boolean {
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
  return synced.some((entry) => entry.status === "merged");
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
