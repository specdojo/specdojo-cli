import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { createProviderCapacityTracker, loadExecDefaultsConfig } from "../agent-config.js";
import { activateResolvedProjectPaths, resolveProjectPaths } from "../project.js";
import { claimOwnerOf, readAllEventFiles, foldEventsToState } from "../events.js";
import {
  buildScheduleIndex,
  findEditedGeneratedTrackWarnings,
  findStaleGeneratedTracks,
} from "../schedule/schedule.js";
import { buildInitialStateFromStrategy } from "../schedule/initial.js";
import { scheduleTrackNames } from "../schedule/gantt-chart-scope.js";
import { readReadySnapshot } from "../schedule/ready.js";
import { resolveSchedulerStrategy } from "../core.js";
import { specdojoRootDir } from "../../shared/specdojo-config.js";
import { type ReadyTaskView, type ScheduleIndex } from "../types.js";
import { type CurrentState } from "../types.js";
import { extractLocalId, extractPhaseSuffix } from "../../schedule/phase-sets.js";
import { resolveWorktreeBase } from "../worktree.js";
import { isUnstartedScopeReservation } from "./change-scope-state.js";
import {
  buildPhaseModeIndex,
  resolveAgentPipeline,
  resolveApproach,
  resolveScheduledTaskAgent,
  resolveTaskCapabilities,
  resolveTaskExecution,
  resolveTaskMode,
  resolveTaskProficiency,
} from "../strategy.js";
import {
  SerialAsyncLock,
  buildTaskPhaseMap,
  configuredWorktreeBase,
  parseParallel,
  pinnedExecutor,
  resolveExecDefaultsPath,
  runCompletionDrivenWorkerPool,
  type RunOpts,
} from "./shared.js";
import { loadRosterForExecutionPath } from "./agent.js";
import { type PlanGenPaths, type PreparedTask, prepareSingleTask } from "./schedule-prepare.js";
import {
  type PreparedTaskOutcome,
  runPreparedTask,
  runPreparedTaskSafely,
} from "./schedule-task.js";
import { spawnIndexBuild, spawnRefresh, spawnScheduleBuild } from "./mode-shared.js";
import { refusedGitReason } from "../../shared/git-pointer.js";
import { refusesNewWork } from "./refused-git.js";
import { intakeSyncBranches } from "./sync-intake.js";
import {
  ChangeScopeGate,
  ChangeScopeBlockedError,
  inferChangeScope,
  parseUnknownScopePolicy,
  scopePlanMetadata,
  type ChangeScopeLease,
} from "./change-scope.js";
import { targetDocIdsForScheduledTask } from "../plans.js";
import { findRunRecord } from "../run-records.js";
import {
  EXEC_QUEUE_ID_ENV,
  EXEC_STOP_EXIT_CODE,
  acknowledgeStopRequest,
  describeStopTarget,
  discardStaleStopRequests,
  findApplicableStopRequest,
  finishStopRequest,
  registerAutoRun,
  type AutoRunMarker,
  type StopRequest,
} from "../stop-request.js";

export type CycleScheduleRebuildResult = {
  status: "not-needed" | "success" | "failure";
  tracks: string[];
};

export type CycleScheduleRebuildDependencies = {
  buildTrack?: (track: string) => boolean | Promise<boolean>;
  write?: (message: string) => void;
};

