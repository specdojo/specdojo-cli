---
specdojo:
  id: specdojo:deliverables-reference
  type: reference
  status: draft
  supersedes:
    - docs-contents-guide
---

# 成果物リファレンス

Deliverables Reference

SpecDojo で扱う成果物の種類、目的、推奨ファイル名、主な内容を一覧します。

**対象範囲**

- SpecDojo で扱うプロジェクト成果物とプロダクト成果物の全種別

**ここで引けるもの**

- 成果物の名称、英語名称、推奨ファイル名、目的、主な内容と、記述規則の正本である rulebook への導線
- ドキュメント名は rulebook へのリンクです。`型` 列は rulebook の frontmatter の宣言から生成し、整備済みの型を文書へのリンクで示します。凡例は ru＝rulebook、sa＝sample、te＝template、re＝recipe で、未整備は `—`、不要と宣言した型は表示しません。

**詳細の参照先**

- 成果物をどのトラックで扱うかは [トラック設計ガイド](../guides/track-design-guide.md)、rulebook・recipe・sample・template の使い分けは [[specdojo:kata-guide|型の活用ガイド]] を参照してください。
- 各成果物がどの概念（要求 / 要件 / 仕様 / 設計 / 実装）にあたるかは [要求から実装までの考え方](../philosophy/needs-to-implementation-philosophy.md) を参照してください。
- 本書の章は個別成果物を引きやすい単位（rulebook 単位）で構成しており、成果物カタログ（`dct-index.yaml`）のグループとは粒度が異なります。文書分類の正本は [ドキュメント構成ガイド](../guides/docs-structure-guide.md) です。

## 1. プロジェクト成果物

プロダクトの構築や改修時に、何を達成したいか、どの範囲を対象にするか、どの成果物をどう管理するかを関係者で共有します。
`docs/ja/projects/<project-id>` 配下で扱う主なプロジェクト成果物の目的と主な内容は以下の通りです。

### 1.1. 成果物カタログ

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [成果物カタログ索引](../rulebooks/dct-index-rulebook.md) | Deliverables Catalog Index | `dct-index` | プロジェクトで管理する成果物カタログの入口を示す | 成果物カタログ一覧、対象範囲、生成ビューへの導線 | [ru](../rulebooks/dct-index-rulebook.md) [sa](../samples/dct-index-sample.yaml) [te](../templates/dct-index-template.md) |
| [成果物カタログ](../rulebooks/dct-rulebook.md) | Deliverables Catalog | `dct-<domain>.yaml` | プロジェクト成果物の一覧と配置・派生関係をYAML正本として管理する | 成果物一覧、目的、配置先、生成元、依存関係、完了条件 | [ru](../rulebooks/dct-rulebook.md) [sa](../samples/dct-sample.yaml) — — |
| 成果物カタログ生成ビュー | Generated Deliverables Catalog View | `generated/dct-<domain>` | YAML正本から読みやすい一覧・確認用ビューを生成する | 成果物一覧、状態、担当、関連タスク、参照リンク | — |

### 1.2. 立ち上げ

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [プロジェクト概要](../rulebooks/prj-overview-rulebook.md) | Project Overview | `prj-overview` | プロジェクトの背景・目的・ゴールを共有する | 背景、目的、必要性、期待効果、前提条件 | [ru](../rulebooks/prj-overview-rulebook.md) [sa](../samples/prj-overview-sample.md) [te](../templates/prj-overview-template.md) [re](../recipes/prj-overview-recipe.md) |
| [プロジェクト憲章](../rulebooks/prj-charter-rulebook.md) | Project Charter | `prj-charter` | プロジェクトの正式な認可と権限委譲を文書化する | プロジェクトの目的、スポンサー、権限、成功条件、承認事項 | [ru](../rulebooks/prj-charter-rulebook.md) [sa](../samples/prj-charter-sample.md) [te](../templates/prj-charter-template.md) [re](../recipes/prj-charter-recipe.md) |
| [ステークホルダー登録簿](../rulebooks/prj-stakeholder-register-rulebook.md) | Stakeholder Register | `prj-stakeholder-register` | 関係者の役割・関心・影響度を整理する | 関係者一覧、役割、期待、影響度、コミュニケーション上の留意点 | [ru](../rulebooks/prj-stakeholder-register-rulebook.md) [sa](../samples/prj-stakeholder-register-sample.md) [te](../templates/prj-stakeholder-register-template.md) [re](../recipes/prj-stakeholder-register-recipe.md) |

### 1.3. プロジェクト定義

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [プロジェクトスコープ](../rulebooks/prj-scope-rulebook.md) | Project Scope | `prj-scope` | 対象範囲と対象外を明確にする | 対象業務、対象システム、対象期間、スコープ外 | [ru](../rulebooks/prj-scope-rulebook.md) [sa](../samples/prj-scope-sample.md) [te](../templates/prj-scope-template.md) [re](../recipes/prj-scope-recipe.md) |
| [成功基準と受入条件](../rulebooks/prj-success-criteria-and-acceptance-criteria-rulebook.md) | Success Criteria and Acceptance Criteria | `prj-success-criteria-and-acceptance-criteria` | プロジェクト成功の判定基準と受入条件を明確化する | 成功指標、完了定義、受入条件、判定方法、承認者 | [ru](../rulebooks/prj-success-criteria-and-acceptance-criteria-rulebook.md) [sa](../samples/prj-success-criteria-and-acceptance-criteria-sample.md) [te](../templates/prj-success-criteria-and-acceptance-criteria-template.md) [re](../recipes/prj-success-criteria-and-acceptance-criteria-recipe.md) |
| [前提・制約・依存関係](../rulebooks/prj-assumptions-constraints-dependencies-rulebook.md) | Assumptions, Constraints and Dependencies | `prj-assumptions-constraints-dependencies` | 実行上の前提条件・制約事項・外部依存を明示する | 前提条件、制約事項、依存先、影響、対応方針 | [ru](../rulebooks/prj-assumptions-constraints-dependencies-rulebook.md) [sa](../samples/prj-assumptions-constraints-dependencies-sample.md) [te](../templates/prj-assumptions-constraints-dependencies-template.md) [re](../recipes/prj-assumptions-constraints-dependencies-recipe.md) |
| [プロジェクト課題と解決アプローチ](../rulebooks/prj-issues-and-approach-rulebook.md) | Project Issues and Approach | `prj-issues-and-approach` | 主要課題と解決方針を整理する | 課題一覧、原因、解決策候補、選択したアプローチと理由 | [ru](../rulebooks/prj-issues-and-approach-rulebook.md) [sa](../samples/prj-issues-and-approach-sample.md) [te](../templates/prj-issues-and-approach-template.md) [re](../recipes/prj-issues-and-approach-recipe.md) |
| [代替案比較](../rulebooks/prj-comparison-of-alternatives-rulebook.md) | Comparison of Alternatives | `prj-comparison-of-alternatives` | 複数案を比較し、採択理由を残す | 比較対象、評価観点、メリット・デメリット、採択案、採択理由 | [ru](../rulebooks/prj-comparison-of-alternatives-rulebook.md) [sa](../samples/prj-comparison-of-alternatives-sample.md) [te](../templates/prj-comparison-of-alternatives-template.md) [re](../recipes/prj-comparison-of-alternatives-recipe.md) |

