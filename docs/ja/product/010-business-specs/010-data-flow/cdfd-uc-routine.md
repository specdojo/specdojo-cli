---
specdojo:
  id: cdfd-uc-routine
  type: flow
  status: ready
  rulebook: specdojo:cdfd-uc-rulebook
  based_on:
    - cdfd-overview
  supersedes: []
---

# 概念データフロー図（定期処理・自動運転）

[[cdfd-overview|概念データフロー図（全体概要）]] のケース `C-03`「routine 系（定期実行と Job）」について、定期実行と Job の定義から、サイクル到来による Job の実行、評価・完了と結果の記録までの流れと、受け渡す情報を示す。

## 1. 目的

定期的に確認・実行する事項を定期実行と Job の定義に残し、サイクルが来るたびに同じ手順で実行して結果を記録することで、特定の人の記憶や手作業に頼らずに反復作業を続け、前回の結果を次の判断に生かせるようにする。

## 2. 適用範囲

- **対象**: `C-03` の routine 系（`P-05`〜`P-06`）と、3 系統が共用する実行サイクル（`P-07`〜`P-08`・`P-11`）との受け渡しを対象に、定期実行と Job の定義、および「PDCA の各サイクルが到来した」または「人間が即時実行を指示した」から Job の実行、register 系・schedule 系への要求、評価・完了と結果の記録までを扱う。
- **対象外**: 実行サイクルと要求先の内部、定時起動の発行、停止・再開の調整手順、実装詳細。調整は [[cdfd-orchestrator|Orchestrator]] 第 3.1・8.1 節、状態・遷移は [[stsd-routine-run|定期処理の実行結果]]・[[stsd-job-run|job run]]・[[stsd-task-execution|タスク実行]] に委ね、介入時の境界は第 5.4 節に示す。

## 3. プロセス領域

ケース `C-03` は、定義を routine 系の `P-06` → `P-05` の順に整え、サイクル到来または即時実行の指示の後は、段の対象に応じて操作を直接要求するか、Job を実行サイクルへ渡す。評価・完了の適用は実行サイクルの対象別の規則に従う。区分・領域 ID・名称・起点イベントは全体概要を正本とする。実行サイクルは 3 系統が共通して通る領域のまとまりのため、本書では 1 つの参加単位として受け渡しだけを示し、内部の領域間の流れは描かない。実行機会の選択（時期・取りこぼし・busy の判定）と結果に基づく次回判定は routine 系が担い、その内部は [[cdfd-routine|routine 系のプロセスグループ別 CDFD]] に委ねる。

### 3.1. routine 系（P-05〜P-06）

| 順序 | プロセスグループ・区分 | プロセス領域      | PDCA | 横断上の役割                                                                                                                                                                                                                                                                                                       | 参照先                                                |
| ---- | ---------------------- | ----------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| 1    | routine 系             | P-06 ジョブ定義   | Plan | 定型的な処理の入力・手順・実行主体・成功条件を定め、決定論的な処理は runner の直接実行、判断は agent への委譲として、register 系・schedule 系への要求を含めて再利用できる Job にする。                                                                                                                             | [[cdfd-overview\|全体概要]]                           |
| 2    | routine 系             | P-05 定期実行定義 | Plan | 継続的に確認・実行する事項を、周期・条件、段ごとの対象（Job または操作）、取りこぼしの扱いを持つ定義にまとめる。起動ごとに実行機会を判定し、Job は実行サイクルへ、操作は register 系・schedule 系などへ直接要求する。各要求先から受けた結果を集約し、busy を含む結果を次回判定へ反映する。推測で定義を補正しない。 | [[cdfd-routine\|routine 系のプロセスグループ別 CDFD]] |

### 3.2. 実行サイクル（実行・評価・完了）（P-07〜P-08・P-11）

