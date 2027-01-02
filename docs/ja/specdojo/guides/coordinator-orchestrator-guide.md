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

複数の project の登録簿をまとめて読み、1 日分の実行計画を作り、利用者が承認した計画の項目にだけ autopilot を付ける統括オーケストレーター（`coordinator-orchestrator`）の設計を説明します。project ごとに登録簿を見て指示を出す利用者の手間を、1 日 1 回の計画の承認に減らし、実行の承認と完了の判断は人に残すための仕組みです。

**対象読者**

- 統括オーケストレーターを実装する開発者と、統括の project を置いて運用する利用者

**この文書で分かること**

- 統括の働きの流れと各段のコマンド、全 project の open な項目の読み方、実行計画と承認の記録、autopilot を付けるときの検査と許さない操作の止め方、統括の project の置き方と新しいリポジトリへの移し方、register の変化の TUI への通知、残っている作業と未決の事項

**次に読む文書**

- コマンドのオプション・入出力・終了コードは [[specdojo:command-reference-orchestrator|CLIコマンドリファレンス（オーケストレーター）]] の「coordinator」「orchestrator」と、[[specdojo:command-reference-register|CLIコマンドリファレンス（register）]] の「register」を参照してください。
- 設定キーの書き方と検査は [[specdojo:specdojo-config-reference|設定リファレンス]] の「`coordinator` と `coordinated_by` のキー」を参照してください。
- 夜間実行と autopilot の承認は [[specdojo:register-operation-guide|登録簿運用ガイド]] の「完了条件を承認して夜間 queue に入れる」を参照してください。

## 1. 前提と範囲

この guide は設計の理由と運用の流れを扱い、コマンドと設定の仕様は「次に読む文書」に挙げた 3 つのリファレンス（オーケストレーター・register・設定）を正とします。この guide に挙げる `coordinator` の各コマンド、`register changes`、`orchestrator attach` は実装済みです。残っているのは次の 3 つです。

- 1 日分を通した確かめと、routine を有効にするかの決定（「子の todo の分け方の案」）。
- 統括の起票の数と連鎖の深さの上限（「費用と起票の連鎖の上限の案」）。
- 変化の通知の実地の確かめ（「実装の分け方の案」）。

### 1.1. 決まっていること

| 決定     | 内容                                                                                                                                                                                                                                                                      |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PJR-9C2B | 統括の管理は登録簿に新しい種類を足さず、統括用の project の epic・schedule（`sch-milestones.yaml`）・project をまたぐ todo で組みます。既存の種類で表せないものが出たら、種類を足す decision を起票します。                                                               |
| PJR-M9H2 | 計画の一括承認とします。許す操作は、読む・計画の案・承認された項目への autopilot（承認の記録への参照が必須）・起票・催促です。上限は「付与のときの検査」に示します。予約名は `coordinator-orchestrator`、置き場は specdojo-specdojo の `prj-0000` です。                  |
| PJR-ERGC | 別のリポジトリから来た起票は add event の `origin_repository` で見分け、同じ ID の project を取り違えません。                                                                                                                                                             |
| PJR-5425 | 受け手のオーケストレーターは、セッションの始めと作業の区切りに受信箱（`pjr-inbox.md`）を読みます。                                                                                                                                                                        |
| PJR-S7N9 | register の変化は、`specdojo` の監視が Git の ref から検知し、PTY のラッパーが TUI へ伝えます。注入は決まった短い通知だけ・待ち受けのときだけ・読み取りのきっかけに限り、区切りでの `doctor` の確認も残します。PTY は `node-pty` を使います（2026-12-14、indie が承認）。 |

### 1.2. 今の実装で確かめた振る舞い

統括は、登録簿と夜間実行の次の振る舞いの上に作っています。

| 振る舞い                                                                                                                                                                 | 根拠（ファイルと関数）                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| 夜間実行は 1 つの project の `autopilot: approved` の `open` の todo・issue を ID 順に選び、依存の止まりを飛ばして実行します。計画や承認の参照は、選ぶ条件に入れません。 | `src/orchestrator/night.ts`（`selectApprovedNightItems`・`runNightOrchestrator`）   |
| 承認範囲の外の操作が要る失敗は、`--by night-orchestrator` で元の項目を `derived_from` に持つ issue を起票します。                                                        | `src/orchestrator/night.ts`（`requiresDerivedApproval`・`addDerivedApprovalIssue`） |
| 別の project へ書けるのは、`register add` と、統括の autopilot だけの `register update` に限ります。別のリポジトリなら相手の CLI を起動して委ねます。                    | `src/register/cross-project.ts`・`src/register/external-project.ts`                 |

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

| 段           | 担い手                                  | 使うコマンド                                                                                          |
| ------------ | --------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 読む         | 統括                                    | `coordinator collect`                                                                                 |
| 計画の案     | 統括                                    | `coordinator plan draft --commit`（計画の decision を `prj-0000` に起票）                             |
| 承認         | 利用者                                  | `coordinator plan approve --commit`（中で `register close` を呼ぶ）                                   |
| autopilot    | 統括                                    | `coordinator grant`（中で各 project の `register update --autopilot approved --approval-ref` を呼ぶ） |
| 実行         | 各 project の routine                   | `routine run --due` → `orchestrator night` → `exec run --register`                                    |
| 結果を受ける | 統括                                    | `coordinator collect`、各 project の朝報告（`execution/reports/night-orchestrator/`）                 |
| 起票・催促   | 統括                                    | `register add --project <id> --type todo\|question\|note --from <prj-0000 の項目> --commit`           |
| close など   | 各 project のオーケストレーターと利用者 | `register close`・`reject`・`defer`                                                                   |

