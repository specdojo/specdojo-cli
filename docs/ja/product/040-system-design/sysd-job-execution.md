---
specdojo:
  id: sysd-job-execution
  type: architecture
  status: ready
  rulebook: specdojo:sysd-rulebook
  part_of:
    - sysd-index
---

# Job実行設計

週報作成や更新文書の翻訳など、同じ作業定義から実行単位を繰り返し生成するためのJob実行モデルを定義する。

本設計は`job-*.yaml`、`exec run --job`、routineの`action.kind: job`として実装されている。exec を伴う routine の action は Job 参照（`kind: job`）へ統一し、register sweep、Schedule auto、利用制限後の再開、exec cycle も command Job として扱う。実行ロックを待てない見張りなどは、`kind: specdojo` でコマンドを直接呼ぶ（「止まった実行の見張り」を参照）。job runは既存exec基盤を使い、実行場所は「目的と適用範囲」の規則で決める。決定論的コマンドはrunnerが直接実行し、判断が必要な処理だけをagentへ委譲する。

## 1. 目的と適用範囲

Scheduleは成果物を完成へ導く有限の依存グラフ、registerは課題・判断・計画外対応の台帳である。これらに対しJobは、入力を変えながら何度でも起動できる作業定義を扱う。

| 実行対象      | 主な用途                             | 単位の寿命                     | 状態の正本 |
| ------------- | ------------------------------------ | ------------------------------ | ---------- |
| Schedule task | 計画済み成果物の作成・レビュー・確定 | プロジェクト計画内で有限       | exec event |
| Register item | 課題・判断・計画外の単発対応         | 起票からcloseまで              | register   |
| Job           | 週次・月次・変更追随などの反復作業   | Job定義は継続し、Runは毎回有限 | job run    |
| Routine       | 時刻条件による起動                   | 定義が有効な間                 | 発火状態   |

Jobは新しいagent実行エンジンを持たない。`edit` / `review` Jobとcommand後の任意のanalysisは既存の`exec`実行基盤を共用し、`command` Jobのコマンドは同じrunnerが直接実行する。`task.review` を宣言した Job は、起動元（routine・手動の `exec run --job`）によらず `exec/<project-id>-<run-id>` の worktree で実行し、出力を commit・review してから統合する。宣言のない Job は、routine action の `commit: true`（互換）または `exec run --job --worktree` で起動された場合だけ同じ流れになり、それ以外は従来どおり in-place で実行する。

次はJobの対象外とする。

- 成果物間の依存関係やクリティカルパスを持つ有限計画。Scheduleで扱う。
- 課題、リスク、判断、計画外対応の台帳管理。registerで扱う。
- 起動時刻そのものの管理。routineまたは外部CIが扱う。
- Job内での常駐監視。CLIは1回のRunを処理して終了する。
- 決定論的な個々の処理の実装。scriptまたはCLIで扱い、Jobは`task.command`または`task.steps`から入口を呼ぶ。

### 1.1. 責務境界

Jobは「runnerが直接実行するコマンド」と「agentへ委譲する判断」を分離する。`task.description`へ決定論的な手順を自然言語で書くと、agentが手順を解釈し、実行の有無や引数の正しさがagent依存になる。個々の処理はscriptまたはCLIへ実装し、`task.command`で1つの入口、`task.steps`で複数の入口を順に呼ぶ。結果の判断が必要な場合だけ`task.analysis`を指定する。判定可能な規約は`job-definition-standard`をSSOTとする。

| 関心事                    | 担当                                         |
| ------------------------- | -------------------------------------------- |
| 起動時刻・実行枠          | routine / 外部スケジューラ                   |
| runnerが実行する入口      | Job Definition `task.command` / `task.steps` |
| Run生成前の対象有無判定   | Job Definition `task.precondition`           |
| agentへ委譲する判断の定義 | Job Definition `task.analysis`               |
| 決定論的な手順と繰り返し  | script / CLI                                 |
| コマンド実行・evidence    | exec runner                                  |
| agent実行・result・commit | exec実行基盤                                 |

## 2. 概念モデル

Job Definitionとjob runを分離する。

```mermaid
flowchart LR
    R["routine\n時刻トリガー"] --> M["Job materialize\n入力解決・Run生成"]
    C["CI / event\n変更トリガー"] --> M
    H["人による手動起動"] --> M
    J["job-*.yaml\nJob Definition"] --> M
    M --> P{"precondition\nskip?"}
    P -->|"no"| U["job run\n一意な実行単位"]
    P -->|"yes"| K["起動元へ skipped\nRun は保存しない"]
    U --> E["exec runner\ncommand / evidence"]
    E --> A["optional analysis\nagent / result"]
    E --> S["Run結果・checkpoint"]
    A --> S
```

