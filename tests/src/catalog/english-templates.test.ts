import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { Command } from "commander";
import { dump, load } from "js-yaml";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { globFilesSync } from "../../../packages/docs-lint/src/glob-files.js";
import { registerCatalogCommands } from "../../../src/catalog/catalog.js";
import { scaffoldDoc } from "../../../src/catalog/scaffold.js";
import type { DctTemplateDoc } from "../../../src/catalog/types.js";
import { buildValidator, formatErrors } from "../../helpers/schema.js";

const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/u;
const PLACEHOLDER_RE = /_[A-Z][A-Z0-9_]*_/g;
const SOURCES = globFilesSync("docs/ja/specdojo/templates/*-template.yaml");

function english(source: string): string {
  return source.replace("docs/ja/", "docs/en/");
}

function placeholders(value: string): string[] {
  return (value.match(PLACEHOLDER_RE) ?? []).sort();
}

/** 日本語の値は差し込みの目印だけ、それ以外の値はそのまま比べる。 */
function expectSameStructure(source: unknown, translation: unknown, path: string): void {
  if (Array.isArray(source)) {
    expect(Array.isArray(translation), path).toBe(true);
    const items = translation as unknown[];
    expect(items.length, path).toBe(source.length);
    source.forEach((item, index) => expectSameStructure(item, items[index], `${path}[${index}]`));
  } else if (source && typeof source === "object") {
    const record = translation as Record<string, unknown>;
    expect(Object.keys(record), path).toEqual(Object.keys(source));
    for (const [key, value] of Object.entries(source)) {
      expectSameStructure(value, record[key], `${path}.${key}`);
    }
  } else if (typeof source === "string" && JAPANESE_RE.test(source)) {
    expect(typeof translation, path).toBe("string");
    expect(placeholders(translation as string), path).toEqual(placeholders(source));
  } else {
    expect(translation, path).toEqual(source);
  }
}

describe("English YAML templates", () => {
  it.each(SOURCES)("keeps the structure of %s without Japanese", (source) => {
    const japanese = readFileSync(source, "utf8");
    const translated = readFileSync(english(source), "utf8");

    expect(translated.split("\n").filter((line) => JAPANESE_RE.test(line))).toEqual([]);
    expect(translated.split("\n")[0]).toBe(japanese.split("\n")[0]);
    // 確定は日本語版の `status` だけに記録し、英語版は下書きのまま残るため、文書自身の `status` は比べない。
    const own = (text: string) => load(text) as Record<string, unknown>;
    const { status: confirmed, ...expected } = own(japanese);
    const { status, ...actual } = own(translated);
    expect(["draft", confirmed]).toContain(status);
    expectSameStructure(expected, actual, basename(source));
  });

  // 対応する schema の無い型（外部標準の形式など）のテンプレートは modeline を持たないため除く。
  it.each(SOURCES.filter((source) => readFileSync(source, "utf8").includes("$schema=")))(
    "gives the same result as the source against its declared schema (%s)",
    (source) => {
      const declared = /\$schema=(?:\.\.\/)+(\S+)/.exec(readFileSync(english(source), "utf8"))?.[1];
      const validator = buildValidator(`docs/${declared}`);
      const errors = (path: string): unknown => {
        validator(load(readFileSync(path, "utf8")));
        return (validator.errors ?? []).map(({ instancePath, keyword }) => [instancePath, keyword]);
      };

      // カタログ以外は差し込み前の雛形（validate=false）で、原文もそのままでは schema に合わない。
      expect(errors(english(source))).toEqual(errors(source));
    },
  );

  it.each(SOURCES.filter((source) => basename(source).startsWith("dct-")))(
    "matches the catalog schema before and after scaffolding (%s)",
    (source) => {
      const validator = buildValidator("docs/specdojo/schemas/v1/dct.schema.yaml");
      const template = load(readFileSync(english(source), "utf8")) as DctTemplateDoc;

      expect(validator(template), formatErrors(validator.errors)).toBe(true);
      expect(
        validator(scaffoldDoc(template, "prj-0001", "full")),
        formatErrors(validator.errors),
      ).toBe(true);
    },
  );
});

