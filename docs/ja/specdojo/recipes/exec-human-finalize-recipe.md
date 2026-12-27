---
specdojo:
  id: specdojo:exec-human-finalize-recipe
  type: recipe
  status: ready
  rulebook: none
---

# Human Finalize 実行レシピ

Human Finalize Execution Recipe

`execution: human` の finalize タスクを、plan を介さず result だけで確認・修正・確定する手順を示します。

## 1. このレシピの使い方

- Ready になった human タスクを claim し、生成された result を作業の入口にします。
- result の `targets` とチェックリストから、確認対象と完了条件を特定します。
- 確認・必要な修正・`ready` 昇格・確定判断を行い、同じ result に証跡を残します。
- この実行では、タスクの目的と完了条件（Why）、確定対象と到達状態（What）、検証・修正・確定判断（How）を扱い、`done_criteria` ごとの結果を同じ result で追跡します（Trace）。

## 2. 実行前に集める情報

| 項目       | 集める情報                                                         |
| ---------- | ------------------------------------------------------------------ |
| タスク     | task ID、`approach`、実行者、現在の exec state                     |
| 確認対象   | result frontmatter の `targets` を doc-index で解決した文書        |
| 完了条件   | result の「確認チェックリスト」に展開された `done_criteria`        |
| 確定対象   | result の「確定対象」に展開された成果物と型                        |
| 検証方法   | 対象文書に適用される整形、静的検査、schema 検証                    |
| 判断の証跡 | 承認または差し戻しの理由、確認中に行った修正、後続への申し送り事項 |

## 3. 全体の実行手順

1. `specdojo exec refresh --project <project-id>` を実行し、対象タスクが Ready であることを確認します。refresh は human plan を生成しません。
2. `specdojo exec claim --project <project-id> --task <task-id> --by <actor> --msg "<message>"` で claim し、生成された result を開きます。
3. result frontmatter の `targets` を確認し、doc-index で対象文書を解決します。
4. result の「確認チェックリスト」に従って完成版を確認し、満たせない項目があれば最小限の修正を加えます。
5. `approach: bootstrap-finalize` の場合は「型の確認」も実施し、存在しない種別の行は削除します。
6. 対象文書に必要な整形・静的検査・schema 検証を行い、確定できる文書の `status` を `ready` に更新します。
7. result のチェックリスト、確定判断、備考を実際の結果で埋めます。
8. 承認の場合は `specdojo exec complete --project <project-id> --task <task-id> --by <actor> --msg "<message>"` で完了を記録し、`specdojo exec refresh --project <project-id>` で次の Ready を更新します。project の設定 `finalize.require_approval` が `true` のときは、確定判断を承認と読み取れなければ `exec complete` は拒否されます。拒否の理由に出る直し方に従い、確定判断を書き直してから完了を記録します。
9. 差し戻しの場合は、理由と次の行動を result に記録し、`specdojo exec block --project <project-id> --task <task-id> --by <actor> --msg "<reason>"` で止めます。確定判断が差し戻しのままでは `exec complete` は拒否されます。修正後は claim し直して同じ result で再確認し、確定判断を承認に書き換えてから完了を記録します。直す作業がこのタスクに収まらないときは、`specdojo register add` で起票します。

## 4. 各確認の進め方

### 4.1. 対象と完了条件の特定

- 問い: 何を確定するのか、完了条件はどこに展開されているか。
- `targets` の先頭を主成果物、以降を approach に応じた型として扱います。
- 確認対象は result に焼き込まれた値を使い、schedule の命名や過去の plan から推測しません。
- チェックリストが未展開の場合は確定せず、catalog の解決不備として差し戻します。

### 4.2. 成果物の最終確認

- 問い: 各完了条件を満たす根拠はどの記述か、修正後に検証は通るか。
- 各 `done_criteria` について、完成版のどの記述が満たすかを確認します。
- 確定対象の本文に未反映の `_CONTEXT_:` がないことを確認します。残っていれば承認せず、元の指示と対象箇所を備考に記録して `draft` へ差し戻します。
- 修正後は対象形式に対応する検証を再実行し、エラーがない状態にします。

### 4.3. 型の最終確認

- 問い: 型として再利用でき、今回の変更で劣化していないか。
- rulebook は章構成、必須項目、禁止事項、判定基準が完成版と整合するか確認します。
- recipe / sample / template は、作成手順、完成例、雛形として再利用できるかを種別ごとに確認します。

### 4.4. 確定判断と記録

- 問い: 承認できる根拠は揃ったか、差し戻すなら何を直せば再確認できるか。
- すべての確認と昇格が済んだ場合だけ `judgement: 承認` とします。
- 未充足、検証エラー、対象解決不能のいずれかがある場合は `judgement: 差し戻し` とします。
- 備考には修正内容、差し戻し理由、次に必要な行動のうち該当するものを具体的に残します。

## 5. 深掘り手順

1. `done_criteria` の文言と成果物の根拠箇所を一対一で対応させます。
2. 根拠が複数文書に散る場合は、主成果物の責務を越えていないかを確認します。
3. 修正が必要なら、未充足条件を満たす最小差分を特定します。
4. 修正後に根拠箇所と検証結果を再確認し、result のチェック状態を更新します。

## 6. 良い例 / 悪い例

| 観点     | 良い例                                           | 悪い例                                 |
| -------- | ------------------------------------------------ | -------------------------------------- |
| 対象特定 | result の `targets` を doc-index で解決する      | task ID や古い plan からパスを推測する |
| 完了確認 | `done_criteria` ごとに根拠を確認してチェックする | 文書を眺めただけで一括してチェックする |
| 修正範囲 | 未充足条件に必要な最小差分だけを加える           | 確定と無関係な改善を同じ作業へ混ぜる   |
| 確定判断 | 未確認項目があれば理由付きで差し戻す             | 空欄や未確認項目を残したまま承認する   |
| 証跡     | 修正内容、検証結果、判断を同じ result に記録する | 口頭確認や作業者の記憶だけに依存する   |

## 7. レビュー観点

| 観点     | 判定内容                                                     |
| -------- | ------------------------------------------------------------ |
| 追跡     | result だけで対象、完了条件、確定対象、判断結果を追跡できる  |
| 範囲     | `targets` に含まれない文書を確定作業へ混ぜていない           |
| チェック | `done_criteria` と型の確認に未チェック項目が残っていない     |
| 判断     | `ready` 昇格と確定判断が一致し、差し戻し理由が判定可能である |

## 8. 仕上げチェック

- result frontmatter に `execution: human`、`approach`、`targets` がある。
- result に `_TODO_`、未記入の判断、未処理のチェック項目が残っていない。
- 確定対象の検証が成功し、承認対象の `status` が `ready` である。
- 各 `done_criteria` に、確認した対象、実施した検証または修正、確定判断の根拠が対応している。
