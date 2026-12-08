import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dump } from "js-yaml";
import {
  type runAgentPlan,
  resolveGradingPlanActor as resolveGradeRunActor,
} from "../../../src/exec/agent-plan.js";
import { generateSinglePlan } from "../../../src/exec/plans.js";
import { gitOutput } from "../../../src/exec/worktree.js";
import { runGrade } from "../../../src/grade/run.js";
import { discoverGradeTargets } from "../../../src/grade/target-discovery.js";
import { readGradeResult } from "../../../src/grade/result.js";
import { reviewGradeFreshness } from "../../../src/review/grade.js";
import { writeGradeRunFixture } from "../../helpers/grade-run-fixture.js";

// PJR-WAXV: grade run discovers a catalog deliverable of a declared repository, reads the document
// there, and records the findings and the latest grade in the project's result directory.

const FINDING = "概要が現在の構成を説明していない。";
const OUTPUT = [
  "[VIEWPOINT vp-content]",
  "LEVEL: 2",
  `FINDING major: ${FINDING}`,
  "[END VIEWPOINT]",
  "[DONE_CRITERIA]",
  "DC-001: unsatisfied: 概要が古い。",
  "[END DONE_CRITERIA]",
  "",
].join("\n");
const overview = `---
specdojo:
  id: overview
  type: product
  status: draft
  rulebook: none
---

# Overview

Product overview.
`;

const executePlan = vi.fn<typeof runAgentPlan>();
const originalCwd = process.cwd();
let parent: string;
let project: string;
let core: string;

function git(cwd: string, ...args: string[]): string {
  return gitOutput(cwd, args).trim();
}

function writeFile(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function initRepository(path: string): void {
  git(path, "init");
  git(path, "add", "-A");
  git(path, "commit", "-m", "initial");
}

beforeEach(() => {
  parent = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-grade-external-")));
  project = join(parent, "project");
  core = join(parent, "core");
  writeFile(join(core, "docs/ja/product/overview.md"), overview);
  initRepository(core);
  writeGradeRunFixture(project);
  const configPath = join(project, ".specdojo/specdojo.config.json");
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  config.projects.test.repos = [{ name: "core", path: "../core" }];
  writeFileSync(configPath, JSON.stringify(config));
  writeFile(
    join(project, "catalog/dct-docs.yaml"),
    dump({
      id: "test:dct-docs",
      type: "project",
      status: "draft",
      rulebook: "none",
      base_path: "core:docs/ja/product",
      groups: [
        {
          title: "Product",
          deliverables: [
            {
              local_id: "overview",
              name: "Overview",
              kind: "work",
              path: "overview.md",
              done_criteria: [
                { text: "Overview is current", roles: ["QE"], viewpoint: "vp-content" },
              ],
            },
          ],
        },
      ],
    }),
  );
  writeFile(join(project, ".gitignore"), "execution/grade/generated/\nagent-calls.txt\n");
  initRepository(project);
  process.chdir(project);
  executePlan.mockReset();
  executePlan.mockResolvedValue({
    actor: "actual-grader",
    command: "test",
    execution: { result: "success", exitCode: 0, stdout: OUTPUT, stderr: "" },
  });
});

afterEach(() => {
  process.chdir(originalCwd);
  rmSync(parent, { recursive: true, force: true });
});

describe("grade run on a deliverable of a declared repository", () => {
  it("grades the document in the declared repository and stores the result in the project", async () => {
    const document = join(core, "docs/ja/product/overview.md");
    expect(discoverGradeTargets({ target: "deliverable", project: "test" })).toEqual([document]);

    await runGrade(
      { target: "deliverable", project: "test", runId: "external" },
      { executePlan, resolveActor: resolveGradeRunActor },
    );

    // The agent was given the product document, and the result lands under the project's
    // execution path in the repository's subdirectory.
    expect(executePlan.mock.calls.length).toBe(1);
    const sidecar = join(project, "execution/grade/results/core/overview.yaml");
    expect(readGradeResult(sidecar)).toMatchObject({
      document: "overview",
      target: "deliverable",
      graded_by: "actual-grader",
      findings: [expect.objectContaining({ severity: "major", message: FINDING })],
      done_criteria: { satisfied: 0, total: 1, unsatisfied: { "DC-001": ["QE"] } },
    });
    expect(existsSync(join(project, "execution/grade/results/overview.yaml"))).toBe(false);
    // The declared repository itself is not changed by grading.
    expect(git(core, "status", "--porcelain")).toBe("");

    // Consumers addressing the document as `<repo>:<path>` read the same latest grade.
    expect(
      reviewGradeFreshness({
        subjectPath: "core:docs/ja/product/overview.md",
        projectId: "test",
        rootDir: project,
      }),
    ).toMatchObject({ state: "fresh", sidecarPath: sidecar });
    const plan = readFileSync(
      await generateSinglePlan({
        executionPath: join(project, "execution"),
        projectId: "test",
        catalogPath: join(project, "catalog"),
        task: {
          id: "T-TEST-overview-010",
          mode: "edit",
          local_id: "overview",
          approach: "draft",
          schedule_file: "",
          fifo_rank: 0,
          critical_first_rank: 0,
        },
      }),
      "utf8",
    );
    expect(plan).toContain(FINDING);
  });
});
