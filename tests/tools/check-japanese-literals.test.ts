import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  collectJapaneseLiterals,
  countByDirectory,
  findJapaneseLiterals,
  findReturnedLiterals,
} from "../../tools/check-japanese-literals.mjs";

const temporaryRoots: string[] = [];

afterEach(() => {
  while (temporaryRoots.length > 0) rmSync(temporaryRoots.pop()!, { recursive: true, force: true });
});

function repositoryWith(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "japanese-literals-"));
  temporaryRoots.push(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text, "utf8");
  }
  return root;
}

describe("Japanese literals in src", () => {
  it("does not return to the paths that already use message tables", () => {
    const returned = findReturnedLiterals(collectJapaneseLiterals());

    expect(returned).toEqual([]);
  });

  it("covers every file in src, including folders added later", () => {
    const repositoryRoot = repositoryWith({
      "src/specdojo.ts": 'export const a = "直下の文";\n',
      "src/added-later/view.ts": 'export const b = "新しいフォルダの文";\n',
    });

    const returned = findReturnedLiterals(collectJapaneseLiterals({ repositoryRoot }));

    expect(returned.map(({ filePath }) => filePath)).toEqual([
      "src/added-later/view.ts",
      "src/specdojo.ts",
    ]);
  });

  it("finds strings, templates, regular expressions, and full-width punctuation", () => {
    const source = [
      'const heading = "件数";',
      "const sentence = `${1}（${2}）`;",
      "const pattern = /^## 概要$/;",
      'type Day = "本日";',
    ].join("\n");

    const literals = findJapaneseLiterals(source, "src/example.ts");

    expect(literals.map(({ line, text }) => [line, text])).toEqual([
      [1, "件数"],
      [2, "（）"],
      [3, "/^## 概要$/"],
      [4, "本日"],
    ]);
  });

  it("ignores comments and English text", () => {
    const source = '// 日本語のコメント\nconst text = "Count…"; /* 件数 */\n';

    expect(findJapaneseLiterals(source, "src/example.ts")).toEqual([]);
  });

  it("exempts a declaration only when its comment states a reason", () => {
    const source = [
      "// i18n-exempt: agent instruction",
      'const prompt = ["計画を読む", "結果を書く"];',
      "// i18n-exempt:",
      'const heading = "件数";',
    ].join("\n");

    expect(findJapaneseLiterals(source, "src/example.ts").map(({ text }) => text)).toEqual([
      "件数",
    ]);
  });

  it("reports only migrated paths and skips message tables and exempt paths", () => {
    const repositoryRoot = repositoryWith({
      "src/done/view.ts": 'export const a = "戻った文";\n',
      "src/done/messages/ja.ts": 'export const ja = { a: "表の文" };\n',
      "src/later/view.ts": 'export const b = "まだ移していない文";\n',
      "src/prompts/plan.ts": 'export const c = "指示の文";\n',
    });

    const literals = collectJapaneseLiterals({
      repositoryRoot,
      exemptPaths: [{ path: "src/prompts", reason: "agent instruction" }],
    });

    expect(countByDirectory(literals)).toEqual([
      ["src/done", 1],
      ["src/later", 1],
    ]);
    expect(findReturnedLiterals(literals, ["src/done"])).toEqual([
      { filePath: "src/done/view.ts", line: 1, text: "戻った文" },
    ]);
  });
});
