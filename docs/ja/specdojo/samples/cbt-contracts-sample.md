---
specdojo:
  id: specdojo:cbt-contracts-sample
  type: test
  status: ready
  rulebook: specdojo:cbt-contracts-rulebook
  based_on:
    - specdojo:cbt-policy-sample
    - specdojo:bac-sample
    - specdojo:sac-sample
    - specdojo:nfr-security-safety-sample
    - specdojo:nfr-availability-sample
    - specdojo:nfr-usability-sample
    - specdojo:clis-sample
    - specdojo:ifx-api-sample
    - specdojo:ifx-cmd-sample
---

# 駄菓子屋きぬや 販売管理 CLI 契約一覧

## 1. 概要

[[specdojo:clis-sample|販売管理 CLI]] の自分の契約と、本部 API・`receipt-print` の相手の契約を、[[specdojo:cbt-policy-sample|販売管理 CLI テスト方針]] の契約の分け方と段に沿って並べる。テストコードはリポジトリの `tests/`、人が行うテストの記録は `records/manual-tests/` に置く。

次の表は、テストの無い要求を数える検査の母集団と、外す要求を示す。

| 要求の文書                                                  | 項目                                                                                                                   | 扱い   | 理由                                                                      |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------- |
| [[specdojo:bac-sample\|BAC]]                                | `すべて`                                                                                                               | 母集団 | -                                                                         |
| [[specdojo:sac-sample\|SAC]]                                | `SAC-PERF-01`、`SAC-PERF-02`                                                                                           | 母集団 | -                                                                         |
| [[specdojo:sac-sample\|SAC]]                                | `SAC-PERF-03`、`SAC-PERF-04`                                                                                           | 外す   | つけ残高の確認と日次締めは、本 CLI の操作にない                           |
| [[specdojo:nfr-security-safety-sample\|機密性・安全性要件]] | `nfr-sec-007`                                                                                                          | 母集団 | -                                                                         |
| [[specdojo:nfr-security-safety-sample\|機密性・安全性要件]] | `nfr-sec-001`、`nfr-sec-002`、`nfr-sec-003`、`nfr-sec-004`、`nfr-sec-005`、`nfr-sec-009`、`nfr-sec-010`、`nfr-sec-011` | 外す   | ログイン・権限・アカウント・監査ログの操作は、本 CLI にない               |
| [[specdojo:nfr-security-safety-sample\|機密性・安全性要件]] | `nfr-sec-006`、`nfr-sec-008`                                                                                           | 外す   | タブレットとホスティング環境の間の通信と、顧客の氏名を、本 CLI は扱わない |
| [[specdojo:nfr-security-safety-sample\|機密性・安全性要件]] | `nfr-sec-012`                                                                                                          | 外す   | 基準が未決で、件数と経過日数を記録するだけのため                          |
| [[specdojo:nfr-availability-sample\|可用性要件]]            | `nfr-avl-004`                                                                                                          | 母集団 | -                                                                         |
| [[specdojo:nfr-availability-sample\|可用性要件]]            | `nfr-avl-001`                                                                                                          | 外す   | 基準が未決で、停止の時間を記録するだけのため                              |
| [[specdojo:nfr-availability-sample\|可用性要件]]            | `nfr-avl-002`、`nfr-avl-003`                                                                                           | 外す   | システム全体の復旧とデータベースの復元は、本 CLI の操作にない             |
| [[specdojo:nfr-usability-sample\|操作性要件]]               | `nfr-usb-001`、`nfr-usb-004`                                                                                           | 母集団 | -                                                                         |
| [[specdojo:nfr-usability-sample\|操作性要件]]               | `nfr-usb-002`、`nfr-usb-003`                                                                                           | 外す   | 確定後の取消とつけ残高の確認は、本 CLI の操作にない                       |
| [[specdojo:nfr-usability-sample\|操作性要件]]               | `nfr-usb-005`、`nfr-usb-006`                                                                                           | 外す   | 対象画面のエラー表示と操作の数で測り、本 CLI は画面を持たない             |

