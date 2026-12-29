import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Command } from "commander";
import { dump } from "js-yaml";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { runAgentPlan } from "../../../src/exec/agent-plan.js";
import type { GradeTarget } from "../../../src/grade/core.js";
import { registerGradeCommand } from "../../../src/grade/grade.js";
import { recordGradePipelineStage } from "../../../src/grade/pipeline-state.js";
import {
  gradeContentHash,
  gradeResultPathForDocument,
  writeGradeResult,
} from "../../../src/grade/result.js";
import { executeJobCommand, parseJobDefinition, renderJobTemplate } from "../../../src/job/job.js";
import { load } from "../../../src/shared/yaml.js";
import { GRADE_RUN_MARKERS, writeGradeRunFixture } from "../../helpers/grade-run-fixture.js";

// The periodic grade Jobs selected their documents with a shell script that ran `grade list` once
// per condition. These tests run that script (fixed copies of the Jobs) and compare it with --any.

const RUN_ID = "union-test";
const originalCwd = process.cwd();
const executePlan = vi.fn<typeof runAgentPlan>();
let parent: string;
let root: string;

type Fixture = {
  id: string;
  rulebook?: string;
  status?: string;
  /** Omitted: never graded. */
  grade?: { stale?: boolean; rubric?: string; sources?: Record<string, string> };
  /** Consecutive failures of three allowed. */
  failures?: number;
};

const KATA: Record<string, Fixture> = {
  // The absolute path of this repository sorts after the project, its printed path before it.
  "../product/docs/ja/specdojo/rulebooks/zeta-rulebook.md": { id: "specdojo:zeta-rulebook" },
  "../product/docs/ja/specdojo/recipes/ruled-recipe.md": {
    id: "specdojo:ruled-recipe",
    rulebook: "specdojo:fresh-rulebook",
    grade: { sources: { rulebook: "0".repeat(64) } },
  },
  "docs/ja/specdojo/rulebooks/fresh-rulebook.md": { id: "specdojo:fresh-rulebook", grade: {} },
  "docs/ja/specdojo/rulebooks/old-rubric-rulebook.md": {
    id: "specdojo:old-rubric-rulebook",
    grade: { rubric: "grade-rubric-v0" },
  },
  "docs/ja/specdojo/rulebooks/stale-rulebook.md": {
    id: "specdojo:stale-rulebook",
    grade: { stale: true },
  },
  "docs/ja/specdojo/samples/retry-sample.md": {
    id: "specdojo:retry-sample",
    grade: {},
    failures: 1,
  },
  "docs/ja/specdojo/samples/stuck-sample.md": { id: "specdojo:stuck-sample", failures: 3 },
  // Not enumerated, but its failures are still reported.
  "docs/ja/specdojo/recipes/retired-recipe.md": {
    id: "specdojo:retired-recipe",
    status: "deprecated",
    failures: 3,
  },
};

const DELIVERABLES: Record<string, Fixture> = {
  "../product/docs/ja/product/overview.md": { id: "test:overview", grade: { stale: true } },
  "docs/a-stuck.md": { id: "test:a-stuck", grade: {}, failures: 3 },
  "docs/b-fresh.md": { id: "test:b-fresh", grade: {} },
  "docs/c-dependent.md": {
    id: "test:c-dependent",
    grade: { sources: { "dependency:b-fresh": "0".repeat(64) } },
  },
  "docs/d-new.md": { id: "test:d-new" },
};

function write(path: string, text: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text, "utf8");
}

