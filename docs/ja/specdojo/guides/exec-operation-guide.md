---
specdojo:
  id: specdojo:exec-operation-guide
  type: guide
  status: ready
---

# exec運用ガイド

Exec Operation Guide

`specdojo exec` が扱う3つの実行経路（schedule / register / routine）の関心事と選び方、中断・訂正・再実行、human タスクの扱いを説明します。コマンド一覧は [[specdojo:command-reference|CLIコマンドリファレンス]] を参照します。

**対象読者**

- Schedule や登録簿のタスクを人またはエージェントで実行・監視する開発者、運用者

**この文書で分かること**

- 実行経路の選び方、状態遷移、blocked 復帰、再実行、human タスクの扱い、register から approach を使って成果物・kata を作る・直す手順、文脈を渡して段階的に作成する流れ

**次に読む文書**

- schedule タスクの自動・手動実行は [[specdojo:schedule-operation-guide|Schedule実行運用ガイド]] を参照してください。
- 登録簿の運用と register 実行は [[specdojo:register-operation-guide|登録簿運用ガイド]] を参照してください。
- routine による定期実行は [[specdojo:routine-operation-guide|routine運用ガイド]] を参照してください。

## 1. execの基本

exec が扱う関心事、タスクの出どころによる実行経路の選び方、代表的なユースケースを示します。

### 1.1. execの関心事

`exec` は次の関心事を分けて扱います。

| 関心事           | 内容                                                       | 代表コマンド                                   |
| ---------------- | ---------------------------------------------------------- | ---------------------------------------------- |
| plan生成         | schedule・catalog・register の個票・Job から作業指示を作る | `exec plan` / `exec run`                       |
| 状態追跡         | claim / complete / reopen / block などの event を記録する  | `exec claim` / `exec complete` / `exec reopen` |
| 隔離             | task worktree で成果物変更を隔離する                       | `exec run --worktree` / `exec worktree`        |
| スケジューリング | Ready と CPM から次タスクを選んで claim する               | `exec scheduler` / `exec run --auto`           |

既定の `exec run --task` はカレントリポジトリで単発実行し、状態イベントや worktree を作りません。

実行記録は通常の run ディレクトリにそのまま残ります。保存のための `exec run --archive-on-success` と `exec archive`（`--delete` なし）は非推奨で、受け付けますが無作用であることを警告します。`exec archive --delete` は従来どおり plan だけを削除し、この警告を出しません。保存先と再実行時の扱いは [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]] を参照してください。

### 1.2. 実行経路の使い分け

agent にタスクを実行させる経路には、業務の起点・着手承認・完了判断を担う register と、成果物カタログに基づく途中の進み具合を担う schedule があります。両者は同格の 2 経路ではなく、register を親、schedule を子とする階層関係にあります。routine はそれらを時刻条件で発火させるトリガー層で、それ自体は実行機構を持ちません。「何を実行するか」（register の項目 / schedule のタスク）と「いつ実行するか」（人が起動する / routine が定期起動する）は独立に選べます。

| 観点         | register 実行（親: 起点・承認・完了）                                       | schedule 実行（子: 途中の進捗・依存実行） | routine（トリガー層）                    |
| ------------ | --------------------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------- |
| 役割         | 業務の起点、着手承認、完了判断、単発の調査・対応                            | 成果物の依存関係に基づく進捗管理・実行    | 定期起動・スケジューリング               |
| 実行対象     | `generated/pjr-index.md` の項目（todo / issue / change-request 等）         | `sch-track-*.yaml` のタスク（依存グラフ） | `rtn-*.yaml` の定義（実体は左の 2 経路） |
| 代表コマンド | `exec run --register`                                                       | `exec run --task` / `exec run --auto`     | `routine run --due`                      |
| 起動         | 人、または routine（`job-register-sweep`）                                  | 人、または routine（`job-exec-auto`）     | 外部スケジューラ（cron / CI）            |
| 状態追跡     | register の遷移（in-progress / review / waiting）                           | exec events（claim / complete / block）   | `last_run` の記録のみ                    |
| 隔離         | `run.register_execution` または CLI で選択                                  | worktree（`--worktree` / `--auto`）       | -（実行経路へ委譲）                      |
| 終端の扱い   | 人が確認して `register close`（epic も人が判断）                            | `complete` event（human finalize で確定） | -（発火の記録のみ）                      |
| 典型用途     | 課題・判断、track の epic 起票、カタログ・strategy 計画、計画外の対応・調査 | 計画された成果物群の作成・レビュー・確定  | 日次スイープ・夜間バッチなどの定期実行   |

迷った場合は次で判断します。

- 業務の起点・着手承認・完了判断、未整理な課題や判断、単発の対応・調査、およびカタログや strategy の計画は register を使う（`register add` で登録し、agent 実行可能な type は `exec run --register`。まとまった仕事は track ごとに `epic` を起票する。手順は [[specdojo:register-operation-guide|登録簿運用ガイド]]）。
- `epic` のもとで成果物カタログと依存関係を展開し、途中の進み具合を管理しながら進める作業は schedule 実行を使う（`exec run --auto` / `--task`。手順は [[specdojo:schedule-operation-guide|Schedule実行運用ガイド]]）。
- 上記のいずれかを決まった時刻条件で繰り返したい場合は routine を使う（`rtn-*.yaml` を定義して外部スケジューラから `routine run --due` を呼ぶ。手順は [[specdojo:routine-operation-guide|routine運用ガイド]]）。

register 実行は exec events を記録しないため、schedule の Ready・CPM・phase gate には影響しません。まとまった仕事は track ごとに `epic` を起票し、その子 todo でカタログ作成（`catalog-planning`）や strategy 作成（`strategy-planning`）を進めて schedule へ展開します。途中の進み具合は schedule が持ち、トラック完了時に人が `epic` の完了を判断して close します。

登録の判断、type の選び方、個票の作成などの台帳運用は [[specdojo:register-operation-guide|登録簿運用ガイド]] を参照します。

#### 1.2.1. 反復可能なJob

週報作成や更新文書の翻訳は、完了済みの同一Schedule taskを再実行するのではなく、期間やrevision範囲ごとに新しい実行単位を生成する必要があります。また、定常作業の実行履歴をregisterへ起票し続けると、課題・判断の台帳という責務が曖昧になります。

このため、Schedule/Registerとは別の実行対象の出どころとしてJobを使用します。Jobは再利用可能な作業定義、job runは入力を確定した1回限りの実行単位とし、plan生成後のagent実行は既存exec基盤を共用します。手動実行は`exec run --job <job-id> --input key=value`、定期起動はroutineの`action.kind: job`を使用します。定義の書き方は[[specdojo:job-definition-standard|Job 定義標準]]、コマンドの動きは[[specdojo:command-reference-exec|CLIコマンドリファレンス（exec）]]の「exec run --job」を参照してください。

### 1.3. ユースケース別の選び方

| やりたいこと                                          | 代表コマンド                          | 状態追跡        | worktree |
| ----------------------------------------------------- | ------------------------------------- | --------------- | -------- |
| 1 task をカレントで軽く実行する                       | `exec run --task`                     | なし            | なし     |
| 1 task をカレントで実行し進捗へ反映する               | `exec run --task --track-state`       | あり            | なし     |
| 1 task を隔離して実行する                             | `exec run --task --worktree`          | あり            | あり     |
| Ready 順に自動実行する                                | `exec run --auto`                     | あり            | あり     |
| 登録簿の項目を agent に実行させる                     | `exec run --register`                 | register の遷移 | 設定依存 |
| 登録簿の todo から approach で成果物・kata を実行する | `exec run --register <PJR-ID>`        | register の遷移 | 設定依存 |
| 登録簿の複数項目を指定順に実行する                    | `exec run --register PJR-A PJR-B`     | register の遷移 | 設定依存 |
| plan を確認してから実行する                           | `exec plan` -> `exec run --plan`      | 任意            | 任意     |
| worktree の各段階を人が確認する                       | `exec worktree prepare` から `remove` | 手動            | あり     |
| 同じplanで複数agentを比較する                         | `exec trial run`                      | なし            | agent別  |
| grade・`exec run`・build を混ぜた順番を予約して流す   | `exec queue add` -> `exec queue run`  | 予約ファイル    | 段に依存 |

順番の予約は `<execution_path>/queues/<queue-id>.json` に残り、`exec queue status` と `exec status` の末尾の `queues:` で中身・進み具合・止まった段と理由を確かめます。schedule のタスクの再開（`exec resume --task <task-id>`）も段に置けます。流れている列を区切りで止めて後で続けるときは `exec stop --queue <queue-id>` を使います（「走っている自動実行を区切りで止める」を参照）。`exec queue status` の出力を `head` で切っても EPIPE で落ちません。段の書式と失敗時の扱いは [[specdojo:command-reference-exec|CLIコマンドリファレンス（exec）]] の「exec queue」を参照してください。

#### 1.3.1. commit・統合時の作業ツリーの扱い

`exec run --register ... --register-commit` は、各IDのcommit後にhookによる整形差分を同じcommitへ収束させ、対象差分が残っていないことを検証します。登録簿・派生ビュー・当該plan/resultはrunner管理パスとして扱い、その他の実行前からある利用者変更はcommitしません。過去の未commit plan/resultを検出した場合は、現在のIDへ混ぜず警告します。

worktree の checkpoint 作成時に root の index に staged 変更がある場合、checkpoint 対象の plan、result、event、登録簿記帳と重なるパスだけを停止理由にします。重ならない staged 変更はパスを警告へ表示して保持したまま実行を続けます。checkpoint または register の runner commit が失敗した場合も、runner が対象にしたパスだけを unstage し、無関係な staged 変更は変更しません。

grade の結果・完了条件・未完了段のサイドカー（`execution_path/grade/results/`、`criteria/`、`pipeline/`）の未コミット変更も checkpoint に含めます。worktree は分岐前の評価結果を読み取り、更新したサイドカーを統合します。分岐後に root で同じサイドカーが更新された場合は、古い評価で上書きしないよう統合を止めます。両側の評価対象と内容を照合してから再開してください。

register・schedule の worktree 統合は、merge 対象と重ならない root の変更を commit に含めず、stage 済み・未 stage の内容を保持します。

run と並べて grade を流す場合は、状況に応じて次の指定を選びます。

| 状況                           | 指定                                                                                                              |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| 結果と criteria も記録する     | `grade run --commit`                                                                                              |
| 作業ツリーに結果を書きたくない | `grade run --worktree`（または `run.grade_execution: worktree`）。専用の worktree で評価して最後に 1 回で取り込む |
| 夜の列で複数の文書を評価する   | `--path` を繰り返した 1 回の `grade run --worktree`。文書ごとに段を並べない                                       |

- 評価の実行中は統合を待たせず、反映と commit の区間だけ登録簿の記帳・統合と同じ lifecycle の枠を取ります。
- 同じサイドカーの更新が重なる場合は、上記の照合が必要です。

詳しくは [[specdojo:command-reference-grade|CLIコマンドリファレンス（grade）]] の「grade」を参照してください。

schedule の review 前の評価は、同じ package の `grade run` を起動します。最新の評価結果は再利用し、必要な評価では選択済み review agent の実体名と起動設定を引き継ぎます。開発用スクリプトの配置は不要です。失敗時は対象文書と理由を review plan に示し、review が評価結果の鮮度・利用可否を判断します。`viewpoints_path` がない project では同梱の `specdojo:pm-review-viewpoints` を参照し、固有の差分が必要なら設定したパスへ `config scaffold --viewpoints --project <id>` で雛形を生成します。

#### 1.3.2. 実行場所と対象 track の選び方

register 実行の場所は `run.register_execution` か CLI の `--worktree` / `--in-place` で選びます。設定の既定と優先順位は [[specdojo:exec-config-guide|exec設定ガイド]] の「register の難易度別振り分け」にある `run.register_execution` の説明を正本とします。

通常は、失敗時の変更を隔離でき、`--resume` / `--force-restart` を使える worktree を選びます。worktree の準備時間が作業時間に見合わない、変更対象が小さく、失敗時に作業ツリーへ残る差分をその場で整理できる場合だけ `--in-place` を使います。in-place では `--resume` / `--force-restart` / `--join` と `--parallel` は使えません。`--register-commit` は in-place だけで意味を持ち、worktree は常に checkpoint と統合 commit を作ります。in-place の `--register-commit` は、開始の前に変更の無かったファイルの変更を、誰が変えたかを見分けずにすべて commit します。開始の前から変更のあったファイルは、agent が変えた分も含めて commit しません。実行の間は同じ作業ツリーのファイルを触らず、自分の変更は先に commit しておきます。

schedule タスクの自動実行・手動実行の具体的な手順は [[specdojo:schedule-operation-guide|Schedule実行運用ガイド]]、routine の定義と実行は [[specdojo:routine-operation-guide|routine運用ガイド]] を参照してください。

自動実行を 1 つの track に限る場合は、`exec run --auto --track <track>` を使います。`--parallel`・`--loop`・`--dry-run` と併用でき、失敗後もほかの track のタスクを選びません。たとえば `specdojo exec run --project prj-0001 --auto --track data-flow-uc-rewrite --parallel 3` で、その track から最大 3 件を選びます。`--track` は単一指定で、`--auto` 以外との併用と存在しない track はエラーになります。省略時は全 track が対象です。

### 1.4. project単位の実行ロック

