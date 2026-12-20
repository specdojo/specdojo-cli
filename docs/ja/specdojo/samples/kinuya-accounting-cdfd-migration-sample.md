---
specdojo:
  id: specdojo:kinuya-accounting-cdfd-migration-sample
  type: flow
  status: draft
  rulebook: specdojo:cdfd-rulebook
  based_on:
    - specdojo:kinuya-accounting-cdfd-overview-sample
---

# 概念データフロー図（プロセスグループ別）: 移行

[[specdojo:kinuya-accounting-cdfd-overview-sample|全体概要]] の移行グループ（P-03）を詳細化する。

## 1. 目的

移行グループの内部フロー、勘定科目のそろえから開始残高の確定までの受け渡し、主要例外、橋渡しとの境界を合意し、データ移行設計と業務受入条件の入力にするための文書である。

## 2. 適用範囲

- **対象**: 移行グループ（P-03）の、後継の税理士から勘定科目と税区分の案を受け取ってから、2027 年 1 月 1 日の開始残高が釣り合って確定するまで。2026 年 12 月から 2026 年分の決算の確定までの店主の業務と、販売管理・税理士・クラウド会計サービスとの受け渡しを含む。
- **対象外**: 毎月の仕訳の取り込みと照合（[[specdojo:kinuya-accounting-cdfd-bridge-sample|橋渡し]]）、2026 年分の決算と申告（今の税理士の業務）、移行の項目ごとの対応と変換（[[specdojo:kinuya-accounting-dmd-opening-balance-sample|データ移行設計]]）。共通原則は全体概要に従う。

## 3. プロセス領域

移行グループは全体概要の 1 領域を引き継ぐ。領域 ID、名称、業務目的、主な担当、起点イベントは全体概要、受け渡しは概念データフローを正本とし、本章では領域のプロセスを定める。

### 3.1. 帳簿の移行（P-03）

| プロセス ID | プロセス           | 業務目的                                                                | 主な担当                       | 起動条件                                                                                 | 完了条件                                                                                   | 必須性 |
| ----------- | ------------------ | ----------------------------------------------------------------------- | ------------------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------ |
| `P-03-01`   | 勘定科目のそろえ   | 締めの区分と開始残高の科目を、クラウド会計サービスの科目に対応させる    | 店主（後継の税理士が確かめる） | 後継の税理士から勘定科目と税区分の案を受け取った、または橋渡しから対応の無い区分を受けた | 勘定科目対応表のすべての区分と科目に、勘定科目・税区分と後継の税理士の確認日がある         | 必須   |
| `P-03-02`   | 年末の残高の入力   | 2026 年 12 月 31 日に分かる残高を、開始残高として入れる                 | 店主                           | 2026 年 12 月 31 日の日次の締めが確定した                                                | 現金・普通預金・売掛金・買掛金と仮の元入金が入り、移行の記録に移行元の値と照合結果が残った | 必須   |
| `P-03-03`   | 商品と元入金の確定 | 2026 年分の決算の商品残高を入れ、元入金を確定して開始残高を釣り合わせる | 店主                           | 今の税理士が 2026 年分の決算を確定した                                                   | 商品と元入金が入り、資産の合計が負債と元入金の合計に等しいことが移行の記録に残った         | 必須   |

## 4. データストア

全体概要の「データストア」から、移行グループが読み書きする行だけを同じ名称・区分で示す。各行は概念データフローの同名ノードと対応する。

### 4.1. マスタ・構成データ

| データストア   | 読み書き | 本グループでの利用                               |
| -------------- | -------- | ------------------------------------------------ |
| 勘定科目対応表 | 更新     | P-03-01 が区分・科目と後継の税理士の確認日を残す |

### 4.2. トランザクションデータ

| データストア | 読み書き   | 本グループでの利用                                       |
| ------------ | ---------- | -------------------------------------------------------- |
| 手書きの帳面 | 参照       | 年末の現金・普通預金・買掛金の移行元の値を読む           |
| 移行の記録   | 参照・更新 | P-03-02 が移行元の値と照合結果を残し、P-03-03 が読み足す |

## 5. 概念データフロー

