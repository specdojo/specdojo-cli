---
specdojo:
  id: cdfd-exec-cycle
  type: flow
  status: ready
  rulebook: specdojo:cdfd-rulebook
  based_on:
    - cdfd-overview
  supersedes: []
---

# 概念データフロー図（プロセスグループ別）: 実行サイクル（実行・評価・完了）

本書は、[[cdfd-overview|概念データフロー図（全体概要）]] の実行サイクル（実行・評価・完了）グループ（`P-07`〜`P-08`・`P-11`）を詳細化した文書である。

## 1. 目的

register・schedule・routine の 3 系統が共用する実行サイクルについて、タスクの着手から作業完了、評価、人間による完了の確定までの内部フローと、成果の採否と再開位置を変える主要例外、他グループへの委譲境界を合意し、後続のシステム設計と検証の入力にするための文書である。

## 2. 適用範囲

- **対象**: 実行サイクルグループ（`P-07`・`P-08`・`P-11`）の「実行指示された」から人間が完了可否を確定して記録するまで。対象は Schedule task・登録項目・Job のいずれの要求でも同じプロセスで扱い、システム境界は実行計画・成果物・実行記録・評価結果・登録簿の読み書きまでとする。
- **対象外**: 要求を発行する各系統の内部（[[cdfd-register|register 系（プロセスグループ別）]]・[[cdfd-schedule|schedule 系（プロセスグループ別）]]・[[cdfd-routine|routine 系（プロセスグループ別）]]）、稼働構成の変更（[[cdfd-project-config|プロジェクト構成の構築・管理（プロセスグループ別）]]）、運転の調整（[[cdfd-orchestrator|Orchestrator（プロセスグループ別）]]）、系統ごとの横断順序（ユースケース別 CDFD）、状態の定義と遷移（STSD）、コマンド・ファイル形式などの実装詳細。人間と AI Agent の責任分担は全体概要の「適用範囲」に従う。

## 3. プロセス領域

実行サイクルグループは全体概要の 3 領域を引き継ぐ。領域 ID、名称、業務目的、主な担当、起点イベントは全体概要、受け渡しは概念データフローを正本とし、本章では領域ごとのプロセスを定める。

### 3.1. タスク実行（P-07）

| プロセス ID | プロセス           | 業務目的                                                                                             | 主な担当                                                                             | 起動条件                                                                                           | 完了条件                                                                                                                                                                                                                                                                                                        | 必須性 |
| ----------- | ------------------ | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `P-07-01`   | 着手               | 要求された対象を実行計画と担当に結び付け、二重の着手や依存の未充足のまま作業が始まらないようにする。 | PM（自動実行は runner）                                                              | 実行指示された                                                                                     | 対象の実行計画が存在し、先行依存の充足と担当の照合を経た着手が実行記録に記録されている。登録項目では、着手時に個票から実行計画を作っている（中断した実行の再開では作り直さない）。Job では識別規則で同じ実行機会の job run を照合し、なければ生成し、失敗・実行中の job run には試行を追加して再利用している。  | 必須   |
| `P-07-02`   | 作業実施           | 実行計画に従って成果物または対応結果を作り、変更内容と自己検証の結果を残す。                         | 各タスクの owner ロール（人、または AI Agent の executor。直接実行の Job は runner） | 着手が記録された                                                                                   | 成果物または登録項目の対応内容が更新され（Job では更新しない場合を含む）、変更範囲・自己検証または実行したコマンドの終了結果・完了報告が実行記録の evidence にある。                                                                                                                                            | 必須   |
| `P-07-03`   | 実行結果の検証     | 作業者から独立した検証で成果を確かめ、実施内容と判断根拠を result として後から追える形にする。       | PM（自動実行は runner、result の作成は AI Agent の reporter）                        | 作業者が完了を報告した                                                                             | 親の検証結果が evidence に追記され、result が必須項目をすべて満たして記録されている。                                                                                                                                                                                                                           | 必須   |
| `P-07-04`   | 統合・作業完了記録 | 検証済みの成果を統合先へ取り込み、作業の完了を後続タスクの着手条件として記録する。                   | PM（自動実行は runner）                                                              | 実行結果の検証が成功した（レビュー対象の Job は、加えて `P-11-01` の統合可否の記録が統合可である） | 成果が統合先に取り込まれ（統合する変更がなければ不要）、実行記録に作業完了が記録されている。Job では job run の結果（成功・部分成功・処理不要。失敗は「主要例外」に従う）が記録され、ジョブ定義が定める結果（既定は成功・処理不要）のときだけ checkpoint が進んでいる。作業完了は成果物の受入承認を意味しない。 | 必須   |

### 3.2. 成果物評価（P-08）

