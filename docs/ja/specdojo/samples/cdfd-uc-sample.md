---
specdojo:
  id: specdojo:cdfd-uc-sample
  type: flow
  status: ready
  rulebook: specdojo:cdfd-uc-rulebook
  based_on:
    - specdojo:cdfd-overview-sample
  supersedes: []
---

# 概念データフロー図（ユースケース別）: 欠品から補充まで

本書は、駄菓子屋きぬやの [[specdojo:cdfd-overview-sample|概念データフロー図（全体概要）]] のケース `C-02`「欠品から補充まで」について、在庫・仕入・販売を通る流れと、受け渡す情報・商品を示す。product 成果物として作成する場合の ID は `cdfd-uc-replenishment` とする。

## 1. 目的

欠品した商品を補充し、売場で販売できるようにするために、在庫の補充判断から仕入を経て販売が商品を引き受けるまでの流れを示す。

## 2. 適用範囲

- **対象**: 単一店舗の `C-02`「欠品から補充まで」について、在庫が補充基準を下回ってから、在庫（`P-05`〜`P-06`）→ 仕入（`P-01`〜`P-02`）→ 販売（`P-03`〜`P-04`）を経て受入品を売場棚へ配置し、販売が商品を扱えるようになるまでを対象とする。
- **対象外**: 各グループの内部（`cdfd-inventory`・`cdfd-purchasing`・`cdfd-sales` へ委ねる）、商品の状態定義・遷移（`stsd-product` へ委ねる）、店主代表・家族利用者代表・システムの責任分担（[[specdojo:cdfd-overview-sample|全体概要]] を参照）、補助操作・画面・保存方式・仕入先との通信は扱わない。

## 3. プロセス領域

ケース `C-02` は在庫、仕入、販売の三グループをこの順に横断する。領域の分割・名称は全体概要、各グループの役割は本章、受け渡しは図を正本とする。各グループはほかのケースも通るため、1 つの代表ノードで描く。

### 3.1. 在庫（P-05〜P-06）

| 順序 | プロセスグループ・区分 | 含む領域       | 横断上の役割                                                                         | 参照先           |
| ---- | ---------------------- | -------------- | ------------------------------------------------------------------------------------ | ---------------- |
| 1    | 在庫                   | `P-05`〜`P-06` | 商品台帳の補充基準で補充対象と数量を判断し、店主代表が承認した補充依頼を仕入へ渡す。 | `cdfd-inventory` |

### 3.2. 仕入（P-01〜P-02）

| 順序 | プロセスグループ・区分 | 含む領域       | 横断上の役割                                                                                                             | 参照先            |
| ---- | ---------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------- |
| 2    | 仕入                   | `P-01`〜`P-02` | 補充依頼の数量を発注単位に合わせて発注・入荷を行い、受入結果と入荷数量を記録し、記録と一致する受入品を売場棚へ配置する。 | `cdfd-purchasing` |

### 3.3. 販売（P-03〜P-04）

| 順序 | プロセスグループ・区分 | 含む領域       | 横断上の役割                                                                               | 参照先       |
| ---- | ---------------------- | -------------- | ------------------------------------------------------------------------------------------ | ------------ |
| 3    | 販売                   | `P-03`〜`P-04` | 売場棚へ配置された受入品を、確定した入荷数量・受入結果と照合し、販売対象として引き受ける。 | `cdfd-sales` |

## 4. データストア

全体概要からこのケースで参照・更新する正本だけを同じ名称・区分で示す。

### 4.1. マスタ・構成データ

| データストア | 関連する参加単位 | 横断上の利用                                                                       |
| ------------ | ---------------- | ---------------------------------------------------------------------------------- |
| 商品台帳     | 在庫、仕入       | 在庫が補充基準を参照して補充対象を特定し、仕入が仕入先・発注単位を参照して発注する |

### 4.2. トランザクションデータ

| データストア | 関連する参加単位 | 横断上の利用                                                             |
| ------------ | ---------------- | ------------------------------------------------------------------------ |
| 在庫記録     | 在庫、仕入       | 在庫が補充判断のため在庫数量を参照し、仕入が販売へ渡す入荷数量を反映する |
| 売場棚       | 仕入、販売       | 受入品を配置し、販売が売場商品を引き受ける（物理保管）                   |

