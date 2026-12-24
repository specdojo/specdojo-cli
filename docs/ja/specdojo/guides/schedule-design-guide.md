---
specdojo:
  id: specdojo:schedule-design-guide
  type: guide
  status: ready
  supersedes:
    - specdojo-deliverables-to-schedule-guide
---

# Schedule設計ガイド

Schedule Design Guide

Schedule の役割、`sch-strategy` から `sch-track` への展開、タスク粒度、依存関係、CPM の考え方を説明します。コマンドの短い使い方は [[specdojo:command-reference|CLIコマンドリファレンス]] を参照します。

**対象読者**

- 成果物を実行タスクへ展開し、順序、反復、依存関係を設計するプロジェクト計画担当者、Schedule 作成者

**この文書で分かること**

- Schedule ファイルの責務、生成フロー、タスクIDと粒度、実行要件、依存関係、CPM

**次に読む文書**

- 実行手順は [[specdojo:schedule-operation-guide|Schedule実行運用ガイド]]、exec 設定は [[specdojo:exec-config-guide|exec設定ガイド]]、`approach` の選び方は [[specdojo:ryu-guide|流（進め方）ガイド]]、値ごとの型の参照方針は [[specdojo:approach-reference|approach リファレンス]] を参照してください。

## 1. Scheduleの基本

Schedule が扱う責務と、責務ごとに分かれたファイルの役割を示します。

### 1.1. Scheduleの役割

Schedule は「いつ、どの順序で、誰が実行するか」を定義する層です。成果物のパスや完了条件は成果物カタログが持ち、Schedule は成果物IDを参照して実行タスクへ展開します。

| 定義する内容     | 担当ファイル                   |
| ---------------- | ------------------------------ |
| WHAT / DONE      | 成果物カタログ（`dct-*.yaml`） |
| WHEN / ORDER     | Schedule（`sch-*.yaml`）       |
| エージェント定義 | `.specdojo/agent-members.yaml` |
| 実行共通設定     | `.specdojo/exec-defaults.yaml` |

#### 1.1.1. 成果物カタログとの責務分担

成果物カタログは「何を管理対象とするか・どこに作成し何を満たせば完了か」を扱い、Schedule は「いつ・誰が・どの順で作業するか」を扱います。両者の責務は次のように分かれます。

| 観点               | 成果物カタログ                         | Schedule                                           |
| ------------------ | -------------------------------------- | -------------------------------------------------- |
| 主目的             | 成果物の論理定義と完了単位の定義       | 実行計画                                           |
| 問い               | 何がどこに完成すればよいか             | いつ誰が何をするか                                 |
| 単位               | 成果物                                 | 実行タスク                                         |
| 成果物ID           | 定義する                               | 参照する                                           |
| 配置先・成果物パス | `kind: work` の `path` で持つ          | 原則持たない                                       |
| 完了条件           | `kind: work` の `done_criteria` で持つ | 原則持たない                                       |
| action             | 持たない                               | 持つ                                               |
| 日付               | 持たない                               | 持つ                                               |
| 担当者             | 原則持たない                           | 持つ                                               |
| 依存関係           | 成果物間の根拠程度                     | 実行順序の依存                                     |
| status             | カタログ定義文書の状態として持つ       | 持たない（タスクの実行状態は実行記録を正本とする） |

成果物カタログから Schedule への定義の流れは次のとおりです。

```mermaid
flowchart LR
    START(( )) -->|管理対象成果物・path・<br/>done_criteriaを定義| A["成果物カタログ"]
    A -->|成果物IDを参照し<br/>action・日付・担当を付与| C["Schedule"]
    C --> END(( ))
```

各層の詳細なルールは、それぞれの rulebook を正本とします。

- 成果物カタログ: [[specdojo:dct-rulebook|成果物カタログ（ドメイン別）作成ルール]]
- Schedule: [[specdojo:sch-rulebook|スケジュール作成ルール]]

### 1.2. 内容分類軸と実行管理軸

成果物とその実行管理は、次の2つの軸で整理できます。

```text
[内容分類軸]（時間を含まない・静的）
  ドメイン（成果物の領域毎のまとまり）
    └─ 成果物 ──(概念体系: 要求/要件/仕様/設計/実装)

[実行管理軸]（時間・順序を含む・動的）
  スケジュール
    └─ トラック（対象成果物スコープを決める）
        └─ 実行フェーズ / パス（作業段階のテンプレート、または横断処理）
            └─ タスク（成果物×フェーズ の実行アトム）
```

