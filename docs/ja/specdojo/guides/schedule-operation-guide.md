---
specdojo:
  id: specdojo:schedule-operation-guide
  type: guide
  status: ready
---

# Schedule実行運用ガイド

Schedule Execution Operation Guide

Schedule（`sch-track-*.yaml`）から生成したタスクを、自動実行または手動実行する手順を説明します。3つの実行経路（schedule / register / routine）の比較と選び方は [[specdojo:exec-operation-guide|exec運用ガイド]] を、Schedule自体の設計は [[specdojo:schedule-design-guide|Schedule設計ガイド]] を参照します。

**対象読者**

- Schedule のタスクを自動または手動で実行する開発者、運用者

**この文書で分かること**

- 自動実行のフローと注意点、手動実行の各ステップ、plan を確認してから実行する方法

**次に読む文書**

- エージェント設定は [[specdojo:exec-config-guide|exec設定ガイド]] を参照してください。
- worktree隔離の段階操作は [[specdojo:exec-worktree-guide|exec worktree運用ガイド]] を参照してください。
- plan / result の命名と再実行は [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]] を参照してください。

## 1. 自動実行

`exec run --auto` で Ready タスクを選び、worktree 隔離と状態追跡を伴って実行する経路です。

### 1.1. 自動実行フロー

```text
exec refresh
  -> ready.json に Ready タスクを出力
exec run --auto [--loop]
  -> Ready タスクを選択
  -> phase 要件と .specdojo/agent-members.yaml から agent を解決
  -> plan / result を生成
  -> claim
  -> task worktree を作成
  -> exec branch に checkpoint commit
  -> agent command を実行
  -> 成功: result と成果物を commit / 統合先に commit 1件で統合 / complete
  -> 失敗: result を blocked に更新 / block / worktree を保持
exec refresh
  -> 次の Ready タスクを更新
run の終わり
  -> runner が書いたイベントと run の記録を記帳の commit 1件にまとめる
```

`--loop --parallel <n>` では、最初に最大 `n` 件を起動した後、1件の agent が終了するたびに root 側の統合処理を終えて `exec refresh` を実行し、空いた枠へ次の Ready タスクを投入します。他の実行中のタスクの完了を待たないため、長時間と短時間のタスクが混在しても短時間のタスクの枠を継続利用できます。`--loop` を指定しない場合は、開始時に選択した最大 `n` 件だけを実行して終了します。

critical（slack 0）のタスクが失敗すると、`--loop` の有無によらず新しいタスクの投入を止め、実行中のタスクの終了を待って終了します。Ready が残っていても終了するため、失敗を解消してから起動し直してください。

代表コマンド:

```bash
# 1バッチ実行して終了する
specdojo exec run --project <project-id> --auto --parallel 5

# Ready がなくなるまで連続実行する
specdojo exec run --project <project-id> --auto --loop --parallel 5

# FIFO順で実行する
specdojo exec run --project <project-id> --auto --strategy fifo

# 指定した track だけから最大 3 件を選ぶ（実行前の確認）
specdojo exec run --project <project-id> --auto --track data-flow-uc-rewrite --parallel 3 --dry-run

# 同じ track の Ready がなくなるまで連続実行する
specdojo exec run --project <project-id> --auto --track data-flow-uc-rewrite --parallel 3 --loop
```

`--track <track>` は自動選択を 1 つの track に限定します。併用条件や指定の誤りの扱いは [[specdojo:exec-operation-guide|exec運用ガイド]] の「実行場所と対象 track の選び方」を参照してください。track 名は `sch-track-<track>.yaml`（または `.yml`）の名前を大文字・小文字を区別して指定し、指定のエラーは claim の前に出ます。対象 track に Ready がなければ正常終了します。戦略による順序は維持され、依存関係や Ready の計算は引き続きプロジェクト全体で行います。

選択順を変える `--strategy` は「選択戦略」を参照してください。

