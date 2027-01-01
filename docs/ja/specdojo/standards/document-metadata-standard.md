---
specdojo:
  id: specdojo:document-metadata-standard
  type: standard
  status: ready
---

# ドキュメントメタ情報標準

Document Metadata Standard

Markdown の Frontmatter と YAML・JSON の構造化メタデータに関する共通原則、および成果物ドキュメントの記述ルールを定義します。

## 1. 適用範囲

- 共通原則: Frontmatter を持つすべての Markdown ドキュメント
- 独立 YAML データファイル向け規約: SpecDojo スキーマ（`docs/specdojo/schemas/v1/`）を持つ YAML 成果物（`dct-*.yaml` / `pm-*.yaml` / `sch-*.yaml` / `bdd-*.yaml` など）
- JSON データファイル向け規約: SpecDojo が管理する JSON 文書、実行イベント、設定、インデックス、生成物
- 成果物向け詳細規約: `project` / `requirement` / `glossary` / `flow` / `rule` / `data` / `ui` / `api` / `architecture` / `test` / `operations` / `template`
- 成果物スキーマ: [deliverable-frontmatter.schema.yaml](../../../specdojo/schemas/v1/deliverable-frontmatter.schema.yaml)

`rulebook` / `recipe` / `guide` / `reference` / `standard` / `philosophy` は専用スキーマを持つため、成果物向け詳細規約の対象外とします。それぞれの追加規約は次を正本とします。

- rulebook: [rulebook-authoring-standard.md](rulebook-authoring-standard.md) の `Frontmatter 規約`
- recipe: [recipe-authoring-standard.md](recipe-authoring-standard.md) の `Frontmatter 規約`
- guide: [guide-authoring-standard.md](guide-authoring-standard.md) の `Frontmatter 規約`
- reference: [reference-authoring-standard.md](reference-authoring-standard.md) の `Frontmatter 規約`
- standard: [standard-authoring-standard.md](standard-authoring-standard.md) の `Frontmatter 規約`
- philosophy: [philosophy-authoring-standard.md](philosophy-authoring-standard.md) の `Frontmatter 規約`

## 2. 共通原則

- Markdown はファイル先頭に YAML Frontmatter を置く。
- SpecDojo が所有する項目はすべて `specdojo:` 名前空間（ネストしたオブジェクト）配下に置く。トップレベルは他フレームワーク（VitePress 等）の項目に明け渡し、SpecDojo は直接使わない。
- `id` / `type` / `status` は全種別で必須とし、`specdojo:` 配下に置く。
- `id` は共通スキーマの `idRef` に従い、`^[a-z0-9][a-z0-9-:]*$` に一致させる。
- npm package が所有する型（Kata）の文書の `id` は `<authority>:<local-id>` とし、SpecDojo core は `specdojo:` を使用する。これは Frontmatter の親キー `specdojo:` とは別に、ID値の所有元を表す namespace である。
- 文書への wikilink には参照先の `specdojo.id` をそのまま使う。project の文書は project 修飾 ID（例: `prj-0001:prj-overview`）、product の文書はローカル ID（例: `cdfd-overview`）、SpecDojo core の型は `specdojo:` の ID（例: `specdojo:cdfd-overview-rulebook`）とし、product や型の ID に project を付けない。ID の形式は [[specdojo:id-and-file-naming-standard|ID・ファイル命名標準]] を正本とする。
- `type` は各ドキュメント種別のスキーマに定義された値を使用する。
- 成果物の `type` は次の意味で選び、準拠する rulebook の `specdojo.deliverable_type` を正本とする。index も扱う内容と同じ分類にする。

| 値             | 意味                                                                         |
| -------------- | ---------------------------------------------------------------------------- |
| `project`      | プロジェクトの計画・体制・登録簿・進捗・管理ビュー（prj・pm・dct・tml など） |
| `requirement`  | システム機能、業務イベントの要求、非機能要件、業務・システムの受入条件       |
| `glossary`     | 用語と定義を管理する用語集                                                   |
| `flow`         | 業務フロー・プロセス・概念データフロー                                       |
| `rule`         | 業務の判断条件・規則                                                         |
| `data`         | データ構造・概念モデル・状態・保管・データ移行設計                           |
| `ui`           | 画面・帳票の仕様                                                             |
| `api`          | API・コマンド・ファイル・メッセージなど外部 I/F の契約                       |
| `architecture` | システム構成・設計・技術選定                                                 |
| `test`         | テスト戦略・設計・ケース・実施計画                                           |
| `operations`   | 運用設計・手順・本番切替・運用移管                                           |

