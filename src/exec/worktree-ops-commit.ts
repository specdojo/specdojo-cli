import { isLocalExecutionRecord } from "../shared/local-execution-records.js";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
  gitResultAsync,
  literalPathspecs,
  repoRelative,
  stageCommitTargets,
  worktreeStatusPaths as statusPaths,
  type GitCommandOutcome,
} from "../shared/git.js";
import {
  DEFAULT_MARKDOWNLINT_CONFIG,
  hasMarkdownlintConfig,
} from "../shared/markdownlint-config.js";
import { isBundledPackagePath, specdojoPackageRootDir } from "../shared/package-paths.js";
import { binShimName, platformSpawn, platformSpawnOptions } from "../shared/platform-spawn.js";
import { maskPrivateRepoText } from "../shared/private-repos.js";
import { appendRecordLog } from "../shared/record-paths.js";
import { load } from "../shared/yaml.js";
import {
  agentProtectedConfigPaths,
  agentProtectedConfigViolation,
  qualifiedRepoPaths,
  type AgentRepoPathChanges,
} from "./agent-protected-config.js";
import { assertGitConfigUnchangedSinceRunStart } from "./agent-git-state.js";
import { readSpecdojoNamespace } from "../docs/frontmatter-namespace.js";
import {
  deliverableDocPath,
  deliverableDocPathByDocId,
  parsePlanTaskIdentity,
  targetReferenceDirsForApproach,
} from "./plans.js";
import { execMessagePattern, execOutputLocale, execTranslator } from "./messages/index.js";
import {
  commitScopeViolation,
  HANDOFF_SECTION_HEADING,
  PROTECTION_HANDOFF_MARKER,
  readyPromotionViolation,
  recordCommitScopeBlock,
  recordProtectedConfigBlockAcrossRepos,
  recordReadyPromotionBlock,
  writtenHandoffText,
} from "./protection-handoff.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { parseResultTaskIdentity } from "./results.js";
import {
  isOtherRunRecord,
  isPlanOrResultRecord,
  isRunRecordPath,
  recordPathForRead,
  recordStem,
  runRecordPrefixes,
  taskRecordPrefixes,
} from "./run-records.js";
import { lefthookExcludeEnvironment } from "./commit-hook-skips.js";
import { stripTerminalControlSequences } from "./shared.js";
import { assertNoPrivateRepoContent } from "./private-repo-gate.js";
import { assertNoPendingProductChanges, productIntegrationTarget } from "./task-repos.js";
import {
  appendGitFailureLog,
  appendGitResultFailureLog,
  formatGitResultFailure,
  gitEnvironment,
  gitOutput,
  gitResult,
  summarizeGitHookFailure,
  type ExecWorktree,
} from "./worktree.js";
export {
  repoRelative,
  selectStageablePaths,
  stageCommitTargets,
  unstageCommitTargets,
  worktreeStatusPaths,
} from "../shared/git.js";

const MAX_COMMIT_STABILIZATION_ATTEMPTS = 3;

// Minimal context shared by worktree operations. Structurally compatible with the
// ProjectContext used by the CLI commands and the resolved paths used by exec run.
export type WorktreeOpsContext = {
  repoRoot: string;
  schedulePath: string;
  executionPath: string;
  // 成果物カタログのルート。commit 許可リストで、doc-index 未登録の新規成果物の
  // 宣言パスを解決するために使う（省略時は catalog フォールバックなし）。
  catalogPath?: string;
};

export function currentBranch(repoRoot: string): string {
  const branch = gitOutput(repoRoot, ["branch", "--show-current"]).trim();
  if (!branch) throw new Error("Detached HEAD is not supported for exec worktree commands.");
  return branch;
}

export function taskPaths(
  context: WorktreeOpsContext,
  taskId: string,
  worktreePath = context.repoRoot,
): {
  planRel: string;
  resultRel: string;
  executionRel: string;
} {
  const executionRel = repoRelative(context.repoRoot, context.executionPath);
  const executionPath = resolve(worktreePath, executionRel);
  return {
    executionRel,
    planRel: repoRelative(worktreePath, recordPathForRead(executionPath, "plan", taskId)),
    resultRel: repoRelative(worktreePath, recordPathForRead(executionPath, "result", taskId)),
  };
}

export function isCommitTargetPath(
  path: string,
  executionRel: string,
  resultRel: string,
  allowedPlanRel?: string,
  currentRunPrefixes: readonly string[] = [],
): boolean {
  const normalized = path.replaceAll("\\", "/");
  if (isLocalExecutionRecord(normalized, executionRel)) return false;
  if (normalized === resultRel) return true;
  if (allowedPlanRel && normalized === allowedPlanRel) return true;
  if (isRebuiltOrRootOwnedPath(normalized, executionRel)) return false;
  if (normalized === "tmp" || normalized.startsWith("tmp/")) return false;
  if (isPlanOrResultRecord(normalized)) return false;
  if (
    isOtherRunRecord(normalized, resultRel) &&
    !currentRunPrefixes.some((prefix) => normalized.startsWith(prefix))
  )
    return false;
  return true;
}

// commit せずに worktree ごと消してよいパス。作り直せる生成物と、root 側が正本の記録に限る。
// doc-index は root と worktree の双方で再生成され、commit-target に含めると merge 時の
// overlap ガードで衝突する。
export function isRebuiltOrRootOwnedPath(path: string, executionRel: string): boolean {
  const normalized = path.replaceAll("\\", "/");
  return (
    normalized === ".specdojo/doc-index.json" ||
    isLocalExecutionRecord(normalized, executionRel) ||
    normalized.startsWith(`${executionRel}/exec/events/`) ||
    normalized.startsWith(`${executionRel}/generated/`)
  );
}

// Commit run records only from the run containing the selected result.
function currentRunPrefixes(
  context: WorktreeOpsContext,
  worktree: ExecWorktree,
  taskId: string,
  resultRel: string,
): string[] {
  const { executionRel, planRel } = taskPaths(context, taskId, worktree.path);
  const plan = readWorktreeHeadFile(worktree.path, planRel);
  const recordTaskId = (plan ? parsePlanTaskIdentity(plan)?.taskId : undefined) ?? taskId;
  return runRecordPrefixes(executionRel, recordTaskId, recordStem(resultRel));
}

// Reads a deliverable's frontmatter `status`. Markdown deliverables carry it in the
// leading `---` frontmatter block; yaml/json deliverables carry it as a top-level field.
// Returns undefined when absent or unparsable (treated as "not ready").
export function deliverableStatus(content: string, relPath: string): string | undefined {
  const isMarkdown = /\.md$/i.test(relPath);
  let source = content;
  if (isMarkdown) {
    const fm = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!fm) return undefined;
    source = fm[1];
  }
  let parsed: unknown;
  try {
    parsed = load(source);
  } catch {
    return undefined;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
  // Markdown deliverables carry status in the `specdojo:` namespace; yaml/json data
  // files carry it as a top-level field.
  const container = isMarkdown
    ? (parsed as Record<string, unknown>).specdojo
    : (parsed as Record<string, unknown>);
  if (!container || typeof container !== "object" || Array.isArray(container)) return undefined;
  const status = (container as Record<string, unknown>).status;
  return typeof status === "string" ? status : undefined;
}

// Project deliverables and kata documents live under docs/. Other trees may contain
// copies or test data with the same frontmatter and are not human approval targets.
export function isAgentReadyPromotion(relPath: string, current: string, base?: string): boolean {
  if (!relPath.replaceAll("\\", "/").startsWith("docs/")) return false;
  return (
    deliverableStatus(current, relPath) === "ready" &&
    (base === undefined || deliverableStatus(base, relPath) !== "ready")
  );
}

