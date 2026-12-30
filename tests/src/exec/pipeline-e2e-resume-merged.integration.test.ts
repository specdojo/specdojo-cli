import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as spawnSelfModule from "../../../src/shared/spawn-self.js";
import {
  git,
  lastIntegrationCommit,
  PIPELINE_TEST_TIMEOUT_MS,
  PIPELINE_TEST_OPTIONS,
  runExec,
  type PipelineFixture,
  setupPipelineRepository,
  setBehavior,
  readInvocations,
  evidenceRunDir,
  readTaskEvents,
  readResult,
  readWorktreeResult,
  onlyWorktreePath,
  readWorktreePipelineState,
  specdojoRoot,
  usePipelineE2eHooks,
  removePipelineFixture,
  prepareReporterBlock,
  runReporterBlock,
} from "./pipeline-e2e-fixture.js";

// executor / reporter パイプラインの resume E2E の続き（merge の途中・統合済みの branch と、親の検証の
// 失敗からの再開）。PJR-MR0N: resume の describe を 4 ファイルに分けた 4 つ目。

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

  it("refuses the executor resume while the worktree is in the middle of a merge", async () => {
    await startReporterBlock();
    const current = fixture!;
    const taskId = "T-TEST-doc-010";
    const worktree = onlyWorktreePath(worktreeBase!);
    const block = readTaskEvents(current, taskId).find((event) => event.type === "block")!;
    const statePath = join(worktree, String(block.meta?.pipeline_state_ref));
    const state = JSON.parse(readFileSync(statePath, "utf8"));
    state.stages.reporter.status = "succeeded";
    writeFileSync(statePath, JSON.stringify(state), "utf8");
    const gitDir = git(worktree, "rev-parse", "--absolute-git-dir");
    writeFileSync(join(gitDir, "MERGE_HEAD"), git(worktree, "rev-parse", "HEAD") + "\n", "utf8");
    const invocationsBefore = readInvocations(current.logPath);
    const eventsBefore = readTaskEvents(current, taskId);
    vi.mocked(process.stdout.write).mockClear();

    await runExec(["resume", "--project", "test", "--task", taskId, "--resume-from", "executor"]);

    expect(process.exitCode).toBe(1);
    expect(readInvocations(current.logPath)).toEqual(invocationsBefore);
    expect(readTaskEvents(current, taskId)).toEqual(eventsBefore);
    expect(existsSync(join(gitDir, "MERGE_HEAD"))).toBe(true);
    expect(vi.mocked(process.stdout.write).mock.calls.flat().join("")).toContain(
      "a merge is in progress in project",
    );
  });

  it("skips commit and merge when resuming after the branch was already merged", async () => {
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
      "local-gemma-executor": { role: "executor", kind: "ok", lockWorktree: true },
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

    expect(process.exitCode).toBe(1);
    const worktreePath = onlyWorktreePath(worktreeBase);
    expect(
      readTaskEvents(fixture, "T-TEST-doc-010").find((event) => event.type === "block")?.meta,
    ).toMatchObject({ pipeline_stage: "integrate" });
    expect(
      readWorktreePipelineState(worktreeBase, fixture, "T-TEST-doc-010").stages.integrate,
    ).toMatchObject({ status: "failed", attempts: 1 });
    const mergedHead = lastIntegrationCommit(fixture.repo);
    git(fixture.repo, "worktree", "unlock", worktreePath);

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
    expect(lastIntegrationCommit(fixture.repo)).toBe(mergedHead);
    expect(existsSync(worktreePath)).toBe(false);
    const invocations = readInvocations(fixture.logPath);
    expect(invocations.filter((item) => item.role === "executor")).toHaveLength(1);
    expect(invocations.filter((item) => item.role === "reporter")).toHaveLength(1);
    expect(
      readTaskEvents(fixture, "T-TEST-doc-010")
        .map((event) => event.type)
        .sort(),
    ).toEqual(["block", "claim", "complete", "unblock"]);
  });

  it("revalidates a resolved parent-validation failure before resuming the reporter", async () => {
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

    writeFileSync(fixture.parentValidationBehaviorPath, "fail\n", "utf8");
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
    expect(process.exitCode).toBe(1);

    writeFileSync(fixture.parentValidationBehaviorPath, "pass\n", "utf8");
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
    expect(
      readInvocations(fixture.logPath).filter((item) => item.role === "executor"),
    ).toHaveLength(1);
    expect(
      readInvocations(fixture.logPath).filter((item) => item.role === "reporter"),
    ).toHaveLength(2);
    expect(readFileSync(fixture.parentValidationLogPath, "utf8")).toBe("run\nrun\n");
    expect(readResult(fixture, "T-TEST-doc-010")).toContain("status: complete");

    const evidence = JSON.parse(
      readFileSync(join(evidenceRunDir(fixture, "T-TEST-doc-010"), "evidence.json"), "utf8"),
    ) as {
      validations: Array<{ source?: string; status: string; output_tail?: unknown }>;
      superseded_failures?: unknown[];
      log_refs: Array<{ kind: string; path: string }>;
    };
    const timing = {
      started_at: expect.any(String),
      duration_ms: expect.any(Number),
      gate_wait_ms: expect.any(Number),
    };
    expect(evidence.validations).toContainEqual(
      expect.objectContaining({ source: "runner", status: "passed", ...timing }),
    );
    expect(evidence.validations.every((validation) => !("output_tail" in validation))).toBe(true);
    // The failure replaced by the revalidation is still readable from the evidence.
    expect(evidence.superseded_failures).toEqual([
      expect.objectContaining({ source: "runner", status: "failed", ...timing }),
    ]);
    expect(JSON.stringify(evidence.superseded_failures)).toMatch(
      /"output_tail":\{[^}]*integration validation fail/u,
    );
    const retainedFailureLog = evidence.log_refs.find(
      (ref) => ref.kind === "parent-validation-output",
    );
    expect(retainedFailureLog).toBeDefined();
    expect(readFileSync(join(fixture.repo, retainedFailureLog?.path ?? ""), "utf8")).toContain(
      "integration validation fail",
    );
  });

  it("keeps blocking when parent validation still fails after reporter resume", async () => {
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

    writeFileSync(fixture.parentValidationBehaviorPath, "fail\n", "utf8");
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
    expect(process.exitCode).toBe(1);

    await runExec([
      "resume",
      "--project",
      "test",
      "--task",
      "T-TEST-doc-010",
      "--worktree-base",
      worktreeBase,
    ]);

    expect(process.exitCode).toBe(1);
    expect(
      readInvocations(fixture.logPath).filter((item) => item.role === "executor"),
    ).toHaveLength(1);
    expect(readFileSync(fixture.parentValidationLogPath, "utf8")).toBe("run\nrun\n");
    // 失敗時は worktree をマージしないため、ブロック理由はリポジトリ側ではなく
    // worktree 側の result に記録される。
    expect(readWorktreeResult(worktreeBase, fixture, "T-TEST-doc-010")).toContain(
      "parent validation failed: test-integration",
    );
    expect(readResult(fixture, "T-TEST-doc-010")).toContain("status: in_progress");
  });
});
