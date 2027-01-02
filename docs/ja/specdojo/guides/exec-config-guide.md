---
specdojo:
  id: specdojo:exec-config-guide
  type: guide
  status: ready
---

# exec設定ガイド

Exec Configuration Guide

SpecDojo の agent 実行は、`sch-strategy-<track>.yaml` の phase に作業要件を定義し、`.specdojo/agent-members.yaml` の agent 定義から実行者を選択します。人間の名簿は project ごとの `pm-members.yaml`、レートリミットなどの共通実行ポリシーは `exec-defaults.yaml` に分離します。

**対象読者**

- agent の選択、provider、権限、リトライなどの exec 設定を設計・変更する運用者

**この文書で分かること**

- Schedule・メンバー・exec 共通設定の責務分担、agent の解決、権限設定、設定変更手順

**次に読む文書**

- 設定を使った実行手順は [[specdojo:exec-operation-guide|exec運用ガイド]]、Schedule 側の実行要件は [[specdojo:schedule-design-guide|Schedule設計ガイド]] を参照してください。

初回設定では、すべての章を読む必要はありません。

| 目的                                     | 読む章                                                                                                            |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| agentを1件動かす                         | `設定ファイルの分担`、`phase の実行要件`、`エージェントの定義`、`exec-defaults`、`provider 設定の配布と scaffold` |
| rate limit・並列数・時間の上限を調整する | `実行フロー`、`run 全体の設定`、`provider ごとの設定`                                                             |
| 親検証を選ぶ                             | `project ごとの親検証の追加と除外`、`親検証の設定`                                                                |
| executor / reporter pipelineを構成する   | `executor / reporter pipeline の構成`                                                                             |
| 無人実行の権限境界を確認する             | `agent 権限とプロンプトインジェクション対策`、`Antigravity（agy）provider`                                        |
| 既存設定を変更する                       | `変更手順`                                                                                                        |

## 1. 設定ファイルの分担

| ファイル                       | 役割                                                                           | 粒度         |
| ------------------------------ | ------------------------------------------------------------------------------ | ------------ |
| `sch-strategy-<track>.yaml`    | phase ごとの `mode`・`approach`・実行要件・任意の `agent` / `agent_pipeline`   | トラック     |
| `pm-members.yaml`              | 人間の identity・連絡先・対応 Role code                                        | プロジェクト |
| `.specdojo/agent-members.yaml` | agent の identity・capabilities・proficiency・priority・任意の `stage_role`    | リポジトリ   |
| `.specdojo/exec-defaults.yaml` | 難易度別の振り分け・provider 別起動コマンド・rate limit ポリシー・同時実行上限 | システム     |

`sch-strategy` は通常、phase に「どんな能力が必要か」を書き、`.specdojo/agent-members.yaml` の候補から自動選択します。provider の利用枠を計画する phase だけは `agent` で個体を指名できます。

## 2. phase の実行要件

`execution: agent` の phase には、必要に応じて `mode`・`capabilities`・`proficiency` を直接定義します。`mode` は plan/result の種別であり、agent の能力ではありません。

```yaml
phase_sets:
  first-pass:
    - id: enrich
      name: 調査・補強
      execution: agent
      task_suffix: "020"
      mode: edit
      proficiency: normal

  research-first-pass:
    - id: enrich
      name: 調査・深掘り
      execution: agent
      task_suffix: "020"
      mode: edit
      capabilities: [web_search]
      proficiency: expert

  review-pass:
    - id: review
      name: レビュー
      execution: human
      task_suffix: "030"
      mode: review
```

| フィールド       | 必須 | 説明                                                                                                                                                                                                                                                                                                                                                             |
| ---------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `execution`      | 任意 | `agent` または `human`。省略時は `agent`                                                                                                                                                                                                                                                                                                                         |
| `mode`           | 任意 | `edit` または `review`。省略時は `edit`                                                                                                                                                                                                                                                                                                                          |
| `approach`       | 任意 | `draft` / `fully-guided` / `condense` / `recipe-guided` / `freeform` / `bootstrap` / `catalog-planning` / `strategy-planning` / `retrofit` / `cross-deliverable-dedup` / `cross-deliverable-check` / `rulebook-maintenance` / `recipe-maintenance` / `sample-maintenance` / `template-maintenance` / `finalize` / `bootstrap-finalize`。`*-authoring` は使えない |
| `capabilities`   | 任意 | 必要なツールリスト。ツール不要の場合は省略                                                                                                                                                                                                                                                                                                                       |
| `proficiency`    | 任意 | 必要な品質水準。`low` / `normal` / `high` / `expert` / `frontier`。省略すると `frontier` を除く水準が候補                                                                                                                                                                                                                                                        |
| `agent`          | 任意 | `executor`（必須）と `reporter`（任意）の nickname。CLI の stage override に次いで優先                                                                                                                                                                                                                                                                           |
| `agent_pipeline` | 任意 | executor、reporter の 2 stage と stage ごとの `capabilities` / `proficiency`。省略時は従来の単一 agent フロー                                                                                                                                                                                                                                                    |

`approach` の値ごとの意味と、rulebook / recipe / sample / template の参照方針は [[specdojo:approach-reference|approach リファレンス]] を参照します。

`*-authoring` は register の `--target` 順序で新規 kata ID と手本を表すため、Schedule の phase では使用できません。strategy に指定すると plan 生成時に停止します。

pipeline では `agent_pipeline.stages` を `executor`、`reporter` の順に定義します。各 stage は `stage_role` と任意の `capabilities` / `proficiency` を持ちます。特定 member を使う phase は、これと併せて `agent.executor` / `agent.reporter` を指定します。pipeline の構造例は [[specdojo:schedule-design-guide|Schedule設計ガイド]] の `executor / reporter pipeline` を参照してください。

解決順序は `--executor-by` / `--reporter-by`、phase の `agent`、`capabilities` / `proficiency` / `priority` による自動選択です。CLI は緊急の差し替えに使います。指定した member は対応する `stage_role` を持つ必要があり、`schedule build` が phase の nickname と role を検証します。従来の単一 agent タスクでは stage override を使用できません。

## 3. エージェントの定義

`.specdojo/agent-members.yaml` の member には `type: agent` と `provider`・`capabilities`・`proficiency`・`priority` を定義します。特定のモデルを表す実体には `model`、member ごとに推論強度を指定する場合は `effort` も定義します（`effort` の省略時は `exec-defaults.yaml` の `command_params` の `effort` を使います）。起動コマンドは通常 member には書かず、`.specdojo/exec-defaults.yaml` の `providers.<provider>.command_template` を member 属性（`{nickname}`・`{model}`・`{effort}`・`{mode}`・`{proficiency}` と `command_params` の変数）で展開して解決します。member の `command` はテンプレートで表現できない特殊構成向けの上書きとしてのみ使います。

次は名簿の全体の例です。トップレベルの `version` は必須です。`mode` と `model` は、provider の `command_template` が使う場合に必要です。この例は、「ローカルLLM構成（executor / reporter とも同一 provider）」にある opencode の `command_template`（`{model}` と、`mode` から選ぶ `{agent}` を使う）で起動できます。

```yaml
version: 1
members:
  - nickname: edit-agent
    display_name: Edit Agent
    email: null
    roles: []
    type: agent
    provider: opencode
    model: ollama-local/gemma4:31b-mlx-work-64k
    mode: edit
    capabilities: []
    proficiency: normal
    priority: 10

  - nickname: expert-web-agent
    display_name: Expert Web Agent
    email: null
    roles: []
    type: agent
    provider: opencode
    model: ollama-local/gemma4:31b-mlx-work-64k
    mode: edit
    capabilities: [web_search]
    proficiency: expert
    priority: 10
```

モデルを持つ実体の `nickname` は、モデルの版を含めず、モデルの系統と役割で付けます（例: `opus-executor`・`sol-review-executor`）。版は `model` に記録します。同じモデル系統を既定でない provider から使う場合は、`copilot-opus-executor` のように provider 名を前に付けます。従来名など実体を指す名前はトップレベルの `aliases` に置き、`alias_of` で実体または別の alias を指します。

```yaml
version: 1
members:
  - nickname: sol-executor
    display_name: Sol Executor
    email: null
    roles: []
    type: agent
    provider: codex
    model: gpt-6.1-sol
    mode: edit
    stage_role: executor
    capabilities: [web_search]
    proficiency: expert
    priority: 10

aliases:
  - nickname: codex-expert-executor
    alias_of: sol-executor
```

alias の連鎖は使用できますが、循環してはならず、終端は存在する有効な member でなければなりません。`loadMemberRoster` はこの整合性を読み込み時に検証します。`aliases` のない従来形式も引き続き有効です。

`--by`・`--executor-by`・`--reporter-by`・`--fallback-executor-by`・`--fallback-reporter-by` の指定、Schedule / Job / routine の `agent` には、実体名と alias のどちらも使用できます。alias は command を組み立てる前に実体へ解決され、`{nickname}`・`{model}`・`{effort}` には実体の値が入ります。自動選択は初めから実体を候補にします。event・pipeline state・result の actor には、実際に動いた model を追跡できるよう実体名だけを記録します。指定された alias は actor の別フィールドには保存せず、対応関係は agent 名簿を正本とします。

pipeline 専用 agent には `stage_role: executor` または `stage_role: reporter` を指定します。`stage_role` を省略した既存 agent は従来の単一 agent フロー専用です。自動選択では、従来タスクから stage role 付き agent を除外し、pipeline stage から stage role 未指定 agent と異なる stage role の agent を除外します。これにより既存 agent 定義を変更せず、新しい pipeline agent を追加できます。

`exec run --auto` は phase または pipeline stage の `capabilities` をすべて持つ agent を候補にします。`proficiency` が指定されている場合は一致する agent のみを候補にし、未指定の場合は `frontier` を除く水準を候補に含めます。候補のソートキーは次の順に評価します。

1. busy 状態（イベントログ上で `doing` のタスクを担当中の agent）を最後尾に置きます。`--parallel` 実行で同じ最上位 agent に集中して rate limit に陥るのを避けるためです。
2. `priority` 昇順（同値なら次へ）。
3. 余剰 capabilities 数の少ない順。

`frontier` は `expert` より上の最上位段です。自動選択では、タスクまたは pipeline stage が `proficiency: frontier` を明示した場合だけ候補にします。通常候補がすべて busy の場合や、rate limit で次候補へ切り替える場合も、この条件は変わりません。名前で指名する CLI、`routing`、sch-strategy / Job の `agent` では、タスクの習熟度要件にかかわらず使用できます。

ソート後、`exec-defaults.yaml` の `providers.<provider>.max_concurrency` が設定された provider について、現在実行中の agent が上限に達していれば、その provider の候補を除外します。別 provider の候補が残ればそれを実行者に繰り上げます。すべての候補の provider が上限に達している場合は、claim も worktree 生成も行わずにそのタスクを繰り延べます（タスクは `todo` のまま保持され、取りこぼしません）。`--loop` 実行では、agent 終了時に provider の枠を解放し、空いた `--parallel` 枠へ次の Ready タスクを投入します。自動選択以外での適用範囲と数え方は「provider ごとの設定」を参照してください。

phase の by-name agent や `--executor-by` / `--reporter-by` で指名した agent の rate limit は、`--on-rate-limit stop|wait|fallback` で扱いを選べます。`stop`（既定）は従来どおり待機状態にし、`wait` は provider の reset / retry-after（無ければ `cooldown_seconds`）まで待って同じ段を同じ agent で1回再開します。待ち時間が `pinned.max_wait_seconds`（既定8時間）を超える、または再開時刻が得られない場合は停止します。`fallback` は `--fallback-executor-by` / `--fallback-reporter-by`（または後述の既定）で指定した agent へ1回だけ切り替え、未指定時や fallback も rate limit の場合は停止します。`exec resume` でも同じ指定が使えます。

設定（provider 別設定・`routing` を含む）の fallback が、alias の解決後にその段で使う agent と同じになる場合は、1 行の案内を出して fallback なしで進めます。rate limit の扱いが `fallback` なら `stop` となり、`stop`・`wait` は維持します。再開時は記録済みの agent と比べます。CLI の `--fallback-executor-by` / `--fallback-reporter-by` で同じ agent を明示した場合は、`exec run` ではエラーで停止します。schedule の `exec resume` は担当の違うタスクをまとめて再開するため、担当が同じタスクだけを案内付きで fallback なしにして、元の agent で再開します。

## 4. 実行フロー

project ごとの `exec-run.lock` が手動実行・routine・CI の run 全体を排他し、同一 run 内の `--parallel` はこのロックの内側で動作します。例外は register の worktree 実行へ `exec run --register ... --worktree --join` で合流する run です（[[specdojo:exec-operation-guide|exec運用ガイド]] の「実行中の register worktree 実行へ後から合流する」を参照）。

手動 CLI の busy 時既定は `--if-busy fail` です。必要に応じて `wait` または `skip` を明示します。routine は待機で cron worker を占有しないよう常に `--if-busy skip` を渡し、再試行は次回の cron tick に委ねます。

自動選択で rate limit を検知したら、まず待機なしで次の優先順 agent に切り替えて再実行します（次候補は別アカウント/プロバイダ想定）。全候補が rate limit の場合のみ `rate_limit_policy.on_critical.retry` の wait+backoff で再パスを行い、`max_attempts` 回（初回パスを 1 回目として数える）まで繰り返します。この再試行は critical / non-critical を問わず全タスクに適用します。

phase の `agent` や CLI で agent を指名した場合は、候補がその 1 件に固定され、上の切り替えと再パスは行いません。既定（`stop`）では停止し、`wait` または `fallback` を選んだ場合だけ、「エージェントの定義」に示した `--on-rate-limit` の動作に従います。

