import { describe, expect, it } from "vitest";
import {
  KATA_COLUMN_WRITE_DEPRECATION,
  kataColumnDeprecationWarning,
} from "../../../src/docs/index-command.js";

describe("kataColumnDeprecationWarning", () => {
  it("warns that index build updates the same column when --check is not given", () => {
    const actual = kataColumnDeprecationWarning(false);

    expect(actual).toBe(KATA_COLUMN_WRITE_DEPRECATION);
    expect(actual).toBe(
      "Deprecated: `specdojo index kata-column` without --check. `specdojo build --only index` (index build) updates the same kata column; keep `index kata-column --check` for the freshness check.",
    );
  });

  it("does not warn for the --check freshness check", () => {
    expect(kataColumnDeprecationWarning(true)).toBeUndefined();
  });
});
