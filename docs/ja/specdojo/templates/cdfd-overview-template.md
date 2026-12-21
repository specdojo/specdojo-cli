---
specdojo:
  id: specdojo:cdfd-overview-template
  type: template
  status: ready
  frontmatter_template:
    specdojo:
      id: cdfd-overview
      type: flow
      status: draft
      rulebook: specdojo:cdfd-overview-rulebook
      based_on: []
      supersedes: []
---

# 概念データフロー図（全体概要）: _TARGET_NAME_

_TODO_: 対象の業務または運用が何を扱うかを一文で定義する。

## 1. 目的

_TARGET_NAME_ の業務または運用の全体像として、_TODO_: プロセス領域のまとまりと、それらが読み書きするデータの関係を 1〜2 文で示す。

## 2. 適用範囲

- 対象は、_TODO_: 開始点、終了点、対象業務、組織またはシステム境界を書く。
- 本書が扱うのは、プロセス領域の分割と、領域間・データストア間の受け渡しまでである。各領域の内部（_TODO_: 操作手順、更新内容、処理の分岐、状態を変える処理と起点イベント、例外時の復旧手順など）は対象外とし、選択した方式の詳細 CDFD で詳細化する。_TODO_: 移行など一度しか行わない作業があれば、任せる文書（`mip-index`、`dmd-_TERM_`）を書く。状態の定義と遷移はステータス定義（Status Definition: STSD、`specdojo:stsd-rulebook`）を正本とし、詳細 CDFD は参照に留める。
- _TODO_: 一覧、検索、状態参照、検証などの補助操作を列挙し、独立した業務フローに含めず各領域を支える操作として扱うことを書く。
- 人間と AI Agent の責任分担は、_TODO_: 対応する方針文書があれば `[[_AUTHORITY_:prj-overview|プロジェクト概要]]` のように参照し、なければ「承認・完了判断は人間が担い、作成・評価は人が担うほか AI Agent へ委譲できる」のように原則を一文で書く。

## 3. プロセス領域

業務は _AREA_COUNT_ のプロセス領域を _GROUP_COUNT_ のプロセスグループまたは区分にまとめる。領域の定義は本書の表、受け渡しは本書の図、領域内部は選択した方式の詳細 CDFD を正本とする。

<!-- 今の方式ではプロセスグループ、系統の関係を描く方式では区分ごとに 3.n の節を繰り返す。8 以下とし、各節は領域表だけにする。PDCA（Plan、Do、Check、Action、全体など）は任意の列として追加できる。領域 ID が連続しない場合の範囲は、rulebook の「ファイル命名・ID規則」に従って書く。 -->

### 3.1. _PROCESS_GROUP_NAME_（_PROCESS_AREA_ID_〜_PROCESS_AREA_ID_）

<!-- prettier-ignore -->
| 領域 ID | プロセス領域 | 業務目的 | 主な担当 | 起点イベント |
| --- | --- | --- | --- | --- |
| `_PROCESS_AREA_ID_` | _PROCESS_AREA_NAME_ | _BUSINESS_PURPOSE_ | _OWNER_ROLE_ | _START_EVENT_ |
| `_PROCESS_AREA_ID_` | _PROCESS_AREA_NAME_ | _BUSINESS_PURPOSE_ | _OWNER_ROLE_ | _START_EVENT_ |

### 3.2. _PROCESS_GROUP_NAME_（_PROCESS_AREA_ID_）

<!-- prettier-ignore -->
| 領域 ID | プロセス領域 | 業務目的 | 主な担当 | 起点イベント |
| --- | --- | --- | --- | --- |
| `_PROCESS_AREA_ID_` | _PROCESS_AREA_NAME_ | _BUSINESS_PURPOSE_ | _OWNER_ROLE_ | _START_EVENT_ |

## 4. データストア

_TODO_: 区分の意味、パスの略記（例: `<project-id>` が指す範囲）、データストアとして扱わないもの（リポジトリ基盤、開発環境の設定など）を各一文で書く。複数のデータストアが保管先を共有・包含する場合は、論理境界と共有相手を書く。物理保管を図に置く場合は、トランザクションデータ表の末尾へ例外として併記し、トランザクションデータには属さないことを書く。

<!-- 「主な保管先」列は条件付き。実装が先にある場合は必須、設計中で候補がある場合は置いて未確定セルを _UNDECIDED_ にし、概念段階では列ごと削除する。保管先を共有・包含する行は、セルに論理境界と共有相手を注記する（例: 「〇〇ノートの△△欄（□□と媒体を共有）」）。 -->

### 4.1. マスタ・構成データ

