import { type Command, Option } from "commander";
import { existsSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";
import { ALLOW_OWNER_MISMATCH_FLAG } from "../register/owner-mismatch.js";
import {
  loadProjectRoles,
  requireProjectRoles,
  STANDARD_ROLE_CODES,
  unknownRoleMessage,
  type ProjectRoles,
} from "../shared/project-roles.js";
import {
  assertValidExecActor,
  getOutputLocale,
  getProjectRolesPath,
  loadConfig,
  loadMemberRoster,
  specdojoRootDir,
} from "../shared/specdojo-config.js";
import {
  checkCompletionOwner,
  DEFAULT_COMPLETE_MESSAGE,
  RECORDED_BY_RUNNER_FLAG,
} from "./completion-owner.js";
import {
  acquireSchedulerLockAsync,
  buildEvent,
  collectRepeatable,
  findDoingTasksForActor,
  foldEventsToState,
  readAllEventFiles,
  releaseSchedulerLock,
  type SchedulerLock,
  writeEventFile,
} from "./events.js";
import { finalizeResultSectionsForDeliverable, targetDocIdsForScheduledTask } from "./plans.js";
import { activateResolvedProjectPaths, resolveProjectPaths } from "./project.js";
import { RUN_RECORD_PATH_BUDGET } from "./record-path-budget.js";
import { resetResultForClaim, scaffoldResult, scaffoldResultPath } from "./results.js";
import { recordPathForRead, recordRef } from "./run-records.js";
import { buildInitialStateFromStrategy } from "./schedule/initial.js";
import {
  buildScheduleIndex,
  computeCpm,
  exitWithCode,
  printValidateResult,
  validateAll,
  writeCpmFiles,
  writeGeneratedCore,
  writeScheduleHashAndDiff,
} from "./schedule/schedule.js";
import { qualifyTaskId, requireNonEmpty } from "./shared.js";
import {
  buildPhaseModeIndex,
  resolveApproach,
  resolveTaskExecution,
  resolveTaskMode,
} from "./strategy.js";
import { configuredProductRepos } from "./task-repos.js";
import type { Approach, ExecEventType, SchedulerStrategy, TaskMode } from "./types.js";
import { discardStaleExecWorktree } from "./worktree-ops.js";
import { checkReleaseWithRunSafety, recordClaimRun, type ReleaseCheck } from "./release-safety.js";

// Standard Role codes. A project adds its own codes in pm-roles.yaml (see loadProjectRolesForOpts).
export const STANDARD_OWNER_LABELS_TEXT = STANDARD_ROLE_CODES.join("|");

const KNOWN_APPROACHES = [
  "draft",
  "fully-guided",
  "condense",
  "recipe-guided",
  "freeform",
  "bootstrap",
  "catalog-planning",
  "strategy-planning",
  "rulebook-authoring",
  "recipe-authoring",
  "sample-authoring",
  "template-authoring",
  "retrofit",
  "cross-deliverable-dedup",
  "cross-deliverable-check",
  "rulebook-maintenance",
  "recipe-maintenance",
  "sample-maintenance",
  "template-maintenance",
  "finalize",
  "bootstrap-finalize",
] as const;

export function parseTaskMode(value: unknown): TaskMode {
  const mode = typeof value === "string" ? value.trim().toLowerCase() : "edit";
  if (mode !== "edit" && mode !== "review") {
    throw new Error(`Invalid --mode value: ${mode}. Use one of: edit|review.`);
  }
  return mode;
}

export function parseApproach(value: unknown): Approach {
  const approach = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!KNOWN_APPROACHES.includes(approach as Approach)) {
    throw new Error(
      `Invalid --approach value: ${approach}. Use one of: ${KNOWN_APPROACHES.join("|")}.`,
    );
  }
  return approach as Approach;
}

