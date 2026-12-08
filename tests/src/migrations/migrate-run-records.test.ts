import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { planRecordMigration } from "../../../src/migrations/migrate-run-records.js";
import * as worktrees from "../../../src/exec/worktree.js";

const roots: string[] = [];
function fixture() {
  const root = mkdtempSync(join(tmpdir(), "migration-plan-"));
  roots.push(root);
  vi.spyOn(worktrees, "listRegisteredWorktrees").mockReturnValue([]);
  const execution = join(root, "execution");
  const write = (path: string, content: string) => {
    mkdirSync(dirname(join(execution, path)), { recursive: true });
    writeFileSync(join(execution, path), content);
  };
  return { root, execution, write };
}
afterEach(() => {
  vi.restoreAllMocks();
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("migration planning", () => {
  it.each([
    ["PJR-AB12", "pjr-ab12-20260901T120000Z-a1", "register/PJR-AB12/20260901T120000Z-a1"],
    [
      "prj-0002:PJR-AB12-post-review",
      "pjr-ab12-20260901T120000123Z-a1-2",
      "register/PJR-AB12/20260901T120000123Z-a1-2",
    ],
    ["T-TEST", "T-TEST-20260901T120000Z-a1", "schedule/T-TEST/20260901T120000Z-a1"],
    [
      "JBR-example-review",
      "JBR-example-20260901T120000Z-a1",
      "job/JBR-example/20260901T120000Z-a1",
    ],
  ])("uses the shared short path policy for %s", (task, run, next) => {
    const f = fixture();
    f.write(
      `exec/results/${run}-result.md`,
      `---\nspecdojo:\n  task_id: ${task}\n  execution: human\n---\n`,
    );
    const plan = planRecordMigration(f.root, f.execution);
    expect(plan.missing).toEqual([]);
    expect(plan.moves[0].to).toBe(`execution/runs/${next}/result.md`);
  });

  it("lists all records whose identities cannot be resolved with reasons", () => {
    const f = fixture();
    f.write("exec/plans/unknown.md", "unknown");
    f.write("exec/results/no-task-result.md", "---\nspecdojo:\n  id: test\n---\n");
    f.write("exec/evidence/T-TEST/run-1/evidence.json", "{");
    f.write(
      "exec/results/valid-result.md",
      "---\nspecdojo:\n  task_id: T-TEST\n  execution: human\n---\n",
    );
    const plan = planRecordMigration(f.root, f.execution);
    expect(plan.skipped).toHaveLength(3);
    expect(plan.skipped.every(({ path, reason }) => path && reason)).toBe(true);
    expect(plan.moves).toHaveLength(1);
  });

  it("places shared records with the latest explicitly referenced checkpoint", () => {
    const f = fixture();
    f.write("exec/plans/shared-plan.md", "---\nspecdojo:\n  task_id: PJR-AB12\n---\n");
    f.write("exec/results/shared-result.md", "---\nspecdojo:\n  task_id: PJR-AB12\n---\n");
    for (const [run, updated] of [
      ["run-z", "2026-01-01"],
      ["run-a", "2026-02-01"],
    ]) {
      f.write(
        `exec/evidence/PJR-AB12/${run}/pipeline-state.json`,
        JSON.stringify({
          task_id: "PJR-AB12",
          run_id: run,
          updated_at: updated,
          artifacts: { plan_ref: "execution/exec/plans/shared-plan.md" },
        }),
      );
    }
    const moves = planRecordMigration(f.root, f.execution).moves;
    expect(moves.find(({ from }) => from.endsWith("shared-plan.md"))?.to).toBe(
      "execution/runs/register/PJR-AB12/run-a/plan.md",
    );
    expect(moves.filter(({ to }) => to.endsWith("pipeline-state.json"))).toHaveLength(2);
  });

  it("does not guess which of multiple independent pairs belongs to evidence", () => {
    const f = fixture();
    for (const run of ["first", "second"]) {
      f.write(`exec/plans/${run}-plan.md`, "---\nspecdojo:\n  task_id: PJR-AB12\n---\n");
      f.write(`exec/results/${run}-result.md`, "---\nspecdojo:\n  task_id: PJR-AB12\n---\n");
    }
    f.write("exec/evidence/PJR-AB12/run-1/executor.log", "log");
    const moves = planRecordMigration(f.root, f.execution).moves;
    expect(moves.filter(({ to }) => to.endsWith("result.md")).map(({ to }) => to)).toEqual([
      "execution/runs/register/PJR-AB12/first/result.md",
      "execution/runs/register/PJR-AB12/second/result.md",
    ]);
  });

  it("excludes incomplete pairs and their evidence from moves and updates, reporting files and reason", () => {
    const f = fixture();
    const missingPlanStem = "pjr-g4qn-20261011T082829Z-0c63";
    f.write(
      `exec/results/${missingPlanStem}-result.md`,
      `---\nspecdojo:\n  task_id: PJR-G4QN\n  plan_ref: exec/plans/${missingPlanStem}-plan.md\n---\n`,
    );
    f.write(
      `exec/evidence/PJR-G4QN/${missingPlanStem}/evidence.json`,
      JSON.stringify({
        task_id: "PJR-G4QN",
        run_id: missingPlanStem,
        log_refs: [{ path: `execution/exec/evidence/PJR-G4QN/${missingPlanStem}/executor.log` }],
      }),
    );
    f.write(`exec/plans/only-plan-plan.md`, "---\nspecdojo:\n  task_id: T-ONLY\n---\n");
    f.write(
      "jobs/runs/ref.json",
      JSON.stringify({ result_ref: `exec/results/${missingPlanStem}-result.md` }),
    );
    const plan = planRecordMigration(f.root, f.execution);
    expect(plan.moves).toEqual([]);
    expect(plan.updates).toEqual([]);
    expect(plan.skipped).toEqual([]);
    expect(plan.missing).toEqual([
      {
        stem: "only-plan",
        missing: "result",
        files: ["execution/exec/plans/only-plan-plan.md"],
        reason: expect.stringContaining("result"),
      },
      {
        stem: missingPlanStem,
        missing: "plan",
        files: [
          `execution/exec/evidence/PJR-G4QN/${missingPlanStem}/evidence.json`,
          `execution/exec/results/${missingPlanStem}-result.md`,
        ],
        reason: expect.stringContaining("plan"),
      },
    ]);
  });
});
