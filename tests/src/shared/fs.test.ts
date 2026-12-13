import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { listFilesRecursive } from "../../../src/shared/fs.js";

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
