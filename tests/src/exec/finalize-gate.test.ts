import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { dump } from "js-yaml";
import {
  finalizeCompletionBlockReason,
  finalizeJudgement,
  finalizeJudgementNotice,
  laterHumanFinalizeTaskIds,
  readLaterHumanFinalizeTaskIds,
  scheduledFinalizeCompletionBlockReason,
  type FinalizeTaskKind,
} from "../../../src/exec/finalize-gate.js";
import { scaffoldResultPath } from "../../../src/exec/results.js";
import { buildScheduleIndex } from "../../../src/exec/schedule/schedule.js";
import type { ScheduleIndex, ScheduleNode, StateSnapshot } from "../../../src/exec/types.js";

type TaskSpec = {
  id: string;
  local_id?: string;
  target_local_ids?: string[];
  depends_on?: string[];
  kind?: ScheduleNode["kind"];
  finalize?: FinalizeTaskKind;
};

function makeSchedule(tasks: TaskSpec[]): {
  schedule: ScheduleIndex;
  kindOf: (node: ScheduleNode) => FinalizeTaskKind;
} {
  const nodes = new Map<string, ScheduleNode>();
  const kinds = new Map<string, FinalizeTaskKind>();
  for (const task of tasks) {
    nodes.set(task.id, {
      id: task.id,
      ...(task.local_id ? { local_id: task.local_id } : {}),
      ...(task.target_local_ids ? { target_local_ids: task.target_local_ids } : {}),
      depends_on: task.depends_on ?? [],
      kind: task.kind ?? "task",
      duration_days: 1,
      schedule_file: "/dummy/sch-test.yaml",
    });
    if (task.finalize) kinds.set(task.id, task.finalize);
  }
  return {
    schedule: {
      nodes,
      files: ["/dummy/sch-test.yaml"],
      start_date: null,
      calendar: {
        timezone: "UTC",
        workdays: new Set([1, 2, 3, 4, 5]),
        holidays: new Set<string>(),
        work_hours_per_day: 8,
      },
      section_labels: {},
      file_start_dates: new Map(),
    },
    kindOf: (node) => kinds.get(node.id) ?? { execution: "agent" },
  };
}

function snapshotOf(
  states: Record<string, StateSnapshot["tasks"][string]["state"]>,
): StateSnapshot {
  return {
    schedule_path: "/dummy",
    tasks: Object.fromEntries(Object.entries(states).map(([id, state]) => [id, { state }])),
  };
}

const HUMAN_FINALIZE: FinalizeTaskKind = { execution: "human", approach: "finalize" };