// Promotion of a deliverable's frontmatter status to "ready" is a human-only gate.
// Agents commit their changes through commitWorktreeChanges, so reject (block) any run
// that transitions a deliverable to "ready" here; humans promote out-of-band via a direct
// edit and git commit, which never passes through this path.
function assertNoAgentReadyPromotion(
  context: WorktreeOpsContext,
  worktree: ExecWorktree,
  taskId: string,
  paths: string[],
  dryRun = false,
): void {
  const { planRel, resultRel } = taskPaths(context, taskId, worktree.path);
  const resultContent = readWorktreeHeadFile(worktree.path, resultRel);
  if (resultContent && parseResultTaskIdentity(resultContent)?.execution === "human") {
    return;
  }
  const promoted = readyPromotedPaths(
    worktree.path,
    paths.filter((relPath) => relPath !== resultRel && relPath !== planRel),
  );
  if (promoted.length > 0) {
    const reason = readyPromotionViolation(promoted);
    process.stderr.write(`blocked: ${reason}\n`);
    if (!dryRun) {
      recordReadyPromotionBlock({
        resultPath: resolve(worktree.path, resultRel),
        paths: promoted,
        reason,
      });
    }
    throw new Error(reason);
  }
}

/**
 * Paths under `docs/` whose working-tree `status` is "ready" while `HEAD` has another status or
 * no such file. Shared by the commit of a worktree and the commit of an in-place register run.
 */
export function readyPromotedPaths(root: string, paths: readonly string[]): string[] {
  const promoted: string[] = [];
  for (const relPath of paths) {
    if (!relPath.replaceAll("\\", "/").startsWith("docs/")) continue;
    const absPath = resolve(root, relPath);
    if (!isRegularFile(absPath)) continue; // deletion is not a promotion
    const content = readFileSync(absPath, "utf8");
    if (deliverableStatus(content, relPath) !== "ready") continue;
    const base = gitResult(root, ["show", `HEAD:${relPath}`]);
    const baseContent =
      base.status === 0 && typeof base.stdout === "string" ? base.stdout : undefined;
    if (isAgentReadyPromotion(relPath, content, baseContent)) promoted.push(relPath);
  }
  return promoted;
}

function isRegularFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

function isHumanWorktreeExecution(
  context: WorktreeOpsContext,
  worktree: ExecWorktree,
  taskId: string,
): boolean {
  const { resultRel } = taskPaths(context, taskId, worktree.path);
  const resultContent = readWorktreeHeadFile(worktree.path, resultRel);
  return !!resultContent && parseResultTaskIdentity(resultContent)?.execution === "human";
}

// worktree の未 commit 差分に加え、agent が provider 側の git 制約を回避して直接
// commit した差分も検査する。human execution と通常の人間 / orchestrator commit は
// agent 統合経路ではないため、このガードの対象外。
function assertNoAgentProtectedConfigChanges(
  context: WorktreeOpsContext,
  worktree: ExecWorktree,
  taskId: string,
): void {
  if (isHumanWorktreeExecution(context, worktree, taskId)) return;

  const { resultRel } = taskPaths(context, taskId, worktree.path);
  const rootHead = gitOutput(context.repoRoot, ["rev-parse", "HEAD"]).trim();
  const compareBase = gitOutput(worktree.path, ["merge-base", "HEAD", rootHead]).trim();
  const committed = zeroSeparatedPaths(worktree.path, [
    "diff",
    "--no-renames",
    "--name-only",
    "-z",
    `${compareBase}..HEAD`,
  ]);
  const protectedPaths = agentProtectedConfigPaths(worktree.path, [
    ...statusPaths(worktree.path),
    ...committed,
  ]);
  const changes: AgentRepoPathChanges[] = [
    ...(protectedPaths.length > 0
      ? [{ repo: { root: worktree.path }, paths: protectedPaths }]
      : []),
    ...productProtectedConfigChanges(worktree),
  ];
  if (changes.length > 0) {
    const reason = agentProtectedConfigViolation(qualifiedRepoPaths(changes));
    // commit 前の再検査でも、対象と提案差分を result の申し送りへ残してから block する。
    recordProtectedConfigBlockAcrossRepos({
      resultPath: resolve(worktree.path, resultRel),
      changes,
      reason,
    });
    throw new Error(reason);
  }
}

// プロダクト worktree の未 commit 差分と、統合先から進んだ exec branch の commit を保護パスで検査する。
function productProtectedConfigChanges(worktree: ExecWorktree): AgentRepoPathChanges[] {
  return (worktree.repos ?? []).flatMap((product) => {
    if (!existsSync(product.path)) return [];
    const target = productIntegrationTarget(product);
    const base = gitResult(product.path, ["merge-base", "HEAD", target]);
    const compareBase = typeof base.stdout === "string" ? base.stdout.trim() : "";
    const committed =
      base.status === 0 && compareBase
        ? zeroSeparatedPaths(product.path, [
            "diff",
            "--no-renames",
            "--name-only",
            "-z",
            `${compareBase}..HEAD`,
          ])
        : [];
    const paths = agentProtectedConfigPaths(product.path, [
      ...statusPaths(product.path),
      ...committed,
    ]);
    return paths.length > 0 ? [{ repo: { name: product.name, root: product.path }, paths }] : [];
  });
}

const DOC_INDEX_REL = ".specdojo/doc-index.json";

// worktree の HEAD（CLI が checkpoint した版）からファイル内容を読む。
// agent は working tree を書き換えられるが HEAD は書き換えられないため、
// ここから読む情報はプロンプトインジェクションに対して改ざん耐性がある。
function readWorktreeHeadFile(worktreePath: string, relPath: string): string | undefined {
  const result = gitResult(worktreePath, ["show", `HEAD:${relPath}`]);
  return result.status === 0 && typeof result.stdout === "string" ? result.stdout : undefined;
}

// HEAD の doc-index から doc id → repo 相対パスを引く。"path:line" 形式は path 部を使う。
function headDocIndexLookup(worktreePath: string): (id: string) => string | undefined {
  const content = readWorktreeHeadFile(worktreePath, DOC_INDEX_REL);
  let entries: Record<string, unknown> = {};
  if (content) {
    try {
      const parsed: unknown = JSON.parse(content);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const candidate = (parsed as Record<string, unknown>).entries;
        if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) {
          entries = candidate as Record<string, unknown>;
        }
      }
    } catch {
      // 壊れた index は「引けない」として扱い、catalog フォールバックに委ねる。
    }
  }
  return (id: string) => {
    const value = entries[id];
    if (typeof value !== "string") return undefined;
    const match = value.match(/^(.+):\d+$/);
    return match ? match[1] : value;
  };
}

function isForeignNamespaceId(target: string, projectId: string | undefined): boolean {
  return target.includes(":") && !(projectId && target.startsWith(`${projectId}:`));
}

// HEAD の文書の frontmatter（specdojo: 名前空間）の id。agent の working tree 改変で
// 別の文書を target に見せかけられないよう、checkpoint 済みの版から読む。
function headDocumentId(worktreePath: string, relPath: string): string | undefined {
  const content = readWorktreeHeadFile(worktreePath, relPath);
  if (!content) return undefined;
  try {
    const id = readSpecdojoNamespace(content).id;
    return typeof id === "string" ? id.trim() : undefined;
  } catch {
    // frontmatter の壊れた文書は照合対象にしない。
    return undefined;
  }
}

