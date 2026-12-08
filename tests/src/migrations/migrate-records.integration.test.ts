import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { validateExecEventRecords } from "../../../src/exec/event-records.js";
import { validateRunRecordLayout } from "../../../src/exec/validate-records.js";
import {
  isStageEmpty,
  MIGRATION_STAGES,
  migrateRecords,
  type RecordsMigrationContext,
} from "../../../src/migrations/migrate-records.js";
import { loadNotices, noticeConditionsApply } from "../../../src/notice/notice.js";
import {
  itemNamedRunIdentifier,
  resolveRunRecordRef,
  taskRecordPaths,
} from "../../../src/shared/run-records.js";
import { pushSyncBranchesForProject } from "../../../src/register/branch-push.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";
import { checkRegisterGuard, mergeRegisterBranch } from "../../../src/shared/register-merge.js";

const PROJECT = "sample";
const EXECUTION = "docs/sample/execution";
const HASH = "21cc17f82b57";
const JBR = `JBR-nightly-integration-tests-${HASH}`;
const JOB_DIR = `${EXECUTION}/runs/job/job-nightly-integration-tests/20261205T190000Z-${HASH}`;
const LEGACY_TRIAL = "PJR-0FCT-2026-08-27T13_24_27.677Z-07ab8891";
const NOTICE_ID = "records-migration-0-15";
const sourceRoot = resolve(import.meta.dirname, "../../..");
const DEVELOP = "project/sample/develop";
const EVENTS_BRANCH = "project/sample/sync/exec-events";
const LEGACY_EVENT = `${EXECUTION}/exec/events/20261103T134327Z_indie_PJR-CD34_claim_0123abcd.json`;
const SCHEDULE_TASK = "T-LAUNCH-pm-plan-130";
const SCHEDULE_ITEM = `${EXECUTION}/runs/schedule/${SCHEDULE_TASK}`;

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function json(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

/** A repository with the records of 0.10 (exec/plans …) and of 0.14 (JBR- runs, direct events …). */
function fixture(options: { sync?: boolean } = {}) {
  const root = mkdtempSync(join(tmpdir(), "specdojo-migrate-records-"));
  roots.push(root);
  const write = (path: string, content: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content, "utf8");
  };
  const git = (...args: string[]) => {
    const result = spawnSync("git", args, { cwd: root, encoding: "utf8", env: gitEnvironment() });
    if (result.status !== 0) throw new Error(`${args.join(" ")}: ${result.stderr}`);
    return result.stdout;
  };
  git("init", "-q", "-b", DEVELOP);
  const project = {
    base_path: "docs/sample",
    project_register_path: "controls/project-register",
    schedule_path: "schedule",
    execution_path: "execution",
    ...(options.sync ? { sync: { enabled: true } } : {}),
  };
  write(
    ".specdojo/specdojo.config.json",
    JSON.stringify({ version: 1, current_project: PROJECT, projects: { [PROJECT]: project } }),
  );
  write(".gitignore", "**/exec/.locks/\n**/*.log\n");

  // 0.10: the old exec/plans, results and evidence.
  const oldRun = "pjr-ab12-20260901T120000Z-a1b2c3d4";
  write(`${EXECUTION}/exec/plans/${oldRun}-plan.md`, "---\nspecdojo:\n  task_id: PJR-AB12\n---\n");
  write(
    `${EXECUTION}/exec/results/${oldRun}-result.md`,
    "---\nspecdojo:\n  task_id: PJR-AB12\n---\n",
  );
  write(
    `${EXECUTION}/exec/evidence/PJR-AB12/${oldRun}/evidence.json`,
    json({ task_id: "PJR-AB12", run_id: oldRun }),
  );

  // 0.14: a run directory that repeats the item ID, with an ignored log.
  const longRun = `${EXECUTION}/runs/register/PJR-CD34/pjr-cd34-20261130T134900Z-6fa94ebb`;
  write(`${longRun}/plan.md`, "---\nspecdojo:\n  task_id: PJR-CD34\n---\n");
  write(`${longRun}/result.md`, "---\nspecdojo:\n  task_id: PJR-CD34\n---\n");
  write(`${longRun}/executor.log`, "ignored log\n");

  // 0.14: an old schedule run whose run ID was the task ID (runs/schedule/<task>/<task>/).
  write(
    `${SCHEDULE_ITEM}/${SCHEDULE_TASK}/plan.md`,
    `---\nspecdojo:\n  task_id: ${SCHEDULE_TASK}\n---\n`,
  );
  write(
    `${SCHEDULE_ITEM}/${SCHEDULE_TASK}/result.md`,
    `---\nspecdojo:\n  task_id: ${SCHEDULE_TASK}\n  plan_ref: runs/schedule/${SCHEDULE_TASK}/${SCHEDULE_TASK}/plan.md\n  started_at: "2026-07-01T15:23:15.122Z"\n---\n`,
  );

  // 0.14: a JBR- Job run with its state in jobs/runs.
  const jobRun = `${EXECUTION}/runs/job/${JBR}/${JBR}`;
  write(
    `${EXECUTION}/jobs/runs/${JBR}.json`,
    json({
      version: 1,
      run_id: JBR,
      job_id: "job-nightly-integration-tests",
      scheduled_at: "2026-12-05T19:00:00.000Z",
      state: "succeeded",
      plan_ref: `runs/job/${JBR}/${JBR}/plan.md`,
      result_ref: `runs/job/${JBR}/${JBR}/result.md`,
    }),
  );
  for (const kind of ["plan", "result"])
    write(`${jobRun}/${kind}.md`, `---\nspecdojo:\n  task_id: ${JBR}\n  run_id: ${JBR}\n---\n`);

  // 0.14: an event directly below exec/events.
  write(
    LEGACY_EVENT,
    json({
      v: 1,
      ts: "2026-11-03T13:43:27Z",
      type: "claim",
      task_id: "PJR-CD34",
      by: "indie",
      msg: "claim",
    }),
  );

  // 0.14: report, routine failure, stop and watch events with the old names.
  write(
    `${EXECUTION}/reports/watch-scan/watch-scan-20261206.md`,
    "---\nspecdojo:\n  id: sample:watch-scan-report-20261206\n  type: project\n---\n\n# 報告\n",
  );
  write(
    `${EXECUTION}/routines/failures/rtn-grade/4585bcf0-ceac-4957-9ebb-62e253ef6f56.json`,
    json({
      version: 1,
      routine_id: "rtn-grade",
      started_at: "2026-11-30T21:00:00Z",
      completed_at: "2026-11-30T21:00:05Z",
      run_id: "4585bcf0-ceac-4957-9ebb-62e253ef6f56",
    }),
  );
  write(
    `${EXECUTION}/exec/stops/20261125T134755Z-queue-night.json`,
    json({ version: 1, target: { kind: "queue", queueId: "night" }, stopped_by: "queue" }),
  );
  write(
    `${EXECUTION}/watch/watch-events.jsonl`,
    `${JSON.stringify({ v: 1, ts: "2026-11-14T00:00:00Z", event: "paused", key: "watch-control:*", target: { kind: "watch-control", id: "*" }, by: "indie" })}\n`,
  );

  // 0.14: a trial comparison in exec/trials/<comparison>/.
  const trial = `${EXECUTION}/exec/trials/${LEGACY_TRIAL}`;
  write(
    `${trial}/comparison.json`,
    json({
      schema_version: 1,
      comparison_id: LEGACY_TRIAL,
      task_id: "PJR-0FCT",
      created_at: "2026-08-27T13:24:27.800Z",
      trials: [{ executor: { evidence_ref: `${trial}/trials/qwen/evidence.json` } }],
    }),
  );
  write(`${trial}/trials/qwen/evidence.json`, "{}\n");

  git("add", "-A");
  git("-c", "commit.gpgsign=false", "commit", "-q", "-m", "legacy records");
  const context: RecordsMigrationContext = { repoRoot: root, projectId: PROJECT, project };
  return { root, execution: join(root, EXECUTION), context, git, write };
}

