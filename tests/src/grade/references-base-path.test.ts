import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  authoringStandardPath,
  loadKataReferences,
  resolveGradeReferencePaths,
  selectGradeReferenceExample,
} from "../../../src/grade/targets.js";

const JA_KATA = "docs/ja/specdojo";
const EN_KATA = "docs/en/specdojo";
const GUIDE_STANDARD = "standards/guide-authoring-standard.md";

const originalCwd = process.cwd();
let root: string;

function write(rel: string, id: string, extra = ""): void {
  const path = join(root, rel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `---\nspecdojo:\n  id: ${id}\n${extra}---\n\n# T\n`, "utf8");
}

const inRoot = (...paths: string[]): string[] => paths.map((path) => join(root, path));
const references = (project: string): string[] =>
  loadKataReferences(root, project).map((reference) => reference.path);

describe("grader references with base_path", () => {
  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-grade-references-")));
    mkdirSync(join(root, ".git"));
    mkdirSync(join(root, ".specdojo"));
    writeFileSync(
      join(root, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: "prj-0001",
        projects: {
          "prj-0001": { base_path: "docs/ja/projects/prj-0001" },
          "prj-0002": { base_path: "docs/en/projects/prj-0002" },
        },
      }),
      "utf8",
    );
    process.chdir(root);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    rmSync(root, { recursive: true, force: true });
  });

  it("reads the kata next to each project, once per document", () => {
    write(`${JA_KATA}/rulebooks/abc-rulebook.md`, "specdojo:abc-rulebook");
    write(`${JA_KATA}/samples/abc-sample.md`, "specdojo:abc-sample");
    write(`${EN_KATA}/rulebooks/abc-rulebook.md`, "specdojo:abc-rulebook");

    expect(references("prj-0001")).toEqual(
      inRoot(`${JA_KATA}/rulebooks/abc-rulebook.md`, `${JA_KATA}/samples/abc-sample.md`),
    );
    expect(references("prj-0002")).toEqual(
      inRoot(`${EN_KATA}/rulebooks/abc-rulebook.md`, `${JA_KATA}/samples/abc-sample.md`),
    );
  });

  it("gives the grader a rulebook that exists only in docs/en", () => {
    write(`${EN_KATA}/rulebooks/abc-rulebook.md`, "specdojo:abc-rulebook");
    const document = "docs/en/projects/prj-0002/doc-a.md";
    write(document, "prj-0002:doc-a", "  rulebook: specdojo:abc-rulebook\n");

    expect(resolveGradeReferencePaths(document, "prj-0002")).toEqual(
      inRoot(`${EN_KATA}/rulebooks/abc-rulebook.md`),
    );
  });

  it("finds the authoring standard next to each project and falls back to docs/ja", () => {
    const standard = (project: string): string | undefined =>
      authoringStandardPath({ type: "guide" }, root, project);
    write(`${JA_KATA}/${GUIDE_STANDARD}`, "specdojo:guide-authoring-standard");
    expect(standard("prj-0002")).toBe(join(root, JA_KATA, GUIDE_STANDARD));

    write(`${EN_KATA}/${GUIDE_STANDARD}`, "specdojo:guide-authoring-standard");
    expect(standard("prj-0002")).toBe(join(root, EN_KATA, GUIDE_STANDARD));
    expect(standard("prj-0001")).toBe(join(root, JA_KATA, GUIDE_STANDARD));
  });

  it("chooses a reference example of the same kata kind across docs/en and docs/ja", () => {
    const target = `${EN_KATA}/samples/abc-sample.md`;
    const sample = `${JA_KATA}/samples/def-sample.md`;
    const rulebook = `${JA_KATA}/rulebooks/def-rulebook.md`;
    write(target, "specdojo:abc-sample", "  type: flow\n");
    write(sample, "specdojo:def-sample", "  type: screen\n  status: ready\n");
    write(rulebook, "specdojo:def-rulebook", "  type: flow\n  status: ready\n");

    expect(
      selectGradeReferenceExample({
        target: "kata",
        path: target,
        project: "prj-0002",
        candidates: [rulebook, sample],
        random: () => 0,
      }),
    ).toBe(join(root, sample));
  });
});
