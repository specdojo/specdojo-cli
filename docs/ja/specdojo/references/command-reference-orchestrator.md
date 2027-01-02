---
specdojo:
  id: specdojo:command-reference-orchestrator
  type: reference
  status: draft
  part_of:
    - specdojo:command-reference
---

# CLIコマンドリファレンス（オーケストレーター）

CLI Command Reference: Orchestrator

`orchestrator`・`coordinator`・`git`・`guarded-push`・`push-range`・`wait-checks` の用途、代表例、主要オプションを説明します。

**対象範囲**

- `orchestrator`・`coordinator`・`git`・`guarded-push`・`push-range`・`wait-checks` の各コマンド

**ここで引けるもの**

- コマンドごとの用途と実行例、主要オプション、終了コード、状態のファイルと出力の項目

**詳細の参照先**

- 共通オプション、安定度の区分、ほかのコマンドの置き場は [[specdojo:command-reference|CLIコマンドリファレンス]] を参照してください。
- 運用上の判断と手順は「関連ガイド」に挙げた各ガイドを参照してください。

## 1. orchestrator

### 1.1. orchestrator launch

`orchestrator launch` は、対象 project の `repos` に宣言したプロダクトリポジトリを provider CLI の許可対象に加えて、対話型オーケストレーターを起動します。`config scaffold` が追加する `orch:*` npm script はこの入口を使うため、scaffold 時点の絶対パスを `package.json` へ書き込みません。

```bash
specdojo orchestrator launch --provider claude --project prj-0001 -- \
  --agent specdojo-orchestrator --model sonnet
```

対象 project は `--project`、`SPECDOJO_PROJECT`、今のブランチの名前、`current_project`、`projects` の先頭の順で解決します。対話の `init` の直後のように `projects` が空なら、project なしで起動し、最初の project を会話で作れます。設定に無い project を指定した場合は起動しません。`--` より後ろの引数は provider CLI へそのまま渡します。`repos`・`external_projects`・`references` が無い場合、provider CLI へ渡すコマンドと引数は従来と変わりません。

`--prompt-file <path>` は、指示のファイルを codex と antigravity の最初の指示として渡します。Linux・macOS では本文を渡します。Windows では改行を引数で渡せないため、ファイルを読んで従うよう求める 1 行を渡します。相対パスは起動した場所から読みます。ほかの provider（`--agent` で指示を選ぶもの）に付けたときと、ファイルを読めないときは起動しません。

```bash
specdojo orchestrator launch --provider codex \
  --prompt-file .specdojo/codex/orchestrator.md -- -m gpt-6.1-sol
```

既定で、起動と同時に挨拶の指示を 1 行渡します。オーケストレーターは利用者の入力を待たずに、読み取りだけでプロジェクトの状況を確かめ、短い挨拶と次の一手を 1 つ話します。この 1 行は `[specdojo]` で始まり、利用者の発言ではないこと、承認や指示として扱わないことを文面で伝えます。言語は `output_locale` に従います。

この 1 行には、起動した時の現地の日付・曜日・時刻と時間帯の区分も入ります。時刻に合う挨拶を選び、時刻が分からないときや迷うときは時刻に依らない挨拶にするよう伝えます。時間帯は対象 project の `run.register_date_timezone` を使い、設定が無いか使えない名前のとき、または project が無いときは、実行した環境の時間帯を使います。

| 区分 | 時刻         |
| ---- | ------------ |
| 朝   | 05:00〜10:59 |
| 昼   | 11:00〜16:59 |
| 夕方 | 17:00〜18:59 |
| 夜   | 19:00〜04:59 |

| provider                 | 渡し方     |
| ------------------------ | ---------- |
| `claude`・`codex`        | 位置引数   |
| `antigravity`・`copilot` | `-i`       |
| `opencode`               | `--prompt` |

値をいくつでも取る引数（claude の `--disallowedTools` など）に取り込まれないよう、挨拶の指示はほかの引数より前に置きます。`--prompt-file` を付けたときは、最初の指示を 2 つに分けず、本文の後に続けて渡します。次のときは渡しません。

- `--no-greeting` を付けたとき。
- `--` の後で利用者が最初の指示を渡したとき（位置引数、`-i`・`--prompt`・`-p` など）。
- `--` の後に前の会話を続ける引数があるとき（`--continue`・`--resume`、codex の `resume` など）。

`--` の後のオプションのうち、値を取ると分かっていないものの後ろの引数は、利用者の指示とみなして渡しません。

Windows では、`PATH` から provider CLI の `.exe` か npm の shim（`claude.cmd` など）を見つけて起動します。shim は `cmd.exe` を介すため、`--` の後に改行を含む引数は渡せません。

Linux・macOS で provider CLI のコマンドが見つからないときは、導入のコマンドとログインの手順、`specdojo doctor` での確かめ方を示して終了コード 1 で終わります。

provider CLI の実行中、起動元は `SIGINT` と `SIGQUIT` を無視して子プロセスの終了を待ちます。端末での Ctrl-C は provider CLI に直接届くため、入力の取り消しとして扱う CLI が起動元だけを終了させることはありません。`SIGTERM` と `SIGHUP` は子プロセスへ転送し、子の終了後に同じ終了コードを返します。子がシグナルで終了した場合は `128 + シグナル番号` を返します。

Claude Code、Codex、GitHub Copilot には exec と同じ追加ルート引数を渡します。OpenCode は、起動時の `OPENCODE_CONFIG_CONTENT` に選択 agent の `permission.external_directory` を注入し、全外部ディレクトリを拒否したうえで宣言済みのリポジトリだけを許可します。外部パスへ既存の `permission.edit` が一致しないため、同じ宣言済みルートの編集許可を起動場所からの相対パス（例: `../<repo>/**`）で注入します。既存の inline config の他項目は保持します。未宣言のリポジトリは、どの provider でも許可対象になりません。

`references`（v0.10.0 以降）は読み取り専用の参照先です。Claude Code・Copilot・OpenCode には参照先のファイル編集を拒否する規則を加えます。Codex は `workspace-write` の外部読み取りを使い、参照先を `--add-dir` に渡しません。exec の executor・reviewer へは追加公開しません。パス検証・権限の制約は [[specdojo:specdojo-config-reference|設定リファレンス]] の「`references`のキー」を参照してください。

### 1.2. orchestrator attach

`orchestrator attach` は、`orchestrator launch` と同じ組み立て（対象 project の解決・宣言したリポジトリの許可・`--` の後の引数）で provider CLI を起動し、起動だけを PTY（`node-pty`）へ替えます。`--interval`（既定 `30s`）ごとに `register changes` と同じ部品で register の変化を数え、`--coalesce`（既定 `60s`）のあいだの変化を 1 回にまとめて、TUI が待ち受けのときだけ `[specdojo]` で始まる決まった 1 行を注入します。文面は件数・ラベル・確かめるコマンドだけで、項目の題・本文・主体は入れません。カーソルは進めず、進めるのは通知を受けて読む `register changes` です。`--no-notify` を付けると、通知も後に述べる再開の合図も入れず、リモートからも取らずに、PTY で包むだけにします。`projects` が空のときは、監視しないことを標準エラー出力に示して起動します。最初の project を作った後に起動し直すと、監視を始めます。

```bash
specdojo orchestrator attach --provider claude --project prj-0001 -- \
  --agent specdojo-orchestrator
```

起動時の挨拶の指示と `--no-greeting` は `orchestrator launch` と同じです。

通知する範囲は `--notify <requests|all>` で選びます。

| 値         | 通知する変化                                                                                                 | 省いたときの既定                                   |
| ---------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| `requests` | 依頼（受信箱に新しく載った項目と、ほかの人の起票）だけ。見分け方は `register changes --only requests` と同じ | 通常の project                                     |
| `all`      | `register changes` が数えるすべての変化                                                                      | 統括の project（`coordinator.manages` を持つもの） |

`requests` では、依頼ではない変化（自分の記帳や、ほかの人の着手・完了など）だけのときは何も入れず、`--coalesce` も依頼を見つけてから数えます。ほかの値と、`--no-notify` と `--notify` の両方を渡したときは、TUI を起動せずに終了コード 1 で止まります。

ほかの人の起票に気づけるよう、起動のときと `--fetch-interval`（既定 `5m`、`0` で取らない）ごとに、登録簿を載せる専用ブランチ（`sync`、互換の `register_sync`）をリモートから取ります。統括の project では、管理する各 project の専用ブランチを取ります。`sync` が無効な project では取りません。

- 更新するのはリモート追跡の ref だけです。作業ツリー・手元のブランチ・`FETCH_HEAD` は変えません。記帳や取り込みと重なったときは、その終わりを待ってから ref を進めます。
- 認証の入力は、端末にも入力の画面（`GIT_ASKPASS`・`core.askPass`・`SSH_ASKPASS` のプログラム）にも求めません。1 回の上限は 60 秒です。認証が要るリモートでは、credential helper や ssh-agent など、入力の要らない方法を用意してください。
- 失敗しても TUI と通知は止めず、手元にある分で確かめ続けます。案内は、続けて失敗する間に stderr へ 1 回だけ出します。

`--interval` ごとに、監視の子プロセスで、attach 自身が読み込まれたパッケージの同じパスにある `package.json` の版とビルド時刻を前回の検知時（初回は起動時）と比較します。作業ツリーの `node_modules` や `PATH` にある別の install は探しません。同じ版番号で `dist` を作り直した場合も検出し、新しい版の監視を起動し直します。中継と会話は続け、既読カーソルと通知済みの記録を保持します。インストールやビルドの途中でファイルを読めない場合は次の間隔で再確認します。同じビルドの更新は重ねず、待ち受けまでに続けて更新された場合は、最初の版から最新の版までをまとめて次のような通知を 1 回入れます。

```text
[specdojo] specdojo 0.18.0 → 0.19.0（同じ版番号ならビルド更新）。監視を更新しました。本文（agent の指示）は会話を始め直すまで古いままです。
```

既定では agent を起動し直しません。`--restart-on-update` を付けたときだけ、待ち受けを続けて 2 回確認してから agent を終了し、同じ引数に `--continue` を加えて起動し直します。会話が続くため、挨拶の指示は渡し直しません。通知は再起動後の待ち受けに届けます。このオプションは Claude・OpenCode に対応し、ほかの provider では起動前に終了コード 1 で止まります。処理中・入力中・承認確認中は起動し直しません。Claude の最下行に `↓ to manage` が出ている間（裏で shell や agent が動いている間）も、それらを止めないよう再起動と更新の通知を待ち、register の通知だけを入れます。`--no-notify`、未対応の画面、PTY を使えない環境では更新の監視と再起動も行いません。

`claude` では、利用上限の表示とリセットの時刻を画面から読み、上限の間は通知を止めます。リセットから 2 分たっても待ち受けのまま止まっているときだけ、次の 1 行を 1 回入れます。上限の間にたまった変化は、その後に 1 回の通知で知らせます。

