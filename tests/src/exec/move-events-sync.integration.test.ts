import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import { validateExecEventRecords } from "../../../src/exec/event-records.js";
import { registerExecCommands } from "../../../src/exec/exec.js";
import { pushSyncBranchesForProject } from "../../../src/register/branch-push.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";
import { checkRegisterGuard, mergeRegisterBranch } from "../../../src/shared/register-merge.js";

const PROJECT = "sample";
const DEVELOP = "project/sample/develop";
const EVENTS_BRANCH = "project/sample/sync/exec-events";
const EXECUTION = "docs/sample/execution";
const EVENTS = `${EXECUTION}/exec/events`;
const LEGACY = `${EVENTS}/20261103T134327Z_indie_PJR-CD34_claim_0123abcd.json`;
const MOVED = `${EVENTS}/PJR-CD34/20261103T134327Z-0123abcd.json`;
const ENV_KEYS = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"];
const originalCwd = process.cwd();
const roots: string[] = [];

afterEach(() => {
  process.chdir(originalCwd);
  vi.restoreAllMocks();
  process.exitCode = undefined;
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function temporary(prefix: string): string {
  const directory = mkdtempSync(join(tmpdir(), prefix));
  roots.push(directory);
  return directory;
}

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`git ${args.join(" ")}: ${result.stderr}`);
  return result.stdout.trim();
}

function commit(cwd: string, message: string): void {
  git(cwd, "-c", "commit.gpgsign=false", "commit", "-q", "-m", message);
}

/** A repository with `sync` enabled, one legacy event, and develop and the sync branches published. */
function setupRepository(): string {
  const root = temporary("specdojo-move-events-sync-");
  const write = (path: string, content: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content, "utf8");
  };
  git(root, "init", "-q", "-b", DEVELOP);
  write(
    ".specdojo/specdojo.config.json",
    JSON.stringify({
      version: 1,
      current_project: PROJECT,
      projects: {
        [PROJECT]: {
          base_path: "docs/sample",
          project_register_path: "controls/project-register",
          schedule_path: "schedule",
          execution_path: "execution",
          sync: { enabled: true },
        },
      },
    }),
  );
  write("docs/sample/controls/project-register/.gitkeep", "");
  write(
    LEGACY,
    `${JSON.stringify({ v: 1, ts: "2026-11-03T13:43:27Z", type: "claim", task_id: "PJR-CD34", by: "indie", msg: "claim" }, null, 2)}\n`,
  );
  git(root, "add", ".");
  commit(root, "initial");
  const remote = temporary("specdojo-move-events-sync-remote-");
  git(remote, "init", "-q", "--bare");
  git(root, "remote", "add", "origin", remote);
  git(root, "push", "-q", "origin", DEVELOP);
  for (const kind of ["register", "exec-events"])
    git(root, "push", "-q", "origin", `${DEVELOP}:refs/heads/project/sample/sync/${kind}`);
  return root;
}

function addEventsWorktree(root: string): string {
  const worktree = join(temporary("specdojo-move-events-sync-wt-"), "wt");
  git(root, "fetch", "-q", "origin");
  git(root, "worktree", "add", "-q", "-b", EVENTS_BRANCH, worktree, `origin/${EVENTS_BRANCH}`);
  return worktree;
}

async function moveEvents(cwd: string, ...args: string[]): Promise<string> {
  for (const key of ENV_KEYS) delete process.env[key];
  process.chdir(cwd);
  process.exitCode = undefined;
  let output = "";
  for (const stream of [process.stdout, process.stderr])
    vi.spyOn(stream, "write").mockImplementation((chunk) => {
      output += String(chunk);
      return true;
    });
  const program = new Command();
  program.exitOverride();
  registerExecCommands(program);
  await program.parseAsync([
    "node",
    "specdojo",
    "exec",
    "move-events",
    "--project",
    PROJECT,
    ...args,
  ]);
  vi.restoreAllMocks();
  return output;
}

describe("exec move-events with an exec-events sync branch", () => {
  it("stops without moving anything when the sync branch has no worktree", async () => {
    const root = setupRepository();

    const output = await moveEvents(root);

    expect(process.exitCode).toBe(1);
    expect(output).toContain(
      "Create it with `specdojo register branch-push --project sample --sync exec-events`",
    );
    expect(git(root, "status", "--porcelain", "--untracked-files=all")).toBe("");
    expect(existsSync(join(root, LEGACY))).toBe(true);
  });

  it("moves in the sync worktree, publishes with branch-push and takes the move in with branch-merge", async () => {
    const root = setupRepository();
    const worktree = addEventsWorktree(root);

    // 1. From the integration branch, the dry run changes nothing anywhere.
    const dryRun = await moveEvents(root, "--dry-run");
    expect(process.exitCode).toBeUndefined();
    expect(dryRun).toContain(`move: ${LEGACY} -> ${MOVED}`);
    expect(git(worktree, "status", "--porcelain", "--untracked-files=all")).toBe("");

    // 2. The moves are staged in the sync worktree; the integration branch stays unchanged.
    const output = await moveEvents(root);
    expect(process.exitCode).toBeUndefined();
    expect(output).toContain("exec events: 1 moved and staged");
    expect(output).toContain(
      "publish them with `specdojo register branch-push --project sample --sync exec-events`, then take them in on the integration branch with `specdojo register branch-merge --project sample`",
    );
    expect(git(root, "status", "--porcelain", "--untracked-files=all")).toBe("");
    expect(git(worktree, "diff", "--cached", "--name-status", "-M")).toBe(
      `R100\t${LEGACY}\t${MOVED}`,
    );
    process.chdir(worktree);
    expect(checkRegisterGuard(PROJECT, { kind: "staged" })).toEqual({
      status: "checked",
      violations: [],
    });

    // 3. Commit in the worktree, publish, and take it in on the integration branch.
    commit(worktree, "chore: move exec events");
    process.chdir(root);
    const pushed = await pushSyncBranchesForProject(PROJECT, "Asia/Tokyo", {
      sync: "exec-events",
    });
    expect(pushed.some((outcome) => outcome.wouldStop)).toBe(false);
    expect(mergeRegisterBranch(PROJECT)).toMatchObject({
      status: "checked",
      branches: expect.arrayContaining([
        expect.objectContaining({ source: EVENTS_BRANCH, status: "merged" }),
      ]),
    });
    expect(existsSync(join(root, MOVED))).toBe(true);
    expect(existsSync(join(root, LEGACY))).toBe(false);
    expect(
      validateExecEventRecords({ repoRoot: root, executionPath: join(root, EXECUTION) }),
    ).toEqual([]);

    // 4. Nothing is left to move.
    expect(await moveEvents(root, "--dry-run")).toContain("[dry-run] exec events: 0 to move");
  });

  it("moves in place when run on the sync branch itself", async () => {
    const root = setupRepository();
    const worktree = addEventsWorktree(root);

    const output = await moveEvents(worktree);

    expect(process.exitCode).toBeUndefined();
    expect(output).toContain(`its worktree ${worktree}`);
    expect(git(worktree, "diff", "--cached", "--name-status", "-M")).toBe(
      `R100\t${LEGACY}\t${MOVED}`,
    );
  });
});
