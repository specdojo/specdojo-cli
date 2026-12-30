---
specdojo:
  id: specdojo:record-event-versioning-guide
  type: guide
  status: draft
  based_on:
    - specdojo:exec-operation-guide
    - specdojo:register-operation-guide
    - specdojo:command-reference
---

# 記録のイベントの版と移行ガイド

Record Event Versioning Guide

exec のイベントと登録簿の event について、形の正本と検査、v1 のうちに残す昔の形の読み替え、版（`v`）を上げるときの移行の道、記録を別のリポジトリへ移す前後の照合の仕方を説明します。実行証跡（`evidence.json`）と段の状態（`pipeline-state.json`）の版（`schema_version`）、予約の列（`exec queue`）の記録の版（`version`）については、上げるときの決まりを説明します。

**対象読者**

- SpecDojo の CLI でイベント・証跡・段の状態・予約の列の形を変える開発者、記録を別のリポジトリへ移す運用者

**この文書で分かること**

- イベントの形の正本と検査のコマンド、v1 で読み替えている昔の形、版を上げるときに残す読み替えの範囲・移行の道具・移行のお知らせ、移す前後でイベントの件数と内容を照合する手順、証跡・段の状態・予約の列の版を上げる条件と古い記録の扱い

**次に読む文書**

- イベントの保存粒度と状態遷移は [[specdojo:exec-operation-guide|exec運用ガイド]]、登録簿の event は [[specdojo:register-operation-guide|登録簿運用ガイド]] を参照してください。
- 移行のお知らせの定義とコマンドは [[specdojo:command-reference-setup|CLIコマンドリファレンス（導入と設定）]] の `移行のお知らせ（notice）` を参照してください。

## 1. 対象の記録と形の正本

| 記録            | 置き場                                                                                                               | 版                  | 形の正本                                               | 検査                                                                                                |
| --------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| exec のイベント | `<execution_path>/exec/events/<task_id>/*.json`（1 event 1 ファイル）                                                | `v: 1`              | `docs/specdojo/schemas/v1/exec-event.schema.yaml`      | `specdojo exec validate --records-only`（`--commit <rev>` は commit の tree）                       |
| 登録簿の event  | `<project_register_path>/events/pjr-XXXX.yaml`（項目ごとの配列）                                                     | `v: 1`              | `docs/specdojo/schemas/v1/register-events.schema.yaml` | `register branch-check`・`build --only register`、ファイル先頭の modeline による schema 検査        |
| 実行証跡        | `<execution_path>/runs/<origin>/<item>/<run>/evidence.json`（前の試行の控え `evidence.attempt-<n>.json` も同じ形）   | `schema_version: 1` | `docs/specdojo/schemas/v1/exec-evidence.schema.yaml`   | 再開と統合のときの CLI の読み込み（版と主なキーだけ）                                               |
| 段の状態        | `<execution_path>/runs/<origin>/<item>/<run>/pipeline-state.json`（控え `pipeline-state.attempt-<n>.json` も同じ形） | `schema_version: 1` | `docs/specdojo/schemas/v1/pipeline-state.schema.yaml`  | 再開と統合のときの CLI の読み込み、SpecDojo のリポジトリの `npm run validate:schema:pipeline-state` |
| 予約の列        | `<execution_path>/queues/<queue-id>.json`（1 つの列 1 ファイル）                                                     | `version: 1`        | `src/exec/queue.ts` の `QueueRecord`（schema は無い）  | `exec queue`・`exec status` などの CLI の読み込み（`src/exec/queue.ts` の `parseQueueRecord`）      |

- `schemas/v1/` の `v1` は schema 群の版で、イベントの `v` や証跡・段の状態の `schema_version` とは別に数えます。記録の版を上げても、同じ schema ファイルの中で版ごとの形を分けます（「版を上げるときの移行の道」「証跡と段の状態の版を上げるときの決まり」を参照）。
- `exec validate --records-only` は、exec のイベントごとに schema の違反を `[invalid-event]`、ファイル名の違反を `[event-filename]` として終了コード 1 で報告します。CI の Check execution record layout と pre-push の検査（`--commit`）も同じ検査を通ります。

