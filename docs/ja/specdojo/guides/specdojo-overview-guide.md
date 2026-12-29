---
specdojo:
  id: specdojo:specdojo-overview-guide
  type: guide
  status: ready
  based_on:
    - specdojo:docs-structure-guide
    - specdojo:track-design-guide
    - specdojo:waza-guide
    - specdojo:document-metadata-standard
---

# 全体概要ガイド

Overview Guide

SpecDojo が解く課題（理解の負債）とその答え、成果物・型（Kata）・技（Waza）と流（Ryu）の関係、プロジェクトの進め方、技による実行管理を一つの流れとして説明します。
SpecDojo に関わるすべての読者の入口となる文書であり、個別の規約や操作の詳細は関連 guide、standard、rulebook に委ねます。

**対象読者**

- SpecDojo をこれから導入する人、全体像を把握したいプロジェクト関係者、開発者、エージェント

**この文書で分かること**

- SpecDojo が解く課題とその答え、人と AI の分担、既存の道具との関係、基本となる考え方、成果物・型・技・流の関係、プロジェクトの進め方、成果物から実行管理への展開の関係

**次に読む文書**

- 目的から guide と reference を探す場合は、本書の `目的別の次の読み物` を参照してください。SpecDojo の guide と reference を目的別にまとめた唯一の一覧です。
- 文書の分類から把握する場合は [[specdojo:docs-structure-guide|ドキュメント構成ガイド]]、CLI の操作から始める場合は [[specdojo:waza-guide|技の全体ガイド]] を参照してください。

## 1. SpecDojoとは

SpecDojo は、継続的仕様工学（Continuous Specification Engineering; CSpE）を実践する道場です。愛称は Spec道（仕様道）です。CSpE の定義と近い概念との関係は [[specdojo:specdojo-philosophy|SpecDojo の考え方]] の `分野: 継続的仕様工学` を正本とします。

プロダクトの構築・改修に必要な情報を、単発の説明資料ではなく、相互に参照できる構造化された成果物として管理します。
人が内容と判断理由を理解でき、AI とツールが成果物を作成・検証・更新できる状態を目指します。

### 1.1. 解く課題と答え

SpecDojo が解く中心の課題は、**理解の負債** です。AI で成果物を速くつくれるようになるほど、なぜつくり、なぜ決めたかが失われやすくなります。定義と症状は [[specdojo:specdojo-philosophy|SpecDojo の考え方]] の `SpecDojo が解く課題: 理解の負債` を正本とします。

SpecDojo の答えは、**記して、形にして、磨き続ける。** です。

| 段         | すること                                                            |
| ---------- | ------------------------------------------------------------------- |
| 記して     | 気づき・問い・決定・作業を、理由と完了条件と一緒に register へ残す  |
| 形にして   | register の項目から成果物へつなぎ、計画・実行・結果を追える形にする |
| 磨き続ける | 成果物を確かめ、判断と結果を記録して、改善点を次の作業につなぐ      |

この 3 段を運用の間も回し続けることが CSpE の実践で、SpecDojo はその稽古の場です。

すでに理解の負債がある成果物は、型に沿って **復元・確認状態・人の確定・記録** の 4 段で理解を取り戻します。型に沿って既存のコードや記録から仕様を起こし、確かめた部分と推測の部分を分け、推測を人が確かめて確定し、以後の「なぜ」を register に残します。進め方は [[specdojo:civic-tech-starter-guide|シビックテック入門ガイド]] を参照してください。

### 1.2. 人と AI の分担

1. 人が目的を伝えます。何を実現したいか、何に困っているかを話します。
2. AI と整理して、問い・判断・作業を register に残します。
3. AI が完了条件に沿って成果物を作成・更新し、計画と結果を記録します。
4. 人が結果を確かめ、必要なら改善点を次の register の項目にします。

AI に作業を任せても、人は理解を手放しません。目的・主要な判断・成果物の確定（`ready`）は人が行います。

### 1.3. 既存の道具との関係

SpecDojo は、ほかの開発の道具を置き換えず、つなぎます。大事なのは道具を統一することではなく、道具が変わっても何を決めたかが失われないことです。

