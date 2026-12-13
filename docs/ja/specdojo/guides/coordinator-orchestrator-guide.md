---
specdojo:
  id: specdojo:coordinator-orchestrator-guide
  type: guide
  status: draft
  based_on:
    - specdojo:register-operation-guide
    - specdojo:orchestrator-operation-guide
    - specdojo:routine-operation-guide
    - specdojo:project-move-guide
---

# 統括オーケストレーター設計ガイド

Coordinator Orchestrator Design Guide

複数の project の登録簿をまとめて読み、1 日分の実行計画を作り、利用者が承認した計画の項目にだけ autopilot を付ける統括オーケストレーター（`coordinator-orchestrator`）の設計を説明します。管理する project の宣言（`coordinator.manages`・`coordinated_by`）と `coordinator collect` は実装済みです（PJR-QYGZ）。`coordinator plan draft`・`plan approve` も実装済みです（PJR-QP49）。`register update --approval-ref`・project とリポジトリをまたぐ付与の委譲・`coordinator grant`・`coordinator.limits` も実装済みです（PJR-4H83）。統括の project を新しいリポジトリへ移せることは結合テストで確かめました（PJR-555V）。それ以外の新しく足すコマンドと設定は案で、実装に合わせて書き直します。

**対象読者**

- 統括オーケストレーターを実装する開発者と、統括の project を置いて運用する利用者

**この文書で分かること**

- 統括の働きの流れと各段のコマンド、全 project の open な項目の読み方、実行計画と承認の記録、autopilot を付けるときの検査と許さない操作の止め方、統括の project の置き方と新しいリポジトリへの移し方、子の todo の分け方

**次に読む文書**

- 夜間実行と autopilot の承認は [[specdojo:register-operation-guide|登録簿運用ガイド]] の「完了条件を承認して夜間 queue に入れる」を参照してください。
- 統括の project を別のリポジトリへ移す手順は [[specdojo:project-move-guide|プロジェクト移行ガイド]] を参照してください。

## 1. 前提と範囲

### 1.1. 決まっていること

| 決定     | 内容                                                                                                                                                                                                                                                                                                               |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| PJR-9C2B | 統括の管理は登録簿に新しい種類を足さず、統括用の project の epic・schedule（`sch-milestones.yaml`）・project をまたぐ todo で組みます。既存の種類で表せないものが出たら、種類を足す decision を起票します。                                                                                                        |
| PJR-M9H2 | 計画の一括承認とします。許す操作は、読む・計画の案・承認された項目への autopilot（承認の記録への参照が必須）・起票・催促です。上限は 1 日 10 件です（project ごとの同時件数は夜間実行の並列数に任せます。2026-12-13 の追記）。予約名は `coordinator-orchestrator`、置き場は specdojo-specdojo の `prj-0000` です。 |
| PJR-ERGC | 別のリポジトリから来た起票は add event の `origin_repository` で見分け、同じ ID の project を取り違えません。                                                                                                                                                                                                      |
| PJR-5425 | 受け手のオーケストレーターは、セッションの始めと作業の区切りに受信箱（`pjr-inbox.md`）を読みます。                                                                                                                                                                                                                 |

### 1.2. 今の実装で確かめた振る舞い

設計は次の振る舞いを前提にします（PJR-PFC7 の時点の cli の `src`）。

