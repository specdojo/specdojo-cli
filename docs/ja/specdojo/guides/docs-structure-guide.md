---
specdojo:
  id: specdojo:docs-structure-guide
  type: guide
  status: ready
---

# ドキュメント構成ガイド

Document Structure Guide

SpecDojoで扱うドキュメントの全体構成について、以下のガイドラインを示します。
本書は、文書の分類、ライフサイクル、論理的な関係、配置を扱います。

**対象読者**

- SpecDojo を導入し、プロダクト文書とプロジェクト文書の配置を設計する利用者、リポジトリ管理者

**この文書で分かること**

- SpecDojo Unit、文書分類、ドキュメントオーナー、命名方針、標準ディレクトリ構成の考え方
- 成果物と型（Kata、philosophy / standard / rulebook / recipe / sample / template）の関係
- 成果物カタログ（dct）・Schedule（sch）・実行管理（exec）の関係

**次に読む文書**

- 要求・要件・仕様・設計・実装の違いは [[specdojo:needs-to-implementation-philosophy|要求から実装までの考え方]] を参照してください。
- トラックの構成と実行順序は [[specdojo:track-design-guide|トラック設計ガイド]]、各成果物の目的は [[specdojo:deliverables-reference|成果物リファレンス]] を参照してください。
- ファイル単位の完全なディレクトリ構成は [[specdojo:directory-layout-reference|ディレクトリレイアウトリファレンス]] を参照してください。

**この文書が扱わないこと**

- 要求・要件・仕様・設計・実装の定義そのもの
- プロジェクトで成果物を選定・検討する順序や GO/NOT GO の判断
- Schedule 上の詳細な実行順序・担当者・日付・反復（構造的な関係ではなく運用の詳細は [[specdojo:schedule-design-guide|Schedule設計ガイド]] / [[specdojo:schedule-operation-guide|Schedule実行運用ガイド]] を参照）

本書の分類と構成は、文書の管理単位と配置を表します。開発工程や成果物の作成順を表すものではありません。

目的に応じて、最初から全章を読む必要はありません。

| 確認したいこと                    | 読む章                                                                      |
| --------------------------------- | --------------------------------------------------------------------------- |
| 文書の分類と責任の考え方          | `SpecDojoで扱うドキュメントの全体構成`〜`ドキュメントオーナー`              |
| 成果物・DCT・Schedule・execの関係 | `成果物と型の関係`〜`成果物カタログ・Schedule・実行管理の関係`              |
| ディレクトリの命名・構成方針      | `ディレクトリ・ファイルの命名ルール` 以降                                   |
| プロダクトと別リポジトリで運用    | `別リポジトリ構成`                                                          |
| ファイル単位の完全な配置一覧      | [[specdojo:directory-layout-reference\|ディレクトリレイアウトリファレンス]] |

## 1. SpecDojoで扱うドキュメントの全体構成

- SpecDojo Unit とは、1つのプロジェクトリポジトリ（1つの `docs/` ルート）にまとめるプロジェクトドキュメントと型（Kata）の管理境界です。SpecDojo CLI の実行、doc index の生成、成果物IDの一意性は Unit を単位とします。
- 1つの SpecDojo Unit には複数のプロジェクトが存在し、プロジェクトごとにプロジェクトドキュメントを作成します。
- Unit とプロダクトは 1 対 1 ではありません。各プロジェクトは `.specdojo/specdojo.config.json` の `repos` で、変更するプロダクトリポジトリを宣言します。同じプロダクトを複数のプロジェクトから管理することも、別のプロダクトを管理するプロジェクトを同じ Unit に足すこともできます（例: `app1-specdojo/` の prj-0001 と prj-0002 が `app1/` を、prj-0003 が `app1-lp/` を管理する）。
- 既定の別リポジトリ構成では、プロダクトドキュメントを各プロダクトリポジトリへ、プロジェクトドキュメントと型をプロジェクトリポジトリへ置きます。同一リポジトリ構成では、プロダクトドキュメントも Unit の `docs/` ルートに置きます。
- 成果物IDは、原則として SpecDojo Unit 内で一意にします。複数の SpecDojo Unit を横断して扱う場合は、必要に応じて Unit ID と成果物IDの組み合わせで識別します。

### 1.1. 構成の選び方

利用プロジェクトでは、SpecDojo の成果物更新、登録簿の状態遷移、exec の実行記録をプロダクトの Git 履歴から分離する **別リポジトリ構成を既定**とします。成果物と実装が同じ変更で動き、履歴も一体として扱う必要がある場合に限り、同一リポジトリ構成を選びます。CLI はどちらの構成も許容し、この選択を強制しません。

別リポジトリ構成の配置と現行実装の制約は `別リポジトリ構成` を参照してください。

翻訳を作成・更新するときは、確認した正本のファイル全体の SHA-256 と翻訳日を `translated_from` に記録します。古さの一覧と確認方法は [[specdojo:command-reference|コマンドリファレンス]] の `index stale-translations` を参照してください。

## 2. ドキュメントの分類

ドキュメントは、プロダクトドキュメントとプロジェクトドキュメントの2種類に分類されます。

### 2.1. プロダクトドキュメント

**プロダクトの最新状況を説明するドキュメントです**。

プロダクトを新規に構築する際に作成されて、プロダクトを改修する毎に更新されます。プロダクトの、

- 要件〜設計に関する定義
- 品質保証に関する定義

について記載します。プロダクトのライフサイクルにわたって管理されます。

プロダクトドキュメントは、

- 常に「現在の正」を表します。
- プロジェクト固有の判断や経緯は含めず、必要な場合はプロジェクトドキュメントから反映されます。
- ドキュメントの改定履歴はバージョン管理システムで管理します。

### 2.2. プロジェクトドキュメント

**プロダクトの構築時や改修時に、プロジェクト毎に作成されるドキュメントです**。

個別プロジェクト毎の、

- 業務要求: 目的・狙い、スコープ、課題と対策
- 現状、導入・変更の影響、移行計画
- プロジェクトマネジメント

について記載します。プロジェクト完了後はアーカイブされます。

## 3. ドキュメントオーナー

次の記号は、構成図で成果物の主な判断観点を簡潔に示すための分類です。Scheduleや `pm-roles.yaml` で使用する Role code ではありません。

| オーナー         | 記号 | 略称 | 役割                       |
| ---------------- | ---- | ---- | -------------------------- |
| ビジネスオーナー | 🧭   | BO   | 最終的な価値判断の主体     |
| エンジニア       | ⚙️   | EN   | 技術的実現と品質判断の主体 |