### 2.1. Job Definition

Job Definitionは「毎回何をするか」を表す再利用可能なテンプレートである。少なくとも次を持つ。

| 項目                   | 内容                                                  |
| ---------------------- | ----------------------------------------------------- |
| `id`                   | `job-<slug>`形式の安定したJob ID                      |
| `name` / `description` | 作業の識別名と目的                                    |
| `task`                 | runnerコマンド、任意の事前判定、またはagentへ渡す指示 |
| `inputs`               | 必須入力、型、既定値、`enum`・整数範囲                |
| `run.idempotency_key`  | 同じ論理実行を重複生成しないキー                      |
| `checkpoint`           | 前回成功時点を次回入力へ渡す規則。必要なJobだけが持つ |

Job Definitionはプロジェクトの`jobs_path`配下へ`job-<slug>.yaml`として配置し、ファイル名と`id`を一致させる。

### 2.2. job run

job runは、Job Definitionへ具体的な入力を束縛して生成した1回限りの実行単位である。Run生成時にテンプレートを解決し、その後にJob Definitionが変更されても実行内容を再現できるスナップショットを保持する。

Runには少なくとも次を記録する。

- `run_id`、`job_id`、`idempotency_key`
- 起動元、`scheduled_at`、生成時刻
- 解決済み入力と解決済みtask
- `running` / `succeeded` / `partial` / `failed` / `noop`の状態
- attempt、plan/result/evidence参照、コマンド終了コード、対象commit
- 実行前checkpointと、成功時に確定する次checkpoint

Run と review の記録（`execution/runs/job/`）は作業ツリーに保存し、Git に入れない。review 付き Run も成果物だけを commit し、統合後に呼び出し元へ実行記録を写してから worktree を撤去する。読み返し・idempotency・checkpoint はこの clone の記録を使う。clone 間の同じ routine の二重実行は lease で防ぐ。見張りの記録も手元に残し、報告だけを日次公開する。公開経路は [[specdojo:command-reference-exec|CLIコマンドリファレンス（exec）]] の `routine` に従う。

同じ`idempotency_key`のRunが既に存在する場合は、新しいRunを作らない。失敗したRunの再実行は同じ`run_id`のattemptを増やし、論理上別の週報や翻訳処理として数えない。

## 3. 定義形式

次のYAMLを`jobs_path`配下へ配置し、CLIから検証・実行する。

```yaml
id: job-weekly-report
name: 週報作成
description: 対象週の実績を収集して週報を作成する。

inputs:
  period:
    type: string
    required: true

task:
  mode: edit
  owner: PM
  agent:
    executor: claude-expert-executor
    reporter: claude-reporter
  description: |
    対象期間の完了事項、進行中事項、課題、翌週予定を根拠とともにまとめる。
  targets:
    - pr-progress-report

run:
  idempotency_key: "{{job_id}}:{{inputs.period}}"
```

`task`の実行要件はSchedule taskと同じ語彙を再利用する。`mode`、`owner`、`capabilities`、`proficiency`をJob固有の別概念として増やさず、plan生成後は同じmember選択処理へ渡す。

`task.agent`はJobが委譲するagentを`.specdojo/agent-members.yaml`のnicknameで直接指名する。`capabilities`による間接指定は、要求を満たすmemberが複数あると選択が実行時の優先度に依存し、Jobの定義から委譲先を読み取れない。さらにroster全体がstage_roleを持つpipeline memberである場合、stage_roleなしのmemberだけを対象とする自動選択では候補が0件になる。`reporter`を併記したRunはexecutor→reporterの2段で実行し、resultはreporterが書く。`reporter`を省略した場合は単一agent実行となり、そのagentがresultまで記入する。`exec run --by`は単一agent実行としての差し替え、`--executor-by` / `--reporter-by`は段ごとの差し替えとして、いずれも指名より優先する。

Run の出力を統合前に review するかは Job の出力の性質で決まるため、Job Definition の `task.review` で宣言する。`task.review` は mode によらず書け、空の mapping は宣言だけを表す。review agent は `task.review.agent.executor` / `task.review.agent.reporter` に nickname で指名し、書式と未知キーの扱いは `task.agent` と揃える。review タスクは能力要件を持たないため、指名がないと優先度の高い汎用 review executor と reporter が自動選択され、Job が求める review 品質にならない場合がある。review agent の解決順は次のとおりとする。

