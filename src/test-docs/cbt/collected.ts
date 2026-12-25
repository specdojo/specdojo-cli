import { existsSync } from "node:fs";
import path from "node:path";
import { comparableRealPath } from "../../shared/comparable-path.js";
import { cbtFail } from "./errors.js";
import type { InventoryTest, TestInventory } from "./types.js";

// 道具ごとの収集の結果。commit などの版は、道具によらず collect.ts が付ける。
export interface CollectedTests {
  tool: TestInventory["tool"];
  tests: InventoryTest[];
}

// Git の根は実体のパス（Windows では長い名前）で返るため、根と比べる場所も同じ形に直す。
export function comparableDirectory(directory: string): string {
  return existsSync(directory) ? comparableRealPath(directory) : directory;
}

// 道具が示すファイル（directory からの相対パス）を、リポジトリの根からの相対パスにする。
export function collectedFilePath(
  repositoryRoot: string,
  directory: string,
  file: string,
  context: string,
): string {
  const realDirectory = comparableDirectory(directory);
  const relative = path.relative(repositoryRoot, path.join(realDirectory, file));
  if (relative === "" || relative.split(path.sep)[0] === ".." || path.isAbsolute(relative)) {
    cbtFail(
      context,
      `the test file ${path.join(directory, file)} is outside the repository ${repositoryRoot}`,
    );
  }
  return relative.split(path.sep).join("/");
}
