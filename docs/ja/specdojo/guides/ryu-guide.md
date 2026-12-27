---
specdojo:
  id: specdojo:ryu-guide
  type: guide
  status: draft
---

# 流（進め方）ガイド

Ryu Guide

流（Ryu）は、タスクごとに選ぶ進め方で、`approach` の値で指定します。型（Kata）が「どう作るか」を支える文書、技（Waza）が「どう回すか」を担う仕組みであるのに対し、流は「型をどこまで基準にして技を使うか」を表します。迷ったら、成果物をこれから下書きするなら `draft`、既存の成果物や草案を磨き込むなら `fully-guided` を最初に検討し、基準にできる型がそろわない場合は `approach の選び方` の図で選び直してください。

**対象読者**

- 成果物を作成・更新・レビューする人、エージェント

**この文書で分かること**

- `approach` の選び方、守破離の考え方、`draft` と `fully-guided` の使い分け、文脈の置き場所の使い分け、参照の共通原則、カタログなしの進め方、型メンテナンスの進め方、review への適用

**次に読む文書**

- `approach` の値ごとの参照方針と対応テンプレートは [[specdojo:approach-reference|approach リファレンス]] を参照してください。
- 型・技・流の語の定義は [[specdojo:specdojo-philosophy|SpecDojo の考え方]] の `三つの概念と役割`、型の使い分けと作る・直す条件は [[specdojo:kata-guide|型の活用ガイド]] を参照してください。
- `approach` をタスクに設定し schedule で実行する方法は [[specdojo:schedule-design-guide|Schedule設計ガイド]] を参照してください。

## 1. 型の活用との参照分担

本ガイドは流の選択・メンテナンス・review への適用を担当します。型の活用ガイドと approach リファレンスとの参照先は次のように分けます。

| 知りたいこと                                                         | 参照先                                                                    |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| rulebook / recipe / sample / template の使い分け、型を作る・直す条件 | [[specdojo:kata-guide\|型の活用ガイド]]                                   |
| タスク目的と整備状況に応じた `approach` の選び方                     | 本ガイド `整備状況に応じた進め方（approach）`                             |
| `approach` の値ごとの流の名前・参照方針・対応テンプレート            | [[specdojo:approach-reference\|approach リファレンス]]                    |
| `approach` にかかわらず適用する参照の共通原則                        | 本ガイド `参照の共通原則`                                                 |
| 型メンテナンス（`*-maintenance`）の進め方                            | 本ガイド `型メンテナンスの進め方`                                         |
| review でどこまで型に照らすか                                        | 本ガイド `review への適用`                                                |
| つながりのある文書をまとめて作るときの、タスクをまたぐ段の並べ方     | [[specdojo:document-set-guide\|文書の一式を作るガイド]]                   |
| 型そのものを agent の段でレビューする方法                            | [[specdojo:kata-guide\|型の活用ガイド]] の `kata を agent でレビューする` |

## 2. 整備状況に応じた進め方（approach）

`approach`（進め方）は、タスクの目的と、対象成果物の rulebook / recipe / sample / template がどれだけ整備されているかに応じて選ぶプロファイルです。判断は次のように分担します。手作業でも schedule 実行でも考え方は同じです。

| 判断                                                       | 正本・担当                             | 根拠・出力                        |
| ---------------------------------------------------------- | -------------------------------------- | --------------------------------- |
| タスク目的                                                 | strategy の `approach_rules`           | 成果物ごとの `intent`             |
| 内容が作成・更新基準として信頼できるか                     | `specdojo grade`                       | grade result の `verdict`         |
| 実在・要否宣言・参照切れ・実装エビデンスと approach の導出 | コード（`schedule strategy generate`） | 生成 strategy の phase `approach` |

実行時は strategy から生成された `approach` に従います。導出規則は [[specdojo:schedule-design-guide|Schedule設計ガイド]] の `intent 宣言と approach の決定論的導出` を参照してください。

### 2.1. approach の選び方