<!-- prettier-ignore -->
| データストア | 主な内容 | 主な保管先 |
| --- | --- | --- |
| _DATA_STORE_NAME_ | _TODO_: 保持する情報の種別 | _TODO_: 複数ある場合は `、<br>` で区切る |
| _DATA_STORE_NAME_ | _TODO_ | _TODO_ |

### 4.2. トランザクションデータ

<!-- prettier-ignore -->
| データストア | 主な内容 | 主な保管先 |
| --- | --- | --- |
| _DATA_STORE_NAME_ | _TODO_: 生成物なら生成元、退避先なら退避対象も書く | _TODO_ |
| _DATA_STORE_NAME_ | _TODO_ | _TODO_ |
| _PHYSICAL_STORE_NAME_ | _TODO_: 保管する現物 | _TODO_: 所在（物理保管） |

<!-- 最後の行は物理保管の例外の併記であり、図に物理保管を置く場合だけ残す。置かない場合は行ごと削除する。図の物理保管ノードと一対一に対応させる。「主な保管先」列を省略する場合は「主な内容」に「（物理保管）」と注記する。 -->

## 5. 概念データフロー（概要）

_TODO_: 採用する構成方式（今の方式、または系統の関係を描く方式）と、この章で示す関係を 1〜2 文で書く。

<!-- 以下は今の方式の 1 図の雛形で、D2 の例。「凡例（本プロダクト共通）」で D2 を宣言しない場合は、specdojo:cdfd-mermaid-rulebook に従う Mermaid の図へ置き換える。16 ノードを超える場合はデータストアの区分または使い方の流れで節に分ける。系統の関係を描く方式では区分を代表ノードにし、データの種類で分けた図の間で位置をそろえ、受け渡しの線のない区分は省く。各区分はいずれかの図に必ず出す。調整役（Orchestrator）はデータの図に置かず、必要なら指示の図を別に置く。調整役は直接読み書きするストアだけにつなぎ、CLI 経由の読み書きはデータの図の該当区分から描く。区分間の実行要求は名詞のラベルで描いてよい。全図で名称を統一し、同じストアの再掲を認める。 -->

<!-- 複数図の場合は、例えば「5.1. PDCA のプロセスとデータの関係」「5.2. プロセスを実行する設定・構成情報の流れ」「5.3. Orchestrator による PDCA の調整」のように業務の言葉で題を付け、各節に図と読み取れることを 1 文で置く。 -->

<!-- 二つ以上の代表ノードを、主に読み書きするデータストア・物理保管とともに業務のまとまりのコンテナ（area class）で囲む場合は、章冒頭でまとまりの名前と、含むグループ・データストアを示す。囲まない場合は以下の例からコンテナと area class を外す。一つのグループは一つのまとまりにだけ入れ、どのまとまりにも入らないグループと外部主体、まとまりを問わず多くのグループが使う基準情報はコンテナの外に置く。配置制御用の線はまとまりをまたいで引かない。更新の線は `プロセス -> データストア` と書き、`a <- b` は上にあるノードへ戻る線だけに使う。 -->

_TODO_: 図の題を業務の言葉で書く。

```d2
direction: down

classes: {
  area: {
    style: {
      fill: "#fafafa"
      stroke: "#9e9e9e"
      font-color: "#000000"
    }
  }
  process_GROUP: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fff3e0"
      stroke: "#ef6c00"
      font-color: "#000000"
    }
  }
  process_NEXT_GROUP: {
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
  flow_GROUP: {
    style: {
      stroke: "#ef6c00"
      stroke-width: 2
    }
  }
  flow_NEXT_GROUP: {
    style: {
      stroke: "#1565c0"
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

master_store: "_DATA_STORE_NAME_" {
  class: store_master
}
business_area: "_BUSINESS_AREA_NAME_" {
  class: area
  process_group: "_PROCESS_GROUP_NAME_\n_PROCESS_AREA_ID_〜_PROCESS_AREA_ID_" {
    class: process_GROUP
  }
  next_process_group: "_PROCESS_GROUP_NAME_\n_PROCESS_AREA_ID_〜_PROCESS_AREA_ID_" {
    class: process_NEXT_GROUP
  }
  transaction_store: "_DATA_STORE_NAME_" {
    class: store_transaction
  }
}

master_store -> business_area.process_group: "_INPUT_LABEL_" { class: read_flow }
business_area.process_group -> business_area.next_process_group: "_HANDOFF_LABEL_" { class: flow_GROUP }
business_area.next_process_group -> business_area.transaction_store: "_OUTPUT_LABEL_" { class: flow_NEXT_GROUP }
```

_TODO_: この図から読み取れる業務上の関係を 1 文で書く。作図の約束は凡例にまとめ、図の中に凡例を置かない。共通凡例の参照、使用線種、囲みの種類（囲む場合）、共有ノードを図の直後の注記へ書く。対象範囲内の参加者から直接受け取る主要入力を図から省いた場合は、省いた入力を図の直後に列挙する。

