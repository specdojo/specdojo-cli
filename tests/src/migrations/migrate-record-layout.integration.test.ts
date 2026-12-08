import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { collectDocIndexEntries } from "../../../src/docs/doc-index.js";
import { listStopRecords } from "../../../src/exec/stop-request.js";
import { readWatchEvents } from "../../../src/exec/watch-scan.js";
import { listJobRunStatePaths } from "../../../src/job/run-state.js";
import {
  applyRecordLayoutMigration,
  planRecordLayoutMigration,
  preflightRecordLayoutMigration,
} from "../../../src/migrations/migrate-record-layout.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";

const HASH = "21cc17f82b57";
const JOB_RUN = `job-nightly-integration-tests-20261205T190000Z-${HASH}`;
const STALLED = {
  v: 1,
  ts: "2026-11-14T00:00:00Z",
  event: "stalled",
  key: "register-item:PJR-AAAA:waiting:2026-11-13T15:00:00Z",
  target: { kind: "register-item", id: "PJR-AAAA" },
  state: "waiting",
  since: "2026-11-13T15:00:00Z",
  category: "usage_limit",
  detail: "usage_limit",
  basis: { source: "events/pjr-aaaa.yaml", excerpt: "rate limit reached" },
  next_action: "wait",
  by: "watch-scan",
};
const PAUSED = {
  v: 1,
  ts: "2026-11-14T00:00:00Z",
  event: "paused",
  key: "watch-control:*",
  target: { kind: "watch-control", id: "*" },
  by: "indie",
};
const CLEARED = {
  v: 1,
  ts: "2026-11-14T01:00:00Z",
  event: "cleared",
  key: STALLED.key,
  target: STALLED.target,
  state: "done",
  by: "watch-scan",
};

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "specdojo-record-layout-"));
  roots.push(root);
  const execution = join(root, "execution");
  const write = (path: string, content: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content, "utf8");
  };
  const git = (...args: string[]) => {
    const result = spawnSync("git", args, {
      cwd: root,
      encoding: "utf8",
      env: gitEnvironment(),
    });
    if (result.status !== 0) throw new Error(result.stderr);
    return result.stdout;
  };
  git("init", "-q");
  write(
    `execution/jobs/runs/${JOB_RUN}.json`,
    `${JSON.stringify({ version: 1, run_id: JOB_RUN, state: "succeeded" })}\n`,
  );
  write(
    "execution/reports/night-orchestrator/night-orchestrator-20261111T142811594Z.md",
    "---\nspecdojo:\n  id: prj-0001:night-orchestrator-report-20261111t142811594z\n  type: project\n---\n\n# 朝報告\n",
  );
  write(
    "execution/reports/watch-scan/watch-scan-20261206.md",
    "---\nspecdojo:\n  id: prj-0001:watch-scan-report-20261206\n  type: project\n---\n\n# 見張りの朝報告\n",
  );
  write(
    "execution/reports/trace-stale/trace-stale-20261205T210029Z.md",
    "---\nspecdojo:\n  id: prj-0001:trace-stale-report-20261205t210029z\n---\n\n# 報告\n",
  );
  write(
    "execution/routines/failures/rtn-grade/4585bcf0-ceac-4957-9ebb-62e253ef6f56.json",
    `${JSON.stringify({
      version: 1,
      routine_id: "rtn-grade",
      started_at: "2026-11-30T21:00:00Z",
      completed_at: "2026-11-30T21:00:05Z",
      result: "failure",
      job_run_ids: [],
      run_id: "4585bcf0-ceac-4957-9ebb-62e253ef6f56",
    })}\n`,
  );
  write(
    "execution/exec/stops/20261125T134755Z-queue-kra-night2.json",
    `${JSON.stringify({
      version: 1,
      target: { kind: "queue", queueId: "kra-night2" },
      message: "stop",
      requested_at: "2026-11-25T13:40:00Z",
      stopped_at: "2026-11-25T13:47:55Z",
      stopped_by: "queue",
    })}\n`,
  );
  write(
    "execution/watch/watch-events.jsonl",
    [STALLED, PAUSED, CLEARED].map((line) => JSON.stringify(line)).join("\n") + "\n",
  );
  git("add", ".");
  return { root, execution, git };
}

function snapshot(execution: string) {
  return {
    jobs: listJobRunStatePaths(execution).map((path) => JSON.parse(readFileSync(path, "utf8"))),
    stops: listStopRecords(execution).map(({ record }) => record),
    watch: readWatchEvents(execution).lines,
  };
}