describe("laterHumanFinalizeTaskIds", () => {
  it("finds a human finalize task of the same deliverable that depends on the review", () => {
    const { schedule, kindOf } = makeSchedule([
      { id: "T-A-090", local_id: "doc-a" },
      { id: "T-A-140", local_id: "doc-a", depends_on: ["T-A-090"], finalize: HUMAN_FINALIZE },
    ]);

    expect(laterHumanFinalizeTaskIds({ schedule, taskId: "T-A-090", kindOf })).toEqual(["T-A-140"]);
  });

  it("follows the dependency through other tasks and milestones", () => {
    const { schedule, kindOf } = makeSchedule([
      { id: "T-A-090", local_id: "doc-a" },
      { id: "T-A-100", local_id: "doc-a", depends_on: ["T-A-090"] },
      { id: "M-A", kind: "milestone", depends_on: ["T-A-100"] },
      {
        id: "T-A-140",
        local_id: "doc-a",
        depends_on: ["M-A"],
        finalize: { execution: "human", approach: "bootstrap-finalize" },
      },
    ]);

    expect(laterHumanFinalizeTaskIds({ schedule, taskId: "T-A-090", kindOf })).toEqual(["T-A-140"]);
  });

  it("matches a finalize task that names the deliverable among its targets", () => {
    const { schedule, kindOf } = makeSchedule([
      { id: "T-A-090", local_id: "doc-a" },
      {
        id: "T-ALL-140",
        local_id: "doc-b",
        target_local_ids: ["doc-a"],
        depends_on: ["T-A-090"],
        finalize: HUMAN_FINALIZE,
      },
    ]);

    expect(laterHumanFinalizeTaskIds({ schedule, taskId: "T-A-090", kindOf })).toEqual([
      "T-ALL-140",
    ]);
  });

  it("returns nothing when the schedule has no finalize task for the deliverable", () => {
    const { schedule, kindOf } = makeSchedule([
      { id: "T-A-010", local_id: "doc-a" },
      { id: "T-A-090", local_id: "doc-a", depends_on: ["T-A-010"] },
    ]);

    expect(laterHumanFinalizeTaskIds({ schedule, taskId: "T-A-090", kindOf })).toEqual([]);
  });

  it.each([
    ["another deliverable", { id: "T-B-140", local_id: "doc-b", depends_on: ["T-A-090"] }],
    ["a task that does not depend on the review", { id: "T-A-140", local_id: "doc-a" }],
  ])("ignores a human finalize task of %s", (_, later) => {
    const { schedule, kindOf } = makeSchedule([
      { id: "T-A-090", local_id: "doc-a" },
      { ...later, finalize: HUMAN_FINALIZE },
    ]);

    expect(laterHumanFinalizeTaskIds({ schedule, taskId: "T-A-090", kindOf })).toEqual([]);
  });

  it.each([
    ["an agent finalize", { execution: "agent", approach: "finalize" }],
    ["a human draft", { execution: "human", approach: "draft" }],
    ["a human task without an approach", { execution: "human" }],
  ] as const)("ignores a later task that is %s", (_, finalize) => {
    const { schedule, kindOf } = makeSchedule([
      { id: "T-A-090", local_id: "doc-a" },
      { id: "T-A-140", local_id: "doc-a", depends_on: ["T-A-090"], finalize },
    ]);

    expect(laterHumanFinalizeTaskIds({ schedule, taskId: "T-A-090", kindOf })).toEqual([]);
  });

  it.each(["cancelled", "done"] as const)(
    "ignores a finalize task that is %s and can no longer judge",
    (state) => {
      const { schedule, kindOf } = makeSchedule([
        { id: "T-A-090", local_id: "doc-a" },
        { id: "T-A-140", local_id: "doc-a", depends_on: ["T-A-090"], finalize: HUMAN_FINALIZE },
      ]);

      const actual = laterHumanFinalizeTaskIds({
        schedule,
        taskId: "T-A-090",
        kindOf,
        snapshot: snapshotOf({ "T-A-140": state }),
      });

      expect(actual).toEqual([]);
    },
  );

  it("returns nothing for a task without a deliverable or outside the schedule", () => {
    const { schedule, kindOf } = makeSchedule([
      { id: "T-X-090" },
      { id: "T-X-140", depends_on: ["T-X-090"], finalize: HUMAN_FINALIZE },
    ]);

    expect(laterHumanFinalizeTaskIds({ schedule, taskId: "T-X-090", kindOf })).toEqual([]);
    expect(laterHumanFinalizeTaskIds({ schedule, taskId: "T-MISSING", kindOf })).toEqual([]);
  });

  it("ends on a dependency cycle", () => {
    const { schedule, kindOf } = makeSchedule([
      { id: "T-A-090", local_id: "doc-a" },
      { id: "T-A-100", local_id: "doc-a", depends_on: ["T-A-140"] },
      { id: "T-A-140", local_id: "doc-a", depends_on: ["T-A-100"], finalize: HUMAN_FINALIZE },
    ]);

    expect(laterHumanFinalizeTaskIds({ schedule, taskId: "T-A-090", kindOf })).toEqual([]);
  });
});

