import { type Command } from "commander";
import { relative, sep } from "node:path";
import { setImmediate } from "node:timers/promises";
import { CrossProcessMutex } from "../shared/cross-process-lock.js";
import {
  gitOutput,
  gitResult,
  repoRelative,
  restoreIndexAfterPathspecCommit,
  stageCommitTargets,
  worktreeStatusPaths,
} from "../shared/git.js";
import {
  CommitRollback,
  CommitRolledBackError,
  gitOutputWithHookFailure,
  rollBackFailedCommit,
} from "../shared/commit-rollback.js";
import { inlineCodeAnglePlaceholders } from "../shared/text.js";
import type { ReadDeny } from "../shared/agent-read-deny.js";
import type { Approach } from "../shared/agent-types.js";
import {
  atomicWriteFile,
  buildRegisterItemContent,
  derivedTopicNeedsWarning,
  pickPjrId,
  printDerivedTopicWarning,
  registerEventActor,
  registerLockActor,
  REGISTER_TOPIC_RE,
  resolveRegisterPaths,
  slugify,
  type RegisterItemView,
  type RegisterPaths,
  validateFields,
} from "./core.js";
import { ackCommittedRegisterEvents } from "./changes-cursor.js";
import { registerChangesCommand } from "./changes-command.js";
import {
  REGISTER_EVENT_TRAILER,
  registerCommitEventOf,
  registerEventMessage,
  registerRefsLine,
} from "./commit-message.js";
import { registerBatchUpdateSubject, registerUpdateSubject } from "./update-subject.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { registerCreateCommands, registerUpdateCommand } from "./create-commands.js";
import type { RegisterCommandDependencies } from "./command-types.js";
import { registerLogCommand } from "./log-command.js";
import { normalizeRegisterTimestamp } from "./date.js";
import { validateRegisterDependencyDocs } from "./dependency.js";
import { validateDerivedFromDocs } from "./derivation.js";
import {
  deterministicRegisterEventId,
  registerEventFilePath,
  validateRegisterEventDocs,
  type RegisterEventAction,
  type RegisterEventV1,
} from "./events.js";
import {
  PJR_ID_ALPHABET,
  PJR_ID_RE,
  TERMINAL_STATUSES_SET,
  toCell,
  validateRegisterItemDocs,
  withRegisterItemDocsSnapshot,
  VALID_PRIORITIES,
  VALID_DIFFICULTIES,
  VALID_STATUSES,
  VALID_TYPES,
  VALID_COMMIT_TYPES,
  COMMIT_SCOPE_RE,
  DEFAULT_ITEM_TYPE_COMMIT_TYPE_MAP,
  resolveItemCommitTypeAndScope,
  type CommitType,
  type ResolvedCommitTypeAndScope,
  type PjrDisplayItem,
  type PjrItem,
  type RegisterDifficulty,
} from "./item.js";
import { registerMaintenanceCommands } from "./maintenance-commands.js";
import { registerBranchCommands } from "./branch-commands.js";
import { registerShowCommand } from "./show-command.js";
import {
  planRenumber,
  planRetopic,
  renumberPjrItem,
  retopicPjrItem,
  ticketTopicFromFilename,
} from "./renumber.js";
import { registerTransitionCommands } from "./transition-commands.js";
import { registerTriageCommand } from "./triage-command.js";
import {
  applyItemUpdate,
  assertTerminalOperationAllowed,
  loadItemForUpdate,
  updateTicketStatusForItem,
} from "./update.js";
import {
  generateDerivedViewFiles,
  loadRegisterItems,
  VALID_BUILD_SCOPES,
  withDeferredRegisterViews,
  writeDerivedViews,
} from "./views.js";
import { specdojoRootDir } from "../shared/specdojo-config.js";
import { registerLifecyclePoolPath } from "./lifecycle-lock.js";
import { ensureSyncWorktreeRegisterIndexes } from "./sync-worktree-index.js";
import { withRegisterDryRun } from "./dry-run.js";
import { inCrossProjectWorktree, resolveCrossProjectMutationTarget } from "./cross-project.js";
import {
  assertRegisterBranchPaths,
  inRegisterBranch,
  pushRegisterBranch,
  resolveRegisterBranchTarget,
  type RegisterBranchTarget,
} from "../shared/register-branch.js";

