---
specdojo:
  id: br-execution-result-judgment
  type: rule
  status: draft
  rulebook: specdojo:br-rulebook
  based_on:
    - bps-task-judgment-integration
---

# ビジネスルール（実行結果判定）

result から実行の success / blocked を導く。

## 1. 概要

- 業務価値: 結果の未記入や判断の保留を完了にせず、根拠のない完了が後続へ渡るのを防ぐ（[[prj-0001:prj-overview|プロジェクト概要]] の `BV-01`・`BV-03`）。
- 利用者・適用場面: [[bps-task-judgment-integration|成果統合・実行結果記録]] の `S-01` の後、統合と状態記録の前に runner が使う。PM と task owner は理由から次の手を選ぶ。
- 適用範囲: agent が実行した schedule 系・register 系・job 系の 1 回の実行と result 1 件（mode は `edit` / `review`）。
- 前提: 実行前に、scaffold された result の frontmatter の控えを取る。
- 対象外:
  - 検証結果・executor の申告による成否、統合可否（[[bps-task-verification|成果検証]]）。
  - review の verdict の値の決定（[[br-review-verdict|レビュー判定]]）。
  - job 系の review の verdict・書込み範囲による停止（job run の扱い）。
  - result の記法検査、統合の成否、register の統合後レビュー。
  - 利用上限の待機と再開、受入と業務上の完了判断（[[bps-task-completion|タスク完了]]）。

## 2. 入力

| 入力              | 概念データ・項目                   | 利用目的     | 適用条件・欠損時の扱い                        |
| ----------------- | ---------------------------------- | ------------ | --------------------------------------------- |
| 先行の実行結果    | 成功・失敗・利用上限と理由         | 対象の決定   | 必須。成功は正常終了かつ先行の段の停止なし    |
| result の本文     | 未記入の目印、verdict、未充足      | 完了と保留   | result を持つ実行で必須（`E-01`・`E-02`）     |
| result の現在値   | frontmatter                        | 保持状態     | 同上                                          |
| 開始前の控え      | 今回の開始直前の frontmatter       | 改変の検出   | 必須。控えがあり result がなければ `E-01`     |
| 最初の雛形の控え  | 最初の試行の frontmatter           | 改変の排除   | schedule 系の隔離実行の再開だけ               |
| mode・approach    | `edit` / `review`、進め方          | 規則の選択   | mode の指定がなければ `edit`                  |
| review の評価状態 | grade の失敗、対象の変化           | 保留の判定   | schedule 系の `review` だけ                   |
| 後続の人の確定    | 同じ対象の finalize タスク（計画） | `incomplete` | `incomplete` のときだけ。schedule 外は不使用※ |

※ 隔離実行の途中でタスクが schedule から消えた場合は、後続なしとする。

## 3. ルール（判定/計算）

### 3.1. 判定規則

`R-01` で対象を決め、成功の場合だけ `R-02`〜`R-04` を調べる。どれかに当たれば blocked、当たらなければ `R-05`。複数に当たるときの理由は `U-03`。

#### 3.1.1. R-01 先行の結果を保つ

先行が失敗か利用上限なら success にしない。失敗は blocked とし、利用上限は区分を変えず呼出元の回復の扱いへ渡す。

#### 3.1.2. R-02 review の保留

schedule 系の `review` は上から順に調べる。型の整備の review では、runner が `complete` 系の verdict を型の評価状態に合わせて書き換えた後の値を使う（[[br-review-verdict|レビュー判定]] の `E-03`）。

1. 再試行後も grade が失敗なら blocked。
2. verdict が `grade-stale`・`grade-unavailable`・`changed-during-review` なら blocked。
3. verdict が `incomplete` で後続の人の確定がなければ blocked。あれば判断を人へ渡し、止めない。

#### 3.1.3. R-03 review 中の対象の変更

schedule 系の `review` の対象が開始時から変わっていれば blocked とし、verdict を `changed-during-review` へ置き換える。

#### 3.1.4. R-04 記入の完了と frontmatter の保持

次のどれかに当たれば blocked。

1. 開始前の控えがあるのに result がない。
2. 本文に mode ごとの未記入の目印が残る。
   - `edit`: 「実施した内容」「変更したファイル」の節の記入案内（`_TODO_` で始まる行。日本語・英語とも）。
   - `review`: verdict か旧雛形の recommendation が `_TODO_`。
3. `id`・`type`・`task_id`・`mode`・`status`・`project_id`・`started_at`・`agent` が空か欠落。`type` が `exec-result` 以外、`mode` が今回と違う、`status` が `in_progress`・`complete`・`blocked`・`superseded` 以外も含む。
4. `origin`・`job_id`・`run_id`・`plan_ref`・`execution`・`approach`・`targets` が置かれているのに空。
5. 現在値が開始前の控えと項目か値で異なる（引用符やキー順の違いは無視）。
6. 最初の雛形の控えを使う場合に、不変の項目が異なる（runner が更新する `status`・`completed_at`・`block_reason` は比べない）。
7. approach が `condense` で、mode が `edit` でない、対象が 1 件でない、または `condense_records` が `condense-records.schema.yaml` に合わない。合う記録の追加は改変としない。