## 2. 契約一覧

次の各節は、接点ごとの契約と、それを確かめる段・置き場を示す。

### 2.1. CLI の入出力

| 契約             | 自分か相手か | 階層 | 正本                                                     | 確かめること                                             | 段                 | テストの置き場                  |
| ---------------- | ------------ | ---- | -------------------------------------------------------- | -------------------------------------------------------- | ------------------ | ------------------------------- |
| CLI の終了コード | 自分         | 構文 | [[specdojo:clis-sample\|CLI 仕様]]「終了時の判断」       | 止まった事象ごとの終了コードが仕様に合う                 | 自分の契約のテスト | `tests/integration/exit-codes/` |
| コマンドの引数   | 自分         | 構文 | [[specdojo:clis-sample\|CLI 仕様]]「操作とコマンド参照」 | 引数が `kinuya-cli-reference` の定義に合う               | 自分の契約のテスト | `tests/unit/cli-arguments/`     |
| 販売実績の控え   | 自分         | 構文 | [[specdojo:clis-sample\|CLI 仕様]]「出力情報」           | 会計確定で作る控えが `kinuya-sales-record-schema` に合う | 自分の契約のテスト | `tests/unit/sales-record/`      |

### 2.2. 本部 API

| 契約                         | 自分か相手か | 階層     | 正本                                                               | 確かめること                                                              | 段                 | テストの置き場                         |
| ---------------------------- | ------------ | -------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------- | ------------------ | -------------------------------------- |
| 本部の受付の確認             | 自分         | 振る舞い | [[specdojo:ifx-api-sample\|売上 API]] `createSale` の `201`・`409` | 201・409 を受けた会計だけを確定と通知する                                 | 自分の契約のテスト | `tests/integration/sale-registration/` |
| 結果不明の保持               | 自分         | 振る舞い | [[specdojo:ifx-api-sample\|売上 API]] `createSale` の `500`        | 500 と応答の欠落を受けた会計を結果不明として保持する                      | 自分の契約のテスト | `tests/integration/sale-registration/` |
| 利用制限のときの再送         | 自分         | 同期     | [[specdojo:ifx-api-sample\|売上 API]] `createSale` の `429`        | `Retry-After` の経過後の店番の操作だけで、同じ取引 ID を 1 件だけ再送する | 自分の契約のテスト | `tests/integration/sale-registration/` |
| 結果不明の再送               | 自分         | 同期     | [[specdojo:ifx-api-sample\|売上 API]] `createSale` の `500`        | 結果不明の会計を自動で送り直さない                                        | 自分の契約のテスト | `tests/integration/sale-registration/` |
| 売上登録の要求・応答         | 相手         | 構文     | [[specdojo:ifx-api-sample\|売上 API]] `createSale`                 | 要求と応答が、仕様の schema に合う                                        | 相手の契約のテスト | `tests/contract/hq-sales/`             |
| 商品マスタの取得の要求・応答 | 相手         | 構文     | `contracts/products.openapi.yaml`（箇所は _UNDECIDED_）            | 要求と応答が、仕様の schema に合う                                        | 相手の契約のテスト | `tests/contract/hq-products/`          |
| 同じ取引 ID の再送           | 相手         | 振る舞い | [[specdojo:ifx-api-sample\|売上 API]] `createSale` の `409`        | 登録済みの取引 ID を送ると、登録せずに 409 で既存の `sale_id` を返す      | 相手の契約のテスト | `tests/contract/hq-sales/`             |
| 未登録の商品コード           | 相手         | 振る舞い | [[specdojo:ifx-api-sample\|売上 API]] `createSale` の `400`        | 400 と理由 `UNKNOWN_PRODUCT` を返す                                       | 相手の契約のテスト | `tests/contract/hq-sales/`             |
| 利用制限の応え方             | 相手         | 同期     | [[specdojo:ifx-api-sample\|売上 API]] `createSale` の `429`        | 未受付のまま、429 と `Retry-After` の秒数を返す                           | 相手の契約のテスト | `tests/contract/hq-sales/`             |

