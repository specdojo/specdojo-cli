---
specdojo:
  id: specdojo:rulebook-authoring-standard
  type: standard
  status: ready
---

# Rulebook 記述標準

Rulebook Authoring Standard

`docs/ja/specdojo/rulebooks/` 直下と `docs/ja/specdojo/rulebooks/<authority>/` 配下の各 `*-rulebook.md` が従うべき章立て・記述ルール・Frontmatter 規約・禁止事項・運用ルールを定義します。Frontmatter の共通原則は [document-metadata-standard.md](document-metadata-standard.md) に従い、機械検証は参照スキーマに従います。

## 1. 適用範囲

- 対象: `docs/ja/specdojo/rulebooks/` 直下と `docs/ja/specdojo/rulebooks/<authority>/` 配下のすべての `*-rulebook.md`
- 目的: 章構成・見出しレベル・記述品質・Frontmatter を統一し、参照・保守を容易にする
- Frontmatter 共通原則: [document-metadata-standard.md](document-metadata-standard.md)
- 参照スキーマ: [rulebook-frontmatter.schema.yaml](../../../specdojo/schemas/v1/rulebook-frontmatter.schema.yaml)
- ファイル名・ID 規則: [docs-structure-guide.md](../guides/docs-structure-guide.md)

## 2. 見出しレベルと章番号の原則

- `#` はタイトルのみ。章は `##` から開始する。
- 章番号は 1 始まりの連番。スキップしない（例: `## 1.`, 次は `## 2.`）。
- 章番号末尾には必ず `.` を付ける。
- 章への参照は章番号ではなく章タイトルで記載する（例: `本文構成（標準テンプレ）`）。
- タイトル直下に **英語名（1行）** を置き、その直下に **目的・概要（1〜3文）** を置く。

## 3. Frontmatter 規約

