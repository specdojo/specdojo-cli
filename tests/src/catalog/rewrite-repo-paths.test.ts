import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  applyRepoPathRewrite,
  parseRepoPathMapping,
  planRepoPathRewrite,
  rewriteRepoPath,
} from "../../../src/catalog/rewrite-repo-paths.js";

const MAPPINGS = [
  parseRepoPathMapping("/docs/ja/product/=cli"),
  parseRepoPathMapping("packages/vscode-specdojo/=vscode:"),
];

const CATALOG = `# yaml-language-server: $schema=x
id: prj-0001:dct-sample
base_path: /docs/ja/product/010
groups:
  - name: a
    base_path: samples
    deliverables:
      - local_id: one
        path: one.md
        evidence_refs:
          - kind: implementation
            path: "packages/vscode-specdojo/src/extension.ts" # note
          - kind: implementation
            path: docs/ja/projects/prj-0001/x.md
          - kind: implementation
            path: other:foo/bar.ts
`;

const GRADE = (path: string): string =>
  `# yaml-language-server: $schema=../../../../../../specdojo/schemas/v1/grade-result.schema.yaml\nversion: 1\ndocument: d\npath: ${path}\n`;

const CONTEXT = { rootDir: "/project", repoPaths: new Map([["cli", "../cli"]]) };

const directories: string[] = [];
afterEach(() => {
  for (const directory of directories.splice(0))
    rmSync(directory, { recursive: true, force: true });
});

function fixture(): { catalog: string; grade: string } {
  const root = mkdtempSync(join(tmpdir(), "specdojo-rewrite-"));
  directories.push(root);
  const catalog = join(root, "catalog");
  const grade = join(root, "grade", "results");
  mkdirSync(catalog, { recursive: true });
  mkdirSync(grade, { recursive: true });
  writeFileSync(join(catalog, "dct-sample.yaml"), CATALOG, "utf8");
  writeFileSync(join(grade, "prod.yaml"), GRADE("docs/ja/product/a.md"), "utf8");
  writeFileSync(join(grade, "proj.yaml"), GRADE("docs/ja/projects/prj-0001/a.md"), "utf8");
  return { catalog, grade };
}

describe("parseRepoPathMapping", () => {
  it("keeps the prefix path when no replacement is given and strips it when empty", () => {
    expect(parseRepoPathMapping("/docs/a/=cli")).toEqual({
      prefix: "docs/a",
      repo: "cli",
      replacement: "docs/a",
    });
    expect(parseRepoPathMapping("pkg/x/=vscode:").replacement).toBe("");
  });

  it("rejects a spec without a prefix or with an invalid repository name", () => {
    expect(() => parseRepoPathMapping("cli")).toThrow(/expected <prefix>=<repo>/);
    expect(() => parseRepoPathMapping("a=Bad_Name")).toThrow(/not a repository name/);
  });
});

describe("rewriteRepoPath", () => {
  it("qualifies a matching path, dropping the leading slash", () => {
    expect(rewriteRepoPath("/docs/ja/product/x.md", MAPPINGS)).toEqual({
      kind: "rewritten",
      value: "cli:docs/ja/product/x.md",
    });
  });

  it("replaces the prefix when a replacement is given", () => {
    expect(rewriteRepoPath("packages/vscode-specdojo/src/extension.ts", MAPPINGS)).toEqual({
      kind: "rewritten",
      value: "vscode:src/extension.ts",
    });
  });

  it("leaves paths outside the map and already qualified paths unchanged", () => {
    expect(rewriteRepoPath("docs/ja/projects/prj-0001/x.md", MAPPINGS)).toEqual({
      kind: "unchanged",
    });
    expect(rewriteRepoPath("docs/ja/product-x/a.md", MAPPINGS)).toEqual({ kind: "unchanged" });
    expect(rewriteRepoPath("cli:docs/ja/product/x.md", MAPPINGS)).toEqual({ kind: "unchanged" });
  });

  it("reports an undeclared repository prefix instead of rewriting it", () => {
    expect(rewriteRepoPath("other:foo", MAPPINGS)).toEqual({
      kind: "unknown-prefix",
      repo: "other",
    });
  });
});

describe("planRepoPathRewrite and applyRepoPathRewrite", () => {
  it("lists catalog rewrites and grade results to move without changing files", () => {
    const { catalog, grade } = fixture();

    const plan = planRepoPathRewrite(catalog, grade, MAPPINGS, CONTEXT);

    expect(plan.catalog.map(({ key, to }) => [key, to])).toEqual([
      ["base_path", "cli:docs/ja/product/010"],
      ["path", "vscode:src/extension.ts"],
    ]);
    expect(plan.gradeResults.map(({ to }) => to)).toEqual([join(grade, "cli", "prod.yaml")]);
    expect(plan.skipped).toHaveLength(1);
    expect(plan.skipped[0]?.reason).toMatch(/unknown repository prefix "other:"/);
    expect(readFileSync(join(catalog, "dct-sample.yaml"), "utf8")).toBe(CATALOG);
    expect(existsSync(join(grade, "prod.yaml"))).toBe(true);
  });

  it("rewrites in place keeping comments, moves the result and fixes the schema depth", () => {
    const { catalog, grade } = fixture();
    applyRepoPathRewrite(planRepoPathRewrite(catalog, grade, MAPPINGS, CONTEXT), MAPPINGS);

    const text = readFileSync(join(catalog, "dct-sample.yaml"), "utf8");
    expect(text).toContain("base_path: cli:docs/ja/product/010");
    expect(text).toContain('path: "vscode:src/extension.ts" # note');
    expect(text).toContain("path: docs/ja/projects/prj-0001/x.md");
    expect(text).toContain("path: other:foo/bar.ts");
    expect(existsSync(join(grade, "prod.yaml"))).toBe(false);
    expect(readFileSync(join(grade, "cli", "prod.yaml"), "utf8").split("\n")[0]).toBe(
      "# yaml-language-server: $schema=../../../../../../../specdojo/schemas/v1/grade-result.schema.yaml",
    );
    expect(existsSync(join(grade, "proj.yaml"))).toBe(true);
  });

  it("finds nothing to do on a second run", () => {
    const { catalog, grade } = fixture();
    applyRepoPathRewrite(planRepoPathRewrite(catalog, grade, MAPPINGS, CONTEXT), MAPPINGS);

    const plan = planRepoPathRewrite(catalog, grade, MAPPINGS, CONTEXT);

    expect(plan.catalog).toEqual([]);
    expect(plan.gradeResults).toEqual([]);
  });

  it("stops before changing anything when a move destination already exists", () => {
    const { catalog, grade } = fixture();
    mkdirSync(join(grade, "cli"));
    writeFileSync(join(grade, "cli", "prod.yaml"), "x\n", "utf8");

    expect(() =>
      applyRepoPathRewrite(planRepoPathRewrite(catalog, grade, MAPPINGS, CONTEXT), MAPPINGS),
    ).toThrow(/destination already exists/);
    expect(readFileSync(join(catalog, "dct-sample.yaml"), "utf8")).toBe(CATALOG);
  });
});
