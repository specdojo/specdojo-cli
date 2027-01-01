import { stripMarkdownCode } from "../shared/markdown-code.js";
import type { StoredPendingDecision } from "../shared/grade-result.js";
import type { MarkdownDocument } from "./core.js";

// 本文に残る印を、判断待ち（決める人と決める時機が書いてある `_UNDECIDED_`・`_ASSUMPTION_`）と、
// 書き手が埋めるべき抜け（`_TODO_` と、どちらかが書かれていない印）に分ける。書き方の正本は
// document-metadata-standard の「文脈の目印」。

type DecisionMarker = StoredPendingDecision["marker"];

export type MarkerScan = {
  /** `_TODO_` が残る行（本文の 1 始まり）。 */
  todoLines: number[];
  /** 決める人か決める時機が書かれていない印。 */
  incomplete: StoredPendingDecision[];
  /** 決める人と決める時機が書いてある印。 */
  pending: StoredPendingDecision[];
};

type Entry = {
  marker: DecisionMarker;
  line: number;
  chapter: number;
  /** 印の対象を指す ID。表の行では先頭のセルの ID。 */
  subjectIds: string[];
  /** 判断待ちのとき、この印がまとめて扱う ID。 */
  coveredIds: string[];
  hasDecision: boolean;
};

type Block = { start: number; chapter: number; lines: string[]; header?: string[] };

const DECISION_MARKER_RE = /_(?:UNDECIDED|ASSUMPTION)_/g;
const LIST_ITEM_RE = /^([ \t]*)(?:[-*+]|\d+[.)])[ \t]/;
const TABLE_ROW_RE = /^[ \t]*\|/;
const TABLE_RULE_RE = /^[ \t]*\|[ \t:|-]+$/;

// コードの中の印とラベルは記法の説明なので、本文の印と同じ文字列に見えないよう置き換えて残す。
// 中の ID と役割の名前は、対象の照合と値の有無の判定に使う。
const CODE_MARKER: Record<DecisionMarker, string> = {
  _UNDECIDED_: "\uE000",
  _ASSUMPTION_: "\uE001",
};
const CODE_COLON = "\uE002";

// i18n-exempt: コードの中の全角のコロンも読み取る形で、画面にも文書にも出さない。
function maskCode(code: string): string {
  return code
    .replace(DECISION_MARKER_RE, (marker) => CODE_MARKER[marker as DecisionMarker])
    .replace(/_TODO_/g, "")
    .replace(/[:：]/g, CODE_COLON);
}

// i18n-exempt: 成果物に書かれた決める人のラベルを、どちらの言語でも読み取る形。
const DECIDER_LABEL_RE = /(?:決める人|\bdecided by)[ \t]*[:：][ \t]*([^、。;；,|\n（）()]*)/giu;
// i18n-exempt: 成果物に書かれた決める時機のラベルを、どちらの言語でも読み取る形。
const TIMING_LABEL_RE = /(?:決める時機|\bdecided when)[ \t]*[:：][ \t]*([^、。;；,|\n（）()]*)/giu;
// i18n-exempt: 決める人を書く表の列名を、どちらの言語でも読み取る形。
const DECIDER_COLUMN_RE =
  /決める[^|]*(?:人|役割)|決定者|判断者|判断依頼先|決裁者|担当|責任者|\bdecide[sd]?\b.*\b(?:by|role)|\brole that|\bdecision[- ]maker|\bdecider|\bjudge\b|\bowner|\bin charge|\bresponsible|\bassignee|\bwho decides/iu;
// i18n-exempt: 決める時機を書く表の列名を、どちらの言語でも読み取る形。
const TIMING_COLUMN_RE =
  /(?:決める|決定|判断|解消|見直)[^|]*(?:時機|時期|時点|期限|期日)|^(?:期限|期日|時機|時期)$|\b(?:decision|decided?|judg(?:e|ment)|resol(?:ve|ution))\b.*\b(?:when|time|timing|deadline|due|date|point)|\b(?:when|time|timing|deadline|due|date|point)\b.*\b(?:decision|decided?|judg(?:e|ment)|resol(?:ve|ution))|^(?:deadline|due(?: date)?|timing)$/iu;
// i18n-exempt: 決まっていないことを表す値を、どちらの言語でも読み取る形。
const BLANK_VALUE_RE =
  /^(?:[-–—―・/\s]*|なし|(?:.*は)?未定|未決|不明|tbd|tbc|n\/a|none|unknown|undecided|not decided)$/iu;
// 生成時のプレースホルダ（`_ROLE_` など）と、埋まっていない印だけの値。
const PLACEHOLDER_VALUE_RE = /^_(?:TODO|UNDECIDED)_|^_[A-Z][A-Z0-9_]*_$/;

// i18n-exempt: 値の句点と全角のコロンを読み取る形で、画面にも文書にも出さない。
function hasValue(raw: string): boolean {
  const value = raw.trim().replace(/[。.]+$/u, "");
  if (PLACEHOLDER_VALUE_RE.test(value)) return false;
  return !BLANK_VALUE_RE.test(value.replace(/^_ASSUMPTION_[ \t]*[:：]?[ \t]*/u, ""));
}

function hasLabel(text: string, label: RegExp): boolean {
  return [...text.matchAll(label)].some((match) => hasValue(match[1] ?? ""));
}

function hasBothLabels(text: string): boolean {
  return hasLabel(text, DECIDER_LABEL_RE) && hasLabel(text, TIMING_LABEL_RE);
}

const ID_SOURCE = "[A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*-";
// i18n-exempt: ID の範囲（`nfr-perf-001`〜`nfr-perf-003`）を、両方の言語の記号で読み取る形。
const ID_RE = new RegExp(
  `(?<![A-Za-z0-9-])(${ID_SOURCE})(\\d+)(?![A-Za-z0-9-])(?:\\s*(?:〜|~|–|to)\\s*(?:\\1)?(\\d+)(?![A-Za-z0-9-]))?`,
  "gu",
);
const MAX_ID_RANGE = 100;