### 1.4. 現状

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| 現状定義 | Current State Definition | `040-current-state/` | 導入・変更前の状態を定義し、比較の基準を固定する | 現行の業務・システム・運用の対象範囲、前提、参照元、凍結時点 | — |

現状の定義については、`010-business-specs` などの子ディレクトリを切り、プロダクトドキュメントと同様の構成で管理することを推奨します。既存プロダクトがない初期開発でも、現行業務・手作業・外部システム・運用実態を必要な範囲で記録できます。現状として必要な成果物だけを作成し、プロダクトドキュメントへ混在させません。対象はプロジェクトごとに異なるため、固定の `dct-current-state-template.yaml` は提供せず、必要なプロダクト成果物のカタログ項目を選んで `dct-current-state.yaml` を定義します。

### 1.5. 影響調査

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [影響調査（業務）](../rulebooks/imp-business-rulebook.md) | Impact Analysis (Business) | `imp-business` | 変更要求が業務へ与える影響を整理する | 影響対象業務、変更要否、影響度、対応方針、未解決事項 | [ru](../rulebooks/imp-business-rulebook.md) [sa](../samples/imp-business-sample.md) — — |
| [影響調査（データ）](../rulebooks/imp-data-rulebook.md) | Impact Analysis (Data) | `imp-data` | 変更要求がデータへ与える影響を整理する | 影響対象データ、変更要否、影響度、対応方針、未解決事項 | [ru](../rulebooks/imp-data-rulebook.md) [sa](../samples/imp-data-sample.md) — — |
| [影響調査（I/F）](../rulebooks/imp-interface-rulebook.md) | Impact Analysis (Interface) | `imp-interface` | 変更要求がインターフェースへ与える影響を整理する | 影響対象I/F、変更要否、影響度、対応方針、未解決事項 | [ru](../rulebooks/imp-interface-rulebook.md) [sa](../samples/imp-interface-sample.md) — — |
| [影響調査（テスト）](../rulebooks/imp-test-rulebook.md) | Impact Analysis (Test) | `imp-test` | 変更要求がテストへ与える影響を整理する | 影響対象テスト、変更要否、影響度、対応方針、未解決事項 | [ru](../rulebooks/imp-test-rulebook.md) [sa](../samples/imp-test-sample.md) — — |
| [影響調査（運用）](../rulebooks/imp-operations-rulebook.md) | Impact Analysis (Operations) | `imp-operations` | 変更要求が運用へ与える影響を整理する | 影響対象運用、変更要否、影響度、対応方針、未解決事項 | [ru](../rulebooks/imp-operations-rulebook.md) [sa](../samples/imp-operations-sample.md) |

トレーサビリティは独立した成果物カテゴリとしません。各成果物のIDと型付き参照を正本とし、要求から仕様・テストへの対応表や未充足項目は必要に応じて `controls/generated/traceability/` へ派生ビューとして出力します。

### 1.6. 移行計画

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [移行計画](../rulebooks/mip-index-rulebook.md) | Migration Plan | `mip-index` | 変更対象の移行方針と全体計画を定義し、切替リスクを管理する | 移行範囲、移行方式、体制、スケジュール、リスクと対策 | [ru](../rulebooks/mip-index-rulebook.md) [sa](../samples/mip-index-sample.md) — — |
| [データ移行設計](../rulebooks/dmd-index-rulebook.md) | Data Migration Design | `dmd-index`, `dmd-<term>` | データ移行の設計内容を定義し、移行時の整合性を確保する | 移行対象データ、変換方針、マッピング、検証方法、ロールバック方針 | [ru](../rulebooks/dmd-index-rulebook.md) [sa](../samples/dmd-index-sample.md) — — |
| [移行テスト計画（リハーサル計画）](../rulebooks/mtp-rulebook.md) | Migration Test Plan | `mtp-index`, `mtp-<term>` | 移行リハーサルの実施計画を定義し、切替前に妥当性を検証する | テスト範囲、シナリオ、環境、判定基準、是正計画 | [ru](../rulebooks/mtp-rulebook.md) [sa](../samples/mtp-sample.md) — — |
| [カットオーバー計画（本番切替手順）](../rulebooks/cop-index-rulebook.md) | Cutover Plan | `cop-index`, `cop-<term>` | 本番切替の手順を定義し、停止時間と障害リスクを最小化する | 切替手順、実施順序、判定ポイント、エスカレーション、切戻し手順 | [ru](../rulebooks/cop-index-rulebook.md) [sa](../samples/cop-index-sample.md) — — |
| [運用切替計画（ハイパーケア含む）](../rulebooks/otp-index-rulebook.md) | Operations Transition Plan | `otp-index`, `otp-<term>` | 切替後の運用移管計画を定義し、安定稼働へ移行する | 運用引継ぎ、体制、監視強化期間、問い合わせ対応、安定化完了条件 | [ru](../rulebooks/otp-index-rulebook.md) [sa](../samples/otp-index-sample.md) — — |

### 1.7. プロジェクトマネジメント

プロジェクトの計画・管理・実行に関するドキュメントです。