describe("finalizeJudgement", () => {
  it.each([
    ["差し戻し", "sent-back"],
    ["差し戻し（done_criteria 3 が未充足）", "sent-back"],
    ["send back", "sent-back"],
    ["Sent back", "sent-back"],
    ["差戻し", "sent-back"],
    ["差し戻しました。", "sent-back"],
    ["差し戻し（根拠の記載なし）", "sent-back"],
    ["send back (criterion 3 is unmet)", "sent-back"],
    ["差し戻し: 根拠が無い", "sent-back"],
    ["差し戻し：根拠が無い", "sent-back"],
    ["差し戻し。理由は根拠が無いため", "sent-back"],
    ["差し戻し、根拠を足す", "sent-back"],
    ["差し戻し — 根拠が無い", "sent-back"],
    ["差し戻し（項目 3）。根拠が無い", "sent-back"],
    ["差し戻し:", "sent-back"],
    ["send back: missing evidence", "sent-back"],
    ["send back - missing evidence", "sent-back"],
    ["差し戻し: 不要な章が残る", "sent-back"],
    ["差し戻し: 承認者が未記入", "sent-back"],
    ["差し戻し: No.3 が未充足", "sent-back"],
    ["send back: no evidence", "sent-back"],
    ["send back: No. 3 is unmet", "sent-back"],
    ["承認", "approved"],
    ["承認（留保付き）", "approved"],
    ["approve", "approved"],
    ["approved", "approved"],
  ] as const)("reads `%s` as %s", (value, expected) => {
    expect(finalizeJudgement(`## 4. 確定判断\n\n- judgement: ${value}\n`)).toBe(expected);
  });

  it.each([
    "差し戻し不要、承認",
    "差し戻しは不要",
    "差し戻し（不要）",
    "差し戻し: なし",
    "差し戻し: 不要。承認",
    "差し戻し: 不要（承認）",
    "差し戻し: 必要なし",
    "差し戻し、承認",
    "差し戻し: 承認とする",
    "差し戻し（不要）。承認",
    "send back: none",
    "send back: not needed, approve",
    "send back: no - approve",
    "承認。ただし根拠を足す",
    "approve: evidence is complete",
    "差し戻し → 承認",
    "承認せず差し戻し",
    "承認しない",
    "send back is not needed",
    "approve / send back",
    "approve (send back)",
    "保留",
  ])("does not read `%s`, which is more or other than a scaffold word", (value) => {
    expect(finalizeJudgement(`- judgement: ${value}\n`)).toBeUndefined();
  });

  it.each([
    "- judgement: _TODO_（承認 / 差し戻し）\n",
    "- judgement: _TODO_ (approve / send back)\n",
    "- judgement:\n",
    "## 5. 備考\n\n差し戻しの理由はない。\n",
  ])("does not read a judgement from an unfilled or missing line: %j", (content) => {
    expect(finalizeJudgement(content)).toBeUndefined();
  });
});

