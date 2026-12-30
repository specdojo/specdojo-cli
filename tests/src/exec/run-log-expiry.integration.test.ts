import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { expireRunLogs, expireRunLogsForRun } from "../../../src/exec/run-log-expiry.js";
import { gitOutput } from "../../../src/exec/worktree.js";
import { loadConfig } from "../../../src/shared/specdojo-config.js";

// 項目が閉じて日数がたった run のログと計測だけが消え、ほかの記録は残ることを確かめる。

const PROJECT = "prj-test";
const METRICS = "parent-validation-metrics.jsonl";
const NOW = new Date("2026-12-30T00:00:00Z");
const OLD = "2026-12-20T00:00:00Z";
const RECENT = "2026-12-28T00:00:00Z";
const JOB_RUN = "20261201T000000Z-0123456789ab";
const originalCwd = process.cwd();
const ENV_KEYS = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"];
const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

let repo = "";
let output: string[] = [];

function write(path: string, content = "log\n"): string {
  const absolute = join(repo, path);
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, content, "utf8");
  return path;
}

function git(...args: string[]): void {
  gitOutput(repo, args);
}

function writeConfig(run: Record<string, unknown> = {}): void {
  write(
    ".specdojo/specdojo.config.json",
    JSON.stringify({
      version: 1,
      current_project: PROJECT,
      projects: {
        [PROJECT]: {
          project_register_path: "register",
          schedule_path: "schedule",
          execution_path: "execution",
          run,
        },
      },
    }),
  );
}

function registerItem(id: string, status: string, closedAt?: string): void {
  write(
    `register/pjr-${id.slice(4).toLowerCase()}-item.md`,
    [
      "---",
      "specdojo:",
      `  id: ${PROJECT}:pjr-${id.slice(4).toLowerCase()}-item`,
      "  type: project",
      "  item_type: todo",
      `  item_status: ${status}`,
      ...(closedAt ? [`  completed_at: "${closedAt}"`] : []),
      "---",
      "",
      `# ${id} item`,
      "",
    ].join("\n"),
  );
}

function scheduleEvent(taskId: string, type: string, ts: string): void {
  write(
    `execution/exec/events/${taskId}/${ts.replace(/[-:]/g, "")}-${type}.json`,
    JSON.stringify({ v: 1, ts, type, task_id: taskId, by: "tester", msg: type }),
  );
}

/** Logs of one run directory; returns their paths. */
function runLogs(directory: string): string[] {
  return [write(`${directory}/executor.log`), write(`${directory}/${METRICS}`)];
}

function jobRun(directory: string, state: string, completedAt: string): string {
  return write(
    `${directory}/job-run.json`,
    JSON.stringify({ state, updated_at: completedAt, attempts: [{ completed_at: completedAt }] }),
  );
}

function expire(retentionDays = 7) {
  return expireRunLogs({
    repoRoot: repo,
    projectId: PROJECT,
    schedulePath: join(repo, "schedule"),
    executionPath: join(repo, "execution"),
    retentionDays,
    now: NOW,
  });
}

const exists = (path: string): boolean => existsSync(join(repo, path));

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "specdojo-log-expiry-"));
  output = [];
  const capture = (chunk: string | Uint8Array): boolean => {
    output.push(String(chunk));
    return true;
  };
  vi.spyOn(process.stdout, "write").mockImplementation(capture);
  vi.spyOn(process.stderr, "write").mockImplementation(capture);
  git("init");
  git("checkout", "-b", "trunk");
  write("README.md", "# project\n");
  git("add", "README.md");
  git("commit", "-m", "initial");
  mkdirSync(join(repo, "schedule"), { recursive: true });
  writeConfig();
  process.chdir(repo);
  for (const key of ENV_KEYS) delete process.env[key];
});

afterEach(() => {
  vi.restoreAllMocks();
  process.chdir(originalCwd);
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(repo, { recursive: true, force: true });
  rmSync(`${repo}-worktree`, { recursive: true, force: true });
});

