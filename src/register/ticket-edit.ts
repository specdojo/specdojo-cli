import type { OutputLocale } from "../shared/output-locale.js";
import { registerTranslator } from "./messages/index.js";
import { replaceTicketSection } from "./section.js";
import { formatTable } from "./table-format.js";
import {
  WORK_TABLE_NOTE_HEADERS,
  WORK_TABLE_NO_HEADERS,
  WORK_TABLE_OWNER_HEADERS,
  WORK_TABLE_STATE_HEADERS,
  WORK_TABLE_TITLE_HEADERS,
} from "./ticket-headings.js";
import { isSeparatorRow, locateWorkTable, splitTableRow } from "./work-table.js";
import { stripMarkdownCode } from "../shared/markdown-code.js";

// 個票の「作業内容」の表の行の更新・追加と、章の本文への追記。列は見出しの名前で探す。

export type WorkColumns = { title?: string; owner?: string; status?: string; memo?: string };
export type WorkRowUpdate = WorkColumns & { no: string };
export type WorkEdit = { rows: WorkRowUpdate[]; adds: WorkColumns[] };
export type SectionAppend = { name: string; content: string };
export type TicketEdits = { work?: WorkEdit; appends?: readonly SectionAppend[] };

const COLUMN_KEYS = ["title", "owner", "status", "memo"] as const;

function cleanCell(key: string, value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const text = value.trim();
  if (text === "") throw new Error(`${key} must not be empty`);
  if (/[\r\n]/.test(text)) throw new Error(`${key} must be a single line`);
  // セルの中の `|` は列の区切りと区別するためエスケープする。
  return text.replace(/(?<!\\)\|/g, "\\|");
}

/** 単体指定のオプション（`--work-row` など）から表の編集を組み立てる。指定がなければ undefined。 */
export function workEditFromOptions(opts: Record<string, unknown>): WorkEdit | undefined {
  const row = opts.workRow as string | string[] | undefined;
  const add = opts.workAdd as string | undefined;
  const columns: WorkColumns = {
    ...(opts.workTitle !== undefined ? { title: opts.workTitle as string } : {}),
    ...(opts.workOwner !== undefined ? { owner: opts.workOwner as string } : {}),
    ...(opts.workStatus !== undefined ? { status: opts.workStatus as string } : {}),
    ...(opts.workMemo !== undefined ? { memo: opts.workMemo as string } : {}),
  };
  const hasColumns = Object.keys(columns).length > 0;
  if (row === undefined && add === undefined) {
    if (hasColumns) {
      throw new Error(
        "--work-title, --work-owner, --work-status and --work-memo require --work-row or --work-add",
      );
    }
    return undefined;
  }
  if (row !== undefined && add !== undefined) {
    throw new Error("--work-row and --work-add cannot be specified together");
  }
  if (row !== undefined) {
    const numbers = (Array.isArray(row) ? row : [row]).flatMap((value) => value.split(","));
    return validateWorkEdit({ rows: numbers.map((no) => ({ no, ...columns })), adds: [] });
  }
  if (columns.title !== undefined) {
    throw new Error(
      "--work-title cannot be used with --work-add (the title is the --work-add value)",
    );
  }
  return validateWorkEdit({ rows: [], adds: [{ ...columns, title: add }] });
}

/** 編集の指定を検査し、セルに書ける形（単一行・`|` のエスケープ）へ整える。 */
export function validateWorkEdit(edit: WorkEdit): WorkEdit {
  if (edit.rows.length > 0 && edit.adds.length > 0) {
    throw new Error("Updating work rows and adding work rows cannot be specified together");
  }
  const seen = new Set<string>();
  const rows = edit.rows.map((row) => {
    const no = row.no.trim();
    if (no === "") throw new Error("--work-row must not be empty");
    if (seen.has(no)) throw new Error(`Work row ${no} is specified more than once`);
    seen.add(no);
    const cleaned: WorkRowUpdate = { no };
    for (const key of COLUMN_KEYS) {
      const value = cleanCell(`work ${key}`, row[key]);
      if (value !== undefined) cleaned[key] = value;
    }
    if (COLUMN_KEYS.every((key) => cleaned[key] === undefined)) {
      throw new Error(
        `Work row ${no} needs at least one of --work-title, --work-owner, --work-status, --work-memo`,
      );
    }
    return cleaned;
  });
  const adds = edit.adds.map((add) => {
    const cleaned: WorkColumns = {};
    for (const key of COLUMN_KEYS) {
      const value = cleanCell(`work ${key}`, add[key]);
      if (value !== undefined) cleaned[key] = value;
    }
    if (cleaned.title === undefined) throw new Error("--work-add needs a title");
    return cleaned;
  });
  return { rows, adds };
}

