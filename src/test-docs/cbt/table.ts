import { readSpecdojoNamespace } from "../../shared/frontmatter-namespace.js";
import {
  codeSpans,
  parseHeadings,
  parseTables,
  withoutFencedCode,
  type MarkdownTable,
} from "../markdown.js";
import {
  firstByLabel,
  labelsOf,
  type TestDocsLabel,
  type TestDocsTranslator,
} from "../messages/index.js";
import { cbtFail } from "./errors.js";
import type { SourceLocation, TestPlacement } from "./types.js";

// 人が書く表は、設定の言語によらず、どの言語の節・列の名前でも読む。誤りの文では設定の言語の名前を示す。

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

export interface SectionRow<Column extends TestDocsLabel> {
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

function sectionRange(
  content: string,
  path: string,
  section: TestDocsLabel,
  t: TestDocsTranslator,
): SectionRange {
  const headings = parseHeadings(content).filter((heading) => heading.level === 2);
  const matches =
    firstByLabel(section, (label) => {
      const named = headings.filter((heading) => heading.text === label);
      return named.length > 0 ? named : undefined;
    }) ?? [];
  if (matches.length === 0) cbtFail(path, `has no H2 section ${t(section)}`);
  if (matches.length > 1) {
    cbtFail(`${path}:${matches[1].line}`, `H2 section ${t(section)} appears more than once`);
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

export function readTableRows<Column extends TestDocsLabel>(
  table: MarkdownTable,
  path: string,
  columns: readonly Column[],
  t: TestDocsTranslator,
): SectionRow<Column>[] {
  const header = table.header.map(nameKey);
  const located = columns.map((column) => {
    const key: TestDocsLabel = column;
    const name = t(key);
    const label = labelsOf(key).find((candidate) => header.includes(candidate));
    if (label === undefined) cbtFail(`${path}:${table.line}`, `table has no ${name} column`);
    if (header.filter((entry) => entry === label).length > 1) {
      cbtFail(`${path}:${table.line}`, `table has more than one ${name} column`);
    }
    return { column, name, index: header.indexOf(label) };
  });
  if (table.rows.length === 0) cbtFail(`${path}:${table.line}`, "table has no rows");
  return table.rows.map((row, index) => {
    const at = { path, line: table.rowLines[index] };
    if (row.length !== header.length) {
      cbtFail(locationText(at), `row has ${row.length} cells but the header has ${header.length}`);
    }
    const entries = located.map(({ column, name, index: position }) => {
      const cell = row[position];
      if (cell.length === 0) cbtFail(locationText(at), `${name} is empty`);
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
export function readSectionRows<Column extends TestDocsLabel>(
  content: string,
  path: string,
  section: TestDocsLabel,
  columns: readonly Column[],
  options: { bySubsection: boolean; t: TestDocsTranslator },
): SectionRow<Column>[] {
  const { t } = options;
  const range = sectionRange(content, path, section, t);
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
  if (tables.length === 0) cbtFail(`${path}:${range.start}`, `section ${t(section)} has no table`);
  return tables.flatMap((table) => {
    if (options.bySubsection && table.subsection.length === 0) {
      cbtFail(`${path}:${table.line}`, `table in ${t(section)} must be under an H3 section`);
    }
    return readTableRows(table, path, columns, t);
  });
}

export function readPlacement(span: string, context: string, t: TestDocsTranslator): TestPlacement {
  if (/^(?:\/|[A-Za-z]:|~)|\\|[*?{}]|\s|(?:^|\/)\.\.(?:\/|$)/.test(span)) {
    cbtFail(
      context,
      `${t("column.testLocation")} must be one relative file or directory (got ${span})`,
    );
  }
  const path = span.replace(/^\.\//, "");
  return { path, kind: path.endsWith("/") ? "directory" : "path" };
}

// 「テストの置き場」のセルのコードスパンを、数を確かめて返す。
export function placementSpans(
  cell: string,
  context: string,
  max: number,
  t: TestDocsTranslator,
): string[] {
  const spans = codeSpans(cell);
  if (spans.length === 0 || spans.length > max) {
    const expected = max === 1 ? "one code span" : `1 to ${max} code spans`;
    cbtFail(context, `${t("column.testLocation")} must have ${expected} (got ${spans.length})`);
  }
  return spans;
}
