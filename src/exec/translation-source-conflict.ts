import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  DEFAULT_SOURCE_LOCALE,
  TRANSLATED_FROM_FILE,
  translationSourceHash,
} from "../docs/translation-staleness.js";
import { gitResult } from "../shared/git.js";

// PJR-J834: 同じ原文を直した 2 つのブランチを合わせると、訳の本文は自動で合わさっても、翻訳元の版
// （frontmatter の `translated_from.source_hash` と `docs/<locale>/translated-from.yaml` の値）の
// 行だけが衝突する。どちらの値も合わさった原文のハッシュではないので、片方を採らず、合わさった
// 原文から計算し直す。両側で訳がそれぞれの原文に合っていたときだけ行い、古い訳を新しいと偽らない。

const DOCS_DIR = "docs";
const MASKED_HASH = "0".repeat(64);
const MASKED_DATE = "0000-00-00";
const HASH_RE = /^(\s+source_hash:\s*)(["']?)([a-f0-9]{64})\2(\s*)$/u;
const DATE_RE = /^(\s+date:\s*)(["']?)(\d{4}-\d{2}-\d{2})\2(\s*)$/u;
const LOCALE_RE = /^\s+locale:\s*["']?([A-Za-z0-9_-]+)["']?\s*$/u;
const KEY_RE = /^\s*(.+?):\s*$/u;

type TranslationFile = { locale: string; rel: string; kind: "markdown" | "list" };

type VersionEntry = {
  hash: string;
  date?: string;
  locale?: string;
  hashLine: number;
  dateLine?: number;
};

export type TranslationSourceResolution = {
  /** 解いた訳のファイル（リポジトリ相対）。 */
  path: string;
  content: string;
  /** ハッシュを計算し直した原文（リポジトリ相対）。 */
  sources: string[];
};

export type TranslationSourceAttempt =
  | { kind: "resolved"; files: TranslationSourceResolution[] }
  // `reasons` は訳のファイルごとの解けない理由。訳でないファイルの衝突は理由を持たない。
  | { kind: "unresolved"; reasons: string[] };

function translationFile(path: string): TranslationFile | undefined {
  const parts = path.split("/");
  if (parts.length < 3 || parts[0] !== DOCS_DIR) return undefined;
  const locale = parts[1] ?? "";
  const rel = parts.slice(2).join("/");
  if (rel === TRANSLATED_FROM_FILE) return { locale, rel, kind: "list" };
  return rel.endsWith(".md") ? { locale, rel, kind: "markdown" } : undefined;
}

/**
 * Whether `content` of the file at `path` records a translation source version: a translation with
 * `translated_from.source_hash` in its frontmatter, or a `translated-from.yaml` with entries.
 */
export function holdsTranslationSourceVersion(path: string, content: string): boolean {
  const file = translationFile(path);
  if (!file) return false;
  return (scanVersions(content.split("\n"), file.kind)?.size ?? 0) > 0;
}

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

function unquote(value: string): string {
  const quoted = /^(["'])(.*)\1$/u.exec(value);
  return quoted ? (quoted[2] ?? "") : value;
}

// 翻訳元の版の行を探す。Markdown は frontmatter の `translated_from` だけ（キーは空文字）、一覧は
// 各項目（キーは言語ディレクトリからの相対パス）。同じキーが 2 度出る内容は扱わない。
function scanVersions(
  lines: readonly string[],
  kind: TranslationFile["kind"],
): Map<string, VersionEntry> | undefined {
  let end = lines.length;
  if (kind === "markdown") {
    if (lines[0]?.trim() !== "---") return new Map();
    end = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
    if (end < 0) return new Map();
  }
  const entries = new Map<string, VersionEntry>();
  for (let index = 0; index < end; index += 1) {
    const line = lines[index] ?? "";
    const matched = HASH_RE.exec(line);
    if (!matched) continue;
    const indent = indentOf(line);
    let parent = index - 1;
    while (
      parent >= 0 &&
      ((lines[parent] ?? "").trim() === "" || indentOf(lines[parent] ?? "") >= indent)
    ) {
      parent -= 1;
    }
    const parentKey = parent >= 0 ? KEY_RE.exec(lines[parent] ?? "")?.[1] : undefined;
    if (parentKey === undefined) continue;
    const name = unquote(parentKey.trim());
    if (kind === "markdown" && name !== "translated_from") continue;
    const key = kind === "markdown" ? "" : name;
    if (entries.has(key)) return undefined;
    const entry: VersionEntry = { hash: matched[3] ?? "", hashLine: index };
    for (let sibling = parent + 1; sibling < end; sibling += 1) {
      const candidate = lines[sibling] ?? "";
      if (candidate.trim() === "") continue;
      const depth = indentOf(candidate);
      if (depth < indent) break;
      if (depth !== indent) continue;
      const date = DATE_RE.exec(candidate);
      if (date) {
        entry.date = date[3];
        entry.dateLine = sibling;
      }
      const locale = LOCALE_RE.exec(candidate);
      if (locale) entry.locale = locale[1];
    }
    entries.set(key, entry);
  }
  return entries;
}

function withVersion(
  lines: readonly string[],
  entry: VersionEntry,
  hash: string,
  date: string | undefined,
): string[] {
  const next = [...lines];
  next[entry.hashLine] = (next[entry.hashLine] ?? "").replace(
    HASH_RE,
    (_line, head: string, quote: string, _hash: string, tail: string) =>
      `${head}${quote}${hash}${quote}${tail}`,
  );
  if (entry.dateLine !== undefined && date !== undefined) {
    next[entry.dateLine] = (next[entry.dateLine] ?? "").replace(
      DATE_RE,
      (_line, head: string, quote: string, _date: string, tail: string) =>
        `${head}${quote}${date}${quote}${tail}`,
    );
  }
  return next;
}

function masked(lines: readonly string[], entries: ReadonlyMap<string, VersionEntry>): string {
  let next = [...lines];
  for (const entry of entries.values()) next = withVersion(next, entry, MASKED_HASH, MASKED_DATE);
  return next.join("\n");
}

function show(cwd: string, object: string): string | undefined {
  const result = gitResult(cwd, ["show", object]);
  return result.status === 0 && typeof result.stdout === "string" ? result.stdout : undefined;
}

// 翻訳元の版の行を伏せた 3 つの内容を合わせる。衝突が残れば undefined。
function mergeMasked(cwd: string, ours: string, base: string, theirs: string): string | undefined {
  const dir = mkdtempSync(join(tmpdir(), "specdojo-translation-source-"));
  try {
    const files = { ours, base, theirs };
    for (const [name, content] of Object.entries(files)) {
      writeFileSync(join(dir, name), content, "utf8");
    }
    const merged = gitResult(cwd, [
      "merge-file",
      "-p",
      "-q",
      join(dir, "ours"),
      join(dir, "base"),
      join(dir, "theirs"),
    ]);
    return merged.status === 0 && typeof merged.stdout === "string" ? merged.stdout : undefined;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function sameVersion(left: VersionEntry, right: VersionEntry): boolean {
  return left.hash === right.hash && left.date === right.date;
}

function laterDate(left: string | undefined, right: string | undefined): string | undefined {
  if (left === undefined || right === undefined) return left ?? right;
  return left > right ? left : right;
}

type Sides = { cwd: string; theirs: string; conflicted: ReadonlySet<string> };

// 両側が別々に書き直した翻訳元の版を、合わさった原文から計算し直す。解けないときは理由を返す。
function recomputeVersion(
  sides: Sides,
  file: TranslationFile,
  key: string,
  ours: VersionEntry,
  theirs: VersionEntry,
): { hash: string; date: string | undefined; source: string } | string {
  const locale = ours.locale ?? DEFAULT_SOURCE_LOCALE;
  if (locale !== (theirs.locale ?? DEFAULT_SOURCE_LOCALE)) {
    return `the two sides name different source locales (${locale}, ${theirs.locale ?? DEFAULT_SOURCE_LOCALE})`;
  }
  const source = `${DOCS_DIR}/${locale}/${file.kind === "markdown" ? file.rel : key}`;
  if (sides.conflicted.has(source)) return `the source ${source} has conflicts`;
  const oursSource = show(sides.cwd, `HEAD:${source}`);
  const theirsSource = show(sides.cwd, `${sides.theirs}:${source}`);
  const mergedSource = show(sides.cwd, `:0:${source}`);
  if (oursSource === undefined || theirsSource === undefined || mergedSource === undefined) {
    return `the source ${source} is missing on one side or in the merge result`;
  }
  if (translationSourceHash(oursSource) !== ours.hash) {
    return `the translation was not up to date with ${source} on the exec branch`;
  }
  if (translationSourceHash(theirsSource) !== theirs.hash) {
    return `the translation was not up to date with ${source} on ${sides.theirs}`;
  }
  return {
    hash: translationSourceHash(mergedSource),
    date: laterDate(ours.date, theirs.date),
    source,
  };
}

function resolveFile(
  sides: Sides,
  path: string,
  file: TranslationFile,
): TranslationSourceResolution | string {
  const [base, ours, theirs] = [1, 2, 3].map((stage) => show(sides.cwd, `:${stage}:${path}`));
  if (base === undefined || ours === undefined || theirs === undefined) {
    return "the file was added or deleted on one side";
  }
  const versions = [base, ours, theirs].map((content) => {
    const lines = content.split("\n");
    return { lines, entries: scanVersions(lines, file.kind) };
  });
  const [baseSide, oursSide, theirsSide] = versions;
  if (!baseSide?.entries || !oursSide?.entries || !theirsSide?.entries) {
    return "the same translation source entry appears twice";
  }
  const merged = mergeMasked(
    sides.cwd,
    masked(oursSide.lines, oursSide.entries),
    masked(baseSide.lines, baseSide.entries),
    masked(theirsSide.lines, theirsSide.entries),
  );
  if (merged === undefined) return "conflicts remain outside the translation source version";
  let lines = merged.split("\n");
  const mergedEntries = scanVersions(lines, file.kind);
  if (!mergedEntries) return "the same translation source entry appears twice after the merge";
  const sources: string[] = [];
  for (const [key, entry] of mergedEntries) {
    const oursEntry = oursSide.entries.get(key);
    const theirsEntry = theirsSide.entries.get(key);
    const baseEntry = baseSide.entries.get(key);
    const taken = oursEntry ?? theirsEntry;
    if (!taken) return `the entry ${key || "translated_from"} is on neither side`;
    let hash = taken.hash;
    let date = taken.date;
    if (oursEntry && theirsEntry && !sameVersion(oursEntry, theirsEntry)) {
      if (baseEntry && sameVersion(oursEntry, baseEntry)) {
        ({ hash, date } = theirsEntry);
      } else if (!baseEntry || !sameVersion(theirsEntry, baseEntry)) {
        const recomputed = recomputeVersion(sides, file, key, oursEntry, theirsEntry);
        if (typeof recomputed === "string") return recomputed;
        ({ hash, date } = recomputed);
        sources.push(recomputed.source);
      }
    }
    if (entry.dateLine !== undefined && date === undefined) {
      return `the entry ${key || "translated_from"} has no date on the side it is taken from`;
    }
    lines = withVersion(lines, entry, hash, date);
  }
  // 計算し直す版が無いのに衝突していたファイルは、ここで扱う衝突ではない。
  if (sources.length === 0) return "no translation source version changed on both sides";
  return { path, content: lines.join("\n"), sources };
}

/**
 * Resolve the conflicts of an in-progress merge at `cwd` (HEAD is the exec branch, `theirs` the
 * merged ref) when every path in `paths` conflicts only on its translation source version. Nothing
 * is written; the caller writes and stages `content`. `conflicted` lists every conflicted path of
 * the merge, so that a conflicted source is never used for a hash.
 */
export function resolveTranslationSourceConflicts(params: {
  cwd: string;
  theirs: string;
  paths: readonly string[];
  conflicted: readonly string[];
}): TranslationSourceAttempt {
  const sides: Sides = {
    cwd: params.cwd,
    theirs: params.theirs,
    conflicted: new Set(params.conflicted),
  };
  const files: TranslationSourceResolution[] = [];
  const reasons: string[] = [];
  let foreign = false;
  for (const path of params.paths) {
    const file = translationFile(path);
    if (!file) {
      foreign = true;
      continue;
    }
    const resolved = resolveFile(sides, path, file);
    if (typeof resolved === "string") reasons.push(`${path}: ${resolved}`);
    else files.push(resolved);
  }
  if (foreign || reasons.length > 0) return { kind: "unresolved", reasons };
  return { kind: "resolved", files };
}

const COMMIT_LINE_MAX = 100;
const NOTE_HEADING = [
  "Translation source versions recomputed by the runner from the merged sources",
  "(conflicts on source_hash only):",
] as const;

/** Commit body paragraph that names the files whose translation source version was recomputed. */
export function translationSourceCommitNote(paths: readonly string[]): string {
  const lines = paths.map((path) => {
    const line = `- ${path}`;
    return line.length <= COMMIT_LINE_MAX ? line : `- …${line.slice(-(COMMIT_LINE_MAX - 3))}`;
  });
  return [...NOTE_HEADING, ...lines].join("\n");
}

/**
 * Files named by the notes of the commits in `range` (for example `develop..exec/task`), in commit
 * order without duplicates. The integration reads them back, so that its own commit message names
 * the files whichever stage of the run recomputed them.
 */
export function translationSourcesInHistory(cwd: string, range: string): string[] {
  const log = gitResult(cwd, ["log", "--reverse", "--format=%B%x00", range]);
  if (log.status !== 0 || typeof log.stdout !== "string") return [];
  const files = new Set<string>();
  for (const body of log.stdout.split("\0")) {
    const lines = body.split("\n");
    const start = lines.findIndex(
      (line, index) => line === NOTE_HEADING[0] && lines[index + 1] === NOTE_HEADING[1],
    );
    if (start < 0) continue;
    for (const line of lines.slice(start + NOTE_HEADING.length)) {
      if (!line.startsWith("- ")) break;
      files.add(line.slice(2));
    }
  }
  return [...files];
}

const TRAILER_LINE_RE = /^[A-Za-z][A-Za-z-]*: \S/u;

/**
 * Add the note of recomputed translation source versions to a commit message. The note goes before
 * a closing paragraph of trailers (such as `Refs:`), which has to stay last.
 */
export function withTranslationSourceNote(message: string, paths: readonly string[]): string {
  if (paths.length === 0) return message;
  const note = translationSourceCommitNote(paths);
  const body = message.trimEnd();
  const split = body.lastIndexOf("\n\n");
  const last = split < 0 ? "" : body.slice(split + 2);
  const closesWithTrailers =
    split >= 0 && last.split("\n").every((line) => TRAILER_LINE_RE.test(line));
  return closesWithTrailers
    ? `${body.slice(0, split)}\n\n${note}\n\n${last}`
    : `${body}\n\n${note}`;
}