`exec run` は、実行対象 project の `execution_path/exec/.locks/exec-run.lock` を run 全体で保持します。同じ project に対する手動実行、routine、CI の `exec run` は同時に進まず、1つの run 内の `--parallel` worker だけが並列に動きます（register の worktree 実行へ `--join` で合流する場合を除きます。後述の「実行中の register worktree 実行へ後から合流する」を参照してください）。`exec resume` も同じロックへ参加するため、再開処理と新規実行も重なりません。`exec cycle` は再開・古い track の再生成・状態再計算・`--auto` loop の一連の step をこの単一ロック内で保持し、step 間に他の実行が割り込まないことを保証します。

ロックは別プロセスの heartbeat で更新されます。正常終了時は `finally` で解放し、プロセスが異常終了して heartbeat が stale になった場合は、後続 run がロックを安全に奪取します。

busy 時の動作は `--if-busy <skip|wait|fail>` で選びます。既定は `fail` です。

```bash
# 手動実行の既定: busy ならエラー終了
specdojo exec run --project <project-id> --auto

# busy なら実行せず正常終了
specdojo exec run --project <project-id> --auto --if-busy skip

# ロックが空くまで待ってから実行
specdojo exec run --project <project-id> --auto --if-busy wait
```

#### 1.4.1. 実行中の register worktree 実行へ後から合流する

register の worktree 実行中に別の項目を並行で走らせたい場合は、後から起動する run に `--join` を付けます。`--join` の run は `exec-run.lock` ではなく `exec/.locks/exec-run-join/` の枠を取得し、実行中の run の終了を待たずに開始します。`--join` を付けない run の動作は従来どおりで、busy なら `--if-busy` に従います。

```bash
# 実行中の run（PJR-T3NN）へ、別項目 PJR-00QV を合流させる
specdojo exec run --project <project-id> --register PJR-00QV --worktree --join
```

合流できるのは、register の worktree 実行どうしだけです。worktree 実行は、プロセスを跨いで共有される資源を次のとおり統制するため、並行しても衝突しません。

| 資源                                      | 統制の方法                                                                                             | ロックの配置                       |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------- |
| agent の同時実行数                        | provider の `max_concurrency` をプロセスを跨いで数える                                                 | `exec/.locks/provider-<provider>/` |
| root での状態遷移・生成物の再生成・統合段 | start 遷移・checkpoint・develop への merge・wait commit・派生ビューの再生成を 1 つずつ実行する         | `exec/.locks/exec-lifecycle/`      |
| 親 runner の検証（`parent_validations`）  | `pipeline.parent_validation_concurrency` をプロセスを跨いで数える                                      | `exec/.locks/parent-validation/`   |
| 変更範囲が重なる項目                      | worktree 作成前に範囲を予約し、先行項目の統合後に次の項目を準備する                                    | `exec/.locks/change-scopes/`       |
| 同じ項目の二重実行                        | 従来どおり register の start 遷移が防ぐ。遷移は上記の直列化の中で行うため、2 つの run が同時に通らない | -                                  |

- 同時に動かせる run の数は `exec-defaults.yaml` の `run.max_concurrent_runs`（既定 4。最初の run を含む）で決まります。`1` にすると `--join` を無効にできます。
- 合流の枠が埋まっている場合は `--if-busy` に従います。routine から `--if-busy skip` で起動した場合は、従来どおり skip として記録されます。
- `--auto`、`--task`、`exec cycle`、`exec resume` など register の worktree 実行以外の run は、合流中の run が残っている間は busy として扱われます。
- 各 run は自分の項目の結果を持ちます。先行項目が未統合で失敗した場合、変更範囲が重なる後続項目は起動せず、先行項目の再開を促します。
- 枠の待ちは run のログに `Waiting for <provider> slot held by another exec run`、`Waiting for the register lifecycle lock held by another exec run`、`Waiting for parent validation slot held by another exec run` として出力されます。

親検証の時間切れを調べるときは、run の `evidence.json` と同じディレクトリの `parent-validation-metrics.jsonl` を確認します。trial では `exec/trials/<項目 ID>/<comparison-id>/<trial-id>/` に保存します。再開時も追記するため、`batch_id` と検証の `id`・`repo` で絞って読みます。

| 記録                                  | 読み方                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gate-queued` / `gate-acquired`       | 枠の要求・取得時刻。`local_wait_ms` は同一プロセス内、`shared_wait_ms` は共有ロックの取得にかかった時間。各検証の `gate_wait_ms` はバッチ全体の待ち時間で、検証ごとの待ちの合計ではありません                                                                                                                                         |
| `validation-start` / `validation-end` | `at` は UTC の記録時刻、`started_at` は開始時刻、`duration_ms` は単調時計で測った実行時間。`status`・`exit_code`・`timed_out` で終了状態を確認します                                                                                                                                                                                  |
| `validation-timeout`                  | 上限に達した時点で終了要求より先に保存します。`active_test_files` は開始通知があり終了通知のないテストファイル、`output_tail` は直近 16 Ki 文字の標準出力、`stage` は最後に始まった npm script、`timer_lag_ms` は時間切れの timer が遅れた時間（runner の event loop が止まっていた時間）です。詳細な出力は従来の失敗ログも参照します |
| `validation-timeout-stop`             | 時間切れの後に検証を止め終えた時点で保存します。`survivors_after_term` は SIGTERM の猶予（10 秒）の後に子孫が残っていたか、`kill_sent` は SIGKILL を送ったか、`pipes_closed: false` は直下の子が SIGKILL の後も close せず、待たずに返したことを示します                                                                              |
| `load`                                | Linux の CPU・memory・I/O の PSI（`pressure`）、`loadavg`、`/proc/meminfo` 由来のメモリ・swap 使用量（bytes）。PSI の `avg10` などは待ちの割合、`total` は累積待ち時間（マイクロ秒）です。開始・終了・時間切れの差分で確認します                                                                                                      |
| `activity`                            | `scope: project-locks` は同じ project の primary / join run の数と PID、および実行中 executor の子 PID・worktree 名。reporter と終了済み executor は数えません。共有ロックのない実行は `scope: process` として自プロセスだけを数えます                                                                                                |

親検証の標準出力と標準エラーは pipe ではなく一時ファイルへ書かせ、終了後に読みます。`--parallel` の runner は他のタスクの準備・統合（`npm ci`・`specdojo build` など）の間 event loop が止まり、pipe では出力の多い検証が書き込みで止まるためです。時間切れの block 理由は `validate-schema (timed out after 649s (stage: validate:schema:glossary))` のように経過時間と段を含み、失敗ログにも `elapsed`・`stage` を残します。

このリポジトリの Vitest 設定は、親検証が渡す `SPECDOJO_PARENT_VALIDATION_METRICS=1` のときだけファイル開始・終了通知を出します。他リポジトリの検証でこの通知がない場合、`active_test_files` は空で、実行ファイルは未特定です。直近の出力が示す完了済みファイルを実行中と解釈しないでください。テストの初期化前の停止も通知がない場合があります。

負荷はホストの `/proc` が見せる値で、cgroup の上限とは一致しない場合があります。run 数は heartbeat が有効な枠のスナップショットです。executor 数はこの版の runner が起動したプロセスを対象とし、別 project、旧版の runner、手動起動のテストは含みません。executor の記録は `exec/.locks/metrics-executors/` に置き、終了時に除去し、異常終了で残っても PID が生存しなければ数えません。

取得できない負荷項目は省略し、計測先への書き込み失敗も検証の合否には影響させません。計測は待ちの要求・取得と検証の開始・終了・時間切れ時だけ行い、継続的なプロセス走査や I/O ベンチマークは行いません。記録は原因の切り分けに使い、同時数や時間上限を自動変更しません。

上限と現在の使用枠は `exec slots` で確認できます。ロックは取得しないため、実行中にいつでも実行できます。

```bash
specdojo exec slots --project <project-id>
```

```text
max concurrent runs: 4
exec run (primary): 1/1
  exec-run (pid 1234, since 2026-09-28T10:00:00Z, joinable)
exec run (--join): 1/3
  slot-1: exec-run (pid 5678, since 2026-09-28T10:05:00Z)
register lifecycle: 0/1
provider opencode: 1/1
  slot-1: provider:opencode PJR-00QV executor (pid 5678, since 2026-09-28T10:05:10Z)
parent validations: 0/1
```

#### 1.4.2. 変更範囲が重なる項目の順番待ち

register の worktree 実行（同じ run の `--parallel` と別 run の `--join`）および schedule の `--auto` は、対象範囲を worktree 作成前に予約します。同じファイル、または一方のディレクトリが他方のパスを含む項目は、先行項目の統合後の HEAD から準備します。agent の終了や commit だけでは予約を解放しません。重ならない項目は並列に進めます。

範囲は次の和集合で求めます。

| 入力                                               | 推定する範囲                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 個票・既存 plan の `targets`、個票の `target_path` | doc ID を文書索引、未作成の成果物はカタログからパスへ解決する。`target_path` は作成前でも使う                                                                                                                                                                                                                                                                     |
| 個票・既存 plan の本文                             | バッククォート内のファイル・ディレクトリ（Git の ref 名とコードの語は除く）と、本文に書かれた `src/exec/run.ts` のような相対パス。個票は対応結果・関連ドキュメント以降を除く。plan は対象・入力・完了条件・作業内容など項目固有の節と finding だけを使い、共通の進め方・完了手順・異常終了条件・規約は除く。項目固有の実行記録パスも除外する                      |
| schedule の成果物                                  | `local_id` / `target_local_ids` と approach から導出する plan の対象文書                                                                                                                                                                                                                                                                                          |
| approach の既定                                    | 通常は対象成果物。bootstrap・bootstrap-finalize・maintenance は `targets` から解決した個別の kata ファイルも含む。authoring の `targets` は先頭の出力だけを使い、後続の参考資料は含めない。変更許可用の kata ディレクトリ全体は自動追加しない。catalog-planning は共有索引を含むカタログディレクトリ、strategy-planning は対象 track の strategy / track ファイル |

ディレクトリは `src/exec/` のように書きます。`app:src/main.ts` は宣言済み product repo を表し、無修飾のパスは project repo として区別します。`./` と `..` を正規化し、行番号・`#関数名` はファイル単位へ広げます。glob は最初のワイルドカードより前のディレクトリ全体を予約します。本文の参照パスも安全側に含めるため、読み取り専用の資料が共通して待機する場合があります。宣言にない変更や別名パスまで静的に予測するものではありません。

バッククォート内の語が project repo の Git の ref（ローカルのブランチ、remote の追跡ブランチ（remote 名の有無を問わない）、タグ）の名前に一致する場合は、範囲に含めません。ref を一覧できない場合は従来どおり含めます。`/` を含まないルートの `名前.拡張子` は、ファイルが実在するか、拡張子がよく使うソース・文書・設定などのもの（`md`・`ts`・`json`・`yaml`・`sh` など）である場合だけ含め、`it.fails`・`vi.mock` のようなコードの語は含めません。

本文の `docs/`・`src/` のような上位ディレクトリだけの語と、repo のルート `./` は範囲から除き、予約前に `[scope] warning: ignored broad prose path ...` を出します。repo 修飾や `..` の正規化後も同じ規則で判定し、併記された個別ファイル・下位ディレクトリは残します。上位ディレクトリ全体を変更する場合は `targets` / `target_path` に明示するか、`docs/**/*.md` のような glob を書きます。これらの広い範囲は維持し、`[scope] warning: broad change scope ... retained ...` で他の項目が待機し得ることを知らせます。上位ディレクトリだけを除外して範囲が空になった場合は、次の不明範囲の方針に従います。

`generated/` 配下と project repo で Git が無視するパス（派生一覧など）は、明示対象も含めて除外します。Git の判定に失敗した場合は `generated/` 以外の候補を残します。生成 plan の共通文に加え、項目固有の本文でも「保護された設定は変えない」「`CHANGELOG.md` は変えず」のように変更しないと明示した節のパスは除外します。同じ文の別の節や別の条件に書かれた変更対象と、明示した `targets` / `target_path` は残します。

範囲が空、または対象 doc ID の一部を解決できない場合は不明として扱います。`--unknown-scope parallel`（既定）は推定できた範囲だけで重複を判断し、不明部分は従来どおり並列を許可します。`--unknown-scope serialize` は、不明な項目を他の項目と直列化します。たとえば `exec run --auto --parallel 2 --unknown-scope serialize` で指定します。`--if-busy` は project / join 枠の待機方針であり、この範囲待ちとは別です。dry-run は範囲を予約しません。

待機時は `[scope] waiting: <項目> — <先行項目>: <重複範囲>` を出力し、`execution_path/exec/.locks/change-scopes/waits.jsonl` に日時・両項目・理由を追記します。起動できた項目は生成 plan の「変更範囲による実行待ち」にも記録し、統合して残します。schedule の非 loop 実行は従来どおり最大 `--parallel` 件を実行し、重複する項目の準備を前の統合後へ遅らせます。

plan 生成などの準備中に失敗した場合は、その run が取得した予約と lock を解放します。schedule の自動選択では、同じ run 内の重なる後続タスクを待たせるため、run が実行中のタスクを処理し終えて終了するときに解放します。再実行の準備が失敗した場合、以前の run の未統合予約は残します。準備完了後の実行・統合に失敗した予約と heartbeat が止まった予約は、未統合の障害として後続をエラーにし、無期限に待ち続けません。表示された先行項目を再開・再実行し、統合してから後続を流します。保持した worktree の衝突解消は既存の再開手順に従います。統合後の撤去・post-review の失敗は予約の解放を妨げません。