// commit を許可する範囲。mode 別の許可リスト（review は result のみ、edit は result と
// 対象成果物、maintenance / bootstrap 系 approach は参考資料ディレクトリも追加）。
export type CommitScope = {
  mode: "edit" | "review";
  allowedFiles: string[];
  // 末尾 "/" 付きの repo 相対ディレクトリ prefix
  allowedDirPrefixes: string[];
};

// agent は HEAD の plan、human は HEAD の result frontmatter から commit 許可リストを
// 導出する。いずれも task 識別を復元できない場合は null を返し、呼び出し側は従来の
// 除外リスト方式へフォールバックする。checkpoint 済みの HEAD を読むため、agent の
// working tree 改変からは影響を受けない。
export function resolveCommitScope(
  context: WorktreeOpsContext,
  worktree: ExecWorktree,
  taskId: string,
  options: { allowEditedPlan?: boolean } = {},
): { scope: CommitScope | null; unresolvedTargets: string[] } {
  const { executionRel, planRel, resultRel } = taskPaths(context, taskId, worktree.path);
  const resultContent = readWorktreeHeadFile(worktree.path, resultRel);
  const resultIdentity = resultContent ? parseResultTaskIdentity(resultContent) : null;
  const planContent = readWorktreeHeadFile(worktree.path, planRel);
  const planIdentity = planContent ? parsePlanTaskIdentity(planContent) : null;
  // 旧版で生成済みの human plan が残っていても、明示された execution を優先して
  // result の targets を正本に切り替える。
  const identity = resultIdentity?.execution === "human" ? resultIdentity : planIdentity;
  if (!identity) return { scope: null, unresolvedTargets: [] };

  if (identity.mode === "review") {
    return {
      scope: {
        mode: "review",
        allowedFiles: [resultRel, ...(options.allowEditedPlan ? [planRel] : [])],
        allowedDirPrefixes: taskRecordPrefixes(executionRel, taskId),
      },
      unresolvedTargets: [],
    };
  }

  // register 由来のタスクは許可リスト方式ではなく、作業ツリー差分による commit を使う。
  // 個票が targets を宣言している場合でも、commit scope は従来どおり除外リスト方式へ
  // フォールバックする（target coverage 検証は evidence 側で行い、ここでは使わない）。
  if (identity.origin === "register") return { scope: null, unresolvedTargets: [] };

  // schedule 由来の edit タスクは targets から commit 許可リストを導出する。targets が
  // 無いと許可リストが result 1 件へ縮退し、成果物の変更が commit されないまま worktree に
  // 残る。静かに縮退させず、ここで失敗させる。
  if ((identity.targets ?? []).length === 0) {
    throw new Error(
      `commit-scope: no targets in plan/result frontmatter for edit task ${taskId}. ` +
        `Schedule-originated edit tasks must declare targets; ` +
        `register-originated tasks must declare "origin: register".`,
    );
  }

  const allowedFiles = new Set<string>([resultRel, ...(options.allowEditedPlan ? [planRel] : [])]);
  const unresolvedTargets: string[] = [];
  const lookup = headDocIndexLookup(worktree.path);
  for (const target of identity.targets ?? []) {
    // `<repo>:<path>` はプロダクトリポジトリの対象で、プロダクト側の commit 対象に入る
    // （exec-repo-integration）。プロジェクト側の doc id としては解決しない。
    if (isProductRepoTarget(worktree, target)) continue;
    const fromIndex = lookup(target);
    if (fromIndex) {
      if (isProductRepoTarget(worktree, fromIndex)) continue;
      if (
        fromIndex.replaceAll("\\", "/").startsWith("node_modules/") ||
        isBundledPackagePath(worktree.path, fromIndex)
      ) {
        unresolvedTargets.push(target);
        continue;
      }
      allowedFiles.add(fromIndex);
      continue;
    }
    // doc-index 未登録（未作成の新規成果物など）は catalog が宣言するパスへ解決する。
    const localId =
      identity.projectId && target.startsWith(`${identity.projectId}:`)
        ? target.slice(identity.projectId.length + 1)
        : target;
    const fromCatalog = context.catalogPath
      ? deliverableDocPath(context.catalogPath, localId)
      : undefined;
    if (fromCatalog) {
      allowedFiles.add(fromCatalog);
      continue;
    }
    // project 以外の名前空間の id（kata ドメインの specdojo:<name>-sample など）は、catalog の
    // 成果物の文書 id と HEAD の frontmatter で照合する。catalog に無い型の文書は解決しない。
    const fromCatalogDocId =
      context.catalogPath && isForeignNamespaceId(target, identity.projectId)
        ? deliverableDocPathByDocId(context.catalogPath, target, (path) =>
            headDocumentId(worktree.path, path),
          )
        : undefined;
    if (fromCatalogDocId) {
      allowedFiles.add(fromCatalogDocId);
      continue;
    }
    unresolvedTargets.push(target);
  }
  const allowedDirPrefixes = targetReferenceDirsForApproach(identity.approach).map(
    (dir) => `${dir}/`,
  );
  // Pipeline evidence is runner-owned and stored per task/run. It must be committed together with
  // the eventual reporter-generated result so the structured executor record survives worktree
  // removal. Legacy tasks create no files under this prefix, so their commit scope is unchanged.
  allowedDirPrefixes.push(...taskRecordPrefixes(executionRel, taskId));
  return {
    scope: { mode: "edit", allowedFiles: [...allowedFiles], allowedDirPrefixes },
    unresolvedTargets,
  };
}

// checkpoint 済みの HEAD の plan（human は result）frontmatter の targets。agent の working tree
// 改変の影響を受けない。プロダクトリポジトリの commit 対象（`<repo>:<path>`）の導出に使う。
export function taskTargetsAtHead(
  context: WorktreeOpsContext,
  worktree: ExecWorktree,
  taskId: string,
): string[] {
  const { planRel, resultRel } = taskPaths(context, taskId, worktree.path);
  const resultContent = readWorktreeHeadFile(worktree.path, resultRel);
  const resultIdentity = resultContent ? parseResultTaskIdentity(resultContent) : null;
  const rawTargets =
    resultIdentity?.execution === "human"
      ? (resultIdentity.targets ?? [])
      : (() => {
          const planContent = readWorktreeHeadFile(worktree.path, planRel);
          return (planContent ? parsePlanTaskIdentity(planContent) : null)?.targets ?? [];
        })();
  if ((worktree.repos ?? []).length === 0) return rawTargets;
  const lookup = headDocIndexLookup(worktree.path);
  return rawTargets.map((target) => {
    if (isProductRepoTarget(worktree, target)) return target;
    const indexed = lookup(target);
    return indexed && isProductRepoTarget(worktree, indexed) ? indexed : target;
  });
}

// `<repo>:<path>` 形式で、接頭辞がタスクのプロダクト worktree のリポジトリ名である値。
function isProductRepoTarget(worktree: Pick<ExecWorktree, "repos">, target: string): boolean {
  const separator = target.indexOf(":");
  if (separator <= 0) return false;
  const prefix = target.slice(0, separator);
  return (worktree.repos ?? []).some((product) => product.name === prefix);
}

// register 由来のタスクで新規ファイルの作成を許す既知の成果物ディレクトリ。HEAD に追跡
// ファイルを持つ最上位ディレクトリもこれに加える（利用プロジェクト固有の構成に追従するため）。
export const REGISTER_NEW_FILE_DIR_PREFIXES: readonly string[] = [
  "docs/",
  "src/",
  "tests/",
  "tools/",
  "scripts/",
  "packages/",
];

