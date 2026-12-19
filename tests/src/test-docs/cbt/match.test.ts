import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parseCbtReportConfig } from "../../../../src/test-docs/cbt/config.js";
import { readContractsDocument } from "../../../../src/test-docs/cbt/contracts.js";
import { CbtInputError } from "../../../../src/test-docs/cbt/errors.js";
import {
  loadMatchContext,
  type CbtMatchContext,
} from "../../../../src/test-docs/cbt/match-context.js";
import { matchCbt, type CbtMatchResult } from "../../../../src/test-docs/cbt/match.js";
import { readSmokeDocument } from "../../../../src/test-docs/cbt/smoke.js";
import {
  CBT_DEFAULT_FAIL_ON,
  type CbtFindingKind,
  type InventoryTest,
} from "../../../../src/test-docs/cbt/types.js";
import { readRequirementDocument } from "../../../../src/test-docs/requirements.js";

const CONTRACTS = "docs/contracts.md";
const SMOKE = "docs/smoke.md";

const requirementText = (id = "prj-0001:bac-checkout"): string => `---
specdojo:
  id: ${id}
---

# 受入条件

## BAC-01 現金販売

## BAC-02 在庫不足

## BAC-03 必須情報の不足

## BAC-04 返品

## BAC-05 つけ払い
`;

const POPULATION = `| [[prj-0001:bac-checkout\\|BAC]] | \`BAC-01\`、\`BAC-02\` | 母集団 | - |
| [[prj-0001:bac-checkout\\|BAC]] | \`BAC-03\`、\`BAC-04\`、\`BAC-05\` | 外す | 操作にない |`;

const OWN_ROW =
  "| 本部の受付の確認 | 自分 | 振る舞い | [[prj-0001:ifx-api\\|売上 API]] `createSale` の `201` | 201 を受けた会計だけを確定と通知する | 自分の契約のテスト | `tests/integration/sale/` |";
const PARTNER_ROW =
  "| 利用制限の応え方 | 相手 | 同期 | [[prj-0001:ifx-api\\|売上 API]] `createSale` の `429` | 429 と秒数を返す | 相手の契約のテスト | `tests/contract/hq/` |";
const SCENARIO_ROWS = `| 現金販売の確定と記録の照合 | 自分 | 振る舞い | [[prj-0001:bac-checkout\\|BAC]] \`BAC-01\` | 期待結果がすべて成り立つ | シナリオの契約のテスト | \`tests/scenario/bac-01.test.ts\` |
| 在庫不足の購入 | 自分 | 振る舞い | [[prj-0001:bac-checkout\\|BAC]] \`BAC-02\` | 期待結果がすべて成り立つ | シナリオの契約のテスト | \`tests/scenario/bac-02.test.ts\` |`;

const contractsText = ({
  population = POPULATION,
  api = `${OWN_ROW}\n${PARTNER_ROW}`,
  scenario = SCENARIO_ROWS,
}: { population?: string; api?: string; scenario?: string } = {}): string => `---
specdojo:
  id: prj-0001:cbt-contracts
---

# 契約一覧

## 1. 概要

| 要求の文書 | 項目 | 扱い | 理由 |
| --- | --- | --- | --- |
${population}

## 2. 契約一覧

### 2.1. 本部 API

| 契約 | 自分か相手か | 階層 | 正本 | 確かめること | 段 | テストの置き場 |
| --- | --- | --- | --- | --- | --- | --- |
${api}

### 2.2. 受入のシナリオ

| 契約 | 自分か相手か | 階層 | 正本 | 確かめること | 段 | テストの置き場 |
| --- | --- | --- | --- | --- | --- | --- |
${scenario}
`;

const JOURNEY_ROW =
  "| 会計 → 印字 | CLI と本部 | 終了コード 0 | BAC-01 | `tests/smoke/cash-sale.test.ts` の `現金販売を確定して記録を照合する` |";

const smokeText = (rows = JOURNEY_ROW): string => `---
specdojo:
  id: prj-0001:cbt-smoke
---

# 導通テスト

## 1. 道筋

| 道筋 | 通る部品と相手 | 観測点 | 根拠の契約 | テストの置き場 |
| --- | --- | --- | --- | --- |
${rows}
`;

const SUITES = {
  own: `  - name: own
    stage: 自分の契約のテスト
    environments: [ci]
    runs: reports/own/`,
  partner: `  - name: partner
    stage: 相手の契約のテスト
    environments: [ci]
    runs: reports/partner/`,
  scenario: `  - name: scenario
    stage: シナリオの契約のテスト
    environments: [ci]
    runs: reports/scenario/`,
  smoke: `  - name: smoke
    stage: 導通テスト
    environments: [store]
    runs: reports/smoke/`,
};

const configText = ({
  suites = Object.values(SUITES),
  requirements = "  - path: docs/bac-checkout.md",
  extra = "",
}: { suites?: string[]; requirements?: string; extra?: string } = {}): string => `kind: cbt-report
version: 1
contracts: ${CONTRACTS}
smoke: ${SMOKE}
documents: [docs/]
requirements:
${requirements}
test_files: ["tests/**/*.test.ts"]
inventories:
  - path: reports/inventory.json
suites:
${suites.join("\n")}
${extra}out_dir: reports/cbt/
`;

