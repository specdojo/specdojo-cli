import { execFileSync, spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  captureAgentGitStateSnapshot,
  changedAgentGitStateFields,
} from "../../../src/exec/agent-git-state.js";
import { acquireExecRunLock, releaseExecRunLock } from "../../../src/exec/run/lock.js";
import { runGitIntegrate, type GitIntegrateOptions } from "../../../src/git/integrate.js";
import { registerLifecyclePoolPath } from "../../../src/register/lifecycle-lock.js";
import { AGENT_ROLE_ENV } from "../../../src/shared/agent-role.js";
import { acquirePoolSlot, delay, releaseLock } from "../../../src/shared/cross-process-lock.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";

const entry = resolve("src/specdojo.ts");
const loader = import.meta.resolve("tsx");
const SUBJECT = "Merge branch 'feature/topic' into develop";

beforeEach(() => {
  vi.stubEnv(AGENT_ROLE_ENV, undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
});

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, {
    cwd,
    env: gitEnvironment(),
    encoding: "utf8",
    stdio: "pipe",
  }).trim();
}

function commitFile(root: string, path: string, content: string): string {
  writeFileSync(join(root, path), content);
  git(root, "add", path);
  git(root, "commit", "-m", `write ${path}`);
  return git(root, "rev-parse", "HEAD");
}

type Fixture = {
  temp: string;
  project: string;
  execution: string;
  cli: string;
  integrate: (source?: string, options?: GitIntegrateOptions) => Promise<number>;
  /** HEAD, branch, status and unfinished merge of the product repository. */
  state: () => string;
};

