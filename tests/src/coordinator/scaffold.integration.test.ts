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
  collectBriefFacts,
  decideBrief,
  type BriefReport,
} from "../../../src/orchestrator/brief.js";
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

async function brief(project: string, cwd = repo): Promise<BriefReport> {
  process.chdir(cwd);
  return decideBrief(await collectBriefFacts({ project, rootDir: cwd }));
}

/** 案内された、空白を含む引数の無い git のコマンドを実行する。 */
function follow(command: string): void {
  git(repo, ...command.split(" ").slice(1), "--quiet");
}

function setupItems(report: BriefReport): Array<[string, string]> {
  const caution = report.cautions.find(({ kind }) => kind === "project-setup");
  return (caution?.items ?? []).map(({ id, title }) => [id, title]);
}

it("lets the brief lead the first setup of a coordinator to the first item", async () => {
  const managed = ["prj-0001", "prj-0002"];
  const projects = ["prj-0000", ...managed];
  for (const project of projects) {
    await run(repo, "project", "add", "--project", project, "--name", project, "--no-sync");
  }
  // 統括を宣言する前の設定では、何も数えない。
  expect(setupItems(await brief("prj-0000"))).toEqual([]);
  await run(
    repo,
    ...["config", "scaffold", "--coordinator", "--project", "prj-0000", "--provider", "claude"],
    ...managed.flatMap((project) => ["--manages", project]),
  );

  const uncommitted = await brief("prj-0000");
  expect(setupItems(uncommitted)).toEqual(projects.map((id) => [id, "config not in main"]));
  expect(uncommitted.next.command).toMatch(
    /^git add \. ":\(exclude\)docs\/ja\/projects\/prj-0000" && git commit /u,
  );
  expect(uncommitted.next.message).not.toContain("whether to use sync");
  // 管理される project は、自分の分だけを数える。
  expect(setupItems(await brief("prj-0001"))).toEqual([["prj-0001", "config not in main"]]);
  git(repo, "add", ".", ":(exclude)docs/ja/projects/prj-0000");
  git(repo, "commit", "--quiet", "-m", "config");
  expect(git(repo, "ls-files", "docs/ja/projects")).toBe("");

  const committed = await brief("prj-0000");
  expect(committed.next.command).toBe("git switch -c project/prj-0000/develop main");
  follow(committed.next.command);
  for (const project of projects) {
    const { next } = await brief("prj-0000");
    expect(next.command).toBe(`npx specdojo project prepare --project ${project}`);
    await run(repo, "project", "prepare", "--project", project);
  }
  expect(existsSync(join(base, "hub-specdojo-prj-0000"))).toBe(false);

  const prepared = await brief("prj-0000");
  expect(setupItems(prepared)).toEqual(projects.map((id) => [id, "uncommitted project files"]));
  // 統括の commit には、`config scaffold` が置いた運用メモも入る。
  expect(prepared.next.command).toContain("pm-orchestrator-playbook.md");
  for (const project of projects) {
    const tree = project === "prj-0000" ? repo : join(base, `hub-specdojo-${project}`);
    expect((await brief("prj-0000")).next.command).toContain(`git -C "${tree}" add -- `);
    git(tree, "add", "-A");
    git(tree, "commit", "--quiet", "-m", "prepare");
  }

  const ready = await brief("prj-0000");
  expect(setupItems(ready)).toEqual([]);
  expect(ready.stage.key).toBe("empty-register");
  expect(ready.next.command).toContain("register add --project prj-0000");
}, 120_000);

it("adds a coordinator later without moving the project that uses the repository folder", async () => {
  await run(repo, "project", "add", "--project", "prj-0001", "--name", "First", "--no-sync");
  git(repo, "add", ".");
  git(repo, "commit", "--quiet", "-m", "config");
  git(repo, "switch", "--quiet", "-c", "project/prj-0001/develop");
  await run(repo, "project", "prepare", "--project", "prj-0001");
  git(repo, "add", ".");
  git(repo, "commit", "--quiet", "-m", "prepare");

  git(repo, "switch", "--quiet", "-c", "feature/coordinator", "main");
  await run(repo, "project", "add", "--project", "prj-0000", "--name", "Hub", "--no-sync");
  await run(
    repo,
    ...["config", "scaffold", "--coordinator", "--project", "prj-0000", "--provider", "claude"],
    ...["--manages", "prj-0001"],
  );

  // すでに用意のある prj-0001 は数えず、`main` へ直接 commit する案内も出さない。
  const pending = await brief("prj-0000");
  expect(setupItems(pending)).toEqual([["prj-0000", "config not in main"]]);
  expect(pending.next.command).toBe("git diff main -- .specdojo/specdojo.config.json");
  expect(pending.next.message).toContain("on a branch cut from main");

  git(repo, "add", ".", ":(exclude)docs/ja/projects/prj-0000");
  git(repo, "commit", "--quiet", "-m", "coordinator");
  git(repo, "branch", "--force", "main", "feature/coordinator");
  git(repo, "switch", "--quiet", "project/prj-0001/develop");
  git(repo, "merge", "--quiet", "--no-edit", "main");

  expect((await brief("prj-0000")).next.command).toBe(
    "npx specdojo project prepare --project prj-0000",
  );
  await run(repo, "project", "prepare", "--project", "prj-0000");
  expect(git(join(base, "hub-specdojo-prj-0000"), "branch", "--show-current")).toBe(
    "project/prj-0000/develop",
  );
  expect(git(repo, "branch", "--show-current")).toBe("project/prj-0001/develop");
}, 120_000);
