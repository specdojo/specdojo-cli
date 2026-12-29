import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { load } from "../shared/yaml.js";
import { readSpecdojoNamespace } from "./frontmatter-namespace.js";

export type TranslationStatus = "fresh" | "stale" | "missing-translated-from" | "source-missing";

export interface TranslationStalenessRow {
  translation: string;
  source: string;
  status: TranslationStatus;
  sourceHash?: string;
  date?: string;
}

export interface TranslationStalenessOptions {
  /** docs 直下の言語ディレクトリ名。省略時は `.specdojo/index-config.yaml` の `locales` から決める。 */
  locales?: string[];
  /** 正本の言語。省略時は `ja`。`translated_from.locale` があればそちらを優先する。 */
  sourceLocale?: string;
  docsDir?: string;
}

export const DEFAULT_SOURCE_LOCALE = "ja";

/** 翻訳元の版として記録する、原文の SHA-256。 */
export function translationSourceHash(source: string): string {
  // Windows の CRLF の checkout でも、LF で記録したハッシュと比べられるよう改行をそろえる。
  return createHash("sha256").update(source.replace(/\r\n?/g, "\n")).digest("hex");
}

const INDEX_CONFIG_REL = ".specdojo/index-config.yaml";

export function loadLocales(repoRoot: string): string[] {
  const configPath = join(repoRoot, INDEX_CONFIG_REL);
  if (!existsSync(configPath)) return [];
  const parsed: unknown = load(readFileSync(configPath, "utf8"));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
  const locales = (parsed as { locales?: unknown }).locales;
  if (!Array.isArray(locales)) return [];
  return locales.filter((value): value is string => typeof value === "string");
}

function listFiles(dir: string, extensions: string[]): string[] {
  if (!existsSync(dir)) return [];
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listFiles(full, extensions));
    else if (entry.isFile() && extensions.includes(extname(entry.name))) files.push(full);
  }
  return files.sort();
}

type TranslationRecord = Record<string, unknown>;

function asRecord(value: unknown): TranslationRecord {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as TranslationRecord)
    : {};
}

/** frontmatter に書けない翻訳（YAML と exec-templates）の、翻訳元の版の一覧。 */
export const TRANSLATED_FROM_FILE = "translated-from.yaml";

function readTranslationList(localeRoot: string): TranslationRecord {
  const path = join(localeRoot, TRANSLATED_FROM_FILE);
  return existsSync(path) ? asRecord(asRecord(load(readFileSync(path, "utf8"))).files) : {};
}

function toPosix(path: string): string {
  return path.split("\\").join("/");
}

function classify(
  repoRoot: string,
  translation: string,
  source: string,
  sourceHash: string | undefined,
  date: string | undefined,
): TranslationStalenessRow {
  const base = { translation, source, sourceHash, date };
  if (!existsSync(join(repoRoot, source))) return { ...base, status: "source-missing" };
  if (
    !sourceHash ||
    !/^[a-f0-9]{64}$/.test(sourceHash) ||
    !date ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date)
  ) {
    return { ...base, status: "missing-translated-from" };
  }
  const currentHash = translationSourceHash(readFileSync(join(repoRoot, source), "utf8"));
  return { ...base, status: sourceHash === currentHash ? "fresh" : "stale" };
}

// 正本のファイル全体のハッシュを翻訳時の記録と比較する。
export function checkTranslationStaleness(
  repoRoot: string,
  options: TranslationStalenessOptions = {},
): TranslationStalenessRow[] {
  const docsDir = options.docsDir ?? "docs";
  const defaultSource = options.sourceLocale ?? DEFAULT_SOURCE_LOCALE;
  const locales = options.locales ?? loadLocales(repoRoot);
  const rows: TranslationStalenessRow[] = [];
  for (const locale of locales) {
    if (locale === defaultSource) continue;
    const localeRoot = join(repoRoot, docsDir, locale);
    const listed = readTranslationList(localeRoot);
    for (const file of listFiles(localeRoot, [".md", ".yaml", ".yml"])) {
      const translation = toPosix(relative(repoRoot, file));
      const rel = toPosix(relative(localeRoot, file));
      if (rel === TRANSLATED_FROM_FILE) continue;
      const isMarkdown = rel.endsWith(".md");
      // YAML は、正本に同じパスがあるか一覧に載っているものだけを翻訳とみなす。
      if (
        !isMarkdown &&
        !(rel in listed) &&
        !existsSync(join(repoRoot, docsDir, defaultSource, rel))
      ) {
        continue;
      }
      const from = isMarkdown
        ? readSpecdojoNamespace(readFileSync(file, "utf8")).translated_from
        : undefined;
      const record = asRecord(from ?? listed[rel]);
      const sourceLocale =
        typeof record.locale === "string" && record.locale.length > 0
          ? record.locale
          : defaultSource;
      const sourceHash = typeof record.source_hash === "string" ? record.source_hash : undefined;
      const date =
        typeof record.date === "string"
          ? record.date
          : record.date instanceof Date && !Number.isNaN(record.date.valueOf())
            ? record.date.toISOString().slice(0, 10)
            : undefined;
      const source = `${docsDir}/${sourceLocale}/${rel}`;
      rows.push(classify(repoRoot, translation, source, sourceHash, date));
    }
  }
  return rows;
}

function describeRow(row: TranslationStalenessRow): string {
  const parts = [
    `translation: ${row.translation}`,
    `source: ${row.source}`,
    `translated_from.source_hash: ${row.sourceHash ?? "-"}`,
    `translated_from.date: ${row.date ?? "-"}`,
  ];
  return `[${row.status}] ${parts.join(" | ")}`;
}

export function formatTranslationStaleness(rows: TranslationStalenessRow[]): string {
  const stale = rows.filter((row) => row.status === "stale");
  const others = rows.filter((row) => row.status !== "stale" && row.status !== "fresh");
  const fresh = rows.length - stale.length - others.length;
  const lines = [
    `Translations: ${rows.length} (stale ${stale.length}, other ${others.length}, fresh ${fresh})`,
    ...[...stale, ...others].map(describeRow),
  ];
  if (stale.length > 0) {
    lines.push("Review source changes with: git log -p --since=<translated_from.date> -- <source>");
  }
  return lines.join("\n") + "\n";
}