- `plan draft` と `plan approve` には `--commit` が要ります。`grant` と相手の側は計画を作業ツリーではなく Git の refs から読むため、commit していない起票や承認は見えず、付与できません。
- 統括の本文（skill）は `collect` の JSON を読み、期限・優先度・依存・epic の `due_on`・`sch-milestones.yaml` から選んで `plan draft` の `--input` を書きます。選ぶ判断は agent に置き、検査はコマンドに置きます。
- project をまたいだ進み具合は `coordinator dashboard` で見ます。
- `coordinator` は `orchestrator` の下ではなく独立したコマンドの群です。`orchestrator` は 1 つの project の中の働きを扱い、統括は project をまたぐためです。

## 3. 全 project の open な項目をまとめて読む

### 3.1. 管理する project の宣言

統括の project の `coordinator.manages` に管理する project を 1 つの並びで書き、管理される側は `coordinated_by.project` で統括を指します（設定例は「宣言の例」）。値は、同じリポジトリなら `projects` の ID、別のリポジトリなら `external_projects` の別名です。置き場の違いを値の解決だけに閉じ込め、統括を別のリポジトリへ移しても読み方を変えずに済むようにしています。

### 3.2. 同じ形で読む

`collect` は、同じリポジトリの project も別のリポジトリの project も、Git の refs から読みます。読む refs・ID の表示・読めない project の扱い・終了コードは [[specdojo:command-reference-orchestrator|CLIコマンドリファレンス（オーケストレーター）]] の「coordinator collect」を参照してください。この形にした理由は次のとおりです。

- refs から読むと、作業ツリーの途中の変更や、他の run の worktree の状態に左右されません。refs は、ほかの読み取りと共通の `existingRegisterRefs`（`src/register/ref-snapshot.ts`）で選びます。
- 読んだ project の鍵を `(project_id, repository)` とし、比較には主の作業ツリーの実パスを使います。同じ ID の project が別のリポジトリにある場合（PJR-ERGC）も、ディレクトリ名が同じ別のリポジトリも取り違えないためです。表示の `repository` はディレクトリ名です。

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

これは JSON の `rows` の列です。読めない project の行は `ref`（`<label>:`）・`project_id`・`repository`・`status: "unreadable"`・`reason` だけを持ちます。

## 4. 実行計画と承認の記録

### 4.1. 置き場と書式

実行計画は `prj-0000` の `decision` の項目として表し、登録簿に新しい種類を足しません（PJR-9C2B）。`plan draft` が書く章と表の列は [[specdojo:command-reference-orchestrator|CLIコマンドリファレンス（オーケストレーター）]] の「coordinator plan」を参照してください。

| もの                     | 置き場と表し方                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------- |
| 実行計画                 | `prj-0000` の decision。計画の項目は「決定内容」の表、計画の根拠（読んだ commit）は「入力」に残ります         |
| 利用者の承認             | decision の `register close`（`decided`）の event。`actor` は人、`reason` の先頭は `plan-digest=sha256:<hex>` |
| 承認の取り消し           | `register reopen` で decision を開き直します。開いている計画では付与できません                                |
| 全体の計画とマイルストン | `prj-0000` の epic と `schedule/sch-milestones.yaml`                                                          |

計画を開き直しても、付与済みの項目の autopilot は残ります。夜間実行は計画を見ずに `autopilot: approved` の項目を選ぶため、実行も止めるときは、項目ごとに `register update --autopilot -` で取り消します（書き方は [[specdojo:register-operation-guide|登録簿運用ガイド]] の「完了条件を承認して夜間 queue に入れる」）。

decision にした理由は、承認を `decided` への遷移という既存の人の判断の記録で表せ、統括に close を許さないことと噛み合うためです。統括が計画を自分で承認すると、close を許さない線を越えるので、承認は止まります。

### 4.2. 計画の有効期間と改ざんの検出

- 計画は題の日付の終わりまで有効です。期限を過ぎた計画では付与できません。
- `plan approve` は「決定内容」の表の要約値を close の `reason` に残し、付与の側は今の表から計算し直して比べます。承認の後に表を書き換えると、付与は拒否されます。
- 付与の側の承認の参照は、update event の専用の欄 `approval_ref` に残します（PJR-4H83）。`reason` は自由記述で人も使うため、collect の `autopilot.approval_ref` が文字列の解析に頼らないよう欄を分けました。

## 5. 承認つきの autopilot と許さない操作

### 5.1. 付与のときの検査

`coordinator grant` は計画の項目ごとに、相手の project の `register update --autopilot approved --approval-ref` を呼びます。検査は統括の側（`grant`）と相手の側（`register update`）の両方で行います。相手の側の検査が正で、統括の側は無駄な起動を避けるための先回りです。検査の一覧・結果の区分・終了コードは [[specdojo:command-reference-register|CLIコマンドリファレンス（register）]] の「register update」の承認つきの autopilot と [[specdojo:command-reference-orchestrator|CLIコマンドリファレンス（オーケストレーター）]] の「coordinator grant」を参照してください。

検査の分担と、その理由は次のとおりです。

- 1 日の上限は統括の側だけが確かめます。相手の側は自分の project の event しか読めず、全体の数を数えられないためです。上限は設定 `coordinator.limits.daily_autopilot`（既定 10）で、`plan draft` が計画の項目数を、`grant` が管理する全 project でその日に付けた数を確かめます。
- project ごとの同時件数は検査しません。1 晩に流れる件数は夜間実行の並列数（`--parallel`）に任せます（PJR-M9H2 の 2026-12-13 の追記）。
- 参照の `<project>` は相手から見た統括の名前（`coordinated_by.project` の値）で書きます。別のリポジトリへ委ねるときに別名へ書き換えるのは、相手が自分の宣言だけで統括の登録簿を引けるようにするためです。
- 相手の CLI が `--approval-ref` を持たないときは、付与そのものを渡しません。古い CLI は承認の検査を持たないため、参照の無い `--autopilot approved` を `coordinator-orchestrator` の名で送り出す経路を作らないためです。
- 計画の表の `ref` と `repository` は統括から見た値です。相手の側は統括の `manages` を解決し、自分と同じ `(project_id, repository)` の値から期待する `ref` を作って表と照らします。同じ ID の別のリポジトリの project を取り違えないためです。

