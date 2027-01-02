---
specdojo:
  id: cdfd-uc-schedule
  type: flow
  status: ready
  rulebook: specdojo:cdfd-uc-rulebook
  based_on:
    - cdfd-overview
  supersedes:
    - cdfd-uc-deliverable
---

# 概念データフロー図（スケジュール計画から完了まで）

ケース `C-02`「schedule 系（成果物の作成から完了まで）」の領域間の流れと、受け渡す情報を示す。

## 1. 目的

成果物と完了条件を計画に定め、実行・評価・完了記録を進捗と対応付けて、遅れや抜けを早く見つけられるようにする。

## 2. 適用範囲

- **対象**: `C-02` の管理対象の確定から、計画展開、実行・評価、人間の判断と完了記録、進捗報告・派生情報の閲覧提供まで。
- **対象外**: 他系統の内部、個別プロセス・操作手順・実装詳細。共通の責任分担と調整は [[cdfd-overview|全体概要]]、状態・遷移は [[stsd-deliverable|成果物]]・[[stsd-task-execution|タスク実行]]・[[stsd-job-run|job run]] の STSD に従う。

## 3. プロセス領域

全体概要の `C-02` を引き継ぎ、P-03 → P-04 → 実行サイクルを主経路、P-09・P-10 を要求時の提供経路とする。実行サイクルは一つの参加単位とし、内部は [[cdfd-exec-cycle|実行サイクル]] 第 3〜6 章、検証失敗・差し戻しは同書第 5.4・8.1 節を正本とする。

### 3.1. schedule 系（P-03〜P-04・P-09〜P-10）

| 順序       | プロセスグループ・区分 | プロセス領域              | PDCA  | 横断上の役割                                                        | 参照先                                   |
| ---------- | ---------------------- | ------------------------- | ----- | ------------------------------------------------------------------- | ---------------------------------------- |
| 1          | schedule 系            | P-03 成果物カタログ定義   | Plan  | BA が成果物・依存・完了条件・根拠参照を定め、不足を補う。           | [[cdfd-schedule\|schedule 系]] 第 3.1 節 |
| 2          | schedule 系            | P-04 スケジュール計画展開 | Plan  | PM が戦略を整え、担当・期間・依存・マイルストーンを計画へ展開する。 | [[cdfd-schedule\|schedule 系]] 第 3.2 節 |
| 報告要求時 | schedule 系            | P-09 進捗可視化報告       | Check | PM が進捗と判断事項を人間へ提示し、不足を補う。                     | [[cdfd-schedule\|schedule 系]] 第 3.3 節 |
| 生成要求時 | schedule 系            | P-10 派生生成閲覧提供     | Check | ARC が正本と整合する派生ビュー・索引を閲覧提供する。                | [[cdfd-schedule\|schedule 系]] 第 3.4 節 |

### 3.2. 実行サイクル（実行・評価・完了）（P-07〜P-08・P-11）

| 順序 | 参加単位・含む領域               | 横断上の役割                                                                                                        | 参照先                                                  |
| ---- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| 3    | 実行サイクル（P-07・P-08・P-11） | P-07 が実行、P-08 が評価、P-11 が完了を照合し、PO（人間）が完成・完了・差し戻しを判断、PM が記録する（第 5.3 節）。 | [[cdfd-exec-cycle\|実行サイクル]] 第 3.3 節・第 5〜6 章 |

## 4. データストア

引き渡す情報と判定の根拠となる正本を全体概要と同じ名称・区分で示し、読み書きの主体を領域 ID で識別する。

### 4.1. マスタ・構成データ

