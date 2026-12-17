import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerExecCommands } from "../../../../src/exec/exec.js";
import { runInPlaceMode } from "../../../../src/exec/run/in-place.js";
import {
  EXEC_RUN_LOCK_TOKEN_ENV,
  execLifecyclePoolPath,
  execRunLockPath,
} from "../../../../src/exec/run/lock.js";
import { type RegisterItemSummary } from "../../../../src/exec/register.js";
import type * as RegisterModeModule from "../../../../src/exec/run/register-mode.js";
import { runRegisterMode } from "../../../../src/exec/run/register-mode.js";
import { resumeSingleRegisterItemWorktree } from "../../../../src/exec/run/register-resume.js";
import { runSingleRegisterItemWorktree } from "../../../../src/exec/run/register-worktree.js";
import type * as ScheduleModeModule from "../../../../src/exec/run/schedule-mode.js";
import { runBatchMode, runManualMode } from "../../../../src/exec/run/schedule-mode.js";
import { prepareSingleTask, type PreparedTask } from "../../../../src/exec/run/schedule-prepare.js";
import { runPreparedTaskSafely } from "../../../../src/exec/run/schedule-task.js";
import {
  acquirePoolSlot,
  releaseLock,
  tryAcquireLock,
} from "../../../../src/shared/cross-process-lock.js";
import { AGENT_ROLE_ENV } from "../../../../src/shared/agent-role.js";
import { gitEnvironment } from "../../../../src/shared/git.js";

// PJR-CFND: every exec entry that reads tasks or tickets takes the sync branches in first. The Git
// repositories, the locks and the CLI are real; the modes behind `exec run` are replaced by probes
// that record whether the ticket published by another clone is already in the working tree.
vi.mock(import("../../../../src/exec/run/in-place.js"), async (importOriginal) => ({
  ...(await importOriginal()),
  runInPlaceMode: vi.fn(),
}));
vi.mock(import("../../../../src/exec/run/register-mode.js"), async (importOriginal) => ({
  ...(await importOriginal()),
  runRegisterMode: vi.fn(),
}));
vi.mock(import("../../../../src/exec/run/register-worktree.js"), async (importOriginal) => ({
  ...(await importOriginal()),
  runSingleRegisterItemWorktree: vi.fn(),
}));
vi.mock(import("../../../../src/exec/run/register-resume.js"), async (importOriginal) => ({
  ...(await importOriginal()),
  resumeSingleRegisterItemWorktree: vi.fn(),
}));
vi.mock(import("../../../../src/exec/run/schedule-mode.js"), async (importOriginal) => ({
  ...(await importOriginal()),
  runBatchMode: vi.fn(),
  runManualMode: vi.fn(),
}));
vi.mock(import("../../../../src/exec/run/schedule-prepare.js"), async (importOriginal) => ({
  ...(await importOriginal()),
  prepareSingleTask: vi.fn(),
}));
vi.mock(import("../../../../src/exec/run/schedule-task.js"), async (importOriginal) => ({
  ...(await importOriginal()),
  runPreparedTaskSafely: vi.fn(),
}));
vi.mock(import("../../../../src/exec/run/mode-shared.js"), async (importOriginal) => ({
  ...(await importOriginal()),
  spawnIndexBuild: vi.fn(() => true),
  spawnRefresh: vi.fn(() => true),
  spawnValidate: vi.fn(() => true),
}));

const PROJECT = "sample";
const DEVELOP = "project/sample/develop";
const REGISTER_BRANCH = "project/sample/sync/register";
const EVENTS_BRANCH = "project/sample/sync/exec-events";
const LEGACY_BRANCH = "project/sample/register";
const REGISTER = "docs/sample/controls/project-register";
const BASE_TICKET = `${REGISTER}/pjr-0001-base.md`;
const NEW_TICKET = `${REGISTER}/pjr-ab12-new.md`;
const PLAN = "tmp/plan.md";
const TIMEOUT = { timeout: 60_000 };

const originalCwd = process.cwd();
const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "../../../..");
let parent = "";
let repo = "";
let output: string[] = [];
/** One entry per started mode: whether the new ticket was readable at that point. */
let started: boolean[] = [];

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`${args.join(" ")}: ${result.stdout}\n${result.stderr}`);
  return result.stdout.trimEnd();
}