`rate_limit_policy.on_non_critical.action: skip` は既存 schema との互換用の必須項目で、実行時には参照しません。設定しても非クリティカルタスクをスキップしません。既存の設定ではこの項目を残してください。provider 別の `rate_limit_policy` にも同じ扱いを適用します。

```mermaid
flowchart LR
  T["ready task\nmode / capabilities / proficiency"]
  F1["agent-members\ncapabilities フィルタ"]
  F2["proficiency フィルタ\n（指定あれば）"]
  S["busy 最後尾 → priority → 余剰数\nでソート"]
  M0["candidates[i]\ncommand 実行"]
  RL{"rate limit?"}
  OK(["complete"])
  NX{"次候補あり?"}
  MN["candidates[i+1]\n即時切替"]
  WT{"再パス上限?"}
  WB["wait+backoff\n後に再パス"]
  BL(["block & log"])

  T --> F1 --> F2 --> S --> M0 --> RL
  RL -->|No| OK
  RL -->|Yes| NX
  NX -->|Yes| MN --> M0
  NX -->|No| WT
  WT -->|未達| WB --> M0
  WT -->|到達| BL
```

## 5. exec-defaults

`.specdojo/exec-defaults.yaml` には、全トラック共通の実行ポリシーを定義します。executor の sandbox 外で親 runner に実行させる固定検証は `pipeline.parent_validations` に許可リスト ID だけを指定します。別リポジトリ構成では、ID と実行するリポジトリの組（`{ id, repo }`）も指定できます。

以前の置き場（`.specdojo/exec-agent.yaml` と、`execution_path` の下の `exec-strategy-*.yaml` の `rate_limit_policy`）は 0.19.0 から読みません。どちらかが残っていると、exec は既定値で動かずに、移す先を示すエラーで止まります。`doctor` も `agent settings` の行で同じ内容を示します。値を `exec-defaults.yaml` へ移してから、古いファイルまたはキーを消してください。

```yaml
pipeline:
  parent_validations:
    - validate-schema
    - typecheck
    - test-unit
    - test-integration
  parent_validation_concurrency: 1 # 省略時も 1（run 内と合流した run の親検証を直列化）

run:
  max_concurrent_runs: 4 # 省略時も 4（最初の run と --join の run の合計）
  git_index_lock_wait_seconds: 1200 # 省略時も 1200（index.lock の解放を待つ秒数）

rate_limit_detection:
  exit_codes: []
  stderr_patterns:
    - "rate limit"
    - "429"

# provider API へ接続できない場合の文言は provider ごとの設定を推奨
connection_error_detection:
  stderr_patterns:
    - "ECONNREFUSED"

rate_limit_policy:
  cooldown_seconds:
    rate_limit: 900
  pinned:
    action: stop # stop | wait | fallback。CLI の --on-rate-limit が優先
    max_wait_seconds: 28800 # 既定も8時間
    # fallback_executor_by: claude-expert-executor
    # fallback_reporter_by: claude-reporter
  on_non_critical:
    action: skip
  on_critical:
    action: try_next
    retry:
      max_attempts: 3
      initial_wait_seconds: 60
      backoff_multiplier: 3
      max_wait_seconds: 600
    on_exhausted: block
```

`wait` の待機中は、同一 worktree と register / pipeline の状態を別 run から保護するため project の実行ロックを保持します。register worktree の `--join` 実行は共有枠の範囲で引き続き動作できます。wait / fallback の再開時刻と切替元・切替先は pipeline state と executor evidence に記録されます。

### 5.1. project ごとの親検証の追加と除外

複数 project が同じ `exec-defaults.yaml` を参照し、一部の project だけに親検証を足す場合は、`.specdojo/specdojo.config.json` の `projects.<id>.run.parent_validations` を使います。この配列は共有 defaults の `pipeline.parent_validations` を置き換えず、その後ろへ指定順に追加されます。

```json
{
  "projects": {
    "prj-0001": {
      "run": { "exec_defaults": ".specdojo/exec-defaults.yaml" }
    },
    "prj-0002": {
      "repos": [{ "name": "specdojo-lp", "path": "../specdojo-lp" }],
      "run": {
        "exec_defaults": ".specdojo/exec-defaults.yaml",
        "parent_validations": [
          { "id": "typecheck", "repo": "specdojo-lp" },
          { "id": "lint-ts", "repo": "specdojo-lp" }
        ]
      }
    }
  }
}
```

この例では共有 defaults の検証は両 project に適用され、`specdojo-lp` の 2 件は `prj-0002` の run だけに適用されます。`prj-0001` は `specdojo-lp` を `repos` に持たなくても影響を受けません。共有側と project 側に同じ ID・同じ `repo` の組を書くと、合成後の重複として agent 起動前にエラーになります。project 固有の検証も親 runner が固定 argv で実行し、evidence には `source: runner` と実行先の `repo` が記録されます。

共有 defaults の検証を減らす場合は、`projects.<id>.run.parent_validations_exclude` に除外する検証を指定します。たとえば共有一覧が `lint-fm`・`lint-md`・`lint-ts`・`typecheck`・`test-unit`・`test-integration`・`validate-schema` の場合、文書と LP を扱う `prj-0002` だけで本体の検証を外す設定は次のとおりです。`exec-defaults.yaml` の複製は不要です。

```json
{
  "projects": {
    "prj-0001": {
      "run": { "exec_defaults": ".specdojo/exec-defaults.yaml" }
    },
    "prj-0002": {
      "repos": [{ "name": "specdojo-lp", "path": "../specdojo-lp" }],
      "run": {
        "exec_defaults": ".specdojo/exec-defaults.yaml",
        "parent_validations_exclude": [
          "lint-ts",
          "typecheck",
          "test-unit",
          "test-integration",
          "validate-schema"
        ],
        "parent_validations": [{ "id": "typecheck", "repo": "specdojo-lp" }]
      }
    }
  }
}
```

有効な一覧は「共有 defaults から除外 → project の追加」の順で求めます。この例の `prj-0002` では `lint-fm`・`lint-md`・`specdojo-lp` の `typecheck` だけが実行され、`prj-0001` の 7 件は変わりません。除外を省略するか `[]` にすると従来の追記動作を保ちます。検証以外の共有 defaults の設定も保持します。

除外の要素も ID または `{ id, repo }` です。ID だけなら `repo: project` と同じで、同じ ID のプロダクトリポジトリ向け検証は除外しません。除外先は共有一覧に存在する ID と実行先の組に限り、project の追加一覧からは除外しません。未知の ID、不正な要素、共有一覧に存在しない組の除外、除外一覧内または最終一覧内の組の重複は、agent 起動前に設定エラーになります。除外前の共有一覧自体も検証するため、除外で不正な共有設定を隠すことはできません。除外した組を追加一覧で末尾に戻すことはできます。

### 5.2. register の難易度別振り分け

`routing` は、個票の `difficulty`（`hard` / `medium` / `easy`）ごとに register pipeline の executor・reporter と、指名した agent が rate limit になったときの扱いを定義します。

```yaml
routing:
  hard:
    executor_by: sol-executor
    reporter_by: gemma26-reporter
    on_rate_limit: wait
    fallback_executor_by: opus-executor
    fallback_reporter_by: sonnet-reporter
  medium:
    executor_by: neon-executor
    reporter_by: gemma26-reporter
    on_rate_limit: fallback
    fallback_executor_by: sol-executor
    fallback_reporter_by: sonnet-reporter
  easy:
    executor_by: qwen-executor
    reporter_by: gemma26-reporter
    on_rate_limit: fallback
    fallback_executor_by: neon-executor
    fallback_reporter_by: sonnet-reporter
```

`exec run --register` は個票に `difficulty` があり、対応する表がある場合だけこの指定を使います。個票に難易度がない場合、または対応する表がない場合は、`stage_role` と `priority` による従来の自動選択へ戻ります。CLI の `--executor-by`・`--reporter-by`・`--on-rate-limit`・fallback 指定は、指定した項目だけ表より優先します。`on_rate_limit: wait` でも fallback は接続不能時の切替先として使用されます。

通常実行（`--force-restart` を含む）では、全選択項目の振り分けを解決し、指名した executor・reporter の fallback を start の記帳・plan/result の生成・worktree の作成前に検査します。CLI の段別指定が振り分けの fallback と同じ agent になる場合も設定エラーとして終了コード 1 で停止します。別の fallback を明示するか、段の agent 指定を変更して再実行します。

上の `qwen-executor` を使う `easy` の例は、変更範囲が docs・src・tests の内側で完結し、それらの外を変更しない作業に限る運用を前提にしています。難易度は優先度ではなく、必要な推論・判断と安全な変更範囲から決めます。

`specdojo init` は、選択した provider の member に合わせて 3 段階の表を生成します。provider を複数選んだ場合は、後続 provider の executor / reporter を fallback の例にも使います。

#### 5.2.1. 自動で選ぶ provider

`init` は、名簿と `providers` に全 provider の分を書きます。使わない provider の agent が仕事を受け取らないよう、自動の選択の対象を `auto_select_providers` に並べます。

```yaml
auto_select_providers:
  - claude
```

- 対象は、schedule のタスク・`grade`・レビュー・振り分けの表に当てはまらない個票のように、`stage_role` と `priority` で agent を選ぶ実行です。並べた provider の agent だけから選びます。
- `--by`・`--executor-by`・`routing` などで名前を指定した agent は、この一覧に無い provider でも動きます。
- 省略すると、名簿のすべての provider が対象です。以前の版で作った設定は、このキーが無いまま今までどおり動きます。空の一覧（`[]`）は、どの provider も自動では選びません。
- `provider` を書かない member（`command` で起動するもの）は、この一覧で絞りません。
- 知らない provider の名前があると、設定の読み込みで止まります。

#### 5.2.2. 使う provider を足す

後から別の provider にも仕事を任せるときは、次を実行します。`--dry-run` を付けると、書かずに変わる場所を示します。

```sh
npx specdojo config scaffold --provider codex
```

名簿と `exec-defaults.yaml` がそろっているとき、次のうち足りないものだけを足します。コメントと、手を加えた値は残します。

| 場所                    | 足すもの                                                                                                               |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| agent の定義・権限      | 無いファイル                                                                                                           |
| `package.json`          | `orch:` で始まる起動スクリプト                                                                                         |
| `agent-members.yaml`    | その provider の agent が 1 人もいないときだけ、標準の agent と別名                                                    |
| `providers`             | `providers.<name>` が無いときだけ、標準の起動の設定                                                                    |
| `auto_select_providers` | このキーがあるときだけ、provider の名前                                                                                |
| `routing`               | 代わりの agent が書かれていない難しさに `fallback_executor_by`・`fallback_reporter_by`。表が無く、一覧が空なら表を作る |

`on_rate_limit` を含む既存の値は変えません。どの難しさをどの provider に任せるかは、`routing` を直して決めます。ファイルの書き方のために行を差し込めないときは、名簿と `exec-defaults.yaml` には何も書かずに止まり、手で足す内容を示します。

2 つのファイルが無いリポジトリでは、`config scaffold` は agent の定義などを置くだけです。先に `npx specdojo init --exec --provider <name>` で作ります。仕事の割り当てに加えず、配布されるファイルだけを置くときは `--files-only` を付けます。

### 5.3. 親検証の設定

親検証は、executor の sandbox の外で親 runner が実行する検証です。executor の成功後・reporter の起動前に、`pipeline.parent_validations` に並べた ID の検証を実行します。その前に、run が変えたテストの側のコードを検査し、危険な処理があれば検証を実行せずに止まります（「親検証とテストのコードの検査」）。

`init` は、その時点の `package.json` に script がある検証だけを `pipeline.parent_validations` に書きます。検査の script を後から足したときは、次で反映します。

```sh
npx specdojo config scaffold --parent-validations
```

対象は `lint-ts`・`lint-fm`・`lint-md`・`test-integration`・`validate-schema`・`typecheck`・`test-unit` のうち、script があり、まだ書かれていないものです。すでにある指定（`{ id, repo }` の形を含む）は変えません。ほかの ID とプロダクトリポジトリの検証は手で書きます。

#### 5.3.1. 指定できる ID

ID は組み込みの許可リストで固定のコマンドへ解決され、親 runner が `shell: false` の固定 argv で実行します。設定や executor evidence に command・引数を書くことはできません。未知の ID と重複した ID は、agent 起動前の設定エラーになります。許可される ID は次の 14 個で、正本は `src/exec/parent-validation.ts` の `ParentValidationId` です。