`--loop` は変更範囲の予約や provider の空き待ちを各回に理由と件数で表示し、実行中のタスクが終わった次の回に Ready を更新して再選択します。未統合の予約がある場合も、その予約が解除されれば再選択できます。実行中のタスクがなく、待機中の項目しかない場合は待ち続けず終了するため、外部の run の完了や未統合の項目の再開後に起動し直してください。実際に準備・実行を試みた項目は同じプロセスで繰り返し実行しません。

### 1.2. auto実行中の注意点

`--auto` と `--loop` は root の現在ブランチへ task ごとの統合の commit を繰り返します（checkpoint commit は exec branch 側に置き、root には plan / result / claim event の複製が統合まで未commitのまま残ります。統合されずに残った複製は `実行記録の記帳` に従って run の終わりに commit します）。同じ作業ツリーで並行して手作業を行う場合は、次の安全ガードに注意します。

| 状況                                                                        | 挙動                                              |
| --------------------------------------------------------------------------- | ------------------------------------------------- |
| root index の stage 済み変更が checkpoint 対象と重複する                    | checkpoint 前に停止する                           |
| root の未commit変更（runner が置いた複製を除く）と merge 対象パスが重複する | merge 前に停止する                                |
| agent が失敗して `blocked` になる                                           | worktree を保持し、auto の Ready 選択から除外する |
| プロセス中断で `doing` が残る                                               | `exec resume` で再開する                          |

merge 対象と重ならない root の変更は、stage 済みのものも停止の理由にせず、そのまま保持します（[[specdojo:exec-operation-guide|exec運用ガイド]] の「commit・統合時の作業ツリーの扱い」）。

parallel 実行中でも、claim、checkpoint、merge、complete、`exec refresh` は runner が直列化します。agent プロセスだけを並列に走らせ、root 側の状態更新や Ready 再計算は1件ずつ処理します。

review plan の生成前に runner が実行する grade は、再試行状態を `<execution_path>/grade/generated/runs/<grade-run-id>/pipeline/` へ run ごとに保存します。grade の agent や応答の適用が失敗しても共有の `grade/pipeline/` は変えず、別 review の統合確認を妨げません。失敗内容は review plan に渡され、評価結果の鮮度に応じた review 判定に使います。正本の評価結果・完了条件詳細の checkpoint と統合前の変更検出は引き続き行います。

checkpoint 前または merge 前に停止した場合は、表示されたパスの重複を解消してからやり直します。runner は別タスクや手作業の変更を自動で commit しません。解消とやり直しの方法は、停止した段で異なります。

- checkpoint 前の停止: root で対象を commit するか、各パスに `git restore --staged -- <path>` を実行します。後者はファイルの内容を残して stage だけを解除します。runner は claim を取り消してタスクを `todo` に戻しているため、`exec resume` では再開できません。同じ `exec run` をやり直します。`exec resume` で再開したタスクが止まった場合だけは `doing` のまま残るため、もう一度 `exec resume` します。
- merge 前の停止: stage を解除しても重複は残るため、root で対象の変更を commit するか、作業ツリーの外へ退避します。タスクは `blocked` で worktree が残っているため、executor / reporter pipeline なら `exec resume --task <task-id>` で統合から再開し、pipeline でないタスクは `exec unblock` してから `exec resume` します。

agent が成功した後、runner は commit / merge / worktree 削除へ進む前に、最新の event log から task state を再構築し、`exec complete` と同じ完了可否を検証します。task が `doing` でない場合や、実行 actor が claim actor と一致しない場合は統合を中止し、成果物を未統合のまま worktree に保持します。これにより、`exec resume --by` などで別 actor を指定しても、Schedule が `doing` のまま成果物だけが統合される状態を防ぎます。

auto 実行と並行して人が作業する場合は、別ブランチの worktree を作成して編集します。

```bash
git worktree add ../specdojo-edit -b <edit-branch>
```