| 順序 | プロセスグループ・区分 | 含む領域               | PDCA              | 横断上の役割                                                                                                                          | 参照先                                                             |
| ---- | ---------------------- | ---------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 3    | 実行サイクル           | `P-07`〜`P-08`・`P-11` | Do・Check・Action | Job の実行要求を受けて job run の結果と理由を返す。Job の成功と委譲先タスクの完成を区別する。評価・レビューの適用は対象ごとに決める。 | [[cdfd-exec-cycle\|実行サイクル]] 第 3.4 節・第 5〜6 章・第 8.1 節 |

## 4. データストア

全体概要から、このケースで参照・更新する正本だけを同じ名称・区分で示す。job run・試行履歴・前回成功情報は「実行記録」に含める。実行サイクルは 1 つの参加単位として示し、その内部だけで参照する正本は含めない。

### 4.1. マスタ・構成データ

| データストア           | 関連する参加単位         | 横断上の利用                                                             |
| ---------------------- | ------------------------ | ------------------------------------------------------------------------ |
| 稼働構成               | P-06・実行サイクル       | 実行主体・権限と実行既定値を参照する。運転中に自動で変更しない。         |
| Kata / kata            | P-06                     | Job の定義の型を参照する。                                               |
| 定期実行定義 / routine | P-05                     | 周期・条件、取りこぼしの扱い、段ごとの対象（Job または操作）を保持する。 |
| ジョブ定義 / job       | P-05・P-06・実行サイクル | 入力・手順・実行主体・成功条件と、同じ論理実行を識別する規則を保持する。 |

### 4.2. トランザクションデータ

| データストア         | 関連する参加単位   | 横断上の利用                                                                                                                                                         |
| -------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 定期実行状態         | P-05               | 試行開始、結果、処理済みの予定時刻、busy の流し直し待ちを参照・更新する。定義とは別の端末ローカル状態である。                                                        |
| 登録簿 / register    | 実行サイクル       | Job が要求する対象登録項目と必要な承認を参照し、登録項目の完了を扱う場合は判断記録を残す。                                                                           |
| Schedule（track）    | 実行サイクル       | Job が要求する対象タスク・担当・依存を参照する。タスクの状態は実行記録を正本とする。                                                                                 |
| 実行計画 / plan      | 実行サイクル       | job run の対象・手順・完了条件を計画として残し、完了判断で照合する。                                                                                                 |
| 実行記録             | P-05・実行サイクル | 実行サイクルは job run・試行結果・evidence・前回成功情報、スキップ・利用制限の理由、完了記録を残す。P-05 は段別の結果を集約して routine の実行履歴・失敗記録を残す。 |
| 成果物 / deliverable | 実行サイクル       | 作成・更新を行う Job が成果物を更新し、評価の対象にする。                                                                                                            |
| 評価結果             | 実行サイクル       | grade・finding・評価不能の理由を残し、完了判断で最新の結果を参照する。                                                                                               |

## 5. 概念データフロー

凡例は [[cdfd-overview|全体概要]] の「凡例（本プロダクト共通）」を参照する。各図は通常線で情報・実行要求の流れを表し、ノードの絵文字は全体概要の図と同じ割り当てにする。

### 5.1. 定期処理と Job の定義

定型的な手順から Job を定義し、その Job を対象に周期・条件を持つ定期実行の定義を残す流れを示す。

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
  process_routine: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#f3e5f5"
      stroke: "#7b1fa2"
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
  flow_routine: {
    style: {
      font-color: "#000000"
      stroke: "#7b1fa2"
    }
  }
}

job_start: "⚡ 定型的に実行する処理の\n手順が定まった" { class: event }
routine_start: "⚡ 定期的に確認・実行する\n事項が判明した" { class: event }
job_def: "⏰ P-06 ジョブ定義" { class: process_routine }
routine_def: "⏰ P-05 定期実行定義" { class: process_routine }
config: "🧩 稼働構成" { class: store_master }
kata: "📐 Kata / kata" { class: store_master }
job: "🧰 ジョブ定義 / job" { class: store_master }
routine: "⏰ 定期実行定義 / routine" { class: store_master }

