---
specdojo:
  id: specdojo:plan-result-lifecycle-guide
  type: guide
  status: ready
---

# plan/resultライフサイクルガイド

Plan and Result Lifecycle Guide

`exec plan` / `exec run` / `exec claim` が扱う plan と result の生成、命名、再実行、アーカイブを説明します。exec の実行手順は [[specdojo:exec-operation-guide|exec運用ガイド]] を参照します。

**対象読者**

- exec plan と result の生成・保管・再実行を運用または保守する開発者、実行管理者

**この文書で分かること**

- plan・result の役割、配置、命名、成果物の指定の解決（「deliverable指定の解決」）、生成ルール、status、テンプレート、アーカイブ、再実行時の扱い
- 実行記録の配置の検査（「配置の検査」）と、版を上げたときの記録の移行（「既存記録の移行」）
- 閉じた項目の記録をツリーから外す手順と、外した記録の読み方（「閉じた項目の記録をツリーから外す」）

**次に読む文書**

- 実行手順は [[specdojo:exec-operation-guide|exec運用ガイド]]、plan が参照する資料の使い分けは [[specdojo:ryu-guide|流（進め方）ガイド]] を参照してください。

## 1. planとresultの基本

plan と result が持つ役割と、それぞれの配置場所を示します。

### 1.1. planとresultの役割

| ファイル | 役割                                               | 生成タイミング            |
| -------- | -------------------------------------------------- | ------------------------- |
| plan     | agent に渡す作業指示                               | `exec plan` / `exec run`  |
| result   | 実行結果の記録。human では作業指示と確認記録の正本 | `exec claim` / `exec run` |

plan と result は git 管理対象の通常ファイルとして扱います。`generated/` のような再生成物ではありません。

plan / result の frontmatter には `targets`（対象文書のリスト。原則は doc id）を必須項目として焼き込みます。通常タスクの先頭は対象成果物の配置に対応する doc id（プロダクト文書は `<local-id>`、プロジェクト文書は `<project-id>:<local-id>`）、以降は `approach` に応じて変更・確定の対象になる型の doc id です。既存の成果物は frontmatter の `specdojo.id` を正本とし、未作成の成果物はカタログで解決した配置から ID 形式を決めます。`bootstrap` / `bootstrap-finalize` は rulebook / recipe / sample / template、`<kind>-maintenance` は対象の 1 種を含め、解決できない型は含めません。`cross-deliverable-dedup` と `cross-deliverable-check` では schedule の `target_local_ids` に対応する複数成果物だけを列挙し、型は変更対象に含めません。登録簿から流す `cross-deliverable-check` では、個票の `targets` に書いた 2 件以上の文書を列挙します。doc id は doc-index（`index lookup`）でパスへ解決できます。`repos` で宣言したリポジトリの成果物（カタログのパスが `<repo>:<path>`）は、doc id ではなく `<repo>:<path>` で書きます。`<path>` は、そのリポジトリのルートからの相対パスです。agent は plan、human は result を正本にするため、schedule やファイル名の命名規約に依存せず対象文書を機械的に取得できます。

`bootstrap` と `<kind>-maintenance` の edit plan 本文には、成果物のパスに加えて、rulebook frontmatter の宣言から解決した型の repo 相対パスと状態を記載します。状態は、既存文書を編集する `existing`、宣言済みパスへ新規作成する `missing`、宣言からパスを解決できず前提確認が必要な `unresolved` の3値です。`unresolved` のときは命名規則から対象を推測しません。

### 1.2. 配置

1 回の実行を `execution/runs/<出どころ>/<項目 ID>/<run ID>/` にまとめます。配置の決め方は `src/shared/run-records.ts` を正本とします。

```text
execution/
  runs/<出どころ>/<項目 ID>/<run ID>/
    plan.md
    result.md
    evidence.json
    pipeline-state.json
    executor.log
    reporter-attempt-<n>.stdout.log
    reporter-attempt-<n>.stderr.log
```

名前の表記は、それが何の名前かで決めます。

- 文書のファイル名は、文書の id（小文字の kebab-case）に合わせます。
- 実行記録のディレクトリ名・ファイル名は、それが表す識別子の表記に合わせます。項目 ID は書いたとおり（`PJR-ZXC8`・`T-...`・`job-...`）、時刻は ISO 8601 の基本形式（`20261206T064502Z`）です。小文字へは変えません。

ログは実行した段に応じて保存し、親検証・統合のログも同じディレクトリに置きます。ログ（`*.log`）と計測（`parent-validation-metrics.jsonl`）は commit に入らず、実行した環境の手元にだけ残ります。worktree を消す前には、統合先の同じ場所へ写します。reporter のログは失敗した形式試行ごとの `reporter-attempt-<n>.stdout.log`・`reporter-attempt-<n>.stderr.log` だけで、成功した reporter のログは残しません。human の実行は result のみです。完了しても保存先は変わりません。共通規約の版は `execution/conventions/`、成果物ごとの評価結果は `execution/grade/results/` に残します。Job の状態の JSON は、その run のディレクトリの `job-run.json` に置きます（「記録の置き場と名前の一覧」を参照）。

### 1.3. 配置の検査

`exec validate` は schedule・event とともに実行記録の配置を検査し、欠けた記録を `WARN:` で知らせます。欠落だけなら終了コードは 0 です。CI などで schedule を調べずに記録だけを検査し、欠落もエラーにする場合は次を使います。`--records-only` は実行記録の配置に加えて、exec のイベントの schema・置き場・ファイル名も検査します。

```bash
specdojo exec validate --project <project-id> --records-only
```

次の記録は、通常の検査でも `--records-only` でもエラー・警告にしません。

- evidence 導入前: `plan.md` と `result.md` がそろい、`pipeline-state.json` と `evidence.json` がない run。
- 移行で plan・result を集約した先行試行: `pipeline-state.json` と `evidence.json` があり、plan・result が両方なく、同じ出どころ・項目の別 run に plan・result の対がある run。
- 試行の記録が別のディレクトリにある昔の Job の run: `runs/job/` 配下で `job-run.json` だけがあり、その `plan_ref`・`result_ref`・`attempts[].result_ref` のいずれかが同じ Job の別 run にある既存のファイルを指す run。PJR-NKM7 より前は試行ごとに run のディレクトリが分かれていたため、状態の JSON を移すとこの形になります。状態の JSON は run ID から引くため、試行のディレクトリへは移しません。
- 止まって統合されなかった run: `plan.md`・`result.md`・`pipeline-state.json` がそろい、`evidence.json` がなく、`pipeline-state.json` のいずれかの段が `blocked` か `failed` で、`running` の段がない run。state が読めない・形が違う場合は除外しません。
- まだ実行していない run: `exec plan` で作った `plan.md` だけがあり、frontmatter に `run_state: not_started` がある run。この印は `exec plan` が付け、その plan で実行を始めると（result を作る時に）外れます。`exec run` が作る plan には付きません。
- ログだけが手元に残った run: ディレクトリの中身がログと計測だけの run。破棄した worktree から写したログや、記録を取り込んでいない run のログがこれに当たります。
- 旧配置: `execution/exec/plans/`・`results/`・`evidence/` 配下。evidence や対になる記録がなくても検査対象から外します。

このほか `execution: human` を明記した result は単独で正常とします。それ以外で `plan.md`・`result.md`・`evidence.json` が欠けた run は、通常は警告、`--records-only` では `ERROR:` と終了コード 1 で報告します。`exec run` が起動の途中で止まって plan だけを残した run や、中断中の run も含みます。ログと checkpoint は実行段に応じた任意の記録で、退避した試行も同じ run に保持できます。

実行記録の配置は、run の記録の欠けのほかは両モードで同じに扱います。exec のイベントの schema・置き場・ファイル名は `--records-only` だけが検査します。

- エラーにするもの: 上の例外を除く、run の外の plan・result・evidence・checkpoint・ログと、不正な出どころや深さ。
- 独立した形式として検査から除くもの: `exec/events/`・`exec/trials/`、規約の版、`grade/results/`・`grade/generated/`、昔の置き場の job の状態（`jobs/runs/`）、Job の checkpoint の seed（`jobs/seeds/`）、生成物、routine の失敗記録、止めた記録。run のディレクトリの `job-run.json` は除かず、run の中の通常のファイルとして扱います。
- lock: `git check-ignore` で確認し、追跡済みや無視されていない runtime lock がある場合と、Git で確認できない場合に終了コード 1 を返します。設定された routine のディレクトリの旧 `routines/.locks/` も検査します。ファイルのない lock のディレクトリは対象外です。

