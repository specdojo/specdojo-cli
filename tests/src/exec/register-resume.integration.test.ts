import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { ExecEvidence } from "../../../src/exec/evidence.js";
import { listRunRecords } from "../../../src/exec/run-records.js";
import * as worktreeModule from "../../../src/exec/worktree.js";
import type { PipelineState } from "../../../src/exec/pipeline-state.js";
import {
  runExec,
  git,
  EXECUTION_REL,
  TICKET_REL,
  ARTIFACT_NAME,
  withRepo,
  runWithFailingReporter,
  worktreePathFor,
  useRegisterResumeHooks,
} from "./register-resume-fixture.js";

// PJR-6VFN / PJR-PG6W: `exec run --register --worktree --resume` の E2E 検証（統合済みの古い run の後の
// 準備の再開と、reporter の段だけの再開）。共通の fixture は register-resume-fixture.ts にある。
// PJR-MR0N: 1 ファイルでは直列に約 56 秒かかるため 3 ファイルに分け、vitest の worker で並べて流す。

useRegisterResumeHooks();

describe("exec run --register --worktree --resume", () => {
  it(
    "refuses integration without a successful executor before changing either checkout",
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
        const worktreePath = worktreePathFor(root)!;
        const runsDir = join(worktreePath, EXECUTION_REL, "runs/register/PJR-CD34");
        const runId = readdirSync(runsDir)[0];
        const statePath = join(runsDir, runId, "pipeline-state.json");
        const state = JSON.parse(readFileSync(statePath, "utf8")) as PipelineState;
        state.stages.executor.status = "pending";
        state.stages.reporter.status = "succeeded";
        writeFileSync(statePath, JSON.stringify(state));
        const rootHead = git(root, "rev-parse", "HEAD");
        const worktreeHead = git(worktreePath, "rev-parse", "HEAD");
        const rootStatus = git(root, "status", "--porcelain");
        const worktreeStatus = git(worktreePath, "status", "--porcelain");
        stderr.length = 0;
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
        expect(stderr.join("")).toContain("integration requires a succeeded executor stage");
        expect(git(root, "rev-parse", "HEAD")).toBe(rootHead);
        expect(git(worktreePath, "rev-parse", "HEAD")).toBe(worktreeHead);
        expect(git(root, "status", "--porcelain")).toBe(rootStatus);
        expect(git(worktreePath, "status", "--porcelain")).toBe(worktreeStatus);
        expect(readFileSync(join(root, TICKET_REL), "utf8")).toContain("item_status: waiting");
      });
    },
  );

  it.each(["recorded", "legacy", "lowercase"])(
    "resumes %s preparation after an older run was integrated, then runs executor and parent validation before reporting",
    { timeout: 180_000 },
    async (format) => {
      await withRepo(async ({ root, worktreeBase }) => {
        const stdout: string[] = [];
        vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
          stdout.push(String(chunk));
          return true;
        });
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);
        writeFileSync(
          join(root, "package.json"),
          JSON.stringify({
            private: true,
            scripts: {
              "test:integration": `node -e "process.exit(require('fs').existsSync('${ARTIFACT_NAME}') ? 0 : 1)"`,
            },
          }),
        );
        const defaultsPath = join(root, ".specdojo/exec-defaults.yaml");
        writeFileSync(
          defaultsPath,
          `${readFileSync(defaultsPath, "utf8")}pipeline:\n  parent_validations:\n    - test-integration\n`,
        );
        git(root, "add", "package.json", ".specdojo/exec-defaults.yaml");
        git(root, "commit", "-m", "configure parent validation");
        const args = [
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
        ];
        await runExec(args);
        expect(process.exitCode ?? 0).toBe(0);
        expect(worktreePathFor(root)).toBeNull();
        const runsDir = join(root, EXECUTION_REL, "runs/register/PJR-CD34");
        const previousRun = readdirSync(runsDir)[0];
        const previousState = readFileSync(
          join(runsDir, previousRun, "pipeline-state.json"),
          "utf8",
        );

        writeFileSync(
          join(root, TICKET_REL),
          readFileSync(join(root, TICKET_REL), "utf8").replace(
            "item_status: review",
            "item_status: open",
          ),
        );
        rmSync(join(root, ARTIFACT_NAME));
        git(root, "add", TICKET_REL, ARTIFACT_NAME);
        git(root, "commit", "-m", "request another run");
        const builder = vi
          .spyOn(worktreeModule, "generateWorktreeArtifacts")
          .mockRejectedValueOnce(
            new Error("Worktree preparation failed: specdojo build exited with 1"),
          );
        await runExec(args);
        expect(process.exitCode).toBe(1);
        const worktreePath = worktreePathFor(root) ?? "";
        expect(worktreePath).not.toBe("");
        const runId = readdirSync(runsDir).find((id) => id !== previousRun)!;
        const stateRel = `${EXECUTION_REL}/runs/register/PJR-CD34/${runId}/pipeline-state.json`;
        const pending = JSON.parse(readFileSync(join(root, stateRel), "utf8")) as PipelineState;
        expect(pending.stages.prepare?.status).toBe("failed");
        expect(pending.stages.executor.status).toBe("pending");
        expect(existsSync(join(root, ARTIFACT_NAME))).toBe(false);
        expect(existsSync(join(worktreePath, ARTIFACT_NAME))).toBe(false);
        expect(
          existsSync(
            join(worktreePath, EXECUTION_REL, "runs/register/PJR-CD34", runId, "evidence.json"),
          ),
        ).toBe(false);
        builder.mockRestore();
        if (format === "legacy") {
          rmSync(join(root, stateRel));
          rmSync(join(worktreePath, stateRel));
          git(root, "add", stateRel);
          git(root, "commit", "-m", "simulate a legacy preparation checkpoint");
        }
        // A run recorded before PJR-HXZ9 keeps the lowercase run ID it was recorded with.
        const expectedRunId = format === "lowercase" ? `pjr-cd34-${runId}` : `PJR-CD34-${runId}`;
        if (format === "lowercase") {
          for (const base of [root, worktreePath]) {
            const recorded = JSON.parse(
              readFileSync(join(base, stateRel), "utf8"),
            ) as PipelineState;
            writeFileSync(
              join(base, stateRel),
              `${JSON.stringify({ ...recorded, run_id: expectedRunId }, null, 2)}\n`,
            );
          }
          git(root, "add", stateRel);
          git(root, "commit", "-m", "simulate a preparation checkpoint recorded before PJR-HXZ9");
        }
        stdout.length = 0;
        await runExec([...args, "--resume"]);
        expect(process.exitCode ?? 0).toBe(0);
        // The directory drops the item ID; the run ID keeps it (PJR-ZXC8) as recorded (PJR-HXZ9).
        expect(stdout.join("")).toContain(`Resuming preparation of run ${expectedRunId}`);
        expect(stdout.join("")).not.toContain("before integrate resume");
        expect(readdirSync(runsDir).sort()).toEqual([previousRun, runId].sort());
        expect(readFileSync(join(runsDir, previousRun, "pipeline-state.json"), "utf8")).toBe(
          previousState,
        );
        const resumed = JSON.parse(readFileSync(join(root, stateRel), "utf8")) as PipelineState;
        expect(resumed.stages.prepare?.status).toBe("succeeded");
        expect(resumed.stages.executor.status).toBe("succeeded");
        expect(resumed.stages.reporter.status).toBe("succeeded");
        expect(resumed.stages.integrate?.status).toBe("succeeded");
        const evidence = JSON.parse(
          readFileSync(join(runsDir, runId, "evidence.json"), "utf8"),
        ) as ExecEvidence;
        expect(evidence.run_id).toBe(expectedRunId);
        expect(resumed.run_id).toBe(expectedRunId);
        expect(evidence.validations).toContainEqual(
          expect.objectContaining({
            source: "runner",
            command: "npm run test:integration",
            status: "passed",
          }),
        );
        expect(readFileSync(join(root, TICKET_REL), "utf8")).toContain("item_status: review");
        expect(existsSync(join(root, ARTIFACT_NAME))).toBe(true);
        expect(worktreePathFor(root)).toBeNull();
        expect(git(root, "status", "--porcelain")).toBe("");
      });
    },
  );

  it(
    "retains an untracked archive move and resumes after the human commits both sides",
    { timeout: 180_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        const stdout: string[] = [];
        vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
          stdout.push(String(chunk));
          return true;
        });
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);
        const source = "docs/move-sources";
        const destination = "archive/ja/product/trash";
        mkdirSync(join(root, source), { recursive: true });
        const names = Array.from(
          { length: 22 },
          (_, index) => `note-${String(index).padStart(2, "0")}.md`,
        );
        for (const name of names) writeFileSync(join(root, source, name), `# ${name}\n`);
        git(root, "add", source);
        git(root, "commit", "-m", "fixture: documents to archive");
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

        expect(process.exitCode).toBe(1);
        const worktreePath = worktreePathFor(root) ?? "";
        expect(worktreePath).not.toBe("");
        const ticket = readFileSync(join(root, TICKET_REL), "utf8");
        expect(ticket).toContain("item_status: waiting");
        expect(ticket).toContain("block_reason:");
        expect(ticket).toContain("uncommitted=23");
        expect(ticket).toContain(`${destination}/links.json`);
        const runId = readdirSync(join(worktreePath, EXECUTION_REL, "runs/register/PJR-CD34"))[0];
        const runRel = `${EXECUTION_REL}/runs/register/PJR-CD34/${runId}`;
        expect(ticket).toContain(`${runRel}/integrate.log`);
        const statePath = join(worktreePath, runRel, "pipeline-state.json");
        const state = JSON.parse(readFileSync(statePath, "utf8"));
        expect(state.stages.integrate.status).toBe("failed");
        expect(state.stages.executor.attempts).toBe(1);
        expect(state.stages.reporter.attempts).toBe(1);
        const log = readFileSync(join(worktreePath, runRel, "integrate.log"), "utf8");
        for (const name of names) {
          expect(log).toContain(`${destination}/${name}`);
          expect(readFileSync(join(root, source, name), "utf8")).toBe(`# ${name}\n`);
          expect(readFileSync(join(worktreePath, destination, name), "utf8")).toBe(`# ${name}\n`);
        }
        const status = git(worktreePath, "status", "--porcelain", "-uall");
        expect(status).toContain(` D ${source}/${names[1]}`);
        expect(status).toContain(`?? ${destination}/${names[0]}`);
        expect(stdout.join("")).toMatch(
          /PJR-CD34\s+failure\s+transition=waiting\s+commit=incomplete\s+uncommitted=23/,
        );

        // Simulate explicit human approval: commit only the reviewed move and links, then resume.
        git(worktreePath, "add", "-A", "--", source, destination);
        git(worktreePath, "commit", "-m", "archive documents approved by human");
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
        expect(worktreePathFor(root)).toBeNull();
        expect(readFileSync(join(root, TICKET_REL), "utf8")).toContain("item_status: review");
        for (const name of names) {
          expect(existsSync(join(root, source, name))).toBe(false);
          expect(readFileSync(join(root, destination, name), "utf8")).toBe(`# ${name}\n`);
        }
        expect(git(root, "ls-tree", "-r", "--name-only", "HEAD")).toContain(
          `${destination}/links.json`,
        );
        const resumed = JSON.parse(readFileSync(join(root, runRel, "pipeline-state.json"), "utf8"));
        expect(resumed.stages.integrate).toMatchObject({ status: "succeeded", attempts: 2 });
        expect(resumed.stages.executor.attempts).toBe(1);
        expect(resumed.stages.reporter.attempts).toBe(1);
        expect(stdout.join("")).not.toContain("uncommitted=");
      });
    },
  );

  it(
    "resumes only the reporter stage and completes the item without re-running the executor",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root, markerPath, worktreeBase }) => {
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);

        await runWithFailingReporter(markerPath, worktreeBase);

        // reporter 失敗後: 項目は waiting、worktree と executor の未コミット成果が残る。
        expect(readFileSync(join(root, TICKET_REL), "utf8")).toContain("item_status: waiting");
        const worktreePath = worktreePathFor(root);
        expect(worktreePath).not.toBeNull();
        expect(existsSync(join(worktreePath ?? "", ARTIFACT_NAME))).toBe(true);
        expect(existsSync(join(root, ARTIFACT_NAME))).toBe(false);

        const evidenceDir = join(root, EXECUTION_REL, "runs", "register", "PJR-CD34");
        const runDirsAfterFirstRun = readdirSync(
          join(worktreePath ?? "", EXECUTION_REL, "runs", "register", "PJR-CD34"),
        );
        expect(runDirsAfterFirstRun).toHaveLength(1);
        const runRel = `${EXECUTION_REL}/runs/register/PJR-CD34/${runDirsAfterFirstRun[0]}`;
        const executorLog = readFileSync(join(worktreePath ?? "", runRel, "executor.log"), "utf8");
        const originalEvidence = JSON.parse(
          readFileSync(join(worktreePath ?? "", runRel, "evidence.json"), "utf8"),
        ) as { log_refs: Array<{ kind: string; path: string }> };
        const executorRefs = originalEvidence.log_refs.filter(
          (ref) => ref.path === `${runRel}/executor.log`,
        );
        expect(executorRefs).toHaveLength(1);

        // reporter を復旧させてから、reporter 段だけを再開する。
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

        // executor の成果と reporter の result が統合ブランチへ merge されている。
        expect(existsSync(join(root, ARTIFACT_NAME))).toBe(true);
        const resultFiles = listRunRecords(join(root, EXECUTION_REL), "result");
        expect(resultFiles).toHaveLength(1);
        const result = readFileSync(resultFiles[0], "utf8");
        expect(result).toContain("status: complete");
        expect(result).toContain("reporter 再開で result を記入した。");
        expect(result).not.toContain("_TODO_");

        // executor は再実行されず、run は1件のままで worktree は撤去されている。
        expect(readdirSync(evidenceDir)).toHaveLength(1);
        const tracked = git(root, "ls-tree", "-r", "--name-only", "HEAD").split("\n");
        const runPrefix = `${EXECUTION_REL}/runs/register/PJR-CD34/${runDirsAfterFirstRun[0]}`;
        for (const name of ["plan.md", "result.md", "evidence.json", "pipeline-state.json"]) {
          expect(tracked).toContain(`${runPrefix}/${name}`);
        }
        // ログは commit に入らず、worktree を消す前に手元へ写る（下で中身を確かめる）。
        expect(tracked).not.toContain(`${runPrefix}/executor.log`);
        expect(worktreePathFor(root)).toBeNull();
        const resumedEvidence = JSON.parse(
          readFileSync(join(root, runRel, "evidence.json"), "utf8"),
        ) as {
          log_refs: Array<{ kind: string; path: string }>;
        };
        expect(
          resumedEvidence.log_refs.filter((ref) => ref.path === `${runRel}/executor.log`),
        ).toEqual(executorRefs);
        expect(readFileSync(join(root, executorRefs[0].path), "utf8")).toBe(executorLog);
      });
    },
  );
});
