import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  registerProjectAddCommand,
  registerProjectPrepareCommand,
} from "../../../src/project/command.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { gitEnvironment } from "../../../src/shared/git.js";
import { loadConfig } from "../../../src/shared/specdojo-config.js";

// <base>/app-specdojo             主の作業ツリー（main）
// <base>/app-specdojo-<project>   `project prepare` が作る作業ツリー
// <base>/app1                     変更対象のリポジトリ（develop）

const originalCwd = process.cwd();
let base: string;
let repo: string;

type Result = { code: number; stdout: string; stderr: string };

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`${args.join(" ")}: ${result.stdout}\n${result.stderr}`);
  return result.stdout.trimEnd();
}

async function run(cwd: string, ...args: string[]): Promise<Result> {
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
    registerRegisterCommands(program);
    await program.parseAsync(args, { from: "user" });
    return {
      code: Number(process.exitCode ?? 0),
      stdout: stdout.join(""),
      stderr: stderr.join(""),
    };
  } finally {
    out.mockRestore();
    err.mockRestore();
    process.exitCode = undefined;
  }
}

async function succeed(cwd: string, ...args: string[]): Promise<string> {
  const result = await run(cwd, ...args);
  expect(result.code, result.stderr).toBe(0);
  return result.stdout;
}

function treeOf(project: string): string {
  return join(base, `app-specdojo-${project}`);
}

function documents(project: string): string {
  return join("docs/ja/projects", project);
}

function writeConfig(config: Record<string, unknown>): void {
  mkdirSync(join(repo, ".specdojo"), { recursive: true });
  writeFileSync(
    join(repo, ".specdojo/specdojo.config.json"),
    `${JSON.stringify({ version: 1, output_locale: "en", ...config }, null, 2)}\n`,
  );
}

function commitAll(cwd: string, message: string): void {
  git(cwd, "add", "-A");
  git(cwd, "commit", "--quiet", "-m", message);
}

/** 設定に prj-0001 があり、`main` に commit された状態にする。 */
async function commitOneProject(): Promise<void> {
  await succeed(repo, "project", "add", "--project", "prj-0001", "--name", "First");
  commitAll(repo, "config");
}

/** 参照・作業ツリーの一覧・置き場の中身。何も作っていないことを比べる。 */
function snapshot(): string {
  return [
    git(repo, "for-each-ref", "--format=%(refname) %(objectname)"),
    git(repo, "worktree", "list", "--porcelain"),
    git(repo, "status", "--porcelain", "--ignored", "--untracked-files=all"),
    readdirSync(base).sort().join("\n"),
  ].join("\n--\n");
}

beforeEach(() => {
  vi.stubEnv("SPECDOJO_PROJECT", undefined);
  base = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-project-setup-")));
  repo = join(base, "app-specdojo");
  mkdirSync(repo);
  git(repo, "init", "--quiet", "--initial-branch=main");
  writeConfig({ projects: {} });
  writeFileSync(join(repo, ".gitignore"), ".specdojo/specdojo.local.config.json\n");
  writeFileSync(
    join(repo, ".specdojo/specdojo.local.config.json"),
    JSON.stringify({ version: 1, user: { nickname: "alice" } }),
  );
});

afterEach(() => {
  process.chdir(originalCwd);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(base, { recursive: true, force: true });
});

