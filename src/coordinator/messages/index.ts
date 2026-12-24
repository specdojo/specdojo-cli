import { createTranslator, type Translator } from "../../shared/messages.js";
import {
  DEFAULT_OUTPUT_LOCALE,
  OUTPUT_LOCALES,
  type OutputLocale,
} from "../../shared/output-locale.js";
import { en } from "./en.js";
import { ja } from "./ja.js";

export type CoordinatorTranslator = Translator<typeof ja>;

export function coordinatorTranslator(
  locale: OutputLocale = DEFAULT_OUTPUT_LOCALE,
): CoordinatorTranslator {
  return createTranslator<typeof ja>({ ja, en }, locale);
}

/** 計画の decision を読み戻すとき、書かれた言語によらず読めるよう、すべての言語で試す。 */
export const COORDINATOR_TRANSLATORS: readonly CoordinatorTranslator[] =
  OUTPUT_LOCALES.map(coordinatorTranslator);
