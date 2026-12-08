import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { RUN_RECORD_PATH_BUDGET } from "../../../src/exec/record-path-budget.js";
import { localJobNoopPath } from "../../../src/job/noop.js";
import { readSpecdojoNamespace } from "../../../src/shared/frontmatter-namespace.js";
import { taskRecordPaths } from "../../../src/shared/run-records.js";
import { buildValidator, formatErrors } from "../../helpers/schema.js";

const schemaPath = (name: string): string =>
  fileURLToPath(new URL(`../../../docs/specdojo/schemas/v1/${name}`, import.meta.url));
import {
  completeJobRun,
  deriveJobState,
  executeJobCommand,
  executeJobPrecondition,
  isJobAgentTask,
  isJobCommandTask,
  jobCheckpoint,
  jobDeclaresReview,
  jobRunUsesReviewedIntegration,
  loadJobRunRecord,
  materializeJobRun,
  parseJobDefinition,
  parseJobInputs,
  renderJobTemplate,
  recordJobRunReview,
  resolveJobPaths,
  resolveJobReviewAgentNominations,
  type JobDefinition,
} from "../../../src/job/job.js";

function commandJobWithReview(review: unknown): Record<string, unknown> {
  return {
    id: "job-grade",
    name: "Grade",
    task: {
      mode: "command",
      command: "tools/grade/run.sh",
      ...(review === undefined ? {} : { review }),
    },
    run: { idempotency_key: "{{job_id}}" },
  };
}

function parsedJob(review: unknown): JobDefinition {
  const parsed = parseJobDefinition(commandJobWithReview(review), "job-grade.yaml");
  if (!parsed.job) throw new Error(`fixture is invalid: ${parsed.errors.join("; ")}`);
  return parsed.job;
}

describe("task.review", () => {
  it("parses the reviewed integration declaration with nominated review agents", () => {
    const parsed = parseJobDefinition(
      commandJobWithReview({
        agent: { executor: "claude-expert-review-executor", reporter: "claude-reporter" },
      }),
      "job-grade.yaml",
    );

    expect(parsed.errors).toEqual([]);
    expect(parsed.job?.task.review).toEqual({
      agent: { executor: "claude-expert-review-executor", reporter: "claude-reporter" },
    });
    expect(parsed.job && jobDeclaresReview(parsed.job)).toBe(true);
  });

  it("accepts an empty mapping as a declaration without nominated agents", () => {
    const job = parsedJob({});

    expect(job.task.review).toEqual({});
    expect(jobDeclaresReview(job)).toBe(true);
  });

  it("does not declare review when task.review is omitted", () => {
    expect(jobDeclaresReview(parsedJob(undefined))).toBe(false);
  });

  it("accepts task.review on an edit Job as well as a command Job", () => {
    const parsed = parseJobDefinition(
      {
        id: "job-report",
        name: "Report",
        task: {
          mode: "edit",
          description: "write",
          targets: ["report"],
          review: { agent: { executor: "claude-expert-review-executor" } },
        },
        run: { idempotency_key: "{{job_id}}" },
      },
      "job-report.yaml",
    );

    expect(parsed.errors).toEqual([]);
    expect(parsed.job?.task.review).toEqual({
      agent: { executor: "claude-expert-review-executor" },
    });
  });

  it("rejects unknown keys under task.review and task.review.agent like task.agent", () => {
    const unknownReviewKey = parseJobDefinition(
      commandJobWithReview({ enabled: true }),
      "job-grade.yaml",
    );
    const unknownAgentKey = parseJobDefinition(
      commandJobWithReview({
        agent: { executor: "claude-expert-review-executor", reporters: "claude-reporter" },
      }),
      "job-grade.yaml",
    );

    expect(unknownReviewKey.job).toBeUndefined();
    expect(unknownReviewKey.errors).toContain(
      "job-grade.yaml: task.review has unknown key(s): enabled",
    );
    expect(unknownAgentKey.job).toBeUndefined();
    expect(unknownAgentKey.errors).toContain(
      "job-grade.yaml: task.review.agent has unknown key(s): reporters",
    );
  });

  it("rejects a non-mapping review and an invalid review agent nickname", () => {
    const notMapping = parseJobDefinition(commandJobWithReview(true), "job-grade.yaml");
    const badExecutor = parseJobDefinition(
      commandJobWithReview({ agent: { executor: "Claude Expert" } }),
      "job-grade.yaml",
    );
    const badReporter = parseJobDefinition(
      commandJobWithReview({ agent: { executor: "claude-expert-review-executor", reporter: "" } }),
      "job-grade.yaml",
    );

    expect(notMapping.errors).toContain(
      "job-grade.yaml: task.review must be a mapping with an optional agent",
    );
    expect(badExecutor.errors).toContain(
      "job-grade.yaml: task.review.agent.executor must be an agent nickname from agent-members.yaml",
    );
    expect(badReporter.errors).toContain(
      "job-grade.yaml: task.review.agent.reporter must be an agent nickname from agent-members.yaml",
    );
  });
});

