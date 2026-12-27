import * as childProcess from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { Command } from "commander";
import { registerGitCommand } from "../../../src/commands/git.js";
import {
  agentGitRefusal,
  commitPathspecs,
  gitExecutionPath,
  inspectGitArguments,
  runSerializedGit,
  unlockedGitWarning,
} from "../../../src/git/git.js";
import { registerLifecyclePoolPath } from "../../../src/register/lifecycle-lock.js";
import { AGENT_ROLE_ENV } from "../../../src/shared/agent-role.js";
import {
  acquirePoolSlot,
  CrossProcessMutex,
  GIT_LOCK_TOKENS_ENV,
  readLockOwner,
  releaseLock,
  tryAcquireLock,
} from "../../../src/shared/cross-process-lock.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";

// Expose configurable exports so spies can observe the native ESM process boundary.
vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof childProcess>()),
}));

describe("commitPathspecs", () => {
  it("returns the pathspec after -- of a commit, skipping global options", () => {
    expect(
      commitPathspecs(["-C", "repo", "commit", "-m", "subject", "--", "a.md", "b.yaml"]),
    ).toEqual(["a.md", "b.yaml"]);
  });

  it("returns nothing for a commit without -- or for other commands", () => {
    expect(commitPathspecs(["commit", "-m", "subject"])).toEqual([]);
    expect(commitPathspecs(["add", "--", "a.md"])).toEqual([]);
  });
});

describe("Git argument classification", () => {
  it.each(["status", "log", "diff", "show", "ls-files", "rev-parse"])(
    "%s bypasses the lock",
    (command) => {
      expect(inspectGitArguments([command, "--help"]).needsLock).toBe(false);
    },
  );

  it.each([
    "commit",
    "merge",
    "add",
    "rm",
    "restore",
    "checkout",
    "switch",
    "reset",
    "rebase",
    "fetch",
    "branch",
    "tag",
    "config",
    "blame",
    "ls-remote",
    "show-ref",
    "for-each-ref",
  ])("%s joins the lifecycle queue", (command) => {
    expect(inspectGitArguments([command]).needsLock).toBe(true);
  });

  it("parses repository options before classifying the subcommand", () => {
    const globals = ["-C", "first", "-Csubdir", "--git-dir=.git", "--work-tree", "."];
    expect(inspectGitArguments([...globals, "status"])).toEqual({ globals, needsLock: false });
    expect(inspectGitArguments([...globals, "add", "--", "status"])).toEqual({
      globals,
      needsLock: true,
    });
    expect(inspectGitArguments(["-c", "alias.save=commit", "commit"]).needsLock).toBe(true);
  });

  it("locks file output and custom configuration even for a read command", () => {
    expect(inspectGitArguments(["diff", "--output=patch"]).needsLock).toBe(true);
    expect(inspectGitArguments(["log", "--output", "log.txt"]).needsLock).toBe(true);
    expect(inspectGitArguments(["-ccore.pager=custom", "log"]).needsLock).toBe(true);
    expect(inspectGitArguments(["--config-env=core.pager=PAGER", "log"]).needsLock).toBe(true);
  });

  it("rejects unrecognized routing options and missing values before executing Git", () => {
    expect(() => inspectGitArguments(["--future-option", "commit"])).toThrow("Unsupported");
    expect(() => inspectGitArguments(["-C"])).toThrow("Missing value");
    expect(() => inspectGitArguments(["--exec-path=custom", "commit"])).toThrow("Unsupported");
  });

  it("does not treat option values, messages or pathspecs as commands", () => {
    expect(inspectGitArguments(["-C", "push", "status"]).needsLock).toBe(false);
    expect(inspectGitArguments(["-c", "alias.publish=push", "status"]).needsLock).toBe(true);
    expect(inspectGitArguments(["commit", "-m", "push", "--", "send-pack"]).needsLock).toBe(true);
  });

  it("keeps Git flags after -- out of Commander option parsing", async () => {
    const program = new Command();
    registerGitCommand(program);
    const command = program.commands[0];
    let received: string[] = [];
    command.action((args: string[]) => {
      received = args;
    });
    await program.parseAsync(
      ["git", "--project", "p", "--", "commit", "-m", "two words", "--", "--help"],
      { from: "user" },
    );
    expect(received).toEqual(["commit", "-m", "two words", "--", "--help"]);
    expect(command.opts().project).toBe("p");
  });
});

