---
specdojo:
  id: cdfd-overview
  type: flow
  status: ready
  rulebook: specdojo:cdfd-overview-rulebook
  based_on: []
  supersedes: []
---

# 概念データフロー図（全体概要）: SpecDojo

SpecDojo を活用したプロジェクト運営の全体概要について、立ち上げから成果物作成、レビュー、承認までを PDCA サイクルに沿った業務プロセスとして整理する。

## 1. 目的

Spec道の道場である SpecDojo でプロジェクトを進めるときの業務の全体像として、7 つの区分のプロセス領域と、それらが読み書きするデータの関係を示す。

## 2. 適用範囲

- **対象**: SpecDojo を用いたプロジェクト開始から成果物作成・評価・改善を含むライフサイクル全体。
- **対象外**: 各領域の内部処理・操作手順・例外経路は詳細 CDFD へ、状態の定義・遷移は [[specdojo:stsd-rulebook|STSD の作成規範]] に従う状態定義へ委ねる。
- 承認・主要判断・公開可否は人間が責任を持ち、AI Agent は記録・提案・実行・評価を支援する（稼働構成変更の承認と非推奨化判断を含む）。例外として、統合後の自動レビューを使う実行の `todo`・`issue` は、レビューが完了可能と判定し、機械的な条件を満たすときだけ runner が完了にする（[[stsd-register-entry|登録項目の STSD]]）。
- 参照・検証などの補助操作は独立領域にしない。

## 3. プロセス領域

業務は 14 のプロセス領域を、プロジェクト構成の構築・管理、3 系統（register・schedule・routine）、3 系統が共用してタスクを実行・評価・完了する実行サイクル、文書の廃棄、および Orchestrator の 7 区分に整理し、主な担当は [[prj-0001:pm-roles|ロール一覧]] の Role code に統一する。

### 3.1. プロジェクト構成の構築・管理（P-01・P-12）

<!-- prettier-ignore -->
| 領域 ID | PDCA | プロセス領域 | 業務目的 | 主な担当 | 起点イベント |
| --- | --- | --- | --- | --- | --- |
| `P-01` | Plan | プロジェクト初期セットアップ | プロジェクトの推進環境を整備する。 | PO、ARC | PO が新しいプロジェクトを立ち上げた |
| `P-12` | Action | 稼働構成管理 | `PO` の承認に基づき SpecDojo の稼働構成を変更管理する。承認を受けた変更の書き込みは Orchestrator（`P-14`）が代行できる。 | ARC | 稼働構成の変更要求が発生した |

### 3.2. register 系（P-02）

<!-- prettier-ignore -->
| 領域 ID | PDCA | プロセス領域 | 業務目的 | 主な担当 | 起点イベント |
| --- | --- | --- | --- | --- | --- |
| `P-02` | Plan | 登録簿定義 | ticket ベースで気付いた TODO や問題・課題、メモ、決定事項等を記録する。 | PM（起票は全参加者） | 未整理事項（タスク・問題・課題・メモなど）が発見された、意思決定した |

### 3.3. schedule 系（P-03〜P-04・P-09〜P-10）

<!-- prettier-ignore -->
| 領域 ID | PDCA | プロセス領域 | 業務目的 | 主な担当 | 起点イベント |
| --- | --- | --- | --- | --- | --- |
| `P-03` | Plan | 成果物カタログ定義 | プロジェクトの成果物を定義する。 | BA（提案は全参加者） | 何を成果物として管理するかの判断が確定した |
| `P-04` | Plan | スケジュール計画展開 | 成果物カタログ・スケジュール戦略と Kata grade・作成要件から、作成する成果物ごとのタスクを Schedule に展開する。 | PM | 成果物カタログが整備された |
| `P-09` | Check | 進捗可視化報告 | プロジェクトの進捗状況を可視化し、関係者に報告する。 | PM | 定期的な報告時期が到来した |
| `P-10` | Check | 派生生成閲覧提供 | 派生成果物の生成および閲覧を提供する。 | ARC | 派生成果物の生成が要求された |

### 3.4. routine 系（P-05〜P-06）

<!-- prettier-ignore -->
| 領域 ID | PDCA | プロセス領域 | 業務目的 | 主な担当 | 起点イベント |
| --- | --- | --- | --- | --- | --- |
| `P-05` | Plan | 定期実行定義 | 周期・条件と実行対象を定義し、起動ごとに実行機会を判定して要求し、結果を次回判定へ反映する。 | PM、OPS | 定期的に確認・実行する事項が判明した、定時の起動が発行された、または人間が即時実行を指示した |
| `P-06` | Plan | ジョブ定義 | runner が直接実行する決定論的コマンド、または agent へ委譲する判断を定義する。 | PM（定義は全参加者） | 定型的に実行する処理の手順が定まった |

### 3.5. 実行サイクル（実行・評価・完了）（P-07〜P-08・P-11）

