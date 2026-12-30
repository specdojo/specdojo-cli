import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readAllEventFiles } from "../../../src/exec/events.js";
import { recordPathForRead } from "../../../src/exec/run-records.js";
import { AGENT_ROLE_ENV } from "../../../src/shared/agent-role.js";
import {
  RAW_LOG_MARKER,
  git,
  integratedPaths,
  lastIntegrationCommit,
  parentsOf,
  clearProjectEnv,
  PIPELINE_TEST_TIMEOUT_MS,
  PIPELINE_TEST_OPTIONS,
  runExec,
  type PipelineFixture,
  withTypecheckParentValidation,
  setupPipelineRepository,
  setBehavior,
  readInvocations,
  evidenceRunDir,
  readResult,
  resultChangedFiles,
  usePipelineE2eHooks,
  removePipelineFixture,
  mockSelfRunArgs,
} from "./pipeline-e2e-fixture.js";

// executor / reporter パイプラインの E2E 検証（単一 agent との後方互換・構成・失敗経路と、専用 worktree の
// 同期）。共通の fixture は pipeline-e2e-fixture.ts にある。PJR-MR0N: 1 ファイルでは直列に約 78 秒
// かかるため、resume の describe を pipeline-e2e-resume-*.integration.test.ts の 4 ファイルへ分け、
// vitest の worker で並べて流す。

usePipelineE2eHooks();

