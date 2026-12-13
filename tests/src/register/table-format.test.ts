import { describe, expect, it } from "vitest";
import * as prettier from "prettier";
import { replaceTicketSections } from "../../../src/register/section.js";
import { formatMarkdownTables } from "../../../src/register/table-format.js";
import { noticeBatchItem, type Notice } from "../../../src/notice/notice.js";

const TICKET = "# 題\n\n## 1. 完了条件\n\n- x\n\n## 2. 作業内容\n\n_TODO_\n\n## 3. 関連\n\n- y\n";

async function isPrettierClean(text: string): Promise<boolean> {
  return prettier.check(text, { parser: "markdown" });
}

describe("formatMarkdownTables", () => {
  it("日本語を含む表を prettier と同じ列幅へそろえる", async () => {
    const table = [
      "| No  | 作業 | 担当 | 状態 | メモ |",
      "| --- | ---- | ---- | ---- | ---- |",
      "| 1 | 設定を確認する（全角） | - | open | - |",
      "| 2 | b | DEV | done | メモ |",
    ].join("\n");
    const formatted = formatMarkdownTables(table);
    expect(await isPrettierClean(`${formatted}\n`)).toBe(true);
  });

  it("コードブロックの中の表と表でない行は変えない", () => {
    const text = "```text\n| a | b |\n| --- | --- |\n| 1 | 2 |\n```\n\n本文 | 区切り\n";
    expect(formatMarkdownTables(text)).toBe(text);
  });
});

describe("replaceTicketSections の表", () => {
  it("表を含む章を書いた個票が prettier の検査を通る", async () => {
    const body = ["| No | 作業 |", "| --- | --- |", "| 1 | 日本語の作業 |", ""].join("\n");
    const { content } = replaceTicketSections(TICKET, [{ name: "作業内容", content: body }]);
    expect(await isPrettierClean(content)).toBe(true);
  });

  it("notice の起票項目の作業内容の表が prettier の検査を通る", async () => {
    const notice = {
      id: "sample",
      title: "t",
      summary: "s",
      steps: ["短い", "日本語を含む少し長い手順 `code` | 区切り"],
      verification: ["確認する"],
      todo: { title: "todo", done_criteria: ["完了する"] },
    } as unknown as Notice;
    const item = noticeBatchItem(
      notice,
      {
        projectId: "prj-x",
        project: { base_path: "docs/ja/projects/prj-x" },
      } as unknown as Parameters<typeof noticeBatchItem>[1],
      "0.17.0",
    );
    const sections = item.sections as Record<string, string>;
    const { content } = replaceTicketSections(TICKET, [
      { name: "作業内容", content: sections["作業内容"] as string },
    ]);
    expect(await isPrettierClean(content)).toBe(true);
  });
});
