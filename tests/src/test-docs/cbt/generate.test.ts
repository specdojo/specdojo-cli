import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Command } from "commander";
import markdownIt from "markdown-it";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatTestInventory } from "../../../../src/test-docs/cbt/inventory.js";
import { parseJsonInput } from "../../../../src/test-docs/cbt/json-input.js";
import { renderCbtReportMarkdown } from "../../../../src/test-docs/cbt/report-markdown.js";
import type { CbtReport } from "../../../../src/test-docs/cbt/report.js";
import { formatTestRunRecord } from "../../../../src/test-docs/cbt/run-record.js";
import type { InventoryTest, TestRunRecord } from "../../../../src/test-docs/cbt/types.js";
import { registerTestDocsCommands } from "../../../../src/test-docs/command.js";

const COMMIT = "a".repeat(40);
const JSON_OUT = "reports/cbt/cbt-report.json";
const MARKDOWN_OUT = "reports/cbt/cbt-report.md";
const OWN_FILE = "tests/own/sale.test.ts";
const SCENARIO_FILE = "tests/scenario/bac-01.test.ts";
const SMOKE_FILE = "tests/smoke/cash-sale.test.ts";

const CONTRACTS = `---
specdojo:
  id: prj-0001:cbt-contracts
---

# 契約一覧

## 1. 概要

| 要求の文書 | 項目 | 扱い | 理由 |
| --- | --- | --- | --- |
| [[prj-0001:bac-checkout\\|BAC]] | \`BAC-01\` | 母集団 | - |
| [[prj-0001:bac-checkout\\|BAC]] | \`BAC-05\` | 外す | 操作にない |

## 2. 契約一覧

### 2.1. 本部 API

| 契約 | 自分か相手か | 階層 | 正本 | 確かめること | 段 | テストの置き場 |
| --- | --- | --- | --- | --- | --- | --- |
| 会計の確定 | 自分 | 振る舞い | [[prj-0001:ifx-api\\|API]] \`createSale\` の \`201\` | 確定する | 自分の契約のテスト | \`tests/own/\` |
| 用紙切れの報告 | 自分 | 振る舞い | [[prj-0001:ifx-api\\|API]] \`createSale\` | 報告する | 自分の契約のテスト | \`records/manual/paper.md\` |

### 2.2. 受入のシナリオ

| 契約 | 自分か相手か | 階層 | 正本 | 確かめること | 段 | テストの置き場 |
| --- | --- | --- | --- | --- | --- | --- |
| 現金販売 | 自分 | 振る舞い | [[prj-0001:bac-checkout\\|BAC]] \`BAC-01\` | 成り立つ | シナリオの契約のテスト | \`${SCENARIO_FILE}\` |
`;

const SMOKE = `---
specdojo:
  id: prj-0001:cbt-smoke
---

# 導通テスト

## 1. 道筋

| 道筋 | 通る部品と相手 | 観測点 | 根拠の契約 | テストの置き場 |
| --- | --- | --- | --- | --- |
| 会計 → 印字 | CLI と本部 | 終了コード 0 | 会計の確定 | \`${SMOKE_FILE}\` の \`現金販売の会計\` |
`;

const CONFIG = `kind: cbt-report
version: 1
contracts: docs/contracts.md
smoke: docs/smoke.md
documents: [docs/]
requirements:
  - path: docs/bac.md
test_files: ["tests/**/*.test.ts"]
inventories:
  - path: reports/inventory/vitest.json
suites:
  - { name: own, stage: 自分の契約のテスト, environments: [ci], runs: reports/own/ }
  - { name: scenario, stage: シナリオの契約のテスト, environments: [ci], runs: reports/scenario/ }
  - { name: smoke, stage: 導通テスト, environments: [store], runs: reports/smoke/ }
manual_records: records/manual/
out_dir: reports/cbt/
`;

const test = (
  file: string,
  titlePath: string[],
  extra: Partial<InventoryTest> = {},
): InventoryTest => ({
  file,
  titlePath,
  project: null,
  line: 3,
  mode: "run",
  retry: 0,
  tags: [],
  ...extra,
});