function write(path: string, value: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, value, "utf8");
}

function ticket(id: string, title: string): string {
  return [
    "---",
    "specdojo:",
    `  id: ${PROJECT}:${id}`,
    "  type: project",
    "  status: draft",
    "  rulebook: specdojo:pjr-rulebook",
    "  item_type: todo",
    "  item_status: open",
    "  priority: medium",
    "  owner: DEV",
    '  registered_at: "2026-12-17T00:00:00Z"',
    "  due_on: null",
    "  block_reason: null",
    "---",
    "",
    `# ${id.slice(0, 8).toUpperCase()} ${title}`,
    "",
    "## 1. 概要",
    "",
    title,
    "",
  ].join("\n");
}

function fixture(sync: Record<string, unknown>): void {
  parent = mkdtempSync(join(tmpdir(), "specdojo-sync-intake-"));
  repo = join(parent, "repo");
  const remote = join(parent, "remote.git");
  mkdirSync(repo);
  git(parent, "init", "--bare", remote);
  git(repo, "init", "-b", DEVELOP);
  write(
    join(repo, ".specdojo/specdojo.config.json"),
    JSON.stringify({
      version: 1,
      current_project: PROJECT,
      projects: {
        [PROJECT]: {
          base_path: "docs/sample",
          project_register_path: "controls/project-register",
          schedule_path: "schedule",
          execution_path: "execution",
          run: { worktree_base: join(parent, "worktrees") },
          ...sync,
        },
      },
    }),
  );
  write(join(repo, ".gitignore"), "**/generated/\n**/exec/.locks/\ntmp/\n");
  write(
    join(repo, "docs/sample/schedule/sch-track-main.yaml"),
    "kind: track\ntrack: main\ntasks: []\n",
  );
  write(join(repo, BASE_TICKET), ticket("pjr-0001-base", "Base"));
  write(join(repo, "product.txt"), "base\n");
  git(repo, "add", ".");
  git(repo, "commit", "-m", "test: initial repository");
  git(repo, "remote", "add", "origin", remote);
  const branches = [REGISTER_BRANCH, EVENTS_BRANCH, LEGACY_BRANCH];
  for (const branch of branches) git(repo, "branch", branch);
  git(repo, "push", "origin", DEVELOP, ...branches);
  process.chdir(repo);
}

/** Another clone publishes a register file on the sync branch. */
function publish(path: string, value: string, branch = REGISTER_BRANCH): void {
  const peer = mkdtempSync(join(parent, "peer-"));
  git(parent, "clone", "--quiet", "--branch", branch, join(parent, "remote.git"), peer);
  write(join(peer, path), value);
  git(peer, "add", "--", path);
  git(peer, "commit", "-m", `docs(register): ${path}`);
  git(peer, "push", "origin", `HEAD:refs/heads/${branch}`);
}

function publishNewTicket(branch?: string): void {
  publish(NEW_TICKET, ticket("pjr-ab12-new", "New"), branch);
}

async function exec(...args: string[]): Promise<number> {
  process.exitCode = undefined;
  const program = new Command().exitOverride();
  registerExecCommands(program);
  await program.parseAsync(["exec", ...args, "--project", PROJECT], { from: "user" });
  return Number(process.exitCode ?? 0);
}

const text = (): string => output.join("");
const head = (): string => git(repo, "rev-parse", "HEAD");

const ENABLED = { sync: { enabled: true } };

type Entry = {
  name: string;
  args: string[];
  /** True once the command went past the intake. */
  ran: () => boolean;
};

