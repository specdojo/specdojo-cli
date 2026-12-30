import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { collectExecRecords } from "../../../src/dashboard/exec-records.js";
import { registerExecCommands } from "../../../src/exec/exec.js";
import { findResumableRegisterRun } from "../../../src/exec/register-resume.js";
import { keepWorktreeRunLogs } from "../../../src/exec/run-logs.js";
import { taskRecordPaths } from "../../../src/exec/run-records.js";
import { buildComparisonRecord } from "../../../src/exec/trial.js";
import { writeComparison } from "../../../src/exec/trial-core.js";
import { comparisonPath, trialRecordDir } from "../../../src/exec/trial-layout.js";
import { readRunLogs } from "../../../src/exec/watch-scan.js";
import { gitOutput } from "../../../src/exec/worktree.js";
import {
  checkpointAndEnsureWorktree,
  commitWorktreeChanges,
  discardStaleExecWorktree,
  mergeWorktreeIntoCurrent,
  removeWorktree,
} from "../../../src/exec/worktree-ops.js";
import { stageCommitTargets, worktreeStatusPaths } from "../../../src/shared/git.js";
import { isLogOnlyRunDirectory, isRunLogPath } from "../../../src/shared/run-records.js";

// run のログと計測を commit に入れず、worktree を消す前に統合先へ写す。`.gitignore` が古い利用者でも
// 同じ動きになるよう、除外の有無を比べるテストのほかは `.gitignore` を置かない。

const TASK_ID = "T-T-doc-010";
const WORKTREE_TASK_ID = `prj-0001:${TASK_ID}`;
const RUN_ID = "20261230T000000Z-0123abcd";
const METRICS = "parent-validation-metrics.jsonl";
const ENV_KEYS = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"];
const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
const originalCwd = process.cwd();

let parent = "";
let repo = "";
let output: string[] = [];

function git(cwd: string, ...args: string[]): string {
  return gitOutput(cwd, args).trim();
}

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function committedLogs(revision = "HEAD"): string[] {
  return git(repo, "ls-tree", "-r", "--name-only", revision).split("\n").filter(isRunLogPath);
}

function context() {
  return {
    repoRoot: repo,
    schedulePath: join(repo, "schedule"),
    executionPath: join(repo, "execution"),
  };
}

beforeEach(() => {
  parent = mkdtempSync(join(tmpdir(), "specdojo-run-logs-"));
  repo = join(parent, "project");
  output = [];
  const capture = (chunk: string | Uint8Array): boolean => {
    output.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
    return true;
  };
  vi.spyOn(process.stdout, "write").mockImplementation(capture);
  vi.spyOn(process.stderr, "write").mockImplementation(capture);
  write(join(repo, "README.md"), "# project\n");
  git(repo, "init");
  git(repo, "checkout", "-b", "trunk");
  git(repo, "add", "README.md");
  git(repo, "commit", "-m", "initial");
  mkdirSync(join(repo, "schedule"), { recursive: true });
  mkdirSync(join(repo, "execution", "exec", "events"), { recursive: true });
  process.env.SPECDOJO_SCHEDULE_PATH = join(repo, "schedule");
  process.env.SPECDOJO_EXECUTION_PATH = join(repo, "execution");
  delete process.env.SPECDOJO_PROJECT;
});

afterEach(() => {
  vi.restoreAllMocks();
  process.chdir(originalCwd);
  process.exitCode = undefined;
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(parent, { recursive: true, force: true });
});

describe("isRunLogPath", () => {
  it.each([
    "execution/runs/register/PJR-AB12/run-1/executor.log",
    "docs/ja/projects/p/execution/runs/schedule/T-1/run-1/executor.attempt-1.log",
    `execution/runs/job/job-a/run-1/${METRICS}`,
    `execution/exec/trials/PJR-AB12/${RUN_ID}/agent-a/executor.log`,
    `execution/exec/trials/PJR-AB12/${RUN_ID}/agent-a/${METRICS}`,
    "execution\\runs\\register\\PJR-AB12\\run-1\\executor.log",
  ])("treats %s as a log", (path) => {
    expect(isRunLogPath(path)).toBe(true);
  });

  it.each([
    "execution/runs/register/PJR-AB12/run-1/evidence.json",
    "execution/runs/register/PJR-AB12/executor.log",
    `execution/exec/trials/PJR-AB12/${RUN_ID}/comparison.json`,
    `docs/notes/${METRICS}`,
    "docs/notes/build.log",
  ])("does not treat %s as a log", (path) => {
    expect(isRunLogPath(path)).toBe(false);
  });
});

