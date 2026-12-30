import { gitResultAsync, literalPathspecs } from "../shared/git.js";
import { timeWorktreeOperation } from "./worktree-process.js";
import { productBranchRecord } from "./product-branch-records.js";
import { existsSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  acquireSchedulerLockAsync,
  integrationLockTiming,
  releaseSchedulerLock,
  type SchedulerLock,
} from "./events.js";
import {
  assertGitConfigUnchangedSinceRunStart,
  assertTaskGitConfigUnchanged,
} from "./agent-git-state.js";
import { createIntegrationCommit } from "./integration-commit.js";
import { execOutputLocale, execTranslator } from "./messages/index.js";
import type { PipelineRepoIntegrationState } from "./pipeline-state.js";
import { productIntegrationTarget } from "./task-repos.js";
import {
  abortMerge,
  assertCommitScope,
  assertCommitTargetsCommitted,
  commitBaseRevision,
  UncommittedChangesError,
  commitTargetPaths,
  isExecBranchMergedIntoCurrent,
  recordRootNewFilesHandoff,
  REGISTER_NEW_FILE_DIR_PREFIXES,
  repoRelative,
  stabilizeCommitTargets,
  stageCommitTargets,
  worktreeStatusPaths,
  type WorktreeOpsContext,
} from "./worktree-ops.js";
import {
  appendGitFailureLog,
  appendGitResultFailureLog,
  formatGitResultFailure,
  gitOutput,
  gitResult,
  listRegisteredWorktrees,
  summarizeGitHookFailure,
  type ExecWorktree,
  type ProductWorktree,
} from "./worktree.js";
import { appendRecordLog } from "../shared/record-paths.js";
import { resolveRepoQualifiedRef } from "../shared/specdojo-config.js";
import {
  assertNoLeftoverStagedChanges,
  leftoverStagedChanges,
  suspendStagedChanges,
} from "./merge-staged-changes.js";
import {
  PROJECT_REPO_NAME,
  branchExists,
  dirtyPaths,
  gitText,
  isProductExcludedPath,
  mergeInProgress,
  zeroSeparated,
} from "./repo-integration-git.js";
import { lefthookExcludeEnvironment, type ProductCommitHooks } from "./commit-hook-skips.js";
import { commitScopeViolation, recordCommitScopeBlock } from "./protection-handoff.js";

export { PROJECT_REPO_NAME } from "./repo-integration-git.js";

// PJR-0WAA: 1 つのタスクがプロジェクトリポジトリと宣言済みのプロダクトリポジトリ（`repos`）を
// 変更する場合の統合段。commit 対象の算出と commit はリポジトリごとに行い、統合の前に全リポジトリ
// で merge 可否を確かめる。統合は宣言順にプロダクト、最後にプロジェクトの順で行い、リポジトリ別の
// 状態を pipeline state（`stages.integrate.repos`）へ記録する。再開では統合済みのリポジトリを
// Git の状態から判定して飛ばし、失敗した位置から続ける。`repos` を持たない project では、
// プロジェクト側の手順だけを従来どおりの順で実行する。

// ── commit 対象の算出と commit ─────────────────────────────────────────────

/**
 * Split `targets` of the task by product repository: `<repo>:<path>` values whose prefix is a
 * product of the task become repository-relative paths. Doc ids and invalid values are ignored
 * (the project side and the config validation handle them).
 */
export function productTargetPaths(
  targets: readonly string[],
  products: readonly Pick<ProductWorktree, "name">[],
): Map<string, string[]> {
  const byRepo = new Map<string, string[]>();
  for (const target of targets) {
    let ref: ReturnType<typeof resolveRepoQualifiedRef>;
    try {
      ref = resolveRepoQualifiedRef(target, products);
    } catch {
      continue;
    }
    if (ref.kind !== "repo" || ref.path === ".") continue;
    byRepo.set(ref.repo, [...(byRepo.get(ref.repo) ?? []), ref.path]);
  }
  return byRepo;
}

// 実行の記録はプロジェクトリポジトリに置くため、プロダクトで同じ形のパスのファイルは成果物として扱う。
function productStatusPaths(productPath: string): string[] {
  return worktreeStatusPaths(productPath, undefined, { includeRunLogs: true }).filter(
    (path) => !isProductExcludedPath(path),
  );
}

export type ProductCommitPartition = { targets: string[]; outOfScope: string[] };

/**
 * Commit targets of a product worktree. Changes and deletions of files tracked at HEAD are always
 * committed. A new file is committed only under the known deliverable directories, a top-level
 * directory tracked at HEAD, or a path named by the task's `<repo>:<path>` targets, so scratch
 * files the agent left at the repository root are not committed (same policy as register tasks).
 */
export function partitionProductCommitTargets(
  product: Pick<ProductWorktree, "path">,
  targetPaths: readonly string[] = [],
): ProductCommitPartition {
  const candidates = productStatusPaths(product.path);
  if (candidates.length === 0) return { targets: [], outOfScope: [] };
  const tracked = new Set(
    zeroSeparated(product.path, [
      "ls-tree",
      "-r",
      "--name-only",
      "--full-tree",
      "-z",
      "HEAD",
      "--",
      ...candidates,
    ]),
  );
  const allowedPrefixes = [
    ...REGISTER_NEW_FILE_DIR_PREFIXES,
    ...zeroSeparated(product.path, ["ls-tree", "-d", "--name-only", "-z", "HEAD"]).map(
      (dir) => `${dir}/`,
    ),
    ...targetPaths.map((path) => `${path}/`),
  ];
  const allowedFiles = new Set(targetPaths);
  const targets: string[] = [];
  const outOfScope: string[] = [];
  for (const path of candidates) {
    const isTopLevel = !path.includes("/");
    const allowed =
      tracked.has(path) ||
      allowedFiles.has(path) ||
      isTopLevel ||
      allowedPrefixes.some((prefix) => path.startsWith(prefix));
    (allowed ? targets : outOfScope).push(path);
  }
  return { targets, outOfScope };
}