function noticeApplies(context: RecordsMigrationContext): boolean {
  const notice = loadNotices(sourceRoot).find((item) => item.id === NOTICE_ID);
  if (!notice) throw new Error(`notice not found: ${NOTICE_ID}`);
  return noticeConditionsApply(notice, context);
}

describe("migrateRecords", () => {
  it("lists every stage on a dry run without changing files", () => {
    const f = fixture();

    const report = migrateRecords(f.context, { dryRun: true });

    expect(report.failed).toBeUndefined();
    expect(report.stages.map((stage) => stage.stage)).toEqual([...MIGRATION_STAGES]);
    expect(report.stages.every((stage) => !isStageEmpty(stage))).toBe(true);
    expect(report.stages.find((stage) => stage.stage === "run-dirs")?.moves).toEqual(
      expect.arrayContaining([
        {
          from: `${EXECUTION}/runs/register/PJR-CD34/pjr-cd34-20261130T134900Z-6fa94ebb`,
          to: `${EXECUTION}/runs/register/PJR-CD34/20261130T134900Z-6fa94ebb`,
        },
      ]),
    );
    // The JBR- state is left to run-dirs, which renames the run first.
    expect(report.stages.find((stage) => stage.stage === "record-layout")?.skipped).toEqual([
      {
        path: `${EXECUTION}/jobs/runs/${JBR}.json`,
        reason: "legacy Job run (JBR-); exec shorten-run-dirs renames it first",
      },
    ]);
    expect(f.git("status", "--porcelain")).toBe("");
  });

  it("moves 0.10 and 0.14 records in one run, stages them, and has nothing left on the second dry run", () => {
    const f = fixture();
    expect(noticeApplies(f.context)).toBe(true);
    const head = f.git("rev-parse", "HEAD");

    const report = migrateRecords(f.context, { dryRun: false });

    expect(report.failed).toBeUndefined();
    expect(f.git("rev-parse", "HEAD")).toBe(head);
    expect(f.git("diff", "--name-only")).toBe("");
    expect(f.git("status", "--porcelain", "--untracked-files=all")).not.toMatch(/^\?\?/mu);
    expect(validateRunRecordLayout({ repoRoot: f.root, executionPath: f.execution })).toEqual([]);
    expect(validateExecEventRecords({ repoRoot: f.root, executionPath: f.execution })).toEqual([]);
    expect(JSON.parse(readFileSync(join(f.root, JOB_DIR, "job-run.json"), "utf8"))).toMatchObject({
      run_id: `job-nightly-integration-tests-20261205T190000Z-${HASH}`,
    });
    expect(
      readFileSync(
        join(f.root, EXECUTION, "runs/register/PJR-CD34/20261130T134900Z-6fa94ebb/executor.log"),
        "utf8",
      ),
    ).toBe("ignored log\n");
    expect(existsSync(join(f.root, EXECUTION, "exec/events/PJR-CD34"))).toBe(true);
    expect(noticeApplies(f.context)).toBe(false);
    // The schedule run named by its task ID took `<started_at>-<identifier of the old name>`.
    const scheduleRun = `${SCHEDULE_ITEM}/20260701T152315Z-${itemNamedRunIdentifier(SCHEDULE_TASK)}`;
    expect(existsSync(join(f.root, SCHEDULE_ITEM, SCHEDULE_TASK))).toBe(false);
    expect(readFileSync(join(f.root, scheduleRun, "result.md"), "utf8")).toContain(
      `plan_ref: ${scheduleRun.slice(EXECUTION.length + 1)}/plan.md`,
    );
    expect(f.git("diff", "--cached", "--name-only", "--", scheduleRun).split("\n")).toEqual(
      expect.arrayContaining([`${scheduleRun}/plan.md`, `${scheduleRun}/result.md`]),
    );

    const again = migrateRecords(f.context, { dryRun: true });

    expect(again.failed).toBeUndefined();
    expect(again.stages.map((stage) => [stage.stage, isStageEmpty(stage)])).toEqual(
      MIGRATION_STAGES.map((stage) => [stage, true]),
    );
    expect(again.stages.flatMap((stage) => [...stage.missing, ...stage.skipped])).toEqual([]);
  });

  it("reads a schedule run named by its task ID through the old name after the move", () => {
    const f = fixture();
    const oldPlan = join(f.root, SCHEDULE_ITEM, SCHEDULE_TASK, "plan.md");

    migrateRecords(f.context, { dryRun: false });

    const moved = join(
      f.root,
      SCHEDULE_ITEM,
      `20260701T152315Z-${itemNamedRunIdentifier(SCHEDULE_TASK)}`,
      "plan.md",
    );
    expect(existsSync(oldPlan)).toBe(false);
    expect(resolveRunRecordRef(oldPlan)).toBe(moved);
    expect(taskRecordPaths(f.execution, SCHEDULE_TASK).plan).toBe(moved);
    expect(noticeApplies(f.context)).toBe(false);
    // The notice still finds a run named by its item ID that is left unmoved.
    f.write(`${EXECUTION}/runs/schedule/T-OTHER-010/T-OTHER-010/result.md`, "---\n---\n");
    expect(noticeApplies(f.context)).toBe(true);
  });

  it("leaves an evidence-only run in the legacy place as missing and passes records-only validation", () => {
    const f = fixture();
    const evidence = `${EXECUTION}/exec/evidence/PJR-BR5A/20261024T113909750Z-5a0bf557/integrate.log`;
    f.write(evidence, "integrated\n");
    f.git("add", "-f", evidence);
    f.git("-c", "commit.gpgsign=false", "commit", "-q", "-m", "evidence only");

    const report = migrateRecords(f.context, { dryRun: false });

    expect(report.failed).toBeUndefined();
    const runRecords = report.stages.find((stage) => stage.stage === "run-records");
    expect(runRecords?.missing).toEqual([
      { path: evidence, reason: expect.stringMatching(/Missing plan and result/u) },
    ]);
    expect(runRecords?.moves.some((move) => move.from === evidence)).toBe(false);
    expect(existsSync(join(f.root, evidence))).toBe(true);
    expect(existsSync(join(f.root, EXECUTION, "runs/register/PJR-BR5A"))).toBe(false);
    expect(validateRunRecordLayout({ repoRoot: f.root, executionPath: f.execution })).toEqual([]);

    const again = migrateRecords(f.context, { dryRun: true });

    expect(again.stages.map((stage) => [stage.stage, isStageEmpty(stage)])).toEqual(
      MIGRATION_STAGES.map((stage) => [stage, true]),
    );
    expect(again.stages.find((stage) => stage.stage === "run-records")?.missing).toEqual(
      runRecords?.missing,
    );
  });

  it("stops at the failing stage and names it", () => {
    const f = fixture();
    // An untracked legacy trial cannot be moved with git mv.
    f.write(
      `${EXECUTION}/exec/trials/manual-trial/comparison.json`,
      json({
        comparison_id: "manual-trial",
        task_id: "PJR-0FCT",
        created_at: "2026-08-27T00:00:00Z",
      }),
    );

    const report = migrateRecords(f.context, { dryRun: false });

    expect(report.failed).toEqual({
      stage: "trial-records",
      message: expect.stringMatching(/Migration source is not tracked/u),
    });
    expect(report.stages.map((stage) => stage.stage)).toEqual([...MIGRATION_STAGES]);
    expect(f.git("ls-files", "--", `${EXECUTION}/exec/plans`)).toBe("");
  });
});

