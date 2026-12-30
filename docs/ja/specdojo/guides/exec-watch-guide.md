---
specdojo:
  id: specdojo:exec-watch-guide
  type: guide
  status: draft
---

# 実行の見張りガイド

Exec Watch Guide

止まった実行を定期に見つけ、理由を分けて記録・報告する見張り（`orchestrator watch-scan`）の使い方を説明します。決まった手当ての自動化、手で進めている作業との共存、判断が要る止まりの診断案も扱います。

**対象読者**

- schedule・登録簿・列（queue）の実行を無人で流し、止まったものに対処する運用者、オーケストレーターを使う人

**この文書で分かること**

- 見張りの起動、止まったと見なす状態、理由の種類、記録と朝報告の読み方
- 自動で打つ手当ての範囲、見張りの停止と再開、診断案の扱い

**次に読む文書**

- 手当てと診断の設定は [[specdojo:exec-config-guide|exec設定ガイド]] を参照してください。
- 見張りを定期に起動する routine の運用は [[specdojo:routine-operation-guide|routine運用ガイド]] を参照してください。
- 止まった実行を手で再開する手順は [[specdojo:exec-operation-guide|exec運用ガイド]] を参照してください。

## 1. 止まった実行を見張る

routine から `specdojo orchestrator watch-scan` を定期に起動し、止まったものを見つけて理由の種類に分けます。routine の定義は配布物に含まれないため、`routines_path` の配下に次のように作ります。

```yaml
id: rtn-exec-watch-scan
interval: 30m
policy:
  lease: false
action:
  kind: specdojo
  args: [orchestrator, watch-scan]
```

作った後は `specdojo routine validate --project <project-id>` で確かめます。書式は [[specdojo:routine-operation-guide|routine運用ガイド]] の「routineの定義」を参照してください。

見張りは記録と報告を書き、exec-defaults の `watch` で選んだ種類にだけ手当てを打ちます（「止まった実行に手当てを打つ」）。選ばなければ claim・再開・release はせず、どの場合も commit はしません。cron と routine だけで動き、オーケストレーターの agent の種類に頼りません。exec の実行ロックを取らない `action.kind: specdojo` のため、夜間の run の間も止まらずに見ます。見る間隔は routine の `interval` で変えます。

見る対象は次のとおりです。`--stale-after`（既定 `2h`）は、実行ロックがないときに実行中の状態を中断と見なすまでの時間です。

| 対象              | 止まったと見なす状態                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------ |
| schedule のタスク | `blocked`（利用制限による延期は `deferred` と表示）、実行ロックがなく更新が `--stale-after` より古い `doing` |
| register 項目     | `waiting`・`review`、実行ロックがなく最後の event が `--stale-after` より古い `in-progress`                  |
| 列（queue）       | `stopped`、列のロックがなく更新が `--stale-after` より古い `running`                                         |

理由は、event の limit の meta、状態に入った記録の文言（block event の `msg`、register event の `reason`、列の止まった段）、run のログの順に見て分けます。run のログは、親の検証の失敗した最後の試行と `integrate.log` だけを読みます。ログは実行した環境の手元にだけあるため、別の環境で実行した run は記録の文言だけで分けます。`executor.log` は plan や成果物の本文を含み、文言で誤って分けるため読みません。使用量の上限と負荷の文言（`overloaded` など）は、テストの名前で誤って分けないよう記録の文言だけに当てます。判断が要る失敗と時間切れが別のログに出ていれば、流し直しで直らない判断が要る方を採ります。

| 理由の種類（`category`） | 詳細（`detail`）の例                                                                                                         | 分ける元の文言の例                                                                     |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `usage_limit`            | `quota_exhausted`・`rate_limit`・`session_limit`                                                                             | meta の `limit_kind`、`rate limit reached`                                             |
| `load_timeout`           | `load_timeout`・`git_index_lock`・`overloaded`                                                                               | `timed out: yes`、`Test timed out in 5000ms`、`index.lock`                             |
| `needs_target_sync`      | `target_ahead`                                                                                                               | hook の `unknown option '--reserve'`（統合先の新しい commit が要る）                   |
| `needs_decision`         | `kata_rule`・`protected_config`・`out_of_commit_scope`・`git_state`・`merge_conflict`・`manual_block`・`review_pending` など | `sidebar kata menus`、`agent-config-write`、`commit-scope: skipped non-target changes` |
| `interrupted`            | `stale_doing`・`stale_in-progress`・`stale_running`                                                                          | 実行ロックがなく更新が古い                                                             |
| `unknown`                | `unknown`                                                                                                                    | どの規則にも当たらない                                                                 |