| データストア             | 関連する参加単位                     | 横断上の利用                                                                                                        |
| ------------------------ | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| 稼働構成                 | P-04、P-10、実行サイクル             | P-04 が agent の割り当ての照合、P-10 が生成対象を決める置き場の設定、実行サイクルが実行の権限・既定値の根拠にする。 |
| Kata / kata              | P-03、P-04、実行サイクル             | 定義・計画・作業・評価に使う型の正本とする。                                                                        |
| 成果物カタログ / catalog | P-03、P-04、P-09、P-10、実行サイクル | P-03 が更新し、対象の特定と照合の正本とする。担当は持たない。                                                       |
| スケジュール戦略         | P-04、実行サイクル                   | P-04 が更新し、作業要件・担当規則・ゲートの正本とする。                                                             |
| 定期実行定義 / routine   | P-09                                 | 定期実行の予定を進捗報告に載せるために読む。                                                                        |

### 4.2. トランザクションデータ

| データストア         | 関連する参加単位         | 横断上の利用                                                                         |
| -------------------- | ------------------------ | ------------------------------------------------------------------------------------ |
| 登録簿 / register    | P-03、P-04、P-09         | 決定、epic・track の対応、対応状況の根拠にする。タスクの完了・差し戻しは記録しない。 |
| Schedule（track）    | P-04、P-09、実行サイクル | P-04 が更新し、計画の正本とする。状態は実行記録に持つ。                              |
| 実行計画 / plan      | P-04、実行サイクル       | P-04 が生成し、計画から実行への引き渡しに使う。                                      |
| 実行記録             | P-09、実行サイクル       | 状態・結果と、P-11 の照合・人間の判断の正本とする。                                  |
| 成果物 / deliverable | P-03、P-10、実行サイクル | P-03 が成果物ファイルの雛形を置き、P-07 が更新し、P-11 で人間が完成を確定する。      |
| 評価結果             | P-09、実行サイクル       | P-08 が更新し、完了判断と報告に使う評価の正本とする。                                |
| 進捗報告             | P-09、P-10、実行サイクル | P-09 が更新し、P-11 の人間の判断へ判断事項を渡す。P-10 は生成済みの報告を読む。      |
| 派生ビュー・索引     | P-10                     | P-10 が正本との整合を確認して更新・提供する。進捗報告の生成ビューは含めない。        |

## 5. 概念データフロー

凡例は [[cdfd-overview|全体概要]] 第 7 章を参照し、同名ノードは各図で共有する。

### 5.1. 管理対象の確定から計画展開まで

管理対象をカタログに定め、戦略に沿ってタスクと実行計画へ展開する。

```d2
shape: sequence_diagram

classes: {
  event: {
    shape: hexagon
    style: {
      fill: "#fffde7"
      stroke: "#f9a825"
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
  event_flow: {
    style: {
      font-color: "#000000"
      stroke: "#f9a825"
    }
  }
  read_flow: {
    style: {
      font-color: "#000000"
      stroke: "#78909c"
    }
  }
  flow_schedule: {
    style: {
      font-color: "#000000"
      stroke: "#1565c0"
    }
  }
}

start: "⚡ 何を成果物として管理するかの\n判断が確定した" { class: event }
catalog_def: "📅 P-03 成果物カタログ定義" { class: process_schedule }
planning: "📅 P-04 スケジュール計画展開" { class: process_schedule }
kata: "📐 Kata / kata" { class: store_master }
catalog: "📚 成果物カタログ / catalog" { class: store_master }
register: "📒 登録簿 / register" { class: store_transaction }
config: "🧩 稼働構成" { class: store_master }
strategy: "🧭 スケジュール戦略" { class: store_master }
schedule: "📅 Schedule（track）" { class: store_transaction }
plan: "📋 実行計画 / plan" { class: store_transaction }
deliverable: "📄 成果物 / deliverable" { class: store_transaction }

start -> catalog_def: "管理対象の判断" { class: event_flow }
kata -> catalog_def: "定義の型" { class: read_flow }
register -> catalog_def: "決定記録" { class: read_flow }
catalog_def -> catalog: "成果物定義・完了条件・根拠参照" { class: flow_schedule }
catalog_def -> deliverable: "成果物ファイルの雛形" { class: flow_schedule }
catalog_def -> planning: "検証済み成果物カタログ" { class: flow_schedule }
catalog -> planning: "定義の正本" { class: read_flow }
kata -> planning: "Kata grade・作成要件" { class: read_flow }
config -> planning: "agent 名簿" { class: read_flow }
register -> planning: "epic・track の対応" { class: read_flow }
strategy -> planning: "生成戦略" { class: read_flow }
planning -> strategy: "整合済みの戦略" { class: flow_schedule }
planning -> schedule: "タスク・担当・依存・マイルストーン" { class: flow_schedule }
planning -> plan: "対象・手順・完了条件" { class: flow_schedule }
```

