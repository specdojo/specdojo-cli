---
specdojo:
  id: specdojo:cdfd-d2-sequence-rulebook
  type: rulebook
  deliverable_type: flow
  status: draft
  target_format: markdown
  recipe: not-needed
  sample: not-needed
  template: not-needed
  based_on:
    - specdojo:rulebook-authoring-standard
---

# D2 を用いたプロセスグループ別・ユースケース別概念データフロー図（シーケンス図） 作成ルール

Conceptual Data Flow Diagram Sequence Notation Rulebook for D2

D2 の `shape: sequence_diagram` で、プロセスグループ別 CDFD とユースケース別 CDFD の受け渡しを時系列に表す記法ルールです。両方の主 rulebook の `includes` から適用します。形状・絵文字・エッジラベル・凡例の考え方と「色と線の決まり」は [[specdojo:cdfd-d2-rulebook|D2 記法ルール]] を正とし、本書はシーケンス図に当てはめるときの違いと、2 つの図の種類の違いだけを決めます。

## 1. 全体方針

- 先頭に `shape: sequence_diagram` を書き、`direction` は書きません。「縦の線」の要素を縦の線にし、受け渡しを起こる順に上から矢印で書きます。業務の順序は矢印の上下の並びが示します。
- 縦の線の形状と色、線の太さ・点線・色は [[specdojo:cdfd-d2-rulebook|D2 記法ルール]] の「色と線の決まり」の class で区別します。
- 一画面で受け渡しを追いにくい場合の分割の目安は包含元が定めます。
- **共通の運用**: 役割は適用先のメンバー定義に、`status`・承認・改訂と廃止・未決事項の引き継ぎは [[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] に従います。コードブロックは `npm run lint:d2` が終了コード 0 になることで確かめ、業務の受入確認に含めません。

## 2. 位置づけと用語定義

2 つの図の種類は、縦の線にする要素と出来事・番号の扱いが異なります。

| 観点           | プロセスグループ別                                                                       | ユースケース別                                                                     |
| -------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 縦の線         | プロセス（見出しに担当を書き添える）、外部主体、委譲先のグループ、データストア・物理保管 | 参加単位（プロセスグループの代表など）、データストア・物理保管、開始・終了の出来事 |
| 起点のイベント | 縦の線にせず、起動するプロセスへの点線（`event_flow`）の名前にする                       | 開始・終了の出来事を六角形（`event`）の縦の線にする                                |
| 手順の番号     | ラベルの先頭に付ける                                                                     | 付けない                                                                           |

- **参加単位**: 包含元が定めるユースケースの参加者（プロセスグループの代表など）です。縦の線にし、その内部プロセスは描きません。
- **委譲先のグループ**: プロセスグループ別 CDFD で、受け渡しの相手になる他グループです。代表ノードと同じ表示ラベル（グループ名と領域 ID の範囲）とそのグループの class で縦の線にし、内部は描きません。
- **出来事**: 「〜を下回った」「〜を記録した」のように発生を判断できる短い文です。全体概要・プロセス領域の表の文言を言い換えず、縦の線の見出しで長ければ原文を保って `\n` で改行します。
- ノード ID と表示ラベルの付け方は [[specdojo:cdfd-d2-rulebook|D2 記法ルール]] の「ノード ID と表示ラベルの付け方」に従います。

## 3. ファイル命名・ID規則

- 本 rulebook は独立した成果物を生成せず、`cdfd-<group>.md` と `cdfd-uc-<topic>.md` 内の D2 コードブロック（` ```d2 `）へ適用します。
- コードブロックに独立した文書 ID は付けず、包含する CDFD の ID とプロセス ID・領域 ID で追跡します。分けた図の間では、共有する縦の線を同じ名称と ID で接続し、引き渡し ID は付けません。
- class の名前は [[specdojo:cdfd-d2-rulebook|D2 記法ルール]] の「ファイル命名・ID規則」に従います。

## 4. 推奨 Frontmatter 項目

記法の型のため表を置きません。成果物の `rulebook` はプロセスグループ別なら `specdojo:cdfd-rulebook`、ユースケース別なら `specdojo:cdfd-uc-rulebook` とし、本記法を重複記載しません。記法単独では適用しません。

## 5. 本文要件

コードは次表の順を基本とします。縦の線は宣言した順に左から並びます。

| 順序 | 区分           | 必須     | 内容                                                                                                                                           |
| ---- | -------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | 図の形         | ○        | `shape: sequence_diagram`                                                                                                                      |
| 2    | `classes` 定義 | ○        | 使う縦の線と線の class。コンテナの class（`area`）と凡例は置かない                                                                             |
| 3    | 左端の縦の線   | 条件付き | プロセスグループ別は入力元の外部主体・委譲先のグループ、ユースケース別は開始の出来事                                                           |
| 4    | 主な縦の線     | ○        | プロセスグループ別はプロセスを手順で最初に登場する順に、ユースケース別は参加単位を正常系の通過順に宣言する                                     |
| 5    | データストア   | 条件付き | 参照・更新するデータストア・物理保管だけ                                                                                                       |
| 6    | 右端の縦の線   | 条件付き | プロセスグループ別は出力先だけの外部主体・委譲先のグループ、ユースケース別は終了の出来事                                                       |
| 7    | 受け渡し       | ○        | ラベル付きエッジを起こる順に上から書き、各エッジに線の class を一つ付ける                                                                      |
| 8    | 図直後の注記   | ○        | 共通凡例の参照（ない場合は既定凡例に従う旨）、使用線種、省略事項、共有する縦の線。プロセスグループ別で経路が分かれる場合は経路ごとの番号の範囲 |

入力元と出力先を兼ねる外部主体・委譲先のグループは左端に置きます。

## 6. 記述ガイド

### 6.1. 縦の線と出来事

- プロセスの縦の線の見出しは、絵文字・プロセス名・プロセス ID と、括弧書きの主な担当にします（例: `"🧮 発注内容確定\nP-01-01（店主代表）"`）。D2 のシーケンス図は span（活性区間）の名前を表示しないため、プロセスは span ではなく縦の線の見出しで表します。
- プロセスグループ別では、起点のイベントを縦の線にしません。イベントを起こした側（外部主体・委譲先・直前のプロセス）から起動するプロセスへ `event_flow` の点線を引き、名前を `"<番号>. ⚡ <出来事の文>"` にします。イベントへ入っていた情報・物の線は、そのイベントが起動するプロセスへの線にします。条件の成立を表すイベントがほかのイベントから分かれる場合も、分かれた先のイベントごとに、起動するプロセスへの点線にします。
- ユースケース別では、開始・終了の出来事に `class: event` を付けて六角形の縦の線にします。ノート（縦の線に付ける注記）は六角形にならないため、出来事をノートで表しません。引き渡し条件のイベントは置かず、受け渡す情報・物を線のラベルで表します。

### 6.2. 受け渡しの矢印

- 戻りも `a <- b` ではなく、渡す側から受け取る側へ `->` で書きます。縦の線の並びは宣言順で決まり、[[specdojo:cdfd-d2-rulebook|D2 記法ルール]] の「エッジ」にある `a <- b` による配置の制御が要らないためです。配置制御用の透明な線も使いません。
- プロセスグループ別では、受け渡しのラベルの先頭に手順の番号を付けます（`"1. 補充依頼"`）。番号は図ごとに 1 から、受け渡しが起こる順に一本ずつ振ります。データストアの参照・更新と起点のイベントの点線も数えます。元の受け渡しを 1 本ずつ描き、同じ向きの線どうしをまとめません。条件で経路が分かれる場合は、分かれる前までを通して振り、分かれた後は経路ごとにまとめて、先に書く経路から続きの番号を振ります。
- ユースケース別では手順の番号を付けず、最初の矢印は開始の出来事から最初の参加単位への「起動条件」（`event_flow`）、最後の矢印は最後の参加単位から終了の出来事への成果とします。例外時の戻りの図も同じ書き方とし、開始・終了の出来事は包含元に従って省けます。
- groups（枠）と spans（活性区間）は使いません。CDFD は受け渡しだけを描くためです。

プロセスグループ別の例:

```d2
shape: sequence_diagram
classes: {
  process_inventory: {
    shape: rectangle
    style.border-radius: 8
  }
  process_purchasing: {
    shape: rectangle
    style.border-radius: 8
  }
  store_master: {
    shape: cylinder
  }
  flow_inventory: {
    style.stroke-width: 2
  }
  read_flow: {
    style.stroke-width: 1
  }
  event_flow: {
    style: {
      stroke-width: 2
      stroke-dash: 5
    }
  }
}
inventory_group: "在庫グループ\nP-05〜P-06" { class: process_inventory }
order_determination: "発注内容確定\nP-01-01（店主代表）" { class: process_purchasing }
product_master: "商品台帳" { class: store_master }

inventory_group -> order_determination: "1. 補充依頼" { class: flow_inventory }
inventory_group -> order_determination: "2. ⚡ 在庫グループから補充依頼を受けた" { class: event_flow }
product_master -> order_determination: "3. 仕入先・発注単位" { class: read_flow }
```

ユースケース別の例:

```d2
shape: sequence_diagram
classes: {
  process_inventory: {
    shape: rectangle
    style.border-radius: 8
  }
  process_purchasing: {
    shape: rectangle
    style.border-radius: 8
  }
  event: {
    shape: hexagon
  }
  store_transaction: {
    shape: cylinder
  }
  flow_inventory: {
    style.stroke-width: 2
  }
  flow_purchasing: {
    style.stroke-width: 2
  }
  read_flow: {
    style.stroke-width: 1
  }
  event_flow: {
    style: {
      stroke-width: 2
      stroke-dash: 5
    }
  }
}
start: "在庫が補充基準を\n下回った" { class: event }
inventory: "在庫\nP-05〜P-06" { class: process_inventory }
purchasing: "仕入\nP-01〜P-02" { class: process_purchasing }
inventory_record: "在庫記録" { class: store_transaction }
end: "仕入が入荷数量を\n記録した" { class: event }

start -> inventory: "起動条件" { class: event_flow }
inventory_record -> inventory: "在庫数量" { class: read_flow }
inventory -> purchasing: "補充依頼" { class: flow_inventory }
purchasing -> inventory_record: "入荷数量" { class: flow_purchasing }
purchasing -> end: "入荷数量の記録結果" { class: flow_purchasing }
```

### 6.3. 凡例と可読性

- 図直後の注記は [[specdojo:cdfd-d2-rulebook|D2 記法ルール]] の「凡例と可読性」に従います。共通凡例には、`sequence_diagram` の上からの並びが順序を表すことと、プロセスグループ別の ⚡ 付きの点線が起点のイベントを表すことも書きます。
- 図の中には凡例を置きません。見本は全体概要の「凡例（本プロダクト共通）」の凡例の図に載せます（[[specdojo:cdfd-d2-rulebook|D2 記法ルール]] の「凡例と可読性」）。
- 物の流れを使わない場合は「`->` は情報・実行要求の流れ。本図は物の流れを対象外とする」と記述します。
- 離れた縦の線どうしの受け渡しは、間の縦の線の上に線の名前が重なる場合があります。D2 は名前の下の縦の線を隠すため、名前が読める限り許容し、並びは「本文要件」の順を崩しません。

## 7. 禁止事項

| 禁止事項                                                                                                             | 理由                                                           |
| -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| プロセスグループ別・ユースケース別 CDFD を `sequence_diagram` 以外で描く、出来事をノートで表す、groups・spans を使う | 時系列と出来事の形が図の間でそろわなくなるため                 |
| プロセスグループ別で、起点のイベントを縦の線にする、受け渡しに手順の番号を付けない、受け渡しをまとめる               | 誰が、どの順で、何を渡すかを元の表と突き合わせられなくなるため |
| ユースケース別で、受け渡しに手順の番号を付ける                                                                       | 上からの並びと番号の二つで順序を示し、食い違うおそれがあるため |
| 戻りを `<-` で書く、配置制御用の線を引く                                                                             | 上からの並びと矢印の向きの意味が食い違うため                   |
| 参加単位・委譲先のグループの内部プロセスや引き渡し条件のイベントを縦の線にする                                       | 受け渡しの境界を追えなくなるため                               |
