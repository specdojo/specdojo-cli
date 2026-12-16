import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { gitEnvironment } from "../../../../src/shared/git-environment.js";
import { parseTestInventory } from "../../../../src/test-docs/cbt/inventory.js";

const entry = resolve("src/specdojo.ts");
const tsx = resolve("node_modules/tsx/dist/loader.mjs");
const fixtures = "tests/fixtures/test-docs-cbt";
let root: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-test-docs-collect-")));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function put(relative: string, content: string): void {
  const target = join(root, relative);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content, "utf8");
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() }).trim();
}

function commitAll(): string {
  git(root, "init", "--quiet");
  git(root, "add", "--all");
  git(root, "commit", "--quiet", "--message", "test");
  return git(root, "rev-parse", "HEAD");
}

// 収集は vitest を同じプロセスで動かすため、このテストの vitest から切り離した CLI で流す。
function collect(cwd: string, ...args: string[]) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^(?:VITEST|TEST$|NODE_ENV$)/.test(name)),
  );
  const result = spawnSync(
    process.execPath,
    ["--import", tsx, entry, "test-docs", "collect", ...args],
    { cwd, encoding: "utf8", env, timeout: 25_000 },
  );
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

const readOutput = (path: string) => parseTestInventory(readFileSync(path, "utf8"), path);

// `vitest/node` の代わりに code を返す、対象のリポジトリの vitest。
function putVitest(code: string): void {
  put(".gitignore", "node_modules/\nreports/\n");
  put(
    "node_modules/vitest/package.json",
    JSON.stringify({ name: "vitest", type: "module", exports: { "./node": "./node.js" } }),
  );
  put("node_modules/vitest/node.js", code);
  commitAll();
}

describe("test-docs collect --tool vitest", () => {
  it("lists every test of the vitest in this repository without running it", () => {
    const output = join(root, "inventory/vitest.json");
    const result = collect(
      process.cwd(),
      "--tool",
      "vitest",
      "--vitest-config",
      `${fixtures}/vitest/vitest.config.ts`,
      "--output",
      output,
    );
    expect(result.status, result.stderr).toBe(0);

    const { commit, tests, tool } = readOutput(output);
    expect(tool.name).toBe("vitest");
    expect(commit).toBe(git(process.cwd(), "rev-parse", "HEAD"));
    const group = "現金販売の会計";
    const file = `${fixtures}/vitest/cases/cash-sale.case.ts`;
    const scenario = { file, project: "scenario" };
    expect(tests).toEqual([
      {
        ...scenario,
        titlePath: [group, "会計を確定すると控えが 1 件残る"],
        line: 11,
        mode: "run",
        retry: 1,
        tags: ["@req:bac-checkout:BAC-01"],
      },
      {
        ...scenario,
        titlePath: [group, "名前に tag を書く @req:bac-checkout:BAC-02"],
        line: 12,
        mode: "run",
        retry: 3,
        tags: ["@req:bac-checkout:BAC-02"],
      },
      {
        ...scenario,
        titlePath: [group, "遅い試験"],
        line: 13,
        mode: "run",
        retry: 2,
        tags: ["@slow"],
      },
      ...[
        { titlePath: [group, "お釣りを計算する > 100 円"], line: 14, mode: "run" },
        { titlePath: [group, "お釣りを計算する > 500 円"], line: 14, mode: "run" },
        { titlePath: [group, "飛ばす試験"], line: 15, mode: "skip" },
        { titlePath: [group, "これから書く試験"], line: 16, mode: "todo" },
        { titlePath: [group, "入れ子", "入れ子の中の試験"], line: 18, mode: "run" },
        { titlePath: [group, "飛ばす組", "飛ばす組の中の試験"], line: 21, mode: "skip" },
        { titlePath: ["describe の外の試験"], line: 25, mode: "run" },
      ].map((test) => ({ ...scenario, ...test, retry: 1, tags: [] })),
      {
        file: `${fixtures}/vitest/cases/receipt.case.ts`,
        titlePath: ["別の project の試験"],
        project: "contract",
        line: 3,
        mode: "run",
        retry: 1,
        tags: [],
      },
    ]);
  });

  // 受入の例 E5 の収集の側: 集められないテストがあれば、一覧を書かない
  it("E5: names each .only and each file that cannot be loaded, and writes nothing", () => {
    const output = join(root, "inventory/vitest.json");
    const result = collect(
      process.cwd(),
      "--tool",
      "vitest",
      "--vitest-config",
      `${fixtures}/vitest/failing.config.ts`,
      "--output",
      output,
    );

    expect(result.status).toBe(2);
    expect(result.stderr).toContain("broken.case.ts: 読み込みに失敗する例");
    expect(result.stderr).toContain("only.case.ts > only の例 > これだけ流れる: remove .only");
    expect(result.stderr).toContain("only-describe.case.ts > only の組: remove .only");
    expect(result.stderr).toContain(
      "only-in-skip.case.ts > 飛ばす組 > 飛ばす組の中の only: remove .only",
    );
    expect(existsSync(output)).toBe(false);
  });

  it("stops on a filter in the vitest config", () => {
    const output = join(root, "inventory/vitest.json");
    const result = collect(
      process.cwd(),
      "--tool",
      "vitest",
      "--vitest-config",
      `${fixtures}/vitest/narrowed.config.ts`,
      "--output",
      output,
    );

    expect(result.status).toBe(2);
    expect(result.stderr).toContain("test.testNamePattern narrows the tests");
    expect(existsSync(output)).toBe(false);
  });

  it.each([
    [
      "without createVitest",
      `export const version = "0.34.0";`,
      /createVitest or version is missing \(0\.34\.0\)/,
    ],
    [
      "without collect",
      `export const version = "1.0.0";
export const createVitest = async () => ({ config: {}, projects: [], close: async () => {} });`,
      /vitest 1\.0\.0: has no collect API/,
    ],
    [
      "without test tags",
      `export const version = "4.0.0";
const config = { allowOnly: false };
const project = { name: "", config };
const test = { type: "test", name: "t", options: { mode: "run" }, result: () => ({}) };
const testModule = {
  moduleId: process.cwd() + "/a.test.ts", project, children: [test], errors: () => [],
};
export const createVitest = async () => ({
  config, projects: [project], close: async () => {},
  collect: async () => ({ testModules: [testModule], unhandledErrors: [] }),
});`,
      /vitest 4\.0\.0: does not report the tags of a test/,
    ],
  ])("stops on a vitest %s", (_label, code, message) => {
    putVitest(code);
    const result = collect(root, "--tool", "vitest", "--output", "reports/vitest.json");

    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(message);
    expect(existsSync(join(root, "reports"))).toBe(false);
  });

  it("stops when the repository has no vitest", () => {
    put("a.txt", "a");
    commitAll();
    const result = collect(root, "--tool", "vitest", "--output", "reports/vitest.json");

    expect(result.status).toBe(2);
    expect(result.stderr).toContain("cannot find vitest/node");
    expect(existsSync(join(root, "reports"))).toBe(false);
  });
});