### 5.2. 許さない操作を止める場所

| 許さない操作             | 止める場所                                                                                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| close・reject・defer     | 登録簿のコマンドが、許す操作（「予約名 `coordinator-orchestrator` の扱い」の表）以外を拒否。統括の project の中でも拒否する                            |
| 承認の無い autopilot     | 相手の `register update`（「付与のときの検査」）                                                                                                       |
| 成果物と src の変更      | 統括の agent の設定（書き込みを `prj-0000` の `base_path` に限る）と、exec の `--by` で `coordinator-orchestrator` を拒否（claim・実行の主体にしない） |
| push・リリース           | 統括の agent の設定で `git push`・`guarded-push`・`git tag`・`npm publish` を拒否。`guarded-push` は対話型オーケストレーター専用のまま                 |
| 統括自身による計画の承認 | `plan approve` が `--by` に名簿の `human` を求め、統括の agent の設定で `plan approve`・`register close` を拒否                                        |

統括の agent の設定は `config scaffold --coordinator` が置きます（「統括の project を置く」）。原本は `templates/coordinator/` です。

- claude: `.specdojo/claude/settings.coordinator.json` で、`permissions.allow` の `Edit`・`Write` を統括の project の `base_path` と `tmp/` に限り、`permissions.deny` で `git push`・`guarded-push`・`git tag`・`npm publish`・`register close`・`coordinator plan approve`・`exec` を拒否します。
- codex: `base_path` を作業フォルダにして起動し、sandbox の書き込み範囲を絞ります。拒否は `<base_path>/.codex/rules/coordinator.rules`（`prefix_rule` の `forbidden`）で表します。最上位の `.codex/rules/` に置くと、同じリポジトリのほかの project のオーケストレーターまで close と `guarded-push` を拒まれるためです。rule は、Codex でこのフォルダを信頼したときだけ読み込まれます。

どちらの provider でも、`external_projects` と統括の `repos` に宣言したリポジトリは、`orchestrator launch` が編集を許す場所に足します。統括の project には、変更対象の `repos` を宣言しないでください。

`--by` は認証ではないため、agent が人の名前を名乗ることはコマンドだけでは止められません。名乗りを止めるのは統括の agent の設定（Bash の拒否の型）で、コマンドの検査は誤りと取り違えを止める役です。

### 5.3. 予約名 `coordinator-orchestrator` の扱い

許す操作は対象の project で分かれ、`src/shared/specdojo-members.ts` の `RESERVED_ACTOR_PERMISSIONS` で判定します。既存の予約名には全部の操作を許します。

| 対象の project     | `add` で許す種類                     | `update` で許す範囲                                                                 |
| ------------------ | ------------------------------------ | ----------------------------------------------------------------------------------- |
| 管理される project | todo・question・note                 | autopilot だけの更新（`--autopilot approved` と `--approval-ref`、`--autopilot -`） |
| 統括の project     | epic・decision・todo・question・note | 上に加えて、epic・decision・todo の更新（計画の表の書き換えなど）                   |

## 6. 統括の project の置き方と移し方

### 6.1. 統括の project を置く

管理する project と同じリポジトリに統括を置きます。全 project の設定と統括の宣言は `main` の 1 つの設定ファイルに書き、project の文書と登録簿は `main` に置かず、それぞれの統合ブランチに置きます。どちらの手順でも、続きは `npx specdojo orchestrator brief --project prj-0000` で分かります。用意の終わっていない project を数え、残りの準備を次の一手に出します。

#### 6.1.1. 最初の導入から統括を使う

`npx specdojo init` の直後、`main` に最初の commit をする前の手順です。リポジトリ本体で統括を動かし、管理する project は隣の `<repo>-<project-id>` に置きます。

1. すべての project の ID、変更対象のリポジトリの置き場と統合先を先に決めます。別の登録簿がすでに使っている ID は避けます。commit の `Refs` がどちらの項目を指すか分からなくなるためです。
2. 登録簿を公開するか、手元だけで進めるかを 1 回で決め、統括と管理する project を同じ答えで設定に足します。

   ```bash
   npx specdojo project add --project prj-0000 --name "統括" --sync
   npx specdojo project add --project prj-0001 --name "受発注の刷新" --sync \
     --repo order=../order --repo-branch order=develop
   npx specdojo project add --project prj-0002 --name "在庫管理の刷新" --sync
   ```

3. 統括の宣言・skill・権限設定・運用メモ・起動 script を置きます。

   ```bash
   npx specdojo config scaffold --coordinator --project prj-0000 \
     --manages prj-0001 --manages prj-0002 --provider claude
   ```

4. 利用者が、統括の文書を除いて `main` に最初の commit をします。`sync` を使うときは、続けてリモートを登録し、`main` を push します。

   ```bash
   git add . ":(exclude)docs/ja/projects/prj-0000"
   git commit -m "chore: initialize SpecDojo project"
   ```

5. 本体を統括の統合ブランチに切り替え、project ごとに用意します。

   ```bash
   git switch -c project/prj-0000/develop main
   npx specdojo project prepare --project prj-0000
   npx specdojo project prepare --project prj-0001
   npx specdojo project prepare --project prj-0002
   ```

6. 案内に従い、できた名簿などをそれぞれの統合ブランチに commit します。`sync` を使うときは、利用者の承認を得て統合ブランチを送り、project ごとに `register branch-push` を流します。
7. 最初の項目を起票し、`npx specdojo coordinator collect --project prj-0000` で、管理するすべての project を読めることを確かめます。
8. `npm run orch:coordinator:claude`（Codex は `npm run orch:coordinator:codex`）で統括を起動します。

#### 6.1.2. 運用中に統括を足す

1. `main` から切ったブランチで、統括の project を設定に足します。すでにあれば飛ばします。管理する project の設定が統合ブランチだけにあるときは、先に `main` へ取り込みます。

   ```bash
   npx specdojo project add --project prj-0000 --name "統括"
   ```

