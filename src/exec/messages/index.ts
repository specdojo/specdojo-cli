import { createTranslator, type PluralMessage, type Translator } from "../../shared/messages.js";
import {
  DEFAULT_OUTPUT_LOCALE,
  OUTPUT_LOCALES,
  type OutputLocale,
} from "../../shared/output-locale.js";
import { getOutputLocale, loadConfig } from "../../shared/specdojo-config.js";
import { en } from "./en.js";
import { ja } from "./ja.js";

export type ExecTranslator = Translator<typeof ja>;
export type ExecMessageKey = keyof typeof ja;

const catalog = { ja, en };
const PLACEHOLDER_RE = /\{([A-Za-z]\w*)\}/gu;

export function execTranslator(locale: OutputLocale = DEFAULT_OUTPUT_LOCALE): ExecTranslator {
  return createTranslator<typeof ja>(catalog, locale);
}

/**
 * Language for text the runner records in results and logs. Recording must not break the block
 * path it reports on, so an unreadable configuration falls back to the default language.
 */
export function execOutputLocale(rootDir?: string): OutputLocale {
  try {
    return getOutputLocale(loadConfig(rootDir).config);
  } catch {
    return DEFAULT_OUTPUT_LOCALE;
  }
}

/** The message in every language, for finding text written under another `output_locale`. */
export function execMessageTexts(key: ExecMessageKey): string[] {
  return OUTPUT_LOCALES.flatMap((locale) => {
    const message: string | PluralMessage = catalog[locale][key];
    return typeof message === "string" ? [message] : [message.one, message.other];
  });
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/]/gu, "\\$&");
}

/**
 * Regular expression source that matches a message in every language, for reading back documents
 * written under another `output_locale`. Placeholders match any text.
 */
export function execMessagePattern(key: ExecMessageKey): string {
  const sources = execMessageTexts(key).map((template) =>
    template.split(PLACEHOLDER_RE).map((part, index) => (index % 2 ? ".+?" : escapeRegExp(part))),
  );
  return `(?:${[...new Set(sources.map((parts) => parts.join("")))].join("|")})`;
}

function placeholderValues(template: string, text: string): Record<string, string> | undefined {
  const parts = template.split(PLACEHOLDER_RE);
  const source = parts.map((part, index) => (index % 2 ? "([\\s\\S]*)" : escapeRegExp(part)));
  const match = new RegExp(`^${source.join("")}$`, "u").exec(text);
  if (!match) return undefined;
  const names = parts.filter((_, index) => index % 2 === 1);
  return Object.fromEntries(names.map((name, index) => [name, match[index + 1] ?? ""]));
}

/**
 * Rewrites a recorded message in the requested language. Records keep the text of the language
 * they were written in; text that matches none of `keys` is returned as it is.
 */
export function translateRecordedMessage(
  text: string,
  keys: readonly ExecMessageKey[],
  locale: OutputLocale,
): string {
  // 鍵ごとに差し込む値の型が違うため、読み取った値を渡すこの関数の中だけ型をゆるめる。
  const translate = execTranslator(locale) as (
    key: ExecMessageKey,
    values: Record<string, string>,
  ) => string;
  for (const key of keys) {
    for (const template of execMessageTexts(key)) {
      const values = placeholderValues(template, text);
      if (values) return translate(key, values);
    }
  }
  return text;
}
