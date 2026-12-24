import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { listFilesRecursive, replaceFile } from "../../../src/shared/fs.js";

describe("listFilesRecursive", () => {
  let root = "";
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("一覧の途中で消えた項目（stat が ENOENT）を飛ばして残りを返す", () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-fs-"));
    writeFileSync(join(root, "a.txt"), "a");
    // 壊れたリンクは readdir に出るが stat は ENOENT になる（消えたロックファイルの再現）
    symlinkSync(join(root, "missing"), join(root, "gone.lock"));
    expect(listFilesRecursive(root)).toEqual([join(root, "a.txt")]);
  });

  it("exclude したディレクトリは辿らない", () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-fs-"));
    mkdirSync(join(root, ".git"));
    writeFileSync(join(root, ".git", "x"), "x");
    writeFileSync(join(root, "a.txt"), "a");
    expect(listFilesRecursive(root, { exclude: (p) => p === join(root, ".git") })).toEqual([
      join(root, "a.txt"),
    ]);
  });
});

describe("replaceFile", () => {
  const busy = (code: string) => Object.assign(new Error(`${code}: rename`), { code });

  it.each(["EPERM", "EACCES", "EBUSY"])("waits on Windows while a reader causes %s", (code) => {
    const rename = vi.fn<(from: string, to: string) => void>();
    rename.mockImplementationOnce(() => {
      throw busy(code);
    });
    replaceFile("a", "b", { platform: "win32", rename });
    expect(rename).toHaveBeenCalledTimes(2);
  });

  it("gives up on Windows with the original error", () => {
    const rename = vi.fn(() => {
      throw busy("EPERM");
    });
    expect(() => replaceFile("a", "b", { platform: "win32", rename })).toThrow("EPERM: rename");
    expect(rename).toHaveBeenCalledTimes(40);
  });

  it("does not retry other errors or other platforms", () => {
    for (const [platform, code] of [
      ["win32", "ENOENT"],
      ["linux", "EPERM"],
    ] as const) {
      const rename = vi.fn(() => {
        throw busy(code);
      });
      expect(() => replaceFile("a", "b", { platform, rename })).toThrow(code);
      expect(rename).toHaveBeenCalledTimes(1);
    }
  });
});
