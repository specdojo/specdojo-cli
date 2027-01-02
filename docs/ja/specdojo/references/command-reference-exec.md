---
specdojo:
  id: specdojo:command-reference-exec
  type: reference
  status: draft
  part_of:
    - specdojo:command-reference
---

# CLIコマンドリファレンス（exec）

CLI Command Reference: Exec

`exec`・`exec worktree`・`job`・`routine`・`agent` の用途、代表例、主要オプションを説明します。

**対象範囲**

- `exec`・`exec worktree`・`job`・`routine`・`agent` の各コマンド

**ここで引けるもの**

- コマンドごとの用途と実行例、主要オプション、非推奨と内部用のコマンド

**詳細の参照先**

- 共通オプション、安定度の区分、ほかのコマンドの置き場は [[specdojo:command-reference|CLIコマンドリファレンス]] を参照してください。
- 運用上の判断と手順は「関連ガイド」に挙げた各ガイドを参照してください。

## 1. 実行する

`exec` は schedule に基づいたタスクの実行、状態追跡、plan/result 生成、worktree 隔離実行を扱います。

| コマンド                | 用途                                                                                                                                                                                                                                                                                              | 例                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `where exec`            | execution 関連パスを表示する                                                                                                                                                                                                                                                                      | `specdojo where exec --project prj-0001`                                                                |
| `exec validate`         | schedule・event・実行記録の配置と lock の Git 除外を検証する（`--records-only` は配置と exec のイベントの schema・ファイル名のみ、`--schedule-only` は schedule・event のみ。併用不可）                                                                                                           | `specdojo exec validate --project prj-0001`                                                             |
| `exec refresh`          | state、Ready、CPM、gantt-chart を再計算する                                                                                                                                                                                                                                                       | `specdojo exec refresh --project prj-0001`                                                              |
| `exec claim`            | タスクを `doing` にする。`execution: human` のタスクと plan のないタスクには result を `runs/<出どころ>/<項目 ID>/fixed/result.md` に作り、claim し直すと同じ result を使い直す。作る result のパスがリポジトリのルートから 160 文字を超えるときは、イベントも記録も書かずに終了コード 1 で止まる | `specdojo exec claim --project prj-0001 --task <task-id> --by agent-1`                                  |
| `exec complete`         | タスクを `done` にする（actor の `doing` が1件なら `--task` 省略可）                                                                                                                                                                                                                              | `specdojo exec complete --project prj-0001 --by agent-1`                                                |
| `exec reopen`           | 誤って完了したタスクを `done` から `todo` に戻す                                                                                                                                                                                                                                                  | `specdojo exec reopen --project prj-0001 --task <task-id> --by indie --msg "completion criteria unmet"` |
| `exec block`            | タスクを `blocked` にする                                                                                                                                                                                                                                                                         | `specdojo exec block --project prj-0001 --task <task-id> --by agent-1 --msg "waiting"`                  |
| `exec unblock`          | `blocked` を `doing` に戻す                                                                                                                                                                                                                                                                       | `specdojo exec unblock --project prj-0001 --task <task-id> --by agent-1 --msg "resume"`                 |
| `exec release`          | `doing` / `blocked` を `todo` に戻す                                                                                                                                                                                                                                                              | `specdojo exec release --project prj-0001 --task <task-id> --by agent-1`                                |
| `exec cancel`           | `todo` を `cancelled` にする                                                                                                                                                                                                                                                                      | `specdojo exec cancel --project prj-0001 --task <task-id> --by agent-1 --msg "scope removed"`           |
| `exec run`              | plan を生成してエージェントを実行する                                                                                                                                                                                                                                                             | `specdojo exec run --project prj-0001 --task <task-id>`                                                 |
| `exec handoff`          | block された保護設定の提案差分を確認し、統合先へ適用して commit する                                                                                                                                                                                                                              | `specdojo exec handoff apply --project prj-0001 --register PJR-0012`                                    |
| `exec resume`           | `doing`、reporter・統合段で停止した task、または due な利用制限延期 task を既存 worktree で再開する                                                                                                                                                                                               | `specdojo exec resume --project prj-0001 --due`                                                         |
| `exec cycle`            | 延期 task 再開・doc-index 再構築・古い track の再生成・状態再計算・`--auto` loop を単一ロック内で順次実行する                                                                                                                                                                                     | `specdojo exec cycle --project prj-0001 --loop`                                                         |
| `exec status`           | 実行状態を表示する                                                                                                                                                                                                                                                                                | `specdojo exec status --project prj-0001 --state blocked`                                               |
| `exec queue`            | grade・`exec run`・統合の後の処理を混ぜた順番を予約し、順に流す（「exec queue」を参照）                                                                                                                                                                                                           | `specdojo exec queue add 20261206-nightly --project prj-0001 --step "exec run --register PJR-XXXX"`     |
| `exec stop`             | 走っている `exec run --auto`・`exec cycle`・予約の列を、走っているタスクや段を終えてから止める。`grade run` は評価中の agent を中断し、終わった評価を取り込んで止める（「exec stop」を参照）                                                                                                      | `specdojo exec stop --project prj-0001 --msg "exec-defaults を変える"`                                  |
| `exec watch`            | 見張りの記録に指定した種類のイベントが新しく足されるまで待ち、内容を出して終わる（「exec watch」を参照）                                                                                                                                                                                          | `specdojo exec watch --project prj-0001 --event stalled --timeout 2h`                                   |
| `exec plan`             | plan だけを生成する                                                                                                                                                                                                                                                                               | `specdojo exec plan --project prj-0001 --task <task-id>`                                                |
| `exec archive`          | `--delete` で plan を削除する。保存操作（`--delete` なし）は非推奨・無作用                                                                                                                                                                                                                        | `specdojo exec archive --project prj-0001 --task <task-id> --delete`                                    |
| `exec shorten-run-dirs` | 項目 ID を繰り返す旧い run のディレクトリ名を短い形へ移し、記録の中のパスを書き換える（`--dry-run` で件数と最長のパスを示す）                                                                                                                                                                     | `specdojo exec shorten-run-dirs --project prj-0001 --dry-run`                                           |
| `exec move-events`      | `exec/events/` の直下にある昔の名前のイベントを `exec/events/<task_id>/` へ移し、stage する（commit はしない。`--dry-run` で移す元と先を示す）                                                                                                                                                    | `specdojo exec move-events --project prj-0001 --dry-run`                                                |
| `exec records prune`    | 閉じて指定した日数がたった項目の実行記録を、作業ツリーと Git の追跡から外し、stage する（commit はしない。`--dry-run` で対象と残す理由を示す）                                                                                                                                                    | `specdojo exec records prune --project prj-0001 --older-than 90 --dry-run`                              |
| `exec records audit`    | 基準の commit と今の内容を比べ、CLI を通さずに書き換え・削除された個票とイベント、記録の無い変更を示す（読み取りだけ。「exec records audit」を参照）                                                                                                                                              | `specdojo exec records audit --project prj-0001 --base v1.2.0`                                          |

`exec claim`・`release`・`block`・`unblock`・`complete`・`reopen`・`cancel` などの記帳コマンドの `--by` は、名簿の人と agent に加え、`register` と同じ予約 actor（`SpecDojo`・`specdojo-orchestrator`・`night-orchestrator`）を受け付けます。`coordinator-orchestrator` は実行の主体にならないため、`exec` の `--by` では拒否します。予約 actor で記帳した event も `exec refresh`・`exec status` はそのまま読みます。名簿にも予約 actor にもない名前は、記帳の前にエラーで止まります。`reopen` と `--take-over` は人の actor に限ります。

`exec claim` と `exec scheduler` の `--owner`（と環境変数 `SPECDOJO_OWNER`、名簿の先頭のロール）には、標準ロールか `roles_path` のロール定義（`pm-roles.yaml`）にある Role code を渡します。大文字にそろえてから照合し、どちらにも無い code は、使える code と直し方を示して止まります。ロール定義の code が形に合わないときも止まります。

`exec complete` は、`--by` の主体をタスクの担当と照合します。`--dry-run` でも同じ照合をします。

- 担当のロールとの不一致: タスクの `owner` のロールを `--by` の主体が名簿で持たないとき、標準エラー出力に `WARN:` を出します。記録は止めず、終了コードも変えません。意図した記録では `--allow-owner-mismatch` を付けると、警告を出さず、event の `msg` の末尾に `(--allow-owner-mismatch: owner PO)` の形で残します。予約 actor の扱いと照合しない担当は `register close` と同じです（[[specdojo:command-reference-register|CLIコマンドリファレンス（register）]]）。名簿の agent が `execution: agent` のタスクを完了にするときは照合しません。
- 人が行うタスクの代行: `execution: human` のタスクを agent または予約 actor の名前で完了にするときは、`--msg "<理由>"` が必須です。省略したとき、空のとき、省略時の固定メッセージ `complete task` を書いたときは、記録せずに終了コード 1 で止まります。理由は event の `msg` に残ります。担当のロールとの不一致の警告は、理由を付けても出ます。

`exec run` などの runner が自動で記録する完了は、どちらの照合も受けません。

`exec refresh` と `exec claim` が作るガントチャートの題・表の列・進捗サマリーと、`exec run` が result に書く見出し・注記・引き継ぎは、設定の `output_locale` で選んだ言語で書きます。`exec plan` と `exec run` が作る plan・result・review の文書も、選んだ言語の雛形から作ります。その言語の雛形が無ければ日本語の雛形で作り、標準エラー出力で知らせます。どちらの言語で書いた plan・result・個票も読むため、設定を切り替えた後も続きから再開できます（[[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]]）。

次のコマンドは runner・job・orchestrator が部品として呼ぶ内部用のコマンドです。help の一覧には表示しませんが、呼び出しは従来どおり動きます。

| コマンド         | 用途                                                                                                                                                                                          | 例                                                                                 |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `exec scheduler` | 次のタスクを自動選択して claim する（`--dry-run` で選択のみ）                                                                                                                                 | `specdojo exec scheduler --project prj-0001 --by agent-1`                          |
| `exec slots`     | 同じ project の exec run が共有する枠（`--join`・provider・親検証など）の上限と使用数、変更範囲の予約と待っている項目を表示する。`--release-scope <項目>` で、止まった run が残した予約を外す | `specdojo exec slots --project prj-0001`                                           |
| `exec trial`     | 同一planを複数agentで隔離試行し、比較・評価・採否を管理する                                                                                                                                   | `specdojo exec trial run --project prj-0001 --plan <path> --agent agent-a agent-b` |

状態イベントの `--msg` は、イベント種別によって必須・省略可が分かれます。

| コマンド                                  | `--msg` | 省略時に記録される固定メッセージ                |
| ----------------------------------------- | ------- | ----------------------------------------------- |
| `claim` / `complete` / `release`          | 省略可  | `claim task` / `complete task` / `release task` |
| `block` / `unblock` / `reopen` / `cancel` | 必須    | -（理由・再開根拠をメッセージ自体が表すため）   |
| `complete`（人が行うタスクの代行）        | 必須    | -（代行の理由をメッセージ自体が表すため）       |

### 1.1. exec plan

#### 1.1.1. 何をするか

Schedule のタスク、カタログの成果物、登録簿の項目を対象に plan を生成します。

#### 1.1.2. 書式と主なオプション

`Usage: specdojo exec plan [options]`

```bash
npx specdojo exec plan --project prj-0001 --register PJR-0012
npx specdojo exec plan --project prj-0001 --deliverable prj-overview --mode review
```

対象は `--task`・`--deliverable`・`--register` のどれか 1 つだけを指定します。

| オプション                | 用途                                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------ |
| `--project <projectId>`   | 対象の project を指定する                                                                        |
| `--task <taskId>`         | Schedule のタスクを対象にする                                                                    |
| `--deliverable <localId>` | カタログの成果物を `local_id` で対象にする                                                       |
| `--register <pjrId>`      | 登録簿の項目を対象にする。`exec run` と違い、指定できる ID は 1 件だけ                           |
| `--mode <mode>`           | `edit`（既定）か `review` を選ぶ。`--deliverable` のとき                                         |
| `--approach <approach>`   | 進め方のテンプレートを選ぶ。`--deliverable` のとき                                               |
| `--track <track>`         | owner の役割を、この track の `sch-strategy` の `owner_rules` から決める。`--deliverable` のとき |
| `--out <path>`            | plan の書き出し先を変える                                                                        |

