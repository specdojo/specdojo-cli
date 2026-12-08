import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyRecordMigration,
  planRecordMigration,
} from "../../../src/migrations/migrate-run-records.js";
import {
  planConventionsFiles,
  readPlanFile,
  storePlanConventions,
} from "../../../src/shared/plan-conventions.js";
import { gitEnvironment } from "../../../src/shared/git.js";
import * as worktrees from "../../../src/exec/worktree.js";
import { collectExecRecords } from "../../../src/dashboard/exec-records.js";
import { validateRunRecordLayout } from "../../../src/exec/validate-records.js";
import { recordPathForRead } from "../../../src/shared/run-records.js";

const migrationEntry = fileURLToPath(
  new URL("../../../src/migrations/migrate-run-records.ts", import.meta.url),
);
const cliEntry = fileURLToPath(new URL("../../../src/specdojo.ts", import.meta.url));
const tsx = import.meta.resolve("tsx");

const roots: string[] = [];
function fixture() {
  const root = mkdtempSync(join(tmpdir(), "specdojo-migration-"));
  roots.push(root);
  const write = (path: string, content: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  };
  const git = (...args: string[]) => {
    const result = spawnSync("git", args, {
      cwd: root,
      encoding: "utf8",
      env: gitEnvironment(),
      maxBuffer: 256 * 1024 * 1024,
    });
    if (result.status !== 0) throw new Error(result.stderr);
    return result.stdout;
  };
  git("init", "-q");
  return { root, execution: join(root, "execution"), write, git };
}
afterEach(() => {
  vi.restoreAllMocks();
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("legacy record migration", () => {
  it.each(["other-project", "target-project"])(
    "finishes dry-run with over 1 MiB of tracked paths in %s",
    (scope) => {
      const f = fixture();
      const base = "docs/ja/projects/prj-0002";
      const execution = `${base}/execution`;
      const run = "pjr-ab12-20260901T120000Z-a1";
      const oldPlan = `${execution}/exec/plans/${run}-plan.md`;
      const oldResult = `${execution}/exec/results/${run}-result.md`;
      f.write(
        ".specdojo/specdojo.config.json",
        JSON.stringify({
          version: 1,
          current_project: "prj-0002",
          projects: { "prj-0002": { base_path: base } },
        }),
      );
      for (const path of [oldPlan, oldResult])
        f.write(path, "---\nspecdojo:\n  task_id: PJR-AB12\n---\n");
      f.git("add", ".");

      // Populate a real Git index without creating thousands of unrelated worktree files.
      // The target-project case also exceeds the buffer after scoping ls-files to exec/.
      const blob = f.git("hash-object", "-w", oldPlan).trim();
      const directory =
        scope === "target-project"
          ? `${execution}/exec/evidence/PJR-HUGE/run-large`
          : "docs/ja/projects/prj-0001/execution/runs/register/PJR-HUGE/run-large";
      const paths = Array.from(
        { length: 6000 },
        (_, i) => `${directory}/${String(i).padStart(5, "0")}-${"x".repeat(150)}.log`,
      );
      expect(Buffer.byteLength(paths.join("\0"))).toBeGreaterThan(1024 * 1024);
      const indexed = spawnSync("git", ["update-index", "--index-info"], {
        cwd: f.root,
        env: gitEnvironment(),
        encoding: "utf8",
        input: paths.map((path) => `100644 ${blob}\t${path}\n`).join(""),
      });
      expect(indexed.status, indexed.stderr).toBe(0);
      expect(Buffer.byteLength(f.git("ls-files", "-z"))).toBeGreaterThan(1024 * 1024);
      const before = readFileSync(join(f.root, ".git/index"));
      const dry = spawnSync(
        process.execPath,
        ["--import", tsx, migrationEntry, "--project", "prj-0002", "--dry-run"],
        { cwd: f.root, env: gitEnvironment(), encoding: "utf8" },
      );
      expect(dry.status, dry.stderr).toBe(0);
      expect(JSON.parse(dry.stdout).moves).toEqual([
        {
          from: oldPlan,
          to: `${execution}/runs/register/PJR-AB12/20260901T120000Z-a1/plan.md`,
        },
        {
          from: oldResult,
          to: `${execution}/runs/register/PJR-AB12/20260901T120000Z-a1/result.md`,
        },
      ]);
      expect(JSON.parse(dry.stdout).skipped).toEqual([]);
      expect(readFileSync(join(f.root, ".git/index"))).toEqual(before);
      expect(existsSync(join(f.root, oldPlan))).toBe(true);
      expect(existsSync(join(f.root, oldResult))).toBe(true);
      expect(existsSync(join(f.root, execution, "runs"))).toBe(false);
    },
  );

  it("runs independently with project paths, dry-run, git mv, ordinary readers and layout validation", () => {
    const f = fixture();
    const base = "docs/ja/projects/prj-0002";
    const execution = `${base}/execution`;
    const run = "pjr-ab12-20260901T120000Z-a1";
    const oldPlan = `${execution}/exec/plans/${run}-plan.md`;
    const oldResult = `${execution}/exec/results/${run}-result.md`;
    const oldEvidence = `${execution}/exec/evidence/PJR-AB12/${run}`;
    const next = `${execution}/runs/register/PJR-AB12/20260901T120000Z-a1`;
    f.write(
      ".specdojo/specdojo.config.json",
      JSON.stringify({
        version: 1,
        current_project: "other",
        projects: { other: { base_path: "other" }, "prj-0002": { base_path: base } },
      }),
    );
    f.write(oldPlan, "---\nspecdojo:\n  task_id: PJR-AB12\n---\nplan body\n");
    f.write(
      oldResult,
      `---\nspecdojo:\n  task_id: PJR-AB12\n  status: done\n  plan_ref: exec/plans/${run}-plan.md\n---\nresult body\n`,
    );
    for (const checkpoint of [run, "pjr-ab12-20260831T120000Z-a1"]) {
      const directory = `${execution}/exec/evidence/PJR-AB12/${checkpoint}`;
      f.write(
        `${directory}/pipeline-state.json`,
        JSON.stringify({
          task_id: "PJR-AB12",
          run_id: checkpoint,
          updated_at: checkpoint,
          artifacts: { plan_ref: oldPlan, result_ref: oldResult },
        }),
      );
      f.write(
        `${directory}/evidence.json`,
        JSON.stringify({
          task_id: "PJR-AB12",
          run_id: checkpoint,
          log_refs: [{ path: `${directory}/executor.log` }],
        }),
      );
      f.write(`${directory}/executor.log`, "original log\n");
    }
    f.write(
      `${execution}/exec/results/human-result.md`,
      "---\nspecdojo:\n  task_id: PJR-CD34\n  execution: human\n---\nhuman result\n",
    );
    f.git("add", ".");
    const launch = (entry: string, args: string[]) =>
      spawnSync(process.execPath, ["--import", tsx, entry, ...args], {
        cwd: f.root,
        env: gitEnvironment(),
        encoding: "utf8",
      });
    const before = f.git("ls-files", "--stage");
    const other = launch(migrationEntry, ["--dry-run"]);
    expect(other.status, other.stderr).toBe(0);
    expect(JSON.parse(other.stdout).moves).toEqual([]);
    const dry = launch(migrationEntry, ["--project", "prj-0002", "--dry-run"]);
    expect(dry.status, dry.stderr).toBe(0);
    expect(JSON.parse(dry.stdout).moves).toHaveLength(9);
    expect(f.git("ls-files", "--stage")).toBe(before);
    expect(existsSync(join(f.root, next))).toBe(false);
    const applied = launch(migrationEntry, ["--project", "prj-0002"]);
    expect(applied.status, applied.stderr).toBe(0);
    expect(f.git("ls-files")).toContain(`${next}/plan.md`);
    const unstaged = f
      .git("status", "--porcelain")
      .split("\n")
      .filter((line) => line.length > 0 && line[1] !== " ");
    expect(unstaged).toEqual([]);
    expect(readFileSync(join(f.root, next, "result.md"), "utf8")).toContain(
      `plan_ref: runs/register/PJR-AB12/20260901T120000Z-a1/plan.md`,
    );
    expect(readFileSync(join(f.root, next, "executor.log"), "utf8")).toBe("original log\n");
    expect(existsSync(join(f.root, oldEvidence, "evidence.json"))).toBe(false);
    expect(recordPathForRead(join(f.root, execution), "result", "PJR-AB12")).toBe(
      join(f.root, next, "result.md"),
    );
    expect(
      collectExecRecords(join(f.root, execution, "exec"))
        .map(({ taskId }) => taskId)
        .sort(),
    ).toEqual(["PJR-AB12", "PJR-CD34"]);
    expect(
      validateRunRecordLayout({ repoRoot: f.root, executionPath: join(f.root, execution) }),
    ).toEqual([]);
    const validation = launch(cliEntry, [
      "exec",
      "validate",
      "--project",
      "prj-0002",
      "--records-only",
    ]);
    expect(validation.status, validation.stdout + validation.stderr).toBe(0);
    const again = launch(migrationEntry, ["--project", "prj-0002", "--dry-run"]);
    expect(again.status, again.stderr).toBe(0);
    expect(JSON.parse(again.stdout).moves).toEqual([]);
    const help = launch(migrationEntry, ["--help"]);
    expect(help.status).toBe(0);
    expect(help.stdout).toContain("--dry-run");
    expect(launch(migrationEntry, ["--project", "unknown"]).status).toBe(1);
  });

  it("checks the complete batch before moving when the Git index is locked", () => {
    const f = fixture();
    for (const task of ["T-FIRST", "T-SECOND"]) {
      f.write(`execution/exec/plans/${task}-plan.md`, `---\nspecdojo:\n  task_id: ${task}\n---\n`);
      f.write(
        `execution/exec/results/${task}-result.md`,
        `---\nspecdojo:\n  task_id: ${task}\n---\n`,
      );
    }
    f.git("add", ".");
    const plan = planRecordMigration(f.root, f.execution);
    const before = f.git("ls-files", "--stage");
    f.write(".git/index.lock", "another operation");
    expect(() => applyRecordMigration(f.root, plan)).toThrow("Git index is not writable");
    expect(f.git("ls-files", "--stage")).toBe(before);
    expect(readFileSync(join(f.root, ".git/index.lock"), "utf8")).toBe("another operation");
    expect(existsSync(join(f.execution, "runs"))).toBe(false);
    for (const move of plan.moves) expect(existsSync(join(f.root, move.from))).toBe(true);
  });

  it("leaves missing pairs in legacy paths with identical dry-run/apply output and passes records-only validation", () => {
    const f = fixture();
    const base = "docs/ja/projects/prj-0002";
    const execution = `${base}/execution`;
    const completeRun = "pjr-ab12-20261011T080000Z-aaaa";
    const completePlan = `${execution}/exec/plans/${completeRun}-plan.md`;
    const completeResult = `${execution}/exec/results/${completeRun}-result.md`;
    const completeEvidence = `${execution}/exec/evidence/PJR-AB12/${completeRun}/evidence.json`;
    const missingOnlyRun = "pjr-g4qn-20261011T082829Z-0c63";
    const missingOnlyResult = `${execution}/exec/results/${missingOnlyRun}-result.md`;
    const missingWithEvRun = "pjr-h5ro-20261011T090000Z-1111";
    const missingWithEvResult = `${execution}/exec/results/${missingWithEvRun}-result.md`;
    const missingWithEvFile = `${execution}/exec/evidence/PJR-H5RO/${missingWithEvRun}/evidence.json`;
    const missingJobRef = `${execution}/jobs/runs/missing-ref.json`;

    f.write(
      ".specdojo/specdojo.config.json",
      JSON.stringify({
        version: 1,
        current_project: "prj-0002",
        projects: { "prj-0002": { base_path: base } },
      }),
    );
    f.write(completePlan, "---\nspecdojo:\n  task_id: PJR-AB12\n---\ncomplete plan\n");
    f.write(
      completeResult,
      `---\nspecdojo:\n  task_id: PJR-AB12\n  plan_ref: exec/plans/${completeRun}-plan.md\n---\ncomplete result\n`,
    );
    f.write(completeEvidence, JSON.stringify({ task_id: "PJR-AB12", run_id: completeRun }));
    f.write(
      missingOnlyResult,
      `---\nspecdojo:\n  task_id: PJR-G4QN\n  plan_ref: exec/plans/${missingOnlyRun}-plan.md\n---\noriginal result\n`,
    );
    f.write(
      missingWithEvResult,
      "---\nspecdojo:\n  task_id: PJR-H5RO\n---\nresult with evidence\n",
    );
    f.write(missingWithEvFile, JSON.stringify({ task_id: "PJR-H5RO", run_id: missingWithEvRun }));
    f.write(
      missingJobRef,
      JSON.stringify({ result_ref: `exec/results/${missingOnlyRun}-result.md` }),
    );
    f.git("add", ".");

    const launch = (entry: string, args: string[]) =>
      spawnSync(process.execPath, ["--import", tsx, entry, ...args], {
        cwd: f.root,
        env: gitEnvironment(),
        encoding: "utf8",
      });
    const dry = launch(migrationEntry, ["--project", "prj-0002", "--dry-run"]);
    expect(dry.status, dry.stderr).toBe(0);
    const dryReport = JSON.parse(dry.stdout);
    const applied = launch(migrationEntry, ["--project", "prj-0002"]);
    expect(applied.status, applied.stderr).toBe(0);
    const appliedReport = JSON.parse(applied.stdout);

    expect(appliedReport).toEqual(dryReport);
    expect(appliedReport.moves).toHaveLength(3);
    expect(appliedReport.moves.map(({ from }: { from: string }) => from)).toEqual(
      [completeEvidence, completePlan, completeResult].sort(),
    );
    expect(appliedReport.updates).toEqual([
      `${execution}/runs/register/PJR-AB12/20261011T080000Z-aaaa/result.md`,
    ]);
    expect(appliedReport.skipped).toEqual([]);
    expect(appliedReport.missing).toEqual([
      {
        stem: missingOnlyRun,
        missing: "plan",
        files: [missingOnlyResult],
        reason: expect.stringContaining("plan"),
      },
      {
        stem: missingWithEvRun,
        missing: "plan",
        files: [missingWithEvFile, missingWithEvResult].sort(),
        reason: expect.stringContaining("plan"),
      },
    ]);

    expect(existsSync(join(f.root, missingOnlyResult))).toBe(true);
    expect(readFileSync(join(f.root, missingOnlyResult), "utf8")).toContain(
      `plan_ref: exec/plans/${missingOnlyRun}-plan.md`,
    );
    expect(existsSync(join(f.root, missingWithEvResult))).toBe(true);
    expect(existsSync(join(f.root, missingWithEvFile))).toBe(true);
    expect(existsSync(join(f.root, execution, "runs/register/PJR-G4QN"))).toBe(false);
    expect(existsSync(join(f.root, execution, "runs/register/PJR-H5RO"))).toBe(false);
    expect(JSON.parse(readFileSync(join(f.root, missingJobRef), "utf8")).result_ref).toBe(
      `exec/results/${missingOnlyRun}-result.md`,
    );
    expect(
      validateRunRecordLayout({ repoRoot: f.root, executionPath: join(f.root, execution) }),
    ).toEqual([]);
    const validation = launch(cliEntry, [
      "exec",
      "validate",
      "--project",
      "prj-0002",
      "--records-only",
    ]);
    expect(validation.status, validation.stdout + validation.stderr).toBe(0);

    const again = launch(migrationEntry, ["--project", "prj-0002", "--dry-run"]);
    expect(again.status, again.stderr).toBe(0);
    expect(JSON.parse(again.stdout)).toEqual({
      moves: [],
      updates: [],
      missing: appliedReport.missing,
      skipped: [],
    });
  });

  it("refuses a tracked destination deleted from the worktree before moving", () => {
    const f = fixture();
    const source = "execution/exec/plans/T-TEST-plan.md";
    f.write(source, "---\nspecdojo:\n  task_id: T-TEST\n---\n");
    f.write("execution/exec/results/T-TEST-result.md", "---\nspecdojo:\n  task_id: T-TEST\n---\n");
    const plan = planRecordMigration(f.root, f.execution);
    f.write(plan.moves[0].to, "tracked destination");
    f.git("add", ".");
    rmSync(join(f.root, "execution/runs"), { recursive: true });
    expect(() => applyRecordMigration(f.root, plan)).toThrow("destination already exists");
    expect(existsSync(join(f.root, source))).toBe(true);
  });

  it.skipIf(process.platform === "win32" || process.getuid?.() === 0)(
    "refuses a read-only Git index before any move",
    () => {
      const f = fixture();
      f.write("execution/exec/plans/T-TEST-plan.md", "---\nspecdojo:\n  task_id: T-TEST\n---\n");
      f.write(
        "execution/exec/results/T-TEST-result.md",
        "---\nspecdojo:\n  task_id: T-TEST\n---\n",
      );
      f.git("add", ".");
      const plan = planRecordMigration(f.root, f.execution);
      const index = join(f.root, ".git/index");
      chmodSync(index, 0o444);
      try {
        expect(() => applyRecordMigration(f.root, plan)).toThrow();
        expect(existsSync(join(f.execution, "runs"))).toBe(false);
        expect(existsSync(join(f.root, plan.moves[0].from))).toBe(true);
      } finally {
        chmodSync(index, 0o644);
      }
    },
  );

  it("refuses unresolved records even when other files could be moved", () => {
    const f = fixture();
    f.write("execution/exec/plans/T-TEST-plan.md", "---\nspecdojo:\n  task_id: T-TEST\n---\n");
    f.write("execution/exec/results/T-TEST-result.md", "---\nspecdojo:\n  task_id: T-TEST\n---\n");
    f.write("execution/exec/results/unknown-result.md", "---\nspecdojo:\n  id: unknown\n---\n");
    f.git("add", ".");
    const plan = planRecordMigration(f.root, f.execution);
    expect(plan.skipped).toHaveLength(1);
    expect(() => applyRecordMigration(f.root, plan)).toThrow("Unresolved legacy records");
    expect(existsSync(join(f.execution, "runs"))).toBe(false);
  });

  it("rechecks destinations and every source before applying a prepared plan", () => {
    const f = fixture();
    for (const task of ["T-FIRST", "T-SECOND"]) {
      f.write(`execution/exec/plans/${task}-plan.md`, `---\nspecdojo:\n  task_id: ${task}\n---\n`);
      f.write(
        `execution/exec/results/${task}-result.md`,
        `---\nspecdojo:\n  task_id: ${task}\n---\n`,
      );
    }
    const plan = planRecordMigration(f.root, f.execution);
    f.git("add", plan.moves[0].from);
    expect(() => applyRecordMigration(f.root, plan)).toThrow("not tracked");
    expect(existsSync(join(f.execution, "runs"))).toBe(false);
    f.git("add", ".");
    f.write(plan.moves[1].to, "existing");
    expect(() => applyRecordMigration(f.root, plan)).toThrow("already exists");
    for (const move of plan.moves) expect(existsSync(join(f.root, move.from))).toBe(true);
  });

  it("refuses a run directory created after planning before moving any file", () => {
    const f = fixture();
    for (const task of ["T-FIRST", "T-SECOND"]) {
      f.write(`execution/exec/plans/${task}-plan.md`, `---\nspecdojo:\n  task_id: ${task}\n---\n`);
      f.write(
        `execution/exec/results/${task}-result.md`,
        `---\nspecdojo:\n  task_id: ${task}\n---\n`,
      );
    }
    f.git("add", ".");
    const plan = planRecordMigration(f.root, f.execution);
    const before = f.git("ls-files", "--stage");
    mkdirSync(dirname(join(f.root, plan.moves[1].to)), { recursive: true });
    expect(() => applyRecordMigration(f.root, plan)).toThrow("already exists");
    expect(f.git("ls-files", "--stage")).toBe(before);
    for (const move of plan.moves) expect(existsSync(join(f.root, move.from))).toBe(true);
    expect(existsSync(join(f.root, plan.moves[0].to))).toBe(false);
  });

  it.each([
    ["PJR-AB12", "exec/test-PJR-AB12"],
    ["PJR-AB12-post-review", "exec/test-PJR-AB12"],
    ["T-TEST", "exec/test-T-TEST"],
    ["JBR-example-review", "exec/test-JBR-example"],
    ["PJR-AB12", "exec/PJR-AB12"],
  ])("refuses migrating %s with retained worktree %s", (task, branch) => {
    const f = fixture();
    const plan = `execution/exec/plans/${task}-plan.md`;
    f.write(plan, `---\nspecdojo:\n  task_id: ${task}\n---\n`);
    f.write(
      `execution/exec/results/${task}-result.md`,
      `---\nspecdojo:\n  task_id: ${task}\n---\n`,
    );
    vi.spyOn(worktrees, "listRegisteredWorktrees").mockReturnValue([{ path: f.root, branch }]);
    expect(() => planRecordMigration(f.root, f.execution, "test")).toThrow(
      `Migration target ${task} has a retained exec worktree: ${f.root} (${branch})`,
    );
    expect(existsSync(join(f.root, plan))).toBe(true);
    expect(existsSync(join(f.execution, "runs"))).toBe(false);
  });

  it("checks evidence-only runs and allows migration after the worktree is removed", () => {
    const f = fixture();
    f.write("execution/exec/evidence/T-TEST/run-1/executor.log", "unchanged log");
    const listing = vi
      .spyOn(worktrees, "listRegisteredWorktrees")
      .mockReturnValue([{ path: f.root, branch: "exec/test-T-TEST" }]);
    expect(() => planRecordMigration(f.root, f.execution, "test")).toThrow(
      "retained exec worktree",
    );
    listing.mockReturnValue([]);
    const migration = planRecordMigration(f.root, f.execution, "test");
    expect(migration.moves).toEqual([]);
    expect(migration.missing).toEqual([
      {
        stem: "run-1",
        missing: "plan-and-result",
        files: ["execution/exec/evidence/T-TEST/run-1/executor.log"],
        reason: expect.stringContaining("Missing plan and result"),
      },
    ]);
  });

  it("allows unrelated project/task worktrees, stale entries, and already migrated records", () => {
    const f = fixture();
    f.write("execution/exec/plans/T-TEST-plan.md", "---\nspecdojo:\n  task_id: T-TEST\n---\n");
    f.write("execution/exec/results/T-TEST-result.md", "---\nspecdojo:\n  task_id: T-TEST\n---\n");
    const listing = vi.spyOn(worktrees, "listRegisteredWorktrees").mockReturnValue([
      { path: f.root, branch: "exec/other-T-TEST" },
      { path: f.root, branch: "exec/test-T-OTHER" },
      { path: join(f.root, "removed"), branch: "exec/test-T-TEST" },
    ]);
    const migration = planRecordMigration(f.root, f.execution, "test");
    expect(migration.moves).toHaveLength(2);
    f.git("add", ".");
    applyRecordMigration(f.root, migration, "test");
    listing.mockReturnValue([{ path: f.root, branch: "exec/test-T-TEST" }]);
    expect(planRecordMigration(f.root, f.execution, "test").moves).toEqual([]);
  });

  it.each([false, true])(
    "moves a checkpoint with git mv and is idempotent (legacy reference: %s)",
    (legacy) => {
      const f = fixture();
      const plan = "execution/exec/plans/pjr-ab12-stem-plan.md";
      const result = "execution/exec/results/pjr-ab12-stem-result.md";
      const evidence = "execution/exec/evidence/PJR-AB12/run-1";
      const next = "execution/runs/register/PJR-AB12/run-1";
      const header = "---\nspecdojo:\n  id: test:plan-id\n  task_id: PJR-AB12\n---\n";
      let reference = storePlanConventions("rules", f.execution, join(f.root, plan));
      if (legacy) {
        const [version] = planConventionsFiles(reference, dirname(join(f.root, plan)));
        reference = `[共通規約 sha256:${basename(version, ".txt")}](${relative(dirname(join(f.root, plan)), version)})`;
      }
      f.write(plan, header + reference);
      f.write(
        result,
        `---\nspecdojo:\n  id: test:result-id\n  task_id: PJR-AB12\n  plan_ref: exec/plans/pjr-ab12-stem-plan.md\n---\nbody ${plan}\n`,
      );
      const state = {
        task_id: "PJR-AB12",
        run_id: "run-1",
        artifacts: { plan_ref: plan, result_ref: result },
      };
      f.write(`${evidence}/pipeline-state.json`, JSON.stringify(state));
      f.write(
        `${evidence}/evidence.json`,
        JSON.stringify({
          task_id: "PJR-AB12",
          run_id: "run-1",
          log_refs: [{ path: `${evidence}/executor.log` }],
          changes: [{ path: `${evidence}/executor.log` }],
          final_message: `${evidence}/executor.log`,
        }),
      );
      f.write(`${evidence}/executor.log`, `raw log ${plan}\n\u0000`);
      f.write(
        "execution/jobs/runs/example.json",
        JSON.stringify({ plan_ref: "exec/plans/pjr-ab12-stem-plan.md" }),
      );
      f.git("add", ".");
      const migration = planRecordMigration(f.root, f.execution);
      expect(existsSync(join(f.root, plan))).toBe(true);
      expect(migration.moves).toHaveLength(5);
      applyRecordMigration(f.root, migration);
      expect(f.git("ls-files")).toContain(`${next}/executor.log`);
      expect(existsSync(join(f.root, plan))).toBe(false);
      expect(readPlanFile(join(f.root, next, "plan.md"))).toBe(header + "rules");
      expect(readFileSync(join(f.root, next, "result.md"), "utf8")).toContain(`body ${plan}`);
      expect(readFileSync(join(f.root, next, "result.md"), "utf8")).toContain("id: test:result-id");
      expect(readFileSync(join(f.root, next, "executor.log"), "utf8")).toBe(
        `raw log ${plan}\n\u0000`,
      );
      const data = JSON.parse(readFileSync(join(f.root, next, "evidence.json"), "utf8"));
      expect(data.log_refs[0].path).toBe(`${next}/executor.log`);
      expect(data.changes[0].path).toBe(`${evidence}/executor.log`);
      expect(data.final_message).toBe(`${evidence}/executor.log`);
      expect(
        JSON.parse(readFileSync(join(f.root, next, "pipeline-state.json"), "utf8")).artifacts
          .plan_ref,
      ).toBe(`${next}/plan.md`);
      expect(planRecordMigration(f.root, f.execution)).toEqual({
        moves: [],
        updates: [],
        missing: [],
        skipped: [],
      });
    },
  );

  it("leaves unpaired records in legacy paths and refuses collisions on complete pairs before moving anything", () => {
    const f = fixture();
    for (const [task, kind] of [
      ["T-TEST", "plan"],
      ["JBR-job-review", "result"],
    ]) {
      f.write(
        `execution/exec/${kind}s/${task}-${kind}.md`,
        `---\nspecdojo:\n  task_id: ${task}\n---\n`,
      );
    }
    f.write("execution/exec/plans/PJR-AB12-plan.md", "---\nspecdojo:\n  task_id: PJR-AB12\n---\n");
    f.write(
      "execution/exec/results/PJR-AB12-result.md",
      "---\nspecdojo:\n  task_id: PJR-AB12\n---\n",
    );
    const migration = planRecordMigration(f.root, f.execution);
    expect(migration.missing).toEqual([
      {
        stem: "T-TEST",
        missing: "result",
        files: ["execution/exec/plans/T-TEST-plan.md"],
        reason: expect.stringContaining("result"),
      },
      {
        stem: "JBR-job-review",
        missing: "plan",
        files: ["execution/exec/results/JBR-job-review-result.md"],
        reason: expect.stringContaining("plan"),
      },
    ]);
    expect(migration.moves.map((move) => move.from)).toEqual([
      "execution/exec/plans/PJR-AB12-plan.md",
      "execution/exec/results/PJR-AB12-result.md",
    ]);
    f.write(migration.moves[0].to, "existing");
    expect(() => planRecordMigration(f.root, f.execution)).toThrow("already exists");
    expect(existsSync(join(f.root, migration.moves[0].from))).toBe(true);
  });

  it("keeps older checkpoints separate and places a shared pair with the latest checkpoint", () => {
    const f = fixture();
    const plan = "execution/exec/plans/T-TEST-plan.md";
    const result = "execution/exec/results/T-TEST-result.md";
    f.write(plan, "---\nspecdojo:\n  task_id: T-TEST\n---\n");
    f.write(result, "---\nspecdojo:\n  task_id: T-TEST\n---\n");
    for (const run of ["run-1", "run-2"])
      f.write(
        `execution/exec/evidence/T-TEST/${run}/pipeline-state.json`,
        JSON.stringify({
          task_id: "T-TEST",
          run_id: run,
          updated_at: run,
          artifacts: { plan_ref: plan, result_ref: result },
        }),
      );
    const migration = planRecordMigration(f.root, f.execution);
    expect(migration.moves.find((move) => move.from === plan)?.to).toBe(
      "execution/runs/schedule/T-TEST/run-2/plan.md",
    );
    expect(migration.moves.filter((move) => move.to.endsWith("pipeline-state.json"))).toHaveLength(
      2,
    );
  });
});
