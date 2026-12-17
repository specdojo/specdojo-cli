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

| 確認したいこと                    | 読む章                                                                                                                     |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 文書の分類と責任の考え方          | `SpecDojoで扱うドキュメントの全体構成`〜`ドキュメントオーナー`                                                             |
| 成果物・DCT・Schedule・execの関係 | `成果物と型の関係`〜`成果物カタログ・Schedule・実行管理の関係`                                                             |
| ディレクトリの命名・構成方針      | `ディレクトリ・ファイルの命名ルール` 以降                                                                                  |
| プロダクトと別リポジトリで運用    | `別リポジトリ構成`                                                                                                         |
| 同一から別リポジトリ構成へ移行    | [[specdojo:multi-repository-guide\|複数リポジトリの運用ガイド]] の「現行実装の境界」の末尾（Job の checkpoint の引き継ぎ） |
| ファイル単位の完全な配置一覧      | [[specdojo:directory-layout-reference\|ディレクトリレイアウトリファレンス]]                                                |

## 1. SpecDojoで扱うドキュメントの全体構成

- SpecDojo Unit とは、1つのプロジェクトリポジトリ（1つの `docs/` ルート）にまとめるプロジェクトドキュメントと型（Kata）の管理境界です。SpecDojo CLI の実行、doc index の生成、成果物IDの一意性は Unit を単位とします。
- 1つの SpecDojo Unit には複数のプロジェクトが存在し、プロジェクトごとにプロジェクトドキュメントを作成します。
- Unit とプロダクトは 1 対 1 ではありません。各プロジェクトは `.specdojo/specdojo.config.json` の `repos` で、変更するプロダクトリポジトリを宣言します。同じプロダクトを複数のプロジェクトから管理することも、別のプロダクトを管理するプロジェクトを同じ Unit に足すこともできます（例: `app1-specdojo/` の prj-0001 と prj-0002 が `app1/` を、prj-0003 が `app1-lp/` を管理する）。
- 既定の別リポジトリ構成では、プロダクトドキュメントを各プロダクトリポジトリへ、プロジェクトドキュメントと型をプロジェクトリポジトリへ置きます。同一リポジトリ構成では、プロダクトドキュメントも Unit の `docs/` ルートに置きます。
- 成果物IDは、原則として SpecDojo Unit 内で一意にします。複数の SpecDojo Unit を横断して扱う場合は、必要に応じて Unit ID と成果物IDの組み合わせで識別します。

### 1.1. 構成の選び方

利用プロジェクトでは、SpecDojo の成果物更新、登録簿の状態遷移、exec の実行記録をプロダクトの Git 履歴から分離する **別リポジトリ構成を既定**とします。成果物と実装が同じ変更で動き、履歴も一体として扱う必要がある場合に限り、同一リポジトリ構成を選びます。CLI はどちらの構成も許容し、この選択を強制しません。

別リポジトリ構成の配置は `別リポジトリ構成`、現行実装の制約は [[specdojo:multi-repository-guide|複数リポジトリの運用ガイド]] の「現行実装の境界」を参照してください。

### 1.2. 翻訳文書

翻訳は正本と同じ ID を持ち、翻訳元の版を `translated_from` に記録します。書き方は [[specdojo:id-and-file-naming-standard|ID・ファイル命名標準]] の `多言語文書のID方針（言語スコープ）`、古くなった翻訳の確認方法は [[specdojo:command-reference|コマンドリファレンス]] の `index stale-translations` を参照してください。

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

実行記録は次の配置で保持します。出どころは `register`・`schedule`・`job` です。`<run ID>` の段は項目 ID を繰り返さない `<UTC>-<rand>` です。項目 ID と run ID の決め方、パスの長さの目安と旧名のディレクトリの移し方は [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]] を参照してください。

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
  旧 `timeline/tml-index.yaml` の扱いは [[specdojo:timeline-design-guide|Timeline から epic への移行ガイド]] に従います。
  `routines/`、`controls/generated/`、各 `generated/` は CLI の入出力領域なのでカタログ管理対象外です。