## 5. 概念データフロー

### 5.1. 欠品から売場補充まで

在庫が承認済みの補充依頼を仕入へ渡し、仕入が入荷数量を記録して受入品を売場棚へ配置し、販売が売場商品を引き受ける。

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
  process_inventory: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#f3e5f5"
      stroke: "#7b1fa2"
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
  flow_purchasing: {
    style: {
      stroke: "#ef6c00"
      stroke-width: 2
    }
  }
  flow_sales: {
    style: {
      stroke: "#1565c0"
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

start: "⚡ 在庫が補充基準を\n下回った" { class: event }
inventory: "📦 在庫\nP-05〜P-06" { class: process_inventory }
purchasing: "🚚 仕入\nP-01〜P-02" { class: process_purchasing }
sales: "🛒 販売\nP-03〜P-04" { class: process_sales }
product_master: "📐 商品台帳" { class: store_master }
inventory_record: "📒 在庫記録" { class: store_transaction }
display_shelf: "🏬 売場棚" { class: physical_store }
end: "⚡ 販売が売場商品を\n扱える" { class: event }

start -> inventory: "起動条件" { class: event_flow }
product_master -> inventory: "補充基準" { class: read_flow }
inventory_record -> inventory: "在庫数量" { class: read_flow }
inventory -> purchasing: "補充依頼（商品・数量・承認）" { class: flow_inventory }
product_master -> purchasing: "仕入先・発注単位" { class: read_flow }
purchasing -> inventory_record: "入荷数量" { class: flow_purchasing }
purchasing -> display_shelf: "受入品" { class: material_flow }
purchasing -> sales: "入荷数量・受入結果" { class: flow_purchasing }
display_shelf -> sales: "売場商品" { class: material_flow }
sales -> end: "販売対象の引受結果" { class: flow_sales }
```

凡例は [[specdojo:cdfd-overview-sample|全体概要]] の「凡例（本プロダクト共通）」を参照する。本図は情報の線・データストアから読む線・起点イベントの点線に加え、`material_flow` class の太線で商品の流れを描く。仕入だけが読み書きする仕入記録は `cdfd-purchasing` に委ね、本図では省く。次の図でも、在庫・仕入・販売は同じ代表ノードを使う。

### 5.2. 例外時の戻り

仕入は、補充依頼の不足と、仕入先から受注不可の回答を受けて再検討が必要になった数量を在庫へ返す。販売は、受入結果や売場配置の不一致を仕入へ返す。返された側は、補完・再判断した情報を再提示する。受注不可では、店主代表が代替仕入先または数量を承認した後、在庫が補充依頼を再提示し、仕入が発注内容の確定から再開する。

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
  process_inventory: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#f3e5f5"
      stroke: "#7b1fa2"
      font-color: "#000000"
    }
  }
  flow_purchasing: {
    style: {
      stroke: "#ef6c00"
      stroke-width: 2
    }
  }
  flow_sales: {
    style: {
      stroke: "#1565c0"
      stroke-width: 2
    }
  }
  flow_inventory: {
    style: {
      stroke: "#7b1fa2"
      stroke-width: 2
    }
  }
}

inventory: "📦 在庫\nP-05〜P-06" { class: process_inventory }
purchasing: "🚚 仕入\nP-01〜P-02" { class: process_purchasing }
sales: "🛒 販売\nP-03〜P-04" { class: process_sales }

purchasing -> inventory: "不足項目・商品候補・販売可能数・補充基準" { class: flow_purchasing }
inventory -> purchasing: "修正・再承認済みの補充依頼" { class: flow_inventory }
purchasing -> inventory: "受注不可・再検討が必要な数量" { class: flow_purchasing }
inventory -> purchasing: "代替仕入先または数量を承認した補充依頼" { class: flow_inventory }
sales -> purchasing: "数量の差異・未確定の受入結果・配置状況" { class: flow_sales }
purchasing -> sales: "照合・配置確認済みの入荷数量・受入結果" { class: flow_purchasing }
```

凡例は [[specdojo:cdfd-overview-sample|全体概要]] を参照する。この図は例外時に戻る情報の線だけを描く。データストアと商品の流れは通常の図に示す。