1. `exec run` の `--review-by`（executor）/ `--reporter-by`（reporter）
2. Job の `task.review.agent.executor` / `task.review.agent.reporter`
3. 自動選択（executor は review mode の候補、reporter は reporter 候補の先頭）

`--reporter-by` は job run の reporter と review の reporter の両方を差し替える。routine は CLI の指定を渡さないため、routine 起動では 2 または 3 で解決する。

```yaml
task:
  mode: command
  command: tools/grade/run-per-document.sh --run-id {{job_run_id}}
  review:
    agent:
      executor: claude-expert-review-executor
      reporter: claude-reporter
```

決定論的な処理は`task.mode: command`とし、次の規則で実行する。

- 入口: 入力を展開する`task.command`または`task.steps`の一方を必須にする。runnerはmaterialize済みコマンドをPOSIX環境では`/bin/sh -eu`で直接実行する。
- 事前判定: 対象選択を伴う処理では任意の`task.precondition`をRun保存前に実行し、空出力または指定終了コードならjob runと付随成果物を作らずskipする。
- 記録: コマンド、終了コード、標準出力、標準エラーをevidenceへ記録する。stdout / stderr はredact・上限付きログへの参照と、同じ内容をevidence本体へ保持する。
- 結果: 終了コード0は`succeeded`、`task.partial_exit_code`に明示した非0は`partial`、それ以外の非0は`failed`とする。`partial`は完了分と失敗分が混在し、reviewで統合可否を判断できる場合だけ使う。
- 解釈: 必要な場合だけ`task.analysis.agent`と`task.analysis.description`を指定し、`succeeded`または`partial`のevidence本体をreporterへ渡す。reporterは作業ツリーや参照先ログを追加で読まない。analysisの失敗はRun全体を`failed`にし、analysisを省略した場合はrunnerがresultを確定する。
- 排他: 同じprojectの`specdojo exec`を子プロセスで呼ぶ場合は、親runnerのproject実行lock tokenとowner tokenの一致を検証してlockを継承し、自己デッドロックを避ける。

テンプレート式で参照できる値は、`job_id`、`project_id`、現在のrunnerと同じCLI entryを表す`specdojo`、検証済み`inputs`、トリガーが渡した`scheduled_at`、読み取り専用の前回成功checkpointに限定する。job run IDの確定後に解決するtaskとcheckpointでは、これらに加えて`job_run_id`を参照できる。`run.idempotency_key`から`job_run_id`を参照すると循環するため許可しない。任意コード実行や環境変数の無制限な展開は許可しない。入力の`enum`はscalar値またはlistの各要素へ、integerの`minimum` / `maximum`は値域へ適用し、既定値と実行時入力を同じ規則で検証する。入れ子条件は検証可能なflat入力へ分解する。

## 4. 起動と実行フロー

### 4.1. 順次実行 Job

command Job の `task.steps` は、既存の Job の入力・冪等キー・attempt・routine 起動を再利用する。新しい文書種別や agent 機能に依存するキューは追加しない。Job 層は定義検証と凍結だけを担い、順序制御・project lock・command evidence は exec runner が担うため、`src/job` から `src/exec` を参照しない。

runner は一意な Run の guard を取得し、project 実行 lock を有限時間待ってから各 command を await する。段の停止・続行は定義で決め、終了コードと必要に応じた状態ファイル判定から段を成功・失敗・延期に分類する。失敗または延期を含む attempt は Run も `failed` に確定する。lock 待ち上限超過は全段を延期として記録し、checkpoint を進めない。段の時刻・理由・evidence 参照を attempt ごとに保持する。詳細な値制約は [[specdojo:job-definition-standard|Job 定義標準]]、運用例は [[specdojo:job-sequence-guide|順次実行 Job の例]] を正本とする。

その場で組む 1 回限りの順番（grade・`exec run`・`post-integration build-dist` を混ぜた予約）は Job ではなく `exec queue` が扱う。Job の段は `/bin/sh` で解釈される任意のコマンドで、`jobs_path` に置いた再利用定義と冪等キーを前提とし、再試行は先頭の段から始まる。`exec queue` は段を許可リストの specdojo コマンドに限って argv で渡し、予約ファイル（`<execution_path>/queues/<queue-id>.json`）に段ごとの状態を残して、止まった段から再開する。段の間で project 実行 lock を持ち続けないため、各段の `exec run` はそれぞれ通常どおり lock を取る。書式は [[specdojo:command-reference-exec|CLIコマンドリファレンス（exec）]] の「exec queue」を正本とする。

