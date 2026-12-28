import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { dump } from "js-yaml";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { changedGradeSources } from "../../../src/grade/changed-sources.js";
import { discoverGradeTargets } from "../../../src/grade/target-discovery.js";
import { resolveGradeSourceHashes } from "../../../src/grade/targets.js";
import { ensureReviewGrade, reviewGradeFreshness } from "../../../src/review/grade.js";
import {
  gradeContentHash,
  gradeResultPathForDocument,
  type GradeResult,
} from "../../../src/shared/grade-result.js";

const SUBJECT = "docs/doc-a.md";
const DEPENDENCY = "docs/doc-b.md";
const RULEBOOK = "docs/ja/specdojo/rulebooks/test-rulebook.md";
const STANDARD = "docs/ja/specdojo/standards/guide-authoring-standard.md";
const VIEWPOINTS = "viewpoints.yaml";

let root: string;

function write(path: string, content: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}
const read = (path: string): string => readFileSync(join(root, path), "utf8");
const append = (path: string): void => write(path, `${read(path)}changed\n`);

function writeViewpoints(options: { check?: string; other?: string; rubric?: string } = {}): void {
  const viewpoint = (id: string, check: string, include?: string[]) => ({
    id,
    role: "QE",
    category: "quality",
    title: id,
    check,
    evidence: "Text",
    default_severity: "major",
    evaluation: "referential",
    ...(include ? { document_kinds: { include } } : {}),
  });
  write(
    VIEWPOINTS,
    dump({
      id: "test:pm-review-viewpoints",
      grade_rubric: {
        id: options.rubric ?? "rubric-v1",
        pass_score: 75,
        levels: [],
        weights: { kata: { quality: 100 }, deliverable: { quality: 100 } },
      },
      viewpoints: [
        viewpoint("vp-content", options.check ?? "Check the content."),
        viewpoint("vp-other", options.other ?? "Other kind.", ["specdojo:other-rulebook"]),
      ],
    }),
  );
}

function record(overrides: Partial<GradeResult> = {}, path = SUBJECT): void {
  const result: GradeResult = {
    version: 1,
    document: "test:doc",
    path,
    target: "deliverable",
    rubric: "rubric-v1",
    verdict: "pass",
    score: 100,
    graded_at: "2026-12-26T00:00:00Z",
    graded_by: "test",
    content_hash: gradeContentHash(read(path)),
    source_hashes: resolveGradeSourceHashes({ path, target: "deliverable", project: "test" }, root),
    categories: {},
    viewpoints: {},
    finding_counts: { blocker: 0, major: 0, minor: 0, note: 0 },
    findings: [],
    ...overrides,
  };
  const sidecar = gradeResultPathForDocument({
    documentPath: path,
    project: "test",
    rootDir: root,
  });
  mkdirSync(dirname(sidecar), { recursive: true });
  writeFileSync(sidecar, dump(result));
}