#### 1.1.3. 詳しい動き

カタログの成果物を対象にする plan（`exec plan --task`・`exec run` の schedule のタスク）は、`local_id` がカタログで見つからない場合、plan を書かずに終了コード 1 で停止します。`repos` で宣言したリポジトリの成果物（カタログのパスが `<repo>:<path>`）は、plan と result の `targets` を `<repo>:<path>` にし、evidence と commit も同じリポジトリで扱います（[[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] の `repos` を参照）。

### 1.2. exec run

#### 1.2.1. 何をするか

plan を生成して agent を実行します。Schedule のタスク、登録簿の項目、保存済みの plan、カタログの成果物、Job を対象にできます。

#### 1.2.2. 書式と主なオプション

`Usage: specdojo exec run [options]`

主要オプション:

| オプション                              | 用途                                                                                                                                                                       | 対象                                                                                                |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `--task <task-id>`                      | 対象タスクを指定する                                                                                                                                                       | 状態遷移系 / `run` / `plan`                                                                         |
| `--by <actor>`                          | 実行 actor / agent の nickname を指定する（手動ターゲットの agent 選択も兼ねる）                                                                                           | 状態遷移系 / `run` / `resume` / `worktree agent`                                                    |
| `--exec-defaults <path>`                | 読む exec-defaults を指定する。旧 `--agent-config` は非推奨（併用時はこちらを優先）                                                                                        | `run`                                                                                               |
| `--edit-by <nickname>`                  | `--auto` バッチで edit タスクに使う agent nickname                                                                                                                         | `run --auto` / `resume`                                                                             |
| `--review-by <nickname>`                | `--auto` の review タスク、または register の統合後 review に使う agent nickname                                                                                           | `run --auto` / `run --register --post-review` / `resume`                                            |
| `--strategy <name>`                     | 選択戦略を切り替える（`critical-first` 既定 / Ready になった順の `fifo`）                                                                                                  | `scheduler` / `run --auto`                                                                          |
| `--auto` / `--loop`                     | Ready タスクを自動選択する / Ready がなくなるまで繰り返す                                                                                                                  | `run`                                                                                               |
| `--track <track>`                       | `--auto` の選択を 1 つの track に限定する。存在しない track は claim 前にエラー。省略時は全 track が対象                                                                   | `run --auto`（`--parallel` / `--loop` / `--dry-run` と併用可能）                                    |
| `--parallel <n>`                        | 同時に走らせる agent 数の上限を指定する                                                                                                                                    | `run --auto` / register の worktree モード                                                          |
| `--unknown-scope <parallel\|serialize>` | 推定できない変更範囲の扱い。既定は `parallel`。重複が分かる項目はどちらでも統合後まで順番待ちにする                                                                        | `run --auto` / register の worktree モード                                                          |
| `--worktree`                            | worktree に隔離して実行する                                                                                                                                                | `run --task` / `run --register` / `run --job`                                                       |
| `--in-place`                            | register 項目を現在の作業ツリーで実行する（`run.register_execution` を上書き）                                                                                             | `run --register`                                                                                    |
| `--track-state`                         | claim / complete の状態イベントを記録する                                                                                                                                  | `run --task`                                                                                        |
| `--archive-on-success`                  | 非推奨・無作用。指定しなくても実行記録は通常の run ディレクトリに残る                                                                                                      | `run`                                                                                               |
| `--register <PJR-ID>`                   | 登録簿の項目を指定する（`run` は空白・カンマ区切りで複数可、`plan` は 1 件だけ。場所の既定は `run.register_execution`）                                                    | `run` / `plan`                                                                                      |
| `--register-filter`                     | 登録簿項目を type / priority / status / limit の条件で決定論的に選ぶ                                                                                                       | `run`                                                                                               |
| `--register-commit`                     | 成功したIDごとに、その実行で生じた変更を1コミットにまとめる。commit の前に、範囲の外の変更と `ready` への昇格を確かめて止める（worktree モードでは常に commit のため無視） | `run --register`                                                                                    |
| `--post-review`                         | worktree 統合後に完了 review を行い、todo / issue を verdict に応じて close または waiting にする                                                                          | `run --register --worktree`                                                                         |
| `--on-failure <stop\|continue>`         | 途中失敗時に残りのIDを停止するか継続するか（既定は `stop`）                                                                                                                | `run --register`                                                                                    |
| `--branch <repo>=<name>`                | run ごとのプロダクト作業ブランチ名（繰り返し可）を指定する                                                                                                                 | register の worktree モード                                                                         |
| `--integration-branch <repo>=<branch>`  | run ごとのプロダクトリポジトリの統合先（繰り返し可）を指定する                                                                                                             | register の worktree モード                                                                         |
| `--resume`                              | run が止まった段（executor / reporter / 統合）を既存 worktree と checkpoint で再開する                                                                                     | register の worktree モード                                                                         |
| `--resume-from executor`                | reporter 段か、未統合の統合段で止まった run を、既存成果を保持したまま executor 段から再開する                                                                             | register の worktree モード（`--resume` と併用）、schedule の `resume --task`（`--due` と併用不可） |
| `--resume-note <text>`                  | executor から再開する前に、run の plan の共通規約の参照の前へ再開の指示を足す（繰り返し可）                                                                                | `run --register <PJR-ID> --resume --resume-from executor`（ID は1件）                               |
| `--force-restart`                       | 再開可能な run の成果があっても、worktree を退避せずに破棄して項目全体を再実行する                                                                                         | register の worktree モード                                                                         |
| `--join`                                | 実行中の register worktree 実行の終了を待たずに合流して並行実行する（上限は `run.max_concurrent_runs`）                                                                    | register の worktree モード                                                                         |
| `--executor-by <nickname>`              | executor 段の agent。register では `PJR-ID=nickname,...` による項目別指定も可能                                                                                            | `run --auto` / `resume` / `run --register` / `run --plan` / `run --deliverable`                     |
| `--reporter-by <nickname>`              | executor/reporter パイプラインの reporter 段に使う agent nickname                                                                                                          | `run --auto` / `resume` / `run --register` / `run --plan` / `run --deliverable`                     |
| `--on-rate-limit <action>`              | 指名した agent の上限時の扱い。`stop` / `wait` / `fallback`                                                                                                                | `run` / `resume`                                                                                    |
| `--fallback-executor-by <name>`         | rate limit の `fallback` または接続不能時に executor 段を1回だけ引き継ぐ agent                                                                                             | `run` / `resume`                                                                                    |
| `--fallback-reporter-by <name>`         | rate limit の `fallback` または接続不能時に reporter 段を1回だけ引き継ぐ agent                                                                                             | `run` / `resume`                                                                                    |

#### 1.2.3. 例

代表的な `exec run`:

```bash
# カレントリポジトリで単発実行する
specdojo exec run --project prj-0001 --task <task-id>

# claim/complete まで記録する
specdojo exec run --project prj-0001 --task <task-id> --by agent-1 --track-state

# worktree 隔離で単発実行する
specdojo exec run --project prj-0001 --task <task-id> --worktree

# Ready タスクを自動実行する
specdojo exec run --project prj-0001 --auto --parallel 5

# Ready がなくなるまで連続実行する
specdojo exec run --project prj-0001 --auto --loop --parallel 5

# 指定した track だけを連続実行する
specdojo exec run --project prj-0001 --auto --track data-flow-uc-rewrite --loop --parallel 3

# 登録簿の項目を実行する（開始で in-progress、成功で review、失敗で waiting へ遷移）
specdojo exec run --project prj-0001 --register PJR-0012

# 複数の項目を明示的に in-place で直列実行し、成功IDごとにcommitする
specdojo exec run --project prj-0001 --register PJR-0012 PJR-0013 --in-place --register-commit

# 途中で失敗しても残りの項目を続行する（既定は失敗時に停止）
specdojo exec run --project prj-0001 --register PJR-0012,PJR-0013 --on-failure continue

# 登録簿を flat な条件で絞り込み、ID 昇順に実行する
specdojo exec run --project prj-0001 --register-filter --register-types todo --register-priorities high --register-statuses open --register-limit 3

# 成果物を worktree に隔離して実行し、統合ブランチへ merge back する
specdojo exec run --project prj-0001 --register PJR-0012 --worktree

# app1 の統合先を、この run だけローカルの feature/login にする
specdojo exec run --project prj-0001 --register PJR-0012 --worktree --integration-branch app1=feature/login

# 統合後に読み取り専用 review を行い、完了した todo / issue を自動 close する
specdojo exec run --project prj-0001 --register PJR-0012 --worktree --post-review

# 保護設定で block された提案差分を表示し、確認後に統合先へ commit する
specdojo exec handoff apply --project prj-0001 --register PJR-0012

# worktree 隔離のまま複数項目を並列実行する
specdojo exec run --project prj-0001 --register PJR-0012 PJR-0013 --worktree --parallel 2

# executor/reporter パイプラインの agent を両方の段とも明示して実行する
specdojo exec run --project prj-0001 --register PJR-0012 --executor-by claude-expert-executor --reporter-by claude-reporter --worktree

# 項目ごとに executor を分け、解決結果を確認してから並列実行する
specdojo exec run --project prj-0001 --register PJR-0012 PJR-0013 --executor-by PJR-0012=codex-expert-executor,PJR-0013=claude-expert-executor --reporter-by gemma-reporter --worktree --parallel 2 --dry-run

# 途中で止まった項目を、止まった段（executor、reporter、または統合）から再開する
specdojo exec run --project prj-0001 --register PJR-0012 --worktree --resume

# 親検証の失敗を成果物側で直すため、既存 worktree の executor から再開する
specdojo exec run --project prj-0001 --register PJR-0012 --worktree --resume --resume-from executor

# 再開の指示を plan へ足してから、既存 worktree の executor から再開する
specdojo exec run --project prj-0001 --register PJR-0012 --worktree --resume --resume-from executor --resume-note "個票の完了条件 3 の文書を先に直す"

# Job Definitionから期間ごとのRunを生成して実行する
specdojo exec run --project prj-0001 --job job-weekly-report --input period=2026-W32
```

#### 1.2.4. 詳しい動き

変更範囲の予約では、本文の `docs/`・`src/`・`./` のような広すぎる語を警告して除外します。範囲が空なら `--unknown-scope` に従います。全体を予約する明示的な `targets` / `target_path` や glob は維持し、予約前に広い範囲であることを警告します。準備失敗時は新たに取得した予約を解放し、再実行前からある未統合予約は保持します。schedule の自動選択では同じ run 内の待ち合わせを保ち、run 終了時に解放します。止まった run の予約は、次の予約判定で、残っているものが無ければ外し、worktree かブランチがあれば実際に変更したファイルに絞ります。詳しい推定・回収規則は [[specdojo:exec-operation-guide|exec運用ガイド]] の「変更範囲が重なる項目の順番待ち」を参照します。

`--plan` と `--deliverable` も Schedule のパイプライン宣言を持たないため、`--executor-by` / `--reporter-by` の少なくとも一方を指定したときだけ executor/reporter 2段階で実行します。指定しなかった段は `stage_role` による自動選択で決まります。`--plan` では reporter が scaffold 済みの result を記入するため、frontmatter に `task_id` を持つ plan が必要です。`--by` との併用はエラーです。`--by` に `stage_role` を持つ pipeline 用 agent を指定すると、result 未記入の blocked にはせず、`--executor-by` / `--reporter-by` を使うよう案内するエラーで実行前に拒否します。

指名した agent の rate limit は既定では `stop` です。`wait` は provider の reset / retry-after、次に `rate_limit_policy.cooldown_seconds` を使い、`rate_limit_policy.pinned.max_wait_seconds`（既定8時間）以内なら同じ段を同じ agent で再開します。`fallback` は対応する fallback flag または `rate_limit_policy.pinned.fallback_executor_by` / `fallback_reporter_by` の agent へ1回だけ切り替えます。fallback 未指定時と fallback agent も上限になった場合は停止します。CLI が `exec-defaults.yaml` より優先します。待機中は project の実行ロックを保持します。

設定の既定 fallback（provider 別設定・`routing` を含む）が、alias の解決後にその段の agent と同じ場合は、1 行の案内を出して fallback なしで進めます（再開時は記録済み agent と比較）。`fallback` は `stop` になり、`stop`・`wait` は維持します。CLI の fallback flag で同じ agent を明示した場合は、エラーで停止します。

`connection_error_detection` に一致する接続不能は `--on-rate-limit` の値とは独立して扱い、対応する fallback flag または設定上の fallback agent があれば1回だけ切り替えます。fallback 未指定時は通常の失敗として停止し、同じ agent の再開待ちは行いません。切替元・切替先・時刻・原因は rate limit の切替と同じ pipeline state、evidence、result の経路へ記録します。

agent の指定は repository 共通 roster nickname（`.specdojo/agent-members.yaml`）へ一本化します。手動ターゲット（`--task` / `--register` など）では `--by <nickname>`、`--auto` バッチでは mode 別に `--edit-by` / `--review-by` を使い、バッチ起動は `--auto` に一本化します。解決の優先順位は「単体指定（`--by`）＞ mode 別指定（`--edit-by` / `--review-by`）＞ 自動選択」です。

`--register` は、`--by` を指定しない限り、Schedule タスクの `agent_pipeline`（`sch-strategy-<track>.yaml` の phase 設定）と同じ executor/reporter 2段階で実行します。`stage_role: executor` の agent が成果物を編集・検証し、`stage_role: reporter` の agent が evidence から result を描画します。owner・role からは agent を選びません。agent は個票ごとに次の順で決まります。

1. `--executor-by` / `--reporter-by` で指定した段は、その agent を使います。
2. 個票の `difficulty` に対応する `routing` が `.specdojo/exec-defaults.yaml` にあれば、指定のない段の agent、上限時の扱い、fallback を補います。書式は [[specdojo:exec-config-guide|exec設定ガイド]] の「register の難易度別振り分け」を参照してください。
3. どちらの段も決まらなければ、`stage_role: executor`（`mode: edit` または `mode` 未指定）と `stage_role: reporter` の agent から `priority` 順に自動で選びます。`stage_role` を持たない agent（翻訳専用など）は候補に入りません。

次の場合は実行前にエラーで止まります。

- 1 と 2 を合わせても片方の段しか決まらない場合です。該当する `routing` がない個票での片方だけの指定も含みます。
- 自動選択で、どちらかの段に該当する agent がいない場合です。
- 指定した agent の `stage_role` が段と一致しない場合です。

複数項目では `--executor-by PJR-0001=exec-a,PJR-0002=exec-b` のような項目別指定も使用できます。項目別指定は選択した全項目を含む必要があり、対象外 ID と指定漏れは実行前にエラーになります。`--resume` では、指定のない段は run に記録された agent を引き継ぎます。

`exec scheduler` の claim 保護と選択戦略、`--auto --loop --parallel` の枠管理は [Schedule実行運用ガイド](../guides/schedule-operation-guide.md)、`exec reopen` の実行条件は [exec運用ガイド](../guides/exec-operation-guide.md) を参照します。

登録簿の項目の実行（`--register`・`--register-filter`）は、次のように動きます。

- 項目の選択
  - `--register` は、指定した個票の項目を実行します。
  - `--register-filter` は、`--register-types` / `--register-priorities` / `--register-statuses` のカンマ区切り条件と、正の整数の `--register-limit` で項目を選びます。条件省略時は open かつ実行可能な type が対象です。
- 対象の種類（どちらの選び方でも同じ）
  - 実行できる type: `todo` / `issue` / `change-request` / `question` / `risk`
  - 対象外の type: `epic` / `decision` / `note` / `handoff`
- 実行場所の決まり方
  - 既定は `.specdojo/exec-defaults.yaml` の `run.register_execution`（`worktree` / `in-place`）で選びます。未設定時は互換性のため in-place です。
  - `--worktree` / `--in-place` は設定を上書きします。同時に指定するとエラーになります。
- merge と commit（worktree モード）
  - 成果物の変更を隔離し、状態遷移（`start` / `review` / `waiting`）を直列化したうえで、成功時に merge back します。
  - 統合では、exec branch の途中の commit（`start` の checkpoint・成果物・`review` など）を、統合先の先端を親にした 1 件の commit にまとめ、統合先を fast-forward で進めます。成功した 1 回の実行で統合先に入る commit は 1 件です。競合の解決が要る場合などは、従来どおり畳んだ 1 件と merge commit の 2 件になります（[[specdojo:exec-worktree-guide|exec worktree運用ガイド]] の「自動実行の merge」を参照）。
  - 統合先との競合が翻訳元の版（訳の `translated_from.source_hash` と `docs/<locale>/translated-from.yaml` の値）の行だけの場合は、runner が統合先を exec branch へ取り込み、合わさった原文から計算し直して、親の検証をやり直してから統合します。原文や訳の本文、ほかのファイルの競合では、競合したファイルと続け方を示して止まります（条件と記録は [[specdojo:exec-worktree-guide|exec worktree運用ガイド]] の「自動実行の merge」を参照）。
  - schedule のタスクの worktree 実行（`--auto`・`--track`・`--task`）も同じ形で、統合先に入る commit は 1 件です。完了などのイベントは、統合の後に別の commit で記帳します（題名の形は [[specdojo:schedule-operation-guide|Schedule実行運用ガイド]] の「実行記録の記帳」を参照）。
- 統合後の review
  - `--post-review` または `run.register_post_review: true` を指定すると、merge back の後に完了判定を行い、todo / issue を自動 close できます。
- 並列の指定
  - `--parallel <n>` は worktree モードでのみ指定できます。

`--branch <repo>=<name>` は、register の worktree モードでプロダクトの作業ブランチ名を上書きします。たとえば `specdojo exec run --project prj-0001 --register PJR-0012 --worktree --branch app1=feature/login` と指定します。複数のリポジトリにはオプションを繰り返します。宣言にないリポジトリ、同じリポジトリの重複、空の値、不正な Git ブランチ名は拒否します。別項目のブランチや、手で作った同じ名前のブランチと重なると start 前に停止するため、topic を変えるか、この指定か、`repos[].branch_template` で解消します。自動の連番は付けません。SpecDojo の記帳用のブランチには適用しません。`--resume` では記録済みの名前を使うため指定の繰り返しは不要で、別名への変更は拒否します。

`sync.enabled: true` の場合、`exec run --register` の start・review・waiting と post-review の close は register のブランチへ commit・push します。executor の個票編集は検証後に取り置き、exec の commit には個票・イベントを含めません。取り置いた編集は `review` への遷移と同じ 1 件の commit で専用ブランチへ送るため、専用ブランチに積む commit は成功した 1 項目につき start と review の 2 件です（in-place モードも同じです）。遷移が失敗したときは、編集を作業ツリーの個票へ戻します。worktree モードでは、専用ブランチの commit は run の終わりの取り込みの merge commit 1 件で統合先へ入るため、統合先で作る commit は、項目ごとの統合の 1 件と、run につき取り込みの 1 件です（post-review を使う run は、取り込みが項目ごとに 1 件です）。題名と本文の形は [[specdojo:register-operation-guide|登録簿運用ガイド]] の「記帳の commit の題名と本文」を参照してください。同期の失敗では編集を保持して停止します。設定・復旧は [[specdojo:register-operation-guide|登録簿運用ガイド]] を参照してください。未設定の場合は従来動作です。

プロダクトの作業ブランチ名の既定値は `feature/{topic}` です。`repos[].branch_template` に GitHub flow の `{type}/{topic}`、以前の既定の `exec/{project}-{id}` などを設定できます。commit と merge commit の形の既定と、以前の形へ戻す設定は [[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] の「`repos`のキー」を参照してください。統合の形は `repos[].integration_strategy` の `merge`（既定）・`ff`・`branch-only` で選びます。`ff` は早送りできるときだけ統合し、分岐していれば停止します。自動の rebase や同期 merge は行いません。

`--integration-branch <repo>=<branch>` は、register の worktree モードで、その run に限ってプロダクトリポジトリ `<repo>` の統合先を上書きします。複数リポジトリにはオプションを繰り返します。`<repo>` は `repos[].name` に宣言済みで、`<branch>` はそのリポジトリに存在する有効なローカルブランチでなければならず、リモートブランチの取得やローカルブランチの作成は行いません。同じ `<repo>` の重複、宣言にないリポジトリ、空の値は register の状態を変える前に拒否します。統合先の優先順位は「run の指定 → `repos[].integration_branch` → そのリポジトリの現在のブランチ」です。統合先は run の開始時に決めて記録し、途中や再開までに設定や現在のブランチが変わっても、記録した統合先へ統合します。

複数項目を `--parallel` で実行する場合、指定は選択された各 item run に同じように適用されます。中断した run を `--resume` するときは、開始時の指定を `pipeline-state.json` から再利用するため、オプションを繰り返す必要はありません。再開時に値を再指定する場合、その値は開始時の指定と一致する必要があり、run の途中で統合先を変更・追加する指定は拒否します。result の複数リポジトリ trace には、実際に使った統合先ブランチと統合後の commit snapshot が記録されます。

`--resume` は register の worktree モードの pipeline 専用で、途中で止まった最新の run を、既存 worktree と未コミット成果を保ったまま止まった段から再開します。再開する段は `pipeline-state.json` の記録で決まります。親検証や統合の失敗を成果物側で直すときは `--resume-from executor` を併用し、reporter 段か統合段で止まった run を executor 段へ戻します。統合に成功済みまたは一部のリポジトリを統合済みの run、統合段で止まって worktree が merge の途中の run、`--resume` を伴わない指定、`executor` 以外の値は拒否します。

`--resume-note <text>` は、`--resume --resume-from executor` で戻すときに、再開の指示を run の plan へ足します。指示の中の山括弧を含む語（`reporter-attempt-<n>` など）は、自動でインラインコードに囲みます。`--resume-from executor` を伴わない指定、`--register` の ID が 1 件でない指定、`--register-filter` との併用、空の文字列は、register の状態を変える前にエラーで止めます。

executor・reporter の fallback の指定も、指示を plan へ足す前に検査します。同じ agent の明示指定、存在しない agent、段の役割が違う agent で停止した場合は指示が追記されず、指定を直して再試行しても同じ指示が二重に入りません。

再開に必要な記録が足りない場合と、再開前の統合先の取り込みが競合した場合は、register の状態と worktree の成果を変えずに終了コード 1 で止まります。翻訳元の版の行だけの競合は、計算し直して再開を続けます。再開可能な成果が残っている項目を `--resume` なしで実行した場合も、未統合の成果を守るために止まります。破棄して最初からやり直す場合は `--force-restart` を指定します。段の決まり方、evidence の再利用、統合先の取り込み、状況別の扱いは [[specdojo:exec-operation-guide|exec運用ガイド]] の「register実行の再開」を参照してください。

`.specdojo/exec-defaults.yaml` の `pipeline.post_integration` を設定すると、worktree 実行（register・schedule・job）の統合の commit の後に、親 runner が exec のロックを持ったまま固定の処理を流します。指定できる ID は `build-dist`（`npm run build`）だけで、各要素は `{ id, paths }` です。統合の commit の差分（削除と名前の変更の前後を含む）が `paths` の glob に当たるときだけ実行します。失敗しても統合は戻さず、`dist/.specdojo-build-failed` を置いて次の `exec` を dist-freshness の判定で止めます。成功すると印を消します。結果（`passed` / `failed` / `skipped`）は run の記録の `post-integration.log`（JSON Lines）と標準出力の `[post-integration]` 行に残り、統合段の再開では記録済みの処理を繰り返しません。設定の書き方は [exec設定ガイド](../guides/exec-config-guide.md) を参照します。

`--by` を指定した場合は、単一 agent が成果物編集と result 記入を1回の実行で完結します。

register 実行の対応内容、状態追跡、commit の扱いは [登録簿運用ガイド](../guides/register-operation-guide.md)、実行フロー全体は [exec運用ガイド](../guides/exec-operation-guide.md) を参照します。

`exec run --register ... --resume` は、停止した run の `pipeline-state.json` に記録された `integration_branches` を統合先の既定値として使います。異なる `--integration-branch` を渡すと、記録と指定の両方の名前を示し、登録簿の取り込み・worktree の同期・agent の起動の前に拒否します。

### 1.3. exec queue

#### 1.3.1. 何をするか

`exec queue` は、grade・`exec run`（register・schedule）・統合の後の処理を混ぜた順番を予約ファイルに残し、runner が列ごとに前の段の終わりを待って流します。`--lane` で列を分けると、一つの予約の中で複数の列を並べて流せます。予約は `<execution_path>/queues/<queue-id>.json` に残り、orchestrator のセッションが終わっても消えません。Git の管理下にあるため、記帳の commit と同じく利用者か orchestrator が commit します。

#### 1.3.2. 書式と主なオプション

`Usage: specdojo exec queue [options] [command]`

| コマンド                                        | 内容                                                            |
| ----------------------------------------------- | --------------------------------------------------------------- |
| `exec queue add <queue-id> --step <spec>...`    | 予約を作る。既にある ID は拒否する。ID の付け方は下を参照する   |
| `exec queue append <queue-id> --step <spec>...` | 未完了の予約へ段を足す。実行中も使える                          |
| `exec queue remove <queue-id> <index>`          | まだ始まっていない段を外す。段番号は詰めない                    |
| `exec queue run <queue-id>`                     | 予約を順に流す。止まった予約は止まった段から再開する            |
| `exec queue status [queue-id]`                  | 予約の一覧、または 1 件の各段の状態・終了コード・理由を表示する |
| `exec queue cancel <queue-id> --msg <text>`     | 予約を取り消す。流れている予約は次の段を始める前に止まる        |

`add` と `append` の `--lane <name>` は、後に指定する段と既定値の列を選びます。省略時は `default` 列です。列の名前は小文字・数字・ハイフンで 64 文字以内です。既定値はその列の `exec run` の段にだけ適用し、`grade run`・`exec resume`・build には渡しません。統合先の既定値は register の段にだけ渡し、`--in-place` が無ければ `--worktree` を補います。`--by` を書いた段には executor の既定値を渡しません。

| オプション                                                                | 内容                                                                        |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `--executor-by <nickname>` / `--reporter-by <nickname>`                   | 列の executor と reporter の既定値                                          |
| `--fallback-executor-by <nickname>` / `--fallback-reporter-by <nickname>` | 代わりに使う agent の既定値                                                 |
| `--on-rate-limit <stop\|wait\|fallback>`                                  | 指名した agent が利用上限に達したときの方針の既定値                         |
| `--integration-branch <repo=branch>`                                      | 列のプロダクト統合先。リポジトリごとに繰り返せる                            |
| `add --parallel <n>`                                                      | 同時に流す列の上限（1〜32、既定 1）。`run.max_concurrent_runs` でも制限する |
| `add --on-lane-failure <stop\|continue>`                                  | `--step` の失敗時、ほかの列も止めるか（既定 `stop`）、ほかの列を続けるか    |

段の引数が列の既定値より優先します。統合先の上書きはリポジトリごとです。既定値は予約した段の argv に保存するため、`append` で既定値を変えても既に予約した段は変わりません。`append` で省略した既定値は引き継ぎます。

#### 1.3.3. 例

```bash
specdojo exec queue add 20261206-nightly --project prj-0001 \
  --step "exec run --register PJR-AAAA PJR-BBBB" \
  --step-continue "grade run --kind rulebook --if-busy wait" \
  --step "post-integration build-dist"
specdojo exec queue run 20261206-nightly --project prj-0001
specdojo exec queue status 20261206-nightly --project prj-0001
```

二つの列で agent と統合先を一度ずつ指定し、実行中に段を追加・削除する例です。

```bash
specdojo exec queue add 20261228-development --project prj-0001 \
  --parallel 2 --on-lane-failure continue \
  --lane docs --executor-by editor --reporter-by reporter \
  --fallback-executor-by backup --on-rate-limit fallback \
  --integration-branch cli=feature/docs \
  --step "exec run --register PJR-AAAA" \
  --step "exec run --register PJR-BBBB --executor-by specialist" \
  --lane code --executor-by coder --reporter-by reporter \
  --integration-branch cli=feature/code \
  --step "exec run --register PJR-CCCC"
specdojo exec queue run 20261228-development --project prj-0001
# 別の端末から操作する
specdojo exec queue append 20261228-development --project prj-0001 \
  --lane docs --step "exec run --register PJR-DDDD"
specdojo exec queue remove 20261228-development 2 --project prj-0001
```

#### 1.3.4. 詳しい動き

新しい予約の ID は `<YYYYMMDD>-<topic>`（例: `20261206-nightly`）にします。日付を頭に置くと、`queues/` のファイルが作った日の順に並びます。`exec queue add` は形に合わない ID でも予約を作り、日付を頭に付けた ID を標準エラーで案内します。既存の予約の ID はそのまま使えます。

段は `--step <spec>`（失敗したらその列を止める）と `--step-continue <spec>`（失敗しても次の段へ進む）で、指定した順に並べます。`<spec>` は次の許可リストのどれかで、空白だけで区切ります。引用符とバックスラッシュは拒否し、シェルを通さず specdojo の CLI へ argv として渡します。`--project` を書かない段には予約の project を足します。

| `<spec>` の形                      | 実行する内容                                                                                                                                   |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `grade run ...`                    | `specdojo grade run ...`                                                                                                                       |
| `exec run ...`                     | `specdojo exec run ...`。`--register`・`--register-filter`・`--auto`・`--task` のどれかが要る。`--job`・`--plan` は拒否する                    |
| `exec resume --task <task-id> ...` | `specdojo exec resume --task <task-id> ...`。schedule のタスクの再開を列の段に置ける。`--task` が要り、`--due`・`--dry-run` は拒否する         |
| `post-integration build-dist`      | 統合の後の処理の `build-dist`（`npm run build` の固定 argv）を、project の exec のロックを待って取ってから流す。失敗時の印も統合の後と同じ扱い |

同じ列では子プロセスの終了を待ってから次の段を始め、別の列は `--parallel` の範囲で並べます。並列時の register の段には `--worktree` を補い、先頭の run と `--join` run に分けて、既存の run slot・provider・親検証・状態遷移の上限とロックを使います。`--in-place` は並列の register の段で使えません。並列時に `--if-busy` が無い段には `wait` を補います。schedule や build の排他ロックは従来どおりで、並列の予約でも実処理が順番待ちになることがあります。

並列の予約に schedule の段（`exec run --auto`・`exec run --task`・`exec resume --task`）や `post-integration build-dist` を混ぜると、その段は project の exec のロックを排他で取れるまで、上限なく待ちます。register の段は先頭の run と `--join` run でロックを分け合うため、ほかの列の register の段が入れ替わりで続く間は、排他の段は始まりません。排他の段を先に流したい場合は、register の段と別の予約にするか、同じ列で register の段の前に置きます。待たせたくない schedule の段には `--if-busy fail` か `--if-busy skip` を書きます。どちらも busy なら段を失敗として記録し（`skip` で何も流れなかった段も成功に数えません）、その列は `--on-lane-failure` と `--step-continue` に従います。

`--on-lane-failure stop` は走っているほかの段が終わるのを待ち、次の段を始めません。`continue` は失敗した列の後続だけを止めます。`continue` では、走る段が残る間は予約の状態を `running` のままにして `stopped_step` と `reason` だけを先に記録し、走る段が無くなったときに `stopped` にします。`--step-continue` はその列の次の段へ進みます。停止後は同じ `exec queue run` で失敗した段と未完了の段から再開し、成功した段は繰り返しません。`exec stop --queue` と取り消しはすべての列に効きます。

`append` と `remove` は段の開始・終了の保存と同じ短いロックを使います。空いている列へ足した段は、`--parallel` に余りがあれば、ほかの列の終わりを待たずに始まります。`remove` は `pending` の段だけを `removed` にし、実行中・実行済みの段は拒否します。完了済みの予約への追加・削除は拒否します。既存の version 1 の予約は変更せず使え、列と並列数の無い予約は今までどおり一列で順に流れます。

runner は自分が起動した子プロセスを待ちます。プロセス名の検索で待つことはしません。各段の状態（`pending`・`running`・`succeeded`・`failed`・`removed`）・開始と終了の時刻・終了コードは段ごとに予約ファイルへ書きます。予約の状態は `succeeded`・`completed_with_failures`（`--step-continue` の段だけが失敗）・`stopped`（`stopped_step` と `reason` を記録）・`cancelled` のどれかで終わり、`exec queue run` は `succeeded` のときだけ終了コード 0 を返します。同じ予約は `exec/.locks/queue-<queue-id>.lock` で 1 つの runner だけが流します。runner が落ちて `running` のまま残った予約は、`status` に `running (runner not alive)` と出て、`exec queue run` で途中の段からやり直します。終わっていない予約は `exec status` の末尾の `queues:` にも 1 行ずつ出ます。CLI より新しい版の予約は流さず、CLI を上げるよう案内するエラーになります（[[specdojo:record-event-versioning-guide|記録のイベントの版と移行ガイド]] の「知らない版と値を読んだときのエラー」を参照）。列が 2 つ以上の予約では、`exec queue status` は各段の列名も示します。`exec queue status` と `exec status` の出力を `head` などで途中で切っても、EPIPE の例外を出さずに終了コード 0 で終わります。

何も流さなかった `exec run`・`exec resume` の段は、終了コード 75 の失敗として扱い、`summary` に理由を残します。`--if-busy skip` で別の run を避けたときと、`--register-filter` で選んだ項目がすべて依存待ちだったときです。列の外で実行したときの終了コードは 0 のままです。前の run の終わりを待たせるときは `--if-busy wait` を、流れなくても次へ進めるときは `--step-continue` を使います。条件に合う項目が 1 件も無い `--register-filter` の段は成功です。

`exec queue cancel` は流れている段を止めません。走っている段を区切りまで流してから止め、後で同じ予約を続けるときは `exec stop --queue <queue-id>` を使います（「exec stop」を参照）。

### 1.4. job

#### 1.4.1. 何をするか

`job`は再利用可能な`job-*.yaml`と、その定義からmaterializeされたjob runを扱います。実行自体は`exec run --job`を使います。

#### 1.4.2. 書式と主なオプション

`Usage: specdojo job [options] [command]`

| コマンド              | 用途                                                   | 例                                                                                                    |
| --------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `job list`            | Job Definitionと最終Runを表示する                      | `specdojo job list --project prj-0001`                                                                |
| `job validate`        | `job-*.yaml`を検証する                                 | `specdojo job validate --project prj-0001`                                                            |
| `job checkpoint show` | 最新の checkpoint と、それが属するリポジトリを表示する | `specdojo job checkpoint show job-translate-updated-docs --project prj-0001`                          |
| `job checkpoint seed` | 調べるリポジトリの checkpoint を記録する               | `specdojo job checkpoint seed job-translate-updated-docs --project prj-0001 --carry-from ../specdojo` |
| `where job`           | Job Definition・Run・stateのパスを表示する             | `specdojo where job --project prj-0001`                                                               |

#### 1.4.3. 詳しい動き

Job の最上位に `repo: <name>` を書くと、`projects.<id>.repos` で宣言したそのリポジトリを調べます。`resolve: git_head` と `git_revision: true` の入力はそのリポジトリの Git で解決し、template では `{{repo}}`（名前）と `{{repo_root}}`（ルートの絶対パス）を参照できます。Run JSON と checkpoint はリポジトリを `repo` に記録し、Job の `repo` と最新の checkpoint のリポジトリが違う場合は Run を作らずに止まります。

### 1.5. job checkpoint seed

#### 1.5.1. 何をするか

調べるリポジトリの Git revision を checkpoint として記録します。

#### 1.5.2. 書式と主なオプション

`Usage: specdojo job checkpoint seed [options] <jobId>`

#### 1.5.3. 詳しい動き

`job checkpoint seed <job-id>` は、checkpoint から Git の revision を読む入力（`from_checkpoint` と `git_revision: true`）のキーを、調べるリポジトリの `--revision`（既定 `HEAD`）に設定した checkpoint を `<execution_path>/jobs/seeds/` に記録します。`--carry-from <path>` を付けると、そのリポジトリにある今の checkpoint の revision（または `--carry-revision`）から、`--path`（省略時は `task.paths` の宣言したリポジトリの部分）の内容を取り出し、基点の tree に重ねた親なしの commit を調べるリポジトリに作ります。その commit を checkpoint にするため、次の Run の差分は旧 checkpoint から移した時点までの未処理の変更と、その後の変更を合わせたものになります。commit は `refs/specdojo/job-checkpoints/<job-id>/<key>` から参照し、ブランチ・index・作業ツリーは変えません。`--dry-run` は記録も commit も作らずに内容を表示します。

### 1.6. exec run --job

#### 1.6.1. 何をするか

Job Definition の入力を解決し、Job を実行します。

#### 1.6.2. 書式と主なオプション

`Usage: specdojo exec run [options]`

#### 1.6.3. 例

```bash
# 解決された runner command / analysis reporter を確認する（実行しない）
specdojo exec run --job job-grade-kata --project prj-0001 --input period=2026-W37 --dry-run
```

#### 1.6.4. 詳しい動き

複数の exec・grade・検査を順次実行するには、command Job の `task.command` の代わりに `task.steps` を指定し、同じ `exec run --job` で起動します。各段に `on_failure: stop|continue`（既定 stop）と任意の状態ファイル判定 `completion` を指定できます。`task.lock_wait_seconds`（既定 3600 秒）は project lock の待機上限で、この Job の外側の `--if-busy` より優先します。段の結果は Run JSON の `attempts[].steps` に残り、失敗を含めば終了コード 1、延期だけなら 75、全段成功なら 0 です。retry は同じ実行枠の新 attempt で先頭から実行します。書式は [[specdojo:job-definition-standard|Job 定義標準]]、定義と cron 起動は [[specdojo:job-sequence-guide|順次実行 Job の例]] を参照してください。

`exec run --job`の`--input <key=value...>`はJob入力を指定し、`--scheduled-at`はroutineやCIが論理実行枠を渡す場合に使います。入力定義の `enum` は string / integer / boolean の値、または list の各要素を制限し、integer の `minimum` / `maximum` は値域を制限します。command template では `{{project_id}}` で解決済みプロジェクトIDを、`{{specdojo}}` で現在のrunnerと同じCLI entryを、`{{job_run_id}}` で確定済みjob run IDを参照できます。`job_run_id`は`run.idempotency_key`では参照できません。同じidempotency keyの完了済みRunは再実行せず、失敗済みRunは同じRun IDの次attemptとして実行します。job run は既定で現在の作業ツリーで実行します。`--worktree` を付けるか Job が `task.review` を宣言していれば、worktree で実行して commit し、review の verdict が受理された場合だけ統合します。

委譲先のagentは`task.agent.executor`（および必要なら`task.agent.reporter`）にnicknameで指名します。両方を指名したRunはexecutor→reporterの2段で実行し、resultはreporterが書きます。`--by`は単一agent実行としての差し替え、`--executor-by` / `--reporter-by`は段ごとの差し替えとして、いずれも指名より優先します。`job validate`はnicknameの書式だけを検査するため、実在確認は`--dry-run`で行います。責務境界と記述規約は [Job定義標準](../standards/job-definition-standard.md) を参照します。

`task.mode: command`では、materialize済みの`task.command`をrunnerが直接実行します。終了コード、標準出力、標準エラーはcommand evidenceへ記録され、終了コードが0以外ならagentを起動せずRunをfailedにします。stdout / stderr はredact・64 KiB上限付きログへの参照と同じbounded内容がevidence本体にも入り、判断が必要なJobでは成功時に`task.analysis.agent`へ渡されます。analysis reporterは参照先ログや作業ツリーを追加で読まず、このevidence本体から判断します。commandのrunner実行を`--by` / `--executor-by`でagent実行へ差し替えることはできません。analysis agentだけは`--reporter-by`で差し替えられます。

### 1.7. routine

#### 1.7.1. 何をするか

`routine` は `rtn-*.yaml` の定義に基づき、schedule の依存グラフとは独立にタスクを定期実行します。CLI は常駐せず、外部スケジューラ（cron / CI の scheduled workflow）から `routine run --due` を冪等に呼び出します。

#### 1.7.2. 書式と主なオプション

`Usage: specdojo routine [options] [command]`

| コマンド           | 用途                                                     | 例                                              |
| ------------------ | -------------------------------------------------------- | ----------------------------------------------- |
| `routine list`     | 定義・due 状態・最終実行を表示する                       | `specdojo routine list --project prj-0001`      |
| `routine status`   | 状態・busy skip の流し直し待ち・直近の実行履歴を表示する | `specdojo routine status --project prj-0001`    |
| `routine validate` | `rtn-*.yaml` を検証する                                  | `specdojo routine validate --project prj-0001`  |
| `routine publish`  | 手元の報告を UTC 日付ごとに 1 commit で公開する          | `specdojo routine publish --project prj-0001`   |
| `routine run`      | due な routine を実行し、`last_run` を記録する           | `specdojo routine run --project prj-0001 --due` |
| `where routine`    | routine 関連パスを表示する                               | `specdojo where routine --project prj-0001`     |

主要オプション:

| オプション  | 用途                                            |
| ----------- | ----------------------------------------------- |
| `--due`     | due と判定された routine だけを対象にする       |
| `--id <id>` | due 判定と無関係に特定の routine を即時実行する |
| `--dry-run` | 実行も `last_run` 記録も行わず、対象を表示する  |
| `--force`   | sync/routine の取り合いを飛ばして実行する       |

#### 1.7.3. 詳しい動き

schedule / register / job / routine の使い分けの基準は [exec運用ガイド](../guides/exec-operation-guide.md) の `実行経路の使い分け` を参照します。

### 1.8. routine run

#### 1.8.1. 何をするか

due な routine、または指定した routine を実行します。

#### 1.8.2. 書式と主なオプション

`Usage: specdojo routine run [options]`

#### 1.8.3. 例

```bash
# due な routine をまとめて実行する（cron / CI から呼ぶ想定）
specdojo routine run --project prj-0001 --due

# 特定の routine を due 判定と無関係に即時実行する
specdojo routine run --project prj-0001 --id rtn-daily-register-sweep

# 実行内容を確認する（実行も last_run 記録もしない）
specdojo routine run --project prj-0001 --due --dry-run
```

#### 1.8.4. 詳しい動き

`action` は単一オブジェクト、または先頭から順に実行する1件以上の配列を受け付けます。単一オブジェクトの `action.kind`、配列の各要素の `kind` は `job` または `specdojo` を受け付けます。`job` は実行内容と入力検証を参照先の Job Definition に委ね、`exec run --job` 経由で実行ロックに従います。`specdojo` は `args` に書いた specdojo サブコマンド（例: `[dashboard, build]`）へ `--project` を付けて直接起動し、実行ロックを取りません（agent を呼ばない読み取り・派生生成専用。`exec` と `--project` は `args` に書けません）。`register` / `exec-auto` / `exec-resume` / `exec-cycle` の旧 kind は廃止済みです。定義ファイルの配置、`interval`または`trigger.cron`の書式、複数 action の失敗方針、due判定は [routine運用ガイド](../guides/routine-operation-guide.md) を参照します。

各 routine の実行完了時には、端末側の `routine-state.json` の最新状態とは別に、同じ保存先の `routine-runs.jsonl` へ `routine_id`、`scheduled_for`、開始・終了時刻、結果、job run ID（`specdojo` action・無変更の Job では空）を1実行1行で追記します。この履歴が dashboard の「routine 実行状況（昨日・本日）」の正本です。保存先は `$XDG_STATE_HOME/specdojo/`（未設定時は `~/.local/state/specdojo/`）以下で、`where routine` から確認できます。旧 `generated/` のファイルは初回利用時にコピーし、新しい状態を優先します。job run のない失敗は `<execution_path>/routines/failures/` に手元の診断として保存し、commit しません。成功した Job が何も変更しなかった場合も Run 記録を commit せず、端末側の `noop` 記録で冪等性と checkpoint を保ちます。

`sync` が有効な project では、routine 定義の `policy.lease`（boolean、既定 `true`）で回ごとの取り合いを選びます。dashboard の再生成や見張りなど、clone 間で重複してもよい routine には `false` を指定します。この routine は lease の取得・完了の印を commit・push せず、remote に届かなくても実行します。同じ clone の routine 実行ロックは引き続き使います。

- lease の置き場: `sync.branches.routine.branch`（既定 `project/<project-id>/sync/routine`）です。最初の lease 付き実行がリモートの統合ブランチから作ります。ここへ新たに送る commit は `<execution_path>/routines/leases/<routine-id>/<回>.json` の取得と完了の印だけです。`register branch-merge`・`branch-refresh` の対象には入りません。
- 取り合い: 印を fetch し、実行中の印を commit して force なしの push が通った clone だけが実行します。競合した clone は読み直し、取得済みなら skip します。回は cron の予定時刻、interval の区切りの始まり（Unix 時刻 0 起点）です。手動の `--id` も直近の回を取ります。
- 期限: 実行中の印は `policy.lease_ttl`（既定 `6h`）を過ぎると取り直せます。完了の印は期限で削除せず、古い回も二重実行を防ぎます。取得を失った clone は別の clone の完了を上書きできません。busy で skip して流し直しを待つ回は、完了の印を付けずに実行中の印を外し、次の `routine run --due` やほかの clone が取り直せます。
- 通信失敗: 取得できない回は `warning:` と端末側履歴の `skip_reason: lease`・`retry_pending: true` を残し、終了コード 0 で次の確認へ回します。完了の push、または busy の skip で印を外す push が失敗した場合は警告を残し、lease の期限後に取り直せます。`--force` は取得を飛ばし、完了の印と履歴に `forced: true` を残します（`policy.lease: false` なら印は作りません）。

Job の実行・review 記録（`runs/job/`）、見張りの events・diagnoses・制御記録（`watch/`）、routine の失敗記録は作業ツリーへ保存し、Git に入れません。読み返し・`exec watch`・Job の idempotency と checkpoint はこの手元の記録を読みます。review 付き Job は成果物だけを commit・review し、受理した実行の記録を呼び出し元へ写してから worktree を撤去します。新しい clone へは記録を共有しないため、clone 間の二重実行防止には routine の lease を使います。

### 1.9. routine publish

#### 1.9.1. 何をするか

手元の未公開の共有状態の報告を UTC 日付ごとにまとめて公開します。

#### 1.9.2. 書式と主なオプション

`Usage: specdojo routine publish [options]`

#### 1.9.3. 詳しい動き

報告は `routine publish --project <id> [--date YYYY-MM-DD]` が、手元の `reports/` の未公開ファイルのうち、共有の状態の報告だけをまとめて commit・push します。見張り・`night-orchestrator`・`trace stale --report` の報告は手元の状態の報告で、`.gitignore`（`config init` の既定の除外）で外すため、git status に出ず公開されません。すでに追跡している報告は `register branch-guard` の範囲のため index から外さず、追跡を続けます。日付は UTC の当日が既定で、報告本文の対象日とは別の公開枠です。外部スケジューラから夜間処理の最後などに 1 日 1 回呼びます。

- 公開先は lease ブランチ名に `-reports` を付けた別ブランチ（既定 `project/<project-id>/sync/routine-reports`）です。統合ブランチから新しく作るため、旧 routine ブランチの未統合 lease commit も取り込みません。
- 報告と `reports/.published/<UTC日付>.json` を同じ commit に入れ、同日中の再実行・別 clone からの実行は追加 commit を作りません。公開後に増えた報告は次の日の公開へ回します。変更が無ければ commit しません。複数 clone で競合したときは先に公開した snapshot を採用します。必要な報告は公開を担当する clone へ集めてから実行してください。
- `register branch-merge` は報告ブランチを取り込みます。未公開の写しと衝突する場合は `deferred` になり、次の日の公開後に再実行します。`register branch-push|branch-refresh --sync routine` と guard の routine の範囲もこの報告ブランチです。
- 導入時は `config init` が示す `.gitignore` に合わせ、追跡済みの `watch/`・`runs/job/`・`routines/failures/` を履歴を書き換えず index から外します。旧 routine ブランチだけに残る未統合の報告は、報告ファイルだけを手元へ写して日次公開します。旧ブランチ全体を merge しません。統合済みの旧 lease・watch・Job 記録は取り込みと range guard を妨げません。

## 2. 止める・見張る・再開する

### 2.1. exec stop

#### 2.1.1. 何をするか

`exec stop` は、走っている `exec run --auto`（`--loop` を含む）・`exec cycle` に、新しいタスクを claim せず、走っているタスクを統合（reporter と記帳を含む）まで終えてから抜けるよう指示します。設定の変更・feature ブランチの統合・dist の作り直しを、タスクを途中で切らずに区切りで行うために使います。SIGTERM で止めた場合と違い、`exec resume` での手当ては要りません。

#### 2.1.2. 書式と主なオプション

`Usage: specdojo exec stop [options]`

| コマンド                                                                         | 内容                                                                                                                                                                             |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `exec stop --msg <text>`                                                         | project のすべての auto run に止める指示を出す                                                                                                                                   |
| `exec stop --track <track> --msg <text>`                                         | `--track <track>` で起動した auto run だけに指示を出す                                                                                                                           |
| `exec stop --queue <queue-id> --msg <text>`                                      | 予約の列と、その列の段として走っている auto run・`grade run` に指示を出す                                                                                                        |
| `exec stop --grade <run-id> --msg <text>`                                        | `--run-id <run-id>` で流している `grade run` に指示を出す（[[specdojo:command-reference-grade\|CLIコマンドリファレンス（grade）]] の「grade」の `grade run` の中断の説明を参照） |
| `exec stop --cancel [--track <track> \| --queue <queue-id> \| --grade <run-id>]` | 指示を取り消す。まだ抜けていない run は、次のタスクが終わった区切りから claim を再開する                                                                                         |

#### 2.1.3. 例

```bash
specdojo exec stop --project prj-0001 --msg "exec-defaults の providers を変える"
specdojo exec status --project prj-0001
# 抜ける前なら取り消せる
specdojo exec stop --project prj-0001 --cancel
# 予約の列を区切りで止め、作業の後に同じ列を続ける
specdojo exec stop --project prj-0001 --queue nightly --msg "feature を統合する"
specdojo exec queue run nightly --project prj-0001
```

#### 2.1.4. 詳しい動き

- 指示は `exec/.locks/stop-requests/` に置かれ、run は各タスクが終わるたび（と、タスクを準備する前）に読みます。指示を見た run は `[run] stop requested ...` を出し、走っているタスクが終わるのを待ちます。
- 止まった run は、止めた記録を `<execution_path>/exec/stops/<対象>/<UTC>-<乱数>.json`（対象・理由・指示と停止の時刻）に残し、`[run] stopped by exec stop ...` を出して終了コード 76 で終わります。先に失敗したタスクがあっても終了コードは 76 で、タスクの失敗記録は残ります。`exec cycle` は要約に `auto=stopped` を出し、同じく 76 で終わります。記録は run の終わりの記帳の commit に含めます。
- 予約の列への指示は、走っている段が終わった区切りで列を `stopped` にします（`reason` は `stopped by exec stop: <text>`）。終了コード 76 で抜けた段は失敗とせず `pending` に戻すため、`--step-continue` の段でも飛ばされません。同じ `exec queue run <queue-id>` で、止めた段から再開します。project や track への指示で段の auto run が止まった場合も、列は同じくその段で止まります。
- `exec status` の末尾の `stop requests:` と、`exec queue status` の `stop=requested (<text>)` に、開いている指示が出ます。run が指示を見た後は `draining: no new tasks; waiting for <n> running task(s) (<task-id>...)` と、終わりを待っているタスクを示します。
- 走っている auto run（予約の列なら列の runner）がない対象への指示は `Nothing to stop: ...` で、同じ対象への二重の指示は `A stop request ... already exists` で拒否し、どちらも終了コード 1 で終わります。指示のない対象の `--cancel` も `No stop request for ...` で終了コード 1 です。
- `exec-defaults` は run の起動時に 1 度だけ読まれます。設定を変えたら、止まった run の後に新しく起動し直してください。

### 2.2. exec watch

#### 2.2.1. 何をするか

`exec watch` は、見張り（`orchestrator watch-scan`）の記録 `execution/watch/events/`（昔の `execution/watch/watch-events.jsonl` も）を読み、指定した種類のイベントが新しく足されるまで待ちます。当たった行を出して終了コード 0 で終わります。記録を読むだけで、記録・状態・worktree を変えません。待ち始めた後に足された行だけを見るため、前に起きたイベントも拾う場合は `--since` を付けます。イベントは見張りが動いた回に足されるため、待つ時間の細かさは見張りの間隔で決まります。見張りの記録は [[specdojo:exec-watch-guide|実行の見張りガイド]] の「止まった実行を見張る」、オーケストレーターの使い方は同じガイドの「立ち上げたままのオーケストレーターと共存する」に従います。

#### 2.2.2. 書式と主なオプション

`Usage: specdojo exec watch [options]`

| オプション                | 内容                                                                                                                                                                                                                |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--event <kinds>`         | 待つイベントの種類（`,` 区切り）。`stalled`（止まった）・`cleared`（止まりが解けた）・`remedy`・`remedy_stopped`（手当てを打った・回数の上限で止めた）・`paused`・`resumed`（見張りの停止と再開）。既定は `stalled` |
| `--state <states>`        | 状態で絞る。`stalled` は止まった状態（`blocked`・`deferred`・`waiting`・`review`・`stopped` など）、`cleared` は解けた後の状態（`done` など）                                                                       |
| `--category <categories>` | `stalled`・`remedy`・`remedy_stopped` の理由の種類で絞る（例: `needs_decision`）                                                                                                                                    |
| `--target <ids>`          | タスク・register 項目・列の ID で絞る                                                                                                                                                                               |
| `--since <time>`          | この時刻（ISO 8601）以降に足された行も対象にする                                                                                                                                                                    |
| `--timeout <duration>`    | 待つ上限。`<正の整数><s\|m\|h\|d>`。上限まで当たらなければ終了コード 124 で終わる                                                                                                                                   |
| `--interval <duration>`   | 記録を読む間隔。既定は `5s`                                                                                                                                                                                         |
| `--json`                  | 当たった行を記録の JSON のまま出す                                                                                                                                                                                  |

#### 2.2.3. 例

```bash
# 止まったものか、終わったものが出るまで待つ（後ろで流して終わりの通知で起きる）
specdojo exec watch --project prj-0001 --event stalled,cleared --timeout 8h
# 手で流した register 項目が waiting になるか、done で解けるまで前で待つ
specdojo exec watch --project prj-0001 --event stalled,cleared --state waiting,done --target PJR-XXXX --timeout 2h
```

#### 2.2.4. 終了コード

当たった行は標準出力、待ち始めと上限の知らせは標準エラー出力に出します。引数の誤りなどの異常は終了コード 1 です。

### 2.3. exec resume

#### 2.3.1. 何をするか

既存の run と worktree を引き継ぎ、中断した Schedule のタスクを再開します。

#### 2.3.2. 書式と主なオプション

`Usage: specdojo exec resume [options]`

| オプション | 用途                                           |
| ---------- | ---------------------------------------------- |
| `--due`    | 再開時刻を迎えた利用制限延期 task を対象にする |

`exec run` と共通のオプションは、「exec run」の主要オプションの表で、対象に `resume` を含む行を参照してください。

#### 2.3.3. 詳しい動き

schedule の `exec resume` は `--task` を省略すると、`doing` と pipeline の状態参照を持つ reporter・統合段の `blocked` task を選び、`--parallel` の上限で再開します。executor 段の `blocked` task は自動選択せず、個別に指定します。`--due` は期限に達した利用制限延期 task のみを選びます。

schedule の `exec resume --task <task-id> --resume-from executor` は、executor が成功した後の段で止まった pipeline などを、既存 worktree・変更・同じ run を引き継いで executor → reporter → 統合の順に再実行します。`--task` は必須で、`--due` とは併用できず、`executor` 以外の値は拒否します。対象の状態、拒否の条件、plan を編集してから再開する手順は [[specdojo:exec-operation-guide|exec運用ガイド]] の「blockedタスクの復帰」を参照してください。

### 2.4. exec release

#### 2.4.1. 何をするか

claim されたタスクを `todo` に戻します。

#### 2.4.2. 書式と主なオプション

`Usage: specdojo exec release [options]`

| オプション         | 用途                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------ |
| `--reset-worktree` | 解除した task の exec worktree とブランチを、未 commit・未統合の変更を退避してから破棄する |
| `--all-blocked`    | project のすべての `blocked` task を `todo` へ戻す（`--task` は無視）                      |

#### 2.4.3. 詳しい動き

他の actor の claim に対する `--force` は人に限ります。ただし `exec release --by specdojo-orchestrator --force` は、claim に記録された runner PID の終了を CLI が確認できる場合にも使えます。現在の project の run lock に生存 PID がある場合は task と PID を示して拒否し、PID・lock の記録不足や読み取り失敗などで判定できない場合も理由を示して拒否します。その場合は人が `--force` で解除できます。旧 claim や runner を伴わない手動 claim には判定情報がないため、この例外を使えません。

解除時は run lock を取得して新規実行・再開との競合を防ぎます。終了した run の lock がまだ新しい場合は、既存の stale 判定を満たすまで拒否します。成功した release event の `meta.release_stopped_claim_run` に確認した PID と lock token、`meta.release_claim_owner` に元の所有者を記録します。`--all-blocked` でも task ごとに同じ条件を確認します。`--reset-worktree` と `--all-blocked` をオーケストレーターが使う場合は、利用者の承認を得る運用を続けます。

### 2.5. exec handoff

#### 2.5.1. 何をするか

保護設定のために止まった worktree 実行の提案差分を確認し、統合先へ適用します。

#### 2.5.2. 書式と主なオプション

`Usage: specdojo exec handoff [options] [command]`

#### 2.5.3. 詳しい動き

`exec handoff apply --register <PJR-ID>` は、worktree 実行が `agent-config-write` で waiting になった項目の最新 result から提案差分を読み、統合先へ適用して commit します。コマンドは差分を必ず表示し、対話では `y` / `yes`、非対話実行では `--yes` による明示確認がなければ何も変更しません。提案差分がない、切り詰められている、値が `[REDACTED]` に伏せられている、申し送りの対象パスと一致しない、保護対象外のパスを含む、統合先へ適用できない、対象パスに既存変更がある場合は commit 前に停止します。複数リポジトリでは `# repo: <name>` で区切られた差分を、宣言済みの各統合先へ限定 commit します。`package.json` を適用した場合は、依存定義を変更したか確認して対応する lock ファイルを再生成・commit し、その後に表示された `exec run --register ... --worktree --resume` を実行します。

### 2.6. exec unblock

#### 2.6.1. 何をするか

`blocked` のタスクを `doing` に戻します。

#### 2.6.2. 書式と主なオプション

`Usage: specdojo exec unblock [options]`

| オプション    | 用途                                                 |
| ------------- | ---------------------------------------------------- |
| `--take-over` | 解除と同時に claim の持ち主になる（人の actor だけ） |

## 3. 確かめる

### 3.1. exec validate

#### 3.1.1. 何をするか

Schedule・event・実行記録の配置と lock の Git 除外を検証します。

#### 3.1.2. 書式と主なオプション

`Usage: specdojo exec validate [options]`

#### 3.1.3. 詳しい動き

`exec validate --all-projects --records-only` は、設定の `projects` を順に検査し、いずれかに違反があれば終了コード 1 を返します。`--commit <rev>` も指定できます。`external_projects` は対象外で、`--project` との併用はできません。

検査するものと結果の扱いは、モードごとに違います。

| モード            | 検査するもの                                                           | 一部だけの run 記録（欠落）              | そのほかの配置違反、Git に無視されない lock、Git 確認失敗 |
| ----------------- | ---------------------------------------------------------------------- | ---------------------------------------- | --------------------------------------------------------- |
| 通常              | schedule・event、実行記録の配置、lock の Git 除外                      | `WARN:` で報告。欠落だけなら終了コード 0 | エラー（終了コード 1）                                    |
| `--records-only`  | 実行記録の配置、exec のイベントの schema・ファイル名、lock の Git 除外 | `ERROR:` で報告。終了コード 1            | エラー（終了コード 1）                                    |
| `--schedule-only` | schedule・event だけ                                                   | 検査しない                               | 検査しない                                                |

次のものは、通常と `--records-only` のどちらでも、エラーにも警告にもしません。

- evidence 導入前の run: plan・result がそろい、state・evidence がない
- 移行後の先行試行: state・evidence だけがあり、同じ出どころ・項目の別 run に plan・result の対がある
- 止まった run: plan・result・state がそろって evidence がなく、state のいずれかの段が `blocked` か `failed` で、`running` の段がない（state が読めない場合と形が違う場合は除外しない）
- 試行を別の run に分けていた旧い Job の run: plan・result・state・evidence がなく、`job-run.json` が同じ Job の別 run にある plan か result を指す
- 人が行った作業の run（result が `execution: human`）: result だけがある
- まだ実行していない run: `exec plan` で作った、`run_state: not_started` の plan だけがある
- 旧 `exec/plans/`・`results/`・`evidence/` の記録
- `execution/grade/generated/` と、空の lock のディレクトリ

`--records-only --commit <rev>` は、作業ツリーではなく `<rev>` の tree の記録を検査します。未 commit の run や空のディレクトリは対象にしません（pre-push の検査で使います）。

通常時と `--records-only` は実行記録と exec のイベントのパス長も検査し、リポジトリの根から160文字を超えたパスを `[path-too-long]` と終了コード 1 で報告します。過去の記録の除外条件と Windows の配置の計算は [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]] を参照してください。

`--records-only` は、`<execution_path>/exec/events/` の各 `*.json` を `docs/specdojo/schemas/v1/exec-event.schema.yaml` で検査し、違反を `[invalid-event]`、`task_id` のディレクトリと `ts` に合わない置き場・ファイル名を `[event-filename]` として終了コード 1 で報告します。`exec/events/` の直下の昔の名前（`ts`・`by`・`task_id`・`type` を含む名前）も通します。`--commit <rev>` では `<rev>` の tree にあるイベントの内容を検査します。形・ファイル名の規則・昔の形の読み替えは [[specdojo:record-event-versioning-guide|記録のイベントの版と移行ガイド]] を参照してください。

今の `sch-*.yaml` に無いタスクの古いイベントは、状態を作るときに読み飛ばし、イベントの件数・タスクの数・タスクの例を数件だけ示す 1 行の警告にまとめます。1 件ずつの一覧は `specdojo exec validate --list-historical-events` で出します。

### 3.2. exec trial

#### 3.2.1. 何をするか

`exec trial`は、同一タスクの既存planを複数agentへ同じ内容で渡し、agent名を含む独立worktreeとbranchで試行します。Schedule eventとregister状態は変更しません。

#### 3.2.2. 書式と主なオプション

`Usage: specdojo exec trial [options] [command]`

| サブコマンド | 用途                                                            |
| ------------ | --------------------------------------------------------------- |
| `run`        | 2つ以上のagentで試行し、客観指標を中央の比較記録へ集約する      |
| `status`     | plan/promptハッシュとagent別指標を表示する                      |
| `rate`       | 判断・文章・範囲遵守の人手評価（1〜5）と注記を記録する          |
| `adopt`      | 成功trialを現在branchへmergeし、残りのworktree/branchを破棄する |
| `discard`    | 成果を採用せず全worktree/branchを破棄し、比較記録だけを残す     |

#### 3.2.3. 例

```bash
specdojo exec trial run \
  --project prj-0001 \
  --plan docs/ja/projects/prj-0001/execution/runs/schedule/<task-id>/<run-id>/plan.md \
  --base <commit-before-completed-work> \
  --agent agent-a agent-b \
  --reporter-by reporter-a \
  --parallel 2

# executorとreporterを組で比較する場合
specdojo exec trial run \
  --project prj-0001 \
  --plan docs/ja/projects/prj-0001/execution/runs/schedule/<task-id>/<run-id>/plan.md \
  --base <commit-before-completed-work> \
  --pair executor-a=reporter-a executor-b=reporter-b

specdojo exec trial status --project prj-0001 --comparison <comparison-id>
specdojo exec trial rate --project prj-0001 --comparison <comparison-id> --trial agent-a --judgment-quality 4 --writing-quality 4 --scope-adherence 5
specdojo exec trial adopt --project prj-0001 --comparison <comparison-id> --trial agent-a
```

#### 3.2.4. 詳しい動き

`run` は plan frontmatter の `task_id` / `mode` / `project_id` を要求します。`--base` は worktree の起点となる commit-ish で、省略時は HEAD です。plan 自体が起点に存在しなくても、指定した現在の plan 内容を全 trial へ共通で渡します。

`--agent` と任意の `--reporter-by` では、reporter なしまたは全 trial 共通の reporter で比較します。`--pair <executor>=<reporter>...` は 2 組以上を指定し、executor と reporter を一組として比較します。`--pair` は `--agent` / `--reporter-by` と併用できません。reporter の失敗分類のうち `evidence_blocked` は、reporter の申告ではなく、executor evidence から runner が機械判定した blocked を表します。

`--base` の互換性確認、比較記録の項目、親検証の扱い、採用前の確認は [[specdojo:exec-operation-guide|exec運用ガイド]] の「同一planによるagent比較」を参照してください。`pipeline.parent_validations` に指定できる ID と検査内容は [[specdojo:exec-config-guide|exec設定ガイド]] の「exec-defaults」にあります。

記録先は`<execution_path>/exec/trials/<項目 ID>/<comparison-id>/`で、`<comparison-id>`は`<UTC>-<乱数>`の形です。`status`・`rate`・`adopt`・`discard`の`--comparison`には、`<comparison-id>`、`<項目 ID>/<comparison-id>`、旧形式の ID のどれかを渡します。agent選定への反映は自動化せず、人が複数比較を確認して `.specdojo/agent-members.yaml` を更新します。

### 3.3. exec smoke

#### 3.3.1. 何をするか

`exec smoke` は、統合済み項目の確認を、project 固有の動作確認用個票で一括実行します。

#### 3.3.2. 書式と主なオプション

`Usage: specdojo exec smoke [options]`

| オプション                 | 内容                                                                |
| -------------------------- | ------------------------------------------------------------------- |
| `--project <id>`           | 対象 project。省略時は register と同じ解決規則                      |
| `--register <id>`          | 確認用個票の ID（必須。project ごとに指定）                         |
| `--targets <ids>`          | 確認対象の項目 ID（必須。カンマ区切り。review / done の個票が必要） |
| `--executor-by <nickname>` | executor（必須。alias 指定可）                                      |
| `--reporter-by <nickname>` | reporter（必須。alias 指定可）                                      |
| `--by <actor>`             | 対象追記・reopen の actor。既定 `specdojo-orchestrator`             |
| `--worktree-base <path>`   | exec run へ渡す worktree の基準ディレクトリ                         |
| `--dry-run`                | 入力を検証して手順を表示。書き込み・commit・agent 起動は行わない    |

#### 3.3.3. 例

```bash
specdojo exec smoke --project prj-0001 --register PJR-AB12 \
  --targets PJR-CD34 --executor-by claude-executor --reporter-by gemma26-reporter
```

#### 3.3.4. 詳しい動き

確認用個票の本文に、次のような対象一覧を 1 か所用意してください。空の一覧も使えます。`（PJR-XXXX・PJR-YYYY）のうち` という書式も読みます。

```markdown
<!-- specdojo:smoke-targets -->

PJR-XXXX・PJR-YYYY
<!-- /specdojo:smoke-targets -->
```

実行順は対象 ID の追記と commit、確認用個票の reopen と commit、記帳の専用ブランチの取り込み、`exec run --register --worktree`、今回追加された start / review event と最終状態の確認です。対象追記・commit は既存の register lifecycle ロック内で行い、同一 project の smoke は直列化します。既存 ID は重複追記しません。確認用個票は edit タスクで done / open / review のいずれかを要求し、open / review では reopen を省略します。既存の未 commit 変更が個票・event にある場合は、上書きせず停止します。

取り込みの段（`[smoke:merge]`）は、`sync` が有効な project だけで動きます。reopen は専用ブランチへ commit され、`exec run` は現在のブランチの個票を読むため、`register branch-merge` と同じ処理で専用ブランチを現在のブランチへ取り込んでから `exec run` を始めます。無効な project ではこの段を飛ばし、`--dry-run` にも表示しません。取り込めないときは `exec run` を始めずに止まります。

#### 3.3.5. 終了コード

成功時は終了コード 0 と、対象 ID・実体 actor・start / review event ID を表示します。actor は alias の解決先となる executor nickname と両 event で一致する必要があります。レートリミットは `stop` を指定して実行します。失敗時は終了コード 1 と `[smoke:preflight|targets|reopen|merge|run|verify]`、理由を出力し、それ以降の段を実行しません。途中の記帳 commit は残ります。waiting / in-progress になった確認用個票は、run の記録を調べ、通常の `exec run --resume` などで解決してから再実行してください。

close は人が各項目の完了条件を確認して `register close --commit` で行います。runner 本体を変更した場合は、統合後に build し直し、新しいプロセスで smoke を実行してください。

## 4. 記録と作業場所の保守

### 4.1. exec worktree

#### 4.1.1. 何をするか

`exec worktree` は、claim 済みタスクを段階ごとに確認しながら隔離実行するための分割コマンドです。

#### 4.1.2. 書式と主なオプション

`Usage: specdojo exec worktree [options] [command]`

| サブコマンド | 用途                                                                          |
| ------------ | ----------------------------------------------------------------------------- |
| `prepare`    | plan、result、claim event を checkpoint commit し、task worktree を作成する   |
| `status`     | task state、actor、worktree、差分、統合状態を表示する                         |
| `agent`      | task worktree 内で agent command を1回実行する                                |
| `commit`     | 対象 result と成果物変更を exec ブランチへ commit する                        |
| `merge`      | exec ブランチを現在のブランチへ merge する                                    |
| `remove`     | 統合済み task worktree を削除する                                             |
| `prune`      | worktree のない exec ブランチを監査し、現在の HEAD に統合済みのものだけを削除 |

#### 4.1.3. 例

```bash
specdojo exec worktree prepare --project prj-0001 --task <task-id>
cd <worktree-path>
specdojo exec worktree agent --project prj-0001 --task <task-id>
specdojo exec worktree commit --project prj-0001 --task <task-id>
cd <merge-target-worktree>
specdojo exec worktree merge --project prj-0001 --task <task-id>
specdojo exec worktree remove --project prj-0001 --task <task-id> --delete-branch

# 孤立ブランチを確認してから、安全に削除する
specdojo exec worktree prune --project prj-0001 --dry-run
specdojo exec worktree prune --project prj-0001
```

#### 4.1.4. 詳しい動き

詳細な安全条件は [exec worktree運用ガイド](../guides/exec-worktree-guide.md) を参照します。

### 4.2. exec worktree prepare

#### 4.2.1. 何をするか

claim 済みタスクの checkpoint と隔離用の worktree を準備します。

#### 4.2.2. 書式と主なオプション

`Usage: specdojo exec worktree prepare [options]`

#### 4.2.3. 詳しい動き

`prepare` は root と tracked `package-lock.json` を持つ独立 package で `npm ci` を実行し、task worktree 内に書き込み可能な `node_modules` を準備します。過去の共有シンボリックリンクがある場合は、リンク先を変更せず実体ディレクトリへ置き換えます。install に失敗した場合、agent は起動されず task worktree が保持されます。

### 4.3. exec worktree prune

#### 4.3.1. 何をするか

worktree のない孤立した exec ブランチを監査し、統合済みのものを削除します。

#### 4.3.2. 書式と主なオプション

`Usage: specdojo exec worktree prune [options]`

#### 4.3.3. 詳しい動き

`prune` は登録済み worktree が使うブランチを対象外にし、孤立していても未統合のブランチは `kept (not merged)` として保持します。削除には `git branch -d` 相当だけを使います。

### 4.4. exec archive

#### 4.4.1. 何をするか

実行記録の plan を削除します。`--delete` を付けない呼び出しは無作用です。

#### 4.4.2. 書式と主なオプション

`Usage: specdojo exec archive [options]`

#### 4.4.3. 詳しい動き

`exec archive`（`--delete` なし）と `exec run --archive-on-success` は、無作用であることと、指定しなくても実行記録が通常の run ディレクトリに残ることを標準エラー出力で警告します。引数の受け付けと既存の処理結果は維持します。`exec archive --delete` は警告なしで plan だけを削除し、result は残ります。記録の保管期間は変わりません。

### 4.5. exec shorten-run-dirs

#### 4.5.1. 何をするか

項目 ID を繰り返す旧い run のディレクトリ名を短い形へ移します。

#### 4.5.2. 書式と主なオプション

`Usage: specdojo exec shorten-run-dirs [options]`

#### 4.5.3. 詳しい動き

`exec shorten-run-dirs` と `exec move-events` は、版を上げたときに記録の移行の入口 `migrate-records.js` の段として流します。専用ブランチを有効にした project での手順は [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]] の「既存記録の移行」、イベントの名前の規則は [[specdojo:record-event-versioning-guide|記録のイベントの版と移行ガイド]] を参照してください。

