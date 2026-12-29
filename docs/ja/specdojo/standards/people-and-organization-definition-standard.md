---
specdojo:
  id: specdojo:people-and-organization-definition-standard
  type: standard
  status: ready
---

# 人と組織の定義標準

People and Organization Definition Standard

プロジェクトのロール、メンバー、タスク担当、RACI、ステークホルダーを分けて定義するための標準である。体制を決めるときと、Schedule・RACI・メンバー定義に担当を書くときに使う。

## 1. 目的

「誰が責任を持つか」「誰が実行するか」「誰に相談・共有するか」を混在させず、**Role（ロール）を中心概念** として Schedule と実行ログに一貫して展開できるようにする。各概念の意味は「用語定義」に示す。

- 適用対象: 「ファイル別の責務」に挙げる文書と、WBS・Schedule の `owner`、実行時の `--by`。
- 対象外: 各ファイルの章構成・配置・記述例は対応する rulebook、キー・型・許可値は対応する schema に委ねる。
- 最小の適用範囲: 個人・小規模プロジェクトでは、まず Role、Member、Task owner だけを定義すればよい。ステークホルダー登録簿と RACI を最初から管理する必要はない。

## 2. 基本方針

### 2.1. Role を中心にする

Role は、個人名、部署名、agent 名ではなく、プロジェクト上の責務・判断権限・専門性を表す論理的な役割である。

Schedule、RACI、member 定義は、すべて Role code を基準に接続する。

```mermaid
flowchart LR
  ROLE["Role<br/>責務・判断権限"]
  MEMBER["Member<br/>実行主体"]
  TASK["Task<br/>owner: Role"]
  EXEC["Execution<br/>--by nickname"]
  RACI["RACI<br/>必要時"]
  STH["Stakeholder<br/>必要時"]

  ROLE --> MEMBER
  ROLE --> TASK
  MEMBER --> EXEC
  TASK --> EXEC
  ROLE --> RACI
  STH -.必要時.-> ROLE
```

### 2.2. `owner` はタスク側だけに使う

`owner` は、Schedule 上の **主責任ロール** を表す。値には必ず Role code を書く。

```yaml
tasks:
  - id: T-SCOPE-010
    name: スコープを整理する
    owner: BA
```

この場合、`BA` がこのタスクの主責任ロールである。実際に誰が実行するかは、`owner` ではなく `--by <nickname>` で指定する。

### 2.3. Member 側では `roles` を使う

Member がどの Role に対応するかは、`roles` フィールドで表す。人間は `pm-members.yaml`、agent は `.specdojo/agent-members.yaml` に分けて定義する。記述例は「最小構成例」に示す。

### 2.4. Executor は実行時に決まる

Executor は、実際にタスクを claim / 実行する Member である。

CLI では、次のように `--by <nickname>` で指定する。

```bash
specdojo exec claim --project prj-0001 --task T-SCOPE-010 --by ba-agent
```

Schedule Task の `owner` が `BA` であり、`ba-agent` の `roles` に `BA` が含まれていれば、自然な対応関係になる。

## 3. 標準ロール

SpecDojo では、プロジェクト規模にかかわらず、次の標準ロールを基準にする。

| Role code | 正式名称                     | 主な責務                                         | 独立させない場合に兼務するロール |
| --------- | ---------------------------- | ------------------------------------------------ | -------------------------------- |
| `PO`      | Project Owner                | 目的、スコープ、優先順位、公開方針、最終判断     | なし（必ず置く）                 |
| `PM`      | Project Manager              | 計画、進捗、課題、リスク、実行管理               | `PO`                             |
| `BA`      | Business Analyst             | 要件、業務仕様、受入条件、利用者視点、関係者調整 | `PO`                             |
| `ARC`     | Architect                    | 構成方針、技術方針、設計判断、非機能観点         | 決まった兼務先はない             |
| `DEV`     | Developer                    | 実装、設定、変更作業、技術的な成果物作成         | 決まった兼務先はない             |
| `QE`      | Quality Engineer             | 品質基準、レビュー方針、検証観点、受入確認       | 決まった兼務先はない             |
| `UX`      | UX / Documentation Designer  | 利用者導線、説明、文書体験、読みやすさ           | `BA` または `PO`                 |
| `OPS`     | Operations / Release Manager | リリース、運用、公開、配布、変更管理             | `PO` または `PM`                 |

どのロールを独立させるかは「規模別の採用パターン」に従う。

