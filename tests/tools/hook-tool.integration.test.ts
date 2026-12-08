import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { gitEnvironment } from "../../src/shared/git-environment.js";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): void {
  const result = spawnSync("git", args, { cwd, env: gitEnvironment(), encoding: "utf8" });
  expect(result.status, result.stderr).toBe(0);
}

const toolFiles = [
  "tools/hook-tool.mjs",
  "tools/hook-tool-fallback-register.mjs",
  "tools/hook-tool-fallback-hooks.mjs",
  "tools/lint-mermaid.mjs",
  "tools/lint-d2.mjs",
  "packages/docs-lint/package.json",
  "packages/docs-lint/bin/specdojo-docs-lint.js",
  "packages/docs-lint/src/lint-mermaid.mjs",
  "packages/docs-lint/src/lint-d2.mjs",
  "packages/docs-lint/src/d2-version.mjs",
  "packages/docs-lint/src/glob-markdown-files.mjs",
  "packages/docs-lint/src/mermaid-parse-worker.mjs",
  "packages/docs-lint/src/mermaid-parse-loader.mjs",
  "packages/docs-site/package.json",
  "packages/docs-site/src/d2.mjs",
  ".prettierrc.yaml",
  "package.json",
];

// 主の作業ツリーだけに依存があり、同期用 worktree の親の階層には node_modules が無い形を作る。
function createLayout(): { main: string; worktree: string } {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-hook-tool-")));
  tempDirs.push(root);
  const main = join(root, "main");
  for (const file of toolFiles) {
    mkdirSync(dirname(join(main, file)), { recursive: true });
    cpSync(resolve(file), join(main, file));
  }
  git(main, "init", "-q");
  git(main, "add", ".");
  git(main, "commit", "-q", "-m", "fixture");
  symlinkSync(resolve("node_modules"), join(main, "node_modules"), "junction");
  symlinkSync(
    resolve("packages/docs-site/node_modules"),
    join(main, "packages/docs-site/node_modules"),
    "junction",
  );
  symlinkSync(
    resolve("packages/docs-lint/node_modules"),
    join(main, "packages/docs-lint/node_modules"),
    "junction",
  );
  const worktree = join(root, ".sync/hash/worktree");
  git(main, "worktree", "add", "-q", "--detach", worktree);
  return { main, worktree: realpathSync(worktree) };
}

function runTool(cwd: string, tool: string, ...args: string[]) {
  return spawnSync(process.execPath, [join(cwd, "tools/hook-tool.mjs"), tool, ...args], {
    cwd,
    env: gitEnvironment(),
    encoding: "utf8",
  });
}

describe("hook-tool in a linked worktree outside the repository", () => {
  it("formats with the main checkout's Prettier", () => {
    const { worktree } = createLayout();
    writeFileSync(join(worktree, "a.json"), '{"a":1}\n', "utf8");

    const actual = runTool(worktree, "prettier", "--write", "a.json");

    expect(actual.status, actual.stderr).toBe(0);
    expect(readFileSync(join(worktree, "a.json"), "utf8")).toBe('{ "a": 1 }\n');
  });

  it("checks Mermaid diagrams with the main checkout's dependencies", () => {
    const { worktree } = createLayout();
    writeFileSync(join(worktree, "ok.md"), "```mermaid\nflowchart TD\n  A --> B\n```\n", "utf8");
    writeFileSync(join(worktree, "bad.md"), "```mermaid\nflowchart TD\n  A --> [\n```\n", "utf8");

    const accepted = runTool(worktree, "lint-mermaid", "ok.md");
    const rejected = runTool(worktree, "lint-mermaid", "bad.md");

    expect(accepted.status, accepted.stderr).toBe(0);
    expect(accepted.stdout).toContain("1 diagram(s)");
    expect(rejected.status).toBe(1);
    expect(rejected.stderr).toContain("bad.md:1");
  });

  it("checks Markdown without Mermaid diagrams", () => {
    const { worktree } = createLayout();
    writeFileSync(join(worktree, "plain.md"), "# Plain\n", "utf8");

    const actual = runTool(worktree, "lint-mermaid", "plain.md");

    expect(actual.status, actual.stderr).toBe(0);
    expect(actual.stdout).toContain("0 diagram(s)");
  });

  it("loads the D2 checker's markdown-it from the main checkout", () => {
    const { worktree } = createLayout();
    writeFileSync(join(worktree, "plain.md"), "# Plain\n", "utf8");

    const actual = runTool(worktree, "lint-d2", "plain.md");

    expect(actual.status, actual.stderr).toBe(0);
    expect(actual.stdout).toContain("0 diagram(s)");
  });

  it("reports a missing Prettier install and rejects an unknown tool", () => {
    const { main, worktree } = createLayout();
    rmSync(join(main, "node_modules"), { force: true });

    const missing = runTool(worktree, "prettier", "--version");
    const unknown = runTool(worktree, "nope");

    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain("prettier is not installed (needed for prettier)");
    expect(unknown.status).toBe(1);
    expect(unknown.stderr).toContain("Usage:");
  });
});

describe("hook-tool in the main checkout", () => {
  it("behaves as before with its own dependencies", () => {
    const { main } = createLayout();
    writeFileSync(join(main, "a.json"), '{"a":1}\n', "utf8");
    writeFileSync(join(main, "plain.md"), "# Plain\n", "utf8");

    const format = runTool(main, "prettier", "--write", "a.json");
    const mermaid = runTool(main, "lint-mermaid", "plain.md");
    const d2 = runTool(main, "lint-d2", "plain.md");

    expect(format.status, format.stderr).toBe(0);
    expect(readFileSync(join(main, "a.json"), "utf8")).toBe('{ "a": 1 }\n');
    expect(mermaid.status, mermaid.stderr).toBe(0);
    expect(d2.status, d2.stderr).toBe(0);
  });
});