### 4.2. 共通の起動フロー

CLI境界は次のとおりとする。

```bash
# 手動で1回起動する
specdojo exec run --job job-weekly-report --input period=2026-W32

# routineがdueなJobを起動する
specdojo routine run --project <project-id> --due
```

実行順序は次のとおりとする。

1. 起動元がJob ID、入力、予定時刻を渡す。
2. Job Definitionと入力schemaを検証する。
3. `idempotency_key`を解決してjob run IDを確定し、既存Runとの重複を判定する。
4. Job Definition、job run ID、入力、checkpointから解決済みtaskを生成する。
5. 初回の command Job に precondition があれば実行する。skip 条件を満たした場合は Run を保存せず起動元へ `skipped` を返す。
6. skip でなければ解決済みtaskをjob runへ保存する。
7. `edit` / `review`は既存exec基盤でagentを実行する。`command`はrunnerが解決済みコマンドを直接実行してevidenceを保存する。「目的と適用範囲」の規則で worktree 実行になる場合は、ここまでを job run 専用 worktree で行う。
8. commandが`succeeded`または`partial`で`task.analysis`があれば、evidenceをreporter agentへ渡す。`failed`またはanalysisなしではagentを起動しない。
9. agent結果またはコマンド終了コードをRunへ反映する。
10. `succeeded`または設計上成功とみなす`noop`の場合だけcheckpointを原子的に更新する。
11. 成功した Run は実行前後のファイル内容・モードと HEAD 間の差分を比べ、その Run の記録ディレクトリ全体（plan・result・evidence・ログなど）と Run JSON、`generated/`、exec の lock を除いて変更がなければ `noop` として端末側へ保存し、今回の実行記録を Git の差分から除く。記録の置き場所は共通モジュールで解決し、既存 attempt の記録は復元する。precondition の有無や in-place / worktree によらず適用し、冪等性と checkpoint は端末側で維持する。worktree も撤去し、commit・review は行わない。それ以外の worktree Run は、Job が作った差分だけを `chore(routine): …` で exec ブランチへ commit する。本文には job run ID と Run の状態を含める。初回 commit 前はファイルの差分で判定し、Git 未初期化の in-place 実行は差分を確定できないため従来どおり記録する。
12. runner は `mode: review` の plan/result を作り、上記の解決順で決めた review executor と reporter で出力 commit を読み取り専用レビューする。review executor が出力を変更した場合は `changed-during-review` とする。
13. Run が `succeeded` かつ verdict が `complete` / `complete-with-findings`、または Run が `partial` かつ verdict が `complete-with-findings` の場合だけ、runner が現在の統合先へ `--no-ff` で merge し、worktree と branch を撤去する。それ以外は review result と job run JSON に理由を残し、worktree を保持する。

worktree の Run が終了コード 75 で延期した場合は、commit・review をせずに 75 を返す。attempt のどれかで段（`task.steps` のない Job では処理そのもの）が始まっていれば、worktree と branch を保持し、場所と理由を `[routine-job] deferred` の行で示す。始まっていなければ撤去する。同じ `--scheduled-at` と入力で再実行すると、保持した worktree で次の attempt を先頭から実行する。このとき前の attempt の未 commit の出力が残っていれば、出力が前と同じでも `noop` とせず、commit・review へ進む。

Job worktree 内で `orchestrator night` が起動する register run は、子の worktree を主の作業ツリーと同じ配置規則で作る。設定の `run.worktree_base` と既定値の相対パスは `git worktree list --porcelain` の先頭にある主の作業ツリーを基準とし、CLI の明示的な `--worktree-base` は起動元を基準とする。子の成果物・plan・result・実行記録は起動元の Job ブランチへ統合され、その後 Job 全体の review・統合で上位の統合先へ入る。

子の run が wait・block で止まると、wait の commit は Job ブランチにだけ入る。主の作業ツリーから `exec run --register <id> --resume` で再開すると、runner は exec ブランチ上の最新の `exec(register <id>): merge <target> after wait` の第2親（wait の記録を含む Job ブランチの commit）が HEAD に含まれないことを確かめ、その commit を `exec(register <id>): merge <target> records before resume` として主の作業ツリーの branch へ取り込んでから、通常の再開と統合を行う。記録を複製せず履歴として取り込むため、後で Job ブランチを統合しても同じ commit を共有して衝突しない。取り込むのはその commit までで、wait より後の Job の出力は含まない。取り込めない場合は再開を拒否し、Job の worktree の中での再開や `--force-restart` を次の手として示す。

