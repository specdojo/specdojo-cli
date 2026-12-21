import { describe, expect, it } from "vitest";
import { readContractsDocument } from "../../../../src/test-docs/cbt/contracts.js";
import { CbtInputError } from "../../../../src/test-docs/cbt/errors.js";
import { contractsForTest, journeysForTest } from "../../../../src/test-docs/cbt/placement.js";
import { readSmokeDocument } from "../../../../src/test-docs/cbt/smoke.js";

const contracts = `---
specdojo:
  id: prj-0001:cbt-contracts
  type: test
  status: draft
---

# 契約一覧

## 1. 概要

| 要求の文書 | 項目 | 扱い | 理由 |
| --- | --- | --- | --- |
| [[prj-0001:bac-checkout\\|BAC]] | \`BAC-01\`、\`BAC-02\` | 母集団 | - |
| [[prj-0001:bac-checkout\\|BAC]] | \`BAC-03\` | 外す | 操作にない |
| [[prj-0001:sac-checkout\\|SAC]] | \`すべて\` | 母集団 | - |

## 2. 契約一覧

### 2.1. 本部 API

| 契約 | 自分か相手か | 階層 | 正本 | 確かめること | 段 | テストの置き場 |
| --- | --- | --- | --- | --- | --- | --- |
| 利用制限のときの再送 | 自分 | 同期 | [[prj-0001:ifx-api\\|売上 API]] \`createSale\` の \`429\` | 1 件だけ再送する | 自分の契約のテスト | \`tests/integration/sale/\` |
| 利用制限の応え方 | 相手 | 同期 | [[prj-0001:ifx-api\\|売上 API]] \`createSale\` の \`429\` | 秒数を返す | 相手の契約のテスト | \`tests/contract/hq/\` |
| 商品の取得 | 相手 | 構文 | \`products.yaml\`（箇所は _UNDECIDED_） | schema に合う | 相手の契約のテスト | \`tests/contract/products/\` |

### 2.2. サービスの品質

| 契約 | 自分か相手か | 階層 | 正本 | 確かめること | 段 | テストの置き場 |
| --- | --- | --- | --- | --- | --- | --- |
| \`checkout\`  の応答時間 | 自分 | サービスの品質 | [[prj-0001:sac-checkout]] \`SAC-01\` | P95 が基準以内 | シナリオの契約のテスト（リリース前） | \`tests/perf/sac-01.test.ts\` |

## 3. 該当なしの組

なし
`;

const smoke = `---
specdojo:
  id: prj-0001:cbt-smoke
---

# 導通テスト

## 1. 道筋

| 道筋 | 通る部品と相手 | 観測点 | 根拠の契約 | テストの置き場 |
| --- | --- | --- | --- | --- |
| 会計 → 印字 | CLI | 終了コード 0 | BAC-01 | \`tests/smoke/cash-sale.test.ts\` の \`現金販売を確定する\` |
`;

const readContracts = (text: string) => readContractsDocument(text, "docs/contracts.md");
const readSmoke = (text: string) => readSmokeDocument(text, "docs/smoke.md");
const lineOf = (text: string, part: string): number =>
  text.split("\n").findIndex((line) => line.includes(part)) + 1;

