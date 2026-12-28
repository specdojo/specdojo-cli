import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { windowsGitHome } from "../../../src/shared/git-home.js";

// The order of `setup_windows_environment()` in Git's compat/mingw.c. The drive is a directory of
// the fixture, so the cases run on every platform.
describe("windowsGitHome", () => {
  const profile = "C:\\Users\\person";
  let base: string;
  let environment: NodeJS.ProcessEnv;

  beforeEach(() => {
    base = mkdtempSync(join(tmpdir(), "specdojo-git-home-"));
    mkdirSync(join(base, "share"));
    environment = { HOMEDRIVE: base, HOMEPATH: "/share", USERPROFILE: profile };
  });

  afterEach(() => rmSync(base, { recursive: true, force: true }));

  it("uses HOME when it is set", () => {
    expect(windowsGitHome({ ...environment, HOME: "D:\\home" })).toBe("D:\\home");
  });

  it("uses HOMEDRIVE and HOMEPATH before USERPROFILE", () => {
    expect(windowsGitHome(environment)).toBe(`${base}/share`);
  });

  it.each([
    ["HOMEDRIVE is not set", { HOMEDRIVE: undefined }],
    ["HOMEPATH is not set", { HOMEPATH: undefined }],
    ["the share is not connected", { HOMEPATH: "/missing" }],
    ["the share is a file", { HOMEPATH: "/file" }],
  ])("uses USERPROFILE when %s", (_name, change) => {
    writeFileSync(join(base, "file"), "");
    expect(windowsGitHome({ ...environment, ...change })).toBe(profile);
  });

  it("uses USERPROFILE when the share is the system directory", () => {
    mkdirSync(join(base, "System32"));
    const system = { ...environment, HOMEPATH: "/System32" };
    // The directory exists, so only the comparison, which ignores the case, can reject it.
    expect(windowsGitHome(system)).toBe(`${base}/System32`);
    expect(windowsGitHome({ ...system, SystemRoot: base.toUpperCase() })).toBe(profile);
  });

  it("has no home when none of the variables is set", () => {
    expect(windowsGitHome({})).toBeUndefined();
  });
});