register の `exec run --register` は、予約を調べるときに先行項目の個票の状態を読み、終端（`done`・`decided`・`rejected`・`deferred`）の項目の blocked の予約を後続の妨げにせず、そのファイルを削除します。さらに register の `open`、schedule の `todo` の項目で、exec worktree も予約の lock もない場合は、準備時に残った古い予約を次の予約判定で削除します。schedule の状態は event と初期状態から再構成します。状態や worktree の有無を確認できない場合、lock が残る場合（heartbeat 停止を含む）、`waiting`・`doing`・`blocked` などの場合は、この回収の対象にしません。

残った予約の確かめ方は次のとおりです。

1. `execution_path/exec/.locks/change-scopes/` の `<sha256>.json` を開き、`item` と `state: blocked` を確かめる。
2. register は個票の `item_status`、schedule は event からの状態を確かめる。register の終端、または上記の未着手・worktree 不在・lock 不在を満たす予約は、次の予約判定で自動で解くので、手で消さない。
3. 自動回収の条件を満たさなければ、表示された先行項目を再開・再実行して統合する。手で消すのは、実行中の項目と範囲が重ならないと確かめ、利用者の承認を得たときだけにする。

#### 1.4.3. 並列実行する項目ごとの executor の指定

複数の register 項目を worktree で並列実行するときは、`--executor-by` に `PJR-ID=nickname` をカンマ区切りで渡すと、項目ごとに executor を固定できます。従来の `--executor-by <nickname>` は引き続き全項目への共通指定です。項目別指定は起動対象をすべて指定する必要があり、起動対象外の ID や指定漏れがあると、状態遷移や worktree 作成の前にエラーになります。`--dry-run` では各項目について解決した executor とコマンドを確認できます。

```bash
specdojo exec run \
  --project <project-id> \
  --register PJR-0001 PJR-0002 PJR-0003 \
  --executor-by PJR-0001=codex-expert-executor,PJR-0002=claude-expert-executor,PJR-0003=sonnet-executor \
  --reporter-by gemma-reporter \
  --worktree \
  --parallel 3 \
  --dry-run
```

並列 pipeline の executor と reporter は、それぞれの provider に設定された `max_concurrency` の枠を agent プロセスの実行中だけ使用します。同じ provider の枠が埋まっている stage は待機し、別 provider に空きがあればそちらは並行して進みます。このため、たとえばローカル provider の reporter を `max_concurrency: 1` にしたまま、複数のクラウド provider に executor を分散できます。

### 1.5. 実行eventの保存粒度

Schedule taskの状態eventは、`execution_path/exec/events/<task ID>/`へ1 event 1 JSONファイルで保存されます。ファイル名はUTC時刻と衝突回避用の乱数で、actorとevent種別はファイルの中身だけに持ちます。`exec refresh`などの読取処理は全eventを時系列に並べ、foldして現在状態を再構成します。イベントの形（`docs/specdojo/schemas/v1/exec-event.schema.yaml`）、ファイル名の規則、昔の形の読み替え、版を上げるときの移行は[[specdojo:record-event-versioning-guide|記録のイベントの版と移行ガイド]]を参照してください。

この粒度の目的は並列数を増やすことではありません。project単位の実行ロックとtaskのclaimがあるため、taskごとの1ファイルへ集約しても排他は設計できます。1 event 1 JSONを維持する理由は、状態変更を既存ファイルのread-modify-writeではなく新規ファイルの追加として表し、次を保つためです。

- 既存eventを変更せず、1回の状態遷移をGitの1ファイル追加として確認できます。
- malformed eventをファイル単位で特定し、履歴全体へ暗黙にfoldすることを防げます。
- `reopen`や`release`による訂正を過去eventの書換えではなく後続eventとして残せます。

task単位への集約は技術的には可能ですが、現在の形式とは互換でない変更です。読取側の混在形式対応、既存eventの時系列を保つ移行、移行前後のfold結果の一致検証が必要になります。この判断をした時点の計測（2026-09-01、対象project）では606ファイル、JSON本文の合計は227,784 byteで、JSONはdoc-indexの走査対象外です。ファイル数に起因する検証時間、Git操作、ストレージなどの運用上の問題は確認されていないため、現時点では集約しません。将来、計測可能な問題が生じた場合は、ファイル数ではなく影響指標と移行時のfold結果一致を受入条件として別の変更で判断します。

### 1.6. 同一planによるagent比較

`exec trial run` は、既存planを生成し直さず、その同じ内容を複数agentへ渡して独立したworktreeで試行します。trialはSchedule eventとregisterの状態遷移を更新しないため、本来のタスクを完了・review・waitingへ進めません。

```bash
specdojo exec trial run \
  --project <project-id> \
  --plan <existing-plan-path> \
  --base <commit-before-completed-work> \
  --agent <agent-a> <agent-b> \
  --reporter-by <shared-reporter> \
  --parallel 2
```

`--base`にはcommit-ishを指定でき、省略時はHEADを使います。完了済みtodoの統合前commitを指定すると、同じplanを作業前の状態から再試行できます。指定値は完全なcommitへ解決し、実行開始時のHEADを統合済み成果の参照commitとして保存します。baseがそのHEADの祖先か、plan内のリポジトリ相対パスが起点ツリーに存在するかも事前に確認します。結果と警告は`comparison.json`の`base`へ記録され、`status`でも確認できます。planファイル自体が古い起点に存在しなくても、コマンドで指定した現在のplan内容を全trialへ渡します。

executorとreporterを組で比較する場合は、`--agent` / `--reporter-by`の代わりに次のように指定します。

```bash
specdojo exec trial run \
  --project <project-id> \
  --plan <existing-plan-path> \
  --base <commit-before-completed-work> \
  --pair <executor-a>=<reporter-a> <executor-b>=<reporter-b>
```

`--agent`だけならreporterなし、`--agent`と`--reporter-by`なら全trialで同じreporter、`--pair`ならtrialごとのreporterを使います。比較記録の`reporter_mode`にはそれぞれ`none` / `shared` / `paired`を保存します。

#### 1.6.1. 比較記録の置き場と旧記録の移行

比較記録は`execution_path/exec/trials/<項目 ID>/<comparison-id>/comparison.json`へ集約し、executorとreporterの組ごとの記録をその直下の`<trial-id>/`へ置きます。`<comparison-id>`は run ID と同じ`<UTC>-<乱数>`の形（例: `20261206T120332Z-314db765`）で、`--comparison`で指定するときもこの形にします。

旧配置の`exec/trials/<comparison-id>/trials/<trial-id>/`の記録も、`status`などで読めます。新しい置き場へは、記録の移行の入口`node node_modules/specdojo/dist/migrations/migrate-records.js --project <project-id>`の`trial-records`段（`migrate-trial-records.js`）で移します（手順は[[specdojo:plan-result-lifecycle-guide|plan・result ライフサイクルガイド]]の「既存記録の移行」）。`--dry-run`で移す先を確かめ、本番は`git mv`で移して stage まで行い、commit はしません。移した記録は旧 ID を`legacy_comparison_id`に残し、`--comparison`に旧 ID を渡しても引けます。

#### 1.6.2. 記録される項目と親検証

| 区分     | 記録する項目                                                                                                                                               |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 入力     | planと実際のpromptのSHA-256、base commitと互換性確認                                                                                                       |
| 所要時間 | executor、親検証、trial全体を分ける（親検証の時間をagent比較へ混入させないため）                                                                           |
| 実行結果 | 終了コード、変更ファイル、検証結果、executor構造化出力                                                                                                     |
| 検証件数 | executor報告と親runner実行を分ける。executorは`passed` / `failed` / `not_run` / `requires_human`と報告総数を保存し、報告件数の不足は未報告として比較できる |
| reporter | 構造化出力の成否、形式試行回数、形式再試行回数、結果、失敗理由、失敗分類（`evidence_blocked` / `invalid_output` / `invocation_failure` / `rate_limit`）    |

検証の状態のうち、`not_run` は適用される検査を実行しなかった場合、`requires_human` は sandbox 外で人が行う確認に使います。適用外の検査は `not_applicable` と理由を検証結果へ記録します。

`pipeline.parent_validations`が設定されている場合、trialも通常のpipelineと同様にexecutor成功後・reporter起動前に各worktreeで親検証を実行します。結果は`source: runner`としてevidenceへ追記され、失敗したtrialは採用可能な`succeeded`になりません。executorが失敗して親検証へ進めなかった場合も`parent_validation.status: not_run`として比較記録と`trial status`に表示します。これにより、採用前に親検証の不足を確認できます。

#### 1.6.3. 採点と採用

判断の質、文章の質、範囲の遵守は機械指標と混ぜず、`exec trial rate`で1〜5と注記を記録します。

```bash
specdojo exec trial status --project <project-id> --comparison <comparison-id>
specdojo exec trial rate \
  --project <project-id> \
  --comparison <comparison-id> \
  --trial <agent> \
  --judgment-quality 4 \
  --writing-quality 3 \
  --scope-adherence 5 \
  --notes "human review notes"
```

評価後は成功したtrialを1つだけ採用します。`adopt`は選択したbranchを現在branchへmergeし、残りのworktreeとbranchを破棄します。現在の作業ツリーでmergeが進行中のときは、そのmergeに触れずに止まります。採用前に`trial status`の親検証状態とexecutorの報告総数・`not_run`件数・`requires_human` 件数を確認します。それぞれの理由は`comparison.json`の`executor.validations`で確認できます。破棄後も中央の比較記録とagent別evidenceは残ります。どれも採用しない場合は`discard`を使います。

```bash
specdojo exec trial adopt \
  --project <project-id> \
  --comparison <comparison-id> \
  --trial <agent>

specdojo exec trial discard --project <project-id> --comparison <comparison-id>
```

1回の比較だけでは`.specdojo/agent-members.yaml`を自動変更しません。人が客観指標と主観評価を確認し、複数タスクで傾向が再現した場合にpriorityやcapabilitiesを更新します。この判断方針も比較記録の`agent_selection`へ保存されます。

agent起動時はhook由来の`GIT_DIR`などを継承せず、各trialのcwdからGit repositoryを解決します。trial前後でagent worktreeのHEADまたは監視対象のlocal configが変化した場合、そのtrialは`agent-git-state-write:`で失敗し、採用対象になりません。別worktreeで行われたrunnerの遷移commitと、runnerが作成したbranchの表示用metadataは検知対象に含めません。local configは全worktreeで共有するため、並行の作業で変わる追跡branchの作成・削除とremoteの追加（`git remote add`）も含めません。hook・別名・利用者名・URLの書き換え・既存のremoteの変更など、それ以外の変化は検知します。共有のbranchとtagの移動、agent worktreeから積まれたstash、hookのファイル、global configの変化も同じく検知します。止める基準と、並行の作業と見分けられずに残る範囲は、[[specdojo:exec-config-guide|exec設定ガイド]] の「親 runner が実行する設定と Git 状態の変更ガード」を正本とします。通常のexec runでも同じ基準です。

## 2. 中断・訂正・再実行

実行が途中で止まった場合、完了判定そのものを訂正する場合、利用制限で中断した場合の戻し方を扱います。この章のコマンドは、実行の種類で次のように使い分けます。

- schedule のタスク: `exec resume`・`exec unblock`・`exec release`・`exec cancel`・`exec reopen` で、exec のイベントを記録して状態を戻します。
- register の項目: exec のイベントを持たないため、上の 5 つは使えません。止まった run は「register実行の再開」の `exec run --register <PJR-ID> --worktree --resume` で再開し、破棄して最初からやり直すときは `--resume` の代わりに `--force-restart` を付けます。項目の状態の訂正や中止は、`register reopen`・`register reject` などの登録簿のコマンドで行います。

止まった原因の調べ方と利用制限の扱いは、どちらの実行にも共通します。

### 2.1. Git状態変更を検知した場合の復旧

`agent-git-state-write:`が出た場合、またはhook内のテストが実repositoryを変更した疑いがある場合は、そのworktreeを統合せず保持して原因を確認します。最初に`git rev-parse --git-common-dir`で全worktreeが共有するrepositoryを特定し、`git config --local --list --show-origin`で`core.bare`とfixture用identityの混入を記録します。`git status`が`fatal: this operation must be run in a work tree`となる場合は、repositoryの管理者が影響範囲を確認したうえで共有repositoryに対して`git config --local core.bare false`を実行します。`user.name` / `user.email`は`git config --local --get-all <key>`で値を確認し、事故で追加された値だけを`git config --local --unset-all <key> '<value-regex>'`で除去します。正当なlocal設定を一括削除してはいけません。最後に`git status`と`git fsck`でrepositoryが復旧したことを確認します。

`fields=HEAD`の場合は`git reflog`、`git log --oneline --decorate <起動前HEAD>..HEAD`、`git show --stat <commit>`で混入commitと変更前HEADを特定します。`git fetch origin`後に`git branch -r --contains <commit>`と`git tag --contains <commit>`を確認し、remote branchまたはtagへ到達していないことを確定してから破棄します。成果が不要なら対象exec / trial worktreeを破棄し、未統合branchを削除します。必要な成果が含まれる場合は、汚染branchを直接mergeせず、許可対象のファイル差分だけを新しいworktreeへ適用してrunner管理のcommitとして取り込みます。remoteへ到達済みの場合は履歴を書き換えず、管理者がrevertと関係者通知を行います。共有済み履歴のresetやforce pushは行いません。

`fields`に`branches`・`tags`・`stash`・`hooks`・`global-config`がある場合は、resultの申し送りに記録された対象から確かめます。人の操作や依存の更新など並行の作業が原因と分かった場合は、戻さずに`--resume`で再開します。agentによる変更は、次のように戻してから再開します。