### 2.3. 印刷コマンド `receipt-print`

| 契約                       | 自分か相手か | 階層     | 正本                                                                               | 確かめること                                                    | 段                 | テストの置き場                                    |
| -------------------------- | ------------ | -------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------ | ------------------------------------------------- |
| 印字未完了のときの会計     | 自分         | 振る舞い | [[specdojo:clis-sample\|CLI 仕様]]「代表的な表示と利用者の次の手」の「印字未完了」 | 会計を確定済みのまま残し、売上を再送しない                      | 自分の契約のテスト | `tests/integration/receipt-warning/`              |
| 印刷を頼む時点             | 自分         | 同期     | [[specdojo:ifx-cmd-sample\|印刷仕様]] `command.purpose`                            | 会計確定の後にだけ起動する                                      | 自分の契約のテスト | `tests/integration/receipt-request/`              |
| 印刷の上限時間を超えたとき | 自分         | 同期     | [[specdojo:ifx-cmd-sample\|印刷仕様]] `error_handling.timeout_action`              | 子プロセスと子孫を終了し、自動で再試行せずに印字結果不明とする  | 自分の契約のテスト | `tests/integration/receipt-timeout/`              |
| `receipt-print` の版       | 相手         | 構文     | [[specdojo:ifx-cmd-sample\|印刷仕様]] `command.version_constraint`                 | 配置する版が制約の範囲に入る                                    | 契約の整合         | `tests/consistency/receipt-print/`                |
| 印刷の引数の渡し方         | 相手         | 構文     | [[specdojo:ifx-cmd-sample\|印刷仕様]] `files.inputs`                               | 入力ファイルの渡し方が仕様に合う                                | 相手の契約のテスト | `tests/contract/receipt-print/`                   |
| 印刷の結果 JSON            | 相手         | 構文     | [[specdojo:ifx-cmd-sample\|印刷仕様]] `streams.stdout`                             | 結果 JSON が仕様の構造に合う                                    | 相手の契約のテスト | `tests/contract/receipt-print/`                   |
| 印字完了の報告             | 相手         | 振る舞い | [[specdojo:ifx-cmd-sample\|印刷仕様]] `exit_codes` の `0`                          | exit 0 の結果 JSON が、対象の取引の印字完了を示す               | 相手の契約のテスト | `tests/contract/receipt-print/`                   |
| 用紙切れの報告             | 相手         | 振る舞い | [[specdojo:ifx-cmd-sample\|印刷仕様]] `exit_codes` の `1`                          | 送信開始後の用紙切れで終了コード 1 を返し、印字完了を報告しない | 相手の契約のテスト | `records/manual-tests/receipt-print-paper-out.md` |
| 印刷の同時起動             | 相手         | 同期     | [[specdojo:ifx-cmd-sample\|印刷仕様]] `execution.max_parallel`                     | 同時起動が仕様の上限の件数を超えない                            | 相手の契約のテスト | `tests/contract/receipt-print/`                   |
| 印刷の 1 回の起動の長さ    | 相手         | 同期     | [[specdojo:ifx-cmd-sample\|印刷仕様]] `execution.timeout_seconds`                  | 上限の秒数以内に終了コードを返す                                | 相手の契約のテスト | `tests/contract/receipt-print/`                   |

### 2.4. 受入のシナリオ

