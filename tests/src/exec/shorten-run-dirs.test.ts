import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  applyRunDirectoryShortening,
  formatRunDirectoryShortening,
  planRunDirectoryShortening,
} from "../../../src/exec/shorten-run-dirs.js";
import { validateRunRecordLayout } from "../../../src/exec/validate-records.js";
import { findRunRecord, resolveRunRecordRef } from "../../../src/shared/run-records.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

const LEGACY = "pjr-ab12-20261130T134900Z-6fa94ebb";
const SHORT = "20261130T134900Z-6fa94ebb";

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "specdojo-shorten-run-dirs-"));
  roots.push(root);
  const executionPath = join(root, "execution");
  const write = (relativePath: string, content: string) => {
    const path = join(executionPath, relativePath);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content, "utf8");
  };
  const read = (relativePath: string) => readFileSync(join(executionPath, relativePath), "utf8");
  const legacyRef = `execution/runs/register/PJR-AB12/${LEGACY}`;
  write(
    `runs/register/PJR-AB12/${LEGACY}/plan.md`,
    `---\nspecdojo:\n  task_id: PJR-AB12\n---\n\n- result: \`${legacyRef}/result.md\`\n`,
  );
  write(`runs/register/PJR-AB12/${LEGACY}/result.md`, "---\nspecdojo:\n  task_id: PJR-AB12\n---\n");
  write(
    `runs/register/PJR-AB12/${LEGACY}/evidence.json`,
    `${JSON.stringify({ log_refs: [{ path: `${legacyRef}/executor.log` }] }, null, 2)}\n`,
  );
  write(`runs/register/PJR-AB12/${LEGACY}/executor.log`, `wrote ${legacyRef}/result.md\n`);
  write(
    "exec/events/PJR-AB12.json",
    `{"result_ref":"runs/register/PJR-AB12/${LEGACY}/result.md"}\n`,
  );
  return { root, executionPath, read, write };
}

describe("planRunDirectoryShortening", () => {
  it("plans the short directory and reference updates without writing", () => {
    const f = fixture();

    const plan = planRunDirectoryShortening(f.root, f.executionPath);

    expect(plan.moves).toEqual([
      {
        from: `execution/runs/register/PJR-AB12/${LEGACY}`,
        to: `execution/runs/register/PJR-AB12/${SHORT}`,
      },
    ]);
    expect(plan.updates.map((update) => update.path).sort()).toEqual([
      "execution/exec/events/PJR-AB12.json",
      `execution/runs/register/PJR-AB12/${LEGACY}/evidence.json`,
      `execution/runs/register/PJR-AB12/${LEGACY}/plan.md`,
    ]);
    expect(plan.longestBefore.length - plan.longestAfter.length).toBe("pjr-ab12-".length);
    expect(existsSync(join(f.executionPath, "runs", "register", "PJR-AB12", LEGACY))).toBe(true);
    expect(formatRunDirectoryShortening(plan, true)).toMatch(
      /^\[dry-run\] run directories: 1 moved, 0 skipped; reference files updated: 3\n/u,
    );
  });

  it("skips a run whose short directory already exists", () => {
    const f = fixture();
    mkdirSync(join(f.executionPath, "runs", "register", "PJR-AB12", SHORT), { recursive: true });

    const plan = planRunDirectoryShortening(f.root, f.executionPath);

    expect(plan.moves).toEqual([]);
    expect(plan.skipped).toEqual([
      {
        path: `execution/runs/register/PJR-AB12/${LEGACY}`,
        reason: `destination exists: ${SHORT}`,
      },
    ]);
  });
});