describe("project add and project prepare", () => {
  it("prepares three projects whose working trees file items without --project", async () => {
    const projects = ["prj-0001", "prj-0002", "prj-0003"];
    for (const project of projects) {
      await succeed(repo, "project", "add", "--project", project, "--name", `Name ${project}`);
    }
    commitAll(repo, "config");

    for (const project of projects) {
      await succeed(repo, "project", "prepare", "--project", project);
    }

    for (const project of projects) {
      const tree = treeOf(project);
      expect(git(tree, "branch", "--show-current")).toBe(`project/${project}/develop`);
      expect(git(tree, "rev-parse", "HEAD")).toBe(git(repo, "rev-parse", "main"));
      const roster = readFileSync(
        join(tree, documents(project), "030-project-management/pm-members.yaml"),
        "utf8",
      );
      expect(roster).toContain("nickname: alice");
      expect(roster).toContain(`Name ${project}`);

      const arguments_ = ["--type", "todo", "--title", "First item", "--topic", "first-item"];
      await succeed(tree, "register", "add", ...arguments_, "--by", "alice");

      const tickets = readdirSync(
        join(tree, documents(project), "controls/project-register"),
      ).filter((name) => name.endsWith("-first-item.md"));
      expect(tickets).toHaveLength(1);
    }
    // project の文書は、主の作業ツリー（main）には置かない。
    expect(existsSync(join(repo, "docs"))).toBe(false);
    expect(git(repo, "status", "--porcelain")).toBe("");
    for (const project of projects) {
      const others = projects.filter((other) => other !== project);
      for (const other of others) {
        expect(existsSync(join(treeOf(project), documents(other)))).toBe(false);
      }
    }
  });

  it("checks the product repository and its branch before writing", async () => {
    const app = join(base, "app1");
    mkdirSync(app);
    const add = (...args: string[]): Promise<Result> =>
      run(repo, "project", "add", "--project", "prj-0001", "--name", "First", ...args);
    const configPath = join(repo, ".specdojo/specdojo.config.json");
    const original = readFileSync(configPath, "utf8");

    const notGit = await add("--repo", "app1=../app1");
    expect(notGit.code).toBe(1);
    expect(notGit.stderr).toContain("is not the top level of a Git repository");

    git(app, "init", "--quiet", "--initial-branch=develop");
    git(app, "commit", "--quiet", "--allow-empty", "-m", "init");
    const noBranch = await add("--repo", "app1=../app1", "--repo-branch", "app1=release");
    expect(noBranch.code).toBe(1);
    expect(noBranch.stderr).toContain("has no local branch release");
    expect(readFileSync(configPath, "utf8")).toBe(original);

    const added = await add("--repo", "app1=../app1", "--repo-branch", "app1=develop");
    expect(added.code, added.stderr).toBe(0);
    expect(loadConfig(repo).config!.projects["prj-0001"]!.repos).toEqual([
      { name: "app1", path: "../app1", integration_branch: "develop" },
    ]);
  });
});

