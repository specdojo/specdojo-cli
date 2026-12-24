import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  checkTranslationStaleness,
  formatTranslationStaleness,
} from "../../../src/docs/translation-staleness.js";

describe("translation staleness", () => {
  let repo: string;
  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), "translation-hash-"));
  });
  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  it("compares full source contents and identifies legacy metadata without git", () => {
    mkdirSync(join(repo, "docs/ja"), { recursive: true });
    mkdirSync(join(repo, "docs/en"), { recursive: true });
    const source = "---\ntitle: source\n---\nbody\n";
    const hash = createHash("sha256").update(source).digest("hex");
    for (const name of ["fresh", "stale", "legacy"]) {
      writeFileSync(
        join(repo, `docs/ja/${name}.md`),
        name === "stale" ? source + "changed\n" : source,
      );
      const metadata =
        name === "legacy" ? 'commit: "abc1234"' : `source_hash: "${hash}"\n    date: "2026-12-01"`;
      writeFileSync(
        join(repo, `docs/en/${name}.md`),
        `---\nspecdojo:\n  translated_from:\n    locale: ja\n    ${metadata}\n---\n`,
      );
    }
    const rows = checkTranslationStaleness(repo, { locales: ["ja", "en"] });
    expect(rows.map((row) => row.status)).toEqual(["fresh", "missing-translated-from", "stale"]);
    expect(formatTranslationStaleness(rows)).toContain(
      "git log -p --since=<translated_from.date> -- <source>",
    );
  });

  it("uses configured locales and reports a missing source", () => {
    mkdirSync(join(repo, ".specdojo"), { recursive: true });
    mkdirSync(join(repo, "docs/fr"), { recursive: true });
    mkdirSync(join(repo, "docs/en"), { recursive: true });
    writeFileSync(join(repo, ".specdojo/index-config.yaml"), "locales:\n  - ja\n  - fr\n");
    writeFileSync(join(repo, "docs/fr/orphan.md"), "---\nspecdojo:\n  id: x\n---\n");
    writeFileSync(join(repo, "docs/en/ignored.md"), "---\nspecdojo:\n  id: x\n---\n");
    expect(checkTranslationStaleness(repo)).toMatchObject([
      { translation: "docs/fr/orphan.md", status: "source-missing" },
    ]);
  });

  it("reads the list for translations that cannot hold the record in frontmatter", () => {
    const files = {
      "docs/ja/a.yaml": "name: 甲\n",
      "docs/en/a.yaml": "name: A\n",
      "docs/ja/b.yaml": "name: 乙 改\n",
      "docs/en/b.yaml": "name: B\n",
      "docs/ja/c.yaml": "name: 丙\n",
      "docs/en/c.yaml": "name: C\n",
      "docs/en/only-en.yaml": "name: not a translation\n",
      "docs/ja/plan.md": "# 計画\n",
      "docs/en/plan.md": "# Plan\n",
    };
    for (const locale of ["ja", "en"]) mkdirSync(join(repo, "docs", locale), { recursive: true });
    for (const [path, text] of Object.entries(files)) writeFileSync(join(repo, path), text);
    const entry = (path: string, text: string): string =>
      `  ${path}:\n    source_hash: ${createHash("sha256").update(text).digest("hex")}\n    date: "2026-12-01"\n`;
    writeFileSync(
      join(repo, "docs/en/translated-from.yaml"),
      "files:\n" +
        entry("a.yaml", "name: 甲\n") +
        entry("b.yaml", "name: 乙\n") +
        entry("plan.md", "# 計画\n") +
        entry("gone.yaml", "name: 丁\n"),
    );

    const rows = checkTranslationStaleness(repo, { locales: ["ja", "en"] });

    expect(rows.map((row) => [row.translation, row.status])).toEqual([
      ["docs/en/a.yaml", "fresh"],
      ["docs/en/b.yaml", "stale"],
      ["docs/en/c.yaml", "missing-translated-from"],
      ["docs/en/plan.md", "fresh"],
    ]);
  });

  it("treats a CRLF checkout of the source as fresh against the LF hash", () => {
    mkdirSync(join(repo, "docs/ja"), { recursive: true });
    mkdirSync(join(repo, "docs/en"), { recursive: true });
    const source = "---\ntitle: source\n---\nbody\n";
    const hash = createHash("sha256").update(source).digest("hex");
    writeFileSync(join(repo, "docs/ja/page.md"), source.replaceAll("\n", "\r\n"));
    writeFileSync(
      join(repo, "docs/en/page.md"),
      `---\nspecdojo:\n  translated_from:\n    locale: ja\n    source_hash: "${hash}"\n    date: "2026-12-01"\n---\n`,
    );

    const rows = checkTranslationStaleness(repo, { locales: ["ja", "en"] });

    expect(rows.map((row) => row.status)).toEqual(["fresh"]);
  });
});