| 道具                                        | 主な役割                  | SpecDojo が受け持つこと                                    |
| ------------------------------------------- | ------------------------- | ---------------------------------------------------------- |
| GitHub Issues など                          | チームの議論と共有        | 判断の理由と完了条件を含む記録                             |
| Claude Code・Codex などの plan モード       | 目の前の作業の段取り      | 会話やセッションをまたいでたどれる記録                     |
| Spec Kit・OpenSpec・Kiro など               | 仕様から実装を進める      | その上流と前後を含む、判断・要求・成果物の継続性           |
| Gas City・Agent Orchestrator・Symphony など | 複数の agent の実行の管理 | 実行する作業を、判断の理由・結果の記録と成果物につなぐこと |

### 1.4. 小さな記録から始める

最初からすべての成果物をそろえる必要はありません。まず目の前の一件を register に `todo` として記録し、必要になったら `decision` や `issue` を足し、agent による実行と確認につなぎます。register の各項目は読める Markdown ファイルで、恒久的な ID でほかの項目や Git の履歴から参照できます。最短の手順は [[specdojo:quick-start-guide|Quick Startガイド]] を参照してください。

### 1.5. 提供するもの

SpecDojo が提供するものは、大きく次の三つです。

| 要素       | 問い       | 役割                                                                                                                        |
| ---------- | ---------- | --------------------------------------------------------------------------------------------------------------------------- |
| 成果物     | 何を作るか | プロジェクトとプロダクトに必要な成果物を成果物カタログで整理する                                                            |
| 型（Kata） | どう作るか | rulebook / recipe / sample / template と、それを支える文書で、成果物を作るための方針、規約、手順、具体例、雛形を提供する    |
| 技（Waza） | どう回すか | register / schedule / routine + Job と CLI で、記帳・実戦・評定・講評を回し、成果物の計画、実行、状態管理、機械検証を進める |

この三つをつなぐのが流（Ryu、`approach`）です。型・技・流の意味は `型の役割`、技の回し方は `成果物から実行管理への展開` を参照してください。

SpecDojo は開発プロセスそのものを一律に固定するものではありません。
プロジェクトの目的や規模に応じて必要な成果物を選び、それらの根拠、依存関係、完了条件を明らかにするための枠組みです。

## 2. 基本方針

SpecDojo では、文書をプロジェクトを定義・実行・検証するための成果物として扱います。
基本方針は次の3つです。「コードと同じ規律で管理し、型に沿って作成し、人と AI の双方が読める」ドキュメンテーションを目指します。

| 基本方針                      | 概要                                                                                                     |
| ----------------------------- | -------------------------------------------------------------------------------------------------------- |
| Docs as Code                  | 正本を Git に置き、構造化・単一正本・生成・機械検証・ID とトレーサビリティで、コードと同じ規律で管理する |
| Kata・Waza・Ryu（型・技・流） | 成果物の作り方を支える型を整え、技で回し、流を選んで進める。語の意味は本書の `型の役割` を参照           |
| Human & AI Readability        | 人が判断理由を理解でき、AI とツールが解析・生成・検証できる構造にする                                    |

Waza（技）のうち、`register` を「記帳」、`exec` を「実戦」、`grade` を「評定」、`review` を「講評」と呼びます。これらは表示と文書で使う名前であり、CLI のコマンド名は変わりません。Ryu（流）の名前と `approach` の対応は [[specdojo:approach-reference|approach リファレンス]] を参照してください。

SpecDojo の文書は、説明・判断・方針を記述する Markdown と、人が管理する構造化データを記述する YAML、ツール連携・実行記録・生成物を記述する JSON を使い分けます。
文書やデータを識別・管理できるように、形式に応じたメタデータを埋め込みます。

- Markdown はファイル先頭の YAML Frontmatter に `id`、`type`、`status` などを記述します。
- 独立した YAML データファイルは Frontmatter を持たず、ファイル先頭のトップレベル項目にメタデータを記述します。
- JSON は Frontmatter を持たず、用途別のスキーマが定めるトップレベルの構造化項目にメタデータを記述します。

具体的な項目、必須条件、配置、検証方法は
[[specdojo:document-metadata-standard|ドキュメントメタ情報標準]]
と各形式のスキーマを正本とします。

これらの設計理由、規約と設定の責務分担、運用上の判断基準は
[[specdojo:specdojo-philosophy|SpecDojo の考え方]]
を参照してください。

## 3. プロジェクトリポジトリと二種類の文書