見つけたことは `execution/watch/events/<UTC>-<乱数>[-<連番>].json` に 1 件 1 ファイルの JSON で足していきます（旧形式の `execution/watch/watch-events.jsonl` の行も、その前の記録として読みます）。同じ止まりは、対象の種類・ID・状態・状態に入った時刻を合わせた `key` で見分け、開いている間は足し直しません。止まりが見えなくなった回に `cleared` の行を 1 行足します。新しい event で同じ対象がまた止まれば、別の `key` として足します。

| 項目          | 内容                                                                                                                                                                                                                          |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `v`           | 記録の版。`1`                                                                                                                                                                                                                 |
| `ts`          | 行を足した時刻（UTC）                                                                                                                                                                                                         |
| `event`       | `stalled`（止まりを見つけた）・`cleared`（止まりが見えなくなった）・`remedy`・`remedy_stopped`（「止まった実行に手当てを打つ」）・`paused`・`resumed`（見張りの停止と再開。「立ち上げたままのオーケストレーターと共存する」） |
| `key`         | 同じ止まりを見分ける鍵                                                                                                                                                                                                        |
| `target`      | 対象の種類（`schedule-task`・`register-item`・`queue`）と ID                                                                                                                                                                  |
| `state`       | `stalled` は止まって見える状態、`cleared` は解けた後の状態（`done` など。対象が見つからなければ `gone`）                                                                                                                      |
| `since`       | その状態に入った記録の時刻（`stalled` のみ）                                                                                                                                                                                  |
| `category`    | 理由の種類（`stalled` のみ）                                                                                                                                                                                                  |
| `detail`      | 理由の詳細（`stalled` のみ）                                                                                                                                                                                                  |
| `basis`       | 分けた根拠。記録のパス（`source`）と当たった行（`excerpt`）                                                                                                                                                                   |
| `next_action` | 次にすべきこと（`stalled` のみ）                                                                                                                                                                                              |
| `by`          | 書いた主体。`watch-scan`、停止と再開は止めた・再開した主体                                                                                                                                                                    |
| `reason`      | 停止と再開の理由（`paused`・`resumed` で指定したときのみ）                                                                                                                                                                    |

朝報告は、夜間実行の朝報告と同じ `execution/reports/` の下の `watch-scan/watch-scan-<その日の始まりの UTC>.md`（例: 時間帯が `Asia/Tokyo` の 2026-12-06 は `watch-scan-20261205T150000Z.md`）に、登録簿の日付と同じ時間帯の 1 日 1 文書として毎回書き直します。「1. 集計」に種類ごとの件数、「2. 止まっているもの」に種類ごとの対象・状態・理由・根拠・次にすべきこと・最初に見つけた時刻、「3. 見張りの対象外」に触らなかった対象と理由、「4. 手当て」にこの日に打った手当て・止めた手当て・上限の解除を待っているもの、「5. この日に解けたもの」、「6. 読めなかった記録」を載せます。朝は判断が要るものと手当てを止めたものから読み、次にすべきことに従って再開・手直しの起票・close を決めます。見張りの記録と朝報告は clone ごとの手元の状態なので、Git に入れず、`routine publish` でも公開しません（[[specdojo:routine-operation-guide|routine運用ガイド]] の「lease と記録の公開」）。

## 2. 止まった実行に手当てを打つ

exec-defaults の `watch.remedies` で手当てを選んだ種類だけ、見張りが既存の再開のコマンドを固定の引数で起動します。設定のキーの書き方は [[specdojo:exec-config-guide|exec設定ガイド]] の「見張りの手当て」を参照してください。判断が要るもの（`needs_decision`）・中断・分けられなかったもの・列には手を打ちません。