export type ExecCommandOpts = {
  project?: string;
  by?: string;
  task?: string;
  msg?: string;
  ref?: string[];
  meta?: string[];
  runId?: string;
  allowMultipleDoing?: boolean;
  lockTimeoutMs?: string;
  lockStaleMs?: string;
  owner?: string;
  allowOwnerMismatch?: boolean;
  recordedByRunner?: boolean;
  strategy?: string;
  dryRun?: boolean;
  force?: boolean;
  takeOver?: boolean;
  resetWorktree?: boolean;
  allBlocked?: boolean;
};

export type LoadedExecState = {
  schedule: ReturnType<typeof buildScheduleIndex>;
  events: ReturnType<typeof readAllEventFiles>;
  snapshot: ReturnType<typeof foldEventsToState>;
};

export type LockedEventAction = {
  type: "claim" | "complete" | "reopen" | "block" | "unblock" | "release" | "cancel";
  check: (
    state: LoadedExecState,
    taskId: string,
    actor: string,
    opts: ExecCommandOpts,
  ) => ReleaseCheck | Promise<ReleaseCheck>;
  requireSingleDoing?: boolean;
};

export function addProjectOptions(cmd: Command): Command {
  return cmd.option("--project <projectId>", "Project id in specdojo.config.json (e.g. shj-0001)");
}

export function addLockOptions(cmd: Command): Command {
  return cmd
    .option("--allow-multiple-doing", "Allow this actor to hold multiple doing tasks", false)
    .option("--lock-timeout-ms <ms>", "Lock acquisition timeout in ms", "10000")
    .option("--lock-stale-ms <ms>", "Lock stale threshold in ms", "300000");
}

export function addForceOption(cmd: Command, release = false): Command {
  return cmd.option(
    "--force",
    release
      ? "Override another actor's claim (human, or specdojo-orchestrator with a verified stopped run)"
      : "Human actor only: override the guard on a task held by another actor",
    false,
  );
}

export function addTakeOverOption(cmd: Command): Command {
  return cmd.option(
    "--take-over",
    "Human actor only: become the claim owner instead of keeping the current owner (e.g. an agent run)",
    false,
  );
}

export function addOwnerOptions(cmd: Command): Command {
  return cmd
    .option(
      "--owner <owner>",
      `Planned owner label for assignment checks (${STANDARD_OWNER_LABELS_TEXT}, or a Role code defined in pm-roles.yaml; defaults to SPECDOJO_OWNER, roster owner, or actor)`,
    )
    .option("--allow-owner-mismatch", "Allow claiming a task assigned to a different owner", false);
}

export function addCompletionOwnerOptions(cmd: Command): Command {
  return cmd
    .option(
      ALLOW_OWNER_MISMATCH_FLAG,
      "Complete a task as an actor without the owner's role on purpose: no warning, noted in the event message",
      false,
    )
    .addOption(
      new Option(RECORDED_BY_RUNNER_FLAG, "Internal: the runner records the completion")
        .default(false)
        .hideHelp(),
    );
}

// Fixed default messages for routine state transitions. Events whose message carries the
// reason itself (block / unblock / reopen / cancel) have no default and keep --msg required.
export const DEFAULT_EVENT_MESSAGES: Partial<Record<ExecEventType, string>> = {
  claim: "claim task",
  complete: DEFAULT_COMPLETE_MESSAGE,
  release: "release task",
};

export function addCommonAddOptions(
  cmd: Command,
  options?: { requireTask?: boolean; msgDefault?: string },
): Command {
  addProjectOptions(cmd);
  // `release --all-blocked` operates on every blocked task instead of a single --task, so the task
  // option must be optional for that command. The single-task path still validates it via
  // requireNonEmpty before building the event.
  if (options?.requireTask === false) {
    cmd.option("--task <taskId>", "Task/Milestone ID");
  } else {
    cmd.requiredOption("--task <taskId>", "Task/Milestone ID");
  }
  cmd.requiredOption("--by <actor>", "Actor (human/agent)");
  if (options?.msgDefault !== undefined) {
    cmd.option("--msg <message>", "Short message", options.msgDefault);
  } else {
    cmd.requiredOption("--msg <message>", "Short message");
  }
  return cmd
    .option("--run-id <id>", "Correlation id")
    .option("--ref <k=v...>", "refs key=value (repeatable)", collectRepeatable, [])
    .option("--meta <k=v...>", "meta key=value (repeatable)", collectRepeatable, [])
    .option("--dry-run", "Print event JSON without writing to disk", false);
}

