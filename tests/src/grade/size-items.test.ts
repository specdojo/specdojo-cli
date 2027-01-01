import { describe, expect, it } from "vitest";
import {
  MAX_SIZE_ALLOWANCE_FACTOR,
  measureSizeItems,
  sizeItemAllowance,
} from "../../../src/grade/size-items.js";
import {
  countSizeCharacters,
  measureSizeMetrics,
  sizeLimitFindings,
} from "../../../src/grade/size-metrics.js";
import type { GradeSizeLimits } from "../../../src/review/types.js";

const limits: GradeSizeLimits = { sample_ratio: { minor: 1.5, major: 2.5, min_characters: 1000 } };

const table = (count: number, cell = "条件と期待結果".repeat(8)): string =>
  [
    "| ID | 内容 |",
    "| --- | --- |",
    ...Array.from({ length: count }, (_, index) => `| 例${1000 + index} | ${cell} |`),
  ].join("\n");
const scenarios = (count: number, text = "前提と操作".repeat(20)): string =>
  Array.from({ length: count }, (_, index) =>
    [`### 2.${index + 1}. BAC-${index + 1} 場面`, "#### 前提", `${index} ${text}`].join("\n"),
  ).join("\n");
const prose = (characters: number): string => "言い直し".repeat(characters / 4);

const measure = (body: string, sampleBody: string) => {
  const metrics = measureSizeMetrics({
    body,
    limits,
    sample: {
      id: "specdojo:demo-sample",
      characters: countSizeCharacters(sampleBody),
      items: measureSizeItems(sampleBody),
    },
  });
  return { metrics, findings: sizeLimitFindings(metrics, limits) };
};

describe("measureSizeItems", () => {
  it("counts table rows, sections with an ID, and diagram edges once each", () => {
    const body = [
      "## 1. 概要",
      "### 2.1. SAC-SEC-01 止める",
      "#### 2.1.1. 前提",
      "本文",
      "| 列 | 値 |",
      "| --- | --- |",
      "| a | b |",
      "### 2.2. 検証（P-04）",
      "本文",
      "## 3. 図",
      "```mermaid",
      "---",
      "title: 図",
      "---",
      "flowchart LR",
      "  %% a --> c",
      "  a --> b",
      '  X "1" o-- "0..*" Y',
      "```",
      "```text",
      "a --> b",
      "| x | y |",
      "```",
    ].join("\n");

    const actual = measureSizeItems(body);

    expect(actual.rows).toEqual({ count: 1, characters: 5 });
    expect(actual.edges.count).toBe(2);
    // 節の文字数には見出しと本文・表の見出し行を数え、行として数えた分は入れない。
    expect(actual.blocks).toEqual({
      count: 2,
      characters: countSizeCharacters(
        "### 2.1. SAC-SEC-01 止める\n#### 2.1.1. 前提\n本文\n| 列 | 値 |\n### 2.2. 検証（P-04）\n本文",
      ),
    });
    expect(measureSizeItems(body)).toEqual(actual);
  });

  it("does not count empty rows, repeated rows, or sections without text", () => {
    const body = [
      "| 列 | 値 |",
      "| --- | --- |",
      "| a | b |",
      "|  a  |  b  |",
      "| c | - |",
      "|   |   |",
      "### 1.1. R-01 空",
      "### 1.2. R-02 空",
    ].join("\n");

    const { rows, blocks } = measureSizeItems(body);

    expect([rows.count, blocks.count]).toEqual([1, 0]);
  });
});

describe("sample ratio adjusted for the number of items", () => {
  const sample = `${prose(1_000)}\n${scenarios(3)}\n${table(10)}`;

  it("accepts a document that is longer only because it has more items", () => {
    const { metrics, findings } = measure(
      `${prose(1_000)}\n${scenarios(12)}\n${table(60)}`,
      sample,
    );

    expect(metrics.sample_ratio).toBeGreaterThan(2.5);
    expect(metrics.adjusted_sample_ratio).toBeLessThan(1.1);
    expect(metrics).toMatchObject({
      item_rows: 60,
      item_blocks: 12,
      item_edges: 0,
      sample_item_rows: 10,
      sample_item_blocks: 3,
      sample_item_edges: 0,
      sample_limit_minor_characters: Math.round(metrics.adjusted_sample_characters! * 1.5),
      sample_limit_major_characters: Math.round(metrics.adjusted_sample_characters! * 2.5),
    });
    expect(findings).toEqual([]);
  });

  it("still reports text that is long for its number of items, with the basis", () => {
    const { metrics, findings } = measure(`${prose(8_000)}\n${scenarios(4)}\n${table(20)}`, sample);

    expect(findings.map((finding) => finding.severity)).toEqual(["major"]);
    expect(findings[0].message).toContain("項目は本文 24 件・sample（specdojo:demo-sample");
    expect(findings[0].message).toContain(
      `補正した基準（${metrics.adjusted_sample_characters!.toLocaleString("en-US")} 字）`,
    );
  });

  it("still reports items that are each much longer than those of the sample", () => {
    const { findings } = measure(
      `${prose(1_000)}\n${scenarios(6, "前提と操作".repeat(200))}\n${table(10)}`,
      sample,
    );

    expect(findings.map((finding) => finding.severity)).toEqual(["major"]);
  });

  it.each([
    ["the same number of items", scenarios(3), table(10)],
    ["fewer items", "", table(3)],
    ["more of one kind but no more in total", scenarios(6), table(2)],
  ])("keeps the limits for %s", (_name, blocks, rows) => {
    const { metrics, findings } = measure(`${prose(6_000)}\n${blocks}\n${rows}`, sample);

    expect(metrics.adjusted_sample_characters).toBe(metrics.sample_characters);
    expect(metrics.adjusted_sample_ratio).toBe(metrics.sample_ratio);
    expect(findings.map((finding) => finding.severity)).toEqual(["major"]);
    expect(findings[0].message).toContain("本文が宣言された sample");
  });

  it("does not adjust for a kind of item that the sample lacks", () => {
    const { metrics } = measure(`${prose(1_000)}\n${table(40)}`, prose(1_000));

    expect(metrics.adjusted_sample_characters).toBe(metrics.sample_characters);
  });
});

describe("sizeItemAllowance", () => {
  const rows = (count: number, characters: number) => ({
    rows: { count, characters },
    blocks: { count: 0, characters: 0 },
    edges: { count: 0, characters: 0 },
  });

  it("gives short padding rows no more than the characters they add", () => {
    expect(sizeItemAllowance(rows(110, 1_500), rows(10, 1_000), 3_000)).toBe(500);
  });

  it("stops raising the base however many items are added", () => {
    const cap = 3_000 * (MAX_SIZE_ALLOWANCE_FACTOR - 1);

    expect(sizeItemAllowance(rows(1_000, 100_000), rows(10, 1_000), 3_000)).toBe(cap);
    expect(sizeItemAllowance(rows(9_000, 900_000), rows(10, 1_000), 3_000)).toBe(cap);
  });
});