job_start -> job_def: "起動条件" { class: event_flow }
config -> job_def: "実行主体・権限" { class: read_flow }
kata -> job_def: "定義の型" { class: read_flow }
job_def -> job: "入力・手順・実行主体・成功条件" { class: flow_routine }
job_def -> routine_def: "利用できる Job" { class: flow_routine }
routine_start -> routine_def: "起動条件" { class: event_flow }
job -> routine_def: "対象 Job" { class: read_flow }
routine_def -> routine: "周期・条件・段ごとの対象・取りこぼしの扱い" { class: flow_routine }
```

定義の整備に Orchestrator の定義要求が関わる場合も、その調整は全体概要の図に委ねて省略する。ジョブ定義と定期実行定義は次の図と同じデータストアである。

### 5.2. サイクル到来から job run の計画まで

サイクル到来または人間の即時実行の指示を受けて routine 系が実行機会を判定し、対象 Job と予定時刻を実行サイクルへ渡して job run の実行計画を具体化する流れを示す。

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
  flow_routine: {
    style: {
      font-color: "#000000"
      stroke: "#7b1fa2"
    }
  }
  flow_exec-cycle: {
    style: {
      font-color: "#000000"
      stroke: "#00838f"
    }
  }
}

cycle_start: "⚡ PDCA の各サイクルが\n到来した" { class: event }
immediate_start: "⚡ 人間が即時実行を\n指示した" { class: event }
routine_sys: "⏰ P-05 定期実行定義" { class: process_routine }
exec_cycle: "⚙️ 実行サイクル（実行・評価・完了）\nP-07〜P-08・P-11" { class: process_exec-cycle }
routine: "⏰ 定期実行定義 / routine" { class: store_master }
routine_state: "⏱️ 定期実行状態" { class: store_transaction }
job: "🧰 ジョブ定義 / job" { class: store_master }
config: "🧩 稼働構成" { class: store_master }
exec_log: "🧾 実行記録" { class: store_transaction }
register: "📒 登録簿 / register" { class: store_transaction }
schedule: "📅 Schedule（track）" { class: store_transaction }
exec_plan: "📋 実行計画 / plan" { class: store_transaction }

cycle_start -> routine_sys: "定時の起動" { class: event_flow }
immediate_start -> routine_sys: "即時実行する定義の指定" { class: event_flow }
routine -> routine_sys: "周期・条件・段ごとの対象" { class: read_flow }
routine_state -> routine_sys: "次回判定の状態" { class: read_flow }
routine_sys -> routine_state: "試行開始" { class: flow_routine }
routine_sys -> exec_cycle: "対象 Job・予定時刻・入力・busy 時はスキップする指定" { class: flow_routine }
job -> exec_cycle: "入力・手順・成功条件" { class: read_flow }
config -> exec_cycle: "実行主体・権限" { class: read_flow }
exec_log -> exec_cycle: "既存の job run・前回成功情報" { class: read_flow }
register -> exec_cycle: "対象登録項目・必要な承認" { class: read_flow }
schedule -> exec_cycle: "対象タスク・担当・依存" { class: read_flow }
exec_cycle -> exec_plan: "job run の実行計画" { class: flow_exec-cycle }
```

流れは 2 つの起点のどちらか一方で始まる。定時の起動は外部のスケジューラが発行する。即時実行は定時の起動と同じ流れへ入り、指定した定義を有効・無効と時期によらず 1 回だけ選ぶ。定時の起動で実行機会がない場合は要求せず、時期・取りこぼしの選択規則は [[cdfd-routine|routine 系のプロセスグループ別 CDFD]] に委ねる。routine 系・実行サイクル・実行記録・登録簿は次の図と共有する。

### 5.3. 系統への要求から結果の記録まで