### 1.3. 実行記録の記帳

統合の commit に入るのは、その時点までのイベント（claim）と run の記録だけです。統合の後に書く complete、失敗・延期の block、再開の unblock・release・claim、保持した worktree に対応する root の plan / result の複製は、統合の commit に入りません。runner は `exec run`（Schedule の `--auto` と `--task --worktree`）、`exec resume`、`exec cycle` の終わりに、これらを記帳の commit 1件にまとめます。成功・失敗・延期・再開のどれで終わっても、作業ツリーに実行記録を残しません。`sync` を有効にした project では、イベントは起きるたびに exec-events の専用ブランチへ 1 件ずつ commit し、run の終わりの記帳の commit には入れません。

| 記帳の commit に入るもの        | 条件                                                                                      |
| ------------------------------- | ----------------------------------------------------------------------------------------- |
| `exec/events/**/*.json`         | `by` が `.specdojo/agent-members.yaml` の agent（runner が書いたイベント）                |
| `runs/schedule/<task-id>/` 配下 | 上のイベントの task の plan・result・evidence・pipeline-state・ログ（退避した試行を含む） |
| `conventions/` 配下             | 上の run の記録を 1 件以上含む場合                                                        |
| `exec/stops/**/*.json`          | `exec stop` で run や予約の列が止まった記録                                               |

- 対象は root の未 commit のファイルだけで、前の run で残った runner の記録も次の run の終わりに拾います。
- commit した後に `plan.md`・`result.md`・`evidence.json` がそろわない run（setup や executor の起動前に止まり plan だけを残した run など）は記帳せず、作業ツリーに残してディレクトリと次の操作を標準エラーに出力します。commit すると `exec validate --records-only` が欠落で失敗するためです。run を再開して記録をそろえるか、executor の起動前に止まった run ならディレクトリを消します。result.md を外して再試行するときも、HEAD に result.md がない run は丸ごと外します。
- 人が `exec claim`・`complete`・`block`・`release` などで書いたイベント（`by` が agent でないもの）と、human タスクの run の記録は、従来どおり記帳する人が commit します。
- commit は統合と同じ scheduler lock で直列化し、index.lock の競合は解放を待って再試行します（待ち時間は [[specdojo:exec-config-guide|exec設定ガイド]] の `run.git_index_lock_wait_seconds`）。pre-commit hook（整形・markdownlint・実行記録の認証情報検査）は通常どおり実行し、result.md の記法違反で拒否された場合は result.md を外して再試行します。
- それでも commit できない場合、run の終了コードは変えず、残ったファイルと次の操作を標準エラーに出力します。原因を直して commit するか、次の `exec run` / `exec resume` で記帳をやり直します。
- 保持した worktree を後で統合するとき、記帳済みの plan / result と exec branch 側で更新した同じファイルが競合した場合は、その task の run の記録に限って exec branch 側（最新の記録）で解決します。

イベントを記帳する commit の題名は、起きたことを先頭に置き、task の名前を続けます。専用ブランチの commit と、run の終わりの記帳の commit で同じ形です。題名の言語は、登録簿の記帳と同じく設定の `output_locale`（既定は日本語）に合わせます。

| イベント   | 題名                                           |
| ---------- | ---------------------------------------------- |
| `claim`    | `docs(exec <task-id>): 着手: <名前>`           |
| `block`    | `docs(exec <task-id>): 中断: <名前>`           |
| `unblock`  | `docs(exec <task-id>): 再開: <名前>`           |
| `complete` | `docs(exec <task-id>): 完了: <名前>`           |
| `reopen`   | `docs(exec <task-id>): 差し戻し: <名前>`       |
| `release`  | `docs(exec <task-id>): 着手の取り下げ: <名前>` |
| `cancel`   | `docs(exec <task-id>): 中止: <名前>`           |

