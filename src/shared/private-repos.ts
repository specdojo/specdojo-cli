import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { gitResult } from "./git.js";

// 非公開と宣言したリポジトリ（`repos[].private: true`）の中身を、公開されうる実行記録へ書かない。
//
// - agent の出力と、非公開のリポジトリで流した検査の出力は、丸ごと省く。読んだファイルの写り方
//   （行番号・エスケープ・折り返し・符号化）を数え切れず、照合だけでは防げないため。
// - 要約・申し送り・git の出力など残す必要のある文は、リポジトリの中身と照合し、一致した行を省く。
//
// 宣言が無ければ、どの関数も入力をそのまま返す。

/** Replaces the lines of a record that quote a private repository. */
export const PRIVATE_CONTENT_NOTICE =
  '(omitted: content of a repository declared "private" in the SpecDojo config)';

/** Replaces a whole output stream that may hold the content of a private repository. */
export function privateStreamNotice(value: string): string {
  if (!value.trim()) return "";
  return (
    '(omitted: this output may hold content of a repository declared "private" in the SpecDojo ' +
    `config; ${Buffer.byteLength(value, "utf8")} bytes were not recorded)`
  );
}

// 照合は、空白を除いた行の固定長の断片で行う。全角の文は 1 文字の情報量が多いため短い断片を使う。
// 断片は長さと同じ間隔で取るので、行全体か、断片の長さの 2 倍以上の連続した引用は必ず一致する。
const ASCII_WINDOW = 24;
const WIDE_WINDOW = 12;
const MIN_WIDE_CHARACTERS = 6;
const MIN_DISTINCT_CHARACTERS = 6;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const BINARY_PROBE_BYTES = 8_000;
const SKIPPED_DIRECTORIES = new Set([".git", "node_modules"]);

const roots = new Map<string, Set<string>>();
// 一度読んだ中身は、消された後の差分にも写るため、ファイルが変わっても索引から外さない。
// 断片から、それを含む行（空白を除いた形）を引く。公開側にある断片の周りを確かめるために使う。
const windows = new Map<string, string[]>();
const indexedLines = new Set<string>();
const shortLines = new Set<string>();
const scanned = new Map<string, string>();
const unchecked = new Set<string>();
let stale = false;

/** Declare a repository private for this process. Call it for every root (checkout, worktree). */
export function registerPrivateRepo(name: string, path: string): void {
  const paths = roots.get(name) ?? new Set<string>();
  roots.set(name, paths);
  const root = resolve(path);
  if (paths.has(root)) return;
  paths.add(root);
  stale = true;
}

/** Forget the declared repositories and their content (tests). */
export function resetPrivateRepos(): void {
  roots.clear();
  windows.clear();
  indexedLines.clear();
  shortLines.clear();
  scanned.clear();
  unchecked.clear();
  stale = false;
}

export function hasPrivateRepos(): boolean {
  return roots.size > 0;
}

export function isPrivateRepo(name: string): boolean {
  return roots.has(name);
}

/** Whether `path` is inside a root of a private repository. */
export function isInsidePrivateRepo(path: string): boolean {
  const target = resolve(path);
  return [...roots.values()].some((paths) =>
    [...paths].some((root) => target === root || target.startsWith(`${root}${sep}`)),
  );
}

/** Read the private repositories again before the next match (their files may have changed). */
export function refreshPrivateRepoContent(): void {
  stale = roots.size > 0;
}

/** Text files that could not be read for matching, as `<repo>:<path>`. */
export function uncheckedPrivateFiles(): string[] {
  ensureIndex();
  return [...unchecked].sort();
}

// JSON などに入った引用でも一致するよう、エスケープと空白を両側から除く。
function normalizeLine(line: string): string {
  return line.replace(/\\[nrt]/gu, "").replace(/[\\\s]/gu, "");
}

function wideCharacters(text: string): number {
  let count = 0;
  for (let index = 0; index < text.length; index++) if (text.charCodeAt(index) > 0x7f) count++;
  return count;
}

// 罫線や区切りだけの断片は、どの文書にもあるため照合に使わない。
function isUsableWindow(text: string, size: number): boolean {
  if (new Set(text).size < MIN_DISTINCT_CHARACTERS) return false;
  return size === ASCII_WINDOW || wideCharacters(text) >= MIN_WIDE_CHARACTERS;
}

function addWindows(line: string, size: number): boolean {
  if (line.length < size) return false;
  let added = false;
  const add = (start: number): void => {
    const window = line.slice(start, start + size);
    if (!isUsableWindow(window, size)) return;
    const sources = windows.get(window);
    if (!sources) windows.set(window, [line]);
    else if (sources.at(-1) !== line) sources.push(line);
    added = true;
  };
  for (let start = 0; start + size <= line.length; start += size) add(start);
  add(line.length - size);
  return added;
}