2. 統括の宣言・skill・権限設定・運用メモ・起動 script を置きます。先に `--dry-run` で、書くファイルと設定の差分を確かめます。

   ```bash
   npx specdojo config scaffold --coordinator --project prj-0000 \
     --manages prj-0001 --manages prj-0002 --provider claude --dry-run
   npx specdojo config scaffold --coordinator --project prj-0000 \
     --manages prj-0001 --manages prj-0002 --provider claude
   ```

3. 統括の `base_path` の外の変更を commit し、利用者が `main` へ取り込みます。`base_path` の中の運用メモなどは `main` に入れません。
4. `npx specdojo project prepare --project prj-0000` で統合ブランチ・作業ツリー・登録簿を用意します。今の project のフォルダは動かさず、統括は隣の `<repo>-prj-0000` に置かれます。本体で動かしたいときは `--no-worktree` を付け、案内に従って統合ブランチへ切り替えます。
5. 統括の作業ツリーで 2 の `config scaffold --coordinator` を流し直して運用メモなどを置き、名簿と一緒に統合ブランチに commit します。2 を流した場所に残った `docs/ja/projects/prj-0000/` は、中身を確かめて消します。
6. 管理する project の統合ブランチにも `main` を取り込みます。`npx specdojo coordinator collect --project prj-0000` で、管理するすべての project を読めることを確かめ、統括を起動します。

後から project を足すときは、`main` から切ったブランチで `project add` と、`--manages` にその project を渡した `config scaffold --coordinator` を流します。宣言だけが足され、置いてあるファイルは変わりません。書く内容と止まる条件は [[specdojo:command-reference-setup|CLIコマンドリファレンス（導入と設定）]] の「config scaffold」を参照してください。

### 6.2. 宣言の例

specdojo-specdojo では、`prj-0000` を統括の project とし、管理される側に `coordinated_by` を書いています（PJR-T9N4）。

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

prj-0002 のリポジトリには、統括を指す別名と `coordinated_by` を足します。`config scaffold --coordinator` は別のリポジトリの設定を書き換えないため、別のリポジトリの project を `--manages` に渡す前に、この宣言を相手に足しておきます。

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

相手の側は承認の参照を、この宣言から統括の登録簿の refs を引いて確かめます。

### 6.3. 新しいリポジトリへ移す

1. 統括の routine を止め、開いている計画を `decided` か `rejected` にします。
2. [[specdojo:project-move-guide|プロジェクト移行ガイド]] の手順で `prj-0000` を新しいリポジトリ（例: `../specdojo-coordinator`）へ移します。project の ID は変えません。
3. 新しいリポジトリの設定の `external_projects` に、`manages` に挙げたすべての project の別名を宣言します。どれかが欠けると、`coordinator collect` は `manages` の値を解決できず、何も読まずに設定の誤りで止まります。
   - `prj-0001` は、移すと別のリポジトリの project になるため、新しく宣言します（例: `prj-0001` → `../specdojo-specdojo`）。
   - `prj-0002` は、specdojo-specdojo の設定にある宣言を写し、`path` を新しいリポジトリから見た場所に合わせます（例: `prj-0002` → `../specdojo-prj-0002`）。
   - 別名を移す前の `manages` の値と同じ名前にすれば、`manages` と collect の `ref` は変わりません。
4. specdojo-specdojo の `projects` から `prj-0000` を外し、新しいリポジトリを指す別名を `external_projects` に足します。別名の名前は移す前の `coordinated_by.project` の値（`prj-0000`）にします。`coordinated_by` は書き換えずに済み、移す前に付けた `approval_ref`（`prj-0000:PJR-XXXX`）も同じ宣言から引けます。違う名前にすると、古い参照は統括を指さなくなり、相手の側の検査が拒否します。`projects` に `prj-0000` を残したままでは同じ名前の別名を置けません。prj-0002 の側は別名の `path` だけを書き換えます。
5. `coordinator collect --format json` の結果を移す前と比べ、`ref` と項目がそろうことを確かめます。

統括の記録は `prj-0000` の中だけにあり、各 project の側には起票と autopilot の event だけが残ります。

### 6.4. 移せることを確かめる結合テストの観点

| 観点               | 確かめること                                                                                                   |
| ------------------ | -------------------------------------------------------------------------------------------------------------- |
| 同じ形で読む       | リポジトリ A の `prj-0000` が同じリポジトリの `prj-0001` と別のリポジトリ B の `prj-0002` を読み、同じ列で出す |
| 同じ ID の取り違え | リポジトリ B にも `prj-0001` があるとき、`manages` の値で 2 つを分けて読み、付与が宣言した方にだけ届く         |
| 移した後の読み取り | `prj-0000` をリポジトリ C へ移し宣言を書き換えた後、`collect` の `ref` の集合が移す前と同じ                    |
| 移した後の付与     | 移した後の計画で付与ができ、移す前に付けた項目の `approval_ref` も相手の側の検査で読める                       |
| 宣言の誤り         | `coordinated_by` の無い project、2 つの値が同じ鍵になる `manages` は拒否する                                   |
| 上限と承認         | 1 日の上限を超える項目、承認の無い計画、期限切れ、要約値の不一致、人でない close の計画を拒否する              |

テストは一時ディレクトリに 3 つの Git リポジトリを作り、`register add` の別のリポジトリへの委譲のテストと同じく、相手の CLI として `dist/specdojo.js` を起動します（`tests/src/coordinator/move.integration.test.ts`、PJR-555V）。2 つのリポジトリで済む確かめは、collect（PJR-QYGZ）・計画（PJR-QP49）・付与（PJR-4H83）の結合テストに任せます。

### 6.5. 管理する project の文書をまとめて見る

統括の作業ツリーで文書サイトの `dev` を流すと、統括の文書に加えて、`coordinator.manages` のすべての project の文書と、それぞれの `repos` のプロダクト文書を 1 つの画面に表示します。

