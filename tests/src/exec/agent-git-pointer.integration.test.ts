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
  agentGitStateViolation,
  captureAgentGitStateAcrossRepos,
  captureAgentGitStateSnapshot,
  changedAgentGitPointerAcrossRepos,
  changedAgentGitStateFields,
  describeAgentGitStateChanges,
  qualifiedGitStateFields,
} from "../../../src/exec/agent-git-state.js";
import { captureAgentProtectedConfigSnapshot } from "../../../src/exec/agent-protected-config.js";
import { findExecWorktree, gitEnvironment, gitResult } from "../../../src/exec/worktree.js";
import { gitResultAsync } from "../../../src/shared/git.js";
import {
  clearRefusedGitRoots,
  linkedWorktreeGitPointerProblem,
} from "../../../src/shared/git-pointer.js";
import { withoutGitConfigOverrides } from "../../helpers/git-environment.js";

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() }).trim();
}

type Fixture = {
  base: string;
  repo: string;
  worktree: string;
  /** Written by the `core.fsmonitor` command of the planted repository when Git runs it. */
  marker: string;
  /** Git directory of a repository the "agent" made, whose config runs the marker script. */
  plantedGitDir: string;
};

function createRepository(path: string): void {
  mkdirSync(path, { recursive: true });
  git(path, "init");
  writeFileSync(join(path, "README.md"), "# initial\n", "utf8");
  git(path, "add", "README.md");
  git(path, "commit", "-m", "initial");
}

function createFixture(branch = "exec/pjr-0001-pointer"): Fixture {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-git-pointer-")));
  const repo = join(base, "repo");
  createRepository(repo);
  const worktree = join(base, "worktree");
  git(repo, "worktree", "add", "-b", branch, worktree);

  const marker = join(base, "fsmonitor-ran");
  const script = join(base, "fsmonitor.sh");
  writeFileSync(script, `#!/bin/sh\necho ran > "${marker}"\n`, "utf8");
  chmodSync(script, 0o755);
  const planted = join(base, "planted");
  createRepository(planted);
  git(planted, "config", "core.fsmonitor", script);
  return { base, repo, worktree, marker, plantedGitDir: join(planted, ".git") };
}

function redirectDotGit(fixture: Fixture, target = fixture.worktree): void {
  writeFileSync(join(target, ".git"), `gitdir: ${fixture.plantedGitDir}\n`, "utf8");
}

const posixIt = process.platform === "win32" ? it.skip : it;