### 4.6. exec move-events

#### 4.6.1. 何をするか

昔の名前の exec イベントを task ごとのディレクトリへ移し、stage します。

#### 4.6.2. 書式と主なオプション

`Usage: specdojo exec move-events [options]`

### 4.7. exec records prune

#### 4.7.1. 何をするか

閉じて指定した日数がたった register の項目と schedule のタスクの実行記録を、作業ツリーと Git の追跡から外し、stage します。commit は人が行います。

#### 4.7.2. 書式と主なオプション

`Usage: specdojo exec records prune [options]`

| オプション            | 内容                                                                   |
| --------------------- | ---------------------------------------------------------------------- |
| `--older-than <days>` | 必須。閉じてからこの日数以上たった項目を対象にする（0 以上の整数）     |
| `--dry-run`           | 何も変えずに、外す項目とファイルの件数、残す項目とその理由の件数を示す |
| `--project <id>`      | 対象の project。省略すると現在の project                               |

#### 4.7.3. 例

```sh
specdojo exec records prune --project prj-0001 --older-than 90 --dry-run
specdojo exec records prune --project prj-0001 --older-than 90
```

#### 4.7.4. 詳しい動き

- 閉じていない項目、再開できる run・作業ツリー・commit していない変更が残る項目は外しません。
- 今ある文書を最後に書いた run を持つ項目と、文書ごとの最新の condense の結果を持つ項目も、採点と型の改善が使うため残します。
- 閉じた時刻や残す条件を確かめられない項目は、理由を示して残します。
- job・trial・CBT の記録、`exec/events/`、`grade/`、Git が追跡しない手元のログは対象にしません。
- `exec run` の実行中は、`--dry-run` を除いて何も変えずに終了コード 1 で止まります。
- 専用ブランチの取り込みは行いません。手元の clone が知っている範囲で、まだ取り込んでいない新しい記帳がある項目を残します。