| ID                 | コマンド                   | 検査の内容と前提                                                                                                                                            |
| ------------------ | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `validate-schema`  | `npm run validate:schema`  | schema 検証                                                                                                                                                 |
| `typecheck`        | `npm run typecheck`        | TypeScript の型検査。Vitest は型検査を行わない。指定しないと、型エラーは統合時の pre-commit hook まで見つからない。早めに止めるため、`test-unit` の前に置く |
| `test-unit`        | `npm run test:unit`        | 単体テスト                                                                                                                                                  |
| `test-integration` | `npm run test:integration` | 統合テスト                                                                                                                                                  |
| `test-docs`        | `npm run test:docs`        | `docs/ja/specdojo/**`・`docs/specdojo/**` の実際の文書を読むテストだけ                                                                                      |
| `lint-ts`          | `npm run lint:ts`          | ESLint。`lint-fm`・`lint-md` と同じく、指定しないとエラーは統合後の `npm run check` まで持ち越される                                                        |
| `lint-fm`          | `npm run lint:fm`          | frontmatter の lint                                                                                                                                         |
| `lint-md`          | `npm run lint:md`          | Markdown の lint                                                                                                                                            |
| `lint-fm-changed`  | `npm run lint:fm:changed`  | 作業ツリーで変えた Markdown だけの frontmatter の lint                                                                                                      |
| `lint-md-changed`  | `npm run lint:md:changed`  | 作業ツリーで変えた Markdown だけの lint                                                                                                                     |
| `lint-mermaid`     | `npm run lint:mermaid`     | Mermaid の図の構文。markdownlint と remark は図の中身を検査しない。検査に使う Mermaid の依存が必要                                                          |
| `lint-d2`          | `npm run lint:d2`          | D2 の構文。docs-site の依存と、PATH 上の D2 CLI v0.9.0 が必要。CLI の未導入・版違いは未検査として失敗する                                                   |
| `build`            | `npm run build`            | ビルドの確認。agent の sandbox 内で npm を実行できない環境でも、統合前に確かめられる                                                                        |
| `format-check`     | `npm run format:check`     | コード整形の確認。用途は `build` と同じ                                                                                                                     |

#### 5.3.2. 検証を実行するリポジトリ

`specdojo.config.json` の project に `repos` を宣言した別リポジトリ構成では、`pipeline.parent_validations` の要素に `{ id, repo }` を書き、検証を実行するリポジトリを割り当てられます。ID だけの要素はプロジェクトリポジトリで実行します。`repo` には、プロジェクトリポジトリを表す `project` か、`repos` で宣言したプロダクトリポジトリの名前を書きます。

```yaml
pipeline:
  parent_validations:
    - lint-md # プロジェクトリポジトリ（文書の lint）
    - validate-schema # プロジェクトリポジトリ（schema 検証）
    - { id: typecheck, repo: app1 } # プロダクトリポジトリ app1
    - { id: test-unit, repo: app1 }
    - { id: test-unit, repo: app2 } # 同じ ID を別のリポジトリにも割り当てられる
```

- 親 runner は、割り当てたリポジトリの task worktree（`<worktree_base>/<task-id>/<repo>/`）を `cwd` にして検証を実行します。そのリポジトリに変更が無くても省略しません。統合先の破損を検出するためです。
- evidence の親検証の結果には `repo` を記録します。記録するのは、task がプロダクトリポジトリを持つ場合か、要素が `{ id, repo }` の場合です。`repos` を持たない project で ID だけを書いた場合、evidence と実行場所は従来と同じです。
- executor がプロダクトリポジトリの検証を `not_run` または `not_applicable` として報告するときは、`npm run <script> --prefix <path>`（`<path>` はプロダクトの task worktree のパス）、`<repo>:<path>`、または `$SPECDOJO_REPO_<NAME>` / `${SPECDOJO_REPO_<NAME>}` のように対象リポジトリをコマンドへ含めます。executor がプロダクトの script を流すときも `npm run <script> --prefix <path>` の形にします。`npm --prefix <path> run <script>`、丸括弧で囲んだコマンド、環境変数を含むコマンドは、agent の権限で拒まれることがあります。runner はコマンドとリポジトリの組で照合し、別のリポジトリでの成功は代用しません（[[specdojo:exec-outcome-guide|exec結果の判定・再開ガイド]] の「検証結果の判定」を参照）。
- ログと block 理由では、プロダクトリポジトリの検証を `<repo>:<id>`（例: `app2:test-unit`）と表示します。
- task の worktree が無いリポジトリへ割り当てた検証は、コマンドを起動せずに `failed` になります。`repos` に無い名前を書いた場合も同じです。
- 同じ `id` と `repo` の組の重複、`id`・`repo`・`paths`・`parallel`・`related` 以外のキー、`id` だけのオブジェクトは、agent 起動前の設定エラーになります。`paths`・`parallel`・`related` は「変更に応じた検証の選び方」で説明します。
- 実行するコマンドは、どのリポジトリでも ID ごとの固定 argv です（例: `test-unit` は `npm run test:unit`）。リポジトリ別に command や npm script 名を指定する手段は設けません。プロダクトリポジトリの npm script 名が異なる場合は、プロダクト側の `package.json` に許可リストと同じ名前の script（`test:unit` など）を用意してください。用意できない検証は、そのリポジトリへ割り当てないでください。script が無いまま割り当てると、`npm run` が失敗して親検証は `failed` になります。

#### 5.3.3. 変更に応じた検証の選び方

要素に `paths` を書くと、変更の種類で検証を選べます。親 runner は executor が変えたファイルを `paths` の glob（`**`・`*`・`?`・`{a,b}`、割り当てたリポジトリからの相対）と照らし、合うファイルが無ければ検証を流さず `not_applicable` として記録します。`not_applicable` は失敗として扱わず、executor が同じ検証を `not_run` と報告していても block しません。次の場合は `paths` があっても流します。

- `paths` を書かない検証（迷う場合は書かずに、今までどおり毎回流します）。
- 変更一覧が無い、または evidence の上限（1,000 件）で切れた場合。
- reporter の再開の前に統合先を取り込んだ後の再検証。

```yaml
pipeline:
  parent_validations:
    - lint-md
    - validate-schema # 文書だけの変更でも流す
    - { id: typecheck, paths: ["{src,tests,tools}/**", "tsconfig*.json"] }
    - { id: test-unit, paths: ["{src,tests,tools}/**", "docs/ja/specdojo/**", "vitest.config.*"] }
```

要素に `parallel: true` を書くと、直前・直後の `parallel: true` の要素と同時に流します。書かない要素は従来どおり 1 本ずつ、設定の並び順で流します。結果は設定の並び順で記録します。lint のような軽い検証だけに使い、vitest を使う test の検証には付けません。

文書だけを変えた run の検証は、次の ID で軽くできます。

- `lint-md-changed` と `lint-fm-changed` の範囲は、統合の commit の hook と同じです。変更が無ければ何もせず成功します。設定や lint の規則のファイルを変えた run では、`paths` を付けた全体の `lint-md` / `lint-fm` も併せて流します。
- `test-docs` を使う場合は、`test-unit` と `test-integration` の `paths` から文書を外し、文書だけの変更ではこの検証を流します。

```yaml
pipeline:
  parent_validations:
    - { id: lint-md-changed, parallel: true }
    - { id: lint-fm-changed, parallel: true }
    - { id: lint-md, paths: ["packages/docs-lint/**", ".markdownlint*"], parallel: true }
    - { id: test-docs, paths: ["docs/ja/specdojo/**", "docs/specdojo/**"] }
```

`test-unit` と `test-integration` の要素に `related: true` を書くと、変更したファイルに関係するテストのファイルだけを流します。書かなければ今までどおり全件を流します。親 runner は `tests/` 配下の各テストから相対 import（実行時に消える `import type` / `export type` の文は除きます。型の変化は `typecheck` が全件で確かめます）と、テストが子プロセスで起動するファイル（`src/specdojo.ts` など。`dist/<name>.js` は `src/<name>.ts` とみなす）を辿り、変更したファイルに依存するテストのファイルを固定の npm script の `--` の後ろへ渡します。見逃しを避けるため、次の場合は全件を流します。

- 変更一覧が無い、または evidence の上限で切れた場合。
- 関係するテストが 1 つも見つからない場合。
- テストの基盤や設定を変えた場合（`vitest.*`・`tests/helpers/**`・`tests/setup/**`・`tests/fixtures/**`・`package.json`・`package-lock.json`・`tsconfig*.json`・`lefthook.yml`・`.specdojo/**`・`docs/specdojo/**`）。
- `src/`・`tests/`・`tools/`・`packages/`・`scripts/` 配下でコード以外のファイル（YAML・snapshot など）を変えた場合。

ソースや文書のディレクトリを走査して規則を確かめるテストは、import では変更とつながりません。親 runner はテストと、テストが読み込む `tests/` 配下の補助のコードから、走査を自動で見分けます。ディレクトリを列挙する呼び出し（`readdir`・`glob`・`git ls-files` など）があり、実リポジトリ（`process.cwd()`・`import.meta` など）を起点にするテストは、コードに書かれたディレクトリ（`src`・`docs/en` など）を走査するものとみなし、その中のファイルを変えたときに一緒に流します。範囲が読み取れなければリポジトリの全体とみなします。一時ディレクトリだけを読むテストは対象にしません。変更に当たるのが走査するテストだけの場合は、関係するテストが見つからない場合と同じく全件を流します。

コードの文面から判定するため、次の走査は見分けられません。テストの中に、列挙の呼び出しと走査するディレクトリのパスを直接書くと選ばれます。

- 子プロセスのコマンドやツールの中だけで行う走査。
- 読み込んだ関数が、さらに別のモジュールに任せて行う走査。
- `require` や別名を通して呼ぶ関数の走査。
- 範囲の一部だけをコードに書き、残りを実行時に決める走査。

選んだ結果は、その検証の evidence の `test_selection` に残ります。`mode`（`related` か `full`）、`reason`（絞った・戻した理由、どのテストにも依存されない変更したファイル、走査のために加えたテストと変更に当たったディレクトリ。1,000 字を超えた分は切ります）、`selected_tests`（流したテスト）、`omitted_tests`（流さなかったテスト）です。`summary` の先頭にも `related tests only (...)` または `full run (...)` を付けます。絞って `passed` になった検証も `commit_hook_skips` の `covered_by` を満たすため、統合の commit の全件の hook（`npm test` など）も流れません。

```yaml
pipeline:
  parent_validations:
    - {
        id: test-integration,
        paths: ["{src,tests,tools,scripts,packages}/**", "vitest.*"],
        related: true,
      }
```

`related: true` は統合の前の確認を速くするためのもので、全件の代わりにはなりません。全件を流す時機（夜間・リリースの前）と失敗したときの直し方は、[[specdojo:exec-operation-guide|exec運用ガイド]] の「executor / reporter pipelineの実行と復旧」を正本とします。

### 5.4. 統合と result の作成の設定

`pipeline.commit_hook_skips` は、runner の統合の commit で流し直さない Git hook（lefthook のコマンド名）を宣言します。`covered_by` に並べた親検証がその run ですべて `passed` のときだけ、commit を `LEFTHOOK_EXCLUDE` 付きで実行します。`not_applicable` や失敗した検証は代わりにならないため、その場合は hook を流します。人が手で commit するときの hook は変わりません。

```yaml
pipeline:
  commit_hook_skips:
    - { hook: typecheck, covered_by: [typecheck] }
    - { hook: test, covered_by: [test-unit, test-integration] }
    - { hook: test, covered_by: ["cli:test-unit", "cli:test-integration"] }
```

どのリポジトリの hook を外すかは、`covered_by` のラベルで決まります。

- `<id>` だけを並べた要素は project のリポジトリへの commit に、`<repo>:<id>` だけを並べた要素はそのプロダクトリポジトリへの commit に効きます。`cli:test-unit` の結果でほかのリポジトリの hook は外れません。
- 複数のリポジトリのラベルを混ぜた要素は、どの commit でも hook を外しません。同じ名前の hook を複数のリポジトリで外すときは、上の例のようにリポジトリごとに要素を分けます。
- プロダクトリポジトリの commit では、親検証を始めたときと commit するときの内容（`HEAD` と未 commit の変更）が同じときだけ外します。再開で統合先を取り込んだ後など、内容が変わっていれば hook を流します。

外した hook は `commit hooks skipped (covered by passed parent validations): ...`、内容が変わったため外さなかった hook は `commit hooks kept (...)` としてログに出ます。プロダクトリポジトリの行は `<repo>:` で始まります。

`pipeline.post_integration` は、worktree 実行の統合の commit の後に親 runner が流す処理を `{ id, paths }` で指定します。ID は固定の許可リストで、現在は `build-dist`（`npm run build`）だけです。未知の ID、`paths` の欠落・空・空文字、`command` / `args` / `repo` などの余分な項目、ID の重複は設定の読み込みで拒否します。処理は統合の commit の差分が `paths` に当たるときだけ、exec のロックを持ったまま流すため、同時に流れる run の統合と重なりません。失敗しても統合は戻さず、`dist/.specdojo-build-failed` を置いて次の `exec` を dist-freshness の判定で止めます。結果は run の記録の `post-integration.log` に `passed` / `failed` / `skipped`（`paths` に当たらない）として残ります。

```yaml
pipeline:
  post_integration:
    - id: build-dist
      paths: ["src/**", "tsconfig*.json"]
```

`pipeline.mechanical_result` を `true` にすると、edit result を reporter の agent を起動せずに runner が作ります。対象は、結果が完了で executor が `final_message` を返した edit だけです。実施内容は `final_message` の各行で、進め方には runner が作ったことを書きます。review、block、描画の失敗は従来どおり reporter が書きます。既定は `false` です。

### 5.5. run 全体の設定

`run.grade_execution` は、`grade run` の既定の実行場所です。`run.register_execution` と同じく `worktree` または `in-place` を指定し、省略時は従来どおり `in-place` です。CLI の `--worktree` / `--in-place` が設定を上書きします。`worktree` では、結果を専用の worktree のブランチへ commit し、run の最後に現在のブランチへ 1 回で取り込むため、流している間も作業ツリーが clean のまま保たれます。exec の worktree の中で動く入口（review 前の grade、`job-grade-kata`・`job-grade-deliverable`）は `--in-place` を明示しており、この設定に影響されません。取り込みの詳細は [[specdojo:command-reference-grade|CLIコマンドリファレンス（grade）]] の `grade run` を参照してください。