進め方は、まずタスクの目的で分かれ、文脈で任された範囲を調べて下書きする場合は `draft`、既存成果物を磨き込む場合は `fully-guided` を選びます。その他の成果物作成・更新では型の整備状況でさらに分かれます。`fully-guided` / `recipe-guided` / `freeform` は型をどこまで基準にするかを表します。`retrofit` は実装先行時の現在動作調査、`bootstrap` / `cross-deliverable-dedup` / `cross-deliverable-check`・各 `*-authoring`・各 `*-maintenance`・`finalize` 系・`catalog-planning`・`strategy-planning` は、それぞれの目的に応じて選ぶ進め方です。値ごとの参照方針と対応テンプレートは [[specdojo:approach-reference|approach リファレンス]] で引けます。

```mermaid
flowchart TD
  P{"タスクの目的"}
  P -->|"任された文脈を調べて下書きする"| DR["draft"]
  SC["雛形 → 人が文脈を記入"] --> DR
  DR --> FG["fully-guided<br/>既存成果物を磨き込む"]
  P -->|"既存成果物を磨き込む"| FG
  P -->|"その他の成果物作成・更新"| M{"型の整備状況"}
  M -->|"必要な型が揃い信頼できる"| FG
  M -->|"recipe のみ使える"| RG["recipe-guided"]
  M -->|"型に頼れない"| FF["freeform"]
  FG --> CN["condense<br/>1 文書の冗長さを整理"] --> RV["レビュー → finalize（人が確定）"]
  P -->|"1 文書の冗長さを整理"| CN
  RG --> W["雛形から開始 → 内容を記述 → レビュー"]
  FF --> W
  P -->|"実装先行の成果物を反映・新設"| RF["retrofit<br/>実装 → 成果物"]
  P -->|"成果物と型を新規に一括整備"| BS["bootstrap"]
  P -->|"既存成果物から型だけを新規作成"| AU["各 authoring<br/>成果物 → 新しい型"]
  P -->|"成果物群の重複を整理"| DD["cross-deliverable-dedup"]
  P -->|"採点の前に成果物群を突き合わせる"| CK["cross-deliverable-check"]
  P -->|"型を見直す"| MT["各 maintenance<br/>成果物 → 型"]
  P -->|"human が確定する"| FIN["finalize / bootstrap-finalize<br/>status を ready へ昇格"]
  P -->|"カタログ・strategy を作る"| PL["catalog-planning / strategy-planning"]
```

`draft` は文脈で任された調査・下書きのための段であり、型の件数からは自動選択しません。整備状況で分岐するのは成果物の作成・更新（`fully-guided` / `recipe-guided` / `freeform`）だけです。`bootstrap` / `retrofit` / `condense` / `cross-deliverable-dedup` / `cross-deliverable-check` / 各 `*-maintenance` / `finalize` 系は目的別のフェーズであり、型が何件そろっているかだけでは選びません。とくに `bootstrap` は「型が1件でも欠ける」ことを理由に選ばず、`undecided` の型を含めてどの型が必要かを作成条件に照らして判断し、成果物と必要な型を一式で初期整備する場合に限って選びます。不要な recipe / sample / template は rulebook frontmatter へ `not-needed` と宣言し、作成対象へ含めません。基準にできる型が無くても、初期整備の対象でなければ `freeform` です。

`approach` を指定しない場合は、存在するすべての型（rulebook / recipe / sample / template）をそれぞれの役割に沿って活用します。schedule で `approach` をどこで設定し `exec refresh` でどう解決するかは [[specdojo:schedule-design-guide|Schedule設計ガイド]] を参照してください。

### 2.2. 守破離の考え方

成果物の作成・更新に使う流のうち、`draft` を除く三つは、型との関係を表す守破離に対応します。「守」（`fully-guided`）は型をそのまま守り、「破」（`recipe-guided`）は型を基準にしながら工夫し、「離」（`freeform`）は型から離れて完了条件と根拠から組み立てます。守破離は品質の序列ではなく、タスクの目的と型の整備状況に応じて進め方を選ぶための名前です。

### 2.3. draft と fully-guided の使い分け