Git の repository 固有環境変数の除去は `src/shared/git-environment.ts` の `gitEnvironment()` に集約し、Job の再起動と夜間の子 run にも適用する。Job を worktree 内で再起動する印 `SPECDOJO_JOB_REVIEW_WORKTREE_CHILD` は Job の入口で消費し、command・agent・子 run の親検証には渡さない。これにより子が起動する別の Job も自身の `task.review` と起動オプションで統合経路を選ぶ。project 実行 lock の継承 token は保持する。

routineから起動する場合は、routineのactionにJobを指定する。

```yaml
id: rtn-weekly-report
name: 週報作成
enabled: true
trigger:
  cron: "0 17 * * 5"
  timezone: Asia/Tokyo
action:
  kind: job
  job: job-weekly-report
  inputs:
    period: "{{scheduled_at | iso_week}}"
policy:
  missed_run: latest
  overlap: skip
```

出力に LLM の判断を含み統合前レビューが必要な場合は、Job の `task.review` で宣言する。routine action の `commit` は互換のために残すもので、新たには使わず、Job に宣言があれば `commit` の値によらず宣言を優先する。precondition が skip した場合は空の exec branch を残さず撤去する。routine の `last_result` は、統合まで完了した `succeeded` Run を `success`、統合まで完了した `partial` Run を `partial`、waiting になった Run を `failure` として記録し、`last_reason` と `routine-runs.jsonl` の `reason` に待機理由を残す。

現行routineの`interval`は「前回実行からの経過時間」であり、毎週金曜日などの暦上の予定を表せない。Job連携時には`cron`と`timezone`を追加し、既存`interval`を後方互換として維持する。

cronのdue判定では、実際に処理を開始した`last_run`とは別に、最後に評価した実行枠を表す`last_scheduled_for`を保持する。次の実行枠は`scheduled_at`から計算し、処理時間や外部スケジューラの起動遅延によって毎週の基準時刻がずれないようにする。`missed_run`の対象範囲も、この実行枠のcursorから求める。

routine の状態・履歴・lock は `src/routine/storage.ts` で解決する端末側の保存先へ置き、CLI と dashboard が共有する。repository の識別には既存の端末用記録 `src/exec/product-branch-records.ts` と同じ Git 共通ディレクトリを使い、保存先自体は `$XDG_STATE_HOME/specdojo/`（既定 `~/.local/state/specdojo/`）以下とする。旧 `generated/` の状態・履歴はコピーして引き継ぎ、新しいファイルを上書きしない。job run のない routine の失敗だけは、手元の診断用に `<execution-path>/routines/failures/<routine-id>/<UTC>-<乱数>.json` へ履歴項目と `run_id`（ファイル名と同じ）を保存し、commit しない。成功・skip の routine 履歴と無変更 Job の記録は端末側だけに置く。保存先と移行手順は [[specdojo:routine-operation-guide|routine 運用ガイド]] を参照する。

## 5. Runポリシー

### 5.1. 冪等性

冪等性の単位はroutineの`last_run`ではなくjob runの`idempotency_key`とする。週報ではISO週、翻訳では原文revision範囲と対象言語をキーへ含める。実行枠ごとに処理するJobでは`scheduled_at`を含め、同じ実行枠の重複起動と失敗後のretryは同じjob run、次の実行枠は別のjob runとして扱う。手動起動で`--scheduled-at`を省略した場合は起動時刻が入るため、呼び出しごとに新しい実行枠になる。これにより、外部スケジューラの重複起動で成果物を二重生成せず、日次などの次回実行を前回の完了状態と混同しない。

scriptが中断再開用のキーを要求する場合は、入力の期間や`scheduled_at`を再加工せず、`task.command`から`{{job_run_id}}`を渡す。同じjob runのretryでは同じ値になり、異なる実行枠では値が変わるため、スケジュール粒度と再開状態を分離できる。

### 5.2. 取りこぼしと重複実行

routineはJobごとに次の方針を指定できるようにする。

