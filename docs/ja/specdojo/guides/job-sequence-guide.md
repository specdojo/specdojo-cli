---
specdojo:
  id: specdojo:job-sequence-guide
  type: guide
  status: draft
---

# 順次実行 Job の例

Examples of Sequential Jobs

止まった Schedule task の再開 → track の auto ループ → 次の register 項目 → grade → docs build を、runner が順に実行する例です。`docs/ja/specdojo/samples/job-sequence.yaml` を project の `jobs_path` へコピーして使います。値制約と記録形式は [[specdojo:job-definition-standard|Job 定義標準]] を参照してください。

**対象読者**

- exec・grade・検査を夜間などにまとめて順次実行する開発者、運用者

**この文書で分かること**

- 順次実行 Job の定義例、手動・routine / cron からの起動、結果確認と再試行

**次に読む文書**

- [[specdojo:job-definition-standard|Job 定義標準]]
- [[specdojo:routine-operation-guide|routine 運用ガイド]]

## 1. 手動実行

1. サンプルを `jobs_path` へコピーします。`docs-build` 段は SpecDojo 本体の `docs:build` を呼ぶため、別の repository では導入済みの検査へ差し替えます。
2. 次の表に従って、入力の値を実在する対象に決めます。

   | 入力              | 指定するもの                                                                                         | 使う段                 |
   | ----------------- | ---------------------------------------------------------------------------------------------------- | ---------------------- |
   | `resume_task`     | 止まっていて `exec resume` で再開できる Schedule task の ID。状態が `done` になれば段が成功          | `resume`               |
   | `track`           | auto ループで進める track                                                                            | `auto-track`           |
   | `track_end_task`  | auto ループの完了を判定する task の ID（track の最後に終わる task）。状態が `done` なら段が成功      | `auto-track`           |
   | `schedule_state`  | `execution_path` の `generated/state.json`。各段の末尾の `exec refresh` で最新にして task 状態を読む | `resume`、`auto-track` |
   | `register_item`   | 実行する登録項目の ID                                                                                | `register`             |
   | `register_ticket` | `register_item` と同じ項目の個票のパス。個票の状態を段の判定に使う                                   | `register`             |
   | `grade_path`      | 評価する成果物のパス                                                                                 | `grade`                |

3. 定義を検証し、dry-run で解決済みの段と状態参照先を確かめます。

   ```bash
   specdojo job validate --project prj-0001
   specdojo exec run --project prj-0001 --job job-sequence \
     --input resume_task=T-EXAMPLE-document-020 track=example \
     track_end_task=T-EXAMPLE-document-090 \
     schedule_state=docs/ja/projects/prj-0001/execution/generated/state.json \
     register_item=PJR-XXXX \
     register_ticket=docs/ja/projects/prj-0001/controls/project-register/pjr-xxxx-example.md \
     grade_path=docs/ja/product/example.md --dry-run
   ```

4. `--dry-run` を外して実行します。

resume と auto は refresh 後の task 状態、register は個票の状態を終了コードに加えて確認します。grade は選択した文書の pipeline が完了しなければ非 0 で終了するため、その終了コードを使います。grade の失敗後も build を試す `on_failure: continue` を例示していますが、Run 全体は失敗のままです。

## 2. routine と cron

同じ Job を routine の `action` で参照します。`rtn-sequence.yaml` を `routines_path` に置き、入力は手動例と同様に対象へ合わせます。運用前に実行対象と agent 設定を確認してください。

次の例の入力は固定値です。`resume_task` が `done` になった後の回は `resume` 段が失敗して全体が止まるため、実行のたびに `resume_task` や `register_item` などの入力を更新します。毎日の定期実行で再開対象を固定しない場合は、`resume` 段の `--task` を `--due`（期限に達した利用制限延期 task の再開）に替え、その段の `completion` と `resume_task`（`inputs` と `run.idempotency_key` の両方）を外した定義を使います。

