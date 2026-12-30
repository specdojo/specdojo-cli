import { scheduleTaskContext } from "../shared/schedule-task-id.js";
import { localProjectIds } from "../shared/local-projects.js";
import { type Command, Option } from "commander";
import { existsSync } from "node:fs";
import { join, resolve as pathResolve } from "node:path";
import { validateCatalogLocalIds, validateRulebookKata } from "../catalog/build.js";
import { resolveRegisterPaths } from "../register/core.js";
import { loadRegisterItemDocs } from "../register/item.js";
import {
  assertValidExecActor,
  getOutputLocale,
  getProjectExecutionPath,
  getProjectRegisterPath,
  getProjectRoutinesPath,
  loadConfig,
  specdojoRootDir,
} from "../shared/specdojo-config.js";
import { formatLocalConfigLines } from "../shared/local-config.js";
import {
  DEFAULT_EVENT_MESSAGES,
  knownOwnerLabelsForOpts,
  addCommonAddOptions,
  addCompletionOwnerOptions,
  addForceOption,
  addLockOptions,
  addOwnerOptions,
  addProjectOptions,
  addTakeOverOption,
  ensureActorCanClaimNext,
  findRosterMember,
  loadRosterForOpts,
  loadValidatedExecState,
  parseApproach,
  parseTaskMode,
  printCommandError,
  resolveClaimOwner,
  resolveForceOverride,
  resolveProjectContext,
  resolveProjectId,
  resolveSchedulerStrategy,
  runLockedEventCommand,
  runReleaseAllBlocked,
  assertClaimRecordPathBudget,
  scaffoldClaimResult,
  type LockedEventAction,
} from "./core.js";
import {
  acquireSchedulerLockAsync,
  canBlockTask,
  canCancelTask,
  canClaimTask,
  canCompleteTask,
  canReopenTask,
  canUnblockTask,
  claimOwnerOf,
  computeReadyIds,
  readAllEventFiles,
  releaseSchedulerLock,
  type SchedulerLock,
  schedulerLockPath,
  writeEventFile,
} from "./events.js";
import { noProductChangeWarnings } from "./executor-outcome-checks.js";
import { proxyCompletionBlockReason } from "./completion-owner.js";
import {
  scheduledFinalizeCompletionBlockReason,
  scheduledFinalizeJudgementNotice,
} from "./finalize-gate.js";
import { finalizeRequiresApproval } from "../shared/finalize-config.js";
import { registerExecHandoffCommands } from "./handoff.js";
import {
  archivePlan,
  buildInPlaceStem,
  generateDeliverablePlan,
  generateSinglePlan,
  resolveDeliverableTarget,
  stemFromPlanPath,
} from "./plans.js";
import { markPlannedRun } from "./planned-run.js";
import { eventsDirForProject, generatedDirForProject } from "./project.js";
import { generateRegisterPlan, normalizePjrId, resolveRegisterRunTarget } from "./register.js";
import {
  registerCycleCommand,
  registerResumeCommand,
  registerRunCommand,
  registerSlotsCommand,
} from "./run/run.js";
import { intakeSyncBranches } from "./run/sync-intake.js";
import { readReadySnapshot } from "./schedule/ready.js";
import { registerShortenRunDirsCommand } from "./shorten-run-dirs.js";
import { registerMoveEventsCommand } from "./move-events.js";
import { registerExecRecordsCommands } from "./records-prune.js";
import {
  buildScheduleIndex,
  computeCpm,
  exitWithCode,
  printValidateResult,
  selectNextTask,
  validateAll,
  writeCpmFiles,
  writeGeneratedCore,
  writeScheduleHashAndDiff,
} from "./schedule/schedule.js";
import { displayWidth, nowUtcIsoSeconds, padEndDisplay, requireNonEmpty } from "./shared.js";
import { resolveOwnerForLocalId } from "./strategy.js";
import { buildTaskView } from "./task-view.js";
import { registerExecTrialCommands } from "./trial.js";
import { registerExecSmokeCommand } from "./smoke.js";
import { exitQuietlyOnClosedStdout } from "../shared/stdout-epipe.js";
import { registerExecQueueCommands, writeActiveQueueSummary } from "./queue-command.js";
import { registerExecStopCommand, writeStopRequestSummary } from "./stop-command.js";
import type { ExecEventType, ExecEventV1, StateSnapshot } from "./types.js";
import { buildInitialStateFromStrategy } from "./schedule/initial.js";
import { registerExecWatchCommand } from "./watch-command.js";
import { registerExecWorktreeCommands } from "./worktree-command.js";
import { validateExecEventRecords } from "./event-records.js";
import { validateRunRecordLayout } from "./validate-records.js";
import {
  validateExecEventRecordsAtCommit,
  validateRunRecordLayoutAtCommit,
} from "./validate-records-commit.js";
import { checkReleaseWithRunSafety } from "./release-safety.js";

