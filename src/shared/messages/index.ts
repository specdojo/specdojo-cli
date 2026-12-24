import { createTranslator, type Translator } from "../messages.js";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../output-locale.js";
import { en } from "./en.js";
import { ja } from "./ja.js";

export type SharedTranslator = Translator<typeof ja>;

export function sharedTranslator(locale: OutputLocale = DEFAULT_OUTPUT_LOCALE): SharedTranslator {
  return createTranslator<typeof ja>({ ja, en }, locale);
}

/** 雛形を置く画面の言語。`init` は選んだ言語を渡し、省く `config` のコマンドの画面は英語のままとする。 */
export const DEFAULT_SCAFFOLD_LOCALE: OutputLocale = "en";
