import type { Command } from "commander";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { buildSpecdojoFrontmatter } from "../docs/frontmatter-namespace.js";
import { jobRunId, recordRef, taskRecordPaths } from "../shared/run-records.js";
import { listFilesRecursive, writeJson } from "../shared/fs.js";
import { maskRecordPaths, maskRecordValue, writeRecordJson } from "../shared/record-paths.js";
import { gitEnvironment } from "../shared/git.js";
import { assertGitNotRefused } from "../shared/git-pointer.js";
import { formatMarkdownFile } from "../shared/markdown-format.js";
import { documentHeading } from "../shared/document-headings.js";
import { sharedTranslator } from "../shared/messages/index.js";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../shared/output-locale.js";
import { injectCommonConventions, MISSING, resolveExecTemplate } from "../shared/plan-templates.js";
import { platformSpawnOptions, shellCommandSpawn } from "../shared/platform-spawn.js";
import { selfRunCommand } from "../shared/spawn-self.js";
import { getOutputLocale, loadConfig, specdojoRootDir } from "../shared/specdojo-config.js";
import { expandTemplate } from "../shared/text.js";
import {
  getPath,
  isJobAgentTask,
  isJobCommandTask,
  jobCommandText,
  loadAllJobs,
  loadJobDefinition,
  loadJobRunRecord,
  parseInputValue,
  parseJobInputs,
  renderJobTemplate,
  resolveJobPaths,
  validateJobInputValue,
  type JobCommandResult,
  type JobDefinition,
  type JobPaths,
  type JobPreconditionDefinition,
  type JobRunAttempt,
  type JobRunRecord,
  type JobRunReview,
  type JobStateFile,
  type JobStepResult,
  type JobTaskDefinition,
  type MaterializedJobRun,
} from "./definition.js";
import { jobNoopDirectory, localJobNoopPath } from "./noop.js";
import { listJobRunIds, listJobRunStatePaths, resolveJobRunStatePath } from "./run-state.js";
import { resolveJobRepository, type JobRepository } from "./repository.js";
import {
  buildCarryOverSnapshot,
  jobCheckpointRevisionKeys,
  loadJobCheckpointSeeds,
  resolveCommit,
  writeJobCheckpointSeed,
  type JobCheckpointCarryOver,
  type JobCheckpointSeed,
} from "./checkpoint-seed.js";

export {
  jobCommandText,
  isJobAgentTask,
  isJobCommandTask,
  jobDeclaresReview,
  jobRunUsesReviewedIntegration,
  loadAllJobs,
  loadJobDefinition,
  loadJobRunRecord,
  parseJobDefinition,
  parseJobInputs,
  renderJobTemplate,
  resolveJobPaths,
  resolveJobReviewAgentNominations,
} from "./definition.js";
export { resolveJobRepository } from "./repository.js";
export type { JobRepository } from "./repository.js";
export type { JobCheckpointCarryOver, JobCheckpointSeed } from "./checkpoint-seed.js";
export type {
  JobCommandStepDefinition,
  JobStepResult,
  JobAgentDefinition,
  JobAgentTaskDefinition,
  JobCommandAnalysisDefinition,
  JobCommandResult,
  JobCommandTaskDefinition,
  JobDefinition,
  JobInputDefinition,
  JobInputType,
  JobPaths,
  JobPreconditionDefinition,
  JobReviewAgentNomination,
  JobReviewAgentSource,
  JobReviewDefinition,
  JobRunAttempt,
  JobRunRecord,
  JobRunReview,
  JobRunState,
  JobTaskDefinition,
  MaterializedJobRun,
} from "./definition.js";

export function jobCheckpoint(paths: JobPaths, jobId: string): Record<string, unknown> {
  return deriveJobState(paths).jobs[jobId]?.checkpoint ?? {};
}

export function deriveJobState(paths: JobPaths): JobStateFile {
  const state: JobStateFile = { version: 1, jobs: {} };
  for (const filePath of [
    ...listJobRunStatePaths(paths.executionPath),
    ...listFilesRecursive(jobNoopDirectory(paths.executionPath))
      .filter((path) => path.endsWith(".json"))
      .sort(),
  ]) {
    try {
      const run = loadJobRunRecord(filePath);
      if (!run.checkpoint_after || (run.state !== "succeeded" && run.state !== "noop")) continue;
      const current = state.jobs[run.job_id];
      if (!current || current.updated_at < run.updated_at) {
        state.jobs[run.job_id] = {
          checkpoint: run.checkpoint_after,
          last_run_id: run.run_id,
          updated_at: run.updated_at,
          ...(run.repo ? { repo: run.repo } : {}),
        };
      }
    } catch {
      // Invalid Run files are reported by schema validation; a broken file must not erase
      // checkpoints that can still be derived from other valid history entries.
    }
  }
  // An operator seed acts like a succeeded Run at its time, so a later Run still advances past it.
  for (const seed of loadJobCheckpointSeeds(paths.executionPath)) {
    const current = state.jobs[seed.job_id];
    if (!current || current.updated_at < seed.seeded_at) {
      state.jobs[seed.job_id] = {
        checkpoint: seed.checkpoint,
        last_run_id: seed.seed_id,
        updated_at: seed.seeded_at,
        ...(seed.repo ? { repo: seed.repo } : {}),
      };
    }
  }
  return state;
}

