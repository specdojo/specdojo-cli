import { describe, expect, it } from "vitest";
import { testDocsTranslator } from "../../../src/test-docs/messages/index.js";
import {
  mergeTestRecords,
  parseJunitReport,
  parsePlaywrightReport,
} from "../../../src/test-docs/reports.js";
import type { ReportSource } from "../../../src/test-docs/types.js";

const playwrightSource: ReportSource = {
  path: "reports/at.json",
  format: "playwright",
  pathPrefix: "tests/acceptance/",
};

const playwrightReport = JSON.stringify({
  config: {},
  suites: [
    {
      title: "cash-sale/commit.spec.ts",
      file: "cash-sale/commit.spec.ts",
      specs: [
        {
          title: "describe の外のテスト",
          file: "cash-sale/commit.spec.ts",
          line: 2,
          tags: [],
          tests: [
            { expectedStatus: "passed", status: "expected", results: [{ status: "passed" }] },
          ],
        },
      ],
      suites: [
        {
          title: "会計確定の成立",
          file: "cash-sale/commit.spec.ts",
          specs: [
            {
              title: "商品Aを2個で会計すると合計60円になる",
              file: "cash-sale/commit.spec.ts",
              line: 5,
              tags: ["req:bac-sample:BAC-01", "@p0"],
              tests: [
                { expectedStatus: "passed", status: "expected", results: [{ status: "passed" }] },
                {
                  expectedStatus: "passed",
                  status: "flaky",
                  results: [{ status: "failed" }, { status: "passed" }],
                },
              ],
            },
            {
              title: "取消すると在庫が戻る",
              file: "cash-sale/commit.spec.ts",
              line: 9,
              tags: ["p1"],
              tests: [
                {
                  expectedStatus: "skipped",
                  status: "skipped",
                  annotations: [{ type: "fixme", description: "画面の仕様が未定" }],
                  results: [{ status: "skipped" }],
                },
              ],
            },
            {
              title: "レポートに結果がない",
              file: "cash-sale/commit.spec.ts",
              line: 12,
              tags: [],
              tests: [
                {
                  expectedStatus: "passed",
                  annotations: [{ type: "req", description: "bac-sample:BAC-02" }],
                  results: [],
                },
              ],
            },
          ],
        },
      ],
    },
  ],
});

describe("parsePlaywrightReport", () => {
  it("reads tags, the top-level describe, states and aggregated results from the JSON reporter", () => {
    const records = parsePlaywrightReport(playwrightReport, playwrightSource);

    expect(
      records.map((record) => ({
        file: record.file,
        describe: record.describe,
        title: record.title,
        tags: record.tags,
        state: record.state,
        stateReason: record.stateReason,
        result: record.result,
      })),
    ).toEqual([
      {
        file: "tests/acceptance/cash-sale/commit.spec.ts",
        describe: null,
        title: "describe の外のテスト",
        tags: [],
        state: "active",
        stateReason: null,
        result: "passed",
      },
      {
        file: "tests/acceptance/cash-sale/commit.spec.ts",
        describe: "会計確定の成立",
        title: "商品Aを2個で会計すると合計60円になる",
        tags: ["@req:bac-sample:BAC-01", "@p0"],
        state: "active",
        stateReason: null,
        result: "flaky",
      },
      {
        file: "tests/acceptance/cash-sale/commit.spec.ts",
        describe: "会計確定の成立",
        title: "取消すると在庫が戻る",
        tags: ["@p1"],
        state: "fixme",
        stateReason: "画面の仕様が未定",
        result: "skipped",
      },
      {
        file: "tests/acceptance/cash-sale/commit.spec.ts",
        describe: "会計確定の成立",
        title: "レポートに結果がない",
        tags: ["@req:bac-sample:BAC-02"],
        state: "active",
        stateReason: null,
        result: "not-run",
      },
    ]);
  });

  it("rejects a JSON file without a suites array and names the report", () => {
    expect(() => parsePlaywrightReport("{}", playwrightSource)).toThrow(
      /reports\/at\.json: Playwright JSON report must have a suites array/,
    );
  });
});

const junitSource: ReportSource = { path: "reports/unit.xml", format: "junit", pathPrefix: "" };

const junitReport = `<?xml version="1.0" encoding="UTF-8" ?>
<testsuites name="vitest tests" tests="4">
  <testsuite name="tests/unit/checkout.test.ts" tests="4">
    <testcase classname="tests/unit/checkout.test.ts" name="請求額の計算 &gt; 2個で60円になる" time="0.01">
    </testcase>
    <testcase classname="tests/unit/checkout.test.ts" name="請求額の計算 &gt; 在庫不足で拒否する @req:bac-sample:BAC-02" time="0.01">
      <failure message="expected out-of-stock">AssertionError</failure>
    </testcase>
    <testcase classname="tests/unit/checkout.test.ts" name="表示 &gt; 遷移を要求する" time="0">
      <skipped message="todo"/>
    </testcase>
    <testcase classname="tests/unit/checkout.test.ts" name="describe の外" time="0">
      <properties><property name="tags" value="@p2, @smoke"/></properties>
    </testcase>
  </testsuite>
</testsuites>`;

