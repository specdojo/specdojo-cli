import { existsSync } from "node:fs";
import { type PipelineState } from "../pipeline-state.js";
import { PROJECT_REPO_NAME, mergeInProgress } from "../repo-integration-git.js";
import { productWasIntegrated } from "../repo-integration.js";
import { type ExecWorktree } from "../worktree.js";
import { isExecBranchMergedIntoCurrent, type WorktreeOpsContext } from "../worktree-ops.js";

// 統合の段で止まった run を executor へ戻すときの、schedule と register に共通の決まり（PJR-TJ56）。

// 統合の段（reporter の後の commit・検査・merge）まで進んでから止まった run か。
export function stoppedInIntegration(state: PipelineState): boolean {
  return (
    state.stages.reporter.status === "succeeded" || (state.stages.integrate?.attempts ?? 0) > 0
  );
}

// 統合の段で止まった run の worktree が executor へ戻せない状態なら、理由と次の操作を返す。
// worktree が merge の途中なら、解消に `git merge --abort` が要り stage 済みの成果を失うため止める。
export function executorResumeWorktreeBlocker(params: {
  taskId: string;
  worktree: ExecWorktree;
  context: WorktreeOpsContext;
  // 統合だけを再開するコマンドと、executor からの再開をやり直すコマンド。
  integrationCommand: string;
  executorCommand: string;
}): string | undefined {
  const { taskId, worktree } = params;
  if (isExecBranchMergedIntoCurrent({ context: params.context, worktree })) {
    return (
      `cannot resume the executor for ${taskId}: ${worktree.branch} is already merged; ` +
      `run ${params.integrationCommand} to finish the integration cleanup`
    );
  }
  // PJR-AC7B: プロダクトの merge の直後に runner が落ちると、記録は `pending` のまま残る。
  const integrated = (worktree.repos ?? [])
    .filter(productWasIntegrated)
    .map((product) => product.name)
    .sort();
  if (integrated.length > 0) {
    return (
      `cannot resume the executor for ${taskId}: already integrated repositories: ` +
      `${integrated.join(", ")}; run ${params.integrationCommand} to finish the integration`
    );
  }
  const merging = [
    ...(worktree.repos ?? [])
      .filter((product) => existsSync(product.path) && mergeInProgress(product.path))
      .map((product) => product.name),
    ...(mergeInProgress(worktree.path) ? [PROJECT_REPO_NAME] : []),
  ];
  if (merging.length > 0) {
    return (
      `cannot resume the executor for ${taskId}: a merge is in progress in ${merging.join(", ")} ` +
      `(${worktree.path}); aborting it would discard staged changes. Commit or resolve the ` +
      `merge in the worktree, then run ${params.executorCommand} again`
    );
  }
  return undefined;
}
