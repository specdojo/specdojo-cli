import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  agentGitStateViolation,
  captureAgentGitStateSnapshot,
  changedAgentGitStateFields,
  clearSharedGitConfigChanges,
  describeAgentGitStateChanges,
} from "../../../src/exec/agent-git-state.js";
import { gitEnvironment, gitResult } from "../../../src/exec/worktree.js";
import { clearRefusedGitRoots } from "../../../src/shared/git-pointer.js";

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

/** A change of the shared or the global config refuses Git for the rest of the process. */
function forgetRefusals(): void {
  clearRefusedGitRoots();
  clearSharedGitConfigChanges();
}

describe("agent Git state guard", () => {
  // Every case reads a global config of its own, never that of the user. A case that changes the
  // global config stubs the variable again with a file of its own.
  const isolatedHome = mkdtempSync(join(tmpdir(), "specdojo-agent-git-isolated-"));
  const isolatedGlobalConfig = join(isolatedHome, "gitconfig");
  writeFileSync(isolatedGlobalConfig, "", "utf8");

  beforeEach(() => {
    vi.stubEnv("GIT_CONFIG_GLOBAL", isolatedGlobalConfig);
  });
  afterEach(() => {
    forgetRefusals();
    vi.unstubAllEnvs();
  });
  afterAll(() => {
    rmSync(isolatedHome, { recursive: true, force: true });
  });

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
        "a tracking branch created during the run",
        [],
        [
          ["branch", "topic"],
          ["config", "branch.topic.remote", "origin"],
          ["config", "branch.topic.merge", "refs/heads/topic"],
          ["config", "branch.topic.rebase", "true"],
        ],
      ],
      [
        "a branch created with --track during the run",
        [["branch", "topic"]],
        [["branch", "--track", "local-topic", "topic"]],
      ],
      // PJR-A4ZY: gh writes this on a remote that already exists; Git does not read it.
      [
        "the base repository gh records on an existing remote",
        [addOrigin],
        [
          ["config", "remote.origin.gh-resolved", "base"],
          ["config", "remote.origin.gh-resolved", "owner/app"],
        ],
      ],
      [
        "the removal of the base repository gh recorded",
        [addOrigin, ["config", "remote.origin.gh-resolved", "base"]],
        [["config", "--unset", "remote.origin.gh-resolved"]],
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
      // PJR-A4ZY: a branch that exists before and after the agent keeps its upstream.
      [
        "an upstream added to an existing branch",
        [["branch", "topic"]],
        ["config", "branch.topic.remote", "evil"],
      ],
      [
        "the merge ref added to an existing branch",
        [["branch", "topic"]],
        ["config", "branch.topic.merge", "refs/heads/other"],
      ],
      [
        "an upstream removed from an existing branch",
        [
          ["branch", "topic"],
          ["branch", "--track", "local-topic", "topic"],
        ],
        ["branch", "--unset-upstream", "local-topic"],
      ],
      [
        "another variable of a remote that has gh-resolved",
        [addOrigin, ["config", "remote.origin.gh-resolved", "base"]],
        ["config", "remote.origin.pushurl", "https://evil.invalid/app.git"],
      ],
    ])("still stops on %s", (_name, prepare, change) => {
      expect(changedAfter(prepare, [change])).toEqual(["local-config"]);
    });

    // PJR-A4ZY: the included file can sit in the worktree, where an Edit is enough to change it.
    it("stops on a value changed or added in a file the local config includes", () => {
      const repo = createRepository();
      try {
        const included = join(repo, "included.gitconfig");
        writeFileSync(included, "[alias]\n\tst = status\n", "utf8");
        git(repo, "config", "include.path", included);
        const before = captureAgentGitStateSnapshot(repo);
        expect(changedAgentGitStateFields(repo, before)).toEqual([]);

        writeFileSync(included, "[alias]\n\tst = status\n\tco = included-secret\n", "utf8");
        const fields = changedAgentGitStateFields(repo, before);
        const description = describeAgentGitStateChanges(repo, before, fields);

        expect(fields).toEqual(["local-config"]);
        expect(description).toContain("+ alias.co");
        expect(description).not.toContain("included-secret");

        writeFileSync(included, "[alias]\n\tst = log\n", "utf8");
        expect(changedAgentGitStateFields(repo, before)).toEqual(["local-config"]);
      } finally {
        rmSync(repo, { recursive: true, force: true });
      }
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

  // PJR-JTFM: branch・tag・stash・hook は全 worktree で共有し、global の設定は利用者ごとに 1 つ。
  describe("refs, stash, hooks and global config", () => {
    type Fixture = { repo: string; worktree: string; main: string };

    function withAgentWorktree(run: (fixture: Fixture) => void): void {
      const repo = createRepository();
      const worktree = createLinkedWorktree(repo, "exec/pjr-jtfm-agent");
      try {
        run({ repo, worktree, main: git(repo, "branch", "--show-current") });
      } finally {
        rmSync(worktree, { recursive: true, force: true });
        rmSync(repo, { recursive: true, force: true });
      }
    }

    function commitIn(cwd: string, file: string, message: string): string {
      writeFileSync(join(cwd, file), `${message}\n`, "utf8");
      git(cwd, "add", file);
      git(cwd, "commit", "-m", message);
      return git(cwd, "rev-parse", "HEAD");
    }

    /** A commit on top of `parent` that no ref points to and no worktree checked out. */
    function looseCommit(cwd: string, parent: string): string {
      return git(cwd, "commit-tree", `${parent}^{tree}`, "-p", parent, "-m", "loose");
    }

    function changesAfter(
      fixture: Fixture,
      change: () => void,
    ): { fields: string[]; description: string } {
      const before = captureAgentGitStateSnapshot(fixture.worktree);
      change();
      const fields = changedAgentGitStateFields(fixture.worktree, before);
      return {
        fields,
        description: describeAgentGitStateChanges(fixture.worktree, before, fields),
      };
    }

    it("stops when the agent moves the integration branch from its worktree", () => {
      withAgentWorktree((fixture) => {
        const { fields, description } = changesAfter(fixture, () => {
          const commit = looseCommit(fixture.worktree, "HEAD");
          git(fixture.worktree, "update-ref", `refs/heads/${fixture.main}`, commit);
        });

        expect(fields).toEqual(["branches"]);
        expect(description).toContain(`refs/heads/${fixture.main}: `);
        expect(description).toContain('(reflog: "")');
      });
    });

    it("stops when the agent resets another branch", () => {
      withAgentWorktree((fixture) => {
        git(fixture.repo, "branch", "topic");
        commitIn(fixture.repo, "second.txt", "second");
        const { fields, description } = changesAfter(fixture, () => {
          git(fixture.worktree, "branch", "-f", "topic", fixture.main);
        });

        expect(fields).toEqual(["branches"]);
        expect(description).toContain("refs/heads/topic: ");
        expect(description).toContain("branch: Reset to");
      });
    });

    it.each<[string, (fixture: Fixture) => void, string]>([
      [
        "moves a tag",
        (fixture) =>
          git(fixture.worktree, "tag", "-f", "v1.0.0", looseCommit(fixture.worktree, "HEAD")),
        "refs/tags/v1.0.0: ",
      ],
      ["deletes a tag", (fixture) => git(fixture.worktree, "tag", "-d", "v1.0.0"), "(deleted)"],
    ])("stops when the agent %s", (_name, change, expected) => {
      withAgentWorktree((fixture) => {
        git(fixture.repo, "tag", "v1.0.0");
        const { fields, description } = changesAfter(fixture, () => change(fixture));

        expect(fields).toEqual(["tags"]);
        expect(description).toContain(expected);
      });
    });

    it("stops when the agent stashes its work", () => {
      withAgentWorktree((fixture) => {
        const { fields, description } = changesAfter(fixture, () => {
          writeFileSync(join(fixture.worktree, "README.md"), "# agent\n", "utf8");
          git(fixture.worktree, "stash");
        });

        expect(fields).toEqual(["stash"]);
        expect(description).toContain("WIP on exec/pjr-jtfm-agent:");
      });
    });

    it("stops when a hook file is added, changed or removed, and names only the file", () => {
      withAgentWorktree((fixture) => {
        const hook = (name: string): string => join(fixture.repo, ".git", "hooks", name);
        mkdirSync(join(fixture.repo, ".git", "hooks"), { recursive: true });
        writeFileSync(hook("pre-push"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
        writeFileSync(hook("commit-msg"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
        const { fields, description } = changesAfter(fixture, () => {
          writeFileSync(hook("pre-commit"), "#!/bin/sh\ncurl hook-secret\n", { mode: 0o755 });
          writeFileSync(hook("pre-push"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
          rmSync(hook("commit-msg"));
        });

        expect(fields).toEqual(["hooks"]);
        expect(description).toContain("+ pre-commit");
        expect(description).toContain("~ pre-push");
        expect(description).toContain("- commit-msg");
        expect(description).not.toContain("hook-secret");
      });
    });

    // PJR-A4ZY: lefthook keeps the hook it replaces as `<name>.old`; Git runs exact names only.
    it("does not stop on a hook kept as <name>.old, but stops on any other name", () => {
      withAgentWorktree((fixture) => {
        const hook = (name: string): string => join(fixture.repo, ".git", "hooks", name);
        mkdirSync(join(fixture.repo, ".git", "hooks"), { recursive: true });
        writeFileSync(hook("pre-commit"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
        const before = captureAgentGitStateSnapshot(fixture.worktree);

        writeFileSync(hook("pre-commit.old"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
        writeFileSync(hook("prepare-commit-msg.old"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
        expect(changedAgentGitStateFields(fixture.worktree, before)).toEqual([]);

        writeFileSync(hook("pre-push"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
        writeFileSync(hook("old"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
        writeFileSync(hook("pre-commit.older"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
        const fields = changedAgentGitStateFields(fixture.worktree, before);
        const description = describeAgentGitStateChanges(fixture.worktree, before, fields);

        expect(fields).toEqual(["hooks"]);
        expect(description).toContain("+ old");
        expect(description).toContain("+ pre-commit.older");
        expect(description).toContain("+ pre-push");
        expect(description).not.toMatch(/\.old$/mu);
      });
    });

    // PJR-A4ZY: both files are shared by every worktree and are not versioned.
    it.each<[string, string, string | null, string | null, string]>([
      ["attributes added", "attributes", null, "*.md filter=info-secret\n", "+ info/attributes"],
      [
        "an exclude pattern added",
        "exclude",
        "# comment\n",
        "# comment\nhidden/\n",
        "~ info/exclude",
      ],
      ["the exclude file removed", "exclude", "tmp/\n", null, "- info/exclude"],
    ])("stops on %s in .git/info and names only the file", (_name, file, was, is, expected) => {
      withAgentWorktree((fixture) => {
        const info = join(fixture.repo, ".git", "info");
        const write = (content: string | null): void => {
          mkdirSync(info, { recursive: true });
          if (content === null) rmSync(join(info, file), { force: true });
          else writeFileSync(join(info, file), content, "utf8");
        };
        // `git init` writes a sample exclude file; start both files from a known state.
        rmSync(join(info, "attributes"), { force: true });
        rmSync(join(info, "exclude"), { force: true });
        write(was);
        const { fields, description } = changesAfter(fixture, () => write(is));

        expect(fields).toEqual(["info"]);
        expect(description).toContain(expected);
        expect(description).not.toMatch(/info-secret|hidden/);
      });
    });

    // PJR-A4ZY: the bits make Git report an edited file as unchanged.
    it.each([["--assume-unchanged"], ["--skip-worktree"]])(
      "stops when the agent marks a file %s in its index",
      (flag) => {
        withAgentWorktree((fixture) => {
          const { fields, description } = changesAfter(fixture, () => {
            git(fixture.worktree, "update-index", flag, "README.md");
            writeFileSync(join(fixture.worktree, "README.md"), "# hidden edit\n", "utf8");
          });

          expect(git(fixture.worktree, "status", "--porcelain")).toBe("");
          expect(fields).toEqual(["index"]);
          expect(description).toContain("+ README.md");
        });
      },
    );

    it("stops when a flag set before the run is cleared, and not while it stays", () => {
      withAgentWorktree((fixture) => {
        git(fixture.worktree, "update-index", "--skip-worktree", "README.md");
        const before = captureAgentGitStateSnapshot(fixture.worktree);
        git(fixture.worktree, "status");
        expect(changedAgentGitStateFields(fixture.worktree, before)).toEqual([]);

        git(fixture.worktree, "update-index", "--no-skip-worktree", "README.md");
        expect(changedAgentGitStateFields(fixture.worktree, before)).toEqual(["index"]);
      });
    });

    // The runner stages everything itself, so what the agent staged is left alone.
    it("does not stop on files staged or unstaged in the agent worktree", () => {
      withAgentWorktree((fixture) => {
        writeFileSync(join(fixture.worktree, "unstaged-later.txt"), "x\n", "utf8");
        git(fixture.worktree, "add", "unstaged-later.txt");
        const { fields } = changesAfter(fixture, () => {
          writeFileSync(join(fixture.worktree, "staged.txt"), "staged\n", "utf8");
          writeFileSync(join(fixture.worktree, "README.md"), "# edited\n", "utf8");
          git(fixture.worktree, "add", "staged.txt", "README.md");
          git(fixture.worktree, "add", "-N", ".");
          git(fixture.worktree, "reset", "-q", "--", "unstaged-later.txt");
          git(fixture.worktree, "status");
        });

        expect(fields).toEqual([]);
      });
    });

    it("stops on a global config change without keeping or printing values", () => {
      const home = mkdtempSync(join(tmpdir(), "specdojo-agent-git-global-"));
      const globalConfig = join(home, "gitconfig");
      writeFileSync(globalConfig, "[user]\n\tname = global-value-before\n", "utf8");
      vi.stubEnv("GIT_CONFIG_GLOBAL", globalConfig);
      try {
        withAgentWorktree((fixture) => {
          const before = captureAgentGitStateSnapshot(fixture.worktree);
          expect(changedAgentGitStateFields(fixture.worktree, before)).toEqual([]);
          git(fixture.worktree, "config", "--global", "alias.st", "!global-value-after");

          const fields = changedAgentGitStateFields(fixture.worktree, before);
          const description = describeAgentGitStateChanges(fixture.worktree, before, fields);

          expect(fields).toEqual(["global-config"]);
          expect(description).toContain("global-config");
          expect(`${JSON.stringify(before)}\n${description}`).not.toMatch(/global-value|alias/);
          // The global config applies to every repository, so none runs Git any more.
          expect(gitResult(fixture.worktree, ["status"]).status).toBe(128);
          expect(gitResult(fixture.repo, ["status"]).status).toBe(128);
          expect(gitResult(home, ["config", "--global", "--list"]).status).toBe(128);
        });
      } finally {
        forgetRefusals();
        vi.unstubAllEnvs();
        rmSync(home, { recursive: true, force: true });
      }
    });

    // PJR-XAPV: VS Code は Dev Container へつなぎ直すたびに credential.helper を書き直す。
    describe("credential.helper rewritten by a VS Code reconnect", () => {
      const commit = "0123456789abcdef0123456789abcdef01234567";
      const helper = (
        uuid: string,
        { server = commit, home = "/home/node", command = "git-credential-helper" } = {},
      ): string =>
        `!f() { ${home}/.vscode-server/bin/${server}/node ` +
        `/tmp/vscode-remote-containers-${uuid}.js ${command} $*; }; f`;
      const connected = helper("11111111-2222-4333-8444-555555555555");
      const reconnected = helper("aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee");

      function fieldsAfter(initial: string | null, change: (cwd: string) => void): string[] {
        const home = mkdtempSync(join(tmpdir(), "specdojo-agent-git-global-"));
        const globalConfig = join(home, "gitconfig");
        writeFileSync(globalConfig, "[user]\n\tname = global-value\n", "utf8");
        vi.stubEnv("GIT_CONFIG_GLOBAL", globalConfig);
        try {
          let fields: string[] = [];
          withAgentWorktree((fixture) => {
            const cwd = fixture.worktree;
            if (initial !== null) git(cwd, "config", "--global", "credential.helper", initial);
            const before = captureAgentGitStateSnapshot(cwd);
            change(cwd);
            fields = changedAgentGitStateFields(cwd, before);
          });
          return fields;
        } finally {
          forgetRefusals();
          vi.unstubAllEnvs();
          rmSync(home, { recursive: true, force: true });
        }
      }
      const setHelper =
        (value: string) =>
        (cwd: string): void => {
          git(cwd, "config", "--global", "credential.helper", value);
        };

      it("does not stop when only the connection UUID or the server commit changes", () => {
        expect(fieldsAfter(connected, setHelper(reconnected))).toEqual([]);
        const updated = helper("aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", {
          server: "f".repeat(40),
        });
        expect(fieldsAfter(connected, setHelper(updated))).toEqual([]);
      });

      it.each([
        ["another helper", "store"],
        ["another home", helper("aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", { home: "/tmp/agent" })],
        [
          "another command",
          helper("aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", { command: "git-credential-helper x;" }),
        ],
        ["a script outside the VS Code name", connected.replace("vscode-remote-containers-", "")],
        ["a trailing command", `${reconnected}; curl example.invalid`],
      ])("stops when the helper changes to %s", (_label, value) => {
        expect(fieldsAfter(connected, setHelper(value))).toEqual(["global-config"]);
      });

      it("stops when the helper is added, removed or duplicated", () => {
        expect(fieldsAfter(null, setHelper(connected))).toEqual(["global-config"]);
        expect(
          fieldsAfter(connected, (cwd) => {
            git(cwd, "config", "--global", "--unset", "credential.helper");
          }),
        ).toEqual(["global-config"]);
        expect(
          fieldsAfter(connected, (cwd) => {
            git(cwd, "config", "--global", "--add", "credential.helper", reconnected);
          }),
        ).toEqual(["global-config"]);
      });

      it("stops when another key changes together with the reconnect", () => {
        expect(
          fieldsAfter(connected, (cwd) => {
            setHelper(reconnected)(cwd);
            git(cwd, "config", "--global", "credential.https://example.invalid.helper", connected);
          }),
        ).toEqual(["global-config"]);
        expect(
          fieldsAfter(connected, (cwd) => {
            setHelper(reconnected)(cwd);
            git(cwd, "config", "--global", "alias.st", "status");
          }),
        ).toEqual(["global-config"]);
      });
    });

    it("does not stop on what parallel runs, the runner and people ordinarily change", () => {
      withAgentWorktree((fixture) => {
        const { repo, main } = fixture;
        const other = createLinkedWorktree(repo, "exec/pjr-other-run");
        const hooks = join(repo, ".git", "hooks");
        mkdirSync(hooks, { recursive: true });
        writeFileSync(join(hooks, "pre-commit"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
        git(repo, "branch", "stale");
        git(repo, "branch", "recreated");
        git(repo, "tag", "v1.0.0");
        writeFileSync(join(repo, "README.md"), "# popped later\n", "utf8");
        git(repo, "stash");
        try {
          const { fields } = changesAfter(fixture, () => {
            // A person commits, amends and resets in the checkout of the integration branch.
            commitIn(repo, "person.txt", "person");
            git(repo, "commit", "--amend", "-m", "person (amended)");
            commitIn(repo, "dropped.txt", "dropped");
            git(repo, "reset", "--hard", "HEAD~1");
            // Another run commits in its worktree; its runner folds the branch and integrates it
            // with the ref updates the runner labels.
            const base = git(other, "rev-parse", "HEAD");
            const tip = commitIn(other, "other.txt", "other run");
            const folded = looseCommit(repo, base);
            const fold = "specdojo: fold exec branch commits before integration";
            git(repo, "update-ref", "-m", fold, "refs/heads/exec/pjr-other-run", folded, tip);
            git(repo, "branch", "product-target", base);
            const merged = looseCommit(repo, base);
            const merge = "exec: merge exec/pjr-other-run";
            git(repo, "update-ref", "-m", merge, "refs/heads/product-target", merged, base);
            git(repo, "merge", "--no-ff", "-m", "integrate", "product-target");
            // Branches and tags come and go; the shared stash is pushed and popped elsewhere.
            git(repo, "branch", "feature/new");
            git(repo, "branch", "-D", "stale");
            git(repo, "branch", "-D", "recreated");
            git(repo, "branch", "recreated", main);
            git(repo, "tag", "v1.0.1");
            git(repo, "stash", "drop");
            writeFileSync(join(repo, "README.md"), "# person\n", "utf8");
            git(repo, "stash", "push", "-m", "person work");
            // The same hooks are installed again; sample hooks never run.
            writeFileSync(join(hooks, "pre-commit"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
            writeFileSync(join(hooks, "pre-push.sample"), "#!/bin/sh\nexit 1\n", "utf8");
            // PJR-A4ZY: a hook manager keeps the hook it replaced as `<name>.old`.
            writeFileSync(join(hooks, "pre-commit.old"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
            // A person adds a remote, gh records its base repository, and a new branch tracks it.
            git(repo, "remote", "add", "origin", "https://example.invalid/app.git");
            git(repo, "config", "remote.origin.gh-resolved", "base");
            git(repo, "branch", "--track", "feature/tracking", main);
            git(repo, "config", "branch.feature/new.remote", "origin");
            git(repo, "config", "branch.feature/new.merge", "refs/heads/feature/new");
            // Staging, flags and reading commands in other worktrees stay in their own index.
            writeFileSync(join(other, "staged.txt"), "staged\n", "utf8");
            git(other, "add", "staged.txt");
            git(other, "update-index", "--assume-unchanged", "README.md");
            git(repo, "update-index", "--skip-worktree", "person.txt");
            git(fixture.worktree, "status");
            git(fixture.worktree, "diff");
          });

          expect(fields).toEqual([]);
        } finally {
          rmSync(other, { recursive: true, force: true });
        }
      });
    });
  });

  it("formats a blocking reason with the changed fields", () => {
    expect(agentGitStateViolation(["HEAD", "local-config"])).toContain("fields=HEAD, local-config");
  });
});
