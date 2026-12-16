Playwright 1.66.0 の JSON レポーターの実物の出力（2026-12-16、オーケストレーターが使い捨ての場所で録った）。
絶対パスは /work/app に置き換え、整形だけを変えた。ブラウザーは使っていない。projects は desktop と mobile、retries は 1。

| ファイル                  | 流し方（どれも --reporter=json）                                               |
| ------------------------- | ------------------------------------------------------------------------------ |
| list.json                 | --list --forbid-only。skip・fixme・tag・annotation・入れ子・describe の外を含む |
| run.json                  | 実行した結果。合格・失敗・skip・fixme・2 回目で通るもの（flaky）を含む          |
| list-only-unchecked.json  | test.only のあるファイルを --forbid-only なしで --list。only の印が残らない     |
| list-only-forbidden.json  | 同じファイルを --list --forbid-only。errors に理由が出て suites は空            |
| list-broken.json          | 読み込みに失敗するファイルの --list。errors に理由が出る                        |
| list-shard.json           | --list --forbid-only --shard 1/2。config.shard に残る                           |
| list-grep.json            | --list --forbid-only --grep 控え。config.grep は空になり、config.argv にだけ残る |

list.json と run.json の元のテスト（tests/smoke/cash-sale.test.ts）:

    import { test, expect } from "@playwright/test";
    import { existsSync, writeFileSync } from "node:fs";
    test.describe("現金販売の会計", () => {
      test("会計を確定すると控えが 1 件残る", { tag: "@smoke" }, () => { expect(1).toBe(1); });
      test("要求の tag を annotation で書く", { annotation: { type: "req", description: "bac-checkout:BAC-01" } }, () => {});
      for (const amount of [100, 500]) test(`お釣りを計算する > ${amount} 円`, () => { expect(amount).toBeGreaterThan(0); });
      test.skip("飛ばす試験", () => {});
      test.fixme("直すまで流さない試験", () => {});
      test("必ず失敗する", () => { expect(1).toBe(2); });
      test("2 回目で通る", ({}, info) => { const f = info.project.name + ".flag"; if (!existsSync(f)) { writeFileSync(f, ""); throw new Error("1 回目"); } });
      test.describe("入れ子", () => { test("入れ子の中の試験", () => {}); });
    });
    test("describe の外の試験", () => {});