| 契約                       | 自分か相手か | 階層     | 正本                                  | 確かめること             | 段                     | テストの置き場                  |
| -------------------------- | ------------ | -------- | ------------------------------------- | ------------------------ | ---------------------- | ------------------------------- |
| 現金販売の確定と記録の照合 | 自分         | 振る舞い | [[specdojo:bac-sample\|BAC]] `BAC-01` | 期待結果がすべて成り立つ | シナリオの契約のテスト | `tests/scenario/bac-01.test.ts` |
| 在庫不足の購入             | 自分         | 振る舞い | [[specdojo:bac-sample\|BAC]] `BAC-02` | 期待結果がすべて成り立つ | シナリオの契約のテスト | `tests/scenario/bac-02.test.ts` |
| 必須情報が不足した購入     | 自分         | 振る舞い | [[specdojo:bac-sample\|BAC]] `BAC-03` | 期待結果がすべて成り立つ | シナリオの契約のテスト | `tests/scenario/bac-03.test.ts` |

### 2.5. サービスの品質

| 契約                   | 自分か相手か | 階層           | 正本                                                                      | 確かめること                                                 | 段                                    | テストの置き場                                     |
| ---------------------- | ------------ | -------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------- | -------------------------------------------------- |
| 会計確定の応答時間     | 自分         | サービスの品質 | [[specdojo:sac-sample\|SAC]] `SAC-PERF-01`                                | 判定方法のとおり測った P95 が合格基準以内                    | シナリオの契約のテスト（リリース前）  | `tests/perf/sac-perf-01.test.ts`                   |
| 会計確定の取りこぼし   | 自分         | サービスの品質 | [[specdojo:sac-sample\|SAC]] `SAC-PERF-02`                                | 送った会計と販売記録の件数が一致する                         | シナリオの契約のテスト（リリース前）  | `tests/perf/sac-perf-02.test.ts`                   |
| 認証値の秘匿           | 自分         | サービスの品質 | [[specdojo:nfr-security-safety-sample\|機密性・安全性要件]] `nfr-sec-007` | 正本の測定方法で流し、認証値が現れた出力先の数が基準を満たす | シナリオの契約のテスト（commit ごと） | `tests/quality/security-safety/`                   |
| 停止中の取引の転記     | 自分         | サービスの品質 | [[specdojo:nfr-availability-sample\|可用性要件]] `nfr-avl-004`            | 正本の方法で控えと記録を突き合わせた転記漏れが基準を満たす   | シナリオの契約のテスト（停止ごと）    | `records/manual-tests/availability/nfr-avl-004.md` |
| 新任利用者の会計の完了 | 自分         | サービスの品質 | [[specdojo:nfr-usability-sample\|操作性要件]] `nfr-usb-001`               | 正本の測定方法で求めたタスク完了率が基準を満たす             | シナリオの契約のテスト（リリース前）  | `records/manual-tests/usability/nfr-usb-001.md`    |
| 会計の習熟時間         | 自分         | サービスの品質 | [[specdojo:nfr-usability-sample\|操作性要件]] `nfr-usb-004`               | 正本の測定方法で求めた習熟時間が基準を満たす                 | シナリオの契約のテスト（リリース前）  | `records/manual-tests/usability/nfr-usb-004.md`    |

## 3. 該当なしの組

- サービスの品質・相手（本部 API）: 売上 API の仕様に応答時間の約束がない。
- サービスの品質・相手（`receipt-print`）: 印刷仕様に印字時間の目標値がない。

## 4. 対象外と担保先

次の表は、確かめないものと担保先を示す。

