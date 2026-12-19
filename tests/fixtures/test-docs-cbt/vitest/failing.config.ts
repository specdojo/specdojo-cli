import { defineConfig } from "vitest/config";

// 収集に失敗するファイルを 1 度に集める設定。どの失敗も一覧に出ることを確かめる。
const cases = "tests/fixtures/test-docs-cbt/vitest/cases";

export default defineConfig({
  test: {
    allowOnly: true,
    include: [
      `${cases}/receipt.case.ts`,
      `${cases}/broken.case.ts`,
      `${cases}/only.case.ts`,
      `${cases}/only-describe.case.ts`,
      `${cases}/only-in-skip.case.ts`,
    ],
  },
});
