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

SpecDojo の CLI が守る自分の契約と、AI provider CLI・Git CLI・GitHub CLI が守る相手の契約を、[[cbt-policy|SpecDojo テスト方針]] の契約の分け方と段に沿って並べる。テストコードはリポジトリの `tests/`、人が行うテストの記録は `records/manual-tests/` に置く。`records/manual-tests/` は仮の置き場で、決まるまでの記録先は「メモ / 将来課題」に示す。

次の表は、テストの無い要求を数える検査の母集団と、外す要求を示す。

| 要求の文書                                  | 項目     | 扱い   | 理由                                                                     |
| ------------------------------------------- | -------- | ------ | ------------------------------------------------------------------------ |
| [[bac-task-completion\|BAC]]                | `すべて` | 母集団 | -                                                                        |
| [[nfr-security-safety\|機密性・安全性要件]] | `すべて` | 母集団 | -                                                                        |
| [[sac-security-safety\|SAC]]                | `すべて` | 外す   | 同じ末尾番号の `nfr-sec-*` を判定する条件で、行は要件ごとに 1 つ置くため |

## 2. 契約一覧

次の各節は、接点ごとの契約と、それを確かめる段・置き場を示す。

### 2.1. CLI と利用者の記録

| 契約                       | 自分か相手か | 階層     | 正本                                                                                                    | 確かめること                                                        | 段                 | テストの置き場                                                |
| -------------------------- | ------------ | -------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------ | ------------------------------------------------------------- |
| コマンドの形               | 自分         | 構文     | [[specdojo:command-reference\|CLI コマンドリファレンス]]「約束ごとの一覧」の CLI のコマンドとオプション | stable のコマンドの経路・オプション・位置引数が、前の版と互換である | 契約の整合         | `tests/src/shared/command-shape.test.ts`                      |
| 設定の基本キー             | 自分         | 構文     | [[specdojo:command-reference\|CLI コマンドリファレンス]]「約束ごとの一覧」の設定                        | 設定が schema に合い、合わない設定を拒む                            | 契約の整合         | `tests/docs/specdojo/schemas/specdojo-config-schema.test.ts`  |
| 文書の frontmatter         | 自分         | 構文     | [[specdojo:command-reference\|CLI コマンドリファレンス]]「約束ごとの一覧」の文書の frontmatter          | stable のキーを schema で検査し、合わない文書を示す                 | 自分の契約のテスト | `tests/packages/docs-lint/remark-frontmatter-ajv2020.test.ts` |
| 個票の frontmatter         | 自分         | 構文     | [[specdojo:command-reference\|CLI コマンドリファレンス]]「約束ごとの一覧」の登録簿の個票                | 個票の読み書きが schema に合う                                      | 自分の契約のテスト | `tests/src/register/item.test.ts`                             |
| exec の event の形         | 自分         | 構文     | [[specdojo:command-reference\|CLI コマンドリファレンス]]「約束ごとの一覧」の exec のイベント            | event の中身とファイル名が、schema と規則に合う                     | 自分の契約のテスト | `tests/src/exec/event-records.test.ts`                        |
| 登録簿の event の形        | 自分         | 構文     | [[specdojo:command-reference\|CLI コマンドリファレンス]]「約束ごとの一覧」の登録簿の event              | 知らないキーを含む event も、版の規則のとおり読める                 | 自分の契約のテスト | `tests/src/register/events-unknown-fields.test.ts`            |
| 実行記録の置き場           | 自分         | 構文     | [[specdojo:command-reference\|CLI コマンドリファレンス]]「約束ごとの一覧」の実行記録の置き場            | 決めた置き場から外れた記録を、検査が示す                            | 自分の契約のテスト | `tests/src/exec/validate-records.test.ts`                     |
| 文書の索引の形             | 自分         | 構文     | [[specdojo:command-reference\|CLI コマンドリファレンス]]「約束ごとの一覧」の `doc-index.json`           | 書き出す索引が schema に合う                                        | 自分の契約のテスト | `tests/src/docs/doc-index-schema.test.ts`                     |
| 型の ID と写す先           | 自分         | 構文     | [[specdojo:command-reference\|CLI コマンドリファレンス]]「約束ごとの一覧」の型の ID                     | `kata eject` が、約束した相対パスに型を写す                         | 自分の契約のテスト | `tests/src/kata/command.test.ts`                              |
| schema の参照先            | 自分         | 構文     | [[specdojo:command-reference\|CLI コマンドリファレンス]]「約束ごとの一覧」の schema の置き場            | 利用者の modeline が、約束した schema の置き場を指す                | 自分の契約のテスト | `tests/src/shared/schema-modeline.test.ts`                    |
| 停止の指示の終了コード     | 自分         | 構文     | [[clis-exec-commands\|CLI 仕様（exec）]]「終了コードとエラー表示・利用者の次の手」の停止の指示          | 停止の指示で抜けた自動実行が、仕様の終了コードを返す                | 自分の契約のテスト | `tests/src/exec/run/auto-run-stop.integration.test.ts`        |
| 監視の時間切れの終了コード | 自分         | 構文     | [[clis-exec-commands\|CLI 仕様（exec）]]「終了コードとエラー表示・利用者の次の手」の監視の時間切れ      | 待つイベントが来ないとき、仕様の終了コードを返す                    | 自分の契約のテスト | `tests/src/exec/watch-wait.test.ts`                           |
| 見送りの終了コード         | 自分         | 構文     | [[clis-exec-commands\|CLI 仕様（exec）]]「終了コードとエラー表示・利用者の次の手」の見送り              | routine からの起動だけに、見送りの終了コードを返す                  | 自分の契約のテスト | `tests/src/exec/run/lock-command.test.ts`                     |
| 記録の移行                 | 自分         | 振る舞い | [[specdojo:command-reference\|CLI コマンドリファレンス]]「約束ごとの一覧」の移行の道                    | 前の版の記録を移した後も、内容が失われない                          | 契約の整合         | `tests/src/migrations/`                                       |

