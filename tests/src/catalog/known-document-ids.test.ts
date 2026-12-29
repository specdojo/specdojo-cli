import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { validateBasedOn } from "../../../src/catalog/build.js";
import { knownDocumentIds } from "../../../src/catalog/known-document-ids.js";
import type { DctValidationResult } from "../../../src/catalog/types.js";

// <parent>/main is the project repository, <parent>/package the installed SpecDojo package and
// <parent>/app a declared product repository.
let parent: string;
let root: string;
let packageRoot: string;
const repoContext = { repos: [{ name: "app", path: "../app" }] };

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function markdown(id: string, basedOn: string[] = []): string {
  return `---\nspecdojo:\n  id: ${id}\n  type: spec\n  status: draft\n  based_on: ${JSON.stringify(basedOn)}\n---\n\n# ${id}\n`;
}

function yaml(id: string, basedOn: string[]): string {
  return `id: ${id}\ntype: project\nstatus: draft\nbased_on: ${JSON.stringify(basedOn)}\n`;
}

beforeEach(() => {
  parent = mkdtempSync(join(tmpdir(), "specdojo-known-ids-"));
  root = join(parent, "main");
  packageRoot = join(parent, "package");
  mkdirSync(join(root, ".git"), { recursive: true });
  write(join(root, "docs/ja/note.md"), markdown("prj-test:note"));
  const kata = join(packageRoot, "docs/ja/specdojo");
  write(join(kata, "guides/flow-guide.md"), markdown("specdojo:flow-guide"));
  write(join(kata, "standards/naming-standard.md"), markdown("specdojo:naming-standard"));
  write(join(kata, "references/cli-reference.md"), markdown("specdojo:cli-reference"));
  write(join(kata, "rulebooks/cart-rulebook.md"), markdown("specdojo:cart-rulebook"));
  write(join(kata, "trash/old-guide.md"), markdown("specdojo:old-guide"));
  write(join(packageRoot, "docs/ja/product/inner.md"), markdown("package-inner"));
  // The same id in both languages is one document.
  write(
    join(packageRoot, "docs/en/specdojo/guides/flow-guide.md"),
    markdown("specdojo:flow-guide"),
  );
  write(join(parent, "app/docs/ja/product/sales.md"), markdown("cdfd-sales"));
  write(join(parent, "app/docs/ja/product/api.yaml"), yaml("ifx-sales", []));
});

afterEach(() => {
  rmSync(parent, { recursive: true, force: true });
});

function validate(fileName: "a.md" | "a.yaml", basedOn: string[]): DctValidationResult {
  const catalogPath = join(root, "catalog");
  write(
    join(catalogPath, "dct-a.yaml"),
    [
      "id: prj-test:dct-a",
      "type: project",
      "status: draft",
      "project_id: prj-test",
      "domain: a",
      "base_path: /docs",
      "groups:",
      "  - deliverables:",
      "      - local_id: a",
      "        name: a",
      "        kind: work",
      `        path: ${fileName}`,
      "",
    ].join("\n"),
  );
  const content =
    fileName === "a.md" ? markdown("prj-test:a", basedOn) : yaml("prj-test:a", basedOn);
  write(join(root, "docs", fileName), content);
  return validateBasedOn(
    catalogPath,
    root,
    knownDocumentIds(root, repoContext, packageRoot),
    repoContext,
  );
}

describe.each(["a.md", "a.yaml"] as const)("based_on of %s", (fileName) => {
  it("resolves documents bundled with the package that docs/ does not have", () => {
    const result = validate(fileName, [
      "specdojo:flow-guide",
      "specdojo:naming-standard",
      "specdojo:cli-reference",
      "specdojo:cart-rulebook",
    ]);

    expect(result).toEqual({ ok: true, errors: [], warnings: [] });
  });

  it("resolves documents of a declared product repository", () => {
    expect(validate(fileName, ["cdfd-sales", "ifx-sales"])).toEqual({
      ok: true,
      errors: [],
      warnings: [],
    });
  });

  it("reports ids that neither the package nor a product repository has", () => {
    const result = validate(fileName, ["specdojo:no-such-guide", "cdfd-missing"]);

    expect(result.errors).toEqual([
      expect.stringContaining("based_on 'specdojo:no-such-guide' を解決できません"),
      expect.stringContaining("based_on 'cdfd-missing' を解決できません"),
    ]);
  });
});

describe("knownDocumentIds", () => {
  it("leaves out package documents that are not distributed", () => {
    const known = knownDocumentIds(root, repoContext, packageRoot);

    expect(known.has("specdojo:old-guide")).toBe(false);
    expect(known.has("package-inner")).toBe(false);
  });

  it("does not know the ids of a repository that is not available locally", () => {
    const missing = { repos: [{ name: "app", path: "../missing" }] };

    expect(knownDocumentIds(root, missing, packageRoot).has("cdfd-sales")).toBe(false);
  });

  it("reads another repository only for an id found nowhere else", () => {
    write(join(parent, "app/docs/ja/product/sales-copy.md"), markdown("cdfd-sales"));
    const known = knownDocumentIds(root, repoContext, packageRoot);

    expect(known.has("prj-test:note")).toBe(true);
    expect(known.has("specdojo:flow-guide")).toBe(true);
    expect(() => known.has("cdfd-sales")).toThrow(/Duplicate document ID "cdfd-sales"/);
  });
});

// A linked development checkout has its own config, whose problems are not those of the project.
it("does not report the config of the package it takes the bundled documents from", () => {
  write(
    join(packageRoot, ".specdojo/specdojo.config.json"),
    JSON.stringify({
      version: 1,
      projects: { "prj-other": { base_path: "docs/ja/projects/prj-other" } },
      external_projects: { "prj-missing": { path: "../missing", project_id: "prj-missing" } },
    }),
  );
  const output: string[] = [];
  const capture = (chunk: unknown): boolean => output.push(String(chunk)) > 0;
  const spies = [
    vi.spyOn(process.stderr, "write").mockImplementation(capture),
    vi.spyOn(process.stdout, "write").mockImplementation(capture),
    vi.spyOn(console, "warn").mockImplementation(capture),
    vi.spyOn(console, "error").mockImplementation(capture),
  ];
  try {
    expect(knownDocumentIds(root, repoContext, packageRoot).has("specdojo:flow-guide")).toBe(true);
  } finally {
    for (const spy of spies) spy.mockRestore();
  }
  expect(output.join("")).toBe("");
});
