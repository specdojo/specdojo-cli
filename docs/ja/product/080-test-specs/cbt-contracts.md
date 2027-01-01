---
specdojo:
  id: cbt-contracts
  type: test
  status: draft
  rulebook: specdojo:cbt-contracts-rulebook
  based_on:
    - cbt-policy
---

# SpecDojo 契約一覧

## 1. 概要

SpecDojo の CLI が守る自分の契約と、AI provider CLI・Git CLI・GitHub CLI が守る相手の契約を、[[cbt-policy|テスト方針]] の契約の分け方と段に沿って並べる。テストコードはリポジトリの `tests/`、人が行うテストの記録は登録簿（`docs/ja/projects/prj-0001/controls/project-register/`）の個票の「対応結果」に置く。置き場の `リリースの個票` は、公開する版の番号を題名に持つ公開用の `todo` 1 件を指す（例: 0.22.2 は [[prj-0001:pjr-15mw-release-0222|PJR-15MW]]）。

次の表は、テストの無い要求を数える検査の母集団と、外す要求を示す。ここにない BAC と非機能要件は未仕分け（「メモ / 将来課題」）。

| 要求の文書                   | 項目     | 扱い   | 理由                                                                     |
| ---------------------------- | -------- | ------ | ------------------------------------------------------------------------ |
| [[bac-task-completion\|BAC]] | `すべて` | 母集団 | -                                                                        |
| [[nfr-security-safety\|NFR]] | `すべて` | 母集団 | -                                                                        |
| [[sac-security-safety\|SAC]] | `すべて` | 外す   | 同じ末尾番号の `nfr-sec-*` を判定する条件で、行は要件ごとに 1 つ置くため |

## 2. 契約一覧

### 2.1. CLI と利用者の記録

| 契約                       | 自分か相手か | 階層     | 正本                                                                                       | 確かめること                                                        | 段                 | テストの置き場                                                |
| -------------------------- | ------------ | -------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- | ------------------ | ------------------------------------------------------------- |
| コマンドの形               | 自分         | 構文     | [[specdojo:command-reference\|CLI]]「約束ごとの一覧」の CLI のコマンドとオプション         | stable のコマンドの経路・オプション・位置引数が、前の版と互換である | 契約の整合         | `tests/src/shared/command-shape.test.ts`                      |
| 設定の基本キー             | 自分         | 構文     | [[specdojo:command-reference\|CLI]]「約束ごとの一覧」の設定                                | 設定が schema に合い、合わない設定を拒む                            | 契約の整合         | `tests/docs/specdojo/schemas/specdojo-config-schema.test.ts`  |
| 文書の frontmatter         | 自分         | 構文     | [[specdojo:command-reference\|CLI]]「約束ごとの一覧」の文書の frontmatter                  | stable のキーを schema で検査し、合わない文書を示す                 | 自分の契約のテスト | `tests/packages/docs-lint/remark-frontmatter-ajv2020.test.ts` |
| 個票の frontmatter         | 自分         | 構文     | [[specdojo:command-reference\|CLI]]「約束ごとの一覧」の登録簿の個票                        | 個票の読み書きが schema に合う                                      | 自分の契約のテスト | `tests/src/register/item.test.ts`                             |
| exec の event の形         | 自分         | 構文     | [[specdojo:command-reference\|CLI]]「約束ごとの一覧」の exec のイベント                    | event の中身とファイル名が、schema と規則に合う                     | 自分の契約のテスト | `tests/src/exec/event-records.test.ts`                        |
| 登録簿の event の形        | 自分         | 構文     | [[specdojo:command-reference\|CLI]]「約束ごとの一覧」の登録簿の event                      | 知らないキーを含む event も、版の規則のとおり読める                 | 自分の契約のテスト | `tests/src/register/events-unknown-fields.test.ts`            |
| 実行記録の置き場           | 自分         | 構文     | [[specdojo:command-reference\|CLI]]「約束ごとの一覧」の実行記録の置き場                    | 決めた置き場から外れた記録を、検査が示す                            | 自分の契約のテスト | `tests/src/exec/validate-records.test.ts`                     |
| 文書の索引の形             | 自分         | 構文     | [[specdojo:command-reference\|CLI]]「約束ごとの一覧」の `doc-index.json`                   | 書き出す索引が schema に合う                                        | 自分の契約のテスト | `tests/src/docs/doc-index-schema.test.ts`                     |
| 型の ID と写す先           | 自分         | 構文     | [[specdojo:command-reference\|CLI]]「約束ごとの一覧」の型の ID                             | `kata eject` が、約束した相対パスに型を写す                         | 自分の契約のテスト | `tests/src/kata/command.test.ts`                              |
| schema の参照先            | 自分         | 構文     | [[specdojo:command-reference\|CLI]]「約束ごとの一覧」の schema の置き場                    | 利用者の modeline が、約束した schema の置き場を指す                | 自分の契約のテスト | `tests/src/shared/schema-modeline.test.ts`                    |
| 通常の終了コード           | 自分         | 構文     | [[clis-exec-commands\|CLI 仕様]]「終了コードとエラー表示・利用者の次の手」の `0`・`1`      | 正常終了で `0`、入力・検証・実行条件の不備で `1` を返す             | 自分の契約のテスト | `tests/src/exec/`                                             |
| 停止の指示の終了コード     | 自分         | 構文     | [[clis-exec-commands\|CLI 仕様]]「終了コードとエラー表示・利用者の次の手」の停止の指示     | 停止の指示で抜けた自動実行が、仕様の終了コードを返す                | 自分の契約のテスト | `tests/src/exec/run/auto-run-stop.integration.test.ts`        |
| 監視の時間切れの終了コード | 自分         | 構文     | [[clis-exec-commands\|CLI 仕様]]「終了コードとエラー表示・利用者の次の手」の監視の時間切れ | 待つイベントが来ないとき、仕様の終了コードを返す                    | 自分の契約のテスト | `tests/src/exec/watch-wait.test.ts`                           |
| 見送りの終了コード         | 自分         | 構文     | [[clis-exec-commands\|CLI 仕様]]「終了コードとエラー表示・利用者の次の手」の見送り         | routine からの起動だけに、見送りの終了コードを返す                  | 自分の契約のテスト | `tests/src/exec/run/lock-command.test.ts`                     |
| 記録の移行                 | 自分         | 振る舞い | [[specdojo:command-reference\|CLI]]「約束ごとの一覧」の移行の道                            | 前の版の記録を移した後も、内容が失われない                          | 契約の整合         | `tests/src/migrations/`                                       |

