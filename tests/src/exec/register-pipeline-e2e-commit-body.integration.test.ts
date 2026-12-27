import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { formatProductCommitBody } from "../../../src/exec/register-product-message.js";
import {
  COMMIT_BODY_PROMPT_RECORD,
  PRODUCT_BRANCH,
  REPORTED_COMMIT_BODIES,
  TRACE_KEY,
  enableProductRepositories,
  expectIntegratedProduct,
  git,
  runExec,
  useRegisterPipelineE2eHooks,
  withRepo,
} from "./register-pipeline-e2e-fixture.js";

// PJR-3KWM: `repos[].commit_body` を false にしていないリポジトリでは、executor の報告の本文が
// 1 行目と Refs の間に入る（PJR-7VTQ で既定が true）。本文を書く・書かない（false）・executor が
// 書かなかった、の 3 つの場合と、統合の 3 つの形を確かめる。

useRegisterPipelineE2eHooks();

describe("exec run --register product commit body (E2E)", () => {
  it.each([
    { strategy: "merge", enabled: true, executor: "exec-commit-body", expectBody: true },
    { strategy: "ff", enabled: true, executor: "exec-commit-body", expectBody: true },
    { strategy: "branch-only", enabled: true, executor: "exec-commit-body", expectBody: true },
    { strategy: "merge", enabled: true, executor: "exec-multi-repo", expectBody: false },
    { strategy: "merge", enabled: false, executor: "exec-commit-body", expectBody: false },
  ] as const)(
    "commits app1 with options %j",
    { timeout: 120_000 },
    async ({ strategy, enabled, executor, expectBody }) => {
      await withRepo(async ({ root, worktreeBase }) => {
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);
        const products = enableProductRepositories(root, strategy, {
          commit_subject_template: "{type}: {title}",
          commit_types: { todo: "fix" },
          ...(enabled
            ? { commit_body_instructions: "Write the body in English." }
            : { commit_body: false }),
        });

        try {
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
          expect(process.exitCode ?? 0).toBe(0);

          if (executor === "exec-commit-body") {
            // 本文の指示は既定で出る（app2 は設定なし）。足した決まりは、設定したリポジトリにだけ出る。
            expect(JSON.parse(readFileSync(join(root, COMMIT_BODY_PROMPT_RECORD), "utf8"))).toEqual(
              { section: true, instructions: enabled, app2: false },
            );
          }

          const app1Tip =
            strategy === "branch-only"
              ? PRODUCT_BRANCH
              : strategy === "ff"
                ? git(products.app1, "rev-parse", products.targets.app1)
                : `${expectIntegratedProduct(products.app1, products.targets.app1, "app1")}^2`;
          const body = formatProductCommitBody(REPORTED_COMMIT_BODIES.app1);
          const message = git(products.app1, "log", "-1", "--format=%B", app1Tip);
          expect(message).toBe(
            expectBody
              ? `fix: pipeline test item\n\n${body}\n\nRefs: ${TRACE_KEY}`
              : `fix: pipeline test item\n\nRefs: ${TRACE_KEY}`,
          );
          // Refs は最後に 1 行だけ、本文の行は commitlint の長さに収まる。
          expect(message.match(/^Refs:/gmu)).toHaveLength(1);
          for (const line of message.split("\n")) expect(line.length).toBeLessThanOrEqual(100);
          if (expectBody) expect(body).not.toContain("Refs:");

          // app2 は何も設定していない。既定の題になり、報告に本文があれば既定で入る。
          const app2Merge = expectIntegratedProduct(products.app2, products.targets.app2, "app2");
          expect(git(products.app2, "log", "-1", "--format=%B", `${app2Merge}^2`)).toBe(
            executor === "exec-commit-body"
              ? `feat: pipeline test item\n\n${REPORTED_COMMIT_BODIES.app2}\n\nRefs: ${TRACE_KEY}`
              : `feat: pipeline test item\n\nRefs: ${TRACE_KEY}`,
          );
          // merge commit には本文を入れない。
          if (strategy === "merge") {
            const app1Merge = git(products.app1, "rev-parse", products.targets.app1);
            expect(git(products.app1, "log", "-1", "--format=%B", app1Merge)).toBe(
              `Merge branch '${PRODUCT_BRANCH}' into ${products.targets.app1}\n\nRefs: ${TRACE_KEY}`,
            );
          }
        } finally {
          rmSync(products.app1, { recursive: true, force: true });
          rmSync(products.app2, { recursive: true, force: true });
        }
      });
    },
  );
});
