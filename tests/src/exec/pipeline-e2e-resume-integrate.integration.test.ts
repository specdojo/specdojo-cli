import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readAllEventFiles } from "../../../src/exec/events.js";
import { readSpecdojoFields } from "../../../src/register/item.js";
import * as spawnSelfModule from "../../../src/shared/spawn-self.js";
import {
  git,
  firstParentWithoutBookkeeping,
  lastIntegrationCommit,
  parentsOf,
  uncommittedExecutionRecords,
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

// executor / reporter パイプラインの resume E2E の続き（reporter の段と統合の段からの再開）。
// PJR-MR0N: resume の describe を 4 ファイルに分けた 3 つ目。

usePipelineE2eHooks();

// 中身のある pre-merge-commit hook があると、統合は 1 件の commit にせず merge commit で入れる。
// merge の途中で拒まれる場合を確かめるテストで使う。
function requireMergeCommit(repo: string): void {
  const hook = join(repo, ".git", "hooks", "pre-merge-commit");
  writeFileSync(hook, "#!/bin/sh\nexit 0\n", "utf8");
  chmodSync(hook, 0o755);
}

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

  it("resumes the reporter from persisted evidence instead of rerunning the executor", async () => {
    fixture = setupPipelineRepository();
    worktreeBase = mkdtempSync(join(tmpdir(), "specdojo-pipeline-e2e-wt-"));
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    // 子プロセスとして再起動する自コマンドを、この作業ツリーの specdojo CLI に固定する。
    vi.spyOn(spawnSelfModule, "selfRunArgs").mockImplementation((subArgs: string[]) => [
      process.execPath,
      [
        join(specdojoRoot, "node_modules", ".bin", "tsx"),
        join(specdojoRoot, "src", "specdojo.ts"),
        ...subArgs,
      ],
    ]);
    process.chdir(fixture.repo);
    const firstParentBefore = firstParentWithoutBookkeeping(fixture.repo).length;

    // 1回目: reporter がプロセス失敗し、executor evidence を残したまま blocked になる。
    setBehavior(fixture.behaviorPath, {
      "local-gemma-reporter": { role: "reporter", kind: "fail" },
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
    expect(firstParentWithoutBookkeeping(fixture.repo)).toHaveLength(firstParentBefore);
    // 失敗の後も、block のイベントと run の記録は記帳 commit に入り、root に残らない。
    // PJR-FF88: 記帳の題名は、最後に起きたことと、タスクの名前を言う。
    expect(git(fixture.repo, "log", "-1", "--pretty=%B")).toBe(
      [
        "docs(exec T-TEST-doc-010): 中断: Local pipeline document",
        "",
        "Exec-Event: claim",
        "Exec-Event: block",
        "Refs: test:T-TEST-doc-010",
      ].join("\n"),
    );
    expect(uncommittedExecutionRecords(fixture.repo)).toEqual([]);
    const blockEvent = readTaskEvents(fixture, "T-TEST-doc-010").find(
      (event) => event.type === "block",
    );
    expect(blockEvent?.meta).toMatchObject({ pipeline_stage: "reporter" });
    expect(String(blockEvent?.meta?.pipeline_state_ref)).toContain("pipeline-state.json");
    expect(String(blockEvent?.meta?.evidence_ref)).toContain("evidence.json");

    const commitsAfterFailure = Number(git(fixture.repo, "rev-list", "--count", "HEAD"));

    // 2回目: reporter を復旧させて再開する。executor は再実行されない。
    setBehavior(fixture.behaviorPath, {});
    await runExec([
      "resume",
      "--project",
      "test",
      "--task",
      "T-TEST-doc-010",
      "--worktree-base",
      worktreeBase,
    ]);

    const invocations = readInvocations(fixture.logPath);
    expect(invocations.filter((item) => item.role === "executor")).toHaveLength(1);
    expect(invocations.filter((item) => item.role === "reporter")).toHaveLength(2);
    expect(readFileSync(fixture.parentValidationLogPath, "utf8")).toBe("run\n");
    expect(firstParentWithoutBookkeeping(fixture.repo)).toHaveLength(firstParentBefore + 1);
    const integration = lastIntegrationCommit(fixture.repo);
    expect(git(fixture.repo, "log", "-1", "--pretty=%s", integration)).toMatch(
      /^exec\(T-TEST-doc-010\): /,
    );
    // PJR-FF88: 失敗の後の記帳 commit が同じ run の記録を先に入れたため、3 方向 merge で衝突する。
    // 登録簿の項目と同じく、このときは 1 件にせず merge commit で入れる。
    expect(parentsOf(fixture.repo, integration)).toHaveLength(2);
    // 統合の後に書いた complete も記帳 commit に入る。
    expect(git(fixture.repo, "log", "-1", "--pretty=%s")).toBe(
      "docs(exec T-TEST-doc-010): 完了: Local pipeline document",
    );
    expect(uncommittedExecutionRecords(fixture.repo)).toEqual([]);
    // PJR-SX7G: prepare・成果物・統合段の state の commit は畳んだ 1 件になる。再開で増えるのは
    // 畳んだ 1 件・merge commit・記帳 commit の 3 件。
    expect(Number(git(fixture.repo, "rev-list", "--count", "HEAD"))).toBe(commitsAfterFailure + 3);
    expect(git(fixture.repo, "log", "-1", "--format=%B", `${integration}^2`)).toContain(
      "Folded-Exec-Commits: exec(T-TEST-doc-010): prepare execution",
    );

    const result = readResult(fixture, "T-TEST-doc-010");
    expect(result).toContain("status: complete");
    expect(result).toContain("成果物を更新し、検証を完了した。");
    // 同一秒に書かれるイベントはファイル名順が確定しないため、種別の集合で確認する。
    const eventTypes = readTaskEvents(fixture, "T-TEST-doc-010").map((event) => event.type);
    expect(eventTypes.sort()).toEqual(["block", "claim", "complete", "unblock"]);
  });

  it("blocks non-target changes after reporter resume and resumes only integration after review", async () => {
    await startReporterBlock();
    const current = fixture!;
    expect(readInvocations(current.logPath).map((item) => item.role)).toEqual([
      "executor",
      "reporter",
    ]);
    const base = worktreeBase!;
    const worktree = onlyWorktreePath(base);
    const taskId = "T-TEST-doc-010";
    const rootHead = lastIntegrationCommit(current.repo);
    const strayPaths = [
      "docs/ja/projects/prj-0001/010-deliverables-catalog/dct-bes-index.yaml",
      "docs/specdojo/schemas/v1/esil.schema.yaml",
      "packages/docs-site/sidebar-config.ts",
      "docs/test/undeclared.schema.yaml",
    ];
    for (const path of strayPaths) {
      mkdirSync(dirname(join(worktree, path)), { recursive: true });
      writeFileSync(join(worktree, path), "excluded change\n", "utf8");
    }
    setBehavior(current.behaviorPath, {});
    const resumeArgs = ["resume", "--project", "test", "--task", taskId, "--worktree-base", base];

    await runExec(resumeArgs);

    expect(process.exitCode).toBe(1);
    expect(lastIntegrationCommit(current.repo)).toBe(rootHead);
    const result = readWorktreeResult(base, current, taskId);
    expect(result).toContain("status: blocked");
    expect(result).toContain("`commit-scope`");
    expect(result).not.toContain("agent-commit-scope");
    const blockReason = readSpecdojoFields(result).block_reason;
    expect(blockReason).toContain("uncommitted=4");
    for (const path of strayPaths) {
      expect(readFileSync(join(worktree, path), "utf8")).toBe("excluded change\n");
      expect(blockReason).toContain(path);
      expect(existsSync(join(current.repo, path))).toBe(false);
    }
    const state = readWorktreePipelineState(base, current, taskId);
    expect(state.stages.reporter.status).toBe("succeeded");
    expect(state.stages.integrate.status).toBe("failed");
    const runDir = evidenceRunDir(
      { ...current, executionPath: join(worktree, "execution") },
      taskId,
    );
    const integrateLog = readFileSync(join(runDir, "integrate.log"), "utf8");
    for (const path of strayPaths) expect(integrateLog).toContain(path);
    const beforeResume = readInvocations(current.logPath);
    expect(beforeResume.map((item) => item.role)).toEqual(["executor", "reporter", "reporter"]);
    // Same-second block events must keep the integration failure as the latest stop.
    expect(readAllEventFiles(join(current.repo, "schedule")).at(-1)?.event).toMatchObject({
      type: "block",
      meta: { pipeline_stage: "integrate" },
    });

    // After reviewing the excluded change, only the runner-owned integration is retried.
    for (const path of strayPaths) rmSync(join(worktree, path));
    await runExec(resumeArgs);

    expect(process.exitCode ?? 0).toBe(0);
    expect(readInvocations(current.logPath)).toEqual(beforeResume);
    expect(readResult(current, taskId)).toContain("status: complete");
    expect(readFileSync(join(current.repo, "docs/test/doc.md"), "utf8")).toContain(
      "local-gemma-executor",
    );
    expect(existsSync(worktree)).toBe(false);
  });

  it("aborts a hook-rejected merge commit and resumes only integration", async () => {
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

    const rejectMarker = join(fixture.repo, ".git", "reject-integration-commit");
    // exec branch 上の commit は通し、root の merge commit だけを落とす。
    const hookPath = join(fixture.repo, ".git", "hooks", "commit-msg");
    writeFileSync(rejectMarker, "reject\n", "utf8");
    writeFileSync(
      hookPath,
      [
        "#!/bin/sh",
        `if [ -f '${rejectMarker}' ] && git rev-parse --verify --quiet MERGE_HEAD >/dev/null; then`,
        "  printf '\\033[31m╭── hook output ──╮\\033[0m\\n' >&2",
        "  printf '┃ typecheck ❯\\n' >&2",
        "  printf '┃ src/demo.ts(1,1): error TS2322: schedule merge rejected\\n' >&2",
        "  printf '╰─────────────────╯\\n' >&2",
        "  exit 1",
        "fi",
        "exit 0",
        "",
      ].join("\n"),
      "utf8",
    );
    chmodSync(hookPath, 0o755);
    requireMergeCommit(fixture.repo);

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
    const repo = fixture.repo;
    expect(() => git(repo, "rev-parse", "--verify", "MERGE_HEAD")).toThrow();
    expect(
      readWorktreePipelineState(worktreeBase, fixture, "T-TEST-doc-010").stages.integrate,
    ).toMatchObject({ status: "failed", attempts: 1 });
    expect(
      readTaskEvents(fixture, "T-TEST-doc-010").find((event) => event.type === "block")?.meta,
    ).toMatchObject({ pipeline_stage: "integrate" });
    const worktreePath = onlyWorktreePath(worktreeBase);
    expect(git(fixture.repo, "branch", "--list", "exec/test-T-TEST-doc-010")).toContain(
      "exec/test-T-TEST-doc-010",
    );
    const executionRelativePath = relative(fixture.repo, fixture.executionPath);
    const worktreeRunDir = join(
      worktreePath,
      executionRelativePath,
      "runs",
      "schedule",
      "T-TEST-doc-010",
      readdirSync(
        join(worktreePath, executionRelativePath, "runs", "schedule", "T-TEST-doc-010"),
      )[0]!,
    );
    const integrateLog = readFileSync(join(worktreeRunDir, "integrate.log"), "utf8");
    expect(integrateLog.split("\n")).toContain("╭── hook output ──╮");
    expect(integrateLog).not.toContain("\u001b");
    expect(integrateLog).toContain("--- merge --abort ---\nexit: 0");

    rmSync(rejectMarker);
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
    expect(invocations.filter((item) => item.role === "executor")).toHaveLength(1);
    expect(invocations.filter((item) => item.role === "reporter")).toHaveLength(1);
    expect(readResult(fixture, "T-TEST-doc-010")).toContain("status: complete");
    const mergedState = JSON.parse(
      readFileSync(join(evidenceRunDir(fixture, "T-TEST-doc-010"), "pipeline-state.json"), "utf8"),
    ) as { stages: Record<string, { status: string; attempts: number }> };
    expect(mergedState.stages.integrate).toMatchObject({ status: "succeeded", attempts: 2 });
  });

  // PJR-C4YW: 統合だけの再開でも、統合先を取り込んだ内容を親の検証で確かめてから統合する。
  it("blocks an integration retry whose validations fail on the merged target", async () => {
    await startReporterBlock();
    const current = fixture!;
    const base = worktreeBase!;
    const taskId = "T-TEST-doc-010";
    const worktree = onlyWorktreePath(base);
    const resumeArgs = ["resume", "--project", "test", "--task", taskId, "--worktree-base", base];
    // 対象外の変更で、reporter が終わった後の統合の段に止める。
    const stray = join(worktree, "packages/docs-site/sidebar-config.ts");
    mkdirSync(dirname(stray), { recursive: true });
    writeFileSync(stray, "excluded change\n", "utf8");
    setBehavior(current.behaviorPath, {});
    await runExec(resumeArgs);
    expect(readWorktreePipelineState(base, current, taskId).stages.integrate.status).toBe("failed");
    rmSync(stray);
    writeFileSync(join(current.repo, "develop-fix.md"), "# develop fix\n", "utf8");
    git(current.repo, "add", "--", "develop-fix.md");
    git(current.repo, "commit", "--no-verify", "-m", "change on the integration target");
    const rootHead = lastIntegrationCommit(current.repo);
    const invocations = readInvocations(current.logPath);
    writeFileSync(current.parentValidationLogPath, "", "utf8");
    writeFileSync(current.parentValidationBehaviorPath, "fail\n", "utf8");

    await runExec(resumeArgs);

    expect(process.exitCode).toBe(1);
    expect(readFileSync(current.parentValidationLogPath, "utf8")).toBe("run\n");
    expect(lastIntegrationCommit(current.repo)).toBe(rootHead);
    expect(existsSync(join(worktree, "develop-fix.md"))).toBe(true);
    expect(readWorktreePipelineState(base, current, taskId).stages.integrate.status).toBe("failed");
    const reason = readSpecdojoFields(readWorktreeResult(base, current, taskId)).block_reason;
    expect(reason).toContain("parent validation failed: ");
    expect(reason).toContain("test-integration");
    expect(reason).toContain(`exec resume --task ${taskId} --resume-from executor`);
    const block = readTaskEvents(current, taskId).find(
      (event) => event.type === "block" && event.msg?.includes("parent validation failed"),
    );
    expect(block?.meta).toMatchObject({ pipeline_stage: "integrate" });

    writeFileSync(current.parentValidationBehaviorPath, "pass\n", "utf8");
    await runExec(resumeArgs);

    expect(process.exitCode ?? 0).toBe(0);
    expect(readFileSync(current.parentValidationLogPath, "utf8")).toBe("run\nrun\n");
    expect(readInvocations(current.logPath)).toEqual(invocations);
    expect(readResult(current, taskId)).toContain("status: complete");
    expect(existsSync(worktree)).toBe(false);
  });

  // PJR-ED0K: 統合の段で止まった task を、成果と記録を保ったまま executor の段からやり直す。
  // 再開の前に統合先（root の現在ブランチ）の直しを exec branch へ取り込む。
  it("resumes the executor after a failed integration, syncing the integration target", async () => {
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
    const taskId = "T-TEST-doc-010";
    const rejectMarker = join(fixture.repo, ".git", "reject-integration-commit");
    const hookPath = join(fixture.repo, ".git", "hooks", "commit-msg");
    writeFileSync(rejectMarker, "reject\n", "utf8");
    writeFileSync(
      hookPath,
      [
        "#!/bin/sh",
        `if [ -f '${rejectMarker}' ] && git rev-parse --verify --quiet MERGE_HEAD >/dev/null; then`,
        "  echo 'typecheck failed: schedule merge rejected' >&2",
        "  exit 1",
        "fi",
        "exit 0",
        "",
      ].join("\n"),
      "utf8",
    );
    chmodSync(hookPath, 0o755);
    requireMergeCommit(fixture.repo);

    await runExec([
      "run",
      "--project",
      "test",
      "--task",
      taskId,
      "--worktree",
      "--worktree-base",
      worktreeBase,
    ]);

    expect(process.exitCode).toBe(1);
    const worktree = onlyWorktreePath(worktreeBase);
    const block = readTaskEvents(fixture, taskId).find((event) => event.type === "block")!;
    expect(block.meta).toMatchObject({ pipeline_stage: "integrate" });
    expect(block.msg).toContain(`exec resume --task ${taskId} --resume-from executor`);
    const blockedResult = readWorktreeResult(worktreeBase, fixture, taskId);
    expect(blockedResult).toContain("status: blocked");
    expect(blockedResult).toContain("--resume-from executor");
    const runDir = dirname(join(worktree, String(block.meta?.pipeline_state_ref)));
    const evidenceBefore = JSON.parse(readFileSync(join(runDir, "evidence.json"), "utf8"));

    // 統合の失敗の後に統合先で直した変更を、再開した executor が受け取れることを確かめる。
    rmSync(rejectMarker);
    const fixPath = "develop-fix.md";
    writeFileSync(join(fixture.repo, fixPath), "# develop fix\n", "utf8");
    git(fixture.repo, "add", "--", fixPath);
    git(fixture.repo, "commit", "--no-verify", "-m", "fix on the integration target");
    setBehavior(fixture.behaviorPath, {
      "local-gemma-executor": {
        role: "executor",
        kind: "resume_ok",
        artifactPath: "docs/test/doc.md",
      },
    });
    vi.mocked(process.stdout.write).mockClear();

    await runExec([
      "resume",
      "--project",
      "test",
      "--task",
      taskId,
      "--resume-from",
      "executor",
      "--worktree-base",
      worktreeBase,
    ]);

    expect(process.exitCode ?? 0).toBe(0);
    const output = vi.mocked(process.stdout.write).mock.calls.flat().join("");
    expect(output).toContain("[sync] project: merged");
    expect(readInvocations(fixture.logPath).map((item) => item.role)).toEqual([
      "executor",
      "reporter",
      "executor",
      "reporter",
    ]);
    const mergedDoc = readFileSync(join(fixture.repo, "docs/test/doc.md"), "utf8");
    expect(mergedDoc).toContain("# local-gemma-executor / ");
    expect(mergedDoc.endsWith("# completed after resume\n")).toBe(true);
    expect(readFileSync(join(fixture.repo, fixPath), "utf8")).toBe("# develop fix\n");
    expect(readResult(fixture, taskId)).toContain("status: complete");
    const finalRunDir = evidenceRunDir(fixture, taskId);
    // 前回の executor の記録は attempt として残る（log の参照だけが attempt 名へ付け替わる）。
    const archivedEvidence = JSON.parse(
      readFileSync(join(finalRunDir, "evidence.attempt-1.json"), "utf8"),
    );
    expect(archivedEvidence).toMatchObject({
      run_id: evidenceBefore.run_id,
      stage: evidenceBefore.stage,
      changes: evidenceBefore.changes,
      final_message: evidenceBefore.final_message,
    });
    const state = JSON.parse(readFileSync(join(finalRunDir, "pipeline-state.json"), "utf8"));
    expect(state.stages.executor).toMatchObject({ status: "succeeded", attempts: 2 });
    expect(state.stages.integrate).toMatchObject({ status: "succeeded", attempts: 2 });
    expect(
      readTaskEvents(fixture, taskId).find((event) => event.type === "unblock")?.meta,
    ).toMatchObject({ pipeline_stage: "executor" });
    expect(existsSync(worktree)).toBe(false);
  });
});
