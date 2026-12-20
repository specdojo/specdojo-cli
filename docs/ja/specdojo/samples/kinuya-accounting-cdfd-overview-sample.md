---
specdojo:
  id: specdojo:kinuya-accounting-cdfd-overview-sample
  type: flow
  status: draft
  rulebook: specdojo:cdfd-overview-rulebook
  based_on:
    - specdojo:kinuya-accounting-prj-scope-sample
---

# 概念データフロー図（全体概要）: きぬや会計の橋渡し

きぬや会計の橋渡しは、販売管理の日次の締めの結果をクラウド会計サービスへ月ごとに渡す業務と、手書きの帳面からの移行を扱う。

## 1. 目的

きぬや会計の橋渡しの全体像として、橋渡しと移行の二つのグループと、それらが読み書きする勘定科目対応表・取り込み記録などのデータ、販売管理・クラウド会計サービス・税理士との受け渡しの関係を示す。

## 2. 適用範囲

- 対象は、2026 年 12 月の移行の準備から、毎月の締めの結果をクラウド会計サービスへ取り込んで照合するまでの、きぬやの店主の業務とする。販売管理・クラウド会計サービス・税理士の業務は外部主体として受け渡しだけを示す。
- 本書が扱うのは、プロセス領域の分割と、領域間・データストア間の受け渡しまでである。各領域の内部（仕訳の作成の順序、照合の分岐、取り込み状態を変える処理と起点イベント、例外時の扱い）は対象外とし、プロセスグループ別 CDFD で詳細化する。状態の定義と遷移はステータス定義（Status Definition: STSD、`specdojo:stsd-rulebook`）を正本とし、詳細 CDFD は参照に留める。
- 取り込み記録や移行の記録の一覧・検索は、独立した業務フローに含めず、各領域を支える操作として扱う。
- 業務の中で AI Agent は使わない。判断の分担は [[specdojo:kinuya-accounting-prj-overview-sample|プロジェクト概要]] の前提条件に従う。

## 3. プロセス領域

業務は 4 のプロセス領域を 2 のプロセスグループにまとめる。領域の定義は本書の表、受け渡しは本書の図、領域内部はプロセスグループ別 CDFD を正本とする。P-04 は変更 CH-01 で足した領域で、取り込み記録を読む点で橋渡しと業務の性質が近いため、橋渡しグループに入れる。

### 3.1. 橋渡し（P-01〜P-02、P-04）

<!-- prettier-ignore -->
| 領域 ID | プロセス領域 | 業務目的 | 主な担当 | 起点イベント |
| --- | --- | --- | --- | --- |
| `P-01` | 月次の仕訳ファイルの作成 | 対象月の締めの結果と訂正を、二重に登録されない取り込み形式の仕訳にそろえる | 店主 | 月の最終営業日の日次の締めが確定した |
| `P-02` | 取り込みの照合 | クラウド会計サービスに登録された仕訳がファイルと一致し、取り込み済みの締めが分かる状態を保つ | 店主 | 月次の仕訳ファイルが確定した |
| `P-04` | 税理士への月次の確認資料 | 後継の税理士が、帳簿を開かずに月ごとの取り込みの結果とつけ残高の一致を確かめられるようにする | 店主 | 月次の取り込みを照合した |

### 3.2. 移行（P-03）

<!-- prettier-ignore -->
| 領域 ID | プロセス領域 | 業務目的 | 主な担当 | 起点イベント |
| --- | --- | --- | --- | --- |
| `P-03` | 帳簿の移行 | 勘定科目と 2027 年 1 月 1 日の開始残高をクラウド会計サービスにそろえ、帳簿を 1 月から途切れずに始める | 店主 | 後継の税理士から勘定科目と税区分の案を受け取った |

## 4. データストア

マスタ・構成データは店主が承認して直す基準情報、トランザクションデータは毎月の取り込みと移行で増える記録である。販売管理の日次の締めの結果は販売管理が正本であり、本書のデータストアに含めず外部主体「販売管理」からの入力として描く。クラウド会計サービスの仕訳帳も同じく外部主体の中にあり、データストアとして扱わない。

### 4.1. マスタ・構成データ

<!-- prettier-ignore -->
| データストア | 主な内容 |
| --- | --- |
| 勘定科目対応表 | 締めの区分（現金売上・つけ売上・つけの入金・現金過不足）と開始残高の科目ごとの、クラウド会計サービスの勘定科目・補助科目・税区分。後継の税理士の確認日 |
| 営業日の暦 | 月ごとの営業日と休業日（定休日・臨時休業） |

### 4.2. トランザクションデータ