| プロセス ID | プロセス   | 業務目的                                                                                 | 主な担当                                      | 起動条件                                                             | 完了条件                                                                                                                   | 必須性                                                                      |
| ----------- | ---------- | ---------------------------------------------------------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `P-08-01`   | 成果物評価 | 成果物の品質と完了条件への適合を、作成者から独立して評価時点の内容に結び付けて判定する。 | QE（評価の実行は editor から独立した runner） | 成果物の内容または評価コンテキストの変化に対する評価要求が発行された | 評価時点の内容と結び付いた観点ごとの grade・finding と完了条件ごとの判定、または評価不能の理由が評価結果に記録されている。 | 条件付き（成果物の評価要求がある場合。なければ `P-11-01` の適用条件に従う） |
| `P-08-02`   | Kata 評価  | 成果物の作成に使う Kata 自体の品質を評価し、Kata grade・作成要件の判断材料にする。       | QE（評価の実行は runner）                     | Kata の評価要求が発行された                                          | 対象の Kata について観点ごとの grade・finding が評価結果に記録されている。                                                 | 選択（Kata の評価要求がなければ起動せず、成果物評価だけで正常完了）         |

### 3.3. タスク完了（P-11）

| プロセス ID | プロセス | 業務目的                                                                               | 主な担当                                               | 起動条件                                                                                                                                                                                                                   | 完了条件                                                                                                                                                                                                                                                                                                                               | 必須性                                                                                                          |
| ----------- | -------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `P-11-01`   | 完了照合 | 対象の完了条件を成果または対応結果と照合し、完了を判断できる材料と所見をそろえる。     | PM（照合の実行は review の executor と runner が支援） | 完了要求と照合材料がそろった（Schedule task は最新の grade・finding と実行計画・先行する edit の result・検証結果、登録項目は result・個票の対応内容・統合差分・検証結果、レビュー対象の Job は job run の実行記録・出力） | 照合時点の内容に対する verdict と完了条件の照合結果が実行記録にあり、保留の verdict でない。登録項目と Job は grade の有無・鮮度を起動・判定条件にしない。                                                                                                                                                                             | 条件付き（Schedule task・登録項目・レビュー対象の Job。それ以外の Job は job run の結果を要求元へ返して終える） |
| `P-11-02`   | 完了確定 | 照合結果に基づき完了可否を人間が判断し、完成・完了・差し戻しのいずれかとして記録する。 | PO（人間が判断。記録は PM）                            | 完了照合が保留以外の verdict で記録された（Schedule task の未充足で、後ろに人の確定のタスクが無い場合を除く。`E-11-04`）                                                                                                   | 人間の判断として、成果物の完成（`ready`）、登録項目の完了・決定、または差し戻しのいずれかが記録されている。Schedule task で review の後ろに人の確定のタスクがある場合は、そのタスクの完了（承認）または中断（差し戻し）として実行記録に残っている。AI Agent はこの判断を行わない。登録項目の自動の完了の例外は「対象別の適用」に示す。 | 条件付き（Schedule task・登録項目。Job は `P-11-01` の照合結果に基づく統合可否の記録で終える）                  |

### 3.4. 対象別の適用

3 系統の要求は同じプロセスを通り、対象によって次のように経路が変わる。

| 対象                  | `P-07-02` の作業                                                                                        | `P-07-04` の統合                       | `P-08`・`P-11` の適用                                                                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schedule task         | owner ロールが成果物を作成・更新する                                                                    | 成果物を取り込む                       | 成果物評価、完了照合を経て、人間の完了確定（成果物の `ready`。人の確定のタスクがあれば、その完了も）で終える                                                                      |
| 登録項目              | owner ロールが対応内容と、必要に応じて成果物を更新する                                                  | 変更があれば取り込む                   | 成果物の更新の有無によらず `P-08-01` を経ずに `P-11-01` で対応結果を照合し、人間の完了確定（登録項目の完了・決定）で終える。成果物の評価要求がある場合は別途 `P-08-01` で評価する |
| Job（agent への委譲） | ジョブ定義が指名した agent が作業内容を実施する                                                         | 変更があれば取り込む                   | レビュー対象なら統合前に `P-11-01` で実行記録と出力を照合し、統合可否を記録する。成果物評価は Job の作業として評価要求を発行した場合だけ行う                                      |
| Job（直接実行）       | runner がコマンドを実行し、終了結果を evidence に残す。成果物を更新しなくても成功条件を満たせば正常終了 | 統合する変更がなければ作業完了記録だけ | レビュー対象なら統合前に `P-11-01` で実行記録と出力を照合し、統合可否を記録する。成果物評価は Job の作業として評価要求を発行した場合だけ行う                                      |

人の確定のタスクは、review に直接・間接に依存し、同じ成果物を人間が確定する Schedule task である。その result の確定判断（承認・差し戻し）と、完了・中断の記録の規則は [[stsd-task-execution|ステータス定義（タスク実行）]] の `T-06` の共通条件を正本とする。

登録項目の完了確定には、人間の判断の例外が一つある。統合後のレビューを有効にした run では、runner がレビューの結果に応じて `todo`・`issue` を自動で完了する。状態の遷移は [[stsd-register-entry|ステータス定義（登録項目個票）]] の `T-11`、対象と条件は [[specdojo:exec-operation-guide|exec運用ガイド]] の「register統合後のreviewと自動close」を正本とする。

