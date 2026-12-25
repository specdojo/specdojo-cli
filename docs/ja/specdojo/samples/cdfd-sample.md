---
specdojo:
  id: specdojo:cdfd-sample
  type: flow
  status: ready
  rulebook: specdojo:cdfd-rulebook
  based_on:
    - specdojo:cdfd-overview-sample
  supersedes: []
---

# 概念データフロー図（プロセスグループ別）: 仕入

本書は、駄菓子屋きぬや販売管理の「仕入」グループ（[[specdojo:cdfd-overview-sample|概念データフロー図（全体概要）]] の `P-01`〜`P-02`）の概念データフロー図である。product 成果物として作成する場合の ID は `cdfd-purchasing` とする。

## 1. 目的

仕入グループの内部フローと在庫・販売グループへの委譲境界を合意し、後続設計の入力にするための文書である。読み手が本書から、補充依頼から発注、入荷検品、売場補充・返品引渡しまでの起動条件と、発注・受入の主要例外を判断できるようにする。

## 2. 適用範囲

- **対象**: 単一店舗の現行業務（AS-IS）のうち、仕入計画（`P-01`）と入荷検品（`P-02`）を扱う。範囲は、在庫グループから補充依頼を受けてから、発注・入荷検品を経て仕入記録と在庫記録を更新し、受入品を売場棚へ出して販売グループへ引き渡すまでとする。関与者は店主代表・家族利用者代表・仕入先とし、システム境界は商品台帳の参照と仕入記録・在庫記録の更新までとする。
- **対象外**: 在庫数の算出と補充要否の判断は `cdfd-inventory`、店頭販売は `cdfd-sales`、グループ横断の順序は `cdfd-uc-replenishment`、状態名・遷移は `stsd-purchase`・`stsd-product` へ委ねる。画面操作・物理項目・保存方式は扱わない。責任分担の共通原則は [[specdojo:prj-overview-sample|プロジェクト概要]] を参照する。

## 3. プロセス領域

仕入グループは、全体概要で定めた仕入計画（`P-01`）と入荷検品（`P-02`）の二領域を引き継ぐ。領域 ID、名称、業務目的、主な担当、起点イベントは全体概要を正本とし、本章では領域内部のプロセスを定める。

### 3.1. 仕入計画（P-01）

| プロセス ID | プロセス       | 業務目的                                                                                       | 主な担当 | 起動条件                         | 完了条件                                                             | 必須性 |
| ----------- | -------------- | ---------------------------------------------------------------------------------------------- | -------- | -------------------------------- | -------------------------------------------------------------------- | ------ |
| `P-01-01`   | 発注内容確定   | 補充依頼の数量を発注単位に合わせて確定し、仕入先を割り当てて仕入先へ提示できる発注内容にする。 | 店主代表 | 在庫グループから補充依頼を受けた | 仕入先、商品、数量、発注単位が承認対象の発注内容として確定している。 | 必須   |
| `P-01-02`   | 発注記録・送付 | 承認済みの発注内容を記録し、仕入先へ発注する。                                                 | 店主代表 | 店主代表が発注内容を承認した     | 承認済み発注内容を仕入記録へ記録し、仕入先への送付を確認している。   | 必須   |

### 3.2. 入荷検品（P-02）

| プロセス ID | プロセス     | 業務目的                                                                                   | 主な担当                             | 起動条件                           | 完了条件                                                                               | 必須性                                             |
| ----------- | ------------ | ------------------------------------------------------------------------------------------ | ------------------------------------ | ---------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `P-02-01`   | 入荷受入     | 納品と発注内容を対応付け、受入事実を記録して検品対象として受け付ける。                     | 家族利用者代表（管理責任: 店主代表） | 仕入先から商品が納品された         | 納品商品と一意な発注記録を対応付け、受入日時と数量を仕入記録で確認できる。             | 必須                                               |
| `P-02-02`   | 入荷検品     | 納品数量と品質を確認し、受入品と返品対象を判定する。                                       | 家族利用者代表（管理責任: 店主代表） | 納品と発注内容の対応付けが完了した | 全検品対象を受入品または返品対象へ漏れなく分類し、理由を確認している。                 | 必須                                               |
| `P-02-03`   | 仕入記録確定 | 検品結果と仕入内容を記録し、受入品の入荷数量を在庫記録へ反映する。                         | 家族利用者代表（管理責任: 店主代表） | 検品が完了した                     | 仕入記録を読み返して検品結果と一致し、受入品の入荷数量を在庫記録で確認できる。         | 必須                                               |
| `P-02-04`   | 売場補充     | 受入品を売場棚へ出し、確定済みの入荷数量・受入結果とともに販売グループが扱えるようにする。 | 家族利用者代表（管理責任: 店主代表） | 仕入記録確定後に受入品がある       | 全受入品を売場棚へ配置し、仕入記録の入荷数量・受入結果を販売グループへ引き渡している。 | 条件付き（受入品がなければ起動せず返品後に完了）   |
| `P-02-05`   | 返品引渡し   | 受入不可の商品と返品情報を仕入先へ引き渡す。                                               | 店主代表                             | 仕入記録確定後に返品対象がある     | 返品対象商品を仕入先へ引き渡し、返品日と数量を仕入記録で確認できる。                   | 条件付き（該当品がなければ起動せず売場補充へ進む） |