| フィールド         | 確かめ方                                                               | 戻し方                                                                                                                                      |
| ------------------ | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `branches`・`tags` | 申し送りの前後のcommitと`git reflog show <branch>`で動かした操作       | 管理者が`git update-ref <ref> <変更前のcommit> <現在のcommit>`で戻す。checkout中のbranchはそのworktreeで`git reset --keep <変更前のcommit>` |
| `stash`            | `git stash list --format='%H %gs'`で申し送りのentry                    | worktreeへ戻す変更なら`git stash apply <commit>`で戻し、entryは位置を確かめて`git stash drop`で除く                                         |
| `hooks`            | `git rev-parse --git-path hooks`の置き場にある申し送りのファイル       | hookの管理ツールで入れ直す（`npx lefthook install`など）。管理外のファイルは内容を確かめて除く                                              |
| `global-config`    | 値を記録しないため、利用者が`git config --global --list --show-origin` | 利用者が意図しない設定を`git config --global --unset`で除く                                                                                 |

### 2.2. blockedタスクの復帰

`blocked` は人の判断や外部対応が必要な障害を表します。状況に応じて次のコマンドを使います。

オーケストレーターが行う `release` などは `--by specdojo-orchestrator` で記帳できます。`exec` の `--by` は、名簿の人・agent と、`register` と同じ予約 actor（`SpecDojo`・`specdojo-orchestrator`・`night-orchestrator`）を受け付けます。`coordinator-orchestrator` は `register` 専用で、`exec` の `--by` では拒否します。

| 状況                                                                                    | コマンド                                         | 結果                                                               |
| --------------------------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------ |
| 中断で `doing` のまま                                                                   | `exec resume`                                    | 既存 worktree 上で継続                                             |
| pipeline の reporter で `blocked`                                                       | `exec resume --task <id>`                        | executor evidence から再開                                         |
| reporter・統合段で `blocked`、または中断で `doing` の pipeline を executor からやり直す | `exec resume --task <id> --resume-from executor` | 既存 worktree と変更を引き継ぎ、executor → reporter → 統合を再実行 |
| pipeline の統合段で `blocked`                                                           | `exec resume --task <id>`                        | 統合だけ再開（「統合段だけの再開」を参照）                         |
| 障害を解消し同じ試行を続ける                                                            | `exec unblock`                                   | `blocked -> doing`                                                 |
| 試行を破棄して最初からやり直す                                                          | `exec release`                                   | `blocked -> todo`                                                  |
| 着手前のタスクを恒久的に中止する                                                        | `exec cancel`                                    | `todo -> cancelled`                                                |

`release` は `doing` / `blocked` の試行を破棄して `todo` に戻します。`cancel` は `todo` のタスクを終端状態にする操作です。

executor / reporter pipeline では、run ごとの `<execution_path>/runs/<出どころ>/<項目 ID>/<run ID>/pipeline-state.json` に各段（executor / reporter と、runner が担う統合段 `integrate`）の状態、agent、試行回数、evidence / result 参照を保存します。executor 中断の block event は `pipeline_stage=executor`、reporter 失敗は `pipeline_stage=reporter`、統合失敗は `pipeline_stage=integrate` を持ち、いずれも `pipeline_state_ref` から同じ run を再開します。`exec resume --task <task-id>` は state に応じて未完了の段から再開し、完了済みの agent 段を重複実行しません。

成果物の不足を executor に直させる場合は `exec resume` に `--resume-from executor` を付けます。この指定には `--task` が必要で、`--due` とは併用できません。

使えるのは、次のどちらかで止まった pipeline です。

- executor が `succeeded` で、reporter が未完了のもの、または統合段（commit・検査・merge）で止まったもの。
- executor の報告を未完了（`completion_status: incomplete`）として、runner が executor の段で止めたもの。approach の必須項目（`condense_records` など）を欠いた報告を含みます。

次の場合は、理由を表示して停止します。

- 統合が成功済みの run、一部のリポジトリを統合済みの run、exec branch が merge 済みの run。統合済みかどうかは、記録（`integrate.repos` の `merged`）と Git の状態の両方で確かめます。変更の無いプロダクト（`unchanged`）と、`branch-only` で保持しただけのプロダクトは、統合済みに数えません。
- worktree が merge の途中の run（中止すると stage 済みの変更を失うため）。
- executor が未成功の run（上の未完了として止めたものを除く）、pipeline 以外の run。
- `--resume-from` に `executor` 以外の値を指定した場合。

再開したときの runner の動作は次のとおりです。

- 既存 run の executor の試行回数を増やします。`blocked` からの再開は `unblock` イベントを記録します。
- 統合段から戻す場合は、executor を起動する前に、統合先（project は root の現在ブランチ）を exec branch と worktree へ取り込みます。統合先で直した不具合を、worktree で `git merge` せずに受け取れます。
- 未 commit の変更と run の記録は取り込みの前に控えて戻します。戻せない場合は、取り込み前へ戻して停止します。

統合段で止まったときの block 理由と result には、失敗した操作のメッセージと、次の操作の 2 つの選択肢（この再開と、統合だけの再試行の `exec resume --task <id>`）が残ります。

停止後に plan の指示を補う場合は、次の手順で再開します。

1. `specdojo exec worktree status --project <project-id> --task <task-id>` で残っている worktree を確認する。
2. その worktree の `<execution_path>/runs/<出どころ>/<項目 ID>/<run ID>/plan.md` を編集し、追加の指示と、変更の理由・再開までの経緯を result の申し送りへ残す指示を書く。
3. `specdojo exec resume --project <project-id> --task <task-id> --resume-from executor`（登録簿の場合は `specdojo exec run --project <project-id> --register <id> --worktree --resume --resume-from executor`）を実行する。root で plan を生成し直さず、worktree にある編集済み plan を executor と reporter へ渡す。既存の成果物と未コミット変更も引き継ぎ、統合時には直した plan がコミットに含まれて元の plan で上書きされずに履歴に残る。
4. 再開後の result で経緯と検証結果を確認する。pipeline の executor は result を直接編集せず、報告の `handoff` に経緯を記載し、reporter と runner が result へ反映する。

stage agent を明示する場合は次のように指定します。片方を省略すると、その stage は要件と優先度から自動選択されます。

```bash
specdojo exec resume \
  --project <project-id> \
  --task <task-id> \
  --executor-by <executor-nickname> \
  --reporter-by <reporter-nickname>
```

executor 段から再開するとき（`--resume-from executor` を付けた再開、または executor 段で止まったタスクの再開）に `--executor-by` で現在の claim の持ち主と異なる executor を指定すると、実行前に元の actor の `release` イベントと新しい executor の `claim` イベントを記録して claim を新しい executor へ移し、完了時の `complete` イベント（および中断時の `block` イベント）も新しい executor で記録します。`--executor-by` を省略した場合や同じ executor を指定した場合は既存の claim を維持します（`doing` はそのまま継続し、`blocked` は `unblock` イベントで `doing` に戻します）。reporter 段や統合段のみを再開する場合は既存の claim を維持します。

```bash
specdojo exec release \
  --project <project-id> \
  --task <task-id> \
  --by <actor>

specdojo exec refresh --project <project-id>
```

調査用 worktree も即座に破棄したい場合だけ `--reset-worktree` を付けます。

```bash
specdojo exec release \
  --project <project-id> \
  --task <task-id> \
  --by <actor> \
  --reset-worktree
```

`--reset-worktree` は、未commitの変更と未統合の commit を退避してから worktree と exec branch を破棄します。失敗で残った worktree のある task を次に claim して実行するときも、同じように退避してから破棄します。退避の扱いは [[specdojo:exec-worktree-guide|exec worktree運用ガイド]] の「破棄前の退避」を参照してください。

他の actor が claim した task を戻す場合、人は `--force` を使えます。`specdojo-orchestrator` も、claim に記録された runner PID の終了を CLI が確認できる場合に限って `--force` を使えます。実行中の run や判定情報のない旧 claim、読めない lock がある場合は拒否されます。拒否理由を確認し、人の `--force` に引き継ぎます。詳細な判定条件とイベント記録は [[specdojo:command-reference-exec|CLIコマンドリファレンス（exec）]] を参照してください。

#### 2.2.1. 人が unblock するときの続行と引き取り

`exec unblock` を人が実行しても、claim の持ち主は変わりません。claim の持ち主は `claim` イベントの actor で、`note` やほかの actor の `unblock` では移りません。人が障害を取り除いて agent の run を続けさせる場合と、人が自分で直して完了させる場合は、`--take-over` の有無で区別します。

| 意図                                 | コマンド                                                      | claim の持ち主            | その後                                                                                  |
| ------------------------------------ | ------------------------------------------------------------- | ------------------------- | --------------------------------------------------------------------------------------- |
| agent の run を続けさせる            | `exec unblock --task <id> --by <human> --msg ...`             | 元の actor（agent）のまま | `exec resume --task <id>` が元の agent で再開し、runner の `complete` / `block` も通る  |
| 人が引き取り、自分で直して完了させる | `exec unblock --task <id> --by <human> --msg ... --take-over` | unblock した人            | 人が `exec complete --task <id> --by <human>` で完了させる。agent の run は完了できない |

`--take-over` は roster の `type: human` の actor だけが使えます。`--take-over` の `unblock` イベントは `take_over=true` を持ち、pipeline の再開情報（`pipeline_stage` など）を引き継ぎません。claim の持ち主を確かめるには `exec status --state doing` を使います。`by` 列と `--by` の絞り込みは claim の持ち主を表します。

### 2.3. 完了済みタスクをtodoに戻す

完了条件を満たしていないのに `complete` した場合など、完了判定そのものを訂正するときは `exec reopen` を使います。単に追加作業が発生した場合は、完了履歴を訂正せず新しい schedule task として計画します。

```bash
specdojo exec reopen \
  --project <project-id> \
  --task <task-id> \
  --by <human-actor> \
  --msg "completion criteria unmet"

specdojo exec refresh --project <project-id>
```

`reopen` は `reopen` event を追記し、`done -> todo` へ遷移させます。対応する `complete` event は削除しないため、「一度完了と判断した後、理由を記録して再開した」という履歴が残ります。

次の条件をすべて満たす必要があります。

- 対象が schedule に存在する task で、現在の状態が `done` です。
- `--task`、`--by`、`--msg` を明示します。
- `--by` が `pm-members.yaml` で `type: human` の member です。
- 対象に依存する後続 task に `doing`、`blocked`、`done` がありません。

後続 task も完了済みの場合は、依存グラフの下流から順に `reopen` します。後続 task が `doing` / `blocked` の場合は、先に同じ試行を完了させるか、`exec release` で `todo` に戻します。これにより、完了していない依存先を前提に後続 task が進行・完了している状態を防ぎます。

`reopen` は過去 run の plan・result、成果物、Git 履歴を変更・削除しません。完了済み plan は同じ run ディレクトリに残り、次の `exec run` が新しい run を作ります。`exec plan --task` は新しい run を作らず、固定の名前の run（`fixed`）の plan を上書きします。同じ run の続きは `exec resume` で再開します。

`todo` に戻した後、Schedule の進捗として再度記録するには `claim`、`run`、`complete` を明示的に行います。

```bash
specdojo exec claim --project <project-id> --task <task-id> --by <actor> --msg "rerun"
specdojo exec run --project <project-id> --task <task-id>
specdojo exec complete --project <project-id> --task <task-id> --by <actor> --msg "rerun done"
```

### 2.4. 完了済みタスクの再実行

完了済み（`done`）タスクをやり直す場合は、既定の軽量実行でそのまま実行します。状態イベントは追加されず、変更は作業ツリーに残ります。

```bash
specdojo exec run --project <project-id> --task <task-id>
```

完了判定を取り消す場合と、追加作業だけが必要な場合の扱いは「完了済みタスクをtodoに戻す」を参照してください。

### 2.5. レートリミット対応

AI モデルの rate limit に達した場合、`exec run` は `.specdojo/exec-defaults.yaml` の `rate_limit_policy` に従います。

| 状況                             | 代表対応                                                                 |
| -------------------------------- | ------------------------------------------------------------------------ |
| 別 provider / agent の候補がある | 次候補へ切り替え、独立した Ready task は継続する                         |
| reset / retry-after を取得できる | 再開時刻と worktree を保持し、`exec resume --due` または `--task` で再開 |
| 時刻不明で明示 cooldown がある   | 設定済み cooldown から再開時刻を記録する                                 |
| 時刻不明で cooldown もない       | 時刻を推定せず、通常の blocked として人に委ねる                          |
| `quota_exhausted`                | 自動再開せず、別 provider が無ければ人に委ねる                           |

再開時刻（due）が記録されたタスクは、一括で再開する `exec resume --due` と、指定したタスクを即時再開する `exec resume --task <task-id>` の両方を利用できます。定時実行による自動復旧には `--due` を使い、個別の動作確認や手動での早期再開には `--task` を選ぶことができます。

定時起動する場合は routine から `job-exec-resume` を参照します。due 判定と `blocked -> doing` の確保は scheduler lock 内で行われるため、多重起動でも同じ task を重複実行しません。詳細は [[specdojo:routine-operation-guide|routine運用ガイド]] を参照してください。

```yaml
id: rtn-exec-limit-resume
enabled: true
interval: 15m
action:
  kind: job
  job: job-exec-resume
  inputs:
    parallel: "2"
```

延期 task の再開に続けて Ready task も自動実行したい場合は、`job-exec-resume` と `job-exec-auto` を別 routine に分けず、`job-exec-cycle` を使います。再開 → doc-index 再構築 → 古い track の再生成 → 状態再計算 → `--auto` loop を単一の project 実行ロック内で順次実行するため、実行順が routine ファイル名順や cron 時刻差に依存せず、step 間に手動実行・別 routine・CI が割り込みません。