export function resolveProjectContext(opts: { project?: string }): {
  schedulePath: string;
  executionPath: string;
  catalogPath?: string;
  rolesPath?: string;
  viewpointsPath?: string;
  projectContext?: string[];
} {
  const resolvedPaths = resolveProjectPaths({ project: opts.project });
  activateResolvedProjectPaths(resolvedPaths);
  return resolvedPaths;
}

export function loadRosterForOpts(opts: { project?: string }) {
  const { config } = loadConfig();
  if (!config) return null;

  const projectId = resolveProjectId(opts);
  const project = config.projects[projectId];
  if (!project) return null;

  return loadMemberRoster(specdojoRootDir(), project);
}

export function resolveProjectId(opts: { project?: string }): string {
  const { config } = loadConfig();
  return (
    opts.project?.trim() ||
    process.env.SPECDOJO_PROJECT?.trim() ||
    config?.current_project?.trim() ||
    Object.keys(config?.projects ?? {})[0] ||
    ""
  );
}

function projectRolesPathForOpts(opts: { project?: string }): string | undefined {
  const { config } = loadConfig();
  const project = config?.projects[resolveProjectId(opts)];
  const rolesPath = project ? getProjectRolesPath(project) : undefined;
  return rolesPath ? resolve(specdojoRootDir(), rolesPath) : undefined;
}

// Role codes the project accepts as an owner: the standard codes plus the codes defined in
// pm-roles.yaml. Stops when pm-roles.yaml holds a malformed or duplicate code.
export function loadProjectRolesForOpts(opts: { project?: string }): ProjectRoles {
  return requireProjectRoles(projectRolesPathForOpts(opts));
}

// Same set for messages and filters that must not stop on a broken pm-roles.yaml.
export function knownOwnerLabelsForOpts(opts: { project?: string }): Set<string> {
  return loadProjectRoles(projectRolesPathForOpts(opts)).known;
}

export function findRosterMember(roster: ReturnType<typeof loadRosterForOpts>, actor: string) {
  return roster?.members.find((member) => member.nickname === actor) ?? null;
}

// The --force override is honored only for actors registered as humans in the
// roster, so agents cannot steal a task another actor is working on.
export function resolveForceOverride(
  opts: ExecCommandOpts,
  actor: string,
): { isHuman: boolean; force: boolean } {
  const isHuman = findRosterMember(loadRosterForOpts(opts), actor)?.type === "human";
  return { isHuman, force: !!opts.force };
}

export function resolveClaimOwner(
  opts: { owner?: string; project?: string },
  actor: string,
  roster: ReturnType<typeof loadRosterForOpts> = null,
  taskOwner?: string,
  projectRoles: ProjectRoles = loadProjectRolesForOpts(opts),
): string {
  const known = projectRoles.known;
  const cliOwner = typeof opts.owner === "string" ? opts.owner.trim().toUpperCase() : "";
  const envOwner =
    typeof process.env.SPECDOJO_OWNER === "string"
      ? process.env.SPECDOJO_OWNER.trim().toUpperCase()
      : "";
  const rosterMemberRoles = findRosterMember(roster, actor)?.roles ?? [];
  // For multi-role actors, prefer the role matching the task's planned owner.
  const matchedRole =
    taskOwner && rosterMemberRoles.length > 1
      ? (rosterMemberRoles
          .find(
            (r) =>
              r.trim().toUpperCase() === taskOwner.toUpperCase() &&
              known.has(r.trim().toUpperCase()),
          )
          ?.trim()
          .toUpperCase() ?? "")
      : "";
  const rosterOwner =
    Array.isArray(rosterMemberRoles) && rosterMemberRoles.length > 0
      ? rosterMemberRoles[0].trim().toUpperCase()
      : "";

  if (cliOwner && !known.has(cliOwner)) {
    throw new Error(unknownRoleMessage("--owner value", cliOwner, projectRoles));
  }
  if (envOwner && !known.has(envOwner)) {
    throw new Error(unknownRoleMessage("SPECDOJO_OWNER value", envOwner, projectRoles));
  }
  if (rosterOwner && !known.has(rosterOwner)) {
    throw new Error(
      unknownRoleMessage(`roster owner for actor ${actor}`, rosterOwner, projectRoles),
    );
  }

  return cliOwner || envOwner || matchedRole || rosterOwner || "";
}