function indexText(text: string): void {
  for (const raw of text.split("\n")) {
    const line = normalizeLine(raw);
    if (!line || indexedLines.has(line)) continue;
    indexedLines.add(line);
    const ascii = addWindows(line, ASCII_WINDOW);
    const wide = addWindows(line, WIDE_WINDOW);
    if (!ascii && !wide) shortLines.add(line);
  }
}

function indexFile(name: string, root: string, path: string): void {
  const label = `${name}:${relative(root, path).split(sep).join("/")}`;
  try {
    const stat = statSync(path);
    const version = `${stat.size}:${stat.mtimeMs}:${stat.ctimeMs}`;
    if (scanned.get(path) === version) return;
    if (stat.size > MAX_FILE_BYTES) {
      unchecked.add(label);
      return;
    }
    const content = readFileSync(path);
    if (!content.subarray(0, BINARY_PROBE_BYTES).includes(0)) indexText(content.toString("utf8"));
    scanned.set(path, version);
    unchecked.delete(label);
  } catch {
    unchecked.add(label);
  }
}

function indexDirectory(name: string, root: string, directory: string): void {
  let entries;
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    unchecked.add(`${name}:${relative(root, directory).split(sep).join("/") || "."}`);
    return;
  }
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRECTORIES.has(entry.name)) indexDirectory(name, root, path);
    } else if (entry.isFile() && entry.name !== ".git") indexFile(name, root, path);
  }
}

// 作業ツリーから消えた行は、差分の出力に写る。未 commit の変更で消えた行を HEAD との差分から読む。
function indexRemovedLines(name: string, root: string): void {
  if (!existsSync(join(root, ".git"))) return;
  const result = gitResult(root, [
    "diff",
    "--no-ext-diff",
    "--no-textconv",
    "--no-color",
    "--no-renames",
    "--unified=0",
    "HEAD",
    "--",
  ]);
  const label = `${name}:(git diff HEAD)`;
  if (result.status !== 0 || typeof result.stdout !== "string") {
    unchecked.add(label);
    return;
  }
  unchecked.delete(label);
  const removed = result.stdout.split("\n").filter((line) => line.startsWith("-"));
  indexText(removed.map((line) => line.slice(1)).join("\n"));
}

function ensureIndex(): void {
  if (!stale) return;
  // 読む間の git の失敗の記録から、ここへ戻って来ないようにする。
  stale = false;
  for (const [name, paths] of roots) {
    for (const root of paths) {
      if (!existsSync(root)) continue;
      indexDirectory(name, root, root);
      indexRemovedLines(name, root);
    }
  }
}

function quotesPrivateContent(line: string): boolean {
  const normalized = normalizeLine(line);
  if (normalized.length < WIDE_WINDOW) return false;
  const wide = wideCharacters(normalized) >= MIN_WIDE_CHARACTERS;
  for (let start = 0; start + WIDE_WINDOW <= normalized.length; start++) {
    if (wide && windows.has(normalized.slice(start, start + WIDE_WINDOW))) return true;
    if (
      start + ASCII_WINDOW <= normalized.length &&
      windows.has(normalized.slice(start, start + ASCII_WINDOW))
    )
      return true;
  }
  return false;
}

type MatchedWindow = { start: number; size: number };

/** The part of `line` that agrees with `source` around a window that both have. */
function commonRun(
  line: string,
  start: number,
  source: string,
  at: number,
  size: number,
): { from: number; to: number } {
  let before = 0;
  while (before < Math.min(start, at) && line[start - before - 1] === source[at - before - 1])
    before++;
  let after = size;
  while (
    start + after < line.length &&
    at + after < source.length &&
    line[start + after] === source[at + after]
  )
    after++;
  return { from: start - before, to: start + after };
}

/**
 * Every window of a normalized line that a private repository also has. The index holds only the
 * windows at fixed intervals, so a long quote around a public name may match at the name alone.
 * A common run of at least two windows is therefore cut at every position, which keeps the rule
 * that such a quote always matches even after the public windows are left out.
 */
