import { describe, expect, it } from "vitest";
import { fragmentsInText } from "../../../src/shared/private-repos.js";

// 公開側の全文から、断片を 1 回の走査で探す部品のテスト。
describe("fragmentsInText", () => {
  const wide = "ほしぞら温度計自動記録モ";
  const ascii = "crystal-lighthouse-by-se";

  it("finds fragments of every length, and only the given ones", () => {
    const text = `x ${wide} y\n${ascii}a\n`;
    expect(fragmentsInText(text, new Set([wide, ascii, "ほしぞら温度計手動記録モ"]))).toEqual(
      new Set([wide, ascii]),
    );
  });

  it("ignores white space and escapes inside a line", () => {
    const text = String.raw`{"a":"ほしぞら 温度計\n自動\t記録\"モ"}`.replace('\\"', "\\");
    expect(fragmentsInText(text, new Set([wide]))).toEqual(new Set([wide]));
  });

  it("does not join two lines", () => {
    expect(fragmentsInText("ほしぞら温度計\n自動記録モ", new Set([wide]))).toEqual(new Set());
  });

  it("returns nothing without a text or a fragment", () => {
    expect(fragmentsInText("", new Set([wide]))).toEqual(new Set());
    expect(fragmentsInText(wide, new Set())).toEqual(new Set());
  });
});
