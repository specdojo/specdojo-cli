import {
  existsSync,
  globSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { load } from "../shared/yaml.js";
import { getProjectRegisterPath, loadConfig } from "../shared/specdojo-config.js";
import { readSpecdojoNamespace } from "./frontmatter-namespace.js";
import {
  resolveWorkingKataRepository,
  specdojoDirectoryPaths,
  specdojoReferencePath,
  type SpecdojoResolutionRoots,
} from "./template-resolution.js";
import { parsePracticeId } from "../shared/practice-id.js";
import { assertDocIndexSchema } from "./doc-index-schema.js";

export interface DocIndex {
  version: number;
  // id → path  or  id → "path:line" (1-based line number)
  // 言語別（localized）を持つ ID は既定言語のパスを格納する（後方互換）。
  entries: Record<string, string>;
  // 同一論理 ID を複数言語で持つ場合の言語別パス。id → { locale → path }。
  // 言語スコープが有効（config.locales 設定時）かつ言語別文書が存在する場合のみ出力する。
  localized?: Record<string, Record<string, string>>;
}

export type DocIndexReplaceFormat = "markdown" | "path";
export type DocIndexMissingMode = "keep" | "marker";

export interface ReplaceDocIndexRefsOptions {
  format?: DocIndexReplaceFormat;
  missing?: DocIndexMissingMode;
  missingMarker?: string;
  // 参照元ファイルの言語。指定時は同一言語の variant を優先解決し、
  // 無ければ既定言語（entries）へフォールバックする。
  lang?: string;
}

export interface ReplaceDocIndexRefsResult {
  content: string;
  missingIds: string[];
}

export interface CollectFromSpec {
  field: string; // dot-separated path to the target field (arrays auto-expanded)
  // e.g. "viewpoints", "groups.deliverables"
  id_field?: string; // field name for the document ID within each item (default: 'id')
  path_field?: string; // field name for the referenced path within each item (default: 'path')
}

export interface NestedIdFile {
  file: string; // path or glob relative to repo root
  collect_from: CollectFromSpec[];
}

export interface IndexConfig {
  nested_id_files?: NestedIdFile[];
  // 言語スコープを有効化するロケール一覧（docs ルート直下のディレクトリ名）。
  // 例: ["ja", "en"]。設定した言語ディレクトリ配下の文書は、同一論理 ID を
  // 言語ごとに1件ずつ持てる（言語をまたぐ同一 ID は variant として扱い衝突にしない）。
  // 未設定時は言語スコープ無効（従来どおり Unit 全体で ID を一意にする）。
  locales?: string[];
}

export interface DocIndexCollectionOptions {
  resourceRoots?: SpecdojoResolutionRoots;
  // docs site の package 文書ステージングは別責務のため、呼び出し側が明示的に除外できる。
  includeBundledKata?: boolean;
}

const SKIP_DIRS = new Set(["node_modules", "dist", ".vitepress", "out"]);
const FILE_RE = /\.(md|yaml|yml)$/;
const DOC_ID_RE = /^[a-z][a-z0-9:_-]+$/;
const KATA_RELATIVE_DIRS = [
  "docs/ja/specdojo/rulebooks",
  "docs/ja/specdojo/standards",
  "docs/ja/specdojo/recipes",
  "docs/ja/specdojo/samples",
  "docs/ja/specdojo/templates",
] as const;

class DuplicateDocIdError extends Error {}

// 言語スコープ対応の ID 収集器。id ごとに、言語中立（neutral）と言語別（byLocale）を
// 別管理する。同一スコープ内の重複はエラー、言語をまたぐ同一 ID は variant として許容する。
interface IdSource {
  path: string;
}
interface IdRecord {
  neutral: IdSource[];
  byLocale: Map<string, IdSource[]>;
}
type IdCollector = Map<string, IdRecord>;

// scanRelPath（scan ルート相対）先頭ディレクトリが locales に含まれればそのロケール、
// そうでなければ言語中立（null）を返す。locales 空なら常に中立（従来動作）。
function localeOfScanPath(scanRelPath: string, locales: Set<string>): string | null {
  if (locales.size === 0) return null;
  const first = scanRelPath.split("/")[0];
  return locales.has(first) ? first : null;
}

function addId(collector: IdCollector, id: string, path: string, locale: string | null): void {
  let record = collector.get(id);
  if (!record) {
    record = { neutral: [], byLocale: new Map() };
    collector.set(id, record);
  }

  if (locale === null) {
    if (!record.neutral.some((source) => source.path === path)) record.neutral.push({ path });
    return;
  }

  const sources = record.byLocale.get(locale) ?? [];
  if (!sources.some((source) => source.path === path)) sources.push({ path });
  record.byLocale.set(locale, sources);
}

function sourcePaths(record: IdRecord): string[] {
  return [
    ...record.neutral.map((source) => source.path),
    ...[...record.byLocale.values()].flatMap((sources) => sources.map((source) => source.path)),
  ].sort();
}

// 重複は走査中に即時エラーにせず、スコープ全体を収集してから判定する。
// これにより 3 件以上衝突した場合もエラーへ全ファイルパスを表示できる。
function assertNoDuplicateIds(collector: IdCollector): void {
  for (const [id, record] of collector) {
    if (record.neutral.length > 0 && record.byLocale.size > 0) {
      throw new DuplicateDocIdError(
        `Duplicate document ID "${id}": ${sourcePaths(record).join(", ")} (mixed language-neutral and localized)`,
      );
    }
    if (record.neutral.length > 1) {
      throw new DuplicateDocIdError(
        `Duplicate document ID "${id}": ${sourcePaths(record).join(", ")}`,
      );
    }
    for (const [locale, sources] of record.byLocale) {
      if (sources.length > 1) {
        throw new DuplicateDocIdError(
          `Duplicate document ID "${id}" in locale "${locale}": ${sources
            .map((source) => source.path)
            .sort()
            .join(", ")}`,
        );
      }
    }
  }
}

// 収集器から出力用の { entries（既定言語のフラット map）, localized } を構築する。
function buildIndexMaps(
  collector: IdCollector,
  localeOrder: string[],
): { entries: Record<string, string>; localized: Record<string, Record<string, string>> } {
  const entries: Record<string, string> = {};
  const localized: Record<string, Record<string, string>> = {};

  for (const id of [...collector.keys()].sort()) {
    const record = collector.get(id)!;
    if (record.neutral.length > 0) {
      entries[id] = record.neutral[0].path;
      continue;
    }
    const localeMap: Record<string, string> = {};
    for (const locale of [...record.byLocale.keys()].sort()) {
      localeMap[locale] = record.byLocale.get(locale)![0].path;
    }
    localized[id] = localeMap;
    const defaultLocale =
      localeOrder.find((locale) => record.byLocale.has(locale)) ?? Object.keys(localeMap)[0];
    entries[id] = localeMap[defaultLocale];
  }

  return { entries, localized };
}

// ---- Markdown frontmatter ----------------------------------------------

function extractIdFromMarkdown(content: string): string | undefined {
  // Markdown frontmatter の id は `specdojo:` 名前空間配下にある。
  const id = readSpecdojoNamespace(content).id;
  return typeof id === "string" ? id.trim() : undefined;
}

// ---- YAML top-level id -------------------------------------------------

export function extractTopLevelId(parsed: unknown): string | undefined {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
  const record = parsed as Record<string, unknown>;
  const id = record["id"];
  if (typeof id === "string" && DOC_ID_RE.test(id)) return id;
  // OpenAPI / AsyncAPI 形式（ifx-* 等）はトップレベルに独自キーを置けないため、
  // specdojo:document-metadata-standard に従い x-spec-meta.id をメタ情報の正本とする。
  const specMeta = record["x-spec-meta"];
  if (specMeta && typeof specMeta === "object" && !Array.isArray(specMeta)) {
    const nestedId = (specMeta as Record<string, unknown>)["id"];
    if (typeof nestedId === "string" && DOC_ID_RE.test(nestedId)) return nestedId;
  }
  return undefined;
}

// ---- dot-path resolution (arrays auto-expanded) ------------------------

function resolveItems(obj: unknown, fieldPath: string[]): unknown[] {
  if (fieldPath.length === 0) {
    if (Array.isArray(obj)) return obj;
    return obj !== undefined && obj !== null ? [obj] : [];
  }
  if (Array.isArray(obj)) {
    return obj.flatMap((item) => resolveItems(item, fieldPath));
  }
  if (!obj || typeof obj !== "object") return [];
  const [head, ...rest] = fieldPath;
  return resolveItems((obj as Record<string, unknown>)[head], rest);
}

// ---- line number lookup ------------------------------------------------

function findIdLine(lines: string[], id: string, idKey: string = "id"): number {
  const escaped = idKey.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`^\\s*(?:-\\s+)?${escaped}:\\s*(.+)$`);
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(re);
    if (m && m[1].trim() === id) {
      return i + 1; // 1-based
    }
  }
  return 1;
}

