import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  agentGitStateViolation,
  captureAgentGitStateSnapshot,
  changedAgentGitStateFields,
  describeAgentGitStateChanges,
} from "../../../src/exec/agent-git-state.js";
import { gitEnvironment } from "../../../src/exec/worktree.js";

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() }).trim();
}

function createRepository(): string {
  const repo = mkdtempSync(join(tmpdir(), "specdojo-agent-git-state-"));
  git(repo, "init");
  writeFileSync(join(repo, "README.md"), "# initial\n", "utf8");
  git(repo, "add", "README.md");
  git(repo, "commit", "-m", "initial");
  return repo;
}

function createLinkedWorktree(repo: string, name: string): string {
  const worktree = `${repo}-${name.replaceAll("/", "-")}-worktree`;
  git(repo, "worktree", "add", "-b", name, worktree);
  return worktree;
}

describe("agent Git state guard", () => {
  it("creates fixture commits without writing identity to local config", () => {
    const repo = createRepository();
    try {
      expect(git(repo, "config", "--local", "--list")).not.toMatch(/user\.(?:name|email)/);
      expect(git(repo, "log", "-1", "--format=%an <%ae>")).toBe(
        "SpecDojo Test <specdojo@example.invalid>",
      );
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("detects a commit created by an agent", () => {
    const repo = createRepository();
    try {
      const before = captureAgentGitStateSnapshot(repo);
      writeFileSync(join(repo, "agent.txt"), "unexpected commit\n", "utf8");
      git(repo, "add", "agent.txt");
      git(repo, "commit", "-m", "agent fixture commit");

      expect(changedAgentGitStateFields(repo, before)).toEqual(["HEAD"]);
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("ignores runner register commits outside the agent worktree", () => {
    const repo = createRepository();
    const worktree = createLinkedWorktree(repo, "exec/pjr-44cw-runner-transition");
    try {
      const before = captureAgentGitStateSnapshot(worktree);

      writeFileSync(join(repo, "register.md"), "start\n", "utf8");
      git(repo, "add", "register.md");
      git(repo, "commit", "-m", "exec(register PJR-EX5E): start");
      writeFileSync(join(repo, "register.md"), "wait\n", "utf8");
      git(repo, "add", "register.md");
      git(repo, "commit", "-m", "exec(register PJR-07M5): wait");
      git(repo, "config", "branch.exec/pjr-44cw-runner-transition.vscode-merge-base", "HEAD~1");

      expect(changedAgentGitStateFields(worktree, before)).toEqual([]);
    } finally {
      rmSync(worktree, { recursive: true, force: true });
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("still detects a commit in the agent worktree while runner commits are present", () => {
    const repo = createRepository();
    const worktree = createLinkedWorktree(repo, "exec/pjr-44cw-agent-change");
    try {
      const before = captureAgentGitStateSnapshot(worktree);

      writeFileSync(join(repo, "register.md"), "start\n", "utf8");
      git(repo, "add", "register.md");
      git(repo, "commit", "-m", "exec(register PJR-EX5E): start");
      writeFileSync(join(worktree, "agent.txt"), "unexpected commit\n", "utf8");
      git(worktree, "add", "agent.txt");
      git(worktree, "commit", "-m", "agent fixture commit");

      expect(changedAgentGitStateFields(worktree, before)).toEqual(["HEAD"]);
    } finally {
      rmSync(worktree, { recursive: true, force: true });
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("detects a core.bare change even when worktree commands become unavailable", () => {
    const repo = createRepository();
    try {
      const before = captureAgentGitStateSnapshot(repo);
      git(repo, "config", "core.bare", "true");

      expect(changedAgentGitStateFields(repo, before)).toContain("local-config");
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });

  // PJR-CEG0: local config は全 worktree で共有するため、並行の作業の変更も agent の前後に現れる。
  describe("local config shared with parallel work", () => {
    function changedAfter(prepare: string[][], change: string[][]): string[] {
      const repo = createRepository();
      try {
        for (const args of prepare) git(repo, ...args);
        const before = captureAgentGitStateSnapshot(repo);
        for (const args of change) git(repo, ...args);
        return changedAgentGitStateFields(repo, before);
      } finally {
        rmSync(repo, { recursive: true, force: true });
      }
    }
    const addOrigin = ["remote", "add", "origin", "https://example.invalid/app.git"];

    it.each<[string, string[][], string[][]]>([
      ["a remote added by the user", [], [addOrigin]],
      [
        "a tracking branch",
        [["branch", "topic"]],
        [
          ["config", "branch.topic.remote", "origin"],
          ["config", "branch.topic.merge", "refs/heads/topic"],
          ["config", "branch.topic.rebase", "true"],
        ],
      ],
      [
        "the deletion of a tracking branch",
        [
          ["branch", "topic"],
          ["branch", "--track", "local-topic", "topic"],
          ["config", "branch.local-topic.pushRemote", "origin"],
        ],
        [["branch", "-D", "local-topic"]],
      ],
    ])("accepts %s", (_name, prepare, change) => {
      expect(changedAfter(prepare, change)).toEqual([]);
    });

    it.each<[string, string[][], string[]]>([
      ["core.hooksPath", [], ["config", "core.hooksPath", "/tmp/hooks"]],
      ["an alias", [], ["config", "alias.st", "!sh"]],
      ["user.name", [], ["config", "user.name", "Agent"]],
      [
        "a URL rewrite",
        [],
        ["config", "url.https://evil.invalid/.insteadOf", "https://example.invalid/"],
      ],
      ["credential.helper", [], ["config", "credential.helper", "!sh"]],
      [
        "the URL of an existing remote",
        [addOrigin],
        ["remote", "set-url", "origin", "https://evil.invalid/app.git"],
      ],
      [
        "a second URL of an existing remote",
        [addOrigin],
        ["config", "--add", "remote.origin.url", "https://evil.invalid/app.git"],
      ],
      [
        "a push URL",
        [addOrigin],
        ["config", "remote.origin.pushurl", "https://evil.invalid/app.git"],
      ],
      ["a command run by fetch", [], ["config", "remote.new.uploadpack", "sh -c id"]],
      ["the removal of a remote", [addOrigin], ["remote", "remove", "origin"]],
      ["a push destination", [["branch", "topic"]], ["config", "branch.topic.pushRemote", "evil"]],
      [
        "the remote of an existing tracking branch",
        [["config", "branch.topic.remote", "origin"]],
        ["config", "branch.topic.remote", "evil"],
      ],
    ])("still stops on %s", (_name, prepare, change) => {
      expect(changedAfter(prepare, [change])).toEqual(["local-config"]);
    });

    it("names only the changes that stop the run", () => {
      const repo = createRepository();
      try {
        const before = captureAgentGitStateSnapshot(repo);
        git(repo, ...addOrigin);
        git(repo, "config", "core.hooksPath", "/tmp/hooks");

        const description = describeAgentGitStateChanges(repo, before, ["local-config"]);

        expect(description).toContain("+ core.hookspath");
        expect(description).not.toContain("remote.origin");
      } finally {
        rmSync(repo, { recursive: true, force: true });
      }
    });
  });

  it("formats a blocking reason with the changed fields", () => {
    expect(agentGitStateViolation(["HEAD", "local-config"])).toContain("fields=HEAD, local-config");
  });
});
