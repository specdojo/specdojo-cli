---
specdojo:
  id: trc-requirements-to-specs
  type: project
  status: draft
  rulebook: specdojo:trc-requirements-to-specs-rulebook
  based_on: []
---

# SpecDojo トレーサビリティ（要求→仕様）

## 1. 目的と適用範囲

本書は `specdojo trace specs` が要求文書・仕様の文書・生成の設定から作る。手で直さず、生成元を直して生成し直す。

業務受入条件（`bac-*`）と、それを充足するシステム化機能（`sf-*`）・ユーザーインターフェース仕様（`clis-*`・`uis-*`・`bds-*`）の対応を示す。仕様レビューで要求漏れ・仕様漏れを見つけ、要求や仕様を変えるときに影響する相手をたどるために使う。

全要求が `未着手` なのは、どの仕様にも型付き参照（`relations.satisfies` と `@req:`）が書かれていないためであり、仕様がないことを意味しない。このため、本書だけでは対応のない要求を特定できない。「充足宣言の置き場」を決め、仕様に型付き参照を書いて生成し直し、残る `未着手` が仕様のない要求だけになれば解消する。それまでは「トレース対象の前提」の候補を手がかりにする。

対象外は次のとおり。

| 対象外                                                    | 理由                                                                                                         |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 非機能要件（`nfr-*`）とシステム受入条件（`sac-*`）        | 業務の機能要求ではなく、数値基準と受入判定は各文書で扱うため                                                 |
| 上流の業務・データ定義（`bps-*`・`cdfd-*` など）          | `bac-*` の根拠であり、要求を充足する下流の仕様と分けるため（`bps-*` は「充足宣言の置き場」が決まれば見直す） |
| YAML の成果物と、アーキテクチャ・システム設計・運用の文書 | 前者は Markdown だけを読む抽出の対象にならず、後者は機能仕様の実現と非機能要件の側で扱うため                 |
| 要求→テストの対応                                         | [[cbt-contracts\|SpecDojo 契約一覧]] とテストの tag で扱うため                                               |

## 2. トレース対象の前提

