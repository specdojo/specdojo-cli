import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";
import { TEST_GIT_ENVIRONMENT, TEST_GIT_SETUP_FILE } from "./tests/helpers/git-environment.js";

// packages/docs-site の依存（@vue/compiler-dom・@mermaid-js/mermaid-cli）を読み込むテスト。
// Windows の CI（onboarding の windows-git-bash）は docs-site の依存を入れないため、入っていない
// Windows では外す。Linux では従来どおり流し、依存が無ければ失敗させる（PJR-03EC）。
const DOCS_SITE_DEPENDENT_TESTS = [
  "tests/packages/docs-lint/active-content.test.ts",
  "tests/packages/docs-lint/markdownlint-rule-no-unbalanced-html-tags.test.ts",
  "tests/packages/docs-site/chat.test.ts",
  "tests/packages/docs-site/gen-mermaid-svg.test.ts",
  "tests/tools/lint-mermaid.test.ts",
];
const isDocsSiteMissingOnWindows =
  process.platform === "win32" &&
  !existsSync(new URL("./packages/docs-site/node_modules", import.meta.url));

export default defineConfig({
  test: {
    ...(process.env.SPECDOJO_PARENT_VALIDATION_METRICS === "1"
      ? { reporters: ["default", "./tests/helpers/parent-validation-reporter.ts"] }
      : {}),
    environment: "node",
    env: TEST_GIT_ENVIRONMENT,
    setupFiles: [TEST_GIT_SETUP_FILE],
    include: ["tests/**/*.test.ts"],
    // 実 agent を呼ぶテスト（*.agent.test.ts）は npm run test:agent で任意に流す（PJR-FNB7）。
    exclude: [
      "tests/**/*.integration.test.ts",
      "tests/**/*.agent.test.ts",
      ...(isDocsSiteMissingOnWindows ? DOCS_SITE_DEPENDENT_TESTS : []),
    ],
    // Docker Desktop 上でCPU数相当のforkを同時生成し、ホストを圧迫しないよう上限を固定する。
    maxWorkers: 2,
    // agent を並べて流す run の親の検証では負荷が高く、既定の 5 秒で時間切れになる。15 秒に延ばす（PJR-T01P で根本を直すまでのつなぎ）。
    testTimeout: 15000,
  },
});