describe("record layout migration", () => {
  it("lists the moves on a dry run without changing files", () => {
    const f = fixture();

    const plan = planRecordLayoutMigration(f.root, f.execution, "Asia/Tokyo");
    preflightRecordLayoutMigration(f.root, plan);

    expect(plan.moves.map(({ kind, from, to }) => ({ kind, from, to }))).toEqual([
      {
        kind: "job-state",
        from: `execution/jobs/runs/${JOB_RUN}.json`,
        to: `execution/runs/job/job-nightly-integration-tests/20261205T190000Z-${HASH}/job-run.json`,
      },
      {
        kind: "report",
        from: "execution/reports/night-orchestrator/night-orchestrator-20261111T142811594Z.md",
        to: "execution/reports/night-orchestrator/night-orchestrator-20261111T142811Z.md",
      },
      {
        kind: "report",
        from: "execution/reports/watch-scan/watch-scan-20261206.md",
        to: "execution/reports/watch-scan/watch-scan-20261205T150000Z.md",
      },
      {
        kind: "routine-failure",
        from: "execution/routines/failures/rtn-grade/4585bcf0-ceac-4957-9ebb-62e253ef6f56.json",
        to: expect.stringMatching(
          /^execution\/routines\/failures\/rtn-grade\/20261130T210005Z-[0-9a-f]{8}\.json$/,
        ),
      },
      {
        kind: "stop",
        from: "execution/exec/stops/20261125T134755Z-queue-kra-night2.json",
        to: expect.stringMatching(
          /^execution\/exec\/stops\/queue-kra-night2\/20261125T134755Z-[0-9a-f]{8}\.json$/,
        ),
      },
    ]);
    expect(plan.splits).toHaveLength(1);
    expect(plan.splits[0]!.to.map(({ path }) => path)).toEqual([
      expect.stringMatching(/^execution\/watch\/events\/20261114T000000Z-[0-9a-f]{8}\.json$/),
      expect.stringMatching(/^execution\/watch\/events\/20261114T000000Z-[0-9a-f]{8}-2\.json$/),
      expect.stringMatching(/^execution\/watch\/events\/20261114T010000Z-[0-9a-f]{8}\.json$/),
    ]);
    expect(plan.skipped).toEqual([]);
    expect(f.git("status", "--porcelain")).toBe(
      [
        "A  execution/exec/stops/20261125T134755Z-queue-kra-night2.json",
        `A  execution/jobs/runs/${JOB_RUN}.json`,
        "A  execution/reports/night-orchestrator/night-orchestrator-20261111T142811594Z.md",
        "A  execution/reports/trace-stale/trace-stale-20261205T210029Z.md",
        "A  execution/reports/watch-scan/watch-scan-20261206.md",
        "A  execution/routines/failures/rtn-grade/4585bcf0-ceac-4957-9ebb-62e253ef6f56.json",
        "A  execution/watch/watch-events.jsonl",
        "",
      ].join("\n"),
    );
  });

  it("moves and stages the records, keeps what the readers see, and has nothing left to move", () => {
    const f = fixture();
    f.git("-c", "commit.gpgsign=false", "commit", "-q", "-m", "legacy records");
    const before = snapshot(f.execution);
    const plan = planRecordLayoutMigration(f.root, f.execution, "Asia/Tokyo");

    applyRecordLayoutMigration(f.root, plan);

    expect(snapshot(f.execution)).toEqual(before);
    expect(f.git("diff", "--name-only").trim()).toBe("");
    const staged = f.git("diff", "--cached", "--name-status", "--no-renames").trim().split("\n");
    expect(staged.filter((line) => line.startsWith("D")).sort()).toEqual(
      [...plan.moves.map((move) => move.from), "execution/watch/watch-events.jsonl"]
        .map((path) => `D\t${path}`)
        .sort(),
    );
    expect(staged.filter((line) => line.startsWith("A")).sort()).toEqual(
      [...plan.moves.map((move) => move.to), ...plan.splits[0]!.to.map((item) => item.path)]
        .map((path) => `A\t${path}`)
        .sort(),
    );
    expect(existsSync(join(f.execution, "jobs", "runs", `${JOB_RUN}.json`))).toBe(false);
    expect(
      readFileSync(
        join(f.execution, "reports/night-orchestrator/night-orchestrator-20261111T142811Z.md"),
        "utf8",
      ),
    ).toContain("id: prj-0001:night-orchestrator-report-20261111t142811594z\n");
    expect(
      readFileSync(join(f.execution, "reports/watch-scan/watch-scan-20261205T150000Z.md"), "utf8"),
    ).toContain("id: prj-0001:watch-scan-report-20261206\n");
    const failure = plan.moves.find((move) => move.kind === "routine-failure")!;
    const record = JSON.parse(readFileSync(join(f.root, failure.to), "utf8"));
    expect(`${record.run_id}.json`).toBe(failure.to.split("/").pop());
    expect(planRecordLayoutMigration(f.root, f.execution, "Asia/Tokyo")).toEqual({
      moves: [],
      splits: [],
      skipped: [],
    });
  });

  it("keeps the report ids so that wikilinks to the moved reports still resolve", () => {
    const f = fixture();
    f.git("-c", "commit.gpgsign=false", "commit", "-q", "-m", "legacy records");
    const plan = planRecordLayoutMigration(f.root, f.execution, "Asia/Tokyo");

    applyRecordLayoutMigration(f.root, plan);

    const entries = collectDocIndexEntries(f.root, f.root);
    expect(entries["prj-0001:watch-scan-report-20261206"]).toBe(
      "execution/reports/watch-scan/watch-scan-20261205T150000Z.md",
    );
    expect(entries["prj-0001:night-orchestrator-report-20261111t142811594z"]).toBe(
      "execution/reports/night-orchestrator/night-orchestrator-20261111T142811Z.md",
    );
  });

  it("refuses to split a watch log with a broken line", () => {
    const f = fixture();
    writeFileSync(join(f.execution, "watch/watch-events.jsonl"), "{broken\n", "utf8");

    const plan = planRecordLayoutMigration(f.root, f.execution, "UTC");

    expect(plan.splits).toEqual([]);
    expect(plan.skipped).toEqual([
      {
        path: "execution/watch/watch-events.jsonl",
        reason: "line 1 is not JSON; nothing was split",
      },
    ]);
  });
});