const probed = (): boolean => started.length > 0;
const ENTRIES: Entry[] = [
  { name: "run --task (in place)", args: ["run", "--task", "A-1"], ran: probed },
  { name: "run --task --worktree", args: ["run", "--task", "A-1", "--worktree"], ran: probed },
  { name: "run --auto", args: ["run", "--auto"], ran: probed },
  {
    name: "run --auto --loop --parallel",
    args: ["run", "--auto", "--loop", "--parallel", "2"],
    ran: probed,
  },
  {
    name: "run --register --in-place",
    args: ["run", "--register", "PJR-AB12", "--in-place"],
    ran: probed,
  },
  ...[[], ["--parallel", "2"], ["--join"], ["--resume"]].map((extra) => ({
    name: ["run --register --worktree", ...extra].join(" "),
    args: ["run", "--register", "PJR-AB12", "PJR-0001", "--worktree", ...extra],
    ran: probed,
  })),
  { name: "resume", args: ["resume"], ran: () => text().includes("[resume] no resumable tasks") },
  { name: "cycle", args: ["cycle"], ran: () => text().includes("[cycle] step 1/5") },
  {
    name: "plan --register",
    args: ["plan", "--register", "PJR-0001", "--out", PLAN],
    ran: () => existsSync(join(repo, PLAN)),
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  for (const key of [
    "SPECDOJO_PROJECT",
    "SPECDOJO_SCHEDULE_PATH",
    "SPECDOJO_EXECUTION_PATH",
    AGENT_ROLE_ENV,
    EXEC_RUN_LOCK_TOKEN_ENV,
  ]) {
    vi.stubEnv(key, undefined);
  }
  vi.stubEnv("SPECDOJO_PACKAGE_ROOT", packageRoot);
  output = [];
  started = [];
  const capture = (chunk: unknown): boolean => {
    output.push(String(chunk));
    return true;
  };
  vi.spyOn(process.stdout, "write").mockImplementation(capture);
  vi.spyOn(process.stderr, "write").mockImplementation(capture);
  const probe = async (): Promise<void> => {
    started.push(existsSync(join(repo, NEW_TICKET)));
  };
  vi.mocked(runInPlaceMode).mockImplementation(probe);
  vi.mocked(runRegisterMode).mockImplementation(probe);
  vi.mocked(runBatchMode).mockImplementation(probe);
  vi.mocked(runManualMode).mockImplementation(probe);
});

afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = undefined;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  if (parent) rmSync(parent, { recursive: true, force: true });
  parent = "";
});

describe.each(ENTRIES)("sync branch intake before exec $name", TIMEOUT, ({ name, args, ran }) => {
  it("merges the sync branches before reading", async () => {
    fixture(ENABLED);
    publishNewTicket();
    const label = name.split(" ")[0];

    expect(await exec(...args)).toBe(0);

    expect(ran()).toBe(true);
    expect(started.every(Boolean)).toBe(true);
    expect(text()).toContain(`[${label}] merged sync branch ${REGISTER_BRANCH}`);
    expect(existsSync(join(repo, NEW_TICKET))).toBe(true);
    expect(git(repo, "log", "-1", "--format=%s")).toBe(
      `chore(register): merge ${REGISTER_BRANCH} into ${DEVELOP}`,
    );
  });

  it("does nothing without sync", async () => {
    fixture({});
    publishNewTicket();
    const before = head();

    expect(await exec(...args)).toBe(0);

    expect(ran()).toBe(true);
    expect(text()).not.toContain("sync branch");
    expect(head()).toBe(before);
  });

  it("starts nothing when the intake fails", async () => {
    fixture(ENABLED);
    publishNewTicket();
    write(join(repo, BASE_TICKET), "uncommitted edit\n");
    const before = head();

    expect(await exec(...args)).toBe(1);

    expect(ran()).toBe(false);
    expect(text()).toContain("sync branch intake failed");
    expect(text()).toContain(BASE_TICKET);
    expect(text()).toContain(`specdojo register branch-merge --project ${PROJECT}`);
    expect(head()).toBe(before);
    expect(readFileSync(join(repo, BASE_TICKET), "utf8")).toBe("uncommitted edit\n");
    expect(git(repo, "ls-remote", "origin", EVENTS_BRANCH).split("\t")[0]).toBe(
      git(repo, "rev-parse", EVENTS_BRANCH),
    );
  });
});