export {
  PJR_ID_ALPHABET,
  PJR_ID_RE,
  TERMINAL_STATUSES_SET,
  toCell,
  VALID_PRIORITIES,
  VALID_DIFFICULTIES,
  VALID_STATUSES,
  VALID_TYPES,
  VALID_COMMIT_TYPES,
  COMMIT_SCOPE_RE,
  DEFAULT_ITEM_TYPE_COMMIT_TYPE_MAP,
  resolveItemCommitTypeAndScope,
  type CommitType,
  type ResolvedCommitTypeAndScope,
  type PjrDisplayItem,
  type PjrItem,
};
export {
  REGISTER_TOPIC_RE,
  VALID_TICKET_STATUSES,
  buildRegisterItemContent,
  extractTableHeading,
  findMarkdownReferenceFiles,
  generatePjrId,
  injectRegisterRows,
  parsePjrIndex,
  resolveRegisterPaths,
  type RegisterItemView,
  type RegisterPaths,
  type TableHeading,
  type TicketStatus,
} from "./core.js";
export {
  findItemById,
  findRegisterItem,
  generateDerivedViewFiles,
  injectViewSlots,
  loadRegisterItems,
  sortByRegisteredDesc,
  type BuildScope,
  type ViewFile,
} from "./views.js";
export {
  parseTicketFilename,
  updateTicketFrontmatterStatus,
  updateTicketStatusForItem,
} from "./update.js";
export {
  planRenumber,
  planRetopic,
  renumberPjrItem,
  renumberReferences,
  renumberTicketContent,
  retopicPjrItem,
  ticketTopicFromFilename,
  type RenumberPlan,
  type RetopicPlan,
} from "./renumber.js";

// ================================
// Register item creation
// ================================

// register add が個票へ書き込む項目値。タイトル・説明は個票本文（H1・概要）へ、
// それ以外は frontmatter の登録項目フィールドへ入る。
export type RegisterAddFields = {
  type: string;
  title: string;
  description: string;
  priority: string;
  difficulty?: RegisterDifficulty;
  status: string;
  owner: string;
  // 起票・完了は UTC・RFC 3339・秒精度の日時。期限だけは暦日のまま扱う。
  registeredAt: string;
  due: string;
  completedAt: string;
  conclusion: string;
  approach?: Approach;
  targets?: string[];
  sources?: string[];
  derivedFrom?: string[];
  dependsOn?: string[];
  commitType?: string;
  commitScope?: string;
  readOnly?: true;
};

// 作成する個票ファイル名と割り当て ID を算出する。ID を省略するとランダムに採番し、
// findReadDeny に当たる場合は当たらない ID を引き直す（引き直しても当たる場合と明示 ID は止めずに返す）。
export function planRegisterItem(opts: {
  existingIds: Iterable<string>;
  explicitId?: string;
  fields: RegisterAddFields;
  // 個票ファイル名に使う topic slug。
  topic: string;
  findReadDeny?: (ticketFilename: string) => ReadDeny | undefined;
  nextCandidate?: () => string;
  maxAttempts?: number;
}): { assignedId: string; ticketFilename: string; readDeny?: ReadDeny } {
  const existing = new Set(opts.existingIds);
  const explicitId = opts.explicitId?.trim() || undefined;

  validateFields({
    status: opts.fields.status,
    type: opts.fields.type,
    priority: opts.fields.priority,
    registeredAt: opts.fields.registeredAt,
    due: opts.fields.due,
    completedAt: opts.fields.completedAt,
    id: explicitId,
  });

  if (explicitId !== undefined) {
    if (existing.has(explicitId)) {
      throw new Error(`ID already exists in the project register: ${explicitId}`);
    }
    const ticketFilename = `${explicitId.toLowerCase()}-${opts.topic}.md`;
    const readDeny = opts.findReadDeny?.(ticketFilename);
    return {
      assignedId: explicitId,
      ticketFilename,
      ...(readDeny ? { readDeny } : {}),
    };
  }

  const findReadDeny = opts.findReadDeny;
  const picked = pickPjrId(existing, {
    ...(findReadDeny
      ? { findDeny: (id: string) => findReadDeny(`${id.toLowerCase()}-${opts.topic}.md`) }
      : {}),
    ...(opts.nextCandidate ? { nextCandidate: opts.nextCandidate } : {}),
    ...(opts.maxAttempts !== undefined ? { maxAttempts: opts.maxAttempts } : {}),
  });
  return {
    assignedId: picked.id,
    ticketFilename: `${picked.id.toLowerCase()}-${opts.topic}.md`,
    ...(picked.deny ? { readDeny: picked.deny } : {}),
  };
}

