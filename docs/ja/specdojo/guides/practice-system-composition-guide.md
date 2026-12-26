---
specdojo:
  id: specdojo:practice-system-composition-guide
  type: guide
  status: ready
  based_on:
    - specdojo:specdojo-overview-guide
    - specdojo:docs-structure-guide
---

# 型の構成ガイド

Kata Composition Guide

型の 8 種の構成、各種別の役割、成果物との結びつきを示す正本です。語の定義は [[specdojo:specdojo-philosophy|SpecDojo の考え方]] の `三つの概念と役割` を参照してください。

**対象読者**

- 型の全体像を把握したい利用者、支援文書を設計・保守する作成者、エージェント

**この文書で分かること**

- 型を構成する8種別の役割、種別間の関係、成果物への紐付け（解決の仕組み）

**次に読む文書**

- `approach` に応じた rulebook / recipe / sample / template の参照方法は [[specdojo:approach-reference|approach リファレンス]] を参照してください。
- 文書の分類・ライフサイクル・配置は [[specdojo:docs-structure-guide|ドキュメント構成ガイド]] を参照してください。

## 1. ガイドの担当と型の識別

型・技・流の関連ガイドは次のように担当を分けます。

| 正本・ガイド                                           | 担当                                                    |
| ------------------------------------------------------ | ------------------------------------------------------- |
| [[specdojo:specdojo-philosophy\|SpecDojo の考え方]]    | 型・型の適用・技・流の語の定義                          |
| [[specdojo:specdojo-overview-guide\|全体概要ガイド]]   | SpecDojo の全体像                                       |
| 本ガイド                                               | 型の 8 種の構成・役割・関係・成果物への紐付け           |
| [[specdojo:kata-guide\|型の活用ガイド]]                | 型を適用するときの 4 種の使い分けと、型を作る・直す条件 |
| [[specdojo:ryu-guide\|流（進め方）ガイド]]             | `approach` の選び方と、メンテナンス・review への適用    |
| [[specdojo:approach-reference\|approach リファレンス]] | `approach` の値ごとの参照方針と対応テンプレートの一覧   |
| [[specdojo:waza-guide\|技の全体ガイド]]                | CLI の全体像と技ごとの操作ガイドへの案内                |

型の文書は、所有元を表す authority を ID に付けて識別します（SpecDojo core は `specdojo:`）。authority の規則とファイルの配置は [[specdojo:id-and-file-naming-standard|ドキュメントIDおよびファイル命名標準]] の `型の文書のID` を参照してください。

配置の形式は利用者リポジトリと variant package で共通です。ただし現行の CLI は、`specdojo:` 以外の authority を持つ package 側の文書を ID のインデックスに含めません。利用者の kata を variant package へ移しても、移した先の文書は ID で解決できません。

## 2. 種別と役割

型は次の8種類の文書で構成されます。各種別は同じ内容を再掲するのではなく、それぞれ異なる問いに答えます。

| 種別       | 答える問い                               | 使い方                                         |
| ---------- | ---------------------------------------- | ---------------------------------------------- |
| philosophy | なぜその規約なのか、何を基準に判断するか | 規約の前提となる方針・概念を理解               |
| standard   | 共通して従う規約は何か                   | メタデータ、命名、文書種別などの共通規約を確認 |
| rulebook   | この成果物には何を書くか                 | 成果物固有の章構成、項目、記述規則を確認       |
| recipe     | どのような手順と判断で作成するか         | 作成・更新の進め方を確認                       |
| template   | どの形から書き始めるか                   | 新しい成果物の雛形として使用                   |
| sample     | 完成した記述はどのようになるか           | 具体的な記述例として参照                       |
| guide      | 全体像や操作をどう理解すればよいか       | 複数の概念や一連の操作を理解                   |
| reference  | 特定の項目・コマンド・成果物は何か       | 一覧・比較・値を参照する                       |

template は記述する部分を `_TODO_` などのプレースホルダとして配置した雛形で、内容が埋まった完成例である sample と役割を分担します。