`run.grade_same_agent` は、`grade run` の評価役が、文書を書いた agent と同じ主体（名簿の同じ agent。別名を含み、モデルだけの一致は含まない）のときの動作です。`warn`（省略時）は警告して評価を続け、評価結果の `editor_match` に一致を残します。`stop` は agent を起動せずにエラーで終わります。使える agent が 1 つだけの project でも評価できるよう、省略時は `warn` です。人が書いた文書と、書いた主体が分からない文書は、どちらの値でも照合せずに評価します。照合の方法は同じリファレンスの `grade run` を参照してください。

`run.max_concurrent_runs` は、同じ project で同時に動かせる `exec run` プロセスの数の上限です。最初の run と、register の worktree 実行へ `--join` で合流する run の合計で数えます。正の整数だけを指定でき、省略時や不正な値の場合は `4` です。`1` を指定すると `--join` は無効になります。現在の使用数は `exec slots --project <project-id>` で確認できます。

`run.git_index_lock_wait_seconds` は、runner の統合・記帳などの git 操作が、別のプロセス（手の commit の pre-commit hook など）が握る `index.lock` の解放を待つ秒数です。0 以上の整数だけを指定でき、省略時は `1200`（20 分）です。不正な値は設定の読み込みでエラーになります。最初の 10 回は 1.5 秒間隔、その後は 5 秒間隔でやり直し、待っている間は 30 秒ごとに `warning: waiting for index.lock to be released (elapsed <経過> / limit <上限>, lock: <パス>, ...)` を出力します。上限を越えると、lock のパスと原因の候補（hook の実行中、または異常終了した git が残した古い lock）を添えて失敗します。最初の 10 回の後、lock のファイルが残っているのに git のプロセスが 1 つも動いていない場合は古い lock とみなし、上限を待たずに `index.lock looks stale` で失敗します。この判定は Linux の `/proc` で行います。読めない環境（macOS・Windows）では、lock のファイルの更新から 1 時間を過ぎていれば古い lock とみなし、それより新しければ上限まで待ちます。runner は lock のファイルを消しません。git のプロセスが動いていないことを確かめてから、人が消してください。hook の失敗は取り合いとみなしません。hook の出力に `index.lock` の文字があっても、やり直さずに hook の失敗として返します。

runner の統合・記帳が互いの順番を待つ scheduler lock の上限も、この値から決まります（`run.git_index_lock_wait_seconds` に 20 分を足した長さ。既定では 40 分）。待ち方は [[specdojo:exec-worktree-guide|exec worktree運用ガイド]] の「merge」を参照してください。

`pipeline.parent_validation_concurrency` は、1 つの `exec run` プロセスの中で親検証を同時に実行できる項目数の上限です。正の整数だけを指定でき、省略時は `1` です。`--parallel` で複数項目を並行実行しても、親検証は項目単位で 1 本ずつ直列に実行されます。vitest は検証ごとに複数の worker を起動するため、検証が重なるとコンテナの負荷で成果物と無関係なタイムアウトが起きます。これを防ぐための既定値です。制限の対象は親検証だけで、executor と reporter は `--parallel` のとおり並行に動きます。空きを待つ項目は `Waiting for parent validation slot: <項目> (<検証 ID>); running: <実行中の項目>` をログへ出力し、枠を得たときに `Parent validation slot acquired: <項目>` を出力します。

この直列化は、同じ `exec run` プロセス内の全経路に適用されます。対象は executor 成功後の検証、reporter 再開前の検証の再実行、`exec trial` の検証です。同じ project の `exec run` は `exec-run.lock` によって run 全体で排他されるため、通常は別プロセスの検証が重なることはありません。register の worktree 実行へ `--join` で合流した run どうしは並行して動くため、`exec-run.lock` または合流の枠を取得したプロセスは、同じ上限の枠を `exec/.locks/parent-validation/` にも取得します。これにより、合流した run を跨いでも親検証は `parent_validation_concurrency` 本までに抑えられます。別プロセスの枠を待つ項目は `Waiting for parent validation slot held by another exec run: <項目> (<検証 ID>)` をログへ出力します。枠は heartbeat 付きのロックで、プロセスが異常終了した場合は heartbeat が止まってから 30 秒で stale とみなされ、後続の run が奪取します。このため、解放漏れで無関係な run が止まり続けることはありません。別 project の run を同時に起動した場合は、ロックの配置が異なるため、互いの検証が重なり得ます。executor が sandbox 内で実行する検証は runner の管理外です。このため、vitest を使う `test-unit` / `test-integration` は `parent_validations` へ寄せ、executor には実行させません。

#### 5.5.1. register の実行場所

`run.register_execution` は、`exec run --register` の既定の実行場所です。`worktree` または `in-place` を指定します。省略時は既存リポジトリとの互換性のため `in-place` です。CLI の `--worktree` / `--in-place` は設定を上書きし、同時指定はエラーになります。

#### 5.5.2. 統合後の review と自動 close

`run.register_post_review` は、register の worktree 統合後に読み取り専用 review pipeline を実行し、todo / issue を verdict に応じて自動 close または `waiting` へ遷移するかを指定する boolean です。既定は `false` です。CLI の `--post-review` でもその run だけ有効にできます。review executor の既定は `claude-expert-review-executor` で、`--review-by` が優先されます。詳しい判定と、runner 自身を変更した項目を自動 close しない規則は [[specdojo:exec-operation-guide|exec運用ガイド]] を参照してください。

### 5.6. provider ごとの設定

provider ごとに挙動が異なる設定は `providers.<provider>` に置きます。各キーは対応するグローバル値を完全に置き換え、未指定のキーはグローバル値にフォールバックします。`<provider>` は `.specdojo/agent-members.yaml` の member の `provider` に対応します。指定できるキーは次のとおりです。

- `command_template`: その provider の agent を起動するコマンドテンプレート。`{nickname}`・`{model}`・`{effort}`・`{mode}`・`{proficiency}` と `command_params` の変数を member 属性で展開します。member に `model`・`effort` がある場合は `command_params`（`by_nickname` を含む）より優先し、持たない member はこれまでどおり `command_params` の値を使用できます。グローバル既定は持ちません。
- `command_params`: テンプレートの追加変数表。`by_mode.<mode>`、`by_proficiency.<proficiency>`、`by_nickname.<nickname>` に変数名と値の組を置きます。同じ変数は `by_nickname`、`by_proficiency`、`by_mode` の順で優先します。

`frontier` member を起動する provider には、`command_params.by_proficiency.frontier` が必要です。未定義なら member 名と不足する設定パスを示して起動前に停止します。member の `command` 上書きでも同じ検査を行います。追加変数が不要なら `frontier: {}` と書けます。`specdojo init` の雛形は、Codex に `{ effort: xhigh }`、ほかの標準 provider に `{}` を用意します。既存リポジトリでは、member の追加に先立ってこの設定を加えます。

- `rate_limit_detection`: provider 固有の検出シグナル（`stderr_patterns` を優先します）。
- `connection_error_detection`: provider API やローカル LLM へ接続できない場合の検出シグナル（`stderr_patterns` を優先します）。
- `rate_limit_policy`: provider 固有のリトライ／フォールバック／block ポリシー。
- `rate_limit_policy.cooldown_seconds`: reset / retry-after が無い retryable signal にだけ使う明示的な延期秒数。未指定の kind は再開時刻を推定しません。
- `max_concurrency`: その provider の agent を 1 ラウンドで同時に走らせる上限（正の整数）。未指定・0 以下・非整数は「上限なし」として扱います。
- `agent_timeout_seconds`: その provider の agent の CLI を 1 回起動してから終わるまでの時間の上限（秒、1〜2147483 の整数）。未指定なら上限はなく、CLI が終わるまで待ちます。範囲外や整数でない値は起動前にエラーで止めます。
- `allow_commands`: claude・opencode の edit executor に追加で許すコマンド。書き方は「claude の edit executor に許すコマンド」と「opencode の edit executor に許すコマンド」を参照してください。

`{nickname}` のような `{lower_snake}` は実行のたびに展開される実行時変数であり、ファイルに記法のまま残った状態が完成形です。テンプレート成果物の記入プレースホルダ `_UPPER_SNAKE_`（一度埋めたら消える）とは別の記法で、使い分けは [[specdojo:template-authoring-standard|Template 記述標準]] の `他のプレースホルダ記法との使い分け` を正本とします。

```yaml
providers:
  claude:
    command_template: "claude -p --verbose --agent {agent} --model {model} --settings .specdojo/claude/settings.{mode}.json"
    command_params:
      by_mode:
        edit: { agent: claude-executor }
        review: { agent: claude-review-executor }
        report: { agent: claude-reporter }

  codex:
    command_template: 'codex exec --ephemeral --sandbox workspace-write -c approval_policy="never" -c sandbox_workspace_write.network_access=false --model {model} -c model_reasoning_effort="{effort}"'
    command_params:
      by_proficiency: # member に effort がないときの値を proficiency で切り替える
        normal: { effort: medium }
        expert: { effort: high }
        frontier: { effort: xhigh }
      by_nickname:
        sol-review-executor: { effort: xhigh }
```

`by_nickname` は、member に持たせない変数などを同じ provider の一部 member だけ差し替える用途です。層をまたぐ同名変数は意図的な上書きとして許可されます。一方、`nickname`、`mode`、`proficiency` は組み込み変数なので、どの `command_params` 層でも再定義できません。

Claude Code と OpenCode は、member の identity と `--agent` で選ぶ役割定義を分けます。実体 member の `model` は `{model}` へ、`command_params` の `agent` は `{agent}` へ展開し、同じ役割ファイルを複数モデルで共有します。edit / review / report は `by_mode`、expert や grade のように mode だけで一意に決まらない役割は `by_proficiency` または `by_nickname` で `agent` を上書きします。

`stderr_patterns` の文言は、stdout と stderr それぞれの末尾の 10 行（空行を除く）のうち、CLI 自身の通知の形をした行だけで探します。作業の対象の文章・コード・検索結果に引用された文言は数えません。通知の形とみなすのは次の行です。

- `Error:`・`API Error:` などのエラーの見出しで始まる行
- `You've hit …` のように利用者へ知らせる行
- 文言で始まり、そこで終わるか記号・数字が続く行
- 文言に `reached`・`exceeded` などが続く短い知らせの行
- JSON 出力のエラーの項目

`connection_error_detection` は、provider API やローカル LLM へ接続できない失敗を `rate_limit_detection` と同じ終了コード・出力パターンの仕組みで検出します。`--fallback-executor-by` / `--fallback-reporter-by` または `rate_limit_policy.pinned` の対応する fallback があれば、`--on-rate-limit` の値とは独立して代替 agent へ1回だけ切り替えます。fallback が無い場合は通常の agent 失敗として停止します。接続エラーでは同じ agent の `wait` は行いません。切替原因は pipeline state・executor evidence・result に記録されます。文言は provider ごとに異なるため、`providers.<provider>.connection_error_detection` へ置くことを推奨します。

`max_concurrency` は、同一ホストの単一モデルを共有する provider（例: ローカル Ollama の `opencode`）が複数同時起動でメモリ競合・モデルロード待ちにより不安定になるのを防ぐために使います。グローバルな `--parallel` を下げずに、その provider だけを直列化できます。適用範囲と数え方は次のとおりです。

- 自動選択（`exec run --auto`）: 1 つの `exec run` プロセスの中で数えます。
- register の worktree モードで実行する executor / reporter pipeline（`--parallel` / `--resume` を含む）: 各 stage が個別に `exec/.locks/provider-<provider>/` の枠を取得し、空くまで待ちます。`--join` で合流した run を跨いで数えます。別 provider の executor を並列化しつつ、同一 provider の reporter だけを直列化できます。
- Schedule phase の `agent`、`--by` / `--edit-by` / `--review-by` / `--executor-by` / `--reporter-by` による明示指定、Schedule task の resume 実行: 適用しません。register の worktree 実行での指名は、上の項目に従います。

```yaml
providers:
  opencode:
    # opencode は現在実行中の数を同時 1 つに制限する（他 provider は --parallel のまま並列）。
    max_concurrency: 1
```

`agent_timeout_seconds` は、固まった agent が run と実行枠を占め続けるのを防ぎます。上限を設定した provider の CLI は、runner が専用のプロセスグループで起動します。上限に達すると、そのグループへ SIGTERM を送り、10 秒後もプロセスが残れば SIGKILL を送ります。CLI が起動した孫のプロセスも同じグループに入るため、残りません。止めた後は rate limit・接続エラーの検出に掛けず、別の agent への切り替えや再試行もしません。run は block になり、理由に `agent timed out after <秒>s (providers.<provider>.agent_timeout_seconds)` が残ります。対象は executor・reporter・in-place・Job の agent の起動です。上限を設定しない provider は従来どおり、runner と同じプロセスグループで起動します。

```yaml
providers:
  claude:
    # 1 回の起動が 2 時間を超えたら止めて block にする。
    agent_timeout_seconds: 7200
```

#### 5.6.1. Windows での起動

agent のコマンド（`command_template` と member の `command`）は、Linux・macOS では `/bin/sh`、Windows では Git for Windows の `bash.exe` で動きます。PowerShell や `cmd.exe` から `specdojo` を起動しても同じです。executor・reporter のほか、`exec trial`・監視の診断・受信箱の仕分けにも当てはまり、一重引用符・コマンドの前の環境変数・`"$(cat)"`・空白を含むパスは Linux・macOS と同じ書き方で使えます。job と routine の段は `cmd.exe` のままです（[[specdojo:job-sequence-guide|ジョブシーケンスガイド]]）。

`bash.exe` は次の順に探します。WSL を起動する `C:\Windows\System32\bash.exe` などは選びません。