track の再生成では、`exec validate` の警告と同じ鮮度判定を使います。`sch-track-<track>.yaml` がないか、`sch-strategy-<track>.yaml` の更新時刻が track より新しい場合だけ、`schedule build --track <track> --force` を実行します。再生成が不要ならコマンドも追加ログも発生しません。再生成に失敗した場合は、古い track のまま Ready task を選ばず cycle を停止します。単発の `exec run` と `exec refresh` は自動再生成しません。再開対象が再延期されても、依存しない Ready task の実行は継続します。詳細は [[specdojo:routine-operation-guide|routine運用ガイド]] の順次実行（exec-cycle）を参照してください。

provider別の `max_concurrency` や agent 選択は [[specdojo:exec-config-guide|exec設定ガイド]] を参照します。

指名した executor / reporter が provider API やローカル LLM へ接続できず、`connection_error_detection` に一致した場合は、対応する fallback 指定があれば1回だけ切り替えます。この判定は `--on-rate-limit` とは独立しているため、rate limit を `stop` または `wait` にしていても接続不能時の fallback は働きます。fallback 未指定時は通常の失敗として停止します。

### 2.6. executor / reporter pipelineの実行と復旧

`agent_pipeline` を持つ phase のタスクは、executor（成果物の編集と検証）と reporter（evidence から result を構成）の 2 stage で実行されます。実行コマンドは従来と同じで、stage の agent を固定したい場合だけ `--executor-by` / `--reporter-by` を足します。

```bash
specdojo exec run --project <project-id> --task <task-id> --worktree
```

schedule に `agent_pipeline` を持たない plan（`exec plan --deliverable <localId> --mode review` で生成した review plan など）は、`exec run --plan` または `exec run --deliverable` に `--executor-by` / `--reporter-by` を足すと同じ 2 stage で実行します。片方だけ指定した場合、もう一方は `stage_role` による自動選択で決まります。reporter が scaffold 済みの result を記入するため、`--plan` では frontmatter に `task_id` を持つ plan が必要です。`--by` に `stage_role` を持つ pipeline 用 agent を指定すると、result 未記入の blocked にはせず、`--executor-by` / `--reporter-by` を使うよう案内するエラーで実行前に拒否します。

```bash
specdojo exec run --project <project-id> --plan <execution_path>/runs/<出どころ>/<項目 ID>/<run ID>/plan.md \
  --executor-by <executor-nickname> --reporter-by <reporter-nickname>
```

新規 run の plan・result・evidence・ログ・state は `<execution_path>/runs/<出どころ>/<項目 ID>/<run ID>/` に残ります。出どころは `register`・`schedule`・`job` です。停止位置と再開可否はここを見て判断します。

旧配置の `<execution_path>/exec/evidence/<task-id>/<run-id>/` に checkpoint がある run は、`--resume`（`--resume-from executor` を含む）後も同じ run ID とディレクトリへ記録を続けます。executor を再実行すると、前回の state・evidence・ログを同じ場所の `*.attempt-N.*` に退避します。統合では result の配置にかかわらず現在の run の記録を commit します。commit 対象から外した別 run の記録は、ほかの許可外の変更とともに標準出力と `integrate.log` に一覧を表示します。

| ファイル                                                              | 確認できること                                                                                 |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `pipeline-state.json`                                                 | 各 stage の状態（`succeeded` / `failed` / `rate_limited`）・actor・試行回数                    |
| `evidence.json`                                                       | executor の変更ファイル、diff サマリ、検証結果、最終メッセージ、executor / reporter のログ参照 |
| `executor.log`                                                        | executor の出力抜粋（秘匿値は伏せ字化、64KiB で切り詰め）                                      |
| `reporter-attempt-<n>.stdout.log` / `reporter-attempt-<n>.stderr.log` | 失敗した reporter の形式試行別の生出力（秘匿値は伏せ字化、各ストリーム 64KiB で切り詰め）      |
| `integrate.log`                                                       | checkpoint・統合段の commit / merge 失敗の stdout / stderr 全文（秘匿値は伏せ字化）            |

reporter への入力と result の作り方は次のとおりです。

- reporter への入力: plan、runner 管理記録を除いた `evidence.json` の変更一覧、文章項目と対応づけ用パスだけの出力スキーマです。agent ログは人が調査するための参照先で、reporter には渡りません。
- result の機械生成: 変更パス・`outcome`・`block_reason` は、runner が evidence から生成します。
- blocked の条件: executor または親 runner の検証に failed / `not_run` があれば blocked です。

判定の詳細は次に従います。

- `not_run`・`not_applicable`・`requires_human` の判定（親 runner の結果で満たす場合、適用外と確定する条件、申し送りへの追記）と reporter に渡す情報: [[specdojo:exec-config-guide|exec設定ガイド]] の「evidence とログの引き渡し方針」を正本とします。
- 変更ファイルの種類による適用条件: 共通規約の検査表に従います。

runner は、形式の検査を通った reporter の出力から result を描画し、書き込む前に統合の前の検査（`Result Markdown notation violation before commit`）と同じ markdownlint の規則で検査します。規則はリポジトリの markdownlint の設定、なければ SpecDojo の既定です。リポジトリに `packages/docs-lint` か、導入した `@specdojo/docs-lint` の独自の規則（中国語の字体の MD061、文書サイトが属性と読む行末の `{...}` の MD062、文書サイトの組み立てを止めるタグの MD063）があれば、`lint:md` と同じくそれも加えます。違反があれば、描画した行・規則・内容を示して reporter に書き直させます。書き直しは出力形式エラーの再実行と同じ枠（最大3回）で数え、上限まで直らなければ reporter を `failed` にし、違反の行と規則を理由に残します。markdownlint がない環境では、統合の前の検査と同じくこの検査を省きます。

失敗理由の要約だけでは原因が分からない場合は、記録済み `evidence.json` の `log_refs` から stdout / stderr を個別に確認します。ログは Git 管理対象の evidence ディレクトリにありますが、失敗中の worktree では未コミットのため、`--force-restart` などで破棄する前に確認します（詳細は [[specdojo:exec-config-guide|exec設定ガイド]] の `evidence とログの引き渡し方針`）。

stage 別の失敗と対応は次のとおりです。登録簿の項目では `exec resume` と `exec release` を使えないため、右の列のコマンドを使います（詳細は「register実行の再開」）。

| 失敗                                | 状態の見え方                                                                                         | schedule のタスクの対応                                                                                                                                                        | register の項目の対応                                                                                                         |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| executor の異常終了                 | executor が `failed`、reporter は `pending`                                                          | 原因を解消し `exec resume --task <task-id>` で executor から継続、または `exec release` でやり直す                                                                             | `failed` は `--resume` で再開できない。原因を解消し `exec run --register <PJR-ID> --worktree` で最初から実行する              |
| executor の rate limit              | executor が `rate_limited`、block に再開時刻                                                         | `レートリミット対応` と同じ（`exec resume --due`）                                                                                                                             | 再開時刻を過ぎてから `exec run --register <PJR-ID> --worktree --resume` で executor から再開する                              |
| reporter のプロセス失敗             | executor が `succeeded`、reporter が `failed`                                                        | `exec resume --task <task-id>` で reporter から再開する                                                                                                                        | `exec run --register <PJR-ID> --worktree --resume` で reporter から再開する                                                   |
| reporter の出力形式・記法エラー     | reporter を最大3回再実行した後に `failed`                                                            | 同上（executor は再実行されない）                                                                                                                                              | 同上（executor は再実行されない）                                                                                             |
| 親 runner の検証失敗                | evidence の `source: runner` が `failed`                                                             | 原因を解消し `exec resume --task <task-id>` で reporter を再開する（親検証だけ再実行される）                                                                                   | 原因を解消し `exec run --register <PJR-ID> --worktree --resume` で reporter を再開する（親検証だけ再実行される）              |
| evidence の機械判定が blocked       | result が `blocked` になり `block_reason` に理由が残る                                               | 理由を読み、成果物側の不足は `exec resume --task <task-id> --resume-from executor` で executor に直させる                                                                      | 理由を読み、成果物側の不足は `exec run --register <PJR-ID> --worktree --resume --resume-from executor` で executor に直させる |
| commit / merge / 撤去の失敗         | executor・reporter が `succeeded`、統合が `failed`                                                   | `exec resume --task <task-id>`（「統合段だけの再開」を参照）                                                                                                                   | `exec run --register <PJR-ID> --worktree --resume`（「統合段だけの再開」を参照）                                              |
| review 中の対象の変更               | verdict が `changed-during-review`、result が `blocked`                                              | 再開できない。`exec release` の後に最初から実行する（[[specdojo:review-guide\|レビューガイド]] を参照）                                                                        | 対象外（`mode: review` のタスクだけで起きる）                                                                                 |
| 後ろに人の確定がない未充足の review | verdict が `incomplete`、result が `blocked`、`block_reason` に直す点（`fix=`）と次の操作（`need=`） | 未充足を直し、`exec release` の後に review を最初から実行する。直す作業が収まらなければ `specdojo register add` で起票する（[[specdojo:review-guide\|レビューガイド]] を参照） | 対象外（schedule の `mode: review` のタスクだけで起きる）                                                                     |

YAML の表示のページ（同じ階層の `generated/<名前>.md`）は git の管理外で、worktree の準備のときに作られます。親 runner は親検証の前に、ページより新しい YAML、または変更した YAML でページがまだ無いものがあれば、worktree で `specdojo build --only yaml-pages` と同じ生成を流してページを作り直します。executor が変えた YAML も、再開で統合先から取り込んだ YAML も対象です。YAML を変えない run では作り直しません。作り直しが失敗した場合は、変えた YAML と生成の出力を `yaml-pages` の `failed` として記録し、親検証の失敗として扱います。`lint-md-changed`・`lint-fm-changed` は、変えた YAML の表示のページも検査の対象に含めます。ページは commit の対象に入りません。

`test-unit`・`test-integration` に `related: true` を設定した場合（[[specdojo:exec-config-guide|exec設定ガイド]] の `pipeline.parent_validations`）、親検証は変更に関係するテストだけを流すため、依存を辿れない見逃しが統合先に入り得ます。流さなかったテストは evidence の `test_selection.omitted_tests` で確かめられます。全件は次のとおり run の外で流し、失敗したら原因の run を `test_selection` で探して直します。

1. 夜間: 統合先の checkout で `npm run test:integration` を流します（単体テストも含めるなら `npm test`）。routine や cron など定期の実行に載せ、結果を朝に確かめます。
2. リリースの前: `npm run check:release` を流し、全件が通ってからリリースの手順へ進みます。`related: true` を設定していない場合も同じです。

reporter で止まったタスクは、同じ claim のまま reporter だけを再開できます。再開時は `pipeline-state.json` と executor evidence の task ID / run ID の一致を確認し、一致しない場合や欠損している場合は evidence を再利用せず、新しい run として executor から実行し直します。保存済みの親 runner 検証だけが失敗している場合は、現在の worktree でその固定許可リスト検証を再実行し、結果を evidence へ反映してから reporter を起動します。`source: executor` の検証失敗は成果物側の記録なので、この経路では再評価しません。

```bash
specdojo exec resume \
  --project <project-id> \
  --task <task-id> \
  --reporter-by <reporter-nickname>
```

#### 2.6.1. 統合段だけの再開

executor と reporter が成功した後の commit・merge・worktree 撤去で止まった run は、`pipeline-state.json` の `integrate` 段から統合だけを再開します。worktree は統合が完了したときにだけ撤去されるため、reporter 成功済みの worktree が残っていれば統合は未完了です。

- schedule のタスク: `exec resume --task <task-id>`
- register の項目: `exec run --register <PJR-ID> --worktree --resume`

統合の失敗の理由に stage の控え（`staged.patch`）の場所が出ているときは、再開の前に控えを戻します。手順は [[specdojo:exec-worktree-guide|exec worktree運用ガイド]] の「stage の控えが残って止まった場合」を参照してください。

再開したときの動作は次のとおりです。

- 成果物: agent を起動せず、worktree に残っている成果物と記入済み result をそのまま統合します。
- 前回の merge が完了している場合: exec branch を再 merge せず、残りの worktree 撤去と完了の記録だけを行います。完了の記録は、schedule では runner が残した lifecycle 差分を確認したうえでの `exec complete`、register では `register review` です。
- 複数リポジトリの場合: 統合先へ取り込み済みのプロダクトを merge し直さず、失敗したリポジトリから統合を続けます。
- register の統合先の取り込みと再検証: 「register実行の再開」の取り込みの順に従います。
- register の項目の状態: 再開の開始時に `in-progress` へ戻り、成功なら `review`、失敗なら `waiting` へ遷移します。再試行の成否は登録簿の状態とイベントに残ります。
- 統合段の記録: 開始と失敗を `pipeline-state.json` の `integrate` に記録します。通常実行の成功時は `integrate.status=succeeded`、失敗時は `failed` と block event の `pipeline_state_ref` が残ります。

### 2.7. register統合後のreviewと自動close

`sync.enabled: true` の project では、runner の状態遷移と検証済みの個票編集は register の専用ブランチへ commit・push します。exec の commit には個票・イベントを含めず、成功後に専用ブランチ（register、exec-events の順）を呼び出し元へ取り込んでから post-review を始めます。転送・競合・復旧の扱いは [[specdojo:register-operation-guide|登録簿運用ガイド]] の専用ブランチの節を参照してください。未設定の場合は従来の記帳経路を使います。

register の worktree 実行では、`--post-review` を付けると、成果を統合した後に読み取り専用の review pipeline を実行できます。review executor は `--review-by` で変更できます。reporter は `stage_role: reporter` の候補から選び、edit pipeline で `--reporter-by` を指定している場合は同じ reporter を使います。