// register 由来のタスクは作業ツリー差分を commit するため、agent が作業用に作った一時ファイル
// （リポジトリ直下の modify.py、patch.js など）まで commit 対象に入る。HEAD に存在しない新規
// ファイルは、既知の成果物ディレクトリ・HEAD の追跡済み最上位ディレクトリ・result・task の
// evidence 配下・個票 targets から解決したパスに限り、それ以外を commit 範囲外とする。
// 既存ファイルの変更と削除は従来どおり除外リスト方式で判定する。
function registerNewFileIsAllowed(
  worktree: ExecWorktree,
  context: WorktreeOpsContext,
  taskId: string,
): (path: string) => boolean {
  const { executionRel, planRel, resultRel } = taskPaths(context, taskId, worktree.path);
  const planContent = readWorktreeHeadFile(worktree.path, planRel);
  const targets = (planContent ? parsePlanTaskIdentity(planContent) : null)?.targets ?? [];
  return registerNewFilePolicy(worktree, { executionRel, resultRel, taskId, targets });
}

// worktree の commit と in-place の commit の前の確かめが共有する、新規ファイルの判定。
function registerNewFilePolicy(
  worktree: Pick<ExecWorktree, "path" | "repos">,
  task: { executionRel: string; resultRel?: string; taskId: string; targets: readonly string[] },
): (path: string) => boolean {
  const topLevelDirs = zeroSeparatedPaths(worktree.path, [
    "ls-tree",
    "-d",
    "--name-only",
    "-z",
    "HEAD",
  ]).map((dir) => `${dir}/`);
  const allowedDirPrefixes = [
    ...REGISTER_NEW_FILE_DIR_PREFIXES,
    ...topLevelDirs,
    ...taskRecordPrefixes(task.executionRel, task.taskId),
  ];
  const lookup = headDocIndexLookup(worktree.path);
  const allowedFiles = new Set<string>(task.resultRel ? [task.resultRel] : []);
  for (const target of task.targets) {
    const resolved = lookup(target);
    if (
      resolved &&
      !isProductRepoTarget(worktree, resolved) &&
      !resolved.replaceAll("\\", "/").startsWith("node_modules/") &&
      !isBundledPackagePath(worktree.path, resolved)
    ) {
      allowedFiles.add(resolved);
    }
  }
  return (path: string) =>
    !path.includes("/") ||
    allowedFiles.has(path) ||
    allowedDirPrefixes.some((prefix) => path.startsWith(prefix));
}

/**
 * Of the changes an agent made in an in-place register run, those the commit of a worktree stops
 * on: records of other runs, and new files outside the places a register task may add files to.
 * `paths` must not include what was dirty before the agent started or what the runner manages.
 * `targets` come from the register item held by the runner, not from the plan in the working
 * tree, which the agent can rewrite. Paths the worktree commit leaves out silently are not judged.
 */
export function inPlaceRegisterOutOfScope(params: {
  repoRoot: string;
  executionRel: string;
  resultRel: string;
  taskId: string;
  targets: readonly string[];
  paths: readonly string[];
}): string[] {
  const { repoRoot, executionRel, resultRel } = params;
  const runPrefix = `${dirname(resultRel).replaceAll("\\", "/")}/`;
  const judged = params.paths.filter(
    (path) =>
      path !== "tmp" &&
      !path.startsWith("tmp/") &&
      !path.startsWith(runPrefix) &&
      !isRebuiltOrRootOwnedPath(path, executionRel),
  );
  const tracked = pathsTrackedAtHead(repoRoot, judged);
  const isAllowedNewFile = registerNewFilePolicy({ path: repoRoot }, params);
  return judged.filter(
    (path) =>
      isRunRecordPath(path) ||
      isPlanOrResultRecord(path) ||
      (!tracked.has(path) && !isAllowedNewFile(path)),
  );
}

/** What a job runs: a command, or an agent task in edit or review mode. */
export type JobOutputKind = "command" | "edit" | "review";

/**
 * Of the changes a worktree job run left for the runner to commit, those outside its commit scope.
 * `paths` must not include the local execution records, which never enter a commit. The judgement
 * is the one of a register task (new files only in the places `registerNewFilePolicy` allows),
 * with what a job adds to it:
 *
 * - `command` and `edit`: a new file may also be under the execution records and under the places
 *   the job declares in `task.paths`. Changes to tracked files are not judged.
 * - `edit`: a record of another run is outside the scope, as in a register task. A command starts
 *   runs of its own, so their records are its output.
 * - `review`: only the records of the run are inside the scope.
 *
 * `declaredPaths` and `targets` come from the job definition the runner read before the run, not
 * from the run record in the working tree, which the job can rewrite. A `<repo>:<path>` entry
 * names a product repository and allows nothing here.
 */
export function jobOutputOutOfScope(params: {
  worktreePath: string;
  executionRel: string;
  runId: string;
  kind: JobOutputKind;
  declaredPaths: readonly string[];
  targets: readonly string[];
  paths: readonly string[];
}): string[] {
  const { worktreePath, executionRel, kind } = params;
  const judged = params.paths.filter(
    (path) =>
      path !== "tmp" && !path.startsWith("tmp/") && !isRebuiltOrRootOwnedPath(path, executionRel),
  );
  if (kind === "review") {
    const allowed = taskRecordPrefixes(executionRel, params.runId);
    return judged.filter((path) => !allowed.some((prefix) => path.startsWith(prefix)));
  }
  const declared = params.declaredPaths
    .filter((path) => !/^[^/]+:/.test(path))
    .map((path) =>
      path
        .replaceAll("\\", "/")
        .replace(/^(?:\.\/)+/, "")
        .replace(/\/+$/, ""),
    )
    .filter(Boolean);
  const isDeclared = (path: string) =>
    declared.some((entry) => entry === "." || path === entry || path.startsWith(`${entry}/`));
  const tracked = pathsTrackedAtHead(worktreePath, judged);
  const isAllowedByPolicy = registerNewFilePolicy(
    { path: worktreePath },
    { executionRel, taskId: params.runId, targets: params.targets },
  );
  return judged.filter(
    (path) =>
      (kind === "edit" && (isRunRecordPath(path) || isPlanOrResultRecord(path))) ||
      (!tracked.has(path) &&
        !isAllowedByPolicy(path) &&
        !path.startsWith(`${executionRel}/`) &&
        !isDeclared(path)),
  );
}

function pathsTrackedAtHead(worktreePath: string, paths: readonly string[]): Set<string> {
  if (paths.length === 0) return new Set();
  return new Set(
    zeroSeparatedPaths(worktreePath, [
      "ls-tree",
      "-r",
      "--name-only",
      "--full-tree",
      "-z",
      "HEAD",
      "--",
      ...paths,
    ]),
  );
}

function isRegisterOriginTask(
  context: WorktreeOpsContext,
  worktree: ExecWorktree,
  taskId: string,
): boolean {
  const planContent = readWorktreeHeadFile(
    worktree.path,
    taskPaths(context, taskId, worktree.path).planRel,
  );
  return (planContent ? parsePlanTaskIdentity(planContent) : null)?.origin === "register";
}