```d2
shape: sequence_diagram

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
  event_flow: {
    style: {
      stroke: "#f9a825"
      stroke-width: 2
      stroke-dash: 5
    }
  }
}

next_advisor: "🧑‍💼 後継の税理士" { class: actor }
bridge: "🔁 橋渡し\nP-01〜P-02、P-04" { class: process_bridge }
sales_mgmt: "🏪 販売管理" { class: actor }
prev_advisor: "🧑‍💼 今の税理士" { class: actor }
account_align: "📐 勘定科目のそろえ\nP-03-01（店主）" { class: process_migration }
yearend_input: "📥 年末の残高の入力\nP-03-02（店主）" { class: process_migration }
equity_fix: "⚖️ 商品と元入金の確定\nP-03-03（店主）" { class: process_migration }
account_map: "📐 勘定科目対応表" { class: store_master }
handwritten_books: "📒 手書きの帳面" { class: store_transaction }
migration_log: "📒 移行の記録" { class: store_transaction }
cloud: "☁️ クラウド会計サービス" { class: actor }

next_advisor -> account_align: "1. 勘定科目と税区分の案" { class: flow_actor }
next_advisor -> account_align: "2. ⚡ 後継の税理士から勘定科目と税区分の案を受け取った" { class: event_flow }
bridge -> account_align: "3. 対応の無い区分" { class: flow_bridge }
bridge -> account_align: "4. ⚡ 橋渡しから対応の無い区分を受けた" { class: event_flow }
account_align -> next_advisor: "5. 対応表の確認の依頼" { class: flow_migration }
next_advisor -> account_align: "6. 確認結果" { class: flow_actor }
account_align -> account_map: "7. 勘定科目の対応と確認日" { class: flow_migration }
account_align -> cloud: "8. 勘定科目・補助科目" { class: flow_migration }
sales_mgmt -> yearend_input: "9. ⚡ 2026 年 12 月 31 日の日次の締めが確定した" { class: event_flow }
sales_mgmt -> yearend_input: "10. 年末の現金有高とつけ残高" { class: flow_actor }
handwritten_books -> yearend_input: "11. 年末の普通預金・買掛金" { class: read_flow }
yearend_input -> cloud: "12. 年末の残高と仮の元入金" { class: flow_migration }
yearend_input -> migration_log: "13. 移行元の値と照合結果" { class: flow_migration }
prev_advisor -> equity_fix: "14. ⚡ 今の税理士が 2026 年分の決算を確定した" { class: event_flow }
prev_advisor -> equity_fix: "15. 2026 年分の決算の商品残高" { class: flow_actor }
migration_log -> equity_fix: "16. 年末の残高の照合結果" { class: read_flow }
equity_fix -> cloud: "17. 商品と元入金" { class: flow_migration }
equity_fix -> migration_log: "18. 開始残高の釣り合いの結果" { class: flow_migration }
```

凡例は全体概要の「凡例（本プロダクト共通）」に従う。使用線種は `flow_migration`・`flow_bridge`・`flow_actor`・`read_flow`・`event_flow` で、本図は物の流れを対象外とする。P-03-01 の起点は 1〜2（案を受けた）と 3〜4（対応の無い区分を受けた）の二つの経路で、どちらも 5〜8 へ続く。P-03-02 と P-03-03 は 2026 年 12 月の P-03-01 の完了の後に、日付の順で起動する。P-03-02 で入れる売掛金（つけ）の開始残高は、橋渡しの P-04-01 のつけ残高の照合の前提になる。橋渡しの内部処理は省く。

## 6. 個別プロセス主要入出力

### 6.1. 帳簿の移行（P-03）

勘定科目をそろえ、開始残高を二段階で確定する。

| プロセス ID | プロセス           | 主要入力                                         | 主要出力                                     | データストア             |
| ----------- | ------------------ | ------------------------------------------------ | -------------------------------------------- | ------------------------ |
| `P-03-01`   | 勘定科目のそろえ   | 勘定科目と税区分の案、対応の無い区分、確認結果   | 勘定科目の対応と確認日、勘定科目・補助科目   | 勘定科目対応表           |
| `P-03-02`   | 年末の残高の入力   | 年末の現金有高とつけ残高、年末の普通預金・買掛金 | 年末の残高と仮の元入金、移行元の値と照合結果 | 手書きの帳面、移行の記録 |
| `P-03-03`   | 商品と元入金の確定 | 2026 年分の決算の商品残高、年末の残高の照合結果  | 商品と元入金、開始残高の釣り合いの結果       | 移行の記録               |

## 7. 状態遷移の参照

移行グループには状態を持つ対象が無い。開始残高は移行の記録に科目ごとの照合結果として残り、仮と確定の区別は元入金の値の確定（P-03-03 の完了条件）で判定するため、STSD を参照しない。

## 8. 主要例外とグループ外への委譲

### 8.1. 主要例外

| 例外 ID   | 対象プロセス | 検出条件                                                | 停止範囲                              | 本グループでの扱い                                                     | 継続・再開条件                               |
| --------- | ------------ | ------------------------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------- |
| `E-03-01` | `P-03-01`    | 2026 年 12 月 31 日までに後継の税理士の確認日が付かない | P-03-02 と、橋渡しの 1 月分の P-01-01 | 開始残高を入れない。店主が後継の税理士に確認を頼み直す                 | 確認日が付いたら P-03-02 を起動する          |
| `E-03-02` | `P-03-02`    | 入力した残高が移行元の値と一致しない                    | P-03-03                               | 照合結果に不一致を残し、店主が入力し直す                               | 全科目が一致したら P-03-03 を待つ            |
| `E-03-03` | `P-03-03`    | 資産の合計が負債と元入金の合計に等しくならない          | 開始残高の確定                        | 元入金を確定しない。店主が移行の記録の科目ごとの値を今の税理士と照らす | 差の原因の科目を直し、等しくなったら確定する |

### 8.2. グループ外への委譲

本グループから他グループへ委ねる事項は無い。橋渡しとは、勘定科目対応表を本グループが更新して橋渡しが読む関係と、橋渡しから対応の無い区分を受ける関係だけであり、どちらも概念データフローに描いた。
