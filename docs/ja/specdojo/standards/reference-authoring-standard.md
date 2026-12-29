---
specdojo:
  id: specdojo:reference-authoring-standard
  type: standard
  status: ready
  based_on:
    - specdojo:document-metadata-standard
    - specdojo:id-and-file-naming-standard
---

# リファレンス記述標準

Reference Authoring Standard

SpecDojo のリファレンス文書を、一貫して検索・参照できる形で作成・更新するための標準を定義します。

## 1. 目的と適用範囲

- 対象: `docs/ja/specdojo/references/` 配下の `*-reference.md` と、1 つのリファレンスを分けた分割版（`*-reference-<区分>.md`）。分割版にも、導入ブロックを含む本標準の規定をすべて適用する
- 目的: 成果物、コマンド、設定項目などを一覧・比較・確認でき、読者が特定の項目を素早く引ける文書を提供する
- 位置づけ: 背景から順に理解させる guide や、遵守事項を定める standard とは役割を分ける
- 型の適用との関係: exec plan が型の適用で基準にするのは rulebook / recipe / sample / template の 4 種である。本標準の `reference` は文書種別であり、exec plan が参照する資料種別を追加・変更しない

## 2. 基本方針

- リファレンスは、一覧、比較表、コマンド表、対応表など、目的の情報へ直接到達できる構成にする。
- 規約・値・仕様の正本が rulebook、standard、スキーマ、CLI 実装などにある場合は、その正本を明示してリンクする。
- 項目名、ID、コマンド名、ファイル名は、参照先の正本と同じ表記を使う。

## 3. Frontmatter 規約

共通原則と必須項目は [[specdojo:document-metadata-standard|ドキュメントメタ情報標準]]、許可項目・値制約と機械検証は [reference-frontmatter.schema.yaml](../../../specdojo/schemas/v1/reference-frontmatter.schema.yaml) を正本とします。

```yaml
---
specdojo:
  id: specdojo:command-reference
  type: reference
  status: draft
---
```

- `type` は必ず `reference` とする。
- ファイル名はlocal-idと一致させ、完全IDは `specdojo:*`、local-idは `*-reference` で終える。
- 分割版のlocal-idは `<親のlocal-id>-<区分>`（例: `command-reference-grade`）とし、`part_of` に親の完全IDを書く。
- 置換前の文書がある場合は、`supersedes` に旧IDを記録する。

## 4. 導入ブロック

最初の `##` 見出しより前に、次の順で置きます。

1. H1（文書のタイトル）
2. 英語名（日本語を含まない 1 行）
3. 概要文
4. 導入ブロック（次の表の 3 ブロックを表の順で置く）

各ブロックは `**ラベル**` だけの段落で始め、内容は箇条書きで書きます。

| ラベル           | 書く内容                                               |
| ---------------- | ------------------------------------------------------ |
| 対象範囲         | このリファレンスが扱う対象の範囲（何を網羅しているか） |
| ここで引けるもの | 引ける項目の種類（一覧、比較軸、値、導線）             |
| 詳細の参照先     | 背景・判断・手順を委ねる guide や、規約の正本          |

```markdown
# CLIコマンドリファレンス

CLI Command Reference

`specdojo` CLI の主要コマンドを、用途、代表例、主要オプションに絞って説明します。

**対象範囲**

- `specdojo` CLI の主要コマンド

**ここで引けるもの**

- コマンドごとの用途と実行例、共通オプション

**詳細の参照先**

- CLI 全体の流れは [[specdojo:waza-guide|技の全体ガイド]] を参照してください。
```

英語名・導入ブロック・水平線禁止の機械検証は [reference-content.schema.yaml](../schemas/v1/reference-content.schema.yaml) を SSOT とし、[[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] の `バリデーション` にある Frontmatter と本文の構成の検査で検証します。

## 5. 本文構成

リファレンスに一律の章構成は設けません。対象を引きやすい単位で、見出しと表を構成します。

- 文体は「です・ます」体を既定とします。guide と同じ読み手向けの説明文書として統一し、1 つのリファレンス内で「である」体と混在させません。英語名の行と文体は、日本語以外の文書では [[specdojo:document-metadata-standard|文書の言語と読み替え]] に従います。
- 一覧表には、少なくとも項目の識別子または名称と、その意味・用途を含める。
- 複数の類似項目を扱う場合は、比較に必要な観点を同じ列で示す。
- 参照先が多い場合は、対象領域ごとに見出しを分け、見出しだけで探せるようにする。

## 6. 禁止事項

- リファレンスにしか存在しない値や規則を追加しない（例: スキーマにない許容値を比較表に書き足す。正本と照合できなくなるため、必要なら先に正本を更新する）。
- guide が扱う背景、判断基準、手順を書き写さず、その guide へのリンクだけを置く（例: guide にある番号付き手順を再掲する。片方だけが更新されて食い違うため）。
- 生成元または更新責任を明記せずに、生成物の静的な複製を掲載しない（例: 出どころを書かずにコマンドの出力一覧を貼る。最新かどうかを確認できないため）。
- 導入ブロックの3ブロックを省略しない。ラベル名を変えない。順序を入れ替えない（読者が対象範囲と参照先を同じ位置で確認できなくなるため）。
- 本文中で水平線（`---` など）をセクション区切りに使用しない（話題の区切りは見出しで表すため）。

## 7. 更新と正本の管理

- 正本となる規約、スキーマ、CLI の公開インターフェースを変更したときは、対応するリファレンスも同じ変更で見直す。
- リファレンスの追加・移動・改名時は、次をすべて更新する。改名の手順は [[specdojo:id-and-file-naming-standard|ドキュメントIDおよびファイル命名標準]] の `IDの変更・置換ルール` に従う。
  - リンク元: 対象のリファレンスを参照する文書のリンク
  - 文書インデックス: `specdojo build --only index` で再生成する
  - VitePress サイドバー（SpecDojo 本体リポジトリだけで行う）: `packages/docs-site/.vitepress/sidebar-config.ts` の「リファレンス」の項目
- リファレンスを廃止するときは直接削除せず、[[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] の `文書の改訂・廃止とライフサイクル変更管理` に従う。