export type ProductCommitOutcome = {
  repo: string;
  targets: string[];
  outOfScope: string[];
  committed: boolean;
  rootNewFiles: string[];
};

// partitionProductCommitTargets が範囲外としたパスは、HEAD に無い新規ファイルだけ。
// 追跡済みファイルも含む未 commit 差分全体には、この説明を付けない。
function productNewDirectoryGuidance(repo: string, outOfScope: readonly string[]): string {
  if (outOfScope.length === 0) return "";
  const directories = [...new Set(outOfScope.map((path) => `${repo}:${path.split("/")[0]}/`))];
  return execTranslator(execOutputLocale())("protection.productNewDirectories", {
    directories: directories.join(", "),
  });
}

// commit-msg hook だけを流し、文が拒まれれば出力を、通れば null を返す（PJR-SQKP）。git は失敗した
// hook の名前を出さないため、題名が原因の失敗を pre-commit などの失敗と分けるのに使う。文は、git が
// commit のときに置くのと同じファイルで渡す。`git hook run` の無い Git（2.36 より前）ではどの文も
// 拒まれた扱いになり、呼び出し側は commit をやり直さない。
function commitMessageRejection(
  repoPath: string,
  message: string,
  environment: Readonly<Record<string, string>> | undefined,
): string | null {
  const file = resolve(
    repoPath,
    gitOutput(repoPath, ["rev-parse", "--git-path", "COMMIT_EDITMSG"]).trim(),
  );
  writeFileSync(file, `${message}\n`, "utf8");
  const result = gitResult(
    repoPath,
    ["hook", "run", "--ignore-missing", "commit-msg", "--", file],
    undefined,
    environment,
  );
  if (result.status === 0) return null;
  return [gitText(result.stdout), gitText(result.stderr)].filter(Boolean).join("\n");
}

/** Commit the commit targets of one product worktree onto its exec branch. */
export function commitProductWorktree(
  product: ProductWorktree,
  params: {
    // 履歴を読んで組み立てる場合があるため、実際に commit するときだけ評価する関数でも受ける。
    message: string | (() => string);
    // commit-msg hook が message を拒み、この文なら通すときに 1 度だけ使う（PJR-SQKP）。
    fallbackMessage?: () => string;
    targetPaths?: readonly string[];
    failureLogPath?: string;
    // 流し直さない hook（PJR-C7XK）。commit の直前の内容で判断するため関数で受ける。
    resolveHooks?: () => ProductCommitHooks;
  },
): ProductCommitOutcome {
  const targetPaths = params.targetPaths ?? [];
  // PJR-WNF1: 先のリポジトリの commit の hook を待つ間に変わった設定も見つける。
  assertGitConfigUnchangedSinceRunStart([{ name: product.name, root: product.path }], "commit");
  const { targets, outOfScope } = partitionProductCommitTargets(product, targetPaths);
  const tracked = new Set(
    zeroSeparated(product.path, [
      "ls-tree",
      "-r",
      "--name-only",
      "--full-tree",
      "-z",
      "HEAD",
      "--",
      ...targets,
    ]),
  );
  const rootNewFiles = targets.filter((path) => !path.includes("/") && !tracked.has(path));
  if (targets.length === 0) {
    return { repo: product.name, targets, outOfScope, committed: false, rootNewFiles: [] };
  }
  stageCommitTargets(product.path, targets, { includeRunLogs: true });
  const pathspecs = literalPathspecs(targets);
  const stagedArgs = ["diff", "--cached", "--quiet", "--", ...pathspecs];
  const staged = gitResult(product.path, stagedArgs);
  if (staged.status === 0) {
    return { repo: product.name, targets, outOfScope, committed: false, rootNewFiles: [] };
  }
  if (staged.status !== 1) {
    appendGitResultFailureLog(
      params.failureLogPath,
      `${product.name}: git diff staged-change inspection`,
      staged,
    );
    throw new Error(
      `${product.name}: failed to inspect staged changes in ${product.path}: ` +
        formatGitResultFailure(stagedArgs, staged),
    );
  }
  const baseCommit = commitBaseRevision(product.path);
  const hooks = params.resolveHooks?.();
  if (hooks?.skipped.length) {
    process.stdout.write(
      `${product.name}: commit hooks skipped (covered by passed parent validations): ` +
        `${hooks.skipped.join(", ")}\n`,
    );
  }
  if (hooks?.kept.length) {
    process.stdout.write(
      `${product.name}: commit hooks kept (content differs from what the parent validations ` +
        `checked): ${hooks.kept.join(", ")}\n`,
    );
  }
  const message = typeof params.message === "function" ? params.message() : params.message;
  const hookEnvironment = lefthookExcludeEnvironment(hooks?.skipped ?? []);
  const commitWith = (text: string): ReturnType<typeof gitResult> => {
    const result = gitResult(
      product.path,
      ["commit", "-m", text, "--", ...pathspecs],
      undefined,
      hookEnvironment,
    );
    if (result.status !== 0) {
      appendGitFailureLog(params.failureLogPath, [
        `=== ${new Date().toISOString()} ${product.name}: git commit ===`,
        `exit: ${result.status ?? "unknown"}`,
        "--- stdout ---",
        gitText(result.stdout),
        "--- stderr ---",
        gitText(result.stderr),
        "",
      ]);
    }
    return result;
  };
  let commit = commitWith(message);
  const fallback = commit.status === 0 ? undefined : params.fallbackMessage?.();
  if (fallback !== undefined && fallback !== message) {
    const rejection = commitMessageRejection(product.path, message, hookEnvironment);
    if (
      rejection !== null &&
      commitMessageRejection(product.path, fallback, hookEnvironment) === null
    ) {
      const note =
        `${product.name}: commit subject fallback: the commit-msg hook rejected the reported ` +
        `subject (${summarizeGitHookFailure(rejection)}); used the item title instead`;
      process.stdout.write(`  [integrate] ${note}\n`);
      appendGitFailureLog(params.failureLogPath, [
        `=== ${new Date().toISOString()} product commit message ===`,
        note,
        "",
      ]);
      commit = commitWith(fallback);
    }
  }
  if (commit.status !== 0) {
    // hook が失敗すると stage が残る。範囲を限った reset で後続の検査を誤らせない。
    gitResult(product.path, ["reset", "--quiet", "--", ...pathspecs]);
    const output = [gitText(commit.stdout), gitText(commit.stderr)].filter(Boolean).join("\n");
    throw new Error(`${product.name}: commit failed: ${summarizeGitHookFailure(output)}`);
  }
  stabilizeCommitTargets(
    product.path,
    () => partitionProductCommitTargets(product, targetPaths).targets,
    undefined,
    params.failureLogPath,
  );
  // PJR-6HDC: hook が変更を戻すと commit は成功しても対象が入らない。success にせず止める。
  assertCommitTargetsCommitted(product.path, baseCommit, targets, {
    repo: product.name,
    failureLogPath: params.failureLogPath,
  });
  return { repo: product.name, targets, outOfScope, committed: true, rootNewFiles };
}