```bash
specdojo exec run \
  --project <project-id> \
  --register <PJR-ID> \
  --worktree \
  --post-review
```

毎回有効にする場合は `.specdojo/exec-defaults.yaml` の `run.register_post_review` を使います。設定の既定と review executor の既定は [[specdojo:exec-config-guide|exec設定ガイド]] の「register の難易度別振り分け」にある `run.register_post_review` の説明を正本とします。post-review は統合後の差分を対象にするため、in-place 実行では利用できません。

review executor は、個票の完了条件、edit plan/result、executor evidence の検証結果、統合 commit の差分を照合します。成果物や個票を変更すると runner が `incomplete` として扱います。runner は verdict と個票の種類から次の遷移を行い、review executor を actor、review result の判断根拠を reason として register event に残します。

| 個票の種類   | verdict                                                     | 遷移                                 |
| ------------ | ----------------------------------------------------------- | ------------------------------------ |
| todo / issue | `complete` / `complete-with-findings`                       | `done` へ close                      |
| todo / issue | `incomplete`                                                | `waiting`                            |
| その他       | `complete` / `complete-with-findings`                       | `review` のまま（自動 close しない） |
| すべて       | `incomplete`、review 失敗、未対応の verdict                 | `waiting`                            |
| すべて       | 完了の verdict だが、個票の「作業内容」の表が実績に合わない | `waiting`                            |

post-review をやり直すと、前の未完了の post-review の `result.md` は `superseded` になり、未 commit の記録とともに、やり直した post-review の記帳の commit に入ります。

「作業内容」の表の検査は、完了の verdict のほかの行より優先します。`_TODO_` が残る行、または状態が `done` でなく理由が「メモ」にない行があると、実績に合わないと判定します。

SpecDojo package 自身の `src/`・`tools/`・`package.json`・lock file を変更した項目は、統合済みでも実行中の親プロセスが新しい runner コードを読み直せません。この場合、verdict が完了でも自動 close せず `review` に残します。新しいプロセスで実際の `exec run` を smoke test し、人が close してください。

### 2.8. register実行の再開

親検証や統合で止まって `waiting` になった run は、保存済みの `evidence.json` も plan・result・`pipeline-state.json` とともに統合先の wait commit に含めます。これにより、waiting の間もほかの commit の push が記録不足で止まりません。CI と push hook は同じ `exec validate --records-only` の条件で記録の配置と揃いを検査し、統合後も必須記録の欠落をエラーにします。この検査の合格は run の完了を意味せず、再開する段は state と evidence で判断します。

register 実行を worktree モードで executor/reporter パイプラインとして走らせた場合、途中で止まった run は止まった段から再開できます。register 実行は exec events を持たないため、再開は `exec resume` ではなく `exec run --register` の `--resume` で行います。

```bash
specdojo exec run \
  --project <project-id> \
  --register <PJR-ID> \
  --worktree \
  --resume
```

再開する段は、対象 worktree に残っている最新 run の `pipeline-state.json` から自動的に決まります。指定するオプションはどの段でも同じです。

| 再開段      | 対象の状態                                         | 実行する内容                                                        |
| ----------- | -------------------------------------------------- | ------------------------------------------------------------------- |
| `executor`  | executor が `running` / `rate_limited` / `blocked` | 同じ plan/result と既存 worktree を使い、新しい checkpoint で再実行 |
| `reporter`  | executor が `succeeded`、reporter が未完了         | reporter だけを起動し、成功後に統合まで進む                         |
| `integrate` | executor と reporter が `succeeded`、統合が未完了  | 統合だけ行う（「統合段だけの再開」を参照）                          |

親検証や統合の失敗を executor に直させる場合は、reporter 段で止まった run、または統合段（commit・検査・merge）で止まってどのリポジトリも統合していない run に `--resume-from executor` を指定します。worktree の成果と plan/result は保持され、executor を新しい checkpoint で再実行します。通常の `--resume` は引き続き state が示す段から再開します。

```bash
specdojo exec run \
  --project <project-id> \
  --register <PJR-ID> \
  --worktree \
  --resume \
  --resume-from executor
```

申し送りだけでは足りない指示（直す順番、触れてはいけない範囲など）を executor へ渡す場合は、`--resume-note <text>` を足します。plan を手で編集したりスクリプトで書き換えたりせずに、run の plan の共通規約の参照の前へ `## 再開の指示（<日時>）` の節を入れて executor を再開します。繰り返し指定すると 1 つの節に並び、足した指示と日時は `pipeline-state.json` の `resume_notes` に残ります。`--resume-from executor` を伴わない場合や、`--register` の ID が 1 件でない場合は、起動の前にエラーで止まります。

```bash
specdojo exec run \
  --project <project-id> \
  --register <PJR-ID> \
  --worktree \
  --resume \
  --resume-from executor \
  --resume-note "個票の完了条件 3 の文書を先に直す" \
  --resume-note "src 配下は変えない"
```

強制した executor の prompt には、保存済み evidence にある失敗した親検証の ID と要約を申し送ります。保護機構の block から通常どおり executor を再開する場合は、保存済みの block 理由を申し送ります。worktree が無い run と再開できない run は、register の状態と既存成果を変えずに拒否します。

executor のプロセス結果は、親 runner 検証を始める前に `executor.log` と `evidence.json` へ保存し、`pipeline-state.json` の executor を `succeeded` へ更新します。親検証中にプロセスが中断した場合、`--resume` は保存済みの executor evidence を再利用し、不足している親検証を実行してから reporter へ進みます。agent 実行中の中断で executor が `running` のまま残った場合は、未コミット成果を含む既存 worktree を破棄せず、同じ plan/result を入力に executor から再実行します。`--executor-by` / `--reporter-by` を省略した場合は state に記録された各 agent を引き継ぎます。

どの段から再開する場合も、runner は親検証または agent の起動より前に、統合先ブランチの最新を exec branch と worktree へ merge commit で取り込みます。これにより、waiting の間に統合先で直した不具合、人が統合先へ適用した保護対象設定、専用ブランチへ入った個票の記録が、再開時の executor と親検証へ反映されます。merge 済みで worktree の撤去だけが残っている統合再開では取り込みを行いません。

取り込みは次の順に進みます。

1. 登録簿の専用ブランチ（`sync`）を有効にした project では、先に専用ブランチを統合先へ取り込みます。統合の段の個票の公開も、最新の個票を基準に 3 方向で合わせます。
2. 統合先を取り込みます。複数リポジトリの project では、宣言順に各プロダクトの統合先（`integration_branch`、未指定なら現在のブランチ）、最後にプロジェクトの統合先の順です。`pipeline-state.json` の `integrate.repos` で統合済み（`merged` / `unchanged`）のプロダクトは取り込まず、exec branch に merge commit を作りません。ただし `--resume-from executor` では、executor が変更し得るため `unchanged` のプロダクトにも取り込みます。
3. 取り込みの前に控えておいた、worktree の未コミットの変更を戻します。
   - executor の成果は、未追跡ファイルを含めて一時退避し、index を復元せず戻します。同じファイルでも hunk が競合しなければ、統合先と executor の変更を両方保持します。
   - 再開する run の実行の記録（run のディレクトリと plan・result）は、退避の対象から外し、そのまま戻します。
   - 個票は、状態の欄を統合先に揃えたうえで、取り込み後の個票と 3 方向で合わせます。
4. 取り込みで新しい commit が入った場合は、記録済みの親検証が成功していても検証し直します。`integrate` 段の再開で親検証が失敗した場合は、統合せずに `waiting` へ戻します。

次の場合は、register の状態を変えずに再開を拒否し、理由を表示します。

- `--resume-from executor` を指定した run が、統合に成功済み、一部のリポジトリを統合済み、または exec branch が merge 済みの場合。`--resume-from` を付けない `--resume` で、残りの統合を続けます。
- `--resume-from executor` を指定した統合段の run の worktree が、merge の途中の場合（中止すると stage 済みの変更を失うため）。worktree で merge を解決するか commit してから、再開し直します。
- 専用ブランチまたは統合先を取り込めない場合。
- 個票の未コミットの変更と取り込み後の個票で、本文が重なって合わせられない場合。対象の個票を示します。
- commit 済み変更が競合した場合、または退避した成果を戻す際に競合した場合。同期用の merge commit を巻き戻し、元の worktree へ executor の成果を戻します。
- 未コミットの変更が submodule の中だけにあるなど、`git stash` が何も保存しない場合。作業ツリーと、利用者や並行の run が積んだ stash には触れません。その submodule で commit するか元に戻してから再開します。

中断した executor を再実行すると、runner は再開後の報告が全部の対象を扱ったかを検査します。rate limit、crash、手動停止のいずれから executor 段を再開した場合も同じです。

利用者がすることは次の 2 つです。

- 対象の不足で項目が `waiting` に戻ったら、`block_reason` の足りない対象を確かめ、`--worktree --resume --resume-from executor` で再開します。worktree と未コミット成果は残っているため、`--force-restart` で破棄しません。
- 誤った出力先に作られた build 生成物のように、以前の試行がうっかり作ったファイルは、削除してから再開します。削除したファイルは申告を求められません。

runner は次のように検査します。

- 再開前から worktree に存在する変更パスを prompt へ添え、既存差分を完了の証拠とみなさず plan 全体と全 `targets` を確認するよう executor に指示します。
- 再開後の executor evidence は、各 target について `target_coverage` を持ちます。変更した target は repo 相対 `path` が累積 worktree 差分に実在すること、変更不要の target は具体的な `reason` があることを検査します。
- target の欠落、差分にない変更申告、理由のない未変更申告が一つでもあれば、executor の報告を未完了（`completion_status: incomplete`）として executor 段を `blocked` にし、reporter と統合へ進みません。register 項目は `waiting` に戻り、足りない対象と再開コマンドが `block_reason` に残ります。

検査する対象は、plan の `targets` の宣言があればその宣言です。register 由来の plan が `targets` を宣言していない場合は、runner が次のように下限を決めます。

- 初回 executor の開始前後を比較し、その試行で実質的に変更されたファイルを evidence の `attempt_changes` へ記録します。再開時は最初に記録した `attempt_changes` を下限として使い、各パスについて `changed` または理由付きの `unchanged` を要求します。
- 同じ run を繰り返し再開しても、退避された以前の試行の evidence（`evidence.attempt-<n>.json`）から最初の集合を読み直します。
- 下限のパスが再開の時点で作業ツリーになく、累積 worktree 差分（統合先との差分）にもない場合は、下限から外し、外したパスと理由を evidence の `excluded_coverage_targets` に残します。
- 下限は中断時点までに判明した対象だけを含む不完全なもので、作業範囲の上限ではありません。executor は下限外も含めて plan 全体を読み直し、必要な成果物を確認します。
- プロセスの強制終了などで evidence を保存できず下限を記録できなかった場合は、prompt による plan 全体の再確認を適用します。

変更不要として受理した target の理由は reporter が生成する result の「申し送り」へ runner が転記します。これにより、ファイル差分がないことを黙って成功扱いにせず、変更不要と判断した根拠を完了記録に残します。通常の新規 run は既存 executor との互換性を保つため `target_coverage` を必須とせず、この追加ガードは中断後の executor 再開に限定します。

`agent-config-write` または `agent-git-state-write` が executor を止めた場合は、通常の実装失敗を示す `failed` と区別して executor を `blocked` と記録します。申し送りの設定変更を人または orchestrator が統合先へ適用し、agent 由来の保護対象差分や Git 状態変更を worktree から解消した後、`--resume` を実行します。runner が統合先を worktree へ取り込んでから、既存成果を保持した executor を再開するため、worktree で手動 merge する必要はありません。人が統合先へ適用した保護対象の内容と worktree に残る agent の変更が同じなら、同期によって agent 側の差分は解消され、その変更を理由に再び block されません。両者が異なり同じ箇所で競合する場合は、同期を巻き戻して register の状態を変えずに再開を拒否し、統合先には人が適用した内容、worktree には agent の提案内容をそれぞれ保持します。申し送りを適用せず保護対象差分を残したまま再開した場合、executor が完了しても統合前の保護検査で再び block し、worktree を保持します。

reporter 段の再開の入力は、`pipeline-state.json`（stage 状態と plan / result の参照）と `evidence.json`（executor の変更・検証結果・最終メッセージ）です。`--reporter-by` を省略した場合は、その run で使った reporter agent を state から引き継ぎます。保存済みの親 runner 検証が失敗しているか不足していれば、Schedule 実行と同様に再実行して evidence を更新します。再開が成功した後は通常実行と同じ経路で、result の記入と status 更新、成果物の commit、統合ブランチへの merge、`register review` までを行います。

register の統合で許可外の追加など commit 対象外の変更が見つかると、成果物の commit・merge を止め、項目を `waiting` にして worktree を保持します。`block_reason` に未 commit の件数・先頭3件のパス・worktree 内の `integrate.log` の場所、run の最後の要約に `uncommitted=<件数>` を表示します。ログには全対象パスが残ります。移動元の削除が許可内でも、移動先が許可外なら同じ扱いです。

新しい最上位ディレクトリへの移動など必要な変更の場合は、ログと差分を確認し、利用者の承認後に保持した worktree で対象パスを明示して commit します。次は `<移動元>` から `<移動先>` への移動の例です。`<worktree-path>` は停止時に表示された場所に置き換えます。

```bash
git -C <worktree-path> status --short --untracked-files=all
git -C <worktree-path> diff -- <移動元>/
# 移動先の内容も確認し、利用者の承認を得てから実行する
git -C <worktree-path> add -A -- <移動元>/ <移動先>/
git -C <worktree-path> diff --cached --stat
git -C <worktree-path> commit -m "Archive documents approved by user"
```

