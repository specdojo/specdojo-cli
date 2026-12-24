import { describe, expect, it } from "vitest";
import { gitVersionBelow } from "../../../src/shared/git-version.js";

describe("gitVersionBelow", () => {
  it.each([
    ["git version 2.34.1", "2.34.1"],
    ["git version 2.37.9 (Apple Git-154)", "2.37.9"],
    ["git version 1.99.0", "1.99.0"],
  ])("returns the version of %s", (text, version) => {
    expect(gitVersionBelow(text, "2.38")).toBe(version);
  });

  it.each([
    "git version 2.38.0",
    "git version 2.39.5 (Apple Git-154)",
    "git version 2.45.1.windows.1",
    "git version 3.0.0",
    "unknown",
    "",
  ])("returns undefined for %j", (text) => {
    expect(gitVersionBelow(text, "2.38")).toBeUndefined();
  });
});
