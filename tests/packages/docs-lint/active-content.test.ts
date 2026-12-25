import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { findActiveContent } from "../../../packages/docs-lint/src/active-content.js";
import { runChangedCommand } from "../../../packages/docs-lint/src/lint-changed.mjs";
import { createSiteInterpolationCheck } from "../../helpers/docs-site-template.js";

const bin = path.resolve("packages/docs-lint/bin/specdojo-docs-lint.js");
const temporaryRoots: string[] = [];

afterEach(() => {
  while (temporaryRoots.length) rmSync(temporaryRoots.pop()!, { recursive: true, force: true });
});

function workspace(files: Record<string, string>, locale?: string) {
  const root = mkdtempSync(path.join(tmpdir(), "specdojo-active-content-"));
  temporaryRoots.push(root);
  const all = locale
    ? { ...files, ".specdojo/specdojo.config.json": JSON.stringify({ output_locale: locale }) }
    : files;
  for (const [name, content] of Object.entries(all)) {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    writeFileSync(path.join(root, name), content, "utf8");
  }
  return root;
}

function run(cwd: string, ...args: string[]) {
  return spawnSync(process.execPath, [bin, "active-content", ...args], { cwd, encoding: "utf8" });
}

function found(markdown: string) {
  return findActiveContent(markdown).map(({ kind, line }) => [kind, line]);
}

describe("findActiveContent", () => {
  it.each([
    ["a script block", "# a\n\n<script>\nalert(1)\n</script>", [["script", 3]]],
    ["a script setup block", "<script setup>\nconst a = '{{ x }}'\n</script>", [["script", 1]]],
    ["a script inside a sentence", "a\nb <SCRIPT src=x></SCRIPT>", [["script", 2]]],
    ["a script inside another block", "<div>\n\n<script>\n</script>\n\n</div>", [["script", 3]]],
    ["an event attribute", 'a <a href="#" onclick="go()">x</a>', [["event", 1]]],
    ["an event attribute on a void tag", "a\n\n<img src=x onerror=go()>", [["event", 3]]],
    ["an event attribute on a self-closing tag", '<Comp onClick="go()" />', [["event", 1]]],
    ["an event attribute on a later line", '<div\n  ONLOAD="go()">\n</div>', [["event", 1]]],
    ["a Vue event attribute", 'a <b @click="go()">x</b>', [["event", 1]]],
    ["a long Vue event attribute", 'a <b v-on:click="go()">x</b>', [["event", 1]]],
    ["an event attribute in braces", "## 見出し {onclick=go()}", [["event", 1]]],
    ["a javascript link in HTML", '<a href="javascript:go()">x</a>', [["javascript", 1]]],
    [
      "an encoded javascript link",
      'a <a href=" java&#115;cript&colon;go()">x</a>',
      [["javascript", 1]],
    ],
    ["a javascript link in Markdown", "a\nb [x](JavaScript:go())", [["javascript", 2]]],
    ["a javascript link definition", "a [x][y]\n\n[y]: javascript:go()", [["javascript", 1]]],
    ["a Vue expression", "a\n`{{ a }}` と\n{{ b }}", [["vue", 3]]],
    ["a Vue expression in a heading", "# {{ a }}", [["vue", 1]]],
    ["a Vue expression in a table cell", "| a |\n| - |\n| {{ b }} |", [["vue", 3]]],
    ["a Vue expression across emphasis", "{{ a **b** }}", [["vue", 1]]],
    ["a Vue expression in HTML", "<div>\n<b>x</b>\n{{ a }}\n</div>", [["vue", 3]]],
    ["a Vue expression in an HTML code element", "a <code>{{ a }}</code>", [["vue", 1]]],
    ["a Vue expression with escaped braces", "a \\{\\{ b }}", [["vue", 1]]],
    ["a Vue expression after v-pre", "<b v-pre>{{ a }}</b>\n\n{{ b }}", [["vue", 3]]],
    [
      "each Vue expression of a paragraph",
      "{{ a }} b {{ c }}\n{{ d }}",
      [
        ["vue", 1],
        ["vue", 1],
        ["vue", 2],
      ],
    ],
    ["lines after frontmatter", "---\ntitle: '{{ a }}'\n---\n\n{{ b }}", [["vue", 5]]],
    ["lines with CRLF", "---\r\nid: a\r\n---\r\n\r\n{{ b }}\r\n", [["vue", 5]]],
  ])("reports %s", (_name, markdown, expected) => {
    expect(found(markdown)).toEqual(expected);
  });

  it.each([
    ["inline code", '`<script>` `onclick="x"` `javascript:x` ``{{ a ` b }}``'],
    ["a fenced code block", '```html\n<script>x</script>\n<a onclick="x">{{ a }}</a>\n```'],
    ["an indented code block", "a\n\n    <script>\n    {{ a }}"],
    [
      "HTML that pages use",
      "<details open>\n<summary>x</summary>\n\na<br>b<sub>2</sub>\n\n</details>",
    ],
    ["an ordinary link", '<a id="x" href="https://example.com/?a=javascript:x">x</a> [y](./z.md)'],
    ["an attribute that is not an event", '<Foo once only data-on="x" content="onclick=x" />'],
    ["comments", '<!-- <script> {{ a }} <a onclick="x"> -->\n\na <!-- {{ b }} --> c'],
    ["words in a sentence", "script と onclick と javascript: の話。{ a } と }} も書ける"],
    ["other attributes in braces", "## a {#my-id .on data-x=1}"],
    ["braces without a value", "型 {@code Foo} と {onclick} の話"],
    ["escaped tags and entities", "\\<script> &lt;script&gt; &#123;&#123; a }}"],
    ["an attribute value with braces", '<a title="{{ a }}">x</a>'],
    ["text inside v-pre", "<div v-pre>\n\n<div>{{ a }}</div>\n\n{{ b }}\n\n</div>"],
    ["a v-pre container", "::: v-pre\n{{ a }}\n:::"],
    ["a style block", "<style>\n.a::after { content: '{{ a }}' }\n</style>"],
  ])("accepts %s", (_name, markdown) => {
    expect(found(markdown)).toEqual([]);
  });
});

