---
specdojo:
  id: specdojo:sch-rulebook
  type: rulebook
  deliverable_type: project
  status: ready
  target_format: yaml
  recipe: not-needed
  sample: not-needed
  template: not-needed
  based_on:
    - specdojo:rulebook-authoring-standard
---

# スケジュール作成ルール

Schedule Documentation Rules

本ドキュメントは、Schedule（`sch-*.yaml`）を一貫した粒度と命名で作成・更新するためのルールです。
Schedule は「いつ・誰が・どの順で作業するか」を定義する層であり、成果物スコープと完了条件（WHAT / DONE）は成果物カタログ（`dct-<domain>.yaml`）で管理します。
本書は命名・ID 規則と schema で表現できない記述規範を定義し、構造・必須キーは schema を、設計の考え方と生成の仕組みは [[specdojo:schedule-design-guide]] を正本とします。

## 1. 全体方針

- Schedule は `sch-milestones.yaml` / `sch-defaults.yaml` / `sch-track-<track>.yaml` / `sch-strategy-<track>.yaml` の 4 種類に分割して管理する。
- 成果物カタログの `kind: work` エントリを実行タスクへ展開し、期間・担当・依存関係を付与する。成果物パスと完了条件はカタログが管理する（[[specdojo:schedule-design-guide]] の `成果物カタログとの責務分担` を参照）。
- `sch-strategy-<track>.yaml` が存在するトラックでは、strategy と成果物カタログを SSOT とし、`sch-track-<track>.yaml` は `specdojo schedule build` で再生成可能な生成物として扱う。生成後の track を直接編集しない。
- strategy を更新する場合は、`schedule strategy generate` を使用する。
- Schedule の `owner` には Role code のみを記載し、人間の実行主体との対応は `pm-members.yaml`、agent との対応は `.specdojo/agent-members.yaml` で管理する。

## 2. 用語定義

| 用語          | 意味                                                                                           |
| ------------- | ---------------------------------------------------------------------------------------------- |
| task          | 成果物カタログのエントリを実行単位に分解したスケジュール上のタスク                             |
| milestone     | 期間ゼロのゲート・承認・リリース地点                                                           |
| track         | Schedule の管理トラック。Task / Milestone ID の先頭要素                                        |
| depends_on    | 前提タスクまたはマイルストーンの ID 配列                                                       |
| duration_days | 稼働日ベースの作業期間（小数可、例: 0.5 日）                                                   |
| execution     | フェーズ・タスクの実行種別。`agent`（agent が実行）または `human`（人間が実行）                |
| phase         | `sch-strategy-<track>.yaml` が成果物ごとに生成するタスクの段階（draft / review / finalize 等） |

## 3. ファイル命名・ID規則

### 3.1. スケジュールファイル名

- プロジェクト全体のマイルストーン計画は `sch-milestones.yaml` とする。
- プロジェクト共通のデフォルト設定（カレンダー・開始日など）は `sch-defaults.yaml` とする。
- トラックごとのスケジュールは `sch-track-<track>.yaml`、タスク生成戦略は `sch-strategy-<track>.yaml` とする。
- `<track>` は Schedule の管理トラックを表す安定した識別子とし、Task / Milestone ID の `<TRACK>` と対応させる。
- 例: `sch-milestones.yaml`, `sch-track-launch.yaml`, `sch-strategy-launch.yaml`

### 3.2. Task の `id`

- 基本形式は `T-<TRACK>-<local_id>-<phase_suffix>` とし、反復する場合だけ `-C<cycle>` / `-I<iteration>` を末尾に付ける（順序は `C`、`I`。反復回数が 2 以上の場合のみ、`01` 始まりの 2 桁以上ゼロ埋め）。
- `cross_deliverable_passes` の横断タスクだけは `T-<TRACK>-<pass_id>-<phase_suffix>` とし、対象成果物群は `target_local_ids` で追跡する。
- 基本形式が 28 文字を超える新規生成タスクは、[[specdojo:schedule-design-guide|Schedule設計ガイド]] の短縮規則に従い、`id` を YAML に明記する。短い新規の通常タスクは `id` を省略し、自動導出に委ねる。横断タスクは長さによらず `id` を明記する。
- 再生成では既存の ID を長さによらず引き継ぐ。`id` がない既存タスクは基本形式で導出した ID を引き継ぎ、YAML に明記する。
- 例: `T-LAUNCH-prj-overview-010`、反復例: `T-LAUNCH-prj-overview-010-C01-I02`
- パターン: `^[A-Za-z0-9][A-Za-z0-9_-]{1,127}$`（最大128文字。スキーマ上の制約）
- 導出規則と反復の考え方は [[specdojo:schedule-design-guide]] の `タスクID` と `phase_setsの反復` を参照する。

