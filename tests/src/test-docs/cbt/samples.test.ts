import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseCbtReportConfig } from "../../../../src/test-docs/cbt/config.js";
import { readContractsDocument } from "../../../../src/test-docs/cbt/contracts.js";
import { loadMatchContext } from "../../../../src/test-docs/cbt/match-context.js";
import { matchCbt } from "../../../../src/test-docs/cbt/match.js";
import { isManualRow } from "../../../../src/test-docs/cbt/placement.js";
import { readSmokeDocument } from "../../../../src/test-docs/cbt/smoke.js";
import type { InventoryTest, TestPlacement } from "../../../../src/test-docs/cbt/types.js";
import { readRequirementDocument } from "../../../../src/test-docs/requirements.js";

const SAMPLES = new URL("../../../../docs/ja/specdojo/samples/", import.meta.url);

function readSample(name: string): string {
  return readFileSync(new URL(name, SAMPLES), "utf8");
}

// 節の中の表の行を、実装とは別の方法で数える（見出し行と区切り行を除く）。
function countRows(content: string, section: string): number {
  const heading = new RegExp(`^\\d+\\. ${section}\\n`);
  const body = content.split(/^## /m).find((part) => heading.test(part));
  const lines = (body ?? "").split("\n").filter((line) => line.startsWith("|"));
  const separators = lines.filter((line) => /^\|[ |:-]+$/.test(line));
  return lines.length - separators.length * 2;
}

describe("CBT samples", () => {
  it("reads every row of cbt-contracts-sample", () => {
    const path = "cbt-contracts-sample.md";
    const content = readSample(path);
    const document = readContractsDocument(content, path);

    expect(document.rows.length).toBeGreaterThan(0);
    expect(document.rows).toHaveLength(countRows(content, "契約一覧"));
    expect([...new Set(document.rows.map((row) => row.interface))]).toEqual([
      "CLI の入出力",
      "本部 API",
      "印刷コマンド `receipt-print`",
      "受入のシナリオ",
      "サービスの品質",
    ]);
    expect(document.population).toHaveLength(countRows(content, "概要"));
    expect(document.findings.map((finding) => finding.kind)).toEqual(["undecided-source"]);
    expect(
      document.rows.filter((row) => row.frequency !== null).map((row) => row.frequency),
    ).toEqual(["リリース前", "リリース前", "commit ごと", "停止ごと", "リリース前", "リリース前"]);
    expect(
      document.rows
        .filter((row) => isManualRow(row, "records/manual-tests/"))
        .map((row) => row.contractKey),
    ).toEqual(["用紙切れの報告", "停止中の取引の転記", "新任利用者の会計の完了", "会計の習熟時間"]);
  });

  it("reads every row of cbt-smoke-sample", () => {
    const path = "cbt-smoke-sample.md";
    const content = readSample(path);
    const document = readSmokeDocument(content, path);

    expect(document.rows.length).toBeGreaterThan(0);
    expect(document.rows).toHaveLength(countRows(content, "道筋"));
    expect(document.findings).toEqual([]);
    expect(document.rows[0]).toMatchObject({
      placement: { path: "tests/smoke/cash-sale.test.ts" },
      describe: "現金販売を確定して記録を照合する",
    });
  });

  it("matches the samples with one test for every contract and journey", () => {
    const root = fileURLToPath(new URL("../../../../", import.meta.url));
    const samples = "docs/ja/specdojo/samples";
    const config = parseCbtReportConfig(
      `kind: cbt-report
version: 1
contracts: ${samples}/cbt-contracts-sample.md
smoke: ${samples}/cbt-smoke-sample.md
documents: [${samples}/]
requirements:
  - path: ${samples}/bac-sample.md
  - path: ${samples}/sac-sample.md
    item_pattern: 'SAC-PERF-\\d+'
  - path: ${samples}/nfr-security-safety-sample.md
    item_pattern: 'nfr-sec-\\d+'
  - path: ${samples}/nfr-availability-sample.md
    item_pattern: 'nfr-avl-\\d+'
  - path: ${samples}/nfr-usability-sample.md
    item_pattern: 'nfr-usb-\\d+'
test_files: ["no-such-directory/*.test.ts"]
inventories: [{ path: inventory.json }]
manual_records: records/manual-tests/
suites:
  - { name: own, stage: 自分の契約のテスト, environments: [ci], runs: reports/own/ }
  - { name: partner, stage: 相手の契約のテスト, environments: [ci], runs: reports/partner/ }
  - { name: scenario, stage: シナリオの契約のテスト, environments: [ci], runs: reports/scenario/ }
  - { name: quality, stage: シナリオの契約のテスト, frequency: commit ごと, environments: [ci], runs: reports/quality/ }
  - { name: operation, stage: シナリオの契約のテスト, frequency: 停止ごと, in_scope: false }
  - { name: release, stage: シナリオの契約のテスト, frequency: リリース前, in_scope: false }
  - { name: consistency, stage: 契約の整合, evidence: external }
  - { name: smoke, stage: 導通テスト, environments: [store], runs: reports/smoke/ }
out_dir: reports/cbt/
`,
      "cbt.yaml",
    );
    const contracts = readContractsDocument(
      readSample("cbt-contracts-sample.md"),
      config.contracts,
    );
    const smoke = readSmokeDocument(readSample("cbt-smoke-sample.md"), config.smoke!);
    const testAt = (placement: TestPlacement, describeName: string): InventoryTest => ({
      file: placement.kind === "directory" ? `${placement.path}a.test.ts` : placement.path,
      titlePath: [describeName, "ケース"],
      project: null,
      line: 1,
      mode: "run",
      retry: 0,
      tags: [],
    });
    const tests = [
      ...contracts.rows
        .filter((row) => row.stage !== "契約の整合" && !isManualRow(row, config.manualRecords))
        .map((row) => testAt(row.placement, row.contractKey)),
      ...smoke.rows.map((row) => testAt(row.placement, row.describe!)),
    ];
    const result = matchCbt({
      config,
      contracts,
      smoke,
      requirements: config.requirements.map((source) =>
        readRequirementDocument(readFileSync(path.join(root, source.path), "utf8"), {
          ...source,
          population: true,
          items: null,
        }),
      ),
      inventories: [
        {
          path: "inventory.json",
          tool: { name: "vitest", version: "5.1.2" },
          commit: "a".repeat(40),
          dirty: false,
          tests,
        },
      ],
      context: {
        ...loadMatchContext(root, config),
        manualRecordFiles: [
          "records/manual-tests/availability/nfr-avl-004.md",
          "records/manual-tests/receipt-print-paper-out.md",
          "records/manual-tests/usability/nfr-usb-001.md",
          "records/manual-tests/usability/nfr-usb-004.md",
        ],
      },
    });

    // 商品マスタの取得の I/F 仕様は sample に未同梱だが、正本が未確定のため unknown-source にはしない。
    expect(result.findings.map((finding) => finding.kind)).toEqual(["undecided-source"]);
    expect(
      result.contracts.filter((match) => match.tests.length !== 1).map((match) => match.state),
    ).toEqual(["external", "decided", "out_of_scope", "out_of_scope", "out_of_scope"]);
    expect(result.journeys.map((match) => match.tests.length)).toEqual(smoke.rows.map(() => 1));
    expect(result.requirements.map((match) => [match.itemId, match.rows.length])).toEqual([
      ["BAC-01", 1],
      ["BAC-02", 1],
      ["BAC-03", 1],
      ["SAC-PERF-01", 1],
      ["SAC-PERF-02", 1],
      ["nfr-sec-007", 1],
      ["nfr-avl-004", 1],
      ["nfr-usb-001", 1],
      ["nfr-usb-004", 1],
    ]);
  });
});
