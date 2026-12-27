import { describe, expect, it } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  DEFAULT_GITIGNORE_PATTERNS,
  ensureGitignore,
  gitignorePatternsForLayouts,
  LOCAL_SECRET_GITIGNORE_PATTERNS,
  mergeGitignore,
  NODE_MODULES_PATTERN,
} from "../../../src/shared/specdojo-gitignore.js";
import { projectGitignoreLayout } from "../../../src/shared/specdojo-config.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";

const GITIGNORE_HEADER = "# 依存と specdojo の生成物（specdojo config init が追記）";
const SECRET_HEADER =
  "# 秘密情報と手元の設定（specdojo config init が追記。下にある行が優先されます）";

describe("gitignorePatternsForLayouts", () => {
  it("returns only the defaults when the project lives under docs/", () => {
    const layout = projectGitignoreLayout({
      base_path: "docs/ja/projects/prj-0001",
      project_register_path: "controls/project-register",
    });

    expect(gitignorePatternsForLayouts([layout])).toEqual([...DEFAULT_GITIGNORE_PATTERNS]);
  });

  it("derives patterns from base_path when the project lives outside docs/", () => {
    const layout = projectGitignoreLayout({
      base_path: "specs/prj-0001/",
      project_register_path: "controls/project-register",
    });

    expect(gitignorePatternsForLayouts([layout])).toEqual([
      ...DEFAULT_GITIGNORE_PATTERNS,
      "specs/prj-0001/**/generated/*",
      "!specs/prj-0001/**/generated/.gitkeep",
      "specs/prj-0001/execution/exec/.locks/",
      "specs/prj-0001/execution/watch/",
      "specs/prj-0001/execution/runs/job/",
      "specs/prj-0001/execution/routines/failures/",
      "specs/prj-0001/execution/runs/**/post-integration.log",
      "specs/prj-0001/execution/reports/watch-scan/",
      "specs/prj-0001/execution/reports/night-orchestrator/",
      "specs/prj-0001/execution/reports/trace-stale/",
    ]);
  });

  it("derives patterns from each configured path when base_path is absent", () => {
    const layout = projectGitignoreLayout({
      project_register_path: "register",
      execution_path: "docs/ops/run",
    });

    expect(gitignorePatternsForLayouts([layout])).toEqual([
      ...DEFAULT_GITIGNORE_PATTERNS,
      "schedule/**/generated/*",
      "!schedule/**/generated/.gitkeep",
      "timeline/**/generated/*",
      "!timeline/**/generated/.gitkeep",
      "register/**/generated/*",
      "!register/**/generated/.gitkeep",
      "docs/ops/run/exec/.locks/",
      "docs/ops/run/watch/",
      "docs/ops/run/runs/job/",
      "docs/ops/run/routines/failures/",
      "docs/ops/run/runs/**/post-integration.log",
      "docs/ops/run/reports/watch-scan/",
      "docs/ops/run/reports/night-orchestrator/",
      "docs/ops/run/reports/trace-stale/",
    ]);
  });

  it("ignores paths pointing outside the repository", () => {
    const patterns = gitignorePatternsForLayouts([
      { basePath: "../other-repo/prj", projectPaths: [], executionPath: "../other-repo/run" },
    ]);

    expect(patterns).toEqual([...DEFAULT_GITIGNORE_PATTERNS]);
  });
});