- `project` をプロダクト仕様の受け皿にしない。`template` はテンプレート自身の種別であり、生成物の種別ではない。
- Frontmatter 検査（`specdojo-docs-lint remark`）では、Markdown 成果物・sample の `specdojo.type` と、テンプレートの `specdojo.frontmatter_template.specdojo.type` をそれぞれの `rulebook` の宣言と照合する。宣言と異なる値（従来の `project` や `sample` を含む）は即時エラーとし、宣言された置き換え先を表示する。`rulebook: none` は照合対象外とする。
- 照合は主 rulebook の宣言を使い、`includes` はたどらない。rulebook は完全 ID で解決し、同じ ID のローカル文書を同梱文書より優先する。解決不能・曖昧・宣言欠落は検査エラーとする。未修飾 ID は一意に解決できる場合のみ許容する。
- `.specdojo/index-config.yaml` に `locales` がある場合、同じ論理 ID の rulebook は参照元と同じ言語を優先し、無ければ `locales` の宣言順で最初に存在する言語を使う。言語中立の参照元もこの宣言順に従う。未宣言時の重複、同一言語内の重複、言語中立 ID と言語別 ID の衝突は曖昧として検出する。
- `specdojo-docs-lint yaml-schema`（`--modeline` と `--schema`）は、YAML 成果物・sample のトップレベルまたは `x-spec-meta` の `type` と、テンプレートの `metadata_template`（`x-spec-meta` があればその中）の `type` を主 rulebook の宣言と照合する。`specdojo-schema: none` / `validate=false` は構造の検証だけを省略し、メタ情報の照合は省略しない。平坦な YAML catalog テンプレートは生成物のメタ情報雛形を持たないため、その `type: template` は照合しない。
- YAML メタ情報の旧値 `domain` / `command` / `message` は `rulebook: none` の場合もエラーとし、それぞれ `data` / `api` / `api` への置き換えを表示する。本文中のデータ型や CloudEvents のイベント種別は対象外とする。
- YAML の表示用ページ（`generated/` 配下）は元 YAML のトップレベルまたは `x-spec-meta` の `type` を引き継ぐ。配置パスから分類を補わず、欠落も補完しない。生成ページも Frontmatter 検査の宣言照合対象とする。ただし、ジョブ定義・評価記録など `type` を持たない YAML の表示用ページは成果物 Frontmatter を付けずに生成する。これらの表示ページは Markdown の Frontmatter 必須原則の対象外とし、正本 YAML の構造・メタ情報は対応する schema と YAML 検証を正本とする。
- 成果物として成り立つ文書の `type` は、中身の種類（`project` / `flow` / `data` など）を表す。成果物として成り立たない型（rulebook / recipe / template など）の `type` は、その役割を表す。
- sample は完成した成果物の最小例であり、Markdown・YAML・JSON とも、メタ情報と本文を成果物と同じ形式にし、`type` には見本にする成果物の type を書く。sample であることは `id` とファイル名の `-sample`（文書索引での実物との衝突も防ぐ）、`samples/` への配置、対応 rulebook の `sample` 宣言で表す。既存の `type: sample` は schema 上の互換値として保持するが、新規作成・更新では使用しない。rulebook を持つ Markdown・YAML sample は宣言との照合でエラーになるため、宣言された成果物の type へ移行する。
- `status` は `draft` / `ready` / `deprecated` のいずれかとする。
- ドキュメント名は Frontmatter ではなく本文先頭の H1 に記述する。
- `specdojo:` 名前空間の対象は Markdown Frontmatter のみとする。独立 YAML データファイル（`dct-*.yaml` / `pm-*.yaml` / `sch-*.yaml` など）は Markdown ではなく他ツールとの同居も無いため、名前空間化せずトップレベルに項目を置く。
- JSON データファイルは Frontmatter を持たず、用途別のスキーマまたは実装契約が定めるトップレベル項目にメタデータを置く。Markdown の `specdojo:` 名前空間や `id` / `type` / `status` の共通必須条件を一律には適用しない。

```yaml
---
specdojo:
  id: prj-scope
  type: project
  status: ready
  rulebook: specdojo:prj-scope-rulebook
---
```

### 2.1. テンプレート自身のメタ情報と生成物 Frontmatter の分離

成果物テンプレート自身のメタ情報と、テンプレートから生成される成果物の Frontmatter は明確に分離する。

- `docs/ja/specdojo/templates/` 配下の成果物テンプレートは型であり、ファイル自身のメタ情報も `specdojo:` 配下に置く。`id` / `type` / `status` は実値で記述して通常のメタ情報制約に従う。例: `specdojo.id: specdojo:dct-project-management-template`、`specdojo.type: template`、`specdojo.status: draft`。
- `docs/ja/specdojo/exec-templates/` 配下の exec / result テンプレートは、plan / result 生成処理が消費する内部テンプレートである。型の `type: template` 文書ではないため、ファイル自身の Frontmatter は持たない。本文先頭に `_FRONTMATTER_` を置き、生成処理が `specdojo:` 名前空間形の Frontmatter を注入する。ただし、ほかのテンプレートの生成結果へ差し込む共通規約の断片（`xp-common-conventions-template.md`・`xep-common-conventions-template.md`・`xrp-common-conventions-template.md`）は、単独の文書にならないため `_FRONTMATTER_` を置かない。
- 生成される成果物の Frontmatter は、テンプレート自身の Frontmatter とは別に、生成物側の雛形として表現する。表現方法はテンプレート種別ごとに次のいずれかとする。
  - Markdown 成果物テンプレートは、自身 Frontmatter の `specdojo:` 配下に置いた `frontmatter_template` フィールドに、生成物 Frontmatter の雛形（`specdojo:` ラッパー込み）を記述する（本標準 `生成物 Frontmatter 雛形`）。
  - YAML catalog テンプレート（`dct-*`）は、生成物側フィールドを平坦に記述し、生成処理（`specdojo catalog scaffold`）が `id` / `type` などを変換する。
  - YAML catalog 以外の独立 YAML データファイルのテンプレート（`pm-members-template.yaml` 等）は、自身のメタ情報をトップレベルに実値で記述し、生成物のメタ情報はトップレベルの `metadata_template` フィールドに雛形として記述する（本標準 `生成物メタ情報雛形（metadata_template）`）。
- 生成時に置換する値は `_UPPER_SNAKE_` 形式のプレースホルダで表す。ただし `type: template` を理由に、すべての Frontmatter 項目や ID で大文字・アンダースコアを使用できるわけではない。
- プレースホルダは、個別スキーマが許可したフィールドだけで使用する。許可していないフィールドでは、共通スキーマや成果物スキーマの通常の値制約を適用する。
- プレースホルダを置換して生成した成果物は、生成後のドキュメント種別に対応する通常のスキーマを満たさなければならない。

