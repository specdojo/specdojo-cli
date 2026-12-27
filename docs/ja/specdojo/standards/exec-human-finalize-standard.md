---
specdojo:
  id: specdojo:exec-human-finalize-standard
  type: standard
  status: ready
---

# Human Finalize 実行標準

Human Finalize Execution Standard

`execution: human` の finalize タスクを result 単体で実行・確定するための記録、対象範囲、状態更新の規範を定義します。

## 1. 目的・適用範囲

- `execution: human` かつ `approach: finalize` または `bootstrap-finalize` のタスクに適用します。
- human が確定する文書の対象範囲、検証、`ready` 昇格、差し戻しの判定基準を統一します。
- 実施手順は [[specdojo:exec-human-finalize-recipe|Human Finalize 実行レシピ]] が担い、本標準は result の記録と判定が満たす条件を定めます。

## 2. 基本方針

- human タスクでは plan を生成せず、claim 時に生成する一つの result を作業指示と確認記録の正本とします。plan との二重管理を防ぐためです。
- commit 対象は checkpoint 済み result の frontmatter から導出します。`targets` 以外に許可する範囲は [[specdojo:exec-config-guide|exec設定ガイド]] の「commit 対象の許可リスト」を正本とします。
- 承認は、「対象範囲と確定の判定基準」の該当する判定対象がすべて承認できる条件を満たす場合に限ります。

## 3. Result の規範

### 3.1. Frontmatter

必須項目と値の制約は [exec-result-frontmatter.schema.yaml](../../../specdojo/schemas/v1/exec-result-frontmatter.schema.yaml) を正本とします。次の表は、human finalize に固有の規範だけを示します。

| 項目                | 規範                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------- |
| `execution`         | `human` とする                                                                                                |
| `task_id` と `mode` | claim した schedule task と一致させる                                                                         |
| `approach`          | `finalize` または `bootstrap-finalize` とする                                                                 |
| `targets`           | 主成果物を先頭にし、確定対象となる型を続ける                                                                  |
| `status`            | claim が `in_progress` に設定する。`exec complete` と `exec block` はイベントだけを記録し、この値を更新しない |

### 3.2. 本文

- 「確認チェックリスト」には catalog の全 `done_criteria` を重複なく展開します。
- 「確認チェックリスト」には、確定対象の本文に未反映の `_CONTEXT_:` が残っていないことを含めます。残っている場合の扱いは [[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] の「文脈の目印」に従います。
- 「確定対象」には `targets` から解決した実在文書を列挙し、確認と `ready` 昇格後にチェックします。
- 「確定判断」は承認または差し戻しのどちらかを実値で記録します。`judgement` に書くのは雛形の語だけとし、補足は語の後ろの括弧か備考に書きます。差し戻しは、「差し戻し: 根拠が無い」のように区切りの記号（句点・読点・コロン・ダッシュなど）と理由が続いても、差し戻しと読み取られます。「差し戻し不要、承認」「差し戻し: 不要。承認」のように打ち消しや承認が続く文と、承認の語の後ろに括弧を使わず続けた文は読み取られません。
- `bootstrap-finalize` では型の種別別確認を追加し、対象に存在しない種別の行は削除します。

## 4. 対象範囲と確定の判定基準

| 判定対象                        | 承認できる条件                                                                                                                 | 差し戻す条件                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| `done_criteria`                 | 全項目について完成版の充足を確認した                                                                                           | 未充足または確認不能の項目が一つ以上ある             |
| 確定対象                        | `targets` の全対象を確認し、必要な `ready` 昇格を終えた                                                                        | 対象解決不能、未確認、未昇格が一つ以上ある           |
| 型（`bootstrap-finalize` のみ） | result の「型の確認」の該当項目をすべて満たしている                                                                            | 「型の確認」の該当項目に満たさないものが一つ以上ある |
| 検証                            | 整形と、[[specdojo:document-metadata-standard\|ドキュメントメタ情報標準]] の「バリデーション」が対象形式に定める検証が成功した | 必要な検証が未実施またはエラーのままである           |
| result 記録                     | チェック、判断、必要な備考が実際の結果で埋まっている                                                                           | プレースホルダ、未記入、判断とチェックの矛盾がある   |

## 5. 文書状態と記法

- 承認する場合は、確定対象の frontmatter `status` を `ready` に更新します。
- 差し戻す場合は未確定対象を `ready` に昇格させず、理由と次の行動を result に記録します。
- 確定判断が差し戻しの result があるタスクは、`exec complete` で完了を記録できません。`--force` でも記録できません。拒否の理由に、直す点の場所（result の備考）と次の操作が出ます。未充足を直して確定判断を承認に書き換えてから完了を記録します。
- 確定判断が読み取れない語、未記入（雛形のまま）、または確定用の result が無いタスクは、既定では `exec complete` が警告を出して、判定せずに完了を記録します。project の設定 `finalize.require_approval` を `true` にすると、承認と読み取れないこれらの場合も差し戻しと同じく完了を記録せず、`--force` でも記録しません。設定は [[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] の「`finalize` のキー」を参照してください。
- 直す作業がそのタスクに収まらないときは、`specdojo register add` で登録簿に起票します。登録簿の項目は自動では作られません。
- 差し戻した後に claim し直すと、同じ result を使い直します。本文と `targets` は前回の内容のまま残り、catalog から展開し直されません。
- result に書き足す既存文書への参照は `[[id|title]]` とし、表セル内では `[[id\|title]]` と記載します。claim が「確定対象」に生成するパスの表記は対象外です。
- 存在しない文書は wikilink にせず、ID またはファイル名をバッククォートで仮置きします。

## 6. 禁止事項

- 確定対象を task ID や過去の plan から推測しません。result の `targets` と食い違う文書を確定するおそれがあるためです。
- `targets` に含まれない文書を、根拠なく commit または `ready` 昇格の対象へ追加しません。
- agent 実行を human 確定の代替にしません。`ready` 昇格は human の判断ゲートだからです。決定で認めた例外として agent の名前で完了を記録する場合は、`exec complete` の `--msg` に根拠の決定と理由を書きます。理由が無ければ記録できません。

## 7. 運用・見直しルール

- result の項目を変更するときは、「Frontmatter」に示す schema、result のテンプレート（[finalize](../exec-templates/xer-human-finalize-template.md)、[bootstrap-finalize](../exec-templates/xer-human-bootstrap-finalize-template.md)）、「基本方針」に示す commit 対象の許可範囲を同時に確認します。
- `done_criteria` の展開規則を変更するときは、catalog と finalize result の対応が一対一か検証します。
- human と agent の実行境界を変更するときは、[[specdojo:exec-config-guide|exec設定ガイド]] の「agent 権限とプロンプトインジェクション対策」にある `ready` 昇格の制限とリスクの前提を見直します。