内容分類軸は成果物カタログが持つ成果物の性質の静的な分類で、実行順序を固定しません。実行管理軸は Schedule が持つ、成果物をいつ・どの単位でまとめて進めるかの動的な管理構造です。要求・要件・仕様・設計・実装の違いは [[specdojo:needs-to-implementation-philosophy|要求から実装までの考え方]] を参照してください。

### 1.3. Scheduleファイル

Schedule は用途別に4種類のファイルで管理します。

| ファイル                    | 役割                                             |
| --------------------------- | ------------------------------------------------ |
| `sch-milestones.yaml`       | プロジェクト全体のマイルストーン計画             |
| `sch-defaults.yaml`         | 全 Schedule 共通のカレンダーや開始日のデフォルト |
| `sch-strategy-<track>.yaml` | track schedule の自動生成ルール                  |
| `sch-track-<track>.yaml`    | 展開済みの Task / Milestone 定義                 |

`sch-strategy-<track>.yaml` は `schedule build` の生成入力であり、DCT・epic（旧 Timeline）・`approach_rules`・Kata grade・標準 profile から `schedule strategy generate` で更新できます。`schedule build` 後は `sch-track-<track>.yaml` が実行対象になります。

strategy の scope は catalog と成果物の二段階で指定します。`scope.catalogs[].local_ids` を省略すると、従来どおりその catalog で `include_kinds` に一致する全成果物が対象です。指定した場合は一致する成果物との積集合だけが対象となり、`approach_rules` と `owner_rules` はその部分集合を重複なく網羅します。カタログに存在しない `local_id`、選択外の rule、rule の欠落・重複はエラーになります。

```yaml
scope:
  catalogs:
    - id: prj-0001:dct-data-flow
      path: /docs/ja/projects/prj-0001/010-deliverables-catalog/dct-data-flow.yaml
      local_ids: [cdfd-project-config, cdfd-register]
  include_kinds: [work]
```

同じ成果物を複数 strategy が選択しても構いません。生成 task ID は track ごとに分かれるため（短縮の規則は「タスクID」を参照）、各 track の作成・レビュー・完了状態は `exec refresh` と dashboard で別々に扱われます。成果物カタログを定義する track は `catalog_status: primary` の track です。`catalog_status` は登録簿から導き、track のドメインごとのカタログ計画（`approach: catalog-planning` の todo）がすべて `done` なら `primary` になります。旧 `tml-index.yaml` の値と食い違う場合は登録簿から導いた値を使い、警告を出します。別 track による再修正はその定義責任や所属ドメインを変更しません。`schedule strategy generate` は既存 strategy の catalog ごとの `local_ids` を維持し、選択外の成果物には rule やタスクを生成しません。

計画成果物を Schedule に載せるプロジェクトでは、専用の `planning` ドメインと `planning` トラックを用います。人または agent が更新する計画入力は `kind: work`、track と milestones は `kind: generated` としてカタログへ登録します。ただし `sch-strategy-planning` 自身は `kind: control` とするか planning scope 外へ置き、strategy が自身の作成タスクを生成する循環を避けます。`dct-<domain>.yaml` 自身と `generated/` 配下の表示用生成物は Schedule 対象にしません。

## 2. sch-trackの生成

strategy から track への生成フロー、展開する情報、反復、タスクIDの導出を示します。

### 2.1. 生成フロー

`sch-track-<track>.yaml` は原則として手書きせず、次の流れで生成します。

```text
成果物カタログ（dct-*.yaml）+ epic（旧 Timeline）+ strategy の approach_rules + Kata grade
  -> specdojo schedule strategy generate --track <track>
  -> sch-strategy-<track>.yaml
  -> specdojo schedule build --track <track> --force
  -> sch-track-<track>.yaml
  -> specdojo exec refresh
  -> generated/ready.json, cpm.md, gantt-chart.svg など
```

実行するコマンドは次のとおりです。

```bash
specdojo schedule build --project <project-id> --track <track> --force
specdojo exec refresh --project <project-id>
```

新規または再判定した track では、先に次を実行します。

```bash
specdojo schedule strategy generate --project <project-id> --track <track> \
  --default-owner <role> --gate-owner <role> --milestone-owner <role> --dry-run
specdojo schedule strategy generate --project <project-id> --track <track> \
  --default-owner <role> --gate-owner <role> --milestone-owner <role>
```

