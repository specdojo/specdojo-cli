import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import {
  applyRegisterItemFields,
  CELL_NONE,
  readRegisterItemContent,
  registerItemFieldsFromItem,
  REMOVE_REGISTER_ITEM_FIELD,
} from "../../register/item.js";
import { registerEventMessage } from "../../register/commit-message.js";
import { type PjrItem, type RegisterPaths } from "../../register/register.js";
import { gradeCheckpointPaths } from "../grade-checkpoint.js";
import {
  sanitizeRegisterConclusion,
  type RegisterItemSummary,
  type RegisterItemTransition,
} from "../register.js";
import { isRunRecordPath } from "../run-records.js";
import {
  abortMerge,
  assertHookCommitSucceeded,
  currentBranch,
  normalizeResultWhitespace,
  releaseRootWorkingCopies,
  stabilizeCommitTargets,
  stabilizeCommitTargetsAsync,
  stageCommitTargets,
  unstageCommitTargets,
  worktreeStatusPaths,
} from "../worktree-ops.js";
import {
  gitResultAsync,
  restoreIndexAfterPathspecCommit,
  withoutUntrackedRunLogs,
} from "../../shared/git.js";
import {
  appendGitResultFailureLog,
  formatGitResultFailure,
  gitOutput,
  gitResult,
  type ExecWorktree,
} from "../worktree.js";
import { pathInsideWorktree } from "./agent.js";
import { repoRelativePath } from "./mode-shared.js";
import { refusesRecordCommit } from "./refused-git.js";
import { isSyncedRegisterPath } from "./register-sync.js";
import { refusedGitReason } from "../../shared/git-pointer.js";
import { resolveRegisterBranchTarget } from "../../shared/register-branch.js";
import {
  registerEventPathForTicket,
  registerRunnerManagedPaths,
  spawnRegisterTransition,
} from "./register-core.js";

// register の状態遷移（start/review/wait）が変更した調整状態（pjr-index と派生ビュー）だけを
// 抽出する。worktree モードでは成功時の遷移を exec branch、失敗時の wait を root で commit
// する。plan/result は checkpoint と worktree merge が扱うため、ここでは含めない。
export function registerStatePaths(
  repoRoot: string,
  registerPaths: RegisterPaths,
  ticketPath?: string | null,
): string[] {
  const changed = worktreeStatusPaths(repoRoot);
  const exact = new Set([repoRelativePath(repoRoot, registerPaths.pjrIndexPath)]);
  if (ticketPath) exact.add(repoRelativePath(repoRoot, ticketPath));
  const eventPath = registerEventPathForTicket(registerPaths, ticketPath);
  if (eventPath) exact.add(repoRelativePath(repoRoot, eventPath));
  const prefixes = [registerPaths.generatedPath, registerPaths.controlsGeneratedPath].map(
    (path) => `${repoRelativePath(repoRoot, path)}/`,
  );
  const selected = new Set<string>();
  for (const path of changed) {
    const normalized = path.replaceAll("\\", "/");
    if (exact.has(normalized) || prefixes.some((prefix) => normalized.startsWith(prefix))) {
      selected.add(path);
    }
  }
  return [...selected]
    .filter((path) => !isSyncedRegisterPath(registerPaths.projectId, repoRoot, path))
    .sort();
}

type RegisterStateCommit = {
  paths: string[];
  remainingPaths: () => string[];
};