// Rebuild only generated tracks whose strategy input is missing a generated track or has a newer
// mtime. The same structured detector feeds exec validate warnings, keeping manual validation and
// cycle automation on one freshness rule. No output is emitted when every track is fresh.
export async function rebuildStaleGeneratedTracksForCycle(
  schedulePath: string,
  projectId: string | undefined,
  dryRun: boolean,
  dependencies: CycleScheduleRebuildDependencies = {},
): Promise<CycleScheduleRebuildResult> {
  const staleTracks = findStaleGeneratedTracks(schedulePath);
  if (staleTracks.length === 0) return { status: "not-needed", tracks: [] };

  const write = dependencies.write ?? ((message: string) => process.stdout.write(message));
  const buildTrack =
    dependencies.buildTrack ?? ((track: string) => spawnScheduleBuild(projectId, track));
  const tracks: string[] = [];

  for (const stale of staleTracks) {
    const projectArgs = projectId ? ` --project ${projectId}` : "";
    if (dryRun) {
      write(`  [dry-run] specdojo schedule build --track ${stale.track} --force${projectArgs}\n`);
      tracks.push(stale.track);
      continue;
    }

    write(
      `[cycle] step 3/5: rebuild stale schedule track ${basename(stale.strategyFile)} (${stale.reason})\n`,
    );
    if (!(await buildTrack(stale.track))) {
      write(`[cycle] schedule build failed for track ${stale.track} — aborting auto step\n`);
      return { status: "failure", tracks: [...tracks, stale.track] };
    }
    tracks.push(stale.track);
  }

  return { status: "success", tracks };
}