export function resolveSchedulerStrategy(
  opts: { strategy?: string },
  actor: string,
  roster: ReturnType<typeof loadRosterForOpts> = null,
): SchedulerStrategy {
  const cliStrategy = typeof opts.strategy === "string" ? opts.strategy.trim().toLowerCase() : "";
  const rosterStrategy = findRosterMember(roster, actor)?.scheduler_strategy ?? "";
  const strategy = (cliStrategy || rosterStrategy || "critical-first") as SchedulerStrategy;

  if (strategy !== "critical-first" && strategy !== "fifo") {
    throw new Error(`Invalid --strategy value: ${strategy}. Use one of: critical-first|fifo.`);
  }

  return strategy;
}

export function printCommandError(error: unknown, fail = true): void {
  const message = error instanceof Error ? error.message : String(error);
  process.stdout.write(message + "\n");
  if (fail) exitWithCode(false);
  else process.exitCode = 1;
}

export function loadValidatedExecState(projectPath: string): LoadedExecState | null {
  const res = validateAll(projectPath);
  if (!res.ok) {
    printValidateResult(res);
    exitWithCode(false);
    return null;
  }

  const schedule = buildScheduleIndex(projectPath);
  const events = readAllEventFiles(projectPath);
  const initialTasks = buildInitialStateFromStrategy(projectPath, schedule);
  const snapshot = foldEventsToState(events, schedule, projectPath, initialTasks);
  return { schedule, events, snapshot };
}

export function ensureActorCanClaimNext(
  snapshot: LoadedExecState["snapshot"],
  actor: string,
  allowMultipleDoing: boolean,
): boolean {
  const doingTasks = findDoingTasksForActor(snapshot, actor);
  if (allowMultipleDoing || doingTasks.length === 0) return true;

  process.stdout.write(
    `Actor ${actor} already has doing task(s): ${doingTasks.join(", ")}\n` +
      `Use --allow-multiple-doing to override.\n`,
  );
  exitWithCode(false);
  return false;
}

type ClaimRecordInput = {
  schedulePath: string;
  executionPath: string;
  state: LoadedExecState;
  taskId: string;
};

function claimExecution(opts: ClaimRecordInput) {
  const scheduleNode = opts.state.schedule.nodes.get(opts.taskId);
  return resolveTaskExecution(
    scheduleNode?.local_id,
    opts.taskId,
    buildPhaseModeIndex(opts.schedulePath),
    scheduleNode?.phase_suffix,
    scheduleNode?.phase_set,
  );
}

// A human task has no plan; an agent task points its result at the plan it already has.
function claimPlanRef(opts: ClaimRecordInput, execution: string): string | undefined {
  return execution === "agent"
    ? recordRef(opts.executionPath, recordPathForRead(opts.executionPath, "plan", opts.taskId))
    : undefined;
}

/**
 * Stop a claim before any event or record is written when the result it would create exceeds
 * the record path budget relative to the repository root (PJR-XSZY). The push check rejects
 * such a path, so a claim that wrote it would leave the project unpushable.
 */
export function assertClaimRecordPathBudget(opts: ClaimRecordInput & { repoRoot?: string }): void {
  const planRef = claimPlanRef(opts, claimExecution(opts));
  const resultPath = scaffoldResultPath({
    executionPath: opts.executionPath,
    taskId: opts.taskId,
    ...(planRef ? { planRef } : {}),
  });
  if (existsSync(resultPath)) return;
  const repoPath = relative(opts.repoRoot ?? specdojoRootDir(), resolve(resultPath)).replaceAll(
    "\\",
    "/",
  );
  // A record outside the repository is not pushed, so the budget does not apply.
  if (repoPath.startsWith("../") || isAbsolute(repoPath)) return;
  if (repoPath.length > RUN_RECORD_PATH_BUDGET) {
    throw new Error(
      `claim record path is ${repoPath.length} characters; maximum is ${RUN_RECORD_PATH_BUDGET} relative to the repository root: ${repoPath}. Shorten the task ID or the execution path before claiming`,
    );
  }
}