describe("finalizeCompletionBlockReason", () => {
  let dir: string;
  let resultPath: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "specdojo-finalize-gate-"));
    resultPath = path.join(dir, "result.md");
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("stops the completion of a human finalize task whose result is sent back", async () => {
    await writeFile(resultPath, "- judgement: 差し戻し\n", "utf8");

    const actual = finalizeCompletionBlockReason({
      taskId: "T-A-140",
      kind: HUMAN_FINALIZE,
      resultPath,
    });

    expect(actual).toContain(`finalize result records the judgement as sent back: ${resultPath}`);
    expect(actual).toContain("; fix=the reasons and next actions written in the notes");
    expect(actual).toContain("specdojo exec block --task T-A-140");
    expect(actual).toContain("`specdojo register add` (no register item is created automatically)");
  });

  it.each(["- judgement: 承認\n", "- judgement: _TODO_（承認 / 差し戻し）\n"])(
    "does not stop the completion when the result says %j",
    async (content) => {
      await writeFile(resultPath, content, "utf8");

      expect(
        finalizeCompletionBlockReason({ taskId: "T-A-140", kind: HUMAN_FINALIZE, resultPath }),
      ).toBeUndefined();
    },
  );

  it("gives a notice, not a stop, for a judgement that is not a scaffold word", async () => {
    await writeFile(resultPath, "- judgement: 差し戻し不要、承認\n", "utf8");
    const params = { taskId: "T-A-140", kind: HUMAN_FINALIZE, resultPath };

    expect(finalizeCompletionBlockReason(params)).toBeUndefined();
    expect(finalizeJudgementNotice({ ...params, locale: "ja" })).toContain(
      `確定判断「差し戻し不要、承認」は承認とも差し戻しとも読み取れなかった`,
    );
    expect(finalizeJudgementNotice({ ...params, locale: "en" })).toContain(resultPath);
  });

  it.each(["_TODO_（承認 / 差し戻し）", "_TODO_ (approve / send back)", ""])(
    "gives a notice, not a stop, for the unfilled judgement %j",
    async (value) => {
      await writeFile(resultPath, `- judgement: ${value}\n`, "utf8");
      const params = { taskId: "T-A-140", kind: HUMAN_FINALIZE, resultPath };

      expect(finalizeCompletionBlockReason(params)).toBeUndefined();
      expect(finalizeJudgementNotice({ ...params, locale: "ja" })).toBe(
        `確定判断が未記入のため、判定せずに進めます: ${resultPath}。` +
          "`- judgement:` に `承認` か `差し戻し` を書いてください。差し戻すつもりだった場合は、" +
          "書いてから `specdojo exec reopen` でタスクを戻してください。",
      );
      expect(finalizeJudgementNotice({ ...params, locale: "en" })).toContain(
        `The judgement is not filled in, so it was not checked: ${resultPath}.`,
      );
    },
  );

  it("gives a notice, not a stop, when the result is missing", () => {
    const params = { taskId: "T-A-140", kind: HUMAN_FINALIZE, resultPath };

    expect(finalizeCompletionBlockReason(params)).toBeUndefined();
    expect(finalizeJudgementNotice({ ...params, locale: "ja" })).toContain(
      `確定用の result が無いため、確定判断を判定せずに進めます: ${resultPath}。`,
    );
    expect(finalizeJudgementNotice({ ...params, locale: "en" })).toContain(
      `The finalize result is missing, so the judgement was not checked: ${resultPath}.`,
    );
  });

  it.each(["承認", "approve", "差し戻し", "send back"])(
    "gives no notice for the judgement %j",
    async (value) => {
      await writeFile(resultPath, `- judgement: ${value}\n`, "utf8");

      expect(finalizeJudgementNotice({ kind: HUMAN_FINALIZE, resultPath })).toBeUndefined();
    },
  );

  it.each([
    { execution: "agent", approach: "finalize" },
    { execution: "human", approach: "draft" },
    { execution: "agent" },
  ] as const)("does not read the result of a task that is %j", async (kind) => {
    await writeFile(resultPath, "- judgement: 差し戻し\n", "utf8");

    for (const requireApproval of [false, true]) {
      const params = { taskId: "T-A-010", kind, resultPath, requireApproval };
      expect(finalizeCompletionBlockReason(params)).toBeUndefined();
    }
    expect(finalizeJudgementNotice({ kind, resultPath })).toBeUndefined();
    expect(
      finalizeJudgementNotice({ kind, resultPath: path.join(dir, "missing.md") }),
    ).toBeUndefined();
  });

  describe("with requireApproval", () => {
    const strict = (): Parameters<typeof finalizeCompletionBlockReason>[0] => ({
      taskId: "T-A-140",
      kind: HUMAN_FINALIZE,
      resultPath,
      requireApproval: true,
    });

    it.each(["承認", "承認（留保付き）", "approve", "Approved."])(
      "lets the approval %j complete",
      async (value) => {
        await writeFile(resultPath, `- judgement: ${value}\n`, "utf8");

        expect(finalizeCompletionBlockReason(strict())).toBeUndefined();
      },
    );

    it.each(["差し戻し", "差し戻し: 根拠が無い", "send back", "sent back: missing evidence"])(
      "stops the send back %j with the same reason as without it",
      async (value) => {
        await writeFile(resultPath, `- judgement: ${value}\n`, "utf8");

        expect(finalizeCompletionBlockReason(strict())).toBe(
          finalizeCompletionBlockReason({ ...strict(), requireApproval: false }),
        );
        expect(finalizeCompletionBlockReason(strict())).toContain(
          `finalize result records the judgement as sent back: ${resultPath}`,
        );
      },
    );

    it.each([
      "差し戻し不要、承認",
      "承認します。ただし根拠は後で足す",
      "send back is not needed",
      "approve after the fix",
      "OK",
    ])("stops the judgement %j, which is not read", async (value) => {
      await writeFile(resultPath, `- judgement: ${value}\n`, "utf8");

      const actual = finalizeCompletionBlockReason(strict());

      expect(actual).toContain(
        `finalize result has the judgement "${value}", which is not read as approved, and this ` +
          `project completes a finalize task only when the judgement is approved ` +
          `(finalize.require_approval): ${resultPath}`,
      );
      expect(actual).toContain("; fix=write only `承認` or `approve` after `- judgement:`");
      expect(actual).toContain("; need=run `specdojo exec complete --task T-A-140` again");
      expect(actual).toContain("`specdojo exec block --task T-A-140`");
    });

    it.each(["", "_TODO_（承認 / 差し戻し）", "_TODO_ (approve / send back)"])(
      "stops the unfilled judgement %j",
      async (value) => {
        await writeFile(resultPath, `- judgement: ${value}\n`, "utf8");

        const actual = finalizeCompletionBlockReason(strict());

        expect(actual).toContain(`finalize result has no judgement, and this project`);
        expect(actual).toContain("; fix=write only `承認` or `approve` after `- judgement:`");
      },
    );

    it("stops a result without the judgement line", async () => {
      await writeFile(resultPath, "## 5. 備考\n\n承認する。\n", "utf8");

      expect(finalizeCompletionBlockReason(strict())).toContain("finalize result has no judgement");
    });

    it("stops when the result is missing", () => {
      const actual = finalizeCompletionBlockReason(strict());

      expect(actual).toContain(
        `finalize result is missing, and this project completes a finalize task only when the ` +
          `judgement is approved (finalize.require_approval): ${resultPath}`,
      );
      expect(actual).toContain("; fix=create the finalize result by releasing the task with");
      expect(actual).toContain("`specdojo exec release --task T-A-140`");
      expect(actual).toContain("; need=run `specdojo exec complete --task T-A-140` again");
    });
  });
});

