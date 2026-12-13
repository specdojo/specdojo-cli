---
specdojo:
  id: specdojo:document-metadata-standard
  type: standard
  status: draft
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
| `requirement`  | システム機能、業務イベントの要求、非機能要件、業務・システムの受入基準       |
| `glossary`     | 用語と定義を管理する用語集                                                   |
| `flow`         | 業務フロー・プロセス・概念データフロー                                       |
| `rule`         | 業務の判断条件・規則                                                         |
| `data`         | データ構造・概念モデル・状態・保管・データ移行設計                           |
| `ui`           | 画面・帳票の仕様                                                             |
| `api`          | API・コマンド・ファイル・メッセージなど外部 I/F の契約                       |
| `architecture` | システム構成・設計・技術選定                                                 |
| `test`         | テスト戦略・設計・ケース・実施計画                                           |
| `operations`   | 運用設計・手順・本番切替・運用移管                                           |

- `project` をプロダクト仕様の受け皿にしない。sample は見本にする成果物の `type` を使い、`id` とファイル名の `-sample` で識別する。`template` はテンプレート自身の種別であり、生成物の種別ではない。
- `lint:fm` の frontmatter 検査では、Markdown 成果物・sample の `specdojo.type` と、テンプレートの `specdojo.frontmatter_template.specdojo.type` をそれぞれの `rulebook` の宣言と照合する。宣言と異なる値（従来の `project` や `sample` を含む）は即時エラーとし、宣言された置き換え先を表示する。`rulebook: none` は照合対象外とする。
- 照合は主 rulebook の宣言を使い、`includes` はたどらない。rulebook は完全 ID で解決し、同じ ID のローカル文書を同梱文書より優先する。解決不能・曖昧・宣言欠落は検査エラーとする。未修飾 ID は一意に解決できる場合のみ許容する。
- `.specdojo/index-config.yaml` に `locales` がある場合、同じ論理 ID の rulebook は参照元と同じ言語を優先し、無ければ `locales` の宣言順で最初に存在する言語を使う。言語中立の参照元もこの宣言順に従う。未宣言時の重複、同一言語内の重複、言語中立 ID と言語別 ID の衝突は曖昧として検出する。
- `validate:schema:yaml`（`yaml-schema --modeline`）と `validate:schema:file` は、YAML 成果物・sample のトップレベルまたは `x-spec-meta` の `type` と、テンプレートの `metadata_template.type` を主 rulebook の宣言と照合する。`specdojo-schema: none` / `validate=false` は構造の検証だけを省略し、メタ情報の照合は省略しない。平坦な YAML catalog テンプレートは生成物のメタ情報雛形を持たないため、その `type: template` は照合しない。
- YAML メタ情報の旧値 `domain` / `command` / `message` は `rulebook: none` の場合もエラーとし、それぞれ `data` / `api` / `api` への置き換えを表示する。本文中のデータ型や CloudEvents のイベント種別は対象外とする。
- YAML の表示用ページ（`generated/` 配下）は元 YAML のトップレベルまたは `x-spec-meta` の `type` を引き継ぐ。配置パスから分類を補わず、欠落も補完しない。生成ページも `lint:fm` の宣言照合対象とする。ただし、ジョブ定義・評価記録など `type` を持たない YAML の表示用ページは成果物 Frontmatter を付けずに生成する。これらの表示ページは Markdown の Frontmatter 必須原則の対象外とし、正本 YAML の構造・メタ情報は対応する schema と YAML 検証を正本とする。
- 成果物として成り立つ文書の `type` は、中身の種類（`project` / `flow` / `data` など）を表す。成果物として成り立たない型（rulebook / recipe / template など）の `type` は、その役割を表す。
- sample は完成した成果物の最小例であり、Markdown・YAML・JSON とも、`type` には見本にする成果物の type を書く。sample であることは `id` とファイル名の `-sample`、`samples/` への配置、対応 rulebook の `sample` 宣言で表す。
- sample のメタ情報と本文は成果物と同じ形式にし、文書索引で実物の成果物と衝突しないよう `id` を区別する。既存の `type: sample` は schema 上の互換値として保持するが、新規作成・更新では使用しない。rulebook を持つ Markdown・YAML sample は宣言との照合でエラーになるため、宣言された成果物の type へ移行する。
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
- `docs/ja/specdojo/exec-templates/` 配下の exec / result テンプレートは、plan / result 生成処理が消費する内部テンプレートである。型の `type: template` 文書ではないため、ファイル自身の Frontmatter は持たない。本文先頭に `_FRONTMATTER_` を置き、生成処理が `specdojo:` 名前空間形の Frontmatter を注入する。
- 生成される成果物の Frontmatter は、テンプレート自身の Frontmatter とは別に、生成物側の雛形として表現する。表現方法はテンプレート種別ごとに次のいずれかとする。
  - Markdown 成果物テンプレートは、自身 Frontmatter の `specdojo:` 配下に置いた `frontmatter_template` フィールドに、生成物 Frontmatter の雛形（`specdojo:` ラッパー込み）を記述する（本標準 `生成物 Frontmatter 雛形`）。
  - YAML catalog テンプレート（`dct-*`）は独立 YAML データファイルであり名前空間化しない。生成物側フィールドを平坦に記述し、生成処理（`specdojo scaffold`）が `id` / `type` などを変換する。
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
      status: ready
      rulebook: specdojo:pm-plan-rulebook
      based_on:
        - _PROJECT_ID_:pm-organization
        - _PROJECT_ID_:pm-roles
      supersedes: []
