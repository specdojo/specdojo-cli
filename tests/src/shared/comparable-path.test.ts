import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  comparableRealPath,
  expandShortPathNames,
  isSamePlace,
  type ShortNameExpansion,
} from "../../../src/shared/comparable-path.js";

// `ALIAS~7` を `repository-long` の短い名前（8.3 形式）として扱う。
const toLongName = (path: string): string => path.replaceAll("ALIAS~7", "repository-long");

function windows(native: (path: string) => string = toLongName): ShortNameExpansion {
  return { platform: "win32", native };
}

let root: string;
let long: string;
let short: string;

beforeEach(() => {
  // Windows の CI は一時フォルダ自体が短い名前（`RUNNER~1`）になるため、先に長い名前へ直す。
  root = realpathSync.native(mkdtempSync(join(tmpdir(), "specdojo-comparable-path-")));
  long = join(root, "repository-long");
  short = join(root, "ALIAS~7");
  mkdirSync(long);
  mkdirSync(short);
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("expandShortPathNames", () => {
  it("writes an existing Windows short name in full", () => {
    expect(expandShortPathNames(short, windows())).toBe(long);
  });

  it("keeps the part that does not exist yet as written", () => {
    const native = vi.fn(toLongName);
    expect(expandShortPathNames(join(short, "worktrees", "task"), windows(native))).toBe(
      join(long, "worktrees", "task"),
    );
    expect(native).toHaveBeenCalledWith(short);
  });

  it("leaves a path without a short name alone on Windows", () => {
    const native = vi.fn(toLongName);
    expect(expandShortPathNames(long, windows(native))).toBe(long);
    expect(native).not.toHaveBeenCalled();
  });

  it("leaves every path alone on other platforms", () => {
    const native = vi.fn(toLongName);
    for (const platform of ["linux", "darwin"]) {
      expect(expandShortPathNames(short, { platform, native })).toBe(short);
    }
    expect(native).not.toHaveBeenCalled();
  });

  it("returns the path as written when the native call fails", () => {
    const failing = (): string => {
      throw new Error("EPERM");
    };
    expect(expandShortPathNames(short, windows(failing))).toBe(short);
  });
});

describe("comparableRealPath", () => {
  it("resolves symlinks as realpathSync does and then expands short names", () => {
    const link = join(root, "link");
    symlinkSync(short, link);
    expect(comparableRealPath(link, { platform: "linux", native: toLongName })).toBe(short);
    expect(comparableRealPath(link, windows())).toBe(long);
  });

  it("throws for a missing path, like realpathSync", () => {
    expect(() => comparableRealPath(join(root, "missing"), windows())).toThrow(/ENOENT/);
  });
});

describe("isSamePlace", () => {
  it("treats the short and the long name of a directory as one place", () => {
    expect(isSamePlace(short, long, windows())).toBe(true);
    expect(isSamePlace(short, join(root, "other"), windows())).toBe(false);
  });

  it("compares the paths as written on other platforms, without resolving symlinks", () => {
    const link = join(root, "link");
    symlinkSync(long, link);
    const linux: ShortNameExpansion = { platform: "linux", native: toLongName };
    expect(isSamePlace(link, long, linux)).toBe(false);
    expect(isSamePlace(short, long, linux)).toBe(false);
    expect(isSamePlace(join(long, "..", "repository-long"), long, linux)).toBe(true);
  });
});
