---
specdojo:
  id: specdojo:kinuya-accounting-cdfd-overview-sample
  type: flow
  status: ready
  rulebook: specdojo:cdfd-overview-rulebook
  based_on:
    - specdojo:kinuya-accounting-prj-fact-ledger-sample
    - specdojo:kinuya-accounting-prj-scope-sample
---

# 概念データフロー図（全体概要）: きぬや会計の橋渡し

きぬや会計の橋渡しは、販売管理の日次の締めの結果を、月ごとにクラウド会計サービスの帳簿へ渡し、一致を確かめる業務を扱う。

## 1. 目的

きぬや会計の橋渡しの全体像として、月次の取り込みを支える四つの領域と、それらが読み書きする勘定科目対応表・取り込み記録などのデータ、販売管理・クラウド会計サービス・後継の税理士との受け渡しの関係を示す。

## 2. 適用範囲

- 対象は、2027 年 1 月分以降の毎月の、月の最終営業日の日次の締めの確定から後継の税理士へ月次の確認資料を知らせるまでと、その前の営業日の暦の用意（2027 年 1 月分だけは移行計画で行う）、取り込みを妨げる勘定科目対応表の不足の直しからなる、きぬやの店主の業務とする。
- 対象外は、一度きりの帳簿の移行（[[specdojo:kinuya-accounting-mip-index-sample|移行計画]]）、販売管理・クラウド会計サービス・後継の税理士の内部の業務、領域内部の手順・分岐・例外時の扱い（橋渡しの CDFD）、取り込み状態の定義と遷移（ステータス定義（Status Definition: STSD）の `stsd-closing-import`）とする。
- 取り込み記録の一覧・検索は、独立した業務フローに含めず、各領域を支える操作として扱う。
- 業務の中で AI Agent は使わない。判断の分担は [[specdojo:kinuya-accounting-prj-overview-sample|プロジェクト概要]] の前提条件に従う。

## 3. プロセス領域

四つのプロセス領域を、一つのプロセスグループ「橋渡し」にまとめる。どの領域も店主が月次の取り込みのために行い、同じ締めと取り込み記録を引き継ぐためである。領域の定義は次の表、受け渡しは「概念データフロー（概要）」の図、内部は橋渡しの CDFD を正本とする。領域 ID は、領域を足したり外したりしても振り直さず、番号の並びに意味を持たせない。

### 3.1. 橋渡し（P-01〜P-02、P-04〜P-05）

<!-- prettier-ignore -->
| 領域 ID | プロセス領域 | 業務目的 | 主な担当 | 起点イベント |
| --- | --- | --- | --- | --- |
| `P-01` | 月次の仕訳ファイルの作成 | 対象月の売上・つけ・仕入・現金過不足と、前の月までの締めに残る直しを、打ち直さず、二重に登録されない取り込み形式の仕訳にそろえる | 店主 | 月の最終営業日の日次の締めが確定した。営業日の無い月は、月の末日に始める。年末は、12 月分の照合結果が残ったときも。営業日の暦の用意（P-01-04）だけは、月が始まった、または休業日が変わったとき |
| `P-02` | 取り込みの照合 | クラウド会計サービスに登録された仕訳がファイルと一致し、照合済みの締めが分かる状態を保つ | 店主 | 月次の仕訳ファイルが確定した |
| `P-04` | 税理士への月次の確認資料 | 後継の税理士が、帳簿を開かずに月ごとの取り込みの結果とつけ残高の一致を確かめ、年末を待たずに差を見つけられる | 店主 | 月次の取り込みを照合した |
| `P-05` | 勘定科目対応表の見直し | 締めの区分のすべてが、後継の税理士の確かめた勘定科目と税区分に対応する状態を保つ | 店主 | 対応の無い区分か科目が見つかった |

## 4. データストア

マスタ・構成データは店主が承認して直す基準情報、トランザクションデータは毎月の取り込みで増える記録である。販売管理の日次の締めの結果とつけ残高、クラウド会計サービスの仕訳帳は外部主体の中にあり、含めない。

### 4.1. マスタ・構成データ

<!-- prettier-ignore -->
| データストア | 主な内容 |
| --- | --- |
| 勘定科目対応表 | 締めの区分（現金売上・つけ売上・つけの入金・仕入・現金過不足）と開始残高の科目ごとの、クラウド会計サービスの勘定科目・補助科目・税区分。後継の税理士の確認日 |
| 営業日の暦 | 月ごとの営業日と休業日（定休日・臨時休業） |