外した run は、ダッシュボードの一覧と件数から消えます。外した記録は、`git log --oneline -- <記録のパス>` で外した commit を探し、`git show <外した commit>^:<記録のパス>` で読みます。残す理由の一覧、手順、外すと変わることは [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]] の「閉じた項目の記録をツリーから外す」を参照してください。

### 4.8. exec records audit

#### 4.8.1. 何をするか

前回のリリースなどの基準の commit と今の作業ツリーを Git で比べ、CLI を通さない書き換え・削除と、イベントの無い変更を示します。読み取りだけで、fetch もしません。リリースの前の確認に使えます。

#### 4.8.2. 書式と主なオプション

`Usage: specdojo exec records audit [options]`

| オプション       | 内容                                                                            |
| ---------------- | ------------------------------------------------------------------------------- |
| `--base <ref>`   | 必須。比べる基準の commit・タグ・ブランチ。この時点の記録を正しいものとして扱う |
| `--json`         | 結果を JSON で出す                                                              |
| `--project <id>` | 対象の project。省略すると現在の project                                        |

#### 4.8.3. 例

```sh
specdojo exec records audit --project prj-0001 --base v1.2.0
```

#### 4.8.4. 詳しい動き

違反を 1 件 1 行で、種類・対象の ID・ファイル・違いの順に示し、最後に件数を出します。違反があるとき、基準の commit が無いとき、履歴を読めないときは終了コード 1 を返します。