例えば [dct.schema.yaml](../../../specdojo/schemas/v1/dct.schema.yaml) は、テンプレートの `part_of` などで参照する `DocId` に大文字とアンダースコアを許可し、`local_id` では `_NNNN_` や `_TERM_` を含む値を許可しています。一方、生成後の project 文書には `StrictDocId` と kebab-case の `local_id` が適用されます。

```yaml
id: specdojo:dct-project-management-template
type: template
status: draft
part_of:
  - _PROJECT_ID_:dct-index
```

プレースホルダの命名と雛形での使い方は [template-authoring-standard.md](template-authoring-standard.md) を参照してください。

### 2.2. 生成物 Frontmatter 雛形（`frontmatter_template`）

Markdown 成果物テンプレートは、生成物の Frontmatter を自身 Frontmatter の `specdojo:` 配下に置いた `frontmatter_template` フィールドに雛形として記述する。

- `frontmatter_template` の内容は、生成物の Frontmatter そのもの（`specdojo:` ラッパー込み）とし、生成物のドキュメント種別に対応するスキーマ（成果物なら [deliverable-frontmatter.schema.yaml](../../../specdojo/schemas/v1/deliverable-frontmatter.schema.yaml)）を満たす形にする。
- 生成時に置換する値には生成時プレースホルダ（本標準 `生成時プレースホルダと記入プレースホルダ`）を使う。
- 生成処理は、`frontmatter_template` の生成時プレースホルダを置換した結果を生成物の Frontmatter として出力し、テンプレート自身の Frontmatter（`specdojo.id: *-template` 等）は出力しない。

```yaml
---
specdojo:
  id: specdojo:pm-plan-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:pm-plan
      type: project
      status: draft
      rulebook: specdojo:pm-plan-rulebook
      based_on:
        - _PROJECT_ID_:prj-overview
        - _PROJECT_ID_:pm-organization
      supersedes: []
---
```

### 2.3. 生成時プレースホルダと記入プレースホルダ

プレースホルダは、置換される時点で 2 種類に分ける。

| 区分                 | 置換する主体         | 置換タイミング               | 例                       |
| -------------------- | -------------------- | ---------------------------- | ------------------------ |
| 生成時プレースホルダ | 生成（scaffold）処理 | テンプレート展開時に機械置換 | `_PROJECT_ID_`           |
| 記入プレースホルダ   | 作成者 / AI Agent    | 生成後の本文記入時           | `_TODO_`, `_RISK_TITLE_` |

- 生成時プレースホルダは `frontmatter_template` と本文の相互参照の両方に現れ、生成処理が一括置換する。
- 記入プレースホルダは生成物に残し、recipe に従って作成者が埋める。生成処理は置換しない。

### 2.4. 文脈の目印

- 本文の斜体は、次の共通の目印に限って使用する。目印の意味はこの節を正本とし、各記述標準は定義し直さない。
  - `_TODO_`: 後で人または生成 AI が確認・追記・修正する必要がある事項
  - `_UNDECIDED_`: 情報不足ではなく、意思決定が未了で未確定の事項
  - `_ASSUMPTION_`: 現時点で仮置きしている前提・仮説
  - `_CONTEXT_`: 下書きへの指示
- `_TODO_` / `_UNDECIDED_` / `_ASSUMPTION_` は単体で書くか、コロンに続けて説明を書く。`_CONTEXT_` の書き方は、この節の `_CONTEXT_` の項目に従う。
- `_UNDECIDED_` / `_ASSUMPTION_` には、決める人と決める時機を「決める人: `PO`、決める時機: 受入試験の前」の形で添える。添える場所は次のいずれかとする。
  - 目印と同じ段落、箇条書きの項目、表の行。表に決める人（`判断者`・`担当` など）と決める時機（`決定期限`・`判断時点` など）の列があれば、その列に書く。
  - 章の目印に共通するときは、章の中の 1 つの段落。「この章の `_ASSUMPTION_` は、決める人: `PO`、決める時機: 受入試験の前」のように、対象の目印をインラインコードで書く。
  - 同じ要件 ID などの論点を扱う別の目印の行。一覧の目印は、その ID を挙げた「未決事項」の行に従う。
- 本文に残った目印は、判断待ちと抜けに分けて扱う。
  - 判断待ち: 決める人と決める時機が書いてある `_UNDECIDED_` / `_ASSUMPTION_`。採点では指摘にせず、判断待ちとして結果に残す。
  - 抜け: `_TODO_` と、決める人か決める時機が書かれていない（空欄・「未定」を含む）`_UNDECIDED_` / `_ASSUMPTION_`。書き手が埋める。採点では重い指摘（major）とする。
- まだ行っていない試行・測定・運用は、文書の抜けでも判断待ちでもない。目印を付けず、「受入の試行は受入テストで行う」のように、いつ何で確かめるかを普通の文で書く。
- `_CONTEXT_` は、成果物を下書きするために人が記入する前提や調査・選定の指示を示す。適用する場所の段落の先頭に `_CONTEXT_:` と書く。文書全体にかかる指示は先頭の章に置き、文脈専用の章は増やさない。
- 一つの指示は一つの段落にまとめる。記法の説明や元の指示の引用では、インラインコードまたはコードブロックを使い、未反映の指示と区別する。
- approach が `draft` のタスクは、指示を本文へ反映した後、その段落から目印と元の指示を消し、元の指示と反映箇所を result に記録する。反映できない指示は残し、理由と次の行動を記録する。executor / reporter pipeline では元の指示と反映箇所を executor の報告の `handoff` に記載し、reporter と runner が result へ転記する。
- approach が `fully-guided` のタスクは、残った指示を反映・削除せず、未反映の指示と必要な下書きを論点として result に記録し、`draft` へ申し送る。
- approach が `finalize` / `bootstrap-finalize` のタスクは、確定対象に未反映の指示が残っていれば承認せず差し戻す。
- 本文構成検査のプラグイン（`@specdojo/docs-lint/remark/md-content`）は、コード例を除き段落先頭の `_CONTEXT_:` を検出する。Frontmatter の `specdojo.status` が `ready` なら error、それ以外（状態の指定なしを含む）は情報とする。

