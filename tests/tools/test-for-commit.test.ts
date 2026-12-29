import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  classifyChanges,
  documentKindsByTest,
  PATH_ROUTING_DECLARATIONS,
  runTestsForCommit,
  selectTests,
  type TestSelection,
} from "../../tools/test-for-commit.mjs";

const TEMPLATE = "docs/ja/specdojo/templates/a-template.md";
const EXEC_TEMPLATE = "docs/en/specdojo/exec-templates/a-template.md";

describe("classifyChanges", () => {
  it("collects the kinds of the changed kata documents", () => {
    const actual = classifyChanges([TEMPLATE, EXEC_TEMPLATE, "docs/en/specdojo/templates/b.yaml"]);

    expect(actual).toEqual({ mode: "documents", kinds: ["exec-templates", "templates"] });
  });

  it.each([
    { name: "a source file", file: "src/specdojo.ts" },
    { name: "a test", file: "tests/tools/test-for-commit.test.ts" },
    { name: "the vitest settings", file: "vitest.config.ts" },
    { name: "a tool", file: "tools/lint-changed.mjs" },
    { name: "the dependencies", file: "package.json" },
    { name: "a shared schema", file: "docs/specdojo/schemas/v1/dct.schema.yaml" },
    { name: "a kata schema", file: "docs/ja/specdojo/schemas/a.schema.yaml" },
    { name: "a product document", file: "docs/ja/product/index.md" },
    { name: "a translation record", file: "docs/en/translated-from.yaml" },
    { name: "a file that is not a document", file: "docs/ja/specdojo/templates/a.ts" },
    { name: "an unknown directory", file: "docs/ja/specdojo/added-later/a.md" },
  ])("runs every test when $name is changed with a template", ({ file }) => {
    expect(classifyChanges([TEMPLATE, file])).toEqual({
      mode: "full",
      reason: `not a kata document: ${file}`,
    });
  });

  it("runs every test when no change is known", () => {
    expect(classifyChanges([])).toEqual({ mode: "full", reason: "no staged change was found" });
  });
});

describe("a test added to a repository", () => {
  let root: string;

  function write(file: string, lines: string[]): void {
    const target = path.join(root, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, `${lines.join("\n")}\n`, "utf8");
  }

  function kindsOf(lines: string[]): string[] {
    write("tests/added.test.ts", lines);
    const kinds = documentKindsByTest(root, ["tests/added.test.ts"]).get("tests/added.test.ts");
    return [...(kinds ?? [])].sort();
  }

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), "test-for-commit-"));
    write("src/render.ts", [
      'import { TEMPLATE_DIR } from "./paths.js";',
      "export function render(root: string) { return join(root, TEMPLATE_DIR, name()); }",
      'export function name() { return "a-template.md"; }',
      "export function unrelated() { return 1; }",
    ]);
    write("src/paths.ts", ['export const TEMPLATE_DIR = "docs/ja/specdojo/templates";']);
    write("src/index.ts", [
      'export * from "./render.js";',
      'export { render as draw } from "./render.js";',
    ]);
    write("src/cli.ts", ['import { render } from "./render.js";', "void render(process.cwd());"]);
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it.each([
    { name: "a path", line: 'readFileSync("docs/ja/specdojo/templates/a-template.md");' },
    { name: "a joined path", line: 'join(root, "docs", locale, "specdojo", "templates", name);' },
    { name: "a template literal", line: "read(`docs/${locale}/specdojo/templates/${name}`);" },
    {
      name: "a URL relative to the test",
      line: 'new URL("../docs/en/specdojo/templates/", import.meta.url);',
    },
    { name: "the name of the kind", line: 'readKata(root, "templates");' },
  ])("is found when it names the documents by $name", ({ line }) => {
    expect(kindsOf([line])).toEqual(["templates"]);
  });

  it.each([
    { name: "the kind is a variable", line: "read(`docs/ja/specdojo/${kind}/a.md`);" },
    { name: "it reads all kinds", line: 'walk(join(root, "docs/ja/specdojo"));' },
    { name: "it globs the documents", line: 'globFilesSync("docs/en/**/*.md");' },
    { name: "it starts from docs", line: 'const docs = join(process.cwd(), "docs");' },
  ])("is related to every kind when $name", ({ line }) => {
    expect(kindsOf([line])).toEqual(["*"]);
  });

  it.each([
    { name: "a function", lines: ['import { render } from "../src/render.js";', "render(root);"] },
    {
      name: "a re-exported function",
      lines: ['import { render } from "../src/index.js";', "render(root);"],
    },
    {
      name: "a renamed function",
      lines: ['import { draw } from "../src/index.js";', "draw(root);"],
    },
    {
      name: "a namespace",
      lines: ['import * as api from "../src/render.js";', "api.render(root);"],
    },
    {
      name: "a dynamic import",
      lines: ['const { render } = await import("../src/render.js");', "render(root);"],
    },
    { name: "a child process", lines: ['spawnSync("node", ["--import", "tsx", "src/cli.ts"]);'] },
  ])("is found when it reads the documents through $name", ({ lines }) => {
    expect(kindsOf(lines)).toEqual(["templates"]);
  });

  it("is found when a helper of the tests reads the documents", () => {
    write("tests/helpers/kata.ts", ['export const DIR = "docs/ja/specdojo/exec-templates";']);

    expect(kindsOf(['import { DIR } from "./helpers/kata.js";', "read(DIR);"])).toEqual([
      "exec-templates",
    ]);
  });

  it.each([
    {
      name: "uses another function of the same module",
      lines: ['import { unrelated } from "../src/render.js";', "unrelated();"],
    },
    {
      name: "imports only a type",
      lines: ['import type { render } from "../src/render.js";', "check();"],
    },
    { name: "reads only a shared schema", lines: ['read("docs/specdojo/schemas/v1/a.yaml");'] },
    {
      name: "reads the packaged settings templates",
      lines: ['join(root, "templates", "claude", "settings.json");'],
    },
    { name: "mentions the documents in a comment", lines: ["// docs/ja/specdojo/templates"] },
  ])("is not selected when it $name", ({ lines }) => {
    expect(kindsOf(lines)).toEqual([]);
  });
});

