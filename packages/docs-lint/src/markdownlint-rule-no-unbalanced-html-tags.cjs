"use strict";

// The docs site (VitePress) renders Markdown to HTML and compiles it as a Vue template, so text such
// as `<repo>` outside code becomes an element without an end tag and stops the whole site build.
// This rule reads HTML the way VitePress does (its component plugin replaces markdown-it's
// `html_block` and `html_inline` rules) and pairs tags the way the Vue parser does. The site
// packages are not dependencies here, so both behaviors are mirrored. Interpolations (`{{ }}`) and
// invalid attributes are out of scope.

const { createRequire } = require("node:module");
const { realpathSync } = require("node:fs");

// VitePress also accepts Vue shorthands such as `@click` as attribute names.
const ATTRIBUTE =
  "(?:\\s+[a-zA-Z_:@][a-zA-Z0-9:._-]*(?:\\s*=\\s*(?:[^\"'=<>`\\x00-\\x20]+|'[^']*'|\"[^\"]*\"))?)";
const OPEN_TAG = `<[A-Za-z][A-Za-z0-9\\-]*${ATTRIBUTE}*\\s*\\/?>`;
const CLOSE_TAG = "<\\/[A-Za-z][A-Za-z0-9\\-]*\\s*>";
const INLINE_HTML = new RegExp(
  `^(?:${OPEN_TAG}|${CLOSE_TAG}|<!---->|<!--(?:-?[^>-])(?:-?[^-])*-->|<[?][\\s\\S]*?[?]>|<![A-Z]+\\s+[^>]*>|<!\\[CDATA\\[[\\s\\S]*?\\]\\]>)`,
);
const SELF_CLOSING_LINE = new RegExp(`^<[A-Za-z][A-Za-z0-9\\-]*${ATTRIBUTE}*\\s*\\/>`);
const OPEN_AND_CLOSE_LINE = new RegExp(
  `^<([A-Za-z][A-Za-z0-9\\-]*)${ATTRIBUTE}*\\s*>.*<\\/\\1\\s*>`,
);

const BLOCK_NAMES =
  "address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h1|h2|h3|h4|h5|h6|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul";
const INLINE_NAMES =
  "a|abbr|acronym|audio|b|bdi|bdo|big|br|button|canvas|cite|code|data|datalist|del|dfn|em|embed|i|iframe|img|input|ins|kbd|label|map|mark|meter|noscript|object|output|picture|progress|q|ruby|s|samp|script|select|small|span|strong|sub|sup|svg|textarea|time|u|tt|var|video|wbr";

// [start of the block, end of the block, whether it can interrupt a paragraph]
const COMPONENT_BLOCK = [
  new RegExp(`^</?(?!(${INLINE_NAMES})(?![\\w-]))[A-Za-z][A-Za-z0-9\\-]*(?=(\\s|/?>|$))`),
  /^$/,
  true,
];
const HTML_BLOCKS = [
  [/^<(script|pre|style)(?=(\s|>|$))/i, /<\/(script|pre|style)>/i, true],
  [/^<!--/, /-->/, true],
  [/^<\?/, /\?>/, true],
  [/^<![A-Z]/, />/, true],
  [/^<!\[CDATA\[/, /\]\]>/, true],
  [new RegExp(`^</?(${BLOCK_NAMES})(?=(\\s|/?>|$))`, "i"), /^$/, true],
  COMPONENT_BLOCK,
  [new RegExp(`^(?:${OPEN_TAG}|${CLOSE_TAG})\\s*$`), /^$/, false],
];

function lineAt(state, line) {
  return state.src.slice(state.bMarks[line] + state.tShift[line], state.eMarks[line]);
}

function htmlBlockRule(state, startLine, endLine, silent) {
  if (state.sCount[startLine] - state.blkIndent >= 4) return false;
  const text = lineAt(state, startLine);
  if (!text.startsWith("<")) return false;
  const block = HTML_BLOCKS.find(([start]) => start.test(text));
  if (!block) return false;
  if (silent) return block[2];

  if (block === COMPONENT_BLOCK) {
    const match = text.match(SELF_CLOSING_LINE) ?? text.match(OPEN_AND_CLOSE_LINE);
    if (match) {
      state.line = startLine + 1;
      const html = state.push("html_inline", "", 0);
      html.content = match[0];
      html.map = [startLine, state.line];
      const rest = state.push("inline", "", 0);
      rest.content = text.slice(match[0].length);
      rest.map = [startLine, state.line];
      rest.children = [];
      return true;
    }
  }

  let nextLine = startLine + 1;
  if (!block[1].test(text)) {
    for (; nextLine < endLine && state.sCount[nextLine] >= state.blkIndent; nextLine++) {
      const next = lineAt(state, nextLine);
      if (block[1].test(next)) {
        if (next.length > 0) nextLine++;
        break;
      }
    }
  }
  state.line = nextLine;
  const token = state.push("html_block", "", 0);
  token.map = [startLine, nextLine];
  token.content = state.getLines(startLine, nextLine, state.blkIndent, true);
  return true;
}