export async function scaffoldClaimResult(opts: {
  schedulePath: string;
  executionPath: string;
  catalogPath?: string;
  state: LoadedExecState;
  taskId: string;
  projectId: string;
  actor: string;
  startedAt: string;
}): Promise<void> {
  const scheduleNode = opts.state.schedule.nodes.get(opts.taskId);
  const localId = scheduleNode?.local_id;
  const phaseModeIndex = buildPhaseModeIndex(opts.schedulePath);
  const mode = resolveTaskMode(
    localId,
    opts.taskId,
    phaseModeIndex,
    scheduleNode?.phase_suffix,
    scheduleNode?.phase_set,
  );
  const approach = resolveApproach(
    localId,
    opts.taskId,
    phaseModeIndex,
    scheduleNode?.phase_suffix,
    scheduleNode?.phase_set,
  );
  const execution = claimExecution(opts);
  const planRef = claimPlanRef(opts, execution);
  const finalizeSections =
    approach === "finalize" || approach === "bootstrap-finalize"
      ? finalizeResultSectionsForDeliverable(opts.catalogPath ?? "", localId, approach)
      : undefined;
  const targets = targetDocIdsForScheduledTask(
    opts.catalogPath ?? "",
    {
      local_id: localId,
      target_local_ids: scheduleNode?.target_local_ids,
      approach,
    },
    opts.projectId,
  );
  const result = await scaffoldResult({
    executionPath: opts.executionPath,
    taskId: opts.taskId,
    mode,
    projectId: opts.projectId,
    ...(planRef ? { planRef } : {}),
    agent: opts.actor,
    startedAt: opts.startedAt,
    execution,
    ...(approach ? { approach } : {}),
    ...(targets ? { targets } : {}),
    ...(finalizeSections ? { finalizeSections } : {}),
  });
  if (!result.created) {
    await resetResultForClaim(result.resultPath, opts.actor, opts.startedAt, execution);
  }
}