describe("executor / reporter pipeline E2E", PIPELINE_TEST_OPTIONS, () => {
  let fixture: PipelineFixture | undefined;

  function setup(): PipelineFixture {
    fixture = setupPipelineRepository();
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    process.chdir(fixture.repo);
    return fixture;
  }

  afterEach(async () => {
    await removePipelineFixture(fixture);
    fixture = undefined;
  }, PIPELINE_TEST_TIMEOUT_MS);

  it("keeps the legacy single-agent flow unchanged for phases without agent_pipeline", async () => {
    const target = setup();

    await runExec(["run", "--project", "test", "--task", "T-TEST-plain-010"]);

    // pipeline を宣言していない phase では従来どおり単一 agent が plan をそのまま受け取り、
    // agent 自身が result を記入する。evidence / pipeline state は作られない。
    const invocations = readInvocations(target.logPath);
    expect(invocations).toHaveLength(1);
    expect(invocations[0].nickname).toBe("legacy-edit-agent");
    expect(invocations[0].prompt).toContain("# Edit Plan: T-TEST-plain-010");
    expect(invocations[0].prompt).not.toContain("executor stage");
    expect(existsSync(join(target.executionPath, "exec", "evidence"))).toBe(false);

    const result = readResult(target, "T-TEST-plain-010");
    expect(result).toContain("status: complete");
    expect(result).toContain("従来フローの agent が自身で記入した。");
    expect(process.exitCode).toBeUndefined();
  });

  it("runs a local LLM executor and reporter selected from the same provider template", async () => {
    const target = setup();

    await runExec(["run", "--project", "test", "--task", "T-TEST-doc-010"]);

    // stage 要件（stage_role + proficiency）だけで両 stage が自動選択され、
    // provider の command_template がメンバー属性で展開される。
    const invocations = readInvocations(target.logPath);
    expect(invocations.map((item) => item.nickname)).toEqual([
      "local-gemma-executor",
      "local-gemma-reporter",
    ]);
    expect(invocations[0].model).toBe("gemma3-12b");
    expect(invocations[1].model).toBe("gemma3-12b");
    expect(invocations[0].prompt).toContain("executor stage");
    for (const invocation of invocations) {
      expect(invocation.prompt).toContain("記法・リンク規約（共通）");
      expect(invocation.prompt).not.toContain("共通規約 sha256:");
    }
    const savedPlan = readFileSync(
      recordPathForRead(target.executionPath, "plan", "T-TEST-doc-010"),
      "utf8",
    );
    expect(savedPlan).toContain("共通規約 sha256:");
    expect(savedPlan).not.toContain("記法・リンク規約（共通）");
    // 親 runner が実行する検証は、ID と対応コマンドを添えて executor へ伝える。
    // executor 側で同じコマンドを実行させないため、prompt に含まれている必要がある。
    expect(invocations[0].prompt).toContain("test-integration (npm run test:integration)");

    // 成果物は executor が更新し、result は reporter の構造化出力から runner が描画する。
    expect(readFileSync(join(target.repo, "docs/test/doc.md"), "utf8")).toContain(
      "local-gemma-executor",
    );
    const result = readResult(target, "T-TEST-doc-010");
    expect(result).toContain("status: complete");
    expect(result).toContain("成果物を更新し、検証を完了した。");
    expect(result).toContain("`docs/test/doc.md`: 文書を更新した。");
    expect(result).not.toContain("_TODO_");
    expect(process.exitCode).toBeUndefined();

    const runDir = evidenceRunDir(target, "T-TEST-doc-010");
    const evidence = JSON.parse(readFileSync(join(runDir, "evidence.json"), "utf8")) as {
      task_id: string;
      stage: { role: string; actor: string; status: string; attempts: number };
      changes: Array<{ path: string }>;
      validations: Array<{ command: string; status: string }>;
      final_message: string;
      log_refs: Array<{ kind: string; path: string; truncated: boolean }>;
    };
    expect(evidence.task_id).toBe("T-TEST-doc-010");
    expect(evidence.stage).toMatchObject({
      role: "executor",
      actor: "local-gemma-executor",
      status: "succeeded",
      attempts: 1,
    });
    expect(evidence.changes.map((change) => change.path)).toContain("docs/test/doc.md");
    expect(evidence.validations).toEqual([
      {
        source: "executor",
        command: "npm test",
        status: "passed",
        summary: "全テストが成功した。",
      },
      {
        id: "test-integration",
        source: "runner",
        command: "npm run test:integration",
        status: "passed",
        summary: expect.stringContaining("integration validation pass"),
        started_at: expect.any(String),
        duration_ms: expect.any(Number),
        gate_wait_ms: expect.any(Number),
      },
    ]);
    expect(evidence.log_refs.some((ref) => ref.kind === "parent-validation-output")).toBe(false);
    expect(readFileSync(target.parentValidationLogPath, "utf8")).toBe("run\n");

    const state = JSON.parse(readFileSync(join(runDir, "pipeline-state.json"), "utf8")) as {
      stages: Record<string, { status: string; actor: string; attempts: number }>;
    };
    expect(state.stages.executor).toMatchObject({
      status: "succeeded",
      actor: "local-gemma-executor",
    });
    expect(state.stages.reporter).toMatchObject({
      status: "succeeded",
      actor: "local-gemma-reporter",
    });
    // in-place 実行は worktree の統合段を持たないため integrate は記録されない。
    expect(state.stages.integrate).toBeUndefined();
  });

  it("renders by evidence path when reporter descriptions are missing, extra, and reordered", async () => {
    const target = setup();
    setBehavior(target.behaviorPath, {
      "local-gemma-executor": { role: "executor", kind: "path_mismatch" },
      "local-gemma-reporter": { role: "reporter", kind: "path_mismatch" },
    });

    await runExec(["run", "--project", "test", "--task", "T-TEST-doc-010"]);

    expect(process.exitCode).toBeUndefined();
    const runDir = evidenceRunDir(target, "T-TEST-doc-010");
    const evidence = JSON.parse(readFileSync(join(runDir, "evidence.json"), "utf8")) as {
      changes: Array<{ path: string }>;
    };

    const result = readResult(target, "T-TEST-doc-010");
    const changedFiles = resultChangedFiles(result);
    expect(changedFiles.map(({ path }) => path)).toEqual([
      "docs/test/doc.md",
      "pipeline-secondary.md",
      "pipeline-tertiary.md",
    ]);
    // 保存版 evidence は runner 管理記録も保持するが、result の変更一覧からは除外する。
    expect(evidence.changes.map(({ path }) => path)).toEqual(
      expect.arrayContaining(changedFiles.map(({ path }) => path)),
    );
    expect(evidence.changes.length).toBeGreaterThan(changedFiles.length);
    expect(result).toContain("status: complete");
    expect(changedFiles).toEqual([
      {
        path: "docs/test/doc.md",
        summary: "追加、+2 / -0 行",
      },
      { path: "pipeline-secondary.md", summary: "pipeline-secondary.md の説明。" },
      { path: "pipeline-tertiary.md", summary: "pipeline-tertiary.md の説明。" },
    ]);
    expect(result).not.toContain("invented-by-reporter.md");
  });

  it("hands the reporter bounded evidence only, keeping raw log text and secrets out of the prompt", async () => {
    const target = setup();

    await runExec(["run", "--project", "test", "--task", "T-TEST-doc-010"]);

    const reporterPrompt = readInvocations(target.logPath)[1].prompt;
    // reporter へ渡すのは plan と上限つき evidence とスキーマだけで、生ログ本文は渡さない。
    expect(reporterPrompt).toContain("# Edit Plan: T-TEST-doc-010");
    expect(reporterPrompt).toContain("docs/test/doc.md を更新し、検証を実行した。");
    expect(reporterPrompt).not.toContain(RAW_LOG_MARKER);

    const runDir = evidenceRunDir(target, "T-TEST-doc-010");
    const log = readFileSync(join(runDir, "executor.log"), "utf8");
    // ログは run 単位のファイルに残し、evidence からは参照だけを渡す。秘匿値は保存前に伏せる。
    expect(log).toContain(RAW_LOG_MARKER);
    expect(log).toContain("[REDACTED]");
    expect(log).not.toContain("sk-proj-abcdefgh12345678");
    const evidence = JSON.parse(readFileSync(join(runDir, "evidence.json"), "utf8")) as {
      log_refs: Array<{ kind: string; path: string }>;
    };
    expect(evidence.log_refs[0].kind).toBe("agent-output-excerpt");
    expect(evidence.log_refs[0].path).toContain("executor.log");
  });

  it("runs a cloud executor with the shared reporter and result path", async () => {
    const target = setup();

    await runExec(["run", "--project", "test", "--task", "T-TEST-deep-010"]);

    // expert 要件の stage はクラウド provider の executor を選び、reporter と result 生成は
    // ローカル構成と同じ経路を共有する。
    const invocations = readInvocations(target.logPath);
    expect(invocations.map((item) => item.nickname)).toEqual([
      "cloud-expert-executor",
      "local-gemma-reporter",
    ]);
    expect(invocations[0].model).toBe("gpt-5-codex");
    expect(invocations[0].effort).toBe("high");

    const result = readResult(target, "T-TEST-deep-010");
    expect(result).toContain("status: complete");
    expect(result).toContain("成果物を更新し、検証を完了した。");
    expect(process.exitCode).toBeUndefined();

    const state = JSON.parse(
      readFileSync(join(evidenceRunDir(target, "T-TEST-deep-010"), "pipeline-state.json"), "utf8"),
    ) as { stages: Record<string, { status: string; actor: string }> };
    expect(state.stages.executor).toMatchObject({
      status: "succeeded",
      actor: "cloud-expert-executor",
    });
    expect(state.stages.reporter).toMatchObject({
      status: "succeeded",
      actor: "local-gemma-reporter",
    });
  });

  it("blocks on executor failure without starting the reporter", async () => {
    const target = setup();
    setBehavior(target.behaviorPath, {
      "local-gemma-executor": { role: "executor", kind: "fail" },
    });

    await runExec(["run", "--project", "test", "--task", "T-TEST-doc-010"]);

    expect(process.exitCode).toBe(1);
    expect(readInvocations(target.logPath).map((item) => item.nickname)).toEqual([
      "local-gemma-executor",
    ]);

    const runDir = evidenceRunDir(target, "T-TEST-doc-010");
    const evidence = JSON.parse(readFileSync(join(runDir, "evidence.json"), "utf8")) as {
      stage: { status: string; exit_code: number };
    };
    expect(evidence.stage).toMatchObject({ status: "failed", exit_code: 1 });
    const state = JSON.parse(readFileSync(join(runDir, "pipeline-state.json"), "utf8")) as {
      stages: Record<string, { status: string }>;
    };
    expect(state.stages.executor.status).toBe("failed");
    expect(state.stages.reporter.status).toBe("pending");

    const result = readResult(target, "T-TEST-doc-010");
    expect(result).toContain("status: blocked");
    expect(result).toContain("validation command failed");
  });

  it("records a failed parent validation and blocks even if the reporter returns complete", async () => {
    const target = setup();
    writeFileSync(target.parentValidationBehaviorPath, "fail\n", "utf8");

    await runExec(["run", "--project", "test", "--task", "T-TEST-doc-010"]);

    expect(process.exitCode).toBe(1);
    expect(readInvocations(target.logPath).map((item) => item.role)).toEqual([
      "executor",
      "reporter",
    ]);
    const runDir = evidenceRunDir(target, "T-TEST-doc-010");
    const evidence = JSON.parse(readFileSync(join(runDir, "evidence.json"), "utf8")) as {
      validations: Array<{ id?: string; source?: string; status: string }>;
      log_refs: Array<{ kind: string; path: string; truncated: boolean }>;
    };
    expect(evidence.validations).toContainEqual(
      expect.objectContaining({
        id: "test-integration",
        source: "runner",
        status: "failed",
      }),
    );
    const parentLog = evidence.log_refs.find((ref) => ref.kind === "parent-validation-output");
    expect(parentLog).toMatchObject({ truncated: false });
    expect(readFileSync(join(target.repo, parentLog?.path ?? ""), "utf8")).toContain(
      "integration validation fail",
    );
    expect(readResult(target, "T-TEST-doc-010")).toContain(
      "parent validation failed: test-integration",
    );
  });

  it("fails a typecheck parent validation on a type-error fixture and blocks the task", async () => {
    const target = setup();
    withTypecheckParentValidation(target);
    // behavior を fail にすると parent-validation.mjs が exit 1 になり、typecheck と
    // test:integration の両方が failed になる。
    writeFileSync(target.parentValidationBehaviorPath, "fail\n", "utf8");

    await runExec(["run", "--project", "test", "--task", "T-TEST-doc-010"]);

    expect(process.exitCode).toBe(1);
    const runDir = evidenceRunDir(target, "T-TEST-doc-010");
    const evidence = JSON.parse(readFileSync(join(runDir, "evidence.json"), "utf8")) as {
      validations: Array<{ id?: string; source?: string; status: string }>;
    };
    expect(evidence.validations).toContainEqual(
      expect.objectContaining({
        id: "typecheck",
        source: "runner",
        status: "failed",
      }),
    );
    // 型エラーを早く止めるため typecheck が test-integration より前に走る。
    const runnerValidations = evidence.validations.filter(
      (validation) => validation.source === "runner",
    );
    expect(runnerValidations.map((validation) => validation.id)).toEqual([
      "typecheck",
      "test-integration",
    ]);
    expect(readResult(target, "T-TEST-doc-010")).toContain(
      "parent validation failed: typecheck, test-integration",
    );
  });

  it("blocks on reporter output that never validates, keeping the executor evidence for resume", async () => {
    const target = setup();
    setBehavior(target.behaviorPath, {
      "local-gemma-reporter": { role: "reporter", kind: "invalid" },
    });

    await runExec(["run", "--project", "test", "--task", "T-TEST-doc-010"]);

    expect(process.exitCode).toBe(1);
    // 形式エラーは reporter だけを再実行し、executor は再実行しない。
    const invocations = readInvocations(target.logPath);
    expect(invocations.filter((item) => item.role === "executor")).toHaveLength(1);
    expect(invocations.filter((item) => item.role === "reporter")).toHaveLength(3);

    const runDir = evidenceRunDir(target, "T-TEST-doc-010");
    const state = JSON.parse(readFileSync(join(runDir, "pipeline-state.json"), "utf8")) as {
      stages: Record<string, { status: string; artifact_ref: string | null }>;
    };
    expect(state.stages.executor.status).toBe("succeeded");
    expect(state.stages.executor.artifact_ref).toContain("evidence.json");
    expect(state.stages.reporter.status).toBe("failed");

    const result = readResult(target, "T-TEST-doc-010");
    expect(result).toContain("status: blocked");
    expect(result).toContain("format attempts");
  });

  it("rejects an executor override whose member is not a pipeline executor", async () => {
    const target = setup();

    await runExec([
      "run",
      "--project",
      "test",
      "--task",
      "T-TEST-doc-010",
      "--executor-by",
      "legacy-edit-agent",
    ]);

    expect(process.exitCode).toBe(1);
    expect(readInvocations(target.logPath)).toHaveLength(0);
  });
});