describe("test-docs collect --tool playwright", () => {
  const playwright = ["--tool", "playwright", "--input", "reports/list.json"];
  const output = "reports/inventory/playwright.json";

  // 実物の出力の場所（/work/app）を、対象のリポジトリの場所に置き換える。
  function putList(name: string): void {
    const text = readFileSync(resolve(fixtures, "playwright-1.66.0", name), "utf8");
    put("reports/list.json", text.replaceAll("/work/app", root.replaceAll("\\", "/")));
  }

  beforeEach(() => {
    put(".gitignore", "reports/\n");
    put("tests/smoke/cash-sale.test.ts", "// test\n");
  });

  it("writes the commit, dirty, and paths relative to the repository", () => {
    const commit = commitAll();
    putList("list.json");
    const result = collect(root, ...playwright, "--output", output);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toContain(`wrote: ${output} (20 tests)\n`);
    expect(result.stderr).not.toContain("uncommitted");

    const text = readFileSync(join(root, output), "utf8");
    expect(text).not.toContain(root);
    expect(parseTestInventory(text, output)).toMatchObject({ commit, dirty: false });
    const { tests } = parseTestInventory(text, output);
    // ファイルと project の順に並べ、その中は書いた順を保つ。
    expect(tests.map((test) => test.project)).toEqual([
      ...Array<string>(10).fill("desktop"),
      ...Array<string>(10).fill("mobile"),
    ]);
    expect(tests[0]).toEqual({
      file: "tests/smoke/cash-sale.test.ts",
      titlePath: ["describe の外の試験"],
      project: "desktop",
      line: 13,
      mode: "run",
      retry: 1,
      tags: [],
    });
  });

  it("marks the inventory as dirty and names the uncommitted file", () => {
    commitAll();
    putList("list.json");
    put("tests/smoke/new.test.ts", "// not committed\n");
    const result = collect(root, ...playwright, "--output", output);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toContain("uncommitted files: tests/smoke/new.test.ts");
    expect(readOutput(join(root, output)).dirty).toBe(true);
  });

  it("E5: writes nothing for a list with errors", () => {
    commitAll();
    putList("list-broken.json");
    const result = collect(root, ...playwright, "--output", output);

    expect(result.status).toBe(2);
    expect(result.stderr).toContain("Cannot find module './missing-module'");
    expect(existsSync(join(root, output))).toBe(false);
  });

  it("stops on a missing input, options of the other tool, and a directory without a commit", () => {
    const noCommit = collect(root, ...playwright, "--output", output);
    expect(noCommit.status).toBe(2);
    expect(noCommit.stderr).toContain("cannot read the commit");

    commitAll();
    const noFile = collect(root, ...playwright, "--output", output);
    expect(noFile.status).toBe(2);
    expect(noFile.stderr).toContain("reports/list.json: cannot read the Playwright list");

    const noInput = collect(root, "--tool", "playwright", "--output", output);
    expect(noInput.status).toBe(2);
    expect(noInput.stderr).toContain("--input: is required");

    const otherTool = collect(root, ...playwright, "--vitest-config", "a.ts", "--output", output);
    expect(otherTool.status).toBe(2);
    expect(otherTool.stderr).toContain("--vitest-config: is only for --tool vitest");
    expect(existsSync(join(root, output))).toBe(false);
  });
});