describe("isLogOnlyRunDirectory", () => {
  it("is true only for a directory that holds nothing but logs", () => {
    const directory = join(parent, "run");
    expect(isLogOnlyRunDirectory(directory)).toBe(false);
    mkdirSync(directory);
    expect(isLogOnlyRunDirectory(directory)).toBe(false);
    write(join(directory, "executor.log"), "log\n");
    write(join(directory, METRICS), "{}\n");
    expect(isLogOnlyRunDirectory(directory)).toBe(true);
    write(join(directory, "plan.md"), "# Plan\n");
    expect(isLogOnlyRunDirectory(directory)).toBe(false);
  });
});

describe("worktreeStatusPaths", () => {
  it("leaves out untracked run logs only, unless asked for them", () => {
    const run = "execution/runs/register/PJR-AB12/run-1";
    write(join(repo, run, "tracked.log"), "before\n");
    git(repo, "add", "--", `${run}/tracked.log`);
    git(repo, "commit", "-m", "log tracked by an older version");
    write(join(repo, run, "tracked.log"), "after\n");
    write(join(repo, run, "executor.log"), "log\n");
    write(join(repo, run, METRICS), "{}\n");
    write(join(repo, run, "evidence.json"), "{}\n");
    write(join(repo, "docs", "build.log"), "deliverable\n");

    const expected = ["docs/build.log", `${run}/evidence.json`, `${run}/tracked.log`];
    expect(worktreeStatusPaths(repo).sort()).toEqual(expected);
    expect(worktreeStatusPaths(repo, undefined, { includeRunLogs: true }).sort()).toEqual(
      [...expected, `${run}/executor.log`, `${run}/${METRICS}`].sort(),
    );
  });
});

describe.each([
  ["ignored", `*.log\n${METRICS}\n`],
  ["not ignored", ""],
])("commit targets that name run logs (%s)", (_label, ignoreLines) => {
  const run = "execution/runs/register/PJR-AB12/run-1";
  const evidence = `${run}/evidence.json`;
  const log = `${run}/integrate.log`;
  const targets = [evidence, log, `${run}/${METRICS}`];

  beforeEach(() => {
    write(join(repo, ".gitignore"), `execution/exec/.locks/\n${ignoreLines}`);
    git(repo, "add", ".gitignore");
    git(repo, "commit", "-m", "ignore rules");
    for (const path of targets) write(join(repo, path), "{}\n");
  });

  it("stages the other targets", () => {
    stageCommitTargets(repo, targets);
    expect(git(repo, "diff", "--cached", "--name-only")).toBe(evidence);
  });

  it("stages a log that is already tracked", () => {
    git(repo, "add", "--force", "--", log);
    git(repo, "commit", "-m", "log tracked by an older version");
    write(join(repo, log), "after\n");
    stageCommitTargets(repo, [log, `${run}/${METRICS}`]);
    expect(git(repo, "diff", "--cached", "--name-only")).toBe(log);
  });

  it("commits a checkpoint without them", async () => {
    const worktree = await checkpointAndEnsureWorktree({
      context: context(),
      worktreeTaskId: WORKTREE_TASK_ID,
      base: join(parent, "worktrees"),
      checkpointPaths: targets.map((path) => join(repo, path)),
      commitMessage: "prepare",
    });
    expect(git(worktree.path, "log", "-1", "--name-only", "--format=%s")).toBe(
      `prepare\n\n${evidence}`,
    );
    expect(existsSync(join(repo, log))).toBe(true);
  });
});

describe("keepWorktreeRunLogs", () => {
  const run = "execution/runs/register/PJR-AB12/run-1";
  let worktree = "";

  beforeEach(() => {
    worktree = join(parent, "worktree");
    git(repo, "worktree", "add", "-b", "exec/task", worktree);
  });

  const keep = () => keepWorktreeRunLogs({ ...context(), worktreePath: worktree });

  it("copies logs and metrics, also when .gitignore lists them, and nothing else", () => {
    write(join(worktree, ".gitignore"), "*.log\n");
    write(join(worktree, run, "executor.log"), "log\n");
    write(join(worktree, run, METRICS), "{}\n");
    write(join(worktree, run, "evidence.json"), "{}\n");
    write(join(worktree, "docs", "build.log"), "not a run log\n");

    keep();

    expect(readdirSync(join(repo, run)).sort()).toEqual(["executor.log", METRICS]);
    expect(readFileSync(join(repo, run, "executor.log"), "utf8")).toBe("log\n");
    expect(existsSync(join(repo, "docs", "build.log"))).toBe(false);
    expect(output.join("")).toBe("");
  });

  it.each([
    ["adds to a different part of the log", "before the worktree\n", "in the worktree\n", null],
    ["separates parts without a final newline", "before", "after\n", "before\nafter\n"],
    ["keeps a log that already has the content", "a\nb\n", "b\n", "a\nb\n"],
    ["replaces a log that only grew", "a\n", "a\nb\n", "a\nb\n"],
  ])("%s", (_label, target, source, expected) => {
    write(join(repo, run, "integrate.log"), target);
    write(join(worktree, run, "integrate.log"), source);

    keep();
    keep();

    expect(readFileSync(join(repo, run, "integrate.log"), "utf8")).toBe(
      expected ?? `${target}${source}`,
    );
  });

  it("warns and goes on when one log cannot be copied", () => {
    mkdirSync(join(repo, run, "a.log"), { recursive: true });
    write(join(repo, run, "b.log"), "tracked\n");
    git(repo, "add", "--", `${run}/b.log`);
    git(repo, "commit", "-m", "log tracked on the integration target");
    for (const name of ["a.log", "b.log", "c.log"])
      write(join(worktree, run, name), "in the worktree\n");

    expect(keep).not.toThrow();

    const warnings = output.join("");
    expect(warnings).toContain(`Warning: could not keep ${run}/a.log`);
    expect(warnings).toContain(`Warning: could not keep ${run}/b.log`);
    expect(readFileSync(join(repo, run, "b.log"), "utf8")).toBe("tracked\n");
    expect(readFileSync(join(repo, run, "c.log"), "utf8")).toBe("in the worktree\n");
  });

  it("warns when the worktree cannot be read by Git", () => {
    const broken = join(parent, "broken");
    write(join(broken, run, "executor.log"), "log\n");
    write(join(broken, ".git"), "gitdir: /nonexistent\n");

    expect(() => keepWorktreeRunLogs({ ...context(), worktreePath: broken })).not.toThrow();
    expect(output.join("")).toContain("Warning: could not keep the run logs");
  });
});

