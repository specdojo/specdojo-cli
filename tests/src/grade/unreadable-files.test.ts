import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { dump } from "js-yaml";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { discoverGradeTargets } from "../../../src/grade/target-discovery.js";
import { writeGradeRunFixture } from "../../helpers/grade-run-fixture.js";

const BROKEN_YAML = "<<<<<<< HEAD\ngroups: [\n=======\n";
let root: string;
let warnings: string[];

function write(path: string, content: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content, "utf8");
}

function setLocale(locale: "ja" | "en"): void {
  const path = join(root, ".specdojo/specdojo.config.json");
  const config = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
  writeFileSync(path, JSON.stringify({ ...config, output_locale: locale }));
}

function documentText(id: string): string {
  return `---\nspecdojo:\n  id: test:${id}\n  type: project\n  status: draft\n  rulebook: none\n---\n\n# ${id}\n`;
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-grade-unreadable-"));
  writeGradeRunFixture(root);
  const deliverables = ["one", "two"].map((id) => ({
    local_id: id,
    name: id,
    kind: "work",
    overview: id,
    path: `docs/${id}.md`,
  }));
  write(
    "catalog/dct-test.yaml",
    dump({ id: "test:dct-test", domain: "test", groups: [{ name: "group", deliverables }] }),
  );
  for (const id of ["one", "two"]) write(`docs/${id}.md`, documentText(id));
  warnings = [];
  vi.spyOn(console, "warn").mockImplementation((message: unknown) => {
    warnings.push(String(message));
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

describe("grade target discovery with unreadable files", () => {
  it.each([
    ["broken YAML", BROKEN_YAML],
    ["no groups", "id: test:dct-broken\n"],
  ])("stops and names a catalog with %s", (_name, content) => {
    write("catalog/dct-broken.yaml", content);

    expect(() => discoverGradeTargets({ target: "deliverable" }, root)).toThrow(
      "catalog/dct-broken.yaml",
    );
  });

  it("gives the number of unreadable catalogs in the output language", () => {
    write("catalog/dct-broken.yaml", BROKEN_YAML);
    write("catalog/dct-broken-two.yaml", "id: test:dct-broken-two\n");

    setLocale("ja");
    expect(() => discoverGradeTargets({ target: "deliverable" }, root)).toThrow("2 件");
    setLocale("en");
    expect(() => discoverGradeTargets({ target: "deliverable" }, root)).toThrow("2 catalog files");
  });

  it("skips only the document whose grade result is broken and reports the count", () => {
    write("execution/grade/results/test.one.yaml", BROKEN_YAML);

    const targets = discoverGradeTargets({ target: "deliverable", ungraded: true }, root);

    expect(targets).toEqual([join(root, "docs/two.md")]);
    expect(warnings.join("\n")).toContain("docs/one.md");
    expect(warnings.at(-1)).toContain("1 件");
  });

  it("reports the number of documents skipped because of their frontmatter", () => {
    write("docs/one.md", "---\nspecdojo:\n  id: [\n---\n\n# one\n");

    const targets = discoverGradeTargets({ target: "deliverable" }, root);

    expect(targets).toEqual([join(root, "docs/two.md")]);
    expect(warnings.join("\n")).toContain("docs/one.md");
    expect(warnings.at(-1)).toContain("1 件");
  });

  it.each([
    ["broken YAML", BROKEN_YAML],
    ["an unknown kind", "kind: unknown\n"],
  ])("stops --unreviewed on a schedule with %s in the output language", (_name, content) => {
    write("schedule/sch-track-test.yaml", content);
    const select = () => discoverGradeTargets({ target: "deliverable", unreviewed: true }, root);

    setLocale("ja");
    expect(select).toThrow("schedule を読めない");
    expect(select).toThrow("sch-track-test.yaml");
    setLocale("en");
    expect(select).toThrow("The schedule cannot be read");
  });

  it("selects --unreviewed documents in a project without a schedule", () => {
    expect(discoverGradeTargets({ target: "deliverable", unreviewed: true }, root)).toHaveLength(2);
  });

  it("stops when a document named by --path has a broken grade result", () => {
    write("execution/grade/results/test.one.yaml", BROKEN_YAML);

    expect(() =>
      discoverGradeTargets({ target: "deliverable", paths: ["docs/one.md"], ungraded: true }, root),
    ).toThrow();
  });
});