// schedule の YAML から段の種類（execution・approach）を読む経路。
describe("finalize gate on a schedule read from files", () => {
  const REVIEW_ID = "T-DOCS-overview-090";
  const FINALIZE_ID = "T-DOCS-overview-140";
  const ENV_KEYS = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"];
  const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  const originalCwd = process.cwd();
  let dir: string;
  let schedulePath: string;
  let executionPath: string;

  async function writeSchedule(withHumanFinalize: boolean): Promise<void> {
    const finalizePhase = {
      id: "finalize",
      name: "Finalize",
      task_suffix: "140",
      mode: "edit",
      execution: "human",
      approach: "finalize",
    };
    const task = (suffix: string, dependsOn: string[]): Record<string, unknown> => ({
      local_id: "overview",
      phase_suffix: suffix,
      name: `Overview ${suffix}`,
      duration_days: 1,
      depends_on: dependsOn,
      owner: "QE",
    });
    await writeFile(
      path.join(schedulePath, "sch-strategy-docs.yaml"),
      dump({
        kind: "strategy",
        track: "docs",
        phase_sets: {
          "review-pass": [
            { id: "review", name: "Review", task_suffix: "090", mode: "review" },
            ...(withHumanFinalize ? [finalizePhase] : []),
          ],
        },
        owner_rules: [{ local_ids: ["overview"], owner: "QE", phase_set: "review-pass" }],
      }),
      "utf8",
    );
    await writeFile(
      path.join(schedulePath, "sch-track-docs.yaml"),
      dump({
        kind: "track",
        id: "test:sch-track-docs",
        type: "project",
        status: "draft",
        version: 1,
        project_id: "test",
        track: "docs",
        tasks: [task("090", []), ...(withHumanFinalize ? [task("140", [REVIEW_ID])] : [])],
      }),
      "utf8",
    );
  }

  async function writeFinalizeResult(judgement: string): Promise<string> {
    const resultPath = scaffoldResultPath({ executionPath, taskId: FINALIZE_ID });
    await mkdir(path.dirname(resultPath), { recursive: true });
    await writeFile(
      resultPath,
      `---\nspecdojo:\n  type: exec-result\n  task_id: ${FINALIZE_ID}\n  execution: human\n  approach: finalize\n---\n\n` +
        `# Finalize Result\n\n## 4. 確定判断\n\n- judgement: ${judgement}\n`,
      "utf8",
    );
    return resultPath;
  }

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "specdojo-finalize-gate-schedule-"));
    schedulePath = path.join(dir, "schedule");
    executionPath = path.join(dir, "execution");
    await mkdir(schedulePath, { recursive: true });
    await mkdir(path.join(executionPath, "exec", "events"), { recursive: true });
    // event の置き場は、作業ディレクトリの設定から解決される。
    await mkdir(path.join(dir, ".specdojo"), { recursive: true });
    await writeFile(
      path.join(dir, ".specdojo", "specdojo.config.json"),
      JSON.stringify({
        version: 1,
        projects: { test: { schedule_path: "schedule", execution_path: "execution" } },
      }),
      "utf8",
    );
    for (const key of ENV_KEYS) delete process.env[key];
    process.chdir(dir);
  });

  afterEach(async () => {
    process.chdir(originalCwd);
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await rm(dir, { recursive: true, force: true });
  });

  it("finds the human finalize phase that follows the review", async () => {
    await writeSchedule(true);

    expect(readLaterHumanFinalizeTaskIds(schedulePath, REVIEW_ID)).toEqual([FINALIZE_ID]);
  });

  it("finds nothing when the schedule ends with the review", async () => {
    await writeSchedule(false);

    expect(readLaterHumanFinalizeTaskIds(schedulePath, REVIEW_ID)).toEqual([]);
  });

  it("finds nothing when the schedule cannot be read", () => {
    expect(readLaterHumanFinalizeTaskIds(path.join(dir, "missing"), REVIEW_ID)).toEqual([]);
  });

  it("has no answer for a task outside the schedule", async () => {
    await writeSchedule(true);

    expect(readLaterHumanFinalizeTaskIds(schedulePath, "adhoc-review")).toBeUndefined();
  });

  it("finds nothing when a schedule file is broken, since the task may be in it", async () => {
    await writeSchedule(true);
    await writeFile(path.join(schedulePath, "sch-track-docs.yaml"), "tasks: [\n", "utf8");

    expect(readLaterHumanFinalizeTaskIds(schedulePath, REVIEW_ID)).toEqual([]);
  });

  it("refuses to complete the finalize task whose result is sent back", async () => {
    await writeSchedule(true);
    const resultPath = await writeFinalizeResult("差し戻し");

    const actual = scheduledFinalizeCompletionBlockReason({
      schedulePath,
      executionPath,
      schedule: buildScheduleIndex(schedulePath),
      taskId: FINALIZE_ID,
    });

    expect(actual).toContain(`finalize result records the judgement as sent back: ${resultPath}`);
  });

  it("lets the approved finalize task and the review task complete", async () => {
    await writeSchedule(true);
    await writeFinalizeResult("承認");
    const schedule = buildScheduleIndex(schedulePath);

    for (const taskId of [FINALIZE_ID, REVIEW_ID]) {
      expect(
        scheduledFinalizeCompletionBlockReason({ schedulePath, executionPath, schedule, taskId }),
      ).toBeUndefined();
    }
  });
});