<!-- prettier-ignore -->
| 領域 ID | PDCA | プロセス領域 | 業務目的 | 主な担当 | 起点イベント |
| --- | --- | --- | --- | --- | --- |
| `P-07` | Do | タスク実行 | 実行可能なタスクを人または AI Agent が担当し、成果物と検証可能な実行結果を残す。 | PM（実担当は各タスクの owner ロール） | 実行指示された |
| `P-08` | Check | 成果物評価 | editor から独立した runner が評価要求のある成果物を一度だけ確認し、品質や適合性を評価する。 | QE | 成果物の内容または評価コンテキストの変化に対する評価要求が発行された |
| `P-11` | Action | タスク完了 | review phase で成果または対応結果を完了条件と照合し、タスクの完了可否を確定して記録する。 | PO、PM | 完了要求と照合材料がそろった（Schedule task は最新の grade・finding と実行計画・先行する edit の result・検証結果、登録項目は `P-08` を経ず result・個票の対応内容・統合差分・検証結果で照合） |

### 3.6. 文書の廃棄（非推奨化・保管）（P-13）

<!-- prettier-ignore -->
| 領域 ID | PDCA | プロセス領域 | 業務目的 | 主な担当 | 起点イベント |
| --- | --- | --- | --- | --- | --- |
| `P-13` | Action | 非推奨化保管 | 人間の非推奨化判断に基づき、役割を終えた、または新 ID へ引き継がれた文書を非推奨化し、誤参照を防ぐ保管場所へ移す。 | BA（影響分析）、PM（追従の管理）、ARC（保管庫への移動） | 文書が新 ID へ引き継がれた、または継続利用しないと判断された |

### 3.7. Orchestrator（P-14）

<!-- prettier-ignore -->
| 領域 ID | PDCA | プロセス領域 | 業務目的 | 主な担当 | 起点イベント |
| --- | --- | --- | --- | --- | --- |
| `P-14` | 全体 | オーケストレーター | プロジェクト全体のタスクやプロセスの PDCA を調整・管理する。 | PM（対話型運転は全参加者、自動運転は runner） | プロジェクトが開始された、PDCA の各サイクルが到来した |

## 4. データストア

読み書きするデータストアを承認された変更で更新するマスタ・構成データと業務活動に伴い都度更新するトランザクションデータに分類し、リポジトリや開発環境そのものは除外する（`<project-id>` は `docs/ja/projects/<project-id>/` を指す）。

### 4.1. マスタ・構成データ

<!-- prettier-ignore -->
| データストア | 主な内容 | 主な保管先 |
| --- | --- | --- |
| 稼働構成 | SpecDojo を稼働させる最低限の設定。リポジトリ層は SpecDojo の依存とバージョン、プロジェクト登録・パス設定、実行既定値、索引規則、agent 名簿・権限、オーケストレーター・executor・reporter の定義と入口指示。プロジェクト層は人間のメンバー、ロール、レビュー観点 | `package.json`、<br>`.specdojo/specdojo.config.json`、<br>`.specdojo/agent-members.yaml`、<br>`.specdojo/exec-defaults.yaml`、<br>`.specdojo/index-config.yaml`、<br>`.specdojo/<provider>/`、<br>`.claude/agents/`、<br>`.claude/settings.json`、<br>`.codex/`、<br>`.opencode/`、<br>`.agents/*.agent.md`、<br>`.github/agents/`、<br>`CLAUDE.md`、<br>`AGENTS.md`、<br>`<project-id>/030-project-management/pm-members.yaml`、<br>`<project-id>/030-project-management/pm-roles.yaml`、<br>`<project-id>/030-project-management/pm-review-viewpoints.yaml` |
| Kata / kata | rulebook、recipe、template、sample、standard、schema、Kata grade・作成要件、plan・result テンプレート、既定レビュー観点、評価 rubric、provider 別の agent 定義・設定の雛形、agent 向けの記述ルールと skill。内容は product 側で保守し、プロジェクトでは配置とバージョン更新だけを行う | `docs/ja/specdojo/`、<br>`docs/specdojo/schemas/`、<br>`templates/<provider>/`、<br>`.github/instructions/`、<br>`.claude/rules/`、<br>`.claude/skills/`、<br>`.agents/skills/` |
| 成果物カタログ / catalog | 成果物 ID、種別、依存、完了条件（`done_criteria`）、根拠参照（`evidence_refs`）。担当は持たず、スケジュール戦略の `owner_rules` から Schedule（track）へ展開する | `<project-id>/010-deliverables-catalog/dct-*.yaml` |
| スケジュール戦略 | 既定値、トラックごとのタスク生成戦略（対象カタログ、approach、phase の作業要件、ゲート・マイルストーンの定義） | `<project-id>/schedule/sch-defaults.yaml`、<br>`<project-id>/schedule/sch-strategy-<track>.yaml` |
| 定期実行定義 / routine | 周期・条件、取りこぼしの扱い、段ごとの対象（Job または操作）、有効・無効 | `<project-id>/routines/rtn-*.yaml` |
| ジョブ定義 / job | 実行手順、runner 直接実行か agent 委譲か、成功条件 | `<project-id>/jobs/job-*.yaml` |