| 項目                               | 内容                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 要求の母集団                       | `bac-init`（6 件）、`bac-register-lifecycle`（9 件）、`bac-catalog-planning`（6 件）、`bac-task-execution`（9 件）、`bac-task-completion`（9 件）、`bac-reporting`（6 件）、`bac-derived-content`（6 件）、`bac-routine`（8 件）、`bac-multi-project`（6 件）、`bac-agent-config-operation`（9 件）、`bac-deprecation`（7 件）。計 81 件                                                                                                                                                                                                  |
| 母集団外の要求項目                 | なし                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 仕様の抽出範囲                     | `docs/ja/product/010-business-specs/040-user-interface-model/`、`docs/ja/product/010-business-specs/050-system-functions/`。8 件                                                                                                                                                                                                                                                                                                                                                                                                          |
| トレース単位                       | 1 要求項目に 0 件以上の仕様（1:N）。1 つの仕様は複数の要求項目を充足できる                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 対応の書き方                       | 仕様の frontmatter の `relations.satisfies` に要求文書の ID、本文に `@req:<要求文書ID>:<項目ID>`                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 生成元の版                         | `cli` の `df222625`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 対応の候補の根拠                   | [[sf-index\|システム化機能一覧]] の機能のうち、根拠とする業務仕様が共通するものと、要求文書か機能の概要が関係を示すもの。項目ごとの充足は確かめていない                                                                                                                                                                                                                                                                                                                                                                                   |
| 候補: `bac-init`                   | `SF-SETUP-01`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 候補: `bac-register-lifecycle`     | `SF-REG-01`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 候補: `bac-catalog-planning`       | `SF-PLAN-01`・`SF-PLAN-02`、必要時の plan 生成は `SF-EXEC-01`                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 候補: `bac-task-execution`         | `SF-EXEC-01`（[[sf-task-execution\|タスク実行]]）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 候補: `bac-task-completion`        | `SF-EXEC-01`・`SF-EXEC-02`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 候補: `bac-reporting`              | `SF-VIEW-01`、`bds-progress-report`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 候補: `bac-derived-content`        | `SF-VIEW-02`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 候補: `bac-routine`                | `SF-ROUT-01`・`SF-ROUT-03`、job run の記録は `SF-ROUT-02`、登録項目への反映（BAC-04）は `SF-REG-01`、タスクへの反映（BAC-05）は `SF-EXEC-01`                                                                                                                                                                                                                                                                                                                                                                                              |
| 候補: `bac-multi-project`          | `SF-EXEC-01`、プロジェクトの追加（BAC-06）は `SF-SETUP-01`・`SF-SETUP-02`                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 候補: `bac-agent-config-operation` | `SF-SETUP-02`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 候補: `bac-deprecation`            | `SF-DEPR-01`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 母集団に対応先がない仕様           | `sf-execution-guard` は [[nfr-security-safety\|機密性・安全性要件]] に属し、`uis-open-document-by-id` は索引を使う側の機能で `bac-derived-content` の範囲外                                                                                                                                                                                                                                                                                                                                                                               |
| 充足宣言の置き場                   | _UNDECIDED_: 個別の `sf-*` を作らない機能（[[prj-0001:pjr-2gd6-business-specs-reps\|PJR-2GD6]]）の型付き参照を、`sf-index` の一覧行に置くか、`bps-*`・`clis-*` にも書くか。前者は抽出範囲が今のままで済むが、判定が `sf-index` の `status` と未決事項にまとめて左右される。後者は仕様ごとに判定できるが、`bps-*` を抽出範囲に加える必要がある。`BA`・`ARC` が、型付き参照を書き始める前に決める                                                                                                                                           |
| カタログとの整合                   | _UNDECIDED_: [[prj-0001:dct-test-specs\|成果物カタログ（テスト）]] の `kind` を `generated` に変えるか、`depends_on` に母集団の `bac-*` を足すか。前者は rulebook の指定どおりで `based_on` の検査を受けなくなるが、`grade` の対象からも外れる。後者は採点を続けられるが、母集団や対応仕様が増えるたびに `depends_on` も直す。`QE`・`PM` が決める（_ASSUMPTION_: 時期は、対応仕様も `based_on` に加わる前、つまり型付き参照を書き始める前とする）。それまでは `catalog validate` を通すため、例外として生成後に `based_on` だけを空に戻す |
| ギャップの管理                     | 型付き参照の追記、充足宣言の置き場、カタログとの整合を追う登録簿の項目は未起票（2027-01-01 時点）                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 生成の確認                         | 「生成の手段」に `--check --fail-on none` を付け、終了コード 0 なら合格。`based_on` を空に戻している間は必ず 1 になるため、commit 済みの状態から `--fail-on none` で生成し直し、`git diff` の差が `based_on` だけなら合格とし、確認後に空へ戻す                                                                                                                                                                                                                                                                                           |
| 生成の手段                         | `specdojo trace specs --config docs/ja/product/080-test-specs/070-traceability/trc-requirements-to-specs.yaml`                                                                                                                                                                                                                                                                                                                                                                                                                            |

## 3. トレースマトリクス