`draft` と `fully-guided` は、未作成または下書き段階の成果物を段階的に仕上げるために組み合わせて使います。基本の流れは、雛形 → 人が文脈を記入 → `draft` → `fully-guided` → `condense` → review → `finalize`（人）です。

| 観点                    | `draft`（下書き）                                                              | `fully-guided`（磨き込み）                                                   |
| ----------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| 目的                    | 文脈で任された調査・技術選定を行い、下書きを作成する                           | 既存の草案を型に適合させ、構造・用語・整合性を磨き込む                       |
| 根拠のない具体化        | **任された範囲に限り解除**。外部情報（Web や公式資料）を調べて値を決めてよい   | **厳格に禁止**。宣言された文書で裏付けが取れる範囲のみ修正・補完する         |
| 外部調査・選定          | 行う。選定した値は成果物内で「提案」として示し、出典と選定理由を result に残す | 行わない。新たな外部探索や独自選定はせず、既存記述を整理する                 |
| template の参照         | 参照する（雛形から章構成や初期記述を起こす）                                   | 参照しない（既に草案があるため型のみ参照）                                   |
| 文脈の目印 `_CONTEXT_:` | 指示を本文へ反映したら目印を削除し、元の指示と選定内容を result に写す         | 反映・削除しない。残存している指示は未決論点（`_TODO_`）として result に残す |
| 主な適用タイミング      | 成果物の新規作成時、技術スタックや方式の調査・選定を agent に委任する段        | `draft` による草案作成後、または既存成果物の改訂・品質向上を行う段           |

### 2.4. 文脈の置き場所の使い分け

文脈（前提・制約・調査委任の指示）を agent に渡す場所には、成果物内の `_CONTEXT_:`、個票の `入力`（`--input`）、カタログの `brief` の 3 つがあります。それぞれの特徴と適した用途に応じて使い分けます。

| 置き場所                   | 指定方法                                                                                       | 特徴と適した用途                                                                                                                                            | ライフサイクル・反映先                                                                                                                                          |
| -------------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 成果物内の `_CONTEXT_:`    | 成果物の対象段落の先頭に `_CONTEXT_:` と記述（文書全体なら先頭章、特定項目なら該当見出し直下） | 特定の章や構成に局所化した指示、雛形を確認しながらその場で書き込みたい前提・調査指示                                                                        | `draft` が本文反映後に削除して result に記録。残っていれば `finalize` 系では人が承認せず差し戻し、`status: ready` では `lint:fm` で error                       |
| 個票の `入力`（`--input`） | `register add` / `register update` の `--input <text>` で指定                                  | オーケストレーターや人との対話から得た前提、単発の制約、調査・選定の委任範囲。成果物ファイルを開かずに起票時に渡したい文脈                                  | 個票の「入力」節に記録され、指定時のみ register 経由の plan に前提として展開される                                                                              |
| カタログの `brief`         | カタログ（`dct-*.yaml`）の成果物定義に `brief: \|` で記述                                      | プロジェクトや成果物群全体で継続して渡したい共通前提（採用技術スタック、基盤条件など）。複数成果物で YAML アンカー（`&anchor` / `*anchor`）による共有が可能 | カタログに保持され、指定時のみ schedule / register 両経路の `draft`（edit）と `fully-guided`（edit / review）の plan に展開される（他 `approach` には載らない） |

#### 2.4.1. 文脈を渡して作成する具体例（TSD の技術選定）

たとえば、技術スタック詳細定義（TSD）を「静的サイトで主流の技術スタックで書く」と指示して作成する場合、文脈の置き場所によって次のように渡します。