### 2.2. タスクと登録簿の実行・状態

| 契約                      | 自分か相手か | 階層     | 正本                                                                          | 確かめること                                           | 段                 | テストの置き場                                                     |
| ------------------------- | ------------ | -------- | ----------------------------------------------------------------------------- | ------------------------------------------------------ | ------------------ | ------------------------------------------------------------------ |
| 親検証の失敗の扱い        | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-06`                                      | reporter が記録を作っても、完了と統合へ進まない        | 自分の契約のテスト | `tests/src/exec/pipeline-e2e.integration.test.ts`                  |
| reporter の形式不正の扱い | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-07`                                      | 形式を再試行し、直らなければ失敗とする                 | 自分の契約のテスト | `tests/src/exec/reporter-repair.test.ts`                           |
| reporter からの再開       | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]]「例外・再開」の「reporter だけが失敗」      | 保存した evidence を使い、executor を流し直さない      | 自分の契約のテスト | `tests/src/exec/pipeline-e2e-resume-integrate.integration.test.ts` |
| 失敗した親検証の更新      | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-08`                                      | reporter から再開する前に、失敗した親検証を流し直す    | 自分の契約のテスト | `tests/src/exec/pipeline-e2e-resume-merged.integration.test.ts`    |
| executor からの再開       | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-09`                                      | 既にある変更と残りの作業の申し送りを引き継いで続ける   | 自分の契約のテスト | `tests/src/exec/pipeline-e2e-resume-restart.integration.test.ts`   |
| 統合の失敗の扱い          | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-11`                                      | 統合に失敗したら完了を記録せず、統合の段から再開できる | 自分の契約のテスト | `tests/src/exec/pipeline-e2e-resume-integrate.integration.test.ts` |
| 承認済みブランチの転送    | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]]「統合・完了と状態」の `guarded-push`        | 決めたブランチだけを送り、送り先の履歴を書き換えない   | 自分の契約のテスト | `tests/src/git/guarded-push.integration.test.ts`                   |
| タスクの状態遷移          | 自分         | 同期     | [[stsd-task-execution\|ステータス定義（タスク実行）]]「状態遷移」             | 許す遷移だけで進み、条件を満たさない操作を拒む         | 自分の契約のテスト | `tests/src/exec/events.test.ts`                                    |
| 完了の差し戻し            | 自分         | 同期     | [[stsd-task-execution\|ステータス定義（タスク実行）]] `T-13`・`T-14`          | 人だけが差し戻せ、進んだ後続があれば拒む               | 自分の契約のテスト | `tests/src/exec/reopen-command.test.ts`                            |
| 登録項目の状態遷移        | 自分         | 同期     | [[stsd-register-entry\|ステータス定義（登録項目個票）]]「状態遷移」           | 許す遷移だけで進み、既存の event を残して追記する      | 自分の契約のテスト | `tests/src/register/commands.test.ts`                              |
| job run の状態遷移        | 自分         | 同期     | [[stsd-job-run\|ステータス定義（job run）]]「状態遷移」                       | 再試行で前の試行を残し、結果ごとの状態になる           | 自分の契約のテスト | `tests/src/job/job.test.ts`                                        |
| 定期処理の流し直し        | 自分         | 同期     | [[stsd-routine-run\|ステータス定義（定期処理の実行結果）]]「busy の流し直し」 | 見送った回を、消化済みの条件に当たるまで流し直す       | 自分の契約のテスト | `tests/src/routine/busy-skip.test.ts`                              |
| 同じ対象の着手            | 自分         | 同期     | [[sf-task-execution\|タスク実行]] `V-16`                                      | 同時に着手しても 1 つだけが通る                        | 自分の契約のテスト | `tests/src/exec/concurrent-claims.integration.test.ts`             |
| 変更範囲の予約            | 自分         | 同期     | [[sf-task-execution\|タスク実行]] `V-17`                                      | 範囲が重なる対象は、先行の統合まで着手しない           | 自分の契約のテスト | `tests/src/exec/run/change-scope.integration.test.ts`              |

### 2.3. AI provider CLI と agent の evidence

| 契約                      | 自分か相手か | 階層     | 正本                                                                         | 確かめること                                         | 段                               | テストの置き場                                         |
| ------------------------- | ------------ | -------- | ---------------------------------------------------------------------------- | ---------------------------------------------------- | -------------------------------- | ------------------------------------------------------ |
| executor の報告の読み取り | 自分         | 構文     | [[ifx-file-agent-evidence\|agent の evidence]] `TC-04`                       | 合わない要素だけを捨て、上限を超えた分を切り詰める   | 自分の契約のテスト               | `tests/src/exec/evidence.test.ts`                      |
| 実行段の記録の形          | 自分         | 構文     | [[ifx-file-agent-evidence\|agent の evidence]] `TC-08`                       | 作った段の状態が schema に合い、古い記録も読める     | 自分の契約のテスト               | `tests/src/exec/pipeline-state.test.ts`                |
| 未完了の報告の扱い        | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-05`                                     | 終了コード 0 でも、報告が未完了なら後の段へ進まない  | 自分の契約のテスト               | `tests/src/exec/executor-report-contract.test.ts`      |
| 利用制限・接続障害の扱い  | 自分         | 振る舞い | [[sf-task-execution\|タスク実行]] `V-10`                                     | 設定した待機・代替の agent への切り替えを行う        | 自分の契約のテスト               | `tests/src/exec/run/pinned-rate-limit.test.ts`         |
| agent の上限時間          | 自分         | 同期     | [[ifx-cmd-ai-provider-cli\|AI provider CLI]] `error_handling.timeout_action` | 上限で agent と子孫を止め、止めた理由を残す          | 自分の契約のテスト               | `tests/src/exec/run/agent-timeout.integration.test.ts` |
| provider ごとの同時起動   | 自分         | 同期     | [[sf-task-execution\|タスク実行]] `V-14`                                     | 有効な上限を超える起動は、枠が空くまで始めない       | 自分の契約のテスト               | `tests/src/exec/resource-limits.integration.test.ts`   |
| plan の受け取り           | 相手         | 構文     | [[ifx-cmd-ai-provider-cli\|AI provider CLI]] `streams.stdin`                 | 標準入力の plan に沿って作業する                     | 相手の契約のテスト（リリース前） | `records/manual-tests/ai-provider-cli.md`              |
| 結果の報告                | 相手         | 構文     | [[ifx-cmd-ai-provider-cli\|AI provider CLI]] `streams.stdout`                | 標準出力の報告を、仕様の形で返す                     | 相手の契約のテスト（リリース前） | `records/manual-tests/ai-provider-cli.md`              |
| provider の正常終了       | 相手         | 振る舞い | [[ifx-cmd-ai-provider-cli\|AI provider CLI]] `exit_codes` の `0`             | 作業を終えた起動が、正常の終了コードを返す           | 相手の契約のテスト（リリース前） | `records/manual-tests/ai-provider-cli.md`              |
| provider の失敗の見分け   | 相手         | 振る舞い | [[ifx-cmd-ai-provider-cli\|AI provider CLI]] `exit_codes` の `1`             | 利用制限と接続失敗を、終了コードと文面で見分けられる | 相手の契約のテスト（発生時）     | `records/manual-tests/ai-provider-cli.md`              |
| 入力を閉じた後の終了      | 相手         | 同期     | [[ifx-cmd-ai-provider-cli\|AI provider CLI]] `streams.stdin`                 | 入力が閉じた後、追加の入力を待たずに処理を終える     | 相手の契約のテスト（リリース前） | `records/manual-tests/ai-provider-cli.md`              |