段の対象が操作なら P-05 が直接要求し、Job なら実行サイクルを経由して要求する。両経路の結果を P-05 が集約する。

```d2
shape: sequence_diagram

classes: {
  process_routine: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#f3e5f5"
      stroke: "#7b1fa2"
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
  process_exec-cycle: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#e0f7fa"
      stroke: "#00838f"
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
  flow_exec-cycle: {
    style: {
      font-color: "#000000"
      stroke: "#00838f"
    }
  }
  flow_register: {
    style: {
      font-color: "#000000"
      stroke: "#ef6c00"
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
  flow_routine: {
    style: {
      font-color: "#000000"
      stroke: "#7b1fa2"
    }
  }
}

routine_sys: "⏰ P-05 定期実行定義" { class: process_routine }
routine: "⏰ 定期実行定義 / routine" { class: store_master }
routine_state: "⏱️ 定期実行状態" { class: store_transaction }
exec_cycle: "⚙️ 実行サイクル（実行・評価・完了）\nP-07〜P-08・P-11" { class: process_exec-cycle }
register_sys: "📒 register 系\nP-02" { class: process_register }
schedule_sys: "📅 schedule 系\nP-03〜P-04・P-09〜P-10" { class: process_schedule }
deliverables: "📄 成果物 / deliverable" { class: store_transaction }
grade: "🧪 評価結果" { class: store_transaction }
exec_log: "🧾 実行記録" { class: store_transaction }
register: "📒 登録簿 / register" { class: store_transaction }
run_recorded: "⚡ job run の結果が\n記録された" { class: event }

routine -> routine_sys: "段ごとの対象" { class: read_flow }
routine_sys -> register_sys: "操作の要求（直接）" { class: flow_routine }
register_sys -> routine_sys: "操作の結果" { class: flow_register }
routine_sys -> schedule_sys: "操作の要求（直接）" { class: flow_routine }
schedule_sys -> routine_sys: "操作の結果" { class: flow_schedule }
exec_cycle -> register_sys: "登録項目の実行要求（Job 経由）" { class: flow_exec-cycle }
exec_cycle -> schedule_sys: "タスクの実行・再開・評価要求" { class: flow_exec-cycle }
register_sys -> exec_cycle: "対応結果・利用制限の理由" { class: flow_register }
schedule_sys -> exec_cycle: "タスク結果・利用制限の理由" { class: flow_schedule }
exec_cycle -> deliverables: "作成・更新した成果物" { class: flow_exec-cycle }
exec_cycle -> grade: "grade・finding・評価不能の理由" { class: flow_exec-cycle }
exec_cycle -> register: "登録項目の判断記録" { class: flow_exec-cycle }
exec_cycle -> exec_log: "job run・試行結果・evidence・スキップ理由・完了記録" { class: flow_exec-cycle }
exec_cycle -> run_recorded: "今回の job run の結果・完了可否" { class: flow_exec-cycle }
exec_cycle -> routine_sys: "Job の結果・理由（busy・対象なしを含む）" { class: flow_exec-cycle }
routine_sys -> routine_state: "集約した結果・理由・次回判定の状態" { class: flow_routine }
routine_sys -> exec_log: "routine の実行履歴・失敗記録" { class: flow_routine }
```

register 系・schedule 系は要求先の境界だけを描き、その内部は [[cdfd-uc-register|register 系の CDFD]]・[[cdfd-uc-schedule|schedule 系の CDFD]] に委ねる。評価・完了は要求がある場合だけ実行サイクルの中で行い、内部は [[cdfd-exec-cycle|実行サイクル]] 第 3.4 節・第 5〜6 章・第 8.1 節を参照する。直接操作の段は job run を作らず、操作結果をその段の結果とする。routine 系は返された結果から busy の流し直し待ちを判定する（[[cdfd-routine|routine 系のプロセスグループ別 CDFD]] の `E-05-05`）。