export async function runBatchMode(opts: RunOpts): Promise<void> {
  // Validate before reading derived views, even if there are no Ready candidates.
  const strategy = resolveSchedulerStrategy(opts, "");
  const resolvedPaths = resolveProjectPaths({ project: opts.project });
  activateResolvedProjectPaths(resolvedPaths);
  const { schedulePath, executionPath, catalogPath, rolesPath, viewpointsPath, projectContext } =
    resolvedPaths;
  // Use the resolved project id (which honors current_project / SPECDOJO_PROJECT), not the raw
  // --project flag. This keeps worktree branches project-qualified even when --project is omitted.
  const projectId = resolvedPaths.projectId ?? opts.project;
  const planGenPaths: PlanGenPaths = { catalogPath, rolesPath, viewpointsPath, projectContext };
  const repoRoot = specdojoRootDir();
  const worktreeBase = resolveWorktreeBase(
    repoRoot,
    opts.worktreeBase,
    configuredWorktreeBase(schedulePath),
  );
  const parallel = parseParallel(opts.parallel);

  // Validate against the schedule, including tracks with no Ready tasks, before any claim.
  const track = opts.track;
  if (track !== undefined) {
    const tracks = scheduleTrackNames(buildScheduleIndex(schedulePath));
    if (!tracks.includes(track)) {
      throw new Error(`Unknown schedule track: ${track}. Available tracks: ${tracks.join(", ")}`);
    }
  }

  // A directly edited track only warns: runs resolve agents from the strategy regardless, and the
  // same difference also appears after a catalog change that has not been rebuilt yet.
  for (const warning of findEditedGeneratedTrackWarnings(schedulePath, repoRoot)) {
    process.stdout.write(`[run] WARN: ${warning}\n`);
  }

  const execDefaults = loadExecDefaultsConfig(
    resolveExecDefaultsPath(opts, schedulePath),
    executionPath,
  );
  const roster = loadRosterForExecutionPath(executionPath);
  const { localIdToPhaseSets, phaseSetSuffixToId } = buildTaskPhaseMap(schedulePath);

  const readyJsonPath = join(executionPath, "generated", "ready.json");
  const loop = !!opts.loop;
  const maxRounds = opts.maxRounds ? Math.max(1, parseInt(opts.maxRounds, 10) || 1) : null;
  const dryRun = !!opts.dryRun;
  const scopeGate = new ChangeScopeGate(
    executionPath,
    parseUnknownScopePolicy(opts.unknownScope),
    {},
    undefined,
    (item) => isUnstartedScopeReservation({ item, projectId, repoRoot, schedulePath }),
  );
  const scopeLeases = new Map<string, ChangeScopeLease>();
  // Keep preparation failures as barriers within this run, then release them when it drains.
  const failedPreparationLeases = new Set<ChangeScopeLease>();
  const attempted = new Set<string>();
  // A non-loop run still launches at most --parallel tasks, but defers overlapping preparation
  // until a prior task integrates instead of forking both worktrees from the same HEAD.
  let batchBudget = parallel;
  // A dry run claims nothing and has nothing to drain.
  const stopWatch = dryRun
    ? undefined
    : new AutoRunStopWatch(executionPath, {
        version: 1,
        pid: process.pid,
        command: opts.cycleRebuildStaleTracks ? "cycle" : "run",
        // The process start, so a request made during the validate / refresh steps before this
        // point still applies instead of being discarded as stale.
        started_at: new Date(Date.now() - process.uptime() * 1000).toISOString(),
        loop,
        ...(track !== undefined ? { track } : {}),
        ...(process.env[EXEC_QUEUE_ID_ENV] ? { queue_id: process.env[EXEC_QUEUE_ID_ENV] } : {}),
      });

  const prepareReadyTasks = async (
    capacity: ReturnType<typeof createProviderCapacityTracker>,
    limit: number,
  ): Promise<{ preparedTasks: PreparedTask[]; readyCount: number; humanWaiting: number }> => {
    const deferred = new Map<string, number>();
    const recordDeferred = (reason: string) =>
      deferred.set(reason, (deferred.get(reason) ?? 0) + 1);
    if (!existsSync(readyJsonPath)) {
      process.stdout.write(`ready.json not found: ${readyJsonPath}\nRun: specdojo exec refresh\n`);
      process.exitCode = 1;
      return { preparedTasks: [], readyCount: 0, humanWaiting: 0 };
    }

    const readySnapshot = readReadySnapshot(readyJsonPath);
    const strategyIds = readySnapshot.strategies[strategy].ordered_task_ids;

    const taskMap = new Map(readySnapshot.tasks.map((t) => [t.id, t]));
    // Filter every snapshot before preparation, so setup failures and loop refills cannot
    // escape the requested track. Use schedule_file rather than parsing hyphenated task IDs.
    const orderedIds =
      track === undefined
        ? strategyIds
        : strategyIds.filter((id) => {
            const task = taskMap.get(id);
            if (!task) return false;
            const file = basename(task.schedule_file);
            return file === `sch-track-${track}.yaml` || file === `sch-track-${track}.yml`;
          });
    if (orderedIds.length === 0) {
      if (loop) process.stdout.write("  [run] deferred this round: none (0)\n");
      return { preparedTasks: [], readyCount: 0, humanWaiting: 0 };
    }

    const preparedTasks: PreparedTask[] = [];
    let humanWaiting = 0;

    for (const taskId of orderedIds) {
      if (preparedTasks.length >= limit || (!loop && batchBudget <= 0)) break;
      // A stop request that arrives while this round prepares tasks stops further claims too.
      if (stopWatch?.isStopRequested()) break;
      // So does an agent of a running task that changed the Git config meanwhile.
      if (refusedGitReason(repoRoot) !== undefined) break;
      const task = taskMap.get(taskId);
      if (!task || attempted.has(taskId) || scopeLeases.has(taskId)) continue;
      // Automatic selection leaves human tasks alone unless an explicit per-task agent is given;
      // --edit-by / --review-by are mode-wide and do not count.
      if (
        (task.execution ?? "agent") === "human" &&
        !(opts.by || opts.executorBy || pinnedExecutor(task))
      ) {
        process.stdout.write(`  [run] skipped: ${taskId} — execution: human\n`);
        humanWaiting++;
        continue;
      }

      let lease: ChangeScopeLease | undefined;
      try {
        if (!dryRun) {
          const planPath = findRunRecord(executionPath, "plan", taskId);
          const plan = planPath ? readFileSync(planPath, "utf8") : "";
          const metadata = scopePlanMetadata(plan);
          const scope = inferChangeScope({
            targets: [
              ...new Set([
                ...(metadata.targets ?? []),
                ...(targetDocIdsForScheduledTask(catalogPath ?? "", task, projectId ?? "") ?? []),
              ]),
            ],
            approach: task.approach ?? metadata.approach,
            text: plan,
            projectId: projectId ?? "",
            repoRoot,
            catalogPath,
            schedulePath,
          });
          const acquired = await scopeGate.tryAcquire(taskId, scope);
          if (!acquired) {
            recordDeferred("change scope busy");
            continue;
          }
          lease = acquired;
        }
        const prepared = await prepareSingleTask(
          task,
          projectId,
          repoRoot,
          schedulePath,
          executionPath,
          roster,
          localIdToPhaseSets,
          phaseSetSuffixToId,
          opts.by,
          { edit: opts.editBy, review: opts.reviewBy },
          { executor: opts.executorBy, reporter: opts.reporterBy },
          opts.by,
          dryRun,
          false,
          worktreeBase,
          planGenPaths,
          execDefaults,
          capacity.hasCapacity,
          undefined,
          { ...opts, changeScopeWaits: lease?.waits },
        );
        // "deferred": every candidate provider is at its cap; try it again after a slot frees.
        if (prepared === "deferred") {
          recordDeferred("provider capacity");
          await lease?.cancelPreparation();
          continue;
        }
        attempted.add(taskId);
        if (typeof prepared !== "string") {
          preparedTasks.push(prepared);
          if (lease) {
            const reserved = lease;
            scopeLeases.set(taskId, reserved);
            prepared.onScopeIntegrated = () => reserved.finish(true);
          }
          capacity.reserve(prepared.agentCandidates[0]?.provider);
          batchBudget--;
        } else {
          if (prepared === "success") await lease?.finish(true);
          else if (lease) failedPreparationLeases.add(lease);
          if (prepared === "failure") process.exitCode = 1;
        }
      } catch (error) {
        if (lease) failedPreparationLeases.add(lease);
        if (loop && error instanceof ChangeScopeBlockedError) {
          recordDeferred("change scope blocked");
          process.stdout.write(`  [run] deferred: ${taskId} — ${error.message}\n`);
          continue;
        }
        attempted.add(taskId);
        const message = error instanceof Error ? error.message : String(error);
        process.stderr.write(`[run] setup error for ${task.id}: ${message}\n`);
        process.exitCode = 1;
      }
    }

    if (loop) {
      const details = [...deferred].map(([reason, count]) => `${reason}: ${count}`).join(", ");
      process.stdout.write(`  [run] deferred this round: ${details || "none (0)"}\n`);
    }

    // Skipped human tasks are waiting for a person, not unexecutable, so they do not count as ready.
    return { preparedTasks, readyCount: orderedIds.length - humanWaiting, humanWaiting };
  };

  if (dryRun) {
    const capacity = createProviderCapacityTracker(execDefaults);
    const { preparedTasks, readyCount, humanWaiting } = await prepareReadyTasks(capacity, parallel);

    if (preparedTasks.length === 0) {
      process.stdout.write(noTaskMessage(readyCount, humanWaiting));
      if (readyCount > 0 || process.exitCode) process.exitCode = 1;
      return;
    }

    const outcomes = await Promise.all(
      preparedTasks.map((prepared) =>
        runPreparedTaskSafely(
          prepared,
          projectId,
          repoRoot,
          schedulePath,
          executionPath,
          catalogPath,
          execDefaults,
          dryRun,
        ),
      ),
    );
    const results = outcomes.map((outcome) => outcome.result);
    const completed = results.filter((result) => result === "success").length;
    process.stdout.write(`[run] all ${completed} instance(s) completed\n`);

    if (results.some((result) => result === "failure")) process.exitCode = 1;

    return;
  }

  const lifecycleLock = new SerialAsyncLock();
  const capacity = createProviderCapacityTracker(execDefaults);
  if (!stopWatch) throw new Error("internal error: no stop watch for a non-dry auto run");
  const watch = stopWatch;
  const runningTaskIds = new Set<string>();
  const drainedTaskIds = new Set<string>();
  let schedulingPass = 0;
  let stopNewTasks = false;
  let lastReadyCount = 0;
  let lastHumanWaiting = 0;

  const scheduleAvailable = async (openSlots: number): Promise<PreparedTask[]> => {
    if (stopNewTasks || openSlots <= 0) return [];
    // An agent changed the Git config: every further task would only fail on its first Git command.
    if (refusesNewWork(repoRoot)) {
      process.exitCode = 1;
      stopNewTasks = true;
      return [];
    }
    if (watch.check(runningTaskIds)) {
      for (const taskId of runningTaskIds) drainedTaskIds.add(taskId);
      return [];
    }
    if (!loop && batchBudget <= 0) return [];
    if (loop && maxRounds !== null && schedulingPass >= maxRounds) {
      process.stdout.write(`[run] reached max-rounds ${maxRounds} — drain running tasks\n`);
      stopNewTasks = true;
      return [];
    }

    schedulingPass++;
    const roundSuffix = ` (round ${schedulingPass}${maxRounds !== null ? `/${maxRounds}` : "/-"})`;
    if (loop && schedulingPass > 1) {
      // The command takes the sync branches in before the first round; later rounds do it here
      // (PJR-CFND). The in-process lock is already held, so no task of this run integrates now.
      try {
        await intakeSyncBranches({ projectId, executionPath, label: "run" });
      } catch (error) {
        process.stdout.write(
          `${error instanceof Error ? error.message : String(error)}\n` +
            "[run] sync branch intake failed — drain running tasks\n",
        );
        process.exitCode = 1;
        stopNewTasks = true;
        return [];
      }
      // Rebuild doc-index before refresh so deliverables created by the previous round (e.g. a
      // newly authored document referenced by wikilink) are resolvable when this round's tasks
      // are prepared, instead of only becoming resolvable on a later, out-of-band index build.
      process.stdout.write(`[run] index build${roundSuffix}...\n`);
      if (!spawnIndexBuild()) {
        process.stdout.write("[run] index build failed — drain running tasks\n");
        process.exitCode = 1;
        stopNewTasks = true;
        return [];
      }
      // Only exec cycle opts into schedule regeneration. A strategy task completed by the prior
      // auto round can therefore expose the next track in this same cycle, while standalone
      // `exec run --auto --loop` keeps its existing refresh-only behavior.
      if (opts.cycleRebuildStaleTracks) {
        const rebuild = await rebuildStaleGeneratedTracksForCycle(schedulePath, projectId, false);
        if (rebuild.status === "failure") {
          process.exitCode = 1;
          stopNewTasks = true;
          return [];
        }
      }
      process.stdout.write(`[run] exec refresh${roundSuffix}...\n`);
      if (!spawnRefresh(projectId)) {
        process.stdout.write("[run] exec refresh failed — drain running tasks\n");
        process.exitCode = 1;
        stopNewTasks = true;
        return [];
      }
    }

    const { preparedTasks, readyCount, humanWaiting } = await prepareReadyTasks(
      capacity,
      openSlots,
    );
    lastReadyCount = readyCount;
    lastHumanWaiting = humanWaiting;
    return preparedTasks;
  };

  let poolResult: Awaited<ReturnType<typeof runCompletionDrivenWorkerPool>>;
  try {
    poolResult = await runCompletionDrivenWorkerPool<PreparedTask, PreparedTaskOutcome>({
      maxParallel: parallel,
      fillSlots: (openSlots) => lifecycleLock.runExclusive(() => scheduleAvailable(openSlots)),
      runItem: (prepared) => {
        runningTaskIds.add(prepared.task.id);
        return runPreparedTaskSafely(
          prepared,
          projectId,
          repoRoot,
          schedulePath,
          executionPath,
          catalogPath,
          execDefaults,
          dryRun,
          lifecycleLock,
        );
      },
      onSettled: async (prepared, outcome) => {
        runningTaskIds.delete(prepared.task.id);
        await scopeLeases.get(prepared.task.id)?.finish(outcome.result === "success");
        scopeLeases.delete(prepared.task.id);
        capacity.release(prepared.agentCandidates[0]?.provider);

        if (outcome.result === "failure") process.exitCode = 1;

        const critical = (prepared.task.cpm?.slack ?? 1) === 0;
        if (critical && outcome.result === "failure") {
          process.stdout.write(`[run] stopping: failure on critical task.\n`);
          process.exitCode = 1;
          stopNewTasks = true;
          return { stop: true };
        }
      },
    }).finally(async () => {
      for (const lease of failedPreparationLeases) await lease.cancelPreparation();
    });
  } finally {
    watch.unregister();
  }

  // A request that arrived after the last scheduling point still ends this run as "stopped".
  if (watch.check(runningTaskIds)) {
    watch.finish([...drainedTaskIds]);
    if (poolResult.launched > 0) {
      process.stdout.write(
        `[run] all ${poolResult.completed} of ${poolResult.launched} launched instance(s) completed\n`,
      );
    }
    return;
  }

  if (poolResult.launched === 0) {
    process.stdout.write(noTaskMessage(lastReadyCount, lastHumanWaiting));
    if (lastReadyCount > 0 || process.exitCode) process.exitCode = 1;
    return;
  }

  process.stdout.write(
    `[run] all ${poolResult.completed} of ${poolResult.launched} launched instance(s) completed\n`,
  );
}

