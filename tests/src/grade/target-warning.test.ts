import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  resolveGradingPlanActor as resolveGradeRunActor,
  type runAgentPlan,
} from "../../../src/exec/agent-plan.js";
import type { GradeTarget } from "../../../src/grade/core.js";
import { gradeResultPathForDocument } from "../../../src/grade/result.js";
import { runGrade, type GradeRunOptions } from "../../../src/grade/run.js";
import type { OutputLocale } from "../../../src/shared/output-locale.js";
import {
  GRADE_RUN_DOCUMENT,
  GRADE_RUN_MARKERS,
  writeGradeRunFixture,
} from "../../helpers/grade-run-fixture.js";

const GUIDE = "docs/ja/specdojo/guides/example-guide.md";
const CHANGED = {
  ja: /前回の採点（.+）は --target kata ですが、今回は --target deliverable です/u,
  en: /the previous grade \(.+\) used --target kata, but this run uses --target deliverable/u,
};
const NOT_KATA = {
  ja: "種類が guide の文書は型（kata）ではありません",
  en: "a document of type guide is not kata",
};
const LOCALES: OutputLocale[] = ["ja", "en"];

const executePlan = vi.fn<typeof runAgentPlan>();
const originalCwd = process.cwd();
let root: string;
let sequence = 0;

function writeDocument(path: string, type: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(
    join(root, path),
    `---\nspecdojo:\n  id: test:${path.split("/").pop()!.replace(".md", "")}\n  type: ${type}\n  status: draft\n  rulebook: none\n---\n\n# Example\n\nContent.\n`,
  );
}

function setLocale(locale: OutputLocale): void {
  const path = join(root, ".specdojo/specdojo.config.json");
  const config = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
  writeFileSync(path, JSON.stringify({ ...config, output_locale: locale }));
}

/** Grades the documents and returns the warnings shown, and those shown before an agent started. */
async function warningsOf(
  target: GradeTarget,
  selection: Partial<GradeRunOptions>,
): Promise<{ all: string[]; beforeAgent: string[]; completed: number }> {
  const all: string[] = [];
  let beforeAgent: string[] | undefined;
  const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  const stderr = vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
    if (String(chunk).startsWith("warning: ")) all.push(String(chunk));
    return true;
  });
  executePlan.mockImplementation(async () => {
    beforeAgent ??= [...all];
    return {
      actor: "actual-grader",
      command: "test",
      execution: { result: "success", exitCode: 0, stdout: GRADE_RUN_MARKERS, stderr: "" },
    };
  });
  try {
    const { documents } = await runGrade(
      { target, project: "test", runId: `run-${++sequence}`, ...selection },
      { executePlan, resolveActor: resolveGradeRunActor },
    );
    const completed = documents.filter(({ status }) => status === "complete").length;
    return { all, beforeAgent: beforeAgent ?? [], completed };
  } finally {
    stdout.mockRestore();
    stderr.mockRestore();
  }
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-grade-target-")));
  writeGradeRunFixture(root);
  process.chdir(root);
  executePlan.mockReset();
});

afterEach(() => {
  process.chdir(originalCwd);
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

describe("grade run target warning", () => {
  it.each(LOCALES)(
    "shows the previous and current targets before grading in %s",
    async (locale) => {
      setLocale(locale);
      const paths = [GRADE_RUN_DOCUMENT];
      expect((await warningsOf("kata", { paths })).all).toEqual([]);

      const changed = await warningsOf("deliverable", { paths });

      expect(changed.beforeAgent).toHaveLength(1);
      expect(changed.beforeAgent[0]).toContain(`warning: grade run: ${GRADE_RUN_DOCUMENT}: `);
      expect(changed.beforeAgent[0]).toMatch(CHANGED[locale]);
      expect(changed.completed).toBe(1);
      // The new result is now the previous one.
      expect((await warningsOf("deliverable", { paths })).all).toEqual([]);
    },
  );

  it.each(LOCALES)(
    "warns about a guide graded as kata for the first time in %s",
    async (locale) => {
      setLocale(locale);
      writeDocument(GUIDE, "guide");

      const first = await warningsOf("kata", { paths: [GUIDE] });

      expect(first.beforeAgent).toHaveLength(1);
      expect(first.beforeAgent[0]).toContain(NOT_KATA[locale]);
      expect(first.completed).toBe(1);
      // A wrong previous result does not hide the mistake.
      expect((await warningsOf("kata", { paths: [GUIDE] })).all).toHaveLength(1);
    },
  );

  it("shows only the changed target when both conditions hold", async () => {
    writeDocument(GUIDE, "guide");
    expect((await warningsOf("deliverable", { paths: [GUIDE] })).all).toEqual([]);

    const { all } = await warningsOf("kata", { paths: [GUIDE] });

    expect(all).toHaveLength(1);
    expect(all[0]).toContain("--target deliverable ですが、今回は --target kata です");
  });

  it("warns in a dry run without starting an agent", async () => {
    writeDocument(GUIDE, "guide");

    const { all } = await warningsOf("kata", { paths: [GUIDE], dryRun: true });

    expect(all).toHaveLength(1);
    expect(executePlan).not.toHaveBeenCalled();
  });

  it.each([
    ["kata", "docs/ja/specdojo/samples/example-sample.md", "guide"],
    ["kata", "docs/ja/notes/example.md", "project"],
    ["deliverable", "docs/ja/specdojo/samples/example-sample.md", "project"],
  ] as const)("does not warn about --target %s for %s of type %s", async (target, path, type) => {
    writeDocument(path, type);

    expect((await warningsOf(target, { paths: [path] })).all).toEqual([]);
  });

  it("does not warn about documents that were not named with --path", async () => {
    await warningsOf("deliverable", { paths: [GRADE_RUN_DOCUMENT] });

    expect((await warningsOf("kata", {})).all).toEqual([]);
  });

  it("does not stop a dry run on a previous result that cannot be read", async () => {
    const path = gradeResultPathForDocument({
      documentPath: join(root, GRADE_RUN_DOCUMENT),
      project: "test",
    });
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, "target: [\n");

    const { all } = await warningsOf("kata", { paths: [GRADE_RUN_DOCUMENT], dryRun: true });

    expect(all).toEqual([]);
  });
});