#### 3.1.5. R-05 success

`R-01`〜`R-04` に当たらなければ success。

### 3.2. 判定例

記載がなければ `edit`、先行は成功、記入完了、frontmatter は控えと同じ。

| 例  | 入力・前提                                        | 適用規則       | 期待結果                        |
| --- | ------------------------------------------------- | -------------- | ------------------------------- |
| 1   | 条件なし                                          | `R-05`         | success                         |
| 2   | 終了コード 0、「変更したファイル」が未記入の目印  | `R-04` 項 2    | blocked                         |
| 3   | `agent` を書き換えた                              | `R-04` 項 5    | blocked                         |
| 4   | frontmatter の引用符だけが変化                    | `R-05`         | success                         |
| 5   | 失敗した実行                                      | `R-01`         | blocked                         |
| 6   | 利用上限で停止、result は未記入                   | `R-01`         | 利用上限のまま。`R-04` は不適用 |
| 7   | 再開。`status` が `blocked` の result を記入      | `R-05`         | success                         |
| 8   | `review` が `incomplete`、後続の人の確定あり      | `R-02`・`R-05` | success                         |
| 9   | `review` が `incomplete`、後続の人の確定なし      | `R-02` 項 3    | blocked                         |
| 10  | `review` が `complete`、対象が途中で変化          | `R-03`         | blocked                         |
| 11  | `condense`、候補なしの空の記録                    | `R-04`・`R-05` | success                         |
| 12  | `review`、grade が再試行後も失敗                  | `R-02` 項 1    | blocked                         |
| 13  | `review` が `grade-stale`                         | `R-02` 項 2    | blocked                         |
| 14  | 開始後に result を削除                            | `R-04` 項 1    | blocked                         |
| 15  | `agent` が空                                      | `R-04` 項 3    | blocked                         |
| 16  | `plan_ref` が置かれて空                           | `R-04` 項 4    | blocked                         |
| 17  | 再開。控えと一致し、最初の雛形と `task_id` が違う | `R-04` 項 6    | blocked                         |

## 4. 出力

| 出力     | 意味・区分                                       | 利用先                               |
| -------- | ------------------------------------------------ | ------------------------------------ |
| 判定     | success / blocked。利用上限の区分は `rate_limit` | result の状態、統合へ進むかの決定    |
| 停止理由 | blocked の理由。`R-04` は項を区別しない固定文    | result の `block_reason`、停止の記録 |

result の状態は success が `complete`、blocked と利用上限が `blocked`。success は結果の確認の通過だけを表す。

## 5. 例外 / 異常系

| ID     | 状況                               | 扱い                         | 利用者の次の手                                                                               |
| ------ | ---------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------- |
| `E-01` | 開始後に result が削除・移動された | blocked                      | task owner が result を復元して再記述する                                                    |
| `E-02` | result を持たない実行              | 適用せず、先行の結果を保つ   | 対応は不要                                                                                   |
| `E-03` | frontmatter の区画が失われた       | 項目の欠落として blocked     | `E-01` と同じ                                                                                |
| `E-04` | 上記以外の blocked                 | 統合せず作業場所と成果を保つ | task owner が理由を解消する。再開は [[specdojo:exec-operation-guide\|exec運用ガイド]] に従う |

- `E-01`・`E-03` の復元: 隔離実行は実行の準備の commit にある雛形の result を使う。隔離しない実行は控えがファイルに残らないため、新しい run でやり直す。
- `R-04` の該当項は雛形との比較で確かめる。
- `R-03` に当たった `review` は最初から実行し直す。

## 6. メモ / 将来課題

未決の間は「ルール」で判定する。

| 論点                                                                                                                                          | 判断依頼先     | 判断時点                     | 下流への影響・必要な根拠                 |
| --------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ---------------------------- | ---------------------------------------- |
| `U-01` `_UNDECIDED_`: 必須節の削除や、二節以外（「申し送り」など）の未記入は success。plan の共通規約は全必須節の記入を求める。判定に含めるか | PM（ARC 助言） | 本書を `ready` にする前      | `R-04`・テスト・実装。必須節の一覧の決定 |
| `U-02` `_UNDECIDED_`: verdict の行の削除・定義外の値は止まらない。[[br-review-verdict\|レビュー判定]] の `U-05` で決める                      | QE             | 本書を `ready` にする前      | 決定を `R-04` 項 2 と判定例へ反映        |
| `U-03` `_UNDECIDED_`: 停止理由の優先順は、隔離なしが `R-04`→`R-03`→`R-02`、schedule 系の隔離が `R-02`→`R-03`→`R-04`。どちらにそろえるか       | ARC            | 停止理由を検証するテスト設計 | 停止理由の期待値と次の手。順の根拠       |

承認の条件: PO が適用範囲と妥当性を確認し、`U-01`〜`U-03` を解消か現行受入とする。
