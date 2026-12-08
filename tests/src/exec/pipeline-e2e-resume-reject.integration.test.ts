import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { recordPathForRead } from "../../../src/exec/run-records.js";
import * as spawnSelfModule from "../../../src/shared/spawn-self.js";
import {
  git,
  PIPELINE_TEST_TIMEOUT_MS,
  PIPELINE_TEST_OPTIONS,
  runExec,
  type PipelineFixture,
  setupPipelineRepository,
  setBehavior,
  readInvocations,
  readTaskEvents,
  onlyWorktreePath,
  specdojoRoot,
  usePipelineE2eHooks,
  removePipelineFixture,
  prepareReporterBlock,
  runReporterBlock,
} from "./pipeline-e2e-fixture.js";

// executor / reporter パイプラインの resume E2E の続き（--resume-from executor を拒む条件と、rate limit
// の後の再開）。PJR-MR0N: resume の describe を 4 ファイルに分けた 2 つ目。

usePipelineE2eHooks();

// worktree 経路の失敗と復旧。block イベントに残した stage checkpoint から reporter だけを
// 再開し、executor を再実行しないことを確認する。claim / complete / block は runner が
// specdojo CLI を再起動して記録するため、テストでは同じ CLI を実プロセスとして起動する。
describe("executor / reporter pipeline resume E2E (worktree)", PIPELINE_TEST_OPTIONS, () => {
  let fixture: PipelineFixture | undefined;
  let worktreeBase: string | undefined;

  afterEach(async () => {
    await removePipelineFixture(fixture, worktreeBase);
    worktreeBase = undefined;
    fixture = undefined;
  }, PIPELINE_TEST_TIMEOUT_MS);

  async function startReporterBlock(incomplete = false): Promise<void> {
    ({ fixture, worktreeBase } = prepareReporterBlock(incomplete));
    await runReporterBlock(worktreeBase);
  }

  it.each([
    "integrate-succeeded",
    "executor-failed",
    "non-pipeline",
    "missing-plan",
    "missing-evidence",
    "missing-worktree",
  ] as const)(
    "rejects --resume-from executor for %s without starting agents or unblocking",
    async (scenario) => {
      await startReporterBlock();
      const current = fixture!;
      const taskId = "T-TEST-doc-010";
      const worktree = onlyWorktreePath(worktreeBase!);
      const block = readTaskEvents(current, taskId).find((event) => event.type === "block")!;
      const statePath = join(worktree, String(block.meta?.pipeline_state_ref));
      const state = JSON.parse(readFileSync(statePath, "utf8"));
      let reason: string;
      if (scenario === "integrate-succeeded") {
        state.stages.reporter.status = "succeeded";
        state.stages.integrate = {
          status: "succeeded",
          actor: "local-gemma-executor",
          attempts: 1,
          started_at: state.updated_at,
          completed_at: state.updated_at,
          artifact_ref: null,
        };
        writeFileSync(statePath, JSON.stringify(state), "utf8");
        reason = "integration of run";
      } else if (scenario === "executor-failed") {
        state.stages.executor.status = "failed";
        writeFileSync(statePath, JSON.stringify(state), "utf8");
        reason = "executor stage";
      } else if (scenario === "non-pipeline") {
        reason = "agent_pipeline task";
      } else if (scenario === "missing-plan") {
        rmSync(recordPathForRead(join(worktree, "execution"), "plan", taskId));
        reason = "plan or result is missing";
      } else if (scenario === "missing-evidence") {
        rmSync(join(worktree, String(state.stages.executor.artifact_ref)));
        reason = "evidence is missing or invalid";
      } else {
        git(current.repo, "worktree", "remove", "--force", worktree);
        reason = "no exec worktree";
      }
      const invocationsBefore = readInvocations(current.logPath);
      const eventsBefore = readTaskEvents(current, taskId);
      vi.mocked(process.stdout.write).mockClear();
      vi.mocked(process.stderr.write).mockClear();
      await runExec([
        "resume",
        "--project",
        "test",
        "--task",
        scenario === "non-pipeline" ? "T-TEST-plain-010" : taskId,
        "--resume-from",
        "executor",
      ]);
      expect(process.exitCode).toBe(1);
      expect(readInvocations(current.logPath)).toEqual(invocationsBefore);
      expect(readTaskEvents(current, taskId)).toEqual(eventsBefore);
      const output = [
        ...vi.mocked(process.stdout.write).mock.calls,
        ...vi.mocked(process.stderr.write).mock.calls,
      ]
        .flat()
        .join("");
      expect(output).toContain(reason);
    },
  );

  // rate limit で止まった executor を --task 経路で resume し、plan の対象を網羅するかを
  // 確かめる。rate limit の block イベントへ pipeline_state_ref が書かれないと resume できない
  // （PJR-TDB0 で修正）。
  it("rechecks every plan target when an executor resumes after a rate limit", async () => {
    fixture = setupPipelineRepository();
    worktreeBase = mkdtempSync(join(tmpdir(), "specdojo-pipeline-e2e-wt-"));
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    vi.spyOn(spawnSelfModule, "selfRunArgs").mockImplementation((subArgs: string[]) => [
      process.execPath,
      [
        join(specdojoRoot, "node_modules", ".bin", "tsx"),
        join(specdojoRoot, "src", "specdojo.ts"),
        ...subArgs,
      ],
    ]);
    process.chdir(fixture.repo);

    setBehavior(fixture.behaviorPath, {
      "local-gemma-executor": { role: "executor", kind: "rate_limit" },
    });
    await runExec([
      "run",
      "--project",
      "test",
      "--task",
      "T-TEST-doc-010",
      "--worktree",
      "--worktree-base",
      worktreeBase,
    ]);
    // rate limit は他の失敗と異なり、再開可能な中断として exitCode を設定しない。
    expect(process.exitCode).toBeUndefined();
    expect(
      readInvocations(fixture.logPath).filter((item) => item.role === "reporter"),
    ).toHaveLength(0);

    setBehavior(fixture.behaviorPath, {
      "local-gemma-executor": { role: "executor", kind: "resume_ok" },
    });
    await runExec([
      "resume",
      "--project",
      "test",
      "--task",
      "T-TEST-doc-010",
      "--worktree-base",
      worktreeBase,
    ]);

    expect(process.exitCode ?? 0).toBe(0);
    const invocations = readInvocations(fixture.logPath);
    const executors = invocations.filter((item) => item.role === "executor");
    expect(executors).toHaveLength(2);
    expect(executors[1].prompt).toContain("resumes an interrupted attempt");
    expect(executors[1].prompt).toContain("`docs/test/doc.md`");
    expect(invocations.filter((item) => item.role === "reporter")).toHaveLength(1);
    expect(readFileSync(join(fixture.repo, "docs", "test", "doc.md"), "utf8")).toContain(
      "completed after resume",
    );

    const evidenceRoot = join(fixture.repo, "execution", "runs", "schedule", "T-TEST-doc-010");
    const latestRun = readdirSync(evidenceRoot).sort().at(-1)!;
    const evidence = JSON.parse(
      readFileSync(join(evidenceRoot, latestRun, "evidence.json"), "utf8"),
    ) as { target_coverage?: Array<{ target: string; path?: string }> };
    expect(evidence.target_coverage).toEqual([
      { target: "test:doc", status: "changed", path: "docs/test/doc.md", reason: "" },
    ]);
  });
});