describe("sync branch intake details", TIMEOUT, () => {
  it.each([
    ["run --auto", ["run", "--auto"]],
    ["run --task", ["run", "--task", "A-1"]],
    ["run --register --in-place", ["run", "--register", "PJR-AB12", "--in-place"]],
    ["run --register --worktree", ["run", "--register", "PJR-AB12", "--worktree"]],
    ["resume", ["resume"]],
    ["cycle", ["cycle"]],
  ])("only prints the planned intake with %s --dry-run", async (_name, args) => {
    fixture(ENABLED);
    publishNewTicket();
    const before = head();

    expect(await exec(...args, "--dry-run")).toBe(0);

    expect(text()).toContain("[dry-run] would merge the sync branches");
    expect(text()).toContain(REGISTER_BRANCH);
    expect(text()).not.toContain("merged sync branch");
    expect(head()).toBe(before);
    expect(existsSync(join(repo, NEW_TICKET))).toBe(false);
  });

  it("supports the legacy register_sync branch", async () => {
    fixture({ register_sync: { enabled: true } });
    publishNewTicket(LEGACY_BRANCH);

    expect(await exec("run", "--auto")).toBe(0);

    expect(started).toEqual([true]);
    expect(text()).toContain(`merged sync branch ${LEGACY_BRANCH}`);
  });

  it("stops before the run when the remote is unreachable", async () => {
    fixture(ENABLED);
    git(repo, "remote", "set-url", "origin", join(parent, "missing.git"));

    expect(await exec("run", "--auto")).toBe(1);

    expect(started).toEqual([]);
    expect(text()).toContain("sync branch intake failed");
  });

  it("aborts a conflicting merge and starts nothing", async () => {
    fixture(ENABLED);
    write(join(repo, BASE_TICKET), "edited on develop\n");
    git(repo, "commit", "-am", "feat: direct edit");
    const before = head();
    publish(BASE_TICKET, "edited on register\n");

    expect(await exec("run", "--task", "A-1")).toBe(1);

    expect(started).toEqual([]);
    expect(text()).toContain("failed and was aborted");
    expect(head()).toBe(before);
    expect(git(repo, "status", "--porcelain")).toBe("");
  });

  it("keeps unrelated uncommitted changes of an in-place run", async () => {
    fixture(ENABLED);
    publishNewTicket();
    write(join(repo, "product.txt"), "work in progress\n");
    write(join(repo, "untracked.txt"), "new\n");

    expect(await exec("run", "--register", "PJR-AB12", "--in-place")).toBe(0);

    expect(started).toEqual([true]);
    expect(readFileSync(join(repo, "product.txt"), "utf8")).toBe("work in progress\n");
    expect(readFileSync(join(repo, "untracked.txt"), "utf8")).toBe("new\n");
  });

  it("reads a ticket that exists only on the sync branch with exec plan", async () => {
    fixture(ENABLED);
    publishNewTicket();

    expect(await exec("plan", "--register", "PJR-AB12", "--out", PLAN)).toBe(0);

    expect(readFileSync(join(repo, PLAN), "utf8")).toContain("PJR-AB12");
  });

  it("waits for the lifecycle lock held by another operation", async () => {
    fixture(ENABLED);
    publishNewTicket();
    const pool = execLifecyclePoolPath(join(repo, "docs/sample/execution"));
    const holder = await acquirePoolSlot(pool, 1, { actor: "other", label: "integration" });
    const before = head();

    const running = exec("run", "--auto");
    await vi.waitFor(() => expect(text()).toContain("Waiting for the register lifecycle lock"), {
      timeout: 20_000,
    });
    expect(head()).toBe(before);
    expect(started).toEqual([]);
    releaseLock(holder);

    expect(await running).toBe(0);
    expect(started).toEqual([true]);
  });

  it.each([
    ["skips the intake of exec plan next to an exclusive run", false, false],
    ["takes the intake of exec plan next to a joinable worktree run", true, true],
  ])("%s", async (_name, shareable, merged) => {
    fixture(ENABLED);
    publishNewTicket();
    const lock = execRunLockPath(join(repo, "docs/sample/execution"));
    mkdirSync(dirname(lock), { recursive: true });
    const holder = tryAcquireLock(lock, { actor: "other-run", shareable })!;
    try {
      expect(await exec("plan", "--register", "PJR-0001", "--out", PLAN)).toBe(0);
    } finally {
      releaseLock(holder);
    }

    expect(existsSync(join(repo, PLAN))).toBe(true);
    expect(existsSync(join(repo, NEW_TICKET))).toBe(merged);
    expect(text().includes("another exec run uses this checkout")).toBe(!merged);
  });

  it("does not move HEAD when an agent runs exec plan", async () => {
    fixture(ENABLED);
    publishNewTicket();
    vi.stubEnv(AGENT_ROLE_ENV, "executor");
    const before = head();

    expect(await exec("plan", "--register", "PJR-0001", "--out", PLAN)).toBe(0);

    expect(head()).toBe(before);
    expect(text()).toContain("an agent must not change its checkout's HEAD");
  });
});