describe("resolveJobReviewAgentNominations", () => {
  const nominated = parsedJob({
    agent: { executor: "claude-expert-review-executor", reporter: "claude-reporter" },
  });

  it("prefers --review-by / --reporter-by over the Job nomination", () => {
    expect(
      resolveJobReviewAgentNominations(
        { reviewBy: "codex-review-executor", reporterBy: "gemma-reporter" },
        nominated,
      ),
    ).toEqual({
      executor: { nickname: "codex-review-executor", source: "cli" },
      reporter: { nickname: "gemma-reporter", source: "cli" },
    });
  });

  it("uses the Job nomination when the CLI does not specify the agent", () => {
    expect(resolveJobReviewAgentNominations({ reviewBy: "  " }, nominated)).toEqual({
      executor: { nickname: "claude-expert-review-executor", source: "job" },
      reporter: { nickname: "claude-reporter", source: "job" },
    });
  });

  it("resolves each stage independently", () => {
    expect(resolveJobReviewAgentNominations({ reporterBy: "gemma-reporter" }, nominated)).toEqual({
      executor: { nickname: "claude-expert-review-executor", source: "job" },
      reporter: { nickname: "gemma-reporter", source: "cli" },
    });
  });

  it("leaves agents for auto selection when neither the CLI nor the Job nominates them", () => {
    expect(resolveJobReviewAgentNominations({}, parsedJob({}))).toEqual({});
    expect(
      resolveJobReviewAgentNominations(
        {},
        parsedJob({ agent: { executor: "claude-expert-review-executor" } }),
      ),
    ).toEqual({ executor: { nickname: "claude-expert-review-executor", source: "job" } });
  });
});

describe("jobRunUsesReviewedIntegration", () => {
  it("routes a Job that declares task.review through review even without --worktree", () => {
    expect(jobRunUsesReviewedIntegration(parsedJob({}), { worktree: false })).toBe(true);
    expect(jobRunUsesReviewedIntegration(parsedJob({}), {})).toBe(true);
  });

  it("keeps --worktree (routine action.commit) as an opt in for an undeclared Job", () => {
    expect(jobRunUsesReviewedIntegration(parsedJob(undefined), { worktree: true })).toBe(true);
    expect(jobRunUsesReviewedIntegration(parsedJob(undefined), { worktree: false })).toBe(false);
  });

  it("never re-enters the reviewed path from the worktree child process", () => {
    expect(
      jobRunUsesReviewedIntegration(parsedJob({}), { worktree: true, isWorktreeChild: true }),
    ).toBe(false);
  });
});

const originalCwd = process.cwd();

function setupRepo(): string {
  const repo = mkdtempSync(join(tmpdir(), "specdojo-job-"));
  for (const path of [
    ".specdojo",
    "jobs",
    "schedule",
    "execution",
    "docs/ja/specdojo/exec-templates",
  ])
    mkdirSync(join(repo, path), { recursive: true });
  writeFileSync(
    join(repo, ".specdojo/specdojo.config.json"),
    JSON.stringify({
      version: 1,
      current_project: "test",
      projects: {
        test: { schedule_path: "schedule", execution_path: "execution", jobs_path: "jobs" },
      },
    }),
  );
  writeFileSync(
    join(repo, "docs/ja/specdojo/exec-templates/xep-job-template.md"),
    "_FRONTMATTER_\n\n# _JOB_NAME_\n\n_JOB_DESCRIPTION_\n\n_JOB_INPUTS_\n\n_JOB_TARGETS_\n\n_JOB_PATHS_\n",
  );
  writeFileSync(
    join(repo, "docs/ja/specdojo/exec-templates/xep-common-conventions-template.md"),
    "",
  );
  writeFileSync(
    join(repo, "docs/ja/specdojo/exec-templates/xp-common-conventions-template.md"),
    "## Common\n",
  );
  writeFileSync(
    join(repo, "jobs/job-translate.yaml"),
    [
      "id: job-translate",
      "name: Translate",
      "inputs:",
      "  from_revision:",
      "    type: string",
      "    from_checkpoint: revision",
      "    default: initial",
      "  to_revision:",
      "    type: string",
      "    required: true",
      "task:",
      "  mode: edit",
      "  description: translate {{inputs.from_revision}}..{{inputs.to_revision}}",
      "  agent:",
      "    executor: gemma-executor",
      "    reporter: gemma-reporter",
      "  paths: [docs/ja, docs/en]",
      "run:",
      '  idempotency_key: "{{job_id}}:{{inputs.from_revision}}:{{inputs.to_revision}}"',
      "checkpoint:",
      "  values:",
      '    revision: "{{inputs.to_revision}}"',
      "",
    ].join("\n"),
  );
  process.chdir(repo);
  return repo;
}

afterEach(() => {
  process.chdir(originalCwd);
  delete process.env.SPECDOJO_PROJECT;
});

