import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as Git from "../../../src/shared/git.js";

const { gitResult } = vi.hoisted(() => ({ gitResult: vi.fn() }));
vi.mock("../../../src/shared/git.js", async (importOriginal) => ({
  ...(await importOriginal<typeof Git>()),
  gitResult,
}));

import { isValidBranchName } from "../../../src/shared/branch-template.js";

describe("isValidBranchName", () => {
  beforeEach(() => {
    gitResult.mockReset();
  });

  it("asks Git once per name", () => {
    gitResult.mockReturnValue({ status: 0 });
    expect(isValidBranchName("/repo", "site/once")).toBe(true);
    expect(isValidBranchName("/repo", "site/once")).toBe(true);
    expect(gitResult).toHaveBeenCalledTimes(2);
  });

  it("keeps a rejected name rejected", () => {
    gitResult.mockReturnValue({ status: 1 });
    expect(isValidBranchName("/repo", "bad..name")).toBe(false);
    expect(isValidBranchName("/repo", "bad..name")).toBe(false);
    expect(gitResult).toHaveBeenCalledTimes(2);
  });

  it("asks again after Git could not be started", () => {
    gitResult.mockReturnValue({ status: null, error: new Error("spawn failed") });
    expect(isValidBranchName("/repo", "site/retry")).toBe(false);
    gitResult.mockReturnValue({ status: 0 });
    expect(isValidBranchName("/repo", "site/retry")).toBe(true);
  });
});