```bash
npm install --save-dev @specdojo/docs-site
npx specdojo config scaffold --coordinator --project prj-0000 --provider claude
npm run docs:dev
```

2 行目は、package を入れた後に `docs:dev` の script を足すためのものです。`docs:dev` がすでにあれば変えません。その script が `specdojo-docs-site dev .` を呼んでいれば、そのまま使えます。

- 上のメニューの「プロジェクト」と「プロダクト」から行き来します。同じ ID の project や同じ名前のプロダクトが別のリポジトリにあるときは、分けて表示し、見出しに別名などを添えます。同じリポジトリのプロダクトを複数の project が使うときは、1 つだけ表示します。
- 編集・追加・削除は、起動し直さずに表示へ反映されます。サイドバーと `[[id]]` のリンクは、画面をリロードすると最新になります。`manages` や `repos` などの設定を変えたときは、開発サーバを起動し直します（端末で `r` を押します）。
- `[[id]]` は、書いた文書の project から見て解決し、表示している文書なら画面の中のページへつなぎます。行き先を 1 つに決められない ID はリンクにせず、端末に示します。
- 管理する側には何も書き込みません。実行の記録、`trash/`、`.` で始まるファイル、認証情報のファイル、シンボリックリンクは写しません。写すのは Markdown・YAML・画像だけです。
- YAML の成果物は、管理する側に `generated/` の表示用のページがあるときだけ表示されます。無ければ、管理する側で `npx specdojo build` を流します。

文書は次の場所から読みます。

| project の場所 | 読む場所                                                                                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 同じリポジトリ | 統合ブランチ（既定は `project/<project-id>/develop`）を取り出してある作業ツリー。`integration_branch` の宣言が無く、その作業ツリーも無ければ、今の作業ツリー |
| 別のリポジトリ | 統合ブランチを取り出してある作業ツリー。無ければ `external_projects` の `path` の場所                                                                        |

見つからない project は、その project だけを除き、理由を端末に示します。Dev Container の中で流すときは、管理するリポジトリと作業ツリー、`repos` のリポジトリが、コンテナの中からも宣言どおりの相対の位置に見えている必要があります。リポジトリ 1 つだけを開いた Dev Container では、隣のフォルダは見えません。親のフォルダごとマウントしてください。

公開用の `build` には、管理する project の文書・名前・パスを載せません。統括の文書の本文に自分で書いた名前やリンクは、そのまま載ります。`dev` でも統括の文書だけを見たいときは、`npm run docs:dev -- --without-managed-projects` を使います。環境変数 `SPECDOJO_DOCS_SCOPE` が `projects` のときは、`dev` でも管理する project を表示せず、その理由を端末に示します。文書サイトは文書の中の HTML や script を止めないため、信頼できる project だけを管理に加えてください。

## 7. 実行のされ方と各 project の設定

| 働き     | 起動                                                                                                           |
| -------- | -------------------------------------------------------------------------------------------------------------- |
| 計画の案 | `prj-0000` の routine（例: 毎朝 7 時）が統括の agent を非対話で起こし、`collect` → `plan draft` まで行う       |
| 承認     | 利用者が計画の decision を読み、`plan approve` を実行する                                                      |
| 付与     | `prj-0000` の routine（例: 毎時）が `decided` で期限内の計画に `grant` を実行する。agent は要らない            |
| 実行     | 各 project の `rtn-night-approved-register`。急ぐ項目は各 project のオーケストレーターが `exec run --register` |
| 結果     | 次の朝の `collect` が close・`waiting`・夜間実行の派生の issue を読み、計画の案に入れる                        |

各 project の側で有効にしておく設定は次のとおりです。

- `coordinated_by` の宣言（承認の参照の検査）。
- 夜間の routine `rtn-night-approved-register` の `enabled: true` と、外部の cron。prj-0001 は今止めているため、有効にするかを利用者が決めます。
- 統括を指す `external_projects` の別名（別のリポジトリの場合）と、相手の CLI の版が `--approval-ref` を持つこと。
- `sync` を有効にした project では、統括が refs から読めるよう register のブランチが push されていること。

## 8. 費用と起票の連鎖の上限の案

決まっている上限は次のとおりです。

- 計画の案は 1 日 1 回とします（PJR-M9H2）。付与は agent を起こしません。
- 統括を通した実行の件数は、付与の 1 日の上限（「付与のときの検査」）に収まります。各 run の費用は exec-defaults の provider の設定に従います。

_UNDECIDED_: 次の 2 つは案で、決まっていません。PJR-M9H2 は、値を統括の epic（PJR-FRTY）の中で決めるとしています。`coordinator.limits` にこの 2 つのキーは無く、書くと設定の読み込みが誤りになります。

| 上限             | 案                                                                                                                                            |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 統括の起票       | 1 日 10 件（todo・question・note の合計）                                                                                                     |
| 起票の連鎖の深さ | 統括の項目を根とする `derived_from` の連鎖は 2 段まで（統括 → 各 project の todo → 夜間実行の派生の issue）。それより深い起票は統括に許さない |

## 9. register の変化の通知

### 9.1. 構成

統括と各 project のオーケストレーターは、セッションの始めと作業の区切りに `doctor` や `coordinator collect` で register を読みに行きます。それだけでは長いセッションの途中の変化に気づけないため、検知と伝え方を分けた通知の層を置いています（PJR-S7N9）。

```mermaid
flowchart LR
  R["register の refs<br/>統合ブランチ・sync のブランチ"] --> W["検知<br/>register changes の部品"]
  W --> Q["まとめ<br/>件数だけを持つ"]
  Q --> P["伝え方<br/>orchestrator attach の PTY"]
  P --> T["TUI<br/>claude・codex・opencode"]
  T --> C["読み取り<br/>specdojo register changes"]
  C --> R
```