// PJR-Y4QA: the real register mode looks the items up; only the run of each item is replaced.
describe("register worktree run of an item only on the sync branch", TIMEOUT, () => {
  const RUN = ["run", "--register", "PJR-AB12", "--worktree"];
  let items: string[] = [];

  beforeEach(async () => {
    const { runRegisterMode: realRegisterMode } = await vi.importActual<typeof RegisterModeModule>(
      "../../../../src/exec/run/register-mode.js",
    );
    vi.mocked(runRegisterMode).mockImplementation(realRegisterMode);
    items = [];
    const runItem = async (_context: unknown, _opts: unknown, id: string) => {
      items.push(id);
      return {
        id,
        title: id,
        outcome: "success",
        transition: "review",
        commit: "committed",
      } satisfies RegisterItemSummary;
    };
    vi.mocked(runSingleRegisterItemWorktree).mockImplementation(runItem);
    vi.mocked(resumeSingleRegisterItemWorktree).mockImplementation(runItem);
  });

  it.each([
    ["one item", RUN, ["PJR-AB12"]],
    [
      "several items",
      ["run", "--register", "PJR-0001", "PJR-AB12", "--worktree"],
      ["PJR-0001", "PJR-AB12"],
    ],
    [
      "--parallel",
      ["run", "--register", "PJR-0001", "PJR-AB12", "--worktree", "--parallel", "2"],
      ["PJR-0001", "PJR-AB12"],
    ],
    ["--resume", [...RUN, "--resume"], ["PJR-AB12"]],
    [
      "--register-filter",
      ["run", "--register-filter", "--register-statuses", "open", "--worktree"],
      ["PJR-0001", "PJR-AB12"],
    ],
  ])("starts with %s", async (_name, args, expected) => {
    fixture(ENABLED);
    publishNewTicket();

    expect(await exec(...args), text()).toBe(0);

    expect([...items].sort()).toEqual(expected);
  });

  it("starts with the legacy register_sync branch", async () => {
    fixture({ register_sync: { enabled: true } });
    publishNewTicket(LEGACY_BRANCH);

    expect(await exec(...RUN), text()).toBe(0);

    expect(items).toEqual(["PJR-AB12"]);
  });

  it("starts with --join next to a running worktree run", async () => {
    fixture(ENABLED);
    publishNewTicket();
    const lock = execRunLockPath(join(repo, "docs/sample/execution"));
    mkdirSync(dirname(lock), { recursive: true });
    const holder = tryAcquireLock(lock, { actor: "other-run", shareable: true })!;
    try {
      expect(await exec(...RUN, "--join"), text()).toBe(0);
    } finally {
      releaseLock(holder);
    }

    expect(items).toEqual(["PJR-AB12"]);
  });

  it("starts no item when one is missing after the intake too", async () => {
    fixture(ENABLED);
    publishNewTicket();

    expect(await exec("run", "--register", "PJR-AB12", "PJR-ZZ99", "--worktree")).toBe(1);

    expect(items).toEqual([]);
    expect(text()).toContain(`merged sync branch ${REGISTER_BRANCH}`);
    expect(text()).toContain("Register item not found in ");
    expect(text()).toContain(": PJR-ZZ99");
  });

  it("stops at the lookup as before without sync", async () => {
    fixture({});
    publishNewTicket();

    expect(await exec(...RUN)).toBe(1);
    expect(await exec(...RUN, "--dry-run")).toBe(1);

    expect(items).toEqual([]);
    expect(text()).toContain("Register item not found in ");
    expect(text()).not.toContain("sync branch");
  });

  it("tells with --dry-run that the intake brings the item in", async () => {
    fixture(ENABLED);
    publishNewTicket();
    const before = head();

    const args = ["run", "--register", "PJR-AB12", "PJR-0001", "--worktree", "--resume"];
    expect(await exec(...args, "--dry-run"), text()).toBe(0);

    expect(text()).toContain("[dry-run] would merge the sync branches");
    expect(text()).toContain("[dry-run] register item: PJR-AB12 — New  [todo]");
    expect(text()).toContain(`only on the sync branch ${REGISTER_BRANCH}`);
    // The item that is already here is still checked.
    expect(text()).toContain("PJR-0001: not resumable");
    expect(items).toEqual([]);
    expect(head()).toBe(before);
    expect(existsSync(join(repo, NEW_TICKET))).toBe(false);
    expect(git(repo, "status", "--porcelain")).toBe("");
  });

  it("stops with --dry-run when the item is on no branch", async () => {
    fixture(ENABLED);
    publishNewTicket();

    expect(await exec("run", "--register", "PJR-ZZ99", "--worktree", "--dry-run")).toBe(1);

    expect(text()).toContain("Register item not found in ");
    expect(text()).not.toContain("only on the sync branch");
  });

  it("names the cause with --dry-run when the sync branch cannot be read", async () => {
    fixture(ENABLED);
    git(repo, "remote", "set-url", "origin", join(parent, "missing.git"));

    expect(await exec(...RUN, "--dry-run")).toBe(1);

    expect(text()).toContain("Register item not found in the current branch: PJR-AB12");
    expect(text()).toContain(`Could not check the sync branch ${REGISTER_BRANCH}`);
  });
});