| 種類                | 意味                                                                          |
| ------------------- | ----------------------------------------------------------------------------- |
| `event-rewritten`   | 登録簿か実行のイベントの中身が、記録したときと違う                            |
| `event-deleted`     | 登録簿か実行のイベントが消えた                                                |
| `event-invalid`     | 新しいイベントに必須の項目が欠けているか、読めない                            |
| `event-chain`       | 登録簿のイベントの前後のつながりか、状態の続き方が合わない                    |
| `ticket-deleted`    | 個票が消えた                                                                  |
| `ticket-unreadable` | 個票の項目を読めない                                                          |
| `change-unrecorded` | 登録簿のイベントが記録する項目（状態・担当など）が、イベントなしに変わった    |
| `run-event-missing` | タスクの run の段の記録と result があるのに、着手・停止・完了のイベントが無い |

- 基準の後に commit された途中の内容も調べます。後から元に戻した書き換えや、基準の後に記録して消したイベントも見つけます。
- `Register` と `Tasks` の行は、基準の後の変更の件数（分母）と、そのうち完全なイベントが無い件数（分子）です。
- 起票・更新・close・reopen、記録の移行、ID と topic の付け替え、同期でのイベントの並べ直し、`register branch-merge` は違反に数えません。
- タイトル・概要・入力などの文は、空白・インラインコード・エスケープ・URL の山括弧だけの違いを変更に数えません。「概要」や「入力」を `register update` を使わずに直すと、文の変更として示します。
- 完了条件・作業内容・対応結果など、イベントが値を記録しない章の変更は調べません。
- run を伴わないタスクの変更（手で行う着手・戻し・再開など）の記録し忘れは、比べる相手が無いため見つけられません。commit の前に書き換えたか消したイベントも見つけられません。この 2 点は、出力の `Not covered` にも毎回書きます。
- 専用ブランチに記帳され、まだ取り込んでいない実行のイベントは、手元の clone が知っている範囲で run との照合に使います。

