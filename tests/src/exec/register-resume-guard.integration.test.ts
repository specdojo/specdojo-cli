import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { listRunRecords } from "../../../src/exec/run-records.js";
import {
  runExec,
  git,
  EXECUTION_REL,
  TICKET_REL,
  ARTIFACT_NAME,
  OVERLAP_NAME,
  withRepo,
  runWithFailingReporter,
  runWithProtectedExecutor,
  setExecutorPriority,
  worktreePathFor,
  useRegisterResumeHooks,
} from "./register-resume-fixture.js";

// `exec run --register --worktree --resume` の E2E 検証の続き（保護された設定の block からの再開と、
// 再開を拒む条件）。PJR-MR0N: 3 ファイルに分けた 3 つ目。

useRegisterResumeHooks();

describe("exec run --register --worktree --resume", () => {
  it(
    "resumes a protected-config block after the human applies the same change on the integration branch",
    { timeout: 180_000 },
    async () => {
      await withRepo(async ({ root, protectedWriteMarkerPath, worktreeBase }) => {
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);

        await runWithProtectedExecutor(protectedWriteMarkerPath, worktreeBase);

        expect(process.exitCode).toBe(1);
        expect(readFileSync(join(root, TICKET_REL), "utf8")).toContain("item_status: waiting");
        const worktreePath = worktreePathFor(root) ?? "";
        expect(worktreePath).not.toBe("");
        expect(
          readFileSync(join(worktreePath, ".specdojo", "agent-members.yaml"), "utf8"),
        ).toContain("    priority: 2");
        expect(readFileSync(join(root, ".specdojo", "agent-members.yaml"), "utf8")).toContain(
          "    priority: 1",
        );
        const firstRunId = readdirSync(
          join(worktreePath, EXECUTION_REL, "runs", "register", "PJR-CD34"),
        )[0];
        const firstState = JSON.parse(
          readFileSync(
            join(
              worktreePath,
              EXECUTION_REL,
              "runs",
              "register",
              "PJR-CD34",
              firstRunId,
              "pipeline-state.json",
            ),
            "utf8",
          ),
        ) as { stages: { executor: { status: string } } };
        expect(firstState.stages.executor.status).toBe("blocked");

        // 人が申し送りと同じ変更を統合先へ適用する。再開時の同期で worktree の同一差分が
        // 解消されるため、再実行した executor は保護対象を書き換えていないと判定される。
        rmSync(protectedWriteMarkerPath, { force: true });
        setExecutorPriority(root, 2);
        git(root, "add", ".specdojo/agent-members.yaml");
        git(root, "commit", "-m", "apply protected config as a human");

        process.exitCode = undefined;
        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-CD34",
          "--worktree",
          "--worktree-base",
          worktreeBase,
          "--resume",
        ]);

        expect(process.exitCode ?? 0).toBe(0);
        expect(readFileSync(join(root, TICKET_REL), "utf8")).toContain("item_status: review");
        expect(readFileSync(join(root, ".specdojo", "agent-members.yaml"), "utf8")).toContain(
          "    priority: 2",
        );
        expect(worktreePathFor(root)).toBeNull();
      });
    },
  );

  it(
    "refuses a protected-config resume when the human and executor changes conflict",
    { timeout: 180_000 },
    async () => {
      await withRepo(async ({ root, protectedWriteMarkerPath, worktreeBase }) => {
        const stderr: string[] = [];
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
          stderr.push(String(chunk));
          return true;
        });

        await runWithProtectedExecutor(protectedWriteMarkerPath, worktreeBase);
        expect(process.exitCode).toBe(1);
        const worktreePath = worktreePathFor(root) ?? "";
        expect(worktreePath).not.toBe("");
        const before = git(worktreePath, "rev-parse", "HEAD");

        rmSync(protectedWriteMarkerPath, { force: true });
        setExecutorPriority(root, 3);
        git(root, "add", ".specdojo/agent-members.yaml");
        git(root, "commit", "-m", "apply different protected config as a human");

        stderr.length = 0;
        process.exitCode = undefined;
        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-CD34",
          "--worktree",
          "--worktree-base",
          worktreeBase,
          "--resume",
        ]);

        expect(process.exitCode).toBe(1);
        expect(stderr.join("")).toContain("uncommitted executor changes conflict with");
        expect(readFileSync(join(root, TICKET_REL), "utf8")).toContain("item_status: waiting");
        expect(worktreePathFor(root)).toBe(worktreePath);
        expect(git(worktreePath, "rev-parse", "HEAD")).toBe(before);
        expect(
          readFileSync(join(worktreePath, ".specdojo", "agent-members.yaml"), "utf8"),
        ).toContain("    priority: 2");
        expect(readFileSync(join(root, ".specdojo", "agent-members.yaml"), "utf8")).toContain(
          "    priority: 3",
        );
        expect(git(worktreePath, "stash", "list")).toBe("");
      });
    },
  );

  it(
    "refuses the resume without losing executor results when restoring them conflicts",
    { timeout: 180_000 },
    async () => {
      await withRepo(async ({ root, markerPath, worktreeBase }) => {
        const stderr: string[] = [];
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
          stderr.push(String(chunk));
          return true;
        });

        writeFileSync(join(root, OVERLAP_NAME), "base\n", "utf8");
        git(root, "add", OVERLAP_NAME);
        git(root, "commit", "-m", "add overlap fixture");

        await runWithFailingReporter(markerPath, worktreeBase);
        const worktreePath = worktreePathFor(root) ?? "";
        expect(worktreePath).not.toBe("");
        const before = git(worktreePath, "rev-parse", "HEAD");
        writeFileSync(join(worktreePath, OVERLAP_NAME), "executor edit\n", "utf8");
        writeFileSync(join(root, OVERLAP_NAME), "integration edit\n", "utf8");
        git(root, "add", OVERLAP_NAME);
        git(root, "commit", "-m", "conflicting integration edit");

        rmSync(markerPath, { force: true });
        process.exitCode = undefined;
        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-CD34",
          "--worktree",
          "--worktree-base",
          worktreeBase,
          "--resume",
        ]);

        expect(process.exitCode).toBe(1);
        expect(stderr.join("")).toContain("uncommitted executor changes conflict with");
        expect(stderr.join("")).toContain(`resolve it in ${worktreePath}`);
        expect(readFileSync(join(root, TICKET_REL), "utf8")).toContain("item_status: waiting");
        expect(worktreePathFor(root)).toBe(worktreePath);
        expect(git(worktreePath, "rev-parse", "HEAD")).toBe(before);
        expect(readFileSync(join(worktreePath, OVERLAP_NAME), "utf8")).toBe("executor edit\n");
        expect(existsSync(join(worktreePath, ARTIFACT_NAME))).toBe(true);
        expect(git(worktreePath, "stash", "list")).toBe("");
      });
    },
  );

  it(
    "refuses to re-run the whole item while a succeeded executor result is uncommitted",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root, markerPath, worktreeBase }) => {
        const stderr: string[] = [];
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
          stderr.push(String(chunk));
          return true;
        });

        await runWithFailingReporter(markerPath, worktreeBase);
        const worktreePath = worktreePathFor(root);
        expect(worktreePath).not.toBeNull();

        process.exitCode = undefined;
        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-CD34",
          "--executor-by",
          "exec-1",
          "--reporter-by",
          "report-1",
          "--worktree",
          "--worktree-base",
          worktreeBase,
        ]);

        expect(stderr.join("")).toContain("refusing to re-run PJR-CD34");
        expect(process.exitCode).toBe(1);
        // worktree と executor の成果、項目の状態はいずれも壊されない。
        expect(worktreePathFor(root)).toBe(worktreePath);
        expect(existsSync(join(worktreePath ?? "", ARTIFACT_NAME))).toBe(true);
        expect(readFileSync(join(root, TICKET_REL), "utf8")).toContain("item_status: waiting");
      });
    },
  );

  it(
    "restarts a stale running executor in the existing worktree and completes the pipeline",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root, markerPath, worktreeBase }) => {
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);

        await runWithFailingReporter(markerPath, worktreeBase);
        const worktreePath = worktreePathFor(root);
        expect(worktreePath).not.toBeNull();

        const taskEvidenceDir = join(
          worktreePath ?? "",
          EXECUTION_REL,
          "runs",
          "register",
          "PJR-CD34",
        );
        const interruptedRunId = readdirSync(taskEvidenceDir)[0];
        const interruptedRunDir = join(taskEvidenceDir, interruptedRunId);
        const statePath = join(interruptedRunDir, "pipeline-state.json");
        const state = JSON.parse(readFileSync(statePath, "utf8")) as {
          updated_at: string;
          stages: {
            executor: Record<string, unknown>;
            reporter: Record<string, unknown>;
          };
        };
        state.updated_at = new Date().toISOString();
        state.stages.executor = {
          ...state.stages.executor,
          status: "running",
          attempts: 0,
          completed_at: null,
          artifact_ref: null,
        };
        state.stages.reporter = {
          ...state.stages.reporter,
          status: "pending",
          attempts: 0,
          started_at: null,
          completed_at: null,
          artifact_ref: null,
        };
        writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
        rmSync(join(interruptedRunDir, "evidence.json"), { force: true });
        rmSync(join(interruptedRunDir, "executor.log"), { force: true });

        rmSync(markerPath, { force: true });
        process.exitCode = undefined;
        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-CD34",
          "--worktree",
          "--worktree-base",
          worktreeBase,
          "--resume",
        ]);

        expect(process.exitCode ?? 0).toBe(0);
        expect(readFileSync(join(root, TICKET_REL), "utf8")).toContain("item_status: review");
        expect(existsSync(join(root, ARTIFACT_NAME))).toBe(true);
        const mergedRuns = readdirSync(join(root, EXECUTION_REL, "runs", "register", "PJR-CD34"));
        expect(mergedRuns).toHaveLength(1);
        const resumedRunId = interruptedRunId;
        expect(resumedRunId).toBeDefined();
        expect(
          existsSync(
            join(
              root,
              EXECUTION_REL,
              "runs",
              "register",
              "PJR-CD34",
              resumedRunId ?? "",
              "evidence.json",
            ),
          ),
        ).toBe(true);
        const resultFiles = listRunRecords(join(root, EXECUTION_REL), "result");
        expect(resultFiles).toHaveLength(1);
        const result = readFileSync(resultFiles[0], "utf8");
        expect(result.match(/## 2\. 変更ファイル\n\n([\s\S]*?)\n\n## 3\./u)?.[1]).toBe(
          `- \`${ARTIFACT_NAME}\`: 変更内容を result に記録した。`,
        );
        expect(worktreePathFor(root)).toBeNull();
      });
    },
  );

  it("refuses to resume an item that has no exec worktree", { timeout: 60_000 }, async () => {
    await withRepo(async ({ worktreeBase }) => {
      const stderr: string[] = [];
      vi.spyOn(process.stdout, "write").mockImplementation(() => true);
      vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
        stderr.push(String(chunk));
        return true;
      });

      await runExec([
        "run",
        "--project",
        "test",
        "--register",
        "PJR-CD34",
        "--worktree",
        "--worktree-base",
        worktreeBase,
        "--resume",
      ]);

      expect(stderr.join("")).toContain("no exec worktree to resume for PJR-CD34");
      expect(process.exitCode).toBe(1);
    });
  });

  it("rejects --resume without --worktree", { timeout: 30_000 }, async () => {
    await withRepo(async () => {
      const stdout: string[] = [];
      vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
        stdout.push(String(chunk));
        return true;
      });
      vi.spyOn(process.stderr, "write").mockImplementation(() => true);

      await runExec(["run", "--project", "test", "--register", "PJR-CD34", "--resume"]);

      expect(stdout.join("")).toContain(
        "--resume and --force-restart require register worktree mode; use --worktree or configure run.register_execution: worktree.",
      );
      expect(process.exitCode).toBe(1);
    });
  });
});
