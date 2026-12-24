import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  checkTranslationStructure,
  normalizeLinkTarget,
  parseGlossary,
  sourcePathOf,
  type TranslationFinding,
} from "../../../packages/docs-lint/src/translation-structure.js";
import { checkTranslationStaleness } from "../../../src/docs/translation-staleness.js";

const bin = resolve("packages/docs-lint/bin/specdojo-docs-lint.js");
const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

const SOURCE = `---
specdojo:
  id: specdojo:x-rulebook
  type: rulebook
---

# 題名

## 1. 禁止事項

正本は [[specdojo:a-guide|ガイド]] と [標準](../standards/b-standard.md#章) を見る。

| 項目 | 参照 |
| ---- | ---- |
| 甲   | [[specdojo:c-guide\\|丙]] |
| 乙   | -    |

\`\`\`sh
# 索引を作る
specdojo build --only index
\`\`\`
`;

const BODY = `
# Title

## 1. Prohibited content

The authoritative sources are [[specdojo:a-guide|the guide]] and [the standard](../standards/b-standard.md#chapter).

| Item | Reference |
| ---- | --------- |
| A    | [[specdojo:c-guide\\|C]] |
| B    | -         |

\`\`\`sh
# Build the index
specdojo build --only index
\`\`\`
`;

function translationOf(source: string, body = BODY, id = "specdojo:x-rulebook"): string {
  const hash = createHash("sha256").update(source).digest("hex");
  return `---
specdojo:
  id: ${id}
  type: rulebook
  translated_from:
    locale: ja
    source_hash: "${hash}"
    date: "2026-12-22"
---
${body}`;
}

const GLOSSARY = parseGlossary(`
terms:
  - term: 禁止事項
    englishName: prohibited content
  - term: 正本
    englishName: authoritative source
    aliases: [SSOT]
  - term: 要件
    englishName: requirement
  - term: 非機能要件
    englishName: non-functional requirements
  - term: 課題管理
    englishName: issue tracking
    aliases: [作業, issue log]
  - term: 旧語
    englishName: old word
    status: deprecated
`);

function check(translation: string, source = SOURCE): TranslationFinding[] {
  return checkTranslationStructure(
    {
      source,
      translation,
      sourcePath: "docs/ja/specdojo/rulebooks/x-rulebook.md",
      translationPath: "docs/en/specdojo/rulebooks/x-rulebook.md",
    },
    GLOSSARY,
  );
}

function checkBody(from: string, to: string): TranslationFinding[] {
  const body = BODY.replace(from, to);
  expect(body).not.toBe(BODY);
  return check(translationOf(SOURCE, body));
}

