import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { gitEnvironment } from "../../../src/exec/worktree.js";
import type { JobRunRecord } from "../../../src/job/job.js";
import { jobRunStatePath } from "../../../src/job/run-state.js";

const REAL_REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const TSX = join(REAL_REPO_ROOT, "node_modules", ".bin", "tsx");
const CLI = join(REAL_REPO_ROOT, "src", "specdojo.ts");
const tempDirs: string[] = [];
// Job run ID since PJR-HXZ9: <Job definition ID>-<scheduled UTC>-<idempotency hash>.
const JOB_RUN_ID = /job-sample-\d{8}T\d{6}Z-[0-9a-f]{12}/;

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", ["-C", cwd, ...args], {
    encoding: "utf8",
    env: gitEnvironment(),
  });
  if (result.status !== 0) throw new Error(String(result.stderr));
  return String(result.stdout).trim();
}

function reviewResultContent(repo: string): string {
  const reviewResults = readdirSync(join(repo, "execution"), { recursive: true })
    .map((path) => `execution/${String(path).split(sep).join("/")}`)
    .filter((path) => /^execution\/runs\/job\/[^/]+\/[^/]+-review\/result\.md$/.test(path));
  expect(reviewResults).toHaveLength(1);
  return readFileSync(join(repo, reviewResults[0]), "utf8");
}

function jobWorktreePath(repo: string): string {
  const entry = git(repo, "worktree", "list", "--porcelain")
    .split("\n\n")
    .find((candidate) => JOB_RUN_ID.test(candidate));
  const worktree = entry?.match(/^worktree (.+)$/m)?.[1];
  if (!worktree) throw new Error("job run worktree not found");
  return worktree;
}

