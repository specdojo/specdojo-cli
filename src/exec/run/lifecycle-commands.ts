import { withPlanConventionsFiles } from "../../shared/plan-conventions.js";
import { registerUnknownFieldBlockReason } from "../../register/execution.js";
import { PJR_ID_RE } from "../../register/item.js";
import { resolveRegisterRunTarget } from "../register.js";
import { recordClaimRun } from "../release-safety.js";
import { type Command } from "commander";
import { existsSync } from "node:fs";
import { specdojoRootDir, type AgentProvider } from "../../shared/specdojo-config.js";
import {
  loadExecDefaultsConfig,
  providerSlotPoolPath,
  resolveMaxConcurrency,
  resolveMaxConcurrentRuns,
  type ExecDefaultsConfig,
} from "../agent-config.js";
import {
  acquireSchedulerLockAsync,
  buildEvent,
  checkpointEventPaths,
  claimOwnerOf,
  foldEventsToState,
  readAllEventFiles,
  integrationLockTiming,
  releaseSchedulerLock,
  type SchedulerLock,
  writeEventFile,
} from "../events.js";
import { gradeCheckpointPaths } from "../grade-checkpoint.js";
import { selectDueDeferredLimitTasks } from "../limit.js";
import {
  parentValidationPoolPath,
  resolveParentValidationConcurrency,
} from "../parent-validation.js";
import {
  loadPipelineResumeCheckpoint,
  mergedRepoNames,
  type PipelineState,
} from "../pipeline-state.js";
import { activateResolvedProjectPaths, resolveProjectPaths } from "../project.js";
import {
  loadRegisterResumeCandidates,
  selectScheduleExecutorResume,
  type RegisterResumeTarget,
} from "../register-resume.js";
import { readResultFrontmatterSnapshot, updateResultStatus } from "../results.js";
import { recordPathForRead } from "../run-records.js";
import { buildInitialStateFromStrategy } from "../schedule/initial.js";
import { buildScheduleIndex } from "../schedule/schedule.js";
import { qualifyTaskId } from "../shared.js";
import {
  configuredProductRepos,
  plannedProjectWorktreePath,
  withProductWorktrees,
} from "../task-repos.js";
import { registeredRecordPathRoots } from "../../shared/record-paths.js";
import { buildTaskView } from "../task-view.js";
import { type CurrentState, type ReadyTaskView } from "../types.js";
import {
  syncTaskWorktreesWithIntegrationTargets,
  type IntegrationTargetSync,
} from "../repo-integration-sync.js";
import { findExecWorktree, resolveWorktreeBase, type ExecWorktree } from "../worktree.js";
import { currentBranch } from "../worktree-ops.js";
import { loadRosterForExecutionPath, pathInsideWorktree } from "./agent.js";
import { formatChangeScopeReport } from "./change-scope-report.js";
import { inspectScopeOwner } from "./change-scope-state.js";
import { ChangeScopeGate } from "./change-scope.js";
import { executorResumeWorktreeBlocker, stoppedInIntegration } from "./integration-resume.js";
import { collectExecLockUsage, execLocksDir, formatExecLockUsage } from "./lock.js";
import {
  spawnBlock,
  spawnIndexBuild,
  spawnRefresh,
  spawnValidate,
  stageActorMeta,
} from "./mode-shared.js";
import {
  rebuildStaleGeneratedTracksForCycle,
  resolveClaimingActor,
  runBatchMode,
} from "./schedule-mode.js";
import {
  findClaimEventPath,
  prepareSingleTask,
  type PlanGenPaths,
  type PreparedTask,
} from "./schedule-prepare.js";
import { runPreparedTask } from "./schedule-task.js";
import { intakeSyncBranchesForRun } from "./sync-intake.js";
import { withTrailingRunRecords } from "./trailing-records.js";
import { branchOwnedRunRecordPaths } from "../trailing-records.js";
import { EXEC_STOP_EXIT_CODE } from "../stop-request.js";
import { repoRelative } from "../../shared/git.js";
import {
  buildTaskPhaseMap,
  configuredWorktreeBase,
  parseParallel,
  resolveExecDefaultsPath,
  withProjectExecRunLock,
  type RunOpts,
} from "./shared.js";

// 同じ project の exec run が共有する枠（主 run・--join run・register lifecycle・provider の
// max_concurrency・親検証）の上限と現在の使用数を表示する。ロックは取得しない。
export function formatExecSlotsReport(
  executionPath: string,
  execDefaults: ExecDefaultsConfig,
): string {
  const lockRoot = execLocksDir(executionPath);
  const providers = Object.keys(execDefaults.providers ?? {}).sort() as AgentProvider[];
  const providerPools = providers.flatMap((provider) => {
    const cap = resolveMaxConcurrency(execDefaults, provider);
    return cap === undefined
      ? []
      : [
          {
            name: `provider ${provider}`,
            path: providerSlotPoolPath(lockRoot, provider),
            limit: cap,
          },
        ];
  });
  const parentValidationPools = execDefaults.pipeline?.parent_validations?.length
    ? [
        {
          name: "parent validations",
          path: parentValidationPoolPath(lockRoot),
          limit: resolveParentValidationConcurrency(
            execDefaults.pipeline.parent_validation_concurrency,
          ),
        },
      ]
    : [];
  const entries = collectExecLockUsage(executionPath, {
    joinLimit: resolveMaxConcurrentRuns(execDefaults) - 1,
    pools: [...providerPools, ...parentValidationPools],
  });
  return (
    `max concurrent runs: ${resolveMaxConcurrentRuns(execDefaults)}\n` +
    formatExecLockUsage(entries)
  );
}