describe("removing the worktree of a run", () => {
  async function prepareRun() {
    const paths = taskRecordPaths(context().executionPath, TASK_ID);
    const record = (type: "plan" | "result") =>
      [
        "---",
        "specdojo:",
        `  id: ${type}-doc`,
        `  type: exec-${type}`,
        `  task_id: ${TASK_ID}`,
        "  mode: edit",
        `  status: ${type === "plan" ? "doing" : "in_progress"}`,
        "  project_id: prj-0001",
        "  targets:",
        "    - prj-0001:doc-a",
        "---",
        "",
        `# ${type}`,
        "",
      ].join("\n");
    write(
      join(repo, ".specdojo", "doc-index.json"),
      `${JSON.stringify({ version: 1, entries: { "prj-0001:doc-a": "docs/a.md" } })}\n`,
    );
    git(repo, "add", ".specdojo/doc-index.json");
    git(repo, "commit", "-m", "add doc index");
    write(paths.plan, record("plan"));
    write(paths.result, record("result"));
    const worktree = await checkpointAndEnsureWorktree({
      context: context(),
      worktreeTaskId: WORKTREE_TASK_ID,
      base: join(parent, "worktrees"),
      checkpointPaths: [paths.plan, paths.result],
      commitMessage: "prepare",
    });
    const run = dirname(paths.plan).slice(repo.length + 1);
    write(join(worktree.path, "docs", "a.md"), "# deliverable\n");
    write(join(worktree.path, run, "executor.log"), "executor\n");
    write(join(worktree.path, run, METRICS), "{}\n");
    return { worktree, run, releaseRootPaths: [paths.plan, paths.result] };
  }

  function expectKept(run: string): void {
    expect(readFileSync(join(repo, run, "executor.log"), "utf8")).toBe("executor\n");
    expect(readFileSync(join(repo, run, METRICS), "utf8")).toBe("{}\n");
  }

  it("integrates without the logs and leaves them on the integration target", async () => {
    const { worktree, run, releaseRootPaths } = await prepareRun();

    const committed = commitWorktreeChanges({ context: context(), worktree, taskId: TASK_ID });
    expect(committed.targets).toContain("docs/a.md");
    expect(committed.targets.filter(isRunLogPath)).toEqual([]);
    await mergeWorktreeIntoCurrent({
      context: context(),
      worktree,
      taskId: TASK_ID,
      releaseRootPaths,
    });
    removeWorktree({ context: context(), worktree, taskId: TASK_ID, deleteBranch: true });

    expect(existsSync(worktree.path)).toBe(false);
    expect(existsSync(join(repo, "docs", "a.md"))).toBe(true);
    expect(committedLogs()).toEqual([]);
    expectKept(run);
  });

  it("keeps the logs when the worktree is removed by force", async () => {
    const { worktree, run } = await prepareRun();

    removeWorktree({ context: context(), worktree, taskId: TASK_ID, force: true });

    expect(existsSync(worktree.path)).toBe(false);
    expectKept(run);
  });

  it("keeps the logs of a discarded run and leaves them out of its backup branch", async () => {
    const { worktree, run } = await prepareRun();

    discardStaleExecWorktree({ context: context(), worktreeTaskId: WORKTREE_TASK_ID });

    expect(existsSync(worktree.path)).toBe(false);
    expectKept(run);
    const backup = git(
      repo,
      "for-each-ref",
      "--format=%(refname:short)",
      "refs/heads/exec-backup/",
    );
    expect(git(repo, "show", `${backup}:docs/a.md`)).toBe("# deliverable");
    expect(committedLogs(backup)).toEqual([]);
  });
});