describe("applyRunDirectoryShortening", () => {
  it("moves the run, rewrites path references and keeps log bodies", () => {
    const f = fixture();

    applyRunDirectoryShortening(f.root, planRunDirectoryShortening(f.root, f.executionPath));

    const run = `runs/register/PJR-AB12/${SHORT}`;
    expect(existsSync(join(f.executionPath, "runs", "register", "PJR-AB12", LEGACY))).toBe(false);
    expect(f.read(`${run}/plan.md`)).toContain(`execution/${run}/result.md`);
    expect(JSON.parse(f.read(`${run}/evidence.json`))).toEqual({
      log_refs: [{ path: `execution/${run}/executor.log` }],
    });
    expect(f.read("exec/events/PJR-AB12.json")).toContain(`"${run}/result.md"`);
    expect(f.read(`${run}/executor.log`)).toContain(LEGACY);
    expect(findRunRecord(f.executionPath, "plan", LEGACY)).toBe(
      join(f.executionPath, run, "plan.md"),
    );
    expect(validateRunRecordLayout({ repoRoot: f.root, executionPath: f.executionPath })).toEqual(
      [],
    );
  });

  it("keeps sync branch files unchanged and reads their legacy references through", () => {
    const f = fixture();
    const isEvent = (path: string) => path.startsWith("execution/exec/events/");

    const plan = planRunDirectoryShortening(f.root, f.executionPath, undefined, {
      keepReferences: isEvent,
    });
    applyRunDirectoryShortening(f.root, plan);

    expect(plan.keptReferences).toEqual(["execution/exec/events/PJR-AB12.json"]);
    expect(plan.updates.map((update) => update.path)).not.toContain(
      "execution/exec/events/PJR-AB12.json",
    );
    expect(f.read("exec/events/PJR-AB12.json")).toContain(`${LEGACY}/result.md`);
    expect(
      resolveRunRecordRef(
        join(f.executionPath, "runs", "register", "PJR-AB12", LEGACY, "result.md"),
      ),
    ).toBe(join(f.executionPath, "runs", "register", "PJR-AB12", SHORT, "result.md"));
    expect(formatRunDirectoryShortening(plan, false)).toContain(
      "sync branch files left unchanged (legacy references are read through): 1\n",
    );
  });

  it("leaves an empty run directory in place and reports it", () => {
    const f = fixture();
    const empty = "pjr-ab12-20261201T000000Z-00000000";
    mkdirSync(join(f.executionPath, "runs", "register", "PJR-AB12", empty), { recursive: true });

    const plan = planRunDirectoryShortening(f.root, f.executionPath);
    applyRunDirectoryShortening(f.root, plan);

    expect(plan.emptyRuns).toEqual([`execution/runs/register/PJR-AB12/${empty}`]);
    expect(plan.moves.map((move) => move.from)).toEqual([
      `execution/runs/register/PJR-AB12/${LEGACY}`,
    ]);
    expect(existsSync(join(f.executionPath, "runs", "register", "PJR-AB12", empty))).toBe(true);
    expect(formatRunDirectoryShortening(plan, true)).toContain(
      "empty run directories left in place: 1\n",
    );
  });

  it("finds nothing to move on a second run", () => {
    const f = fixture();
    applyRunDirectoryShortening(f.root, planRunDirectoryShortening(f.root, f.executionPath));

    const again = planRunDirectoryShortening(f.root, f.executionPath);

    expect(again.moves).toEqual([]);
    expect(again.updates).toEqual([]);
  });
});