### 3.1. ロールは増やしすぎない

ロールは、責務境界を明確にするために定義する。作業者の肩書きや一時的な作業内容をすべてロール化しない。

ロールを追加する目安は次のとおりである。

- その責務を持つタスクが複数ある。
- 他のロールとは判断基準が異なる。
- RACI または承認責任を分ける必要がある。
- Schedule の `owner` として使う必要がある。

### 3.2. 独自のロールを足す

標準ロールで表せない責務は、プロジェクトの独自のロールとして `pm-roles.yaml` に足す。足した Role code は、標準ロールと同じく、名簿の `roles`、成果物カタログの `done_criteria.roles`、Schedule と登録簿の `owner`、`--owner`、レビュー観点の `role` に使える。

| 決めること       | ルール                                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------ |
| 使える文字と長さ | 英大文字で始まり、英大文字と数字だけの 2〜8 文字（例: `SEC`、`DATA2`）。記号と小文字は使えない         |
| 大文字と小文字   | 定義は大文字だけで書く。`--owner` と `SPECDOJO_OWNER` に渡した値は、大文字にそろえてから照合する       |
| 標準との重なり   | 標準の Role code は標準ロールだけを指す。独自のロールには別の code を付け、同じ code を 2 回書かない   |
| 定義していない値 | `pm-roles.yaml` に無い code は、標準ロールを除いて使えない。CLI は使える code と直し方を示して止まる   |
| 外した標準ロール | Schedule の戦略の `owner` には、`pm-roles.yaml` に書いた code だけを使える。外した標準ロールは使えない |

`pm-roles.yaml` が無いプロジェクトで使えるのは、標準ロールだけである。設定に `roles_path` が無いプロジェクトでは、CLI は Schedule の戦略の `owner` を照合しないため、人が確かめる。

## 4. 規模別の採用パターン

規模別の推奨ロール構成は次のとおりである。各 Role の責務と兼務の扱いは「標準ロール」に従う。

| Role code               | 小規模 | 中規模 | 大規模 |
| ----------------------- | ------ | ------ | ------ |
| `PO`                    | 必須   | 必須   | 必須   |
| `PM`, `BA`, `ARC`, `QE` | 任意   | 推奨   | 必須   |
| `DEV`, `UX`, `OPS`      | 任意   | 必要時 | 必要時 |

小規模の「任意」のロールは、導入のときは採用して始め、使わなければ外してよい。「必要時」のロールは、その責務を分けたい場合に採用する。

### 4.1. 小規模プロジェクト

個人プロジェクト、初期検証、AI 支援中心の小規模プロジェクトでは、標準の 8 ロールをすべて採用し、最初の 1 人が全部を兼務して始める。`init` はこの形で `pm-roles.yaml` と `pm-members.yaml` を作る。

- 使わないと分かったロールは、後で外してよい。外すときは「標準ロール」を参照してその責務を担うロールを決め、`pm-roles.yaml` と名簿の `roles` の両方から消す。
- `pm-organization.md` がまだ無い間は、`pm-roles.yaml` の 8 ロールを採用集合として扱う。`pm-organization.md` を作るときに採否を決め、`pm-roles.yaml` をそれに合わせる。
- 人が増えたときは、新しい人に、その人が担うロールだけを割り当てる。同じロールを最初の人から外すか、2 人で持つかは、そのときに選ぶ。

兼務していても、Schedule の `owner` には作業の性質に近い Role code を書く。

例:

```yaml
tasks:
  - id: T-REQ-010
    name: 要件を整理する
    owner: BA

  - id: T-QUALITY-010
    name: レビュー観点を整理する
    owner: QE
```

実際には同じ人が `BA` と `QE` のタスクを実行してもよい。責務を Role として分けることで、タスクの性質を明確にする。

### 4.2. 中規模プロジェクト

複数人、レビュー、承認、定期的な進捗管理がある場合は、`PM` を独立させる。

中規模以上では、作成責任と承認責任を分けるために RACI の導入を検討する。

### 4.3. 大規模プロジェクト

複数チーム、外部関係者、監査、OSS 公開、リリース管理がある場合は、ロールを明確に分離する。

大規模プロジェクトでは、「ファイル別の責務」に挙げる文書を併用することを推奨する。

## 5. 用語定義