describe("translation structure", () => {
  it("accepts a translation with the same structure", () => {
    expect(check(translationOf(SOURCE))).toEqual([]);
  });

  it("reports the first heading whose level differs", () => {
    const findings = checkBody("## 1. Prohibited content", "### 1. Prohibited content");

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ kind: "heading", severity: "error" });
    expect(findings[0]!.message).toContain('source "## 禁止事項"');
  });

  it("reports a missing heading with both counts", () => {
    const findings = checkBody("## 1. Prohibited content\n", "");

    expect(findings[0]!.message).toContain("source 2, translation 1");
  });

  it("reports a different id", () => {
    expect(check(translationOf(SOURCE, BODY, "specdojo:y-rulebook"))).toMatchObject([
      { kind: "id", severity: "error" },
    ]);
  });

  it("reports changed wikilinks, including those in table cells, and changed links", () => {
    expect(checkBody("specdojo:c-guide", "specdojo:d-guide").map(({ message }) => message)).toEqual(
      [
        "link target [[specdojo:c-guide]]: source 1, translation 0",
        "link target [[specdojo:d-guide]]: source 0, translation 1",
      ],
    );
    expect(checkBody("b-standard.md", "z-standard.md")).toHaveLength(2);
  });

  it("ignores the section part of a wikilink because section names are translated", () => {
    expect(checkBody("specdojo:c-guide", "specdojo:c-guide#_1-overview")).toEqual([]);
    expect(checkBody("specdojo:c-guide", "specdojo:d-guide#_1-overview")).toHaveLength(2);
  });

  it("ignores wikilink notation inside code", () => {
    expect(check(translationOf(SOURCE, `${BODY}\nWrite \`[[id]]\`.\n`))).toEqual([]);
  });

  it("allows translated comments in code but reports changed commands", () => {
    const findings = checkBody("specdojo build --only index", "specdojo build");

    expect(findings).toMatchObject([{ kind: "code", severity: "error" }]);
    expect(findings[0]!.message).toContain("line 2 differs");
  });

  it("allows translated full-width symbols and table widths in code", () => {
    const code = (range: string, separator: string): string =>
      `# x\n\n\`\`\`text\n${range}\n| A | B |\n${separator}\n\`\`\`\n`;
    const source = code("P-01〜P-02", "| ------ | --- |");
    const versionless = ({ kind }: TranslationFinding): boolean => kind !== "version";

    expect(check(code("P-01 to P-02", "| --- | ----- |"), source).filter(versionless)).toEqual([]);
    expect(check(code("P-01 to P-02", "| --- |"), source).filter(versionless)).toMatchObject([
      { kind: "code" },
    ]);
  });

  it("reports code blocks that are missing or use another language", () => {
    expect(checkBody("```sh", "```bash")[0]!.message).toContain("language differs");
    expect(check(translationOf(SOURCE, BODY.replace(/```sh[\s\S]*```/u, "")))[0]!.message).toBe(
      "code blocks differ: source 1, translation 0",
    );
  });

  it("reports a different number of table rows", () => {
    expect(checkBody("| B    | -         |\n", "")).toMatchObject([
      {
        kind: "table",
        message: "table 1: source 2 rows x 2 columns, translation 1 rows x 2 columns",
      },
    ]);
  });

  it("warns when a glossary term in a heading is translated differently", () => {
    expect(checkBody("Prohibited content", "Things to avoid")).toMatchObject([
      {
        kind: "term",
        severity: "warning",
        message:
          '禁止事項: glossary term "prohibited content" not found in heading "Things to avoid"',
      },
    ]);
  });

  it("warns about repeated terms in the body, matching the longest term first", () => {
    const source = `${SOURCE}\n非機能要件、非機能要件、非機能要件。\n`;
    const translate = (text: string): TranslationFinding[] =>
      check(translationOf(source, `${BODY}\n${text}\n`), source);

    expect(translate("Non-functional requirements.")).toEqual([]);
    const findings = translate("Quality attributes.");
    expect(findings).toHaveLength(1);
    expect(findings[0]!.message).toContain("非機能要件");
  });

  it("reads terms with their English aliases and skips short aliases and deprecated terms", () => {
    expect(GLOSSARY.find(({ labels }) => labels.includes("課題管理"))).toEqual({
      labels: ["課題管理"],
      english: ["issue tracking", "issue log"],
    });
    expect(GLOSSARY.flatMap(({ labels }) => labels)).not.toContain("旧語");
  });

  it("compares relative links independently of the locale and the fragment", () => {
    expect(normalizeLinkTarget("../a.md#x", "docs/en/guides/b.md")).toBe(
      normalizeLinkTarget("../../ja/a.md#y", "docs/en/guides/b.md"),
    );
    expect(normalizeLinkTarget("#chapter", "docs/en/b.md")).toBe("#");
    expect(normalizeLinkTarget("https://example.com/ja/#a", "docs/en/b.md")).toBe(
      "https://example.com/ja/#a",
    );
  });

  it("finds the source path from the locale directory", () => {
    expect(sourcePathOf("docs/en/index.md", "# x\n")).toBe("docs/ja/index.md");
    expect(sourcePathOf("docs/ja/index.md", "# x\n")).toBeUndefined();
    expect(sourcePathOf("README.md", "# x\n")).toBeUndefined();
  });
});