### 1.1. exec のイベントの置き場とファイル名

イベントは `exec/events/<task_id>/<ts>-<random>.json` に置きます（PJR-G2CC）。実行記録の `runs/<出どころ>/<項目 ID>/<UTC>-<乱数>/` と同じく、項目のディレクトリの下に時刻と乱数を並べます。`by` と `type` はファイルの中身だけに持ち、名前に入れません。`exec/events/` からのパスがイベントの識別子になり、照合にも使います。

- `<task_id>` は空白を `-`、`A-Za-z0-9._-` 以外を `_` に置き換え、80 文字までに切ります。
- `<ts>` は `ts` から `-` と `:` を除いた値（例: `20261201T165439Z`）です。
- `<random>` は小文字の 16 進 8 桁です。同じ名前が既にあれば `-1`、`-2` と続けます。

1 つのタスクのイベントは、そのディレクトリを見れば揃います。名前が時刻から始まるため、`ls` の順がほぼ時刻の順です。同じ秒のイベントの順と状態は `exec status` で確かめます。

```sh
ls docs/ja/projects/prj-0001/execution/exec/events/PJR-G2CC/
git log --oneline -- docs/ja/projects/prj-0001/execution/exec/events/PJR-G2CC/
```

PJR-G2CC より前の CLI は `exec/events/` の直下に `<ts>_<by>_<task_id>_<type>_<random>.json` で書いていました。この昔の置き場は v1 の間は読み続け（v1 で読み替えている昔の形を参照）、「昔の置き場から移す」の手順で新しい置き場へ移せます。昔の置き場のイベントをタスクごとに探すときは、名前の `_<task_id>_` で絞ります（例: `ls docs/ja/projects/prj-0001/execution/exec/events/ | grep '_PJR-G2CC_'`）。

### 1.2. 昔の置き場から移す

SpecDojo の版を上げたときは、記録の移行の 1 つの入口 `node node_modules/specdojo/dist/migrations/migrate-records.js --project <project-id>` の `events` 段で移します（手順は [[specdojo:plan-result-lifecycle-guide|plan・result ライフサイクルガイド]] の「既存記録の移行」）。段は `specdojo exec move-events --project <project-id>` と同じで、`exec/events/` の直下にある昔の名前のイベントを `<task_id>/<ts>-<random>.json` へ移し、移した元と先を stage します。commit はしません。

- `--dry-run` は移す元と先、移さないファイルとその理由（昔の名前の規則に合わない、移す先が既にある）を `events` 段の `moves`・`skipped` に示し、何も書きません。何度流しても同じ結果になり、移した後は移す件数が 0 になります。
- `<random>` と連番はそのまま引き継ぐため、4 桁の乱数の名前も移せます。中身は書き換えないため、Git では内容の同じ改名（`R100`）になります。
- 読み手は、同じ秒のイベントを両方の置き場で同じ昔の名前の順に並べます。そのため、移す前後でタスクの状態と並び順は変わりません。
- exec-events の専用ブランチ（`sync`）を有効にした project では、統合ブランチで event を移すと `register-branch-guard` が commit を止めます。入口は統合ブランチでは `events` 段を移さず `deferred` に手順を示し、専用ブランチの worktree で流したときだけ `events` 段を移します。`exec move-events` は統合ブランチで流しても専用ブランチの worktree で移して stage し、worktree が無ければ何も移さずに作るコマンド（`register branch-push --sync exec-events`）を示して止まります。その worktree で commit して `register branch-push --sync exec-events` で送り、統合ブランチへ `register branch-merge` で取り込みます（手順は plan・result ライフサイクルガイドの「専用ブランチを有効にした project」）。取り込むまでは昔の置き場を読み続けます。

### 1.3. type ごとの状態遷移と meta

`type` ごとの状態遷移と、CLI が `meta` に書くキーの型は schema の `ExecEventType` と `ClaimMeta`・`BlockMeta`・`UnblockMeta`・`ReleaseMeta` を正本とします。`--meta key=value` は任意のキーを文字列で足せるため、`meta` は schema にないキーも通します。