SpecDojo は、プロダクトリポジトリと分けたプロジェクトリポジトリ（`<app>-specdojo`）で、プロジェクトドキュメントと型（Kata）をまとめて管理します。SpecDojo CLI はプロジェクトリポジトリで動き、文書 ID はその `docs/` ルートの中で一意にします。

プロジェクトリポジトリとプロダクトは 1 対 1 ではありません。1つのプロジェクトリポジトリに複数の project を置き、各 project が `.specdojo/specdojo.config.json` の `repos` で、変更するプロダクトリポジトリを宣言します。同じプロダクトを複数の project から管理することも、別のプロダクトを管理する project を足すこともできます。

次の図は、既定の別リポジトリ構成の例です。prj-0001 と prj-0002 が `app1` を、prj-0003 が `app1-lp` を管理します。

```mermaid
flowchart LR
  subgraph U["プロジェクトリポジトリ app1-specdojo/"]
    P1["prj-0001<br/>プロジェクトドキュメント"]
    P2["prj-0002<br/>プロジェクトドキュメント"]
    P3["prj-0003<br/>プロジェクトドキュメント"]
    K["型（Kata）"]
  end
  subgraph A["プロダクトリポジトリ app1/"]
    AD["実装・プロダクトドキュメント"]
  end
  subgraph L["プロダクトリポジトリ app1-lp/"]
    LD["実装・プロダクトドキュメント"]
  end

  P1 -->|repos で宣言して変更| AD
  P2 -->|repos で宣言して変更| AD
  P3 -->|repos で宣言して変更| LD
```

プロダクトドキュメントは実装と同じ revision で改訂するため、各プロダクトリポジトリに置きます。登録簿・計画・実行記録などのプロジェクトドキュメントと型はプロジェクトリポジトリに置き、記帳 commit や実行記録をプロダクトの履歴から分離します。`repos` で宣言したリポジトリは、exec の worktree 実行でリポジトリごとに統合します。成果物と実装が常に同じ変更として動く場合に限り、**同一リポジトリ構成**を選び、プロダクトドキュメントも同じリポジトリの `docs/` ルートに置きます。

| 分類                     | 表すもの                                     | ライフサイクル                                   |
| ------------------------ | -------------------------------------------- | ------------------------------------------------ |
| プロダクトドキュメント   | 業務仕様、システム設計などプロダクトの現在像 | 改修のたびに更新し、継続して管理する             |
| プロジェクトドキュメント | 目的、スコープ、変更内容、実行・判断の記録   | プロジェクトごとに作成し、完了後はアーカイブする |

文書の分類、ライフサイクル、命名、ディレクトリ配置と、別リポジトリ構成の採用条件は
[[specdojo:docs-structure-guide|ドキュメント構成ガイド]]
を、別リポジトリ構成での現行実装の境界は
[[specdojo:multi-repository-guide|複数リポジトリの運用ガイド]]
を参照してください。

## 4. 型の役割

型・型の適用・技・流の語の定義は [[specdojo:specdojo-philosophy|SpecDojo の考え方]] の `三つの概念と役割` を正本とします。ここでは、本書を読むための短い説明と、詳しい文書を示します。

| 語         | 短い説明                                                           | 詳しい文書                                                                                                               |
| ---------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| 型（Kata） | 成果物の作り方を支える文書                                         | [[specdojo:practice-system-composition-guide\|型の構成ガイド]]（種別ごとの役割・関係・成果物への紐付け）                 |
| 型の適用   | rulebook / recipe / sample / template を基準にして成果物を作ること | [[specdojo:kata-guide\|型の活用ガイド]]（4 種の使い分けと、型を作る・直す条件）                                          |
| 技（Waza） | 計画・実行・検証の回し方                                           | [[specdojo:waza-guide\|技の全体ガイド]]（CLI の全体像と、技ごとの操作ガイドへの案内）                                    |
| 流（Ryu）  | 型をどこまで基準にして技を使うかを、タスクごとに表す進め方         | [[specdojo:ryu-guide\|流（進め方）ガイド]]（選び方）、[[specdojo:approach-reference\|approach リファレンス]]（値の一覧） |

適用に使う 4 種のほかの型は、philosophy / standard を全体に効く前提・共通規約として踏まえ、guide / reference を横断的な理解と参照に使います。