実際の責任は Role code で定義します。🧭 は主に `PO` / `BA`、⚙️ は主に `ARC` / `DEV` / `QE` に対応しますが、プロジェクトごとの責務分担を正とします。Role、Member、Task owner の定義は [[specdojo:people-and-organization-definition-standard|人と組織の定義標準]] を参照してください。

## 4. ドキュメントの構成

### 4.1. 凡例

```mermaid
flowchart TB
  プロダクトドキュメント["プロダクト<br>ドキュメント<br>🧭 or/and ⚙️"]
  プロジェクトドキュメント["プロジェクト<br>ドキュメント<br>🧭 or/and ⚙️"]
  成果物((成果物))
  classDef projectWise fill:#fff3bf,stroke:#f08c00,color:#000;
  classDef productSpec fill:#d0ebff,stroke:#1c7ed6,color:#000;

  class プロジェクトドキュメント projectWise;
  class プロダクトドキュメント,成果物 productSpec;
```

### 4.2. ドキュメント構成図

次の図は文書群の包含関係と論理的な関係を示します。矢印は、成果物の作成順や Schedule 上の依存関係を表すものではありません。

```mermaid
flowchart TB
  subgraph Project[プロジェクト]
  direction TB
    subgraph Needs[要求]
      direction TB
      OBJ["目的・狙い<br>🧭"]
      SCP["スコープ<br>🧭"]
      CS["課題と対策<br>🧭"]
    end
    PM["プロジェクトマネジメント<br>🧭 / ⚙️"]
  end

  subgraph D2M[開発〜移行]
    direction TB
    subgraph D2T[開発〜テスト]
      direction TB
      subgraph Product[プロダクト]
      direction LR
        BM((ビジネス<br>モデル))
        Data((データ))
        Srv((サービス))
        BM<-->Data<-->Srv
        BM<-->Srv
      end

      subgraph Development[プロダクトの要件〜設計]
      direction TB
        subgraph BusinessSpec[業務仕様群<br>（業務要件を含む）]
          BS["業務仕様<br>🧭"]
          EI["外部I/F仕様<br>🧭 / ⚙️"]
        end
        SD["システム設計<br>⚙️"]
        ACH["アーキテクチャ設計<br>⚙️"]
        BS-->SD
        EI-->SD
        ACH-->SD
      end

      subgraph Quality[プロダクトの品質保証]
      direction TB
          NFR["非機能要件<br>🧭 / ⚙️"]
          BAC["業務受入条件（仕様）<br>🧭"]
          SAC["システム受入条件（仕様）<br>⚙️"]
          TST["テスト仕様・設計・実装<br>🧭 / ⚙️"]
          NFR-->SAC-->TST
          BAC-->TST
      end

      Development-->|実装|Product
      Quality-->|品質保証|Product
    end
    subgraph Migration[移行]
      MYG["移行設計<br>🧭 / ⚙️"]
    end
    D2T<-->Migration
  end

  subgraph Operation[運用]
    OPS["運用設計<br>🧭 / ⚙️"]
  end

  Project <-->|目的・狙い／マネジメント| D2M <-->Operation

  classDef projectWise fill:#fff3bf,stroke:#f08c00,color:#000;
  classDef productSpec fill:#d0ebff,stroke:#1c7ed6,color:#000;

  class OBJ,SCP,CS,PM,MYG projectWise;
  class BS,EI,ACH,SD,NFR,BAC,SAC,TST,BM,Data,Srv,OPS productSpec;
```

※補足事項

- 図中のアーキテクチャ設計は、個別仕様に先立つ全体構造の設計を表します。
- 「業務要件を含む」とは、業務仕様の冒頭に業務要件相当（対象範囲・成功条件・制約等）を含めることを指します。

## 5. 成果物と型の関係

成果物と、その作成を支援する型（Kata、philosophy / standard / rulebook / recipe / template / sample / guide / reference）の関係、各種別の役割、成果物への紐付け方（解決の仕組み）は [[specdojo:practice-system-composition-guide|型の構成ガイド]] を正本とします。`approach` に応じた rulebook / recipe / sample / template の参照方針は [[specdojo:approach-reference|approach リファレンス]] を参照してください。

## 6. 成果物カタログ・Schedule・実行管理の関係

成果物とその実行管理は、次の2つの軸で整理できます。

```text
[内容分類軸]（時間を含まない・静的）
  ドメイン（成果物の領域毎のまとまり）
    └─ 成果物 ──(概念体系: 要求/要件/仕様/設計/実装)

[実行管理軸]（時間・順序を含む・動的）
  スケジュール
    └─ トラック（対象成果物スコープを決める）
        └─ 実行フェーズ / パス（作業段階のテンプレート、または横断処理）
            └─ タスク（成果物×フェーズ の実行アトム）
```

内容分類軸は成果物の性質を表す静的な分類で、実行順序を固定しません。実行管理軸は、成果物をいつ・どの単位でまとめて進めるかを表す動的な管理構造です。要求・要件・仕様・設計・実装の違いは [[specdojo:needs-to-implementation-philosophy|要求から実装までの考え方]] を参照してください。

### 6.1. dct・sch・execの対応

| 情報                | 主な役割                                                             | 担当ファイル                                             |
| ------------------- | -------------------------------------------------------------------- | -------------------------------------------------------- |
| 成果物カタログ      | 管理する成果物、配置、依存関係、完了条件を定義する                   | `dct-<domain>.yaml`                                      |
| トラック            | 対象成果物のスコープを決め、実行系列としてまとめる                   | `sch-track-<track>.yaml` / `sch-strategy-<track>.yaml`   |
| 実行フェーズ / パス | 成果物ごと、または成果物群を横断して適用する作業段階を定義する       | `sch-strategy-<track>.yaml`                              |
| タスク              | 成果物×フェーズ から生成される実行アトム。担当・期限・依存関係を持つ | `sch-track-<track>.yaml`（生成物）                       |
| plan                | 一回の作業で確認・変更する対象と手順を示す                           | `execution/runs/<出どころ>/<項目 ID>/<run ID>/plan.md`   |
| result              | 実施内容、確認結果、残課題を記録する                                 | `execution/runs/<出どころ>/<項目 ID>/<run ID>/result.md` |
| 実行イベント        | claim / complete / block などの実行履歴を表す                        | `execution/exec/events/`                                 |
| 実行生成物          | Ready、状態スナップショット、クリティカルパスなどを表す              | `execution/generated/`                                   |