async function writeDocument(path: string, target: GradeTarget, fixture: Fixture): Promise<void> {
  const metadata = {
    id: fixture.id,
    type: "project",
    status: fixture.status ?? "draft",
    rulebook: fixture.rulebook ?? "none",
  };
  const content = `---\n${dump({ specdojo: metadata })}---\n\n# ${fixture.id}\n\nContent.\n`;
  write(path, content);
  if (fixture.grade) {
    await writeGradeResult(gradeResultPathForDocument({ documentPath: path, project: "test" }), {
      version: 1,
      document: fixture.id,
      path,
      target,
      rubric: fixture.grade.rubric ?? "grade-rubric-v1",
      verdict: "pass",
      score: 100,
      graded_at: "2026-12-01T00:00:00.000Z",
      graded_by: "actual-grader",
      content_hash: fixture.grade.stale ? "0".repeat(64) : gradeContentHash(content),
      ...(fixture.grade.sources ? { source_hashes: fixture.grade.sources } : {}),
      categories: {},
      viewpoints: {},
      finding_counts: { blocker: 0, major: 0, minor: 0, note: 0 },
      findings: [],
    });
  }
  for (let count = 0; count < (fixture.failures ?? 0); count += 1) {
    recordGradePipelineStage({
      target,
      project: "test",
      path,
      runId: "earlier",
      stage: 1,
      stageTotal: 1,
      maxFailures: 3,
      status: "failed",
    });
  }
}

beforeEach(async () => {
  parent = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-grade-union-")));
  root = join(parent, "app");
  writeGradeRunFixture(root);
  const configPath = join(root, ".specdojo/specdojo.config.json");
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  config.projects.test.repos = [{ name: "product", path: "../product" }];
  writeFileSync(configPath, JSON.stringify(config));
  const catalog = (basePath: string, deliverables: { local_id: string; depends_on?: string[] }[]) =>
    dump({
      version: 1,
      project_id: "test",
      base_path: basePath,
      groups: [
        {
          id: "g1",
          title: "Group",
          deliverables: deliverables.map((item) => ({
            name: item.local_id,
            kind: "work",
            path: `${item.local_id}.md`,
            ...item,
          })),
        },
      ],
    });
  write(
    "catalog/dct-project.yaml",
    catalog("docs", [
      { local_id: "a-stuck" },
      { local_id: "b-fresh" },
      { local_id: "c-dependent", depends_on: ["b-fresh"] },
      { local_id: "d-new" },
    ]),
  );
  write("catalog/dct-product.yaml", catalog("product:docs/ja/product", [{ local_id: "overview" }]));
  process.chdir(root);
  for (const [path, fixture] of Object.entries(KATA)) await writeDocument(path, "kata", fixture);
  for (const [path, fixture] of Object.entries(DELIVERABLES))
    await writeDocument(path, "deliverable", fixture);
  executePlan.mockReset();
  executePlan.mockResolvedValue({
    actor: "actual-grader",
    command: "test",
    execution: { result: "success", exitCode: 0, stdout: GRADE_RUN_MARKERS, stderr: "" },
  });
  // Deprecated kata are reported once per selection.
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  process.exitCode = undefined;
  process.chdir(originalCwd);
  rmSync(parent, { recursive: true, force: true });
});

/** Run a grade command and return its standard output lines. */
async function grade(...args: string[]): Promise<string[]> {
  const chunks: string[] = [];
  const errors: string[] = [];
  const stdout = vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    chunks.push(String(chunk));
    return true;
  });
  const stderr = vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
    errors.push(String(chunk));
    return true;
  });
  try {
    const program = new Command();
    registerGradeCommand(program, { executePlan, resolveActor: () => "actual-grader" });
    await program.parseAsync(["node", "specdojo", "grade", ...args, "--project", "test"]);
  } finally {
    stdout.mockRestore();
    stderr.mockRestore();
  }
  if (process.exitCode) {
    process.exitCode = undefined;
    throw new Error(errors.join(""));
  }
  return chunks.join("").split("\n").filter(Boolean);
}