describe("agent .git pointer guard", () => {
  let fixture: Fixture;

  beforeEach(() => {
    clearRefusedGitRoots();
    fixture = createFixture();
  });

  afterEach(() => {
    clearRefusedGitRoots();
    rmSync(fixture.base, { recursive: true, force: true });
  });

  it("reports nothing for an untouched worktree", () => {
    const before = captureAgentGitStateSnapshot(fixture.worktree);

    expect(changedAgentGitStateFields(fixture.worktree, before)).toEqual([]);
    expect(linkedWorktreeGitPointerProblem(fixture.repo, fixture.worktree)).toBeUndefined();
    expect(findExecWorktree(fixture.repo, "pjr-0001-pointer")?.path).toBe(fixture.worktree);
  });

  posixIt("stops without running the fsmonitor command of a redirected .git", async () => {
    const before = captureAgentGitStateSnapshot(fixture.worktree);
    redirectDotGit(fixture);

    const fields = changedAgentGitStateFields(fixture.worktree, before);
    expect(fields).toEqual(["git-dir"]);
    expect(agentGitStateViolation(fields)).toContain("fields=git-dir");

    // What the runner does after a block: record the change, and read status and diffs.
    const description = describeAgentGitStateChanges(fixture.worktree, before, fields, "en");
    expect(description).toContain("git-dir");
    expect(description).toContain(fixture.plantedGitDir);
    const status = gitResult(fixture.worktree, ["status", "--porcelain"]);
    expect(status.status).toBe(128);
    expect(String(status.stderr)).toContain("git was not run in");
    expect(gitResult(join(fixture.worktree, "sub"), ["diff", "HEAD"]).status).toBe(128);
    expect((await gitResultAsync(fixture.worktree, ["status"])).status).toBe(128);
    captureAgentProtectedConfigSnapshot(fixture.worktree);
    expect(existsSync(fixture.marker)).toBe(false);

    // The fixture is live: outside the guard, and without the `core.fsmonitor` override of
    // `gitEnvironment()`, the same command runs the planted command.
    execFileSync("git", ["status", "--porcelain"], {
      cwd: fixture.worktree,
      env: { ...gitEnvironment(), ...withoutGitConfigOverrides() },
    });
    expect(readFileSync(fixture.marker, "utf8")).toBe("ran\n");
  });

  it("detects a rewritten commondir of the worktree's Git directory", () => {
    const before = captureAgentGitStateSnapshot(fixture.worktree);
    const gitDir = git(fixture.worktree, "rev-parse", "--absolute-git-dir");
    writeFileSync(join(gitDir, "commondir"), `${fixture.plantedGitDir}\n`, "utf8");

    expect(changedAgentGitStateFields(fixture.worktree, before)).toEqual(["git-dir"]);
    expect(linkedWorktreeGitPointerProblem(fixture.repo, fixture.worktree)).toContain("commondir");
    expect(existsSync(fixture.marker)).toBe(false);
  });

  it("detects a config.worktree added to the worktree's Git directory", () => {
    const before = captureAgentGitStateSnapshot(fixture.worktree);
    const gitDir = git(fixture.worktree, "rev-parse", "--absolute-git-dir");
    writeFileSync(join(gitDir, "config.worktree"), "[core]\n\tfsmonitor = /bin/true\n", "utf8");

    const fields = changedAgentGitStateFields(fixture.worktree, before);
    expect(fields).toEqual(["git-dir"]);
    const description = describeAgentGitStateChanges(fixture.worktree, before, fields, "en");
    expect(description).toContain("config.worktree");
    expect(description).not.toContain("/bin/true");
  });

  it("detects a .git that replaces a removed one in a parent-less main working tree", () => {
    const before = captureAgentGitStateSnapshot(fixture.repo);
    rmSync(join(fixture.repo, ".git"), { recursive: true, force: true });
    redirectDotGit(fixture, fixture.repo);

    expect(changedAgentGitStateFields(fixture.repo, before)).toEqual(["git-dir"]);
    expect(existsSync(fixture.marker)).toBe(false);
  });

  it("checks product worktrees and qualifies the field with the repository name", () => {
    const product = join(fixture.base, "product-worktree");
    git(fixture.repo, "worktree", "add", "-b", "exec/pjr-0001-product", product);
    const before = captureAgentGitStateAcrossRepos([
      { root: fixture.worktree },
      { name: "cli", root: product },
    ]);
    redirectDotGit(fixture, product);

    const changes = changedAgentGitPointerAcrossRepos(before);
    expect(qualifiedGitStateFields(changes)).toEqual(["cli:git-dir"]);
    expect(gitResult(product, ["status", "--porcelain"]).status).toBe(128);
    expect(gitResult(fixture.worktree, ["status", "--porcelain"]).status).toBe(0);
    expect(existsSync(fixture.marker)).toBe(false);
  });

  it("refuses a redirected worktree when a later command looks it up", () => {
    redirectDotGit(fixture);

    // A new process has no snapshot and no refused roots: the lookup itself has to stop.
    expect(() => findExecWorktree(fixture.repo, "pjr-0001-pointer")).toThrow(
      /worktree-git-pointer: .*not under/su,
    );
    expect(gitResult(fixture.worktree, ["status", "--porcelain"]).status).toBe(128);
    expect(existsSync(fixture.marker)).toBe(false);
  });

  it("refuses a worktree inside the main working tree whose .git was removed", () => {
    // With the worktree base inside the repository, the parent's `.git` is the nearest one.
    const inner = join(fixture.repo, "worktrees", "inner");
    git(fixture.repo, "worktree", "add", "-b", "exec/pjr-0001-inner", inner);
    expect(linkedWorktreeGitPointerProblem(fixture.repo, inner)).toBeUndefined();
    expect(findExecWorktree(fixture.repo, "pjr-0001-inner")?.path).toBe(inner);
    // The main working tree itself stays in order.
    expect(linkedWorktreeGitPointerProblem(fixture.repo, fixture.repo)).toBeUndefined();

    rmSync(join(inner, ".git"), { force: true });

    // Git run there would act on the main repository.
    expect(git(inner, "rev-parse", "--show-toplevel")).toBe(fixture.repo);
    expect(linkedWorktreeGitPointerProblem(fixture.repo, inner)).toContain("is missing");
    expect(() => findExecWorktree(fixture.repo, "pjr-0001-inner")).toThrow(
      /worktree-git-pointer: .*is missing/su,
    );
    expect(gitResult(inner, ["status", "--porcelain"]).status).toBe(128);
  });

  it("refuses a worktree whose .git was removed", () => {
    rmSync(join(fixture.worktree, ".git"), { force: true });

    expect(() => findExecWorktree(fixture.repo, "pjr-0001-pointer")).toThrow(
      /worktree-git-pointer: .*is missing/su,
    );
  });
});