### 4.2. トランザクションデータ

<!-- prettier-ignore -->
| データストア | 主な内容 | 主な保管先 |
| --- | --- | --- |
| 定期実行状態 | 試行開始・結果・処理済みの予定時刻・busy の流し直し待ち。routine 系が起動ごとに参照・更新する | リポジトリ外の端末ローカル状態領域の `routines/<定義ディレクトリの識別子>/routine-state.json` |
| 登録簿 / register | 登録項目の個票、登録簿索引、状態遷移イベント。epic は register 側の作業のまとまりとして schedule 側の track とつながる | `<project-id>/controls/project-register/` |
| Schedule（track） | epic とつながるトラックごとのタスク、担当、期間、依存と、タスクに依存するマイルストーン。スケジュール戦略と成果物カタログから `schedule build` で生成する計画の正本であり、タスクの状態は持たない。状態は実行記録を正本とする | `<project-id>/schedule/sch-track-<track>.yaml`、<br>`<project-id>/schedule/sch-milestones.yaml` |
| 実行計画 / plan | plan。タスクごとの実施手順、対象文書、完了条件 | `<project-id>/execution/runs/{register,schedule,job}/<項目 ID>/<実行ごとのフォルダー>/plan.md` |
| 実行記録 | result、状態遷移イベント、evidence、trial、ジョブ実行記録、routine の実行履歴・失敗記録、agent 実行ログ | plan と同じフォルダーの `result.md`・`evidence.json`・`*.log`（ジョブは `job-run.json` も）、<br>`<project-id>/execution/exec/events/`、<br>`<project-id>/execution/exec/trials/`、<br>`<project-id>/execution/routines/failures/`、<br>ローカル状態領域の `routines/<定義ディレクトリの識別子>/routine-runs.jsonl`、<br>`logs/` |
| 成果物 / deliverable | プロジェクトで作成・更新する成果物本体。プロジェクト定義（概要、憲章、スコープ）や計画書も含む | `docs/ja/product/`（`trash/` を除く）、<br>`<project-id>/020-project-definition/`、<br>`<project-id>/030-project-management/`（稼働構成に属する YAML を除く） |
| 保管庫（trash） / trash | 非推奨化して退避した文書 | `docs/ja/product/trash/`、<br>`<project-id>/trash/` |
| 評価結果 | 完了条件の判定、grade、finding | `<project-id>/execution/grade/`、<br>成果物 Frontmatter の `grade`（成果物データストアとファイルを共有し、`grade` キーだけを評価結果の正本として埋め込む） |
| 進捗報告 | ダッシュボード、クリティカルパス、ガントチャート、各種ログの生成ビュー | `<project-id>/execution/generated/`、<br>`<project-id>/controls/generated/` |
| 派生ビュー・索引 | YAML の閲覧ページ、文書索引、サイトビルド出力（進捗報告に含まれる生成ビューを除く） | 各 `generated/<name>.md`、<br>`.specdojo/doc-index.json` |

端末ローカル状態領域は Git の共通ディレクトリからリポジトリを識別し、同一端末の linked worktree 間で共有する。絶対パスの `XDG_STATE_HOME`、未設定時は `~/.local/state` の下の `specdojo/<リポジトリ識別子>/` に置く。定義は承認された変更で、状態と履歴は実行のたびに更新する。所在の確認と復旧上の制約は [[cdfd-routine|routine 系（プロセスグループ別）]] 第 4 章・第 8 章を参照する。

## 5. 概念データフロー（概要）

「プロセス領域」の区分ごとに、PDCA のプロセスとデータの関係、プロセスを実行する設定・構成情報の流れ、Orchestrator による PDCA の調整の 3 つの図で示す。

### 5.1. PDCA のプロセスとデータの関係