| 層       | 担い手                                                   | 中身                                                                         | LLM ごとの差 |
| -------- | -------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------ |
| 検知     | `specdojo` の監視の部品（`register changes` と同じ部品） | Git の ref を読み、カーソルより後の変化を数える                              | なし         |
| 伝え方   | `orchestrator attach` の PTY のラッパー                  | 待ち受けを見分け、決まった文面を 1 回注入する                                | ここに集める |
| 読み取り | TUI の中のオーケストレーター                             | 通知を受けて `register changes` で中身を読み、承認済みの範囲で次の手を決める | なし         |

統括（`prj-0000`）と各 project のオーケストレーターは同じコマンドを使います。違いは監視の範囲と、通知する変化の既定です。統括では管理する全 project を見て、すべての変化を通知します。通常の project では自分の project だけを見て、依頼（ほかの project とほかの人からの起票）だけを通知します。自分の記帳のたびに通知が入るのを避けるためです。

### 9.2. コマンドの形

オプションと終了コードは [[specdojo:command-reference-orchestrator|CLIコマンドリファレンス（オーケストレーター）]] の「orchestrator」の `orchestrator attach` と [[specdojo:command-reference-register|CLIコマンドリファレンス（register）]] の「register changes」の `register changes` を参照してください。コマンドの分け方は次のとおりです。

- 既存の `watch`（ファイルの変化でビルド）と `orchestrator watch-scan`・`watch-pause`・`watch-resume`・`watch-status`（止まりの見張り）とは別の働きのため、`watch` の名前は使いません。
- `orchestrator attach` は、TUI の起動の組み立て（`buildOrchestratorLaunch`）を `orchestrator launch` と共通にし、起動だけを PTY へ替えます。`launch` は、ラッパーを使わない起動の入口として残します。
- 監視は、`attach` が起動する別のプロセス（`src/orchestrator/attach-watch-process.ts`）で、`register changes` と同じ部品（`src/register/changes.ts`）を `--interval` ごとに呼びます。確認は同期の処理のため、何秒かかっても文字と画面の中継を止めないようにします。前の確認が終わるまで次の確認は始めません。TUI が終わったら、確認の途中でもこのプロセスを終わらせます。起動できないときと途中で終わったときは、監視の失敗として扱います。
- `register changes` は、通知を受けたオーケストレーターが中身を読むコマンドと、監視の振る舞いを手で確かめる入口を兼ねます。

### 9.3. 検知

変化とみなすもの・読む ref・カーソルの置き場・自分の変化の除き方は [[specdojo:command-reference-register|CLIコマンドリファレンス（register）]] の `register changes` の説明を参照してください。設計で決めたことは次のとおりです。

- 間隔ごとに各 ref の commit だけを読み、カーソルと同じなら何もしません。違うときは、カーソルの commit から変わった個票と event だけを読み比べます。カーソルの commit が無いときと履歴がつながらないときは全部を読みます。短い間隔で確かめ続けても重くしないためです。
- 監視の部品と `register changes` は `git fetch` をしません。ほかの人の起票はリモートにしか無いことがあるため、`attach` が登録簿の専用ブランチだけを `--fetch-interval` ごとに取ります（`src/orchestrator/attach-fetch.ts`）。
- 取り込みは、オブジェクトの取得と ref の更新の 2 つに分けます。記帳も同じリモート追跡の ref を更新するため、ネットワークを待つ取得では ref を変えず、ref は記帳と同じロックの中で短く進めます。長い通信が記帳を待たせず、記帳の fetch の途中で ref が動くこともありません。
- 依頼は、ローカルとリモートの差分ではなく、受信箱と、個票を足した commit の作成者のメールで見分けます（`src/register/requests.ts`）。同じ Git を共有する project からの起票は、両方に同時に入って差分が出ないためです。メールは比べるためだけに読み、どこにも残しません。
- カーソルは Git の共通ディレクトリに置きます。worktree をまたいで 1 つにでき、commit されず、保護された `.specdojo/` を書かずに済むためです。
- 通知する最初の変化を見つけてからまとめる時間（`--coalesce`）だけ待ち、その間の変化を 1 回の通知にまとめます。注入できるまで待つ間に増えた変化も同じ通知の件数に足します。
- カーソルを進めるのは `register changes` だけです。ラッパーは通知した変化を自分の中だけに覚え、同じ変化を 2 回通知しません。読まれないまま次の変化が来たら、件数を足して通知し直します。

版の更新も監視の子で `--interval` ごとに確認します（PJR-30PQ）。attach 自身が読み込まれたパッケージの同じパスにある `package.json` とビルド時刻を前回の検知時（初回は起動時）と比べます。作業ツリーの `node_modules` や `PATH` にある別の install は探しません。開発用の TypeScript 起動では自身のソースの更新を確認します。同じ版番号の `dist` の作り直しも検出します。更新時は子から新しい監視ファイルの場所を返し、親が旧監視を止めて新しい監視を起動します。カーソルファイルには触れず、親の通知済みの記録も残します。検知した指紋を次の比較の基準にし、子を差し替える前も同じビルドの更新を重ねて返しません。更新の途中でファイルが欠けているときは次回まで待ちます。

更新の通知は `[specdojo]` で始まる 1 行で、前後の版と「本文（agent の指示）は会話を始め直すまで古いまま」を待ち受けに 1 回だけ伝えます。親も指紋で重複を除き、未送信の更新が続く場合は最初の版から最新の版までの 1 件にまとめます。agent の再起動は既定では行いません。`--restart-on-update` のときは、Claude・OpenCode の待ち受けを続けて 2 回確認してから `--continue` で再起動し、その後の待ち受けで通知します。画面の見分けと入力の静けさの条件は通常の通知と共通です。利用上限の間は更新の通知と agent 再起動も待ちます。

### 9.4. 通知の文面

注入するのは次の決まった文面だけです。値は件数と、設定から取るラベル（project ID か `external_projects` の別名）と、確かめるコマンドだけで、項目の題・本文・`--reason`・主体は入れません。他の agent や別のリポジトリが書いた文字列がそのままプロンプトになるのを防ぐためです。

