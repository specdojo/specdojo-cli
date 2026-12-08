import { afterEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildDocIndex } from "../../../src/docs/doc-index.js";
import { assertDocIndexSchema, docIndexSchemaErrors } from "../../../src/docs/doc-index-schema.js";
import { load } from "../../../src/shared/yaml.js";

const created: string[] = [];

function makeRepo(): string {
  const repoRoot = mkdtempSync(join(tmpdir(), "specdojo-test-"));
  created.push(repoRoot);
  return repoRoot;
}

function writeRulebook(path: string, id: string): void {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(
    path,
    `---\nspecdojo:\n  id: ${id}\n  type: rulebook\n  status: draft\n---\n\n# Doc\n`,
    "utf8",
  );
}

afterEach(() => {
  for (const dir of created.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("doc-index.schema.yaml", () => {
  it("1 つのリポジトリで書いた doc-index.json は schema を通る", () => {
    const repoRoot = makeRepo();
    writeRulebook(join(repoRoot, "docs", "guide.md"), "single-guide");
    const outputPath = join(repoRoot, ".specdojo", "doc-index.json");

    buildDocIndex(join(repoRoot, "docs"), outputPath, repoRoot, undefined, {
      resourceRoots: { repositoryRoot: repoRoot, packageRoot: repoRoot },
    });

    const written: unknown = JSON.parse(readFileSync(outputPath, "utf8"));
    expect(docIndexSchemaErrors(written)).toEqual([]);
    expect(written).toMatchObject({ version: 1, entries: { "single-guide": "docs/guide.md" } });
  });

  it("repos を宣言した形では <repo>:<path> の値を書き、schema を通る", () => {
    const repoRoot = makeRepo();
    const kataRoot = makeRepo();
    writeRulebook(join(repoRoot, "docs", "guide.md"), "declared-guide");
    writeRulebook(
      join(kataRoot, "docs", "ja", "specdojo", "rulebooks", "core-rulebook.md"),
      "specdojo:core-rulebook",
    );
    const outputPath = join(repoRoot, ".specdojo", "doc-index.json");

    buildDocIndex(join(repoRoot, "docs"), outputPath, repoRoot, undefined, {
      resourceRoots: {
        repositoryRoot: repoRoot,
        packageRoot: repoRoot,
        workingKataRepo: { name: "specdojo-core", root: kataRoot },
      },
    });

    const written = JSON.parse(readFileSync(outputPath, "utf8")) as {
      entries: Record<string, string>;
    };
    expect(written.entries["specdojo:core-rulebook"]).toBe(
      "specdojo-core:docs/ja/specdojo/rulebooks/core-rulebook.md",
    );
    expect(docIndexSchemaErrors(written)).toEqual([]);
  });

  it("locales 設定時の localized も schema を通る", () => {
    const repoRoot = makeRepo();
    writeRulebook(join(repoRoot, "docs", "ja", "guide.md"), "shared-guide");
    writeRulebook(join(repoRoot, "docs", "en", "guide.md"), "shared-guide");
    mkdirSync(join(repoRoot, ".specdojo"), { recursive: true });
    writeFileSync(
      join(repoRoot, ".specdojo", "index-config.yaml"),
      "locales:\n  - ja\n  - en\n",
      "utf8",
    );
    const outputPath = join(repoRoot, ".specdojo", "doc-index.json");

    buildDocIndex(join(repoRoot, "docs"), outputPath, repoRoot, undefined, {
      resourceRoots: { repositoryRoot: repoRoot, packageRoot: repoRoot },
    });

    const written: unknown = JSON.parse(readFileSync(outputPath, "utf8"));
    expect(docIndexSchemaErrors(written)).toEqual([]);
    expect(written).toHaveProperty("localized.shared-guide.en", "docs/en/guide.md");
  });

  it("VS Code 拡張が読む version と entries を schema が必須にしている", () => {
    const schema = load(
      readFileSync(
        join(process.cwd(), "docs", "specdojo", "schemas", "v1", "doc-index.schema.yaml"),
        "utf8",
      ),
    ) as { required: string[]; properties: Record<string, unknown> };
    // 拡張のソースは別リポジトリへ移るため、拡張が読むキーは fixture を正とする（PJR-AV74）。
    // fixture と拡張のソースの一致は tests/packages/vscode-specdojo/doc-index-contract.test.ts が確かめる。
    const { keys: readKeys } = JSON.parse(
      readFileSync(
        join(import.meta.dirname, "..", "..", "fixtures", "doc-index", "extension-read-keys.json"),
        "utf8",
      ),
    ) as { keys: string[] };

    expect(readKeys).toContain("entries");
    for (const key of readKeys) expect(schema.properties).toHaveProperty(key);
    expect(schema.required).toEqual(expect.arrayContaining(["version", "entries"]));
  });

  it("通らない形は検出し、assertDocIndexSchema は書き込み先を含めて拒否する", () => {
    const invalid = { version: 2, entries: { "Bad ID": "docs\\a.md" }, extra: true };

    expect(docIndexSchemaErrors(invalid).length).toBeGreaterThanOrEqual(3);
    expect(() => assertDocIndexSchema(invalid, ".specdojo/doc-index.json")).toThrow(
      /not written: \.specdojo\/doc-index\.json/,
    );
  });
});
