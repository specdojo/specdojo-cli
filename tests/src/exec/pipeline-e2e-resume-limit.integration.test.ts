import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildEvent,
  readEventFilesFromDirectory,
  writeEventFile,
} from "../../../src/exec/events.js";
import {
  PIPELINE_TEST_TIMEOUT_MS,
  PIPELINE_TEST_OPTIONS,
  mockSelfRunArgs,
  onlyWorktreePath,
  readInvocations,
  readTaskEvents,
  removePipelineFixture,
  runExec,
  setBehavior,
  setupPipelineRepository,
  type PipelineFixture,
  usePipelineE2eHooks,
} from "./pipeline-e2e-fixture.js";

// PJR-F5R2: 上限で止まった schedule のタスクの再開。引き継ぎ先の重なり、準備の失敗、別の者の unblock、
// 実行中の claim の移動で、記録と担当が食い違わないことを確かめる。

usePipelineE2eHooks();

const DOC = "T-TEST-doc-010";
const DEEP = "T-TEST-deep-010";
const LOCAL = "local-gemma-executor";
const CLOUD = "cloud-expert-executor";
const ORCHESTRATOR = "specdojo-orchestrator";

describe("resume after a usage limit E2E (worktree)", PIPELINE_TEST_OPTIONS, () => {
  let fixture: PipelineFixture | undefined;
  let worktreeBase: string | undefined;

  afterEach(async () => {
    await removePipelineFixture(fixture, worktreeBase);
    worktreeBase = undefined;
    fixture = undefined;
  }, PIPELINE_TEST_TIMEOUT_MS);

  function setup(): PipelineFixture {
    fixture = setupPipelineRepository();
    worktreeBase = mkdtempSync(join(tmpdir(), "specdojo-pipeline-e2e-wt-"));
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    mockSelfRunArgs();
    process.chdir(fixture.repo);
    return fixture;
  }

  const exec = (command: string, ...args: string[]): Promise<void> =>
    runExec([command, "--project", "test", ...args, "--worktree-base", worktreeBase!]);

  // Stops the task at the executor with a limit whose resume time has already come.
  async function startDueLimitBlock(current: PipelineFixture, taskId: string): Promise<void> {
    await exec("run", "--task", taskId, "--worktree");
    const events = readEventFilesFromDirectory(join(current.executionPath, "exec", "events"));
    const block = events.find(({ event }) => event.task_id === taskId && event.type === "block")!;
    const meta = {
      ...block.event.meta,
      limit_deferred: "true",
      limit_auto_resume: "true",
      limit_resume_at: "2026-01-01T00:00:00.000Z",
    };
    writeFileSync(block.path, JSON.stringify({ ...block.event, meta }), "utf8");
  }

  const output = (): string =>
    [...vi.mocked(process.stdout.write).mock.calls, ...vi.mocked(process.stderr.write).mock.calls]
      .flat()
      .join("");

  const eventTypes = (current: PipelineFixture, taskId: string): string[] =>
    readTaskEvents(current, taskId).map((event) => event.type);

  it("keeps the original agent for a due task whose agent is also the requested fallback", async () => {
    const current = setup();
    const artifactPath = "docs/test/{local_id}.md";
    setBehavior(current.behaviorPath, {
      [LOCAL]: { role: "executor", kind: "rate_limit", artifactPath },
      [CLOUD]: { role: "executor", kind: "rate_limit", artifactPath },
    });
    await startDueLimitBlock(current, DOC);
    await startDueLimitBlock(current, DEEP);
    setBehavior(current.behaviorPath, {
      [LOCAL]: { role: "executor", kind: "resume_ok", artifactPath },
      [CLOUD]: { role: "executor", kind: "rate_limit", artifactPath },
    });

    await exec("resume", "--due", "--on-rate-limit", "fallback", "--fallback-executor-by", LOCAL);

    expect(output()).toContain(
      `Ignoring requested executor fallback ${LOCAL}: same as pinned agent ${LOCAL}`,
    );
    for (const [taskId, owner] of [
      [DOC, LOCAL],
      [DEEP, CLOUD],
    ] as const) {
      const events = readTaskEvents(current, taskId);
      expect(events.map((event) => event.type)).toEqual(["claim", "block", "unblock", "complete"]);
      expect(events.at(-1)!.by).toBe(owner);
    }
    expect(process.exitCode ?? 0).toBe(0);
  });

  it.each([
    { resume: ["--due"], broken: ["--fallback-executor-by", "missing-agent"] },
    { resume: ["--due"], broken: ["--executor-by", "missing-agent"] },
    { resume: ["--task", DOC], broken: ["--fallback-executor-by", "missing-agent"] },
  ])(
    "keeps the limit and stage records when $resume $broken stops before the agent",
    async ({ resume, broken }) => {
      const current = setup();
      setBehavior(current.behaviorPath, { [LOCAL]: { role: "executor", kind: "rate_limit" } });
      await startDueLimitBlock(current, DOC);
      const block = readTaskEvents(current, DOC).at(-1)!;

      await exec("resume", ...resume, ...broken);

      expect(process.exitCode).toBe(1);
      // Found by message: two blocks written in the same second have no fixed order.
      const restored = readTaskEvents(current, DOC).find((event) =>
        event.msg?.startsWith("resume setup error"),
      )!;
      expect(eventTypes(current, DOC)).toEqual(["claim", "block", "unblock", "block"]);
      expect(restored).toMatchObject({ by: LOCAL, meta: block.meta });
      expect(restored.meta).toMatchObject({
        limit_auto_resume: "true",
        pipeline_stage: "executor",
      });
      expect(restored.msg).toContain(`exec resume --task ${DOC}`);

      setBehavior(current.behaviorPath, { [LOCAL]: { role: "executor", kind: "resume_ok" } });
      await exec("resume", ...resume);

      expect(process.exitCode ?? 0).toBe(0);
      expect(eventTypes(current, DOC).slice(-2)).toEqual(["unblock", "complete"]);
    },
  );

  it("finishes as the claim owner after another actor unblocked the task", async () => {
    const current = setup();
    setBehavior(current.behaviorPath, { [LOCAL]: { role: "executor", kind: "rate_limit" } });
    await startDueLimitBlock(current, DOC);
    const unblockArgs = ["--task", DOC, "--by", ORCHESTRATOR, "--msg", "go on"];
    await runExec(["unblock", "--project", "test", ...unblockArgs]);
    setBehavior(current.behaviorPath, { [LOCAL]: { role: "executor", kind: "resume_ok" } });

    await exec("resume", "--task", DOC);

    expect(process.exitCode ?? 0).toBe(0);
    expect(readTaskEvents(current, DOC).map(({ type, by }) => [type, by])).toEqual([
      ["claim", LOCAL],
      ["block", LOCAL],
      ["unblock", ORCHESTRATOR],
      ["complete", LOCAL],
    ]);
    expect(readFileSync(join(current.repo, "docs/test/doc.md"), "utf8")).toContain(
      "completed after resume",
    );
  });

  it("blocks with the finished stages when the claim moves while the agents run", async () => {
    const current = setup();
    const timelinePath = join(current.agentFixtureDir, "reporter-timeline.txt");
    setBehavior(current.behaviorPath, {
      "local-gemma-reporter": { role: "reporter", hold: { timelinePath, ms: 3000 } },
    });
    const run = exec("run", "--task", DOC, "--worktree");
    await vi.waitFor(() => expect(existsSync(timelinePath)).toBe(true), { timeout: 60_000 });
    const event = (type: "block" | "unblock", by: string, meta?: string[]): void => {
      const built = buildEvent(type, { task: DOC, by, msg: "take over", meta });
      writeEventFile(join(current.repo, "schedule"), built);
    };
    event("block", LOCAL);
    event("unblock", ORCHESTRATOR, ["take_over=true"]);
    await run;

    expect(process.exitCode).toBe(1);
    const block = readTaskEvents(current, DOC).at(-1)!;
    expect(block).toMatchObject({
      type: "block",
      by: ORCHESTRATOR,
      meta: { pipeline_stage: "integrate", claim_actor: ORCHESTRATOR, stage_actor: LOCAL },
    });
    expect(block.msg).toContain(`exec resume --task ${DOC}`);
    expect(existsSync(onlyWorktreePath(worktreeBase!))).toBe(true);

    await exec("resume", "--task", DOC);

    expect(process.exitCode ?? 0).toBe(0);
    expect(readTaskEvents(current, DOC).at(-1)).toMatchObject({
      type: "complete",
      by: ORCHESTRATOR,
    });
    expect(readInvocations(current.logPath)).toHaveLength(2);
  });
});