| 振る舞い                                                                                                                                                                                                   | 根拠（ファイルと関数）                                                                                         |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `--autopilot approved` は todo・issue だけに付けられ、`--by`・`--reason` が event に残ります。承認の記録への参照を持つ専用の欄はありません。                                                               | `src/register/update-command.ts`（`--autopilot` の検査）、`src/register/events.ts`（`RegisterEventV1`）        |
| 夜間実行は `autopilot: approved` の `open` の todo・issue を ID 順に選び、依存の止まりを飛ばし、`exec run --register --worktree --post-review --parallel <n>` を呼びます。対象は 1 つの project だけです。 | `src/orchestrator/night.ts`（`selectApprovedNightItems`・`runNightOrchestrator`）                              |
| 承認範囲の外の操作が要る失敗は、`--by night-orchestrator` で元の項目を `derived_from` に持つ issue を起票します。                                                                                          | `src/orchestrator/night.ts`（`requiresDerivedApproval`・`addDerivedApprovalIssue`）                            |
| 夜間の routine `rtn-night-approved-register` は `job-night-approved-register` を通して `orchestrator night` を呼びます。prj-0001 では `enabled: false` です。                                              | prj-0001 の `routines/rtn-night-approved-register.yaml`・`jobs/job-night-approved-register.yaml`               |
| `--by` は名簿の人・agent と予約名（`SpecDojo`・`specdojo-orchestrator`・`night-orchestrator`）を受け付けます。予約名は操作の種類を問わず通り、exec の記帳の `--by` でも通ります。                          | `src/shared/specdojo-members.ts`（`RESERVED_REGISTER_ACTORS`・`resolveRegisterActor`・`assertValidExecActor`） |
| 別の project へ書けるのは `register add --project <id> --commit` だけです。`update` など他の操作は、同じリポジトリでも別のリポジトリでも拒否されます。                                                     | `src/register/cross-project.ts`（`assertCrossProjectMutationAllowed`・`resolveCrossProjectMutationTarget`）    |
| 別のリポジトリへの起票は相手の CLI を起動して委ね、`origin_project`・`origin_repository` を渡します。相手の CLI がオプションを持つかは help で確かめます。                                                 | `src/register/external-project.ts`（`delegateExternalRegisterAdd`・`repositoryName`・`targetSupportsOption`）  |
| `external_projects` の project の項目は、作業ツリーではなく相手のリポジトリの Git の refs（統合ブランチと sync のブランチ）から読みます。                                                                  | `src/register/derivation.ts`（`externalItemIds`）                                                              |
| 受信箱は `origin_project` と `origin_repository` で起票元を決め、`external_projects` の別名があれば別名で表示します。                                                                                      | `src/register/inbox.ts`（`registerItemOriginProjects`・`registerOriginLabelFromConfig`）                       |
| `project move` は点検（`--check`）だけで、移す操作は手順書で行います。                                                                                                                                     | [[specdojo:project-move-guide\|プロジェクト移行ガイド]]                                                        |

この表から、統括を作るには次の 3 つが足りません。

- 別の project・別のリポジトリの項目に autopilot を付ける入口（今は `add` しか書けません）。
- 承認の記録への参照を event に残し、検査する仕組み。
- 予約名ごとに許す操作を絞る仕組み（今は予約名ならどの操作も通ります）。

3 つ目は PJR-GZHN、1 つ目と 2 つ目は PJR-4H83 で足しました（「承認つきの autopilot と許さない操作」）。

## 2. 統括の働きとコマンド

### 2.1. 流れ

```mermaid
flowchart LR
  A["読む<br/>coordinator collect"] --> B["計画の案<br/>coordinator plan draft"]
  B --> C["利用者の承認<br/>coordinator plan approve"]
  C --> D["autopilot の付与<br/>coordinator grant"]
  D --> E["各 project の夜間実行<br/>orchestrator night"]
  E --> F["結果を受ける<br/>次の collect"]
  F --> A
```