登録項目の対応結果の記録と、履歴の監査・ID の復旧は本グループ側の流れの一部だが、手順は登録簿の文書（[[bps-register-response|登録簿・対応・調査]]、[[bps-register-resume-audit|登録簿・再開・監査・ID復旧]]）に記す（[[prj-0001:pjr-ae64-business-flow-decisions-1|PJR-AE64]]）。監査と ID の復旧には、本書の個別プロセスを置かない。

Job は実行方式によらず、ジョブ定義がレビューを宣言した場合、または作業場所を分離して実行する場合にレビュー対象となる。

## 4. データストア

全体概要の「データストア」から、実行サイクルグループが読み書きする行だけを同じ名称・区分で示す。各行は概念データフローの同名ノードと対応する。

### 4.1. マスタ・構成データ

| データストア             | 読み書き | 本グループでの利用                                                                                   |
| ------------------------ | -------- | ---------------------------------------------------------------------------------------------------- |
| 稼働構成                 | 参照     | 実行主体の名簿・権限、実行既定値、親の検証の範囲、プロジェクトのレビュー観点を着手・実行・評価に使う |
| Kata / kata              | 参照     | 作業の型、評価 rubric・既定レビュー観点、および Kata 評価の対象本体として使う                        |
| 成果物カタログ / catalog | 参照     | 作業・評価・完了照合の完了条件（`done_criteria`）と根拠参照（`evidence_refs`）を得る                 |
| スケジュール戦略         | 参照     | phase の作業要件と担当の判断基準を着手時の実行計画の確定に使う                                       |
| ジョブ定義 / job         | 参照     | Job の要求を実行するときの手順と成功条件を得る                                                       |

### 4.2. トランザクションデータ

| データストア         | 読み書き   | 本グループでの利用                                                                                                                          |
| -------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 登録簿 / register    | 参照・更新 | 対象の登録項目を読み、着手・審査待ちの状態、対応内容と、確定した登録項目の完了・決定を記録する。Schedule task の完了は記録しない            |
| Schedule（track）    | 参照       | 対象タスクの依存・担当を着手の可否判断に使う。タスクの状態は持たない                                                                        |
| 実行計画 / plan      | 参照・更新 | 作業の手順・対象・完了条件を読む。着手時に、登録項目の要求では個票から作った実行計画を、Job の要求では Job 計画を記録する。完了照合でも読む |
| 実行記録             | 参照・更新 | 着手・中断・作業完了・差し戻しの状態遷移イベント、evidence、result、照合結果を記録し、現在状態を導出する                                    |
| 成果物 / deliverable | 参照・更新 | 作業で作成・更新し、評価の対象として読み、完成（`ready`）を人間の判断で記録する。評価は書き込まない                                         |
| 評価結果             | 参照・更新 | grade・finding・完了条件の判定を記録し、前回の評価と完了照合の入力として読む                                                                |
| 進捗報告             | 参照       | 完了照合で判断事項を読む                                                                                                                    |

## 5. 概念データフロー

領域ごとの起点・出力と、対象に応じて `P-07` の作業完了から `P-08` の評価または `P-11` の完了照合へ渡す情報を、通常の受け渡しを領域ごとの三図に分け、検証失敗・差し戻しを第 5.4 節で示す。

### 5.1. タスク実行（P-07）

