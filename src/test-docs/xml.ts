// JUnit XML を読むための最小の XML 要素木。依存を増やさないため、要素・属性・文字参照だけを扱い、
// 本文のテキストは読まない（JUnit の判定に要るのは要素と属性だけのため）。

export interface XmlElement {
  name: string;
  attributes: Record<string, string>;
  children: XmlElement[];
}

const TOKEN =
  /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
const ATTRIBUTE = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

// 読み取りの式に合わず、`parseXml` が飛ばすタグの始まり。
const TAG_START = /<\/?([A-Za-z_][\w:.-]*)/;

export interface UnreadableTag {
  name: string;
  // 1 から数えた行。
  line: number;
}

// 属性の書き方が崩れているなど、要素として読めない最初のタグ。無ければ null。
export function findUnreadableTag(source: string): UnreadableTag | null {
  const unreadableIn = (start: number, end: number): UnreadableTag | null => {
    const match = TAG_START.exec(source.slice(start, end));
    if (match === null) return null;
    return { name: match[1], line: source.slice(0, start + match.index).split("\n").length };
  };
  let end = 0;
  for (const match of source.matchAll(TOKEN)) {
    const found = unreadableIn(end, match.index);
    if (found !== null) return found;
    end = match.index + match[0].length;
  }
  return unreadableIn(end, source.length);
}

export function decodeXmlEntities(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|lt|gt|amp|quot|apos);/g, (_match, entity: string) => {
    if (entity.startsWith("#x")) return String.fromCodePoint(Number.parseInt(entity.slice(2), 16));
    if (entity.startsWith("#")) return String.fromCodePoint(Number.parseInt(entity.slice(1), 10));
    const named: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
    return named[entity] ?? "";
  });
}

function parseAttributes(source: string): Record<string, string> {
  const attributes: Record<string, string> = {};
  for (const match of source.matchAll(ATTRIBUTE)) {
    attributes[match[1]] = decodeXmlEntities(match[2] ?? match[3] ?? "");
  }
  return attributes;
}

// 文書の要素木を返す。根の要素が複数ある場合に備え、仮の根 `#document` の子として返す。
export function parseXml(source: string, context: string): XmlElement {
  const root: XmlElement = { name: "#document", attributes: {}, children: [] };
  const stack: XmlElement[] = [root];
  for (const match of source.matchAll(TOKEN)) {
    const name = match[2];
    if (name === undefined) continue;
    const parent = stack[stack.length - 1];
    if (match[1] === "/") {
      if (stack.length === 1 || parent.name !== name) {
        throw new Error(`${context}: unexpected closing tag </${name}>`);
      }
      stack.pop();
      continue;
    }
    const element: XmlElement = { name, attributes: parseAttributes(match[3] ?? ""), children: [] };
    parent.children.push(element);
    if (match[4] !== "/") stack.push(element);
  }
  if (stack.length !== 1) {
    throw new Error(`${context}: unclosed tag <${stack[stack.length - 1].name}>`);
  }
  return root;
}
