---
specdojo:
  id: specdojo:id-and-file-naming-standard
  type: standard
  status: ready
---

# ドキュメントIDおよびファイル命名標準

Document ID and File Naming Standard

SpecDojo の文書の ID、ファイル名、ID による参照、一意性の範囲について、命名規則と相互の関係を定める。

## 1. 目的

次を同時に満たすことを目的とする。

- 人間が見て意味を推測できること
- 機械（lint / CI / 生成AI）が安定して扱えること
- 構造変更や文書分割に耐えられること
- プロジェクトが複数存在してもID衝突を避けられること
- 1つのリポジトリにまとめる構成でも、リポジトリを分ける構成でも、`docs/` ルート単位で管理できること

### 1.1. 適用範囲

| 区分   | 文書                                                                                                  | 適用する規則                                                                                      |
| ------ | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 対象   | プロダクト文書、プロジェクト文書、型の文書（Markdown と、メタ情報に `id` を持つ YAML データファイル） | 本書のすべて                                                                                      |
| 対象外 | plan・result など、コマンドがファイル名を決める実行記録                                               | ID とファイル名は生成するコマンドに従う                                                           |
| 対象外 | コーディング規約など、読み込む側の仕組みがファイル名を決める文書                                      | ファイル名は対応する rulebook（例: [[specdojo:cdr-rulebook\|コーディング規約 作成ルール]]）に従う |
| 対象外 | `id` を持たないファイル（ソースコード、設定、生成処理の内部テンプレートなど）                         | 本書の規則を適用しない                                                                            |

## 2. 基本方針

### 2.1. ID が一意である範囲

ドキュメントIDは、原則として **1つの `docs/` ルートの中で一意** にする。`docs/` ルートは、`specdojo index build` が doc index を作るときに走査する範囲である。

別リポジトリ構成では、プロダクトリポジトリと分けたプロジェクトリポジトリ（`<app>-specdojo`）の `docs/` ルートに、プロジェクトドキュメントと型（Kata）をまとめて置き、複数のプロジェクトを置ける。プロダクトドキュメントは各プロダクトリポジトリの `docs/` ルートに置き、そのルートの中で一意にする。プロジェクトリポジトリとプロダクトは 1 対 1 ではなく、各プロジェクトが `repos` で変更するプロダクトリポジトリを宣言する。構成の正本は [[specdojo:docs-structure-guide|ドキュメント構成ガイド]] とする。

例:

```text
app1-specdojo/docs/   # プロジェクトドキュメントと型
app1/docs/            # app1 のプロダクトドキュメント
app1-lp/docs/         # app1-lp のプロダクトドキュメント
```

複数の `docs/` ルートを横断して扱う場合は、必要に応じてルートを表す名前とドキュメントIDの組み合わせで識別する。

- プロジェクト文書と型の文書は、ID 自身が namespace（`<project-id>:`・`<authority>:`）を持つため、ほかのリポジトリからも同じ ID で識別できる。
- プロダクト文書は、`repos` で宣言したリポジトリの名前を付けた `<repo>:<document-id>` で識別する。修飾しない ID が2つ以上のリポジトリにある場合は曖昧として扱う。解決の規則は [[specdojo:specdojo-config-reference|specdojo.config.json リファレンス]] の「`repos`のキー」を正本とする。

ただし、通常のドキュメント内ではリポジトリの名前をIDに含めない。

### 2.2. IDとファイル名の役割分離

- **ドキュメントID**: 文書の意味的・論理的な識別子。参照・トレース・整合性検証・機械判別は ID を正とする。
- **ファイル名**: 人間が扱いやすい表示・管理上の名前。機械判別をファイル名に依存させない。

### 2.3. IDの不変性・ファイル名の可変性

- ドキュメントIDは原則として変更しない。変更が必要な場合は `IDの変更・置換ルール` に従う。
- ファイル名は表示改善・構成変更のために変更してよい。ファイル名を変更しても `id` は変更しない。

### 2.4. 多言語文書のID方針（言語スコープ）

多言語で同一文書を展開する場合、翻訳は同じ論理文書の言語違いであるため、ドキュメントIDは言語をまたいで同一（言語中立）とする。IDに言語を含めない。

