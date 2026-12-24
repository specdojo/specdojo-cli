import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseRequirementCell, readIndexTargets } from "../../../src/test-docs/config.js";
import { DEFAULT_FAIL_ON, generateTestDocs } from "../../../src/test-docs/generate.js";
import { readRequirementItems } from "../../../src/test-docs/requirements.js";

const bacDocument = `---
specdojo:
  id: specdojo:bac-sample
  type: spec
  status: draft
---

# 業務受入条件

## 1. 受入条件

### 1.1. BAC-01 現金販売を確定して記録を照合する

#### 1.1.1. 期待結果

| 条件ID | 内容 |
| --- | --- |
| C-01 | 下位項目は拾わない |

### 1.2. BAC-02 在庫不足なら販売を確定しない

### 1.3. BAC-03 必須情報が不足した購入を引き継ぐ
`;

const criteriaDocument = `---
specdojo:
  id: specdojo:criteria-sample
  type: project
  status: draft
---

# 成功基準

## 1. 受入基準

| ID | 価値 | 基準 |
| --- | --- | --- |
| AC-01 | BV-01 | 販売を記録できる |
| \`AC-02\` | BV-02 | つけ残高を確認できる |
`;

const atcIndex = `---
specdojo:
  id: specdojo:atc-index-sample
  type: test
  status: draft
---

# 受入テストカタログ 概要

## 1. 対象

| \`atc-<term>\` | 業務成果（開始→完了） | 確かめる要求項目 | テストコードの場所 | 分割・統合の判断 |
| --- | --- | --- | --- | --- |
| \`atc-cash-sale\` | 商品の登録→会計確定 | \`bac-sample BAC-01\`、\`criteria-sample AC-01\`・\`AC-02\` | \`tests/acceptance/cash-sale/\` | 取消は同じ会計の分岐 |
`;

const playwrightReport = JSON.stringify({
  suites: [
    {
      title: "cash-sale/commit.spec.ts",
      file: "cash-sale/commit.spec.ts",
      specs: [],
      suites: [
        {
          title: "会計確定の成立",
          specs: [
            {
              title: "商品Aを2個で会計すると合計60円になる",
              file: "cash-sale/commit.spec.ts",
              line: 4,
              tags: ["req:bac-sample:BAC-01", "req:criteria-sample:AC-01", "p0"],
              tests: [
                { status: "expected", expectedStatus: "passed", results: [{ status: "passed" }] },
              ],
            },
            {
              title: "消した要求を指すテスト",
              file: "cash-sale/commit.spec.ts",
              line: 9,
              tags: ["req:bac-sample:BAC-09", "p1"],
              tests: [
                { status: "unexpected", expectedStatus: "passed", results: [{ status: "failed" }] },
              ],
            },
          ],
        },
      ],
    },
  ],
});

const junitReport = `<?xml version="1.0"?>
<testsuites>
  <testsuite name="tests/unit/checkout.test.ts">
    <testcase classname="tests/unit/checkout.test.ts" name="請求額の計算 &gt; 2個で60円になる"/>
    <testcase classname="tests/unit/checkout.test.ts" name="請求額の計算 &gt; 在庫不足で拒否する"><failure message="x"/></testcase>
  </testsuite>
</testsuites>`;

const config = `requirements:
  - path: docs/bac-sample.md
  - path: docs/criteria-sample.md
catalogs:
  - level: atc
    out_dir: docs/atc
    index: docs/atc-index.md
    based_on: [tsp-index, atc-index]
    reports:
      - path: reports/at.json
        format: playwright
        path_prefix: tests/acceptance/
    context:
      リリース候補版: "\`v1.0.0-rc2\`"
    targets:
      - term: cash-sale
        title: 店頭の現金販売
  - level: utc
    out_dir: docs/utc
    reports:
      - path: reports/unit.xml
        format: junit
    targets:
      - term: sales-checkout
        title: 会計
        test_paths: [tests/unit/]
trace:
  out: docs/trc-requirements-to-tests.md
  levels: [atc]
`;

const previousAtc = `---
specdojo:
  id: atc-cash-sale
  type: test
  status: draft
---

# 受入テストカタログ: 店頭の現金販売

## 5. 自動化しないテストのケース

| \`case_id\` | 自動化しない理由 | 要求 | 優先度 | 結果 |
| --- | --- | --- | --- | --- |
| \`at-cash-sale-manual-010\` | 利用者の操作でしか判定できない | \`@req:criteria-sample:AC-02\` | \`P0\` | \`未実施\` |
`;

let root: string;

async function put(relative: string, content: string): Promise<void> {
  const target = path.join(root, relative);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, content, "utf8");
}

