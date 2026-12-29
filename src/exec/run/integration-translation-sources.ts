import { existsSync } from "node:fs";
import { appendGitFailureLog, repoRelative } from "../../shared/git.js";
import { type ExecDefaultsConfig } from "../agent-config.js";
import { readExecutorEvidence } from "../evidence.js";
import { failedParentValidationReason } from "../parent-validation.js";
import { PROJECT_REPO_NAME, branchExists, gitText } from "../repo-integration-git.js";
import {
  conflictResumeGuidance,
  mergeTree,
  productMergeState,
  type RepoIntegrationRecorder,
} from "../repo-integration.js";
import { syncWorktreeWithIntegrationTarget } from "../repo-integration-sync.js";
import { runEvidencePath } from "../run-records.js";
import { productIntegrationTarget } from "../task-repos.js";
import {
  holdsTranslationSourceVersion,
  translationSourcesInHistory,
} from "../translation-source-conflict.js";
import { isExecBranchMergedIntoCurrent, type WorktreeOpsContext } from "../worktree-ops.js";
import { gitResult, type ExecWorktree } from "../worktree.js";
import { refreshParentValidationsForReporterResume } from "./agent-pipeline.js";

// PJR-J834: 統合の直前に、統合先との衝突が翻訳元の版（`source_hash`）の行だけのリポジトリを見つけ、
// 統合先を exec branch へ取り込んで、合わさった原文から版を計算し直す。解いた内容は親の検証で
// 確かめ、通ったときだけ統合へ進む。schedule と register の統合の段で共通に使う。

export type TranslationSourceSync = { repo: string; target: string; files: string[] };

// 解いた後の worktree を確かめ、失敗の理由を返す（成功なら undefined）。
export type TranslationSourceRevalidation = (
  resolved: readonly TranslationSourceSync[],
) => Promise<string | undefined>;

/**
 * The parent validations of the run, run again on every repository of the task. Returns a
 * validation that always passes when the project configures none, and undefined when they are
 * configured but the executor evidence that records them is missing: without a way to check the
 * result, nothing is recomputed.
 */
export function parentRevalidation(params: {
  execDefaults: ExecDefaultsConfig;
  worktree: ExecWorktree;
  pipelineStatePath: string | undefined;
}): TranslationSourceRevalidation | undefined {
  const { execDefaults, worktree } = params;
  if ((execDefaults.pipeline?.parent_validations?.length ?? 0) === 0) {
    return () => Promise.resolve(undefined);
  }
  const evidencePath = params.pipelineStatePath
    ? runEvidencePath(params.pipelineStatePath)
    : undefined;
  if (!evidencePath || !existsSync(evidencePath)) return undefined;
  return async () => {
    const evidence = await refreshParentValidationsForReporterResume({
      execDefaults,
      cwd: worktree.path,
      productWorktrees: worktree.repos,
      evidence: readExecutorEvidence(evidencePath),
      evidencePath,
      force: true,
      stageLabel: "integration",
    });
    return failedParentValidationReason(evidence.validations);
  };
}

type Candidate = {
  repo: string;
  cwd: string;
  target: string;
  oursPaths?: readonly string[];
};

// 衝突したファイルのすべてが、exec branch の側で翻訳元の版を持つか。原文だけの文書の衝突などは、
// 取り込みを試さずに、続く統合の事前検査へ任せる。
function allHoldVersions(repoRoot: string, branch: string, paths: readonly string[]): boolean {
  return (
    paths.length > 0 &&
    paths.every((path) => {
      const shown = gitResult(repoRoot, ["show", `${branch}:${path}`]);
      return shown.status === 0 && holdsTranslationSourceVersion(path, gitText(shown.stdout));
    })
  );
}

// 統合先との衝突が、翻訳元の版を持つファイル（と項目自身の記帳）だけのリポジトリ。
function candidates(params: {
  context: WorktreeOpsContext;
  worktree: ExecWorktree;
  projectOwnedPaths: readonly string[];
}): Candidate[] {
  const { context, worktree } = params;
  const found: Candidate[] = [];
  for (const product of worktree.repos ?? []) {
    if (product.integrationStrategy === "branch-only" || product.integrationStrategy === "ff") {
      continue;
    }
    const target = productIntegrationTarget(product);
    if (
      !existsSync(product.path) ||
      target === "HEAD" ||
      target === product.branch ||
      !branchExists(product.repoRoot, target) ||
      productMergeState(product) !== "pending"
    ) {
      continue;
    }
    const merged = mergeTree(product.repoRoot, target, product.branch);
    if (
      merged.kind === "conflicts" &&
      allHoldVersions(product.repoRoot, product.branch, merged.paths)
    ) {
      found.push({ repo: product.name, cwd: product.path, target });
    }
  }
  if (isExecBranchMergedIntoCurrent({ context, worktree })) return found;
  // detached HEAD などの統合できない状態は、続く統合の事前検査が理由を示す。
  const target = gitText(gitResult(context.repoRoot, ["branch", "--show-current"]).stdout).trim();
  if (!target || target === worktree.branch) return found;
  const merged = mergeTree(context.repoRoot, "HEAD", worktree.branch);
  if (merged.kind !== "conflicts") return found;
  const owned = new Set(
    params.projectOwnedPaths.map((path) => repoRelative(context.repoRoot, path)),
  );
  const unexpected = merged.paths.filter((path) => !owned.has(path));
  if (allHoldVersions(context.repoRoot, worktree.branch, unexpected)) {
    found.push({ repo: PROJECT_REPO_NAME, cwd: worktree.path, target, oursPaths: [...owned] });
  }
  return found;
}