`phase_sets`、`cycles`、`iterations`、フェーズ追加削除、`phase_suffix`、依存関係、ゲートを変更した場合は、`schedule build` を先に実行してから `exec refresh` を実行します。

`--track` は生成・上書きする `sch-track-<track>.yaml` を指定します。一方、`sch-milestones.yaml` はプロジェクト全体の正本であるため、同じ `schedule_path` にあるすべての `sch-strategy-*.yaml` から毎回再構築します。別 track のマイルストーンは保持され、削除された strategy や定義から生成されなくなったマイルストーンだけが除去されます。

再構築時は、既存ファイルに残るマイルストーン ID の並びを維持し、新しく生成された ID を末尾へ追加します。既存項目の内容は最新の strategy から全面置換するため、表示順を安定させながら定義変更を反映できます。既存ファイルがない初回生成では、strategy ファイル名順に並びます。

`sch-milestones.yaml` の `status` は、既存ファイルの再構築時には変更しません。対象 track や他の strategy の `status` にかかわらず、人が昇格・降格した状態を保持します。初回生成時だけ `draft` とし、build の成功を理由に自動昇格しません。

全 strategy のいずれかに検証エラー、project ID の不一致、マイルストーン ID の重複がある場合、`schedule build` は不完全な `sch-track-<track>.yaml` や `sch-milestones.yaml` を書き込まずに停止します。`--dry-run` でも全 strategy を評価し、プロジェクト全体のマイルストーン生成結果を表示します。

### 2.2. トラックへ展開する情報

`sch-strategy-<track>.yaml`（生成入力）から `sch-track-<track>.yaml`（生成物）への展開では、タスク単位で確定する実行情報だけを展開します。

| 展開する情報       | 理由                                                                                                                  |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `name`             | 実行者が作業を識別するために必要                                                                                      |
| `description`      | エージェント・人間が実行時に参照するフェーズ指示                                                                      |
| `target_local_ids` | 横断タスクの対象成果物群を plan / commit scope へ渡す                                                                 |
| `owner`            | 誰が実行するかを決定するために必要                                                                                    |
| `duration_days`    | CPM 計算に必要                                                                                                        |
| `depends_on`       | 実行順序の決定に必要。タスク ID に解決済みの形で展開する                                                              |
| `agent`            | phase の `agent` と `owner_rules[].phase_overrides[].agent` を解決した指名。plan だけで実行者を確かめられるようにする |

トラック全体に共通する生成ルールや設計意図は strategy に留めます。

| strategy に留める情報             | 理由                                                                                                                                                                                           |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `phase_sets` の定義               | フェーズ構成は strategy が SSOT。定義全体はトラックへ複製しない                                                                                                                                |
| `owner_rules`                     | どの `local_id` を誰が担当するかのルール。トラックには展開しない                                                                                                                               |
| `cross_domain_dependencies`       | 依存関係の設計意図。トラックには解決済み `depends_on` として反映。どのカタログにも完了済みの成果物にも無い `local_id` は `schedule build` のエラー、scope の外の成果物は警告（順番に入らない） |
| `phase_gates`・`group_milestones` | 生成ロジック。トラックにはマイルストーンとして展開済み                                                                                                                                         |

`agent` もトラックへ展開しますが、実行時の解決は strategy を正とし、トラックの値では上書きしません。指名を変えるときは strategy を直し、`schedule build --track <track> --force` で作り直します。トラックを直接直すと、`exec validate` と `exec run --auto` が strategy から作り直した結果との違いを警告します。

`description` をトラックへ展開するのは、エージェントや人間が plan ファイルだけを読んで実行できるようにするためです。strategy を参照させる方式は plan 生成時にファイルが 2 つ必要になり、自己完結性が損なわれます。

反復タスクには、実行時にタスク ID の文字列解析へ依存しないよう、生成元を表す `phase_set`・`phase_id`・`phase_suffix` と、該当する `cycle`・`iteration` を展開します。

`cross_deliverable_passes` から生成する横断タスクは、成果物別の `local_id` を持たず、明示された複数の `target_local_ids` を持ちます。これにより、一つの横断タスクの対象を plan frontmatter の `targets` と commit scope へ同じ順序で展開できます。

### 2.3. phase_setsの反復

個別 `phase_set` の反復と、`phase_sets` シーケンス全体の反復は別の階層として扱います。