// worktree の変更を「commit するパス」「許可リスト外のため commit しないパス」に分ける。
// 除外リスト（isCommitTargetPath）は許可リストの内側でも引き続き適用する。
export function partitionCommitTargets(
  context: WorktreeOpsContext,
  worktree: ExecWorktree,
  taskId: string,
  options: { allowEditedPlan?: boolean } = {},
): { targets: string[]; outOfScope: string[]; unresolvedTargets: string[] } {
  const { executionRel, planRel, resultRel } = taskPaths(context, taskId, worktree.path);
  const allowedPlanRel = options.allowEditedPlan ? planRel : undefined;
  const runPrefixes = currentRunPrefixes(context, worktree, taskId, resultRel);
  const changes = statusPaths(worktree.path);
  const candidates = changes.filter((path) =>
    isCommitTargetPath(path, executionRel, resultRel, allowedPlanRel, runPrefixes),
  );
  // Do not silently discard run records or legacy exec/plans|results records via the
  // exclusion filter: report them using the same stdout/integrate.log warning as other
  // changes outside the commit scope. The current task's own plan keeps its existing
  // handling (allowEditedPlan or the runs/ rule), so it is not reported here.
  const excludedRecords = changes.filter(
    (path) =>
      !candidates.includes(path) &&
      !isLocalExecutionRecord(path, executionRel) &&
      (isRunRecordPath(path) || (isPlanOrResultRecord(path) && path !== planRel)),
  );
  const { scope, unresolvedTargets } = resolveCommitScope(context, worktree, taskId, options);
  if (!scope) {
    // 人間の作業は agent の一時ファイル対策の対象外とし、従来どおり除外リスト方式で commit する。
    if (
      !isRegisterOriginTask(context, worktree, taskId) ||
      isHumanWorktreeExecution(context, worktree, taskId)
    ) {
      return { targets: candidates, outOfScope: excludedRecords, unresolvedTargets };
    }
    const tracked = pathsTrackedAtHead(worktree.path, candidates);
    const isAllowedNewFile = registerNewFileIsAllowed(worktree, context, taskId);
    const targets: string[] = [];
    const outOfScope: string[] = [...excludedRecords];
    for (const path of candidates) {
      const allowed =
        runPrefixes.some((prefix) => path.startsWith(prefix)) ||
        tracked.has(path) ||
        isAllowedNewFile(path);
      (allowed ? targets : outOfScope).push(path);
    }
    return { targets, outOfScope, unresolvedTargets };
  }

  const targets: string[] = [];
  const outOfScope: string[] = [...excludedRecords];
  for (const path of candidates) {
    const allowed =
      runPrefixes.some((prefix) => path.startsWith(prefix)) ||
      scope.allowedFiles.includes(path) ||
      scope.allowedDirPrefixes.some((prefix) => path.startsWith(prefix));
    (allowed ? targets : outOfScope).push(path);
  }
  return { targets, outOfScope, unresolvedTargets };
}

export function commitTargetPaths(
  context: WorktreeOpsContext,
  worktree: ExecWorktree,
  taskId: string,
  options: { allowEditedPlan?: boolean } = {},
): string[] {
  return partitionCommitTargets(context, worktree, taskId, options).targets;
}

export class UncommittedChangesError extends Error {
  constructor(
    readonly files: readonly string[],
    logPath: string,
  ) {
    // This message becomes the result's block_reason; retain every excluded path.
    super(`uncommitted=${files.length}; log=${logPath}; files=${files.join(", ")}`);
    this.name = "UncommittedChangesError";
  }
}

// Agent integration must retain every non-target change for review, regardless of origin.
// In particular, dropping an untracked move destination loses the deliverable.
export function assertCommitScope(
  context: WorktreeOpsContext,
  worktree: ExecWorktree,
  taskId: string,
  options: { allowEditedPlan?: boolean; scopeLogPath?: string; dryRun?: boolean } = {},
): void {
  // Human schedule tasks retain their explicit result-based selection behavior.
  if (
    isHumanWorktreeExecution(context, worktree, taskId) &&
    !isRegisterOriginTask(context, worktree, taskId)
  )
    return;
  const { outOfScope } = partitionCommitTargets(context, worktree, taskId, options);
  if (outOfScope.length === 0) return;
  const { resultRel } = taskPaths(context, taskId, worktree.path);
  const logPath =
    options.scopeLogPath ?? join(dirname(resolve(worktree.path, resultRel)), "integrate.log");
  const warning =
    `commit-scope: integration blocked; ${outOfScope.length} non-target changes (worktree kept):\n` +
    `${outOfScope.map((path) => `  ${path}`).join("\n")}\n`;
  process.stdout.write(warning);
  // 標準エラーと申し送りには、機構名・対象・理由を 1 行で示す。行の先頭は見張りが読む。
  const reason = commitScopeViolation(outOfScope);
  process.stderr.write(`${reason}\n`);
  if (!options.dryRun) {
    appendRecordLog(logPath, warning);
    recordCommitScopeBlock({
      resultPath: resolve(worktree.path, resultRel),
      paths: outOfScope,
      reason,
    });
  }
  throw new UncommittedChangesError(outOfScope, repoRelative(worktree.path, logPath));
}

/**
 * A human schedule task commits only its targets and does not stop on other changes, so removing
 * its worktree would silently delete them (PJR-CEG0). Files the tool rebuilds are not reported.
 */
export function assertNoHumanLeftovers(
  context: WorktreeOpsContext,
  worktree: ExecWorktree,
  taskId: string,
): void {
  if (
    !isHumanWorktreeExecution(context, worktree, taskId) ||
    isRegisterOriginTask(context, worktree, taskId)
  )
    return;
  const { executionRel } = taskPaths(context, taskId, worktree.path);
  const targets = new Set(partitionCommitTargets(context, worktree, taskId).targets);
  const leftovers = statusPaths(worktree.path).filter(
    (path) => !targets.has(path) && !isRebuiltOrRootOwnedPath(path, executionRel),
  );
  if (leftovers.length === 0) return;
  throw new Error(
    execTranslator(execOutputLocale())("worktree.humanLeftovers", {
      path: worktree.path,
      files: leftovers.map((path) => `  ${path}`).join("\n"),
    }),
  );
}

// markdownlint-cli の終了コード。1 だけが記法違反を表し、それ以外は実行環境の問題である。
const MARKDOWNLINT_EXIT_LINT_ERRORS = 1;

// worktree または SpecDojo package の node_modules から markdownlint-cli を探す。
// markdownlint-cli は devDependency のため、配布先の利用プロジェクトでは存在しないことがある。
function findMarkdownlintExecutable(worktreePath: string): string | undefined {
  const executableName = binShimName("markdownlint");
  const candidates = [
    join(worktreePath, "node_modules", ".bin", executableName),
    join(specdojoPackageRootDir(), "node_modules", ".bin", executableName),
  ];
  return candidates.find(existsSync);
}

// result は commit hook の Prettier 実行対象から除外するため（.prettierignore）、runner が
// commit 前に markdownlint を直接実行する。hook 由来の汎用的な git commit 失敗ではなく、
// result の記法違反として block 理由を残せるようにする。
// markdownlint-cli が見つからない環境では検査を省略し、hook 側の検査に委ねる。
// 行末の空白を除き、ファイル末尾を改行 1 つに揃える。強調記法など内容に関わる置換は行わない。
export function normalizeResultWhitespace(resultPath: string): void {
  const content = readFileSync(resultPath, "utf8");
  const normalized = content.replace(/[ \t]+$/gm, "").replace(/\n*$/, "\n");
  if (normalized !== content) writeFileSync(resultPath, normalized, "utf8");
}

