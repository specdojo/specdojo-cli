import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildDashboardMarkdown,
  collectExecRecords,
  resolveDashboardPaths,
} from "../../../src/dashboard/dashboard.js";
import { latestCondenseResults } from "../../../src/exec/plans-condense-findings.js";
import {
  applyRecordsPrune,
  formatRecordsPrune,
  planRecordsPrune,
  registerExecRecordsCommands,
} from "../../../src/exec/records-prune.js";
import { findResumableRegisterRun } from "../../../src/exec/register-resume.js";
import { acquireExecRunLock, releaseExecRunLock } from "../../../src/exec/run/lock.js";
import { validateRunRecordLayout } from "../../../src/exec/validate-records.js";
import { runWatchScan } from "../../../src/exec/watch-scan.js";
import { gitOutput } from "../../../src/exec/worktree.js";
import { findDocumentEditors } from "../../../src/grade/editor.js";
import { loadRegisterItems, resolveRegisterPaths } from "../../../src/register/register.js";

// 閉じて日数がたった項目の記録だけが追跡から外れ、採点・検査・ダッシュボード・再開・監視が
// 外した後も同じに動くことを確かめる。

const PROJECT = "prj-test";
const NOW = new Date("2026-12-30T00:00:00Z");
const OLD = "2026-12-20T00:00:00Z";
const RECENT = "2026-12-28T00:00:00Z";
const RUN = "20261219T000000Z-0123abcd";
const LATER_RUN = "20261219T100000Z-0123abce";
const originalCwd = process.cwd();
const ENV_KEYS = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"];
const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

let repo = "";
let output: string[] = [];

function write(path: string, content: string): string {
  const absolute = join(repo, path);
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, content, "utf8");
  return path;
}

const git = (...args: string[]): string => gitOutput(repo, args);
const exists = (path: string): boolean => existsSync(join(repo, path));
const tracked = (path: string): string[] => git("ls-files", "--", path).split("\n").filter(Boolean);

function commitAll(): void {
  git("add", "-A");
  git("commit", "-m", "records");
}

function writeConfig(project: Record<string, unknown> = {}): void {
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
          ...project,
        },
      },
    }),
  );
}