| フィールド   | 意味                                                | 省略時 |
| ------------ | --------------------------------------------------- | ------ |
| `iterations` | 個別 `phase_set` の総実行回数                       | `1`    |
| `cycles`     | `sequence` に指定した `phase_sets` 全体の総実行回数 | `1`    |

```yaml
default_phase_sets:
  cycles: 2
  sequence:
    - phase_set: first-pass
      iterations: 2
    - phase_set: finalize-pass
```

この例は次の順序に展開されます。

```text
cycle 1: first-pass #1 -> first-pass #2 -> finalize-pass
cycle 2: first-pass #1 -> first-pass #2 -> finalize-pass
```

反復しない場合は、従来どおり配列形式も使えます。

```yaml
default_phase_sets: [first-pass, finalize-pass]
```

`cycles` と `iterations` は追加回数ではなく総実行回数です。

### 2.4. タスクID

タスク ID は `T-<TRACK>-<local_id>-<phase_suffix>` を基礎にし、反復する場合だけ `-C<cycle>` と `-I<iteration>` を末尾に付けます。新規の通常タスクで基本形式が 28 文字以内なら `id:` を省略し、自動導出します。

28 文字を超える新規生成タスクは `T-<TRACK>-<4桁の乱数>`（例: `T-KATA-WAVE-6-PROJECT-8CX4`）に短縮し、`id:` を YAML に明記します。乱数は登録簿の項目 ID と同じ文字集合（`0123456789ABCDEFGHJKMNPQRSTVWXYZ`）を使い、track 内の既存・廃止 ID と重なれば引き直します。短縮しても28文字に収まらない track 名（21文字超）は、新しい組を追加する前に短い名前へ変更してください。`task_suffix` は段のメタデータとして維持します。

`schedule build --force` でも、成果物と段（`local_id`・`phase_suffix`・`phase_set`・`phase_id`・`cycle`・`iteration`）が同じなら保存済みの ID を引き継ぎます。既存タスクに `id:` がない場合は従来の規則で導出した ID を引き継ぎ、再生成する YAML に明記します。横断 pass は `phase_id` で識別します。削除した ID は track の `retired_task_ids` に残し、使い回しません。この履歴を手で消さないでください。track 内で ID が重複すると `schedule build` と `exec validate` はエラーになります。`exec status`、ready と CPM の一覧は、ID の横に成果物と段を表示します。

長い旧 ID と旧ハッシュ ID も再生成時に維持し、旧イベント・実行記録と状態の対応を保ちます。短縮は新しく追加する組だけに適用します。記録のパス長の目安と過去の記録の除外は [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]] を参照してください。

```text
# 基本形式（28文字を超える場合は短縮）
# 反復なし
T-LAUNCH-prj-overview-010

# phase_sets 全体のみ反復
T-LAUNCH-prj-overview-010-C01

# 個別 phase_set のみ反復
T-LAUNCH-prj-overview-010-I01

# 両方を反復
T-LAUNCH-prj-overview-010-C01-I01

# 横断タスク
T-LAUNCH-project-definition-dedup-060
```

`cycles` が `2` 以上の場合だけ `C`、`iterations` が `2` 以上の場合だけ `I` を付けます。両方を使う場合の順序は `C`、`I` です。

横断タスクは `T-<TRACK>-<cross_deliverable_pass.id>-<task_suffix>` とします。成果物の `local_id` を代表値として使わないため、対象群をタスク ID から推測せず `target_local_ids` を参照します。

#### 2.4.1. 成果物群を横断する直列 pass

成果物別 phase を複製せず、明示した成果物群を一度だけ共同編集する場合は `cross_deliverable_passes` を使います。

```yaml
cross_deliverable_passes:
  - id: project-definition-dedup
    name: プロジェクト定義の正本選択・重複整理
    task_suffix: "060"
    duration_days: 0.5
    owner: ARC
    after_gate: G-LAUNCH-bootstrap-pass
    before_phase_set: refine-pass
    execution: agent
    mode: edit
    approach: cross-deliverable-dedup
    proficiency: expert
    scope:
      catalogs:
        - prj-0001:dct-project-definition
```

各 entry は scope の成果物数にかかわらず一つのタスクへ展開されます。そのタスクは `after_gate` に依存し、scope 内の `before_phase_set` の先頭タスクが横断タスクに依存します。このため、完了ゲート → 横断タスク → 成果物別 phase の順序を保ちつつ、横断作業の重複生成を防げます。