- **カタログの `brief` で渡す場合（プロジェクト共通の前提）**:
  サイト全体の技術方針として静的サイト構成が決まっている場合、カタログ（`dct-*.yaml`、構造と必須項目は [[specdojo:dct-rulebook|成果物カタログ（ドメイン別）作成ルール]] を参照）の `groups[].deliverables[]` に `brief` を定義します。

  ```yaml
  id: prj-0001:dct-architecture
  type: project
  status: draft
  title: 成果物カタログ（アーキテクチャ）
  rulebook: specdojo:dct-rulebook
  project_id: prj-0001
  domain: architecture
  base_path: /docs/ja/projects/prj-0001/architecture
  groups:
    - deliverables:
        - local_id: tsd-frontend-site
          name: フロントエンド技術スタック詳細定義
          kind: work
          overview: フロントエンドの採用技術と設定方針を定義する
          brief: |
            静的サイト構成を採用する。主流の技術スタック（Astro 等）を基本とし、ビルド性能と拡張性を重視する。
          path: tsd-frontend-site.md
          rulebook: specdojo:tsd-rulebook
          done_criteria:
            - text: 採用技術と選定理由が確認できること
              roles: [ARC]
              viewpoint: vp-arc-technical-constraints
  ```

- **個票の `入力`（`--input`）で渡す場合（対話からの委任指示）**:
  対話を通じて「静的サイトで主流の技術スタックを調べて下書きしてほしい」と決まった場合、成果物ファイルを開かずに起票コマンドで前提を渡します。

  ```bash
  specdojo register add \
    --project prj-0001 \
    --type todo \
    --title "フロントエンドTSDの下書き" \
    --approach draft \
    --target prj-0001:tsd-frontend-site \
    --input "静的サイトで主流の技術スタック（Astro 等）を調査し、選定理由と構成を下書きする"
  ```

- **成果物内の `_CONTEXT_:` で渡す場合（章ごとの局所的な指示）**:
  まず `deliverable scaffold` で成果物の雛形を作成します。カタログにある成果物は `--target` で 1 件だけ指定して作成でき、カタログにない成果物は `--target-path` と `--target-rulebook` を添えて作成します（template のない rulebook でも `deliverable_type` を引き継いだ最小雛形が生成されます）。

  ```bash
  # カタログにある成果物を 1 件だけ指定して作成する場合
  specdojo deliverable scaffold \
    --project prj-0001 \
    --target prj-0001:tsd-frontend-site

  # カタログにない成果物を雛形にする場合
  specdojo deliverable scaffold \
    --project prj-0001 \
    --target prj-0001:tsd-custom-tool \
    --target-path docs/ja/projects/prj-0001/architecture/tsd-custom-tool.md \
    --target-rulebook specdojo:tsd-rulebook
  ```

  雛形を作成した後、特定の章（「採用技術・設定」章など）に直接指示を置きたい場合に記述します。

  ```markdown
  ## 4. 採用技術・設定

  _CONTEXT_: 静的サイトで主流の技術スタック（Astro 等）を調査し、選定したフレームワークやライブラリの採用値・選定理由・反映方法を提案として表にまとめてください。
  ```

  `draft` はこの指示を読んで外部情報を調査し、選定値を「提案」として記述した上で `_CONTEXT_:` を削除し、result に出典・選定理由と元の指示を記録します。続く `fully-guided` が、その草案を tsd の型に合わせて磨き込みます。

### 2.5. 参照の共通原則

成果物の作成・更新での参照範囲、既存記述の扱い、新規具体化の条件は次のとおりです。`freeform` を除き、plan 未宣言のプロジェクト文書は独自に探索しません。