```d2
shape: sequence_diagram

classes: {
  actor: {
    shape: rectangle
    style: {
      fill: "#f5f7fa"
      stroke: "#607d8b"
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
  read_flow: {
    style: {
      font-color: "#000000"
      stroke: "#78909c"
      stroke-width: 1
    }
  }
  flow_exec-cycle: {
    style: {
      font-color: "#000000"
      stroke: "#00838f"
      stroke-width: 2
    }
  }
}

requester: "📨 register 系・schedule 系・\nroutine 系・Orchestrator" { class: actor }
start_task: "🚩 着手\nP-07-01（PM）" { class: process_exec-cycle }
do_work: "🛠️ 作業実施\nP-07-02（各タスクの owner ロール）" { class: process_exec-cycle }
verify_result: "🔎 実行結果の検証\nP-07-03（PM）" { class: process_exec-cycle }
integrate: "🔀 統合・作業完了記録\nP-07-04（PM）" { class: process_exec-cycle }
config: "🧩 稼働構成" { class: store_master }
kata: "📐 Kata / kata" { class: store_master }
catalog: "📚 成果物カタログ / catalog" { class: store_master }
strategy: "🧭 スケジュール戦略" { class: store_master }
job: "🧰 ジョブ定義 / job" { class: store_master }
register: "📒 登録簿 / register" { class: store_transaction }
schedule: "📅 Schedule（track）" { class: store_transaction }
exec_plan: "📋 実行計画 / plan" { class: store_transaction }
exec_log: "🧾 実行記録" { class: store_transaction }
deliverables: "📄 成果物 / deliverable" { class: store_transaction }

requester -> start_task: "1. 実行要求" { class: flow_actor }
requester -> start_task: "2. ⚡ 実行指示された" { class: event_flow }
schedule -> start_task: "3. タスク・依存・担当" { class: read_flow }
register -> start_task: "4. 対象の登録項目" { class: read_flow }
job -> start_task: "5. 手順・成功条件" { class: read_flow }
strategy -> start_task: "6. 作業要件・判断基準" { class: read_flow }
config -> start_task: "7. 実行主体・権限" { class: read_flow }
exec_plan -> start_task: "8. 実行計画" { class: read_flow }
start_task -> exec_plan: "9. 登録項目の実行計画・Job 計画" { class: flow_exec-cycle }
exec_log -> start_task: "10. 現在状態・既存の job run" { class: read_flow }
start_task -> exec_log: "11. 着手記録・job run" { class: flow_exec-cycle }
start_task -> register: "12. 対応中の記録" { class: flow_exec-cycle }
start_task -> do_work: "13. 着手済みの対象" { class: flow_exec-cycle }
start_task -> do_work: "14. ⚡ 着手が記録された" { class: event_flow }
exec_plan -> do_work: "15. 手順・完了条件" { class: read_flow }
catalog -> do_work: "16. 完了条件・根拠参照" { class: read_flow }
kata -> do_work: "17. 作業の型" { class: read_flow }
do_work -> deliverables: "18. 成果物" { class: flow_exec-cycle }
do_work -> register: "19. 対応内容" { class: flow_exec-cycle }
do_work -> exec_log: "20. evidence" { class: flow_exec-cycle }
do_work -> verify_result: "21. 完了報告" { class: flow_exec-cycle }
do_work -> verify_result: "22. ⚡ 作業者が完了を報告した" { class: event_flow }
deliverables -> verify_result: "23. 変更内容" { class: read_flow }
exec_log -> verify_result: "24. evidence" { class: read_flow }
config -> verify_result: "25. 検証の範囲" { class: read_flow }
verify_result -> exec_log: "26. 検証結果・result" { class: flow_exec-cycle }
verify_result -> integrate: "27. 検証済みの成果" { class: flow_exec-cycle }
verify_result -> integrate: "28. ⚡ 実行結果の検証が成功した" { class: event_flow }
integrate -> deliverables: "29. 統合済みの成果物" { class: flow_exec-cycle }
integrate -> exec_log: "30. 作業完了記録・checkpoint" { class: flow_exec-cycle }
integrate -> register: "31. 審査待ちの記録" { class: flow_exec-cycle }
integrate -> requester: "32. 対応・実行記録・job run の結果" { class: flow_exec-cycle }
```

凡例は [[cdfd-overview|概念データフロー図（全体概要）]] の「凡例（本プロダクト共通）」を参照し、情報の線・データストアから読む線・起点イベントの点線を使い、物の流れは対象外とする。3〜5 は対象の系統（Schedule task・登録項目・Job）に応じて参照し、8 は作成済みの実行計画がある場合（Schedule task、中断した実行の再開）に読み、9 は登録項目と Job の着手時に記録し、10〜11・30・32 の job run・checkpoint は Job の場合だけ、12・19・31 は登録項目の場合だけ記録する。要求元ノードは 3 系統と Orchestrator の代表ノードをまとめたもので、5.2 と共有する。例外時の中断の流れは「主要例外とグループ外への委譲」に委ねて省略した。

### 5.2. 成果物評価（P-08）

```d2
shape: sequence_diagram

classes: {
  actor: {
    shape: rectangle
    style: {
      fill: "#f5f7fa"
      stroke: "#607d8b"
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
  read_flow: {
    style: {
      font-color: "#000000"
      stroke: "#78909c"
      stroke-width: 1
    }
  }
  flow_exec-cycle: {
    style: {
      font-color: "#000000"
      stroke: "#00838f"
      stroke-width: 2
    }
  }
}

requester: "📨 register 系・schedule 系・\nroutine 系・Orchestrator" { class: actor }
grade_deliverable: "🧪 成果物評価\nP-08-01（QE）" { class: process_exec-cycle }
grade_kata: "📐 Kata 評価\nP-08-02（QE）" { class: process_exec-cycle }
config: "🧩 稼働構成" { class: store_master }
kata: "📐 Kata / kata" { class: store_master }
catalog: "📚 成果物カタログ / catalog" { class: store_master }
deliverables: "📄 成果物 / deliverable" { class: store_transaction }
grade: "🧪 評価結果" { class: store_transaction }

requester -> grade_deliverable: "1. 評価要求" { class: flow_actor }
requester -> grade_deliverable: "2. ⚡ 成果物の内容または評価コンテキストの変化に対する評価要求が発行された" { class: event_flow }
deliverables -> grade_deliverable: "3. 評価時点の内容" { class: read_flow }
catalog -> grade_deliverable: "4. 完了条件" { class: read_flow }
kata -> grade_deliverable: "5. rubric・既定観点" { class: read_flow }
config -> grade_deliverable: "6. プロジェクトの観点" { class: read_flow }
grade -> grade_deliverable: "7. 前回の grade・finding" { class: read_flow }
grade_deliverable -> grade: "8. grade・finding・完了条件の判定" { class: flow_exec-cycle }
requester -> grade_kata: "9. Kata 評価要求" { class: flow_actor }
requester -> grade_kata: "10. ⚡ Kata の評価要求が発行された" { class: event_flow }
kata -> grade_kata: "11. Kata 本体・rubric" { class: read_flow }
grade_kata -> grade: "12. Kata の grade・finding" { class: flow_exec-cycle }
```

