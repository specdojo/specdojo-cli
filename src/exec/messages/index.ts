import { createTranslator, type Translator } from "../../shared/messages.js";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../../shared/output-locale.js";
import { en } from "./en.js";
import { ja } from "./ja.js";

export type ExecTranslator = Translator<typeof ja>;

export function execTranslator(locale: OutputLocale = DEFAULT_OUTPUT_LOCALE): ExecTranslator {
  return createTranslator<typeof ja>({ ja, en }, locale);
}