| `approach`      | 参照範囲                                                                                                                                                                                                                   | 既存記述の扱い                                                                     | 新規の具体化（パス・コマンド・設定値など）                                                   |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `draft`         | 対象成果物、宣言された型（template 含む）、`depends_on`、`based_on`、`project_context`、個票の `入力`、カタログの `brief`、成果物内の `_CONTEXT_:`、edit の `evidence_refs`、任された調査に必要な出典つき外部情報          | 未作成なら template を骨組みにし、既存の下書きがあれば尊重して加筆する             | 任された範囲に限り外部調査で値を決め、成果物に「提案」と示して出典・選定理由を result に残す |
| `fully-guided`  | 対象成果物、宣言された rulebook（併せて適用する rulebook 含む）・recipe・sample、`depends_on`、`based_on`、`project_context`、個票の `入力`、カタログの `brief`、edit の `evidence_refs`（template・外部情報は参照しない） | 既存記述を尊重し、下記の修正条件・例外に当たる箇所だけ変更する                     | sample を除く参照範囲で裏付けが取れる場合に限る                                              |
| `recipe-guided` | 対象成果物、recipe、`depends_on`、`project_context`、個票の `入力`、edit の `evidence_refs`（`brief` は展開されない）                                                                                                      | 既存記述を尊重して不足を加筆し、修正は `depends_on` の最新決定と矛盾する箇所に限る | 参照範囲で裏付けが取れる場合に限る                                                           |
| 未指定          | 対象成果物、存在するすべての型（template 含む）、`depends_on`、`project_context`（→ [[specdojo:waza-guide\|技の全体ガイド]]）                                                                                              | `fully-guided` と同じ修正条件・例外を適用する                                      | sample・template を除く参照範囲で裏付けが取れる場合に限る                                    |
| `freeform`      | `depends_on`、プロジェクト文脈、類似成果物の実例、必要に応じた出典つき外部情報                                                                                                                                             | `depends_on` や文脈と矛盾・陳腐化した記述を破棄し、有効な記述を活かして加筆する    | 類似実例・プロジェクト文脈・出典つき外部情報を根拠に記述する                                 |

共通して適用する原則は次のとおりです。

- 書き方の矛盾時の優先: `draft` / `fully-guided` / 未指定は rulebook（規約）を優先し、template の章構成が食い違っても rulebook を正とします。`recipe-guided` は rulebook を基準に含めないため recipe を優先します。
- edit の実装の根拠と未作成の依存: `draft` / `fully-guided` / `recipe-guided` の edit は `evidence_refs` を読み取り専用で参照します（`targets`・変更範囲・commit 対象外。未指定・カタログなしでは異常終了しない）。実装は現在動作の事実、rulebook（`recipe-guided` では recipe）は書き方、`depends_on` と個票の `入力` は意図された仕様の根拠です。未承認の乖離は意図された仕様を保持して result に記録し、実装から業務判断や将来方針を推測しません。未作成の `depends_on` は plan にインラインコードと「未作成」で示し、異常終了せず `_TODO_` / `_ASSUMPTION_` と不足する根拠・次のアクションを残します。review や他 `approach` の参照方針は変わりません。
- 既存記述の尊重（`fully-guided` / 未指定の条件と例外）:
  - 修正する条件: `depends_on` の最新決定と明確に矛盾する箇所、および rulebook の必須要素の欠落・禁止事項への抵触・章構成の不適合だけを最小限修正し、不足を加筆・補強します。型への適合は全面書き換えではなく、既存記述を保持した章立ての移し替えと必須要素の補完で行います。
  - 例外（統合・削除）: 同一成果物内の重複記述は正本を 1 か所に定めて統合し、rulebook の必須要素にも `done_criteria` にも寄与しない記述は削除して、判断根拠を result に記録します（`recipe-guided` は統合・削除の対象外）。
  - 修正しない条件: 完成度・整合性・読みやすさの向上だけを理由には修正しません。rulebook が複数の構成（領域単位・グループ単位など）を許容する場合も、他章との見た目の整合を理由により詳細な構成へ書き換えません。
- 根拠のない具体化の禁止:
  - 裏付けの条件: 表の条件（`retrofit` は `evidence_refs` を含む）で裏付けが取れない場合、既存記述が曖昧・不完全でも、完成度向上の目的だけで断定的に具体化しません（sample は形式の参考に限る）。
  - 未確定箇所の扱い: `draft` の委任外や裏付けの無い箇所は `_TODO_` / `_ASSUMPTION_` で論点を残します。品質上の根拠不足は grade が該当 viewpoint で評価し、review は評価を付け直しません。
- 判断根拠の記録: 参照した文書・しなかった文書とその理由を成果物または result に残します（特に `recipe-guided` / `freeform`）。後から型を整備する材料になります。
- 判定基準の優先: `done_criteria` と grade 結果が判定基準を示す場合はそれらを優先します。本原則は、判定基準だけでは読み取れない「どこまで参照に照らすか」を補います。
- 前提・概要・判定基準の使い分け: カタログの `overview`（目的を 1 文で表す概要）、`brief`（外から渡す共通前提。展開対象と共有方法は `文脈の置き場所の使い分け` を参照）、`done_criteria`（検証可能な完了条件）を区別し、前提を混同せず検証可能な基準だけを `done_criteria` に記載します。