/**
 * Commit every product worktree of the task (declaration order). Out-of-scope files stay in the
 * worktree and are reported to stdout and `scopeLogPath`; the pre-integration check then blocks
 * the integration so they are never discarded with the worktree.
 */
export function commitProductWorktrees(params: {
  worktree: ExecWorktree;
  message: string | ((product: ProductWorktree) => string);
  /** Used once when the commit-msg hook rejects `message` but accepts this one (PJR-SQKP). */
  fallbackMessage?: (product: ProductWorktree) => string;
  targets?: readonly string[];
  scopeLogPath?: string;
  failureLogPath?: string;
  resultPath?: string;
  resolveHooks?: (product: ProductWorktree) => ProductCommitHooks;
}): ProductCommitOutcome[] {
  const { message, fallbackMessage, resolveHooks } = params;
  const products = params.worktree.repos ?? [];
  if (products.length === 0) return [];
  const targetPaths = productTargetPaths(params.targets ?? [], products);
  const outcomes: ProductCommitOutcome[] = [];
  for (const product of products) {
    if (!existsSync(product.path)) continue;
    const outcome = commitProductWorktree(product, {
      message: typeof message === "function" ? () => message(product) : message,
      ...(fallbackMessage ? { fallbackMessage: () => fallbackMessage(product) } : {}),
      targetPaths: targetPaths.get(product.name),
      failureLogPath: params.failureLogPath,
      ...(resolveHooks ? { resolveHooks: () => resolveHooks(product) } : {}),
    });
    if (outcome.targets.length > 0) {
      process.stdout.write(
        `commit-targets (${product.name}):\n${outcome.targets
          .map((path) => `  ${product.name}:${path}`)
          .join("\n")}\n`,
      );
    }
    if (outcome.committed && outcome.rootNewFiles.length > 0) {
      const rootNewWarning =
        `${execTranslator(execOutputLocale())("result.rootNewFiles")}:\n` +
        `${outcome.rootNewFiles.map((path) => `  ${product.name}:${path}`).join("\n")}\n`;
      process.stdout.write(rootNewWarning);
      if (params.scopeLogPath) {
        appendRecordLog(params.scopeLogPath, rootNewWarning);
      }
    }
    if (outcome.outOfScope.length > 0) {
      const warning =
        `commit-scope: skipped non-target changes (left in worktree):\n` +
        `${outcome.outOfScope.map((path) => `  ${product.name}:${path}`).join("\n")}\n` +
        `${productNewDirectoryGuidance(product.name, outcome.outOfScope)}\n`;
      process.stdout.write(warning);
      if (params.scopeLogPath) {
        appendRecordLog(params.scopeLogPath, warning);
      }
    }
    outcomes.push(outcome);
  }
  const outOfScope = outcomes.flatMap((outcome) =>
    outcome.outOfScope.map((path) => `${outcome.repo}:${path}`),
  );
  if (outOfScope.length > 0) {
    const guidance = outcomes
      .map((outcome) => productNewDirectoryGuidance(outcome.repo, outcome.outOfScope))
      .filter(Boolean)
      .join(" ");
    const reason = `${commitScopeViolation(outOfScope)}; ${guidance}`;
    process.stderr.write(`${reason}\n`);
    recordCommitScopeBlock({
      resultPath: params.resultPath,
      paths: outOfScope,
      reason,
      nextAction: guidance,
    });
  }
  const allProductRootNewFiles = outcomes
    .filter((outcome) => outcome.committed)
    .flatMap((outcome) => outcome.rootNewFiles.map((path) => `${outcome.repo}:${path}`));
  if (params.resultPath && allProductRootNewFiles.length > 0) {
    recordRootNewFilesHandoff(params.resultPath, allProductRootNewFiles);
  }
  return outcomes;
}