```d2
direction: down

classes: {
  process_project-config: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#ffebee"
      stroke: "#c62828"
      font-color: "#000000"
    }
  }
  flow_project-config: {
    style: {
      font-color: "#000000"
      stroke: "#c62828"
      stroke-width: 2
    }
  }
  process_register: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fff3e0"
      stroke: "#ef6c00"
      font-color: "#000000"
    }
  }
  process_schedule: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#e3f2fd"
      stroke: "#1565c0"
      font-color: "#000000"
    }
  }
  process_routine: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#f3e5f5"
      stroke: "#7b1fa2"
      font-color: "#000000"
    }
  }
  process_exec-cycle: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#e0f7fa"
      stroke: "#00838f"
      font-color: "#000000"
    }
  }
  process_deprecation: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fce4ec"
      stroke: "#c2185b"
      font-color: "#000000"
    }
  }
  store_transaction: {
    shape: cylinder
    style: {
      fill: "#c8e6c9"
      stroke: "#2e7d32"
      font-color: "#000000"
    }
  }
  flow_register: {
    style: {
      font-color: "#000000"
      stroke: "#ef6c00"
      stroke-width: 2
    }
  }
  read_flow: {
    style: {
      font-color: "#000000"
      stroke: "#78909c"
      stroke-width: 1
    }
  }
  flow_schedule: {
    style: {
      font-color: "#000000"
      stroke: "#1565c0"
      stroke-width: 2
    }
  }
  flow_exec-cycle: {
    style: {
      font-color: "#000000"
      stroke: "#00838f"
      stroke-width: 2
    }
  }
  flow_deprecation: {
    style: {
      font-color: "#000000"
      stroke: "#c2185b"
      stroke-width: 2
    }
  }
  flow_routine: {
    style: {
      font-color: "#000000"
      stroke: "#7b1fa2"
      stroke-width: 2
    }
  }
}

register_sys: "📒 register 系\nP-02" {
  class: process_register
}

schedule_sys: "📅 schedule 系\nP-03〜P-04・P-09〜P-10" {
  class: process_schedule
}

routine_sys: "⏰ routine 系\nP-05〜P-06" {
  class: process_routine
}

exec_cycle: "⚙️ 実行サイクル（実行・評価・完了）\nP-07〜P-08・P-11" {
  class: process_exec-cycle
}

deprecation: "📦 文書の廃棄（非推奨化・保管）\nP-13" {
  class: process_deprecation
}

register: "📒 登録簿 / register" {
  class: store_transaction
}

schedule: "📅 Schedule（track）" {
  class: store_transaction
}

exec_plan: "📋 実行計画 / plan" {
  class: store_transaction
}

exec_log: "🧾 実行記録" {
  class: store_transaction
}

deliverables: "📄 成果物 / deliverable" {
  class: store_transaction
}

trash: "🗃️ 保管庫（trash） / trash" {
  class: store_transaction
}

grade: "🧪 評価結果" {
  class: store_transaction
}

report: "📊 進捗報告" {
  class: store_transaction
}

derived: "🗂️ 派生ビュー・索引" {
  class: store_transaction
}

register_sys -> register: "登録項目・決定" { class: flow_register }
register_sys <- schedule: "track 計画" { class: read_flow }
schedule_sys <- register: "epic 対応" { class: read_flow }
schedule_sys -> schedule: "タスク計画" { class: flow_schedule }
schedule_sys -> exec_plan: "実行計画" { class: flow_schedule }
register_sys -> exec_cycle: "対応要求（P-07 → P-11、P-08 を経由しない）" { class: flow_register }
schedule_sys -> exec_cycle: "実行要求" { class: flow_schedule }
register_sys <- exec_cycle: "Job 実行要求" { class: flow_exec-cycle }
schedule_sys <- exec_cycle: "Job 実行・評価要求" { class: flow_exec-cycle }
register <- exec_cycle: "対応・完了記録" { class: flow_exec-cycle }
schedule -> exec_cycle: "タスク計画" { class: read_flow }
exec_plan <- exec_cycle: "登録項目の実行計画・Job 計画" { class: flow_exec-cycle }
exec_plan -> exec_cycle: "実行計画" { class: read_flow }
exec_cycle -> deliverables: "成果物" { class: flow_exec-cycle }
exec_cycle -> exec_log: "実行記録" { class: flow_exec-cycle }
exec_cycle -> grade: "grade・finding" { class: flow_exec-cycle }
schedule_sys <- exec_log: "実行記録" { class: read_flow }
schedule_sys <- grade: "grade・finding" { class: read_flow }
schedule_sys <- deliverables: "対象文書" { class: read_flow }
schedule_sys -> deliverables: "成果物ファイルの雛形" { class: flow_schedule }
schedule_sys -> report: "進捗報告" { class: flow_schedule }
schedule_sys -> derived: "派生ビュー・索引" { class: flow_schedule }
exec_cycle <- report: "判断事項" { class: read_flow }
deliverables <- deprecation: "非推奨化文書" { class: flow_deprecation }
deprecation -> trash: "保管文書" { class: flow_deprecation }

project_config: "🚀 プロジェクト構成の構築・管理\nP-01・P-12" { class: process_project-config }
project_config -> register: "初期ビュー・評価結果・構成案・判断・検証結果・再開要求" { class: flow_project-config }
project_config -> register_sys: "最初の起票の案内" { class: flow_project-config }
project_config -> exec_cycle: "再開要求" { class: flow_project-config }
project_config <- exec_log: "止まった位置・提案差分" { class: read_flow }

routine_state: "⏱️ 定期実行状態" { class: store_transaction }
routine_sys -> exec_cycle: "Job の実行要求" { class: flow_routine }
exec_cycle -> routine_sys: "Job の結果・理由" { class: flow_exec-cycle }
routine_state -> routine_sys: "次回判定の状態" { class: read_flow }
routine_sys -> routine_state: "試行開始・結果・次回判定の状態" { class: flow_routine }
routine_sys -> exec_log: "実行履歴・失敗記録" { class: flow_routine }
routine_sys -> register_sys: "操作の要求" { class: flow_routine }
register_sys -> routine_sys: "操作の結果" { class: flow_register }
routine_sys -> schedule_sys: "操作の要求" { class: flow_routine }
schedule_sys -> routine_sys: "操作の結果" { class: flow_schedule }

# 配置制御用（受け渡しではない）
exec_cycle -> deprecation: {style.opacity: 0}

# 配置制御用（受け渡しではない。非表示の基点で 3 系統を同段にそろえる）
layout_top: "" {
  width: 0
  height: 0
  style.opacity: 0
}

layout_top -> register_sys: {style.opacity: 0}
layout_top -> schedule_sys: {style.opacity: 0}
layout_top -> routine_sys: {style.opacity: 0}
```

