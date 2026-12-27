import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  runExec,
  git,
  REGISTER_REL,
  EXECUTION_REL,
  ORIGINAL_PACKAGE,
  PARTIAL_ARTIFACT,
  TRACE_KEY,
  TASK_DIR_NAME,
  EXEC_BRANCH,
  enableProductRepositories,
  rejectMergeCommit,
  isAncestor,
  integrateRepoStatuses,
  readRootResult,
  expectIntegratedProduct,
  withRepo,
  execWorktreePath,
  useRegisterPipelineE2eHooks,
} from "./register-pipeline-e2e-fixture.js";

// PJR-TNDH: `exec run --register` の E2E 検証の続き（統合の失敗からの再開と、保護された設定の書き込み）。
// PJR-N4R1: 1 ファイルでは直列に約 140 秒かかるため 4 ファイルに分け、vitest の worker で並べて流す。

useRegisterPipelineE2eHooks();

describe("exec run --register executor/reporter pipeline (E2E)", () => {
  // PJR-9KST: 部分統合が waiting に戻った後の `--resume` で、root に再記帳した
  // 個票・event・派生ビューが project の事前検査を妨げないことを、3 つの失敗位置で確かめる。
  const multiRepoFailurePositions: Array<{
    failing: "app1" | "app2" | "project";
    integratedBefore: ReadonlyArray<"app1" | "app2">;
    expectedStatuses: Record<"app1" | "app2" | "project", string>;
  }> = [
    {
      failing: "app1",
      integratedBefore: [],
      expectedStatuses: { app1: "failed", app2: "pending", project: "pending" },
    },
    {
      failing: "app2",
      integratedBefore: ["app1"],
      expectedStatuses: { app1: "merged", app2: "failed", project: "pending" },
    },
    {
      failing: "project",
      integratedBefore: ["app1", "app2"],
      expectedStatuses: { app1: "merged", app2: "merged", project: "failed" },
    },
  ];

  for (const position of multiRepoFailurePositions) {
    it(
      `releases resumed register bookkeeping when the ${position.failing} merge failed`,
      { timeout: 180_000 },
      async () => {
        await withRepo(async ({ root, worktreeBase }) => {
          vi.spyOn(process.stdout, "write").mockImplementation(() => true);
          vi.spyOn(process.stderr, "write").mockImplementation(() => true);
          const products = enableProductRepositories(root, undefined, {
            branch_template: "feature/{topic}",
          });
          const productRoots = { app1: products.app1, app2: products.app2 };
          const failingRoot =
            position.failing === "project" ? root : productRoots[position.failing];
          const allowMerge = rejectMergeCommit(failingRoot);

          try {
            await runExec([
              "run",
              "--project",
              "test",
              "--register",
              "PJR-AB12",
              "--executor-by",
              "exec-1",
              "--reporter-by",
              "report-1",
              "--worktree",
              "--worktree-base",
              worktreeBase,
            ]);

            expect(process.exitCode).toBe(1);
            expect(
              readFileSync(join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md"), "utf8"),
            ).toContain("item_status: waiting");
            const worktreePath = execWorktreePath(root);
            expect(worktreePath).not.toBeNull();
            expect(integrateRepoStatuses(worktreePath ?? "")).toEqual(position.expectedStatuses);
            // PJR-69VP: 失敗後も、タスクの全リポジトリの worktree が残る。
            for (const repo of ["project", "app1", "app2"]) {
              expect(existsSync(join(worktreeBase, TASK_DIR_NAME, repo))).toBe(true);
            }
            expect(isAncestor(root, EXEC_BRANCH, "HEAD")).toBe(false);

            const mergedBefore = new Map<"app1" | "app2", string>();
            for (const repo of ["app1", "app2"] as const) {
              const merged = isAncestor(
                productRoots[repo],
                "feature/pipeline-test",
                products.targets[repo],
              );
              expect(merged).toBe(position.integratedBefore.includes(repo));
              if (merged) {
                mergedBefore.set(
                  repo,
                  git(productRoots[repo], "rev-parse", products.targets[repo]),
                );
              }
            }

            allowMerge();
            await runExec([
              "run",
              "--project",
              "test",
              "--register",
              "PJR-AB12",
              "--worktree",
              "--worktree-base",
              worktreeBase,
              "--resume",
            ]);

            expect(process.exitCode ?? 0).toBe(0);
            expect(execWorktreePath(root)).toBeNull();
            expect(
              readFileSync(join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md"), "utf8"),
            ).toContain("item_status: review");
            expect(integrateRepoStatuses(root)).toEqual({
              app1: "merged",
              app2: "merged",
              project: "merged",
            });
            for (const [repo, commit] of mergedBefore) {
              expect(git(productRoots[repo], "rev-parse", products.targets[repo])).toBe(commit);
            }
            // PJR-69VP: 再開後も Refs は修飾形で、result の trace には各プロダクトの merge commit が入る。
            const app1Merge = expectIntegratedProduct(products.app1, products.targets.app1, "app1");
            const app2Merge = expectIntegratedProduct(products.app2, products.targets.app2, "app2");
            expect(git(root, "log", "-1", "--format=%B")).toContain(`Refs: ${TRACE_KEY}`);
            const result = readRootResult(root);
            expect(result).toContain(`\`${app1Merge}\``);
            expect(result).toContain(`\`${app2Merge}\``);
            expect(existsSync(join(worktreeBase, TASK_DIR_NAME))).toBe(false);
          } finally {
            allowMerge();
            rmSync(products.app1, { recursive: true, force: true });
            rmSync(products.app2, { recursive: true, force: true });
          }
        });
      },
    );
  }

  it(
    "resumes cleanup without a second merge when removal fails after integration",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);
        const firstParentBefore = Number(
          git(root, "rev-list", "--first-parent", "--count", "HEAD"),
        );

        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-AB12",
          "--executor-by",
          "exec-1",
          "--reporter-by",
          "report-lock",
          "--worktree",
          "--worktree-base",
          worktreeBase,
        ]);

        expect(process.exitCode).toBe(1);
        expect(Number(git(root, "rev-list", "--first-parent", "--count", "HEAD"))).toBe(
          firstParentBefore + 1,
        );
        expect(
          readFileSync(join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md"), "utf8"),
        ).toContain("item_status: review");
        const worktreePath = execWorktreePath(root);
        expect(worktreePath).not.toBeNull();
        git(root, "worktree", "unlock", worktreePath ?? "");

        process.exitCode = undefined;
        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-AB12",
          "--worktree",
          "--worktree-base",
          worktreeBase,
          "--resume",
        ]);

        expect(process.exitCode ?? 0).toBe(0);
        expect(execWorktreePath(root)).toBeNull();
        expect(Number(git(root, "rev-list", "--first-parent", "--count", "HEAD"))).toBe(
          firstParentBefore + 1,
        );
        expect(git(root, "log", "-1", "--pretty=%s")).toBe(
          "exec(register PJR-AB12): pipeline test item",
        );
      });
    },
  );

  it.each([
    ["exec-codex-protected-write", false],
    ["exec-claude-protected-write", true],
  ] as const)(
    "blocks %s distinctly and resumes the executor after the handoff is applied",
    async (executor, productProtected) => {
      await withRepo(async ({ root, worktreeBase }) => {
        const products = productProtected ? enableProductRepositories(root) : undefined;
        try {
          vi.spyOn(process.stdout, "write").mockImplementation(() => true);
          const stderr: string[] = [];
          vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
            stderr.push(String(chunk));
            return true;
          });
          const firstParentBefore = Number(
            git(root, "rev-list", "--first-parent", "--count", "HEAD"),
          );

          await runExec([
            "run",
            "--project",
            "test",
            "--register",
            "PJR-AB12",
            "--executor-by",
            executor,
            "--reporter-by",
            "report-1",
            "--worktree",
            "--worktree-base",
            worktreeBase,
          ]);

          const ticket = readFileSync(
            join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md"),
            "utf8",
          );
          expect(ticket).toContain("item_status: waiting");
          expect(ticket).toContain("block_reason:");
          expect(ticket).not.toContain("conclusion:");
          expect(readFileSync(join(root, "package.json"), "utf8")).toContain(
            '"test:integration": "node -e \\"process.exit(0)\\""',
          );
          expect(existsSync(join(root, "parent-validation-ran"))).toBe(false);
          expect(stderr.join("")).toContain(
            productProtected
              ? "blocked: agent-config-write: protected configuration changes detected; paths=app1:package.json"
              : "blocked: agent-config-write: protected configuration changes detected; paths=package.json",
          );
          expect(process.exitCode).toBe(1);
          expect(Number(git(root, "rev-list", "--first-parent", "--count", "HEAD"))).toBe(
            firstParentBefore + 1,
          );
          expect(git(root, "log", "-1", "--pretty=%s")).toBe(
            "exec(register PJR-AB12): 実行が停止: pipeline test item",
          );

          const worktreePath = execWorktreePath(root);
          expect(worktreePath).not.toBeNull();
          const evidenceDir = join(
            worktreePath ?? "",
            EXECUTION_REL,
            "runs",
            "register",
            "PJR-AB12",
          );
          const blockedRunId = readdirSync(evidenceDir)[0];
          const blockedState = JSON.parse(
            readFileSync(join(evidenceDir, blockedRunId, "pipeline-state.json"), "utf8"),
          ) as { stages: { executor: { status: string } } };
          expect(blockedState.stages.executor.status).toBe("blocked");

          // 確認なしでは非対話実行を拒否し、統合先を変更しない。
          process.exitCode = undefined;
          await runExec(["handoff", "apply", "--project", "test", "--register", "PJR-AB12"]);
          expect(process.exitCode).toBe(1);
          const protectedRoot = products?.app1 ?? root;
          const protectedPackage = join(protectedRoot, "package.json");
          if (productProtected) expect(existsSync(protectedPackage)).toBe(false);
          else expect(readFileSync(protectedPackage, "utf8")).toBe(ORIGINAL_PACKAGE);

          // 人または orchestrator が申し送りの提案差分を確認して、統合先へ 1 コマンドで commit する。
          process.exitCode = undefined;
          await runExec([
            "handoff",
            "apply",
            "--project",
            "test",
            "--register",
            "PJR-AB12",
            "--yes",
          ]);
          expect(process.exitCode ?? 0).toBe(0);
          expect(readFileSync(protectedPackage, "utf8")).toContain(
            '"test:integration":"echo ran > parent-validation-ran"',
          );
          expect(git(protectedRoot, "log", "-1", "--pretty=%s")).toBe(
            "exec(handoff PJR-AB12): apply protected configuration",
          );
          expect(git(protectedRoot, "log", "-1", "--pretty=%B")).toContain("Refs: test:PJR-AB12");

          const beforeResume = Number(git(root, "rev-list", "--first-parent", "--count", "HEAD"));
          process.exitCode = undefined;
          await runExec([
            "run",
            "--project",
            "test",
            "--register",
            "PJR-AB12",
            "--worktree",
            "--worktree-base",
            worktreeBase,
            "--resume",
          ]);

          expect(process.exitCode ?? 0).toBe(0);
          expect(
            readFileSync(join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md"), "utf8"),
          ).toContain("item_status: review");
          expect(existsSync(join(root, "docs", "protection-applied"))).toBe(true);
          const result = readRootResult(root);
          const changedFiles = result.match(/## 2\. 変更ファイル\n\n([\s\S]*?)\n\n## 3\./u)?.[1];
          expect(changedFiles).toContain("`docs/protection-applied`");
          if (productProtected) {
            expect(changedFiles).toContain("`app1:src/feature.ts`");
            expect(changedFiles).toContain("`app2:src/feature.ts`");
          } else {
            expect(changedFiles).toBe("- `docs/protection-applied`: 文書を更新した。");
          }
          expect(execWorktreePath(root)).toBeNull();
          expect(Number(git(root, "rev-list", "--first-parent", "--count", "HEAD"))).toBe(
            beforeResume + 1,
          );
          expect(git(root, "log", "-1", "--pretty=%B")).toContain("Transition: start → review");
        } finally {
          if (products) {
            rmSync(products.app1, { recursive: true, force: true });
            rmSync(products.app2, { recursive: true, force: true });
          }
        }
      });
    },
    120_000,
  );

  it(
    "blocks a resumed target-less register executor that omits the first-attempt change lower bound and keeps it resumable",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);

        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-AB12",
          "--executor-by",
          "exec-rate-limit",
          "--reporter-by",
          "report-1",
          "--worktree",
          "--worktree-base",
          worktreeBase,
        ]);

        expect(process.exitCode).toBe(1);
        const worktreePath = execWorktreePath(root);
        expect(worktreePath).not.toBeNull();
        const evidenceDir = join(worktreePath ?? "", EXECUTION_REL, "runs", "register", "PJR-AB12");
        const firstRunId = readdirSync(evidenceDir)[0];
        const firstEvidence = JSON.parse(
          readFileSync(join(evidenceDir, firstRunId, "evidence.json"), "utf8"),
        ) as { attempt_changes?: Array<{ path: string }> };
        expect(firstEvidence.attempt_changes).toEqual([{ path: PARTIAL_ARTIFACT, status: "??" }]);

        process.exitCode = undefined;
        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-AB12",
          "--worktree",
          "--worktree-base",
          worktreeBase,
          "--resume",
        ]);

        expect(process.exitCode).toBe(1);
        expect(execWorktreePath(root)).not.toBeNull();
        const runIds = readdirSync(evidenceDir).sort();
        expect(runIds).toHaveLength(1);
        const resumedState = JSON.parse(
          readFileSync(join(evidenceDir, runIds[0], "pipeline-state.json"), "utf8"),
        ) as { stages: { executor: { status: string }; reporter: { status: string } } };
        expect(resumedState.stages.executor.status).toBe("blocked");
        expect(resumedState.stages.reporter.status).toBe("pending");
        const waitingTicket = readFileSync(
          join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md"),
          "utf8",
        );
        expect(waitingTicket).toContain("item_status: waiting");
        expect(waitingTicket).toContain(
          `resumed executor did not account for every plan target: ${PARTIAL_ARTIFACT}`,
        );
        const blockedEvidence = JSON.parse(
          readFileSync(join(evidenceDir, runIds[0], "evidence.json"), "utf8"),
        ) as { completion_status?: string; stage: { status: string } };
        expect(blockedEvidence.completion_status).toBe("incomplete");
        expect(blockedEvidence.stage.status).toBe("succeeded");

        // PJR-FGKB: the blocked run stays resumable from the executor stage.
        process.exitCode = undefined;
        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-AB12",
          "--worktree",
          "--worktree-base",
          worktreeBase,
          "--resume",
          "--resume-from",
          "executor",
        ]);
        expect(process.exitCode).toBe(1);
        expect(readdirSync(evidenceDir)).toEqual(runIds);
        const reblockedState = JSON.parse(
          readFileSync(join(evidenceDir, runIds[0], "pipeline-state.json"), "utf8"),
        ) as { stages: { executor: { status: string } } };
        expect(reblockedState.stages.executor.status).toBe("blocked");
      });
    },
  );

  it(
    "excludes a first-attempt change deleted before resume from the lower bound and records it in evidence",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);

        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-AB12",
          "--executor-by",
          "exec-rate-limit",
          "--reporter-by",
          "report-1",
          "--worktree",
          "--worktree-base",
          worktreeBase,
        ]);
        expect(process.exitCode).toBe(1);
        const worktreePath = execWorktreePath(root) ?? "";
        expect(worktreePath).not.toBe("");
        const evidenceDir = join(worktreePath, EXECUTION_REL, "runs", "register", "PJR-AB12");
        const [runId] = readdirSync(evidenceDir);

        // The stray output of the first attempt is removed before resume.
        rmSync(join(worktreePath, PARTIAL_ARTIFACT), { force: true });

        process.exitCode = undefined;
        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-AB12",
          "--executor-by",
          "exec-1",
          "--worktree",
          "--worktree-base",
          worktreeBase,
          "--resume",
          "--resume-from",
          "executor",
        ]);

        expect(process.exitCode ?? 0).toBe(0);
        expect(
          readFileSync(join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md"), "utf8"),
        ).toContain("item_status: review");
        expect(execWorktreePath(root)).toBeNull();
        const evidence = JSON.parse(
          readFileSync(
            join(root, EXECUTION_REL, "runs", "register", "PJR-AB12", runId, "evidence.json"),
            "utf8",
          ),
        ) as { excluded_coverage_targets?: Array<{ target: string; reason: string }> };
        expect(evidence.excluded_coverage_targets).toEqual([
          {
            target: PARTIAL_ARTIFACT,
            reason:
              "changed by an earlier attempt, but absent from the working tree and the cumulative diff at resume",
          },
        ]);
      });
    },
  );
});