#### 1.7.1. 管理計画

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [プロジェクト管理計画](../rulebooks/pm-plan-rulebook.md) | Project Management Plan | `pm-plan` | プロジェクト全体の管理方針・プロセスを定義する | スコープ管理、スケジュール管理、コスト管理、品質管理、リスク管理、コミュニケーション管理の方針 | [ru](../rulebooks/pm-plan-rulebook.md) [sa](../samples/pm-plan-sample.md) [te](../templates/pm-plan-template.md) [re](../recipes/pm-plan-recipe.md) |
| [コミュニケーション計画](../rulebooks/pm-communication-plan-rulebook.md) | Communication Plan | `pm-communication-plan` | 報告・連絡・会議体の計画を定義する | 報告頻度、会議体一覧、連絡系統、エスカレーションルール | [ru](../rulebooks/pm-communication-plan-rulebook.md) [sa](../samples/pm-communication-plan-sample.md) [te](../templates/pm-communication-plan-template.md) [re](../recipes/pm-communication-plan-recipe.md) |
| [品質管理計画](../rulebooks/pm-quality-management-plan-rulebook.md) | Quality Management Plan | `pm-quality-management-plan` | 品質目標・レビュー方針・品質基準を定義する | 品質目標、レビュープロセス、品質メトリクス、検査基準 | [ru](../rulebooks/pm-quality-management-plan-rulebook.md) [sa](../samples/pm-quality-management-plan-sample.md) [te](../templates/pm-quality-management-plan-template.md) [re](../recipes/pm-quality-management-plan-recipe.md) |

#### 1.7.2. 組織体制

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [組織とロールの定義](../rulebooks/pm-organization-rulebook.md) | Organization and Role Definition | `pm-organization` | プロジェクトの体制・関係者構造・意思決定構造を明確にする | プロジェクト全体の体制図、チーム構成、ロール構成 | [ru](../rulebooks/pm-organization-rulebook.md) [sa](../samples/pm-organization-sample.md) [te](../templates/pm-organization-template.md) [re](../recipes/pm-organization-recipe.md) |
| [ロール定義](../rulebooks/pm-roles-rulebook.md) | Role Definition | `pm-roles.yaml` | プロジェクトで利用するロールを機械処理しやすい形で定義する | ロールコード、ロール名、責務、権限 | [ru](../rulebooks/pm-roles-rulebook.md) [sa](../samples/pm-roles-sample.yaml) [te](../templates/pm-roles-template.yaml) [re](../recipes/pm-roles-recipe.md) |
| [メンバー定義](../rulebooks/pm-members-rulebook.md) | Member Definition | `pm-members.yaml` | 人間メンバーとロールの対応を管理する | 人間メンバー、所属、担当ロール、連絡先、稼働条件 | [ru](../rulebooks/pm-members-rulebook.md) [sa](../samples/pm-members-sample.yaml) [te](../templates/pm-members-template.yaml) [re](../recipes/pm-members-recipe.md) |
| [RACI](../rulebooks/pm-raci-rulebook.md) | RACI | `pm-raci` | 作業や成果物に対する責任分担マトリクスを定義する | 成果物ごとの RACI マトリクス | [ru](../rulebooks/pm-raci-rulebook.md) [sa](../samples/pm-raci-sample.md) [te](../templates/pm-raci-template.md) [re](../recipes/pm-raci-recipe.md) |

#### 1.7.3. 管理台帳・管理ビュー

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [プロジェクト登録簿](../rulebooks/pjr-rulebook.md) | Project Register | `pjr-index`, `pjr-<NNNN>-<term>` | リスク・課題・変更要求・意思決定などの統合管理台帳を正本として管理する | 登録項目ID、種別、タイトル、優先度、担当、期限、ステータス、関連成果物 | [ru](../rulebooks/pjr-rulebook.md) |
| 台帳ビュー | Project Register View | `pjr-views` | プロジェクト登録簿から状態別・優先度別・担当者別の補助ビューを生成する | 未完了項目、状態別一覧、優先度別一覧、担当者別一覧 | — |
| [リスク登録簿](../rulebooks/pm-risk-register-rulebook.md) | Risk Register | `pm-risk-register` | `type=risk` の登録項目を抽出してリスク管理ビューを提供する | リスク ID、発生確率、影響度、対応策、担当、ステータス | [ru](../rulebooks/pm-risk-register-rulebook.md) [sa](../samples/pm-risk-register-sample.md) [te](../templates/pm-risk-register-template.md) — |
| [課題ログ](../rulebooks/pm-issue-log-rulebook.md) | Issue Log | `pm-issue-log` | `type=issue` の登録項目を抽出して課題管理ビューを提供する | 課題 ID、発生日、内容、優先度、対応策、担当、期限、ステータス | [ru](../rulebooks/pm-issue-log-rulebook.md) [sa](../samples/pm-issue-log-sample.md) [te](../templates/pm-issue-log-template.md) — |
| [変更要求ログ](../rulebooks/pm-change-request-log-rulebook.md) | Change Request Log | `pm-change-request-log` | `type=change-request` の登録項目を抽出して変更要求ビューを提供する | 変更 ID、要求内容、影響範囲、審査結果、決定日 | [ru](../rulebooks/pm-change-request-log-rulebook.md) [sa](../samples/pm-change-request-log-sample.md) [te](../templates/pm-change-request-log-template.md) — |
| 決定ログ | Decision Log | `pm-decision-log` | `type=decision` の登録項目を抽出して意思決定ビューを提供する | 背景、決定した内容、検討した選択肢、採択理由、影響範囲 | — |

登録簿の運用手順は [登録簿運用ガイド](../guides/register-operation-guide.md) を参照します。

#### 1.7.4. レポート

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [進捗報告](../rulebooks/pr-rulebook.md) | Progress Report | `pr-<yyyy-mm-dd>-<nn>` | 定期的な進捗状況を報告する | 報告期間、完了タスク、遅延・リスク、次期予定、課題・依頼事項 | [ru](../rulebooks/pr-rulebook.md) [sa](../samples/pr-sample.md) |
| [議事録](../rulebooks/mm-rulebook.md) | Meeting Minutes | `mm-<yyyy-mm-dd>-<nn>` | 会議の決定事項・アクションを記録する | 会議名、日時、参加者、議題、決定事項、アクションアイテム | [ru](../rulebooks/mm-rulebook.md) [sa](../samples/mm-sample.md) |

#### 1.7.5. Schedule

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| マイルストーン定義 | Milestones Definition | `sch-milestones.yaml` | プロジェクト全体のマイルストーンを定義する | マイルストーン名、期日、判定基準（YAML 形式） | — |
| 共通デフォルト設定 | Schedule Defaults | `sch-defaults.yaml` | Schedule 共通のカレンダー・開始日などを定義する | カレンダー、タイムゾーン、開始日、既定設定 | — |
| トラック別Schedule定義 | Schedule Track Definition | `sch-track-<track>.yaml` | トラックごとのタスク・マイルストーンを定義する | タスク、開始日、終了日、依存関係、担当、実行形態 | — |
| トラック別タスク生成戦略 | Schedule Strategy Definition | `sch-strategy-<track>.yaml` | トラックごとのタスク生成戦略を定義する | 対象カタログ、生成フェーズ、担当ルール、依存補完 | — |

