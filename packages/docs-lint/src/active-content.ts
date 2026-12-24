import { createRequire } from "node:module";
import { message } from "./messages.js";

export type ActiveContentKind = "script" | "event" | "javascript" | "vue";
export type ActiveContent = { kind: ActiveContentKind; line: number; text: string };

type Token = {
  type: string;
  tag: string;
  content: string;
  markup: string;
  map: [number, number] | null;
  meta: { offset?: number } | null;
  children: Token[] | null;
  attrGet(name: string): string | null;
};
type SiteParser = {
  parse(markdown: string, env: object): Token[];
  inline: { ruler: { disable(name: string): void } };
  validateLink(url: string): boolean;
};
type HtmlTag = {
  kind: "open" | "void" | "close" | "invalid";
  name: string;
  attributes: string;
  text: string;
  offset: number;
};

const { docsSite } = createRequire(import.meta.url)(
  "./markdownlint-rule-no-unbalanced-html-tags.cjs",
) as {
  docsSite: {
    createSiteParser(): SiteParser | null;
    newlinesBefore(text: string, offset: number): number;
    scanHtml(html: string): Iterable<HtmlTag>;
  };
};

const ATTRIBUTE = /([^\s"'<>/=]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'=<>`]+))?/g;
// `once`, `one`, `only`, and `online` are not events.
const EVENT_NAME = /^(?:on(?!line$)[a-z]{3,}$|@|v-on\b)/i;
const URL_NAME = /^(?::|v-bind:)?(?:href|xlink:href|src|action|formaction|data)$/i;
// The site also turns `{name=value}` after an element into attributes (markdown-it-attrs). A name
// without a value, as in `{@code x}`, runs nothing.
const BRACE_ATTRIBUTES = /(?<!\{)\{([^{}]*=[^{}]*)\}/g;
// Neither element shows its content on the page as a template.
const RAW_ELEMENTS = /<!--[\s\S]*?(?:-->|$)|<(script|style)\b[\s\S]*?(?:<\/\1\s*>|$)/gi;
const TAGS = /<\/?[A-Za-z](?:"[^"]*"|'[^']*'|[^"'>])*>/g;
const FRONTMATTER = /^---[ \t]*\n[\s\S]*?\n---[ \t]*(?=\n|$)/;

let cachedParser: SiteParser | undefined;
function siteParser(): SiteParser {
  if (cachedParser) return cachedParser;
  const parser = docsSite.createSiteParser();
  if (!parser) throw new Error(message("activeContentNoParser"));
  // The site writes entities as they are, so `&#123;&#123;` is not a Vue expression.
  parser.inline.ruler.disable("entity");
  // The site shows a `javascript:` link of Markdown as text. Read it as a link to report the mistake.
  parser.validateLink = () => true;
  return (cachedParser = parser);
}

function blank(text: string): string {
  return text.replace(/[^\n]/g, " ");
}

function isJavascriptUrl(value: string): boolean {
  const decoded = value
    .replace(/&#(?:x([0-9a-f]+)|(\d+));?/gi, (_match, hex?: string, decimal?: string) => {
      const code = hex ? parseInt(hex, 16) : Number(decimal);
      return code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/&colon;/gi, ":")
    .replace(/&(?:tab|newline);/gi, "");
  // Browsers drop control characters and spaces here; a Vue binding also has quotation marks.
  return /^['"`]*javascript:/i.test(decoded.replace(/[\u0000-\u0020]/g, ""));
}

function attributeKinds(attributes: string): Set<ActiveContentKind> {
  const kinds = new Set<ActiveContentKind>();
  for (const [, name = "", value = ""] of attributes.matchAll(ATTRIBUTE)) {
    if (value && EVENT_NAME.test(name)) kinds.add("event");
    if (URL_NAME.test(name) && isJavascriptUrl(value.replace(/^["']|["']$/g, ""))) {
      kinds.add("javascript");
    }
  }
  return kinds;
}

function hasVPre(tag: HtmlTag): boolean {
  return [...tag.attributes.matchAll(ATTRIBUTE)].some(([, name]) => name === "v-pre");
}

// The lines inside `::: v-pre`, a VitePress container whose content is not evaluated.
function vPreContainerLines(lines: string[]): Set<number> {
  const inside = new Set<number>();
  let open = false;
  lines.forEach((line, index) => {
    if (open && /^\s*:{3,}\s*$/.test(line)) open = false;
    else if (/^\s*:{3,}\s*v-pre\s*$/.test(line)) open = true;
    if (open) inside.add(index + 1);
  });
  return inside;
}

/**
 * Lists what the docs site (VitePress) would run instead of showing: `script` elements, event
 * attributes, `javascript:` links, and Vue expressions (`{{ }}`). Code and comments are skipped.
 */
export function findActiveContent(markdown: string): ActiveContent[] {
  const source = markdown.replace(/\r\n?/g, "\n").replace(FRONTMATTER, blank);
  if (!/[<{]|javascript/i.test(source)) return [];

  const found: ActiveContent[] = [];
  const vPreLines = vPreContainerLines(source.split("\n"));
  // The element whose content is not evaluated, with the number of open elements of its name.
  let raw: { name: string; depth: number } | undefined;

  const report = (kind: ActiveContentKind, line: number, text: string) => {
    if (kind === "vue" && (raw || vPreLines.has(line))) return;
    const shown = text.replace(/\s+/g, " ");
    found.push({ kind, line, text: shown.length > 60 ? `${shown.slice(0, 60)}…` : shown });
  };
  const readTag = (tag: HtmlTag, line: number) => {
    const name = (tag.name ?? "").toLowerCase();
    if (tag.kind === "close") {
      if (raw?.name === name && --raw.depth === 0) raw = undefined;
      return;
    }
    if (tag.kind === "invalid") return;
    if (name === "script") report("script", line, tag.text);
    for (const kind of attributeKinds(tag.attributes)) report(kind, line, tag.text);
    if (tag.kind === "void") return;
    if (raw?.name === name) raw.depth += 1;
    else if (!raw && (name === "script" || name === "style" || hasVPre(tag)))
      raw = { name, depth: 1 };
  };
  const readHtml = (html: string, line: number) => {
    const text = html.replace(RAW_ELEMENTS, blank).replace(TAGS, blank);
    const expressions = [...text.matchAll(/\{\{(?:[\s\S]*?\}\})?/g)].map(({ 0: match, index }) => ({
      offset: index,
      read: (at: number) => report("vue", at, match),
    }));
    const tags = [...docsSite.scanHtml(html)].map((tag) => ({
      offset: tag.offset,
      read: (at: number) => readTag(tag, at),
    }));
    for (const { offset, read } of [...tags, ...expressions].sort((a, b) => a.offset - b.offset)) {
      read(line + docsSite.newlinesBefore(html, offset));
    }
  };
  const readInline = (token: Token, firstLine: number) => {
    const { content } = token;
    // markdown-it keeps no positions for inline tokens, so follow them through the source text.
    let cursor = 0;
    const lineAt = (offset: number) => firstLine + docsSite.newlinesBefore(content, offset);
    const advance = (text: string) => {
      const index = content.indexOf(text, cursor);
      if (index !== -1) cursor = index;
      return cursor;
    };
    const skip = (text: string) => {
      if (content.indexOf(text, cursor) !== -1) cursor = advance(text) + text.length;
    };
    for (const child of token.children ?? []) {
      if (child.type === "html_inline") {
        const offset = child.meta?.offset ?? cursor;
        readHtml(child.content, lineAt(offset));
        cursor = offset + child.content.length;
      } else if (child.type === "code_inline") {
        skip(child.markup);
        skip(child.markup);
      } else if (child.type === "softbreak" || child.type === "hardbreak") {
        skip("\n");
      } else if (child.type === "link_open") {
        const href = child.attrGet("href") ?? "";
        if (isJavascriptUrl(href)) report("javascript", lineAt(cursor), href);
      } else if (child.type === "text") {
        for (const { 0: match } of child.content.matchAll(/\{\{(?:.*?\}\})?/g)) {
          report("vue", lineAt(advance(match)), match);
          skip(match);
        }
        for (const { 0: match, 1: attributes = "" } of child.content.matchAll(BRACE_ATTRIBUTES)) {
          for (const kind of attributeKinds(attributes)) report(kind, lineAt(cursor), match);
        }
      }
    }
  };

  let line = 1;
  for (const token of siteParser().parse(source, {})) {
    if (token.map) line = token.map[0] + 1;
    if (token.type === "inline") readInline(token, line);
    else if (token.type === "html_block" || token.type === "html_inline") {
      readHtml(token.content, line);
    }
  }
  return found.sort((a, b) => a.line - b.line);
}