const OWN = test(OWN_FILE, ["会計の確定", "控えが残る | 1 件"]);
const SCENARIO = test(SCENARIO_FILE, ["現金販売", "控えが残る"], {
  tags: ["@req:bac-checkout:BAC-01"],
});
const SMOKE_TEST = test(SMOKE_FILE, ["現金販売の会計", "控えと受付が一致する"]);

type Result = "passed" | "failed" | "skipped";

const escapeXml = (text: string): string => text.replace(/&/g, "&amp;").replace(/>/g, "&gt;");

function junit(cases: Array<[InventoryTest, Result]>): string {
  const marks = {
    passed: "",
    failed: '<failure message="期待値 12345">期待値 12345</failure>',
    skipped: "<skipped/>",
  };
  const testcases = cases.map(
    ([{ file, titlePath }, result]) =>
      `<testcase classname="${file}" name="${escapeXml(titlePath.join(" > "))}">${marks[result]}</testcase>`,
  );
  return `<testsuites tests="${cases.length}"><testsuite name="a" tests="${cases.length}">${testcases.join("\n")}</testsuite></testsuites>`;
}

let root: string;
let stdout: string;
let stderr: string;
let previousExitCode: typeof process.exitCode;

function put(relative: string, content: string): void {
  const target = path.join(root, relative);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content, "utf8");
}

const read = (relative: string): string => readFileSync(path.join(root, relative), "utf8");

function putInventory(tests: InventoryTest[]): void {
  put(
    "reports/inventory/vitest.json",
    formatTestInventory({
      tool: { name: "vitest", version: "5.1.2" },
      commit: COMMIT,
      dirty: false,
      tests,
    }),
  );
  for (const { file } of tests) put(file, "// test\n");
}

function putRun(
  suite: string,
  cases: Array<[InventoryTest, Result]>,
  record: Partial<TestRunRecord> = {},
): void {
  const text = junit(cases);
  const name = `attempt-${record.attempt ?? 1}`;
  put(`reports/${suite}/${name}.xml`, text);
  put(
    `reports/${suite}/${name}.run.json`,
    formatTestRunRecord({
      suite,
      environment: suite === "smoke" ? "store" : "ci",
      commit: COMMIT,
      dirty: false,
      deployedVersion: suite === "smoke" ? "v1.2.0" : null,
      runId: "100",
      attempt: 1,
      shard: null,
      startedAt: "2026-12-16T10:00:00Z",
      report: {
        path: `${name}.xml`,
        format: "junit",
        pathPrefix: "",
        sha256: createHash("sha256").update(text).digest("hex"),
      },
      ...record,
    }),
  );
}

async function generate(...args: string[]): Promise<number> {
  stdout = "";
  stderr = "";
  process.exitCode = undefined;
  const program = new Command();
  registerTestDocsCommands(program);
  await program.parseAsync(["test-docs", "generate", "--config", "cbt.yaml", ...args], {
    from: "user",
  });
  return Number(process.exitCode ?? 0);
}

// schema に合うことも確かめる。
const readReport = (): CbtReport =>
  parseJsonInput(read(JSON_OUT), JSON_OUT, "cbt-report.schema.yaml") as CbtReport;

const kinds = (): string[] => readReport().check.findings.map((finding) => finding.kind);

beforeEach(() => {
  previousExitCode = process.exitCode;
  root = mkdtempSync(path.join(tmpdir(), "specdojo-test-docs-generate-"));
  vi.spyOn(process, "cwd").mockReturnValue(root);
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    stdout += String(chunk);
    return true;
  });
  vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
    stderr += String(chunk);
    return true;
  });
  put("docs/api.md", "---\nspecdojo:\n  id: prj-0001:ifx-api\n---\n\n# 売上 API\n");
  put(
    "docs/bac.md",
    "---\nspecdojo:\n  id: prj-0001:bac-checkout\n---\n\n# 受入条件\n\n## BAC-01 現金販売\n\n## BAC-05 つけ払い\n",
  );
  put("docs/contracts.md", CONTRACTS);
  put("docs/smoke.md", SMOKE);
  put("cbt.yaml", CONFIG);
  put("records/manual/paper.md", "結果: 不合格\n");
  putInventory([OWN, SCENARIO, SMOKE_TEST]);
  putRun("own", [[OWN, "passed"]]);
  putRun("scenario", [[SCENARIO, "passed"]]);
  putRun("smoke", [[SMOKE_TEST, "passed"]]);
});