凡例は [[cdfd-overview|概念データフロー図（全体概要）]] の「凡例（本プロダクト共通）」を参照し、情報の線・データストアから読む線・起点イベントの点線を使い、物の流れは対象外とする。1〜8 は成果物評価、9〜12 は選択の Kata 評価の経路で、Kata の評価要求がない場合は 8 で正常完了する。要求元ノードは 5.1 と、成果物・評価結果は 5.3 と共有する。

### 5.3. タスク完了（P-11）

```d2
shape: sequence_diagram

classes: {
  actor: {
    shape: rectangle
    style: {
      fill: "#f5f7fa"
      stroke: "#607d8b"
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
      stroke-width: 2
      stroke-dash: 5
    }
  }
  read_flow: {
    style: {
      font-color: "#000000"
      stroke: "#78909c"
      stroke-width: 1
    }
  }
  flow_exec-cycle: {
    style: {
      font-color: "#000000"
      stroke: "#00838f"
      stroke-width: 2
    }
  }
}

requester: "📨 register 系・schedule 系・\nroutine 系・Orchestrator" { class: actor }
review_check: "🔍 完了照合\nP-11-01（PM）" { class: process_exec-cycle }
confirm_completion: "✅ 完了確定\nP-11-02（PO）" { class: process_exec-cycle }
catalog: "📚 成果物カタログ / catalog" { class: store_master }
register: "📒 登録簿 / register" { class: store_transaction }
exec_plan: "📋 実行計画 / plan" { class: store_transaction }
exec_log: "🧾 実行記録" { class: store_transaction }
deliverables: "📄 成果物 / deliverable" { class: store_transaction }
grade: "🧪 評価結果" { class: store_transaction }
report: "📊 進捗報告" { class: store_transaction }

requester -> review_check: "1. ⚡ 完了要求と照合材料がそろった" { class: event_flow }
grade -> review_check: "2. 最新の grade・finding・判定" { class: read_flow }
deliverables -> review_check: "3. 照合時点の内容" { class: read_flow }
catalog -> review_check: "4. 完了条件" { class: read_flow }
report -> review_check: "5. 判断事項" { class: read_flow }
exec_log -> review_check: "6. result・検証結果・統合差分・job run の実行記録" { class: read_flow }
register -> review_check: "7. 完了条件・対応内容" { class: read_flow }
exec_plan -> review_check: "8. 実行計画" { class: read_flow }
review_check -> exec_log: "9. verdict・照合結果" { class: flow_exec-cycle }
review_check -> confirm_completion: "10. 照合済みの対象" { class: flow_exec-cycle }
review_check -> confirm_completion: "11. ⚡ 完了照合が保留以外のverdict で記録された" { class: event_flow }
exec_log -> confirm_completion: "12. 照合結果・実行記録" { class: read_flow }
confirm_completion -> deliverables: "13. 完成の確定" { class: flow_exec-cycle }
confirm_completion -> register: "14. 完了・決定記録" { class: flow_exec-cycle }
confirm_completion -> exec_log: "15. 完了・差し戻し記録" { class: flow_exec-cycle }
confirm_completion -> requester: "16. 完了記録" { class: flow_exec-cycle }
```

凡例は [[cdfd-overview|概念データフロー図（全体概要）]] の「凡例（本プロダクト共通）」を参照し、情報の線・データストアから読む線・起点イベントの点線を使い、物の流れは対象外とする。2・4・5 は Schedule task の照合材料、3 は Schedule task と、更新した成果物がある登録項目・Job の照合材料、6 と 8 はすべての対象の照合材料（6 は、Schedule task では先行する edit の result・検証結果）、7 は登録項目だけの照合材料である。Job は 9 の統合可否の記録を `P-07-04` へ渡し、人間が完了確定する対象は 10〜16 へ進む（13 は成果物、14 は登録項目、差し戻しは 15〜16。15 は、人の確定のタスクの完了・中断と、完了したタスクの差し戻しを含む）。Schedule task の未充足で、後ろに人の確定のタスクが無い場合は 10 へ進まず中断する（`E-11-04`）。成果物・評価結果は 5.2 と、要求元・実行計画・実行記録・登録簿は 5.1 と共有する。

### 5.4. 検証失敗・完了照合の差し戻し

