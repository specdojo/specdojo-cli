import { Command } from "commander";
import { spawnSync } from "node:child_process";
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
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerRoutineCommands, resolveRoutinePaths } from "../../../src/routine/routine.js";
import { gitOutput } from "../../../src/shared/git.js";
import type * as ChildProcessModule from "node:child_process";
import type * as GitModule from "../../../src/shared/git.js";
import type * as SpawnSelfModule from "../../../src/shared/spawn-self.js";

vi.mock("node:child_process", async (original) => ({
  ...(await original<typeof ChildProcessModule>()),
  spawnSync: vi.fn(),
}));
vi.mock("../../../src/shared/spawn-self.js", async (original) => ({
  ...(await original<typeof SpawnSelfModule>()),
  selfRunArgs: (args: string[]) => ["specdojo-test", args],
}));
vi.mock("../../../src/shared/dist-freshness.js", () => ({
  ensureFreshDistBuildForEntry: () => ({ outcome: "fresh" }),
}));
vi.mock("../../../src/shared/git.js", async (original) => ({
  ...(await original<typeof GitModule>()),
  gitOutput: vi.fn(() => ""),
}));

const originalCwd = process.cwd();
const directories: string[] = [];
afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = undefined;
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  for (const directory of directories.splice(0))
    rmSync(directory, { recursive: true, force: true });
});

function fixture(action: string) {
  const root = mkdtempSync(join(tmpdir(), "specdojo-routine-execution-"));
  directories.push(root);
  const repo = join(root, "repo");
  mkdirSync(join(repo, ".specdojo"), { recursive: true });
  mkdirSync(join(repo, "routines"));
  writeFileSync(
    join(repo, ".specdojo/specdojo.config.json"),
    JSON.stringify({
      version: 1,
      current_project: "test",
      projects: {
        test: { routines_path: "routines", execution_path: "execution", jobs_path: "jobs" },
      },
    }),
  );
  writeFileSync(
    join(repo, "routines/rtn-test.yaml"),
    `id: rtn-test\ninterval: 1d\naction:\n${action}\n`,
  );
  vi.stubEnv("XDG_STATE_HOME", join(root, "state"));
  vi.stubEnv("SPECDOJO_PROJECT", "test");
  process.chdir(repo);
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  vi.mocked(spawnSync).mockReturnValue({
    pid: 1,
    output: [],
    signal: null,
    status: 128,
    stdout: "",
    stderr: "",
  });
  const paths = resolveRoutinePaths({ project: "test" });
  return { repo, paths };
}

async function runRoutine() {
  process.exitCode = undefined;
  const program = new Command();
  registerRoutineCommands(program);
  await program.parseAsync([
    "node",
    "specdojo",
    "routine",
    "run",
    "--project",
    "test",
    "--id",
    "rtn-test",
  ]);
}

describe("routine execution persistence", () => {
  it.each([0, 75])(
    "keeps success/skip (%s) and locks outside the document tree",
    async (status) => {
      const { paths } = fixture("  kind: job\n  job: job-empty");
      vi.mocked(spawnSync).mockImplementation((command) => ({
        pid: 1,
        output: [],
        signal: null,
        status: command === "git" ? 128 : status,
        stdout: status === 0 ? "[routine-job] noop state=noop\n" : "",
        stderr: "",
      }));
      await runRoutine();
      const history = JSON.parse(readFileSync(paths.runsPath, "utf8"));
      expect(history.result).toBe(status === 0 ? "success" : "skipped");
      expect(history.job_run_ids).toEqual([]);
      expect(existsSync(paths.lockPath)).toBe(false);
      expect(existsSync(join(paths.routinesPath, ".locks"))).toBe(false);
      expect(existsSync(paths.generatedPath)).toBe(false);
      expect(existsSync(paths.failuresPath)).toBe(false);
      expect(gitOutput).not.toHaveBeenCalled();
    },
  );

  it("records a failure without a job run locally without calling Git and releases its local lock", async () => {
    const { paths } = fixture("  kind: job\n  job: job-missing");
    vi.mocked(spawnSync).mockReturnValue({
      pid: 1,
      output: [],
      signal: null,
      status: 1,
      stdout: "",
      stderr: "Job not found",
    });
    await runRoutine();
    const history = JSON.parse(readFileSync(paths.runsPath, "utf8"));
    expect(history).toMatchObject({ result: "failure", job_run_ids: [], reason: "Job not found" });
    const failuresDir = join(paths.failuresPath, "rtn-test");
    const failures = readdirSync(failuresDir);
    expect(failures).toHaveLength(1);
    expect(JSON.parse(readFileSync(join(failuresDir, failures[0]), "utf8"))).toMatchObject({
      routine_id: "rtn-test",
      result: "failure",
      job_run_ids: [],
      reason: "Job not found",
    });
    expect(gitOutput).not.toHaveBeenCalled();
    expect(existsSync(paths.lockPath)).toBe(false);
    expect(process.exitCode).toBe(1);
  });

  it("retains a preceding worktree job run ID when a later action throws", async () => {
    const { paths } = fixture(
      "  - kind: job\n    job: job-review\n  - kind: job\n    job: job-next",
    );
    let action = 0;
    vi.mocked(spawnSync).mockImplementation((command) => {
      if (command === "git")
        return { pid: 1, output: [], signal: null, status: 128, stdout: "", stderr: "" };
      if (++action === 2) throw new Error("spawn failed");
      return {
        pid: 1,
        output: [],
        signal: null,
        status: 1,
        stdout: "[routine-job] waiting run_id=JBR-review-123 state=failed reason=review failed\n",
        stderr: "",
      };
    });
    await runRoutine();
    expect(JSON.parse(readFileSync(paths.runsPath, "utf8"))).toMatchObject({
      result: "failure",
      job_run_ids: ["JBR-review-123"],
      reason: "review failed; spawn failed",
    });
    expect(existsSync(paths.failuresPath)).toBe(false);
    expect(gitOutput).not.toHaveBeenCalled();
    expect(existsSync(paths.lockPath)).toBe(false);
  });
});

