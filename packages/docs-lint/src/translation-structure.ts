import { createHash } from "node:crypto";
import { posix } from "node:path";
import type { Code, Heading, Nodes, Root, Table } from "mdast";
import { remark } from "remark";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import { load } from "./yaml.js";

// 翻訳と原文の構造を突き合わせる（PJR-PSFY）。訳文の良し悪しは判定せず、訳しても変わらないはずの
// 骨組みの食い違いを error、用語集の訳語が見当たらない語を warning として返す。

export type TranslationFindingKind =
  "heading" | "id" | "link" | "code" | "table" | "version" | "term";

export interface TranslationFinding {
  kind: TranslationFindingKind;
  severity: "error" | "warning";
  /** 翻訳側の行番号。行を特定できない指摘では省く。 */
  line?: number;
  message: string;
}

export interface GlossaryTerm {
  /** 原文で探す語。 */
  labels: string[];
  /** 訳語として認める英語。先頭が正本の訳語。 */
  english: string[];
}

export interface TranslationPair {
  source: string;
  translation: string;
  /** `docs/<locale>/...` の形の、リポジトリからのパス。相対リンクの解決に使う。 */
  sourcePath: string;
  translationPath: string;
  /** frontmatter に書けない翻訳の、`docs/<locale>/translated-from.yaml` にある記録。 */
  listedRecord?: unknown;
}

interface DocumentStructure {
  metadata: Record<string, unknown>;
  headings: Array<{ depth: number; text: string; line: number }>;
  links: Map<string, number>;
  codes: Array<{ lang: string; lines: string[]; line: number }>;
  tables: Array<{ rows: number; header: string[]; line: number }>;
  /** コード・HTML・frontmatter を除いた本文。用語の照合に使う。 */
  prose: string;
}