## 4. データストア

全体概要の「データストア」から、仕入グループが読み書きする行だけを同じ名称・区分で示す。各行は概念データフローの同名ノードと対応する。

### 4.1. マスタ・構成データ

| データストア | 読み書き | 本グループでの利用                                 |
| ------------ | -------- | -------------------------------------------------- |
| 商品台帳     | 参照     | 仕入先の割り当てと発注単位での発注内容の記載に使う |

### 4.2. トランザクションデータ

| データストア | 読み書き   | 本グループでの利用                                                                                           |
| ------------ | ---------- | ------------------------------------------------------------------------------------------------------------ |
| 仕入記録     | 参照・更新 | 発注内容を記録し、入荷時の照合、販売へ渡す入荷数量・受入結果と返品対象の検品結果の参照、返品情報の記録に使う |
| 在庫記録     | 更新       | 受入品の入荷数量を反映し、売場補充前の在庫を確定する                                                         |
| 売場棚       | 更新       | 受入品を現物として配置し、販売グループへ引き渡す保管先                                                       |

## 5. 概念データフロー

領域ごとの起点と出力、および `P-01` から `P-02` へ渡す発注内容を追跡しやすくするため、仕入計画と入荷検品の二図に分ける。どちらもプロセス・外部主体・委譲先のグループ・データストアを縦の線にしたシーケンス図とする。

### 5.1. 仕入計画（P-01）

```d2
shape: sequence_diagram

classes: {
  process_purchasing: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fff3e0"
      stroke: "#ef6c00"
      font-color: "#000000"
    }
  }
  process_inventory: {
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
  store_transaction: {
    shape: cylinder
    style: {
      fill: "#c8e6c9"
      stroke: "#2e7d32"
      font-color: "#000000"
    }
  }
  actor: {
    shape: rectangle
    style: {
      fill: "#f5f7fa"
      stroke: "#607d8b"
      font-color: "#000000"
    }
  }
  flow_purchasing: {
    style: {
      stroke: "#ef6c00"
      stroke-width: 2
    }
  }
  flow_inventory: {
    style: {
      stroke: "#7b1fa2"
      stroke-width: 2
    }
  }
  read_flow: {
    style: {
      stroke: "#78909c"
      stroke-width: 1
    }
  }
  event_flow: {
    style: {
      stroke: "#f9a825"
      stroke-width: 2
      stroke-dash: 5
    }
  }
}

inventory_group: "📦 在庫グループ\nP-05〜P-06" { class: process_inventory }
order_determination: "🧮 発注内容確定\nP-01-01（店主代表）" { class: process_purchasing }
order_record_send: "📝 発注記録・送付\nP-01-02（店主代表）" { class: process_purchasing }
product_master: "📐 商品台帳" { class: store_master }
purchase_record: "📒 仕入記録" { class: store_transaction }
supplier: "🏭 仕入先" { class: actor }

inventory_group -> order_determination: "1. 補充依頼" { class: flow_inventory }
inventory_group -> order_determination: "2. ⚡ 在庫グループから補充依頼を受けた" { class: event_flow }
product_master -> order_determination: "3. 仕入先・発注単位" { class: read_flow }
order_determination -> order_record_send: "4. 承認対象の発注内容" { class: flow_purchasing }
order_determination -> order_record_send: "5. ⚡ 店主代表が発注内容を承認した" { class: event_flow }
order_record_send -> purchase_record: "6. 発注内容" { class: flow_purchasing }
order_record_send -> supplier: "7. 発注" { class: flow_purchasing }
```

凡例は全体概要の「凡例（本プロダクト共通）」を参照する。本図は情報の線・データストアから読む線・起点イベントの点線を使い、物の流れを対象外とする。在庫グループは内部を省略した委譲先とし、仕入記録は入荷検品の図と共有する縦の線である。

### 5.2. 入荷検品（P-02）