export function assertResultMarkdownlint(
  context: WorktreeOpsContext,
  worktree: ExecWorktree,
  taskId: string,
): void {
  const { resultRel } = taskPaths(context, taskId, worktree.path);
  const resultPath = resolve(worktree.path, resultRel);
  if (!existsSync(resultPath)) {
    process.stdout.write(
      `result-markdownlint: result ${resultRel} not found; skipped pre-commit lint\n`,
    );
    return;
  }

  // reporter の出力に由来する行末の空白と末尾改行の不足は、内容に影響しない空白だけの違反
  // （MD009 / MD047）であり、以前は commit hook の Prettier が黙って整えていた。Prettier の
  // 対象外にした分をここで補い、記法違反として block するのは内容に関わる違反に限る。
  normalizeResultWhitespace(resultPath);

  const executable = findMarkdownlintExecutable(worktree.path);
  if (!executable) {
    process.stdout.write(
      `result-markdownlint: markdownlint-cli not found; skipped pre-commit lint of ${resultRel}\n`,
    );
    return;
  }

  // Only supply defaults when markdownlint-cli has no repository configuration.
  // --disable is followed by -- so the result path is not consumed as a rule name.
  const args = hasMarkdownlintConfig(worktree.path)
    ? [resultRel]
    : ["--disable", ...Object.keys(DEFAULT_MARKDOWNLINT_CONFIG), "--", resultRel];
  const invocation = platformSpawn(executable, args);
  const result = spawnSync(invocation.command, invocation.args, {
    cwd: worktree.path,
    ...platformSpawnOptions(invocation),
    encoding: "utf8",
    env: gitEnvironment(),
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (!result.error && result.status === 0) return;

  const output = stripTerminalControlSequences(
    [result.stdout, result.stderr, result.error?.message].filter(Boolean).join("\n"),
  )
    .trim()
    .replace(/\s+/g, " ");
  const detail = output ? output.slice(0, 1_000) : `exit ${result.status ?? "unknown"}`;
  if (!result.error && result.status === MARKDOWNLINT_EXIT_LINT_ERRORS) {
    throw new Error(`Result Markdown notation violation before commit: ${detail}`);
  }
  throw new Error(`Failed to run markdownlint on ${resultRel} before commit: ${detail}`);
}

// hook を走らせた commit の失敗を、秘匿済みの出力とともに run 単位のログへ残して投げる。
export function assertHookCommitSucceeded(
  commit: GitCommandOutcome,
  failureLogPath: string | undefined,
  label: string,
  errorPrefix: string,
): void {
  if (commit.status === 0) return;
  const output = [commit.stdout, commit.stderr]
    .filter((part): part is string => typeof part === "string" && part.length > 0)
    .join("\n");
  appendGitFailureLog(failureLogPath, [
    `=== ${new Date().toISOString()} ${label} ===`,
    `exit: ${commit.status ?? "unknown"}`,
    "--- stdout ---",
    typeof commit.stdout === "string" ? commit.stdout : "",
    "--- stderr ---",
    typeof commit.stderr === "string" ? commit.stderr : "",
    "",
  ]);
  // 要約は行をつなぐため、先に行ごとに省く。
  throw new Error(`${errorPrefix}: ${summarizeGitHookFailure(maskPrivateRepoText(output))}`);
}

// hook の後に残った commit 対象を stage し、amend すべき path を返す。収束していれば undefined。
function stageRemainingCommitTargets(
  repoRoot: string,
  listRemainingPaths: () => string[],
  failureLogPath: string | undefined,
): string[] | undefined {
  const paths = listRemainingPaths();
  if (paths.length === 0) return undefined;

  // 呼び出し元の一覧は、プロジェクトでは実行のログを除いてあり、プロダクトでは成果物として含む。
  stageCommitTargets(repoRoot, paths, { includeRunLogs: true });
  const stagedArgs = ["diff", "--cached", "--quiet", "--", ...literalPathspecs(paths)];
  const staged = gitResult(repoRoot, stagedArgs);
  if (staged.status === 0) {
    // pathspec commit は hook が再stageした内容を commit した後、元の index を復元して
    // HEAD と逆向きの差分を残す場合がある。この場合は add が index を HEAD へ揃えて
    // 差分を解消するため、再取得して消えていれば正常な収束として扱う。
    const remaining = listRemainingPaths();
    if (remaining.length === 0) return undefined;
    throw new Error(`Failed to stage post-hook commit-target changes: ${remaining.join(", ")}`);
  }
  if (staged.status !== 1) {
    appendGitResultFailureLog(failureLogPath, "git diff post-hook worktree inspection", staged);
    throw new Error(
      `Failed to inspect post-hook worktree changes: ${formatGitResultFailure(stagedArgs, staged)}`,
    );
  }
  return paths;
}

function amendArgs(paths: readonly string[]): string[] {
  return ["commit", "--amend", "--no-edit", "--", ...literalPathspecs(paths)];
}

function assertStabilized(listRemainingPaths: () => string[]): void {
  const dirty = listRemainingPaths();
  if (dirty.length > 0) {
    throw new Error(`Pre-commit hooks kept changing commit-target files: ${dirty.join(", ")}`);
  }
}

export function stabilizeCommitTargets(
  repoRoot: string,
  listRemainingPaths: () => string[],
  maxAttempts = MAX_COMMIT_STABILIZATION_ATTEMPTS,
  failureLogPath?: string,
): void {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const paths = stageRemainingCommitTargets(repoRoot, listRemainingPaths, failureLogPath);
    if (!paths) return;
    const commit = gitResult(repoRoot, amendArgs(paths));
    assertHookCommitSucceeded(
      commit,
      failureLogPath,
      "git commit --amend",
      "git commit --amend failed",
    );
  }
  assertStabilized(listRemainingPaths);
}

// stabilizeCommitTargets と同じ手順で、hook を走らせる amend だけを非同期に待つ（PJR-P8SX）。
export async function stabilizeCommitTargetsAsync(
  repoRoot: string,
  listRemainingPaths: () => string[],
  maxAttempts = MAX_COMMIT_STABILIZATION_ATTEMPTS,
  failureLogPath?: string,
): Promise<void> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const paths = stageRemainingCommitTargets(repoRoot, listRemainingPaths, failureLogPath);
    if (!paths) return;
    const commit = await gitResultAsync(repoRoot, amendArgs(paths));
    assertHookCommitSucceeded(
      commit,
      failureLogPath,
      "git commit --amend",
      "git commit --amend failed",
    );
  }
  assertStabilized(listRemainingPaths);
}

export function zeroSeparatedPaths(repoRoot: string, args: string[]): string[] {
  return gitOutput(repoRoot, args).split("\0").filter(Boolean);
}

// commit の前の HEAD。統合の commit に commit 対象が入ったかを後で比べる基準にする（PJR-6HDC）。
export function commitBaseRevision(repoRoot: string): string {
  return gitOutput(repoRoot, ["rev-parse", "--verify", "HEAD^{commit}"]).trim();
}

/**
 * commit-targets のうち、`baseCommit` から今の HEAD までの差分に現れないもの。commit の hook
 * （正本から写しを作り直す生成など）が変更を戻すと、commit は成功しても対象が入らない。
 */
export function commitTargetsMissingFromCommit(
  repoRoot: string,
  baseCommit: string,
  paths: readonly string[],
): string[] {
  if (paths.length === 0) return [];
  const committed = new Set(
    zeroSeparatedPaths(repoRoot, [
      "--literal-pathspecs",
      "diff",
      "--no-renames",
      "--name-only",
      "-z",
      baseCommit,
      "HEAD",
      "--",
      ...paths,
    ]),
  );
  return [...new Set(paths)].filter((path) => !committed.has(path));
}

