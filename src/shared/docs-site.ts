import type { OutputLocale } from "./output-locale.js";

/**
 * 公開の文書サイトにある SpecDojo の文書の URL。利用者のリポジトリに `docs/<言語>/specdojo/` は無いため、
 * 画面で文書を案内するときはパスではなくこの URL を示す。
 */
export function docsSiteUrl(document: string, locale: OutputLocale): string {
  return `https://docs.specdojo.org/${locale}/specdojo/${document}.html`;
}
