import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { gitEnvironment } from "../../../../src/shared/git-environment.js";

const toolsDir = join(process.cwd(), "templates/lefthook/tools");
const tempDirs: string[] = [];
const COMMIT = "a".repeat(40);
const BASE = "b".repeat(40);
const ZERO = "0".repeat(40);

function git(cwd: string, args: string[]): void {
  const result = spawnSync("git", args, { cwd, env: gitEnvironment(), encoding: "utf8" });
  expect(result.status, result.stderr).toBe(0);
}

interface RepoOptions {
  branch?: string;
  project?: Record<string, unknown>;
  /** Exit status of the fake specdojo CLI; null leaves the CLI uninstalled. */
  cliStatus?: number | null;
}

function createRepo({ branch = "develop", project = {}, cliStatus = 0 }: RepoOptions): string {
  const repoRoot = mkdtempSync(join(tmpdir(), "specdojo-hooks-"));
  tempDirs.push(repoRoot);
  git(repoRoot, ["init", "-q", "-b", branch]);
  mkdirSync(join(repoRoot, ".specdojo"));
  writeFileSync(
    join(repoRoot, ".specdojo/specdojo.config.json"),
    JSON.stringify({ version: 1, projects: { "prj-0001": { base_path: "docs/p1", ...project } } }),
    "utf8",
  );
  if (cliStatus !== null) {
    const cli = join(repoRoot, "node_modules/specdojo/dist/specdojo.js");
    mkdirSync(dirname(cli), { recursive: true });
    writeFileSync(
      cli,
      [
        'import { appendFileSync } from "node:fs";',
        `appendFileSync(${JSON.stringify(join(repoRoot, "node_modules/calls.log"))}, JSON.stringify(process.argv.slice(2)) + "\\n");`,
        `process.exit(${cliStatus});`,
        "",
      ].join("\n"),
      "utf8",
    );
  }
  return repoRoot;
}

function cliCalls(repoRoot: string): string[][] {
  try {
    return readFileSync(join(repoRoot, "node_modules/calls.log"), "utf8")
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as string[]);
  } catch {
    return [];
  }
}