/** commit-targets の一部または全部が統合の commit に入らなかったことを表す（PJR-6HDC）。 */
export class CommitTargetsMissingError extends Error {
  readonly files: readonly string[];
  readonly empty: boolean;

  constructor(params: { repo?: string; files: readonly string[]; empty: boolean }) {
    // This message becomes the result's block_reason; retain every missing path.
    const prefix = params.repo ? `${params.repo}: ` : "";
    super(
      `${prefix}${params.files.length} commit-target changes are not in the commit` +
        `${params.empty ? " (the commit is empty)" : ""}; files=${params.files.join(", ")}; ` +
        `likely reverted by a commit hook (e.g. a generator that rebuilds copies from their source); ` +
        `edit the source instead of the copy`,
    );
    this.name = "CommitTargetsMissingError";
    this.files = params.files;
    this.empty = params.empty;
  }
}

/** 統合の commit の後に、commit-targets がすべて `baseCommit` からの差分に入ったことを確かめる。 */
export function assertCommitTargetsCommitted(
  repoRoot: string,
  baseCommit: string,
  paths: readonly string[],
  options: { repo?: string; failureLogPath?: string } = {},
): void {
  const missing = commitTargetsMissingFromCommit(repoRoot, baseCommit, paths);
  if (missing.length === 0) return;
  const error = new CommitTargetsMissingError({
    repo: options.repo,
    files: missing,
    empty: missing.length === new Set(paths).size,
  });
  process.stdout.write(`commit-targets missing from the commit: ${error.message}\n`);
  appendGitFailureLog(options.failureLogPath, [
    `=== ${new Date().toISOString()} commit-targets missing from the commit ===`,
    `base: ${baseCommit}`,
    error.message,
    "",
  ]);
  throw error;
}

export function rootDirtyPaths(repoRoot: string): Set<string> {
  return new Set([
    ...zeroSeparatedPaths(repoRoot, ["diff", "--no-renames", "--name-only", "-z"]),
    ...zeroSeparatedPaths(repoRoot, ["diff", "--cached", "--no-renames", "--name-only", "-z"]),
    ...zeroSeparatedPaths(repoRoot, ["ls-files", "--others", "--exclude-standard", "-z"]),
  ]);
}

// result の行と見出しは書いたときの言語で残るため、どの言語でも探す。
const ROOT_NEW_FILES_LINE = new RegExp(
  `^[ \\t]*- +${execMessagePattern("result.rootNewFiles")}: *(.*)$`,
  "m",
);
const EMPTY_HANDOFF = new RegExp(`^(?:- )?${execMessagePattern("common.none")}$`);

export function applyRootNewFilesHandoff(
  content: string,
  files: readonly string[],
  locale?: OutputLocale,
): string {
  const t = execTranslator(locale);
  const lineFor = (paths: readonly string[]): string =>
    `- ${t("result.rootNewFiles")}: ${paths.map((path) => `\`${path}\``).join(", ")}`;
  const normalized = content.replace(/\r\n/g, "\n");
  const uniqueFiles = [...new Set(files)];
  if (uniqueFiles.length === 0) return normalized;

  const match = ROOT_NEW_FILES_LINE.exec(normalized);
  if (match) {
    const existingMatches = [...match[1].matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    const merged = [...new Set([...existingMatches, ...uniqueFiles])];
    return normalized.replace(match[0], () => lineFor(merged));
  }

  const handoffHeading = HANDOFF_SECTION_HEADING.exec(normalized);
  if (handoffHeading) {
    const start = handoffHeading.index + handoffHeading[0].length;
    const rest = normalized.slice(start);
    const nextHeading = /^##\s+/m.exec(rest);
    const end = nextHeading ? start + nextHeading.index : normalized.length;
    const sectionBody = normalized.slice(start, end);

    const newLine = lineFor(uniqueFiles);

    const markerIndex = sectionBody.indexOf(PROTECTION_HANDOFF_MARKER);
    const beforeMarker = markerIndex === -1 ? sectionBody : sectionBody.slice(0, markerIndex);
    const afterMarker = markerIndex === -1 ? "" : sectionBody.slice(markerIndex);

    const trimmedBefore = writtenHandoffText(beforeMarker);
    let updatedBefore: string;
    if (trimmedBefore === "" || EMPTY_HANDOFF.test(trimmedBefore)) {
      updatedBefore = newLine;
    } else {
      updatedBefore = `${trimmedBefore}\n${newLine}`;
    }

    const newSectionBody = afterMarker
      ? `\n\n${updatedBefore}\n\n${afterMarker}\n\n`
      : `\n\n${updatedBefore}\n\n`;

    const updated = `${normalized.slice(0, start)}${newSectionBody}${normalized.slice(end)}`;
    return updated.replace(/\n{3,}/g, "\n\n").replace(/\n*$/, "\n");
  }

  const numbers = [...normalized.matchAll(/^##\s+(\d+)\./gm)].map((m) => Number(m[1]));
  const nextNum = numbers.length === 0 ? 1 : Math.max(...numbers) + 1;
  return `${normalized.trimEnd()}\n\n## ${nextNum}. ${t("result.handoff")}\n\n${lineFor(uniqueFiles)}\n`;
}

export function recordRootNewFilesHandoff(
  resultPath: string | undefined,
  files: readonly string[],
): boolean {
  if (!resultPath || !existsSync(resultPath) || files.length === 0) return false;
  try {
    const content = readFileSync(resultPath, "utf8");
    const updated = applyRootNewFilesHandoff(content, files, execOutputLocale());
    if (updated === content) return false;
    writeFileSync(resultPath, updated, "utf8");
    return true;
  } catch {
    return false;
  }
}

// Commit the task result and deliverable changes inside the worktree onto its exec branch.
// The commit is limited to the mode-based allowlist (resolveCommitScope); out-of-scope
// changes block agent commits. Excludes plans, events,
// generated files, and other tasks' results (see isCommitTargetPath).
export type CommitWorktreeChangesParams = {
  context: WorktreeOpsContext;
  worktree: ExecWorktree;
  taskId: string;
  message?: string;
  dryRun?: boolean;
  // commit-scope の警告を追記する evidence 側のログ（run ディレクトリの integrate.log）。
  // commit には入らず、worktree を消す前に統合先へ写す（run-logs.ts）。
  scopeLogPath?: string;
  // commit hook 失敗の秘匿済み stdout / stderr を保存する run 単位のログ。
  failureLogPath?: string;
  // 呼び出し側（exec run の統合段）がプロダクトリポジトリの commit と統合を行う場合に true。
  // false（手動の `exec worktree commit` など）では、プロダクトに未統合の変更が残るタスクの
  // プロジェクト側だけを commit しない。統合後の撤去でプロダクトの変更を失わないため。
  productsIntegratedByCaller?: boolean;
  productRootNewFiles?: readonly string[];
  allowEditedPlan?: boolean;
  // 統合の commit で流し直さない hook のコマンド名（PJR-T01P）。親の検証で通った検査だけを
  // 呼び出し側が渡す。手動の `exec worktree commit` は渡さず、hook をすべて流す。
  skipHooks?: readonly string[];
};

export type CommitWorktreeChangesOutcome = { targets: string[]; committed: boolean };

// hook を走らせる commit の直前までの検査・stage。commit が要らなければ outcome を返す。
type PreparedWorktreeCommit =
  | { outcome: CommitWorktreeChangesOutcome }
  | { paths: string[]; commitArgs: string[]; hookEnvironment?: Readonly<Record<string, string>> };

