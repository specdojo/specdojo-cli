import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { PipelineState } from "../../../src/exec/pipeline-state.js";
import { rejectMergeCommit } from "./register-pipeline-e2e-fixture.js";
import {
  runExec,
  git,
  EXECUTION_REL,
  TICKET_REL,
  ARTIFACT_NAME,
  FIX_NAME,
  withRepo,
  worktreePathFor,
  useRegisterResumeHooks,
} from "./register-resume-fixture.js";

// PJR-TJ56: 統合の段で止まった register の run を `--resume-from executor` で executor へ戻す。
// 決まりは schedule（PJR-ED0K、pipeline-e2e-resume-integrate / -merged）と共通にする。

useRegisterResumeHooks();

const RUNS_REL = `${EXECUTION_REL}/runs/register/PJR-CD34`;

function registerArgs(worktreeBase: string): string[] {
  return [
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
}

function captureOutput(): string[] {
  const output: string[] = [];
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    output.push(String(chunk));
    return true;
  });
  vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
    output.push(String(chunk));
    return true;
  });
  return output;
}

function readState(root: string): { path: string; state: PipelineState } {
  const runIds = readdirSync(join(root, RUNS_REL));
  expect(runIds).toHaveLength(1);
  const path = join(root, RUNS_REL, runIds[0]!, "pipeline-state.json");
  return { path, state: JSON.parse(readFileSync(path, "utf8")) as PipelineState };
}

function updateIntegrateStage(
  worktree: string,
  patch: Partial<NonNullable<PipelineState["stages"]["integrate"]>>,
): void {
  const { path, state } = readState(worktree);
  state.stages.integrate = { ...state.stages.integrate!, ...patch };
  writeFileSync(path, `${JSON.stringify(state, null, 2)}\n`, "utf8");
}

function commitFixOnTarget(root: string): void {
  writeFileSync(join(root, FIX_NAME), "# fix on the integration target\n", "utf8");
  git(root, "add", FIX_NAME);
  git(root, "commit", "-m", "fix on the integration target");
}

// 1 回目の run を、統合先の merge commit を hook で拒んで統合の段で止める。
async function stopInIntegration(root: string, worktreeBase: string): Promise<string> {
  const allowMerge = rejectMergeCommit(root);
  await runExec(registerArgs(worktreeBase));
  allowMerge();
  expect(process.exitCode).toBe(1);
  process.exitCode = undefined;
  expect(readFileSync(join(root, TICKET_REL), "utf8")).toContain("item_status: waiting");
  const worktree = worktreePathFor(root) ?? "";
  expect(readState(worktree).state.stages.integrate?.status).toBe("failed");
  return worktree;
}

describe("exec run --register --resume --resume-from executor after a failed integration", () => {
  it.each([
    { name: "without a note", notes: [] as string[] },
    { name: "with a note", notes: ["正本を先に直す"] },
  ])("re-runs the executor on the kept work $name", { timeout: 180_000 }, async ({ notes }) => {
    await withRepo(async ({ root, worktreeBase }) => {
      const output = captureOutput();
      // 統合先の直しを受け取った再開では、executor が成果物を書き換える。
      const agentPath = join(root, "fake-agent.mjs");
      const original = '"# executor artifact\\n"';
      const agent = readFileSync(agentPath, "utf8");
      expect(agent).toContain(original);
      writeFileSync(
        agentPath,
        agent.replace(
          original,
          () => `existsSync(${JSON.stringify(FIX_NAME)}) ? "# executor fixed\\n" : ${original}`,
        ),
        "utf8",
      );
      git(root, "commit", "-m", "make the agent fix the artifact", "--", "fake-agent.mjs");

      const worktree = await stopInIntegration(root, worktreeBase);
      expect(readFileSync(join(worktree, ARTIFACT_NAME), "utf8")).toBe("# executor artifact\n");
      commitFixOnTarget(root);

      await runExec([
        ...registerArgs(worktreeBase),
        "--resume",
        "--resume-from",
        "executor",
        ...notes.flatMap((note) => ["--resume-note", note]),
      ]);

      expect(process.exitCode ?? 0, output.join("")).toBe(0);
      expect(readFileSync(join(root, TICKET_REL), "utf8")).toContain("item_status: review");
      expect(readFileSync(join(root, ARTIFACT_NAME), "utf8")).toBe("# executor fixed\n");
      expect(worktreePathFor(root)).toBeNull();
      const { path, state } = readState(root);
      const runDir = dirname(path);
      expect(state.stages.executor.status).toBe("succeeded");
      expect(state.stages.integrate?.status).toBe("succeeded");
      // 前の試行の記録は attempt として残る。
      expect(existsSync(join(runDir, "evidence.attempt-1.json"))).toBe(true);
      const plan = readFileSync(join(runDir, "plan.md"), "utf8");
      for (const note of notes) expect(plan).toContain(note);
      expect((state.resume_notes ?? []).flatMap((entry) => entry.notes)).toEqual(notes);
    });
  });

  it.each([
    {
      name: "the integration already succeeded",
      reason: "succeeded; run exec run --register PJR-CD34 --worktree --resume to finish",
      arrange: ({ worktree }: { root: string; worktree: string }): void =>
        updateIntegrateStage(worktree, { status: "succeeded" }),
    },
    {
      name: "a repository is already integrated",
      reason:
        "already integrated repositories: app; " +
        "run exec run --register PJR-CD34 --worktree --resume to finish",
      arrange: ({ worktree }: { root: string; worktree: string }): void =>
        updateIntegrateStage(worktree, {
          repos: {
            app: { status: "merged", commit: "abc1234", merged_at: "2026-12-25T00:00:00Z" },
            project: { status: "failed", commit: null, merged_at: null, error: "rejected" },
          },
        }),
    },
    {
      name: "a merge is in progress in the worktree",
      reason: "a merge is in progress in project",
      arrange: ({ root, worktree }: { root: string; worktree: string }): void => {
        commitFixOnTarget(root);
        const target = git(root, "rev-parse", "HEAD");
        git(worktree, "merge", "--no-commit", "--no-ff", target);
        expect(git(worktree, "rev-parse", "--verify", "MERGE_HEAD")).toBe(target);
      },
    },
  ])(
    "refuses without changing the register or the work when $name",
    { timeout: 180_000 },
    async ({ reason, arrange }) => {
      await withRepo(async ({ root, worktreeBase }) => {
        const output = captureOutput();
        const worktree = await stopInIntegration(root, worktreeBase);
        arrange({ root, worktree });
        const snapshot = (): Record<string, string> => ({
          rootHead: git(root, "rev-parse", "HEAD"),
          rootStatus: git(root, "status", "--porcelain", "--untracked-files=no"),
          ticket: readFileSync(join(root, TICKET_REL), "utf8"),
          head: git(worktree, "rev-parse", "HEAD"),
          status: git(worktree, "status", "--porcelain"),
          diff: git(worktree, "diff", "HEAD"),
        });
        const before = snapshot();

        for (const dryRun of [true, false]) {
          output.length = 0;
          await runExec([
            ...registerArgs(worktreeBase),
            "--resume",
            "--resume-from",
            "executor",
            ...(dryRun ? ["--dry-run"] : []),
          ]);

          expect(process.exitCode ?? 0).toBe(dryRun ? 0 : 1);
          expect(output.join("")).toContain(reason);
          expect(snapshot()).toEqual(before);
        }
      });
    },
  );
});