実行記録は次の配置で保持します。出どころは `register`・`schedule`・`job` です。`<run ID>` の段は項目 ID を繰り返さない `<UTC>-<rand>` で、リポジトリの根から 200 文字以内を目安にします。項目 ID と run ID の決め方、長さの目安と旧名のディレクトリの移し方は [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]] を参照してください。

```text
execution/
  runs/<出どころ>/<項目 ID>/<run ID>/
    plan.md
    result.md
    evidence.json
    pipeline-state.json
    executor.log
    reporter-attempt-<n>.stdout.log
    reporter-attempt-<n>.stderr.log
  conventions/
  exec/events/<task-id>/
  grade/results/
  generated/
```

job の定義はプロジェクト直下の `jobs/` に置き、Job の状態の JSON は run のディレクトリの `job-run.json` に置きます。run の外の記録（朝報告・止めた記録・見張りの event など）の置き場は、同じガイドの「記録の置き場と名前の一覧」を参照してください。`exec/trials/` は比較実験の記録であり、通常の run とは別に管理します。配置の検査は [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]] の「配置の検査」を参照してください。

### 6.2. 展開の流れ

```mermaid
flowchart LR
  DCT["成果物カタログ<br/>成果物・依存関係・完了条件"]
  TRACK["トラック<br/>対象成果物のスコープを決める"]
  PHASE["実行フェーズ / パス<br/>作業段階のテンプレート、または横断処理"]
  TASK["タスク<br/>成果物×フェーズ の実行アトム"]
  PLAN["plan<br/>今回何を行うか"]
  WORK["人・エージェント<br/>作成・更新・レビュー"]
  RESULT["result<br/>何を行ったか"]
  DEL["成果物"]

  DCT --> TRACK --> PHASE --> TASK --> PLAN --> WORK
  WORK --> RESULT
  WORK --> DEL
  RESULT --> TASK
  DEL --> TASK
```

成果物カタログと Schedule の関係、タスク設計は [[specdojo:schedule-design-guide|Schedule設計ガイド]]、schedule実行の運用は [[specdojo:schedule-operation-guide|Schedule実行運用ガイド]]、plan と result の管理は [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]] を参照してください。

## 7. ディレクトリ・ファイルの命名ルール

ディレクトリ名とファイル名については、frontmatterで定義されたidと対応させることを推奨します。
idと対応させない場合（日本語名称を使用する場合等）は、一貫性を保った命名規約を採用してください。

ディレクトリ名のプレフィックス番号の有無は、成果物カタログの管理対象かどうかではなく、ディレクトリが何を収めるかで決めます。

- `NNN-` 番号あり: 改訂しながら育てる計画・設計文書等のツリー。読む順序に意味があり、番号で表します（例: `020-project-definition/`）。
- 番号なし: プロジェクトやプロダクト全体を横断する台帳・記録・実行状態。件数が時系列で増え、読む順序を持たず、`.specdojo/specdojo.config.json` からパスで直接参照されます（例: `controls/`、`execution/`）。

版ごとの移行ガイドは作りません。各版の移行の注意は `CHANGELOG.md` の「移行の注意」に書きます（[[specdojo:release-v0-3-0-migration-guide]] は非推奨）。

## 8. プロジェクトドキュメントの構成

### 8.1. ディレクトリ階層の構成方針

プロジェクト毎にプロジェクトidを付与し、`projects/<prj-id>/`以下にドキュメントを格納します。

#### 8.1.1. ドメインドキュメント

- ドキュメントは分類（ドメイン）毎にディレクトリを分けます。
- ドメイン内をさらにサブディレクトリへ分けるかは、その中でさらに階層が生えるか、
  件数が増え続けるかで決めます。現状、影響調査、移行計画はそれぞれ独立した成果物カタログとトラックを持つため、
  `040-current-state/`、`050-impact-analysis/`、`060-migration-planning/` としてトップレベルに分けます。
- `050-impact-analysis/` の直下にはプロジェクト全体の影響調査を置き、件数が増える個別の変更要求の影響調査は
  変更要求ごとの `pjr-xxxx-<topic>/` に分けます。名前の規則は
  [[specdojo:id-and-file-naming-standard|ID・ファイル命名標準]] の `プロジェクト関係ドキュメント` に従います。
- 一方 `030-project-management/` のように成果物が固定数で階層も生えない場合は、
  `020-project-definition/` と同じくフラットに置きます。文書の並びは `dct-<domain>.yaml` の
  group が宣言するため、group ごとにディレクトリを切る必要はありません（複数 group が
  同じ `base_path` を共有できます）。

#### 8.1.2. 横断ドキュメント

- 横断ディレクトリは特定ドメインの配下に置かず、プロジェクト直下に置きます。
  `controls/project-register/` の登録項目や `execution/runs/<出どころ>/<項目 ID>/<run ID>/plan.md` の実行プランは、
  プロジェクト定義・プロダクト変更を含む全ドメインの成果物を対象とするためです。
- これらが成果物カタログの管理対象かどうかは配置とは独立で、
  どのドメインに分類するかは各 `dct-<domain>.yaml` の `domain` が決めます。
  例えば `controls/` と `reporting/` は `dct-project-management.yaml`
  （`domain: project-management`）が管理します。全体計画の正本は `controls/project-register/` の epic です。
  `schedule/` の計画成果物は `dct-planning.yaml`（`domain: planning`）で管理し、
  旧 `timeline/tml-index.yaml` は非推奨の互換用ファイルとして扱います。
  `routines/`、`controls/generated/`、各 `generated/` は CLI の入出力領域なのでカタログ管理対象外です。

派生ビューは `controls/generated/`、`schedule/generated/` など横断ディレクトリの直下に置きます。要求から仕様への対応表など、トレーサビリティの派生ビューは `controls/generated/traceability/` にまとめます。旧 sch-assessment は廃止済みのため、その専用のサブディレクトリは作りません。routine の状態・履歴・lock は [[specdojo:routine-operation-guide|routine 運用ガイド]] に従って Git の外の端末側へ保存し、exec の lock は Git が無視する `execution/exec/.locks/` に置きます。

再利用可能なJob Definitionは`jobs/`へ置きます。各回のjob runの置き場は[[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]]の「記録の置き場と名前の一覧」、Jobの処理は[[sysd-job-execution|Job実行設計]]を参照してください。

### 8.2. ディレクトリ構成の概観

プロジェクトドキュメントは `projects/<prj-id>/` 配下に、ドメイン（`NNN-` 番号あり）と横断領域（番号なし）を並べます。トップ階層は次のとおりです。

