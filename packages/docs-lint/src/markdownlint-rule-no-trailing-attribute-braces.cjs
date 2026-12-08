"use strict";

// The docs site (VitePress) applies markdown-it-attrs with its defaults (delimiters "{" and "}",
// no attribute allowlist) unless `markdown.attrs.disable` is set. It reads a trailing `{...}` in
// an inline (table cell, list item, paragraph, heading) and a `{...}` right after emphasis, a
// link, inline code, or an image as attributes. Such text disappears from the page, and some
// contents (for example `{…}`) break the Vue template compilation and stop the site build.
// The detection mirrors markdown-it-attrs `hasDelimiters("end")` and `hasDelimiters("start")`.

const LEFT = "{";
const RIGHT = "}";
const MIN_CURLY_LENGTH = LEFT.length + 1 + RIGHT.length;

function validCurlyLength(curly) {
  const first = curly.charAt(LEFT.length);
  return first === "." || first === "#"
    ? curly.length >= MIN_CURLY_LENGTH + 1
    : curly.length >= MIN_CURLY_LENGTH;
}

// Returns the attribute-like `{...}` at the end of the text, or undefined.
function trailingCurly(text) {
  if (typeof text !== "string" || text.length < MIN_CURLY_LENGTH) return undefined;
  const start = text.lastIndexOf(LEFT);
  if (start === -1) return undefined;
  const end = text.indexOf(RIGHT, start + MIN_CURLY_LENGTH - RIGHT.length);
  if (end !== text.length - RIGHT.length) return undefined;
  const curly = text.slice(start, end + RIGHT.length);
  return validCurlyLength(curly) ? curly : undefined;
}

// Returns the attribute-like `{...}` at the start of the text, or undefined.
function leadingCurly(text) {
  if (typeof text !== "string" || text.length < MIN_CURLY_LENGTH) return undefined;
  if (!text.startsWith(LEFT)) return undefined;
  const end = text.indexOf(RIGHT, MIN_CURLY_LENGTH - RIGHT.length);
  if (end === -1) return undefined;
  const nextChar = text.charAt(end + RIGHT.length);
  if (nextChar && RIGHT.includes(nextChar)) return undefined;
  const curly = text.slice(0, end + RIGHT.length);
  return validCurlyLength(curly) ? curly : undefined;
}

function followsAttributeTarget(previous) {
  if (!previous) return false;
  return previous.nesting === -1 || previous.type === "code_inline" || previous.type === "image";
}

const FIX =
  "コードの書式（`...`）で囲むか、波括弧の後ろに文字を続けてください（文書サイトの markdown-it-attrs が属性と読み、文字が消えたりビルドが止まったりします）。";

module.exports = {
  names: ["MD062", "no-trailing-attribute-braces"],
  description:
    "Detects `{...}` outside code that the docs site's markdown-it-attrs reads as attributes.",
  tags: ["docs-site"],
  parser: "markdownit",
  function: function rule(params, onError) {
    for (const token of params.parsers.markdownit.tokens) {
      if (token.type !== "inline" || !Array.isArray(token.children)) continue;
      const children = token.children;
      const last = children[children.length - 1];
      let reportedLast = false;
      if (last && last.type === "text") {
        const curly = trailingCurly(last.content);
        if (curly) {
          onError({
            lineNumber: last.lineNumber ?? token.lineNumber,
            detail: `行末の '${curly}' は属性と読まれます。${FIX}`,
            context: last.content.slice(-40),
          });
          reportedLast = true;
        }
      }
      children.forEach((child, index) => {
        if (child.type !== "text" || (child === last && reportedLast)) return;
        if (!followsAttributeTarget(children[index - 1])) return;
        const curly = leadingCurly(child.content);
        if (!curly) return;
        onError({
          lineNumber: child.lineNumber ?? token.lineNumber,
          detail: `直前の要素に続く '${curly}' は属性と読まれます。${FIX}`,
          context: child.content.slice(0, 40),
        });
      });
    }
  },
};