export function commitWorktreeChanges(
  params: CommitWorktreeChangesParams,
): CommitWorktreeChangesOutcome {
  const prepared = prepareWorktreeCommit(params);
  if ("outcome" in prepared) return prepared.outcome;
  const baseCommit = commitBaseRevision(params.worktree.path);
  const commit = gitResult(
    params.worktree.path,
    prepared.commitArgs,
    undefined,
    prepared.hookEnvironment,
  );
  assertTaskCommitSucceeded(params, commit);
  stabilizeCommitTargets(
    params.worktree.path,
    remainingWorktreeCommitTargets(params),
    undefined,
    params.failureLogPath,
  );
  assertCommitScope(params.context, params.worktree, params.taskId, params);
  assertCommitTargetsCommitted(params.worktree.path, baseCommit, prepared.paths, {
    failureLogPath: params.failureLogPath,
  });
  return { targets: prepared.paths, committed: true };
}

// commitWorktreeChanges と同じ commit を、hook が走る間 event loop を止めずに行う。exec run の
// 統合段は並行する別タスクの親の検証と同じ process で動くため、こちらを使う（PJR-P8SX）。
export async function commitWorktreeChangesAsync(
  params: CommitWorktreeChangesParams,
): Promise<CommitWorktreeChangesOutcome> {
  const prepared = prepareWorktreeCommit(params);
  if ("outcome" in prepared) return prepared.outcome;
  const baseCommit = commitBaseRevision(params.worktree.path);
  const commit = await gitResultAsync(
    params.worktree.path,
    prepared.commitArgs,
    undefined,
    prepared.hookEnvironment,
  );
  assertTaskCommitSucceeded(params, commit);
  await stabilizeCommitTargetsAsync(
    params.worktree.path,
    remainingWorktreeCommitTargets(params),
    undefined,
    params.failureLogPath,
  );
  assertCommitScope(params.context, params.worktree, params.taskId, params);
  assertCommitTargetsCommitted(params.worktree.path, baseCommit, prepared.paths, {
    failureLogPath: params.failureLogPath,
  });
  return { targets: prepared.paths, committed: true };
}

function remainingWorktreeCommitTargets(params: CommitWorktreeChangesParams): () => string[] {
  const { context, worktree, taskId, allowEditedPlan } = params;
  return () => commitTargetPaths(context, worktree, taskId, { allowEditedPlan });
}

function assertTaskCommitSucceeded(
  params: CommitWorktreeChangesParams,
  commit: GitCommandOutcome,
): void {
  assertHookCommitSucceeded(
    commit,
    params.failureLogPath,
    "git commit task changes",
    "git commit failed",
  );
}

function prepareWorktreeCommit(params: CommitWorktreeChangesParams): PreparedWorktreeCommit {
  const { context, worktree, taskId, allowEditedPlan } = params;
  // PJR-WNF1: この先の `git status`・`git add`・commit は filter と hook を起動する。
  assertGitConfigUnchangedSinceRunStart([{ root: worktree.path }], "commit");
  assertNoAgentProtectedConfigChanges(context, worktree, taskId);
  if (!params.productsIntegratedByCaller) assertNoPendingProductChanges(worktree);
  assertCommitScope(context, worktree, taskId, params);
  let partition = partitionCommitTargets(context, worktree, taskId, { allowEditedPlan });
  const scopeWarnings = [
    ...partition.unresolvedTargets.map(
      (target) =>
        `commit-scope: unresolved target doc id (no individual path; approach directory permissions still apply): ${target}\n`,
    ),
    ...(partition.outOfScope.length > 0
      ? [
          `commit-scope: skipped non-target changes (left in worktree):\n${partition.outOfScope
            .map((path) => `  ${path}`)
            .join("\n")}\n`,
        ]
      : []),
  ];
  for (const warning of scopeWarnings) process.stdout.write(warning);
  if (scopeWarnings.length > 0 && params.scopeLogPath && !params.dryRun) {
    appendRecordLog(params.scopeLogPath, scopeWarnings.join(""));
    // 追記したログ自体を commit 対象に含めるため、分類をやり直す。
    partition = partitionCommitTargets(context, worktree, taskId, { allowEditedPlan });
  }

  const { resultRel } = taskPaths(context, taskId, worktree.path);
  const trackedAtHead = pathsTrackedAtHead(worktree.path, partition.targets);
  const projectRootNewFiles = partition.targets.filter(
    (path) => !path.includes("/") && !trackedAtHead.has(path) && path !== resultRel,
  );
  if (projectRootNewFiles.length > 0) {
    const rootNewWarning =
      `${execTranslator(execOutputLocale())("result.rootNewFiles")}:\n` +
      `${projectRootNewFiles.map((path) => `  ${path}`).join("\n")}\n`;
    process.stdout.write(rootNewWarning);
    if (params.scopeLogPath && !params.dryRun) {
      appendRecordLog(params.scopeLogPath, rootNewWarning);
      partition = partitionCommitTargets(context, worktree, taskId, { allowEditedPlan });
    }
  }

  const allRootNewFiles = [...(params.productRootNewFiles ?? []), ...projectRootNewFiles];
  if (allRootNewFiles.length > 0 && !params.dryRun) {
    const resultPath = resolve(worktree.path, resultRel);
    if (recordRootNewFilesHandoff(resultPath, allRootNewFiles)) {
      partition = partitionCommitTargets(context, worktree, taskId, { allowEditedPlan });
    }
  }

  const paths = partition.targets;
  if (paths.length === 0) {
    process.stdout.write("No commit-target changes.\n");
    return { outcome: { targets: [], committed: false } };
  }
  assertNoAgentReadyPromotion(context, worktree, taskId, paths, params.dryRun);
  assertNoPrivateRepoContent({
    worktreePath: worktree.path,
    integrationRoot: context.repoRoot,
    executionRel: repoRelative(context.repoRoot, context.executionPath),
    logPath: params.dryRun ? undefined : params.scopeLogPath,
  });
  process.stdout.write(`commit-targets:\n${paths.map((path) => `  ${path}`).join("\n")}\n`);
  if (params.dryRun) return { outcome: { targets: paths, committed: false } };

  assertResultMarkdownlint(context, worktree, taskId);
  stageCommitTargets(worktree.path, paths);
  const stagedArgs = ["diff", "--cached", "--quiet", "--", ...literalPathspecs(paths)];
  const staged = gitResult(worktree.path, stagedArgs);
  if (staged.status === 0) {
    process.stdout.write("No staged commit-target changes.\n");
    return { outcome: { targets: paths, committed: false } };
  }
  if (staged.status !== 1) {
    appendGitResultFailureLog(params.failureLogPath, "git diff staged worktree inspection", staged);
    throw new Error(
      `Failed to inspect staged worktree changes: ${formatGitResultFailure(stagedArgs, staged)}`,
    );
  }
  const commitArgs = [
    "commit",
    "-m",
    params.message?.trim() || `exec(${taskId}): apply task changes`,
    "--",
    ...literalPathspecs(paths),
  ];
  const hookEnvironment = lefthookExcludeEnvironment(params.skipHooks ?? []);
  if (hookEnvironment) {
    process.stdout.write(
      `commit hooks skipped (covered by passed parent validations): ${(params.skipHooks ?? []).join(", ")}\n`,
    );
  }
  return { paths, commitArgs, ...(hookEnvironment ? { hookEnvironment } : {}) };
}