function describeRepository(repo: string | undefined): string {
  return repo ? `repository "${repo}"` : "the project repository";
}

/**
 * Refuses a checkpoint recorded for another repository. Its revisions do not identify commits of
 * the repository the Job now examines, and silently restarting from the input default would
 * drop the changes the old checkpoint had not processed.
 */
export function assertJobCheckpointRepository(
  definition: Pick<JobDefinition, "id" | "checkpoint">,
  entry: JobStateFile["jobs"][string] | undefined,
  repo: JobRepository | undefined,
): void {
  if (!definition.checkpoint || !entry) return;
  if ((entry.repo ?? undefined) === (repo?.name ?? undefined)) return;
  throw new Error(
    `${definition.id}: the checkpoint (${entry.last_run_id}) was recorded for ${describeRepository(entry.repo)}, ` +
      `but the Job now examines ${describeRepository(repo?.name)}. ` +
      `Carry it over with \`specdojo job checkpoint seed ${definition.id} --carry-from <old-repository>\` ` +
      `or start fresh with \`specdojo job checkpoint seed ${definition.id} --revision <revision>\``,
  );
}

function resolveInputs(
  definition: JobDefinition,
  raw: Record<string, string>,
  checkpoint: Record<string, unknown>,
  gitRoot: string,
): Record<string, unknown> {
  const definitions = definition.inputs ?? {};
  for (const key of Object.keys(raw)) {
    if (!definitions[key]) throw new Error(`Unknown input for ${definition.id}: ${key}`);
  }
  const values: Record<string, unknown> = {};
  for (const [key, input] of Object.entries(definitions)) {
    let value: unknown = raw[key];
    if (value === undefined && input.from_checkpoint)
      value = getPath(checkpoint, input.from_checkpoint);
    if (value === undefined && input.resolve === "git_head") {
      assertGitNotRefused(gitRoot);
      const result = spawnSync("git", ["rev-parse", "HEAD"], {
        cwd: gitRoot,
        encoding: "utf8",
        env: gitEnvironment(),
      });
      if (result.status !== 0)
        throw new Error(`Unable to resolve git HEAD for input ${key} in ${gitRoot}`);
      value = result.stdout.trim();
    }
    if (value === undefined && input.default !== undefined) value = input.default;
    if (value === undefined) {
      if (input.required) throw new Error(`Missing required input for ${definition.id}: ${key}`);
      continue;
    }
    const parsed = parseInputValue(value, input.type, key);
    validateJobInputValue(parsed, input, key);
    if (input.git_revision) {
      if (input.type !== "string")
        throw new Error(`Input ${key} with git_revision must be a string`);
      assertGitNotRefused(gitRoot);
      const result = spawnSync(
        "git",
        ["rev-parse", "--verify", "--quiet", `${String(parsed)}^{commit}`],
        {
          cwd: gitRoot,
          encoding: "utf8",
          env: gitEnvironment(),
        },
      );
      if (result.status !== 0)
        throw new Error(
          `Unable to resolve git revision for input ${key}: ${parsed} (in ${gitRoot})`,
        );
      values[key] = result.stdout.trim();
    } else {
      values[key] = parsed;
    }
  }
  return values;
}

function qualifyTargets(projectId: string, targets: string[]): string[] {
  return targets.map((target) => (target.includes(":") ? target : `${projectId}:${target}`));
}

/**
 * Run ID for an idempotency key (PJR-HXZ9): `<Job definition ID>-<scheduled UTC>-<hash>`.
 * A run already recorded for the same key keeps its run ID, including a legacy `JBR-` run, so
 * continuing a Job without a scheduled time returns to the time it first started.
 */
function runIdFor(
  paths: JobPaths,
  definition: JobDefinition,
  idempotencyKey: string,
  scheduledAt: string,
): string {
  const digest = createHash("sha256").update(idempotencyKey).digest("hex").slice(0, 12);
  const legacy = `JBR-${definition.id.slice(4)}-${digest}`;
  const noopDirectory = jobNoopDirectory(paths.executionPath);
  const existing = [
    ...listJobRunIds(paths.executionPath, definition.id),
    ...(existsSync(noopDirectory) ? readdirSync(noopDirectory) : []).map((name) =>
      name.replace(/\.json$/, ""),
    ),
  ]
    .filter(
      (runId) =>
        runId === legacy ||
        (runId.startsWith(`${definition.id}-`) &&
          runId.endsWith(`-${digest}`) &&
          /^\d{8}T\d{6}Z$/.test(runId.slice(definition.id.length + 1, -digest.length - 1))),
    )
    .sort();
  return existing[0] ?? jobRunId(definition.id, scheduledAt, digest);
}

function repoRelative(absPath: string): string {
  return relative(specdojoRootDir(), absPath).replaceAll("\\", "/");
}

const MAX_COMMAND_OUTPUT_BYTES = 64 * 1024;