// ================================
// Error Handling & Shared Helpers
// ================================

// register 系コマンドのエラーは Unix/CLI の慣習に合わせて stderr へ書く。
// 正常出力（更新内容・生成パス・警告など）は stdout のまま残し、エラーだけを分離する。
export function printCommandError(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(message + "\n");
  process.exitCode = 1;
}

function addProjectOption(cmd: Command): Command {
  return cmd.option("--project <projectId>", "Project id in specdojo.config.json");
}

type RegisterMutationOptions = {
  project?: string;
  by?: string;
  dryRun?: boolean;
  commit?: boolean;
  message?: string[];
};

type RegisterMutationResult = {
  id: string;
  title: string;
  transition?: { from: string; to: string; reason?: string };
  changed?: readonly string[];
};

type RegisterMutationContext = {
  paths: RegisterPaths;
  assertCommitTargetsClean: (targets: readonly string[]) => void;
};

type RegisterMutation = (context: RegisterMutationContext) => RegisterMutationResult;

// 1 つの関数は 1 件の記帳、配列は同じ種類の複数の記帳を 1 回の commit と push にまとめる（PJR-8AT2）。
type RegisterMutations = RegisterMutation | readonly RegisterMutation[];

function mutationList(mutations: RegisterMutations): readonly RegisterMutation[] {
  return typeof mutations === "function" ? [mutations] : mutations;
}

function assertRegisterItemCommitTargetsClean(
  context: RegisterMutationContext,
  view: RegisterItemView,
): void {
  if (!view.ticketPath) {
    context.assertCommitTargetsClean([context.paths.pjrIndexPath]);
    return;
  }
  context.assertCommitTargetsClean([
    view.ticketPath,
    registerEventFilePath(context.paths.projectRegisterPath, view.id),
  ]);
}

function addRegisterCommitOptions(cmd: Command): Command {
  return cmd
    .option(
      "--commit",
      "Lock, rebuild views, and commit this command's changes; push when sync is enabled",
      false,
    )
    .option(
      "-m, --message <message>",
      "Override the register commit message (repeatable; each value becomes a paragraph, as in git commit -m; {id} becomes the actual item ID)",
      collectRegisterCommitMessage,
    );
}

// commander は値付きオプションの繰り返しを最後の値で上書きする。`-m <subject> -m <body>` の
// subject が失われて body だけが commit message になり、commitlint に拒否されていた（PJR-Y3XS）。
function collectRegisterCommitMessage(value: string, previous: string[] | undefined): string[] {
  return [...(previous ?? []), value];
}

// 本文の `{id}` を、実際に起票・更新した項目 ID へ置き換える記号。dry-run の ID は仮で、
// 起票のたびに乱数で振り直されるため、`Refs:` へ仮の ID を書き写さずに済ませる（PJR-V8ND）。
export const REGISTER_COMMIT_ID_PLACEHOLDER = "{id}";

// git commit -m と同じく、空でない各値を段落として空行でつなぐ。`id` があれば `{id}` を置き換える。
export function registerCommitMessageFromParagraphs(
  paragraphs: readonly string[] | undefined,
  id?: string,
): string | undefined {
  const joined = (paragraphs ?? [])
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph !== "")
    .join("\n\n");
  const text = id === undefined ? joined : joined.split(REGISTER_COMMIT_ID_PLACEHOLDER).join(id);
  return text === "" ? undefined : text;
}

const REGISTER_COMMIT_SUBJECT_MAX_LENGTH = 100;
const REGISTER_COMMIT_STABILIZATION_ATTEMPTS = 3;

function truncateCommitLine(line: string): string {
  if (line.length <= REGISTER_COMMIT_SUBJECT_MAX_LENGTH) return line;
  return `${line.slice(0, REGISTER_COMMIT_SUBJECT_MAX_LENGTH - 1)}…`;
}

function flatTitle(result: RegisterMutationResult): string {
  return result.title.replace(/\s+/g, " ").trim();
}

