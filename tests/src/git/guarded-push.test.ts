import * as childProcess from "node:child_process";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerGuardedPushCommand } from "../../../src/commands/guarded-push.js";
import { runGuardedPush } from "../../../src/git/guarded-push.js";
import { AGENT_ROLE_ENV } from "../../../src/shared/agent-role.js";

vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof childProcess>()),
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("guarded-push input boundary", () => {
  it.each(["executor", "reporter", "", "unknown"])(
    "refuses the agent role %j before any Git process or config access",
    async (role) => {
      vi.stubEnv(AGENT_ROLE_ENV, role);
      const sync = vi.spyOn(childProcess, "spawnSync");
      const spawn = vi.spyOn(childProcess, "spawn");
      await expect(runGuardedPush({ project: "p", cwd: "missing" })).rejects.toThrow(
        "forbidden during executor/reporter",
      );
      expect(sync).not.toHaveBeenCalled();
      expect(spawn).not.toHaveBeenCalled();
    },
  );

  it.each([
    "main",
    "project/q/develop",
    "project/p/register",
    "feature/q/topic",
    "feature/p/",
    "refs/heads/feature/p/topic",
    "refs/tags/v1",
    "+feature/p/topic",
    "feature/p/topic:main",
    "feature/p/*",
    "release/1.0",
    "exec/p-T1",
    "hotfix/urgent",
    "hotfix/",
    "feature/topic",
    "feature/",
    "develop/x",
    // A preview branch belongs to a declared product repository only (PJR-J0WP).
    "site/next",
  ])("refuses branch %s before Git starts", async (branch) => {
    vi.stubEnv(AGENT_ROLE_ENV, undefined);
    const sync = vi.spyOn(childProcess, "spawnSync");
    await expect(runGuardedPush({ project: "p", branch })).rejects.toThrow();
    expect(sync).not.toHaveBeenCalled();
  });

  it.each([
    "main",
    "release/1.0",
    "exec/p-T1",
    "feature/q/topic",
    "feature/",
    "feature/p",
    "feature/p/",
    "hotfix/",
    "develop/x",
    "master",
    "HEAD",
    "refs/heads/site/next",
    "tags/v1",
    "project/p/register",
  ])("refuses branch %s of a product repository before Git starts", async (branch) => {
    vi.stubEnv(AGENT_ROLE_ENV, undefined);
    const sync = vi.spyOn(childProcess, "spawnSync");
    await expect(runGuardedPush({ project: "p", repo: "core", branch })).rejects.toThrow(
      "outside guarded-push scope",
    );
    expect(sync).not.toHaveBeenCalled();
  });

  it.each([
    "feature/topic:main",
    "feature/to*",
    "+feature/topic",
    "feature/a b",
    "site/next:main",
    "+site/next",
    "site/ne?t",
  ])("refuses refspec-like product feature branch %j before Git starts", async (branch) => {
    vi.stubEnv(AGENT_ROLE_ENV, undefined);
    const sync = vi.spyOn(childProcess, "spawnSync");
    await expect(runGuardedPush({ project: "p", repo: "core", branch })).rejects.toThrow();
    expect(sync).not.toHaveBeenCalled();
  });

  it.each([
    "feature/topic",
    "feature/worktree-inherit-npm-link",
    "feature/p/topic",
    "hotfix/urgent",
    // A candidate preview branch; the declared repos[].preview_branch is checked after the config.
    "site/next",
  ])("passes the shape check for product repository branch %s", async (branch) => {
    vi.stubEnv(AGENT_ROLE_ENV, undefined);
    // Stop at the first Git process: reaching it means the shape check accepted the branch.
    const sync = vi.spyOn(childProcess, "spawnSync").mockImplementation(() => {
      throw new Error("git reached");
    });
    await expect(runGuardedPush({ project: "p", repo: "core", branch })).rejects.toThrow(
      "git reached",
    );
    expect(sync).toHaveBeenCalled();
  });

  it("refuses --from without --repo before Git starts", async () => {
    vi.stubEnv(AGENT_ROLE_ENV, undefined);
    const sync = vi.spyOn(childProcess, "spawnSync");
    await expect(runGuardedPush({ project: "p", from: "develop" })).rejects.toThrow(
      "--from requires --repo",
    );
    expect(sync).not.toHaveBeenCalled();
  });

  it.each(["", "-x", "--all", "develop:main", "+develop", "dev*"])(
    "refuses --from %j before Git starts",
    async (from) => {
      vi.stubEnv(AGENT_ROLE_ENV, undefined);
      const sync = vi.spyOn(childProcess, "spawnSync");
      await expect(
        runGuardedPush({ project: "p", repo: "core", branch: "site/next", from }),
      ).rejects.toThrow("Invalid branch");
      expect(sync).not.toHaveBeenCalled();
    },
  );

  it.each(["../core", "-x", "a b", ""])(
    "refuses repository name %j before Git starts",
    async (repo) => {
      vi.stubEnv(AGENT_ROLE_ENV, undefined);
      const sync = vi.spyOn(childProcess, "spawnSync");
      await expect(runGuardedPush({ project: "p", repo })).rejects.toThrow(
        "requires a declared repository name",
      );
      expect(sync).not.toHaveBeenCalled();
    },
  );

  it.each([
    "HEAD",
    "abc1234",
    "--all",
    "a".repeat(39),
    "a".repeat(41),
    "A".repeat(40),
    "g".repeat(40),
    "",
  ])("refuses invalid expected SHA %j before Git starts", async (expected) => {
    vi.stubEnv(AGENT_ROLE_ENV, undefined);
    const sync = vi.spyOn(childProcess, "spawnSync");
    await expect(runGuardedPush({ project: "p", expect: expected })).rejects.toThrow(
      "requires a full lowercase commit SHA",
    );
    expect(sync).not.toHaveBeenCalled();
  });

  it.each([
    ["--force"],
    ["--force-with-lease"],
    ["--tags"],
    ["--all"],
    ["--mirror"],
    ["--delete"],
    ["--receive-pack", "program"],
    ["--", "+HEAD:refs/heads/main"],
    ["origin", "HEAD"],
  ])("does not accept arbitrary Git arguments %j", async (...args) => {
    const program = new Command();
    program.exitOverride().configureOutput({ writeErr: () => undefined });
    registerGuardedPushCommand(program);
    const sync = vi.spyOn(childProcess, "spawnSync");
    await expect(
      program.parseAsync(["guarded-push", "--project", "p", ...args], { from: "user" }),
    ).rejects.toThrow();
    expect(sync).not.toHaveBeenCalled();
  });
});