describe("sync branch intake between --loop rounds", TIMEOUT, () => {
  const ids = ["A-1", "B-1"];

  async function runLoop(afterFirst: () => void): Promise<string[]> {
    const { runBatchMode: realBatchMode } = await vi.importActual<typeof ScheduleModeModule>(
      "../../../../src/exec/run/schedule-mode.js",
    );
    write(
      join(repo, "docs/sample/execution/generated/ready.json"),
      JSON.stringify({
        schedule_path: "schedule",
        execution_path: "execution",
        generated_dir: "execution/generated",
        ready_count: ids.length,
        default_strategy: "critical-first",
        strategies: {
          "critical-first": { next_task_id: ids[0], ordered_task_ids: ids },
          fifo: { next_task_id: ids[0], ordered_task_ids: ids },
        },
        tasks: ids.map((id) => ({
          id,
          schedule_file: "sch-track-main.yaml",
          fifo_rank: 1,
          critical_first_rank: 1,
        })),
      }),
    );
    const claimed: string[] = [];
    vi.mocked(prepareSingleTask).mockImplementation(async (task) => {
      claimed.push(task.id);
      started.push(existsSync(join(repo, NEW_TICKET)));
      return {
        task,
        actor: "test-agent",
        claimActor: "test-agent",
        agentCandidates: [],
        plan: "plan.md",
        prompt: "test",
        worktree: { path: join(parent, "task"), branch: "exec/test", name: "test", created: false },
      } satisfies PreparedTask;
    });
    vi.mocked(runPreparedTaskSafely).mockImplementation(async (prepared) => {
      if (prepared.task.id === "A-1") afterFirst();
      return { prepared, result: "success" };
    });
    await realBatchMode({ project: PROJECT, auto: true, loop: true, parallel: "1" });
    return claimed;
  }

  it("takes in what was published while the previous round ran", async () => {
    fixture(ENABLED);

    expect(await runLoop(() => publishNewTicket())).toEqual(["A-1", "B-1"]);

    expect(started).toEqual([false, true]);
    expect(process.exitCode).toBeUndefined();
  });

  it("claims nothing more when a later intake fails", async () => {
    fixture(ENABLED);

    const claimed = await runLoop(() => write(join(repo, BASE_TICKET), "uncommitted edit\n"));

    expect(claimed).toEqual(["A-1"]);
    expect(process.exitCode).toBe(1);
    expect(text()).toContain("sync branch intake failed — drain running tasks");
  });

  it("does nothing between rounds without sync", async () => {
    fixture({});
    const before = head();

    expect(await runLoop(() => publishNewTicket())).toEqual(["A-1", "B-1"]);

    expect(started).toEqual([false, false]);
    expect(head()).toBe(before);
  });
});