const test = (
  file: string,
  titlePath: string[],
  line: number,
  extra: Partial<InventoryTest> = {},
): InventoryTest => ({
  file,
  titlePath,
  project: null,
  line,
  mode: "run",
  retry: 0,
  tags: [],
  ...extra,
});

const OWN_TEST = test(
  "tests/integration/sale/receipt.test.ts",
  ["本部の受付の確認", "201 で確定する"],
  3,
);
const PARTNER_TEST = test(
  "tests/contract/hq/limit.test.ts",
  ["利用制限の応え方", "429 と秒数を返す"],
  3,
);
const SCENARIO_01 = test(
  "tests/scenario/bac-01.test.ts",
  ["現金販売の確定と記録の照合", "会計を確定すると控えが 1 件残る"],
  5,
  { tags: ["@req:bac-checkout:BAC-01"] },
);
const SCENARIO_02 = test(
  "tests/scenario/bac-02.test.ts",
  ["在庫不足の購入", "在庫を超える数量は確定しない"],
  5,
  { tags: ["@req:bac-checkout:BAC-02"] },
);
const SMOKE_TEST = test(
  "tests/smoke/cash-sale.test.ts",
  ["現金販売を確定して記録を照合する", "控えと受付が一致する"],
  4,
);
const BASE_TESTS = [OWN_TEST, PARTNER_TEST, SCENARIO_01, SCENARIO_02, SMOKE_TEST];

interface Fixture {
  contracts?: string;
  smoke?: string | null;
  config?: string;
  requirements?: Array<{ text: string; path?: string; id?: string }>;
  tests?: InventoryTest[];
  context?: Partial<CbtMatchContext>;
}

function run(fixture: Fixture = {}): CbtMatchResult {
  const config = parseCbtReportConfig(fixture.config ?? configText(), "cbt.yaml");
  const tests = fixture.tests ?? BASE_TESTS;
  const requirements = (fixture.requirements ?? [{ text: requirementText() }]).map(
    ({ text, path: file = "docs/bac-checkout.md", id }) =>
      readRequirementDocument(text, {
        path: file,
        id: id ?? null,
        itemPattern: null,
        population: true,
        items: null,
      }),
  );
  return matchCbt({
    config,
    contracts: readContractsDocument(fixture.contracts ?? contractsText(), CONTRACTS),
    smoke: fixture.smoke === null ? null : readSmokeDocument(fixture.smoke ?? smokeText(), SMOKE),
    requirements,
    inventories: [
      {
        path: "reports/inventory.json",
        tool: { name: "vitest", version: "5.1.2" },
        commit: "a".repeat(40),
        dirty: false,
        tests,
      },
    ],
    context: {
      testFiles: [...new Set(tests.map((entry) => entry.file))],
      documentIds: ["prj-0001:ifx-api"],
      documentFiles: [],
      manualRecordFiles: [],
      ...fixture.context,
    },
  });
}

const kinds = (result: CbtMatchResult): CbtFindingKind[] =>
  result.findings.map((finding) => finding.kind);
const findingsOf = (result: CbtMatchResult, kind: CbtFindingKind) =>
  result.findings.filter((finding) => finding.kind === kind);
const lineOf = (text: string, part: string): number =>
  text.split("\n").findIndex((line) => line.includes(part)) + 1;
const contractOf = (result: CbtMatchResult, name: string) =>
  result.contracts.find((match) => match.row.contractKey === name)!;