// 状態の遷移（start・review・wait・close など）は、題名に起きたことを書き、本文に状態の変化・理由・
// `Refs:` を入れる（PJR-797D）。update は変えた章と欄の名前を題名に書き、ほかのコマンドは
// `<command> <題名>` のままにする。
// 複数の項目は見出しに ID を並べ、本文に 1 行ずつ ID と題名を書く（commitlint の行の上限に合わせて切る）。
export function defaultRegisterCommitMessage(
  command: string,
  results: readonly RegisterMutationResult[],
  context: { projectId?: string; locale?: OutputLocale } = {},
): string {
  // 変わった名前が分からない update は、ほかのコマンドと同じ形にする。
  const names =
    command === "update" ? [...new Set(results.flatMap((result) => result.changed ?? []))] : [];
  if (results.length === 1) {
    const result = results[0]!;
    const event = registerCommitEventOf(command, result.transition?.to);
    if (!event) {
      if (names.length > 0) {
        return registerUpdateSubject({ ...result, names, locale: context.locale });
      }
      return truncateCommitLine(`docs(register ${result.id}): ${command} ${flatTitle(result)}`);
    }
    return registerEventMessage({
      projectId: context.projectId,
      id: result.id,
      title: result.title,
      event,
      recordedEvent: command,
      locale: context.locale,
      ...result.transition,
    });
  }
  const ids = results.map((result) => result.id);
  const subject =
    names.length > 0
      ? registerBatchUpdateSubject({ ids, names, locale: context.locale })
      : truncateCommitLine(`docs(register): ${command} ${ids.join(", ")}`);
  const body = results.map((result) => truncateCommitLine(`- ${result.id}: ${flatTitle(result)}`));
  const trailers = registerCommitEventOf(command)
    ? [
        "",
        `${REGISTER_EVENT_TRAILER}: ${command}`,
        ...results.map((result) => registerRefsLine(context.projectId, result.id)),
      ]
    : [];
  return `${subject}\n\n${[...body, ...trailers].join("\n")}`;
}

function resultIds(results: readonly RegisterMutationResult[]): string {
  return results.map((result) => result.id).join(", ");
}

// The checks and the views read the same tickets, so they share one read of them (PJR-8AT2).
function rebuildRegisterViews(paths: RegisterPaths): void {
  withRegisterItemDocsSnapshot(() => rebuildRegisterViewsFromSnapshot(paths));
}

function rebuildRegisterViewsFromSnapshot(paths: RegisterPaths): void {
  const validation = validateRegisterItemDocs(paths.projectRegisterPath);
  const derivationErrors = [
    ...validateDerivedFromDocs(paths),
    ...validateRegisterDependencyDocs(paths),
  ];
  const eventErrors = validateRegisterEventDocs(
    paths.projectRegisterPath,
    paths.registerDateTimeZone,
  );
  if (validation.errors.length > 0 || derivationErrors.length > 0 || eventErrors.length > 0) {
    throw new Error(
      `Invalid register item files:\n${[
        ...validation.errors,
        ...derivationErrors,
        ...eventErrors,
      ].join("\n")}`,
    );
  }
  writeDerivedViews(paths, "all");
}

// 派生ビューは非追跡で、戻した記帳の内容を表示し続ける。作り直せなくても個票は戻っているので警告に留める。
function rebuildViewsAfterRollback(paths: RegisterPaths): void {
  try {
    rebuildRegisterViews(paths);
  } catch (error) {
    process.stderr.write(
      `warning: could not rebuild register views after the rollback; run specdojo register build: ` +
        `${error instanceof Error ? error.message : String(error)}\n`,
    );
  }
}

function isGeneratedRegisterPath(repoRoot: string, paths: RegisterPaths, path: string): boolean {
  const normalized = path.replaceAll("\\", "/");
  const generatedPrefixes = [paths.generatedPath, paths.controlsGeneratedPath].map(
    (target) => `${repoRelative(repoRoot, target)}/`,
  );
  return (
    normalized === ".specdojo/doc-index.json" ||
    generatedPrefixes.some((prefix) => normalized.startsWith(prefix))
  );
}