// ── 統合状態の判定 ─────────────────────────────────────────────────────────

/**
 * - merged: the exec branch was merged into the integration target (its tip is an ancestor of the
 *   target but not on the target's first-parent line, since the runner merges with a merge commit)
 * - unchanged: the exec branch has no commits of its own (its tip is on the first-parent line)
 * - pending: the exec branch has commits that are not in the integration target
 * For ff, the recorded starting commit distinguishes unchanged from integrated work.
 */
export type ProductMergeState = "merged" | "unchanged" | "pending";

export function productMergeState(product: ProductWorktree): ProductMergeState {
  const target = productIntegrationTarget(product);
  const tip = gitResult(product.repoRoot, ["rev-parse", "--verify", `${product.branch}^{commit}`]);
  if (tip.status !== 0) return "pending";
  const ancestor = gitResult(product.repoRoot, [
    "merge-base",
    "--is-ancestor",
    product.branch,
    target,
  ]);
  if (ancestor.status !== 0) return "pending";
  if (product.integrationStrategy === "ff") {
    const record = productBranchRecord(product.repoRoot, product.branch);
    if (record?.startCommit)
      return record.startCommit === gitText(tip.stdout).trim() ? "unchanged" : "merged";
  }
  const firstParent = gitOutput(product.repoRoot, ["rev-list", "--first-parent", target])
    .split("\n")
    .map((line) => line.trim());
  return firstParent.includes(gitText(tip.stdout).trim()) ? "unchanged" : "merged";
}

// Reflog subjects of the ways a branch comes to point at a commit made elsewhere: its creation, a
// rename, a reset and a fast-forward. Every other entry records a commit made on the branch.
const TIP_MADE_ELSEWHERE = /^(?:(?:branch|reset):|(?:merge|pull|fetch)\b.*: fast-forward)/iu;

/**
 * Whether a commit made on the exec branch ever entered the integration target, judged by Git
 * alone. A run that stopped right after the merge keeps `pending` in its record, and the next
 * resume then fast-forwards the exec branch to the target, which makes `productMergeState` see it
 * as unchanged. The earlier tips in the reflog of the exec branch still show the merge.
 *
 * Tips the branch only took over (its start, a fast-forward to the target) are not work of the run.
 * They leave the first-parent line of the target when the target is fast-forwarded to another
 * branch that had merged it, and must not count as integrated then (PJR-4C46).
 */
export function productWasIntegrated(product: ProductWorktree): boolean {
  const target = productIntegrationTarget(product);
  const reflog = gitResult(product.repoRoot, [
    "log",
    "--walk-reflogs",
    "--format=%H%x00%gs",
    `refs/heads/${product.branch}`,
    "--",
  ]);
  const entries = reflog.status === 0 ? gitText(reflog.stdout).split("\n").filter(Boolean) : [];
  if (entries.length === 0) return tipWasIntegratedWithoutReflog(product);
  const ownTips = new Set(
    entries
      .map((line) => line.split("\0"))
      .filter(([, subject = ""]) => !TIP_MADE_ELSEWHERE.test(subject))
      .map(([oid = ""]) => oid),
  );
  return [...ownTips].some(
    (tip) => gitResult(product.repoRoot, ["merge-base", "--is-ancestor", tip, target]).status === 0,
  );
}

// reflog の無いリポジトリでは今の先端しか見られない。先端が作成時の起点のままなら、統合先の
// first-parent から外れていても run の作業ではない。
function tipWasIntegratedWithoutReflog(product: ProductWorktree): boolean {
  if (productMergeState(product) !== "merged") return false;
  const start = productBranchRecord(product.repoRoot, product.branch)?.startCommit;
  return start !== gitOutput(product.repoRoot, ["rev-parse", product.branch]).trim();
}

// ── 事前検査 ───────────────────────────────────────────────────────────────

export type RepoIntegrationBlocker = { repo: string; message: string };

export type MergeTreeResult =
  | { kind: "clean"; tree: string }
  | { kind: "conflicts"; paths: string[] }
  | { kind: "error"; detail: string };

// 衝突で止まったときに、解く場所と続け方を理由へ足す（PJR-J834）。
export function conflictResumeGuidance(target: string, worktreePath: string): string {
  return (
    `to continue, merge ${target} into the exec branch in ${worktreePath}, resolve the ` +
    `conflicts, commit, and resume the run`
  );
}

// 作業ツリーを変えずに merge の結果を求める（git 2.38 以降の `merge-tree --write-tree`）。
export function mergeTree(repoRoot: string, target: string, branch: string): MergeTreeResult {
  const result = gitResult(repoRoot, [
    "merge-tree",
    "--write-tree",
    "--name-only",
    "--no-messages",
    target,
    branch,
  ]);
  const lines = gitText(result.stdout)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (result.status === 0 && lines[0]) return { kind: "clean", tree: lines[0] };
  if (result.status === 1) return { kind: "conflicts", paths: [...new Set(lines.slice(1))] };
  const detail = gitText(result.stderr).trim() || `exit ${result.status ?? "unknown"}`;
  return { kind: "error", detail };
}