describe("matchCbt", () => {
  it("binds every test to its row and reports nothing for consistent inputs", () => {
    const result = run();

    expect(result.findings).toEqual([]);
    expect(
      result.contracts.map((match) => [match.row.contractKey, match.suite, match.state]),
    ).toEqual([
      ["本部の受付の確認", "own", "decided"],
      ["利用制限の応え方", "partner", "decided"],
      ["現金販売の確定と記録の照合", "scenario", "decided"],
      ["在庫不足の購入", "scenario", "decided"],
    ]);
    expect(result.contracts.map((match) => match.tests)).toEqual([
      [OWN_TEST],
      [PARTNER_TEST],
      [SCENARIO_01],
      [SCENARIO_02],
    ]);
    expect(result.journeys).toMatchObject([
      { suite: "smoke", state: "decided", counted: true, tests: [SMOKE_TEST] },
    ]);
    expect(result.requirements.map((match) => [match.document, match.docId, match.itemId])).toEqual(
      [
        ["prj-0001:bac-checkout", "bac-checkout", "BAC-01"],
        ["prj-0001:bac-checkout", "bac-checkout", "BAC-02"],
      ],
    );
    expect(result.requirements[0].rows.map((row) => row.contractKey)).toEqual([
      "現金販売の確定と記録の照合",
    ]);
    expect(result.requirements[0].tests).toEqual([SCENARIO_01]);
  });

  describe("unknown-source", () => {
    it("reports a 正本 whose document ID does not exist", () => {
      const contracts = contractsText({
        api: `${OWN_ROW}\n${PARTNER_ROW.replace("prj-0001:ifx-api", "prj-0001:ifx-missing")}`,
      });
      const result = run({ contracts });

      expect(findingsOf(result, "unknown-source")).toEqual([
        {
          kind: "unknown-source",
          message: expect.stringContaining("prj-0001:ifx-missing"),
          at: { path: CONTRACTS, line: lineOf(contracts, "利用制限の応え方") },
        },
      ]);
    });

    it("finds a code span document among the files in documents, and reports it when absent", () => {
      const contracts = contractsText({
        api: `${OWN_ROW}\n| 商品の取得 | 相手 | 構文 | \`products.yaml\` の \`getProducts\` | schema に合う | 相手の契約のテスト | \`tests/contract/products/\` |`,
      });
      const tests = [
        ...BASE_TESTS.filter((entry) => entry !== PARTNER_TEST),
        test("tests/contract/products/get.test.ts", ["商品の取得", "schema に合う"], 2),
      ];

      expect(
        kinds(run({ contracts, tests, context: { documentFiles: ["docs/api/products.yaml"] } })),
      ).toEqual([]);
      expect(kinds(run({ contracts, tests }))).toEqual(["unknown-source"]);
    });

    it("does not report it for an undecided 正本 whose document does not exist yet", () => {
      const missing = PARTNER_ROW.replace("prj-0001:ifx-api", "prj-0001:ifx-missing");
      const kindsWith = (row: string) =>
        kinds(run({ contracts: contractsText({ api: `${OWN_ROW}\n${row}` }) }));

      expect(kindsWith(missing.replace("の `429`", "の _UNDECIDED_"))).toEqual([
        "undecided-source",
      ]);
      expect(kindsWith(missing)).toEqual(["unknown-source"]);
    });
  });

  describe("unknown-id", () => {
    it("E3: reports a tag for a missing item, a space-separated tag, and a tag for a missing document", () => {
      const tags = [
        "@req:bac-checkout:BAC-99",
        "@req bac-checkout BAC-01",
        "@req:sac-checkout:SAC-01",
      ];
      const result = run({
        tests: BASE_TESTS.map((entry) =>
          entry === SCENARIO_01 ? { ...entry, tags: [...entry.tags, ...tags] } : entry,
        ),
      });

      expect(kinds(result)).toEqual(["unknown-id", "unknown-id", "unknown-id"]);
      expect(findingsOf(result, "unknown-id").map((finding) => finding.at)).toEqual(
        Array(3).fill({ path: SCENARIO_01.file, line: SCENARIO_01.line }),
      );
      expect(CBT_DEFAULT_FAIL_ON).toContain("unknown-id");
    });

    it("E3: counts a tag with a sub-item as its parent item", () => {
      const result = run({
        tests: BASE_TESTS.map((entry) =>
          entry === SCENARIO_01 ? { ...entry, tags: ["@req:bac-checkout:BAC-01:C-01"] } : entry,
        ),
      });

      expect(result.findings).toEqual([]);
      expect(result.requirements[0].tests).toHaveLength(1);
    });

    it("reports a 正本 that points to a missing item of a requirement document", () => {
      const contracts = contractsText({ scenario: SCENARIO_ROWS.replace("`BAC-02`", "`BAC-92`") });
      const result = run({ contracts });

      expect(findingsOf(result, "unknown-id")).toEqual([
        {
          kind: "unknown-id",
          message: expect.stringContaining("BAC-92"),
          at: { path: CONTRACTS, line: lineOf(contracts, "在庫不足の購入") },
        },
      ]);
    });
  });

  describe("contract-untested", () => {
    it("reports a contract without a collected test", () => {
      const result = run({ tests: BASE_TESTS.filter((entry) => entry !== PARTNER_TEST) });

      expect(kinds(result)).toEqual(["contract-untested"]);
      expect(result.findings[0].at.line).toBe(lineOf(contractsText(), "利用制限の応え方"));
    });

    it("counts a skipped or todo test as a collected test", () => {
      const result = run({
        tests: BASE_TESTS.map((entry) =>
          entry === PARTNER_TEST ? { ...entry, mode: "todo" } : entry,
        ),
      });

      expect(result.findings).toEqual([]);
    });

    it("leaves out an undecided row and a row checked by another check", () => {
      const contracts = contractsText({
        api: `${OWN_ROW}
| 商品の取得 | 相手 | 構文 | \`products.yaml\`（箇所は _UNDECIDED_） | schema に合う | 相手の契約のテスト | \`tests/contract/products/\` |
| \`receipt-print\` の版 | 相手 | 構文 | [[prj-0001:ifx-api\\|印刷仕様]] \`version\` | 版が範囲に入る | 契約の整合 | \`tests/consistency/receipt-print/\` |`,
      });
      const config = configText({
        suites: [
          ...Object.values(SUITES),
          "  - name: consistency\n    stage: 契約の整合\n    evidence: external",
        ],
      });
      const result = run({
        contracts,
        config,
        tests: BASE_TESTS.filter((entry) => entry !== PARTNER_TEST),
        context: { documentFiles: ["docs/products.yaml"] },
      });

      expect(kinds(result)).toEqual(["undecided-source"]);
      expect(contractOf(result, "商品の取得")).toMatchObject({ state: "undecided", counted: true });
      expect(contractOf(result, "receipt-print の版")).toMatchObject({
        suite: "consistency",
        state: "external",
        counted: false,
      });
    });

    it("takes the record file as the test of a row under manual_records", () => {
      const contracts = contractsText({
        api: `${OWN_ROW}\n${PARTNER_ROW.replace("`tests/contract/hq/`", "`records/manual-tests/limit.md`")}`,
      });
      const config = configText({ extra: "manual_records: records/manual-tests/\n" });
      const tests = BASE_TESTS.filter((entry) => entry !== PARTNER_TEST);

      const recorded = run({
        contracts,
        config,
        tests,
        context: { manualRecordFiles: ["records/manual-tests/limit.md"] },
      });
      expect(recorded.findings).toEqual([]);
      expect(contractOf(recorded, "利用制限の応え方")).toMatchObject({
        state: "decided",
        counted: false,
        record: { path: "records/manual-tests/limit.md", exists: true },
      });

      expect(kinds(run({ contracts, config, tests }))).toEqual(["contract-untested"]);
    });
  });

  describe("journey-untested", () => {
    it("reports a journey without a collected test", () => {
      const result = run({ tests: BASE_TESTS.filter((entry) => entry !== SMOKE_TEST) });

      expect(findingsOf(result, "journey-untested")).toEqual([
        {
          kind: "journey-untested",
          message: expect.stringContaining("現金販売を確定して記録を照合する"),
          at: { path: SMOKE, line: lineOf(smokeText(), "会計 → 印字") },
        },
      ]);
      expect(kinds(run())).not.toContain("journey-untested");
    });
  });

  describe("journey-name-missing", () => {
    it("reports a journey without a describe name, and never binds a test to it", () => {
      const smoke = smokeText(JOURNEY_ROW.replace(" の `現金販売を確定して記録を照合する`", ""));
      const result = run({ smoke });

      expect(kinds(result)).toEqual(["journey-name-missing", "unlisted-test"]);
      expect(result.journeys[0].tests).toEqual([]);
      expect(kinds(run())).not.toContain("journey-name-missing");
    });
  });

  describe("unlisted-test", () => {
    it("reports a test whose describe is not in the contracts, and a test outside any describe", () => {
      const result = run({
        tests: [
          ...BASE_TESTS,
          test("tests/integration/sale/other.test.ts", ["本部の受付の再確認", "確定する"], 2),
          test("tests/integration/sale/loose.test.ts", ["describe のないテスト"], 1),
        ],
      });

      expect(findingsOf(result, "unlisted-test").map((finding) => finding.at)).toEqual([
        { path: "tests/integration/sale/loose.test.ts", line: 1 },
        { path: "tests/integration/sale/other.test.ts", line: 2 },
      ]);
      expect(kinds(run())).not.toContain("unlisted-test");
    });

    it("reports a record under manual_records that no contract points to", () => {
      const result = run({
        config: configText({ extra: "manual_records: records/manual-tests/\n" }),
        context: { manualRecordFiles: ["records/manual-tests/orphan.md"] },
      });

      expect(result.findings).toEqual([
        {
          kind: "unlisted-test",
          message: expect.stringContaining("records/manual-tests/orphan.md"),
          at: { path: "records/manual-tests/orphan.md", line: null },
        },
      ]);
    });

    it("leaves tests under internal_tests out of the match", () => {
      const internal = test("tests/internal/money.test.ts", ["金額の丸め", "切り捨てる"], 1);
      const result = run({
        config: configText({ extra: "internal_tests: tests/internal/\n" }),
        tests: [...BASE_TESTS, internal],
      });

      expect(result.findings).toEqual([]);
    });
  });

  describe("misplaced-test", () => {
    it("E6: reports a describe that is only at another placement, and the contract as untested", () => {
      const misplaced = test(
        "tests/unit/receipt.test.ts",
        ["本部の受付の確認", "201 で確定する"],
        7,
      );
      const result = run({
        tests: [...BASE_TESTS.filter((entry) => entry !== OWN_TEST), misplaced],
      });

      expect(kinds(result)).toEqual(["contract-untested", "misplaced-test"]);
      expect(findingsOf(result, "misplaced-test")[0]).toMatchObject({
        message: expect.stringContaining("tests/integration/sale/"),
        at: { path: "tests/unit/receipt.test.ts", line: 7 },
      });
      expect(kinds(run())).not.toContain("misplaced-test");
    });
  });

  describe("ambiguous-contract", () => {
    const nested = `${OWN_ROW}
${PARTNER_ROW}
| 本部の受付の確認 | 自分 | 振る舞い | [[prj-0001:ifx-api\\|売上 API]] \`createSale\` の \`409\` | 409 を確定と通知する | 自分の契約のテスト | \`tests/integration/sale/conflict/\` |`;

    it("reports a test that falls under nested placements with the same contract name, and binds it to neither row", () => {
      const inner = test(
        "tests/integration/sale/conflict/a.test.ts",
        ["本部の受付の確認", "409 で確定する"],
        2,
      );
      const result = run({
        contracts: contractsText({ api: nested }),
        tests: [...BASE_TESTS, inner],
      });

      expect(findingsOf(result, "ambiguous-contract")).toEqual([
        {
          kind: "ambiguous-contract",
          message: expect.stringContaining(`${CONTRACTS}:`),
          at: { path: inner.file, line: 2 },
        },
      ]);
      const rows = result.contracts.filter((match) => match.row.contractKey === "本部の受付の確認");
      expect(rows.map((match) => match.tests)).toEqual([[OWN_TEST], []]);
    });

    it("binds a test under only the outer placement without a finding", () => {
      const result = run({ contracts: contractsText({ api: nested }) });

      expect(kinds(result)).toEqual(["contract-untested"]);
      expect(contractOf(result, "本部の受付の確認").tests).toEqual([OWN_TEST]);
    });

    it("E2: binds each of two rows with the same source only to the tests at its own placement", () => {
      const own =
        "| 利用制限のときの再送 | 自分 | 同期 | [[prj-0001:ifx-api\\|売上 API]] `createSale` の `429` | 1 件だけ再送する | 自分の契約のテスト | `tests/integration/sale/` |";
      const retry = test(
        "tests/integration/sale/retry.test.ts",
        ["利用制限のときの再送", "1 件だけ再送する"],
        2,
      );
      const wrong = test(
        "tests/integration/sale/limit.test.ts",
        ["利用制限の応え方", "秒数を返す"],
        2,
      );
      const result = run({
        contracts: contractsText({ api: `${OWN_ROW}\n${own}\n${PARTNER_ROW}` }),
        tests: [...BASE_TESTS, retry, wrong],
      });

      expect(contractOf(result, "利用制限のときの再送").tests).toEqual([retry]);
      expect(contractOf(result, "利用制限の応え方").tests).toEqual([PARTNER_TEST]);
      expect(kinds(result)).toEqual(["misplaced-test"]);
    });

    it("E2: reports two rows with the same contract name and placement", () => {
      const result = run({
        contracts: contractsText({ api: `${OWN_ROW}\n${OWN_ROW}\n${PARTNER_ROW}` }),
      });

      expect(kinds(result)).toEqual([
        "contract-untested",
        "contract-untested",
        "ambiguous-contract",
        "ambiguous-contract",
      ]);
      expect(findingsOf(result, "ambiguous-contract").map((finding) => finding.at.path)).toEqual([
        CONTRACTS,
        OWN_TEST.file,
      ]);
      expect(kinds(run())).not.toContain("ambiguous-contract");
    });
  });

  describe("no-suite", () => {
    it("reports a contract row and a journey row that no suite takes, and does not count them", () => {
      const result = run({ config: configText({ suites: [SUITES.own, SUITES.scenario] }) });

      expect(kinds(result)).toEqual(["no-suite", "no-suite"]);
      expect(contractOf(result, "利用制限の応え方")).toMatchObject({
        suite: null,
        state: "no_suite",
        counted: false,
      });
      expect(result.journeys[0]).toMatchObject({ suite: null, state: "no_suite", counted: false });
      expect(kinds(run())).not.toContain("no-suite");
    });

    it("binds a row with a frequency only to the suite with the same frequency, and shows a suite out of this run", () => {
      const contracts = contractsText({
        scenario: `${SCENARIO_ROWS}\n| \`checkout\` の応答時間 | 自分 | サービスの品質 | [[prj-0001:ifx-api\\|売上 API]] \`createSale\` | P95 が基準以内 | シナリオの契約のテスト（リリース前） | \`tests/perf/checkout.test.ts\` |`,
      });
      const perf = test(
        "tests/perf/checkout.test.ts",
        ["checkout の応答時間", "P95 が基準以内"],
        1,
      );
      const release =
        "  - name: scenario-release\n    stage: シナリオの契約のテスト\n    frequency: リリース前\n    in_scope: false";

      const withoutSuite = run({ contracts, tests: [...BASE_TESTS, perf] });
      expect(kinds(withoutSuite)).toEqual(["no-suite"]);

      const result = run({
        contracts,
        config: configText({ suites: [...Object.values(SUITES), release] }),
        tests: [...BASE_TESTS, perf],
      });
      expect(result.findings).toEqual([]);
      expect(contractOf(result, "checkout の応答時間")).toMatchObject({
        suite: "scenario-release",
        state: "out_of_scope",
        counted: false,
        tests: [perf],
      });
    });
  });

  describe("duplicate-test", () => {
    it("reports the same name in the same file and project, but not in another project", () => {
      const copy = { ...OWN_TEST, line: 9 };
      const result = run({ tests: [...BASE_TESTS, copy] });

      expect(findingsOf(result, "duplicate-test")).toEqual([
        {
          kind: "duplicate-test",
          message: expect.stringContaining("line 3"),
          at: { path: OWN_TEST.file, line: 9 },
        },
      ]);
      expect(
        kinds(run({ tests: [...BASE_TESTS, { ...OWN_TEST, project: "firefox" }] })),
      ).not.toContain("duplicate-test");
    });
  });

  describe("uncollected-file", () => {
    it("E5: reports a file in test_files that has no test in the inventories", () => {
      const files = [
        ...BASE_TESTS.map((entry) => entry.file),
        "tests/integration/sale/excluded.test.ts",
      ];
      const result = run({ context: { testFiles: files } });

      expect(result.findings).toEqual([
        {
          kind: "uncollected-file",
          message: expect.stringContaining("tests/integration/sale/excluded.test.ts"),
          at: { path: "tests/integration/sale/excluded.test.ts", line: null },
        },
      ]);
      expect(kinds(run())).not.toContain("uncollected-file");
    });
  });

  describe("requirement-untested", () => {
    it("E4: reports a requirement in the population without a scenario row or a tagged test", () => {
      const contracts = contractsText({ scenario: SCENARIO_ROWS.split("\n")[0] });
      const result = run({ contracts, tests: BASE_TESTS.filter((entry) => entry !== SCENARIO_02) });

      expect(result.findings).toEqual([
        {
          kind: "requirement-untested",
          message: expect.stringContaining("BAC-02"),
          at: { path: CONTRACTS, line: lineOf(contracts, "`BAC-01`、`BAC-02`") },
        },
      ]);
      expect(CBT_DEFAULT_FAIL_ON).toContain("requirement-untested");
    });

    it("counts either the scenario row or the tag of a scenario test", () => {
      const byRow = run({
        tests: BASE_TESTS.map((entry) => (entry === SCENARIO_02 ? { ...entry, tags: [] } : entry)),
      });
      expect(byRow.findings).toEqual([]);
      expect(byRow.requirements[1]).toMatchObject({ itemId: "BAC-02", tests: [] });

      const byTag = run({
        contracts: contractsText({ scenario: SCENARIO_ROWS.split("\n")[0] }),
        tests: [
          OWN_TEST,
          PARTNER_TEST,
          { ...SCENARIO_01, tags: ["@req:bac-checkout:BAC-01", "@req:bac-checkout:BAC-02"] },
          SMOKE_TEST,
        ],
      });
      expect(kinds(byTag)).toEqual(["req-tag-mismatch"]);
      expect(byTag.requirements[1]).toMatchObject({
        itemId: "BAC-02",
        rows: [],
        tests: [byTag.contracts[2].tests[0]],
      });
    });
  });

  describe("req-tag-misplaced", () => {
    it("E3: reports a correct tag on a test of the own contract, the smoke test, and an internal test", () => {
      const tag = { tags: ["@req:bac-checkout:BAC-01"] };
      const internal = test("tests/internal/money.test.ts", ["金額の丸め", "切り捨てる"], 1, tag);
      const result = run({
        config: configText({ extra: "internal_tests: tests/internal/\n" }),
        tests: [
          { ...OWN_TEST, ...tag },
          PARTNER_TEST,
          SCENARIO_01,
          SCENARIO_02,
          { ...SMOKE_TEST, ...tag },
          internal,
        ],
      });

      expect(findingsOf(result, "req-tag-misplaced").map((finding) => finding.at.path)).toEqual([
        "tests/integration/sale/receipt.test.ts",
        "tests/internal/money.test.ts",
        "tests/smoke/cash-sale.test.ts",
      ]);
      expect(kinds(result).every((kind) => kind === "req-tag-misplaced")).toBe(true);
    });

    it("does not report it for a scenario test, nor for a test that is bound to no row", () => {
      const unbound = test("tests/integration/sale/x.test.ts", ["表にない契約", "確かめる"], 1, {
        tags: ["@req:bac-checkout:BAC-01"],
      });
      const result = run({ tests: [...BASE_TESTS, unbound] });

      expect(kinds(result)).toEqual(["unlisted-test"]);
    });
  });

  describe("req-tag-mismatch", () => {
    it("reports a tag that differs from the 正本 of its scenario row, without failing by default", () => {
      const result = run({
        tests: [
          OWN_TEST,
          PARTNER_TEST,
          { ...SCENARIO_01, tags: ["@req:bac-checkout:BAC-02"] },
          SCENARIO_02,
          SMOKE_TEST,
        ],
      });

      expect(result.findings).toEqual([
        {
          kind: "req-tag-mismatch",
          message: expect.stringContaining("現金販売の確定と記録の照合"),
          at: { path: SCENARIO_01.file, line: SCENARIO_01.line },
        },
      ]);
      expect(CBT_DEFAULT_FAIL_ON).not.toContain("req-tag-mismatch");
    });
  });

  describe("out-of-population", () => {
    it("E4: reports a tag for an existing requirement outside the population, without failing by default", () => {
      const result = run({
        tests: BASE_TESTS.map((entry) =>
          entry === SCENARIO_01
            ? { ...entry, tags: [...entry.tags, "@req:bac-checkout:BAC-05"] }
            : entry,
        ),
      });

      expect(kinds(result)).toEqual(["req-tag-mismatch", "out-of-population"]);
      expect(CBT_DEFAULT_FAIL_ON).not.toContain("out-of-population");
      expect(kinds(run())).not.toContain("out-of-population");
    });
  });

  describe("undecided-source", () => {
    it("passes on the finding of the contracts reader", () => {
      const contracts = contractsText({
        api: `${OWN_ROW}\n${PARTNER_ROW.replace("の `429`", "の _UNDECIDED_")}`,
      });

      expect(kinds(run({ contracts }))).toEqual(["undecided-source"]);
      expect(kinds(run())).not.toContain("undecided-source");
    });
  });

  describe("requirement-unlisted", () => {
    it("reports an item that is neither in the population nor left out, without failing by default", () => {
      const contracts = contractsText({ population: POPULATION.replace("、`BAC-05`", "") });
      const result = run({ contracts });

      expect(result.findings).toEqual([
        {
          kind: "requirement-unlisted",
          message: expect.stringContaining("prj-0001:bac-checkout BAC-05"),
          at: { path: CONTRACTS, line: lineOf(contracts, "`BAC-01`、`BAC-02`") },
        },
      ]);
      expect(CBT_DEFAULT_FAIL_ON).not.toContain("requirement-unlisted");
      expect(kinds(run())).not.toContain("requirement-unlisted");
    });
  });

  describe("contracts and journeys", () => {
    it("E1: binds a smoke test only to the journey, and reports it when the describe is not in the smoke table", () => {
      const renamed = { ...SMOKE_TEST, titlePath: ["現金販売の導通", "控えと受付が一致する"] };

      expect(run().journeys[0].tests).toEqual([SMOKE_TEST]);
      const result = run({
        tests: [...BASE_TESTS.filter((entry) => entry !== SMOKE_TEST), renamed],
      });
      expect(kinds(result)).toEqual(["journey-untested", "unlisted-test"]);
      expect(findingsOf(result, "unlisted-test")[0].message).toContain(`smoke table ${SMOKE}`);
    });

    it("does not let either table take the tests of the other", () => {
      const broad =
        "| 現金販売を確定して記録を照合する | 自分 | 振る舞い | [[prj-0001:ifx-api\\|売上 API]] `createSale` | 記録が残る | 自分の契約のテスト | `tests/` |";
      const smokeNamedAsContract = test(
        "tests/smoke/cash-sale.test.ts",
        ["本部の受付の確認", "201 で確定する"],
        9,
      );
      const contractNamedAsJourney = test(
        "tests/integration/sale/journey.test.ts",
        ["現金販売を確定して記録を照合する", "控えが残る"],
        2,
      );
      const result = run({
        contracts: contractsText({ api: `${OWN_ROW}\n${PARTNER_ROW}\n${broad}` }),
        tests: [...BASE_TESTS, smokeNamedAsContract, contractNamedAsJourney],
      });

      expect(contractOf(result, "本部の受付の確認").tests).toEqual([OWN_TEST]);
      expect(contractOf(result, "現金販売を確定して記録を照合する").tests).toEqual([
        contractNamedAsJourney,
      ]);
      expect(result.journeys[0].tests).toEqual([SMOKE_TEST]);
      expect(findingsOf(result, "unlisted-test").map((finding) => finding.at)).toEqual([
        { path: "tests/smoke/cash-sale.test.ts", line: 9 },
      ]);
    });

    it("does not change the contract matches when the smoke document is absent", () => {
      const config = configText({ suites: [SUITES.own, SUITES.partner, SUITES.scenario] }).replace(
        `smoke: ${SMOKE}\n`,
        "",
      );
      const result = run({
        smoke: null,
        config,
        tests: BASE_TESTS.filter((entry) => entry !== SMOKE_TEST),
      });

      expect(result.findings).toEqual([]);
      expect(result.journeys).toEqual([]);
      expect(result.contracts.map((match) => match.tests)).toEqual(
        run().contracts.map((match) => match.tests),
      );
    });
  });

  describe("requirement documents", () => {
    it("binds the population by the whole specdojo.id and tags by the short id", () => {
      const result = run({
        config: configText({ requirements: "  - path: docs/bac-checkout.md\n    id: bac" }),
        requirements: [{ text: requirementText(), id: "bac" }],
        tests: BASE_TESTS.map((entry) =>
          entry.tags.length > 0
            ? { ...entry, tags: entry.tags.map((tag) => tag.replace("bac-checkout", "bac")) }
            : entry,
        ),
      });

      expect(result.findings).toEqual([]);
      expect(result.requirements[0]).toMatchObject({
        document: "prj-0001:bac-checkout",
        docId: "bac",
      });
      expect(kinds(run({ requirements: [{ text: requirementText(), id: "bac" }] }))).toEqual([
        "unknown-id",
        "unknown-id",
      ]);
    });

    it("stops when two requirement documents share a short id, and shows how to set another", () => {
      const read = () =>
        run({
          config: configText({
            requirements: "  - path: docs/bac-checkout.md\n  - path: other/bac-checkout.md",
          }),
          requirements: [
            { text: requirementText() },
            { text: requirementText("prj-0002:bac-checkout"), path: "other/bac-checkout.md" },
          ],
        });

      expect(read).toThrow(CbtInputError);
      expect(read).toThrow(
        /duplicate requirement document id bac-checkout; set a different id in requirements of cbt\.yaml/,
      );
    });

    it("stops when the population table names a document by a short id or one not in requirements", () => {
      const short = contractsText({
        population: POPULATION.replace(/\[\[prj-0001:bac-checkout\\\|BAC\]\]/g, "`bac-checkout`"),
      });
      const other = contractsText({
        population: `${POPULATION}\n| [[prj-0001:sac-checkout\\|SAC]] | \`すべて\` | 母集団 | - |`,
      });

      expect(() => run({ contracts: short })).toThrow(CbtInputError);
      expect(() => run({ contracts: short })).toThrow(/whole specdojo\.id/);
      expect(() => run({ contracts: other })).toThrow(
        /prj-0001:sac-checkout is not a requirement document/,
      );
    });

    it("stops when the population table lists an item that is not in the document", () => {
      const contracts = contractsText({ population: POPULATION.replace("`BAC-05`", "`BAC-06`") });

      expect(() => run({ contracts })).toThrow(/項目 BAC-06 is not in docs\/bac-checkout\.md/);
    });
  });

  it("orders contracts and journeys as in the documents, and tests by file, line, and name", () => {
    const later = test(
      "tests/integration/sale/receipt.test.ts",
      ["本部の受付の確認", "409 で確定する"],
      20,
    );
    const sameLine = test(
      "tests/integration/sale/receipt.test.ts",
      ["本部の受付の確認", "201 で確定しない"],
      3,
    );
    const otherFile = test(
      "tests/integration/sale/a.test.ts",
      ["本部の受付の確認", "通知する"],
      50,
    );
    const result = run({
      tests: [
        later,
        SMOKE_TEST,
        OWN_TEST,
        SCENARIO_02,
        sameLine,
        PARTNER_TEST,
        otherFile,
        SCENARIO_01,
      ],
    });

    expect(result.contracts.map((match) => match.row.at.line)).toEqual(
      [...result.contracts.map((match) => match.row.at.line)].sort((left, right) => left - right),
    );
    expect(contractOf(result, "本部の受付の確認").tests).toEqual([
      otherFile,
      sameLine,
      OWN_TEST,
      later,
    ]);
    expect(run({ tests: [...BASE_TESTS].reverse() })).toEqual(run());
  });
});