## 2. v1 で読み替えている昔の形

v1 の読み手は次の昔の形を今の意味へ読み替えます。件数は prj-0001 の 4,001 件（2026-12-06）での値で、テスト（`tests/src/exec/event-records.test.ts`）が読み替えの対象を列挙して固定しています。今の CLI はこれらを新たに書かないため、件数は増えません。

| 読み替え                         | 対象                                               | 読み方                                                         | prj-0001 の件数 |
| -------------------------------- | -------------------------------------------------- | -------------------------------------------------------------- | --------------- |
| doing・blocked からの `cancel`   | `release` が入る前（2026-06-29 より前）の `cancel` | `release` と同じく todo へ戻す（`src/exec/events.ts` の fold） | 10              |
| 4 桁の `<random>`                | 乱数を 8 桁へ広げる前（2026-09 まで）のファイル名  | 8 桁と同じ識別子として扱う                                     | 700             |
| 文字列の `"true"` の `take_over` | `--meta take_over=true` で書いた `unblock`         | boolean の `true` と同じに扱う                                 | 0               |
| 同じ秒の複数イベント             | `ts` が秒の精度で並ぶイベント                      | ファイル名の順ではなく、正しい状態遷移になる順に並べる         | -               |
| `exec/events/` の直下の置き場    | PJR-G2CC より前に書いたイベント                    | タスクのディレクトリのイベントと同じに読む（移した後は 0 件）  | 4,001           |

登録簿の event は、event のない個票を Git 履歴から再構成する読み替えだけを持ちます（[[specdojo:register-operation-guide|登録簿運用ガイド]]）。

## 3. 版を上げるときの移行の道

exec のイベントと登録簿の event は、同じ手順で版を上げます。証跡と段の状態は「証跡と段の状態の版を上げるときの決まり」に従います。

### 3.1. 版を上げる変更と上げない変更

- 既存のキーの意味・型・必須を変える、キーを消す・改名する場合は `v` を上げます。
- 中身の形を変えずにファイル名や置き場の規則だけを変える場合は `v` を上げず、読み手が昔の置き場も読み、移す段を記録の移行の入口に足します（前例は PJR-G2CC の `exec move-events` を入口の `events` 段にしたもの）。
- 任意のキー、`type`・`action` の値を足すだけなら `v` は上げず、schema に足します。古い CLI は知らない `type` のイベントを読むと止まるため、足した版の CHANGELOG の「移行の注意」に、同じ project を扱う全員の CLI を揃えることを書きます。

### 3.2. 読み替えを残す範囲

1. 新しい版（`v: n+1`）を書き始める版で、読み手は `v: n` と `v: n+1` の両方を読みます。schema は `v` を `enum` にし、版ごとの形を `if`/`then` で分けます。
2. `v: n` の読み取りは、移行のお知らせの `versions.below` に置く版まで残します。`versions.below` は、書き始めた版の次の minor 版以降とします。
3. `versions.below` の版で `v: n` の読み取りと schema の分岐を外し、その版の CHANGELOG の「移行の注意」に書きます。外した後の CLI は `v: n` を `[invalid-event]` として止めます。
4. 本書の「v1 で読み替えている昔の形」は、`v: 2` へ移すときに変換するか読み続けるかを決め、どちらにしたかを同じ節に書きます。

### 3.3. 移行の道具

- 利用者が流すのは、npm の配布物の記録の移行の入口 `dist/migrations/migrate-records.js` だけです（PJR-0E58）。入口は段を決まった順番で流し、段ごとの `moves`・`updates`・`missing`・`skipped` を示し、失敗した段で止まります。
- 新しい移行は、`--project <project-id>` と `--dry-run` を持つ段の道具（例: `dist/migrations/migrate-exec-events-v2.js`）として作り、入口の `MIGRATION_STAGES`（`src/migrations/migrate-records.ts`）の、前の段の結果を前提にできる位置へ足します。
- 段の `--dry-run` は書き換える件数・変えない件数・変換できない件数とその理由を示します。`--dry-run` だけなら何度流しても同じ結果になり、本実行の後に流すと書き換える件数が 0 になります。
- 移行は、追記だけのイベントで既存のファイルを書き換える唯一の場面です。ファイル名、exec のイベントの `ts`、登録簿の event の `id` を変えず、内容だけを新しい形にします。
- 道具は書き換える前と後で、fold した状態（exec はタスクごとの状態、登録簿は個票ごとの最新状態）が一致することを確かめ、一致しなければ何も書きません。commit はせず、利用者が 1 回の commit にまとめます。