describe("Git remote-write guard", () => {
  const rejectedArguments = [
    ["push", "origin", "HEAD"],
    ["push", "--dry-run"],
    ["-C", "repo", "push"],
    ["-Crepo", "push"],
    ["-c", "push.default=current", "push"],
    ["-cpush.default=current", "push"],
    ["--config-env", "push.default=DEFAULT", "push"],
    ["--config-env=push.default=DEFAULT", "push"],
    ["--git-dir=.git", "--work-tree", ".", "--no-pager", "push"],
    ["--namespace=example", "-C", "repo", "-c", "alias.push=status", "push"],
    ["send-pack", "origin", "HEAD"],
    ["-C", "repo", "send-pack", "origin", "HEAD"],
    ["http-push", "https://example.invalid/repo", "HEAD"],
    ["receive-pack", "repo"],
    ["publish"],
    ["-c", "alias.publish=push", "publish"],
    ["-c", "alias.save=commit", "save"],
    ["-calias.publish=!git push", "publish"],
    ["-c", "alias.first=second", "-c", "alias.second=push", "first"],
    ["--config-env=alias.publish=ALIAS", "publish"],
    ["remote-ext", "origin", "git push"],
    ["remote-https", "origin", "https://example.invalid/repo"],
    ["for-each-repo", "--config=repo.paths", "push"],
    ["bisect", "run", "git", "push"],
    ["submodule", "foreach", "git push"],
    ["my-alias"],
  ];

  it.each(rejectedArguments.map((args) => [args.join(" "), args] as const))(
    "rejects %s before starting any Git process",
    async (_label, args) => {
      const unexpectedGit = () => {
        throw new Error("Git must not start");
      };
      const spawn = vi.spyOn(childProcess, "spawn").mockImplementation(unexpectedGit);
      const spawnSync = vi.spyOn(childProcess, "spawnSync").mockImplementation(unexpectedGit);
      try {
        await expect(runSerializedGit(args, { project: "p" })).rejects.toThrow(
          "Push must be performed by a human or through specdojo guarded-push (PJR-D4RJ)",
        );
        expect(spawn).not.toHaveBeenCalled();
        expect(spawnSync).not.toHaveBeenCalled();
      } finally {
        vi.restoreAllMocks();
      }
    },
  );
});

