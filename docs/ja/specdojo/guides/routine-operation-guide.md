---
specdojo:
  id: specdojo:routine-operation-guide
  type: guide
  status: ready
---

# routine運用ガイド

Routine Operation Guide

`routine` は `rtn-*.yaml` の定義に基づき、Schedule の依存グラフとは独立にタスクを定期実行する、時刻条件のトリガー層です。routine 自体は実行機構を持たず、何を実行するかは Job Definition に委ねます。Job が schedule 実行または register 実行を呼び出します。実行経路の比較は [[specdojo:exec-operation-guide|exec運用ガイド]] を参照します。

routineは、既存の未完了Schedule/Register項目を探索するほか、再利用可能なJob Definitionから期間・revisionごとのjob runを生成できます。週報や変更文書の翻訳は[[sysd-job-execution|Job実行設計]]を参照してください。

継続品質評価は `job-grade-kata` や `job-grade-deliverable` の Job Definition から `action.kind: job` の routine で定期起動します。Job の `task.command` は選択条件ごとの `grade list` の和集合を Run ごとに固定し、各文書の executor 実行と marker の機械変換・反映を `grade run` に任せます（PJR-R7BQ）。`grade run` は単段で評価します。Job runnerは`task.command`からその入口を直接起動してevidenceを記録し、成功後の結果判断だけを`task.analysis`のreporter agentへ委譲します。責務の切り分け基準は [[specdojo:job-definition-standard|Job定義標準]] を参照します。

