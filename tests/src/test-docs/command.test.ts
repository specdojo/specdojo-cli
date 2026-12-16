import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerTestDocsCommands } from "../../../src/test-docs/command.js";

const bac = `---
specdojo:
  id: specdojo:bac-checkout
---

# 業務受入条件

## 1. BAC-01 現金販売を確定する
`;

const contracts = `---
specdojo:
  id: specdojo:cbt-contracts
---

# 契約一覧

## 1. 概要

| 要求の文書 | 項目 | 扱い | 理由 |
| --- | --- | --- | --- |
| [[specdojo:bac-checkout\\|BAC]] | \`すべて\` | 母集団 | - |

## 2. 契約一覧

### 2.1. 受入のシナリオ

| 契約 | 自分か相手か | 階層 | 正本 | 確かめること | 段 | テストの置き場 |
| --- | --- | --- | --- | --- | --- | --- |
| 現金販売 | 自分 | 振る舞い | [[specdojo:bac-checkout\\|BAC]] \`BAC-01\` | 成り立つ | シナリオの契約のテスト | \`tests/scenario/bac-01.test.ts\` |
| 用紙切れの報告 | 相手 | 振る舞い | \`ifx-cmd\` | 報告する | シナリオの契約のテスト | \`records/manual/paper.md\` |
`;

const cbtConfig = `kind: cbt-report
version: 1
contracts: docs/contracts.md
documents: [docs/]
requirements:
  - path: docs/bac.md
test_files: ["tests/**/*.test.ts"]
inventories:
  - path: reports/inventory.json
suites:
  - name: scenario
    stage: シナリオの契約のテスト
    environments: [ci]
    runs: reports/scenario/
manual_records: records/manual/
internal_tests: tests/internal/
out_dir: reports/cbt/
`;

const legacyConfig = `requirements:
  - path: docs/bac.md
catalogs:
  - level: atc
    out_dir: docs/atc
    reports:
      - path: reports/at.xml
        format: junit
    targets:
      - term: cash-sale
        requirements: ["bac-checkout:BAC-01"]
        test_paths: [tests/acceptance/]
`;

const inventory = JSON.stringify({
  format: "specdojo-test-inventory",
  version: 1,
  tool: { name: "vitest", version: "5.1.2" },
  commit: "a".repeat(40),
  dirty: false,
  tests: [],
});

const passingReport = `<testsuites><testsuite name="a" tests="1">
<testcase classname="tests/acceptance/a.test.ts" name="会計 &gt; 確定する @req:bac-checkout:BAC-01"/>
</testsuite></testsuites>`;

let root: string;
let stdout: string;
let stderr: string;

function put(relative: string, content: string): void {
  const target = path.join(root, relative);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content, "utf8");
}

// テストが 0 件のレポートと、その実行の記録。
function putEmptyRun(commit: string): void {
  const report = '<testsuites tests="0"><testsuite name="a" tests="0"></testsuite></testsuites>';
  put("reports/scenario/junit.xml", report);
  put(
    "reports/scenario/run.json",
    JSON.stringify({
      format: "specdojo-test-run",
      version: 1,
      suite: "scenario",
      environment: "ci",
      commit,
      dirty: false,
      run_id: "1",
      attempt: 1,
      started_at: "2026-12-16T10:00:00Z",
      report: {
        path: "junit.xml",
        format: "junit",
        sha256: createHash("sha256").update(report).digest("hex"),
      },
    }),
  );
}

async function generate(config: string, ...args: string[]): Promise<number> {
  put("test-docs.yaml", config);
  stdout = "";
  stderr = "";
  process.exitCode = undefined;
  const program = new Command();
  registerTestDocsCommands(program);
  await program.parseAsync(["test-docs", "generate", "--config", "test-docs.yaml", ...args], {
    from: "user",
  });
  return Number(process.exitCode ?? 0);
}

let previousExitCode: typeof process.exitCode;

beforeEach(() => {
  previousExitCode = process.exitCode;
  root = mkdtempSync(path.join(tmpdir(), "specdojo-test-docs-command-"));
  vi.spyOn(process, "cwd").mockReturnValue(root);
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    stdout += String(chunk);
    return true;
  });
  vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
    stderr += String(chunk);
    return true;
  });
  put("docs/bac.md", bac);
  put("docs/contracts.md", contracts);
  put("reports/inventory.json", inventory);
  put("reports/at.xml", passingReport);
});

afterEach(() => {
  vi.restoreAllMocks();
  process.exitCode = previousExitCode;
  rmSync(root, { recursive: true, force: true });
});

