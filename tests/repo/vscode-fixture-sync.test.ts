import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// 拡張は packages/docs-site や root の tests/ を読まず、fixture の写しを自分の test/ に持つ（PJR-G67A）。
// 写しが root の fixture からずれていないことをここで確かめる。
const root = path.resolve(import.meta.dirname, "..", "..");

// リポジトリを分けた後（specdojo-cli に拡張が無い形）は、拡張のディレクトリが無いので飛ばす。
const hasExtension = existsSync(path.join(root, "packages", "vscode-specdojo", "test", "fixtures"));

function read(...segments: string[]): string {
  return readFileSync(path.join(root, ...segments), "utf8");
}

describe.skipIf(!hasExtension)(
  "VS Code extension fixture copies (skipped when packages/vscode-specdojo is absent)",
  () => {
    it.each([["chat/renderer-parity.json"], ["doc-index/extension-read-keys.json"]])(
      "keeps %s identical to the root fixture",
      (relative) => {
        const parts = relative.split("/");
        const rootFixture = read("tests", "fixtures", ...parts);
        const extensionCopy = read("packages", "vscode-specdojo", "test", "fixtures", ...parts);

        expect(extensionCopy).toBe(rootFixture);
      },
    );
  },
);
