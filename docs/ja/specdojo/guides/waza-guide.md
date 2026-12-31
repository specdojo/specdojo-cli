---
specdojo:
  id: specdojo:waza-guide
  type: guide
  status: ready
---

# 技の全体ガイド

Waza Guide

`specdojo` CLI の全体像と、技ごとの操作ガイドへの入口を示します。語の定義は [[specdojo:specdojo-philosophy|SpecDojo の考え方]] の `三つの概念と役割`、コマンドとオプションの詳細は [[specdojo:command-reference|CLIコマンドリファレンス]] を参照してください。

**対象読者**

- SpecDojo CLI を導入し、成果物の計画・生成・実行管理を始める利用者

**この文書で分かること**

- CLI の役割、技ごとの操作ガイド、標準ディレクトリ、project の解決順序、代表的な実行フロー

**次に読む文書**

- 初期設定から1タスクの完了まで試す場合は [[specdojo:quick-start-guide|Quick Startガイド]] を参照してください。
- 計画設計は [[specdojo:schedule-design-guide|Schedule設計ガイド]]、コマンド詳細は [[specdojo:command-reference|CLIコマンドリファレンス]] を参照してください。

- skill を使う場面と変更手順は [[specdojo:orchestrator-skill-guide|オーケストレーターの skill 活用ガイド]] を参照してください。

## 1. CLIの役割

`specdojo` は Git リポジトリ内でプロジェクト実行管理を行う CLI です。主に次のファイル群を扱います。

| 対象                       | 代表ファイル               | 主なコマンド   |
| -------------------------- | -------------------------- | -------------- |
| 成果物カタログ             | `dct-*.yaml`               | `catalog`      |
| 成果物ファイル             | `prj-charter.md` など      | `deliverable`  |
| Schedule                   | `sch-*.yaml`               | `schedule`     |
| 実行イベント               | `exec/events/*.json`       | `exec`         |
| 実行生成物                 | `generated/*`              | `exec refresh` |
| プロジェクト登録簿         | `generated/pjr-index.md`   | `register`     |
| 定期実行定義               | `rtn-*.yaml`               | `routine`      |
| ドキュメントIDインデックス | `.specdojo/doc-index.json` | `index`        |

保存先を確認するときは `specdojo where <種類> --project <id>` を使います。指定できる種類と表示内容は [[specdojo:command-reference|CLIコマンドリファレンス]] の `保存先の確認（where）` を参照してください。

### 1.1. 技の名前

主要な CLI 機能には、Spec道（仕様道）の道場で使う技の名前を付けています。

| 技の名前 | CLI の機能                                          | 役割                                                                               |
| -------- | --------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 記帳     | `register`                                          | 起票から状態の遷移・決定・完了までを記録し続ける。最初の `register add` は「起票」 |
| 実戦     | `exec`                                              | 型に沿って実際の成果物を作る                                                       |
| 評定     | `grade`                                             | 型に照らして品質を 0〜4 で評価する                                                 |
| 講評     | `review`（`exec` で実行する段。単独のコマンドなし） | 評定を入力に、タスクの完了を判断する                                               |

技の名前は表示と文書で使う呼び方です。CLI のコマンド名、オプション、設定のキーは変更しません。

### 1.2. 技ごとのガイド

回したい作業に応じて、操作の詳細は次のガイドを参照してください。

| 技・機能         | 使う場面                                               | 操作ガイド                                                              |
| ---------------- | ------------------------------------------------------ | ----------------------------------------------------------------------- |
| register（記帳） | 課題・判断・計画外の作業を起票し、状態と結果を記録する | [[specdojo:register-operation-guide\|登録簿運用ガイド]]                 |
| schedule         | 計画済みの成果物群を依存順に実行する                   | [[specdojo:schedule-operation-guide\|Schedule実行運用ガイド]]           |
| routine          | 時刻条件で作業を定期実行する                           | [[specdojo:routine-operation-guide\|routine運用ガイド]]                 |
| exec（実戦）     | plan に沿って作業を実行し、中断・再実行を扱う          | [[specdojo:exec-operation-guide\|exec運用ガイド]]                       |
| grade（評定）    | 成果物の品質を評価する                                 | [[specdojo:review-guide\|レビューガイド]]                               |
| review（講評）   | 評定を入力にタスクの完了可否を判断する                 | [[specdojo:review-guide\|レビューガイド]]                               |
| orchestrator     | 対話で起票・設定・実行・確認を進める                   | [[specdojo:orchestrator-operation-guide\|オーケストレーター運用ガイド]] |