| 段           | 担い手                                  | 使うコマンド                                                                                          | 新規       |
| ------------ | --------------------------------------- | ----------------------------------------------------------------------------------------------------- | ---------- |
| 読む         | 統括                                    | `coordinator collect`                                                                                 | 新規       |
| 計画の案     | 統括                                    | `coordinator plan draft`（計画の decision を `prj-0000` に起票）                                      | 新規       |
| 承認         | 利用者                                  | `coordinator plan approve`（中で `register close` を呼ぶ）                                            | 新規       |
| autopilot    | 統括                                    | `coordinator grant`（中で各 project の `register update --autopilot approved --approval-ref` を呼ぶ） | 新規       |
| 実行         | 各 project の routine                   | `routine run --due` → `orchestrator night` → `exec run --register`                                    | 既存       |
| 結果を受ける | 統括                                    | `coordinator collect`、各 project の朝報告（`execution/reports/night-orchestrator/`）                 | 新規・既存 |
| 起票・催促   | 統括                                    | `register add --project <id> --type todo\|question\|note --from <prj-0000 の項目> --commit`           | 既存       |
| close など   | 各 project のオーケストレーターと利用者 | `register close`・`reject`・`defer`                                                                   | 既存       |

`coordinator` は `orchestrator` の下ではなく独立したコマンドの群にします。`orchestrator` は 1 つの project の中の働きを扱い、統括は project をまたぐためです。

### 2.2. 新しく足すコマンド

| コマンド                   | 主なオプション                                                                                              | 出力                                                                                                                                 |
| -------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `coordinator collect`      | `--project prj-0000`、`--status open,in-progress,waiting,review`、`--format table\|json`                    | 管理する全 project の項目の一覧。JSON は「全 project の open な項目をまとめて読む」の列。読めない project は `unreadable` の行と理由 |
| `coordinator plan draft`   | `--project prj-0000`、`--date <YYYY-MM-DD>`、`--input <file>`（統括が選んだ項目と理由の YAML）、`--dry-run` | 計画の decision（`PJR-XXXX`）を `prj-0000` に起票し、ID を出力。`--input` の項目を collect の結果と照らし、上限を超える案は拒否      |
| `coordinator plan approve` | `--project prj-0000`、`--id <計画の PJR-ID>`、`--by <人>`、`--reason <text>`                                | 計画の表の要約値（sha256）を `--reason` の先頭に入れて `register close` し、`decided` にする。`--by` が名簿の `human` でなければ拒否 |
| `coordinator grant`        | `--project prj-0000`、`--plan <計画の PJR-ID>`、`--dry-run`                                                 | 計画の各項目の付与の結果（`granted`・`skipped`・`refused` と理由）。付与は 1 件ずつ相手の project に commit                          |
| `coordinator dashboard`    | `--project prj-0000`、`--today <YYYY-MM-DD>`、`--format table\|json`                                        | project（リポジトリ別）ごとの状態別の件数、期限超過・依存で停止・autopilot の項目、受信箱の件数。`collect` の結果を数え直す          |

統括の本文（skill）は `collect` の JSON を読み、期限・優先度・依存・epic の `due_on`・`sch-milestones.yaml` から選んで `plan draft` の `--input` を書きます。選ぶ判断は agent に置き、検査はコマンドに置きます。

## 3. 全 project の open な項目をまとめて読む

### 3.1. 管理する project の宣言

統括の project の設定に、管理する project を 1 つの並びで書きます。並びの値は、同じリポジトリの `projects` の ID か、`external_projects` の別名です。

```json
{
  "projects": {
    "prj-0000": {
      "base_path": "docs/ja/projects/prj-0000",
      "project_register_path": "controls/project-register",
      "coordinator": {
        "manages": ["prj-0001", "prj-0002"]
      }
    }
  }
}
```

管理される側は `coordinated_by.project` で統括を指します（書き方は「specdojo-specdojo の中に置く」）。設定の読み込みは、`projects` の ID でも `external_projects` の別名でもない値、自分自身を指す値、`manages` の値の重複を理由とともに拒否します。

### 3.2. 同じ形で読む