export async function runLockedEventCommand(
  opts: ExecCommandOpts,
  action: LockedEventAction,
): Promise<void> {
  let lock: SchedulerLock | undefined;
  let cleanup: (() => void) | undefined;

  try {
    const { schedulePath, executionPath, catalogPath } = resolveProjectContext(opts);
    const actor = requireNonEmpty("by", opts.by);
    const roster = loadRosterForOpts(opts);
    assertValidExecActor(actor, roster);
    let taskId = typeof opts.task === "string" ? opts.task.trim() : "";
    const allowMultipleDoing = !!opts.allowMultipleDoing;
    const lockTimeoutMs = Number(opts.lockTimeoutMs);
    const lockStaleMs = Number(opts.lockStaleMs);

    lock = await acquireSchedulerLockAsync(schedulePath, { actor, lockTimeoutMs, lockStaleMs });

    const state = loadValidatedExecState(schedulePath);
    if (!state) return;

    if (!taskId && action.type === "complete") {
      const doingTasks = findDoingTasksForActor(state.snapshot, actor);
      if (doingTasks.length === 0) {
        throw new Error(`Actor ${actor} has no doing task to complete.`);
      }
      if (doingTasks.length > 1) {
        throw new Error(
          `Actor ${actor} has multiple doing tasks: ${doingTasks.join(", ")}. Specify --task.`,
        );
      }
      taskId = doingTasks[0];
    }
    if (!taskId) taskId = requireNonEmpty("task", opts.task);

    const resolvedOpts = { ...opts, task: taskId };

    if (
      action.requireSingleDoing &&
      !ensureActorCanClaimNext(state.snapshot, actor, allowMultipleDoing)
    ) {
      return;
    }

    const check = await action.check(state, taskId, actor, resolvedOpts);
    cleanup = check.cleanup;
    if (!check.ok) {
      process.stdout.write(`Cannot ${action.type} ${taskId}: ${check.reason}\n`);
      exitWithCode(false);
      return;
    }

    const event = buildEvent(action.type, resolvedOpts);
    if (action.type === "complete") {
      event.msg = checkCompletionOwner({
        schedulePath,
        schedule: state.schedule,
        taskId,
        actor,
        roster,
        message: event.msg,
        recordedByRunner: !!opts.recordedByRunner,
        allowOwnerMismatch: !!opts.allowOwnerMismatch,
        locale: getOutputLocale(loadConfig().config),
      });
    }
    if (action.type === "release" && check.meta) {
      event.meta = { ...event.meta, ...check.meta };
    }
    if (action.type === "claim") {
      assertClaimRecordPathBudget({ schedulePath, executionPath, state, taskId });
      const plannedOwner = state.schedule.nodes.get(taskId)?.owner;
      const claimOwner = resolveClaimOwner(resolvedOpts, actor, roster, plannedOwner);
      const cpm = computeCpm(state.schedule, schedulePath);
      writeGeneratedCore(schedulePath, state.events, state.schedule, cpm);
      writeScheduleHashAndDiff(schedulePath, state.schedule);
      writeCpmFiles(schedulePath, cpm, state.snapshot, getOutputLocale(loadConfig().config));
      event.meta = {
        ...(event.meta ?? {}),
        claim_owner: claimOwner,
      };
      if (plannedOwner) event.meta.planned_owner = plannedOwner;
      if (plannedOwner && claimOwner !== plannedOwner && resolvedOpts.allowOwnerMismatch) {
        event.meta.owner_override = true;
      }
      recordClaimRun(event, executionPath);
    }
    if (action.type === "unblock" && resolvedOpts.takeOver) {
      event.meta = { ...(event.meta ?? {}), take_over: true };
    }
    if (opts.dryRun) {
      process.stdout.write(`[dry-run] ${JSON.stringify(event, null, 2)}\n`);
      if (action.type === "release" && opts.resetWorktree) {
        resetExecWorktreeForTask({
          projectId: resolveProjectId(opts),
          taskId,
          schedulePath,
          executionPath,
          dryRun: true,
        });
      }
      exitWithCode(true);
      return;
    }
    const out = writeEventFile(schedulePath, event);
    if (action.type === "claim") {
      await scaffoldClaimResult({
        schedulePath,
        executionPath,
        catalogPath,
        taskId,
        state,
        projectId: resolveProjectId(opts),
        actor,
        startedAt: new Date().toISOString(),
      });
    }
    // The release event has been persisted (the task is now todo), so a retained exec worktree is
    // stale residue. --reset-worktree discards it eagerly instead of waiting for the next claim to
    // clean it up via discardStaleExecWorktree.
    if (action.type === "release" && opts.resetWorktree) {
      resetExecWorktreeForTask({
        projectId: resolveProjectId(opts),
        taskId,
        schedulePath,
        executionPath,
        dryRun: false,
      });
    }
    process.stdout.write(out + "\n");
    exitWithCode(true);
  } catch (error) {
    printCommandError(error);
  } finally {
    try {
      cleanup?.();
    } finally {
      if (lock) {
        try {
          releaseSchedulerLock(lock);
        } catch {}
      }
    }
  }
}

