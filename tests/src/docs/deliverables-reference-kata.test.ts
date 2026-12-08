import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  buildKataCell,
  generateDeliverablesReference,
  syncDeliverablesReference,
  type KataDeclarations,
  type KataLookup,
} from "../../../src/docs/deliverables-reference-kata.js";

const REFERENCE = "docs/ja/specdojo/references/deliverables-reference.md";
const DIR = "docs/ja/specdojo/references";
const RULEBOOK = "docs/ja/specdojo/rulebooks/abc-rulebook.md";
const ENTRIES: Record<string, string> = {
  "specdojo:abc-sample": "docs/ja/specdojo/samples/abc-sample.md",
  "specdojo:abc-template": "docs/ja/specdojo/templates/abc-template.md",
  "specdojo:abc-recipe": "docs/ja/specdojo/recipes/abc-recipe.md",
};

function makeLookup(
  declarations: KataDeclarations,
  entries: Record<string, string>,
  missingFiles: string[] = [],
): KataLookup {
  return {
    readDeclarations: (path) => (path === RULEBOOK ? declarations : undefined),
    resolveId: (id) => entries[id],
    exists: (path) => !missingFiles.includes(path),
  };
}

describe("buildKataCell", () => {
  it("links every declared kata in ru, sa, te, re order", () => {
    const lookup = makeLookup(
      { sa: "specdojo:abc-sample", te: "specdojo:abc-template", re: "specdojo:abc-recipe" },
      ENTRIES,
    );

    expect(buildKataCell(DIR, RULEBOOK, lookup)).toBe(
      "[ru](../rulebooks/abc-rulebook.md) [sa](../samples/abc-sample.md) [te](../templates/abc-template.md) [re](../recipes/abc-recipe.md)",
    );
  });

  it("shows a dash for undeclared kata and omits not-needed ones", () => {
    const lookup = makeLookup({ sa: "specdojo:abc-sample", te: "not-needed" }, ENTRIES);

    expect(buildKataCell(DIR, RULEBOOK, lookup)).toBe(
      "[ru](../rulebooks/abc-rulebook.md) [sa](../samples/abc-sample.md) —",
    );
  });

  it("shows a dash when the declared document does not exist", () => {
    const lookup = makeLookup(
      { sa: "specdojo:abc-sample", re: "specdojo:unknown-recipe" },
      ENTRIES,
      ["docs/ja/specdojo/samples/abc-sample.md"],
    );

    expect(buildKataCell(DIR, RULEBOOK, lookup)).toBe("[ru](../rulebooks/abc-rulebook.md) — — —");
  });

  it("returns a dash for rows without a rulebook", () => {
    expect(buildKataCell(DIR, undefined, makeLookup({}, {}))).toBe("—");
  });
});

describe("generateDeliverablesReference", () => {
  const lookup = makeLookup({ sa: "specdojo:abc-sample", re: "not-needed" }, ENTRIES);
  const source = [
    "| ドキュメント | 目的 | 作成レシピ |",
    "| --- | --- | --- |",
    "| [ABC](../rulebooks/abc-rulebook.md) | 目的 | [レシピ](../recipes/abc-recipe.md) |",
    "| 生成ビュー | 目的 | — |",
  ].join("\n");

  it("replaces the legacy recipe column with the generated kata column", () => {
    const actual = generateDeliverablesReference(source, REFERENCE, lookup);

    expect(actual.split("\n")).toEqual([
      "| ドキュメント | 目的 | 型 |",
      "| --- | --- | --- |",
      "| [ABC](../rulebooks/abc-rulebook.md) | 目的 | [ru](../rulebooks/abc-rulebook.md) [sa](../samples/abc-sample.md) — |",
      "| 生成ビュー | 目的 | — |",
    ]);
  });

  it("is idempotent, and a stale column differs from the regenerated text", () => {
    const once = generateDeliverablesReference(source, REFERENCE, lookup);
    const stale = once.replace("[sa](../samples/abc-sample.md)", "—");

    expect(generateDeliverablesReference(once, REFERENCE, lookup)).toBe(once);
    expect(generateDeliverablesReference(stale, REFERENCE, lookup)).not.toBe(stale);
  });

  it("resolves wikilink rulebook cells", () => {
    const wiki = makeLookup({}, { ...ENTRIES, "specdojo:abc-rulebook": RULEBOOK });
    const input = [
      "| ドキュメント | 目的 |",
      "| --- | --- |",
      "| [[specdojo:abc-rulebook\\|ABC]] | 目的 |",
    ].join("\n");

    const actual = generateDeliverablesReference(input, REFERENCE, wiki);

    expect(actual.split("\n")[2]).toBe(
      "| [[specdojo:abc-rulebook\\|ABC]] | 目的 | [ru](../rulebooks/abc-rulebook.md) — — — |",
    );
  });
});

describe("syncDeliverablesReference without the reference document", () => {
  it("skips without writing or throwing when the document is absent", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "specdojo-test-"));

    try {
      const written = syncDeliverablesReference(dir, {}, { write: true });
      const checked = syncDeliverablesReference(dir, {}, { write: false });

      expect(written).toEqual({ changed: false, path: REFERENCE, missing: true });
      expect(checked).toEqual({ changed: false, path: REFERENCE, missing: true });
      expect(existsSync(path.join(dir, REFERENCE))).toBe(false);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
