import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  EXECUTION_REL,
  execWorktreePath,
  git,
  rejectMergeCommit,
  runExec,
  useRegisterPipelineE2eHooks,
  withRepo,
} from "./register-pipeline-e2e-fixture.js";

// PJR-1V39: 親が途中で止まった run を作り直したとき、置き換えた run の記録がそろって commit
// されることを、使い捨てのリポジトリで確かめる。

useRegisterPipelineE2eHooks();

const ITEM_REF = `${EXECUTION_REL}/runs/register/PJR-AB12`;

function captureOutput(): string[] {
  const output: string[] = [];
  for (const stream of [process.stdout, process.stderr]) {
    vi.spyOn(stream, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
  }
  return output;
}

function runArgs(...extra: string[]): string[] {
  return [
    "run",
    "--project",
    "test",
    "--register",
    "PJR-AB12",
    "--executor-by",
    "exec-1",
    "--reporter-by",
    "report-1",
    ...extra,
  ];
}

function onlyRunRef(root: string): string {
  const runs = readdirSync(join(root, ITEM_REF));
  expect(runs).toHaveLength(1);
  return `${ITEM_REF}/${runs[0]!}`;
}

function committedFiles(root: string, ref: string): string[] {
  return git(root, "ls-tree", "-r", "--name-only", "HEAD", "--", ref)
    .split("\n")
    .filter(Boolean)
    .map((path) => path.slice(path.lastIndexOf("/") + 1))
    .sort();
}

function commitsTouching(root: string, ref: string): string[] {
  return git(root, "log", "--no-merges", "--format=%s", "--", ref).split("\n").filter(Boolean);
}

function reopenResult(path: string): void {
  writeFileSync(
    path,
    readFileSync(path, "utf8")
      .replace(/^ {2}status: .*$/m, "  status: in_progress")
      .replace(/^ {2}(completed_at|block_reason): .*\n/gm, ""),
  );
}

/**
 * Leave the state of a run whose parent died while the executor was running: the worktree holds
 * the checkpoint, and the integration target holds uncommitted copies only.
 */
async function interruptRun(root: string, worktreeBase: string): Promise<string> {
  const start = git(root, "rev-parse", "HEAD");
  const allowMerge = rejectMergeCommit(root);
  await runExec(runArgs("--worktree", "--worktree-base", worktreeBase));
  expect(process.exitCode).toBe(1);
  allowMerge();
  const worktree = execWorktreePath(root)!;
  const oldRef = onlyRunRef(root);

  // Undo the wait commit, but keep its execution records as uncommitted files.
  const saved = join(root, ".git", "interrupted-run");
  cpSync(join(root, EXECUTION_REL), saved, { recursive: true });
  git(root, "reset", "--hard", start);
  cpSync(saved, join(root, EXECUTION_REL), { recursive: true });
  rmSync(saved, { recursive: true });

  for (const directory of [root, worktree]) {
    const run = join(directory, oldRef);
    for (const name of readdirSync(run)) {
      if (!["plan.md", "result.md", "pipeline-state.json"].includes(name)) rmSync(join(run, name));
    }
    reopenResult(join(run, "result.md"));
    // The parent updates the target's copy only until the worktree is prepared.
    const inWorktree = directory === worktree;
    const statePath = join(run, "pipeline-state.json");
    const state = JSON.parse(readFileSync(statePath, "utf8"));
    delete state.stages.integrate;
    const idle = { attempts: 0, started_at: null, completed_at: null, artifact_ref: null };
    Object.assign(state.stages.prepare, { status: inWorktree ? "succeeded" : "running" });
    Object.assign(state.stages.executor, idle, { status: inWorktree ? "running" : "pending" });
    Object.assign(state.stages.reporter, idle, { status: "pending" });
    writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`);
  }
  expect(committedFiles(root, oldRef)).toEqual([]);
  return oldRef;
}

describe("records of a superseded register run", () => {
  it(
    "commits the plan, result and state of an interrupted run in one commit",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        const output = captureOutput();
        const oldRef = await interruptRun(root, worktreeBase);
        output.length = 0;

        await runExec(runArgs("--worktree", "--worktree-base", worktreeBase, "--force-restart"));
        expect(process.exitCode ?? 0, output.join("")).toBe(0);

        expect(committedFiles(root, oldRef)).toEqual([
          "pipeline-state.json",
          "plan.md",
          "result.md",
        ]);
        expect(commitsTouching(root, oldRef)).toHaveLength(1);
        expect(git(root, "show", `HEAD:${oldRef}/result.md`)).toContain("status: superseded");
        // The newest state came from the discarded worktree; the interrupted stage is closed.
        const state = JSON.parse(git(root, "show", `HEAD:${oldRef}/pipeline-state.json`));
        expect(state.stages.prepare.status).toBe("succeeded");
        expect(state.stages.executor.status).toBe("failed");
        expect(git(root, "status", "--porcelain", "--", ITEM_REF)).toBe("");

        await runExec(["validate", "--project", "test", "--records-only"]);
        expect(process.exitCode ?? 0, output.join("")).toBe(0);
      });
    },
  );

  it(
    "reports a missing plan and continues without committing the superseded run",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        const output = captureOutput();
        const oldRef = await interruptRun(root, worktreeBase);
        rmSync(join(root, oldRef, "plan.md"));
        rmSync(join(execWorktreePath(root)!, oldRef, "plan.md"));
        output.length = 0;

        await runExec(runArgs("--worktree", "--worktree-base", worktreeBase, "--force-restart"));
        expect(process.exitCode ?? 0, output.join("")).toBe(0);
        expect(output.join("")).toContain(`plan.md is missing for the superseded run ${oldRef}`);
        expect(committedFiles(root, oldRef)).toEqual([]);
        expect(existsSync(join(root, oldRef, "result.md"))).toBe(true);
      });
    },
  );

  it(
    "commits the records of an interrupted run with an in-place run that commits",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root }) => {
        const output = captureOutput();
        await runExec(runArgs("--in-place"));
        expect(process.exitCode ?? 0, output.join("")).toBe(0);
        const oldRef = onlyRunRef(root);
        for (const name of readdirSync(join(root, oldRef))) {
          if (name !== "plan.md" && name !== "result.md") rmSync(join(root, oldRef, name));
        }
        reopenResult(join(root, oldRef, "result.md"));
        // A change of the user's own must stay out of the commit.
        writeFileSync(join(root, "user-note.md"), "# user\n");
        output.length = 0;

        await runExec(runArgs("--in-place", "--register-commit"));
        expect(process.exitCode ?? 0, output.join("")).toBe(0);
        expect(committedFiles(root, oldRef)).toEqual(["plan.md", "result.md"]);
        expect(commitsTouching(root, oldRef)).toHaveLength(1);
        expect(committedFiles(root, "user-note.md")).toEqual([]);
      });
    },
  );

  it("keeps the commit scope of a restart after a wait commit", { timeout: 120_000 }, async () => {
    await withRepo(async ({ root, worktreeBase }) => {
      const output = captureOutput();
      const allowMerge = rejectMergeCommit(root);
      await runExec(runArgs("--worktree", "--worktree-base", worktreeBase));
      expect(process.exitCode).toBe(1);
      allowMerge();
      const oldRef = onlyRunRef(root);
      const waitHead = git(root, "rev-parse", "HEAD");
      output.length = 0;

      await runExec(runArgs("--worktree", "--worktree-base", worktreeBase, "--force-restart"));
      expect(process.exitCode ?? 0, output.join("")).toBe(0);
      // The wait commit already recorded the plan, state and evidence; only the status changes.
      expect(git(root, "diff", "--name-only", waitHead, "HEAD", "--", oldRef)).toBe(
        `${oldRef}/result.md`,
      );
    });
  });
});
