import { afterEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { validateBasedOn } from "../../../src/catalog/build.js";

let rootDir: string;

afterEach(() => {
  if (rootDir) rmSync(rootDir, { recursive: true, force: true });
});

type Item = {
  local_id: string;
  depends_on?: string[];
  based_on?: string[];
  path?: string;
  kind?: string;
  doc_id?: string;
};

type FileSpec = { name: string; items: Item[] };

const PROJECT_ID = "prj-test";

function deliverableYaml(item: Item): string {
  const lines = [
    `      - local_id: ${item.local_id}`,
    `        name: ${item.local_id}`,
    `        kind: ${item.kind ?? "work"}`,
    `        overview: o`,
    `        path: ${item.path ?? `${item.local_id}.md`}`,
    `        done_criteria:`,
    `          - text: t`,
    `            roles: [PO]`,
    `            viewpoint: vp-x`,
  ];
  if (item.depends_on && item.depends_on.length > 0) {
    lines.splice(3, 0, `        depends_on: [${item.depends_on.join(", ")}]`);
  }
  return lines.join("\n");
}

// Writes one or more dct-*.yaml (all project_id prj-test, base_path /docs) plus
// each work deliverable's document with the given based_on list. Returns the
// catalog path.
function setup(files: FileSpec[]): { catalogPath: string } {
  rootDir = mkdtempSync(join(tmpdir(), "specdojo-based-on-"));
  const catalogPath = join(rootDir, "catalog");
  const docsDir = join(rootDir, "docs");
  mkdirSync(catalogPath, { recursive: true });
  mkdirSync(docsDir, { recursive: true });

  for (const file of files) {
    const yaml = [
      `id: ${PROJECT_ID}:${file.name}`,
      "type: project",
      "status: draft",
      `project_id: ${PROJECT_ID}`,
      "domain: d",
      "base_path: /docs",
      "groups:",
      "  - deliverables:",
      file.items.map(deliverableYaml).join("\n"),
      "",
    ].join("\n");
    writeFileSync(join(catalogPath, `${file.name}.yaml`), yaml, "utf8");

    for (const item of file.items) {
      if ((item.kind ?? "work") !== "work") continue;
      const based = item.based_on ?? [];
      const fm = [
        "---",
        "specdojo:",
        `  id: ${item.doc_id ?? `${PROJECT_ID}:${item.local_id}`}`,
        "  type: project",
        "  status: draft",
      ];
      if (based.length > 0) {
        fm.push("  based_on:");
        for (const b of based) fm.push(`    - ${b}`);
      } else {
        fm.push("  based_on: []");
      }
      fm.push("---", "", `# ${item.local_id}`, "");
      writeFileSync(join(docsDir, item.path ?? `${item.local_id}.md`), fm.join("\n"), "utf8");
    }
  }

  return { catalogPath };
}

function dct(name: string, items: Item[]): FileSpec {
  return { name, items };
}

describe("validateBasedOn", () => {
  it("based_on が直接の depends_on に含まれていれば ok（完全 ID）", () => {
    const { catalogPath } = setup([
      dct("dct-a", [
        { local_id: "a" },
        { local_id: "b", depends_on: ["a"], based_on: ["prj-test:a"] },
      ]),
    ]);

    const result = validateBasedOn(catalogPath, rootDir, new Set());

    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("接頭辞なしのローカル参照も同一プロジェクトとして解決し閉包検査する", () => {
    const { catalogPath } = setup([
      dct("dct-a", [{ local_id: "a" }, { local_id: "b", depends_on: ["a"], based_on: ["a"] }]),
    ]);

    const result = validateBasedOn(catalogPath, rootDir, new Set());

    expect(result.ok).toBe(true);
  });

  it("接頭辞なしローカル参照が前提依存でなければエラー", () => {
    const { catalogPath } = setup([
      dct("dct-a", [
        { local_id: "a" },
        { local_id: "b", depends_on: ["a"] },
        { local_id: "c", depends_on: ["a"], based_on: ["b"] },
      ]),
    ]);

    const result = validateBasedOn(catalogPath, rootDir, new Set());

    expect(result.ok).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain("based_on 'b' (prj-test:b)");
  });

  it("範囲の外のエラーは、depends_on に足す local_id と循環するときの扱いを示す", () => {
    const { catalogPath } = setup([
      dct("dct-a", [
        { local_id: "a" },
        { local_id: "b", depends_on: ["a"] },
        { local_id: "c", depends_on: ["a"], based_on: ["prj-test:b"] },
      ]),
    ]);

    const ja = validateBasedOn(catalogPath, rootDir, new Set());
    const en = validateBasedOn(catalogPath, rootDir, new Set(), undefined, "en");

    expect(ja.errors).toHaveLength(1);
    expect(ja.errors[0]).toContain("c: based_on 'prj-test:b' (prj-test:b)");
    expect(ja.errors[0]).toContain("この項目の depends_on に 'b' を足してください");
    expect(ja.errors[0]).toContain("based_on から外して本文で参照してください");
    expect(en.errors).toHaveLength(1);
    expect(en.errors[0]).toContain("add 'b' to depends_on of this item in the catalog");
    expect(en.errors[0]).toContain("remove it from based_on and refer to it in the body");
  });

  it("別ファイルの同一プロジェクト依存もプロジェクト全体の閉包で解決する", () => {
    const { catalogPath } = setup([
      dct("dct-base", [{ local_id: "overview" }]),
      dct("dct-management", [
        { local_id: "org", depends_on: ["overview"], based_on: ["overview"] },
      ]),
    ]);

    const result = validateBasedOn(catalogPath, rootDir, new Set());

    expect(result.ok).toBe(true);
  });

  it("既知のグローバル/他プロジェクト参照は閉包検査の対象外", () => {
    const { catalogPath } = setup([
      dct("dct-a", [{ local_id: "a", based_on: ["external-standard", "prj-other:thing"] }]),
    ]);
    const known = new Set(["external-standard", "prj-other:thing"]);

    const result = validateBasedOn(catalogPath, rootDir, known);

    expect(result.ok).toBe(true);
  });

  it("解決できない参照はエラー（resolve-or-error / typo 検出）", () => {
    const { catalogPath } = setup([dct("dct-a", [{ local_id: "a", based_on: ["ghost-ref"] }])]);

    const result = validateBasedOn(catalogPath, rootDir, new Set());

    expect(result.ok).toBe(false);
    expect(result.errors[0]).toContain("based_on 'ghost-ref' を解決できません");
  });

  it("同一プロジェクトの非カタログ文書（既知ID）は解決でき閉包検査の対象外", () => {
    const { catalogPath } = setup([dct("dct-a", [{ local_id: "a", based_on: ["note"] }])]);
    const known = new Set(["prj-test:note"]);

    const result = validateBasedOn(catalogPath, rootDir, known);

    expect(result.ok).toBe(true);
  });

  it("文書ファイルが無い場合は警告にする", () => {
    const { catalogPath } = setup([dct("dct-a", [{ local_id: "a" }])]);
    rmSync(join(rootDir, "docs", "a.md"));

    const result = validateBasedOn(catalogPath, rootDir, new Set());

    expect(result.ok).toBe(true);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("a:");
  });

  it("文書の id が別の名前空間（型の sample など）なら based_on を閉包検査しない", () => {
    const { catalogPath } = setup([
      dct("dct-a", [
        { local_id: "a" },
        {
          local_id: "a-sample",
          doc_id: "specdojo:a-sample",
          based_on: ["a", "cr-2026-004"],
        },
      ]),
    ]);

    const result = validateBasedOn(catalogPath, rootDir, new Set());

    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("based_on が自分自身を参照するとエラー", () => {
    const { catalogPath } = setup([dct("dct-a", [{ local_id: "a", based_on: ["prj-test:a"] }])]);

    const result = validateBasedOn(catalogPath, rootDir, new Set());

    expect(result.ok).toBe(false);
    expect(result.errors[0]).toContain("自分自身");
  });
});

describe("validateBasedOn with standalone YAML documents", () => {
  // `b` depends on `a`; `c` lies outside b's closure. Only b's document is YAML.
  function setupYaml(content: string, path = "b.yaml"): { catalogPath: string } {
    const result = setup([
      dct("dct-a", [
        { local_id: "a" },
        { local_id: "b", depends_on: ["a"], path },
        { local_id: "c", depends_on: ["a"] },
      ]),
    ]);
    writeFileSync(join(rootDir, "docs", path), content, "utf8");
    return result;
  }

  const rootMetadata = (basedOn: string, id = "prj-test:b"): string =>
    `id: ${id}\ntype: project\nstatus: draft\nbased_on: ${basedOn}\nitems: []\n`;
  const extensionMetadata = (basedOn: string): string =>
    [
      "openapi: 3.1.0",
      "x-spec-meta:",
      "  id: prj-test:b",
      "  type: api",
      "  status: draft",
      `  based_on: ${basedOn}`,
      "paths: {}",
      "",
    ].join("\n");

  const locations = [
    { where: "the root", content: rootMetadata, path: "b.yaml" },
    { where: "the root of a .yml file", content: rootMetadata, path: "b.yml" },
    { where: "x-spec-meta", content: extensionMetadata, path: "b.yaml" },
  ];

  it.each(locations)("accepts based_on inside the closure in $where", ({ content, path }) => {
    const { catalogPath } = setupYaml(content('["prj-test:a"]'), path);

    const result = validateBasedOn(catalogPath, rootDir, new Set());

    expect(result).toEqual({ ok: true, errors: [], warnings: [] });
  });

  it.each(locations)(
    "reports the document, the reference and the fix for $where",
    ({ content, path }) => {
      const { catalogPath } = setupYaml(content('["prj-test:c"]'), path);

      const ja = validateBasedOn(catalogPath, rootDir, new Set());
      const en = validateBasedOn(catalogPath, rootDir, new Set(), undefined, "en");

      expect(ja.ok).toBe(false);
      expect(ja.errors).toHaveLength(1);
      expect(ja.errors[0]).toContain("b: based_on 'prj-test:c' (prj-test:c)");
      expect(ja.errors[0]).toContain("この項目の depends_on に 'c' を足してください");
      expect(en.errors[0]).toContain("add 'c' to depends_on of this item in the catalog");
    },
  );

  it("applies the same resolution rules as Markdown", () => {
    const { catalogPath } = setupYaml(rootMetadata("[external-standard, ghost-ref, b]"));

    const result = validateBasedOn(catalogPath, rootDir, new Set(["external-standard"]));

    expect(result.errors).toEqual([
      expect.stringContaining("based_on 'ghost-ref' を解決できません"),
      expect.stringContaining("based_on が自分自身を参照しています"),
    ]);
  });

  it("skips a YAML document whose id belongs to another namespace", () => {
    const { catalogPath } = setupYaml(rootMetadata("[c, ghost-ref]", "specdojo:b-sample"));

    expect(validateBasedOn(catalogPath, rootDir, new Set()).ok).toBe(true);
  });

  it("warns that based_on is not checked when the YAML cannot be read", () => {
    const { catalogPath } = setupYaml("id: [broken\n");

    const result = validateBasedOn(catalogPath, rootDir, new Set());

    expect(result.ok).toBe(true);
    expect(result.warnings).toEqual([
      expect.stringContaining("YAML を読めないため based_on を検証できません (docs/b.yaml)"),
    ]);
  });
});

describe("validateBasedOn with repository-qualified document paths", () => {
  // <rootDir>/project is the SpecDojo root; <rootDir>/cli is the declared repository beside it.
  const repoContext = { repos: [{ name: "cli", path: "../cli" }] };

  function writeDocument(path: string, id: string, basedOn: string[]): void {
    mkdirSync(dirname(path), { recursive: true });
    const based =
      basedOn.length > 0 ? ["  based_on:", ...basedOn.map((ref) => `    - ${ref}`)] : [];
    const lines = ["---", "specdojo:", `  id: ${id}`, "  type: project", "  status: draft"];
    writeFileSync(path, [...lines, ...based, "---", "", "# doc", ""].join("\n"), "utf8");
  }

  // Catalog with the given base_path: `b` depends on `a`; `c` lies outside b's closure.
  function setupRepos(
    basePath: string,
    bBasedOn: string[],
  ): { projectRoot: string; catalogPath: string } {
    rootDir = mkdtempSync(join(tmpdir(), "specdojo-based-on-repo-"));
    const projectRoot = join(rootDir, "project");
    const catalogPath = join(projectRoot, "catalog");
    mkdirSync(join(projectRoot, ".git"), { recursive: true });
    mkdirSync(catalogPath, { recursive: true });
    const yaml = [
      `id: ${PROJECT_ID}:dct-a`,
      "type: project",
      "status: draft",
      `project_id: ${PROJECT_ID}`,
      "domain: d",
      `base_path: "${basePath}"`,
      "groups:",
      "  - deliverables:",
      deliverableYaml({ local_id: "a" }),
      deliverableYaml({ local_id: "b", depends_on: ["a"] }),
      deliverableYaml({ local_id: "c" }),
      "",
    ].join("\n");
    writeFileSync(join(catalogPath, "dct-a.yaml"), yaml, "utf8");
    const docs = join(rootDir, "cli", "docs");
    writeDocument(join(docs, "a.md"), `${PROJECT_ID}:a`, []);
    writeDocument(join(docs, "b.md"), `${PROJECT_ID}:b`, bBasedOn);
    writeDocument(join(docs, "c.md"), `${PROJECT_ID}:c`, []);
    return { projectRoot, catalogPath };
  }

  it("reads documents of a declared repository and accepts based_on inside the closure", () => {
    const { projectRoot, catalogPath } = setupRepos("cli:docs", ["a"]);

    const result = validateBasedOn(catalogPath, projectRoot, new Set(), repoContext);

    expect(result).toEqual({ ok: true, errors: [], warnings: [] });
  });

  it("reports based_on outside the depends_on closure for a declared repository document", () => {
    const { projectRoot, catalogPath } = setupRepos("cli:docs", ["c"]);

    const result = validateBasedOn(catalogPath, projectRoot, new Set(), repoContext);

    expect(result.ok).toBe(false);
    expect(result.errors).toEqual([
      expect.stringContaining(
        "b: based_on 'c' (prj-test:c) が depends_on の推移閉包に含まれていません",
      ),
    ]);
  });

  it("reports a self reference in a declared repository document", () => {
    const { projectRoot, catalogPath } = setupRepos("cli:docs", ["b"]);

    const result = validateBasedOn(catalogPath, projectRoot, new Set(), repoContext);

    expect(result.errors).toEqual([
      expect.stringContaining("b: based_on が自分自身を参照しています"),
    ]);
  });

  it("warns with the repository name and config when the repository is not declared", () => {
    const { projectRoot, catalogPath } = setupRepos("cli:docs", ["a"]);

    const result = validateBasedOn(catalogPath, projectRoot, new Set(), { repos: [] });

    expect(result.ok).toBe(true);
    expect(result.warnings).toHaveLength(3);
    expect(result.warnings[0]).toContain(
      'a: based_on を検証する文書のリポジトリを解決できません (cli:docs/a.md): Undeclared repository "cli"',
    );
    expect(result.warnings[0]).toContain("projects.<project-id>.repos");
    expect(result.warnings[0]).not.toContain("見つかりません");
  });

  it("warns that the checkout is missing when the declared repository directory does not exist", () => {
    const { projectRoot, catalogPath } = setupRepos("cli:docs", ["a"]);

    const result = validateBasedOn(catalogPath, projectRoot, new Set(), {
      repos: [{ name: "cli", path: "../cli-missing" }],
    });

    expect(result.warnings).toHaveLength(3);
    expect(result.warnings[0]).toContain(
      `リポジトリ "cli" が手元にありません（${join(rootDir, "cli-missing")} に解決）`,
    );
  });

  it("keeps resolving un-prefixed paths in the project repository", () => {
    const { projectRoot, catalogPath } = setupRepos("/docs", []);
    const docs = join(projectRoot, "docs");
    writeDocument(join(docs, "a.md"), `${PROJECT_ID}:a`, []);
    writeDocument(join(docs, "b.md"), `${PROJECT_ID}:b`, ["c"]);
    writeDocument(join(docs, "c.md"), `${PROJECT_ID}:c`, []);

    const result = validateBasedOn(catalogPath, projectRoot, new Set(), repoContext);

    expect(result.errors).toEqual([expect.stringContaining("b: based_on 'c' (prj-test:c)")]);
  });
});
