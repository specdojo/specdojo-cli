import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { collectPlaywrightTests } from "../../../../src/test-docs/cbt/collect-playwright.js";
import { CbtInputError } from "../../../../src/test-docs/cbt/errors.js";
import { evaluateCbt, type CbtEvaluation } from "../../../../src/test-docs/cbt/evaluate.js";
import { formatTestInventory } from "../../../../src/test-docs/cbt/inventory.js";
import { combineRounds, type CbtTestResult } from "../../../../src/test-docs/cbt/results.js";
import { formatTestRunRecord } from "../../../../src/test-docs/cbt/run-record.js";
import {
  CBT_DEFAULT_FAIL_ON,
  type InventoryTest,
  type TestRunRecord,
} from "../../../../src/test-docs/cbt/types.js";

const COMMIT = "a".repeat(40);
const OTHER_COMMIT = "b".repeat(40);
const OWN_FILE = "tests/own/sale.test.ts";
const SMOKE_FILE = "tests/smoke/cash-sale.test.ts";
const SMOKE_DESCRIBE = "現金販売の会計";

// Playwright 1.66.0 の実物の出力（説明は同じ場所の README.txt）。
const playwright = (name: string): string =>
  readFileSync(
    new URL(`../../../fixtures/test-docs-cbt/playwright-1.66.0/${name}`, import.meta.url),
    "utf8",
  );

const row = (name: string, source: string, stage: string, placement: string): string =>
  `| ${name} | 自分 | 振る舞い | ${source} | 成り立つ | ${stage} | \`${placement}\` |`;
const API = "[[prj-0001:ifx-api\\|売上 API]] `createSale`";
const OWN_ROW = row("会計の確定", API, "自分の契約のテスト", "tests/own/");

const contractsText = (...rows: string[]): string => `---
specdojo:
  id: prj-0001:cbt-contracts
---

# 契約一覧

## 1. 契約一覧

### 1.1. 本部 API

| 契約 | 自分か相手か | 階層 | 正本 | 確かめること | 段 | テストの置き場 |
| --- | --- | --- | --- | --- | --- | --- |
${rows.join("\n")}
`;

const OWN_SUITE = `  - name: own
    stage: 自分の契約のテスト
    environments: [ci]
    runs: reports/own/`;
const SMOKE_SUITE = `  - name: smoke
    stage: 導通テスト
    environments: [store]
    runs: reports/smoke/`;

const configText = (...suites: string[]): string => `kind: cbt-report
version: 1
contracts: docs/contracts.md
${suites.includes(SMOKE_SUITE) ? "smoke: docs/smoke.md\n" : ""}documents: [docs/]
test_files: ["tests/**/*.test.ts"]
inventories:
  - path: reports/inventory/all.json
suites:
${suites.join("\n")}
manual_records: records/manual/
out_dir: reports/cbt/
`;

const test = (name: string, extra: Partial<InventoryTest> = {}): InventoryTest => ({
  file: OWN_FILE,
  titlePath: ["会計の確定", name],
  project: null,
  line: 3,
  mode: "run",
  retry: 0,
  tags: [],
  ...extra,
});

type JunitCase = [name: string, result?: "failed" | "skipped", body?: string];

const escapeXml = (text: string): string => text.replace(/&/g, "&amp;").replace(/>/g, "&gt;");

// vitest の JUnit レポーターと同じ形（describe とテスト名を ` > ` でつなぐ）。
function junit(cases: JunitCase[], { suite = OWN_FILE, file = OWN_FILE } = {}): string {
  const testcases = cases.map(([name, result, body = ""]) => {
    const mark = { failed: '<failure message="x">x</failure>', skipped: "<skipped/>" };
    return `<testcase classname="${file}" name="${escapeXml(name)}" time="0">${result ? mark[result] : ""}${body}</testcase>`;
  });
  return `<?xml version="1.0" encoding="UTF-8" ?>
<testsuites name="vitest tests" tests="${cases.length}">
<testsuite name="${suite}" tests="${cases.length}">${testcases.join("\n")}</testsuite>
</testsuites>`;
}