<!-- prettier-ignore -->
| データストア | 主な内容 |
| --- | --- |
| 月次の仕訳ファイル | 対象月の取り込み形式の仕訳と、件数・借方合計・貸方合計。生成元は日次の締めの結果と取り込み記録 |
| 取り込み記録 | ファイルごとの照合結果と、照合済みの締め（締め日と締めの版） |
| 手書きの帳面 | 2026 年までの現金出納帳・売上帳・経費帳。移行元として読むだけで、2027 年からは付けない |
| 移行の記録 | 開始残高の科目ごとの移行元の値・入力した値・照合結果 |
| 月次の確認資料 | 対象月の件数・合計、訂正と打ち消しの一覧、つけ残高の照合結果、知らせた日。生成元は取り込み記録とつけ残高の照合 |

## 5. 概念データフロー（概要）

プロセスグループ方式を採用し、橋渡しと移行の二つの代表ノードと、データストア・外部主体の受け渡しを 1 図で示す。業務のまとまりの囲みは使わない。

橋渡しと移行の受け渡し

```d2
direction: down

classes: {
  process_bridge: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fff3e0"
      stroke: "#ef6c00"
      font-color: "#000000"
    }
  }
  process_migration: {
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
  actor: {
    shape: rectangle
    style: {
      fill: "#f5f7fa"
      stroke: "#607d8b"
      font-color: "#000000"
    }
  }
  flow_bridge: {
    style: {
      stroke: "#ef6c00"
      stroke-width: 2
    }
  }
  flow_migration: {
    style: {
      stroke: "#1565c0"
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
}

sales_mgmt: "🏪 販売管理" { class: actor }
next_advisor: "🧑‍💼 後継の税理士" { class: actor }
prev_advisor: "🧑‍💼 今の税理士" { class: actor }
calendar: "📅 営業日の暦" { class: store_master }
account_map: "📐 勘定科目対応表" { class: store_master }
bridge: "🔁 橋渡し\nP-01〜P-02、P-04" { class: process_bridge }
migration: "📦 移行\nP-03" { class: process_migration }
handwritten_books: "📒 手書きの帳面" { class: store_transaction }
journal_file: "📄 月次の仕訳ファイル" { class: store_transaction }
import_log: "📒 取り込み記録" { class: store_transaction }
advisor_report: "📄 月次の確認資料" { class: store_transaction }
migration_log: "📒 移行の記録" { class: store_transaction }
cloud: "☁️ クラウド会計サービス" { class: actor }

sales_mgmt -> bridge: "日次の締めの結果" { class: flow_actor }
calendar -> bridge: "営業日" { class: read_flow }
account_map -> bridge: "勘定科目の対応" { class: read_flow }
bridge -> journal_file: "月次の仕訳" { class: flow_bridge }
bridge -> cloud: "仕訳の取り込みファイル" { class: flow_bridge }
cloud -> bridge: "登録された件数・合計と売掛金の残高" { class: flow_actor }
bridge -> import_log: "照合済みの締め" { class: flow_bridge }
bridge -> advisor_report: "月次の確認資料" { class: flow_bridge }
next_advisor <- bridge: "確認資料の知らせ" { class: flow_bridge }
bridge -> migration: "対応の無い区分" { class: flow_bridge }
next_advisor -> migration: "勘定科目と税区分の案" { class: flow_actor }
next_advisor <- migration: "対応表の確認の依頼" { class: flow_migration }
migration -> account_map: "勘定科目の対応" { class: flow_migration }
sales_mgmt -> migration: "年末の現金有高とつけ残高" { class: flow_actor }
prev_advisor -> migration: "2026 年分の決算の商品残高" { class: flow_actor }
handwritten_books -> migration: "年末の普通預金・買掛金" { class: read_flow }
migration -> cloud: "勘定科目と開始残高" { class: flow_migration }
migration -> migration_log: "開始残高の照合結果" { class: flow_migration }
```

販売管理の締めの結果は橋渡しを通ってだけクラウド会計サービスへ入り、後継の税理士へは橋渡しから月次の確認資料が渡り、移行は勘定科目対応表を通じて橋渡しを支える。凡例は「凡例（本プロダクト共通）」に従う。使用線種は情報の線（`flow_bridge`・`flow_migration`・`flow_actor`）と `read_flow` で、本図は物の流れを対象外とする。対象範囲内の参加者から直接受け取る主要入力の省略は無い。

## 6. 詳細 CDFD 一覧

各グループの内部プロセス・起点イベント・例外・データストアの読み書きは、次のプロセスグループ別 CDFD で定める。状態の定義と遷移は STSD を正本とし、詳細 CDFD は参照に留める。

### 6.1. プロセスグループ別 CDFD

<!-- prettier-ignore -->
| プロセスグループ | 含む領域 | プロセスグループ別 CDFD |
| --- | --- | --- |
| 橋渡し | `P-01`〜`P-02`、`P-04` | [[specdojo:kinuya-accounting-cdfd-bridge-sample\|概念データフロー図（橋渡し）]] |
| 移行 | `P-03` | [[specdojo:kinuya-accounting-cdfd-migration-sample\|概念データフロー図（移行）]] |

### 6.2. ユースケース別 CDFD