---
```

### 2.3. 生成時プレースホルダと記入プレースホルダ

プレースホルダは、置換される時点で 2 種類に分ける。

| 区分                 | 置換する主体         | 置換タイミング               | 例                     |
| -------------------- | -------------------- | ---------------------------- | ---------------------- |
| 生成時プレースホルダ | 生成（scaffold）処理 | テンプレート展開時に機械置換 | `_PROJECT_ID_`         |
| 記入プレースホルダ   | 作成者 / AI Agent    | 生成後の本文記入時           | _TODO_, `_RISK_TITLE_` |

- 生成時プレースホルダは `frontmatter_template` と本文の相互参照の両方に現れ、生成処理が一括置換する。
- 記入プレースホルダは生成物に残し、recipe に従って作成者が埋める。生成処理は置換しない。

### 2.4. 文脈の目印

- 本文の斜体は、共通の目印 `_TODO_` / `_UNDECIDED_` / `_ASSUMPTION_` / `_CONTEXT_` に限って使用する。
- `_CONTEXT_` は、成果物を下書きするために人が記入する前提や調査・選定の指示を示す。適用する場所の段落の先頭に `_CONTEXT_:` と書く。文書全体にかかる指示は先頭の章に置き、文脈専用の章は増やさない。
- 一つの指示は一つの段落にまとめる。記法の説明や元の指示の引用では、インラインコードまたはコードブロックを使い、未反映の指示と区別する。
- `draft` は指示を本文へ反映した後、その段落から目印と元の指示を消し、元の指示と反映箇所を result に記録する。反映できない指示は残し、理由と次の行動を記録する。executor / reporter pipeline では元の指示と反映箇所を executor の報告の `handoff` に記載し、reporter と runner が result へ転記する。
- `fully-guided` は残った指示を反映・削除せず、未反映の指示と必要な下書きを論点として result に記録し、`draft` へ申し送る。
- `finalize` / `bootstrap-finalize` は、確定対象に未反映の指示が残っていれば承認せず差し戻す。
- `lint:fm` の `remark-md-content` は、コード例を除き段落先頭の `_CONTEXT_:` を検出する。Frontmatter の `specdojo.status` が `ready` なら error、それ以外（状態の指定なしを含む）は情報とする。

```markdown
## 1. 概要

