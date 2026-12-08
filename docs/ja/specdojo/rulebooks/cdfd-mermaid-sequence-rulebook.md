---
specdojo:
  id: specdojo:cdfd-mermaid-sequence-rulebook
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

# Mermaid を用いたプロセスグループ別・ユースケース別概念データフロー図（シーケンス図） 作成ルール

Conceptual Data Flow Diagram Sequence Notation Rulebook for Mermaid

Mermaid の `sequenceDiagram` で、プロセスグループ別 CDFD とユースケース別 CDFD の受け渡しを時系列に表す記法ルールです。両方の主 rulebook の `includes` から適用します。概念の区別・絵文字・エッジラベル・凡例の考え方は [[specdojo:cdfd-mermaid-rulebook|Mermaid 記法ルール]] を正とし、本書はシーケンス図に当てはめるときの違いだけを決めます。縦の線にする要素、出来事と手順の番号の扱いは [[specdojo:cdfd-d2-sequence-rulebook|D2 シーケンス図記法ルール]] の「位置づけと用語定義」「記述ガイド」とそろえます。

## 1. 全体方針

- 先頭に `sequenceDiagram` を書きます。縦の線にする要素を参加者にし、受け渡しを起こる順に上から矢印で書きます。業務の順序は矢印の上下の並びが示します。
- Mermaid の参加者はノード形状を持たないため、概念は「参加者と出来事」の参加者の種類だけで区別します。
- 一画面で受け渡しを追いにくい場合の分割の目安は包含元が定めます。
- **共通の運用**: 役割は適用先のメンバー定義に、`status`・承認・改訂と廃止・未決事項の引き継ぎは [[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] に従います。コードブロックは `npm run lint:mermaid` が終了コード 0 になることで確かめ、業務の受入確認に含めません。

## 2. 位置づけと用語定義

- 縦の線にする要素（プロセス・外部主体・委譲先のグループ・参加単位・データストア・出来事）と、プロセスグループ別とユースケース別の違いは [[specdojo:cdfd-d2-sequence-rulebook|D2 シーケンス図記法ルール]] の「位置づけと用語定義」に従います。
- 出来事の文は長ければ原文を保って `<br>` で改行します。
- ノード ID と表示ラベルの付け方は [[specdojo:cdfd-mermaid-rulebook|Mermaid 記法ルール]] の「位置づけと用語定義」に従い、表示ラベルは `as` の後に書きます。

## 3. ファイル命名・ID規則

- 本 rulebook は独立した成果物を生成せず、`cdfd-<group>.md` と `cdfd-uc-<topic>.md` 内の Mermaid コードブロックへ適用します。
- コードブロックに独立した文書 ID は付けず、包含する CDFD の ID とプロセス ID・領域 ID で追跡します。分けた図の間では、共有する参加者を同じ名称と ID で接続し、引き渡し ID は付けません。
- `end` は `sequenceDiagram` でも予約語のため、参加者の ID に使いません（例では `終了` とします）。

## 4. 推奨 Frontmatter 項目

成果物の `rulebook` はプロセスグループ別なら `specdojo:cdfd-rulebook`、ユースケース別なら `specdojo:cdfd-uc-rulebook` とし、本記法を重複記載しません。記法単独では適用しません。

## 5. 本文構成（標準テンプレ）

コードの順序は [[specdojo:cdfd-d2-sequence-rulebook|D2 シーケンス図記法ルール]] の「本文構成（標準テンプレ）」と同じとし、`classes` 定義の代わりに先頭で `sequenceDiagram` を宣言します。`classDef` は置きません。

## 6. 記述ガイド

### 6.1. 参加者と出来事

- 参加者は宣言した順に左から並ぶため、「本文構成（標準テンプレ）」の順に `participant` で宣言します。
- 参加者の種類は `participant ID@{ "type": "..." } as 表示ラベル` で次のように割り当てます。`database` などのキーワードで宣言する書き方は文書サイトの Mermaid（12.3）で構文エラーになるため使いません。

| 概念                                 | 参加者の種類                          | 表示例                                                                |
| ------------------------------------ | ------------------------------------- | --------------------------------------------------------------------- |
| プロセス・参加単位・委譲先のグループ | 既定（`participant`、種類の指定なし） | `participant 在庫 as 在庫<br>P-05〜P-06`                              |
| 開始・終了の出来事（ユースケース別） | `boundary`                            | `participant 開始@{ "type": "boundary" } as 在庫が補充基準を下回った` |
| データストア                         | `database`                            | `participant 在庫記録@{ "type": "database" } as 在庫記録`             |
| 物理保管                             | `collections`                         | `participant 売場棚@{ "type": "collections" } as 売場棚`              |
| 外部主体                             | `actor`                               | `participant 顧客@{ "type": "actor" } as 顧客`                        |

- プロセスの表示ラベルは、プロセス名・プロセス ID と括弧書きの主な担当にします（例: `as 発注内容確定<br>P-01-01（店主代表）`）。
- Mermaid の参加者は六角形にできないため、ユースケース別の開始・終了の出来事は `boundary`（ユースケースの範囲の境目を示す記号）の参加者にします。ほかの概念に使わない種類で、ほかの参加者と同じく矢印の起点・終点になれるためです。ノートは矢印を結べず、参加単位と同じ既定の種類では形状で区別できないため、出来事をノートや既定の参加者で表しません。
- プロセスグループ別の起点のイベントは参加者にせず、「受け渡しの矢印」の起点のイベントの矢印にします。

### 6.2. 受け渡しの矢印

- 情報は `->>`（実線）、物は `-->>`（点線）、起点のイベントは `--)`（点線・開いた矢じり）で、渡す側から受け取る側へ書きます。戻りや応答も点線にせず、情報なら `->>` で書きます。起点のイベントの矢印は名前の先頭に ⚡ を付け、物の矢印と矢じりと ⚡ で見分けます。
- プロセスグループ別では手順の番号をラベルの先頭に書きます（`autonumber` は使いません）。番号の振り方は [[specdojo:cdfd-d2-sequence-rulebook|D2 シーケンス図記法ルール]] の「受け渡しの矢印」と同じです。ユースケース別では番号を付けず、最初の矢印は開始の出来事から最初の参加単位への「起動条件」、最後の矢印は最後の参加単位から終了の出来事への成果とします。
- 例外時の戻りの図も同じ書き方とし、開始・終了の出来事は包含元に従って省けます。
- `loop`・`alt`・`opt`・`par`・`critical`・`break`・`rect`・`box`（枠）、`activate` と矢印の `+`・`-`（活性区間）、`Note`、`create`・`destroy` は使いません。CDFD は受け渡しだけを描くためです。

プロセスグループ別の例:

```mermaid
sequenceDiagram
  participant 在庫G as 在庫グループ<br>P-05〜P-06
  participant 発注内容確定 as 発注内容確定<br>P-01-01（店主代表）
  participant 商品台帳@{ "type": "database" } as 商品台帳

  在庫G->>発注内容確定: 1. 補充依頼
  在庫G--)発注内容確定: 2. ⚡ 在庫グループから補充依頼を受けた
  商品台帳->>発注内容確定: 3. 仕入先・発注単位
```

ユースケース別の例:

```mermaid
sequenceDiagram
  participant 開始@{ "type": "boundary" } as 在庫が補充基準を<br>下回った
  participant 在庫 as 在庫<br>P-05〜P-06
  participant 仕入 as 仕入<br>P-01〜P-02
  participant 在庫記録@{ "type": "database" } as 在庫記録
  participant 終了@{ "type": "boundary" } as 仕入が入荷数量を<br>記録した

  開始->>在庫: 起動条件
  在庫記録->>在庫: 在庫数量
  在庫->>仕入: 補充依頼
  仕入->>在庫記録: 入荷数量
  仕入->>終了: 入荷数量の記録結果
```

### 6.3. 凡例と可読性

- 図直後の注記は [[specdojo:cdfd-mermaid-rulebook|Mermaid 記法ルール]] の「凡例と可読性」に従います。共通凡例には、`sequenceDiagram` の上からの並びが順序を表すことと、参加者の種類と矢印の種類の割り当てを書きます。
- シーケンス図には囲みがないため、注記に囲みの種類は書きません。
- 物の流れを使わない場合は「`->>` は情報・実行要求の流れ。本図は物の流れを対象外とする」と記述します。

### 6.4. 見栄えを整える最小限スタイル（任意）

`sequenceDiagram` は `classDef` を持たないため色を付けず、参加者と矢印の種類で概念を区別します。[[specdojo:cdfd-d2-rulebook|D2 記法ルール]] の「色と線の決まり」の色は Mermaid のシーケンス図には当てはめません。絵文字は [[specdojo:cdfd-mermaid-rulebook|Mermaid 記法ルール]] の「絵文字アイコン（任意）」に従い、`as` の後の表示ラベルに付けます。

## 7. 禁止事項

<!-- prettier-ignore -->
| 禁止事項 | 理由 |
| --- | --- |
| プロセスグループ別・ユースケース別 CDFD を `sequenceDiagram` 以外で描く、出来事をノートや既定の参加者で表す、枠・活性区間・`autonumber` を使う | 時系列と出来事の形が図の間でそろわなくなるため |
| プロセスグループ別で起点のイベントを参加者にする、受け渡しに手順の番号を付けない。ユースケース別で手順の番号を付ける | 図の種類ごとの順序と出来事の表し方が食い違うため |
| 異なる概念へ同じ参加者の種類・矢印の種類を使う、キーワード（`database` など）で参加者を宣言する | 種類だけで概念を区別できなくなる、または文書サイトで描画できないため |
| 参加単位・委譲先のグループの内部プロセスや引き渡し条件のイベントを参加者にする | 受け渡しの境界を追えなくなるため |