describe("catalog commands with kata_locale: en", () => {
  const catalogPath = "docs/ja/projects/prj-0001/catalog";
  const originalCwd = process.cwd();
  const originalExitCode = process.exitCode;
  let root: string;

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-english-templates-")));
    vi.stubEnv("SPECDOJO_PROJECT", "");
    process.chdir(root);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    process.exitCode = originalExitCode;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  function configure(kataLocale: "ja" | "en"): void {
    mkdirSync(join(root, ".specdojo"), { recursive: true });
    writeFileSync(
      join(root, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        kata_locale: kataLocale,
        output_locale: "en",
        projects: {
          "prj-0001": { base_path: "docs/ja/projects/prj-0001", catalog_path: "catalog" },
        },
      }),
    );
  }

  async function run(...args: string[]): Promise<string> {
    process.exitCode = 0;
    const shown: string[] = [];
    const capture = (chunk: string | Uint8Array): boolean => {
      shown.push(String(chunk));
      return true;
    };
    const stdout = vi.spyOn(process.stdout, "write").mockImplementation(capture);
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(capture);
    try {
      const program = new Command();
      registerCatalogCommands(program);
      await program.parseAsync(["catalog", ...args], { from: "user" });
    } finally {
      stdout.mockRestore();
      stderr.mockRestore();
    }
    return shown.join("");
  }

  const variables = ["TERM", "DOMAIN", "CONTEXT", "CONTAINER", "COMPONENT"].flatMap((name) => [
    "--var",
    `${name}=shop`,
  ]);

  it("scaffolds catalogs from the English templates, and they validate and build", async () => {
    configure("en");

    const scaffolded = await run("scaffold", "--size", "full", ...variables);
    expect(process.exitCode, scaffolded).toBe(0);
    const files = readdirSync(join(root, catalogPath)).filter((file) => file.endsWith(".yaml"));
    expect(files).toHaveLength(
      SOURCES.filter((source) => /dct-(?!data-model-cld)/.test(source)).length,
    );
    for (const file of files) {
      expect(readFileSync(join(root, catalogPath, file), "utf8"), file).not.toMatch(JAPANESE_RE);
    }

    // 索引は雛形を持たず、ファイルごとに分けた領域も 1 つの領域として書く。
    const domains = files.map((file) => {
      const doc = load(readFileSync(join(root, catalogPath, file), "utf8")) as { domain: string };
      return doc.domain;
    });
    writeFileSync(
      join(root, catalogPath, "dct-index.yaml"),
      dump({
        id: "prj-0001:dct-index",
        type: "project",
        status: "draft",
        title: "Example Deliverables Catalog",
        rulebook: "specdojo:dct-index-rulebook",
        project_id: "prj-0001",
        size: "full",
        groups: [
          {
            name: "Deliverables",
            domains: [...new Set(domains)].map((domain) => ({
              domain,
              name: domain,
              overview: `Manages the ${domain} deliverables.`,
            })),
          },
        ],
      }),
    );

    const validated = await run("validate");
    expect(process.exitCode, validated).toBe(0);
    expect(validated).not.toContain("ERROR");

    const built = await run("build");
    expect(process.exitCode, built).toBe(0);
    // 分けたファイルの同じ名前の group は、英語の名前でも 1 つの章にまとまる。
    const dataModel = readFileSync(join(root, catalogPath, "generated/dct-data-model.md"), "utf8");
    expect(dataModel).not.toMatch(JAPANESE_RE);
    expect(dataModel.match(/^#+ .*Business data dictionary$/gm)).toHaveLength(1);
  });

  it("scaffolds the assessment plan from the English template", async () => {
    configure("en");
    mkdirSync(join(root, catalogPath), { recursive: true });
    writeFileSync(join(root, "docs/overview.md"), "# Overview\n");
    // plan はリポジトリ相対のパスを記録するため、雛形を一時リポジトリへ写す。
    for (const locale of ["ja", "en"]) {
      const templates = `docs/${locale}/specdojo/templates`;
      cpSync(join(originalCwd, templates), join(root, templates), { recursive: true });
    }

    const shown = await run(
      ...["plan", "scaffold", "--domain", "data-flow", "--input", "docs/overview.md"],
    );

    const path = join(root, catalogPath, "plans/dct-plan-data-flow.yaml");
    expect(existsSync(path), shown).toBe(true);
    expect(readFileSync(path, "utf8")).toContain(
      "docs/en/specdojo/templates/dct-data-flow-template.yaml",
    );
  });

  it("keeps the Japanese templates for kata_locale: ja", async () => {
    configure("ja");

    await run("scaffold", "--size", "small", "--domain", "project-definition");

    expect(readFileSync(join(root, catalogPath, "dct-project-definition.yaml"), "utf8")).toContain(
      "title: 成果物カタログ（プロジェクト定義）",
    );
  });
});
