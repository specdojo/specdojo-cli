import { stripMarkdownCode } from "../shared/markdown-code.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { registerTranslator } from "./messages/index.js";
import {
  TICKET_HEADING,
  WORK_TABLE_NOTE_HEADERS,
  WORK_TABLE_STATE_HEADERS,
  ticketHeadingRegex,
} from "./ticket-headings.js";

// 個票の「作業内容」の表が実績に合っているかを検査する。close の前に、未着手のまま
// 理由のない行や `_TODO_` の残った行を見つけ、完了を止める理由として返す。
const WORK_TABLE_HEADING_RE = ticketHeadingRegex(TICKET_HEADING.workItems);
const PLACEHOLDER_CELLS = new Set(["", "-", "_TODO_"]);
const DONE_STATE = "done";

export function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  // `\|` はセル内の文字であり、列の区切りではない。
  return trimmed.split(/(?<!\\)\|/).map((cell) => cell.trim());
}

// インラインコードの `_TODO_` は記法の説明であり、未記入の目印ではない。
function hasTodoMarker(cell: string): boolean {
  return stripMarkdownCode(cell).includes("_TODO_");
}

export function isSeparatorRow(cells: string[]): boolean {
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

export type WorkTableLocation = {
  /** 表の先頭行（見出し行）の、本文全体での行番号（0 始まり）。 */
  start: number;
  /** 表の末尾の次の行番号。 */
  end: number;
  lines: string[];
  eol: string;
  allLines: string[];
};

// 「作業内容」章の最初の表を、本文全体の行番号つきで探す。表が無ければ undefined。
export function locateWorkTable(content: string): WorkTableLocation | undefined {
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  const allLines = content.split(/\r?\n/);
  // frontmatter の中は章の見出しとして読まない。
  let offset = 0;
  if (allLines[0] === "---") {
    const close = allLines.findIndex((line, index) => index > 0 && line === "---");
    if (close > 0) offset = close + 1;
  }
  const heading = allLines.findIndex(
    (line, index) => index >= offset && WORK_TABLE_HEADING_RE.test(line),
  );
  if (heading < 0) return undefined;
  let sectionEnd = allLines.length;
  for (let index = heading + 1; index < allLines.length; index++) {
    if (/^##\s+/.test(allLines[index] ?? "")) {
      sectionEnd = index;
      break;
    }
  }
  const sectionLines = allLines.slice(heading + 1, sectionEnd);
  const startRel = sectionLines.findIndex((line) => line.trim().startsWith("|"));
  if (startRel < 0) return undefined;
  const endRel = sectionLines.slice(startRel).findIndex((line) => !line.trim().startsWith("|"));
  const start = heading + 1 + startRel;
  const end = endRel < 0 ? sectionEnd : start + endRel;
  return { start, end, lines: allLines.slice(start, end), eol, allLines };
}

function workTableLines(content: string): string[] {
  return locateWorkTable(content)?.lines ?? [];
}

// 状態が done でない行は、メモに残した理由があれば通す。理由のない行と、どの列であれ
// `_TODO_` の目印が残る行を問題として返す。表や状態の列がない個票は検査の対象外とする。
export function registerWorkTableIssues(content: string, locale?: OutputLocale): string[] {
  const t = registerTranslator(locale);
  const [header, separator, ...rows] = workTableLines(content).map(splitTableRow);
  if (!header || !separator || !isSeparatorRow(separator)) return [];
  const stateIndex = header.findIndex((cell) => WORK_TABLE_STATE_HEADERS.includes(cell));
  if (stateIndex < 0) return [];
  const noteIndex = header.findIndex((cell) => WORK_TABLE_NOTE_HEADERS.includes(cell));
  const numberIndex = header.indexOf("No");
  return rows.flatMap((cells, index) => {
    const label = `row ${numberIndex >= 0 && cells[numberIndex] ? cells[numberIndex] : index + 1}`;
    if (cells.some(hasTodoMarker)) {
      return [`${label} still contains _TODO_`];
    }
    const state = cells[stateIndex] ?? "";
    if (state === DONE_STATE) return [];
    const note = noteIndex >= 0 ? (cells[noteIndex] ?? "") : "";
    if (!PLACEHOLDER_CELLS.has(note)) return [];
    return [t("work.noReason", { row: label, state: state || "-" })];
  });
}

export function registerWorkTableIssueMessage(
  id: string,
  issues: readonly string[],
  locale?: OutputLocale,
): string {
  return registerTranslator(locale)("work.mismatch", { id, issues: issues.join("; ") });
}
