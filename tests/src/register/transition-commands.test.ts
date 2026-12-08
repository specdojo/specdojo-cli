import { describe, expect, it } from "vitest";
import {
  collectRegisterIds,
  uniqueRegisterIds,
} from "../../../src/register/transition-commands.js";

describe("collectRegisterIds", () => {
  it("accumulates repeated --id values and splits comma-separated ones", () => {
    const first = collectRegisterIds("PJR-AAAA", undefined);
    const actual = collectRegisterIds(" PJR-BBBB , PJR-CCCC,", first);

    expect(actual).toEqual(["PJR-AAAA", "PJR-BBBB", "PJR-CCCC"]);
  });
});

describe("uniqueRegisterIds", () => {
  it("returns the IDs in the given order", () => {
    expect(uniqueRegisterIds(["PJR-BBBB", "PJR-AAAA"])).toEqual(["PJR-BBBB", "PJR-AAAA"]);
  });

  it("rejects an ID listed twice before anything is written", () => {
    expect(() => uniqueRegisterIds(["PJR-AAAA", "PJR-BBBB", "PJR-AAAA"])).toThrow(
      "--id lists the same item more than once: PJR-AAAA",
    );
  });

  it("rejects an empty list", () => {
    expect(() => uniqueRegisterIds([])).toThrow("--id requires at least one item ID");
  });
});