function appendCommandOutput(
  chunks: Buffer[],
  chunk: Buffer,
  capturedBytes: number,
): { capturedBytes: number; truncated: boolean } {
  if (capturedBytes >= MAX_COMMAND_OUTPUT_BYTES) {
    return { capturedBytes, truncated: chunk.length > 0 };
  }
  const remaining = MAX_COMMAND_OUTPUT_BYTES - capturedBytes;
  chunks.push(chunk.subarray(0, remaining));
  return {
    capturedBytes: capturedBytes + Math.min(chunk.length, remaining),
    truncated: chunk.length > remaining,
  };
}

function commandOutputText(chunks: Buffer[], truncated: boolean): string {
  const text = Buffer.concat(chunks).toString("utf8");
  return truncated ? text.replace(/\uFFFD$/u, "") : text;
}

/** Executes a materialized Job command directly in the runner process, never through an agent. */
export async function executeJobCommand(
  command: string,
  cwd: string,
  options: { timeoutMs?: number } = {},
): Promise<JobCommandResult> {
  // The command is any shell command, so whether it runs Git is not known.
  assertGitNotRefused(cwd);
  const startedAt = new Date().toISOString();
  return await new Promise((resolveResult) => {
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let stdoutTruncated = false;
    let stderrTruncated = false;
    let settled = false;
    let timedOut = false;
    let timeout: NodeJS.Timeout | undefined;
    let killTimeout: NodeJS.Timeout | undefined;
    const invocation = shellCommandSpawn(command);
    const child = spawn(invocation.command, invocation.args, {
      ...platformSpawnOptions(invocation),
      cwd,
      env: gitEnvironment(),
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      detached: options.timeoutMs !== undefined && process.platform !== "win32",
    });
    const kill = (signal: NodeJS.Signals): void => {
      try {
        if (process.platform !== "win32" && child.pid) process.kill(-child.pid, signal);
        else child.kill(signal);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ESRCH") child.kill(signal);
      }
    };
    if (options.timeoutMs !== undefined) {
      timeout = setTimeout(() => {
        timedOut = true;
        kill("SIGTERM");
        killTimeout = setTimeout(() => kill("SIGKILL"), 1000);
      }, options.timeoutMs);
    }
    child.stdout.on("data", (chunk: Buffer) => {
      process.stdout.write(chunk);
      const appended = appendCommandOutput(stdoutChunks, chunk, stdoutBytes);
      stdoutBytes = appended.capturedBytes;
      stdoutTruncated ||= appended.truncated;
    });
    child.stderr.on("data", (chunk: Buffer) => {
      process.stderr.write(chunk);
      const appended = appendCommandOutput(stderrChunks, chunk, stderrBytes);
      stderrBytes = appended.capturedBytes;
      stderrTruncated ||= appended.truncated;
    });
    const finish = (exitCode: number | null, error?: string): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      clearTimeout(killTimeout);
      if (timedOut) kill("SIGKILL");
      resolveResult({
        command,
        startedAt,
        completedAt: new Date().toISOString(),
        exitCode,
        stdout: commandOutputText(stdoutChunks, stdoutTruncated),
        stderr: commandOutputText(stderrChunks, stderrTruncated),
        stdoutTruncated,
        stderrTruncated,
        ...(error ? { error } : {}),
        ...(timedOut ? { timedOut: true, error: "command timed out" } : {}),
      });
    };
    child.once("error", (error) => finish(null, error.message));
    child.once("close", (code) => finish(code));
  });
}

export async function executeJobPrecondition(
  precondition: JobPreconditionDefinition,
  cwd: string,
): Promise<{ result: JobCommandResult; skipped: boolean; reason?: string }> {
  const result = await executeJobCommand(precondition.command, cwd);
  if (result.error) {
    throw new Error(`Job precondition spawn failed: ${result.error}`);
  }

  if (typeof precondition.skip_when === "number") {
    if (result.exitCode === precondition.skip_when) {
      return {
        result,
        skipped: true,
        reason: `precondition exited with code ${precondition.skip_when}`,
      };
    }
    if (result.exitCode !== 0) {
      throw new Error(`Job precondition exited with code ${result.exitCode ?? "unknown"}`);
    }
    return { result, skipped: false };
  }

  if (result.exitCode !== 0) {
    throw new Error(`Job precondition exited with code ${result.exitCode ?? "unknown"}`);
  }
  if (!result.stdout.trim()) {
    return { result, skipped: true, reason: "empty selection" };
  }
  return { result, skipped: false };
}

function jobPlanFrontmatter(
  projectId: string,
  definition: JobDefinition,
  record: JobRunRecord,
): string {
  const localId = `xep-${record.run_id.toLowerCase()}`;
  const inner = [
    `id: ${projectId}:${localId}`,
    "type: exec-plan",
    "rulebook: none",
    `task_id: ${record.run_id}`,
    `name: ${JSON.stringify(definition.name)}`,
    // A command Run's plan is consumed only by the optional analysis reporter. Exec result
    // frontmatter intentionally keeps the existing edit/review vocabulary for compatibility.
    `mode: ${isJobCommandTask(record.task) ? "edit" : record.task.mode}`,
    "status: ready",
    `project_id: ${projectId}`,
    "origin: job",
    `job_id: ${definition.id}`,
    `run_id: ${record.run_id}`,
  ];
  if (record.task.owner) inner.push(`owner: ${record.task.owner}`);
  if (record.task.targets) {
    inner.push("targets:");
    for (const target of record.task.targets) inner.push(`  - ${target}`);
  }
  if (record.task.paths) {
    inner.push("paths:");
    for (const path of record.task.paths) inner.push(`  - ${path}`);
  }
  return buildSpecdojoFrontmatter(inner);
}