// ---- nested id collection ----------------------------------------------

function collectFromFields(
  parsed: unknown,
  specs: CollectFromSpec[],
  fileRelPath: string,
  content: string,
  collector: IdCollector,
  locale: string | null,
): void {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
  const lines = content.split("\n");

  for (const spec of specs) {
    const idKey = spec.id_field ?? "id";
    const pathKey = spec.path_field ?? "path";
    const fieldPath = spec.field.split(".");
    const items = resolveItems(parsed, fieldPath);

    for (const item of items) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const itemRec = item as Record<string, unknown>;
      const id = itemRec[idKey];
      if (typeof id !== "string" || !DOC_ID_RE.test(id)) continue;

      const pathVal = itemRec[pathKey];
      if (typeof pathVal === "string" && pathVal.trim()) {
        // item has a path field → use it as the index target (no line number)
        addId(collector, id, pathVal.trim(), locale);
      } else {
        // no path → use file:line
        const lineNum = findIdLine(lines, id, idKey);
        addId(collector, id, `${fileRelPath}:${lineNum}`, locale);
      }
    }
  }
}

// ---- file scanning -----------------------------------------------------

function scanFile(
  fullPath: string,
  rootDir: string,
  referenceRoots: Pick<SpecdojoResolutionRoots, "repositoryRoot" | "projectId" | "workingKataRepo">,
  collector: IdCollector,
  nestedMap: Map<string, CollectFromSpec[]>,
  locales: Set<string>,
  localeOverride?: string,
): void {
  // nestedMap keys are rootDir-relative; entry values are repoRoot-relative (or <repo>:<path>)
  const scanRelPath = relative(rootDir, fullPath).replace(/\\/g, "/");
  const entryPath = specdojoReferencePath(fullPath, referenceRoots);
  const locale = localeOverride ?? localeOfScanPath(scanRelPath, locales);
  const isYaml = !fullPath.endsWith(".md");
  try {
    const content = readFileSync(fullPath, "utf8");
    if (isYaml) {
      const parsed = load(content);
      const topId = extractTopLevelId(parsed);
      if (topId) addId(collector, topId, entryPath, locale);
      const specs = nestedMap.get(scanRelPath);
      if (specs && specs.length > 0) {
        collectFromFields(parsed, specs, entryPath, content, collector, locale);
      }
    } else {
      const id = extractIdFromMarkdown(content);
      if (id && DOC_ID_RE.test(id)) addId(collector, id, entryPath, locale);
    }
  } catch (error) {
    if (error instanceof DuplicateDocIdError) throw error;
    // ignore unreadable / unparseable files
  }
}

