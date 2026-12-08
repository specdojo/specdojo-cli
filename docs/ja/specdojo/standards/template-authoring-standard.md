---
specdojo:
  id: specdojo:template-authoring-standard
  type: standard
  status: draft
---

# Template 記述標準

Template Authoring Standard

`docs/ja/specdojo/templates/` 直下と `docs/ja/specdojo/templates/<authority>/` 配下の成果物テンプレートが従うべき構成・プレースホルダ規約・禁止事項・運用ルールを定義します。プレースホルダを埋めた結果が満たすべき Frontmatter 規約は [document-metadata-standard.md](document-metadata-standard.md) を正本とし、本書では雛形側の記述方法を定義します。

## 1. 適用範囲

- 対象: `docs/ja/specdojo/templates/` 直下と `docs/ja/specdojo/templates/<authority>/` 配下のすべての成果物テンプレート `*-template.(md|yaml)`
- 対象外: `docs/ja/specdojo/exec-templates/` 配下の plan / result 生成用内部テンプレート。rulebook から宣言される型ではなく、生成処理が消費する実行基盤の部品として [plan/result ライフサイクルガイド](../guides/plan-result-lifecycle-guide.md) に従う
- 目的: テンプレートの構成・プレースホルダ記法を統一し、同じ rulebook 系統の成果物へ再利用できる雛形を提供する
- 成果物の意味要件の正本: 対応する `docs/ja/specdojo/rulebooks/` 直下または `docs/ja/specdojo/rulebooks/<authority>/` 配下の rulebook
- 見出し・キー・記入欄の骨組みの正本: rulebook frontmatter が文書 ID で宣言する template
- 完成後の Frontmatter 規約の正本: [document-metadata-standard.md](document-metadata-standard.md)
- ファイル名・ID 規則: [docs-structure-guide.md](../guides/docs-structure-guide.md)

## 2. 出力フォーマットと命名

- ファイル名は `<prefix>-template.md` / `<prefix>-template.yaml` とし、対応 rulebook の `target_format` に合わせる。
- Markdown テンプレートは、対応 rulebook の本文要件を満たす見出し構成を持つ。見出しの順序と記入欄は template を正本とし、rulebook 本文へ同じ骨組みを転載しない。
- YAML テンプレートは、対象成果物のルートキー・必須キー・型を雛形として示す。
- テンプレートファイル自身の Frontmatter も `specdojo:` 名前空間配下に実値で記述する。`specdojo.id` は同梱なら `specdojo:<prefix>-template`、利用者作成なら `<kata_authority>:<prefix>-template` とし、`specdojo.type: template`、`specdojo.status: draft` を記述する。生成物の Frontmatter は自身 Frontmatter とは別に表現する。Markdown 成果物テンプレートは、[document-metadata-standard.md](document-metadata-standard.md) の `テンプレート自身のメタ情報と生成物 Frontmatter の分離` に従い、`specdojo:` 配下の `frontmatter_template` フィールドに `specdojo:` ラッパー込みの生成物 Frontmatter を記述する。
- YAML テンプレートも自身のメタ情報（`id` / `type` / `status` / `title` / `rulebook`）をトップレベルに実値で記述する。YAML catalog（`dct-*`）を除き、生成物のメタ情報はトップレベルの `metadata_template` フィールドに記述する（[document-metadata-standard.md](document-metadata-standard.md) の `生成物メタ情報雛形（metadata_template）`）。

## 3. プレースホルダ規約

- プレースホルダは前後をアンダースコアで囲む大文字スネークケース（例: `_TASK_ID_`、`_DELIVERABLE_NAME_`）で記述する。
- 未記入や後続作業を表す箇所は共通ラベル _TODO_ を使う。
- プレースホルダ名は埋める内容が分かる名称にし、1 テンプレート内で意味を統一する。
- 固定値（変更しない記述）はプレースホルダにせず、そのまま記述する。
- すべてのプレースホルダは、埋めれば成果物として成立する粒度にする。

`deliverable scaffold` がカタログから確定できる次の値は予約済みの生成時プレースホルダとし、同じ rulebook 系統で template を共有するときに使用する。

| プレースホルダ           | 置換元                                |
| ------------------------ | ------------------------------------- |
| `_PROJECT_ID_`           | 対象 project ID                       |
| `_LOCAL_ID_`             | `deliverables[].local_id`             |
| `_DELIVERABLE_NAME_`     | `deliverables[].name`                 |
| `_DELIVERABLE_OVERVIEW_` | `deliverables[].overview`             |
| `_BASED_ON_`             | `depends_on` を project ID 化した配列 |