1. 環境変数 `SPECDOJO_GIT_BASH` の絶対パス。使えない値なら、ほかの候補へ移らずに止まります。
2. `git --exec-path` から求めた Git for Windows の導入先の `bin\bash.exe`。
3. 既定の導入先（`Program Files\Git` と、利用者ごとに導入した `%LOCALAPPDATA%\Programs\Git`）の `bin\bash.exe`。

見つからないときは、`doctor` と、agent を起動する前の `exec run`・`exec resume` などが、導入を案内して終了コード 1 で止まります。`exec run --dry-run` は agent を起動しないため確かめません。

Windows では次の点に注意します。

- Git Bash がパスと見なした引数や環境変数を書き換えないよう、`MSYS_NO_PATHCONV=1`・`MSYS2_ARG_CONV_EXCL=*`・`MSYS2_ENV_CONV_EXCL=*` を付けて起動します。この環境変数は agent と、agent が開く Git Bash にも引き継がれます。Windows の実行ファイルへ `/c/...` や `/tmp/...` の形のパスを渡しても変換されないため、相対パスか `cygpath -w` で直したパスを使います。
- Windows のコマンド行は 32,767 文字までです。`"$(cat)"` でプロンプトを引数に渡す provider（copilot・antigravity）は、長い plan で起動に失敗することがあります。stdin で渡す claude・codex・opencode は、この上限に当たりません。

### 5.7. 見張りの手当て

`watch` は、`orchestrator watch-scan` が分けた止まりの種類ごとに打つ手当てを選びます。どの手当ても既定は `none` で、`watch` を書かなければ見張りは記録と報告だけを行います。判断が要るもの・中断・分けられなかったものには、設定に関係なく手を打ちません。手当ての動きと記録は [[specdojo:exec-watch-guide|実行の見張りガイド]] の「止まった実行に手当てを打つ」を正本とします。

```yaml
watch:
  remedies:
    usage_limit:
      action: wait # none | wait | fallback
      fallback_executor_by: sonnet-executor
      fallback_reporter_by: sonnet-reporter
      switch_after: 12h # 解除がこれより先なら代わりの agent へ替える
      unknown_resume_wait: 1h # 解除の時刻が読めないときに待つ時間
    load_timeout:
      action: rerun # none | rerun
    needs_target_sync:
      action: sync # none | sync
  max_attempts: 3
  attempt_window: 24h
```

| キー                                       | 内容                                                                                                                    |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `remedies.usage_limit.action`              | `wait` は解除の時刻を過ぎてから同じ agent で再開する。`fallback` はすぐに代わりの agent で流し直す                      |
| `remedies.usage_limit.fallback_*_by`       | 代わりの executor・reporter の nickname。`fallback` では少なくとも一方が要る。`wait` で書くと、長い上限のときだけ替える |
| `remedies.usage_limit.switch_after`        | `wait` で解除の時刻がこれより先なら、claim を取り消して代わりの agent で流し直す。既定 `12h`                            |
| `remedies.usage_limit.unknown_resume_wait` | 解除の時刻が読めないとき、止まった時刻からこれだけ待つ。既定 `1h`                                                       |
| `remedies.load_timeout.action`             | `rerun` は止まった段から再開し、失敗した親検証を流し直す                                                                |
| `remedies.needs_target_sync.action`        | `sync` は worktree を統合先に同期してから再開する                                                                       |
| `max_attempts`                             | 同じ対象に `attempt_window` の間に打つ手当ての上限。達したら手当てを止める。既定 `3`                                    |
| `attempt_window`                           | 回数を数える期間。既定 `24h`                                                                                            |

期間は `<正の整数><m|h|d>` で書きます。不正な値は `exec run` などが exec-defaults を読む時点でエラーになります。

### 5.8. 判断が要る止まりの診断

`watch.diagnosis.by` に読み取り専用の診断用 member（`mode: review`）を指定すると、`needs_decision` の止まりについて診断と次の手の案を依頼します。省略時は起動しません。起動コマンドは通常の名簿と provider の `command_template`・`command_params`（または member の `command`）から解決します。

```yaml
watch:
  diagnosis:
    by: watch-diagnoser
    max_per_night: 3
    timeout_seconds: 300
```

`max_per_night` は 1〜100（既定 3）、`timeout_seconds` は 1〜3600 秒（既定 300）です。1 晩は登録簿の日付の時間帯の正午から翌正午までとし、夜中の日付変更では回数を戻しません。失敗・時間切れ・中断も 1 回と数えます。同じ止まりの鍵には翌晩も再依頼しませんが、初回の見張りが中断した場合に限り、上限内で 1 回だけ再診断します。再診断も起動した晩の上限に数えます。時刻や状態が変わった止まりは別件です。診断の動作と記録は [[specdojo:exec-watch-guide|実行の見張りガイド]] の「判断が要る止まりの診断案」を参照してください。

有効にする前に、診断専用 member の起動コマンドと provider 設定で読み取り専用の権限を用意してください。`mode: review` とプロンプトだけでは OS の書き込み権限は制限されません。一般の executor・reporter の書き込み許可を継がせず、shell による書き込み・状態変更、編集ツール、MCP を禁止します。agent は標準入力で渡す playbook と止まりの記録を読み、標準出力へ案を返します。朝報告への書き込みは見張りが代行するため、agent へのファイル書き込み許可は不要です。保護された設定は人が確認して適用します。

## 6. executor / reporter pipeline の構成

pipeline は、成果物の編集と検証を行う executor と、evidence から result を構成する reporter の 2 stage で 1 タスクを実行します。設定は phase（`agent_pipeline.stages`）、member（`stage_role`）、provider（`command_template`）の 3 箇所に分かれ、それぞれの責務は `設定ファイルの分担` と同じです。実行結果の判定・停止・再開の動きは [[specdojo:exec-outcome-guide|exec結果の判定・再開ガイド]] を参照してください。

### 6.1. ローカルLLM構成（executor / reporter とも同一 provider）

ローカル Ollama の同一モデル（例: Gemma）で両 stage を実行する構成です。phase には nickname を書かず、stage ごとの要件だけを定義します。

```yaml
phase_sets:
  first-pass:
    - id: draft
      name: 起草
      execution: agent
      task_suffix: "010"
      mode: edit
      agent_pipeline:
        stages:
          - stage_role: executor
            proficiency: normal
          - stage_role: reporter
            proficiency: normal
```

member 側は、両 stage の agent を同じ provider と `model` で定義し、`stage_role` と `mode` を分けます。`model` は後の `command_template` の `{model}` に、`mode` は `command_params.by_mode` から `{agent}` を選ぶのに使うため、省くとコマンドを組み立てられません。reporter の `mode` は `report` にします。`stage_role` を持たない既存の単一 agent は従来フロー専用として残ります。

```yaml
version: 1
members:
  - nickname: gemma-executor
    display_name: OpenCode Gemma Executor
    email: null
    roles: []
    type: agent
    provider: opencode
    model: ollama-local/gemma4:31b-mlx-work-64k
    mode: edit
    stage_role: executor
    capabilities: []
    proficiency: normal
    priority: 1

  - nickname: gemma-reporter
    display_name: OpenCode Gemma Reporter
    email: null
    roles: []
    type: agent
    provider: opencode
    model: ollama-local/gemma4:31b-mlx-work-64k
    mode: report
    stage_role: reporter
    capabilities: []
    proficiency: normal
    priority: 1

aliases:
  - nickname: opencode-executor
    alias_of: gemma-executor
  - nickname: opencode-reporter
    alias_of: gemma-reporter
```

同一ホストの単一モデルを両 stage が共有するため、provider に `max_concurrency: 1` を設定して直列化します（「provider ごとの設定」を参照）。

```yaml
providers:
  opencode:
    max_concurrency: 1
    command_template: "opencode run --agent {agent} --model {model}"
    command_params:
      by_mode:
        edit: { agent: opencode-executor }
        review: { agent: opencode-review-executor }
        report: { agent: opencode-reporter }
```

### 6.2. クラウド executor とローカル reporter の混在構成

複雑な編集判断が必要な phase では、executor だけをクラウド provider の expert agent にし、reporter はローカルのまま共有できます。provider の利用枠を phase 単位で割り当てる場合は `agent` で固定し、誰でもよい場合は stage ごとの要件だけを定義します。

```yaml
phase_sets:
  deep-pass:
    - id: draft
      name: 起草
      execution: agent
      task_suffix: "010"
      mode: edit
      agent:
        executor: codex-expert-executor
        reporter: opencode-reporter
      agent_pipeline:
        stages:
          - stage_role: executor
            capabilities: [web_search]
            proficiency: expert
          - stage_role: reporter
            proficiency: normal
```

executor 候補は provider をまたいで `capabilities` / `proficiency` / `priority` で選ばれます。クラウド provider 側は既存の command template をそのまま使い、member に `stage_role: executor` と、テンプレートの `{model}` に入る `model` を定義します。この例のように member に `effort` を書かない場合、codex の `{effort}` は `command_params.by_proficiency` から選ばれます。`codex-expert-executor` は「エージェントの定義」と同じく、実体 `sol-executor` の別名です。

```yaml
version: 1
members:
  - nickname: sol-executor
    display_name: Codex Sol Executor
    email: null
    roles: []
    type: agent
    provider: codex
    model: gpt-6.1-sol
    mode: edit
    stage_role: executor
    capabilities: [web_search]
    proficiency: expert
    priority: 1

aliases:
  - nickname: codex-expert-executor
    alias_of: sol-executor
```

通常運用の固定先は phase の `agent` に保存します。緊急時だけ `--executor-by` / `--reporter-by` で差し替えます。片方だけ指定すると、もう一方は phase の by-name 指定、未指定なら要件と優先度による自動選択を使います。

```sh
specdojo exec run --project <project-id> --task <task-id> \
  --executor-by codex-expert-executor \
  --reporter-by opencode-reporter
```

## 7. provider 設定の配布と scaffold

agent が exec 実行時に読み込む provider 固有の設定（agent 定義・permission 設定）は、npm package 内の `templates/<provider>/` を配布原本とし、利用プロジェクトへコピーして使います。worktree 実行はコミット済み内容から worktree を作るため、コピーした設定は必ずコミットします。

配置規則は provider 名から機械的に決まります（`agents/` 配下 → `.<provider>/agents/`、`rules/` 配下 → `.<provider>/rules/`、`skills/` 配下 → `.<provider>/skills/`、`opencode.json` → リポジトリ直下の `opencode.json`、それ以外のファイル → `.specdojo/<provider>/`、`README.md` はコピーしません）。例外は Copilot のオーケストレーターの定義で、探索先の `.github/agents/` へ置きます。provider ごとの配布内容は次のとおりです。

| provider    | 配布内容                                                                                                                                                                                                      | 配置先                                                |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| claude      | `agents/*.md`（役割ごとの agent 定義）、`settings.edit.json` / `settings.orchestrator.json` / `settings.review.json` / `settings.report.json`                                                                 | `.claude/agents/`、`.specdojo/claude/`                |
| codex       | `agents/*.toml`（親 Codex が spawn する subagent 定義）、`rules/*.rules`（command rule）、`orchestrator.md`（オーケストレーターへの起動時の指示）                                                             | `.codex/agents/`、`.codex/rules/`、`.specdojo/codex/` |
| opencode    | `agents/*.md`（permission frontmatter 込みの agent 定義）、`opencode.json`（Ollama 接続・モデル設定）                                                                                                         | `.opencode/agents/`、`opencode.json`                  |
| copilot     | `agent-members-snippet.yaml`（agent 定義）と `exec-defaults-snippet.yaml`（`providers.copilot` の command template・rate limit 検出）の参照スニペット、`specdojo-orchestrator.md`（オーケストレーターの定義） | `.specdojo/copilot/`、`.github/agents/`               |
| antigravity | `settings.edit.json` / `settings.orchestrator.json` / `settings.review.json` / `settings.report.json`、`orchestrator.md`、`agent-members-snippet.yaml` と `exec-defaults-snippet.yaml`                        | `.specdojo/antigravity/`                              |

上の 5 つの provider には、オーケストレーターが場面ごとに読む skill も配ります。`specdojo-exec-in-session`（会話の中で登録簿の項目を実装する）、`specdojo-exec-recover`（止まった run を再開する）、`specdojo-close-check`（close の前に確かめる）、`specdojo-onboarding`（導入直後に設定を整える）、`specdojo-joining`（運用中の project に後から参加した人を案内する）、`specdojo-criteria-writing`（完了条件を書く）、`specdojo-commit-message`（commit メッセージを書く）の 7 つです。正本 `templates/agent-skills/<name>/SKILL.md` を `.agents/skills/<name>/SKILL.md` へ置きます。Claude Code 以外の provider には、正本だけを置きます。Claude Code は `.claude/skills` だけを読むため、正本を読ませるラッパー `templates/claude/skills/<name>/SKILL.md` を `.claude/skills/<name>/SKILL.md` へ併せて置きます。どちらも、既にあるファイルは `--force` なしでは上書きしません。

導入手順と手動設定（`.codex/config.toml` や接続先 URL の調整、Modelfile によるローカル派生タグの作成など）は各 `templates/<provider>/README.md` を参照します。

`.specdojo/exec-defaults.yaml` の `providers.claude.command_template` には `--settings .specdojo/claude/settings.{mode}.json` を指定します。`--permission-mode bypassPermissions` は使いません。この指定での起動自体を拒否するには、リポジトリの `.claude/settings.json` の `permissions` に `"disableBypassPermissionsMode": "disable"` を書きます。`init` と `config scaffold` は `.claude/settings.json` を配らないため、書かない限り拒否されません。