// Discards the exec worktree and branch left behind by a now-released task. A released task is back
// in todo, so any retained worktree is stale residue. `dryRun` only prints what would be discarded.
export function resetExecWorktreeForTask(args: {
  projectId: string;
  taskId: string;
  schedulePath: string;
  executionPath: string;
  dryRun: boolean;
}): void {
  const worktreeTaskId = qualifyTaskId(args.projectId, args.taskId);
  if (args.dryRun) {
    process.stdout.write(`[dry-run] reset worktree: discard exec/${worktreeTaskId}\n`);
    return;
  }
  const discarded = discardStaleExecWorktree({
    context: {
      repoRoot: specdojoRootDir(),
      schedulePath: args.schedulePath,
      executionPath: args.executionPath,
    },
    worktreeTaskId,
    // PJR-98G4: repos を宣言した project では、プロダクト側の worktree と exec branch も破棄する。
    products: configuredProductRepos(args.schedulePath),
  });
  process.stdout.write(
    discarded
      ? `reset worktree: discarded ${discarded}\n`
      : `reset worktree: no worktree or branch for ${worktreeTaskId}\n`,
  );
}

// `release --all-blocked`: return every blocked task in the project to todo under a single scheduler
// lock. Cross-actor release uses the same force and stopped-run checks as single-task release; each
// skip is reported with its reason. --reset-worktree discards each released task's stale worktree.
export async function runReleaseAllBlocked(opts: ExecCommandOpts): Promise<void> {
  let lock: SchedulerLock | undefined;

  try {
    const { schedulePath, executionPath } = resolveProjectContext(opts);
    const actor = requireNonEmpty("by", opts.by);
    const roster = loadRosterForOpts(opts);
    assertValidExecActor(actor, roster);
    requireNonEmpty("msg", opts.msg);
    if (opts.task) {
      process.stdout.write("Note: --all-blocked ignores --task.\n");
    }
    const lockTimeoutMs = Number(opts.lockTimeoutMs);
    const lockStaleMs = Number(opts.lockStaleMs);

    lock = await acquireSchedulerLockAsync(schedulePath, { actor, lockTimeoutMs, lockStaleMs });

    const state = loadValidatedExecState(schedulePath);
    if (!state) return;

    const projectId = resolveProjectId(opts);
    const blockedTaskIds = Object.entries(state.snapshot.tasks)
      .filter(([, cs]) => cs.state === "blocked")
      .map(([taskId]) => taskId)
      .sort((a, b) => a.localeCompare(b));

    if (blockedTaskIds.length === 0) {
      process.stdout.write("No blocked tasks to release.\n");
      exitWithCode(true);
      return;
    }

    const released: string[] = [];
    const skipped: { taskId: string; reason: string }[] = [];
    const override = resolveForceOverride(opts, actor);

    // Releasing one task does not change another task's releasability, so a single snapshot read is
    // sufficient even though the in-memory snapshot is not re-folded after each write.
    for (const taskId of blockedTaskIds) {
      const check = await checkReleaseWithRunSafety(executionPath, state, taskId, actor, override);
      try {
        if (!check.ok) {
          skipped.push({ taskId, reason: check.reason ?? "not releasable" });
          continue;
        }

        const event = buildEvent("release", { ...opts, task: taskId });
        if (check.meta) event.meta = { ...event.meta, ...check.meta };
        if (opts.dryRun) {
          process.stdout.write(`[dry-run] ${JSON.stringify(event, null, 2)}\n`);
          if (opts.resetWorktree) {
            resetExecWorktreeForTask({
              projectId,
              taskId,
              schedulePath,
              executionPath,
              dryRun: true,
            });
          }
          released.push(taskId);
          continue;
        }

        const out = writeEventFile(schedulePath, event);
        if (opts.resetWorktree) {
          resetExecWorktreeForTask({
            projectId,
            taskId,
            schedulePath,
            executionPath,
            dryRun: false,
          });
        }
        process.stdout.write(out + "\n");
        released.push(taskId);
      } finally {
        check.cleanup?.();
      }
    }

    const dryRunSuffix = opts.dryRun ? " (dry-run)" : "";
    process.stdout.write(
      `\nReleased ${released.length} blocked task(s)${dryRunSuffix}; skipped ${skipped.length}.\n`,
    );
    for (const s of skipped) {
      process.stdout.write(`  skip ${s.taskId}: ${s.reason}\n`);
    }
    exitWithCode(true);
  } catch (error) {
    printCommandError(error);
  } finally {
    if (lock) {
      try {
        releaseSchedulerLock(lock);
      } catch {}
    }
  }
}