- ファイル名は `<prefix>-rulebook.md` とする。
- `id` / `type` / `status` を必須とし、共通原則は [document-metadata-standard.md](document-metadata-standard.md) に従う。
- `type` は `rulebook` 固定とする。
- `deliverable_type` は必須とし、扱う成果物の `type` を一つ宣言する。値の意味は [[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] に従う。`template` / `sample` は成果物の分類ではないため宣言しない。
- `id` はauthority、英小文字・数字・ハイフンで構成し、一意にする（正確な制約は参照スキーマに従う）。
- `status` は `draft` / `ready` / `deprecated` のいずれかとする。

| 項目               | 必須 | 説明                                                                                                                                    |
| ------------------ | ---- | --------------------------------------------------------------------------------------------------------------------------------------- |
| id                 | ○    | 同梱は `specdojo:<prefix>-rulebook`、利用者作成は `<kata_authority>:<prefix>-rulebook` 形式の一意 ID                                    |
| type               | ○    | `rulebook` 固定                                                                                                                         |
| `deliverable_type` | ○    | 成果物の種別。`project` / `requirement` / `glossary` / `flow` / `rule` / `data` / `ui` / `api` / `architecture` / `test` / `operations` |
| status             | ○    | `draft` / `ready` / `deprecated`                                                                                                        |
| target_format      | 任意 | 対象ドキュメントのフォーマット（`yaml` / `json` / `markdown`）                                                                          |
| recipe             | 任意 | 対応する recipe の完全 ID、`undecided`、`not-needed`                                                                                    |
| sample             | 任意 | 対応する sample の完全 ID または ID 配列、上記2状態                                                                                     |
| template           | 任意 | 対応する template の完全 ID、`undecided`、`not-needed`                                                                                  |
| based_on           | 任意 | 上位規約や根拠ドキュメント                                                                                                              |
| supersedes         | 任意 | 置き換え関係                                                                                                                            |

- `target_format` が未記載の場合は markdown を対象とみなす。
- `deliverable_type` は format・成熟度によらず全 rulebook に必要とする。index は扱う内容で分類し、`project` はプロジェクトの管理文書に限る。Mermaid など `includes` で適用される記法部品も、扱う成果物の種別を宣言する。
- `lint:fm` は Markdown 成果物・sample・テンプレートの生成物 Frontmatter（`frontmatter_template`）を、主 rulebook の宣言と照合する。テンプレート自身の `type: template` は照合しない。宣言との不一致、宣言欠落、参照の解決不能・曖昧さはエラーとし、不一致には宣言値を示す。YAML 成果物・sample とテンプレートの `metadata_template` は YAML schema 検証時に同じ宣言と照合し、外部形式の `x-spec-meta` も対象とする。構造検証を省略する指示でも照合は省略しない。YAML の表示用ページは正本の `type` を引き継ぎ、`lint:fm` の照合対象とする。
- `recipe` / `sample` / `template` は要否と所在の正本であり、`undecided` は要否未判断、項目省略は必要だが未整備、完全 ID は必要かつ整備済み、`not-needed` は不要を表す。
- 完全 ID は `fully-guided` / `recipe-guided` の plan 生成で参照先パスの解決に使う（rulebook を参照ハブとする）。命名規約に従う場合も明示的に宣言し、宣言された参照先ファイルが存在しないと `exec validate` が警告する。`sample` の拡張子は `target_format` に従う。
- 同じ rulebook 系統に複数の完成例がある場合、`sample` を ID 配列で宣言する。配列の先頭を既定例として使う。
- 機械検証は [rulebook-frontmatter.schema.yaml](../../../specdojo/schemas/v1/rulebook-frontmatter.schema.yaml) を SSOT とする。

記述例:

```yaml
---
specdojo:
  id: specdojo:imp-business-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
---
```

## 4. 標準章構成（`*-rulebook.md`）

章構成は以下を原則とする。不要な章は省略可だが、省略理由を記載することを推奨する。

| 章番号 | 章タイトル            | 必須     | 説明                                                                                                                                      |
| ------ | --------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 1      | 全体方針              | ○        | 目的・適用範囲・記載レベルの方針をまとめる                                                                                                |
| 2      | 位置づけ系の章        | 任意     | 名前は `章の名前` の 3 つから中身に合わせて選ぶ（`位置づけと用語定義`・`位置づけ`・`用語定義`）。規則は置かず、本文要件か記述ガイドに置く |
| 3      | ファイル命名・ID規則  | ○        | id / ファイル名 / 命名規則                                                                                                                |
| 4      | 推奨 Frontmatter 項目 | 任意     | 型に固有の項目（形は `推奨 Frontmatter 項目の章の形` に従う）                                                                             |
| 5      | 本文要件              | ○        | 各章・キーの目的、必須・任意、記述規約。template 未整備系統では開始時の参考となる本文構成も扱う                                           |
| 6      | 記述ガイド            | ○        | 各章の書き方、推奨表、例など                                                                                                              |
| 7      | 禁止事項              | ○        | してはいけない記述、スキーマ違反など（形は `禁止事項の章の形` に従う）                                                                    |
| 8      | サンプル              | 経過措置 | 完成例は sample へ外出しする。既存 rulebook の外出しが完了するまでの経過措置として、最小例だけを自己完結したコードブロックで埋め込む      |

補足:

- template を文書 ID で宣言する系統では、見出し順・表・記入欄の骨組みを template の正本とし、rulebook の本文要件には各章・キーの目的、必須・任意、記述規約を残す。同じ見出しの羅列を転載しない。
- `template: not-needed`、`template: undecided`、template 項目省略の系統では、成果物の内容要件を判断できるよう、本文要件に必要な章・キーと必須・任意を記載する。
- 記述ガイドには、章ごとの書き方と例（表・サンプル）を置き、重複を避けるため共通事項は上位（index）を SSOT とする方針を記載する。
- sample / recipe / template との対応関係は Frontmatter の `sample` / `recipe` / `template` だけで示す。本文にリンク章（`サンプル` / `作成レシピ` / `テンプレート`）や wikilink を置かない。fully-guided 実行では rulebook / recipe / sample の参照先を Frontmatter から解決して plan へ注入し、template は読み込まないため、本文中のリンクは参照手段として働かない。
- **完成例の正本は sample とする。** 新規作成および改訂では、完成例を `<prefix>-sample` へ置き、rulebook へ再掲しない。同じ完成例を 2 箇所に持つと、本文要件を変えたときに片方が取り残される。
- `サンプル` 章は経過措置である。`xep-fully-guided-template.md` は Frontmatter の `sample` で宣言された sample を読み込むため、完成例は sample から参照できる。外出しが済むまでは、**形式の輪郭が伝わる最小例**に限って残してよい。完成例を丸ごと埋め込まない。
- 既存 rulebook の `サンプル` 章は、少数の rulebook で試行して plan の肥大化と grade の finding を確認したうえで、残りを段階的に外出しする。個別の改訂で先行して削除しない。
- 用語定義は、ドメイン固有語や同じ語に複数の解釈がある場合だけ置く。本文要件や記述ガイドで見出し・用語の意味を十分に定義できる場合は、重複を避けて用語定義を省略する。

### 4.1. 章の名前

- 2 章の名前は中身に合わせて次の 3 つから選ぶ。
  - `位置づけと用語定義`: 他の文書との関係と用語の定義の両方を書く。
  - `位置づけ`: 他の文書との関係だけを書き、用語定義を置かない。
  - `用語定義`: 他の文書との関係を書かず、用語の定義だけを置く。
- 2 章には規則（どう書くか）を置かない。規則は本文要件か記述ガイドに置く。
- 本文の要件の章の名前は `本文要件` とする。ほかの名前（`本文構成（標準テンプレ）` など）は使わない。
- 推奨 Frontmatter 項目の章の名前は `推奨 Frontmatter 項目` の 1 つとする。

### 4.2. 推奨 Frontmatter 項目の章の形

- 章の冒頭の 1 文で、共通の項目（`id`・`type`・`status` など）の型・許可値・必須は [[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] と `deliverable-frontmatter.schema.yaml` を正本とすると参照する。共通の項目を表に載せない。
- Markdown の型は、表の列を「項目・値・必須・説明」とし、行は次の 3 種類だけにする。
  - `type` の値
  - `rulebook` の ID
  - その型で使う任意の項目とその関係
- 記法の型（主の rulebook の `includes` から適用する rulebook）は表を置かず、成果物の `rulebook` は主の rulebook に従うと 1 文で書く。
- 独立 YAML の型は、メタデータをルートに置く旨を 1 文で示したうえで、同じ列の表に固有の必須キーも含める。

### 4.3. 禁止事項の章の形

- 表にし、列は「禁止事項・理由」とする。1 行に 1 つの禁止事項と、その理由を書く。

## 5. 記述ガイド

- 各章は「何を定義する章か」が判定できる粒度で記述する。
- `本文要件` には、対象ドキュメントの各章・キーが担う目的と必須・任意を明示する。template 宣言済みの場合は骨組みを重複記載しない。
- `記述ガイド` には、章ごとの書き方、推奨表、記載例を置く。
- 文書の位置づけは「誰がどの利用場面で何を判断するか」ではなく「どの利用場面で何を判断するための文書か」で書く。
- 本文要件に、成果物の本文で文書を作る・確かめる・承認する役割の割り当てや、承認の範囲・留保・差し戻しなどの進み具合を求めない。承認と留保は登録簿の個票で追う。RACI・体制・利用者の接点・業務の担当など、文書の中身として役割を扱う系統は対象外とする。
- 共通事項は上位ドキュメントを SSOT とし、重複記載を避ける。
- 用語はファイル内で統一し、`index` / `overview` などの命名ゆれを持ち込まない。
- 用語定義を置く場合は、本文構成の見出し名や記述ガイドを単に言い換えて重複させない。重複になる場合は用語定義を省略する。
- `推奨 Frontmatter 項目` の記述は [document-metadata-standard.md](document-metadata-standard.md) に従う。
- 成果物の改訂・廃止、置き換え（`supersedes`）、非推奨化（`deprecated`）、および参照元（一覧・プロセス・データ・実装・テスト）への影響追跡と担当 Role code の記載要件は、[[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] の「文書の改訂・廃止とライフサイクル変更管理」に従う。各 rulebook は自系統の成果物における具体的な追従対象と役割分担を定義する。
- `ファイル命名・ID規則` は [docs-structure-guide.md](../guides/docs-structure-guide.md) に従う。
- `target_format` がある場合は、本文ルール・記述例を対象フォーマットに合わせる。未記載の場合は markdown を対象とみなす（`Frontmatter 規約` 参照）。
- `target_format: yaml` / `json` の場合は、Frontmatter と同等の先頭メタ項目、ルートキー、必須キー、型制約を実装可能な粒度で定義する。
- 未確定事項や仮置き情報は、本文中に次の共通ラベルで記述する。
  - _TODO_: 後で人または生成 AI が確認・追記・修正する必要がある事項
  - _UNDECIDED_: 情報不足ではなく、意思決定が未了で未確定の事項
  - _ASSUMPTION_: 現時点で仮置きしている前提・仮説
  - `_CONTEXT_:`: 下書きへの指示。記法と反映・記録は [[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] の「文脈の目印」に従う。
- `サンプル` 章を置く場合は、最小例をコードブロックで本文内に自己完結して埋め込む。sample ファイルの要否と所在は Frontmatter の `sample` で宣言し、本文にリンクを記載しない。
- template が不要な場合は Frontmatter へ `template: not-needed`、要否未判断なら `template: undecided` を宣言する。項目省略は必要だが未整備を表す。いずれも `deliverable scaffold` は最小雛形へ退避する。

## 6. 内容充実化（薄いドキュメント防止）

- 各必須章には、最低 3 つ以上の具体項目（箇条書きまたは表項目）を置く。
- 「適切に」「十分に」などの抽象語だけで終わらせず、判断可能な条件を書く。
- 少なくとも 1 つは、推奨表のカラム定義（例: ID、目的、条件、判定基準、担当）を提示する。
- 要求、品質特性、テスト/受入、運用/保守、トレーサビリティの欠落有無を確認する。
- [成果物リファレンス](../references/deliverables-reference.md) の記述が短い場合でも、類似 rulebook、一般的開発知見、PMBOK 成果物観点で必要観点を補完する。
- ただし、実装依存の詳細（SQL 全文、具体クラス名、詳細 API 設計）には踏み込まない。

## 7. 禁止事項

| 禁止事項                                                                                                            | 理由                                                   |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| 章番号なし見出し（例: `## 全体方針`）を使用する                                                                     | 参照・ナビゲーションが困難になるため                   |
| 章番号末尾の `.` を省略する                                                                                         | 章番号の書式が不統一になるため                         |
| 章参照を番号のみ（例: `§5` / `第5章`）で記述する                                                                    | 章番号の変更で参照が陳腐化するため                     |
| 本文に sample / recipe / template への wikilink・リンク章を置く（対応関係は Frontmatter で示す）                    | 本文中のリンクは plan への参照手段として働かないため   |
| rulebook 本文に実装詳細（SQL 全文、具体クラス名、詳細 API 設計）を書く                                              | 成果物の要件と実装が混ざり、保守が難しくなるため       |
| 成果物の本文に、文書の役割の割り当てや承認の進み具合を求める（`記述ガイド` 参照）                                   | 承認と留保は登録簿の個票で追うため                     |
| 曖昧語（十分、適切、問題ない）を根拠なく使用する                                                                    | 判定できない要件になるため                             |
| `_TODO_:` / `_UNDECIDED_:` / `_ASSUMPTION_:` / `_CONTEXT_:` 以外の独自ラベルを、共通ルール未定義のまま追加する      | ラベルの意味が読み手とツールで食い違うため             |
| 確定済みの内容をラベル付きのまま放置する、ラベルを本文の代替として多用する                                          | 未確定事項と確定事項の区別が失われるため               |
| 2 章と本文の要件の章に `位置づけ`・`位置づけと用語定義`・`用語定義`・`本文要件` 以外の名前を使う（`章の名前` 参照） | 系統ごとに章を探す手間が増え、章参照が食い違うため     |
| 2 章に規則（どう書くか）を置く                                                                                      | 規則が本文要件・記述ガイドと分かれ、探しにくくなるため |

## 8. 運用ルール

- 章構成を変更する際は、本書の表を更新し、既存の `*-rulebook.md` と整合させる。
- 実データや大量のケース列挙は本書ではなく対象ドキュメント側に置く。本書では「書き方・構成」を定義する。
- 表は必要に応じて `SpecDojo: Format Markdown Table` コマンドで揃える。
- `status: ready` かつ `target_format: yaml` / `json` の rulebook は、`<prefix>-rulebook.md` と
  `docs/specdojo/schemas/v1/<prefix>.schema.yaml` がともに存在する場合、同じ成果物系統として
  `validate:schema:rulebook-enums` の検査対象になる。
- 検査対象の rulebook 本文には、対応 schema の文字列 enum 値を独立した値としてすべて明記する。
  Frontmatter と scaffold 専用の `_PLACEHOLDER_` 値は網羅判定に使用しない。
- 対応 schema がない rulebook、`draft` / `deprecated` の rulebook、Markdown を対象とする
  rulebook は enum 網羅検査の対象外とする。
- rulebook を追加・改名したら、`docs/ja/specdojo/defaults/pm-review-viewpoints.yaml` で
  `document_kinds` の `include` / `exclude` を列挙している観点ごとに、新しい rulebook の扱いを判断する。
  観点を当てはめない場合は `exclude`（`include` の観点では当てはめる場合に `include`）へ、
  既定の結果のままにする場合は `confirmed_default` へ rulebook ID を追加する。
- 判断の漏れは `src/docs/viewpoint-document-kinds-check.ts` の検証が観点 ID と rulebook ID の組で
  error として報告する。検証は `npm test`（`npm run check` に含まれる）で実行され、
  `npx tsx src/docs/viewpoint-document-kinds-check.ts` で単独でも確認できる。