| 方針         | 選択肢                    | 意味                                                                       |
| ------------ | ------------------------- | -------------------------------------------------------------------------- |
| `missed_run` | `latest` / `all` / `skip` | 停止期間中の最新だけを補う、すべて補う、または補わず予定時刻の起動だけ行う |
| `overlap`    | `skip`                    | 前回のexec実行中は待機せず、次の外部スケジューラ起動へ委ねる               |

`missed_run`を省略した場合は`latest`と同じく最新の1回だけを補う。週報のように各期間を必ず残す必要があるJobは`all`を明示する。

### 5.3. checkpoint

checkpointはRun開始時ではなく成功確定時に更新する。失敗時は前回成功値を維持し、次回またはretryで同じ範囲を再処理する。更新はRun結果と同じ排他境界で行い、「成果物更新済みだがcheckpoint未更新」などの不整合を検出可能にする。

Job が最上位の `repo` で `repos` のリポジトリを宣言すると、revision の入力はそのリポジトリで解決し、Run と checkpoint はそのリポジトリを記録する。checkpoint のリポジトリが Job の `repo` と違う場合は Run を作らない。リポジトリを移した Job は `job checkpoint seed` で新しい側の checkpoint を記録する。`--carry-from` では、新しい側の基点の tree の `task.paths` を旧 checkpoint の内容に置き換えた親なしの commit を checkpoint にし、旧 checkpoint から移した時点までの未処理の変更を次の Run の差分に残す。seed は `execution/jobs/seeds/` に置き、成功した Run と同じく時刻の新しいものを最新の checkpoint とする。

## 6. ユースケース

### 6.1. 週報作成

週報は期間ごとに新しいRunを生成する。

- occurrence key: `2026-W32`などのISO週
- 入力: 期間の開始・終了、対象project
- 根拠: Schedule/execの完了実績、registerの状態変化、前回週報
- 出力: project の `base_path` を起点とする `reporting/progress-reports/` 配下の、期間で一意な成果物。保存先ディレクトリは報告を作成する agent が初回保存時に作る
- 冪等性キー: `job-weekly-report:<period>`
- 統合前 review: `task.review` で宣言し、書く agent と review の agent を nickname で指名する。週報は grade の対象にしないため、共通の判断手順のままでは verdict が `grade-stale` になる。`task.description` は review plan の「Job 固有の確認事項」にも入るので、そこで評価結果の代わりに元の記録と照合するよう指示する
- 記録が読めない場合: executor が未完了（`incomplete`）として報告し、Run を `failed` にする。表示項目と失敗後の扱いは [[bds-progress-report|週次進捗報告の帳票仕様]] を正本とする

同じ週の再実行は同じRunのretryとして扱い、別名の週報を増やさない。対象期間の計算はroutineのtimezoneを基準とし、CLI実行時のローカルtimezoneへ依存させない。

### 6.2. 更新文書の翻訳

翻訳Jobは、前回成功時点から現在までの原文差分を入力へ解決する。

```yaml
id: job-translate-updated-docs
name: 更新文書の翻訳

inputs:
  from_revision:
    type: string
    from_checkpoint: revision
    default: HEAD~1
    git_revision: true
  to_revision:
    type: string
    resolve: git_head
    git_revision: true
  languages:
    type: list
    default: [en]

task:
  mode: edit
  owner: PM
  description: |
    revision範囲で追加・変更・改名・削除された原文を判定し、対応する翻訳を同期する。
  paths:
    - docs/ja
    - docs/en

run:
  idempotency_key: >-
    {{job_id}}:{{inputs.from_revision}}:{{inputs.to_revision}}:{{inputs.languages}}

checkpoint:
  values:
    revision: "{{inputs.to_revision}}"
  advance_on: [succeeded, noop]
```

翻訳Jobは次の境界を守る。

- 差分は作業ツリーの曖昧な状態ではなく、確定した2つのrevision間で取得する。
- 追加・変更だけでなく、改名と削除も対象判定へ含める。
- 原文パスと翻訳先パスの対応規則を明示し、翻訳文の変更を再び原文変更として検出しない。
- 対象が0件でも`noop` Runを記録し、確認済み`to_revision`までcheckpointを進める。
- 一部言語だけ失敗した場合はRun全体を成功にせず、checkpointを進めない。

変更検知はroutineによる定期pollingだけでなく、main更新後のCIから同じJobを起動できる。トリガーが異なっても、同じrevision範囲と対象言語ならidempotency keyは一致する。

### 6.3. 承認済み登録項目の夜間実行