describe("readContractsDocument", () => {
  it("reads the interface, the source, the stage with its frequency, and the placement of each row", () => {
    const document = readContracts(contracts);

    expect(document.documentId).toBe("prj-0001:cbt-contracts");
    expect(document.rows).toHaveLength(4);
    expect(document.rows[0]).toMatchObject({
      interface: "本部 API",
      contractKey: "利用制限のときの再送",
      side: "自分",
      layer: "同期",
      source: {
        document: "prj-0001:ifx-api",
        location: "`createSale` の `429`",
        undecided: false,
      },
      stage: "自分の契約のテスト",
      frequency: null,
      placement: { path: "tests/integration/sale/", kind: "directory" },
      at: { path: "docs/contracts.md", line: lineOf(contracts, "| 利用制限のときの再送") },
    });
    expect(document.rows[3]).toMatchObject({
      interface: "サービスの品質",
      contractKey: "checkout の応答時間",
      stage: "シナリオの契約のテスト",
      frequency: "リリース前",
      placement: { path: "tests/perf/sac-01.test.ts", kind: "path" },
    });
  });

  it("finds columns by header name, not by position", () => {
    const moved = contracts.replace(
      "| 契約 | 自分か相手か | 階層 | 正本 | 確かめること | 段 | テストの置き場 |\n| --- | --- | --- | --- | --- | --- | --- |\n| `checkout`  の応答時間 | 自分 |",
      "| 自分か相手か | 契約 | 階層 | 正本 | 確かめること | 段 | テストの置き場 |\n| --- | --- | --- | --- | --- | --- | --- |\n| 自分 | `checkout`  の応答時間 |",
    );

    expect(moved).not.toBe(contracts);
    expect(readContracts(moved).rows[3]).toMatchObject({
      contractKey: "checkout の応答時間",
      side: "自分",
    });
  });

  it("reports a row whose source is undecided without stopping", () => {
    const document = readContracts(contracts);

    expect(document.rows[2].source).toEqual({
      document: "products.yaml",
      location: "（箇所は _UNDECIDED_）",
      undecided: true,
    });
    expect(document.findings).toEqual([
      expect.objectContaining({
        kind: "undecided-source",
        at: { path: "docs/contracts.md", line: lineOf(contracts, "| 商品の取得") },
      }),
    ]);
  });

  it("reads the population of requirements, where すべて is null", () => {
    expect(
      readContracts(contracts).population?.map((row) => [row.document, row.items, row.treatment]),
    ).toEqual([
      ["prj-0001:bac-checkout", ["BAC-01", "BAC-02"], "population"],
      ["prj-0001:bac-checkout", ["BAC-03"], "excluded"],
      ["prj-0001:sac-checkout", null, "population"],
    ]);
  });

  // 受入の例 E2: 同じ正本の複数行
  it("E2: keeps two rows with the same source and binds only the tests at each place and describe", () => {
    const { rows } = readContracts(contracts);
    const bound = (file: string, describeName: string): string[] =>
      contractsForTest(rows, { file, titlePath: [describeName, "429 のとき"] }).map(
        (row) => row.contractKey,
      );

    expect(rows[0].source).toEqual(rows[1].source);
    expect(bound("tests/integration/sale/retry.test.ts", "利用制限のときの再送")).toEqual([
      "利用制限のときの再送",
    ]);
    expect(bound("tests/contract/hq/limit.test.ts", "利用制限の応え方")).toEqual([
      "利用制限の応え方",
    ]);
    expect(bound("tests/contract/hq/limit.test.ts", "利用制限のときの再送")).toEqual([]);
    expect(bound("tests/contract/hq-old/limit.test.ts", "利用制限の応え方")).toEqual([]);
  });

  it("E2: reports two rows with the same contract name and placement as ambiguous", () => {
    const row =
      "| 利用制限の応え方 | 相手 | 同期 | [[prj-0001:ifx-api\\|売上 API]] `createSale` の `429` | 秒数を返す | 相手の契約のテスト | `tests/contract/hq` |";
    const duplicated = contracts.replace("| 商品の取得", `${row}\n| 商品の取得`);
    const document = readContracts(duplicated);

    expect(document.rows).toHaveLength(5);
    expect(document.findings.filter((finding) => finding.kind === "ambiguous-contract")).toEqual([
      {
        kind: "ambiguous-contract",
        message: expect.stringContaining(
          `docs/contracts.md:${lineOf(contracts, "| 利用制限の応え方")}`,
        ),
        at: { path: "docs/contracts.md", line: lineOf(contracts, "| 商品の取得") },
      },
    ]);
  });

  it.each([
    ["no id", contracts.replace("  id: prj-0001:cbt-contracts\n", ""), /specdojo\.id/],
    ["no section", contracts.replace("## 2. 契約一覧", "## 2. 契約"), /no H2 section 契約一覧/],
    [
      "a missing column",
      contracts.replace("| 確かめること | 段 |", "| 確かめること | 段階 |"),
      new RegExp(`docs/contracts\\.md:${lineOf(contracts, "| 契約 |")}: table has no 段 column`),
    ],
    [
      "a wrong number of cells",
      contracts.replace("| 秒数を返す |", "| 秒数を | 返す |"),
      new RegExp(`:${lineOf(contracts, "| 利用制限の応え方")}: row has 8 cells`),
    ],
    [
      "rows cut off by a blank line",
      contracts.replace("| 商品の取得", "\n| 商品の取得"),
      new RegExp(`:${lineOf(contracts, "| 商品の取得") + 1}: table row is not part of a table`),
    ],
    [
      "an H3 section without a table",
      contracts.replace("### 2.2.", "### 2.2. 印刷\n\nなし\n\n### 2.3."),
      /H3 section 印刷 has no table/,
    ],
    [
      "an unknown side",
      contracts.replace("| 利用制限の応え方 | 相手 |", "| 利用制限の応え方 | 外部 |"),
      new RegExp(`:${lineOf(contracts, "| 利用制限の応え方")}: 自分か相手か must be one of`),
    ],
    [
      "two placements",
      contracts.replace("`tests/contract/hq/`", "`tests/contract/hq/`、`tests/unit/`"),
      /テストの置き場 must have one code span \(got 2\)/,
    ],
    [
      "a source without a document",
      contracts.replace("`products.yaml`（箇所は _UNDECIDED_）", "要件定義書"),
      /正本 needs a wikilink or a code span/,
    ],
    [
      "a range of items in the population",
      contracts.replace("`BAC-01`、`BAC-02`", "`BAC-01`〜`BAC-02`"),
      new RegExp(`:${lineOf(contracts, "`BAC-01`、")}: 項目 must be`),
    ],
    [
      "an item listed twice in the population",
      contracts.replace("| `BAC-03` |", "| `BAC-02` |"),
      /BAC-02 is listed more than once/,
    ],
    [
      "すべて together with another row",
      contracts.replace("| `BAC-03` |", "| `すべて` |"),
      /bac-checkout is listed as すべて and also in another row/,
    ],
    ["an excluded item without a reason", contracts.replace("| 操作にない |", "| - |"), /理由 is/],
  ])("stops on %s and shows where to fix", (_label, text, message) => {
    expect(text).not.toBe(contracts);
    expect(() => readContracts(text)).toThrow(message);
    expect(() => readContracts(text)).toThrow(CbtInputError);
  });
});

