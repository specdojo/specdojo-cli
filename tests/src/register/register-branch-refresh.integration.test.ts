import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkRegisterPush } from "../../../src/register/push-check.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { gitEnvironment } from "../../../src/shared/git.js";
import { mergeRegisterBranch } from "../../../src/shared/register-merge.js";
import {
  registerBranchWorktree,
  resolveExecEventsBranchTarget,
} from "../../../src/shared/register-branch.js";

const PROJECT = "sample";
const DEVELOP = "project/sample/develop";
// The exec-events branch keeps the bookkeeping of these tests in execution/exec/events/.
const BRANCH = "project/sample/sync/exec-events";
const SYNC = ["--sync", "exec-events"] as const;
const EVENTS = "docs/sample/execution/exec/events";
const WORKFLOW = ".github/workflows/check.yml";

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`${args.join(" ")}: ${result.stdout}\n${result.stderr}`);
  return result.stdout.trimEnd();
}

function write(path: string, value: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, value, "utf8");
}

function commitFile(cwd: string, path: string, value: string): string {
  write(join(cwd, path), value);
  git(cwd, "add", "--", path);
  git(cwd, "commit", "-m", `test: ${path}`);
  return git(cwd, "rev-parse", "HEAD");
}

describe("register branch-refresh", () => {
  const originalCwd = process.cwd();
  let parent: string;
  let repo: string;
  let remote: string;
  let stdout: string[];
  let stderr: string[];

  function fixture(): void {
    parent = mkdtempSync(join(tmpdir(), "specdojo-register-branch-refresh-"));
    repo = join(parent, "repo");
    remote = join(parent, "remote.git");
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
            sync: { enabled: true },
          },
        },
      }),
    );
    write(join(repo, WORKFLOW), "on: push\n");
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: initial repository");
    git(repo, "remote", "add", "origin", remote);
    git(repo, "push", "origin", DEVELOP);
    process.chdir(repo);
    stdout = [];
    stderr = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      stdout.push(String(chunk));
      return true;
    });
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
      stderr.push(String(chunk));
      return true;
    });
  }

  function registerWorktree(): string {
    const target = resolveExecEventsBranchTarget(PROJECT);
    if (!target) throw new Error("sync must be enabled in the fixture");
    const { worktree } = registerBranchWorktree(target);
    if (!worktree) throw new Error("register worktree must exist");
    return worktree;
  }

  function remoteTip(branch: string = BRANCH): string {
    return git(remote, "rev-parse", `refs/heads/${branch}`);
  }

  async function run(command: string, ...args: string[]): Promise<void> {
    const program = new Command().exitOverride();
    registerRegisterCommands(program);
    await program.parseAsync(["register", command, "--project", PROJECT, ...args], {
      from: "user",
    });
  }

  /** 専用ブランチを作り、exec-events に記帳を 1 つ push し、develop で workflow を変えて push する。 */
  async function divergedBranches(): Promise<{ bookkeeping: string; develop: string }> {
    await run("branch-push");
    const bookkeeping = commitFile(registerWorktree(), `${EVENTS}/2026/a.json`, "{}\n");
    await run("branch-push", ...SYNC);
    const develop = commitFile(repo, WORKFLOW, "on: workflow_dispatch\n");
    git(repo, "push", "origin", DEVELOP);
    return { bookkeeping, develop };
  }

  function check(commit: string, base: string): { scope: string[]; shape: string[] } {
    const result = checkRegisterPush(PROJECT, "Asia/Tokyo", {
      commit,
      base,
      remoteRef: `refs/heads/${BRANCH}`,
    });
    if (result.status !== "checked") throw new Error(`check did not run: ${result.status}`);
    return { scope: result.scopeViolations, shape: result.shapeViolations };
  }

  afterEach(() => {
    process.chdir(originalCwd);
    try {
      process.exitCode = undefined;
      vi.restoreAllMocks();
    } finally {
      if (parent) rmSync(parent, { recursive: true, force: true });
    }
  });

  it("takes the remote develop in with a --no-ff merge and pushes it, keeping the bookkeeping", async () => {
    fixture();
    const { develop } = await divergedBranches();
    const before = remoteTip();

    await run("branch-refresh", ...SYNC);

    expect(stderr.join("")).toBe("");
    expect(process.exitCode).toBeUndefined();
    const tip = remoteTip();
    expect(git(repo, "rev-list", "--parents", "-n", "1", tip).split(" ")).toEqual([
      tip,
      before,
      develop,
    ]);
    expect(git(remote, "show", `${BRANCH}:${WORKFLOW}`)).toBe("on: workflow_dispatch");
    expect(git(remote, "show", `${BRANCH}:${EVENTS}/2026/a.json`)).toBe("{}");
    expect(git(registerWorktree(), "rev-parse", "HEAD")).toBe(tip);
    expect(stdout.join("")).toContain(`Took in origin/${DEVELOP}`);
  });

  it("publishes unpushed bookkeeping before taking develop in", async () => {
    fixture();
    await divergedBranches();
    commitFile(registerWorktree(), `${EVENTS}/2026/local.json`, "{}\n");

    await run("branch-refresh", ...SYNC);

    expect(process.exitCode).toBeUndefined();
    expect(git(remote, "show", `${BRANCH}:${EVENTS}/2026/local.json`)).toBe("{}");
    expect(git(remote, "show", `${BRANCH}:${WORKFLOW}`)).toBe("on: workflow_dispatch");
  });

  it("does nothing when the branch already contains the remote develop", async () => {
    fixture();
    await divergedBranches();
    await run("branch-refresh", ...SYNC);
    const tip = remoteTip();

    await run("branch-refresh", ...SYNC);

    expect(process.exitCode).toBeUndefined();
    expect(remoteTip()).toBe(tip);
    expect(stdout.join("")).toContain("nothing to take in");
  });

  it("shows the intake on --dry-run without changing anything", async () => {
    fixture();
    await divergedBranches();
    const tip = remoteTip();

    await run("branch-refresh", ...SYNC, "--dry-run");

    expect(process.exitCode).toBeUndefined();
    expect(remoteTip()).toBe(tip);
    expect(stdout.join("")).toContain(`Would take in origin/${DEVELOP}`);
  });

  it("stops when the sync branch does not exist yet", async () => {
    fixture();

    await run("branch-refresh", ...SYNC);

    expect(process.exitCode).toBe(1);
    expect(stderr.join("")).toContain("does not exist yet");
    expect(existsSync(join(parent, "remote.git", "refs", "heads", BRANCH))).toBe(false);
  });

  it("passes branch-check for the intake merge and the develop commits it brings", async () => {
    fixture();
    await divergedBranches();
    const before = remoteTip();
    await run("branch-refresh", ...SYNC);

    expect(check(remoteTip(), before)).toEqual({ scope: [], shape: [] });
  });

  it("still stops a commit on the sync branch that changes files outside the bookkeeping", async () => {
    fixture();
    await divergedBranches();
    await run("branch-refresh", ...SYNC);
    const worktree = registerWorktree();
    const before = git(worktree, "rev-parse", "HEAD");
    const direct = commitFile(worktree, WORKFLOW, "on: push\n");

    expect(check(direct, before).scope).toEqual([`${direct.slice(0, 12)}: ${WORKFLOW}`]);
  });

  it("stops a merge whose merged commit is not on the remote develop", async () => {
    fixture();
    await divergedBranches();
    const worktree = registerWorktree();
    const before = git(worktree, "rev-parse", "HEAD");
    git(repo, "checkout", "-b", "feature/local", DEVELOP);
    const local = commitFile(repo, "product.txt", "local\n");
    git(repo, "checkout", DEVELOP);
    git(worktree, "merge", "--no-ff", "--no-edit", local);
    const merge = git(worktree, "rev-parse", "HEAD");

    const actual = check(merge, before).scope;

    expect(actual).toContain(`${merge.slice(0, 12)}: product.txt`);
    expect(actual).toContain(`${local.slice(0, 12)}: product.txt`);
  });

  it("stops an intake merge that changes files outside the bookkeeping beyond develop", async () => {
    fixture();
    await divergedBranches();
    const worktree = registerWorktree();
    const before = git(worktree, "rev-parse", "HEAD");
    git(worktree, "fetch", "origin", DEVELOP);
    git(worktree, "merge", "--no-ff", "--no-commit", "FETCH_HEAD");
    write(join(worktree, "product.txt"), "edited in the merge\n");
    git(worktree, "add", "--", "product.txt");
    git(worktree, "commit", "--no-edit");
    const merge = git(worktree, "rev-parse", "HEAD");

    expect(check(merge, before).scope).toEqual([`${merge.slice(0, 12)}: product.txt`]);
  });

  it("merges back into develop with branch-merge without changes outside the bookkeeping", async () => {
    fixture();
    await divergedBranches();
    await run("branch-refresh", ...SYNC);
    commitFile(registerWorktree(), `${EVENTS}/2026/after.json`, "{}\n");
    await run("branch-push", ...SYNC);
    const developBefore = git(repo, "rev-parse", "HEAD");

    const outcome = mergeRegisterBranch(PROJECT);

    expect(
      outcome.status === "checked" &&
        outcome.branches.find((entry) => entry.source === BRANCH)?.status,
    ).toBe("merged");
    expect(git(repo, "diff", "--name-only", developBefore, "HEAD").split("\n").sort()).toEqual([
      `${EVENTS}/2026/a.json`,
      `${EVENTS}/2026/after.json`,
    ]);
    expect(git(repo, "diff", "--name-only", remoteTip(), "HEAD")).toBe("");
  });
});
