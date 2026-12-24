import {
  errorSummary,
  escapeMarkdownTableCell,
  stripTerminalControlSequences,
} from "../shared/text.js";

const MAX_DASHBOARD_CELL_LENGTH = 200;

export function dashboardTableRow(cells: readonly string[]): string {
  return `| ${cells.join(" | ")} |`;
}

// dashboard の表へは event や subprocess 由来の文字列も入る。表へ埋める直前に
// ターミナル制御シーケンスと改行類を除き、列区切りをエスケープして長さを制限する。
export function sanitizeDashboardCell(text: string): string {
  const singleLine = stripTerminalControlSequences(text)
    .replace(/[\t\r\n]+/g, " ")
    .replace(/ +/g, " ")
    .trim();
  const truncated =
    singleLine.length <= MAX_DASHBOARD_CELL_LENGTH
      ? singleLine
      : `${singleLine.slice(0, MAX_DASHBOARD_CELL_LENGTH)}…`;
  return escapeMarkdownTableCell(truncated);
}

/** First line of an error as inline code, without the path of the checkout. */
export function dashboardErrorText(error: unknown, rootDir?: string): string {
  const message = errorSummary(error);
  const text = rootDir ? message.replaceAll(`${rootDir}/`, "") : message;
  return `\`${sanitizeDashboardCell(text).replace(/`/gu, "'")}\``;
}