## 5. 非推奨・内部

### 5.1. agent

#### 5.1.1. 何をするか

`agent` のコマンドは、`grade run`・runner・exec-defaults の command template が部品として呼ぶ内部用のコマンドです。help の一覧には表示しませんが、呼び出しは従来どおり動きます。

#### 5.1.2. 書式と主なオプション

`Usage: specdojo agent [options] [command]`

| コマンド       | 用途                                                             |
| -------------- | ---------------------------------------------------------------- |
| `agent run`    | plan を stdin で agent へ渡し、標準出力をファイルへ保存する      |
| `agent launch` | Antigravity の `agy` を、pipeline の役割に合わせた権限で起動する |

### 5.2. agent run

#### 5.2.1. 何をするか

`agent run` は、保存済みの plan を指定した1つの agent へ渡し、その標準出力を取得します。agent の選択は `.specdojo/agent-members.yaml` の nickname で一意に決まるため、実行のたびに担当が変わりません。決定論的な手順を shell script や CLI 側に置き、agent には判断だけを委ねるための最小の部品です。

#### 5.2.2. 書式と主なオプション

`Usage: specdojo agent run [options]`

#### 5.2.3. 例

```bash
specdojo agent run --plan <plan.md> --by <nickname> --out <response.txt>
specdojo agent run --plan <plan.md> --by <nickname> --dry-run
```