function walkDir(
  dir: string,
  rootDir: string,
  referenceRoots: Pick<SpecdojoResolutionRoots, "repositoryRoot" | "projectId" | "workingKataRepo">,
  collector: IdCollector,
  nestedMap: Map<string, CollectFromSpec[]>,
  locales: Set<string>,
  localeOverride?: string,
): void {
  let items: string[];
  try {
    items = readdirSync(dir);
  } catch {
    return;
  }
  for (const item of items) {
    if (item.startsWith(".")) continue;
    const full = join(dir, item);
    if (SKIP_DIRS.has(item)) continue;
    if (item === "generated" && !isControlsGeneratedDir(full, rootDir)) continue;
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) {
      walkDir(full, rootDir, referenceRoots, collector, nestedMap, locales, localeOverride);
    } else if (FILE_RE.test(item)) {
      scanFile(full, rootDir, referenceRoots, collector, nestedMap, locales, localeOverride);
    }
  }
}

// generated/ は原則として索引対象外だが、controls 配下の管理ビューは文書 ID の正式な
// 解決先として扱う。特に project-register/generated/pjr-index.md は個票から生成される
// プロジェクト登録台帳の本体であり、追跡対象の案内ページを必要としない。
function isControlsGeneratedDir(dir: string, rootDir: string): boolean {
  const rel = relative(rootDir, dir).replace(/\\/g, "/");
  return /(?:^|\/)controls(?:\/[^/]+)*\/generated$/.test(rel);
}

