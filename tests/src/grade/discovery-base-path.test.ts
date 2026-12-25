import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  gradeResultPath,
  resolveGradeResultsDirectory,
  writeGradeResult,
} from "../../../src/grade/result.js";
import { discoverGradeTargets } from "../../../src/grade/target-discovery.js";
import { resolveGradeSourceHashes, resolveKataBatchTargets } from "../../../src/grade/targets.js";

const JA_KATA = "docs/ja/specdojo";
const EN_KATA = "docs/en/specdojo";
const RULEBOOK = "rulebooks/abc-rulebook.md";
const JA_BASE = "docs/ja/projects/prj-0001";
const EN_BASE = "docs/en/projects/prj-0002";

let root: string;

function write(rel: string, content: string): void {
  const path = join(root, rel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function document(id: string, extra = ""): string {
  return `---\nspecdojo:\n  id: ${id}\n${extra}---\n\n# T\n`;
}

function writeProject(base: string, projectId: string): void {
  write(
    `${base}/catalog/dct-a.yaml`,
    `version: 1\nproject_id: ${projectId}\nbase_path: ${base}\ngroups:\n  - id: g1\n    deliverables:\n      - local_id: doc-a\n        path: doc-a.md\n`,
  );
  write(`${base}/doc-a.md`, document(`${projectId}:doc-a`, "  rulebook: specdojo:abc-rulebook\n"));
}

async function recordGrade(base: string, projectId: string): Promise<void> {
  const path = `${base}/doc-a.md`;
  await writeGradeResult(
    gradeResultPath(resolveGradeResultsDirectory(projectId, root), `${projectId}:doc-a`),
    {
      version: 1,
      document: `${projectId}:doc-a`,
      path,
      target: "deliverable",
      rubric: "r1",
      verdict: "pass",
      score: 100,
      graded_at: new Date(1000).toISOString(),
      graded_by: "executor",
      content_hash: "hash",
      source_hashes: resolveGradeSourceHashes(
        { path: join(root, path), target: "deliverable", project: projectId },
        root,
      ),
      categories: {},
      viewpoints: {},
      finding_counts: { blocker: 0, major: 0, minor: 0, note: 0 },
      findings: [],
    },
  );
}

const rulebookChanged = (project: string): string[] =>
  discoverGradeTargets({ target: "deliverable", project, rulebookChanged: true }, root);

const kata = (project: string, names?: string[], kind?: string): string[] =>
  discoverGradeTargets({ target: "kata", project, kata: names, kind }, root);

const inRoot = (...paths: string[]): string[] => paths.map((path) => join(root, path));

describe("discoverGradeTargets with base_path", () => {
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "specdojo-grade-base-path-"));
    write(
      ".specdojo/specdojo.config.json",
      JSON.stringify({
        version: 1,
        current_project: "prj-0001",
        kata_authority: "customer",
        projects: {
          "prj-0001": { base_path: JA_BASE, catalog_path: "catalog" },
          "prj-0002": { base_path: EN_BASE, catalog_path: "catalog" },
        },
      }),
    );
    writeProject(JA_BASE, "prj-0001");
    writeProject(EN_BASE, "prj-0002");
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("selects the deliverables of each project from its own location", () => {
    expect(discoverGradeTargets({ target: "deliverable", project: "prj-0001" }, root)).toEqual(
      inRoot(`${JA_BASE}/doc-a.md`),
    );
    expect(discoverGradeTargets({ target: "deliverable", project: "prj-0002" }, root)).toEqual(
      inRoot(`${EN_BASE}/doc-a.md`),
    );
  });

  it("checks the rulebook next to each project for rulebook-changed", async () => {
    write(`${JA_KATA}/${RULEBOOK}`, document("specdojo:abc-rulebook"));
    write(`${EN_KATA}/${RULEBOOK}`, document("specdojo:abc-rulebook"));
    await recordGrade(JA_BASE, "prj-0001");
    await recordGrade(EN_BASE, "prj-0002");
    expect([...rulebookChanged("prj-0001"), ...rulebookChanged("prj-0002")]).toEqual([]);

    appendFileSync(join(root, EN_KATA, RULEBOOK), "changed\n");

    expect(rulebookChanged("prj-0001")).toEqual([]);
    expect(rulebookChanged("prj-0002")).toEqual(inRoot(`${EN_BASE}/doc-a.md`));
  });

  it("falls back to the rulebook in docs/ja when docs/en has none", async () => {
    write(`${JA_KATA}/${RULEBOOK}`, document("specdojo:abc-rulebook"));
    await recordGrade(EN_BASE, "prj-0002");

    appendFileSync(join(root, JA_KATA, RULEBOOK), "changed\n");

    expect(rulebookChanged("prj-0002")).toEqual(inRoot(`${EN_BASE}/doc-a.md`));
  });

  it("finds a rulebook under the authority of the repository in docs/en", async () => {
    const rulebook = `${EN_KATA}/rulebooks/customer/pay-rulebook.md`;
    write(rulebook, document("customer:pay-rulebook"));
    write(`${EN_BASE}/doc-a.md`, document("prj-0002:doc-a", "  rulebook: customer:pay-rulebook\n"));
    await recordGrade(EN_BASE, "prj-0002");

    appendFileSync(join(root, rulebook), "changed\n");

    expect(rulebookChanged("prj-0002")).toEqual(inRoot(`${EN_BASE}/doc-a.md`));
  });

  it("lists kata from the location next to each project, once per document", () => {
    write(`${JA_KATA}/${RULEBOOK}`, document("specdojo:abc-rulebook"));
    write(`${JA_KATA}/samples/abc-sample.md`, document("specdojo:abc-sample"));
    write(`${EN_KATA}/${RULEBOOK}`, document("specdojo:abc-rulebook"));
    const ja = [`${JA_KATA}/${RULEBOOK}`, `${JA_KATA}/samples/abc-sample.md`];
    const en = [`${EN_KATA}/${RULEBOOK}`, `${JA_KATA}/samples/abc-sample.md`];

    expect(kata("prj-0001")).toEqual(inRoot(...ja));
    expect(kata("prj-0001", ["abc"])).toEqual(inRoot(...ja));
    expect(kata("prj-0002")).toEqual(inRoot(...en));
    expect(kata("prj-0002", ["abc"])).toEqual(inRoot(...en));
    // `grade run --kata` resolves the names itself.
    expect(resolveKataBatchTargets(["abc"], root, undefined, "prj-0002").allDocuments).toEqual(en);
  });

  it("finds kata that exist only in docs/en", () => {
    const rulebook = `${EN_KATA}/${RULEBOOK}`;
    const recipe = `${EN_KATA}/recipes/abc-recipe.md`;
    const sample = `${EN_KATA}/samples/abc-sample.md`;
    write(rulebook, document("specdojo:abc-rulebook", "  recipe: specdojo:abc-recipe\n"));
    write(recipe, document("specdojo:abc-recipe"));
    write(sample, document("specdojo:abc-sample"));

    expect(kata("prj-0002")).toEqual(inRoot(recipe, rulebook, sample));
    expect(kata("prj-0002", ["abc"])).toEqual(inRoot(rulebook, sample));
    expect(kata("prj-0002", ["abc"], "recipe")).toEqual(inRoot(recipe));
    expect(() => kata("prj-0001")).toThrow("docs/ja/specdojo");
  });

  it("names both locations when a docs/en project has no kata", () => {
    expect(() => kata("prj-0002")).toThrow("docs/en/specdojo or docs/ja/specdojo");
  });
});