```d2
shape: sequence_diagram

classes: {
  process_purchasing: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fff3e0"
      stroke: "#ef6c00"
      font-color: "#000000"
    }
  }
  process_sales: {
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
  physical_store: {
    shape: rectangle
    style: {
      border-radius: 20
      fill: "#c8e6c9"
      stroke: "#2e7d32"
      font-color: "#000000"
    }
  }
  actor: {
    shape: rectangle
    style: {
      fill: "#f5f7fa"
      stroke: "#607d8b"
      font-color: "#000000"
    }
  }
  flow_purchasing: {
    style: {
      stroke: "#ef6c00"
      stroke-width: 2
    }
  }
  flow_actor: {
    style: {
      stroke: "#607d8b"
      stroke-width: 2
    }
  }
  read_flow: {
    style: {
      stroke: "#78909c"
      stroke-width: 1
    }
  }
  material_flow: {
    style: {
      stroke: "#6d4c41"
      stroke-width: 4
    }
  }
  event_flow: {
    style: {
      stroke: "#f9a825"
      stroke-width: 2
      stroke-dash: 5
    }
  }
}

supplier: "🏭 仕入先" { class: actor }
receiving: "📥 入荷受入\nP-02-01（家族利用者代表）" { class: process_purchasing }
inspection: "🔍 入荷検品\nP-02-02（家族利用者代表）" { class: process_purchasing }
record_confirmation: "📝 仕入記録確定\nP-02-03（家族利用者代表）" { class: process_purchasing }
shelf_replenishment: "📦 売場補充\nP-02-04（家族利用者代表）" { class: process_purchasing }
return_handover: "↩️ 返品引渡し\nP-02-05（店主代表）" { class: process_purchasing }
purchase_record: "📒 仕入記録" { class: store_transaction }
inventory_record: "📒 在庫記録" { class: store_transaction }
display_shelf: "🏬 売場棚" { class: physical_store }
sales_group: "🛒 販売グループ\nP-03〜P-04" { class: process_sales }

supplier -> receiving: "1. 納品情報" { class: flow_actor }
supplier -> receiving: "2. 納品商品" { class: material_flow }
supplier -> receiving: "3. ⚡ 仕入先から商品が納品された" { class: event_flow }
purchase_record -> receiving: "4. 発注内容" { class: read_flow }
receiving -> inspection: "5. 照合済みの納品" { class: flow_purchasing }
receiving -> purchase_record: "6. 受入日時・数量" { class: flow_purchasing }
receiving -> inspection: "7. 検品対象商品" { class: material_flow }
receiving -> inspection: "8. ⚡ 納品と発注内容の対応付けが完了した" { class: event_flow }
inspection -> record_confirmation: "9. 検品結果" { class: flow_purchasing }
inspection -> record_confirmation: "10. ⚡ 検品が完了した" { class: event_flow }
record_confirmation -> purchase_record: "11. 仕入内容・検品結果" { class: flow_purchasing }
record_confirmation -> inventory_record: "12. 入荷数量" { class: flow_purchasing }
record_confirmation -> shelf_replenishment: "13. 確定結果" { class: flow_purchasing }
record_confirmation -> shelf_replenishment: "14. 受入品あり" { class: flow_purchasing }
record_confirmation -> shelf_replenishment: "15. ⚡ 仕入記録確定後に受入品がある" { class: event_flow }
inspection -> shelf_replenishment: "16. 受入品" { class: material_flow }
purchase_record -> shelf_replenishment: "17. 確定済みの入荷数量・受入結果" { class: read_flow }
shelf_replenishment -> display_shelf: "18. 売場商品" { class: material_flow }
shelf_replenishment -> sales_group: "19. 入荷数量・受入結果" { class: flow_purchasing }
record_confirmation -> return_handover: "20. 返品対象あり" { class: flow_purchasing }
record_confirmation -> return_handover: "21. ⚡ 仕入記録確定後に返品対象がある" { class: event_flow }
inspection -> return_handover: "22. 返品対象商品" { class: material_flow }
purchase_record -> return_handover: "23. 返品対象の検品結果" { class: read_flow }
return_handover -> purchase_record: "24. 返品情報" { class: flow_purchasing }
return_handover -> supplier: "25. 返品連絡" { class: flow_purchasing }
return_handover -> supplier: "26. 返品商品" { class: material_flow }
```

凡例は全体概要の「凡例（本プロダクト共通）」を参照する。情報の線・データストアから読む線・起点イベントの点線に加え、`material_flow` class の太線で商品の流れを描き、販売グループは内部を省略した委譲先とする。分かれる前の番号は 1〜13 で、仕入記録の確定後は、受入品の経路（14〜19）と返品の経路（20〜26）のうち該当するものをすべて完了すると、グループが正常完了する。

## 6. 個別プロセス主要入出力

次の表は、各プロセスが受け取る入力と渡す出力、読み書きするデータストアを、概念データフローの線と同じ名称で示す。

### 6.1. 仕入計画（P-01）

