import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { readEventFilesFromDirectory } from "../../../src/exec/events.js";
import { recordPathForRead } from "../../../src/exec/run-records.js";
import {
  git,
  lastIntegrationCommit,
  PIPELINE_TEST_TIMEOUT_MS,
  PIPELINE_TEST_OPTIONS,
  runExec,
  type PipelineFixture,
  setBehavior,
  readInvocations,
  evidenceRunDir,
  readTaskEvents,
  readResult,
  onlyWorktreePath,
  usePipelineE2eHooks,
  removePipelineFixture,
  prepareReporterBlock,
  runReporterBlock,
} from "./pipeline-e2e-fixture.js";

// executor / reporter パイプラインの resume E2E の続き（executor の段からのやり直しと、executor の交代）。
// PJR-MR0N: resume の describe を 4 ファイルに分けた 1 つ目。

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

  it.each(["blocked", "doing", "incomplete"] as const)(
    "restarts a %s reporter run at executor using the edited worktree plan and existing changes",
    async (scenario) => {
      await startReporterBlock(scenario === "incomplete");
      const current = fixture!;
      const base = worktreeBase!;
      const worktree = onlyWorktreePath(base);
      const taskId = "T-TEST-doc-010";
      const block = readTaskEvents(current, taskId).find((event) => event.type === "block")!;
      const stateRef = String(block.meta?.pipeline_state_ref);
      const statePath = join(worktree, stateRef);
      if (scenario === "doing") {
        // Simulate interruption before a block event was persisted: only the original claim
        // remains, so resume has to discover the run without pipeline metadata in the events.
        const eventsDir = join(current.executionPath, "exec", "events");
        for (const { path, event } of readEventFilesFromDirectory(eventsDir)) {
          if (event.task_id === taskId && event.type === "block") rmSync(path);
        }
      }
      const planRef = relative(
        current.repo,
        recordPathForRead(current.executionPath, "plan", taskId),
      );
      const rootPlan = readFileSync(join(current.repo, planRef), "utf8");
      const editedPlan = rootPlan.replace(
        "`共通規約 sha256:",
        "Preserve prior work and apply the RKHR additional instructions.\n\n`共通規約 sha256:",
      );
      writeFileSync(join(worktree, planRef), editedPlan, "utf8");
      const artifactRef = join("docs", "test", "doc.md");
      const priorArtifact = readFileSync(join(worktree, artifactRef), "utf8");
      const priorWork = priorArtifact + "\nPreserve this manual change.\n\n";
      writeFileSync(join(worktree, artifactRef), priorWork, "utf8");
      const stateBefore = readFileSync(statePath, "utf8");
      const eventsBefore = readTaskEvents(current, taskId);
      const args = [
        "resume",
        "--project",
        "test",
        "--task",
        taskId,
        "--resume-from",
        "executor",
        "--worktree-base",
        base,
      ];
      await runExec([...args, "--dry-run"]);
      expect(process.exitCode ?? 0).toBe(0);
      expect(readFileSync(statePath, "utf8")).toBe(stateBefore);
      expect(readFileSync(join(current.repo, planRef), "utf8")).toBe(rootPlan);
      expect(readFileSync(join(worktree, planRef), "utf8")).toBe(editedPlan);
      expect(readTaskEvents(current, taskId)).toEqual(eventsBefore);
      expect(
        readInvocations(current.logPath).filter((item) => item.role === "executor"),
      ).toHaveLength(1);

      setBehavior(current.behaviorPath, {
        "local-gemma-executor": {
          role: "executor",
          kind: "resume_ok",
          artifactPath: "docs/test/doc.md",
        },
      });
      await runExec(args);
      expect(process.exitCode ?? 0).toBe(0);
      const invocations = readInvocations(current.logPath);
      expect(invocations.map((item) => item.role)).toEqual([
        "executor",
        "reporter",
        "executor",
        "reporter",
      ]);
      expect(invocations[2].prompt).toContain("RKHR additional instructions");
      expect(invocations[2].prompt).toContain("`docs/test/doc.md`");
      expect(invocations[3].prompt).toContain("RKHR additional instructions");
      for (const invocation of invocations.slice(2)) {
        expect(invocation.prompt).toContain("記法・リンク規約（共通）");
        expect(invocation.prompt).not.toContain("共通規約 sha256:");
      }
      if (scenario === "incomplete") {
        expect(invocations[2].prompt).toContain("finish the remaining plan instructions");
      }
      expect(readFileSync(join(current.repo, artifactRef), "utf8")).toBe(
        priorWork + "# completed after resume\n",
      );
      expect(readFileSync(join(current.repo, planRef), "utf8")).toBe(editedPlan);
      // PJR-SX7G: exec ブランチの commit は統合の直前に 1 件へ畳まれる。直した plan はその 1 件に入る。
      const commitLog = git(
        current.repo,
        "show",
        "--name-only",
        "--format=",
        `${lastIntegrationCommit(current.repo)}^2`,
      );
      expect(commitLog).toContain(planRef);
      expect(readResult(current, taskId)).toContain("status: complete");
      const state = JSON.parse(
        readFileSync(join(evidenceRunDir(current, taskId), "pipeline-state.json"), "utf8"),
      );
      expect(state.stages.executor).toMatchObject({ status: "succeeded", attempts: 2 });
      expect(state.stages.reporter.status).toBe("succeeded");
      expect(state.stages.integrate.status).toBe("succeeded");
      expect(
        readTaskEvents(current, taskId).filter((event) => event.type === "unblock"),
      ).toHaveLength(scenario === "doing" ? 0 : 1);
      if (scenario !== "doing") {
        expect(
          readTaskEvents(current, taskId).find((event) => event.type === "unblock")?.meta,
        ).toMatchObject({
          pipeline_stage: "executor",
          pipeline_state_ref: stateRef,
        });
      }
      expect(existsSync(worktree)).toBe(false);
    },
  );

  it.each(["blocked", "doing"] as const)(
    "transfers the claim and completes when --resume-from executor switches to a different --executor-by (%s)",
    async (scenario) => {
      await startReporterBlock();
      const current = fixture!;
      const base = worktreeBase!;
      const worktree = onlyWorktreePath(base);
      const taskId = "T-TEST-doc-010";
      const block = readTaskEvents(current, taskId).find((event) => event.type === "block")!;
      const stateRef = String(block.meta?.pipeline_state_ref);
      if (scenario === "doing") {
        const eventsDir = join(current.executionPath, "exec", "events");
        for (const { path, event } of readEventFilesFromDirectory(eventsDir)) {
          if (event.task_id === taskId && event.type === "block") rmSync(path);
        }
      }
      const artifactRef = join("docs", "test", "doc.md");
      const priorArtifact = readFileSync(join(worktree, artifactRef), "utf8");
      const priorWork = priorArtifact + "\nPreserve this manual change across executor switch.\n\n";
      writeFileSync(join(worktree, artifactRef), priorWork, "utf8");
      const preparedPlan = readFileSync(
        recordPathForRead(
          join(worktree, relative(current.repo, current.executionPath)),
          "plan",
          taskId,
        ),
        "utf8",
      );
      const eventsBefore = readTaskEvents(current, taskId);
      const args = [
        "resume",
        "--project",
        "test",
        "--task",
        taskId,
        "--resume-from",
        "executor",
        "--executor-by",
        "cloud-expert-executor",
        "--worktree-base",
        base,
      ];
      await runExec([...args, "--dry-run"]);
      expect(process.exitCode ?? 0).toBe(0);
      expect(readTaskEvents(current, taskId)).toEqual(eventsBefore);

      setBehavior(current.behaviorPath, {
        "cloud-expert-executor": {
          role: "executor",
          kind: "resume_ok",
          artifactPath: "docs/test/doc.md",
        },
      });
      await runExec(args);
      expect(process.exitCode ?? 0).toBe(0);

      const invocations = readInvocations(current.logPath);
      expect(invocations.map((item) => item.nickname)).toEqual([
        "local-gemma-executor",
        "local-gemma-reporter",
        "cloud-expert-executor",
        "local-gemma-reporter",
      ]);
      expect(readFileSync(current.parentValidationLogPath, "utf8")).toBe("run\nrun\n");
      expect(readFileSync(join(current.repo, artifactRef), "utf8")).toBe(
        priorWork + "# completed after resume\n",
      );
      expect(readResult(current, taskId)).toContain("status: complete");
      const state = JSON.parse(
        readFileSync(join(evidenceRunDir(current, taskId), "pipeline-state.json"), "utf8"),
      );
      expect(state.stages.executor).toMatchObject({
        status: "succeeded",
        actor: "cloud-expert-executor",
        attempts: 2,
      });
      expect(state.stages.reporter.status).toBe("succeeded");
      expect(state.stages.integrate.status).toBe("succeeded");
      expect(existsSync(worktree)).toBe(false);
      const planRef = relative(
        current.repo,
        recordPathForRead(current.executionPath, "plan", taskId),
      );
      // PJR-SX7G: exec ブランチの commit は 1 件へ畳まれるため、統合した plan が prepare の内容の
      // ままであることで、executor の切り替えが plan を変えていないことを確かめる。
      // git() は出力の前後の空白を落とすため、比べる側も揃える。
      expect(git(current.repo, "show", `${lastIntegrationCommit(current.repo)}^2:${planRef}`)).toBe(
        preparedPlan.trim(),
      );

      const taskEvents = readTaskEvents(current, taskId);
      expect(taskEvents.filter((event) => event.type === "unblock")).toHaveLength(0);
      expect(taskEvents.filter((event) => event.type === "release")).toEqual([
        expect.objectContaining({
          type: "release",
          task_id: taskId,
          by: "local-gemma-executor",
          meta: expect.objectContaining({
            pipeline_resume_released: "true",
            replaced_by: "cloud-expert-executor",
          }),
        }),
      ]);
      expect(
        taskEvents.find((event) => event.type === "claim" && event.by === "cloud-expert-executor"),
      ).toMatchObject({
        type: "claim",
        task_id: taskId,
        by: "cloud-expert-executor",
        meta: {
          pipeline_stage: "executor",
          pipeline_state_ref: stateRef,
          pipeline_resume_claimed: "true",
          previous_actor: "local-gemma-executor",
        },
      });
      expect(taskEvents.find((event) => event.type === "complete")).toMatchObject({
        type: "complete",
        task_id: taskId,
        by: "cloud-expert-executor",
      });
    },
  );
});