夜間実行は Job `job-night-approved-register` から決定論的な `orchestrator night` を呼ぶ。対象選択の正本は個票 frontmatter の `autopilot: approved` であり、`open` の todo・issue 以外を選ばない。選択後は wave ごとに `exec run --register --worktree --post-review` へ委譲し、個々の実装・review・close は既存 exec 基盤を再利用する。

一晩の件数、wave の並列数、連続失敗で停止する閾値、rate limit 時の stop / fallback は Job input とする。停止判定は完了した wave の ID 順の結果で行うため、同じ wave に入った項目は完走し、次の wave から止める。承認範囲外の操作を要求する失敗は、元項目を `derived_from` に持つ承認待ち issue として分離する。close、`waiting`、新しい承認待ちは 1 件の朝報告にまとめる。

朝報告は `execution/reports/night-orchestrator/` に保存するプロジェクト管理文書とし、frontmatter は `type: project`・`status: draft`・`rulebook: none`、本文は番号付きの「1. 集計」「2. 実行結果」を持つ。既存の成果物 frontmatter schema と Markdown 規約を適用し、専用の文書型は追加しない。

Job 自体は `task.review` を宣言し、個別項目の統合に加えて朝報告と派生 issue を外側の Job review でも確認してから統合する。routine は時刻だけを担当し、保護された `enabled` の変更は人が行う。

### 6.4. 止まった実行の見張り

見張りは Job を通さず、routine `rtn-exec-watch-scan` の `action.kind: specdojo` から `orchestrator watch-scan` を直接呼ぶ。Job はプロジェクト実行ロックを待つため、夜間の run の間に止まったものを見つけられない。見張りそのものは読み取りと、見張りの記録・朝報告の書き込みだけを行い、登録簿・worktree を変えない。この境界により実行ロックを取らずに並行して動ける。

分類は決定論的な規則で行い、agent を呼ばない。理由の種類（`category`）と詳細（`detail`）は、後続の手当て（決まった種類への再開・流し直し・同期）と、判断が要るものの診断の入口になる。記録の項目と報告の形は [[specdojo:exec-watch-guide|実行の見張りガイド]] の「止まった実行を見張る」を正本とする。

手当ては exec-defaults の `watch.remedies` で種類ごとに選び、既定は手を打たない。見張りは手当てを自分で実装せず、既存の再開の経路（`exec resume`・`exec run --register --resume`）を固定の引数で切り離して起動する。再開の経路は実行ロックを取り、統合先の取り込み・失敗した親の検証の流し直し・agent の切り替えを持つため、手で再開したときと同じ動きになる。見張りが実行ロックを取らないまま起動を 1 回に 1 件に限り、別の run がロックを持つ間は起動しないことで、手で始めた run とぶつからない。同じ対象への手当ては期間ごとの回数で止め、止めたものは判断が要るものと同じく朝報告で人へ渡す。手当ての記録は見張りの記録の `remedy`・`remedy_stopped` 行と、schedule のタスクでは `watch-scan` を actor にした `note` の event に残す。動きと記録の項目は同じガイドの「止まった実行に手当てを打つ」を正本とする。

立ち上げたままのオーケストレーターや人の作業とは、触らない対象を見分けて共存する。見分けは、手で付ける「見張りの対象外」の印、人かオーケストレーターの claim、対象を名指しするか対象の worktree で動いているプロセス、実行ロックの順に決定論的に行う。当たる対象は記録に足さず、開いている止まりも解かず、手当ての候補にもしない。見張りの停止の印（全体と対象ごと）は見張りの記録と別のファイルに置き、停止と再開の操作は記録へ行として残す。全体を止めている間は記録も手当ても行わない。

`exec watch` は見張りの記録を読むだけの CLI とし、指定したイベントが足されるまで待って終わる。オーケストレーターの agent の種類に頼る仕組み（後ろの処理の終わりで会話を再開するなど）は `exec watch` を使う側の選択で、見張りと手当てはこれがなくても成り立つ。

判断が要る止まりの診断は、分類の後に `watch.diagnosis.by` を設定した場合だけ行う。専用の読み取り専用 member のコマンドを名簿と exec-defaults から解決し、playbook と止まりの記録を標準入力へ渡す。agent は案を標準出力へ返し、見張りが朝報告へ引用して書く。agent には状態を変える操作もファイルの書き込み権限も与えない。朝報告は診断節を保持して原子的に置き換え、起動前に保存済みの案と今回の予約を表示する。診断用の別ロック・起動前の予約・晩ごとの回数制限・プロセス群の時間制限で、重複と失敗の影響を診断に閉じ込める。前の診断の中断は専用ロックの再取得で判定し、同じ止まりの再診断は 1 回に制限する。設定不備も見張りの継続を妨げない。詳細は同じガイドの「判断が要る止まりの診断案」を正本とする。