describe("project prepare", () => {
  it("shows the branch, working tree and files with --dry-run without creating them", async () => {
    await commitOneProject();
    const before = snapshot();

    const output = await succeed(repo, "project", "prepare", "--project", "prj-0001", "--dry-run");

    expect(output).toContain("project/prj-0001/develop (from main)");
    expect(output).toContain(treeOf("prj-0001"));
    expect(output).toContain("030-project-management/pm-members.yaml");
    expect(output).toContain("generated/pjr-index.md");
    expect(snapshot()).toBe(before);
  });

  it("continues from what is left and keeps what exists", async () => {
    await commitOneProject();
    // ブランチを作った後、置き場がふさがっていて止まった状態を作る。
    git(repo, "branch", "project/prj-0001/develop", "main");
    const tree = treeOf("prj-0001");
    mkdirSync(tree);
    writeFileSync(join(tree, "mine.txt"), "mine\n");
    const before = snapshot();

    const blocked = await run(repo, "project", "prepare", "--project", "prj-0001");
    expect(blocked.code).toBe(1);
    expect(blocked.stderr).toContain("Something else already exists");
    expect(snapshot()).toBe(before);

    rmSync(tree, { recursive: true });
    const resumed = await succeed(repo, "project", "prepare", "--project", "prj-0001");
    expect(resumed).toContain("Integration branch: already exists");
    expect(resumed).toContain("Working tree: created");

    // 書き換えた名簿は残し、消えた表示だけを作り直す。
    const members = join(tree, documents("prj-0001"), "030-project-management/pm-members.yaml");
    const index = join(
      tree,
      documents("prj-0001"),
      "controls/project-register/generated/pjr-index.md",
    );
    const edited = readFileSync(members, "utf8").replace("display_name: alice", "display_name: A");
    writeFileSync(members, edited);
    rmSync(index);
    const again = await succeed(repo, "project", "prepare", "--project", "prj-0001");
    expect(again).toContain("Working tree: already exists");
    expect(readFileSync(members, "utf8")).toBe(edited);
    expect(existsSync(index)).toBe(true);
    expect(git(repo, "rev-parse", "project/prj-0001/develop")).toBe(git(repo, "rev-parse", "main"));
  });

  it("can put the working tree elsewhere or leave it out", async () => {
    await commitOneProject();
    const place = join(base, "trees/first");

    await succeed(repo, "project", "prepare", "--project", "prj-0001", "--worktree-path", place);
    expect(git(place, "branch", "--show-current")).toBe("project/prj-0001/develop");

    await succeed(repo, "project", "add", "--project", "prj-0002", "--name", "Second");
    commitAll(repo, "second");
    const omitted = ["project", "prepare", "--project", "prj-0002", "--no-worktree"];
    const first = await succeed(repo, ...omitted);
    expect(first).toContain("git switch project/prj-0002/develop");
    expect(existsSync(treeOf("prj-0002"))).toBe(false);

    git(repo, "switch", "--quiet", "project/prj-0002/develop");
    await succeed(repo, ...omitted);
    expect(
      existsSync(join(repo, documents("prj-0002"), "030-project-management/pm-members.yaml")),
    ).toBe(true);
  });

  it("creates nothing when main does not have the project yet", async () => {
    commitAll(repo, "empty config");
    await succeed(repo, "project", "add", "--project", "prj-0001", "--name", "First");
    git(repo, "switch", "--quiet", "-c", "add-project");
    commitAll(repo, "add prj-0001");
    const before = snapshot();

    const result = await run(repo, "project", "prepare", "--project", "prj-0001");

    expect(result.code).toBe(1);
    expect(result.stderr).toContain("The config in main has no project prj-0001");
    expect(snapshot()).toBe(before);

    await succeed(
      repo,
      ...["project", "prepare", "--project", "prj-0001", "--start-point", "add-project"],
    );
    expect(git(treeOf("prj-0001"), "rev-parse", "HEAD")).toBe(
      git(repo, "rev-parse", "add-project"),
    );
  });

  it("starts from the current commit without main, and stops without a commit", async () => {
    git(repo, "symbolic-ref", "HEAD", "refs/heads/trunk");
    await succeed(repo, "project", "add", "--project", "prj-0001", "--name", "First");

    const noCommit = await run(repo, "project", "prepare", "--project", "prj-0001");
    expect(noCommit.code).toBe(1);
    expect(noCommit.stderr).toContain("There is no commit yet");

    commitAll(repo, "config");
    const output = await succeed(repo, "project", "prepare", "--project", "prj-0001");
    expect(output).toContain("(from the current commit)");
    expect(git(treeOf("prj-0001"), "rev-parse", "HEAD")).toBe(git(repo, "rev-parse", "trunk"));
  });

  it("takes over an integration branch that only a remote has", async () => {
    await commitOneProject();
    const remote = join(base, "remote.git");
    git(base, "init", "--quiet", "--bare", remote);
    git(repo, "remote", "add", "origin", remote);
    git(repo, "switch", "--quiet", "-c", "project/prj-0001/develop");
    git(repo, "commit", "--quiet", "--allow-empty", "-m", "work of others");
    git(repo, "push", "--quiet", "origin", "project/prj-0001/develop");
    const tip = git(repo, "rev-parse", "HEAD");
    git(repo, "switch", "--quiet", "main");
    git(repo, "branch", "--quiet", "-D", "project/prj-0001/develop");

    await succeed(repo, "project", "prepare", "--project", "prj-0001");

    expect(git(treeOf("prj-0001"), "rev-parse", "HEAD")).toBe(tip);
  });

  it("shows the steps for sync without pushing or creating the sync branch", async () => {
    writeConfig({
      projects: {
        "prj-0001": {
          base_path: documents("prj-0001"),
          project_register_path: "controls/project-register",
          sync: { enabled: true },
        },
      },
    });
    commitAll(repo, "config");
    const remote = join(base, "remote.git");
    git(base, "init", "--quiet", "--bare", remote);
    git(repo, "remote", "add", "origin", remote);

    const output = await succeed(repo, "project", "prepare", "--project", "prj-0001");

    expect(output).toContain("register branch-push --project prj-0001");
    expect(output).toContain("members_path of projects.prj-0001");
    expect(git(remote, "for-each-ref")).toBe("");
    expect(git(repo, "for-each-ref", "--format=%(refname)", "refs/heads")).not.toContain("sync");
  });

  it("asks for a nickname before creating anything, and saves the given one", async () => {
    rmSync(join(repo, ".specdojo/specdojo.local.config.json"));
    await commitOneProject();
    const before = snapshot();

    const missing = await run(repo, "project", "prepare", "--project", "prj-0001");
    expect(missing.code).toBe(1);
    expect(missing.stderr).toContain("--nickname");
    expect(snapshot()).toBe(before);

    await succeed(repo, "project", "prepare", "--project", "prj-0001", "--nickname", "bob");
    expect(loadConfig(treeOf("prj-0001")).userNickname).toBe("bob");

    await succeed(repo, "project", "add", "--project", "prj-0002", "--name", "Second");
    commitAll(repo, "second");
    const other = await run(
      repo,
      ...["project", "prepare", "--project", "prj-0002", "--nickname", "carol"],
    );
    expect(other.code).toBe(1);
    expect(other.stderr).toContain('differs from "bob"');
    expect(existsSync(treeOf("prj-0002"))).toBe(false);
  });

  it("rejects a project that is not in the config", async () => {
    await commitOneProject();

    const result = await run(repo, "project", "prepare", "--project", "prj-0009");

    expect(result.code).toBe(1);
    expect(result.stderr).toContain("project add --project prj-0009");
  });
});