export function printExecPaths(opts: { project?: string }): void {
  try {
    const resolvedPaths = resolveProjectContext(opts);
    process.stdout.write(`schedule-path: ${resolvedPaths.schedulePath}\n`);
    process.stdout.write(`execution-path: ${resolvedPaths.executionPath}\n`);
    const projectPath = resolvedPaths.schedulePath;
    process.stdout.write(`exec/events : ${eventsDirForProject(projectPath)}\n`);
    process.stdout.write(`generated   : ${generatedDirForProject(projectPath)}\n`);
    process.stdout.write(`scheduler-lock: ${schedulerLockPath(projectPath)}\n`);
    // Only with a local config, so the output stays unchanged for checkouts without one.
    const loaded = loadConfig();
    if (loaded.localConfigPath) {
      const lines = formatLocalConfigLines(loaded, resolveProjectId(opts));
      process.stdout.write(lines.map((line) => `${line}\n`).join(""));
    }
  } catch (error) {
    printCommandError(error, false);
  }
}

/**
 * `exec scaffold` was removed in 0.19.0 (PJR-0FSB). The entry stays only to name the config
 * scaffold command that replaces it, carrying over the options the old call used.
 */
export function execScaffoldRemovedMessage(opts: {
  provider?: unknown;
  project?: unknown;
  force?: unknown;
  dryRun?: unknown;
}): string {
  const args = opts.provider
    ? ["--provider", String(opts.provider)]
    : [
        "--viewpoints",
        ...(typeof opts.project === "string" && opts.project.trim()
          ? ["--project", opts.project.trim()]
          : []),
      ];
  if (opts.force) args.push("--force");
  if (opts.dryRun) args.push("--dry-run");
  return (
    `exec scaffold was removed in specdojo 0.19.0 and did nothing. ` +
    `Use: specdojo config scaffold ${args.join(" ")}`
  );
}