async function read(relative: string): Promise<string> {
  return readFile(path.join(root, relative), "utf8");
}

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "specdojo-test-docs-"));
  await put("docs/bac-sample.md", bacDocument);
  await put("docs/criteria-sample.md", criteriaDocument);
  await put("docs/atc-index.md", atcIndex);
  await put("reports/at.json", playwrightReport);
  await put("reports/unit.xml", junitReport);
  await put("test-docs.yaml", config);
  await put("docs/atc/atc-cash-sale.md", previousAtc);
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("readRequirementItems", () => {
  it("collects item IDs from headings and first table cells, skipping one-letter sub items", () => {
    expect(readRequirementItems(bacDocument, "bac-sample", "[A-Z]{2,}[A-Z0-9]*-\\d+")).toEqual([
      {
        docId: "bac-sample",
        itemId: "BAC-01",
        summary: "現金販売を確定して記録を照合する",
        population: true,
      },
      {
        docId: "bac-sample",
        itemId: "BAC-02",
        summary: "在庫不足なら販売を確定しない",
        population: true,
      },
      {
        docId: "bac-sample",
        itemId: "BAC-03",
        summary: "必須情報が不足した購入を引き継ぐ",
        population: true,
      },
    ]);
    expect(
      readRequirementItems(criteriaDocument, "criteria-sample", "[A-Z]{2,}[A-Z0-9]*-\\d+").map(
        (item) => [item.itemId, item.summary],
      ),
    ).toEqual([
      ["AC-01", "販売を記録できる"],
      ["AC-02", "つけ残高を確認できる"],
    ]);
  });
});

describe("readIndexTargets", () => {
  it("reads the target table and keeps following item IDs under the preceding document", () => {
    const [target] = readIndexTargets(atcIndex, "atc", "docs/atc-index.md");

    expect(target.term).toBe("cash-sale");
    expect(target.id).toBe("atc-cash-sale");
    expect(target.testPaths).toEqual(["tests/acceptance/cash-sale/"]);
    expect(target.requirements).toEqual([
      { docId: "bac-sample", itemId: "BAC-01" },
      { docId: "criteria-sample", itemId: "AC-01" },
      { docId: "criteria-sample", itemId: "AC-02" },
    ]);
    expect(target.overview.map(([label]) => label)).not.toContain("分割・統合の判断");
  });

  it("accepts the tag form in the requirement cell", () => {
    expect(parseRequirementCell("`@req:bac-sample:BAC-01`")).toEqual([
      { docId: "bac-sample", itemId: "BAC-01" },
    ]);
  });
});