describe("fixed-name runs (PJR-XSZY)", () => {
  // As long as the task that stopped the push: 161 characters with `<item>/<item>/`.
  const TASK = "T-KATA-WAVE-3-trc-requirements-to-tests-sample-140";
  const OLD = `runs/schedule/${TASK}/${TASK}`;
  const NEW = `runs/schedule/${TASK}/fixed`;

  function withFixedNameRun() {
    const f = fixture();
    f.write(
      `${OLD}/result.md`,
      `---\nspecdojo:\n  id: prj-0001:xer-${TASK.toLowerCase()}\n  task_id: ${TASK}\n  execution: human\n---\n`,
    );
    f.write("exec/events/claim.json", `{"result_ref":"${OLD}/result.md"}\n`);
    return f;
  }

  it("counts the move of <item>/<item>/ to <item>/fixed/ in a dry run", () => {
    const f = withFixedNameRun();

    const plan = planRunDirectoryShortening(f.root, f.executionPath);

    expect(plan.moves).toContainEqual({ from: `execution/${OLD}`, to: `execution/${NEW}` });
    expect(plan.updates.map((update) => update.path)).toContain("execution/exec/events/claim.json");
    expect(formatRunDirectoryShortening(plan, true)).toMatch(
      /^\[dry-run\] run directories: 2 moved, 0 skipped;/u,
    );
    expect(existsSync(join(f.executionPath, OLD))).toBe(true);
  });

  it("moves the run, keeps its document ID and reads the old path through", () => {
    const f = withFixedNameRun();

    applyRunDirectoryShortening(f.root, planRunDirectoryShortening(f.root, f.executionPath));

    expect(existsSync(join(f.executionPath, OLD))).toBe(false);
    expect(f.read(`${NEW}/result.md`)).toContain(`id: prj-0001:xer-${TASK.toLowerCase()}`);
    expect(f.read("exec/events/claim.json")).toContain(`"${NEW}/result.md"`);
    expect(findRunRecord(f.executionPath, "result", TASK)).toBe(
      join(f.executionPath, NEW, "result.md"),
    );
    expect(resolveRunRecordRef(join(f.executionPath, OLD, "result.md"))).toBe(
      join(f.executionPath, NEW, "result.md"),
    );
    expect(planRunDirectoryShortening(f.root, f.executionPath).moves).toEqual([]);
  });

  it("skips the move when the fixed directory already exists", () => {
    const f = withFixedNameRun();
    f.write(`${NEW}/result.md`, "---\n---\n");

    const plan = planRunDirectoryShortening(f.root, f.executionPath);

    expect(plan.skipped).toContainEqual({
      path: `execution/${OLD}`,
      reason: "destination exists: fixed",
    });
  });
});