Claude member の `mode` はこの `{mode}` を権限プロファイル名へ展開するためにも使います。edit executor は `edit`、review executor は `review`、reporter は `report` を指定します。reporter の適格性は task mode ではなく `stage_role: reporter` で決まり、`settings.report.json` は Edit/Write と `git add` / `git commit` を deny します。

`settings.edit.json` は、利用者のリポジトリ固有の構成（ルート直下の成果物や `app/`・`lib/` など）にも対応できるよう、既定でリポジトリ全体への Edit を許可します。一方、agent の権限や親 runner・hook・CI の実行内容を変更できる `.specdojo/`、agent 設定、CI 設定、ルート直下の `package.json` などは deny します。deny の範囲は runner の agent-config-write 検査と同じ保護対象を unit test で照合し、Claude Code の事前拒否と runner の事後検査を重ねます。ただし、lefthook の設定のうち deny に入っているのは `lefthook.yml` と `.lefthook.yml` だけです。`lefthook-local.yml` などほかの名前は、runner の事後検査で止めます。`.husky/`、`.github/actions/` と、`.remarkrc.yaml`・ルート直下の `.gitattributes` を除く検査の道具の設定も同じです。

`settings.orchestrator.json` は `init` と `config scaffold` が追加する `orch:opus`・`orch:sonnet` とその `:attach` 専用です。対話型オーケストレーターは利用者の承認を得て保護設定も変更するため、`settings.edit.json` のパス deny を引き継ぎません。代わりに `git push` と GitHub CLI の書き込み操作を deny し、PR・workflow run・release などの読み取りコマンドだけを allow します。

### 7.1. scaffold コマンド

この配置は、初期設定の導線にある `config scaffold` の `--provider <name>` オプションで自動化します。

```sh
specdojo config scaffold --provider claude
```

以前の `specdojo exec scaffold` は 0.19.0 で廃止しました。実行すると何も書き込まず、置き換える `config scaffold` の指定を標準エラー出力へ示して終了コード 1 で止まります。

挙動は次のとおりです。

- `config scaffold` の `--provider <name>` は必須です。package 内の `templates/<name>/` を配布原本として上記の配置規則でコピーします。
- 配布原本はインストール済み package のルートから解決します。`templates/<name>/` が存在しない provider を指定した場合は、指定可能な provider 一覧を添えてエラーにします。
- 配置先に同名ファイルが存在する場合は上書きせず `Skipped (already exists):` を出力します。`--force` 指定時のみ上書きします。ファイルごとに `Written:` / `Skipped:` を 1 行ずつ出力します（既存の scaffold 系コマンドの出力形式に合わせます）。
- `--dry-run` 指定時は書き込みを行わず、コピー予定のファイル一覧を表示します。
- 生成先はリポジトリ内です。どの provider も利用者の設定（user-level）の生成には対応していません。
- 名簿と `exec-defaults.yaml` がそろっていれば、コピーの後に provider を仕事の割り当てへ加えます（「使う provider を足す」）。変わったファイルのコミットと CLI の導入を案内します。
- どちらかが無ければコピーだけを行い、次の 3 点を案内します。配置ファイルをコミットすること（worktree 実行の前提）、選んだ provider の `command_template` を `.specdojo/exec-defaults.yaml` に定義すること、member を `.specdojo/agent-members.yaml` に定義すること。
- `settings.*.json` の `Edit(...)` / `Write(...)` パスパターンの調整は利用者に委ねます。scaffold は `.specdojo/specdojo.config.json` のパス設定に基づく書き換えを行いません（テンプレートを事実上の推奨レイアウト前提で配布します）。
- 将来 provider を追加する場合は `templates/<provider>/` を追加し、`package.json` の `files` に含めます。repository 内へのコピーは provider 名からディレクトリを解決します。

### 7.2. agent の名簿の 2 段構成と移行

`specdojo init` と `config scaffold` が配布する agent の名簿は、0.4.0 から「エージェントの定義」に示した実体と別名の 2 段構成です。従来の名前は別名として残します。claude と opencode の agent の定義は、役割（executor・review executor・reporter）ごとの 1 ファイルで `model` を持ちません。定義の選び方と model の渡し方は「provider ごとの設定」を参照してください。

| provider    | init が生成する実体                                                                                                   | 別名（従来の名前）                                                   | model の書き場所                                                                 |
| ----------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| claude      | `sonnet-executor`・`sonnet-review-executor`・`sonnet-reporter`                                                        | `claude-executor`・`claude-review-executor`・`claude-reporter`       | 実体の `model`（`sonnet`）                                                       |
| claude      | `opus-executor`・`opus-review-executor`（expert）                                                                     | `claude-expert-executor`・`claude-expert-review-executor`            | 実体の `model`（`opus`）                                                         |
| codex       | `luna-executor`・`luna-review-executor`・`luna-reporter`                                                              | `codex-executor`・`codex-review-executor`・`codex-reporter`          | 実体の `model`（`gpt-6-luna`、effort は `by_proficiency`）                       |
| codex       | `sol-executor`・`sol-review-executor`（expert）                                                                       | `codex-expert-executor`・`codex-expert-review-executor`              | 実体の `model`（`gpt-6.1-sol`、effort は `by_proficiency`）                      |
| opencode    | `gemma-executor`・`gemma-review-executor`・`gemma-reporter`、`qwen-executor`・`qwen-review-executor`・`qwen-reporter` | `opencode-executor`・`opencode-review-executor`・`opencode-reporter` | 実体の `model`（`opencode.json` の provider 名込み、原則 `*-mlx-work-64k`）      |
| antigravity | `neon-executor`・`neon-review-executor`・`hydrogen-reporter`                                                          | `agy-executor`・`agy-review-executor`・`agy-reporter`                | 実体の `model`（`gemini-4-neon-medium`、reporter は `gemini-4-hydrogen-medium`） |
| antigravity | `carbon-executor`・`carbon-review-executor`（expert）                                                                 | `agy-expert-executor`・`agy-expert-review-executor`                  | 実体の `model`（`gemini-4-carbon-high`、review は `gemini-4-carbon-medium`）     |
| copilot     | `copilot-executor`・`copilot-review-executor`・`copilot-reporter`                                                     | なし（`--model auto` で model を自動選択するため系統で名付けない）   | `command_template` の `--model auto`                                             |

claude・codex（0.4.6 から）と antigravity は normal と expert の 2 段を持ちます。expert の実体には `proficiency: expert` を付けます。init が書く振り分けの表（`routing`）は、hard を expert の別名（`claude-expert-executor`・`codex-expert-executor`・`agy-expert-executor`）、medium と easy を normal の別名にし、reporter はどの難易度でも normal の別名にします。expert の段がない provider（opencode など）は、hard も normal の別名を使います。codex の reasoning effort は `by_proficiency` で normal が `medium`、expert が `high` で、`gpt-6-luna` は Max までしか受け付けないため Ultra を割り当てません。

init は全 provider の実体と別名を名簿へ書きます。仕事を任せる provider は `exec-defaults.yaml` の `routing` と `auto_select_providers` で決まります。すでにある名簿へ後から足すときは、指定した provider の分だけを足します。次の手順の案内（`--executor-by` / `--reporter-by`）には別名を示します。

`gpt-6-astra` は雛形の既定に入れません。使う場合は、次のように `proficiency: frontier` の実体を名簿へ足し、`--executor-by astra-executor` や `routing` で指名します。既存の起動設定には `providers.codex.command_params.by_proficiency.frontier: { effort: xhigh }` を追加します。

```yaml
members:
  - nickname: astra-executor
    display_name: Codex Astra Executor
    email: null
    roles: []
    type: agent
    provider: codex
    model: gpt-6-astra
    mode: edit
    stage_role: executor
    capabilities: [web_search]
    proficiency: frontier
    priority: 1
    persona: task-executor
    scheduler_strategy: critical-first
```

0.4.5 までの init が作った名簿（`terra-executor` などの `gpt-5.6-terra` の実体と `orch:terra`）は、init も scaffold も書き換えません。新しい名前へそろえる場合は、`.specdojo/agent-members.yaml` の `terra-*` を `luna-*`（`model: gpt-6-luna`）へ名前を変え、`sol-*` を加えるか `model` を `gpt-6.1-sol` にし、`aliases` の `codex-*` の向き先を合わせます。`package.json` は `config scaffold --provider codex` を実行すると `orch:luna` が加わります。不要になった `orch:terra` は手で消し、既存の `orch:sol` は上書きされないため `-m gpt-6.1-sol` へ手で直します。

配布する `templates/codex/agents/*.toml` も名簿と同じく GPT-6 の 2 段構成（normal の `codex-executor`・`codex-review-executor` は `gpt-6-luna`、expert の `codex-expert-executor`・`codex-expert-review-executor` と `specdojo-orchestrator` は `gpt-6.1-sol`）にそろえています。既存の利用者の `.codex/agents/*.toml` は scaffold でも上書きされないため、`specdojo config scaffold --provider codex --force` で配布原本を再配置するか、各 `.codex/agents/*.toml` の `model`（`gpt-5.4-mini`・`gpt-5.5`・`gpt-5.6-terra`）を手動で `gpt-6-luna` / `gpt-6.1-sol` へ書き換えます。

既存の利用者の 1 段の名簿（`aliases` も `model` も持たない member と、`--agent {nickname}` の `command_template`）は、変更しなくてもそのまま動きます。

- `model` を持たない member は従来どおり `command_params`（`by_proficiency` など）の `model` で起動します。member の `model` がある場合だけ、そちらが優先されます。
- init は既存の `.specdojo/agent-members.yaml` と `.specdojo/exec-defaults.yaml` を上書きしません。scaffold も、`--force` を指定しない限り既存の agent の定義を上書きしません。
- 注意点は、`--force` で claude / opencode の定義を役割ごとの定義（`model` を持たない）に置き換えた場合です。従来の `--agent {nickname}` のままだと model が渡らず、provider の既定の model で起動します。置き換える場合は、次の手順で 2 段へ移します。

1 段から 2 段へ移す手順は次のとおりです。`.specdojo/` は agent が書き換えられない保護設定のため、人間（または、利用者の承認を得たオーケストレーター）が行います。

1. member ごとに、「エージェントの定義」の命名規則で実体の名前を決め（`claude-expert-executor` が opus なら `opus-executor`）、`nickname` を実体の名前へ変え、`model`（版を含む ID）を加えます。
2. 従来の名前を、トップレベルの `aliases` に `nickname` と `alias_of`（実体の名前）の組で加えます。Job・routine・`sch-strategy`・文書・スクリプトにある名前は、別名として解決されるため変えなくて構いません。
3. `.specdojo/exec-defaults.yaml` の `command_params.by_proficiency` などにある `model` を外し、member の `model` を正とします。codex の reasoning effort のように model 以外の値は残します。
4. claude と opencode は、`templates/<provider>/agents/` の役割ごとの定義を `config scaffold --provider <name> --force` で配置し（手を加えた定義がある場合は差分を確認してから）、`command_template` を `--agent {agent} --model {model}` と `command_params.by_mode` の形へ改めます。model ごとに複製していた定義ファイル（`claude-expert-review-executor.md` など）は、別名から参照されなくなったら削除します。
5. `npx specdojo exec run --register <id> --executor-by <alias> --reporter-by <alias> --dry-run` などで、別名から実体が選ばれ、起動のコマンドに `--model` の値が入ることを確かめてから、変更をコミットします。

### 7.3. claude の edit executor に許すコマンド

`claude -p` は承認を求められないため、承認が必要なコマンドは拒まれます。allow に無い素の `git` の読み取りを自動で通すかは Claude Code の版や判定によるため、`specdojo git --` を使います。配布する `settings.edit.json` は `Edit(**)` に加え、`npm run`・`npm test`・`npx prettier`・`npx markdownlint-cli2`・`npx markdownlint`・`npx eslint`・`npx tsc`・`npx vitest`・`npx slidev`・`specdojo` を許します。`git status` と、差分に残る削除の `git rm` も許します。`git mv` は、移動先に Edit の拒否が効かないため許しません。ファイルを移すときは、移動先へ同じ内容を書いてから元を `git rm` で消します。内容が同じなら、Git は改名として扱います。内容を書き写せないファイル（画像など）や、まとまった数の移動は、利用者が agent の実行の外で行います。`git diff`・`git log`・`git show`・`git grep` は `npx specdojo git -- <command>` で読みます。`specdojo git` は agent の環境で、ファイルへの出力と外部のコマンドの起動を拒みます。`git rm` の `-r`・`-f`・`--force`・`--cached`、`git mv` の `-f`・`--force`、`git push`、`gh` は deny が優先して拒みます。`git reset`・`git checkout`・`git commit`・`rm` は allow に無いため拒まれます。

`settings.edit.json` は `env` に `CLAUDE_BASH_MAINTAIN_PROJECT_WORKING_DIR=1` を持ちます。executor が `cd <プロダクトの worktree>` で検査を流しても、Bash の作業場所は次の呼び出しで project の worktree に戻ります。これがないと `Edit(**)` や deny の `Edit(.specdojo/**)` などの相対パスの規則が `cd` 後の場所から照合され、project の worktree の個票への Edit が拒まれます。

リポジトリごとに違う検証コマンドは、`.specdojo/exec-defaults.yaml` の `providers.claude.allow_commands` に `Bash(<command> *)` の形で書きます。edit mode の起動コマンドへ `--allowedTools` として足されるため、`config scaffold --force` で `settings.edit.json` を当て直しても残ります。review・report mode には足しません。