describe("expireRunLogs", () => {
  it("removes only the logs of a register item closed long enough ago", () => {
    registerItem("PJR-AAAA", "done", OLD);
    registerItem("PJR-BBBB", "done", RECENT);
    registerItem("PJR-CCCC", "waiting");
    registerItem("PJR-DDDD", "deferred", OLD);
    const old = "execution/runs/register/PJR-AAAA/run-1";
    const logs = runLogs(old);
    const evidence = write(`${old}/evidence.json`, "{}");
    const kept = ["PJR-BBBB", "PJR-CCCC", "PJR-DDDD", "PJR-EEEE"].flatMap((id) =>
      runLogs(`execution/runs/register/${id}/run-1`),
    );

    expect(expire()).toEqual({ files: 2, runs: 1 });
    expect(logs.filter(exists)).toEqual([]);
    expect(exists(evidence)).toBe(true);
    expect(kept.filter(exists)).toEqual(kept);
  });

  it("keeps tracked files, stopped runs and runs whose worktree remains", () => {
    for (const id of ["PJR-AAAA", "PJR-BBBB", "PJR-CCCC"]) registerItem(id, "done", OLD);
    const [tracked, untracked] = runLogs("execution/runs/register/PJR-AAAA/run-1");
    git("add", "-f", tracked!);
    const stopped = "execution/runs/register/PJR-BBBB/run-1";
    const stoppedLogs = runLogs(stopped);
    write(`${stopped}/pipeline-state.json`, '{"stages":{"executor":{"status":"blocked"}}}');
    const worktreeLogs = runLogs("execution/runs/register/PJR-CCCC/run-1");
    git("worktree", "add", "-b", `exec/${PROJECT}-PJR-CCCC`, `${repo}-worktree`);

    expect(expire()).toEqual({ files: 1, runs: 1 });
    expect(exists(tracked!)).toBe(true);
    expect(exists(untracked!)).toBe(false);
    expect([...stoppedLogs, ...worktreeLogs].filter(exists)).toHaveLength(4);
  });

  it("counts the days of a schedule task from its completion", () => {
    scheduleEvent("T-OLD-010", "claim", "2026-12-01T00:00:00Z");
    scheduleEvent("T-OLD-010", "complete", OLD);
    scheduleEvent("T-NEW-010", "claim", "2026-12-01T00:00:00Z");
    scheduleEvent("T-NEW-010", "complete", RECENT);
    scheduleEvent("T-RE-010", "complete", OLD);
    scheduleEvent("T-RE-010", "reopen", RECENT);
    const old = "execution/runs/schedule/T-OLD-010/run-1";
    const logs = runLogs(old);
    const kept = ["T-NEW-010", "T-RE-010"].flatMap((id) =>
      runLogs(`execution/runs/schedule/${id}/run-1`),
    );

    expect(expire()).toEqual({ files: 2, runs: 1 });
    expect(logs.filter(exists)).toEqual([]);
    // 空になった run のディレクトリは残さない。
    expect(exists(old)).toBe(false);
    expect(kept.filter(exists)).toEqual(kept);
  });

  it("counts the days of a job run from its end and keeps job-run.json", () => {
    const ended = `execution/runs/job/job-a/${JOB_RUN}`;
    const state = jobRun(ended, "succeeded", OLD);
    const logs = [...runLogs(ended), ...runLogs(`${ended}-review`)];
    const running = `execution/runs/job/job-b/${JOB_RUN}`;
    jobRun(running, "running", OLD);
    const recent = `execution/runs/job/job-c/${JOB_RUN}`;
    jobRun(recent, "failed", RECENT);
    const kept = [...runLogs(running), ...runLogs(recent)];

    expect(expire()).toEqual({ files: 4, runs: 2 });
    expect(logs.filter(exists)).toEqual([]);
    expect(exists(state)).toBe(true);
    expect(kept.filter(exists)).toEqual(kept);
  });

  it("removes the trial logs of a closed item", () => {
    registerItem("PJR-AAAA", "done", OLD);
    const pair = "execution/exec/trials/PJR-AAAA/20261201T000000Z-0123abcd/agent-a";
    const logs = runLogs(pair);

    expect(expire()).toEqual({ files: 2, runs: 1 });
    expect(logs.filter(exists)).toEqual([]);
  });
});

describe("expireRunLogsForRun", () => {
  const directory = "execution/runs/register/PJR-AAAA/run-1";

  beforeEach(() => {
    registerItem("PJR-AAAA", "done", "2000-01-01T00:00:00Z");
    runLogs(directory);
  });

  it("uses 7 days by default and reports the number of removed files", () => {
    expireRunLogsForRun({});
    expect(exists(`${directory}/executor.log`)).toBe(false);
    expect(output.join("")).toContain("removed 2 expired log file(s) of 1 run(s)");
  });

  it("keeps the logs when log_retention_days is false", () => {
    writeConfig({ log_retention_days: false });
    expireRunLogsForRun({});
    expect(exists(`${directory}/executor.log`)).toBe(true);
    expect(output.join("")).toBe("");
  });

  it("uses the configured number of days", () => {
    writeConfig({ log_retention_days: 100_000 });
    expireRunLogsForRun({});
    expect(exists(`${directory}/executor.log`)).toBe(true);
  });

  it.each([-1, 1.5, "7", true])("rejects log_retention_days %j", (value) => {
    writeConfig({ log_retention_days: value });
    expect(() => loadConfig(repo)).toThrow("run.log_retention_days");
  });
});