// 設定を読めないときも plan は作れるよう、既定の言語にする（exec の execOutputLocale と同じ）。
function outputLocale(): OutputLocale {
  try {
    return getOutputLocale(loadConfig().config);
  } catch {
    return DEFAULT_OUTPUT_LOCALE;
  }
}

export async function generateJobPlan(
  paths: JobPaths,
  definition: JobDefinition,
  record: JobRunRecord,
): Promise<string> {
  const { path: templatePath, locale } = resolveExecTemplate("xep-job-template.md", outputLocale());
  const t = sharedTranslator(locale);
  if (!existsSync(templatePath)) throw new Error(`Template not found: ${templatePath}`);
  const planPath = taskRecordPaths(paths.executionPath, record.run_id, record.run_id, "job").plan;
  mkdirSync(resolve(planPath, ".."), { recursive: true });
  const commandTask = isJobCommandTask(record.task) ? record.task : undefined;
  const values: Record<string, string> = {
    _FRONTMATTER_: jobPlanFrontmatter(paths.projectId, definition, record),
    _JOB_ID_: definition.id,
    _JOB_NAME_: definition.name,
    _RUN_ID_: record.run_id,
    _SCHEDULED_AT_: record.scheduled_at,
    _JOB_DESCRIPTION_:
      commandTask?.analysis?.description ??
      (commandTask
        ? t("plan.job.commandOnly")
        : isJobAgentTask(record.task)
          ? record.task.description
          : ""),
    _JOB_EXECUTION_: commandTask
      ? [
          `### 3.1. ${documentHeading("jobCommand", locale)}`,
          "",
          t("plan.job.runner"),
          "",
          "```sh",
          // plan の文面に絶対パスを入れない（PJR-J6YD）。コードの中なので印は Markdown を壊さない。
          maskRecordPaths(jobCommandText(commandTask)),
          "```",
          "",
          t(commandTask.analysis ? "plan.job.analysis" : "plan.job.exitCode"),
        ].join("\n")
      : "",
    _JOB_INPUTS_: JSON.stringify(maskRecordValue(record.inputs), null, 2),
    _JOB_TARGETS_: record.task.targets?.map((target) => `- [[${target}]]`).join("\n") ?? "- -",
    _JOB_PATHS_:
      record.task.paths?.map((path) => `- \`${maskRecordPaths(path)}\``).join("\n") ?? "- -",
    _RESULT_REF_: repoRelative(
      taskRecordPaths(paths.executionPath, record.run_id, record.run_id, "job").result,
    ),
  };
  const body = expandTemplate(readFileSync(templatePath, "utf8"), values);
  const content = injectCommonConventions(
    body,
    MISSING,
    new Map<string, string>(),
    "edit",
    { executionPath: paths.executionPath, planPath },
    locale,
  );
  writeFileSync(planPath, content, "utf8");
  await formatMarkdownFile(planPath);
  return planPath;
}

function jobReviewPlanFrontmatter(
  projectId: string,
  definition: JobDefinition,
  record: JobRunRecord,
  locale: OutputLocale,
): string {
  return buildSpecdojoFrontmatter([
    `id: ${projectId}:xrp-${record.run_id.toLowerCase()}-review`,
    "type: exec-plan",
    "rulebook: none",
    `task_id: ${record.run_id}-review`,
    `name: ${JSON.stringify(sharedTranslator(locale)("plan.job.reviewName", { job: definition.name }))}`,
    "mode: review",
    "status: ready",
    `project_id: ${projectId}`,
    "origin: job",
    `job_id: ${definition.id}`,
    `run_id: ${record.run_id}`,
  ]);
}

export async function generateJobReviewPlan(
  paths: JobPaths,
  definition: JobDefinition,
  record: JobRunRecord,
  opts: { branch: string; baseCommit: string; outputCommit: string },
): Promise<{ planPath: string; resultPath: string }> {
  const { path: templatePath, locale } = resolveExecTemplate("xrp-job-template.md", outputLocale());
  if (!existsSync(templatePath)) throw new Error(`Template not found: ${templatePath}`);
  const { plan: planPath, result: resultPath } = taskRecordPaths(
    paths.executionPath,
    record.run_id,
    `${record.run_id}-review`,
    "job",
  );
  mkdirSync(resolve(planPath, ".."), { recursive: true });
  const values: Record<string, string> = {
    _FRONTMATTER_: jobReviewPlanFrontmatter(paths.projectId, definition, record, locale),
    _JOB_ID_: definition.id,
    _JOB_NAME_: definition.name,
    _RUN_ID_: record.run_id,
    _RUN_STATE_: record.state,
    _BRANCH_: opts.branch,
    _BASE_COMMIT_: opts.baseCommit,
    _OUTPUT_COMMIT_: opts.outputCommit,
    _JOB_DESCRIPTION_: definition.description ?? "-",
    _ANALYSIS_DESCRIPTION_: isJobCommandTask(record.task)
      ? (record.task.analysis?.description ?? sharedTranslator(locale)("plan.job.checkOutput"))
      : record.task.description,
    _RESULT_REF_: repoRelative(resultPath),
    _RUN_RESULT_REF_: repoRelative(join(paths.executionPath, record.result_ref)),
  };
  const body = expandTemplate(readFileSync(templatePath, "utf8"), values);
  const content = injectCommonConventions(
    body,
    MISSING,
    new Map<string, string>(),
    "review",
    { executionPath: paths.executionPath, planPath },
    locale,
  );
  writeFileSync(planPath, content, "utf8");
  await formatMarkdownFile(planPath);
  return { planPath, resultPath };
}