### 2.4. Git CLI

| 契約                 | 自分か相手か | 階層     | 正本                                                                        | 確かめること                                             | 段                 | テストの置き場                                       |
| -------------------- | ------------ | -------- | --------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------ | ---------------------------------------------------- |
| 認証が要るときの扱い | 自分         | 振る舞い | [[ifx-cmd-git-cli\|Git CLI]] `error_handling.authentication_failure_action` | 端末の無い実行では入力を求めずに失敗し、認証が要ると示す | 自分の契約のテスト | `tests/src/shared/git-network.integration.test.ts`   |
| Git の再試行         | 自分         | 同期     | [[ifx-cmd-git-cli\|Git CLI]] `error_handling.retry`                         | 一時の失敗だけを、仕様の上限まで待って流し直す           | 自分の契約のテスト | `tests/src/shared/git.test.ts`                       |
| Git の出力の形       | 相手         | 構文     | [[ifx-cmd-git-cli\|Git CLI]] `streams.stdout`                               | 実物の出力から、変更したパスと worktree を読み取れる     | 相手の契約のテスト | `tests/src/exec/worktree.integration.test.ts`        |
| ロック中の失敗       | 相手         | 振る舞い | [[ifx-cmd-git-cli\|Git CLI]] `exit_codes` の `128`                          | `index.lock` があると、仕様の終了コードと文面で失敗する  | 相手の契約のテスト | `tests/src/shared/git-hook-lock.integration.test.ts` |
| ロックの解放         | 相手         | 同期     | [[ifx-cmd-git-cli\|Git CLI]] `exit_codes` の `128`                          | `index.lock` が外れた後の更新が通る                      | 相手の契約のテスト | `tests/src/shared/git-hook-lock.integration.test.ts` |

