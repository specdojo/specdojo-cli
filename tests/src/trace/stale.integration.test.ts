import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { dump } from "js-yaml";
import { applyGradeSubmission } from "../../../src/grade/apply.js";
import { loadViewpoints } from "../../../src/grade/targets.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";
import { traceStale } from "../../../src/trace/stale.js";
import { writeGradeRunFixture } from "../../helpers/grade-run-fixture.js";

const originalCwd = process.cwd();
const COMPACT = "export function total(a: number[]) { return a.reduce((s, x) => s + x, 0) }\n";
const FORMATTED = [
  "// Sum of the cart.",
  "export function total(a: number[]) {",
  "  return a.reduce((s, x) => s + x, 0);",
  "}",
  "",
].join("\n");
const CHANGED = "export function total(a: number[]) { return a.reduce((s, x) => s + x, 1) }\n";

let directory: string;
let root: string;
let app: string;

function write(base: string, path: string, content: string): void {
  mkdirSync(dirname(join(base, path)), { recursive: true });
  writeFileSync(join(base, path), content, "utf8");
}

function git(cwd: string, args: string[], date?: string): string {
  const env = gitEnvironment();
  if (date) {
    env.GIT_AUTHOR_DATE = date;
    env.GIT_COMMITTER_DATE = date;
  }
  return execFileSync("git", args, { cwd, env, encoding: "utf8" });
}

// Commits are dated around the baseline so `git log --since` selects them deterministically.
const BEFORE_BASELINE = "2026-11-01T00:00:00Z";
const BASELINE = "2026-12-01T00:00:00.000Z";
const AFTER_BASELINE = "2026-12-02T00:00:00Z";

function commit(cwd: string, message: string, date = AFTER_BASELINE): string {
  git(cwd, ["add", "-A"]);
  git(cwd, ["commit", "-q", "--no-verify", "-m", message], date);
  return git(cwd, ["rev-parse", "--short", "HEAD"]).trim();
}

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "specdojo-trace-stale-"));
  root = join(directory, "project");
  app = join(directory, "app1");
  writeGradeRunFixture(root);
  const configPath = join(root, ".specdojo/specdojo.config.json");
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  config.projects.test.repos = [{ name: "app1", path: "../app1" }];
  writeFileSync(configPath, JSON.stringify(config));
  const deliverable = (localId: string, path: string, evidence: string) => ({
    local_id: localId,
    name: localId,
    kind: "work",
    overview: `${localId} design`,
    path,
    done_criteria: [{ text: "Covers totals", roles: ["QE"], viewpoint: "vp-content" }],
    evidence_refs: [
      { kind: "implementation", path: evidence, symbol: "total", purpose: "Cart total" },
    ],
  });
  write(
    root,
    "catalog/dct-test.yaml",
    dump({
      id: "test:dct-test",
      type: "project",
      status: "draft",
      project_id: "test",
      domain: "test",
      groups: [
        {
          name: "group",
          deliverables: [
            deliverable("local", "docs/local.md", "src/cart.ts"),
            deliverable("product", "docs/product.md", "app1:src/cart.ts"),
            deliverable("unchecked", "docs/unchecked.md", "src/cart.ts"),
          ],
        },
      ],
    }),
  );
  for (const id of ["local", "product", "unchecked"]) {
    write(
      root,
      `docs/${id}.md`,
      `---\nspecdojo:\n  id: test:${id}\n  type: project\n  status: draft\n  rulebook: none\n---\n\n# ${id}\n\nTotals.\n`,
    );
  }
  write(root, "src/cart.ts", COMPACT);
  write(app, "src/cart.ts", COMPACT);
  for (const repository of [root, app]) {
    git(repository, ["init", "-q", "-b", "main"]);
    commit(repository, "initial", BEFORE_BASELINE);
  }
  process.chdir(root);
});

afterEach(() => {
  process.chdir(originalCwd);
  rmSync(directory, { recursive: true, force: true });
});

async function passGrade(): Promise<void> {
  await applyGradeSubmission({
    submission: {
      rubric: "grade-rubric-v1",
      documents: ["docs/local.md", "docs/product.md"].map((path) => ({
        path,
        viewpoints: [{ id: "vp-content", level: 4 }],
      })),
    },
    target: "deliverable",
    project: "test",
    viewpoints: loadViewpoints("test"),
    gradedBy: "actual-grader",
    resultsDirectory: "execution/grade/results",
    now: new Date(BASELINE),
  });
}

describe("trace stale", () => {
  it("does not list documents when only the formatting of the evidence changed", async () => {
    await passGrade();
    write(root, "src/cart.ts", FORMATTED);
    write(app, "src/cart.ts", FORMATTED);
    commit(root, "style: format cart");
    commit(app, "style: format cart");

    const report = traceStale({ rootDir: root, project: "test" });

    expect(report.stale).toEqual([]);
    expect(report.checked).toBe(2);
    expect(report.noBaseline).toEqual([{ path: "docs/unchecked.md", localId: "unchecked" }]);
  });

  it("lists the document and the commit that changed evidence in the project repository", async () => {
    await passGrade();
    write(root, "src/cart.ts", CHANGED);
    const hash = commit(root, "fix: start totals at one");

    const report = traceStale({ rootDir: root, project: "test" });

    expect(report.stale).toEqual([
      {
        path: "docs/local.md",
        localId: "local",
        baseline: expect.objectContaining({ method: "grade", by: "actual-grader" }),
        evidence: [
          {
            path: "src/cart.ts",
            symbol: "total",
            change: "changed",
            commits: [expect.objectContaining({ hash, subject: "fix: start totals at one" })],
          },
        ],
      },
    ]);
  });

  it("lists the document and the commit that changed evidence in a declared repository", async () => {
    await passGrade();
    write(app, "src/cart.ts", CHANGED);
    const hash = commit(app, "fix(app1): start totals at one");

    const report = traceStale({ rootDir: root, project: "test" });

    expect(report.stale.map((document) => document.path)).toEqual(["docs/product.md"]);
    expect(report.stale[0]?.evidence).toEqual([
      {
        path: "app1:src/cart.ts",
        symbol: "total",
        change: "changed",
        commits: [expect.objectContaining({ hash, subject: "fix(app1): start totals at one" })],
      },
    ]);
  });

  it("reports evidence in a repository that is not checked out as unavailable", async () => {
    await passGrade();
    rmSync(app, { recursive: true, force: true });

    const report = traceStale({ rootDir: root, project: "test" });

    expect(report.stale).toEqual([]);
    expect(report.unavailable).toEqual([
      expect.objectContaining({
        path: "docs/product.md",
        message: expect.stringContaining('repository "app1" for "app1:src/cart.ts"'),
      }),
    ]);
  });
});