export function recordJobRunReview(
  runPath: string,
  review: Omit<JobRunReview, "reviewed_at"> & { reviewed_at?: string },
): JobRunRecord {
  const record = loadJobRunRecord(runPath);
  const reviewedAt = review.reviewed_at ?? new Date().toISOString();
  const updated: JobRunRecord = {
    ...record,
    updated_at: reviewedAt,
    review: { ...review, reviewed_at: reviewedAt },
  };
  writeRecordJson(runPath, updated);
  return updated;
}

/**
 * Keep why a guard stopped the run in the reason of its last attempt. The parent of a worktree
 * job run has no result, so the run record is where the stop is kept. It reads and writes the
 * file only and never runs Git, and returns false when there is no record to write to.
 */
export function recordJobRunStop(runPath: string, reason: string, now = new Date()): boolean {
  try {
    const record: unknown = JSON.parse(readFileSync(runPath, "utf8"));
    if (!record || typeof record !== "object" || Array.isArray(record)) return false;
    const attempts: unknown = (record as { attempts?: unknown }).attempts;
    const last: unknown = Array.isArray(attempts) ? attempts.at(-1) : undefined;
    if (!last || typeof last !== "object" || Array.isArray(last)) return false;
    const attempt = last as { reason?: unknown };
    const previous = typeof attempt.reason === "string" ? attempt.reason : "";
    if (!previous.includes(reason)) attempt.reason = previous ? `${previous}; ${reason}` : reason;
    (record as { updated_at?: string }).updated_at = now.toISOString();
    writeRecordJson(runPath, record);
    return true;
  } catch {
    // 記録を書けないことで、止める経路を壊さない。理由は標準エラーにも出る。
    return false;
  }
}