### 4.2. トランザクションデータ

<!-- prettier-ignore -->
| データストア | 主な内容 |
| --- | --- |
| 月次の仕訳ファイル | 対象月の取り込み形式の仕訳と、件数・借方合計・貸方合計。生成元は日次の締めの結果と取り込み記録で、打ち消しの仕訳だけは前に取り込んだファイルから作るため、取り込んだファイルを直さずに残す |
| 取り込み記録 | ファイルごとの照合結果と、締め（締め日と締めの版）ごとの照合済み・二重の登録・未登録の別、仕訳ごとの登録された回数。対象なしで終わった月と、後継の税理士へ伝えた年度外の訂正。_ASSUMPTION_: 締めの状態は、この 3 つの別で見分ける（[[specdojo:kinuya-accounting-prj-fact-ledger-sample\|事実の台帳]] の足りない事実 M-01、`PJR-KA02`） |
| 月次の確認資料 | 対象月の件数・合計、訂正と打ち消しの一覧、年度外の訂正、対象なしの月、つけ残高の照合結果、知らせた日。生成元は取り込み記録とつけ残高の照合 |

## 5. 概念データフロー（概要）

プロセスグループ方式を採用する。グループが一つのため、代表ノード「橋渡し」と、データストア・外部主体との受け渡しを 1 図で示す。

橋渡しと外部主体・データの受け渡し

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
  review_flow: {
    style: {
      stroke: "#ef6c00"
      stroke-width: 2
      stroke-dash: 5
    }
  }
}

sales_mgmt: "🏪 販売管理" { class: actor }
next_advisor: "🧑‍💼 後継の税理士" { class: actor }
calendar: "📅 営業日の暦" { class: store_master }
account_map: "📐 勘定科目対応表" { class: store_master }
bridge: "🔁 橋渡し\nP-01〜P-02、P-04〜P-05" { class: process_bridge }
journal_file: "📄 月次の仕訳ファイル" { class: store_transaction }
import_log: "📒 取り込み記録" { class: store_transaction }
advisor_report: "📄 月次の確認資料" { class: store_transaction }
cloud: "☁️ クラウド会計サービス" { class: actor }

sales_mgmt -> bridge: "対象月までの日次の締めの最新の結果と月末のつけ残高" { class: flow_actor }
calendar -> bridge: "営業日" { class: read_flow }
calendar <- bridge: "営業日と休業日の記入と見直し" { class: review_flow }
account_map -> bridge: "勘定科目の対応" { class: read_flow }
account_map <- bridge: "対応の見直しと確認日" { class: review_flow }
next_advisor -> bridge: "対応の確認結果" { class: flow_actor }
next_advisor <- bridge: "対応の確認の依頼" { class: flow_bridge }
next_advisor <- bridge: "確認資料の知らせ" { class: flow_bridge }
next_advisor <- bridge: "年度外の訂正" { class: flow_bridge }
bridge -> journal_file: "月次の仕訳" { class: flow_bridge }
bridge <- journal_file: "打ち消す元の仕訳" { class: read_flow }
bridge -> import_log: "照合結果、締めごと・仕訳ごとの登録の結果、対象なしの月、伝えた年度外の訂正" { class: flow_bridge }
bridge -> advisor_report: "月次の確認資料" { class: flow_bridge }
bridge -> cloud: "仕訳の取り込みファイル" { class: flow_bridge }
bridge -> cloud: "追加する勘定科目" { class: flow_bridge }
cloud -> bridge: "登録された件数・合計・摘要と売掛金の残高" { class: flow_actor }
```

販売管理の締めの結果は、橋渡しを通ってだけクラウド会計サービスへ入る。前の月までの締めも読むのは、取り込み後の訂正と未登録を見つけるためである。記号は「凡例（本プロダクト共通）」に従い、使用線種は `flow_bridge`・`flow_actor`・`read_flow`・`review_flow` である。物の流れは対象外とし、担当である店主からの入力は省く。

## 6. 詳細 CDFD 一覧

本書は橋渡しと外との境界を、プロセスグループ別 CDFD はグループの中のプロセス・順序・例外を定める。締めと月次の仕訳ファイルの状態は、ステータス定義 `stsd-closing-import`（未作成）を正本とする。

### 6.1. プロセスグループ別 CDFD

橋渡しの内部は、次の 1 件で定める。

<!-- prettier-ignore -->
| プロセスグループ | 含む領域 | プロセスグループ別 CDFD |
| --- | --- | --- |
| 橋渡し | `P-01`〜`P-02`、`P-04`〜`P-05` | [[specdojo:kinuya-accounting-cdfd-bridge-sample\|概念データフロー図（橋渡し）]] |

### 6.2. ユースケース別 CDFD

グループが一つで、グループを横断する業務が無いため置かない。

## 7. 凡例（本プロダクト共通）

記法は D2 とする。図の種類ごとに次の記法ルールに従い、形状と色は両方の図に共通とする。

- 全体概要: [[specdojo:cdfd-d2-rulebook|D2 記法ルール]]。線は実行順や毎回の通過を意味せず、更新の線は更新前の参照を含む。
- プロセスグループ別 CDFD: [[specdojo:cdfd-d2-sequence-rulebook|D2 シーケンス図記法ルール]]。上からの並びと番号が順序を表す。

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
  review_flow: {
    style: {
      stroke: "#ef6c00"
      stroke-width: 2
      stroke-dash: 5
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
master_store: "📐 マスタ・構成データ" { class: store_master }
bridge_node: "🔁 プロセス（橋渡し）" { class: process_bridge }
transaction_store: "📒 トランザクションデータ" { class: store_transaction }

actor_node -> bridge_node: "外部主体の情報" { class: flow_actor }
actor_node -> bridge_node: "1. ⚡ 起点イベント" { class: event_flow }
master_store -> bridge_node: "データストアから読む" { class: read_flow }
master_store <- bridge_node: "基準情報の見直し" { class: review_flow }
bridge_node -> transaction_store: "プロセスの情報" { class: flow_bridge }
```