Schedule 定義全体の記述ルールは [スケジュール作成ルール](../rulebooks/sch-rulebook.md)、設計の考え方は [Schedule設計ガイド](../guides/schedule-design-guide.md) を参照します。

#### 1.7.6. 実行管理

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| タスク実行ワークスペース | Task Execution Workspace | `execution/exec/` | `specdojo` コマンドによるタスク実行とイベント記録を管理する | タスク定義、実行結果、イベントログ、実行ロック | — |
| 自動生成成果物 | Generated Artifacts | `execution/generated/` | タスク実行結果から自動生成された成果物を出力する | 生成されたドキュメント、レポート、ブリーフ、実行状態 | — |

## 2. プロダクト成果物

SpecDojo で扱うプロダクト成果物（`docs/ja/product/` 配下、または各プロジェクトが変更対象とするプロダクト文書）の目的と主な内容は以下のとおりです。

### 2.1. 業務仕様

業務仕様は、[三要素分析法](https://dbc.in.coocan.jp/methodology.html)（データフロー図を頂点に、データモデル・業務モデル・インターフェースモデルの3要素で業務とシステムを分析・設計する方法論）に基づいて構成しています。現行の業務やあるべき業務を概念的なモデルとして整理・可視化し、各要素とドキュメントとの関係は次のとおりです。

本体系では、外部システムとのインターフェースを扱う「外部I/F仕様」と区別するため、三要素分析法のインターフェースモデルを「ユーザーインターフェースモデル」と呼びます。

```mermaid
flowchart
  %% subgraph の direction は矢印の向き。中のノードは矢印でつながっていないため、LR で縦に積まれる
  subgraph データフロー
    概念データフロー図[概念データフロー図]
  end

  subgraph データモデル
    direction LR
    業務データ辞書[業務データ辞書]
    概念クラス図[概念クラス図]
    ステータス定義[ステータス定義<br>状態一覧・状態遷移図]
  end

  subgraph 業務モデル
    direction LR
    業務プロセス仕様[業務プロセス仕様]
    ビジネスルール[ビジネスルール]
    業務イベント一覧[業務イベント一覧]
  end

  subgraph userInterfaceModelGroup[ユーザーインターフェースモデル]
    direction LR
    画面仕様[画面仕様]
    帳票仕様[帳票仕様]
  end

  subgraph supportingDeliverables[システム化機能と用語集]
    direction LR
    システム化機能一覧[システム化機能一覧]
    用語集定義[用語集]
  end

  データフロー --> データモデル
  データフロー --> 業務モデル
  データフロー --> userInterfaceModelGroup
  業務モデル --> supportingDeliverables
  データモデル --> supportingDeliverables
  userInterfaceModelGroup --> supportingDeliverables
```

システム化機能と用語集は、図の可読性のため同じ枠内に表示していますが、成果物カタログではそれぞれ独立したdomainとして管理します。

#### 2.1.1. データフロー

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [概念データフロー図](../rulebooks/cdfd-rulebook.md) | Conceptual Data Flow Diagram | `cdfd-<group>` | 一つのプロセスグループに属する領域内部と領域間の流れを可視化し、グループ外との責任境界を定義する | 対象プロセス領域、内部プロセス、情報・物の流れ、起点イベント、データストア、主要例外、STSD 参照、グループ外委譲 | [ru](../rulebooks/cdfd-rulebook.md) [sa](../samples/cdfd-sample.md) [te](../templates/cdfd-template.md) [re](../recipes/cdfd-recipe.md) |
| [概念データフロー図（ユースケース別）](../rulebooks/cdfd-uc-rulebook.md) | Conceptual Data Flow Diagram (Use Case) | `cdfd-uc-<topic>` | 複数のプロセスグループをまたぐ一つの業務について、グループ間の順序と引き渡し条件を定義する | ケース ID、開始・終了条件、参加グループ、引き渡す情報と条件、関連データストア、例外時の戻り先、プロセスグループ別 CDFD 参照 | [ru](../rulebooks/cdfd-uc-rulebook.md) [sa](../samples/cdfd-uc-sample.md) [te](../templates/cdfd-uc-template.md) [re](../recipes/cdfd-uc-recipe.md) |

#### 2.1.2. データモデル

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [業務データ辞書 / 業務データ辞書](../rulebooks/bdd-rulebook.md) | Business Data Dictionary | `bdd-<term>` | データの意味や構造に関する共通理解を作る | 業務上の管理単位（エンティティ）とその属性（項目）の論理名・物理名・説明・制約 など | [ru](../rulebooks/bdd-rulebook.md) [sa](../samples/bdd-sample.yaml) |
| [業務データ辞書 / 概念データストア定義](../rulebooks/cdsd-rulebook.md) | Conceptual Data Store Definition | `cdsd-<term>` | 概念データストア（情報の保管場所）を一覧で定義する | データストア名、対応プロセス、内容、更新タイミング、粒度、主な用途 など | [ru](../rulebooks/cdsd-rulebook.md) [sa](../samples/cdsd-sample.md) |
| [業務データ辞書 / 保管場所定義](../rulebooks/sld-rulebook.md) | Storage Location Definition | `sld-<term>` | 業務対象となる物の物理的な保管場所を一覧で定義する | 保管場所名、保管対象、内容・目的、関連プロセス、管理頻度 など | [ru](../rulebooks/sld-rulebook.md) [sa](../samples/sld-sample.md) |
| [業務データ辞書 / ステータス定義](../rulebooks/stsd-rulebook.md) | Status Definition | `stsd-<term>` | 業務上のエンティティが取り得る状態と状態間の遷移を一文書で定義する | 対象、状態名、通称、意味、成立条件、管理場所、状態遷移図、イベント、遷移条件など | [ru](../rulebooks/stsd-rulebook.md) [sa](../samples/stsd-sample.md) [te](../templates/stsd-template.md) [re](../recipes/stsd-recipe.md) |
| [業務データ辞書 / 分類一覧](../rulebooks/cdt-rulebook.md) | Code Table | `cdt-<term>` | 業務上の分類（カテゴリ、種別、区分など）を一覧で定義する | 分類定義名、種別、分類名、説明など | [ru](../rulebooks/cdt-rulebook.md) [sa](../samples/cdt-sample.md) |
| [概念クラス図](../rulebooks/ccd-mermaid-rulebook.md) | Conceptual Class Diagram | `ccd-<term>` | 業務上のエンティティ関係を図で定義する | 商品・在庫・発注・店舗などの概念と属性、関連（継承/親子/参照） など | [ru](../rulebooks/ccd-mermaid-rulebook.md) [sa](../samples/ccd-sample.md) |

#### 2.1.3. 業務モデル

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [業務プロセス仕様](../rulebooks/bps-rulebook.md) | Business Process Specification | `bps-<term>` | 業務プロセスの処理内容を定義する | 業務プロセス概要、トリガー、前提、入力、処理、出力 など | [ru](../rulebooks/bps-rulebook.md) [sa](../samples/bps-sample.md) [te](../templates/bps-template.md) [re](../recipes/bps-recipe.md) |
| [ビジネスルール](../rulebooks/br-rulebook.md) | Business Rule | `br-<term>` | 複数プロセスから参照される横断的な判断を定義する | ルール概要、入力、ルール、出力、例外 など | [ru](../rulebooks/br-rulebook.md) [sa](../samples/br-sample.md) [te](../templates/br-template.md) [re](../recipes/br-recipe.md) |
| [業務イベント / 業務イベント仕様 全体構成](../rulebooks/bes-index-rulebook.md) | Business Event Specification Index | `bes-index` | 業務上で発生する主要なイベントを一覧で定義する | イベントID、イベント名、何が起きたか、いつ、発生条件 など | [ru](../rulebooks/bes-index-rulebook.md) [sa](../samples/bes-index-sample.md) |
| [業務イベント / 業務イベント仕様](../rulebooks/bes-rulebook.md) | Business Event Specification | `bes-<term>` | 業務上で発生する主要なイベントを個別に定義する | イベントID、イベント名、何が起きたか、いつ、発生条件 など | [ru](../rulebooks/bes-rulebook.md) [sa](../samples/bes-sample.md) [te](../templates/bes-template.md) [re](../recipes/bes-recipe.md) |

#### 2.1.4. ユーザーインターフェースモデル

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [画面仕様](../rulebooks/uis-rulebook.md) | UI Specification | `uis-<term>` | 業務ユーザー視点の画面の利用目的や表示項目、操作を定義する | 画面概要、利用目的、表示項目、操作、遷移、エラー表示 など | [ru](../rulebooks/uis-rulebook.md) [sa](../samples/uis-sample.md) |
| [CLI仕様](../rulebooks/clis-rulebook.md) | CLI Specification | `clis-<term>` | 利用者視点での CLI コマンド群の利用目的や操作の流れ、出力・エラーを定義する | 概要、利用目的、操作の流れ、操作とコマンド参照、出力・生成ファイルの要点、終了コードとエラー表示・利用者の次の手 など | [ru](../rulebooks/clis-rulebook.md) [sa](../samples/clis-sample.md) |
| [帳票仕様](../rulebooks/bds-rulebook.md) | Business Document Specification | `bds-<term>` | 業務ユーザー視点の帳票の利用目的や表示項目を定義する | 帳票概要、利用目的、表示項目、出力タイミング など | [ru](../rulebooks/bds-rulebook.md) [sa](../samples/bds-sample.md) |

#### 2.1.5. システム化機能

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [システム化機能一覧 / 全体構成](../rulebooks/sf-index-rulebook.md) | System Functions Index | `sf-index` | システムで実現する機能の全体構成と一覧を定義する | 機能ID、機能名、概要、関連プロセス、関連仕様ID など | [ru](../rulebooks/sf-index-rulebook.md) [sa](../samples/sf-index-sample.md) |
| [システム化機能（個別）](../rulebooks/sf-rulebook.md) | System Function | `sf-<term>` | 個別のシステム化機能の目的、業務プロセス・画面との対応、処理要件を定義する | 機能目的・概要、業務プロセス・画面との対応、入出力・前提条件、処理要件、非機能制約、操作手順・コマンド参照、検証観点 | [ru](../rulebooks/sf-rulebook.md) [sa](../samples/sf-sample.md) |

#### 2.1.6. 用語集

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [用語集](../rulebooks/gl-rulebook.md) | Glossary | `gl-<domain>` | 用語の意味を統一的に定義する | 用語、定義、別名、分類、関連用語 など | [ru](../rulebooks/gl-rulebook.md) [sa](../samples/gl-sample.yaml) |

### 2.2. 外部I/F仕様

#### 2.2.1. ドキュメント一覧と概要

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [外部システムI/F一覧](../rulebooks/ifx-index-rulebook.md) | External System Interface | `ifx-index.yaml` | 外部システムとの連携を一覧(YAML)で定義する | 連携名、連携元、連携先（外部システム）、伝送方式、フォーマット、タイミング | [ru](../rulebooks/ifx-index-rulebook.md) [sa](../samples/ifx-index-sample.yaml) [te](../templates/ifx-index-template.yaml) [re](../recipes/ifx-index-recipe.md) |
| [外部API仕様](../rulebooks/ifx-api-rulebook.md) | External API Specification | `ifx-api-<term>.yaml` | 外部システムとのAPI連携をOpenAPI形式(YAML)で定義する | エンドポイント、HTTPメソッド、リクエスト／レスポンス、ステータスコード | [ru](../rulebooks/ifx-api-rulebook.md) [sa](../samples/ifx-api-sample.yaml) |
| [外部ファイル連携仕様](../rulebooks/ifx-file-rulebook.md) | External File Exchange Specification | `ifx-file-<term>.yaml` | 外部システムとのファイル連携をYAMLで定義する | ファイル形式、伝送方法、スケジュール、ファイル項目一覧 | [ru](../rulebooks/ifx-file-rulebook.md) [sa](../samples/ifx-file-sample.yaml) |
| [外部メッセージ仕様](../rulebooks/ifx-msg-rulebook.md) | External Message Specification | `ifx-msg-<term>.yaml` | 他システムとのイベント／キューのメッセージ連携をAsyncAPI + CloudEvents(YAML)で定義する | チャネル名、メッセージ構造、エンドポイント、プロトコル | [ru](../rulebooks/ifx-msg-rulebook.md) [sa](../samples/ifx-msg-sample.yaml) |
| [外部コマンド連携仕様](../rulebooks/ifx-cmd-rulebook.md) | External Command Interface Specification | `ifx-cmd-<term>.yaml` | 外部CLIコマンドの起動契約をYAMLで定義する | コマンド名、正本参照、入出力ストリーム、入出力ファイル、副作用、終了コード、エラー処理 | [ru](../rulebooks/ifx-cmd-rulebook.md) [sa](../samples/ifx-cmd-sample.yaml) [te](../templates/ifx-cmd-template.yaml) [re](../recipes/ifx-cmd-recipe.md) |

### 2.3. アーキテクチャ

#### 2.3.1. C4（構造・依存関係）

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [C4コンテキスト図](../rulebooks/cxd-rulebook.md) | C4 Context Diagram | `cxd-<context>` | 対象システムと「境界外」の人・外部システムとの関係を俯瞰的に定義する | ユーザー、外部システム、本システムの関係図 | [ru](../rulebooks/cxd-rulebook.md) [sa](../samples/cxd-sample.md) [te](../templates/cxd-template.md) [re](../recipes/cxd-recipe.md) |
| [C4コンテナ図](../rulebooks/cnd-rulebook.md) | C4 Container Diagram | `cnd-<container>` | 対象システムを主要実行/配備単位に分割し、利用者・外部システム・データストアとの関係を定義する | Webアプリ、API、バッチ、DB、メッセージ基盤など | [ru](../rulebooks/cnd-rulebook.md) [sa](../samples/cnd-sample.md) [te](../templates/cnd-template.md) [re](../recipes/cnd-recipe.md) |
| [C4コンポーネント図](../rulebooks/cpd-rulebook.md) | C4 Component Diagram | `cpd-<component>` | 対象コンテナ内の主要コンポーネントに分解し、外部要素との関係を定義 | 人/ロール、対象コンテナ境界、DB、外部システムなど、と主要コンポーネントとの依存関係 | [ru](../rulebooks/cpd-rulebook.md) [sa](../samples/cpd-sample.md) [te](../templates/cpd-template.md) [re](../recipes/cpd-recipe.md) |

#### 2.3.2. インフラ・技術選定（実行基盤）

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [インフラ構成図](../rulebooks/ifd-mermaid-rulebook.md) | Infrastructure Diagram | `ifd-<term>` | インフラの論理的な境界（環境 / ネットワーク / ゾーン）と、主要コンポーネント間の通信の流れを定義する | 実行環境、ネットワーク、論理ゾーン、Webアプリ、API Server、DB など | [ru](../rulebooks/ifd-mermaid-rulebook.md) [sa](../samples/ifd-sample.md) [te](../templates/ifd-template.md) [re](../recipes/ifd-recipe.md) |
| [技術スタック一覧](../rulebooks/tsd-rulebook.md) | Technology Stack Definition | `tsd-<term>` | システムで採用する技術（言語、フレームワーク、DB、メッセージ基盤、キャッシュ等）を、一覧として定義する | プログラミング言語、フレームワーク、ミドルウェア など | [ru](../rulebooks/tsd-rulebook.md) [sa](../samples/tsd-sample.md) [re](../recipes/tsd-recipe.md) |

### 2.4. システム設計

システム設計は **“コードに寄せる（Code as Spec）”** 方針とし、設計ドキュメントは最小限に留めます。
本章では、実装詳細を文章で重複させず、以下のみを扱います。

- **System Design Index**：設計のSSOT（OpenAPI / AsyncAPI / migration / job定義 / config schema 等）への導線
- **System Design Critical Flows**：事故や仕様誤解の原因になりやすい“重要フロー”だけを少数（最大5件）定義
- **System Design Cross-cutting Policy**：エラー・冪等・リトライ・監査・トレーシング等の横断ルール（実装の共通前提）
- **Design System Specification**：画面をまたぐ GUI のデザインの決まり。既存のトークンや部品の正本は参照する

#### 2.4.1. ドキュメント一覧と概要（最小構成）

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| 全体構成（リンク集） | System Design Index | `sysd-index` | システム設計のSSOTへの導線を1箇所に集約し、設計情報を迷子にしない | 内部API定義（OpenAPI等）/イベント定義（AsyncAPI等）/DBスキーマ（migration等）/バッチ定義（workflow/cron等）/設定スキーマ（config schema等）/コード配置規約（モジュール境界） | — |
| 重要フロー | System Design Critical Flows | `sysd-critical-flows` | “読まないと事故る”フローだけを可視化し、実装・テスト・運用の共通理解を作る | 最大5フロー（冪等/補償/非同期/順序/整合性/外部I/F障害など）について、境界・永続化点・再実行性・失敗時挙動を図または箇条書きで定義 | — |
| 横断ルール | System Design Cross-cutting Policy | `sysd-cross-cutting-policy` | 実装全体に影響する共通ルールをSSOT化し、各所の実装ブレを防ぐ | エラー形式/例外分類、タイムアウト・リトライ、冪等キー、トランザクション境界、ログ/監査ログ、トレーシング、セキュリティ（認証・認可の実装原則）、バージョニング、設定の上書き階層 | — |
| [[specdojo:dss-rulebook\|デザインシステム]] | Design System Specification | `dss-<term>`（既定: `dss-common`） | GUI の見た目と操作時の表現を揃え、操作性目標を満たす設計の決まりを定める | デザイントークン、部品の使い方、レイアウトの型、状態表示、アクセシビリティ、正本への参照、検証方法 | [ru](../rulebooks/dss-rulebook.md) [sa](../samples/dss-sample.md) |

DSS の成果物は `docs/ja/product/040-system-design/` へ置きます。画面ごとの目的・項目・操作・遷移は UIS、測れる操作性目標は NFR が持ちます。ワイヤーフレームは文書として保守せず、UIS と DSS から試作を作ってプロダクトのリポジトリに置きます。

> 補足：従来の「実装データフロー図／実装クラス図／DB論理・物理／実装画面仕様／内部I/F／バッチ設計／設定一覧」は、
> **“SSOTをコード（定義ファイル）に寄せる”** 方針により、個別ドキュメントとしては作りません。
> 必要な場合は **SYSD Index（リンク集）から一次情報へ到達**できる状態を維持します。

カテゴリ別に何を SSOT とし、何を個別ドキュメントとして書かないかの判断基準は [システム設計-全体構成 作成ルール](../rulebooks/sysd-index-rulebook.md) の `カテゴリ別の書き分け方針` を正本とします。

### 2.5. 実装

実装の段の型は、agent が実装の直前に読むコーディング規約の 1 種類だけとします。実装の設計書は置かず、モジュールの分け方やコンポーネントの境界はアーキテクチャとシステム設計で、使う言語・ライブラリは技術スタック一覧で決めます。

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [[specdojo:cdr-rulebook\|コーディング規約（agent 向け instructions）]] | Coding Rules (Agent Instructions) | `.github/instructions/<言語>.instructions.md` | 言語・枠組みごとの書き方と検証を 1 つの正本に定め、環境別のラッパーから agent に読ませる | 基本方針、モジュールと import、型、エラー処理、命名、テストと検証のコマンド、禁止事項 | [ru](../rulebooks/cdr-rulebook.md) [sa](../samples/cdr-sample.md) [te](../templates/cdr-template.md) |

### 2.6. 業務受入条件

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [業務受入条件](../rulebooks/bac-rulebook.md) | Business Acceptance Criteria | `bac-<term>` | 業務として受け入れ可能であることを示す条件を定義する | 業務シナリオ、受入条件、前提、操作、期待結果 など | [ru](../rulebooks/bac-rulebook.md) [sa](../samples/bac-sample.md) [te](../templates/bac-template.md) [re](../recipes/bac-recipe.md) |

### 2.7. 非機能要件

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [非機能要件](../rulebooks/nfr-index-rulebook.md) | Non-Functional Requirements | `nfr-index` | 非機能要件を8カテゴリに分冊管理し、測定可能・検証可能な形で一元化する | 信頼性、可用性、保守性、完全性、機密性・安全性、性能、運用、操作性（各カテゴリの目的・代表指標・検証導線） | [ru](../rulebooks/nfr-index-rulebook.md) [sa](../samples/nfr-index-sample.md) — — |
| [非機能要件 / 信頼性](../rulebooks/nfr-reliability-rulebook.md) | Non-functional Requirements / Reliability | `nfr-reliability` | 障害抑止と誤動作防止を定義する | 故障率、平均故障間隔(MTBF)、エラー率、データ検証ルール | [ru](../rulebooks/nfr-reliability-rulebook.md) [sa](../samples/nfr-reliability-sample.md) — — |
| [非機能要件 / 可用性](../rulebooks/nfr-availability-rulebook.md) | Non-functional Requirements / Availability | `nfr-availability` | システム稼働の継続性を定義する | 稼働率、RTO/RPO、フェイルオーバー、冗長化、バックアップ | [ru](../rulebooks/nfr-availability-rulebook.md) [sa](../samples/nfr-availability-sample.md) |
| [非機能要件 / 保守性](../rulebooks/nfr-maintainability-rulebook.md) | Non-functional Requirements / Maintainability | `nfr-maintainability` | 変更容易性と復旧容易性を定義する | 平均修復時間(MTTR)、変更リードタイム、ログ粒度 | [ru](../rulebooks/nfr-maintainability-rulebook.md) [sa](../samples/nfr-maintainability-sample.md) — — |
| [非機能要件 / 完全性](../rulebooks/nfr-integrity-rulebook.md) | Non-functional Requirements / Integrity | `nfr-integrity` | データ正確性と改ざん防止を定義する | 整合性検証、監査証跡、トランザクション境界 | [ru](../rulebooks/nfr-integrity-rulebook.md) [sa](../samples/nfr-integrity-sample.md) — — |
| [非機能要件 / 機密性・安全性](../rulebooks/nfr-security-safety-rulebook.md) | Non-functional Requirements / Security and Safety | `nfr-security-safety` | 不正利用防止とセキュリティを定義する | 認証・認可、脆弱性対応SLA、暗号化、アクセス制御 | [ru](../rulebooks/nfr-security-safety-rulebook.md) [sa](../samples/nfr-security-safety-sample.md) — — |
| [非機能要件 / 性能](../rulebooks/nfr-performance-rulebook.md) | Non-functional Requirements / Performance | `nfr-performance` | 応答性と処理能力を定義する | P95/P99レイテンシ、RPS(吞吐量)、リソース効率 | [ru](../rulebooks/nfr-performance-rulebook.md) [sa](../samples/nfr-performance-sample.md) — — |
| [非機能要件 / 運用](../rulebooks/nfr-operations-rulebook.md) | Non-functional Requirements / Operations | `nfr-operations` | 監視・手順・継続運用を定義する | アラート検知率、復旧達成率、運用手順充実度 | [ru](../rulebooks/nfr-operations-rulebook.md) [sa](../samples/nfr-operations-sample.md) — — |
| [非機能要件 / 操作性](../rulebooks/nfr-usability-rulebook.md) | Non-functional Requirements / Usability | `nfr-usability` | 使いやすさと誤操作防止を定義する | タスク完了率、誤操作率、エラーメッセージ明確性 | [ru](../rulebooks/nfr-usability-rulebook.md) [sa](../samples/nfr-usability-sample.md) — — |

### 2.8. システム受入条件

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [システム受入条件](../rulebooks/sac-rulebook.md) | System Acceptance Criteria | `sac-<term>` | システム全体としての合格基準を定義する | 機能・非機能・障害・移行などの受け入れ条件 | [ru](../rulebooks/sac-rulebook.md) [sa](../samples/sac-sample.md) — — |

### 2.9. テスト

※ 個別仕様のサフィックスは、対象ドキュメントの目的に合わせて「用語集」のtermから命名します。リンクされる可能性も鑑みなるべく固定できる名前を選びます。

#### 2.9.1. 共通

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [テスト戦略・方針](../rulebooks/tsp-index-rulebook.md) | Test Strategy and Policy | `tsp-index` | 全体テストの考え方を示す（要件） | テストレベルと目的、対象/対象外（スコープ）、品質目標、体制/役割、環境、使用ツール、テストデータ方針、入口/出口条件、進め方・優先度、リスクと対策 | [ru](../rulebooks/tsp-index-rulebook.md) [sa](../samples/tsp-index-sample.md) — — |

#### 2.9.2. 単体テストカタログ

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [単体テスト](../rulebooks/utc-index-rulebook.md) | Unit Test Catalog | `utc-index` | 単体テストとして確認する観点・条件と分配を定義する | 対象単位、テスト範囲と対象外、境界（モック/スタブ方針）、TPC の観点・条件の分配、合格基準とエビデンス（共通） | [ru](../rulebooks/utc-index-rulebook.md) [sa](../samples/utc-index-sample.md) — — |
| [単体テスト対象別](../rulebooks/utc-rulebook.md) | Unit Test Specification | `utc-<target>` | 単体テスト仕様を対象ごとに分割して定義する | 個別対象の範囲、観点、代表条件（状態レベル）、合格基準とエビデンス（参照） | [ru](../rulebooks/utc-rulebook.md) [sa](../samples/utc-sample.md) — — |

#### 2.9.3. 内部結合テストカタログ

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [内部結合テスト](../rulebooks/itc-index-rulebook.md) | Internal Integration Test Catalog | `itc-index` | 内部コンポーネント間の連携を確認する観点・条件を定義する | 対象コンポーネントと結合範囲、インターフェース（API/イベント/DB）観点、主要フロー/例外フロー、トランザクション・整合性、エラー処理、ログ/監視観点、合格基準 | [ru](../rulebooks/itc-index-rulebook.md) [sa](../samples/itc-index-sample.md) — — |
| [内部結合テスト対象別](../rulebooks/itc-rulebook.md) | Internal Integration Test Specification | `itc-<target>` | 内部結合テスト仕様を対象（機能/連携）ごとに分割して定義する | 個別結合範囲、前提、テスト条件（シナリオ）一覧、合格基準、関連する仕様ID/機能ID | [ru](../rulebooks/itc-rulebook.md) [sa](../samples/itc-sample.md) — — |

#### 2.9.4. 外部結合テストカタログ

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [外部結合テスト](../rulebooks/etc-index-rulebook.md) | External Integration Test Catalog | `etc-index` | 外部システム連携を含む結合観点・条件を定義する（仕様） | 対象I/F（API/ファイル/メッセージ）、契約（スキーマ/コード/制約）、正常/異常（タイムアウト・リトライ・冪等・順序）、セキュリティ（認証/認可）、性能/レート制限、監査ログ、合格基準 | [ru](../rulebooks/etc-index-rulebook.md) [sa](../samples/etc-index-sample.md) — — |
| [外部結合テスト対象別](../rulebooks/etc-rulebook.md) | External Integration Test Specification | `etc-<target>` | 外部結合テスト仕様を連携単位で分割して定義する（仕様） | I/Fごとのテスト条件一覧（入力/期待/エラー）、前提（接続先・認証・テストデータ）、合格基準、関連する外部I/F仕様ID | [ru](../rulebooks/etc-rulebook.md) [sa](../samples/etc-sample.md) — — |

#### 2.9.5. 総合結合テストカタログ

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [総合テスト](../rulebooks/stc-index-rulebook.md) | System Test Catalog | `stc-index` | システム全体として業務シナリオが成立することを定義する（仕様） | エンドツーエンドの業務シナリオ、画面/API/バッチ/外部連携の通し観点、運用観点（ジョブ・監視・障害時）、非機能の観点（代表値）、合格基準 | [ru](../rulebooks/stc-index-rulebook.md) [sa](../samples/stc-index-sample.md) |
| [総合テスト対象別](../rulebooks/stc-rulebook.md) | System Test Specification | `stc-<scenario>` | 総合テスト仕様をシナリオ/業務単位で分割して定義する（仕様） | 個別シナリオの前提、データ準備、テスト条件、期待結果、合格基準、関連する業務仕様ID/受入条件ID/入条件ID | [ru](../rulebooks/stc-rulebook.md) [sa](../samples/stc-sample.md) — — |

#### 2.9.6. 受入結合テストカタログ

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| --- | --- | --- | --- | --- | --- |
| [受入テスト](../rulebooks/atc-index-rulebook.md) | Acceptance Test Catalog | `atc-index` | 業務として受け入れ可能であることを確認する観点・条件を定義する（仕様） | 業務受入シナリオ、受入条件（合格基準）、利用者視点の操作・期待結果、例外時の扱い、データ準備、役割分担、エビデンス要件、判定/承認フロー | [ru](../rulebooks/atc-index-rulebook.md) [sa](../samples/atc-index-sample.md) — — |
| [受入テスト対象別](../rulebooks/atc-rulebook.md) | Acceptance Test Specification | `atc-<scenario>` | 受入テスト仕様を業務シナリオ/受入条件単位で分割して定義する（仕様） | 個別受入シナリオの前提、テスト条件、期待結果、合格基準、関連する業務受入条件ID/システム受入条件ID | [ru](../rulebooks/atc-rulebook.md) [sa](../samples/atc-sample.md) — — |

### 2.10. 運用

#### 2.10.1. ドキュメント一覧と概要

<!-- prettier-ignore -->
| ドキュメント | 英語名称 | 推奨ファイル名 | 目的 | 主な内容 | 型 |
| ---------------------------------------------- | ---------------------------- | -------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| [運用方針・設計](../rulebooks/opd-rulebook.md) | Operations Policy and Design | `opd-index` | 切替後の恒常運用を「あるべき姿」として定義し、運用品質（SLO/SLA・責任分界・統制）をSSOT化する | 運用の範囲・前提／SLO・SLA・KPI／体制・責任分界（RACI・当番・エスカレーション）／監視・アラート方針（指標・閾値・通知先・初動）／障害対応方針（優先度・停止判断・周知）／変更管理（リリース・設定変更・承認・ロールバック）／バックアップ・リストア方針（RTO/RPO）／権限・アカウント運用（棚卸し・監査ログ）／定期運用方針（バッチ・点検）／問い合わせ運用方針（窓口・分類・SLA）／関連ドキュメント導線（**opr-index/otp-index/cop-index** 等） | [ru](../rulebooks/opd-rulebook.md) — |
| [運用手順](../rulebooks/opr-rulebook.md) | Operations Runbook | `opr-index` | 運用作業を再現可能な手順として定義し、誰がやっても同じ結果になる状態を作る（属人化防止） | 日次/週次/月次点検手順／障害対応手順（P1/P2…、切り分け、一次対応、復旧）／アラート対応手順（確認→暫定対応→恒久対応）／バックアップ確認・リストア手順（演習含む）／バッチ再実行・失敗時対応／運用変更作業（設定変更・デプロイ・ロールバック）／アカウント付与/剥奪手順／問い合わせ一次対応手順（テンプレ・ナレッジ）／証跡（ログ、チケット、チェックリスト、実施記録）／関連ドキュメント（**opd-index参照、mip-index/otp-index/cop-index連携**） | [ru](../rulebooks/opr-rulebook.md) — [te](../templates/opr-template.md) — |
