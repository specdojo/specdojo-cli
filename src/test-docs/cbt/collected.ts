import { existsSync, realpathSync } from "node:fs";
import path from "node:path";
import { cbtFail } from "./errors.js";
import type { InventoryTest, TestInventory } from "./types.js";

// 道具ごとの収集の結果。commit などの版は、道具によらず collect.ts が付ける。
export interface CollectedTests {
  tool: TestInventory["tool"];
  tests: InventoryTest[];
}

// 道具が示すファイル（directory からの相対パス）を、リポジトリの根からの相対パスにする。
// Git の根は実体のパスで返るため、directory も symlink を解いてから比べる。
export function collectedFilePath(
  repositoryRoot: string,
  directory: string,
  file: string,
  context: string,
): string {
  const realDirectory = existsSync(directory) ? realpathSync(directory) : directory;
  const relative = path.relative(repositoryRoot, path.join(realDirectory, file));
  if (relative === "" || relative.split(path.sep)[0] === ".." || path.isAbsolute(relative)) {
    cbtFail(
      context,
      `the test file ${path.join(directory, file)} is outside the repository ${repositoryRoot}`,
    );
  }
  return relative.split(path.sep).join("/");
}