```text
[specdojo] register に変化 3 件（新規 1・遷移 1・受信箱 1、prj-0001 2・prj-0002 1）。読み取りだけ: specdojo register changes --project prj-0000
[specdojo] register に依頼 2 件（受信箱 1・ほかの人の起票 1、prj-0001 2）。読み取りだけ: specdojo register changes --project prj-0001 --only requests
```

1 行目が `--notify all`、2 行目が `--notify requests` の文面です。

- 1 行で、改行を含めません。注入は bracketed paste（`ESC [200~` と `ESC [201~` で囲む）で書いてから Enter を送り、TUI がキーの割り当てとして解釈しないようにします。
- 先頭の `[specdojo]` は、利用者の入力と見分けるための目印です。統括の本文（`templates/coordinator/skills/coordinator-orchestrator/SKILL.md`）と各 project のオーケストレーターの運用メモに、目印のある行は読み取りのきっかけとして扱うと書きます。

### 9.5. 待ち受けの見分け方

注入は次の 3 つがそろったときだけ行い、どれかが欠けたら待ちます。注入の直前にもう一度確かめます。

| 条件           | 見分け方                                                                                                                                                                                                      | LLM ごとの差 |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 入力中でない   | ラッパーが標準入力のバイトを見て、最後のキー入力から 5 秒たっている。Enter で送った後に入力欄へ文字を打っていない（打った文字の数を Enter で 0 に戻して数える。端末が自動で返す応答は、打った文字に数えない） | なし         |
| 出力が静か     | TUI の出力が 2 秒止まっている（考えている途中・コマンドの実行中でない）                                                                                                                                       | なし         |
| 画面が待ち受け | 画面の末尾（制御文字を除いた出力の最後の数行）が、プロバイダーの「入力欄が空の待ち受け」の型に当たり、「承認の確認」「処理中」の型に当たらない                                                                | ここに集める |

プロバイダーごとの型は、検知器の表（`src/orchestrator/attach-idle.ts`）に、確かめた版とともに 1 つずつ置きます。

| プロバイダー（版）                                    | 処理中             | 承認の確認（どれか）                                                    | 待ち受け                                                                                                                                          |
| ----------------------------------------------------- | ------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| claude（2.1.341、`--agent` つきの待ち受けは 2.1.348） | `esc to interrupt` | `Do you want to`、番号つきの選択肢、`enter to confirm`・`esc to cancel` | 罫線（上の罫線の右端に agent や会話の名前が付いてもよい）に挟まれた `❯` の入力欄と、`shift+tab to cycle` か最下行の `↓ to manage`（後者は仮の型） |
| codex（0.177.4）                                      | `esc to interrupt` | `Would you like to …`、番号つきの選択肢、確定と中止の案内（仮の型）     | 罫線に挟まれた `›` の入力欄と `? for shortcuts`                                                                                                   |
| opencode（1.19.6）                                    | `esc interrupt`    | `Permission required`、`Allow once`・`Allow always`・`Reject`（仮の型） | `┃` の枠の入力欄と下辺、その次の `tab agents` の行                                                                                                |

claude は、裏で shell や agent が動いていると、最下行の `shift+tab to cycle` が `↓ to manage` に替わります。このときも、入力欄が待ち受けなら通知を入れます（2026-12-26、indie の方針、PJR-A7JR）。待つのは、応答の処理中・承認の確認中・入力の書きかけがある間だけです。

- この型は、報告された最下行に合わせた仮の型です。画面の録りは無く、報告された画面の claude の版も分かりません。
- 処理中の最下行に `esc to interrupt` が残るかを確かめていないため、最下行が `↓ to manage` のときは、`✻ Pontificating… (3s)` のような行も処理中とみなします。
- 会話の本文に出た同じ文字列と取り違えないよう、`↓ to manage` は画面の最後の行だけを見ます。
- `--restart-on-update` の再起動は、裏の処理も止めてしまうため、`↓ to manage` が消えるまで待ちます。その間も register の通知は入れます。

codex と opencode の承認の確認は録りが無く、公開のソースの表示に合わせた仮の型です。opencode は応答が終わった後の画面も録れていません。どちらも実機では未確認で、PJR-DKMN で確かめます。それまで、この 2 つで承認の確認の途中に通知が入らないことは保証できません。避けたいときは `--no-notify` で起動します。

型の決まっていないプロバイダー（`antigravity`・`copilot` と、型の当たらない新しい版）では、`attach` は TUI を PTY で包んで起動しますが注入はせず、起動のときに stderr へ「通知はこのプロバイダーに未対応」と 1 行出します。間違った見分けで承認の確認に文字を流すより、通知しない方を選びます。

画面は、カーソルの移動と消去を追って組み立て直した行の末尾で見分けます。この最小の模型で見分けられない画面が見つかったら、端末の画面を組み立て直す部品（`@xterm/headless` など）を依存に足す案を利用者に諮ります。

#### 9.5.1. 注入を待つ理由の記録

attach の誤りは端末の標準エラーにしか出ず、注入を待っている理由はどこにも出ません。通知が届かないまま続いても、TUI の中のオーケストレーターからは気づけません（PJR-CYD9）。そこで attach は、監視の状態と注入を待つ理由を、既読のカーソルと同じ Git の共通ディレクトリの `specdojo/orchestrator-attach/<project-id>.json` に書きます（`src/orchestrator/attach-status.ts`）。項目と読み方は [[specdojo:command-reference-orchestrator|CLIコマンドリファレンス（オーケストレーター）]] の `orchestrator attach` の説明を参照してください。設計で決めたことは次のとおりです。