describe("parseJunitReport", () => {
  it("splits describe and test names, reads title tags and properties, and maps failure and skipped", () => {
    const records = parseJunitReport(junitReport, junitSource);

    expect(
      records.map((record) => [
        record.describe,
        record.title,
        record.tags,
        record.state,
        record.result,
      ]),
    ).toEqual([
      ["請求額の計算", "2個で60円になる", [], "active", "passed"],
      ["請求額の計算", "在庫不足で拒否する", ["@req:bac-sample:BAC-02"], "active", "failed"],
      ["表示", "遷移を要求する", [], "todo", "skipped"],
      [null, "describe の外", ["@p2", "@smoke"], "active", "passed"],
    ]);
    expect(records[0].file).toBe("tests/unit/checkout.test.ts");
  });

  it("reports an unclosed element with the report path", () => {
    expect(() => parseJunitReport("<testsuites><testsuite>", junitSource)).toThrow(
      /reports\/unit\.xml: unclosed tag <testsuite>/,
    );
  });
});

describe("results that cannot be read", () => {
  const withStatus = (status: string | undefined, results: unknown[]): string =>
    JSON.stringify({
      suites: [{ file: "a.spec.ts", specs: [{ title: "t", tests: [{ status, results }] }] }],
    });

  it("rejects a Playwright status it does not know instead of reading it as passed", () => {
    const text = withStatus("interrupted", [{}]);

    expect(() => parsePlaywrightReport(text, playwrightSource)).toThrow(
      "reports/at.json: 「t」の Playwright の status を読めない（interrupted）",
    );
    expect(() => parsePlaywrightReport(text, playwrightSource, testDocsTranslator("en"))).toThrow(
      'reports/at.json: unknown Playwright status of "t" (interrupted)',
    );
    expect(() => parsePlaywrightReport(withStatus(undefined, [{}]), playwrightSource)).toThrow(
      "status を読めない（-）",
    );
  });

  it("keeps a Playwright test without results as not run, whatever its status", () => {
    const [record] = parsePlaywrightReport(withStatus(undefined, []), playwrightSource);

    expect(record.result).toBe("not-run");
  });

  it.each([
    ["an unquoted attribute", `<testcase name="lost" line=3/>`, "testcase"],
    [
      "a failure with an attribute without a value",
      `<testcase name="t"><failure broken/></testcase>`,
      "failure",
    ],
  ])("rejects a JUnit element it cannot read: %s", (_case, element, name) => {
    const text = `<testsuites>\n<testsuite name="a">\n${element}\n</testsuite></testsuites>`;

    expect(() => parseJunitReport(text, junitSource)).toThrow(
      `reports/unit.xml: 3 行目の <${name}> を読めない`,
    );
    expect(() => parseJunitReport(text, junitSource, testDocsTranslator("en"))).toThrow(
      `reports/unit.xml: cannot read <${name}> on line 3`,
    );
  });

  it("does not take tags in comments, CDATA and attribute values for unreadable elements", () => {
    const text = `<!DOCTYPE testsuites><testsuites><!-- <testcase broken/> --><testsuite name="a">
<testcase name="a < b <c d>"><system-out><![CDATA[<div hidden>]]> 1 &lt; 2</system-out></testcase>
</testsuite></testsuites>`;

    expect(parseJunitReport(text, junitSource).map((record) => record.result)).toEqual(["passed"]);
  });
});

describe("mergeTestRecords", () => {
  it("fills a not-run test from a later report and unions the tags", () => {
    const listed = parsePlaywrightReport(playwrightReport, playwrightSource);
    const executed = listed.map((record) => ({
      ...record,
      result: "passed" as const,
      tags: [...record.tags, "@extra"],
    }));

    const merged = mergeTestRecords([listed, executed]);

    expect(merged).toHaveLength(4);
    expect(listed[3].result).toBe("not-run");
    expect(merged[3].result).toBe("passed");
    expect(merged[1].result).toBe("flaky");
    expect(merged[1].tags).toEqual(["@req:bac-sample:BAC-01", "@p0", "@extra"]);
  });

  it.each([
    ["passed", "failed", "failed"],
    ["failed", "passed", "failed"],
    ["passed", "flaky", "flaky"],
    ["skipped", "passed", "passed"],
    ["skipped", "failed", "failed"],
    ["failed", "not-run", "failed"],
  ] as const)(
    "merges the same test in several reports as it merges projects: %s, %s -> %s",
    (first, second, expected) => {
      const [record] = parsePlaywrightReport(playwrightReport, playwrightSource);

      const merged = mergeTestRecords([
        [{ ...record, result: first }],
        [{ ...record, result: second }],
      ]);

      expect(merged.map((entry) => entry.result)).toEqual([expected]);
    },
  );
});