流は技の使い方の種類ではなく、タスクの属性です。schedule のタスクでは、strategy の `approach_rules` が宣言する目的（intent）と型の整備状況・grade の結果から、`schedule strategy generate` が値を導き出します。register の todo では `--approach` で宣言します。

## 5. プロジェクトの基本的な流れ

プロジェクトの仕事は、登録簿の項目を 1 件ずつ回す流れと、決まった成果物群を epic・カタログ・strategy・schedule で一気に作る流れの 2 系統で進めます。最初からすべての成果物を作る必要はなく、ふだんは前者を使います。

| 系統                  | いつ使うか                                                             | 実行の単位                  |
| --------------------- | ---------------------------------------------------------------------- | --------------------------- |
| 登録簿の項目を回す    | 気づき・課題・判断・単発の作業・計画外の対応。最もよく使う             | `todo` などの項目 1 件      |
| schedule で一気に作る | 作る成果物とその依存が決まり、track 単位でまとめて作成・確定したいとき | Schedule のタスク（依存順） |

```mermaid
flowchart TB
  subgraph R["登録簿の項目を回す"]
    R1["起票<br/>todo・issue・decision など<br/>完了条件を書く"]
    R2["exec run --register"]
    R3["確かめて close<br/>直すなら reopen"]
    R1 --> R2 --> R3
    R3 -->|改善点を次の項目へ| R1
  end
  subgraph S["schedule で一気に作る"]
    S1["epic を起票<br/>track の範囲・順序・期間"]
    S2["子 todo<br/>catalog-planning・strategy-planning"]
    S3["Schedule のタスクを実行<br/>exec run --auto / --task"]
    S4["grade・review・ready へ確定<br/>人が epic を close"]
    S1 --> S2 --> S3 --> S4
  end

  R3 -->|成果物と範囲が決まったら| S1
  S2 -.->|子 todo も登録簿の項目| R2
  S3 -->|計画外の対応・改善点| R1
```

登録簿の項目を回す流れは次のとおりです。

1. 気づき・問題・確認事項・判断事項・決まった作業を、`todo` / `issue` / `question` / `decision` などの項目として起票し、個票に完了条件を書きます。
2. agent に任せる項目は `exec run --register` で 1 件ずつ実行します。executor が成果物を変え、reporter が result を書き、項目は review に進みます。worktree で実行すると、runner が変更を commit して統合します。`in-place` で実行すると、変更は未 commit のまま作業ツリーに残ります（`--register-commit` を付けた場合は commit します）。実行場所は `run.register_execution` か `--worktree` / `--in-place` で選び、どちらも指定しなければ `in-place` です（`init --exec` が作る設定は `worktree`）。
3. 人が結果を確かめて `register close` します。足りなければ reopen や change-request で直し、見つかった改善点は次の項目にします。成果物から型そのものを見直す場合は、maintenance 系の `approach` で型を直します。

schedule で一気に作る流れは次のとおりです。

1. track ごとに `epic` を起票します。epic は全体計画の正本で、範囲（`domains`）、epic 間の順序（`depends_on`）、予定開始日と期限を持ち、`build --only dashboard` で全体計画として確かめられます。epic 自体は実行しません。
2. epic の子 todo（`--from` で epic につなぐ）で、成果物カタログを作ります（`--approach catalog-planning --target domain:<id>`）。続く子 todo で strategy を作り（`--approach strategy-planning --target track:<id>`）、`schedule strategy generate` と `build --only schedule --track <track>` で Schedule に展開します。子 todo は登録簿の項目なので、`exec run --register` で実行して close します。
3. 人またはエージェントが schedule の依存グラフに従って成果物を作成・更新します（`exec run --auto`、track を絞る場合は `--track` を併用、1件なら `--task`）。途中の進み具合は schedule のタスクの実行記録で追い、個々のタスクを登録簿に二重に起票しません。
4. 機械検証に加え、grade で成果物の品質を評価します。review は grade の結果を事実として受け取り、変更内容・実行記録・完了条件を照合してタスクの完了可否を判断します。
5. 人が review result と成果物を確認して最終承認と `ready` への確定を行い、トラック全体の成果を確認して人が `epic` を close します。