## 6. 詳細 CDFD 一覧

_TODO_: 採用した方式の詳細化先を簡潔に示す。状態の定義と遷移は STSD を正本とし、詳細 CDFD は参照に留める。

<!-- 今の方式では、以下の 2 表を使う。プロセスグループ別 CDFD はグループ内部のプロセス・起点イベント・例外・復旧・ストアの読み書きを定め、ユースケース別 CDFD は複数グループ間の順序と引き渡し条件だけを定める。系統の関係を描く方式では、6.1 の表を省略するか移行期・非推奨の記録とし、6.2 の表を各系統の流れを領域単位で詳細化する一覧に置き換える。列はケース ID、ユースケース（系統名）、業務目的、対象系統・領域、ユースケース別 CDFD とする。グループが一つの場合は、rulebook の「位置づけと用語定義」「詳細 CDFD 一覧」に従って 6.1 の ID の欄と 6.2 を書く。 -->

### 6.1. プロセスグループ別 CDFD

<!-- prettier-ignore -->
| プロセスグループ | 含む領域 | プロセスグループ別 CDFD |
| --- | --- | --- |
| _PROCESS_GROUP_NAME_ | `_PROCESS_AREA_ID_`〜`_PROCESS_AREA_ID_` | `cdfd-_GROUP_` |
| _PROCESS_GROUP_NAME_ | `_PROCESS_AREA_ID_` | `cdfd-_GROUP_` |

### 6.2. ユースケース別 CDFD

_TODO_: 今の方式では、複数グループを横断する順序と引き渡し条件を扱う旨を書く。系統の関係を描く方式では、各系統の入口・引き渡し・終了のイベントとストアの読み書きを領域単位で定める旨を書く。

<!-- prettier-ignore -->
| ケース ID | ユースケース | 業務目的 | 横断するプロセスグループ | ユースケース別 CDFD |
| --- | --- | --- | --- | --- |
| `_USE_CASE_ID_` | _USE_CASE_NAME_ | _TODO_ | _PROCESS_GROUP_NAME_ → _PROCESS_GROUP_NAME_ | `cdfd-uc-_TOPIC_` |

## 7. 凡例（本プロダクト共通）

<!-- 置く条件は rulebook の「凡例（本プロダクト共通）」に従う。条件に当たらない場合は章ごと削除し、以降の章番号を詰める。_NOTATION_ と _NOTATION_RULEBOOK_ID_ には、Mermaid（specdojo:cdfd-mermaid-rulebook）または D2（specdojo:cdfd-d2-rulebook）を入れる。図と表は D2 の例であり、Mermaid を宣言する場合は Mermaid 記法ルールに従って置き換える。 -->

本プロダクトの全 CDFD が共通して参照するノード形状・色・絵文字の対応を示す。個々の CDFD は、以下の定義を再掲せず、本章への参照に留める。

図の記法には _NOTATION_（`_NOTATION_RULEBOOK_ID_`）を採用する。全体概要は縦に配置し、プロセスグループ別 CDFD とユースケース別 CDFD はシーケンス図で描く。色と線は採用した記法ルールに従い、本章はプロセスグループへの色の割り当てと絵文字を固定する。矢印は情報または実行要求の受け渡しであり、全体概要では実行順や毎回の通過を意味しない。更新の線は更新前の参照を含む。配置制御用の非表示の線は受け渡しを表さない。業務のまとまりの囲みの見た目、データストアの置き場所、シーケンス図の上からの並びが順序を表すこと、プロセスグループ別 CDFD の手順の番号と ⚡ 付きの点線が起点イベントを表すことを、次の見本と表で定める。

_TODO_: 外部主体と起点イベントを全体概要の図に置くか省くか、およびその理由を書く。複数の代表ノードは上から下へ読める順に並べ、D2 では戻りの線を `<-` で書く。並びを固定する非表示の線を使う場合は、直前に「配置制御用（受け渡しではない）」とコメントする。

<!-- 囲みの見本は、図の中の囲みと同じ area class を付けたノードにし、表示ラベルを「業務のまとまり」にする。凡例の図の幅は文書サイトの表示幅（およそ 700 px）に収める。囲みを使わない場合は area class と見本を外す。process_GROUP・process_NEXT_GROUP・flow_GROUP の GROUP は、凡例の見本に使うグループのスラッグに置き換え、見直しの線は見直しを出すグループの色にする。 -->