async function commitRegisterMutation(
  repoRoot: string,
  paths: RegisterPaths,
  command: string,
  results: readonly RegisterMutationResult[],
  preexisting: ReadonlySet<string>,
  rollback: CommitRollback,
  message?: readonly string[],
): Promise<void> {
  const targets = new Set(rollback.paths);
  // Only declared targets are committed, so the status is limited to them (PJR-00EK).
  const changed = worktreeStatusPaths(repoRoot, [...targets]).filter(
    (path) =>
      targets.has(path) &&
      !preexisting.has(path) &&
      !isGeneratedRegisterPath(repoRoot, paths, path),
  );
  const ids = resultIds(results);
  if (changed.length === 0) {
    process.stdout.write(`No register changes to commit for ${ids}.\n`);
    return;
  }

  // spawnSync delays JS signal callbacks until Git returns. Yield before committing and after
  // each commit so a pending interruption uses the same targeted rollback as a hook failure.
  let interrupted: NodeJS.Signals | undefined;
  const signals = ["SIGINT", "SIGTERM", "SIGHUP"] as const;
  const handlers = signals.map((signal) => {
    const handler = (): void => {
      interrupted = signal;
    };
    process.on(signal, handler);
    return handler;
  });
  const checkInterruption = async (): Promise<void> => {
    await setImmediate();
    if (interrupted)
      throw new Error(`Register commit interrupted by ${interrupted}; staged changes rolled back.`);
  };
  try {
    stageCommitTargets(repoRoot, changed);
    await checkInterruption();
    const staged = gitResult(repoRoot, ["diff", "--cached", "--quiet", "--", ...changed]);
    if (staged.status === 0) {
      process.stdout.write(`No register changes to commit for ${ids}.\n`);
      return;
    }
    if (staged.status !== 1) throw new Error("Failed to inspect staged register changes.");

    const commitMessage =
      registerCommitMessageFromParagraphs(message, ids) ??
      defaultRegisterCommitMessage(command, results, {
        projectId: paths.projectId,
        locale: paths.locale,
      });
    // --only は初回・amend とも指定し、開始前からある staged 変更を混ぜない。
    rollback.beforeCommit();
    gitOutputWithHookFailure(repoRoot, ["commit", "--only", "-m", commitMessage, "--", ...changed]);
    rollback.afterCommit();
    // hook の整形は一時 index にだけ入る。HEAD と一致した対象を index でも HEAD へ戻し、
    // 整形前の内容を staged のまま残さない（PJR-Y3XS）。
    restoreIndexAfterPathspecCommit(repoRoot, changed);
    await checkInterruption();

    for (let attempt = 0; attempt < REGISTER_COMMIT_STABILIZATION_ATTEMPTS; attempt++) {
      const remaining = worktreeStatusPaths(repoRoot, changed).filter((path) =>
        changed.includes(path),
      );
      if (remaining.length === 0) {
        const sha = gitOutput(repoRoot, ["rev-parse", "--short", "HEAD"]).trim();
        ackCommittedRegisterEvents(repoRoot, changed);
        process.stdout.write(`Committed: ${sha} (${ids})\n`);
        return;
      }
      stageCommitTargets(repoRoot, remaining);
      await checkInterruption();
      gitOutputWithHookFailure(repoRoot, [
        "commit",
        "--only",
        "--amend",
        "--no-edit",
        "--",
        ...remaining,
      ]);
      restoreIndexAfterPathspecCommit(repoRoot, remaining);
      await checkInterruption();
    }

    const remaining = worktreeStatusPaths(repoRoot, changed).filter((path) =>
      changed.includes(path),
    );
    if (remaining.length === 0) {
      const sha = gitOutput(repoRoot, ["rev-parse", "--short", "HEAD"]).trim();
      ackCommittedRegisterEvents(repoRoot, changed);
      process.stdout.write(`Committed: ${sha} (${ids})\n`);
      return;
    }
    throw new Error(
      `Register commit incomplete: target paths remained dirty after hook stabilization:\n` +
        remaining.map((path) => `  ${path}`).join("\n"),
    );
  } catch (error) {
    // 書きかけを残すと、次の記帳と exec run の始めの記帳が止まる（PJR-HPF7）。amend の失敗や
    // 中断も同じく、このコマンドの commit とファイルだけを始める前へ戻す。
    const failure = rollBackFailedCommit(rollback, `Register commit failed for ${ids}`, error);
    if (failure instanceof CommitRolledBackError) rebuildViewsAfterRollback(paths);
    await setImmediate();
    throw failure;
  } finally {
    signals.forEach((signal, index) => process.removeListener(signal, handlers[index]!));
  }
}

// Throws on failure so composite commands can stop before the next lifecycle step.
export async function runRegisterMutationInCurrentWorktree(
  command: string,
  opts: RegisterMutationOptions,
  mutations: RegisterMutations,
  requireCleanRegister = false,
): Promise<void> {
  const target =
    opts.commit && !opts.dryRun
      ? resolveRegisterBranchTarget(resolveRegisterPaths(opts).projectId)
      : undefined;
  if (!target) return runRegisterMutationLocally(command, opts, mutations, requireCleanRegister);
  await inRegisterBranch(target, async (worktree) => {
    const originalDirectory = process.cwd();
    try {
      process.chdir(worktree);
      ensureSyncWorktreeRegisterIndexes(worktree);
      await runRegisterMutationLocally(command, opts, mutations, true, target);
      pushRegisterBranch(target, worktree);
    } finally {
      process.chdir(originalDirectory);
    }
  });
}

