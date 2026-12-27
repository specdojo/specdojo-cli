import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Command } from "commander";
import { dump } from "js-yaml";
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerExecCommands } from "../../../src/exec/exec.js";
import { readEventFilesFromDirectory } from "../../../src/exec/events.js";
import { scaffoldResultPath } from "../../../src/exec/results.js";

// 確定用の result が差し戻しのとき、`exec complete` が確定のタスクの完了を記録しない（PJR-7TJR）。
// project の設定 `finalize.require_approval` が true のときは、承認と読み取れなければ記録しない。

const originalCwd = process.cwd();
const ENV_KEYS = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"];
const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
const EVENTS_REL = join("execution", "exec", "events");
const REVIEW_ID = "T-TEST-alpha-090";
const FINALIZE_ID = "T-TEST-alpha-140";

function clearProjectEnv(): void {
  for (const key of ENV_KEYS) delete process.env[key];
}

async function runExec(args: string[]): Promise<void> {
  clearProjectEnv();
  process.exitCode = undefined;
  const program = new Command();
  program.exitOverride();
  registerExecCommands(program);
  await program.parseAsync(["node", "specdojo", "exec", ...args]);
}

function writeEvent(repo: string, type: string, taskId: string, by: string, second: number): void {
  const ts = `2026-07-20T00:00:${String(second).padStart(2, "0")}Z`;
  const stamp = ts.replace(/[-:]/g, "");
  writeFileSync(
    join(repo, EVENTS_REL, `${stamp}_${by}_${taskId}_${type}.json`),
    JSON.stringify({ v: 1, ts, type, task_id: taskId, by, msg: `${type} task` }, null, 2) + "\n",
    "utf8",
  );
}

// review（090）が完了し、人が確定の段（140）に着手した状態の repository。`finalize` は project の設定
// `finalize` に書く値。
function setupRepository(judgement: string | undefined, finalize?: unknown): string {
  const repo = mkdtempSync(join(tmpdir(), "specdojo-complete-finalize-"));
  mkdirSync(join(repo, ".specdojo"), { recursive: true });
  mkdirSync(join(repo, "schedule"), { recursive: true });
  mkdirSync(join(repo, EVENTS_REL), { recursive: true });
  writeFileSync(
    join(repo, ".specdojo", "specdojo.config.json"),
    `${JSON.stringify({
      version: 1,
      current_project: "test",
      projects: {
        test: {
          schedule_path: "schedule",
          execution_path: "execution",
          members_path: "members.yaml",
          ...(finalize === undefined ? {} : { finalize }),
        },
      },
    })}\n`,
    "utf8",
  );
  writeFileSync(
    join(repo, "members.yaml"),
    dump({
      id: "test:pm-members",
      type: "project",
      status: "draft",
      title: "Members",
      rulebook: "specdojo:pm-members-rulebook",
      version: 1,
      project_id: "test",
      members: [
        { nickname: "indie", display_name: "Indie", email: null, type: "human", roles: ["PO"] },
      ],
    }),
    "utf8",
  );
  writeFileSync(
    join(repo, ".specdojo", "agent-members.yaml"),
    dump({
      version: 1,
      members: [
        {
          nickname: "review-agent",
          display_name: "Review Agent",
          email: null,
          type: "agent",
          roles: [],
          provider: "custom",
          capabilities: [],
          proficiency: "normal",
          priority: 1,
        },
      ],
    }),
    "utf8",
  );
  writeFileSync(
    join(repo, "schedule", "sch-strategy-test.yaml"),
    dump({
      kind: "strategy",
      track: "test",
      phase_sets: {
        "review-pass": [
          { id: "review", name: "Review", task_suffix: "090", mode: "review" },
          {
            id: "finalize",
            name: "Finalize",
            task_suffix: "140",
            mode: "edit",
            execution: "human",
            approach: "finalize",
          },
        ],
      },
      owner_rules: [{ local_ids: ["alpha"], owner: "PO", phase_set: "review-pass" }],
    }),
    "utf8",
  );
  const task = (suffix: string, dependsOn: string[]): Record<string, unknown> => ({
    local_id: "alpha",
    phase_suffix: suffix,
    name: `Task alpha ${suffix}`,
    duration_days: 1,
    depends_on: dependsOn,
  });
  writeFileSync(
    join(repo, "schedule", "sch-track-test.yaml"),
    dump({
      kind: "track",
      id: "test:sch-track-test",
      type: "project",
      status: "draft",
      version: 1,
      project_id: "test",
      track: "test",
      tasks: [task("090", []), task("140", [REVIEW_ID])],
    }),
    "utf8",
  );
  writeEvent(repo, "claim", REVIEW_ID, "review-agent", 1);
  writeEvent(repo, "complete", REVIEW_ID, "review-agent", 2);
  writeEvent(repo, "claim", FINALIZE_ID, "indie", 3);
  if (judgement !== undefined) {
    const resultPath = scaffoldResultPath({
      executionPath: join(repo, "execution"),
      taskId: FINALIZE_ID,
    });
    mkdirSync(dirname(resultPath), { recursive: true });
    writeFileSync(
      resultPath,
      `---\nspecdojo:\n  type: exec-result\n  task_id: ${FINALIZE_ID}\n  execution: human\n  approach: finalize\n---\n\n` +
        `# Finalize Result\n\n## 4. 確定判断\n\n- judgement: ${judgement}\n`,
      "utf8",
    );
  }
  return repo;
}