検査は記録を書き換えず、欠けたファイルも生成しません。CI で `--records-only` を使う場合は、実行が終了して記録がそろった revision を対象にしてください。

作業ツリーには中断中の run や空のディレクトリが残ることがあるため、push する前の確認は commit の tree を対象にします。`--commit <rev>` を付けると、`<rev>` の tree を一時ディレクトリへ書き出して同じ検査を流し、未 commit の記録は対象にしません。pre-push hook（`tools/check-run-record-layout-push.mjs`）は push する各 ref の先端 commit をこの形で検査し、CI の Check execution record layout と同じ欠落を push の前に止めます。

```bash
specdojo exec validate --project <project-id> --records-only --commit <rev>
```

`exec run` と `exec cycle` の事前検証は `exec validate --schedule-only` で schedule・event だけを調べます。生成途中や中断中の run と、取得中の runtime lock があっても、実行・再開を妨げません。`--schedule-only` と `--records-only` は併用できません。

### 1.4. 記録の置き場と名前の一覧

run の外の記録も、実行記録と同じ規則（項目ごとのディレクトリの下に `<UTC>-<乱数>`、時刻は ISO 8601 の基本形式で秒まで、乱数は16進8桁）で置きます。`<乱数>` は run ID の `<識別子>` に当たる位置です。Job の run ID の `<識別子>` だけは乱数ではなく、冪等キーの SHA-256 の先頭12桁です。置き場は `execution/` からの相対です。

| 記録                | 置き場と名前の形                                          | 中身                                                                                                | 昔の置き場（読み続ける）                                     |
| ------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Job の状態          | `runs/job/<Job の定義の ID>/<UTC>-<識別子>/job-run.json`  | run の状態・試行・checkpoint（`job-run` の schema）                                                 | `jobs/runs/<run ID>.json`。そこにある run は続きもそこへ書く |
| 朝報告              | `reports/<種類>/<種類>-<UTC>.md`                          | 文書。新しく書く id は `<project>:<種類>-report-<UTC を小文字>`。移した記録の id は移す前の値を保つ | ミリ秒付き（`...T142811594Z`）と日付だけ（`...-20261206`）   |
| watch-scan の朝報告 | `reports/watch-scan/watch-scan-<その日の始まりの UTC>.md` | 登録簿の日付の時間帯で 1 日 1 つを書き直す                                                          | `watch-scan-<YYYYMMDD>.md`                                   |
| routine の失敗      | `routines/failures/<routine-id>/<UTC>-<乱数>.json`        | 失敗した回の履歴。`run_id` はファイル名と同じ                                                       | `<routine-id>/<UUID>.json`                                   |
| 止めた記録          | `exec/stops/<対象>/<UTC>-<乱数>.json`                     | `exec stop` の対象・理由・止めた時刻                                                                | `exec/stops/<UTC>-<対象>.json`                               |
| 見張りの event      | `watch/events/<UTC>-<乱数>[-<連番>].json`                 | 1 件の event（`stalled`・`cleared`・`paused` など）                                                 | `watch/watch-events.jsonl`（1 行 1 件の追記）                |
| 型の確定            | `kata/confirmations/<UTC>-<乱数>.json`                    | `kata confirm` で確定した人・時刻・根拠・ファイル                                                   | なし                                                         |
| 予約の列            | `queues/<queue の ID>.json`                               | 列の段と状態                                                                                        | ID の付け方の前の ID もそのまま使う                          |

- `<対象>` は `project`・`track-<名前>`・`queue-<ID>`・`grade-<run ID>` です。
- 見張りの event の連番は、同じ秒の中で書いた順です（1 件目は付けず、2 件目から `-2`、`-3`…）。読むときは時刻・連番・乱数の順に並べ、昔の `watch-events.jsonl` の行をその前に読みます。`exec watch` は待ち始めたときにあったファイルと昔の記録の終わりを覚え、その後に足された event だけを返します。
- 新しい queue の ID は `<YYYYMMDD>-<topic>`（例: `20261206-night-grade`）にします。`exec queue add` は形に合わない ID でも列を作り、日付を頭に付けた ID を標準エラーで案内します。既存の queue の ID は変えません。
- 昔の置き場の記録は移さなくても読めます。移すときは「既存記録の移行」の 1 つの入口 `migrate-records.js` を使います。

次の記録は対象ごとに 1 つを書き直す、または中身から名前を決めるため、時刻と乱数の規則によりません。

| 記録                      | 置き場と名前の形                                                         | 中身                                                                       |
| ------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| 共通規約の版              | `conventions/<SHA-256>.txt`                                              | 展開した共通規約の本文。名前は本文の SHA-256（「planテンプレート」を参照） |
| 見張りの診断              | `watch/diagnoses/<止まりの key の SHA-256>[.retry].json`                 | 止まり 1 件の診断の状態と提案。再診断は `.retry` を付けた別のファイル      |
| grade の完了条件の詳細    | `grade/criteria/<文書名>-<パスの SHA-256 の先頭10桁>-done-criteria.yaml` | 成果物ごとの完了条件の判定。再評価のたびに上書きする                       |
| grade の pipeline の状態  | `grade/pipeline/<文書名>-<パスの SHA-256 の先頭12桁>.json`               | 成果物ごとの grade の再開の状態                                            |
| Job の checkpoint の seed | `jobs/seeds/<Job の定義の ID>-<UTC（ミリ秒まで）>.json`                  | 人が記録した checkpoint。成功した run の checkpoint と同じに使う           |

- `<文書名>` は文書のファイル名から拡張子を除いたものです。grade の pipeline の状態は英数字・`.`・`_`・`-` 以外を `-` にし、grade の完了条件の詳細は小文字にして英数字と `-` 以外を `-` にします。パスはリポジトリのルートからの相対です。文書を移すと名前も変わるため、次の評価で前の場所の記録を消します（[[specdojo:command-reference-grade]] の「文書の場所が変わったとき」を参照）。
- Job の checkpoint の seed は、名前の順に読みます。昔からの名前を保ち、移しません。

### 1.5. exec のイベント

exec のイベントも run と同じく、項目のディレクトリの下に時刻と乱数を並べます（PJR-G2CC）。置き場は `exec/events/<タスク ID>/<UTC>-<乱数 8 桁>[-<連番>].json` で、`by` と `type` はファイルの中身だけに持ちます。1 つのタスクのイベントは `exec/events/<タスク ID>/` を見れば揃います。

それより前の `exec/events/<UTC>_<by>_<タスク ID>_<type>_<乱数>.json` もそのまま読め、「既存記録の移行」の 1 つの入口で新しい置き場へ移せます。名前の規則・タスクごとの探し方・移す手順の正本は [[specdojo:record-event-versioning-guide|記録のイベントの版と移行ガイド]] です。

### 1.6. 記録のパスの印

runner が `execution/` の下へ書く記録（`evidence*.json`・各ログ・`pipeline-state.json`・`job-run.json`・`exec/events/`・`exec/trials/`・`watch/` の event と診断など）には、その PC の絶対パスを書きません。書く前に、次の root を印へ置き換えます。

| 印              | 置き換える root                                                 |
| --------------- | --------------------------------------------------------------- |
| `<worktree>`    | task worktree のルート（`exec trial` では各 trial の worktree） |
| `<repo>`        | 本体の作業ツリーのルート（in-place の run の作業場所もこれ）    |
| `<repo:<name>>` | `repos` の各リポジトリ（本体の checkout と task worktree）      |
| `<specdojo>`    | 実行中の SpecDojo のパッケージのルート                          |
| `~`             | 利用者のホーム                                                  |

