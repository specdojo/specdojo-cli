import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  evidenceRunDir,
  git,
  mockSelfRunArgs,
  PIPELINE_TEST_OPTIONS,
  PIPELINE_TEST_TIMEOUT_MS,
  readInvocations,
  readResult,
  removePipelineFixture,
  runExec,
  setBehavior,
  setupPipelineRepository,
  usePipelineE2eHooks,
  type PipelineFixture,
} from "./pipeline-e2e-fixture.js";
import {
  buildTicket,
  REGISTER_REL,
  runConfig,
  runExec as runRegisterExec,
  useRegisterPipelineE2eHooks,
  withRepo,
} from "./register-pipeline-e2e-fixture.js";

// PJR-HCRH: タスク実行のシステム機能仕様（sf-task-execution）の V-13・V-14 を、CLI の実行経路で
// 確かめる。合格の条件は「設定した上限のとおりに止まる・待つ」ことで、特定の秒数・本数ではない。

/** 並んで動くはずの executor が、もう 1 件の開始を待つ上限。混んだ機械の遅れより十分に長くする。 */
const MEET_LIMIT_MS = 90_000;

function timelineLines(timelinePath: string): string[] {
  return readFileSync(timelinePath, "utf8").split("\n").filter(Boolean);
}

function eventOf(line: string): string {
  return line.split(" ").at(-1)!;
}

/** The most agents that ran at once, from the start / end lines in time order. */
function maxOverlap(timelinePath: string): number {
  let active = 0;
  let max = 0;
  for (const line of timelineLines(timelinePath)) {
    const event = eventOf(line);
    if (event === "start") active += 1;
    else if (event === "end") active -= 1;
    max = Math.max(max, active);
  }
  return max;
}

function starts(timelinePath: string): number {
  return timelineLines(timelinePath).filter((line) => eventOf(line) === "start").length;
}

function expectMet(timelinePath: string): void {
  const lines = timelineLines(timelinePath);
  expect(
    lines.filter((line) => eventOf(line) === "alone"),
    `the other executor did not start within ${MEET_LIMIT_MS / 1000}s, so the two did not run ` +
      `side by side\ntimeline: ${lines.join(", ")}`,
  ).toEqual([]);
}

/**
 * Fake-agent snippet that records `<id> start` and `<id> end` on `timelinePath`. When `meet` is
 * true, it waits for the other item's `start` and logs `<id> alone` if `MEET_LIMIT_MS` expires;
 * otherwise it holds for 4s so an unexpected overlap shows up in the timeline.
 */
function timelineHoldSnippet({
  timelinePath,
  ids,
  idExpression,
  meet,
}: {
  timelinePath: string;
  ids: readonly [string, string];
  idExpression: string;
  meet: boolean;
}): string {
  return `{
  const { appendFileSync: appendTimeline, readFileSync: readTimeline } = await import("node:fs");
  const id = ${idExpression};
  const other = ${JSON.stringify(ids)}.find((candidate) => candidate !== id);
  if (!id || !other) throw new Error("unexpected executor id: " + String(id));
  const log = (event) => appendTimeline(${JSON.stringify(timelinePath)}, id + " " + event + "\\n", "utf8");
  log("start");
  process.on("exit", () => log("end"));
  const pause = (ms) => new Promise((done) => setTimeout(done, ms));
  if (${meet}) {
    const met = () => readTimeline(${JSON.stringify(timelinePath)}, "utf8").includes(other + " start\\n");
    const deadline = Date.now() + ${MEET_LIMIT_MS};
    while (!met() && Date.now() < deadline) await pause(50);
    if (!met()) log("alone");
  } else {
    await pause(4000);
  }
}`;
}

function edit(path: string, replace: (text: string) => string): void {
  const before = readFileSync(path, "utf8");
  const after = replace(before);
  expect(after).not.toBe(before);
  writeFileSync(path, after, "utf8");
}

