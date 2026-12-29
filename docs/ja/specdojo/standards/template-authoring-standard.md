---
specdojo:
  id: specdojo:template-authoring-standard
  type: standard
  status: ready
---

# Template 記述標準

Template Authoring Standard

`docs/ja/specdojo/templates/` 直下と `docs/ja/specdojo/templates/<authority>/` 配下の成果物テンプレートが従うべき構成・プレースホルダ規約・禁止事項・運用ルールを定義します。プレースホルダを埋めた結果が満たすべき Frontmatter 規約は [document-metadata-standard.md](document-metadata-standard.md) を正本とし、本書では雛形側の記述方法を定義します。

## 1. 適用範囲

- 対象: `docs/ja/specdojo/templates/` 直下と `docs/ja/specdojo/templates/<authority>/` 配下のすべての成果物テンプレート `*-template.(md|yaml)`
- 対象外: `docs/ja/specdojo/exec-templates/` 配下の plan / result 生成用内部テンプレート。rulebook から宣言される型ではなく、生成処理が消費する実行基盤の部品として [plan/result ライフサイクルガイド](../guides/plan-result-lifecycle-guide.md) に従う
- 目的: テンプレートの構成・プレースホルダ記法を統一し、同じ rulebook 系統の成果物へ再利用できる雛形を提供する
- 成果物の意味要件（章の目的、必須・任意、記述上の規約）の正本: 対応する `docs/ja/specdojo/rulebooks/` 直下または `docs/ja/specdojo/rulebooks/<authority>/` 配下の rulebook
- 骨組み（見出しの順序、表の列、キー、記入欄の配置）の正本: rulebook frontmatter が文書 ID で宣言する template
- 完成後の Frontmatter 規約の正本: [document-metadata-standard.md](document-metadata-standard.md)
- ファイル名・ID 規則: [[specdojo:id-and-file-naming-standard|ドキュメントIDおよびファイル命名標準]] の `型の文書のlocal-id`

## 2. 出力フォーマットと命名

- ファイル名は `<prefix>-template.md` / `<prefix>-template.yaml` とし、対応 rulebook の `target_format` に合わせる。
- テンプレートの骨組みを rulebook 本文へ転載しない。
- テンプレート自身のメタ情報は実値で記述する。`id` は同梱なら `specdojo:<prefix>-template`、利用者作成なら `<kata_authority>:<prefix>-template`、`type` は `template` とする。`status` は新規作成時に `draft` とし、以後は文書の状態に合わせる。
- Markdown テンプレートは、自身のメタ情報を `specdojo:` 名前空間配下に置き、生成物の Frontmatter を `specdojo:` 配下の `frontmatter_template` フィールドに `specdojo:` ラッパー込みで記述する（[document-metadata-standard.md](document-metadata-standard.md) の `テンプレート自身のメタ情報と生成物 Frontmatter の分離`）。
- `frontmatter_template` には、実値か、生成の時に置き換わるプレースホルダ（`プレースホルダ規約` の予約済みの 5 つと、ほかのコマンド専用の名前）だけを書く。生成の時に決まらない任意の項目は書かない（値が置き換わらずに残り、生成した直後の文書が Frontmatter の検査に通らないため）。
  - 例外: rulebook が必須とし、生成の時に決まらない項目（例: `cdr-template` の `applyTo`）は、記入プレースホルダで置く。
- YAML テンプレートは、自身のメタ情報（`id` / `type` / `status` / `title` / `rulebook`）をトップレベルに置き、生成物のメタ情報をトップレベルの `metadata_template` フィールドに記述する（[document-metadata-standard.md](document-metadata-standard.md) の `生成物メタ情報雛形（metadata_template）`）。
- 例外として、次のテンプレートは `metadata_template` を使わない。
  - YAML catalog テンプレート（`dct-*`）: `title` / `rulebook` などの生成物側の値をトップレベルに平坦に記述する。
  - 生成物がメタ情報を持たない設定ファイルのテンプレート（`agent-members-template.yaml`）: 生成物の中身を `content` の下に記述する。