```text
projects/<prj-id>/
├── 010-deliverables-catalog/   # 成果物カタログ（dct-index.yaml、dct-*.yaml、generated/）
├── 020-project-definition/     # プロジェクト定義（prj-*.md）
├── 030-project-management/     # プロジェクトマネジメント（pm-*）
├── 040-current-state/          # 現状（必要なプロダクト成果物のスナップショット）
├── 050-impact-analysis/        # 導入・変更の影響調査（個別の変更要求は pjr-xxxx-<topic>/ に分ける）
├── 060-migration-planning/     # 移行計画・設計・切替計画
├── ...                         # 070- 以降の成果物ドメイン
├── controls/                   # 管理台帳・派生ビュー（登録簿・generated/）
├── schedule/                   # Schedule（sch-*.yaml）
├── routines/                   # 定期実行ルーチン（rtn-*.yaml）
├── jobs/                       # 再利用可能なJob Definition（job-*.yaml）
├── execution/                  # 実行管理（runs / exec/events / grade / jobs / generated）
└── reporting/                  # レポート（進捗報告・議事録）
```

ファイル単位の完全なツリーは [[specdojo:directory-layout-reference|ディレクトリレイアウトリファレンス]] の `プロジェクトドキュメントの構成` を参照してください。

`reporting/progress-reports/` は週報などの成果物を初めて保存するときに作成します。job・routine の定義を置くだけでは作成されません。agent 型 job は作業指示を exec plan に展開し、報告本文と保存先ディレクトリの作成を agent が行います。出力先は project の `base_path` からの相対パスです。

prj-0001 の `job-weekly-report.yaml` はこの出力先を指定していますが、対応する `rtn-weekly-report.yaml` は `enabled: false` のサンプルであり、`routine run --due` では選ばれません。週報を作成するまで `reporting/` が存在しないのは、この構成では正常です。

### 8.3. 公開しない旧文書の保管

非推奨にした旧文書は、文書ツリーの中の `trash/` に保管します。置き場所は `docs/ja/product/trash/`（プロダクト文書）、`docs/ja/projects/<project-id>/trash/`（プロジェクト文書）、`docs/ja/specdojo/trash/`（型の文書）です。プロダクト文書とプロジェクト文書は `specdojo deliverable trash` で移します。手順は [[specdojo:id-and-file-naming-standard|ID・ファイル命名標準]] の「`trash` ディレクトリへの移動」を参照してください。

`trash` のパス区分を持つ文書は、次のように扱います。

- 文書サイトのページ・サイドバー・検索に出しません。wikilink と Markdown リンクは、リポジトリ上のソースへ解決します。
- doc index には残します。ID と本文を変えないため、過去の plan・result・個票からの wikilink は壊れません。
- カタログの `path` は移動先を指します。カタログの現行文書の探索と grade の対象には戻しません。

リポジトリ直下の `archive/` と `archive/ja/product/trash/links.json` の旧 ID の対応表は、この決まりより前の置き場でした。prj-0001 は 2026-12-06 に `trash/` へ移し、どちらも使っていません。

## 9. プロダクトドキュメントの構成

### 9.1. ディレクトリ構成の概観

プロダクトドキュメントは `product/` 配下に、要件〜設計・品質保証・運用のドメインを `NNN-` 番号付きで並べます。トップ階層は次のとおりです。

```text
product/
├── 010-business-specs/               # 業務仕様（データ / 業務モデル / 画面・帳票 / 共通）
├── 020-external-interface-specs/     # 外部I/F仕様（ifx-*.yaml）
├── 030-architecture/                 # アーキテクチャ（C4・インフラ）
├── 040-system-design/                # システム設計
├── 050-business-acceptance-criteria/ # 業務受入条件
├── 060-non-functional-requirements/  # 非機能要件
├── 070-system-acceptance-criteria/   # システム受入条件
├── 080-test-specs/                   # テスト仕様（単体〜受入カタログ）
└── 090-operations/                   # 運用（方針・設計・手順）
```

ファイル単位の完全なツリーは [[specdojo:directory-layout-reference|ディレクトリレイアウトリファレンス]] の `プロダクトドキュメントの構成` を参照してください。

## 10. 別リポジトリ構成

別リポジトリ構成は、SpecDojo Unit の運用記録をプロダクトと同じリポジトリに置かず、プロジェクトリポジトリで管理する既定構成です。プロジェクトリポジトリとは、登録簿・計画・実行記録などのプロジェクトドキュメントと型を置くリポジトリです。1つのプロジェクトリポジトリに、複数のプロジェクトを格納できます。この構成により、SpecDojo のプロジェクト成果物、登録簿の状態遷移、exec の実行記録をプロダクトの Git 履歴から分離します。

### 10.1. 採用条件

| 利用形態                                                                | 判断                                                                        |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| 一般の利用プロジェクト                                                  | 別リポジトリ構成を既定とする                                                |
| プロジェクト文書と SpecDojo の運用記録だけを扱う                        | `app1-specdojo/` 内で catalog、Schedule、exec、grade を完結できる           |
| プロダクト文書または実装を1つの登録簿項目で変更する                     | project に `repos` を宣言し、`exec run --worktree` で全リポジトリを統合する |
| SpecDojo 自身の開発のように、成果物と実装が常に同じ変更・履歴として動く | 例外として同一リポジトリ構成を選べる                                        |

プロダクトリポジトリ（`app1/` など）を変更する項目は、`.specdojo/specdojo.config.json` の project に `repos` を宣言してから実行します。宣言の書き方は [[specdojo:specdojo-config-reference|specdojo.config.json リファレンス]] の「`repos`のキー」を参照してください。宣言できるプロダクトリポジトリの数に上限はなく、1つの項目でプロジェクトリポジトリと複数のプロダクトリポジトリを変更できます。宣言済みのリポジトリは exec のタスク対象にでき、`specdojo orchestrator launch` で起動したオーケストレーターも参照・変更できます。宣言していないリポジトリは exec とオーケストレーターの管理外であり、`app1-specdojo/` の agent から直接更新しません。

### 10.2. ディレクトリレイアウト

プロダクトごとの親ディレクトリ（例: `app1-workspace/`）の下に、3つのルートを互いに独立したディレクトリとして配置します。`app1/` と `app1-specdojo/` はそれぞれ別の Git リポジトリです。`app1-specdojo-worktrees/` は両リポジトリの外に置く worktree 用の領域です。

```text
app1-workspace/
├── app1/                    # プロダクトのリポジトリ
│   ├── src/
│   └── docs/ja/product/     # 実装と同期して更新するプロダクト文書
├── app1-specdojo/           # プロジェクトリポジトリ
│   ├── .specdojo/
│   ├── docs/ja/projects/
│   └── package.json          # npm i -D specdojo で CLI を導入する
└── app1-specdojo-worktrees/ # task 単位の worktree 置き場
```