describe("Git agent role guard (PJR-0ETK)", () => {
  const refusedArguments = [
    ["commit", "-m", "subject"],
    ["add", "docs/"],
    ["reset", "--hard"],
    ["config", "user.name", "agent"],
    ["branch", "-D", "develop"],
    ["checkout", "develop"],
    ["merge", "develop"],
    ["stash"],
    ["worktree", "add", "../other"],
    ["update-ref", "HEAD", "HEAD~1"],
    ["-C", "../other-repo", "status"],
    ["-C../other-repo", "log"],
    ["-c", "core.pager=sh", "log"],
    ["--config-env=core.pager=PAGER", "log"],
    ["--git-dir=../other-repo/.git", "status"],
    ["--work-tree", "../other-repo", "status"],
    ["--namespace=other", "log"],
    ["diff", "--output=patch.diff"],
    ["log", "--output", "log.txt"],
    ["grep", "-Osh", "pattern"],
    ["grep", "--open-files-in-pager=sh", "pattern"],
    ["grep", "--open=sh", "pattern"],
    ["-C", ".", "-C", "src", "status"],
    ["-C", ".", "commit", "-m", "subject"],
    ["-C", ".", "-c", "core.pager=sh", "log"],
    ["-C", ".", "diff", "--output=patch.diff"],
    ["-C", ".", "diff", "-S", "--", "--output=patch.diff"],
    ["-C", ".", "grep", "-e", "--", "-Osh"],
    // `--` の後ろの指定も、`--` がオプションの値かパスの区切りかによらず拒む。
    ["diff", "--no-index", "-S", "--", "--output=patch.diff", "a", "b"],
    ["range-diff", "a..b", "b..c", "-S", "--", "--output=patch.diff"],
    ["shortlog", "--author", "--", "--output", "log.txt", "HEAD"],
    ["blame", "--", "README.md", "--output=blame.txt"],
    ["diff", "HEAD", "--", "--output=name-of-a-file"],
    ["grep", "-e", "--", "--open-files-in-pager=sh", "README.md"],
    ["grep", "-f", "--", "-Osh"],
    // 省略形と、つなげた短いオプション。
    ["diff", "--outpu=patch.diff"],
    ["range-diff", "a..b", "b..c", "--ou", "patch.diff"],
    ["grep", "--op=sh", "pattern"],
    ["grep", "-nOsh", "pattern"],
    ["grep", "-5Osh", "pattern"],
    ["grep", "-1i2O", "pattern"],
    // 値に取ったファイルや、リポジトリに無いファイルを読む指定。範囲の中を指していても拒む。
    ["diff", "--no-index", "a", "b"],
    ["diff", "-Oorder.txt", "HEAD"],
    ["-C", ".", "diff", "-pO", "order.txt", "HEAD"],
    ["log", "-O../order.txt", "-p"],
    ["show", "-wO../order.txt"],
    ["range-diff", "a..b", "b..c", "-O../order.txt"],
    ["diff-tree", "-S", "--", "-O../order.txt", "HEAD"],
    ["blame", "--contents", "../secret", "README.md"],
    ["blame", "--con=../secret", "README.md"],
    ["blame", "--ignore-revs-file=.git-blame-ignore-revs", "README.md"],
    ["blame", "--ignore-revs=../secret", "README.md"],
    ["blame", "README.md", "-wS../secret"],
    ["annotate", "-S", "../secret", "README.md"],
    ["grep", "--no-index", "pattern"],
    ["grep", "--no-ind", "pattern"],
    ["grep", "-f", "../secret"],
    ["grep", "-n5f../secret"],
    ["grep", "--file=../secret"],
    ["ls-files", "--exclude-from=../secret", "-o"],
    ["ls-files", "-o", "--exclude-f", "../secret"],
    ["ls-files", "-o", "--exclude-per-dir=../secret"],
    ["ls-files", "-oX../secret"],
    ["rev-parse", "--resolve-git-dir", "../other/.git"],
    ["help", "-m", "git/../../secret"],
    ["--help", "git/../../secret"],
    // `--no-index` を書かなくても、外を指すパスがあれば 2 つのファイルを比べる形。
    ["diff", "/etc/hostname", "/dev/null"],
    ["diff", "--stat", "--", "README.md", "/etc/hostname"],
  ];

  it.each(refusedArguments.map((args) => [args.join(" "), args] as const))(
    "refuses %s for an agent before starting any Git process",
    async (_label, args) => {
      vi.stubEnv(AGENT_ROLE_ENV, "executor");
      const unexpectedGit = () => {
        throw new Error("Git must not start");
      };
      const spawn = vi.spyOn(childProcess, "spawn").mockImplementation(unexpectedGit);
      const spawnSync = vi.spyOn(childProcess, "spawnSync").mockImplementation(unexpectedGit);
      try {
        // 拒む文は理由（agent の環境であること）と、runner が commit することを伝える。
        await expect(runSerializedGit(args, { project: "p" })).rejects.toThrow(
          /during executor\/reporter execution \(SPECDOJO_AGENT_ROLE is set\).*The runner commits/u,
        );
        expect(spawn).not.toHaveBeenCalled();
        expect(spawnSync).not.toHaveBeenCalled();
      } finally {
        vi.restoreAllMocks();
        vi.unstubAllEnvs();
      }
    },
  );

  it.each([
    ["status", "--short"],
    ["log", "--oneline", "-5"],
    ["log", "--", "README.md"],
    ["log", "-S", "output", "--oneline", "--", "OUTPUT.md"],
    ["diff", "HEAD", "--", "./--output=name-of-a-file"],
    ["diff", "--output-indicator-new=>", "HEAD"],
    // 値の中の文字や、名前の似た別のオプションは、ファイルを読む指定ではない。
    ["log", "-STODO", "-GFOO", "-L1,5:OUTPUT.md"],
    ["diff", "--no-indent-heuristic", "HEAD"],
    ["blame", "-wC", "-L/START/,+3", "--ignore-rev", "HEAD", "README.md"],
    ["grep", "-A3", "-ef", "--files-with-matches"],
    ["ls-files", "-o", "-xX", "--exclude=*.md", "--exclude-standard"],
    ["check-ignore", "--no-index", "README.md"],
    ["help", "log"],
    ["grep", "pattern", "--", "docs"],
    ["grep", "-n", "-e", "TODO", "--", "OUTPUT.md"],
    // `-e` の後ろは値なので、`O` を含んでも pager の指定ではない。
    ["grep", "-neTODO", "--", "docs"],
    ["ls-files", "--others"],
    ["show", "HEAD:README.md"],
    ["--no-pager", "blame", "README.md"],
    ["rev-parse", "HEAD"],
    ["ls-files"],
    ["grep", "-n", "pattern"],
    ["--version"],
    // `-C` の先を読めるかは、続けて場所の判定が決める。
    ["-C", "../product", "log", "-1"],
    ["--no-pager", "-C", "-C", "diff", "HEAD", "--", "README.md"],
  ])("lets an agent read with %s", (...args) => {
    expect(agentGitRefusal(args)).toBeUndefined();
  });

  it("runs a read for an agent and keeps a person's write unchanged", async () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-git-agent-"));
    const git = (...args: string[]): void => {
      childProcess.execFileSync("git", args, { cwd: root, env: gitEnvironment(), stdio: "ignore" });
    };
    try {
      git("init", "-q");
      vi.stubEnv(AGENT_ROLE_ENV, "reporter");
      const spawn = vi.spyOn(childProcess, "spawn");
      expect(await runSerializedGit(["rev-parse", "--git-dir"], { cwd: root })).toBe(0);
      expect(spawn).toHaveBeenCalledTimes(1);

      // 目印が無い人・オーケストレーターの呼び出しは、これまでどおり引数の検査まで進む。
      vi.unstubAllEnvs();
      vi.stubEnv(AGENT_ROLE_ENV, undefined);
      expect(inspectGitArguments(["-C", root, "commit", "-m", "subject"]).needsLock).toBe(true);
      await expect(runSerializedGit(["commit", "-m", "subject"], { cwd: root })).rejects.toThrow(
        "No config found",
      );
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("Git lifecycle context", () => {
  it("resolves project execution_path including base_path without loading .env", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-git-config-"));
    try {
      mkdirSync(join(root, ".specdojo"));
      writeFileSync(
        join(root, ".specdojo/specdojo.config.json"),
        JSON.stringify({
          version: 1,
          current_project: "p",
          projects: { p: { base_path: "docs/p" }, q: { execution_path: "runs" } },
        }),
      );
      expect(gitExecutionPath(root, "p")).toBe(join(root, "docs/p/execution"));
      expect(gitExecutionPath(root, "q")).toBe(join(root, "runs"));
      expect(() => gitExecutionPath(root, "missing")).toThrow("Unknown project");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("warns during primary and join runs, and trusts only a live matching lifecycle token", async () => {
    const execution = mkdtempSync(join(tmpdir(), "specdojo-git-warning-"));
    const locks = join(execution, "exec", ".locks");
    mkdirSync(locks, { recursive: true });
    const primary = tryAcquireLock(join(locks, "exec-run.lock"), { actor: "runner" })!;
    try {
      expect(unlockedGitWarning(execution, {})).toContain("specdojo git -- commit");
      const mutex = new CrossProcessMutex(registerLifecyclePoolPath(execution), {
        actor: "runner",
      });
      await mutex.runExclusive(async () => {
        const owner = readLockOwner(join(registerLifecyclePoolPath(execution), "slot-1"))!;
        const env = gitEnvironment();
        expect(env[GIT_LOCK_TOKENS_ENV]).toContain(owner.token);
        expect(unlockedGitWarning(execution, env)).toBeUndefined();
        expect(unlockedGitWarning(execution, { [GIT_LOCK_TOKENS_ENV]: "forged" })).toContain(
          "warning",
        );
        await Promise.resolve();
        expect(gitEnvironment()[GIT_LOCK_TOKENS_ENV]).toBe(env[GIT_LOCK_TOKENS_ENV]);
      });
      expect(gitEnvironment()[GIT_LOCK_TOKENS_ENV]).toBe(process.env[GIT_LOCK_TOKENS_ENV]);
      releaseLock(primary);
      const joiner = await acquirePoolSlot(join(locks, "exec-run-join"), 1, { actor: "joiner" });
      try {
        expect(unlockedGitWarning(execution, {})).toContain("warning");
      } finally {
        releaseLock(joiner);
      }
      expect(unlockedGitWarning(execution, {})).toBeUndefined();
    } finally {
      releaseLock(primary);
      rmSync(execution, { recursive: true, force: true });
    }
  });
});
