import {
  existsSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { readSpecdojoFields } from "../../../src/register/item.js";
import {
  runExec,
  git,
  REGISTER_REL,
  MULTI_REPO_ARTIFACT,
  AGENT_CWD_RECORD,
  AGY_NO_OUTPUT_STDERR,
  TRACE_KEY,
  TASK_DIR_NAME,
  EXEC_BRANCH,
  PRODUCT_BRANCH,
  enableProductRepositories,
  integrateRepoStatuses,
  readRootResult,
  readIntegrateState,
  expectIntegratedProduct,
  withRepo,
  execWorktreePath,
  useRegisterPipelineE2eHooks,
} from "./register-pipeline-e2e-fixture.js";

// PJR-TNDH: `exec run --register` の E2E 検証の続き（複数リポジトリの統合と、変更の無いプロダクト）。
// PJR-N4R1: 1 ファイルでは直列に約 140 秒かかるため 4 ファイルに分け、vitest の worker で並べて流す。

useRegisterPipelineE2eHooks();

describe("exec run --register executor/reporter pipeline (E2E)", () => {
  // PJR-69VP: プロジェクトリポジトリ 1 つとプロダクトリポジトリ 2 つ（app2 は integration_branch を
  // 宣言）で、1 つの項目が 3 つのリポジトリを変更する run が、worktree の作成から統合・trace の
  // 記録・撤去まで通ることを確かめる。
  it.each([
    { strategy: undefined, templates: false },
    { strategy: "branch-only", templates: false },
    { strategy: undefined, templates: true },
    { strategy: "branch-only", templates: true },
    { strategy: "merge", templates: true, branchTemplate: "feature/{topic}" },
    { strategy: "branch-only", templates: true, branchTemplate: "{type}/{topic}" },
    { strategy: "ff", templates: true, branchTemplate: "feature/{topic}" },
    { strategy: "ff", templates: false, branchOverride: "feature/explicit" },
  ] as Array<{
    strategy?: "merge" | "branch-only" | "ff";
    templates: boolean;
    branchTemplate?: string;
    branchOverride?: string;
  }>)(
    "changes three repositories with app1 options %j and records the qualified Refs and the trace",
    { timeout: 120_000 },
    async ({ strategy, templates, branchTemplate, branchOverride }) => {
      await withRepo(async ({ root, worktreeBase }) => {
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);
        const products = enableProductRepositories(root, strategy, {
          ...(branchTemplate ? { branch_template: branchTemplate } : {}),
          ...(templates
            ? {
                commit_subject_template: "{type}({scope}): {title}",
                merge_message_template: "Merge branch '{branch}' into {target}\n\nTopic: {topic}",
                commit_types: { todo: "fix" },
              }
            : {}),
        });
        const app1Branch =
          branchOverride ??
          branchTemplate?.replace("{topic}", "pipeline-test").replace("{type}", "fix") ??
          PRODUCT_BRANCH;
        const app1Before = git(products.app1, "rev-parse", products.targets.app1);

        try {
          await runExec([
            "run",
            "--project",
            "test",
            "--register",
            "PJR-AB12",
            "--executor-by",
            "exec-multi-repo",
            "--reporter-by",
            "report-1",
            "--worktree",
            "--worktree-base",
            worktreeBase,
            ...(branchOverride ? ["--branch", `app1=${branchOverride}`] : []),
          ]);

          expect(process.exitCode ?? 0).toBe(0);
          expect(
            readFileSync(join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md"), "utf8"),
          ).toContain("item_status: review");

          // agent の cwd は <worktree_base>/<task>/project/。プロダクトは同じタスクの隣に置かれる。
          expect(readFileSync(join(root, AGENT_CWD_RECORD), "utf8")).toBe(
            `${join(realpathSync(worktreeBase), TASK_DIR_NAME, "project")}\n`,
          );
          expect(readFileSync(join(root, MULTI_REPO_ARTIFACT), "utf8")).toBe(
            "# project artifact\n",
          );

          let app1Merge: string | null = null;
          if (strategy === "branch-only") {
            expect(git(products.app1, "rev-parse", products.targets.app1)).toBe(app1Before);
            expect(git(products.app1, "branch", "--list", app1Branch)).toContain(app1Branch);
            expect(git(products.app1, "show", `${app1Branch}:src/feature.ts`)).toContain("app1");
            expect(git(products.app1, "log", "-1", "--format=%B", app1Branch)).toContain(
              `Refs: ${TRACE_KEY}`,
            );
          } else if (strategy === "ff") {
            app1Merge = git(products.app1, "rev-parse", products.targets.app1);
            expect(git(products.app1, "show", `${app1Merge}:src/feature.ts`)).toContain("app1");
            expect(
              git(products.app1, "rev-list", "--parents", "-n", "1", app1Merge).split(" "),
            ).toHaveLength(2);
          } else {
            app1Merge = expectIntegratedProduct(products.app1, products.targets.app1, "app1");
          }
          const app2Merge = expectIntegratedProduct(products.app2, products.targets.app2, "app2");

          const app1Tip = app1Merge
            ? strategy === "ff"
              ? app1Merge
              : `${app1Merge}^2`
            : app1Branch;
          // PJR-7VTQ: 設定が無いときは Conventional Commits の題と、git の標準の merge の題になる。
          const defaultCommit = `feat: pipeline test item\n\nRefs: ${TRACE_KEY}`;
          expect(git(products.app1, "log", "-1", "--format=%B", app1Tip)).toBe(
            templates ? `fix: pipeline test item\n\nRefs: ${TRACE_KEY}` : defaultCommit,
          );
          if (app1Merge && strategy !== "ff") {
            expect(git(products.app1, "log", "-1", "--format=%B", app1Merge)).toBe(
              templates
                ? `Merge branch '${app1Branch}' into ${products.targets.app1}\n\nTopic: pipeline-test\n\nRefs: ${TRACE_KEY}`
                : `Merge branch '${app1Branch}' into ${products.targets.app1}\n\nRefs: ${TRACE_KEY}`,
            );
          }
          // Per-repository settings must not affect app2 or project bookkeeping.
          expect(git(products.app2, "log", "-1", "--format=%B", app2Merge)).toBe(
            `Merge branch '${PRODUCT_BRANCH}' into ${products.targets.app2}\n\nRefs: ${TRACE_KEY}`,
          );
          expect(git(products.app2, "log", "-1", "--format=%B", `${app2Merge}^2`)).toBe(
            defaultCommit,
          );

          // プロジェクト側は統合の commit 1 件（親は 1 つ、PJR-797D）で、修飾した Refs を持つ（PJR-30SW）。
          const projectMessage = git(root, "log", "-1", "--format=%B");
          expect(projectMessage.split("\n")[0]).toBe("exec(register PJR-AB12): pipeline test item");
          expect(projectMessage).toContain("Transition: start → review");
          expect(projectMessage).toContain(`Refs: ${TRACE_KEY}`);
          expect(projectMessage).not.toMatch(/^Refs: PJR-AB12$/m);
          expect(git(root, "rev-list", "--parents", "-n", "1", "HEAD").split(" ")).toHaveLength(2);

          // result にはプロダクトの統合先の commit snapshot が記録される。
          const result = readRootResult(root);
          expect(result).toContain("status: complete");
          expect(result).toMatch(/^## \d+\. トレーサビリティ$/m);
          if (app1Merge) expect(result).toContain(`\`${app1Merge}\``);
          else {
            expect(result).toContain(`\`${app1Branch}\``);
            expect(result).toContain(`\`${TRACE_KEY}\``);
            expect(result).toContain("not applicable (not integrated)");
            expect(result).toContain("`branch-only` の行は未統合です");
          }
          expect(result).toContain(`\`${app2Merge}\``);
          expect(result).toContain(`\`${products.targets.app2}\``);

          const integrate = readIntegrateState(root);
          expect(integrate.status).toBe("succeeded");
          expect(integrateRepoStatuses(root)).toEqual({
            app1: strategy === "branch-only" ? "branch-only" : "merged",
            app2: "merged",
            project: "merged",
          });

          // 全 worktree と project branch は撤去され、branch-only の product branch は残る。
          expect(existsSync(join(worktreeBase, TASK_DIR_NAME))).toBe(false);
          expect(execWorktreePath(root)).toBeNull();
          expect(git(root, "branch", "--list", EXEC_BRANCH)).toBe("");
          expect(git(products.app2, "branch", "--list", PRODUCT_BRANCH)).toBe("");
          if (strategy !== "branch-only")
            expect(git(products.app1, "branch", "--list", app1Branch)).toBe("");
        } finally {
          rmSync(products.app1, { recursive: true, force: true });
          rmSync(products.app2, { recursive: true, force: true });
        }
      });
    },
  );

  // PJR-QQRH: executor が complete と報告しても、プロダクトを対象にする項目でプロダクトに変更が
  // 無い場合と、出力にツールの権限による拒否がある場合は review に進めず waiting にする。
  // プロダクトを対象にしない項目は、プロダクトに変更が無くても従来どおり review に進む。
  const falseSuccessCases: Array<{
    name: string;
    executor: "exec-no-product" | "exec-denied" | "exec-silent";
    targetsProduct: boolean;
    expectedStatus: "waiting" | "review";
    expectedReason?: RegExp;
  }> = [
    {
      name: "waits when a product-targeting item leaves the product unchanged",
      executor: "exec-no-product",
      targetsProduct: true,
      expectedStatus: "waiting",
      expectedReason: /no product changes in app1/u,
    },
    {
      name: "waits when the executor output shows a tool permission denial",
      executor: "exec-denied",
      targetsProduct: false,
      expectedStatus: "waiting",
      expectedReason: /tool permission denial/u,
    },
    // PJR-B0TV: 変更も最後のメッセージも無い終了コード 0 は、何もしなかった実行として waiting にする。
    {
      name: "waits when the executor exits 0 without changes or output",
      executor: "exec-silent",
      targetsProduct: false,
      expectedStatus: "waiting",
      expectedReason: /executor produced no changes and no output/u,
    },
    {
      name: "reaches review when an item that does not target a product leaves it unchanged",
      executor: "exec-no-product",
      targetsProduct: false,
      expectedStatus: "review",
    },
  ];

  for (const testCase of falseSuccessCases) {
    it(testCase.name, { timeout: 120_000 }, async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        const output: string[] = [];
        vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
          output.push(String(chunk));
          return true;
        });
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);
        const products = enableProductRepositories(root);
        const ticketPath = join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md");
        if (testCase.targetsProduct) {
          writeFileSync(
            ticketPath,
            readFileSync(ticketPath, "utf8").replace(
              "## 2. 完了条件",
              "## 2. 入力\n\n- `app1:src/feature.ts` の不具合を直す\n\n## 3. 完了条件",
            ),
            "utf8",
          );
          git(root, "add", "--", ticketPath);
          git(root, "commit", "--quiet", "-m", "target app1");
        }
        const app1Before = git(products.app1, "rev-parse", products.targets.app1);

        try {
          await runExec([
            "run",
            "--project",
            "test",
            "--register",
            "PJR-AB12",
            "--executor-by",
            testCase.executor,
            "--reporter-by",
            "report-1",
            "--worktree",
            "--worktree-base",
            worktreeBase,
          ]);

          const ticket = readFileSync(ticketPath, "utf8");
          expect(ticket).toContain(`item_status: ${testCase.expectedStatus}`);
          expect(git(products.app1, "rev-parse", products.targets.app1)).toBe(app1Before);
          if (testCase.expectedStatus === "review") {
            expect(process.exitCode ?? 0).toBe(0);
            expect(ticket).not.toContain("block_reason:");
            return;
          }
          expect(process.exitCode).toBe(1);
          expect(readSpecdojoFields(ticket).block_reason).toMatch(testCase.expectedReason!);
          const keptWorktree = execWorktreePath(root);
          expect(keptWorktree).not.toBeNull();
          if (testCase.executor === "exec-silent") {
            // 終了コード 0 でも executor の stderr を実行の記録と理由に残す。
            const executorLogs = readdirSync(keptWorktree!, { recursive: true, encoding: "utf8" })
              .filter((path) => path.endsWith("executor.log"))
              .map((path) => readFileSync(join(keptWorktree!, path), "utf8"));
            expect(executorLogs).toHaveLength(1);
            expect(executorLogs[0]).toContain(AGY_NO_OUTPUT_STDERR);
            expect(readSpecdojoFields(ticket).block_reason).toMatch(/^executor produced no/u);
          }
          expect(output.join("")).toMatch(
            new RegExp(
              `Register run summary:[\\s\\S]*PJR-AB12[^\\n]*reason=[^\\n]*${testCase.expectedReason!.source}`,
              "u",
            ),
          );

          output.length = 0;
          await runExec(["status", "--project", "test"]);
          const status = output.join("");
          if (testCase.executor === "exec-no-product") {
            expect(status).toContain("warnings (no product changes):");
            expect(status).toMatch(/PJR-AB12 \(register, waiting\): no product changes in app1/u);
          } else {
            expect(status).not.toContain("warnings (no product changes):");
          }
        } finally {
          rmSync(products.app1, { recursive: true, force: true });
          rmSync(products.app2, { recursive: true, force: true });
        }
      });
    });
  }

  // PJR-69VP: repos を宣言しない構成（同一リポジトリ構成を含む）の回帰。worktree は
  // <worktree_base>/<task>/ 直下に置かれ、Refs は修飾形、result は trace の章を持たず、
  // pipeline state はリポジトリ別の統合状態を持たない。
  it(
    "keeps the single-repository layout and result when no repos are declared",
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
          "exec-multi-repo",
          "--reporter-by",
          "report-1",
          "--worktree",
          "--worktree-base",
          worktreeBase,
        ]);

        expect(process.exitCode ?? 0).toBe(0);
        expect(
          readFileSync(join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md"), "utf8"),
        ).toContain("item_status: review");
        expect(readFileSync(join(root, AGENT_CWD_RECORD), "utf8")).toBe(
          `${join(realpathSync(worktreeBase), TASK_DIR_NAME)}\n`,
        );
        expect(readFileSync(join(root, MULTI_REPO_ARTIFACT), "utf8")).toBe("# project artifact\n");
        const projectMessage = git(root, "log", "-1", "--format=%B");
        expect(projectMessage).toContain("Transition: start → review");
        expect(projectMessage).toContain(`Refs: ${TRACE_KEY}`);
        expect(readRootResult(root)).not.toContain("トレーサビリティ");
        const integrate = readIntegrateState(root);
        expect(integrate.status).toBe("succeeded");
        expect(integrate.repos).toBeUndefined();
        expect(existsSync(join(worktreeBase, TASK_DIR_NAME))).toBe(false);
        expect(git(root, "branch", "--list", EXEC_BRANCH)).toBe("");
      });
    },
  );
});