// commit の対象を stage する。commit するものが無ければ undefined を返す。
function stageRegisterState(
  repoRoot: string,
  registerPaths: RegisterPaths,
  ticketPath: string | null | undefined,
  additionalPaths: readonly string[],
  failureLogPath: string | undefined,
): RegisterStateCommit | undefined {
  const candidates = [
    ...new Set([
      ...registerStatePaths(repoRoot, registerPaths, ticketPath),
      ...additionalPaths.map((path) => repoRelativePath(repoRoot, path)),
    ]),
  ].filter((path) => !isSyncedRegisterPath(registerPaths.projectId, repoRoot, path));
  const paths = withoutUntrackedRunLogs(repoRoot, candidates);
  if (paths.length === 0) return undefined;
  const remainingPaths = (): string[] => registerStatePaths(repoRoot, registerPaths, ticketPath);
  const commit = { paths, remainingPaths };
  try {
    stageCommitTargets(repoRoot, paths);
    const stagedArgs = ["diff", "--cached", "--quiet", "--", ...paths];
    const staged = gitResult(repoRoot, stagedArgs);
    if (staged.status === 0) return undefined;
    if (staged.status !== 1) {
      appendGitResultFailureLog(failureLogPath, "git diff register-state inspection", staged);
      throw new Error(
        `Failed to inspect staged register-state changes: ${formatGitResultFailure(stagedArgs, staged)}`,
      );
    }
    return commit;
  } catch (error) {
    unstageRegisterState(repoRoot, commit);
    throw error;
  }
}

function unstageRegisterState(repoRoot: string, commit: RegisterStateCommit): void {
  unstageCommitTargets(repoRoot, [...commit.paths, ...commit.remainingPaths()]);
}

function registerStateCommitArgs(message: string, paths: readonly string[]): string[] {
  return ["commit", "-m", message, "--", ...paths];
}

// pathspec commit は一時 index で commit するため、hook の整形（lefthook の stage_fixed）は本来の
// index に入らない。収束の段は remainingPaths（登録簿の調整状態）だけを見るので、追加で渡した
// 実行記録（evidence・pipeline-state・result など）は整形前の中身が staged のまま残り、次の
// register branch-merge と exec run を止める（PJR-QKZT）。作業ツリーが HEAD と一致する対象だけを
// index でも HEAD へ戻す。
function restoreRegisterStateIndex(repoRoot: string, commit: RegisterStateCommit): void {
  restoreIndexAfterPathspecCommit(
    repoRoot,
    commit.paths.map((path) => `:(literal)${path}`),
  );
}

const REGISTER_STATE_COMMIT_LABEL = "git commit register state";

// register 状態遷移の pjr-index / 派生ビュー変更を root へ 1 コミットする。hook が対象を
// 整形した場合は同じ commit へ収束するまで amend する。commit 対象が無ければ何もしない。
export function commitRegisterState(
  repoRoot: string,
  registerPaths: RegisterPaths,
  message: string,
  ticketPath?: string | null,
  additionalPaths: readonly string[] = [],
  failureLogPath?: string,
): void {
  const staged = stageRegisterState(
    repoRoot,
    registerPaths,
    ticketPath,
    additionalPaths,
    failureLogPath,
  );
  if (!staged) return;
  try {
    const commit = gitResult(repoRoot, registerStateCommitArgs(message, staged.paths));
    assertHookCommitSucceeded(
      commit,
      failureLogPath,
      REGISTER_STATE_COMMIT_LABEL,
      "git commit failed",
    );
    stabilizeCommitTargets(repoRoot, staged.remainingPaths, undefined, failureLogPath);
    restoreRegisterStateIndex(repoRoot, staged);
  } catch (error) {
    unstageRegisterState(repoRoot, staged);
    throw error;
  }
}

// commitRegisterState と同じ commit を、hook が走る間 event loop を止めずに行う。exec run の
// 統合段で使う（PJR-P8SX）。
export async function commitRegisterStateAsync(
  repoRoot: string,
  registerPaths: RegisterPaths,
  message: string,
  ticketPath?: string | null,
  additionalPaths: readonly string[] = [],
  failureLogPath?: string,
): Promise<void> {
  const staged = stageRegisterState(
    repoRoot,
    registerPaths,
    ticketPath,
    additionalPaths,
    failureLogPath,
  );
  if (!staged) return;
  try {
    const commit = await gitResultAsync(repoRoot, registerStateCommitArgs(message, staged.paths));
    assertHookCommitSucceeded(
      commit,
      failureLogPath,
      REGISTER_STATE_COMMIT_LABEL,
      "git commit failed",
    );
    await stabilizeCommitTargetsAsync(repoRoot, staged.remainingPaths, undefined, failureLogPath);
    restoreRegisterStateIndex(repoRoot, staged);
  } catch (error) {
    unstageRegisterState(repoRoot, staged);
    throw error;
  }
}