function columnIndex(header: string[], names: readonly string[]): number {
  return header.findIndex((cell) => names.includes(cell));
}

function normalizeLine(line: string): string {
  return line.replace(/\s+/g, " ").trim();
}

export type TicketEditResult = {
  content: string;
  /** 記帳に残す、変えた行・節の説明。 */
  changes: string[];
  /** 本文が変わった章の名前。commit の題名に使う。 */
  sections: string[];
  /** `--dry-run` で示す、変わった行の差分（`-`/`+` つき）。 */
  diff: string[];
};

const ROW_COLUMNS: { key: (typeof COLUMN_KEYS)[number]; names: readonly string[] }[] = [
  { key: "title", names: WORK_TABLE_TITLE_HEADERS },
  { key: "owner", names: WORK_TABLE_OWNER_HEADERS },
  { key: "status", names: WORK_TABLE_STATE_HEADERS },
  { key: "memo", names: WORK_TABLE_NOTE_HEADERS },
];

/** close の明示指定用。既存の done 行とメモを保ち、残る行だけを完了にする編集を作る。 */
export function completeWorkEdit(content: string): WorkEdit | undefined {
  const location = locateWorkTable(content);
  if (!location) return undefined;
  const [header, separator, ...rows] = location.lines.map(splitTableRow);
  if (!header || !separator || !isSeparatorRow(separator)) {
    throw new Error("Work table has no header and separator rows");
  }
  const noIndex = columnIndex(header, WORK_TABLE_NO_HEADERS);
  const stateIndex = columnIndex(header, WORK_TABLE_STATE_HEADERS);
  if (noIndex < 0 || stateIndex < 0) {
    throw new Error("--complete-work requires No and State columns in the work table");
  }
  // 全行の No を検査し、done 行と未完了行が同じ No で曖昧になる場合も書く前に止める。
  const seen = new Set<string>();
  for (const cells of rows) {
    const no = cells[noIndex] ?? "";
    if (cells.some((cell) => stripMarkdownCode(cell).includes("_TODO_"))) {
      throw new Error(`Work table row ${no} still contains _TODO_`);
    }
    if (!no || seen.has(no) || cells.length !== header.length) {
      throw new Error("--complete-work requires unique, non-empty row numbers and complete rows");
    }
    seen.add(no);
  }
  return {
    rows: rows
      .filter((cells) => cells[stateIndex] !== "done")
      .map((cells) => ({ no: cells[noIndex]!, status: "done" })),
    adds: [],
  };
}

/**
 * 「作業内容」の表の行を更新・追加する。指した行・列が無い、表が読めないときは何も書かずにエラーにする。
 */
