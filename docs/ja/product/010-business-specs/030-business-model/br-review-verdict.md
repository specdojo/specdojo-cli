---
specdojo:
  id: br-review-verdict
  type: rule
  status: ready
  rulebook: specdojo:br-rulebook
  based_on:
    - bps-task-completion
    - bps-task-verification
---

# レビュー判定

Schedule task の review で記録する verdict を定める判定ルール。選ぶ条件は本書を正本とし、実行手順は [[specdojo:review-guide|レビューガイド]] と review plan の共通規約に従う。

## 1. 概要

- 業務価値: 品質評価（grade）と完了可否を分け、担当が代わっても同じ区分で判断を引き継ぐ（[[prj-0001:prj-overview|プロジェクト概要]] の `BV-03`）。
- 利用者・適用場面: [[bps-task-completion|タスク完了]] の完了照合（`P-11-01`）で、review の担当が選び、runner が確かめ、PO・PM が使う。
- 適用範囲: `mode: review` の Schedule task。review の開始から完了の記録の直前までに判定する。
- 前提: 対象タスクと review の対象を特定できる。
- 対象外: 品質の評価（[[bps-deliverable-evaluation|成果物評価]]）、統合可否（[[bps-task-verification|成果検証]]）、PO の判断と `status` の更新、および登録簿の項目・Job・Schedule にない plan の review の判定。

## 2. 入力

「対象」は成果物。型の整備では rulebook と宣言済みの sample・recipe・template も含む。

| 入力       | 概念データ・項目                                                          | 利用目的             | 適用条件・欠損時の扱い                                                                                                     |
| ---------- | ------------------------------------------------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 対象の内容 | 開始時と完了記録の直前の内容                                              | 変更の検出           | 必須。後で読めなければ変更とする                                                                                           |
| 評価結果   | grade の `verdict`・観点の level・finding・評価の種類                     | 品質の事実           | 必須。なければ `grade-stale`、読めなければ `grade-unavailable`                                                             |
| 鮮度       | 対象の `content_hash`、依存先・rulebook・書き方の標準・観点の評価後の変化 | 現在の内容との対応   | 必須。比べられなければ最新でないとする                                                                                     |
| 完了状態   | 評価パイプラインが完了したか                                              | 評価不能の判定       | 必須。未完了なら `grade-unavailable`                                                                                       |
| 作業の根拠 | 変更内容、plan、実行記録、`done_criteria`、判断事項                       | 範囲と完了条件の照合 | plan と完了条件は必須。実行記録の欠損は `E-02`。判断事項は記録がある場合に使う                                             |
| 型の整備   | strategy の intent（`improve-kata` / `bootstrap-kata-set`）               | `R-05` の適用        | 該当する review だけ                                                                                                       |
| 対象の型   | 型の宣言、`bootstrap_scope`                                               | 対象の型の決定       | 型の整備だけ。`not-needed` でない sample と、`bootstrap_scope` に挙がる recipe・sample・template が解決できなければ `R-03` |

## 3. ルール（判定/計算）

### 3.1. 判定規則

review の担当は `R-01` から順に適用し、最初に成立した verdict を 1 つ記録する。記録の後に runner が調べる順は「runner の確認と書き換え」に従う。

| ID     | 条件                                                                                              | verdict                  |
| ------ | ------------------------------------------------------------------------------------------------- | ------------------------ |
| `R-01` | review の開始後に対象の内容が変わった（未 commit の編集を含む）                                   | `changed-during-review`  |
| `R-02` | 評価結果を読めない、または評価パイプラインが未完了で grade・finding が未確定                      | `grade-unavailable`      |
| `R-03` | 評価結果がない、`content_hash` が不一致、評価の根拠の変化が未反映、または対象の参照が解決できない | `grade-stale`            |
| `R-04` | plan または完了条件に未充足がある（完了を妨げる finding を含む）                                  | `incomplete`             |
| `R-05` | 型の整備で、型の `--target kata` の評価に `pass` でないものがある（追加完了条件）                 | `incomplete`             |
| `R-06` | 上のいずれにも当たらず、finding がある                                                            | `complete-with-findings` |
| `R-07` | 上のいずれにも当たらず、finding がない                                                            | `complete`               |

- `R-01`〜`R-03` では完了可否を判断せず、自分の評価で評価結果を補わない。依存先や型だけの変化は `R-01` でなく `R-03` とする。
- runner が review の前に評価を試しても最新の評価結果を得られないときも、review を始めて `R-02`・`R-03` を適用し、保留の verdict を残す。評価の未完了と、評価結果の欠落・不一致が重なるときは `R-02` が先に成立する。
- `R-04` の確認項目は、plan が求めた変更の実施、対象外の変更がないこと、実行記録の検証の成功、完了条件の充足。
- finding が完了を妨げるのは、指摘する事実がこの確認項目の未充足に当たる場合だけで、重大度や level だけでは妨げない。level は起点であり、違う verdict を選ぶ理由を記録する（[[specdojo:review-guide|レビューガイド]]）。
- `R-06` は finding の重大度を問わない。`note` の finding だけでも `complete-with-findings` とする。
- 根拠は実際に読んだ事実に限り、作業の主体の自己申告は使わない。

### 3.2. runner の確認と書き換え

runner は記録された verdict を次の順に調べ、止まる理由があれば後は調べない。理由が重なっても最初の理由を残す（[[br-execution-result-judgment|実行結果判定]] の `R-02`・`R-03`）。

1. 型の整備では、作業場所の型の評価状態が `R-02`・`R-03`・`R-05` に当たれば、`complete` 系の verdict をその値に書き換える。
2. grade の失敗、保留の verdict（`R-01`〜`R-03` の値）、後続の人の確定がない `incomplete`、読めない verdict のどれかなら止める。対象も変わっていても、`changed-during-review` には書き換えない。
3. 2 で止まらず、対象が開始時から変わっていれば、`changed-during-review` に書き換えて止める。