- `collect` は、同じリポジトリの project も `external_projects` の project も、Git の refs（統合ブランチと、`sync` を有効にした project の register のブランチのローカルとリモート追跡）から読みます。refs の選び方は `externalItemIds` と共通（`src/register/ref-snapshot.ts` の `existingRegisterRefs`）で、作業ツリーの途中の変更や、他の run の worktree の状態に左右されません。同じ項目が複数の ref にあるときは、event の記録が長い方を使います。
- 読んだ project ごとに `(project_id, repository)` を鍵にします。表示の `repository` は `repositoryName` と同じく主の作業ツリーのディレクトリ名で、鍵の比較には主の作業ツリーの実パスを使います（ディレクトリ名が同じ別のリポジトリを取り違えないため）。
- `manages` の 2 つの値が同じ鍵に解決されたら、何も読まずに設定の誤りとして止めます。同じ ID の別のリポジトリの project（ERGC の場合）は鍵が違うため、別の行として読みます。
- 項目の表示の ID は `<label>:PJR-XXXX` とし、`label` は `manages` に書いた値（同じリポジトリなら project ID、別のリポジトリなら `external_projects` の別名）です。
- 読めない project は `unreadable` の行と理由を出し、他の project を読み続けます。終了コードは、すべて読めたら 0、読めない project があれば 2、宣言の誤りは 1 です。

### 3.3. 出力の列

| 列                                             | 内容                                                                                                                              |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `ref`                                          | `<label>:PJR-XXXX`                                                                                                                |
| `project_id`                                   | 項目の project の ID                                                                                                              |
| `repository`                                   | 項目のリポジトリの名前                                                                                                            |
| `id`・`title`                                  | 項目の ID と題                                                                                                                    |
| `type`・`status`                               | 種類と状態                                                                                                                        |
| `priority`・`difficulty`・`due_on`・`start_on` | 個票の値。無いものは `null`                                                                                                       |
| `depends_on`                                   | `refs`（依存）・`blocked`・`reason`。止めているかは `registerDependencyBlockReason` と同じ判定（`dependencyBlockReason`）         |
| `epic`                                         | 親の epic（`derived_from` のうち種類が epic の参照）                                                                              |
| `autopilot`                                    | `value`（`approved` か `null`）・`by`（付けた主体）・`approval_ref`（付けた update event の承認の参照。無ければ `null`）          |
| `inbox`                                        | `listed`（受信箱に載っている未仕分けか）・`origins`（起票元）。`collectRegisterInboxEntries` と同じ判定（`registerInboxOrigins`） |
| `last_event`                                   | 最後の event の `ts`・`action`・`actor`                                                                                           |

JSON は、この列の行（`rows`）に加えて、project ごとの読んだ ref と commit（`projects`）を持ちます。計画の案は「入力」に、この commit を書きます。読めない project の行は `ref`（`<label>:`）・`project_id`・`repository`・`status: "unreadable"`・`reason` だけを持ちます。

## 4. 実行計画と承認の記録

### 4.1. 置き場と書式

実行計画は `prj-0000` の `decision` の項目として表し、登録簿に新しい種類を足しません（9C2B のとおり）。

| もの                     | 置き場と表し方                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------- |
| 実行計画                 | `prj-0000` の decision。題は「`<YYYY-MM-DD>` の実行計画」、`derived_from` は統括の epic                       |
| 計画の項目               | decision の「決定内容」の表（列: 順・`ref`・`repository`・理由・難しさ）。`plan draft` が書きます             |
| 計画の根拠               | decision の「入力」に、collect の実行時刻と各 project の読んだ commit を書きます                              |
| 利用者の承認             | decision の `register close`（`decided`）の event。`actor` は人、`reason` の先頭は `plan-digest=sha256:<hex>` |
| 承認の取り消し           | `register reopen` で decision を開き直します。開いている計画では付与できません                                |
| 全体の計画とマイルストン | `prj-0000` の epic と `schedule/sch-milestones.yaml`（9C2B のとおり）                                         |

decision にした理由は、承認を `decided` への遷移という既存の人の判断の記録で表せ、統括に close を許さないことと噛み合うためです。統括が計画を自分で承認すると、close を許さない線を越えるので、承認は止まります。