`.specdojo/specdojo.config.json` の project パスは `app1-specdojo/` を基準とします。`config init` はリポジトリのディレクトリ名から `run.worktree_base` を作るため、この例では `../app1-specdojo-worktrees` になります。SpecDojo CLI の実行、プロジェクト成果物の解決、doc index の生成、運用記録の検証は `app1-specdojo/` 側で行います。

VS Code でプロジェクトリポジトリとプロダクトリポジトリを同時に開く場合は、`specdojo config scaffold --workspace` を実行して `<project-id>.code-workspace` を作成します。ワークスペースにはプロジェクトリポジトリ自身（`.`）と宣言した各プロダクトリポジトリ（`repos[].path`）が含まれ、worktree や隣接するリポジトリをシームレスに操作できます。

### 10.3. プロダクト文書の配置

プロダクト文書は実装と同期して改訂するため、`app1/docs/ja/product/` に置きます。README、ソースコードから生成する API リファレンス、パッケージ利用者向けの手順など、コードと同じ revision で読む付属文書も `app1/` に置きます。

`app1-specdojo/` には `docs/ja/projects/` と `docs/ja/specdojo/` を置きます。前者はプロジェクト固有の目的・判断・計画・実行記録、後者は SpecDojo が配布する型と、種類ディレクトリ配下の authority サブディレクトリに置く利用者作成の rulebook / recipe / sample / template です。この境界により、プロダクトの内容と同じ revision が必要な文書は `app1/`、SpecDojo の記帳と再利用可能な型は `app1-specdojo/` の履歴に残ります。

プロダクト文書を成果物として管理する場合は、catalog の `base_path` を `app1:docs/ja/product` のように宣言したリポジトリへ解決します。schedule・exec・grade はその成果物を `app1` の文書として扱います。exec plan の `targets` は `app1:<path>` になり、変更は `app1` の task worktree で commit します。grade は成果物へ書き込まず、結果を `app1-specdojo/` の文書別のサイドカー（`execution/grade/results/app1/`）へ保存します。プロダクト文書の doc id は `.specdojo/doc-index.json` に入りません。

### 10.3.1. doc-index.json の約束ごと

`.specdojo/doc-index.json` の形は `docs/specdojo/schemas/v1/doc-index.schema.yaml` を正本とします。`specdojo build --only index` は書く前にこの schema で検査し、通らない形は書かずに失敗します。

- `version`（`1`）と `entries`（doc id → 場所）が必須です。`localized`（doc id → ロケール → 場所）は `locales` を設定し言語別の文書があるときだけ付きます。
- 場所は `<path>`、`<path>:<line>`（YAML 内の項目）、`<repo>:<path>`（`repos` に宣言した作業版の型のリポジトリ）のいずれかです。パスはリポジトリルートからの相対で、`/` 区切りです。
- VS Code の拡張は別のリポジトリ（`specdojo/specdojo-vscode`）で管理します。読むのは `version` と `entries` だけで、場所は上の 3 形を解釈します。移行が終わるまでは、このリポジトリの `packages/vscode-specdojo` に同じ内容を置きます。

拡張と CLI は、この schema を契約として共有します。拡張は README に、依存する schema の版と対応する CLI の版を書きます。拡張の読むキーを増やすときは schema に同じキーがあることをテスト（`tests/src/docs/doc-index-schema.test.ts`）で確かめ、必須キーの追加や意味の変更は `version` を上げて行います。

### 10.4. 現行実装の境界

`repos` を宣言した project では、exec がプロジェクトリポジトリと宣言したプロダクトリポジトリを1つのタスクとして扱います。現行実装が扱う範囲と、扱わない範囲は次のとおりです。

| 論点              | 現行実装の扱い                                                                                                                                                                                                                                                                                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 編集対象の解決    | `targets`・`paths` の `<repo>:<path>`（例: `app1:src/auth/token.ts`）をプロダクトリポジトリのパスとして解決する。カタログの成果物が `<repo>:<path>` なら、schedule のタスクの `targets` も同じ形にする。接頭辞の無い値は従来どおり解決する                                                                                                              |
| worktree の隔離   | タスクごとに全リポジトリの worktree を作り、agent はプロジェクト worktree を `cwd` としてプロダクト worktree へ書き込む                                                                                                                                                                                                                                 |
| 依存の導入        | プロダクト worktree の作成時に、追跡されている `package-lock.json` ごとにプロジェクト側と同じ `npm ci` を実行する。lock が無い場合は導入せずログに残す。`setup.install: false` のリポジトリと、再利用する worktree では導入しない                                                                                                                       |
| 統合              | runner がリポジトリごとに commit し、宣言順のプロダクト、最後にプロジェクトの順で統合する                                                                                                                                                                                                                                                               |
| commit のスコープ | 変更ファイルと commit 対象をリポジトリごとに計算し、evidence にはプロダクト側を `<repo>:<path>` で記録する                                                                                                                                                                                                                                              |
| 親検証の実行場所  | `pipeline.parent_validations` の `{ id, repo }` で検証ごとにリポジトリを割り当てる                                                                                                                                                                                                                                                                      |
| 保護設定の検査    | 保護設定と Git 状態の検査を全リポジトリの worktree に適用する                                                                                                                                                                                                                                                                                           |
| 型の解決          | 宣言したリポジトリが SpecDojo 本体（型のディレクトリを持つ）なら、型と plan の資源を「利用リポジトリ → 本体の作業版 → npm 同梱」の順に解決する。plan の参照・`targets` は `<repo>:<path>`、grade の参考資料と対象は本体の作業版を使う                                                                                                                   |
| agent の書き込み  | claude・codex・agy・copilot は起動引数でタスクのプロダクト worktree だけを追加し、opencode は `OPENCODE_CONFIG_CONTENT` で同じ範囲を許す。review の段の claude は読み取りだけにする                                                                                                                                                                     |
| Job と routine    | Job の最上位の `repo` で、調べるリポジトリを宣言したリポジトリから選ぶ。revision の入力はそのリポジトリの Git で解決し、checkpoint はそのリポジトリに属する。本体のテストは `orchestrator integration-tests --repo <name>` で宣言したリポジトリの全件を流す。定期の grade は宣言したリポジトリの成果物と型を `grade list` の `../<repo>/...` のまま渡す |

次の範囲は扱いません。