```text
[specdojo] 利用上限がリセットされました。承認済みの範囲の作業を続けてください。
```

Claude Code には、リセットの後に自分で続ける標準の自動継続（<https://code.claude.com/docs/en/interactive-mode.md#wait-for-a-usage-limit-to-reset>）があり、そちらを優先します。合図は、24 時間より先のリセットや PC のスリープなどで標準の自動継続が働かなかったときの補いです。次のときは合図を入れません。

- すでに再開している。標準の自動継続が待っている表示が出ている。
- 入力中か、書きかけの入力がある。承認の確認や選択の画面（上限のときに開く選択のメニューを含む）が出ている。
- リセットの時刻を読み取れない。この場合は、利用者が操作するか上限の表示が消えるまで通知も止めます。
- 利用者が標準の自動継続を取り消した表示が出ている。
- 利用者の入力がないまま、合図を 3 回入れた。利用者が入力すると数え直します。

合図だけを止めるには `--no-resume-after-limit` を付けます。上限の間に通知を止める動きは残ります。

統括との伝言（`orchestrator message`）を使う project では、register とは別に 5 秒ごとに受信箱を確かめ、未読があれば、待ち受けのときに次の 1 行を入れます。文面は件数と読むコマンドだけで、伝言の本文・送り主・対象の項目は入れません。

```text
[specdojo] 伝言 2 件（返事の要るもの 1）。読む: specdojo orchestrator message read --project prj-0001
```

- 件数は、その 1 行で知らせる伝言だけを数えます。続けて届いた伝言は 5 秒まとめます。
- 同じ伝言は 1 回だけ知らせ、読まれないまま 30 分たったら、もう 1 回だけ知らせます。attach を起動し直すと、未読を知らせ直します。
- 自分が送った問いが返事の無いまま期限を過ぎたときは、`[specdojo] 返事が無いまま期限の切れた伝言 1 件。…` の 1 行を 1 回入れます。attach の起動より前に切れたものは入れず、`orchestrator brief` の件数に出ます。
- 入れる条件は register の通知と同じです。重なったときは、再開の合図、版の更新、伝言、register の通知の順に 1 つずつ入れます。register の確認が遅いときや失敗したときも、伝言は知らせます。
- 受信箱を読めないときは、stderr へ 1 回だけ示し、5 秒ごとに確かめ直します。
- 伝言を使うかは起動のときに決めます。`coordinator.messages.enabled` を変えたら、attach を起動し直してください。
- `--no-notify` と、画面の型が無い provider では入れません。`orchestrator brief` で確かめてください。

通知を入れる間は、監視の状態と、注入を待っている理由を、Git の共通ディレクトリ（`git rev-parse --git-common-dir`）の `specdojo/orchestrator-attach/<project-id>.json` に書きます。監視の確認の終わり・理由の変化・注入のときと、30 秒ごとに書き直し、attach が終わったら消します。通知が届かないときは、このファイルを読んで理由を確かめます。

| 項目                       | 中身                                                                                                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pid`・`provider`          | attach のプロセスと provider                                                                                                                                                    |
| `pattern_verified_version` | 待ち受けの見分けの型を確かめた provider の版。動いている provider の版と違うと、待ち受けを見分けられないことがある                                                              |
| `updated_at`               | 最後に書いた時刻。30 秒より古ければ attach は止まっている                                                                                                                       |
| `watch`                    | 監視の状態（`running`・`stopped`）、最後の確認の時刻（`last_check_at`）、止まった理由（`error`）                                                                                |
| `messages`                 | 伝言の受信箱の確認。中身は `watch` と同じで、失敗すると `stopped`、次に読めると `running` に戻る。伝言を使わない project には無い                                               |
| `waiting`                  | 注入を待っているもの（`kind`: `notice`・`update`・`message`・`resume`）、待ち始めた時刻（`since`）、今の理由（`reason`）とその始まり（`reason_since`）。待っていなければ `null` |
| `waiting.screen`           | 理由が `output`・`busy`・`confirm`・`unknown` のときの、見分けに使った画面の末尾の行。ほかの理由では `null`                                                                     |
| `last_injected_at`         | 最後に注入した時刻                                                                                                                                                              |
| `usage_limit`              | `claude` で最後に見つけた利用上限の記録。解けた後も次の上限まで残す。まだ無ければ `null`                                                                                        |
| `unread_limit_screens`     | `claude` で、上限らしい文言があるのに上限と読めなかった画面。新しい 10 件まで                                                                                                   |

`waiting.reason` は次のどれかです。

| `reason`        | 意味                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------- |
| `typing`        | 最後のキー入力から 5 秒たっていない                                                         |
| `input-pending` | 入力欄に打った文字が送られずに残っている                                                    |
| `output`        | TUI の出力が 2 秒止まっていない                                                             |
| `busy`          | 画面が処理中の型に当たる                                                                    |
| `confirm`       | 画面が承認の確認の型に当たる                                                                |
| `unknown`       | 画面が待ち受けの型に当たらない。`waiting.screen` と型を比べ、型が版に合っているかを確かめる |
| `limit`         | 利用上限の間で、通知を止めている                                                            |
| `background`    | `--restart-on-update` の再起動を、裏の shell や agent が終わるまで待っている                |

再開の合図が入らなかったときは、attach を終える前に `usage_limit` と `unread_limit_screens` を読みます。

| 項目                                                   | 中身                                                                                                                                                                                                                                                      |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `usage_limit.line`・`detected_at`                      | 上限の表示の行と、見つけた時刻                                                                                                                                                                                                                            |
| `usage_limit.reset_at`                                 | 読み取ったリセットの時刻。読めなければ `null`                                                                                                                                                                                                             |
| `usage_limit.not_resumed`                              | 合図を入れなかった理由（`reason`）と、そう判断した最初と最後の時刻（`first_at`・`last_at`）。理由ごとに 1 件で、最後が最新                                                                                                                                |
| `usage_limit.resumed_at`                               | 合図を入れた時刻。入れていなければ `null`                                                                                                                                                                                                                 |
| `usage_limit.ended_at`・`ended_by`                     | 上限を数え終えた時刻ときっかけ。`resumed`（合図を入れた）・`running`（合図なしで動き出した）・`notice-gone`（表示が消えた）・`user-input`（時刻を読めないまま利用者が入力した）・`not-resumable`（リセットの後も `cancelled`・`disabled`・`max-resumes`） |
| `unread_limit_screens[].screen`                        | 画面の末尾の行（12 行、1 行 160 文字まで）。入力欄の中身は除き、書きかけの入力がある間は残さない。会話の本文に上限の話が出ただけの画面も含む                                                                                                              |
| `unread_limit_screens[].first_seen_at`・`last_seen_at` | 同じ文言を最初と最後に見た時刻                                                                                                                                                                                                                            |

`usage_limit.not_resumed` の `reason` は次のどれかです。リセットから 2 分たった後に画面が待ち受けでなかったときは、`waiting.reason` と同じ `typing` から `unknown` までの値も入ります。

| `reason`           | 意味                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------ |
| `before-reset`     | リセットの時刻と 2 分の余裕を待っている                                                          |
| `reset-beyond-24h` | リセットが 24 時間より先で、それを待っている                                                     |
| `reset-unreadable` | リセットの時刻を読み取れない                                                                     |
| `auto-continue`    | 標準の自動継続が待っている                                                                       |
| `cancelled`        | 利用者が標準の自動継続を取り消した                                                               |
| `disabled`         | `--no-resume-after-limit` が付いている                                                           |
| `max-resumes`      | 利用者の入力がないまま、合図を 3 回入れた                                                        |
| `prompt-hidden`    | リセットの後、選択の画面などで入力欄が見えない                                                   |
| `old-notice`       | `--resume` した会話に残る古い表示とみなし、上限として数えていない（`ended_at` は `null` のまま） |

待ち受けの見分け方は、入力中でない・出力が静か・画面が待ち受けの 3 つで、画面の型があるのは `claude`・`codex`・`opencode` です。`codex` と `opencode` の承認の確認の型は、実機で確かめていない仮の型です。この 2 つでは、承認の確認の途中に通知が入らないことを保証できません。避けたいときは `--no-notify` で起動します。

型の無いプロバイダー（`antigravity`・`copilot`）は PTY で包んで起動しますが注入せず、起動のときに stderr へ 1 行出します。`node-pty` を読めないときと、標準入出力が端末でないときは、stderr に理由（`node-pty` を読めないときは直し方も）を出して `orchestrator launch` と同じ起動に切り替えます。端末の大きさ（`SIGWINCH`）・`SIGTERM`・`SIGHUP`・終了コードの扱いは `orchestrator launch` と同じです。監視が失敗しても TUI は止めず、stderr に 1 行出して通知だけを止めます。設計は [[specdojo:coordinator-orchestrator-guide|統括オーケストレーター設計ガイド]] の「register の変化の通知」を参照してください。

### 1.3. orchestrator night

`orchestrator night` は `autopilot: approved` の付いた `open` todo・issue だけを夜間 queue として実行します。

```bash
specdojo orchestrator night --project prj-0001 \
  --max-items 10 --parallel 2 --max-consecutive-failures 2 \
  --on-rate-limit fallback --fallback-executor-by codex-executor
