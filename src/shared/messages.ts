// 言語ごとの文の表（PJR-W0V1）。機能ごとに `src/<機能>/messages/ja.ts`・`en.ts` を持ち、日本語の表を
// 鍵と差し込む値の正本とする。鍵の抜け・余りと、呼び出し側の差し込む値の違いは型検査が、
// 訳文の差し込む値の違いは tests/src/shared/message-catalogs.test.ts が見つける。
import type { OutputLocale } from "./output-locale.js";

/** 日本語の表。差し込む値は `{name}` と書く。 */
export type SourceMessages = Readonly<Record<string, string>>;

/** 単数と複数で形が変わる文。どちらを使うかは差し込む値 `count` で決まる。 */
export type PluralMessage = { readonly one: string; readonly other: string };

export type TranslatedMessages<S extends SourceMessages> = {
  readonly [K in keyof S]: string | PluralMessage;
};

export type MessageCatalog<S extends SourceMessages> = { readonly ja: S } & Readonly<
  Record<Exclude<OutputLocale, "ja">, TranslatedMessages<S>>
>;

type Placeholders<T extends string> = T extends `${string}{${infer Name}}${infer Rest}`
  ? Name | Placeholders<Rest>
  : never;

type MessageArguments<T extends string> = [Placeholders<T>] extends [never]
  ? []
  : [values: Readonly<Record<Placeholders<T>, string | number>>];

export type Translator<S extends SourceMessages> = <K extends keyof S & string>(
  key: K,
  ...args: MessageArguments<S[K]>
) => string;

const PLACEHOLDER_RE = /\{([A-Za-z]\w*)\}/g;

export function createTranslator<S extends SourceMessages>(
  catalog: MessageCatalog<S>,
  locale: OutputLocale,
): Translator<S> {
  const messages: TranslatedMessages<S> = catalog[locale];
  const pluralRules = new Intl.PluralRules(locale);
  return (key, ...args) => {
    const values: Readonly<Record<string, string | number>> = args[0] ?? {};
    const message: string | PluralMessage = messages[key];
    const template =
      typeof message === "string"
        ? message
        : pluralRules.select(Number(values.count)) === "one"
          ? message.one
          : message.other;
    // 1 回の走査で置き換えるため、差し込む値に `{name}` が含まれても二重に置き換えない。
    return template.replace(PLACEHOLDER_RE, (placeholder, name: string) =>
      Object.hasOwn(values, name) ? String(values[name]) : placeholder,
    );
  };
}