scope は `catalogs`、`groups`、`local_ids` の和集合で明示します。少なくとも二つの成果物へ解決できる必要があります。すでに全 phase 完了として `initial_state` に登録された成果物は対象群と plan targets には含めますが、後続 phase のブロック対象にはしません。

採点の前に成果物の一式を通して読み、文書の間の食い違いを確かめる段も、同じ `cross_deliverable_passes` に書きます。`approach` は `cross-deliverable-check` です。磨き込みの完了ゲートの後、`condense-pass` の前に置くと、食い違いを直した後の文書を整理・採点できます。

```yaml
cross_deliverable_passes:
  - id: accounting-cross-check
    name: 会計の一式の突き合わせ
    task_suffix: "075"
    duration_days: 0.5
    owner: ARC
    after_gate: G-LAUNCH-refine-pass
    before_phase_set: condense-pass
    execution: agent
    mode: edit
    approach: cross-deliverable-check
    proficiency: expert
    scope:
      catalogs:
        - prj-0001:dct-project-definition
```

`cross-deliverable-dedup` は重複する説明の正本を選んで片方を参照へ置き換える段、`cross-deliverable-check` は食い違う事実・条件・用語を見つけて正しい側へそろえる段です。目的が違うため、両方が要る場合は 2 件の entry に分けます。`condense-pass` を使わない strategy では、`before_phase_set` に採点（レビュー）の phase set を指定します。

`schedule strategy generate` は突き合わせの段を自動では足しません。どの文書を一式と見るかは人が決めるためです。strategy に書いた突き合わせの entry は、作り直しても残ります。schedule に載せていない文書の一式は、登録簿の todo に `approach: cross-deliverable-check` と 2 件以上の `targets` を書いて流せます。突き合わせの前後の段と、直した後に戻る段は [[specdojo:document-set-guide|文書の一式を作るガイド]] を参照してください。

## 3. 実行要件とフェーズ解決

phase ごとの実行要件の定義方法と、`exec refresh` 時にどう解決されるかを示します。

### 3.1. フェーズと実行要件

`sch-strategy-<track>.yaml` の各フェーズには、実行種別と作業要件を定義できます。

```yaml
phase_sets:
  first-pass:
    - id: enrich
      name: 調査・補強
      execution: agent
      task_suffix: "020"
      mode: edit
      capabilities: [web_search]
      proficiency: expert
```

| フィールド     | 用途                                                                |
| -------------- | ------------------------------------------------------------------- |
| `execution`    | `agent` または `human`。省略時は `agent`                            |
| `mode`         | `edit` または `review`。省略時は `edit`                             |
| `approach`     | plan テンプレートの進め方を選ぶ                                     |
| `capabilities` | 必要なツールや能力を示す                                            |
| `proficiency`  | 必要な習熟度を示す。`frontier` は明示要求時だけ自動選択の候補になる |
| `agent`        | executor / reporter を nickname で指名する                          |

`approach` の値ごとの意味と、rulebook / recipe / sample / template の参照方針は [[specdojo:approach-reference|approach リファレンス]] を参照します。エージェント選択の詳細は [[specdojo:exec-config-guide|exec設定ガイド]] を参照します。

### 3.2. executor / reporter pipeline

一つの agent が成果物編集から result 記入までを担う従来フローを分割する場合、`execution: agent` の phase に任意の `agent_pipeline` を定義します。pipeline は executor、reporter の 2 stage 固定で、この順序を入れ替えたり一方を省略したりできません。

```yaml
phase_sets:
  first-pass:
    - id: enrich
      name: 調査・補強
      execution: agent
      task_suffix: "020"
      mode: edit
      agent:
        executor: codex-expert-executor
        reporter: gemma-reporter
      agent_pipeline:
        stages:
          - stage_role: executor
            capabilities: [web_search]
            proficiency: expert
          - stage_role: reporter
            proficiency: normal
```

| stage      | 順序 | 責務                                | 選択要件                                |
| ---------- | ---- | ----------------------------------- | --------------------------------------- |
| `executor` | 1    | 成果物の編集と検証を行う            | stage の `capabilities` / `proficiency` |
| `reporter` | 2    | evidence から構造化された結果を作る | stage の `capabilities` / `proficiency` |