function idsIn(text: string): string[] {
  return [...text.matchAll(ID_RE)].flatMap((match) => {
    const [, prefix = "", first = "", last] = match;
    const from = Number(first);
    const to = last === undefined ? from : Number(last);
    if (to <= from || to - from > MAX_ID_RANGE) return [`${prefix}${first}`];
    return Array.from(
      { length: to - from + 1 },
      (_, index) => `${prefix}${String(from + index).padStart(first.length, "0")}`,
    );
  });
}

// `\|` はセル内の文字であり、列の区切りではない。
function tableCells(row: string): string[] {
  return row
    .trim()
    .replace(/^\|/, "")
    .replace(/(?<!\\)\|$/, "")
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim());
}

function splitBlocks(lines: readonly string[], isYaml: boolean): Block[] {
  const blocks: Block[] = [];
  let current: Block | undefined;
  let itemIndent: number | undefined;
  let header: string[] | undefined;
  let chapter = 0;
  const open = (index: number, line: string): Block => {
    const block: Block = { start: index, chapter, lines: [line] };
    blocks.push(block);
    return block;
  };
  lines.forEach((line, index) => {
    if (!isYaml && TABLE_ROW_RE.test(line)) {
      current = undefined;
      if (header === undefined) header = tableCells(line);
      if (!TABLE_RULE_RE.test(line)) open(index, line).header = header;
      return;
    }
    header = undefined;
    if (line.trim() === "") {
      current = undefined;
      return;
    }
    if (!isYaml && /^#{1,6}[ \t]/.test(line)) {
      if (/^##?[ \t]/.test(line)) chapter += 1;
      open(index, line);
      current = undefined;
      return;
    }
    const indent = line.match(LIST_ITEM_RE)?.[1]?.length;
    // 子の項目に書いた決める人・決める時機は、親の項目の印のものとして読む。
    const isChildItem = indent !== undefined && itemIndent !== undefined && indent > itemIndent;
    if (current && (indent === undefined || isChildItem)) {
      current.lines.push(line);
      return;
    }
    itemIndent = indent;
    current = open(index, line);
  });
  return blocks;
}

function tableRowEntries(block: Block): Entry[] {
  const row = block.lines[0] ?? "";
  const cells = tableCells(row);
  const columnHasValue = (column: RegExp): boolean =>
    (block.header ?? []).some((name, index) => column.test(name) && hasValue(cells[index] ?? ""));
  const hasDecision =
    (columnHasValue(DECIDER_COLUMN_RE) || hasLabel(row, DECIDER_LABEL_RE)) &&
    (columnHasValue(TIMING_COLUMN_RE) || hasLabel(row, TIMING_LABEL_RE));
  return [...row.matchAll(DECISION_MARKER_RE)].map((match) => ({
    marker: match[0] as DecisionMarker,
    line: block.start + 1,
    chapter: block.chapter,
    subjectIds: idsIn(cells[0] ?? ""),
    coveredIds: idsIn(row),
    hasDecision,
  }));
}

function textEntries(block: Block): Entry[] {
  const text = block.lines.join("\n");
  const matches = [...text.matchAll(DECISION_MARKER_RE)];
  return matches.map((match, index) => {
    // 印が複数ある段落では、次の印までをその印の説明とする。別の印の決める人を借りない。
    const scope = matches.length === 1 ? text : text.slice(match.index, matches[index + 1]?.index);
    const ids = idsIn(scope);
    return {
      marker: match[0] as DecisionMarker,
      line: block.start + text.slice(0, match.index).split("\n").length,
      chapter: block.chapter,
      subjectIds: ids,
      coveredIds: ids,
      hasDecision: hasBothLabels(scope),
    };
  });
}

/** 章の印に共通の決める人・決める時機を書いた段落が受け持つ、章と印の組。 */
function sharedDecisions(block: Block): string[] {
  const text = block.lines.join("\n");
  if (block.header || text.search(DECISION_MARKER_RE) >= 0 || !hasBothLabels(text)) return [];
  return Object.entries(CODE_MARKER)
    .filter(([, masked]) => text.includes(masked))
    .map(([marker]) => `${block.chapter}:${marker}`);
}

export function scanDecisionMarkers(
  document: Pick<MarkdownDocument, "body" | "format">,
): MarkerScan {
  const source = document.body.split(/\r?\n/);
  const lines = stripMarkdownCode(source.join("\n"), maskCode).split("\n");
  const blocks = splitBlocks(lines, document.format === "yaml");
  const entries = blocks.flatMap((block) =>
    block.header ? tableRowEntries(block) : textEntries(block),
  );
  const shared = new Set(blocks.flatMap(sharedDecisions));
  const isDecidable = (entry: Entry): boolean =>
    entry.hasDecision || shared.has(`${entry.chapter}:${entry.marker}`);
  const decidedIds = new Set(entries.filter(isDecidable).flatMap((entry) => entry.coveredIds));
  const isPending = (entry: Entry): boolean =>
    isDecidable(entry) || entry.subjectIds.some((id) => decidedIds.has(id));
  const stored = (entry: Entry): StoredPendingDecision => ({
    marker: entry.marker,
    line: entry.line,
    anchor: (source[entry.line - 1] ?? "").trim(),
  });
  return {
    todoLines: lines.flatMap((line, index) => (line.includes("_TODO_") ? [index + 1] : [])),
    incomplete: entries.filter((entry) => !isPending(entry)).map(stored),
    pending: entries.filter(isPending).map(stored),
  };
}