function mergeChangedPaths(repoRoot: string, target: string, branch: string): Set<string> {
  return new Set(
    zeroSeparated(repoRoot, ["diff", "--no-renames", "--name-only", "-z", `${target}...${branch}`]),
  );
}

// 統合先ブランチを checkout している worktree（主 checkout を含む）。無ければ undefined。
function checkoutOfBranch(repoRoot: string, branch: string): string | undefined {
  return listRegisteredWorktrees(repoRoot).find((worktree) => worktree.branch === branch)?.path;
}

/**
 * Reasons why a product repository cannot be integrated. Checked for every repository before any
 * of them is merged, so a failure found here leaves every repository unintegrated.
 */
export function productMergeBlockers(product: ProductWorktree): RepoIntegrationBlocker[] {
  const block = (message: string): RepoIntegrationBlocker => ({ repo: product.name, message });
  if (!existsSync(product.repoRoot)) {
    return [block(`Product repository does not exist: ${product.repoRoot} (check repos[].path)`)];
  }
  if (!existsSync(product.path)) return [block(`worktree is missing: ${product.path}`)];
  const blockers: RepoIntegrationBlocker[] = [];
  const leftover = productStatusPaths(product.path);
  if (leftover.length > 0) {
    const guidance = productNewDirectoryGuidance(
      product.name,
      partitionProductCommitTargets(product).outOfScope,
    );
    blockers.push(
      block(
        `uncommitted changes outside the commit scope: ` +
          leftover.map((path) => `${product.name}:${path}`).join(", ") +
          (guidance ? `; ${guidance}` : ""),
      ),
    );
  }
  // Product-side review owns mergeability and the integration target's checkout.
  // The exec worktree must still be clean before its project-side result is accepted.
  if (product.integrationStrategy === "branch-only") return blockers;
  const target = productIntegrationTarget(product);
  if (target === "HEAD" || !branchExists(product.repoRoot, target)) {
    blockers.push(
      block(
        `integration branch ${target === "HEAD" ? "(detached HEAD)" : target} is not a local ` +
          `branch; ` +
          (target === "HEAD"
            ? `set repos[].integration_branch or exec run --integration-branch`
            : `restore the branch before resuming (a run keeps the target it started with), or ` +
              `set another repos[].integration_branch and start a new run`),
      ),
    );
    return blockers;
  }
  if (target === product.branch) {
    blockers.push(block(`integration branch must differ from the exec branch ${product.branch}`));
    return blockers;
  }
  if (productMergeState(product) !== "pending") return blockers;

  const checkout = checkoutOfBranch(product.repoRoot, target);
  const guidance = checkout && leftoverStagedChanges(checkout);
  if (guidance) return [...blockers, block(guidance)];

  if (
    product.integrationStrategy === "ff" &&
    gitResult(product.repoRoot, ["merge-base", "--is-ancestor", target, product.branch]).status !==
      0
  ) {
    blockers.push(
      block(
        `cannot fast-forward ${target} to ${product.branch}: histories have diverged; no rebase or merge is performed`,
      ),
    );
    return blockers;
  }

  const merged = mergeTree(product.repoRoot, target, product.branch);
  if (merged.kind === "conflicts") {
    blockers.push(
      block(
        `merge conflicts with ${target}: ${merged.paths.join(", ")}; ` +
          conflictResumeGuidance(target, product.path),
      ),
    );
  } else if (merged.kind === "error") {
    blockers.push(block(`cannot check the merge into ${target}: ${merged.detail}`));
  }
  if (checkout) {
    if (mergeInProgress(checkout)) {
      blockers.push(block(`a merge is in progress in ${checkout}`));
    } else {
      const changed = mergeChangedPaths(product.repoRoot, target, product.branch);
      const overlap = [...dirtyPaths(checkout)].filter((path) => changed.has(path));
      if (overlap.length > 0) {
        blockers.push(
          block(`uncommitted changes in ${checkout} overlap merge paths: ${overlap.join(", ")}`),
        );
      }
    }
  }
  return blockers;
}

/**
 * Reasons why the project exec branch cannot be merged into the branch checked out at the project
 * root. Conflicts on `ownedPaths` (the item's own bookkeeping) are resolved by the merge itself and
 * root working copies of `releasePaths` are released right before the merge, so neither blocks.
 */
