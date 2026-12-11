import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import { writeEventFile } from "../../../src/exec/events.js";
import { ensureExecWorktree } from "../../../src/exec/worktree.js";
import { removeWorktree } from "../../../src/exec/worktree-ops-lifecycle.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { gitEnvironment } from "../../../src/shared/git.js";
import { mergeRegisterBranch } from "../../../src/shared/register-merge.js";
import {
  registerBranchWorktree,
  resolveSyncBranchTarget,
} from "../../../src/shared/register-branch.js";

const PROJECT = "sample";
const DEVELOP = "project/sample/develop";
const REGISTER_BRANCH = "project/sample/sync/register";
const EVENTS_BRANCH = "project/sample/sync/exec-events";
const REGISTER = "docs/sample/controls/project-register";
const LOCAL_CONFIG = ".specdojo/specdojo.local.config.json";
const hookTool = resolve("templates/lefthook/tools/specdojo-pre-commit.mjs");

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`${args.join(" ")}: ${result.stdout}\n${result.stderr}`);
  return result.stdout.trimEnd();
}

function write(path: string, value: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, value);
}

async function register(...args: string[]): Promise<void> {
  const program = new Command().exitOverride();
  registerRegisterCommands(program);
  await program.parseAsync(["register", ...args], { from: "user" });
}