export async function materializeJobRun(opts: {
  projectId?: string;
  jobId: string;
  inputs?: string[] | string;
  scheduledAt?: string;
  trigger?: "manual" | "routine" | "ci";
  dryRun?: boolean;
  skipPrecondition?: boolean;
}): Promise<MaterializedJobRun> {
  const paths = resolveJobPaths(opts.projectId);
  const definition = loadJobDefinition(paths, opts.jobId);
  const repo = resolveJobRepository(paths, definition);
  const checkpointEntry = deriveJobState(paths).jobs[definition.id];
  assertJobCheckpointRepository(definition, checkpointEntry, repo);
  const checkpoint = checkpointEntry?.checkpoint ?? {};
  const scheduledAt = opts.scheduledAt
    ? new Date(opts.scheduledAt).toISOString()
    : new Date().toISOString();
  const inputs = resolveInputs(
    definition,
    parseJobInputs(opts.inputs),
    checkpoint,
    repo?.root ?? paths.rootDir,
  );
  const identityContext = {
    job_id: definition.id,
    project_id: paths.projectId,
    specdojo: selfRunCommand(),
    scheduled_at: scheduledAt,
    inputs,
    checkpoint,
    ...(repo ? { repo } : {}),
  };
  const idempotencyKey = renderJobTemplate(definition.run.idempotency_key, identityContext);
  if (!idempotencyKey.trim())
    throw new Error(`Resolved idempotency key is empty: ${definition.id}`);
  const runId = runIdFor(paths, definition, idempotencyKey, scheduledAt);
  const context = { ...identityContext, job_run_id: runId };
  const runPath = resolveJobRunStatePath(paths.executionPath, runId);
  const targets = definition.task.targets
    ? qualifyTargets(paths.projectId, definition.task.targets)
    : undefined;
  const task: JobTaskDefinition = {
    ...definition.task,
    ...(targets ? { targets } : {}),
  };
  if (isJobCommandTask(task)) {
    if (task.precondition) {
      task.precondition = {
        ...task.precondition,
        command: renderJobTemplate(task.precondition.command, context),
      };
    }
    if (task.command !== undefined) task.command = renderJobTemplate(task.command, context);
    if (task.steps) {
      task.steps = task.steps.map((step) => ({
        ...step,
        command: renderJobTemplate(step.command, context),
        ...(step.completion
          ? {
              completion: {
                ...step.completion,
                path: renderJobTemplate(step.completion.path, context),
                field: renderJobTemplate(step.completion.field, context),
              },
            }
          : {}),
      }));
    }
    if (task.analysis) {
      task.analysis = {
        ...task.analysis,
        description: renderJobTemplate(task.analysis.description, context),
      };
    }
  } else {
    task.description = renderJobTemplate(task.description, context);
  }
  const now = new Date().toISOString();
  const localNoop = localJobNoopPath(paths.executionPath, runId);
  const existingRun = existsSync(localNoop) || existsSync(runPath);
  let record: JobRunRecord;
  if (existingRun) {
    record = loadJobRunRecord(existsSync(localNoop) ? localNoop : runPath);
    if (record.idempotency_key !== idempotencyKey || record.job_id !== definition.id) {
      throw new Error(`job run identity collision: ${runId}`);
    }
    if (record.state === "succeeded" || record.state === "partial" || record.state === "noop") {
      return {
        definition,
        record,
        runPath,
        planPath: join(paths.executionPath, record.plan_ref),
        duplicateComplete: true,
      };
    }
  } else {
    record = {
      version: 1,
      run_id: runId,
      job_id: definition.id,
      idempotency_key: idempotencyKey,
      project_id: paths.projectId,
      trigger: opts.trigger ?? "manual",
      scheduled_at: scheduledAt,
      created_at: now,
      updated_at: now,
      state: "running",
      inputs,
      task,
      checkpoint_before: checkpoint,
      ...(repo ? { repo: repo.name } : {}),
      plan_ref: recordRef(
        paths.executionPath,
        taskRecordPaths(paths.executionPath, runId, runId, "job").plan,
      ),
      result_ref: recordRef(
        paths.executionPath,
        taskRecordPaths(paths.executionPath, runId, runId, "job").result,
      ),
      attempts: [],
    };
  }
  record = {
    ...record,
    plan_ref: recordRef(
      paths.executionPath,
      taskRecordPaths(paths.executionPath, runId, runId, "job").plan,
    ),
    result_ref: recordRef(
      paths.executionPath,
      taskRecordPaths(paths.executionPath, runId, runId, "job").result,
    ),
  };
  if (
    !existingRun &&
    !opts.dryRun &&
    !opts.skipPrecondition &&
    isJobCommandTask(task) &&
    task.precondition
  ) {
    const precondition = await executeJobPrecondition(task.precondition, specdojoRootDir());
    if (precondition.skipped) {
      return {
        definition,
        record,
        runPath,
        planPath: join(paths.executionPath, record.plan_ref),
        duplicateComplete: false,
        preconditionSkipped: true,
        preconditionReason: precondition.reason,
        preconditionResult: precondition.result,
      };
    }
  }
  const attempt: JobRunAttempt = {
    attempt: record.attempts.length + 1,
    started_at: now,
    status: "running",
  };
  record = {
    ...record,
    updated_at: now,
    state: "running",
    attempts: [...record.attempts, attempt],
  };
  if (!opts.dryRun) {
    mkdirSync(dirname(runPath), { recursive: true });
    writeRecordJson(runPath, record);
  }
  const planPath = opts.dryRun
    ? join(paths.executionPath, record.plan_ref)
    : await generateJobPlan(paths, definition, record);
  return { definition, record, runPath, planPath, duplicateComplete: false };
}

export function completeJobRun(opts: {
  projectId?: string;
  runPath: string;
  status: "succeeded" | "partial" | "failed" | "noop";
  reason?: string;
  evidenceRef?: string;
  exitCode?: number | null;
}): JobRunRecord {
  const paths = resolveJobPaths(opts.projectId);
  const record = loadJobRunRecord(opts.runPath);
  const definition = loadJobDefinition(paths, record.job_id);
  const completedAt = new Date().toISOString();
  const attempts = [...record.attempts];
  const current = attempts.at(-1);
  if (!current) throw new Error(`job run has no attempt: ${record.run_id}`);
  attempts[attempts.length - 1] = {
    ...current,
    completed_at: completedAt,
    status: opts.status,
    result_ref: record.result_ref,
    ...(opts.evidenceRef ? { evidence_ref: opts.evidenceRef } : {}),
    ...(opts.exitCode !== undefined ? { exit_code: opts.exitCode } : {}),
    ...(opts.reason ? { reason: opts.reason } : {}),
  };
  let checkpointAfter: Record<string, unknown> | undefined;
  const advanceOn = definition.checkpoint?.advance_on ?? ["succeeded", "noop"];
  if (definition.checkpoint && advanceOn.includes(opts.status as "succeeded" | "noop")) {
    const context = {
      job_id: definition.id,
      job_run_id: record.run_id,
      project_id: record.project_id,
      specdojo: selfRunCommand(),
      scheduled_at: record.scheduled_at,
      inputs: record.inputs,
      checkpoint: record.checkpoint_before,
      ...(record.repo
        ? { repo: resolveJobRepository(paths, { id: definition.id, repo: record.repo }) }
        : {}),
    };
    checkpointAfter = Object.fromEntries(
      Object.entries(definition.checkpoint.values).map(([key, value]) => [
        key,
        renderJobTemplate(value, context),
      ]),
    );
  }
  const updated: JobRunRecord = {
    ...record,
    updated_at: completedAt,
    state: opts.status,
    attempts,
    ...(checkpointAfter ? { checkpoint_after: checkpointAfter } : {}),
  };
  writeRecordJson(opts.runPath, updated);
  if (checkpointAfter) {
    const state = deriveJobState(paths);
    state.jobs[record.job_id] = {
      checkpoint: checkpointAfter,
      last_run_id: record.run_id,
      updated_at: completedAt,
      ...(record.repo ? { repo: record.repo } : {}),
    };
    mkdirSync(resolve(paths.statePath, ".."), { recursive: true });
    writeJson(paths.statePath, state);
  }
  return updated;
}