export function registerPathsInsideWorktree(
  repoRoot: string,
  worktreePath: string,
  paths: RegisterPaths,
): RegisterPaths {
  return {
    ...paths,
    projectRegisterPath: pathInsideWorktree(repoRoot, worktreePath, paths.projectRegisterPath),
    pjrIndexPath: pathInsideWorktree(repoRoot, worktreePath, paths.pjrIndexPath),
    generatedPath: pathInsideWorktree(repoRoot, worktreePath, paths.generatedPath),
    controlsGeneratedPath: pathInsideWorktree(repoRoot, worktreePath, paths.controlsGeneratedPath),
  };
}

// root と task worktree の間で、同じ repo 相対パスのファイルを複製する。複製元に無いパスは
// 複製先からも消す（superseded result のような削除も追従させる）。
export function copyRepoPaths(
  sourceRoot: string,
  targetRoot: string,
  repoRoot: string,
  paths: readonly string[],
): void {
  for (const path of paths) {
    const rel = repoRelativePath(repoRoot, path);
    const source = resolve(sourceRoot, rel);
    const target = resolve(targetRoot, rel);
    if (!existsSync(source)) {
      rmSync(target, { recursive: true, force: true });
      continue;
    }
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(source, target);
  }
}

// 失敗時に root へ戻すのは runner が生成・更新した plan / result / state / evidence に限定する。個票と
// event は agent が編集した未検証の本文を含みうるため、root に残してある checkpoint 版を
// wait 遷移の入力にする。派生ビューは遷移後に root で再生成する。
export function registerFailureArtifactPaths(repoRoot: string, paths: readonly string[]): string[] {
  return paths.filter(
    (path) =>
      /(?:^|\/)exec\/(?:plans|results)\//.test(repoRelativePath(repoRoot, path)) ||
      isRunRecordPath(path),
  );
}

export type PreservedRegisterTicket = {
  path: string;
  content: string;
};

// 個票の本文（executor が書いた対応結果など）は bodyContent を保ち、frontmatter の状態の欄
// （登録簿の項目の欄と block_reason）だけを lifecycleContent の値へ揃える。lifecycleContent を
// 解析できない場合は例外を投げる。
export function overlayRegisterTicketLifecycle(
  bodyContent: string,
  lifecycleContent: string,
  ticketRelPath: string,
): string {
  const parsed = readRegisterItemContent(lifecycleContent, basename(ticketRelPath));
  if (!parsed) throw new Error(`could not parse register item: ${ticketRelPath}`);
  return applyRegisterItemFields(bodyContent, {
    ...registerItemFieldsFromItem(parsed.item),
    // 宣言を外すと欄そのものが無くなるため、古い個票に残る宣言も消す（PJR-65DF）。
    ...(parsed.item.readOnly ? {} : { read_only: REMOVE_REGISTER_ITEM_FIELD }),
    block_reason: parsed.blockReason === CELL_NONE ? null : parsed.blockReason,
  });
}