```d2
shape: sequence_diagram

classes: {
  actor: {
    shape: rectangle
    style: {
      fill: "#f5f7fa"
      stroke: "#607d8b"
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
  flow_actor: {
    style: {
      font-color: "#000000"
      stroke: "#607d8b"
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
  read_flow: {
    style: {
      font-color: "#000000"
      stroke: "#78909c"
      stroke-width: 1
    }
  }
}

requester: "📨 要求元・計画の担当" { class: actor }
do_work: "🛠️ 作業実施\nP-07-02" { class: process_exec-cycle }
verify_result: "🔎 実行結果の検証\nP-07-03" { class: process_exec-cycle }
evaluate: "🧪 成果物評価\nP-08-01" { class: process_exec-cycle }
review_check: "✅ 完了照合\nP-11-01" { class: process_exec-cycle }
confirm_completion: "🏁 完了確定\nP-11-02" { class: process_exec-cycle }
exec_log: "🧾 実行記録" { class: store_transaction }

verify_result -> exec_log: "失敗した検証・中断した段" { class: flow_exec-cycle }
verify_result -> do_work: "成果物の不備（E-07-05）" { class: flow_exec-cycle }
do_work -> verify_result: "修正した成果物・evidence" { class: flow_exec-cycle }
verify_result -> review_check: "補完した result・検証結果（登録項目）" { class: flow_exec-cycle }
review_check -> exec_log: "人の確定のタスクが無い未充足による中断（E-11-04）" { class: flow_exec-cycle }
review_check -> confirm_completion: "未充足の照合結果（E-11-04 を除く）" { class: flow_exec-cycle }
confirm_completion -> do_work: "人間が差し戻した未充足事項" { class: flow_exec-cycle }
review_check -> requester: "不足する完了条件・計画・判断事項" { class: flow_exec-cycle }
requester -> review_check: "補完した照合材料" { class: flow_actor }
review_check -> evaluate: "評価不能・陳腐化時の再評価要求（Schedule task）" { class: flow_exec-cycle }
evaluate -> review_check: "現在の成果物の grade・finding" { class: flow_exec-cycle }
```

result の形式だけの失敗は `P-07-03` の reporter から再開する。成果物を修正した場合は親の検証と統合を経て、Schedule task は `P-08` の再評価後、登録項目は grade を条件にせず `P-11` へ再提示する。別途の成果物評価要求は第 3.4 節に従う。差し戻しの可否・再開条件は第 8.1 節、補完を引き受ける各系統は第 8.2 節を参照する。

## 6. 個別プロセス主要入出力

### 6.1. タスク実行（P-07）

| プロセス ID | プロセス           | 主要入力                                                                                                                                                                | 主要出力                                                                                                       | データストア                                                                                                  |
| ----------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `P-07-01`   | 着手               | 実行要求（Job では入力・予定時刻・起動元・busy 時の扱い）、タスク・依存・担当、対象の登録項目、Job の手順・成功条件、作業要件、実行主体・権限、現在状態・既存の job run | 実行計画との対応、登録項目の実行計画、Job 計画、着手記録・job run、登録項目の対応中の記録                      | Schedule（track）、登録簿 / register、ジョブ定義 / job、スケジュール戦略、稼働構成、実行計画 / plan、実行記録 |
| `P-07-02`   | 作業実施           | 手順・完了条件、根拠参照、作業の型、着手済みの対象                                                                                                                      | 成果物、対応内容、evidence（変更範囲・自己検証・完了報告）                                                     | 実行計画 / plan、成果物カタログ / catalog、Kata / kata、成果物 / deliverable、登録簿 / register、実行記録     |
| `P-07-03`   | 実行結果の検証     | 変更内容、evidence、検証の範囲                                                                                                                                          | 親の検証結果、result                                                                                           | 成果物 / deliverable、稼働構成、実行記録                                                                      |
| `P-07-04`   | 統合・作業完了記録 | 検証済みの成果                                                                                                                                                          | 統合済みの成果物、作業完了記録・checkpoint、登録項目の審査待ちの記録、要求元への対応・実行記録・job run の結果 | 成果物 / deliverable、実行記録、登録簿 / register                                                             |

### 6.2. 成果物評価（P-08）

| プロセス ID | プロセス   | 主要入力                                                                              | 主要出力                                       | データストア                                                                    |
| ----------- | ---------- | ------------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------- |
| `P-08-01`   | 成果物評価 | 評価時点の内容、完了条件、rubric・既定観点、プロジェクトの観点、前回の grade・finding | grade・finding・完了条件の判定、評価不能の理由 | 成果物 / deliverable、成果物カタログ / catalog、Kata / kata、稼働構成、評価結果 |
| `P-08-02`   | Kata 評価  | Kata 本体・rubric                                                                     | Kata の grade・finding                         | Kata / kata、評価結果                                                           |

### 6.3. タスク完了（P-11）

| プロセス ID | プロセス | 主要入力                                                                                                                            | 主要出力                                 | データストア                                                                                                     |
| ----------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `P-11-01`   | 完了照合 | 最新の grade・finding・判定、照合時点の内容、完了条件、判断事項、result・検証結果・統合差分・job run の実行記録、対応内容、実行計画 | verdict、完了条件の照合結果              | 評価結果、成果物 / deliverable、成果物カタログ / catalog、進捗報告、実行記録、登録簿 / register、実行計画 / plan |
| `P-11-02`   | 完了確定 | 照合結果、実行記録                                                                                                                  | 完成の確定、完了・決定記録、差し戻し記録 | 実行記録、成果物 / deliverable、登録簿 / register                                                                |

## 7. 状態遷移の参照

