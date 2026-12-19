import { describe, it } from "vitest";

describe("only の例", () => {
  it.only("これだけ流れる", () => {});
  it("流れない", () => {});
});