function registerItem(id: string, status: string, closedAt?: string): string {
  const slug = `pjr-${id.slice(4).toLowerCase()}-item`;
  return write(
    `register/${slug}.md`,
    [
      "---",
      "specdojo:",
      `  id: ${PROJECT}:${slug}`,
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
    `execution/exec/events/${taskId}/${ts.replace(/[-:]/g, "")}-0123abcd.json`,
    JSON.stringify({ v: 1, ts, type, task_id: taskId, by: "tester", msg: type }),
  );
}

type RunOptions = {
  run?: string;
  stage?: string;
  completedAt?: string;
  changes?: string[];
  result?: string[];
};

/** The four records of one run; returns its directory. */
function run(item: string, options: RunOptions = {}): string {
  const directory = `execution/runs/${item}/${options.run ?? RUN}`;
  const taskId = item.split("/")[1]!;
  const frontmatter = (lines: string[]): string =>
    ["---", "specdojo:", ...lines.map((line) => `  ${line}`), "---", "", "# Record", ""].join("\n");
  write(`${directory}/plan.md`, frontmatter(["type: exec-plan", `task_id: ${taskId}`]));
  write(
    `${directory}/result.md`,
    frontmatter([
      "type: exec-result",
      `task_id: ${taskId}`,
      `project_id: ${PROJECT}`,
      "mode: edit",
      "status: complete",
      `completed_at: "${options.completedAt ?? OLD}"`,
      ...(options.result ?? []),
    ]),
  );
  write(
    `${directory}/evidence.json`,
    JSON.stringify({
      run_id: `${taskId}-${options.run ?? RUN}`,
      stage: {
        role: "executor",
        actor: `writer-of-${taskId}`,
        status: "succeeded",
        completed_at: options.completedAt ?? OLD,
      },
      changes: (options.changes ?? []).map((path) => ({ path, status: "M" })),
    }),
  );
  write(
    `${directory}/pipeline-state.json`,
    JSON.stringify({
      stages: {
        executor: { status: options.stage ?? "succeeded" },
        reporter: { status: "succeeded" },
      },
    }),
  );
  return directory;
}

const closedRun = (id: string, options: RunOptions = {}): string => {
  registerItem(id, "done", OLD);
  return run(`register/${id}`, options);
};

const plan = (olderThanDays = 7) =>
  planRecordsPrune({
    repoRoot: repo,
    projectId: PROJECT,
    schedulePath: join(repo, "schedule"),
    executionPath: join(repo, "execution"),
    olderThanDays,
    now: NOW,
  });

const removed = (): string[] => plan().remove.map(({ origin, item }) => `${origin}/${item}`);
const reasons = (): Record<string, string> =>
  Object.fromEntries(plan().keep.map(({ item, reason }) => [item, reason]));

async function prune(...args: string[]): Promise<string> {
  output = [];
  const program = new Command().exitOverride();
  registerExecRecordsCommands(program.command("exec"));
  await program.parseAsync(["exec", "records", "prune", ...args], { from: "user" });
  return output.join("");
}

beforeEach(() => {
  repo = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-records-prune-")));
  output = [];
  const capture = (chunk: string | Uint8Array): boolean => {
    output.push(String(chunk));
    return true;
  };
  vi.spyOn(process.stdout, "write").mockImplementation(capture);
  vi.spyOn(process.stderr, "write").mockImplementation(capture);
  git("init");
  git("checkout", "-b", "trunk");
  write(".gitignore", "*.log\n.locks/\nignored.txt\n");
  write("docs/guide.md", "# Guide\n");
  mkdirSync(join(repo, "schedule"), { recursive: true });
  writeConfig();
  process.chdir(repo);
  for (const key of ENV_KEYS) delete process.env[key];
});

afterEach(() => {
  vi.restoreAllMocks();
  process.exitCode = undefined;
  process.chdir(originalCwd);
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(repo, { recursive: true, force: true });
  rmSync(`${repo}-worktree`, { recursive: true, force: true });
});

describe("planRecordsPrune", () => {
  it("selects the closed register items and schedule tasks by the given number of days", () => {
    closedRun("PJR-AAAA");
    registerItem("PJR-BBBB", "decided", RECENT);
    run("register/PJR-BBBB");
    scheduleEvent("T-OLD-010", "complete", OLD);
    run("schedule/T-OLD-010");
    scheduleEvent("T-NEW-010", "complete", RECENT);
    run("schedule/T-NEW-010");
    commitAll();

    expect(removed()).toEqual(["register/PJR-AAAA", "schedule/T-OLD-010"]);
    expect(reasons()).toEqual({
      "PJR-BBBB": "closed less than 7 day(s) ago",
      "T-NEW-010": "closed less than 7 day(s) ago",
    });
    expect(plan(1).remove).toHaveLength(4);
    expect(plan(11).remove).toHaveLength(0);
  });

  it("keeps items that are open or whose closing time is unknown", () => {
    registerItem("PJR-AAAA", "waiting");
    registerItem("PJR-BBBB", "deferred", OLD);
    registerItem("PJR-CCCC", "done");
    for (const id of ["PJR-AAAA", "PJR-BBBB", "PJR-CCCC", "PJR-DDDD"]) run(`register/${id}`);
    scheduleEvent("T-RE-010", "complete", OLD);
    scheduleEvent("T-RE-010", "reopen", RECENT);
    run("schedule/T-RE-010");
    run("schedule/T-NONE-010");
    commitAll();

    expect(removed()).toEqual([]);
    expect(reasons()).toEqual({
      "PJR-AAAA": "not closed",
      "PJR-BBBB": "not closed",
      "PJR-CCCC": "no closing time is recorded",
      "PJR-DDDD": "no closing time is recorded",
      "T-RE-010": "not closed",
      "T-NONE-010": "no closing time is recorded",
    });
  });

  it("keeps the schedule tasks when an event cannot be read", () => {
    closedRun("PJR-AAAA");
    scheduleEvent("T-OLD-010", "complete", OLD);
    run("schedule/T-OLD-010");
    write("execution/exec/events/T-BAD-010/20261220T000000Z-0123abcd.json", "{}");
    commitAll();

    expect(removed()).toEqual(["register/PJR-AAAA"]);
    expect(reasons()["T-OLD-010"]).toContain("closing time cannot be read");
  });

  it("keeps a run that can be resumed, but not an earlier stopped attempt", () => {
    closedRun("PJR-AAAA", { stage: "blocked" });
    closedRun("PJR-BBBB", { stage: "failed" });
    run("register/PJR-BBBB", { run: LATER_RUN });
    // A stage that never started: the run stopped between two stages.
    closedRun("PJR-CCCC", { stage: "pending" });
    // The review after the integration has no state of its own.
    closedRun("PJR-DDDD", { stage: "running" });
    rmSync(join(repo, run("register/PJR-DDDD", { run: LATER_RUN }), "pipeline-state.json"));
    commitAll();

    expect(removed()).toEqual(["register/PJR-BBBB"]);
    expect(reasons()).toEqual({
      "PJR-AAAA": "a stopped run can be resumed",
      "PJR-CCCC": "a stopped run can be resumed",
      "PJR-DDDD": "a stopped run can be resumed",
    });
  });

  it("keeps uncommitted and unreadable records and runs whose worktree remains", () => {
    const edited = closedRun("PJR-AAAA");
    const extra = closedRun("PJR-BBBB");
    const ignored = closedRun("PJR-CCCC");
    const missing = closedRun("PJR-DDDD");
    const broken = closedRun("PJR-EEEE");
    closedRun("PJR-FFFF");
    write(`${broken}/evidence.json`, "{");
    commitAll();
    write(`${edited}/result.md`, "changed\n");
    write(`${extra}/evidence.attempt-1.json`, "{}");
    write(`${ignored}/ignored.txt`, "not in the history\n");
    rmSync(join(repo, missing, "plan.md"));
    git("worktree", "add", "-b", `exec/${PROJECT}-PJR-FFFF`, `${repo}-worktree`);

    expect(removed()).toEqual([]);
    expect(reasons()).toEqual({
      "PJR-AAAA": "uncommitted changes",
      "PJR-BBBB": "uncommitted changes",
      "PJR-CCCC": "uncommitted changes",
      "PJR-DDDD": "uncommitted changes",
      "PJR-EEEE": "a record cannot be read",
      "PJR-FFFF": "a worktree remains",
    });
  });

  it("keeps an item whose newer bookkeeping waits on the register sync branch", () => {
    closedRun("PJR-AAAA");
    closedRun("PJR-BBBB");
    writeConfig({ sync: { enabled: true } });
    commitAll();
    git("remote", "add", "origin", "https://example.invalid/repo.git");
    git("checkout", "-b", `project/${PROJECT}/sync/register`);
    registerItem("PJR-AAAA", "open");
    commitAll();
    git("checkout", "trunk");

    expect(removed()).toEqual(["register/PJR-BBBB"]);
    expect(reasons()["PJR-AAAA"]).toBe("newer bookkeeping on a sync branch is not taken in");
  });

  it("keeps the last writer of an existing document and the latest condense result", () => {
    const condense = ["approach: condense", `targets: ["${PROJECT}:note"]`];
    closedRun("PJR-AAAA", { changes: ["docs/guide.md"], completedAt: "2026-12-18T00:00:00Z" });
    closedRun("PJR-BBBB", { changes: ["docs/guide.md"], completedAt: "2026-12-19T00:00:00Z" });
    closedRun("PJR-CCCC", {
      changes: ["docs/gone.md", "src/code.ts", "register/pjr-cccc-item.md"],
    });
    closedRun("PJR-DDDD", { result: condense, completedAt: "2026-12-18T00:00:00Z" });
    closedRun("PJR-EEEE", { result: condense, completedAt: "2026-12-19T00:00:00Z" });
    write("src/code.ts", "export {};\n");
    commitAll();
    const editors = () =>
      findDocumentEditors({
        documentPaths: ["docs/guide.md"],
        executionPath: "execution",
        projectId: PROJECT,
        rootDir: repo,
      });
    const condensed = () => latestCondenseResults(join(repo, "execution"), PROJECT);
    const before = { editors: editors(), condensed: condensed() };
    expect(before.editors.get("docs/guide.md")?.actor).toBe("writer-of-PJR-BBBB");
    expect(before.condensed.size).toBe(1);

    expect(removed()).toEqual(["register/PJR-AAAA", "register/PJR-CCCC", "register/PJR-DDDD"]);
    expect(reasons()).toEqual({
      "PJR-BBBB": "last recorded writer of a document that exists",
      "PJR-EEEE": "latest condense result of a document",
    });
    applyRecordsPrune(repo, plan());
    expect({ editors: editors(), condensed: condensed() }).toEqual(before);
  });

  it("keeps a run that changed a document of a repository that is not here", () => {
    writeConfig({ repos: [{ name: "app", path: "../specdojo-not-cloned" }] });
    closedRun("PJR-AAAA", { changes: ["app:docs/guide.md"] });
    commitAll();

    expect(reasons()).toEqual({ "PJR-AAAA": "changed a repository that is not available here" });
  });
});

describe("exec records prune", () => {
  it("changes nothing with --dry-run and shows the items, files and reasons", async () => {
    const directory = closedRun("PJR-AAAA");
    registerItem("PJR-BBBB", "waiting");
    run("register/PJR-BBBB");
    commitAll();

    const text = await prune("--older-than", "0", "--dry-run");
    expect(text).toContain("1 item(s), 4 file(s) to remove; 1 item(s) kept");
    expect(text).toContain("remove: register/PJR-AAAA (4 file(s))");
    expect(text).toContain("kept: 1 item(s), 4 file(s): not closed\n  register/PJR-BBBB");
    expect(tracked(directory)).toHaveLength(4);
    expect(git("status", "--porcelain")).toBe("");
  });

  it("stages the removal without a commit and leaves the other records and logs", async () => {
    const directory = closedRun("PJR-AAAA");
    const log = write(`${directory}/executor.log`, "log\n");
    const others = [
      write("execution/runs/job/job-a/20261201T000000Z-0123456789ab/plan.md", "plan\n"),
      write(`execution/exec/trials/PJR-AAAA/${RUN}/comparison.json`, "{}"),
      write("execution/grade/results/note.yaml", "a: 1\n"),
    ];
    scheduleEvent("T-OLD-010", "complete", OLD);
    commitAll();
    const head = git("rev-parse", "HEAD");
    const events = tracked("execution/exec/events");

    const text = await prune("--older-than", "0");
    expect(text).toContain("1 item(s), 4 file(s) removed and staged");
    expect(git("rev-parse", "HEAD")).toBe(head);
    expect(tracked("execution/runs/register")).toEqual([]);
    expect(exists(`${directory}/plan.md`)).toBe(false);
    expect(exists(log)).toBe(true);
    expect(others.filter(exists)).toEqual(others);
    expect(tracked("execution/exec/events")).toEqual(events);
    expect(git("show", `HEAD:${directory}/plan.md`)).toContain("task_id: PJR-AAAA");

    // 続けて流しても、外し終えた項目は出ない。
    expect(await prune("--older-than", "0")).toContain("0 item(s), 0 file(s)");
  });

  it("keeps the record check, dashboard, resume and watch working after the removal", async () => {
    const directory = closedRun("PJR-AAAA");
    write(`${directory}/executor.log`, "log\n");
    registerItem("PJR-BBBB", "waiting");
    run("register/PJR-BBBB");
    commitAll();
    await prune("--older-than", "0");
    commitAll();

    const executionPath = join(repo, "execution");
    expect(validateRunRecordLayout({ executionPath, repoRoot: repo })).toEqual([]);
    expect(collectExecRecords(join(executionPath, "exec")).map(({ taskId }) => taskId)).toEqual([
      "PJR-BBBB",
    ]);
    expect(buildDashboardMarkdown(resolveDashboardPaths({ project: PROJECT }))).toContain(
      "PJR-BBBB",
    );
    expect(
      findResumableRegisterRun({
        repoRoot: repo,
        worktreePath: repo,
        executionPath,
        taskId: "PJR-AAAA",
      }).kind,
    ).toBe("not-resumable");
    const paths = resolveRegisterPaths({ project: PROJECT });
    const scan = runWatchScan({
      projectId: PROJECT,
      root: repo,
      executionPath,
      register: {
        items: loadRegisterItems(paths).map(({ item }) => item),
        projectRegisterPath: paths.projectRegisterPath,
      },
      timeZone: "UTC",
      now: NOW,
      staleMs: 0,
      dryRun: true,
      isRunLive: () => false,
    });
    expect(scan.warnings).toEqual([]);
    expect(scan.current.map(({ target }) => target.id)).toEqual(["PJR-BBBB"]);
  });

  it("does not remove anything while an exec run holds the lock", async () => {
    const directory = closedRun("PJR-AAAA");
    commitAll();
    const handle = await acquireExecRunLock(join(repo, "execution"), {
      actor: "tester",
      ifBusy: "fail",
    });
    try {
      expect(await prune("--older-than", "0")).toContain("blocked: an exec run is running");
      expect(process.exitCode).toBe(1);
      expect(tracked(directory)).toHaveLength(4);
      expect(await prune("--older-than", "0", "--dry-run")).toContain("4 file(s) to remove");
    } finally {
      if (handle) releaseExecRunLock(handle);
    }
  });

  it("requires a whole number of days", async () => {
    await expect(prune()).rejects.toThrow("--older-than");
    await expect(prune("--older-than", "1.5")).rejects.toThrow("0 or more");
    await expect(prune("--older-than", "-1")).rejects.toThrow();
  });
});

describe("applyRecordsPrune", () => {
  it("removes nothing when a record changed after the plan was made", () => {
    const first = closedRun("PJR-AAAA");
    const second = closedRun("PJR-BBBB");
    commitAll();
    const planned = plan();
    write(`${second}/result.md`, "changed\n");

    expect(() => applyRecordsPrune(repo, planned)).toThrow();
    expect(exists(`${first}/plan.md`)).toBe(true);
    expect(tracked("execution/runs/register")).toHaveLength(8);
    expect(formatRecordsPrune(planned, true)).toContain("2 item(s), 8 file(s) to remove");
  });
});