// The lifecycle lock serializes writes to the root worktree with exec runs. A sync branch write
// only touches the branch's own worktree, which the branch lock already serializes, so it does not
// wait for a run's integration (PJR-8AT2). Develop's intake of the branch stays under that lock.
function withRegisterLifecycleLock(
  paths: RegisterPaths,
  opts: RegisterMutationOptions,
  command: string,
  syncTarget: RegisterBranchTarget | undefined,
  operation: () => Promise<void>,
): Promise<void> {
  if (syncTarget) return operation();
  if (!paths.executionPath) {
    throw new Error(`Execution path is not configured for project ${paths.projectId}`);
  }
  const mutex = new CrossProcessMutex(
    registerLifecyclePoolPath(paths.executionPath),
    {
      actor: registerLockActor(opts),
      label: `register ${command}`,
    },
    {
      onWait: () =>
        process.stdout.write("Waiting for the register lifecycle lock held by another operation\n"),
    },
  );
  return mutex.runExclusive(operation);
}

async function runRegisterMutationLocally(
  command: string,
  opts: RegisterMutationOptions,
  mutations: RegisterMutations,
  requireCleanRegister: boolean,
  syncTarget?: RegisterBranchTarget,
): Promise<void> {
  const paths = resolveRegisterPaths(opts);
  const list = mutationList(mutations);
  if (opts.dryRun) {
    withRegisterDryRun(paths, () => {
      for (const mutate of list) mutate({ paths, assertCommitTargetsClean: () => undefined });
    });
    return;
  }
  if (!opts.commit) {
    // Without --commit, items are written in order and the first failure stops the rest.
    for (const mutate of list) mutate({ paths, assertCommitTargetsClean: () => undefined });
    return;
  }

  const repoRoot = specdojoRootDir();
  await withRegisterLifecycleLock(paths, opts, command, syncTarget, async () => {
    // inRegisterBranch has just verified the whole sync worktree clean under the branch lock, so
    // the sync path reuses that scan instead of repeating it. Changes left outside the commit
    // targets are still caught by the full scan before the push (PJR-00EK).
    const preexisting = new Set(syncTarget ? [] : worktreeStatusPaths(repoRoot));
    const rollback = new CommitRollback(repoRoot);
    if (requireCleanRegister) {
      const registerPrefix = `${repoRelative(repoRoot, paths.projectRegisterPath)}/`;
      const dirtyRegisterPaths = [...preexisting].filter(
        (path) => path === registerPrefix.slice(0, -1) || path.startsWith(registerPrefix),
      );
      if (dirtyRegisterPaths.length > 0) {
        throw new Error(
          `Cannot add to project ${paths.projectId} because its register has uncommitted changes:\n` +
            dirtyRegisterPaths.map((path) => `  ${path}`).join("\n") +
            `\nCommit or discard these changes in ${repoRoot}, then run the command again.`,
        );
      }
    }
    // These paths are declared by add/update/transition/rename before they write. A repository
    // status delta also contains files created by concurrent schedule processes, so it is not
    // an ownership boundary for this commit.
    const assertCommitTargetsClean = (targets: readonly string[]): void => {
      const relativeTargets = targets.map((target) => repoRelative(repoRoot, target));
      if (syncTarget) assertRegisterBranchPaths(syncTarget, relativeTargets);
      const overlapping = relativeTargets.filter((target) => preexisting.has(target));
      if (overlapping.length === 0) {
        rollback.capture(relativeTargets);
        return;
      }
      throw new Error(
        `Cannot use --commit because register targets already have uncommitted changes:\n` +
          overlapping.map((path) => `  ${path}`).join("\n") +
          `\nCommit or discard these changes in ${repoRoot}, then run the command again.`,
      );
    };
    const results: RegisterMutationResult[] = [];
    try {
      // Each item write would rebuild every view; rebuild them once for the whole commit instead.
      withDeferredRegisterViews(() => {
        for (const mutate of list) results.push(mutate({ paths, assertCommitTargetsClean }));
      });
      rebuildRegisterViews(paths);
    } catch (error) {
      // One failed item writes none of them: the batch shares one commit (PJR-8AT2).
      const cause = error instanceof Error ? error.message : String(error);
      try {
        rollback.restoreFiles();
      } catch (restoreError) {
        // Keep the first failure: it names the files the command itself could not put back.
        const detail = restoreError instanceof Error ? restoreError.message : String(restoreError);
        const files = rollback.paths.map((path) => `  ${path}`).join("\n");
        throw new Error(
          `${cause}\nThe register changes could not be rolled back (${detail}). ` +
            `Check these files in ${repoRoot} and put them back before running the command again:\n` +
            files,
          { cause: error },
        );
      }
      if (list.length === 1) throw error;
      throw new Error(`Register ${command} wrote none of the ${list.length} items: ${cause}`, {
        cause: error,
      });
    }
    await commitRegisterMutation(
      repoRoot,
      paths,
      command,
      results,
      preexisting,
      rollback,
      opts.message,
    );
  });
}