describe("test-docs generate", () => {
  // 受入の例 E9: 旧形式の互換
  it("E9: generates the legacy documents from a config without kind", async () => {
    expect(await generate(legacyConfig)).toBe(0);
    expect(stdout).toBe("wrote: docs/atc/atc-cash-sale.md\n");
    // 標準エラーには、非推奨の案内の 1 行だけを出す。
    expect(stderr).toMatch(/^WARN: .*config without kind is deprecated.*kind: cbt-report.*\n$/);
    expect(readFileSync(path.join(root, "docs/atc/atc-cash-sale.md"), "utf8")).toContain(
      "確定する",
    );
  });

  it("E9: keeps exit code 1 for legacy findings and legacy config errors", async () => {
    put("reports/at.xml", passingReport.replace("BAC-01", "BAC-09"));
    expect(await generate(legacyConfig)).toBe(1);
    expect(stdout).toContain("error [unknown-id]");
    expect(stdout).toContain("error [untested]");

    expect(await generate("catalogs: []\n")).toBe(1);
    expect(stderr).toBe("test-docs generate: test-docs.yaml: catalogs: must be a non-empty list\n");
  });

  it("E9: stops with exit code 2 and writes nothing when catalogs is mixed into a CBT config", async () => {
    expect(await generate(`${cbtConfig}${legacyConfig.replace(/^requirements:\n.*\n/, "")}`)).toBe(
      2,
    );
    expect(stderr).toMatch(/test-docs\.yaml: catalogs: belongs to the legacy config/);
    expect(stdout).toBe("");
    expect(existsSync(path.join(root, "docs/atc"))).toBe(false);
    expect(existsSync(path.join(root, "reports/cbt"))).toBe(false);
  });

  it("writes the CBT report without the notice for the legacy config", async () => {
    putEmptyRun("a".repeat(40));
    expect(await generate(cbtConfig, "--commit", "a".repeat(40))).toBe(1);
    expect(stdout).toContain("error [contract-untested]");
    expect(stderr).toBe("");
    expect(existsSync(path.join(root, "reports/cbt/cbt-report.json"))).toBe(true);
    expect(existsSync(path.join(root, "reports/cbt/cbt-report.md"))).toBe(true);
  });

  it("E8: stops with exit code 2 and writes nothing when the commits differ", async () => {
    putEmptyRun("b".repeat(40));
    expect(await generate(cbtConfig)).toBe(2);
    expect(stderr).toMatch(
      /run\.json: commit b{40} differs from a{40} of reports\/inventory\.json/,
    );

    putEmptyRun("a".repeat(40));
    expect(await generate(cbtConfig, "--commit", "b".repeat(40))).toBe(2);
    expect(stderr).toMatch(/differs from b{40} of --commit/);
    expect(existsSync(path.join(root, "reports/cbt"))).toBe(false);
  });

  it("rejects --commit for a legacy config and writes nothing", async () => {
    expect(await generate(legacyConfig, "--commit", "a".repeat(40))).toBe(1);
    expect(stderr).toMatch(/--commit is only for a config with kind: cbt-report/);
    expect(existsSync(path.join(root, "docs/atc"))).toBe(false);
  });

  it.each([
    ["an unknown kind", "kind: other\n", /test-docs\.yaml: kind: unknown kind/],
    [
      "a missing inventory",
      cbtConfig.replace("inventory.json", "none.json"),
      /reports\/none\.json: cannot read test inventory/,
    ],
    [
      "a row placed under internal_tests",
      cbtConfig.replace("tests/internal/", "tests/scenario/"),
      /docs\/contracts\.md:\d+: テストの置き場 tests\/scenario\/bac-01\.test\.ts overlaps internal_tests/,
    ],
    [
      "two requirement documents with the same id",
      cbtConfig.replace(
        "  - path: docs/bac.md\n",
        "  - path: docs/bac.md\n  - path: docs/bac.md\n",
      ),
      /duplicate requirement document id bac-checkout; set a different id/,
    ],
  ])("stops with exit code 2 on %s", async (_label, config, message) => {
    expect(await generate(config)).toBe(2);
    expect(stderr).toMatch(message);
  });

  it("stops with exit code 2 when the population table or a record file is missing", async () => {
    put("docs/contracts.md", contracts.replace(/\| 要求の文書[\s\S]*?\n\n/, ""));
    expect(await generate(cbtConfig)).toBe(2);
    expect(stderr).toMatch(/docs\/contracts\.md: 概要 has no population table/);

    put("docs/contracts.md", contracts.replace("records/manual/paper.md", "records/manual/paper/"));
    expect(await generate(cbtConfig)).toBe(2);
    expect(stderr).toMatch(/must be one record file/);
  });
});
