import { beforeAll, describe, expect, it } from "vitest";
import markdownIt from "markdown-it";
import { lint as markdownlint } from "markdownlint/promise";

// @ts-expect-error: CJS custom rule is not typed
import rule from "../../../packages/docs-lint/src/markdownlint-rule-no-unbalanced-html-tags.cjs";
import { createSiteTemplateCheck } from "../../helpers/docs-site-template.js";

async function lint(content: string) {
  const result = await markdownlint({
    strings: { "test.md": content },
    config: { default: false, "no-unbalanced-html-tags": true },
    customRules: [rule],
    markdownItFactory: () => markdownIt({ html: true }),
  });
  return result["test.md"] ?? [];
}

describe("MD063/no-unbalanced-html-tags", () => {
  let siteErrors: (markdown: string) => string[];

  beforeAll(async () => {
    siteErrors = await createSiteTemplateCheck();
  });

  // Each case is also given to VitePress and the Vue parser, so the rule cannot drift from the site.
  it.each([
    ["a placeholder in a sentence", "dct は <repo>: の形を許す版。", [1]],
    ["a type argument", "`a`\n\nList<String> を返す", [3]],
    ["a placeholder in a table cell", "| a |\n| - |\n| <x> |", [3]],
    ["a placeholder in a list and a heading", "# 見出し <topic>\n\n- a\n- b <x>", [1, 4]],
    ["a placeholder after the same text in code", "`<q>` と\n`<q>` と\n<q> です", [3]],
    ["a component whose line hides backticks", "<Foo>x `<bar>` y</Foo>", [1]],
    ["a tag that crosses paragraphs", "x <b>\n\ny</b>", [1, 3]],
    ["a tag that crosses emphasis", "<b>*x</b>*", [1]],
    ["an end tag that starts a line in a paragraph", "text <Foo>\n</Foo>", [1, 2]],
    ["an unclosed block", "a\n\n<div>\n\ntext", [3]],
    ["an unmatched end tag", "text</p>", [1]],
    ["tags closed in the wrong order", "<a><b></a></b>", [1, 1]],
    ["an uppercase void tag", "a <BR> b", [1]],
    ["a Vue shorthand attribute", "x <foo @click> y", [1]],
    ["a tag inside pre", "<pre>\n<x>\n</pre>", [2]],
    ["an end tag without a name", "<div>\n</>\n</div>", [2]],
    ["a processing instruction", "x <?xml ?> y", [1]],
    ["an unclosed comment", "a\n\n<!-- b", [3]],
  ])("reports %s", async (_name, markdown, lines) => {
    expect(siteErrors(markdown)).not.toEqual([]);
    expect((await lint(markdown)).map((error) => error.lineNumber)).toEqual(lines);
  });

  it.each([
    ["inline code", "`<repo>` と ``<a> ` <b>``"],
    ["code blocks", "```text\n<repo>\n```\n\n    <repo>"],
    ["comments", "<!-- <repo> -->\n\na <!-- <b> --> c"],
    ["autolinks", "<https://docs.specdojo.org/schemas/v1/> と <a@example.com>"],
    ["closed blocks", "<details>\n<summary>x</summary>\n\n本文\n\n- `<x>`\n\n</details>"],
    ["closed inline tags", "<kbd>Ctrl</kbd> と a <b>*x*</b> c"],
    ["void and self-closing tags", 'a<br>b<br/>c<img src="x"> <Comp a="1" /> <x/>'],
    ["escapes and comparisons", "\\<repo> &lt;repo&gt; a < b > c <1> <日本語> <a_b>"],
    ["generic types that are not tags", "Map<string, number>"],
    ["script and style blocks", "<script setup>\nconst a = '<x>';\n</script>\n\n# a"],
    ["raw text elements", "a <textarea><x></textarea> b"],
    ["image alternative text", "![<x>](y.png)"],
    ["frontmatter", "---\ntitle: <x>\n---\n\n# a"],
  ])("accepts %s", async (_name, markdown) => {
    expect(siteErrors(markdown)).toEqual([]);
    expect(await lint(markdown)).toEqual([]);
  });

  it("accepts a placeholder in a wikilink label, which the site escapes", async () => {
    expect(await lint("[[prj-0001:doc|<repo> の形]]")).toEqual([]);
  });

  it("shows the tag, the line without frontmatter offset errors, and the fix", async () => {
    const [error] = await lint("---\nid: a\n---\n\n# a\n\nb <repo>: c\n");

    expect(error?.lineNumber).toBe(7);
    expect(error?.ruleNames).toEqual(["MD063", "no-unbalanced-html-tags"]);
    expect(error?.errorDetail).toContain("<repo> に対応する閉じタグがありません");
    expect(error?.errorDetail).toContain("コードの書式（`<repo>`）で囲み");
    expect(error?.errorContext).toBe("b <repo>: c");
  });
});