const JAPANESE_RE = /[\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f]/u;
/** コードの行は、全角の記号（`〜`・`（）` など）だけでも訳で書き換える。 */
const JAPANESE_CODE_RE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/u;
const HEADING_NUMBER_RE = /^\d+(?:\.\d+)*\.\s+/u;
const WIKILINK_RE = /\[\[([^\]|\\]+)/gu;
const EXTERNAL_URL_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/iu;
/** 短い別名（「作業」「記録」など）は一般の語と区別できないため、原文で探す語にしない。 */
const MIN_ALIAS_LENGTH = 3;
/** 本文での照合は、原文に繰り返し出る語だけを対象にする。 */
const MIN_BODY_OCCURRENCES = 3;

const processor = remark().use(remarkFrontmatter).use(remarkGfm);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function textOf(node: Nodes): string {
  if ("value" in node) return node.value;
  if ("children" in node) return (node.children as Nodes[]).map(textOf).join("");
  return "";
}

function lineOf(node: Nodes): number {
  return node.position?.start.line ?? 0;
}

function headingText(node: Heading): string {
  return textOf(node).trim().replace(HEADING_NUMBER_RE, "");
}

/** リンク先を言語によらない形にする。見出しは訳すと変わるため、`#` 以降は比べない。 */
export function normalizeLinkTarget(url: string, documentPath: string): string {
  if (EXTERNAL_URL_RE.test(url)) return url;
  const pathPart = url.split(/[?#]/u)[0]!;
  if (pathPart === "") return "#";
  const resolved = pathPart.startsWith("/")
    ? posix.join("docs", pathPart)
    : posix.join(posix.dirname(documentPath), pathPart);
  return resolved.replace(/^docs\/[a-z]{2}(?:-[a-z]+)?(?=\/|$)/iu, "docs/<locale>");
}

function parseMetadata(tree: Root): Record<string, unknown> {
  const first = tree.children[0];
  if (first?.type !== "yaml") return {};
  const parsed = load(first.value);
  return isRecord(parsed) && isRecord(parsed.specdojo) ? parsed.specdojo : {};
}

function readStructure(markdown: string, documentPath: string): DocumentStructure {
  const tree = processor.parse(markdown);
  const structure: DocumentStructure = {
    metadata: parseMetadata(tree),
    headings: [],
    links: new Map(),
    codes: [],
    tables: [],
    prose: "",
  };
  const addLink = (target: string): void => {
    structure.links.set(target, (structure.links.get(target) ?? 0) + 1);
  };
  let prose = markdown;
  const mask = (node: Nodes): void => {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined) return;
    // 位置をずらさないよう、同じ長さの空白で消す。
    prose = prose.slice(0, start) + " ".repeat(end - start) + prose.slice(end);
  };
  const addCode = (node: Code): void => {
    structure.codes.push({
      lang: [node.lang, node.meta].filter(Boolean).join(" "),
      lines: node.value.split("\n"),
      line: lineOf(node),
    });
  };
  const addTable = (node: Table): void => {
    structure.tables.push({
      rows: node.children.length,
      header: (node.children[0]?.children ?? []).map((cell) => textOf(cell).trim()),
      line: lineOf(node),
    });
  };
  const visit = (node: Nodes): void => {
    if (node.type === "heading") {
      structure.headings.push({ depth: node.depth, text: headingText(node), line: lineOf(node) });
    } else if (node.type === "link" || node.type === "image" || node.type === "definition") {
      addLink(normalizeLinkTarget(node.url, documentPath));
    } else if (node.type === "code") {
      addCode(node);
    } else if (node.type === "table") {
      addTable(node);
    }
    if (["code", "inlineCode", "html", "yaml"].includes(node.type)) mask(node);
    if ("children" in node) (node.children as Nodes[]).forEach(visit);
  };
  visit(tree);
  // wikilink は Markdown の構文ではないため、コードを消した本文から拾う。
  // 章の名前は訳すため、`#` 以降は通常のリンクと同じく比べない。
  for (const match of prose.matchAll(WIKILINK_RE)) {
    addLink(`[[${match[1]!.replace(/#.*$/s, "").trim()}]]`);
  }
  structure.prose = prose;
  return structure;
}

function checkHeadings(
  source: DocumentStructure,
  translation: DocumentStructure,
): TranslationFinding[] {
  const expected = source.headings;
  const actual = translation.headings;
  const index = Array.from({ length: Math.max(expected.length, actual.length) }).findIndex(
    (_, i) => expected[i]?.depth !== actual[i]?.depth,
  );
  if (index === -1) return [];
  const describe = (heading: { depth: number; text: string } | undefined): string =>
    heading ? `${"#".repeat(heading.depth)} ${heading.text}` : "(none)";
  return [
    {
      kind: "heading",
      severity: "error",
      line: actual[index]?.line,
      message: `headings differ: source ${expected.length}, translation ${actual.length}; first difference at heading ${index + 1}: source "${describe(expected[index])}", translation "${describe(actual[index])}"`,
    },
  ];
}

function checkId(source: DocumentStructure, translation: DocumentStructure): TranslationFinding[] {
  if (source.metadata.id === translation.metadata.id) return [];
  return [
    {
      kind: "id",
      severity: "error",
      message: `specdojo.id differs: source ${String(source.metadata.id ?? "(none)")}, translation ${String(translation.metadata.id ?? "(none)")}`,
    },
  ];
}

function checkLinks(
  source: DocumentStructure,
  translation: DocumentStructure,
): TranslationFinding[] {
  const targets = [...new Set([...source.links.keys(), ...translation.links.keys()])].sort();
  return targets.flatMap((target) => {
    const expected = source.links.get(target) ?? 0;
    const actual = translation.links.get(target) ?? 0;
    if (expected === actual) return [];
    return [
      {
        kind: "link" as const,
        severity: "error" as const,
        message: `link target ${target}: source ${expected}, translation ${actual}`,
      },
    ];
  });
}

/** コードの中の Markdown の表の区切り行は、訳した語の幅に合わせて長さが変わる。 */
function normalizeCodeLine(line: string): string {
  const text = line.trimEnd();
  return /^\s*\|[\s:|-]+\|$/u.test(text) ? text.replace(/-{3,}/gu, "---") : text;
}

/** コードの中の日本語（コメント・図のラベル・対話）は訳す。日本語のない行は原文と同じはず。 */
function checkCodes(
  source: DocumentStructure,
  translation: DocumentStructure,
): TranslationFinding[] {
  if (source.codes.length !== translation.codes.length) {
    return [
      {
        kind: "code",
        severity: "error",
        message: `code blocks differ: source ${source.codes.length}, translation ${translation.codes.length}`,
      },
    ];
  }
  return source.codes.flatMap((expected, index) => {
    const actual = translation.codes[index]!;
    const finding = (message: string): TranslationFinding[] => [
      {
        kind: "code",
        severity: "error",
        line: actual.line,
        message: `code block ${index + 1}: ${message}`,
      },
    ];
    if (expected.lang !== actual.lang) {
      return finding(`language differs: source "${expected.lang}", translation "${actual.lang}"`);
    }
    if (expected.lines.length !== actual.lines.length) {
      return finding(
        `line count differs: source ${expected.lines.length}, translation ${actual.lines.length}`,
      );
    }
    const changed = expected.lines.findIndex(
      (line, i) =>
        !JAPANESE_CODE_RE.test(line) &&
        normalizeCodeLine(line) !== normalizeCodeLine(actual.lines[i]!),
    );
    if (changed === -1) return [];
    return finding(
      `line ${changed + 1} differs: source ${JSON.stringify(expected.lines[changed])}, translation ${JSON.stringify(actual.lines[changed])}`,
    );
  });
}

function checkTables(
  source: DocumentStructure,
  translation: DocumentStructure,
): TranslationFinding[] {
  if (source.tables.length !== translation.tables.length) {
    return [
      {
        kind: "table",
        severity: "error",
        message: `tables differ: source ${source.tables.length}, translation ${translation.tables.length}`,
      },
    ];
  }
  return source.tables.flatMap((expected, index) => {
    const actual = translation.tables[index]!;
    if (expected.rows === actual.rows && expected.header.length === actual.header.length) return [];
    return [
      {
        kind: "table" as const,
        severity: "error" as const,
        line: actual.line,
        // 見出しの行を除いた行数で示す。
        message: `table ${index + 1}: source ${expected.rows - 1} rows x ${expected.header.length} columns, translation ${actual.rows - 1} rows x ${actual.header.length} columns`,
      },
    ];
  });
}

/**
 * 判定は CLI の `index stale-translations`（src/docs/translation-staleness.ts）と同じ。
 * docs-lint は単独で配る package で src を import できないため、ここにも置く。
 */
function checkVersion(
  source: string,
  translation: DocumentStructure,
  listedRecord: unknown,
): TranslationFinding[] {
  const error = (message: string): TranslationFinding[] => [
    { kind: "version", severity: "error", message },
  ];
  const record = translation.metadata.translated_from ?? listedRecord;
  if (!isRecord(record)) return error("translated_from is missing");
  const date =
    record.date instanceof Date && !Number.isNaN(record.date.valueOf())
      ? record.date.toISOString().slice(0, 10)
      : record.date;
  if (
    typeof record.source_hash !== "string" ||
    !/^[a-f0-9]{64}$/u.test(record.source_hash) ||
    typeof date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/u.test(date)
  ) {
    return error("translated_from needs source_hash (SHA-256) and date (YYYY-MM-DD)");
  }
  const current = createHash("sha256").update(source.replace(/\r\n?/gu, "\n")).digest("hex");
  if (record.source_hash === current) return [];
  return error(`stale: the source has changed since the translation of ${date}`);
}

export function parseGlossary(yaml: string): GlossaryTerm[] {
  const parsed = load(yaml);
  if (!isRecord(parsed) || !Array.isArray(parsed.terms)) return [];
  return parsed.terms.filter(isRecord).flatMap((entry) => {
    const { term, englishName, status } = entry;
    if (typeof term !== "string" || typeof englishName !== "string" || status === "deprecated") {
      return [];
    }
    const aliases = Array.isArray(entry.aliases)
      ? entry.aliases.filter((alias): alias is string => typeof alias === "string")
      : [];
    const labels = [term, ...aliases.filter((alias) => alias.length >= MIN_ALIAS_LENGTH)].filter(
      (label) => label.length > 1 && JAPANESE_RE.test(label),
    );
    if (labels.length === 0) return [];
    return [
      { labels, english: [englishName, ...aliases.filter((alias) => !JAPANESE_RE.test(alias))] },
    ];
  });
}

/** 複数形・動詞形などの語尾の違いは同じ訳語とみなす。 */
function englishPattern(term: string): RegExp {
  const words = term
    .toLowerCase()
    .split(/[^a-z0-9]+/u)
    .filter(Boolean)
    .map((word) => {
      const stem = word.replace(/(?:ations?|ions?|ing|ments?|ies|on|es|a|y|s|e)$/u, "");
      return `${stem.length >= 4 ? stem : word}[a-z]*`;
    });
  return new RegExp(`(?<![a-z0-9])${words.join("[^a-z0-9]+")}`, "iu");
}

function mergeByLabel(glossary: GlossaryTerm[]): Map<string, string[]> {
  const merged = new Map<string, string[]>();
  for (const { labels, english } of glossary) {
    // 同じ語が複数の概念に当たるときは、どの訳語でも認める。
    for (const label of labels) merged.set(label, [...(merged.get(label) ?? []), ...english]);
  }
  return merged;
}

function countLabels(prose: string, labels: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  if (labels.length === 0) return counts;
  // 「非機能要件」の中の「要件」を数えないよう、長い語から当てる。
  const pattern = [...labels]
    .sort((a, b) => b.length - a.length)
    .map((label) => label.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"))
    .join("|");
  for (const [label] of prose.matchAll(new RegExp(pattern, "gu"))) {
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return counts;
}

function checkTerms(
  source: DocumentStructure,
  translation: DocumentStructure,
  glossary: GlossaryTerm[],
): TranslationFinding[] {
  const terms = mergeByLabel(glossary);
  const findings: TranslationFinding[] = [];
  const reported = new Set<string>();
  const compare = (label: string, actual: string, place: string, line?: number): void => {
    const english = terms.get(label);
    if (!english || english.some((name) => englishPattern(name).test(actual))) return;
    if (reported.has(label)) return;
    reported.add(label);
    findings.push({
      kind: "term",
      severity: "warning",
      line,
      message: `${label}: glossary term "${english[0]}" not found in ${place}`,
    });
  };

  // 骨組みがそろっているときだけ、同じ位置の見出しと表の列名を 1 対 1 で比べる。
  if (checkHeadings(source, translation).length === 0) {
    source.headings.forEach((heading, index) => {
      const actual = translation.headings[index]!;
      compare(heading.text, actual.text, `heading "${actual.text}"`, actual.line);
    });
  }
  if (checkTables(source, translation).length === 0) {
    source.tables.forEach((table, index) => {
      const actual = translation.tables[index]!;
      table.header.forEach((cell, column) => {
        const name = actual.header[column]!;
        compare(cell, name, `table column "${name}"`, actual.line);
      });
    });
  }
  for (const [label, count] of countLabels(source.prose, [...terms.keys()])) {
    if (count >= MIN_BODY_OCCURRENCES) {
      compare(label, translation.prose, `the body (${count} times in the source)`);
    }
  }
  return findings;
}

export function checkTranslationStructure(
  pair: TranslationPair,
  glossary: GlossaryTerm[] = [],
): TranslationFinding[] {
  const source = readStructure(pair.source, pair.sourcePath);
  const translation = readStructure(pair.translation, pair.translationPath);
  return [
    ...checkVersion(pair.source, translation, pair.listedRecord),
    ...checkId(source, translation),
    ...checkHeadings(source, translation),
    ...checkLinks(source, translation),
    ...checkCodes(source, translation),
    ...checkTables(source, translation),
    ...checkTerms(source, translation, glossary),
  ];
}

/** `docs/<locale>/<path>` の翻訳に対応する原文のパス。言語のフォルダの外なら undefined。 */
export function sourcePathOf(translationPath: string, translation: string): string | undefined {
  const match = /^docs\/([^/]+)\/(.+)$/u.exec(translationPath);
  if (!match) return undefined;
  const record = parseMetadata(processor.parse(translation)).translated_from;
  const locale =
    isRecord(record) && typeof record.locale === "string" && record.locale !== ""
      ? record.locale
      : "ja";
  return locale === match[1] ? undefined : `docs/${locale}/${match[2]}`;
}