describe("generateTestDocs", () => {
  it("generates term documents from Playwright JSON and JUnit XML reports", async () => {
    await generateTestDocs({
      root,
      configPath: "test-docs.yaml",
      check: false,
      failOn: DEFAULT_FAIL_ON,
    });

    const atc = await read("docs/atc/atc-cash-sale.md");
    expect(atc).toContain("# 受入テストカタログ: 店頭の現金販売");
    expect(atc).toMatch(
      /\| 会計確定の成立 +\| 商品Aを2個で会計すると合計60円になる +\| `bac-sample BAC-01`、`criteria-sample AC-01` +\| `p0` +\| 有効 +\| `passed` +\| `tests\/acceptance\/cash-sale\/commit\.spec\.ts` +\|/,
    );
    expect(atc).toContain(
      "verifies:\n      - specdojo:bac-sample\n      - specdojo:criteria-sample",
    );
    expect(atc).toContain("`v1.0.0-rc2`");

    const utc = await read("docs/utc/utc-sales-checkout.md");
    expect(utc).toContain("rulebook: specdojo:utc-rulebook");
    expect(utc).toMatch(/\| 請求額の計算 +\| 在庫不足で拒否する +\| 有効 +\| `failed` +\|/);
    expect(utc).not.toContain("| 要求");
  });

  it("detects IDs that do not exist and requirements without tests, and fails on them by default", async () => {
    const outcome = await generateTestDocs({
      root,
      configPath: "test-docs.yaml",
      check: false,
      failOn: DEFAULT_FAIL_ON,
    });

    expect(outcome.failing.map((finding) => [finding.kind, finding.message])).toEqual([
      [
        "unknown-id",
        "「消した要求を指すテスト」（`tests/acceptance/cash-sale/commit.spec.ts`） refers to unknown ID @req:bac-sample:BAC-09",
      ],
      ["untested", "requirement @req:bac-sample:BAC-02 has no test"],
      ["untested", "requirement @req:bac-sample:BAC-03 has no test"],
    ]);
    const trace = await read("docs/trc-requirements-to-tests.md");
    expect(trace).toMatch(
      /\| `bac-sample BAC-02` +\| 在庫不足なら販売を確定しない +\| 未割り当て +\| なし +\| `未着手` +\|/,
    );
    expect(trace).toMatch(/\| `@req:bac-sample:BAC-09` +\| .* +\| 存在しない ID +\|/);
  });

  it("does not fail when the finding kinds are excluded with an empty fail-on list", async () => {
    const outcome = await generateTestDocs({
      root,
      configPath: "test-docs.yaml",
      check: false,
      failOn: [],
    });

    expect(outcome.failing).toEqual([]);
    expect(outcome.findings.length).toBeGreaterThan(0);
  });

  it("keeps the hand-written manual cases and counts them in the summary and the trace", async () => {
    await generateTestDocs({ root, configPath: "test-docs.yaml", check: false, failOn: [] });

    const atc = await read("docs/atc/atc-cash-sale.md");
    expect(atc).toContain("`at-cash-sale-manual-010`");
    expect(atc).toMatch(/\| `P0` +\| 1 +\| 0 +\| 0 +\| 0 +\| 0 +\| 1 +\| 0 +\| 2 +\|/);
    expect(atc).toContain(
      "自動化しないテストのケースの `未実施`・`判定保留`: `at-cash-sale-manual-010`",
    );
    const trace = await read("docs/trc-requirements-to-tests.md");
    expect(trace).toMatch(
      /\| `criteria-sample AC-02` +\| つけ残高を確認できる +\| 受入 +\| 受入: `at-cash-sale-manual-010`（自動化しない） +\| `充足` +\|/,
    );
  });

  it("reports outdated documents without writing in check mode, and is stable after regeneration", async () => {
    const checked = await generateTestDocs({
      root,
      configPath: "test-docs.yaml",
      check: true,
      failOn: [],
    });
    expect(
      checked.files.find((file) => file.path === "docs/utc/utc-sales-checkout.md")?.changed,
    ).toBe(true);
    await expect(read("docs/utc/utc-sales-checkout.md")).rejects.toThrow(/ENOENT/);

    await generateTestDocs({ root, configPath: "test-docs.yaml", check: false, failOn: [] });
    const again = await generateTestDocs({
      root,
      configPath: "test-docs.yaml",
      check: true,
      failOn: [],
    });

    expect(again.files.filter((file) => file.changed)).toEqual([]);
  });

  it("treats items outside the listed population as out-of-population references, not untested ones", async () => {
    await put(
      "test-docs.yaml",
      config.replace(
        "  - path: docs/criteria-sample.md\n",
        "  - path: docs/criteria-sample.md\n    items: [AC-01]\n",
      ),
    );

    const outcome = await generateTestDocs({
      root,
      configPath: "test-docs.yaml",
      check: false,
      failOn: DEFAULT_FAIL_ON,
    });

    expect(outcome.findings.filter((finding) => finding.kind === "out-of-population")).toHaveLength(
      1,
    );
    expect(outcome.failing.map((finding) => finding.message)).not.toContain(
      "requirement @req:criteria-sample:AC-02 has no test",
    );
    const trace = await read("docs/trc-requirements-to-tests.md");
    expect(trace).toMatch(
      /\| `@req:criteria-sample:AC-02` +\| 受入: `at-cash-sale-manual-010` +\| 母集団外 +\|/,
    );
  });

  it("shows the failure of a test that passes in an earlier report", async () => {
    const report = (status: string): string =>
      JSON.stringify({
        suites: [
          {
            file: "cash-sale/commit.spec.ts",
            specs: [{ title: "ブラウザごとに流すテスト", tests: [{ status, results: [{}] }] }],
          },
        ],
      });
    await put("reports/chromium.json", report("expected"));
    await put("reports/webkit.json", report("unexpected"));
    const entry = (name: string): string =>
      `      - path: reports/${name}.json\n        format: playwright\n        path_prefix: tests/acceptance/\n`;
    await put(
      "test-docs.yaml",
      config.replace(entry("at"), `${entry("chromium")}${entry("webkit")}`),
    );

    await generateTestDocs({ root, configPath: "test-docs.yaml", check: false, failOn: [] });

    const row = (await read("docs/atc/atc-cash-sale.md"))
      .split("\n")
      .find((line) => line.startsWith("|") && line.includes("ブラウザごとに流すテスト"));
    expect(row).toContain("failed");
    expect(row).not.toContain("passed");
  });

  it("names the config path when a report format is not supported", async () => {
    await put("test-docs.yaml", config.replace("format: junit", "format: tap"));

    await expect(
      generateTestDocs({ root, configPath: "test-docs.yaml", check: true, failOn: [] }),
    ).rejects.toThrow(
      /test-docs\.yaml: catalogs\[1\]\.reports\[0\]\.format: must be playwright or junit/,
    );
  });
});