- プロダクト文書の doc id による参照。プロダクト側の `targets` はパスで指定します。
- `exec worktree commit` / `merge` によるプロダクト側の統合。分割コマンドはプロジェクト側だけを統合し、プロダクト worktree に変更が残るタスクは commit の前に停止します。プロダクト側を含めた統合は `exec run --worktree` で行います。
- npm 同梱の型（`node_modules/specdojo`）の編集。保守の plan は同梱の型を対象にできず、`kata eject` で利用リポジトリへ写すか、本体を `repos` に宣言して作業版を対象にします。
- プロダクト worktree の中での編集範囲の絞り込み。agent はプロダクト worktree 全体に書き込めますが、runner は `targets` の外の変更を commit せず、保護設定の変更を検出すると停止します。
- 宣言していないリポジトリの変更。`app1/` を agent のサンドボックス外から直接更新したり、手動の Git 操作で exec の管理外の worktree を作ったりしません。

`repos` を宣言しない project（同一リポジトリ構成を含む）の worktree の配置、commit、統合は従来と変わりません。

同じリポジトリの構成から別リポジトリ構成へ移すと、移す前の Job の checkpoint は古いリポジトリの revision を指したまま残ります。Job に `repo` を書いた後、その checkpoint で Run を作ろうとすると止まるため、`specdojo job checkpoint seed <job-id> --carry-from <旧リポジトリ>` で新しい側の checkpoint を記録してから再開します。旧 checkpoint から移した時点までの未処理の変更は、新しい側の基点に旧 checkpoint の `task.paths` の内容を重ねた親なしの commit として引き継ぎ、次の Run の差分に含まれます。この commit は新しい側のリポジトリの `refs/specdojo/job-checkpoints/<job-id>/<key>` だけから参照され、ブランチの履歴には入りません。手順と値の規則は [[specdojo:job-definition-standard|Job 定義標準]] を参照します。

### 10.5. result によるトレーサビリティ

プロダクト実装の変更を伴う項目では、登録簿の item ID をプロジェクト ID で修飾した `<project-id>:<item-id>`（例: `prj-0001:PJR-XXXX`）を履歴改変に依存しないトレースキーとし、
app 側の commit message と SpecDojo 側の result 本文の両方に記録します。登録簿の ID はプロジェクトの中でしか一意でないため、修飾しないと複数プロジェクトの構成やプロダクトリポジトリの履歴から所属を特定できません。result frontmatter は
scaffold の構造を維持し、独自キーを追加しません。

app 側では、対象項目に対応する commit message の body 末尾に `Refs:` trailer を記載します。

```text
feat(auth): トークン失効処理を追加する

認証済み端末を紛失した場合に、利用者がセッションを失効できるようにする。

Refs: prj-0001:PJR-XXXX
```

`specdojo.config.json` の project に `repos` を宣言し、`exec run --register` で項目を統合する場合は、runner が次を自動で行います。

- プロダクト側の exec branch の commit と、統合先ブランチへの merge commit の両方に `Refs: <project-id>:<item-id>` を付けます。プロダクト側の merge commit には、遷移や agent 名などプロジェクト側の記帳を複製しません。
- プロジェクト側の merge commit の `Refs:` も同じ修飾形で付けます。
- 宣言順にプロダクトを統合した後、プロジェクトを統合する前に、リポジトリごとの統合先ブランチと commit snapshot を result 本文の末尾に「トレーサビリティ」の章として記録します。統合を再開した場合は同じ章を書き直します。

`repos` を宣言しない project では、プロダクト側の統合と trace 表の記録は行いません。プロジェクト側の merge commit の `Refs:` だけが修飾形になります。

SpecDojo 側の result には、同じトレースキーと app 側の参照を本文へ記録します。commit hash は特定時点の
スナップショットであり、主たる参照にはしません。Pull Request を使わない場合は `PR` を
`not applicable` とし、理由を添えます。runner がローカルで統合した行は `not applicable` になります。

```markdown
| trace key           | repository | integration branch | PR             | commit snapshot                            | recorded at              |
| ------------------- | ---------- | ------------------ | -------------- | ------------------------------------------ | ------------------------ |
| `prj-0001:PJR-XXXX` | `app1`     | `main`             | #123           | `0123456789abcdef0123456789abcdef01234567` | 2026-10-01T00:00:00.000Z |
| `prj-0001:PJR-XXXX` | `app2`     | `release`          | not applicable | not applicable (no changes)                | 2026-10-01T00:00:00.000Z |
```

次の規則で運用します。

- `Refs:` の値は `<project-id>:<item-id>` とし、item ID は登録簿の ID と完全一致させます。表示名や一時的な branch 名をトレースキーに
  しません。1 つの commit が複数の項目に関わる場合は、`Refs:` を項目ごとに 1 行ずつ書きます。
- プロダクトリポジトリから参照される project ID は、別々のプロジェクトリポジトリの間で重ならないよう、意味のある名前（例: `app1`）にします。
- app 側の対象 commit には `Refs:` trailer を付けます。複数 commit を1つへ squash する場合は、
  最終 commit message に trailer を1行残します。app のソースや設定ファイルへ逆参照を埋め込みません。
- PR を使う場合は、番号だけでリポジトリを特定できないため、result へ repository 名と PR 番号または
  URL を対で記録します。
- app commit snapshot は、意図する統合先ブランチが実装変更を含んだ直後の40文字の完全長 hash と
  します。merge commit が作られた場合はその merge commit、fast-forward または squash merge の
  場合は統合後の先端を記録します。統合する変更が無かったリポジトリは `not applicable (no changes)` とします。
- 記録と確認は app 側の統合成功後、SpecDojo 側の result と成果物を統合する前に行います。app 側への
  統合が未完了なら PR や hash を推測で記録しません。
- 文書のみの項目で app 側の変更がない場合は、`app change: not applicable` とその理由を記録します。
- 過去の commit の `Refs: PJR-XXXX`（修飾なし）は書き換えません。検索するときは修飾形と修飾なしの両方を対象にします。

#### 10.5.1. rebase / squash merge 後の確認

rebase や squash により commit hash は変わるため、統合後の commit message にトレースキーが残って
いることを完了条件として確認します。

1. rebase 後は、書き換え後の各対象 commit の message を確認する。commit をまとめた場合は、残った
   commit の body 末尾に `Refs: prj-0001:PJR-XXXX` があることを確認する。
2. squash merge では、最終 commit message を確定する画面またはコマンドで `Refs: prj-0001:PJR-XXXX` を
   明示的に残す。プラットフォームによる commit message の自動連結には依存しない。
3. 統合後の app リポジトリで次を実行し、統合先ブランチから到達可能な commit が表示されることを
   確認する。

   ```bash
   git log <target-branch> --grep='^Refs: prj-0001:PJR-XXXX$' --format='%H %s'
   ```

