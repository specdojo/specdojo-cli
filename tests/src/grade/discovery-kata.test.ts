import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  gradeResultPath,
  resolveGradeResultsDirectory,
  writeGradeResult,
} from "../../../src/grade/result.js";
import { discoverGradeTargets } from "../../../src/grade/target-discovery.js";
import { writeGradeRunFixture } from "../../helpers/grade-run-fixture.js";

let root: string;

function write(rel: string, content: string): void {
  const path = join(root, rel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function kataDocument(dir: string, id: string, extra = ""): void {
  write(
    `docs/ja/specdojo/${dir}/${id}.md`,
    `---\nspecdojo:\n  id: specdojo:${id}\n${extra}---\n\n# T\n`,
  );
}

describe("discoverGradeTargets with kata and kind", () => {
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "specdojo-grade-discovery-kata-"));
    kataDocument("rulebooks", "abc-rulebook", "  sample: specdojo:abc-sample\n");
    kataDocument("samples", "abc-sample");
    kataDocument("rulebooks", "xyz-rulebook", "  sample: specdojo:xyz-sample\n");
    kataDocument("samples", "xyz-sample");
  });
  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("selects only the documents of the named kata", () => {
    const actual = discoverGradeTargets({ target: "kata", kata: ["abc"] }, root);

    expect(actual).toEqual([
      join(root, "docs/ja/specdojo/rulebooks/abc-rulebook.md"),
      join(root, "docs/ja/specdojo/samples/abc-sample.md"),
    ]);
  });

  it("narrows the named kata to the given kind", () => {
    const actual = discoverGradeTargets({ target: "kata", kata: ["abc"], kind: "sample" }, root);

    expect(actual).toEqual([join(root, "docs/ja/specdojo/samples/abc-sample.md")]);
  });

  it("selects every kata document of the given kind without a kata name", () => {
    const actual = discoverGradeTargets({ target: "kata", kind: "rulebook" }, root);

    expect(actual).toEqual([
      join(root, "docs/ja/specdojo/rulebooks/abc-rulebook.md"),
      join(root, "docs/ja/specdojo/rulebooks/xyz-rulebook.md"),
    ]);
  });

  it("rejects an unknown kata name", () => {
    expect(() => discoverGradeTargets({ target: "kata", kata: ["nope"] }, root)).toThrow(
      /Unknown kata: nope/,
    );
  });

  it("rejects --kata combined with --path", () => {
    expect(() =>
      discoverGradeTargets({ target: "kata", kata: ["abc"], paths: ["x.md"] }, root),
    ).toThrow(/Use either --path or --kata/);
  });

  it("rejects --kind and --kata for a deliverable target", () => {
    expect(() => discoverGradeTargets({ target: "deliverable", kind: "sample" }, root)).toThrow(
      /--kind is only valid for kata/,
    );
    expect(() => discoverGradeTargets({ target: "deliverable", kata: ["abc"] }, root)).toThrow(
      /--kata is only valid for kata/,
    );
  });
});