export function projectMergeBlockers(params: {
  context: WorktreeOpsContext;
  worktree: ExecWorktree;
  taskId: string;
  releasePaths?: readonly string[];
  ownedPaths?: readonly string[];
}): RepoIntegrationBlocker[] {
  const { context, worktree } = params;
  const repoRoot = context.repoRoot;
  const block = (message: string): RepoIntegrationBlocker => ({ repo: PROJECT_REPO_NAME, message });
  try {
    assertCommitScope(context, worktree, params.taskId);
  } catch (error) {
    if (error instanceof UncommittedChangesError) return [block(error.message)];
    throw error;
  }
  if (isExecBranchMergedIntoCurrent({ context, worktree })) return [];
  const target = gitText(gitResult(repoRoot, ["branch", "--show-current"]).stdout).trim();
  if (!target) return [block("detached HEAD is not supported as the integration target")];
  if (target === worktree.branch) {
    return [block(`merge must run from a branch other than ${worktree.branch}`)];
  }
  const guidance = leftoverStagedChanges(repoRoot);
  if (guidance) return [block(guidance)];
  if (mergeInProgress(repoRoot)) return [block(`a merge is in progress in ${repoRoot}`)];

  const blockers: RepoIntegrationBlocker[] = [];
  const uncommitted = commitTargetPaths(context, worktree, params.taskId);
  if (uncommitted.length > 0) {
    blockers.push(block(`uncommitted commit-target changes: ${uncommitted.join(", ")}`));
  }
  const toRelative = (paths: readonly string[] | undefined): Set<string> =>
    new Set((paths ?? []).map((path) => repoRelative(repoRoot, resolve(path))));
  const owned = toRelative(params.ownedPaths);
  const released = toRelative(params.releasePaths);
  const merged = mergeTree(repoRoot, "HEAD", worktree.branch);
  if (merged.kind === "conflicts") {
    const unexpected = merged.paths.filter((path) => !owned.has(path));
    if (unexpected.length > 0) {
      blockers.push(
        block(
          `merge conflicts with ${target}: ${unexpected.join(", ")}; ` +
            conflictResumeGuidance(target, worktree.path),
        ),
      );
    }
  } else if (merged.kind === "error") {
    blockers.push(block(`cannot check the merge into ${target}: ${merged.detail}`));
  }
  const changed = mergeChangedPaths(repoRoot, "HEAD", worktree.branch);
  const overlap = [...dirtyPaths(repoRoot)].filter(
    (path) => changed.has(path) && !released.has(path),
  );
  if (overlap.length > 0) {
    blockers.push(block(`uncommitted changes at root overlap merge paths: ${overlap.join(", ")}`));
  }
  return blockers;
}

// ── プロダクトの merge ─────────────────────────────────────────────────────

/**
 * Integrate the product branch and return the resulting tip. The ff strategy only advances the
 * target to the product tip, without creating a commit. For merge, when the target is checked out,
 * `git merge --no-ff` updates that working tree; a failed merge is aborted. Otherwise the merge
 * commit is written with `merge-tree` / `commit-tree` and the branch is moved with a
 * compare-and-swap `update-ref`, so a concurrent update of the target is never overwritten.
 */
export async function mergeProductIntoTarget(params: {
  product: ProductWorktree;
  message: string;
  failureLogPath?: string;
}): Promise<string> {
  const { product } = params;
  // PJR-WNF1: 統合先は同じ共有の設定を読むため、作業ツリーの読み取りと比べれば足りる。
  assertGitConfigUnchangedSinceRunStart(
    [{ name: product.name, root: product.path }],
    "integration",
  );
  const checkout = checkoutOfBranch(product.repoRoot, productIntegrationTarget(product));
  if (!checkout) return mergeProductIntoTargetUnlocked(params);
  assertNoLeftoverStagedChanges(checkout);
  const changed = mergeChangedPaths(
    product.repoRoot,
    productIntegrationTarget(product),
    product.branch,
  );
  const overlap = [...dirtyPaths(checkout)].filter((path) => changed.has(path));
  if (overlap.length)
    throw new Error(`uncommitted changes overlap merge paths: ${overlap.join(", ")}`);
  const restoreStaged = suspendStagedChanges(checkout);
  try {
    return await mergeProductIntoTargetUnlocked(params);
  } finally {
    restoreStaged();
  }
}