let root: string;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "specdojo-test-docs-results-"));
  put("docs/api.md", "---\nspecdojo:\n  id: prj-0001:ifx-api\n---\n\n# 売上 API\n");
  put("docs/contracts.md", contractsText(OWN_ROW));
  put(
    "docs/smoke.md",
    `---
specdojo:
  id: prj-0001:cbt-smoke
---

# 導通テスト

## 1. 道筋

| 道筋 | 通る部品と相手 | 観測点 | 根拠の契約 | テストの置き場 |
| --- | --- | --- | --- | --- |
| 会計 → 印字 | CLI と本部 | 終了コード 0 | 会計の確定 | \`${SMOKE_FILE}\` の \`${SMOKE_DESCRIBE}\` |
`,
  );
  put("cbt.yaml", configText(OWN_SUITE));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function put(relative: string, content: string): void {
  const target = path.join(root, relative);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content, "utf8");
}

function putInventory(tests: InventoryTest[], version: { commit?: string; dirty?: boolean } = {}) {
  put(
    "reports/inventory/all.json",
    formatTestInventory({
      tool: { name: "vitest", version: "5.1.2" },
      commit: COMMIT,
      dirty: false,
      tests,
      ...version,
    }),
  );
}

// レポートと、その実行の記録を `reports/<suite>/` に置く。
function putRun(
  name: string,
  text: string,
  record: Partial<Omit<TestRunRecord, "report">> & {
    report?: Partial<TestRunRecord["report"]>;
  } = {},
): void {
  const suite = record.suite ?? "own";
  const format = record.report?.format ?? "junit";
  const report = `${name}.${format === "junit" ? "xml" : "json"}`;
  put(`reports/${suite}/${report}`, text);
  put(
    `reports/${suite}/${name}.run.json`,
    formatTestRunRecord({
      suite,
      environment: "ci",
      commit: COMMIT,
      dirty: false,
      deployedVersion: null,
      runId: "100",
      attempt: 1,
      shard: null,
      startedAt: "2026-12-16T10:00:00Z",
      ...record,
      report: {
        path: report,
        format,
        pathPrefix: "",
        sha256: createHash("sha256").update(text).digest("hex"),
        ...record.report,
      },
    }),
  );
}

const evaluate = (commit: string | null = null): Promise<CbtEvaluation> =>
  evaluateCbt(root, "cbt.yaml", { commit });

const resultsOf = (evaluation: CbtEvaluation): Array<[string, string[]]> =>
  evaluation.contracts[0].outcomes.map((outcome) => [
    outcome.test.titlePath.at(-1)!,
    outcome.environments.map((entry) => entry.result),
  ]);
const findingsOf = (evaluation: CbtEvaluation, kind: string) =>
  evaluation.findings.filter((finding) => finding.kind === kind);
const counts = (values: Partial<Record<CbtTestResult, number>>) => ({
  passed: 0,
  failed: 0,
  skipped: 0,
  flaky: 0,
  "retry-unknown": 0,
  not_run: 0,
  ...values,
});

const PASS: JunitCase = ["会計の確定 > 控えが残る"];
const FAIL: JunitCase = ["会計の確定 > 控えが残る", "failed"];

async function expectInputError(message: RegExp, commit: string | null = null): Promise<void> {
  await expect(evaluate(commit)).rejects.toThrow(message);
  await expect(evaluate(commit)).rejects.toBeInstanceOf(CbtInputError);
}