register・schedule・routine の 3 系統が計画を作り、実行サイクルが計画を受けて成果物と記録を残し、評価と報告が次の計画につながる関係を示す。プロジェクト構成の構築・管理は、登録簿と実行記録の読み書き、register 系への最初の起票の案内、実行サイクルへの再開要求だけを示し、設定・構成情報は次の図に示す。

### 5.2. プロセスを実行する設定・構成情報の流れ

```d2
direction: down

classes: {
  process_deprecation: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fce4ec"
      stroke: "#c2185b"
      font-color: "#000000"
    }
  }
  flow_deprecation: {
    style: {
      font-color: "#000000"
      stroke: "#c2185b"
      stroke-width: 2
    }
  }
  process_project-config: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#ffebee"
      stroke: "#c62828"
      font-color: "#000000"
    }
  }
  process_register: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fff3e0"
      stroke: "#ef6c00"
      font-color: "#000000"
    }
  }
  process_schedule: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#e3f2fd"
      stroke: "#1565c0"
      font-color: "#000000"
    }
  }
  process_routine: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#f3e5f5"
      stroke: "#7b1fa2"
      font-color: "#000000"
    }
  }
  process_exec-cycle: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#e0f7fa"
      stroke: "#00838f"
      font-color: "#000000"
    }
  }
  store_master: {
    shape: cylinder
    style: {
      fill: "#e8f5e9"
      stroke: "#43a047"
      font-color: "#000000"
    }
  }
  read_flow: {
    style: {
      font-color: "#000000"
      stroke: "#78909c"
      stroke-width: 1
    }
  }
  flow_schedule: {
    style: {
      font-color: "#000000"
      stroke: "#1565c0"
      stroke-width: 2
    }
  }
  flow_project-config: {
    style: {
      font-color: "#000000"
      stroke: "#c62828"
      stroke-width: 2
    }
  }
  flow_routine: {
    style: {
      font-color: "#000000"
      stroke: "#7b1fa2"
      stroke-width: 2
    }
  }
}

project_config: "🚀 プロジェクト構成の構築・管理\nP-01・P-12" {
  class: process_project-config
}

register_sys: "📒 register 系\nP-02" {
  class: process_register
}

schedule_sys: "📅 schedule 系\nP-03〜P-04・P-09〜P-10" {
  class: process_schedule
}

routine_sys: "⏰ routine 系\nP-05〜P-06" {
  class: process_routine
}

exec_cycle: "⚙️ 実行サイクル（実行・評価・完了）\nP-07〜P-08・P-11" {
  class: process_exec-cycle
}

config: "🧩 稼働構成" {
  class: store_master
}

kata: "📐 Kata / kata" {
  class: store_master
}

catalog: "📚 成果物カタログ / catalog" {
  class: store_master
}

strategy: "🧭 スケジュール戦略" {
  class: store_master
}

routine: "⏰ 定期実行定義 / routine" {
  class: store_master
}

job: "🧰 ジョブ定義 / job" {
  class: store_master
}

# ELK で 3 系統の左右順をそろえるため、エッジの宣言順を維持する
register_sys <- config: "稼働構成" { class: read_flow }
register_sys <- kata: "実践の型" { class: read_flow }
exec_cycle <- strategy: "作業要件・判断基準" { class: read_flow }
schedule_sys -> strategy: "生成戦略" { class: flow_schedule }
project_config -> config: "稼働構成" { class: flow_project-config }
exec_cycle <- config: "稼働構成" { class: read_flow }
exec_cycle <- catalog: "完了条件・根拠参照" { class: read_flow }
routine_sys <- config: "稼働構成" { class: read_flow }
exec_cycle <- kata: "実践の型・rubric" { class: read_flow }
routine_sys -> job: "手順・成功条件" { class: flow_routine }
schedule_sys <- config: "稼働構成" { class: read_flow }
schedule_sys -> catalog: "成果物定義" { class: flow_schedule }
routine_sys -> routine: "定期実行定義" { class: flow_routine }
routine_sys <- kata: "定義の型" { class: read_flow }
project_config -> kata: "配置・版" { class: flow_project-config }
exec_cycle <- job: "手順・成功条件" { class: read_flow }
project_config <- kata: "provider 雛形" { class: read_flow }
schedule_sys <- kata: "Kata・作成要件" { class: read_flow }
schedule_sys <- routine: "定期実行の予定" { class: read_flow }
project_config -> catalog: "索引・規模別の雛形" { class: flow_project-config }

deprecation: "📦 文書の廃棄（非推奨化・保管）\nP-13" { class: process_deprecation }
deprecation <- config: "カタログの置き場所" { class: read_flow }
deprecation -> catalog: "移動先の path" { class: flow_deprecation }
deprecation <- catalog: "旧文書の項目・依存する項目" { class: read_flow }

# 配置制御用（受け渡しではない）
project_config -> register_sys: {style.opacity: 0}
project_config -> schedule_sys: {style.opacity: 0}
project_config -> routine_sys: {style.opacity: 0}
register_sys -> exec_cycle: {style.opacity: 0}
schedule_sys -> exec_cycle: {style.opacity: 0}
routine_sys -> exec_cycle: {style.opacity: 0}
exec_cycle -> deprecation: {style.opacity: 0}
```