describe("removing the worktrees of a trial", () => {
  const comparisonId = "20261230T000000Z-0123abcd";

  function prepareTrials() {
    write(
      join(repo, ".specdojo", "specdojo.config.json"),
      `${JSON.stringify({
        version: 1,
        current_project: "test",
        projects: { test: { schedule_path: "schedule", execution_path: "execution" } },
      })}\n`,
    );
    git(repo, "add", ".specdojo");
    git(repo, "commit", "-m", "config");
    const comparison = buildComparisonRecord({
      comparisonId,
      projectId: "test",
      taskId: TASK_ID,
      createdAt: "2026-12-30T00:00:00.000Z",
      baseCommit: git(repo, "rev-parse", "HEAD"),
      planPath: "plan.md",
      planContent: "plan",
      prompt: "plan",
      agents: ["agent-a", "agent-b"],
      worktreeBase: join(parent, "worktrees"),
    });
    const recordPath = comparisonPath("execution", TASK_ID, comparisonId);
    const logs = comparison.trials.map((trial) => {
      trial.status = "succeeded";
      git(repo, "worktree", "add", "-b", trial.branch, trial.worktree);
      write(join(trial.worktree, "trial.txt"), `${trial.trial_id}\n`);
      const log = join(trialRecordDir(dirname(recordPath), trial.trial_id), "executor.log");
      write(join(trial.worktree, log), `${trial.trial_id}\n`);
      return { log, content: `${trial.trial_id}\n` };
    });
    writeComparison(join(repo, recordPath), comparison);
    process.chdir(repo);
    return { trials: comparison.trials, logs };
  }

  async function runTrial(...args: string[]): Promise<void> {
    delete process.env.SPECDOJO_SCHEDULE_PATH;
    delete process.env.SPECDOJO_EXECUTION_PATH;
    const program = new Command();
    program.exitOverride();
    registerExecCommands(program);
    await program.parseAsync([
      ...["node", "specdojo", "exec", "trial", ...args],
      ...["--project", "test", "--comparison", comparisonId],
    ]);
    expect(process.exitCode ?? 0, output.join("")).toBe(0);
  }

  it("adopts a trial without its logs and keeps the logs of every trial", async () => {
    const { trials, logs } = prepareTrials();

    await runTrial("adopt", "--trial", trials[0]!.trial_id);

    expect(readFileSync(join(repo, "trial.txt"), "utf8")).toBe(`${trials[0]!.trial_id}\n`);
    for (const trial of trials) expect(existsSync(trial.worktree)).toBe(false);
    for (const { log, content } of logs)
      expect(readFileSync(join(repo, log), "utf8")).toBe(content);
    expect(committedLogs()).toEqual([]);
  });

  it("keeps the logs when the comparison is discarded", async () => {
    const { trials, logs } = prepareTrials();

    await runTrial("discard");

    for (const trial of trials) expect(existsSync(trial.worktree)).toBe(false);
    for (const { log, content } of logs)
      expect(readFileSync(join(repo, log), "utf8")).toBe(content);
  });
});

describe("readers of a run whose logs are on another machine", () => {
  it("reads the run without its logs", () => {
    const paths = taskRecordPaths(context().executionPath, TASK_ID, RUN_ID);
    write(paths.plan, `---\nspecdojo:\n  task_id: ${TASK_ID}\n---\n`);
    write(paths.result, `---\nspecdojo:\n  task_id: ${TASK_ID}\n  status: complete\n---\n`);
    write(
      paths.evidence,
      JSON.stringify({
        log_refs: [{ kind: "agent-output-excerpt", path: "execution/missing/executor.log" }],
      }),
    );

    expect(readRunLogs(dirname(paths.plan), repo)).toEqual([]);
    expect(collectExecRecords(join(repo, "execution", "exec"))).toHaveLength(1);
  });

  it("does not take a directory of kept logs for a run to resume", () => {
    const item = join(repo, "execution", "runs", "register", "PJR-AB12");
    write(join(item, RUN_ID, "executor.log"), "kept from a discarded worktree\n");

    const lookup = (executionPath: string) =>
      findResumableRegisterRun({
        repoRoot: repo,
        worktreePath: join(parent, "no-worktree"),
        executionPath,
        taskId: "PJR-AB12",
      });

    // The same answer as for an item that never ran.
    const withLogs = lookup(join(repo, "execution"));
    const withoutRun = lookup(join(repo, "other-execution"));
    expect(withLogs).toEqual(withoutRun);
  });
});