### 1.3. 生成系動詞の標準

生成や実行を伴う現行コマンドの動詞は、出力の性質と副作用によって次のように読み分けられます。

| 動詞       | 用途                                                         | 再実行と上書きの扱い                                      | 代表例                                                   |
| ---------- | ------------------------------------------------------------ | --------------------------------------------------------- | -------------------------------------------------------- |
| `scaffold` | 人が編集する正本や設定の初期雛形を作る                       | 既存ファイルを既定で保護し、上書きは `--force` で明示する | `catalog scaffold`、`deliverable scaffold`               |
| `build`    | 正本から再現可能な派生物を組み立てる                         | 同じ入力から繰り返し生成でき、派生物を置き換える          | `build`、`build --only catalog`、`build --only schedule` |
| `refresh`  | イベントやScheduleから変化する実行状態スナップショットを更新 | 実行履歴や正本を変更せず、現在状態を再計算する            | `exec refresh`                                           |
| `run`      | タスク、routine、agentなどの処理を実際に実行する             | 状態遷移、外部プロセス起動、成果物編集などの副作用がある  | `exec run`、`routine run`                                |

`scaffold` と `build` の違いは、生成後のファイルを人が正本として編集するか、入力から再生成できる派生物かです。`refresh` は build 可能な一般成果物ではなく、イベントを反映して時点ごとに変わる実行状態に限られます。`run` はファイル生成そのものではなく、処理の遂行を表します。

区分を絞る場合は `build --only <区分>` を使います。対応する区分・オプションと内部互換用の旧入口は [[specdojo:command-reference-deliverables|CLIコマンドリファレンス（成果物と計画）]] の「watch / build」を参照してください。

## 2. 標準ディレクトリ構成

プロジェクト文書は `docs/ja/projects/<project-id>/` 配下に置きます。代表的な構成は次のとおりです。

```text
repo-root/
├─ .specdojo/
│  └─ specdojo.config.json
├─ docs/
│  └─ ja/
│     ├─ specdojo/
│     │  ├─ guides/
│     │  ├─ rulebooks/
│     │  ├─ templates/
│     │  └─ exec-templates/
│     └─ projects/
│        └─ prj-0001/
│           ├─ 010-deliverables-catalog/
│           │  ├─ dct-index.yaml
│           │  ├─ dct-*.yaml
│           │  └─ generated/dct-index.md
│           ├─ 030-project-management/
│           ├─ schedule/
│           │  ├─ sch-milestones.yaml
│           │  ├─ sch-defaults.yaml
│           │  ├─ sch-strategy-<track>.yaml
│           │  └─ sch-track-<track>.yaml
│           ├─ routines/
│           │  └─ rtn-*.yaml
│           ├─ jobs/
│           │  └─ job-*.yaml
│           ├─ controls/
│           │  ├─ project-register/
│           │  └─ reviews/
│           └─ execution/
│              ├─ runs/
│              │  └─ <出どころ>/<項目 ID>/<run ID>/   # plan.md・result.md など
│              ├─ exec/
│              │  ├─ events/
│              │  └─ .locks/
│              └─ generated/
└─ tools/
```

実際のパスは `.specdojo/specdojo.config.json` の project 設定で変更できます。ファイル単位の完全なディレクトリ構成は [[specdojo:directory-layout-reference|ディレクトリレイアウトリファレンス]] を参照してください。実行記録の配置は [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]] を参照します。

## 3. 初期設定

導入、実行環境の確認、`init`、オーケストレーターの起動、管理対象リポジトリと Git flow の設定は [[specdojo:quick-start-guide|Quick Startガイド]] の `導入とオーケストレーターの起動` と `管理対象リポジトリと Git flow の設定` を参照してください。