// PJR-XQHG: 再開の前の同期で、worktree に未 commit で残る個票（executor の対応結果など）を、
// 取り込み後の HEAD の個票と 3 方向で合わせる。状態の欄は 3 つとも HEAD の値へ揃えてから合わせる
// ため、runner が worktree の個票に書いた状態の欄（waiting・block_reason など）は衝突しない。本文が
// 重なって合わせられない場合は、対象の個票と直し方を示す例外を投げる。
export function mergeRegisterTicketEdits(params: {
  cwd: string;
  ticketRelPath: string;
  base: string | undefined;
  head: string | undefined;
  worktree: string;
}): string {
  const { cwd, ticketRelPath, head, worktree } = params;
  if (head === undefined) return worktree;
  if (params.base === undefined)
    return overlayRegisterTicketLifecycle(worktree, head, ticketRelPath);
  const scratch = mkdtempSync(join(tmpdir(), "specdojo-ticket-resume-"));
  try {
    const files = ["head", "base", "worktree"].map((name) => join(scratch, name));
    [head, params.base, worktree].forEach((content, index) =>
      writeFileSync(
        files[index]!,
        overlayRegisterTicketLifecycle(content, head, ticketRelPath),
        "utf8",
      ),
    );
    const merged = gitResult(cwd, ["merge-file", "-p", ...files]);
    if (merged.status !== 0) {
      throw new Error(
        `register ticket edits in the worktree conflict with the integration target: ` +
          `${ticketRelPath}; merge the ticket by hand in the worktree and resume again`,
      );
    }
    return String(merged.stdout);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

// wait commit の個票は検証済みの root 本文を使う一方、exec branch には agent が編集した本文を
// 残す。root の frontmatter から lifecycle フィールドだけを重ね、resume 後も waiting 状態と
// 未統合の作業内容の両方を保持する。
export function restorePreservedRegisterTicket(
  worktreePath: string,
  repoRoot: string,
  preserved: PreservedRegisterTicket | undefined,
): void {
  if (!preserved) return;
  const rel = repoRelativePath(repoRoot, preserved.path);
  const rootTicketPath = resolve(repoRoot, rel);
  const worktreeTicketPath = resolve(worktreePath, rel);
  if (!existsSync(rootTicketPath)) {
    mkdirSync(dirname(worktreeTicketPath), { recursive: true });
    writeFileSync(worktreeTicketPath, preserved.content, "utf8");
    return;
  }
  try {
    const content = overlayRegisterTicketLifecycle(
      preserved.content,
      readFileSync(rootTicketPath, "utf8"),
      rel,
    );
    mkdirSync(dirname(worktreeTicketPath), { recursive: true });
    writeFileSync(worktreeTicketPath, content, "utf8");
  } catch (error) {
    // frontmatter 自体が壊れている場合も agent の作業を失わない。root の wait commit はすでに
    // clean な checkpoint 版で確定しているため、worktree 側だけ元の内容へ戻して警告する。
    mkdirSync(dirname(worktreeTicketPath), { recursive: true });
    writeFileSync(worktreeTicketPath, preserved.content, "utf8");
    process.stderr.write(
      `warning: could not apply the waiting lifecycle to ${rel} in the exec branch: ` +
        `${error instanceof Error ? error.message : String(error)}\n`,
    );
  }
}

// register の状態遷移（start / wait / review）が書き換える追跡ファイル（root 側の絶対パス）:
// 個票、append-only のイベント、存在する場合は登録簿本体（移行前のレイアウト）。gitignore 済みの
// 派生ビューは含めない。
export function registerTransitionPaths(
  registerPaths: RegisterPaths,
  ticketPath: string | null,
): string[] {
  const paths: string[] = [];
  if (ticketPath) paths.push(ticketPath);
  const eventPath = registerEventPathForTicket(registerPaths, ticketPath);
  if (eventPath) paths.push(eventPath);
  if (existsSync(registerPaths.pjrIndexPath)) paths.push(registerPaths.pjrIndexPath);
  return resolveRegisterBranchTarget(registerPaths.projectId) ? [] : paths;
}

// register 項目の実行管理ファイル（root 側の絶対パス）。再開時は plan / result /
// 遷移ファイルに加え、start 遷移で再生成された派生ビューも、初回 checkpoint と同じ基準で
// runner 管理パスとして扱う。この集合を失敗時の wait commit、merge 前の root 解放で使う。
export function registerBookkeepingPaths(params: {
  repoRoot: string;
  executionPath: string;
  registerPaths: RegisterPaths;
  planPath: string;
  resultPath: string;
  ticketPath: string | null;
  /** Repo-relative grade result sidecars of the item's own targets (PJR-NRWJ). */
  ownGradeResultPaths: readonly string[];
}): string[] {
  const { repoRoot, registerPaths, planPath, resultPath, ticketPath } = params;
  // The rest of the set is found with Git. Without Git nothing is committed, and the plan and the
  // result are what a failed run copies back to the root.
  if (refusedGitReason(repoRoot) !== undefined) return [planPath, resultPath];
  return registerRunnerManagedPaths(
    repoRoot,
    registerPaths,
    planPath,
    resultPath,
    worktreeStatusPaths(repoRoot),
    ticketPath,
  )
    .map((path) => resolve(repoRoot, path))
    .concat(gradeCheckpointPaths(params, params.ownGradeResultPaths));
}

// root の登録簿派生ビュー（pjr-index / generated）は非追跡の生成物で、merge や複製では更新され
// ない。個票の状態を root 側へ反映したあとに再生成して、root の表示を個票と揃える。失敗しても
// 実行結果には影響しないため警告に留める。
export function rebuildRootRegisterViews(projectId: string, itemId: string): void {
  if (!spawnRegisterTransition(projectId, ["build"])) {
    process.stderr.write(`warning: could not rebuild register views at root for ${itemId}\n`);
  }
}

// register worktree 実行の失敗確定。worktree 側の plan / blocked result / state / evidence を root へ写し、
// 個票・event は root に残る検証済み checkpoint 版を基準に waiting へ遷移する。統合ブランチには
// wait の commit（`exec(register X): 実行が停止: <題名>`）1件だけを作り、未検証の
// 個票本文は exec branch に保持する。
// worktree が無い（checkpoint 前の失敗）場合は root の実行管理ファイルをそのまま commit する。
export function registerWaitSummary(params: {
  repoRoot: string;
  projectId: string;
  registerPaths: RegisterPaths;
  item: PjrItem;
  ticketPath: string | null;
  reason: string;
  reasonMaxLength?: number;
  actor: string;
  // root 側の絶対パス。worktree がある場合は runner の実行記録を root へ写してから遷移する。
  bookkeepingPaths: readonly string[];
  worktree?: ExecWorktree;
}): RegisterItemSummary {
  const { repoRoot, projectId, registerPaths, item, ticketPath, actor, worktree } = params;
  const blockReason = sanitizeRegisterConclusion(params.reason, params.reasonMaxLength);
  const bookkeepingPaths = [...params.bookkeepingPaths];
  const preservedTicketPath =
    worktree && ticketPath ? pathInsideWorktree(repoRoot, worktree.path, ticketPath) : undefined;
  const preservedTicket: PreservedRegisterTicket | undefined =
    ticketPath && preservedTicketPath && existsSync(preservedTicketPath)
      ? { path: ticketPath, content: readFileSync(preservedTicketPath, "utf8") }
      : undefined;
  if (worktree) {
    copyRepoPaths(
      worktree.path,
      repoRoot,
      repoRoot,
      registerFailureArtifactPaths(repoRoot, bookkeepingPaths),
    );
  }
  let transition: RegisterItemTransition = "waiting";
  if (
    !spawnRegisterTransition(projectId, [
      "wait",
      "--id",
      item.id,
      "--reason",
      blockReason,
      "--by",
      actor,
    ])
  ) {
    process.stderr.write(`register wait transition failed: ${item.id}\n`);
    transition = "none";
  } else if (refusesRecordCommit(repoRoot, projectId, item.id)) {
    // Git を流さないと決めた後は、遷移の記録を root のファイルに残すところまでで止める。記録の
    // commit と exec branch への同期は、設定を戻した後に人が行う（PJR-VFCR）。
  } else {
    // PJR-797D: 題名に起きたこと、本文に止まった理由と `Refs:` を書く。
    const message = registerEventMessage({
      type: "exec",
      projectId,
      id: item.id,
      title: item.title,
      event: "run-wait",
      locale: registerPaths.locale,
      reason: blockReason,
    });
    const committedPaths = commitRegisterWaitState({
      repoRoot,
      registerPaths,
      item,
      ticketPath,
      bookkeepingPaths,
      message,
    });
    if (worktree)
      syncExecBranchAfterWait({
        repoRoot,
        worktree,
        item,
        bookkeepingPaths: committedPaths,
        preservedTicket,
      });
  }
  return {
    id: item.id,
    title: item.title,
    outcome: "failure",
    transition,
    commit: "off",
    reason: blockReason,
  };
}

// waiting 遷移と実行管理ファイルを root へ 1 commit する。result は commit hook の markdownlint
// 対象で、失敗した run の result（scaffold のまま、または reporter の出力）が記法違反を含むと
// commit ごと失敗する。その場合は result を外して遷移だけを commit し（result は root に未 commit
// のまま残り、merge 前の解放で退避される）、実際に commit した集合を返す。
export function commitRegisterWaitState(params: {
  repoRoot: string;
  registerPaths: RegisterPaths;
  item: PjrItem;
  ticketPath: string | null;
  bookkeepingPaths: readonly string[];
  message: string;
}): string[] {
  const { repoRoot, registerPaths, item, ticketPath, message } = params;
  // 未追跡のログは commit に入らない。返す集合にも含めず、exec branch への同期の対象から外す。
  const committable = new Set(
    withoutUntrackedRunLogs(
      repoRoot,
      params.bookkeepingPaths.map((path) => repoRelativePath(repoRoot, path)),
    ),
  );
  const paths = params.bookkeepingPaths.filter((path) =>
    committable.has(repoRelativePath(repoRoot, path)),
  );
  const resultPaths = paths.filter((path) => isRegisterResultPath(repoRoot, path));
  for (const path of resultPaths) {
    if (existsSync(path)) normalizeResultWhitespace(path);
  }
  try {
    commitRegisterState(repoRoot, registerPaths, message, ticketPath, paths);
    return paths;
  } catch (error) {
    if (resultPaths.length === 0) throw error;
    const withoutResult = paths.filter((path) => !resultPaths.includes(path));
    process.stderr.write(
      `warning: wait commit of ${item.id} failed with the result included; retrying without it: ` +
        `${error instanceof Error ? error.message : String(error)}\n`,
    );
    gitResult(repoRoot, [
      "reset",
      "--quiet",
      "--",
      ...resultPaths.map((path) => repoRelativePath(repoRoot, path)),
    ]);
    commitRegisterState(repoRoot, registerPaths, message, ticketPath, withoutResult);
    return withoutResult;
  }
}

export function isRegisterResultPath(repoRoot: string, path: string): boolean {
  return (
    /\/exec\/results\/[^/]+-result\.md$/.test(repoRelativePath(repoRoot, path)) ||
    (isRunRecordPath(path) && path.endsWith("/result.md"))
  );
}

// wait commit と、その時点までに統合先へ入った変更を exec branch へ通常 merge する。
// worktree の記帳パスには、root へ複製した blocked result などが未 commit のまま残っている。
// そのままでは root の wait commit に上書きされるとして merge 開始前に拒否されるため、root に
// commit 済みの記帳パスだけを先に exec branch の HEAD へ戻す。checkpoint と wait commit は
// 共通祖先に存在しないイベントファイルなどを双方で追加するため、記帳パスの競合だけは root 側の
// 内容で解決する。それ以外の競合は自動解決せず、merge を abort する。
// merge commit は runner 内部の同期であり、失敗原因となった統合 hook を再実行しないよう
// --no-verify を指定する。同期に失敗した場合は root の記帳内容を worktree へ戻して保持する。
export function syncExecBranchAfterWait(params: {
  repoRoot: string;
  worktree: ExecWorktree;
  item: PjrItem;
  bookkeepingPaths: readonly string[];
  preservedTicket?: PreservedRegisterTicket;
}): void {
  const { repoRoot, worktree, item } = params;
  const bookkeepingPaths = params.bookkeepingPaths.map((path) => repoRelativePath(repoRoot, path));
  try {
    const targetBranch = currentBranch(repoRoot);
    // The same content is already durable in the root wait commit. Releasing these working copies
    // is what lets a normal merge start; all other dirty paths remain untouched.
    // PJR-XQHG: the worktree ticket is released too. Its content is held in preservedTicket and
    // written back below; with a sync branch the ticket is not a bookkeeping path, and its dirty
    // copy made the merge stop ("Your local changes … would be overwritten by merge") once the
    // integration target had taken in the register branch.
    const preservedTicketRel = params.preservedTicket
      ? repoRelativePath(repoRoot, params.preservedTicket.path)
      : undefined;
    releaseRootWorkingCopies(worktree.path, [
      ...bookkeepingPaths,
      ...(preservedTicketRel ? [preservedTicketRel] : []),
    ]);
    const mergeMessage = `exec(register ${item.id}): merge ${targetBranch} after wait`;
    const mergeResult = gitResult(worktree.path, [
      "merge",
      "--no-commit",
      "--no-ff",
      "--no-verify",
      "-m",
      mergeMessage,
      targetBranch,
    ]);
    if (mergeResult.status !== 0) {
      const mergeHead = gitResult(worktree.path, [
        "rev-parse",
        "--verify",
        "--quiet",
        "MERGE_HEAD",
      ]);
      if (mergeHead.status !== 0) {
        const stderr = typeof mergeResult.stderr === "string" ? mergeResult.stderr.trim() : "";
        throw new Error(
          `git merge failed before conflict resolution${stderr ? `: ${stderr}` : ""}`,
        );
      }
      const conflicted = gitOutput(worktree.path, ["diff", "--name-only", "--diff-filter=U", "-z"])
        .split("\0")
        .filter((path) => path.length > 0);
      const allowed = new Set(bookkeepingPaths);
      const unexpected = conflicted.filter((path) => !allowed.has(path));
      if (unexpected.length > 0) {
        throw new Error(
          `wait sync conflicts outside register bookkeeping: ${unexpected.join(", ")}`,
        );
      }
    }

    copyRepoPaths(repoRoot, worktree.path, repoRoot, params.bookkeepingPaths);
    restorePreservedRegisterTicket(worktree.path, repoRoot, params.preservedTicket);
    stageCommitTargets(worktree.path, bookkeepingPaths);
    const unresolved = gitOutput(worktree.path, ["diff", "--name-only", "--diff-filter=U"]).trim();
    if (unresolved) throw new Error(`wait sync has unresolved conflicts: ${unresolved}`);
    gitOutput(worktree.path, ["commit", "--no-verify", "-m", mergeMessage]);
  } catch (error) {
    abortMerge(worktree.path);
    // The pre-merge release is safe to repeat from root and restores the visible waiting state even
    // when the merge was rejected before MERGE_HEAD was created.
    copyRepoPaths(repoRoot, worktree.path, repoRoot, params.bookkeepingPaths);
    restorePreservedRegisterTicket(worktree.path, repoRoot, params.preservedTicket);
    process.stderr.write(
      `warning: could not sync the exec branch of ${item.id} with the wait commit; ` +
        `the resumed merge may still conflict: ` +
        `${error instanceof Error ? error.message : String(error)}\n`,
    );
  }
}