export function applyWorkEdit(
  content: string,
  rawEdit: WorkEdit,
  locale?: OutputLocale,
): TicketEditResult {
  const sectionLabel = registerTranslator(locale)("work.section");
  const edit = validateWorkEdit(rawEdit);
  const location = locateWorkTable(content);
  if (!location) throw new Error(`Table in section "${sectionLabel}" not found in ticket`);
  const [header, separator, ...bodyRows] = location.lines.map(splitTableRow);
  if (!header || !separator || !isSeparatorRow(separator)) {
    throw new Error(`Table in section "${sectionLabel}" has no header and separator rows`);
  }
  const noIndex = columnIndex(header, WORK_TABLE_NO_HEADERS);
  const indexOf = (key: (typeof COLUMN_KEYS)[number]): number =>
    columnIndex(header, ROW_COLUMNS.find((column) => column.key === key)?.names ?? []);
  const columnLabel = (key: (typeof COLUMN_KEYS)[number]): string => header[indexOf(key)] ?? key;
  const rows = bodyRows.map((cells) => header.map((_, index) => cells[index] ?? ""));
  const changes: string[] = [];

  for (const update of edit.rows) {
    if (noIndex < 0) throw new Error(`Column "No" not found in the "${sectionLabel}" table`);
    const matches = rows.filter((cells) => cells[noIndex] === update.no);
    if (matches.length === 0) throw new Error(`Work row ${update.no} not found in the table`);
    if (matches.length > 1) throw new Error(`Work row ${update.no} is ambiguous in the table`);
    const target = matches[0] as string[];
    const changedColumns: string[] = [];
    for (const key of COLUMN_KEYS) {
      const value = update[key];
      if (value === undefined) continue;
      const index = indexOf(key);
      if (index < 0) {
        throw new Error(`Column for ${key} not found in the "${sectionLabel}" table`);
      }
      if (target[index] !== value) {
        target[index] = value;
        changedColumns.push(columnLabel(key));
      }
    }
    if (changedColumns.length > 0) {
      changes.push(`${sectionLabel} row ${update.no}: ${changedColumns.join(", ")}`);
    }
  }

  for (const add of edit.adds) {
    if (noIndex < 0) throw new Error(`Column "No" not found in the "${sectionLabel}" table`);
    const titleIndex = indexOf("title");
    if (titleIndex < 0)
      throw new Error(`Column for title not found in the "${sectionLabel}" table`);
    const numbers = rows.map((cells) => Number.parseInt(cells[noIndex] ?? "", 10));
    const next = Math.max(0, ...numbers.filter((value) => Number.isFinite(value))) + 1;
    const cells = header.map(() => "-");
    cells[noIndex] = String(next);
    const defaults = { status: "open", memo: "-" };
    for (const key of COLUMN_KEYS) {
      const value = add[key] ?? (key === "status" || key === "memo" ? defaults[key] : undefined);
      if (value === undefined) continue;
      const index = indexOf(key);
      if (index < 0) {
        if (add[key] !== undefined) {
          throw new Error(`Column for ${key} not found in the "${sectionLabel}" table`);
        }
        continue;
      }
      cells[index] = value;
    }
    rows.push(cells);
    changes.push(`${sectionLabel} row ${next} added`);
  }

  if (changes.length === 0) return { content, changes, sections: [], diff: [] };

  const formatted = formatTable(header, separator, rows);
  const before = location.lines;
  const diff: string[] = [];
  const oldNormalized = new Set(before.map(normalizeLine));
  const newNormalized = new Set(formatted.map(normalizeLine));
  for (const line of before)
    if (!newNormalized.has(normalizeLine(line))) diff.push(`- ${line.trim()}`);
  for (const line of formatted) if (!oldNormalized.has(normalizeLine(line))) diff.push(`+ ${line}`);
  const allLines = [
    ...location.allLines.slice(0, location.start),
    ...formatted,
    ...location.allLines.slice(location.end),
  ];
  return { content: allLines.join(location.eol), changes, sections: [sectionLabel], diff };
}

/** 章の本文を消さずに、末尾へ段落を足す。章が無ければエラーにする。 */
export function appendToTicketSection(
  content: string,
  name: string,
  text: string,
): { content: string; changed: boolean } {
  const addition = text.trim();
  if (addition === "") throw new Error(`Text to append to section "${name}" must not be empty`);
  const { beforeBody } = replaceTicketSection(content, name, "");
  const combined = beforeBody === "" ? addition : `${beforeBody}\n\n${addition}`;
  const result = replaceTicketSection(content, name, combined);
  return { content: result.content, changed: result.changed };
}

/** 表の編集、続けて節への追記を、指定順に適用する。 */
export function applyTicketEdits(
  content: string,
  edits: TicketEdits,
  locale?: OutputLocale,
): TicketEditResult {
  let current = content;
  const changes: string[] = [];
  const diff: string[] = [];
  const sections: string[] = [];
  if (edits.work) {
    const result = applyWorkEdit(current, edits.work, locale);
    current = result.content;
    changes.push(...result.changes);
    sections.push(...result.sections);
    diff.push(...result.diff);
  }
  for (const append of edits.appends ?? []) {
    const result = appendToTicketSection(current, append.name, append.content);
    current = result.content;
    if (result.changed) {
      changes.push(`${append.name} appended`);
      sections.push(append.name);
      diff.push(`+ (append to ${append.name}) ${append.content.trim().split(/\r?\n/)[0] ?? ""}`);
    }
  }
  return { content: current, changes, sections, diff };
}
