import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveAgentReadLocation } from "../../../src/git/agent-read-scope.js";
import { AGENT_ROLE_ENV } from "../../../src/shared/agent-role.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";
import { withoutGitConfigOverrides } from "../../helpers/git-environment.js";

const entry = resolve("src/specdojo.ts");
const tsxLoader = import.meta.resolve("tsx");

let base = "";
const at = (...parts: string[]): string => join(base, ...parts);

function git(cwd: string, ...args: string[]): void {
  execFileSync("git", args, { cwd, env: gitEnvironment(), stdio: "ignore" });
}

function repository(name: string, files: Record<string, string> = {}): void {
  mkdirSync(at(name), { recursive: true });
  git(at(name), "init", "-q");
  for (const [path, content] of Object.entries({ "file.txt": `${name}\n`, ...files })) {
    mkdirSync(dirname(at(name, path)), { recursive: true });
    writeFileSync(at(name, path), content);
  }
  git(at(name), "add", ".");
  git(at(name), "commit", "-q", "-m", `commit of ${name}`);
}

// プロジェクト（main）と 2 つのプロダクト、宣言していないリポジトリと、それぞれの worktree。
beforeAll(() => {
  base = realpathSync.native(mkdtempSync(join(tmpdir(), "specdojo-agent-read-")));
  repository("main", {
    ".specdojo/specdojo.config.json": JSON.stringify({
      version: 1,
      current_project: "other",
      external_projects: {
        shared: { path: "../main-external", project_id: "shared" },
        separate: { path: "../external", project_id: "separate" },
        missing: { path: "../missing", project_id: "missing" },
      },
      projects: {
        p: {
          execution_path: "execution",
          repos: [
            { name: "app", path: "../app" },
            { name: "moved", path: "../before-move" },
            { name: "plain", path: "plain" },
          ],
        },
        other: { execution_path: "other-execution", repos: [{ name: "lib", path: "../lib" }] },
      },
    }),
    "plain/file.txt": "not a repository\n",
    "dashes.txt": "--\n",
  });
  for (const name of ["app", "moved", "added", "lib", "external", "undeclared"]) repository(name);
  writeFileSync(
    at("main/.specdojo/specdojo.local.config.json"),
    JSON.stringify({
      version: 1,
      projects: {
        p: {
          repos: [
            { name: "moved", path: "../moved" },
            { name: "added", path: "../added" },
          ],
        },
      },
    }),
  );
  mkdirSync(at("task"));
  git(at("main"), "worktree", "add", "-q", "-b", "task", at("task/project"));
  git(at("main"), "worktree", "add", "-q", "-b", "external", at("main-external"));
  git(at("app"), "worktree", "add", "-q", "-b", "task", at("task/app"));
  git(at("app"), "worktree", "add", "-q", "-b", "elsewhere", at("app-elsewhere"));
  mkdirSync(at("app/sub"));
  mkdirSync(at("not-a-repository"));
  symlinkSync(at("undeclared"), at("app/link-out"), "junction");
  symlinkSync(at("app"), at("link-in"), "junction");
  symlinkSync(at("app"), at("task/deep-link"), "junction");
  // 範囲の外のリポジトリで Git が index を読むと、この印のファイルができる。
  const fsmonitor = at("fsmonitor.sh");
  writeFileSync(fsmonitor, `#!/bin/sh\ntouch '${at("external-command-ran")}'\n`, { mode: 0o755 });
  for (const name of ["undeclared", "external"]) {
    git(at(name), "config", "core.fsmonitor", fsmonitor);
  }
  // 宣言したリポジトリの Git を指す `.git` だけを置いた、登録されていない場所。
  mkdirSync(at("forged"));
  writeFileSync(at("forged/.git"), `gitdir: ${at("app/.git")}\n`);
  mkdirSync(at("app/nested"));
  git(at("app/nested"), "init", "-q", "--bare", "bare.git");
});

afterAll(() => {
  rmSync(base, { recursive: true, force: true });
});

function read(target: string, cwd = "task/project", executionPath = "task/project/execution") {
  return resolveAgentReadLocation(target, {
    cwd: at(cwd),
    env: { SPECDOJO_EXECUTION_PATH: at(executionPath) },
  });
}