afterEach(() => {
  vi.restoreAllMocks();
  process.exitCode = previousExitCode;
  rmSync(root, { recursive: true, force: true });
});

describe("test-docs generate with kind: cbt-report", () => {
  it("keeps code values and columns through GFM table and inline parsing", async () => {
    await generate();
    const report = readReport();
    const parser = unified().use(remarkParse).use(remarkGfm);
    const renderer = markdownIt({ html: true });
    const values = ["normal/path.ts", "a|b", "`", "``", "a`|b", "<script>&amp;", "\\", "a\\`b"];
    for (let count = 1; count <= 4; count++) {
      values.push(
        `a${"\\".repeat(count)}|b`,
        `\`${"\\".repeat(count)}|\``,
        `a|b${"\\".repeat(count)}`,
      );
    }
    for (const value of values) {
      report.inputs.documents[0].path = value;
      const markdown = renderCbtReportMarkdown(report);
      const table = parser.parse(markdown).children.find((node) => node.type === "table");
      expect(table?.children[1].children, value).toHaveLength(5);
      const escaped = renderer.utils.escapeHtml(value);
      const html = renderer
        .render(markdown)
        .replace(/&#(\d+);/g, (_match, number: string) =>
          renderer.utils.escapeHtml(String.fromCodePoint(Number(number))),
        );
      expect(html, value).toContain(`<td><code>${escaped}</code></td>`);
    }
    report.inputs.documents[0].path = "normal/path.ts";
    expect(renderCbtReportMarkdown(report)).toContain("`normal/path.ts`");
    report.inputs.documents[0].path = "a|b";
    expect(renderCbtReportMarkdown(report)).toContain("`a\\|b`");
  });

  it("writes the JSON and the Markdown rendered only from it", async () => {
    expect(await generate()).toBe(0);
    expect(stderr).toBe("");
    expect(stdout).toBe(
      `output: wrote (${JSON_OUT}, ${MARKDOWN_OUT})
check: pass (errors 0, warnings 0)
results: passed 3, failed 0, skipped 0, flaky 0, retry_unknown 0, not_run 0
`,
    );

    const report = readReport();
    expect(read(MARKDOWN_OUT)).toBe(renderCbtReportMarkdown(report));
    expect(report.inputs.documents.map(({ role, id }) => [role, id])).toEqual([
      ["contracts", "prj-0001:cbt-contracts"],
      ["smoke", "prj-0001:cbt-smoke"],
      ["requirements", "prj-0001:bac-checkout"],
    ]);
    expect(report.inputs.documents[0]).toMatchObject({
      sha256: createHash("sha256").update(CONTRACTS).digest("hex"),
      commit: null,
    });
    expect(report.inputs.runs[2]).toMatchObject({
      path: "reports/smoke/attempt-1.run.json",
      deployed_version: "v1.2.0",
      report: { path: "reports/smoke/attempt-1.xml", format: "junit" },
    });
    expect(report.contracts[0]).toMatchObject({
      interface: "本部 API",
      contract: "会計の確定",
      source: { document: "prj-0001:ifx-api", checked_items: [] },
      state: "decided",
      all_passed: true,
      tests: [{ file: OWN_FILE, environments: [{ environment: "ci", result: "passed" }] }],
    });
    expect(report.requirements).toMatchObject([
      { item: "BAC-01", contracts: [{ contract: "現金販売" }], tests: [{ file: SCENARIO_FILE }] },
    ]);
  });

  it("shows the chapters of the Markdown in order, and keeps names out of the notation", async () => {
    await generate();
    const markdown = read(MARKDOWN_OUT);

    expect(markdown.match(/^## .*/gm)).toEqual([
      "## 1. 生成の前提",
      "## 2. 検査と結果の要約",
      "## 3. 契約から結果",
      "## 4. 導通テストから結果",
      "## 5. 要求からシナリオ",
      "## 6. 診断",
    ]);
    expect(markdown).not.toMatch(/^---$/m);
    expect(markdown).toContain("控えが残る \\| 1 件");
    expect(markdown).toContain("（箇所は未検査）");
  });

  it("shows whether a manual record exists, and that its outcome is not read", async () => {
    await generate();
    expect(readReport().contracts[1]).toMatchObject({
      record: { path: "records/manual/paper.md", exists: true, result_read: false },
      counted: false,
      all_passed: false,
    });
    expect(read(MARKDOWN_OUT)).toContain("人が行うテストの記録: 記録あり（合否は読んでいない）");
    expect(read(JSON_OUT) + read(MARKDOWN_OUT)).not.toContain("不合格");

    rmSync(path.join(root, "records/manual/paper.md"));
    expect(await generate()).toBe(1);
    expect(readReport().contracts[1].record).toMatchObject({ exists: false });
    expect(read(MARKDOWN_OUT)).toContain("人が行うテストの記録: 記録なし（合否は読んでいない）");
  });

  it("E7: exits 0 when tests failed, and leaves out the failure text and absolute paths", async () => {
    putRun("own", [[OWN, "failed"]]);
    putRun("scenario", []);
    putRun("smoke", [[SMOKE_TEST, "skipped"]]);

    expect(await generate("--config", path.join(root, "cbt.yaml"))).toBe(0);
    expect(stdout).toContain(
      "results: passed 0, failed 1, skipped 1, flaky 0, retry_unknown 0, not_run 1\n",
    );
    const output = read(JSON_OUT) + read(MARKDOWN_OUT);
    expect(output).not.toContain("期待値");
    expect(output).not.toContain(root);
    expect(readReport().inputs.config.path).toBe("cbt.yaml");
    expect(readReport().contracts.some((row) => row.all_passed)).toBe(false);
  });

  it("E8: shows a retried CI run as flaky with the result of every attempt", async () => {
    putRun("own", [[OWN, "failed"]]);
    putRun("own", [[OWN, "passed"]], { attempt: 2 });

    expect(await generate()).toBe(0);
    expect(readReport().contracts[0].tests[0].environments[0]).toMatchObject({
      result: "flaky",
      rounds: [
        { attempt: 1, result: "failed", sources: [{ testcase: 1, spec: null }] },
        { attempt: 2, result: "passed" },
      ],
    });
  });

  it.each<[string, string, Partial<InventoryTest>]>([
    ["E1: a smoke describe out of the smoke table", "unlisted-test", { file: SMOKE_FILE }],
    [
      "E3: a tag for a missing requirement",
      "unknown-id",
      { tags: ["@req:bac-checkout:BAC-99"], file: SCENARIO_FILE, titlePath: ["現金販売", "x"] },
    ],
    [
      "E3: a correct tag on a test of another stage",
      "req-tag-misplaced",
      { tags: ["@req:bac-checkout:BAC-01"], titlePath: ["会計の確定", "x"] },
    ],
    ["E6: a describe at another placement", "misplaced-test", { file: "tests/unit/a.test.ts" }],
  ])("exits 1 and still writes the report on %s", async (_label, kind, extra) => {
    const added = test(
      OWN_FILE,
      [kind === "misplaced-test" ? "会計の確定" : "別の名前", "x"],
      extra,
    );
    putInventory([OWN, SCENARIO, SMOKE_TEST, added]);

    expect(await generate()).toBe(1);
    expect(stdout).toContain(`error [${kind}]`);
    expect(stdout).toContain("check: fail (");
    expect(kinds()).toContain(kind);
    expect(readReport().check.status).toBe("fail");
    expect(read(MARKDOWN_OUT)).toContain(`\`${kind}\` | はい |`);
  });

  it("E4: warns about a tag out of the population without failing", async () => {
    const tagged = { ...SCENARIO, tags: [...SCENARIO.tags, "@req:bac-checkout:BAC-05"] };
    putInventory([OWN, tagged, SMOKE_TEST]);

    expect(await generate()).toBe(0);
    expect(stdout).toContain("warning [out-of-population]");
    expect(await generate("--fail-on", "out-of-population")).toBe(1);
    expect(readReport().check).toMatchObject({ status: "fail", fail_on: ["out-of-population"] });
  });

  it("does not fail on requirement-unlisted by default", async () => {
    put("docs/contracts.md", CONTRACTS.replace(/^.*`BAC-05`.*\n/m, ""));

    expect(await generate()).toBe(0);
    expect(stdout).toContain("warning [requirement-unlisted]");
  });

  it("E5: fails on an uncollected file, and stops without an inventory", async () => {
    put("tests/own/new.test.ts", "// test\n");
    expect(await generate()).toBe(1);
    expect(kinds()).toEqual(["uncollected-file"]);

    rmSync(path.join(root, "reports/cbt"), { recursive: true });
    rmSync(path.join(root, "reports/inventory"), { recursive: true });
    expect(await generate()).toBe(2);
    expect(stdout).toBe("");
    expect(existsSync(path.join(root, "reports/cbt"))).toBe(false);
  });

  it("selects the failing kinds with --fail-on in a fixed order, and rejects the legacy ones", async () => {
    put("tests/own/new.test.ts", "// test\n");
    expect(await generate("--fail-on", "none")).toBe(0);
    expect(stdout).toContain("warning [uncollected-file]");

    expect(await generate("--fail-on", "run-error,uncollected-file,run-error")).toBe(1);
    expect(readReport().check.fail_on).toEqual(["uncollected-file", "run-error"]);

    expect(await generate("--fail-on", "untested")).toBe(2);
    expect(stderr).toMatch(/--fail-on: unknown kind untested/);
  });

  it("E10: gives the same output twice, and shows with --check that a contract changed", async () => {
    await generate();
    const first = [read(JSON_OUT), read(MARKDOWN_OUT)];
    expect(await generate()).toBe(0);
    expect(stdout).toContain(`output: unchanged (${JSON_OUT}, ${MARKDOWN_OUT})\n`);
    expect([read(JSON_OUT), read(MARKDOWN_OUT)]).toEqual(first);

    expect(await generate("--check")).toBe(0);
    expect(stdout.split("\n").map((line) => line.split(" ").slice(0, 2).join(" "))).toEqual([
      "output: unchanged",
      "check: pass",
      "results: passed",
      "",
    ]);

    put("docs/contracts.md", CONTRACTS.replace("の `201`", "の `200`"));
    expect(await generate("--check")).toBe(1);
    expect(stdout).toContain("output: outdated (");
    expect(stdout).toContain("check: pass (");
    expect([read(JSON_OUT), read(MARKDOWN_OUT)]).toEqual(first);
  });

  it("takes a missing output as outdated with --check, and writes nothing", async () => {
    expect(await generate("--check")).toBe(1);
    expect(stdout).toContain("output: outdated (");
    expect(existsSync(path.join(root, "reports/cbt"))).toBe(false);
  });

  it.each([
    [JSON_OUT, '{ "format": "other" }\n'],
    [JSON_OUT, "not JSON\n"],
    [MARKDOWN_OUT, "# 手で書いた文書\n"],
  ])("does not replace %s that is not its own output", async (file, content) => {
    put(file, content);
    for (const args of [[], ["--check"]]) {
      expect(await generate(...args)).toBe(2);
      expect(stderr).toContain(`${file}: already exists and is not an output of this command`);
    }
    expect(read(file)).toBe(content);
    expect(existsSync(path.join(root, file === JSON_OUT ? MARKDOWN_OUT : JSON_OUT))).toBe(false);
  });
});
