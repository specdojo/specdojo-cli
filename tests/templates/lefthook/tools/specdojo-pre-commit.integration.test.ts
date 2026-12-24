import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { gitEnvironment } from "../../../../src/shared/git-environment.js";

const hookPath = join(process.cwd(), "templates/lefthook/tools/specdojo-pre-commit.mjs");
const tempDirs: string[] = [];

function git(cwd: string, args: string[]): void {
  const result = spawnSync("git", args, { cwd, env: gitEnvironment(), encoding: "utf8" });
  expect(result.status, result.stderr).toBe(0);
}

function createRepo(branch: string, projectConfig: Record<string, unknown> | undefined): string {
  const repoRoot = mkdtempSync(join(tmpdir(), "specdojo-pre-commit-hook-"));
  tempDirs.push(repoRoot);
  git(repoRoot, ["init", "-q", "-b", branch]);
  if (projectConfig) {
    mkdirSync(join(repoRoot, ".specdojo"));
    writeFileSync(
      join(repoRoot, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        projects: {
          "prj-0001": {
            project_register_path: "register",
            catalog_path: "catalog",
            ...projectConfig,
          },
        },
      }),
      "utf8",
    );
  }
  for (const file of ["register/pjr-0001.md", "catalog/dct-a.yaml"]) {
    mkdirSync(join(repoRoot, dirname(file)), { recursive: true });
    writeFileSync(join(repoRoot, file), "x\n", "utf8");
  }
  git(repoRoot, ["add", "."]);
  return repoRoot;
}

function runHook(repoRoot: string, command: string) {
  const result = spawnSync(process.execPath, [hookPath, command], {
    cwd: repoRoot,
    env: gitEnvironment(),
    encoding: "utf8",
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

describe("specdojo-pre-commit with a config that is not valid JSON", () => {
  it.each(["register-build", "catalog-validate", "register-branch-guard"])(
    "stops %s with one line that names the file and the fix",
    (command) => {
      const repoRoot = createRepo("develop", { sync: { enabled: true } });
      writeFileSync(join(repoRoot, ".specdojo/specdojo.config.json"), "{ broken\n", "utf8");

      const actual = runHook(repoRoot, command);

      expect(actual.status).toBe(1);
      expect(actual.stderr.trim().split("\n")).toHaveLength(1);
      expect(actual.stderr).toContain(command);
      expect(actual.stderr).toContain(".specdojo/specdojo.config.json");
      expect(actual.stderr).toContain("Fix the file");
    },
  );
});

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("specdojo-pre-commit register sync branch skip", () => {
  it.each(["register-build", "catalog-validate"])(
    "skips %s on the default sync branch",
    (command) => {
      const repoRoot = createRepo("project/prj-0001/sync/register", { sync: { enabled: true } });

      const actual = runHook(repoRoot, command);

      expect(actual.status).toBe(0);
      expect(actual.stdout).toContain(`skipped ${command}`);
    },
  );

  it("skips on a sync branch renamed in the configuration", () => {
    const repoRoot = createRepo("custom/events", {
      sync: { enabled: true, branches: { "exec-events": { branch: "custom/events" } } },
    });

    expect(runHook(repoRoot, "register-build").stdout).toContain("skipped register-build");
  });

  it.each(["develop", "feature/prj-0001/x"])("still runs the checks on %s", (branch) => {
    const repoRoot = createRepo(branch, { sync: { enabled: true } });

    const actual = runHook(repoRoot, "register-build");

    expect(actual.stdout).not.toContain("skipped register-build");
    expect(actual.stdout).toContain("unavailable");
  });

  it("still runs the checks when the configuration is missing", () => {
    const repoRoot = createRepo("project/prj-0001/sync/register", undefined);

    expect(runHook(repoRoot, "register-build").stdout).not.toContain("skipped register-build");
  });
});

describe("specdojo-pre-commit tool root", () => {
  function createFakeMarkdownlint(root: string, marker: string): void {
    const dir = join(root, "node_modules/markdownlint-cli");
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, "markdownlint.js"),
      `console.log("${marker} cwd=" + process.cwd() + " args=" + process.argv.slice(2).join(","));\n`,
      "utf8",
    );
  }

  function createMainAndWorktree(): { mainRoot: string; worktreeRoot: string } {
    const mainRoot = realpathSync(createRepo("main", undefined));
    git(mainRoot, ["commit", "-q", "-m", "init"]);
    const worktreeRoot = `${mainRoot}-wt`;
    tempDirs.push(worktreeRoot);
    git(mainRoot, ["worktree", "add", "-q", "-b", "side", worktreeRoot]);
    writeFileSync(join(worktreeRoot, "a.md"), "# a\n", "utf8");
    return { mainRoot, worktreeRoot: realpathSync(worktreeRoot) };
  }

  function runMarkdownlint(cwd: string) {
    const result = spawnSync(process.execPath, [hookPath, "markdownlint", "a.md"], {
      cwd,
      env: gitEnvironment(),
      encoding: "utf8",
    });
    return { status: result.status, stdout: result.stdout };
  }

  it("uses the main worktree tools when the linked worktree has no node_modules", () => {
    const { mainRoot, worktreeRoot } = createMainAndWorktree();
    createFakeMarkdownlint(mainRoot, "MAIN");

    const actual = runMarkdownlint(worktreeRoot);

    expect(actual.status).toBe(0);
    expect(actual.stdout).toContain("MAIN");
    expect(actual.stdout).toContain(`cwd=${worktreeRoot}`);
  });

  it("prefers the current worktree node_modules when present", () => {
    const { mainRoot, worktreeRoot } = createMainAndWorktree();
    createFakeMarkdownlint(mainRoot, "MAIN");
    createFakeMarkdownlint(worktreeRoot, "LOCAL");

    const actual = runMarkdownlint(worktreeRoot);

    expect(actual.stdout).toContain("LOCAL");
    expect(actual.stdout).not.toContain("MAIN");
  });

  it("runs markdownlint through docs-lint when it is installed", () => {
    const { mainRoot, worktreeRoot } = createMainAndWorktree();
    createFakeMarkdownlint(mainRoot, "PLAIN");
    const bin = join(mainRoot, "node_modules/@specdojo/docs-lint/bin");
    mkdirSync(bin, { recursive: true });
    writeFileSync(
      join(bin, "specdojo-docs-lint.js"),
      `console.log("DOCS-LINT args=" + process.argv.slice(2).join(","));\nprocess.exit(1);\n`,
      "utf8",
    );

    const actual = runMarkdownlint(worktreeRoot);

    expect(actual.status).toBe(1);
    expect(actual.stdout).toContain("DOCS-LINT args=markdownlint,--,a.md");
    expect(actual.stdout).not.toContain("PLAIN");
  });

  it("skips with a one-line message when neither worktree has node_modules", () => {
    const { worktreeRoot } = createMainAndWorktree();

    const actual = runMarkdownlint(worktreeRoot);

    expect(actual.status).toBe(0);
    expect(actual.stdout).toContain("skipped");
    expect(actual.stdout).toContain("unavailable");
  });
});
