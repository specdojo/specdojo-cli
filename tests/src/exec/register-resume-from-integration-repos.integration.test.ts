import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { PipelineState } from "../../../src/exec/pipeline-state.js";
import {
  runExec,
  git,
  EXECUTION_REL,
  REGISTER_REL,
  enableProductRepositories,
  execWorktreePath,
  integrateRepoStatuses,
  isAncestor,
  rejectMergeCommit,
  withRepo,
  useRegisterPipelineE2eHooks,
  type ProductFixture,
} from "./register-pipeline-e2e-fixture.js";

// PJR-AC7B: `repos` を宣言した project で、統合の段で止まった register の run を
// `--resume-from executor` で executor へ戻す。統合先へ何も入れていない run は戻し、実際に
// 取り込んだプロダクトがある run は、記録が `pending` のままでも断る。

useRegisterPipelineE2eHooks();

const TICKET = `${REGISTER_REL}/pjr-ab12-pipeline-test.md`;
const RUNS_REL = `${EXECUTION_REL}/runs/register/PJR-AB12`;

type RepoFixture = {
  root: string;
  products: ProductFixture;
  output: string[];
  run: (executor: string, ...extra: string[]) => Promise<void>;
};

async function withProducts(
  strategy: "merge" | "branch-only" | "ff",
  fn: (fixture: RepoFixture) => Promise<void>,
): Promise<void> {
  await withRepo(async ({ root, worktreeBase }) => {
    const output: string[] = [];
    for (const stream of [process.stdout, process.stderr]) {
      vi.spyOn(stream, "write").mockImplementation((chunk) => {
        output.push(String(chunk));
        return true;
      });
    }
    const products = enableProductRepositories(root, strategy);
    const run = (executor: string, ...extra: string[]): Promise<void> => {
      output.length = 0;
      return runExec([
        ...["run", "--project", "test", "--register", "PJR-AB12"],
        ...["--executor-by", executor, "--reporter-by", "report-1"],
        ...["--worktree", "--worktree-base", worktreeBase],
        ...extra,
      ]);
    };
    try {
      await fn({ root, products, output, run });
    } finally {
      rmSync(products.app1, { recursive: true, force: true });
      rmSync(products.app2, { recursive: true, force: true });
    }
  });
}

function statePath(root: string): string {
  const worktree = execWorktreePath(root);
  expect(worktree).not.toBeNull();
  const [runId, ...others] = readdirSync(join(worktree!, RUNS_REL));
  expect(others).toEqual([]);
  return join(worktree!, RUNS_REL, runId!, "pipeline-state.json");
}

function recordedStatuses(root: string): Record<string, string> {
  const state = JSON.parse(readFileSync(statePath(root), "utf8")) as PipelineState;
  return Object.fromEntries(
    Object.entries(state.stages.integrate?.repos ?? {}).map(([name, repo]) => [name, repo.status]),
  );
}

function replaceInAgent(root: string, from: string, to: string): void {
  const path = join(root, "fake-agent.mjs");
  const agent = readFileSync(path, "utf8");
  expect(agent).toContain(from);
  writeFileSync(path, agent.replace(from, to), "utf8");
}

const ALL_PRODUCTS = '(process.env.SPECDOJO_REPO_NAMES ?? "")';

// 再開した executor は、前の試行が変えた対象の扱いを報告する。
function reportCoverage(root: string, targets: readonly string[]): void {
  const coverage = targets.map((target) => ({
    target,
    status: "unchanged",
    path: target,
    reason: "Already correct.",
  }));
  const message = 'final_message: "pipeline-artifact.md を更新した。",';
  replaceInAgent(root, message, `${message} target_coverage: ${JSON.stringify(coverage)},`);
}