| 種類                | 設定                 | schedule のタスク                                                                                                      | register 項目（`waiting`）                                                     |
| ------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `usage_limit`       | `wait`               | 解除の時刻を過ぎたら `exec resume --task <id> --due`（自動再開の印がない pipeline の段は `--due` なし）                | 解除の時刻を過ぎたら `exec run --register <id> --worktree --resume`            |
| `usage_limit`       | `fallback`、長い上限 | `exec resume --task <id> --executor-by … --reporter-by …`。claim を代わりの agent へ移す                               | `exec run --register <id> --worktree --resume --executor-by … --reporter-by …` |
| `load_timeout`      | `rerun`              | `exec resume --task <id>`。止まった段から再開し、失敗した親の検証を流し直す                                            | `exec run --register <id> --worktree --resume`                                 |
| `needs_target_sync` | `sync`               | 統合の段は `exec resume --task <id>`、ほかの段は `--resume-from executor` を足す。どちらも統合先を取り込んでから続ける | `exec run --register <id> --worktree --resume`（再開の前に取り込む）           |

どのコマンドにも `--project` と `--if-busy skip` を付けます。解除の時刻は、schedule のタスクは block の meta の `limit_resume_at`、register 項目は理由の `resume_at=` を使い、読めなければ止まった時刻から `unknown_resume_wait` 後とします。`wait` で解除の時刻が `switch_after` より先にあり、代わりの agent を書いていれば、待たずに代わりの agent で流し直します。agent を替えられるのは、止まった pipeline の段を持つ schedule のタスクと register 項目だけです。統合先とぶつかった場合は再開のコマンドが止めて block または `waiting` に戻し、次の見張りが判断が要るもの（`merge_conflict`）として報告します。

手当ては実行ロックを取る再開のコマンドなので、別の run が実行ロックを持っている間は何も起動せず、次の回に回します。1 回の見張りで起動するのは、止まった時刻の古いものから 1 件だけです。コマンドは見張りから切り離して起動し、出力を `execution/watch/remedies/<時刻>-<ID>.log` に書きます。見張りは終わりを待ちません。同じ対象に `attempt_window` の間に `max_attempts` 回打っても止まったままなら手当てを止め、`remedy_stopped` の行を 1 度だけ足して朝報告に載せます。worktree と branch は消しません。

手当てを打つ前に、見張りの記録へ `remedy` の行を足します。schedule のタスクには、`watch-scan` を actor にした `note` の event も残すため、`exec status` でも分かります。`note` には meta を持たせず、再開に要る limit や pipeline の印を残します。

| 項目       | 内容                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------ |
| `action`   | `resume_due`・`resume`・`switch_agent`・`rerun_checks`・`sync_target`（`remedy` のみ）     |
| `summary`  | 手当ての説明（`remedy` のみ）                                                              |
| `argv`     | 起動した `specdojo` の引数（`remedy` のみ）                                                |
| `attempt`  | この対象に `attempt_window` の間に打った何回目か。`max_attempts` と並べる（`remedy` のみ） |
| `log`      | コマンドの出力のパス（`remedy` のみ）                                                      |
| `attempts` | 止めるまでに打った回数（`remedy_stopped` のみ）                                            |
| `reason`   | 止めた理由（`remedy_stopped` のみ）                                                        |

`key`・`target`・`category`・`by` は `stalled` の行と同じです。`--no-remedy` を付けると、設定があっても記録と報告だけを行います。`--dry-run` は起動する手当てを表示し、何も起動しません。

## 3. 立ち上げたままのオーケストレーターと共存する

オーケストレーターや人が手で始めた run・再開・直しの途中にある対象には、見張りも手当ても触りません。見張りは次のどれかに当たる対象を「見張りの対象外」とし、記録に足さず、開いている止まりも解かず、`watch.remedies` で選んだ種類でも手当てを打ちません。朝報告の「見張りの対象外」に理由を載せ、手を離した後の回で改めて記録し、手当ての候補にします。

| 見分け方                       | 当たる対象                                                                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 見張りの対象外の印             | `orchestrator watch-pause --id <ID>` で印を付けた対象                                                                                      |
| 人かオーケストレーターの claim | 名簿の `type: human` の人か `specdojo-orchestrator` が claim した schedule のタスク、それらが最後に動かした `in-progress` の register 項目 |
| 動いているプロセス             | 引数で対象の ID を名指しするプロセス（`exec resume --register <ID>` など）と、対象の worktree（`<project>-<ID>`）の中で動いているプロセス  |
| 実行ロック                     | 実行ロックが生きている間の `doing`・`in-progress`（中断と見なさない）                                                                      |

`review`・`waiting` の register 項目は、人が最後に動かしていても判断を待つ止まりとして記録します。見張り自身と `exec watch` のプロセスは、対象を名指ししていても数えません。手当てとして起動した再開のコマンドも対象を名指しするため、動いている間は同じ対象に次の手当てを重ねません。