function htmlInlineRule(state, silent) {
  if (state.src.charAt(state.pos) !== "<") return false;
  const match = state.src.slice(state.pos).match(INLINE_HTML);
  if (!match) return false;
  if (!silent) {
    const token = state.push("html_inline", "", 0);
    token.content = match[0];
    token.meta = { offset: state.pos };
  }
  state.pos += match[0].length;
  return true;
}

// The site renders `[[id|text]]` as a link whose text is escaped.
function wikilinkRule(state, silent) {
  if (!state.src.startsWith("[[", state.pos)) return false;
  const end = state.src.indexOf("]]", state.pos + 2);
  if (end === -1 || end > state.posMax) return false;
  if (!/^[a-z][a-z0-9:_-]+(?:\||$)/.test(state.src.slice(state.pos + 2, end))) return false;
  if (!silent) state.push("text", "", 0).content = state.src.slice(state.pos, end + 2);
  state.pos = end + 2;
  return true;
}

// markdownlint-cli depends on markdown-it, so its entry finds the package even when this file runs
// from a linked worktree without node_modules.
function loadMarkdownIt() {
  const candidates = [() => require("markdown-it")];
  if (process.argv[1]) {
    candidates.push(() => createRequire(realpathSync(process.argv[1]))("markdown-it"));
  }
  for (const load of candidates) {
    try {
      return load();
    } catch {
      // Try the next installation.
    }
  }
  return undefined;
}

function createSiteParser() {
  const markdownIt = loadMarkdownIt();
  if (!markdownIt) return null;
  const parser = markdownIt({ html: true });
  parser.block.ruler.at("html_block", htmlBlockRule, {
    alt: ["paragraph", "reference", "blockquote"],
  });
  parser.inline.ruler.at("html_inline", htmlInlineRule);
  parser.inline.ruler.before("link", "specdojo_wikilink", wikilinkRule);
  return parser;
}

let cachedParser;
function siteParser() {
  if (cachedParser === undefined) cachedParser = createSiteParser();
  return cachedParser;
}