| 対象                 | 状態を変えるプロセス                                                                                                                                                | ステータス定義（STSD）                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Schedule task の実行 | `P-07-01`、`P-07-04`、`P-11-02`（人の確定のタスクの完了・中断、完了したタスクの差し戻し）、`E-07-02`〜`E-07-06`・`E-08-01`・`E-11-01`〜`E-11-02`・`E-11-04`（中断） | [[stsd-task-execution\|ステータス定義（タスク実行）]]   |
| 登録項目             | `P-07-01`、`P-07-04`、`P-11-02`、`E-07-02`〜`E-07-06`（待機）                                                                                                       | [[stsd-register-entry\|ステータス定義（登録項目個票）]] |
| 成果物               | `P-11-02`（完成の確定）                                                                                                                                             | [[stsd-deliverable\|ステータス定義（成果物）]]          |
| job run              | `P-07-01`（実行中）、`P-07-04`（成功・部分成功・処理不要）、`E-07-02`〜`E-07-05`（失敗）                                                                            | [[stsd-job-run\|ステータス定義（job run）]]             |

## 8. 主要例外とグループ外への委譲

### 8.1. 主要例外

| 例外 ID   | 対象プロセス         | 検出条件                                                                                                                                                                                                                                                                        | 停止範囲                                         | 本グループでの扱い                                                                                  | 継続・再開条件                                                                                             |
| --------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `E-07-01` | `P-07-01`            | 対象が計画にない、先行依存が未充足、ほかのアクターが着手中・中断中、完了・中止済み、またはタスクと実行者のロールが明示の許可なく一致しない（Job の busy・処理の対象なし・処理済みは `E-07-07`〜`E-07-09`）                                                                      | 着手記録と `P-07-02` 以降                        | 着手を記録せず、拒否の理由を要求元へ返す                                                            | 依存の充足、担当の解放（人間の強制操作を含む）、またはロール不一致の明示の許可の後に実行指示をやり直す     |
| `E-07-02` | `P-07-02`、`P-07-03` | executor または reporter の AI Agent が利用制限に達した                                                                                                                                                                                                                         | 到達した段の後続、親の検証、統合、作業完了記録   | 到達した段と利用制限を実行記録に残して中断する                                                      | 利用制限の解除後、記録済みの段（executor または reporter）から再開する                                     |
| `E-07-03` | `P-07-02`            | 作業が稼働構成など AI Agent に許されない保護対象を変更した、またはリポジトリの状態・設定を変えた                                                                                                                                                                                | 実行結果の検証、result、統合、作業完了記録       | 変更を採用せずに中断し、必要な保護対象の変更は提案として引き継ぐ                                    | 人間が稼働構成管理（`P-12`）で変更を承認・適用するか、許されない変更を除いた後に executor の段から再開する |
| `E-07-04` | `P-07-02`            | 作業者が未完了を報告した、approach の必須項目が欠けた、変更が必要な対象を変更していない、または権限の拒否が出力にある                                                                                                                                                           | `P-07-03` 以降                                   | 作業場所を保ったまま中断し、残作業を引き継ぎとして残す                                              | 残作業を受けて executor の段から再開する                                                                   |
| `E-07-05` | `P-07-03`            | 親の検証が失敗した、または再試行と代わりの reporter でも result の形式検査を満たせない                                                                                                                                                                                          | result の確定、統合、作業完了記録                | 失敗した検証の出力を実行記録に残して中断する                                                        | 成果物の不備は直して executor の段から、result だけの失敗は reporter の段から再開し、親の検証を通す        |
| `E-07-06` | `P-07-04`            | 検証済みの成果を統合先へ取り込めない（競合など）                                                                                                                                                                                                                                | 作業完了記録と、成果物評価・完了照合への引き渡し | 作業完了を記録せずに中断する                                                                        | 人間が競合を解いて統合先の最新を取り込み、親の検証をすべてやり直して成功した後に統合する                   |
| `E-07-07` | `P-07-01`            | Job の要求が busy 時のスキップを指定し、別の実行が進行中のため実行の排他を得られない（busy）。command の段（`task.steps`）を持つ Job は、指定によらず上限の時間まで待ち、本例外に当たらない（[[br-routine-action-routing\|routine action の委譲先と実行制御の判定]] の `R-04`） | 着手記録、job run の生成と `P-07-02` 以降        | 着手も job run も記録せず、busy によるスキップとして要求元へ返す                                    | 要求元が同じ実行機会を流し直す（`cdfd-routine` の `E-05-05`）                                              |
| `E-07-08` | `P-07-01`            | Job の前提条件が処理の対象なしと判定した                                                                                                                                                                                                                                        | job run の生成と `P-07-02` 以降                  | job run を生成せず、処理の対象なしのスキップとして要求元へ返す。job run の処理不要とは区別する      | 次の実行機会で判定する                                                                                     |
| `E-07-09` | `P-07-01`            | 同じ実行機会（識別規則が同じ）の job run が成功・部分成功・処理不要で記録済みである                                                                                                                                                                                             | `P-07-02` 以降                                   | 再実行せず、記録済みの結果を要求元へ返す                                                            | なし。失敗・実行中の job run は `P-07-01` で試行を追加して再利用する                                       |
| `E-08-01` | `P-08-01`、`P-11-01` | Schedule task の完了照合に必要な評価が再試行後も失敗した、または評価結果を読めない                                                                                                                                                                                              | `P-11-01` の照合の確定と `P-11-02`               | 非適合と区別して評価不能の理由を残し、review を中断する                                             | 評価をやり直して成功した後に review をやり直す                                                             |
| `E-11-01` | `P-11-01`            | Schedule task の評価結果が結び付く内容が、照合時点の成果物と一致しない（評価の陳腐化）                                                                                                                                                                                          | `P-11-02`                                        | 保留の verdict として review を中断する                                                             | 成果物評価をやり直して成功した後に review をやり直す                                                       |
| `E-11-02` | `P-11-01`            | 照合の途中で対象の成果物が変更された                                                                                                                                                                                                                                            | `P-11-02`                                        | 保留の verdict として review を中断する                                                             | 現在の内容に対して review をやり直す                                                                       |
| `E-11-03` | `P-11-02`            | 完了したタスクの差し戻しで、実行者が人間でない、または後続タスクが着手中・中断中・完了である                                                                                                                                                                                    | 差し戻し記録                                     | 差し戻しを記録しない                                                                                | 人間が後続タスクを先に差し戻すか着手を解放した後に、人間が差し戻す                                         |
| `E-11-04` | `P-11-01`            | Schedule task の照合結果が未充足（`incomplete`）で、同じ成果物の後ろに人の確定のタスクが無い                                                                                                                                                                                    | review の作業完了記録、`P-11-02`                 | runner が review を中断し、直す点と登録簿への起票の案内を理由に残す。登録簿の項目は自動では作らない | 未充足を直し、review の着手を解放した後に review をやり直す                                                |

