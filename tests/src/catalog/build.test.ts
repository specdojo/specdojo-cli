import { describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildMarkdown,
  isDctTemplateCatalog,
  renderCatalogTemplateBody,
  validateDctDoc,
} from "../../../src/catalog/build.js";
import type {
  DctDoc,
  DctDeliverableItem,
  DctSection,
  DctTemplateDoc,
} from "../../../src/catalog/types.js";
import { catalogRenderText } from "../../../src/docs/catalog-text.js";
import { docsTranslator } from "../../../src/docs/messages/index.js";

function makeDoc(overrides: Partial<DctDoc> = {}): DctDoc {
  return {
    id: "dct-test",
    type: "project",
    status: "draft",
    project_id: "prj-test",
    domain: "テスト領域",
    groups: [{ name: "グループA", deliverables: [] }],
    ...overrides,
  };
}

function makeWorkItem(overrides: Partial<DctDeliverableItem> = {}): DctDeliverableItem {
  return {
    local_id: "item-1",
    name: "テスト成果物",
    kind: "work",
    overview: "概要",
    path: "docs/item-1.md",
    done_criteria: [{ text: "完了基準", roles: [], viewpoint: "" }],
    ...overrides,
  };
}

function makeSection(overrides: Partial<DctSection> = {}): DctSection {
  return { name: "セクション", deliverables: [], ...overrides };
}

function makeTemplateDoc(overrides: Partial<DctTemplateDoc> = {}): DctTemplateDoc {
  return {
    id: "specdojo:dct-architecture-template",
    type: "template",
    status: "draft",
    title: "成果物カタログ（アーキテクチャ）",
    rulebook: "specdojo:dct-rulebook",
    domain: "architecture",
    base_path: "/docs/ja/product/030-architecture",
    groups: [
      {
        name: "C4",
        base_path: "010-c4",
        deliverables: [
          {
            local_id: "cxd-_CONTEXT_",
            name: "C4コンテキスト図",
            kind: "work",
            overview: "対象システムと境界外の関係を定義する",
            path: "cxd-_CONTEXT_.md",
            done_criteria: [
              { text: "境界が正確に表現されていること", roles: ["BA"], viewpoint: "" },
            ],
          },
        ],
      },
    ],
    ...overrides,
  };
}

describe("isDctTemplateCatalog", () => {
  it("templates 配下の dct-*-template.yaml で type:template なら true", () => {
    const parsed = { type: "template", domain: "architecture", groups: [] };

    expect(
      isDctTemplateCatalog("docs/ja/specdojo/templates/dct-architecture-template.yaml", parsed),
    ).toBe(true);
  });

  it("インスタンス（type:project）や templates 外のパスは false", () => {
    const templateDoc = { type: "template", domain: "architecture", groups: [] };
    const projectDoc = { type: "project", domain: "architecture", groups: [] };

    expect(
      isDctTemplateCatalog("docs/ja/projects/prj-0001/catalog/dct-architecture.yaml", templateDoc),
    ).toBe(false);
    expect(
      isDctTemplateCatalog("docs/ja/specdojo/templates/dct-architecture-template.yaml", projectDoc),
    ).toBe(false);
  });
});

describe("renderCatalogTemplateBody", () => {
  it("成果物表と完了条件を描画し、YAML コードブロックを含まない", () => {
    const body = renderCatalogTemplateBody(makeTemplateDoc(), catalogRenderText(docsTranslator()));

    expect(body).toContain("## 1. C4");
    expect(body).toContain("| local-id | 成果物名 | 種別 | 根拠 | 概要 |");
    expect(body).toContain("| `cxd-_CONTEXT_` | C4コンテキスト図 | work | - |");
    expect(body).toContain("**`cxd-_CONTEXT_`** の完了条件:");
    expect(body).not.toContain("```yaml");
  });

  it("frontmatter や H1 を含まず本文セクションのみ返す", () => {
    const body = renderCatalogTemplateBody(makeTemplateDoc(), catalogRenderText(docsTranslator()));

    expect(body.startsWith("## 1.")).toBe(true);
    expect(body).not.toMatch(/^---/); // frontmatter フェンスを含まない
    expect(body).not.toContain("# 成果物カタログ");
  });
});

