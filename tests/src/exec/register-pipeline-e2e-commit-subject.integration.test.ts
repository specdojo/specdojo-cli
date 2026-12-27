import { readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  EXECUTION_REL,
  PRODUCT_BRANCH,
  TRACE_KEY,
  enableProductRepositories,
  expectIntegratedProduct,
  git,
  runExec,
  useRegisterPipelineE2eHooks,
  withRepo,
} from "./register-pipeline-e2e-fixture.js";

// PJR-5VSS: executor が報告した題名の案が、2 つのリポジトリの commit に別々に入ることと、
// 再開した executor が題名を報告しなくても、前の試行の案が残ることを確かめる。

useRegisterPipelineE2eHooks();

describe("exec run --register product commit subject (E2E)", () => {
  it(
    "keeps the reported subject over a resume and records the fallback of the other repository",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);
        const products = enableProductRepositories(root, "merge");
        const args = [
          "run",
          "--project",
          "test",
          "--register",
          "PJR-AB12",
          "--executor-by",
          "exec-commit-subject",
          "--reporter-by",
          "report-1",
          "--worktree",
          "--worktree-base",
          worktreeBase,
        ];
        try {
          await runExec(args);
          expect(process.exitCode).toBe(1);
          process.exitCode = undefined;
          await runExec([...args, "--resume"]);
          expect(process.exitCode ?? 0).toBe(0);

          const app1Merge = expectIntegratedProduct(products.app1, products.targets.app1, "app1");
          const app2Merge = expectIntegratedProduct(products.app2, products.targets.app2, "app2");
          expect(git(products.app1, "log", "-1", "--format=%B", `${app1Merge}^2`)).toBe(
            `feat: Export the repository name\n\nRefs: ${TRACE_KEY}`,
          );
          expect(git(products.app2, "log", "-1", "--format=%B", `${app2Merge}^2`)).toBe(
            `feat: pipeline test item\n\nRefs: ${TRACE_KEY}`,
          );
          expect(git(products.app1, "log", "-1", "--format=%s", app1Merge)).toBe(
            `Merge branch '${PRODUCT_BRANCH}' into ${products.targets.app1}`,
          );

          const runs = join(root, EXECUTION_REL, "runs", "register", "PJR-AB12");
          const printed = vi
            .mocked(process.stdout.write)
            .mock.calls.map(([text]) => String(text))
            .join("");
          expect(readdirSync(runs)).toHaveLength(1);
          expect(printed).toContain("app2: commit subject fallback: the reported subject has a");
          expect(printed).not.toContain("app1: commit subject fallback");
          const log = join(runs, readdirSync(runs)[0]!, "integrate.log");
          expect(readFileSync(log, "utf8")).toContain("subject fallback");
        } finally {
          rmSync(products.app1, { recursive: true, force: true });
          rmSync(products.app2, { recursive: true, force: true });
        }
      });
    },
  );
});