成果物ファイルの雛形は、作成を求められた場合だけ P-03 が置く。実行計画は展開の時にまとめて作らず、実行の指示ごとに作る。P-04 の展開が読む名簿は agent のものだけで、戦略の agent の割り当てを照合する。人のメンバーとロールは、PM が戦略の担当規則を定めるときに参照し、展開では照合しない。

### 5.2. 計画に沿った実行と評価

タスクと実行計画から成果物・実行記録・評価結果を残す。

```d2
shape: sequence_diagram

classes: {
  event: {
    shape: hexagon
    style: {
      fill: "#fffde7"
      stroke: "#f9a825"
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
  store_transaction: {
    shape: cylinder
    style: {
      fill: "#c8e6c9"
      stroke: "#2e7d32"
      font-color: "#000000"
    }
  }
  event_flow: {
    style: {
      font-color: "#000000"
      stroke: "#f9a825"
    }
  }
  read_flow: {
    style: {
      font-color: "#000000"
      stroke: "#78909c"
    }
  }
  flow_exec-cycle: {
    style: {
      font-color: "#000000"
      stroke: "#00838f"
    }
  }
}

exec_start: "⚡ 実行指示された" { class: event }
exec_cycle: "⚙️ 実行サイクル（実行・評価・完了）\nP-07〜P-08・P-11" { class: process_exec-cycle }
schedule: "📅 Schedule（track）" { class: store_transaction }
plan: "📋 実行計画 / plan" { class: store_transaction }
deliverable: "📄 成果物 / deliverable" { class: store_transaction }
record: "🧾 実行記録" { class: store_transaction }
grade: "🧪 評価結果" { class: store_transaction }

exec_start -> exec_cycle: "実行開始条件" { class: event_flow }
schedule -> exec_cycle: "対象タスク・担当・依存" { class: read_flow }
plan -> exec_cycle: "対象・手順・完了条件" { class: read_flow }
deliverable -> exec_cycle: "更新対象の成果物" { class: read_flow }
exec_cycle -> deliverable: "作成・更新した成果物" { class: flow_exec-cycle }
exec_cycle -> record: "result・evidence・検証結果" { class: flow_exec-cycle }
exec_cycle -> grade: "grade・finding・評価不能理由" { class: flow_exec-cycle }
```

### 5.3. 完了判断と完了記録

完了条件・評価結果・実行記録を照合し、人間が確定した成果物の完成（`ready`）または差し戻しを記録する。