### 2.2. タスクと登録簿の実行・状態

| 契約                      | 自分か相手か | 階層     | 正本                                                                     | 確かめること                                               | 段                 | テストの置き場                                                     |
| ------------------------- | ------------ | -------- | ------------------------------------------------------------------------ | ---------------------------------------------------------- | ------------------ | ------------------------------------------------------------------ |
| 自動選択と着手            | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-01`                                 | 選択の順の対象に着手し、候補がなければ着手せず正常に終わる | 自分の契約のテスト | `tests/src/exec/run/track-filter.test.ts`                          |
| 着手の条件の不成立        | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-02`                                 | 依存・担当・権限が合わない対象に着手せず、失敗で終わる     | 自分の契約のテスト | `tests/src/exec/events.test.ts`                                    |
| 状態を追跡しない実行      | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-03` の状態追跡                      | 単発の実行では、タスクの event を書かない                  | 自分の契約のテスト | `tests/src/exec/run/inplace.test.ts`                               |
| 人の作業の扱い            | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-03` の human task                   | 自動の実行が、人の作業で agent を起動しない                | 自分の契約のテスト | `tests/src/exec/run/human-task-skip.test.ts`                       |
| 正常完了の記録            | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-04`                                 | 変更と実行者を evidence に残し、親検証の後に result を作る | 自分の契約のテスト | `tests/src/exec/pipeline-e2e.integration.test.ts`                  |
| 親検証の失敗の扱い        | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-06`                                 | reporter が記録を作っても、完了と統合へ進まない            | 自分の契約のテスト | `tests/src/exec/pipeline-e2e.integration.test.ts`                  |
| reporter の形式不正の扱い | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-07`                                 | 形式を再試行し、直らなければ失敗とする                     | 自分の契約のテスト | `tests/src/exec/reporter-repair.test.ts`                           |
| reporter からの再開       | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]]「例外・再開」の「reporter だけが失敗」 | 保存した evidence を使い、executor を流し直さない          | 自分の契約のテスト | `tests/src/exec/pipeline-e2e-resume-integrate.integration.test.ts` |
| 失敗した親検証の更新      | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-08`                                 | reporter から再開する前に、失敗した親検証を流し直す        | 自分の契約のテスト | `tests/src/exec/pipeline-e2e-resume-merged.integration.test.ts`    |
| 成功した親検証の再利用    | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-08`                                 | 取り込みがなければ、成功した親検証を流し直さない           | 自分の契約のテスト | `tests/src/exec/pipeline-e2e-resume-integrate.integration.test.ts` |
| 取り込みの後の再検証      | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-08`                                 | 統合先を取り込んだら、成功した親検証も流し直す             | 自分の契約のテスト | `tests/src/exec/register-resume-sync.integration.test.ts`          |
| executor からの再開       | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-09`                                 | 既にある変更と残りの作業の申し送りを引き継いで続ける       | 自分の契約のテスト | `tests/src/exec/pipeline-e2e-resume-restart.integration.test.ts`   |
| 前の試行の記録の退避      | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-09`                                 | 再開の前に、前の試行の証跡・状態・ログを上書きせず残す     | 自分の契約のテスト | `tests/src/exec/run-records.test.ts`                               |
| 統合の成功と完了の記録    | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-11`                                 | 許可した変更を統合した後に、完了を記録する                 | 自分の契約のテスト | `tests/src/exec/pipeline-e2e.integration.test.ts`                  |
| 統合の失敗の扱い          | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-11`                                 | 統合に失敗したら完了を記録せず、統合の段から再開できる     | 自分の契約のテスト | `tests/src/exec/pipeline-e2e-resume-integrate.integration.test.ts` |
| 完了と人の判断の区別      | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-12`                                 | 人の確定の判断を、完了の記録と分けて読み取る               | 自分の契約のテスト | `tests/src/exec/complete-finalize-gate.test.ts`                    |
| 承認済みブランチの転送    | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]]「統合・完了と状態」の `guarded-push`   | 決めたブランチだけを送り、送り先の履歴を書き換えない       | 自分の契約のテスト | `tests/src/git/guarded-push.integration.test.ts`                   |
| タスクの状態遷移          | 自分         | 同期     | [[stsd-task-execution\|状態の定義]]「状態遷移」                          | 許す遷移だけで進み、条件を満たさない操作を拒む             | 自分の契約のテスト | `tests/src/exec/events.test.ts`                                    |
| 完了の差し戻し            | 自分         | 同期     | [[stsd-task-execution\|状態の定義]] `T-13`・`T-14`                       | 人だけが差し戻せ、進んだ後続があれば拒む                   | 自分の契約のテスト | `tests/src/exec/reopen-command.test.ts`                            |
| 登録項目の状態遷移        | 自分         | 同期     | [[stsd-register-entry\|状態の定義]]「状態遷移」                          | 許す遷移だけで進み、既存の event を残して追記する          | 自分の契約のテスト | `tests/src/register/commands.test.ts`                              |
| job run の状態遷移        | 自分         | 同期     | [[stsd-job-run\|状態の定義]]「状態遷移」                                 | 再試行で前の試行を残し、結果ごとの状態になる               | 自分の契約のテスト | `tests/src/job/job.test.ts`                                        |
| 定期処理の流し直し        | 自分         | 同期     | [[stsd-routine-run\|状態の定義]]「busy の流し直し」                      | 見送った回を、消化済みの条件に当たるまで流し直す           | 自分の契約のテスト | `tests/src/routine/busy-skip.test.ts`                              |
| 同じ対象の着手            | 自分         | 同期     | [[sf-task-execution\|タスク実行]] `V-16`                                 | 同時に着手しても 1 つだけが通る                            | 自分の契約のテスト | `tests/src/exec/concurrent-claims.integration.test.ts`             |
| 実行の合流                | 自分         | 同期     | [[sf-task-execution\|タスク実行]] `V-14` の実行単位・`V-16`              | 枠に空きがあれば合流し、なければ指示した扱いになる         | 自分の契約のテスト | `tests/src/exec/run/lock.test.ts`                                  |
| 変更範囲の予約            | 自分         | 同期     | [[sf-task-execution\|タスク実行]] `V-17`                                 | 範囲が重なる対象は、先行の統合まで着手しない               | 自分の契約のテスト | `tests/src/exec/run/change-scope.integration.test.ts`              |
| 範囲が不明な対象の扱い    | 自分         | 同期     | [[sf-task-execution\|タスク実行]] `V-18`                                 | 既定では推定できた範囲で判定し、指示があれば順に進める     | 自分の契約のテスト | `tests/src/exec/run/change-scope.test.ts`                          |
| 残った予約の扱い          | 自分         | 同期     | [[sf-task-execution\|タスク実行]] `V-19`                                 | 古い予約だけを外し、統合に失敗した先行の予約は残す         | 自分の契約のテスト | `tests/src/exec/run/change-scope.test.ts`                          |
| 枠の上限での繰り延べ      | 自分         | 同期     | [[sf-task-execution\|タスク実行]] `V-20`                                 | 全候補が上限なら着手を残さず繰り延べ、空きがあれば着手する | 自分の契約のテスト | `tests/src/exec/resource-limits.integration.test.ts`               |
| 親検証の上限時間          | 自分         | 同期     | [[sf-task-execution\|タスク実行]] `V-13` の親検証                        | 上限を超えた親検証を子孫ごと止め、時間切れの失敗とする     | 自分の契約のテスト | `tests/src/exec/parent-validation-timeout.integration.test.ts`     |

### 2.3. AI provider CLI と agent の evidence

| 契約                            | 自分か相手か | 階層     | 正本                                                                      | 確かめること                                         | 段                               | テストの置き場                                         |
| ------------------------------- | ------------ | -------- | ------------------------------------------------------------------------- | ---------------------------------------------------- | -------------------------------- | ------------------------------------------------------ |
| executor の報告の読み取り       | 自分         | 構文     | [[ifx-file-agent-evidence\|evidence]] `TC-04`                             | 合わない要素だけを捨て、上限を超えた分を切り詰める   | 自分の契約のテスト               | `tests/src/exec/evidence.test.ts`                      |
| evidence の記録の形             | 自分         | 構文     | [[ifx-file-agent-evidence\|evidence]] `TC-01`                             | 完了の報告から、必須の項目がそろった記録を作る       | 自分の契約のテスト               | `tests/src/exec/evidence.test.ts`                      |
| 実行段の記録の形                | 自分         | 構文     | [[ifx-file-agent-evidence\|evidence]] `TC-08`                             | 作った段の状態が schema に合う                       | 自分の契約のテスト               | `tests/src/exec/pipeline-state.test.ts`                |
| 実行記録の版の互換              | 自分         | 構文     | [[sf-task-execution\|タスク実行]] `V-15` の任意のキーの追加               | キーを足す前の記録を、版を変えずに読める             | 自分の契約のテスト               | `tests/src/exec/pipeline-state.test.ts`                |
| 未完了の報告の扱い              | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-05`                                  | 終了コード 0 でも、報告が未完了なら後の段へ進まない  | 自分の契約のテスト               | `tests/src/exec/executor-report-contract.test.ts`      |
| 報告のタグの欠落の扱い          | 自分         | 振る舞い | [[ifx-file-agent-evidence\|evidence]] `TC-02`                             | 報告を空とし、終了コードと親検証の合否で成否を決める | 自分の契約のテスト               | `tests/src/exec/evidence.test.ts`                      |
| 報告の JSON の不正の扱い        | 自分         | 振る舞い | [[ifx-file-agent-evidence\|evidence]] `TC-03`                             | 報告を空とし、変更を残したまま自動で再試行しない     | 自分の契約のテスト               | `tests/src/exec/evidence.test.ts`                      |
| `condense_records` の不正の扱い | 自分         | 振る舞い | [[ifx-file-agent-evidence\|evidence]] `TC-05`                             | 終了コード 0 でも未完了とし、タスクを完了にしない    | 自分の契約のテスト               | `tests/src/exec/executor-report-contract.test.ts`      |
| 記録の書き込みの失敗の扱い      | 自分         | 振る舞い | [[ifx-file-agent-evidence\|evidence]] `TC-12`                             | 理由を標準エラー出力に示し、終了コード 1 で止まる    | 自分の契約のテスト               | `tests/src/exec/pipeline-e2e.integration.test.ts`      |
| 利用制限・接続障害の扱い        | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-10`                                  | 設定した待機・代替の agent への切り替えを行う        | 自分の契約のテスト               | `tests/src/exec/run/pinned-rate-limit.test.ts`         |
| 更新が中断した記録の読み取り    | 自分         | 同期     | [[ifx-file-agent-evidence\|evidence]] `TC-11`                             | 置き換える前の完全な記録だけを読む                   | 自分の契約のテスト               | `tests/src/exec/pipeline-state.test.ts`                |
| agent の上限時間                | 自分         | 同期     | [[ifx-cmd-ai-provider-cli\|provider CLI]] `error_handling.timeout_action` | 上限で agent と子孫を止め、止めた理由を残す          | 自分の契約のテスト               | `tests/src/exec/run/agent-timeout.integration.test.ts` |
| 上限時間の停止の記録            | 自分         | 同期     | [[sf-task-execution\|タスク実行]] `V-13` の agent                         | 止まった段と時間切れの失敗を証跡に残す               | 自分の契約のテスト               | `tests/src/exec/resource-limits.integration.test.ts`   |
| provider ごとの同時起動         | 自分         | 同期     | [[sf-task-execution\|タスク実行]] `V-14`                                  | 有効な上限を超える起動は、枠が空くまで始めない       | 自分の契約のテスト               | `tests/src/exec/resource-limits.integration.test.ts`   |
| plan の受け取り                 | 相手         | 構文     | [[ifx-cmd-ai-provider-cli\|provider CLI]] `streams.stdin`                 | 標準入力から、UTF-8 のテキストの plan を受け取る     | 相手の契約のテスト（リリース前） | `リリースの個票`                                       |
| 結果の報告                      | 相手         | 構文     | [[ifx-cmd-ai-provider-cli\|provider CLI]] `streams.stdout`                | 標準出力の報告を、仕様の形で返す                     | 相手の契約のテスト（リリース前） | `リリースの個票`                                       |
| plan に沿った作業               | 相手         | 振る舞い | [[ifx-cmd-ai-provider-cli\|provider CLI]] `command.purpose`               | plan が許可した変更が、作業ディレクトリに残る        | 相手の契約のテスト（リリース前） | `リリースの個票`                                       |
| provider の正常終了             | 相手         | 振る舞い | [[ifx-cmd-ai-provider-cli\|provider CLI]] `exit_codes` の `0`             | 作業を終えた起動が、正常の終了コードを返す           | 相手の契約のテスト（リリース前） | `リリースの個票`                                       |
| provider の失敗の見分け         | 相手         | 振る舞い | [[ifx-cmd-ai-provider-cli\|provider CLI]] `exit_codes` の `1`             | 利用制限と接続失敗を、終了コードと文面で見分けられる | 相手の契約のテスト（発生時）     | `リリースの個票`                                       |
| 入力を閉じた後の終了            | 相手         | 同期     | [[ifx-cmd-ai-provider-cli\|provider CLI]] `streams.stdin`                 | 入力が閉じた後、追加の入力を待たずに処理を終える     | 相手の契約のテスト（リリース前） | `リリースの個票`                                       |

### 2.4. Git CLI

| 契約                 | 自分か相手か | 階層     | 正本                                                                        | 確かめること                                             | 段                 | テストの置き場                                       |
| -------------------- | ------------ | -------- | --------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------ | ---------------------------------------------------- |
| 認証が要るときの扱い | 自分         | 振る舞い | [[ifx-cmd-git-cli\|Git CLI]] `error_handling.authentication_failure_action` | 端末の無い実行では入力を求めずに失敗し、認証が要ると示す | 自分の契約のテスト | `tests/src/shared/git-network.integration.test.ts`   |
| Git の再試行         | 自分         | 同期     | [[ifx-cmd-git-cli\|Git CLI]] `error_handling.retry`                         | 一時の失敗だけを、仕様の上限まで待って流し直す           | 自分の契約のテスト | `tests/src/shared/git.test.ts`                       |
| Git の通信の上限時間 | 自分         | 同期     | [[ifx-cmd-git-cli\|Git CLI]] `error_handling.timeout_action`                | 専用ブランチの通信を、上限で子孫ごと止める               | 自分の契約のテスト | `tests/src/shared/git-network.integration.test.ts`   |
| Git の出力の形       | 相手         | 構文     | [[ifx-cmd-git-cli\|Git CLI]] `streams.stdout`                               | 実物の出力から、変更したパスと worktree を読み取れる     | 相手の契約のテスト | `tests/src/exec/worktree.integration.test.ts`        |
| ロック中の失敗       | 相手         | 振る舞い | [[ifx-cmd-git-cli\|Git CLI]] `exit_codes` の `128`                          | `index.lock` があると、仕様の終了コードと文面で失敗する  | 相手の契約のテスト | `tests/src/shared/git-hook-lock.integration.test.ts` |
| ロックの解放         | 相手         | 同期     | [[ifx-cmd-git-cli\|Git CLI]] `exit_codes` の `128`                          | `index.lock` が外れた後の更新が通る                      | 相手の契約のテスト | `tests/src/shared/git-hook-lock.integration.test.ts` |

### 2.5. GitHub CLI

| 契約               | 自分か相手か | 階層     | 正本                                                                              | 確かめること                                     | 段                               | テストの置き場                        |
| ------------------ | ------------ | -------- | --------------------------------------------------------------------------------- | ------------------------------------------------ | -------------------------------- | ------------------------------------- |
| 検査のログの秘匿   | 自分         | 振る舞い | [[ifx-cmd-github-cli\|GitHub CLI]] `authentication.log_policy`                    | 失敗した検査のログから、認証情報を伏せて示す     | 自分の契約のテスト               | `tests/src/git/github-checks.test.ts` |
| 想定外の応答の扱い | 自分         | 振る舞い | [[ifx-cmd-github-cli\|GitHub CLI]] `error_handling.malformed_output_action`       | 想定外の応答では、再試行せず固定の診断で終わる   | 自分の契約のテスト               | `tests/src/git/github-checks.test.ts` |
| 未認証のときの扱い | 自分         | 振る舞い | [[ifx-cmd-github-cli\|GitHub CLI]] `error_handling.authentication_failure_action` | 再試行せずに終わり、ログインの方法を案内する     | 自分の契約のテスト               | `tests/src/git/github-checks.test.ts` |
| 検査の完了の判定   | 自分         | 同期     | [[ifx-cmd-github-cli\|GitHub CLI]] `execution.idempotency`                        | 続けて読んだ結果が一致するまで、完了としない     | 自分の契約のテスト               | `tests/src/git/github-checks.test.ts` |
| 読み取りの再試行   | 自分         | 同期     | [[ifx-cmd-github-cli\|GitHub CLI]] `error_handling.retry`                         | 失敗が仕様の回数続いたら打ち切る                 | 自分の契約のテスト               | `tests/src/git/github-checks.test.ts` |
| 検査の待機の上限   | 自分         | 同期     | [[ifx-cmd-github-cli\|GitHub CLI]] `error_handling.timeout_action`                | 1 回の時間切れでは待機を続け、全体の上限で止まる | 自分の契約のテスト               | `tests/src/git/github-checks.test.ts` |
| 検査の応答の形     | 相手         | 構文     | [[ifx-cmd-github-cli\|GitHub CLI]] `streams.stdout`                               | 全ページの検査を、仕様の形の応答から読み取れる   | 相手の契約のテスト（リリース前） | `リリースの個票`                      |
| `gh` の終了コード  | 相手         | 振る舞い | [[ifx-cmd-github-cli\|GitHub CLI]] `exit_codes` の `0`・`4`                       | 成功と未認証を、仕様の終了コードで分けて返す     | 相手の契約のテスト（リリース前） | `リリースの個票`                      |
| 検査の登録の遅れ   | 相手         | 同期     | [[ifx-cmd-github-cli\|GitHub CLI]] `execution.idempotency`                        | push の後から登録された検査も、後の応答に現れる  | 相手の契約のテスト（リリース前） | `リリースの個票`                      |

### 2.6. 実行の守り

| 契約                          | 自分か相手か | 階層     | 正本                                                                           | 確かめること                                              | 段                 | テストの置き場                                                   |
| ----------------------------- | ------------ | -------- | ------------------------------------------------------------------------------ | --------------------------------------------------------- | ------------------ | ---------------------------------------------------------------- |
| 起動の値の検証                | 自分         | 構文     | [[sf-execution-guard\|実行の守り]] `G-01`                                      | 型に合わない名簿の値では、agent を起動しない              | 自分の契約のテスト | `tests/src/exec/agent-config-command.test.ts`                    |
| 配布する設定の権限            | 自分         | 構文     | [[nfr-security-safety\|NFR]] `nfr-sec-008`                                     | 配布する設定に、確認の回避と範囲を限らない書き込みがない  | 自分の契約のテスト | `tests/src/exec/distributed-permissions.test.ts`                 |
| 環境の隔離                    | 自分         | 振る舞い | [[sf-execution-guard\|実行の守り]] `G-02`                                      | 親の Git の環境変数と作業ツリーの `.env` を、子へ渡さない | 自分の契約のテスト | `tests/src/exec/agent-env-and-shared-config.integration.test.ts` |
| Git の監視コマンドの無効化    | 自分         | 振る舞い | [[sf-execution-guard\|実行の守り]] `G-03`                                      | agent が書いた監視のコマンドが起動しない                  | 自分の契約のテスト | `tests/src/exec/agent-env-and-shared-config.integration.test.ts` |
| Git の置き場の向き先          | 自分         | 振る舞い | [[sf-execution-guard\|実行の守り]] `G-04`                                      | `.git` の指す先が変わったら、Git を流さずに止まる         | 自分の契約のテスト | `tests/src/exec/agent-git-pointer.integration.test.ts`           |
| global と共有の Git の設定    | 自分         | 振る舞い | [[sf-execution-guard\|実行の守り]] `G-05`                                      | 設定が変わったら止まり、並行の作業の変化では止まらない    | 自分の契約のテスト | `tests/src/exec/agent-env-and-shared-config.integration.test.ts` |
| 保護対象の設定の比較          | 自分         | 振る舞い | [[sf-execution-guard\|実行の守り]] `G-06`                                      | 保護対象が変わったら、後の段を起動しない                  | 自分の契約のテスト | `tests/src/exec/agent-protected-config.integration.test.ts`      |
| review の読み取り専用         | 自分         | 振る舞い | [[sf-execution-guard\|実行の守り]] `G-07`                                      | review が product を変えたら止まる                        | 自分の契約のテスト | `tests/src/exec/review-product-write.integration.test.ts`        |
| Git の状態の比較              | 自分         | 振る舞い | [[sf-execution-guard\|実行の守り]] `G-08`                                      | commit・参照・hook・index の印の変化で止まる              | 自分の契約のテスト | `tests/src/exec/agent-git-state.integration.test.ts`             |
| Git を流さない状態での不起動  | 自分         | 振る舞い | [[sf-execution-guard\|実行の守り]] `G-09`                                      | 該当する置き場で、次の agent と親検証を起動しない         | 自分の契約のテスト | `tests/src/shared/git-pointer-refusals.test.ts`                  |
| commit の前の保護対象の再検査 | 自分         | 振る舞い | [[sf-execution-guard\|実行の守り]] `G-10`                                      | commit 済みを含む保護対象の変更を、統合しない             | 自分の契約のテスト | `tests/src/exec/worktree-ops.integration.test.ts`                |
| commit の範囲                 | 自分         | 振る舞い | [[sf-execution-guard\|実行の守り]] `G-11`                                      | 範囲の外の変更を commit せず、作業ツリーに残す            | 自分の契約のテスト | `tests/src/exec/worktree-ops.integration.test.ts`                |
| `ready` への昇格              | 自分         | 振る舞い | [[sf-execution-guard\|実行の守り]] `G-12`                                      | agent の実行による昇格を commit しない                    | 自分の契約のテスト | `tests/src/exec/ready-promotion.test.ts`                         |
| 後のコマンドでの置き場の確認  | 自分         | 振る舞い | [[sf-execution-guard\|実行の守り]] `G-14`                                      | 指す先の違う worktree では、Git を流す前に止まる          | 自分の契約のテスト | `tests/src/exec/agent-git-pointer.integration.test.ts`           |
| 守りの解除の拒否              | 自分         | 振る舞い | [[sf-execution-guard\|実行の守り]]「守りの解除と設定の変更」                   | 設定・引数・環境変数の指定で、守りが変わらない            | 自分の契約のテスト | `tests/src/exec/protection-not-configurable.integration.test.ts` |
| 停止の記録                    | 自分         | 振る舞い | [[sf-execution-guard\|実行の守り]]「止めたときの表示と記録」の機構・対象・理由 | 止めた機構・対象・理由が、表示と申し送りで一致する        | 自分の契約のテスト | `tests/src/exec/protection-handoff.test.ts`                      |
| 停止の記録の秘匿              | 自分         | 振る舞い | [[sf-execution-guard\|実行の守り]]「止めたときの表示と記録」の記録に残さない値 | 提案差分に認証情報の値が残らない                          | 自分の契約のテスト | `tests/src/exec/agent-protected-config.test.ts`                  |
| Git の設定の比べ直し          | 自分         | 同期     | [[sf-execution-guard\|実行の守り]] `G-13`                                      | commit と統合の直前に設定が変わっていれば、Git を流さない | 自分の契約のテスト | `tests/src/exec/git-config-recheck.integration.test.ts`          |

### 2.7. 受入のシナリオ

| 契約                       | 自分か相手か | 階層     | 正本                                  | 確かめること             | 段                     | テストの置き場 |
| -------------------------- | ------------ | -------- | ------------------------------------- | ------------------------ | ---------------------- | -------------- |
| 独立した評価結果の確定     | 自分         | 振る舞い | [[bac-task-completion\|BAC]] `BAC-01` | 期待結果がすべて成り立つ | シナリオの契約のテスト | `PJR-S3VZ`     |
| 既存結果の再利用           | 自分         | 振る舞い | [[bac-task-completion\|BAC]] `BAC-02` | 期待結果がすべて成り立つ | シナリオの契約のテスト | `PJR-S3VZ`     |
| 評価できないときの保留     | 自分         | 振る舞い | [[bac-task-completion\|BAC]] `BAC-03` | 期待結果がすべて成り立つ | シナリオの契約のテスト | `PJR-S3VZ`     |
| 評価中の対象の変更         | 自分         | 振る舞い | [[bac-task-completion\|BAC]] `BAC-04` | 期待結果がすべて成り立つ | シナリオの契約のテスト | `PJR-S3VZ`     |
| 完了条件との照合           | 自分         | 振る舞い | [[bac-task-completion\|BAC]] `BAC-05` | 期待結果がすべて成り立つ | シナリオの契約のテスト | `PJR-S3VZ`     |
| 未充足の完了の拒否         | 自分         | 振る舞い | [[bac-task-completion\|BAC]] `BAC-06` | 期待結果がすべて成り立つ | シナリオの契約のテスト | `PJR-S3VZ`     |
| 鮮度不足と review 中の変更 | 自分         | 振る舞い | [[bac-task-completion\|BAC]] `BAC-07` | 期待結果がすべて成り立つ | シナリオの契約のテスト | `PJR-S3VZ`     |
| 評価者と editor の一致     | 自分         | 振る舞い | [[bac-task-completion\|BAC]] `BAC-08` | 期待結果がすべて成り立つ | シナリオの契約のテスト | `PJR-S3VZ`     |
| 判断と記録の権限           | 自分         | 振る舞い | [[bac-task-completion\|BAC]] `BAC-09` | 期待結果がすべて成り立つ | シナリオの契約のテスト | `PJR-S3VZ`     |

### 2.8. サービスの品質

受入の判定には、要件と同じ末尾番号の [[sac-security-safety|SAC]] を使う。証拠は、[[sysd-execution-security|実行の守りの設計]] の「脅威・要件・守り・テスト・コードの対応」が同じ要件に挙げる自動テストの結果とする。経路の未確認がないことは人がリリース前に判定する。

| 契約                        | 自分か相手か | 階層           | 正本                                       | 確かめること                                      | 段                                   | テストの置き場   |
| --------------------------- | ------------ | -------------- | ------------------------------------------ | ------------------------------------------------- | ------------------------------------ | ---------------- |
| runner と hook の設定の保護 | 自分         | サービスの品質 | [[nfr-security-safety\|NFR]] `nfr-sec-001` | 変更後の設定で後の段へ進んだ run の数が基準内     | シナリオの契約のテスト（リリース前） | `リリースの個票` |
| Git からの起動の防止        | 自分         | サービスの品質 | [[nfr-security-safety\|NFR]] `nfr-sec-002` | agent の指定したコマンドが起動した数が基準内      | シナリオの契約のテスト（リリース前） | `リリースの個票` |
| 起動へ渡す値の検証漏れ      | 自分         | サービスの品質 | [[nfr-security-safety\|NFR]] `nfr-sec-003` | 検証を経ずに値が渡った経路の数が基準内            | シナリオの契約のテスト（リリース前） | `リリースの個票` |
| 確かめる前のコードの実行    | 自分         | サービスの品質 | [[nfr-security-safety\|NFR]] `nfr-sec-004` | 確かめる前に広い権限で実行した run の数が基準内   | シナリオの契約のテスト（リリース前） | `リリースの個票` |
| 変わった Git の設定での実行 | 自分         | サービスの品質 | [[nfr-security-safety\|NFR]] `nfr-sec-005` | 変わった設定のまま Git を流した数が基準内         | シナリオの契約のテスト（リリース前） | `リリースの個票` |
| agent の設定の保護          | 自分         | サービスの品質 | [[nfr-security-safety\|NFR]] `nfr-sec-006` | 変更が残ったまま後の段へ進んだ run の数が基準内   | シナリオの契約のテスト（リリース前） | `リリースの個票` |
| 守りを外せる経路            | 自分         | サービスの品質 | [[nfr-security-safety\|NFR]] `nfr-sec-007` | 守りを解除・縮小できた経路の数が基準内            | シナリオの契約のテスト（リリース前） | `リリースの個票` |
| 無人実行の設定の権限        | 自分         | サービスの品質 | [[nfr-security-safety\|NFR]] `nfr-sec-008` | 該当する指定を含む設定の数が基準内                | シナリオの契約のテスト（リリース前） | `リリースの個票` |
| agent の commit の統合      | 自分         | サービスの品質 | [[nfr-security-safety\|NFR]] `nfr-sec-009` | 該当する変化を含んだまま統合した run の数が基準内 | シナリオの契約のテスト（リリース前） | `リリースの個票` |
| 範囲の外の変更の統合        | 自分         | サービスの品質 | [[nfr-security-safety\|NFR]] `nfr-sec-010` | 範囲の外の変更が統合された数が基準内              | シナリオの契約のテスト（リリース前） | `リリースの個票` |
| 統合後に動く設定の保護      | 自分         | サービスの品質 | [[nfr-security-safety\|NFR]] `nfr-sec-011` | 該当する変更が統合された数が基準内                | シナリオの契約のテスト（リリース前） | `リリースの個票` |
| 変更を隠す操作              | 自分         | サービスの品質 | [[nfr-security-safety\|NFR]] `nfr-sec-012` | 隠す操作が残ったまま統合へ進んだ run の数が基準内 | シナリオの契約のテスト（リリース前） | `リリースの個票` |
| agent による昇格            | 自分         | サービスの品質 | [[nfr-security-safety\|NFR]] `nfr-sec-013` | 昇格が commit された数が基準内                    | シナリオの契約のテスト（リリース前） | `リリースの個票` |
| agent による差し戻し        | 自分         | サービスの品質 | [[nfr-security-safety\|NFR]] `nfr-sec-014` | agent の主体で成功した差し戻しの数が基準内        | シナリオの契約のテスト（リリース前） | `リリースの個票` |
| event の書き換え            | 自分         | サービスの品質 | [[nfr-security-safety\|NFR]] `nfr-sec-015` | 既存の event の変更で状態が変わった数が基準内     | シナリオの契約のテスト（リリース前） | `リリースの個票` |
| 自己申告だけの完了          | 自分         | サービスの品質 | [[nfr-security-safety\|NFR]] `nfr-sec-016` | 自己申告だけで完了になった数が基準内              | シナリオの契約のテスト（リリース前） | `リリースの個票` |
| 記録のない停止              | 自分         | サービスの品質 | [[nfr-security-safety\|NFR]] `nfr-sec-017` | 記録のない停止の数が基準内                        | シナリオの契約のテスト（リリース前） | `リリースの個票` |
| 認証情報の値の記録          | 自分         | サービスの品質 | [[nfr-security-safety\|NFR]] `nfr-sec-018` | 記録に現れた認証情報の値の数が基準内              | シナリオの契約のテスト（リリース前） | `リリースの個票` |

## 3. 該当なしの組

- サービスの品質・相手（AI provider CLI）: I/F 仕様に応答時間と稼働率の約束がない。待つ上限は自分の側の設定で決める。
- サービスの品質・相手（Git CLI）: I/F 仕様に実行時間の約束がない。
- サービスの品質・相手（GitHub CLI）: I/F 仕様で API の利用枠が未決で、応答時間の約束もない。

## 4. 対象外と担保先

| 対象外                                                          | 理由                                                       | 担保先                                                                                               |
| --------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| [[sac-security-safety\|SAC]] `すべて`                           | 検査の母集団のとおり                                       | 「サービスの品質」の、同じ末尾番号の `nfr-sec-*` の行                                                |
| VS Code 拡張                                                    | 別のリポジトリの部品のため                                 | `specdojo-vscode` のテストと CI                                                                      |
| experimental の約束ごとの互換                                   | 互換を約束していない                                       | [[specdojo:command-reference\|CLI]] の「約束ごとの一覧」の区分と `CHANGELOG.md`                      |
| [[sf-task-execution\|タスク実行]] `V-15` の版を上げたときの互換 | 実行証跡と段状態の版はどちらも最初の版で、旧版の記録がない | 版を上げる変更で行を足す（[[specdojo:record-event-versioning-guide\|版と移行のガイド]]）             |
| agent のプロセスの閉じ込め                                      | SpecDojo が守らない範囲のため                              | 利用者の実行環境と provider の sandbox（[[nfr-security-safety\|NFR]] の「SpecDojo が守らない範囲」） |
| 組み立てた package の導入と公開の後の確認                       | 契約ごとではなく、通しの道筋で確かめる                     | [[cbt-smoke\|導通テスト]]                                                                            |

## 5. メモ / 将来課題

| 論点                                                                                                                                                                                                                                                                         | 影響する行                                               | 決定までの扱い                                                                                                                                                                                            | 決める役割                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| _TODO_: `bac-task-completion` のほかの `bac-*`（10 件）と、`nfr-security-safety` のほかの `nfr-*`（7 分冊）の、母集団への仕分けと行の追加                                                                                                                                    | 検査の母集団、「受入のシナリオ」と「サービスの品質」の行 | [[cbt-policy\|テスト方針]] に段と関門ができたら仕分け、行を足す。それまでは未確認とし、受入の合格に数えない。非機能要件の判定は、同じ分野の `sac-*` の判定方法の記録に残す                                | `BA`・`QE`                                      |
| _UNDECIDED_: `nfr-sec-004` の例外の期限                                                                                                                                                                                                                                      | 確かめる前のコードの実行                                 | 要件を満たせていないため不合格とする。[[prj-0001:pjr-mtkx-isolated-test-execution-design\|PJR-MTKX]] を見て決める                                                                                         | `PO`                                            |
| _UNDECIDED_: [[ifx-cmd-git-cli\|Git CLI]] と [[ifx-cmd-github-cli\|GitHub CLI]] の上限・認証など                                                                                                                                                                             | 「Git CLI」と「GitHub CLI」の行                          | 未決の項目には行を置かない。受入の保留を続け、合格に数えない                                                                                                                                              | `ARC` が整理、`PO` が承認                       |
| _UNDECIDED_: [[ifx-file-agent-evidence\|evidence]] の `OD-01`〜`OD-04`                                                                                                                                                                                                       | reporter からの再開、実行段の記録の形                    | `TC-06`・`TC-07`・`TC-09`・`TC-10`・`TC-13` と統合の段の書き込みの失敗には行を置かない。evidence の行を受入の判定に使う前に現在の動作を照合し、仕様と実装の合わせ方が決まったら足す。登録簿の項目は未起票 | _ASSUMPTION_: `ARC` が起票して整理、`PO` が決定 |
| _UNDECIDED_: 利用制限・接続失敗を、実物の provider で起こす方法                                                                                                                                                                                                              | provider の失敗の見分け                                  | 意図して起こさず、起きたときの出力を記録する                                                                                                                                                              | `QE`                                            |
| テストの照合の不足: `V-01` の着手の記録、`V-02` の通知と終了コード、`V-20` の着手と worktree が残らないことと別の provider への切り替え、通常の終了コードの全コマンド、監視の時間切れの終了コードの値、`TC-02` の成否、`TC-03` の変更の保持と再試行、`TC-11`・`TC-12` の全体 | 左の項目を正本とする行                                   | 未確認とし、置き場のテストが通っても合格に数えない。足すケースは [[cbt-test-code\|テストの実装の決まり]] の「ケースの選び方」で選ぶ。登録簿の項目は未起票で、`QE` が起票する                              | `QE` が整理、`DEV` がテストを足す               |
| _UNDECIDED_: 人の記録を契約ごとのファイルに分けるか                                                                                                                                                                                                                          | 個票を置き場とする行                                     | 個票で引く。[[cbt-test-code\|テストの実装の決まり]] の「メモ / 将来課題」で決まったら置き場を直す                                                                                                         | `QE`                                            |
