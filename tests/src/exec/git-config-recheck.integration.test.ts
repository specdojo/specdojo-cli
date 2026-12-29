import { execFileSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  assertGitConfigUnchangedSinceRunStart,
  assertTaskGitConfigUnchanged,
  captureAgentGitStateAcrossRepos,
  changedAgentGitStateAcrossRepos,
  clearSharedGitConfigChanges,
  GitConfigChangedError,
} from "../../../src/exec/agent-git-state.js";
import { recordGitConfigRecheckBlock } from "../../../src/exec/protection-handoff.js";
import {
  commitProductWorktree,
  mergeProductIntoTarget,
} from "../../../src/exec/repo-integration.js";
import { classifyStall } from "../../../src/exec/watch-scan-classify.js";
import { gitEnvironment, gitResult, type ProductWorktree } from "../../../src/exec/worktree.js";
import { clearRefusedGitRoots } from "../../../src/shared/git-pointer.js";

// A run compares the Git config again right before it commits and integrates, with what it read
// before its first agent. The change in each case is made after that agent passed its own check,
// as an agent of another run or the user would make it while this run waits for no agent. Every
// case points `GIT_CONFIG_GLOBAL` at a file of the fixture, so the global config of the user is
// neither read nor written.

type Fixture = {
  base: string;
  repo: string;
  worktree: string;
  /** The file `GIT_CONFIG_GLOBAL` names while a case runs. */
  globalConfig: string;
  /** Written by the planted filter when Git runs it. */
  marker: string;
  /** Filter command that writes `marker` and passes the content through. */
  script: string;
};

const BRANCH = "exec/pjr-0001-recheck";

const RESULT = [
  "---",
  "specdojo:",
  "  id: prj-0001:xer-sample",
  "  type: exec-result",
  "  task_id: PJR-0001",
  "  mode: edit",
  "  status: in_progress",
  "---",
  "",
  "# Edit Result",
  "",
  "## 1. 実施内容",
  "",
  "- 実施した。",
  "",
  "## 2. 変更ファイル",
  "",
  "- `README.md`",
  "",
  "## 3. 申し送り",
  "",
  "- なし",
  "",
].join("\n");

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() }).trim();
}

function createFixture(): Fixture {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-config-recheck-")));
  // Before the first Git command of the fixture.
  const globalConfig = join(base, "gitconfig");
  writeFileSync(globalConfig, "", "utf8");
  process.env.GIT_CONFIG_GLOBAL = globalConfig;
  const repo = join(base, "repo");
  mkdirSync(repo, { recursive: true });
  git(repo, "init", "-b", "main");
  writeFileSync(join(repo, "README.md"), "# initial\n", "utf8");
  git(repo, "add", "README.md");
  git(repo, "commit", "-m", "initial");
  const worktree = join(base, "worktree");
  git(repo, "worktree", "add", "-b", BRANCH, worktree);

  const marker = join(base, "filter-ran");
  const script = join(base, "filter.sh");
  writeFileSync(script, `#!/bin/sh\necho ran > "${marker}"\ncat\n`, "utf8");
  chmodSync(script, 0o755);
  return { base, repo, worktree, globalConfig, marker, script };
}

const posixIt = process.platform === "win32" ? it.skip : it;