- YAML テンプレートの先頭には、対応 schema の modeline と `# specdojo-schema: validate=false reason=template` を置く（[document-metadata-standard.md](document-metadata-standard.md) の `バリデーション`）。

## 3. プレースホルダ規約

- プレースホルダは前後をアンダースコアで囲む大文字スネークケース（例: `_TASK_ID_`、`_DELIVERABLE_NAME_`）で記述する。
- 共通ラベル（`_TODO_` / `_UNDECIDED_` / `_ASSUMPTION_` / `_CONTEXT_`）と同じ名前を、埋める値のプレースホルダに使わない（未記入の印や下書きへの指示と読み違えるため。例: 文脈名は `_CONTEXT_NAME_` とする）。
- 未記入や後続作業を表す箇所は共通ラベル `_TODO_` を使う。生成後に判断待ちや仮置きが残り得る記入欄には、`_UNDECIDED_` / `_ASSUMPTION_` を使い分けて置ける。ラベルの意味は [[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] の `文脈の目印` に従う。
- プレースホルダ名は、見出し・列名・補足コメントと合わせて読めば、埋める対象が一つに決まる名称にする（良い例: `_RISK_TITLE_`。悪い例: 説明のない `_VALUE_`）。1 テンプレート内で意味を統一する。
- 固定値（変更しない記述）はプレースホルダにせず、そのまま記述する。

`deliverable scaffold` がカタログから確定できる次の値は予約済みの生成時プレースホルダとし、同じ rulebook 系統で template を共有するときに使用する。

| プレースホルダ           | 置換元                                        |
| ------------------------ | --------------------------------------------- |
| `_PROJECT_ID_`           | 対象 project ID                               |
| `_LOCAL_ID_`             | `deliverables[].local_id`                     |
| `_DELIVERABLE_NAME_`     | `deliverables[].name`                         |
| `_DELIVERABLE_OVERVIEW_` | `deliverables[].overview`                     |
| `_BASED_ON_`             | `depends_on` の依存先を文書 ID に解決した配列 |

次のコマンドは、専用のテンプレートに限って、表の名前も置き換える。

| コマンド            | 専用のテンプレート                     | 置き換わる名前                                                                                 |
| ------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `catalog build`     | `dct-index-template.md`                | `_PROJECT_ID_`、`_STATUS_`                                                                     |
| `register add`      | `pjr-<item_type>-template.md`          | `_PROJECT_ID_`、`_PJR_DOCUMENT_ID_`、`_PJR-XXXX_`、`_<ITEM_TYPE>_TITLE_`（例: `_TODO_TITLE_`） |
| `playbook scaffold` | `pm-orchestrator-playbook-template.md` | `_PROJECT_ID_`、`_PROJECT_NAME_`                                                               |

- `_STATUS_` と `_PJR_DOCUMENT_ID_` は、ほかのテンプレートで記入プレースホルダの名前に使わない。
- `_PJR-XXXX_` は大文字スネークケースの例外とする。`register add` が置き換える既存の名前だけに認め、ハイフンを含む名前を新しく足さない。
- 専用のテンプレート以外では、表の名前は置き換わらない。`_PROJECT_NAME_` や `_RISK_TITLE_` をほかのテンプレートに書いた場合は、記入プレースホルダとして残る。

| 記法                           | 用途                                                                      | 例                        |
| ------------------------------ | ------------------------------------------------------------------------- | ------------------------- |
| `_UPPER_SNAKE_`                | 埋めるべき可変項目（記入プレースホルダ）                                  | `_RISK_TITLE_`            |
| `_TODO_`                       | 後で記入・判断する箇所（記入プレースホルダ）                              | 担当 / 期限など           |
| `_UNDECIDED_` / `_ASSUMPTION_` | 判断待ち・仮置きを示す共通ラベル                                          | `_UNDECIDED_: _TODO_`     |
| `_PROJECT_ID_` 等              | `deliverable scaffold` が置換する予約済み生成時プレースホルダ             | `_PROJECT_ID_:_LOCAL_ID_` |
| `frontmatter_template`         | 生成物 Frontmatter 雛形（Markdown 成果物テンプレート自身 Frontmatter 内） | —                         |
| `metadata_template`            | 生成物メタ情報雛形（YAML テンプレートのトップレベル。例外を除く）         | —                         |

### 3.1. 他のプレースホルダ記法との使い分け

リポジトリ内には、見た目が似た可変項目の記法が本標準の記入プレースホルダ以外に2種類ある。置換されるタイミングが異なるため、混用しない。

| 記法            | 置換タイミング                                     | 主な使用場所                                                                                                    |
| --------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `_UPPER_SNAKE_` | 作成・生成時に一度だけ置換され、成果物には残らない | `*-template.md` / `*-template.yaml` の記入欄                                                                    |
| `{lower_snake}` | 実行のたびに展開され、ファイルには記法のまま残る   | `.specdojo/exec-defaults.yaml` の `command_template`（[exec設定ガイド](../guides/exec-config-guide.md) を参照） |
| `<placeholder>` | 置換されない。説明文中で任意の値を表す総称         | ドキュメント本文・コメント（例: `providers.<provider>`。必ずインラインコードで記述する）                        |

`_UPPER_SNAKE_` が残っている生成物は未記入を意味するが、`{lower_snake}` が残っている設定ファイルは完成状態である。この区別が読み手に伝わるよう、実行時に展開される変数を `_UPPER_SNAKE_` で書かず、テンプレートの記入欄を `{lower_snake}` で書かない。

## 4. 構成の原則

- Markdown の見出しは `##` から開始し、章番号は 1 始まりの連番、末尾に `.` を付ける。
- 章構成は対応成果物の rulebook が定める本文要件を満たし、同じ rulebook 系統の成果物で共有できる粒度にする。
- YAML はルートキー・必須キー・型制約を、対象成果物の schema と整合する形で示す。
- 埋めた結果が対象 `type` のメタ情報標準（[document-metadata-standard.md](document-metadata-standard.md)）を満たすようにする。

## 5. 記述ガイド

- テンプレートは「何をどこに書くか」を示す雛形であり、内容の作り方（問い・観点）は recipe に委譲する。
- 各セクションには、何を記入するかが分かる見出し・キー・プレースホルダを置く。
- 記入例が必要な場合は、プレースホルダと区別できる形（コメントや補足行）で添える。
- Markdown テンプレートで表を使う場合は、カラム定義（例: 項目、必須、説明）を示す。
- 文書へのリンクは、対象文書が存在する場合は `[[id|title]]` 形式で、参照先の frontmatter の `specdojo.id` をそのまま記載する。project・product・型の ID の使い分けは [[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] に従う。まだ存在しない場合は `` `id` `` または `` `filename` `` のようにバッククォートで仮置きする。

## 6. 禁止事項

- 実在のプロジェクト固有データや個人情報・機密情報を雛形に埋め込まない（雛形から作るすべての成果物へ写るため）。
- 見出し・列名・補足コメントを合わせて読んでも、埋める対象が決まらないプレースホルダを残さない（書く人によって埋める内容が変わるため）。
- `プレースホルダ規約` の記法一覧にない独自記法を、共通ルール未定義のまま追加しない（生成処理が置き換えず、読み手も未記入かどうかを見分けられないため）。
- テンプレート本文に実装詳細（SQL 全文、具体クラス名、詳細 API 設計）を書かない（同じ rulebook 系統の成果物で共有できなくなるため）。

## 7. 運用ルール

- 対応成果物の rulebook 本文要件や schema が変わった場合は、テンプレートの構成・キーを追従させる。
- プレースホルダ名を変更する場合は、対応する recipe / 生成処理との整合を確認する。
- 作成・変更後は、[[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] の `バリデーション` に従い、形式（Markdown・YAML）に応じた検査を実行する。YAML テンプレートは `validate=false` により構造の検証が省略されるため、キーと schema の整合は目視で確認する。
- 表は必要に応じて `SpecDojo: Format Markdown Table` コマンドで揃える。
