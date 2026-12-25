import { describe, expect, it } from "vitest";
import {
  isScanned,
  scannedDirectories,
  usesTemporaryDirectory,
  type ScanModule,
} from "../../../src/exec/source-scans.js";

const DIRECTORIES = new Set([
  "src",
  "tests",
  "tests/src",
  "tests/src/rules",
  "tools",
  "docs",
  "docs/en",
  "docs/ja/samples",
]);

function scan(lines: string[], modules: ScanModule[] = []): readonly string[] {
  const text = lines.join("\n");
  return scannedDirectories({
    file: "tests/src/rules/rule.test.ts",
    text,
    modules,
    usesTemporaryDirectory: usesTemporaryDirectory(text),
    isDirectory: (directory) => DIRECTORIES.has(directory),
  });
}

describe("scannedDirectories", () => {
  it.each([
    {
      name: "a root from import.meta.url joined to listed directories",
      lines: [
        'const ROOT = fileURLToPath(new URL("../../..", import.meta.url));',
        'for (const dir of ["src", "tools"]) list(join(ROOT, dir));',
        "function list(dir: string) { return readdirSync(dir); }",
      ],
      expected: ["src", "tools"],
    },
    {
      name: "a root from process.cwd()",
      lines: ['const sourceRoot = join(process.cwd(), "src");', "readdirSync(sourceRoot);"],
      expected: ["src"],
    },
    {
      name: "a directory below the root reached from import.meta.dirname",
      lines: ['const testsRoot = join(import.meta.dirname, "../..");', "readdirSync(testsRoot);"],
      expected: ["tests"],
    },
    {
      name: "the root itself",
      lines: ["const root = process.cwd();", "readdirSync(root, { recursive: true });"],
      expected: [""],
    },
    {
      name: "a root whose scanned directories cannot be read from the text",
      lines: [
        "const root = process.cwd();",
        "for (const x of targets) readdirSync(join(root, x));",
      ],
      expected: [""],
    },
    {
      name: "a root returned by a function",
      lines: ['const dir = join(repositoryRoot(), "docs", "en");', "await readdir(dir);"],
      expected: ["docs"],
    },
    {
      name: "a glob relative to the working directory, next to a temporary directory",
      lines: ['globFilesSync("docs/en/**/*.md");', 'mkdtempSync(join(tmpdir(), "x-"));'],
      expected: ["docs/en"],
    },
    {
      name: "relative directories without a root",
      lines: ["const directory = `docs/${locale}/templates`;", "readdirSync(directory);"],
      expected: ["docs"],
    },
    {
      name: "the files git tracks",
      lines: ["const root = process.cwd();", 'git(root, "ls-files", "src");'],
      expected: ["src"],
    },
  ])("reads the scanned directories from $name", ({ lines, expected }) => {
    expect(scan(lines)).toEqual(expected);
  });

  it.each([
    {
      name: "a temporary directory, restoring the working directory afterwards",
      lines: [
        "let originalCwd: string;",
        "originalCwd = process.cwd();",
        'const root = mkdtempSync(join(tmpdir(), "x-"));',
        "process.chdir(root);",
        'readdirSync(join(root, "src"));',
        "process.chdir(originalCwd);",
      ],
    },
    {
      name: "a temporary directory passed as cwd",
      lines: [
        'const root = mkdtempSync(join(tmpdir(), "x-"));',
        'globFilesSync("docs/**/*.md", { cwd: root });',
      ],
    },
    {
      name: "nothing, reading one file of the repository",
      lines: ['readFileSync(join(process.cwd(), "src", "a.ts"), "utf8");'],
    },
    {
      name: "nothing, mentioning the repository only in a comment",
      lines: [
        "// join(process.cwd(), ...) は使わない",
        'const root = mkdtempSync(join(tmpdir(), "x-"));',
        'readdirSync(join(root, "src"));',
      ],
    },
  ])("does not treat a test that enumerates $name as a scan", ({ lines }) => {
    expect(scan(lines)).toEqual([]);
  });

  describe("through a module", () => {
    const module: ScanModule = {
      file: "tools/check.mjs",
      text: [
        "const ROOT = path.dirname(fileURLToPath(import.meta.url));",
        "export function collect(options = {}) {",
        '  return readdirSync(path.join(options.root ?? ROOT, "src"));',
        "}",
      ].join("\n"),
    };

    it.each([
      ["called on the real repository", "collect({ root: process.cwd() });", ["src"]],
      ["called with its own default root", "collect();", ["src"]],
      ["called after a spread", "const x = { ...collect(process.cwd()) };", ["src"]],
      ["called on a temporary directory", "collect({ root: fixture.root });", []],
      ["only imported", 'import { collect } from "../../../tools/check.mjs";', []],
    ])("follows a function that enumerates, %s", (_, line, expected) => {
      expect(scan([line], [module])).toEqual(expected);
    });
  });
});

describe("isScanned", () => {
  it("matches files inside the directories only", () => {
    expect(isScanned("src/a.ts", ["src"])).toBe(true);
    expect(isScanned("src-old/a.ts", ["src"])).toBe(false);
    expect(isScanned("README.md", [""])).toBe(true);
    expect(isScanned("README.md", [])).toBe(false);
  });
});