function matchedWindows(line: string): MatchedWindow[] {
  const matched = new Map<string, MatchedWindow>();
  const add = (start: number, size: number): void => {
    matched.set(`${size}:${start}`, { start, size });
  };
  for (const size of [WIDE_WINDOW, ASCII_WINDOW]) {
    if (size === WIDE_WINDOW && wideCharacters(line) < MIN_WIDE_CHARACTERS) continue;
    // 同じ行と同じずれで一致する部分は、調べ終えた位置を覚えて 1 回だけ伸ばす。
    const checked = new Map<string, Map<number, number>>();
    for (let start = 0; start + size <= line.length; start++) {
      const window = line.slice(start, start + size);
      const sources = windows.get(window);
      if (!sources) continue;
      add(start, size);
      if (line.length < size * 2) continue;
      for (const source of sources) {
        const ends = checked.get(source) ?? new Map<number, number>();
        checked.set(source, ends);
        for (let at = source.indexOf(window); at >= 0; at = source.indexOf(window, at + 1)) {
          if (start < (ends.get(at - start) ?? 0)) continue;
          const { from, to } = commonRun(line, start, source, at, size);
          ends.set(at - start, to);
          if (to - from < size * 2) continue;
          for (let next = from; next + size <= to; next++)
            if (isUsableWindow(line.slice(next, next + size), size)) add(next, size);
        }
      }
    }
  }
  return [...matched.values()].sort((left, right) => left.start - right.start);
}

// 差分の記号・行番号・`<path>:<line>:` を除いた形でも、短い行を比べる。
function isShortPrivateLine(line: string): boolean {
  const candidates = [
    line,
    line.replace(/^\s*[-+>|]/u, ""),
    line.replace(/^.*?\d+\s*[:|\t→-]/u, ""),
  ];
  return candidates.some((candidate) => shortLines.has(normalizeLine(candidate)));
}

function privateLines(
  lines: readonly string[],
  isQuote: (line: string, index: number) => boolean = quotesPrivateContent,
): boolean[] {
  ensureIndex();
  const hits = lines.map((line, index) => isQuote(line, index));
  // 短い行はどこにでもあるため、一致した行に続くときだけ、同じ引用の一部とみなす。
  const spread = (from: number, step: 1 | -1): void => {
    for (let index = from + step; index >= 0 && index < lines.length; index += step) {
      if (hits[index]) return;
      if (!lines[index].trim()) continue;
      if (!isShortPrivateLine(lines[index])) return;
      hits[index] = true;
    }
  };
  hits
    .flatMap((hit, index) => (hit ? [index] : []))
    .forEach((index) => {
      spread(index, 1);
      spread(index, -1);
    });
  return hits;
}

/** 1-based numbers of the lines of `text` that quote a private repository. */
export function privateContentLines(text: string): number[] {
  if (!hasPrivateRepos() || !text) return [];
  return privateLines(text.split("\n")).flatMap((hit, index) => (hit ? [index + 1] : []));
}

/** Windows of `text` that a private repository also has, to look up in the public files. */
export function privateContentFragments(text: string): Set<string> {
  const fragments = new Set<string>();
  if (!hasPrivateRepos() || !text) return fragments;
  ensureIndex();
  for (const raw of text.split("\n")) {
    if (!quotesPrivateContent(raw)) continue;
    const line = normalizeLine(raw);
    for (const { start, size } of matchedWindows(line))
      fragments.add(line.slice(start, start + size));
  }
  return fragments;
}

/**
 * Lines of `text` (1-based) that quote a private repository with at least one window that is not in
 * `publicFragments`, and the quoted parts without white space. The parts must not be recorded.
 */
export function privateContentQuotes(
  text: string,
  publicFragments: ReadonlySet<string>,
): { line: number; fragments: string[] }[] {
  if (!hasPrivateRepos() || !text) return [];
  const lines = text.split("\n");
  const quoted = new Map<number, string[]>();
  const hits = privateLines(lines, (raw, index) => {
    if (!quotesPrivateContent(raw)) return false;
    const line = normalizeLine(raw);
    const spans: { start: number; end: number }[] = [];
    for (const { start, size } of matchedWindows(line)) {
      if (publicFragments.has(line.slice(start, start + size))) continue;
      const last = spans.at(-1);
      if (last && start <= last.end) last.end = Math.max(last.end, start + size);
      else spans.push({ start, end: start + size });
    }
    if (spans.length === 0) return false;
    quoted.set(
      index,
      spans.map(({ start, end }) => line.slice(start, end)),
    );
    return true;
  });
  return hits.flatMap((hit, index) =>
    hit ? [{ line: index + 1, fragments: quoted.get(index) ?? [normalizeLine(lines[index])] }] : [],
  );
}

/**
 * The members of `fragments` that `text` has, compared like the private content is. `text` may be
 * the whole content of a repository, so it is read once however many fragments there are.
 */
export function fragmentsInText(text: string, fragments: ReadonlySet<string>): Set<string> {
  const found = new Set<string>();
  if (!text || fragments.size === 0) return found;
  const sizes = [...new Set([...fragments].map((fragment) => fragment.length))];
  const first = new Uint8Array(0x10000);
  const second = new Uint8Array(0x10000);
  for (const fragment of fragments) {
    first[fragment.charCodeAt(0)] = 1;
    second[fragment.charCodeAt(1)] = 1;
  }
  // 改行は残し、行をまたぐ一致を作らない。
  const normalized = text.replace(/\\[nrt]|\\|[^\S\n]+/gu, "");
  for (let start = 0; start + 1 < normalized.length; start++) {
    if (!first[normalized.charCodeAt(start)] || !second[normalized.charCodeAt(start + 1)]) continue;
    for (const size of sizes) {
      const window = normalized.slice(start, start + size);
      if (fragments.has(window)) found.add(window);
    }
  }
  return found;
}