```d2
shape: sequence_diagram

classes: {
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
  store_transaction: {
    shape: cylinder
    style: {
      fill: "#c8e6c9"
      stroke: "#2e7d32"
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
  read_flow: {
    style: {
      font-color: "#000000"
      stroke: "#78909c"
    }
  }
  flow_exec-cycle: {
    style: {
      font-color: "#000000"
      stroke: "#00838f"
    }
  }
}

exec_cycle: "⚙️ 実行サイクル（実行・評価・完了）\nP-07〜P-08・P-11" { class: process_exec-cycle }
catalog: "📚 成果物カタログ / catalog" { class: store_master }
strategy: "🧭 スケジュール戦略" { class: store_master }
report: "📊 進捗報告" { class: store_transaction }
grade: "🧪 評価結果" { class: store_transaction }
deliverable: "📄 成果物 / deliverable" { class: store_transaction }
record: "🧾 実行記録" { class: store_transaction }
finish: "⚡ 完了判断と完了記録を\n確認できた" { class: event }

catalog -> exec_cycle: "完了条件・根拠参照" { class: read_flow }
strategy -> exec_cycle: "着手時の作業要件・担当規則" { class: read_flow }
report -> exec_cycle: "人間へ提示する判断事項" { class: read_flow }
grade -> exec_cycle: "最新の grade・finding" { class: read_flow }
exec_cycle -> record: "人間の確定に基づく完了・差し戻しの記録と根拠" { class: flow_exec-cycle }
exec_cycle -> deliverable: "人間が確定した完成（status の ready 更新）" { class: flow_exec-cycle }
exec_cycle -> finish: "完了成立" { class: flow_exec-cycle }
```

ゲート・マイルストーンは P-04 が依存関係として計画に定め、P-09 が充足状況を報告する。

### 5.4. 進捗の可視化報告

報告時期に計画・実績・評価を照合し、関係者へ進捗と判断事項を提示する。

```d2
shape: sequence_diagram

classes: {
  event: {
    shape: hexagon
    style: {
      fill: "#fffde7"
      stroke: "#f9a825"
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
  event_flow: {
    style: {
      font-color: "#000000"
      stroke: "#f9a825"
    }
  }
  read_flow: {
    style: {
      font-color: "#000000"
      stroke: "#78909c"
    }
  }
  flow_schedule: {
    style: {
      font-color: "#000000"
      stroke: "#1565c0"
    }
  }
}

report_time: "⚡ 定期的な報告時期が\n到来した" { class: event }
reporting: "📅 P-09 進捗可視化報告" { class: process_schedule }
catalog: "📚 成果物カタログ / catalog" { class: store_master }
routine: "⏰ 定期実行定義 / routine" { class: store_master }
schedule: "📅 Schedule（track）" { class: store_transaction }
register: "📒 登録簿 / register" { class: store_transaction }
record: "🧾 実行記録" { class: store_transaction }
grade: "🧪 評価結果" { class: store_transaction }
report: "📊 進捗報告" { class: store_transaction }
reported: "⚡ 要求された進捗報告を\n関係者が参照できた" { class: event }

report_time -> reporting: "報告契機" { class: event_flow }
catalog -> reporting: "報告対象の定義" { class: read_flow }
routine -> reporting: "定期実行の予定" { class: read_flow }
schedule -> reporting: "計画・ゲート・マイルストーン" { class: read_flow }
record -> reporting: "実績・実行状態" { class: read_flow }
register -> reporting: "判断事項・対応状況" { class: read_flow }
grade -> reporting: "grade・finding" { class: read_flow }
reporting -> report: "確認済みの進捗・判断事項" { class: flow_schedule }
reporting -> reported: "報告提供完了" { class: flow_schedule }
```

### 5.5. 派生情報の閲覧提供

生成要求を受け、正本と整合する派生ビュー・索引を閲覧提供する。Schedule・登録簿・実行記録は P-09 が読んで進捗報告にまとめ、P-10 は生成済みの進捗報告を読む。