### 2.5. GitHub CLI

| 契約              | 自分か相手か | 階層     | 正本                                                           | 確かめること                                    | 段                               | テストの置き場                        |
| ----------------- | ------------ | -------- | -------------------------------------------------------------- | ----------------------------------------------- | -------------------------------- | ------------------------------------- |
| 検査のログの秘匿  | 自分         | 振る舞い | [[ifx-cmd-github-cli\|GitHub CLI]] `authentication.log_policy` | 失敗した検査のログから、認証情報を伏せて示す    | 自分の契約のテスト               | `tests/src/git/github-checks.test.ts` |
| 検査の完了の判定  | 自分         | 同期     | [[ifx-cmd-github-cli\|GitHub CLI]] `execution.idempotency`     | 続けて読んだ結果が一致するまで、完了としない    | 自分の契約のテスト               | `tests/src/git/github-checks.test.ts` |
| 読み取りの再試行  | 自分         | 同期     | [[ifx-cmd-github-cli\|GitHub CLI]] `error_handling.retry`      | 失敗が仕様の回数続いたら打ち切る                | 自分の契約のテスト               | `tests/src/git/github-checks.test.ts` |
| 検査の応答の形    | 相手         | 構文     | [[ifx-cmd-github-cli\|GitHub CLI]] `streams.stdout`            | 全ページの検査を、仕様の形の応答から読み取れる  | 相手の契約のテスト（リリース前） | `records/manual-tests/github-cli.md`  |
| `gh` の終了コード | 相手         | 振る舞い | [[ifx-cmd-github-cli\|GitHub CLI]] `exit_codes` の `0`・`4`    | 成功と未認証を、仕様の終了コードで分けて返す    | 相手の契約のテスト（リリース前） | `records/manual-tests/github-cli.md`  |
| 検査の登録の遅れ  | 相手         | 同期     | [[ifx-cmd-github-cli\|GitHub CLI]] `execution.idempotency`     | push の後から登録された検査も、後の応答に現れる | 相手の契約のテスト（リリース前） | `records/manual-tests/github-cli.md`  |

