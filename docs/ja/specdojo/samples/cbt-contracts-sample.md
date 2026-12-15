---
specdojo:
  id: specdojo:cbt-contracts-sample
  type: test
  status: draft
  rulebook: specdojo:cbt-contracts-rulebook
  based_on:
    - specdojo:cbt-policy-sample
    - specdojo:bac-sample
    - specdojo:sac-sample
    - specdojo:clis-sample
    - specdojo:ifx-api-sample
    - specdojo:ifx-cmd-sample
---

# 駄菓子屋きぬや 販売管理 CLI 契約一覧

## 1. 概要

[[specdojo:clis-sample|販売管理 CLI]] の自分の契約と、本部 API・`receipt-print` の相手の契約を、[[specdojo:cbt-policy-sample|販売管理 CLI テスト方針]] の契約の分け方と段に沿って並べる。テストコードはリポジトリの `tests/`、人が行うテストの記録は `records/manual-tests/` に置く。

## 2. 契約一覧

次の各節は、相手・接点ごとに、契約の正本の箇所と確かめることの要約、それを確かめる段とテストの置き場を示す。同じ接点の自分の契約と相手の契約は同じ節に並ぶ。

### 2.1. CLI の入出力

| 契約             | 自分か相手か | 階層 | 正本                                                     | 確かめること                                             | 段                 | テストの置き場                  |
| ---------------- | ------------ | ---- | -------------------------------------------------------- | -------------------------------------------------------- | ------------------ | ------------------------------- |
| CLI の終了コード | 自分         | 構文 | [[specdojo:clis-sample\|CLI 仕様]]「終了時の判断」       | 止まった事象ごとの終了コードが、仕様の区分と一致する     | 自分の契約のテスト | `tests/integration/exit-codes/` |
| コマンドの引数   | 自分         | 構文 | [[specdojo:clis-sample\|CLI 仕様]]「操作とコマンド参照」 | 各コマンドの引数が `kinuya-cli-reference` の定義に合う   | 自分の契約のテスト | `tests/unit/cli-arguments/`     |
| 販売実績の控え   | 自分         | 構文 | [[specdojo:clis-sample\|CLI 仕様]]「出力情報」           | 会計確定で作る控えが `kinuya-sales-record-schema` に合う | 自分の契約のテスト | `tests/unit/sales-record/`      |

### 2.2. 本部 API（売上登録・商品マスタ）

| 契約                         | 自分か相手か | 階層     | 正本                                                                   | 確かめること                                                                                  | 段                 | テストの置き場                         |
| ---------------------------- | ------------ | -------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------ | -------------------------------------- |
| 本部の受付の確認             | 自分         | 振る舞い | [[specdojo:ifx-api-sample\|売上登録 API]] `createSale` の `201`・`409` | 201・409 を受けた会計だけを確定と通知する                                                     | 自分の契約のテスト | `tests/integration/sale-registration/` |
| 結果不明の保持               | 自分         | 振る舞い | [[specdojo:ifx-api-sample\|売上登録 API]] `createSale` の `500`        | 500 と応答の欠落を受けた会計を結果不明として保持する                                          | 自分の契約のテスト | `tests/integration/sale-registration/` |
| 利用制限のときの再送         | 自分         | 同期     | [[specdojo:ifx-api-sample\|売上登録 API]] `createSale` の `429`        | 429 の後の再送が、`Retry-After` の秒数の経過後に店番の操作で同じ取引 ID を送る 1 件だけになる | 自分の契約のテスト | `tests/integration/sale-registration/` |
| 結果不明の再送               | 自分         | 同期     | [[specdojo:ifx-api-sample\|売上登録 API]] `createSale` の `500`        | 結果不明の会計を自動で送り直さない                                                            | 自分の契約のテスト | `tests/integration/sale-registration/` |
| 売上登録の要求・応答         | 相手         | 構文     | [[specdojo:ifx-api-sample\|売上登録 API]] `createSale`                 | 要求と各応答コードの応答が、仕様の schema に合う                                              | 相手の契約のテスト | `tests/contract/hq-sales/`             |
| 商品マスタの取得の要求・応答 | 相手         | 構文     | `ifx-api-kinuya-products.yaml`（箇所は _UNDECIDED_）                   | 要求と応答が、仕様の schema に合う                                                            | 相手の契約のテスト | `tests/contract/hq-products/`          |
| 同じ取引 ID の再送           | 相手         | 振る舞い | [[specdojo:ifx-api-sample\|売上登録 API]] `createSale` の `409`        | 登録済みの取引 ID を送ると、登録せずに 409 で既存の `sale_id` を返す                          | 相手の契約のテスト | `tests/contract/hq-sales/`             |
| 未登録の商品コード           | 相手         | 振る舞い | [[specdojo:ifx-api-sample\|売上登録 API]] `createSale` の `400`        | 未登録の商品コードを送ると、400 と理由 `UNKNOWN_PRODUCT` を返す                               | 相手の契約のテスト | `tests/contract/hq-sales/`             |
| 利用制限の応え方             | 相手         | 同期     | [[specdojo:ifx-api-sample\|売上登録 API]] `createSale` の `429`        | 利用制限のときは未受付のまま、429 と `Retry-After` の秒数を返す                               | 相手の契約のテスト | `tests/contract/hq-sales/`             |