2 つの流れは登録簿でつながります。登録簿が親として業務の起点・着手承認・完了判断を持ち、schedule が子として途中の進み具合を持ちます。登録簿の項目で調べて決めたことが schedule の起点（epic と範囲）になり、epic の計画は子 todo として登録簿の流れで実行します。schedule の実行中に出た計画外の対応や改善点は、登録簿の項目として起票します。使い分けの詳細は [[specdojo:exec-operation-guide|exec運用ガイド]] の `実行経路の使い分け` を参照してください。

トラックの構成と実行順序は
[[specdojo:track-design-guide|トラック設計ガイド]]、
個々の成果物の目的は
[[specdojo:deliverables-reference|成果物リファレンス]]、
成果物を確定するレビューは
[[specdojo:review-guide|レビューガイド]]
を参照してください。

## 6. 成果物から実行管理への展開

`SpecDojoとは` で挙げた3つの要素のうち、成果物と型で「何を・どう作るか」を定めた後、それを計画・実行・追跡・機械検証して最後まで通すのが **技（Waza）** です。技は、横軸を PDCA、縦軸を回し方（register / schedule / routine + Job）とする次のマトリクスで整理できます。

| 回し方                               | P（記す・計画する）                                                                       | D（形にする）                                                                    | C（評価する）                                            | A（確定して次へ）                                                                                              |
| ------------------------------------ | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| register（親: 起点・承認・完了）     | 起票し、完了条件を書く。track ごとに epic を起票し子 todo でカタログ・strategy を計画する | `exec run --register` で executor が実行する                                     | reporter が result を書いて review へ進め、人が確かめる  | worktree の実行では runner が commit・統合する。close するか、reopen・change-request で直す（epic は人が判断） |
| schedule（子: 途中の進捗・依存実行） | 成果物カタログから Schedule へ展開する                                                    | `exec run --auto`（`--track` で絞る）/ `--task` で実行する                       | grade（評定）と review                                   | 統合して `ready` へ確定する。直して次の反復へ                                                                  |
| routine + Job                        | Job に「何を・誰が確かめるか（`task.review`）」を、routine に「いつ」を書く               | `routine run --due` が job run を作り、worktree で実行して runner が commit する | Job で指名した review agent が review し、verdict を出す | verdict に従って統合し、成功したときだけ checkpoint を進める                                                   |

A 列はいずれも、worktree で実行したときに runner が結果を commit・統合し、次の周回の起点にする点でそろっています（成果物を `ready` へ確定するのは人です）。worktree を使わない実行（`in-place` の register 実行や、`--worktree` を付けない `exec run --task`）の変更は作業ツリーに残るため、人が確かめて commit します。C 列は、誰が確かめるかの違いとして読めます。

schedule では、成果物カタログの成果物をトラック・実行フェーズ（またはパス）・タスクへ展開し、plan の生成、実行、result の記録という流れで作業状態と結果を記録します。register と schedule の分担は `プロジェクトの基本的な流れ` を参照してください。

成果物カタログと Schedule の関係（`内容分類軸と実行管理軸`）、タスク設計は
[[specdojo:schedule-design-guide|Schedule設計ガイド]]、
schedule実行の運用は
[[specdojo:schedule-operation-guide|Schedule実行運用ガイド]]、
plan と result の管理は
[[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]]
を参照してください。

CLI の導入は
[[specdojo:waza-guide|技の全体ガイド]]、
実行と状態管理は
[[specdojo:exec-operation-guide|exec運用ガイド]]
を参照してください。

## 7. 遂行を支える機能

主となる成果物作成フローのほかに、継続的なプロジェクト運営を支える機能があります。

| 機能               | 用途                                                                 | 参照先                                                   |
| ------------------ | -------------------------------------------------------------------- | -------------------------------------------------------- |
| grade / review     | 成果物の品質評価と、タスクの完了可否の判断を分けて記録する           | [[specdojo:review-guide\|レビュー]]                      |
| プロジェクト登録簿 | 立ち上げ時の課題・判断と、進行中の計画外事項を管理する               | [[specdojo:register-operation-guide\|登録簿運用]]        |
| routine            | 変更済み・未評価・旧 rubric の文書など、時刻条件のある作業を実行する | [[specdojo:routine-operation-guide\|routine運用]]        |
| branch / worktree  | プロジェクトやタスクの変更を分離して安全に統合する                   | [[specdojo:branch-workflow-guide\|ブランチワークフロー]] |
| exec設定           | エージェント、実行要件、権限、共通ポリシーを設定する                 | [[specdojo:exec-config-guide\|exec設定]]                 |

