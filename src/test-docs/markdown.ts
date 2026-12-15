export interface MarkdownTable {
  // 表の直前の H2（番号を除いた見出し）。H2 の前にある表は空文字。
  section: string;
  // 表の直前の H3（番号を除いた見出し）。その H2 の中で H3 の前にある表は空文字。
  subsection: string;
  header: string[];
  rows: string[][];
  // 見出し行と各行の行番号（1 始まり）。直す場所を示すために使う。
  line: number;
  rowLines: number[];
}

const HEADING = /^(#{1,4})\s+(.*)$/;
const SEPARATOR_CELL = /^:?-{3,}:?$/;

export function stripHeadingNumber(text: string): string {
  return text.replace(/^(\d+\.)+\s*/, "").trim();
}

// 表の行をセルに分ける。`\|` はセルの区切りとみなさない。
export function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells: string[] = [];
  let current = "";
  for (let index = 0; index < trimmed.length; index += 1) {
    const char = trimmed[index];
    if (char === "\\" && trimmed[index + 1] === "|") {
      current += "\\|";
      index += 1;
    } else if (char === "|") {
      cells.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current);
  // セルは Markdown のまま返す（概要へ写すとき元の記法を保つため）。
  return cells.map((cell) => cell.trim());
}

// コードブロックの行を空にする。行数は変えない（行番号を保つため）。
export function withoutFencedCode(lines: string[]): string[] {
  let inFence = false;
  return lines.map((line) => {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      return "";
    }
    return inFence ? "" : line;
  });
}

export function parseTables(content: string): MarkdownTable[] {
  const lines = withoutFencedCode(content.split(/\r?\n/));
  const tables: MarkdownTable[] = [];
  let section = "";
  let subsection = "";
  for (let index = 0; index < lines.length; index += 1) {
    const heading = HEADING.exec(lines[index]);
    if (heading && heading[1] === "##") {
      section = stripHeadingNumber(heading[2]);
      subsection = "";
    }
    if (heading && heading[1] === "###") subsection = stripHeadingNumber(heading[2]);
    const next = lines[index + 1];
    if (!lines[index].trim().startsWith("|") || next === undefined) continue;
    const separator = splitTableRow(next);
    if (!separator.every((cell) => SEPARATOR_CELL.test(cell))) continue;
    const header = splitTableRow(lines[index]);
    const line = index + 1;
    const rows: string[][] = [];
    const rowLines: number[] = [];
    index += 2;
    while (index < lines.length && lines[index].trim().startsWith("|")) {
      rows.push(splitTableRow(lines[index]));
      rowLines.push(index + 1);
      index += 1;
    }
    index -= 1;
    tables.push({ section, subsection, header, rows, line, rowLines });
  }
  return tables;
}

export interface MarkdownHeading {
  level: number;
  text: string;
  // 行番号（1 始まり）。
  line: number;
}

export function parseHeadings(content: string): MarkdownHeading[] {
  return withoutFencedCode(content.split(/\r?\n/)).flatMap((line, index) => {
    const match = HEADING.exec(line);
    return match
      ? [{ level: match[1].length, text: stripHeadingNumber(match[2]), line: index + 1 }]
      : [];
  });
}

// H2 の本文（見出しの次の行から次の H2 の前まで）を返す。見出しは番号を除き、`title` で始まるものを選ぶ。
export function extractSection(content: string, title: string): string | null {
  const lines = content.split(/\r?\n/);
  const masked = withoutFencedCode(lines);
  let start = -1;
  for (let index = 0; index < masked.length; index += 1) {
    const match = HEADING.exec(masked[index]);
    if (!match || match[1] !== "##") continue;
    if (start >= 0) return lines.slice(start, index).join("\n").trim();
    if (stripHeadingNumber(match[2]).startsWith(title)) start = index + 1;
  }
  return start >= 0 ? lines.slice(start).join("\n").trim() : null;
}

export function codeSpans(text: string): string[] {
  return [...text.matchAll(/`([^`]+)`/g)].map((match) => match[1].trim());
}

// `[[id|表示名]]` と `[[id]]` の id を返す。
export function wikilinkIds(text: string): string[] {
  return [...text.matchAll(/\[\[([^\]|\\]+)(?:\\?\|[^\]]*)?\]\]/g)].map((match) => match[1].trim());
}