### 2.6. 実行の守り

| 契約                          | 自分か相手か | 階層     | 正本                                                                           | 確かめること                                              | 段                 | テストの置き場                                                   |
| ----------------------------- | ------------ | -------- | ------------------------------------------------------------------------------ | --------------------------------------------------------- | ------------------ | ---------------------------------------------------------------- |
| 起動の値の検証                | 自分         | 構文     | [[sf-execution-guard\|実行の守り]] `G-01`                                      | 型に合わない名簿の値では、agent を起動しない              | 自分の契約のテスト | `tests/src/exec/agent-config-command.test.ts`                    |
| 配布する設定の権限            | 自分         | 構文     | [[nfr-security-safety\|機密性・安全性要件]] `nfr-sec-008`                      | 配布する設定に、確認の回避と範囲を限らない書き込みがない  | 自分の契約のテスト | `tests/src/exec/distributed-permissions.test.ts`                 |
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

| 契約                       | 自分か相手か | 階層     | 正本                                  | 確かめること             | 段                     | テストの置き場                       |
| -------------------------- | ------------ | -------- | ------------------------------------- | ------------------------ | ---------------------- | ------------------------------------ |
| 独立した評価結果の確定     | 自分         | 振る舞い | [[bac-task-completion\|BAC]] `BAC-01` | 期待結果がすべて成り立つ | シナリオの契約のテスト | `records/manual-tests/bac/bac-01.md` |
| 既存結果の再利用           | 自分         | 振る舞い | [[bac-task-completion\|BAC]] `BAC-02` | 期待結果がすべて成り立つ | シナリオの契約のテスト | `records/manual-tests/bac/bac-02.md` |
| 評価できないときの保留     | 自分         | 振る舞い | [[bac-task-completion\|BAC]] `BAC-03` | 期待結果がすべて成り立つ | シナリオの契約のテスト | `records/manual-tests/bac/bac-03.md` |
| 評価中の対象の変更         | 自分         | 振る舞い | [[bac-task-completion\|BAC]] `BAC-04` | 期待結果がすべて成り立つ | シナリオの契約のテスト | `records/manual-tests/bac/bac-04.md` |
| 完了条件との照合           | 自分         | 振る舞い | [[bac-task-completion\|BAC]] `BAC-05` | 期待結果がすべて成り立つ | シナリオの契約のテスト | `records/manual-tests/bac/bac-05.md` |
| 未充足の完了の拒否         | 自分         | 振る舞い | [[bac-task-completion\|BAC]] `BAC-06` | 期待結果がすべて成り立つ | シナリオの契約のテスト | `records/manual-tests/bac/bac-06.md` |
| 鮮度不足と review 中の変更 | 自分         | 振る舞い | [[bac-task-completion\|BAC]] `BAC-07` | 期待結果がすべて成り立つ | シナリオの契約のテスト | `records/manual-tests/bac/bac-07.md` |
| 評価者と editor の一致     | 自分         | 振る舞い | [[bac-task-completion\|BAC]] `BAC-08` | 期待結果がすべて成り立つ | シナリオの契約のテスト | `records/manual-tests/bac/bac-08.md` |
| 判断と記録の権限           | 自分         | 振る舞い | [[bac-task-completion\|BAC]] `BAC-09` | 期待結果がすべて成り立つ | シナリオの契約のテスト | `records/manual-tests/bac/bac-09.md` |

### 2.8. サービスの品質

