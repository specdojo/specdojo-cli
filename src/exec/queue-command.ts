import type { Command } from "commander";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { gitEnvironment } from "../shared/git-environment.js";
import { spawnInvocation } from "../shared/platform-spawn.js";
import { selfRunArgs } from "../shared/spawn-self.js";
import { exitQuietlyOnClosedStdout } from "../shared/stdout-epipe.js";
import { specdojoRootDir } from "../shared/specdojo-config.js";
import { addProjectOptions, printCommandError, resolveProjectId } from "./core.js";
import { runParentValidationBatch } from "./parent-validation.js";
import { updateDistBuildFailureMarker } from "./post-integration.js";
import { resolveProjectPaths } from "./project.js";
import {
  appendQueueSteps,
  removeQueueStep,
  cancelQueue,
  createQueueRecord,
  formatQueueSummary,
  isQueueFinished,
  listQueueRecords,
  loadQueueRecord,
  queueIdNamingAdvice,
  queueLockPath,
  queueRecordPath,
  queueStepDisplay,
  queueStepLaneLabel,
  runQueue,
  validateQueueId,
  writeQueueRecord,
  type QueueLane,
  type QueueStepInput,
  type QueueRecord,
  type QueueStep,
  type QueueStopHooks,
  type QueueStepOutcome,
} from "./queue.js";
import { loadExecDefaultsConfig, resolveMaxConcurrentRuns } from "./agent-config.js";
import { resolveExecDefaultsPath } from "./run/shared.js";
import { execOutputLocale, execTranslator } from "./messages/index.js";
import { acquireExecRunLock, releaseExecRunLock, ROUTINE_BUSY_SKIP_EXIT_CODE } from "./run/lock.js";
import { isLiveLock } from "../shared/cross-process-lock.js";
import {
  EXEC_QUEUE_ID_ENV,
  finishStopRequest,
  readStopRequest,
  type StopTarget,
} from "./stop-request.js";

/** Spawn the specdojo CLI without a shell and resolve when that process exits. */
function runSpecdojoStep(argv: string[], queueId: string): Promise<QueueStepOutcome> {
  const invocation = spawnInvocation(...selfRunArgs(argv));
  return new Promise((resolveOutcome) => {
    const child = spawn(invocation.command, invocation.args, {
      ...invocation.options,
      cwd: specdojoRootDir(),
      // The queue id lets an `exec run --auto` step honor `exec stop --queue <queueId>`.
      env: { ...gitEnvironment(), [EXEC_QUEUE_ID_ENV]: queueId },
      shell: false,
      stdio: "inherit",
    });
    child.once("error", (error) => resolveOutcome({ exitCode: null, summary: error.message }));
    child.once("close", (code, signal) =>
      resolveOutcome({
        exitCode: code,
        summary: signal
          ? `terminated by ${signal}`
          : code === ROUTINE_BUSY_SKIP_EXIT_CODE
            ? execTranslator(execOutputLocale())("queue.nothingRan", { code })
            : `exit code ${code ?? "unknown"}`,
      }),
    );
  });
}

/** `post-integration build-dist`: the PJR-8KXJ allowlisted build, under the project exec lock. */
async function runBuildDistStep(executionPath: string): Promise<QueueStepOutcome> {
  const handle = await acquireExecRunLock(executionPath, {
    actor: "exec-queue",
    ifBusy: "wait",
    onWait: () => process.stdout.write("[queue] exec busy — waiting to run build-dist\n"),
  });
  if (!handle) return { exitCode: null, summary: "could not acquire the exec lock" };
  try {
    const repoRoot = specdojoRootDir();
    const batch = await runParentValidationBatch(["build"], repoRoot);
    const validation = batch.validations[0];
    const failed = validation?.status !== "passed";
    updateDistBuildFailureMarker(repoRoot, failed, "exec queue build-dist");
    return { exitCode: failed ? 1 : 0, summary: validation?.summary ?? "build did not run" };
  } finally {
    releaseExecRunLock(handle);
  }
}

function executeQueueStep(executionPath: string, parallel: number) {
  let primaryRunning = false;
  return async (step: QueueStep, record: QueueRecord): Promise<QueueStepOutcome> => {
    if (step.kind === "post-integration") return runBuildDistStep(executionPath);
    const argv = [...step.argv];
    const has = (option: string) =>
      argv.some((token) => token === option || token.startsWith(`${option}=`));
    const register = step.kind === "exec-run" && (has("--register") || has("--register-filter"));
    let primary = false;
    if (parallel > 1 && register) {
      if (has("--in-place")) throw new Error("Parallel queue register steps require worktree mode");
      if (!has("--worktree")) argv.push("--worktree");
      if (!has("--join")) {
        if (primaryRunning) argv.push("--join");
        else {
          primaryRunning = true;
          primary = true;
        }
      }
    }
    if (parallel > 1 && !has("--if-busy")) argv.push("--if-busy", "wait");
    try {
      return await runSpecdojoStep(argv, record.queue_id);
    } finally {
      if (primary) primaryRunning = false;
    }
  };
}