async function mergeProductIntoTargetUnlocked(params: {
  product: ProductWorktree;
  message: string;
  failureLogPath?: string;
}): Promise<string> {
  const { product, message } = params;
  const target = productIntegrationTarget(product);
  const checkout = checkoutOfBranch(product.repoRoot, target);
  const header = `=== ${new Date().toISOString()} ${product.name}: merge ${product.branch} into ${target} ===`;
  if (product.integrationStrategy === "ff") {
    const parent = gitOutput(product.repoRoot, ["rev-parse", `refs/heads/${target}`]).trim();
    const tip = gitOutput(product.repoRoot, ["rev-parse", `${product.branch}^{commit}`]).trim();
    if (gitResult(product.repoRoot, ["merge-base", "--is-ancestor", parent, tip]).status !== 0) {
      throw new Error(
        `cannot fast-forward ${target} to ${product.branch}: histories have diverged; no rebase or merge is performed`,
      );
    }
    const result = checkout
      ? await timeWorktreeOperation("product-merge", () =>
          gitResultAsync(checkout, ["merge", "--ff-only", tip]),
        )
      : gitResult(product.repoRoot, [
          "update-ref",
          "-m",
          `exec: fast-forward ${product.branch}`,
          `refs/heads/${target}`,
          tip,
          parent,
        ]);
    if (result.status !== 0) {
      const detail = gitText(result.stderr).trim() || gitText(result.stdout).trim();
      appendGitFailureLog(params.failureLogPath, [header, `fast-forward failed: ${detail}`, ""]);
      throw new Error(`cannot fast-forward ${target} to ${product.branch}: ${detail}`);
    }
    return tip;
  }
  if (checkout) {
    const result = await timeWorktreeOperation("product-merge", () =>
      gitResultAsync(checkout, ["merge", "--no-ff", "-m", message, product.branch]),
    );
    if (result.status === 0) return gitOutput(checkout, ["rev-parse", "HEAD"]).trim();
    const output = [gitText(result.stdout), gitText(result.stderr)].filter(Boolean).join("\n");
    const abort = mergeInProgress(checkout) ? abortMerge(checkout) : undefined;
    appendGitFailureLog(params.failureLogPath, [
      header,
      `git -C ${checkout} merge --no-ff ${product.branch}`,
      `exit: ${result.status ?? "unknown"}`,
      "--- stdout ---",
      gitText(result.stdout),
      "--- stderr ---",
      gitText(result.stderr),
      "--- merge --abort ---",
      abort ? `exit: ${abort.status ?? "unknown"}` : "not required",
      "",
    ]);
    const summary = summarizeGitHookFailure(output);
    if (abort && abort.status !== 0) {
      throw new Error(
        `git merge into ${target} failed: ${summary}; automatic git merge --abort failed; ` +
          `run git merge --abort manually in ${checkout} before continuing`,
      );
    }
    throw new Error(`git merge into ${target} failed: ${summary}`);
  }

  const merged = mergeTree(product.repoRoot, target, product.branch);
  if (merged.kind !== "clean") {
    const detail =
      merged.kind === "conflicts" ? `conflicts: ${merged.paths.join(", ")}` : merged.detail;
    appendGitFailureLog(params.failureLogPath, [header, `merge-tree: ${detail}`, ""]);
    throw new Error(`merge into ${target} failed: ${detail}`);
  }
  const parent = gitOutput(product.repoRoot, ["rev-parse", `refs/heads/${target}`]).trim();
  const tip = gitOutput(product.repoRoot, ["rev-parse", `${product.branch}^{commit}`]).trim();
  const commit = createIntegrationCommit(product.repoRoot, {
    tree: merged.tree,
    parents: [parent, tip],
    message,
  });
  const update = gitResult(product.repoRoot, [
    "update-ref",
    "-m",
    `exec: merge ${product.branch}`,
    `refs/heads/${target}`,
    commit,
    parent,
  ]);
  if (update.status !== 0) {
    const detail = gitText(update.stderr).trim() || `exit ${update.status ?? "unknown"}`;
    appendGitFailureLog(params.failureLogPath, [header, `update-ref: ${detail}`, ""]);
    throw new Error(`failed to update ${target}: ${detail}`);
  }
  return commit;
}

export {
  syncTaskWorktreesWithIntegrationTargets,
  syncWorktreeWithIntegrationTarget,
} from "./repo-integration-sync.js";
export type {
  IntegrationConflictResolver,
  IntegrationTargetSync,
  IntegrationTargetSyncStatus,
  UncommittedChangeResolver,
} from "./repo-integration-sync.js";

// ── 統合段 ─────────────────────────────────────────────────────────────────

export type RepoIntegrationRecorder = (
  repo: string,
  patch: Partial<PipelineRepoIntegrationState>,
) => void;

/** Integration failure that names the integrated and the remaining repositories. */
export class RepoIntegrationError extends Error {
  readonly repo: string;
  readonly integrated: readonly string[];
  readonly pending: readonly string[];

