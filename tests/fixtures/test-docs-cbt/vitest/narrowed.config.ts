import { defineConfig } from "vitest/config";

// 名前の絞り込みを設定に書いた例。
export default defineConfig({
  test: {
    include: ["tests/fixtures/test-docs-cbt/vitest/cases/cash-sale.case.ts"],
    testNamePattern: "控え",
  },
});