### 3.3. Milestone の `id`

- 形式は `M-<TRACK>-<name>` とし、`<name>` には対象のドメインやゲートが分かる slug を使う。
  - 例: `M-LAUNCH-project-definition`
- `sch-strategy` の `phase_gates` / `group_milestones` から生成されるマイルストーンも同形式とする。
- プロジェクト完了マイルストーンは `settings.finish_milestone_id` で参照する。

## 4. 推奨 Frontmatter 項目

独立 YAML のため、メタデータは `specdojo:` 名前空間を使わずルートに置く。共通の項目（`id`・`type`・`status` など）の意味は [[specdojo:document-metadata-standard|ドキュメントメタ情報標準]]、型・許可値・必須は「本文要件」の表に示すファイルごとの schema を正本とする。

| 項目         | 値                                | 必須                   | 説明                                                  |
| ------------ | --------------------------------- | ---------------------- | ----------------------------------------------------- |
| `type`       | `project`                         | ○                      | 文書種別                                              |
| `rulebook`   | `specdojo:sch-rulebook`           | ○                      | 4 種類のどのファイルにも本 rulebook の ID を宣言する  |
| `kind`       | 「本文要件」の表の kind           | ○                      | ファイルの種類を表す                                  |
| `title`      | 文書名                            | ○                      | 生成する表示ページの見出しになる                      |
| `version`    | 1 以上の整数                      | ○（strategy を除く）   | データの版。strategy には置かない                     |
| `project_id` | プロジェクト ID（例: `prj-0001`） | ○（milestones・track） | 対象プロジェクト。defaults・strategy には置かない     |
| `track`      | 管理トラックの識別子              | ○（track・strategy）   | 対象の管理トラック。milestones・defaults には置かない |

## 5. 本文要件

Schedule は Markdown の章構成を持たない YAML 成果物であり、ルートキー・必須キー・型は次の schema を正本とする。メタデータ以外のキー一覧は本書に複製しない。

| ファイル                    | kind         | schema                                                |
| --------------------------- | ------------ | ----------------------------------------------------- |
| `sch-milestones.yaml`       | `milestones` | `docs/specdojo/schemas/v1/sch-milestones.schema.yaml` |
| `sch-defaults.yaml`         | `defaults`   | `docs/specdojo/schemas/v1/sch-defaults.schema.yaml`   |
| `sch-track-<track>.yaml`    | `track`      | `docs/specdojo/schemas/v1/sch-track.schema.yaml`      |
| `sch-strategy-<track>.yaml` | `strategy`   | `docs/specdojo/schemas/v1/sch-strategy.schema.yaml`   |

- 互換性を壊す schema 変更（required 追加、型変更、制約強化など）を行う場合は版を上げ、既存の全 Schedule ファイルへの影響を確認する。

## 6. 記述ガイド

schema で機械検証できない記述規範だけを定める。設計の考え方（フェーズ設計、反復、タスク粒度、依存関係、トラックへ展開する情報）は [[specdojo:schedule-design-guide]] を参照する。

### 6.1. 成果物カタログとタスクの対応

- 1 成果物エントリ = 原則 1 タスクとする。レビュー・承認・外部待ちなど実行管理上の理由がある場合のみ分割できる。
- 複数成果物の正本選択など、単一成果物へ分割すると同じ作業を複製する横断処理は、`cross_deliverable_passes` で成果物群につき一つのタスクとして定義する。
- タスク名（`name`）は成果物の `local_id` を含む動詞句とし、カタログとの追跡可能性を保つ（例: 「`prj-overview` をレビューする」）。
- `create` / `modify` / `review` / `approve` などの action はタスク名で表現し、成果物カタログの `done_criteria` には書かない（カタログは WHAT / DONE、Schedule は HOW / WHEN を扱う）。

### 6.2. depends_on と duration_days

- 前提のないタスク・マイルストーンも `depends_on: []` と明示する。
- `depends_on` には同一ファイル内の ID だけでなく、`sch-milestones.yaml` や他の `sch-track-<track>.yaml` の ID も参照できる。整合性（ID 存在確認・循環参照検出）はツールが検証する。
- `duration_days` は稼働日ベースで小数可、ゼロ不可（ゼロ期間は Milestone を使う）。
- カレンダーと開始日は `sch-defaults.yaml` に集約し、個別ファイルでは `calendar` で差分のみ上書きする。

### 6.3. execution と owner

