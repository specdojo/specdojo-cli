import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  findQuoteLine,
  isContentlessLine,
  locateFinding,
  nearestContentLine,
} from "../../../src/shared/finding-location.js";

const BODY = [
  "# 題", // 1
  "",
  "## 1. 表", // 3
  "",
  "| 名前 | 値 |", // 5
  "| ---- | -- |",
  "| 甲   | 1  |", // 7
  "| 乙   | 2  |",
  "",
  "## 2. 囲み", // 10
  "",
  "```sh", // 12
  "# 見出しではない",
  "```",
  "", // 15
  "同じ文。",
  "",
  "同じ文。", // 18
  "",
];

describe("isContentlessLine", () => {
  it.each(["", "  ", "| --- | :-: |", "|-|-|", "---", "```sh", "~~~", "> | --- |", ">"])(
    "treats %j as contentless",
    (line) => expect(isContentlessLine(line)).toBe(true),
  );
  it.each(["| 甲 | - |", "- 項目", "# 題", "`code`", "a --- b"])("keeps %j", (line) =>
    expect(isContentlessLine(line)).toBe(false),
  );
});

describe("findQuoteLine", () => {
  it("takes the nearest of several matches and ignores table padding", () => {
    expect(findQuoteLine(BODY, "同じ文。", 15)).toBe(15);
    expect(findQuoteLine(BODY, "同じ文。", 19)).toBe(17);
    expect(findQuoteLine(BODY, "| 乙 | 2 |", 1)).toBe(7);
    expect(findQuoteLine(BODY, "ない文", 1)).toBeUndefined();
    expect(findQuoteLine(BODY, "| --- |", 1)).toBeUndefined();
  });
});

describe("nearestContentLine", () => {
  it.each([
    [5, 6, "a table rule moves to the first data row"],
    [3, 4, "a blank line moves forward"],
    [8, 7, "a blank line before the next heading moves back"],
    [11, 12, "an opening fence moves into the code"],
    [18, 17, "a trailing blank line moves back"],
    [99, 17, "a line after the end is clamped"],
    [6, 6, "a line with content stays"],
  ])("%i -> %i: %s", (index, expected) => {
    expect(nearestContentLine(BODY, index)).toBe(expected);
  });

  it("returns undefined without any content", () => {
    expect(nearestContentLine(["", ""], 0)).toBeUndefined();
    expect(nearestContentLine(["", "# 題"], 0)).toBe(1);
  });
});

describe("locateFinding", () => {
  it("finds the same, moved, and repeated lines with their section", () => {
    expect(locateFinding(BODY, { line: 7, anchor: "| 甲 | 1 |" })).toEqual({
      index: 6,
      section: "1. 表",
      isHeading: false,
    });
    const moved = ["# 題", "", "足した文。", ...BODY.slice(1)];
    expect(locateFinding(moved, { line: 7, anchor: "| 甲 | 1 |" })?.index).toBe(8);
    expect(locateFinding(BODY, { line: 18, anchor: "同じ文。" })?.index).toBe(17);
    expect(locateFinding(BODY, { line: 13, anchor: "# 見出しではない" })?.section).toBe("2. 囲み");
    expect(locateFinding(BODY, { line: 3, anchor: "## 1. 表" })?.isHeading).toBe(true);
  });

  it("falls back to the quote when the recorded line was edited", () => {
    const edited = BODY.map((line) => (line === "| 乙   | 2  |" ? "| 乙 | 3 |" : line));
    const recorded = { line: 8, anchor: "| 乙   | 2  |" };
    expect(locateFinding(edited, recorded)).toBeUndefined();
    expect(locateFinding(edited, { ...recorded, quote: "乙" })?.index).toBe(7);
  });

  it("points a table rule at its section only while the rule remains there", () => {
    const rule = { line: 6, anchor: "| ------ | --- |" };
    expect(locateFinding(BODY, rule)).toEqual({ index: 2, section: "1. 表", isHeading: true });
    expect(locateFinding(["# 題", "", ...BODY], rule)).toBeUndefined();
  });

  it("trusts a blank line only while the document is unchanged", () => {
    const blank = { line: 15, anchor: "" };
    expect(locateFinding(BODY, blank)).toBeUndefined();
    expect(locateFinding(BODY, blank, { unchanged: true })?.section).toBe("2. 囲み");
  });

  it("does not read YAML comments as headings", () => {
    const yaml = ["# comment", "", "id: a"];
    expect(locateFinding(yaml, { line: 3, anchor: "id: a" }, { hasHeadings: false })).toEqual({
      index: 2,
      isHeading: false,
    });
    expect(
      locateFinding(yaml, { line: 2, anchor: "" }, { hasHeadings: false, unchanged: true })?.index,
    ).toBe(2);
  });
});

it("keeps the copy of the documentation site identical", () => {
  const read = (path: string): string =>
    readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
  expect(read("packages/docs-site/.vitepress/finding-location.ts")).toBe(
    read("src/shared/finding-location.ts"),
  );
});