export type SeedJobCheckpointOptions = {
  projectId?: string;
  jobId: string;
  /** Revision of the examined repository the new checkpoint starts from (default HEAD). */
  revision?: string;
  /** Root of the repository the current checkpoint revisions belong to (the old repository). */
  carryFrom?: string;
  /** Old checkpoint revision; defaults to the value in the current checkpoint. */
  carryRevision?: string;
  /** Paths whose unprocessed changes are carried over; defaults to the Job's task.paths. */
  paths?: string[];
  reason?: string;
  dryRun?: boolean;
  now?: Date;
};

function carryOverPaths(definition: JobDefinition, repo: JobRepository | undefined): string[] {
  return (definition.task.paths ?? []).flatMap((value) => {
    const colon = value.indexOf(":");
    if (colon < 0) return repo ? [] : [value];
    return repo && value.slice(0, colon) === repo.name ? [value.slice(colon + 1)] : [];
  });
}

/**
 * Records a checkpoint for the repository the Job now examines. With `carryFrom`, each revision
 * key is set to a snapshot commit built from the old checkpoint, so the next Run's diff covers the
 * changes the old checkpoint had not processed. Without it the checkpoint starts at `revision`.
 */
export function seedJobCheckpoint(opts: SeedJobCheckpointOptions): {
  seed: JobCheckpointSeed;
  seedPath?: string;
} {
  const paths = resolveJobPaths(opts.projectId);
  const definition = loadJobDefinition(paths, opts.jobId);
  if (!definition.checkpoint) throw new Error(`${definition.id} does not declare a checkpoint`);
  const keys = jobCheckpointRevisionKeys(definition);
  if (keys.length === 0) {
    throw new Error(
      `${definition.id} has no input that reads a Git revision from the checkpoint (from_checkpoint with git_revision)`,
    );
  }
  const repo = resolveJobRepository(paths, definition);
  const targetRoot = repo?.root ?? paths.rootDir;
  const base = resolveCommit(targetRoot, opts.revision ?? "HEAD", "revision");
  const current = deriveJobState(paths).jobs[definition.id];
  const checkpoint: Record<string, string> = {};
  for (const [key, value] of Object.entries(current?.checkpoint ?? {}))
    if (typeof value === "string") checkpoint[key] = value;
  const carryOver: JobCheckpointCarryOver[] = [];
  for (const key of keys) {
    if (!opts.carryFrom) {
      checkpoint[key] = base;
      continue;
    }
    const oldRevision = opts.carryRevision ?? current?.checkpoint[key];
    if (typeof oldRevision !== "string" || !oldRevision) {
      throw new Error(
        `${definition.id}: no checkpoint value ${key} to carry over; pass --carry-revision`,
      );
    }
    const sourceRoot = resolve(opts.carryFrom);
    const sourceRevision = resolveCommit(sourceRoot, oldRevision, `checkpoint ${key}`);
    const carryPaths = opts.paths?.length ? opts.paths : carryOverPaths(definition, repo);
    if (carryPaths.length === 0) {
      throw new Error(
        `${definition.id}: carry-over needs --path or task.paths in the examined repository`,
      );
    }
    const snapshot = opts.dryRun
      ? "(dry-run)"
      : buildCarryOverSnapshot({
          jobId: definition.id,
          key,
          sourceRoot,
          sourceRevision,
          targetRoot,
          baseRevision: base,
          paths: carryPaths,
        });
    checkpoint[key] = snapshot;
    carryOver.push({
      key,
      source_repository: sourceRoot,
      source_revision: sourceRevision,
      base_revision: base,
      snapshot_revision: snapshot,
      paths: carryPaths,
    });
  }
  const seededAt = (opts.now ?? new Date()).toISOString();
  const seed: JobCheckpointSeed = {
    version: 1,
    seed_id: `${definition.id}-${seededAt.replace(/[-:.]/g, "")}`,
    job_id: definition.id,
    project_id: paths.projectId,
    ...(repo ? { repo: repo.name } : {}),
    seeded_at: seededAt,
    ...(opts.reason ? { reason: opts.reason } : {}),
    checkpoint,
    ...(carryOver.length ? { carry_over: carryOver } : {}),
  };
  if (opts.dryRun) return { seed };
  const seedPath = writeJobCheckpointSeed(paths.executionPath, seed);
  mkdirSync(resolve(paths.statePath, ".."), { recursive: true });
  writeJson(paths.statePath, deriveJobState(paths));
  return { seed, seedPath };
}

