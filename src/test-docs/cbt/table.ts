import { readSpecdojoNamespace } from "../../shared/frontmatter-namespace.js";
import {
  codeSpans,
  parseHeadings,
  parseTables,
  withoutFencedCode,
  type MarkdownTable,
} from "../markdown.js";
import { cbtFail } from "./errors.js";
import type { SourceLocation, TestPlacement } from "./types.js";

export function locationText(at: SourceLocation): string {
  return `${at.path}:${at.line}`;
}

// 契約名と最上位の `describe` を比べる形。バッククォートを外し、空白を 1 つにそろえる。
// それ以外の揺れは吸収しない。
export function nameKey(text: string): string {
  return text.replace(/\\\|/g, "|").replace(/`/g, "").replace(/\s+/g, " ").trim();
}

export function readDocumentId(content: string, path: string): string {
  const { id } = readSpecdojoNamespace(content);
  if (typeof id !== "string" || id.trim().length === 0) {
    cbtFail(`${path}: specdojo.id`, "is required in the frontmatter");
  }
  return id;
}

export interface SectionRow<Column extends string> {
  // 表の直前の H3。
  subsection: string;
  cells: Record<Column, string>;
  at: SourceLocation;
}

// 見出しの行と、次の H2 の行（なければ末尾の次）。1 始まり。
interface SectionRange {
  start: number;
  end: number;
}

function sectionRange(content: string, path: string, section: string): SectionRange {
  const headings = parseHeadings(content).filter((heading) => heading.level === 2);
  const matches = headings.filter((heading) => heading.text === section);
  if (matches.length === 0) cbtFail(path, `has no H2 section ${section}`);
  if (matches.length > 1) {
    cbtFail(`${path}:${matches[1].line}`, `H2 section ${section} appears more than once`);
  }
  const start = matches[0].line;
  const next = headings.find((heading) => heading.line > start);
  return { start, end: next?.line ?? content.split(/\r?\n/).length + 1 };
}

// 空行や区切り行の誤りで表から外れた行を、読み飛ばさずに止める。
function rejectStrayRows(
  content: string,
  path: string,
  range: SectionRange,
  tables: readonly MarkdownTable[],
): void {
  const covered = new Set(
    tables.flatMap((table) => [table.line, table.line + 1, ...table.rowLines]),
  );
  withoutFencedCode(content.split(/\r?\n/)).forEach((line, index) => {
    const number = index + 1;
    if (number <= range.start || number >= range.end || covered.has(number)) return;
    if (line.trim().startsWith("|")) {
      cbtFail(`${path}:${number}`, "table row is not part of a table (check the header separator)");
    }
  });
}

export function readTableRows<Column extends string>(
  table: MarkdownTable,
  path: string,
  columns: readonly Column[],
): SectionRow<Column>[] {
  const header = table.header.map(nameKey);
  for (const column of columns) {
    const count = header.filter((label) => label === column).length;
    if (count === 0) cbtFail(`${path}:${table.line}`, `table has no ${column} column`);
    if (count > 1) cbtFail(`${path}:${table.line}`, `table has more than one ${column} column`);
  }
  if (table.rows.length === 0) cbtFail(`${path}:${table.line}`, "table has no rows");
  return table.rows.map((row, index) => {
    const at = { path, line: table.rowLines[index] };
    if (row.length !== header.length) {
      cbtFail(locationText(at), `row has ${row.length} cells but the header has ${header.length}`);
    }
    const entries = columns.map((column) => {
      const cell = row[header.indexOf(column)];
      if (cell.length === 0) cbtFail(locationText(at), `${column} is empty`);
      return [column, cell];
    });
    return {
      subsection: table.subsection,
      cells: Object.fromEntries(entries) as Record<Column, string>,
      at,
    };
  });
}

// H2 の節にある表を、見出しの名前で列を探して読む。列の位置には頼らない。
// 節・表・列がない、セルの数が合わないときは、直す行を示して止める。
export function readSectionRows<Column extends string>(
  content: string,
  path: string,
  section: string,
  columns: readonly Column[],
  options: { bySubsection: boolean },
): SectionRow<Column>[] {
  const range = sectionRange(content, path, section);
  const tables = parseTables(content).filter(
    (table) => table.line > range.start && table.line < range.end,
  );
  rejectStrayRows(content, path, range, tables);
  if (options.bySubsection) {
    for (const heading of parseHeadings(content)) {
      if (heading.level !== 3 || heading.line < range.start || heading.line >= range.end) continue;
      if (!tables.some((table) => table.subsection === heading.text)) {
        cbtFail(`${path}:${heading.line}`, `H3 section ${heading.text} has no table`);
      }
    }
  }
  if (tables.length === 0) cbtFail(`${path}:${range.start}`, `section ${section} has no table`);
  return tables.flatMap((table) => {
    if (options.bySubsection && table.subsection.length === 0) {
      cbtFail(`${path}:${table.line}`, `table in ${section} must be under an H3 section`);
    }
    return readTableRows(table, path, columns);
  });
}

export function readPlacement(span: string, context: string): TestPlacement {
  if (/^(?:\/|[A-Za-z]:|~)|\\|[*?{}]|\s|(?:^|\/)\.\.(?:\/|$)/.test(span)) {
    cbtFail(context, `テストの置き場 must be one relative file or directory (got ${span})`);
  }
  const path = span.replace(/^\.\//, "");
  return { path, kind: path.endsWith("/") ? "directory" : "path" };
}

// 「テストの置き場」のセルのコードスパンを、数を確かめて返す。
export function placementSpans(cell: string, context: string, max: number): string[] {
  const spans = codeSpans(cell);
  if (spans.length === 0 || spans.length > max) {
    const expected = max === 1 ? "one code span" : `1 to ${max} code spans`;
    cbtFail(context, `テストの置き場 must have ${expected} (got ${spans.length})`);
  }
  return spans;
}