| プロセス ID | プロセス       | 主要入力                   | 主要出力                       | データストア |
| ----------- | -------------- | -------------------------- | ------------------------------ | ------------ |
| `P-01-01`   | 発注内容確定   | 補充依頼、仕入先、発注単位 | 承認対象の発注内容             | 商品台帳     |
| `P-01-02`   | 発注記録・送付 | 承認済みの発注内容         | 仕入先への発注、発注内容の記録 | 仕入記録     |

### 6.2. 入荷検品（P-02）

| プロセス ID | プロセス     | 主要入力                             | 主要出力                                       | データストア       |
| ----------- | ------------ | ------------------------------------ | ---------------------------------------------- | ------------------ |
| `P-02-01`   | 入荷受入     | 納品商品、納品情報、発注内容         | 照合済みの納品、検品対象商品、受入日時・数量   | 仕入記録           |
| `P-02-02`   | 入荷検品     | 検品対象商品、照合済みの納品         | 受入品、検品結果、返品対象商品                 | なし               |
| `P-02-03`   | 仕入記録確定 | 検品結果                             | 仕入内容、入荷数量、仕入記録の確定結果         | 仕入記録、在庫記録 |
| `P-02-04`   | 売場補充     | 受入品、確定済みの入荷数量・受入結果 | 売場商品、販売グループへの入荷数量・受入結果   | 仕入記録、売場棚   |
| `P-02-05`   | 返品引渡し   | 返品対象商品、返品対象の検品結果     | 返品商品、返品連絡、仕入記録に記録した返品情報 | 仕入記録           |

## 7. 状態遷移の参照

本書は次のプロセスを状態変化の契機として示すだけとし、状態名・成立条件・遷移元・遷移先・イベント・遷移条件は STSD を正本とする。

| 対象 | 状態を変えるプロセス                                                                                     | ステータス定義（STSD） |
| ---- | -------------------------------------------------------------------------------------------------------- | ---------------------- |
| 発注 | `P-01-02` 発注記録・送付                                                                                 | `stsd-purchase`        |
| 商品 | `P-02-01` 入荷受入、`P-02-02` 入荷検品、`P-02-03` 仕入記録確定、`P-02-04` 売場補充、`P-02-05` 返品引渡し | `stsd-product`         |

## 8. 主要例外とグループ外への委譲

### 8.1. 主要例外

次の表は、発注・受入で業務を止める例外ごとに、止める範囲と再開の条件を示す。

| 例外 ID   | 対象プロセス | 検出条件                                                                           | 停止範囲                                         | 本グループでの扱い                                                                                                        | 継続・再開条件                                                                                  |
| --------- | ------------ | ---------------------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `E-01-01` | `P-01-02`    | 発注送付後に仕入先から受注不可の回答を受けた                                       | 当該発注の入荷受入と、確定数量の仕入先への再送   | 発注内容を未確定として店主代表へ戻し、在庫グループへ再検討が必要な数量を引き渡す                                          | 店主代表が代替仕入先または数量を承認した後、`P-01-01` から再開する                              |
| `E-02-01` | `P-02-01`    | 納品情報から対応する発注内容を一意に特定できない                                   | 当該商品の入荷検品、記録更新、売場補充、返品     | 商品を検品へ渡さず、納品情報と候補となる発注内容を店主代表へ提示する                                                      | 店主代表が対応する発注を確定した後、`P-02-01` から再開する                                      |
| `E-02-02` | `P-02-03`    | 仕入記録の検品結果との一致、または在庫記録の入荷数量の反映を読み返しで確認できない | 当該商品の未反映の記録更新、売場補充、返品引渡し | 未確定の記録と検品済み商品を分けて保持し、仕入記録と在庫記録の双方を確認できるまで `P-02-03` の更新と読み返しを再試行する | 仕入記録の一致と在庫記録の入荷数量を確認した後、受入品は `P-02-04`、返品対象は `P-02-05` へ進む |

### 8.2. グループ外への委譲

次の表は、本グループが判断しない事項の委譲先と、本グループへ処理が戻る条件を示す。

| 委譲先                  | 委譲する事項                                                       | 引き渡す情報                                                       | 本グループへ戻す条件                                     |
| ----------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ | -------------------------------------------------------- |
| `cdfd-inventory`        | 在庫数の算出、販売可能数と補充基準の比較、補充対象と必要数量の判断 | 在庫記録、発注不可となった商品・数量                               | 新規・修正済み補充依頼が仕入グループへ渡された           |
| `cdfd-sales`            | 売場棚の商品を用いた店頭販売                                       | 売場商品、`P-02-04` が仕入記録から渡す確定済みの入荷数量・受入結果 | 販売グループが入荷数量・受入結果と売場商品の差異を返した |
| `cdfd-uc-replenishment` | 在庫・仕入・販売を横断する順序と引き渡し条件                       | 補充依頼、発注・受入結果、入荷数量・受入結果、売場商品             | グループ間の引き渡し条件を変更する判断が生じた           |