describe("resource limits of schedule tasks", PIPELINE_TEST_OPTIONS, () => {
  usePipelineE2eHooks();

  let fixture: PipelineFixture | undefined;
  let worktreeBase: string | undefined;

  function setup(): PipelineFixture {
    fixture = setupPipelineRepository();
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    process.chdir(fixture.repo);
    return fixture;
  }

  function limitOpencodeSeconds(target: PipelineFixture, seconds: number): void {
    edit(join(target.repo, ".specdojo", "exec-defaults.yaml"), (text) =>
      text.replace("  opencode:\n", `  opencode:\n    agent_timeout_seconds: ${seconds}\n`),
    );
    git(target.repo, "commit", "-am", "limit the agent time");
  }

  function stagesOf(target: PipelineFixture, taskId: string): Record<string, { status: string }> {
    const path = join(evidenceRunDir(target, taskId), "pipeline-state.json");
    const state = JSON.parse(readFileSync(path, "utf8")) as {
      stages: Record<string, { status: string }>;
    };
    return state.stages;
  }

  afterEach(async () => {
    await removePipelineFixture(fixture, worktreeBase);
    fixture = undefined;
    worktreeBase = undefined;
  }, PIPELINE_TEST_TIMEOUT_MS);

  describe.skipIf(process.platform === "win32")("agent time limit (V-13)", () => {
    const REASON = "agent timed out after 2s (providers.opencode.agent_timeout_seconds)";

    it("records the executor as the stopped stage with the limit", async () => {
      const target = setup();
      limitOpencodeSeconds(target, 2);
      setBehavior(target.behaviorPath, {
        "local-gemma-executor": { role: "executor", kind: "hang" },
      });

      await runExec(["run", "--project", "test", "--task", "T-TEST-doc-010"]);

      expect(process.exitCode).toBe(1);
      const stages = stagesOf(target, "T-TEST-doc-010");
      expect(stages.executor.status).toBe("failed");
      expect(stages.reporter.status).toBe("pending");
      expect(readResult(target, "T-TEST-doc-010")).toContain(REASON);
    });

    it("stops a single in-place agent and records the limit in the result", async () => {
      const target = setup();
      limitOpencodeSeconds(target, 2);
      setBehavior(target.behaviorPath, {
        "legacy-edit-agent": { role: "legacy", kind: "hang" },
      });

      await runExec(["run", "--project", "test", "--task", "T-TEST-plain-010"]);

      expect(process.exitCode).toBe(1);
      expect(readResult(target, "T-TEST-plain-010")).toContain(REASON);
    });

    // executor の codex は上限を省略しているため 3 秒動いても止まらず、上限のある opencode の
    // reporter だけが止まる。
    it("records the reporter as the stopped stage and does not retry it", async () => {
      const target = setup();
      limitOpencodeSeconds(target, 2);
      setBehavior(target.behaviorPath, {
        "cloud-expert-executor": {
          role: "executor",
          hold: { timelinePath: join(target.agentFixtureDir, "timeline"), ms: 3_000 },
        },
        "local-gemma-reporter": { role: "reporter", kind: "hang" },
      });

      await runExec(["run", "--project", "test", "--task", "T-TEST-deep-010"]);

      expect(process.exitCode).toBe(1);
      const stages = stagesOf(target, "T-TEST-deep-010");
      expect(stages.executor.status).toBe("succeeded");
      expect(stages.reporter).toMatchObject({ status: "failed", attempts: 1 });
      expect(readResult(target, "T-TEST-deep-010")).toContain(REASON);
      // 負荷が高いと、偽の agent が起動を記録する前に止まることがある。
      const reporters = readInvocations(target.logPath).filter((item) => item.role === "reporter");
      expect(reporters.length).toBeLessThanOrEqual(1);
    });
  });

  describe("provider concurrency of exec run --auto (V-14)", () => {
    // doc と deep の 2 件とも opencode（上限 1）の executor を使う構成で、--parallel 2 を流す。
    async function runTwoTasks(extraArgs: string[], options: { meet: boolean }): Promise<string> {
      const target = setup();
      worktreeBase = mkdtempSync(join(tmpdir(), "specdojo-resource-limits-wt-"));
      mockSelfRunArgs();
      const timelinePath = join(target.agentFixtureDir, "timeline");
      writeFileSync(timelinePath, "", "utf8");
      edit(join(target.repo, "schedule", "sch-strategy-test.yaml"), (text) =>
        text.replace("proficiency: expert", "proficiency: normal"),
      );
      edit(join(target.repo, "schedule", "sch-track-test.yaml"), (text) =>
        text.replace(/ {2}- local_id: plain\n[\s\S]*$/u, ""),
      );
      edit(join(target.repo, "fake-agent.mjs"), (text) =>
        text.replace(
          'if (behavior.role === "executor") {',
          () =>
            `if (behavior.role === "executor") {\n${timelineHoldSnippet({
              timelinePath,
              ids: ["doc", "deep"],
              idExpression: "/# Edit Plan: T-TEST-(doc|deep)-/u.exec(prompt)?.[1]",
              meet: options.meet,
            })}`,
        ),
      );
      git(target.repo, "commit", "-am", "two tasks of one provider");
      setBehavior(target.behaviorPath, {
        "local-gemma-executor": {
          role: "executor",
          artifactPath: "docs/test/{local_id}.md",
        },
      });
      await runExec([
        ...["run", "--project", "test", "--auto", "--parallel", "2"],
        ...["--worktree-base", worktreeBase],
        ...extraArgs,
      ]);
      return timelinePath;
    }

    it("keeps auto-selected agents within the cap and starts the deferred task after the release", async () => {
      const timelinePath = await runTwoTasks(["--loop"], { meet: false });

      expect(process.exitCode ?? 0).toBe(0);
      expect(starts(timelinePath)).toBe(2);
      expect(maxOverlap(timelinePath)).toBe(1);
    });

    it("does not apply the cap to an explicitly named executor", { timeout: 240_000 }, async () => {
      const timelinePath = await runTwoTasks(["--executor-by", "local-gemma-executor"], {
        meet: true,
      });

      expectMet(timelinePath);
      expect(process.exitCode ?? 0).toBe(0);
      expect(starts(timelinePath)).toBe(2);
      expect(maxOverlap(timelinePath)).toBe(2);
    });
  });
});