describe("readSmokeDocument", () => {
  it("reads the placement and the top-level describe name, and binds the test", () => {
    const { rows, findings } = readSmoke(smoke);

    expect(findings).toEqual([]);
    expect(rows).toEqual([
      {
        documentId: "prj-0001:cbt-smoke",
        journey: "会計 → 印字",
        basis: "BAC-01",
        placement: { path: "tests/smoke/cash-sale.test.ts", kind: "path" },
        describe: "現金販売を確定する",
        at: { path: "docs/smoke.md", line: lineOf(smoke, "| 会計 →") },
      },
    ]);
    const file = "tests/smoke/cash-sale.test.ts";
    expect(journeysForTest(rows, { file, titlePath: ["現金販売を確定する", "a"] })).toEqual(rows);
    expect(journeysForTest(rows, { file, titlePath: ["現金販売を確定する"] })).toEqual([]);
  });

  it("reports a row without the describe name and never binds a test to it", () => {
    const { rows, findings } = readSmoke(smoke.replace(" の `現金販売を確定する`", ""));

    expect(findings.map((finding) => finding.kind)).toEqual(["journey-name-missing"]);
    expect(
      journeysForTest(rows, { file: "tests/smoke/cash-sale.test.ts", titlePath: ["a"] }),
    ).toEqual([]);
  });

  it("stops on a missing column", () => {
    expect(() => readSmoke(smoke.replace("| 観測点 |", "| 観測 |"))).toThrow(
      /docs\/smoke\.md:\d+: table has no 観測点 column/,
    );
  });
});
