import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { agentEnvironment } from "../../../src/exec/run/agent.js";
import { worktreeBuildEnvironment } from "../../../src/exec/worktree.js";
import { gitEnvironment } from "../../../src/shared/git.js";
import { LOCAL_CONFIG_ENV } from "../../../src/shared/local-config.js";

const sourceRoot = process.cwd();
let parent: string;
let main: string;
let worktree: string;

function git(cwd: string, ...args: string[]): void {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    env: gitEnvironment(),
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.status !== 0) throw new Error(`git ${args.join(" ")}: ${result.stderr}`);
}

function writeJson(path: string, value: unknown): void {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function runCli(cwd: string, env: NodeJS.ProcessEnv, ...args: string[]) {
  return spawnSync(
    process.execPath,
    [
      join(sourceRoot, "node_modules/tsx/dist/cli.mjs"),
      join(sourceRoot, "src/specdojo.ts"),
      ...args,
    ],
    { cwd, env, encoding: "utf8" },
  );
}

beforeEach(() => {
  // main/ and wt/ sit beside the repositories, so "../<name>" resolves from either checkout.
  parent = mkdtempSync(join(tmpdir(), "specdojo-local-config-int-"));
  main = join(parent, "main");
  worktree = join(parent, "wt");
  for (const name of ["main", "app1", "app1-alt", "app1-wt", "app1-env", "tools"]) {
    mkdirSync(join(parent, name));
  }
  git(main, "init", "-b", "main");
  writeJson(join(main, ".specdojo", "specdojo.config.json"), {
    version: 1,
    current_project: "prj-0001",
    projects: { "prj-0001": { repos: [{ name: "app1", path: "../app1" }] } },
  });
  writeFileSync(join(main, ".gitignore"), ".specdojo/specdojo.local.config.json\n", "utf8");
  git(main, "add", ".");
  git(main, "commit", "-m", "test: initial");
  git(main, "worktree", "add", "-b", "exec/task-1", worktree);
});

afterEach(() => {
  rmSync(parent, { recursive: true, force: true });
});

describe("local config across real Git worktrees", () => {
  it("reads only the main file and keeps config show output unchanged when the worktree has no file", () => {
    const mainLocal = join(main, ".specdojo", "specdojo.local.config.json");
    writeJson(mainLocal, {
      version: 1,
      projects: { "prj-0001": { repos: [{ name: "app1", path: "../app1-alt" }] } },
    });

    const fromMain = runCli(main, gitEnvironment(), "config", "show");
    expect(fromMain.status).toBe(0);
    expect(fromMain.stdout).toContain(`local-config: ${mainLocal}\n`);
    expect(fromMain.stdout).toContain("  repo app1: ../app1-alt (local; shared: ../app1)\n");

    const fromWorktree = runCli(worktree, gitEnvironment(), "config", "show");
    expect(fromWorktree.status).toBe(0);
    expect(fromWorktree.stdout).toContain(`local-config: ${mainLocal}\n`);
    expect(fromWorktree.stdout).toContain("  repo app1: ../app1-alt (local; shared: ../app1)\n");
  });

  it("layers a linked worktree's file over the main file and reports each key's origin", () => {
    const mainLocal = join(main, ".specdojo", "specdojo.local.config.json");
    const wtLocal = join(worktree, ".specdojo", "specdojo.local.config.json");
    writeJson(mainLocal, {
      version: 1,
      projects: {
        "prj-0001": {
          repos: [
            { name: "app1", path: "../app1-alt" },
            { name: "tools", path: "../tools" },
          ],
        },
      },
    });
    writeJson(wtLocal, {
      version: 1,
      projects: {
        "prj-0001": {
          repos: [{ name: "app1", path: "../app1-wt" }],
        },
      },
    });

    const result = runCli(worktree, gitEnvironment(), "config", "show");

    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(`local-config: ${mainLocal} (main)\n`);
    expect(result.stdout).toContain(`local-config: ${wtLocal} (worktree)\n`);
    expect(result.stdout).toContain("  repo app1: ../app1-wt (local: worktree; shared: ../app1)\n");
    expect(result.stdout).toContain("  repo tools: ../tools (local: main; added)\n");
  });

  it("prioritizes SPECDOJO_LOCAL_CONFIG over both the worktree's file and the main file", () => {
    writeJson(join(main, ".specdojo", "specdojo.local.config.json"), {
      version: 1,
      projects: { "prj-0001": { repos: [{ name: "app1", path: "../app1-alt" }] } },
    });
    writeJson(join(worktree, ".specdojo", "specdojo.local.config.json"), {
      version: 1,
      projects: { "prj-0001": { repos: [{ name: "app1", path: "../app1-wt" }] } },
    });
    const envLocal = join(parent, "override", ".specdojo", "specdojo.local.config.json");
    writeJson(envLocal, {
      version: 1,
      projects: { "prj-0001": { repos: [{ name: "app1", path: "../app1-env" }] } },
    });

    const result = runCli(
      worktree,
      { ...gitEnvironment(), [LOCAL_CONFIG_ENV]: envLocal },
      "config",
      "show",
    );

    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(`local-config: ${envLocal} (env)\n`);
    expect(result.stdout).toContain("  repo app1: ../app1-env (local: env; shared: ../app1)\n");
  });

  it("supports separate external_projects.<alias>.path values between main (prj-0002) and worktree (prj-0001)", () => {
    const specdojoMain = join(parent, "specdojo");
    const specdojoPrj1 = join(parent, "specdojo-prj-0001");
    for (const dir of [specdojoMain, join(parent, "cust-main"), join(parent, "cust-wt")]) {
      mkdirSync(dir, { recursive: true });
    }

    // Main working tree hosts prj-0002.
    git(specdojoMain, "init", "-b", "project/prj-0002/develop");
    writeFileSync(join(specdojoMain, ".gitignore"), ".specdojo/specdojo.local.config.json\n");
    writeJson(join(specdojoMain, ".specdojo", "specdojo.config.json"), {
      version: 1,
      current_project: "prj-0002",
      projects: { "prj-0002": { base_path: "docs/ja/projects/prj-0002" } },
      external_projects: {
        "prj-0001": { path: "../specdojo-prj-0001", project_id: "prj-0001" },
        customer: { path: "../cust-main", project_id: "prj-cust" },
      },
    });
    git(specdojoMain, "add", ".");
    git(specdojoMain, "commit", "-m", "test: prj-0002 config");

    // Create project/prj-0001/develop branch with prj-0001 config and check it out in ../specdojo-prj-0001.
    git(specdojoMain, "checkout", "-b", "project/prj-0001/develop");
    writeJson(join(specdojoMain, ".specdojo", "specdojo.config.json"), {
      version: 1,
      current_project: "prj-0001",
      projects: { "prj-0001": { base_path: "docs/ja/projects/prj-0001" } },
      external_projects: {
        "prj-0002": { path: "../specdojo-prj-0002", project_id: "prj-0002" },
        customer: { path: "../cust-main", project_id: "prj-cust" },
      },
    });
    git(specdojoMain, "add", ".");
    git(specdojoMain, "commit", "-m", "test: prj-0001 config");
    git(specdojoMain, "checkout", "project/prj-0002/develop");
    git(specdojoMain, "worktree", "add", specdojoPrj1, "project/prj-0001/develop");

    // Main overrides customer -> ../cust-main; worktree overrides prj-0002 -> ../specdojo and customer -> ../cust-wt.
    writeJson(join(specdojoMain, ".specdojo", "specdojo.local.config.json"), {
      version: 1,
      external_projects: {
        customer: { path: "../cust-main" },
      },
    });
    writeJson(join(specdojoPrj1, ".specdojo", "specdojo.local.config.json"), {
      version: 1,
      external_projects: {
        "prj-0002": { path: "../specdojo" },
        customer: { path: "../cust-wt" },
      },
    });

    const mainShow = runCli(specdojoMain, gitEnvironment(), "config", "show");
    expect(mainShow.stderr).toBe("");
    expect(mainShow.status).toBe(0);
    expect(mainShow.stdout).toContain("project: prj-0002\n");
    expect(mainShow.stdout).toContain("  external prj-0001: ../specdojo-prj-0001 (shared)\n");
    expect(mainShow.stdout).toContain(
      "  external customer: ../cust-main (local; shared: ../cust-main)\n",
    );

    const wtShow = runCli(specdojoPrj1, gitEnvironment(), "config", "show");
    expect(wtShow.stderr).toBe("");
    expect(wtShow.status).toBe(0);
    expect(wtShow.stdout).toContain("project: prj-0001\n");
    expect(wtShow.stdout).toContain(
      "  external prj-0002: ../specdojo (local: worktree; shared: ../specdojo-prj-0002)\n",
    );
    expect(wtShow.stdout).toContain(
      "  external customer: ../cust-wt (local: worktree; shared: ../cust-main)\n",
    );
  });
});

describe("local config in a task worktree child process", () => {
  it("applies the main tree's local config passed by environment and ignores the task worktree's file", () => {
    const mainLocal = join(main, ".specdojo", "specdojo.local.config.json");
    writeJson(mainLocal, {
      version: 1,
      projects: {
        "prj-0001": {
          repos: [
            { name: "app1", path: "../app1-alt" },
            { name: "tools", path: "../tools" },
          ],
        },
      },
    });
    // An agent could leave a same-named file in its task worktree; the child must not read it.
    writeJson(join(worktree, ".specdojo", "specdojo.local.config.json"), {
      version: 1,
      projects: { "prj-0001": { repos: [{ name: "evil", path: ".." }] } },
    });

    const result = runCli(worktree, worktreeBuildEnvironment(worktree, main), "config", "show");

    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(`local-config: ${mainLocal} (env)\n`);
    expect(result.stdout).toContain("  repo app1: ../app1-alt (local: env; shared: ../app1)\n");
    expect(result.stdout).toContain("  repo tools: ../tools (local: env; added)\n");
    expect(result.stdout).not.toContain("evil");
  });

  it("ignores a file placed in the task worktree even when the invoking tree has no local config", () => {
    writeJson(join(worktree, ".specdojo", "specdojo.local.config.json"), {
      version: 1,
      projects: { "prj-0001": { repos: [{ name: "evil", path: ".." }] } },
    });

    const result = runCli(worktree, worktreeBuildEnvironment(worktree), "config", "show");

    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("local-config: none\n");
    expect(result.stdout).toContain("  repo app1: ../app1 (shared)\n");
    expect(result.stdout).not.toContain("evil");
  });

  it("passes the invoking permanent worktree's layered config to a task worktree child and ignores the task worktree's file", () => {
    const permWorktree = join(parent, "perm-wt");
    git(main, "worktree", "add", "-b", "project/prj-0001/develop", permWorktree);
    const mainLocal = join(main, ".specdojo", "specdojo.local.config.json");
    const permLocal = join(permWorktree, ".specdojo", "specdojo.local.config.json");
    writeJson(mainLocal, {
      version: 1,
      projects: {
        "prj-0001": {
          repos: [
            { name: "app1", path: "../app1-alt" },
            { name: "tools", path: "../tools" },
          ],
        },
      },
    });
    writeJson(permLocal, {
      version: 1,
      projects: {
        "prj-0001": {
          repos: [{ name: "app1", path: "../app1-wt" }],
        },
      },
    });
    writeJson(join(worktree, ".specdojo", "specdojo.local.config.json"), {
      version: 1,
      projects: { "prj-0001": { repos: [{ name: "evil", path: ".." }] } },
    });

    const childEnv = agentEnvironment(
      permWorktree,
      worktree,
      join(permWorktree, "schedule"),
      join(permWorktree, "execution"),
    );
    const result = runCli(worktree, childEnv, "config", "show");

    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(`local-config: ${mainLocal} (env)\n`);
    expect(result.stdout).toContain(`local-config: ${permLocal} (env)\n`);
    expect(result.stdout).toContain("  repo app1: ../app1-wt (local: env; shared: ../app1)\n");
    expect(result.stdout).toContain("  repo tools: ../tools (local: env; added)\n");
    expect(result.stdout).not.toContain("evil");
  });
});