`grade run` は選んだ文書を単段の pipeline で通しで評価し、定期実行は `job-grade-kata` / `job-grade-deliverable` を routine から起動して行います。`grade list` / `plan` / `apply` / `validate` / `result` などの部品も個別に使えます。成果物の grade には project の `catalog_path` が必要です。1 文書の最小手順は [CLI コマンドリファレンス](../references/command-reference.md#81-npm-package-で-1-文書を評価する)を参照してください。

夜間実行での routine・Job・`orchestrator night` の役割と手動実行との使い分けは [[specdojo:register-operation-guide|登録簿運用ガイド]] の「完了条件を承認して夜間 queue に入れる」を参照してください。

**対象読者**

- 日次スイープや夜間バッチなど、時刻条件で繰り返す作業を運用する開発者、運用者

**この文書で分かること**

- routine の定義ファイル、due 判定と実行、`action.job` による Job への委譲

**次に読む文書**

- schedule 実行の詳細は [[specdojo:schedule-operation-guide|Schedule実行運用ガイド]]、register 実行の詳細は [[specdojo:register-operation-guide|登録簿運用ガイド]] を参照してください。
- レートリミット再開のための routine 例は [[specdojo:exec-operation-guide|exec運用ガイド]] の `中断・訂正・再実行` を参照してください。

## 1. routineの定義

resume → auto → register → grade → build のように前段の完了を待つ流れは、command Job の `task.steps` に定義し、routine からその Job を1回呼びます。各段の失敗方針・状態判定・有限の lock 待機は runner が処理するため、agent の会話再開機能を必要としません。設定例と cron 起動は [[specdojo:job-sequence-guide|順次実行 Job の例]] を参照してください。

`routine` は `rtn-*.yaml` の定義に基づき、Schedule の依存グラフとは独立にタスクを定期実行します。CLI は常駐しません。外部スケジューラ（cron / CI の scheduled workflow）から `routine run --due` を冪等に呼び出す前提です。

定義は `.specdojo/specdojo.config.json` の `routines_path` 配下に `rtn-<slug>.yaml` として置き、`id` はファイル名と一致させます。

```yaml
id: rtn-daily-register-sweep
name: 登録簿 open todo の日次スイープ
enabled: true
interval: 1d
action:
  kind: job
  job: job-register-sweep
  inputs:
    types: todo
    priorities: high
    statuses: open
    limit: "3"
```

### 1.1. job run 出力の commit と review

統合前レビューが必要かどうかは Job の出力の性質で決まるため、routine ではなく Job Definition の `task.review` で宣言します（[[specdojo:job-definition-standard]] の `統合前 review の宣言と review agent の規約`）。review executor と reporter も `task.review.agent` に nickname で指名します。routine は時刻条件のトリガー層であり、Job に書いた宣言と指名は、同じ Job を `exec run --job` で手動実行した場合にも同じように効きます。

```yaml
# job-*.yaml
task:
  # mode や command などは省略
  review:
    agent:
      executor: claude-expert-review-executor
      reporter: claude-reporter
```

review agent は、`exec run` の `--review-by` / `--reporter-by`、Job の `task.review.agent`、自動選択の順に解決します。routine から CLI の指定は渡さないため、routine 起動では Job の指名か自動選択になります。解決結果は `specdojo exec run --job <job-id> --dry-run` の `review executor` / `review reporter` の行で、解決元とともに確認できます。

action の `commit: true` は互換として残しています。`task.review` を宣言していない Job でも `commit: true` なら同じ流れで実行しますが、新しい routine では推奨しません。Job が `task.review` を宣言している場合は Job を優先し、`commit` を省略しても、`false` を指定しても review を経て統合します。

統合前 review を宣言した Job は本体の checkout では実行せず、`exec/<project-id>-<run-id>` の worktree で実行します。runner は Job が更新した成果物だけを `chore(routine): …` の commit にし、commit 本文へ job run ID と `succeeded` / `partial` / `failed` を記録します。本体 checkout にある利用者の未 commit 変更は commit 対象に入りません。

`precondition` の有無によらず、成功した Job が成果物を変更しなかった場合は、その Run の記録ディレクトリ全体（plan・result・evidence・ログなど）と Run JSON を Git の差分から除き、commit と統合前 review を省きます。runner は実行前後の変更ファイルの内容・モードと HEAD 間の差分を比較し、その Run 自身の記録、`generated/`、exec の lock を判定から除外します。子の exec event や grade result は成果物の変更として扱います。無変更の Run は端末側へ `noop` として保存し、同じ入力・実行枠の重複実行防止と checkpoint を維持します。以前の attempt の記録があれば復元し、既存の失敗履歴を消しません。失敗・部分完了は無変更扱いにしません。Git 未初期化の in-place 実行は従来どおり記録し、初回 commit 前のリポジトリではファイルの差分だけで判定します。

Job の plan・result・evidence・Run JSON と review の記録は `runs/job/` に手元の記録として残し、commit しません。受理した記録は統合後に呼び出し元へ写してから worktree を撤去します。報告だけの変更は日次公開へ回します。

出力 commit の後、runner は `mode: review` の plan/result を作ります。review executor は score・verdict・finding・失敗文書と Job の完了条件を照合しますが、job run 出力は修正しません。Run が `succeeded` で verdict が `complete` または `complete-with-findings` の場合に加え、Run が `partial` で verdict が `complete-with-findings` の場合も、runner は現在の統合先へ `--no-ff` で merge し、worktree と exec branch を撤去します。`partial`を統合した routine は`last_result: partial`と記録し、`routine list`でも部分成功を表示します。Run が失敗した場合、review が未完了の場合、またはそれ以外の verdict の場合は統合せず、worktree を保持して routine の `last_result: failure`、`last_reason`、review result、job run JSON に理由を残します。

#### 1.1.1. waiting Run の確認・統合・破棄

`[routine-job] waiting` が出た Run は、表示された worktree と `exec/<project-id>-<run-id>` branch を確認します。

```bash
git -C <worktree> status --short
git -C <worktree> log --oneline --decorate -3
git diff <integration-branch>...exec/<project-id>-<run-id>
```

人が review result と差分を確認し、統合すると決めた場合は、統合先 branch の checkout で未 commit 変更との重複がないことを確認してから `--no-ff` で統合します。統合後は worktree を撤去し、merge 済み branch を削除します。

```bash
git merge --no-ff exec/<project-id>-<run-id>
git worktree remove <worktree>
git branch -d exec/<project-id>-<run-id>
```

破棄すると決めた場合は、review result と job run evidence を先に確認します。未統合の記録も不要であることを確認したうえで worktree を強制撤去し、branch を削除します。この操作は未統合 commit を失うため、人が明示的に判断した場合だけ行います。

```bash
git worktree remove --force <worktree>
git branch -D exec/<project-id>-<run-id>
```

### 1.2. lease と記録の公開

`policy.lease` は既定 `true` で、複数 clone の同じ回の取り合いを防ぎます。dashboard の再生成・見張りのように重複してもよい routine だけ `false` にします。lease の印は統合しない専用ブランチへ送り、Job と見張りの実行記録は `.gitignore` で除外して手元へ残します。idempotency と checkpoint は clone ごとの記録から復元されます。

routine の報告は、次の 2 つに分けて扱います。

- 手元の状態の報告: その clone の作業ツリー・実行の記録を読んで書く報告です。clone ごとに内容が変わるため、lease を取らず各 clone で流し、`.gitignore` で外して `routine publish` で公開しません。見張り（`watch-scan`）・`night-orchestrator`・`trace stale --report` の報告がこれに当たります。`config init` の既定の除外に、`reports/watch-scan/`・`reports/night-orchestrator/`・`reports/trace-stale/` を含めます。
- 共有の状態の報告: どの clone で書いても同じ内容になる報告です。`routine publish` で公開するのはこちらだけです。origin の状態の検査（統合テストなど）は CI に任せます。

どちらに入るかは Job が書く報告の中身で決め、routine の名前では決めません。

すでに追跡している手元の状態の報告は、登録簿の守り（`register branch-guard`）の範囲のため統合ブランチで index から外せず、追跡を続けます。新しい報告だけが、除外によって手元に残ります。

共有の状態の報告を集める clone で、夜間処理の最後などに `specdojo routine publish --project <project-id>` を 1 日 1 回呼び、その後 `register branch-merge` で報告だけを取り込みます。UTC 日付の同じ公開枠では追加 commit を作らず、後から増えた報告は次の日に回します。ブランチ名・通信失敗時の扱い・既存記録の移行は [[specdojo:command-reference|コマンドリファレンス]] の `routine` を正本とします。

### 1.3. 複数 action の順次実行

通常は `action` に1つの Job を指定します。複数の独立した委譲単位を同じ実行機会で順序保証したい場合は、`action` に1件以上の配列を指定します。各要素は `kind: job` と参照する Job、入力を持ちます。

```yaml
id: rtn-staged-execution
enabled: true
interval: 1d
action:
  - kind: job
    job: job-exec-auto
    inputs:
      strategy: fifo
      parallel: "1"
  - kind: job
    job: job-exec-auto
    inputs:
      strategy: critical-first
      parallel: "2"
  - kind: job
    job: job-final-check
    inputs:
      mode: strict
```

配列は先頭から1段ずつ同期的に実行し、前段が完了してから次段を起動します。途中の段が `failure`、`partial`、`skipped` でも、失敗分を後段で拾う運用を可能にするため、残りの段を続行します。全体結果は `failure`、`partial`、`skipped`、`success` の優先順で集約します。つまり、1段でも失敗すれば `failure`、失敗がなく1段でも部分成功なら `partial`、そのどちらもなく1段でも skip なら `skipped`、全段成功時だけ `success` です。段間の待機と失敗時中断の切り替えは提供しません。

配列 action の実行後は、通常の `last_result` に加えて段ごとの `index`（1始まり）、`kind`、`result` を `last_action_results` へ記録します。単一オブジェクトの action では `last_action_results` を記録せず、既存の状態形式を維持します。

```json
{
  "last_result": "failure",
  "last_action_results": [
    { "index": 1, "kind": "job", "result": "failure" },
    { "index": 2, "kind": "job", "result": "success" },
    { "index": 3, "kind": "job", "result": "success" }
  ]
}
```

### 1.3. exec を経由しない specdojo action

agent を呼ばず、読み取りと派生生成だけを行うコマンド（`build --only dashboard` など）。`dashboard build` は互換の入口として残っていますが、新しい routine には `build --only dashboard` を使います。は、`action.kind: specdojo` で specdojo のサブコマンドを直接起動できます。`exec run` を経由しないため実行ロックを取らず、grade や register の実行中でも skip されません。`args` には `exec` と `--project` を含められず、`--project` は routine が付与します。

```yaml
id: rtn-dashboard-refresh
enabled: true
trigger:
  cron: "0 * * * *"
  timezone: Asia/Tokyo
policy:
  missed_run: skip
  overlap: skip
action:
  kind: specdojo
  args: [build, --only, dashboard]
```

Job Definition を持たないため、job run と evidence は作られません。成功時の実行履歴は端末側の `routine-runs.jsonl` にだけ残ります。失敗時の保存先は次節の規則に従います。agent を呼ぶ処理や成果物を変更する処理には使わず、`kind: job` を使います。

#### 1.3.1. 根拠が変わった文書の朝報告

`rtn-trace-stale-report` は同じ形で毎朝 6 時に `trace stale --report` を起動し、根拠（`evidence_refs`）が変わった文書の一覧を `<execution_path>/reports/trace-stale/` の朝報告に書きます。5 時の `rtn-grade-recheck` の後に置き、夜の grade の `pass` で更新した記録を反映します。定義は `enabled: false` で置いてあり、有効にするかは人が決めます。

朝報告の「根拠が変わった文書」に出た文書は、変わった根拠と commit を見て、直すなら edit と grade で、直さなくてよいなら `trace confirm <path> --reason <text> --by <name>` で記録を更新します。手順の詳細は [[specdojo:command-reference|コマンドリファレンス]] の「trace touched」を参照します。

### 1.4. grade の単段評価

Kata と成果物の定期評価は、SpecDojo 本体リポジトリ内で executor の単段により実行します。GradeSubmission は LLM の reporter を通さず、`grade apply` が executor の marker から機械的に生成します。executor は判定根拠と finding を日本語で書き、その文が正本になります。正本の grade result を保存した後、旧結果から再掲された英語の正本など英語 finding が1件以上ある場合だけ `gemma26-translator` が日本語へ翻訳し、表示用の `message_ja` を更新します。0件なら翻訳の段を流しません。モデルには英語文だけの配列を渡し、件数、各訳文の仮名、元の文と訳文のインラインコードの多重集合の一致をコードで検証します。元にないインラインコードが増えた項目も不合格とし、不合格項目だけを1件ずつ1回再翻訳します。それでも不合格なら正本の英語を表示に使います。翻訳は判定値を変えません。`job-grade-kata` と `job-grade-deliverable` は `grade run` を起動し、条件付きの後続段は持ちません。`job-grade-kata` は `--reference-per-kind` で各文書を同じ種別の `prj-overview` 文書と比較します。`grade run` は翻訳の段を持たないため、上記の英語 finding の翻訳は定期 Job では流れません。変更済み・未評価・段未完了・旧 rubric を横断的に再評価する `rtn-grade-recheck` は `kind: all`、`changed_only: true`、`ungraded: true`、`incomplete: true`、`rubric_outdated: true`、`limit: 15` を入力します。

成果物は `rtn-grade-deliverable-recheck` が `job-grade-deliverable` を起動します。Job は `grade run --target deliverable` を実行し、成果物カタログから変更済み・未評価・段未完了・旧 rubric の Markdown 成果物だけを最大10件選びます。評価結果は成果物の最新 grade と成果物ごとの `done_criteria` 詳細へ上書きされるため、実行ごとの review result は増やしません。

`rtn-grade-deliverable-recheck` は毎日1時、`rtn-grade-recheck` は毎日5時に実行し、いずれも `missed_run: skip` とします。ただし prj-0001 では、これらを含む routine 定義をすべて `enabled: false` にしています（2026-11-28 に agent の利用上限が近いため一時的に止めた旨が定義に残っています）。以下の時刻は有効にしたときの発火時刻です。`rtn-dashboard-refresh` は `action.kind: specdojo` で毎時 `build --only dashboard` を直接起動します（exec の実行ロックを取らないため、grade や register の実行中でも並行して動きます）。`rtn-exec-watch-scan` も同じ形で 30 分ごとに `orchestrator watch-scan` を起動し、止まったものを見張りの記録と朝報告に残し、exec-defaults の `watch.remedies` で選んだ手当てだけを打ちます（[[specdojo:register-operation-guide|登録簿運用ガイド]] の「止まった実行を見張る」「止まった実行に手当てを打つ」）。`watch.diagnosis.by` を設定した場合は、判断が要る止まりの診断案も朝報告へ載せます（[[specdojo:exec-config-guide|exec設定ガイド]] の「判断が要る止まりの診断」）。診断の失敗・時間切れ・回数上限でも routine は成功として終え、次の見張りへ進みます。見張りを `orchestrator watch-pause` で止めている間は、記録も手当てもせず skip として記録します。devcontainer の cron は毎時 `routine run --due` を呼びますが、各 routine の発火時刻は routine 側の cron で決まります。コンテナ停止中の実行枠を日中へ持ち越さず、対話的な register 実行との競合を避けます。

`changed_only: true` は、本文の変更に加えて、観点定義の `comparison_sources` で宣言した突き合わせ先（成果物カタログの自身の項目、依存先、Schedule、メンバー定義、ロール定義、RACI、組織定義）の変更も検出します。検出範囲と検出しない変更は `command-reference.md` の `grade` の説明に従います。突き合わせ先の記録（`source_hashes`）を持たない既存の評価は一度だけ変更扱いになるため、導入直後は `rtn-grade-deliverable-recheck` の選択が上限の10件に張り付きます。導入直後は該当する成果物が一度に選ばれ、記録が揃うまで数日かかります。その後は突き合わせ先を変更した日だけ、その突き合わせ先を持つ成果物が選ばれます。現在の宣言では Kata に適用される観点は突き合わせ先を持たないため、`rtn-grade-recheck` の選択は変わりません。

全件再評価の定期経路は持ちません。`rtn-grade-kata` は `enabled: false` のままとし、突き合わせ先の変更による評価の陳腐化は上記の `changed_only` で解消します。観点定義の変更など `changed_only` と `rubric_outdated` のどちらも検出しない変更を反映する場合は、SpecDojo 本体リポジトリでのみ `tools/grade/run-per-document.sh` を選択条件なしで手動実行します。npm package の利用者はこのスクリプトを使えません。Job の件数上限を外すと、全件を1回で評価します。

`rubric_outdated: true` は、grade result サイドカーの `rubric` が現在の `grade_rubric.id` と異なる文書、または `rubric` の記録がない文書を選びます（`grade list --rubric-outdated`）。ルーブリックを改めたとき（PJR-K351 の `grade-rubric-v2` など）、旧版の結果は score を新版と比べられないため評価し直します。全件を一度に評価し直すと agent の利用上限に達するため、両 routine の既存の件数上限（Kata 15 件、成果物 10 件）の範囲で、夜間の余った利用枠を使って少しずつ進めます。辞書順で上限までを選ぶため、変更済みや未評価の文書と同じ枠を分け合います。評価者は Job の必須入力 `by`（名簿の agent）で指名し、未指定なら `grade run` を起動する前に止まります。rate limit のときの代わりの評価者は `fallback_by` で指定します。手動で評価し直した結果の評価者はそのまま残します。評価し直した文書は `rubric` が現在の版になり、次回以降は選ばれません。

旧 rubric の結果が残る件数は、次のコマンドの出力行数で数えます。0件になれば、評価し直しは完了です。1日あたり Kata 15 件、成果物 10 件を上限に進めると、残り件数をその上限で割った日数で揃います（ほかの選択条件と枠を分け合う日は延びます）。

```bash
npx tsx src/specdojo.ts grade list --target kata --project prj-0001 --rubric-outdated | wc -l
npx tsx src/specdojo.ts grade list --target deliverable --project prj-0001 --rubric-outdated | wc -l
```

両 routine では、Job の `task.precondition` が `grade list` を使って、変更済み・未評価・再試行可能な段未完了・旧 rubric の和集合、辞書順、対象種別、件数上限を先に評価します。連続失敗上限に達した文書は `grade state --exhausted` で同じ和集合に加えてから件数上限を適用し、処理対象からは外して report-only 対象にします。処理対象も report-only 対象も0件なら job run、plan、result、evidence を作らず、command と analysis reporter も起動しません。routine はこの結果を `skipped` として受け取り、`routine-state.json` の `last_run` / `last_result` と、cron の場合は `last_scheduled_for` を更新します。

| 段     | agent                                  | 対象と役割                                                    |
| ------ | -------------------------------------- | ------------------------------------------------------------- |
| 判定   | 入力 `by` で指名した agent / `machine` | 対象文書を日本語で評価し、正本の判定を確定する                |
| 表示化 | `gemma26-translator`                   | 英語の finding が残る場合だけ日本語へ翻訳し、表示文を付加する |

Job runnerは、この入口をmaterialize済みの引数で1回起動し、コマンド、終了コード、stdout/stderrをevidenceへ記録します。コマンドが成功した場合だけanalysis reporterが、未完了の段、失敗の切り分け、verdict と score の偏りを判断します。executor（`by`）、対象種別、件数上限はJobの`inputs`から解決します。

`grade run --run-id`にはjob run IDを渡すため、rate limitや中断後に同じjob runをretryすると完了済みの処理を飛ばして再開します。通常の agent / apply 失敗は `<execution_path>/grade/pipeline/` に完了段、失敗段、本文ハッシュ、連続失敗回数を保存します。次の日次実行枠でも本文ハッシュが同じなら失敗段から再開し、本文が変われば古い到達状況を使わず1段目から評価します。保存済み state の `stage_total` が現在の構成と異なる場合は、古い grade の日時にかかわらず完了扱いへ移行せず、state を削除して1段目から再評価します。rate limit は失敗回数に数えません。既定で同じ段が3回連続失敗すると再試行から外し、結果の `retry_exhausted` 行で人手対応を報告します。`period`は対象期間の表示だけに使い、実行や再開の同一性には使いません。

Job Definition は `task.command` から `grade run` を起動し、終了コードを保存してそのまま Job runner へ返します。`grade run` は全件完了を0、完了文書と失敗文書の混在を2、全件失敗を1、rate limitを75で返します。grade Jobは`partial_exit_code: 2`を宣言するため、2だけが`partial`になりanalysis reporterとreviewへ進みます。Jobは0と2のどちらでも`grade run`のstdout・stderrをcommand evidenceへ記録します。reviewは、`passed`が1件以上あり、`failed`の文書と失敗段がpipeline stateへ記録され次回の`--incomplete`で再試行できる場合だけ`complete-with-findings`を選べます。全件失敗、rate limit、中断、未開始文書があるRunは統合せず`waiting`にします。

## 2. due判定と実行

最終実行時刻と結果は端末側の `routine-state.json` に記録され、`interval`（`30m` / `6h` / `1d` / `1w` 形式）が経過したものを due と判定します。配列 action の場合は段別結果も同じ state に記録します。多重起動は同じ保存先の lock で防ぎます。

実行履歴は同じ保存先の `routine-runs.jsonl` へ1実行1行で追記します。各行は `routine_id`、`scheduled_for`、`started_at`、`completed_at`、`result`、`job_run_ids` を持ち、`docs/specdojo/schemas/v1/routine-run.schema.yaml` に従います。最新状態は due 判定、追記履歴は dashboard の日別実績表示に使います。

保存先は `$XDG_STATE_HOME/specdojo/<repository-key>/routines/<path-key>/`、環境変数が未設定または相対パスなら `~/.local/state/specdojo/` 以下です。repository key は Git 共通ディレクトリの実パス（Git がなければリポジトリの実パス）、path key はリポジトリからの routine 定義の相対パスの SHA-256 です。linked worktree 間で共有し、別リポジトリ・別 routine ツリーを分離します。`where routine` で実際のパスを確認できます。初回の `routine list`・通常実行・dashboard 集計時に旧 `generated/` の状態と履歴をコピーし、新しいファイルがあれば上書きしません。旧ファイルは復旧用に残しますが以後は参照しません。移行前に旧版の routine プロセスを停止してください。別端末へ状態を引き継ぐ場合はこの保存先を別途コピーします。

routine 自身が Git に残すのは、結果が `failure` かつ関連 job run ID が空の実行だけです。`<execution-path>/routines/failures/<routine-id>/<UTC>-<乱数>.json` に履歴と同じ項目と `run_id`（ファイル名と同じ）を書き、理由を伏せ字処理したうえで、そのファイルだけを commit します。job run があればその記録を診断に使います。成功・skip・無変更の履歴は端末側にだけ保存し、dashboard も同じ状態・履歴を参照します。lock は文書ツリー外にあり、`.gitignore` の追加設定は不要です。

単一オブジェクトの `action.kind`、配列の各要素の `kind` とも `job` と `specdojo` を受け付けます。`specdojo` は「exec を経由しない specdojo action」のとおり job run を作りません。`job` の場合、routine は `job-*.yaml` から一意な job run を生成して `exec run --job` へ委譲し、コマンド、入力の型・値域、冪等キーは Job Definition が担います。旧 `register` / `exec-auto` / `exec-resume` / `exec-cycle` kind は 2026-09-09 に廃止し、同等の command Job へ移行しました。

| Job                  | 動作                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------- |
| `job-register-sweep` | flat list 入力で登録簿を絞り込み、選択した項目を `exec run --register` 相当で実行する |
| `job-exec-auto`      | `exec run --auto` を実行する                                                          |
| `job-exec-resume`    | `exec resume --due` を実行する                                                        |
| `job-exec-cycle`     | `exec cycle` を実行する                                                               |

週報Jobを毎週金曜日17時（Asia/Tokyo）に起動する例です。

```yaml
id: rtn-weekly-report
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
  missed_run: all
  overlap: skip
```

```bash
# due な routine をまとめて実行する（cron / CI から呼ぶ想定）
specdojo routine run --project <project-id> --due

# 特定の routine を due 判定と無関係に即時実行する
specdojo routine run --project <project-id> --id rtn-daily-register-sweep

# 実行内容を確認する（実行も last_run 記録もしない）
specdojo routine run --project <project-id> --due --dry-run
```

各 action は委譲先へ `--if-busy skip` を渡します。同じ project の `exec run` または `exec resume` が動作中なら待機せず、次のように記録して終了します。単一の routine 実行内では再試行せず、次の `routine run --due` に委ねます。

```text
[routine] skipped rtn-daily-register-sweep: job action skipped
[routine] rtn-daily-register-sweep: busy skip 1/24, retried on the next routine run --due
```

別の run の lock による skip（busy）は済んだ回として扱いません。cron の routine は `missed_run` が `latest` または `all`（省略時を含む）なら `last_scheduled_for` を進めず、空いた次の `routine run --due` でその回を流し直します。`latest` で新しい回が既に来ていれば新しい回だけを流します。`all` で同じ実行内に後の回が残っていても、busy の回より後は流さず次に回します。interval の routine は `busy_skip_count` が正の間、interval の経過を待たずに次の回で due になります。続いた busy skip が 24 回（毎時の `routine run --due` でおよそ 1 日）を超えたら、その回を済んだ回として扱い、`last_reason` と履歴の `reason` に上限到達を残します。`missed_run: skip` の cron、Job precondition の skip、失敗の回は従来どおり流し直しません。履歴の各行には skip の内訳を `skip_reason`（`busy` / `precondition` / `lease`）で、流し直し待ちを `retry_pending: true` で、`routine run --force` で取り合いを飛ばした回を `forced: true` で残し、`routine status` で状態と直近の履歴を確認できます。

`routine-state.json` の `last_result` は、実行開始時に `running` が記録され、実行完了時に `success`、`partial`、`failure`、`skipped` のいずれかへ更新されます。実行中は前回の結果や理由を残さず、`routine list` の最終実行の欄には `(running)` と表示されます（例: `2026-10-15T21:00:03Z (running)`）。実行プロセスの異常終了などにより `running` の表示が残った場合でも、次回の due 判定は `last_run` の時刻（cron の場合は `last_scheduled_for`）に基づいて判定されるため、次回の実行機会には影響しません。`partial` は完了分の統合と失敗分の再試行待ちが混在する状態であり、`routine list` では `(partial)` と表示されます。`skipped` は project busy または Job precondition の skip を表し、failure 件数や終了コードへ加算されません。内訳は `routine-state.json` の `last_skip_reason` に残ります。`routine list` では最終実行時刻の後ろに `(skipped)` と表示されます。

### 2.1. devcontainerでのcron設定

このリポジトリのdevcontainerでは、`.devcontainer/specdojo-routine.cron`をcron設定のテンプレートとして管理します。コンテナ起動時に`.devcontainer/post-start.sh`がワークスペースの絶対パスを埋め込み、`/etc/cron.d/specdojo-routine`へ登録してcronを起動します。これはユーザーcrontabではないため、`crontab -l`には表示されません。

現在のテンプレートは、devcontainerが稼働している間、`prj-0001`のdueなroutineを毎時0分（Asia/Tokyo）に確認します。どの routine がどの時刻に動くかは各 `rtn-*.yaml` の cron で決まり、成果物評価は1時、Kata の再評価（`rtn-grade-recheck`）は5時、dashboard 更新は毎時です（週次の `rtn-grade-kata` は月曜2時）。

```cron
TZ=Asia/Tokyo
CRON_TZ=Asia/Tokyo

*/5 * * * * node /usr/bin/date -u +\%Y-\%m-\%dT\%H:\%M:\%SZ > __WORKSPACE_DIR__/logs/routine-cron-heartbeat.log
0 * * * * node cd __WORKSPACE_DIR__ && /usr/local/bin/node dist/specdojo.js routine run --project prj-0001 --due >> logs/routine-exec-cycle.log 2>&1
```

登録内容と稼働状態は次のコマンドで確認します。

```bash
# /etc/cron.dへ登録された内容
sudo cat /etc/cron.d/specdojo-routine

# cronプロセス
pgrep -a cron

# routine定義とdue状態
specdojo routine validate --project prj-0001
specdojo routine list --project prj-0001

# 実行対象だけを確認する（実行・状態更新なし）
specdojo routine run --project prj-0001 --due --dry-run

# cron実行後のログ（初回実行前はファイルが存在しない）
tail -n 100 logs/routine-exec-cycle.log

# cronデーモンの生存確認。稼働中なら5分ごとに更新される
cat logs/routine-cron-heartbeat.log
```

`post-start.sh` は cron の起動直後の status 確認に失敗した場合、その失敗を無視せず終了します。起動後の停止は `routine-exec-cycle.log` だけでは「due 対象なし」と区別できないため、`routine-cron-heartbeat.log` の最終時刻が10分以上更新されていないことを検知条件にします。devcontainerが停止している時刻のcronは実行されません。また、外部cronの起動時刻とroutine定義の`trigger.cron`は独立した設定です。特定時刻に確実にdue判定を行う構成では、`.devcontainer/specdojo-routine.cron`と対象の`rtn-*.yaml`で時刻・タイムゾーンを一致させます。プロジェクトIDや実行時刻を変更する場合は両方を更新し、コンテナを再起動して`post-start.sh`による再登録後に上記コマンドで確認します。

## 3. 実行経路への委譲

routine 自体は実行機構を持たないトリガー層です。何を実行するかは `action.job` の Job Definition に委ねられ、状態追跡も Job が呼ぶ schedule 実行または register 実行の規則に従います。routine は発火結果として `last_run` と `last_result`、配列 action では `last_action_results` を記録します。

### 3.1. 既存項目の再探索と実行単位の反復

次の2種類を区別します。

| 種類                 | 例                                      | 現行routineでの扱い                  |
| -------------------- | --------------------------------------- | ------------------------------------ |
| 既存項目の再探索     | openな高優先度todoを毎日最大3件消化する | `job-register-sweep`へ入力を渡す     |
| 既存計画の継続       | ReadyなSchedule taskを夜間に進める      | `job-exec-auto`へ入力を渡す          |
| 新しい実行単位の反復 | 毎週分の週報を作る                      | `kind: job`で期間ごとのRunを生成する |
| checkpoint差分の反復 | 前回成功後に更新された文書を翻訳する    | Jobのcheckpointを使用する            |

`interval: 1w`は前回実行から7日が経過したかを判定します。「毎週金曜日17時」のような暦上の予定は`trigger.cron`と`trigger.timezone`で定義します。取りこぼした実行枠は`policy.missed_run: skip|latest|all`で扱います。`skip`は現在の分が cron に一致するときだけ実行し、停止中の枠を再実行しません。実行中の重複起動は`policy.overlap: skip`で扱います。

### 3.2. 順次実行（exec-cycle）

延期 task の再開と Ready task の自動実行を続けて動かしたいとき、`job-exec-resume` と `job-exec-auto` を別々の routine に分けると、実行順は routine ファイルの列挙順や複数 routine の cron 時刻差に依存します。先行 routine が想定時間を超えると後続 routine が busy skip され、次回の発火まで進みません。

`job-exec-cycle` は 1 つの routine で次の5 step を固定順で順次実行します。step の順序は routine ファイル名順や cron 時刻差に依存しません。

1. `exec resume --due`（再開時刻を迎えた retryable な利用制限 task の再開）
2. `index build`（`.specdojo/doc-index.json` の再構築）
3. 古い track の再生成（必要な track ごとの `schedule build --force`）
4. schedule 状態の再計算（`exec validate` と `exec refresh`）
5. `exec run --auto`（Ready task の実行。`loop` 指定時は Ready がなくなるまで反復）

step 3 は、`sch-track-<track>.yaml` がないか、`sch-strategy-<track>.yaml` の更新時刻が track より新しい場合だけ実行します。これは `exec validate` の警告と同じ判定です。該当 track がなければ step 3 のコマンドとログを省略します。再生成に失敗した場合は古い track のまま状態再計算や auto 実行へ進みません。自動再生成は `exec cycle` に限定し、単発の `exec run` と `exec refresh` の動作は変えません。

`index build` を状態再計算より前に挟むのは、直前の step（`resume` や、前回 routine 実行の取りこぼし）が新設した成果物を、Ready task の plan 生成が参照できるようにするためです。これを省くと、ある task が新設した成果物を同じ project の後続 task が wikilink/ID 参照で解決できず、生成された plan に `Unresolved ID reference` の警告が残ることがあります。`loop` 指定時は、auto step 内のラウンドを跨ぐたびにも `index build` → 古い track の再生成 → `exec refresh` の順で再実行されます。前ラウンドで新設された成果物を解決できるだけでなく、strategy の更新で追加された次 track の task も同じ cycle の次ラウンドから Ready 選択できます。

一連の処理は単一の project 実行ロック内で保持されます。step 間に手動実行・別 routine・CI の `exec run` / `exec resume` は割り込めません。後続 step は自身でロックを取り直さないため、同一 routine 実行の後続 step を busy skip することもありません。

step 単位の失敗方針は次のとおりで、`[cycle] summary: ...` に step ごとの結果が出力されます。

| step       | 失敗時の扱い                                                                       |
| ---------- | ---------------------------------------------------------------------------------- |
| `resume`   | 再延期や失敗があっても中断しない。依存しない Ready task の実行を継続する           |
| `index`    | `index build` は後続 step の参照解決の前提のため、失敗したら残りの step を中止する |
| `schedule` | 古い track の再生成に失敗したら状態再計算と auto step を中止する                   |
| `refresh`  | `validate` / `refresh` は Ready 選択の前提のため、失敗したら auto step を中止する  |
| `auto`     | 失敗を記録する。以降の step はない                                                 |

いずれかの step が失敗すると routine 実行全体は失敗（終了コード 1）になり、`routine-state.json` の `last_result` は `failure` を記録します。開始時に project が busy の場合だけ `--if-busy` 方針（既定は routine 経由で `skip`）が適用され、`skipped` として記録されます。再開対象が 0 件でも状態再計算と auto 実行へ進みます。

```yaml
id: rtn-exec-cycle
enabled: true
interval: 30m
action:
  kind: job
  job: job-exec-cycle
  inputs:
    strategy: critical-first
    parallel: "2"
    loop: "true"
    max_rounds: "5"
```

`strategy` / `loop` / `max_rounds` は auto step に、`parallel` は resume step と auto step の両方に適用されます。単体の `exec resume` / `exec run --auto` はこれまでどおり利用でき、routine からは対応する Job を参照します。
