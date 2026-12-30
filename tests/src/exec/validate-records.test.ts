import { Command } from "commander";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerExecCommands } from "../../../src/exec/commands.js";
import { validateRunRecordLayout } from "../../../src/exec/validate-records.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";
import { runRecordPaths } from "../../../src/shared/run-records.js";

const slashRelative = (from: string, to: string): string =>
  relative(from, to).replaceAll("\\", "/");

const roots: string[] = [];
const originalCwd = process.cwd();
const envKeys = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"];
const originalEnv = envKeys.map((key) => [key, process.env[key]] as const);
const originalExitCode = process.exitCode;
function fixture() {
  const root = mkdtempSync(join(tmpdir(), "specdojo-record-layout-"));
  roots.push(root);
  const executionPath = join(root, "execution");
  const routinesPath = join(root, "custom-routines");
  const options = { repoRoot: root, executionPath, routinesPath };
  const write = (path: string, content = "{}") => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  };
  const git = (...args: string[]) => {
    const result = spawnSync("git", args, { cwd: root, encoding: "utf8", env: gitEnvironment() });
    if (result.status !== 0) throw new Error(result.stderr);
    return result.stdout;
  };
  git("init", "-q");
  return { ...options, options, write, git, check: () => validateRunRecordLayout(options) };
}
afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = originalExitCode;
  for (const [key, value] of originalEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  vi.restoreAllMocks();
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("run record layout audit", () => {
  it("accepts 160 characters and rejects 161 for runs and events, independently of checkout depth", () => {
    const f = fixture();
    const run = runRecordPaths(
      f.executionPath,
      "schedule",
      "T-A-doc-010",
      "20261201T000000Z-aabbccdd",
    );
    f.write(run.plan);
    f.write(run.result);
    f.write(run.evidence);
    const prefix = relative(f.repoRoot, run.directory).length + 1;
    f.write(join(run.directory, "x".repeat(160 - prefix)));
    const longRun = join(run.directory, "y".repeat(161 - prefix));
    f.write(longRun);
    const events = join(f.executionPath, "exec", "events");
    const eventPrefix = relative(f.repoRoot, events).length + 1;
    f.write(join(events, "x".repeat(160 - eventPrefix)));
    const longEvent = join(events, "y".repeat(161 - eventPrefix));
    f.write(longEvent);
    expect(f.check().map(({ path, reason }) => [path, reason])).toEqual([
      // Issues report repository-relative paths with `/` separators.
      [slashRelative(f.repoRoot, longEvent), "path-too-long"],
      [slashRelative(f.repoRoot, longRun), "path-too-long"],
    ]);
  });

  it("exempts dated historical paths and old result start times but enforces the cutoff", () => {
    const f = fixture();
    const writeRun = (name: string, startedAt?: string) => {
      const run = runRecordPaths(f.executionPath, "schedule", "T-LONG-" + "a".repeat(110), name);
      f.write(run.plan);
      f.write(run.result, startedAt ? `---\nspecdojo:\n  started_at: "${startedAt}"\n---\n` : "{}");
      return run;
    };
    writeRun("20261130T235959Z-aabbccdd");
    writeRun("20261130T235959123Z-aabbccdd");
    writeRun("old-human", "2026-11-30T23:59:59Z");
    const oldUnquoted = writeRun("old-unquoted");
    f.write(oldUnquoted.result, "---\nspecdojo:\n  started_at: 2026-11-30T23:59:59Z\n---\n");
    f.write(join(f.executionPath, "exec/events", `20261130T235959Z_${"x".repeat(140)}.json`));
    expect(f.check()).toEqual([]);
    const fresh = writeRun("new-human", "2026-12-01T00:00:00.001Z");
    expect(
      f
        .check()
        .filter((issue) => issue.reason === "path-too-long")
        .map((issue) => issue.path),
    ).toEqual([slashRelative(f.repoRoot, fresh.result)]);
    f.write(fresh.result, "malformed metadata");
    expect(f.check().some((issue) => issue.reason === "path-too-long")).toBe(true);
  });

  it("accepts all origins, review/attempt logs and independent record trees without findings", () => {
    const f = fixture();
    for (const origin of ["register", "schedule", "job"] as const) {
      const paths = runRecordPaths(f.executionPath, origin, "item", "run-review");
      for (const path of [
        paths.plan,
        paths.result,
        paths.evidence,
        paths.state,
        paths.log("executor.log"),
        paths.log("parent-validation-attempt-1-lint.log"),
        paths.log("evidence.attempt-1.json"),
        paths.log("pipeline-state.attempt-1.json"),
        paths.log("integrate.log"),
      ])
        f.write(path);
    }
    for (const path of [
      "grade/results/result.md",
      "grade/generated/runs/grade-plan.md",
      "grade/generated/runs/grade-reporter-plan.md",
      "grade/generated/runs/pipeline-state.json",
      "jobs/runs/run.json",
      "exec/events/event.json",
      "exec/trials/trial/plan.md",
      "exec/trials/trial/executor.log",
      "generated/report.md",
      "conventions/hash.txt",
      "routines/failures/routine/run.json",
    ]) {
      f.write(join(f.executionPath, path));
    }
    expect(f.check()).toEqual([]);
  });

  it.each(["register", "schedule", "job"] as const)(
    "accepts pre-evidence and consolidated historical runs for %s",
    (origin) => {
      const f = fixture();
      const latest = runRecordPaths(f.executionPath, origin, "item", "latest");
      f.write(latest.plan);
      f.write(latest.result);
      // State/evidence contents are deliberately invalid: layout checks only their presence.
      for (const run of ["earlier-1", "earlier-2"]) {
        const earlier = runRecordPaths(f.executionPath, origin, "item", run);
        f.write(earlier.evidence, "not JSON");
        f.write(earlier.state, "not JSON");
        f.write(earlier.log("executor.log"));
      }
      expect(f.check()).toEqual([]);
    },
  );

  it("accepts both the short run directory and the legacy one that repeats the item ID", () => {
    const f = fixture();
    const item = join(f.executionPath, "runs", "register", "PJR-AB12");
    for (const run of ["20261130T134900Z-6fa94ebb", "pjr-ab12-20261129T010203Z-aabbccdd"]) {
      f.write(join(item, run, "plan.md"));
      f.write(join(item, run, "result.md"));
      f.write(join(item, run, "parent-validation-metrics.jsonl"));
    }
    expect(f.check()).toEqual([]);
  });

  it("accepts legacy trees without requiring evidence or pairs", () => {
    const f = fixture();
    for (const path of [
      "exec/plans/old-plan.md",
      "exec/plans/done/archived-plan.md",
      "exec/results/other-result.md",
      "exec/evidence/item/run/pipeline-state.json",
    ])
      f.write(join(f.executionPath, path));
    expect(f.check()).toEqual([]);
  });

  it.each([
    { files: ["plan.md"] },
    { files: ["result.md"] },
    { files: ["pipeline-state.json"] },
    { files: ["integrate.log", "pipeline-state.json"] },
    { files: ["plan.md", "result.md", "pipeline-state.json"] },
    { files: ["evidence.json", "pipeline-state.json"] },
    { files: ["plan.md", "evidence.json", "pipeline-state.json"] },
    { files: ["result.md", "evidence.json", "pipeline-state.json"] },
  ])("does not exempt incomplete records $files", ({ files }) => {
    const f = fixture();
    const paths = runRecordPaths(f.executionPath, "register", "item", "run");
    for (const file of files) f.write(join(paths.directory, file));
    expect(
      f
        .check()
        .filter((issue) => issue.reason === "missing")
        .map((issue) => issue.path),
    ).toEqual(
      ["evidence.json", "plan.md", "result.md"]
        .filter((name) => !files.includes(name))
        .map((name) => slashRelative(f.repoRoot, join(paths.directory, name))),
    );
  });

  it("accepts a run of which only the logs are left on this machine", () => {
    const f = fixture();
    const paths = runRecordPaths(f.executionPath, "register", "item", "run");
    for (const file of ["executor.log", "integrate.log", "parent-validation-metrics.jsonl"])
      f.write(join(paths.directory, file));
    expect(f.check()).toEqual([]);
    // Any other file makes it a record again.
    f.write(join(paths.directory, "handoff.json"));
    expect(f.check().map((issue) => issue.reason)).toEqual(["missing", "missing", "missing"]);
  });

  it("does not need the files that log_refs point to", () => {
    const f = fixture();
    const paths = runRecordPaths(f.executionPath, "register", "item", "run");
    f.write(paths.plan, "# Plan\n");
    f.write(paths.result, "# Result\n");
    f.write(paths.state);
    f.write(
      paths.evidence,
      JSON.stringify({
        log_refs: [
          { kind: "agent-output-excerpt", path: slashRelative(f.repoRoot, paths.log("a.log")) },
        ],
      }),
    );
    expect(f.check()).toEqual([]);
  });

  it("requires a complete pair in a valid sibling run of the same item and origin", () => {
    const f = fixture();
    const paths = runRecordPaths(f.executionPath, "register", "item", "run");
    f.write(paths.evidence);
    f.write(paths.state);
    for (const pair of [
      runRecordPaths(f.executionPath, "register", "other-item", "paired").directory,
      runRecordPaths(f.executionPath, "schedule", "item", "paired").directory,
      join(dirname(paths.directory), "invalid run"),
    ]) {
      f.write(join(pair, "plan.md"));
      f.write(join(pair, "result.md"));
    }
    f.write(join(dirname(paths.directory), "only-plan", "plan.md"));
    f.write(join(dirname(paths.directory), "only-result", "result.md"));
    expect(
      f
        .check()
        .filter((issue) => issue.path.startsWith(slashRelative(f.repoRoot, paths.directory))),
    ).toHaveLength(2);
  });

  it("reports exact missing paths, including runs containing only state or logs and empty runs", () => {
    const f = fixture();
    const paths = runRecordPaths(f.executionPath, "register", "PJR-TEST", "run-1");
    f.write(paths.plan);
    expect(f.check()).toEqual(
      [paths.evidence, paths.result].map((path) => ({
        path: slashRelative(f.repoRoot, path),
        reason: "missing",
        message: "required run record is missing or not a regular file",
      })),
    );
    rmSync(paths.plan);
    for (const path of [paths.state, paths.log("executor.log")]) f.write(path);
    expect(f.check().filter((issue) => issue.reason === "missing")).toHaveLength(3);
    rmSync(paths.directory, { recursive: true });
    mkdirSync(paths.directory, { recursive: true });
    expect(f.check()).toHaveLength(3);
  });

  // The shape of prj-0002 PJR-AEDP / PJR-TC7V: the executor stopped and the run was never integrated.
  const stoppedState = (statuses: Record<string, string>) =>
    JSON.stringify({
      schema_version: 1,
      stages: Object.fromEntries(
        Object.entries(statuses).map(([stage, status]) => [stage, { status }]),
      ),
    });

  it.each([
    {
      name: "executor blocked",
      stages: { prepare: "succeeded", executor: "blocked", reporter: "pending" },
    },
    {
      name: "reporter failed",
      stages: { prepare: "succeeded", executor: "succeeded", reporter: "failed" },
    },
  ])("accepts a stopped run without evidence when $name", ({ stages }) => {
    const f = fixture();
    const paths = runRecordPaths(f.executionPath, "register", "PJR-STOP", "run-1");
    f.write(paths.plan);
    f.write(paths.result);
    f.write(paths.state, stoppedState(stages));

    expect(f.check()).toEqual([]);
  });

  it.each([
    {
      name: "every stage succeeded",
      state: stoppedState({ executor: "succeeded", reporter: "succeeded" }),
    },
    {
      name: "a stage is still running",
      state: stoppedState({ executor: "blocked", reporter: "running" }),
    },
    { name: "the state is not JSON", state: "{ broken" },
    { name: "the state has no stages", state: "{}" },
  ])("still reports missing evidence when $name", ({ state }) => {
    const f = fixture();
    const paths = runRecordPaths(f.executionPath, "register", "PJR-STOP", "run-1");
    f.write(paths.plan);
    f.write(paths.result);
    f.write(paths.state, state);

    expect(f.check()).toEqual([
      {
        path: slashRelative(f.repoRoot, paths.evidence),
        reason: "missing",
        message: "required run record is missing or not a regular file",
      },
    ]);
  });

  it("does not exempt a stopped state when plan or result is missing", () => {
    const f = fixture();
    const paths = runRecordPaths(f.executionPath, "register", "PJR-STOP", "run-1");
    f.write(paths.plan);
    f.write(paths.state, stoppedState({ executor: "blocked" }));

    expect(f.check().map((issue) => issue.path)).toEqual(
      [paths.evidence, paths.result].map((path) => slashRelative(f.repoRoot, path)),
    );
  });

  it("accepts an old Job run holding only job-run.json that points at a trial in another directory", () => {
    const f = fixture();
    const item = join(f.executionPath, "runs", "job", "job-grade-kata");
    const trial = join(item, "20260908T132818016Z-0c80e6ee");
    f.write(join(trial, "plan.md"));
    f.write(join(trial, "result.md"));
    f.write(join(trial, "evidence.json"));
    const resultRef = "runs/job/job-grade-kata/20260908T132818016Z-0c80e6ee/result.md";
    const writeState = (run: string, state: Record<string, unknown>) => {
      const path = join(item, run, "job-run.json");
      f.write(path, JSON.stringify(state));
      return path;
    };
    writeState("20260908T132015Z-af81b6da6930", {
      plan_ref: "runs/job/job-grade-kata/20260908T132818016Z-0c80e6ee/plan.md",
      result_ref: resultRef,
    });
    writeState("20260908T133429Z-3af1683afadd", { attempts: [{ result_ref: resultRef }] });
    // Without a reference to an existing trial elsewhere, the run still lacks its records.
    const unreferenced = writeState("20260909T145142Z-f1b984254569", { state: "failed" });
    const missingRef = writeState("20260910T070000Z-e70a4c501f50", {
      result_ref: "runs/job/job-grade-kata/20260101T000000Z-00000000/result.md",
    });
    const selfRef = writeState("20260911T070000Z-7a191fc49921", {
      result_ref: "runs/job/job-grade-kata/20260911T070000Z-7a191fc49921/result.md",
    });

    expect(f.check().map((issue) => [issue.path, issue.reason])).toEqual(
      [unreferenced, missingRef, selfRef].flatMap((state) =>
        ["evidence.json", "plan.md", "result.md"].map((name) => [
          slashRelative(f.repoRoot, join(dirname(state), name)),
          "missing",
        ]),
      ),
    );
  });

  it("does not accept a state-only directory outside the job origin", () => {
    const f = fixture();
    const trial = runRecordPaths(f.executionPath, "register", "PJR-OLD", "run-1");
    f.write(trial.plan);
    f.write(trial.result);
    f.write(trial.evidence);
    const other = runRecordPaths(f.executionPath, "register", "PJR-OLD", "run-2");
    f.write(
      join(other.directory, "job-run.json"),
      JSON.stringify({ result_ref: "runs/register/PJR-OLD/run-1/result.md" }),
    );

    expect(f.check().map((issue) => issue.path)).toEqual(
      [other.evidence, other.plan, other.result].map((path) => slashRelative(f.repoRoot, path)),
    );
  });

  it("exec validate --records-only accepts a stopped run and rejects a succeeded run without evidence", async () => {
    const f = fixture();
    for (const key of envKeys) delete process.env[key];
    f.write(
      join(f.repoRoot, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: "test",
        projects: { test: { execution_path: "execution" } },
      }),
    );
    const paths = runRecordPaths(f.executionPath, "register", "PJR-STOP", "run-1");
    f.write(paths.plan);
    f.write(paths.result);
    f.write(
      paths.state,
      stoppedState({ prepare: "succeeded", executor: "blocked", reporter: "pending" }),
    );
    process.chdir(f.repoRoot);
    let output = "";
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      output += String(chunk);
      return true;
    });
    vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const run = async () => {
      const program = new Command();
      registerExecCommands(program);
      await program.parseAsync([
        "node",
        "specdojo",
        "exec",
        "validate",
        "--project",
        "test",
        "--records-only",
      ]);
    };

    await run();
    expect(process.exitCode).toBe(0);
    expect(output).not.toContain("ERROR:");

    f.write(paths.state, stoppedState({ executor: "succeeded", reporter: "succeeded" }));
    output = "";
    await run();
    expect(process.exitCode).toBe(1);
    expect(output).toContain(
      "ERROR: execution/runs/register/PJR-STOP/run-1/evidence.json: [missing]",
    );
  });

  it("exempts explicit human results, but not missing or malformed metadata", () => {
    const f = fixture();
    const paths = runRecordPaths(f.executionPath, "schedule", "T-HUMAN", "run-1");
    f.write(paths.result, "---\nspecdojo:\n  execution: human\n---\n");
    expect(f.check()).toEqual([]);
    f.write(paths.result, "---\nspecdojo: [\n---\n");
    expect(f.check()).toHaveLength(2);
  });

  it("rejects unknown-origin, shallow, nested and stray execution records", () => {
    const f = fixture();
    const paths = [
      "runs/other/item/run/plan.md",
      "runs/register/plan.md",
      "runs/register/item/run/nested/evidence.json",
      "runs/register/item/run with spaces/plan.md",
      "loose/evidence.json",
      "executor.log",
      "pipeline-state.json",
    ];
    for (const path of paths) f.write(join(f.executionPath, path));
    const findings = f.check().filter((issue) => issue.reason === "misplaced");
    for (const path of paths)
      expect(findings).toContainEqual(
        expect.objectContaining({
          path: `execution/${path}`,
          message: expect.any(String),
        }),
      );
  });

  // Creating a symbolic link needs administrator rights or developer mode on Windows.
  it.skipIf(process.platform === "win32")(
    "does not accept a directory or symlink in place of a required record",
    () => {
      const f = fixture();
      const paths = runRecordPaths(f.executionPath, "register", "PJR-TEST", "run-1");
      mkdirSync(paths.plan, { recursive: true });
      f.write(join(f.repoRoot, "outside.json"));
      symlinkSync(join(f.repoRoot, "outside.json"), paths.evidence);
      f.write(paths.result);
      expect(f.check().filter((issue) => issue.reason === "missing")).toHaveLength(2);
      expect(f.check().filter((issue) => issue.reason === "misplaced")).toHaveLength(2);
    },
  );

  it("detects unignored and tracked locks, accepts ignored locks, and catches negated rules", () => {
    const f = fixture();
    const execLock = join(f.executionPath, "exec/.locks/exec-run.lock/owner.json");
    const routineLock = join(f.routinesPath, ".locks/routine-run.lock/owner.json");
    f.write(execLock);
    f.write(routineLock);
    expect(f.check().some((issue) => issue.path.endsWith("exec-run.lock/owner.json"))).toBe(true);
    expect(f.check().some((issue) => issue.path.startsWith("custom-routines/.locks"))).toBe(true);
    f.write(join(f.repoRoot, ".gitignore"), "execution/exec/.locks/\ncustom-routines/.locks/\n");
    expect(f.check()).toEqual([]);
    f.git("add", "-f", "execution/exec/.locks/exec-run.lock/owner.json");
    expect(f.check()).toContainEqual(
      expect.objectContaining({
        path: "execution/exec/.locks/exec-run.lock/owner.json",
        reason: "lock-not-ignored",
      }),
    );
    f.write(
      join(f.repoRoot, ".gitignore"),
      "custom-routines/.locks/*\n!custom-routines/.locks/routine-run.lock/\n",
    );
    expect(f.check().some((issue) => issue.path.startsWith("custom-routines/.locks"))).toBe(true);
  });

  it("ignores empty lock directory trees but checks them once they contain files", () => {
    const f = fixture();
    const locks = [
      join(f.executionPath, "exec/.locks/exec-run.lock/nested"),
      join(f.routinesPath, ".locks/routine-run.lock/nested"),
    ];
    for (const lock of locks) mkdirSync(lock, { recursive: true });
    expect(f.check()).toEqual([]);
    for (const lock of locks) f.write(join(lock, "owner.json"));
    for (const lock of locks)
      expect(f.check()).toContainEqual(
        expect.objectContaining({
          path: slashRelative(f.repoRoot, join(lock, "owner.json")),
          reason: "lock-not-ignored",
        }),
      );
  });

  it("reports failure to query Git rather than silently accepting locks", () => {
    const f = fixture();
    f.write(join(f.executionPath, "exec/.locks/owner.json"));
    rmSync(join(f.repoRoot, ".git"), { recursive: true });
    expect(f.check()).toContainEqual(expect.objectContaining({ reason: "git-check-failed" }));
  });

  it.each([{ flags: [] }, { flags: ["--records-only"] }])(
    "exec validate $flags returns failure with path and reason",
    async ({ flags }) => {
      const f = fixture();
      for (const key of envKeys) delete process.env[key];
      f.write(
        join(f.repoRoot, ".specdojo/specdojo.config.json"),
        JSON.stringify({
          version: 1,
          current_project: "test",
          external_projects: { customer: { path: "../missing-external", project_id: "remote" } },
          projects: {
            test: {
              schedule_path: "schedule",
              execution_path: "execution",
              routines_path: "custom-routines",
            },
          },
        }),
      );
      mkdirSync(join(f.repoRoot, "schedule"));
      const paths = runRecordPaths(f.executionPath, "register", "PJR-TEST", "run-1");
      f.write(paths.plan);
      f.write(join(f.routinesPath, ".locks/routine-run.lock/owner.json"));
      const longEvent = `execution/exec/events/20261201T000000Z_${"x".repeat(140)}.json`;
      f.write(join(f.repoRoot, longEvent));
      process.chdir(f.repoRoot);
      let output = "";
      vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
        output += String(chunk);
        return true;
      });
      const run = async (scope: string[]) => {
        const program = new Command();
        registerExecCommands(program);
        await program.parseAsync(["node", "specdojo", "exec", "validate", ...scope]);
      };
      await run(flags);
      expect(output).toContain(`${longEvent}: [path-too-long]`);
      expect(process.exitCode).toBe(1);
      expect(output).toContain("execution/runs/register/PJR-TEST/run-1/result.md: [missing]");
      expect(output).toContain("custom-routines/.locks");
      expect(output).toContain(
        `${flags.length ? "ERROR:" : "WARN: "} execution/runs/register/PJR-TEST/run-1/result.md: [missing]`,
      );

      rmSync(join(f.routinesPath, ".locks"), { recursive: true });
      rmSync(join(f.repoRoot, longEvent));
      output = "";
      await run(flags);
      expect(process.exitCode).toBe(flags.length ? 1 : 0);
      expect(output).not.toContain(flags.length ? "WARN:" : "ERROR:");

      f.write(join(f.executionPath, "loose-plan.md"));
      output = "";
      await run(flags);
      expect(process.exitCode).toBe(1);
      expect(output).toContain(
        `${flags.length ? "ERROR: " : "- "}execution/loose-plan.md: [misplaced]`,
      );
      rmSync(join(f.executionPath, "loose-plan.md"));

      // Startup/resume must tolerate partial records and live locks, while still
      // rejecting invalid events.
      f.write(join(f.routinesPath, ".locks/routine-run.lock/owner.json"));
      output = "";
      await run(["--schedule-only"]);
      expect(process.exitCode).toBe(0);
      expect(output).not.toContain("[missing]");
      expect(output).not.toContain("lock-not-ignored");
      const invalidEvent = join(f.executionPath, "exec/events/invalid.json");
      f.write(invalidEvent, "{");
      output = "";
      await run(["--schedule-only"]);
      expect(process.exitCode).toBe(1);
      expect(output).toContain("failed to parse JSON");
      rmSync(invalidEvent);

      f.write(paths.result);
      f.write(paths.evidence);
      rmSync(join(f.routinesPath, ".locks"), { recursive: true });
      output = "";
      await run(flags);
      expect(process.exitCode).toBe(0);
      expect(output).not.toContain("[missing]");

      f.write(join(f.routinesPath, ".locks/owner.json"));
      rmSync(join(f.repoRoot, ".git"), { recursive: true });
      output = "";
      await run(flags);
      expect(process.exitCode).toBe(1);
      expect(output).toContain(
        `${flags.length ? "ERROR: " : "- "}custom-routines/.locks: [git-check-failed]`,
      );
    },
  );

  it("exec validate --records-only ignores missing repos of both the target and another project", async () => {
    const f = fixture();
    for (const key of envKeys) delete process.env[key];
    f.write(
      join(f.repoRoot, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: "test",
        projects: {
          test: {
            execution_path: "execution",
            repos: [{ name: "app1", path: "missing-app1" }],
          },
          other: { repos: [{ name: "app2", path: "missing-app2" }] },
        },
      }),
    );
    const paths = runRecordPaths(f.executionPath, "register", "PJR-TEST", "run-1");
    for (const path of [paths.plan, paths.result, paths.evidence]) f.write(path);
    process.chdir(f.repoRoot);
    let output = "";
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      output += String(chunk);
      return true;
    });
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const run = async () => {
      const program = new Command();
      registerExecCommands(program);
      await program.parseAsync([
        "node",
        "specdojo",
        "exec",
        "validate",
        "--project",
        "test",
        "--records-only",
      ]);
    };

    await run();
    expect(process.exitCode).toBe(0);
    expect(stderr.mock.calls.map(([chunk]) => String(chunk)).join("")).toContain(
      'projects.other.repos[0].path "missing-app2" does not exist',
    );
    expect(stderr.mock.calls.map(([chunk]) => String(chunk)).join("")).toContain(
      'projects.test.repos[0].path "missing-app1" does not exist',
    );
    expect(output).not.toContain("ERROR:");

    rmSync(paths.result);
    output = "";
    await run();
    expect(process.exitCode).toBe(1);
    expect(output).toContain("execution/runs/register/PJR-TEST/run-1/result.md: [missing]");
  });

  it("exec validate --records-only rejects events that break the schema or the file name rule", async () => {
    const f = fixture();
    for (const key of envKeys) delete process.env[key];
    f.write(
      join(f.repoRoot, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: "test",
        projects: { test: { execution_path: "execution" } },
      }),
    );
    const events = join(f.executionPath, "exec", "events");
    const event = {
      v: 1,
      ts: "2026-12-01T00:00:00Z",
      type: "claim",
      task_id: "T-A-doc-010",
      by: "indie",
      msg: "start",
    };
    f.write(
      join(events, "20261201T000000Z_indie_T-A-doc-010_claim_0011aabb.json"),
      JSON.stringify(event),
    );
    // PJR-G2CC: new events live in the task directory next to legacy flat events.
    f.write(
      join(events, "T-A-doc-010", "20261201T000000Z-0011aabb.json"),
      JSON.stringify({ ...event, type: "note" }),
    );
    process.chdir(f.repoRoot);
    let output = "";
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      output += String(chunk);
      return true;
    });
    const run = async () => {
      const program = new Command();
      registerExecCommands(program);
      await program.parseAsync(["node", "specdojo", "exec", "validate", "--records-only"]);
    };

    await run();
    expect(process.exitCode).toBe(0);

    f.write(
      join(events, "20261201T000000Z_indie_T-A-doc-010_block_0011aabb.json"),
      JSON.stringify(event),
    );
    f.write(
      join(events, "20261201T000001Z_indie_T-A-doc-010_complete_0011aabb.json"),
      JSON.stringify({ ...event, v: 2, ts: "2026-12-01T00:00:01Z", type: "complete" }),
    );
    output = "";
    await run();
    expect(process.exitCode).toBe(1);
    expect(output).toContain(
      "ERROR: execution/exec/events/20261201T000000Z_indie_T-A-doc-010_block_0011aabb.json: [event-filename]",
    );
    expect(output).toContain(
      "ERROR: execution/exec/events/20261201T000001Z_indie_T-A-doc-010_complete_0011aabb.json: [invalid-event]",
    );
  });

  it("rejects conflicting validation scopes", async () => {
    const program = new Command();
    program.exitOverride().configureOutput({ writeErr: () => {} });
    registerExecCommands(program);
    await expect(
      program.parseAsync([
        "node",
        "specdojo",
        "exec",
        "validate",
        "--schedule-only",
        "--records-only",
      ]),
    ).rejects.toMatchObject({ code: "commander.conflictingOption" });
  });
});