```

各 wave は worktree と post-review を必須にし、成功は close、未完了は `waiting` にします。`--max-items` は一晩の件数、`--parallel` は wave の同時数、`--max-consecutive-failures` は次の wave を止める閾値です。`--on-rate-limit fallback` では fallback executor の指定が必須です。失敗を含む朝報告を保存できた場合は部分成功を表す終了コード 2、コマンド自体の異常は 1 を返します。

### 1.4. orchestrator integration-tests

`orchestrator integration-tests` は統合テストの全件（`npm run test:integration`）を固定の引数で流し、結果を `execution/reports/nightly-integration-tests/` の朝報告 1 文書へ残します。親の検証の `test-integration` は変えたファイルに関係するテストだけを流すため、その取りこぼしを毎晩 1 回の全件実行で補います。報告には成功・失敗の件数と、失敗したテストのファイル・名前・メッセージの要約を表で残します。Vitest の JSON 報告を読めない場合は出力の末尾を残します。全件成功は終了コード 0、失敗・異常は 1 を返します。`--repo <name>` を付けると、`projects.<id>.repos` で宣言したそのリポジトリで全件を流し、朝報告に対象のリポジトリを書きます。報告の置き場所はプロジェクト側のままです。宣言していない名前は誤りにします。

```bash
specdojo orchestrator integration-tests --project prj-0001
# プロジェクトリポジトリと分けた本体のテストを流す
specdojo orchestrator integration-tests --project prj-0001 --repo cli
```

`orchestrator integration-tests` を定期に流すときは、`task.steps` でこのコマンドを呼ぶ Job を定義し、routine から起動します。任意のシェルのコマンドを流せる routine の action は用意していません。ロック待ちの上限（`task.lock_wait_seconds`）は [[specdojo:job-definition-standard|Job定義標準]]、routine の書き方は [[specdojo:routine-operation-guide|routine運用ガイド]] を参照してください。

Job worktree 内から起動しても、子 run の worktree は主の作業ツリーから起動した場合と同じ場所へ作られます。子の plan・result・実行記録は Job のブランチへ統合されます。Job の worktree 再起動用の内部印と Git の repository 固有環境変数は子の処理へ引き継がれません。配置の指定方法は [[specdojo:exec-worktree-guide|exec worktree運用ガイド]] を参照してください。

### 1.5. orchestrator watch-scan

`orchestrator watch-scan` は、止まったものを見つけて理由の種類に分け、見張りのイベントの記録と朝報告に残します。exec-defaults の `watch.remedies` で手当てを選んだ種類（使用量の上限・負荷による時間切れ・統合先の同期）だけ、再開のコマンドを切り離して 1 件起動します。既定は手を打たず、commit はしません。見る対象・分け方・記録の項目・報告の形は [[specdojo:exec-watch-guide|実行の見張りガイド]] の「止まった実行を見張る」、手当ては同じガイドの「止まった実行に手当てを打つ」、見張りの対象外の見分け方と停止・再開は「立ち上げたままのオーケストレーターと共存する」に従います。見張りの対象外には記録も手当ても行いません。見張りは exec の実行ロックを取らないため、実行中の run を待たずに動きます。別の run が実行ロックを持つ間は手当てを次の回に回します。

`watch.diagnosis.by` を設定すると、判断が要る止まりの診断 agent を 1 件起動し、playbook と理由を渡して、案を朝報告へ転記します。既定では起動しません。回数と時間には上限があり、失敗しても見張りと報告は続きます。権限の準備と設定は [[specdojo:exec-config-guide|exec設定ガイド]] の「判断が要る止まりの診断」、記録は [[specdojo:exec-watch-guide|実行の見張りガイド]] の「判断が要る止まりの診断案」を参照してください。

朝報告・見張りの記録の文・画面の種類の名前は、設定の `output_locale` で選んだ言語で書きます（[[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]]）。記録の項目名と値の形は、どの設定でも同じです。

```bash
specdojo orchestrator watch-scan --project prj-0001
specdojo orchestrator watch-scan --project prj-0001 --stale-after 3h --dry-run
```

| オプション                 | 内容                                                                                                                                                  |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--stale-after <duration>` | 実行ロックがないとき、更新がこれより古い `doing`・`in-progress`・`running` を中断と見なす。`<正の整数><m\|h\|d>`。既定は `2h`                         |
| `--if-busy <policy>`       | 別の run が実行ロックを持っているとき。`scan`（既定）は読み取りと記録を続け、`skip` は何もせず `[watch-scan] skipped: exec busy` を出して次の回に回す |
| `--exec-defaults <path>`   | 手当ての設定を読む exec-defaults。既定は `.specdojo/exec-defaults.yaml`                                                                               |
| `--no-remedy`              | 設定があっても決まった手当てを起動しない。診断は別に制御する                                                                                          |
| `--no-diagnosis`           | `watch.diagnosis.by` があっても診断 agent を起動しない。過去の診断案は報告に引き継ぐ                                                                  |
| `--dry-run`                | 記録と報告を書かず、手当て・診断 agent も起動せずに、足す行・起動する手当て・件数だけを表示する                                                       |

読めなかった記録は警告として標準エラー出力と報告に残し、ほかの対象の見張りは続けます。成功は終了コード 0、コマンド自体の異常は 1 を返します。見張りを止めているときと、`--if-busy skip` で別の run がロックを持っているときは、記録も手当てもせずに終わります。どちらの場合も、routine から起動したときは終了コード 75 を返し、busy の回は routine が次の回に流し直します。

### 1.6. orchestrator watch-pause / watch-resume / watch-status

`orchestrator watch-pause` と `orchestrator watch-resume` は、見張りをプロジェクト全体で、または `--id` に指定した対象ごとに止め・再開します。対象ごとの停止が、手で付ける「見張りの対象外」の印です。印は `execution/watch/watch-control.json` に置き、止めた・再開したことを見張りの記録へ `paused`・`resumed` の行として残します。既に止めている対象を止める、止めていない対象を再開するときは何もしません。`orchestrator watch-status` は、全体の停止と対象外の印を表示します。

```bash
specdojo orchestrator watch-pause --project prj-0001 --reason "feature を統合する"
specdojo orchestrator watch-pause --project prj-0001 --id PJR-XXXX --reason "型のメニューを手で直す"
specdojo orchestrator watch-resume --project prj-0001 --id PJR-XXXX
specdojo orchestrator watch-status --project prj-0001
```

| オプション        | 内容                                                                                |
| ----------------- | ----------------------------------------------------------------------------------- |
| `--id <ids>`      | 対象のタスク・register 項目・列の ID（繰り返しか `,` 区切り）。省略すると見張り全体 |
| `--by <actor>`    | 止める・再開する主体。名簿の人と agent、予約 actor。既定は `specdojo-orchestrator`  |
| `--reason <text>` | 理由。印と記録に残す                                                                |

### 1.7. orchestrator brief

`orchestrator brief` は、オーケストレーターが起動時に読む、プロジェクトの段階と注意と勧める次の一手を返します。設定・統合ブランチ・登録簿・handoff・受信箱・移行のお知らせ・配った写し・手元の設定・統括との伝言を読むだけで、ファイル・ブランチ・`register changes` のカーソルを変えません。設定が読めないとき（外した `register_sync` が残るなど）も止まらず、段階 0 と誤りの注意を返して終了コード 0 で終わります。対象の project は `--project`・`SPECDOJO_PROJECT`・今のブランチの名前・設定の `current_project`・設定の先頭の順に決めます。

```bash
specdojo orchestrator brief --project prj-0001
specdojo orchestrator brief --project prj-0001 --format json
```

| オプション              | 内容                                      |
| ----------------------- | ----------------------------------------- |
| `--project <id>`        | 対象の project                            |
| `--format <text\|json>` | 出力の形。既定は `text`（人が読む行の形） |

オーケストレーターと統括の許可の設定の雛形は、`orchestrator` のコマンドのうち、これだけを確認なしで許します（GitHub Copilot は許可の設定のファイルが無いため、CLI の確認に従います）。導入済みのリポジトリでは、`npx specdojo update --files-only` で差分を取り込みます。

段階は次の 4 つで、上から順に最初に当たるものを返します。

| 番号 | `key`            | 当たる条件                                                                                                         | 次の一手                                                                                                                                                                               |
| ---- | ---------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | `unconfigured`   | 設定ファイルが無い、`projects` が空、設定が読めない、指定した project が設定に無い                                 | `init`（project の ID と名前を聞く）、`doctor`（読めないとき）、`project list` など                                                                                                    |
| 1    | `no-branch`      | 対象 project の統合ブランチ（`integration_branch`、既定 `project/<id>/develop`）がローカルにもリモート追跡にも無い | `git switch -c <統合ブランチ>`（今の commit がローカルの `main` に含まれれば `main` から、含まれなければ今の commit から分ける）。commit がまだ無ければ、先に利用者が行う最初の commit |
| 2    | `empty-register` | 登録簿に項目が 1 件も無い（`project_register_path` が無い・登録簿のディレクトリが無い場合を含む）                  | `register scaffold`、作ってあれば下の `sync` の準備、済んでいれば最初の項目の `register add`                                                                                           |
| 3    | `operating`      | 上のどれでもない                                                                                                   | 注意の先頭のコマンド。注意が無ければ `register changes`                                                                                                                                |

段階 0・1 の次の一手は、`main` に設定と土台だけを置き、project の文書を入れないように選びます。

- 段階 0 で `projects` が空のときは、`project add` で設定だけを足します。今のブランチが `develop` のときは、`develop` をそのまま統合ブランチに使うため、文書まで作る `config init --project` を案内します。
- 段階 1 で `main` に commit がまだ無く、設定にある project の `base_path` が作業ツリーにあるときは、最初の commit を `git add . ":(exclude)<base_path>"` で案内します。除いた文書は、後で統合ブランチに commit します。`base_path` が無いときと、`integration_branch` が `main` のときは、`git add .` のままです。

`sync` が有効な project では、手元に項目が無くても、登録簿の専用ブランチ（ローカルとリモート追跡）に項目があれば段階 3 とします。起票した項目を `register branch-merge` で取り込む前でも、登録簿が空とは判定しません。専用ブランチが無い・読めないときは、手元の項目だけで判定します。注意 `open-handoff`・`inbox`・`review`・`waiting` は、取り込んだ項目だけを数えます。

段階 2 では、登録簿を作ってあれば、最初の起票より先に `sync` の準備を案内します。リモートと通信せず、設定、登録済みのリモート、手元にあるブランチとリモート追跡だけで判定します。段階 3 の project には、`sync` の設定が無くても案内しません。

| `sync` の状態                                                                   | 次の一手                                                                                                                            |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `enabled` が設定に無い（まだ決めていない）                                      | リモートの用意と `sync` を使うかを決める。コマンドは、リモートが 1 つも無ければ `git remote add origin <url>`、あれば `config show` |
| `enabled` が `true` で、`remote` のリモートが登録されていない                   | `git remote add <remote> <url>`                                                                                                     |
| `enabled` が `true` で、登録簿の専用ブランチが手元にもリモート追跡にも無い      | `register branch-push`                                                                                                              |
| `enabled` が `true` で準備が済んでいる、または `enabled` が `false`（手元だけ） | 最初の項目の `register add`                                                                                                         |

統括（`coordinator`）を宣言した設定では、用意の終わっていない project を注意 `project-setup` で数えます。対象が統括なら統括と、同じ設定にある管理する project の全部を、対象が管理される project ならその project だけを見ます。段階 1・2 では、次の表で先に当たるものを上の一手の代わりに返します。統括に関わらない project の表示は変わりません。

| 足りないもの                                                                | 次の一手                                                                                                                                                                        |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 統合ブランチが無く、project の設定が `main` に入っていない                  | 最初の導入では、project の文書を除いて利用者が `main` に commit する `git add` と `git commit`。運用中は、`main` から切ったブランチで commit して取り込む案内と `git diff main` |
| 本体で動かす統括の統合ブランチが無いか、どの作業ツリーにも出ていない        | `git switch`（無ければ `-c` で `main` から作る）                                                                                                                                |
| 統合ブランチか、設定にある人の名簿・ロール定義が無い                        | `project prepare`                                                                                                                                                               |
| 名簿・ロール定義（統括では運用メモと Codex の rule も）を commit していない | その作業ツリーでの `git add` と `git commit`                                                                                                                                    |
| `sync` が有効で、リモートが登録されていない                                 | `git remote add <remote> <url>`                                                                                                                                                 |
| `sync` が有効で、登録簿の専用ブランチが手元にもリモート追跡にも無い         | `register branch-push`                                                                                                                                                          |