describe("Job repo", () => {
  const job = (repo: unknown) => ({
    id: "job-translate",
    name: "Translate",
    repo,
    task: { mode: "edit", description: "translate {{repo}}", paths: ["core:docs/ja"] },
    run: { idempotency_key: "{{job_id}}" },
  });
  const context = {
    job_id: "job-translate",
    project_id: "test",
    specdojo: "specdojo",
    scheduled_at: "2026-12-06T00:00:00.000Z",
    inputs: {},
    checkpoint: {},
  };

  it("keeps a repository name declared at the top level", () => {
    const parsed = parseJobDefinition(job("core"), "job-translate.yaml");

    expect(parsed.errors).toEqual([]);
    expect(parsed.job?.repo).toBe("core");
  });

  it("rejects a repo value that cannot be a repository name", () => {
    const parsed = parseJobDefinition(job("../core"), "job-translate.yaml");

    expect(parsed.job).toBeUndefined();
    expect(parsed.errors).toContain(
      "job-translate.yaml: repo must be a repository name declared in the project's repos",
    );
  });

  it("expands repo and repo_root from the resolved repository", () => {
    const actual = renderJobTemplate("{{repo}} at {{repo_root}}", {
      ...context,
      repo: { name: "core", root: "/work/core" },
    });

    expect(actual).toBe("core at /work/core");
  });

  it("refuses repo template values in a Job without repo", () => {
    expect(() => renderJobTemplate("cd {{repo_root}}", context)).toThrow(
      "Job template value repo_root requires the Job to declare repo",
    );
  });
});

