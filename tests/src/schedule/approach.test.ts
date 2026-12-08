import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { dump } from "../../../src/shared/yaml.js";
import { legacyInlineContentHash, parseMarkdown } from "../../../src/grade/core.js";
import {
  collectApproachFacts,
  deriveApproaches,
  type StrategyScope,
} from "../../../src/schedule/approach.js";

const RULEBOOK_PATH = "docs/ja/specdojo/rulebooks/demo-rulebook.md";

let workDir: string;
let repoRoot: string;
let packageRoot: string;
let originalCwd: string;
let originalPackageRoot: string | undefined;

function write(root: string, relPath: string, content: string): void {
  const filePath = join(root, relPath);
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, "utf8");
}

function rulebookContent(grade?: { verdict: "pass" | "needs-work" | "fail" }): string {
  const metadata = {
    specdojo: {
      id: "demo-rulebook",
      type: "rulebook",
      status: "draft",
      recipe: "not-needed",
      sample: "not-needed",
      template: "not-needed",
    },
  };
  const body = "\n# Demo Rulebook\n\n## 1. 目的\n\nデモ。\n";
  const plain = `---\n${dump(metadata)}---\n${body}`;
  if (!grade) return plain;
  const graded = {
    specdojo: {
      ...metadata.specdojo,
      grade: {
        verdict: grade.verdict,
        findings: { blocker: 0, major: 0, minor: 0, note: 0 },
        content_hash: legacyInlineContentHash(parseMarkdown(plain, RULEBOOK_PATH)),
      },
    },
  };
  return `---\n${dump(graded)}---\n${body}`;
}

function derive() {
  const scope: StrategyScope = {
    strategyId: "prj-0001:sch-strategy-demo",
    track: "demo",
    projectId: "prj-0001",
    catalogs: [{ id: "prj-0001:dct-demo", path: "/catalog/dct-demo.yaml" }],
    includeKinds: ["work"],
  };
  const facts = collectApproachFacts({ repoRoot, scope });
  return deriveApproaches({
    facts: facts.deliverables,
    rules: [{ local_ids: ["glossary"], intent: "author-deliverable" }],
  });
}

beforeEach(() => {
  originalCwd = process.cwd();
  originalPackageRoot = process.env.SPECDOJO_PACKAGE_ROOT;
  workDir = mkdtempSync(join(tmpdir(), "specdojo-approach-"));
  repoRoot = join(workDir, "repo");
  packageRoot = join(workDir, "package");
  write(
    repoRoot,
    ".specdojo/specdojo.config.json",
    JSON.stringify({ version: 1, projects: { "prj-0001": { execution_path: "execution" } } }),
  );
  write(
    repoRoot,
    "catalog/dct-demo.yaml",
    dump({
      id: "prj-0001:dct-demo",
      base_path: "/docs/demo",
      groups: [
        {
          deliverables: [
            {
              local_id: "glossary",
              name: "glossary",
              kind: "work",
              path: "glossary.md",
              rulebook: "specdojo:demo-rulebook",
            },
          ],
        },
      ],
    }),
  );
  process.env.SPECDOJO_PACKAGE_ROOT = packageRoot;
  process.chdir(repoRoot);
});

afterEach(() => {
  process.chdir(originalCwd);
  if (originalPackageRoot === undefined) delete process.env.SPECDOJO_PACKAGE_ROOT;
  else process.env.SPECDOJO_PACKAGE_ROOT = originalPackageRoot;
  rmSync(workDir, { recursive: true, force: true });
});

describe("deriveApproaches for distributed Kata", () => {
  it("treats an ungraded Kata resolved from the npm package as usable and says so", () => {
    write(packageRoot, RULEBOOK_PATH, rulebookContent());

    const actual = derive();

    expect(actual.errors).toEqual([]);
    expect(actual.deliverables.map((item) => item.approach)).toEqual(["fully-guided"]);
    expect(actual.warnings).toEqual([
      "glossary: approach fully-guided (必要な Kata がすべて利用可能 / grade の記録が無い配布物の Kata を usable とみなした: rulebook)",
    ]);
  });

  it("still requires a grade for an ejected Kata in the repository", () => {
    write(packageRoot, RULEBOOK_PATH, rulebookContent());
    write(repoRoot, RULEBOOK_PATH, rulebookContent());

    const actual = derive();

    expect(actual.deliverables).toEqual([]);
    expect(actual.errors).toEqual([
      "glossary: approach を導出できない (grade がない Kata: rulebook)",
    ]);
    expect(actual.warnings).toEqual([]);
  });

  it("follows the recorded grade of a distributed Kata instead of assuming usable", () => {
    write(packageRoot, RULEBOOK_PATH, rulebookContent({ verdict: "needs-work" }));

    const actual = derive();

    expect(actual.errors).toEqual([]);
    expect(actual.deliverables.map((item) => item.approach)).toEqual(["freeform"]);
    expect(actual.warnings).toEqual([]);
  });
});