export function registerSlotsCommand(exec: Command): void {
  const cmd = exec
    .command("slots", { hidden: true })
    .description(
      "Show the limits and current usage of the slots shared by concurrent exec runs of a project, and the reserved change scopes",
    );
  cmd.option("--project <projectId>", "Project id in .specdojo/specdojo.config.json");
  cmd.option(
    "--exec-defaults <path>",
    "Path to exec-defaults.yaml global config (default: .specdojo/exec-defaults.yaml)",
  );
  cmd.option(
    "--release-scope <item>",
    "Release the change scope reservation left by a stopped run of this task or register item",
  );
  cmd.action(async (opts: RunOpts & { releaseScope?: string }) => {
    try {
      const resolvedPaths = resolveProjectPaths({ project: opts.project });
      activateResolvedProjectPaths(resolvedPaths);
      const { schedulePath, executionPath } = resolvedPaths;
      const projectId = resolvedPaths.projectId ?? opts.project;
      const inspect = (item: string) =>
        inspectScopeOwner({ item, projectId, repoRoot: specdojoRootDir(), schedulePath });
      if (opts.releaseScope !== undefined) {
        const gate = new ChangeScopeGate(executionPath, undefined, {}, undefined, inspect);
        const { released, message } = await gate.release(opts.releaseScope);
        process.stdout.write(`[scope] ${message}\n`);
        if (!released) process.exitCode = 1;
        return;
      }
      const execDefaults = loadExecDefaultsConfig(
        resolveExecDefaultsPath(opts, schedulePath),
        executionPath,
      );
      process.stdout.write(formatExecSlotsReport(executionPath, execDefaults));
      process.stdout.write(formatChangeScopeReport(executionPath, inspect));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      process.stdout.write(message + "\n");
      process.exitCode = 1;
    }
  });
}

// exec cycle: run limit-resume, doc-index rebuild, stale schedule rebuild, schedule refresh, and
// the auto loop as one
// ordered sequence while holding a single project exec-run lock for the whole run. Ordering does
// not depend on routine file order or cron time offsets, and no manual run / other routine / CI
// can interleave between the steps. The individual steps (runResumeMode, index build,
// schedule build, validate/refresh, runBatchMode) do not acquire the exec-run lock themselves, so
// the later steps never busy-skip against this run's own lock.
//
// Step failure policy (fixed and documented so results are predictable):
//   - resume:  a re-deferred or failed limit task must not block Ready tasks, so a resume failure
//              is recorded but the cycle still proceeds to index/refresh + auto.
//   - index:   doc-index feeds wikilink/ID resolution for Ready task plans; if it fails, tasks may
//              reference deliverables the previous cycle just created but cannot resolve them
//              reliably, so the cycle aborts the remaining steps.
//   - schedule: stale generated tracks must be rebuilt before validation/refresh; if any build
//               fails, the cycle stops instead of selecting tasks from an old track.
//   - refresh: validate/refresh feeds ready.json; if it fails the auto step cannot select tasks
//              safely, so the cycle aborts the remaining step.
//   - auto:    failures are recorded; nothing runs after it.
// The cycle exits non-zero when any executed step failed. Busy at start is handled by the shared
// exec-run lock (--if-busy skip records a routine "skipped"; wait/fail behave as for run/resume).
export async function runCycleMode(opts: RunOpts): Promise<void> {
  const resolvedPaths = resolveProjectPaths({ project: opts.project });
  const projectId = resolvedPaths.projectId ?? opts.project;
  const dryRun = !!opts.dryRun;
  const stepOutcomes: string[] = [];
  let anyFailure = false;

  // runResumeMode / runBatchMode report failure via process.exitCode. Read and reset it around
  // each step so one step's exit code cannot leak into the next step's outcome.
  const takeStepFailure = (): boolean => {
    const failed = process.exitCode !== undefined && process.exitCode !== 0;
    process.exitCode = 0;
    return failed;
  };

  // Step 1/5: resume due deferred-limit tasks.
  process.stdout.write("[cycle] step 1/5: resume due deferred-limit tasks\n");
  process.exitCode = 0;
  await runResumeMode({ ...opts, due: true });
  if (takeStepFailure()) {
    anyFailure = true;
    stepOutcomes.push("resume=failure");
    process.stdout.write("[cycle] resume reported failures — continuing to run Ready tasks\n");
  } else {
    stepOutcomes.push("resume=success");
  }

  // Step 2/5: rebuild doc-index before recalculating schedule state, so deliverables created by
  // the resume step, or left unindexed by a prior cycle run, are resolvable before Ready
  // selection instead of only becoming resolvable on a later, out-of-band index build.
  process.stdout.write("[cycle] step 2/5: rebuild doc index\n");
  if (dryRun) {
    process.stdout.write("  [dry-run] specdojo index build\n");
    stepOutcomes.push("index=success");
  } else if (!spawnIndexBuild()) {
    stepOutcomes.push("index=failure");
    process.stdout.write("[cycle] index build failed — aborting auto step\n");
    process.stdout.write(`[cycle] summary: ${stepOutcomes.join(", ")}\n`);
    process.exitCode = 1;
    return;
  } else {
    stepOutcomes.push("index=success");
  }

  // Step 3/5 is conditional: regenerate only stale/missing generated tracks. It intentionally
  // emits nothing and adds nothing to the summary when no rebuild is needed.
  const rebuild = await rebuildStaleGeneratedTracksForCycle(
    resolvedPaths.schedulePath,
    projectId,
    dryRun,
  );
  if (rebuild.status === "failure") {
    stepOutcomes.push("schedule=failure");
    process.stdout.write(`[cycle] summary: ${stepOutcomes.join(", ")}\n`);
    process.exitCode = 1;
    return;
  }
  if (rebuild.status === "success") stepOutcomes.push("schedule=success");

  // Step 4/5: validate + refresh schedule state before selecting Ready tasks.
  process.stdout.write("[cycle] step 4/5: validate + refresh schedule state\n");
  if (dryRun) {
    process.stdout.write("  [dry-run] specdojo exec validate --schedule-only\n");
    process.stdout.write("  [dry-run] specdojo exec refresh\n");
    stepOutcomes.push("refresh=success");
  } else if (!spawnValidate(projectId)) {
    stepOutcomes.push("refresh=failure(validate)");
    process.stdout.write("[cycle] validate failed — aborting auto step\n");
    process.stdout.write(`[cycle] summary: ${stepOutcomes.join(", ")}\n`);
    process.exitCode = 1;
    return;
  } else if (!spawnRefresh(projectId)) {
    stepOutcomes.push("refresh=failure(refresh)");
    process.stdout.write("[cycle] refresh failed — aborting auto step\n");
    process.stdout.write(`[cycle] summary: ${stepOutcomes.join(", ")}\n`);
    process.exitCode = 1;
    return;
  } else {
    stepOutcomes.push("refresh=success");
  }

  // Step 5/5: run Ready tasks (auto loop). In dry-run the refresh above is skipped, so ready.json
  // may be stale/absent; preview the planned auto invocation instead of reading the cache.
  process.stdout.write("[cycle] step 5/5: run Ready tasks (--auto)\n");
  if (dryRun) {
    const autoArgs = ["exec", "run", "--auto"];
    if (projectId) autoArgs.push("--project", projectId);
    if (opts.strategy) autoArgs.push("--strategy", opts.strategy);
    if (opts.parallel) autoArgs.push("--parallel", opts.parallel);
    if (opts.executorBy) autoArgs.push("--executor-by", opts.executorBy);
    if (opts.reporterBy) autoArgs.push("--reporter-by", opts.reporterBy);
    if (opts.loop) {
      autoArgs.push("--loop");
      if (opts.maxRounds) autoArgs.push("--max-rounds", opts.maxRounds);
    }
    process.stdout.write(`  [dry-run] specdojo ${autoArgs.join(" ")}\n`);
    stepOutcomes.push("auto=success");
  } else {
    process.exitCode = 0;
    await runBatchMode({ ...opts, auto: true, cycleRebuildStaleTracks: true });
    // A drain by `exec stop` is not a failure; keep its exit code for the caller (PJR-32PN).
    if (process.exitCode === EXEC_STOP_EXIT_CODE) {
      stepOutcomes.push("auto=stopped");
      process.stdout.write(`[cycle] summary: ${stepOutcomes.join(", ")}\n`);
      process.exitCode = EXEC_STOP_EXIT_CODE;
      return;
    }
    if (takeStepFailure()) {
      anyFailure = true;
      stepOutcomes.push("auto=failure");
    } else {
      stepOutcomes.push("auto=success");
    }
  }

  process.stdout.write(`[cycle] summary: ${stepOutcomes.join(", ")}\n`);
  if (anyFailure) process.exitCode = 1;
}