describe("post-integration.log の除外", () => {
  it("run の記録の置き場の post-integration.log を git の管理外にする", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-gitignore-"));
    try {
      execFileSync("git", ["init", "--quiet", root], { env: gitEnvironment() });
      writeFileSync(
        join(root, ".gitignore"),
        mergeGitignore("", [...DEFAULT_GITIGNORE_PATTERNS]).content,
      );
      const runDir = join(root, "docs/ja/projects/prj-0001/execution/runs/register/PJR-X/run-1");
      mkdirSync(runDir, { recursive: true });
      writeFileSync(join(runDir, "post-integration.log"), "{}\n");
      writeFileSync(join(runDir, "result.md"), "x\n");

      const status = execFileSync("git", ["status", "--porcelain", "-uall"], {
        cwd: root,
        env: gitEnvironment(),
        encoding: "utf8",
      });

      expect(status).toContain("result.md");
      expect(status).not.toContain("post-integration.log");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("秘密情報と手元の設定の除外", () => {
  /** `.gitignore` を足した後のリポジトリで、`paths` のうち git が除外するものを返す。 */
  function ignoredPaths(existing: string | undefined, paths: string[]): string[] {
    const root = mkdtempSync(join(tmpdir(), "specdojo-gitignore-"));
    // 利用者の global の除外が結果へ混ざらないようにする。
    const git = (args: string[], input?: string) =>
      spawnSync("git", ["-c", "core.excludesFile=/dev/null", ...args], {
        cwd: root,
        env: gitEnvironment(),
        input,
        encoding: "utf8",
      }).stdout;
    try {
      git(["init", "--quiet"]);
      if (existing !== undefined) writeFileSync(join(root, ".gitignore"), existing);
      ensureGitignore(root, [...DEFAULT_GITIGNORE_PATTERNS], { dryRun: false });
      return git(["check-ignore", "--no-index", "--stdin"], `${paths.join("\n")}\n`)
        .split("\n")
        .filter((line) => line !== "");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }

  const secrets = [
    ".env",
    ".env.local",
    "apps/web/.env.production",
    ".claude/settings.local.json",
    ".github/copilot/settings.local.json",
  ];
  const kept = [
    ".env.example",
    "apps/web/.env.example",
    ".claude/settings.json",
    "docs/ja/projects/prj-0001/execution/runs/register/PJR-X/run-1/executor.log",
  ];

  it.each([
    ["空のリポジトリ", undefined],
    ["既存の .gitignore があるリポジトリ", "dist/\n*.tmp\n"],
  ])("%sで秘密情報と手元の設定だけを除外する", (_label, existing) => {
    expect(ignoredPaths(existing, [...secrets, ...kept])).toEqual(secrets);
  });

  it.each([
    ["!.env\n", ".env", false],
    ["!.env.test\n", ".env.test", false],
    ["!.claude/settings.local.json\n", ".claude/settings.local.json", false],
    [".env*\n", ".env.example", true],
  ])("利用者の行 %j の効き方を変えない", (existing, path, ignored) => {
    expect(ignoredPaths(existing, [path])).toEqual(ignored ? [path] : []);
  });
});

describe("mergeGitignore", () => {
  it("生成ディレクトリだけを除外し .vitepress の利用者設定を追跡対象に保つ", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-gitignore-"));
    try {
      execFileSync("git", ["init", "--quiet", root], { env: gitEnvironment() });
      const existing = "custom-output/\n/public/mermaid/\n";
      const merged = mergeGitignore(existing, [...DEFAULT_GITIGNORE_PATTERNS]);
      writeFileSync(join(root, ".gitignore"), merged.content);
      mkdirSync(join(root, ".vitepress"));
      writeFileSync(join(root, ".vitepress/config.mts"), "export default {};");
      expect(merged.content).toContain(existing);
      const paths = [
        "dist/index.html",
        "cache/data.json",
        "mermaid/1234abcd.svg",
        "d2/1234abcd.svg",
        "kata-staging/docs/index.md",
      ].map((file) => `.vitepress/${file}`);
      const ignored = execFileSync("git", ["check-ignore", "--stdin"], {
        cwd: root,
        env: gitEnvironment(),
        input: [...paths, ".vitepress/config.mts", ".vitepress/theme/index.ts"].join("\n") + "\n",
        encoding: "utf8",
      })
        .trim()
        .split("\n");
      expect(ignored).toEqual(paths);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("appends only the missing lines after the existing content", () => {
    const existing = "node_modules/\n.specdojo/doc-index.json\n";

    const actual = mergeGitignore(existing, ["node_modules/", ".specdojo/doc-index.json", "a/*"]);

    expect(actual).toEqual({
      content: `node_modules/\n.specdojo/doc-index.json\n\n${GITIGNORE_HEADER}\na/*\n`,
      added: ["a/*"],
      skipped: ["node_modules/", ".specdojo/doc-index.json"],
    });
  });

  it("adds the secret lines before the existing lines and the others after them", () => {
    const actual = mergeGitignore("dist\n", [...DEFAULT_GITIGNORE_PATTERNS]);
    const outputs = DEFAULT_GITIGNORE_PATTERNS.filter(
      (line) => !(LOCAL_SECRET_GITIGNORE_PATTERNS as readonly string[]).includes(line),
    );

    expect(actual.added).toEqual([...DEFAULT_GITIGNORE_PATTERNS]);
    expect(actual.added[0]).toBe(NODE_MODULES_PATTERN);
    expect(actual.content).toBe(
      `${SECRET_HEADER}\n${LOCAL_SECRET_GITIGNORE_PATTERNS.join("\n")}\n\n` +
        `dist\n\n${GITIGNORE_HEADER}\n${outputs.join("\n")}\n`,
    );
  });

  it("keeps a BOM at the head and CRLF when adding lines before the existing ones", () => {
    const actual = mergeGitignore("\uFEFFdist\r\n", [".env"]);

    expect(actual.content).toBe(`\uFEFF${SECRET_HEADER}\r\n.env\r\n\r\ndist\r\n`);
  });

  it.each([
    [".env", "**/.env"],
    [".claude/settings.local.json", "/.claude/settings.local.json"],
  ])("skips %s when an equivalent line %s already exists", (pattern, line) => {
    expect(mergeGitignore(`${line}\n`, [pattern]).added).toEqual([]);
  });

  it.each([
    "node_modules",
    "/node_modules",
    "/node_modules/",
    "**/node_modules",
    "**/node_modules/",
  ])("skips node_modules/ when an equivalent line %s already exists", (line) => {
    const actual = mergeGitignore(`${line}\n`, [NODE_MODULES_PATTERN, "a/*"]);

    expect(actual).toEqual({
      content: `${line}\n\n${GITIGNORE_HEADER}\na/*\n`,
      added: ["a/*"],
      skipped: [NODE_MODULES_PATTERN],
    });
  });

  it("does not treat a nested node_modules path as excluding the root one", () => {
    const actual = mergeGitignore("packages/app/node_modules/\n", [NODE_MODULES_PATTERN]);

    expect(actual.added).toEqual([NODE_MODULES_PATTERN]);
  });

  it("returns the same content when merged twice", () => {
    const first = mergeGitignore("dist\n", ["a/*", "!a/.gitkeep"]);

    const second = mergeGitignore(first.content, ["a/*", "!a/.gitkeep"]);

    expect(second.content).toBe(first.content);
    expect(second.added).toEqual([]);
    expect(second.skipped).toEqual(["a/*", "!a/.gitkeep"]);
  });

  it("keeps CRLF line endings and terminates a last line lacking a newline", () => {
    const actual = mergeGitignore("dist\r\nbuild", ["a/*"]);

    expect(actual.content).toBe(`dist\r\nbuild\r\n\r\n${GITIGNORE_HEADER}\r\na/*\r\n`);
  });

  it("writes only the header and patterns into an empty file", () => {
    const actual = mergeGitignore("", ["a/*"]);

    expect(actual.content).toBe(`${GITIGNORE_HEADER}\na/*\n`);
  });
});
