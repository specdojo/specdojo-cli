import * as childProcess from "node:child_process";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  registerGuardedPushCommand,
  registerPushRangeCommand,
  registerWaitChecksCommand,
} from "../../../src/commands/guarded-push.js";
import { runGuardedPush, runPushRange, runWaitChecks } from "../../../src/git/guarded-push.js";
import { AGENT_ROLE_ENV } from "../../../src/shared/agent-role.js";

vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof childProcess>()),
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("push-range input boundary (PJR-VDET)", () => {
  it.each(["executor", "reporter", "", "unknown"])(
    "refuses the agent role %j before any Git process",
    async (role) => {
      vi.stubEnv(AGENT_ROLE_ENV, role);
      const sync = vi.spyOn(childProcess, "spawnSync");
      await expect(runPushRange({ project: "p", cwd: "missing" })).rejects.toThrow(
        "forbidden during executor/reporter",
      );
      expect(sync).not.toHaveBeenCalled();
    },
  );

  it("is a top-level command outside guarded-push, with only the options shown not to push", () => {
    const program = new Command();
    registerPushRangeCommand(program);
    expect(program.commands.map((command) => command.name())).toEqual(["push-range"]);
    // Cover an option added here in guarded-push.integration.test.ts as well.
    expect(program.commands[0]!.options.map((option) => option.long).sort()).toEqual([
      "--branch",
      "--expect",
      "--from",
      "--project",
      "--remote",
      "--repo",
    ]);
  });

  it.each([
    ["--push"],
    ["--no-dry-run"],
    ["--dry-run=false"],
    ["--force"],
    ["--force-with-lease"],
    ["--tags"],
    ["--all"],
    ["--mirror"],
    ["--delete"],
    ["--receive-pack", "program"],
    ["--", "+HEAD:refs/heads/main"],
    ["origin", "HEAD"],
  ])("does not accept arguments that ask for a push %j", async (...args) => {
    const program = new Command();
    program.exitOverride().configureOutput({ writeErr: () => undefined });
    registerPushRangeCommand(program);
    const sync = vi.spyOn(childProcess, "spawnSync");
    await expect(
      program.parseAsync(["push-range", "--project", "p", ...args], { from: "user" }),
    ).rejects.toThrow();
    expect(sync).not.toHaveBeenCalled();
  });
});

describe("guarded-push input boundary", () => {
  it("rejects waiting on a dry run before Git starts", async () => {
    const sync = vi.spyOn(childProcess, "spawnSync");
    await expect(runGuardedPush({ project: "p", dryRun: true, waitChecks: true })).rejects.toThrow(
      "cannot be combined",
    );
    expect(sync).not.toHaveBeenCalled();
  });
  it.each([
    ["--checks-timeout", { checksTimeout: "30m" }],
    ["--checks-start-timeout", { checksStartTimeout: "60" }],
    ["--checks-interval", { checksInterval: "5s", dryRun: true }],
  ])("rejects %s without --wait-checks before Git starts", async (name, options) => {
    const sync = vi.spyOn(childProcess, "spawnSync");
    await expect(runGuardedPush({ project: "p", ...options })).rejects.toThrow(
      `${name} requires --wait-checks`,
    );
    expect(sync).not.toHaveBeenCalled();
  });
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
    // release/* belongs to a declared product repository only (PJR-VKDS).
    "release/1.0",
    "release/",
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
    "release/",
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
    "release/1.0:main",
    "+release/1.0",
    "release/1.*",
    "release/1.0 rc",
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
    "release/0.23.0",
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

describe("wait-checks input boundary", () => {
  it.each(["executor", "reporter", "", "unknown"])(
    "refuses role %j before accessing Git or gh",
    async (role) => {
      vi.stubEnv(AGENT_ROLE_ENV, role);
      const sync = vi.spyOn(childProcess, "spawnSync");
      await expect(
        runWaitChecks({ project: "p", commit: "a".repeat(40), cwd: "missing" }),
      ).rejects.toThrow("forbidden during executor/reporter");
      expect(sync).not.toHaveBeenCalled();
    },
  );
  it("requires an explicit pinned SHA and does not accept push arguments", async () => {
    const program = new Command().exitOverride().configureOutput({ writeErr: () => undefined });
    registerWaitChecksCommand(program);
    expect(program.commands[0]!.helpInformation()).toContain("--commit <sha>");
    await expect(
      program.parseAsync(["wait-checks", "--project", "p", "--force"], { from: "user" }),
    ).rejects.toThrow();
  });
  it.each(["HEAD", "main", "abcdef", "A".repeat(40), "--help"])(
    "rejects commit %s before Git",
    async (commit) => {
      vi.stubEnv(AGENT_ROLE_ENV, undefined);
      const sync = vi.spyOn(childProcess, "spawnSync");
      await expect(runWaitChecks({ project: "p", commit })).rejects.toThrow(
        "full lowercase commit SHA",
      );
      expect(sync).not.toHaveBeenCalled();
    },
  );
});