- 書くのは監視の確認の終わり、理由が変わったとき、注入したときと、30 秒ごとです。`updated_at` が古ければ attach が止まっていると分かります。attach が終わったらファイルを消します。
- 画面の末尾は、理由が画面の見分け（`output`・`busy`・`confirm`・`unknown`）のときだけ残します。型が新しい版の画面と合わないことを、端末を見ずに確かめるためです。入力中の理由では利用者の下書きが映るため残しません。
- 見分けられない状態（`unknown`）が長く続いても、attach から利用者へは知らせません。TUI の動作中に stderr へ書くと画面が崩れ、見分けられない画面へ注入するのは危険なためです。`waiting.reason` と `reason_since` を読んで気づきます。
- ファイルは commit されず、権限は持ち主だけが読める `0600` です。書けなくても注入は止めず、案内を stderr へ 1 回だけ出します。

### 9.6. PTY

`node-pty` はネイティブのモジュールのため `package.json` の `optionalDependencies` に置き、入らない環境でも `specdojo` のインストールと他のコマンドを壊さないようにしています。シグナルと終了コードの扱い、`orchestrator launch` と同じ起動へ切り替える条件は、[[specdojo:command-reference-orchestrator|CLIコマンドリファレンス（オーケストレーター）]] の `orchestrator attach` の説明を参照してください。

- 端末の大きさは `SIGWINCH` と標準出力の `resize` の両方で受けます。Windows では `SIGWINCH` が限られた場面でしか届かないためです。
- 標準入力は raw モードで PTY へそのまま渡し、PTY の出力もそのまま標準出力へ書きます。ラッパーが書き足すのは注入の 1 行だけです。Ctrl+C などのキーも TUI にそのまま届きます。

環境ごとの前提は次のとおりです。`specdojo doctor` は `node-pty` を読めるかを確かめ、読めないときは警告と直し方を出します（終了コードは変えません）。

- `node-pty` 1.2.0-beta.19 は、Windows・macOS・Linux の x64・arm64 向けの組み立て済みのバイナリを同梱し、ビルドは要りません。
- それ以外の環境（Alpine など）では、ビルドの道具が要ります。無ければ `attach` は通知なしで TUI を起動します。
- Linux（WSL・devcontainer を含む）で読めないときは、ビルドの道具（Debian 系は `sudo apt install build-essential python3`）を入れ、`specdojo` を入れた場所で `npm rebuild node-pty` を実行します。`node-pty` 自体が入っていなければ、`specdojo` を入れ直します。

### 9.7. 安全

- 通知は読み取りのきっかけに限ります。受けたオーケストレーターが行ってよいのは `register changes`・`coordinator collect`・`doctor` などの読み取りで、実行の指示は今までどおり承認済みの計画の範囲だけです。一括承認の模型と許す操作（PJR-M9H2、「承認つきの autopilot と許さない操作」）は変えません。
- ラッパーは注入の文面を組み立てるだけで、register の文字列を TUI へ流しません。agent の設定（`templates/coordinator/` の許可と拒否）も変えません。
- ラッパーの外で起動したときのために、始めるときと作業の区切りの `doctor`（受信箱の確認）と `coordinator collect` を残します。ラッパーの中でも区切りの確認はやめません。

### 9.8. 実装の分け方の案

監視の部品と `register changes`（PJR-R9MT）、`orchestrator attach` の claude（PJR-481X）、codex・opencode の見分け（PJR-JXH1）は実装済みです。残る作業は次の 1 つです。

| 順  | 項目     | 残っていること                                                                                                                                                                                      |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4   | PJR-DKMN | 通知を実地で通して確かめる。claude 2.1.341 では、待ち受けに届き、入力中・処理中・確認の画面の間に入らないことを確かめた。残りは codex・opencode、tmux の中での起動、`node-pty` が無いときの切り替え |

### 9.9. 利用上限のリセットの後の再開

合図の文面・入れない条件・オプションは [[specdojo:command-reference-orchestrator|CLIコマンドリファレンス（オーケストレーター）]] の `orchestrator attach` の説明を参照してください。実装は `src/orchestrator/attach-limit.ts` です。設計で決めたことは次のとおりです。

- 上限の表示は文言だけでなく置かれた場所で見分けます。会話の欄では入力欄のすぐ上にある `⎿` の行だけ、入力欄の下では標準の自動継続の行だけを読みます。`⎿` の行でも、ツールの呼び出しのすぐ下はツールの出力とみなします。
- `⎿` の付き方は実機の録りで確かめていません。違っていれば検出されず、合図を入れない側に倒れます。後で型を直せるよう、上限らしい文言があるのに読めなかった画面を状態のファイルに残します（`src/orchestrator/attach-limit-record.ts`）。
- 合図を入れなかった理由は、理由ごとに残します。最後の 1 件だけにすると、利用者が入力した時点で、それまで止まっていた原因が消えるためです。記録は合図の時期や回数に影響しません。
- 時刻の読み取りは `src/exec/limit.ts` を exec と共通で使います。
- リセットの後に同じ時刻の表示が描き直されても、12 時間は前の上限の残りとみなします。翌日の同じ時刻と読まないためです。`--resume` した会話に残る古い表示も数えません。
- PC がスリープから戻ったときは、戻った時刻から余裕の時間を数え直し、標準の自動継続が先に動けるようにします。
- codex と opencode は、TUI での上限の表示を確かめていないため対象にしません。

## 10. 子の todo の分け方の案

統括を作る epic PJR-FRTY の子のうち、残る作業は次の 1 つです。ほかの子は実装済みです。specdojo-specdojo への `prj-0000` の配置（PJR-T9N4）は、設定・epic・`sch-milestones.yaml`・計画と付与の routine を置き終えています。routine は `enabled: false` で、有効にするかは次の確かめで決めます。

| 順  | 項目     | 残っていること                                                                                                                                           | 依存 |
| --- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 9   | PJR-C3GF | 1 日分を通して確かめる。計画 → 承認 → 付与 → prj-0001 の夜間実行 → close までを実地で通し、夜間の routine と統括の 2 つの routine を有効にするかを決める | なし |
