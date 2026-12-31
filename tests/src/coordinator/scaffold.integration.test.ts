import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { registerConfigCommands } from "../../../src/commands/config.js";
import { registerCoordinatorCommands } from "../../../src/commands/coordinator.js";
import type { CoordinatorCollectResult } from "../../../src/coordinator/collect.js";
import {
  registerProjectAddCommand,
  registerProjectPrepareCommand,
} from "../../../src/project/command.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { gitEnvironment } from "../../../src/shared/git.js";

// <base>/hub-specdojo             主の作業ツリー（main）。統括のファイルと宣言を置く
// <base>/hub-specdojo-<project>   `project prepare` が作る作業ツリー

const originalCwd = process.cwd();
let base: string;
let repo: string;

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`${args.join(" ")}: ${result.stdout}\n${result.stderr}`);
  return result.stdout.trimEnd();
}

async function run(cwd: string, ...args: string[]): Promise<string> {
  process.chdir(cwd);
  process.exitCode = undefined;
  const stdout: string[] = [];
  const stderr: string[] = [];
  const out = vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    stdout.push(String(chunk));
    return true;
  });
  const err = vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
    stderr.push(String(chunk));
    return true;
  });
  try {
    const program = new Command().exitOverride();
    const project = program.command("project");
    registerProjectAddCommand(project);
    registerProjectPrepareCommand(project);
    registerConfigCommands(program);
    registerCoordinatorCommands(program);
    registerRegisterCommands(program);
    await program.parseAsync(args, { from: "user" });
    expect(process.exitCode ?? 0, `${args.join(" ")}\n${stderr.join("")}`).toBe(0);
    return stdout.join("");
  } finally {
    out.mockRestore();
    err.mockRestore();
    process.exitCode = undefined;
  }
}

beforeEach(() => {
  vi.stubEnv("SPECDOJO_PROJECT", undefined);
  base = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-coordinator-scaffold-")));
  repo = join(base, "hub-specdojo");
  mkdirSync(join(repo, ".specdojo"), { recursive: true });
  git(repo, "init", "--quiet", "--initial-branch=main");
  writeFileSync(
    join(repo, ".specdojo/specdojo.config.json"),
    `${JSON.stringify({ version: 1, projects: {} }, null, 2)}\n`,
  );
  writeFileSync(join(repo, ".gitignore"), ".specdojo/specdojo.local.config.json\n");
  writeFileSync(
    join(repo, ".specdojo/specdojo.local.config.json"),
    JSON.stringify({ version: 1, user: { nickname: "alice" } }),
  );
  writeFileSync(join(repo, "package.json"), '{ "name": "hub-specdojo" }\n');
});

afterEach(() => {
  process.chdir(originalCwd);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(base, { recursive: true, force: true });
});

it("lets coordinator collect read every managed project after the scaffold", async () => {
  const managed = ["prj-0001", "prj-0002"];
  for (const project of ["prj-0000", ...managed]) {
    await run(repo, "project", "add", "--project", project, "--name", `Name ${project}`);
  }

  await run(
    repo,
    ...["config", "scaffold", "--coordinator", "--project", "prj-0000", "--provider", "claude"],
    ...managed.flatMap((project) => ["--manages", project]),
  );

  // 宣言と共通のファイルは main に置き、project の文書は main に入れない。
  expect(existsSync(join(repo, ".specdojo/claude/settings.coordinator.json"))).toBe(true);
  git(repo, "add", "-A", "--", ".", ":!docs");
  git(repo, "commit", "--quiet", "-m", "config");
  for (const project of ["prj-0000", ...managed]) {
    await run(repo, "project", "prepare", "--project", project);
  }
  for (const project of managed) {
    const tree = join(base, `hub-specdojo-${project}`);
    git(tree, "add", "-A");
    git(tree, "commit", "--quiet", "-m", "prepare");
    await run(
      tree,
      ...["register", "add", "--type", "todo", "--title", `Item of ${project}`],
      ...["--topic", "first-item", "--by", "alice", "--commit"],
    );
  }

  const result = JSON.parse(
    await run(repo, "coordinator", "collect", "--project", "prj-0000", "--format", "json"),
  ) as CoordinatorCollectResult;

  expect(result.projects.map(({ label, status }) => [label, status])).toEqual([
    ["prj-0001", "read"],
    ["prj-0002", "read"],
  ]);
  expect(result.rows.map((row) => "title" in row && row.title)).toEqual([
    "Item of prj-0001",
    "Item of prj-0002",
  ]);
}, 120_000);
