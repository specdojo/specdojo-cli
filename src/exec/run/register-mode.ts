import { registerDependencyBlockReason } from "../../register/dependency.js";
import {
  registerExecutionBlockReason,
  registerUnknownFieldBlockReason,
} from "../../register/execution.js";
import { existsSync, readFileSync } from "node:fs";
import { relative } from "node:path";
import { loadRegisterItems, resolveRegisterPaths } from "../../register/register.js";
import { describeReadDeny, findAgentReadDeny } from "../../shared/agent-read-deny.js";
import {
  getOutputLocale,
  readConfigUnvalidated,
  resolveAgentMember,
  specdojoRootDir,
} from "../../shared/specdojo-config.js";
import { unescapeMarkdownCell } from "../../shared/text.js";
import { assertWorktreeBaseWritable } from "../../shared/worktree-base-access.js";
import { loadExecDefaultsConfig, ProviderConcurrencyGate } from "../agent-config.js";
import { buildInPlaceStem } from "../plans.js";
import { activateResolvedProjectPaths, resolveProjectPaths } from "../project.js";
import { findResumableRegisterRun } from "../register-resume.js";
import {
  formatRegisterRunSummary,
  parseRegisterIds,
  parseRegisterSelectionFilter,
  registerRunExitCode,
  requireRunnableRegisterItem,
  resolveRegisterRunTarget,
  selectRegisterItems,
  ticketPathFromItem,
  type RegisterFailureMode,
  type RegisterItemSummary,
} from "../register.js";
import { TERMINAL_STATUSES_SET } from "../../register/item.js";
import { findRunRecord, taskRecordPaths } from "../run-records.js";
import { qualifyTaskId } from "../shared.js";
import { CrossProcessMutex } from "../slot-lock.js";
import { findExecWorktree, resolveWorktreeBase } from "../worktree.js";
import { loadRosterForExecutionPath } from "./agent.js";
import { execLifecyclePoolPath, execLocksDir, reportNothingRanToQueue } from "./lock.js";
import { isUnstartedScopeReservation } from "./change-scope-state.js";
import {
  ChangeScopeGate,
  inferChangeScope,
  readOnlyChangeScope,
  parseUnknownScopePolicy,
  scopePlanMetadata,
  type ChangeScopeLease,
} from "./change-scope.js";
import {
  applyRegisterDifficultyRouting,
  isRegisterPipelineRequested,
  parseRegisterExecutorSelection,
  resolveRegisterCommand,
  resolveRegisterPipelineCommand,
  runSingleRegisterItem,
  selectedRegisterExecutor,
  type RegisterRunContext,
} from "./register-core.js";
import { resolveRegisterPostReviewAgents } from "./register-post-review.js";
import {
  registerExecutorResumeBlocker,
  resumeRunIntegrationBranches,
  resumeSingleRegisterItemWorktree,
} from "./register-resume.js";
import { runSingleRegisterItemWorktree } from "./register-worktree.js";
import { rebuildRootRegisterViews } from "./register-state.js";
import { refusesNewWork } from "./refused-git.js";
import { DeferredSyncIntake, reportItemsAwaitingIntake } from "./sync-intake.js";
import {
  configuredWorktreeBase,
  parseParallel,
  resolveExecDefaultsPath,
  resolvePinnedRateLimitRunOptions,
  runCompletionDrivenWorkerPool,
  type AsyncLock,
  type RunOpts,
} from "./shared.js";

// この実行で起動し得る agent の provider。再開で agent を指定しないときは pipeline の状態に
// 記録した agent を使うため絞れず、undefined（すべての provider の設定を調べる）を返す。
function registerRunProviders(
  roster: ReturnType<typeof loadRosterForExecutionPath>,
  opts: RunOpts,
  execDefaults: ReturnType<typeof loadExecDefaultsConfig>,
  postReviewAgents: ReturnType<typeof resolveRegisterPostReviewAgents> | undefined,
): Set<string> | undefined {
  const named = [opts.by, opts.executorBy, opts.reporterBy];
  if (opts.resume && !named.some(Boolean)) return undefined;
  const automatic =
    opts.by?.trim() || opts.executorBy || opts.reporterBy
      ? undefined
      : resolveRegisterPipelineCommand(roster, opts, execDefaults);
  const agents = [
    ...[automatic, postReviewAgents].flatMap((pipeline) =>
      pipeline ? [pipeline.executor, pipeline.reporterCandidates[0]] : [],
    ),
    ...[...named, opts.fallbackExecutorBy, opts.fallbackReporterBy].map((nickname) =>
      nickname ? resolveAgentMember(roster, nickname) : undefined,
    ),
  ];
  return new Set(agents.flatMap((agent) => (agent?.provider ? [agent.provider] : [])));
}

