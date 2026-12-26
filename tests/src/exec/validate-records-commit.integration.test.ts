import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { markPlannedRun } from "../../../src/exec/planned-run.js";
import {
  validateExecEventRecordsAtCommit,
  validateRunRecordLayoutAtCommit,
} from "../../../src/exec/validate-records-commit.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";
import { runRecordPaths } from "../../../src/shared/run-records.js";

const roots: string[] = [];

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "specdojo-record-layout-commit-test-"));
  roots.push(root);
  const executionPath = join(root, "execution");
  const write = (path: string, content = "{}\n") => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content, "utf8");
  };
  const git = (...args: string[]) => {
    const result = spawnSync("git", args, { cwd: root, encoding: "utf8", env: gitEnvironment() });
    if (result.status !== 0) throw new Error(result.stderr);
    return result.stdout.trim();
  };
  git("init", "-q");
  write(join(root, "README.md"), "# test\n");
  git("add", "-A");
  git("commit", "-q", "-m", "initial");
  const check = (commit = "HEAD") =>
    validateRunRecordLayoutAtCommit({ repoRoot: root, executionPath, commit });
  return { root, executionPath, write, git, check };
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("validateRunRecordLayoutAtCommit", () => {
  it("checks run and event path lengths relative to the committed tree", () => {
    const f = fixture();
    const run = runRecordPaths(
      f.executionPath,
      "schedule",
      "T-LONG-" + "a".repeat(110),
      "20261201T000000Z-aabbccdd",
    );
    f.write(run.plan);
    f.write(run.result);
    f.write(run.evidence);
    f.write(join(f.executionPath, "exec/events", `20261201T000000Z_${"x".repeat(140)}.json`));
    f.git("add", "-A");
    f.git("commit", "-q", "-m", "long paths");

    const issues = f.check();
    expect(issues).toHaveLength(4);
    expect(issues.every((issue) => issue.reason === "path-too-long")).toBe(true);
    expect(issues.some((issue) => issue.path.startsWith("execution/exec/events/"))).toBe(true);
    expect(issues.every((issue) => !issue.path.startsWith(f.root))).toBe(true);
  });

  it("reports a committed run that has only plan.md", () => {
    const f = fixture();
    const run = runRecordPaths(f.executionPath, "schedule", "T-A-doc-010", "run-1");
    f.write(run.plan, "# Plan\n");
    f.git("add", "-A");
    f.git("commit", "-q", "-m", "plan only");

    const issues = f.check();

    expect(issues.map((issue) => [issue.path, issue.reason])).toEqual([
      ["execution/runs/schedule/T-A-doc-010/run-1/evidence.json", "missing"],
      ["execution/runs/schedule/T-A-doc-010/run-1/result.md", "missing"],
    ]);
  });

  it("accepts a committed plan that exec plan marked, and judges the mark from the tree", () => {
    const f = fixture();
    const run = runRecordPaths(f.executionPath, "register", "PJR-PLAN", "run-1");
    const plan = "---\nspecdojo:\n  type: exec-plan\n---\n\n# Plan\n";
    f.write(run.plan, plan);
    markPlannedRun(run.plan);
    f.git("add", "-A");
    f.git("commit", "-q", "-m", "planned run");
    const planned = f.git("rev-parse", "HEAD");
    f.write(run.plan, plan);
    f.git("add", "-A");
    f.git("commit", "-q", "-m", "started run that lost its records");
    // The working tree goes back to the marked plan; the commit check must not read it.
    markPlannedRun(run.plan);

    expect(f.check(planned)).toEqual([]);
    expect(f.check()).toHaveLength(2);
  });

  it("passes a committed complete run and ignores uncommitted local runs and empty directories", () => {
    const f = fixture();
    const run = runRecordPaths(f.executionPath, "schedule", "T-A-doc-010", "run-1");
    for (const path of [run.plan, run.result, run.evidence]) f.write(path);
    f.git("add", "-A");
    f.git("commit", "-q", "-m", "complete run");
    const local = runRecordPaths(f.executionPath, "schedule", "T-A-doc-010", "run-2");
    f.write(local.plan, "# Plan\n");
    mkdirSync(runRecordPaths(f.executionPath, "register", "PJR-AAAA", "run-3").directory, {
      recursive: true,
    });

    expect(f.check()).toEqual([]);
  });

  it("checks the given revision, not the latest one", () => {
    const f = fixture();
    const run = runRecordPaths(f.executionPath, "schedule", "T-A-doc-010", "run-1");
    f.write(run.plan, "# Plan\n");
    f.git("add", "-A");
    f.git("commit", "-q", "-m", "plan only");
    const broken = f.git("rev-parse", "HEAD");
    for (const path of [run.result, run.evidence]) f.write(path);
    f.git("add", "-A");
    f.git("commit", "-q", "-m", "complete");

    expect(f.check()).toEqual([]);
    expect(f.check(broken)).toHaveLength(2);
  });

  it("accepts a committed human result read from the tree", () => {
    const f = fixture();
    const run = runRecordPaths(f.executionPath, "schedule", "T-A-doc-140", "T-A-doc-140");
    f.write(run.result, "---\nspecdojo:\n  execution: human\n---\n\n# Result\n");
    f.git("add", "-A");
    f.git("commit", "-q", "-m", "human result");

    expect(f.check()).toEqual([]);
  });

  it("judges a stopped run from the committed pipeline state, not the working tree", () => {
    const f = fixture();
    const run = runRecordPaths(f.executionPath, "register", "PJR-STOP", "run-1");
    const state = (statuses: Record<string, string>) =>
      JSON.stringify({
        schema_version: 1,
        stages: Object.fromEntries(
          Object.entries(statuses).map(([stage, status]) => [stage, { status }]),
        ),
      });
    f.write(run.plan, "# Plan\n");
    f.write(run.result, "# Result\n");
    f.write(run.state, state({ prepare: "succeeded", executor: "blocked", reporter: "pending" }));
    f.git("add", "-A");
    f.git("commit", "-q", "-m", "stopped run");
    const stopped = f.git("rev-parse", "HEAD");
    f.write(run.state, state({ executor: "succeeded", reporter: "succeeded" }));
    f.git("add", "-A");
    f.git("commit", "-q", "-m", "succeeded without evidence");
    // The working tree goes back to the stopped state; the commit check must not read it.
    f.write(run.state, state({ executor: "blocked" }));

    expect(f.check(stopped)).toEqual([]);
    expect(f.check().map((issue) => [issue.path, issue.reason])).toEqual([
      ["execution/runs/register/PJR-STOP/run-1/evidence.json", "missing"],
    ]);
  });

  it("judges an old Job run holding only job-run.json from the committed state", () => {
    const f = fixture();
    const item = join(f.executionPath, "runs", "job", "job-grade-kata");
    const trial = join(item, "20260908T132818016Z-0c80e6ee");
    for (const name of ["plan.md", "result.md", "evidence.json"]) f.write(join(trial, name));
    const state = join(item, "20260908T132015Z-af81b6da6930", "job-run.json");
    f.write(
      state,
      JSON.stringify({
        result_ref: "runs/job/job-grade-kata/20260908T132818016Z-0c80e6ee/result.md",
      }),
    );
    f.git("add", "-A");
    f.git("commit", "-q", "-m", "old Job run");
    const old = f.git("rev-parse", "HEAD");
    f.write(state, JSON.stringify({ state: "failed" }));
    f.git("add", "-A");
    f.git("commit", "-q", "-m", "state without trial reference");
    // The working tree goes back to the referencing state; the commit check must not read it.
    f.write(
      state,
      JSON.stringify({
        result_ref: "runs/job/job-grade-kata/20260908T132818016Z-0c80e6ee/result.md",
      }),
    );

    expect(f.check(old)).toEqual([]);
    expect(f.check().map((issue) => [issue.path, issue.reason])).toEqual(
      ["evidence.json", "plan.md", "result.md"].map((name) => [
        `execution/runs/job/job-grade-kata/20260908T132015Z-af81b6da6930/${name}`,
        "missing",
      ]),
    );
  });

  it("reports a committed runtime lock", () => {
    const f = fixture();
    f.write(join(f.executionPath, "exec", ".locks", "scheduler.lock", "owner.json"));
    f.git("add", "-A");
    f.git("commit", "-q", "-m", "lock");

    expect(f.check().map((issue) => issue.reason)).toContain("lock-not-ignored");
  });

  it("checks the committed event contents, not the working tree", () => {
    const f = fixture();
    const name = "20261201T000000Z_indie_T-A-doc-010_claim_0011aabb.json";
    const event = { v: 1, ts: "2026-12-01T00:00:00Z", type: "claim", task_id: "T-A-doc-010" };
    const eventPath = join(f.executionPath, "exec", "events", name);
    f.write(eventPath, JSON.stringify(event));
    f.git("add", "-A");
    f.git("commit", "-q", "-m", "event without by and msg");
    const broken = f.git("rev-parse", "HEAD");
    f.write(eventPath, JSON.stringify({ ...event, by: "indie", msg: "start" }));
    f.git("add", "-A");
    f.git("commit", "-q", "-m", "fixed event");
    f.write(eventPath, "{");

    const check = (commit: string) =>
      validateExecEventRecordsAtCommit({
        repoRoot: f.root,
        executionPath: f.executionPath,
        commit,
      });

    expect(check(broken)).toEqual([
      expect.objectContaining({
        path: `execution/exec/events/${name}`,
        reason: "invalid-event",
        message: expect.stringContaining("must have required property 'by'"),
      }),
    ]);
    expect(check("HEAD")).toEqual([]);
  });

  it("checks the place of committed events in task directories", () => {
    const f = fixture();
    const event = {
      v: 1,
      ts: "2026-12-01T00:00:00Z",
      type: "claim",
      task_id: "T-A-doc-010",
      by: "indie",
      msg: "start",
    };
    const events = join(f.executionPath, "exec", "events");
    f.write(join(events, "T-A-doc-010", "20261201T000000Z-0011aabb.json"), JSON.stringify(event));
    f.write(join(events, "T-A-doc-010", "20261201T000000Z-d76d-1.json"), JSON.stringify(event));
    f.write(join(events, "T-B-doc-010", "20261201T000000Z-0011aabb.json"), JSON.stringify(event));
    f.git("add", "-A");
    f.git("commit", "-q", "-m", "events in task directories");

    const issues = validateExecEventRecordsAtCommit({
      repoRoot: f.root,
      executionPath: f.executionPath,
      commit: "HEAD",
    });

    expect(issues.map((issue) => [issue.path, issue.reason])).toEqual([
      ["execution/exec/events/T-B-doc-010/20261201T000000Z-0011aabb.json", "event-filename"],
    ]);
  });

  it("rejects an unknown revision with its name", () => {
    const f = fixture();

    expect(() => f.check("no-such-revision")).toThrow(/no-such-revision/);
  });
});