### 3.4. 移行のお知らせ

- お知らせは版ごとに 1 件とし、その版で移す記録の条件をまとめます（前例は 0.15.0 の `templates/notices/records-migration-0-15.yaml`）。`versions.min` に書き始めた版、`versions.below` に読み替えを外す版を置きます。
- `applies_when` は宣言的な条件しか書けず、正規表現でファイルの内容を判定できます。条件は、ディレクトリの下のどこかにファイルがある（`dir_has_files`）、ディレクトリの直下にファイルがある（`dir_has_direct_files`）、名前の形に合うファイルがある（`files_match`、`*`・`?`・`[...]` と `**` の glob）、内容が正規表現に合うファイルがある（`files_contain`）、パスの有無、設定のキーの有無から選び、移し終えた project には当てはまらない形にします。
- `steps` に入口の `--dry-run` と本実行と、同じ project を扱う全員の CLI の版をそろえる注意を、`verification` に「もう一度 `--dry-run` を流すと、どの段も書き換える件数が 0」と「`npx specdojo exec validate --project {project_id} --records-only` が通る」を書きます。

## 4. 証跡と段の状態の版を上げるときの決まり

`evidence.json` と `pipeline-state.json` の `schema_version` は、次の決まりで上げます（PJR-CD9K）。イベントと違い、古い記録を新しい形へ変換しないため、移行の道具は作りません。

- 上げない変更: 任意のキーの追加。schema に足すだけにします。
- 上げる変更: キーの意味・型・必須の変更、キーの削除・改名。
- 書き方と読み方: 版を上げた CLI は新しい版で書き、旧版と新版の両方を読みます。旧版で止まった run も再開と統合ができます。
- 旧版を読む期間: 旧版の読み取りは、新しい版を書き始めた版の、少なくとも次の minor 版まで残します。
- 古い記録: 終わった run の記録は書き換えません。旧版の読み取りを外した後も schema には旧版の形を残し、古い記録が検査に落ちないようにします。

### 4.1. 版を上げるときに要る作業

今の CLI は `schema_version` が `1` 以外の記録を無効とみなすため、版を上げる変更に次の作業を含めます。

1. 書き手と型（`src/exec/evidence.ts`・`src/exec/pipeline-state.ts`）を新しい版にします。
2. 読み手（`src/exec/pipeline-state.ts` の `isPipelineState`・`isExecutorEvidence`）が両方の版を受け入れるようにします。版を確かめずに `evidence.json` を読む箇所（`src/exec/run/register-post-review.ts` など）も、旧版を読めることを確かめます。
3. schema の `schema_version` を `enum` にし、版ごとの形を `if`/`then` で分けます。
4. 旧版の記録で止まった run の再開と統合、両方の版の記録の schema 検査をテストに足します。
5. CHANGELOG の「移行の注意」に、古い CLI は新しい版の記録を読めないため、同じ project を扱う全員の CLI の版をそろえることを書きます。

旧版の読み取りを外す版では、CHANGELOG の「移行の注意」に、旧版で止まっている run を更新の前に終えることを書きます。

## 5. 予約の列の版を上げるときの決まり

予約の列の `version` も、「証跡と段の状態の版を上げるときの決まり」と同じ条件で上げます。旧版を読む期間と、古い記録を変換しないことも同じです。古い CLI は知らないキーを無視して列を流すため、キーや値を足すときは、古い CLI がその記録をどう扱うかで次のように分けます。