describe("discoverGradeTargets with deprecated kata", () => {
  const current = "docs/ja/specdojo/samples/current-sample.md";
  const old = "docs/ja/specdojo/samples/old-sample.md";
  const oldYaml = "docs/ja/specdojo/samples/old-data-sample.yaml";
  const oldTemplate = "docs/ja/specdojo/templates/old-meta-template.yaml";
  let warnings: string[];

  const markdown = (id: string, type: string, status: string, extra = ""): string =>
    `---\nspecdojo:\n  id: specdojo:${id}\n  type: ${type}\n  status: ${status}\n${extra}---\n\n# T\n`;

  async function writeNeedsWork(path: string, id: string): Promise<void> {
    await writeGradeResult(
      gradeResultPath(resolveGradeResultsDirectory("test", root), `specdojo:${id}`),
      {
        version: 1,
        document: `specdojo:${id}`,
        path,
        target: "kata",
        rubric: "r1",
        verdict: "needs-work",
        score: 50,
        graded_at: new Date(1000).toISOString(),
        graded_by: "actual-grader",
        content_hash: "0".repeat(64),
        categories: {},
        viewpoints: {},
        finding_counts: { blocker: 0, major: 0, minor: 0, note: 0 },
        findings: [],
      },
    );
  }

  beforeEach(async () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-grade-deprecated-kata-"));
    writeGradeRunFixture(root);
    write(
      "docs/ja/specdojo/rulebooks/old-rulebook.md",
      markdown("old-rulebook", "rulebook", "draft", "  sample: specdojo:old-sample\n"),
    );
    write(current, markdown("current-sample", "sample", "draft"));
    write(old, markdown("old-sample", "sample", "deprecated"));
    write(
      oldYaml,
      "id: specdojo:old-data-sample\ntype: sample\nstatus: deprecated\nrulebook: none\n",
    );
    write(
      oldTemplate,
      "x-spec-meta:\n  id: specdojo:old-meta-template\n  type: template\n  status: deprecated\n  rulebook: none\n",
    );
    for (const [path, id] of [
      [current, "current-sample"],
      [old, "old-sample"],
      [oldYaml, "old-data-sample"],
    ])
      await writeNeedsWork(path, id);
    warnings = [];
    vi.spyOn(console, "warn").mockImplementation((message: unknown) => {
      warnings.push(String(message));
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  it.each([
    ["no filter", {}],
    ["--changed-only", { changedOnly: true }],
    ["--verdict", { verdict: "needs-work" as const }],
    ["--rubric-outdated", { rubricOutdated: true }],
  ])("leaves out deprecated Markdown and YAML samples with %s", (_name, filters) => {
    const targets = discoverGradeTargets({ target: "kata", kind: "sample", ...filters }, root);

    expect(targets).toEqual([join(root, current)]);
  });

  it("leaves out deprecated documents without a grade result with --ungraded", () => {
    const targets = discoverGradeTargets({ target: "kata", ungraded: true }, root);

    expect(targets).not.toContain(join(root, oldTemplate));
    expect(targets).toContain(join(root, "docs/ja/specdojo/rulebooks/old-rulebook.md"));
  });

  it.each([
    ["ja", "3 件"],
    ["en", "3 deprecated"],
  ])("reports the count and how to name them on one line in %s", (locale, count) => {
    const path = join(root, ".specdojo/specdojo.config.json");
    const config = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
    writeFileSync(path, JSON.stringify({ ...config, output_locale: locale }));

    discoverGradeTargets({ target: "kata" }, root);

    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain(count);
    expect(warnings[0]).toContain("--path");
    expect(warnings[0]).toContain("--kata");
    expect(warnings[0]).not.toContain("\n");
  });

  it("succeeds with no targets when every document of the kind is deprecated", () => {
    expect(discoverGradeTargets({ target: "kata", kind: "template" }, root)).toEqual([]);
    expect(warnings).toHaveLength(1);
  });

  it("still selects deprecated documents named by --path or --kata", () => {
    expect(discoverGradeTargets({ target: "kata", paths: [old, oldYaml] }, root)).toEqual([
      join(root, oldYaml),
      join(root, old),
    ]);
    expect(
      discoverGradeTargets({ target: "kata", kata: ["old"], verdict: "needs-work" }, root),
    ).toEqual([join(root, old)]);
    expect(warnings).toEqual([]);
  });

  it("still selects deprecated deliverables from the catalog", () => {
    write("docs/old.md", markdown("old", "project", "deprecated"));
    write(
      "catalog/dct-test.yaml",
      "id: test:dct-test\ndomain: test\ngroups:\n  - name: group\n    deliverables:\n      - local_id: old\n        name: old\n        kind: work\n        overview: old\n        path: docs/old.md\n",
    );

    expect(discoverGradeTargets({ target: "deliverable" }, root)).toEqual([
      join(root, "docs/old.md"),
    ]);
    expect(warnings).toEqual([]);
  });
});
