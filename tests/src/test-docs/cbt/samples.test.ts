import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readContractsDocument } from "../../../../src/test-docs/cbt/contracts.js";
import { isManualRow } from "../../../../src/test-docs/cbt/placement.js";
import { readSmokeDocument } from "../../../../src/test-docs/cbt/smoke.js";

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
    ).toEqual(["リリース前", "リリース前"]);
    expect(
      document.rows
        .filter((row) => isManualRow(row, "records/manual-tests/"))
        .map((row) => row.contractKey),
    ).toEqual(["用紙切れの報告"]);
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
});