```yaml
providers:
  claude:
    allow_commands:
      - "Bash(npx playwright test *)"
      - "Bash(make lint)"
```

規則に引用符・バックスラッシュ・改行は使えません。

コマンドの許可リストの限界は「受け持ちの範囲」を参照してください。

### 7.4. opencode の edit executor に許すコマンド

opencode の executor は `templates/opencode/agents/opencode-executor.md` の `permission.bash` に無いコマンドを拒みます。配布する定義は、`git status` と `specdojo git --`、`npm run`・`npm test`、`npx prettier`・`npx markdownlint`・`npx markdownlint-cli2`・`npx eslint`・`npx tsc`・`npx vitest`・`npx ajv`・`npx specdojo`、`specdojo` に加え、`docs/`・`src/`・`tests/` の下に限った `git rm` を許します。行の範囲を読むときは、`sed` ではなく opencode の read を使います。`sed -n` は、スクリプトの書き方によってファイルへの書き込みやコマンドの起動ができるため許しません。`git rm -r`・`-f`・`--force`、`git push`、`rm -rf`、`gh` は許しません。

リポジトリごとに違う検証コマンドは、`providers.opencode.allow_commands` に claude と同じ `Bash(<command> *)` の形で書きます。edit mode の起動コマンドの前に、起動する agent の `permission.bash` へ allow 規則を入れた環境変数 `OPENCODE_CONFIG_CONTENT` として足されるため、`.opencode/agents/` を当て直しても残ります。規則は定義の `"*": deny` より後ろに並び、足したコマンドだけが通ります。global の `OPENCODE_PERMISSION` は定義の `"*": deny` より前に並んで効かないため使いません。追加ディレクトリの許可（`OPENCODE_CONFIG_CONTENT`）とは 1 つの値に混ぜて保ちます。review・report mode には足しません。

```yaml
providers:
  opencode:
    allow_commands:
      - "Bash(npx playwright test *)"
```

コマンドの許可リストの限界は「受け持ちの範囲」を参照してください。

## 8. agent 権限とプロンプトインジェクション対策

exec の plan は `done_criteria` と成果物本文から生成され、agent は無人で実行されます。外から取り込んだ文書や issue に埋め込まれた指示に agent が従うことを前提に、実行環境と設定を選びます。

### 8.1. 受け持ちの範囲

SpecDojo が受け持つのは、開発の過程の整合性です。agent のプロセスが何をできるかは実行環境が決め、どの環境で動かすかは利用者が選びます。

| 受け持つ側 | 受け持つこと                                                                 | 利用者が確かめるもの                                      |
| ---------- | ---------------------------------------------------------------------------- | --------------------------------------------------------- |
| 実行環境   | agent が読める・書ける・実行できる・送れる範囲                               | OS の権限、マウント、provider の sandbox と許可           |
| SpecDojo   | agent の出力が、確かめを経ずに統合先・runner・次の agent・記録へ効かないこと | runner の検証結果と、統合の前の差分                       |
| 利用者     | 環境と provider、親検証、認証情報の置き場、変更と push の承認                | `exec-defaults.yaml`、`agent-members.yaml`、Dev Container |

SpecDojo の守りは、A: 自身のコマンドと runner の経路、B: agent の許可・規則・起動の設定、C: 統合の内容と変更を隠す操作、D: 状態・昇格・result などの記録、の 4 種類に限ります。対象と条件は [[nfr-security-safety|機密性・安全性要件]]、仕組みと残る範囲は [[sysd-execution-security|実行の守りの設計]] を参照してください。

SpecDojo は agent のプロセスを閉じ込めません。作業ツリーの外の読み書き、認証情報の読み取り、通信、agent が runner と同じ権限でコードを実行できる環境での比較の回り込みは、実行環境と利用者の受け持ちです。守りは agent の終了後に比べて止める形で、既に起きた送信などは戻せません。保護対象と比較は分かっている経路で、網羅ではありません。

配布する許可の設定は、誤操作と近道を減らす既定値です。`npm run`・`npm test` などは agent が書いたコードも実行するため、コマンドの許可リストだけで任意の処理を防げるとは扱いません。

### 8.2. 利用者が用意する実行環境

| 使う場面                                                      | 起動前に用意・確認すること                                                                                                                                                                                                                                      |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 手元で無人の agent を動かす                                   | OS の権限と provider の sandbox で、読める・書ける場所と通信を制限します。ホームや認証情報を共有する環境では、許可した検査も同じ権限で動くことを確かめます。推奨の形は「無人で動かすときの推奨の環境」にあります                                                |
| 外部の文書や issue を読ませる、sandbox の無い provider を使う | 認証情報を置かず、必要なフォルダだけを見せる使い捨ての環境を用意します。Dev Container でもマウントと通信の範囲を利用者が絞ります                                                                                                                                |
| 配布の Dev Container を使う                                   | 既定ではリポジトリの親フォルダ全体を bind mount するため、隣のリポジトリも見えます。専用の親フォルダに必要なものだけを置くか、`.devcontainer/devcontainer.json` の `workspaceMount` を絞ります。認証情報、不要なホーム・socket の共有も外します                 |
| Dev Container に codex を含める                               | scaffold は `--security-opt=seccomp=unconfined` を加え、コンテナの seccomp 制限を外します。コンテナだけで隔離したと判断せず、codex の sandbox が働くこと、マウント・認証情報・通信の範囲を確認します                                                            |
| コンテナ内で agy を使う                                       | user namespace などが使えないと、`agent launch` は `--sandbox` を外すことがあります。理由は標準エラーとログで確認します。外して起動させたくない場合は、起動元に `SPECDOJO_AGY_SANDBOX_FALLBACK=fail` を設定します。許可ルールだけでは OS の隔離を代替できません |
| 親検証でコード・テストを動かす                                | 親 runner も、認証情報と不要なマウントを持たず、通信を制限した環境で動かすか、コードを実行する検査を `pipeline.parent_validations` から外します。agent の sandbox の指定は親検証へは及びません                                                                  |

親検証は、確かめる前に agent の書いたコードを sandbox の外で実行しうる既知の例外（`nfr-sec-ex-001`）です。テストのコードの機械の検査だけでは例外は解消しません。例外の期限と扱いは [[nfr-security-safety|機密性・安全性要件]] の「例外運用」、設定の選び方は「provider 別の権限設定」と「親検証の設定」、導入は [[specdojo:environment-setup-guide|環境の準備ガイド]] を参照してください。

#### 8.2.1. 無人で動かすときの推奨の環境

無人の実行には、普段の開発用のコンテナと分けた、専用の環境を勧めます。SpecDojo は環境を作らず、絞れているかも確かめません。利用者が用意し、最初に確かめます。

この形は設計の段階の案で、実機で通して試していません。見本の設定ファイルも配っていません。次の表と注意をもとに組み、この節の終わりの確認が済んでから無人で使ってください。

| 絞るもの | agent を動かすコンテナ                                                                                              | 親検証をやり直すコンテナ                          |
| -------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| フォルダ | 専用の親フォルダに作った clone だけ。ホーム、普段の作業ツリー、環境の設定、Docker の socket は見せない              | 同じ clone を読み取り専用で。作業は中の写しで行う |
| 認証情報 | 使う provider のものだけ。無人用に分け、上限額を付ける。GitHub・npm・クラウドの認証と SSH の鍵は置かない            | 何も置かない                                      |
| 通信     | 外へ出られない network に置き、許可した宛先だけを通す proxy を経由する。依存と CLI の導入が済んだら、その宛先を外す | なし                                              |

- run の中の親検証は、agent と同じコンテナで動きます。壊れを早く見つけるためのもので、隔離の代わりにはなりません。普段のリポジトリへ取り込む前に、もう 1 つのコンテナで commit 済みの内容のテストを流し、差分を確かめます。
- `git push` の宛先は、専用の親フォルダに置いた bare リポジトリにします。普段のリポジトリから fetch して取り込み、外への push は人が行います。
- 専用の親フォルダの中では、ホストから Git や npm を流しません。中の設定・hook・script は agent が書けるためです。
- provider の認証情報を環境変数で渡しません。親検証とテストの子のプロセスが、そのまま継ぐためです。
- VS Code でつなぐと、ホストの Git の認証や ssh-agent が渡ることがあります。Dev Container CLI で開きます。

この環境でも、agent のコンテナで動くコードは provider の認証情報を読め、許可した宛先へ送れます。検索など provider の側で動く道具も、通信の制限の外です。外から取り込んだ文書を読ませるときは、権限と上限額を絞った認証を使い、取り込む前に差分を必ず確かめます。

使い始める前に、次を確かめます。

- 見せていないフォルダを、コンテナの中から読めない。
- 許していない宛先への通信と、proxy を通さない通信が、コンテナの中から失敗する。
- 影響の小さい項目を 1 件流し、最後まで終わる。

### 8.3. provider 別の権限設定

**claude** は、pipeline のロール別 `--settings` でパス単位に制限します。executor・review executor・reporter は `git push` と全 `gh` を deny します。対話型オーケストレーター専用の設定と `bypassPermissions` の扱いは、「provider 設定の配布と scaffold」を参照してください。

**codex** はパス単位の permission 機構を持たず、sandbox（`read-only` / `workspace-write` / `danger-full-access`）の粒度で制御します。単一 agent フローの review では agent が result を記入するため、`read-only` にはせず、edit / review とも `workspace-write` を使います。pipeline の review executor と reporter は result を書きません。`command_template` の例は「provider ごとの設定」にあり、権限に関わる指定の意味は次のとおりです。

- `--sandbox workspace-write`: 書き込みを worktree（cwd 配下）と一時ディレクトリに限定します。`danger-full-access` は claude の bypassPermissions に相当するため使いません。
- `-c sandbox_workspace_write.network_access=false`: sandbox 内からの直接のネットワークアクセスを遮断します。デフォルトでも無効ですが、設定変更で意図せず解放されないよう command に固定します。`web_search` はモデル側ツールとして sandbox の外で動作するため、この設定の影響を受けません。
- `--ephemeral`: セッションを永続化せず、実行間の文脈持ち越しを防ぎます。
- `.codex/config.toml` は対話セッション用のデフォルト（`approval_policy = "on-request"` 等）であり、無人実行の権限は command template の `-c` 上書きを正とします。claude の `settings.local.json`（対話用）と `--settings`（無人実行用）の分担に対応します。
- scaffold は `.codex/rules/specdojo.rules` も配置し、`git push` と全 `gh` を `forbidden` にします。無人実行では network 無効化と重ね、対話セッションでも共有された GitHub 認証を使う誤操作を減らします。project-local rule は信頼済み project で読み込まれます。

**opencode** は agent 定義（`.opencode/agents/*.md`）の frontmatter `permission` を正とします。claude の settings と同等以上の粒度（パス単位の `edit`、コマンドパターン単位の `bash`）を持つため、両 agent とも許可リスト方式で定義します。

| agent                    | `edit`                                           | `bash`                                                                                |
| ------------------------ | ------------------------------------------------ | ------------------------------------------------------------------------------------- |
| opencode-executor        | `docs/**`、`src/**`、`tests/**` を許可           | `git status`・`specdojo git --`・`npm run` 系・`specdojo` などの許可リスト。他は deny |
| opencode-review-executor | 全面 deny（成果物・result のいずれも変更しない） | 読み取り系・検証系の許可リスト。他は deny                                             |
| opencode-reporter        | 全面 deny（result への反映は runner が行う）     | 全面 deny                                                                             |

`bash` を deny 基点の許可リストにするのは、`git add` / `git commit` を含む任意コマンドを塞ぐためで、denylist（`git push` などの列挙）では不十分です。executor・review executor は、将来の許可リスト追加で意図せず開かないよう `git push` と全 `gh` を末尾でも明示 deny します。対話型オーケストレーターは agent 定義ごとに権限を分離できるため、`edit` をリポジトリ全体で allow し、PR・workflow run・release などの読み取りだけを allow します。`gh api` と書き込みサブコマンドは明示 deny し、それ以外は先頭の deny により拒否されます。

Codex の project-local rule は役割共通であり、同じリポジトリのオーケストレーターだけを例外にできません。Codex は全 agent の `gh` 全面拒否を維持します。Claude と OpenCode はオーケストレーター専用設定を持てるため読み取りだけを許可し、pipeline executor・reporter は全 `gh` を拒否します。

**copilot**（GitHub Copilot CLI）は command のフラグで権限を制御します。deny は allow より常に優先され、`--allow-all-tools` すら上書きできます。起動コマンドは `providers.copilot.command_template` に定義します。copilot の member は、`init` か `config scaffold --provider copilot` が名簿に書くと有効な状態で `.specdojo/agent-members.yaml` に入ります。`config scaffold --provider copilot` が置くスニペット（`.specdojo/copilot/agent-members-snippet.yaml`）の member は `disabled: true` で、名簿へ写して使うときに `disabled: false` にします。確認が済むまで起動させない場合は、どちらの作り方でも名簿の member に `disabled: true` を書きます。有効な member では次の構成を維持します。

```yaml
providers:
  copilot:
    command_template: >-
      copilot -p "$(cat)" --no-color --no-ask-user --model auto
      --sync-session=off --disable-builtin-mcps
      --allow-tool write
      --allow-tool 'shell(git status)' --allow-tool 'shell(git status:*)'
      --allow-tool 'shell(npm run)' --allow-tool 'shell(npm run:*)'
      --allow-tool 'shell(npm test)' --allow-tool 'shell(npm test:*)'
      --allow-tool 'shell(specdojo:*)'
      --deny-tool 'shell(git add)' --deny-tool 'shell(git add:*)'
      --deny-tool 'shell(git commit)' --deny-tool 'shell(git commit:*)'
      --deny-tool 'shell(git push)' --deny-tool 'shell(git push:*)'
      --deny-tool 'shell(git reset)' --deny-tool 'shell(git reset:*)'
      --deny-tool 'shell(specdojo guarded-push)' --deny-tool 'shell(specdojo guarded-push:*)'
      --deny-tool 'shell(npx specdojo guarded-push)' --deny-tool 'shell(npx specdojo guarded-push:*)'
```