#### 5.2.4. 詳しい動き

`--plan` は agent へ標準入力で渡すファイルです。存在しない場合と内容が空の場合は、空のプロンプトを送らずにエラーにします。`--by` は `.specdojo/agent-members.yaml` の agent nickname で、重複、`type: agent` 以外、`disabled: true` の member は拒否します。`capabilities` や `proficiency` による間接的な絞り込みは行わないため、候補が複数になって担当が揺れることがありません。

`--out` を指定すると標準出力をそのファイルへ書き、親プロセスの標準出力には保存先だけを表示します。指定しない場合は agent の出力をそのまま端末へ流します。`--out` の親ディレクトリは必要に応じて作成します。`--dry-run` は解決したコマンドを表示するだけで agent を起動しません。

`exec run` と違い、`agent run` は claim や result の記帳を行いません。状態遷移を伴う実行は `exec run` を使い、`agent run` は plan と応答だけを扱う用途に限定します。

#### 5.2.5. 終了コード

終了コードは、成功が `0`、agent の失敗が `1`、rate limit の検出が `75` です。rate limit は通常の失敗と区別する必要があります。呼び出し側は、対象を評価済みとして記録せずに中断し、後で再開できます。検出条件と cooldown は `exec run` と同じ `exec-defaults.yaml` の設定を provider ごとに解決して使います。