describe("evaluateCbt", () => {
  it("marks a row as all passed when every test passed in every environment", async () => {
    putInventory([test("控えが残る")]);
    putRun("ci", junit([PASS]));
    const evaluation = await evaluate(COMMIT);

    expect(evaluation.findings).toEqual([]);
    expect(evaluation.commit).toBe(COMMIT);
    expect(evaluation.contracts[0]).toMatchObject({
      allPassed: true,
      environments: [{ environment: "ci", counts: counts({ passed: 1 }) }],
    });
    expect(evaluation.contracts[0].outcomes[0].environments[0].rounds).toEqual([
      {
        runId: "100",
        attempt: 1,
        result: "passed",
        sources: [
          {
            report: "reports/own/ci.xml",
            shard: null,
            position: { testcase: 1, spec: null },
            result: "passed",
          },
        ],
      },
    ]);
  });

  it("E7: counts a test without a result as not_run", async () => {
    putInventory([test("控えが残る"), test("在庫を減らす"), test("返品する")]);
    putRun("ci", junit([PASS, ["会計の確定 > 在庫を減らす", "skipped"]]));
    const evaluation = await evaluate();

    expect(evaluation.findings).toEqual([]);
    expect(evaluation.counts).toEqual(counts({ passed: 1, skipped: 1, not_run: 1 }));
    expect(evaluation.contracts[0].allPassed).toBe(false);
  });

  it("E8: keeps a failure of an earlier attempt as flaky and shows every attempt", async () => {
    putInventory([test("控えが残る")]);
    putRun("attempt-1", junit([FAIL]));
    putRun("attempt-2", junit([PASS]), { attempt: 2, startedAt: "2026-12-16T11:00:00Z" });
    const evaluation = await evaluate();

    expect(resultsOf(evaluation)).toEqual([["控えが残る", ["flaky"]]]);
    expect(
      evaluation.contracts[0].outcomes[0].environments[0].rounds.map((round) => [
        round.attempt,
        round.result,
      ]),
    ).toEqual([
      [1, "failed"],
      [2, "passed"],
    ]);
    expect(evaluation.contracts[0].allPassed).toBe(false);
  });

  it("E8: orders the runs of one commit by their start, not by the file name", async () => {
    putInventory([test("控えが残る")]);
    putRun("a", junit([FAIL]), { runId: "200", startedAt: "2026-12-16T12:00:00Z" });
    putRun("b", junit([PASS]), { runId: "100" });

    expect(resultsOf(await evaluate())).toEqual([["控えが残る", ["failed"]]]);
  });

  it("E8: keeps the results of each environment apart", async () => {
    put("cbt.yaml", configText(OWN_SUITE.replace("[ci]", "[linux, windows]")));
    putInventory([test("控えが残る")]);
    putRun("linux", junit([PASS]), { environment: "linux" });
    putRun("windows", junit([FAIL]), { environment: "windows" });
    const evaluation = await evaluate();

    expect(resultsOf(evaluation)).toEqual([["控えが残る", ["passed", "failed"]]]);
    expect(evaluation.contracts[0].environments).toEqual([
      { environment: "linux", counts: counts({ passed: 1 }) },
      { environment: "windows", counts: counts({ failed: 1 }) },
    ]);
    expect(evaluation.contracts[0].allPassed).toBe(false);
  });

  it("E8: does not count a JUnit pass of a test with retry as passed, but keeps its failure", async () => {
    putInventory([test("控えが残る", { retry: 2 }), test("在庫を減らす", { retry: 2 })]);
    putRun("ci", junit([PASS, ["会計の確定 > 在庫を減らす", "failed"]]));
    const evaluation = await evaluate();

    expect(resultsOf(evaluation)).toEqual([
      ["在庫を減らす", ["failed"]],
      ["控えが残る", ["retry-unknown"]],
    ]);
    expect(evaluation.contracts[0].allPassed).toBe(false);
  });

  it("combines the shards of one attempt", async () => {
    putInventory([test("控えが残る"), test("在庫を減らす")]);
    putRun("1", junit([PASS]), { shard: { index: 1, total: 2 } });
    putRun("2", junit([["会計の確定 > 在庫を減らす"]]), { shard: { index: 2, total: 2 } });
    const evaluation = await evaluate();

    expect(evaluation.findings).toEqual([]);
    expect(evaluation.contracts[0].allPassed).toBe(true);
    expect(
      evaluation.contracts[0].outcomes.map(
        (outcome) => outcome.environments[0].rounds[0].sources[0].shard,
      ),
    ).toEqual(["2/2", "1/2"]);
  });

  it("shows the results of a row with an undecided 正本, but never as all passed", async () => {
    put(
      "docs/contracts.md",
      contractsText(OWN_ROW.replace("`createSale`", "`createSale`（版は _UNDECIDED_）")),
    );
    putInventory([test("控えが残る")]);
    putRun("ci", junit([PASS]));
    const evaluation = await evaluate();

    expect(evaluation.contracts[0]).toMatchObject({
      state: "undecided",
      allPassed: false,
      environments: [{ environment: "ci", counts: counts({ passed: 1 }) }],
    });
  });

  it("shows only whether a manual record exists, and does not read its result", async () => {
    put(
      "docs/contracts.md",
      contractsText(
        OWN_ROW,
        row("用紙切れの報告", API, "自分の契約のテスト", "records/manual/paper.md"),
      ),
    );
    put("records/manual/paper.md", "結果: 合格\n");
    putInventory([test("控えが残る")]);
    putRun("ci", junit([PASS]));
    const evaluation = await evaluate();

    expect(evaluation.contracts[1]).toMatchObject({
      record: { path: "records/manual/paper.md", exists: true },
      outcomes: [],
      allPassed: false,
    });
    expect(evaluation.counts).toEqual(counts({ passed: 1 }));
  });

  it("shows no result for a row out of scope or checked by another check", async () => {
    put(
      "docs/contracts.md",
      contractsText(
        OWN_ROW,
        row("夜間の照合", API, "相手の契約のテスト", "tests/partner/"),
        row("版の照合", API, "契約の整合", "tests/consistency/"),
      ),
    );
    put(
      "cbt.yaml",
      configText(
        OWN_SUITE,
        "  - name: partner\n    stage: 相手の契約のテスト\n    in_scope: false",
        "  - name: consistency\n    stage: 契約の整合\n    evidence: external",
      ),
    );
    putInventory([
      test("控えが残る"),
      test("夜に照合する", { file: "tests/partner/a.test.ts", titlePath: ["夜間の照合", "t"] }),
    ]);
    putRun("ci", junit([PASS]));
    const { contracts } = await evaluate();

    expect(contracts.map((entry) => [entry.state, entry.outcomes.length, entry.allPassed])).toEqual(
      [
        ["decided", 1, true],
        ["out_of_scope", 0, false],
        ["external", 0, false],
      ],
    );
  });

  describe("duplicate-result", () => {
    it("reports a test with two results in one attempt, and keeps the failure", async () => {
      putInventory([test("控えが残る")]);
      putRun("1", junit([FAIL]), { shard: { index: 1, total: 2 } });
      putRun("2", junit([PASS]), { shard: { index: 2, total: 2 } });
      const evaluation = await evaluate();

      expect(evaluation.findings).toEqual([
        {
          kind: "duplicate-result",
          message: expect.stringContaining("reports/own/1.xml, reports/own/2.xml"),
          at: { path: OWN_FILE, line: 3 },
        },
      ]);
      expect(resultsOf(evaluation)).toEqual([["控えが残る", ["failed"]]]);
    });

    it("does not report the results of two attempts", async () => {
      putInventory([test("控えが残る")]);
      putRun("attempt-1", junit([PASS]));
      putRun("attempt-2", junit([PASS]), { attempt: 2 });
      const evaluation = await evaluate();

      expect(evaluation.findings).toEqual([]);
      expect(evaluation.contracts[0].allPassed).toBe(true);
    });

    it("gives the worst result to tests that share a name, which is a duplicate-test", async () => {
      putInventory([test("控えが残る"), test("控えが残る", { line: 9 })]);
      putRun("ci", junit([PASS, FAIL]));
      const evaluation = await evaluate();

      expect(evaluation.findings.map((finding) => finding.kind)).toEqual(["duplicate-test"]);
      expect(evaluation.counts).toEqual(counts({ failed: 2 }));
    });
  });

  describe("uncollected-test", () => {
    it("E5: reports a test that is only in the report", async () => {
      putInventory([test("控えが残る")]);
      putRun("ci", junit([PASS, ["会計の確定 > 後から足した", "failed"]]));

      expect((await evaluate()).findings).toEqual([
        {
          kind: "uncollected-test",
          message: expect.stringMatching(/後から足した.*reports\/own\/ci\.xml \(failed\)/),
          at: { path: OWN_FILE, line: null },
        },
      ]);
    });

    it("binds a name that contains the separator", async () => {
      putInventory([test("合計 > 60 円"), test("控えが残る")]);
      putRun("ci", junit([["会計の確定 > 合計 > 60 円"], PASS]));
      const evaluation = await evaluate();

      expect(evaluation.findings).toEqual([]);
      expect(evaluation.contracts[0].allPassed).toBe(true);
    });
  });

  describe("missing-attempt", () => {
    it("reports an attempt without a record when a later attempt of the same run has one", async () => {
      putInventory([test("控えが残る")]);
      putRun("attempt-2", junit([PASS]), { attempt: 2 });
      putRun("attempt-5", junit([PASS]), { attempt: 5 });

      expect((await evaluate()).findings).toEqual([
        {
          kind: "missing-attempt",
          message: expect.stringMatching(
            /^run 100 of suite own \(ci\) .* attempt 5, but none of attempt 1, 3-4;/,
          ),
          at: { path: "reports/own/attempt-5.run.json", line: null },
        },
      ]);
      expect(CBT_DEFAULT_FAIL_ON).toContain("missing-attempt");
    });

    it("does not report complete attempts, nor the attempts of another run", async () => {
      putInventory([test("控えが残る")]);
      putRun("attempt-1", junit([PASS]));
      putRun("attempt-2", junit([PASS]), { attempt: 2 });
      putRun("other", junit([PASS]), { runId: "200" });

      expect((await evaluate()).findings).toEqual([]);
    });
  });

  describe("failures outside the tests", () => {
    const SETUP_FAILURE: JunitCase = ["会計の確定", "failed"];

    it("does not mark a row as all passed when a hook in the file of its tests failed", async () => {
      putInventory([test("控えが残る")]);
      putRun("ci", junit([PASS, SETUP_FAILURE]));
      const evaluation = await evaluate();

      expect(evaluation.findings.map((finding) => finding.kind)).toEqual(["uncollected-test"]);
      expect(evaluation.contracts[0]).toMatchObject({
        allPassed: false,
        unboundFailureFiles: [OWN_FILE],
        environments: [{ environment: "ci", counts: counts({ passed: 1 }) }],
      });
    });

    it("keeps that failure when a later attempt passes", async () => {
      putInventory([test("控えが残る")]);
      putRun("attempt-1", junit([PASS, SETUP_FAILURE]));
      putRun("attempt-2", junit([PASS]), { attempt: 2 });

      expect((await evaluate()).contracts[0].allPassed).toBe(false);
    });

    it("does not change a row whose tests are in another file", async () => {
      putInventory([test("控えが残る")]);
      putRun("ci", junit([PASS]));
      putRun("other", junit([SETUP_FAILURE], { file: "tests/own/other.test.ts" }));

      expect((await evaluate()).contracts[0]).toMatchObject({
        allPassed: true,
        unboundFailureFiles: [],
      });
    });
  });

  describe("run-error", () => {
    const unhandled = (file: string): string =>
      junit([PASS]).replace(
        "</testsuites>",
        `<testsuite name="vitest unhandled errors" tests="1"><testcase classname="vitest unhandled errors"${file} name="Error: 利用者 12345 の残高"><error message="x">x</error></testcase></testsuite>\n</testsuites>`,
      );
    const withTotal = (text: string): string =>
      text.replace('<testsuites name="vitest tests" tests="1">', '<testsuites tests="2">');

    it("counts the unhandled errors of vitest without their text", async () => {
      putInventory([test("控えが残る")]);
      putRun("ci", withTotal(unhandled("")));
      const evaluation = await evaluate();

      expect(evaluation.findings).toEqual([
        {
          kind: "run-error",
          message: expect.stringContaining("the report has 1 error outside the tests"),
          at: { path: "reports/own/ci.xml", line: null },
        },
      ]);
      expect(JSON.stringify(evaluation.findings)).not.toContain("12345");
      expect(CBT_DEFAULT_FAIL_ON).toContain("run-error");
    });

    it("ties an unhandled error to the file when the report has it", async () => {
      putInventory([test("控えが残る")]);
      putRun("ci", withTotal(unhandled(` file="${OWN_FILE}"`)));

      expect((await evaluate()).contracts[0]).toMatchObject({
        allPassed: false,
        unboundFailureFiles: [OWN_FILE],
      });
    });
  });

  it("uses a requirement tag that is only in the report", async () => {
    const property = '<properties><property name="req" value="bac:BAC-01"></property></properties>';
    putInventory([test("控えが残る", { tags: ["@slow"] })]);
    putRun("ci", junit([["会計の確定 > 控えが残る", undefined, property]]));
    const evaluation = await evaluate();

    expect(evaluation.contracts[0].tests[0].tags).toEqual(["@slow", "@req:bac:BAC-01"]);
    expect(findingsOf(evaluation, "req-tag-misplaced")).toHaveLength(1);
  });

  it("needs the project in the suite name when JUnit has the same test in two projects", async () => {
    putInventory([
      test("控えが残る", { project: "chrome" }),
      test("控えが残る", { project: "firefox" }),
    ]);
    putRun("ci", junit([PASS]));
    await expectInputError(/chrome, firefox.*suiteNameTemplate/);

    putRun("ci", junit([PASS], { suite: "chrome" }));
    putRun("firefox", junit([FAIL], { suite: "firefox" }));
    expect((await evaluate()).contracts[0].outcomes).toMatchObject([
      { test: { project: "chrome" }, environments: [{ result: "passed" }] },
      { test: { project: "firefox" }, environments: [{ result: "failed" }] },
    ]);
  });

  describe("with a report made by Playwright", () => {
    const smokeRun = {
      suite: "smoke",
      environment: "store",
      deployedVersion: "v1.2.0",
      report: { format: "playwright", pathPrefix: "tests/smoke/" },
    } as const;

    beforeEach(() => {
      put("cbt.yaml", configText(OWN_SUITE, SMOKE_SUITE));
      putInventory([
        test("控えが残る"),
        ...collectPlaywrightTests(playwright("list.json"), "list.json", "/work/app").tests,
      ]);
      putRun("ci", junit([PASS]));
    });

    it("reads the result of each project, a retry, skip, and fixme", async () => {
      putRun("store", playwright("run.json"), smokeRun);
      const evaluation = await evaluate();
      const { outcomes, environments, allPassed } = evaluation.journeys[0];
      const resultsIn = (project: string) =>
        Object.fromEntries(
          outcomes
            .filter((outcome) => outcome.test.project === project)
            .map((outcome) => [outcome.test.titlePath.at(-1), outcome.environments[0].result]),
        );

      expect(resultsIn("desktop")).toEqual({
        "会計を確定すると控えが 1 件残る": "passed",
        "要求の tag を annotation で書く": "passed",
        "お釣りを計算する > 100 円": "passed",
        "お釣りを計算する > 500 円": "passed",
        飛ばす試験: "skipped",
        直すまで流さない試験: "skipped",
        必ず失敗する: "failed",
        "2 回目で通る": "flaky",
        入れ子の中の試験: "passed",
      });
      expect(resultsIn("mobile")).toEqual(resultsIn("desktop"));
      expect(environments).toEqual([
        { environment: "store", counts: counts({ passed: 10, skipped: 4, failed: 2, flaky: 2 }) },
      ]);
      expect(allPassed).toBe(false);
      expect(outcomes[0].environments[0].rounds[0].sources[0].position.spec).toMatch(/^ef19c352/);
      expect(findingsOf(evaluation, "uncollected-test")).toEqual([]);
      expect(findingsOf(evaluation, "duplicate-result")).toEqual([]);
    });

    it("reports the errors of the whole run as run-error without their text", async () => {
      const report = playwright("run.json");
      const failed = report.replace(
        /^ {2}"errors": \[\]/m,
        '  "errors": [{ "message": "globalTeardown: 利用者 12345" }]',
      );
      expect(failed).not.toBe(report);
      putRun("store", failed, smokeRun);
      const evaluation = await evaluate();

      expect(findingsOf(evaluation, "run-error")).toEqual([
        {
          kind: "run-error",
          message: expect.stringContaining("the report has 1 error outside the tests"),
          at: { path: "reports/smoke/store.json", line: null },
        },
      ]);
      expect(JSON.stringify(evaluation.findings)).not.toContain("12345");

      putRun("store", report, smokeRun);
      expect(findingsOf(await evaluate(), "run-error")).toEqual([]);
    });

    it("stops on a status it does not know", async () => {
      putRun("store", playwright("run.json").replace('"flaky"', '"interrupted"'), smokeRun);
      await expectInputError(/2 回目で通る: unknown Playwright status interrupted/);
    });

    it("stops on a smoke record without deployed_version", async () => {
      putRun("store", playwright("run.json"), { ...smokeRun, deployedVersion: null });
      await expectInputError(/store\.run\.json: deployed_version is required/);
    });
  });

  describe("stops without a result", () => {
    beforeEach(() => {
      putInventory([test("控えが残る")]);
      putRun("ci", junit([PASS]));
    });

    it("E8: on a record or an inventory of another commit", async () => {
      putRun("ci", junit([PASS]), { commit: OTHER_COMMIT });
      await expectInputError(/ci\.run\.json: commit b{40} differs from a{40} of .*all\.json/);
    });

    it("on a commit that differs from --commit, and a short --commit", async () => {
      await expectInputError(
        /all\.json: commit a{40} differs from b{40} of --commit/,
        OTHER_COMMIT,
      );
      await expectInputError(/--commit: must be a full commit ID/, "aaaaaaa");
    });

    it("on uncommitted code", async () => {
      putRun("ci", junit([PASS]), { dirty: true });
      await expectInputError(/ci\.run\.json: dirty is true/);
      putRun("ci", junit([PASS]));
      putInventory([test("控えが残る")], { dirty: true });
      await expectInputError(/all\.json: dirty is true/);
    });

    it("on a report changed after the record was made, or missing", async () => {
      put("reports/own/ci.xml", junit([FAIL]));
      await expectInputError(/ci\.run\.json: sha256 differs from reports\/own\/ci\.xml/);
      rmSync(path.join(root, "reports/own/ci.xml"));
      await expectInputError(/cannot read the report reports\/own\/ci\.xml/);
    });

    it("on an environment without a record", async () => {
      put("cbt.yaml", configText(OWN_SUITE.replace("[ci]", "[ci, windows]")));
      await expectInputError(/suite own: environment windows has no run record/);
    });

    it("on a missing shard, even when another attempt has it", async () => {
      putRun("ci", junit([PASS]), { shard: { index: 1, total: 2 } });
      putRun("retry", junit([PASS]), { shard: { index: 2, total: 2 }, attempt: 2 });
      await expectInputError(/attempt 1 .* has 1 of 2 shards; 2\/2 has no run record/);
    });

    it("on a suite or an environment that is not in the config", async () => {
      putRun("other", junit([PASS]), { environment: "windows" });
      await expectInputError(/other\.run\.json: environment windows is not in environments/);

      const record = readFileSync(path.join(root, "reports/own/ci.run.json"), "utf8");
      put("reports/own/other.run.json", record.replace('"own"', '"unknown"'));
      await expectInputError(/other\.run\.json: suite unknown is not in suites of cbt\.yaml/);
    });

    it("on a record of a suite that this run leaves out", async () => {
      put(
        "cbt.yaml",
        configText(
          OWN_SUITE,
          "  - name: night\n    stage: 相手の契約のテスト\n    in_scope: false",
        ),
      );
      const record = readFileSync(path.join(root, "reports/own/ci.run.json"), "utf8");
      put("reports/own/night.run.json", record.replace('"own"', '"night"'));
      await expectInputError(/suite night has in_scope: false .* but it has a run record/);
    });

    it("on a JUnit report whose count differs from its testcase elements", async () => {
      putRun("ci", junit([PASS]).replaceAll('tests="1"', 'tests="2"'));
      await expectInputError(/declares tests="2" but has 1 testcase/);
    });

    it("on a report with an absolute path to a test file", async () => {
      putRun("ci", junit([PASS], { file: "/work/app/tests/own/sale.test.ts" }));
      await expectInputError(/ci\.xml: test file \/work\/app\/.* is an absolute path/);
    });

    it("on a record that is not JSON, while other JSON files are ignored", async () => {
      put("reports/own/summary.json", "{}");
      expect((await evaluate()).runs).toHaveLength(1);
      put("reports/own/broken.run.json", "{");
      await expectInputError(/broken\.run\.json: invalid JSON/);
    });

    it("on a runs directory that does not exist", async () => {
      rmSync(path.join(root, "reports/own"), { recursive: true });
      await expectInputError(/suite own: runs reports\/own\/ is not a directory/);
    });
  });
});

describe("combineRounds", () => {
  it.each<[CbtTestResult[], CbtTestResult]>([
    [["not_run"], "not_run"],
    [["failed", "passed"], "flaky"],
    [["flaky", "passed"], "flaky"],
    [["retry-unknown", "passed"], "retry-unknown"],
    [["passed", "failed"], "failed"],
    // 失敗した後に飛ばした・流さなかったテストは、通っていない
    [["failed", "skipped"], "failed"],
    [["failed", "not_run"], "failed"],
    [["passed", "not_run"], "passed"],
    [["skipped", "passed"], "passed"],
    [["passed", "skipped"], "skipped"],
  ])("%j is %s", (rounds, expected) => {
    expect(combineRounds(rounds)).toBe(expected);
  });
});