- 同一論理IDの言語variant: `docs/ja/<path>.md` とその翻訳 `docs/en/<path>.md` は、同じ `id` を持つ。翻訳のために新しいIDを振らない。
- 一意性の粒度: IDは「同じ `docs/` ルートの中、かつ同一言語サブツリー内」で一意とする。言語をまたぐ同一IDは同一論理文書の variant として扱い、衝突とみなさない。同一言語サブツリー内での重複はエラーとする。
- 言語サブツリー: `docs/` 直下のロケールディレクトリ（例: `docs/ja/`、`docs/en/`）を言語スコープとする。ロケール集合は `.specdojo/index-config.yaml` の `locales` で宣言する。
- 言語中立文書: ロケールディレクトリに属さない配下（例: `docs/specdojo/` 配下のスキーマ）は言語中立として `docs/` ルート全体で一意とする。言語中立IDと言語別IDに同一IDを用いてはならない。
- 参照とID解決: 参照は言語を書かず `[[id]]` で行う。ID解決は参照元ファイルの言語と同一言語の variant を優先し、無ければ `locales` の宣言順で最初にその文書がある言語へフォールバックする。これにより翻訳時に本文中の参照を書き換える必要がない。
- 翻訳元の版: 日本語を正本とし、翻訳の `specdojo.translated_from` に正本の `locale`、翻訳時の正本ファイル全体の SHA-256 `source_hash`、翻訳日 `date`（`YYYY-MM-DD`）を書く。正本には書かない。旧形式の `commit` だけでは鮮度を判定できない。frontmatter に書けない YAML と `exec-templates` の翻訳元の版を書く場所は、[[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] に従う。
- `locales` 未宣言時: 言語スコープは無効となり、ID は `docs/` ルート全体で一意（従来動作）に扱う。

## 3. クイックサマリー（要点）

| 文書の種類       | ID の形式                 | ID の例                                                    |
| ---------------- | ------------------------- | ---------------------------------------------------------- |
| プロダクト文書   | `<local-id>`              | `bdd-sales-management`、`sysd-index`                       |
| プロジェクト文書 | `<project-id>:<local-id>` | `prj-0001:prj-overview`                                    |
| 型の文書         | `<authority>:<local-id>`  | `specdojo:track-design-guide`、`customer:payment-rulebook` |

形式の詳細は `ドキュメントIDの命名ルール`、参照の書き方は `ID参照ルール`、ファイル名は `ファイル命名ルール` を正本とする。

## 4. ドキュメントIDの命名ルール

### 4.1. IDの種類

ID の種類は `クイックサマリー（要点）` の表の3種類とする。プロジェクト文書と型の文書は、namespace（`project-id` または authority）と `local-id` をコロンで連結する。

YAML では、コロンを含むIDをクォートで囲んでも囲まなくてもよい。コロンの直後が空白でないため、どちらも同じ文字列として読まれる。CLI が生成する文書は囲まない。

```yaml
id: "prj-0001:prj-overview"
```

### 4.2. プロダクト文書のID

プロダクト文書は、`docs/` ルートの中で一意な `local-id` をそのまま ID とし、`product:` のような namespace を付けない。

理由は、プロダクト文書を置く `docs/ja/product/` が1つのプロダクトに対応するためである。別リポジトリ構成ではプロダクトリポジトリごとに置き、同一リポジトリ構成ではリポジトリが扱うプロダクトは1つである。

### 4.3. プロジェクト文書のID

プロジェクト文書は、`project-id` を namespace として持つ。同じプロジェクトリポジトリの `docs/` ルートに複数プロジェクトが存在し、同じ `local-id` が繰り返し使われるためである（例: `prj-0001:prj-overview` と `prj-0002:prj-overview`）。

`project-id` は `prj-` に4桁以上の数字を続ける（`prj-0001` は適合、`prj-1` は不適合）。

```text
^prj-[0-9]{4,}$
```

### 4.4. 型の文書のID

package が所有する型（Kata）の文書は、package ごとに定めた authority を namespace として持つ。利用プロジェクトの成果物と同じ `docs/` ルートに展開しても、所有元を識別できるようにするためである。

- SpecDojo core の authority は `specdojo` とする。
- authority は英小文字、数字、ハイフンで構成する。`prj-` で始まる authority は、`project-id` との混同を避けるため使用しない。
- authority は論理的な所有元であり、ファイル名には含めない。
- SpecDojo core の文書をローカルへコピーして明示的に override する場合も、同じ論理文書として同じ完全IDを維持する。
- package のバージョンは ID に含めず、npm package version と lockfile で管理する。

配置は authority と対応させる。利用者リポジトリと variant package でも同じ配置を使う。

| authority  | 配置                                                       | 例                                                                                      |
| ---------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `specdojo` | `docs/ja/specdojo/<種類>s/<local-id>.<拡張子>`             | `specdojo:track-design-guide` → `docs/ja/specdojo/guides/track-design-guide.md`         |
| それ以外   | `docs/ja/specdojo/<種類>s/<authority>/<local-id>.<拡張子>` | `customer:payment-rulebook` → `docs/ja/specdojo/rulebooks/customer/payment-rulebook.md` |

考え方の文書（`philosophy`）だけは、置き場の名前に `s` を付けず `philosophy/` とする。

### 4.5. local-id の基本構造

成果物文書の `local-id` は次の形式を基本とする。型の文書は `型の文書のlocal-id` に従う。

```text
<prefix>-<term>
<prefix>-<kind>-<term>
```

- `<prefix>`: ドキュメント種別を表す固定語
- `<kind>`: prefixを拡張する固定カテゴリ
- `<term>`: 内容を表す名詞句

例:

```text
bdd-sales-management
br-discount
ifx-api-inventory
ifx-msg-stock-changed
prj-overview
dct-project-definition
```

`local-id` に使用できる文字は、型の文書も含めて、英小文字、数字、ハイフンとする。

```text
^[a-z0-9][a-z0-9-]*$
```

### 4.6. kind の命名原則

- `<kind>` は語彙を固定し、同義語の混在を禁止する
  - 例: `api`, `msg`, `file`
  - `message`, `messages`, `files` 等は使用しない

- `<prefix>-<kind>-<term>` 以上の多段 prefix は使用しない

OK:

```text
ifx-api-inventory
```

NG:

```text
ifx-external-api-inventory
```

### 4.7. term の命名原則

- 名詞句で表現する
- 動詞単体で始めない
- 「何についての文書か」が分かることを優先する
- 配置ディレクトリ、表示順、状態、担当者、作業アクションなど、変更されやすい情報を入れない

OK:

```text
product-register
order-summary
inventory-adjustment
```

NG:

```text
register-product
edit-order
create-invoice
```

### 4.8. index / common の扱い（ID）

#### 4.8.1. `-index`（系列の入口・Hub）

`<prefix>-index` は、系列の入口として以下を満たす。

- 系列の要点を含む
- 系列内の個別ドキュメントへの導線を含む
- 個別が存在しない場合でも `-index` を使用し、入口IDを固定する
- 将来の文書分割に耐えられるようにする

`-index` は単なるリンク集ではなく、**要点（SSOT）＋関連リンク**を持つ Hub とする。

#### 4.8.2. `-common`（横断的・共有定義）

`<prefix>-common` は、系列外も含めて参照される共通定義に用いる。

- 系列の親子関係を持たない
- 参照元が複数系列にまたがる定義を置く

### 4.9. IDに含めない情報

IDには、次の情報を含めない。

| 含めない情報         | 理由                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------ |
| ディレクトリ番号     | 構成変更で変わるため                                                                       |
| 表示順               | 並び替えで変わるため                                                                       |
| 状態                 | `draft`, `ready` などは変化するため                                                        |
| 担当者               | 担当変更で変わるため                                                                       |
| 作業アクション       | `create`, `modify`, `review` などは Schedule 側の責務であるため                            |
| 日付                 | IDの永続性を損なうため。ただし議事録・進捗レポートなど時点そのものが識別子になる場合を除く |
| ディレクトリ上の所属 | 配置ディレクトリが表すため。package の論理的な所有元は authority で表す                    |

### 4.10. 型の文書のlocal-id

`docs/ja/specdojo/` 配下の型の文書は、成果物文書の `<prefix>-<term>` とは逆に、主題語の後ろへ文書種別のサフィックスを置く。

```text
<subject>-<type-suffix>
```

- `<subject>`: 文書の主題を表す名詞句
- `<type-suffix>`: `guide`、`standard`、`reference`、`philosophy`、`rulebook`、`recipe`、`sample`、`template`

sample の種類の判定は `id` の local-id の末尾 `-sample` で行う。`type` は見本にする成果物の type とする（正本: [[specdojo:document-metadata-standard|ドキュメントメタ情報標準]]）。この規則は利用者の authority の sample にも適用する。

次の文書は、サフィックスの形の例外とする。

- 分割した文書の local-id は `<親の local-id>-<区分>` とする（例: `command-reference-grade`）。正本は各記述標準（例: [[specdojo:reference-authoring-standard|Reference 記述標準]]）とする。
- `docs/ja/specdojo/defaults/` の YAML（例: `pm-review-viewpoints`）は型の文書の種別を持たないため、サフィックスを付けない。

- package の所有元は authority で表し、local-id に `specdojo-` のような所属接頭辞を重ねない。
- ただし SpecDojo 自体を主題とする文書は、主題語として `specdojo` を用いる。

OK:

```text
specdojo:waza-guide
specdojo:exec-operation-guide
specdojo:guide-authoring-standard
specdojo:specdojo-overview-guide
```

NG:

```text
specdojo-waza-guide
specdojo-exec-operation-guide
```

### 4.11. 一つの題材で通しの文書を作るときのID

一つの業務や題材について、概要・業務仕様・受入条件などを続けて作るときは、文書ごとに namespace と対象の語（`<term>`）を次のとおり決める。

namespace は、文書の種類や題材ではなく置き場で選ぶ。同じ題材の文書の間で namespace が違ってよい。

| 置き場                             | namespace      | 例（題材は会計の橋渡し）                               |
| ---------------------------------- | -------------- | ------------------------------------------------------ |
| `docs/ja/product/` の配下          | 付けない       | `br-journal-mapping`、`bac-accounting-bridge`          |
| `docs/ja/projects/<project-id>/`   | `<project-id>` | `prj-0001:prj-scope`、`prj-0001:dmd-opening-balance`   |
| `docs/ja/specdojo/samples/` の配下 | authority      | `specdojo:kinuya-accounting-br-journal-mapping-sample` |

対象の語は次のとおりとする。

- 同じ型の文書が複数あるときは、それぞれが扱う判断・流れ・出来事・データの違いを表す語にする（例: `br-journal-mapping` と `br-receivable-check`）。題材の名前だけの語や連番（例: `br-accounting-1`）では区別しない。
- 対象の語の付け方が対応する rulebook にあるときは、それに従う。

通しの sample の `local-id` は `<題材>-<成果物の local-id>-sample` とし、題材の語を一式でそろえる。題材の中にその型の文書が一つしかないときは、対象の語を省いてよい（例: `kinuya-accounting-bac-sample`）。

## 5. ID参照ルール

### 5.1. 正規IDとローカル参照

正規IDは、`クイックサマリー（要点）` の形式どおりの、省略のない ID である。

| 書く場所                                    | 書き方                                                                                               |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 文書自身の `id`                             | 正規IDを書く                                                                                         |
| 本文の wikilink（`[[id]]`）                 | 参照先の正規IDを書く。同一プロジェクト内でも `<project-id>:` を省略しない                            |
| メタ情報の参照フィールド（`based_on` など） | 参照先の正規IDを書く。同一プロジェクトの文書に限り、`<project-id>:` を省略したローカル参照を許可する |

型の文書は、所有元を曖昧にしないため、どの場所でも authority 付きの正規IDで参照する。

```yaml
---
specdojo:
  id: "prj-0001:prj-charter"
  based_on:
    - "prj-overview" # 同一プロジェクト: prj-0001:prj-overview として解決
    - "prj-0002:prj-overview" # 他プロジェクト: 省略できない
    - "sysd-index" # プロダクト文書: namespace を持たない
---
```

### 5.2. 参照解決ルール

`based_on` の値は次のとおり解決する。

- コロンを含む値は、その ID の文書だけを探す。
- コロンを含まない値は、次の順に探し、最初に一致したものに解決する。
  1. 参照元のプロジェクトの成果物カタログにある同じ `local_id` の成果物
  2. 参照元のプロジェクトの文書（`<project-id>:<参照値>`）
  3. 参照値と同じ ID の文書（プロダクト文書）
- どれにも一致しない値は、`specdojo catalog validate` がエラーにする。

| 参照値                        | 参照元          | 解決結果                                                                        |
| ----------------------------- | --------------- | ------------------------------------------------------------------------------- |
| `prj-overview`                | `prj-0001` 配下 | `prj-0001:prj-overview`                                                         |
| `prj-0002:prj-overview`       | 任意            | `prj-0002:prj-overview`                                                         |
| `specdojo:track-design-guide` | 任意            | `specdojo:track-design-guide`                                                   |
| `sysd-index`                  | `prj-0001` 配下 | `prj-0001` に同名がなければプロダクト文書の `sysd-index`                        |
| `cdfd-sales`                  | `prj-0001` 配下 | `prj-0001` に現状定義の `cdfd-sales` があれば `prj-0001:cdfd-sales`（警告なし） |

プロジェクトに同名の文書がある場合、`based_on` からプロダクト文書の側を指す書き方はない。プロダクト文書の側を示すときは、本文に wikilink（例: `[[cdfd-sales]]`）を書く。

多言語文書の解決は `多言語文書のID方針（言語スコープ）` に従う。

### 5.3. 生成物・検証結果での参照

生成物や検証結果では、省略参照を解決した正規IDを出力する。例えば、人が `prj-overview` と書いた参照は `prj-0001:prj-overview` と出力する。

## 6. ファイル命名ルール

### 6.1. 基本方針

- 成果物文書のファイル名は、`local-id` と一致させることを既定とし、推奨する。想定する例外は `日本語ファイル名の例外運用` と `連番プレフィックス（任意）` とする。
- 型の文書のファイル名は、`local-id` と一致させる。
- ファイル名には namespace を含めない。
- 1ファイルは1ドキュメントIDと対応させる。

パスと機械識別子では `specifications` を `specs` と表記する。これは標準用語として認める限定的な短縮であり、`requirements`、`criteria`、`architecture`、`interface`、`operations` は短縮しない。文書タイトルと英語名称では `Specifications` を使用する。

```text
business-specs
external-interface-specs
test-specs
```

`business-specifications`、`external-if-specs`、`test-specifications` のように完全形と別の短縮を混在させない。

### 6.2. ファイル名の基本構成（推奨）

```text
<local-id>.md
<local-id>.yaml
```

例:

| 種別             | ドキュメントID                          | 既定のファイル名                    |
| ---------------- | --------------------------------------- | ----------------------------------- |
| プロダクト文書   | `sysd-index`                            | `sysd-index.md`                     |
| プロジェクト文書 | `prj-0001:prj-overview`                 | `prj-overview.md`                   |
| 成果物カタログ   | `prj-0001:dct-index`                    | `generated/dct-index.md`            |
| プロジェクト文書 | `prj-0001:sch-track-project-definition` | `sch-track-project-definition.yaml` |

### 6.3. namespace とディレクトリの関係

プロジェクト文書の namespace は、ファイル名ではなくディレクトリで表現する。型の文書の配置は `型の文書のID` に従う。

例:

```text
docs/ja/projects/prj-0001/prj-overview.md
```

frontmatter:

```yaml
---
specdojo:
  id: "prj-0001:prj-overview"
  type: project
  status: draft
---
```

NG:

```text
prj-0001:prj-overview.md
```

### 6.4. 日本語ファイル名の例外運用

日本語ファイル名は、以下のような理由がある場合に例外として許可する。

- 対外配布
- 業務部門レビュー
- 非エンジニア向け共有
- 可読性を最優先する成果物

日本語ファイル名を使用する場合も、frontmatter の `id` は必ず保持する。例えば `プロジェクト概要.md` の `id` は `prj-0001:prj-overview` のままとする。

### 6.5. suffix 表記ルール（ファイル名）

日本語ファイル名運用では、次を推奨する。

| 対象      | 推奨                                        |
| --------- | ------------------------------------------- |
| `-index`  | suffix を付けず、自然な日本語タイトルにする |
| `-common` | 識別性のため `-共通` を付けてよい           |
| 個別文書  | `<系列名>-<対象名>.md` とする               |

例:

| ドキュメントID          | 既定ファイル名             | 日本語ファイル名例                           |
| ----------------------- | -------------------------- | -------------------------------------------- |
| `mip-index`             | `mip-index.md`             | `移行計画.md`                                |
| `mtp-index`             | `mtp-index.md`             | `移行テスト計画.md`                          |
| `mtp-cutover-rehearsal` | `mtp-cutover-rehearsal.md` | `移行テスト計画-カットオーバーリハーサル.md` |
| `bdd-common`            | `bdd-common.md`            | `業務データ辞書-共通.md`                     |

### 6.6. 連番プレフィックス（任意）

並び順が重要であれば、ファイル名またはディレクトリ名に `010-` 等の連番を付けてよい。

ただし、連番はIDには含めない。

OK:

```text
010-project-definition/prj-overview.md
```

NG:

```yaml
id: "prj-0001:010-prj-overview"
```

## 7. IDとファイル名の対応ルール

すべての対象文書は、メタ情報として `id` を保持する。置き場所は形式で分かれ、[[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] を正本とする。

| 形式                                         | `id` の置き場所              |
| -------------------------------------------- | ---------------------------- |
| Markdown                                     | frontmatter の `specdojo.id` |
| 独立 YAML データファイル                     | トップレベルの `id`          |
| OpenAPI / AsyncAPI 形式の YAML（`ifx-*` 等） | `x-spec-meta` の `id`        |

## 8. 参照構造ルール

| 種別   | 構造的参照                  |
| ------ | --------------------------- |
| index  | index ⇄ 下位（term）        |
| common | 他 → common（構造親子なし） |

運用ルール:

- 個別文書は、必要に応じて `-index` を参照して共通方針・全体基準の重複を避ける
- 作成時の根拠は `based_on`、要求・仕様・テスト・実装の意味付き関係は `relations.satisfies` / `relations.verifies` / `relations.implements` を使用する
- トレース表はID参照から導出する派生ビューとし、独立した手編集のSSOTにしない

## 9. IDの変更・置換ルール

- IDは原則変更不可とする。変更が必要な場合は、新IDを作成し、旧IDとの関係を `supersedes` に記載する
- ID変更後も、既存参照の移行が完了するまで旧IDとの関係を追跡可能にする
- 呼び方や置き場所を変えたいだけなら `経路A: ファイル名のみの変更（表示改善・構成変更）`、文書を作り直したいなら `経路B: 新IDへの切替（文書の再定義・分割・統合）` に従う

例:

```yaml
supersedes:
  - "ifx-api-inventory"
```

### 9.1. 経路A: ファイル名のみの変更（表示改善・構成変更）

用語や置き場所を変えたいだけで、文書としての同一性が変わらない場合に使う。`id`（成果物カタログでは `local_id`）を変更しないため、Schedule のタスクIDにも影響しない、最も影響範囲が小さい経路である。

1. `id`（成果物カタログのエントリなら `local_id`）は変更しない。
2. ファイルは `git mv` でリネームし、履歴を保持する。
3. 成果物カタログ（`dct-*.yaml`）の該当エントリは `path` だけを新しいファイル名に更新し、`local_id` は変更しない。
4. Schedule（`sch-strategy-<track>.yaml` / `sch-track-<track>.yaml`）は変更不要（`local_id` が不変のため、タスクIDも変わらない）。
5. wikilink は `[[id|新しい表示名]]` の表示名部分だけを更新する（id 自体は変わらないためリンク解決は保たれる）。
6. SpecDojo 本体リポジトリだけで行う: sidebar 設定（`packages/docs-site/.vitepress/sidebar-config.ts` の `PRODUCT_FILE_MENU` / `PROJECTS_FILE_MENU`）のキーを新しいファイル名（拡張子なし）に更新し、表示名も合わせる。
7. `変更後の確認` を行う。

### 9.2. 経路B: 新IDへの切替（文書の再定義・分割・統合）

文書として作り直したい、または新IDを別立てしたい場合に使う。成果物カタログで Schedule によりタスク化されている deliverable の場合、タスクIDは `local_id` から生成されるため、`local_id` を変更すると生成元が変わり、既存の完了実績とは切り離された新規タスクチェーン（フルフェーズの再展開）が生成される点に注意する。

1. 旧IDの成果物カタログエントリ（`local_id` / `path` / `done_criteria` など）は削除せず維持する。すでに Schedule に焼き込まれた過去のタスクIDの参照整合性を保つため。
2. 新しい `local_id` で成果物カタログへ新規エントリを追加し、新しいファイルを正本にする。
3. 新ファイルの frontmatter に `supersedes: [<旧id>]` を設定する。
4. 旧ファイルは `status: deprecated` にし、新IDへの移行を示す最小限の内容（H1 と移行先への案内）へ縮小する。物理配置を移す場合は「`trash` ディレクトリへの移動」の手順を使う。
5. 旧IDの実績を新 `local_id` へ引き継ぐ場合は、Schedule 戦略（`sch-strategy-<track>.yaml`）の `initial_state.completed_deliverables` に新 `local_id` を登録する。これにより新 `local_id` はフルフェーズのタスクチェーンを再生成せず、完了済みを示す単一の軽量タスクだけが生成される（フィールド定義は `sch-strategy.schema.yaml` の `initial_state`、運用の考え方は [[specdojo:schedule-design-guide|Schedule設計ガイド]] を参照）。
6. 旧IDを参照している既存の wikilink・成果物カタログの `depends_on` は、順次新IDへ更新する。旧IDのまま残しても Schedule 上は解決できるが、今後の主参照は新IDに揃えるのが望ましい。
7. Schedule でタスク化している場合は、`specdojo build --only schedule --track <track> --force` → `specdojo exec refresh` の順で再生成する。
8. `変更後の確認` を行う。

### 9.3. `trash` ディレクトリへの移動

`status: deprecated` にした成果物ファイルを、通常の成果物と混在させたままにすると、ディレクトリを一覧したときに現行文書と誤認されやすい。`id` は変更しない配置変更（経路A の一種）として、`trash` ディレクトリへ移す。

- 置き場所は `docs/ja/product/trash/`（プロダクト文書）または `docs/ja/projects/<project-id>/trash/`（プロジェクト文書）とする。設定の `base_path` が `docs/ja/projects/` の外にあるプロジェクトの文書は `<base_path>/trash/` に、`docs/<locale>/projects/` の下にあるときの `docs/<locale>/product/` の文書は `docs/<locale>/product/trash/` に置く。連番プレフィックスは付けない。
- 移動には専用コマンド `specdojo deliverable trash --project <project-id> --local-id <local-id>` を使う。`--dry-run` で移動計画だけ確認できる。
- このコマンドは、成果物カタログ（`dct-*.yaml`）中の該当エントリを検出し、`git mv` でファイルを移動したうえで、そのエントリの `path` フィールドだけを、リポジトリのルートを起点にした新しいパス（先頭が `/`）へ書き換える（`local_id` は変更しないため、他のフィールドや YAML 中のコメント・整形はそのまま残る）。
- `status` の変更はコマンドの対象外である。`status: deprecated` への変更は経路B の手順（または該当文書の finalize/確定手順）で別途行う。コマンドは `specdojo.status` が `deprecated` でない場合に警告を出すのみで、値は書き換えない。
- 対象の文書が、上の置き場所のある `product/` の下にもプロジェクトの下にもない場合はエラーで終了する（対象外の配置）。
- カタログの `path` が `<repo>:docs/ja/product/...` の形の文書（別リポジトリ構成のプロダクト文書）も、エラーで終了する。対象のリポジトリで `docs/ja/product/trash/` へ `git mv` し、カタログの `path` を移動先の `<repo>:` 付きのパスに更新する。

```sh
specdojo deliverable trash --project prj-0001 --local-id cdfd-deprecation --dry-run
specdojo deliverable trash --project prj-0001 --local-id cdfd-deprecation
```

### 9.4. 変更後の確認

どの経路でも、次の順に実行し、期待する結果になることを確認する。

| 順  | コマンド                      | 実行するリポジトリ             | 期待する結果                                                          |
| --- | ----------------------------- | ------------------------------ | --------------------------------------------------------------------- |
| 1   | `specdojo build --only index` | すべて                         | ID の重複エラーがない                                                 |
| 2   | `specdojo catalog validate`   | 成果物カタログを持つリポジトリ | `path`・`depends_on`・`based_on` のエラーがない                       |
| 3   | `npm run lint:md`             | 同名の script を持つリポジトリ | Markdown の記法のエラーがない                                         |
| 4   | `npm run lint:fm`             | 同名の script を持つリポジトリ | Frontmatter のエラーがない                                            |
| 5   | `npm run docs:build`          | SpecDojo 本体リポジトリだけ    | ビルドが成功し、変更した文書への `unresolved wikilink` の警告が出ない |

経路B では、旧IDの wikilink（`[[<旧id>`）を検索し、意図して残す参照だけが残っていることも確認する。

## 10. 禁止事項

| パターン                                            | 理由                                                                            |
| --------------------------------------------------- | ------------------------------------------------------------------------------- |
| `Order_API_v1`                                      | 大文字・アンダースコア・記号                                                    |
| `create-order-api`                                  | 動詞主導                                                                        |
| `sf-list`                                           | 一覧・入口は `index` を使う                                                     |
| `bdd-main`                                          | 役割が曖昧                                                                      |
| `ifx-inventory-api`                                 | kind は prefix 直後に置く                                                       |
| `product:sf-index`                                  | プロダクト文書の配置先が1つのプロダクトに対応するため、product namespace は不要 |
| `prj-overview` を複数プロジェクトの正本IDとして使う | プロジェクト間で衝突する                                                        |
| `prj-0001-prj-overview`                             | project-id と local-id の境界が曖昧                                             |
| `prj-0001:010-prj-overview`                         | 表示順をIDに含めている                                                          |
| `prj-0001:prj-overview-draft`                       | 状態をIDに含めている                                                            |
| `prj-0001:prj-overview.md`                          | ファイル名に namespace を含めている                                             |
| `specdojo-waza-guide`                               | authority と local-id の境界が曖昧。`specdojo:waza-guide` とする                |

## 11. 運用指針

- 命名に迷ったら「これは何についての文書か？」を名詞で考える。
- 本書の規則に合わない既存文書は、段階的に移行する。

## 12. 用語の対応表

日本語の用語と英語の予約語は、次の表のとおり対応させる。

### 12.1. 予約語と日本語名称との対応

| 予約語         | 日本語名称       | 意味・役割                         |
| -------------- | ---------------- | ---------------------------------- |
| **index**      | **入口（全体）** | 系列の入口（要点SSOT＋関連リンク） |
| **common**     | **共通**         | 横断的・共有定義                   |
| **guide**      | **ガイド**       | 案内・読み物・使い方               |
| **standard**   | **標準**         | 判断や検証の基準となる規約         |
| **reference**  | **リファレンス** | 一覧・比較・値の参照               |
| **philosophy** | **考え方**       | 規約の前提となる方針・概念         |
| **rulebook**   | **作成ルール**   | 成果物の構成・記述規則             |
| **recipe**     | **作成手順**     | 成果物を作る手順と判断の進め方     |
| **sample**     | **記述例**       | 完成した成果物の具体例             |
| **template**   | **雛形**         | 成果物を書き始めるための構造       |

## 13. 主要な英語用語と日本語用語との対応

要求（need）・要件（requirement）・仕様（specification）・設計（design）・実装（implementation）の意味は、[[specdojo:needs-to-implementation-philosophy|要求から実装までの考え方]] を正本とする。ほかの用語は次の表のとおり対応させる。

| 英語用語                | 日本語用語   | 意味                                       |
| ----------------------- | ------------ | ------------------------------------------ |
| **definition**          | **定義**     | 世界の言葉・概念（正誤や合否を判定しない） |
| **constraint**          | **制約**     | 設計・実装に課される制限条件               |
| **acceptance criteria** | **受入条件** | 利用者視点での合格基準                     |

## 14. ドキュメント種別とプレフィックスの対応表

表は主な種別を示し、すべての種別を網羅しない。表にない種別の prefix と、文書を分割するときの命名は、対応する rulebook の `ファイル命名・ID規則` を正本とする。

### 14.1. プロジェクト関係ドキュメント

<!-- prettier-ignore -->
| 種別 | English | prefix | local-id例 | プロジェクト文書ID例 |
| --- | --- | --- | --- | --- |
| 事実の台帳 | Fact Ledger | prj- | prj-fact-ledger | prj-0001:prj-fact-ledger |
| プロジェクト概要 | Project Overview | prj- | prj-overview | prj-0001:prj-overview |
| プロジェクト憲章 | Project Charter | prj- | prj-charter | prj-0001:prj-charter |
| ステークホルダー登録簿 | Stakeholder Register | prj- | prj-stakeholder-register | prj-0001:prj-stakeholder-register |
| プロジェクトスコープ | Project Scope | prj- | prj-scope | prj-0001:prj-scope |
| 成功条件・受入条件 | Success Criteria and Acceptance Criteria | prj- | prj-success-criteria-and-acceptance-criteria | prj-0001:prj-success-criteria-and-acceptance-criteria |
| 成果物カタログ | Deliverables Catalog | dct- | dct-index, dct-project-definition | prj-0001:dct-index, prj-0001:dct-project-definition |
| プロジェクト課題と解決アプローチ | Project Issues and Approach | prj- | prj-issues-and-approach | prj-0001:prj-issues-and-approach |
| 前提・制約・依存 | Assumptions, Constraints, and Dependencies | prj- | prj-assumptions-constraints-dependencies | prj-0001:prj-assumptions-constraints-dependencies |
| 代替案の比較 | Comparison of Alternatives | prj- | prj-comparison-of-alternatives | prj-0001:prj-comparison-of-alternatives |
| 現状定義 | Current State Definition | - | cdfd-sales | prj-0001:cdfd-sales |
| 影響調査 | Impact Analysis | imp- | imp-business, imp-business-pjr-0001 | prj-0001:imp-business, prj-0001:imp-business-pjr-0001 |
| プロジェクトマネジメント計画 | Project Management Plan | pm- | pm-plan | prj-0001:pm-plan |
| スケジュール | Schedule | sch- | sch-milestones, sch-defaults, sch-track-project-definition, sch-strategy-project-definition | prj-0001:sch-track-project-definition |
| トラック順序計画 | Timeline | tml- | tml-index | prj-0001:tml-index |
| エージェント実行戦略 | Exec Strategy | exec-strategy- | exec-strategy-launch | prj-0001:exec-strategy-launch |
| コミュニケーション計画 | Communication Plan | pm- | pm-communication-plan | prj-0001:pm-communication-plan |
| 品質管理計画 | Quality Management Plan | pm- | pm-quality-management-plan | prj-0001:pm-quality-management-plan |
| リスク登録簿 | Risk Register | pm- | pm-risk-register | prj-0001:pm-risk-register |
| 課題ログ | Issue Log | pm- | pm-issue-log | prj-0001:pm-issue-log |
| 変更要求ログ | Change Request Log | pm- | pm-change-request-log | prj-0001:pm-change-request-log |
| 決定ログ | Decision Log | pm- | pm-decision-log | prj-0001:pm-decision-log |
| プロジェクト登録簿 | Project Register | pjr- | pjr-index, pjr-0001-auth | prj-0001:pjr-index, prj-0001:pjr-0001-auth |
| 進捗レポート | Progress Report | pr- | pr-2026-03-01-01 | prj-0001:pr-2026-03-01-01 |
| 議事録 | Meeting Minutes | mm- | mm-2026-03-01-01 | prj-0001:mm-2026-03-01-01 |
| 体制・RACI | Organization and RACI | pm- | pm-organization | prj-0001:pm-organization |
| トレーサビリティ（要求→仕様） | Requirements Traceability (Requirements to Specs) | trc- | trc-requirements-to-specs | prj-0001:trc-requirements-to-specs |

エージェント実行戦略と決定ログは、対応する rulebook が無いため、prefix と local-id はこの表に従う。

現状定義は専用prefixを設けず、`040-current-state/` 配下に必要なプロダクト文書を同じ local-id で配置する。

影響調査は、影響を調べる場面で置き場と名前を分ける。`<area>` は `business`・`data`・`interface`・`operations` のいずれかとし、置き場は `docs/ja/projects/<project-id>/` からの相対パスで示す。

<!-- prettier-ignore -->
| 場面 | 置き場 | ファイル名 | 文書ID | 追補文書の文書ID |
| --- | --- | --- | --- | --- |
| プロジェクト全体の導入・変更 | `050-impact-analysis/` の直下 | `imp-<area>.md` | `<project-id>:imp-<area>` | `<project-id>:imp-<area>-<term>` |
| 個別の変更要求 | `050-impact-analysis/pjr-xxxx-<topic>/` | `imp-<area>-pjr-xxxx.md` | `<project-id>:imp-<area>-pjr-xxxx` | `<project-id>:imp-<area>-pjr-xxxx-<term>` |

- `pjr-xxxx-<topic>` は、変更要求の個票のファイル名から拡張子を除いた名前とする。文書IDとファイル名には、後から変わり得る `<topic>` を含めない。
- プロジェクト全体の追補文書の `<term>` は `pjr-` で始めない。
- 変更要求の個票を参照するときは、topic まで含む正式なID（`<project-id>:pjr-xxxx-<topic>`）を使う。topic のない `pjr-xxxx` は文書の索引で解決できない。

### 14.2. プロダクト関係ドキュメント

<!-- prettier-ignore -->
| 種別 | English | prefix | 例 |
| --- | --- | --- | --- |
| 概念データフロー図 | Conceptual Data Flow Diagram | cdfd- | cdfd-overview, cdfd-sales |
| 概念データフロー図（ユースケース別） | Conceptual Data Flow Diagram (Use Case) | cdfd-uc- | cdfd-uc-credit-sales, cdfd-uc-replenishment |
| 概念クラス図 | Conceptual Class Diagram | ccd- | ccd-customer |
| 業務データ辞書 | Business Data Dictionary | bdd- | bdd-common, bdd-sales |
| 概念データストア定義 | Conceptual Data Store Definition | cdsd- | cdsd-common, cdsd-sales |
| 保管場所定義 | Storage Location Definition | sld- | sld-common, sld-sales |
| ステータス定義（状態一覧・状態遷移図） | Status Definition | stsd- | stsd-product |
| 分類一覧 | Code Table | cdt- | cdt-product |
| 業務プロセス仕様 | Business Process Specification | bps- | bps-order-flow |
| ビジネスルール | Business Rule | br- | br-discount |
| 画面仕様 | UI Specification | uis- | uis-order-edit |
| CLI仕様 | CLI Specification | clis- | clis-exec-commands |
| 帳票仕様 | Business Document Specification | bds- | bds-order-summary |
| システム化機能 | System Function | sf- | sf-index, sf-product-register |
| 業務イベント仕様 | Business Event Specification | bes- | bes-index, bes-order-approved |
| 業務受入条件 | Business Acceptance Criteria | bac- | bac-order-approved |
| 用語集 / 用語 | Glossary / Term | gl- / tm- | gl-sales / tm-reorder-point |
| 外部システムI/F | External System Interface | ifx- | ifx-index |
| 外部API仕様 | External API Specification | ifx-api- | ifx-api-inventory |
| 外部ファイル連携仕様 | External File Exchange Specification | ifx-file- | ifx-file-order |
| 外部メッセージ仕様 | External Message Specification | ifx-msg- | ifx-msg-stock-changed |
| 外部コマンド連携仕様 | External Command Interface Specification | ifx-cmd- | ifx-cmd-supplier-order |
| コンテキスト図 | Context Diagram | cxd- | cxd-customer |
| コンテナ図 | Container Diagram | cnd- | cnd-customer |
| コンポーネント図 | Component Diagram | cpd- | cpd-inventory |
| インフラ構成図 | Infrastructure Diagram | ifd- | ifd-index |
| 技術スタック定義 | Technology Stack Definition | tsd- | tsd-index |
| システム設計-全体構成 | System Design Index | sysd- | sysd-index |
| システム設計-重要フロー | System Design Critical Flows | sysd- | sysd-critical-flows |
| システム設計-横断ルール | System Design Cross-cutting Policy | sysd- | sysd-cross-cutting-policy |
| デザインシステム | Design System Specification | dss- | dss-common, dss-store-gui |
| 非機能要件 | Non-Functional Requirements | nfr- | nfr-performance |
| システム受入条件 | System Acceptance Criteria | sac- | sac-performance |
| テスト（Contract-Based Testing） | Contract-Based Testing | cbt- | cbt-policy, cbt-contracts, cbt-consistency, cbt-smoke, cbt-test-code |

### 14.3. 移行関係ドキュメント

<!-- prettier-ignore -->
| 種別 | English | prefix | 例 |
| --- | --- | --- | --- |
| 移行計画 | Migration Plan | mip- | mip-index |
| データ移行設計 | Data Migration Design | dmd- | dmd-index, dmd-order-data |
| 移行テスト計画（リハーサル計画） | Migration Test Plan | mtp- | mtp-index, mtp-cutover-rehearsal |
| カットオーバー計画（本番切替手順） | Cutover Plan | cop- | cop-index, cop-cutover-runbook |
| 運用切替計画（ハイパーケア含む） | Operations Transition Plan | otp- | otp-index |

### 14.4. 運用関係ドキュメント

<!-- prettier-ignore -->
| 種別 | English | prefix | 例 |
| --- | --- | --- | --- |
| 運用方針・設計 | Operations Policy and Design | opd- | opd-index, opd-monitoring |
| 運用手順 | Operations Runbook | opr- | opr-index, opr-incident, opr-backup-restore |