describe("work trees an agent can read with -C", () => {
  it.each([
    ["the product work tree of the task", "../app", "task/app"],
    ["the main checkout of a product", "../../app", "app"],
    ["a subdirectory of a product", "../../app/sub", "app/sub"],
    ["another work tree of a product", "../../app-elsewhere", "app-elsewhere"],
    ["the main checkout of the project", "../../main", "main"],
    ["the work tree it works in", ".", "task/project"],
    ["a repository whose path the local config replaces", "../../moved", "moved"],
    ["a repository the local config adds", "../../added", "added"],
    ["a symlink to a declared repository", "../../link-in", "app"],
  ])("reads %s", (_label, target, expected) => {
    expect(read(target)).toEqual({ path: at(expected) });
  });

  it("follows a symlink before applying .., as Git does", () => {
    // 文字列のまま畳むと task/app になる。
    expect(read("../deep-link/../app")).toEqual({ path: at("app") });
  });

  it("reads the project from a product work tree, and works without a task worktree", () => {
    expect(read("../project", "task/app")).toEqual({ path: at("task/project") });
    expect(read(at("main"), "app", "main/execution")).toEqual({ path: at("main") });
    expect(read("../app", "main", "main/execution")).toEqual({ path: at("app") });
  });

  it.each([
    ["an undeclared repository", "../../undeclared"],
    ["a repository declared only by another project", "../../lib"],
    ["a symlink that leaves a declared repository", "../../app/link-out"],
    ["a path that leaves a declared repository with ..", "../../app/../undeclared"],
    ["a directory outside any repository", "../../not-a-repository"],
    ["a missing directory", "../../missing"],
    ["a file", "file.txt"],
    ["an external project", "../../external"],
    ["an external project that shares the project's Git", "../../main-external"],
    ["a directory that only points at a declared Git directory", "../../forged"],
    ["a bare repository inside a declared one", "../../app/nested/bare.git"],
    ["a Git directory", "../../app/.git"],
  ])("refuses %s and says what can be read", (_label, target) => {
    const location = read(target);
    expect(location).toHaveProperty("refused");
    const { refused } = location as { refused: string };
    expect(refused).toContain(`project (${at("main")}), app (${at("app")})`);
  });

  it("decides the project from the running execution, not from another --project", () => {
    expect(
      resolveAgentReadLocation("../../lib", {
        cwd: at("task/project"),
        project: "other",
        env: { SPECDOJO_EXECUTION_PATH: at("task/project/execution") },
      }),
    ).toEqual({ refused: "--project other (this run works on p)" });
  });
});

function runGit(cwd: string, args: string[], role: string | undefined = "executor") {
  const env: NodeJS.ProcessEnv = {
    ...gitEnvironment(),
    SPECDOJO_EXECUTION_PATH: at("task/project/execution"),
    ...(role ? { [AGENT_ROLE_ENV]: role } : {}),
  };
  const result = spawnSync(process.execPath, ["--import", tsxLoader, entry, "git", "--", ...args], {
    cwd: at(cwd),
    env,
    encoding: "utf8",
  });
  return { status: result.status, stdout: result.stdout, output: result.stdout + result.stderr };
}

describe("output and pager options of a read command", () => {
  const output = (): string => `--output=${at("written")}`;
  const empty = "HEAD..HEAD";

  // それぞれ `--` を、オプションの値か、Git が並べ替える位置に置いた形と、つなげた短いオプション。
  it.each([
    ["grep -e --", () => ["grep", "-e", "--", `--open-files-in-pager=${at("pager.sh")}`]],
    ["grep -5O", () => ["grep", `-5O${at("pager.sh")}`, "main"]],
    [
      "diff --no-index -S --",
      () => ["diff", "--no-index", "-S", "--", output(), "file.txt", at("app/file.txt")],
    ],
    ["range-diff -S --", () => ["range-diff", empty, empty, "-S", "--", output()]],
    ["blame -- <file>", () => ["blame", "--", "file.txt", output()]],
  ] as const)("refuses %s for an agent and leaves it to a person", (_label, args) => {
    const marks = [at("written"), at("pager-ran")];
    writeFileSync(at("pager.sh"), `#!/bin/sh\ntouch '${at("pager-ran")}'\n`, { mode: 0o755 });
    for (const location of [[], ["-C", "."]]) {
      const refused = runGit("task/project", [...location, ...args()]);
      expect(refused.status, refused.output).toBe(1);
      expect(refused.output).toContain(`specdojo git refuses ${args()[0]} -`);
      expect(marks.filter((mark) => existsSync(mark))).toEqual([]);
    }
    // 人の環境では Git に渡り、実際に効く（拒まなければ起きることの対照でもある）。
    runGit("task/project", args(), "");
    expect(marks.filter((mark) => existsSync(mark))).toHaveLength(1);
    for (const mark of marks) rmSync(mark, { force: true });
  });

  it("keeps ordinary reads that use --", () => {
    const log = runGit("task/app", ["log", "--format=%s", "--", "file.txt"]);
    expect(log.status, log.output).toBe(0);
    expect(log.stdout).toBe("commit of app\n");
    const grep = runGit("task/app", ["grep", "-e", "app", "--", "file.txt"]);
    expect(grep.status, grep.output).toBe(0);
    expect(grep.stdout).toBe("file.txt:app\n");
  });
});