async function runDue() {
  process.exitCode = undefined;
  const program = new Command();
  registerRoutineCommands(program);
  await program.parseAsync(["node", "specdojo", "routine", "run", "--project", "test", "--due"]);
}

function mockJobSpawns(outcomes: Array<{ status: number; stdout: string }>) {
  const calls: string[][] = [];
  vi.mocked(spawnSync).mockImplementation((command, args) => {
    if (command === "git")
      return { pid: 1, output: [], signal: null, status: 128, stdout: "", stderr: "" };
    calls.push([...((args as readonly string[] | undefined) ?? [])]);
    const outcome = outcomes[Math.min(calls.length - 1, outcomes.length - 1)];
    return { pid: 1, output: [], signal: null, stderr: "", ...outcome };
  });
  return calls;
}

function readHistory(runsPath: string): Array<Record<string, unknown>> {
  return readFileSync(runsPath, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

const busy = { status: 75, stdout: "[run] skipped: exec busy\n" };
const noop = { status: 0, stdout: "[routine-job] noop state=noop\n" };

describe("routine busy skip retry", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("re-runs the busy-skipped cron occurrence on the next --due when missed_run is latest", async () => {
    const { repo, paths } = fixture("  kind: job\n  job: job-empty");
    writeFileSync(
      join(repo, "routines/rtn-test.yaml"),
      "id: rtn-test\ntrigger:\n  cron: 0 9 * * *\n  timezone: UTC\npolicy:\n  missed_run: latest\naction:\n  kind: job\n  job: job-empty\n",
    );
    const calls = mockJobSpawns([busy, noop]);
    vi.useFakeTimers({ now: new Date("2026-11-16T09:30:00Z"), toFake: ["Date"] });

    await runDue();
    vi.setSystemTime(new Date("2026-11-16T10:30:00Z"));
    await runDue();
    await runDue();

    expect(calls).toHaveLength(2);
    expect(calls.map((args) => args[args.indexOf("--scheduled-at") + 1])).toEqual([
      "2026-11-16T09:00:00.000Z",
      "2026-11-16T09:00:00.000Z",
    ]);
    expect(readHistory(paths.runsPath)).toMatchObject([
      { result: "skipped", skip_reason: "busy", retry_pending: true },
      { result: "success", scheduled_for: "2026-11-16T09:00:00.000Z" },
    ]);
    const state = JSON.parse(readFileSync(paths.statePath, "utf8"));
    expect(state.routines["rtn-test"]).toMatchObject({
      last_result: "success",
      last_scheduled_for: "2026-11-16T09:00:00.000Z",
    });
    expect(state.routines["rtn-test"].busy_skip_count).toBeUndefined();
    expect(process.exitCode).toBeUndefined();
  });

  it("makes a busy-skipped interval routine due on the next --due", async () => {
    const { paths } = fixture("  kind: job\n  job: job-empty");
    const calls = mockJobSpawns([busy, noop]);

    await runDue();
    await runDue();
    await runDue();

    expect(calls).toHaveLength(2);
    expect(readHistory(paths.runsPath).map((entry) => entry.result)).toEqual([
      "skipped",
      "success",
    ]);
  });

  it("does not re-run an occurrence skipped by the Job precondition", async () => {
    const { paths } = fixture("  kind: job\n  job: job-empty");
    const calls = mockJobSpawns([{ status: 75, stdout: "Job skipped: job-empty (no targets)\n" }]);

    await runDue();
    await runDue();

    expect(calls).toHaveLength(1);
    expect(readHistory(paths.runsPath)).toMatchObject([
      { result: "skipped", skip_reason: "precondition" },
    ]);
    expect(readHistory(paths.runsPath)[0].retry_pending).toBeUndefined();
  });
});