function expectSingleTrailingNewline(content: string): void {
  expect(content.endsWith("\n")).toBe(true);
  expect(content.endsWith("\n\n")).toBe(false);
}

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function setupFixture(
  verdict: "complete" | "complete-with-findings" | "incomplete",
  options: {
    declareReview?: boolean;
    failCommand?: boolean;
    partialCommand?: boolean;
    omitReporter?: boolean;
    reviewValidationStatus?: "not_run" | "failed";
    noopCommand?: boolean;
  } = {},
): {
  repo: string;
  worktrees: string;
  head: string;
} {
  const repo = mkdtempSync(join(tmpdir(), "specdojo-job-worktree-"));
  const worktrees = mkdtempSync(join(tmpdir(), "specdojo-job-worktrees-"));
  tempDirs.push(repo, worktrees);
  for (const path of [".specdojo", "jobs", "schedule", "execution", "tools", "output"])
    mkdirSync(join(repo, path), { recursive: true });
  symlinkSync(join(REAL_REPO_ROOT, "node_modules"), join(repo, "node_modules"), "dir");
  write(
    join(repo, ".gitignore"),
    ".specdojo/doc-index.json\n**/generated/\nexecution/runs/**/*.log\n",
  );
  write(
    join(repo, ".specdojo/specdojo.config.json"),
    `${JSON.stringify({
      version: 1,
      current_project: "test",
      projects: {
        test: {
          schedule_path: "schedule",
          execution_path: "execution",
          jobs_path: "jobs",
          run: { exec_defaults: ".specdojo/exec-defaults.yaml" },
        },
      },
    })}\n`,
  );
  write(join(repo, ".specdojo/exec-defaults.yaml"), "pipeline:\n  parent_validations: []\n");
  write(
    join(repo, ".specdojo/agent-members.yaml"),
    [
      "version: 1",
      "members:",
      "  - nickname: fixture-review-executor",
      "    display_name: Fixture Review Executor",
      "    email: null",
      "    roles: []",
      "    type: agent",
      "    provider: custom",
      "    mode: review",
      "    stage_role: executor",
      "    command: node tools/review-executor.mjs",
      "    capabilities: []",
      "    proficiency: normal",
      "    priority: 1",
      "  - nickname: fixture-nominated-review-executor",
      "    display_name: Fixture Nominated Review Executor",
      "    email: null",
      "    roles: []",
      "    type: agent",
      "    provider: custom",
      "    mode: review",
      "    stage_role: executor",
      "    command: node tools/review-executor.mjs",
      "    capabilities: []",
      "    proficiency: normal",
      "    priority: 9",
      ...(options.omitReporter
        ? []
        : [
            "  - nickname: fixture-reporter",
            "    display_name: Fixture Reporter",
            "    email: null",
            "    roles: []",
            "    type: agent",
            "    provider: custom",
            "    stage_role: reporter",
            "    command: node tools/review-reporter.mjs",
            "    capabilities: []",
            "    proficiency: normal",
            "    priority: 1",
          ]),
      "",
    ].join("\n"),
  );
  const reviewValidations = options.reviewValidationStatus
    ? [
        {
          command: "specdojo grade list --incomplete",
          status: options.reviewValidationStatus,
          summary:
            options.reviewValidationStatus === "failed"
              ? "任意確認が失敗した"
              : "任意確認を実行しなかった",
        },
      ]
    : [];
  const reviewEvidence = JSON.stringify({
    final_message: "reviewed",
    validations: reviewValidations,
  });
  write(
    join(repo, "tools/review-executor.mjs"),
    `process.stdin.resume(); process.stdin.on("end", () => console.log(${JSON.stringify(`<specdojo_executor_evidence>${reviewEvidence}</specdojo_executor_evidence>`)}));\n`,
  );
  write(
    join(repo, "tools/review-reporter.mjs"),
    `process.stdin.resume(); process.stdin.on("end", () => console.log(JSON.stringify({schema_version:1,mode:"review",grade_check:"job run output checked",rationale:["output commit and evidence agree"],improvements:[],approach:"read-only review",verdict:${JSON.stringify(verdict)}})));\n`,
  );
  write(
    join(repo, "jobs/job-sample.yaml"),
    [
      "id: job-sample",
      "name: Sample Job",
      "description: Create one deterministic output.",
      "task:",
      "  mode: command",
      ...(options.partialCommand ? ["  partial_exit_code: 2"] : []),
      "  command: |",
      // The re-entry marker must be consumed before a Job command starts another CLI/test.
      '    test "${SPECDOJO_JOB_REVIEW_WORKTREE_CHILD:-}" != "1"',
      ...(options.noopCommand
        ? ["    true"]
        : ["    mkdir -p output", "    git rev-parse HEAD > output/run.txt"]),
      ...(options.failCommand ? ["    exit 1"] : []),
      ...(options.partialCommand ? ["    exit 2"] : []),
      "  paths: [output]",
      ...(options.declareReview
        ? [
            "  review:",
            "    agent:",
            "      executor: fixture-nominated-review-executor",
            "      reporter: fixture-reporter",
          ]
        : []),
      "run:",
      '  idempotency_key: "{{job_id}}:{{scheduled_at}}"',
      "",
    ].join("\n"),
  );
  for (const name of [
    "xep-job-template.md",
    "xp-common-conventions-template.md",
    "xep-common-conventions-template.md",
    "xrp-common-conventions-template.md",
    "xrp-job-template.md",
    "xer-template.md",
    "xrr-template.md",
  ]) {
    const from = join(REAL_REPO_ROOT, "docs/ja/specdojo/exec-templates", name);
    const to = join(repo, "docs/ja/specdojo/exec-templates", name);
    mkdirSync(dirname(to), { recursive: true });
    cpSync(from, to);
  }
  write(join(repo, "unrelated.txt"), "committed\n");
  git(repo, "init", "-b", "project/test/develop");
  git(repo, "add", ".");
  git(repo, "commit", "-m", "test: fixture");
  const head = git(repo, "rev-parse", "HEAD");
  write(join(repo, "unrelated.txt"), "user change\n");
  return { repo, worktrees, head };
}

