import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gitExecutionPath } from "../../../src/git/git.js";
import { resolveProject } from "../../../src/grade/targets.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";
import { checkedOutBranch, selectProject } from "../../../src/shared/project-selection.js";
import { loadConfig } from "../../../src/shared/specdojo-config.js";

// <base>/main     main working tree
// <base>/linked   linked working tree of the same repository
let base: string;
let main: string;
let linked: string;

function git(cwd: string, ...args: string[]): void {
  execFileSync("git", args, { cwd, env: gitEnvironment(), stdio: "pipe" });
}

function commitConfig(root: string): void {
  mkdirSync(join(root, ".specdojo"), { recursive: true });
  const project = (id: string) => ({
    base_path: `docs/ja/projects/${id}`,
    execution_path: "execution",
  });
  writeFileSync(
    join(root, ".specdojo/specdojo.config.json"),
    JSON.stringify({
      version: 1,
      current_project: "prj-0001",
      projects: { "prj-0001": project("prj-0001"), "prj-0002": project("prj-0002") },
    }),
  );
  git(root, "add", "-A");
  git(root, "commit", "--quiet", "-m", "init");
}

function select(root: string): ReturnType<typeof selectProject> {
  return selectProject(loadConfig(root).config, undefined, root);
}

beforeEach(() => {
  vi.stubEnv("SPECDOJO_PROJECT", undefined);
  base = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-project-selection-it-")));
  main = join(base, "main");
  linked = join(base, "linked");
  mkdirSync(main);
  git(main, "init", "--quiet", "--initial-branch=project/prj-0001/develop");
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(base, { recursive: true, force: true });
});

describe("project selection by the branch of a real repository", () => {
  it("selects by the branch of the working tree that is read", () => {
    commitConfig(main);
    git(main, "worktree", "add", "--quiet", "-b", "exec/prj-0002-PJR-ABCD", linked);

    expect(select(main)).toEqual({ projectId: "prj-0001", source: "branch" });
    expect(select(linked)).toEqual({ projectId: "prj-0002", source: "branch" });
    expect(gitExecutionPath(linked)).toBe(join(linked, "docs/ja/projects/prj-0002/execution"));
    expect(resolveProject(undefined, linked).id).toBe("prj-0002");
  });

  it("follows a switch of the branch, and packed refs", () => {
    commitConfig(main);
    git(main, "switch", "--quiet", "-c", "feature/prj-0002/topic");
    expect(select(main)?.projectId).toBe("prj-0002");

    git(main, "pack-refs", "--all");
    expect(select(main)).toEqual({ projectId: "prj-0002", source: "branch" });
  });

  it("uses current_project with a detached HEAD", () => {
    commitConfig(main);
    git(main, "switch", "--quiet", "-c", "feature/prj-0002/topic");
    git(main, "switch", "--quiet", "--detach");

    expect(select(main)).toEqual({ projectId: "prj-0001", source: "current_project" });
  });

  it("uses current_project on a branch without a commit", () => {
    commitConfig(main);
    git(main, "switch", "--quiet", "--orphan", "feature/prj-0002/topic");
    mkdirSync(join(main, ".specdojo"), { recursive: true });
    writeFileSync(
      join(main, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: "prj-0001",
        projects: { "prj-0001": {}, "prj-0002": {} },
      }),
    );

    expect(select(main)).toEqual({ projectId: "prj-0001", source: "current_project" });
  });

  it("reads the branch of a repository in the reftable format", ({ skip }) => {
    const reftable = join(base, "reftable");
    mkdirSync(reftable);
    try {
      git(reftable, "init", "--quiet", "--ref-format=reftable", "--initial-branch=main");
    } catch {
      skip("this Git does not support the reftable format");
    }
    git(reftable, "switch", "--quiet", "-c", "feature/prj-0002/topic");
    expect(checkedOutBranch(reftable)).toBeUndefined();

    commitConfig(reftable);
    expect(select(reftable)).toEqual({ projectId: "prj-0002", source: "branch" });
  });
});