- 置き換えは、ツールの出力（親の検証の lint・vitest・schema 検査の出力など）と agent の出力の文中のパス、JSON の値（`worktree`・`cwd`・`command` など）の両方に効きます。長い root から先に置き換えるため、ホームの下の worktree は `<worktree>` になります。Windows の root は区切り（`\`・`/`）と大文字小文字を問わずに置き換えます。
- 鍵の伏せ字と同じく、切り詰めより前に置き換えます。切り詰めで絶対パスの断片は残りません。
- 読み戻す値（`limit_worktree`、`job-run.json` のコマンド・入力、`exec/trials/` の trial の worktree）は印のまま保存し、読むときに今の PC のパスへ解決します。印を入れる前に書かれた絶対パスもそのまま読めます。
- 既存の記録は書き換えません。devcontainer の中かどうかで振る舞いを分けません。
- 人や agent が書く plan・result・個票の本文は置き換えません。runner が生成する Job の plan のコマンド・入力・対象パスは印で書きます。
- 印は Markdown では山括弧を含むため、result へ描くときは `&lt;`・`&gt;` にエスケープします。

## 2. 命名規則

### 2.1. 出どころと項目 ID

| 出どころ   | 項目 ID                      |
| ---------- | ---------------------------- |
| `register` | 登録項目 ID（`PJR-XXXX`）    |
| `schedule` | タスク ID（`T-...`）         |
| `job`      | Job の定義の ID（`job-...`） |

review は元の項目の下の別 run とします。plan と result の文書 ID は frontmatter の `specdojo.id` を正本とし、ファイルの移動で変更しません。

### 2.2. run ID

run ID は、どの出どころでも `<項目 ID>-<UTC>-<識別子>` です。

| 出どころ   | run ID の例                                                   | `<UTC>`              | `<識別子>`                                |
| ---------- | ------------------------------------------------------------- | -------------------- | ----------------------------------------- |
| `register` | `PJR-ZXC8-20261130T134900Z-6fa94ebb`                          | 採番した時刻         | 4バイトの乱数（16進8桁）                  |
| `schedule` | `T-TEST-doc-010-20261130T134900Z-6fa94ebb`                    | 採番した時刻         | 4バイトの乱数（16進8桁）                  |
| `job`      | `job-nightly-integration-tests-20261205T190000Z-21cc17f82b57` | 予定の時刻（秒まで） | 冪等キーの SHA-256 の先頭12桁（乱数なし） |

乱数が同一プロセス内で重複した場合は連番を加えます。予定の時刻を持たない Job は、初めて始めた時刻を Job の状態の JSON（`job-run.json` の `scheduled_at`）に残し、同じ冪等キーで続きを流すと同じ run ID に戻ります。Job の review の run は元の run ID に `-review` を、register の統合後の review の run は `-post-review` を付けます。

plan と result の文書 ID は `<project-id>:<接頭辞>-<run ID を小文字にしたもの>` です。接頭辞は種類と `mode` で決まります。

| `mode`   | plan  | result |
| -------- | ----- | ------ |
| `edit`   | `xep` | `xer`  |
| `review` | `xrp` | `xrr`  |

run のディレクトリ名（配置の `<run ID>` の段）は、run ID から先頭の項目 ID を除いた `<UTC>-<識別子>` です（例: `runs/register/PJR-ZXC8/20261130T134900Z-6fa94ebb/`、`runs/job/job-nightly-integration-tests/20261205T190000Z-21cc17f82b57/`）。項目 ID は親のディレクトリが持つため繰り返しません。項目 ID で始まらない run ID と、項目 ID を除いた残りが `<UTC>-<識別子>`（連番と Job の `-review` を含む）の形でない run ID は、そのままディレクトリ名にします。register の統合後の review の run はこれに当たり、項目 ID を含む run ID がディレクトリ名になります（例: `runs/register/PJR-ZXC8/PJR-ZXC8-20261130T134900Z-6fa94ebb-post-review/`）。state・evidence の `run_id` は項目 ID を含む run ID のままで、ディレクトリから run ID を戻すときは、run の `pipeline-state.json` の `run_id` があればそれを、なければ親のディレクトリの項目 ID を補います。

run ID が項目 ID と同じ固定の名前の run は、ディレクトリ名を `fixed` にします（例: `runs/schedule/<タスク ID>/fixed/result.md`。PJR-XSZY）。タスク ID を繰り返さないため、長いタスク ID でも置き場の長さの目安に収まります。文書 ID の `<run ID を小文字にしたもの>` の部分は、タスク ID を小文字にしたものです。`fixed` に入る記録は次のとおりです。

- `exec plan --task` が作る plan。流し直すと同じ `plan.md` を上書きします。この plan を指す `exec claim` の result と `exec run --plan` の記録も、同じ run に入ります。
- `exec claim` が `execution: human` のタスクや plan のないタスクに作る result。claim し直すと同じ result を使い直します。

昔の `<項目 ID>/<項目 ID>/` の run は、`fixed` がなければそのまま使い、`exec shorten-run-dirs` で `fixed` へ移せます。claim は作る result のパスが目安を超えるとき、イベントも記録も書かずに終了コード 1 で止まります。

この規則より前の記録は、昔の run ID のまま読めます。register の小文字の `pjr-xxxx-<UTC>-<識別子>` は移さず、再開・watch・dashboard・`exec validate --records-only` で今の記録と同じに扱います。Job の `JBR-<slug>-<ハッシュ>` の run（`runs/job/JBR-.../JBR-.../` や `attempt-<n>/`）は、移すまで元の置き場で続きを流せ、「既存記録の移行」の 1 つの入口で新しい配置へ移せます。

置き場の長さの目安は、リポジトリの根から **160 文字以内**です。Windows の終端を除く 259 文字から、clone 先と exec の worktree の根の分として 99 文字を残します。例えばユーザー名が10文字、app 名が `specdojo`（8文字）、project が `prj-0001`、タスク ID が最大28文字なら、`C:\Users\<name>\workspaces\specdojo-workspace\specdojo\` は59文字、`C:\Users\<name>\workspaces\specdojo-workspace\worktrees\prj-0001-<task>\` は98文字で、最長でも `98 + 160 = 258` 文字です。より長い名前・深い配置・複数リポジトリの worktree を使う場合は、実際の根の長さに合わせて clone 先と worktree の配置を浅くしてください。run ID の `<UTC>`・`<識別子>` とログのファイル名は維持します。

`exec validate` と `exec validate --records-only` は `runs/` と `exec/events/` のファイルについてこの目安を検査し、超過を `[path-too-long]` と終了コード 1 で報告します。`--commit <rev>` でも同じ相対パスを検査します。長い schedule の新規 ID は [[specdojo:schedule-design-guide|Schedule設計ガイド]] の規則で短縮します。

2026-12-01 00:00:00 UTC より前の記録は、ID と参照を保つためパス長の検査から除きます。配置や欠落の検査は続けます。記録の日時は次のもので判定し、不明なら除外しません。

- run: ディレクトリ名の日付（旧ミリ秒形式を含む）。日付のない human／job などの run は `result.md` の `started_at`。
- イベント: ファイル名の先頭の日付。

除外した件数は `exec shorten-run-dirs --dry-run` の出力で確かめられます（「run のディレクトリ名と Job の run」を参照）。過去の長いパスは残るため、Windows で扱う際は [[specdojo:environment-setup-guide|環境の準備ガイド]] の「Windows（Git Bash）」にある長いパスの設定も確認してください。

ディレクトリ名を短くする前に作られた、項目 ID を繰り返す run のディレクトリ（`<項目 ID>-<UTC>-<識別子>/`）もそのまま読めます。同じ run ID の短いディレクトリがなく、旧名のディレクトリがあれば、再開・統合・検査とも旧名のディレクトリを使います。

plan と result のファイル名はそれぞれ `plan.md` と `result.md` です。同じ task の新しい実行は別 run に保存します。同一 run の再開では保存先を維持し、executor をやり直す前の state・evidence・ログを `*.attempt-N.*` に退避します。

state と evidence は元も残し、ログは退避先へ移します。退避した evidence の `log_refs` も退避先を指します。引き継ぐ evidence が参照するログは元の名前でも保持します。reporter からの再開では executor の試行を退避せず、evidence とログをそのまま使います。

## 3. deliverable指定の解決

`--deliverable <local_id>` は成果物カタログ全体から `local_id` を検索します。

| 一致件数 | 挙動                                  |
| -------- | ------------------------------------- |
| 0件      | エラー                                |
| 1件      | その成果物を対象にする                |
| 2件以上  | エラーにし、`local_id` の一意化を促す |

先頭一致や domain の暗黙選択は行いません。`local_id` はプロジェクト全体で一意にします。

## 4. 既存記録の移行

版を上げて記録の置き場や名前が変わったときの移行の手順と、段ごとの扱いを示します。

### 4.1. 移行の入口と手順

版を上げて記録の置き場や名前が変わったときは、npm で導入した specdojo の `dist/migrations/migrate-records.js` を対象リポジトリで流します（PJR-0E58）。CLI のサブコマンドではありません。project は `--project`、`SPECDOJO_PROJECT`、今のブランチの名前、設定の `current_project`、設定の先頭の project の順で選び、`.env` は読みません。

```bash
node node_modules/specdojo/dist/migrations/migrate-records.js --project <project-id> --dry-run
node node_modules/specdojo/dist/migrations/migrate-records.js --project <project-id>
```

入口は次の段を決まった順番で流します。各段は何度流しても同じ結果になり、移し終えた段は何もしません。

| 段                | 移すもの                                                                                                    | 段の詳しい扱い                                                                  |
| ----------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `run-records`     | 古い `exec/plans`・`results`・`evidence` を `runs/` へ                                                      | 「`exec/plans`・`results`・`evidence` からの移行」                              |
| `run-dirs`        | 項目 ID を繰り返す run のディレクトリ、項目 ID をそのまま名前にした run（`fixed` へ）、`JBR-` の Job の run | 「run のディレクトリ名と Job の run」                                           |
| `item-named-runs` | なし（項目 ID をそのまま名前にした run は、先の `run-dirs` 段が `fixed` へ移すため）                        | 「項目 ID をそのまま名前にした run」                                            |
| `events`          | `exec/events/` の直下の event をタスクのディレクトリへ                                                      | [[specdojo:record-event-versioning-guide\|記録のイベントの版と移行ガイド]]      |
| `record-layout`   | Job の状態・朝報告・routine の失敗・止めた記録・見張りの event                                              | 「記録の置き場と名前の移行」                                                    |
| `trial-records`   | `exec/trials/<comparison>/` の比較記録を `exec/trials/<項目 ID>/<UTC>-<乱数>/` へ                           | [[specdojo:exec-operation-guide\|exec運用ガイド]] の「同一planによるagent比較」 |

1. 同じ project を扱う全員（人・CI・別の clone）の specdojo CLI を同じ版にそろえます。古い CLI は移した後の event の名前を `exec validate --records-only` で `[event-filename]` として扱います。
2. 対象 project の `exec run`・`exec queue`・見張り（`orchestrator watch-scan`）を止め、残る exec worktree を `exec worktree remove` で片付けます。移す元は Git で追跡済みにし、作業中の差分は先に保存します。
3. `--dry-run` の JSON の `stages` で、段ごとの `moves`（元と先）・`updates`（中身を書き換えるファイル）・`missing`（plan・result の片方または両方が欠けて元の置き場に残すファイルと理由）・`skipped`（移せない記録と理由）を確かめます。各段は今の作業ツリーで見積もるため、前の段が移すと後の段の件数が変わります（`notes` に出ます）。
4. `--dry-run` を外して流します。各段を移して stage まで行い、commit はしません。`run-dirs` 段と `item-named-runs` 段は作業ツリーの rename の後に、Git で追跡していたファイルの移動と書き換えを stage します（`.gitignore` で除いたログは移すだけです）。
5. ある段が失敗したら、そこで止まります。JSON の `failed` と標準エラー出力（`blocked: stage <段> failed: ...`）に止まった段と理由が出て、終了コードは 1 です。前の段の移動は stage されたまま残るため、原因を片付けて同じコマンドを流し直します。
6. もう一度 `--dry-run` を流してどの段も `moves` と `updates` が空であることと、`specdojo exec validate --project <project-id> --records-only` が通ることを確かめます。`git status --porcelain` で 2 文字目が空白でない状態が残っていないことを確かめてから commit します。

段ごとの道具（`migrate-run-records.js`・`exec shorten-run-dirs`・`exec move-events`・`migrate-record-layout.js`・`migrate-trial-records.js`）も残しており、1 つの段だけを調べ直すときに使えます。`item-named-runs` 段は入口だけで流します。版を上げたときの移行は、段の順番を守るため入口を使います。

### 4.2. run のディレクトリ名と Job の run

`run-dirs` 段（`exec shorten-run-dirs`）は、項目 ID を繰り返す run のディレクトリを短い名前へ移します。移さなくても CLI は読めますが、パスが長いままだと Windows で clone できないことがあります。段だけを流す `exec shorten-run-dirs --dry-run` は、移す run の件数・飛ばす run・書き換える記録の件数と、runs 配下の最長のパスが何文字から何文字に縮むかを示します。

```text
[dry-run] run directories: <件数> moved, <件数> skipped; reference files updated: <件数>
files under runs/: <件数>; over 160 characters: <移す前の件数> -> <移した後の件数>
runs/ and exec/events/ path budget (before moves): <件数> files; <件数> errors; <件数> historical over-budget files excluded
empty run directories left in place: <件数>
sync branch files left unchanged (legacy references are read through): <件数>
longest path: <移す前の文字数> -> <移した後の文字数> characters
  <移した後の最長のパス>