_CONTEXT_: 静的サイトに適した技術を調べ、候補と選定理由を提案する。
```

## 3. 独立 YAML データファイルのメタ情報

独立 YAML データファイルは Frontmatter を持たないため、ファイル先頭のトップレベル項目でメタ情報を表す。

- 名前空間化せず、トップレベルに項目を置く（共通原則を参照）。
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
- 生成処理は、`metadata_template` の生成時プレースホルダを置換した内容をトップレベルに平坦化して出力し、続けて本文キー（テンプレート自身のメタ情報 `id` / `type` / `status` / `title` / `rulebook` と `metadata_template` を除いたトップレベルキー）を出力する。テンプレート自身のメタ情報は出力しない。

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

| 項目       | 説明                               |
| ---------- | ---------------------------------- |
| part_of    | 一覧・親ドキュメントへの所属       |
| based_on   | 作成時に直接の根拠とした文書       |
| supersedes | 置き換え対象ドキュメント           |
| relations  | 充足・検証・実装を表す型付きID参照 |

成果物種別によって追加項目を使用できる場合があります。正確な許可項目と型は成果物スキーマを正本とします。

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

Markdown 文書の最新の継続品質評価は、プロジェクトの `<execution_path>/grade/results/` 配下にサイドカーとして記録します。本リポジトリの文書は `<doc-id>.yaml`、`project.repos` に宣言したリポジトリの文書は `<repo 名>/<doc-id>.yaml` に保存し、`<repo 名>` には `repos[].name`、ファイル名には文書 ID の `:` を `.` に置き換えた値を使います。成果物の Frontmatter と本文には grade や finding を書き込みません。サイドカーは最新状態のスナップショットであり、`specdojo grade apply` は同じリポジトリ・文書 ID のファイルを冪等に上書きします。履歴は job run と evidence、合意形成は review result が担います。成果物の現在品質を参照するときは、サイドカーの `content_hash` が現在のファイル全体と一致することを確認します。

| 項目                | 意味                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------ |
| `rubric`            | 判定に使った共通 rubric の版                                                         |
| `target`            | `kata` または `deliverable`                                                          |
| `verdict`           | `pass` / `needs-work` / `fail`                                                       |
| `score`             | category の重み付き総合点（0-100）                                                   |
| `graded_at/by`      | 評価日時と人間・agent の合成名簿にある判定主体 nickname                              |
| `content_hash`      | 成果物ファイル全体の SHA-256                                                         |
| `categories`        | category 別 score                                                                    |
| `viewpoints`        | viewpoint 別 level / score                                                           |
| `finding_counts`    | `blocker` / `major` / `minor` / `note` の件数                                        |
| `findings`          | `id` / `severity` / `rule` / `line` / `anchor` / `message` / `message_ja` の指摘一覧 |
| `level_corrections` | severity 上限に合わせて下方向へ補正した viewpoint と補正前後の level                 |
| `done_criteria`     | 成果物カタログの完了条件の充足数・総数、未充足条件の担当 Role code、詳細参照         |

`target: deliverable` で成果物カタログに `done_criteria` がある場合、サイドカーに要約を記録します。条件文、条件ごとの判定、不足理由は `<execution_path>/grade/criteria/` 配下の成果物ごとの YAML に記録し、`detail_ref` から参照します。同じ成果物の詳細ファイルは再評価ごとに上書きします。`satisfied` / `total` と総合 `score` / `verdict` は独立した評価軸であり、一方の値から他方を補完・上書きしません。

未充足条件がある場合だけ `done_criteria.unsatisfied` を置き、条件 ID をキー、その条件の `roles` を値として記録します。これにより詳細を grade result へ複製せず、次の確認担当を特定できます。詳細 YAML は `grade-done-criteria.schema.yaml` に従い、成果物と同じ `content_hash` を持ちます。

`findings[].line` は Markdown では Frontmatter を除く本文、YAML ではコメント・メタ情報を含む元ファイル全体での指摘行（1始まり）、`anchor` は評価時点の該当行の引用です。`message` は executor が出力した原文を正本として保存し、前回 finding の一致にも使います。`message_ja` は表示専用で、判定、score、severity、引き継ぎに使いません。旧サイドカーのように `message_ja` がない場合は `message` を表示します。本文編集で行番号がずれた場合は `anchor` を照合に使います。`grade validate` はサイドカーの文書 ID・対象・件数・内容ハッシュを成果物と突き合わせます。

再評価で前回の正本の `message` または `message_ja` と同じ finding が残る場合は未解消として扱い、severity を前回より引き下げません。grade plan は前回の指摘を `message_ja`（なければ `message`）で示すため、英語を正本にした旧サイドカーの指摘は日本語で再掲され、その日本語が新しい正本になります。前回の問題が解消され、別の軽微な問題だけが残る場合は、新しい finding の `message` に severity を引き下げる根拠を含めます。

executor は判定根拠と新しい finding を日本語で出力し、その原文を `message` と `message_ja` の両方に保存します（PJR-YYDS、2026-11-16。それまでは英語を正本にしていました）。英語の finding は、日本語訳のない旧サイドカーの英語の正本が原文のまま再掲された場合などに限られます。`tools/grade/run-per-document.sh` は、英語 finding が残る場合だけ機械変換後に `gemma26-translator` で日本語へ翻訳し、`message_ja` に保存します。`grade run` は翻訳しません。モデルへ渡すのは英語文だけの配列であり、対応する index はコード側で管理します。`grade translation-plan` は元のインラインコードをそのまま残し、新しいインラインコードやバッククォートを加えず、固有名詞・識別子以外の英語の語句を日本語へ訳すよう求めます。`grade localize` は件数が一致するとき、各訳文が空でないこと、仮名を含むこと、元の文と訳文のインラインコードの多重集合が一致することを検証し、合格した項目だけを採用します。不合格項目は1件ずつ1回だけ再翻訳し、再び不合格なら `message_ja` に正本の `message` を保存します。件数が一致しない場合は全項目を不合格とします。

機械変換では、finding の severity が許す level 上限を超えた viewpoint だけを上限まで下げます。level を上げる補正や、viewpoint・severity・line の変更は行いません。補正した場合は `level_corrections` に viewpoint、`original_level`、`corrected_level` を保存します。

サイドカーは `grade-result.schema.yaml` に従います。評価対象は Markdown と YAML（`.yaml` / `.yml`）です。YAML は `validate:schema` と共通の処理で最上位または `x-spec-meta` のメタ情報を読み、ファイル全体を評価し、その内容からハッシュを取ります。`id`・`type`・`status`・`rulebook` がない YAML は理由を表示して対象から外します。JSON は評価対象外です。

### 6.3. 文書の改訂・廃止とライフサイクル変更管理（`supersedes` と `deprecated`）

成果物ドキュメントの改訂（置き換え）や廃止に伴う変更管理、および参照元への波及影響の追跡は、以下の共通規則に従います。

- **`supersedes` による置き換え（改訂）**:
  - 文書の設計・仕様の大幅な見直しにより新たな文書を作成する場合、新文書の Frontmatter（独立 YAML ではトップレベル）の `supersedes` に置き換え対象の旧文書 ID 配列を指定します。
  - 旧文書は `status: deprecated` に移行し、新文書が `status: ready` へ昇格した時点で置き換えを完了とします。軽微な修正や誤字修正は同一文書の改訂とし、`supersedes` による新文書作成は行いません。
  - 新文書の概要または変更履歴に、旧文書からの主な変更点、改訂理由、および移行期間を明記します。
- **`deprecated` への移行（非推奨化・廃止）**:
  - 業務仕様の廃止や機能縮退に伴い文書を運用終了とする場合、ファイルを直接削除せず `status: deprecated` に更新して移行期間を設けます。
  - 文書冒頭（導入・概要）に、廃止理由、代替手段（後継文書 ID や代替業務運用）、および廃止時期を明記します。
  - `status` が `deprecated` の文書を、新規または有効な文書の `based_on` や参照先にしてはなりません。有効な上位文書または後継文書へ参照を更新します。
- **影響追跡（波及分析）と関係成果物の追従**:
  - 改訂または廃止対象の文書を参照しているすべての成果物（ダウンストリーム）を特定し、次の観点で追従更新します。
    - **一覧・カタログ**: 業務イベント一覧（BEL）、業務データ辞書一覧、カタログなどの対応行のリンクを新文書へ付け替え、状態（非推奨・置換）を同期します。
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
  - 改訂・廃止の過程で生じた未決事項、恒久的なリスク、課題、変更要求、決定事項は、文書内の未確定ラベル（`_TODO_`, `_UNDECIDED_`, `_ASSUMPTION_`）のまま放置せず、PJR（リスク登録簿 `pm-risk-register`、課題管理簿 `pm-issue-log`、変更要求ログ `pm-change-request-log`、決定記録 `pm-decision-log`、または PJR 登録項目）へ担当 Role code と転送先レコードを明記して引き継ぎます。

## 7. 成果物の値制約

- `type` は `適用範囲` に列挙した成果物種別のいずれかとする。
- `specdojo:` 配下では未定義プロパティを使用しない（`unevaluatedProperties: false`）。トップレベルには他フレームワークの項目を置いてよい。
- 配列項目は重複させない。
- 項目ごとの型、列挙値、パターンは成果物スキーマに従う。
- `status` の値は `draft` / `ready` / `deprecated` で共通だが、意味の重みは成果物カタログの `kind` によって異なる。
  - `kind: work`（人や agent が書く成果物）: `ready` は内容を確認して確定したことを表す。`ready` への昇格は人だけが行い、agent の実行では行わない。
  - `kind: generated`（コマンドが再生成する成果物）: `ready` はその生成物を運用に使える状態であることを表す。再生成のたびに内容が変わることは正常であり、`ready` のまま内容が更新されてよい。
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

## 9. バリデーション

- `npm run -s lint:md` で Markdown を検証する。
- Frontmatter の機械検証では、ドキュメント種別に対応するスキーマを使用する。
- 成果物には `deliverable-frontmatter.schema.yaml` を使用する。
- 独立 YAML データファイルは、ファイル形式に対応するスキーマで検証する。
- JSON データファイルは、用途別の JSON Schema または実装上の検証契約で必須項目、型、列挙値を検証する。
- JSON に対応するスキーマがない場合でも、JSON 構文として読み込めることを検証する。
- YAML データファイルのスキーマ対応は、各 YAML 先頭の
  `# yaml-language-server: $schema=<schema-path>` modeline を正本とする。スキーマを追加したときは、
  対象 YAML または template の modeline を更新する。Frontmatter 用スキーマの場合は
  `.remarkrc.yaml` の `remark-frontmatter-ajv2020` の `schemaRules` へ対象 glob を追加する。
  - `docs/specdojo/schemas/v1/`（言語中立。YAML データファイルと Frontmatter 用）: YAML データファイルでは modeline、Frontmatter 用スキーマでは `.remarkrc.yaml` の `schemaRules` を更新する。
  - `docs/ja/specdojo/schemas/v1/`（言語別。Markdown 本文の構成検証用）: `.remarkrc.yaml` の `remark-md-content` の `schemas` へ、スキーマと対象 glob の対応を追加する。
- `.remarkrc.yaml` の `schemaRules` は配列を上から評価し、最初に一致したスキーマだけを適用する。対象を追加するときは、より限定的な glob を先に置く。
- `.vscode/settings.json` の `yaml.schemas` へ YAML データファイルの対応表を重複管理しない。VS Code の YAML 拡張は modeline を読み、CLI 検証も同じ宣言を読む。
- schema 検証が不要な YAML には `# specdojo-schema: none reason=<reason>` を先頭コメントで明示する。template のように modeline は必要だが完成前プレースホルダにより検証対象外とする YAML には `# specdojo-schema: validate=false reason=template` を併記する。
- スキーマの適用状況は、対象ファイルへ一時的に不正なキー（YAML データファイル・Frontmatter）や不足した章（Markdown 本文）を作り、エディタまたは検証コマンドがエラーを報告するかで確認できる。エラーが出ない場合は、意図したスキーマが適用されていない。

翻訳の `specdojo.translated_from` は正本の `locale`、翻訳時の正本ファイル全体の SHA-256 `source_hash`、翻訳日 `date` を記録します。旧形式の `commit` は読み込めますが鮮度判定には使いません。運用は [[specdojo:command-reference|コマンドリファレンス]] を参照してください。