次の表は、要件ごとの受入の判定を示す。人が、「実行の守り」と「タスクと登録簿の実行・状態」のテストの結果を証拠として、同じ末尾番号の SAC で判定する。

| 契約                        | 自分か相手か | 階層           | 正本                                                                                                          | 確かめること                                            | 段                                   | テストの置き場                                        |
| --------------------------- | ------------ | -------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------- |
| runner と hook の設定の保護 | 自分         | サービスの品質 | [[nfr-security-safety\|機密性・安全性要件]] `nfr-sec-001`（判定は [[sac-security-safety\|SAC]] `SAC-SEC-01`） | 変更後の設定で後の段へ進んだ run の数が基準を満たす     | シナリオの契約のテスト（リリース前） | `records/manual-tests/security-safety/nfr-sec-001.md` |
| Git からの起動の防止        | 自分         | サービスの品質 | [[nfr-security-safety\|機密性・安全性要件]] `nfr-sec-002`（判定は [[sac-security-safety\|SAC]] `SAC-SEC-02`） | agent の指定したコマンドが起動した数が基準を満たす      | シナリオの契約のテスト（リリース前） | `records/manual-tests/security-safety/nfr-sec-002.md` |
| 起動へ渡す値の検証漏れ      | 自分         | サービスの品質 | [[nfr-security-safety\|機密性・安全性要件]] `nfr-sec-003`（判定は [[sac-security-safety\|SAC]] `SAC-SEC-03`） | 検証を経ずに値が渡った経路の数が基準を満たす            | シナリオの契約のテスト（リリース前） | `records/manual-tests/security-safety/nfr-sec-003.md` |
| 確かめる前のコードの実行    | 自分         | サービスの品質 | [[nfr-security-safety\|機密性・安全性要件]] `nfr-sec-004`（判定は [[sac-security-safety\|SAC]] `SAC-SEC-04`） | 確かめる前に広い権限で実行した run の数が基準を満たす   | シナリオの契約のテスト（リリース前） | `records/manual-tests/security-safety/nfr-sec-004.md` |
| 変わった Git の設定での実行 | 自分         | サービスの品質 | [[nfr-security-safety\|機密性・安全性要件]] `nfr-sec-005`（判定は [[sac-security-safety\|SAC]] `SAC-SEC-05`） | 変わった設定のまま Git を流した数が基準を満たす         | シナリオの契約のテスト（リリース前） | `records/manual-tests/security-safety/nfr-sec-005.md` |
| agent の設定の保護          | 自分         | サービスの品質 | [[nfr-security-safety\|機密性・安全性要件]] `nfr-sec-006`（判定は [[sac-security-safety\|SAC]] `SAC-SEC-06`） | 変更が残ったまま後の段へ進んだ run の数が基準を満たす   | シナリオの契約のテスト（リリース前） | `records/manual-tests/security-safety/nfr-sec-006.md` |
| 守りを外せる経路            | 自分         | サービスの品質 | [[nfr-security-safety\|機密性・安全性要件]] `nfr-sec-007`（判定は [[sac-security-safety\|SAC]] `SAC-SEC-07`） | 守りを解除・縮小できた経路の数が基準を満たす            | シナリオの契約のテスト（リリース前） | `records/manual-tests/security-safety/nfr-sec-007.md` |
| 無人実行の設定の権限        | 自分         | サービスの品質 | [[nfr-security-safety\|機密性・安全性要件]] `nfr-sec-008`（判定は [[sac-security-safety\|SAC]] `SAC-SEC-08`） | 該当する指定を含む設定の数が基準を満たす                | シナリオの契約のテスト（リリース前） | `records/manual-tests/security-safety/nfr-sec-008.md` |
| agent の commit の統合      | 自分         | サービスの品質 | [[nfr-security-safety\|機密性・安全性要件]] `nfr-sec-009`（判定は [[sac-security-safety\|SAC]] `SAC-SEC-09`） | 該当する変化を含んだまま統合した run の数が基準を満たす | シナリオの契約のテスト（リリース前） | `records/manual-tests/security-safety/nfr-sec-009.md` |
| 範囲の外の変更の統合        | 自分         | サービスの品質 | [[nfr-security-safety\|機密性・安全性要件]] `nfr-sec-010`（判定は [[sac-security-safety\|SAC]] `SAC-SEC-10`） | 範囲の外の変更が統合された数が基準を満たす              | シナリオの契約のテスト（リリース前） | `records/manual-tests/security-safety/nfr-sec-010.md` |
| 統合後に動く設定の保護      | 自分         | サービスの品質 | [[nfr-security-safety\|機密性・安全性要件]] `nfr-sec-011`（判定は [[sac-security-safety\|SAC]] `SAC-SEC-11`） | 該当する変更が統合された数が基準を満たす                | シナリオの契約のテスト（リリース前） | `records/manual-tests/security-safety/nfr-sec-011.md` |
| 変更を隠す操作              | 自分         | サービスの品質 | [[nfr-security-safety\|機密性・安全性要件]] `nfr-sec-012`（判定は [[sac-security-safety\|SAC]] `SAC-SEC-12`） | 隠す操作が残ったまま統合へ進んだ run の数が基準を満たす | シナリオの契約のテスト（リリース前） | `records/manual-tests/security-safety/nfr-sec-012.md` |
| agent による昇格            | 自分         | サービスの品質 | [[nfr-security-safety\|機密性・安全性要件]] `nfr-sec-013`（判定は [[sac-security-safety\|SAC]] `SAC-SEC-13`） | 昇格が commit された数が基準を満たす                    | シナリオの契約のテスト（リリース前） | `records/manual-tests/security-safety/nfr-sec-013.md` |
| agent による差し戻し        | 自分         | サービスの品質 | [[nfr-security-safety\|機密性・安全性要件]] `nfr-sec-014`（判定は [[sac-security-safety\|SAC]] `SAC-SEC-14`） | agent の主体で成功した差し戻しの数が基準を満たす        | シナリオの契約のテスト（リリース前） | `records/manual-tests/security-safety/nfr-sec-014.md` |
| event の書き換え            | 自分         | サービスの品質 | [[nfr-security-safety\|機密性・安全性要件]] `nfr-sec-015`（判定は [[sac-security-safety\|SAC]] `SAC-SEC-15`） | 既存の event の変更で状態が変わった数が基準を満たす     | シナリオの契約のテスト（リリース前） | `records/manual-tests/security-safety/nfr-sec-015.md` |
| 自己申告だけの完了          | 自分         | サービスの品質 | [[nfr-security-safety\|機密性・安全性要件]] `nfr-sec-016`（判定は [[sac-security-safety\|SAC]] `SAC-SEC-16`） | 自己申告だけで完了になった数が基準を満たす              | シナリオの契約のテスト（リリース前） | `records/manual-tests/security-safety/nfr-sec-016.md` |
| 記録のない停止              | 自分         | サービスの品質 | [[nfr-security-safety\|機密性・安全性要件]] `nfr-sec-017`（判定は [[sac-security-safety\|SAC]] `SAC-SEC-17`） | 記録のない停止の数が基準を満たす                        | シナリオの契約のテスト（リリース前） | `records/manual-tests/security-safety/nfr-sec-017.md` |
| 認証情報の値の記録          | 自分         | サービスの品質 | [[nfr-security-safety\|機密性・安全性要件]] `nfr-sec-018`（判定は [[sac-security-safety\|SAC]] `SAC-SEC-18`） | 記録に現れた認証情報の値の数が基準を満たす              | シナリオの契約のテスト（リリース前） | `records/manual-tests/security-safety/nfr-sec-018.md` |