4. 表示された最終 hash と PR 番号または URL を result へ記録する。対象 commit が表示されなければ、
   SpecDojo 側を統合せず、app 側のトレースキーを是正する。

修飾形を導入する前の履歴も含めて検索する場合は、修飾なしの `Refs: PJR-XXXX` も対象にします。修飾なしの ID は別のプロジェクトの同じ ID にも一致し得るため、表示された commit がどのプロジェクトの項目かを result や期間で確かめます。

```bash
git log <target-branch> -E --grep='^Refs: (prj-0001:)?PJR-XXXX$' --format='%H %s'
```

この確認により、rebase や squash で hash が変わっても item ID から app の到達可能な履歴を検索
できます。PR は squash 後の commit とレビュー経緯を結ぶ補助参照、hash は確認時点を固定する補助値
です。

merge の方式ごとに、`Refs:` と記録した SHA の残り方は次のとおりです。

| merge の方式 | `Refs:`（プロダクト → プロジェクト）                                                                     | 記録した SHA（プロジェクト → プロダクト）                 |
| ------------ | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| merge commit | 残る                                                                                                     | 統合先の祖先として残る                                    |
| rebase merge | exec branch 上の commit の `Refs:` は残る。runner の merge commit は直線化で落ちる                       | SHA が変わると先祖ではなくなる                            |
| squash merge | GitHub の設定次第。「Pull request title」だけでは消え、「Pull request title and commit details」なら残る | 統合先の祖先ではなくなる。GitHub では PR の参照から辿れる |

squash merge を使う場合は、squash の commit メッセージに `Refs:` の行を残す設定（GitHub で「Pull request title and commit details」を選ぶなど）にします。`Refs: <project-id>:<item-id>` が消えると追跡が切れるためです。

#### 10.5.2. 逆参照の範囲

別リポジトリ構成は SpecDojo の状態遷移や実行記録を app の履歴から分離しますが、app の変更理由を
登録簿へ結び直す最小限の逆参照として、commit message の `Refs:` trailer は必須とします。app の
ファイルへの ID 追記、SpecDojo の遷移 commit の複製、2つのリポジトリの原子的な統合は求めません。
履歴を汚さない範囲を commit message 1行に限定し、履歴改変後の追跡可能性を優先します。

#### 10.5.3. 既存の hash 記録の移行

既存 result に app commit hash だけが記録されている場合は、次にその項目を再開または監査するときに
移行します。

- hash が統合先ブランチから到達可能なら、対応する item ID、repository 名、PR 番号または URL を
  result 本文に追記します。共有済み commit の message は書き換えず、以後の関連 commit に
  `Refs:` trailer を適用します。
- hash が到達不能でも PR から最終 commit を特定できるなら、旧 hash を履歴として残し、最終 hash と
  PR 参照を追記します。
- hash と PR のどちらからも対応を確定できない場合は、推測で置換せず「未解決の旧 hash」と記録し、
  item ID、変更内容、期間を使った履歴調査を残課題にします。

移行のために共有済みの app 履歴を rebase、amend、force-push しません。

### 10.6. 複数リポジトリの worktree と統合順序

`repos` を宣言した project では、同じ task ID の下にリポジトリごとの worktree を作ります。プロジェクトリポジトリの worktree は予約名 `project`、プロダクトリポジトリの worktree は宣言した `name` のディレクトリに置きます。

```text
app1-specdojo-worktrees/
└── <task-id>/
    ├── project/   # app1-specdojo の worktree（agent の cwd）
    ├── app1/      # app1 の worktree
    └── app2/      # app2 の worktree（宣言した場合）
```

各 exec branch は、プロジェクト側が現在の統合先から、プロダクト側が `integration_branch`（省略時はそのリポジトリの現在のブランチ）の先端から作ります。agent はプロジェクト worktree を作業ディレクトリとし、プロダクト worktree の絶対パスを環境変数 `SPECDOJO_REPO_<NAME>` で受け取ります。provider ごとの書き込み許可は runner が起動引数へ付け足します。

統合は次の順序で行います。

1. 全リポジトリで commit 対象を commit し、merge するリポジトリでは merge 可否、`branch-only` では exec worktree に未 commit の変更が無いことを事前に検査する。1つでも検査に失敗したリポジトリがあれば、どのリポジトリも統合しない。
2. 宣言順にプロダクトを処理する。`repos[].integration_strategy` が `merge`（既定）の場合は exec branch を統合先ブランチへ merge commit で、`ff` の場合は早送りだけで統合し、`branch-only` の場合は merge せず exec branch を保持する。プロダクト側の commit と merge commit には `Refs: <project-id>:<item-id>` を付ける（register 項目の場合）。
3. プロダクトの trace key、exec branch 名、状態、統合先の commit snapshot を、プロジェクト側の result 本文へ記録する（register 項目の場合）。`branch-only` は未統合と明示し、統合先の snapshot と PR は `not applicable` とする。
4. プロジェクトの exec branch を `app1-specdojo/` の統合先ブランチへ統合する。
5. 処理成功後に全リポジトリの worktree を撤去する。`merge` の exec branch とプロジェクトの exec branch は削除し、`branch-only` の exec branch は変更の有無によらず残す。

ソースを先に処理することで、プロダクトの処理を SpecDojo 側の統合成否から切り離します。プロジェクト側の記帳（`review` への遷移と result）は、全プロダクトが merge 済み・変更なし・`branch-only` の保持のいずれかになった後に統合先へ入ります。`review` は SpecDojo のタスク成果を確認する段階であり、プロダクト側の PR が merge 済みであることを意味しません。

PR レビューを必須にするプロダクトは、[[specdojo:specdojo-config-reference|設定リファレンス]] の `repos` で `"integration_strategy": "branch-only"` を選びます。統合先への merge 可否や統合先 checkout の未 commit 変更は、そのリポジトリの事前検査を妨げません。runner は push と PR 作成（`gh` を含む）を実装せず、利用者が必要な承認のもと、保持された branch を push してプロダクト側で PR を作ります。squash merge では `Refs:` を commit メッセージに残してください。未統合の branch は `exec worktree prune` でも削除しません。同じ項目を新規実行する際に保持済み branch があると停止するため、既存 run を再開するか、プロダクト側の作業を終えて branch を退避・削除します。

### 10.7. 複数リポジトリの統合の失敗と再開

統合が途中で失敗した場合、失敗位置より前のリポジトリは統合済みのまま残り、失敗位置から後ろは統合しません。Git は複数リポジトリの原子的な更新を持たないため、runner は統合済みの範囲を巻き戻さず、リポジトリ別の状態を記録して失敗位置から再開します。