function queueStopHooks(executionPath: string, queueId: string): QueueStopHooks {
  const target: StopTarget = { kind: "queue", queueId };
  const current = () => {
    try {
      return readStopRequest(executionPath, target);
    } catch {
      return undefined;
    }
  };
  return {
    pending: () => current()?.message,
    finish: (stoppedStep) => {
      const request = current();
      if (!request) return;
      const path = finishStopRequest(executionPath, request, {
        stopped_by: "queue",
        queue_step: stoppedStep,
      });
      process.stdout.write(`[queue] stop recorded: ${path}\n`);
    },
  };
}

/** Message of an open `exec stop --queue` request, for the queue status line. */
function queueStopMessage(executionPath: string, queueId: string): string | undefined {
  try {
    return readStopRequest(executionPath, { kind: "queue", queueId })?.message;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/** Whether the runner of a queue holds its lock; used by `exec stop --queue`. */
export function isQueueRunning(executionPath: string, queueId: string): boolean {
  return isLiveLock(queueLockPath(executionPath, queueId));
}

export function registerExecQueueCommands(exec: Command): void {
  const queue = exec
    .command("queue")
    .description(
      "Reserve grade / exec run / exec resume --task / post-integration steps and run them in order",
    );

  // Each command keeps its own ordered input. --lane selects the defaults and steps that follow.
  const configureSteps = (command: Command) => {
    const steps: QueueStepInput[] = [];
    const lanes: Record<string, QueueLane> = Object.create(null);
    let lane: string | undefined;
    command.option(
      "--lane <name>",
      "Select a lane for following steps and defaults (default: default)",
      (value: string) => {
        lane = validateQueueId(value);
        return value;
      },
    );
    for (const option of [
      "executor-by",
      "reporter-by",
      "fallback-executor-by",
      "fallback-reporter-by",
      "integration-branch",
      "on-rate-limit",
    ]) {
      command.option(
        `--${option} <value>`,
        `Default --${option} for exec run steps in the selected lane; step options override it`,
        (value: string) => {
          const defaults = (lanes[lane ?? "default"] ??= { defaults: [] }).defaults;
          const key = `--${option}`;
          // Last assignment wins; integration targets are keyed by repository.
          for (let i = defaults.length - 2; i >= 0; i -= 2) {
            if (
              defaults[i] === key &&
              (option !== "integration-branch" ||
                defaults[i + 1].split("=")[0] === value.split("=")[0])
            )
              defaults.splice(i, 2);
          }
          defaults.push(key, value);
          return value;
        },
      );
    }
    for (const [flag, policy] of [
      ["step", "stop"],
      ["step-continue", "continue"],
    ] as const) {
      command.option(
        `--${flag} <spec>`,
        policy === "stop"
          ? "Step whose failure stops its lane"
          : "Step whose failure allows the next step in its lane",
        (spec: string) => {
          steps.push({ spec, onFailure: policy, ...(lane ? { lane } : {}) });
          return spec;
        },
      );
    }
    addProjectOptions(command);
    return { steps, lanes };
  };
  const add = queue
    .command("add <queueId>")
    .description("Create a queue with ordered lanes under execution/queues/")
    .option(
      "--parallel <n>",
      "Maximum concurrent lanes (1..32), also capped by run.max_concurrent_runs",
      "1",
    )
    .option(
      "--on-lane-failure <policy>",
      "Stop all lanes or continue other lanes: stop|continue",
      "stop",
    );
  const addInput = configureSteps(add);
  add.action(
    (queueId: string, opts: { project?: string; parallel: string; onLaneFailure: string }) => {
      try {
        const { executionPath } = resolveProjectPaths({ project: opts.project });
        const path = queueRecordPath(executionPath, validateQueueId(queueId));
        if (existsSync(path)) throw new Error(`Queue already exists: ${path}`);
        if (opts.onLaneFailure !== "stop" && opts.onLaneFailure !== "continue")
          throw new Error("--on-lane-failure must be stop or continue");
        const advice = queueIdNamingAdvice(queueId);
        if (advice) process.stderr.write(`[queue] ${advice}\n`);
        const record = createQueueRecord({
          queueId,
          projectId: resolveProjectId(opts),
          steps: addInput.steps,
          lanes: addInput.lanes,
          parallel: Number(opts.parallel),
          onLaneFailure: opts.onLaneFailure,
        });
        writeQueueRecord(path, record);
        process.stdout.write(`Created queue: ${path}\n`);
        for (const step of record.steps)
          process.stdout.write(
            `  ${step.index}. ${queueStepLaneLabel(record, step)}[${step.on_failure}] ${queueStepDisplay(step)}\n`,
          );
      } catch (error) {
        printCommandError(error);
      }
    },
  );

  const append = queue
    .command("append <queueId>")
    .description("Append steps to an unfinished queue, including while it runs");
  const appendInput = configureSteps(append);
  append.action(async (queueId: string, opts: { project?: string }) => {
    try {
      const { executionPath } = resolveProjectPaths({ project: opts.project });
      const record = await appendQueueSteps(
        queueRecordPath(executionPath, validateQueueId(queueId)),
        appendInput.steps,
        appendInput.lanes,
      );
      process.stdout.write(`Appended steps: ${record.queue_id}\n`);
    } catch (error) {
      printCommandError(error);
    }
  });
  const remove = queue
    .command("remove <queueId> <index>")
    .description("Remove a pending step; stable step indices are not renumbered");
  addProjectOptions(remove);
  remove.action(async (queueId: string, index: string, opts: { project?: string }) => {
    try {
      const { executionPath } = resolveProjectPaths({ project: opts.project });
      await removeQueueStep(
        queueRecordPath(executionPath, validateQueueId(queueId)),
        Number(index),
      );
      process.stdout.write(`Removed step ${index}: ${queueId}\n`);
    } catch (error) {
      printCommandError(error);
    }
  });

  const run = queue
    .command("run <queueId>")
    .description("Run (or resume) ordered lanes up to their parallel limit");
  addProjectOptions(run);
  run.action(async (queueId: string, opts: { project?: string }) => {
    try {
      const { executionPath } = resolveProjectPaths({ project: opts.project });
      validateQueueId(queueId);
      const initial = loadQueueRecord(queueRecordPath(executionPath, queueId));
      const { schedulePath } = resolveProjectPaths({ project: opts.project });
      const defaults = loadExecDefaultsConfig(
        resolveExecDefaultsPath({}, schedulePath),
        executionPath,
      );
      const maxParallel = resolveMaxConcurrentRuns(defaults);
      const record = await runQueue({
        recordPath: queueRecordPath(executionPath, queueId),
        lockDir: queueLockPath(executionPath, queueId),
        execute: executeQueueStep(executionPath, Math.min(initial.parallel ?? 1, maxParallel)),
        maxParallel,
        stop: queueStopHooks(executionPath, queueId),
      });
      process.exitCode = record.state === "succeeded" ? 0 : 1;
    } catch (error) {
      printCommandError(error);
    }
  });

  const status = queue
    .command("status [queueId]")
    .description("Show queues, or the steps of one queue");
  addProjectOptions(status);
  status.action((queueId: string | undefined, opts: { project?: string }) => {
    exitQuietlyOnClosedStdout();
    try {
      const { executionPath } = resolveProjectPaths({ project: opts.project });
      if (queueId) {
        validateQueueId(queueId);
        const record = loadQueueRecord(queueRecordPath(executionPath, queueId));
        process.stdout.write(
          `${formatQueueSummary(record, queueLockPath(executionPath, queueId), queueStopMessage(executionPath, queueId))}\n`,
        );
        for (const step of record.steps) {
          const detail = step.summary ? ` (${step.summary})` : "";
          process.stdout.write(
            `  ${step.index}. ${step.status} ${queueStepLaneLabel(record, step)}[${step.on_failure}] ${queueStepDisplay(step)}${detail}\n`,
          );
        }
        return;
      }
      const { records, errors } = listQueueRecords(executionPath);
      if (records.length === 0) process.stdout.write("No queues.\n");
      for (const record of records) {
        process.stdout.write(
          `${formatQueueSummary(record, queueLockPath(executionPath, record.queue_id), queueStopMessage(executionPath, record.queue_id))}\n`,
        );
      }
      for (const error of errors) process.stderr.write(`ERROR: ${error}\n`);
      if (errors.length) process.exitCode = 1;
    } catch (error) {
      printCommandError(error);
    }
  });

  const cancel = queue
    .command("cancel <queueId>")
    .description("Cancel a queue; a running queue stops before its next step")
    .requiredOption("--msg <message>", "Reason for cancelling");
  addProjectOptions(cancel);
  cancel.action((queueId: string, opts: { project?: string; msg: string }) => {
    try {
      const { executionPath } = resolveProjectPaths({ project: opts.project });
      validateQueueId(queueId);
      const record = cancelQueue(queueRecordPath(executionPath, queueId), opts.msg);
      process.stdout.write(`Cancelled queue: ${record.queue_id}\n`);
    } catch (error) {
      printCommandError(error);
    }
  });
}

/** Unfinished queues appended to `exec status`, so reservations stay visible next to tasks. */
export function writeActiveQueueSummary(executionPath: string): void {
  const { records, errors } = listQueueRecords(executionPath);
  // Say so when a queue cannot be read, instead of leaving it out as if it did not exist.
  for (const error of errors) process.stderr.write(`WARNING: ${error}\n`);
  const active = records.filter((record) => !isQueueFinished(record));
  if (active.length === 0) return;
  process.stdout.write("\nqueues:\n");
  for (const record of active) {
    process.stdout.write(
      `  ${formatQueueSummary(record, queueLockPath(executionPath, record.queue_id), queueStopMessage(executionPath, record.queue_id))}\n`,
    );
  }
}