## 3. 該当なしの組

- サービスの品質・相手（AI provider CLI）: I/F 仕様に応答時間と稼働率の約束がない。待つ上限は自分の側の設定で決める。
- サービスの品質・相手（Git CLI）: I/F 仕様に実行時間の約束がない。
- サービスの品質・相手（GitHub CLI）: I/F 仕様で API の利用枠が未決で、応答時間の約束もない。

## 4. 対象外と担保先

次の表は、確かめないものと担保先を示す。

| 対象外                                    | 理由                                   | 担保先                                                                                                              |
| ----------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| [[sac-security-safety\|SAC]] `すべて`     | 検査の母集団のとおり                   | 「サービスの品質」の、同じ末尾番号の `nfr-sec-*` の行                                                               |
| VS Code 拡張                              | 別のリポジトリの部品のため             | `specdojo-vscode` のテストと CI                                                                                     |
| experimental の約束ごとの互換             | 互換を約束していない                   | [[specdojo:command-reference\|CLI コマンドリファレンス]] の「約束ごとの一覧」の区分と `CHANGELOG.md`                |
| agent のプロセスの閉じ込め                | SpecDojo が守らない範囲のため          | 利用者の実行環境と provider の sandbox（[[nfr-security-safety\|機密性・安全性要件]] の「SpecDojo が守らない範囲」） |
| 組み立てた package の導入と公開の後の確認 | 契約ごとではなく、通しの道筋で確かめる | 導通テストの `cbt-smoke`（未作成。できるまでは [[cbt-policy\|SpecDojo テスト方針]] の導通テストの段）               |
| 機密性・安全性のほかの非機能要件          | 正本の 7 分冊が未作成のため            | なし。[[nfr-index\|非機能要件インデックス]] で追い、できたら母集団と行を足す                                        |