### 5.4. 例外時の戻り

定義の不足は実行サイクルから P-06・P-05 へ返し、補った定義を再び渡す流れを示す。

```d2
shape: sequence_diagram

classes: {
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
  flow_exec-cycle: {
    style: {
      font-color: "#000000"
      stroke: "#00838f"
    }
  }
  flow_routine: {
    style: {
      font-color: "#000000"
      stroke: "#7b1fa2"
    }
  }
}

job_def: "⏰ P-06 ジョブ定義" { class: process_routine }
routine_def: "⏰ P-05 定期実行定義" { class: process_routine }
exec_cycle: "⚙️ 実行サイクル（実行・評価・完了）\nP-07〜P-08・P-11" { class: process_exec-cycle }

exec_cycle -> job_def: "不足した入力・成功条件・権限" { class: flow_exec-cycle }
job_def -> exec_cycle: "補った Job の定義" { class: flow_routine }
exec_cycle -> routine_def: "参照できない対象 Job" { class: flow_exec-cycle }
routine_def -> exec_cycle: "補った対象 Job・予定時刻・入力" { class: flow_routine }
```

定義の不備は推測で補正せず定義の担当へ返す。register 系・schedule 系から返る利用制限の理由は前の図に示し、評価できない範囲や未充足の完了条件による実行サイクル内部の戻り、データストアと内部の再試行、Orchestrator による再開の調整は省略する。

自動運転は定期実行定義の段と Job の入力・手順、稼働構成の対象リポジトリ・agent の権限の範囲で要求する。承認・完成確定は人間が担い（自動レビューを使う登録項目の完了の例外は [[cdfd-overview|全体概要]] の「適用範囲」に従う）、保護対象の変更が必要なら採用せず提案を返す（[[cdfd-exec-cycle|実行サイクル]] の `E-07-03`）。

2026-12-04 の利用者の決定により、以下の無効化と開始済み実行の継続を当面の正式な動作として受け入れる。人間が定義を無効にすると、P-05 は次回の一括判定からその定義を外す。開始済みの起動は定義を読み直さず、各段が結果を返す限り後続の要求を続けるため、無効化だけでは進行中の処理や成果は取り消されない。人間の明示した即時実行は無効の定義も対象とする。中断だけで未完の成果を完成扱いにせず、確定済みの記録は戻さない。残った job run・result・状態・履歴を判断材料とする（[[cdfd-routine|routine 系]] の `E-05-07`・`E-05-08`）。

PM は再開・手直し・停止の判断と次の行動を登録簿または定義に残す（[[bps-routine-register-schedule-cycle|定期起点の PDCA 運転]] の `S-05`）。要求の再発行・記録済みの段からの再開は、原因を直したうえで利用者が承認する（[[cdfd-orchestrator|Orchestrator]] の `E-14-04`）。無効化は即時停止を保証しない。試行の生存や結果が不明な場合、OPS（人間）は [[stsd-routine-run|定期処理の実行結果のステータス定義]] 第 6.1 節で確認し、確認不能なら即時再実行・記録訂正を見合わせ PM に判断を依頼する。未完の成果の採否は実行サイクルの照合と人間の完了確定に従う。

## 6. 方針の決定

復旧・重複起動・判定不能な旧記録は [[stsd-routine-run|定期処理の実行結果のステータス定義]] 第 6 章の決定 `M-01`〜`M-03`、停止期間の補完範囲は [[cdfd-routine|routine 系]] の `E-05-03`・`E-05-10` に従う。状態・履歴の端末ローカル保存も当面の正式な方針とし、端末をまたぐ引き継ぎや欠損を確認できない場合は `M-03` として人の確認へ回す。

復旧の自動化や、無効化時に開始済みの起動の未発行要求を遮断する仕組みが必要になった場合は、別の登録項目で扱う（[[prj-0001:pjr-5g05-routine-recovery-decision|PJR-5G05]]）。