// PJR-3Z3D: exec-events の専用ブランチを有効にし、専用 worktree をリポジトリの外
// （sync_worktree_root）に置いた project でも、schedule のタスクが claim から統合まで進み、
// 止まったタスクを再開できる。claim などのイベントは専用ブランチの記帳に任せ、exec ブランチの
// checkpoint へは入れない。
describe(
  "schedule tasks with the exec-events sync worktree outside the repository",
  PIPELINE_TEST_OPTIONS,
  () => {
    const LOCAL_CONFIG = ".specdojo/specdojo.local.config.json";
    const TASK = "T-TEST-doc-010";
    const EVENTS_DIR = "execution/exec/events";
    let fixture: PipelineFixture | undefined;
    let outside: string | undefined;

    // agent の中からテストを流しても、runner として始めの取り込みをする。
    beforeEach(() => {
      vi.stubEnv(AGENT_ROLE_ENV, undefined);
    });

    afterEach(async () => {
      await removePipelineFixture(fixture, outside);
      vi.unstubAllEnvs();
      outside = undefined;
      fixture = undefined;
    }, PIPELINE_TEST_TIMEOUT_MS);

    function setupSyncRepository(): {
      current: PipelineFixture;
      syncRoot: string;
      worktreeBase: string;
    } {
      const current = setupPipelineRepository();
      fixture = current;
      outside = mkdtempSync(join(tmpdir(), "specdojo-pipeline-e2e-sync-"));
      const syncRoot = join(outside, "sync-root");
      const worktreeBase = join(outside, "worktrees");
      const remote = join(outside, "remote.git");
      const configPath = join(current.repo, ".specdojo", "specdojo.config.json");
      const config = JSON.parse(readFileSync(configPath, "utf8")) as {
        projects: Record<string, Record<string, unknown>>;
      };
      config.projects.test = {
        ...config.projects.test,
        project_register_path: "register",
        sync: { enabled: true },
      };
      writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
      writeFileSync(join(current.repo, ".gitignore"), `**/exec/.locks/\n${LOCAL_CONFIG}\n`, "utf8");
      writeFileSync(
        join(current.repo, LOCAL_CONFIG),
        `${JSON.stringify({ version: 1, sync_worktree_root: syncRoot })}\n`,
        "utf8",
      );
      git(current.repo, "add", "-A");
      git(current.repo, "commit", "-m", "test: enable the sync branches");
      git(outside, "init", "--bare", remote);
      git(current.repo, "remote", "add", "origin", remote);
      git(current.repo, "branch", "project/test/sync/register");
      git(current.repo, "branch", "project/test/sync/exec-events");
      git(
        current.repo,
        "push",
        "origin",
        "HEAD",
        "project/test/sync/register",
        "project/test/sync/exec-events",
      );

      vi.spyOn(process.stdout, "write").mockImplementation(() => true);
      vi.spyOn(process.stderr, "write").mockImplementation(() => true);
      mockSelfRunArgs();
      process.chdir(current.repo);
      return { current, syncRoot, worktreeBase };
    }

    function syncedTaskEvents(current: PipelineFixture): Array<{ path: string; type: string }> {
      clearProjectEnv();
      return readAllEventFiles(join(current.repo, "schedule"))
        .filter((item) => item.event.task_id === TASK)
        .map((item) => ({ path: item.path, type: item.event.type }));
    }

    function runArgs(command: "run" | "resume", worktreeBase: string): string[] {
      return [
        command,
        "--project",
        "test",
        "--task",
        TASK,
        ...(command === "run" ? ["--worktree"] : []),
        "--worktree-base",
        worktreeBase,
      ];
    }

    function expectEventsWrittenToSyncWorktree(current: PipelineFixture, syncRoot: string): void {
      const events = syncedTaskEvents(current);
      expect(events.length).toBeGreaterThan(0);
      for (const event of events) expect(event.path.startsWith(`${syncRoot}/`)).toBe(true);
    }

    function expectEventsOnlyOnSyncBranch(current: PipelineFixture, syncRoot: string): void {
      expectEventsWrittenToSyncWorktree(current, syncRoot);
      // exec ブランチの統合は、リポジトリの側へイベントを持ち込まない。
      expect(git(current.repo, "ls-files", "--", EVENTS_DIR)).toBe("");
    }

    // PJR-CFND: exec resume は始めに sync ブランチを取り込むため、中断前のイベントはリポジトリの側に
    // 入る。入口は取り込みの commit だけで、exec ブランチの統合はイベントを持ち込まない。
    function expectEventsOnlyFromSyncIntake(
      current: PipelineFixture,
      syncRoot: string,
      takenIn: string[],
    ): void {
      expectEventsWrittenToSyncWorktree(current, syncRoot);
      const { repo } = current;
      const lines = (output: string): string[] => output.split("\n").filter(Boolean);
      expect(
        lines(git(repo, "ls-files", "--", EVENTS_DIR))
          .map((path) => basename(path))
          .sort(),
      ).toEqual(
        syncedTaskEvents(current)
          .filter((event) => takenIn.includes(event.type))
          .map((event) => basename(event.path))
          .sort(),
      );

      const branch = git(repo, "branch", "--show-current");
      // PJR-CRMQ: 取り込みの題名は、取り込んだイベントのタスクを挙げる。
      const intake = `chore(register): merge project/test/sync/exec-events into ${branch} (T-TEST-doc-010)`;
      const eventLog = ["--full-history", "--pretty=%s", "HEAD", "--", EVENTS_DIR];
      expect(lines(git(repo, "log", "--first-parent", ...eventLog))).toEqual([intake]);

      const integration = lastIntegrationCommit(repo);
      expect(git(repo, "log", "-1", "--pretty=%s", integration)).toMatch(
        /^exec\(T-TEST-doc-010\): /,
      );
      expectOneIntegrationCommit(repo);
      expect(
        integratedPaths(repo, integration).filter((path) => path.startsWith(`${EVENTS_DIR}/`)),
      ).toEqual([]);
    }

    // PJR-FF88: 統合先に入る成果は親 1 つの commit 1 件で、本文に実行の要点・途中の commit の題名・
    // 統合した先端・参照を持つ。
    function expectOneIntegrationCommit(repo: string): void {
      const integration = lastIntegrationCommit(repo);
      expect(parentsOf(repo, integration)).toHaveLength(1);
      const body = git(repo, "log", "-1", "--pretty=%B", integration).split("\n");
      expect(body[0]).toBe(`exec(${TASK}): Local pipeline document`);
      expect(body).toContain("docs/test/doc.md を更新し、検証を実行した。");
      expect(body).toContain("Executor: local-gemma-executor");
      expect(body).toContain("Reporter: local-gemma-reporter");
      expect(body).toContain(`Folded-Exec-Commits: exec(${TASK}): prepare execution`);
      expect(body.at(-2)).toMatch(/^Integrated-Exec-Commit: [0-9a-f]{40}$/);
      expect(body.at(-1)).toBe(`Refs: test:${TASK}`);
    }

    function eventSubjects(repo: string): string[] {
      return git(repo, "log", "--reverse", "--pretty=%s", "project/test/sync/exec-events")
        .split("\n")
        .filter((subject) => subject.startsWith("docs(exec"));
    }

    it("runs a task from claim through integration without checkpointing the synced claim", async () => {
      const { current, syncRoot, worktreeBase } = setupSyncRepository();
      const before = Number(git(current.repo, "rev-list", "--count", "HEAD"));

      await runExec(runArgs("run", worktreeBase));

      expect(process.exitCode ?? 0).toBe(0);
      expect(Number(git(current.repo, "rev-list", "--count", "HEAD"))).toBe(before + 1);
      expectOneIntegrationCommit(current.repo);
      expect(eventSubjects(current.repo)).toEqual([
        `docs(exec ${TASK}): 着手: Local pipeline document`,
        `docs(exec ${TASK}): 完了: Local pipeline document`,
      ]);
      expect(readInvocations(current.logPath).map((item) => item.role)).toEqual([
        "executor",
        "reporter",
      ]);
      expect(readFileSync(join(current.repo, "docs", "test", "doc.md"), "utf8")).toBe(
        "# local-gemma-executor / gemma3-12b\n",
      );
      expect(readResult(current, TASK)).toContain("status: complete");
      expect(
        git(current.repo, "log", "-1", "--pretty=%s", lastIntegrationCommit(current.repo)),
      ).toMatch(/^exec\(T-TEST-doc-010\): /);
      expect(
        syncedTaskEvents(current)
          .map((event) => event.type)
          .sort(),
      ).toEqual(["claim", "complete"]);
      expectEventsOnlyOnSyncBranch(current, syncRoot);
    });

    it("resumes a blocked task with exec resume --task and completes it", async () => {
      const { current, syncRoot, worktreeBase } = setupSyncRepository();
      setBehavior(current.behaviorPath, {
        "local-gemma-reporter": { role: "reporter", kind: "fail" },
      });

      await runExec(runArgs("run", worktreeBase));

      expect(process.exitCode).toBe(1);
      expect(
        syncedTaskEvents(current)
          .map((event) => event.type)
          .sort(),
      ).toEqual(["block", "claim"]);

      setBehavior(current.behaviorPath, {});
      await runExec(runArgs("resume", worktreeBase));

      expect(process.exitCode ?? 0).toBe(0);
      const invocations = readInvocations(current.logPath);
      expect(invocations.filter((item) => item.role === "executor")).toHaveLength(1);
      expect(invocations.filter((item) => item.role === "reporter")).toHaveLength(2);
      expect(readResult(current, TASK)).toContain("status: complete");
      expect(
        syncedTaskEvents(current)
          .map((event) => event.type)
          .sort(),
      ).toEqual(["block", "claim", "complete", "unblock"]);
      expect(eventSubjects(current.repo)).toEqual(
        ["着手", "中断", "再開", "完了"].map(
          (word) => `docs(exec ${TASK}): ${word}: Local pipeline document`,
        ),
      );
      expectEventsOnlyFromSyncIntake(current, syncRoot, ["block", "claim"]);
    });
  },
);