function runJob(
  repo: string,
  worktrees: string,
  options: { worktreeFlag?: boolean; scheduledAt?: string | null; globalConfig?: string } = {},
): ReturnType<typeof spawnSync> {
  const scheduledAt =
    options.scheduledAt === undefined ? "2026-10-12T01:00:00.000Z" : options.scheduledAt;
  return spawnSync(
    process.execPath,
    [
      TSX,
      CLI,
      "exec",
      "run",
      "--project",
      "test",
      "--job",
      "job-sample",
      ...(scheduledAt ? ["--scheduled-at", scheduledAt] : []),
      ...(options.worktreeFlag === false ? [] : ["--worktree"]),
      "--worktree-base",
      worktrees,
    ],
    {
      cwd: repo,
      encoding: "utf8",
      env: {
        ...gitEnvironment(),
        CI: "true",
        LEFTHOOK: "0",
        XDG_STATE_HOME: join(worktrees, "machine-state"),
        ...(options.globalConfig ? { GIT_CONFIG_GLOBAL: options.globalConfig } : {}),
      },
      timeout: 120_000,
    },
  );
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("job run worktree integration", () => {
  it("reviews and merges a Job launched from another Job worktree", () => {
    const fixture = setupFixture("complete", { declareReview: true });
    const parentJob = join(fixture.worktrees, "parent-job");
    git(fixture.repo, "worktree", "add", "-b", "exec/parent-job", parentJob);
    const rootHead = git(fixture.repo, "rev-parse", "HEAD");
    const result = runJob(parentJob, fixture.worktrees, { worktreeFlag: false });

    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
    expect(git(parentJob, "log", "-1", "--pretty=%P").split(" ")).toHaveLength(2);
    expect(git(fixture.repo, "rev-parse", "HEAD")).toBe(rootHead);
    expectSingleTrailingNewline(reviewResultContent(parentJob));
    expect(git(parentJob, "worktree", "list", "--porcelain")).not.toMatch(JOB_RUN_ID);
  }, 120_000);

  it.each([true, false])(
    "does not commit a no-op Job without precondition (review=%s), and retains local idempotency",
    (declareReview) => {
      const fixture = setupFixture("complete", { declareReview, noopCommand: true });
      const result = runJob(fixture.repo, fixture.worktrees, { worktreeFlag: false });
      expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
      expect(String(result.stdout)).toContain("[routine-job] noop state=noop");
      expect(git(fixture.repo, "rev-parse", "HEAD")).toBe(fixture.head);
      expect(git(fixture.repo, "worktree", "list", "--porcelain")).not.toMatch(JOB_RUN_ID);
      expect(git(fixture.repo, "status", "--porcelain")).toBe("M unrelated.txt");
      expect(git(fixture.repo, "diff", "--cached", "--name-only")).toBe("");
      const again = runJob(fixture.repo, fixture.worktrees, { worktreeFlag: false });
      expect(again.status, `${again.stdout}\n${again.stderr}`).toBe(0);
      expect(String(again.stdout)).toContain("job run already complete:");
      expect(git(fixture.repo, "rev-parse", "HEAD")).toBe(fixture.head);
    },
    120_000,
  );

  it("commits only Run output and merges an accepted review without moving root HEAD during the command", () => {
    const fixture = setupFixture("complete");
    const result = runJob(fixture.repo, fixture.worktrees);

    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
    expect(readFileSync(join(fixture.repo, "output/run.txt"), "utf8").trim()).toBe(fixture.head);
    expect(readFileSync(join(fixture.repo, "unrelated.txt"), "utf8")).toBe("user change\n");
    expect(git(fixture.repo, "log", "-1", "--pretty=%P").split(" ")).toHaveLength(2);
    // 利用者の変更は stage されず、作業ツリーの変更として残る。
    expect(git(fixture.repo, "diff", "--name-only")).toBe("unrelated.txt");
    expect(git(fixture.repo, "diff", "--cached", "--name-only")).toBe("");
    expect(git(fixture.repo, "worktree", "list", "--porcelain")).not.toMatch(JOB_RUN_ID);
    expectSingleTrailingNewline(reviewResultContent(fixture.repo));
    expect(git(fixture.repo, "ls-files", "execution/runs/job")).toBe("");
    const again = runJob(fixture.repo, fixture.worktrees);
    expect(String(again.stdout)).toContain("job run already complete:");
  }, 120_000);

  it.each(["complete", "complete-with-findings"] as const)(
    "merges verdict %s even when the review executor records an optional check as not_run",
    (verdict) => {
      const fixture = setupFixture(verdict, { reviewValidationStatus: "not_run" });
      const result = runJob(fixture.repo, fixture.worktrees);

      expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
      expect(String(result.stdout)).toContain(`[routine-job] merged`);
      expect(String(result.stdout)).toContain(`review=${verdict}`);
      expect(existsSync(join(fixture.repo, "output/run.txt"))).toBe(true);
    },
    120_000,
  );

  it("merges a partial Run only with complete-with-findings", () => {
    const fixture = setupFixture("complete-with-findings", { partialCommand: true });
    const result = runJob(fixture.repo, fixture.worktrees);

    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
    expect(String(result.stdout)).toContain("[routine-job] merged");
    expect(String(result.stdout)).toContain("state=partial");
    const runFile = readdirSync(join(fixture.repo, "execution"), { recursive: true })
      .map((path) => `execution/${String(path).split(sep).join("/")}`)
      .find((path) => path.endsWith("/job-run.json"));
    expect(runFile).toBeDefined();
    expect(JSON.parse(readFileSync(join(fixture.repo, runFile!), "utf8"))).toMatchObject({
      state: "partial",
      review: { verdict: "complete-with-findings" },
    });
  }, 120_000);

  it("keeps a partial Run waiting when review returns complete", () => {
    const fixture = setupFixture("complete", { partialCommand: true });
    const result = runJob(fixture.repo, fixture.worktrees);

    expect(result.status).toBe(1);
    expect(`${result.stdout}\n${result.stderr}`).toContain("[routine-job] waiting");
    expect(`${result.stdout}\n${result.stderr}`).toContain(
      "review verdict complete is not accepted for job run state partial",
    );
  }, 120_000);

  it("keeps the worktree waiting when verdict is incomplete despite review not_run", () => {
    const fixture = setupFixture("incomplete", { reviewValidationStatus: "not_run" });
    const result = runJob(fixture.repo, fixture.worktrees);

    expect(result.status).toBe(1);
    expect(`${result.stdout}\n${result.stderr}`).toContain("[routine-job] waiting");
    expect(`${result.stdout}\n${result.stderr}`).toContain("review=incomplete");
    expect(existsSync(join(fixture.repo, "output/run.txt"))).toBe(false);
  }, 120_000);

  it("keeps the worktree waiting when a review executor validation fails", () => {
    const fixture = setupFixture("complete", { reviewValidationStatus: "failed" });
    const result = runJob(fixture.repo, fixture.worktrees);

    expect(result.status).toBe(1);
    expect(`${result.stdout}\n${result.stderr}`).toContain("[routine-job] waiting");
    expect(`${result.stdout}\n${result.stderr}`).toContain("executor validation failed");
    expect(existsSync(join(fixture.repo, "output/run.txt"))).toBe(false);
  }, 120_000);

  it("keeps the exec worktree and normalizes the result when the runner overrides a failed Job review", () => {
    const fixture = setupFixture("complete", { failCommand: true });
    const result = runJob(fixture.repo, fixture.worktrees);

    expect(result.status).toBe(1);
    expect(git(fixture.repo, "rev-parse", "HEAD")).toBe(fixture.head);
    expect(git(fixture.repo, "worktree", "list", "--porcelain")).toMatch(JOB_RUN_ID);
    expect(existsSync(join(fixture.repo, "output/run.txt"))).toBe(false);
    expect(`${result.stdout}\n${result.stderr}`).toContain("[routine-job] waiting");
    const reviewResult = reviewResultContent(jobWorktreePath(fixture.repo));
    expect(reviewResult).toContain("- verdict: incomplete");
    expect(reviewResult).toContain("- runner 判定: ");
    expectSingleTrailingNewline(reviewResult);
  }, 120_000);

  it("fills and normalizes an incomplete result when no review reporter is available", () => {
    const fixture = setupFixture("complete", { omitReporter: true });
    const result = runJob(fixture.repo, fixture.worktrees);

    expect(result.status).toBe(1);
    expect(`${result.stdout}\n${result.stderr}`).toContain("[routine-job] waiting");
    const reviewResult = reviewResultContent(jobWorktreePath(fixture.repo));
    expect(reviewResult).toContain("- verdict: incomplete");
    expect(reviewResult).toContain("No reporter is available for job run review.");
    expectSingleTrailingNewline(reviewResult);
  }, 120_000);

  // PJR-VFCR: the child that ran the job may stop using Git, but its parent does not learn of it and
  // would commit the output with the config the job left behind.
  it("commits nothing when the global Git config changed while the job ran", () => {
    const fixture = setupFixture("complete");
    const globalConfig = join(fixture.worktrees, "gitconfig");
    write(globalConfig, "");
    const job = join(fixture.repo, "jobs/job-sample.yaml");
    write(
      job,
      readFileSync(job, "utf8").replace(
        "    mkdir -p output",
        `    printf '[alias]\\n\\tplanted = status\\n' > '${globalConfig}'\n    mkdir -p output`,
      ),
    );
    git(fixture.repo, "add", "jobs");
    git(fixture.repo, "commit", "-m", "test: change the global config in the job");
    const head = git(fixture.repo, "rev-parse", "HEAD");
    const result = runJob(fixture.repo, fixture.worktrees, { globalConfig });

    expect(result.status).toBe(1);
    expect(`${result.stdout}\n${result.stderr}`).toContain("fields=global-config;");
    expect(git(fixture.repo, "rev-parse", "HEAD")).toBe(head);
    const worktree = jobWorktreePath(fixture.repo);
    expect(git(worktree, "rev-parse", "HEAD")).toBe(head);
    expect(existsSync(join(worktree, "output/run.txt"))).toBe(true);
  }, 120_000);

  // Replaces the single command of the fixture Job with a sequence and commits it.
  function useSteps(repo: string, steps: string[], taskLines: string[] = []): void {
    const job = join(repo, "jobs/job-sample.yaml");
    const content = readFileSync(job, "utf8").replace(
      / {2}command: \|\n(?: {4}.*\n)+/,
      [...taskLines, "  steps:", ...steps, ""].join("\n"),
    );
    expect(content).toContain("  steps:");
    write(job, content);
    git(repo, "add", "jobs");
    git(repo, "commit", "-m", "test: use steps");
  }

  function runRecord(worktree: string): JobRunRecord {
    const path = readdirSync(join(worktree, "execution"), { recursive: true })
      .map(String)
      .find((file) => file.endsWith("job-run.json"));
    expect(path).toBeDefined();
    return JSON.parse(readFileSync(join(worktree, "execution", path!), "utf8")) as JobRunRecord;
  }

  it("keeps the worktree when a step ran before the deferral, and continues the same Run in it", () => {
    const fixture = setupFixture("complete", { declareReview: true });
    const allow = join(fixture.worktrees, "allow");
    // The retry reproduces the output of the first step and adds nothing new.
    useSteps(fixture.repo, [
      "    - id: first",
      "      command: mkdir -p output && echo first > output/run.txt",
      "    - id: second",
      `      command: test -f '${allow}' || exit 75`,
    ]);
    const head = git(fixture.repo, "rev-parse", "HEAD");

    const deferred = runJob(fixture.repo, fixture.worktrees, { worktreeFlag: false });
    expect(deferred.status, `${deferred.stdout}\n${deferred.stderr}`).toBe(75);
    expect(String(deferred.stdout)).toMatch(
      /\[routine-job\] deferred run_id=\S+ state=failed worktree=\S+ reason=.+/,
    );
    expect(git(fixture.repo, "rev-parse", "HEAD")).toBe(head);
    const worktree = jobWorktreePath(fixture.repo);
    expect(readFileSync(join(worktree, "output/run.txt"), "utf8")).toBe("first\n");
    const kept = runRecord(worktree);
    expect(kept.attempts[0].steps?.map((step) => step.status)).toEqual(["succeeded", "deferred"]);
    expect(existsSync(join(worktree, kept.attempts[0].steps![0].evidence_ref!))).toBe(true);

    write(allow, "");
    const resumed = runJob(fixture.repo, fixture.worktrees, { worktreeFlag: false });
    expect(resumed.status, `${resumed.stdout}\n${resumed.stderr}`).toBe(0);
    expect(String(resumed.stdout)).toContain("[routine-job] merged");
    expect(readFileSync(join(fixture.repo, "output/run.txt"), "utf8")).toBe("first\n");
    expect(
      runRecord(fixture.repo).attempts.map((attempt) => attempt.steps?.map((step) => step.status)),
    ).toEqual([
      ["succeeded", "deferred"],
      ["succeeded", "succeeded"],
    ]);
    expect(git(fixture.repo, "worktree", "list", "--porcelain")).not.toMatch(JOB_RUN_ID);
  }, 120_000);

  it("removes the worktree and its branch when the Run deferred before any step started", () => {
    const fixture = setupFixture("complete", { declareReview: true });
    useSteps(
      fixture.repo,
      ["    - id: first", "      command: mkdir -p output && echo first > output/run.txt"],
      ["  lock_wait_seconds: 0"],
    );
    // The lock is taken in the execution path of the Job worktree. A tracked live lock makes the
    // checkout of that worktree busy from the start; the caller's own copy is removed.
    const lockDir = join(fixture.repo, "execution/exec/.locks/exec-run.lock");
    write(
      join(lockDir, "owner.json"),
      `${JSON.stringify({
        pid: process.pid,
        token: "other-run",
        actor: "other",
        acquired_at_utc: new Date().toISOString(),
      })}\n`,
    );
    git(fixture.repo, "add", "-f", "execution");
    git(fixture.repo, "commit", "-m", "test: hold the lock in the worktree");
    rmSync(lockDir, { recursive: true });

    const result = runJob(fixture.repo, fixture.worktrees, { worktreeFlag: false });
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(75);
    expect(String(result.stdout)).toContain("Running job run ");
    expect(String(result.stdout)).not.toContain("[routine-job] deferred");
    expect(git(fixture.repo, "worktree", "list", "--porcelain")).not.toMatch(JOB_RUN_ID);
    expect(git(fixture.repo, "branch", "--list", "exec/*")).toBe("");
  }, 120_000);

  it("reuses the parent run identity when a reviewed manual Job omits --scheduled-at", () => {
    const fixture = setupFixture("complete", { declareReview: true });
    const result = runJob(fixture.repo, fixture.worktrees, {
      worktreeFlag: false,
      scheduledAt: null,
    });

    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
    const output = String(result.stdout);
    const parentRunId = output.match(/Running job run (job-[^ ]+) in /)?.[1];
    const completedRunId = output.match(/job run complete: (job-\S+)/)?.[1];
    const mergedRunId = output.match(/\[routine-job\] merged run_id=(job-\S+)/)?.[1];
    expect(parentRunId).toMatch(new RegExp(`^${JOB_RUN_ID.source}$`));
    expect(completedRunId).toBe(parentRunId);
    expect(mergedRunId).toBe(parentRunId);
    const parentState = relative(
      fixture.repo,
      jobRunStatePath(join(fixture.repo, "execution"), parentRunId!),
    )
      .split(sep)
      .join("/");
    expect(git(fixture.repo, "ls-files", parentState)).toBe("");
    expect(existsSync(join(fixture.repo, parentState))).toBe(true);
  }, 120_000);

  it("reviews a Job that declares task.review without --worktree using the nominated review executor", () => {
    const fixture = setupFixture("complete", { declareReview: true });
    const result = runJob(fixture.repo, fixture.worktrees, { worktreeFlag: false });

    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
    expect(String(result.stdout)).toContain("[routine-job] merged");
    expect(readFileSync(join(fixture.repo, "output/run.txt"), "utf8").trim()).toBe(fixture.head);
    expect(git(fixture.repo, "log", "-1", "--pretty=%P").split(" ")).toHaveLength(2);
    expect(reviewResultContent(fixture.repo)).toMatch(
      /agent: "?fixture-nominated-review-executor"?/,
    );
  }, 120_000);
});