const CONDITIONS = {
  dependency_changed: "--dependency-changed",
  rulebook_changed: "--rulebook-changed",
  unreviewed: "--unreviewed",
  changed_only: "--changed-only",
  ungraded: "--ungraded",
  incomplete: "--incomplete",
  rubric_outdated: "--rubric-outdated",
} as const;
type Condition = keyof typeof CONDITIONS;
const ALL = Object.keys(CONDITIONS) as Condition[];

type Selection = { listed: string[]; graded: string[]; exhausted: string[] };

/** What the shell script of the Job selects, with each grade command answered from a file. */
async function jobSelection(
  target: GradeTarget,
  conditions: Condition[],
  limit: number,
  kind: string,
): Promise<Selection> {
  const answers = join(parent, "answers");
  mkdirSync(answers, { recursive: true });
  const answer = (name: string, lines: string[]) =>
    writeFileSync(join(answers, name), lines.map((line) => `${line}\n`).join(""));
  answer("list-test", await grade("list", "--target", target));
  for (const flag of Object.values(CONDITIONS))
    answer(`list-${flag}`, await grade("list", "--target", target, flag));
  answer("state---exhausted", await grade("state", "--target", target, "--exhausted"));
  const stub = join(parent, "specdojo-stub.sh");
  writeFileSync(
    stub,
    `#!/bin/sh
if [ "$2" = run ]; then
  while [ "$#" -gt 0 ]; do
    [ "$1" = --path ] && printf 'selected: %s\\n' "$2"
    shift
  done
  exit 0
fi
for last; do :; done
cat "${answers}/$2-$last"
`,
  );
  chmodSync(stub, 0o755);

  const name = `job-grade-${target}`;
  const file = join(originalCwd, "tests/fixtures/project-docs/prj-0001/jobs", `${name}.yaml`);
  const { job, errors } = parseJobDefinition(load(readFileSync(file, "utf8")), `${name}.yaml`);
  if (!job) throw new Error(errors.join("\n"));
  if (job.task.mode !== "command" || !job.task.precondition)
    throw new Error(`${name} has no precondition`);
  if (job.task.command === undefined) throw new Error(`${name} has no command`);
  const defaults = Object.fromEntries(
    Object.entries(job.inputs ?? {}).map(([key, input]) => [key, input.default]),
  );
  const run = async (command: string): Promise<string[]> => {
    const rendered = renderJobTemplate(command, {
      job_id: job.id,
      job_run_id: RUN_ID,
      project_id: "test",
      specdojo: `'${stub}'`,
      scheduled_at: "2026-12-29T00:00:00.000Z",
      inputs: {
        ...defaults,
        by: "actual-grader",
        limit,
        ...(target === "kata" ? { kind } : {}),
        ...Object.fromEntries(conditions.map((condition) => [condition, true])),
      },
      checkpoint: {},
    }).replace("npm run build", "true");
    const result = await executeJobCommand(rendered, root);
    if (result.exitCode !== 0) throw new Error(result.stderr);
    return result.stdout.split("\n").filter(Boolean);
  };
  const listed = await run(job.task.precondition.command);
  const output = await run(job.task.command);
  return { listed, ...splitRunOutput(output, /^selected: (.+)$/) };
}

function splitRunOutput(output: string[], graded: RegExp): Omit<Selection, "listed"> {
  const matches = (pattern: RegExp) =>
    output.flatMap((line) => {
      const match = pattern.exec(line);
      return match ? [match[1]!] : [];
    });
  return { graded: matches(graded), exhausted: matches(/^retry exhausted: (.+)$/) };
}

async function optionSelection(
  target: GradeTarget,
  conditions: Condition[],
  limit: number,
  kind: string,
): Promise<Selection> {
  const args = [
    ...["--target", target, "--any", "--limit", String(limit)],
    ...(target === "kata" ? ["--kind", kind] : []),
    ...conditions.map((condition) => CONDITIONS[condition]),
    ...(conditions.includes("incomplete") ? ["--exhausted"] : []),
  ];
  const listed = await grade("list", ...args);
  const output = await grade("run", ...args, "--run-id", RUN_ID, "--dry-run");
  return { listed, ...splitRunOutput(output, /^\[dry-run\] (\S+) actor=/) };
}