/** Persist each step immediately so a stopped runner retains its last known progress. */
export function recordJobSteps(runPath: string, steps: JobStepResult[]): void {
  const record = loadJobRunRecord(runPath);
  const attempt = record.attempts.at(-1);
  if (!attempt) throw new Error(`job run has no attempt: ${record.run_id}`);
  attempt.steps = steps;
  record.updated_at = new Date().toISOString();
  writeRecordJson(runPath, record);
}

export function jobRunRelativePath(runPath: string): string {
  return repoRelative(runPath);
}

export function printJobPaths(opts: { project?: string }): void {
  try {
    const paths = resolveJobPaths(opts.project);
    process.stdout.write(`project: ${paths.projectId}\n`);
    process.stdout.write(`jobs:    ${paths.jobsPath}\n`);
    process.stdout.write(`runs:    ${paths.runsPath}\n`);
    process.stdout.write(`legacy runs: ${paths.legacyRunsPath}\n`);
    process.stdout.write(`state:   ${paths.statePath}\n`);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}

export function registerJobCommands(program: Command): void {
  const command = program.command("job").description("Reusable Job Definition and Run helpers");

  command
    .command("validate")
    .description("Validate job-*.yaml definitions")
    .option("--project <projectId>", "Project id")
    .action((opts: { project?: string }) => {
      try {
        const paths = resolveJobPaths(opts.project);
        const { jobs, errors } = loadAllJobs(paths.jobsPath);
        for (const error of errors) process.stderr.write(`ERROR: ${error}\n`);
        process.stdout.write(`Validated: ${jobs.length} job(s), ${errors.length} error(s)\n`);
        if (errors.length) process.exitCode = 1;
      } catch (error) {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        process.exitCode = 1;
      }
    });

  const checkpointCommand = command
    .command("checkpoint")
    .description("Show or seed the checkpoint a Job resumes from");

  checkpointCommand
    .command("show <jobId>")
    .description("Print the current checkpoint and the repository it belongs to")
    .option("--project <projectId>", "Project id")
    .action((jobId: string, opts: { project?: string }) => {
      try {
        const paths = resolveJobPaths(opts.project);
        const definition = loadJobDefinition(paths, jobId);
        const entry = deriveJobState(paths).jobs[definition.id];
        const shown = {
          job_id: definition.id,
          repo: definition.repo ?? null,
          checkpoint_repo: entry ? (entry.repo ?? null) : null,
          source: entry?.last_run_id ?? null,
          checkpoint: entry?.checkpoint ?? {},
        };
        process.stdout.write(`${JSON.stringify(shown, null, 2)}\n`);
      } catch (error) {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        process.exitCode = 1;
      }
    });

  checkpointCommand
    .command("seed <jobId>")
    .description("Record a checkpoint for the repository the Job examines")
    .option("--project <projectId>", "Project id")
    .option("--revision <revision>", "Revision of the examined repository to start from", "HEAD")
    .option(
      "--carry-from <path>",
      "Old repository holding the current checkpoint revision; carries its unprocessed changes",
    )
    .option("--carry-revision <revision>", "Old checkpoint revision (default: current checkpoint)")
    .option(
      "--path <path>",
      "Path to carry over (repeatable; default: task.paths)",
      (value: string, previous: string[] = []) => [...previous, value],
    )
    .option("--reason <text>", "Reason recorded with the seed")
    .option("--dry-run", "Print the seed without writing it", false)
    .action(
      (
        jobId: string,
        opts: {
          project?: string;
          revision?: string;
          carryFrom?: string;
          carryRevision?: string;
          path?: string[];
          reason?: string;
          dryRun?: boolean;
        },
      ) => {
        try {
          const { seed, seedPath } = seedJobCheckpoint({
            ...(opts.project ? { projectId: opts.project } : {}),
            jobId,
            ...(opts.revision ? { revision: opts.revision } : {}),
            ...(opts.carryFrom ? { carryFrom: opts.carryFrom } : {}),
            ...(opts.carryRevision ? { carryRevision: opts.carryRevision } : {}),
            ...(opts.path?.length ? { paths: opts.path } : {}),
            ...(opts.reason ? { reason: opts.reason } : {}),
            dryRun: opts.dryRun === true,
          });
          process.stdout.write(`${JSON.stringify(seed, null, 2)}\n`);
          if (seedPath) process.stdout.write(`seed: ${repoRelative(seedPath)}\n`);
        } catch (error) {
          process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
          process.exitCode = 1;
        }
      },
    );

  command
    .command("list")
    .description("List Job Definitions and latest checkpoint")
    .option("--project <projectId>", "Project id")
    .action((opts: { project?: string }) => {
      try {
        const paths = resolveJobPaths(opts.project);
        const { jobs, errors } = loadAllJobs(paths.jobsPath);
        const state = deriveJobState(paths);
        for (const job of jobs) {
          const latest = state.jobs[job.id];
          process.stdout.write(`${job.id}\t${latest?.last_run_id ?? "-"}\t${job.name}\n`);
        }
        for (const error of errors) process.stderr.write(`ERROR: ${error}\n`);
        if (errors.length) process.exitCode = 1;
      } catch (error) {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        process.exitCode = 1;
      }
    });
}