<!-- prettier-ignore -->
| 概念 | 形状・線 | class と色（塗り / 線） | 使う図 | 絵文字例 |
| --- | --- | --- | --- | --- |
| プロセス（橋渡し） | 角丸四角形 | `process_bridge`、橙（`#fff3e0` / `#ef6c00`） | 両方 | 🔁。個々のプロセスは業務内容が伝わる絵文字 |
| データストア（マスタ・構成データ） | 円柱 | `store_master`、薄い緑（`#e8f5e9` / `#43a047`） | 両方 | 📐、📅 |
| データストア（トランザクションデータ） | 円柱 | `store_transaction`、中間の緑（`#c8e6c9` / `#2e7d32`） | 両方 | 📒、📄 |
| 外部主体 | 四角形 | `actor`、グレー（`#f5f7fa` / `#607d8b`） | 両方 | 🏪、☁️、🧑‍💼 |
| プロセスから出る情報の線 | 太さ 2 の実線 | `flow_bridge`、橙（`#ef6c00`） | 両方 | — |
| 外部主体から出る情報の線 | 太さ 2 の実線 | `flow_actor`、グレー（`#607d8b`） | 両方 | — |
| データストアから読む線 | 太さ 1 の実線 | `read_flow`、薄いグレー（`#78909c`） | 両方 | — |
| 基準情報の見直しの線 | 太さ 2 の点線 | `review_flow`、橙（`#ef6c00`） | 両方 | — |
| 起点イベントの線 | 太さ 2 の点線 | `event_flow`、黄（`#f9a825`） | プロセスグループ別 | ⚡ |

業務のまとまりの囲み・物理保管・物の流れの線は、本プロダクトの図で使わない。

## 8. 未決事項

どちらも、領域の分割と本書の図を変えない。2027 年 1 月分の取り込みの前までに決める。

| 論点                                                                                                                 | 影響                                                                                           |
| -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| _UNDECIDED_: 取り込み状態の定義と遷移。`stsd-closing-import` は未作成である（台帳の足りない事実 M-01、`PJR-KA02`）   | 橋渡しの CDFD の「状態遷移の参照」。作るまで、締めの状態は取り込み記録の照合結果の別で見分ける |
| _UNDECIDED_: 免税事業者の取引に付ける税区分。後継の税理士が移行の準備で決める（台帳の足りない事実 M-06、`PJR-KA03`） | 勘定科目対応表の税区分の値。決まるまで P-01 は仕訳を作れない                                   |