describe("files outside the work tree", () => {
  it.each([
    ["diff --no-index", () => ["diff", "--no-index", at("secret"), "/dev/null"]],
    ["diff <outside path>", () => ["diff", at("secret"), "/dev/null"]],
    ["blame --contents", () => ["blame", "--contents", at("secret"), "--", "file.txt"]],
  ] as const)("refuses %s for an agent and leaves it to a person", (_label, args) => {
    writeFileSync(at("secret"), "content outside\n");
    for (const location of [[], ["-C", "../app"]]) {
      const refused = runGit("task/project", [...location, ...args()]);
      expect(refused.status, refused.output).toBe(1);
      expect(refused.output).toContain("outside the work tree");
      expect(refused.output).not.toContain("content outside");
    }
    expect(runGit("task/project", args(), "").stdout).toContain("content outside");
  });

  it("keeps diff with paths inside the work tree that -C selects", () => {
    // `-C` の先の作業ツリーで判定する。打った場所から見ると外を指す。
    const diff = runGit("task/project", [
      ...["-C", "../../app", "diff", "--stat", "HEAD", "--"],
      at("app/file.txt"),
    ]);
    expect(diff.status, diff.output).toBe(0);
    const outside = runGit("task/project", [
      "-C",
      "../../app",
      "diff",
      "HEAD",
      at("main/file.txt"),
    ]);
    expect(outside.status, outside.output).toBe(1);
    expect(outside.output).toContain("which is outside the work tree it runs in");
  });
});

describe("specdojo git -C for an agent", () => {
  it("reads history across repositories, including commands a person runs under the lock", () => {
    const log = runGit("task/project", ["-C", "../../app", "log", "-1", "--format=%s"]);
    expect(log.status, log.output).toBe(0);
    expect(log.stdout).toBe("commit of app\n");
    const blame = runGit("task/app", ["-C", "../project", "blame", "-s", "file.txt"], "reporter");
    expect(blame.status, blame.output).toBe(0);
    expect(blame.stdout).toContain("main");
  });

  it("refuses writes and undeclared repositories without running their configured commands", () => {
    const status = runGit("task/project", ["-C", "../../undeclared", "status"]);
    expect(status.status).toBe(1);
    expect(status.output).toContain("not a work tree of a declared repository");
    expect(status.output).toContain(`app (${at("app")})`);
    expect(runGit("task/project", ["-C", "../../external", "status"]).status).toBe(1);
    expect(existsSync(at("external-command-ran"))).toBe(false);

    const add = runGit("task/project", ["-C", "../../app", "add", "."]);
    expect(add.status).toBe(1);
    expect(add.output).toContain("not a read-only command");
  });

  it("does not restrict -C for a person, and keeps core.fsmonitor off", () => {
    const status = runGit("task/project", ["-C", "../../undeclared", "status"], "");
    expect(status.status, status.output).toBe(0);
    // 人の環境でも、`specdojo git` が起動する Git は `core.fsmonitor` のコマンドを動かさない。
    expect(existsSync(at("external-command-ran"))).toBe(false);
    // 上の印が、その上書きを外した Git が読めば実際にできることの対照。
    execFileSync("git", ["status"], {
      cwd: at("undeclared"),
      env: { ...gitEnvironment(), ...withoutGitConfigOverrides() },
      stdio: "ignore",
    });
    expect(existsSync(at("external-command-ran"))).toBe(true);
  });
});
