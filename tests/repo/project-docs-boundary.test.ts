import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

// PJR-WW5X: after PJR-DK3Q the tests live in the product repository (specdojo-cli) and the project
// documents and config in the project repository (specdojo-specdojo). A test that reads them from
// this repository would fail there, so it must read a fixed copy under tests/fixtures/ instead.
// The check looks for the usual ways tests reach the real repository; it is a guard, not a proof.

const testsRoot = join(import.meta.dirname, "..");
const repoRoot = join(testsRoot, "..");

const realRepositoryReads: Array<{ name: string; pattern: RegExp }> = [
  {
    name: "a project document or project config joined to the real repository root",
    pattern:
      /\b(?:originalCwd|originalRoot|REAL_REPO_ROOT|sourceRoot)\s*,\s*["'`](?:docs\/ja\/projects\/|\.specdojo\/)/u,
  },
  {
    name: "a project document read relative to the working directory",
    pattern: /\b(?:readFileSync|existsSync|readdirSync)\(\s*["'`]docs\/ja\/projects\//u,
  },
];

const ROOT_JOIN_NAME = "a project document or project config joined to a real repository root";

// PJR-AV74: a root may have any name and the path may be split into several arguments, such as
// join(repoRoot, "docs", "ja", "projects", ...). A variable counts as a real repository root when
// its one-line value comes from import.meta or process.cwd(), or joins, resolves, or takes the
// dirname of another such variable.
const REAL_ROOT_SOURCE = /\bimport\.meta\.(?:url|dirname|filename)\b|\bprocess\.cwd\(\)/u;
const PROJECT_SEGMENT =
  /["'`](?:projects|\.specdojo)["'`]|["'`](?:docs\/ja\/projects|\.specdojo)(?:\/|["'`])/u;
// A test that must read the real records on purpose (and skips when they are absent) marks the
// read, or the line above it, with this comment and a reason.
const ALLOW_MARKER = "project-docs-boundary: allow";

function escapeRegExp(text: string): string {
  return text.replace(/[$]/gu, "\\$");
}

function realRootVariables(source: string): string[] {
  const roots: string[] = [];
  for (const match of source.matchAll(
    /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*([^;\n]*)/gu,
  )) {
    const [, name, value] = match;
    const derived = roots.some((root) =>
      new RegExp(
        `^(?:(?:path\\.)?(?:join|resolve|dirname)\\(\\s*)?${escapeRegExp(root)}(?![\\w$])`,
        "u",
      ).test(value.trim()),
    );
    if (REAL_ROOT_SOURCE.test(value) || derived) roots.push(name);
  }
  return roots;
}

function isAllowed(lines: string[], line: number): boolean {
  return [lines[line - 1], lines[line - 2]].some((text) => text?.includes(ALLOW_MARKER) ?? false);
}

function lineOf(source: string, index: number): number {
  return source.slice(0, index).split("\n").length;
}

function findRealRepositoryReads(source: string): Array<{ line: number; name: string }> {
  const lines = source.split("\n");
  return findUnmarkedReads(source).filter(({ line }) => !isAllowed(lines, line));
}

function findUnmarkedReads(source: string): Array<{ line: number; name: string }> {
  const lineFindings = source
    .split("\n")
    .flatMap((line, index) =>
      realRepositoryReads
        .filter(({ pattern }) => pattern.test(line))
        .map(({ name }) => ({ line: index + 1, name })),
    );
  const roots = realRootVariables(source);
  if (roots.length === 0) return lineFindings;
  const rootJoin = new RegExp(
    `\\b(?:join|resolve)\\(\\s*(?:${roots.map(escapeRegExp).join("|")})\\s*,([^)]*)\\)`,
    "gu",
  );
  const reported = new Set(lineFindings.map(({ line }) => line));
  const joinFindings = [...source.matchAll(rootJoin)]
    .filter((match) => PROJECT_SEGMENT.test(match[1]))
    .map((match) => ({ line: lineOf(source, match.index), name: ROOT_JOIN_NAME }))
    .filter(({ line }) => !reported.has(line));
  return [...lineFindings, ...joinFindings].sort((left, right) => left.line - right.line);
}

function testFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) return entry.name === "fixtures" ? [] : testFiles(path);
      return /\.(?:ts|mts|js|mjs)$/u.test(entry.name) ? [path] : [];
    })
    .sort();
}