### 2.3. 印刷コマンド `receipt-print`

| 契約                       | 自分か相手か | 階層     | 正本                                                                               | 確かめること                                                                     | 段                 | テストの置き場                                    |
| -------------------------- | ------------ | -------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------ | ------------------------------------------------- |
| 印字未完了のときの会計     | 自分         | 振る舞い | [[specdojo:clis-sample\|CLI 仕様]]「代表的な表示と利用者の次の手」の「印字未完了」 | 印字が失敗・結果不明でも会計を確定済みのまま残し、売上を再送しない               | 自分の契約のテスト | `tests/integration/receipt-warning/`              |
| 印刷を頼む時点             | 自分         | 同期     | [[specdojo:ifx-cmd-sample\|印刷コマンド連携仕様]] `command.purpose`                | `receipt-print` を起動するのは会計確定の後だけになる                             | 自分の契約のテスト | `tests/integration/receipt-request/`              |
| 印刷の上限時間を超えたとき | 自分         | 同期     | [[specdojo:ifx-cmd-sample\|印刷コマンド連携仕様]] `error_handling.timeout_action`  | 上限を超えた印刷の子プロセスと子孫を終了し、自動で再試行せずに印字結果不明とする | 自分の契約のテスト | `tests/integration/receipt-timeout/`              |
| `receipt-print` の版       | 相手         | 構文     | [[specdojo:ifx-cmd-sample\|印刷コマンド連携仕様]] `command.version_constraint`     | 配置する版が制約の範囲に入る                                                     | 契約の整合         | `tests/consistency/receipt-print/`                |
| 印刷の引数の渡し方         | 相手         | 構文     | [[specdojo:ifx-cmd-sample\|印刷コマンド連携仕様]] `files.inputs`                   | 入力ファイルの渡し方が仕様の定めに合う                                           | 相手の契約のテスト | `tests/contract/receipt-print/`                   |
| 印刷の結果 JSON            | 相手         | 構文     | [[specdojo:ifx-cmd-sample\|印刷コマンド連携仕様]] `streams.stdout`                 | 結果 JSON が `receipt-print-reference` の「結果」の構造に合う                    | 相手の契約のテスト | `tests/contract/receipt-print/`                   |
| 印字完了の報告             | 相手         | 振る舞い | [[specdojo:ifx-cmd-sample\|印刷コマンド連携仕様]] `exit_codes` の `0`              | exit 0 の結果 JSON が、対象の取引の印字完了を示す                                | 相手の契約のテスト | `tests/contract/receipt-print/`                   |
| 用紙切れの報告             | 相手         | 振る舞い | [[specdojo:ifx-cmd-sample\|印刷コマンド連携仕様]] `exit_codes` の `1`              | 送信開始後の用紙切れで終了コード 1 を返し、印字完了を報告しない                  | 相手の契約のテスト | `records/manual-tests/receipt-print-paper-out.md` |
| 印刷の同時起動             | 相手         | 同期     | [[specdojo:ifx-cmd-sample\|印刷コマンド連携仕様]] `execution.max_parallel`         | 同時起動が仕様の上限の件数を超えない                                             | 相手の契約のテスト | `tests/contract/receipt-print/`                   |
| 印刷の 1 回の起動の長さ    | 相手         | 同期     | [[specdojo:ifx-cmd-sample\|印刷コマンド連携仕様]] `execution.timeout_seconds`      | 1 回の起動が上限の秒数以内に終了コードを返す                                     | 相手の契約のテスト | `tests/contract/receipt-print/`                   |