describe("findActiveContent compared with the docs site", () => {
  let evaluates: (markdown: string) => boolean;

  beforeAll(async () => {
    evaluates = await createSiteInterpolationCheck();
  });

  // Each case is also given to VitePress and the Vue parser, so the rule cannot drift from the site.
  it.each([
    "{{ a }}",
    "a \\{\\{ b }}",
    "&#123;&#123; a }}",
    "`{{ a }}`",
    "```text\n{{ a }}\n```",
    "a <code>{{ a }}</code>",
    "<div>\n{{ a }}\n</div>",
    "<div v-pre>\n\n{{ a }}\n\n</div>",
    "::: v-pre\n{{ a }}\n:::",
    "::: tip {{ a }}\nb\n:::",
    '<a title="{{ a }}">x</a>',
    "<!-- {{ a }} -->",
    "![{{ a }}](b.png)",
  ])("agrees on whether %j is evaluated", (markdown) => {
    const actual = findActiveContent(markdown).some(({ kind }) => kind === "vue");

    expect(actual).toBe(evaluates(markdown));
  });
});

describe("specdojo-docs-lint active-content", () => {
  it("prints the file, line and reason of each warning and exits 0", () => {
    const cwd = workspace({ "docs/a.md": "# a\n\n<script>x</script>\n\n{{ b }}\n" });

    const actual = run(cwd);

    expect(actual.status, actual.stderr).toBe(0);
    expect(actual.stderr).toMatch(/^docs\/a\.md:3: 警告: .*script/m);
    expect(actual.stderr).toMatch(/^docs\/a\.md:5: 警告: .*\{\{ b \}\}/m);
    expect(actual.stdout).toContain("1 ファイル、警告 2 件");
  });

  it("writes the messages in the configured output language", () => {
    const cwd = workspace({ "docs/a.md": "{{ b }}\n" }, "en");

    const actual = run(cwd, "docs/a.md");

    expect(actual.status).toBe(0);
    expect(actual.stderr).toContain("docs/a.md:1: warning: ");
    expect(actual.stdout).toContain("1 file(s), 1 warning(s)");
  });

  it("reads a path that contains glob characters as a file name", () => {
    const cwd = workspace({ "docs/[a].md": "{{ b }}\n" });

    expect(run(cwd, "docs/[a].md").stdout).toContain("警告 1 件");
  });

  it("exits 1 when no file matches, so that a misspelled path does not pass", () => {
    const actual = run(workspace({ "docs/a.md": "a\n" }), "docs/a.md", "missing/*.md");

    expect(actual.status).toBe(1);
    expect(actual.stderr).toContain("missing/*.md");
  });

  it("exits 2 for an unknown option", () => {
    expect(run(workspace({ "docs/a.md": "a\n" }), "--strict").status).toBe(2);
  });
});

describe("specdojo-docs-lint changed md", () => {
  function changed(files: string[], statuses: Record<string, number>, kind = "md") {
    const calls: string[][] = [];
    const status = runChangedCommand([kind], {
      listChanged: () => files,
      run: (argv) => {
        const [command, ...targets] = argv.slice(1) as [string, ...string[]];
        calls.push([command, ...targets]);
        return statuses[command] ?? 0;
      },
    });
    return { status, calls };
  }

  it("also checks the changed files under docs for active content", () => {
    const actual = changed(["README.md", "docs/a.md"], {});

    expect(actual.calls).toEqual([
      ["markdownlint", "README.md", "docs/a.md"],
      ["active-content", "docs/a.md"],
    ]);
  });

  it("keeps the exit code of markdownlint whatever active-content returns", () => {
    expect(changed(["docs/a.md"], { "active-content": 1 }).status).toBe(0);
    expect(changed(["docs/a.md"], { markdownlint: 1 }).status).toBe(1);
  });

  it("does not check active content without changed docs or for fm", () => {
    expect(changed(["README.md"], {}).calls).toHaveLength(1);
    expect(changed(["docs/a.md"], {}, "fm").calls).toHaveLength(1);
  });
});
