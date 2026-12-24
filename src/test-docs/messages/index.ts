import { createTranslator, type Translator } from "../../shared/messages.js";
import {
  DEFAULT_OUTPUT_LOCALE,
  OUTPUT_LOCALES,
  type OutputLocale,
} from "../../shared/output-locale.js";
import { en } from "./en.js";
import { ja } from "./ja.js";

export type TestDocsTranslator = Translator<typeof ja>;

/** 差し込む値のない鍵。節・列・値の名前など、文書を読むときの候補に使える。 */
export type TestDocsLabel = {
  [K in keyof typeof ja]: (typeof ja)[K] extends `${string}{${string}` ? never : K;
}[keyof typeof ja];

/** 鍵の、どれかの言語の名前。 */
export type LabelText<K extends TestDocsLabel> = (typeof ja)[K] | (typeof en)[K];

export function testDocsTranslator(
  locale: OutputLocale = DEFAULT_OUTPUT_LOCALE,
): TestDocsTranslator {
  return createTranslator<typeof ja>({ ja, en }, locale);
}

const TRANSLATORS = OUTPUT_LOCALES.map((locale) => testDocsTranslator(locale));

/** その鍵のすべての言語の名前（日本語が先）。文書は設定と違う言語で書かれていることがある。 */
export function labelsOf(key: TestDocsLabel): string[] {
  return TRANSLATORS.map((t) => t(key));
}

/** すべての言語の名前のうち、`text` と同じものがあるか。 */
export function isLabel(text: string, key: TestDocsLabel): boolean {
  return labelsOf(key).includes(text);
}

/** `find` が値を返す最初の言語の結果。どの言語でも見つからなければ undefined。 */
export function firstByLabel<T>(
  key: TestDocsLabel,
  find: (label: string) => T | undefined,
): T | undefined {
  for (const label of labelsOf(key)) {
    const found = find(label);
    if (found !== undefined) return found;
  }
  return undefined;
}
