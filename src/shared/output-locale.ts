// CLI が作る文と文書の言語の選択。設定の最上位の `output_locale` で選び、無ければ `ja` とする。
// kata の言語（`kata_locale`）とは独立させる。kata だけを英語にしている既存の利用者の出力を
// 変えないため、`kata_locale` からは推測しない。

export const OUTPUT_LOCALES = ["ja", "en"] as const;
export type OutputLocale = (typeof OUTPUT_LOCALES)[number];
export const DEFAULT_OUTPUT_LOCALE: OutputLocale = "ja";

export function isOutputLocale(value: unknown): value is OutputLocale {
  return typeof value === "string" && (OUTPUT_LOCALES as readonly string[]).includes(value);
}

export function invalidOutputLocaleMessage(value: unknown, source: string): string {
  return `Invalid ${source}: output_locale must be one of ${OUTPUT_LOCALES.join(" | ")} (got ${JSON.stringify(value)})`;
}