// index build 単独実行時に controls の生成物が欠落しても、未解決 ID のまま成功させない。
// 通常の `specdojo build` は register build → index build の順なので、この検査を満たす。
// 設定の `projects` にある project の登録簿（base_path + project_register_path）だけを検査する。
// `external_projects` や設定に無い project の登録簿は、register build が一覧を作らないため飛ばす。
// 設定が無い・読めない・登録簿を持つ project が無いときは null を返し、従来どおり全件を検査する。
function configuredRegisterDirs(repoRoot: string): Set<string> | null {
  try {
    const { config } = loadConfig(repoRoot);
    if (!config) return null;
    const dirs = new Set<string>();
    for (const project of Object.values(config.projects)) {
      const rel = getProjectRegisterPath(project);
      if (rel) dirs.add(resolve(repoRoot, rel));
    }
    return dirs.size > 0 ? dirs : null;
  } catch {
    return null;
  }
}

export function assertControlGeneratedIndexes(
  rootDir: string,
  repoRoot: string = dirname(rootDir),
): void {
  const missing: string[] = [];
  const configured = configuredRegisterDirs(repoRoot);

  const visit = (dir: string): void => {
    let items: string[];
    try {
      items = readdirSync(dir);
    } catch {
      return;
    }

    const rel = relative(rootDir, dir).replace(/\\/g, "/");
    if (/(?:^|\/)controls\/project-register$/.test(rel)) {
      if (configured && !configured.has(resolve(dir))) return;
      const generatedIndex = join(dir, "generated", "pjr-index.md");
      let valid = false;
      if (existsSync(generatedIndex)) {
        try {
          const id = readSpecdojoNamespace(readFileSync(generatedIndex, "utf8")).id;
          valid = typeof id === "string" && id.endsWith(":pjr-index");
        } catch {
          valid = false;
        }
      }
      if (!valid) missing.push(relative(rootDir, generatedIndex));
      return;
    }

    for (const item of items) {
      if (item.startsWith(".") || SKIP_DIRS.has(item) || item === "generated") continue;
      const full = join(dir, item);
      try {
        if (statSync(full).isDirectory()) visit(full);
      } catch {
        // unreadable entries are ignored consistently with the main scanner
      }
    }
  };

  visit(rootDir);
  if (missing.length > 0) {
    throw new Error(
      `Generated project register index is missing or invalid: ${missing.join(", ")}\n` +
        "Run: specdojo register build before specdojo index build",
    );
  }
}

// ---- config loading ----------------------------------------------------

const DEFAULT_CONFIG_REL = ".specdojo/index-config.yaml";