### 5.3. agent launch

#### 5.3.1. 何をするか

pipeline の役割と宣言済みの worktree に合わせた権限で、Antigravity の `agy` を起動します。

#### 5.3.2. 書式と主なオプション

`Usage: specdojo agent launch [options] [providerArgs...]`

#### 5.3.3. 詳しい動き

`agent launch --provider antigravity --role <edit|review|report> -- <agy 引数>` は、役割と宣言済みの worktree から作ったセッション別の権限で `agy` を起動します。`--provider` に指定できるのは `antigravity` だけで、`--role` とともに必須です。権限の内容と `--sandbox` が動かない環境での扱いは [[specdojo:exec-config-guide|exec設定ガイド]] の「Antigravity（agy）provider」を参照してください。

`--reference-dir <path>` は、読み取りだけを許すリポジトリを agy に渡します（繰り返し指定可）。渡した場所への書き込みと、`.env`・`secrets/`・鍵などの読み取りは拒みます。指定できるのは、`--project <project-id>`（省略時は `SPECDOJO_PROJECT`、今のブランチの名前、`current_project`、`projects` の先頭の順）の `repos` で宣言し、作業ツリーの外にあるリポジトリのルートだけです。それ以外の場所は、`agy` を起動せずエラー（終了コード 1）で止めます。どちらのオプションも `--` より前に書きます。`grade run` は、評価者の起動コマンドが `agent launch` を通る場合にこの引数を自動で付けるため、宣言したリポジトリの文書も評価できます。

### 5.4. exec scaffold

#### 5.4.1. 何をするか

`config scaffold` へ移行するための非推奨の互換入口です。

#### 5.4.2. 書式と主なオプション

`Usage: specdojo exec scaffold [options]`

#### 5.4.3. 詳しい動き

`config scaffold --viewpoints --project <project-id>` は、対象 project の `viewpoints_path` へ `extends: specdojo:pm-review-viewpoints` を持つ空の差分ファイルを生成します。共通正本は [[specdojo:pm-review-viewpoints|共通レビュー観点一覧]] であり、scaffold 時点の全量コピーは作りません。そのため、共通側の更新は次回の review plan 生成時に継承 project へ反映されます。既存ファイルは既定で保持し、`--force` の指定時だけ差分雛形で置き換えます。`--dry-run` は書き込まず、予定のパスだけを表示します。`--project` を省いた場合は `SPECDOJO_PROJECT`、今のブランチの名前、`current_project`、先頭の project の順に選びます。`viewpoints_path` のない project では何も生成せず、同梱の共通観点を使う旨を表示します。

プロジェクト差分の upsert、無効化、独自ロールの宣言規則は [[specdojo:review-guide|レビューガイド]] を参照してください。`exec scaffold` は非推奨の互換入口です。`--provider <name>` 付きは `config scaffold --provider <name>`、省略時は `config scaffold --viewpoints` と同じファイルを生成し、標準エラー出力へ移行先を示す警告を出します。provider を省いた `exec scaffold` は `--dry-run` を無視して書き込むため、確認には `config scaffold --viewpoints --dry-run` を使ってください。

## 6. 関連ガイド

| 詳細                     | 参照先                                                                      |
| ------------------------ | --------------------------------------------------------------------------- |
| exec運用（経路の選び方） | [exec運用ガイド](../guides/exec-operation-guide.md)                         |
| Schedule実行運用         | [Schedule実行運用ガイド](../guides/schedule-operation-guide.md)             |
| routine運用              | [routine運用ガイド](../guides/routine-operation-guide.md)                   |
| worktree隔離実行         | [exec worktree運用ガイド](../guides/exec-worktree-guide.md)                 |
| plan/result              | [plan/resultライフサイクルガイド](../guides/plan-result-lifecycle-guide.md) |
| エージェント設定         | [exec設定ガイド](../guides/exec-config-guide.md)                            |