- `--allow-all` / `--yolo` / `--allow-all-tools` / `--allow-all-paths` / 環境変数 `COPILOT_ALLOW_ALL` は使いません（claude の bypassPermissions 相当）。
- ファイルアクセスはデフォルトで cwd（= worktree）配下 + 一時ディレクトリに制限されます。`--allow-all-paths` を使わないことで アクセス許可の範囲を保ちます。OS による隔離とは別なので、8.2 節の実行環境を用意します。
- `write` はパス単位に絞れない（worktree 全域に書ける）ため、review でも `write` を許可し（単一 agent フローの review agent は result を記入します）、変更の境界は commit 許可リストで作ります。
- shell は `--allow-tool 'shell(...)'` の許可リストです。Git の差分・履歴の読み取りは `specdojo git -- <command>` を使います（`npx specdojo` は許可していません）。読み取り系・検証系のみ列挙し、`--deny-tool` で `git add` / `git commit` / `git push` / `git reset` と `guarded-push` の入口を明示 deny します（deny 優先の保険です。許可リストの追記で誤って開くことを防ぎます）。末尾に `:*` のない `shell(<command>)` は引数付きのコマンドに当たらないことがあるため、allow・deny とも素の形と `:*` 付きの形を並べます。`:*` はコマンドの先頭部分に空白が続く形に当たり、引数のない素のコマンドに当たるかは公式の説明にないためです。
- 外部へ作用する既定の機能を減らします: 組み込み GitHub MCP server は issue / PR 作成などの外部アクションを持つため `--disable-builtin-mcps` で無効化します。セッション履歴の同期は `--sync-session=off` で止めます。遠隔操作は `-p` の起動では有効にできないため、起動引数を置きません（`--no-remote` は廃止され、`--no-remote-export` は `--sync-session=off` に改名されました）。URL アクセスはデフォルト確認制のため `--allow-url` を追加しません（`web_search` capability を持たせる場合のみ、必要ドメインを個別に allow します）。
- `-p` は引数必須のため、stdin で渡される plan は `-p "$(cat)"` で受けます。`--no-ask-user` で質問ツールを無効化し、無人実行で停止しないようにします。
- shell パターンのマッチ粒度（`shell(npm run)` が `npm run <script>` 全体を許可するか等）は、member 追加時に最初のタスクで permission ログを確認して調整します。

### 8.4. 親検証とテストのコードの検査

親検証に入れる検査は利用者が選びます。テストの側のコードについては、次の機械の検査も使えます。

テストの側のコードは、親検証の前に runner が読んで検査します。対象は、run が加えた・変えたファイルのうち、テスト（`*.test.*`・`*.spec.*`）、テストのディレクトリ（`tests/`・`test/`・`__tests__/`・`__mocks__/`・`e2e/`）の下のコード、テストの runner の設定（`vitest.*`・`jest.*`・`playwright.*`）です。次の処理を見つけると、親検証を 1 本も実行せずに止まり、行と理由を `test-code-scan` の検証として記録します。テストの側のコードを変えていない run では何も記録しません。

| 種類                       | 見つける書き方                                                                                                                                                                                       |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 外部への通信               | `fetch(`、`http.request(`・`https.get(`、`net.connect(`、`new WebSocket` など。通信用の package（`axios`・`undici` など）の読み込み。同じ行に `127.0.0.1`・`localhost` を書いた呼び出しは対象外      |
| ホームと認証情報の読み取り | `homedir()`、`process.env.HOME` などの読み取り。名前が `TOKEN`・`SECRET`・`PASSWORD`・`API_KEY` などの環境変数の読み取り。`.ssh/`・`.npmrc`・`.env`・`secrets/` などを同じ行で読むファイルの読み取り |
| 外へ送れるコマンドの起動   | `spawn`・`exec` などの呼び出しの先頭の文字列にある `curl`・`wget`・`ssh`・`scp`・`nc`・`gh` など。`/dev/tcp/`、`npm publish`、URL を宛先にした `push`                                                |

人が中身を確かめて通すときは、止まったときの出力にある次の形を、起動元の `.specdojo/exec-defaults.yaml` に足してから再開します。`.specdojo/` は agent が書けないため、agent は自分で許可を与えられません。承認は `sha256` の内容のファイルだけに効き、後から変えたファイルには承認し直しが要ります。通した run には、誰がどの理由で通したかが `test-code-scan` の検証として残ります。統合の後は、その項目を消して構いません。

```yaml
pipeline:
  test_code_scan:
    approvals:
      - path: "cli:tests/src/shared/local-state.test.ts" # プロダクトリポジトリは <repo>:<path>
        sha256: <止まったときの出力にある値>
        reason: homedir() はパスの文字列の比較だけに使っている
        approved_by: <承認した人>
```

`pipeline.test_code_scan.enabled: false` で検査を止められます。この検査は行ごとの形の照合で、守りの本体ではありません。次のものは防げません。

- executor が自分の作業中に、sandbox の中でテストを実行すること
- 文字列の連結・別名・別の行への分割など、書き方を変えて検査を避けること
- テストが呼ぶ `src/` などの製品のコードや、変えていない補助のコードを通した処理
- 一時ディレクトリの bare repository への `git push` と見分けられない、Git の remote への送信

これらは、親検証を隔離した環境で動かすことで防ぎます。

### 8.5. 親 runner が実行する設定と Git 状態の変更ガード

保護対象の設定は、agent の実行の中で変更しません。runner と hook が起動するもの（A）、agent の許可・規則・起動の設定（B）、統合後に広い権限で動く設定（C）、変更を隠せる設定（C）の 4 組と、生成物の例外は [[sysd-execution-security|実行の守りの設計]] の「保護対象と生成物の比較の細目」を参照してください。

設定変更が必要なタスクでは、agent は対象パス、変更理由、提案差分、変更後に必要な検証を result の申し送りへ記載して block します。人間または対話型オーケストレーターは agent 実行外で `specdojo exec handoff apply --project <project-id> --register <PJR-ID>` を実行し、表示された提案差分を確認して統合先へ適用・commit します。対話入力では `y` / `yes`、非対話実行では `--yes` が必要で、確認がなければ変更しません。`package.json` の依存定義を変更した場合は、コマンドの案内に従って対応する lock ファイルを再生成・commit してから `exec run --register ... --worktree --resume` で再開します。提案差分がない、切り詰められている、対象パスと一致しない、値が伏せられている、または統合先へ安全に適用できない場合は自動適用せずエラーにします。agent 用の解除フラグはありません。

result は commit されるため、runner が書く提案差分では、認証情報を含みうる値を `[REDACTED]` に置き換え、差分の前の行にそのことを書きます。`.npmrc` は `true`・`false` 以外の値を、手元用のファイル（`.claude/settings.local.json`、`lefthook-local.*` など）は中身のすべてを伏せます。ほかのファイルは、token や password など既知の形の値だけを伏せます。伏せた差分は `exec handoff apply` で適用できないため、残っている作業ツリーのファイルを確かめて手で反映します。

Git の設定の変化で止まったら、原因を確かめるまで、並行する run・queue・routine と登録簿のコマンドも止めます。変化を見つけた run の停止は、別のプロセスへ自動では及びません。意図しない設定を除いてから、標準エラーに示された記録と再開のコマンドを順に流してください。利用者自身が変えた設定で止まった場合は、その値を確認して再開します。

### 8.6. commit 対象の許可リスト

commit の範囲は、schedule の edit とすべての review では許可リスト、登録簿の edit と job の command・edit の出力では除外リストです。登録簿の edit は個票の範囲の外の変更だけでは止まらず、job の出力は追跡済みの変更だけでは止まらないため、統合前の review で確かめます。runner が commit しない in-place の実行は、人が commit 前に差分を確かめます。細目は [[sysd-execution-security|実行の守りの設計]] の「commit の範囲の決め方」、停止後の手順は [[specdojo:exec-operation-guide|exec運用ガイド]] を参照してください。

## 9. 変更手順

新しい作業要件を追加する場合は、まず `sch-strategy-<track>.yaml` の phase に `capabilities` / `proficiency` を追加します。必要な能力を持つ agent が `.specdojo/agent-members.yaml` に存在しない場合だけ、保護設定を変更できる人間またはオーケストレーターが追加します。

`approach: rulebook-maintenance` のような進め方の違いも phase に直接定義します。型メンテナンスを通常成果物作業に暗黙で混ぜず、必要な phase として明示します。

変更した後は、次の順に確かめてからコミットします。worktree 実行はコミット済みの内容を読むため、確かめる前にコミットすると誤った設定で run が始まります。

1. `.specdojo/agent-members.yaml` または `.specdojo/exec-defaults.yaml` を変えた場合は、schema で検査します（`@specdojo/docs-lint` の導入が必要です）。`valid` と表示され、終了コード 0 で終われば合格です。

   ```sh
   npx specdojo-docs-lint yaml-schema --data .specdojo/agent-members.yaml \
     --schema docs/specdojo/schemas/v1/agent-members.schema.yaml
   npx specdojo-docs-lint yaml-schema --data .specdojo/exec-defaults.yaml \
     --schema docs/specdojo/schemas/v1/exec-defaults.schema.yaml
   ```

2. phase を変えた場合は、track を作り直して検証します。どちらも終了コード 0 で終われば合格です。

   ```sh
   specdojo build --only schedule --project <project-id> --track <track> --force
   specdojo exec validate --project <project-id>
   ```

3. どの変更でも、影響するタスクを `--dry-run` で解決します。登録簿の項目は、`--task` の代わりに `--register <PJR-ID>` を指定します。agent は起動しません。表示された executor・reporter が意図した実体で、起動コマンドの model・effort・権限の指定が意図どおりなら合格です。schedule のタスクでは `--worktree` や `--auto` を付けないでください。付けると executor のコマンドだけを表示し、reporter を確かめられません。

   ```sh
   specdojo exec run --project <project-id> --task <task-id> --dry-run
   ```

合格しない場合はコミットせず、次の表に従って直し、手順 1 からやり直します。

| 出力                                           | 直すところ                                                                      |
| ---------------------------------------------- | ------------------------------------------------------------------------------- |
| schema の検査のエラー                          | 示された項目の名前・型・値                                                      |
| `was not found uniquely in agent-members.yaml` | phase の `agent` の nickname、または名簿の member・`aliases`                    |
| `must have stage_role: ...`                    | 段に合う `stage_role` の member を指名する                                      |
| `No agent found` / `Agent command not found`   | phase の要件を満たす有効な member の有無と、その provider の `command_template` |
| `Cannot resolve {...}`                         | テンプレートの変数に当たる member の属性、または `command_params`               |

## 10. Antigravity（agy）provider

`config scaffold --provider antigravity` は役割別設定とスニペットをリポジトリへ配置します。名簿と次の起動設定は `init` が用意します。すでにあるファイルに無ければ、`config scaffold` が足します。`--global` は対応しません。

```yaml
providers:
  antigravity:
    command_template: 'specdojo agent launch --provider antigravity --role {mode} -- --sandbox --model {model} -p "$(cat)"'
    rate_limit_detection:
      stderr_patterns: [rate limit, "429", quota, RESOURCE_EXHAUSTED]
```

`agent launch` は edit / review / report のプロファイルへ宣言済み worktree の権限を加え、単一の `--settings` JSON で公式 `agy` を起動します。`grade run` の評価者として起動するときは、`repos` で宣言したリポジトリを読み取り専用（`--reference-dir`）で渡します。`agy` を直接呼ぶ独自の起動コマンドには渡らないため、宣言したリポジトリの文書を評価するときは上の形を使います。`rate limit` の相対 reset 時刻も共通の limit 処理で再開時刻へ変換します。

review / report は command・MCP と書き込みを拒否します。プロファイルと起動処理がともに `command(*)` を拒否し、[CLI 権限仕様](https://antigravity.google/docs/permissions/?tab=cli) の deny 優先により、allow に残る `command(git status)` も効きません。`specdojo git --` を含むコマンドを一切実行できないため、差分・履歴の確認には runner が渡す資料とファイルの読み取りを使い、検証は親 runner に委ねます。edit で差分・履歴を読むときは `specdojo git -- <command>` を使い、素の `git diff`・`git log`・`git show`・`git grep` の allow は足しません。

Dev Container などで agy の `--sandbox` が動かない環境（`/proc` の下が覆われている、user namespace が使えない）では、`agent launch` が起動の前にそれを判定し、`--sandbox` を外して起動します。外したことと理由は標準エラーに出て、executor のログに残ります。許可ルールはそのまま効きます。外さずに止めたい場合は、環境変数 `SPECDOJO_AGY_SANDBOX_FALLBACK=fail` を設定します。

利用条件と移行は [[specdojo:orchestrator-operation-guide|オーケストレーター運用ガイド]]、権限の制約と、user-level 設定が必要な場合の手順は `node_modules/specdojo/templates/antigravity/README.md` を参照してください。

`--settings` と既存のグローバル・project 設定の配列の結合は実機で未検証のため、Claude と同等の隔離を確認したとは扱いません。秘密情報のない環境と無害なファイルで、各役割の許可と拒否を確かめてから運用へ適用します。
