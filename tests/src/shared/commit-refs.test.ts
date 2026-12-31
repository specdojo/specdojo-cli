import { describe, expect, it } from "vitest";
import { refersToItem, refsLineTaskId } from "../../../src/shared/commit-refs.js";

// PJR-PAA8: `Refs:` の 3 つの形と、別のリポジトリの値の扱い。

const isOwn = (id: string): boolean => id === "a1b2c3";
const refers = (refs: string): boolean =>
  refersToItem(`fix: x\n\n${refs}\n`, "prj-0001", "PJR-AAAA", isOwn);

describe("refersToItem", () => {
  it.each([
    "Refs: PJR-AAAA",
    "Refs: prj-0001:PJR-AAAA",
    "Refs: a1b2c3/prj-0001:PJR-AAAA",
    "Refs: zzzzzz/prj-0001:PJR-AAAA\nRefs: a1b2c3/prj-0001:PJR-AAAA",
  ])("reads %j as the item", (refs) => {
    expect(refers(refs)).toBe(true);
  });

  it.each([
    ["another repository", "Refs: zzzzzz/prj-0001:PJR-AAAA"],
    ["another project", "Refs: a1b2c3/prj-0002:PJR-AAAA"],
    ["another item", "Refs: a1b2c3/prj-0001:PJR-BBBB"],
    ["a value without a project", "Refs: a1b2c3/PJR-AAAA"],
    ["a value of another length", "Refs: a1b2c/prj-0001:PJR-AAAA"],
    ["a sentence", "See Refs: a1b2c3/prj-0001:PJR-AAAA"],
  ])("does not read %s as the item", (_, refs) => {
    expect(refers(refs)).toBe(false);
  });

  it("does not count a value while its own value is unknown", () => {
    const message = "fix: x\n\nRefs: a1b2c3/prj-0001:PJR-AAAA";
    expect(refersToItem(message, "prj-0001", "PJR-AAAA")).toBe(false);
  });
});

describe("refsLineTaskId", () => {
  it.each([
    ["Refs: PJR-AAAA", "PJR-AAAA"],
    ["Refs: prj-0001:PJR-AAAA", "prj-0001:PJR-AAAA"],
    ["Refs: a1b2c3/prj-0001:PJR-AAAA", "prj-0001:PJR-AAAA"],
    ["Refs: a1b2c3/prj-0001:T-DOC-010", "prj-0001:T-DOC-010"],
    ["Refs: prj-0001:PJR-AAAA, PJR-BBBB", undefined],
  ])("reads %j", (line, expected) => {
    expect(refsLineTaskId(line)).toBe(expected);
  });
});