## 7. 保存領域と監査

プロジェクト直下へ次の領域を配置する。

```text
projects/<prj-id>/
├─ jobs/
│  └─ job-<slug>.yaml             # Job Definition
└─ execution/
   ├─ runs/job/<job-id>/<run>/    # Run の状態（job-run.json）・plan・result・evidence・ログ
   └─ jobs/
      ├─ seeds/                   # job checkpoint seed で記録した checkpoint
      └─ generated/
         └─ job-state.json        # Job別checkpointの派生ビュー
```

Job DefinitionとRun履歴を正本とし、`job-state.json`は再構築可能な派生物とする。1 つの Run の記録は同じディレクトリにまとめ、plan/resultのfrontmatterの`origin`へ`job`、`job_id`、`run_id`を記録する。command evidenceには解決済みコマンド、終了コード、redact・上限付きのstdout/stderrログを保存する。以前の配置（`execution/jobs/runs/<run-id>.json`）にある Run は、読み取りと続きの記録をその場所で行う。配置の解決は`src/shared/run-records.ts`と`src/job/run-state.ts`を正とする。

Runの状態変更とattemptは上書きだけで失われない履歴として記録し、`job-state.json`はその履歴をfoldした最新状態とcheckpointを表示する。Run生成、重複判定、checkpoint確定はproject単位の排他境界内で行う。

認証情報、秘密鍵、翻訳サービスのtokenなどをJob Definition、入力、Runへ保存しない。外部サービスの資格情報は既存exec provider設定と実行環境から注入する。

## 8. 現在の実装境界

- `exec run --job --dry-run` は worktree 実行の場合、review executor / reporter の nickname と解決元（`--review-by` / `--reporter-by`、`task.review.agent.*`、`auto`）を表示する。
- `task.agent`でexecutorとreporterを指名したjob runは、register項目と同じexecutor/reporter pipelineで実行し、evidenceとpipeline stateをRunのディレクトリへ記録する。reporterだけが失敗したRunの`--resume`はregister経路のみが対応し、Jobでは次のattemptとして再実行する。
- cronは5フィールド形式を扱い、数値、`*`、リスト、範囲、stepを受け付ける。
- `noop`は「共通の起動フロー」の差分の判定で決め、agent が変更不要と報告したことだけでは分類しない。Git 未初期化の in-place 実行は差分を確定できないため`succeeded`のままとする。

## 9. 検証観点・関連文書

Job DefinitionとRunは`job validate`とschemaで検証する。設計制約ごとの検証先は次のとおりとし、該当ケースの成功を合格とする。

| 制約                             | 検証先                                                                              | 期待結果                                                                            |
| -------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 定義・冪等性・checkpoint         | `tests/src/job/job.test.ts`、`tests/src/job/job-repository.integration.test.ts`     | 同じキーの Run を増やさず、失敗時は checkpoint を進めない                           |
| `noop`の判定                     | `tests/src/job/noop.test.ts`                                                        | 記録以外の差分がない成功 Run だけを`noop`にする                                     |
| 入力が読めない edit の停止       | `tests/src/exec/job-unreadable-records.integration.test.ts`                         | 異常終了・result 未記入・未完了の報告は`failed`で再実行でき、正常終了は`noop`になる |
| 順次実行                         | `tests/src/job/sequence.test.ts`、`tests/src/exec/job-sequence.integration.test.ts` | 段の停止・続行・延期を定義どおりに分類する                                          |
| 統合前 review                    | `tests/src/exec/job-worktree.integration.test.ts`                                   | 合格した Run だけを統合し、それ以外は worktree を保持する                           |
| due 判定・取りこぼし・状態の保存 | `tests/src/routine/routine.test.ts`、`tests/src/routine/storage.test.ts`            | 同じ予定時刻を二重に起動せず、失敗を残す                                            |

全体の所在は [[sysd-index|システム設計索引]]、共通の制約は [[sysd-cross-cutting-policy|システム設計横断ルール]]、実行の順序と失敗時の保持は [[sysd-critical-flows|システム設計重要フロー]]、定義の規約は [[specdojo:job-definition-standard|Job 定義標準]] を参照する。