function loadIndexConfig(repoRoot: string, configPath?: string): IndexConfig {
  const p = join(repoRoot, configPath ?? DEFAULT_CONFIG_REL);
  if (!existsSync(p)) return {};
  try {
    const parsed = load(readFileSync(p, "utf8"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as IndexConfig;
    }
  } catch {
    // ignore
  }
  return {};
}

// ---- public API --------------------------------------------------------

// Scans docs and returns { entries, localized } without writing a file.
// Used both by buildDocIndex and by validators that need a fresh ID universe
// (avoids depending on a possibly-stale .specdojo/doc-index.json).
export function collectDocIndex(
  rootDir: string,
  repoRoot: string,
  configPath?: string,
  options: DocIndexCollectionOptions = {},
): { entries: Record<string, string>; localized: Record<string, Record<string, string>> } {
  const config = loadIndexConfig(repoRoot, configPath);

  // Build nested map: scan-root-relative path → collect_from specs
  // Config `file` values are repo-root-relative; convert to scan-root-relative
  const nestedMap = new Map<string, CollectFromSpec[]>();
  for (const entry of config.nested_id_files ?? []) {
    if (entry.file && Array.isArray(entry.collect_from)) {
      for (const file of globSync(entry.file, { cwd: repoRoot })) {
        const scanRelPath = relative(rootDir, join(repoRoot, file)).replace(/\\/g, "/");
        nestedMap.set(scanRelPath, entry.collect_from);
      }
    }
  }

  const localeOrder = (config.locales ?? []).filter(
    (locale): locale is string => typeof locale === "string" && locale.length > 0,
  );
  const locales = new Set(localeOrder);

  const repositoryCollector: IdCollector = new Map();
  walkDir(
    rootDir,
    rootDir,
    { repositoryRoot: repoRoot, workingKataRepo: null },
    repositoryCollector,
    nestedMap,
    locales,
  );
  assertNoDuplicateIds(repositoryCollector);

  // resolver が返す package 側と宣言済み本体リポジトリ側の ejectable kata ディレクトリだけを走査する。
  // 利用リポジトリ側は rootDir の走査に含まれるため除外し、node_modules 全体は辿らない。
  const resourceRoots = options.resourceRoots ?? {};
  const roots = { ...resourceRoots, repositoryRoot: resourceRoots.repositoryRoot ?? repoRoot };
  const bundledCollector: IdCollector = new Map();
  const workingCollector: IdCollector = new Map();
  // 本体リポジトリを探すと repoRoot の設定を読み、その警告が画面に出る。使わないときは探さない。
  const workingKataRepo =
    options.includeBundledKata === false ? null : resolveWorkingKataRepository(roots);
  const keepSpecdojoKataOnly = (collector: IdCollector): void => {
    for (const id of collector.keys()) {
      try {
        const authority = parsePracticeId(id).authority;
        if (authority && authority !== "specdojo") collector.delete(id);
      } catch {
        collector.delete(id);
      }
    }
  };
  if (options.includeBundledKata !== false) {
    const defaultKataLocale = locales.has("ja") ? "ja" : undefined;
    for (const relativeDir of KATA_RELATIVE_DIRS) {
      const repositoryDir = resolve(roots.repositoryRoot, relativeDir);
      const bundledDirs = specdojoDirectoryPaths(relativeDir, {
        ...roots,
        workingKataRepo: null,
      }).filter((directory) => resolve(directory) !== repositoryDir);
      for (const bundledDir of bundledDirs) {
        walkDir(
          bundledDir,
          bundledDir,
          { repositoryRoot: repoRoot, workingKataRepo: null },
          bundledCollector,
          new Map(),
          locales,
          defaultKataLocale,
        );
      }
      if (workingKataRepo) {
        const workingDir = resolve(workingKataRepo.root, relativeDir);
        if (
          existsSync(workingDir) &&
          resolve(workingDir) !== repositoryDir &&
          !bundledDirs.some((directory) => resolve(directory) === resolve(workingDir))
        ) {
          walkDir(
            workingDir,
            workingDir,
            { repositoryRoot: repoRoot, workingKataRepo },
            workingCollector,
            new Map(),
            locales,
            defaultKataLocale,
          );
        }
      }
    }
  }
  keepSpecdojoKataOnly(bundledCollector);
  keepSpecdojoKataOnly(workingCollector);
  assertNoDuplicateIds(bundledCollector);
  assertNoDuplicateIds(workingCollector);

  // 同一 ID が複数スコープにある場合は「利用リポジトリ → 宣言済み本体リポジトリ → 同梱」を採用する。
  // 走査順ではなくスコープで優先順位を決めるため、結果は決定的になる。
  const mergedCollector: IdCollector = new Map(bundledCollector);
  for (const [id, record] of workingCollector) mergedCollector.set(id, record);
  for (const [id, record] of repositoryCollector) mergedCollector.set(id, record);
  return buildIndexMaps(mergedCollector, localeOrder);
}

// Scans docs and returns the flat id → path entries (default locale per id).
export function collectDocIndexEntries(
  rootDir: string,
  repoRoot: string,
  configPath?: string,
  options: DocIndexCollectionOptions = {},
): Record<string, string> {
  return collectDocIndex(rootDir, repoRoot, configPath, options).entries;
}

export function buildDocIndex(
  rootDir: string,
  outputPath: string,
  repoRoot: string,
  configPath?: string,
  options: DocIndexCollectionOptions = {},
): { count: number } {
  const { entries, localized } = collectDocIndex(rootDir, repoRoot, configPath, options);

  const index: DocIndex = {
    version: 1,
    entries,
    ...(Object.keys(localized).length > 0 ? { localized } : {}),
  };

  // schema を通らない形は書かない（拡張・docs site・CLI が同じ形を読むため）。
  assertDocIndexSchema(index, outputPath);

  const outDir = dirname(outputPath);
  if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
  writeFileSync(outputPath, JSON.stringify(index, null, 2), "utf8");
  return { count: Object.keys(entries).length };
}

export function lookupDocIndex(id: string, indexPath: string): string | undefined {
  if (!existsSync(indexPath)) return undefined;
  const data = JSON.parse(readFileSync(indexPath, "utf8")) as DocIndex;
  return data.entries[id];
}

function readDocIndex(indexPath: string): DocIndex | null {
  if (!existsSync(indexPath)) return null;
  return JSON.parse(readFileSync(indexPath, "utf8")) as DocIndex;
}

/** The id → path entries of a built index file, or an empty map when the file is absent. */
export function readDocIndexEntries(indexPath: string): Record<string, string> {
  return readDocIndex(indexPath)?.entries ?? {};
}

function replacementForResolvedRef(
  id: string,
  title: string | undefined,
  path: string,
  format: DocIndexReplaceFormat,
): string {
  // path format: emit the canonical repo-relative path verbatim (tools/agents open it
  // from the run CWD). markdown format: emit a root-relative link (leading slash) so it
  // resolves against the site/repo root from any file depth (VitePress resolves a leading
  // slash against srcDir); a bare relative link would break from nested documents.
  if (format === "path") return path;
  const href = path.startsWith("/") ? path : `/${path}`;
  return `[${title ?? id}](${href})`;
}

export function parseWikiRef(rawRef: string): { id: string; title?: string } {
  const separatorIndex = rawRef.indexOf("|");
  if (separatorIndex === -1) return { id: rawRef.trim() };

  const id = rawRef.slice(0, separatorIndex).trim();
  const title = rawRef.slice(separatorIndex + 1).trim();
  return title ? { id, title } : { id };
}

// Matches, in priority order: a fenced code block (3+ backticks/tildes), an
// inline code span (1+ backticks), or a [[id]] wiki reference. Code constructs
// are captured so [[id]] examples inside them stay literal (a rulebook may show
// the [[id|title]] syntax in backticks; those are not real references).
const DOC_REF_OR_CODE =
  /(?<fence>(?<fenceMarker>`{3,}|~{3,})[\s\S]*?\k<fenceMarker>)|(?<inline>(?<inlineMarker>`+)[\s\S]*?\k<inlineMarker>)|\[\[(?<ref>[^\]\n]+)\]\]/g;