これらはすべてのプロジェクトで一度に導入する必要はありません。register は立ち上げ時から日々の作業まで使い、ほかの機能は必要になった時点で足します。

## 8. 目的別の次の読み物

本章は SpecDojo の philosophy、guide、reference を目的から引くための一覧です。文書が増えたときは本章を更新し、他の文書には同じ横断一覧を置きません。シナリオ（やりたいこと）から進め方の筋道を辿る場合は [[specdojo:use-case-guide|ユースケース別ガイド]] を参照してください。本章はトピックから文書を引く索引、ユースケース別ガイドは状況ごとの進め方を示す筋道として役割を分けます。

### 8.1. SpecDojoの考え方を理解する

本節の philosophy 2件は、作業を始める前に通読する必要はありません。文書体系を設計・保守するときや、記述の粒度・責務の判断に迷ったときに読めば足ります。

| 目的                                                         | 参照先                                                                      |
| ------------------------------------------------------------ | --------------------------------------------------------------------------- |
| 理解の負債と CSpE の定義、SpecDojoの基本方針と設計理由を知る | [[specdojo:specdojo-philosophy\|SpecDojo の考え方]]                         |
| 要求・要件・仕様・設計・実装の違いを知る                     | [[specdojo:needs-to-implementation-philosophy\|要求から実装までの考え方]]   |
| 文書の分類、ライフサイクル、配置を理解する                   | [[specdojo:docs-structure-guide\|ドキュメント構成ガイド]]                   |
| ファイル単位のディレクトリ配置を引く                         | [[specdojo:directory-layout-reference\|ディレクトリレイアウトリファレンス]] |
| 型の種別・役割・成果物との関係を理解する                     | [[specdojo:practice-system-composition-guide\|型の構成ガイド]]              |

### 8.2. 作成する成果物を決める

| 目的                                                               | 参照先                                                          |
| ------------------------------------------------------------------ | --------------------------------------------------------------- |
| 成果物の種類、目的、主な内容を調べる                               | [[specdojo:deliverables-reference\|成果物リファレンス]]         |
| トラックの構成と実行順序を設計する                                 | [[specdojo:track-design-guide\|トラック設計ガイド]]             |
| rulebook / recipe / sample / template を使い分ける                 | [[specdojo:kata-guide\|型の活用ガイド]]                         |
| 目的と型の整備状況に合う流（`approach`）を選ぶ                     | [[specdojo:ryu-guide\|流（進め方）ガイド]]                      |
| `approach` の値ごとの参照方針と対応テンプレートを調べる            | [[specdojo:approach-reference\|approach リファレンス]]          |
| 文書の一式を、事実を集める段から通しの確認まで進める               | [[specdojo:document-set-guide\|文書の一式を作るガイド]]         |
| 小さなシビックテックのチームで最初に使う型の組と、残す順番を決める | [[specdojo:civic-tech-starter-guide\|シビックテック入門ガイド]] |

### 8.3. 成果物の作成を計画する

| 目的                                                                                       | 参照先                                                  |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| epic の依存・範囲・期間で全体計画を管理する                                                | [[specdojo:register-operation-guide\|登録簿運用ガイド]] |
| 成果物カタログから Schedule への流れを理解する、フェーズ・タスク・依存関係・反復を設計する | [[specdojo:schedule-design-guide\|Schedule設計ガイド]]  |

### 8.4. プロジェクトを実行・管理する

