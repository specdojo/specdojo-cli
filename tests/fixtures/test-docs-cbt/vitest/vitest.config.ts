import { defineConfig } from "vitest/config";

// `test-docs collect --tool vitest` が、cli の開発用の vitest で実物を集めるための設定。
// ファイル名を *.case.ts にし、cli 自身のテスト（*.test.ts）に混ぜない。
// `allowOnly` は、collect が設定より優先して切ることを確かめるために入れている。
const cases = "tests/fixtures/test-docs-cbt/vitest/cases";

export default defineConfig({
  test: {
    allowOnly: true,
    retry: 1,
    projects: [
      {
        extends: true,
        test: {
          name: "scenario",
          include: [`${cases}/cash-sale.case.ts`],
          tags: [{ name: "@req:bac-checkout:BAC-01" }, { name: "slow", retry: 2 }],
        },
      },
      { extends: true, test: { name: "contract", include: [`${cases}/receipt.case.ts`] } },
    ],
  },
});