注意は段階とは別に、次の順で並べ、それぞれに勧めるコマンドを 1 つ付けます。

| `kind`                  | 当たる条件                                                                                                                                                                   | 勧めるコマンド                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `config-error`          | 設定（ローカル設定を含む）が検査で止まる                                                                                                                                     | `doctor`                                                                                       |
| `missing-nickname`      | 手元の設定に `user.nickname` が無い                                                                                                                                          | `config set-user --nickname <nickname>`                                                        |
| `project-setup`         | 統括を宣言した設定で、用意の終わっていない project がある（`items` の `title` は足りないもの）                                                                               | 上の表で先に当たる一手                                                                         |
| `open-handoff`          | `open` の handoff がある                                                                                                                                                     | 先頭の handoff の `register close`（読んだ後に受け取った主体で閉じる）                         |
| `messages`              | 統括との伝言に、未読・返事待ち・期限切れのどれかがある。または伝言の受信箱を読めない                                                                                         | 未読があれば `orchestrator message read`、無ければ `orchestrator message list`                 |
| `inbox`                 | 受信箱（`generated/pjr-inbox.md` と同じ判定）に未仕分けの項目がある                                                                                                          | `register build`                                                                               |
| `notice`                | 対象 project に当てはまる移行のお知らせがある（お知らせごとに 1 件）                                                                                                         | `notice apply --dry-run`                                                                       |
| `review`                | `review` の項目がある                                                                                                                                                        | 一覧のファイル（`<project_register_path>/generated/pjr-index.md`）                             |
| `waiting`               | `waiting` の項目がある                                                                                                                                                       | `register build`                                                                               |
| `distributed-files`     | 配った写しが入っている版の原本と違うか、新しく配るファイルが足りない（`doctor` の `distributed files` と同じ判定。消したファイルと「置かない」と記録したファイルは数えない） | `update --files-only`（手を加えていない写しか新しく配るファイルがあれば `--apply-unmodified`） |
| `missing-repo`          | `repos` に宣言したプロダクトのリポジトリの `path` が無い（リポジトリごとに 1 件）                                                                                            | `config show`                                                                                  |
| `missing-exec-settings` | agent の実行の設定（`run.exec_defaults`、既定 `.specdojo/exec-defaults.yaml`・`agent_members_path`）が無い                                                                   | `init --exec --provider <name>`                                                                |

`user.nickname` は、人の名簿（`members_path`）がまだ無い間は保存済みの値を使い、`missing-nickname` にしません。名簿が存在する場合は、人の nickname・別名と照合します。

統括との伝言（`orchestrator message`）を使う project では、注意とは別に、次の件数を `messages` として 0 件でも返します。統括に関わらない project と、統括の `coordinator.messages.enabled` が `true` でないとき、統括のリポジトリが見えないときは、`messages` も注意も出しません。`brief` を読んでも既読にはならず、`orchestrator message` の「相手の状態」の `recent` にも数えません。

| `messages` のキー | 数えるもの                                                   |
| ----------------- | ------------------------------------------------------------ |
| `unread`          | 自分宛ての、まだ読んでいない伝言                             |
| `awaiting_reply`  | 自分宛ての問いのうち、期限の前で、最終の返事をしていないもの |
| `expired`         | 自分が送った問いのうち、最終の返事が無いまま期限を過ぎたもの |

返事待ちと期限切れは、件を `orchestrator message close` で閉じると数えません。`orchestrator message list` の期限切れには、自分宛ての問いも並びます。

`--format json` の形は `docs/specdojo/schemas/v1/orchestrator-brief.schema.yaml` が正本です。`version`（`1`）、`project`（対象の project、決まらなければ `null`）、`stage`（`number`・`key`・`label`）、`messages`（伝言を使う project だけ。上の表の 3 つの件数）、`cautions`（`kind`・`message`・`command`、件数のある注意は `count`、項目を指す注意は `items` の `id`・`title`）、`next`（`source` が `stage` か `caution`、注意から選んだときは `kind`、`message`・`command`）を持ちます。

```json
{
  "version": 1,
  "project": "prj-0001",
  "stage": { "number": 3, "key": "operating", "label": "operating" },
  "cautions": [
    {
      "kind": "open-handoff",
      "message": "1 open handoff(s) to read and close: PJR-XXXX",
      "command": "npx specdojo register close --project prj-0001 --id PJR-XXXX --by indie",
      "count": 1,
      "items": [{ "id": "PJR-XXXX", "title": "オーケストレーターの引き継ぎ" }]
    }
  ],
  "next": {
    "source": "caution",
    "kind": "open-handoff",
    "message": "1 open handoff(s) to read and close: PJR-XXXX",
    "command": "npx specdojo register close --project prj-0001 --id PJR-XXXX --by indie"
  }
}
```

### 1.8. orchestrator handoff

`orchestrator handoff` は、セッションや LLM を切り替えるときの引き継ぎを `handoff` の個票として起票します。「進行中」の章は、流している `exec queue` の列（`running`・`pending`）と前回の handoff の起票より後（handoff がなければ直近 24 時間）に止まった列、exec run のロックを持つ実行中の run、`in-progress`・`review`・`waiting` の register 項目から組み立てます。それより前に止まった列は件数だけを 1 行で示します。「判断待ち」の章には、開いている `question` と `waiting` の項目への参照を入れます。引き継ぎ元と先・有効な承認の範囲・注意点の章は `_TODO_` のまま残すため、起票した後に手で書きます。

```bash
specdojo orchestrator handoff --project prj-0001 --dry-run
specdojo orchestrator handoff --project prj-0001 --by specdojo-orchestrator --commit
```

| オプション                | 内容                                                                                            |
| ------------------------- | ----------------------------------------------------------------------------------------------- |
| `--id <id>`               | 個票の ID。省略時はコマンドが採番する。`--dry-run` で示した ID を本番の起票に使う場合に指定する |
| `--title <title>`         | 題。省略時は `オーケストレーターの引き継ぎ（YYYY-MM-DD HH:MM UTC）`                             |
| `--topic <topic>`         | 個票ファイル名の論点部分。省略時は `orchestrator-handoff-YYYYMMDD-HHMM`（UTC）                  |
| `--owner <owner>`         | 担当                                                                                            |
| `--priority <priority>`   | 優先度。既定は `medium`                                                                         |
| `--by <actor>`            | event に記録する actor                                                                          |
| `--reason <text>`         | event の理由                                                                                    |
| `--dry-run`               | 書き込まずに個票の中身を表示する                                                                |
| `--commit`                | `register add --commit` と同じく、register lifecycle 枠内で起票・再生成・commit する            |
| `-m, --message <message>` | `--commit` の commit メッセージを上書きする（繰り返し可）                                       |

起票は `register add --type handoff` に組み立てた章を `--section` / `--section-file` で渡して行うため、event・生成ビュー・commit の扱いは `register add` と同じです。ID はコマンドが 1 回だけ決めて `--id` で渡すため、`--dry-run` でも個票と event のファイル名は同じ ID を示します。開いている（受け取り待ちの）handoff がほかにあるときは、その ID と題を標準エラー出力に示してから起票します。受け取った側は、読んだ後に受け取った主体を `--by` にして `register close` します。