export function replaceDocIndexRefs(
  content: string,
  indexPath: string,
  options: ReplaceDocIndexRefsOptions = {},
): ReplaceDocIndexRefsResult {
  const format = options.format ?? "markdown";
  const missing = options.missing ?? "keep";
  const missingMarker = options.missingMarker ?? "_MISSING_";
  const lang = options.lang;
  const index = readDocIndex(indexPath);
  const missingIds = new Set<string>();

  const replaced = content.replace(DOC_REF_OR_CODE, (match, ...args) => {
    const groups = args[args.length - 1] as Record<string, string | undefined>;
    // Code regions: keep verbatim so [[id]] inside them is neither rewritten nor
    // reported as missing.
    if (groups.ref === undefined) return match;

    const { id, title } = parseWikiRef(groups.ref);
    // 参照元の言語が指定されていれば同一言語の variant を優先し、
    // 無ければ既定言語（entries）へフォールバックする。
    const localizedPath = lang ? index?.localized?.[id]?.[lang] : undefined;
    const path = localizedPath ?? index?.entries[id];
    if (path) return replacementForResolvedRef(id, title, path, format);

    missingIds.add(id);
    return missing === "marker" ? missingMarker : match;
  });

  return {
    content: replaced,
    missingIds: [...missingIds],
  };
}
