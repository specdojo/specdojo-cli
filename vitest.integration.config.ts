import { defineConfig } from "vitest/config";
import { TEST_GIT_ENVIRONMENT, TEST_GIT_SETUP_FILE } from "./tests/helpers/git-environment.js";

export default defineConfig({
  test: {
    ...(process.env.SPECDOJO_PARENT_VALIDATION_METRICS === "1"
      ? { reporters: ["default", "./tests/helpers/parent-validation-reporter.ts"] }
      : {}),
    environment: "node",
    env: TEST_GIT_ENVIRONMENT,
    setupFiles: [TEST_GIT_SETUP_FILE],
    include: ["tests/**/*.integration.test.ts"],
    // 1 件で Git を 100〜200 回続けて起動するテストがあり、CPU が混むと起動ごとの待ちが積み重なる。
    // 単独で 1〜2 秒のテストが、2026-12-28 の親の検証では最長 50 秒かかった。その約 2 倍を上限にする。
    // 延ばす前に起動の回数を見る（GIT_TRACE2_EVENT にディレクトリを渡すと、1 起動が 1 ファイルになる）。
    testTimeout: 90000,
  },
});