describe("legacy Job runs (PJR-HXZ9)", () => {
  const HASH = "21cc17f82b57";
  const OLD = `JBR-nightly-integration-tests-${HASH}`;
  const NEW = `job-nightly-integration-tests-20261205T190000Z-${HASH}`;
  const DIR = `runs/job/job-nightly-integration-tests/20261205T190000Z-${HASH}`;

  function jobFixture() {
    const root = mkdtempSync(join(tmpdir(), "specdojo-shorten-job-runs-"));
    roots.push(root);
    const executionPath = join(root, "docs", "ja", "projects", "prj-0001", "execution");
    const write = (relativePath: string, content: string) => {
      const path = join(executionPath, relativePath);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content, "utf8");
    };
    const read = (relativePath: string) => readFileSync(join(executionPath, relativePath), "utf8");
    const run = `runs/job/${OLD}/${OLD}`;
    const command = `npm run test:integration -- --run-id ${OLD}`;
    write(
      `jobs/runs/${OLD}.json`,
      `${JSON.stringify(
        {
          version: 1,
          run_id: OLD,
          job_id: "job-nightly-integration-tests",
          scheduled_at: "2026-12-05T19:00:00.000Z",
          task: { mode: "command", command },
          plan_ref: `${run}/plan.md`,
          result_ref: `${run}/result.md`,
        },
        null,
        2,
      )}\n`,
    );
    const frontmatter = (type: string, prefix: string) =>
      `---\nspecdojo:\n  id: prj-0001:${prefix}-${OLD.toLowerCase()}\n  type: ${type}\n  task_id: ${OLD}\n  origin: job\n  job_id: job-nightly-integration-tests\n  run_id: ${OLD}\n---\n`;
    write(`${run}/plan.md`, `${frontmatter("exec-plan", "xep")}\n\`\`\`sh\n${command}\n\`\`\`\n`);
    write(`${run}/result.md`, frontmatter("exec-result", "xep"));
    write(
      `${run}/evidence.json`,
      `${JSON.stringify({ task_id: OLD, run_id: OLD, log_refs: [{ path: `docs/ja/projects/prj-0001/execution/${run}/evidence.step-attempt-1-integration-tests.json` }] }, null, 2)}\n`,
    );
    write(`${run}/evidence.step-attempt-1-integration-tests.json`, `{"run_id": "${OLD}"}\n`);
    write(`${run}/command.stdout.log`, `run ${OLD}\n`);
    for (const kind of ["plan", "result"])
      write(
        `runs/job/${OLD}/${OLD}-review/${kind}.md`,
        `---\nspecdojo:\n  id: prj-0001:xrp-${OLD.toLowerCase()}-review\n  task_id: ${OLD}-review\n  run_id: ${OLD}\n---\n`,
      );
    return { root, executionPath, read, command };
  }

  it("moves the run below the Job definition ID and renames its run ID", () => {
    const f = jobFixture();
    const before = planRunDirectoryShortening(f.root, f.executionPath);
    expect(before.longestBefore.length).toBeGreaterThan(160);

    applyRunDirectoryShortening(f.root, before);

    expect(existsSync(join(f.executionPath, "runs", "job", OLD))).toBe(false);
    expect(existsSync(join(f.executionPath, "jobs", "runs", `${OLD}.json`))).toBe(false);
    const state = JSON.parse(f.read(`jobs/runs/${NEW}.json`));
    expect(state).toMatchObject({
      run_id: NEW,
      plan_ref: `${DIR}/plan.md`,
      result_ref: `${DIR}/result.md`,
      task: { command: f.command },
    });
    const plan = f.read(`${DIR}/plan.md`);
    expect(plan).toContain(`id: prj-0001:xep-${NEW.toLowerCase()}`);
    expect(plan).toContain(`task_id: ${NEW}\n`);
    expect(plan).toContain(`run_id: ${NEW}\n`);
    expect(plan).toContain(f.command);
    expect(JSON.parse(f.read(`${DIR}/evidence.json`))).toMatchObject({
      task_id: NEW,
      run_id: NEW,
      log_refs: [
        {
          path: `docs/ja/projects/prj-0001/execution/${DIR}/evidence.step-attempt-1-integration-tests.json`,
        },
      ],
    });
    expect(f.read(`${DIR}/command.stdout.log`)).toBe(`run ${OLD}\n`);
    expect(f.read(`${DIR}-review/result.md`)).toContain(`task_id: ${NEW}-review`);
    expect(findRunRecord(f.executionPath, "plan", NEW)).toBe(join(f.executionPath, DIR, "plan.md"));
    const after = planRunDirectoryShortening(f.root, f.executionPath);
    expect(after.longestAfter.length).toBeLessThanOrEqual(160);
    expect(after.moves).toEqual([]);
    expect(validateRunRecordLayout({ repoRoot: f.root, executionPath: f.executionPath })).toEqual(
      [],
    );
  });

  it("moves the old attempt-<n> layout and skips a run without its state", () => {
    const f = jobFixture();
    const grade = `JBR-grade-deliverable-${"a".repeat(12)}`;
    const orphan = `JBR-grade-deliverable-${"b".repeat(12)}`;
    const runs = join(f.executionPath, "runs", "job");
    mkdirSync(join(runs, grade, "attempt-2"), { recursive: true });
    writeFileSync(join(runs, grade, "attempt-2", "result.md"), "x");
    writeFileSync(
      join(f.executionPath, "jobs", "runs", `${grade}.json`),
      JSON.stringify({
        run_id: grade,
        job_id: "job-grade-deliverable",
        scheduled_at: "2026-09-16T10:42:57.051Z",
        plan_ref: `runs/job/${grade}/attempt-2/plan.md`,
      }),
    );
    mkdirSync(join(runs, orphan, "attempt-1"), { recursive: true });
    writeFileSync(join(runs, orphan, "attempt-1", "result.md"), "x");

    const plan = planRunDirectoryShortening(f.root, f.executionPath);

    expect(plan.skipped).toEqual([
      {
        path: `docs/ja/projects/prj-0001/execution/runs/job/${orphan}`,
        reason: expect.stringMatching(new RegExp(`^Job run state ${orphan}\\.json: `)),
      },
    ]);
    expect(plan.moves).toContainEqual({
      from: `docs/ja/projects/prj-0001/execution/runs/job/${grade}/attempt-2`,
      to: `docs/ja/projects/prj-0001/execution/runs/job/job-grade-deliverable/20260916T104257Z-${"a".repeat(12)}`,
    });
    applyRunDirectoryShortening(f.root, plan);
    expect(
      JSON.parse(f.read(`jobs/runs/job-grade-deliverable-20260916T104257Z-${"a".repeat(12)}.json`)),
    ).toMatchObject({
      run_id: `job-grade-deliverable-20260916T104257Z-${"a".repeat(12)}`,
      plan_ref: `runs/job/job-grade-deliverable/20260916T104257Z-${"a".repeat(12)}/plan.md`,
    });
  });
});
