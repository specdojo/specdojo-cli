import { relative } from "node:path";
import { toPortablePath } from "../shared/artifact-path.js";
import { specdojoRootDir } from "../shared/specdojo-config.js";
import {
  errorSummary,
  escapeMarkdownTableCell,
  stripTerminalControlSequences,
} from "../shared/text.js";
import type { DashboardTranslator } from "./messages/index.js";

/** A record that exists but cannot be read or interpreted. */
export type UnreadableRecord = { path: string; error: unknown };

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

/** Whether the record does not exist yet, as opposed to one that exists but cannot be read. */
export function isMissingRecordError(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | undefined)?.code === "ENOENT";
}

export function dashboardRecordPath(path: string, rootDir?: string): string {
  return toPortablePath(relative(rootDir ?? specdojoRootDir(), path) || ".");
}

/** Names the records that could not be read, so that their absence does not look like "none". */
export function unreadableRecordLines(
  t: DashboardTranslator,
  records: readonly UnreadableRecord[],
  rootDir?: string,
): string[] {
  if (records.length === 0) return [];
  return [
    `- ${t("common.unreadableRecords", { count: records.length })}`,
    ...records.map(
      ({ path, error }) =>
        `  - \`${dashboardRecordPath(path, rootDir)}\`: ${dashboardErrorText(error, rootDir)}`,
    ),
  ];
}