describe("exec run --register --resume --resume-from executor with product repositories", () => {
  it.each([
    { name: "every product is unchanged", strategy: "merge", app1: "unchanged" },
    { name: "a branch-only product is retained", strategy: "branch-only", app1: "branch-only" },
  ] as const)("re-runs the executor when $name", { timeout: 180_000 }, async (testCase) => {
    await withProducts(testCase.strategy, async ({ root, products, output, run }) => {
      const retained = testCase.app1 === "branch-only";
      // branch-only の場合は app1 だけを変え、app2 には変更が無いまま統合へ進める。
      if (retained) replaceInAgent(root, ALL_PRODUCTS, '"app1"');
      const allowMerge = rejectMergeCommit(root);
      await run(retained ? "exec-multi-repo" : "exec-no-product");
      allowMerge();
      if (retained) replaceInAgent(root, ': "app1";', `: ${ALL_PRODUCTS};`);
      reportCoverage(
        root,
        retained
          ? ["docs/agent-cwd.txt", "docs/multi-repo-artifact.md", "app1:src/feature.ts"]
          : ["docs/no-product-artifact.md"],
      );

      expect(process.exitCode, output.join("")).toBe(1);
      expect(recordedStatuses(root)).toEqual({
        app1: testCase.app1,
        app2: "unchanged",
        project: "failed",
      });
      // 変更の無かったプロダクトにも、統合先の直しを取り込んでから executor を始める。
      writeFileSync(join(products.app2, "fix.md"), "# fix on the target\n", "utf8");
      git(products.app2, "add", "fix.md");
      git(products.app2, "commit", "--quiet", "-m", "fix on the target");
      const app2Fix = git(products.app2, "rev-parse", products.targets.app2);

      await run("exec-multi-repo", "--resume", "--resume-from", "executor");

      expect(process.exitCode ?? 0, output.join("")).toBe(0);
      expect(readFileSync(join(root, TICKET), "utf8")).toContain("item_status: review");
      expect(integrateRepoStatuses(root)).toEqual({
        app1: retained ? "branch-only" : "merged",
        app2: "merged",
        project: "merged",
      });
      const app2Target = products.targets.app2;
      expect(git(products.app2, "show", `${app2Target}:src/feature.ts`)).toContain("app2");
      expect(git(products.app2, "rev-parse", `${app2Target}^2^`)).toBe(app2Fix);
      expect(execWorktreePath(root)).toBeNull();
    });
  });

  it.each([
    { name: "one product is recorded as merged", strategy: "merge", crashed: false },
    { name: "the runner stopped right after a merge", strategy: "merge", crashed: true },
    { name: "the runner stopped right after a fast-forward", strategy: "ff", crashed: true },
  ] as const)(
    "refuses, and resumes only the integration, when $name",
    { timeout: 180_000 },
    async ({ strategy, crashed }) => {
      await withProducts(strategy, async ({ root, products, output, run }) => {
        const allowMerge = rejectMergeCommit(products.app2);
        await run("exec-multi-repo");
        allowMerge();
        expect(process.exitCode, output.join("")).toBe(1);
        expect(recordedStatuses(root)).toEqual({
          app1: "merged",
          app2: "failed",
          project: "pending",
        });
        const app1Merged = git(products.app1, "rev-parse", products.targets.app1);
        if (crashed) {
          // merge の直後、記録を書く前に落ちた state（事前検査の直後の記録）へ戻す。
          const path = statePath(root);
          const state = JSON.parse(readFileSync(path, "utf8")) as PipelineState;
          const pending = { status: "pending", commit: null, merged_at: null } as const;
          state.stages.integrate = {
            ...state.stages.integrate!,
            status: "running",
            completed_at: null,
            repos: { app1: pending, app2: pending, project: pending },
          };
          writeFileSync(path, `${JSON.stringify(state, null, 2)}\n`, "utf8");
        }
        const worktree = execWorktreePath(root)!;
        const snapshot = (): string[] => [
          git(root, "rev-parse", "HEAD"),
          readFileSync(join(root, TICKET), "utf8"),
          git(worktree, "rev-parse", "HEAD"),
          git(worktree, "status", "--porcelain"),
          readFileSync(statePath(root), "utf8"),
        ];
        const expectRefusal = async (): Promise<void> => {
          const before = snapshot();
          for (const dryRun of [true, false]) {
            await run(
              "exec-multi-repo",
              ...["--resume", "--resume-from", "executor"],
              ...(dryRun ? ["--dry-run"] : []),
            );
            expect(process.exitCode ?? 0).toBe(dryRun ? 0 : 1);
            expect(output.join("")).toContain(
              "already integrated repositories: app1; " +
                "run exec run --register PJR-AB12 --worktree --resume to finish",
            );
            expect(snapshot()).toEqual(before);
          }
        };
        await expectRefusal();

        // 統合だけの再開が app2 でもう一度止まり、app1 の exec branch が統合先へ早送りされた後も断る。
        const allowRetry = rejectMergeCommit(products.app2);
        await run("exec-multi-repo", "--resume");
        allowRetry();
        expect(process.exitCode, output.join("")).toBe(1);
        await expectRefusal();

        await run("exec-multi-repo", "--resume");

        expect(process.exitCode ?? 0, output.join("")).toBe(0);
        expect(git(products.app1, "rev-parse", products.targets.app1)).toBe(app1Merged);
        expect(git(products.app2, "show", `${products.targets.app2}:src/feature.ts`)).toContain(
          "app2",
        );
        expect(isAncestor(products.app2, "HEAD^2", products.targets.app2)).toBe(true);
        expect(integrateRepoStatuses(root)).toMatchObject({ app2: "merged", project: "merged" });
      });
    },
  );
});

describe("resume integration target checkpoint", () => {
  it(
    "refuses a changed target before any work and reuses the saved target when omitted",
    { timeout: 180_000 },
    async () => {
      await withProducts("merge", async ({ root, products, output, run }) => {
        const allowMerge = rejectMergeCommit(products.app2);
        await run("exec-multi-repo", "--integration-branch", `app2=${products.targets.app2}`);
        allowMerge();
        expect(process.exitCode, output.join("")).toBe(1);
        const beforeState = readFileSync(statePath(root), "utf8");
        const heads = [root, products.app1, products.app2].map((repo) =>
          git(repo, "rev-parse", "HEAD"),
        );

        for (const dryRun of [true, false]) {
          await run(
            "exec-multi-repo",
            ...["--resume", "--integration-branch", "app2=another-target"],
            ...(dryRun ? ["--dry-run"] : []),
          );

          expect(process.exitCode ?? 0, output.join("")).toBe(dryRun ? 0 : 1);
          expect(output.join("")).toContain(
            `checkpoint: ${products.targets.app2}, requested: another-target`,
          );
        }
        expect(readFileSync(statePath(root), "utf8")).toBe(beforeState);
        expect(
          [root, products.app1, products.app2].map((repo) => git(repo, "rev-parse", "HEAD")),
        ).toEqual(heads);

        await run("exec-multi-repo", "--resume");

        expect(process.exitCode ?? 0, output.join("")).toBe(0);
        expect(execWorktreePath(root)).toBeNull();
        expect(integrateRepoStatuses(root)).toEqual({
          app1: "merged",
          app2: "merged",
          project: "merged",
        });
      });
    },
  );
});