describe("project document boundary of the tests", () => {
  it("does not read project documents or the project config of this repository", () => {
    const self = import.meta.filename;
    const files = testFiles(testsRoot).filter((file) => file !== self);
    const findings = files.flatMap((file) =>
      findRealRepositoryReads(readFileSync(file, "utf8")).map(
        ({ line, name }) => `${relative(repoRoot, file).split(sep).join("/")}:${line}: ${name}`,
      ),
    );

    expect(findings).toEqual([]);
  });

  it.each([
    ['join(originalCwd, "docs/ja/projects/prj-0001/jobs", name)'],
    ['join(REAL_REPO_ROOT, ".specdojo/exec-defaults.yaml")'],
    ['readFileSync("docs/ja/projects/prj-0001/jobs/job-grade-kata.yaml", "utf8")'],
  ])("detects a real repository read in %s", (line) => {
    expect(findRealRepositoryReads(line)).toHaveLength(1);
  });

  it.each([
    {
      name: "a multi-argument join from a root named after import.meta",
      lines: [
        'const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");',
        'const scheduleDir = join(repoRoot, "docs", "ja", "projects", "prj-0001", "schedule");',
      ],
      line: 2,
    },
    {
      name: "a root taken from process.cwd()",
      lines: [
        "const base = process.cwd();",
        'readFileSync(join(base, "docs/ja/projects/a.md"), "utf8");',
      ],
      line: 2,
    },
    {
      name: "a root derived from another real root and split over lines",
      lines: [
        "const here = import.meta.dirname;",
        'const top = join(here, "..");',
        "const config = join(",
        "  top,",
        '  ".specdojo",',
        '  "exec-defaults.yaml",',
        ");",
      ],
      line: 3,
    },
  ])("detects $name", ({ lines, line }) => {
    expect(findRealRepositoryReads(lines.join("\n"))).toEqual([{ line, name: ROOT_JOIN_NAME }]);
  });

  it.each([
    ['join(root, "docs/ja/projects/prj-0001/010-deliverables-catalog")'],
    ['join(REAL_REPO_ROOT, "docs/ja/specdojo/templates")'],
    ['readFileSync(".specdojo/specdojo.config.json", "utf8")'],
    [
      [
        'const root = mkdtempSync(join(tmpdir(), "specdojo-"));',
        'join(root, "docs", "ja", "projects", "prj-0001");',
      ].join("\n"),
    ],
    [
      [
        'const repoRoot = join(import.meta.dirname, "..");',
        'join(repoRoot, "docs", "specdojo", "schemas", "v1");',
        'join(repoRoot, "tests", "fixtures", "project-docs", "prj-0001", "schedule");',
      ].join("\n"),
    ],
    [
      [
        'const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");',
        'const child = spawn(process.execPath, ["--import", "tsx", root]);',
        'const repo = fixture([{ id: "child" }]);',
        'writeFileSync(join(repo, ".specdojo/specdojo.config.json"), "{}");',
      ].join("\n"),
    ],
    [
      [
        'const repoRoot = join(import.meta.dirname, "../../..");',
        "// project-docs-boundary: allow — checks the real records and skips once they move.",
        'const execution = join(repoRoot, "docs/ja/projects/prj-0001/execution");',
      ].join("\n"),
    ],
  ])("allows temporary roots, distributed kata, fixtures, and marked reads in %s", (source) => {
    expect(findRealRepositoryReads(source)).toEqual([]);
  });
});