export function registerCycleCommand(exec: Command): void {
  const cmd = exec
    .command("cycle")
    .description(
      "Run limit-resume, doc-index rebuild, stale track rebuild, schedule refresh, and the --auto loop as one ordered sequence under a single project lock",
    );

  cmd.option("--project <projectId>", "Project id in .specdojo/specdojo.config.json");
  cmd.option(
    "--strategy <s>",
    "Task selection strategy for the auto step: critical-first|fifo (default: critical-first)",
  );
  cmd.option("--parallel <n>", "Number of tasks to resume / run in parallel", "1");
  cmd.option("--loop", "Repeat the auto step until no Ready tasks remain", false);
  cmd.option("--max-rounds <n>", "Maximum number of auto rounds when using --loop");
  cmd.option(
    "--edit-by <nickname>",
    "agent-members.yaml nickname for edit-mode tasks (resume + auto)",
  );
  cmd.option(
    "--review-by <nickname>",
    "agent-members.yaml nickname for review-mode tasks (resume + auto)",
  );
  cmd.option(
    "--executor-by <nickname>",
    "agent-members.yaml executor nickname for pipeline tasks (resume + auto)",
  );
  cmd.option(
    "--reporter-by <nickname>",
    "agent-members.yaml reporter nickname for pipeline tasks (resume + auto)",
  );
  cmd.option("--worktree-base <path>", "Override worktree base directory");
  cmd.option(
    "--exec-defaults <path>",
    "Path to exec-defaults.yaml global config (default: .specdojo/exec-defaults.yaml)",
  );
  cmd.option(
    "--if-busy <policy>",
    "When another exec is running for the project: skip|wait|fail (default: fail)",
    "fail",
  );
  cmd.option("--dry-run", "Print resolved steps without executing", false);

  cmd.action(async (opts: RunOpts) => {
    try {
      await withProjectExecRunLock(opts, "cycle", async () => {
        await intakeSyncBranchesForRun(opts, "cycle");
        await withTrailingRunRecords(opts, "cycle", () => runCycleMode(opts));
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      process.stdout.write(message + "\n");
      process.exitCode = 1;
    }
  });
}

// Restore a Schedule pipeline at its runner-owned integration stage without resolving or starting
// an agent. The block event supplies the run-scoped state reference; both agent stages must still
// be succeeded and the original worktree/result must exist before any lifecycle state is changed.
export function prepareScheduleIntegrationResume(params: {
  task: ReadyTaskView;
  taskState: CurrentState | undefined;
  actor: string;
  projectId: string | undefined;
  repoRoot: string;
  executionPath: string;
  schedulePath: string;
}): PreparedTask {
  const { task, taskState, actor, projectId, repoRoot, executionPath, schedulePath } = params;
  const stateRef =
    typeof taskState?.meta?.pipeline_state_ref === "string"
      ? taskState.meta.pipeline_state_ref
      : undefined;
  if (!stateRef) {
    throw new Error(`integration resume has no pipeline_state_ref for ${task.id}`);
  }

  const worktreeTaskId = qualifyTaskId(projectId, task.id);
  const foundWorktree = findExecWorktree(repoRoot, worktreeTaskId);
  if (!foundWorktree) throw new Error(`no exec worktree to resume integration for ${task.id}`);
  const worktree = withProductWorktrees(
    foundWorktree,
    configuredProductRepos(schedulePath),
    worktreeTaskId,
  );

  const checkpoint = loadPipelineResumeCheckpoint({
    worktreePath: worktree.path,
    stateRef,
    taskId: task.id,
  });
  if (!checkpoint) throw new Error(`pipeline state is missing or invalid for ${task.id}`);
  if (
    checkpoint.state.stages.executor.status !== "succeeded" ||
    checkpoint.state.stages.reporter.status !== "succeeded"
  ) {
    throw new Error(
      `integration resume requires succeeded executor and reporter stages for ${task.id}`,
    );
  }

  const resultPath = recordPathForRead(executionPath, "result", task.id);
  const worktreeResultPath = pathInsideWorktree(repoRoot, worktree.path, resultPath);
  if (!existsSync(resultPath) || !existsSync(worktreeResultPath)) {
    throw new Error(`result is missing for integration resume: ${task.id}-result.md`);
  }
  // 統合再開でも、root に未 commit のまま残る claim / plan / result の作業コピーを merge 前に
  // 解放できるよう、通常実行と同じ checkpoint パスを持たせる。
  const claimEventPath = findClaimEventPath(schedulePath, task.id, {
    repoRoot,
    worktreePath: worktree.path,
  });
  const checkpointPaths = withPlanConventionsFiles([
    recordPathForRead(executionPath, "plan", task.id),
    resultPath,
    ...checkpointEventPaths(schedulePath, [claimEventPath]),
    ...gradeCheckpointPaths({ repoRoot, executionPath }),
  ]);

  return {
    task,
    actor,
    claimActor: claimOwnerOf(taskState) ?? actor,
    agentCandidates: [],
    plan: "",
    prompt: "",
    worktree,
    resultPath,
    resultScaffold: readResultFrontmatterSnapshot(resultPath),
    checkpointPaths,
    pipelineRunId: checkpoint.state.run_id,
    pipelineResumeStage: "integrate",
    pipelineStateRef: stateRef,
  };
}

// task 自身の run の記録（repo 相対）。block の後の記帳 commit（PJR-DVNV）が統合先へ入れた
// 作業コピーは、exec branch 側の同じ記録と両側の追加として競合する。再開の取り込みでは exec branch
// 側を採る。統合の merge と同じ向きで、再開した executor はこの記録を引き継いで書き直し、後の統合も
// 統合先の側に変更が無いため競合しない。
function taskRunRecordPaths(params: {
  repoRoot: string;
  executionPath: string;
  branches: readonly string[];
  taskId: string;
}): string[] {
  const paths = params.branches.flatMap((branch) =>
    branchOwnedRunRecordPaths({ ...params, branch }).map((path) =>
      repoRelative(params.repoRoot, path),
    ),
  );
  return [...new Set(paths)].sort();
}

// 統合の段で止まった task を executor へ戻す前の準備（PJR-ED0K）。worktree が merge の途中なら、
// 解消に `git merge --abort` が要り stage 済みの成果を失うため、状態を変えずに止める。止まって
// いなければ、統合先（project は root の現在ブランチ）の直しを exec branch へ取り込む。
// 未 commit の成果と run の記録は取り込みの前に控えて戻し、戻せない場合は取り込み前へ戻して止める。
export function prepareExecutorResumeFromIntegration(params: {
  taskId: string;
  worktree: ExecWorktree;
  state: PipelineState;
  repoRoot: string;
  schedulePath: string;
  executionPath: string;
  dryRun: boolean;
}): IntegrationTargetSync[] {
  const { taskId, worktree, repoRoot } = params;
  const blocker = executorResumeWorktreeBlocker({
    taskId,
    worktree,
    context: {
      repoRoot,
      schedulePath: params.schedulePath,
      executionPath: params.executionPath,
    },
    integrationCommand: `exec resume --task ${taskId}`,
    executorCommand: `exec resume --task ${taskId} --resume-from executor`,
  });
  if (blocker) throw new Error(blocker);
  if (params.dryRun) return [];
  process.stdout.write(`  Syncing integration targets before executor resume: ${taskId}\n`);
  let synced: IntegrationTargetSync[];
  try {
    const projectTarget = currentBranch(repoRoot);
    synced = syncTaskWorktreesWithIntegrationTargets({
      worktree,
      projectTarget,
      message: `exec(${taskId}): merge integration target before executor resume`,
      projectOursPaths: taskRunRecordPaths({
        repoRoot,
        executionPath: params.executionPath,
        branches: [worktree.branch, projectTarget],
        taskId,
      }),
      integratedProducts: mergedRepoNames(params.state),
    });
  } catch (error) {
    throw new Error(
      `cannot sync the worktree with the integration target before executor resume of ` +
        `${taskId}: ${error instanceof Error ? error.message : String(error)}; ` +
        `resolve it in ${worktree.path} and run exec resume --task ${taskId} --resume-from executor again`,
      { cause: error },
    );
  }
  for (const entry of synced) {
    process.stdout.write(
      `  [sync] ${entry.repo}: ${entry.status} (${entry.target})` +
        `${entry.detail ? ` — ${entry.detail}` : ""}\n`,
    );
  }
  return synced;
}

function validateScheduleResumeOptions(opts: RunOpts): void {
  if (opts.resumeFrom !== undefined) {
    if (opts.resumeFrom !== "executor") throw new Error('--resume-from must be "executor".');
    if (!opts.task || opts.due) {
      throw new Error("--resume-from requires --task and cannot be combined with --due.");
    }
  }
}

export function selectAutomaticResumeTasks(
  tasks: ReturnType<typeof foldEventsToState>["tasks"],
): string[] {
  return Object.entries(tasks)
    .filter(
      ([, task]) =>
        task.state === "doing" ||
        (task.state === "blocked" &&
          (task.meta?.pipeline_stage === "reporter" || task.meta?.pipeline_stage === "integrate") &&
          typeof task.meta?.pipeline_state_ref === "string" &&
          task.meta.pipeline_state_ref.length > 0),
    )
    .map(([id]) => id)
    .sort();
}

// Resume interrupted doing tasks and eligible blocked pipeline stages. Unlike --auto (which selects from
// ready.json and provably excludes "doing"/"blocked" tasks), resume folds the event log to find
// in-flight tasks and re-runs each on its existing worktree, reusing the claiming actor and the
// partially-filled result (scaffoldResult is idempotent; the worktree is reused). No validate/build
// pass — selection comes from events, not the generated cache.
export async function runResumeMode(opts: RunOpts): Promise<void> {
  validateScheduleResumeOptions(opts);
  const resolvedPaths = resolveProjectPaths({ project: opts.project });
  activateResolvedProjectPaths(resolvedPaths);
  const { schedulePath, executionPath, catalogPath, rolesPath, viewpointsPath, projectContext } =
    resolvedPaths;
  const projectId = resolvedPaths.projectId ?? opts.project;
  // Register runs resume through `exec run --register --resume`. If an item is passed here,
  // explain incompatible fields before the schedule-only lookup can hide the update guidance.
  if (projectId && opts.task && PJR_ID_RE.test(opts.task)) {
    const { registerPaths, item } = resolveRegisterRunTarget(projectId, opts.task);
    const blocker = registerUnknownFieldBlockReason(registerPaths, item);
    if (blocker) throw new Error(blocker);
    throw new Error(
      `Use \`specdojo exec run --project ${projectId} --register ${item.id} --worktree --resume\` to resume a register item.`,
    );
  }
  const planGenPaths: PlanGenPaths = { catalogPath, rolesPath, viewpointsPath, projectContext };
  const repoRoot = specdojoRootDir();
  const worktreeBase = resolveWorktreeBase(
    repoRoot,
    opts.worktreeBase,
    configuredWorktreeBase(schedulePath),
  );
  const parallel = parseParallel(opts.parallel);
  const dryRun = !!opts.dryRun;
  const execDefaults = loadExecDefaultsConfig(
    resolveExecDefaultsPath(opts, schedulePath),
    executionPath,
  );
  const roster = loadRosterForExecutionPath(executionPath);
  const { localIdToPhaseSets, phaseSetSuffixToId } = buildTaskPhaseMap(schedulePath);

  // Resolve current state from the event log (not the state.json cache) so freshly claimed/blocked
  // tasks within a just-interrupted run are reflected.
  const schedule = buildScheduleIndex(schedulePath);
  const events = readAllEventFiles(schedulePath);
  const initTasks = buildInitialStateFromStrategy(schedulePath, schedule);
  let snapshot = foldEventsToState(events, schedule, schedulePath, initTasks);
  const initialTaskStates = new Map(
    Object.entries(snapshot.tasks).map(([id, state]) => [
      id,
      { ...state, ...(state.meta ? { meta: { ...state.meta } } : {}) },
    ]),
  );
  let doingIds: string[];
  let executorResume: Extract<RegisterResumeTarget, { stage: "executor" }> | undefined;
  let executorWorktree: ReturnType<typeof withProductWorktrees> | undefined;
  let pendingExecutorUnblock: ReturnType<typeof buildEvent> | undefined;
  // Tasks whose block this resume has already lifted in the event log.
  const unblockedIds = new Set<string>();

  // Validate before changing lifecycle state or generating a plan. Interrupted doing tasks may
  // have no block metadata, so discover their latest run in the existing worktree as register does.
  if (opts.resumeFrom === "executor" && opts.task) {
    const task = buildTaskView(schedulePath, executionPath, opts.task);
    if (!task.agent_pipeline) throw new Error("--resume-from requires an agent_pipeline task.");
    const taskState = snapshot.tasks[opts.task];
    const blockedStage =
      taskState?.state === "blocked" ? taskState.meta?.pipeline_stage : undefined;
    // A blocked executor stage is accepted here; selectScheduleExecutorResume admits it only when
    // the runner rejected the executor report before the reporter (PJR-1GCD).
    if (
      taskState?.state !== "doing" &&
      blockedStage !== "reporter" &&
      blockedStage !== "integrate" &&
      blockedStage !== "executor"
    ) {
      throw new Error(
        "--resume-from executor requires a doing task or a blocked reporter, integrate, or executor stage.",
      );
    }
    const worktreeTaskId = qualifyTaskId(projectId, opts.task);
    const found = findExecWorktree(repoRoot, worktreeTaskId);
    if (!found) throw new Error(`no exec worktree to resume executor for ${opts.task}`);
    const lookup = selectScheduleExecutorResume(
      loadRegisterResumeCandidates({
        repoRoot,
        worktreePath: found.path,
        executionPath,
        taskId: opts.task,
      }),
    );
    if (lookup.kind !== "resumable") throw new Error(lookup.reason);
    if (lookup.target.stage !== "executor") throw new Error("no executor stage to resume");
    executorResume = lookup.target;
    executorWorktree = withProductWorktrees(
      found,
      configuredProductRepos(schedulePath),
      worktreeTaskId,
    );
    if (stoppedInIntegration(executorResume.state)) {
      prepareExecutorResumeFromIntegration({
        taskId: opts.task,
        worktree: executorWorktree,
        state: executorResume.state,
        repoRoot,
        schedulePath,
        executionPath,
        dryRun,
      });
    }
  }

  if (opts.due) {
    let lock: SchedulerLock | undefined;
    try {
      lock = await acquireSchedulerLockAsync(schedulePath, {
        actor: opts.by ?? "exec-limit-resume",
        ...integrationLockTiming(),
      });
      // Re-fold after acquiring the scheduler lock. A concurrent routine may have already
      // unblocked the task; only tasks that are still blocked and due are claimed below.
      const lockedEvents = readAllEventFiles(schedulePath);
      snapshot = foldEventsToState(lockedEvents, schedule, schedulePath, initTasks);
      const products = configuredProductRepos(schedulePath);
      let dueTasks = selectDueDeferredLimitTasks(snapshot, new Date(), (taskId) => ({
        ...registeredRecordPathRoots(),
        worktree: plannedProjectWorktreePath(
          worktreeBase,
          qualifyTaskId(projectId, taskId),
          products,
        ),
      }));
      if (opts.task) dueTasks = dueTasks.filter((task) => task.taskId === opts.task);
      doingIds = dueTasks.map((task) => task.taskId);

      if (!dryRun) {
        for (const task of dueTasks) {
          const existingMeta = snapshot.tasks[task.taskId]?.meta ?? {};
          const meta = Object.entries(existingMeta).map(
            ([key, value]) => `${key}=${String(value)}`,
          );
          meta.push("limit_resume_claimed=true");
          const event = buildEvent("unblock", {
            task: task.taskId,
            by: task.actor || "exec-limit-resume",
            msg: `automatic limit resume due at ${task.resumeAt}`,
            meta,
          });
          writeEventFile(schedulePath, event);
          unblockedIds.add(task.taskId);
        }
      }
      // Use the post-unblock state for actor/command resolution below. In dry-run mode this is
      // only an in-memory projection; otherwise it mirrors the events just written.
      for (const task of dueTasks) {
        snapshot.tasks[task.taskId] = {
          ...snapshot.tasks[task.taskId],
          state: "doing",
          last_by: task.actor || "exec-limit-resume",
          last_type: "unblock",
        };
      }
    } finally {
      if (lock) releaseSchedulerLock(lock);
    }
  } else {
    doingIds = opts.task ? [opts.task] : selectAutomaticResumeTasks(snapshot.tasks);

    for (const taskId of doingIds) {
      const taskState = snapshot.tasks[taskId];
      const blockedPipelineStage = taskState?.meta?.pipeline_stage;
      const canResumeBlockedPipeline =
        taskState?.state === "blocked" &&
        (blockedPipelineStage === "executor" ||
          blockedPipelineStage === "reporter" ||
          blockedPipelineStage === "integrate") &&
        typeof taskState.meta?.pipeline_state_ref === "string" &&
        taskState.meta.pipeline_state_ref.length > 0;
      if (canResumeBlockedPipeline) {
        const actor = claimOwnerOf(taskState) ?? opts.by ?? "exec-pipeline-resume";
        if (!dryRun) {
          const resumeMeta = {
            ...taskState.meta,
            ...(executorResume
              ? { pipeline_stage: "executor", pipeline_state_ref: executorResume.stateRef }
              : {}),
          };
          const meta = Object.entries(resumeMeta).map(([key, value]) => `${key}=${String(value)}`);
          meta.push("pipeline_resume_claimed=true");
          const event = buildEvent("unblock", {
            task: taskId,
            by: actor,
            msg:
              opts.resumeFrom === "executor"
                ? "resume executor from persisted pipeline state (--resume-from executor)"
                : blockedPipelineStage === "integrate"
                  ? "resume integration from persisted pipeline state"
                  : blockedPipelineStage === "reporter"
                    ? "resume reporter from persisted pipeline state"
                    : "resume executor from persisted pipeline state",
            meta,
          });
          if (executorResume || (opts.executorBy && blockedPipelineStage === "executor"))
            pendingExecutorUnblock = event;
          else {
            writeEventFile(schedulePath, event);
            unblockedIds.add(taskId);
          }
        }
        snapshot.tasks[taskId] = {
          ...taskState,
          state: "doing",
          last_by: actor,
          last_type: "unblock",
        };
      } else if (opts.task && taskState?.state !== "doing") {
        process.stdout.write(
          `[resume] ${taskId} is not resumable (state: ${taskState?.state ?? "unknown"}) — nothing to resume.\n`,
        );
        process.exitCode = 1;
        return;
      }
    }
  }

  if (doingIds.length === 0) {
    process.stdout.write(
      opts.due
        ? "[resume] no due deferred-limit tasks — exit\n"
        : "[resume] no resumable tasks — exit\n",
    );
    return;
  }

  process.stdout.write(
    opts.due
      ? `[resume] ${doingIds.length} due deferred-limit task(s): ${doingIds.join(", ")}\n`
      : `[resume] ${doingIds.length} resumable task(s): ${doingIds.join(", ")}\n`,
  );

  // A setup failure runs no agent. Put back the block that this resume lifted, with its limit and
  // stage records, so the next `exec resume --due` or `--task` picks the task up again.
  const restoreBlock = (taskId: string, cause: string): void => {
    if (!unblockedIds.has(taskId)) return;
    const taskState = snapshot.tasks[taskId];
    const meta = Object.fromEntries(
      Object.entries(taskState?.meta ?? {})
        .filter(([key]) => key !== "limit_resume_claimed" && key !== "pipeline_resume_claimed")
        .map(([key, value]) => [key, String(value)]),
    );
    spawnBlock(
      projectId,
      taskId,
      claimOwnerOf(taskState) ?? (opts.due ? "exec-limit-resume" : "exec-pipeline-resume"),
      `resume setup error: ${cause}; next: fix the cause and run exec resume --task ${taskId}` +
        `${opts.due ? " (or --due)" : ""} again`,
      meta,
    );
  };

  for (let offset = 0; offset < doingIds.length; offset += parallel) {
    const batch = doingIds.slice(offset, offset + parallel);
    const preparedTasks: PreparedTask[] = [];
    for (const taskId of batch) {
      try {
        const task = buildTaskView(schedulePath, executionPath, taskId);
        const resolved = resolveClaimingActor(snapshot.tasks[taskId], opts.by);
        // --resume-from executor は統合の段で止まった task でも executor から再実行する。
        const prepared =
          !executorResume && snapshot.tasks[taskId]?.meta?.pipeline_stage === "integrate"
            ? prepareScheduleIntegrationResume({
                task,
                taskState: snapshot.tasks[taskId],
                actor:
                  resolved.actor ?? claimOwnerOf(snapshot.tasks[taskId]) ?? "exec-pipeline-resume",
                projectId,
                repoRoot,
                executionPath,
                schedulePath,
              })
            : await prepareSingleTask(
                task,
                projectId,
                repoRoot,
                schedulePath,
                executionPath,
                roster,
                localIdToPhaseSets,
                phaseSetSuffixToId,
                resolved.actor,
                { edit: opts.editBy, review: opts.reviewBy },
                { executor: opts.executorBy, reporter: opts.reporterBy },
                resolved.actor,
                dryRun,
                true, // skipClaim: the task is already "doing" and remains claimed
                worktreeBase,
                planGenPaths,
                execDefaults,
                undefined,
                {
                  stage: executorResume
                    ? "executor"
                    : snapshot.tasks[taskId]?.meta?.pipeline_stage === "reporter"
                      ? "reporter"
                      : snapshot.tasks[taskId]?.meta?.pipeline_stage === "executor"
                        ? "executor"
                        : undefined,
                  stateRef:
                    executorResume?.stateRef ??
                    (typeof snapshot.tasks[taskId]?.meta?.pipeline_state_ref === "string"
                      ? snapshot.tasks[taskId]?.meta?.pipeline_state_ref
                      : undefined),
                  ...(executorResume
                    ? { executorTarget: executorResume, worktree: executorWorktree }
                    : {}),
                },
                { ...opts, ignoreFallbackToSameAgent: true },
              );
        if (typeof prepared !== "string") {
          const priorTaskState = initialTaskStates.get(taskId);
          const previousActor = claimOwnerOf(priorTaskState);
          const resumingExecutorStage =
            prepared.pipelineResumeStage !== "reporter" &&
            prepared.pipelineResumeStage !== "integrate";
          if (
            resumingExecutorStage &&
            previousActor &&
            prepared.actor &&
            prepared.actor !== previousActor
          ) {
            if (!dryRun) {
              const releaseEvent = buildEvent("release", {
                task: taskId,
                by: previousActor,
                msg:
                  opts.resumeFrom === "executor"
                    ? `release claim to switch executor to ${prepared.actor} (--resume-from executor)`
                    : `release claim to switch executor to ${prepared.actor}`,
                meta: ["pipeline_resume_released=true", `replaced_by=${prepared.actor}`],
              });
              const resumeMeta: Record<string, unknown> = {
                ...(priorTaskState?.meta ?? {}),
                ...(executorResume
                  ? { pipeline_stage: "executor", pipeline_state_ref: executorResume.stateRef }
                  : {}),
                pipeline_resume_claimed: "true",
                previous_actor: previousActor,
              };
              const meta = Object.entries(resumeMeta).map(
                ([key, value]) => `${key}=${String(value)}`,
              );
              const claimEvent = buildEvent("claim", {
                task: taskId,
                by: prepared.actor,
                msg:
                  opts.resumeFrom === "executor"
                    ? `claim task as resumed executor ${prepared.actor} (--resume-from executor)`
                    : `claim task as resumed executor ${prepared.actor}`,
                meta,
              });
              recordClaimRun(claimEvent, executionPath);
              writeEventFile(schedulePath, releaseEvent);
              writeEventFile(schedulePath, claimEvent);
            }
            pendingExecutorUnblock = undefined;
            snapshot.tasks[taskId] = {
              ...snapshot.tasks[taskId],
              state: "doing",
              last_by: prepared.actor,
              claimed_by: prepared.actor,
              last_type: "claim",
            };
            prepared.claimActor = prepared.actor;
          } else {
            if (pendingExecutorUnblock) {
              if (!dryRun) writeEventFile(schedulePath, pendingExecutorUnblock);
              pendingExecutorUnblock = undefined;
            }
            // The claim stays with its holder when --by or a stage override runs another agent.
            // last_by may be whoever unblocked or noted the task, so it does not name the holder.
            prepared.claimActor = claimOwnerOf(snapshot.tasks[taskId]) ?? prepared.claimActor;
          }
          const attempts = snapshot.tasks[taskId]?.meta?.limit_attempts;
          prepared.priorLimitAttempts =
            typeof attempts === "string" && /^\d+$/.test(attempts)
              ? Number.parseInt(attempts, 10)
              : 0;
          preparedTasks.push(prepared);
        } else if (prepared === "failure") {
          restoreBlock(taskId, "could not prepare the task (see the run output)");
          process.exitCode = 1;
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        process.stderr.write(`[resume] setup error for ${taskId}: ${message}\n`);
        restoreBlock(taskId, message);
        process.exitCode = 1;
      }
    }

    if (preparedTasks.length === 0) continue;

    const settled = await Promise.allSettled(
      preparedTasks.map((prepared) =>
        runPreparedTask(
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
    for (const [index, result] of settled.entries()) {
      if (result.status === "rejected") {
        const prepared = preparedTasks[index];
        const message =
          result.reason instanceof Error ? result.reason.message : String(result.reason);
        process.stderr.write(`[resume] error: ${prepared.worktree.name}: ${message}\n`);
        if (!dryRun) {
          const completedAt = new Date().toISOString();
          if (prepared.resultPath)
            await updateResultStatus(prepared.resultPath, "blocked", completedAt);
          spawnBlock(projectId, prepared.task.id, prepared.claimActor, `runner error: ${message}`, {
            limit_deferred: "false",
            ...stageActorMeta(prepared.claimActor, prepared.actor),
          });
        }
        process.exitCode = 1;
      } else if (result.value === "failure") {
        process.exitCode = 1;
      }
    }
  }
}

export function registerResumeCommand(exec: Command): void {
  const cmd = exec
    .command("resume")
    .description(
      "Resume in-flight tasks, blocked reporter/integration stages, or due deferred-limit tasks on existing worktrees",
    );

  cmd.option("--project <projectId>", "Project id in .specdojo/specdojo.config.json");
  cmd.option(
    "--task <taskId>",
    'Resume only this task ("doing", blocked pipeline stage, or due with --due)',
  );
  cmd.option(
    "--due",
    "Atomically claim and resume only retryable limit blocks whose resume time has arrived",
    false,
  );
  cmd.option(
    "--resume-from <stage>",
    "Restart at executor, preserving existing work (requires --task; cannot be combined with --due)",
  );
  cmd.option(
    "--by <nickname>",
    "Select an agent-members.yaml agent (default: the agent that claimed the task)",
  );
  cmd.option(
    "--edit-by <nickname>",
    "agent-members.yaml nickname for edit-mode tasks (overrides the claiming actor)",
  );
  cmd.option(
    "--review-by <nickname>",
    "agent-members.yaml nickname for review-mode tasks (overrides the claiming actor)",
  );
  cmd.option("--executor-by <nickname>", "agent-members.yaml executor nickname for pipeline tasks");
  cmd.option("--reporter-by <nickname>", "agent-members.yaml reporter nickname for pipeline tasks");
  cmd.option(
    "--on-rate-limit <action>",
    "Pinned-agent rate-limit action: stop|wait|fallback (overrides rate_limit_policy.pinned)",
  );
  cmd.option(
    "--fallback-executor-by <nickname>",
    "Fallback executor after a rate limit or configured connection error",
  );
  cmd.option(
    "--fallback-reporter-by <nickname>",
    "Fallback reporter after a rate limit or configured connection error",
  );
  cmd.option("--parallel <n>", "Number of tasks to resume in parallel", "1");
  cmd.option("--worktree-base <path>", "Override worktree base directory");
  cmd.option(
    "--exec-defaults <path>",
    "Path to exec-defaults.yaml global config (default: .specdojo/exec-defaults.yaml)",
  );
  cmd.option(
    "--if-busy <policy>",
    "When another exec is running for the project: skip|wait|fail (default: fail)",
    "fail",
  );
  cmd.option("--dry-run", "Print resolved commands without executing", false);

  cmd.action(async (opts: RunOpts) => {
    try {
      validateScheduleResumeOptions(opts);
      if (opts.by && opts.executorBy) {
        process.stdout.write("Specify either --by or --executor-by, not both.\n");
        process.exitCode = 1;
        return;
      }
      if (opts.onRateLimit && !["stop", "wait", "fallback"].includes(opts.onRateLimit)) {
        process.stdout.write('--on-rate-limit must be "stop", "wait", or "fallback".\n');
        process.exitCode = 1;
        return;
      }
      await withProjectExecRunLock(opts, "resume", async () => {
        await intakeSyncBranchesForRun(opts, "resume");
        await withTrailingRunRecords(opts, "resume", () => runResumeMode(opts));
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      process.stdout.write(message + "\n");
      process.exitCode = 1;
    }
  });
}
