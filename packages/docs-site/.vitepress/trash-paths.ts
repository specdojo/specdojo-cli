// 非推奨化した文書の置き場 trash/（`specdojo deliverable trash`、ID・ファイル命名標準の「`trash` ディレクトリへの移動」）は
// 文書サイトに出さない。ページ走査・サイドバーから外し、wikilink と Markdown リンクは GitHub の
// ファイル表示へ付け替える（PJR-4N8Z）。doc index には残すため、旧 ID の参照は壊れない。
export const TRASH_SRC_EXCLUDE = ["docs/**/trash/**"];

export const isTrashedSitePath = (path: string | undefined): boolean =>
  path !== undefined && path.replace(/\\/g, "/").split(/[?#]/)[0].split("/").includes("trash");