- `<名前>` は、task の名前に成果物の名前を添えた `レビュー（業務ルール）` のような形です。task の名前だけでは、どの成果物の作業かが分からないためです。task の名前が成果物の名前を含むときは添えません。Schedule から名前を読めないときは task ID を使います。
- 題名が 100 文字を超える場合は、末尾を `…` に置き換えます。
- 本文には、イベントの種類（`Exec-Event: <event>`）と追跡キー（`Refs: <project-id>:<task-id>`）を 1 行ずつ入れます。
- run の終わりの記帳の commit に同じ task のイベントが続けて入る場合は、最後に起きたことを題名にします。複数の task が入る場合は、`docs(exec): 完了: <名前>、<名前> / 中断: <名前>` のように並べ、本文に task を 1 行ずつ挙げます。イベントを含まない場合（`exec stop` の記録だけなど）は `exec(run): record execution events and run records` です。
- 以前の題名（`docs(exec): claim <task-id>` など）の commit は、履歴に残ります。

### 1.4. 選択戦略

`exec scheduler` と `exec run --auto` は、選択戦略を `--strategy`（`critical-first` / `fifo`）で切り替えます。省略時は `critical-first` です。ただし `exec scheduler` は、`--by` のメンバー定義に `scheduler_strategy` があればそれを先に使います。

`fifo` は Ready になった時刻が早い順です。先行があるタスクは最後の先行の `complete`、完了から戻ったタスクは `reopen` の実行イベントを使います。両方ある場合は遅いほうを使います。同じ時刻なら `phase_suffix`、track 内の並び、ID の文字コード順（UTF-16 コード単位順）で決めます。`critical-first` の同順位の ID 比較も同じ文字コード順です。工程計算ができないときは `fifo` の順位で選びます。

先行がないタスクは最初から Ready とみなし、先行の完了を待って Ready になったタスクより先に、計画の順で並べます。track に入った時刻の記録は不要で、`schedule build` と `exec refresh` は実行イベントを追加しません。`ready.json` の `fifo_rank` はこの順位の 1 始まりの番号で、未順位付けでは 0 です。

`exec run --auto` も `--strategy` を検証します。判定の優先順は戦略の誤り、利用する Ready 派生ビューの未作成・破損、候補なし、工程計算不能時の代替順位です。`critical-first`・`fifo` 以外を指定すると選択せず、指定可能な値を示して失敗します。

## 2. 手動実行

自動実行がまとめて行う各段階を、人が確認しながら順に進める経路です。

### 2.1. 手動実行フロー

`exec run --auto` の処理を手で分ける場合は、次の順に実行します。タスクを確認せず次のタスクをそのまま claim してよい場合は、手順 2〜4 の代わりに `--dry-run` なしの `exec scheduler` を 1 回実行します（自動選択と claim をまとめて行う）。

`exec scheduler` は、タスクIDを指定せずに次のタスクを claim するためのコマンドです。claim にあたって次の保護が働きます。

- プロジェクトレベルのロックを取得し、複数の runner が同じタスクを同時に claim しません。
- `owner` と actor のロール整合をチェックし、担当ロールの一致しないタスクは選びません。
- 同じ actor に `doing` のタスクが残っている場合は、多重 claim を防ぐため拒否します。

claim の前に選択結果だけを確認する場合は `--dry-run` を付けます。タスクを選ぶ順は「選択戦略」を参照してください。

```bash
# 1. Ready と CPM を最新化する
specdojo exec refresh --project <project-id>

# 2. 次のタスクを確認する
specdojo exec scheduler --project <project-id> --by <actor> --dry-run

# 3. 実行コマンドと agent 解決結果を確認する
specdojo exec run --project <project-id> --task <task-id> --dry-run

# 4. claim する（--msg 省略時は固定メッセージ "claim task" が記録される）
specdojo exec claim \
  --project <project-id> \
  --task <task-id> \
  --by <actor>

# 5. 実行する
specdojo exec run --project <project-id> --task <task-id>

# 6. 完了を記録する（--msg 省略時は固定メッセージ "complete task" が記録される）
specdojo exec complete \
  --project <project-id> \
  --by <actor>

# 7. 次の Ready を更新する
specdojo exec refresh --project <project-id>
```