// Markdown の構造（見出しの番号・箇条書き・表の列数）を保ち、記録の検査と表示を壊さない。
function markdownNotice(line: string): string {
  if (/^\s*\|/u.test(line)) {
    const cells = line.replace(/\\\|/gu, "").trim().replace(/^\|/u, "").replace(/\|$/u, "");
    return `| ${cells
      .split("|")
      .map(() => PRIVATE_CONTENT_NOTICE)
      .join(" | ")} |`;
  }
  const prefix = /^(?:#{1,6}\s+(?:\d+\.)*\s*|\s*(?:[-*+]|\d+\.)\s+|\s*>\s*|\s+)/u.exec(line)?.[0];
  return `${prefix ?? ""}${PRIVATE_CONTENT_NOTICE}`;
}

/**
 * Replace the lines that quote a private repository with {@link PRIVATE_CONTENT_NOTICE}. With
 * `markdown`, every replaced line keeps its heading, list or table structure.
 */
export function maskPrivateRepoText(text: string, options: { markdown?: boolean } = {}): string {
  if (!hasPrivateRepos() || !text) return text;
  const lines = text.split("\n");
  const hits = privateLines(lines);
  if (!hits.includes(true)) return text;
  return lines
    .flatMap((line, index) => {
      if (!hits[index]) return [line];
      if (options.markdown) {
        const notice = markdownNotice(line);
        // 続けて省いた段落と箇条書きは 1 行にまとめる。
        const repeated =
          index > 0 && hits[index - 1] && markdownNotice(lines[index - 1]) === notice;
        return repeated && !notice.startsWith("|") ? [] : [notice];
      }
      return index > 0 && hits[index - 1] ? [] : [PRIVATE_CONTENT_NOTICE];
    })
    .join("\n");
}

/** Apply {@link maskPrivateRepoText} to the body of a Markdown document, not its frontmatter. */
export function maskPrivateRepoMarkdown(content: string): string {
  if (!hasPrivateRepos()) return content;
  const frontmatter = /^---\r?\n[\s\S]*?\r?\n---(?=\r?\n|$)/u.exec(content)?.[0] ?? "";
  const body = content.slice(frontmatter.length);
  return `${frontmatter}${maskPrivateRepoText(body, { markdown: true })}`;
}

/**
 * One-line reason of a stop. The part before the first colon is written by the runner and tells
 * what failed, so it stays when the rest is omitted.
 */
export function maskPrivateRepoReason(reason: string): string {
  const masked = maskPrivateRepoText(reason);
  if (masked !== PRIVATE_CONTENT_NOTICE) return masked;
  const head = /^([^:\n]{1,80}):/u.exec(reason)?.[1];
  return head && privateContentLines(head).length === 0 ? `${head}: ${masked}` : masked;
}

// 場所・コマンドを表す値は、runner が読み戻して照合に使うため置き換えない。
const IDENTIFIER_KEYS = new Set(["path", "target", "command", "value", "file"]);
const ASCII_TOKEN = /^[\x21-\x7e]*$/u;

function mapRecordTexts<T>(value: T, replace: (text: string) => string): T {
  const visit = (item: unknown, key?: string): unknown => {
    if (typeof item === "string") {
      if ((key && IDENTIFIER_KEYS.has(key)) || ASCII_TOKEN.test(item)) return item;
      return replace(item);
    }
    if (Array.isArray(item)) return item.map((entry) => visit(entry, key));
    if (item && typeof item === "object" && Object.getPrototypeOf(item) === Object.prototype) {
      return Object.fromEntries(
        Object.entries(item).map(([name, entry]) => [name, visit(entry, name)]),
      );
    }
    return item;
  };
  return visit(value) as T;
}

/** Apply {@link maskPrivateRepoText} to the free-text values of a JSON-compatible record. */
export function maskPrivateRepoValue<T>(value: T): T {
  if (!hasPrivateRepos()) return value;
  return mapRecordTexts(value, (text) => maskPrivateRepoText(text));
}

/** The free-text values that {@link maskPrivateRepoValue} would change. */
export function privateRecordTexts(value: unknown): string[] {
  const texts: string[] = [];
  if (!hasPrivateRepos()) return texts;
  mapRecordTexts(value, (text) => {
    if (maskPrivateRepoText(text) !== text) texts.push(text);
    return text;
  });
  return texts;
}
