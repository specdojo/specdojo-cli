import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createProgram } from "../../../src/commands/cli-program.js";
import {
  brokenRefsFailed,
  extractDocReferences,
  findBrokenRefs,
  formatBrokenRefs,
} from "../../../src/docs/broken-refs.js";

describe("extractDocReferences", () => {
  const ids = (content: string, isYaml = false): string[] =>
    extractDocReferences(content, isYaml).map(
      (reference) => `${reference.line} ${reference.id} ${reference.source}`,
    );

  it("reads plain, titled and table-escaped wikilinks with their line numbers", () => {
    const content = [
      "# T",
      "",
      "See [[doc-a]] and [[prj-0001:doc-b|B]].",
      "",
      "| a | b |",
      "| --- | --- |",
      "| [[doc-c\\|C]] | `x` [[doc-d\\|D]] |",
      "",
      "[[doc-e#_1-heading|E]]",
    ].join("\n");

    expect(ids(content)).toEqual([
      "3 doc-a wikilink",
      "3 prj-0001:doc-b wikilink",
      "7 doc-c wikilink",
      "7 doc-d wikilink",
      "9 doc-e wikilink",
    ]);
  });

  it("ignores examples in code and placeholders of the notation", () => {
    const content = [
      "`[[inline]]` `` [[double\\|x]] `y` `` [[...]] [[specdojo:...]] [[specdojo:]] [[id]] [[<project-id>:<id>]]",
      "",
      "- item",
      "",
      "  ```markdown",
      "  [[fenced]]",
      "  ```",
      "",
      "~~~text",
      "[[tilde]]",
      "~~~",
      "",
      "| `[[cell\\|x]]` | [[real]] |",
    ].join("\n");

    expect(ids(content)).toEqual(["13 real wikilink"]);
  });

  it("reads document ids in the frontmatter but not register items, selectors or paths", () => {
    const content = [
      "---",
      "specdojo:",
      "  id: me",
      "  rulebook: none",
      "  part_of:",
      "    - parent",
      "  based_on: [base-long, base]",
      "  derived_from:",
      "    - PJR-AB12",
      "  targets:",
      "    - domain:data-model",
      "    - track:pilot",
      "    - app1:docs/ja/product/a.md",
      "    - target-doc",
      "  relations:",
      "    verifies:",
      "      - verified",
      "---",
      "",
      "# Me",
    ].join("\n");

    expect(ids(content)).toEqual([
      "6 parent part_of",
      "7 base-long based_on",
      "7 base based_on",
      "14 target-doc targets",
      "17 verified relations.verifies",
    ]);
  });

  it("reads the metadata and wikilinks of YAML documents, including x-spec-meta", () => {
    const plain = [
      "# [[comment]]",
      "id: data",
      "rulebook: specdojo:bdd-rulebook",
      "matrix: [[a, b]]",
      "note: see [[doc-a|A]]",
    ].join("\n");
    const openapi = ["openapi: 3.1.0", "x-spec-meta:", "  id: api", "  based_on:", "    - b"].join(
      "\n",
    );

    expect(ids(plain, true)).toEqual(["5 doc-a wikilink", "3 specdojo:bdd-rulebook rulebook"]);
    expect(ids(openapi, true)).toEqual(["5 b based_on"]);
  });
});