- `agent_pipeline` は phase 単位の任意設定です。省略した phase は従来の単一 agent フローのまま動作します。
- pipeline を指定した phase は agent 実行専用です。`execution: human` と併用できません。
- `mode` と `approach` は phase 全体へ適用し、各 stage の agent 選択要件は stage 内の `capabilities` と `proficiency` で定義します。
- 通常は `stage_role` と実行要件に一致する member を実行時に自動選択します。provider の利用枠を phase ごとに計画する場合は、phase の `agent.executor` / `agent.reporter` に `.specdojo/agent-members.yaml` の nickname を指定します。
- `agent` と `agent_pipeline` は併用できます。`--executor-by` / `--reporter-by`、成果物単位に指名を上書きする `owner_rules[].phase_overrides[].agent`、phase の `agent`、stage の `capabilities` / `proficiency` による自動選択の順で解決します。ready の作り直し・タスクの表示・実行のどれでも同じ順で、strategy を持つトラックでは、トラックへ展開した `agent` を使いません（トラックへ展開する情報を参照）。
- by-name の agent が rate limit になった場合は別 agent へ自動フォールバックせず、タスクを待機状態にします。再開時も同じ agent を使い、緊急の差し替えだけを CLI の stage override で行います。
- 登録簿の項目（`exec run --register`）は per-item のパイプライン宣言を持たないため、`agent_pipeline` の YAML 定義は使いません。代わりに `--executor-by <nickname>` と `--reporter-by <nickname>` を両方指定すると、同じ executor/reporter 2段階（evidence の受け渡し・result 描画を含む）で実行します。詳細は [[specdojo:command-reference-exec|CLIコマンドリファレンス（exec）]] の `exec run` を参照します。

### 3.3. `bootstrap` と `retrofit` のフェーズ順序

型が未整備で、かつ既存実装から成果物を作成・補正する場合、`bootstrap` と `retrofit` を一つの phase に混在させません。次の順序を推奨します。

1. `bootstrap`: 代表成果物と rulebook / recipe / sample / template を一式で初期整備する。
2. `retrofit` edit: DCT の `evidence_refs` から各成果物を新設・補正する。
3. `cross-deliverable-dedup`: 必要な場合だけ、成果物間の正本選択と重複整理を行う。
4. `fully-guided`: 整備済みの型に沿って内容を磨き込む。
5. `cross-deliverable-check`: 必要な場合だけ、成果物の一式を通して読み、文書の間の食い違いを直すか残す。
6. `condense`: 意味と判断に要る情報を保ち、1 文書内の冗長さを整理して記録する。
7. `retrofit` review: 完成版と実装エビデンスの一致・乖離・未確認範囲を判定する。
8. `finalize` または `bootstrap-finalize`: human が成果物と必要な型を確定する。

`retrofit` を使う成果物には、事前に DCT の `evidence_refs` を宣言します。実装エビデンスは Schedule の依存関係ではなく調査入力であるため、`depends_on` や `targets` へ複製しません。

### 3.4. exec refresh時のフェーズ解決

`exec refresh` は、`sch-track-<track>.yaml` のタスクを入力にし、対応する `sch-strategy-<track>.yaml` からフェーズ情報を解決して `ready.json` へ記録します。plan ファイルは `exec refresh` では生成せず、`exec plan` または `exec run` が必要時に生成します。

```text
sch-track task
  local_id, phase_suffix, cycle, iteration
  -> sch-strategy の phase_set / phase を解決
  -> mode, approach, capabilities, proficiency を確定
  -> generated/ready.json に記録
  -> exec plan / exec run が plan を生成
```

`mode`、`approach`、`execution`、`capabilities`、`proficiency` だけを変更した場合は `exec refresh` で反映できます。タスク構造が変わる変更をした場合は `schedule build --force` が必要です。

### 3.5. intent 宣言と approach の決定論的導出

phase や owner rule に書く `approach` は、タスクの目的と型が使える状態かどうかで決まります。目的は strategy の `approach_rules`、利用可能性は Kata に保存された grade（配布物の Kata の例外は後述）を正本とし、strategy 生成時に facts を収集して都度導出します。