sample は成果物として成り立つ完成例であり、template の `type: template` と異なり、見本にする成果物の type を持ちます。`type` と sample の識別の原則は [[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] を正本とします。

ここでいう `reference` は文書種別です。exec plan が型を適用するときに基準にする文書とは別の役割として扱います。

## 3. 種別間の関係と成果物への紐付け

各種別は相互に関係し、成果物には次のように紐づきます。philosophy が standard と rulebook の前提となり、rulebook を軸として recipe / sample / template が対応します。

```mermaid
flowchart TB
  PHIL["philosophy<br/>規約の前提となる方針・概念"]
  STD["standard<br/>共通規約（メタデータ・命名等）"]
  RB["rulebook<br/>成果物種別ごとの構造・必須項目"]
  RC["recipe<br/>作成手順"]
  TPL["template<br/>雛形"]
  SMP["sample<br/>完成例"]
  DEL["成果物<br/>（dct-&lt;domain&gt;.yamlのdeliverables[]エントリ）"]

  PHIL --> STD
  PHIL --> RB
  STD --> RB
  DEL -->|rulebookフィールドで宣言| RB
  RB -->|frontmatterで宣言| RC
  RB -->|frontmatterで宣言| SMP
  RB -->|frontmatterで宣言| TPL
```

| 型の種別                   | 成果物との紐付け方                                                                                                     | 例                                          |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| philosophy                 | standard / rulebook が前提とする方針・概念。個別成果物への直接の紐付けはない                                           | specdojo:needs-to-implementation-philosophy |
| standard                   | 全成果物・全 rulebook が共通して従う規約。個別成果物への直接の紐付けはない                                             | specdojo:document-metadata-standard         |
| rulebook                   | 成果物カタログの `deliverables[].rulebook` で宣言する                                                                  | `rulebook: specdojo:prj-overview-rulebook`  |
| recipe / sample / template | rulebook frontmatter で宣言する。要否未判断は `undecided`、不要は `not-needed`、必要だが未整備ならフィールドを省略する | `sample: specdojo:dct-sample`               |
| guide / reference          | 個別成果物に紐づかない横断文書                                                                                         | 本ガイド自身                                |

`recipe` / `sample` / `template` の要否と所在は rulebook frontmatter を正本とし、成果物カタログは `rulebook` の宣言だけを保持します。`kind: generated` の成果物には型を適用せず、個別宣言ではなく `kind` から導出します。

`deliverable scaffold` は成果物の `rulebook` を辿り、その frontmatter の `template` が宣言する文書 ID から雛形を解決します。成果物の `local_id` と template ファイル名を一致させる必要はなく、同じ rulebook 系統の複数成果物が 1 つの template を共有できます。`template: not-needed`、`template: undecided`、項目省略は template を適用せず、カタログ情報による最小雛形へ退避します。

## 4. npm package からの参照と eject

SpecDojo core の rulebook / standard / recipe / sample / template は、npm package に同梱されたものを既定で参照します。プロジェクト固有の変更が必要な文書だけを `specdojo kata eject --id <id>` で利用リポジトリの同じ相対パスへコピーし、同じ完全 ID を維持して上書きします。コピーされる範囲は [[specdojo:kata-guide|型の活用ガイド]] の `kata の付属ファイル` を参照してください。eject した文書は同梱版より常に優先されるため、package を更新しても、その変更は自動では反映されません。

文書 ID のインデックスは、次の順に優先して ID を解決します。2 と 3 で対象になるのは、上記 5 種別のディレクトリにある `specdojo:` の文書です。

1. 利用リポジトリの `docs/`
2. `repos` に宣言した SpecDojo 本体のリポジトリ（作業版）
3. SpecDojo CLI が場所を特定した導入済み package

1 から 3 のそれぞれの中で、同じ ID が複数のファイルにあればエラーです（言語別の文書を除きます）。1 から 3 の間で同じ ID がある場合は正常な上書きで、順が先の文書を採用します。どこにも存在しない ID は未解決のままです。重複の有無は `specdojo build --only index`、eject した文書と package の差は `specdojo kata status` で確かめます。

旧配置 `docs/ja/kata/` の扱いは [[specdojo:kata-guide|型の活用ガイド]] の `型を作る・直す条件` を参照してください。同じ ID が新旧の両方にある場合、kata の解決と一覧では新配置を使いますが、インデックスの作成は重複 ID のエラーになるため、旧ファイルを削除してください。

上記の `docs/ja/specdojo/` は既定の言語 `ja` の配置です。言語の切り替え（`kata_locale`）と解決順は [[specdojo:specdojo-config-reference|設定リファレンス]] を参照してください。