見張りは `orchestrator watch-pause` でいつでも止め、`orchestrator watch-resume` で再開できます。`--id` を付けなければ全体、付ければ対象ごとです。全体を止めている間、見張りは記録も朝報告も手当ても行わずに終わります。止めた・再開したことは見張りの記録へ `paused`・`resumed` の行で残すため、記録を読めば誰がいつ止めたかが分かります。

別の run が実行ロックを持っている間、手当ては何もせず次の回に回します。見張り自身は読み取りと記録だけのため、既定（`--if-busy scan`）ではロックがあっても見ます。ロックの間は見張りも止めたい場合は `--if-busy skip` を付けます。routine からの起動では busy の回を routine が次の回に流し直します（[[specdojo:routine-operation-guide|routine運用ガイド]]）。

立ち上げたままのオーケストレーターは、`exec watch` で見張りのイベントを待てます。`exec watch` は見張りの記録を読むだけの CLI のため、オーケストレーターの agent の種類に頼らず、なくても見張りと手当ては動きます。

- 後ろで流して通知で起きる: agent の後ろの処理として `exec watch --event stalled,cleared,remedy_stopped --timeout 8h` を流し、終わりの通知で会話を再開して出力を読みます。終了コード 124 は上限まで何も起きなかったことを表します。
- 前で流して待つ: 区切りまで待つときは `exec watch --target <ID> --event stalled,cleared --state waiting,done --timeout 2h` を前で流し、終わったら出力に従って次の手を決めます。
- 手で直すときは、先に `orchestrator watch-pause --id <ID>` で印を付け、直し終えたら `orchestrator watch-resume --id <ID>` で外します。

## 4. 判断が要る止まりの診断案

`watch.diagnosis.by` を設定すると、見張りの対象外を除いた `needs_decision` のうち、止まった時刻が古いものから 1 回の見張りにつき 1 件を診断します。設定・上限・権限の準備は [[specdojo:exec-config-guide|exec設定ガイド]] の「判断が要る止まりの診断」に従います。cron と既存の routine から動き、MCP や立ち上げたままのオーケストレーターを必要としません。別の run が実行ロックを持つ間も、`--if-busy scan` では読み取り専用の診断を行えます。

playbook（`where playbook` の出力先）と、止まった理由・根拠・次にすべきことを標準入力で渡します。agent は診断・根拠・次の手の案・人が決める点を標準出力に返し、見張りが朝報告の「7. agent の診断案」へ引用として転記します。claim・再開・release・commit・設定変更・登録簿への記帳は行いません。報告の再描画では既存の診断節を保持し、agent の起動前にも保存済みの案と今回の「診断中」を書きます。報告は一時ファイルから置き換えるため、書き込み途中で中断しても直前の報告が残ります。

診断の記録は、止まりごとに `execution/watch/diagnoses/<止まりの鍵の SHA-256>.json` へ残ります。記録の状態ごとの扱いは次のとおりです。

| 状態                | 次に起きること                                                                                                      | 人がすること                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `running`           | 診断中です。ほかの見張りは待たずに保存済みの記録を報告します。途中で切れていれば次の見張りが `interrupted` にします | 待ちます                                   |
| `proposed`          | 案を朝報告に載せます。同じ止まりには再依頼しません                                                                  | 案を読んで次の手を決めます                 |
| `failed`・`timeout` | 同じ止まりには再依頼しません                                                                                        | 止まりの根拠を自分で読み、次の手を決めます |
| `interrupted`       | 初回だけ 1 回再診断し、`<止まりの鍵の SHA-256>.retry.json` に記録します                                             | 再診断も中断したら、記録を確認して決めます |

初回と再診断は、それぞれ起動した晩の上限に数え、上限に達していれば次の晩まで待ちます。記録を消すと重複防止と回数の根拠が失われるため、運用中は保持してください。

当晩に試みた診断と、現在も止まっている対象の過去の案は、朝報告を書き直しても引き継ぎます。回数の上限・設定不備・playbook 不在は報告と標準エラーへ残し、診断だけを見送ります。`--no-diagnosis` は設定があっても起動を止めますが、中断した記録の状態と報告は更新します。`--dry-run` と全体の見張り停止では記録も起動も行いません。`--no-remedy` は決まった手当てだけを止めるため、診断も止める場合は両方を付けます。