  constructor(params: {
    repo: string;
    cause: string;
    integrated: readonly string[];
    pending: readonly string[];
  }) {
    super(
      `${params.repo}: ${params.cause}; integrated repositories: ` +
        `${params.integrated.length > 0 ? params.integrated.join(", ") : "none"}; ` +
        `not integrated: ${params.pending.join(", ")}`,
    );
    this.name = "RepoIntegrationError";
    this.repo = params.repo;
    this.integrated = params.integrated;
    this.pending = params.pending;
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// 同じ process で並行するタスクの統合を 1 件ずつに保つ（PJR-P8SX）。統合の commit を非同期に
// したため、同期だったことで暗黙に保たれていた直列が崩れ、`checkProject` から `mergeProject`
// までの間や、統合の前後の HEAD の取得の間に、別タスクの merge が入りうる。
let taskIntegrationQueue: Promise<void> = Promise.resolve();

export async function withTaskIntegrationLock<T>(work: () => Promise<T>): Promise<T> {
  const previous = taskIntegrationQueue;
  let release: () => void = () => undefined;
  taskIntegrationQueue = new Promise<void>((resolveRelease) => {
    release = resolveRelease;
  });
  await previous;
  try {
    return await work();
  } finally {
    release();
  }
}

/**
 * Integrate a task. Without product worktrees this runs `beforeProjectMerge` and `mergeProject`
 * only (the single-repository sequence, unchanged). With product worktrees:
 *
 * 1. check every product that still has commits to integrate and the project (`checkProject`); if
 *    any repository cannot be integrated, nothing is merged
 * 2. process products in declaration order: retain branch-only exec branches, otherwise merge,
 *    skipping those already merged (resume)
 * 3. run `beforeProjectMerge` (record and commit the project-side state) and `mergeProject`
 *
 * Each repository's state is passed to `record`. The project is recorded as merged before
 * `beforeProjectMerge` commits the state, because its merge commit contains the state itself;
 * a failure overwrites the record with `failed`. Failures are thrown as RepoIntegrationError.
 */
export async function integrateTaskRepositories(params: {
  worktree: ExecWorktree;
  mergeMessage: string;
  // プロダクト側の merge commit の message。省略時は `mergeMessage`。プロジェクト側の記帳
  // （遷移・executor など）をプロダクトの履歴へ複製しないために分ける（PJR-30SW）。
  productMergeMessage?: string | ((product: ProductWorktree) => string);
  checkProject: () => RepoIntegrationBlocker[];
  // 統合の commit の hook が event loop を止めないよう、非同期の処理を渡せる（PJR-P8SX）。
  beforeProjectMerge: () => void | Promise<void>;
  mergeProject: () => void | Promise<void>;
  record?: RepoIntegrationRecorder;
  failureLogPath?: string;
  // 同じプロジェクトの並行タスクがプロダクトの統合先を同時に更新しないよう、プロジェクトの
  // merge と同じ scheduler lock で直列化する（schedule path）。
  lockPath?: string;
}): Promise<void> {
  const products = params.worktree.repos ?? [];
  // PJR-WNF1: 統合の前の検査（`git status` など）より先に、全リポジトリの設定を比べ直す。
  assertTaskGitConfigUnchanged(params.worktree, "integration");
  if (products.length === 0) {
    await params.beforeProjectMerge();
    await params.mergeProject();
    return;
  }
  const record: RepoIntegrationRecorder = params.record ?? (() => undefined);
  const order = [...products.map((product) => product.name), PROJECT_REPO_NAME];
  const done = new Set<string>();
  // 処理済み（merge 済み、変更なし、または branch-only の保持）のリポジトリ。
  const integratedLabels = (): string[] => order.filter((name) => done.has(name));
  const pendingNames = (): string[] => order.filter((name) => !done.has(name));
  const fail = (repo: string, cause: string): RepoIntegrationError => {
    record(repo, { status: "failed", error: cause });
    return new RepoIntegrationError({
      repo,
      cause,
      integrated: integratedLabels(),
      pending: pendingNames(),
    });
  };

  const states = new Map<string, ProductMergeState>();
  for (const product of products) {
    if (product.integrationStrategy === "branch-only") {
      states.set(product.name, "pending");
      continue;
    }
    const state = productMergeState(product);
    states.set(product.name, state);
    if (state === "pending") continue;
    done.add(product.name);
    process.stdout.write(
      `  [integrate] ${product.name}: ${state === "merged" ? "already merged" : "no changes"}; skipped\n`,
    );
  }

  // `checkProject` は project worktree の未 commit 対象も検査する。state を先に書くと、その
  // runner-owned 変更自体を未 commit と誤認するため、全 repository の検査後に初期状態を記録する。
  const recordInitialStates = (): void => {
    for (const product of products) {
      const status = states.get(product.name) ?? "pending";
      record(
        product.name,
        status === "pending" ? { status, commit: null, merged_at: null } : { status },
      );
    }
    record(PROJECT_REPO_NAME, { status: "pending", commit: null, merged_at: null });
  };

  // 1. 事前検査。どれか 1 つでも統合できなければ、どのリポジトリも統合しない。
  const blockers = [...products.flatMap(productMergeBlockers), ...params.checkProject()];
  if (blockers.length > 0) {
    recordInitialStates();
    const failedRepos = [...new Set(blockers.map((blocker) => blocker.repo))];
    for (const repo of failedRepos) {
      const messages = blockers.filter((blocker) => blocker.repo === repo);
      record(repo, { status: "failed", error: messages.map((item) => item.message).join("; ") });
    }
    for (const name of pendingNames()) {
      if (!failedRepos.includes(name)) record(name, { status: "pending" });
    }
    throw new RepoIntegrationError({
      repo: failedRepos.join(", "),
      cause:
        `pre-integration check failed (no repository was integrated in this attempt): ` +
        blockers.map((blocker) => `${blocker.repo}: ${blocker.message}`).join("; "),
      integrated: integratedLabels(),
      pending: pendingNames(),
    });
  }
  recordInitialStates();

  // 2. 宣言順にプロダクトを統合する。
  for (const product of products) {
    if (states.get(product.name) !== "pending") continue;
    if (product.integrationStrategy === "branch-only") {
      done.add(product.name);
      record(product.name, { status: "branch-only", commit: null, merged_at: null });
      process.stdout.write(
        `  [integrate] ${product.name}: not merged; retained exec branch ${product.branch}\n`,
      );
      continue;
    }
    let lock: SchedulerLock | undefined;
    let commit: string;
    try {
      if (params.lockPath) {
        lock = await acquireSchedulerLockAsync(params.lockPath, {
          actor: `worktree-merge:${product.name}`,
          ...integrationLockTiming(),
        });
      }
      commit = await mergeProductIntoTarget({
        product,
        message:
          typeof params.productMergeMessage === "function"
            ? params.productMergeMessage(product)
            : (params.productMergeMessage ?? params.mergeMessage),
        failureLogPath: params.failureLogPath,
      });
    } catch (error) {
      throw fail(product.name, errorMessage(error));
    } finally {
      if (lock) releaseSchedulerLock(lock);
    }
    done.add(product.name);
    record(product.name, { status: "merged", commit, merged_at: new Date().toISOString() });
    process.stdout.write(
      `  [integrate] ${product.name}: merged ${product.branch} into ` +
        `${productIntegrationTarget(product)} (${commit.slice(0, 12)})\n`,
    );
  }

  // 3. 最後にプロジェクトを統合する。
  record(PROJECT_REPO_NAME, {
    status: "merged",
    commit: null,
    merged_at: new Date().toISOString(),
  });
  try {
    await params.beforeProjectMerge();
    await params.mergeProject();
  } catch (error) {
    throw fail(PROJECT_REPO_NAME, errorMessage(error));
  }
  done.add(PROJECT_REPO_NAME);
}