const freshness = () =>
  reviewGradeFreshness({
    subjectPath: SUBJECT,
    projectId: "test",
    rootDir: root,
    checkSources: changedGradeSources,
  });

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-changed-sources-"));
  write(
    ".specdojo/specdojo.config.json",
    JSON.stringify({
      version: 1,
      current_project: "test",
      projects: {
        test: {
          execution_path: "execution",
          catalog_path: "catalog",
          viewpoints_path: VIEWPOINTS,
        },
      },
    }),
  );
  write(
    "catalog/dct-test.yaml",
    dump({
      id: "test:dct",
      base_path: "/docs",
      groups: [
        {
          deliverables: [
            { local_id: "doc-a", path: "doc-a.md", depends_on: ["doc-b"] },
            { local_id: "doc-b", path: "doc-b.md" },
          ],
        },
      ],
    }),
  );
  write(
    SUBJECT,
    "---\nspecdojo:\n  id: test:doc-a\n  type: guide\n  rulebook: specdojo:test-rulebook\n---\n\n# A\n",
  );
  write(DEPENDENCY, "---\nspecdojo:\n  id: test:doc-b\n---\n\n# B\n");
  write(RULEBOOK, "---\nspecdojo:\n  id: specdojo:test-rulebook\n---\n\n# Rulebook\n");
  write(STANDARD, "---\nspecdojo:\n  id: specdojo:guide-authoring-standard\n---\n\n# Standard\n");
  writeViewpoints();
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("freshness of the sources before a review", () => {
  it.each([
    [SUBJECT, { changedOnly: true }],
    [DEPENDENCY, { dependencyChanged: true }],
    [RULEBOOK, { rulebookChanged: true }],
    [STANDARD, { standardChanged: true }],
  ] as const)("reuses a grade when only %s status changed", (path, filters) => {
    write(path, read(path).replace("specdojo:\n", "specdojo:\n  status: draft\n"));
    record();
    write(path, read(path).replace("status: draft", "status: ready"));
    expect(freshness().state).toBe("fresh");
    const selection = () =>
      discoverGradeTargets(
        { target: "deliverable", project: "test", paths: [SUBJECT], ...filters },
        root,
      );
    expect(selection()).toEqual([]);
    append(path);
    expect(freshness().state).toBe("stale");
    expect(selection()).toEqual([join(root, SUBJECT)]);
  });

  it.each([
    ["dependency", () => append(DEPENDENCY), "dependency:doc-b"],
    ["rulebook", () => append(RULEBOOK), "rulebook"],
    ["authoring standard", () => append(STANDARD), "authoring-standard"],
    ["viewpoint", () => writeViewpoints({ check: "Check it again." }), "viewpoints"],
    ["rubric", () => writeViewpoints({ rubric: "rubric-v2" }), "viewpoints"],
  ])("finds a changed %s although the subject is unchanged", (_name, change, source) => {
    record();
    expect(freshness().state).toBe("fresh");

    change();

    expect(freshness()).toMatchObject({ state: "stale", changedSources: [source] });
  });

  it("stays fresh when the sources are only graded again", () => {
    record();
    record({ graded_at: "2026-12-27T00:00:00Z" }, DEPENDENCY);
    record({ graded_at: "2026-12-27T00:00:00Z", target: "kata" }, RULEBOOK);

    expect(freshness().state).toBe("fresh");
  });

  it("ignores a viewpoint that does not apply to the subject", () => {
    record();
    writeViewpoints({ other: "Changed for the other kind." });

    expect(freshness().state).toBe("fresh");
  });

  it("compares only the rubric version when the result has no record of the viewpoints", () => {
    const recorded = resolveGradeSourceHashes(
      { path: SUBJECT, target: "deliverable", project: "test" },
      root,
    );
    delete recorded.viewpoints;
    record({ source_hashes: recorded });
    writeViewpoints({ check: "Check it again." });
    expect(freshness().state).toBe("fresh");

    writeViewpoints({ rubric: "rubric-v2" });
    expect(freshness()).toMatchObject({ state: "stale", changedSources: ["viewpoints"] });
  });

  it("treats other sources without a record as changed", () => {
    record({ source_hashes: undefined });

    expect(freshness()).toMatchObject({
      state: "stale",
      changedSources: ["authoring-standard", "dependency:doc-b", "rulebook"],
    });
  });

  it("does not show a grade as current when its sources cannot be compared", () => {
    record();
    write(VIEWPOINTS, "- not a mapping\n");

    expect(freshness()).toMatchObject({
      state: "stale",
      sourceError: expect.stringContaining("not a YAML mapping"),
    });
  });

  it("grades again before the review only when a source changed", async () => {
    record();
    const invoke = vi.fn().mockResolvedValue({ exitCode: 0, stderr: "" });
    const ensure = () =>
      ensureReviewGrade({
        taskId: "T-1",
        projectId: "test",
        subjectPath: SUBJECT,
        target: "deliverable",
        repoRoot: root,
        dryRun: false,
        invoke,
        checkSources: changedGradeSources,
      });
    expect(await ensure()).toEqual({ action: "skipped" });
    expect(invoke).not.toHaveBeenCalled();

    append(RULEBOOK);

    expect(await ensure()).toMatchObject({ action: "executed" });
    expect(invoke).toHaveBeenCalledTimes(1);
  });
});