- `execution` は `agent`（既定）または `human` とする。最終承認・公開可否判断など agent に委ねられないフェーズ・タスクは `human` を明示する。
- `owner` には `pm-roles.yaml` に定義された Role code のみを使用する。
- 成果物作成・更新タスクの `owner` は、その成果物の主たる実作業責任を担う Role code とする。RACI がある場合は `R` と一致させ、承認責任 `A` やレビュー担当 `C` を代用しない。

### 6.4. strategy の記述

- `scope.catalogs[].path` はリポジトリルートを `/` とする絶対パスで記載し、`include_kinds: [work]` で `kind: control` / `generated` を除外する。catalog 内の一部だけを対象にする場合は、その catalog の `local_ids` に存在する成果物 ID を重複なく指定する。`local_ids` の省略時は対象 kind の全成果物を選択する。
- `approach_rules` と `owner_rules` は、scope で選択された全 `kind: work` の `local_id` を重複なく網羅し、選択外の `local_id` を含めない。
- 同じ成果物を複数 track が選択してよい。各 track の task ID と状態は独立させ、別 track での再修正を理由に成果物カタログの所属や、`catalog_status: primary` の track が持つ定義責任を移さない。
- `cross_domain_dependencies` は、カタログの `depends_on` に含まれないドメイン間依存だけを補完し、重複して記載しない。
- `cross_deliverable_passes` は完了済みの `after_gate` と後続の `before_phase_set` の間に置き、scope を `catalogs` / `groups` / `local_ids` で明示する。
- レビュー担当ロールは各成果物の `done_criteria` から取得されるため、strategy に重複して記載しない。

### 6.5. intent と owner の宣言

宣言から strategy を生成する仕組みは [[specdojo:schedule-design-guide]] の「intent 宣言と approach の決定論的導出」を参照し、ここでは作成者が宣言する規則だけを定める。

- approach の目的は `approach_rules` に成果物別の intent として宣言する。facts と導出済み approach を別成果物へ保存しない。
- intent の値は strategy の schema の enum から選ぶ。`improve-kata` は `kata_target`、`bootstrap-kata-set` と `confirm-with-kata-set` は `bootstrap_scope` も宣言する。
- 人が雛形に文脈を記入してから下書きする場合は `draft-with-context` を宣言する。使える条件と段構成は [[specdojo:schedule-design-guide]] の「人の文脈から始める `draft` profile」を参照する。
- `deduplicate-across-deliverables` は 2 件以上の成果物に宣言し、磨き込みの前に作成・整備の段を持つ成果物が同じ track にある場合だけ使う。
- `bootstrap-kata-set` と他の intent が同一 track に混在する場合、同一カタログの他の成果物は代表 bootstrap 成果物の後に配置される。この順序が不要な場合だけ、生成時に `--no-bootstrap-ordering` を明示する。
- 主担当は `owner_rules` または生成時の owner オプションで明示する。`done_criteria.roles` はレビュー観点であり主担当の根拠にしない。

## 7. 禁止事項

| 禁止事項                                                                                                     | 理由                                                    |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| 成果物パスを Schedule に直接書く                                                                             | パスは成果物カタログが管理するため                      |
| 完了条件（`done_criteria`）を Schedule に書く                                                                | 完了条件は成果物カタログに書くため                      |
| `schedule build` で生成された `sch-track-<track>.yaml` を直接編集する                                        | strategy から再生成可能な生成物として扱うため           |
| `duration_days: 0` のタスクを作る                                                                            | ゼロ期間は Milestone を使うため                         |
| `depends_on` を省略する（前提なしでも `[]` と明示する）                                                      | 前提なしと記載漏れを区別できないため                    |
| `sch-defaults.yaml` の `calendar` / `settings` を各 Schedule ファイルに重複して書く                          | カレンダーと開始日は `sch-defaults.yaml` に集約するため |
| `pm-roles.yaml` に存在しない Role code を `owner` に書く                                                     | 担当ロールを解決できないため                            |
| `sch-strategy-<track>.yaml` の `scope.catalogs[].path` に相対パスを使う（絶対パス必須）                      | リポジトリルートを基準にカタログを解決するため          |
| `sch-strategy-<track>.yaml` の `owner_rules` にカタログの `done_criteria` のレビューロールを重複して記載する | レビュー担当ロールは `done_criteria` から取得されるため |
| intent の欠落・重複、必須パラメータ不足、参照切れ、必要な grade の欠落を暫定値で補って strategy を生成する   | 根拠のない approach でタスクが生成されるため            |
| ジェネレーターが管理する標準 phase の ID・suffix・duration を track ごとに複製実装する                       | profile が duration などを一元管理するため              |