// register 項目の実行（複数ID）。in-place モードは指定順に1件ずつ直列実行し、各IDが plan/result
// 生成・start・agent実行・review/waiting 遷移まで完結してから次へ進む。worktree モードは成果物を
// worktree に隔離し、状態遷移を root で直列化する（--parallel で並列化可能）。失敗時は
// failureMode（stop: 残りを skip / continue: 継続）に従う。最後にID別の成否・状態遷移・
// commit結果を一覧表示し、いずれかが failure ならプロセス終了コードへ反映する。
export async function runRegisterMode(opts: RunOpts): Promise<void> {
  const resolvedPaths = resolveProjectPaths({ project: opts.project });
  activateResolvedProjectPaths(resolvedPaths);
  const { schedulePath, executionPath } = resolvedPaths;
  const repoRoot = specdojoRootDir();
  const projectId = resolvedPaths.projectId ?? opts.project ?? process.env.SPECDOJO_PROJECT ?? "";
  if (!projectId) {
    throw new Error(
      "--register requires a project id. Use --project <id> or set current_project in specdojo.config.json.",
    );
  }

  const selectionFilter = opts.registerFilter
    ? parseRegisterSelectionFilter({
        types: opts.registerTypes,
        priorities: opts.registerPriorities,
        statuses: opts.registerStatuses,
        limit: opts.registerLimit,
      })
    : undefined;
  const registerPaths = resolveRegisterPaths({ project: projectId });
  let blockedCount = 0;
  const selectedIds = selectionFilter
    ? selectRegisterItems(
        loadRegisterItems(registerPaths).map((view) => view.item),
        { ...selectionFilter, limit: undefined },
      )
        .filter((item) => {
          const reason = registerExecutionBlockReason(registerPaths, item);
          if (!reason) return true;
          process.stdout.write(`Skipping ${item.id}: ${reason}\n`);
          blockedCount += 1;
          return false;
        })
        .slice(0, selectionFilter.limit)
        .map((item) => item.id)
    : undefined;
  const { ids: requestedIds, duplicates } = selectedIds
    ? { ids: selectedIds, duplicates: [] }
    : parseRegisterIds(opts.register);
  // A real run has already taken the sync branches in; a dry run only tells which items are there.
  const awaitingIntake: ReadonlySet<string> =
    opts.dryRun && !selectionFilter
      ? reportItemsAwaitingIntake(projectId, requestedIds)
      : new Set<string>();
  const incompatible: RegisterItemSummary[] = [];
  const ids = requestedIds.filter((id) => {
    if (awaitingIntake.has(id)) return false;
    const { registerPaths: paths, item } = resolveRegisterRunTarget(projectId, id);
    const reason = registerUnknownFieldBlockReason(paths, item);
    if (!reason) return true;
    if (!selectionFilter && requestedIds.length === 1) throw new Error(reason);
    process.stdout.write(`Skipping ${id}: ${reason}\n`);
    incompatible.push({
      id,
      title: item.title,
      outcome: "skipped",
      transition: "none",
      commit: "skipped",
      reason,
    });
    return false;
  });
  if (!selectionFilter) {
    for (const id of ids) {
      const target = resolveRegisterRunTarget(projectId, id);
      const reason = registerDependencyBlockReason(target.registerPaths, target.item);
      if (reason) throw new Error(`Cannot run ${id}: ${reason}`);
    }
  }
  const executorSelection = parseRegisterExecutorSelection(opts.executorBy, requestedIds);
  if (requestedIds.length === 0) {
    process.stdout.write("No matching register items.\n");
    if (blockedCount > 0) reportNothingRanToQueue();
    return;
  }
  for (const duplicate of duplicates) {
    process.stdout.write(`Skipping duplicate register item id: ${duplicate}\n`);
  }
  if (ids.length === 0) {
    if (incompatible.length > 0) {
      process.stdout.write(`${formatRegisterRunSummary(incompatible)}\n`);
      reportNothingRanToQueue();
    }
    return;
  }
  const failureMode: RegisterFailureMode = opts.onFailure
    ? (opts.onFailure as RegisterFailureMode)
    : "stop";
  const roster = loadRosterForExecutionPath(executionPath);
  const execDefaults = loadExecDefaultsConfig(
    resolveExecDefaultsPath(opts, schedulePath),
    executionPath,
  );
  const optsForItem = (pjrId: string): RunOpts => {
    const { item } = resolveRegisterRunTarget(projectId, pjrId);
    const itemOptions: RunOpts = {
      ...opts,
      executorBy: selectedRegisterExecutor(executorSelection, pjrId),
    };
    const routed = applyRegisterDifficultyRouting(item, itemOptions, execDefaults);
    // A resume without explicit stage overrides must keep the actors recorded in pipeline state.
    // The route still supplies recovery behavior and fallbacks for those pinned actors.
    return opts.resume
      ? {
          ...routed,
          executorBy: itemOptions.executorBy,
          reporterBy: itemOptions.reporterBy,
        }
      : routed;
  };
  // Validate every item's effective stages and recovery before creating any worktree or changing
  // register state. CLI overrides can make a routed fallback identical to the primary agent.
  if (!opts.resume) {
    for (const pjrId of ids) {
      const itemOpts = optsForItem(pjrId);
      if (
        (itemOpts.executorBy && !itemOpts.reporterBy) ||
        (!itemOpts.executorBy && itemOpts.reporterBy)
      ) {
        throw new Error(
          "--register pipeline execution requires both --executor-by and --reporter-by, either explicitly or from the item's difficulty route.",
        );
      }
      if (itemOpts.executorBy || itemOpts.reporterBy) {
        const agents = resolveRegisterPipelineCommand(roster, itemOpts, execDefaults);
        if (itemOpts.executorBy) {
          resolvePinnedRateLimitRunOptions(
            itemOpts,
            execDefaults,
            roster,
            "executor",
            agents.executor,
          );
        }
        if (itemOpts.reporterBy) {
          resolvePinnedRateLimitRunOptions(
            itemOpts,
            execDefaults,
            roster,
            "reporter",
            agents.reporterCandidates[0]!,
          );
        }
      }
    }
  }
  const useWorktree = !!opts.worktree;
  const postReviewAgents = opts.postReview
    ? resolveRegisterPostReviewAgents(roster, opts, execDefaults)
    : undefined;
  // agent が個票を読めないと、完了条件を知らないまま作業する。agent の起動も状態の変更もする前に
  // 止める（PJR-7F1M）。
  for (const pjrId of ids) {
    const { item, registerPaths: paths } = resolveRegisterRunTarget(projectId, pjrId);
    const ticket = ticketPathFromItem(item, paths.projectRegisterPath);
    if (!ticket) continue;
    const path = relative(repoRoot, ticket).replace(/\\/gu, "/");
    // どの provider も拒まなければ、agent を解決しない。
    if (!findAgentReadDeny(repoRoot, path)) continue;
    const providers = registerRunProviders(
      roster,
      optsForItem(pjrId),
      execDefaults,
      postReviewAgents,
    );
    const deny = findAgentReadDeny(repoRoot, path, providers);
    if (!deny) continue;
    throw new Error(
      `Cannot run ${item.id}: agents cannot read the ticket ${path}: ${describeReadDeny(deny)}. ` +
        `Rename it with \`specdojo register update --project ${projectId} --id ${item.id} ` +
        "--topic <new-topic>`, commit the change, and run again.",
    );
  }
  const parallel = parseParallel(opts.parallel);
  const worktreeBase = resolveWorktreeBase(
    repoRoot,
    opts.worktreeBase,
    configuredWorktreeBase(schedulePath),
  );

  if (opts.dryRun && opts.resume) {
    process.stdout.write(`[dry-run] resume pipeline for register items: ${ids.join(", ")}\n`);
    for (const pjrId of ids) {
      const { item } = resolveRegisterRunTarget(projectId, pjrId);
      requireRunnableRegisterItem(item);
      const worktree = findExecWorktree(repoRoot, qualifyTaskId(projectId, item.id));
      const lookup = findResumableRegisterRun({
        repoRoot,
        worktreePath: worktree?.path ?? repoRoot,
        executionPath,
        taskId: item.id,
        ...(opts.resumeFrom === "executor" ? { resumeFrom: "executor" } : {}),
      });
      if (!worktree && lookup.kind === "resumable" && lookup.target.stage !== "prepare") {
        process.stdout.write(`[dry-run]   ${item.id}: no exec worktree — not resumable\n`);
        continue;
      }
      if (lookup.kind === "resumable") {
        try {
          resumeRunIntegrationBranches(schedulePath, lookup.target, opts.integrationBranch);
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error);
          process.stdout.write(`[dry-run]   ${item.id}: not resumable (${reason})\n`);
          continue;
        }
      }
      const blocker =
        worktree && lookup.kind === "resumable"
          ? registerExecutorResumeBlocker({
              projectId,
              itemId: item.id,
              worktree,
              target: lookup.target,
              context: { repoRoot, schedulePath, executionPath },
            })
          : undefined;
      if (blocker) {
        process.stdout.write(`[dry-run]   ${item.id}: not resumable (${blocker})\n`);
        continue;
      }
      process.stdout.write(
        lookup.kind === "resumable"
          ? `[dry-run]   ${item.id}: resume the ${lookup.target.stage} stage of run ${lookup.target.runId} in ${worktree?.path ?? "a new worktree"}\n`
          : `[dry-run]   ${item.id}: not resumable (${lookup.reason})\n`,
      );
    }
    return;
  }

  if (opts.dryRun) {
    const modeLabel = useWorktree
      ? `worktree${parallel > 1 ? `, parallel: ${parallel}` : ", serial"}`
      : "in-place, serial";
    process.stdout.write(
      `[dry-run] register items (${modeLabel}): ${ids.join(", ")}  [on-failure: ${failureMode}, commit: ${useWorktree ? "always (worktree)" : opts.registerCommit ? "per-id" : "off"}]\n`,
    );
    const pipelineMode = isRegisterPipelineRequested(opts);
    for (const pjrId of ids) {
      const itemOpts = optsForItem(pjrId);
      const { item } = resolveRegisterRunTarget(projectId, pjrId);
      const category = requireRunnableRegisterItem(item);
      const stem = buildInPlaceStem(pjrId.toUpperCase());
      process.stdout.write(
        `[dry-run] register item: ${item.id} — ${unescapeMarkdownCell(item.title)}  [${item.type}/${category}]\n`,
      );
      if (pipelineMode) {
        const { executor, reporterCandidates } = resolveRegisterPipelineCommand(
          roster,
          itemOpts,
          execDefaults,
        );
        process.stdout.write(`[dry-run]   executor: ${executor.actor}\n`);
        process.stdout.write(`[dry-run]   executor command: ${executor.command}\n`);
        process.stdout.write(`[dry-run]   reporter: ${reporterCandidates[0]?.actor}\n`);
        process.stdout.write(`[dry-run]   reporter command: ${reporterCandidates[0]?.command}\n`);
      } else {
        const { command, actor } = resolveRegisterCommand(item, roster, itemOpts, execDefaults);
        process.stdout.write(`[dry-run]   actor: ${actor}\n`);
        process.stdout.write(`[dry-run]   command: ${command}\n`);
      }
      process.stdout.write(
        `[dry-run]   plan: ${taskRecordPaths(executionPath, item.id, stem).plan}\n`,
      );
      if (postReviewAgents) {
        process.stdout.write(
          `[dry-run]   post-review executor: ${postReviewAgents.executor.actor}\n`,
        );
        process.stdout.write(
          `[dry-run]   post-review reporter: ${postReviewAgents.reporterCandidates[0]?.actor}\n`,
        );
      }
    }
    process.stdout.write(
      `[dry-run] cwd: ${useWorktree ? `${worktreeBase}/<worktree>` : repoRoot}\n`,
    );
    process.stdout.write(
      `[dry-run] transitions: start (in-progress) → review on success / waiting on failure${postReviewAgents ? "; after integration, post-review closes eligible todo/issue items or returns incomplete items to waiting" : ""}\n`,
    );
    return;
  }

  // Stop before any item starts, so the items keep their state. A resume may use an existing
  // worktree, so it is checked only when a worktree is made (ensureExecWorktree).
  if (useWorktree && !opts.resume) {
    assertWorktreeBaseWritable(worktreeBase, {
      locale: getOutputLocale(readConfigUnvalidated(repoRoot)),
    });
  }

  const context: RegisterRunContext = {
    projectId,
    schedulePath,
    executionPath,
    ...(resolvedPaths.catalogPath ? { catalogPath: resolvedPaths.catalogPath } : {}),
    ...(resolvedPaths.rolesPath ? { rolesPath: resolvedPaths.rolesPath } : {}),
    ...(resolvedPaths.viewpointsPath ? { viewpointsPath: resolvedPaths.viewpointsPath } : {}),
    ...(resolvedPaths.projectContext ? { projectContext: resolvedPaths.projectContext } : {}),
    repoRoot,
    roster,
    execDefaults,
    // provider の max_concurrency は、同じ project の exec run（主 run と --join run）を跨いで
    // ロックディレクトリの枠で統制する。
    providerConcurrencyGate: new ProviderConcurrencyGate(execDefaults, execLocksDir(executionPath)),
    registerCommit: !!opts.registerCommit,
    postReview: !!opts.postReview,
    worktree: useWorktree,
    worktreeBase,
    ...(useWorktree ? { deferredIntake: new DeferredSyncIntake(projectId) } : {}),
  };

  // An agent that changed the Git config stops the items that have not started, whatever
  // --on-failure says: each of them needs Git before its agent starts.
  let gitRefused = false;
  const stopsForRefusedGit = (): boolean => (gitRefused ||= refusesNewWork(repoRoot));
  const skippedSummary = (pjrId: string): RegisterItemSummary => ({
    id: pjrId,
    title: "-",
    outcome: "skipped",
    transition: "none",
    commit: "skipped",
    reason: gitRefused
      ? "stopped because the Git config changed during the run"
      : "stopped after an earlier failure (--on-failure stop)",
  });

  const summaries: RegisterItemSummary[] = [];
  // 再開は既存 worktree の reporter 段だけを実行する。それ以外の経路（plan 生成・executor 実行）
  // は通らないため、通常実行と同じ並列・直列の枠だけを共有する。
  const scopeGate = new ChangeScopeGate(
    executionPath,
    parseUnknownScopePolicy(opts.unknownScope),
    {},
    (blockerId) => {
      try {
        return TERMINAL_STATUSES_SET.has(
          resolveRegisterRunTarget(projectId, blockerId).item.status,
        );
      } catch {
        return false;
      }
    },
    (item) => isUnstartedScopeReservation({ item, projectId, repoRoot, schedulePath }),
  );
  const runItem = async (
    pjrId: string,
    lifecycleLock?: AsyncLock,
  ): Promise<RegisterItemSummary> => {
    const { item, registerPaths: paths } = resolveRegisterRunTarget(projectId, pjrId);
    const ticket = ticketPathFromItem(item, paths.projectRegisterPath);
    const planPath = findRunRecord(executionPath, "plan", pjrId);
    const plan = planPath && existsSync(planPath) ? readFileSync(planPath, "utf8") : "";
    const metadata = scopePlanMetadata(plan);
    const scope = item.readOnly
      ? readOnlyChangeScope()
      : inferChangeScope({
          targets: [...new Set([...(item.targets ?? []), ...(metadata.targets ?? [])])],
          approach: item.approach ?? metadata.approach,
          targetPath: item.targetPath,
          text: [ticket && existsSync(ticket) ? readFileSync(ticket, "utf8") : "", plan],
          projectId,
          repoRoot,
          catalogPath: context.catalogPath,
          schedulePath,
        });
    let lease: ChangeScopeLease | undefined;
    let integrated = false;
    let prepared = false;
    try {
      // Wait outside the lifecycle lock: its holder must be able to integrate and release us.
      lease = await scopeGate.acquire(pjrId, scope);
      // A retry may fail before setup while still owning an older unintegrated worktree.
      prepared = !!findExecWorktree(repoRoot, qualifyTaskId(projectId, pjrId));
      const itemOpts = {
        ...optsForItem(pjrId),
        changeScopeWaits: lease.waits,
        onScopePrepared: () => {
          prepared = true;
        },
        onScopeIntegrated: async () => {
          integrated = true;
          await lease?.finish(true);
        },
      };
      const summary = opts.resume
        ? await resumeSingleRegisterItemWorktree(context, itemOpts, pjrId, lifecycleLock)
        : await runSingleRegisterItemWorktree(context, itemOpts, pjrId, lifecycleLock);
      integrated ||= summary.outcome === "success";
      return summary;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      process.stderr.write(`${reason}\n`);
      return {
        id: pjrId,
        title: item.title,
        outcome: "failure",
        transition: "none",
        commit: "off",
        reason,
      };
    } finally {
      if (prepared || integrated) await lease?.finish(integrated);
      else await lease?.cancelPreparation();
    }
  };

  // worktree 実行の root 側の手順（start 遷移・checkpoint・merge・wait commit・派生ビューの
  // 再生成）は、同じ project の別プロセス（--join run）とも重ならないよう、ロックディレクトリの
  // mutex で直列化する。一方の run が root に記帳ファイルを書いている途中で、もう一方の統合が
  // 始まらない。直列実行でも別プロセスと重なり得るため、並列・直列の両方で使う。
  const lifecycleLock: AsyncLock | undefined = useWorktree
    ? new CrossProcessMutex(
        execLifecyclePoolPath(executionPath),
        { actor: opts.by ?? "exec-run", label: ids.join(",") },
        {
          onWait: () =>
            process.stdout.write(
              "  Waiting for the register lifecycle lock held by another exec run\n",
            ),
        },
      )
    : undefined;

  // PJR-KCDX: 成功した統合が見送った sync ブランチの取り込みを、run の終わりに 1 回で行う。項目の
  // 途中で例外が出ても、統合済みの項目の記帳を統合先へ入れてから抜ける。
  let intakeFailure: string | undefined;
  const flushDeferredIntake = async (): Promise<void> => {
    const flush = (): void => {
      const waiting = context.deferredIntake?.flush() ?? [];
      if (waiting.length > 0) rebuildRootRegisterViews(projectId, waiting.join(", "));
    };
    try {
      if (lifecycleLock) await lifecycleLock.runExclusive(flush);
      else flush();
    } catch (error) {
      intakeFailure = error instanceof Error ? error.message : String(error);
      process.stderr.write(`${intakeFailure}\n`);
    }
  };

  try {
    if (useWorktree && parallel > 1) {
      // 並列実行: 成果物は worktree ごとに隔離し、状態遷移は lifecycleLock で直列化する。
      // stop 指定でも実行中の項目は完走し、未着手の残りだけを skipped にする。
      const queue = [...ids];
      const byId = new Map<string, RegisterItemSummary>();
      let stop = false;
      await runCompletionDrivenWorkerPool<string, RegisterItemSummary>({
        maxParallel: parallel,
        fillSlots: (openSlots) =>
          stop || queue.length === 0 || stopsForRefusedGit() ? [] : queue.splice(0, openSlots),
        runItem: (pjrId) => runItem(pjrId, lifecycleLock),
        onSettled: (pjrId, summary) => {
          byId.set(pjrId, summary);
          if (summary.outcome === "failure" && failureMode === "stop") {
            stop = true;
            return { stop: true };
          }
        },
      });
      for (const pjrId of ids) summaries.push(byId.get(pjrId) ?? skippedSummary(pjrId));
    } else {
      let stopped = false;
      for (const pjrId of ids) {
        if (stopped || stopsForRefusedGit()) {
          summaries.push(skippedSummary(pjrId));
          continue;
        }
        const summary = useWorktree
          ? await runItem(pjrId, lifecycleLock)
          : await runSingleRegisterItem(context, optsForItem(pjrId), pjrId);
        summaries.push(summary);
        if (summary.outcome === "failure" && failureMode === "stop") stopped = true;
      }
    }
  } finally {
    await flushDeferredIntake();
  }

  summaries.push(...incompatible);
  summaries.sort((a, b) => requestedIds.indexOf(a.id) - requestedIds.indexOf(b.id));
  process.stdout.write(`${formatRegisterRunSummary(summaries)}\n`);
  if (intakeFailure) process.exitCode = 1;
  const exitCode = registerRunExitCode(summaries);
  if (exitCode !== 0) process.exitCode = exitCode;
  // A dependency may have changed while the items waited for the lock.
  else if (summaries.every((summary) => summary.outcome === "skipped")) reportNothingRanToQueue();
}