## 4. プロジェクト設定

`.specdojo/specdojo.config.json` は複数プロジェクトを扱うためのレジストリです。全キーと既定値は [[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] を参照してください。

```json
{
  "version": 1,
  "current_project": "prj-0001",
  "projects": {
    "prj-0001": {
      "base_path": "docs/ja/projects/prj-0001",
      "catalog_path": "010-deliverables-catalog",
      "schedule_path": "schedule",
      "execution_path": "execution",
      "project_register_path": "controls/project-register",
      "routines_path": "routines",
      "jobs_path": "jobs",
      "members_path": "030-project-management/pm-members.yaml",
      "viewpoints_path": "030-project-management/pm-review-viewpoints.yaml",
      "project_context": ["prj-overview"],
      "run": {
        "exec_defaults": ".specdojo/exec-defaults.yaml"
      }
    }
  }
}
```

`base_path` を指定すると、`catalog_path`、`schedule_path`、`execution_path` などを `base_path` からの相対パスとして書けます。`run.exec_defaults` と `run.worktree_base` はリポジトリルート相対のまま扱います。`run.exec_defaults` が指すファイルの中身（エージェント、provider、権限、リトライ）は [[specdojo:exec-config-guide|exec設定ガイド]] を参照します。

`project_context` は、edit / review plan に渡すプロジェクト共通文書を指定します。既定値と無効化の方法は [[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] の `projectの非パスキー` を参照してください。この指定は schedule と commit の対象を変えません。

## 5. プロジェクト解決順序

プロジェクトに紐づくコマンドは、次の順序で対象 project を解決します。

1. `--project <id>`
2. `SPECDOJO_PROJECT`
3. 今のブランチの名前（project の `integration_branch` か、`project/<project-id>/`・`feature/<project-id>/`・`exec/<project-id>-` で始まる名前）
4. `.specdojo/specdojo.config.json` の `current_project`
5. `.specdojo/specdojo.config.json` の `projects` に定義された先頭 project

`--project` を受けるコマンドは、どれも同じ順序です。複数 project の構成では、project のブランチで作業すれば `--project` を省けます。`main` のような共通のブランチや、複数の project が 1 本の統合ブランチを共有する構成で `current_project` と違う project を扱うときは、`--project <id>` を明示してください。ブランチからの選び方の細目は [[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] の `トップレベルのキー` を参照してください。

ブランチや worktree ごとに `.specdojo/specdojo.config.json` を Git 管理すれば、`.env` のコピーは不要です。

## 6. 代表フロー

初期設定後に成果物カタログから schedule へ展開する代表フローは次のとおりです。対話による手順は [[specdojo:quick-start-guide|Quick Startガイド]] の `発展: epic から schedule へ展開する` を参照してください。手順 2 の `sch-strategy-launch.yaml` は、epic で範囲を決め、`scope` と `approach_rules` を宣言してから `schedule strategy generate` で作ります。作り方は同ガイドの `strategy を作成する` を参照してください。

```bash
# 1. 成果物カタログを作成・検証する
specdojo catalog scaffold --project prj-0001 --size small
specdojo catalog validate --project prj-0001

# 1.1 カタログが指す成果物ファイル本体を一括生成する
specdojo deliverable scaffold --project prj-0001
specdojo build --only catalog --project prj-0001

# 2. sch-strategy-launch.yaml を用意し、track schedule を生成する
specdojo build --only schedule --project prj-0001 --track launch --force

# 3. 実行状態、Ready、CPMを生成する
specdojo exec refresh --project prj-0001

# 4. `.specdojo/agent-members.yaml` と provider 設定を用意して Readyタスクを実行する
specdojo exec run --project prj-0001 --auto --parallel 5
```

生成物をまとめて更新したい場合は `specdojo build` を使います。schedule の track はこの一括実行に含まれないため、strategy を変えたときは手順 2 のように `build --only schedule` を実行します。

```bash
specdojo build --project prj-0001
```

register から成果物カタログへ移す手順は [[specdojo:quick-start-guide|Quick Startガイド]]、成果物カタログのどの情報が Schedule のどのタスクになるかは [[specdojo:schedule-design-guide|Schedule設計ガイド]] の `成果物カタログとの責務分担`、agent の最小設定は [[specdojo:exec-config-guide|exec設定ガイド]] を参照します。

### 6.1. deliverable scaffold の生成方針

`catalog scaffold` は `--size` で選んだ成果物セットで `dct-*.yaml` を生成し、`deliverable scaffold` はその `dct-*.yaml` を辿って成果物ファイル本体（`prj-charter.md` など）を一括生成します。対象は `kind: work` で `path` を持つ項目だけで、`control` と `generated` の項目は生成しません。カタログ自体がサイズ別に生成済みのため、`deliverable scaffold` はプロジェクトのサイズ相当の成果物集合をまとめて材料化します。サイズ（`small` / `medium` / `large` / `full`）の選び方は [[specdojo:dct-index-rulebook|成果物カタログ（インデックス）作成ルール]] の「メタ情報と規模の決め方」を参照してください。`br` のように名前が要る成果物は、`catalog scaffold` が示すコマンドでカタログへ足してから生成します。

成果物ごとの生成方針は次のとおりです。

| 条件                                            | 生成内容                                                                                                                                                                                                                                                                                                             |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| rulebook が template の文書 ID を宣言           | 成果物の形式に合わせて、宣言 ID の `*-template.md` / `*-template.yaml` から生成する。同じ rulebook 系統は template を共有できる。Markdown は `frontmatter_template`、YAML は `metadata_template` を平坦化し、カタログから確定できる予約済み生成時プレースホルダを置換する（`_TODO_` などの記入プレースホルダは残す） |
| `template: not-needed` / `undecided` / 項目省略 | `local_id` の命名規約では探索せず、カタログ情報から最小雛形を生成する。Markdown は Frontmatter（`id` / `type` / `status` / `rulebook` / `depends_on` 由来の `based_on`）、`name` の H1、`overview` 本文、記入用の `_TODO_` 行を持つ。YAML は `id` / `type` / `status` / `rulebook` だけを持つ                        |
| すでにファイルが存在する                        | 上書きしない（`--force` を指定した場合のみ上書きする）                                                                                                                                                                                                                                                               |

template の要否と所在は rulebook frontmatter が正本です。`local_id` と同名の template が存在しても、rulebook が文書 ID を宣言していなければ使用しません。予約済み生成時プレースホルダは `_PROJECT_ID_`、`_LOCAL_ID_`、`_DELIVERABLE_NAME_`、`_DELIVERABLE_OVERVIEW_`、`_BASED_ON_` です。

`deliverable scaffold` は成果物本体を一度だけ材料化し、以後は人手で記入・編集します。`build` は正本から再現できる派生物を組み立てる入口なので、人が編集する成果物本体を作るこのコマンドは含めません。プロジェクト初期化時に `catalog scaffold` → `catalog validate` の後で 1 回だけ実行します。

対象を特定のカタログに絞る場合は `--dct <name>` を使います。オプションの詳細は [[specdojo:command-reference-deliverables|CLIコマンドリファレンス（成果物と計画）]] を参照します。

## 7. 定期実行と登録項目の実行

register は業務の起点・着手承認・完了判断を担う親で、schedule はその下で成果物カタログから展開した作業の途中の進み具合を担う子です。Jobは入力ごとに新しい反復作業のRunを生成し、routineはこれらを時刻条件で起動します。コマンドの詳細は [[specdojo:command-reference|CLIコマンドリファレンス]] を、使い分けは [[specdojo:exec-operation-guide|exec運用ガイド]] の `実行経路の使い分け` を参照します。

| 機能                  | 概要                                                                                                                              |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `routine`             | `rtn-*.yaml` の定義に基づき、時刻条件でタスクを定期実行する。外部スケジューラから `routine run --due` を冪等に呼び出す            |
| `exec run --register` | 登録簿（`generated/pjr-index.md`）の項目を agent に実行させる。状態は register の遷移（in-progress / review / waiting）で追跡する |
| `exec run --job`      | `job-*.yaml`から入力とcheckpointを解決し、一意なjob runを生成してagentに実行させる                                                |
