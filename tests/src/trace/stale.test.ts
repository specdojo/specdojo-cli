import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { dump } from "js-yaml";
import { applyGradeSubmission } from "../../../src/grade/apply.js";
import { loadViewpoints } from "../../../src/grade/targets.js";
import { readGradeResultForDocument } from "../../../src/grade/result.js";
import { evidenceHash } from "../../../src/shared/evidence-hash.js";
import { formatTraceStaleReport, traceConfirm } from "../../../src/trace/stale.js";
import { writeGradeRunFixture } from "../../helpers/grade-run-fixture.js";

const originalCwd = process.cwd();
const DOCUMENT = "docs/cart.md";
let directory: string;
let root: string;

function write(base: string, path: string, content: string): void {
  mkdirSync(dirname(join(base, path)), { recursive: true });
  writeFileSync(join(base, path), content, "utf8");
}

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "specdojo-trace-baseline-"));
  root = join(directory, "project");
  writeGradeRunFixture(root);
  const configPath = join(root, ".specdojo/specdojo.config.json");
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  config.projects.test.repos = [{ name: "app1", path: "../app1" }];
  writeFileSync(configPath, JSON.stringify(config));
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
            {
              local_id: "cart",
              name: "Cart",
              kind: "work",
              overview: "Cart design",
              path: DOCUMENT,
              done_criteria: [{ text: "Covers totals", roles: ["QE"], viewpoint: "vp-content" }],
              evidence_refs: [
                { kind: "implementation", path: "src/cart.ts", symbol: "total", purpose: "Total" },
                { kind: "implementation", path: "app1:lib/price.md", purpose: "Price rules" },
              ],
            },
          ],
        },
      ],
    }),
  );
  write(
    root,
    DOCUMENT,
    "---\nspecdojo:\n  id: test:cart\n  type: project\n  status: draft\n  rulebook: none\n---\n\n# Cart\n\nTotals.\n",
  );
  write(root, "src/cart.ts", "export function total(a: number[]) { return a.length }\n");
  write(directory, "app1/lib/price.md", "# Price\n");
  process.chdir(root);
});

afterEach(() => {
  process.chdir(originalCwd);
  rmSync(directory, { recursive: true, force: true });
});

function grade(level: number, now: string) {
  return applyGradeSubmission({
    submission: {
      rubric: "grade-rubric-v1",
      documents: [
        {
          path: DOCUMENT,
          viewpoints: [
            {
              id: "vp-content",
              level,
              ...(level < 4
                ? { findings: [{ severity: "major" as const, message: "Totals are wrong." }] }
                : {}),
            },
          ],
        },
      ],
    },
    target: "deliverable",
    project: "test",
    viewpoints: loadViewpoints("test"),
    gradedBy: "actual-grader",
    resultsDirectory: "execution/grade/results",
    runId: "run-1",
    now: new Date(now),
  });
}

function baseline() {
  return readGradeResultForDocument({ documentPath: DOCUMENT, project: "test" })?.evidence_baseline;
}

describe("evidence baseline", () => {
  it("records the evidence hashes when grade passes", async () => {
    await grade(4, "2026-12-01T00:00:00.000Z");

    expect(baseline()).toEqual({
      recorded_at: "2026-12-01T00:00:00.000Z",
      method: "grade",
      run_id: "run-1",
      by: "actual-grader",
      content_hash: expect.stringMatching(/^[a-f0-9]{64}$/),
      refs: [
        {
          path: "src/cart.ts",
          symbol: "total",
          hash: evidenceHash(join(root, "src/cart.ts"), "total"),
        },
        { path: "app1:lib/price.md", hash: evidenceHash(join(directory, "app1/lib/price.md")) },
      ],
    });
  });

  it("keeps the previous baseline when grade does not pass", async () => {
    await grade(4, "2026-12-01T00:00:00.000Z");
    const passed = baseline();
    write(root, "src/cart.ts", "export function total(a: number[]) { return 0 }\n");

    await grade(1, "2026-12-02T00:00:00.000Z");

    expect(baseline()).toEqual(passed);
  });

  it("trace confirm records the current evidence with the reason and the person", async () => {
    await grade(4, "2026-12-01T00:00:00.000Z");
    write(root, "src/cart.ts", "export function total(a: number[]) { return 0 }\n");

    await traceConfirm({
      rootDir: root,
      path: DOCUMENT,
      reason: "The design does not describe how totals are computed",
      by: "naoji",
      project: "test",
      now: new Date("2026-12-03T00:00:00.000Z"),
    });

    expect(baseline()).toMatchObject({
      recorded_at: "2026-12-03T00:00:00.000Z",
      method: "confirm",
      by: "naoji",
      reason: "The design does not describe how totals are computed",
      refs: [{ path: "src/cart.ts", hash: evidenceHash(join(root, "src/cart.ts"), "total") }, {}],
    });
  });

  it("trace confirm requires a grade result and a reason", async () => {
    const confirm = (reason: string) =>
      traceConfirm({ rootDir: root, path: DOCUMENT, reason, by: "naoji", project: "test" });

    await expect(confirm("ok")).rejects.toThrow(/no grade result .*grade the document first/);
    await expect(confirm("  ")).rejects.toThrow("--reason must not be empty");
  });

  it("trace confirm rejects a document without evidence_refs in the catalog", async () => {
    await expect(
      traceConfirm({
        rootDir: root,
        path: "docs/ja/specdojo/rulebooks/example-rulebook.md",
        reason: "ok",
        by: "naoji",
        project: "test",
      }),
    ).rejects.toThrow("no catalog deliverable with evidence_refs has this path");
  });
});

describe("formatTraceStaleReport", () => {
  it("prints changed evidence with commits, documents without a baseline, and a summary", () => {
    const text = formatTraceStaleReport(
      {
        checked: 1,
        stale: [
          {
            path: DOCUMENT,
            localId: "cart",
            baseline: { recorded_at: "2026-12-01T00:00:00.000Z", method: "grade", run_id: "run-1" },
            evidence: [
              {
                path: "src/cart.ts",
                symbol: "total",
                change: "changed",
                commits: [{ hash: "abc1234", date: "2026-12-02T00:00:00Z", subject: "fix total" }],
              },
            ],
          },
        ],
        noBaseline: [{ path: "docs/other.md", localId: "other" }],
        notCreated: [],
        unavailable: [],
        skippedCatalogs: [],
      },
      true,
    );

    expect(text).toBe(
      [
        "stale: docs/cart.md [cart] baseline 2026-12-01T00:00:00.000Z (grade run run-1)",
        "  changed: src/cart.ts (symbol total)",
        "    abc1234 2026-12-02T00:00:00Z fix total",
        "no baseline (not passed by grade nor confirmed):",
        "  - docs/other.md [other]",
        "Summary: checked=1 stale=1 no-baseline=1 not-created=0 unavailable=0 skipped-catalogs=0",
        "",
      ].join("\n"),
    );
  });
});