橋渡しと移行は、勘定科目対応表と対応の無い区分の受け渡しで関わるだけで、グループを横断する順序と引き渡し条件を持つ業務は無い。このため、ユースケース別 CDFD は置かない。

## 7. 凡例（本プロダクト共通）

本プロダクトの全 CDFD が共通して参照するノード形状・色・絵文字の対応を示す。個々の CDFD は、以下の定義を再掲せず、本章への参照に留める。

図の記法には D2（[[specdojo:cdfd-d2-rulebook|D2 記法ルール]]）を採用する。全体概要は `direction: down` で縦に配置し、プロセスグループ別 CDFD は `sequence_diagram` で描く。色と線は D2 記法ルールの「色と線の決まり」に従い、本章はプロセスグループへの色の割り当てと絵文字を固定する。矢印は情報の受け渡しであり、全体概要では実行順や毎回の通過を意味しない。更新の線は更新前の参照を含む。シーケンス図では上からの並びが順序を表し、プロセスグループ別 CDFD の手順の番号と ⚡ 付きの点線が起点イベントを表す。

外部主体（販売管理・クラウド会計サービス・税理士）は対象範囲外の入力元・出力先なので全体概要の図に置き、起点イベントは領域表に置いて全体概要の図から省く。業務のまとまりの囲みと物理保管は使わないため、凡例の見本から外す。

```d2
direction: down

classes: {
  process_bridge: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fff3e0"
      stroke: "#ef6c00"
      font-color: "#000000"
    }
  }
  process_migration: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#e3f2fd"
      stroke: "#1565c0"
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
  actor: {
    shape: rectangle
    style: {
      fill: "#f5f7fa"
      stroke: "#607d8b"
      font-color: "#000000"
    }
  }
  flow_bridge: {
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
  event_flow: {
    style: {
      stroke: "#f9a825"
      stroke-width: 2
      stroke-dash: 5
    }
  }
}

actor_node: "🧑‍💼 外部主体" { class: actor }
event_node: "⚡ 起点イベント" { class: event }
bridge_node: "🔁 プロセス（橋渡しの色）" { class: process_bridge }
migration_node: "📦 プロセス（移行の色）" { class: process_migration }
master_store: "📐 マスタ・構成データ" { class: store_master }
transaction_store: "📒 トランザクションデータ" { class: store_transaction }

actor_node -> bridge_node: "外部主体の情報" { class: flow_actor }
event_node -> bridge_node: "起点のイベント" { class: event_flow }
bridge_node -> transaction_store: "情報（出たグループの色）" { class: flow_bridge }
master_store -> migration_node: "データストアから読む" { class: read_flow }
```

<!-- prettier-ignore -->
| 概念 | 形状・線 | class と色（塗り / 線） | 絵文字例 |
| --- | --- | --- | --- |
| プロセス（橋渡し） | 角丸四角形（`style.border-radius: 8`） | `process_bridge`、橙（`#fff3e0` / `#ef6c00`） | 🔁、プロセスは業務内容が伝わる絵文字 |
| プロセス（移行） | 角丸四角形（`style.border-radius: 8`） | `process_migration`、青（`#e3f2fd` / `#1565c0`） | 📦、プロセスは業務内容が伝わる絵文字 |
| 起点イベント | 六角形（`shape: hexagon`） | `event`、黄（`#fffde7` / `#f9a825`） | ⚡ |
| データストア（マスタ・構成データ） | 円柱（`shape: cylinder`） | `store_master`、薄い緑（`#e8f5e9` / `#43a047`） | 📐、📅 |
| データストア（トランザクションデータ） | 円柱（`shape: cylinder`） | `store_transaction`、中間の緑（`#c8e6c9` / `#2e7d32`） | 📒、📄 |
| 外部主体 | 四角形（`shape: rectangle`） | `actor`、グレー（`#f5f7fa` / `#607d8b`） | 🏪、☁️、🧑‍💼 |
| 情報の流れ | ラベル付きの線（太さ 2） | 出たグループの `flow_<group>`、外部主体からは `flow_actor`（`#607d8b`） | — |
| データストアから読む線 | ラベル付きの細線（太さ 1） | `read_flow`（`#78909c`） | — |
| 起点イベントの線 | プロセスグループ別で起動するプロセスへの点線（太さ 2）。名前の先頭に番号と ⚡ | `event_flow`（`#f9a825`） | ⚡ |

データストアの色分けは、大分類「データストア」の中の業務上のサブ分類を表す。マスタ・構成データは、他のプロセスから参照される比較的安定した基準情報を指す。トランザクションデータは、業務活動に伴い都度更新される記録を指す。

## 8. 未決事項

| 論点                                                                      | 影響                                                                |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| _UNDECIDED_: 取り込み状態（未取り込み・照合済み・訂正待ち）の STSD の作成 | 橋渡しの CDFD の「状態遷移の参照」の参照先（`stsd-closing-import`） |
