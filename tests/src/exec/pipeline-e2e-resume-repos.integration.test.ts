import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PipelineState } from "../../../src/exec/pipeline-state.js";
import {
  git,
  mockSelfRunArgs,
  onlyWorktreePath,
  PIPELINE_TEST_OPTIONS,
  PIPELINE_TEST_TIMEOUT_MS,
  readInvocations,
  readResult,
  readTaskEvents,
  removePipelineFixture,
  runExec,
  setBehavior,
  setupPipelineRepository,
  usePipelineE2eHooks,
  evidenceRunDir,
  type PipelineFixture,
} from "./pipeline-e2e-fixture.js";
import { initProductRepository, rejectMergeCommit } from "./register-pipeline-e2e-fixture.js";

// PJR-AC7B: `repos` を宣言した project の schedule の task を、統合の段から executor へ戻す。
// register の側は register-resume-from-integration-repos.integration.test.ts で確かめる。

usePipelineE2eHooks();

const TASK_ID = "T-TEST-doc-010";
// PJR-7VTQ: 設定が無いときのプロダクトの作業ブランチ（`feature/{topic}`、topic は task ID の小文字）。
const EXEC_BRANCH = `feature/${TASK_ID.toLowerCase()}`;

describe(
  "exec resume --resume-from executor with a product repository",
  PIPELINE_TEST_OPTIONS,
  () => {
    let fixture: PipelineFixture | undefined;
    let worktreeBase: string | undefined;
    let app: string | undefined;

    afterEach(async () => {
      await removePipelineFixture(fixture, worktreeBase);
      if (app) rmSync(app, { recursive: true, force: true });
      fixture = undefined;
      worktreeBase = undefined;
      app = undefined;
    }, PIPELINE_TEST_TIMEOUT_MS);

    // プロダクトを変えない run を、プロジェクトの merge だけを拒んで統合の段で止める。
    async function stopInIntegration(): Promise<{
      current: PipelineFixture;
      product: string;
      resume: () => Promise<void>;
      readOutput: () => string;
      statePath: string;
    }> {
      const current = (fixture = setupPipelineRepository());
      const base = (worktreeBase = mkdtempSync(join(tmpdir(), "specdojo-pipeline-e2e-wt-")));
      const product = (app = `${current.repo}-app`);
      initProductRepository(product, "app");
      const configPath = join(current.repo, ".specdojo", "specdojo.config.json");
      const config = JSON.parse(readFileSync(configPath, "utf8"));
      config.projects.test.repos = [
        { name: "app", path: `../${basename(product)}`, setup: { install: false, build: false } },
      ];
      writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
      // opencode は --agent の名前に product worktree の許可を注入するため、名前を渡す。
      const defaultsPath = join(current.repo, ".specdojo", "exec-defaults.yaml");
      const defaults = readFileSync(defaultsPath, "utf8");
      expect(defaults).toContain("--nickname {nickname}");
      writeFileSync(
        defaultsPath,
        defaults.replaceAll("--nickname {nickname}", "--nickname {nickname} --agent fake-agent"),
        "utf8",
      );
      git(current.repo, "commit", "--quiet", "-am", "configure the product repository");
      const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
      const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
      const readOutput = (): string =>
        [...stdout.mock.calls, ...stderr.mock.calls].map(([chunk]) => String(chunk)).join("");
      mockSelfRunArgs();
      process.chdir(current.repo);

      const allowMerge = rejectMergeCommit(current.repo);
      await runExec([
        ...["run", "--project", "test", "--task", TASK_ID],
        ...["--worktree", "--worktree-base", base],
      ]);
      allowMerge();
      expect(process.exitCode, readOutput()).toBe(1);
      const block = readTaskEvents(current, TASK_ID).find((event) => event.type === "block")!;
      expect(block?.meta, readOutput()).toMatchObject({ pipeline_stage: "integrate" });
      const statePath = join(
        onlyWorktreePath(base),
        "project",
        String(block.meta?.pipeline_state_ref),
      );
      const state = JSON.parse(readFileSync(statePath, "utf8")) as PipelineState;
      expect(state.stages.integrate?.repos).toMatchObject({
        app: { status: "unchanged" },
        project: { status: "failed" },
      });
      return {
        current,
        product,
        statePath,
        readOutput,
        resume: () =>
          runExec([
            ...["resume", "--project", "test", "--task", TASK_ID],
            ...["--resume-from", "executor", "--worktree-base", base],
          ]),
      };
    }

    it("re-runs the executor when the product was left unchanged", async () => {
      const { current, product, resume, readOutput } = await stopInIntegration();
      writeFileSync(join(product, "fix.md"), "# fix on the target\n", "utf8");
      git(product, "add", "fix.md");
      git(product, "commit", "--quiet", "-m", "fix on the target");
      const target = git(product, "rev-parse", "HEAD");
      setBehavior(current.behaviorPath, {
        "local-gemma-executor": {
          role: "executor",
          kind: "resume_ok",
          artifactPath: "docs/test/doc.md",
        },
      });

      await resume();

      expect(process.exitCode ?? 0, readOutput()).toBe(0);
      expect(readOutput()).toContain("[sync] app: ");
      expect(readOutput()).not.toContain("already integrated");
      expect(readInvocations(current.logPath).map((item) => item.role)).toEqual([
        "executor",
        "reporter",
        "executor",
        "reporter",
      ]);
      expect(readResult(current, TASK_ID)).toContain("status: complete");
      // 変更の無いプロダクトには、統合しても commit を足さない。
      expect(git(product, "rev-parse", "HEAD")).toBe(target);
      const state = JSON.parse(
        readFileSync(join(evidenceRunDir(current, TASK_ID), "pipeline-state.json"), "utf8"),
      ) as PipelineState;
      expect(state.stages.integrate).toMatchObject({
        status: "succeeded",
        repos: { app: { status: "unchanged" }, project: { status: "merged" } },
      });
    });

    it("refuses when Git shows a merged product whose record is still pending", async () => {
      const { current, product, resume, readOutput, statePath } = await stopInIntegration();
      // merge の直後に落ちた run を作る: exec branch の commit は統合先にあり、記録は pending のまま。
      const worktree = join(onlyWorktreePath(worktreeBase!), "app");
      writeFileSync(join(worktree, "feature.md"), "# feature\n", "utf8");
      git(worktree, "add", "feature.md");
      git(worktree, "commit", "--quiet", "-m", "feature");
      git(product, "merge", "--quiet", "--no-ff", "-m", "integrate", EXEC_BRANCH);
      const state = JSON.parse(readFileSync(statePath, "utf8")) as PipelineState;
      const pending = { status: "pending", commit: null, merged_at: null } as const;
      state.stages.integrate!.repos = { app: pending, project: pending };
      writeFileSync(statePath, JSON.stringify(state), "utf8");
      const invocations = readInvocations(current.logPath);
      const events = readTaskEvents(current, TASK_ID);

      await resume();

      expect(process.exitCode).toBe(1);
      expect(readOutput()).toContain(
        `already integrated repositories: app; run exec resume --task ${TASK_ID} to finish`,
      );
      expect(readInvocations(current.logPath)).toEqual(invocations);
      expect(readTaskEvents(current, TASK_ID)).toEqual(events);
      expect(JSON.parse(readFileSync(statePath, "utf8"))).toEqual(state);
    });
  },
);
