import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Ajv2020 as Ajv2020Class } from "ajv/dist/2020.js";
import type { FormatsPlugin } from "ajv-formats";
import { load as loadYaml } from "../../../src/shared/yaml.js";
import {
  ROUTINE_BUSY_RETRY_LIMIT,
  aggregateRoutineActionResults,
  appendRoutineRunHistory,
  buildJobRunArgs,
  buildRoutineRunHistoryEntry,
  buildSpecdojoActionArgs,
  cronOccurrences,
  describeJobActionReview,
  executeRoutineActions,
  formatRoutineLastRun,
  isRoutineDue,
  isoWeek,
  loadRoutines,
  parseIntervalMs,
  parseRoutineDoc,
  recordRoutineCompletion,
  recordRoutineStart,
  routineActionKindLabel,
  settleRoutineSkip,
  type RoutineDoc,
  type RoutineExecutionResult,
  type RoutineRunHistoryEntry,
  type RoutineSkipReason,
} from "../../../src/routine/routine.js";

describe("appendRoutineRunHistory", () => {
  it("1 実行を JSON Lines の1行として追記する", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "specdojo-routine-history-"));
    const runsPath = path.join(dir, "generated", "routine-runs.jsonl");
    try {
      appendRoutineRunHistory(runsPath, {
        version: 1,
        routine_id: "rtn-dashboard-refresh",
        scheduled_for: "2026-09-19T20:00:00.000Z",
        started_at: "2026-09-19T20:00:01Z",
        completed_at: "2026-09-19T20:00:03Z",
        result: "success",
        job_run_ids: ["JBR-dashboard-abc123"],
      });
      appendRoutineRunHistory(runsPath, {
        version: 1,
        routine_id: "rtn-dashboard-refresh",
        scheduled_for: "2026-09-20T20:00:00.000Z",
        started_at: "2026-09-20T20:00:01Z",
        completed_at: "2026-09-20T20:00:03Z",
        result: "skipped",
        job_run_ids: [],
      });

      const lines = (await readFile(runsPath, "utf8")).trim().split("\n");
      expect(lines).toHaveLength(2);
      expect(JSON.parse(lines[0])).toMatchObject({
        routine_id: "rtn-dashboard-refresh",
        result: "success",
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

function makeRoutine(overrides: Partial<RoutineDoc> = {}): RoutineDoc {
  return {
    id: "rtn-sample",
    interval: "1d",
    action: { kind: "job", job: "job-sample" },
    ...overrides,
  };
}

describe("parseIntervalMs", () => {
  it("m / h / d / w の単位をミリ秒へ変換する", () => {
    expect(parseIntervalMs("30m")).toBe(30 * 60_000);
    expect(parseIntervalMs("6h")).toBe(6 * 3_600_000);
    expect(parseIntervalMs("1d")).toBe(86_400_000);
    expect(parseIntervalMs("2w")).toBe(2 * 604_800_000);
  });

  it("不正な形式はエラーを投げる", () => {
    expect(() => parseIntervalMs("0m")).toThrow(/Invalid interval/);
    expect(() => parseIntervalMs("1x")).toThrow(/Invalid interval/);
    expect(() => parseIntervalMs("daily")).toThrow(/Invalid interval/);
  });
});

describe("isRoutineDue", () => {
  const now = new Date("2026-07-10T12:00:00Z");

  it("last_run が無ければ due になる", () => {
    expect(isRoutineDue(makeRoutine(), undefined, now)).toBe(true);
  });

  it("interval 経過後は due になる", () => {
    expect(isRoutineDue(makeRoutine({ interval: "1d" }), "2026-07-09T12:00:00Z", now)).toBe(true);
  });

  it("interval 未経過なら due にならない", () => {
    expect(isRoutineDue(makeRoutine({ interval: "1d" }), "2026-07-09T12:00:01Z", now)).toBe(false);
  });

  it("不正な last_run は due として扱う", () => {
    expect(isRoutineDue(makeRoutine(), "not-a-date", now)).toBe(true);
  });
});

describe("parseRoutineDoc", () => {
  it("specdojo kind は args を受け入れ、--project を付けて起動引数を組み立てる", () => {
    const { doc, errors } = parseRoutineDoc(
      {
        id: "rtn-dashboard-refresh",
        trigger: { cron: "0 * * * *", timezone: "Asia/Tokyo" },
        action: { kind: "specdojo", args: ["dashboard", "build"] },
      },
      "rtn-dashboard-refresh.yaml",
    );

    expect(errors).toEqual([]);
    expect(doc?.action).toEqual({ kind: "specdojo", args: ["dashboard", "build"] });
    expect(
      buildSpecdojoActionArgs({ kind: "specdojo", args: ["dashboard", "build"] }, "prj-0001"),
    ).toEqual(["dashboard", "build", "--project", "prj-0001"]);
  });

  it("specdojo kind は exec や --project を含む args を拒否する", () => {
    const { errors } = parseRoutineDoc(
      {
        id: "rtn-bad",
        interval: "1h",
        action: { kind: "specdojo", args: ["exec", "run", "--auto"] },
      },
      "rtn-bad.yaml",
    );

    expect(errors).toEqual([
      "rtn-bad.yaml: action.args must not include exec or --project (project is appended)",
    ]);
  });

  it("job kind の妥当な定義を受け入れる", () => {
    const { doc, errors } = parseRoutineDoc(
      {
        id: "rtn-daily-sweep",
        name: "日次スイープ",
        enabled: true,
        interval: "1d",
        action: {
          kind: "job",
          job: "job-register-sweep",
          commit: true,
          inputs: { types: "todo", priorities: "high", statuses: "open", limit: "3" },
        },
      },
      "rtn-daily-sweep.yaml",
    );

    expect(errors).toEqual([]);
    expect(doc).toEqual({
      id: "rtn-daily-sweep",
      name: "日次スイープ",
      enabled: true,
      interval: "1d",
      action: {
        kind: "job",
        job: "job-register-sweep",
        commit: true,
        inputs: { types: "todo", priorities: "high", statuses: "open", limit: "3" },
      },
    });
  });

  it("commit を有効にした Job action は worktree 実行を要求する", () => {
    expect(
      buildJobRunArgs(
        { kind: "job", job: "job-grade", commit: true },
        "prj-0001",
        new Date("2026-10-12T01:00:00.000Z"),
      ),
    ).toContain("--worktree");
  });

  it("id とファイル名の不一致を検出する", () => {
    const { doc, errors } = parseRoutineDoc(
      { id: "rtn-other", interval: "1d", action: { kind: "job", job: "job-auto" } },
      "rtn-daily.yaml",
    );

    expect(doc).toBeUndefined();
    expect(errors).toEqual([
      'rtn-daily.yaml: id "rtn-other" must match the file name base "rtn-daily"',
    ]);
  });

  it("不正な interval と未知の kind をファイル名つきで報告する", () => {
    const { errors } = parseRoutineDoc(
      { id: "rtn-bad", interval: "daily", action: { kind: "cron" } },
      "rtn-bad.yaml",
    );

    expect(errors.some((e) => e.includes("Invalid interval"))).toBe(true);
    expect(errors.some((e) => e.includes("action.kind"))).toBe(true);
    expect(errors.every((e) => e.startsWith("rtn-bad.yaml: "))).toBe(true);
  });

  it("旧 action kind を拒否して Job への移行を要求する", () => {
    const { errors } = parseRoutineDoc(
      {
        id: "rtn-legacy",
        interval: "1d",
        action: { kind: "exec-auto" },
      },
      "rtn-legacy.yaml",
    );

    expect(errors).toEqual([
      'rtn-legacy.yaml: action.kind must be job or specdojo (got "exec-auto")',
      "rtn-legacy.yaml: action.job must match job-<slug>",
    ]);
  });

  it("action の配列を受け入れ、段ごとの引数を保持する", () => {
    const { doc, errors } = parseRoutineDoc(
      {
        id: "rtn-sequential",
        interval: "1d",
        action: [
          { kind: "job", job: "job-first", inputs: { mode: "fifo" } },
          { kind: "job", job: "job-second", inputs: { mode: "critical-first" } },
          { kind: "job", job: "job-final-check", inputs: { mode: "strict" } },
        ],
      },
      "rtn-sequential.yaml",
    );

    expect(errors).toEqual([]);
    expect(doc?.action).toEqual([
      { kind: "job", job: "job-first", inputs: { mode: "fifo" } },
      { kind: "job", job: "job-second", inputs: { mode: "critical-first" } },
      { kind: "job", job: "job-final-check", inputs: { mode: "strict" } },
    ]);
  });

  it("空の action 配列と不正な段を段番号つきで報告する", () => {
    const empty = parseRoutineDoc(
      { id: "rtn-empty", interval: "1d", action: [] },
      "rtn-empty.yaml",
    );
    const invalid = parseRoutineDoc(
      {
        id: "rtn-invalid-step",
        interval: "1d",
        action: [{ kind: "job", job: "job-first" }, { kind: "unknown" }],
      },
      "rtn-invalid-step.yaml",
    );

    expect(empty.errors).toContain("rtn-empty.yaml: action must contain at least one action");
    expect(invalid.errors).toContain(
      'rtn-invalid-step.yaml: action[1].kind must be job or specdojo (got "unknown")',
    );
  });

  it("取りこぼした cron 枠を実行しない policy を受け入れる", () => {
    const { doc, errors } = parseRoutineDoc(
      {
        id: "rtn-nightly",
        trigger: { cron: "0 2 * * *", timezone: "Asia/Tokyo" },
        policy: { missed_run: "skip", overlap: "skip" },
        action: { kind: "job", job: "job-nightly" },
      },
      "rtn-nightly.yaml",
    );

    expect(errors).toEqual([]);
    expect(doc?.policy).toEqual({ missed_run: "skip", overlap: "skip" });
  });
});

describe("aggregateRoutineActionResults", () => {
  it("failure、partial、skipped、success の優先順で全体結果を返す", () => {
    expect(aggregateRoutineActionResults(["success", "success"])).toBe("success");
    expect(aggregateRoutineActionResults(["success", "skipped"])).toBe("skipped");
    expect(aggregateRoutineActionResults(["success", "partial", "skipped"])).toBe("partial");
    expect(aggregateRoutineActionResults(["skipped", "failure", "success"])).toBe("failure");
  });
});

describe("routineActionKindLabel", () => {
  it("単一 kind と配列の実行順を表示する", () => {
    expect(routineActionKindLabel({ kind: "job", job: "job-first" })).toBe("job");
    expect(
      routineActionKindLabel([
        { kind: "job", job: "job-first" },
        { kind: "job", job: "job-second" },
      ]),
    ).toBe("job -> job");
  });
});

describe("executeRoutineActions", () => {
  it("失敗後も action を定義順に実行して段別結果を返す", () => {
    const executed: string[] = [];
    const results = executeRoutineActions(
      [
        { kind: "job", job: "job-first" },
        { kind: "job", job: "job-second" },
        { kind: "job", job: "job-check" },
      ],
      (action, index) => {
        executed.push(`${index}:${action.kind}`);
        return index === 1 ? "failure" : "success";
      },
    );

    expect(executed).toEqual(["1:job", "2:job", "3:job"]);
    expect(results).toEqual([
      { index: 1, kind: "job", result: "failure" },
      { index: 2, kind: "job", result: "success" },
      { index: 3, kind: "job", result: "success" },
    ]);
  });
});

describe("cron Job routine", () => {
  it("calculates a weekly occurrence in the configured timezone", () => {
    const doc = makeRoutine({
      interval: undefined,
      trigger: { cron: "0 17 * * 5", timezone: "Asia/Tokyo" },
      action: { kind: "job", job: "job-weekly-report" },
    });
    const occurrences = cronOccurrences(
      doc,
      "2026-08-06T08:00:00Z",
      new Date("2026-08-07T08:02:00Z"),
    );
    expect(occurrences.map((date) => date.toISOString())).toEqual(["2026-08-07T08:00:00.000Z"]);
    expect(isoWeek(occurrences[0], "Asia/Tokyo")).toBe("2026-W32");
  });

  it("skips missed occurrences and selects only the current matching minute", () => {
    const doc = makeRoutine({
      interval: undefined,
      trigger: { cron: "0 2 * * *", timezone: "Asia/Tokyo" },
      policy: { missed_run: "skip" },
    });

    expect(cronOccurrences(doc, "2026-08-06T17:00:00Z", new Date("2026-08-08T03:00:00Z"))).toEqual(
      [],
    );
    expect(
      cronOccurrences(doc, "2026-08-06T17:00:00Z", new Date("2026-08-08T17:00:30Z")).map((date) =>
        date.toISOString(),
      ),
    ).toEqual(["2026-08-08T17:00:00.000Z"]);
  });

  it("builds exec run --job arguments with occurrence inputs", () => {
    expect(
      buildJobRunArgs(
        {
          kind: "job",
          job: "job-weekly-report",
          inputs: { period: "{{scheduled_at | iso_week}}" },
        },
        "prj-test",
        new Date("2026-08-07T08:00:00Z"),
        "Asia/Tokyo",
      ),
    ).toEqual([
      "exec",
      "run",
      "--job",
      "job-weekly-report",
      "--project",
      "prj-test",
      "--scheduled-at",
      "2026-08-07T08:00:00.000Z",
      "--job-trigger",
      "routine",
      "--if-busy",
      "skip",
      "--input",
      "period=2026-W32",
    ]);
  });
});

describe("describeJobActionReview", () => {
  const declared = {
    task: {
      mode: "command" as const,
      command: "tools/grade/run.sh",
      review: {
        agent: { executor: "claude-expert-review-executor", reporter: "claude-reporter" },
      },
    },
  };
  const undeclared = { task: { mode: "command" as const, command: "tools/grade/run.sh" } };

  it("prefers the Job declaration and its nominated agents when action.commit is omitted", () => {
    expect(describeJobActionReview({ kind: "job", job: "job-grade-kata" }, declared)).toBe(
      "review: job task.review (executor=claude-expert-review-executor, reporter=claude-reporter)",
    );
  });

  it("keeps the Job declaration even when action.commit is false", () => {
    expect(
      describeJobActionReview({ kind: "job", job: "job-grade-kata", commit: false }, declared),
    ).toMatch(/^review: job task\.review /);
  });

  it("treats action.commit as a compatible opt in for an undeclared Job", () => {
    expect(
      describeJobActionReview({ kind: "job", job: "job-grade-kata", commit: true }, undeclared),
    ).toBe("review: routine action.commit (compat) (executor=auto, reporter=auto)");
    expect(describeJobActionReview({ kind: "job", job: "job-grade-kata" }, undeclared)).toBe(
      "review: none (in-place)",
    );
  });
});

describe("formatRoutineLastRun", () => {
  it("skipped を failure と区別して表示する", () => {
    expect(formatRoutineLastRun({ last_run: "2026-08-07T03:17:09Z", last_result: "skipped" })).toBe(
      "2026-08-07T03:17:09Z (skipped)",
    );
  });

  it("partial を success と区別して表示する", () => {
    expect(formatRoutineLastRun({ last_run: "2026-10-18T01:00:00Z", last_result: "partial" })).toBe(
      "2026-10-18T01:00:00Z (partial)",
    );
  });

  it("running（実行中）を前回の結果と区別して表示する", () => {
    expect(formatRoutineLastRun({ last_run: "2026-10-15T21:00:03Z", last_result: "running" })).toBe(
      "2026-10-15T21:00:03Z (running)",
    );
  });

  it("last_result が無い場合は日時のみ表示する", () => {
    expect(formatRoutineLastRun({ last_run: "2026-10-15T21:00:03Z" })).toBe("2026-10-15T21:00:03Z");
  });

  it("未実行または entry が undefined の場合はハイフンを表示する", () => {
    expect(formatRoutineLastRun(undefined)).toBe("-");
    expect(formatRoutineLastRun({ last_run: "" })).toBe("-");
  });
});

describe("recordRoutineStart and recordRoutineCompletion", () => {
  it("開始時に last_run を更新し last_result を running にし前回の理由と段別結果を消去する", () => {
    const prev = {
      last_run: "2026-10-14T21:00:00Z",
      last_result: "failure" as const,
      last_reason: "previous failure reason",
      last_action_results: [{ index: 1, kind: "job" as const, result: "failure" as const }],
    };

    const started = recordRoutineStart(prev, "2026-10-15T21:00:00Z");
    expect(started).toEqual({
      last_run: "2026-10-15T21:00:00Z",
      last_result: "running",
    });
    expect(started.last_reason).toBeUndefined();
    expect(started.last_action_results).toBeUndefined();
  });

  it("trigger のある routine は開始時に last_scheduled_for も更新する", () => {
    const prev = {
      last_run: "2026-10-14T21:00:00Z",
      last_result: "success" as const,
      last_scheduled_for: "2026-10-14T21:00:00.000Z",
    };

    const started = recordRoutineStart(prev, "2026-10-15T21:00:00Z", "2026-10-15T21:00:00.000Z");
    expect(started).toEqual({
      last_run: "2026-10-15T21:00:00Z",
      last_result: "running",
      last_scheduled_for: "2026-10-15T21:00:00.000Z",
    });
  });

  it("終了時に last_result を完了結果に更新し、理由と段別結果を適切に記録・消去する", () => {
    const running = {
      last_run: "2026-10-15T21:00:00Z",
      last_result: "running" as const,
    };

    const succeeded = recordRoutineCompletion(running, "success");
    expect(succeeded).toEqual({
      last_run: "2026-10-15T21:00:00Z",
      last_result: "success",
    });
    expect(succeeded.last_reason).toBeUndefined();
    expect(succeeded.last_action_results).toBeUndefined();

    const failed = recordRoutineCompletion(running, "failure", "command exited with 1", [
      { index: 1, kind: "job", result: "failure" },
    ]);
    expect(failed).toEqual({
      last_run: "2026-10-15T21:00:00Z",
      last_result: "failure",
      last_reason: "command exited with 1",
      last_action_results: [{ index: 1, kind: "job", result: "failure" }],
    });
  });

  it("異常終了で running のまま残っても次回 due 判定は時刻のみに基づいて正常に動作する", () => {
    const now = new Date("2026-10-16T12:00:00Z");
    const doc = makeRoutine({ interval: "1d" });

    // interval 未経過: due でない
    expect(isRoutineDue(doc, "2026-10-16T00:00:00Z", now)).toBe(false);
    // interval 経過後: due である（last_result が running であっても isRoutineDue は last_run のみを参照）
    expect(isRoutineDue(doc, "2026-10-15T11:00:00Z", now)).toBe(true);
  });
});

describe("loadRoutines", () => {
  it("rtn-*.yaml をソート順に読み込み、不正ファイルと id 重複をエラーへ集約する", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "specdojo-routine-"));

    try {
      await writeFile(
        path.join(dir, "rtn-b-auto.yaml"),
        "id: rtn-b-auto\ninterval: 6h\naction:\n  kind: job\n  job: job-auto\n",
        "utf8",
      );
      await writeFile(
        path.join(dir, "rtn-a-sweep.yaml"),
        "id: rtn-a-sweep\ninterval: 1d\naction:\n  kind: job\n  job: job-sweep\n",
        "utf8",
      );
      await writeFile(
        path.join(dir, "rtn-broken.yaml"),
        "id: rtn-broken\naction:\n  kind: job\n  job: job-broken\n",
        "utf8",
      );
      await writeFile(
        path.join(dir, "rtn-a-sweep.yml"),
        "id: rtn-a-sweep\ninterval: 1d\naction:\n  kind: job\n  job: job-sweep\n",
        "utf8",
      );
      await writeFile(path.join(dir, "notes.md"), "# not a routine\n", "utf8");

      const { routines, errors } = loadRoutines(dir);

      expect(routines.map((entry) => entry.doc.id)).toEqual(["rtn-a-sweep", "rtn-b-auto"]);
      expect(
        errors.some((e) => e.startsWith("rtn-broken.yaml: interval or trigger is required")),
      ).toBe(true);
      expect(
        errors.some(
          (e) => e.includes("rtn-a-sweep.yml") && e.includes('duplicate routine id "rtn-a-sweep"'),
        ),
      ).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

type RequiredKeys<T> = {
  [K in keyof T]-?: Record<string, never> extends Pick<T, K> ? never : K;
}[keyof T];

const ALL_HISTORY_ENTRY_KEYS: Record<keyof RoutineRunHistoryEntry, true> = {
  version: true,
  routine_id: true,
  scheduled_for: true,
  started_at: true,
  completed_at: true,
  result: true,
  job_run_ids: true,
  reason: true,
  skip_reason: true,
  retry_pending: true,
  forced: true,
};

const REQUIRED_HISTORY_ENTRY_KEYS: Record<RequiredKeys<RoutineRunHistoryEntry>, true> = {
  version: true,
  routine_id: true,
  scheduled_for: true,
  started_at: true,
  completed_at: true,
  result: true,
  job_run_ids: true,
};

const ALL_EXECUTION_RESULTS: Record<RoutineExecutionResult, true> = {
  success: true,
  partial: true,
  failure: true,
  skipped: true,
};

const ALL_SKIP_REASONS: Record<RoutineSkipReason, true> = {
  busy: true,
  precondition: true,
  lease: true,
};

const require = createRequire(import.meta.url);
const Ajv2020 = require("ajv/dist/2020") as typeof Ajv2020Class;
const addFormats = require("ajv-formats") as FormatsPlugin;
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const routineRunSchemaPath = path.join(
  repoRoot,
  "docs/specdojo/schemas/v1/routine-run.schema.yaml",
);

type RoutineRunSchemaShape = {
  required?: string[];
  properties?: Record<string, { enum?: string[]; type?: string }>;
  additionalProperties?: boolean;
};

function loadRoutineRunSchema(): RoutineRunSchemaShape {
  return loadYaml(readFileSync(routineRunSchemaPath, "utf8")) as RoutineRunSchemaShape;
}

function compileRoutineRunValidator() {
  const schema = loadRoutineRunSchema();
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  return ajv.compile(schema);
}

describe("routine-run.schema.yaml alignment", () => {
  it("RoutineRunHistoryEntry の型と routine-run.schema.yaml の項目・必須・enum が一致する", () => {
    const schema = loadRoutineRunSchema();
    expect(schema.additionalProperties).toBe(false);
    expect(Object.keys(schema.properties ?? {}).sort()).toEqual(
      Object.keys(ALL_HISTORY_ENTRY_KEYS).sort(),
    );
    expect([...(schema.required ?? [])].sort()).toEqual(
      Object.keys(REQUIRED_HISTORY_ENTRY_KEYS).sort(),
    );
    expect([...(schema.properties?.result?.enum ?? [])].sort()).toEqual(
      Object.keys(ALL_EXECUTION_RESULTS).sort(),
    );
    expect([...(schema.properties?.skip_reason?.enum ?? [])].sort()).toEqual(
      Object.keys(ALL_SKIP_REASONS).sort(),
    );
    expect(schema.properties?.retry_pending?.type).toBe("boolean");
  });

  it("実装が書き出す実行履歴（通常・skip・busy 流し直し・上限到達）が schema の検証に通る", async () => {
    const validate = compileRoutineRunValidator();
    const dir = await mkdtemp(path.join(tmpdir(), "specdojo-routine-schema-"));
    const runsPath = path.join(dir, "routine-runs.jsonl");
    const doc = makeRoutine({ id: "rtn-daily-sweep", interval: "1d" });

    try {
      const scenarios: Array<{
        result: RoutineExecutionResult;
        busySkipped: boolean;
        previous?: { last_run: string; busy_skip_count?: number };
        jobRunIds: string[];
        reason?: string;
      }> = [
        {
          result: "success",
          busySkipped: false,
          jobRunIds: ["JBR-dashboard-abc123"],
        },
        {
          result: "partial",
          busySkipped: false,
          jobRunIds: ["JBR-grade-001"],
          reason: "1 of 2 documents failed",
        },
        {
          result: "failure",
          busySkipped: false,
          jobRunIds: [],
          reason: "command exited with 1",
        },
        {
          result: "skipped",
          busySkipped: false,
          jobRunIds: [],
          reason: "no matching targets",
        },
        {
          result: "skipped",
          busySkipped: true,
          jobRunIds: [],
          reason: "exec busy",
        },
        {
          result: "skipped",
          busySkipped: true,
          previous: {
            last_run: "2026-12-05T00:00:00Z",
            busy_skip_count: ROUTINE_BUSY_RETRY_LIMIT,
          },
          jobRunIds: [],
          reason: "exec busy",
        },
        {
          // Run ID since PJR-HXZ9: <Job definition ID>-<scheduled UTC>-<idempotency hash>.
          result: "success",
          busySkipped: false,
          jobRunIds: ["job-nightly-integration-tests-20261205T190000Z-21cc17f82b57"],
        },
      ];

      for (const [index, scenario] of scenarios.entries()) {
        const startedAt = `2026-12-05T0${index}:00:01Z`;
        const started = recordRoutineStart(scenario.previous, startedAt);
        const completed = recordRoutineCompletion(started, scenario.result, scenario.reason);
        const settlement = settleRoutineSkip(
          doc,
          scenario.previous,
          completed,
          scenario.result,
          scenario.busySkipped,
        );
        const entry = buildRoutineRunHistoryEntry({
          routineId: doc.id,
          scheduledFor: `2026-12-05T0${index}:00:00.000Z`,
          startedAt,
          completedAt: `2026-12-05T0${index}:00:05Z`,
          result: scenario.result,
          jobRunIds: scenario.jobRunIds,
          settlement,
        });
        appendRoutineRunHistory(runsPath, entry);
      }

      const parsedEntries = (await readFile(runsPath, "utf8"))
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line) as RoutineRunHistoryEntry);

      expect(parsedEntries).toHaveLength(scenarios.length);
      for (const entry of parsedEntries) {
        expect(validate(entry), JSON.stringify(validate.errors)).toBe(true);
      }

      expect(parsedEntries[3].skip_reason).toBe("precondition");
      expect(parsedEntries[3].retry_pending).toBeUndefined();
      expect(parsedEntries[4].skip_reason).toBe("busy");
      expect(parsedEntries[4].retry_pending).toBe(true);
      expect(parsedEntries[5].skip_reason).toBe("busy");
      expect(parsedEntries[5].retry_pending).toBeUndefined();
      expect(parsedEntries[5].reason).toContain("retry limit");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("不正な skip_reason・retry_pending・空の reason・未知の項目は schema の検証で落ちる", () => {
    const validate = compileRoutineRunValidator();
    const base: RoutineRunHistoryEntry = {
      version: 1,
      routine_id: "rtn-daily-sweep",
      scheduled_for: "2026-12-05T00:00:00.000Z",
      started_at: "2026-12-05T00:00:01Z",
      completed_at: "2026-12-05T00:00:05Z",
      result: "skipped",
      job_run_ids: [],
    };

    expect(validate(base)).toBe(true);
    expect(validate({ ...base, skip_reason: "unknown" })).toBe(false);
    expect(validate({ ...base, retry_pending: "true" })).toBe(false);
    expect(validate({ ...base, reason: "" })).toBe(false);
    expect(validate({ ...base, extra_field: 1 })).toBe(false);
  });
});
