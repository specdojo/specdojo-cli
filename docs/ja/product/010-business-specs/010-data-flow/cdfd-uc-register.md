---
specdojo:
  id: cdfd-uc-register
  type: flow
  status: draft
  rulebook: specdojo:cdfd-uc-rulebook
  based_on:
    - cdfd-overview
---

# 概念データフロー図（登録簿起票から完了まで）

ケース `C-01`「register 系（登録簿起票から完了まで）」について、未整理事項の発見または意思決定から、登録項目の起票、対応、完了照合、人間による完了判断と完了記録までの流れを定める。

## 1. 目的

未整理事項や決定事項を登録簿に残し、承認された対応から完了照合、完了記録までを判断根拠と対応付けることで、担当者が交代しても対応の漏れを防ぎ、判断と作業を引き継げるようにする。

## 2. 適用範囲

- **対象**: `C-01` の P-02 → P-07 → P-11 を、未整理事項の発見・意思決定から完了記録の確認まで扱い、epic・track の対応と計画・判断材料の補完に関わる schedule 系との受け渡しを含む。
- **対象外**: 共用する実行サイクルの内部、他系統の内部、構成管理、文書廃棄、各領域の個別プロセス、補助操作、実装詳細、状態定義・遷移は扱わず、登録項目の対応の状態は `stsd-register-entry`、共通の責任分担と要求の調整は [[cdfd-overview|概念データフロー図（全体概要）]] の「適用範囲」と「Orchestrator による PDCA の調整」を正本とする。

## 3. プロセス領域

区分・領域 ID・名称・起点イベントは [[cdfd-overview|概念データフロー図（全体概要）]] の「プロセス領域」を正本とする。`C-01` の正常系は P-02 → P-07 → P-11 とし、epic を計画へ展開する場合は P-04 と連携する。schedule 系は受け渡しに関係する領域だけを示し、実行サイクルは 3 系統が共用する一つの参加単位として扱い、内部の正本は [[cdfd-exec-cycle|実行サイクルの CDFD]] とし、第 3.4 節で対象別の適用、第 5.1・5.3 節で通常の受け渡し、第 5.4 節・第 8.1 節で検証失敗・差し戻しの戻り先を確認する。登録項目の完了照合には result・個票の対応内容・統合差分・検証結果を使い、grade の有無・鮮度を条件にしない。成果物の評価要求がある場合だけ別途 P-08 で評価する。

### 3.1. register 系（P-02）

| 順序 | プロセスグループ・区分 | プロセス領域    | 横断上の役割                                                                                                                                                                                                       | 参照先                                            |
| ---- | ---------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| 1    | register 系            | P-02 登録簿定義 | 全参加者が起票でき、PM が対象と決定を一意に記録する。人間が承認した対応対象を実行へ、epic と決定記録を計画へ渡す。保留は不足情報の補完と人間の承認を待ち、却下は理由を記録して実行せず、再提案には再承認を要する。 | [[cdfd-overview\|概念データフロー図（全体概要）]] |

### 3.2. schedule 系（P-03〜P-04・P-09〜P-10）

| 順序                      | プロセスグループ・区分 | プロセス領域              | 横断上の役割                                                                                                                                    | 参照先                                            |
| ------------------------- | ---------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| 補完時                    | schedule 系            | P-03 成果物カタログ定義   | 別途の成果物評価に必要なカタログの完了条件・根拠参照の不足を補う。                                                                              | [[cdfd-overview\|概念データフロー図（全体概要）]] |
| 計画連携時（1 と 2 の間） | schedule 系            | P-04 スケジュール計画展開 | 対象 epic と決定を受け取り、対応する track のタスク・担当・依存と実行計画を渡す。対応や計画を特定できない場合は補完し、それまで実行を保留する。 | [[cdfd-overview\|概念データフロー図（全体概要）]] |
| 判断事項がある場合        | schedule 系            | P-09 進捗可視化報告       | 完了判断に用いる進捗報告の判断事項を渡し、対象範囲・時点の不足を補う。                                                                          | [[cdfd-overview\|概念データフロー図（全体概要）]] |