その後、統合先の worktree から次を実行して統合段だけを再開し、手動 commit と残りの成果物を統合します。不要な一時ファイルだった場合は worktree 内で対象だけを除去してから同じコマンドで再開します。新しいディレクトリの自動許可や `--force-restart` による破棄は必要ありません。

```bash
specdojo exec run --project <project-id> --register <PJR-ID> --worktree --resume
```

統合の commit が成功しても、commit-targets に挙げたファイルのうち commit に入らなかったものがあれば、merge を止めて項目を `waiting` にし、worktree を保持します。commit の hook（正本から写しを作り直す生成など）が変更を戻した場合で、変更が全部消えて commit が空になったときも同じです。`block_reason` と `integrate.log` に、入らなかったファイルと hook が戻した見込みであることを残します。commit-targets が空の run（調べるだけの run など）は、これまでどおり success です。止まったときは写しではなく正本を直す必要があるため、統合段だけの再開ではなく、`--resume-note` で正本の直しを指示して executor から再開します。正本が保護された設定なら、人または orchestrator が承認のもとで正本へ当てます。

`specdojo.config.json` の project に `repos` を宣言している場合、統合段は宣言順のプロダクトリポジトリ、最後にプロジェクトリポジトリの順で統合し、リポジトリ別の状態（`pending` / `merged` / `unchanged` / `failed`）を `pipeline-state.json` の `integrate.repos` に記録します。途中で失敗すると、統合済みのリポジトリはそのまま残し、項目を `waiting` へ戻して全リポジトリの worktree を保持します。再開の動作は「統合段だけの再開」を、統合の順序と部分状態の詳細は [[specdojo:multi-repository-guide|複数リポジトリの運用ガイド]] の「複数リポジトリの統合の失敗と再開」を参照してください。

再開対象は、統合ブランチと worktree にある plan・result・状態記録の run ディレクトリから、run ID の作成日時で最新のものを選びます。最新 run の記録が欠けていても、古い run へは遡りません。worktree の用意で止まった pipeline は `prepare` 段から同じ run ID で準備をやり直し、executor → 親検証 → reporter → 統合へ進みます。準備段の状態記録がない旧 run では、未完了の plan/result が揃い、executor・reporter の実行記録がない場合だけ準備から復元します。

再開時の主な条件と扱いは次のとおりです。再開を拒否する場合は、理由を出力して終了コード 1 で終わります。

| 状況                                                  | 扱い                                                                                                                                                |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 項目の exec worktree が無い                           | 準備段なら作成をやり直し、それ以外は通常の再実行を促す                                                                                              |
| 宣言したプロダクトリポジトリの worktree が欠けている  | 準備段なら作成をやり直し、それ以外は通常の再実行を促す                                                                                              |
| executor が `failed`（準備段の記録の有無によらない）  | 再開せず、通常の再実行を促す（古い run へは遡らない）。executor が未完了を申告した run（`completion_status: incomplete`）は executor 段から再開する |
| 準備段の記録がなく executor が `pending`              | 再開せず、通常の再実行を促す（古い run へは遡らない）                                                                                               |
| 最新 run の準備段が `running` / `failed`              | 準備をやり直す（executor は `pending`、reporter も未実行）                                                                                          |
| executor 未成功で reporter が成功済みと記録されている | 記録の不整合を示して止め、統合しない                                                                                                                |
| 最新 run の executor が `rate_limited` / `blocked`    | 既存 worktree の executor 段から再開する                                                                                                            |
| succeeded executor の `evidence.json` が欠損・不整合  | executor の記録を再利用できないため拒否する                                                                                                         |
| 親検証の設定 ID が変更・欠損                          | 現在の固定許可リストで親検証を再実行して evidence を更新する                                                                                        |
| result を worktree から復元できない                   | 再開の入力が揃わないため拒否する                                                                                                                    |
| 再開した段が再び失敗した                              | worktree と成果を保持したまま `waiting` へ戻す                                                                                                      |

再開可能な run が残っている項目を `--resume` なしで再実行しようとした場合は、worktree を破棄する手前で中断します（未統合の成果を失わないための保護）。破棄したうえで最初からやり直す場合は `--force-restart` を明示します。再開できない run の worktree や exec branch が残っている場合は、その作業を退避してから作り直します（[[specdojo:exec-worktree-guide|exec worktree運用ガイド]] の「破棄前の退避」）。`--force-restart` は退避しません。

`--force-restart` は、統合先で必須記録が欠けている同じ項目の旧 run を、worktree の破棄前に `exec(register <PJR-ID>): discard incomplete run records` の commit で外します。wait commit に plan・result・pipeline-state だけが入っていた場合も、再作成後の `exec validate --records-only` を妨げません。揃っている過去 run は保持し、外した記録の以前の版は Git 履歴に残ります。対象記録に統合先の未 commit 変更がある場合や、削除の commit が失敗した場合は、worktree を破棄せずに停止します。worktree にだけある evidence・ログなど、破棄する実行記録のパスは破棄前に警告へ列挙します。必要な調査・退避は先に行ってください。

親が途中で止まり、一度も commit されていない旧 run は、作り直した run の checkpoint で `plan.md`・`result.md`（`superseded`）・`pipeline-state.json` をそろえて commit します。止まった段は `failed` として記録します。旧 run の `plan.md` が手元にも無い場合は、欠けている記録を警告に出し、その run の記録を commit に含めずに続行します。

```bash
# executor の成果ごと破棄して、plan 生成からやり直す
specdojo exec run --project <project-id> --register <PJR-ID> --worktree --force-restart \
  --executor-by <executor-nickname> --reporter-by <reporter-nickname>
```

### 2.9. 走っている自動実行を区切りで止める

設定（`exec-defaults` など）を変える、feature ブランチを統合する、dist を作り直すといった作業は、走っている `exec run --auto --loop`・`exec cycle`・予約の列を区切りで止めてから行います。SIGTERM で止めると走っているタスクが途中で切れ、`exec resume` で手当てが要るため、`exec stop` を使います。

```bash
# 1. 止める指示を出す（track だけなら --track、予約の列なら --queue）
specdojo exec stop --project prj-0001 --msg "exec-defaults を変える"
# 2. 走っているタスクの終わりを待つ（stop requests: の行が消え、run が終了コード 76 で抜ける）
specdojo exec status --project prj-0001
# 3. 作業をして、run を起動し直す。予約の列は同じ exec queue run で止めた段から続く
specdojo exec queue run nightly --project prj-0001
```

run は新しいタスクを claim せず、走っているタスクを統合と記帳まで終えてから抜けます。抜ける前なら `exec stop --cancel` で取り消せ、run はそのまま続きます。指示の対象・表示・終了コードの詳細は [[specdojo:command-reference-exec|CLIコマンドリファレンス（exec）]] の「exec stop」を参照してください。

単独で流している `grade run` は、project 全体の指示では止まりません。`exec stop --grade <run-id>` で止めます（予約の列の段なら `--queue` で止まります）。どちらも評価中の agent の終わりは待たずに中断し、評価を終えた文書の分を取り込んで終了コード 76 で抜けます。中断した文書の結果は残らず、同じ `--run-id` の再実行で、中断した文書と残りの文書を評価します。Ctrl-C（SIGINT）か SIGTERM でも同じように止まります。2 回目の Ctrl-C か SIGTERM は取り込みを待たずに抜けますが（取り込みの途中を除く）、その場合も同じ `--run-id` の再実行で取り込みと再開ができます。詳細は [[specdojo:command-reference-grade|CLIコマンドリファレンス（grade）]] の「grade」を参照してください。

## 3. humanタスクの実行

`execution: human` のタスク（finalize など）はエージェントを起動しません。`exec run` / `exec worktree agent` で agent による実行を強制する場合は、登録済み agent の nickname を `--by` で明示します。人が result を作業の入口として、最終確認・修正と確定を行います。

human task の plan は生成しません。対象タスクを claim すると、`exec claim` が `execution: human`、`approach`、`targets` を持つ result を scaffold します。この result が作業指示と確認記録の正本です。確定手順は [[specdojo:exec-human-finalize-recipe|Human Finalize 実行レシピ]]、共通規約は [[specdojo:exec-human-finalize-standard|Human Finalize 実行標準]]を参照します。

確定作業のスコープは `approach` で明示します。`finalize` は成果物のみを確定し、`bootstrap-finalize` は bootstrap と対になり、成果物と型（rulebook / recipe / sample / template）をまとめて確定します。claim が scaffold する result には、done_criteria の確認チェックリストと確定対象のチェックリストが焼き込まれます。確認・昇格の記録はこの result のチェックリストに残します。

実行者に依らず、進捗（Ready・phase gate・CPM）へ反映するため状態イベントを記録します。

```bash
# 1. Ready を更新する（human plan は生成しない）
specdojo exec refresh --project <project-id>

# 2. claim して result を生成する
specdojo exec claim \
  --project <project-id> \
  --task <task-id> \
  --by <actor> \
  --msg "finalize"

# 3. 人が result に従って最終確認・修正し、成果物 frontmatter の status を ready に更新する
#    result の 確認チェックリスト / 確定対象 にチェックを付け、
#    確定判断 を記入する（差し戻し理由や修正内容があれば 備考 に残す）

# 4. 完了を記録する
specdojo exec complete \
  --project <project-id> \
  --task <task-id> \
  --by <actor> \
  --msg "finalized"

# 5. 次の Ready を更新する
specdojo exec refresh --project <project-id>
```

手順 4 の `--by` には確定した人を指定します。agent または予約 actor の名前で代わりに記録するときは `--msg` の理由が必須で、担当のロールを持たない主体には警告が出ます。条件は [[specdojo:command-reference-exec|CLIコマンドリファレンス（exec）]] の「実行する」を参照してください。

成果物の `status` を `ready` に昇格できるのは人だけです。エージェント実行では、`ready` へ昇格させるコミットは exec のガードで拒否されます。

## 4. register の todo から approach で成果物・kata を作る・直す手順

プロジェクト登録簿（register）の `todo` 個票に進め方（`approach`）と対象（`targets`）を指定し、成果物や kata（型: rulebook / recipe / sample / template）を agent に作成・修正させる手順を説明します。

### 4.1. register 経路と exec run --deliverable の違い

成果物や kata を単発で作成・修正する経路には、`exec run --deliverable` と register 経由（`exec run --register`）の 2 つがあります。

| 観点               | `exec run --deliverable <localId>`             | register 経由（`exec run --register <PJR-ID>`）          |
| ------------------ | ---------------------------------------------- | -------------------------------------------------------- |
| 実行場所・隔離     | カレントの作業ツリーでそのまま実行（in-place） | git worktree で作業を安全に隔離（`--worktree` 推奨）     |
| ブランチ統合       | 統合ブランチへの merge commit を行わない       | 成功時に統合ブランチへ merge commit（1 項目 1 commit）   |
| 状態管理・レビュー | 状態イベントを記録せず、review 遷移もない      | `open -> in-progress -> review` と遷移し、人間が確認可能 |
| 台帳・監査履歴     | 登録簿に記録されない                           | 個票および `events/` 配下の変更履歴に残る                |

`exec run --deliverable` は作業場所でそのまま実行する軽量な経路ですが、worktree 隔離・統合・review・台帳の記帳を行いません。このため過去の版との互換性のために残されており、計画外や単発の作業であっても、成果物や kata を作る・直す際は変更の安全な隔離と台帳管理が揃った **register の経路（個票に approach を指定して `exec run --register` で実行）を推奨します**。

### 4.2. 個票の起票と approach・target の指定

register 経由で実行するには、個票に `approach` と `targets` を指定します。

`register add` で新規起票するときに `--approach` と `--target` を指定します。

```bash
# 成果物を作成・修正する todo を起票する例
specdojo register add \
  --project <project-id> \
  --type todo \
  --title "SpecDojo 設定ガイドの改訂" \
  --topic exec-config-guide-revision \
  --difficulty medium \
  --approach fully-guided \
  --target specdojo:exec-config-guide \
  --owner DEV
```

既存の個票へ追加または変更する場合は `register update` を使います。

```bash
specdojo register update \
  --project <project-id> \
  --id <PJR-ID> \
  --difficulty hard \
  --approach fully-guided \
  --target specdojo:exec-config-guide
```

個票 Frontmatter には次のように `approach` と `targets` が記録されます。

```yaml
specdojo:
  id: prj-0001:pjr-xxxx-exec-config-guide-revision
  type: project
  status: draft
  rulebook: specdojo:pjr-rulebook
  part_of:
    - prj-0001:pjr-index
  item_type: todo
  item_status: open
  priority: medium
  difficulty: medium
  owner: DEV
  approach: fully-guided
  targets:
    - specdojo:exec-config-guide
```

`approach` を指定した個票では、`targets` は **1 件だけ必須** です（schedule のタスクと同様に 1 件の成果物または 1 件の kata を対象にします）。例外は `cross-deliverable-check` で、既存の文書を 2 件以上指定します。

`difficulty` は `hard` / `medium` / `easy` のいずれかです。`exec run --register` と `orchestrator night` は、agent を CLI で指定していない段について `exec-defaults.yaml` の `routing` から executor・reporter・rate limit 対応を選びます。既存の個票で `difficulty` を省略した場合や表がない場合は、従来どおり agent 名簿の `priority` 順で自動選択します。CLI の指定は表より優先します。

### 4.3. 対象の指定方法と kata 保守 approach の選び方

