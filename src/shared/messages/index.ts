import { createTranslator, type Translator } from "../messages.js";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../output-locale.js";
import { en } from "./en.js";
import { ja } from "./ja.js";

export type SharedTranslator = Translator<typeof ja>;

export function sharedTranslator(locale: OutputLocale = DEFAULT_OUTPUT_LOCALE): SharedTranslator {
  return createTranslator<typeof ja>({ ja, en }, locale);
}