派生ビューは `controls/generated/`、`schedule/generated/` など横断ディレクトリの直下に置きます。要求から仕様への対応表など、トレーサビリティの派生ビューは `controls/generated/traceability/` にまとめます。routine の状態・履歴・lock は [[specdojo:routine-operation-guide|routine 運用ガイド]] に従って Git の外の端末側へ保存し、exec の lock は Git が無視する `execution/exec/.locks/` に置きます。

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

### 8.3. 公開しない旧文書の保管

非推奨にした旧文書は、文書ツリーの中の `trash/` に保管します。置き場所は `docs/ja/product/trash/`（プロダクト文書）、`docs/ja/projects/<project-id>/trash/`（プロジェクト文書）、`docs/ja/specdojo/trash/`（型の文書）です。プロジェクト文書と、同じリポジトリにあるプロダクト文書は `specdojo deliverable trash` で移します。別リポジトリ構成のプロダクト文書（カタログの `path` が `<repo>:` で始まるもの）はこのコマンドで移せないため、手で移します。どちらの手順も [[specdojo:id-and-file-naming-standard|ID・ファイル命名標準]] の「`trash` ディレクトリへの移動」を参照してください。

`trash` のパス区分を持つ文書は、次のように扱います。

- 文書サイトのページ・サイドバー・検索に出しません。wikilink と Markdown リンクは、リポジトリ上のソースへ解決します。
- doc index には残します。ID と本文を変えないため、過去の plan・result・個票からの wikilink は壊れません。
- カタログの `path` は移動先を指します。カタログの現行文書の探索と grade の対象には戻しません。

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

別リポジトリ構成では、SpecDojo Unit の運用記録をプロジェクトリポジトリで管理します。プロジェクトリポジトリとは、登録簿・計画・実行記録などのプロジェクトドキュメントと型を置くリポジトリです。1つのプロジェクトリポジトリに、複数のプロジェクトを格納できます。

本章は採用条件と配置を扱います。exec が扱う範囲、`Refs:` による追跡、worktree と統合の順序、失敗と再開は [[specdojo:multi-repository-guide|複数リポジトリの運用ガイド]] を参照してください。

### 10.1. 採用条件

別リポジトリ構成と同一リポジトリ構成のどちらを選ぶかは `構成の選び方` に従います。別リポジトリ構成では、扱う対象に応じて次のように使います。

| 扱う対象                                            | 使い方                                                                      |
| --------------------------------------------------- | --------------------------------------------------------------------------- |
| プロジェクト文書と SpecDojo の運用記録だけを扱う    | `app1-specdojo/` 内で catalog、Schedule、exec、grade を完結できる           |
| プロダクト文書または実装を1つの登録簿項目で変更する | project に `repos` を宣言し、`exec run --worktree` で全リポジトリを統合する |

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

プロダクト文書を成果物として管理する場合は、catalog の `base_path` を `app1:docs/ja/product` のように宣言したリポジトリへ解決します。schedule・exec・grade はその成果物を `app1` の文書として扱います。exec plan の `targets` は `app1:<path>` になり、変更は `app1` の task worktree で commit します。grade は成果物へ書き込まず、結果を `app1-specdojo/` の文書別のサイドカー（`execution/grade/results/app1/`）へ保存します。プロダクト文書の doc id は `.specdojo/doc-index.json` に入りませんが、`index lookup` と exec の `targets` では doc id でも参照できます。解決の規則は [[specdojo:specdojo-config-reference|specdojo.config.json リファレンス]] の「`repos`のキー」を参照してください。

#### 10.3.1. doc-index.json の約束ごと

`.specdojo/doc-index.json` の形と、`version` を上げる条件は `docs/specdojo/schemas/v1/doc-index.schema.yaml` を正本とします。`specdojo build --only index` は書く前にこの schema で検査し、通らない形は書かずに失敗します。

VS Code の拡張もこの schema を契約として読みます。拡張が読むキーと対応する CLI の版は、拡張のリポジトリ（`specdojo/specdojo-vscode`）の README を参照してください。拡張の読むキーを増やすときは、schema に同じキーがあることを CLI のテスト（`tests/src/docs/doc-index-schema.test.ts`）で確かめます。

### 10.4. 設定・hook・CI の分担

