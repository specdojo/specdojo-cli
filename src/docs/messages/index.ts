import { createTranslator, type Translator } from "../../shared/messages.js";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../../shared/output-locale.js";
import { en } from "./en.js";
import { ja } from "./ja.js";

export type DocsTranslator = Translator<typeof ja>;

export function docsTranslator(locale: OutputLocale = DEFAULT_OUTPUT_LOCALE): DocsTranslator {
  return createTranslator<typeof ja>({ ja, en }, locale);
}