| 変更                                                                                             | 古い CLI の動き                      | 版       |
| ------------------------------------------------------------------------------------------------ | ------------------------------------ | -------- |
| 無視しても安全な任意のキーの追加（例: 同時に流す列の上限 `parallel`。無視すると 1 件ずつ流れる） | 無視して流す                         | 上げない |
| 決まった値から選ぶキーへの値の追加（例: 段の `status` の `removed`）                             | その値のある記録だけを拒み、流さない | 上げない |
| 無視すると危険になる制約の追加（例: 承認や時刻を待つまで段を始めない条件）                       | 制約を無視して流してしまう           | 上げる   |
| 既存のキーの意味・型・必須の変更、キーの削除・改名                                               | 誤って読む、または読めない           | 上げる   |

- 制約は、任意のキーとして足しても、既存の段の意味を「順番が来たら流す」から変えるため、意味の変更として扱います。
- 値を足した版の CHANGELOG の「移行の注意」には、その値のある列を古い CLI では流せないことを書きます。
- 版を上げた CLI は、新しく作る列だけを新しい版で書きます。既にある版 1 の列は、流すときも段を足すときも版 1 のまま書き、0.23.0 までに作った列の版をさかのぼって上げません。版を上げる理由になった制約を版 1 の列へ足す操作は拒み、新しい列を作るよう案内します。

### 5.1. 知らない版と値を読んだときのエラー

`version` が CLI の知る版より大きい記録は、`Queue record is newer than this specdojo CLI` で始まるエラーになり、記録の版・CLI が読める版・CLI を上げる案内を示します。列は流れず、段の追加・取り外しと列の取り消しも拒むため、記録は変わりません。`exec status` は、読めない列を標準エラーの警告で示します。

版 1 の記録の `state`、段の `kind`・`status`・`on_failure` に知らない値があるときは、`Invalid queue record` にその値と、新しい CLI が書いた列なら CLI を上げる案内を添えます。0.23.0 までの CLI は、どちらの場合も案内のない `Invalid queue record` を出します。

### 5.2. 予約の列の版を上げるときに要る作業

1. `src/exec/queue.ts` の `QUEUE_RECORD_VERSION` と `QueueRecord` を新しい版にし、`parseQueueRecord` が両方の版を受け入れるようにします。
2. 版 1 の列を流す・段を足す操作が版 1 のまま書くことと、CLI の知る版より新しい記録を拒むことを、テスト（`tests/src/exec/queue-version.test.ts`）で確かめます。
3. CHANGELOG の「移行の注意」に、同じ project を扱う全員の CLI の版をそろえることを書きます。

## 6. 別のリポジトリへ移す前後の照合

記録を別のリポジトリへ移す（PJR-S3PZ など）ときは、版を上げる移行と同じ commit にせず、内容を変えずに移します。移す前後で次の 2 つが一致すれば、件数と内容が揃っています。

- exec のイベント: `exec/events/` からのパス（識別子）と blob の ID の組の集合。
- 登録簿の event: `events/pjr-XXXX.yaml` のファイル名と blob の ID の組の集合。ファイルを分け直すなど内容が変わる場合は、各 event の `id`（`reg_` と 16 進 32 桁、全体で一意）の集合と項目ごとの件数で照合します。

```sh
# 移す前と後のリポジトリでそれぞれ流し、出力を比べる（置き場のパスは移す前後の値にする）
git ls-tree -r HEAD -- docs/ja/projects/prj-0001/execution/exec/events \
  | awk '{ n = split($4, p, "/"); print $3, p[n-1] "/" p[n] }' | sort > tmp/exec-events-before.txt
git ls-tree -r HEAD -- docs/ja/projects/prj-0001/controls/project-register/events \
  | awk '{ n = split($4, p, "/"); print $3, p[n] }' | sort > tmp/register-events-before.txt
diff tmp/exec-events-before.txt tmp/exec-events-after.txt
diff tmp/register-events-before.txt tmp/register-events-after.txt
```

移した後のリポジトリで `npx specdojo exec validate --project <project-id> --records-only` が通ることも確かめます。