別リポジトリ構成では、SpecDojo の設定と記帳の検査をプロジェクトリポジトリに置き、プロダクトリポジトリには SpecDojo の設定・名簿・hook を求めません。exec・grade・登録簿の操作はプロジェクトリポジトリから行います。

| 置くもの                           | プロジェクトリポジトリ                                                                                                                | プロダクトリポジトリ                                                  |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `.specdojo/specdojo.config.json`   | project ごとの `integration_branch`・`repos`・`sync`                                                                                  | 不要（文書サイトで project の文書を引く場合だけ `external_projects`） |
| agent の名簿・`exec-defaults.yaml` | 置く。`pipeline.parent_validations` は文書の検査をプロジェクトに、実装・型・テストの検査を `{ id, repo }` でプロダクトに割り当てる    | 不要（親検証はそのリポジトリの npm scripts を流すだけ）               |
| hook（lefthook など）              | 登録簿の直接変更の検出（`register branch-guard`）、実行記録の配置と登録簿の push の検査、文書の検査。CLI は導入した `specdojo` を使う | プロダクト側のルール（main の保護・整形・型・テスト）                 |
| CI                                 | 実行記録の配置と文書の検査                                                                                                            | プロダクト側のルール（テスト・公開）                                  |

- 親検証の割り当て先のリポジトリには、割り当てた検証の npm scripts を用意します。
- 登録簿の記帳の同期（`sync`）はプロジェクトリポジトリの専用ブランチだけを使います。外部のリポジトリからの起票（`external_projects`）も、同じ `develop` を共有する別の project からの起票も、その project の `project/<project-id>/sync/register` に入り、`develop` へは `register branch-merge` で取り込みます。
- 片側だけ統合して止まった run の再開は [[specdojo:multi-repository-guide|複数リポジトリの運用ガイド]] の「複数リポジトリの統合の失敗と再開」に従います。プロダクトリポジトリを変えない run（記帳だけの run を含む）は、プロダクトリポジトリに commit も exec branch も残しません。
- プロダクトリポジトリのテストは、プロジェクトリポジトリの文書や設定を読まず、`tests/fixtures/` などの写しを使います。

### 10.5. 文書サイトと配布物の分担

プロダクトリポジトリで文書サイトを組み立てる場合、project の文書は手元にありません。project の文書への wikilink は project 修飾の doc id（`[[prj-0001:pjr-xxxx-topic]]`）で書き、プロダクトリポジトリの設定の `external_projects` に、プロジェクトリポジトリの `path`・`project_id`・`source_url` を project ごとに宣言します。

- 修飾付きの wikilink と frontmatter の id（登録簿の個票、YAML の文書、実行記録の plan・result を含む）は、文書サイトが相手のリポジトリの URL へ置き換えます。上のメニューのプロジェクトの入口も含め、解決の規則は [[specdojo:specdojo-config-reference|specdojo.config.json リファレンス]] の「リポジトリをまたぐ wikilink」を参照してください。
- CI でサイトを組み立てる前に、相手のリポジトリを `path` の位置に checkout し、相手で `specdojo build --only index` を流します。checkout していない場合、ビルドは止まらず、相手の project ごとの警告（`[external-links] skip external project ...`・`[project-nav] skip external project ...`）と、未解決の wikilink の警告を出します。リンク切れを見逃さないよう、ビルドの成功だけでなく警告も確かめます。
- 配る文書（`docs/<locale>/specdojo/`）から `docs/<locale>/projects/` へパスでリンクしません。
- npm で配る package の中身は、CLI のリポジトリの `package.json` の `files` を正本とします。CLI の実装・型・schema・`templates/` などを入れ、project とプロダクトの文書と設定（`docs/ja/projects/`・`docs/ja/product/`・`.specdojo/`）を入れません。利用者は配布物の型だけで `init`・登録簿の記帳・型の参照を行えます。
- `templates/`（リポジトリ直下）は `init` などが利用者へ配る雛形で、`docs/<locale>/specdojo/templates/` は成果物を作る型の template です。名前は同じでも別物で、置き場を取り違えません。
- コードは文書のツリーに置きません。CLI と `@specdojo/docs-lint` が共有するコードは、リポジトリ直下の `lib/` に置きます。
