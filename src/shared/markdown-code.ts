// 引用（`>`）とリストの記号。フェンスはこれらの中にも書かれるため、行頭から読み飛ばす。
const CONTAINER_PREFIX = String.raw`[ \t]*(?:(?:>|(?:[-*+]|\d+[.)])[ \t])[ \t]*)*`;
const FENCE_OPENING_RE = new RegExp(`^(${CONTAINER_PREFIX})(\`{3,}|~{3,})(.*)$`);
const FENCE_CLOSING_RE = /^([ \t>]*)(`{3,}|~{3,})[ \t]*$/;

const BLANK_LINE_RE = /^[ \t>]*$/;
const HEADING_RE = /^[ \t>]*#{1,6}(?:[ \t]|$)/;
const LIST_ITEM_RE = /^[ \t>]*(?:[-*+]|\d+[.)])[ \t]/;
const TABLE_ROW_RE = /^[ \t>]*\|/;

/**
 * Markdown からインラインコードとフェンスコードを除く。記法の説明として書かれた目印を
 * 本文の目印と区別するために使う。改行は残すので、行番号は元の本文と一致する。
 * `keepInlineCode` を渡すと、インラインコードを除く代わりに、その戻り値を残す（改行は変えないこと）。
 */
export function stripMarkdownCode(
  markdown: string,
  keepInlineCode: (code: string) => string = (code) => code.replace(/[^\n]/g, ""),
): string {
  return inlineBlocks(blankFencedCode(markdown.split("\n")))
    .map((block) => stripInlineCode(block, keepInlineCode))
    .join("");
}

function blankFencedCode(lines: readonly string[]): string[] {
  let fence: { marker: string; length: number; indent: number } | undefined;
  return lines.map((lineWithCr) => {
    const line = lineWithCr.replace(/\r$/, "");
    if (fence) {
      const closing = line.match(FENCE_CLOSING_RE);
      if (
        closing &&
        closing[2][0] === fence.marker &&
        closing[2].length >= fence.length &&
        closing[1].length <= fence.indent + 3
      ) {
        fence = undefined;
      }
      return "";
    }
    const opening = line.match(FENCE_OPENING_RE);
    if (opening && !(opening[2][0] === "`" && opening[3].includes("`"))) {
      fence = { marker: opening[2][0], length: opening[2].length, indent: opening[1].length };
      return "";
    }
    return lineWithCr;
  });
}

// インラインコードは段落・リスト項目・見出し・表のセルをまたがない。閉じていないバッククォートが
// 後ろのブロックのバッククォートと対になり、間の本文まで除かれるのを防ぐため、ブロックごとに分ける。
// 分けた断片をつなげると元の文字列に戻る。
function inlineBlocks(lines: readonly string[]): string[] {
  const blocks: string[] = [];
  let startsBlock = true;
  lines.forEach((rawLine, index) => {
    const text = index < lines.length - 1 ? `${rawLine}\n` : rawLine;
    const line = rawLine.replace(/\r$/, "");
    if (TABLE_ROW_RE.test(line)) {
      // `\|` はセル内の文字であり、列の区切りではない。
      blocks.push(...text.split(/(?<!\\)(?=\|)/));
      startsBlock = true;
      return;
    }
    const standalone = BLANK_LINE_RE.test(line) || HEADING_RE.test(line);
    if (startsBlock || standalone || LIST_ITEM_RE.test(line)) blocks.push(text);
    else blocks[blocks.length - 1] += text;
    startsBlock = standalone;
  });
  return blocks;
}

function stripInlineCode(block: string, keepInlineCode: (code: string) => string): string {
  let result = "";
  for (let cursor = 0; cursor < block.length;) {
    if (block[cursor] !== "`" || isEscaped(block, cursor)) {
      result += block[cursor];
      cursor++;
      continue;
    }
    const runStart = cursor;
    while (block[cursor] === "`") cursor++;
    const length = cursor - runStart;
    const closing = findClosingBacktickRun(block, cursor, length);
    if (closing === -1) {
      result += block.slice(runStart, cursor);
      continue;
    }
    result += keepInlineCode(block.slice(cursor, closing));
    cursor = closing + length;
  }
  return result;
}

function isEscaped(text: string, index: number): boolean {
  let backslashes = 0;
  for (let cursor = index - 1; text[cursor] === "\\"; cursor--) backslashes++;
  return backslashes % 2 === 1;
}

// コードの中ではバックスラッシュがエスケープにならないため、閉じる側では見ない。
function findClosingBacktickRun(block: string, start: number, length: number): number {
  for (let cursor = start; cursor < block.length;) {
    if (block[cursor] !== "`") {
      cursor++;
      continue;
    }
    const runStart = cursor;
    while (block[cursor] === "`") cursor++;
    if (cursor - runStart === length) return runStart;
  }
  return -1;
}