| 対象外                                                                                                                                                                             | 理由                                                             | 担保先                                                                                                                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [[specdojo:sac-sample\|SAC]] `SAC-PERF-03`、`SAC-PERF-04`                                                                                                                          | 検査の母集団のとおり                                             | つけ販売と日次締めの機能の契約一覧（未作成。できるまで受入は保留）                                                                                       |
| [[specdojo:nfr-security-safety-sample\|機密性・安全性要件]] `nfr-sec-001`、`nfr-sec-002`、`nfr-sec-003`、`nfr-sec-004`、`nfr-sec-005`、`nfr-sec-009`、`nfr-sec-010`、`nfr-sec-011` | 検査の母集団のとおり                                             | 権限・アカウントの機能の契約一覧（未作成。できるまで受入は保留）と、[[specdojo:opr-access-control-sample\|運用手順（権限・アカウント）]] の月次の点検    |
| [[specdojo:nfr-security-safety-sample\|機密性・安全性要件]] `nfr-sec-006`、`nfr-sec-008`                                                                                           | 検査の母集団のとおり                                             | 販売登録画面とつけ販売の機能の契約一覧（未作成。できるまで受入は保留）                                                                                   |
| [[specdojo:nfr-security-safety-sample\|機密性・安全性要件]] `nfr-sec-012`                                                                                                          | 検査の母集団のとおり                                             | 月次点検の記録に件数と経過日数を残す。基準が決まったら、月次点検で判定する行を足す                                                                       |
| [[specdojo:nfr-availability-sample\|可用性要件]] `nfr-avl-001`                                                                                                                     | 検査の母集団のとおり                                             | [[specdojo:opr-monitoring-sample\|運用手順（アラート対応）]] のとおり停止の時間を障害記録に残す。基準が決まったら、月次の運用レビューで判定する行を足す  |
| [[specdojo:nfr-availability-sample\|可用性要件]] `nfr-avl-002`、`nfr-avl-003`                                                                                                      | 検査の母集団のとおり                                             | [[specdojo:opr-backup-restore-sample\|運用手順（バックアップ確認・リストア）]] の復元と月次の演習                                                        |
| [[specdojo:nfr-usability-sample\|操作性要件]] `nfr-usb-002`、`nfr-usb-003`、`nfr-usb-005`、`nfr-usb-006`                                                                           | 検査の母集団のとおり                                             | 販売登録画面とつけ販売の機能の契約一覧（未作成。できるまで受入は保留）                                                                                   |
| [[specdojo:ifx-api-sample\|売上 API]] `createSale` の `401`・`403`                                                                                                                 | API キーと店舗の登録権限の設定の誤りで起き、送り直しでは直らない | 「売上登録失敗」で止まることは「CLI の終了コード」の行で確かめる。設定は、売上 API の仕様のとおり、開発担当が API キーを確認し、登録権限を本部に確認する |
| プリンタの可用性                                                                                                                                                                   | 手の内の部品では変えられない                                     | プリンタの提供条件                                                                                                                                       |
| 店舗端末以外の端末                                                                                                                                                                 | 店舗端末 1 台だけで使う                                          | 店舗端末で流す導通テスト                                                                                                                                 |

## 5. メモ / 将来課題

次の表は、正本が決まっていない契約の扱いを示す。

| 論点                                                                | 影響する行                             | 決定までの扱い                                                                                                                                                               |
| ------------------------------------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| _UNDECIDED_: 結果不明のときの本部の受付照会                         | 本部の受付の確認                       | 行を置かない。照会の操作が決まったら、相手・振る舞いの行を足す                                                                                                               |
| _UNDECIDED_: 商品マスタの取得の契約                                 | 商品マスタの取得の要求・応答           | 契約 `contracts/products.openapi.yaml` と、その導線と責任分界を置く I/F 仕様 `ifx-api-kinuya-products.yaml` が未同梱のため、箇所を空けておく。契約ができたら操作の ID を書く |
| _ASSUMPTION_: 会計確定の応答の合格基準は仮置き                      | 会計確定の応答時間                     | SAC の仮置きの基準で判定する。決まったら SAC を直し、行は変えない                                                                                                            |
| _ASSUMPTION_: 操作性要件の現金会計の基準を、本 CLI の会計にも当てる | 新任利用者の会計の完了、会計の習熟時間 | 操作性要件の対象画面は販売登録画面のため、同じ 3 品目の会計を CLI の操作で測る。CLI 向けの基準が決まったら、正本の箇所を見直す                                               |