| 段階     | 正本・担当                             | 出力                                                         |
| -------- | -------------------------------------- | ------------------------------------------------------------ |
| 目的宣言 | strategy の `approach_rules`           | 8 種の `intent` と必要な target / scope                      |
| 品質評価 | `specdojo grade`                       | grade result サイドカーの保存済み `verdict`                  |
| 事実収集 | コード                                 | 実在、要否宣言、参照切れ、実装エビデンス                     |
| 規則適用 | コード（`schedule strategy generate`） | 成果物ごとの approach                                        |
| 構造生成 | コード（`schedule strategy generate`） | scope・profile・owner・gate・依存・milestone を持つ strategy |

- `TaskIntent` 8 種は `author-deliverable`、`draft-with-context`、`bootstrap-kata-set`、`reflect-implementation`、`deduplicate-across-deliverables`、`improve-kata`、`confirm-deliverable`、`confirm-with-kata-set` です。同じ track や owner rule 内でも成果物ごとに別の rule へ分けられます。
- `author-deliverable` は grade が `pass` の Kata を利用可能とし、`fully-guided` / `recipe-guided` / `freeform` を導出します。npm package から解決された配布物の Kata（eject していないもの）は、project の grade の記録も frontmatter の grade も無ければ利用可能とみなし、そのことを `WARN:` の理由に示します。eject した Kata と project が書いた Kata は grade を必要とします。他の intent は目的別の `bootstrap` / `retrofit` / 横断整理 / maintenance / finalize 系へ一意に写像します。
- `bootstrap` は `bootstrap_scope`（作成条件から必要と判断し、一式で初期整備する型）と理由の記載が必要です。`not-needed` またはすべて利用可能な型を対象にできません。`retrofit` は解決済みの `evidence_refs` が 1 件以上必要です。
- intent の欠落・重複、必要な grade や追加パラメータの欠落、参照切れがある場合は暫定 approach を使わず生成を停止します。
- 標準 profile は `bootstrap`、`retrofit`、`draft`、`fully-guided`、`recipe-guided`、`freeform`、4種の maintenance、横断整理、`finalize` / `bootstrap-finalize` を、固定の phase ID・suffix・duration・execution・mode・agent pipeline へ写像します。`not-needed` の型に対応する maintenance は生成せず、成果物ごとに異なる profile は `owner_rules[].phase_sets` で分けます。
- `bootstrap-kata-set` は初期整備の後、rulebook → recipe → sample → template の見直しを経て、磨き込み・冗長整理・実装照合レビュー・確定へ進みます。`improve-kata` の `kata_target: rulebook` も同じ順で型一式を同期してからレビュー・確定へ進みます。recipe / sample / template を直接指定した場合は、その型だけを見直します。生成時に `not-needed` の段は省略し、実行までに不要と判断された段は変更せず理由を result に残します。型の整備段には Rulebook 記述標準、完成例の厚さ、詳細の正本参照の方針も含めます。
- owner は明示オプション、既存 strategy、既定 owner の順に解決します。DCT の `done_criteria.roles` はレビュー観点なので、主担当へ流用しません。
- generator は書き込み前に `schedule build --dry-run` 相当を実行します。全 strategy の project ID、参照、schema、milestone ID に問題があれば既存ファイルを上書きしません。

コマンドの使い方は [[specdojo:command-reference-deliverables|CLIコマンドリファレンス（成果物と計画）]] の `schedule strategy（決定論的な strategy 生成）`、`approach` ごとの進め方は [[specdojo:approach-reference|approach リファレンス]] を参照します。

### 3.6. 人の文脈から始める `draft` profile

人が前提や調査の委任範囲を雛形へ書いてから agent に下書きを任せたい場合は、`strategy-planning` の作業で対象成果物に `intent: draft-with-context` を宣言します。必要な Kata の保存済み grade がすべて `pass` なら `draft` profile を生成します。`not-needed` の型は不要として扱い、grade 不明・型の不足があれば生成を停止します。

```yaml
approach_rules:
  - local_ids: [prj-overview]
    intent: draft-with-context
```

| 段                 | phase set       | suffix | execution | mode     | approach       |
| ------------------ | --------------- | ------ | --------- | -------- | -------------- |
| 雛形作成・文脈記入 | `context-pass`  | `010`  | `human`   | `edit`   | `draft`        |
| 下書き             | `guided-pass`   | `020`  | `agent`   | `edit`   | `draft`        |
| 磨き込み           | `refine-pass`   | `070`  | `agent`   | `edit`   | `fully-guided` |
| 冗長さの整理       | `condense-pass` | `080`  | `agent`   | `edit`   | `condense`     |
| 完成版レビュー     | `review-pass`   | `090`  | `agent`   | `review` | `fully-guided` |
| 確定               | `finalize-pass` | `140`  | `human`   | `edit`   | `finalize`     |