describe("Job Definition", () => {
  it("validates id, task, inputs and idempotency key", () => {
    const parsed = parseJobDefinition(
      {
        id: "job-report",
        name: "Report",
        inputs: { period: { type: "string", required: true } },
        task: { mode: "edit", description: "write", targets: ["report"] },
        run: { idempotency_key: "{{job_id}}:{{inputs.period}}" },
      },
      "job-report.yaml",
    );
    expect(parsed.errors).toEqual([]);
    expect(parsed.job?.id).toBe("job-report");
  });

  it("keeps the delegated executor and reporter nicknames on the task", () => {
    const parsed = parseJobDefinition(
      {
        id: "job-report",
        name: "Report",
        task: {
          mode: "edit",
          description: "write",
          targets: ["report"],
          agent: { executor: "claude-expert-executor", reporter: "claude-reporter" },
        },
        run: { idempotency_key: "{{job_id}}" },
      },
      "job-report.yaml",
    );
    expect(parsed.errors).toEqual([]);
    expect(parsed.job).toBeDefined();
    if (!parsed.job || !isJobAgentTask(parsed.job.task)) throw new Error("expected agent task");
    expect(parsed.job.task.agent).toEqual({
      executor: "claude-expert-executor",
      reporter: "claude-reporter",
    });
  });

  it("rejects an executor value that is not a nickname", () => {
    const parsed = parseJobDefinition(
      {
        id: "job-report",
        name: "Report",
        task: {
          mode: "edit",
          description: "write",
          targets: ["report"],
          agent: { executor: "Expert Executor" },
        },
        run: { idempotency_key: "{{job_id}}" },
      },
      "job-report.yaml",
    );
    expect(parsed.job).toBeUndefined();
    expect(parsed.errors).toContain(
      "job-report.yaml: task.agent.executor must be an agent nickname from agent-members.yaml",
    );
  });

  it("rejects an unknown key under agent so a typo cannot drop the reporter stage", () => {
    const parsed = parseJobDefinition(
      {
        id: "job-report",
        name: "Report",
        task: {
          mode: "edit",
          description: "write",
          targets: ["report"],
          agent: { executor: "claude-expert-executor", reporters: "claude-reporter" },
        },
        run: { idempotency_key: "{{job_id}}" },
      },
      "job-report.yaml",
    );
    expect(parsed.job).toBeUndefined();
    expect(parsed.errors).toContain("job-report.yaml: task.agent has unknown key(s): reporters");
  });

  it("parses command mode separately from optional agent analysis", () => {
    const parsed = parseJobDefinition(
      {
        id: "job-grade",
        name: "Grade",
        inputs: { period: { type: "string", required: true } },
        task: {
          mode: "command",
          command: "tools/grade/run.sh --period {{inputs.period}}",
          analysis: {
            agent: "gemma-reporter",
            description: "evidence から失敗原因を判断する",
          },
        },
        run: { idempotency_key: "{{job_id}}:{{inputs.period}}" },
      },
      "job-grade.yaml",
    );

    expect(parsed.errors).toEqual([]);
    expect(parsed.job && isJobCommandTask(parsed.job.task)).toBe(true);
    expect(parsed.job?.task).toMatchObject({
      mode: "command",
      command: "tools/grade/run.sh --period {{inputs.period}}",
      analysis: { agent: "gemma-reporter" },
    });
  });

  it("accepts one explicit partial exit code on a command Job", () => {
    const parsed = parseJobDefinition(
      {
        id: "job-grade",
        name: "Grade",
        task: {
          mode: "command",
          command: "tools/grade/run.sh",
          partial_exit_code: 2,
        },
        run: { idempotency_key: "{{job_id}}" },
      },
      "job-grade.yaml",
    );

    expect(parsed.errors).toEqual([]);
    expect(parsed.job?.task).toMatchObject({ partial_exit_code: 2 });
  });

  it("rejects zero as a partial exit code", () => {
    const parsed = parseJobDefinition(
      {
        id: "job-grade",
        name: "Grade",
        task: { mode: "command", command: "tools/grade/run.sh", partial_exit_code: 0 },
        run: { idempotency_key: "{{job_id}}" },
      },
      "job-grade.yaml",
    );

    expect(parsed.job).toBeUndefined();
    expect(parsed.errors).toContain(
      "job-grade.yaml: task.partial_exit_code must be an exit code from 1 to 255",
    );
  });

  it("parses an empty-output precondition on a command Job", () => {
    const parsed = parseJobDefinition(
      {
        id: "job-grade",
        name: "Grade",
        task: {
          mode: "command",
          precondition: { command: "list targets", skip_when: "empty-output" },
          command: "grade targets",
        },
        run: { idempotency_key: "{{job_id}}" },
      },
      "job-grade.yaml",
    );

    expect(parsed.errors).toEqual([]);
    expect(parsed.job?.task).toMatchObject({
      precondition: { command: "list targets", skip_when: "empty-output" },
    });
  });

  it("rejects an unsupported precondition skip condition", () => {
    const parsed = parseJobDefinition(
      {
        id: "job-grade",
        name: "Grade",
        task: {
          mode: "command",
          precondition: { command: "list targets", skip_when: "contains:no targets" },
          command: "grade targets",
        },
        run: { idempotency_key: "{{job_id}}" },
      },
      "job-grade.yaml",
    );

    expect(parsed.job).toBeUndefined();
    expect(parsed.errors).toContain(
      "job-grade.yaml: task.precondition.skip_when must be empty-output or an exit code from 0 to 255",
    );
  });

  it("rejects agent-driven fields in command mode", () => {
    const parsed = parseJobDefinition(
      {
        id: "job-grade",
        name: "Grade",
        task: {
          mode: "command",
          command: "tools/grade/run.sh",
          description: "agent がコマンドを実行する",
          agent: { executor: "gemma-executor" },
        },
        run: { idempotency_key: "{{job_id}}" },
      },
      "job-grade.yaml",
    );

    expect(parsed.job).toBeUndefined();
    expect(parsed.errors).toContain(
      "job-grade.yaml: task.agent is not allowed in command mode; use task.analysis.agent",
    );
  });

  it("rejects a precondition outside command mode", () => {
    const parsed = parseJobDefinition(
      {
        id: "job-edit",
        name: "Edit",
        task: {
          mode: "edit",
          description: "Edit a document",
          paths: ["docs/example.md"],
          precondition: { command: "list targets", skip_when: "empty-output" },
        },
        run: { idempotency_key: "{{job_id}}" },
      },
      "job-edit.yaml",
    );

    expect(parsed.job).toBeUndefined();
    expect(parsed.errors).toContain(
      "job-edit.yaml: task.command, task.precondition, task.partial_exit_code, and task.analysis are only allowed in command mode",
    );
  });

  it("parses key=value inputs and rejects duplicates", () => {
    expect(parseJobInputs(["period=2026-W32", "lang=en"])).toEqual({
      period: "2026-W32",
      lang: "en",
    });
    expect(() => parseJobInputs(["period=a", "period=b"])).toThrow(/Duplicate input/);
  });

  it("enum と整数範囲を定義時に検証する", () => {
    const valid = parseJobDefinition(
      {
        id: "job-auto",
        name: "Auto",
        inputs: {
          strategy: { type: "string", default: "critical-first", enum: ["critical-first", "fifo"] },
          parallel: { type: "integer", default: 1, minimum: 1, maximum: 8 },
        },
        task: { mode: "command", command: "run {{inputs.strategy}} {{inputs.parallel}}" },
        run: { idempotency_key: "{{job_id}}:{{inputs.strategy}}:{{inputs.parallel}}" },
      },
      "job-auto.yaml",
    );
    expect(valid.errors).toEqual([]);

    const invalid = parseJobDefinition(
      {
        id: "job-auto",
        name: "Auto",
        inputs: {
          strategy: { type: "string", default: "newest", enum: ["critical-first", "fifo"] },
          parallel: { type: "integer", default: 0, minimum: 1 },
        },
        task: { mode: "command", command: "run" },
        run: { idempotency_key: "{{job_id}}" },
      },
      "job-auto.yaml",
    );
    expect(invalid.errors).toContain(
      "job-auto.yaml: inputs.strategy.default is invalid: Input strategy must be one of: critical-first, fifo",
    );
    expect(invalid.errors).toContain(
      "job-auto.yaml: inputs.parallel.default is invalid: Input parallel must be at least 1",
    );
  });

  it("project_id を command template へ展開する", () => {
    expect(
      renderJobTemplate("specdojo exec cycle --project {{project_id}}", {
        job_id: "job-cycle",
        project_id: "prj-test",
        specdojo: "specdojo",
        scheduled_at: "2026-09-09T00:00:00.000Z",
        inputs: {},
        checkpoint: {},
      }),
    ).toBe("specdojo exec cycle --project prj-test");
  });

  it("job_run_id を command template へ展開する", () => {
    expect(
      renderJobTemplate("run --run-id {{job_run_id}}", {
        job_id: "job-grade",
        job_run_id: "JBR-grade-0123456789ab",
        project_id: "prj-test",
        specdojo: "specdojo",
        scheduled_at: "2026-09-09T00:00:00.000Z",
        inputs: {},
        checkpoint: {},
      }),
    ).toBe("run --run-id JBR-grade-0123456789ab");
  });
});