### 3.3. 実行サイクル（実行・評価・完了）（P-07〜P-08・P-11）

| 順序 | 参加単位・含む領域                            | 横断上の役割                                                                                                                                                                                                                                                                                                                                                                                                                         | 参照先                                                                                                 |
| ---- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| 2〜3 | 実行サイクル（P-07・P-11。P-08 は別途要求時） | P-07 は着手時に、登録項目の個票から実行計画を作る。その対応内容・result・統合差分・検証結果を P-11 で個票の完了条件と照合し、人間が確定した完了・決定の記録を登録簿へ返す。`review` から `done`・`decided` への遷移は人間が担う。例外として、統合後の自動レビューを使う実行の todo・issue では、レビューが完了可能と判定し、機械的な条件を満たすときだけ runner が `done` へ遷移させる（[[stsd-register-entry\|登録項目の STSD]]）。 | [[cdfd-exec-cycle\|実行サイクル]] 第 3.1〜3.4 節・第 5〜6 章。検証失敗・差し戻しは第 5.4 節・第 8.1 節 |

## 4. データストア

このケースで系統と実行サイクルの間を受け渡す正本だけを、[[cdfd-overview|概念データフロー図（全体概要）]] と同じ名称・区分で示す。実行サイクル内部で使う Kata・稼働構成、実行記録・評価結果の読み書きは [[cdfd-exec-cycle|実行サイクル]] 第 5〜6 章へ委ねる。

### 4.1. マスタ・構成データ

| データストア             | 関連する参加単位                       | 横断上の利用                                                                                                                        |
| ------------------------ | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 成果物カタログ / catalog | P-03・実行サイクル（P-07〜P-08・P-11） | P-03 が不足する完了条件・根拠参照を補い、別途の成果物評価要求がある場合に実行サイクルへ渡す。登録項目の完了条件は個票を正本とする。 |

### 4.2. トランザクションデータ

| データストア      | 関連する参加単位                             | 横断上の利用                                                                                                                                                                                   |
| ----------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 登録簿 / register | P-02・P-04・実行サイクル（P-07〜P-08・P-11） | P-02 が登録項目・承認判断・決定記録と保留・却下の理由を残し、承認済み対象を実行サイクルへ、epic と決定を P-04 へ渡す。実行サイクルから対応内容と人間が確定した完了・決定の記録を受け取る。     |
| Schedule（track） | P-02・P-04・実行サイクル（P-07〜P-08・P-11） | P-04 が生成した track 計画と epic の対応を P-02 と実行サイクルへ渡す。タスク状態は実行記録を正本とする。                                                                                       |
| 実行計画 / plan   | P-04・実行サイクル（P-07〜P-08・P-11）       | 登録項目の実行計画は、実行サイクル（P-07）が着手時に個票から作る。track のタスクの実行計画は、P-04 が対象・手順・完了条件を生成・補完して実行サイクルへ渡す。P-02 に計画生成の責務を置かない。 |
| 進捗報告          | P-09・実行サイクル（P-07〜P-08・P-11）       | P-09 が生成・補完した判断事項がある場合に実行サイクルへ渡す。register 系では生成しない。                                                                                                       |

## 5. 概念データフロー

### 5.1. 起票から完了記録まで

