import { readSpecdojoNamespace } from "../shared/frontmatter-namespace.js";
import { parseHeadings, parseTables } from "./markdown.js";
import type { RequirementDocument, RequirementItem, RequirementSource } from "./types.js";

// 項目 ID の既定の形。英大文字 2 字以上・ハイフン・数字（`BAC-01`・`SC-01`・`AC-03` など）。
// 1 字の下位項目（`C-01`）は拾わない。
export const DEFAULT_ITEM_PATTERN = "[A-Z]{2,}[A-Z0-9]*-\\d+";

// 表から要約に使う列の見出し。無ければ ID の並びでない最初のセルを使うため、ほかの言語の文書も読める。
// i18n-exempt: 人が書く要求文書の列を見分ける語。出力しない。
const SUMMARY_HEADER = /条件|内容|名称|要約|見出し/;
// i18n-exempt: 要約に使わない列を見分ける語。出力しない。
const NOT_SUMMARY_HEADER = /判定|根拠/;
// i18n-exempt: ID の並びの区切りの記号。
const ID_LIST = /^[A-Z][A-Z0-9]*-\d+(?:\s*[、,・〜~]\s*[A-Z][A-Z0-9]*-\d+)*$/;

function stripCode(text: string): string {
  return text.replace(/^`|`$/g, "").trim();
}

// 要求文書の項目を、見出しの先頭と表の先頭列にある項目 ID から集める。記載順を保ち、重複は最初だけ残す。
export function readRequirementItems(
  content: string,
  docId: string,
  itemPattern: string,
): RequirementItem[] {
  // i18n-exempt: 項目 ID の後の区切りの記号。
  const anchored = new RegExp(`^(${itemPattern})(?![\\w-])\\s*[:：]?\\s*(.*)$`);
  const whole = new RegExp(`^(?:${itemPattern})$`);
  const found: Array<{ itemId: string; summary: string; position: number }> = [];
  for (const heading of parseHeadings(content)) {
    const match = anchored.exec(heading.text.replace(/`/g, ""));
    if (match) found.push({ itemId: match[1], summary: match[2].trim(), position: found.length });
  }
  for (const table of parseTables(content)) {
    const summaryColumn = table.header.findIndex(
      (label, index) => index > 0 && SUMMARY_HEADER.test(label) && !NOT_SUMMARY_HEADER.test(label),
    );
    for (const row of table.rows) {
      const first = stripCode(row[0] ?? "");
      if (!whole.test(first)) continue;
      const summary =
        (summaryColumn > 0 ? row[summaryColumn] : undefined) ??
        row.slice(1).find((cell) => cell.length > 0 && !ID_LIST.test(stripCode(cell))) ??
        "";
      found.push({ itemId: first, summary, position: found.length });
    }
  }
  const items = new Map<string, RequirementItem>();
  for (const entry of found) {
    if (!items.has(entry.itemId)) {
      items.set(entry.itemId, {
        docId,
        itemId: entry.itemId,
        summary: entry.summary,
        population: true,
      });
    }
  }
  return [...items.values()];
}

export function readRequirementDocument(
  content: string,
  source: RequirementSource,
): RequirementDocument {
  const namespace = readSpecdojoNamespace(content);
  const fullId = typeof namespace.id === "string" ? namespace.id : null;
  if (fullId === null && source.id === null) {
    throw new Error(`${source.path}: requirement document has no specdojo.id; set id in config`);
  }
  const docId = source.id ?? fullId!.slice(fullId!.lastIndexOf(":") + 1);
  const itemPattern = source.itemPattern ?? DEFAULT_ITEM_PATTERN;
  try {
    new RegExp(itemPattern);
  } catch (error) {
    throw new Error(`${source.path}: invalid item_pattern ${itemPattern}`, { cause: error });
  }
  const items = readRequirementItems(content, docId, itemPattern);
  const selected = source.items === null ? null : new Set(source.items);
  for (const itemId of selected ?? []) {
    if (!items.some((item) => item.itemId === itemId)) {
      throw new Error(`${source.path}: items lists ${itemId}, which is not in the document`);
    }
  }
  for (const item of items) {
    item.population = source.population && (selected === null || selected.has(item.itemId));
  }
  return {
    docId,
    fullId: fullId ?? docId,
    path: source.path,
    population: items.some((item) => item.population),
    items,
  };
}

// tag に書く要求文書 ID（短縮 ID）ごとに文書を引く。短縮 ID が衝突したら止める。
// 旧形式と CBT 向けの設定の両方で使う。`hint` は直し方の案内で、旧形式は今の文面を保つため省く。
export function indexRequirementDocuments(
  documents: readonly RequirementDocument[],
  hint?: string,
): Map<string, RequirementDocument> {
  const index = new Map<string, RequirementDocument>();
  for (const document of documents) {
    if (index.has(document.docId)) {
      const suffix = hint === undefined ? "" : `; ${hint}`;
      throw new Error(
        `${document.path}: duplicate requirement document id ${document.docId}${suffix}`,
      );
    }
    index.set(document.docId, document);
  }
  return index;
}

export function populationItems(documents: RequirementDocument[]): RequirementItem[] {
  return documents.flatMap((document) => document.items.filter((item) => item.population));
}