describe("specdojo-docs-lint translation-structure", () => {
  function repository(files: Record<string, string>): string {
    const root = mkdtempSync(join(tmpdir(), "translation-structure-"));
    temporaryDirectories.push(root);
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), content);
    }
    return root;
  }

  function run(cwd: string, ...args: string[]) {
    return spawnSync(process.execPath, [bin, "translation-structure", ...args], {
      cwd,
      encoding: "utf8",
    });
  }

  it("fails on errors, and on warnings only with --strict", () => {
    const translation = translationOf(SOURCE, BODY.replace("Prohibited content", "Avoid"));
    const root = repository({
      "docs/ja/x.md": SOURCE,
      "docs/en/x.md": translation,
      "docs/ja/product/gl-kata.yaml":
        "terms:\n  - term: 禁止事項\n    englishName: prohibited content\n",
    });

    const lenient = run(root);
    expect(lenient.status, lenient.stderr).toBe(0);
    expect(lenient.stdout).toContain("docs/en/x.md: 0 errors, 1 warnings");
    expect(run(root, "--strict").status).toBe(1);

    writeFileSync(join(root, "docs/ja/x.md"), `${SOURCE}\n## 2. 追記\n`);
    const stale = run(root);
    expect(stale.status).toBe(1);
    expect(stale.stdout).toContain("[version]: stale");
    expect(stale.stdout).toContain("[heading]");
  });

  it("reports a missing source and unknown options", () => {
    const root = repository({ "docs/en/orphan.md": "# x\n" });

    const actual = run(root);
    expect(actual.status).toBe(1);
    expect(actual.stdout).toContain("source not found: docs/ja/orphan.md");
    expect(run(root, "--unknown").status).toBe(2);
    expect(run(root, "missing/*.md").stderr).toContain("No Markdown files matched");
  });

  it("accepts the version recorded in the list for files without frontmatter", () => {
    const source = "# 計画\n";
    const hash = createHash("sha256").update(source).digest("hex");
    const root = repository({
      "docs/ja/plan.md": source,
      "docs/en/plan.md": "# Plan\n",
      "docs/en/translated-from.yaml": `files:\n  plan.md:\n    source_hash: ${hash}\n    date: "2026-12-01"\n`,
    });

    expect(run(root).status).toBe(0);
    writeFileSync(join(root, "docs/ja/plan.md"), "# 計画 改\n");
    expect(run(root).stdout).toContain("[version]: stale");
  });

  it("judges the source version in the same way as index stale-translations", () => {
    const legacy = `---\nspecdojo:\n  id: x\n  translated_from:\n    locale: ja\n    commit: abc\n---\n${BODY}`;
    const cases = {
      fresh: { source: SOURCE, translation: translationOf(SOURCE) },
      crlf: { source: SOURCE.replaceAll("\n", "\r\n"), translation: translationOf(SOURCE) },
      stale: { source: `${SOURCE}\n追記\n`, translation: translationOf(SOURCE) },
      legacy: { source: SOURCE, translation: legacy },
    };
    const root = repository(
      Object.fromEntries(
        Object.entries(cases).flatMap(([name, { source, translation }]) => [
          [`docs/ja/${name}.md`, source],
          [`docs/en/${name}.md`, translation],
        ]),
      ),
    );

    const rows = checkTranslationStaleness(root, { locales: ["ja", "en"] });
    const fresh = Object.fromEntries(
      rows.map((row) => [row.translation.slice("docs/en/".length, -3), row.status === "fresh"]),
    );
    const accepted = Object.fromEntries(
      Object.entries(cases).map(([name, { source, translation }]) => [
        name,
        !check(translation, source).some(({ kind }) => kind === "version"),
      ]),
    );

    expect(accepted).toEqual(fresh);
    expect(fresh).toEqual({ fresh: true, crlf: true, stale: false, legacy: false });
  });
});
