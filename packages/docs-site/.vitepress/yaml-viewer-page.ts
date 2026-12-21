// yaml-pages build が作った表示用ページの判定。注記の文は CLI の `output_locale` で変わるため、
// どの言語でも同じ生成の目印で見分ける。
const YAML_PAGE_MARKER = "<!-- specdojo:generated-by=yaml-pages -->";

export function isYamlViewerPage(markdown: string): boolean {
  return markdown.includes(YAML_PAGE_MARKER);
}