async function runRegisterMutation(
  command: string,
  opts: RegisterMutationOptions,
  mutations: RegisterMutations,
): Promise<void> {
  try {
    const crossProjectTarget = resolveCrossProjectMutationTarget(command, opts);
    if (crossProjectTarget) {
      await inCrossProjectWorktree(crossProjectTarget, () =>
        runRegisterMutationInCurrentWorktree(command, opts, mutations, true),
      );
      return;
    }
    await runRegisterMutationInCurrentWorktree(command, opts, mutations, false);
  } catch (error) {
    printCommandError(error);
  }
}

// CLI で明示された日時オプションを UTC の秒精度へ正規化する。未指定は undefined を返し、
// 呼び出し側の既定値（実行時刻・プレースホルダ）へ委ねる。
function parseRegisterTimestampOption(
  value: string | undefined,
  label: string,
  placeholder: string,
): string | undefined {
  const text = value?.trim();
  if (!text) return undefined;
  if (text === placeholder) return placeholder;
  return normalizeRegisterTimestamp(text, label);
}

// git のパス限定（pathspec）はリポジトリルート起点の POSIX 表記で渡す。
function repoRelativePathspec(repoRoot: string, target: string): string {
  const value = relative(repoRoot, target);
  if (!value || value === ".." || value.startsWith(`..${sep}`)) {
    throw new Error(`Register directory is outside the repository root: ${target}`);
  }
  return value.split(sep).join("/");
}

// `--id PJR-AAAA PJR-BBBB` と `--id PJR-AAAA,PJR-BBBB` の両方を受け付ける。
function parseHistoryIds(values: string[] | undefined): string[] | undefined {
  if (!values || values.length === 0) return undefined;

  const ids: string[] = [];
  for (const value of values.flatMap((entry) => entry.split(/[\s,]+/))) {
    const id = value.trim().toUpperCase();
    if (id === "") continue;
    if (!PJR_ID_RE.test(id)) {
      throw new Error(`Invalid item ID: "${value}". Must match PJR-XXXX`);
    }
    if (!ids.includes(id)) ids.push(id);
  }
  return ids.length > 0 ? ids : undefined;
}

function actionFromLegacyHistory(
  kind: "added" | "updated" | "removed",
  changes: readonly { field: string; from: string; to: string }[],
): RegisterEventAction {
  if (kind === "added") return "add";
  const statusChange = changes.find((change) => change.field === "status");
  const status = statusChange?.to;
  if (
    statusChange &&
    TERMINAL_STATUSES_SET.has(statusChange.from) &&
    !TERMINAL_STATUSES_SET.has(statusChange.to)
  ) {
    return "reopen";
  }
  if (status === "in-progress") return "start";
  if (status === "waiting") return "wait";
  if (status === "review") return "review";
  if (status === "done" || status === "decided") return "close";
  if (status === "rejected") return "reject";
  if (status === "deferred") return "defer";
  const idChange = changes.some((change) => change.field === "id");
  if (idChange) return "renumber";
  return "update";
}