// Watches `exec stop` requests for one auto run (PJR-32PN). The request is re-read at every
// scheduling point, so withdrawing it before the run exits lets the run claim tasks again.
export class AutoRunStopWatch {
  private readonly removeMarker: () => void;
  private current: StopRequest | undefined;

  constructor(
    private readonly executionPath: string,
    private readonly marker: AutoRunMarker,
    private readonly write: (line: string) => void = (line) => process.stdout.write(line),
  ) {
    for (const stale of discardStaleStopRequests(executionPath, marker)) {
      this.write(
        `[run] WARN: discarded a stop request for ${describeStopTarget(stale.target)} ` +
          `left from an earlier run (requested at ${stale.requested_at})\n`,
      );
    }
    this.removeMarker = registerAutoRun(executionPath, marker);
  }

  /** Re-read the request without side effects. */
  isStopRequested(): boolean {
    return findApplicableStopRequest(this.executionPath, this.marker) !== undefined;
  }

  /** Re-read the request, report a change, and note the tasks the run still waits for. */
  check(running: ReadonlySet<string>): boolean {
    const request = findApplicableStopRequest(this.executionPath, this.marker);
    if (!request) {
      if (this.current) {
        this.write(
          `[run] stop request for ${describeStopTarget(this.current.target)} withdrawn — continuing\n`,
        );
      }
      this.current = undefined;
      return false;
    }
    if (!this.current) {
      this.write(
        `[run] stop requested for ${describeStopTarget(request.target)}: ${request.message} — ` +
          `claiming no new tasks; waiting for ${running.size} running task(s)\n`,
      );
    }
    this.current = acknowledgeStopRequest(this.executionPath, request, this.marker.pid, [
      ...running,
    ]);
    return true;
  }