雛形作成と文脈記入は一つの human 段にまとめます。雛形を人が確認してその場で文脈を記入でき、独立した空の待ち段を増やさずに draft へ渡せます。`condense-pass` の executor / reporter はともに `normal` です。`refine-pass` を含むすべての標準 profile に、磨き込みの後・review の前の段として生成します。既存 strategy は自動更新しません。各段は直前の段に依存し、human の完了前に agent は着手しません。human 段には agent pipeline を付けません。

1. `specdojo exec claim --project <project-id> --task <context-task-id> --by <human>` で着手します。既存の human タスクと同じく plan は生成せず、claim が作成した result に作業案内と記録欄を持ちます。
2. `specdojo deliverable scaffold --project <project-id> --target <doc-id>` で対象成果物の雛形を作成します。既存成果物は上書きせず、`--force` は指定しません。
3. 対象本文の `_CONTEXT_:` に固定前提・制約・調査や選定を任せる範囲を書きます。例: `_CONTEXT_: 既存 API を維持し、認証方式の候補を調べて提案してほしい。` 記法は [[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] の「文脈の目印」に従います。
4. result に対象と記入内容を残し、`specdojo exec complete --project <project-id> --task <context-task-id> --by <human>` で draft へ渡します。draft は指示を本文へ反映し、元の指示と反映箇所を実行記録へ残します。続いて refine・condense・review を行い、最後に人が finalize を claim / complete して確定します。

文脈の記入を待つ必要がない場合は従来の `author-deliverable` を使います。必要な型がそろった場合の `fully-guided` profile も、草案作成の `guided-pass` は `approach: draft` です。文脈や成果物が未作成でも template を骨組みにして根拠のある範囲を下書きします。文脈が無いことを調査・選定の委任とは解釈せず、未委任の判断は保留します。既存 strategy の段定義を更新するには `schedule strategy generate --force` の差分を確認して適用し、構造が変わる場合は `schedule build --force`、続いて `exec refresh` を実行します。

## 4. タスク設計の品質

タスク粒度、依存関係、CPM、典型的な失敗パターンを示します。

### 4.1. タスク粒度

Task は AI Agent が一度の実行で完了できる粒度にします。

| 指標            | 推奨             |
| --------------- | ---------------- |
| `duration_days` | `0.125` から `1` |
| 変更ファイル数  | 1から5           |
| 責務            | 1つ              |

大きすぎる Task は分割し、小さすぎて独立完了できない Task は統合します。

`cross_deliverable_passes` は一つの論点整理責務を成果物群へ適用する例外であり、変更ファイル数より意味的なまとまりを優先します。scope を広げすぎず、正本を相互に選択できる成果物群ごとに分けます。

### 4.2. 依存関係

依存関係は最小限にします。依存が多いほど並列実行できる Ready タスクが減ります。

```text
良い例:
  migration -> repository -> api endpoint

悪い例:
  migration -> repository -> api -> test -> docs -> release
```

Ready タスク数の目安は同時に5から20件です。これを下回る状態が続く場合は依存関係を見直します。

### 4.3. CPMとクリティカルパス

`specdojo exec refresh` は Schedule から CPM（Critical Path Method）を計算します。

```text
generated/cpm.md
generated/critical-path.md
```

Slack が `0` の Task はクリティカルパスに乗ります。これらの遅延はプロジェクト全体の遅延に直結するため、優先して Ready にします。

### 4.4. Anti-patterns

| Anti-pattern                                                       | 問題                                                                                                                  |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| 巨大 Task（1日以上）                                               | 一度のエージェント実行で完了しにくい                                                                                  |
| 過剰依存チェーン                                                   | Ready タスクが少なくなり並列性が落ちる                                                                                |
| `duration_days: 0` の Task                                         | ゼロ期間は Milestone を使う                                                                                           |
| `depends_on` の省略                                                | 前提なしでも `[]` と明示する                                                                                          |
| 成果物パスを Schedule に直接書く                                   | パスは成果物カタログが管理する                                                                                        |
| `sch-strategy` に agent の定義（provider・起動コマンドなど）を書く | strategy は作業要件と phase の `agent` による指名だけを持ち、agent の定義は `.specdojo/agent-members.yaml` に集約する |