describe("findBrokenRefs", () => {
  let parent: string;
  let root: string;
  const project = "docs/ja/projects/prj-0001";

  function write(path: string, content: string): void {
    const filePath = join(root, path);
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(filePath, content, "utf8");
  }

  function doc(id: string, body = "", metadata = ""): string {
    return `---\nspecdojo:\n  id: ${id}\n  type: project\n  status: draft\n${metadata}---\n\n# ${id}\n\n${body}\n`;
  }

  function writeConfig(config: Record<string, unknown> = {}): void {
    write(
      ".specdojo/specdojo.config.json",
      JSON.stringify({
        version: 1,
        current_project: "prj-0001",
        projects: {
          "prj-0001": {
            base_path: project,
            project_register_path: "controls/project-register",
            repos: [{ name: "app1", path: "../app1" }],
          },
        },
        external_projects: { other: { path: "../other", project_id: "prj-0002" } },
        ...config,
      }),
    );
  }

  const broken = (): string[] =>
    findBrokenRefs(root, "prj-0001").broken.map(
      (entry) => `${entry.document}:${entry.line} ${entry.id} ${entry.reason}`,
    );

  beforeEach(() => {
    vi.spyOn(process.stderr, "write").mockReturnValue(true);
    parent = mkdtempSync(join(tmpdir(), "specdojo-broken-refs-"));
    root = join(parent, "main");
    mkdirSync(join(root, ".git"), { recursive: true });
    writeConfig();
    write(`${project}/overview.md`, doc("prj-0001:overview"));
    write("../app1/docs/ja/product/cart.md", doc("bds-cart"));
    write("../other/docs/ja/projects/prj-0002/plan.md", doc("prj-0002:plan"));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
    rmSync(parent, { recursive: true, force: true });
  });

  it("resolves documents of the project, product repositories, other projects and SpecDojo", () => {
    write(
      `${project}/links.md`,
      doc(
        "prj-0001:links",
        [
          "[[prj-0001:overview]] [[bds-cart]] [[app1:bds-cart]]",
          "",
          "| [[prj-0002:plan\\|P]] | [[other:plan\\|P]] |",
          "",
          "[[specdojo:cdfd-overview-rulebook]] [[specdojo:docs-editing-guide]]",
        ].join("\n"),
        "  rulebook: specdojo:pjr-rulebook\n",
      ),
    );
    write("../app1/docs/ja/product/user.md", doc("bds-user", "[[bds-cart]] [[prj-0001:overview]]"));

    const report = findBrokenRefs(root, "prj-0001");

    expect(report).toMatchObject({ project: "prj-0001", documents: 4, references: 10, total: 0 });
    expect(report.broken).toEqual([]);
    expect(brokenRefsFailed(report)).toBe(false);
  });

  it("lists every occurrence in the project and product documents with its line", () => {
    write(`${project}/a.md`, doc("prj-0001:a", "[[gone]]\n[[gone|again]] [[prj-0002:gone]]"));
    write(`${project}/b.md`, doc("prj-0001:b", "", "  based_on:\n    - prj-0001:bds-cart\n"));
    write("../app1/docs/ja/product/user.md", doc("bds-user", "[[app1:gone]]"));

    expect(broken()).toEqual([
      `${project}/a.md:10 gone not-found`,
      `${project}/a.md:11 gone not-found`,
      `${project}/a.md:11 prj-0002:gone not-found`,
      `${project}/b.md:7 prj-0001:bds-cart wrong-prefix`,
      "app1:docs/ja/product/user.md:10 app1:gone not-found",
    ]);
    expect(formatBrokenRefs(findBrokenRefs(root, "prj-0001"))).toContain(
      "Broken references: 5 in 3 documents (checked 5 references in 5 documents)",
    );
  });

  it("does not check trash, execution records, generated copies, kata or other projects", () => {
    for (const path of [
      `${project}/trash/a.md`,
      `${project}/execution/runs/register/x/plan.md`,
      `${project}/generated/c.md`,
      "docs/ja/projects/prj-0009/d.md",
      "docs/ja/specdojo/templates/e.md",
      "../app1/docs/ja/product/trash/f.md",
      "../app1/docs/ja/specdojo/guides/g.md",
      "../app1/docs/ja/projects/prj-0001/h.md",
    ]) {
      write(path, "# X\n\n[[gone]]\n");
    }
    write(`${project}/controls/project-register/events/pjr-ab12.yaml`, "text: '[[gone]]'\n");
    write(
      `${project}/controls/project-register/generated/pjr-index.md`,
      doc("prj-0001:pjr-index", "[[gone]]"),
    );

    expect(findBrokenRefs(root, "prj-0001")).toMatchObject({ documents: 2, total: 0 });
  });

  it("reports an id found in two declared repositories as ambiguous, except in its own repository", () => {
    writeConfig({
      projects: {
        "prj-0001": {
          base_path: project,
          repos: [
            { name: "app1", path: "../app1" },
            { name: "app2", path: "../app2" },
          ],
        },
      },
    });
    write("../app2/docs/ja/product/cart.md", doc("bds-cart", "[[bds-cart]]"));
    write(`${project}/a.md`, doc("prj-0001:a", "[[bds-cart]]"));

    expect(broken()).toEqual([`${project}/a.md:10 bds-cart ambiguous`]);
  });

  it("shows references to unavailable projects apart from the count", () => {
    rmSync(join(parent, "other"), { recursive: true });
    write(`${project}/a.md`, doc("prj-0001:a", "[[prj-0002:plan]]"));

    const report = findBrokenRefs(root, "prj-0001");

    expect(report.total).toBe(0);
    expect(report.unverified).toMatchObject([{ id: "prj-0002:plan", line: 10 }]);
    expect(brokenRefsFailed(report)).toBe(false);
    expect(formatBrokenRefs(report)).toContain("Unverified references (not counted): 1");
  });

  it("fails instead of counting less when a repository or a document cannot be read", () => {
    write(`${project}/bad.md`, "---\nspecdojo: [\n---\n\n# Bad\n");

    const report = findBrokenRefs(root, "prj-0001");
    expect(report.unreadable).toMatchObject([{ document: `${project}/bad.md` }]);
    expect(brokenRefsFailed(report)).toBe(true);

    rmSync(join(parent, "app1"), { recursive: true });
    expect(() => findBrokenRefs(root, "prj-0001")).toThrow(/"app1".*not available locally/);
    expect(() => findBrokenRefs(root, "prj-0099")).toThrow();
  });

  it("checks only the product documents in a repository without projects", () => {
    writeConfig({ current_project: undefined, projects: {} });
    write("docs/ja/product/a.md", doc("bds-a", "[[prj-0002:plan]] [[gone]]"));

    expect(findBrokenRefs(root)).toMatchObject({ project: null, documents: 1, total: 1 });
  });

  it("prints JSON and exits with 1 only when a reference is broken", async () => {
    vi.spyOn(process, "cwd").mockReturnValue(root);
    const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    const run = async (): Promise<{ total: number }> => {
      stdout.mockClear();
      await createProgram().parseAsync(["node", "specdojo", "index", "broken-refs", "--json"]);
      return JSON.parse(stdout.mock.calls.map(([chunk]) => String(chunk)).join("")) as {
        total: number;
      };
    };

    expect((await run()).total).toBe(0);
    expect(process.exitCode).toBeUndefined();

    write(`${project}/a.md`, doc("prj-0001:a", "[[gone]]"));
    expect((await run()).total).toBe(1);
    expect(process.exitCode).toBe(1);
  });
});
