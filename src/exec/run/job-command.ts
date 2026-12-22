import { readPlanFile } from "../../shared/plan-conventions.js";
import { relative, sep } from "node:path";
import {
  completeJobRun,
  executeJobCommand,
  isJobCommandTask,
  jobCommandText,
  type JobRunRecord,
} from "../../job/job.js";
import { specdojoRootDir } from "../../shared/specdojo-config.js";
import { loadExecDefaultsConfig } from "../agent-config.js";
import { recordCommandEvidence } from "../evidence.js";
import { execOutputLocale, execTranslator } from "../messages/index.js";
import {
  createPipelineState,
  pipelineStateLocation,
  updatePipelineStage,
  writePipelineState,
} from "../pipeline-state.js";
import { evidenceForReporter } from "../reporter.js";
import { renderReporterResult, scaffoldResult, updateResultStatus } from "../results.js";
import { runReporterStage } from "./agent-pipeline.js";
import { expandPromptRefs, loadRosterForExecutionPath } from "./agent.js";
import { resolveAgentOverride, resolveExecDefaultsPath, type RunOpts } from "./shared.js";
import { executeJobSequence } from "./job-sequence.js";

// Command Jobs: the runner executes the materialized command itself and, when the Job
// declares task.analysis, hands the command evidence to a reporter agent.
export async function runCommandJobMode(params: {
  opts: RunOpts;
  record: JobRunRecord;
  runPath: string;
  planPath: string;
  projectId: string;
  schedulePath: string;
  executionPath: string;
}): Promise<void> {
  const { opts, record, runPath, planPath, projectId, schedulePath, executionPath } = params;
  if (!isJobCommandTask(record.task)) throw new Error("Expected a command Job task.");
  if (opts.by || opts.executorBy) {
    throw new Error(
      "--by and --executor-by are not available for command Jobs; the runner executes command.",
    );
  }
  if (opts.reporterBy && !record.task.analysis) {
    throw new Error("--reporter-by requires task.analysis on a command Job.");
  }
  const repoRoot = specdojoRootDir();
  const roster = loadRosterForExecutionPath(executionPath);
  const execDefaults = loadExecDefaultsConfig(
    resolveExecDefaultsPath(opts, schedulePath),
    executionPath,
  );
  const analysisNickname =
    record.task.analysis && !opts.sequenceDeferredReason
      ? opts.reporterBy?.trim() || record.task.analysis.agent
      : undefined;
  const analysisResolution = analysisNickname
    ? resolveAgentOverride("edit", analysisNickname, {}, roster, execDefaults, "reporter")
    : undefined;
  if (analysisResolution?.kind === "error") throw new Error(analysisResolution.message);
  if (analysisResolution && analysisResolution.kind !== "command") {
    throw new Error(`Analysis agent not found: ${analysisNickname ?? ""}`);
  }
  const analysisCandidate =
    analysisResolution?.kind === "command"
      ? {
          command: analysisResolution.command,
          actor: analysisResolution.actor ?? analysisNickname,
          provider: analysisResolution.provider,
        }
      : undefined;

  if (opts.dryRun) {
    process.stdout.write(`[dry-run] execution: runner command\n`);
    if (record.task.precondition) {
      process.stdout.write(`[dry-run] precondition:\n${record.task.precondition.command}\n`);
      process.stdout.write(
        `[dry-run] precondition skip_when: ${record.task.precondition.skip_when}\n`,
      );
    }
    process.stdout.write(`[dry-run] command:\n${jobCommandText(record.task)}\n`);
    if (record.task.steps)
      process.stdout.write(`[dry-run] sequence:\n${JSON.stringify(record.task.steps, null, 2)}\n`);
    if (analysisCandidate) {
      process.stdout.write(
        `[dry-run] agent: ${analysisCandidate.actor ?? ""} (analysis reporter)\n`,
      );
      process.stdout.write(`[dry-run] reporter command: ${analysisCandidate.command}\n`);
    }
    process.stdout.write(`[dry-run] plan: ${planPath}\n`);
    return;
  }

  const resultActor = analysisCandidate?.actor ?? "specdojo-runner";
  const { resultPath } = await scaffoldResult({
    executionPath,
    taskId: record.run_id,
    mode: "edit",
    projectId,
    origin: "job",
    jobId: record.job_id,
    runId: record.run_id,
    planRef: record.plan_ref,
    agent: resultActor,
    startedAt: new Date().toISOString(),
    ...(record.task.targets ? { targets: record.task.targets } : {}),
  });
  const evidenceRunId = record.run_id;
  process.stdout.write(`Running job run ${record.run_id} command in place.\n`);
  const commandOutcome = record.task.steps
    ? await executeJobSequence({
        task: record.task,
        runId: record.run_id,
        attempt: record.attempts.length,
        runPath,
        cwd: repoRoot,
        executionPath,
        deferredReason: opts.sequenceDeferredReason,
      })
    : await executeJobCommand(record.task.command!, repoRoot);
  const commandPartial =
    !commandOutcome.error &&
    record.task.partial_exit_code !== undefined &&
    commandOutcome.exitCode === record.task.partial_exit_code;
  const recorded = recordCommandEvidence({
    repoRoot,
    worktreePath: repoRoot,
    executionPath,
    taskId: record.run_id,
    runId: evidenceRunId,
    actor: "specdojo-runner",
    command: jobCommandText(record.task),
    shell: process.platform === "win32" ? process.env.ComSpec || "cmd.exe" : "/bin/sh -eu",
    startedAt: commandOutcome.startedAt,
    completedAt: commandOutcome.completedAt,
    exitCode: commandOutcome.exitCode,
    stdout: commandOutcome.stdout,
    stderr: commandOutcome.stderr,
    stdoutTruncated: commandOutcome.stdoutTruncated,
    stderrTruncated: commandOutcome.stderrTruncated,
    accepted: commandPartial,
    ...(commandOutcome.error ? { error: commandOutcome.error } : {}),
  });
  const evidenceRef = relative(repoRoot, recorded.evidencePath).split(sep).join("/");
  process.stdout.write(`Command evidence: ${evidenceRef}\n`);

  const commandSucceeded = commandOutcome.exitCode === 0 && !commandOutcome.error;
  const commandAccepted = commandSucceeded || commandPartial;
  if (!commandAccepted || !analysisCandidate) {
    const reporterEvidence = evidenceForReporter(recorded.evidence, {
      repoRoot,
      worktreePath: repoRoot,
      executionPath,
      resultPath,
    });
    const reason = commandAccepted
      ? undefined
      : commandOutcome.reason
        ? commandOutcome.reason
        : commandOutcome.error
          ? `command spawn failed: ${commandOutcome.error}`
          : `command exited with code ${commandOutcome.exitCode ?? "unknown"}`;
    const locale = execOutputLocale(repoRoot);
    const t = execTranslator(locale);
    await renderReporterResult(
      resultPath,
      {
        schema_version: 1,
        mode: "edit",
        summary: [
          commandSucceeded
            ? t("job.succeeded")
            : commandPartial
              ? t("job.partial", { exitCode: String(commandOutcome.exitCode) })
              : t("job.failed", { reason: String(reason) }),
        ],
        changed_files: reporterEvidence.changes.map(({ path }) => ({
          path,
          summary: t("job.changedFile"),
        })),
        handoff: [`command evidence: ${evidenceRef}`],
        approach: t("job.approach"),
      },
      reporterEvidence,
      { locale },
    );
    await updateResultStatus(
      resultPath,
      commandAccepted ? "complete" : "blocked",
      new Date().toISOString(),
      reason,
    );
    completeJobRun({
      projectId,
      runPath,
      status: commandSucceeded ? "succeeded" : commandPartial ? "partial" : "failed",
      evidenceRef,
      exitCode: commandOutcome.exitCode,
      ...(reason ? { reason } : {}),
    });
    if (commandSucceeded) {
      process.stdout.write(`job run complete: ${record.run_id}\n`);
    } else if (commandPartial) {
      process.stdout.write(`job run partial: ${record.run_id}\n`);
    } else {
      process.stdout.write(`job run failed: ${record.run_id}\n`);
      process.exitCode = commandOutcome.exitCode || 1;
    }
    process.stdout.write(
      `[routine-job] complete run_id=${record.run_id} state=${commandSucceeded ? "succeeded" : commandPartial ? "partial" : "failed"}\n`,
    );
    return;
  }

  const stateLocation = pipelineStateLocation({
    repoRoot,
    worktreePath: repoRoot,
    executionPath,
    taskId: record.run_id,
    runId: evidenceRunId,
  });
  let state = createPipelineState({
    taskId: record.run_id,
    runId: evidenceRunId,
    updatedAt: commandOutcome.completedAt,
    executorActor: "specdojo-runner",
    reporterActor: analysisCandidate.actor,
    artifacts: {
      plan_ref: relative(repoRoot, planPath).split(sep).join("/"),
      result_ref: relative(repoRoot, resultPath).split(sep).join("/"),
    },
  });
  state = updatePipelineStage(
    state,
    "executor",
    {
      status: "succeeded",
      attempts: 1,
      started_at: commandOutcome.startedAt,
      completed_at: commandOutcome.completedAt,
      artifact_ref: evidenceRef,
    },
    commandOutcome.completedAt,
  );
  writePipelineState(stateLocation.path, state);
  const reporterOutcome = await runReporterStage({
    repoRoot,
    cwd: repoRoot,
    schedulePath,
    executionPath,
    reporterCandidates: [analysisCandidate],
    planPrompt: expandPromptRefs(readPlanFile(planPath)),
    resultPath,
    execDefaults,
    evidence: recorded.evidence,
    evidencePath: recorded.evidencePath,
    state,
    statePath: stateLocation.path,
  });
  const reason = reporterOutcome.blockReason;
  await updateResultStatus(
    resultPath,
    reporterOutcome.exitCode === 0 ? "complete" : "blocked",
    new Date().toISOString(),
    reason,
  );
  completeJobRun({
    projectId,
    runPath,
    status: reporterOutcome.exitCode === 0 ? (commandPartial ? "partial" : "succeeded") : "failed",
    evidenceRef,
    exitCode: commandOutcome.exitCode,
    ...(reason ? { reason } : {}),
  });
  if (reporterOutcome.exitCode === 0) {
    process.stdout.write(`job run ${commandPartial ? "partial" : "complete"}: ${record.run_id}\n`);
  } else {
    process.stdout.write(`job run failed: ${record.run_id}\n`);
    process.exitCode = 1;
  }
  process.stdout.write(
    `[routine-job] complete run_id=${record.run_id} state=${reporterOutcome.exitCode === 0 ? (commandPartial ? "partial" : "succeeded") : "failed"}\n`,
  );
}