プロジェクト構成の構築・管理が整えた稼働構成と Kata、各系統が定めたカタログ・戦略・定期実行・ジョブの定義を、実行サイクルが使う流れを示す。schedule 系は、進捗報告に定期実行の予定を載せるために定期実行定義を読む。文書の廃棄は、保管庫へ移した文書のカタログの項目を移動先へ直す。

### 5.3. Orchestrator による PDCA の調整

```d2
direction: down

classes: {
  process_orchestrator: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#e8eaf6"
      stroke: "#283593"
      font-color: "#000000"
    }
  }
  process_project-config: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#ffebee"
      stroke: "#c62828"
      font-color: "#000000"
    }
  }
  process_register: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fff3e0"
      stroke: "#ef6c00"
      font-color: "#000000"
    }
  }
  process_schedule: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#e3f2fd"
      stroke: "#1565c0"
      font-color: "#000000"
    }
  }
  process_routine: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#f3e5f5"
      stroke: "#7b1fa2"
      font-color: "#000000"
    }
  }
  process_exec-cycle: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#e0f7fa"
      stroke: "#00838f"
      font-color: "#000000"
    }
  }
  process_deprecation: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fce4ec"
      stroke: "#c2185b"
      font-color: "#000000"
    }
  }
  store_master: {
    shape: cylinder
    style: {
      fill: "#e8f5e9"
      stroke: "#43a047"
      font-color: "#000000"
    }
  }
  store_transaction: {
    shape: cylinder
    style: {
      fill: "#c8e6c9"
      stroke: "#2e7d32"
      font-color: "#000000"
    }
  }
  flow_orchestrator: {
    style: {
      font-color: "#000000"
      stroke: "#283593"
      stroke-width: 2
    }
  }
  read_flow: {
    style: {
      font-color: "#000000"
      stroke: "#78909c"
      stroke-width: 1
    }
  }
}

orchestrator: "🧭 Orchestrator\nP-14" {
  class: process_orchestrator
}

project_config: "🚀 プロジェクト構成の構築・管理\nP-01・P-12" {
  class: process_project-config
}

register_sys: "📒 register 系\nP-02" {
  class: process_register
}

schedule_sys: "📅 schedule 系\nP-03〜P-04・P-09〜P-10" {
  class: process_schedule
}

routine_sys: "⏰ routine 系\nP-05〜P-06" {
  class: process_routine
}

exec_cycle: "⚙️ 実行サイクル（実行・評価・完了）\nP-07〜P-08・P-11" {
  class: process_exec-cycle
}

deprecation: "📦 文書の廃棄（非推奨化・保管）\nP-13" {
  class: process_deprecation
}

config: "🧩 稼働構成" {
  class: store_master
}

kata: "📐 Kata / kata" {
  class: store_master
}

register: "📒 登録簿 / register" {
  class: store_transaction
}

exec_log: "🧾 実行記録" {
  class: store_transaction
}

orchestrator -> project_config: "構成要求" { class: flow_orchestrator }
orchestrator -> register_sys: "登録要求" { class: flow_orchestrator }
orchestrator -> schedule_sys: "計画要求" { class: flow_orchestrator }
orchestrator -> routine_sys: "定義要求・定時の起動" { class: flow_orchestrator }
orchestrator -> exec_cycle: "実行要求" { class: flow_orchestrator }
orchestrator -> deprecation: "廃棄要求" { class: flow_orchestrator }
orchestrator <- config: "運転設定" { class: read_flow }
orchestrator <- kata: "運転の手順（agent 向けの skill）" { class: read_flow }
orchestrator -> config: "承認済構成（P-12 の代行）" { class: flow_orchestrator }
orchestrator <- register: "承認済項目" { class: read_flow }
orchestrator -> register: "登録項目・決定" { class: flow_orchestrator }
orchestrator <- exec_log: "実行状態" { class: read_flow }

# 配置制御用（受け渡しではない）
project_config -> register_sys: {style.opacity: 0}
project_config -> schedule_sys: {style.opacity: 0}
project_config -> routine_sys: {style.opacity: 0}
register_sys -> exec_cycle: {style.opacity: 0}
schedule_sys -> exec_cycle: {style.opacity: 0}
routine_sys -> exec_cycle -> deprecation: {style.opacity: 0}
```