/**
 * Before the integration, recompute the translation source versions of every repository whose
 * merge into its integration target conflicts on those files only, by merging the target into the
 * exec branch. Then run `revalidate` on the result and `commitProject` to commit the records it
 * wrote. Returns the recomputed files per repository (empty when there was nothing to do).
 *
 * Throws when such a repository cannot be recomputed (a conflict in the text, a stale translation)
 * or when the validation fails; the exec branch keeps the merges made so far, so a resume starts
 * from them.
 */
export async function recomputeTranslationSourcesBeforeIntegration(params: {
  context: WorktreeOpsContext;
  worktree: ExecWorktree;
  // exec branch に作る取り込みの commit の題名。
  message: string;
  // プロジェクトの統合が exec branch 側の内容で解く、項目自身の記帳ファイル（絶対パス）。
  projectOwnedPaths: readonly string[];
  revalidate: TranslationSourceRevalidation | undefined;
  commitProject: () => Promise<unknown>;
  record?: RepoIntegrationRecorder;
  logPath?: string;
}): Promise<TranslationSourceSync[]> {
  const { revalidate } = params;
  if (!revalidate) return [];
  const resolved: TranslationSourceSync[] = [];
  for (const candidate of candidates(params)) {
    const { repo, cwd, target } = candidate;
    let files: string[];
    try {
      files =
        syncWorktreeWithIntegrationTarget({
          repo,
          cwd,
          target,
          message: params.message,
          oursPaths: candidate.oursPaths,
        }).translationSources ?? [];
    } catch (error) {
      const cause = error instanceof Error ? error.message : String(error);
      const message = `${cause.replace(`${repo}: `, "")}; ${conflictResumeGuidance(target, cwd)}`;
      params.record?.(repo, { status: "failed", error: message });
      throw new Error(`${repo}: ${message}`, { cause: error });
    }
    if (files.length === 0) continue;
    resolved.push({ repo, target, files });
    const note =
      `${repo}: recomputed translation source versions after merging ${target} ` +
      `into the exec branch: ${files.join(", ")}`;
    process.stdout.write(`  [integrate] ${note}\n`);
    appendGitFailureLog(params.logPath, [
      `=== ${new Date().toISOString()} translation source versions ===`,
      note,
      "",
    ]);
  }
  if (resolved.length === 0) return [];
  const failure = await revalidate(resolved);
  if (failure) {
    const names = resolved.map((entry) => `${entry.repo}: ${entry.files.join(", ")}`).join("; ");
    throw new Error(
      `parent validation failed after recomputing translation source versions (${names}): ` +
        `${failure}; fix the files in ${params.worktree.path} and resume from the executor`,
    );
  }
  await params.commitProject();
  return resolved;
}

/**
 * Files whose translation source version the runner recomputed on the exec branches of a task and
 * that are not yet in the integration targets: project files as they are, product files as
 * `<repo>:<path>`. `products` holds the same files per product, without the prefix.
 */
export function pendingTranslationSources(params: {
  context: WorktreeOpsContext;
  worktree: ExecWorktree;
}): { all: string[]; products: Map<string, string[]> } {
  const { context, worktree } = params;
  const products = new Map<string, string[]>();
  for (const product of worktree.repos ?? []) {
    const target = productIntegrationTarget(product);
    if (target === "HEAD" || !branchExists(product.repoRoot, target)) continue;
    const files = translationSourcesInHistory(product.repoRoot, `${target}..${product.branch}`);
    if (files.length > 0) products.set(product.name, files);
  }
  const project = translationSourcesInHistory(context.repoRoot, `HEAD..${worktree.branch}`);
  return {
    all: [
      ...[...products].flatMap(([repo, files]) => files.map((file) => `${repo}:${file}`)),
      ...project,
    ],
    products,
  };
}
