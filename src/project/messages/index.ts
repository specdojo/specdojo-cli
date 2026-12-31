import { createTranslator, type Translator } from "../../shared/messages.js";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../../shared/output-locale.js";
import { en } from "./en.js";
import { ja } from "./ja.js";

export type ProjectTranslator = Translator<typeof ja>;

export function projectTranslator(locale: OutputLocale = DEFAULT_OUTPUT_LOCALE): ProjectTranslator {
  return createTranslator<typeof ja>({ ja, en }, locale);
}