// Git 履歴から復元した1件の変更を Register event へ変換する。状態連鎖を成立させるための
// 接続処理を含むため、移行本体から切り離して単体で検証できるようにしている。
export function legacyHistoryEventToRegisterEvent(
  historyEvent: {
    id: string;
    commit: string;
    date: string;
    author: string;
    subject: string;
    kind: "added" | "updated" | "removed";
    changes: readonly { field: string; from: string; to: string }[];
  },
  context: { isFirst: boolean; currentStatus: string | null; fallbackStatus: string },
): RegisterEventV1 {
  // 過去の revision には、山括弧のエスケープ規約（PJR-B1SJ / PJR-ZWMH）より前に書かれた
  // `<domain>` のようなプレースホルダが素のまま残っている。event へ写すと個票 frontmatter の
  // 検証に落ちるため、現行の規約に合わせてインラインコードで囲んでから記録する。
  const escape = (text: string): string => inlineCodeAnglePlaceholders(text);
  const statusChange = historyEvent.changes.find((change) => change.field === "status");
  // 同じ個票が Git 履歴上で複数回 `added` として現れることがある。worktree のブランチで
  // 作成した個票が統合ブランチへ再度追加された場合などで、走査は両方の commit を見る。
  // 起票は状態連鎖の起点であり1件しか置けないため、2件目以降は追加ではなく更新として扱う。
  const kind = historyEvent.kind === "added" && !context.isFirst ? "updated" : historyEvent.kind;
  // 再追加の差分は「無」との比較になるため status の from が空になる。空のときは直前の
  // event の到達状態へ接続し、状態連鎖が途切れないようにする。
  const fromStatus: string | null =
    kind === "added" ? null : statusChange?.from || context.currentStatus || context.fallbackStatus;
  const toStatus: string = statusChange?.to ?? fromStatus ?? context.fallbackStatus;
  return {
    v: 1,
    id: deterministicRegisterEventId(
      `${historyEvent.commit}\0${historyEvent.id}\0${JSON.stringify(historyEvent.changes)}`,
    ),
    ts: normalizeRegisterTimestamp(historyEvent.date, "legacy event date"),
    action: actionFromLegacyHistory(kind, historyEvent.changes),
    actor: historyEvent.author.trim() || "git-author-unknown",
    from_status: fromStatus,
    to_status: toStatus,
    reason:
      escape(historyEvent.subject.trim()) || `migrated from ${historyEvent.commit.slice(0, 7)}`,
    // 再追加を更新として扱う場合、status の差分は「無 -> open」のまま残ると from_status /
    // to_status と食い違う。接続先の状態に合わせ、実際に変化していなければ差分から落とす。
    changes: historyEvent.changes.flatMap((change) => {
      const from = change.field === "status" ? (fromStatus ?? change.from) : change.from;
      if (change.field === "status" && from === change.to) return [];
      return [
        {
          field: change.field as RegisterEventV1["changes"][number]["field"],
          from: escape(from),
          to: escape(change.to),
        },
      ];
    }),
    legacy_commit: historyEvent.commit,
  };
}

// ================================
// Command Registration
// ================================

const REGISTER_COMMAND_DEPENDENCIES: RegisterCommandDependencies = {
  registerTopicPattern: REGISTER_TOPIC_RE,
  validBuildScopes: VALID_BUILD_SCOPES,
  addProjectOption,
  addRegisterCommitOptions,
  applyItemUpdate,
  assertRegisterItemCommitTargetsClean,
  assertTerminalOperationAllowed,
  atomicWriteFile,
  buildRegisterItemContent,
  derivedTopicNeedsWarning,
  generateDerivedViewFiles,
  loadItemForUpdate,
  loadRegisterItems,
  parseHistoryIds,
  parseRegisterTimestampOption,
  planRegisterItem,
  planRenumber,
  planRetopic,
  printCommandError,
  printDerivedTopicWarning,
  registerEventActor,
  renumberPjrItem,
  repoRelativePathspec,
  resolveRegisterPaths,
  retopicPjrItem,
  runRegisterMutation,
  slugify,
  ticketTopicFromFilename,
  updateTicketStatusForItem,
  writeDerivedViews,
};

export function registerRegisterCommands(
  program: Command,
  overrides?: Partial<RegisterCommandDependencies>,
): void {
  const dependencies = overrides
    ? { ...REGISTER_COMMAND_DEPENDENCIES, ...overrides }
    : REGISTER_COMMAND_DEPENDENCIES;
  const reg = program.command("register").description("Project register (pjr-index.md) commands");
  registerCreateCommands(reg, dependencies);
  registerTransitionCommands(reg, dependencies);
  registerUpdateCommand(reg, dependencies);
  registerMaintenanceCommands(reg, dependencies);
  registerBranchCommands(reg, dependencies);
  registerTriageCommand(reg, dependencies);
  registerChangesCommand(reg);
  registerLogCommand(reg, dependencies);
  registerShowCommand(reg, dependencies);
}