Job が `E-07-02`〜`E-07-05` で止まった場合は、runner が job run に失敗と理由を記録して要求元へ返し、checkpoint は進めない。同じ実行機会を再び要求された場合は、`P-07-01` が同じ job run に試行を追加する。

### 8.2. グループ外への委譲

| 委譲先                                                                                                                     | 委譲する事項                                                                                                                | 引き渡す情報                                                                                                                                           | 本グループへ戻す条件                                                    |
| -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| [[cdfd-register\|register 系（プロセスグループ別）]]                                                                       | 登録項目の起票・補完と、対応・完了記録を受けた後の追跡                                                                      | 対応内容、完了・決定記録、補完が必要な不足事項                                                                                                         | 補完済みの登録項目で対応要求が再発行された                              |
| [[cdfd-schedule\|schedule 系（プロセスグループ別）]]                                                                       | 対象タスク・実行計画・完了条件の作成と補完、進捗の可視化                                                                    | 実行記録、grade・finding、補完が必要な不足事項                                                                                                         | 補完済みの実行計画で実行指示または評価要求が再発行された                |
| [[cdfd-routine\|routine 系（プロセスグループ別）]]                                                                         | Job の定義、定期実行の判定、Job の結果の次回判定への反映（job run の生成・再利用・状態・checkpoint は本グループが管理する） | job run の結果（成功・部分成功・失敗・処理不要）と理由、スキップの区別（busy・処理の対象なし）、処理済みの機会の記録済みの結果、補完が必要な定義の不足 | 次の機会、busy で流し直す機会、または補った定義での実行要求が発行された |
| [[cdfd-project-config\|プロジェクト構成の構築・管理（プロセスグループ別）]]                                                | 保護対象（稼働構成）の変更の承認と適用                                                                                      | 保護対象の変更の提案、中断の理由                                                                                                                       | 承認済みの変更が適用され、人間が再開を指示した                          |
| [[cdfd-orchestrator\|Orchestrator（プロセスグループ別）]]                                                                  | 実行・再開・停止の指示と運転の調整                                                                                          | 実行状態、中断の理由、再開位置                                                                                                                         | 人間または runner が実行・再開を指示した                                |
| [[cdfd-uc-register\|register 系の CDFD]]、[[cdfd-uc-schedule\|schedule 系の CDFD]]、[[cdfd-uc-routine\|routine 系の CDFD]] | 系統ごとの横断順序と引き渡し条件（`C-01`〜`C-03`）                                                                          | 本書のプロセス ID・例外 ID と完了記録                                                                                                                  | 各ユースケースが実行サイクルへの要求を発行した                          |

## 9. 未決事項

| 論点                                                                                                                                                                                                                                                                                                                                                                                                            | 影響する領域・プロセス・例外・委譲         | 決定者  | 決定時期                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ------- | ------------------------------ |
| _UNDECIDED_: `P-11-02` の人間の完了判断を、人の確定のタスクの完了・中断で表すと確定するか。現在は、保留以外の verdict（`E-11-04` を除く）で runner が review の作業完了を記録する。review の後ろに人の確定のタスクを置いた schedule では、人間の判断がその完了（承認）・中断（差し戻し）として実行記録に残り、置かない schedule では成果物の `ready` だけで表れる。登録項目の判断は登録項目の完了・決定で表れる | `P-11-01`、`P-11-02`、`E-11-03`、`E-11-04` | PO・ARC | `stsd-task-execution` の確定時 |