```yaml
id: rtn-sequence
name: 夜間の順次実行
enabled: true
trigger:
  cron: "0 1 * * *"
  timezone: Asia/Tokyo
action:
  kind: job
  job: job-sequence
  inputs:
    resume_task: T-EXAMPLE-document-020
    track: example
    track_end_task: T-EXAMPLE-document-090
    schedule_state: docs/ja/projects/prj-0001/execution/generated/state.json
    register_item: PJR-XXXX
    register_ticket: docs/ja/projects/prj-0001/controls/project-register/pjr-xxxx-example.md
    grade_path: docs/ja/product/example.md
policy:
  missed_run: latest
  overlap: skip
```

cron は repository に移動して `routine run --due` を起動するだけです。たとえば5分ごとに `cd /path/to/repository && specdojo routine run --project prj-0001 --due` を呼びます。runner 自身が待機・各段の起動・完了判定を行うので、Claude Code・Codex などの会話機能には依存しません。

## 3. 結果と再試行

job run JSON の `attempts[].steps` で成功・失敗・延期、終了コード、理由、各 command evidence 参照を確認します。project lock を取得するまでの上限は定義の3600秒です。grade 独自の lock も `--if-busy wait` で待ちます。grade 段の `timeout_seconds: 7200` は待機と処理を含む実行時間の上限で、超過するとプロセスを停止して延期にします。

同じ `--scheduled-at`（Run JSON の `scheduled_at`）と入力で再実行すると、失敗した Run の次 attempt で先頭から実行します。完了済み Run の同じ実行枠は重複実行しません。ただし `exec resume --task` は、再開できない状態（`done` など）の task には終了コード 1 を返します。そのため、次のように復旧します。

1. `resume` 段が成功していない場合は、task が `exec resume` で再開できる状態かを確かめて、同じ `--scheduled-at` と入力で再実行します。
2. `resume` 段が成功した後の段で失敗・延期した場合は、再実行しても先頭で止まります。Run JSON の `task.steps` にある解決済みの `command` のうち、成功していない段を順に手動で実行し、状態は利用者が確かめます。grade は記録された `--run-id`（`job_run_id` 由来）のまま実行すると、同じ評価を再開します。

新しい `--scheduled-at` は新規 Run になり、これも `resume` 段から始まるため、`resume_task` を再開できる task に変えます。routine 自体の失敗・延期履歴と実行枠の扱いは [[specdojo:routine-operation-guide|routine 運用ガイド]] に従います。

## 4. Windows での段の書き方

段の `command` は、Linux・macOS では `/bin/sh -eu -c`、Windows（Git Bash から起動した場合も含む）では `cmd.exe /d /s /c` で動きます。routine の `action.kind: job` も同じ段を動かします。

段から始めた `exec run` などが起動する agent のコマンド（`command_template`）は段と違い、Windows では Git for Windows の `bash.exe` で動きます（[[specdojo:exec-config-guide|exec設定ガイド]] の「Windows での起動」）。次の注意は、段の `command` だけに当てはまります。両方の OS で動かす段は次のように書きます。

- 複数のコマンドは 1 行にして `&&` でつなぎます。`|` のブロックで改行を挟むと、`cmd.exe` は最初の行しか動かしません。`>-` で折り返した行は 1 行になるため、そのまま使えます。サンプルの `resume` 段と `auto-track` 段は `|` の 2 行なので、Windows で使う場合は `&&` でつないだ 1 行に直します。
- 引用符は二重引用符を使います。一重引用符、`$(...)`、`$VAR`、`<<EOF` などの POSIX の shell の書き方は `cmd.exe` では動きません。環境変数は SpecDojo の入力（`{{inputs.<name>}}`）で渡します。
- `{{specdojo}}` は、その platform の shell 向けに引用符で囲んだ CLI の起動に展開されます。
- POSIX の shell の書き方がどうしても要る段は、Windows では使えないと定義の説明に書き、Linux・macOS・WSL・Dev Container で動かします。