作業場所の型が review 中に変わると評価結果も古くなるため、`complete` 系の verdict は 1 で `grade-stale` になる。隔離した実行で統合先の型だけが変わったときは、作業場所の評価結果は最新のままなので、3 に当たる。

### 3.3. 判定例

例 15〜18 は、担当が verdict を記録した後の runner の確認を示し、適用規則の括弧内は「runner の確認と書き換え」の番号である。記載のない入力は、対象が不変、評価結果が最新で完了済み、完了条件を充足、型の整備でないとする。

| 例  | 入力・前提                                                       | 適用規則       | 期待結果                 |
| --- | ---------------------------------------------------------------- | -------------- | ------------------------ |
| 1   | finding 0 件                                                     | `R-07`         | `complete`               |
| 2   | 範囲内の `major` の finding があり、未充足なし                   | `R-06`         | `complete-with-findings` |
| 3   | grade は `needs-work`。finding は範囲外                          | `R-06`         | `complete-with-findings` |
| 4   | grade は `pass`。完了条件が 1 件未充足                           | `R-04`         | `incomplete`             |
| 5   | 実行記録の検証結果に失敗がある                                   | `R-04`         | `incomplete`             |
| 6   | 評価結果がなく、未充足にも見える                                 | `R-03`         | `grade-stale`            |
| 7   | 依存先だけが評価後に変わった                                     | `R-03`         | `grade-stale`            |
| 8   | 鮮度の確認後に成果物が変わり、未充足もある                       | `R-01`         | `changed-during-review`  |
| 9   | 評価結果サイドカーが壊れている                                   | `R-02`         | `grade-unavailable`      |
| 10  | 型の整備。sample の評価が `needs-work`                           | `R-05`         | `incomplete`             |
| 11  | 型の整備。rulebook は読めず、recipe は古い                       | `R-02`、`R-03` | `grade-unavailable`      |
| 12  | 範囲内の finding が、求めた変更の未実施を示す                    | `R-04`         | `incomplete`             |
| 13  | `note` の finding だけがあり、未充足なし                         | `R-06`         | `complete-with-findings` |
| 14  | 評価パイプラインが未完了で、評価結果もない                       | `R-02`、`R-03` | `grade-unavailable`      |
| 15  | `complete` を記録した。対象は開始時から変わっていた              | `R-01`（3）    | `changed-during-review`  |
| 16  | 後続の人の確定がない `incomplete` を記録した。対象も変わっていた | `R-04`（2）    | `incomplete` のまま      |
| 17  | 後続の人の確定がある `incomplete` を記録した。対象も変わっていた | `R-01`（3）    | `changed-during-review`  |
| 18  | 型の整備で `complete` を記録した。作業場所の型が変わっていた     | `R-03`（1）    | `grade-stale`            |

## 4. 出力

| 出力                 | 意味                                           | 利用先                       |
| -------------------- | ---------------------------------------------- | ---------------------------- |
| verdict              | 6 区分の 1 つ。grade の `verdict` とは別の語彙 | runner の完了照合、PO の判断 |
| 評価結果の確認       | 鮮度確認のコマンドと出力、grade の値と件数     | 判断の再確認                 |
| 判断根拠             | 照合した事実と、finding が完了を妨げない理由   | PO・PM、後続の担当           |
| 未充足事項・改善指示 | 不足と次の作業。なければ「なし」               | editor、再計画（Plan）       |

review task を done と blocked のどちらにするかは [[br-execution-result-judgment|実行結果判定]] の `R-02` に従う。done は成果物の承認を意味しない。

| verdict                              | 次の行動                                                                                  |
| ------------------------------------ | ----------------------------------------------------------------------------------------- |
| `complete`、`complete-with-findings` | PO が完了か差し戻しかを判断する                                                           |
| `incomplete`                         | done なら人の確定で扱いを判断し、blocked なら直して claim 解放後に再 review               |
| `grade-stale`                        | grade を成功させて再 review                                                               |
| `grade-unavailable`                  | 停止範囲と補完担当（review task の `owner`）を記録し、評価結果を直すか再評価して再 review |
| `changed-during-review`              | claim を解放し、現在の内容を最初から review                                               |

## 5. 例外 / 異常系

| ID     | 状況                                                          | 扱い                                                                                                 | 利用者の次の手              |
| ------ | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------- |
| `E-01` | review 前の grade が合計 3 回の試行で失敗した                 | verdict を記録して task は blocked とし、理由に grade の失敗を示す                                   | 失敗の原因を直し、再 review |
| `E-02` | plan、実行記録、完了条件が不足して照合できない                | 評価結果に問題がなければ `incomplete` とし、確認できなかった事項を記録する                           | PM が記録を補い、再 review  |
| `E-03` | 記録した verdict が runner の確認と合わない                   | 「runner の確認と書き換え」の順に調べ、先に当たった理由を残す                                        | 書き換え後の理由に従う      |
| `E-04` | review result を記録できない                                  | 判定結果なしとし、6 区分で代用しない                                                                 | 実行の失敗を直し、再 review |
| `E-05` | 記録した verdict が空か 6 区分以外、または verdict の行がない | 判定結果なしとし、task は blocked とする（[[br-execution-result-judgment\|実行結果判定]] の `R-02`） | claim を解放し、再 review   |

## 6. メモ / 将来課題

未決事項はなし。

承認の条件は、判定例 1〜14 が `R-01`〜`R-07` から、15〜18 が「runner の確認と書き換え」から導けることである。