describe("grade list and grade run with --any", () => {
  it.each<[GradeTarget, Condition[], number, string]>([
    ["kata", ALL, 0, "all"],
    ["kata", ALL, 2, "all"],
    ["kata", ALL, 6, "all"],
    ["kata", ALL, 15, "all"],
    ["kata", ALL, 2, "rulebook"],
    ["kata", ["changed_only", "rubric_outdated"], 0, "all"],
    ["kata", ["rulebook_changed"], 0, "all"],
    ["kata", ["incomplete"], 0, "all"],
    ["kata", [], 0, "all"],
    ["kata", [], 3, "rulebook"],
    ["deliverable", ALL, 0, ""],
    ["deliverable", ALL, 2, ""],
    ["deliverable", ["dependency_changed", "ungraded"], 1, ""],
    ["deliverable", [], 0, ""],
  ])("selects the same as the Job script: %s %j limit=%i kind=%s", async (...input) => {
    const expected = await jobSelection(...input);

    expect(expected.listed.length).toBeGreaterThan(0);
    expect(await optionSelection(...input)).toEqual(expected);
  });

  it("counts documents at the failure limit toward the limit without grading them", async () => {
    expect(await optionSelection("deliverable", ALL, 2, "")).toEqual({
      listed: ["../product/docs/ja/product/overview.md", "docs/a-stuck.md"],
      graded: ["../product/docs/ja/product/overview.md"],
      exhausted: ["docs/a-stuck.md"],
    });
  });

  it("keeps the selection and the report when the same run id resumes", async () => {
    const args = ["run", "--target", "deliverable", "--any", "--incomplete", "--exhausted"];
    const run = () => grade(...args, "--run-id", RUN_ID, "--in-place");
    const expected = [
      "retry exhausted: docs/a-stuck.md",
      `grade run: no documents to grade run_id=${RUN_ID}`,
    ];

    expect(await run()).toEqual(expected);
    // Neither a new failure nor a removed one changes the run that already selected.
    await writeDocument("docs/d-new.md", "deliverable", { id: "test:d-new", failures: 1 });
    rmSync(join(root, "execution/grade/pipeline"), { recursive: true });
    expect(await run()).toEqual(expected);
    expect(executePlan).not.toHaveBeenCalled();
  });

  it("limits both commands to the same documents without --any", async () => {
    const args = ["--target", "deliverable", "--limit", "1"];
    const listed = await grade("list", ...args);
    const output = await grade("run", ...args, "--run-id", RUN_ID, "--dry-run");

    expect(listed).toHaveLength(1);
    expect(splitRunOutput(output, /^\[dry-run\] (\S+) actor=/).graded).toEqual(listed);
  });

  it("keeps the range of --path and --doc-type for the documents at the failure limit", async () => {
    const select = (...args: string[]) =>
      grade("list", "--target", "deliverable", "--any", "--ungraded", "--exhausted", ...args);

    expect(await select("--path", "docs/d-new.md")).toEqual(["docs/d-new.md"]);
    expect(await select("--doc-type", "guide")).toEqual([]);
  });

  it.each<[string[], string]>([
    [["--exhausted"], "--exhausted requires --any"],
    [["--any", "--exhausted", "--kata", "fresh"], "--exhausted cannot be combined with --kata"],
    [["--any", "--verdict", "pass"], "--any cannot be combined with --verdict"],
    [["--limit", "1", "--kata", "fresh"], "--limit cannot be combined with --kata"],
    [["--ungraded", "--rubric-outdated"], "--ungraded cannot be combined with --rubric-outdated"],
  ])("rejects %j", async (args, message) => {
    await expect(grade("list", "--target", "kata", ...args)).rejects.toThrow(message);
  });
});