function runTool(repoRoot: string, file: string, args: string[], input = "") {
  const result = spawnSync(process.execPath, [join(toolsDir, file), ...args], {
    cwd: repoRoot,
    env: gitEnvironment(),
    input,
    encoding: "utf8",
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function pushLine(remoteRef: string, commit = COMMIT, base = BASE): string {
  return `refs/heads/local ${commit} ${remoteRef} ${base}\n`;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("specdojo-pre-commit register-branch-guard", () => {
  it("does nothing for a project without sync", () => {
    const repoRoot = createRepo({});

    const actual = runTool(repoRoot, "specdojo-pre-commit.mjs", ["register-branch-guard"]);

    expect(actual.status).toBe(0);
    expect(cliCalls(repoRoot)).toEqual([]);
  });

  it.each([
    ["sync", { sync: { enabled: true } }],
    ["register_sync", { register_sync: { enabled: true } }],
  ])("runs the staged guard for a project with %s", (_label, project) => {
    const repoRoot = createRepo({ project });

    const actual = runTool(repoRoot, "specdojo-pre-commit.mjs", ["register-branch-guard"]);

    expect(actual.status).toBe(0);
    expect(cliCalls(repoRoot)).toEqual([
      ["register", "branch-guard", "--project", "prj-0001", "--staged"],
    ]);
  });

  it("blocks the commit when the guard fails", () => {
    const repoRoot = createRepo({ project: { sync: { enabled: true } }, cliStatus: 1 });

    expect(runTool(repoRoot, "specdojo-pre-commit.mjs", ["register-branch-guard"]).status).toBe(1);
  });

  it("passes with a message when the specdojo CLI is not installed", () => {
    const repoRoot = createRepo({ project: { sync: { enabled: true } }, cliStatus: null });

    const actual = runTool(repoRoot, "specdojo-pre-commit.mjs", ["register-branch-guard"]);

    expect(actual.status).toBe(0);
    expect(actual.stdout).toContain("unavailable");
  });
});

describe("specdojo-pre-push", () => {
  const layoutCall = [
    "exec",
    "validate",
    "--project",
    "prj-0001",
    "--records-only",
    "--commit",
    COMMIT,
  ];

  it("checks only the record layout on an ordinary branch", () => {
    const repoRoot = createRepo({ project: { sync: { enabled: true } } });

    const actual = runTool(repoRoot, "specdojo-pre-push.mjs", [], pushLine("refs/heads/develop"));

    expect(actual.status).toBe(0);
    expect(cliCalls(repoRoot)).toEqual([layoutCall]);
  });

  it("also checks a push to the sync branch", () => {
    const repoRoot = createRepo({ project: { sync: { enabled: true } } });
    const remoteRef = "refs/heads/project/prj-0001/sync/register";

    const actual = runTool(
      repoRoot,
      "specdojo-pre-push.mjs",
      [],
      pushLine(remoteRef, COMMIT, ZERO),
    );

    expect(actual.status).toBe(0);
    expect(cliCalls(repoRoot)).toEqual([
      layoutCall,
      [
        "register",
        "branch-check",
        "--project",
        "prj-0001",
        "--commit",
        COMMIT,
        "--base",
        ZERO,
        "--remote-ref",
        remoteRef,
      ],
    ]);
  });

  it("does not run the sync branch check for a project without sync", () => {
    const repoRoot = createRepo({});

    runTool(
      repoRoot,
      "specdojo-pre-push.mjs",
      [],
      pushLine("refs/heads/project/prj-0001/register"),
    );

    expect(cliCalls(repoRoot)).toEqual([layoutCall]);
  });

  it("rejects the push when a check fails", () => {
    const repoRoot = createRepo({ cliStatus: 1 });

    const actual = runTool(repoRoot, "specdojo-pre-push.mjs", [], pushLine("refs/heads/develop"));

    expect(actual.status).toBe(1);
    expect(actual.stderr).toContain("1 SpecDojo pre-push check(s) failed");
  });

  it("allows pushes to main unless --protect-main is selected", () => {
    const repoRoot = createRepo({});

    const allowed = runTool(repoRoot, "specdojo-pre-push.mjs", [], pushLine("refs/heads/main"));
    const rejected = runTool(
      repoRoot,
      "specdojo-pre-push.mjs",
      ["--protect-main"],
      pushLine("refs/heads/main"),
    );

    expect(allowed.status).toBe(0);
    expect(rejected.status).toBe(1);
    expect(rejected.stderr).toContain("refs/heads/main");
    expect(cliCalls(repoRoot)).toEqual([layoutCall]);
  });

  it("skips branch deletions", () => {
    const repoRoot = createRepo({});

    const actual = runTool(
      repoRoot,
      "specdojo-pre-push.mjs",
      [],
      pushLine("refs/heads/develop", ZERO, BASE),
    );

    expect(actual.status).toBe(0);
    expect(cliCalls(repoRoot)).toEqual([]);
  });

  it("passes with a message when the specdojo CLI is not installed", () => {
    const repoRoot = createRepo({ cliStatus: null });

    const actual = runTool(repoRoot, "specdojo-pre-push.mjs", [], pushLine("refs/heads/develop"));

    expect(actual.status).toBe(0);
    expect(actual.stdout).toContain("unavailable");
  });
});

describe("specdojo-evidence-scan --staged", () => {
  const credential = `token: ${"sk-"}${"x".repeat(24)}\n`;

  function stage(repoRoot: string, file: string, content: string): void {
    mkdirSync(join(repoRoot, dirname(file)), { recursive: true });
    writeFileSync(join(repoRoot, file), content, "utf8");
    git(repoRoot, ["add", file]);
  }

  it("rejects a credential in a staged execution record", () => {
    const repoRoot = createRepo({});
    stage(repoRoot, "docs/p1/execution/runs/r1/result.md", credential);

    const actual = runTool(repoRoot, "specdojo-evidence-scan.mjs", ["--staged"]);

    expect(actual.status).toBe(1);
    expect(actual.stderr).toContain('"docs/p1/execution/runs/r1/result.md":1: api-token');
    expect(actual.stderr).not.toContain("x".repeat(24));
  });

  it("uses execution_path and ignores files outside the execution records", () => {
    const repoRoot = createRepo({ project: { execution_path: "records" } });
    stage(repoRoot, "docs/p1/execution/note.md", credential);
    stage(repoRoot, "docs/p1/records/ok.md", "no credentials\n");

    const actual = runTool(repoRoot, "specdojo-evidence-scan.mjs", ["--staged"]);

    expect(actual.status).toBe(0);
    expect(actual.stderr).toContain("secret-scan: 1 files, 0 findings");
  });
});