```d2
direction: down

classes: {
  area: {
    style: {
      fill: "#fafafa"
      stroke: "#9e9e9e"
      font-color: "#000000"
    }
  }
  process_GROUP: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fff3e0"
      stroke: "#ef6c00"
      font-color: "#000000"
    }
  }
  process_NEXT_GROUP: {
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
  flow_GROUP: {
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
  review_flow: {
    style: {
      stroke: "#1565c0"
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

actor_node: "🧑 外部主体" {
  class: actor
}
event_node: "⚡ 起点イベント" {
  class: event
}
process_node: "⚙️ プロセス（_GROUP_NAME_ の色）" {
  class: process_GROUP
}
review_node: "⚙️ プロセス（_NEXT_GROUP_NAME_ の色）" {
  class: process_NEXT_GROUP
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
area_node: "業務のまとまり" {
  class: area
}

actor_node -> process_node: "外部主体の情報" { class: flow_actor }
event_node -> process_node: "起点のイベント" { class: event_flow }
process_node -> transaction_store: "情報（出たグループの色）" { class: flow_GROUP }
process_node -> physical_store_node: "物の流れ" { class: material_flow }
transaction_store -> review_node: "データストアから読む" { class: read_flow }
review_node -> master_store: "見直し" { class: review_flow }
# 配置制御用（受け渡しではない）。囲みの見本を一番下の段に置き、図の幅を抑える
physical_store_node -> area_node: {style.opacity: 0}
```

<!-- prettier-ignore -->
| 概念 | 形状・線 | class と色（塗り / 線） | 絵文字例 |
| --- | --- | --- | --- |
| プロセス（_GROUP_NAME_） | 角丸四角形（`style.border-radius: 8`） | `process_<group>`、_COLOR_NAME_（`_FILL_` / `_STROKE_`） | 業務内容が伝わる絵文字（例: ⚙️） |
| 起点イベント（ユースケース別の開始・終了） | 六角形（`shape: hexagon`） | `event`、黄（`#fffde7` / `#f9a825`） | ⚡ |
| データストア（マスタ・構成データ） | 円柱（`shape: cylinder`） | `store_master`、薄い緑（`#e8f5e9` / `#43a047`） | 保管物が伝わる絵文字（例: 📐） |
| データストア（トランザクションデータ） | 円柱（`shape: cylinder`） | `store_transaction`、中間の緑（`#c8e6c9` / `#2e7d32`） | 保管物が伝わる絵文字（例: 📒） |
| 物理保管 | 大角丸四角形（`style.border-radius: 20`） | `physical_store`、中間の緑（トランザクションデータと同じ） | 保管場所が伝わる絵文字（例: 🏬） |
| 外部主体 | 四角形（`shape: rectangle`） | `actor`、グレー（`#f5f7fa` / `#607d8b`） | 主体が伝わる絵文字（例: 👤） |
| 業務のまとまり（全体概要） | コンテナ。二つ以上の代表ノードと主に読み書きするデータストアを囲む | `area`、薄いグレー（`#fafafa` / `#9e9e9e`） | — |
| 情報の流れ | ラベル付きの線（太さ 2）。全体概要の戻りは `<-` | 出たグループの `flow_<group>`、外部主体からは `flow_actor`（`#607d8b`） | — |
| データストアから読む線 | ラベル付きの細線（太さ 1） | `read_flow`（`#78909c`） | — |
| 物の流れ | ラベル付きの太線（太さ 4） | `material_flow`（`#6d4c41`） | — |
| 見直し | 基準情報を見直す点線（太さ 2） | `review_flow`、見直しを出すグループの線の色 | — |
| 起点イベントの線 | プロセスグループ別で起動するプロセスへの点線（太さ 2）。名前の先頭に番号と ⚡ | `event_flow`（`#f9a825`） | ⚡ |

<!-- プロセスの行はプロセスグループごとに 1 行ずつ追加し、色は D2 記法ルールの「色と線の決まり」の表の順に割り当てる。本プロダクトのどの図でも使わない行は、見本の図の要素と class とともに削除する。「使う図」の列を置く場合は「class と色」の右に足す。 -->

データストアの色分けは、大分類「データストア」の中の業務上のサブ分類を表す。マスタ・構成データは、他のプロセスから参照される比較的安定した基準情報を指す。トランザクションデータは、業務活動に伴い都度更新される記録を指す。物理保管は現物の保管先であり、データストアのいずれの区分にも属さない。「データストア」のトランザクションデータ表への併記とトランザクションデータと同じ色の使用は、図に置くための例外であり、区分への所属を意味しない。

<!-- 未決事項がある場合のみ、以下の章を追加する。ない場合は章ごと削除する。本文中の未確定箇所には _UNDECIDED_ を付け、表の論点と対応させる。決定者・決定時期・解消の進み具合は登録簿の個票で追い、表に列を足さない。

## 8. 未決事項

| 論点 | 影響 |
| --- | --- |
| _UNDECIDED_: _TODO_ | _IMPACT_ |

-->