| 記法                   | 用途                                                                      | 例                        |
| ---------------------- | ------------------------------------------------------------------------- | ------------------------- |
| `_UPPER_SNAKE_`        | 埋めるべき可変項目（記入プレースホルダ）                                  | `_RISK_TITLE_`            |
| _TODO_                 | 後で記入・判断する箇所（記入プレースホルダ）                              | 担当 / 期限など           |
| `_PROJECT_ID_` 等      | `deliverable scaffold` が置換する予約済み生成時プレースホルダ             | `_PROJECT_ID_:_LOCAL_ID_` |
| `frontmatter_template` | 生成物 Frontmatter 雛形（Markdown 成果物テンプレート自身 Frontmatter 内） | —                         |
| `metadata_template`    | 生成物メタ情報雛形（YAML テンプレートのトップレベル。`dct-*` を除く）     | —                         |

### 3.1. 他のプレースホルダ記法との使い分け

リポジトリ内には、見た目が似た可変項目の記法が本標準の記入プレースホルダ以外に2種類ある。置換されるタイミングが異なるため、混用しない。

| 記法            | 置換タイミング                                     | 主な使用場所                                                                                                    |
| --------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `_UPPER_SNAKE_` | 作成・生成時に一度だけ置換され、成果物には残らない | `*-template.md` / `*-template.yaml` の記入欄                                                                    |
| `{lower_snake}` | 実行のたびに展開され、ファイルには記法のまま残る   | `.specdojo/exec-defaults.yaml` の `command_template`（[exec設定ガイド](../guides/exec-config-guide.md) を参照） |
| `<placeholder>` | 置換されない。説明文中で任意の値を表す総称         | ドキュメント本文・コメント（例: `providers.<provider>`。必ずインラインコードで記述する）                        |

`_UPPER_SNAKE_` が残っている生成物は未記入を意味するが、`{lower_snake}` が残っている設定ファイルは完成状態である。この区別が読み手に伝わるよう、実行時に展開される変数を `_UPPER_SNAKE_` で書かない。

## 4. 構成の原則

- Markdown の見出しは `##` から開始し、章番号は 1 始まりの連番、末尾に `.` を付ける。
- 章構成は対応成果物の rulebook が定める本文要件を満たし、同じ rulebook 系統の成果物で共有できる粒度にする。
- 見出しの順序、表の列、記入欄の配置は template を正本とする。rulebook は章の目的、必須・任意、記述上の規約を正本とする。
- YAML はキー構造・必須キー・型制約を、対象成果物の schema と整合する形で示す。
- 埋めた結果が対象 `type` のメタ情報標準（[document-metadata-standard.md](document-metadata-standard.md)）を満たすようにする。

## 5. 記述ガイド

- テンプレートは「何をどこに書くか」を示す雛形であり、内容の作り方（問い・観点）は recipe に委譲する。
- 各セクションには、何を記入するかが分かる見出し・キー・プレースホルダを置く。
- 記入例が必要な場合は、プレースホルダと区別できる形（コメントや補足行）で添える。
- 推奨表のカラム定義（例: 項目、必須、説明）を 1 つ以上提示する。
- 文書へのリンクは、対象文書が存在する場合は `[[id|title]]` 形式で、参照先の frontmatter の `specdojo.id` をそのまま記載する。project・product・型の ID の使い分けは [[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] に従う。まだ存在しない場合は `` `id` `` または `` `filename` `` のようにバッククォートで仮置きする。

## 6. 禁止事項

- 章番号なし見出し（例: `## 基本情報`）を使用しない（Markdown の場合）。
- 章番号末尾の `.` を省略しない。
- 実在のプロジェクト固有データや個人情報・機密情報を雛形に埋め込まない。
- 埋めずに成果物として成立しない曖昧なプレースホルダを残さない。
- プレースホルダ記法（`_UPPER_SNAKE_` / _TODO_ / `_PROJECT_ID_`）および `frontmatter_template` / `metadata_template` フィールド以外の独自記法を、共通ルール未定義のまま追加しない。
- 実行時展開変数の記法 `{lower_snake}` をテンプレートの記入プレースホルダとして使わない（`他のプレースホルダ記法との使い分け` を参照）。
- テンプレート本文に実装詳細（SQL 全文、具体クラス名、詳細 API 設計）を書かない。

## 7. 運用ルール

- 対応成果物の rulebook 本文要件や schema が変わった場合は、テンプレートの構成・キーを追従させる。
- プレースホルダ名を変更する場合は、対応する recipe / 生成処理との整合を確認する。
- `grade apply` はテンプレートを変更せず、評価結果と finding を `execution/grade/results/` のサイドカーに書く。テンプレート本文に評価注釈を書き込まない。
- 表は必要に応じて `SpecDojo: Format Markdown Table` コマンドで揃える。
