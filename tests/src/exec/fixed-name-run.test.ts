import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { assertClaimRecordPathBudget, type LoadedExecState } from "../../../src/exec/core.js";
import { RUN_RECORD_PATH_BUDGET } from "../../../src/exec/record-path-budget.js";
import { resetResultForClaim, scaffoldResult } from "../../../src/exec/results.js";
import {
  FIXED_RUN_DIRECTORY,
  findRunRecord,
  recordStem,
  resolveRunRecordRef,
  taskRecordPaths,
} from "../../../src/shared/run-records.js";

// The task whose human result stopped the push at 161 characters (PJR-XSZY).
const LONG_TASK = "T-KATA-WAVE-3-trc-requirements-to-tests-sample-140";
const EXECUTION = "docs/ja/projects/prj-0001/execution";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "specdojo-fixed-name-run-"));
  roots.push(root);
  const executionPath = join(root, EXECUTION);
  const schedulePath = join(root, "schedule");
  mkdirSync(schedulePath, { recursive: true });
  return { root, executionPath, schedulePath };
}

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

const emptyState = { schedule: { nodes: new Map() } } as unknown as LoadedExecState;

async function claimHuman(executionPath: string, taskId: string, startedAt: string) {
  const result = await scaffoldResult({
    executionPath,
    taskId,
    mode: "edit",
    projectId: "prj-0001",
    agent: "indie",
    startedAt,
    execution: "human",
  });
  if (!result.created) await resetResultForClaim(result.resultPath, "indie", startedAt, "human");
  return result;
}

describe("fixed-name run directory (PJR-XSZY)", () => {
  it("keeps the claim record of a long task ID within the path budget", async () => {
    const f = fixture();

    const { resultPath } = await claimHuman(f.executionPath, LONG_TASK, "2026-12-13T00:00:00Z");

    const repoPath = relative(f.root, resultPath).replaceAll("\\", "/");
    expect(repoPath).toBe(
      `${EXECUTION}/runs/schedule/${LONG_TASK}/${FIXED_RUN_DIRECTORY}/result.md`,
    );
    expect(repoPath.length).toBeLessThanOrEqual(RUN_RECORD_PATH_BUDGET);
    expect(`${EXECUTION}/runs/schedule/${LONG_TASK}/${LONG_TASK}/result.md`.length).toBeGreaterThan(
      RUN_RECORD_PATH_BUDGET,
    );
  });

  it("reuses the same result when the task is claimed again", async () => {
    const f = fixture();
    const first = await claimHuman(f.executionPath, LONG_TASK, "2026-12-13T00:00:00Z");

    const again = await claimHuman(f.executionPath, LONG_TASK, "2026-12-14T00:00:00Z");

    expect(first.created).toBe(true);
    expect(again.created).toBe(false);
    expect(again.resultPath).toBe(first.resultPath);
    expect(readFileSync(again.resultPath, "utf8")).toContain("2026-12-14T00:00:00");
  });

  it("keeps the document IDs and stems of different tasks apart", async () => {
    const f = fixture();
    const tasks = [LONG_TASK, "T-KATA-WAVE-3-trc-requirements-to-tests-sample-150", "PJR-AB12"];

    const results = await Promise.all(
      tasks.map((task) => claimHuman(f.executionPath, task, "2026-12-13T00:00:00Z")),
    );

    const ids = results.map(
      ({ resultPath }) => readFileSync(resultPath, "utf8").match(/^ {2}id: (.+)$/m)?.[1],
    );
    expect(ids).toEqual(tasks.map((task) => `prj-0001:xer-${task.toLowerCase()}`));
    expect(results.map(({ resultPath }) => recordStem(resultPath))).toEqual(tasks);
    for (const task of tasks) {
      const records = taskRecordPaths(f.executionPath, task);
      expect(taskRecordPaths(f.executionPath, task, recordStem(records.result)).result).toBe(
        records.result,
      );
    }
  });

  it("reads the new and the old <item>/<item>/ layout by task_id", () => {
    const f = fixture();
    const item = join(f.executionPath, "runs", "schedule");
    const newer = join(item, "T-NEW-doc-140", FIXED_RUN_DIRECTORY, "result.md");
    const older = join(item, "T-OLD-doc-140", "T-OLD-doc-140", "result.md");
    write(newer, "---\nspecdojo:\n  task_id: T-NEW-doc-140\n---\n");
    write(older, "---\nspecdojo:\n  task_id: T-OLD-doc-140\n---\n");

    expect(findRunRecord(f.executionPath, "result", "T-NEW-doc-140")).toBe(newer);
    expect(findRunRecord(f.executionPath, "result", "T-OLD-doc-140")).toBe(older);
    // An existing old directory stays the fixed-name run until it is moved.
    expect(taskRecordPaths(f.executionPath, "T-OLD-doc-140").result).toBe(older);
    expect(recordStem(older)).toBe("T-OLD-doc-140");
    expect(resolveRunRecordRef(join(item, "T-NEW-doc-140", "T-NEW-doc-140", "result.md"))).toBe(
      newer,
    );
  });
});

describe("assertClaimRecordPathBudget (PJR-XSZY)", () => {
  it("accepts a long task ID that fits in the fixed-name run", () => {
    const f = fixture();

    expect(() =>
      assertClaimRecordPathBudget({
        schedulePath: f.schedulePath,
        executionPath: f.executionPath,
        state: emptyState,
        taskId: LONG_TASK,
        repoRoot: f.root,
      }),
    ).not.toThrow();
  });

  it("stops a claim whose record path exceeds the budget without writing it", () => {
    const f = fixture();
    const taskId = `T-${"x".repeat(100)}-140`;

    expect(() =>
      assertClaimRecordPathBudget({
        schedulePath: f.schedulePath,
        executionPath: f.executionPath,
        state: emptyState,
        taskId,
        repoRoot: f.root,
      }),
    ).toThrow(/claim record path is \d+ characters; maximum is 160/);
    expect(existsSync(join(f.executionPath, "runs"))).toBe(false);
  });
});