// The commands use POSIX sh syntax (printf, false, >&2); on Windows job steps run in cmd.exe.
describe.skipIf(process.platform === "win32")("Job command execution", () => {
  it("uses fail-fast shell semantics and captures stdout and stderr", async () => {
    const repo = mkdtempSync(join(tmpdir(), "specdojo-job-command-"));
    try {
      const result = await executeJobCommand(
        "printf 'before\\n'; printf 'problem\\n' >&2; false; printf 'after\\n'",
        repo,
      );

      expect(result.exitCode).not.toBe(0);
      expect(result.stdout).toContain("before");
      expect(result.stdout).not.toContain("after");
      expect(result.stderr).toContain("problem");
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("evaluates empty output and a configured exit code as skip conditions", async () => {
    const repo = mkdtempSync(join(tmpdir(), "specdojo-job-precondition-"));
    try {
      const empty = await executeJobPrecondition(
        { command: "printf '  \\n'", skip_when: "empty-output" },
        repo,
      );
      const exitCode = await executeJobPrecondition({ command: "exit 42", skip_when: 42 }, repo);

      expect(empty).toMatchObject({ skipped: true, reason: "empty selection" });
      expect(exitCode).toMatchObject({
        skipped: true,
        reason: "precondition exited with code 42",
      });
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });
});

describe("job run lifecycle", () => {
  it("skips an empty selection before creating Run or plan files", async () => {
    const repo = setupRepo();
    try {
      writeFileSync(
        join(repo, "jobs/job-empty.yaml"),
        [
          "id: job-empty",
          "name: Empty selection",
          "task:",
          "  mode: command",
          "  precondition:",
          "    command: \"printf '  \\\\n'\"",
          "    skip_when: empty-output",
          "  command: touch should-not-run",
          "run:",
          '  idempotency_key: "{{job_id}}:{{scheduled_at}}"',
          "",
        ].join("\n"),
      );

      const materialized = await materializeJobRun({
        projectId: "test",
        jobId: "job-empty",
        scheduledAt: "2026-09-12T00:00:00Z",
      });

      expect(materialized.preconditionSkipped).toBe(true);
      expect(materialized.preconditionReason).toBe("empty selection");
      expect(existsSync(materialized.runPath)).toBe(false);
      expect(existsSync(materialized.planPath)).toBe(false);
      expect(existsSync(join(repo, "should-not-run"))).toBe(false);
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("creates the normal Run and plan when the precondition selects an item", async () => {
    const repo = setupRepo();
    try {
      writeFileSync(
        join(repo, "jobs/job-selected.yaml"),
        [
          "id: job-selected",
          "name: Selected item",
          "task:",
          "  mode: command",
          "  precondition:",
          "    command: printf 'docs/selected.md\\n'",
          "    skip_when: empty-output",
          "  command: printf 'run\\n'",
          "run:",
          '  idempotency_key: "{{job_id}}:{{scheduled_at}}"',
          "",
        ].join("\n"),
      );

      const materialized = await materializeJobRun({
        projectId: "test",
        jobId: "job-selected",
        scheduledAt: "2026-09-12T00:00:00Z",
      });

      expect(materialized.preconditionSkipped).toBeUndefined();
      expect(existsSync(materialized.runPath)).toBe(true);
      expect(existsSync(materialized.planPath)).toBe(true);
      expect(materialized.record.attempts).toHaveLength(1);
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("scheduled_at ごとに別の再開キーを materialize し、同じ実行枠の retry では再利用する", async () => {
    const repo = setupRepo();
    try {
      writeFileSync(
        join(repo, "jobs/job-grade.yaml"),
        [
          "id: job-grade",
          "name: Grade",
          "inputs:",
          "  period:",
          "    type: string",
          "    required: true",
          "task:",
          "  mode: command",
          "  command: run --run-id {{job_run_id}} --period {{inputs.period}}",
          "run:",
          '  idempotency_key: "{{job_id}}:{{scheduled_at}}"',
          "",
        ].join("\n"),
      );

      const first = await materializeJobRun({
        projectId: "test",
        jobId: "job-grade",
        inputs: ["period=2026-W37"],
        scheduledAt: "2026-09-14T01:00:00+09:00",
      });
      const nextDay = await materializeJobRun({
        projectId: "test",
        jobId: "job-grade",
        inputs: ["period=2026-W37"],
        scheduledAt: "2026-09-15T01:00:00+09:00",
      });
      const sameDaySecondSlot = await materializeJobRun({
        projectId: "test",
        jobId: "job-grade",
        inputs: ["period=2026-W37"],
        scheduledAt: "2026-09-14T06:00:00+09:00",
      });

      expect(nextDay.record.run_id).not.toBe(first.record.run_id);
      expect(sameDaySecondSlot.record.run_id).not.toBe(first.record.run_id);
      expect(first.record.task).toMatchObject({
        command: `run --run-id ${first.record.run_id} --period 2026-W37`,
      });
      expect(nextDay.record.task).toMatchObject({
        command: `run --run-id ${nextDay.record.run_id} --period 2026-W37`,
      });

      completeJobRun({ projectId: "test", runPath: first.runPath, status: "failed" });
      const retry = await materializeJobRun({
        projectId: "test",
        jobId: "job-grade",
        inputs: ["period=2026-W37"],
        scheduledAt: "2026-09-14T01:00:00+09:00",
      });
      expect(retry.record.run_id).toBe(first.record.run_id);
      expect(retry.record.attempts).toHaveLength(2);
      expect(retry.record.task).toMatchObject({
        command: `run --run-id ${first.record.run_id} --period 2026-W37`,
      });
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("materialize 時に enum と整数範囲外の入力を拒否する", async () => {
    const repo = setupRepo();
    try {
      writeFileSync(
        join(repo, "jobs/job-constrained.yaml"),
        [
          "id: job-constrained",
          "name: Constrained",
          "inputs:",
          "  strategy:",
          "    type: string",
          "    enum: [critical-first, fifo]",
          "  parallel:",
          "    type: integer",
          "    minimum: 1",
          "task:",
          "  mode: command",
          "  command: run {{inputs.strategy}} {{inputs.parallel}}",
          "run:",
          '  idempotency_key: "{{job_id}}:{{inputs.strategy}}:{{inputs.parallel}}"',
          "",
        ].join("\n"),
      );

      await expect(
        materializeJobRun({
          projectId: "test",
          jobId: "job-constrained",
          inputs: ["strategy=newest", "parallel=0"],
          dryRun: true,
        }),
      ).rejects.toThrow(/Input strategy must be one of/);
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("materializes one idempotent Run and advances checkpoint only on success", async () => {
    const repo = setupRepo();
    try {
      const first = await materializeJobRun({
        projectId: "test",
        jobId: "job-translate",
        inputs: ["to_revision=abc123"],
        scheduledAt: "2026-08-07T08:00:00Z",
      });
      expect(first.duplicateComplete).toBe(false);
      expect(first.record.inputs).toEqual({ from_revision: "initial", to_revision: "abc123" });
      // The delegation target is frozen into the Run so a later definition change cannot
      // silently move a running Job to another agent.
      if (!isJobAgentTask(first.record.task)) throw new Error("expected agent task");
      expect(first.record.task.agent).toEqual({
        executor: "gemma-executor",
        reporter: "gemma-reporter",
      });
      expect(readFileSync(first.planPath, "utf8")).toContain("translate initial..abc123");

      completeJobRun({ projectId: "test", runPath: first.runPath, status: "succeeded" });
      expect(jobCheckpoint(resolveJobPaths("test"), "job-translate")).toEqual({
        revision: "abc123",
      });

      const duplicate = await materializeJobRun({
        projectId: "test",
        jobId: "job-translate",
        inputs: ["from_revision=initial", "to_revision=abc123"],
        scheduledAt: "2026-08-07T08:05:00Z",
      });
      expect(duplicate.record.run_id).toBe(first.record.run_id);
      expect(duplicate.duplicateComplete).toBe(true);
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("names the Run <job-id>-<scheduled UTC>-<hash> and places it below the Job definition ID", async () => {
    const repo = setupRepo();
    try {
      const first = await materializeJobRun({
        projectId: "test",
        jobId: "job-translate",
        inputs: ["to_revision=abc123"],
        scheduledAt: "2026-12-05T19:00:00.123Z",
      });
      const hash = createHash("sha256")
        .update("job-translate:initial:abc123")
        .digest("hex")
        .slice(0, 12);

      expect(first.record.run_id).toBe(`job-translate-20261205T190000Z-${hash}`);
      expect(first.record.plan_ref).toBe(`runs/job/job-translate/20261205T190000Z-${hash}/plan.md`);
      expect(first.runPath).toBe(
        join(
          resolveJobPaths("test").runsPath,
          "job-translate",
          `20261205T190000Z-${hash}`,
          "job-run.json",
        ),
      );
      const validateRun = buildValidator(schemaPath("job-run.schema.yaml"));
      const validatePlan = buildValidator(schemaPath("exec-plan-frontmatter.schema.yaml"));
      const plan = { specdojo: readSpecdojoNamespace(readFileSync(first.planPath, "utf8")) };
      const runFile: unknown = JSON.parse(readFileSync(first.runPath, "utf8"));
      expect(validateRun(runFile), formatErrors(validateRun.errors)).toBe(true);
      expect(validatePlan(plan), formatErrors(validatePlan.errors)).toBe(true);
      // Records written before PJR-HXZ9 keep the JBR- run ID and stay valid.
      const legacy = `JBR-translate-${hash}`;
      expect(validateRun({ ...(runFile as object), run_id: legacy })).toBe(true);
      expect(
        validatePlan({ specdojo: { ...plan.specdojo, task_id: legacy, run_id: legacy } }),
      ).toBe(true);
      expect(validateRun({ ...(runFile as object), run_id: "jbr-translate" })).toBe(false);
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("returns to the same run ID and directory when a Job without a scheduled time continues", async () => {
    const repo = setupRepo();
    try {
      const first = await materializeJobRun({
        projectId: "test",
        jobId: "job-translate",
        inputs: ["to_revision=abc123"],
      });
      completeJobRun({ projectId: "test", runPath: first.runPath, status: "failed" });
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 1100));

      const retry = await materializeJobRun({
        projectId: "test",
        jobId: "job-translate",
        inputs: ["to_revision=abc123"],
      });

      expect(retry.record.run_id).toBe(first.record.run_id);
      expect(retry.record.scheduled_at).toBe(first.record.scheduled_at);
      expect(retry.planPath).toBe(first.planPath);
      expect(retry.record.attempts).toHaveLength(2);
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("continues a legacy JBR- Run under its recorded run ID", async () => {
    const repo = setupRepo();
    try {
      const hash = createHash("sha256")
        .update("job-translate:initial:abc123")
        .digest("hex")
        .slice(0, 12);
      const legacyId = `JBR-translate-${hash}`;
      const preview = await materializeJobRun({
        projectId: "test",
        jobId: "job-translate",
        inputs: ["to_revision=abc123"],
        scheduledAt: "2026-08-07T08:00:00Z",
        dryRun: true,
      });
      const runsPath = resolveJobPaths("test").legacyRunsPath;
      mkdirSync(runsPath, { recursive: true });
      writeFileSync(
        join(runsPath, `${legacyId}.json`),
        JSON.stringify({
          ...preview.record,
          run_id: legacyId,
          state: "failed",
          plan_ref: `runs/job/${legacyId}/${legacyId}/plan.md`,
          result_ref: `runs/job/${legacyId}/${legacyId}/result.md`,
          attempts: [{ attempt: 1, started_at: "2026-08-07T08:00:00Z", status: "failed" }],
        }),
      );

      const retry = await materializeJobRun({
        projectId: "test",
        jobId: "job-translate",
        inputs: ["to_revision=abc123"],
        scheduledAt: "2026-08-07T09:00:00Z",
      });

      expect(retry.record.run_id).toBe(legacyId);
      expect(retry.record.plan_ref).toBe(`runs/job/${legacyId}/${legacyId}/plan.md`);
      expect(retry.record.attempts).toHaveLength(2);
      // A run recorded in the legacy place keeps its state there.
      expect(retry.runPath).toBe(join(runsPath, `${legacyId}.json`));
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("keeps a nightly Job step log within the 160-character record path budget", () => {
    const executionPath = "docs/ja/projects/prj-0001/execution";
    const runId = "job-nightly-integration-tests-20261205T190000Z-21cc17f82b57";
    const records = taskRecordPaths(executionPath, runId, runId, "job");
    const stepLog = records
      .log("evidence.step-attempt-1-integration-tests.json")
      .replaceAll("\\", "/");
    const review = taskRecordPaths(executionPath, `${runId}-review`, `${runId}-review`, "job");

    expect(stepLog).toBe(
      "docs/ja/projects/prj-0001/execution/runs/job/job-nightly-integration-tests/20261205T190000Z-21cc17f82b57/evidence.step-attempt-1-integration-tests.json",
    );
    expect(stepLog.length).toBeLessThanOrEqual(RUN_RECORD_PATH_BUDGET);
    expect(review.directory.replaceAll("\\", "/")).toBe(
      "docs/ja/projects/prj-0001/execution/runs/job/job-nightly-integration-tests/20261205T190000Z-21cc17f82b57-review",
    );
  });

  it("derives checkpoints and duplicate detection from local no-op Runs after Git artifacts are removed", async () => {
    const repo = setupRepo();
    const machineState = mkdtempSync(join(tmpdir(), "specdojo-job-machine-state-"));
    const previousStateHome = process.env.XDG_STATE_HOME;
    process.env.XDG_STATE_HOME = machineState;
    try {
      const first = await materializeJobRun({
        projectId: "test",
        jobId: "job-translate",
        inputs: ["to_revision=abc123"],
        scheduledAt: "2026-08-07T08:00:00Z",
      });
      const completed = completeJobRun({
        projectId: "test",
        runPath: first.runPath,
        status: "noop",
      });
      const paths = resolveJobPaths("test");
      const local = localJobNoopPath(paths.executionPath, completed.run_id);
      mkdirSync(join(local, ".."), { recursive: true });
      writeFileSync(local, JSON.stringify(completed));
      rmSync(first.runPath);
      rmSync(first.planPath);
      expect(jobCheckpoint(paths, "job-translate")).toEqual({ revision: "abc123" });
      const duplicate = await materializeJobRun({
        projectId: "test",
        jobId: "job-translate",
        inputs: ["from_revision=initial", "to_revision=abc123"],
        scheduledAt: "2026-08-07T08:00:00Z",
      });
      expect(duplicate.duplicateComplete).toBe(true);
      expect(duplicate.record.state).toBe("noop");
      expect(existsSync(first.runPath)).toBe(false);
      expect(existsSync(first.planPath)).toBe(false);
    } finally {
      if (previousStateHome === undefined) delete process.env.XDG_STATE_HOME;
      else process.env.XDG_STATE_HOME = previousStateHome;
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
      rmSync(machineState, { recursive: true, force: true });
    }
  });

  it("keeps the previous checkpoint after failure and appends a retry attempt", async () => {
    const repo = setupRepo();
    try {
      const first = await materializeJobRun({
        projectId: "test",
        jobId: "job-translate",
        inputs: ["to_revision=broken"],
      });
      completeJobRun({ projectId: "test", runPath: first.runPath, status: "failed" });
      expect(jobCheckpoint(resolveJobPaths("test"), "job-translate")).toEqual({});

      const retry = await materializeJobRun({
        projectId: "test",
        jobId: "job-translate",
        inputs: ["to_revision=broken"],
      });
      expect(retry.record.run_id).toBe(first.record.run_id);
      expect(retry.record.attempts).toHaveLength(2);
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("treats a partial Run as terminal without advancing its checkpoint", async () => {
    const repo = setupRepo();
    try {
      const first = await materializeJobRun({
        projectId: "test",
        jobId: "job-translate",
        inputs: ["to_revision=partial"],
      });
      completeJobRun({ projectId: "test", runPath: first.runPath, status: "partial" });

      expect(jobCheckpoint(resolveJobPaths("test"), "job-translate")).toEqual({});
      const duplicate = await materializeJobRun({
        projectId: "test",
        jobId: "job-translate",
        inputs: ["to_revision=partial"],
      });
      expect(duplicate.duplicateComplete).toBe(true);
      expect(duplicate.record.state).toBe("partial");
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });
});

describe("job run file validation", () => {
  it("records the review verdict and waiting reason on the job run", async () => {
    const repo = setupRepo();
    try {
      const run = await materializeJobRun({
        projectId: "test",
        jobId: "job-translate",
        inputs: ["to_revision=reviewed"],
      });
      completeJobRun({ projectId: "test", runPath: run.runPath, status: "failed" });

      recordJobRunReview(run.runPath, {
        plan_ref: "execution/exec/plans/review-plan.md",
        result_ref: "execution/exec/results/review-result.md",
        branch: "exec/test-JBR-translate-review",
        verdict: "incomplete",
        reason: "job run state is failed",
      });

      expect(loadJobRunRecord(run.runPath).review).toMatchObject({
        verdict: "incomplete",
        reason: "job run state is failed",
      });
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("skips a structurally invalid Run file and keeps checkpoints from valid history", async () => {
    const repo = setupRepo();
    try {
      const paths = resolveJobPaths("test");
      const run = await materializeJobRun({
        projectId: "test",
        jobId: "job-translate",
        inputs: ["to_revision=abc123"],
      });
      completeJobRun({ projectId: "test", runPath: run.runPath, status: "succeeded" });
      mkdirSync(paths.legacyRunsPath, { recursive: true });
      writeFileSync(
        join(paths.legacyRunsPath, "JBR-translate-broken.json"),
        JSON.stringify({ version: 1, run_id: "JBR-translate-broken", state: "succeeded" }),
      );

      const state = deriveJobState(paths);

      expect(Object.keys(state.jobs)).toEqual(["job-translate"]);
      expect(state.jobs["job-translate"]?.checkpoint).toEqual({ revision: "abc123" });
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("rejects completing a Run whose file does not match the Run record shape", () => {
    const repo = setupRepo();
    try {
      const paths = resolveJobPaths("test");
      mkdirSync(paths.legacyRunsPath, { recursive: true });
      const runPath = join(paths.legacyRunsPath, "JBR-translate-invalid.json");
      writeFileSync(runPath, JSON.stringify({ version: 1, run_id: "JBR-translate-invalid" }));

      expect(() => completeJobRun({ projectId: "test", runPath, status: "succeeded" })).toThrow(
        /Invalid job run file: .*JBR-translate-invalid\.json/,
      );
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });
});