Orchestrator が 6 つの区分に指示を出し、稼働構成・登録簿を直接読み書きし、Kata の運転の手順（agent 向けの skill）と実行記録を読んで PDCA を進める関係を示す。稼働構成への承認済構成の書き込みは、人の承認を条件に稼働構成管理（`P-12`）の作業を代行するものである。

## 6. 詳細 CDFD 一覧

各区分の内部はプロセスグループ別 CDFD で、各系統の流れはユースケース別 CDFD でプロセス領域の単位に詳細化し、入口・引き渡し・終了のイベントとデータストアの読み書きを定める。状態の定義と遷移は詳細 CDFD でも再定義せず、STSD に従う状態定義を正本とする。

### 6.1. プロセスグループ別 CDFD

<!-- prettier-ignore -->
| プロセスグループ | 含む領域 | プロセスグループ別 CDFD |
| --- | --- | --- |
| プロジェクト構成の構築・管理 | `P-01`・`P-12` | [[cdfd-project-config\|cdfd-project-config]] |
| register 系 | `P-02` | [[cdfd-register\|cdfd-register]] |
| schedule 系 | `P-03`〜`P-04`・`P-09`〜`P-10` | [[cdfd-schedule\|cdfd-schedule]] |
| routine 系 | `P-05`〜`P-06` | [[cdfd-routine\|cdfd-routine]] |
| 実行サイクル（実行・評価・完了） | `P-07`〜`P-08`・`P-11` | [[cdfd-exec-cycle\|cdfd-exec-cycle]] |
| 文書の廃棄（非推奨化・保管） | `P-13` | [[cdfd-deprecation\|cdfd-deprecation]] |
| Orchestrator | `P-14` | [[cdfd-orchestrator\|cdfd-orchestrator]] |

### 6.2. ユースケース別 CDFD

<!-- prettier-ignore -->
| ケース ID | ユースケース（系統名） | 業務目的 | 対象系統・領域 | ユースケース別 CDFD |
| --- | --- | --- | --- | --- |
| `C-01` | register 系（登録簿起票から完了まで） | 未整理事項の発見または意思決定を入口に、登録項目の起票、対応、完了照合・完了記録と epic・track の引き渡しを定める | 固有: `P-02`。通常の対応: `P-07` → `P-11`。別途の成果物評価要求時のみ `P-08`。調整: `P-14` | [[cdfd-uc-register\|register 系の CDFD]] |
| `C-02` | schedule 系（成果物の作成から完了まで） | 成果物として管理する対象の確定とカタログ整備を入口に、Kata grade・作成要件から track を展開し、実行、評価、完了、進捗・派生ビュー提供までを定める | 固有: `P-03`〜`P-04`・`P-09`〜`P-10`。実行サイクル: `P-07`・`P-08`・`P-11`。調整: `P-14` | [[cdfd-uc-schedule\|cdfd-uc-schedule]] |
| `C-03` | routine 系（定期実行と Job） | 定期的な確認・実行事項の判明または定型手順の確定を入口に、定期実行定義と Job を定義し、指定契機で両系統への要求と実行・評価・結果記録を行う | 固有: `P-05`〜`P-06`。実行サイクル: `P-07`・`P-08`・`P-11`。調整: `P-14` | [[cdfd-uc-routine\|cdfd-uc-routine]] |

## 7. 凡例（本プロダクト共通）

本プロダクトの全 CDFD は D2 記法を使い、色と線は [[specdojo:cdfd-d2-rulebook|D2 記法ルール]] の「色と線の決まり」に従う。グループへの配色は概要図 5.1〜5.3 で代表ノードが初めて現れる順に固定し、詳細図のプロセスと委譲先にも同じ色を使う。

全体概要の矢印は受け渡しを表し、実行順や毎回の通過を意味しない。詳細 2 種類はシーケンス図の上から下へ順序を示し、プロセスグループ別は一プロセスを一本の縦の線、起点イベントを番号と ⚡ の付いた点線にする。更新の線は更新前の参照を含み、配置制御用の非表示の線は受け渡しを表さない。

