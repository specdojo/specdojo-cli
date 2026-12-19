import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { collectPlaywrightTests } from "../../../../src/test-docs/cbt/collect-playwright.js";
import { CbtInputError } from "../../../../src/test-docs/cbt/errors.js";

// Playwright 1.66.0 の実物の出力（説明は同じ場所の README.txt）。
const fixture = (name: string): string =>
  readFileSync(
    new URL(`../../../fixtures/test-docs-cbt/playwright-1.66.0/${name}`, import.meta.url),
    "utf8",
  );
const collect = (text: string, root = "/work/app") => collectPlaywrightTests(text, "pw.json", root);

interface ListConfig {
  argv?: string[];
  projects: Array<{ id: string; retries: number }>;
  filteredProjects: Array<Record<string, unknown>>;
  grep: unknown;
  grepInvert: unknown;
}

// 実物の list.json の config の一部だけを変える。
function listWith(change: (config: ListConfig) => void): string {
  const report = JSON.parse(fixture("list.json")) as { config: ListConfig };
  change(report.config);
  return JSON.stringify(report);
}
const listWithArguments = (...args: string[]): string =>
  listWith((config) => config.argv?.push(...args));

describe("collectPlaywrightTests", () => {
  it("keeps the mode, tags, nesting, and every row of a list made by Playwright", () => {
    const { tool, tests } = collect(fixture("list.json"));
    const rows = (project: string) =>
      tests
        .filter((test) => test.project === project)
        .map((test) => [test.titlePath, test.line, test.mode, test.tags]);

    expect(tool).toEqual({ name: "playwright", version: "1.66.0" });
    expect(rows("desktop")).toEqual([
      [["describe の外の試験"], 13, "run", []],
      [["現金販売の会計", "会計を確定すると控えが 1 件残る"], 4, "run", ["@smoke"]],
      [
        ["現金販売の会計", "要求の tag を annotation で書く"],
        5,
        "run",
        ["@req:bac-checkout:BAC-01"],
      ],
      [["現金販売の会計", "お釣りを計算する > 100 円"], 6, "run", []],
      [["現金販売の会計", "お釣りを計算する > 500 円"], 6, "run", []],
      [["現金販売の会計", "飛ばす試験"], 7, "skip", []],
      [["現金販売の会計", "直すまで流さない試験"], 8, "fixme", []],
      [["現金販売の会計", "必ず失敗する"], 9, "run", []],
      [["現金販売の会計", "2 回目で通る"], 10, "run", []],
      [["現金販売の会計", "入れ子", "入れ子の中の試験"], 11, "run", []],
    ]);
    expect(rows("mobile")).toEqual(rows("desktop"));
    expect(tests).toHaveLength(20);
    expect(new Set(tests.map((test) => test.file))).toEqual(
      new Set(["tests/smoke/cash-sale.test.ts"]),
    );
    expect(new Set(tests.map((test) => test.retry))).toEqual(new Set([1]));
  });

  it("reads the retries of each project", () => {
    const { tests } = collect(
      listWith((config) => {
        config.projects[1].retries = 3;
      }),
    );

    expect(new Set(tests.map((test) => `${test.project} ${test.retry}`))).toEqual(
      new Set(["desktop 1", "mobile 3"]),
    );
  });

  it.each([
    ["a file that cannot be loaded", "list-broken.json", /errors: .*Cannot find module/],
    ["test.only found by --forbid-only", "list-only-forbidden.json", /errors: .*'\.only'/],
    ["a list without --forbid-only", "list-only-unchecked.json", /forbidOnly: .*--forbid-only/],
    ["a shard", "list-shard.json", /config\.shard: lists only one shard/],
    ["a name filter", "list-grep.json", /config\.argv: --grep narrows the tests/],
    ["an execution report", "run.json", /config\.argv: has no --list/],
  ])("stops on %s made by Playwright", (_label, name, message) => {
    expect(() => collect(fixture(name))).toThrow(message);
    expect(() => collect(fixture(name))).toThrow(CbtInputError);
  });

  it.each([
    [["cash-sale"], /cash-sale narrows/],
    [["-g控え"], /-g控え narrows/],
    [["-G", "控え"], /-G narrows/],
    [["--grep-invert=控え"], /--grep-invert=控え narrows/],
    [["--last-failed"], /--last-failed narrows/],
    [["--only-changed=main"], /--only-changed=main narrows/],
    [["--project=desktop", "cash-sale"], /cash-sale narrows/],
    [["--workers", "2", "cash-sale"], /cash-sale narrows/],
    [["--added-later"], /cannot tell whether --added-later narrows/],
  ])("stops on the arguments %j", (args, message) => {
    expect(() => collect(listWithArguments(...args))).toThrow(message);
  });

  it("accepts arguments that do not narrow the tests", () => {
    const text = listWithArguments(
      "--config",
      "playwright.config.ts",
      "-j4",
      "--workers=2",
      "--project",
      "desktop",
      "mobile",
      "--quiet",
      "--",
      "passed-to-the-config",
    );

    expect(collect(text).tests).toHaveLength(20);
  });

  it.each([
    [
      "a project left out by --project",
      listWith((config) => config.filteredProjects.pop()),
      /filteredProjects: the project "mobile" was left out/,
    ],
    [
      "grepInvert in the config",
      listWith((config) => {
        config.grepInvert = {};
      }),
      /config\.grepInvert: narrows/,
    ],
    [
      "a list of grep in a project",
      listWith((config) => {
        config.filteredProjects[0].grep = [{}, {}];
      }),
      /config\.grep: narrows/,
    ],
    [
      "a report without the arguments",
      listWith((config) => {
        delete config.argv;
      }),
      /config\.argv: is missing/,
    ],
    ["another JSON", "{}", /is not a Playwright JSON report/],
    ["text that is not JSON", "Listing tests:", /invalid JSON/],
  ])("stops on %s", (_label, text, message) => {
    expect(() => collect(text)).toThrow(message);
    expect(() => collect(text)).toThrow(CbtInputError);
  });

  it("stops when the tests are outside the repository", () => {
    expect(() => collect(fixture("list.json"), "/work/other")).toThrow(/outside the repository/);
  });
});