/** A project repository and a product repository `cli` with `feature/topic` ready to integrate. */
async function fixture(
  test: (context: Fixture) => Promise<void>,
  repo: Record<string, unknown> = {},
): Promise<void> {
  const temp = mkdtempSync(join(tmpdir(), "specdojo-git-integrate-"));
  const project = join(temp, "project");
  const cli = join(temp, "cli");
  try {
    mkdirSync(join(project, ".specdojo"), { recursive: true });
    mkdirSync(cli);
    git(project, "init", "--initial-branch=project/p/develop");
    writeFileSync(join(project, ".gitignore"), "execution/\n");
    writeFileSync(
      join(project, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: "p",
        projects: {
          p: { execution_path: "execution", repos: [{ name: "cli", path: "../cli", ...repo }] },
        },
      }),
    );
    git(project, "add", ".");
    git(project, "commit", "-m", "initial");
    git(cli, "init", "--initial-branch=develop");
    writeFileSync(join(cli, ".gitignore"), "dist/\n");
    commitFile(cli, ".gitignore", "dist/\n");
    commitFile(cli, "file.txt", "base\n");
    git(cli, "switch", "-c", "feature/topic");
    commitFile(cli, "feature.txt", "feature\n");
    git(cli, "switch", "develop");
    await test({
      temp,
      project,
      execution: join(project, "execution"),
      cli,
      integrate: (source = "feature/topic", options = {}) =>
        runGitIntegrate(source, { repo: "cli", cwd: project, ...options }),
      state: () =>
        [
          git(cli, "rev-parse", "HEAD"),
          git(cli, "branch", "--show-current"),
          git(cli, "status", "--porcelain"),
          String(existsSync(join(cli, ".git/MERGE_HEAD"))),
        ].join("\n"),
    });
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

function hook(root: string, name: string, body: string): void {
  writeFileSync(join(root, ".git/hooks", name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
}

async function runCli(cwd: string, args: string[]): Promise<{ code: number | null; out: string }> {
  const child = spawn(process.execPath, ["--import", loader, entry, "git", ...args], {
    cwd,
    env: gitEnvironment(),
    stdio: ["ignore", "pipe", "pipe"],
  });
  let out = "";
  const collect = (chunk: Buffer): void => {
    out += chunk.toString();
  };
  child.stdout.on("data", collect);
  child.stderr.on("data", collect);
  const code = await new Promise<number | null>((done, reject) => {
    child.once("error", reject);
    child.once("close", done);
  });
  return { code, out };
}

describe("specdojo git integrate", () => {
  it("creates a merge commit with the fixed subject and the given body, even when it could fast-forward", async () => {
    await fixture(async ({ cli, project, integrate }) => {
      const before = git(cli, "rev-parse", "HEAD");
      const tip = git(cli, "rev-parse", "feature/topic");
      writeFileSync(join(project, "execution-body.txt"), "Why.\n\nRefs: p:X\n");
      expect(await integrate(undefined, { bodyFile: "execution-body.txt" })).toBe(0);
      expect(git(cli, "log", "-1", "--format=%P")).toBe(`${before} ${tip}`);
      expect(git(cli, "log", "-1", "--format=%B")).toBe(`${SUBJECT}\n\nWhy.\n\nRefs: p:X`);
      expect(git(cli, "status", "--porcelain")).toBe("");
      // 2 回目は何もしない。
      const after = git(cli, "rev-parse", "HEAD");
      expect(await integrate()).toBe(0);
      expect(git(cli, "rev-parse", "HEAD")).toBe(after);
    });
  });

  it("integrates into the project repository without --repo", async () => {
    await fixture(async ({ project, integrate }) => {
      git(project, "switch", "-c", "feature/p/topic");
      commitFile(project, "doc.md", "doc\n");
      git(project, "switch", "project/p/develop");
      expect(await integrate("feature/p/topic", { repo: undefined })).toBe(0);
      expect(git(project, "log", "-1", "--format=%s")).toBe(
        "Merge branch 'feature/p/topic' into project/p/develop",
      );
    });
  });

  it("ignores branch.<name>.mergeOptions that would skip the merge commit", async () => {
    await fixture(async ({ cli, integrate }) => {
      git(cli, "config", "branch.develop.mergeOptions", "--squash --no-commit");
      expect(await integrate()).toBe(0);
      expect(git(cli, "log", "-1", "--format=%s")).toBe(SUBJECT);
    });
  });

  it.each<[string, (cli: string) => void, RegExp, Record<string, unknown>?]>([
    [
      "a changed tracked file",
      (cli) => writeFileSync(join(cli, "file.txt"), "edited\n"),
      /uncommitted changes: file\.txt/u,
    ],
    [
      "an untracked file",
      (cli) => writeFileSync(join(cli, "new.txt"), "new\n"),
      /uncommitted changes: new\.txt/u,
    ],
    [
      "another branch than the declared integration branch",
      (cli) => git(cli, "switch", "-c", "other"),
      /is on other, not on develop/u,
      { integration_branch: "develop" },
    ],
    [
      "a detached HEAD with a declared integration branch",
      (cli) => git(cli, "switch", "--detach"),
      /is on a detached HEAD, not on develop/u,
      { integration_branch: "develop" },
    ],
    [
      "a detached HEAD without a declared integration branch",
      (cli) => git(cli, "switch", "--detach"),
      /is on a detached HEAD; .*repos\[\]\.integration_branch/u,
    ],
    [
      "main checked out without a declared integration branch",
      (cli) => git(cli, "switch", "-c", "main"),
      /never merges into main/u,
    ],
    [
      "an exec branch checked out",
      (cli) => git(cli, "switch", "-c", "exec/p-task"),
      /never merges into exec\/p-task/u,
    ],
    [
      "a sync branch checked out",
      (cli) => git(cli, "switch", "-c", "project/p/sync/register"),
      /never merges into project\/p\/sync\/register/u,
    ],
    [
      "an unfinished merge",
      (cli) => git(cli, "merge", "--no-ff", "--no-commit", "feature/topic"),
      /unfinished Git operation \(MERGE_HEAD\)/u,
    ],
  ])("stops before the merge on %s", async (_name, prepare, message, repo = {}) => {
    await fixture(async ({ cli, integrate, state }) => {
      prepare(cli);
      const before = state();
      await expect(integrate()).rejects.toThrow(message);
      expect(state()).toBe(before);
    }, repo);
  });

  it("integrates into the checked-out branch when repos[].integration_branch is not set, as exec run does", async () => {
    await fixture(async ({ cli, integrate }) => {
      git(cli, "switch", "-c", "trunk");
      expect(await integrate()).toBe(0);
      expect(git(cli, "log", "-1", "--format=%s")).toBe("Merge branch 'feature/topic' into trunk");
      expect(git(cli, "rev-parse", "develop")).not.toBe(git(cli, "rev-parse", "trunk"));
    });
  });

  it.each<[string, string, RegExp]>([
    ["an unknown branch", "feature/missing", /no local branch feature\/missing/u],
    ["the integration branch", "develop", /is the integration branch itself/u],
    ["an exec branch", "exec/p-task", /integrated by the runner/u],
    ["a sync branch", "project/p/sync/register", /register branch-merge/u],
    ["an option", "--abort", /invalid branch/u],
    ["a refspec", "feature/topic:develop", /invalid branch/u],
  ])("refuses %s as the source", async (_name, source, message) => {
    await fixture(async ({ integrate, state }) => {
      const before = state();
      await expect(integrate(source)).rejects.toThrow(message);
      expect(state()).toBe(before);
    });
  });

  it("never merges into main, even when it is declared as the integration branch", async () => {
    await fixture(
      async ({ cli, integrate, state }) => {
        git(cli, "switch", "-c", "main");
        const before = state();
        await expect(integrate()).rejects.toThrow(/never merges into main/u);
        expect(state()).toBe(before);
      },
      { integration_branch: "main" },
    );
  });

  it("refuses the executor environment", async () => {
    await fixture(async ({ integrate, state }) => {
      const before = state();
      vi.stubEnv(AGENT_ROLE_ENV, "executor");
      await expect(integrate()).rejects.toThrow(/forbidden during executor\/reporter/u);
      expect(state()).toBe(before);
    });
  });

  it("restores the state before the merge on a conflict and names the files", async () => {
    await fixture(async ({ cli, integrate, state }) => {
      git(cli, "switch", "feature/topic");
      commitFile(cli, "file.txt", "theirs\n");
      git(cli, "switch", "develop");
      commitFile(cli, "file.txt", "ours\n");
      const before = state();
      await expect(integrate()).rejects.toThrow(/conflicts in file\.txt\nrestored /u);
      expect(state()).toBe(before);
      expect(readFileSync(join(cli, "file.txt"), "utf8")).toBe("ours\n");
    });
  });

  it.each(["pre-merge-commit", "commit-msg"])(
    "restores the state before the merge and shows the cause when the %s hook fails",
    async (name) => {
      await fixture(async ({ cli, integrate, state }) => {
        hook(cli, name, "echo 'error: subject is rejected' >&2\nexit 1");
        const before = state();
        await expect(integrate()).rejects.toThrow(/subject is rejected.*\nrestored /u);
        expect(state()).toBe(before);
      });
    },
  );

  it("restores the state when the failing hook also changed files, and saves what it wrote", async () => {
    await fixture(async ({ cli, integrate, state }) => {
      hook(
        cli,
        "commit-msg",
        "echo staged > feature.txt; git add feature.txt; echo hook > feature.txt; echo hook > file.txt; exit 1",
      );
      const before = state();
      await expect(integrate()).rejects.toThrow(/restored .*saved in .*\.patch/u);
      expect(state()).toBe(before);
      expect(readFileSync(join(cli, "file.txt"), "utf8")).toBe("base\n");
      const patch = readdirSync(join(cli, ".git")).find((file) => file.endsWith(".patch"));
      expect(readFileSync(join(cli, ".git", patch!), "utf8")).toContain("+hook");
    });
  });

  it("waits for the integration of a running run", async () => {
    await fixture(async ({ cli, execution, integrate }) => {
      const runner = await acquirePoolSlot(registerLifecyclePoolPath(execution), 1, {
        actor: "runner",
      });
      const before = git(cli, "rev-parse", "HEAD");
      const result = integrate();
      await delay(300);
      expect(git(cli, "rev-parse", "HEAD")).toBe(before);
      releaseLock(runner);
      expect(await result).toBe(0);
      expect(git(cli, "log", "-1", "--format=%s")).toBe(SUBJECT);
    });
  });

  it("stops while a run that may use the main working tree is active, but not for worktree runs", async () => {
    await fixture(async ({ execution, integrate, state }) => {
      const before = state();
      const exclusive = await acquireExecRunLock(execution, { actor: "in-place", ifBusy: "fail" });
      try {
        await expect(integrate()).rejects.toThrow(/may use the main working tree.*in-place/u);
        expect(state()).toBe(before);
      } finally {
        if (exclusive) releaseExecRunLock(exclusive);
      }
      const shared = await acquireExecRunLock(execution, {
        actor: "worktree",
        ifBusy: "fail",
        shareable: true,
      });
      try {
        expect(await integrate()).toBe(0);
      } finally {
        if (shared) releaseExecRunLock(shared);
      }
    });
  });

  describe("while the agent of another run works in its worktree", () => {
    it("does not stop that run, whether the merge succeeds or is undone", async () => {
      await fixture(async ({ temp, cli, integrate }) => {
        const agent = join(temp, "agent");
        git(cli, "worktree", "add", "-b", "exec/p-other", agent);
        const snapshot = captureAgentGitStateSnapshot(agent);
        hook(cli, "commit-msg", "exit 0");
        // hook の追加は agent の検査の対象なので、写しは hook を置いた後に取り直す。
        const before = captureAgentGitStateSnapshot(agent);
        expect(changedAgentGitStateFields(agent, snapshot)).toEqual(["hooks"]);

        expect(await integrate()).toBe(0);
        expect(changedAgentGitStateFields(agent, before)).toEqual([]);

        git(cli, "switch", "-c", "feature/conflict", "HEAD~1");
        commitFile(cli, "feature.txt", "conflict\n");
        git(cli, "switch", "develop");
        await expect(integrate("feature/conflict")).rejects.toThrow(/conflicts in feature\.txt/u);
        expect(changedAgentGitStateFields(agent, before)).toEqual([]);
      });
    });

    it("is told apart from moving the branch from outside its working tree, which stops the run", async () => {
      await fixture(async ({ temp, cli }) => {
        const agent = join(temp, "agent");
        git(cli, "worktree", "add", "-b", "exec/p-other", agent);
        git(cli, "switch", "--detach");
        const before = captureAgentGitStateSnapshot(agent);
        git(cli, "fetch", ".", "feature/topic:develop");
        expect(changedAgentGitStateFields(agent, before)).toEqual(["branches"]);
      });
    });
  });

  describe("--build", () => {
    function addBuild(cli: string, script: string): void {
      commitFile(cli, "package.json", JSON.stringify({ scripts: { build: script } }));
    }

    it("builds the integrated content only when asked", async () => {
      await fixture(async ({ cli, integrate }) => {
        addBuild(
          cli,
          "node -e \"const f=require('fs');f.mkdirSync('dist');f.copyFileSync('feature.txt','dist/out.txt')\"",
        );
        const base = git(cli, "rev-parse", "HEAD");
        expect(await integrate()).toBe(0);
        expect(existsSync(join(cli, "dist"))).toBe(false);
        git(cli, "reset", "--hard", base);
        expect(await integrate(undefined, { build: true })).toBe(0);
        expect(readFileSync(join(cli, "dist/out.txt"), "utf8")).toBe("feature\n");
      });
    });

    it("keeps the merge and exits with 2 when the build fails", async () => {
      await fixture(async ({ cli, integrate }) => {
        addBuild(cli, "exit 7");
        expect(await integrate(undefined, { build: true })).toBe(2);
        expect(git(cli, "log", "-1", "--format=%s")).toBe(SUBJECT);
      });
    });

    it("stops before the merge when there is nothing to build", async () => {
      await fixture(async ({ integrate, state }) => {
        const before = state();
        await expect(integrate(undefined, { build: true })).rejects.toThrow(/no build script/u);
        await expect(
          integrate("feature/p/topic", { build: true, repo: undefined }),
        ).rejects.toThrow(/has no build setting/u);
        expect(state()).toBe(before);
      });
      await fixture(
        async ({ integrate }) => {
          await expect(integrate(undefined, { build: true })).rejects.toThrow(
            /has no build setting/u,
          );
        },
        { setup: { build: false } },
      );
    });
  });

  it("is refused by the CLI for an agent, while git -- still reads and refuses writes", async () => {
    await fixture(async ({ project, state }) => {
      writeFileSync(join(project, ".gitignore"), "execution/\nchanged/\n");
      const before = state();
      vi.stubEnv(AGENT_ROLE_ENV, "executor");

      for (const args of [
        ["integrate", "feature/topic", "--repo", "cli"],
        ["--", "integrate", "feature/topic"],
      ]) {
        const refused = await runCli(project, args);
        expect(refused.code, refused.out).toBe(1);
        expect(refused.out).toContain("specdojo git integrate is refused");
      }
      expect(state()).toBe(before);

      const diff = await runCli(project, ["--", "diff"]);
      expect(diff.code, diff.out).toBe(0);
      expect(diff.out).toContain("+changed/");
      const log = await runCli(project, ["--", "log", "-1", "--format=%s"]);
      expect(log.code, log.out).toBe(0);
      expect(log.out.trim()).toBe("initial");
      const merge = await runCli(project, ["--", "merge", "--no-ff", "HEAD"]);
      expect(merge.code, merge.out).toBe(1);
      expect(merge.out).toContain("specdojo git refuses merge");
    });
  });

  it("runs from the CLI, with --project before or after the subcommand", async () => {
    await fixture(async ({ cli, project }) => {
      const args = ["integrate", "feature/topic", "--repo", "cli"];
      const unknown = await runCli(project, [...args, "--project", "missing"]);
      expect(unknown.code, unknown.out).toBe(1);
      expect(unknown.out).toContain("Unknown project: missing");

      hook(cli, "commit-msg", "echo 'error: rejected by the hook' >&2; exit 1");
      const failed = await runCli(project, [...args, "--project", "p", "--body", "Why."]);
      expect(failed.code, failed.out).toBe(1);
      expect(failed.out).toContain("rejected by the hook");
      expect(git(cli, "status", "--porcelain")).toBe("");
      expect(existsSync(join(cli, ".git/MERGE_HEAD"))).toBe(false);

      rmSync(join(cli, ".git/hooks/commit-msg"));
      const passed = await runCli(project, ["--project", "p", ...args, "--body", "Why."]);
      expect(passed.code, passed.out).toBe(0);
      expect(passed.out).toContain(`Integrated: ${SUBJECT}`);
      expect(git(cli, "log", "-1", "--format=%B")).toBe(`${SUBJECT}\n\nWhy.`);
    });
  });
});