```d2
shape: sequence_diagram

classes: {
  event: {
    shape: hexagon
    style: {
      fill: "#fffde7"
      stroke: "#f9a825"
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
  event_flow: {
    style: {
      font-color: "#000000"
      stroke: "#f9a825"
    }
  }
  read_flow: {
    style: {
      font-color: "#000000"
      stroke: "#78909c"
    }
  }
  flow_schedule: {
    style: {
      font-color: "#000000"
      stroke: "#1565c0"
    }
  }
}

generate_request: "⚡ 派生成果物の生成が\n要求された" { class: event }
publishing: "📅 P-10 派生生成閲覧提供" { class: process_schedule }
config: "🧩 稼働構成" { class: store_master }
catalog: "📚 成果物カタログ / catalog" { class: store_master }
report: "📊 進捗報告" { class: store_transaction }
deliverable: "📄 成果物 / deliverable" { class: store_transaction }
derived: "🗂️ 派生ビュー・索引" { class: store_transaction }
published: "⚡ 正本と整合する派生情報を\n関係者が閲覧できた" { class: event }

generate_request -> publishing: "生成契機" { class: event_flow }
config -> publishing: "プロジェクトの置き場の設定" { class: read_flow }
report -> publishing: "生成済みの進捗報告" { class: read_flow }
catalog -> publishing: "カタログ" { class: read_flow }
deliverable -> publishing: "成果物の正本" { class: read_flow }
publishing -> derived: "整合確認済みの派生情報" { class: flow_schedule }
publishing -> published: "閲覧提供完了" { class: flow_schedule }
```

派生情報から正本や完了判断を書き換えない。

### 5.6. 例外時の戻り：定義・計画・判断事項の補完

不足を補完元へ返し、カタログ・計画・判断事項を再提示する。

```d2
shape: sequence_diagram

classes: {
  process_schedule: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#e3f2fd"
      stroke: "#1565c0"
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
  flow_schedule: {
    style: {
      font-color: "#000000"
      stroke: "#1565c0"
    }
  }
  flow_exec-cycle: {
    style: {
      font-color: "#000000"
      stroke: "#00838f"
    }
  }
  read_flow: {
    style: {
      font-color: "#000000"
      stroke: "#78909c"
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
}

catalog_def: "📅 P-03 成果物カタログ定義" { class: process_schedule }
planning: "📅 P-04 スケジュール計画展開" { class: process_schedule }
exec_cycle: "⚙️ 実行サイクル（実行・評価・完了）\nP-07〜P-08・P-11" { class: process_exec-cycle }
catalog: "📚 成果物カタログ / catalog" { class: store_master }
reporting: "📅 P-09 進捗可視化報告" { class: process_schedule }
report: "📊 進捗報告" { class: store_transaction }

planning -> catalog_def: "定義の不足・不整合" { class: flow_schedule }
catalog_def -> planning: "補完・修正済みの成果物カタログ" { class: flow_schedule }
exec_cycle -> catalog_def: "不足する評価条件・根拠参照・特定できない完了条件" { class: flow_exec-cycle }
catalog_def -> catalog: "補完した完了条件・根拠参照" { class: flow_schedule }
catalog -> exec_cycle: "補完した完了条件・根拠参照" { class: read_flow }
exec_cycle -> planning: "再計画要求（依存・期間・担当の不整合・完了条件未充足）" { class: flow_exec-cycle }
planning -> exec_cycle: "再展開されたタスク・実行計画" { class: flow_schedule }
exec_cycle -> reporting: "判断事項の不足・報告対象と時点" { class: flow_exec-cycle }
reporting -> report: "補完した判断事項" { class: flow_schedule }
report -> exec_cycle: "補完した判断事項" { class: read_flow }
```

依存の定義が正しく先行作業だけが未完了なら、着手せず充足を待つ（[[cdfd-exec-cycle|実行サイクル]] の `E-07-01`）。依存・期間・担当の定義自体が不整合なら P-04 へ返す。

## 6. 後続着手の方針

2026-12-04 の利用者の決定により、ゲート・マイルストーンの先行タスク完了から充足を判定し、後続の着手に人間の承認待ちを設けない現行動作を、当面の正式な方針として受け入れる。P-11 の人間による成果物の完成確定とは別の判定である。人間の追加の意思決定が必要な事項は PM が登録簿へ起票し、承認待ちの制御が必要になった場合は別の項目で扱う（[[prj-0001:pjr-5g05-routine-recovery-decision|PJR-5G05]]）。