`targets` に指定する対象文書の書き方と、kata 保守の進め方（`approach`）の選び方は次のとおりです。

#### 4.3.1. 成果物を対象にする場合

- **対象（`targets`）**: 成果物カタログ（DCT）に定義されている成果物の文書 ID（doc id）を指定します（例: `prj-0001:cxd-specdojo`、`specdojo:exec-config-guide`）。プロダクト成果物の場合は `local_id` の canonical 形式（`<project-id>:<local_id>`）も受け付けます。まだ文書ファイルが作成されていない成果物であっても、カタログに定義されていればカタログで解決され、起票・実行できます。カタログにない成果物を対象にする条件は「組み合わせの検証とエラー」を参照してください。
- **進め方（`approach`）**: 成果物を作成・修正する進め方（`draft`（文脈を調べて下書き）、`fully-guided`（既存成果物の磨き込み）、`recipe-guided`、`freeform`、`bootstrap`、`retrofit`、`cross-deliverable-dedup`、`cross-deliverable-check`（採点の前に 2 件以上の文書を通読して突き合わせる）など）から目的に応じて選びます。

`draft`・`fully-guided`・`recipe-guided` の edit plan は、カタログの `evidence_refs` を「実装エビデンスと未作成の依存」節へ展開します。列挙された実装は読み取り専用で、変更許可範囲と commit 対象には入りません。`evidence_refs` がない場合やカタログなしの場合も、それだけでは停止しません。未作成の `depends_on` はインラインコードと「未作成」で示し、内容を推測せず `_TODO_` / `_ASSUMPTION_` と次のアクションを残して進めます。資料が食い違うときの根拠の使い分けは [[specdojo:ryu-guide|流（進め方）ガイド]] を参照してください。

#### 4.3.2. kata（型）を対象にする場合

既存の kata を直す場合は `*-maintenance`、新しい kata を作る場合は `*-authoring` を、kata の種別に合わせて選びます。どちらも、通常の「成果物 → 型」という参照の向きが逆になり、型そのものが編集の対象になります。

- **既存の kata を直す場合の対象（`targets`）**: kata の文書 ID（doc id）を指定します（例: `specdojo:pjr-rulebook`）。文書索引（doc-index）で解決されます。
- **新しい kata を作る場合の対象（`targets`）**: まだ存在しない kata ID を `<kata_authority>:<名前>-<種別>` の形で指定します。手本があれば `--source` に繰り返し指定します（省略可）。

| kata の種別 | 既存を直す approach    | 新しく作る approach  | 対象となる文書                                                    |
| ----------- | ---------------------- | -------------------- | ----------------------------------------------------------------- |
| rulebook    | `rulebook-maintenance` | `rulebook-authoring` | 作成ルール、規律、品質基準（例: `specdojo:pjr-rulebook`）         |
| recipe      | `recipe-maintenance`   | `recipe-authoring`   | 実行手順、運用レシピ（例: `specdojo:exec-human-finalize-recipe`） |
| sample      | `sample-maintenance`   | `sample-authoring`   | 実例、サンプル成果物                                              |
| template    | `template-maintenance` | `template-authoring` | 雛形、テンプレート（例: 個票や成果物のテンプレート）              |

次は、既存の文書を手本に新しい rulebook を作る個票の起票例です。起票後の実行は「実行手順の流れ」と同じです。

```bash
specdojo register add \
  --project <project-id> \
  --type todo \
  --title "支払い設計の rulebook の新設" \
  --topic payment-rulebook-authoring \
  --approach rulebook-authoring \
  --target <kata_authority>:payment-rulebook \
  --source <source-doc-id-or-path> \
  --owner DEV
```

成果物と型を一組で作る `bootstrap` との使い分け、`--source` に書ける形、配置先は [[specdojo:kata-guide|型の活用ガイド]] を参照してください。

### 4.4. 組み合わせの検証とエラー

`approach` と対象の組み合わせに誤りがある場合は、**起票・更新の時点（`register add` / `register update`）および実行の時点（`exec run --register` / `exec plan --register`）** で検証され、エラーで停止します。

- 成果物を対象に `rulebook-maintenance` などの kata 保守 approach を指定した場合、または kata 文書を対象に `fully-guided` などの成果物作成 approach を指定した場合は、種別の不一致として拒否されます。
- 対象が次の条件で解決できない場合もエラーになります。
  - 成果物: カタログを設定した project では、カタログで解決します。カタログにない文書には `--target-path` と `--target-rulebook` の両方が必要です。カタログのない project では、既存文書は文書索引と frontmatter から解決し、新規文書には同じ 2 つの指定が必要です。カタログなしで使える approach などの詳細は [[specdojo:command-reference-register|CLIコマンドリファレンス（register）]] の「register add」を参照してください。
  - 既存の kata（`*-maintenance`）: 文書索引で解決します。
  - 新しい kata（`*-authoring`）: 未作成の ID を受け付けます。既存の ID を指定した場合と、`--source` の手本が見つからない場合はエラーになります。
- `approach` を指定しながら `--target` が省略されている場合や、複数件指定されている場合もエラーになります。ただし `cross-deliverable-check` は、既存の文書を 2 件以上指定します。

### 4.5. plan の生成と owner の扱い

`exec run --register`（または `exec plan --register`）で生成される plan は、通常の register plan ではなく、schedule と共通の approach テンプレートを用いた plan になります。

- **完了条件の合成**: 成果物カタログ（DCT）の `done_criteria` と、個票の「完了条件」の章に記載された条件の **両方が plan に載ります**。DCT の `done_criteria` を基本とし、個票の完了条件を追加の条件として併記します。
- **kata 保守の plan**: 指定された kata の文書 ID を編集対象とします。カタログ上でその kata を一意に宣言している成果物があれば根拠として併記し、共有または未宣言の場合は kata 単独の保守 plan を生成します。
- **owner の扱い**: schedule のタスクで使われる `owner_rules`（トラック別の自動解決規則）は参照せず、**個票の `owner`（例: `DEV`）をそのまま plan の担当（owner）として使用します**。

### 4.6. 実行手順の流れ

起票から完了までの一連のコマンド実行手順は次のとおりです。

```bash
# 1. todo 個票を起票する（コマンドは「個票の起票と approach・target の指定」の例）

# 2. （任意）事前に生成される plan の内容を確認する
specdojo exec plan --project <project-id> --register <PJR-ID>

# 3. worktree 隔離で agent を実行する
specdojo exec run --project <project-id> --register <PJR-ID> --worktree

# 4. agent が成功すると成果物が統合ブランチへマージされ、個票が review 状態に遷移する
#    成果物と対応結果を確認し、問題なければ close する
specdojo register close \
  --project <project-id> \
  --id <PJR-ID> \
  --conclusion "設定ガイドを改訂し検証を通過"
```

### 4.7. 文脈を渡して段階的に作成する手順

成果物をゼロから作成する場合や、技術スタックの選定などの調査を伴う場合は、成果物の雛形作成から文脈の記入、下書き（`draft`）、磨き込み（`fully-guided`）、人間の確定（`finalize`）へと段階的に個票を分けて進めます。

#### 4.7.1. 5つの段階と役割分担

成果物作成の流れは、次の 5 段階で役割を分担します。

| 段階                    | 実行主体 | approach       | 役割と進め方                                                                                                                                             |
| ----------------------- | -------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. 雛形作成（scaffold） | CLI / 人 | -              | `deliverable scaffold` で成果物のファイル雛形を生成する                                                                                                  |
| 2. 文脈の記入           | 人       | -              | 成果物内に `_CONTEXT_:` を記入、または個票の `入力`（`--input`）で前提・制約・調査委任の指示を渡す                                                       |
| 3. 下書き（draft）      | agent    | `draft`        | 文脈で任された範囲を調査・選定して下書きする。選定値を提案として示し、出典と選定理由を result に記録する。反映した `_CONTEXT_:` は削除して result に写す |
| 4. 磨き込み（refine）   | agent    | `fully-guided` | 既存成果物を型（rulebook / recipe / sample）に照らして構造・用語・整合性を磨き込む（磨き込み専用）。新たな調査や外部情報の追加は行わない                 |
| 5. 確定（finalize）     | 人       | `finalize`     | `done_criteria` や未反映の文脈指示（`_CONTEXT_:` の残り）がないことを確認し、成果物の `status` を `ready` へ昇格する                                     |

#### 4.7.2. 個票の分割と `depends_on` による連携

この流れをプロジェクト登録簿（register）で進める場合は、`draft`、`fully-guided`、`finalize` の各段階を個票（`todo`）として起票し、`depends_on` で先行タスクに依存させて順に実行します。

たとえば、フロントエンドの技術スタック詳細定義（TSD）を「静的サイトで主流の技術スタックで書く」と指示して段階的に作成する場合の手順は次のとおりです。

```bash
# 1. 雛形を作成する
# カタログにある成果物を 1 件だけ指定して作成する場合:
specdojo deliverable scaffold \
  --project prj-0001 \
  --target prj-0001:tsd-frontend-site

# カタログにない成果物を雛形にする場合は --target-path と --target-rulebook を指定する:
specdojo deliverable scaffold \
  --project prj-0001 \
  --target prj-0001:tsd-custom-tool \
  --target-path docs/ja/projects/prj-0001/architecture/tsd-custom-tool.md \
  --target-rulebook specdojo:tsd-rulebook
```

`deliverable scaffold` は `--target <doc-id>` で成果物を 1 つだけ指定して雛形を作成できます。カタログにない成果物は、`--target-path` と `--target-rulebook` を添えて作成します。また、`specdojo:tsd-rulebook` のように template を持たない（`template: not-needed` と宣言された）rulebook であっても、最小構成の雛形（frontmatter、見出し、本文の `_TODO_`）が生成されます。その際、雛形 frontmatter の `type` は rulebook の `deliverable_type`（TSD の場合は `architecture`）が自動設定されるため（未宣言なら `project`）、`docs-lint` の `frontmatter-deliverable-type` 検証をそのまま通過できます。

```bash
# 2. 成果物に文脈を記入する（または個票の --input で渡す）
#    生成された docs/.../tsd-frontend-site.md の先頭章などに次のように記入する:
#    _CONTEXT_: 静的サイトで主流の技術スタック（Astro 等）を調査し、採用理由・全体構成・導入手順を下書きしてください。

# 3. 下書き（draft）の個票を起票する（対話から得た前提は --input でも渡せる）
specdojo register add \
  --project prj-0001 \
  --type todo \
  --title "フロントエンドTSDの下書き（draft）" \
  --topic tsd-frontend-draft \
  --difficulty medium \
  --approach draft \
  --target prj-0001:tsd-frontend-site \
  --input "静的サイトで主流の技術スタック（Astro 等）を調査して選定する" \
  --owner DEV

# 4. 磨き込み（fully-guided）の個票を起票し、draft 個票に依存させる
specdojo register add \
  --project prj-0001 \
  --type todo \
  --title "フロントエンドTSDの磨き込み（fully-guided）" \
  --topic tsd-frontend-refine \
  --difficulty medium \
  --approach fully-guided \
  --target prj-0001:tsd-frontend-site \
  --depends-on <DRAFT-PJR-ID> \
  --owner DEV

# 5. 確定（finalize）の個票を起票し、fully-guided 個票に依存させる
specdojo register add \
  --project prj-0001 \
  --type todo \
  --title "フロントエンドTSDの確定（finalize）" \
  --topic tsd-frontend-finalize \
  --difficulty easy \
  --approach finalize \
  --target prj-0001:tsd-frontend-site \
  --depends-on <REFINE-PJR-ID> \
  --owner PO
```

#### 4.7.3. 順次実行と引き継ぎ

起票した個票は、`depends_on` の順序に従って実行します。

1. **下書き（draft）の実行**:
   `exec run --register <DRAFT-PJR-ID> --worktree` を実行します。agent は成果物内の `_CONTEXT_:` や個票の `入力` を読み取り、技術スタックを調べて下書きします。反映した `_CONTEXT_:` は削除され、元の指示と選定理由は draft の result に記録されます。実行完了後に内容を確認し、`register close` します。
2. **磨き込み（fully-guided）の実行**:
   draft が完了したら、後続の `exec run --register <REFINE-PJR-ID> --worktree` を実行します。agent は draft で作成された草案を rulebook や recipe に適合するように磨き込みます。この段では外部調査を行わず、既存の草案の構造・記述を整理します。実行完了後に内容を確認し、`register close` します。
3. **人間による確定（finalize）**:
   人が成果物を確認し、`done_criteria` を満たしていること、未反映の `_CONTEXT_:` が残っていないことをチェックします。問題がなければ `status` を `ready` へ昇格し、個票を close します。

夜間や自動でまとめて実行する場合は、`exec queue` でこれらを 1 本の列に予約して順に流します（[[specdojo:command-reference-exec|CLIコマンドリファレンス（exec）]] の「exec queue」）。

`depends_on` を持つ後続は、先行の項目が `done` か `decided` になるまで始まりません。統合が済んでも項目が `review` のままなら、後続の段はエラーになり、列はそこで止まります。列で続けて流すときは、先行の段に `--post-review` を付けて、統合後の review に通った項目を自動で close させます。

```bash
specdojo exec queue add 20261206-tsd-draft --project prj-0001 \
  --step "exec run --register <DRAFT-PJR-ID> --worktree --post-review" \
  --step "exec run --register <REFINE-PJR-ID> --worktree"
specdojo exec queue run 20261206-tsd-draft --project prj-0001
```

review に通らず `review` に残った場合は、内容を確かめて `register close` してから、列を続けます。自動で close する条件は「register統合後のreviewと自動close」を参照してください。確定（finalize）は人が行うため、列に入れません。