```markdown
## 1. 概要

_CONTEXT_: 静的サイトに適した技術を調べ、候補と選定理由を提案する。
```

### 2.5. status の意味

`status` は、その文書にどこまで頼ってよいかを表す。文書サイトは型（rulebook・recipe・sample・template）と標準・ガイドのページの冒頭にこの値を出し、この節へ案内する。

| 値           | 意味                                                             | 頼ってよい範囲                                                                     |
| ------------ | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `draft`      | 人が内容を確認して確定していない。生成コマンドは新規作成時に書く | 下書きとして読む。確定前のため、使う前に内容を確かめる                             |
| `ready`      | 人が内容を確認して確定した。生成物では運用に使える状態を表す     | 現行の内容として使ってよい                                                         |
| `deprecated` | 運用を終え、移行期間のために残している                           | 新規または有効な文書の `based_on` や参照先にしない。冒頭に書かれた後継・代替へ移る |

- `ready` への昇格と `deprecated` への移行は人が判断する。成果物の `kind` ごとの意味の重みは「成果物の値制約」、廃止の手順は「文書の改訂・廃止とライフサイクル変更管理」を正本とする。

### 2.6. 文書の言語と読み替え

rulebook・recipe・標準には、「日本語名」「です・ます体」のように、日本語の文書を前提にした決まりがある。日本語以外で書く文書では、この節の表で読み替える。変わるのは言語と書式だけで、必須・禁止の強さと、書くべき内容は変わらない。