describe("validateDctDoc", () => {
  describe("rulebook の要否宣言", () => {
    it("not-needed は実在検証の対象外として受理する", () => {
      const item = makeWorkItem({ rulebook: "not-needed" });

      const result = validateDctDoc(
        makeDoc({ groups: [makeSection({ deliverables: [item] })] }),
        "/dummy/dct.yaml",
        undefined,
        process.cwd(),
      );

      expect(result.errors).toEqual([]);
    });

    it("undecided は要否未判断として実在検証の対象外で受理する", () => {
      const item = makeWorkItem({ rulebook: "undecided" });

      const result = validateDctDoc(
        makeDoc({ groups: [makeSection({ deliverables: [item] })] }),
        "/dummy/dct.yaml",
        undefined,
        process.cwd(),
      );

      expect(result.errors).toEqual([]);
    });

    it("宣言した rulebook の文書 ID が実在しなければエラーにする", () => {
      const item = makeWorkItem({ rulebook: "specdojo:missing-rulebook" });

      const result = validateDctDoc(
        makeDoc({ groups: [makeSection({ deliverables: [item] })] }),
        "/dummy/dct.yaml",
        undefined,
        process.cwd(),
      );

      expect(result.errors.join("\n")).toContain(
        "declared rulebook document id does not exist: specdojo:missing-rulebook",
      );
    });
  });

  describe("必須フィールドの検証", () => {
    it("全フィールドが正しい場合は ok:true を返す", () => {
      const result = validateDctDoc(makeDoc(), "/dummy/dct.yaml");
      expect(result.ok).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("id が空の場合はエラーを返す", () => {
      const result = validateDctDoc(makeDoc({ id: "" }), "/dummy/dct.yaml");
      expect(result.ok).toBe(false);
      expect(result.errors.some((e) => e.includes("id"))).toBe(true);
    });

    it("type が project 以外の場合はエラーを返す", () => {
      const doc = makeDoc();
      // @ts-expect-error intentional invalid type
      doc.type = "template";
      const result = validateDctDoc(doc, "/dummy/dct.yaml");
      expect(result.ok).toBe(false);
      expect(result.errors.some((e) => e.includes("type"))).toBe(true);
    });

    it("status が無効値の場合はエラーを返す", () => {
      const doc = makeDoc();
      // @ts-expect-error intentional invalid status
      doc.status = "unknown";
      const result = validateDctDoc(doc, "/dummy/dct.yaml");
      expect(result.ok).toBe(false);
      expect(result.errors.some((e) => e.includes("status"))).toBe(true);
    });

    it("project_id が空の場合はエラーを返す", () => {
      const result = validateDctDoc(makeDoc({ project_id: "" }), "/dummy/dct.yaml");
      expect(result.ok).toBe(false);
      expect(result.errors.some((e) => e.includes("project_id"))).toBe(true);
    });

    it("domain が空の場合はエラーを返す", () => {
      const result = validateDctDoc(makeDoc({ domain: "" }), "/dummy/dct.yaml");
      expect(result.ok).toBe(false);
      expect(result.errors.some((e) => e.includes("domain"))).toBe(true);
    });

    it("groups が空配列の場合は成果物がまだない領域として受理する", () => {
      const result = validateDctDoc(makeDoc({ groups: [] }), "/dummy/dct.yaml");
      expect(result).toEqual({ ok: true, errors: [], warnings: [] });
    });

    it("groups がない場合はエラーを返す", () => {
      const doc = { ...makeDoc() } as Record<string, unknown>;
      delete doc.groups;

      const result = validateDctDoc(doc as unknown as DctDoc, "/dummy/dct.yaml");

      expect(result.ok).toBe(false);
      expect(result.errors).toContain("/dummy/dct.yaml: missing required field: groups");
    });

    it("groups が配列でない場合はエラーを返す", () => {
      const doc = { ...makeDoc(), groups: "invalid" } as unknown as DctDoc;

      const result = validateDctDoc(doc, "/dummy/dct.yaml");

      expect(result.ok).toBe(false);
      expect(result.errors).toContain("/dummy/dct.yaml: groups must be an array");
    });

    it("エラーメッセージにファイルパスが含まれる", () => {
      const result = validateDctDoc(makeDoc({ id: "" }), "/path/to/my-doc.yaml");
      expect(result.errors[0]).toContain("/path/to/my-doc.yaml");
    });
  });

  describe("local_id の重複検証", () => {
    it("local_id に大文字が含まれる場合はエラーを返す", () => {
      const item = makeWorkItem({ local_id: "item-UPPER" });
      const doc = makeDoc({ groups: [makeSection({ deliverables: [item] })] });
      const result = validateDctDoc(doc, "/dummy/dct.yaml");
      expect(result.ok).toBe(false);
      expect(result.errors.some((e) => e.includes("invalid local_id"))).toBe(true);
    });

    it("同一 local_id が複数ある場合はエラーを返す", () => {
      const items: DctDeliverableItem[] = [
        makeWorkItem({ local_id: "dup-id" }),
        makeWorkItem({ local_id: "dup-id" }),
      ];
      const doc = makeDoc({ groups: [makeSection({ deliverables: items })] });
      const result = validateDctDoc(doc, "/dummy/dct.yaml");
      expect(result.ok).toBe(false);
      expect(result.errors.some((e) => e.includes("dup-id"))).toBe(true);
    });

    it("異なる local_id はエラーにならない", () => {
      const items: DctDeliverableItem[] = [
        makeWorkItem({ local_id: "item-a" }),
        makeWorkItem({ local_id: "item-b" }),
      ];
      const doc = makeDoc({ groups: [makeSection({ deliverables: items })] });
      const result = validateDctDoc(doc, "/dummy/dct.yaml");
      expect(result.ok).toBe(true);
    });

    it("ネストした groups の local_id も重複検証される", () => {
      const inner = makeSection({
        name: "内部",
        deliverables: [makeWorkItem({ local_id: "shared-id" })],
      });
      const outer = makeSection({
        name: "外部",
        deliverables: [makeWorkItem({ local_id: "shared-id" })],
        groups: [inner],
      });
      const result = validateDctDoc(makeDoc({ groups: [outer] }), "/dummy/dct.yaml");
      expect(result.ok).toBe(false);
      expect(result.errors.some((e) => e.includes("shared-id"))).toBe(true);
    });
  });

  describe("instance_id_pattern の検証", () => {
    it("小文字プレースホルダーを含むIDパターンを許可する", () => {
      const item = makeWorkItem({ instance_id_pattern: "item-{sequence}-{term}" });
      const doc = makeDoc({ groups: [makeSection({ deliverables: [item] })] });
      const result = validateDctDoc(doc, "/dummy/dct.yaml");
      expect(result.ok).toBe(true);
    });

    it("大文字プレースホルダーを含むIDパターンはエラーを返す", () => {
      const item = makeWorkItem({ instance_id_pattern: "item-{TERM}" });
      const doc = makeDoc({ groups: [makeSection({ deliverables: [item] })] });
      const result = validateDctDoc(doc, "/dummy/dct.yaml");
      expect(result.ok).toBe(false);
      expect(result.errors.some((e) => e.includes("invalid instance_id_pattern"))).toBe(true);
    });
  });

  describe("kind:work の必須フィールド検証", () => {
    it("kind:work に path がない場合はエラーを返す", () => {
      const item = makeWorkItem({ path: undefined });
      const doc = makeDoc({ groups: [makeSection({ deliverables: [item] })] });
      const result = validateDctDoc(doc, "/dummy/dct.yaml");
      expect(result.ok).toBe(false);
      expect(result.errors.some((e) => e.includes("path"))).toBe(true);
    });

    it("kind:work に done_criteria がない場合はエラーを返す", () => {
      const item = makeWorkItem({ done_criteria: [] });
      const doc = makeDoc({ groups: [makeSection({ deliverables: [item] })] });
      const result = validateDctDoc(doc, "/dummy/dct.yaml");
      expect(result.ok).toBe(false);
      expect(result.errors.some((e) => e.includes("done_criteria"))).toBe(true);
    });

    it("kind:control は path / done_criteria なしでもエラーにならない", () => {
      const item: DctDeliverableItem = {
        local_id: "ctrl-1",
        name: "管理成果物",
        kind: "control",
        overview: "概要",
      };
      const doc = makeDoc({ groups: [makeSection({ deliverables: [item] })] });
      const result = validateDctDoc(doc, "/dummy/dct.yaml");
      expect(result.ok).toBe(true);
    });
  });

  describe("evidence_refs の検証", () => {
    function validateEvidenceSource(source: string, path = "src/evidence.ts") {
      const root = mkdtempSync(join(tmpdir(), "specdojo-evidence-"));
      try {
        mkdirSync(join(root, "src"));
        writeFileSync(join(root, path), source, "utf8");
        const item = makeWorkItem({
          evidence_refs: [{ kind: "implementation", path, purpose: "本体の確認" }],
        });
        return validateDctDoc(
          makeDoc({ groups: [makeSection({ deliverables: [item] })] }),
          "catalog/dct-test.yaml",
          undefined,
          root,
        );
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }

    it.each([
      'export { run } from "./core.js";',
      'export type { State as RunState } from "./types.js";',
      'export { type State, run as execute } from "./core.js";',
      'export * from "./core.js";\nexport * as types from "./types.js";',
      'export type * from "./types.js";\nexport type * as types from "./types.js";',
      '// 入口\nexport {\n /* 本体へ */ run,\n type State,\n} from "./core.js"\n',
      'export{run}from"./core.js"\nexport type{State}from"./types.js"',
      'export { "run-command" as run } from "./core.js";',
      'export {} from "./core.js";',
      'export { run } from "https://example.test/core.js"; // URL 中の // はコメントではない',
    ])("re-export だけなら文脈付きで警告しエラーにはしない: %s", (source) => {
      const result = validateEvidenceSource(source);

      expect(result.ok).toBe(true);
      expect(result.errors).toEqual([]);
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0]).toContain("catalog/dct-test.yaml: item-1:");
      expect(result.warnings[0]).toContain("src/evidence.ts");
      expect(result.warnings[0]).toContain("re-export だけ");
    });

    it.each([
      "export function run() { return true; }",
      'export { run } from "./core.js";\nexport const state = "ready";',
      'const state = "ready";\nexport type { State } from "./types.js";',
      'import { run } from "./core.js";\nexport { run };',
      "export type State = 'ready' | 'done';",
      'export const example = `export { run } from "./core.js";`;',
      "",
      '// export { run } from "./core.js";\n/* 型の説明 */',
    ])("本体・ローカル export・空ファイルは警告しない: %s", (source) => {
      const result = validateEvidenceSource(source);

      expect(result.ok).toBe(true);
      expect(result.warnings).toEqual([]);
    });

    it.each(["js", "mjs", "cjs", "jsx", "mts", "cts", "tsx"])(
      "%s の re-export も警告する",
      (extension) => {
        const result = validateEvidenceSource(
          'export * from "./core.js";',
          `src/evidence.${extension}`,
        );
        expect(result.ok).toBe(true);
        expect(result.warnings).toHaveLength(1);
      },
    );

    it("JavaScript / TypeScript 以外を re-export として検査しない", () => {
      const result = validateEvidenceSource('export * from "./core.js";', "src/evidence.txt");
      expect(result.ok).toBe(true);
      expect(result.warnings).toEqual([]);
    });

    it("正準な既存実装パスを許可する", () => {
      const item = makeWorkItem({
        evidence_refs: [
          {
            kind: "implementation",
            path: "src/catalog/build.ts",
            purpose: "カタログ検証の現在動作",
          },
        ],
      });
      const doc = makeDoc({ groups: [makeSection({ deliverables: [item] })] });

      const result = validateDctDoc(doc, "/dummy/dct.yaml", undefined, process.cwd());

      expect(result.ok).toBe(true);
      expect(result.warnings).toEqual([]);
    });

    it("責務単位のディレクトリ参照をファイルとして読まない", () => {
      const item = makeWorkItem({
        evidence_refs: [{ kind: "implementation", path: "src/catalog", purpose: "カタログの責務" }],
      });
      const result = validateDctDoc(
        makeDoc({ groups: [makeSection({ deliverables: [item] })] }),
        "/dummy/dct.yaml",
        undefined,
        process.cwd(),
      );
      expect(result.ok).toBe(true);
      expect(result.warnings).toEqual([]);
    });

    it.each(["/src/catalog/build.ts", "../src/catalog/build.ts", "src\\catalog\\build.ts"])(
      "非正準パス %s を拒否する",
      (path) => {
        const item = makeWorkItem({
          evidence_refs: [{ kind: "implementation", path, purpose: "カタログ検証の現在動作" }],
        });
        const doc = makeDoc({ groups: [makeSection({ deliverables: [item] })] });

        const result = validateDctDoc(doc, "/dummy/dct.yaml");

        expect(result.ok).toBe(false);
        expect(result.errors.some((error) => error.includes("canonical repo-relative"))).toBe(true);
      },
    );

    it("存在しないパスを拒否する", () => {
      const item = makeWorkItem({
        evidence_refs: [
          {
            kind: "implementation",
            path: "src/does-not-exist.ts",
            purpose: "存在確認",
          },
        ],
      });
      const doc = makeDoc({ groups: [makeSection({ deliverables: [item] })] });

      const result = validateDctDoc(doc, "/dummy/dct.yaml", undefined, process.cwd());

      expect(result.ok).toBe(false);
      expect(result.errors.some((error) => error.includes("path does not exist"))).toBe(true);
    });

    describe("宣言したリポジトリの <repo>:<path>", () => {
      function validateRepoEvidence(path: string, withApp1 = true, symbol?: string) {
        const parent = mkdtempSync(join(tmpdir(), "specdojo-evidence-repo-"));
        try {
          const root = join(parent, "main");
          mkdirSync(root);
          if (withApp1) {
            mkdirSync(join(parent, "app1", "src"), { recursive: true });
            writeFileSync(join(parent, "app1", "src", "core.ts"), "export const a = 1;\n", "utf8");
            writeFileSync(
              join(parent, "app1", "src", "index.ts"),
              'export * from "./core.js";\n',
              "utf8",
            );
          }
          const item = makeWorkItem({
            evidence_refs: [
              {
                kind: "implementation",
                path,
                purpose: "プロダクトの実装",
                ...(symbol ? { symbol } : {}),
              },
            ],
          });
          return validateDctDoc(
            makeDoc({ groups: [makeSection({ deliverables: [item] })] }),
            "catalog/dct-test.yaml",
            undefined,
            root,
            { repos: [{ name: "app1", path: "../app1" }] },
          );
        } finally {
          rmSync(parent, { recursive: true, force: true });
        }
      }

      it("宣言したリポジトリの中で存在を確かめる", () => {
        const result = validateRepoEvidence("app1:src/core.ts");

        expect(result.errors).toEqual([]);
        expect(result.warnings).toEqual([]);
      });

      it("宣言したリポジトリの中で re-export だけのファイルを警告する", () => {
        const result = validateRepoEvidence("app1:src/index.ts");

        expect(result.ok).toBe(true);
        expect(result.warnings[0]).toContain("app1:src/index.ts");
        expect(result.warnings[0]).toContain("re-export だけ");
      });

      it("宣言したリポジトリに無いパスを拒否する", () => {
        const result = validateRepoEvidence("app1:src/missing.ts");

        expect(result.errors).toEqual([
          "catalog/dct-test.yaml: item-1: evidence_refs path does not exist: app1:src/missing.ts",
        ]);
      });

      it("宣言していないリポジトリを拒否する", () => {
        const result = validateRepoEvidence("app9:src/core.ts");

        expect(result.ok).toBe(false);
        expect(result.errors[0]).toContain('Undeclared repository "app9"');
      });

      it("手元に無いリポジトリを、存在しないパスと区別して拒否する", () => {
        const result = validateRepoEvidence("app1:src/core.ts", false);

        expect(result.ok).toBe(false);
        expect(result.errors[0]).toContain(
          'repository "app1" for "app1:src/core.ts" is not available',
        );
      });

      it("宣言したリポジトリのファイルの中で symbol を確かめる", () => {
        expect(validateRepoEvidence("app1:src/core.ts", true, "a").errors).toEqual([]);
        expect(validateRepoEvidence("app1:src/core.ts", true, "b").errors).toEqual([
          expect.stringContaining("app1:src/core.ts: symbol b is not declared"),
        ]);
      });

      it("export * で転送するだけのファイルの symbol を誤りにする", () => {
        const result = validateRepoEvidence("app1:src/index.ts", true, "a");

        expect(result.errors).toEqual([
          expect.stringContaining("app1:src/index.ts: symbol a is not declared"),
        ]);
      });

      it("リポジトリの外へ出るパスを拒否する", () => {
        const result = validateRepoEvidence("app1:../main/x.ts");

        expect(result.ok).toBe(false);
        expect(result.errors[0]).toContain('escapes repository "app1"');
      });
    });

    it("宣言していないリポジトリの base_path と path を拒否する", () => {
      const item = makeWorkItem({ path: "app9:docs/a.md" });
      const doc = makeDoc({
        base_path: "app1:docs",
        groups: [makeSection({ deliverables: [item] })],
      });

      const result = validateDctDoc(doc, "/dummy/dct.yaml", undefined, undefined, {
        repos: [{ name: "app1", path: "../app1" }],
      });

      expect(result.errors).toEqual([
        expect.stringContaining('item-1: path: Undeclared repository "app9"'),
      ]);
    });

    describe("symbol", () => {
      function validateSymbol(file: string, content: string, refs: Array<{ symbol?: string }>) {
        const root = mkdtempSync(join(tmpdir(), "specdojo-evidence-symbol-"));
        try {
          mkdirSync(join(root, "lib"));
          writeFileSync(join(root, "lib", file), content, "utf8");
          const item = makeWorkItem({
            evidence_refs: refs.map((ref) => ({
              kind: "implementation" as const,
              path: `lib/${file}`,
              purpose: "検証の本体",
              ...ref,
            })),
          });
          return validateDctDoc(
            makeDoc({ groups: [makeSection({ deliverables: [item] })] }),
            "catalog/dct-test.yaml",
            undefined,
            root,
          );
        } finally {
          rmSync(root, { recursive: true, force: true });
        }
      }

      it("同じファイルの別の symbol を並べて書ける", () => {
        const result = validateSymbol(
          "core.ts",
          "export function a() {}\nexport class B { run() {} }\n",
          [{ symbol: "a" }, { symbol: "B.run" }, {}],
        );

        expect(result.errors).toEqual([]);
      });

      it("同じファイルの同じ symbol の重複を拒否する", () => {
        const result = validateSymbol("core.ts", "export function a() {}\n", [
          { symbol: "a" },
          { symbol: "a" },
        ]);

        expect(result.errors).toEqual([
          "catalog/dct-test.yaml: item-1: duplicate evidence_refs path: lib/core.ts (symbol a)",
        ]);
      });

      it("re-export だけの symbol を、本体のファイルを指すよう求めて拒否する", () => {
        const result = validateSymbol("index.ts", 'export { a } from "./core.js";\n', [
          { symbol: "a" },
        ]);

        expect(result.errors).toEqual([
          "catalog/dct-test.yaml: item-1: evidence_refs lib/index.ts: symbol a is only re-exported; reference the file that implements it",
        ]);
      });

      it("TypeScript・JavaScript 以外のファイルの symbol を拒否する", () => {
        const result = validateSymbol("notes.md", "# Notes\n", [{ symbol: "Notes" }]);

        expect(result.errors[0]).toContain(
          "symbol is supported only for TypeScript / JavaScript files",
        );
      });

      it("識別子でない symbol を拒否する", () => {
        const result = validateSymbol("core.ts", "export function a() {}\n", [{ symbol: "a b" }]);

        expect(result.errors).toEqual([
          "catalog/dct-test.yaml: item-1: evidence_refs symbol must be an identifier or Class.member: a b",
        ]);
      });
    });

    it("重複パスと過度に広い参照を拒否する", () => {
      const item = makeWorkItem({
        evidence_refs: [
          { kind: "implementation", path: "src", purpose: "全実装" },
          { kind: "implementation", path: "src", purpose: "重複した全実装" },
        ],
      });
      const doc = makeDoc({ groups: [makeSection({ deliverables: [item] })] });

      const result = validateDctDoc(doc, "/dummy/dct.yaml");

      expect(result.ok).toBe(false);
      expect(result.errors.some((error) => error.includes("duplicate evidence_refs path"))).toBe(
        true,
      );
      expect(result.errors.some((error) => error.includes("overly broad"))).toBe(true);
    });
  });

  describe("depends_on の外部参照警告", () => {
    it("同一ファイル内に存在しない depends_on は警告を返す", () => {
      const item = makeWorkItem({ local_id: "item-a", depends_on: ["nonexistent"] });
      const doc = makeDoc({ groups: [makeSection({ deliverables: [item] })] });
      const result = validateDctDoc(doc, "/dummy/dct.yaml");
      expect(result.ok).toBe(true);
      expect(result.warnings.some((w) => w.includes("nonexistent"))).toBe(true);
    });

    it("同一ファイル内に存在する depends_on は警告にならない", () => {
      const items: DctDeliverableItem[] = [
        makeWorkItem({ local_id: "item-a" }),
        makeWorkItem({ local_id: "item-b", depends_on: ["item-a"] }),
      ];
      const doc = makeDoc({ groups: [makeSection({ deliverables: items })] });
      const result = validateDctDoc(doc, "/dummy/dct.yaml");
      expect(result.ok).toBe(true);
      expect(result.warnings).toHaveLength(0);
    });

    it("knownLocalIds に含まれていれば別ファイルの depends_on でも警告にならない", () => {
      const item = makeWorkItem({ local_id: "item-a", depends_on: ["cross-file-dep"] });
      const doc = makeDoc({ groups: [makeSection({ deliverables: [item] })] });
      const known = new Set(["item-a", "cross-file-dep"]);

      const result = validateDctDoc(doc, "/dummy/dct.yaml", known);

      expect(result.ok).toBe(true);
      expect(result.warnings).toHaveLength(0);
    });

    it("knownLocalIds を渡してもカタログ全体に無い depends_on は警告を返す", () => {
      const item = makeWorkItem({ local_id: "item-a", depends_on: ["ghost"] });
      const doc = makeDoc({ groups: [makeSection({ deliverables: [item] })] });
      const known = new Set(["item-a"]);

      const result = validateDctDoc(doc, "/dummy/dct.yaml", known);

      expect(result.warnings.some((w) => w.includes("ghost") && w.includes("catalog"))).toBe(true);
    });
  });
});

describe("buildMarkdown", () => {
  it("各成果物テーブルの直前に prettier-ignore を出力する", () => {
    const sections = [
      makeSection({ name: "セクションA", deliverables: [makeWorkItem()] }),
      makeSection({
        name: "セクションB",
        deliverables: [makeWorkItem({ local_id: "item-2" })],
      }),
    ];
    const markdown = buildMarkdown(makeDoc({ groups: sections }));

    expect(markdown.match(/<!-- prettier-ignore -->\n\| local-id/g)).toHaveLength(2);
  });

  it("instance_id_pattern がある場合だけ実体IDパターン列を出力する", () => {
    const recurring: DctDeliverableItem = {
      local_id: "item-entry",
      instance_id_pattern: "item-{sequence}-{term}",
      name: "反復成果物",
      kind: "control",
      overview: "概要",
    };
    const doc = makeDoc({ groups: [makeSection({ deliverables: [recurring] })] });
    const markdown = buildMarkdown(doc);
    expect(markdown).toContain("| local-id | 実体IDパターン |");
    expect(markdown).toContain("| `item-entry` | `item-{sequence}-{term}` |");
  });
});