describe("migrateRecords with an exec-events sync branch", () => {
  const originalCwd = process.cwd();
  afterEach(() => {
    process.chdir(originalCwd);
  });

  /** The fixture with sync enabled, its develop and sync branches published to a bare remote. */
  function syncFixture() {
    const f = fixture({ sync: true });
    const remote = mkdtempSync(join(tmpdir(), "specdojo-migrate-records-remote-"));
    roots.push(remote);
    f.git("init", "-q", "--bare", remote);
    f.git("remote", "add", "origin", remote);
    f.git("push", "-q", "origin", DEVELOP);
    for (const kind of ["register", "exec-events"])
      f.git("push", "-q", "origin", `${DEVELOP}:refs/heads/project/sample/sync/${kind}`);
    // The sync and merge functions resolve the repository from the working directory.
    process.chdir(f.root);
    return f;
  }

  it("defers the events stage on the integration branch and shows the steps", () => {
    const f = syncFixture();

    const report = migrateRecords(f.context, { dryRun: true, entryCommand: "node migrate.js" });

    expect(report.failed).toBeUndefined();
    const events = report.stages.find((stage) => stage.stage === "events");
    expect(events?.moves).toEqual([
      {
        from: LEGACY_EVENT,
        to: `${EXECUTION}/exec/events/PJR-CD34/20261103T134327Z-0123abcd.json`,
      },
    ]);
    expect(events?.deferred?.branch).toBe(EVENTS_BRANCH);
    expect(events?.deferred?.steps.join("\n")).toMatch(
      /register branch-push --project sample --sync exec-events[\s\S]*register branch-merge --project sample/u,
    );
    expect(report.stages.filter((stage) => stage.deferred).map((stage) => stage.stage)).toEqual([
      "events",
    ]);
  });

  it("commits the other stages through the guard, moves the events on the sync branch and takes them in", async () => {
    const f = syncFixture();

    // 1. The integration branch: every stage but events; the guard lets the commit through.
    const develop = migrateRecords(f.context, { dryRun: false });
    expect(develop.failed).toBeUndefined();
    expect(existsSync(join(f.root, LEGACY_EVENT))).toBe(true);
    expect(f.git("diff", "--cached", "--name-only", "--", `${EXECUTION}/exec/events`)).toBe("");
    expect(checkRegisterGuard(PROJECT, { kind: "staged" })).toEqual({
      status: "checked",
      violations: [],
    });
    f.git("-c", "commit.gpgsign=false", "commit", "-q", "-m", "chore: migrate records");
    f.git("push", "-q", "origin", DEVELOP);

    // 2. The worktree of the sync branch: only the events stage runs.
    const worktree = join(mkdtempSync(join(tmpdir(), "specdojo-migrate-records-sync-")), "wt");
    roots.push(dirname(worktree));
    f.git("fetch", "-q", "origin");
    f.git("worktree", "add", "-q", "-b", EVENTS_BRANCH, worktree, `origin/${EVENTS_BRANCH}`);
    const sync = migrateRecords({ ...f.context, repoRoot: worktree }, { dryRun: false });
    expect(sync.failed).toBeUndefined();
    expect(sync.stages.filter((stage) => !stage.deferred).map((stage) => stage.stage)).toEqual([
      "events",
    ]);
    const syncGit = (...args: string[]) =>
      spawnSync("git", args, { cwd: worktree, encoding: "utf8", env: gitEnvironment() });
    expect(
      syncGit("diff", "--cached", "--name-only")
        .stdout.split("\n")
        .filter(Boolean)
        .every((path) => path.startsWith(`${EXECUTION}/exec/events/`)),
    ).toBe(true);
    expect(
      syncGit("-c", "commit.gpgsign=false", "commit", "-q", "-m", "chore: move events").status,
    ).toBe(0);

    // 3. Publish the sync branch and take it in on the integration branch.
    const pushed = await pushSyncBranchesForProject(PROJECT, "Asia/Tokyo", {
      sync: "exec-events",
    });
    expect(pushed.some((outcome) => outcome.wouldStop)).toBe(false);
    expect(mergeRegisterBranch(PROJECT)).toMatchObject({
      status: "checked",
      branches: expect.arrayContaining([
        expect.objectContaining({ source: EVENTS_BRANCH, status: "merged" }),
      ]),
    });

    expect(validateRunRecordLayout({ repoRoot: f.root, executionPath: f.execution })).toEqual([]);
    expect(validateExecEventRecords({ repoRoot: f.root, executionPath: f.execution })).toEqual([]);
    expect(noticeApplies(f.context)).toBe(false);
    const again = migrateRecords(f.context, { dryRun: true });
    expect(again.stages.map((stage) => [stage.stage, isStageEmpty(stage), stage.deferred])).toEqual(
      MIGRATION_STAGES.map((stage) => [stage, true, undefined]),
    );
  });
});
