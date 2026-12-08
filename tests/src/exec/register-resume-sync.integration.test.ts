import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { ExecEvidence } from "../../../src/exec/evidence.js";
import { listRunRecords } from "../../../src/exec/run-records.js";
import {
  runExec,
  git,
  PROJECT_BASE,
  EXECUTION_REL,
  TICKET_REL,
  ARTIFACT_NAME,
  FIX_NAME,
  OVERLAP_NAME,
  withRepo,
  runWithFailingReporter,
  worktreePathFor,
  useRegisterResumeHooks,
} from "./register-resume-fixture.js";

// `exec run --register --worktree --resume` の E2E 検証の続き（job の worktree で止まった run と、
// 統合先の直しを取り込んでからの再開）。PJR-MR0N: 3 ファイルに分けた 2 つ目。

useRegisterResumeHooks();

describe("exec run --register --worktree --resume", () => {
  // PJR-97KE: 夜間の job は job の worktree の中から子の run を起動する。子の run が止まると wait の
  // 記録は job の branch にしか入らない。日中に本体から再開し、統合まで通ること、後で job の branch を
  // 本体へ統合しても衝突しないことを確かめる。
  it(
    "resumes from the main checkout a run stopped inside a job worktree without conflicting with the later job merge",
    { timeout: 180_000 },
    async () => {
      await withRepo(async ({ root, markerPath, worktreeBase }) => {
        const stdout: string[] = [];
        vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
          stdout.push(String(chunk));
          return true;
        });
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);
        const jobBranch = "exec/test-JBR-night-fixture";
        const jobPath = join(worktreeBase, "job");
        git(root, "worktree", "add", "-b", jobBranch, jobPath);

        process.chdir(jobPath);
        await runWithFailingReporter(markerPath, worktreeBase);
        expect(process.exitCode).toBe(1);
        expect(readFileSync(join(jobPath, TICKET_REL), "utf8")).toContain("item_status: waiting");
        // The job commits its own output after the child run, as runJobWorktreeMode does.
        writeFileSync(join(jobPath, "docs/job-output.md"), "# job output\n", "utf8");
        git(jobPath, "add", "docs/job-output.md");
        git(jobPath, "commit", "-m", "chore(routine): job output");

        process.chdir(root);
        expect(readFileSync(join(root, TICKET_REL), "utf8")).toContain("item_status: open");
        expect(worktreePathFor(root)).not.toBeNull();
        rmSync(markerPath, { force: true });
        process.exitCode = undefined;
        stdout.length = 0;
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
        expect(stdout.join("")).toContain(`merged the wait records of PJR-CD34 from ${jobBranch}`);
        expect(readFileSync(join(root, TICKET_REL), "utf8")).toContain("item_status: review");
        expect(existsSync(join(root, ARTIFACT_NAME))).toBe(true);
        // Only the job commit holding the wait records is brought in, not the later job output.
        expect(existsSync(join(root, "docs/job-output.md"))).toBe(false);
        expect(worktreePathFor(root)).toBeNull();
        const resultFiles = listRunRecords(join(root, EXECUTION_REL), "result");
        expect(resultFiles).toHaveLength(1);
        expect(readFileSync(resultFiles[0], "utf8")).toContain("status: complete");

        // The later integration of the job branch shares the wait commit and does not conflict.
        git(root, "merge", "--no-ff", "-m", "chore(routine): merge job", jobBranch);
        expect(readFileSync(join(root, TICKET_REL), "utf8")).toContain("item_status: review");
        expect(existsSync(join(root, "docs/job-output.md"))).toBe(true);
        expect(git(root, "status", "--porcelain", "--", PROJECT_BASE)).toBe("");
      });
    },
  );

  it(
    "merges a fix committed on the integration branch after the wait before re-running parent validations",
    { timeout: 180_000 },
    async () => {
      await withRepo(async ({ root, markerPath, worktreeBase }) => {
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);

        // PJR-GHKD: 実運用と同じ相対 gitdir の linked worktree で、resume 前の同期を通す。
        git(root, "config", "worktree.useRelativePaths", "true");

        // 親検証（test-unit）は統合先で直す修正ファイルが無い間だけ失敗する。
        writeFileSync(
          join(root, "package.json"),
          `${JSON.stringify(
            {
              private: true,
              scripts: {
                "test:unit": `node -e "process.exit(require('fs').existsSync('${FIX_NAME}') ? 0 : 1)"`,
              },
            },
            null,
            2,
          )}\n`,
          "utf8",
        );
        writeFileSync(
          join(root, ".specdojo", "exec-defaults.yaml"),
          [
            "providers:",
            "  opencode:",
            `    command_template: "node ${join(root, "fake-agent.mjs")} --nickname {nickname}"`,
            "pipeline:",
            "  parent_validations:",
            "    - test-unit",
            "",
          ].join("\n"),
          "utf8",
        );
        writeFileSync(
          join(root, OVERLAP_NAME),
          "executor line\nshared 1\nshared 2\nshared 3\nshared 4\nshared 5\nshared 6\nshared 7\nintegration line\n",
          "utf8",
        );
        git(root, "add", "package.json", ".specdojo/exec-defaults.yaml");
        git(root, "add", OVERLAP_NAME);
        git(root, "commit", "-m", "configure parent validation");

        await runWithFailingReporter(markerPath, worktreeBase);
        expect(readFileSync(join(root, TICKET_REL), "utf8")).toContain("item_status: waiting");
        const worktreePath = worktreePathFor(root) ?? "";
        expect(worktreePath).not.toBe("");
        const gitdir = readFileSync(join(worktreePath, ".git"), "utf8")
          .trim()
          .replace(/^gitdir:\s*/u, "");
        expect(isAbsolute(gitdir)).toBe(false);
        const evidenceDir = join(worktreePath, EXECUTION_REL, "runs", "register", "PJR-CD34");
        const runId = readdirSync(evidenceDir)[0];
        const readParentValidation = (): Record<string, unknown> | undefined => {
          const evidence = JSON.parse(
            readFileSync(join(evidenceDir, runId, "evidence.json"), "utf8"),
          ) as { validations: Record<string, unknown>[] };
          return evidence.validations.find((validation) => validation.source === "runner");
        };
        expect(readParentValidation()?.status).toBe("failed");

        // executor の未 commit 成果と、統合先の修正を同じファイルの別 hunk に作る。
        writeFileSync(
          join(worktreePath, OVERLAP_NAME),
          "executor changed\nshared 1\nshared 2\nshared 3\nshared 4\nshared 5\nshared 6\nshared 7\nintegration line\n",
          "utf8",
        );

        // wait の後に統合先で不具合を直す。worktree にはまだ無い。
        writeFileSync(join(root, FIX_NAME), "# fix on the integration branch\n", "utf8");
        writeFileSync(
          join(root, OVERLAP_NAME),
          "executor line\nshared 1\nshared 2\nshared 3\nshared 4\nshared 5\nshared 6\nshared 7\nintegration changed\n",
          "utf8",
        );
        git(root, "add", FIX_NAME, OVERLAP_NAME);
        git(root, "commit", "-m", "fix on the integration branch");
        expect(existsSync(join(worktreePath, FIX_NAME))).toBe(false);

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
        expect(readFileSync(join(root, OVERLAP_NAME), "utf8")).toBe(
          "executor changed\nshared 1\nshared 2\nshared 3\nshared 4\nshared 5\nshared 6\nshared 7\nintegration changed\n",
        );
        const mergedEvidence = JSON.parse(
          readFileSync(
            join(root, EXECUTION_REL, "runs", "register", "PJR-CD34", runId, "evidence.json"),
            "utf8",
          ),
        ) as { validations: Record<string, unknown>[] };
        expect(
          mergedEvidence.validations.find((validation) => validation.source === "runner"),
        ).toMatchObject({ id: "test-unit", status: "passed" });
        expect(worktreePathFor(root)).toBeNull();
      });
    },
  );

  it(
    "resumes a reporter-stage run from executor after syncing the integration branch",
    { timeout: 180_000 },
    async () => {
      await withRepo(async ({ root, markerPath, worktreeBase }) => {
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);

        await runWithFailingReporter(markerPath, worktreeBase);
        const worktreePath = worktreePathFor(root) ?? "";
        expect(worktreePath).not.toBe("");
        const evidenceDir = join(worktreePath, EXECUTION_REL, "runs", "register", "PJR-CD34");
        const firstRunId = readdirSync(evidenceDir)[0];

        writeFileSync(join(root, FIX_NAME), "# human-applied integration fix\n", "utf8");
        git(root, "add", FIX_NAME);
        git(root, "commit", "-m", "apply protected setting on integration branch");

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
          "--resume-from",
          "executor",
        ]);

        expect(process.exitCode ?? 0).toBe(0);
        expect(readFileSync(join(root, TICKET_REL), "utf8")).toContain("item_status: review");
        const runIds = readdirSync(join(root, EXECUTION_REL, "runs", "register", "PJR-CD34"));
        expect(runIds).toHaveLength(1);
        const resumedRunId = firstRunId;
        expect(
          existsSync(
            join(
              root,
              EXECUTION_REL,
              "runs",
              "register",
              "PJR-CD34",
              resumedRunId,
              "evidence.attempt-1.json",
            ),
          ),
        ).toBe(true);
        const resumedEvidence = JSON.parse(
          readFileSync(
            join(
              root,
              EXECUTION_REL,
              "runs",
              "register",
              "PJR-CD34",
              resumedRunId,
              "evidence.json",
            ),
            "utf8",
          ),
        ) as { final_message: string };
        expect(resumedEvidence.final_message).toContain("統合先の修正を取り込んで");
        expect(worktreePathFor(root)).toBeNull();
      });
    },
  );

  it(
    "resumes a failed parent-validation run from executor after syncing the integration branch",
    { timeout: 180_000 },
    async () => {
      await withRepo(async ({ root, markerPath, worktreeBase }) => {
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);

        writeFileSync(
          join(root, "package.json"),
          `${JSON.stringify(
            {
              private: true,
              scripts: {
                "test:integration": `node -e "process.exit(require('fs').existsSync('${FIX_NAME}') ? 0 : 1)"`,
              },
            },
            null,
            2,
          )}\n`,
          "utf8",
        );
        const defaultsPath = join(root, ".specdojo", "exec-defaults.yaml");
        writeFileSync(
          defaultsPath,
          `${readFileSync(defaultsPath, "utf8")}pipeline:\n  parent_validations:\n    - test-integration\n`,
          "utf8",
        );
        git(root, "add", "package.json", ".specdojo/exec-defaults.yaml");
        git(root, "commit", "-m", "configure parent validation");

        await runWithFailingReporter(markerPath, worktreeBase);
        expect(process.exitCode).toBe(1);
        const worktreePath = worktreePathFor(root) ?? "";
        expect(worktreePath).not.toBe("");
        const evidenceDir = join(worktreePath, EXECUTION_REL, "runs", "register", "PJR-CD34");
        const firstRunId = readdirSync(evidenceDir)[0];
        const runRel = `${EXECUTION_REL}/runs/register/PJR-CD34/${firstRunId}`;
        const failedLog = "parent-validation-attempt-1-test-integration.log";
        const failedLogContent = readFileSync(join(worktreePath, runRel, failedLog), "utf8");
        expect(failedLogContent).toContain("exit code: 1");
        const failedEvidence = JSON.parse(
          readFileSync(join(worktreePath, runRel, "evidence.json"), "utf8"),
        ) as ExecEvidence;
        expect(failedEvidence.validations).toContainEqual(
          expect.objectContaining({
            source: "runner",
            command: "npm run test:integration",
            status: "failed",
          }),
        );

        writeFileSync(join(root, FIX_NAME), "# human-applied integration fix\n", "utf8");
        git(root, "add", FIX_NAME);
        git(root, "commit", "-m", "fix parent validation on integration branch");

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
          "--resume-from",
          "executor",
        ]);

        expect(process.exitCode ?? 0).toBe(0);
        expect(readFileSync(join(root, TICKET_REL), "utf8")).toContain("item_status: review");
        const runIds = readdirSync(join(root, EXECUTION_REL, "runs", "register", "PJR-CD34"));
        expect(runIds).toHaveLength(1);
        expect(runIds[0]).toBe(firstRunId);
        const resumedDirectory = join(root, runRel);
        const archivedLog = failedLog.replace(".log", ".attempt-1.log");
        expect(existsSync(join(resumedDirectory, failedLog))).toBe(false);
        expect(readFileSync(join(resumedDirectory, archivedLog), "utf8")).toBe(failedLogContent);
        const archivedEvidence = JSON.parse(
          readFileSync(join(resumedDirectory, "evidence.attempt-1.json"), "utf8"),
        ) as ExecEvidence;
        expect(archivedEvidence.log_refs.map((ref) => ref.path)).toContain(
          `${runRel}/${archivedLog}`,
        );
        const resumedEvidence = JSON.parse(
          readFileSync(join(resumedDirectory, "evidence.json"), "utf8"),
        ) as ExecEvidence;
        expect(resumedEvidence.final_message).toContain("統合先の修正を取り込んで");
        expect(resumedEvidence.log_refs.map((ref) => ref.path)).not.toContain(
          `${runRel}/${failedLog}`,
        );
        expect(resumedEvidence.validations).toContainEqual(
          expect.objectContaining({
            source: "runner",
            command: "npm run test:integration",
            status: "passed",
          }),
        );
        expect(
          resumedEvidence.validations.some((validation) => validation.status === "failed"),
        ).toBe(false);
        expect(worktreePathFor(root)).toBeNull();
      });
    },
  );
});