| 要求ID                              | 要求要約                                                     | 対応仕様ID | 充足状況 | ギャップ           | 備考 |
| ----------------------------------- | ------------------------------------------------------------ | ---------- | -------- | ------------------ | ---- |
| `bac-init BAC-01`                   | 一括の初期化で稼働構成がそろい、記録して引き渡せる           | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-init BAC-02`                   | 対話の入口で段ごとに設定し、中断しても続けられる             | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-init BAC-03`                   | 事前確認では何も書き込まない                                 | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-init BAC-04`                   | 不正な条件では書き込まずに止まる                             | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-init BAC-05`                   | 既にある内容を上書きしない                                   | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-init BAC-06`                   | 途中で失敗しても、原因を除いて続けられる                     | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-register-lifecycle BAC-01`     | 起票して追跡先へ引き渡す                                     | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-register-lifecycle BAC-02`     | 根拠が足りない・保存できない起票を成立と扱わない             | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-register-lifecycle BAC-03`     | 別の project から届いた項目を仕分ける                        | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-register-lifecycle BAC-04`     | 対応結果を完了判断へ引き渡す                                 | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-register-lifecycle BAC-05`     | 不足・中断・失敗では完了にせず理由を残す                     | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-register-lifecycle BAC-06`     | 権限者が根拠を確かめて終了を判断する                         | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-register-lifecycle BAC-07`     | 終了した項目を旧結論を残して再開する                         | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-register-lifecycle BAC-08`     | 中断した実行を続きから再開する                               | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-register-lifecycle BAC-09`     | 履歴を追い、ID の不整合を記録を失わずに直す                  | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-catalog-planning BAC-01`       | 管理対象の判断から成果物カタログを確定して引き渡す           | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-catalog-planning BAC-02`       | 根拠不足・不整合・未確認の競合があるカタログは引き渡さない   | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-catalog-planning BAC-03`       | カタログと目的から戦略と Schedule を展開する                 | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-catalog-planning BAC-04`       | 再計画時に既存の実行記録を保ったまま実行状態を再構成する     | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-catalog-planning BAC-05`       | 実行区分に応じて必要な実行計画を用意し引き渡す               | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-catalog-planning BAC-06`       | 定義・判定情報・整合の不足や記法違反がある計画は確定しない   | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-task-execution BAC-01`         | タスクを一つに定めて着手する                                 | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-task-execution BAC-02`         | 着手できないタスクは着手しない                               | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-task-execution BAC-03`         | Edit の成果を検証して統合し、記録する                        | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-task-execution BAC-04`         | 作業が完了しないときは成果を進めない                         | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-task-execution BAC-05`         | 検査に通らない成果は統合しない                               | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-task-execution BAC-06`         | Review は対象を変えずに判断を残す                            | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-task-execution BAC-07`         | Finalize は人が確認して確定する                              | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-task-execution BAC-08`         | 統合できない成果は統合先を壊さず保持する                     | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-task-execution BAC-09`         | 止まった段から再開する                                       | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-task-completion BAC-01`        | 独立した評価結果を確定する                                   | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-task-completion BAC-02`        | 既存結果の再利用とコンテキスト変更を区別する                 | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-task-completion BAC-03`        | 評価できない理由を残し、完了判断を保留する                   | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-task-completion BAC-04`        | 評価中の対象変更では古い案を確定しない                       | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-task-completion BAC-05`        | 完了条件との照合を経て決定と完了を記録する                   | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-task-completion BAC-06`        | grade が良好でも未充足なら完了にしない                       | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-task-completion BAC-07`        | 鮮度不足または review 中の変更で判断を止める                 | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-task-completion BAC-08`        | 評価者が editor と同一なら警告し、設定により評価を開始しない | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-task-completion BAC-09`        | 判断・記録の権限を確認できなければ完了処理を開始しない       | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-reporting BAC-01`              | 根拠をたどれる進捗集計を PM へ渡す                           | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-reporting BAC-02`              | 確かめられない進捗を確認済みにしない                         | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-reporting BAC-03`              | 停滞の対応状況と判断待ちを区別して渡す                       | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-reporting BAC-04`              | PM が確認した報告を確定して提供する                          | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-reporting BAC-05`              | 根拠や提供条件が欠ける報告は確定・提供しない                 | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-reporting BAC-06`              | 実施した会議の決定とアクションを議事録に残す                 | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-derived-content BAC-01`        | 正本から表示と索引を得て参照する                             | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-derived-content BAC-02`        | 前提が足りない生成を成功にしない                             | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-derived-content BAC-03`        | 不適合な正本を示して後続を止める                             | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-derived-content BAC-04`        | 変更のない表示と他の処理の表示を保つ                         | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-derived-content BAC-05`        | 監視中の変更を表示と索引に反映する                           | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-derived-content BAC-06`        | 文書サイトで正本の内容を閲覧する                             | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-routine BAC-01`                | 実行すべき定義だけを起動する                                 | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-routine BAC-02`                | 誤りのある定義を推測で実行しない                             | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-routine BAC-03`                | job run を論理実行ごとに 1 件記録する                        | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-routine BAC-04`                | 登録項目へ結果を反映する                                     | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-routine BAC-05`                | Schedule のタスクへ結果を反映する                            | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-routine BAC-06`                | ほかの実行と競合するときは見送り、後で流し直す               | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-routine BAC-07`                | 失敗や部分成功の成果を失わず引き継ぐ                         | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-routine BAC-08`                | 中断や判定できない記録を推測で埋めない                       | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-multi-project BAC-01`          | 分離した作業と統合                                           | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-multi-project BAC-02`          | 重なる作業の待機と再開                                       | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-multi-project BAC-03`          | 統合失敗からの引き継ぎ                                       | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-multi-project BAC-04`          | 同期先への公開失敗と再開                                     | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-multi-project BAC-05`          | 統合後の取り込み停止と再開                                   | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-multi-project BAC-06`          | 2 件目以降のプロジェクトの追加                               | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-agent-config-operation BAC-01` | 変更要求を評価して結果を確定する                             | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-agent-config-operation BAC-02` | 評価に必要な情報が欠ければ確定しない                         | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-agent-config-operation BAC-03` | 構成案を人が判断する                                         | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-agent-config-operation BAC-04` | 境界の違反や不完全な差分は承認へ進めない                     | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-agent-config-operation BAC-05` | 承認者の判断がなければ待機する                               | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-agent-config-operation BAC-06` | 申し送りの差分を反映して実行を再開する                       | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-agent-config-operation BAC-07` | 版の更新と手作業の変更を反映する                             | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-agent-config-operation BAC-08` | 安全に反映できなければ何も変えない                           | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-agent-config-operation BAC-09` | 検証が失敗すれば業務へ戻さない                               | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-deprecation BAC-01`            | 後継のない廃止を承認して反映する                             | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-deprecation BAC-02`            | 後継の文書へ置き換える                                       | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-deprecation BAC-03`            | 判断や後継が足りなければ非推奨にしない                       | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-deprecation BAC-04`            | 非推奨の文書を保管し、旧 ID からたどる                       | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-deprecation BAC-05`            | 保管できない条件では移動前に止める                           | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-deprecation BAC-06`            | 移動後にカタログを更新できなければ完了にしない               | なし       | `未着手` | 対応する仕様がない | -    |
| `bac-deprecation BAC-07`            | 後継のない下書きを消す                                       | なし       | `未着手` | 対応する仕様がない | -    |

| 仕様ID                  | `relations.satisfies` の宣言 | ギャップ                                               |
| ----------------------- | ---------------------------- | ------------------------------------------------------ |
| bds-index               | 空                           | `relations.satisfies` が空で、どの要求を充足するか不明 |
| bds-progress-report     | 空                           | `relations.satisfies` が空で、どの要求を充足するか不明 |
| clis-exec-commands      | 空                           | `relations.satisfies` が空で、どの要求を充足するか不明 |
| clis-index              | 空                           | `relations.satisfies` が空で、どの要求を充足するか不明 |
| sf-execution-guard      | 空                           | `relations.satisfies` が空で、どの要求を充足するか不明 |
| sf-index                | 空                           | `relations.satisfies` が空で、どの要求を充足するか不明 |
| sf-task-execution       | 空                           | `relations.satisfies` が空で、どの要求を充足するか不明 |
| uis-open-document-by-id | 空                           | `relations.satisfies` が空で、どの要求を充足するか不明 |

## 4. 充足状況サマリ

| 充足状況   | 件数 |
| ---------- | ---- |
| `未着手`   | 81   |
| `一部充足` | 0    |
| `充足`     | 0    |
| 合計       | 81   |

どの要求項目にも対応しない仕様は 8 件であり、充足状況ごとの件数に含めない。

## 5. ギャップ

| 要求ID                              | 充足状況 | 理由               |
| ----------------------------------- | -------- | ------------------ |
| `bac-init BAC-01`                   | `未着手` | 対応する仕様がない |
| `bac-init BAC-02`                   | `未着手` | 対応する仕様がない |
| `bac-init BAC-03`                   | `未着手` | 対応する仕様がない |
| `bac-init BAC-04`                   | `未着手` | 対応する仕様がない |
| `bac-init BAC-05`                   | `未着手` | 対応する仕様がない |
| `bac-init BAC-06`                   | `未着手` | 対応する仕様がない |
| `bac-register-lifecycle BAC-01`     | `未着手` | 対応する仕様がない |
| `bac-register-lifecycle BAC-02`     | `未着手` | 対応する仕様がない |
| `bac-register-lifecycle BAC-03`     | `未着手` | 対応する仕様がない |
| `bac-register-lifecycle BAC-04`     | `未着手` | 対応する仕様がない |
| `bac-register-lifecycle BAC-05`     | `未着手` | 対応する仕様がない |
| `bac-register-lifecycle BAC-06`     | `未着手` | 対応する仕様がない |
| `bac-register-lifecycle BAC-07`     | `未着手` | 対応する仕様がない |
| `bac-register-lifecycle BAC-08`     | `未着手` | 対応する仕様がない |
| `bac-register-lifecycle BAC-09`     | `未着手` | 対応する仕様がない |
| `bac-catalog-planning BAC-01`       | `未着手` | 対応する仕様がない |
| `bac-catalog-planning BAC-02`       | `未着手` | 対応する仕様がない |
| `bac-catalog-planning BAC-03`       | `未着手` | 対応する仕様がない |
| `bac-catalog-planning BAC-04`       | `未着手` | 対応する仕様がない |
| `bac-catalog-planning BAC-05`       | `未着手` | 対応する仕様がない |
| `bac-catalog-planning BAC-06`       | `未着手` | 対応する仕様がない |
| `bac-task-execution BAC-01`         | `未着手` | 対応する仕様がない |
| `bac-task-execution BAC-02`         | `未着手` | 対応する仕様がない |
| `bac-task-execution BAC-03`         | `未着手` | 対応する仕様がない |
| `bac-task-execution BAC-04`         | `未着手` | 対応する仕様がない |
| `bac-task-execution BAC-05`         | `未着手` | 対応する仕様がない |
| `bac-task-execution BAC-06`         | `未着手` | 対応する仕様がない |
| `bac-task-execution BAC-07`         | `未着手` | 対応する仕様がない |
| `bac-task-execution BAC-08`         | `未着手` | 対応する仕様がない |
| `bac-task-execution BAC-09`         | `未着手` | 対応する仕様がない |
| `bac-task-completion BAC-01`        | `未着手` | 対応する仕様がない |
| `bac-task-completion BAC-02`        | `未着手` | 対応する仕様がない |
| `bac-task-completion BAC-03`        | `未着手` | 対応する仕様がない |
| `bac-task-completion BAC-04`        | `未着手` | 対応する仕様がない |
| `bac-task-completion BAC-05`        | `未着手` | 対応する仕様がない |
| `bac-task-completion BAC-06`        | `未着手` | 対応する仕様がない |
| `bac-task-completion BAC-07`        | `未着手` | 対応する仕様がない |
| `bac-task-completion BAC-08`        | `未着手` | 対応する仕様がない |
| `bac-task-completion BAC-09`        | `未着手` | 対応する仕様がない |
| `bac-reporting BAC-01`              | `未着手` | 対応する仕様がない |
| `bac-reporting BAC-02`              | `未着手` | 対応する仕様がない |
| `bac-reporting BAC-03`              | `未着手` | 対応する仕様がない |
| `bac-reporting BAC-04`              | `未着手` | 対応する仕様がない |
| `bac-reporting BAC-05`              | `未着手` | 対応する仕様がない |
| `bac-reporting BAC-06`              | `未着手` | 対応する仕様がない |
| `bac-derived-content BAC-01`        | `未着手` | 対応する仕様がない |
| `bac-derived-content BAC-02`        | `未着手` | 対応する仕様がない |
| `bac-derived-content BAC-03`        | `未着手` | 対応する仕様がない |
| `bac-derived-content BAC-04`        | `未着手` | 対応する仕様がない |
| `bac-derived-content BAC-05`        | `未着手` | 対応する仕様がない |
| `bac-derived-content BAC-06`        | `未着手` | 対応する仕様がない |
| `bac-routine BAC-01`                | `未着手` | 対応する仕様がない |
| `bac-routine BAC-02`                | `未着手` | 対応する仕様がない |
| `bac-routine BAC-03`                | `未着手` | 対応する仕様がない |
| `bac-routine BAC-04`                | `未着手` | 対応する仕様がない |
| `bac-routine BAC-05`                | `未着手` | 対応する仕様がない |
| `bac-routine BAC-06`                | `未着手` | 対応する仕様がない |
| `bac-routine BAC-07`                | `未着手` | 対応する仕様がない |
| `bac-routine BAC-08`                | `未着手` | 対応する仕様がない |
| `bac-multi-project BAC-01`          | `未着手` | 対応する仕様がない |
| `bac-multi-project BAC-02`          | `未着手` | 対応する仕様がない |
| `bac-multi-project BAC-03`          | `未着手` | 対応する仕様がない |
| `bac-multi-project BAC-04`          | `未着手` | 対応する仕様がない |
| `bac-multi-project BAC-05`          | `未着手` | 対応する仕様がない |
| `bac-multi-project BAC-06`          | `未着手` | 対応する仕様がない |
| `bac-agent-config-operation BAC-01` | `未着手` | 対応する仕様がない |
| `bac-agent-config-operation BAC-02` | `未着手` | 対応する仕様がない |
| `bac-agent-config-operation BAC-03` | `未着手` | 対応する仕様がない |
| `bac-agent-config-operation BAC-04` | `未着手` | 対応する仕様がない |
| `bac-agent-config-operation BAC-05` | `未着手` | 対応する仕様がない |
| `bac-agent-config-operation BAC-06` | `未着手` | 対応する仕様がない |
| `bac-agent-config-operation BAC-07` | `未着手` | 対応する仕様がない |
| `bac-agent-config-operation BAC-08` | `未着手` | 対応する仕様がない |
| `bac-agent-config-operation BAC-09` | `未着手` | 対応する仕様がない |
| `bac-deprecation BAC-01`            | `未着手` | 対応する仕様がない |
| `bac-deprecation BAC-02`            | `未着手` | 対応する仕様がない |
| `bac-deprecation BAC-03`            | `未着手` | 対応する仕様がない |
| `bac-deprecation BAC-04`            | `未着手` | 対応する仕様がない |
| `bac-deprecation BAC-05`            | `未着手` | 対応する仕様がない |
| `bac-deprecation BAC-06`            | `未着手` | 対応する仕様がない |
| `bac-deprecation BAC-07`            | `未着手` | 対応する仕様がない |

直し方・担当・期限は本書に書かず、プロジェクト登録簿の項目で管理する。
