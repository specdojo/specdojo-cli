import { Command } from "commander";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerExecCommands } from "../../../src/exec/commands.js";
import { markPlannedRun } from "../../../src/exec/planned-run.js";
import { scaffoldResult } from "../../../src/exec/results.js";
import { missingRunRecords, validateRunRecordLayout } from "../../../src/exec/validate-records.js";
import { runRecordPaths } from "../../../src/shared/run-records.js";

// PJR-V67A: `exec plan` だけの run は記録の欠けにせず、実行を始めた後の欠けは今までどおり知らせる。

const PLAN = "---\nspecdojo:\n  type: exec-plan\n  task_id: PJR-PLAN\n---\n\n# Plan\n";
const envKeys = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"];
const packageRoot = process.cwd();
const originalExitCode = process.exitCode;
let root: string;
let executionPath: string;

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

const check = () =>
  validateRunRecordLayout({ repoRoot: root, executionPath }).map((issue) =>
    issue.path.split("/").at(-1),
  );

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-planned-run-")));
  executionPath = join(root, "execution");
  for (const key of envKeys) vi.stubEnv(key, undefined);
});

afterEach(() => {
  process.chdir(packageRoot);
  process.exitCode = originalExitCode;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

describe("a run that has only a plan", () => {
  it("is accepted with the mark of exec plan, for every caller of the check", () => {
    const run = runRecordPaths(executionPath, "register", "PJR-PLAN", "run-1");
    write(run.plan, PLAN);
    expect(check()).toEqual(["evidence.json", "result.md"]);

    markPlannedRun(run.plan);
    markPlannedRun(run.plan);

    expect(readFileSync(run.plan, "utf8").match(/^ {2}run_state: not_started$/gm)).toHaveLength(1);
    expect(check()).toEqual([]);
    expect(missingRunRecords(executionPath, run.directory)).toEqual([]);
  });

  it.each(["pipeline-state.json", "executor.log"])(
    "is reported when %s shows that a run started",
    (name) => {
      const run = runRecordPaths(executionPath, "register", "PJR-PLAN", "run-1");
      write(run.plan, PLAN);
      markPlannedRun(run.plan);
      write(join(run.directory, name), "{}");

      expect(check()).toEqual(["evidence.json", "result.md"]);
    },
  );

  it("is reported when the run started from the plan and then lost its result", async () => {
    const run = runRecordPaths(executionPath, "register", "PJR-PLAN", "run-1");
    write(run.plan, PLAN);
    markPlannedRun(run.plan);
    process.chdir(root);
    const { resultPath } = await scaffoldResult({
      executionPath,
      taskId: "PJR-PLAN",
      mode: "edit",
      projectId: "test",
      origin: "register",
      planRef: "runs/register/PJR-PLAN/run-1/plan.md",
      agent: "worker",
      startedAt: "2026-12-26T00:00:00Z",
    });

    expect(resultPath).toBe(run.result);
    expect(readFileSync(run.plan, "utf8")).toBe(PLAN);
    rmSync(resultPath);
    expect(check()).toEqual(["evidence.json", "result.md"]);
  });

  it("does not get the mark outside run records or next to other records", () => {
    const outside = join(root, "my-plan.md");
    write(outside, PLAN);
    markPlannedRun(outside);
    expect(readFileSync(outside, "utf8")).toBe(PLAN);

    const run = runRecordPaths(executionPath, "register", "PJR-PLAN", "run-1");
    write(run.plan, PLAN);
    write(run.result, "# Result\n");
    markPlannedRun(run.plan);
    expect(readFileSync(run.plan, "utf8")).toBe(PLAN);
  });
});

it.each([{ flags: [] }, { flags: ["--records-only"] }])(
  "exec validate $flags reports nothing after exec plan",
  async ({ flags }) => {
    write(
      join(root, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: "test",
        projects: {
          test: {
            schedule_path: "schedule",
            execution_path: "execution",
            catalog_path: "catalog",
          },
        },
      }),
    );
    mkdirSync(join(root, "schedule"));
    write(
      join(root, "catalog/dct-test.yaml"),
      [
        "id: test:dct",
        "type: project",
        "status: draft",
        "project_id: test",
        "domain: test",
        "base_path: /docs/test",
        "groups:",
        "  - deliverables:",
        "      - local_id: overview",
        "        name: Overview",
        "        kind: work",
        "        overview: Test overview",
        "        path: overview.md",
        "        done_criteria:",
        "          - text: The purpose is clear",
        "            roles: [QE]",
        "            viewpoint: vp-qe-done-criteria",
        "",
      ].join("\n"),
    );
    process.chdir(root);
    let output = "";
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      output += String(chunk);
      return true;
    });
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
      output += String(chunk);
      return true;
    });
    const exec = async (...args: string[]) => {
      const program = new Command();
      registerExecCommands(program);
      await program.parseAsync(["node", "specdojo", "exec", ...args]);
    };

    await exec("plan", "--deliverable", "overview");
    expect(output).toContain("Generated: ");
    const item = join(executionPath, "runs/schedule");
    expect(existsSync(item) && readdirSync(item)).toHaveLength(1);
    output = "";
    await exec("validate", ...flags);

    expect(output).not.toContain("[missing]");
    expect(process.exitCode).toBe(0);
  },
);