function captureStdout(): string[] {
  const stdout: string[] = [];
  vi.spyOn(process.stdout, "write").mockImplementation((chunk: string | Uint8Array) => {
    stdout.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
    return true;
  });
  vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  return stdout;
}

function stderrText(): string {
  return vi
    .mocked(process.stderr.write)
    .mock.calls.map(([chunk]) => String(chunk))
    .join("");
}

function completeEvents(repo: string): string[] {
  return readEventFilesFromDirectory(join(repo, EVENTS_REL))
    .filter((item) => item.event.type === "complete")
    .map((item) => item.event.task_id);
}

async function completeFinalize(repo: string, extra: string[] = []): Promise<void> {
  process.chdir(repo);
  await runExec([
    "complete",
    "--project",
    "test",
    "--task",
    FINALIZE_ID,
    "--by",
    "indie",
    "--msg",
    "finalize",
    ...extra,
  ]);
}

afterEach(() => {
  process.chdir(originalCwd);
  clearProjectEnv();
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  process.exitCode = undefined;
  vi.restoreAllMocks();
});

describe("exec complete of a human finalize task", () => {
  it.each([
    ["差し戻し", [] as string[]],
    ["差し戻し", ["--force"]],
    ["差し戻し: 根拠が無い", []],
  ])(
    "refuses a task whose result is sent back (judgement: %s, extra options: %j)",
    async (judgement, extra) => {
      const repo = setupRepository(judgement);
      const stdout = captureStdout();
      try {
        await completeFinalize(repo, extra);

        const output = stdout.join("");
        expect(output).toContain(
          `Cannot complete ${FINALIZE_ID}: finalize result records the judgement as sent back`,
        );
        expect(output).toContain("; fix=the reasons and next actions written in the notes");
        expect(output).toContain(
          "`specdojo register add` (no register item is created automatically)",
        );
        expect(process.exitCode).toBe(1);
        expect(completeEvents(repo)).toEqual([REVIEW_ID]);
      } finally {
        process.chdir(originalCwd);
        rmSync(repo, { recursive: true, force: true });
      }
    },
  );

  it("records the completion with a notice when the judgement cannot be read", async () => {
    const repo = setupRepository("差し戻し不要、承認");
    captureStdout();
    try {
      await completeFinalize(repo);

      expect(process.exitCode).toBe(0);
      expect(completeEvents(repo).sort()).toEqual([REVIEW_ID, FINALIZE_ID]);
      expect(stderrText()).toMatch(/^WARN: .*差し戻し不要、承認/mu);
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it.each([
    ["承認", undefined],
    ["approve", undefined],
    ["承認", { require_approval: false }],
    ["承認", { require_approval: true }],
    ["approved (with a reservation)", { require_approval: true }],
  ])(
    "records the completion without a notice for the approval %s (finalize: %j)",
    async (judgement, finalize) => {
      const repo = setupRepository(judgement, finalize);
      captureStdout();
      try {
        await completeFinalize(repo);

        expect(process.exitCode).toBe(0);
        expect(completeEvents(repo).sort()).toEqual([REVIEW_ID, FINALIZE_ID]);
        expect(stderrText()).not.toContain("WARN:");
      } finally {
        process.chdir(originalCwd);
        rmSync(repo, { recursive: true, force: true });
      }
    },
  );

  it.each([
    ["_TODO_（承認 / 差し戻し）", undefined, "確定判断が未記入のため"],
    ["_TODO_ (approve / send back)", { require_approval: false }, "確定判断が未記入のため"],
    ["send back is not needed", {}, "確定判断「send back is not needed」は"],
    [undefined, undefined, "確定用の result が無いため"],
  ])(
    "records the completion with a notice when approval is not required (judgement: %j, finalize: %j)",
    async (judgement, finalize, notice) => {
      const repo = setupRepository(judgement, finalize);
      captureStdout();
      try {
        await completeFinalize(repo);

        expect(process.exitCode).toBe(0);
        expect(completeEvents(repo).sort()).toEqual([REVIEW_ID, FINALIZE_ID]);
        expect(stderrText()).toContain(`WARN: ${notice}`);
      } finally {
        process.chdir(originalCwd);
        rmSync(repo, { recursive: true, force: true });
      }
    },
  );

  it.each([
    ["差し戻し", [], "finalize result records the judgement as sent back"],
    ["send back", ["--force"], "finalize result records the judgement as sent back"],
    ["差し戻し不要、承認", [], 'finalize result has the judgement "差し戻し不要、承認"'],
    ["approve after the fix", ["--force"], 'has the judgement "approve after the fix"'],
    ["_TODO_（承認 / 差し戻し）", [], "finalize result has no judgement"],
    ["_TODO_ (approve / send back)", ["--force"], "finalize result has no judgement"],
    [undefined, [], "finalize result is missing"],
    [undefined, ["--force"], "finalize result is missing"],
  ] as Array<[string | undefined, string[], string]>)(
    "refuses a task that is not approved when approval is required (judgement: %j, extra options: %j)",
    async (judgement, extra, reason) => {
      const repo = setupRepository(judgement, { require_approval: true });
      const stdout = captureStdout();
      try {
        await completeFinalize(repo, extra);

        const output = stdout.join("");
        expect(output).toContain(`Cannot complete ${FINALIZE_ID}: `);
        expect(output).toContain(reason);
        expect(output).toContain("; fix=");
        expect(output).toContain("; need=");
        expect(process.exitCode).toBe(1);
        expect(completeEvents(repo)).toEqual([REVIEW_ID]);
      } finally {
        process.chdir(originalCwd);
        rmSync(repo, { recursive: true, force: true });
      }
    },
  );

  // 人の確定でないタスク（review の段）は、設定があっても result を読まずに完了する。
  it("completes a task that is not a human finalize as before when approval is required", async () => {
    const repo = setupRepository(undefined, { require_approval: true });
    captureStdout();
    writeEvent(repo, "release", FINALIZE_ID, "indie", 4);
    writeEvent(repo, "reopen", REVIEW_ID, "indie", 5);
    writeEvent(repo, "claim", REVIEW_ID, "indie", 6);
    try {
      process.chdir(repo);
      await runExec([
        "complete",
        ...["--project", "test", "--task", REVIEW_ID, "--by", "indie", "--msg", "review"],
      ]);

      expect(process.exitCode).toBe(0);
      expect(completeEvents(repo)).toEqual([REVIEW_ID, REVIEW_ID]);
      expect(stderrText()).not.toContain("WARN:");
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });
});