// このリポジトリのテストのうち、文書を読むと分かっているものが選ばれることを実物で確かめる。
// 見分け方を変えて漏れたら、ここで落ちる。
describe("tests of this repository", () => {
  const repositoryRoot = path.join(import.meta.dirname, "..", "..");
  let templates: TestSelection;
  let execTemplates: TestSelection;

  beforeAll(async () => {
    templates = await selectTests(repositoryRoot, [TEMPLATE]);
    execTemplates = await selectTests(repositoryRoot, [EXEC_TEMPLATE]);
  }, 120_000);

  function selectedOf(selection: TestSelection): string[] {
    if (selection.mode === "full") throw new Error(selection.reason);
    return selection.selected;
  }

  it.each([
    "tests/docs/specdojo/translations.test.ts",
    "tests/docs/specdojo/shared-recipe.test.ts",
    "tests/repo/package-distribution.integration.test.ts",
    "tests/src/catalog/catalog-sizes.test.ts",
    "tests/src/catalog/english-templates.test.ts",
    "tests/src/catalog/scaffold.test.ts",
    "tests/src/docs/template-resolution.test.ts",
    "tests/src/register/register.test.ts",
    "tests/src/register/template-locale.test.ts",
    "tests/src/register/commit.integration.test.ts",
    "tests/src/shared/document-headings.test.ts",
  ])("%s runs for a template", (test) => {
    expect(selectedOf(templates)).toContain(test);
  });

  it.each([
    "tests/docs/specdojo/translations.test.ts",
    "tests/repo/package-distribution.integration.test.ts",
    "tests/src/commands/agent-role-guard.test.ts",
    "tests/src/exec/plan-conventions.test.ts",
    "tests/src/exec/plans.test.ts",
    "tests/src/exec/register-plan-escape.test.ts",
    "tests/src/exec/review-template-table.test.ts",
    "tests/src/exec/exec-run-locale.integration.test.ts",
    "tests/src/job/job.test.ts",
  ])("%s runs for an exec template", (test) => {
    expect(selectedOf(execTemplates)).toContain(test);
  });

  it.each([
    "tests/tools/protect-main-push.test.ts",
    "tests/src/register/date.test.ts",
    "tests/src/shared/git-network.integration.test.ts",
  ])("%s does not run for either", (test) => {
    expect([...selectedOf(templates), ...selectedOf(execTemplates)]).not.toContain(test);
  });

  it("leaves out a substantial part of the tests", () => {
    for (const selection of [templates, execTemplates]) {
      if (selection.mode === "full") throw new Error(selection.reason);
      expect(selection.selected.length / selection.total).toBeLessThan(0.7);
    }
  });

  it("names only existing declarations as path routing", () => {
    for (const [file, names] of Object.entries(PATH_ROUTING_DECLARATIONS)) {
      const text = readFileSync(path.join(repositoryRoot, file), "utf8");
      const missing = names.filter(
        (name) => !new RegExp(`(?:const|function) ${name}\\b`).test(text),
      );
      expect(missing).toEqual([]);
    }
  });
});

describe("runTestsForCommit", () => {
  const calls: Array<readonly string[]> = [];
  const output: string[] = [];
  const recording = {
    root: "/repo",
    run: (_root: string, files: readonly string[]) => {
      calls.push(files);
      return 3;
    },
    write: (message: string) => output.push(message),
  };

  beforeEach(() => {
    calls.length = 0;
    output.length = 0;
  });

  it("runs only the selected tests and returns their status", async () => {
    const status = await runTestsForCommit({
      ...recording,
      readStagedPaths: () => [TEMPLATE],
      select: async () => ({
        mode: "documents",
        kinds: ["templates"],
        selected: ["tests/a.test.ts"],
        total: 4,
      }),
    });

    expect(status).toBe(3);
    expect(calls).toEqual([["tests/a.test.ts"]]);
    expect(output.join("")).toContain("1 of 4 test files may read templates");
  });

  it("runs every test for a commit with code", async () => {
    const status = await runTestsForCommit({
      ...recording,
      readStagedPaths: () => [TEMPLATE, "src/specdojo.ts"],
    });

    expect(status).toBe(3);
    expect(calls).toEqual([[]]);
    expect(output.join("")).toContain("all tests: not a kata document: src/specdojo.ts");
  });

  it("runs every test when the staged changes cannot be read", async () => {
    await runTestsForCommit({
      ...recording,
      readStagedPaths: () => {
        throw new Error("git diff --cached failed");
      },
    });

    expect(calls).toEqual([[]]);
    expect(output.join("")).toContain("could not select tests: git diff --cached failed");
  });

  it("runs every test when the selection fails", async () => {
    await runTestsForCommit({
      ...recording,
      readStagedPaths: () => [TEMPLATE],
      select: async () => {
        throw new Error("unreadable test");
      },
    });

    expect(calls).toEqual([[]]);
    expect(output.join("")).toContain("could not select tests: unreadable test");
  });

  it("only prints the selection with list", async () => {
    const status = await runTestsForCommit({
      ...recording,
      list: true,
      readStagedPaths: () => ["src/specdojo.ts"],
    });

    expect(status).toBe(0);
    expect(calls).toEqual([]);
  });
});
