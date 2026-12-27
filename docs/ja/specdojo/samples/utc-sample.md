---
specdojo:
  id: specdojo:utc-sample
  type: test
  status: deprecated
  rulebook: specdojo:utc-rulebook
  based_on:
    - specdojo:tsp-index-sample
    - specdojo:utc-index-sample
    - specdojo:bac-sample
---

# 単体テストカタログ: 会計確定（駄菓子屋きぬや 販売管理システム）

この sample は非推奨です。試験の型は、工程別の 13 種類から Contract-Based Testing の 5 種類の型へ組み直しました（0.18.0 から非推奨）。後継の完成例は [[specdojo:cbt-contracts-sample|契約一覧のサンプル]]・[[specdojo:cbt-test-code-sample|テストの実装の決まりのサンプル]] を参照してください。

## 1. 概要（sales-checkout）

[[specdojo:utc-index-sample|単体テストカタログ: 概要]] の対象の表の `utc-sales-checkout` の行から生成した。

| 項目               | 内容                                                                                                                  |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| 責務のまとまり     | 請求額・釣銭の計算、会計確定時の在庫引当、合計を表示する会計の部品                                                    |
| 根拠仕様           | [[specdojo:bac-sample\|現金販売の業務受入条件]]                                                                       |
| テストコードの場所 | `tests/unit/sales-checkout/`                                                                                          |
| 依存の扱い         | 商品・在庫リポジトリは Fake、記録サービスは Stub、`receipt-print` は Mock、取引番号は採番器を注入、部品の API は Mock |

## 2. 生成の前提

| 項目         | 内容                                                            |
| ------------ | --------------------------------------------------------------- |
| 生成元の版   | `main` のコミット `3f2a9c1`                                     |
| テストの実行 | 2026-06-10、`kinuya-ci-unit` の run                             |
| レポート     | `reports/unit/junit.xml`（JUnit XML）                           |
| 生成の手段   | rulebook の「生成の手順」による手作業（生成のコマンドは未実装） |

## 3. テストの一覧

| 観点                         | テスト名                                                                                     | 状態                                 | 結果      | テストコード                                        |
| ---------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------ | --------- | --------------------------------------------------- |
| 請求額計算と在庫引当の正しさ | 在庫5個で商品Aを2個・受領額60円で確定すると、請求額60円・取引番号 `T-0001` で在庫が3個になる | 有効                                 | `passed`  | `tests/unit/sales-checkout/checkout.test.ts`        |
| 請求額計算と在庫引当の正しさ | 在庫5個で商品Aを5個・受領額150円で確定すると、請求額150円で在庫が0個になり負にならない       | 有効                                 | `passed`  | `tests/unit/sales-checkout/checkout.test.ts`        |
| 在庫・受領額不足時の確定拒否 | 在庫5個で商品Aを6個確定すると、`out-of-stock` を返し在庫は5個のまま                          | 有効                                 | `passed`  | `tests/unit/sales-checkout/checkout.test.ts`        |
| 在庫・受領額不足時の確定拒否 | 請求額60円に受領額50円で確定すると、`insufficient-payment` を返し在庫は5個のまま             | 有効                                 | `passed`  | `tests/unit/sales-checkout/checkout.test.ts`        |
| 確定時の印刷要求の契約       | 商品Aを2個で確定すると、取引番号 `T-0001`・請求額60円の印刷要求を1回だけ送る                 | 有効                                 | `passed`  | `tests/unit/sales-checkout/print-request.test.ts`   |
| 確定時の印刷要求の契約       | 在庫不足で確定しなかった会計では、印刷要求を送らない                                         | 有効                                 | `passed`  | `tests/unit/sales-checkout/print-request.test.ts`   |
| 会計の部品の表示             | 商品Aを2個入れると、合計に `60円` を表示する                                                 | 有効                                 | `passed`  | `tests/unit/sales-checkout/checkout-panel.test.tsx` |
| 会計の部品の表示             | 在庫不足の応答を受けると、確定ボタンを無効にして在庫不足を表示する                           | 有効                                 | `passed`  | `tests/unit/sales-checkout/checkout-panel.test.tsx` |
| 会計の部品の表示             | 確定に成功すると、レシート画面への遷移を1回要求する                                          | `todo`（遷移先の画面の仕様が未確定） | `skipped` | `tests/unit/sales-checkout/checkout-panel.test.tsx` |

## 4. 実行結果のサマリ

| 区分                       | `passed` | `failed` | `skipped` | `未実行` | `未実施` | 合計 |
| -------------------------- | -------- | -------- | --------- | -------- | -------- | ---- |
| 自動化したテスト           | 8        | 0        | 1         | 0        | -        | 9    |
| 自動化しないテストのケース | 0        | 0        | -         | -        | 0        | 0    |

検査で見つけたテストは次のとおり。

- `skip`・`todo`: 「確定に成功すると、レシート画面への遷移を1回要求する」（`todo`。遷移先の画面の仕様が決まったら実装する）。
- `failed`・`未実行`・観点のないテスト・`未実施`: なし。

## 5. 自動化しないテストのケース

なし（[[specdojo:utc-index-sample|単体テストカタログ: 概要]] の「テストコードの共通規則」により、初期リリースの単体テストはすべて自動化する）。