describe("provider concurrency of register worktree runs (V-14)", { timeout: 240_000 }, () => {
  useRegisterPipelineE2eHooks();

  // 2 項目の executor はどちらも opencode の exec-1、reporter は上限の無い claude。
  it.skipIf(process.platform === "win32").each([
    { name: "queues the second executor at a cap of 1", cap: 1, expected: 1, meet: false },
    {
      name: "runs both executors at once when the cap is omitted",
      cap: undefined,
      expected: 2,
      meet: true,
    },
  ])("$name", async ({ cap, expected, meet }) => {
    await withRepo(async ({ root, worktreeBase }) => {
      vi.spyOn(process.stdout, "write").mockImplementation(() => true);
      vi.spyOn(process.stderr, "write").mockImplementation(() => true);
      const timelineDir = mkdtempSync(join(tmpdir(), "specdojo-resource-limits-timeline-"));
      const timelinePath = join(timelineDir, "timeline");
      writeFileSync(timelinePath, "", "utf8");
      if (cap !== undefined) {
        edit(join(root, ".specdojo", "exec-defaults.yaml"), (text) =>
          text.replace("  opencode:\n", `  opencode:\n    max_concurrency: ${cap}\n`),
        );
      }
      edit(join(root, "fake-agent.mjs"), (text) =>
        text.replace(
          "// PJR-QQRH: exec-no-product は",
          () =>
            `if (role === "executor") ${timelineHoldSnippet({
              timelinePath,
              ids: ["PJR-AB12", "PJR-CD34"],
              idExpression: "/PJR-(?:AB12|CD34)/u.exec(process.cwd())?.[0]",
              meet,
            })}\n// PJR-QQRH: exec-no-product は`,
        ),
      );
      writeFileSync(
        join(root, REGISTER_REL, "pjr-cd34-pipeline-test.md"),
        buildTicket("PJR-CD34"),
        "utf8",
      );
      // 並行する 2 項目が登録簿の生成物で衝突しないよう、生成物を git の管理から外す。
      await runConfig(["init"]);
      const generated = git(root, "ls-files", "-ci", "--exclude-standard").split("\n");
      git(root, "rm", "-r", "--cached", "--quiet", ...generated.filter(Boolean));
      git(root, "add", "-A");
      git(root, "commit", "-m", "two register items of one provider");

      try {
        await runRegisterExec([
          ...["run", "--project", "test", "--register", "PJR-AB12", "PJR-CD34"],
          ...["--executor-by", "exec-1", "--reporter-by", "report-1"],
          ...["--worktree", "--worktree-base", worktreeBase, "--parallel", "2"],
        ]);

        if (meet) expectMet(timelinePath);
        expect(process.exitCode ?? 0).toBe(0);
        expect(starts(timelinePath)).toBe(2);
        expect(maxOverlap(timelinePath)).toBe(expected);
      } finally {
        rmSync(timelineDir, { recursive: true, force: true });
      }
    });
  });
});