describe("sync_worktree_root moves the dedicated worktrees of the sync branches", () => {
  const originalCwd = process.cwd();
  const sourceRoot = resolve(originalCwd);
  let parent: string;
  let repo: string;
  let syncRoot: string;

  function fixture(withSyncRoot: boolean, run?: { worktree_base: string }): void {
    parent = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-sync-worktree-root-")));
    repo = join(parent, "repo");
    syncRoot = join(parent, "fast");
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
            sync: { enabled: true },
            ...(run ? { run } : {}),
          },
        },
      }),
    );
    cpSync(
      join(sourceRoot, "docs/ja/specdojo/templates"),
      join(repo, "docs/ja/specdojo/templates"),
      { recursive: true },
    );
    write(
      join(repo, ".gitignore"),
      `**/generated/\n**/exec/.locks/\nnode_modules/\n${LOCAL_CONFIG}\n`,
    );
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: initial repository");
    git(repo, "remote", "add", "origin", remote);
    git(repo, "branch", REGISTER_BRANCH);
    git(repo, "branch", EVENTS_BRANCH);
    git(repo, "push", "origin", DEVELOP, REGISTER_BRANCH, EVENTS_BRANCH);
    if (withSyncRoot) setSyncRoot(syncRoot);
    process.chdir(repo);
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
  }

  function setSyncRoot(root: string): void {
    write(join(repo, LOCAL_CONFIG), JSON.stringify({ version: 1, sync_worktree_root: root }));
  }

  afterEach(() => {
    process.chdir(originalCwd);
    if (parent) rmSync(parent, { recursive: true, force: true });
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  async function addItem(id = "PJR-AB12", topic = "first-item"): Promise<void> {
    await register(
      "add",
      "--project",
      PROJECT,
      "--id",
      id,
      "--type",
      "todo",
      "--title",
      topic,
      "--topic",
      topic,
      "--registered",
      "2026-11-23T00:00:00Z",
      "--commit",
    );
  }

  function claim(): void {
    writeEventFile(join(repo, "docs/sample/schedule"), {
      v: 1,
      ts: "2026-11-23T00:00:00Z",
      type: "claim",
      task_id: "T-001",
      by: "agent-1",
      msg: "claim",
    });
  }

  function worktreeOf(kind: "register" | "exec-events"): string {
    return registerBranchWorktree(resolveSyncBranchTarget(PROJECT, kind)!).worktree!;
  }

  function checkoutsOf(branch: string): number {
    return git(repo, "worktree", "list", "--porcelain")
      .split("\n")
      .filter((line) => line === `branch refs/heads/${branch}`).length;
  }

  it("creates both worktrees under the root and keeps the locks in the common directory", async () => {
    fixture(true);
    const commonDir = join(repo, ".git");

    await addItem();
    claim();

    expect(process.exitCode).toBeUndefined();
    for (const kind of ["register", "exec-events"] as const) {
      const worktree = worktreeOf(kind);
      expect(worktree.startsWith(`${syncRoot}/`)).toBe(true);
      expect(worktree).toMatch(new RegExp(`/sync/${kind}/[0-9a-f]{16}/worktree$`, "u"));
      expect(registerBranchWorktree(resolveSyncBranchTarget(PROJECT, kind)!).fallback).toBe(
        worktree,
      );
    }
    expect(existsSync(join(commonDir, "specdojo", "register", "lock"))).toBe(true);
    expect(existsSync(join(commonDir, "specdojo", "sync", "register"))).toBe(true);
    expect(git(repo, "ls-remote", "origin", REGISTER_BRANCH)).not.toBe("");
  });

  it("merges the sync branches into develop and publishes them from the moved worktrees", async () => {
    fixture(true);
    await addItem();
    claim();

    const outcome = mergeRegisterBranch(PROJECT);
    await register("branch-push", "--project", PROJECT);

    expect(outcome.status).toBe("checked");
    expect(outcome.status === "checked" && outcome.branches.map(({ status }) => status)).toEqual([
      "merged",
      "merged",
      // PJR-XZZM: the routine branch does not exist until a routine run or branch-push creates it.
      "absent",
    ]);
    expect(existsSync(join(repo, REGISTER, "events", "pjr-ab12.yaml"))).toBe(true);
    expect(process.exitCode).toBeUndefined();
    const output = vi
      .mocked(process.stdout.write)
      .mock.calls.map(([chunk]) => String(chunk))
      .join("");
    expect(output).toContain(`Worktree: ${worktreeOf("register")}`);
    expect(output).not.toContain("the configured place is");
  });

  it("runs the distributed pre-commit entry with the main working tree's tools", async () => {
    fixture(true);
    const record = join(parent, "hook-cwd.txt");
    write(
      join(repo, "node_modules/markdownlint-cli/markdownlint.js"),
      `require("node:fs").appendFileSync(${JSON.stringify(record)}, "MAIN " + process.cwd() + "\\n");\n`,
    );
    const hook = join(repo, ".git", "hooks", "pre-commit");
    write(
      hook,
      `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(hookTool)} markdownlint README.md\n`,
    );
    chmodSync(hook, 0o755);

    await addItem();

    expect(process.exitCode).toBeUndefined();
    expect(readFileSync(record, "utf8")).toBe(`MAIN ${worktreeOf("register")}\n`);
  });

  it("keeps using an existing worktree and moves after it is removed", async () => {
    fixture(false);
    await addItem();
    const oldWorktree = worktreeOf("register");
    setSyncRoot(syncRoot);

    await addItem("PJR-CD34", "second-item");

    expect(process.exitCode).toBeUndefined();
    expect(worktreeOf("register")).toBe(oldWorktree);
    expect(checkoutsOf(REGISTER_BRANCH)).toBe(1);

    git(repo, "worktree", "remove", oldWorktree);
    await addItem("PJR-EF56", "third-item");

    expect(process.exitCode).toBeUndefined();
    const moved = worktreeOf("register");
    expect(moved.startsWith(`${syncRoot}/`)).toBe(true);
    expect(checkoutsOf(REGISTER_BRANCH)).toBe(1);
    expect(git(repo, "ls-remote", "origin", REGISTER_BRANCH).split("\t")[0]).toBe(
      git(moved, "rev-parse", "HEAD"),
    );
    for (const id of ["ab12", "cd34", "ef56"]) {
      expect(existsSync(join(moved, REGISTER, "events", `pjr-${id}.yaml`))).toBe(true);
    }
  });

  it("names the configured place when branch-push reuses the old worktree", async () => {
    fixture(false);
    await addItem();
    const oldWorktree = worktreeOf("register");
    setSyncRoot(syncRoot);

    await register("branch-push", "--project", PROJECT, "--sync", "register");

    const output = vi
      .mocked(process.stdout.write)
      .mock.calls.map(([chunk]) => String(chunk))
      .join("");
    expect(output).toContain(`Worktree: ${oldWorktree} (the configured place is ${syncRoot}/`);
    expect(output).toContain(`git worktree remove ${oldWorktree}`);
  });

  it("rejects a root inside the main working tree", async () => {
    fixture(false);
    setSyncRoot(join(repo, "tmp", "sync"));
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

    await addItem();

    expect(process.exitCode).toBe(1);
    expect(stderr.mock.calls.map(([chunk]) => String(chunk)).join("")).toContain(
      "must be outside the main working tree",
    );
    expect(existsSync(join(repo, "tmp", "sync"))).toBe(false);
  });

  describe("without sync_worktree_root", () => {
    function legacyWorktree(kind: "register" | "exec-events", branch: string): string {
      const key = createHash("sha256").update(branch).digest("hex").slice(0, 16);
      return join(repo, ".git", "specdojo", "sync", kind, key, "worktree");
    }

    it("creates both worktrees under .sync of the default worktree_base", async () => {
      fixture(false);

      await addItem();
      claim();

      expect(process.exitCode).toBeUndefined();
      for (const kind of ["register", "exec-events"] as const) {
        const worktree = worktreeOf(kind);
        expect(worktree).toMatch(
          new RegExp(
            `^${parent}/worktrees/\\.sync/[0-9a-f]{16}/sync/${kind}/[0-9a-f]{16}/worktree$`,
            "u",
          ),
        );
      }
      expect(existsSync(join(repo, ".git", "specdojo", "register", "lock"))).toBe(true);
    });

    it("follows the project's run.worktree_base", async () => {
      fixture(false, { worktree_base: "../custom-worktrees" });

      await addItem();

      expect(process.exitCode).toBeUndefined();
      expect(worktreeOf("register").startsWith(`${parent}/custom-worktrees/.sync/`)).toBe(true);
    });

    it("keeps using a worktree already checked out under .git", async () => {
      fixture(false);
      const legacy = legacyWorktree("register", REGISTER_BRANCH);
      mkdirSync(dirname(legacy), { recursive: true });
      git(repo, "worktree", "add", legacy, REGISTER_BRANCH);

      await addItem();

      expect(process.exitCode).toBeUndefined();
      expect(worktreeOf("register")).toBe(legacy);
      expect(checkoutsOf(REGISTER_BRANCH)).toBe(1);
      expect(existsSync(join(legacy, REGISTER, "events", "pjr-ab12.yaml"))).toBe(true);
      expect(
        registerBranchWorktree(resolveSyncBranchTarget(PROJECT, "register")!).fallback,
      ).toMatch(new RegExp(`^${parent}/worktrees/\\.sync/`, "u"));
      expect(existsSync(join(parent, "worktrees", ".sync"))).toBe(false);
    });

    it("keeps the sync worktrees when an exec worktree under the same base is removed", async () => {
      fixture(false);
      await addItem();
      claim();
      const syncWorktrees = [worktreeOf("register"), worktreeOf("exec-events")];
      const execWorktree = await ensureExecWorktree({
        repoRoot: repo,
        worktreeBase: join(parent, "worktrees"),
        taskId: "sample:T-001",
        installDependencies: async () => {},
        generateArtifacts: async () => {},
      });

      removeWorktree({
        context: {
          repoRoot: repo,
          schedulePath: join(repo, "docs/sample/schedule"),
          executionPath: join(repo, "docs/sample/execution"),
        },
        worktree: execWorktree,
        taskId: "sample:T-001",
        force: true,
        deleteBranch: true,
      });
      git(repo, "worktree", "prune", "--expire=now");

      expect(existsSync(execWorktree.path)).toBe(false);
      for (const worktree of syncWorktrees) {
        expect(existsSync(join(worktree, ".git"))).toBe(true);
      }
      await addItem("PJR-CD34", "second-item");
      expect(process.exitCode).toBeUndefined();
      expect(worktreeOf("register")).toBe(syncWorktrees[0]);
    });
  });
});