  unregister(): void {
    this.removeMarker();
  }

  /** Record the stop; queue requests are finished by the queue runner, which owns them. */
  finish(drainedTasks: readonly string[]): void {
    const request = this.current;
    if (!request) return;
    if (request.target.kind !== "queue") {
      const path = finishStopRequest(this.executionPath, request, {
        stopped_by: "auto-run",
        drained_tasks: [...drainedTasks],
      });
      this.write(`[run] stop recorded: ${path}\n`);
    }
    this.write(
      `[run] stopped by exec stop (${describeStopTarget(request.target)}): ${request.message}\n`,
    );
    process.exitCode = EXEC_STOP_EXIT_CODE;
  }
}

export function noTaskMessage(readyCount: number, humanWaiting: number): string {
  if (readyCount > 0) return "[run] no executable tasks — exit\n";
  if (humanWaiting > 0) {
    return `[run] no executable tasks — ${humanWaiting} task(s) waiting for human completion — exit\n`;
  }
  return "[run] no ready tasks — exit\n";
}

// For a task already in "doing" state, resume with the actor who claimed it so a re-run does not
// reselect a different agent. The actor is a roster nickname and its command is resolved later.
// `resumed` is true only when the claiming actor was adopted, which callers use to skip a claim.
export function resolveClaimingActor(
  taskState: CurrentState | undefined,
  byOverride: string | undefined,
): { actor: string | undefined; resumed: boolean } {
  if (byOverride) return { actor: byOverride, resumed: false };
  // The claim owner, not last_by: a human's plain unblock or note must not hand the run to them.
  const actor = taskState?.state === "doing" ? claimOwnerOf(taskState) : undefined;
  if (!actor) return { actor: undefined, resumed: false };
  process.stdout.write(`  Resuming with claiming actor: ${actor}\n`);
  return { actor, resumed: true };
}