### 4.2. 計画の有効期間と改ざんの検出

- 計画は題の日付（`run.register_date_timezone` の日付）の終わりまで有効です。期限を過ぎた計画では付与できません。
- `plan approve` は「決定内容」の表を正規化して sha256 を計算し、close の `reason` に残します。`grant` は decided の後の表から同じ値を計算し、違えば付与を拒否します。
- 要約値は close の event の既存の `reason` の欄に入れます。付与の側の承認の参照は、update event の専用の欄 `approval_ref` に残します（PJR-4H83）。`reason` は自由記述で人も使うため、collect の `autopilot.approval_ref` が文字列の解析に頼らないよう欄を分けました。`approval_ref` は update の event だけに置け、形は `<project>:PJR-XXXX` です（`register-events.schema.yaml`）。

## 5. 承認つきの autopilot と許さない操作

### 5.1. 付与のときの検査

`coordinator grant` は計画の項目ごとに、相手の project で次を呼びます。別のリポジトリなら `register add` と同じく相手の CLI に委ねます。

```bash
specdojo register update --project prj-0001 --id PJR-XXXX \
  --autopilot approved --approval-ref prj-0000:PJR-YYYY \
  --by coordinator-orchestrator --reason "plan prj-0000:PJR-YYYY" --commit
```

検査は統括の側（`grant`）と相手の側（`register update`）の両方で行います。相手の側の検査が正で、統括の側は無駄な起動を避けるための先回りです。

| 検査             | 内容                                                                                                                                                                   | 拒否の場所                                       |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 承認の参照       | `--by coordinator-orchestrator` の `--autopilot approved` には `--approval-ref` が必須。参照先が `decided`、close の主体が名簿の人、要約値が一致、期限内               | 相手の `register update`                         |
| 計画に載っている | 対象の `ref` と `repository` が計画の表にある                                                                                                                          | 相手の `register update`                         |
| 統括の宣言       | 相手の project の設定に `coordinated_by` があり、参照先の project がそれと同じ                                                                                         | 相手の `register update`                         |
| 対象の状態       | todo・issue で `open`、依存が止めていない                                                                                                                              | 相手の `register update`                         |
| 1 日 10 件       | 計画の項目が 10 件以下（`plan draft` が拒否）。管理する全 project の event のうち、その日に `coordinator-orchestrator` が `autopilot` を `approved` にした数が 10 未満 | `plan draft` と `grant`（全 project を読める側） |

上限の値は統括の設定 `coordinator.limits.daily_autopilot`（既定 10）に置きます。その日は計画の日付（統括の `run.register_date_timezone`）で、数えるのは管理する全 project の refs にある event です。相手の側は自分の project の event しか読めず全体の数を確かめられないため、上限は確かめません。相手の側では上限を持たせません。統括の本文（`templates/coordinator/skills/coordinator-orchestrator/SKILL.md`）が上限を示して少なめに選ぶ、`plan draft` と `grant` が数える、の 2 段で守ります。

実装での決め事は次のとおりです。

- 参照の `<project>` は相手から見た統括の名前で、`coordinated_by.project` と同じ値です。別のリポジトリへ委ねるときは、統括の project ID を相手の `external_projects` のうち統括のリポジトリを指す別名へ書き換えます。別名が無ければ委ねずに止めます。
- 相手の CLI の help に `--approval-ref` が無ければ、参照を外して渡すことはせず、警告して付与そのものを渡しません（`grant` ではその項目が `refused`、理由に相手の CLI の版）。古い CLI は承認の検査を持たないため、参照の無い `--autopilot approved` を `coordinator-orchestrator` の名で送り出す経路は作りません。
- 計画の表の `ref` と `repository` は統括から見た値です。相手の側は統括の `manages` を解決し、自分と同じ `(project_id, repository)` の値から期待する `ref` を作って表と照らします。同じ ID の別のリポジトリの project を取り違えないのはこのためです。
- `grant` は項目ごとに `granted`・`skipped`（すでに `approved`）・`refused` と理由を出します。拒否が無ければ終了コード 0、`refused` があれば 2、計画を使えないときは何も委ねずに 1 です。