| 用語        | 意味                                                             | 代表例                               |
| ----------- | ---------------------------------------------------------------- | ------------------------------------ |
| Role        | 責務・判断権限・専門性を表す論理的な役割                         | Business Analyst                     |
| Role code   | Role を表す短い識別子。形は「独自のロールを足す」に従う          | `PO`, `PM`, `BA`, `ARC`, `DEV`, `QE` |
| Member      | 実際に作業または支援する主体。人間または agent                   | `po`, `ba-agent`                     |
| nickname    | CLI や実行ログで使う Member の安定識別子                         | `ba-agent`                           |
| `roles`     | Member が対応する Role code のリスト                             | `roles: [PO, PM, OPS]`               |
| Task owner  | Schedule 上の主責任ロール。`owner` に Role code で書く           | `owner: BA`                          |
| Executor    | 実際にタスクを claim / 実行する Member                           | `--by ba-agent`                      |
| Stakeholder | プロジェクトに影響する、または影響を受ける関係者・集団・外部基盤 | 将来利用者、貢献者、公開基盤         |
| RACI        | 作業・承認・相談・通知を分ける責任分担                           | `R`, `A`, `C`, `I`                   |

## 6. ファイル別の責務

| 文書                           | 責務                                                                             | 書き方・構造の正本                                                                                                                                   |
| ------------------------------ | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pm-organization.md`           | ロールの採用判断と責務境界を定義する                                             | [[specdojo:pm-organization-rulebook\|組織定義 作成ルール]]                                                                                           |
| `pm-roles.yaml`                | `pm-organization.md` の採用結果を機械可読に転記する。CLI が `owner` の照合に使う | [[specdojo:pm-roles-rulebook\|ロール定義 作成ルール]]、[pm-roles.schema.yaml](../../../specdojo/schemas/v1/pm-roles.schema.yaml)                     |
| `pm-members.yaml`              | 人間の実行主体を project ごとに定義する                                          | [[specdojo:pm-members-rulebook\|プロジェクトメンバー定義 作成ルール]]、[pm-members.schema.yaml](../../../specdojo/schemas/v1/pm-members.schema.yaml) |
| `.specdojo/agent-members.yaml` | agent の実行主体を repository 共通で定義する                                     | [agent-members.schema.yaml](../../../specdojo/schemas/v1/agent-members.schema.yaml)                                                                  |
| `pm-raci.md`                   | 成果物・プロセスごとの責任分担を定義する                                         | [[specdojo:pm-raci-rulebook\|RACI 作成ルール]]                                                                                                       |
| `prj-stakeholder-register.md`  | 外部関係者、期待、懸念、合意対象を管理する                                       | [[specdojo:prj-stakeholder-register-rulebook\|ステークホルダー登録簿 作成ルール]]                                                                    |
| `pm-communication-plan.md`     | 報告、共有、合意、エスカレーションを管理する                                     | [[specdojo:pm-communication-plan-rulebook\|コミュニケーション計画 作成ルール]]                                                                       |

### 6.1. `pm-organization.md`

本標準にある Role、Member、Task owner、Executor、RACI の共通定義は再掲しない。`pm-organization.md` には、対象プロジェクトでの採用判断、使用可能な `owner`、見直し条件など、プロジェクト固有の内容だけを書く。書く項目は、[[specdojo:pm-organization-rulebook|組織定義 作成ルール]] の「本文要件」に従う。

### 6.2. `pm-members.yaml`

CLI は `pm-members.yaml` と `.specdojo/agent-members.yaml` を検証・合成して利用する。公開文書では `members[].email` を `null` にすることを推奨する。

### 6.3. `pm-raci.md`

`pm-raci.md` は、中規模以上のプロジェクトで使用する（「規模別の採用パターン」）。

RACI は、成果物、プロセス、または主要タスク単位の責任分担を管理する。小規模では、WBS または Schedule の `owner` だけで責務を判断できる場合、RACI の作成を省略してよい。

| 記号 | 意味        | 説明                     |
| ---- | ----------- | ------------------------ |
| `R`  | Responsible | 実作業を担当する         |
| `A`  | Accountable | 最終責任を持ち、承認する |
| `C`  | Consulted   | 相談・レビューに参加する |
| `I`  | Informed    | 結果の共有を受ける       |

### 6.4. `prj-stakeholder-register.md`

ステークホルダー登録簿は、大規模プロジェクトで使用する。

ステークホルダーは、Role とは異なる。Role は責務と判断主体を表し、Stakeholder は利害、期待、懸念、合意対象を表す。

ステークホルダー登録簿には、Schedule の `owner` に直接使う値を定義しない。Schedule に展開する責務は、Role と必要に応じて RACI を経由して決める。

## 7. Schedule への担当展開

### 7.1. 基本ルール

SpecDojo に WBS の専用ファイルはない。WBS Item は成果物カタログ（`dct-*.yaml`）の成果物にあたり、その `owner` は Schedule の戦略（`sch-strategy-<track>.yaml`）の `owner_rules[].owner` に書く。

WBS Item から Schedule Task を作る際は、以下の順で担当を決める。

1. WBS Item の `owner` が明示されていれば、その Role code を Schedule Task の `owner` に引き継ぐ。
2. WBS Item の `owner` が未定義で RACI がある場合は、成果物別 RACI の `R` を Schedule Task の `owner` とする。
3. `R` が複数ある場合は、タスクの action に最も近い Role を `owner` とし、残りはレビュー・相談タスクまたは notes に分離する。
4. `A/R` のように同一 Role が実作業と承認を兼ねる場合は、作業タスクの `owner` はその Role とする。
5. 承認、レビュー、外部待ちを Schedule Task として分割する場合は、RACI の `A` または `C` を owner にした別 Task / Milestone を作る。
6. `I` は Schedule の owner にはしない。通知・共有はコミュニケーション計画または実行イベントで扱う。

小規模では 1 のみでよい。中規模以上では 2 から 6 も適用する。

### 7.2. `owner` と `--by` の違い

| 項目    | 意味                              | 値の例                  | 管理先              |
| ------- | --------------------------------- | ----------------------- | ------------------- |
| `owner` | タスクの主責任ロール              | `PO`, `BA`, `ARC`, `QE` | Schedule            |
| `roles` | member が対応できるロールのリスト | `[BA]`, `[PO, PM, OPS]` | 人間・agent の名簿  |
| `--by`  | タスクを claim / 実行する主体     | `ba-agent`              | 合成名簿 / 実行ログ |

原則:

- `--by` には、人間と agent の合成名簿にある nickname を指定する（CLI の予約 actor を除く）。
- member の `roles` にタスクの `owner` が含まれていることを推奨する。
- 特定の Role に固定しない汎用 agent（`roles: []`）が実行する場合は、実行時の文脈で対象 Role を明示する。

## 8. Agent 委任方針

Agent は実行支援者であり、人間の判断や説明責任を代替しない。

| 作業種別                     | agent 委任 | 最終判断          |
| ---------------------------- | ---------- | ----------------- |
| 草案作成                     | 可         | 対応 Role の人間  |
| 表記揺れ確認                 | 可         | 対応 Role の人間  |
| 抜け漏れ検出                 | 可         | 対応 Role の人間  |
| 既存ルールに基づく機械的更新 | 可         | 対応 Role の人間  |
| スコープ変更                 | 不可       | `PO`              |
| 優先順位変更                 | 不可       | `PO`              |
| 公開可否判断                 | 不可       | `PO`              |
| 技術方針の最終決定           | 原則不可   | `ARC`             |
| 品質基準の最終決定           | 原則不可   | `QE`              |
| リリース可否判断             | 原則不可   | `PO` または `OPS` |

## 9. 整合性ルール

ファイルごとの確認手順は、「ファイル別の責務」に挙げる rulebook に従う。

| ルール                                                                                                            | 確かめ方                                                                                                                           |
| ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Schedule の `owner` は、`pm-organization.md` で採用し `pm-roles.yaml` に転記した Role code でなければならない     | `roles_path` を設定したプロジェクトでは、CLI が strategy の生成時に `pm-roles.yaml` と照合する。採用判断と転記の一致は人が照合する |
| `pm-roles.yaml` の Role code は、決めた形に合い、ファイルの中で一意でなければならない                             | CLI が `catalog validate`、strategy の生成、`--owner` の確認で検査する                                                             |
| 成果物カタログの `done_criteria.roles` は、標準ロールか `pm-roles.yaml` にある Role code でなければならない       | CLI が `catalog validate` で照合する                                                                                               |
| 1 つの Schedule Task に複数の `owner` を書かない。複数 Role の実作業が必要な場合はタスクを分割する                | 単一の値であることは schema が検査する。分割の要否は人が判断する                                                                   |
| `members[].roles` は `pm-roles.yaml` に存在する Role code のリストとし、人間は 1 件以上とする。agent は `[]` も可 | 表記形式は名簿の schema が、先頭のロールは CLI が claim の時に検査する。残りは人が照合する                                         |
| nickname は、人間と agent の名簿を通して一意でなければならない                                                    | CLI が名簿の読み込み時に検査する                                                                                                   |
| RACI の列に使う Role code は、`pm-organization.md` に存在しなければならない                                       | 人が照合する                                                                                                                       |
| WBS の `owner` と Schedule の `owner` は、原則として同じ Role code を使う                                         | 人が照合する                                                                                                                       |

## 10. 最小構成例

小規模プロジェクトでは、まず次の構成だけで運用してよい。導入のときは 8 ロールを 1 人が兼務する。

`pm-roles.yaml`（`roles` の抜粋）:

```yaml
roles:
  - code: PO
    name: Project Owner
  - code: PM
    name: Project Manager
  - code: BA
    name: Business Analyst
  - code: ARC
    name: Architect
  - code: DEV
    name: Developer
  - code: QE
    name: Quality Engineer
  - code: UX
    name: UX / Documentation Designer
  - code: OPS
    name: Operations / Release Manager
