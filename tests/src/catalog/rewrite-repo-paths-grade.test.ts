import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  applyRepoPathRewrite,
  parseRepoPathMapping,
  planRepoPathRewrite,
  type GradeResultPathContext,
} from "../../../src/catalog/rewrite-repo-paths.js";
import {
  gradeContentHash,
  gradeResultPathForDocument,
  readGradeResult,
  validateGradeResult,
} from "../../../src/grade/result.js";

// sol が PJR-BNMA で再現した形: project `specdojo-specdojo` と、`repos` で宣言した `cli`
// （`../specdojo-cli`）。結果 `specdojo.bdd-sample.yaml` の文書が cli へ移る。
const SAMPLE = `# yaml-language-server: $schema=../../../specdojo/schemas/v1/bdd.schema.yaml
id: specdojo:bdd-sample
type: data
status: ready
rulebook: specdojo:bdd-rulebook
entities: []
`;
const OLD_PATH = "docs/ja/specdojo/samples/bdd-sample.yaml";
const NEW_PATH = "../specdojo-cli/docs/ja/specdojo/samples/bdd-sample.yaml";
const MAPPINGS = [parseRepoPathMapping("docs/ja/specdojo=cli")];
const RESULT_NAME = "specdojo.bdd-sample.yaml";

const result = (path: string): string =>
  `# yaml-language-server: $schema=../../../specdojo/schemas/v1/grade-result.schema.yaml
version: 1
document: specdojo:bdd-sample
path: ${path}
target: kata
rubric: grade-rubric-v2
verdict: pass
score: 100
graded_at: "2026-11-11T00:56:53.482Z"
graded_by: sol-review-executor
content_hash: ${gradeContentHash(SAMPLE)}
categories:
  content:
    score: 100
viewpoints:
  vp-content:
    level: 4
    score: 100
finding_counts:
  blocker: 0
  major: 0
  minor: 0
  note: 0
findings: []
evidence_baseline:
  recorded_at: "2026-11-11T00:56:53.482Z"
  method: grade
  content_hash: ${gradeContentHash(SAMPLE)}
  refs:
    - path: docs/ja/specdojo/samples/bdd-sample.yaml
      hash: "${"a".repeat(64)}"
`;

let directory: string;
let projectRoot: string;
let resultsDirectory: string;
let catalogDirectory: string;
let context: GradeResultPathContext;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "specdojo-rewrite-grade-"));
  projectRoot = join(directory, "specdojo-specdojo");
  const cliRoot = join(directory, "specdojo-cli");
  const write = (path: string, text: string): void => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text, "utf8");
  };
  write(
    join(projectRoot, ".specdojo/specdojo.config.json"),
    JSON.stringify({
      version: 1,
      current_project: "specdojo",
      projects: {
        specdojo: {
          execution_path: "execution",
          catalog_path: "catalog",
          repos: [{ name: "cli", path: "../specdojo-cli" }],
        },
      },
    }),
  );
  // 移した後の文書は cli にだけある。
  write(join(cliRoot, OLD_PATH), SAMPLE);
  resultsDirectory = join(projectRoot, "execution/grade/results");
  catalogDirectory = join(projectRoot, "catalog");
  mkdirSync(catalogDirectory, { recursive: true });
  write(join(resultsDirectory, RESULT_NAME), result(OLD_PATH));
  context = { rootDir: projectRoot, repoPaths: new Map([["cli", "../specdojo-cli"]]) };
});

afterEach(() => {
  rmSync(directory, { recursive: true, force: true });
});

function readMovedResult(): { errors: string[]; path: string } {
  const path = gradeResultPathForDocument({ documentPath: NEW_PATH, rootDir: projectRoot });
  const stored = readGradeResult(path);
  if (!stored) throw new Error(`grade result not found: ${path}`);
  return {
    path,
    errors: validateGradeResult(
      stored,
      readFileSync(join(projectRoot, NEW_PATH), "utf8"),
      NEW_PATH,
    ),
  };
}

function resultFiles(): string[] {
  return readdirSync(resultsDirectory, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".yaml"))
    .sort();
}

describe("rewrite-repo-paths with grade results of a split repository", () => {
  it("lets the grade readers find and validate the moved result", () => {
    applyRepoPathRewrite(
      planRepoPathRewrite(catalogDirectory, resultsDirectory, MAPPINGS, context),
      MAPPINGS,
    );

    const actual = readMovedResult();

    expect(actual.path).toBe(join(resultsDirectory, "cli", RESULT_NAME));
    expect(actual.errors).toEqual([]);
  });

  it("reports the path mismatch when only the file is moved (the state sol reproduced)", () => {
    mkdirSync(join(resultsDirectory, "cli"));
    writeFileSync(join(resultsDirectory, "cli", RESULT_NAME), result(OLD_PATH), "utf8");
    rmSync(join(resultsDirectory, RESULT_NAME));

    expect(readMovedResult().errors).toEqual([`${NEW_PATH}: grade result path=${OLD_PATH}`]);
  });

  it("fixes the body path of a result already moved without it", () => {
    mkdirSync(join(resultsDirectory, "cli"));
    writeFileSync(join(resultsDirectory, "cli", RESULT_NAME), result(OLD_PATH), "utf8");
    rmSync(join(resultsDirectory, RESULT_NAME));

    const plan = planRepoPathRewrite(catalogDirectory, resultsDirectory, MAPPINGS, context);
    applyRepoPathRewrite(plan, MAPPINGS);

    expect(plan.gradeResults.map(({ from, to, pathTo }) => [from === to, pathTo])).toEqual([
      [true, NEW_PATH],
    ]);
    expect(readMovedResult().errors).toEqual([]);
  });

  it("keeps the result count, the content hash and other paths, and finds nothing on a second run", () => {
    const before = readGradeResult(join(resultsDirectory, RESULT_NAME));
    const plan = planRepoPathRewrite(catalogDirectory, resultsDirectory, MAPPINGS, context);

    expect(plan.gradeResults.map(({ pathFrom, pathTo }) => [pathFrom, pathTo])).toEqual([
      [OLD_PATH, NEW_PATH],
    ]);
    applyRepoPathRewrite(plan, MAPPINGS);

    const after = readGradeResult(join(resultsDirectory, "cli", RESULT_NAME));
    expect(resultFiles()).toEqual([join("cli", RESULT_NAME)]);
    expect(after).toEqual({ ...before, path: NEW_PATH });
    expect(after?.content_hash).toBe(gradeContentHash(SAMPLE));
    expect(
      planRepoPathRewrite(catalogDirectory, resultsDirectory, MAPPINGS, context).gradeResults,
    ).toEqual([]);
  });

  it("does not move a result whose repository is not declared in repos", () => {
    const plan = planRepoPathRewrite(catalogDirectory, resultsDirectory, MAPPINGS, {
      rootDir: projectRoot,
      repoPaths: new Map(),
    });

    expect(plan.gradeResults).toEqual([]);
    expect(plan.skipped.map(({ reason }) => reason)).toEqual([
      'repository "cli" is not declared in repos; the grade result is not moved',
    ]);
  });
});