export function registerExecCommands(program: Command): void {
  const exec = program.command("exec").description("Execution helpers");
  registerExecHandoffCommands(exec);
  registerExecSmokeCommand(exec);
  registerExecQueueCommands(exec);
  registerExecStopCommand(exec);
  registerExecWatchCommand(exec);
  const lockedActions: Record<LockedEventAction["type"], LockedEventAction> = {
    claim: {
      type: "claim",
      requireSingleDoing: true,
      check: ({ schedule, snapshot }, taskId, actor, opts) => {
        const taskOwner = schedule.nodes.get(taskId)?.owner;
        return canClaimTask(
          schedule,
          snapshot,
          taskId,
          resolveClaimOwner(opts, actor, loadRosterForOpts(opts), taskOwner),
          !!opts.allowOwnerMismatch,
        );
      },
    },
    complete: {
      type: "complete",
      check: ({ schedule, snapshot }, taskId, actor, opts) => {
        const allowed = canCompleteTask(
          schedule,
          snapshot,
          taskId,
          actor,
          resolveForceOverride(opts, actor),
        );
        if (!allowed.ok) return allowed;
        // 確定用の result が差し戻しなら、確定のタスクを完了にしない（PJR-7TJR）。--force でも外さない。
        // `finalize.require_approval` の project では、承認と読み取れないときも同じく完了にしない。
        const { schedulePath, executionPath } = resolveProjectContext(opts);
        const { config } = loadConfig();
        const reason = scheduledFinalizeCompletionBlockReason({
          schedulePath,
          executionPath,
          schedule,
          taskId,
          requireApproval: finalizeRequiresApproval(config?.projects[resolveProjectId(opts)]),
        });
        if (reason) return { ok: false, reason };
        // 人が行うタスクの agent による代行は、理由が無ければ記録しない（PJR-NM1Q）。
        const proxyReason = proxyCompletionBlockReason({
          schedulePath,
          schedule,
          taskId,
          actor,
          roster: loadRosterForOpts(opts),
          message: opts.msg,
          recordedByRunner: !!opts.recordedByRunner,
        });
        if (proxyReason) return { ok: false, reason: proxyReason };
        const notice = scheduledFinalizeJudgementNotice({
          schedulePath,
          executionPath,
          schedule,
          taskId,
          locale: getOutputLocale(config),
        });
        if (notice) process.stderr.write(`WARN: ${notice}\n`);
        return allowed;
      },
    },
    reopen: {
      type: "reopen",
      check: ({ schedule, snapshot }, taskId, actor, opts) =>
        canReopenTask(
          schedule,
          snapshot,
          taskId,
          findRosterMember(loadRosterForOpts(opts), actor)?.type === "human",
        ),
    },
    block: {
      type: "block",
      check: ({ schedule, snapshot }, taskId, actor, opts) =>
        canBlockTask(schedule, snapshot, taskId, actor, resolveForceOverride(opts, actor)),
    },
    unblock: {
      type: "unblock",
      check: ({ schedule, snapshot }, taskId, actor, opts) =>
        canUnblockTask(schedule, snapshot, taskId, {
          requested: !!opts.takeOver,
          isHuman: findRosterMember(loadRosterForOpts(opts), actor)?.type === "human",
        }),
    },
    release: {
      type: "release",
      check: (state, taskId, actor, opts) =>
        checkReleaseWithRunSafety(
          resolveProjectContext(opts).executionPath,
          state,
          taskId,
          actor,
          resolveForceOverride(opts, actor),
        ),
    },
    cancel: {
      type: "cancel",
      check: ({ schedule, snapshot }, taskId) => canCancelTask(schedule, snapshot, taskId),
    },
  };

  const types: ExecEventType[] = [
    "claim",
    "block",
    "unblock",
    "complete",
    "reopen",
    "release",
    "cancel",
  ];

  for (const t of types) {
    const cmd = exec.command(t).description(`Write ${t} event JSON into exec/events/ (UTC)`);
    addCommonAddOptions(cmd, {
      requireTask: t !== "release" && t !== "complete",
      msgDefault: DEFAULT_EVENT_MESSAGES[t],
    });

    if (t in lockedActions) addLockOptions(cmd);
    if (t === "claim") addOwnerOptions(cmd);
    if (t === "complete") addCompletionOwnerOptions(cmd);
    if (t === "complete" || t === "block" || t === "release") addForceOption(cmd, t === "release");
    if (t === "unblock") addTakeOverOption(cmd);
    if (t === "release") {
      cmd.option(
        "--reset-worktree",
        "Discard the task's exec worktree and branch after releasing (unintegrated work is saved to an exec-backup/ branch first)",
        false,
      );
      cmd.option(
        "--all-blocked",
        "Release every blocked task in the project back to todo (ignores --task)",
        false,
      );
    }

    const action = lockedActions[t as LockedEventAction["type"]];
    cmd.action(async (opts) => {
      if (action.type === "release" && opts.allBlocked) {
        await runReleaseAllBlocked(opts);
        return;
      }
      await runLockedEventCommand(opts, action);
    });
  }

  const vcmd = exec
    .command("validate")
    .description("Validate schedule, events and run record layout");
  addProjectOptions(vcmd);
  vcmd.addOption(
    new Option("--all-projects", "With --records-only, check every local project").conflicts(
      "project",
    ),
  );
  vcmd.option(
    "--records-only",
    "Check only run record layout, exec event schema and file names, and runtime lock exclusion",
    false,
  );
  vcmd.addOption(
    new Option("--schedule-only", "Check only schedule and events (used before running tasks)")
      .default(false)
      .conflicts("recordsOnly"),
  );
  vcmd.option(
    "--list-historical-events",
    "List each event whose task is not in the current sch-*.yaml, instead of one summary warning",
    false,
  );
  vcmd.option(
    "--commit <rev>",
    "With --records-only, check the run records in the tree of <rev> instead of the working tree",
  );
  vcmd.action((opts) => {
    try {
      if (opts.allProjects && !opts.recordsOnly)
        throw new Error("--all-projects requires --records-only");
      if (opts.commit !== undefined && !opts.recordsOnly)
        throw new Error("--commit requires --records-only");
      const { config } = loadConfig();
      if (opts.recordsOnly) {
        const ids = opts.allProjects ? localProjectIds(config) : [resolveProjectId(opts)];
        let ok = true;
        for (const id of ids) {
          const project = config?.projects[id];
          const executionPath = opts.allProjects
            ? pathResolve(specdojoRootDir(), getProjectExecutionPath(project!))
            : resolveProjectContext(opts).executionPath;
          const routinesPath = project && getProjectRoutinesPath(project);
          const layoutOptions = {
            executionPath,
            repoRoot: specdojoRootDir(),
            ...(routinesPath ? { routinesPath: pathResolve(specdojoRootDir(), routinesPath) } : {}),
          };
          const issues =
            typeof opts.commit === "string"
              ? [
                  ...validateRunRecordLayoutAtCommit({ ...layoutOptions, commit: opts.commit }),
                  ...validateExecEventRecordsAtCommit({ ...layoutOptions, commit: opts.commit }),
                ]
              : [
                  ...validateRunRecordLayout(layoutOptions),
                  ...validateExecEventRecords(layoutOptions),
                ];
          for (const issue of issues)
            process.stdout.write(`ERROR: ${issue.path}: [${issue.reason}] ${issue.message}\n`);
          if (!issues.length)
            process.stdout.write(
              `OK: run record layout validation passed${opts.allProjects ? ` [${id}]` : ""}${typeof opts.commit === "string" ? ` (${opts.commit})` : ""}\n`,
            );
          ok = ok && issues.length === 0;
        }
        exitWithCode(ok);
        return;
      }
      const { schedulePath, catalogPath, executionPath } = resolveProjectContext(opts);
      const project = config?.projects[resolveProjectId(opts)];
      const routinesPath = project && getProjectRoutinesPath(project);
      const layoutOptions = {
        executionPath,
        repoRoot: specdojoRootDir(),
        ...(routinesPath ? { routinesPath: pathResolve(specdojoRootDir(), routinesPath) } : {}),
      };
      const layoutIssues = opts.scheduleOnly ? [] : validateRunRecordLayout(layoutOptions);
      const res = validateAll(schedulePath, {
        listHistoricalEvents: opts.listHistoricalEvents === true,
      });
      for (const issue of layoutIssues) {
        const message = `${issue.path}: [${issue.reason}] ${issue.message}`;
        if (issue.reason !== "missing") res.errors.push(message);
      }
      res.ok = res.errors.length === 0;
      printValidateResult(res);
      for (const issue of layoutIssues) {
        if (issue.reason === "missing")
          process.stdout.write(`WARN:  ${issue.path}: [${issue.reason}] ${issue.message}\n`);
      }
      // Scheduled tasks resolve their deliverable by bare local_id, so warn when a
      // local_id is not unique project-wide across the catalogs.
      if (catalogPath && existsSync(catalogPath)) {
        for (const warn of validateCatalogLocalIds(catalogPath).warnings) {
          process.stdout.write(`WARN:  ${warn}\n`);
        }
        // Warn when a rulebook declares recipe/sample/template or includes rulebooks
        // that do not exist (or self-reference / non-rulebook includes).
        for (const warn of validateRulebookKata(catalogPath).warnings) {
          process.stdout.write(`WARN:  ${warn}\n`);
        }
      }
      exitWithCode(res.ok);
    } catch (error) {
      printCommandError(error, false);
    }
  });

  const refreshCmd = exec
    .command("refresh")
    .description("Refresh derived execution state under generated/");
  addProjectOptions(refreshCmd);
  refreshCmd.action(async (opts) => {
    try {
      const { schedulePath } = resolveProjectContext(opts);

      const res = validateAll(schedulePath);
      printValidateResult(res);
      if (!res.ok) {
        exitWithCode(false);
        return;
      }

      const schedule = buildScheduleIndex(schedulePath);
      const events = readAllEventFiles(schedulePath);
      const cpm = computeCpm(schedule, schedulePath);

      const snapshot = writeGeneratedCore(schedulePath, events, schedule, cpm);
      writeScheduleHashAndDiff(schedulePath, schedule);
      writeCpmFiles(schedulePath, cpm, snapshot, getOutputLocale(loadConfig().config));

      process.stdout.write(`\nGenerated: ${generatedDirForProject(schedulePath)}\n`);
      exitWithCode(true);
    } catch (error) {
      printCommandError(error, false);
    }
  });

  const planCmd = exec
    .command("plan")
    .description(
      "Generate a plan for an agent task or catalog deliverable (schedule-independent; does not change state or events)",
    );
  addProjectOptions(planCmd);
  planCmd.option("--task <taskId>", "Scheduled task ID to generate the plan for");
  planCmd.option("--deliverable <localId>", "Catalog deliverable local_id (unique project-wide)");
  planCmd.option("--register <pjrId>", "Project register item ID (PJR-XXXX)");
  planCmd.option("--mode <mode>", "edit|review (deliverable target)", "edit");
  planCmd.option("--approach <approach>", "Approach template (deliverable target)");
  planCmd.option(
    "--track <track>",
    "Track to resolve the owner role from sch-strategy owner_rules (deliverable target)",
  );
  planCmd.option("--out <path>", "Override output path");
  planCmd.action(async (opts) => {
    try {
      const {
        schedulePath,
        executionPath,
        catalogPath,
        rolesPath,
        viewpointsPath,
        projectContext,
      } = resolveProjectContext(opts);
      const hasTask = typeof opts.task === "string" && opts.task.trim() !== "";
      const hasDeliverable = typeof opts.deliverable === "string" && opts.deliverable.trim() !== "";
      const hasRegister = typeof opts.register === "string" && opts.register.trim() !== "";
      if ([hasTask, hasDeliverable, hasRegister].filter(Boolean).length !== 1) {
        throw new Error("Specify exactly one of --task, --deliverable, or --register.");
      }
      const projectId = resolveProjectId(opts);
      await intakeSyncBranches({ projectId, executionPath, label: "plan" });
      const outOverride =
        typeof opts.out === "string" && opts.out.trim() ? opts.out.trim() : undefined;

      // Stem priority: --out → derive from the given filename (overwrite it); else --task → the
      // fixed task id, so the plan/result share one canonical name with claim / run --track-state
      // and an in-place run can be adopted without renaming; else --deliverable / --register → a
      // new unique stem per generation (no task identity; avoids doc-index id collisions).
      let outPath: string;
      if (hasRegister) {
        const pjrId = normalizePjrId(opts.register as string);
        const { registerPaths, item } = resolveRegisterRunTarget(projectId, pjrId);
        const stem = outOverride ? stemFromPlanPath(outOverride) : buildInPlaceStem(pjrId);
        const generated = await generateRegisterPlan({
          executionPath,
          projectId,
          ...(catalogPath ? { catalogPath } : {}),
          ...(rolesPath ? { rolesPath } : {}),
          ...(viewpointsPath ? { viewpointsPath } : {}),
          ...(projectContext ? { projectContext } : {}),
          registerPaths,
          item,
          stem,
          ...(outOverride ? { outPath: outOverride } : {}),
        });
        outPath = generated.planPath;
      } else if (hasTask) {
        const task = buildTaskView(schedulePath, executionPath, (opts.task as string).trim());
        const stem = outOverride ? stemFromPlanPath(outOverride) : (opts.task as string).trim();
        outPath = await generateSinglePlan({
          executionPath,
          projectId,
          catalogPath: catalogPath ?? "",
          rolesPath,
          viewpointsPath,
          projectContext,
          task,
          stem,
          ...(outOverride ? { outPath: outOverride } : {}),
        });
      } else {
        const target = resolveDeliverableTarget(
          catalogPath ?? "",
          (opts.deliverable as string).trim(),
        );
        const track =
          typeof opts.track === "string" && opts.track.trim() ? opts.track.trim() : undefined;
        const owner = resolveOwnerForLocalId(schedulePath, target.localId, track);
        const stem = outOverride ? stemFromPlanPath(outOverride) : buildInPlaceStem(target.slug);
        outPath = await generateDeliverablePlan({
          executionPath,
          projectId,
          catalogPath: catalogPath ?? "",
          rolesPath,
          viewpointsPath,
          projectContext,
          target,
          mode: parseTaskMode(opts.mode),
          ...(opts.approach ? { approach: parseApproach(opts.approach) } : {}),
          ...(owner ? { owner } : {}),
          stem,
          ...(outOverride ? { outPath: outOverride } : {}),
        });
      }
      markPlannedRun(outPath);
      process.stdout.write(`Generated: ${outPath}\n`);
      exitWithCode(true);
    } catch (error) {
      printCommandError(error, false);
    }
  });

  const archiveCmd = exec
    .command("archive")
    .description("Delete a run plan with --delete; retaining it is deprecated and has no effect");
  addProjectOptions(archiveCmd);
  archiveCmd.option("--task <taskId>", "Scheduled task ID whose plan to archive");
  archiveCmd.option(
    "--deliverable <localId>",
    "Catalog deliverable local_id (unique project-wide)",
  );
  archiveCmd.option("--plan <path>", "Plan file to archive (for unique-named in-place plans)");
  archiveCmd.option("--delete", "Delete the plan instead of retaining it", false);
  archiveCmd.action((opts) => {
    try {
      const { executionPath, catalogPath } = resolveProjectContext(opts);
      const hasTask = typeof opts.task === "string" && opts.task.trim() !== "";
      const hasDeliverable = typeof opts.deliverable === "string" && opts.deliverable.trim() !== "";
      const hasPlan = typeof opts.plan === "string" && opts.plan.trim() !== "";
      if ([hasTask, hasDeliverable, hasPlan].filter(Boolean).length !== 1) {
        throw new Error("Specify exactly one of --task, --deliverable, or --plan.");
      }
      const slug = hasPlan
        ? stemFromPlanPath((opts.plan as string).trim())
        : hasTask
          ? (opts.task as string).trim()
          : resolveDeliverableTarget(catalogPath ?? "", (opts.deliverable as string).trim()).slug;

      if (!opts.delete) {
        process.stderr.write(
          "WARN: exec archive without --delete is deprecated and has no effect. Run records remain in their run directory without this command.\n",
        );
      }
      const result = archivePlan({ executionPath, slug, delete: !!opts.delete });
      process.stdout.write(
        result.deleted ? `Deleted: ${result.from}\n` : `Archived: ${result.from} -> ${result.to}\n`,
      );
      exitWithCode(true);
    } catch (error) {
      printCommandError(error, false);
    }
  });

  registerShortenRunDirsCommand(exec);
  registerMoveEventsCommand(exec);
  registerExecRecordsCommands(exec);

  const scmd = exec
    .command("scheduler", { hidden: true })
    .description("Auto-claim next task safely (with project-level lock).");
  addProjectOptions(scmd);
  scmd.requiredOption("--by <actor>", "Actor (agent name)");
  addOwnerOptions(scmd);
  scmd.option(
    "--strategy <strategy>",
    "critical-first|fifo (defaults to member profile or critical-first)",
  );
  scmd.option("--dry-run", "Do not write; print selected task only", false);
  scmd.option("--msg <message>", "Claim message", "auto-claim");
  addLockOptions(scmd);

  scmd.action(async (opts) => {
    let lock: SchedulerLock | undefined;

    try {
      const { schedulePath, executionPath, catalogPath } = resolveProjectContext(opts);
      const actor = requireNonEmpty("by", opts.by);
      const roster = loadRosterForOpts(opts);
      assertValidExecActor(actor, roster);
      const strategy = resolveSchedulerStrategy(opts, actor, roster);
      const dryRun = !!opts.dryRun;
      const msg = String(opts.msg ?? "auto-claim");
      const claimOwner = resolveClaimOwner(opts, actor, roster);
      const allowOwnerMismatch = !!opts.allowOwnerMismatch;
      const allowMultipleDoing = !!opts.allowMultipleDoing;
      const lockTimeoutMs = Number(opts.lockTimeoutMs);
      const lockStaleMs = Number(opts.lockStaleMs);

      lock = await acquireSchedulerLockAsync(schedulePath, {
        actor,
        lockTimeoutMs,
        lockStaleMs,
      });

      const state = loadValidatedExecState(schedulePath);
      if (!state) return;
      if (!ensureActorCanClaimNext(state.snapshot, actor, allowMultipleDoing)) return;

      const ready = computeReadyIds(state.schedule, state.snapshot);

      // Collect all valid owner labels for this actor.
      // Single-role actors use claimOwner; multi-role actors (e.g. indie) check every role.
      const knownOwnerLabels = knownOwnerLabelsForOpts(opts);
      const actorAllRoles =
        findRosterMember(roster, actor)
          ?.roles?.map((r) => r.trim().toUpperCase())
          .filter((r) => knownOwnerLabels.has(r)) ?? [];
      const ownerCandidates =
        actorAllRoles.length > 1 ? actorAllRoles : claimOwner ? [claimOwner] : [];

      const readyForOwner = ready.filter((taskId) => {
        if (ownerCandidates.length === 0) {
          return canClaimTask(
            state.schedule,
            state.snapshot,
            taskId,
            claimOwner,
            allowOwnerMismatch,
          ).ok;
        }
        // Pass if any of the actor's roles can claim the task
        return ownerCandidates.some(
          (role) =>
            canClaimTask(state.schedule, state.snapshot, taskId, role, allowOwnerMismatch).ok,
        );
      });

      // Filter by actor mode and execution type from ready.json.
      // Agent actors (with mode set) skip tasks with wrong mode or execution: human.
      const actorMember = findRosterMember(roster, actor);
      const actorMode = actorMember?.mode;
      const isAgent = actorMember?.type === "agent";
      let readyForMode = readyForOwner;
      if (actorMode || isAgent) {
        const readyJsonPath = join(generatedDirForProject(schedulePath), "ready.json");
        if (existsSync(readyJsonPath)) {
          const readySnapshot = readReadySnapshot(readyJsonPath);
          const taskInfoMap = new Map(readySnapshot.tasks.map((t) => [t.id, t]));
          readyForMode = readyForOwner.filter((taskId) => {
            const taskInfo = taskInfoMap.get(taskId);
            if (!taskInfo) return true;
            // Agents skip manual tasks
            if (isAgent && (taskInfo.execution ?? "agent") === "human") return false;
            // Mode filter: skip tasks with different mode
            if (actorMode && (taskInfo.mode ?? "edit") !== actorMode) return false;
            return true;
          });
        }
      }

      // Derived-view errors and an empty candidate set take precedence over CPM fallback.
      let cpm = null;
      if (readyForMode.length > 0) {
        try {
          cpm = computeCpm(state.schedule, schedulePath);
        } catch {
          cpm = null;
        }
      }
      const next = selectNextTask(readyForMode, cpm, strategy, {
        schedule: state.schedule,
        events: state.events,
        initialTasks: buildInitialStateFromStrategy(schedulePath, state.schedule),
      });
      if (!next) {
        if (readyForOwner.length > 0 && (actorMode || isAgent)) {
          process.stdout.write(
            `No ready ${actorMode ?? "agent"} task for ${actor}. ` +
              `${readyForOwner.length} task(s) ready but require different mode or are human-only.\n`,
          );
        } else if (ready.length > 0 && !allowOwnerMismatch) {
          process.stdout.write(
            `No ready task assigned to owner ${claimOwner}. Use --owner <${[...knownOwnerLabels].join("|")}>, SPECDOJO_OWNER, or --allow-owner-mismatch.\n`,
          );
        } else {
          process.stdout.write("No ready task to claim.\n");
        }
        exitWithCode(true);
        return;
      }

      if (dryRun) {
        process.stdout.write(next + "\n");
        exitWithCode(true);
        return;
      }

      // For multi-role actors, use the role that matches the selected task's owner.
      const plannedOwner = state.schedule.nodes.get(next)?.owner ?? "";
      const effectiveClaimOwner =
        ownerCandidates.length > 1 && ownerCandidates.includes(plannedOwner)
          ? plannedOwner
          : claimOwner;

      const ev: ExecEventV1 = {
        v: 1,
        ts: nowUtcIsoSeconds(),
        type: "claim",
        task_id: next,
        by: actor,
        msg,
        meta: {
          claim_owner: effectiveClaimOwner,
          planned_owner: plannedOwner || undefined,
          scheduler_strategy: strategy,
          claimed_via: "dojo-exec-scheduler",
        },
      };
      if (
        ev.meta?.planned_owner &&
        ev.meta.claim_owner !== ev.meta.planned_owner &&
        allowOwnerMismatch
      ) {
        ev.meta.owner_override = true;
      }

      assertClaimRecordPathBudget({ schedulePath, executionPath, state, taskId: next });
      const out = writeEventFile(schedulePath, ev);
      // Await the scaffold (it formats the result with Prettier asynchronously). Firing it without
      // awaiting leaks a promise that can read/write the result after the caller tears down its
      // working directory, surfacing as an ENOENT unhandled rejection.
      await scaffoldClaimResult({
        schedulePath,
        executionPath,
        catalogPath,
        state,
        taskId: next,
        projectId: resolveProjectId(opts),
        actor,
        startedAt: ev.ts,
      });
      process.stdout.write(out + "\n");
      exitWithCode(true);
    } catch (error) {
      printCommandError(error);
    } finally {
      if (lock) {
        try {
          releaseSchedulerLock(lock);
        } catch {
          // ignore
        }
      }
    }
  });

  registerRunCommand(exec);
  registerResumeCommand(exec);
  registerCycleCommand(exec);
  registerSlotsCommand(exec);
  registerExecWorktreeCommands(exec);
  registerExecTrialCommands(exec);

  // exec scaffold: removed in 0.19.0; it only names the config scaffold command to use.
  const scaffoldCmd = exec
    .command("scaffold", { hidden: true })
    .description("(removed) Use config scaffold --viewpoints or config scaffold --provider <name>");
  addProjectOptions(scaffoldCmd);
  scaffoldCmd.option("--force", "Overwrite existing files", false);
  scaffoldCmd.option("--provider <name>", "Provider name passed to config scaffold");
  scaffoldCmd.option("--dry-run", "Show planned files without writing", false);
  scaffoldCmd.addOption(
    new Option("--global", "Unsupported user-level settings option").default(false).hideHelp(),
  );
  scaffoldCmd.action((opts) => {
    process.stderr.write(`${execScaffoldRemovedMessage(opts)}\n`);
    process.exitCode = 1;
  });

  const statusCmd = exec.command("status").description("Show tasks filtered by state and actor");
  addProjectOptions(statusCmd);
  statusCmd.option("--by <actor>", "Filter by actor nickname");
  statusCmd.option(
    "--state <state>",
    "Filter by state: todo|doing|blocked|done|cancelled (default: doing)",
    "doing",
  );
  statusCmd.action((opts) => {
    exitQuietlyOnClosedStdout();
    try {
      const { schedulePath, executionPath } = resolveProjectContext(opts);

      // Compute state directly from events (not from cached state.json)
      const state = loadValidatedExecState(schedulePath);
      if (!state) return;
      const snapshot: StateSnapshot = state.snapshot;
      const schedule = state.schedule;

      const filterState = String(opts.state ?? "doing");
      const filterBy = typeof opts.by === "string" ? opts.by.trim() : undefined;

      const entries = Object.entries(snapshot.tasks)
        .filter(([, cs]) => cs.state === filterState)
        .filter(([, cs]) => !filterBy || claimOwnerOf(cs) === filterBy)
        .sort(([a], [b]) => a.localeCompare(b));

      if (entries.length === 0) {
        const byMsg = filterBy ? ` for ${filterBy}` : "";
        process.stdout.write(`No ${filterState} tasks${byMsg}.\n`);
        writeActiveQueueSummary(executionPath);
        writeStopRequestSummary(executionPath);
        writeNoProductChangeWarnings(opts.project, snapshot);
        exitWithCode(true);
        return;
      }

      const byMsg = filterBy ? ` for ${filterBy}` : "";
      process.stdout.write(`${filterState} tasks${byMsg}:\n\n`);

      const rows = entries.map(([taskId, cs]) => ({
        taskId: `${taskId} (${scheduleTaskContext(schedule.nodes.get(taskId))})`,
        name: schedule.nodes.get(taskId)?.name ?? "-",
        by: claimOwnerOf(cs) ?? "-",
        ts: cs.last_ts ?? "-",
      }));

      // Size every column to its longest value (including the header) so nothing is truncated.
      // displayWidth counts full-width (CJK) characters as 2 columns so the table stays aligned.
      const taskWidth = Math.max("task_id".length, ...rows.map((r) => displayWidth(r.taskId)));
      const nameWidth = Math.max("name".length, ...rows.map((r) => displayWidth(r.name)));
      const byWidth = Math.max("by".length, ...rows.map((r) => displayWidth(r.by)));
      const tsWidth = Math.max("claimed_at".length, ...rows.map((r) => displayWidth(r.ts)));

      process.stdout.write(
        `  ${padEndDisplay("task_id", taskWidth)} ${padEndDisplay("name", nameWidth)} ${padEndDisplay("by", byWidth)} claimed_at\n`,
      );
      process.stdout.write(
        `  ${"-".repeat(taskWidth)} ${"-".repeat(nameWidth)} ${"-".repeat(byWidth)} ${"-".repeat(tsWidth)}\n`,
      );
      for (const r of rows) {
        // The trailing claimed_at column is left unpadded to avoid stray trailing whitespace.
        process.stdout.write(
          `  ${padEndDisplay(r.taskId, taskWidth)} ${padEndDisplay(r.name, nameWidth)} ${padEndDisplay(r.by, byWidth)} ${r.ts}\n`,
        );
      }
      writeActiveQueueSummary(executionPath);
      writeStopRequestSummary(executionPath);
      writeNoProductChangeWarnings(opts.project, snapshot);
      exitWithCode(true);
    } catch (error) {
      printCommandError(error, false);
    }
  });
}

// PJR-QQRH: keep runs blocked for missing product changes visible in `exec status`, whatever
// state filter is selected. Register items are read only when the project declares a register.
function writeNoProductChangeWarnings(project: string | undefined, snapshot: StateSnapshot): void {
  const projectId = resolveProjectId({ project });
  const projectConfig = loadConfig().config?.projects[projectId];
  const registerItems =
    projectConfig && getProjectRegisterPath(projectConfig)
      ? loadRegisterItemDocs(resolveRegisterPaths({ project: projectId }).projectRegisterPath).map(
          (doc) => ({ id: doc.id, status: doc.item.status, blockReason: doc.blockReason }),
        )
      : [];
  const warnings = noProductChangeWarnings({
    registerItems,
    tasks: Object.entries(snapshot.tasks).map(([taskId, current]) => ({
      taskId,
      state: current.state,
      ...(current.last_msg ? { lastMsg: current.last_msg } : {}),
    })),
  });
  if (warnings.length === 0) return;
  process.stdout.write("\nwarnings (no product changes):\n");
  for (const line of warnings) process.stdout.write(`  ${line}\n`);
}
