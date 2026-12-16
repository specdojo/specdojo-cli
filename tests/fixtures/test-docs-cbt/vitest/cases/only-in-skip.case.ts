import { describe, it } from "vitest";

describe.skip("飛ばす組", () => {
  it.only("飛ばす組の中の only", () => {});
});

it("流れない", () => {});