| 失敗箇所                 | 統合状態                                     | 登録簿と再開の扱い                                                          |
| ------------------------ | -------------------------------------------- | --------------------------------------------------------------------------- |
| 事前検査                 | 全リポジトリが未統合                         | 項目を `waiting` とし、原因を解消してから統合段を再開する                   |
| n 番目のプロダクトの統合 | 1〜n-1 番目のプロダクトだけ統合済み          | 項目を `waiting` とし、統合済みのプロダクトを飛ばして n 番目から再開する    |
| プロジェクトの統合       | 全プロダクトが統合済み、プロジェクトは未統合 | 項目を `waiting` とし、プロダクトを再統合せずプロジェクトの統合だけ再開する |

- リポジトリ別の状態（`pending` / `merged` / `unchanged` / `branch-only` / `failed`）は、run の `pipeline-state.json` の `stages.integrate.repos` に記録します。失敗の詳細は同じ run の `integrate.log` に残ります。
- `block_reason` には、失敗したリポジトリ、統合済みのリポジトリ、未統合のリポジトリを記録します。
- 失敗後も全リポジトリの worktree と exec branch を保持します。原因を解消した後、`exec run --register <item-id> --worktree --resume` で統合段から再開します。agent は再実行しません。
- 再開の前に、runner は未統合のリポジトリにだけ統合先の最新を取り込みます。`stages.integrate.repos` で統合済み（`merged` / `unchanged`）または方式が `branch-only` のプロダクトは取り込まず、exec branch に merge commit を作りません。
- 再開時は、統合先へ取り込み済みのプロダクトを merge し直さず、最初の統合で作った merge commit を result の trace 表へ記録します。

`branch-only` の保持はそのリポジトリの処理完了とします。これを除き、一部のリポジトリだけが統合済みの状態は完了ではないため、`review` へ進めません。統合を打ち切る場合、統合済みのプロダクトの変更を残すか revert するかは、通常の統合後の判断として人が決めます。自動的に履歴を巻き戻しません。

### 10.8. 設定・hook・CI の分担

別リポジトリ構成では、SpecDojo の設定と記帳の検査をプロジェクトリポジトリに置き、プロダクトリポジトリには SpecDojo の設定・名簿・hook を求めません。exec・grade・登録簿の操作はプロジェクトリポジトリから行います。

| 置くもの                           | プロジェクトリポジトリ                                                                                                                | プロダクトリポジトリ                                                  |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `.specdojo/specdojo.config.json`   | project ごとの `integration_branch`・`repos`・`sync`                                                                                  | 不要（文書サイトで project の文書を引く場合だけ `external_projects`） |
| agent の名簿・`exec-defaults.yaml` | 置く。`pipeline.parent_validations` は文書の検査をプロジェクトに、実装・型・テストの検査を `{ id, repo }` でプロダクトに割り当てる    | 不要（親検証はそのリポジトリの npm scripts を流すだけ）               |
| hook（lefthook など）              | 登録簿の直接変更の検出（`register branch-guard`）、実行記録の配置と登録簿の push の検査、文書の検査。CLI は導入した `specdojo` を使う | プロダクト側のルール（main の保護・整形・型・テスト）                 |
| CI                                 | 実行記録の配置と文書の検査                                                                                                            | プロダクト側のルール（テスト・公開）                                  |

- 親検証の割り当て先のリポジトリには、割り当てた検証の npm scripts を用意します。
- 登録簿の記帳の同期（`sync`）はプロジェクトリポジトリの専用ブランチだけを使います。外部のリポジトリからの起票（`external_projects`）も、同じ `develop` を共有する別の project からの起票も、その project の `project/<project-id>/sync/register` に入り、`develop` へは `register branch-merge` で取り込みます。
- 片側だけ統合して止まった run の再開は「複数リポジトリの統合の失敗と再開」に従います。プロダクトリポジトリを変えない run（記帳だけの run を含む）は、プロダクトリポジトリに commit も exec branch も残しません。
- プロダクトリポジトリのテストは、プロジェクトリポジトリの文書や設定を読まず、`tests/fixtures/` などの写しを使います。

### 10.9. 文書サイトと配布物の分担

プロダクトリポジトリで文書サイトを組み立てる場合、project の文書は手元にありません。project の文書への wikilink は project 修飾の doc id（`[[prj-0001:pjr-xxxx-topic]]`）で書き、プロダクトリポジトリの設定の `external_projects` に、プロジェクトリポジトリの `path`・`project_id`・`source_url` を project ごとに宣言します。

- 文書サイトは、修飾付きの wikilink と frontmatter の id を、相手のリポジトリの索引から `source_url` の URL へ置き換えます。登録簿の個票、YAML の文書（行番号付き）、実行記録の plan・result も同じ規則で相手の URL になります。規則は [[specdojo:specdojo-config-reference|specdojo.config.json リファレンス]] の「リポジトリをまたぐ wikilink」を参照してください。
- 上のメニューのプロジェクトの入口は、手元に `docs/ja/projects/<project-id>/` がある project はその概要へ、手元に無く `external_projects` に宣言した project は相手のリポジトリの概要（`<project-id>:prj-overview`）の URL へ向けます。どちらも無ければ入口を出しません。
- CI でサイトを組み立てる前に、相手のリポジトリを `path` の位置に checkout し、相手で `specdojo index build` を流します。checkout していない場合、ビルドは止まらず、相手の project ごとの警告（`[external-links] skip external project ...`・`[project-nav] skip external project ...`）と、未解決の wikilink の警告を出します。リンク切れを見逃さないよう、ビルドの成功だけでなく警告も確かめます。
- 配る文書（`docs/<locale>/specdojo/`）から `docs/<locale>/projects/` へパスでリンクしません。
- npm で配る package には、CLI の実装（`dist`）・型（`docs/<locale>/specdojo/`）・schema（`docs/specdojo/`）・`templates/` を入れ、project とプロダクトの文書と設定（`docs/ja/projects/`・`docs/ja/product/`・`.specdojo/`）を入れません。利用者は配布物の型だけで `init`・登録簿の記帳・型の参照を行えます。
- `templates/`（リポジトリ直下）は `init` などが利用者へ配る雛形で、`docs/<locale>/specdojo/templates/` は成果物を作る型の template です。名前は同じでも別物で、置き場を取り違えません。
- コードは文書のツリーに置きません。CLI と `@specdojo/docs-lint` が共有するコードは、リポジトリ直下の `lib/` に置きます。