project ごとの同時件数は、付与して終わっていない項目の数では数えません。1 晩に流れる件数は夜間実行の並列数（`--parallel`）に任せます（PJR-M9H2 の決定内容の追記、2026-12-13）。

### 5.2. 許さない操作を止める場所

| 許さない操作             | 止める場所                                                                                                                                                       |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| close・reject・defer     | 登録簿のコマンドが、`coordinator-orchestrator` の主体に許す操作（`add` の todo・question・note、`update --autopilot approved\|-` と `--approval-ref`）以外を拒否 |
| 承認の無い autopilot     | 相手の `register update`（「付与のときの検査」の表）                                                                                                             |
| 成果物と src の変更      | 統括の agent の設定（書き込みを `prj-0000` の `base_path` に限る）と、exec の `--by` で `coordinator-orchestrator` を拒否（claim・実行の主体にしない）           |
| push・リリース           | 統括の agent の設定で `git push`・`guarded-push`・`git tag`・`npm publish` を拒否。`guarded-push` は対話型オーケストレーター専用のまま                           |
| 統括自身による計画の承認 | `plan approve` が `--by` に名簿の `human` を求め、統括の agent の設定で `plan approve`・`register close` を拒否                                                  |

統括の agent の設定の案は `templates/coordinator/` にあります。claude は `claude/settings.coordinator.json`（`permissions.allow` の `Edit`・`Write` を統括の project の `base_path` に限り、`permissions.deny` で `git push`・`guarded-push`・`git tag`・`npm publish`・`register close`・`coordinator plan approve`・`exec` を拒否）、codex は `codex/coordinator.rules`（`prefix_rule` の `forbidden`）と sandbox の書き込み範囲で表します。

`--by` は認証ではないため、agent が人の名前を名乗ることはコマンドだけでは止められません。名乗りを止めるのは統括の agent の設定（Bash の拒否の型）で、コマンドの検査は誤りと取り違えを止める役です。

### 5.3. 予約名 `coordinator-orchestrator` の扱い

- `RESERVED_REGISTER_ACTORS` に足し、登録簿の `--by` で受け付けます。受け付ける操作は「許さない操作を止める場所」の 1 行目の範囲だけです。
- 予約名ごとに許す操作の表を持つ形にし、既存の予約名（`SpecDojo`・`specdojo-orchestrator`・`night-orchestrator`）は今の振る舞いのまま全部を許します。
- exec の記帳の `--by`（`assertValidExecActor`）では受け付けません。統括は実行の主体になりません。
- 統括の project の中（`prj-0000`）では、epic・decision・todo の起票と `update`（計画の表の書き換え）を許します。close は `prj-0000` の中でも許しません。

## 6. 統括の project の置き方と移し方

### 6.1. specdojo-specdojo の中に置く

specdojo-specdojo の `.specdojo/specdojo.config.json` に `prj-0000` を足し、管理される側に `coordinated_by` を足します。設定は保護された設定のため、人が変えます。

```json
{
  "current_project": "prj-0001",
  "external_projects": {
    "prj-0002": { "path": "../specdojo-prj-0002", "project_id": "prj-0002" }
  },
  "projects": {
    "prj-0000": {
      "base_path": "docs/ja/projects/prj-0000",
      "project_register_path": "controls/project-register",
      "schedule_path": "schedule",
      "execution_path": "execution",
      "routines_path": "routines",
      "jobs_path": "jobs",
      "members_path": "030-project-management/pm-members.yaml",
      "coordinator": {
        "manages": ["prj-0001", "prj-0002"],
        "limits": { "daily_autopilot": 10 }
      }
    },
    "prj-0001": {
      "coordinated_by": { "project": "prj-0000" }
    }
  }
}
```