describe("Git config compared again before a commit and an integration", () => {
  let fixture: Fixture;
  let savedEnvironment: NodeJS.ProcessEnv;

  beforeEach(() => {
    clearRefusedGitRoots();
    clearSharedGitConfigChanges();
    savedEnvironment = { ...process.env };
    fixture = createFixture();
  });

  afterEach(() => {
    for (const name of Object.keys(process.env)) {
      if (!(name in savedEnvironment)) delete process.env[name];
    }
    Object.assign(process.env, savedEnvironment);
    clearRefusedGitRoots();
    clearSharedGitConfigChanges();
    rmSync(fixture.base, { recursive: true, force: true });
  });

  function product(): ProductWorktree {
    return {
      name: "app",
      repoRoot: fixture.repo,
      path: fixture.worktree,
      branch: BRANCH,
      created: true,
      integrationBranch: "main",
    };
  }

  /**
   * The first agent of the run starts and ends without a change, and leaves an edit to commit. The
   * edit keeps the size of the file, so that `git status` has to read it, through the filter.
   */
  function runAgent(): void {
    const before = captureAgentGitStateAcrossRepos([{ root: fixture.worktree }]);
    writeFileSync(join(fixture.worktree, "README.md"), "# changed\n", "utf8");
    expect(changedAgentGitStateAcrossRepos(before)).toEqual([]);
  }

  /** Written to the file of the fixture directly, never through `git config --global`. */
  function writeGlobalConfig(lines: readonly string[]): void {
    expect(process.env.GIT_CONFIG_GLOBAL).toBe(fixture.globalConfig);
    writeFileSync(fixture.globalConfig, `${lines.join("\n")}\n`, "utf8");
  }

  function plantGlobalFilter(): void {
    const attributes = join(fixture.base, "global-attributes");
    writeFileSync(attributes, "* filter=planted\n", "utf8");
    writeGlobalConfig([
      "[core]",
      `\tattributesFile = ${attributes}`,
      '[filter "planted"]',
      `\tclean = ${fixture.script}`,
    ]);
  }

  function plantSharedFilter(): void {
    git(fixture.repo, "config", "filter.planted.clean", fixture.script);
    const info = join(fixture.repo, ".git", "info");
    mkdirSync(info, { recursive: true });
    writeFileSync(join(info, "attributes"), "* filter=planted\n", "utf8");
  }

  /** The fixture is live: Git outside the guard runs the planted filter for the edited file. */
  function expectFilterRunsUnguarded(): void {
    expect(existsSync(fixture.marker)).toBe(false);
    execFileSync("git", ["status", "--porcelain"], {
      cwd: fixture.worktree,
      env: gitEnvironment(),
    });
    expect(readFileSync(fixture.marker, "utf8")).toBe("ran\n");
  }

  function headOf(root: string): string {
    return git(root, "rev-parse", "HEAD");
  }

  posixIt.each([
    { name: "global", plant: plantGlobalFilter, fields: "app:global-config", everywhere: true },
    {
      name: "shared",
      plant: plantSharedFilter,
      fields: "app:local-config, app:info",
      everywhere: false,
    },
  ])("does not commit after the $name config changed", ({ plant, fields, everywhere }) => {
    const other = join(fixture.base, "other");
    mkdirSync(other);
    git(other, "init");
    runAgent();
    const head = headOf(fixture.worktree);
    plant();

    let error: unknown;
    try {
      commitProductWorktree(product(), { message: "exec: edit" });
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(GitConfigChangedError);
    const message = (error as Error).message;
    expect(message).toContain(
      "agent-git-state-write: Git config changed after this run read it before its first agent; " +
        `fields=${fields}; found before the commit`,
    );
    expect(message).not.toContain(fixture.script);
    const stall = classifyStall({
      kind: "register-item",
      id: "PJR-0001",
      state: "waiting",
      since: "2026-01-01T00:00:00Z",
      message: { source: "register event", text: `integrate failed: ${message}` },
      logs: [],
    });
    expect(stall.detail).toBe("git_state");

    // The result of the run keeps the fields, as after a block of an agent, and no value. Another
    // task, whose worktrees were not compared, records nothing.
    const resultPath = join(fixture.base, "result.md");
    writeFileSync(resultPath, RESULT, "utf8");
    const record = (worktree: { path: string; repos: ProductWorktree[] }): boolean =>
      recordGitConfigRecheckBlock({ resultPath, worktree, reason: message });
    expect(record({ path: other, repos: [] })).toBe(false);
    expect(readFileSync(resultPath, "utf8")).toBe(RESULT);
    expect(record({ path: other, repos: [product()] })).toBe(true);
    const result = readFileSync(resultPath, "utf8");
    expect(result).toContain("agent-git-state-write");
    for (const field of fields.split(", ")) expect(result).toContain(`\`${field}\``);
    expect(result).not.toContain(fixture.script);

    // Nothing was staged or committed, and what records the stop runs no Git here either.
    for (const root of [fixture.worktree, fixture.repo]) {
      const result = gitResult(root, ["status", "--porcelain"]);
      expect(result.status).toBe(128);
      expect(result.stderr).toContain("after this run read it before its first agent");
    }
    expect(gitResult(other, ["status", "--porcelain"]).status).toBe(everywhere ? 128 : 0);
    expect(existsSync(fixture.marker)).toBe(false);
    clearRefusedGitRoots();
    expect(headOf(fixture.worktree)).toBe(head);
    expect(git(fixture.worktree, "diff", "--cached", "--name-only")).toBe("");
    expect(existsSync(fixture.marker)).toBe(false);

    expectFilterRunsUnguarded();
  });

  posixIt(
    "does not integrate after the config changed between the commit and the merge",
    async () => {
      runAgent();
      expect(commitProductWorktree(product(), { message: "exec: edit" }).committed).toBe(true);
      const target = headOf(fixture.repo);
      plantGlobalFilter();
      writeFileSync(join(fixture.worktree, "README.md"), "# another\n", "utf8");

      await expect(
        mergeProductIntoTarget({ product: product(), message: "merge" }),
      ).rejects.toThrow(
        /agent-git-state-write: .*fields=app:global-config; found before the integration/u,
      );
      expect(existsSync(fixture.marker)).toBe(false);
      clearRefusedGitRoots();
      expect(headOf(fixture.repo)).toBe(target);

      expectFilterRunsUnguarded();
    },
  );

  it("keeps the first reading when a later agent starts after the change", () => {
    runAgent();
    writeGlobalConfig(["[alias]", "\tst = status"]);
    // The snapshot of the next agent (a reporter) is taken after the change and sees none.
    const reporter = captureAgentGitStateAcrossRepos([{ root: fixture.worktree }]);
    expect(changedAgentGitStateAcrossRepos(reporter)).toEqual([]);

    expect(() => assertTaskGitConfigUnchanged({ path: fixture.worktree }, "commit")).toThrow(
      GitConfigChangedError,
    );
  });

  it("stops for a change of the global config that the user made, until the run is resumed", () => {
    runAgent();
    writeGlobalConfig(["[alias]", "\tst = status"]);
    expect(() =>
      assertGitConfigUnchangedSinceRunStart([{ root: fixture.worktree }], "commit"),
    ).toThrow(/If you made the change yourself, resume the run/u);

    // The process that resumes the run reads the config as it is then.
    clearRefusedGitRoots();
    clearSharedGitConfigChanges();
    expect(commitProductWorktree(product(), { message: "exec: edit" }).committed).toBe(true);
    expect(() =>
      assertGitConfigUnchangedSinceRunStart([{ root: fixture.worktree }], "integration"),
    ).not.toThrow();
  });

  it("reads the config at the first check of a run that starts no agent", () => {
    // A resumed run that goes straight to the commit has no reading of an agent.
    expect(() =>
      assertGitConfigUnchangedSinceRunStart([{ root: fixture.worktree }], "commit"),
    ).not.toThrow();
    writeGlobalConfig(["[alias]", "\tst = status"]);
    expect(() =>
      assertGitConfigUnchangedSinceRunStart([{ root: fixture.worktree }], "integration"),
    ).toThrow(GitConfigChangedError);
  });

  it("goes on after what parallel runs and the user ordinarily change", async () => {
    git(fixture.repo, "remote", "add", "origin", join(fixture.base, "origin.git"));
    git(fixture.repo, "branch", "feature/stays");
    const helper = (commit: string, uuid: string): string =>
      `!f() { /home/node/.vscode-server/bin/${commit}/node ` +
      `/tmp/vscode-remote-containers-${uuid}.js git-credential-helper $*; }; f`;
    const credential = (value: string): string[] => ["[credential]", `\thelper = "${value}"`];
    writeGlobalConfig(credential(helper("a".repeat(40), "11111111-2222-3333-4444-555555555555")));
    runAgent();

    // Another run: a worktree on a new branch that tracks a remote, and a remote of its own.
    git(fixture.repo, "config", "branch.exec/pjr-0002-other.remote", "origin");
    git(fixture.repo, "config", "branch.exec/pjr-0002-other.merge", "refs/heads/main");
    git(
      fixture.repo,
      "worktree",
      "add",
      "-b",
      "exec/pjr-0002-other",
      join(fixture.base, "sibling"),
    );
    git(fixture.repo, "remote", "add", "fork", join(fixture.base, "fork.git"));
    // Tools: `gh` on an existing remote, VS Code on a branch, VS Code reconnecting.
    git(fixture.repo, "config", "remote.origin.gh-resolved", "base");
    git(fixture.repo, "config", `branch.${BRANCH}.vscode-merge-base`, "origin/main");
    writeGlobalConfig(credential(helper("b".repeat(40), "66666666-7777-8888-9999-000000000000")));
    // The user: the identity of the repository, and the upstream of a branch that stays.
    git(fixture.repo, "config", "user.name", "Someone");
    git(fixture.repo, "config", "user.email", "someone@example.invalid");
    git(fixture.repo, "config", "branch.feature/stays.remote", "origin");
    git(fixture.repo, "config", "branch.feature/stays.merge", "refs/heads/feature/stays");

    expect(commitProductWorktree(product(), { message: "exec: edit" }).committed).toBe(true);
    const merged = await mergeProductIntoTarget({ product: product(), message: "merge" });
    expect(headOf(fixture.repo)).toBe(merged);
    expect(gitResult(fixture.worktree, ["status", "--porcelain"]).status).toBe(0);
  });
});