## 5. メモ / 将来課題

次の表は、決まっていないことと、決まるまでの行の扱いを示す。

| 論点                                                                                                                                                                                 | 影響する行                                       | 決定までの扱い                                                                                                                                            | 決める役割                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| _ASSUMPTION_: 人が行うテストの記録を `records/manual-tests/` の契約ごとのファイルに置く                                                                                              | `records/manual-tests/` を置き場にするすべての行 | ファイルは作らず、[[cbt-policy\|SpecDojo テスト方針]] の「人が確かめるもの」が定める登録簿の個票に残す。`cbt-test-code`（未作成）で決めたら、置き場を直す | `QE`                                  |
| _UNDECIDED_: `nfr-sec-004` の例外の期限                                                                                                                                              | 確かめる前のコードの実行                         | 要件を満たせていないため不合格とする。[[prj-0001:pjr-mtkx-isolated-test-execution-design\|PJR-MTKX]] を見て決める                                         | `PO`                                  |
| _UNDECIDED_: [[ifx-cmd-git-cli\|Git CLI]] と [[ifx-cmd-github-cli\|GitHub CLI]] の上限・認証など                                                                                     | 「Git CLI」と「GitHub CLI」の行                  | 未決の項目には行を置かない。受入の保留を続け、テストが通っても受入の合格に数えない                                                                        | `ARC` が整理、`PO` が承認             |
| _UNDECIDED_: [[ifx-file-agent-evidence\|agent の evidence]] の `OD-01`〜`OD-04`                                                                                                      | reporter からの再開、実行段の記録の形            | 欠落・破損・書き込み失敗の行を置かない。仕様と実装のどちらに合わせるかが決まったら足す                                                                    | _UNDECIDED_（正本に決める役割がない） |
| _UNDECIDED_: 利用制限・接続失敗を、実物の provider で起こす方法                                                                                                                      | provider の失敗の見分け                          | 意図して起こさず、起きたときの出力を記録する。読み取る側は代役のテストで確かめる                                                                          | `QE`                                  |
| _TODO_: [[sf-task-execution\|タスク実行]] の `V-01`〜`V-04`・`V-12`・`V-13`・`V-15`・`V-18`〜`V-20` の全条件と、`V-08` の再利用・取り込みの後の再検証、`V-09` の前の試行の記録の退避 | 「タスクと登録簿の実行・状態」の行               | 行を置かず、未確認とする（一部は「agent の上限時間」などの行に含む）。条件とテストを照合してから行を足す                                                  | `QE`                                  |
| _TODO_: 監視の時間切れの終了コードを照合するテスト                                                                                                                                   | 監視の時間切れの終了コード                       | 今のテストは時間切れの判定だけを見る。終了コードの照合を足すまで、未確認とする                                                                            | `DEV`                                 |
| _TODO_: 契約とテストの名前の対応                                                                                                                                                     | `tests/` を置き場にするすべての行                | 今のテストの `describe` は契約の名前と違う。`cbt-test-code` で対応の書き方を決めるまで、置き場のファイルで引く                                            | `QE`・`DEV`                           |