skipped: <run のパス> (<理由>)
```

- 段だけを流したときは作業ツリーの rename だけで、Git の index は変えません。stage と commit は利用者が行います。入口から流したときは入口が stage します。
- rename なので、git の管理外のファイル（`.gitignore` で除いたログなど）も run と一緒に移ります。
- execution 配下の `*.json`・`*.jsonl`・`*.md`・`*.yaml`・`*.yml` にある `runs/<出どころ>/<項目 ID>/<run>` の参照を新しい名前へ書き換えます。ログ（`*.log`）の本文と、execution の外（個票など）の記述は変えません。
- 作業中の exec worktree が残っている項目の run と、移し先が既にある run は飛ばし、`skipped:` に理由を出します。run の実行中には流さず、worktree を片付けてから流し直します。
- ファイルの無い run のディレクトリ（途中で止まった run の残り）は移さず、`empty run directories left in place:` に件数を出します。`exec validate --records-only` は空のディレクトリを記録の欠けとして誤りにするため、中身が無いことを確かめて消してから検査します。
- Job の昔の run（`runs/job/JBR-<slug>-<ハッシュ>/` 配下の `JBR-...`・`JBR-...-review`・`attempt-<n>`）は、`jobs/runs/JBR-....json` の `job_id` と `scheduled_at` から新しい run ID を導き、`runs/job/<Job の定義の ID>/<UTC>-<識別子>[-review]/` へ移して状態の JSON も新しい run ID の名前へ改名します。記録の `id`・`task_id`・`run_id` などの ID の項目も新しい run ID に書き換え、実行したコマンドとログの本文は変えません。状態の JSON が読めない run は `skipped:` に理由を出して残します。移した後も、イベントなどに残る昔の置き場の参照は読むときに新しい置き場へ読み替えます。
- 2 回目以降は移すものがなく、何も書き換えません。

### 4.3. 項目 ID をそのまま名前にした run

`item-named-runs` 段（PJR-0E58）は、run ID がタスク ID と同じ昔の schedule の run（`runs/schedule/<タスク ID>/<タスク ID>/`）を `<UTC>-<識別子>` へ移す段です。今の入口では移すものがありません（「移行の入口と手順」の段の表を参照）。この段がすでに移した run は、次の規則の名前のまま読めます。

- 時刻は `result.md` の `started_at`（無ければ `completed_at`）を秒の UTC にします。識別子は昔の名前の SHA-256 の先頭 8 桁です。乱数も時計も使わないため、`--dry-run` と本番、何度流しても同じ名前になります。
- 対象は `register` と `schedule` の出どころです。Job の run は `run-dirs` 段が扱います。
- 参照の書き換え・stage・飛ばす run（作業中の exec worktree、移す先が既にある run）と専用ブランチの範囲の扱いは `run-dirs` 段と同じです。`result.md` が無い、または時刻が読めない run は `skipped` に理由を出して残します。
- 昔の名前のパス（イベントに残る参照など）は、読むときに移した先へ読み替えます。タスク ID を run ID にした読み出し（`taskRecordPaths` など）も移した先を返します。

### 4.4. 専用ブランチを有効にした project

登録簿の専用ブランチ（`sync`）を有効にした project では、専用ブランチの範囲のファイル（`execution/exec/events/` の exec のイベント）を統合ブランチで変えると `register-branch-guard` が commit を止めます。そのため入口は、今のブランチで段を分けます（PJR-0E58）。

- 統合ブランチ（`project/<project-id>/develop` など）では `events` 以外の段を流します。`events` 段に移すものがあれば、残っている移動を `moves` に、event の専用ブランチの名前と手順（`steps`）を `deferred` に出します。
- event の専用ブランチの worktree では、`events` 段だけを移して stage し、ほかの段は `deferred` で統合ブランチを示します。
- `run-dirs` 段はイベントの中の参照を書き換えず、件数を `notes` の `sync branch files left unchanged` に出します。イベントに残る古い置き場の参照（`pipeline_state_ref`・`evidence_ref` など）は読むときに新しい置き場へ読み替えるため、`exec run` の再開・`exec status`・`exec watch` は移す前後とも読めます。

手順は次のとおりです。

1. `exec run`・`exec cycle`・予約の列が走っていないことを確かめ、残っている exec worktree を片付けます。専用ブランチの worktree へ event を書く run も止めたままにします。
2. 統合ブランチで `--dry-run` を流し、段ごとの件数と `events` 段の `deferred` の手順を確かめます。本番を流して commit し、push します。
3. event の専用ブランチの worktree で、統合ブランチの入口のパスを指して流します（例: `node <統合ブランチの作業ツリー>/node_modules/specdojo/dist/migrations/migrate-records.js --project <project-id>`）。`deferred` の手順にはそのパスが出ます。worktree は `git worktree list` で探し、無ければ `specdojo register branch-refresh --project <project-id> --sync exec-events` で用意します。
4. その worktree で commit し、`specdojo register branch-push --project <project-id> --sync exec-events` で送ります。統合ブランチで `specdojo register branch-merge --project <project-id>` を流して取り込みます。
5. 統合ブランチで `specdojo exec validate --project <project-id> --records-only` と、もう一度 `--dry-run` を流し、移すものが 0 件で `deferred` の段が無いことを確かめます。

手順 3 の代わりに、統合ブランチで `specdojo exec move-events --project <project-id>` を流しても、専用ブランチの worktree で移して stage します。worktree が無いときと rebase が止まっているときは、何も移さずに終了コード 1 で止まります。詳しくは [[specdojo:record-event-versioning-guide|記録のイベントの版と移行ガイド]] の「昔の置き場から移す」を参照してください。

### 4.5. `exec/plans`・`results`・`evidence` からの移行

項目 ID を繰り返す配置より前の旧配置（`exec/plans/`・`exec/results/`・`exec/evidence/`）の記録は、CLI の通常の探索では使いません。移行コマンド `exec migrate-records` は 0.10.0 で削除しました。移さない場合の制約は次のとおりです。

- `exec run --register ... --resume` と schedule の executor 再開は、`runs/` 内の checkpoint を候補にするため旧 `exec/evidence/` の run を発見しません。schedule の通常実行・統合再開も、plan・result の通常の探索では旧配置を参照しません。保存済みイベントや checkpoint の明示的なパス参照を読む経路はありますが、旧配置を自動探索する互換機能ではありません。
- `specdojo build --only dashboard` の実行記録一覧と plan・result 件数には、旧配置の記録が含まれません。`exec archive` や task ID からの plan・result の取得も `runs/` のみを探索します。
- `specdojo build --only register` は個票とイベントから派生ビューを作り、旧記録の探索やリンクの移行はしません。個票にある既存リンクは元ファイルが残れば利用できますが、検査の成功によって補完・更新されることはありません。

読み取りの対象に戻すときは、`run-records` 段（`dist/migrations/migrate-run-records.js`）で `runs/` へ移します。段の扱いは次のとおりです。

- 行き先の衝突、対象の worktree、書けない Git index、未追跡の移行元、判定できない記録（`skipped`）があれば段が失敗して止まります。`skipped` があれば名前・Frontmatter・checkpoint の不整合を確認し、もう一度試します。
- 全体の事前確認の後、`git mv` で `runs/<出どころ>/<項目>/<run>/` へ移し、参照を書き換えたファイルも `git add` で stage します。run 名は本体と同じ短い名前です。plan/result は checkpoint の明示的な参照を優先し、共有される組は最も新しい checkpoint に寄せ、同じ組の古い checkpoint の evidence は別の run として移します。一意に結び付かない組は元のファイル名の stem を run 名として残します。
- 移した記録は `specdojo build --only dashboard --project <project-id>` の実行記録の一覧でも確かめられます。

JSON の参照フィールドと `log_refs` 内の `path`、plan/result の Frontmatter の参照、job run の参照を移動先へ書き換えます。共通規約の旧相対リンクも移動先に合わせます。ID、本文、ログ、変更履歴の `changes[].path`、exec のイベント、登録簿の既存リンクは書き換えません。必要な既存リンクは差分確認時に直してください。

`missing` は、項目と run は決まったものの plan または result が欠けている組と、どのそろった組にも結び付かない evidence だけの組（例: `integrate.log` だけの run。`missing` は `plan-and-result`）です。evidence だけの組を `runs/` へ移すと、plan・result・evidence の欠けとして `exec validate --records-only` が止まるためです（PJR-0E58）。`missing` に属するファイル（残っている plan または result と、結び付く evidence）は `moves` と `updates` から外し、旧配置のまま残します。JSON の `missing` には、`stem`・欠けた種別（`missing`）・旧配置に残したファイル一覧（`files`）・残した理由（`reason`）を出力します。`--dry-run` と本実行で同じ `moves`・`updates`・`missing` を示します。欠けた記録は作らず、他のそろった組の移動は止めません。

旧配置は `exec validate --records-only` の検査対象外のため、欠けた組を旧配置に残したまま本実行しても、移した先の配置検査は通ります。再実行時の `--dry-run` では `moves` が空になり、旧配置に残した組だけが引き続き `missing` に出ます。

`missing` が出た場合は、次のいずれかで扱います。

- そのまま旧配置に残す: 他のそろった組だけを本実行で移します。旧配置に残した記録は通常の一覧に出ない制約が続きます。
- Git の履歴や元の worktree に欠けた記録が残っている場合: 実物を元の置き場に復元して追跡対象にし、もう一度 `--dry-run` で `moves` に入ったことを確認してから移します。欠落を隠すために plan を作ったり、`execution: human` に変えたりしません。

result だけの `execution: human` 記録は `missing` にせずそのまま移します。移した先での扱いは「配置の検査」を参照してください。事前確認後にディスク障害などで止まった場合は、表示された一覧と Git の差分を確認してから復旧します。

### 4.6. npm tarball からの導入確認（オーケストレーター）

移行の道具を変えたときは、変更したソースのリポジトリで pack し、空の一時リポジトリへ導入します。build によって `dist/migrations/` が生成され、npm の `files` に含まれることを確かめる手順です。

```bash
# specdojo のソースのリポジトリで実行
pack_dir=$(mktemp -d)
npm pack --pack-destination "$pack_dir"
check_dir=$(mktemp -d)
cd "$check_dir"
git init
npm init -y
npm install --ignore-scripts "$pack_dir"/specdojo-*.tgz
mkdir -p .specdojo execution/exec/plans execution/exec/results
node -e 'require("node:fs").writeFileSync(".specdojo/specdojo.config.json", JSON.stringify({version:1,current_project:"smoke",projects:{smoke:{execution_path:"execution"}}}))'
printf '%s\n' '---' 'specdojo:' '  task_id: PJR-AB12' '---' 'plan' > execution/exec/plans/pjr-ab12-20260901T120000Z-a1-plan.md
printf '%s\n' '---' 'specdojo:' '  task_id: PJR-AB12' '---' 'result' > execution/exec/results/pjr-ab12-20260901T120000Z-a1-result.md
git add .specdojo execution
node node_modules/specdojo/dist/migrations/migrate-records.js --help
node node_modules/specdojo/dist/migrations/migrate-records.js --dry-run
git diff --cached --name-only
node node_modules/specdojo/dist/migrations/migrate-records.js --project smoke
npx specdojo exec validate --project smoke --records-only
node node_modules/specdojo/dist/migrations/migrate-records.js --dry-run
```

最初の `--dry-run` は `run-records` 段に 2 ファイルの移動を表示し、元のファイルと index を保ちます。本実行後は `execution/runs/register/PJR-AB12/20260901T120000Z-a1/` に plan/result があり、配置検査が通り、最後の `--dry-run` でどの段も `moves` が空になることを確認します。一時リポジトリは確認後に片付けます。

### 4.7. 記録の置き場と名前の移行

「記録の置き場と名前の一覧」の昔の置き場の記録は、`record-layout` 段（`dist/migrations/migrate-record-layout.js`）で新しい置き場へ移します。

- 入口の JSON では、`watch-events.jsonl` から分けるファイルも `moves` に 1 件ずつ出ます（段だけを流したときは `splits`）。移す先が既にあれば段が失敗して止まります。
- 追跡済みの記録は `git mv`、追跡していない記録は rename で移し、移した先を `git add` します。`watch-events.jsonl` は 1 件ずつのファイルに分けて stage し、元を `git rm` します。
- `JBR-` の Job の run の状態は `run-dirs` 段が新しい run ID へ改名してから移すため、この段だけを先に流すと `skipped` に出て残ります。
- 朝報告は名前だけを変え、文書の id は移す前の値を保ちます（ファイル名を変えても id は変えないため、wikilink が切れません）。日付だけの watch-scan の朝報告は、設定の `run.register_date_timezone` の時間帯でその日の始まりを UTC にします。
- routine の失敗は `run_id` をファイル名に合わせます。乱数は移す元のパスのハッシュから決めるため、`--dry-run` と本番で同じ名前になります。
- `watch-events.jsonl` に読めない行があれば分けずに残し、`skipped` に行番号を出します。
- ログ・evidence・個票の本文に残る昔のパスと文書 id は書き換えません。

### 4.8. リポジトリを分けるときのカタログと grade の結果

リポジトリを分ける日は、版を上げる移行とは別に、カタログのプロダクト文書のパスと grade の結果の置き場を `catalog rewrite-repo-paths` で一度に直します（PJR-8FC9）。`repos` の宣言、`--map` の書き方、`--dry-run` の見方、対象外の記録は [[specdojo:command-reference-deliverables|CLIコマンドリファレンス（成果物と計画）]] の「catalog / deliverable」を参照してください。流した後は、`specdojo catalog validate --project <project-id>` が通ることを確かめてから commit します。

### 4.9. ログと計測を Git の管理から外す

0.23.1 から、実行のログ（`*.log`）と計測（`parent-validation-metrics.jsonl`）は commit に入りません。それより前の版で commit したログは追跡されたまま残るため、外すときは次の順に進めます。移さなくても、新しい run のログは commit に入りません。

1. 動いている run と、止まったまま worktree が残っている run を終わらせます。残した exec branch を後から統合すると、管理から外したログと衝突することがあります。
2. `specdojo config init --dry-run` で足される行を確かめ、`specdojo config init` で `.gitignore` に足します。
3. 外すファイルの一覧を確かめてから、管理から外して commit します。このリポジトリの手元のファイルは残ります。
4. ほかの clone と作業ツリーでは、この commit を取り込むと、追跡していたログのファイルが消えます。手元に要るログは、取り込む前にリポジトリの外へ写します。

```bash
git ls-files -ci --exclude-standard -- '<execution_path>/*.log' '<execution_path>/*parent-validation-metrics.jsonl'
git ls-files -ci --exclude-standard -z -- '<execution_path>/*.log' '<execution_path>/*parent-validation-metrics.jsonl' | xargs -0 -r git rm --cached --quiet
git add .gitignore
git commit -m "chore: 実行のログと計測を Git の管理から外す"
```

過去の commit は書き換えません。外した後も、`git show <外す前の commit>:<パス>` で読めます。

## 5. 生成とテンプレート

どの操作が plan / result を生成するか、`mode` / `approach` に応じたテンプレートの選び方を示します。

### 5.1. 生成ルール

| 操作                                                                                 | plan                                          | result                                                                      | 状態event                                    |
| ------------------------------------------------------------------------------------ | --------------------------------------------- | --------------------------------------------------------------------------- | -------------------------------------------- |
| `exec plan --task`                                                                   | `fixed` の run に生成し、既にあれば上書きする | 生成しない                                                                  | 変更しない                                   |
| `exec plan --deliverable`・`exec plan --register`                                    | 新しい run に生成する                         | 生成しない                                                                  | 変更しない                                   |
| `exec claim`                                                                         | 生成しない                                    | scaffold 生成する                                                           | `claim` を記録する                           |
| `exec run --task`・`exec run --deliverable`                                          | 新しい run に生成する                         | scaffold 生成し、終了コードで status 更新                                   | 変更しない                                   |
| `exec run --task` に `--track-state` か `--worktree` を付けた実行、`exec run --auto` | 新しい run に生成する                         | scaffold 生成し、終了コードで status 更新                                   | `claim` / `complete` / `block` を記録する    |
| `exec run --register`                                                                | 新しい run に生成する                         | scaffold 生成し、終了コードで status 更新                                   | 変更しない。状態は登録簿の event に記録する  |
| `exec run --job`                                                                     | Job の run に生成する                         | scaffold 生成し、終了コードで status 更新                                   | 変更しない。状態は `job-run.json` に記録する |
| `exec run --plan`                                                                    | 既存 plan を使う                              | plan と同じ run の `result.md` に scaffold 生成し、終了コードで status 更新 | 変更しない                                   |
| `exec resume`                                                                        | 同じ run の plan を使う                       | 同じ run の result を使い、終了コードで status 更新                         | `unblock` / `complete` / `block` を記録する  |
| `exec reopen`                                                                        | 変更しない                                    | 変更しない                                                                  | `reopen` を記録する                          |
| `exec refresh`                                                                       | 生成しない                                    | 生成しない                                                                  | 変更しない                                   |

登録簿の項目の再開は `exec resume` ではなく `exec run --register <PJR-ID> --worktree --resume` で行い、同じ run の plan と result を使います。

`exec refresh` は state、Ready、CPM などの `generated/` 更新に専念し、plan は生成・削除しません。agent タスクの plan は `exec plan` / `exec run` でオンデマンド生成します。`execution: human` のタスクは plan を持たず（`exec plan` はエラーになります）、`exec claim` が生成する result を使います。

### 5.2. planテンプレート

plan は `mode` / `approach` に応じたテンプレートから生成します。
plan の構造と生成規則は schema・本ガイド・各テンプレートを正本とするため、生成する Frontmatter の `rulebook` は `none` とします。
これらは `docs/ja/specdojo/exec-templates/` に置く実行基盤の内部テンプレートであり、`docs/ja/specdojo/templates/` に置く成果物テンプレートとは別に管理します。

| `mode`   | `approach` の指定なし | `approach` が指定済み        |
| -------- | --------------------- | ---------------------------- |
| `edit`   | `xep-template.md`     | `xep-<approach>-template.md` |
| `review` | `xrp-template.md`     | `xrp-<approach>-template.md` |

`approach` 別のテンプレートが存在しない場合は、同じ `mode` の指定なしのテンプレートにフォールバックします。`approach` ごとのテンプレートの有無は [[specdojo:approach-reference|approach リファレンス]] を参照してください。

共通規約は `xp-common-conventions-template.md`（edit / review 共通）と、`mode` に対応する `xep-common-conventions-template.md`（edit 専用）または `xrp-common-conventions-template.md`（review 専用）を組み合わせます。接頭辞の `x` は exec、`p` は plan、`e` / `r` は edit / review を表します。各ファイルの `plan-essentials` マーカー間を plan の `_COMMON_CONVENTIONS_` 位置へ順に展開し、規約の詳細を読む案内には両ファイルのパスを載せます。マーカーのないローカル断片は全文を展開します。grade の plan はこれらの規約を使いません。

保存する plan では、末尾に展開済みの共通規約を `` `共通規約 sha256:<内容のハッシュ>` `<リポジトリルートからのパス>` `` の形で記録します。設定の `output_locale` が `en` のときは、`共通規約` の代わりに `Common conventions` と書きます。読むときは、設定によらずどちらの語も受け付けます。規約本体は `<execution_path>/conventions/<SHA-256>.txt` に版ごとに一度だけ、整形で内容が変わらないようプレーンテキストで保存します。

plan を編集・移動するときは次を守ってください。

- plan に指示を追記するときは、この参照より前に置きます。
- 別 checkout で使うときは、規約ファイルも同じルート相対パスに引き継ぎます。
- 末尾に `[共通規約 sha256:<内容のハッシュ>](<plan からの相対パス>)` を持つ旧形式の plan を移す場合は、plan からの相対参照を維持します。

規約は次のように読み書きされます。

- 版は mode・schema の解決後の本文（末尾の改行を含む）から計算します。規約本文の資源への参照は次の表の記法で書くため、端末の絶対パスや SpecDojo の導入のしかたで版が変わりません。
- agent と reporter へ渡す前に保存した版を復元するため、テンプレートの更新後や再開時も当時の規約が届きます。`exec run --plan` と `agent run --plan` も同じです。
- 復元するのは末尾の独立した段落の参照だけで、個票から転記した本文やコードブロックの例は読み取りません。規約を埋め込んだ既存 plan と旧形式の plan もそのまま読めます。
- 参照先が欠けている場合やハッシュが一致しない場合は、版とパスを示すエラーで停止します。

| 記法              | 指す場所                                                        | 使う場面                                                                                  |
| ----------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `docs/<path>`     | 利用リポジトリのルートからのパス                                | eject した資源。SpecDojo 自身のリポジトリで実行するときの資源                             |
| `<repo>:<path>`   | `repos` で宣言したリポジトリ（例: `cli:`）のルートからのパス    | 宣言したリポジトリの作業版の型（rulebook・sample など）。型を編集の対象にする plan の参照 |
| `specdojo:<path>` | SpecDojo のパッケージの中のパス（パッケージのルートからのパス） | 実行中の CLI のパッケージに同梱した資源                                                   |

exec のテンプレート（`docs/ja/specdojo/exec-templates/`）と言語共通の schema（`docs/specdojo/schemas/`）は CLI の版と対になるため、eject したものが無ければ、宣言したリポジトリの作業版ではなく実行中の CLI のパッケージから読みます。

`specdojo:<path>` を agent と reporter へ渡す形は、作業ディレクトリ（worktree を含む）の `node_modules/specdojo/<path>` の中身で決まります。

| `node_modules/specdojo/<path>` の中身                                                           | 渡す形                                                                                                |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 実行中の CLI の同じファイルと同じ（npm link・pnpm の symlink、worktree が引き継いだ写しを含む） | `node_modules/specdojo/<path>` に直したパス                                                           |
| 違う、または無い（npx・global を含む）                                                          | `specdojo:<path>` の表記のまま。実行中の CLI のファイルの本文を、文面の末尾の「参照先の本文」に載せる |

- `specdojo:<path>` には `node_modules` や絶対パスを書きません。PC やフォルダ名に依存する絶対パスは agent と reporter にも渡しません。
- commit される規約の写しは `specdojo:<path>` のまま保存します。`cli:<path>` や `docs/<path>` で書いた既存の版は、そのまま読みます。
- `[[specdojo:<id>]]` の wikilink は文書 ID の参照で、この記法とは別です。

human の確定手順は [[specdojo:exec-human-finalize-recipe|Human Finalize 実行レシピ]]、共通規約は [[specdojo:exec-human-finalize-standard|Human Finalize 実行標準]]を正本とし、human result から参照します。

register のカタログなしの成果物 plan は、個票の `target_path`・`target_rulebook` または既存文書の索引と frontmatter から対象を解決します。カタログの `done_criteria` がないことを明記し、個票の完了条件と rulebook を使います。`bootstrap` は未作成 kata の ID・パスと参照宣言の指示、`finalize`・`bootstrap-finalize` は既存成果物の確認チェック表と確定対象を plan に載せます。実 agent は `status: ready` への昇格を行いません。対象と起票の条件は [[specdojo:command-reference-register]] を参照してください。

`approach: retrofit` では、対象成果物の DCT エントリに宣言された `evidence_refs` を edit / review plan の「実装エビデンス」へ展開します。カタログ経由で `evidence_refs` がない場合は plan 生成をエラーにします。カタログなしでは実装の調査パスを個票に明記して調査入力とします。実装エビデンスは調査入力であり、frontmatter の `targets` には追加しません。実行者は実際に参照したパス、抽出した現在動作、成果物との一致・乖離、未確認範囲を result に記録します。

`draft`・`fully-guided`・`recipe-guided` の edit plan にも `evidence_refs` を読み取り専用で展開します。未指定・カタログなしでは「なし」と示し、生成を拒否しません。これらの plan の `depends_on` は、既存文書を wikilink、未作成文書をインラインコードと「未作成」で表示します。未作成の依存の内容は推測せず `_TODO_` / `_ASSUMPTION_` として残し、存在しないことだけを理由に実行を止めません。`condense` など他 approach と review の plan は従来のままです。

型の扱いは [[specdojo:ryu-guide|流（進め方）ガイド]] を参照します。

#### 5.2.1. condense の記録

`condense` は既存の 1 文書を対象とする edit で、標準フローでは磨き込みの後・review の前に置きます。plan は `xep-condense-template.md`、result は `xer-condense-template.md` を使います。判定基準は [[specdojo:pm-review-viewpoints]] の `vp-arc-conciseness` とし、判断に要る背景・制約・例外・完了条件と意味を維持します。

result の `specdojo.condense_records` は修正・保持の記録のリストです。候補がなければ `[]` とし、変更不要の理由を本文へ書きます。各要素は次の 5 項目を持ち、本文の「修正・保持の記録」の表と 1 対 1 に対応します。

| 項目       | 内容                                                                                                                                                            |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `location` | 修正前の成果物の見出し・行・引用                                                                                                                                |
| `category` | `repetition`（繰り返し）、`table-prose`（表と本文）、`figure-prose`（図をなぞる文）、`unneeded-background`（不要な背景）、`canonical-restatement`（正本の再掲） |
| `action`   | `delete`（削る）、`merge`（まとめる）、`reference`（参照）、`retain`（残す）                                                                                    |
| `reason`   | 意味を保った根拠、または残した理由                                                                                                                              |
| `cause`    | `FindingCause`: `{"type":"document"}`、または `{"type":"kata","kind":"recipe","location":"根拠の箇所"}`。`kind` は rulebook / recipe / sample / template        |

Kata が原因とするのは、宣言された Kata の箇所を示せる場合だけです。schema は `condense-records.schema.yaml` から共通の `finding-cause.schema.yaml` を参照します。pipeline executor は最終 evidence に `condense_records` を出し、runner が検証済みの同じリストを frontmatter と表へ転記します。reporter の要約によって省略・変更しません。executor が `condense_records` を出さない、または形式が正しくない場合は、reporter を起動せず executor の段の失敗として止めます（[[specdojo:exec-outcome-guide|exec結果の判定・再開ガイド]] の「未完了として止める条件」を参照）。通常の識別項目は scaffold と照合し、`condense_records` は記録用の可変項目として検証します。完了・block などの状態更新後も記録を保持します。

Kata の手入れ plan は成果物ごとの最新の完了済み `condense` result から Kata が原因の記録を展開します。成果物が宣言する rulebook から辿れる対象 Kata と原因の種類が一致する記録に限り、grade 由来とは出どころを区別します。

### 5.3. resultテンプレート

result テンプレートも plan と同じ `docs/ja/specdojo/exec-templates/` 配下に置きます。

| 条件                                                  | 代表テンプレート                           |
| ----------------------------------------------------- | ------------------------------------------ |
| `mode: edit`                                          | `xer-template.md`                          |
| `mode: review`                                        | `xrr-template.md`                          |
| `mode: edit` + `approach: finalize`                   | `xer-human-finalize-template.md`           |
| `mode: edit` + `approach: bootstrap-finalize`         | `xer-human-bootstrap-finalize-template.md` |
| `mode: edit` + `approach: condense`                   | `xer-condense-template.md`                 |
| `mode: edit` + `approach: cross-deliverable-dedup`    | `xer-cross-deliverable-dedup-template.md`  |
| `mode: edit` + `approach: cross-deliverable-check`    | `xer-cross-deliverable-check-template.md`  |
| `mode: edit` + `execution: human` + `approach: draft` | `xer-human-draft-template.md`              |

result の `status` は、個々の実行試行がどの状態にあるかを表します。

| status        | 意味                                                  | 対応要否                                 |
| ------------- | ----------------------------------------------------- | ---------------------------------------- |
| `in_progress` | scaffold が作成され、実行中の試行                     | 実行終了を待つ                           |
| `complete`    | 正常終了し、完了記録になった試行                      | なし                                     |
| `blocked`     | 障害や未充足条件によって停止した試行                  | 理由を解消して再開または再実行する       |
| `superseded`  | 後続の新しい run に置き換えられ、破棄された先行の試行 | なし。履歴として保持し、再開対象にしない |

runner は一意名の新しい result を scaffold するとき、同じ `task_id` を持つ先行 result のうち `in_progress` または `blocked` のものを `superseded` へ更新します。`completed_at` には後続 run の開始時刻を記録し、先行 result の `block_reason` は除去します。`complete` の result は完了記録として変更しません。同じ run を続ける `exec resume` は新しい result を作らないため、この遷移の対象外です。

`exec status` が表示・集計する Schedule の `doing` / `blocked` などは event log から導出するタスク状態であり、result の status とは別です。このため、履歴上の `superseded` result が実行中件数や対応待ちの blocked 件数へ加算されることはありません。

review plan には、catalog の `done_criteria` と review 前段で得た grade の評価結果を焼き込みます。review result は観点を再評価する欄を持たず、`評価結果の確認`、`判断根拠`、`未充足事項・改善指示`、`approach` に応じた確認、6値の `verdict` を記録します。`finalize` / `bootstrap-finalize` の result には、`done_criteria` の確認チェックリスト（roles / viewpoint 注記付き）と確定対象（`status` を `ready` へ昇格する対象）のチェックリストを焼き込みます。human result は `execution: human` と `targets` を持ち、`plan_ref` を持ちません。確定手順・確認対象・確認記録・確定判断を result 側へ一元化し、恒久記録として残します。

既に result が存在する場合は上書きせず、既存ファイルを使います。エージェントや人は result に実行内容、検証結果、残課題を記録します。

agent の終了コードが 0 でも、result 本文の必須プレースホルダが残っている場合は runner が block として扱います。runner は agent 起動前の scaffold も保持し、終了時の `specdojo` frontmatter について必須項目が非空であることと、キー・値が scaffold と一致することを確認します。frontmatter の欠落、改名、値の改変、独自項目への置換がある場合も block とし、commit・merge・complete へ進めません。YAML の引用符やキー順など、パース後の値を変えない表記上の変更は一致として扱います。

worktree を再利用する `exec resume` では、再開直前の worktree result をその試行の厳密な比較基準にします。rate-limit 後に runner が付けた `status: blocked`、`completed_at`、`block_reason` は元 scaffold との差分として許容しますが、元 scaffold との不変項目の照合も継続します。このため、正常な lifecycle 遷移は frontmatter 改変と誤判定せず、前回試行から持ち越された識別情報や固定値の破壊は再開後も block します。

## 6. アーカイブと再実行

完了済み plan の扱いと、完了済み task をやり直したときの記録を示します。

### 6.1. アーカイブ

実行記録は通常の run ディレクトリにそのまま残るため、保存の操作は不要です。`exec archive`（`--delete` なし）と `exec run --archive-on-success` は非推奨です。引き続き受け付けますが、無作用であることと、指定しなくても記録が run ディレクトリに残ることを警告します。`exec complete` や `exec run --track-state` の成功時も保存先は変わりません。

不要な plan は `exec archive --delete` で従来どおり削除でき、非推奨の警告は出ません。result は実行記録として残ります。記録の保管期間は変わりません。

### 6.2. 再実行

完了済み task をやり直すと、`exec run` は新しい run の plan / result を作ります。`exec plan --task` の plan は流し直すと上書きされるため（「run ID」を参照）、指示を書き足した plan を残す場合は、流し直す前に commit してください。

軽量の再実行と、`reopen` で完了判定を取り消してから `claim`・`run`・`complete` をやり直す手順、`reopen` の条件は [[specdojo:exec-operation-guide|exec運用ガイド]] の「完了済みタスクをtodoに戻す」「完了済みタスクの再実行」を正本とします。

### 6.3. 閉じた項目のログと計測の削除

`exec run` は開始時に、閉じてから 7 日以上たった run の、手元のログ（`*.log`）と計測（`parent-validation-metrics.jsonl`）を消し、消した件数を表示します。ほかの記録と `job-run.json` は残ります。`--dry-run` では消しません。

| 対象                         | 日数を数え始める時点                                      |
| ---------------------------- | --------------------------------------------------------- |
| register の項目              | 状態が `done`・`decided`・`rejected` になった時点         |
| schedule のタスク            | `complete`（または `cancel`）の時点                       |
| job の run                   | run が終わった時点                                        |
| trial（`exec/trials/` 配下） | 比べた項目が閉じた時点（項目は上の register か schedule） |

次のログは残します。

- Git が追跡しているファイル
- 閉じていない項目（`deferred` を含む）と、実行中の job の run
- `pipeline-state.json` の段が `running`・`failed`・`blocked`・`rate_limited` のまま止まっている run
- 作業ツリーが残っている項目と run

`exec run --job` は job の run だけを片付けます。`--deliverable` と `--plan` の実行、`SPECDOJO_SCHEDULE_PATH` でパスを直接指定した実行では消しません。

日数は `projects.<project-id>.run.log_retention_days` で変えます。`false` にすると消しません。

```json
{ "run": { "log_retention_days": 30 } }
```

### 6.4. 閉じた項目の記録をツリーから外す

plan・result・evidence などの記録は、期限が来ても自動では消えません。記録が増えて検索や checkout の負担になったときは、人が `exec records prune` を呼び、閉じて指定した日数がたった項目の記録を、作業ツリーと Git の追跡から外します。外した記録は Git の履歴に残ります。

次の順に進めます。

1. 実行中の `exec run` がないことを確かめる。専用ブランチを有効にした project では、登録簿とイベントの専用ブランチを先に取り込む。プロダクトのリポジトリを変えた記録があるときは、そのリポジトリを統合ブランチで checkout しておく。
2. `--dry-run` で、外す項目とファイルの件数、残す項目とその理由を見る。
3. 同じ日数で実行する。外した記録は stage されるが、commit はされない。
4. `git diff --cached --stat` で外したものを確かめ、人が commit する。

```sh
specdojo exec records prune --project prj-0001 --older-than 90 --dry-run
specdojo exec records prune --project prj-0001 --older-than 90
```

commit の前に取りやめるときは、`git restore --staged --worktree -- <外した記録のパス>` で戻します。

外す単位は register の項目と schedule のタスクで、項目の run をまとめて外します。日数を数え始める時点は「閉じた項目のログと計測の削除」と同じです。次の項目は残し、理由を示します。

| 残す項目                                             | 示す理由                                             |
| ---------------------------------------------------- | ---------------------------------------------------- |
| 閉じていない（`deferred` を含む）                    | `not closed`                                         |
| 閉じた時刻の記録がない                               | `no closing time is recorded`                        |
| 閉じた時刻を読めない                                 | `closing time cannot be read (...)`                  |
| 閉じてから指定した日数がたっていない                 | `closed less than N day(s) ago`                      |
| 専用ブランチに、まだ取り込んでいない新しい記帳がある | `newer bookkeeping on a sync branch is not taken in` |
| 作業ツリーが残っている                               | `a worktree remains`                                 |
| commit していない変更がある                          | `uncommitted changes`                                |
| 読めない記録がある                                   | `a record cannot be read`                            |
| 最新の run が止まっていて再開できる                  | `a stopped run can be resumed`                       |
| 今ある文書を最後に書いた run を持つ                  | `last recorded writer of a document that exists`     |
| 書き換えたリポジトリが手元になく、確かめられない     | `changed a repository that is not available here`    |
| 文書ごとの最新の condense の結果を持つ               | `latest condense result of a document`               |

「今ある文書」は、採点の対象になる Markdown と YAML です。登録簿の個票と実行の記録は、どの run も書き、採点もしないため数えません。採点は書き手を evidence から探すため、この記録を残せば、外した後も採点の対象になる文書の書き手は変わりません。

job・trial・CBT の記録、`exec/events/`、`grade/` は対象にしません。Git が追跡しない手元のログと計測は残り、「閉じた項目のログと計測の削除」の期限で消えます。

記録を外すと、次のことが変わります。

- ダッシュボードの実行の一覧と件数から、外した run が消える。
- `exec handoff apply` は、外した項目の result を見つけられない。必要な引き継ぎは外す前に反映する。
- 外した plan・result への wikilink は、リンクにならず文字のまま表示される。イベントが持つ記録のパスも、今のツリーでは開けない。
- 履歴に残るため、`.git` の大きさは減らない。

外した記録は、Git の履歴から読みます。記録のパスで commit を探し、外した commit の一つ前の版を開きます。

```sh
git log --oneline -- docs/ja/projects/prj-0001/execution/runs/register/<item>
git ls-tree -r --name-only <外した commit>^ -- docs/ja/projects/prj-0001/execution/runs/register/<item>
git show <外した commit>^:docs/ja/projects/prj-0001/execution/runs/register/<item>/<run>/result.md
```

ツリーへ戻すときは、`git restore --source=<外した commit>^ -- <パス>` を使います。