```

使わないロールを外すなど採否を決めるときに `pm-organization.md` を作り、採用ロールと未採用ロールをプロジェクト固有の判断として記載する。

`pm-members.yaml`:

```yaml
id: prj-0001:pm-members
type: project
status: draft
title: "メンバー定義: サンプルプロジェクト"
rulebook: specdojo:pm-members-rulebook
version: 1
project_id: prj-0001
members:
  - nickname: po
    display_name: Project Owner
    roles: [PO, PM, BA, ARC, DEV, QE, UX, OPS]
    type: human
```

`.specdojo/agent-members.yaml`:

```yaml
version: 1
members:
  - nickname: ba-agent
    display_name: Business Analyst Agent
    roles: [BA]
    type: agent
    provider: custom
    capabilities: []
    proficiency: normal
    priority: 1
```

Schedule（`tasks` の抜粋）:

```yaml
tasks:
  - id: T-LAUNCH-PJD-SCOPE-010
    name: prj-scope を作成する
    duration_days: 0.5
    depends_on: []
    owner: BA
```

## 11. 禁止事項

| 禁止事項                                                                          | 理由                                                       |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Schedule の `owner` に個人名、member nickname、agent 名、stakeholder ID を書く    | 責務と実行主体が混ざり、主責任ロールを特定できなくなるため |
| `pm-members.yaml` で member の対応ロールを `owner` と表記する（正しくは `roles`） | タスクの主責任ロールと区別できなくなるため                 |
| `pm-members.yaml` の nickname を履歴記録後に変更する                              | 実行ログの参照先が不明になるため                           |
| agent に最終承認責任を持たせる                                                    | agent は人間の判断や説明責任を代替しないため               |
| 兼務を理由に RACI の責務境界を曖昧にする                                          | 判断と作業の区別が失われるため                             |
| 公開文書に不要な個人名、私用メールアドレス、非公開組織情報を書く                  | 個人情報や機密情報の漏えいになるため                       |

## 12. 見直し条件

People / Organization 定義は、以下のタイミングで見直す。

| 更新トリガー                    | 見直し対象                                                                              |
| ------------------------------- | --------------------------------------------------------------------------------------- |
| プロジェクトスコープ変更        | Stakeholder、Role、RACI                                                                 |
| 採用ロールの変更                | `pm-organization.md`、`pm-roles.yaml`、名簿の `roles`、RACI、WBS と Schedule の `owner` |
| 成果物カタログまたは WBS の変更 | RACI、Schedule owner                                                                    |
| Schedule のトラック追加         | Role、Member、scheduler strategy                                                        |
| agent 追加・削除                | `.specdojo/agent-members.yaml`、委任方針、agent overrides                               |
| 複数人運用の開始                | `PM` ロール、RACI、承認責任                                                             |
| 外部利用者・貢献者の関与開始    | stakeholder register、コミュニケーション要件                                            |
| 公開前                          | 個人情報、機密情報、公開可能な連絡先                                                    |

実行ログに存在する nickname の変更を求められた場合は、次のとおり対応する。

- 人間: 既存の member を残し、新しい nickname の member を追加する。
- agent: 新しい nickname の member を登録する。旧 nickname は、`aliases` で新しい nickname へつなぐか、旧 member を `disabled: true` で残す。