// Explains why a task outside ready.json cannot be run with --task. Returns undefined when the
// task may proceed (doing/blocked resumes, or unknown to the schedule so existing handling applies).
export function explainUnrunnableTask(
  taskId: string,
  tasks: Record<string, CurrentState> | undefined,
  schedule: ScheduleIndex,
): string | undefined {
  const state = tasks?.[taskId]?.state;
  if (state === "done") return `Task ${taskId} is already done; nothing to run.`;
  if (state === "cancelled") return `Task ${taskId} is cancelled; it cannot be run.`;
  if (state === "doing" || state === "blocked") return undefined;
  const node = schedule.nodes.get(taskId);
  if (!node) return undefined;
  const unfinished = node.depends_on.filter((dep) => {
    const depState = tasks?.[dep]?.state;
    return depState !== "done" && depState !== "cancelled";
  });
  if (unfinished.length === 0) return undefined;
  return `Task ${taskId} is not ready: unfinished dependencies: ${unfinished.join(", ")}.`;
}

export async function runManualMode(opts: RunOpts): Promise<void> {
  const taskId = opts.task as string;
  const resolvedPaths = resolveProjectPaths({ project: opts.project });
  activateResolvedProjectPaths(resolvedPaths);
  const { schedulePath, executionPath, catalogPath, rolesPath, viewpointsPath, projectContext } =
    resolvedPaths;
  // Use the resolved project id (which honors current_project / SPECDOJO_PROJECT), not the raw
  // --project flag. This keeps worktree branches project-qualified even when --project is omitted.
  const projectId = resolvedPaths.projectId ?? opts.project;
  const planGenPaths: PlanGenPaths = { catalogPath, rolesPath, viewpointsPath, projectContext };
  const repoRoot = specdojoRootDir();
  const worktreeBase = resolveWorktreeBase(
    repoRoot,
    opts.worktreeBase,
    configuredWorktreeBase(schedulePath),
  );

  const execDefaults = loadExecDefaultsConfig(
    resolveExecDefaultsPath(opts, schedulePath),
    executionPath,
  );
  const roster = loadRosterForExecutionPath(executionPath);
  const { localIdToPhaseSets, phaseSetSuffixToId } = buildTaskPhaseMap(schedulePath);
  const phaseModeIndex = buildPhaseModeIndex(schedulePath);

  const readyJsonPath = join(executionPath, "generated", "ready.json");
  let inReadySnapshot = false;
  let task: ReadyTaskView = { id: taskId, schedule_file: "", fifo_rank: 0, critical_first_rank: 0 };
  if (existsSync(readyJsonPath)) {
    const snap = readReadySnapshot(readyJsonPath);
    const found = snap.tasks.find((t) => t.id === taskId);
    if (found) {
      task = found;
      inReadySnapshot = true;
    }
  }
  // Compact IDs carry no deliverable name. Recover explicit metadata for doing/blocked tasks.
  if (!inReadySnapshot) {
    const node = buildScheduleIndex(schedulePath).nodes.get(taskId);
    if (node?.kind === "task") {
      task = { ...task, ...node };
    }
  }
  // Legacy tasks without explicit metadata can still derive local_id from their ID.
  if (!task.local_id) {
    const parts = taskId.split("-");
    const localId = extractLocalId(taskId);
    if (localId && parts[0] === "T" && parts[1]) {
      const track = parts[1];
      let definedFile: string | undefined;
      try {
        definedFile = buildScheduleIndex(schedulePath).nodes.get(taskId)?.schedule_file;
      } catch {
        definedFile = undefined;
      }
      task = {
        ...task,
        local_id: localId,
        phase_suffix: extractPhaseSuffix(taskId),
        schedule_file: definedFile ?? `sch-track-${track.toLowerCase()}.yaml`,
      };
    }
  }
  if (task.local_id) {
    task = {
      ...task,
      mode:
        task.mode ??
        resolveTaskMode(task.local_id, task.id, phaseModeIndex, task.phase_suffix, task.phase_set),
      execution:
        task.execution ??
        resolveTaskExecution(
          task.local_id,
          task.id,
          phaseModeIndex,
          task.phase_suffix,
          task.phase_set,
        ),
      approach:
        task.approach ??
        resolveApproach(task.local_id, task.id, phaseModeIndex, task.phase_suffix, task.phase_set),
    };
    if (!task.capabilities) {
      const capabilities = resolveTaskCapabilities(
        task.local_id,
        task.id,
        phaseModeIndex,
        task.phase_suffix,
        task.phase_set,
      );
      if (capabilities.length > 0) task.capabilities = capabilities;
    }
    task.proficiency =
      task.proficiency ??
      resolveTaskProficiency(
        task.local_id,
        task.id,
        phaseModeIndex,
        task.phase_suffix,
        task.phase_set,
      );
    task.agent_pipeline =
      task.agent_pipeline ??
      resolveAgentPipeline(
        task.local_id,
        task.id,
        phaseModeIndex,
        task.phase_suffix,
        task.phase_set,
      );
    const agent = resolveScheduledTaskAgent(task, phaseModeIndex);
    if (agent === undefined) delete task.agent;
    else task.agent = agent;
  }

  // If the task is already in "doing" state and --by is not specified,
  // use the actor who claimed it and their command to avoid re-selecting a different agent.
  // Read from events directly (not state.json cache) to reflect recent scheduler claims.
  let actorOverride = opts.by;
  let alreadyClaimed = false;
  try {
    const sch = buildScheduleIndex(schedulePath);
    const evts = readAllEventFiles(schedulePath);
    const initTasks = buildInitialStateFromStrategy(schedulePath, sch);
    const snap = foldEventsToState(evts, sch, schedulePath, initTasks);
    if (!inReadySnapshot) {
      const reason = explainUnrunnableTask(taskId, snap.tasks, sch);
      if (reason) {
        process.stdout.write(`  ${reason}\n`);
        process.exitCode = 1;
        return;
      }
    }
    if (!actorOverride) {
      const resolved = resolveClaimingActor(snap.tasks?.[taskId], undefined);
      actorOverride = resolved.actor;
      alreadyClaimed = resolved.resumed;
    }
  } catch {
    // ignore errors reading state; fall through to normal agent selection
  }

  const prepared = await prepareSingleTask(
    task,
    projectId,
    repoRoot,
    schedulePath,
    executionPath,
    roster,
    localIdToPhaseSets,
    phaseSetSuffixToId,
    actorOverride,
    { edit: opts.editBy, review: opts.reviewBy },
    { executor: opts.executorBy, reporter: opts.reporterBy },
    actorOverride,
    !!opts.dryRun,
    alreadyClaimed,
    worktreeBase,
    planGenPaths,
    execDefaults,
    undefined,
    undefined,
    opts,
  );

  if (typeof prepared === "string") {
    if (prepared === "failure") process.exitCode = 1;
    return;
  }

  const result = await runPreparedTask(
    prepared,
    projectId,
    repoRoot,
    schedulePath,
    executionPath,
    catalogPath,
    execDefaults,
    !!opts.dryRun,
  );
  if (result === "failure") process.exitCode = 1;
}
