import { createTranslator, type Translator } from "../../shared/messages.js";
import {
  DEFAULT_OUTPUT_LOCALE,
  OUTPUT_LOCALES,
  type OutputLocale,
} from "../../shared/output-locale.js";
import { en } from "./en.js";
import { ja } from "./ja.js";

export type ScheduleTranslator = Translator<typeof ja>;
export type PhaseNameKey = Extract<keyof typeof ja, `phase.${string}`>;
export type PhaseTextKey = Extract<keyof typeof ja, `phaseText.${string}`>;

export function scheduleTranslator(
  locale: OutputLocale = DEFAULT_OUTPUT_LOCALE,
): ScheduleTranslator {
  return createTranslator<typeof ja>({ ja, en }, locale);
}

/** 生成済みの文書を読み戻すときに、どの言語で作った文も受け付けるための一覧。 */
export function inEveryLocale(render: (t: ScheduleTranslator) => string): string[] {
  return OUTPUT_LOCALES.map((locale) => render(scheduleTranslator(locale)));
}