未整理事項の発見または意思決定を受けて起票し、人間が承認した対象を実行サイクルへ渡す。実行サイクルは着手時に個票から実行計画を作って対応し、対応内容と人間が確定した完了・決定の記録を登録簿へ残す。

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
  process_register: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fff3e0"
      stroke: "#ef6c00"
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
  flow_register: {
    style: {
      font-color: "#000000"
      stroke: "#ef6c00"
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

start: "⚡ 未整理事項（タスク・問題・課題・\nメモなど）が発見された" { class: event }
decision: "⚡ 意思決定した" { class: event }
register_def: "📒 P-02 登録簿定義" { class: process_register }
exec_cycle: "⚙️ 実行サイクル（実行・評価・完了）\nP-07 → P-11（P-08 は別途要求時）" { class: process_exec-cycle }
register: "📒 登録簿 / register" { class: store_transaction }
exec_plan: "📋 実行計画 / plan" { class: store_transaction }
finish: "⚡ 完了記録が残った" { class: event }

start -> register_def: "起票内容" { class: event_flow }
decision -> register_def: "決定事項" { class: event_flow }
register_def -> register: "登録項目・承認判断・決定記録" { class: flow_register }
register_def -> register: "保留・却下の理由（対応未開始）" { class: flow_register }
register_def -> exec_cycle: "人間が承認した対応要求" { class: flow_register }
register -> exec_cycle: "登録項目・承認の決定記録" { class: read_flow }
exec_cycle -> exec_plan: "個票から作る登録項目の実行計画（着手時）" { class: flow_exec-cycle }
exec_plan -> exec_cycle: "手順・完了条件" { class: read_flow }
exec_cycle -> register: "対応内容・人間が確定した完了・決定の記録" { class: flow_exec-cycle }
exec_cycle -> finish: "完了記録の確認" { class: flow_exec-cycle }
```

凡例は [[cdfd-overview|概念データフロー図（全体概要）]] の「凡例（本プロダクト共通）」を参照し、通常線は情報・実行要求の流れを表す。物の流れは対象外とし、実行サイクルの内部は役割表の参照先、epic の計画展開と track のタスクの実行計画は 5.2、例外時の戻りは 5.3・5.4 に委ねる。中断した実行を再開する場合は、実行計画を作り直さない。P-02・実行サイクル・登録簿・実行計画を 5.2・5.3 と共有する。

### 5.2. epic から track と実行計画への展開

epic の計画展開が必要な場合は P-04 に決定記録を渡し、生成した track を登録簿系と実行サイクルへ、track のタスクの実行計画を実行サイクルへ渡す。

```d2
shape: sequence_diagram

classes: {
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
  flow_register: {
    style: {
      font-color: "#000000"
      stroke: "#ef6c00"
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

register_def: "📒 P-02 登録簿定義" { class: process_register }
plan: "📅 P-04 スケジュール計画展開" { class: process_schedule }
exec_cycle: "⚙️ 実行サイクル（実行・評価・完了）\nP-07 → P-11（P-08 は別途要求時）" { class: process_exec-cycle }
register: "📒 登録簿 / register" { class: store_transaction }
schedule: "📅 Schedule（track）" { class: store_transaction }
exec_plan: "📋 実行計画 / plan" { class: store_transaction }

register_def -> plan: "epic・決定記録（計画展開時）" { class: flow_register }
register -> plan: "epic・決定記録" { class: read_flow }
plan -> schedule: "track 計画（epic 対応）" { class: flow_schedule }
schedule -> register_def: "track 計画（epic 対応）" { class: read_flow }
plan -> exec_plan: "対象・手順・完了条件" { class: flow_schedule }
schedule -> exec_cycle: "タスク・担当・依存（epic 対応）" { class: read_flow }
exec_plan -> exec_cycle: "対象・手順・完了条件" { class: read_flow }
```

凡例は [[cdfd-overview|概念データフロー図（全体概要）]] を参照し、通常線は情報・実行要求の流れを表す。物の流れ、計画展開と実行サイクルの内部は対象外とする。P-02・実行サイクル・登録簿・実行計画を 5.1 と、P-02・P-04・実行サイクル・登録簿・実行計画を 5.3 と共有し、起票と完了記録は 5.1、計画不足時の戻りは 5.3 に委ねる。

### 5.3. 例外時の戻り：登録内容と計画の補完

特定できない epic・決定、不足する対象情報、保留や却下の理由、未充足事項は P-02 へ、epic・track の不一致や track のタスクの計画不足は P-04 へ返し、補完・再承認した対応対象と実行計画を再提示する。

```d2
shape: sequence_diagram

classes: {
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
  flow_schedule: {
    style: {
      font-color: "#000000"
      stroke: "#1565c0"
    }
  }
  flow_register: {
    style: {
      font-color: "#000000"
      stroke: "#ef6c00"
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
}

register_def: "📒 P-02 登録簿定義" { class: process_register }
plan: "📅 P-04 スケジュール計画展開" { class: process_schedule }
exec_cycle: "⚙️ 実行サイクル（実行・評価・完了）\nP-07 → P-11（P-08 は別途要求時）" { class: process_exec-cycle }
register: "📒 登録簿 / register" { class: store_transaction }
exec_plan: "📋 実行計画 / plan" { class: store_transaction }

plan -> register_def: "特定できない epic・決定" { class: flow_schedule }
register_def -> plan: "補完した epic・決定記録" { class: flow_register }
exec_cycle -> register_def: "不足項目・保留や却下の理由" { class: flow_exec-cycle }
exec_cycle -> register_def: "未充足事項・再計画要求" { class: flow_exec-cycle }
exec_cycle -> plan: "epic・track の不一致・計画の不足" { class: flow_exec-cycle }
register_def -> register: "補完・再承認の決定記録" { class: flow_register }
register_def -> exec_cycle: "修正・再承認済みの対応要求" { class: flow_register }
plan -> exec_plan: "補完した対象・手順・完了条件" { class: flow_schedule }
exec_plan -> exec_cycle: "補完した実行計画" { class: read_flow }
```

凡例は [[cdfd-overview|概念データフロー図（全体概要）]] を参照し、通常線は情報の戻り・補完結果・再提示を表す。P-02・P-04・実行サイクル・登録簿・実行計画を 5.1・5.2 と共有し、保留は情報補完と人間の承認を待ち、却下は理由を記録して実行せず、再提案には再承認を要する。登録項目の実行計画の不足は、元になる個票の不足項目として P-02 へ返す。物の流れと実行サイクル内部の対象変更・記録不一致・不足根拠への対応、再評価・再試行は省略し、役割表の参照先へ委ねる。

### 5.4. 例外時の戻り：別途の評価・判断材料の補完

別途の成果物評価に必要な評価条件・根拠参照は P-03 へ、判断事項の不足は P-09 へ返し、補完した正本を実行サイクルへ再提示する。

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
  store_transaction: {
    shape: cylinder
    style: {
      fill: "#c8e6c9"
      stroke: "#2e7d32"
      font-color: "#000000"
    }
  }
  flow_exec-cycle: {
    style: {
      font-color: "#000000"
      stroke: "#00838f"
    }
  }
  flow_schedule: {
    style: {
      font-color: "#000000"
      stroke: "#1565c0"
    }
  }
  read_flow: {
    style: {
      font-color: "#000000"
      stroke: "#78909c"
    }
  }
}

catalog_def: "📅 P-03 成果物カタログ定義" { class: process_schedule }
report: "📅 P-09 進捗可視化報告" { class: process_schedule }
exec_cycle: "⚙️ 実行サイクル（実行・評価・完了）\nP-07 → P-11（P-08 は別途要求時）" { class: process_exec-cycle }
catalog: "📚 成果物カタログ / catalog" { class: store_master }
progress: "📊 進捗報告" { class: store_transaction }

exec_cycle -> catalog_def: "別途の成果物評価に不足する条件・根拠参照" { class: flow_exec-cycle }
catalog_def -> catalog: "補完した完了条件・根拠参照" { class: flow_schedule }
catalog -> exec_cycle: "完了条件・根拠参照" { class: read_flow }
exec_cycle -> report: "判断事項の不足・報告対象と時点" { class: flow_exec-cycle }
report -> progress: "補完した判断事項" { class: flow_schedule }
progress -> exec_cycle: "判断事項（ある場合）" { class: read_flow }
```

凡例は [[cdfd-overview|概念データフロー図（全体概要）]] を参照し、通常線は情報の戻りと正本を通した再提示を表す。実行サイクルを 5.1〜5.3 と共有し、対象・計画と未充足事項の戻りは 5.3 に委ねる。物の流れ、実行サイクル内部の評価不能・未確定評価への差し戻し、報告生成の内部は省略する。別途の成果物評価が不能な場合の戻り先は [[cdfd-exec-cycle|実行サイクル]] 第 8.1 節を参照する。登録項目の照合は grade を条件にせず、要求の調整と権限・Kata の補完依頼は全体概要の「Orchestrator による PDCA の調整」へ委ねる。
