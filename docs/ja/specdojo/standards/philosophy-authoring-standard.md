---
specdojo:
  id: specdojo:philosophy-authoring-standard
  type: standard
  status: draft
  based_on:
    - specdojo:document-metadata-standard
    - specdojo:id-and-file-naming-standard
---

# Philosophy 記述標準

Philosophy Authoring Standard

`docs/ja/specdojo/philosophy/` 配下の各 `*-philosophy.md` が従うべき構成・記述ルール・Frontmatter 規約・禁止事項・運用ルールを定義します。

## 1. 目的・適用範囲

- 対象: `docs/ja/specdojo/philosophy/` 配下のすべての `*-philosophy.md`
- 目的: SpecDojo の規約が依拠する考え方（方針・概念）を、規範や手順と混ぜずに記述する
- 位置づけ: philosophy は standard と rulebook の上流にあり、なぜその規約なのか、迷ったときに何を基準に判断するかを扱う。判定可能な規約は standard、成果物ごとの記述規則は rulebook、操作と手順は guide を正本とする

## 2. 基本方針

- philosophy は規範（must）を定義しない。読み手が自分で判断できるように、原則・概念とその理由を示す（判定可能な規約や操作手順との責務境界は `禁止事項` を参照）。
- 原則・概念は、それを守らなかった場合に何が起きるかとあわせて示す。理由のない原則は判断に使えないため。

## 3. 構成の原則

- `#` はタイトルのみ。章は `##` から開始する。
- 章番号は 1 始まりの連番とし、末尾に `.` を付ける（例: `## 1.`。`## 基本方針` のような番号なし見出しや `.` の省略はしない）。章への参照は章タイトルで記載する。
- タイトル直下に英語名（1行）を置き、その直下に目的・概要（1〜3文）を置く。英語名の行と文体は、日本語以外の文書では [[specdojo:document-metadata-standard|文書の言語と読み替え]] に従う。
- 目的・概要には、本書が規範ではないことと、判定可能な規約の正本がどこかを明示する。
- 定義する原則または概念の全体像を、個別の説明より前に一覧表として示す。
- 個々の原則・概念は、テーマ単位で章または小見出しに分ける。
- 固定の標準章構成は設けない。扱う対象（方針か概念か）によって適切な章立てが異なるため。

| 章の役割     | 必須 | 説明                                                         |
| ------------ | ---- | ------------------------------------------------------------ |
| 全体一覧     | ○    | 定義する原則または概念を表で一覧する                         |
| 個別の説明   | ○    | 原則・概念ごとに、意味、目的、適用範囲を示す                 |
| 典型的な誤り | ○    | 原則・概念を取り違えた場合に起きることを示す                 |
| 正本への導線 | ○    | 判定可能な規約を持つ standard / rulebook / schema を参照する |

## 4. 導入ブロック

目的・概要の直下、最初の `##` 見出しより前に、次の3ブロックをこの順で置く（省略・ラベル名の変更・順序の入れ替えはしない）。各ブロックは `**ラベル**` だけの段落で始め、内容は箇条書きで書く（書式例は [[specdojo:guide-authoring-standard|Guide 記述標準]] の `導入ブロック` を参照）。

| ラベル               | 書く内容                                                           |
| -------------------- | ------------------------------------------------------------------ |
| 対象読者             | この philosophy を読む役割・立場                                   |
| この文書で分かること | 読み終えたときに得られる判断材料の範囲                             |
| 次に読む文書         | この philosophy の直後に進む文書（2〜4件）。網羅的な一覧は置かない |

- 目的別の横断一覧は [[specdojo:specdojo-overview-guide|全体概要ガイド]] の `目的別の次の読み物` を唯一の正本とし、複製しない。
- 「次に読む文書」の件数は、文書の数で数える。1 行に複数の文書を書いてよく、箇条書きの行の数は問わない。
- `この文書が扱わないこと` は任意で追加してよい。
- 英語名・導入ブロック・水平線禁止の機械検証は [philosophy-content.schema.yaml](../schemas/v1/philosophy-content.schema.yaml) を SSOT とし、[[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] の `バリデーション` にある Frontmatter と本文の構成の検査で検証する。

## 5. Frontmatter 規約

- ファイル名は `<subject>-philosophy.md` とし、ID・ファイル名の規則は [[specdojo:id-and-file-naming-standard|ドキュメントIDおよびファイル命名標準]] の `型の文書のlocal-id` に従う。
- 共通原則は [[specdojo:document-metadata-standard|ドキュメントメタ情報標準]]、許可項目・値制約と機械検証は [philosophy-frontmatter.schema.yaml](../../../specdojo/schemas/v1/philosophy-frontmatter.schema.yaml) を正本とする。

| 項目         | 必須 | 説明                                                                                           |
| ------------ | ---- | ---------------------------------------------------------------------------------------------- |
| `id`         | ○    | `specdojo:<subject>-philosophy` 形式の一意 ID（authority は所有元、local-id は主題と文書種別） |
| `type`       | ○    | `philosophy` 固定                                                                              |
| `status`     | ○    | `draft` / `ready` / `deprecated`                                                               |
| `based_on`   | 任意 | 根拠ドキュメント                                                                               |
| `supersedes` | 任意 | 置き換え関係                                                                                   |

記述例:

```yaml
---
specdojo:
  id: specdojo:specdojo-philosophy
  type: philosophy
  status: draft
---
```

## 6. 記述ガイド

- 文体は「です・ます」体を既定とする。standard / rulebook の規範文（「である」体）と役割を分ける。
- 原則・概念には、名称、短い定義、SpecDojo 上の意味を含める。
- 比較・対応・区別など、見比べる情報は表に置く。
- 例を用いる場合は、[[specdojo:sample-authoring-standard|Sample 記述標準]] の `共通サンプル文脈` に合わせる。
- 未確定事項や仮置き情報は、`_TODO_` / `_UNDECIDED_` / `_ASSUMPTION_` のラベルで記述する。
- 下書きへの指示には `_CONTEXT_:` を使う。記法と反映・記録は [[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] の「文脈の目印」に従う。

## 7. 禁止事項

- 判定可能な規約（必須項目、列挙値、しきい値、命名パターン）を philosophy で新規に定義せず、他の standard / rulebook / schema が正本とする値も複製しない（規約が必要になった場合は先に対応する standard / rulebook / schema を更新して参照に留め、二重管理を防ぐため）。
- 操作手順、コマンド列、設定例を主内容にしない（手順や使い方は guide の責務とするため）。
- 本文中で水平線（`---` など）をセクション区切りに使用しない（話題の区切りは見出しで表すため。`導入ブロック` に掲げた本文スキーマで機械検証する）。
- 曖昧語（十分、適切、問題ないなど）を根拠なく使用しない（読み手が判断基準を再現できないため）。

## 8. 運用ルール

- philosophy の原則を変更した場合は、その原則に依拠する standard / rulebook との整合を確認する。
- 本標準の構成や `導入ブロック` の規約を変更する場合は、[philosophy-content.schema.yaml](../schemas/v1/philosophy-content.schema.yaml)、[[specdojo:guide-authoring-standard|Guide 記述標準]] の `導入ブロック`、および既存の `*-philosophy.md` との整合を確認する。
- 同じ考え方を扱う文書が増えた場合は、文書を分けるか統合するかを、読み手が判断に使う単位で決める。
