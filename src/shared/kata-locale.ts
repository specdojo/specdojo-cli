import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

// kata（rulebook・standard・recipe・sample・template）の言語の選択。設定の最上位の
// `kata_locale` で選び、指定の言語の variant が無い文書は既定の `ja` に戻る。
// CLI の出力や project の文書の置き場所（`docs/ja/projects/`）の言語とは独立させる。

export const KATA_LOCALES = ["ja", "en"] as const;
export type KataLocale = (typeof KATA_LOCALES)[number];
export const DEFAULT_KATA_LOCALE: KataLocale = "ja";

export function isKataLocale(value: unknown): value is KataLocale {
  return typeof value === "string" && (KATA_LOCALES as readonly string[]).includes(value);
}

export function invalidKataLocaleMessage(value: unknown, source: string): string {
  return `Invalid ${source}: kata_locale must be one of ${KATA_LOCALES.join(" | ")} (got ${JSON.stringify(value)})`;
}

// init の対話入力と `--kata-locale` の値を検証する。空は既定値とする。
export function parseKataLocaleOption(value: string | undefined, source: string): KataLocale {
  const normalized = value?.trim().toLowerCase() ?? "";
  if (normalized === "") return DEFAULT_KATA_LOCALE;
  if (isKataLocale(normalized)) return normalized;
  throw new Error(invalidKataLocaleMessage(value, source));
}

type CachedLocale = { mtimeMs: number; size: number; locale: KataLocale };
const localeCache = new Map<string, CachedLocale>();

// kata の解決は 1 回のコマンドで何百回も呼ばれるため、loadConfig（.env 読み込み・
// 外部 project の警告などの副作用を持つ）を通さず、設定の該当キーだけを読む。
// ファイルの更新を検知できるよう、mtime と size で cache を無効化する。
export function readKataLocale(repositoryRoot: string): KataLocale {
  const configPath = join(resolve(repositoryRoot), ".specdojo", "specdojo.config.json");
  if (!existsSync(configPath)) return DEFAULT_KATA_LOCALE;
  const stat = statSync(configPath);
  const cached = localeCache.get(configPath);
  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
    return cached.locale;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(configPath, "utf8"));
  } catch (error) {
    throw new Error(`Invalid ${configPath}: ${(error as Error).message}`, { cause: error });
  }
  const value =
    typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>).kata_locale
      : undefined;
  if (value !== undefined && !isKataLocale(value)) {
    throw new Error(invalidKataLocaleMessage(value, configPath));
  }
  const locale = value ?? DEFAULT_KATA_LOCALE;
  localeCache.set(configPath, { mtimeMs: stat.mtimeMs, size: stat.size, locale });
  return locale;
}