prj-0002 のリポジトリには、統括を指す別名と `coordinated_by` を足します。

```json
{
  "external_projects": {
    "coordinator": { "path": "../specdojo-specdojo", "project_id": "prj-0000" }
  },
  "projects": {
    "prj-0002": {
      "coordinated_by": { "project": "coordinator" }
    }
  }
}
```

`coordinated_by.project` は、同じリポジトリなら project ID、別のリポジトリなら `external_projects` の別名です。相手の側は承認の参照を、この宣言から統括の登録簿の refs を引いて確かめます。

### 6.2. 新しいリポジトリへ移す

1. 統括の routine を止め、開いている計画を `decided` か `rejected` にします。
2. [[specdojo:project-move-guide|プロジェクト移行ガイド]] の手順で `prj-0000` を新しいリポジトリ（例: `../specdojo-coordinator`）へ移します。project の ID は変えません。
3. 新しいリポジトリの設定で、`prj-0001` を `external_projects` の別名（例: `prj-0001` → `../specdojo-specdojo`）として宣言します。別名を移す前の `manages` の値と同じ名前にすれば、`manages` と collect の `ref` は変わりません。
4. specdojo-specdojo の `projects` から `prj-0000` を外し、新しいリポジトリを指す別名を `external_projects` に足します。別名の名前は移す前の `coordinated_by.project` の値（`prj-0000`）にします。`coordinated_by` は書き換えずに済み、移す前に付けた `approval_ref`（`prj-0000:PJR-XXXX`）も同じ宣言から引けます。違う名前にすると、古い参照は統括を指さなくなり、相手の側の検査が拒否します。`projects` に `prj-0000` を残したままでは同じ名前の別名を置けません。prj-0002 の側は別名の `path` だけを書き換えます。
5. `coordinator collect --format json` の結果を移す前と比べ、`ref` と項目がそろうことを確かめます。

統括の記録は `prj-0000` の中だけにあり、各 project の側には起票と autopilot の event（`approval_ref` は `coordinated_by.project` の値で書いた `<project>:PJR-XXXX`）だけが残ります。project の ID を変えないため、移した後も古い参照を同じ宣言から引けます。

### 6.3. 移せることを確かめる結合テストの観点

| 観点               | 確かめること                                                                                                   |
| ------------------ | -------------------------------------------------------------------------------------------------------------- |
| 同じ形で読む       | リポジトリ A の `prj-0000` が同じリポジトリの `prj-0001` と別のリポジトリ B の `prj-0002` を読み、同じ列で出す |
| 同じ ID の取り違え | リポジトリ B にも `prj-0001` があるとき、`manages` の値で 2 つを分けて読み、付与が宣言した方にだけ届く         |
| 移した後の読み取り | `prj-0000` をリポジトリ C へ移し宣言を書き換えた後、`collect` の `ref` の集合が移す前と同じ                    |
| 移した後の付与     | 移した後の計画で付与ができ、移す前に付けた項目の `approval_ref` も相手の側の検査で読める                       |
| 宣言の誤り         | `coordinated_by` の無い project、2 つの値が同じ鍵になる `manages` は拒否する                                   |
| 上限と承認         | 11 件目、承認の無い計画、期限切れ、要約値の不一致、人でない close の計画を拒否する                             |

テストは一時ディレクトリに 3 つの Git リポジトリを作り、`register add` の別のリポジトリへの委譲のテストと同じく、相手の CLI として `dist/specdojo.js` を起動します（`tests/src/coordinator/move.integration.test.ts`、PJR-555V）。2 つのリポジトリで済む確かめは、collect（QYGZ）・計画（QP49）・付与（4H83）の結合テストに任せます。

## 7. 実行のされ方と各 project の設定