### 2.6. 成果物カタログなしで進める

register からの `draft`・`fully-guided`・`condense`・`recipe-guided`・`freeform`・`retrofit`・`bootstrap`・`finalize`・`bootstrap-finalize`・`cross-deliverable-check` は、カタログなしでも使えます（`cross-deliverable-dedup` はカタログ必須）。`cross-deliverable-check` は既存の文書だけを 2 件以上指定します。既存成果物は文書索引と frontmatter の `specdojo.rulebook` から型を辿り、新規成果物は起票時にパスと rulebook ID を指定します。

カタログの `done_criteria` はないため、個票の完了条件と rulebook を完了基準にします。`approach` ごとの条件は次のとおりです。

- `fully-guided` には `not-needed` を除く型一式、`recipe-guided` には recipe が必要で、不足時は起票を拒否します。`condense` は既存成果物に限ります。`retrofit` は調査する実装のパスを個票に明記します。
- `bootstrap` は型の不足を許容し、新規 rulebook ID と設定の `kata_authority` から未作成の型候補を plan に展開し、作成した rulebook を成果物の `specdojo.rulebook` に記入します。
- `finalize` と `bootstrap-finalize` は既存文書だけを対象とし、個票の完了条件をチェック表にして、前者は成果物、後者は成果物と frontmatter から辿る型一式を人が確定します。

起票例は [[specdojo:quick-start-guide|Quick Start ガイド]]、指定オプション・保存項目・検証と解決の規則は [[specdojo:command-reference-register|CLIコマンドリファレンス（register）]] の `register add` を参照してください。

## 3. 型メンテナンスの進め方

`rulebook-maintenance` / `recipe-maintenance` / `sample-maintenance` / `template-maintenance` は、通常の成果物作業とは参照の向きが逆になる進め方です。作成・更新かレビューかを `mode`（`edit` / `review`）で表す点は他の `approach` と同じです。

型を直す条件は [[specdojo:kata-guide|型の活用ガイド]] の `型を作る・直す条件` を参照してください。以下では、見直しを実行する流の参照方法を説明します。

メンテナンスのタスクでは、対象の型を「見直す対象」として扱い、複数の成果物・review result・対象領域の慣行を根拠に妥当性を見直します。対象の型に finding がある場合は、finding の message と同じ viewpoint の判定根拠から指摘の根拠となる規範を特定し、紐づく rulebook / recipe / sample / template や執筆標準も必要な根拠として読みます。たとえば rulebook との構成不整合を指摘する finding では、成果物の有無にかかわらず rulebook を正として照合します。

手入れの edit plan は、対象の型自身の指摘に加え、`成果物から届いた Kata が原因の finding` 節に、rulebook 宣言からその型を辿れる成果物の指摘を取り込みます。成果物の grade が finding に付けた原因 `cause`（形式と付与条件は [[specdojo:command-reference-grade|CLIコマンドリファレンス（grade）]] の `grade` を参照）のうち、対象の種類と一致する型原因（`kata`）だけを選び、現在の成果物ハッシュと一致する最新サイドカーから、成果物・行・観点・内容・型の箇所を 1 件ずつ載せます。`document` の指摘と、成果物が評価後に変わった古い指摘は取り込みません。`fully-guided` の磨き込み plan は、型が原因でも成果物側の修正が必要なため、全指摘を原因付きで載せます。

同じ節には、宣言済みの型が原因の `condense` の記録も取り込みます。成果物ごとに最新の完了済み result を選び、空の記録で古い記録が復活しないようにします。出どころを `source=grade` / `source=condense` で区別し、`condense` は result ID と修正前の場所・種類・直し方・理由・型の箇所を示します。`document` の記録は取り込みません。記録形式は [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]] を参照してください。