// Vue compares void tag names case-sensitively, so `<BR>` needs an end tag.
const VOID_TAGS = new Set(
  "area,base,br,col,embed,hr,img,input,link,meta,param,source,track,wbr".split(","),
);
const RAW_TEXT_TAG = /^(?:script|style|title|textarea)$/i;
const MARKUP =
  /<!--|<!\[CDATA\[|<\?|<![^>]*>|<\/\s*([A-Za-z][^\s>]*)[^>]*>|<([A-Za-z][^\s/>]*)((?:"[^"]*"|'[^']*'|[^"'>])*)>|<\/\s*>|<\/?[A-Za-z]/g;

function isSelfClosing(attributes) {
  if (!attributes.endsWith("/")) return false;
  // `<a href=x/>` has the unquoted value `x/`; it is not self-closing.
  return !/=\s*[^\s"']\S*$/.test(attributes.replace(/"[^"]*"|'[^']*'/g, '""'));
}

// Yields the start tags, tags without content ("void"), end tags, and constructs Vue rejects, with
// their offsets in the HTML.
function* scanHtml(html) {
  MARKUP.lastIndex = 0;
  for (;;) {
    const position = MARKUP.lastIndex;
    const match = MARKUP.exec(html);
    if (!match) return;
    const [text, closeName, openName, attributes] = match;
    const offset = match.index;
    let resume = offset + text.length;
    if (text === "<!--") {
      const end = html.indexOf("-->", offset + 2);
      if (end === -1) {
        yield { kind: "invalid", text, offset };
        return;
      }
      resume = end + 3;
    } else if (closeName) {
      yield { kind: "close", name: closeName, text, offset };
    } else if (openName) {
      if (VOID_TAGS.has(openName) || isSelfClosing(attributes)) {
        yield { kind: "void", name: openName, attributes, text, offset };
      } else {
        yield { kind: "open", name: openName, attributes, text, offset };
        if (RAW_TEXT_TAG.test(openName)) {
          const end = html.slice(resume).search(new RegExp(`</${openName}[\\s>]`, "i"));
          if (end === -1) return;
          resume += end;
        }
      }
    } else if (!text.startsWith("<!") || text === "<![CDATA[") {
      // CDATA, a processing instruction, an end tag without a name, or a tag without `>`.
      const end = html.indexOf(">", offset);
      yield { kind: "invalid", text: html.slice(offset, end === -1 ? undefined : end + 1), offset };
      if (end === -1) return;
      resume = end + 1;
    }
    MARKUP.lastIndex = Math.max(resume, position + 1);
  }
}

function newlinesBefore(text, offset) {
  return text.slice(0, offset).split("\n").length - 1;
}

// Flattens the tokens to the tags of the rendered page, in order. Tags that markdown-it generates
// (`<p>`, `<li>`, ...) take part because an HTML tag cannot cross them.
function* pageTags(tokens) {
  let line = 1;
  for (const token of tokens) {
    if (token.map) line = token.map[0] + 1;
    if (token.type === "inline") {
      for (const child of token.children ?? []) {
        const start = line + newlinesBefore(token.content, child.meta?.offset ?? 0);
        yield* tokenTags(child, child.lineNumber ?? start);
      }
    } else {
      yield* tokenTags(token, line);
    }
  }
}

function* tokenTags(token, line) {
  if (token.type === "html_block" || token.type === "html_inline") {
    for (const tag of scanHtml(token.content)) {
      yield { ...tag, html: true, line: line + newlinesBefore(token.content, tag.offset) };
    }
  } else if (!token.hidden && token.nesting !== 0) {
    yield { kind: token.nesting === 1 ? "open" : "close", name: token.tag, html: false, line };
  }
}

function findProblems(tokens) {
  const problems = [];
  const stack = [];
  const report = (tag, reason) => problems.push({ line: tag.line, text: tag.text, reason });
  for (const tag of pageTags(tokens)) {
    if (tag.kind === "void") continue;
    const parent = stack.at(-1);
    if (parent?.html && RAW_TEXT_TAG.test(parent.name)) {
      // Everything up to the end tag is text, including the tags of the Markdown elements.
      if (tag.kind === "close" && tag.name.toLowerCase() === parent.name.toLowerCase()) stack.pop();
      continue;
    }
    if (tag.kind === "open") {
      stack.push(tag);
      continue;
    }
    if (tag.kind === "invalid") {
      report(tag, "は HTML として読めません");
      continue;
    }
    const name = tag.name.toLowerCase();
    if (!tag.html) {
      // The end tag of a Markdown element: the HTML tags opened inside it must be closed by now.
      while (stack.length > 0) {
        const open = stack.pop();
        if (!open.html) break;
        report(open, "に対応する閉じタグがありません");
      }
      continue;
    }
    if (VOID_TAGS.has(tag.name)) continue;
    const index = stack.findLastIndex((open) => open.html && open.name.toLowerCase() === name);
    if (index === -1) {
      report(tag, "に対応する開始タグがありません");
      continue;
    }
    const inner = stack.slice(index + 1);
    if (inner.some((open) => !open.html)) {
      report(tag, "が、Markdown の段落やリストなどの途中で閉じています");
      stack.splice(index, 1);
      continue;
    }
    for (const open of inner) report(open, "に対応する閉じタグがありません");
    stack.length = index;
  }
  for (const open of stack) if (open.html) report(open, "に対応する閉じタグがありません");
  return problems.sort((left, right) => left.line - right.line);
}

function describe(text, reason) {
  const shown = (text.length > 60 ? `${text.slice(0, 60)}…` : text).replace(/\s+/g, " ");
  return `${shown} ${reason}。文書サイトの組み立てが止まります。タグでない語はコードの書式（\`${shown}\`）で囲み、HTML のタグなら開始と閉じをそろえてください。`;
}

module.exports = {
  names: ["MD063", "no-unbalanced-html-tags"],
  description: "Detects HTML tags outside code that stop the docs site build.",
  tags: ["docs-site", "html"],
  parser: "markdownit",
  function: function rule(params, onError) {
    // Most files have no `<` followed by a tag, a comment, or a processing instruction.
    if (!params.lines.some((line) => /<[A-Za-z/!?]/.test(line))) return;
    const parser = siteParser();
    const tokens = parser
      ? parser.parse(params.lines.join("\n"), {})
      : params.parsers.markdownit.tokens;
    for (const { line, text, reason } of findProblems(tokens)) {
      onError({
        lineNumber: Math.min(line, params.lines.length),
        detail: describe(text, reason),
        context: params.lines[line - 1]?.trim().slice(0, 60),
      });
    }
  },
  // Shared with active-content.ts, which must read HTML the same way.
  docsSite: { createSiteParser, newlinesBefore, scanHtml },
};