describe("loadMatchContext", () => {
  let root: string | null = null;

  afterEach(() => {
    if (root !== null) rmSync(root, { recursive: true, force: true });
    root = null;
  });

  function write(relative: string, content = ""): void {
    const file = path.join(root!, relative);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
  }

  it("lists the test files, the document IDs and files, and the manual records", () => {
    root = mkdtempSync(path.join(tmpdir(), "specdojo-cbt-match-"));
    write("tests/b.test.ts");
    write("tests/sub/a.test.ts");
    write("tests/helper.ts");
    write("docs/api.md", "---\nspecdojo:\n  id: prj-0001:ifx-api\n---\n\n# API\n");
    write("docs/no-id.md", "# メモ\n");
    write("docs/api/products.yaml", "openapi: 3.1.0\n");
    write("docs/.draft.md", "---\nspecdojo:\n  id: prj-0001:draft\n---\n");
    write("records/manual-tests/paper-out.md", "# 記録\n");
    write("records/manual-tests/.gitkeep");
    const config = parseCbtReportConfig(
      configText({ extra: "manual_records: records/manual-tests\n" }),
      "cbt.yaml",
    );

    expect(loadMatchContext(root, config)).toEqual({
      testFiles: ["tests/b.test.ts", "tests/sub/a.test.ts"],
      documentIds: ["prj-0001:ifx-api"],
      documentFiles: ["docs/api.md", "docs/api/products.yaml", "docs/no-id.md"],
      manualRecordFiles: ["records/manual-tests/paper-out.md"],
    });
  });

  it("reads the document IDs of YAML interface specifications", () => {
    root = mkdtempSync(path.join(tmpdir(), "specdojo-cbt-match-"));
    write("docs/ifx-api.yaml", "openapi: 3.0.3\nx-spec-meta:\n  id: prj-0001:ifx-api\n");
    write("docs/ifx-cmd.yml", "id: prj-0001:ifx-cmd\ntype: api\n");
    write("docs/no-id.yaml", "openapi: 3.0.3\n");
    write("docs/broken.yaml", "a: [\n");
    const config = parseCbtReportConfig(configText(), "cbt.yaml");

    expect(loadMatchContext(root, config).documentIds).toEqual([
      "prj-0001:ifx-api",
      "prj-0001:ifx-cmd",
    ]);
  });

  it("leaves node_modules out of a broad test_files pattern", () => {
    root = mkdtempSync(path.join(tmpdir(), "specdojo-cbt-match-"));
    write("docs/api.md", "# API\n");
    write("src/a.test.ts");
    write("node_modules/dep/b.test.ts");
    write("packages/x/node_modules/dep/c.test.ts");
    const config = parseCbtReportConfig(
      configText().replace('["tests/**/*.test.ts"]', '["**/*.test.ts"]'),
      "cbt.yaml",
    );

    expect(loadMatchContext(root, config).testFiles).toEqual(["src/a.test.ts"]);
  });

  it("stops when a path in documents does not exist", () => {
    root = mkdtempSync(path.join(tmpdir(), "specdojo-cbt-match-"));
    const config = parseCbtReportConfig(configText(), "cbt.yaml");

    expect(() => loadMatchContext(root!, config)).toThrow(CbtInputError);
    expect(() => loadMatchContext(root!, config)).toThrow(
      /cbt\.yaml: documents\[0\]: docs\/ does not exist/,
    );
  });
});