根拠の種別を一律に必須化せず、finding ごとに指摘の解消を判定できる資料を使います。成果物または review result がないことだけを理由に根拠不足とは判定しません。finding の message と判定根拠、対象の型から辿れる関連文書、該当する執筆標準、利用可能な成果物・review result・対象領域の慣行を確認しても修正内容を確定できない場合に限り、根拠不足として見送ります。見送る場合は、確認した資料、判断できなかった理由、不足している根拠、次のアクションを result に記録します。

`schedule strategy generate` は `bootstrap-kata-set` の初期整備後と、`improve-kata` の `kata_target: rulebook` に、rulebook → recipe → sample → template の見直し段を生成します。他の型を直接指定した `improve-kata` はその型だけが対象です。手で strategy を組む場合は、`approach: rulebook-maintenance` のように対象を指定した `phase` / `phase_set` を記述します（[[specdojo:schedule-design-guide|Schedule設計ガイド]]）。

rulebook frontmatter で `not-needed` と宣言された型はメンテナンス対象ではなく、strategy へ対応する `*-maintenance` フェーズを生成しません。作成が必要になった場合は、先に要否判断の根拠と rulebook frontmatter の宣言を更新します。

## 4. review への適用

review でも「整備状況に応じた進め方（approach）」を使います。ただし、review は grade が行った成果物の品質評価を繰り返しません。approach は、変更内容・plan・実行記録・完了条件を照合するときに参照する文書の範囲として、次のように読み替えます。

通常の成果物編集では観点別の自己レビューを行わず、`done_criteria` を「完了の狙い」として扱います。多観点での品質評価と証跡は grade が担い、独立した review は grade 結果を事実としてタスクの完了可否を判断します。以下の `approach` ごとの参照方針は、編集時の記述と review の照合範囲に適用します。

- `draft`: 文脈で任された範囲の下書き、提案の表示、出典と選定理由・元の指示の記録をタスクの完了条件と照合します。
- `fully-guided`: 宣言された参照と、edit plan に展開された既存成果物の磨き込み範囲を照合します。品質上の適合性は grade 結果を使い、review が新しい level や finding を付けません。
- `recipe-guided`: recipe と edit plan に限定して作業範囲を照合し、rulebook / sample / template を新たな判定基準として持ち込みません。
- `freeform`: カタログの `done_criteria`、対応 schema、edit plan が示した既存の類似成果物やプロジェクト文脈を、完了条件の照合資料として使います。
- `rulebook-maintenance` / `recipe-maintenance` / `sample-maintenance` / `template-maintenance`: 「型メンテナンスの進め方」に従い、対象の型と edit plan の完了条件を照合します。型そのものの品質評価は、review 前段で実行した型の grade 結果を使います。
- `approach` に関わらず、判断根拠は対象成果物・型・plan・実行記録を実際に読んで得た具体的な観察に限ります。実行 agent（executor）の最終メッセージや result の自己申告を、そのまま、または言い換えて根拠として扱いません。対象成果物の内容と executor の報告が一致しない場合は、対象成果物側を優先して未充足事項・改善指示に記録します。
- 判断の根拠をレビュー結果に残します。

## 5. 関連ドキュメント

- [[specdojo:approach-reference|approach リファレンス]]: `approach` の値ごとの流の名前・参照方針・対応テンプレート
- [[specdojo:kata-guide|型の活用ガイド]]: rulebook / recipe / sample / template それぞれの役割と使い分け
- [[specdojo:practice-system-composition-guide|型の構成ガイド]]: 型の 8 種の構成と役割
- [[specdojo:schedule-design-guide|Schedule設計ガイド]]: `approach` をタスクに設定し schedule で実行する方法
- [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]]: `exec plan` / `exec run` による plan・result の生成・命名・再実行
- [[specdojo:exec-operation-guide|exec運用ガイド]]: exec plan を使った実行フロー
- [[specdojo:review-guide|レビューガイド]]: レビューの進め方と、型の活用方法
- [[specdojo:waza-guide|技の全体ガイド]]: プロジェクトコンテキストなど plan 生成時に渡す設定