### 2.4. 受入のシナリオ

| 契約                       | 自分か相手か | 階層     | 正本                                  | 確かめること                        | 段                     | テストの置き場                  |
| -------------------------- | ------------ | -------- | ------------------------------------- | ----------------------------------- | ---------------------- | ------------------------------- |
| 現金販売の確定と記録の照合 | 自分         | 振る舞い | [[specdojo:bac-sample\|BAC]] `BAC-01` | `BAC-01` の期待結果がすべて成り立つ | シナリオの契約のテスト | `tests/scenario/bac-01.test.ts` |
| 在庫不足の購入             | 自分         | 振る舞い | [[specdojo:bac-sample\|BAC]] `BAC-02` | `BAC-02` の期待結果がすべて成り立つ | シナリオの契約のテスト | `tests/scenario/bac-02.test.ts` |
| 必須情報が不足した購入     | 自分         | 振る舞い | [[specdojo:bac-sample\|BAC]] `BAC-03` | `BAC-03` の期待結果がすべて成り立つ | シナリオの契約のテスト | `tests/scenario/bac-03.test.ts` |

### 2.5. サービスの品質

| 契約                 | 自分か相手か | 階層           | 正本                                       | 確かめること                              | 段                                   | テストの置き場                   |
| -------------------- | ------------ | -------------- | ------------------------------------------ | ----------------------------------------- | ------------------------------------ | -------------------------------- |
| 会計確定の応答時間   | 自分         | サービスの品質 | [[specdojo:sac-sample\|SAC]] `SAC-PERF-01` | 判定方法のとおり測った P95 が合格基準以内 | シナリオの契約のテスト（リリース前） | `tests/perf/sac-perf-01.test.ts` |
| 会計確定の取りこぼし | 自分         | サービスの品質 | [[specdojo:sac-sample\|SAC]] `SAC-PERF-02` | 送った会計と販売記録の件数が一致する      | シナリオの契約のテスト（リリース前） | `tests/perf/sac-perf-02.test.ts` |

## 3. 該当なしの組

- サービスの品質・相手（本部 API）: 売上登録 API の仕様に応答時間の約束がない。
- サービスの品質・相手（`receipt-print`）: 印刷コマンド連携仕様に可用性や印字時間の目標値がなく、プリンタの可用性は提供条件に委ねている。

## 4. メモ / 将来課題

次の表は、正本が決まっていない契約ごとに、影響する行と決定までの扱いを示す。

| 論点                                           | 影響する行                   | 決定までの扱い                                                                                      |
| ---------------------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------- |
| _UNDECIDED_: 結果不明のときの本部の受付照会    | 本部の受付の確認             | 照会の操作を相手の契約とする行を置かない。本部と決めたら、相手・振る舞いの行を足す                  |
| _UNDECIDED_: 商品マスタの取得の I/F 仕様       | 商品マスタの取得の要求・応答 | `ifx-api-kinuya-products.yaml` が未同梱のため正本の箇所を空けておく。仕様ができたら操作の ID を書く |
| _ASSUMPTION_: 会計確定の応答の合格基準は仮置き | 会計確定の応答時間           | SAC の仮置きの基準で判定する。性能要件が決まったら SAC を直し、本書の行は変えない                   |
