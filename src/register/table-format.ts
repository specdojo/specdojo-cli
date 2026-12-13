import { displayWidth, padEndDisplay } from "../shared/text.js";
import { isSeparatorRow, splitTableRow } from "./work-table.js";

// prettier の表の整形（列ごとに最も広いセルへ表示幅をそろえる）。個票の表の編集と、
// 個票へ書く章の本文の両方で使う。

function alignmentOf(separatorCell: string): "left" | "right" | "center" | "none" {
  const left = separatorCell.startsWith(":");
  const right = separatorCell.endsWith(":");
  if (left && right) return "center";
  if (right) return "right";
  return left ? "left" : "none";
}

function padCell(text: string, width: number, align: ReturnType<typeof alignmentOf>): string {
  const space = width - displayWidth(text);
  if (space <= 0) return text;
  if (align === "right") return " ".repeat(space) + text;
  if (align === "center") {
    const leftSpace = Math.floor(space / 2);
    return " ".repeat(leftSpace) + text + " ".repeat(space - leftSpace);
  }
  return padEndDisplay(text, width);
}

/** 列ごとに最も広いセルへ表示幅をそろえる（区切り行は最小 3）。 */
export function formatTable(header: string[], separator: string[], rows: string[][]): string[] {
  const aligns = header.map((_, index) => alignmentOf(separator[index] ?? "---"));
  const widths = header.map((cell, index) =>
    Math.max(3, displayWidth(cell), ...rows.map((row) => displayWidth(row[index] ?? ""))),
  );
  const render = (cells: string[]) =>
    `| ${header.map((_, index) => padCell(cells[index] ?? "", widths[index] ?? 3, aligns[index] ?? "none")).join(" | ")} |`;
  const separatorLine = `| ${aligns
    .map((align, index) => {
      const width = widths[index] ?? 3;
      if (align === "center") return `:${"-".repeat(width - 2)}:`;
      if (align === "left") return `:${"-".repeat(width - 1)}`;
      if (align === "right") return `${"-".repeat(width - 1)}:`;
      return "-".repeat(width);
    })
    .join(" | ")} |`;
  return [render(header), separatorLine, ...rows.map(render)];
}

const FENCE_RE = /^\s*(```|~~~)/;

function isTableLine(line: string): boolean {
  return /^\s*\|.*\|\s*$/.test(line);
}

/**
 * 本文中の Markdown の表（見出し行と区切り行を持つもの）を prettier と同じ列幅へそろえる。
 * コードブロックの中と、表でない行は変えない。
 */
export function formatMarkdownTables(text: string): string {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  const out: string[] = [];
  let inFence = false;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] as string;
    if (FENCE_RE.test(line)) inFence = !inFence;
    if (inFence || !isTableLine(line)) {
      out.push(line);
      continue;
    }
    let end = i;
    while (end < lines.length && isTableLine(lines[end] as string)) end += 1;
    const block = lines.slice(i, end);
    const header = splitTableRow(block[0] as string);
    const separator = block[1] === undefined ? undefined : splitTableRow(block[1]);
    if (!separator || !isSeparatorRow(separator) || separator.length !== header.length) {
      out.push(...block);
    } else {
      const rows = block.slice(2).map((row) => {
        const cells = splitTableRow(row);
        return header.map((_, index) => cells[index] ?? "");
      });
      out.push(...formatTable(header, separator, rows));
    }
    i = end - 1;
  }
  return out.join(eol);
}