| 働き     | 起動                                                                                                           |
| -------- | -------------------------------------------------------------------------------------------------------------- |
| 計画の案 | `prj-0000` の routine（例: 毎朝 7 時）が統括の agent を非対話で起こし、`collect` → `plan draft` まで行う       |
| 承認     | 利用者が計画の decision を読み、`plan approve` を実行する                                                      |
| 付与     | `prj-0000` の routine（例: 毎時）が `decided` で期限内の計画に `grant` を実行する。agent は要らない            |
| 実行     | 各 project の `rtn-night-approved-register`。急ぐ項目は各 project のオーケストレーターが `exec run --register` |
| 結果     | 次の朝の `collect` が close・`waiting`・夜間実行の派生の issue を読み、計画の案に入れる                        |

各 project の側で有効にしておく設定は次のとおりです。

- `coordinated_by` の宣言（承認の参照の検査と上限）。
- 夜間の routine `rtn-night-approved-register` の `enabled: true` と、外部の cron。prj-0001 は今止めているため、有効にするかを利用者が決めます。
- 統括を指す `external_projects` の別名（別のリポジトリの場合）と、相手の CLI の版が `--approval-ref` を持つこと。
- `sync` を有効にした project では、統括が refs から読めるよう register のブランチが push されていること。

## 8. 費用と起票の連鎖の上限の案

| 上限                | 案                                                                                                                                                                                       |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 統括の agent の起動 | 計画の案は 1 日 1 回。付与は agent を起こさない                                                                                                                                          |
| 実行の費用          | 1 日 10 件の付与が実行の件数の上限になる。各 run の上限は既存の exec-defaults の provider の設定に従う                                                                                   |
| 統括の起票          | 1 日 10 件（todo・question・note の合計）。`coordinator.limits.daily_issues`                                                                                                             |
| 起票の連鎖の深さ    | 統括の項目を根とする `derived_from` の連鎖は 2 段まで（統括 → 各 project の todo → 夜間実行の派生の issue）。それより深い起票は統括に許さない。`coordinator.limits.max_derivation_depth` |

## 9. 子の todo の分け方の案

FRTY の子として、次の順に起票します。cli の変更は `feature/coordinator` で統合します。

| 順  | タイトル                                        | 中身                                                                                                         | 依存 | 難しさ |
| --- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ---- | ------ |
| 1   | 予約名 `coordinator-orchestrator` と許す操作    | 予約名ごとの許す操作の表、登録簿の各コマンドでの拒否、exec の `--by` で受け付けない                          | なし | medium |
| 2   | 管理する project の宣言と `coordinator collect` | `coordinator.manages`・`coordinated_by` の schema と検査、refs から同じ形で読む、JSON と表の出力             | なし | hard   |
| 3   | 実行計画の decision と承認の記録                | `plan draft`・`plan approve`、決定内容の表の書式、要約値、期限                                               | 2    | medium |
| 4   | 承認つきの autopilot の付与                     | `register update --approval-ref` と project・リポジトリをまたぐ委譲、相手の側の検査、`grant` と上限          | 1・3 | hard   |
| 5   | 統括の本文（skill）と agent の設定              | 統括の skill、書き込みと Bash の拒否の設定、運用メモ。`templates/coordinator/` に作成済み（PJR-V6A8）        | 4    | medium |
| 6   | 移せることの結合テスト                          | 「移せることを確かめる結合テストの観点」の表                                                                 | 2・4 | hard   |
| 7   | `prj-0000` の初期設定と routine                 | specdojo-specdojo への `prj-0000` の配置、epic・sch-milestones、計画と付与の routine。設定は人が変える       | 5    | medium |
| 8   | 複数の project の dashboard                     | `collect` の結果を使った project をまたぐ進み具合の表示                                                      | 2    | medium |
| 9   | 1 日分を通して確かめる                          | 計画 → 承認 → 付与 → prj-0001 の夜間実行 → close までを実地で通す。夜間の routine を有効にするかの判断を含む | 6・7 | medium |