手順 5 が失敗して作業を続けられない場合は、`complete` せずに次のいずれかを行います。復帰の方法は [[specdojo:exec-operation-guide|exec運用ガイド]] の「blockedタスクの復帰」を参照してください。

- 人の判断や外部対応が必要な場合: `specdojo exec block --project <project-id> --task <task-id> --by <actor> --msg "<理由>"`
- 試行を破棄してやり直す場合: `specdojo exec release --project <project-id> --task <task-id> --by <actor>`

`exec complete` は `--task` を省略できます。`--by` で指定した actor の `doing` タスクが1件だけの場合は、そのタスクを完了対象として解決します。対象が0件の場合はエラー、複数件の場合は曖昧性を避けるため `--task <task-id>` の指定を要求します。

worktree 隔離を人が段階確認しながら実行する場合は [[specdojo:exec-worktree-guide|exec worktree運用ガイド]] を参照します。

### 2.2. planを確認してから実行する

plan を先に生成して内容を確認・編集してから実行できます。`exec run --plan` は claim・complete のイベントを記録しないため、次の順で前後の記録を行います。実行が失敗した場合の扱いは「手動実行フロー」の手順 5 と同じです。

```bash
# 1. plan を生成して、内容を確認・編集する
specdojo exec plan --project <project-id> --task <task-id>

# 2. claim する
specdojo exec claim --project <project-id> --task <task-id> --by <actor>

# 3. 確認した plan を実行する（パスは手順 1 の出力に出る）
specdojo exec run --project <project-id> --plan <execution_path>/runs/schedule/<task-id>/fixed/plan.md

# 4. 成功を確かめて完了を記録し、次の Ready を更新する
specdojo exec complete --project <project-id> --task <task-id> --by <actor>
specdojo exec refresh --project <project-id>
```

schedule のタスクから plan を生成するときは、Prettier による整形・ファイルへの書き込みより前に、phase の `description` を展開した plan 全体を markdownlint で検査します。箇条書きの前に空行がない場合（MD032）などは、タスク ID・plan のパス・生成内容の行番号・規則名を表示して停止し、既存の plan は上書きしません。表示する行番号は strategy YAML ではなく、整形前の plan に対する番号です。strategy の説明を修正し、`schedule build --track <track> --force` でトラックを更新してから plan を再生成してください。

検査の条件は次のとおりです。

- 使う markdownlint: 利用リポジトリのものを優先し、なければ SpecDojo 側のインストールを使います。どちらにもない場合は生成を停止するため、利用リポジトリで `npm install --save-dev markdownlint-cli` を実行してください。
- 規則: リポジトリ直下の `.markdownlint.jsonc` / `.markdownlint.json` / `.markdownlint.yaml` / `.markdownlint.yml`（この順で最初にあるもの）と、上位ディレクトリを含む `.markdownlintrc` を読み、`extends` も解決します。設定がない場合は SpecDojo の標準規則を使います。
- 対象外: CLI2 固有の設定と hook の独自ルールは検査しません。
- ignore の扱い: 生成履歴が `.markdownlintignore` に含まれていても、生成時の検査は行います。

同じ検査は `exec run --auto` の plan 生成でも、claim・checkpoint commit・agent 起動より前に働きます。`exec run` の `--dry-run`（`--auto`・`--task` とも）は plan を生成しないため検査しません。事前の確認には `exec plan --task <task-id>` を使ってください。

schedule に無い成果物を catalog から直接 plan 化する場合は `--deliverable <local_id>` を使います。

```bash
specdojo exec plan --project <project-id> --deliverable <local_id>
```

plan / result の命名、再実行、アーカイブは [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]] を参照します。
