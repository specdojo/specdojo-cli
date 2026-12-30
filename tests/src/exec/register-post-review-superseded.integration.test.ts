import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  EXECUTION_REL,
  git,
  runExec,
  useRegisterPipelineE2eHooks,
  withRepo,
} from "./register-pipeline-e2e-fixture.js";

// PJR-C7K9: post-review をやり直したとき、置き換えた post-review の記録が同じ記帳の commit に
// 入ることを、使い捨てのリポジトリで確かめる。fixture の reporter は edit の結果しか返さないため、
// post-review は毎回 incomplete（result は blocked）で終わり、次の post-review が置き換える。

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

function runWithPostReview(worktreeBase: string): Promise<void> {
  return runExec([
    "run",
    "--project",
    "test",
    "--register",
    "PJR-AB12",
    "--executor-by",
    "exec-1",
    "--reporter-by",
    "report-1",
    "--review-by",
    "exec-1",
    "--worktree",
    "--worktree-base",
    worktreeBase,
    "--post-review",
  ]);
}

function postReviewRefs(root: string): string[] {
  return readdirSync(join(root, ITEM_REF))
    .filter((name) => name.endsWith("-post-review"))
    .map((name) => `${ITEM_REF}/${name}`);
}

function lastCommitNames(root: string, runRef: string): string[] {
  return git(root, "show", "--format=", "--name-only", "HEAD", "--", runRef)
    .split("\n")
    .filter(Boolean)
    .map((path) => path.slice(runRef.length + 1))
    .sort();
}

async function expectCleanAndValid(root: string, output: string[]): Promise<void> {
  expect(git(root, "status", "--porcelain", "--untracked-files=all")).toBe("");
  output.length = 0;
  await runExec(["validate", "--project", "test", "--records-only"]);
  expect(process.exitCode ?? 0, output.join("")).toBe(0);
}

describe("records of a superseded post-review", () => {
  it("commits the superseded result with the next post-review", { timeout: 120_000 }, async () => {
    await withRepo(async ({ root, worktreeBase }) => {
      const output = captureOutput();
      await runWithPostReview(worktreeBase);
      expect(postReviewRefs(root), output.join("")).toHaveLength(1);
      const oldRef = postReviewRefs(root)[0]!;
      expect(git(root, "show", `HEAD:${oldRef}/result.md`)).toContain("status: blocked");
      output.length = 0;

      await runWithPostReview(worktreeBase);
      expect(postReviewRefs(root), output.join("")).toHaveLength(2);
      expect(git(root, "log", "-1", "--format=%s")).toContain("post-review incomplete");
      // The first bookkeeping commit already holds the other records; only the status changes.
      expect(lastCommitNames(root, oldRef)).toEqual(["result.md"]);
      expect(git(root, "show", `HEAD:${oldRef}/result.md`)).toContain("status: superseded");
      await expectCleanAndValid(root, output);
    });
  });

  it(
    "commits every record of a post-review whose parent stopped before its commit",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        const output = captureOutput();
        await runWithPostReview(worktreeBase);
        const oldRef = postReviewRefs(root)[0]!;
        // Leave the records as they were while the review executor was running, uncommitted.
        git(root, "rm", "--quiet", "-r", "--cached", "--", oldRef);
        git(root, "commit", "--quiet", "-m", "drop post-review records");
        const run = join(root, oldRef);
        rmSync(join(run, "evidence.json"), { force: true });
        writeFileSync(join(run, "executor.log"), "partial output\n");
        const resultPath = join(run, "result.md");
        writeFileSync(
          resultPath,
          readFileSync(resultPath, "utf8")
            .replace(/^ {2}status: .*$/m, "  status: in_progress")
            .replace(/^ {2}(completed_at|block_reason): .*\n/gm, ""),
        );
        const statePath = join(run, "pipeline-state.json");
        const state = JSON.parse(readFileSync(statePath, "utf8"));
        const idle = { completed_at: null, artifact_ref: null };
        Object.assign(state.stages.executor, idle, { status: "running" });
        Object.assign(state.stages.reporter, idle, { status: "pending" });
        writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`);
        output.length = 0;

        await runWithPostReview(worktreeBase);
        expect(lastCommitNames(root, oldRef), output.join("")).toEqual(
          expect.arrayContaining(["pipeline-state.json", "plan.md", "result.md"]),
        );
        expect(git(root, "ls-files", "--", `${oldRef}/executor.log`)).toBe("");
        expect(readFileSync(join(run, "executor.log"), "utf8")).toBe("partial output\n");
        const closed = JSON.parse(git(root, "show", `HEAD:${oldRef}/pipeline-state.json`));
        expect(closed.stages.executor.status).toBe("failed");
        await expectCleanAndValid(root, output);
      });
    },
  );
});