```d2
direction: down

classes: {
  actor: {
    shape: rectangle
    style: {
      fill: "#f5f7fa"
      stroke: "#607d8b"
      font-color: "#000000"
    }
  }
  event: {
    shape: hexagon
    style: {
      fill: "#fffde7"
      stroke: "#f9a825"
      font-color: "#000000"
    }
  }
  process_register: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fff3e0"
      stroke: "#ef6c00"
      font-color: "#000000"
    }
  }
  store_master: {
    shape: cylinder
    style: {
      fill: "#e8f5e9"
      stroke: "#43a047"
      font-color: "#000000"
    }
  }
  store_transaction: {
    shape: cylinder
    style: {
      fill: "#c8e6c9"
      stroke: "#2e7d32"
      font-color: "#000000"
    }
  }
  physical_store: {
    shape: rectangle
    style: {
      border-radius: 20
      fill: "#c8e6c9"
      stroke: "#2e7d32"
      font-color: "#000000"
    }
  }
  flow_actor: {
    style: {
      font-color: "#000000"
      stroke: "#607d8b"
      stroke-width: 2
    }
  }
  event_flow: {
    style: {
      font-color: "#000000"
      stroke: "#f9a825"
      stroke-width: 2
      stroke-dash: 5
    }
  }
  flow_register: {
    style: {
      font-color: "#000000"
      stroke: "#ef6c00"
      stroke-width: 2
    }
  }
  material_flow: {
    style: {
      font-color: "#000000"
      stroke: "#6d4c41"
      stroke-width: 4
    }
  }
}

actor_node: "🧑 外部主体" {
  class: actor
}
event_node: "⚡ 起点イベント" {
  class: event
}
process_node: "⚙️ プロセス／グループ／系統" {
  class: process_register
}
master_store: "🗄️ マスタ・構成データ" {
  class: store_master
}
transaction_store: "🗄️ トランザクションデータ" {
  class: store_transaction
}
physical_store_node: "🏬 物理保管" {
  class: physical_store
}

actor_node -> process_node: "情報の流れ" { class: flow_actor }
event_node -> process_node: "起動条件" { class: event_flow }
process_node -> master_store: "参照・更新" { class: flow_register }
process_node -> transaction_store: "更新" { class: flow_register }
process_node -> physical_store_node: "物の流れ" { class: material_flow }
```

<!-- prettier-ignore -->
| 概念 | 形状・線 | class と色（塗り / 線） | 絵文字例 |
| --- | --- | --- | --- |
| プロセス（register 系） | 角丸四角形（`style.border-radius: 8`） | `process_register`（`#fff3e0` / `#ef6c00`） | 📒 |
| プロセス（schedule 系） | 角丸四角形（`style.border-radius: 8`） | `process_schedule`（`#e3f2fd` / `#1565c0`） | 📅 |
| プロセス（routine 系） | 角丸四角形（`style.border-radius: 8`） | `process_routine`（`#f3e5f5` / `#7b1fa2`） | ⏰ |
| プロセス（実行サイクル） | 角丸四角形（`style.border-radius: 8`） | `process_exec-cycle`（`#e0f7fa` / `#00838f`） | ⚙️ |
| プロセス（文書の廃棄） | 角丸四角形（`style.border-radius: 8`） | `process_deprecation`（`#fce4ec` / `#c2185b`） | 📦 |
| プロセス（プロジェクト構成の構築・管理） | 角丸四角形（`style.border-radius: 8`） | `process_project-config`（`#ffebee` / `#c62828`） | 🚀 |
| プロセス（Orchestrator） | 角丸四角形（`style.border-radius: 8`） | `process_orchestrator`（`#e8eaf6` / `#283593`） | 🧭 |
| 起点イベント（ユースケース別の開始・終了） | 六角形（`shape: hexagon`） | `event`（`#fffde7` / `#f9a825`） | ⚡ |
| データストア（マスタ・構成データ） | 円柱（`shape: cylinder`） | `store_master`（`#e8f5e9` / `#43a047`） | 📐 |
| データストア（トランザクションデータ） | 円柱（`shape: cylinder`） | `store_transaction`（`#c8e6c9` / `#2e7d32`） | 📒 |
| 物理保管 | 大角丸四角形（`style.border-radius: 20`） | `physical_store`（`#c8e6c9` / `#2e7d32`） | 🏬 |
| 外部主体・複数系統をまとめた要求元／先 | 四角形（`shape: rectangle`） | `actor`（`#f5f7fa` / `#607d8b`） | 🧑 |
| 業務のまとまり（全体概要） | コンテナ | `area`（`#fafafa` / `#9e9e9e`） | — |
| 情報・実行要求の流れ | ラベル付きの通常線（太さ 2） | 出たグループの `flow_<group>`。外部主体は `flow_actor`（`#607d8b`） | — |
| データストアから読む線 | 細線（太さ 1） | `read_flow`（`#78909c`） | — |
| 物の流れ | 太線（太さ 4） | `material_flow`（`#6d4c41`） | — |
| 見直し | 点線（太さ 2、`stroke-dash: 5`） | `review_flow`（見直しを出すグループの線の色） | — |
| 起点イベントの線 | 点線（太さ 2、`stroke-dash: 5`） | `event_flow`（`#f9a825`）。プロセスグループ別では番号と ⚡ を付ける | ⚡ |

ノード形状・線種・スタイルの記法は [[specdojo:cdfd-d2-rulebook|D2 記法ルール]]、詳細図は [[specdojo:cdfd-d2-sequence-rulebook|D2 シーケンス図記法ルール]] に従う。
