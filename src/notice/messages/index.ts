import { createTranslator, type Translator } from "../../shared/messages.js";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../../shared/output-locale.js";
import { en } from "./en.js";
import { ja } from "./ja.js";

export type NoticeTranslator = Translator<typeof ja>;

export function noticeTranslator(locale: OutputLocale = DEFAULT_OUTPUT_LOCALE): NoticeTranslator {
  return createTranslator<typeof ja>({ ja, en }, locale);
}