文書の言語は、次のとおりに決まる。設定の意味と範囲は [[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] を正本とする。

| 対象                                                                            | 言語の決め方                                                                                                              |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 読む型（rulebook・standard・recipe・sample・template）                          | 設定の `kata_locale`。成果物の本文の言語は決めない                                                                        |
| CLI が書く文、登録簿の個票、exec の plan・result、人と agent が書く commit の文 | 設定の `output_locale`                                                                                                    |
| 成果物の本文                                                                    | 書く人が決める。依頼か登録簿の指定、同じ project の既存の成果物の言語、`output_locale` の順に見て、最初に決まるものを使う |

- 1 つの文書の中で言語を混ぜない。同じ project の成果物は、読み手が違うなどの理由が依頼か登録簿に書かれていない限り、同じ言語で書く。
- 既にある文書を別の言語に訳すときは [[specdojo:translation-standard|翻訳標準]] に従う。

英語の文書では、次のとおりに読み替える。ほかの言語でも、「日本語」をその言語に置き換えて同じ考え方で読む。

| 日本語の文書の決まり                               | 英語の文書での読み替え                                                                                               |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 日本語名・日本語の表示名（H1 に書く表示名を含む）  | 英語の名前                                                                                                           |
| 日本語の単数形（論理名・クラス名・データストア名） | 単数形の英語の名詞（例: `Product`）。英数字だけの識別子を禁じる決まりは、`product_id` のような物理名の形の禁止と読む |
| 短い日本語（図のノード名・線の役割名）             | 短い英語の語句                                                                                                       |
| 日本語の名詞句（状態名）                           | 英語の名詞句か、状態を表す形容詞句（例: `Awaiting reconciliation`）                                                  |
| 過去形の日本語名（イベント名）                     | 過去形の英語の名前（例: `A sale was recorded`）                                                                      |
| rulebook が例外として許す日本語のファイル名        | 使わない。既定のファイル名にする                                                                                     |
| 並べるときの「、」、範囲の「〜」                   | カンマ、`to`                                                                                                         |
| 「です・ます」体と「である」体の使い分け           | 区別しない。説明は平叙文、手順と規則は命令形か `must`・`should` で書く                                               |
| 「〜する」「〜を推奨する」などの強さの言い方       | 翻訳標準の「強さと言い回し」の訳を使う                                                                               |
| タイトル直下の英語名（1行）                        | 置かない。H1 の直下に目的・概要を置く                                                                                |
| 日本語の commit の文（要約と body）                | `output_locale` が `en` なら英語で書く                                                                               |
| rulebook が定める見出し・表の列名                  | 同じ ID の英語版の rulebook の見出し・列名                                                                           |
| 型の置き場 `docs/ja/specdojo/`                     | `docs/en/specdojo/`                                                                                                  |

- ファイル名・ID・設定のキー・コマンドは、どの言語の文書でも変えない。
- 採点とレビューでは、読み替えた後の決まりで判定する。英語の文書が日本語でないことや、英語名の行がないことを指摘しない。

## 3. 独立 YAML データファイルのメタ情報

独立 YAML データファイルは Frontmatter を持たないため、ファイル先頭のトップレベル項目でメタ情報を表す。

- `id` / `type` / `status` は Markdown Frontmatter と同じ制約に従う。
- `title` を必須とし、ドキュメント名を記述する。Markdown における本文先頭の H1 に相当し、表示ページ生成（`specdojo yaml-pages build`）が生成ページの H1 として使用する。
- `rulebook` を必須とし、準拠する rulebook の ID を指定する。該当する rulebook がない場合のみ `none` を許可する（成果物の必須項目と同じ制約）。
- YAML catalog テンプレート（`dct-*-template.yaml`）では、`title` / `rulebook` は生成物側フィールドとして生成物の値を平坦に記述する（テンプレート自身のメタ情報と生成物 Frontmatter の分離を参照）。それ以外のテンプレート（`*-template.yaml`）では、`title` はテンプレート自身の名前を実値で記述し、生成物のメタ情報は `metadata_template` に記述する（本標準 `生成物メタ情報雛形（metadata_template）`）。
- 上記以外の項目（`based_on` / `supersedes` / `version` / `project_id` など）の許可項目と型は各スキーマを正本とする。
- OpenAPI / AsyncAPI など外部標準形式の YAML（`ifx-*` 等）は配置について各形式の慣行に従い、表題は `info.title`、`id` / `type` / `status` / `rulebook` は `x-spec-meta` に置く。`type` は主 rulebook の宣言と照合する。

```yaml
id: prj-0001:pm-roles
type: project
status: draft
title: ロール一覧
rulebook: specdojo:pm-roles-rulebook
version: 1
project_id: prj-0001
```

### 3.1. 生成物メタ情報雛形（`metadata_template`）

YAML catalog（`dct-*`）を除く独立 YAML データファイルのテンプレート（`pm-members-template.yaml` 等）は、生成物のメタ情報をトップレベルの `metadata_template` フィールドに雛形として記述する。Markdown 成果物テンプレートの `frontmatter_template` に対応する仕組みである。

- テンプレート自身のメタ情報はトップレベルに実値で記述する。`id` / `type` / `status` は通常のメタ情報制約に従い（例: `id: specdojo:pm-members-template`、`type: template`）、`title` はテンプレート自身の名前を記述する。`rulebook` はテンプレート自身が準拠する rulebook が無いため `none` とする。
- `metadata_template` の内容は、生成物のトップレベルメタ情報そのもの（`id` / `type` / `status` / `title` / `rulebook` / `based_on` / `version` / `project_id` など）とし、生成物のスキーマが定めるメタ項目の制約を満たす形にする。
- 生成時に置換する値には生成時プレースホルダ（本標準 `生成時プレースホルダと記入プレースホルダ`）を使う。
- 生成処理は、`metadata_template` の生成時プレースホルダを置換した内容をトップレベルに平坦化して出力し、続けて本文キー（テンプレート自身のメタ情報 `id` / `type` / `status` / `title` / `rulebook` と、`metadata_template`・`leading_comment_template` を除いたトップレベルキー）を出力する。テンプレート自身のメタ情報は出力しない。
- 生成物のメタ情報を `x-spec-meta` に置く形式（`ifx-*` 等）では、`metadata_template` の直下に `x-spec-meta` を置き、その中にメタ項目を記述する。
- テンプレートの YAML コメントは生成物に出力されない。生成物の先頭にコメントが要る場合は、任意項目 `leading_comment_template` に、行頭の `#` を除いた文を文字列で記述する。生成処理は生成時プレースホルダを置換し、各行に `#` を付けて、`metadata_template` の内容より前に出力する。同梱の schema を指す `yaml-language-server` の宣言は公開 URL（`https://docs.specdojo.org/schemas/v1/` 配下）で書く。生成処理は、出力先のリポジトリにその schema があれば、出力先からの相対パスに直す。
- 対応する schema の無い型のテンプレートは、テンプレート自身の先頭に `# specdojo-schema: none reason=template` を置き、生成物の先頭の宣言は `leading_comment_template` に記述する。

```yaml
id: specdojo:pm-roles-template
type: template
status: draft
title: ロール一覧テンプレート
rulebook: none
metadata_template:
  id: _PROJECT_ID_:pm-roles
  type: project
  status: draft
  title: ロール一覧
  rulebook: specdojo:pm-roles-rulebook
  version: 1
  project_id: _PROJECT_ID_

# 以下、本文キー（roles など雛形本体）が続く
```

次は、メタ情報を `x-spec-meta` に置き、生成物の先頭に宣言行を出すテンプレートの例である。

```yaml
# specdojo-schema: none reason=template
id: specdojo:ifx-api-template
type: template
status: draft
title: 外部API仕様テンプレート
rulebook: none
leading_comment_template: |-
  specdojo-schema: none reason=external-openapi
metadata_template:
  x-spec-meta:
    id: _PROJECT_ID_:_LOCAL_ID_
    type: api
    status: draft
    rulebook: specdojo:ifx-api-rulebook
    based_on: _BASED_ON_

# 以下、本文キー（openapi など雛形本体）が続く
```

## 4. JSONデータファイルのメタ情報

JSON データファイルは Frontmatter を持たないため、トップレベルの構造化項目でメタデータを表す。
JSON オブジェクトのプロパティ順序には意味がないため、メタデータ項目を表示上ファイル先頭へ置く場合でも、その順序を識別や検証の条件にしない。

JSON は用途によって責務と必要な識別情報が異なるため、Markdown や独立 YAML 成果物の `id` / `type` / `status` を一律の必須項目としない。

| 区分               | メタデータの例                             | 正本                                         |
| ------------------ | ------------------------------------------ | -------------------------------------------- |
| JSON 成果物・定義  | `id`、`type`、`status`、スキーマバージョン | 対応する成果物スキーマ、rulebook             |
| 実行イベント       | `v`、`ts`、`type`、`task_id`、`by`         | イベント形式のスキーマまたは実装上の検証契約 |
| 設定・インデックス | バージョン、対象、生成元など               | 各ファイル形式のスキーマ                     |
| 生成物・派生ビュー | スキーマバージョン、生成元、対象など       | 生成処理と出力形式のスキーマ                 |

- JSON 成果物として文書IDや状態を管理する場合は、対応するスキーマで `id` / `type` / `status` の必須性と値制約を定義する。
- イベントの `type` など、同名でも文書種別とは意味が異なる項目があるため、項目名だけで共通メタデータと判断しない。
- スキーマバージョンの項目名は、既存形式との互換性を維持するため、用途別スキーマが定める `v`、`version`、`schema_version` などを使用する。
- 自動生成される JSON のメタデータは生成元から導出し、生成物を直接編集して同期しない。
- JSON Lines（`.jsonl`）は複数の JSON 値を行単位で格納する形式であり、各レコードのスキーマまたは生成処理の契約に従う。

例として、exec イベントではイベント形式の契約に従い、次のようにバージョン、発生日時、イベント種別、対象タスクをトップレベル項目で表す。

```json
{
  "v": 1,
  "ts": "2026-07-16T11:06:10Z",
  "type": "claim",
  "task_id": "T-LAUNCH-prj-charter-140",
  "by": "agent",
  "msg": "claim task"
}
```

## 5. 成果物の必須項目

| 項目     | 説明                    |
| -------- | ----------------------- |
| id       | ドキュメント ID         |
| type     | ドキュメント種別        |
| status   | ドキュメント状態        |
| rulebook | 準拠する rulebook の ID |

- `rulebook` は `none` または `*-rulebook` 形式の ID を指定する。
- 該当する rulebook がない場合のみ `rulebook: none` を許可する。

## 6. 成果物の任意項目

| 項目            | 説明                                                   |
| --------------- | ------------------------------------------------------ |
| part_of         | 一覧・親ドキュメントへの所属                           |
| based_on        | 作成時に直接の根拠とした文書                           |
| supersedes      | 置き換え対象ドキュメント                               |
| relations       | 充足・検証・実装を表す型付きID参照                     |
| translated_from | 翻訳だけに書く、翻訳元の正本の言語・ハッシュと、翻訳日 |

成果物種別によって追加項目を使用できる場合があります。正確な許可項目と型は成果物スキーマを正本とします。

`translated_from` は型の文書の翻訳にも使います。frontmatter に書けない YAML と `exec-templates` の翻訳は、同じ値を `docs/<locale>/translated-from.yaml` の一覧に書きます。書き方は [[specdojo:id-and-file-naming-standard|ID・ファイル命名標準]] の `多言語文書のID方針（言語スコープ）`、翻訳の鮮度の確認は [[specdojo:command-reference-deliverables|CLIコマンドリファレンス（成果物と計画）]] の `index stale-translations` を参照してください。

### 6.1. 型付き参照（`relations`）

`based_on` は作成時に参照した直接の根拠を表し、要求の充足や検証を意味しません。要求・仕様・テスト・実装の追跡には `relations` を使用します。

| 関係         | 参照元の意味                           | 主な参照先               |
| ------------ | -------------------------------------- | ------------------------ |
| `satisfies`  | この成果物が要求・要件・条件を充足する | 要求、要件、受入条件のID |
| `verifies`   | この成果物が対象を検証する             | 要求、仕様、受入条件のID |
| `implements` | この成果物が仕様・設計を実現する       | 仕様、設計のID           |

```yaml
---
specdojo:
  id: cbt-contracts
  type: test
  status: ready
  rulebook: specdojo:cbt-contracts-rulebook
  based_on:
    - cbt-policy
  relations:
    verifies:
      - req-order-registration
      - bac-order-registration
---
```

参照の正本は各成果物の `relations` とします。要求から仕様・テストへの対応表、カバレッジ、未充足項目はこれらの参照から導出する派生ビューであり、独立した手編集のSSOTを作りません。成果物本文に項目単位のトレース列を持つ場合も、安定したIDを記載し、同じ関係を別の状態情報として重複管理しないようにします。

### 6.2. 継続品質評価（`grade`）

継続品質評価の結果は、文書のメタ情報に含めません。

- 文書の Frontmatter・トップレベルのメタ情報と本文に、grade や finding を書き込まない。
- 最新の結果は、プロジェクトの `<execution_path>/grade/results/` 配下のサイドカーに置く。現在の品質として参照するときは、サイドカーの `content_hash` が現在のファイル全体の SHA-256 と一致することを確認する。
- 評価の対象は Markdown と、`id`・`type`・`status`・`rulebook` をトップレベルまたは `x-spec-meta` に持つ YAML とする。メタ情報が欠けた YAML と JSON は対象にならない。
- `findings[].line` は、Markdown では Frontmatter を除く本文、YAML ではファイル全体での行番号（1 始まり）を表す。編集で行がずれた場合は `anchor` で照合する。

サイドカーの項目と型は `grade-result.schema.yaml`、完了条件の判定の詳細は `grade-done-criteria.schema.yaml` を正本とします。保存先のファイル名、再評価、完了条件、翻訳、level の補正の動作は [[specdojo:command-reference-grade|CLIコマンドリファレンス（grade）]] の `grade` を参照してください。

### 6.3. 文書の改訂・廃止とライフサイクル変更管理（`supersedes` と `deprecated`）

成果物ドキュメントの改訂（置き換え）や廃止に伴う変更管理、および参照元への波及影響の追跡は、以下の共通規則に従います。

- **`supersedes` による置き換え**:
  - 置き換えか同一文書の改訂かは、変更の量ではなく、文書 ID を変えるかどうかで分けます。再定義・分割・統合などで新しい ID の文書を作る場合だけを置き換えとし、ID を変えない変更は同一文書の改訂として `supersedes` を使いません。ID を変えるかどうかの判断と手順は [[specdojo:id-and-file-naming-standard|ID・ファイル命名標準]] の `IDの変更・置換ルール` に従います。
  - 置き換えでは、新文書の Frontmatter（独立 YAML ではトップレベル）の `supersedes` に旧文書 ID の配列を指定します。旧文書は `status: deprecated` に移行し、新文書が `status: ready` へ昇格した時点で置き換えを完了とします。
  - 新文書の概要または変更履歴に、旧文書からの主な変更点、改訂理由、および移行期間を明記します。
- **`deprecated` への移行（非推奨化・廃止）**:
  - 業務仕様の廃止や機能縮退に伴い文書を運用終了とする場合、ファイルを直接削除せず `status: deprecated` に更新して移行期間を設けます。
  - 文書冒頭（導入・概要）に、廃止理由、代替手段（後継文書 ID や代替業務運用）、および廃止時期を明記します。
  - `status` が `deprecated` の文書を、新規または有効な文書の `based_on` や参照先にしてはなりません。有効な上位文書または後継文書へ参照を更新します。
- **影響追跡（波及分析）と関係成果物の追従**:
  - 改訂または廃止対象の文書を参照しているすべての成果物（ダウンストリーム）を特定し、次の観点で追従更新します。
    - **一覧・カタログ**: 業務イベント一覧（BES Index）、業務データ辞書一覧、カタログなどの対応行のリンクを新文書へ付け替え、状態（非推奨・置換）を同期します。
    - **プロセス・フロー仕様**: 業務プロセス仕様（BPS）などの処理ステップ、トリガー、判断において参照している旧仕様を新仕様へ付け替え、完了条件・分岐を見直します。
    - **データ仕様・スキーマ**: 業務データ辞書（BDD）、概念クラス図（CCD）、データストア仕様（CDSD）の関連エンティティ・項目・許容値との整合性を再照合します。
    - **実装コード**: 仕様を参照している型定義、ドメインロジック、イベント発行・購読コードを特定し、追従修正または互換性を維持します。
    - **テスト仕様・受入条件**: 業務受入条件（BAC）と、それを正本とする契約一覧（`cbt-contracts`）の行・テストコードを抽出し、判定条件・期待値の更新と再検証を行います。
- **担当 Role code の責務分担**:
  - **BA**: 業務影響分析の主担当。仕様改訂・廃止に伴う業務境界、業務プロセス、ルール、データの波及影響を洗い出し、改訂案および参照元仕様の更新案を作成します。
  - **PO**: 廃止・置き換えの意思決定と承認。`deprecated` 移行および新文書の `ready` 昇格を最終判断します。
  - **ARC**: 成果物間の構造整合性、スキーマ・インターフェース・技術制約への影響を検証します。
  - **DEV**: 実装コード・型定義・スキーマの特定と追従修正を担います。
  - **QE**: 影響を受けるテスト仕様・受入条件の特定と再検証・品質確認を担います。
  - **PM**: 改訂・廃止に伴う波及更新タスク（PJR 項目）の起票と移行スケジュールを管理します。
- **未決事項・課題の PJR への引き継ぎ**:
  - 改訂・廃止の過程で生じた未決事項、恒久的なリスク、課題、変更要求、決定事項は、文書内の未確定ラベル（`_TODO_`, `_UNDECIDED_`, `_ASSUMPTION_`）のまま放置せず、プロジェクト登録簿（PJR）の個票として `register add` で起票し、担当 Role code を記録して、元の文書から項目 ID で参照できるようにします。
  - 個票の `item_type` は、リスクを `risk`、課題を `issue`、変更要求を `change-request`、決定事項を `decision`、回答や判断を待つ未決事項を `question` とします。個票の書き方は [[specdojo:pjr-rulebook|プロジェクト登録簿 作成ルール]] に従います。
  - `controls/generated/` 配下の `pm-risk-register`・`pm-issue-log`・`pm-change-request-log`・`pm-decision-log` は、`register build` が個票から作る閲覧用のビューです。再生成で失われるため、直接書き込みません。

### 6.4. `based_on` に書ける範囲

`based_on` には、作成・改訂のときに実際に読んで直接の根拠にした作成済み文書の ID だけを書きます。未作成の文書の ID、自分自身の ID、`status: deprecated` の文書の ID、単なる参考文書や共通の前提文脈は書きません。

- **成果物カタログを使わない場合**: 実在する作成済み文書の ID であれば、直接の根拠をそのまま書けます。
- **成果物カタログを使う場合**: `specdojo catalog validate` は、カタログの `kind: work` の成果物について `based_on` の解決と依存の範囲を検査します。Markdown の Frontmatter と、独立 YAML のメタ情報（ルート、または `x-spec-meta`）の `based_on` を同じ範囲で検査し、外れるものはエラーになります。
  - ID は、カタログとプロジェクトリポジトリの `docs/`、導入した SpecDojo の package に同梱の文書（`specdojo:` の ID）、設定の `repos` に宣言し手元にあるリポジトリの `docs/` から探します。どこにも無い ID はエラーになります。
  - 同じプロジェクトの成果物カタログに載っている成果物を `based_on` に書くときは、カタログ全体の `depends_on` をたどった範囲（推移閉包）に入っている成果物に限ります。
  - 推移閉包の外にある同じプロジェクトのカタログ成果物を直接の根拠にするときは、先にカタログのこの項目の `depends_on` へその `local_id` を足します。足すと `depends_on` が循環するときは、`based_on` には書かず本文の参照で示します。
  - 同じプロジェクトのカタログに載っていない実在文書（カタログ外の文書、登録項目の個票、他プロジェクトの文書、型の文書など）は推移閉包の検査の対象外であり、`depends_on` を変えずに書けます。

## 7. 成果物の値制約

- `type` は `適用範囲` に列挙した成果物種別のいずれかとする。
- `specdojo:` 配下では未定義プロパティを使用しない（`unevaluatedProperties: false`）。トップレベルには他フレームワークの項目を置いてよい。
- 配列項目は重複させない。
- 項目ごとの型、列挙値、パターンは成果物スキーマに従う。
- `status` の値は `draft` / `ready` / `deprecated` で共通だが、意味の重みは成果物カタログの `kind` によって異なる。
  - `kind: work`（人や agent が書く成果物）: `ready` は内容を確認して確定したことを表す。`ready` への昇格は人だけが行い、agent の実行では行わない。
  - `kind: generated`（コマンドが再生成する成果物）: `ready` はその生成物を運用に使える状態であることを表す。再生成のたびに内容が変わることは正常であり、`ready` のまま内容が更新されてよい。
  - `kind: control`（スケジュール展開の対象外とする管理・統制文書）: 人や agent が書く文書なので、意味と昇格の扱いは `kind: work` と同じとする。ただし登録項目の個票は register コマンドが `status` を更新し、意味と遷移は [[specdojo:pjr-rulebook|プロジェクト登録簿 作成ルール]] の `個票 status の遷移基準` に従う。
- 生成コマンドは、既存ファイルの `status` を書き換えない。新規作成時に `draft` を書き、以後の昇格と降格は人の判断に委ねる。生成対象が複数のファイルから集約される場合も、特定の入力ファイルの `status` を集約ファイルへ反映しない。

## 8. 成果物の記述例

```yaml
---
specdojo:
  id: imp-business
  type: project
  status: draft
  rulebook: specdojo:imp-business-rulebook
  part_of: []
  based_on: []
  supersedes: []
---
```

## 9. 禁止事項

各章の規則のうち、違反として確かめる記述を示す。条件と例外は「規則の章」を正本とする。

| 禁止する記述                                                                        | 理由                                           | 規則の章                                                                   |
| ----------------------------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------- |
| Markdown の SpecDojo 項目をトップレベルに置く                                       | 他フレームワークの項目と衝突するため           | `共通原則`                                                                 |
| 新規作成・更新する文書に `type: sample` を書く                                      | 見本にする成果物の分類を表せないため           | `共通原則`                                                                 |
| `_CONTEXT_:` の段落が残る文書を `ready` にする                                      | 未反映の指示が確定した内容として読まれるため   | `文脈の目印`                                                               |
| 文書のメタ情報や本文に grade・finding を書く                                        | 評価のたびに評価対象が変わるため               | `継続品質評価（grade）`                                                    |
| `deprecated` の文書を有効な文書の `based_on` や参照先にする                         | 廃止した内容を根拠として使い続けるため         | `文書の改訂・廃止とライフサイクル変更管理`                                 |
| agent の実行で `ready` へ昇格させる、生成コマンドで既存ファイルの `status` を変える | 内容を確認した人の判断であることが失われるため | `成果物の値制約`                                                           |
| 自動生成された JSON や登録簿のビューを直接編集する                                  | 再生成で変更が失われるため                     | `JSONデータファイルのメタ情報`、`文書の改訂・廃止とライフサイクル変更管理` |

## 10. バリデーション

変更した対象に応じて、`@specdojo/docs-lint` で次を実行する。導入と `.remarkrc.yaml` の設定は [[specdojo:docs-editing-guide|ドキュメント編集ガイド]] の「文書 lint を導入する」に従う。

| 対象                                   | コマンド                                                                  | 検証する内容                                                                                                    |
| -------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Markdown の記法                        | `npx specdojo-docs-lint markdownlint "docs/**/*.md"`                      | markdownlint の規則                                                                                             |
| Markdown の Frontmatter と本文の構成   | `npx specdojo-docs-lint remark "docs/**/*.{md,mdx}" --quiet --frail`      | 種別に対応するスキーマ（成果物は `deliverable-frontmatter.schema.yaml`）、`type` と rulebook の照合、文脈の目印 |
| 独立 YAML データファイル（全件）       | `npx specdojo-docs-lint yaml-schema --modeline`                           | modeline が示すスキーマ、`type` と rulebook の照合                                                              |
| 独立 YAML データファイル（ファイル別） | `npx specdojo-docs-lint yaml-schema --schema <schema-path> --data <file>` | 指定したスキーマ、`type` と rulebook の照合                                                                     |

- JSON データファイルは、用途別の JSON Schema または実装上の検証契約で必須項目、型、列挙値を検証する。対応するスキーマがない場合でも、JSON 構文として読み込めることを検証する。
- YAML データファイルのスキーマ対応は、各 YAML 先頭の
  `# yaml-language-server: $schema=<schema-path>` modeline を正本とする。スキーマを追加したときは、
  対象 YAML または template の modeline を更新する。Frontmatter 用スキーマの場合は
  `.remarkrc.yaml` の `@specdojo/docs-lint/remark/frontmatter-ajv2020` の `schemaRules` へ対象 glob を追加する。
  - `docs/specdojo/schemas/v1/`（言語中立。YAML データファイルと Frontmatter 用）: YAML データファイルでは modeline、Frontmatter 用スキーマでは `.remarkrc.yaml` の `schemaRules` を更新する。
  - `docs/ja/specdojo/schemas/v1/`（言語別。Markdown 本文の構成検証用）: `.remarkrc.yaml` の `@specdojo/docs-lint/remark/md-content` の `schemas` へ、スキーマと対象 glob の対応を追加する。
- `.remarkrc.yaml` の `schemaRules` は配列を上から評価し、最初に一致したスキーマだけを適用する。対象を追加するときは、より限定的な glob を先に置く。
- `.vscode/settings.json` の `yaml.schemas` へ YAML データファイルの対応表を手で足さない。VS Code の YAML 拡張は modeline を読み、CLI 検証も同じ宣言を読む。`specdojo devcontainer scaffold` が推奨設定として `devcontainer.json` に書く `yaml.schemas` はエディタ用で、CLI 検証は読まない。
- schema 検証が不要な YAML には `# specdojo-schema: none reason=<reason>` を先頭コメントで明示する。template のように modeline は必要だが完成前プレースホルダにより検証対象外とする YAML には `# specdojo-schema: validate=false reason=template` を併記する。
- スキーマの適用状況は、対象ファイルへ一時的に不正なキー（YAML データファイル・Frontmatter）や不足した章（Markdown 本文）を作り、エディタまたは検証コマンドがエラーを報告するかで確認できる。エラーが出ない場合は、意図したスキーマが適用されていない。
