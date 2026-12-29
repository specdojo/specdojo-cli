import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { validateRulebookKata } from "../../../src/catalog/build.js";
import { generateRegisterApproachPlan } from "../../../src/exec/plans-generation.js";
import { resolveGradeReferencePaths, resolveKataDocuments } from "../../../src/grade/targets.js";
import { resolveKataRefs } from "../../../src/kata/kata.js";

const KATA = "docs/ja/specdojo";
const RECIPE = `${KATA}/recipes/nfr-recipe.md`;
const REPRESENTATIVE = "nfr-reliability";
const VOLUMES = [
  "nfr-availability",
  "nfr-integrity",
  "nfr-maintainability",
  "nfr-operations",
  "nfr-performance",
  REPRESENTATIVE,
  "nfr-security-safety",
  "nfr-usability",
];

// recipe の `rulebook` は 1 つしか書けない。代表の rulebook 以外から宣言しても、
// catalog の検査・plan・採点のどれも、rulebook の側の `recipe` で同じ文書へたどり着くことを確かめる。
describe("a recipe shared by several rulebooks", () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "specdojo-shared-recipe-"));
  });
  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it.each(VOLUMES)("resolves from %s for plans and for grade --kind recipe", (volume) => {
    expect(resolveKataRefs(`specdojo:${volume}-rulebook`).recipe).toBe(RECIPE);
    expect(resolveKataDocuments(volume, process.cwd(), "recipe")).toEqual([RECIPE]);
  });

  it.each(["recipe-guided", "fully-guided"] as const)(
    "is named in the %s plan of a volume other than the representative",
    async (approach) => {
      const path = await generateRegisterApproachPlan({
        executionPath: join(root, "execution"),
        projectId: "test",
        catalogPath: "",
        taskId: "PJR-AB12",
        title: "Operations requirements",
        description: "Write the operations requirements",
        approach,
        targets: ["nfr-operations"],
        deliverable: {
          resolvedPath: join(root, "nfr-operations.md"),
          deliverable: {
            local_id: "nfr-operations",
            name: "Operations requirements",
            kind: "work",
            overview: "Operations requirements",
            path: "nfr-operations.md",
            rulebook: "specdojo:nfr-operations-rulebook",
            depends_on: [],
            done_criteria: [],
          },
        },
        additionalConditions: "",
        stem: `register-${approach}`,
      });

      expect(readFileSync(path, "utf8")).toContain(RECIPE);
    },
  );

  it("gives the grader every rulebook that declares it", () => {
    const references = resolveGradeReferencePaths(RECIPE);

    expect(references).toEqual(
      expect.arrayContaining(
        VOLUMES.map((volume) => join(process.cwd(), KATA, "rulebooks", `${volume}-rulebook.md`)),
      ),
    );
  });

  it("gives the grader the recipe for a volume other than the representative", () => {
    expect(resolveGradeReferencePaths(`${KATA}/rulebooks/nfr-operations-rulebook.md`)).toContain(
      join(process.cwd(), RECIPE),
    );
  });

  it("raises no catalog warning about the declarations", () => {
    const catalog = join(root, "catalog");
    mkdirSync(catalog);
    const deliverables = VOLUMES.map(
      (volume) => `      - local_id: ${volume}\n        rulebook: specdojo:${volume}-rulebook\n`,
    );
    writeFileSync(
      join(catalog, "dct-nfr.yaml"),
      `id: test:dct-nfr\ngroups:\n  - title: NFR\n    deliverables:\n${deliverables.join("")}`,
      "utf8",
    );

    const warnings = validateRulebookKata(catalog).warnings.filter((warning) =>
      warning.includes("nfr-recipe"),
    );
    expect(warnings).toEqual([]);
  });
});