| 目的                                                                    | 参照先                                                                        |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 使う環境（macOS・Linux・WSL・Windows・Dev Container）に道具を入れる     | [[specdojo:environment-setup-guide\|環境の準備ガイド]]                        |
| 最短手順で1タスクを動かしてみる                                         | [[specdojo:quick-start-guide\|Quick Startガイド]]                             |
| CLI の全体像と技ごとのガイドを知る                                      | [[specdojo:waza-guide\|技の全体ガイド]]                                       |
| コマンドとオプションを調べる                                            | [[specdojo:command-reference\|CLIコマンドリファレンス]]                       |
| 実行経路（schedule / register / routine）を使い分け、中断・再実行を扱う | [[specdojo:exec-operation-guide\|exec運用ガイド]]                             |
| 登録簿の todo から、成果物や型の作成・修正を agent に任せる             | [[specdojo:deliverable-authoring-guide\|成果物・型の作成ガイド]]              |
| 実行結果の判定と、止まった理由・再開の動きを調べる                      | [[specdojo:exec-outcome-guide\|exec結果の判定・再開ガイド]]                   |
| scheduleタスクを自動・手動で実行する                                    | [[specdojo:schedule-operation-guide\|Schedule実行運用ガイド]]                 |
| grade と review の役割、判定語彙、評価結果の読み方を理解する            | [[specdojo:review-guide\|レビューガイド]]                                     |
| 定期実行する                                                            | [[specdojo:routine-operation-guide\|routine運用ガイド]]                       |
| 止まった実行を定期に見つけ、手当て・診断・報告につなげる                | [[specdojo:exec-watch-guide\|実行の見張りガイド]]                             |
| 課題、リスク、変更要求、意思決定を管理する                              | [[specdojo:register-operation-guide\|登録簿運用ガイド]]                       |
| エージェント、権限、exec の共通設定を変更する                           | [[specdojo:exec-config-guide\|exec設定ガイド]]                                |
| planとresultの生成・保管・再実行を理解する                              | [[specdojo:plan-result-lifecycle-guide\|plan/resultライフサイクルガイド]]     |
| projectとtaskのブランチを運用する                                       | [[specdojo:branch-workflow-guide\|ブランチワークフローガイド]]                |
| worktreeを使って手動で隔離実行する                                      | [[specdojo:exec-worktree-guide\|exec worktree運用ガイド]]                     |
| 複数リポジトリにまたがる変更を統合・再開・追跡する                      | [[specdojo:multi-repository-guide\|複数リポジトリの運用ガイド]]               |
| 対話でCLI操作を進める                                                   | [[specdojo:orchestrator-operation-guide\|オーケストレーター運用ガイド]]       |
| オーケストレーターの skill を使って対話の手順を呼び出す                 | [[specdojo:orchestrator-skill-guide\|オーケストレーターの skill 活用ガイド]]  |
| 配布される skill の一覧と使い方を調べる                                 | [[specdojo:skill-reference\|オーケストレーターの skill リファレンス]]         |
| 複数の project をまたいで統括する仕組みを知る                           | [[specdojo:coordinator-orchestrator-guide\|統括オーケストレーター設計ガイド]] |
| 複数の処理を順に実行する Job を定義する                                 | [[specdojo:job-sequence-guide\|順次実行 Job の例]]                            |
| `specdojo.config.json` の項目を調べる                                   | [[specdojo:specdojo-config-reference\|SpecDojo設定リファレンス]]              |
| 任意の Dev Container や常時稼働ホストで実行環境を分離する               | [[specdojo:remote-host-development-guide\|常時稼働ホスト運用ガイド]]          |
| プロジェクトを管理用の別リポジトリへ移す手順と安全確認を行う            | [[specdojo:project-move-guide\|プロジェクト移行ガイド]]                       |
| イベントの形の検査、版を上げるときの移行、移す前後の照合を行う          | [[specdojo:record-event-versioning-guide\|記録のイベントの版と移行ガイド]]    |

登録簿を agent 実行と並行して記帳する場合は、記帳コマンドの `--commit` が同じ project の `register lifecycle` 枠を使います。provider 設定を配布するときは `config scaffold` を使います。Dev Container は必須ではなく、必要な場合だけ `devcontainer scaffold` で追加します。各操作の詳細は上表のガイドと [[specdojo:command-reference|CLIコマンドリファレンス]] を参照してください。

### 8.5. 成果物を確定・編集する

| 目的                                               | 参照先                                                  |
| -------------------------------------------------- | ------------------------------------------------------- |
| 妥当性、整合性、トレーサビリティを確認して確定する | [[specdojo:review-guide\|レビューガイド]]               |
| Markdownの見出し番号や表を編集する                 | [[specdojo:docs-editing-guide\|ドキュメント編集ガイド]] |

最初に全機能を理解する必要はありません。
導入時は「構成を理解する」「登録簿の todo を 1 件実行して close する」の順に進み、必要に応じて Schedule、レビュー、自動実行へ範囲を広げます。