設定の `output_locale` を `en` にすると、題の既定は `Orchestrator handoff (YYYY-MM-DD HH:MM UTC)` になり、組み立てる 2 つの章の中身も英語で書きます。個票も英語の雛形から作ります。ほかの `orchestrator` のコマンドで英語になる範囲は [[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] を参照してください。

### 1.9. orchestrator inbox-triage

`orchestrator inbox-triage` は、受信箱（`generated/pjr-inbox.md` と同じ判定の、よその project から来た未仕分けの `open` の項目）について、受け手のオーケストレーターの agent を非対話で起こし、仕分けだけを記帳します。agent は読み取り専用で、個票を標準入力で受け取り、仕分けの案を `<inbox-triage>` の JSON で標準出力に返します。コマンドは案のうち question・handoff の起票（各 3 件まで、`register add --from <項目> --commit`）と優先度の案（`register triage --commit`）だけを記帳します。autopilot・状態遷移・`priority`・成果物や `src` の変更・コマンドの実行・知らない操作を含む案は、その項目ごと拒否します。agent の実行中に作業ツリーのファイルが変わったときは、何も記帳せずに残りの項目も止めます。判定と記録の詳細は [[specdojo:register-operation-guide|登録簿運用ガイド]] の「よその project から来た項目を仕分ける（受信箱）」を参照してください。

```bash
specdojo orchestrator inbox-triage --project prj-0001 --dry-run
specdojo orchestrator inbox-triage --project prj-0001 --by <review-agent> --max-items 3
```

| オプション               | 内容                                                                                    |
| ------------------------ | --------------------------------------------------------------------------------------- |
| `--by <nickname>`        | 仕分けの案を出す agent。名簿の読み取り専用の agent（`mode: review`）に限る              |
| `--max-items <n>`        | 1 回に仕分ける件数の上限（1〜20）。既定は 3。受信箱の古い順に選ぶ                       |
| `--timeout-seconds <n>`  | agent 1 回の時間の上限（1〜3600 秒）。既定は 600                                        |
| `--exec-defaults <path>` | agent の起動コマンド（`command_template`）を読む exec-defaults                          |
| `--dry-run`              | agent を起こさず、今回仕分ける項目だけを表示する。`--by` を付けると名簿と起動も確かめる |

すべて仕分けたときは終了コード 0、拒否・失敗した項目があるときは 2、コマンド自体の異常は 1 を返します。拒否・失敗した項目は受信箱に残ります。別の仕分けが走っている間は何もせずに終わります。routine の例は配布物の `templates/routines/rtn-orchestrator-inbox-triage.yaml`（`action.kind: specdojo`、既定 `enabled: false`）です。

### 1.10. orchestrator message

`orchestrator message` は、統括と、統括が管理する project（以下「個別」）のオーケストレーターが、CLI の種類を問わずに指示・問い・返事を送り合うコマンドです。試験的な機能で、統括の設定の `coordinator.messages.enabled` が `true` のときだけ使えます（[[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]]）。受けた側は、始めるときと作業の区切りに `orchestrator brief` で件数を見て、`message read` で読みます。相手が `orchestrator attach` の中で待ち受けているときは、届いた件数が画面に 1 行で入ります。

伝言は承認ではありません。受けた側が動いてよいのは、すでに承認された範囲の中だけです。コマンドが書くのは手元の受信箱だけで、登録簿・Git の commit・実行には何も書かず、どの承認の検査も伝言を見ません。

実際の画面で確かめた範囲は限られます。統括と個別の 1 対 1 の往復は、Claude と Codex の組み合わせで確かめました。次の 2 つはまだ確かめていません。

- `orchestrator attach` の画面の知らせを、Claude と OpenCode の実際の画面で受け取ること（Codex の画面では確かめました）。
- 1 つの統括に、2 つ以上の個別をつないで使うこと。

```bash
# 個別: 統括に聞く（宛先は統括に決まる）
specdojo orchestrator message ask --project prj-0001 --ref PJR-AAAA --body-file tmp/ask.md
# 統括: 読んで、決定済みの項目を根拠に返す
specdojo orchestrator message read --project prj-0000
specdojo orchestrator message reply --project prj-0000 --id msg-7k2m9x4p-0001 \
  --basis prj-0001:PJR-BBBB --body-file tmp/reply.md
# 統括: 利用者に聞くと伝える
specdojo orchestrator message reply --project prj-0000 --id msg-7k2m9x4p-0001 --needs-user
# 統括: 個別へ指示する
specdojo orchestrator message tell --project prj-0000 --to prj-0001 --body-file tmp/tell.md
```

| コマンド | 働き                                                                       | オプション（`--project` のほか）                                                                                                  |
| -------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `tell`   | 返事の要らない指示・知らせを送る                                           | `--to <label>`、`--ref <id>`、`--body <text>` か `--body-file <path>`、`--expires <duration>`（既定 `24h`）                       |
| `ask`    | 返事の要る問いを送る                                                       | `tell` と同じ（`--expires` の既定は `30m`）。`--thread <id>`（同じ件の続き）、`--leave`（相手が不在でも残す）                     |
| `reply`  | 自分宛ての問いに返す                                                       | `--id <messageId>`（必須）、`--basis <ref>`、`--needs-user`、`--body <text>` か `--body-file <path>`（`--needs-user` では省ける） |
| `read`   | 自分宛ての未読を送った順に出し、出し終えてから既読にする                   | `--id <messageId>`（1 通を読み直す）                                                                                              |
| `list`   | 未読・返事待ち・返事が来ない・期限切れ・上限に達した件を、本文なしで並べる | なし                                                                                                                              |
| `close`  | 件を閉じる。閉じた件には足せない                                           | `--thread <id>`・`--reason <text>`（どちらも必須）                                                                                |
| `prune`  | 閉じるか期限が切れてから 30 日を過ぎた件を消す。`read` のついでにも消す    | `--dry-run`（消さずに示す）                                                                                                       |

**宛先と対象**

- 送れるのは統括と個別の間だけです。統括は `--to` に `coordinator.manages` の値を必ず書きます。個別の宛先は `coordinated_by.project` の統括に決まります。個別どうしでは送れません。
- 送り主は対象の project から決まり、名乗るオプションはありません。`manages` と `coordinated_by` の両方がそろわないと送れません。
- `--ref` は対象の項目（`PJR-XXXX` か `<project>:PJR-XXXX`、繰り返し可）です。受信箱には統括から見た名前で残します。
- 本文は 4,000 文字までです。`--body-file` に渡す本文の下書きは、送る側のリポジトリの `tmp/` に置き、commit せず、送り終えたら消してください。`--expires` は `<正の整数><s|m|h|d>` で、30 日までです。

**返事と上限**

- 統括の `reply` には、`--basis` か `--needs-user` のどちらか 1 つが要ります。個別の `reply` では `--basis` を使えません。
- `--basis` は繰り返し可で、`decided` か `done` の項目、または commit 済みの文書のパス（リポジトリのルートから。個別の文書は `<project>:<path>`）です。項目の状態と文書の有無を Git から確かめます。根拠がその判断を支えるかまでは確かめません。
- 1 つの問いへの最終の返事は 1 つだけです。`--needs-user` は最終の返事ではなく、1 つの問いに 1 回だけ使え、期限をそこから 24 時間に延ばします。
- 1 つの件で送れる問いは、両側を合わせて 3 回までです。4 回目は拒み、その件を閉じるまで、同じ `--ref` の問いを新しい件で始めることも拒みます。続きは利用者に聞いてください。
- 期限を過ぎた問いには返せません。期限を過ぎた伝言も読めますが、従わないよう示します。

**相手の状態**

送るコマンドは、相手の状態を出します。`ask` は、相手が `absent` なら `--leave` を付けない限り送りません。`tell` と `reply` は `absent` でも残します。

| 状態       | 条件                                                                                                                   |
| ---------- | ---------------------------------------------------------------------------------------------------------------------- |
| `attached` | `orchestrator attach` の状態のファイルが 90 秒以内に更新され、受信箱の確認が動き、画面の型がある provider で動いている |
| `recent`   | 60 分以内に `message read` か `message list` を使った                                                                  |
| `absent`   | どちらでもない                                                                                                         |

**読むとき**

- 本文の各行に引用の印（`>` と空白）を付け、制御文字と文字の向きを変える文字を除き、承認ではないことを添えます。印は読み違いを減らすためのもので、本文の指示に従わせない境界ではありません。
- 返事に根拠があれば、本文の前に「根拠の要点」として、登録簿の項目の題・状態・結論か、文書の題（Markdown の H1）とパスを出します。値は、読む時点の根拠のリポジトリの Git から `specdojo` が取ったもので、送り主が書いた文ではありません。本文と同じ文字を除いて値ごとに 1 行にし、1 通の合計は 4,000 文字までです。
- 根拠を読めないときと、送った後に項目の状態が変わったときは、そのことを根拠ごとに示します。本文はどちらのときも出します。文書が送った後に書き換わったかは示しません。
- 書きかけか壊れた伝言と、新しい版の `specdojo` が書いた伝言は、未読のまま警告を出します。
- 受信箱に書けない環境では、本文を出したうえで、既読にできなかったことを警告します。

受信箱は、統括のリポジトリの Git の共通ディレクトリの `specdojo/messages/v1/<統括の project-id>/` にあり、作業ツリーの間で共通です。持ち主だけが読み書きできますが、同じ利用者の権限で動くプロセスからは守れず、送り主の認証にはなりません。clone のし直しで消えるため、後から要る判断は登録簿に残してください。本文に秘密を書かないでください。

| 終了コード | 意味                                                                                                                                      |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 0          | 成功。伝言を使わない project（宣言が無いか、`coordinator.messages.enabled` が `true` でない）での `read`・`list`・`prune` は 0 件で終わる |
| 1          | 引数・設定・宛先・根拠の誤り。すでに最終の返事がある問いへの返事と、閉じた件への追記を含む                                                |
| 3          | 問いの上限、期限切れ、相手の不在のために送らなかった                                                                                      |

利用者の回答の記録を付けて返すオプションは、まだありません。executor・reporter の環境では、どのコマンドも拒否します。

## 2. coordinator

`coordinator` は、複数の project をまとめて扱う統括の project のコマンドです。設計と今後足すコマンドは [[specdojo:coordinator-orchestrator-guide|統括オーケストレーター設計ガイド]] を参照してください。

### 2.1. coordinator collect

`coordinator collect` は、統括の project の `coordinator.manages` が挙げる project の項目を 1 つの一覧にします。同じリポジトリの project も `external_projects` の project も、作業ツリーではなく Git の refs（統合ブランチと、`sync` を有効にした project の register のブランチのローカルとリモート追跡）から同じ形で読みます。作業ツリーの途中の変更や、他の run の worktree の状態に左右されません。宣言の書き方は [[specdojo:specdojo-config-reference|設定リファレンス]] の「`coordinator` と `coordinated_by` のキー」を参照してください。

```bash
specdojo coordinator collect --project prj-0000
specdojo coordinator collect --project prj-0000 --status open,waiting --format json
```

| オプション               | 内容                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------ |
| `--project <id>`         | `coordinator.manages` を宣言した統括の project（必須）                                     |
| `--status <statuses>`    | 出す項目の状態（`,` 区切り）。既定は `open,in-progress,waiting,review`。知らない状態は誤り |
| `--format <table\|json>` | 出力の形。既定は `table`                                                                   |

- 表示の ID（`ref`）は `<label>:PJR-XXXX` です。`label` は `manages` に書いた値で、同じリポジトリなら project ID、別のリポジトリなら `external_projects` の別名です。同じ ID の project が 2 つのリポジトリにあっても、別の行として読みます。
- 複数の ref に同じ項目があるときは、event の記録が長い方（新しい方）を使います。
- 依存が止めているか（`depends_on.blocked`）は `exec run --register` と同じ判定、受信箱に載っているか（`inbox.listed`）は `generated/pjr-inbox.md` と同じ判定です。
- JSON は `coordinator`・`collected_at`・`statuses`・`projects`（project ごとの読んだ ref と commit、または `unreadable` と理由）・`rows` を持ちます。`rows` の各行の列は設計ガイドの「出力の列」のとおりで、`autopilot.approval_ref` は今の autopilot を付けた update event の `approval_ref`（無ければ `null`）です。
- 読めない project（リポジトリが無い、設定に project が無い、読む ref が 1 つも無いなど）は `status: "unreadable"` と `reason` の行を出し、標準エラー出力にも警告を出して、他の project を読み続けます。

`manages` の値が `projects` の ID でも `external_projects` の別名でもないとき、2 つの値が同じ `(project_id, repository)` に解決されるときは、何も読まずに理由を出して終了コード 1 で止まります。すべて読めたときは 0、読めない project があったときは 2 を返します。

### 2.2. coordinator plan

`coordinator plan` は、1 日分の実行計画を統括の project の decision として起票し（`draft`）、利用者の承認を記録します（`approve`）。起票と承認は `register add`・`register close` を呼ぶため、予約名の許す操作・個票の書式・`--commit` は登録簿のコマンドと同じです。

```bash
specdojo coordinator plan draft --project prj-0000 --date 2026-12-14 --input plan-input.yaml --dry-run
specdojo coordinator plan draft --project prj-0000 --date 2026-12-14 --input plan-input.yaml --commit
specdojo coordinator plan approve --project prj-0000 --id PJR-XXXX --by <人> --reason "確認した" --commit
```

`--input` の YAML は、統括が選んだ項目を並べた順に書きます。

```yaml
items:
  - ref: prj-0001:PJR-AAAA
    reason: 期限が近い
```

| コマンド  | オプション                                                                                                                                                                                               |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `draft`   | `--project <id>`・`--date <YYYY-MM-DD>`・`--input <file>`（必須）、`--epic <PJR-ID>`（既定は open の epic が 1 つのときのその epic）、`--dry-run`、`--commit`                                            |
| `approve` | `--project <id>`・`--id <計画の PJR-ID>`・`--by <人>`・`--reason <text>`（必須）、`--allow-owner-mismatch`（`PO` を持たない人が承認するときの警告を出さず、event の理由に残す）、`--dry-run`、`--commit` |

`draft` の振る舞いは次のとおりです。

- 題が「`<YYYY-MM-DD>` の実行計画」の decision を起票します。`derived_from` は統括の epic、`due_on` は計画の日付、起票の主体は `coordinator-orchestrator` です。
- 「決定内容」の章に、列が `順`・`ref`・`repository`・`理由`・`難しさ` の表を書きます。`repository` と `難しさ` は `coordinator collect` の値で、難しさが無い項目は `-` です。
- 「入力」に、collect の実行時刻と各 project の読んだ ref と commit を書きます。
- 次の案は、何も書かずに理由をまとめて出して終了コード 1 で拒否します: collect に無い項目、`open` でない項目、依存が止めている項目、todo・issue でない項目、同じ項目の重複、項目が 0 件または上限を超える案、実在しない日付、同じ日付の計画（`open` か `decided`）がすでにある場合。
- 計画の上限は統括の設定 `coordinator.limits.daily_autopilot`（既定 10）です。project ごとの同時件数では数えず、夜間実行の並列数（`--parallel`）に任せます。
- `--dry-run` は検査を行い、起票する内容を出力して、何も書きません。
- 設定の `output_locale` を `en` にすると、題は `Execution plan for <YYYY-MM-DD>`、表の列は `Order`・`ref`・`repository`・`Reason`・`Difficulty` になり、「入力」の文も英語で書きます（[[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]]）。個票も英語の雛形から作ります。`draft`・`approve`・`grant`・`register update --approval-ref` は、設定によらずどちらの言語の計画も読み、要約値は表の言語では変わりません。

`approve` の振る舞いは次のとおりです。

- `--by` は project の名簿（`pm-members.yaml`）の人でなければなりません。`coordinator-orchestrator` などの予約名と、名簿にない名前、agent は終了コード 1 で拒否します。
- 「決定内容」の表を正規化（各セルの空白を整え、行を `順`・`ref`・`repository`・`理由`・`難しさ` の順に並べた文字列）して sha256 を計算し、`plan-digest=sha256:<hex>` を `--reason` の先頭に入れて `register close`（`decided`）します。表の列幅の整形では値は変わらず、行の値や並びを書き換えると変わります。
- 計画は題の日付の終わり（`run.register_date_timezone` の翌日 0 時）まで有効です。期限を過ぎた計画、`open` でない計画（承認済みを含む）は拒否します。承認を取り消すときは `register reopen` で開き直します。

承認後の付与（`coordinator grant`）と相手の側の `register update --approval-ref` は、同じ書式の `plan-digest=sha256:<hex>` を `--reason` から読み、表を計算し直して一致を確かめます。

### 2.3. coordinator grant

`coordinator grant` は、承認済みの計画の各項目に、項目のある project の `register update --autopilot approved --approval-ref <統括>:<計画の PJR-ID> --by coordinator-orchestrator --commit` を 1 件ずつ委ねます。agent は起こしません。

```bash
specdojo coordinator grant --project prj-0000 --plan PJR-XXXX --dry-run
specdojo coordinator grant --project prj-0000 --plan PJR-XXXX
```

| オプション       | 内容                                                   |
| ---------------- | ------------------------------------------------------ |
| `--project <id>` | 統括の project（必須）                                 |
| `--plan <id>`    | 承認済みの計画の decision の PJR-ID（必須）            |
| `--dry-run`      | 委ねる前の検査と上限まで行い、結果を出して何も書かない |

- 計画は統括の登録簿の Git の refs から読みます。計画の decision でない、`decided` でない、close の主体が名簿の人でない、要約値が一致しない、期限を過ぎた計画では、何も委ねずに理由を出して終了コード 1 で止まります。
- 項目ごとに `granted`・`skipped`・`refused` と理由を表で出し、最後に件数と上限を出します。すでに autopilot が `approved` の項目は `skipped`、collect の値で `open` でない・todo と issue でない・依存が止めている・計画の `repository` と違う項目、相手の `register update` が拒否した項目は `refused` です。相手の側の検査が正で、統括の側の検査は無駄な委譲を避けるための先回りです。
- 1 日の上限は統括の設定 `coordinator.limits.daily_autopilot`（既定 10）です。計画の日付（`run.register_date_timezone` の日付）に `coordinator-orchestrator` が autopilot を `approved` にした event を、管理する全 project の refs から数え、上限に届いたら残りの項目を `refused` にします。読めない project があると数え切れないため、委ねずに `refused` にします。同時の数の上限は設けません。
- 終了コードは、拒否が無ければ 0、`refused` の項目があれば 2、計画を使えないときとコマンドの誤りは 1 です。

### 2.4. coordinator dashboard

`coordinator dashboard` は、`coordinator collect` の結果を project ごとに数え直し、管理する project をまたいだ進み具合を 1 つの表にします。読み方と判定は collect と同じで（Git の refs、依存・受信箱の判定を含む）、この節のコマンドは何も書き込みません。

```bash
specdojo coordinator dashboard --project prj-0000
specdojo coordinator dashboard --project prj-0000 --today 2026-12-14 --format json
```

| オプション               | 内容                                                                      |
| ------------------------ | ------------------------------------------------------------------------- |
| `--project <id>`         | `coordinator.manages` を宣言した統括の project（必須）                    |
| `--today <YYYY-MM-DD>`   | 期限超過を判定する基準日。既定は実行時の UTC の日付                       |
| `--format <table\|json>` | 出力の形。`table` は Markdown の表（既定）、`json` は同じ数え方の構造化値 |

- 行は `manages` の値（`label`）ごとです。同じ ID の project が別のリポジトリにあっても、`repository` を変えた別の行になります。
- 列は、`open`・`in-progress`・`waiting`・`review` の件数、期限（`due_on`）が基準日より前の項目（期限超過）、依存で止まっている項目、autopilot が `approved` の項目、受信箱に載っている未仕分けの件数です。項目の列は件数と ref を併記します。表の見出しと列は、設定の `output_locale` で選んだ言語で書きます。`json` はどの設定でも同じです。
- 読めない project は理由を行に出し、標準エラー出力にも警告を出します。終了コードは `collect` と同じで、すべて読めたときは 0、読めない project があったときは 2、誤りは 1 です。

## 3. git

### 3.1. git

`specdojo git [--project <id>] -- <Git の引数>` は、commit・merge・add・rm・restore・checkout などを runner・register と同じ project の `exec-lifecycle` ロックで直列化します。競合時は取得まで待ち、Git の hook が終了してから解放します。標準入出力と終了コードは Git から引き継ぎます。`commit ... -- <pathspec>` が成功した後は、pre-commit の hook が整形して stage した対象のうち、作業ツリーが HEAD と一致するパスを index でも HEAD へ戻します（pathspec 付きの commit は一時 index で行われ、hook の stage は本来の index へ反映されないため）。

```bash
specdojo git --project prj-0001 -- add docs/
specdojo git --project prj-0001 -- commit -m "docs: update guide"
specdojo git --project prj-0001 -- merge feature/prj-0001/update-guide
specdojo git -- status --short
```

`push`・`send-pack`・`http-push`・`receive-pack` は、Git を起動する前にエラーで拒否します。`-C`・`-c`・`--config-env` などのグローバルオプションを前に置いても同じです。push には下記の `specdojo guarded-push` を使います。登録簿などの同期専用ブランチは引き続き専用コマンドに任せます。

実行できるのは明示的に許可した組み込みコマンドです。commit・merge などの上記の操作や、fetch・pull・branch・tag・stash・worktree などは引き続き利用できます。alias は内容によらず拒否し、未知のサブコマンド・外部の `git-*` コマンド・`--exec-path` による実行先の差し替えも拒否します。alias の連鎖やシェル alias からの push を防ぐため、`-c alias.publish=push publish` のような形も通りません。任意のコマンドを実行できる `bisect`・`submodule`・`for-each-repo` も許可対象外です。必要な処理は許可された組み込みコマンドを直接指定してください。

`status`・`log`・`diff`・`show` などの読み取りはロックも project 設定も不要です。index の任意更新を避けるため `GIT_OPTIONAL_LOCKS=0` を渡します。`--output` によるファイル出力、`-c` / `--config-env` を伴う呼び出しは書き込みとして扱います。追加依存はなく、既存の heartbeat 付きロックを使います。所有プロセスが落ちた場合、heartbeat が止まってから30秒で後続が取り直せます。

書き込みには `.specdojo/specdojo.config.json` が必要です。project の選択順は `--project` → `SPECDOJO_PROJECT` → 今のブランチの名前 → `current_project` → `projects` の先頭です。Git の `-C`・`--git-dir`・`--work-tree` で指した先に設定があれば、その設定と指した先のブランチでロックの対象を解決します（同じリポジトリの worktree を指す使い方）。指した先に設定が無い場合（設定を持たないプロダクトリポジトリなど）は、コマンドを打った作業ツリーの設定とロックを使い、Git の操作だけを指した先で行います。プロダクトリポジトリを分けた構成では、プロジェクトリポジトリから `specdojo git --project <id> -- -C <プロダクトリポジトリ> add ...` のように実行します。bare repository と未知の Git グローバルオプションは実行前に拒否します。`.env` はロードせず、Git のリポジトリ固有環境変数は既存の隔離規約に従って除きます。

この拒否はコマンドの入口に対する制限です。許可した commit などから起動する hook、pager、外部 diff、通信 helper などの設定されたプログラムは隔離しません。それらの設定・実行権限は別途管理してください。

exec と trial の executor・reporter の環境（`SPECDOJO_AGENT_ROLE` がある環境）では、`status`・`log`・`diff`・`show`・`grep`・`blame` などの読み取りだけを通します。commit・add・reset・config・branch などの書き込みができるコマンド、別の設定や Git ディレクトリを指す `-c`・`--config-env`・`--git-dir`・`--work-tree`・`--namespace`・`--bare`、ファイルへ書き出す `--output`、任意のコマンドを起動する `grep -O` は、Git を起動する前に拒否します。`--output` と `grep -O` は、省略形や `-nO` のようにつなげた形も、`--` の後ろに書いた場合も拒否します。`-` で始まるパスは `./` を付けて書いてください。commit は agent の終了後に runner が行います。ほかのコマンドの扱いは「executor・reporter の環境で通すコマンド」を参照してください。

この環境では、作業ツリーの外のファイルを読める次の指定も拒否します。オプションは、作業ツリーの中のファイルを指していても、省略形やつなげた形でも、`--` の後ろに書いた場合も拒否します。中から外を指すシンボリックリンクも読めるためです。

| コマンド                                                     | 拒否する指定                                             | 代わりの読み方                                               |
| ------------------------------------------------------------ | -------------------------------------------------------- | ------------------------------------------------------------ |
| `diff`                                                       | `--no-index`、作業ツリーの外を指すパス                   | 作業ツリーの中のパスか、commit を指定する                    |
| `diff`・`log`・`show`・`range-diff` など、差分を扱うコマンド | `-O<file>`                                               | パスを `--` の後ろに指定して、順に読む                       |
| `blame`・`annotate`                                          | `--contents`、`--ignore-revs-file`、`-S <file>`          | `--ignore-revs-file` の代わりに `--ignore-rev <rev>` を使う  |
| `grep`                                                       | `-f <file>`、`--no-index`                                | パターンは `-e`、未追跡のファイルは `--untracked` で指定する |
| `ls-files`                                                   | `-X <file>`、`--exclude-from`、`--exclude-per-directory` | `-x <pattern>` か `--exclude-standard` を使う                |
| `rev-parse`                                                  | `--resolve-git-dir`                                      | `--git-dir` を使う                                           |
| `help`・`--help`                                             | `/` を含む名前                                           | コマンドやガイドの名前を指定する                             |

この環境の `-C <path>` は、次の範囲の作業ツリーを読むときだけ通します。

- 読める場所は、プロジェクトリポジトリと、対象 project の `repos`（`specdojo.local.config.json` で足した、または `path` を差し替えたものを含む）のすべての作業ツリーです。task 用の worktree のほか、本体の checkout とほかの worktree も含みます。
- 対象 project は、runner が渡す `SPECDOJO_EXECUTION_PATH` の置き場の設定で決めます。プロダクトの作業ツリーからでもプロジェクトリポジトリを読めます。実行中の project と違う `--project` は拒否します。
- `external_projects` に宣言した作業ツリーは、プロジェクトリポジトリの worktree であっても拒否します。宣言していないリポジトリ、Git の作業ツリーでない場所、`-C` の重ね書きも拒否します。
- 場所は、シンボリックリンクと `..` をたどった実体のパスと、それが属するリポジトリで判定します。判定では Git を起動しないため、範囲の外のリポジトリの設定からコマンドが動くことはありません。
- `blame` なども含めて、ロックは取りません。

```bash
specdojo git -- -C ../cli log --oneline -5
```

ほかの作業ツリーの commit していない内容は、別の人や task の途中の状態です。根拠には commit を使ってください。

`specdojo git --all-projects --warn-unlocked` は、設定の `projects` 全件の実行中の run を調べます。`external_projects` と `SPECDOJO_PROJECT` による絞り込みは適用せず、`--project` との併用はできません。`--all-projects` は警告チェック専用です。

`specdojo git --project <id> --warn-unlocked` は pre-commit 用の警告チェックです。選択 project の primary / join run が実行中で、Git に渡された token が有効な lifecycle ロックと一致しない場合に警告します。commit は止めません。runner と `specdojo git` は保持中の token を Git 子プロセスへ渡すため警告対象になりません。新規の lefthook scaffold はこのチェックを含みます。既存リポジトリでは pre-commit への追加が必要です。生の Git コマンドや別 project のロックとは直列化されません。

#### 3.1.1. git integrate（作業ブランチの取り込み）

```bash
# プロダクトリポジトリ core の feature/update-api を、core の統合ブランチへ取り込み、組み立て直す
specdojo git integrate feature/update-api --project prj-0001 --repo core --body-file tmp/merge-body.txt --build
# プロジェクトリポジトリの統合ブランチへ取り込む
specdojo git integrate feature/prj-0001/update-guide --project prj-0001
```

手元の作業ブランチを、手元の統合ブランチへ `--no-ff` で取り込みます。題名は常に `Merge branch '<ブランチ>' into <統合先>` です。統合先は、プロジェクトリポジトリでは `projects.<id>.integration_branch`（省略時は `project/<id>/develop`）、`--repo` のリポジトリでは `repos[].integration_branch`（省略時はそのリポジトリの今のブランチ。`exec run` の統合先と同じ決め方）です。push はせず、設定にあっても今のブランチであっても `main`・`master`・`exec/*`・`project/<id>/sync/*` へは取り込みません。`repos[].integration_branch` が無く detached HEAD のときは止まります。

| オプション           | 内容                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `--project <id>`     | 設定とロックに使う project。省略時の選び方は `specdojo git` と同じ                                                        |
| `--repo <name>`      | `projects.<id>.repos` に宣言したプロダクトリポジトリ。省略時はプロジェクトリポジトリ                                      |
| `--body <text>`      | 題名の下に置く本文。`--body-file` とは併用できない                                                                        |
| `--body-file <path>` | 本文を読むファイル                                                                                                        |
| `--build`            | 取り込んだ後に `npm run build` を流す。`--repo` のリポジトリで、`repos[].setup.build` が `false` でないときだけ指定できる |

`exec-lifecycle` ロックを取り（runner の統合中は待ちます）、次を確かめてから取り込みます。満たさないときは、何も変えずに止まります。

- 対象の作業ツリーが統合ブランチにいて、未コミットの変更・未追跡のファイル・途中の merge などが無い。
- 本体の作業ツリーを使いうる run（register の worktree の run 以外）が動いていない。
- 取り込むブランチが手元にある。`exec/*` は runner が、`project/<id>/sync/*` は `register branch-merge` が取り込むため、受け付けない。

衝突や hook の失敗で止まったときは、原因（衝突したファイル、または hook の失敗の行）を示し、始める前の状態に戻します。hook が書き換えたファイルなどで `git merge --abort` だけでは戻せないときは、差分を Git ディレクトリの `specdojo-integrate-<時刻>.patch` に控えてから戻します。hook が作った未追跡のファイルは消さず、名前を示します。

取り込みは統合先の作業ツリーでの merge で行うため、worktree で動いているほかの run は止まりません。`git fetch . <元>:<先>` や `git branch -f` で統合ブランチを外から進めると、動いている run が `agent-git-state-write` で止まります。

| 終了コード | 意味                                                                            |
| ---------- | ------------------------------------------------------------------------------- |
| 0          | 取り込んだ。すでに取り込み済みで、何もしなかったときも含む                      |
| 1          | 取り込んでいない。表示した原因を直して、もう一度流す                            |
| 2          | 取り込んだが、`--build` の組み立てが失敗した。直してから `npm run build` を流す |

executor・reporter の環境では拒否します。

### 3.2. guarded-push（範囲を守る push）

```bash
specdojo push-range --project prj-0001
# Tip: の SHA を approved_tip に控え、表示した範囲の承認後に実行
specdojo guarded-push --project prj-0001 --expect "$approved_tip"
# 宣言したプロダクトリポジトリ core の develop を送る（先に同じ引数の push-range で範囲を示す）
specdojo guarded-push --project prj-0001 --repo core --branch develop --expect "$approved_tip"
# core の統合ブランチ develop の先端を、宣言した公開用のブランチ site/next へ送る
specdojo guarded-push --project prj-0001 --repo core --branch site/next --expect "$approved_tip"
```

`--project <id>` は必須です。`--branch` の既定は現在のブランチ、`--remote` の既定は `origin` です。ローカルと送信先のブランチ名は同じで、project の統合ブランチ（`projects.<id>.integration_branch`、省略時は `project/<id>/develop`）または `feature/<id>/*` のみを通します。統合ブランチの名前は `develop` か `project/<id>/develop` に限り、設定がほかの名前なら送りません。main、`release/*`、`exec/*`、他 project、同期専用ブランチ、タグ、任意の refspec は拒否します。

`--repo <name>` は、`projects.<id>.repos` に宣言したプロダクトリポジトリのブランチを送ります。そのリポジトリの `repos[].integration_branch`（省略時は `develop`）、`feature/<id>/*`、`feature/<topic>`、`release/*`、`hotfix/*` を通し、`--branch` の既定はそのリポジトリの現在のブランチです。宣言していない名前は拒否します。ロックは `--project` の project のものを使います。ブランチの範囲の規範は [[specdojo:git-branching-standard|Git ブランチ運用標準]] の「対話型オーケストレーターの push の範囲」を参照してください。`--force`・`--force-with-lease`・`--all`・`--mirror`・`--delete` を含む任意の Git 引数は受け付けません。detached HEAD では `--branch` が必要です。

`--repo <name>` で `--branch` にそのリポジトリの `repos[].preview_branch`（例: `site/next`）を指定すると、公開用のブランチへの送信になります。送る元はローカルの統合ブランチの先端で、送り先は同じ remote の公開用のブランチです。リモートの公開用のブランチが統合ブランチの先端の祖先である fast-forward（まだ無ければ新規作成）だけを送り、巻き戻しや分岐は送りません。`--from <branch>` で送る元を明示できますが、統合ブランチ以外を指定すると止まります。`--from` は公開用のブランチへの送信でだけ使え、ほかの送信と `--repo` なしでは拒否します。`preview_branch` を宣言していないリポジトリ、宣言と違う名前、project のリポジトリ（`--repo` なし）では、公開用のブランチは範囲の外です。表示には送る元の行（`Source: <統合ブランチ> <commit>`）が加わり、`--expect` は送る元の先端と照合します。

送信前にブランチ・remote 名・commit の範囲・件数を表示します（`--repo` ではリポジトリ名も表示します）。送信先は指定 remote の push URL で、複数の push URL は拒否します。送信先の実際の先端を取得して fast-forward を検査し、追跡ブランチや upstream の設定には依存しません。送信先が新規なら、そのブランチからたどれる全 commit を件数として表示します。既存ブランチなら先端からの差分です。表示は実際の pack の転送件数ではありません。

`--dry-run` は同じ検査と表示だけを行い、push は起動しません（`push-range` と同じ結果です）。検査には remote への読み取りと先端の object の fetch を伴いますが、ローカルのブランチ・追跡 ref・`FETCH_HEAD` は更新しません。通常実行では、検査した commit ID を同名の ref 一つ（公開用のブランチへの送信では、その ref 一つ）へ送ります。remote の mirror・push refspec 設定に依存せず、タグの追随送信と submodule の push を無効にします。検査後に remote が競合する更新を受けた場合も、通常の Git の fast-forward 検査で止まります。

`--expect <sha>` は、送ってよいローカルの先端を固定する任意のオプションです。`push-range` か `--dry-run` の `Tip: <sha>` に出る完全な小文字の SHA（40 桁、SHA-256 リポジトリでは 64 桁）をそのまま渡します。短縮 SHA・ブランチ名・`HEAD` は受け付けません。ロック取得後に送信対象ブランチの先端と照合し、不一致なら push を起動せず終了コード 1 で止まり、指定値・現在の先端・両者の commit の対称差の件数（片方だけから到達できる commit 数）を表示します。指定 commit がローカルにない、または commit 以外の object なら、件数は算出不能と表示します。`--dry-run` と併用した場合も照合します。省略時は従来どおり実行時の先端を送ります。

承認後の実行では、範囲を表示したときと同じ project・repo・branch・remote に `--expect` を付けます。不一致で止まったら範囲を再表示し、承認を得直します。照合した SHA を push に渡すため、照合後にローカルのブランチが動いても後続 commit は送りません。

検査から Git と hook の終了まで、`specdojo git`・runner と同じ project の `exec-lifecycle` ロックを保持します。exec と trial の executor・reporter には起動時に `SPECDOJO_AGENT_ROLE` を渡し、この変数が存在する呼び出しは Git 起動前に拒否します。環境変数を消す操作や改変した CLI まで隔離する仕組みではないため、executor の権限設定でもこの入口を拒否する必要があります。hook・通信 helper などの設定されたプログラムは信頼する境界に含まれます。

CLI は人の承認を代行しません。オーケストレーターでは、[[specdojo:orchestrator-operation-guide|オーケストレーター運用ガイド]] のとおり入口だけを毎回の承認対象にし、`git push` の deny を維持します。既存設定と指示の更新が承認・反映されるまでは、従来の push 禁止を維持してください。

### 3.3. push-range（送る範囲の表示）

```bash
specdojo push-range --project prj-0001
specdojo push-range --project prj-0001 --repo core --branch site/next
```

`guarded-push` が送る範囲を表示するだけのコマンドです。`guarded-push --dry-run` と同じ処理を使うため、表示、送れないときのエラー、終了コード、ロックの待ち方は同じです。`--project`・`--repo`・`--branch`・`--from`・`--remote`・`--expect` を同じ意味で受け付けます。push に進むオプションは無く、`--force` などのほかの引数は拒否します。

`guarded-push` と名前を分けてあるのは、`guarded-push` を必ず聞く権限の設定のまま、範囲の表示だけを許可できるようにするためです。Claude Code は deny・ask・allow の順に照合し、`guarded-push` への ask は `--dry-run` にも当たります。許可するときは `push-range` だけを allow に足し、`guarded-push` の ask と `git push` の deny は変えません。

remote への読み取りと object の fetch を伴い、利用者の Git の認証を使います。executor・reporter の環境では、`guarded-push` と同じく拒否します。

### 3.4. GitHub の検査を待つ（wait-checks）

```bash
# 承認済みの SHA を送った後、検査の終わりまで待つ
specdojo guarded-push --project prj-0001 --repo core --expect "$approved_tip" --wait-checks
# 送信せず、同じ SHA の待機だけをやり直す
specdojo wait-checks --project prj-0001 --repo core --commit "$approved_tip"
```

`guarded-push --wait-checks` は、push が成功した場合だけ `Push succeeded: <sha>` を表示し、送信ロックを解放して GitHub の検査を待ちます。push が失敗した場合は待機を起動せず、Git の終了コードを返します。待機の失敗によって、成功済みの push を取り消したり再送したりしません。`--dry-run` との併用と、`--wait-checks` なしの `--checks-*` の指定は、送信の前に拒否します。

`wait-checks` は待機だけを行い、push・fetch・送信ロックの取得は行いません。`--project` と `--commit` は必須です。`--repo` と `--remote`（既定 `origin`）は送信時と同じ対象を指定します。`--commit` は完全な小文字の SHA（40 桁または 64 桁）で、`HEAD` やブランチ名は受け付けません。

両方とも、指定 remote の push URL（GitHub の HTTPS または SSH、単一 URL）から host とリポジトリを決めます。fetch URL や `gh` の既定のリポジトリには依存しません。GitHub CLI `gh` 2.46.0 以降と対象 host へのログインが必要です。認証は起動する側の環境で設定します。SpecDojo は `.env` を読みません。`gh api --hostname <host> --method GET` に `per_page=100` と `page` を指定して取得し、失敗ログは `gh run view --repo --attempt --job --log-failed` で読みます。未対応の引数は `gh_unsupported_argument` として更新を案内します。executor・reporter からの起動は拒否します。

対象 SHA の全 Actions run・check run・context ごとの最新 commit status を、ページをたどって取得します。同じ SHA に別ブランチで付いた検査も含み、別ブランチの成功で失敗を除外しません。指定 SHA 全体の失敗を見落とさないためです。失敗を見つけた時点で名前と結果を表示し、残りも待ちます。失敗した Actions run の完了後にジョブ・段の名前と失敗ログの末尾（最大 40 行・8000 文字）を表示します。ログを取得できないときは GitHub での確認を案内し、検査の失敗として扱い続けます。表示前に既知形式の認証情報・認証値の代入・Actions の `add-mask` で指定された値を伏せ字にし、子プロセスの stderr は表示しません。

全件が終わり、同じ一覧を連続 2 回取得したら結果一覧と終了コードを返します。`success`・`neutral`・`skipped` は成功扱いで、`cancelled`・`timed_out` などのほかの結論は失敗扱いです。ただし、同じ workflow ID・同じブランチの最新実行が、取り消された実行より大きい run number で `success` になっている場合は、古い `cancelled` と、その check suite に属する `cancelled` の check run を失敗から除外します。push と pull request のイベントが異なる場合もこの条件で判定します。対応する実行を確認できない取り消しや、`failure`（Runner の割り当て失敗を含む）は除外しません。将来の時刻に登録される検査までは予測できないため、遅い外部検査がある場合は待機だけを再実行してください。

| オプション                          | 内容                                   |
| ----------------------------------- | -------------------------------------- |
| `--checks-timeout <duration>`       | 待機全体の上限。既定 `30m`             |
| `--checks-start-timeout <duration>` | 最初の検査の登録を待つ上限。既定 `60s` |
| `--checks-interval <duration>`      | 取得の間隔。既定 `5s`                  |

時間は `<正の整数><s|m|h|d>` で書きます。単位を省くと秒です。上限は 1 日（86400 秒）です。各 `gh` 呼び出しにも 30 秒と全体の残り時間の短い方を上限にします。要求の失敗や 1 回の呼び出しの時間切れは、指定した取得間隔で再試行します。取得の周回が連続 3 回失敗したら終了コード 8 で止まり、一覧の取得を完了した周回があれば連続回数をリセットします。全体の時間切れが先なら終了コード 2 です。再試行後は完了した同じ一覧を改めて連続 2 回取得します。未認証・`gh` が無い・引数の誤り・応答形式の異常は再試行せず止まります。待機中に Ctrl+C で終了しても送信済みの commit は変わりません。

| 終了コード  | 検査の結果と次の行動                                                                                                                             |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0           | 検査が 1 つ以上あり、全件終了・成功                                                                                                              |
| 1、128 以上 | 待機を始める前の失敗。引数や設定の誤り、送信範囲の検査の拒否（1）か、push の失敗（Git の終了コード）。`Push succeeded:` が出ていなければ、未送信 |
| 2           | 待機全体の時間切れ。表示した SHA で `wait-checks` を再実行する                                                                                   |
| 3           | 登録待ちの上限まで検査が無く、有効な workflow も無い。CI を設定するか検査不要かを確認する                                                        |
| 4           | `gh_missing`。GitHub CLI を導入して待機を再実行する                                                                                              |
| 5           | `not_authenticated`。案内した host へ `gh auth login` して待機を再実行する                                                                       |
| 6           | `not_started`。有効な workflow があるが検査が未登録。起動条件・branch/path filter・Actions の権限を確認する                                      |
| 7           | 検査の失敗。表示した失敗を直す                                                                                                                   |
| 8           | 検査の結果を取得できない。通信・権限・応答形式の異常か、対応しない push URL。接続・リポジトリの権限・`gh` の版・push URL を確認する              |

最後に取得した一覧に失敗があるときは、残りの検査を待つ間に時間切れや取得の異常が起きても、7 で終わります。

### 3.5. executor・reporter の環境で通すコマンド

runner は exec と trial の executor・reporter を起動するときに `SPECDOJO_AGENT_ROLE` を渡します。この変数がある環境では、CLI は次の一覧にあるコマンドだけを通し、ほかのコマンドは処理を始める前に終了コード 1 で拒否します。拒否する文には、agent の環境であることと、commit・状態遷移・push は agent の終了後に runner が行うことを書きます。変数が無い人とオーケストレーターの操作は変わりません。

- `exec`: `validate`（`--commit` を除く）・`status`・`slots`・`refresh`・`queue status`・`records audit`・`worktree status`・`trial status`
- `register`: `build`・`history`・`log`・`show`・`branch-guard`・`branch-check`
- `catalog`: `validate`・`build`・`plan validate`・`plan prompt`・`plan scaffold`・`scaffold`
- `schedule`: `strategy generate`・`build`
- `index`: `build`・`kata-column`・`lookup`・`replace`・`history`・`stale-translations`・`broken-refs`
- `trace`: `specs`・`stale`・`touched`
- `test-docs`: `generate`（`--commit` を除く）・`collect`・`stamp`
- `grade`: `list`・`validate`・`result`・`prune`（`--yes` を除く）
- `kata`: `list`・`show`・`status`
- `routine`: `validate`・`list`・`status`
- `job`: `validate`・`list`・`checkpoint show`
- `orchestrator`: `brief`・`watch-status`
- `coordinator`: `collect`・`dashboard`
- そのほか: `build`・`yaml-pages build`・`dashboard build`・`where`・`doctor`・`config show`・`project list`・`notice list`・`agent launch`・`git`（読み取りだけ。「git」を参照）

通すのは、読み取りと検査、plan の共通規約が executor に流させる生成物の作り直し（`catalog build`・`register build`・`exec refresh`・`index build`）、計画の todo（`catalog-planning`・`strategy-planning`）の plan が流させる、カタログの `plan prompt`・`plan scaffold`・`scaffold` と schedule の `strategy generate`・`build`、runner が agent を起動する経路（`agent launch`）です。登録簿の起票と状態遷移、exec の実行と記帳、設定の書き出し、push などは、`--dry-run` を付けても拒否します。一覧に無いコマンドは拒否するため、新しいコマンドは一覧（`src/shared/agent-role.ts`）へ足すまで agent からは使えません。

これは誤った呼び出しを止める入口の制限で、認証ではありません。環境変数を消す操作、改変した CLI、`specdojo` を通さない Git までは隔離しないため、agent の権限設定と、runner による Git の状態と保護された設定の検査を併せて使います。

## 4. 関連ガイド

| 詳細                     | 参照先                                                                        |
| ------------------------ | ----------------------------------------------------------------------------- |
| オーケストレーター運用   | [[specdojo:orchestrator-operation-guide\|オーケストレーター運用ガイド]]       |
| 統括オーケストレーター   | [[specdojo:coordinator-orchestrator-guide\|統括オーケストレーター設計ガイド]] |
| 登録簿運用               | [登録簿運用ガイド](../guides/register-operation-guide.md)                     |
| exec運用（経路の選び方） | [exec運用ガイド](../guides/exec-operation-guide.md)                           |
