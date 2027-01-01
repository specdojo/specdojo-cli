---
specdojo:
  id: specdojo:command-reference-register
  type: reference
  status: draft
  part_of:
    - specdojo:command-reference
---

# CLIコマンドリファレンス（register）

CLI Command Reference: Register

`register` の用途、代表例、主要オプションを説明します。

**対象範囲**

- `register` の各サブコマンド

**ここで引けるもの**

- サブコマンドごとの用途と実行例、主要オプション、受け付ける値と拒否する条件、専用ブランチの操作

**詳細の参照先**

- 共通オプション、安定度の区分、ほかのコマンドの置き場は [[specdojo:command-reference|CLIコマンドリファレンス]] を参照してください。
- 運用上の判断と手順は「関連ガイド」に挙げた各ガイドを参照してください。

## 1. register

`register` は個票を正本とするプロジェクト登録簿と、その生成ビューを扱います。

| コマンド                  | 用途                                           | 例                                                                          |
| ------------------------- | ---------------------------------------------- | --------------------------------------------------------------------------- |
| `register scaffold`       | 登録簿ディレクトリと生成ビューを初期化する     | `specdojo register scaffold --project prj-0001`                             |
| `register add`            | issue / todo / question などの項目を追加する   | `specdojo register add --project prj-0001 --type issue --title "確認事項"`  |
| `build --only register`   | 個票から登録項目一覧と派生ビューを生成する     | `specdojo build --only register --project prj-0001`                         |
| `register update`         | 登録項目を更新する                             | `specdojo register update --project prj-0001 --id PJR-001 --owner PM`       |
| `register start`          | 項目を対応中へ変更する                         | `specdojo register start --project prj-0001 --id PJR-001`                   |
| `register wait`           | 項目を待ち状態へ変更する                       | `specdojo register wait --project prj-0001 --id PJR-001`                    |
| `register review`         | 項目をレビュー状態へ変更する                   | `specdojo register review --project prj-0001 --id PJR-001`                  |
| `register close`          | 項目を完了にし、個票を `ready` へ昇格する      | `specdojo register close --project prj-0001 --id PJR-001`                   |
| `register reject`         | 項目を却下にし、個票を `deprecated` にする     | `specdojo register reject --project prj-0001 --id PJR-001`                  |
| `register defer`          | 項目を延期にする                               | `specdojo register defer --project prj-0001 --id PJR-001`                   |
| `register reopen`         | 終了済み項目を再オープンする                   | `specdojo register reopen --project prj-0001 --id PJR-001`                  |
| `register triage`         | 受信箱の項目に仕分けを記録する                 | `specdojo register triage --id PJR-001 --note "理由" --by <actor>`          |
| `register changes`        | 前に読んだ後の登録簿の変化を数えて一覧にする   | `specdojo register changes --project prj-0001`                              |
| `register renumber`       | 重複・衝突した PJR-ID を未使用の ID へ移す     | `specdojo register renumber --project prj-0001 --id PJR-0137 --to PJR-0140` |
| `register history`        | 追記型 event と旧 Git 履歴から変更を再構成する | `specdojo register history --project prj-0001 --since 2026-08-01`           |
| `register log`            | 記帳を除き、項目ごとに 1 行で変更を一覧にする  | `specdojo register log --project prj-0001 --since 2026-08-01`               |
| `register show`           | 1 項目の最新の個票と、対応する commit を見る   | `specdojo register show --project prj-0001 --id PJR-001`                    |
| `register branch-merge`   | 専用ブランチを現在のブランチへ一方向に取り込む | `specdojo register branch-merge --project prj-0001`                         |
| `register branch-guard`   | 同期するファイルの直接の変更を検出する         | `specdojo register branch-guard --project prj-0001 --staged`                |
| `register branch-check`   | 専用ブランチへ push する commit を検査する     | `specdojo register branch-check --project prj-0001 --commit <sha>`          |
| `register branch-push`    | 専用ブランチを作成・push・復旧する             | `specdojo register branch-push --project prj-0001`                          |
| `register branch-refresh` | 統合ブランチを専用ブランチへ取り込む           | `specdojo register branch-refresh --project prj-0001`                       |

主要オプション:

| オプション                                 | 用途                                                                                                         | 対象                                 |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| `--type <type>`                            | 項目の分類（必須）。指定できる値は後述                                                                       | `add`                                |
| `--title <text>`                           | 項目のタイトル（`add` では必須）                                                                             | `add` / `update`                     |
| `--description <text>`                     | 内容・背景（`add` の既定は `_TODO_`）                                                                        | `add` / `update`                     |
| `--priority <priority>`                    | 優先度 `high`・`medium`・`low`（`add` の既定は `medium`）                                                    | `add` / `update`                     |
| `--owner <role>`                           | 担当（`add` の既定は `_TODO_`）                                                                              | `add` / `update`                     |
| `--due <date>`                             | 期限。`YYYY-MM-DD`・`-`（なし）・`_TODO_`（`add` の既定は `_TODO_`）                                         | `add` / `update`                     |
| `--status <status>`                        | `add` は起票時の処理状態（既定 `open`）、`close` は `done`・`decided`（省略時は type から決まる）            | `add` / `close`                      |
| `--input <text>`                           | 個票の前提を記録（繰り返し可、update は一覧置換、`-` 単独で全削除）                                          | `add` / `update`                     |
| `--difficulty <difficulty>`                | 難易度 `hard`・`medium`・`easy`（`update` では `-` で削除）。`exec run --register` の agent の振り分けに使う | `add` / `update`                     |
| `--from <PJR-ID>`                          | 起票の元の項目を `derived_from` に記録（繰り返し可、`update` は一覧置換、`-` で削除）                        | `add` / `update`                     |
| `--depends-on <PJR-ID>`                    | 先行項目を `depends_on` に記録（繰り返し可、`update` は一覧置換、`-` 単独で削除）                            | `add` / `update`                     |
| `--batch <file>`                           | YAML に並べた複数の項目を 1 回の記帳と 1 件の commit にまとめる                                              | `add` / `update`                     |
| `--track <track>`                          | epic が担う track（epic で必須、update で置換、削除不可）                                                    | `add` / `update`                     |
| `--domain <domain>`                        | epic の対象 domain（反復指定、update は一覧置換、`-` 単独で削除）                                            | `add` / `update`                     |
| `--start-on <YYYY-MM-DD>`                  | epic の予定開始日（実在する暦日、`-` で省略・削除）                                                          | `add` / `update`                     |
| `--to <PJR-ID>`                            | 移動先の PJR-ID を指定する                                                                                   | `renumber`                           |
| `--registered <datetime>`                  | 起票日時（タイムゾーン付き RFC 3339）。省略時は実行時刻                                                      | `add`                                |
| `--completed <datetime>`                   | 完了・却下日時（タイムゾーン付き RFC 3339）。省略時は実行時刻                                                | `close` / `reject`                   |
| `--by <actor>`                             | 名簿または予約一覧の actor を追記型 event に記録する                                                         | `add` / 更新 / 遷移コマンド          |
| `--reason <text>`                          | event の理由を記録（`wait` では `block_reason` も更新）                                                      | `add` / 更新 / 遷移コマンド          |
| `--allow-owner-mismatch`                   | 担当のロールを持たない主体が `decided` にするときの警告を出さず、event の理由に残す                          | `add` / `close`                      |
| `--origin-project <id>`                    | 起票元の project を add event の `origin_project` に記録する                                                 | `add`                                |
| `--origin-repository <name>`               | 起票元のリポジトリを `origin_repository` に記録する                                                          | `add`                                |
| `--conclusion <text>`                      | 終端時の結論を記録・更新（`update` では `-` で削除）                                                         | `add` / `update` / 終端コマンド      |
| `--block-reason <text>`                    | `waiting` の理由を更新（`-` で削除）                                                                         | `update`                             |
| `--autopilot <approval>`                   | 夜間 queue での実行の承認。`approved` で付け、`-` で取り消す（todo・issue だけ）                             | `update`                             |
| `--approval-ref <ref>`                     | `--autopilot approved` の根拠の承認済みの計画（`<project>:PJR-XXXX`）                                        | `update`                             |
| `--approach <approach>`                    | 個票の進め方を指定（`update` では `-` で削除）                                                               | `add` / `update`                     |
| `--target <target>`                        | 対象文書 ID を指定（繰り返し可、`update` では `-` で削除）                                                   | `add` / `update`                     |
| `--target-path <path>`                     | 成果物のリポジトリ相対パス（`update` は `-` で削除）                                                         | `add` / `update`                     |
| `--target-rulebook <doc-id>`               | 成果物の rulebook ID（`update` は `-` で削除）                                                               | `add` / `update`                     |
| `--source <ref>`                           | kata authoring の手本を指定（繰り返し可、`update` では `-` で削除）                                          | `add` / `update`                     |
| `--commit-type <type>`                     | Conventional Commits の type を指定（`update` は `-` で削除）                                                | `add` / `update`                     |
| `--commit-scope <scope>`                   | Conventional Commits の scope を指定（`update` は `-` で削除）                                               | `add` / `update`                     |
| `--read-only` / `--no-read-only`           | 調べるだけで変えない項目だと宣言する / 宣言を外す（`--no-read-only` は `update` だけ）                       | `add` / `update`                     |
| `--topic <slug>`                           | 個票ファイル名と文書 ID の論点部分を指定・更新する                                                           | `add` / `update`                     |
| `--section <name>`                         | 差し替える個票の章の名前（見出し番号を除いた名前、繰り返し可）                                               | `add` / `update`                     |
| `--section-file <path>`                    | 組になる章の本文を含む Markdown ファイルのパス（繰り返し可）                                                 | `add` / `update`                     |
| `--append <text>` / `--append-file <path>` | 組になる `--section` の章の末尾へ本文を足す（`--section-file` と併用不可）                                   | `update`                             |
| `--work-row <No>` / `--work-add <作業>`    | 「作業内容」の表の行を更新する / 末尾へ行を足す                                                              | `update`                             |
| `--commit`                                 | 記帳・再生成・commit（同期設定が有効なら push）                                                              | `add` / `update` / `renumber` / 遷移 |
| `-m, --message <message>`                  | `--commit` のcommitメッセージを上書きする（繰り返し可）                                                      | `add` / `update` / `renumber` / 遷移 |
| `--dry-run`                                | 書き込みを行わず変更対象を表示する                                                                           | `add` / `update` / `renumber` / 遷移 |
| `--since <date>`                           | 対象コミットの開始日（`YYYY-MM-DD`、当日を含む）                                                             | `history`                            |
| `--until <date>`                           | 対象コミットの終了日（`YYYY-MM-DD`、当日を含む）                                                             | `history`                            |
| `--id <PJR-ID...>`                         | 出力する項目を限定する（空白・カンマ区切りで複数可）                                                         | `history`                            |
| `--status-only`                            | 追加・削除・状態遷移だけを出力する                                                                           | `history`                            |
| `--limit <count>`                          | 走査するコミット数の上限                                                                                     | `history`                            |
| `--json`                                   | イベントを JSON で出力する                                                                                   | `history`                            |

`register add` は個票 Frontmatter の `registered_at`（起票日時）を、`register close` / `register reject` は `completed_at`（完了・却下日時）を自動記入します。値は UTC の RFC 3339・秒精度（例: `2026-08-09T14:08:51Z`）で、OS / コンテナの `TZ` 環境変数には依存しません。`register reopen` は `completed_at` を削除します。

`register` の `--by` は、project の `pm-members.yaml` にある人の nickname、`.specdojo/agent-members.yaml` にある agent の nickname または alias、予約 actor の `SpecDojo`・`specdojo-orchestrator`・`night-orchestrator`・`coordinator-orchestrator` だけを受け付けます。`coordinator-orchestrator` は許す操作が絞られ、他の project への `add`（todo・question・note）、`update` の `--autopilot approved` と `--autopilot -`（と `--approval-ref`）だけの更新、統括の project（設定に `coordinator` を持つ project）の中の epic・decision・todo・question・note の `add` と epic・decision・todo の `update` だけを通します。close・reject・defer・reopen などは記帳の前に終了コード 1 で拒否します。他の予約 actor は全部の操作を許します。agent alias は実体名で event に記録し、未知の値は書き込み前に拒否します。省略時は `SpecDojo` です。決定・承認では `PO` などの Role code や予約 actor ではなく、本人の nickname を指定します。

`question`・`decision` を `decided` にする記帳（`close` と `add --status decided`）では、担当（`owner`）がロールで、`--by` の主体が記帳先の project の名簿でそのロールを持たないとき、標準エラー出力に `WARN:` を出します。記帳は止めず、終了コードも変えません。`--dry-run` でも同じ警告を出します。予約 actor は、ロールを持たない主体として扱います。PO からの委任など意図した記帳では `--allow-owner-mismatch` を付けると、警告を出さず、event の理由の末尾に `(--allow-owner-mismatch: owner PO)` の形で残します。`--by` を省いたとき、担当が人や agent の名前か未定のとき、名簿の人が誰も持たないロールのときは照合しません。

この警告はうっかりの記帳を防ぐもので、権限を担保する仕組みではありません。`--by` は自己申告のため、権限の担保は、複数人の運用での統合ブランチの保護と Pull Request のレビューに任せます。

`--registered` / `--completed` にはタイムゾーン付きの RFC 3339 値（`2026-08-09T14:08:51Z` または `2026-08-09T23:08:51+09:00`）を指定し、保存時に UTC へ正規化します。タイムゾーンを含まない値は解釈が実行環境に依存するため受け付けません。期限（`--due`）は瞬間ではなく暦日のため `YYYY-MM-DD` のままです。

記帳系コマンドの `--commit` は、register の worktree 実行と同じ project の `register lifecycle` 枠を取得してから、記帳、`register build` 相当の検証・派生ビュー再生成、pathspec を限定した commit を行います。commit 対象はコマンドが新たに変更した個票・event・参照文書だけで、開始前からあるほかの変更を含めません。対象個票・event・参照文書に開始前の未 commit 変更がある場合は、既存差分との混在を避けるため記帳前に停止します。既定件名は `docs(register PJR-XXXX): <command> <title>` です。`update` の既定件名は変えた章と欄の名前が分かる形（例: `docs(register PJR-XXXX): 完了条件・作業内容を更新: <title>`）です。状態遷移（`start`・`review`・`wait`・`close`・`reject`・`defer`・`reopen`）の既定件名は、起きたことを先頭に置く形（例: `docs(register PJR-XXXX): 確認待ち: <title>`）で、本文に `Status:`・`Reason:`・`Register-Event:`・`Refs:` の行が入ります（一覧は [[specdojo:register-operation-guide|登録簿運用ガイド]] の「記帳の commit の題名と本文」）。どちらも `-m` / `--message` により上書きできます。`git commit -m` と同じく `-m` は繰り返せ、各値を空行で区切った段落にします（1 つ目が件名、2 つ目以降が本文）。commit が hook などで失敗・中断した場合は、そのコマンドが変えたファイルと途中の commit だけを始める前へ戻し、git と hook の指摘（ファイル・行・規則など、最大 20 行）と戻したファイルを標準エラー出力へ書いて、終了コード 1 で終わります。戻せなかった場合は、確かめるファイルと直し方を示します。commit の hook が整形して stage したファイルは、commit の後に index から HEAD へ戻し、staged のまま残しません。schedule の task の統合も同じ枠を取るため、記帳の commit の途中に始まった統合は、記帳の staged のファイルで失敗せずに commit の終わりを待ちます。`--dry-run --commit` は変更予定だけを表示し、枠の取得と commit は行いません。`--commit` では、項目ごとの書き込みのたびに派生ビューを作り直さず、commit の前の 1 回の再生成にまとめます。この再生成の検証と派生ビューは、個票の読み込みを 1 回で共有します。

`sync.enabled: true` の project で、記帳系コマンド（`add`・`update`・状態遷移・`renumber`・`triage`）に `--dry-run` を付けると、手元の登録簿の専用ブランチとリモート追跡 ref のうち、新しい方から個票とイベントを読みます。`--batch` と `--dry-run --commit` も同じです。作業ツリーへの取り込み前の項目も検査できます。ファイル・ブランチ・専用 worktree は変えず、fetch もしません。最後の fetch 後にリモートだけで増えた記帳は対象外です。両方の ref が分岐しているときは、先に `register branch-push --project <id>` で同期するよう案内して止まります。専用ブランチの ref が無い場合と同期が無効な場合は、従来どおり現在の作業ツリーを読みます。ビュー生成の `build --only register --dry-run` は現在の作業ツリーを対象とします。

一覧・派生ビューの「登録日」「完了日」は、保存した日時を config の `run.register_date_timezone`（IANA タイムゾーン名、既定 `UTC`）へ変換して導出する表示値です。

登録項目を agent に実行させるには `exec run --register` を使います（[[specdojo:command-reference-exec|CLIコマンドリファレンス（exec）]] の「exec run」を参照）。

### 1.1. register add

`register add` は ID を省略すると自動採番し、現在の project では現在の作業ツリーに type 別の個票を作成します。別 project を `--project` で指定して `--commit` を付けると、対象 project の統合ブランチを開いている worktree、または CLI が作る一時 worktree で起票・再生成・commit を完了します。ID は乱数部分を持ち、曖昧文字（`I` / `L` / `O` / `U`）を除いた英大文字+数字の 32 文字セットによる 4 桁（例: `PJR-4B7K`）です。個票 Frontmatter が分類、処理状態、優先度、担当、日付、結論の正本であり、`register build` は個票から一覧と派生ビューを生成します。`register` 系コマンドはすべて、成功時の通常出力を標準出力へ、エラーメッセージを標準エラー出力へ書きます。

`todo` を起票したとき、agent の名簿（`agent_members_path`、既定 `.specdojo/agent-members.yaml`）か実行の設定（`run.exec_defaults`、既定 `.specdojo/exec-defaults.yaml`）が無ければ、足りないファイルと用意するコマンド（`init --exec`）を標準エラー出力に 1 行で案内します。起票の結果と終了コードは変わりません。`--batch` では何件あっても 1 行です。`--dry-run`、起票の失敗、別のリポジトリからの起票では案内しません。

`--start-on` は epic の `start_on` に予定開始日を記録します。epic 以外への指定や不正な日付は記帳前に拒否します。`update` で未指定なら保持し、`-` で削除します。`start_on` が `due_on` より後でも記録は保持しますが、`register build` は警告し、全体計画の期間を未定として扱います。開始日の優先順位は [[specdojo:register-operation-guide|登録簿運用ガイド]] を参照してください。

`--input <text>` は、対話で得た前提・制約・委任範囲を個票本文の `入力` 節へ指定順に記録します。`update` で未指定なら保持し、指定すれば一覧を置換します。追記するときは既存分も含めて再指定し、`--input -` 単独で全削除します。add での `-`、空文字、削除と他の値の混在は拒否します。既存個票に節がなければ更新時に追加します。event の `input` は変更前後の JSON 配列を保持し、空は `-` で表します。register から生成する plan は approach の有無によらず、入力がある場合だけ完了条件とは別の「個票の入力（前提）」へ、指示ではなく前提として読む旨を添えて引用で載せます。

`--commit-type <type>` と `--commit-scope <scope>` は、個票 Frontmatter の `commit_type` と `commit_scope` に Conventional Commits の type と scope を記録します。`update` では未指定なら保持し、`-` で削除します。`commit_type` に指定できる値は Conventional Commits の type（`feat`・`fix`・`docs`・`refactor`・`test`・`chore`・`perf`・`build`・`ci`・`style`・`revert`）です。`commit_scope` は英小文字・数字・ハイフン（`^[a-z0-9][a-z0-9-]*$`）を指定します。register の worktree 実行は、解決した値をプロダクトリポジトリの作業ブランチ名と commit・merge のメッセージのテンプレートにある `{type}`・`{scope}` へ入れます。SpecDojo の記録のリポジトリの記帳には使いません。

`commit_type` を省いた項目の type は利用時に設定と既定対応から解決し、個票へは書き込みません。優先順位・既定対応・テンプレートの書き方は [[specdojo:specdojo-config-reference|設定リファレンス]] の「`repos`のキー」を参照してください。

`--read-only` は、調べて個票に書くだけで、ほかのファイルを変えない項目だと宣言し、個票 Frontmatter に `read_only: true` を記録します。文書やコードを読んで判定する項目に付けます。`update` では未指定なら保持し、`--no-read-only` で外します。変える対象を表す `--approach`・`--target`・`--target-path`・`--target-rulebook`・`--source` とは一緒に使えず、記帳の前に拒否します。宣言した項目の `exec run --register` は次のように動きます。

- 個票に書いたパスを変更の範囲と読みません。同じ場所を書いたほかの項目の run を待たず、待たせもしません。
- プロダクトの変更が無いことを理由に止まりません。
- 個票の「対応結果」（`change-request` は「実施追跡」の実施結果）が書かれていないときは、`read-only item did not write the results in its ticket` の理由で止まり、項目を `waiting` にします。対象は `todo`・`issue`・`change-request` です。
- agent が個票とこの項目の run の記録のほかのファイルを変えたときは、統合の前に `read-only item changed files outside its ticket and run records` の理由で止まり、変えたファイルを示します（最大 50 件と残りの件数。プロダクトのファイルは `<repo>:<path>` の形）。変更を戻して再開するか、変える必要がある項目なら `register update --id <id> --no-read-only --commit` で宣言を外してから再開します。
- plan と agent への案内に、調べるだけで変えないことと、書いてよいファイルが入ります。

`--approach` を指定すると、個票 Frontmatter に進め方と対象を書きます。`--target` に指定する対象は、進め方ごとに次のとおりです。

| 進め方                                   | `--target`                           | 対象の解決                                                                                                                                    |
| ---------------------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 成果物の作成・修正                       | 成果物の文書 ID を 1 件              | 成果物カタログを優先して解決する。カタログがなくても、既存文書は文書索引と frontmatter から、新規文書は明示したパスと rulebook から解決できる |
| `cross-deliverable-check`                | 既存の文書を 2 件以上                | 後述の `cross-deliverable-check` の説明のとおり                                                                                               |
| kata の保守（`*-maintenance`）           | kata の文書 ID を 1 件               | 文書索引で解決し、進め方に対応する kata 種別との一致も書き込み前に検証する                                                                    |
| kata の作成（`*-authoring`）             | 新しい kata ID を 1 件               | 手本は `--source` に 0 件以上を指定する。手本は読み取り専用で、個票 Frontmatter の `sources` へ保存する                                       |
| `catalog-planning` / `strategy-planning` | `domain:<id>` / `track:<id>` を 1 件 | 文書 ID の代わりに作業単位を指定する（後述）                                                                                                  |

kata の作成で 2 個目以降の `--target` を手本として扱う旧入力は非推奨です。この版では `--source` と同じ手本として受け付け、標準エラーに `--source` への置き換え例を出します。保存済みの個票の旧形式は警告なしで読み取ります。

`sample-maintenance` は `type` を見ず、対象 `id` の末尾が `-sample` かどうかで判定します。利用者の authority の sample も同じ規則です。recipe・template・rulebook の maintenance は従来どおり `type` の一致を検証します。sample の `type` の規約は [[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] を参照してください。

カタログなしで使える成果物の approach は `fully-guided`・`condense`・`recipe-guided`・`freeform`・`retrofit`・`bootstrap`・`finalize`・`bootstrap-finalize` です。`cross-deliverable-dedup` はカタログが必要です。

`cross-deliverable-check` は、採点の前に文書の一式を通して読み、文書の間の食い違いを確かめる edit です。`--target` を繰り返し、既存の文書を 2 件以上指定します。各対象は doc id か `<repo>:<リポジトリ相対パス>` で書き、カタログがなくても索引とパスから解決します。1 件だけの指定、未作成の文書、kata の指定は停止します。根拠のある食い違いは直し、根拠の無いものは直さずに `question` の候補として result に残します。

```bash
specdojo register add --project prj-0001 --type todo --title "概要と範囲と成功条件の突き合わせ" --owner ARC --approach cross-deliverable-check --target prj-0001:prj-overview --target prj-0001:prj-scope --target prj-0001:prj-success-criteria-and-acceptance-criteria
```

`condense` は既存成果物 1 件の冗長さを直す edit です。カタログなしでも索引と `specdojo.rulebook` から解決できます。未作成の文書は指定できません。記録形式と Kata の手入れへの振り分けは [[specdojo:plan-result-lifecycle-guide]] を参照してください。

```bash
specdojo register add --project prj-0001 --type todo --title "概要の冗長さを整理" --owner ARC --approach condense --target prj-0001:prj-overview
specdojo exec run --project prj-0001 --register <PJR-ID> --worktree
```

- 新規文書には `--target-path <リポジトリ相対パス>` と `--target-rulebook <rulebook-id>` を指定します。個票の `target_path` と `target_rulebook` に保存されます。既存文書は `--target` の ID を索引で引き、パスと `specdojo.rulebook` を使います。明示指定と既存文書が矛盾した場合は停止します。
- パスはリポジトリ外、外を指すシンボリックリンク、別の ID を持つ既存ファイルを受け付けません。更新時も同じ検証を行い、`--target-path -`・`--target-rulebook -` で各指定を削除できます。
- recipe・sample・template は rulebook frontmatter から解決します。`not-needed` の型は plan に列挙しません。`fully-guided` に必要な一式や `recipe-guided` の recipe がないときは、不足した型を示して起票を拒否します。
- `bootstrap` はパスと新しい rulebook ID の両方、および設定の `kata_authority` が必須です。既存 rulebook は拒否します。`<authority>:<stem>-rulebook` から `<authority>:<stem>-recipe`・`-sample`・`-template` を導出し、`docs/ja/specdojo/<kind>s/<authority>/<stem>-<kind>.md` の未作成候補を plan に載せます。既存 ID・パスとの衝突も拒否します。
- `finalize`・`bootstrap-finalize` は未作成の成果物を拒否します。個票の完了条件をチェック表にし、前者は成果物、後者は成果物と frontmatter から辿った kata 一式を確定対象にします。
- カタログなしの plan は、カタログの `done_criteria` がないことを明示し、個票の完了条件と rulebook を使います。`retrofit` の実装調査入力は個票にパスを明記します。
- カタログ設定済みで対象が未登録の場合、パスと rulebook を両方明示した場合だけカタログなしと同じ解決を使います。未指定なら従来のエラーで停止します。カタログにある対象ではカタログの宣言を優先します。

type は `epic` / `todo` / `question` / `risk` / `issue` / `change-request` / `decision` / `note` / `handoff` です。type ごとの違いは次のとおりです。

- `handoff` は `open` と `done` だけを使い、`register close` で `done` にします。`start` / `wait` / `review` / `reject` / `defer` は、個票と event を書く前にエラー終了します。`register build` は `generated/pjr-handoffs.md` に受け取り待ちと受け取り済みの handoff を表示します。
- `epic` は track ごとの仕事を `register add --type epic --track <track>` で起票します。todo と同じ状態を使い、通常終端は `done`、例外終端は `rejected` / `deferred` です。旧 timeline への登録は不要です。
- epic の track は Frontmatter の `track` に保存し、`update --track` で置換します。英小文字・数字・ハイフン（先頭は英小文字か数字）の識別子が必須で、削除やほかの type への指定は拒否します。add・update・build は epic どうしの track 重複を拒否し、build は依存循環も検出します。
- epic の任意の `domains` は反復可能な `--domain` で指定し、ほかの type への指定は拒否します。
- epic の子 todo は `register add --type todo --from <epic-id>` で関連付けます。`register build` は `generated/pjr-epic-items.md` に epic ごとの直接の子項目と状態を表示し、別 project の子を project 修飾 ID で識別します。子のない epic も表示し、孫の再帰表示や epic の自動 close は行いません。完了は子項目と schedule を材料に人が判断します。

`register add --batch <file>` と `register update --batch <file>` は、複数の項目を 1 回の記帳（ロックと `register build`）と 1 件の commit にまとめます。`<file>` は YAML で、`items` に項目を並べます。書式は次のとおりで、schema に合わない場合は全件分の不備をまとめて報告して何も書きません。

- 共通のキー: `title`、`description`、`topic`、`priority`、`difficulty`、`owner`、`due`、`start_on`、`track`、`domain`、`approach`、`target`、`source`、`target_path`、`target_rulebook`、`commit_type`、`commit_scope`、`read_only`、`from`、`depends_on`、`input`、`id`。`domain`・`target`・`source`・`from`・`depends_on`・`input` は文字列の配列、`read_only` は真偽値で、`update` の `false` は宣言を外します。
- `sections`: 章名（番号を除く）を key、本文（`###` 以外の見出しを含まない Markdown）を値にする対応表。`add` では起票時の章、`update` では章の置き換えになります。
- `add` の項目は `type` と `title` が必須で、`status` 以外の単体指定と同じ既定値が付きます。`update` の項目は `id` が必須で、同じ `id` の重複は拒否します。`update` だけ `conclusion`・`block_reason`・`autopilot` を書けます。
- 同じ batch の別項目は参照できません（`depends_on` と `from` が同じ batch の `id` を指すとエラー）。先に起票してから参照します。
- `--batch` と項目ごとの単体オプション（`--title` など）の併用は拒否します。`--project`・`--by`・`--reason`・`--dry-run`・`--commit`・`-m` は全項目に共通です。

`--commit` の commit の subject と `Refs:` の `{id}` には、対象のすべての項目 ID がカンマ区切りで入ります。登録簿の専用ブランチ（`sync`）を有効にした project でも 1 件の commit です。`--commit` なしでも、先に全項目を dry-run で検査してから書き込みます。`--dry-run` では項目ごとに、振る ID（仮）と生成する個票を表示します。

```yaml
items:
  - type: todo
    title: 概要の冗長さを整理
    topic: overview-condense
    priority: high
    owner: ARC
    due: 2026-12-10
    input:
      - 対象は概要のみ
    sections:
      完了条件: |
        - 重複を削除する
  - type: question
    title: 認証方式の確認
    topic: auth-question
```

```bash
specdojo register add --project prj-0001 --batch tmp/items.yaml --commit \
  -m "docs(register): add {id}" -m "Refs: {id}"
```

`register add` でも `--section` と `--section-file` を指定でき、template から作った個票の章を起票と同時に埋めます。どちらも繰り返し指定でき、指定した順に組にします。数が合わない場合や、template にない章名・読み込めないファイル・Markdown 見出しを含むファイルを指定した場合は、個票を作らずにエラーになります。外部 project への `register add` でも使えます（条件は後述の `external_projects` の説明を参照）。

`register add --from <ID>` は、起票の元になった登録項目を個票 Frontmatter の `derived_from` へ記録します。`--from` は複数回指定でき、同じ project の項目は `PJR-XXXX`、別 project の項目は `<project-id>:PJR-XXXX` を使います。`register update --from <ID>` は一覧を置換し、`--from -` で削除します。decision から todo を起票するときも、この関係を追跡先として使います。

別 project の項目があるかは、その project の Git tree を読んで確かめます。同じリポジトリの project も `external_projects` の project も同じ読み方です。

- 読むのは `integration_branch`（省略時は `project/<project-id>/develop`）です。その project が `sync` を有効にしているときは、取り込み前の個票も確かめられるよう、登録簿の専用ブランチ（ローカルと remote-tracking）も合わせて読みます。
- 作業ツリーは、どのブランチを開いているか分からないため読みません。
- `external_projects` の別名または `project_id` の項目は、`register add --project <別名>` と同じ解決（手元の設定の `path` の差し替えを含む）で相手のリポジトリを求め、相手の設定を読みます。

参照先に問題があるときの扱いは、コマンドで異なります。

| 場合                                                                                    | `register add` / `update`                        | `register build`（一覧の作成）  |
| --------------------------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------- |
| 自己参照                                                                                | 書き込み前に拒否する                             | エラーで止まる                  |
| 設定に無い project（`external_projects` にも無いもの）を指す                            | 書き込み前に拒否する                             | エラーで止まる                  |
| 同じ project の項目が無い                                                               | 書き込み前に拒否する                             | エラーで止まる                  |
| 別 project の項目が無い、同じリポジトリの project で読むブランチが 1 つも無い           | 書き込み前に拒否する                             | `WARN:` を 1 件ずつ出して続ける |
| 相手のリポジトリが無い、設定が読めないなどで `external_projects` の項目を確かめられない | 拒否せず、項目と `derived_from` を示す警告を出す | `WARN:` を 1 件ずつ出して続ける |

`register build` は `generated/pjr-derived-items.md` を生成し、元の項目から派生先を逆引きできるようにします。

`register add` / `update` の `--depends-on <ID>` は、起票の由来を示す `derived_from` と区別して、先行項目を `depends_on` に記録します。反復指定で一覧を設定・置換し、`--depends-on -` 単独で削除します。書式と別 project の存在確認（統合ブランチと登録簿の専用ブランチを読む）は `--from` と同じです。存在しない ID、自己参照、project 間を含む循環を記帳前と `register build` で拒否し、変更を event に記録します。ただし `register build` では、別 project の項目が見つからない・読めないときは `WARN:` を出してその先行項目を飛ばし、一覧の作成を続けます。設定に無い project を指すときは `register build` でもエラーです。実行はすべての先行項目が `done` / `decided` の場合だけ許可し、`rejected` / `deferred` では進めません。直接の `exec run --register` は未完了の先行 ID と状態を表示して停止し、routine の sweep（`--register-filter`）と夜間 queue は対象を飛ばして理由を出力します。夜間の理由は朝報告にも残し、状態を自動で `waiting` に変えません。スキップは件数上限に数えません。先行完了後の再選択は次回の実行で行います。`generated/pjr-index.md` の `depends_on` 列と、逆引きビュー `generated/pjr-dependent-items.md` で関係を確認できます。

`external_projects` に宣言した別名を `register add --project <別名> --commit` へ渡すと、相手のリポジトリの `node_modules/.bin/specdojo` を起動し、宣言した実 project ID で起票します。相手の登録簿の形式、名簿、`integration_branch`、commit は相手の CLI に任せ、呼び出し元は相手のファイルを直接変更しません。`--from <別名>:PJR-XXXX` は相手へ `<実 project ID>:PJR-XXXX` として渡すため、相手の CLI が存在を検証し、`derived_from` にも実 project ID が残ります。別 project への起票で `--source` を使う場合、相手の SpecDojo は 0.4.5 以上である必要があります。

外部 project への `register add` で `--section` と `--section-file` を使う場合、相手側の SpecDojo は 0.10.0 以上である必要があります。`--section-file` の相対パスは、呼び出し元の cwd から解決します。組の数・ファイル・相手の版は呼び出し元が、章名は相手の CLI が相手の template に照らして確かめます。どれかに不備があれば、相手の登録簿に何も書かずにエラーで止まります。

外部 project への `register add` で `--target-path`・`--target-rulebook` を使う場合は 0.4.7 以上、`--commit-type`・`--commit-scope` を使う場合は 0.6.0 以上、`--read-only` を使う場合は 0.23.0 以上が相手側に必要です。古い相手には、必要な版を示して起票の前に止まります。値の検査は相手の CLI が行い、`--target-path` は相手のリポジトリからの相対パスとして扱います。

外部 project への `register add --batch` は `--commit` と相手側の SpecDojo 0.12.0 以上が必要です。呼び出し元で YAML を検証し、各項目の `from` と `depends_on` の対象の別名を実 project ID に直して一括委譲します。相手側で 1 件の commit にまとめ、`-m` の `{id}` を全項目の ID に置き換えます。

カタログ・strategy を作る register 専用の approach は、文書 ID の代わりに作業単位を指定します。実行時の project を対象範囲とするため、未作成の文書や物理分割された domain も一つの todo で扱えます。`--source`・`--target-path`・`--target-rulebook` は使用しません。

```bash
specdojo register add --project prj-0001 --type todo --from PJR-AB12 \
  --title "カタログを作る" --topic catalog-planning \
  --approach catalog-planning --target domain:data-model
specdojo register add --project prj-0001 --type todo --from PJR-AB12 \
  --title "strategy を作る" --topic strategy-planning \
  --approach strategy-planning --target track:data-model
```

- `catalog-planning`: `catalog_path` が必要です。plan は既存カタログと DCT の kata・domain ごとの template を参照し、`catalog plan prompt` に沿った agent の判定、`catalog plan scaffold --from`、`catalog plan validate`、`catalog scaffold --plan`、`catalog validate` を完了条件として展開します。上流資料が不足する場合は `--input` で明示し、未確定事項を推測で補いません。
- `strategy-planning`: `catalog_path` と `schedule_path` が必要です。対象 track を担う epic が必要です。範囲は既存 strategy の scope、epic の `domains`、互換用 timeline の順に解決します。plan は既存カタログと Schedule の kata を参照し、`sch-strategy-<track>.yaml` の `scope.catalogs`・`approach_rules` の intent・担当の宣言、`schedule strategy generate`、`schedule build --track` の成功を完了条件として展開します。
- 対象はそれぞれ `domain:<id>` / `track:<id>` の 1 件です。ID は英小文字・数字・ハイフン、先頭は英小文字または数字、最大 63 文字です。個票の追加完了条件も plan に取り込みます。両 approach を schedule の成果物タスクへ指定することはできません。

`--source` は次の順で解釈します。コロンの前が対象 project の `repos[].name` と一致すれば `<repo>:<path>`、一致せず値に `/` または拡張子があればプロジェクトリポジトリのパス、残りは文書索引で解決する doc id です。パスはファイル、ディレクトリ、glob を受け付けます。ディレクトリと glob はファイルへ展開し、重複を除いた合計が 100 件を超えると停止します。この上限は広すぎるパターンによる読み取り範囲と plan の肥大化を防ぐためです。プロダクトリポジトリの手本は plan に `$SPECDOJO_REPO_<NAME>/<path>` として載ります。カタログは必須ではなく、いずれの形も見つからなければ起票時と実行時に理由を示して停止します。

新しい ID の authority、種類別の末尾、既存 ID との重複も起票時と実行時に検証します。既存 ID には対応する `*-maintenance` を使います。手本がカタログ成果物で、該当参照が `undecided` または未記入なら同じ実行で新 ID へ更新します。別 ID または `not-needed` なら上書きせず result へ申し送り、カタログ外とプロダクトリポジトリの手本は変更も参照更新もしません。`approach` を指定しない `--target` は複数回指定でき、従来どおり変更網羅検証の対象宣言として使えます。`register update` でも同じ検証を行います。

kata authoring は register 専用です。Schedule の task は対象成果物を起点にするため、「新しい kata ID + 0 件以上の手本」という target 契約を損なわずに表現できません。strategy の phase に指定した場合は plan 生成時に停止します。

別 project への `register add` は `--commit` が必須です。対象 project の登録簿に未 commit 変更がある場合、または統合ブランチがローカルに存在しない場合は、何も書き込まず終了コード 1 で停止します。元の worktree とブランチは変更しません。`close`、`reject` など別 project の状態遷移は受け付けず、対象 project の worktree での実行を案内します。

別リポジトリへの起票も `--commit` が必須です。起動する CLI は相手の `node_modules/.bin/specdojo` を優先します。これがなく、相手の `package.json` の `name` が `specdojo` の場合は、呼び出し元と同じ Node.js で `node <相手>/dist/specdojo.js` を起動します。SpecDojo 自身の clone では、先に `npm install` と `npm run build` を実行してください。`dist/specdojo.js` がない場合は `npm run build` を案内して停止します。相手のリポジトリ、起動する CLI、0.4.2 以上の版のいずれかを確認できない場合は、相手を変更せず停止します。相手の起票が失敗した場合は相手の標準出力・標準エラー出力と終了コードをそのまま引き継ぎ、push は行いません。外部 project の `close` などの状態遷移は委譲しないため、案内された相手のリポジトリで実行してください。

### 1.2. register update

承認つきの autopilot: `register update --autopilot approved --approval-ref <project>:PJR-XXXX` は、統括の承認済みの実行計画（`coordinator plan approve` で `decided` にした decision）を根拠に autopilot を付け、参照を update event の `approval_ref` に残します。`--by coordinator-orchestrator` で `--autopilot approved` を付けるときは必須です。`--approval-ref` は `--autopilot approved`・`--by`・`--reason`・commit の指定とだけ組み合わせられます。`<project>` は対象の project から見た統括で、設定の `coordinated_by.project` と同じ値（同じリポジトリなら project ID、別のリポジトリなら `external_projects` の別名）でなければなりません。記帳の前に次を確かめ、どれかを満たさなければ理由をまとめて終了コード 1 で拒否します。

- 対象が todo・issue で `open`、依存が止めていない。
- 対象の project の設定に `coordinated_by` があり、参照の `<project>` がそれと同じ。
- 参照先が計画の decision で `decided`、close の主体が統括の project の名簿の人、`--reason` の先頭の要約値が今の「決定内容」の表と一致、題の日付の終わりまでの期限内。
- 計画の表に、統括から見た対象の `ref`（`<manages の値>:PJR-XXXX`）と `repository` の行がある。同じ ID の別のリポジトリの project は、リポジトリが違うため取り違えません。

参照先の計画は、`coordinated_by` の宣言から統括の登録簿の Git の refs（統合ブランチと register のブランチ）を引いて読みます。同じリポジトリでも別のリポジトリでも同じ形です。`--project` で別の project を指す `update` は、`--by coordinator-orchestrator` の autopilot だけの更新（`--commit` 必須）に限って受け付けます。同じリポジトリなら対象の統合ブランチで記帳し、別のリポジトリ（`external_projects` の別名）なら `register add` と同じく相手の CLI に委ねます。参照の `<project>` は相手の `external_projects` のうち呼び出し元のリポジトリの統括を指す別名へ書き換えて渡し、その別名が無ければ止めます。相手の CLI が `--approval-ref` を持たないときは、警告して付与そのものを渡さず、終了コード 1 にします（`coordinator grant` ではその項目が `refused`）。ほかの `update` は今までどおり拒否します。

`register update --topic <slug>` は個票のファイル名と Frontmatter の文書 ID を同時に変更し、`docs/ja` 配下の旧文書 ID 参照を更新してから生成ビューを再生成します。変更は `action: update` の event に文書 ID の変更として記録されます。形式は英小文字・数字・単一ハイフン区切りに限り、変更先ファイルが存在する場合は書き込み前に停止します。

`register update --section <章の名前> --section-file <path>` は、個票の 1 つの章の本文を指定した Markdown ファイルの内容で差し替えます。章は見出しの番号を除いた名前（`完了条件`、`作業内容` など）で指定します。同じ章の英語の名前（`Done criteria`、`Work items` など）でも指定できます。`完了条件` の章は、以前の英語の見出し `Completion criteria` でも指定できます。指定した章の見出し行（`## 3. 完了条件` など）はそのまま残し、次の同じ深さ（またはそれより浅い）見出しまでの本文だけを置き換えます。ほかの章や Frontmatter は変更しません。章の本文には、章より 1 段深い小節の見出し（`###`）を含められます。章の見出し（`##` 以浅）や `####` 以深の見出しを含むファイルは拒みます。個票に存在しない章名、読み込めないファイル、または `###` 以外の Markdown 見出しを含むファイルを指定した場合はエラーになり、個票は変更されません。変更は `action: update` の event に `field: section` として記録され、`--commit` と併用した場合は変更された個票とイベントファイルのみが commit されます。

`register update` は、個票の「作業内容」の表の行と章の末尾への追記も扱えます。表の列は見出しの名前（`No`・`作業`・`担当`・`状態`・`メモ`。英語の個票は `Work item`・`Owner`・`State`・`Notes`）で探すため、列の並びが違っても使えます。セルの中の `\|` は列の区切りとして扱いません。

- `--work-row <No>` は指した行を更新します。繰り返しまたはカンマ区切り（`--work-row 1,2 --work-row 3`）で複数の行を指定でき、列の値は全行に同じものを使います。列は `--work-title`・`--work-owner`・`--work-status`・`--work-memo` で指定し、少なくとも 1 つが必要です。空や重複の No は拒否します。
- `--work-add <作業>` は表の末尾へ行を足します。No は既存の最大の No の次で、`--work-owner`・`--work-status`（既定は `open`）・`--work-memo`（既定は `-`）を同時に指定できます。
- `--section <章の名前> --append <text>`（または `--append-file <path>`）は、章の本文を消さずに末尾へ段落を足します。`--section-file`・`--append`・`--append-file` を混在でき、章名の列と本文指定の列をそれぞれの出現順で組にします。章の差し替え、表の行の編集、追記の順で適用し、追記同士は指定順に適用します。
- 指した行・列・章が無いとき、`--work-row` と `--work-add` を同時に指定したとき、`--topic` と同時に指定したときは、個票を書き換えずにエラーで止まります。
- 書き換えた表は列幅をそろえて書き、ほかの行と章は変えません。`--dry-run` は変わる行を `-`/`+` で示して書きません。変えた行や追記した章は、`action: update` の event に `field: section`（`作業内容 row 1: 状態`、`対応結果 appended` など）として記録され、`register history` で読めます。
- `--batch` の項目では、`sections`（章の名前から置き換える本文への対応）・`appends`（章の名前から追記する本文への対応）と、`work_rows`（`no` と `title`・`owner`・`status`・`memo`）または `work_adds`（`title` と `owner`・`status`・`memo`）で同じ指定ができます。行番号は `no: 1` のように書き、キーを引用符で囲んでも囲まなくても同じです。1 項目だけでも使え、行ごとに異なる値を指定できます。

これらを組み合わせた更新は、1 回のコマンドで個票を更新し、event を 1 件だけ追加します。`--commit` を付けると commit も 1 件です。いずれかの章・行・列が見つからないときや引数が不正なときは、個票と event をどちらも変更せずに止まります。

```sh
specdojo register update --project prj-0001 --id PJR-AB12 \
  --section 完了条件 --section-file tmp/new-criteria.md \
  --section 対応結果 --append-file tmp/result-note.md \
  --work-row 1,2,3 --work-status done --commit
```

```sh
specdojo register update --project prj-0001 --id PJR-AB12 \
  --work-row 1 --work-status done --work-memo "実装済み"
specdojo register update --project prj-0001 --id PJR-AB12 \
  --work-add "確かめ" --work-owner specdojo-orchestrator
specdojo register update --project prj-0001 --id PJR-AB12 \
  --section 対応結果 --append-file tmp/result-note.md
```

`--section` と `--section-file` はどちらも繰り返し指定でき、指定した順に組にして複数の章を 1 回の記帳（1 件の event と 1 回の commit）で差し替えます。event には本文が変わった章ごとに `field: section` を指定順に記録します。数が合わない場合、同じ章を 2 回指定した場合、いずれかの組が上記のエラーに当たる場合は、どの章も書き込まずにエラーになります。

```bash
# 完了条件の章本文をファイルから差し替える
specdojo register update --project prj-0001 --id PJR-AB12 \
  --section 完了条件 --section-file tmp/new-criteria.md

# 作業内容の章本文を差し替えてコミットする
specdojo register update --project prj-0001 --id PJR-AB12 \
  --section 作業内容 --section-file tmp/new-tasks.md --commit

# 作業内容と対応結果の章を 1 回の記帳で差し替えてコミットする
specdojo register update --project prj-0001 --id PJR-AB12 \
  --section 作業内容 --section-file tmp/new-tasks.md \
  --section 対応結果 --section-file tmp/new-results.md --commit
```

### 1.3. register start / wait / review / close / reject / defer / reopen

`register close --complete-work` は、作業内容の表の残る行をまとめて `done` にしてから close の検査を行い、表の変更と状態遷移を同じ event・commit に含めます。メモと既存の `done` 行は保持し、複数の `--id` では全項目に適用します。作業を確認した場合だけ明示してください。省略時は従来どおり、理由のない未完了行があれば止まります。`_TODO_` の残る行や、No・状態の列がない表、空・重複の No、列数の合わない行は、一括完了を指定しても書き込まずに拒否します。表がない個票では行を変更しません。`--dry-run` は変更する行を表示し、個票と event を書きません。

```sh
specdojo register close --project prj-0001 --id PJR-AB12 \
  --complete-work --conclusion "全作業を確認済み" --commit
```

`item_type: note` の `open` は継続して更新できる記録を表します。使い終わった note は `register close --id <id> --conclusion <text>` で `done` にします。`--conclusion` は必須で、移した先または古くなった理由を書きます。`--status` を省いた場合も `done` になり、`decided` など他の状態や結論の省略は終了コード 1 で拒否します。`register reject` / `register defer` も終了コード 1 で拒否し、使い終わった note は close で done にするよう案内します。`register build` の状態別一覧では done の note は open の一覧から外れ、必要になれば `register reopen` で `open` に戻せます。対応・回答・判断が必要な場合は `todo` / `question` / `decision` など目的に合う別の `item_type` で起票します。本文の追記や修正には `register update` を使用できます。

状態遷移の `close`・`reject`・`defer`・`reopen`・`start`・`wait`・`review` は、`--id` の繰り返しまたはカンマ区切り（`--id PJR-AAAA,PJR-BBBB`）で複数の項目を受け取ります。ほかのオプションは全項目に同じ値を使い、同じ ID を 2 回指定すると書き込まずに終了コード 1 で止まります。`--commit` では全項目を 1 回の commit（同期を有効にした project では 1 回の push）に入れ、既定の件名は `docs(register): <command> PJR-AAAA, PJR-BBBB`、本文は 1 行ずつ `- <ID>: <title>` で、末尾に `Register-Event:` と `Refs:` の行が入ります。`-m` の `{id}` はカンマで区切った ID の並びに置き換えます。どれかの項目の検証・書き込み・再生成が失敗した場合は、書き込んだ個票と event を HEAD へ戻し、どの項目も commit せずに終了コード 1 で止まります。`--commit` が無い場合は指定の順に書き、最初の失敗で止まります。`wait` の旧 `--conclusion` は `--reason` の非推奨の別名です。この版では受け付け、標準エラーに `--reason` への置き換え例を出します。`close` などの終端コマンドの `--conclusion` は正規の指定です。

### 1.4. register triage

project 間の受信箱: `register add --project <別の project>` は、起票した側の project を add event の `origin_project` に自動で残します（`--origin-project <id>` で明示も可。受け手自身の ID は残しません）。外部の project への起票では、相手の SpecDojo が 0.17.0 以上のときだけ渡し、古い相手には渡さずに警告します。相手が別のリポジトリなら、起票元のリポジトリの名前も `origin_repository` に残します（`--origin-repository <name>` で明示も可）。明示しなければ設定の `repository_name`、それも無ければディレクトリ名を使い、記録する名前を標準エラー出力に 1 行示します。公開しないリポジトリから公開の登録簿へ起票する前に、公開してよい名前を `repository_name` に書いておくことを勧めます（[[specdojo:specdojo-config-reference|設定リファレンス]] の「`external_projects`のキー」）。`origin_repository` のある起票は、受け手と同じ ID の project からでも起票元として残ります。相手の CLI が `--origin-repository` を持たないときは、警告して渡しません。`register build` は、`origin_project` か、`derived_from` が別の project の項目（`<project>:PJR-XXXX`）を指す `open` の項目のうち、`triage` event の無いものを `generated/pjr-inbox.md` に起票の古い順で表示します。`register triage --id <ID> --note <text> [--priority-proposal high|medium|low] [--created <ID>:question|handoff] --by <actor>` は、個票の `入力` 節へ仕分けの 1 行（優先度の案・理由・起票した項目）を足し、`triage` event を残します。状態・`priority`・autopilot は変えません。受信箱に無い項目（よそから来ていない・`open` でない・仕分け済み）は終了コード 1 で拒否します。別 project の `--project` は指定できず、受け手の作業場所で実行します。agent を起こす仕分けは [[specdojo:command-reference-orchestrator|CLIコマンドリファレンス（オーケストレーター）]] の「orchestrator」の `orchestrator inbox-triage` を参照してください。

### 1.5. register changes

`register changes --project <id> [--format table|json] [--only requests] [--no-ack]` は、前に読んだ位置（カーソル）より後の登録簿の変化を数えて一覧にします。数えるのは、新しい項目（`add` の event）、状態の遷移（`start`・`wait`・`review`・`close`・`reject`・`defer`・`reopen` の event と、状態を変える `update`）、受信箱に新たに載った項目です。欄の書き換えだけの `update`・`triage` などは数えません。作業ツリーではなく、`coordinator collect` と同じ Git の refs（統合ブランチと、`sync` を有効にした project の register のブランチのローカルとリモート追跡）から読み、`git fetch` はしません。ref の commit がカーソルと同じ project は event を読みません。`--project` が `coordinator.manages` を持つ統括の project なら、管理する全 project を `coordinator collect` と同じ鍵（`(project_id, repository)`）とラベル（`<label>:PJR-XXXX`）で読みます。

- カーソルは `<git-common-dir>/specdojo/register-changes/<project_id>.json` に置き、worktree をまたいで 1 つです。commit されず、`.specdojo/` には書きません。カーソルが無い初回と、カーソルに位置の無い project は、今の位置を覚えるだけで変化を数えません。
- `--no-ack` を付けなければ、読んだ位置までカーソルを進めます。`--no-ack` は変化を見るだけで、カーソルを書きません。
- 環境変数 `SPECDOJO_REGISTER_CHANGES_CURSOR` にカーソルのファイルのパスを渡すと、`--commit` 付きの `register` のコマンドは自分が commit した event をそのカーソルに既読として書きます。`register changes` はそれらを数えません（オーケストレーター自身の起票や遷移を通知しないため）。
- 終了コードは、すべて読めたら変化の有無によらず 0、読めない project があれば 2（理由を `unreadable` として出し、その project のカーソルの位置は残す）、宣言や引数の誤りは 1 です。JSON は `counts`（`total`・`new`・`transition`・`inbox`）・`projects`（project ごとの状態と読んだ ref の commit）・`changes`（変化ごとの `ref`・`kind`・event）を持ちます。
- `--only requests` は、依頼だけを一覧にし、ほかの変化は件数だけを 1 行で示します。依頼は、受信箱に新しく載った項目（ほかの project からの起票）と、同じ project へほかの人が新しく起票した項目です。`source` の列が、受信箱（`inbox from <起票元>`）かほかの人の起票（`other author`）かを示します。両方に当てはまる項目は 1 件で、件数は `inbox` に数えます。カーソルは一覧に出さなかった変化の分も進むため、後で見たいときは `--no-ack` を付けます。
- ほかの人の起票は、個票を足した commit の作成者（author）のメールが、手元の Git の `user.email` と違うことで見分けます。自分の手元で動く agent の起票は自分の起票とみなします。自分でも別のメールで commit すれば（ホスティングの画面での編集など）、ほかの人とみなします。`user.email` が無いときは、stderr に 1 行案内して受信箱の項目だけを数えます。メールと名前は、出力にもカーソルにも残しません。
- `--only requests` の JSON は `only`・`counts`（`total`・`inbox`・`other_author`）・`other_changes`（`total`・`new`・`transition`）・`projects`（`author_check` は、ほかの人の起票を見分けられたか）・`requests`（項目ごとの `ref`・`sources`・`origins` など）を持ちます。
- 設計は [[specdojo:coordinator-orchestrator-guide|統括オーケストレーター設計ガイド]] の「register の変化の通知」を参照してください。

### 1.6. register history

`register history` は `events/pjr-XXXX.yaml` を読み、個票単位の追加（`added`）と変更（`updated`）を発生順に出力します。event 導入前または未移行の期間だけ Git 履歴を読み、削除（`removed`）を含む従来の履歴と統合します。event は発生日時・actor・action・reason・遷移前後状態・変更フィールドを保持するため、複数遷移を1コミットへまとめても粒度を失いません。比較対象は登録項目一覧の列と `block_reason`、`approach`、`targets`、`sources`、`target_path`、`target_rulebook`、`derived_from`、`depends_on` です。

CLI が知らない `changes[].field` の欄名は、表示・集計から外して読み込みを続けます。同じプロセスではファイルと欄名ごとに 1 回、欄名と記帳ファイルを示す `WARN:` を標準エラー出力へ出します。追記・マージでは未知の欄の値も保持します。`exec run` の統合で記帳と個票の両方が競合したときは、個票の未知の欄を、記帳で最後に変えた側に合わせます。統合先が最後に消した欄は、個票からも消えます。欄名以外の形・型・時刻・状態遷移の検査は従来どおりで、CLI が未知の欄を新しく記帳することはできません。書き込み用の schema の許容範囲も変えません。

実行には欄の意味を理解する必要があります。`exec run --register`（`--resume`・`--dry-run` を含む）・`exec plan --register`・夜間の autopilot は、記帳の最新値に未知の欄が残る項目を、agent の起動前に拒否します。項目 ID・欄名・記帳ファイルと、`npm install --save-dev specdojo@latest`（グローバル導入なら `npm install -g specdojo@latest`）による更新を案内します。更新後は、その欄を認識する版で再実行してください。複数 ID の指定・`--register-filter`・夜間の実行は、その項目だけを飛ばして他の項目を続けます。後の記帳で未知の欄が空（空文字・`-`・`_TODO_`）に戻っていれば止めません。`false`・`0` などは空とはみなしません。

登録簿由来の既存 plan を渡す `exec run --plan`・`exec trial run --plan` と、`exec smoke --register` も同じ検査を行います。`exec resume` は schedule 用であり、登録項目の再開には `exec run --register <ID> --worktree --resume` を使います。`exec resume --task <PJR-ID>` に未知の欄を持つ項目を渡した場合も、更新を案内して拒否します。表示・一覧・起票・更新・状態遷移・統合・同期は、この実行用の検査では止めず、従来どおり警告して続けます。この保護は 0.22.5 以降で働き、それ以前の CLI の実行は防げません。

### 1.7. 専用ブランチの操作

`sync.enabled: true` の project では、`--commit` は現在の作業ツリーではなく登録簿の専用ブランチへ記帳して push し、schedule の実行イベントは exec-events のブランチへ同期します。0.19.0 で廃止した `register_sync` を設定に残していると、設定の読み込みが移行手順を示すエラーで止まります（[[specdojo:specdojo-config-reference|設定リファレンス]] の「`register_sync` の廃止」）。別 project への起票と `external_projects` 経由の起票も、対象 project の設定に従います。`--commit` のない register 操作と `--dry-run --commit` は同期しません。ブランチ名と範囲は [[specdojo:specdojo-config-reference|設定リファレンス]] の「`sync` のキー」、ロックは [[specdojo:register-operation-guide|登録簿運用ガイド]] の「専用ブランチへの同期（v0.10.0）」、再 push の上限と失敗時の復旧は同じガイドの「同期の失敗から復旧する」を参照してください。

| オプション           | 用途                                                                                                                                             | 対象                             |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------- |
| `--sync <種類>`      | `register`・`exec-events`・`routine`（報告ブランチ）の 1 本だけを処理する。省くとこの順に 1 本ずつ処理し、止まった時点で後のブランチには進まない | `branch-push` / `branch-refresh` |
| `--dry-run`          | 何も変えず（ロックも fetch もしない）、予定と検査の結果を表示する                                                                                | `branch-push` / `branch-refresh` |
| `--staged`           | index を調べる（pre-commit 向け）。`--range` とのどちらか一方が必須                                                                              | `branch-guard`                   |
| `--range <range>`    | 範囲の commit を調べる（pre-push・CI 向け）                                                                                                      | `branch-guard`                   |
| `--all-projects`     | 設定の `projects` のうち同期が有効な project を順に検査する。`external_projects` は対象外で、`--project` と併用できない                          | `branch-guard`                   |
| `--commit <commit>`  | push する先端（必須）                                                                                                                            | `branch-check`                   |
| `--base <commit>`    | push 先の現在の先端。省略または全 0 のときは、リモートにない commit だけを調べる                                                                 | `branch-check`                   |
| `--remote-ref <ref>` | 更新する ref。それが指す専用ブランチの範囲で調べ、どの専用ブランチでもなければ何もしない。省略時は register のブランチ                           | `branch-check`                   |

#### 1.7.1. register branch-merge

`register branch-merge` は、`sync` のリモートブランチを register、exec-events、routine の報告ブランチ（`<branches.routine.branch>-reports`）の順に fetch し、現在のブランチへ `--no-ff` で取り込みます。lease のブランチは取り込まないため、lease commit は統合履歴と統合ブランチの push 範囲に入りません。報告ブランチは無ければ飛ばし、公開済みと同じ作業ツリーの写しを片づけてから merge します。未公開の写しと衝突するときは報告の取り込みだけを見送り（`deferred`、終了コード 0）、日次公開後に再実行します。

取り込みの merge commit の題名は `chore(register): merge <sync-branch> into <branch> (<対象>)` です。`<対象>` には、取り込んだ記帳の項目（register は `PJR-XXXX`、exec-events はタスク ID、報告はファイル名）を 3 件まで挙げ、残りは `+<件数>` と書きます。

取り込み済みのブランチ、専用ブランチ上、同期が無効な場合は何もしません。専用ブランチが進んでいても、merge でファイルが変わらないとき（`register branch-refresh` が統合ブランチを取り込んだだけのときなど）は、merge commit を作りません。staged の変更・進行中の merge・同期範囲の未 commit 変更、detached HEAD、ブランチの範囲外の変更は終了コード 1 で止め、後の取り込みへ進みません。衝突は中止しますが、報告の衝突（add/add を含む）だけは同期側の版で解き、`Resolved conflicts with the <sync-branch> version ...` に示します。統合済みの旧 `routines/leases/`・`watch/`・`runs/job/` の記録は保持し、履歴を書き換えません。lease、日次公開、導入時の未統合報告の移し方は [[specdojo:command-reference-exec|CLIコマンドリファレンス（exec）]] の `routine` を参照してください。

同期が有効な project では、次のコマンドがタスクや個票を読む前に、同じ取り込みを自動で行います。

| コマンド                                                    | 取り込む時点                                                                                                 |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `exec run --register`（in-place）                           | 実行の開始時                                                                                                 |
| `exec run --register --worktree`（`--resume` を含む）       | 実行の開始時、項目ごとの worktree の作成前と再開の前（その項目か依存先の記帳が増えたときだけ）、run の終わり |
| `exec run --task`・`exec run --auto`（`--parallel` を含む） | 実行の開始時。`--loop` ではさらに次の回を始めるたび                                                          |
| `exec resume`・`exec cycle`・`exec plan`                    | 開始時                                                                                                       |

- 項目ごとの worktree の作成前と再開の前は、その項目と `depends_on` の項目の個票・イベント、または項目を特定できないファイルが増えたときだけ取り込みます。並行するほかの項目の記帳、exec のイベント、routine の報告は見送り（`left ... for a later intake`）、run の終わりか次の取り込みでまとめて入ります。項目自身の個票は、常に公開済みの最新の内容で worktree に入ります。
- 成功した統合の後の取り込みは、run の終わりに 1 回だけ行います（統合のたびに `left the sync branch intake of <ID> for the end of the run` を出力します）。それまで、統合した項目の `review` と対応結果は専用ブランチにだけあります。post-review を使う run は、統合のたびに取り込みます。run の終わりの取り込みに失敗したときは、終了コード 1 で原因と `register branch-merge` の案内を示します。項目の統合と専用ブランチの記帳は、そのまま残ります。
- 統合ブランチに取り込んでいない記帳が手元の専用ブランチ（ローカルとリモート追跡の ref）にあると、登録簿のビューの作り直し（`build --only register`）と、統合ブランチの `guarded-push`（`--dry-run` を含む）が `Warning: ... holds bookkeeping that is not taken in yet` を標準エラー出力に出します。処理は止めません。fetch はしないため、ほかの利用者が公開したばかりの記帳は対象外です。統合ブランチを `main` へ昇格する前にも `register branch-merge` を実行してください。
- 失敗したときは、agent の起動も claim もせずに終了コード 1 で止まり、原因と直し方を示します。リモートへ届かないときも同じです。`--loop` の 2 回目以降で失敗したときは、新しいタスクを始めず、実行中のタスクの終了を待って止まります。
- 取り込みに関係しない未 commit の変更は、そのまま残します。
- `--dry-run` は取り込まず、取り込む予定のブランチだけを示します（`exec plan` を除く）。`exec run --register <ID> --dry-run` は、手元にない項目を登録簿の専用ブランチから探し（fetch だけを行います）、あれば取り込めば見つかることを示します。その項目の agent と plan は表示しません。どちらにもない項目は `Register item not found` で止まります。
- `exec plan` は、同じ作業ツリーで別の実行（`exec run --register --worktree` を除く）が動いている間は取り込まず、今のファイルを読みます。agent が呼び出した exec のコマンドも取り込みません。どちらも、実行中の作業ツリーの HEAD を動かさないためです。
- `exec run` の `--deliverable`・`--plan`・`--job` と、`exec status` や `register list` などの参照のコマンドは取り込みません。最新の記帳が要るときは、先に `register branch-merge` を実行してください。

#### 1.7.2. register branch-guard

`register branch-guard` は、専用ブランチの外で同期するファイル（`project_register_path`、`execution_path/exec/events/`、作成済み報告ブランチの `execution_path/reports/`）を直接変えた変更を検出し、終了コード 1 で一覧を出します。変更は、merge で取り込んだ親が専用ブランチから受け取った内容と一致する場合だけ許します。専用ブランチ自身の commit と、develop を経由して feature に入った取り込みも許します。`--range` では、履歴に routine のブランチの取り込み（routine のブランチ自身の commit を merge の 2 つ目以降の親に持つ merge）を含まない commit、つまり routine のブランチが初めて取り込まれるより前に入った commit の、routine の範囲のファイルを違反にしません。境目は commit の時刻ではなく履歴で決めるため、routine のブランチが最初の記録を受け取った後に手で commit した記録も外れます。取り込みの後の commit の直接の変更は違反です。どれかの専用ブランチ上での `--staged` は何もせず、範囲は `register branch-check` が調べます。同期が未設定の project では検査しません。

#### 1.7.3. register branch-check

`register branch-check` は、専用ブランチへ push する commit について次の 2 つを検査します。

- 範囲: `--base` から `--commit` までの各 commit が、そのブランチの範囲（register のブランチは `project_register_path`、exec-events のブランチは `execution_path/exec/events/`、routine の報告ブランチは `execution_path/reports/`）の外のファイルを含まないことです。ただし、`register branch-refresh` による統合ブランチの取り込みは許します。リモートの統合ブランチ（手元の `refs/remotes/<remote>/<integration_branch>`）にある commit は調べず、2 つ目の親がそこにある merge は、2 つ目の親との差で調べます。merge で範囲の外を書き換えていれば、そのファイルを違反にします。
- 形: register のブランチで、先端の tree の個票とイベントの形（個票とイベントの対応、event の schema、ID 一意性、状態連鎖、個票の ID とファイル名の対応）が `register build` と同じ検証に通ることです。

違反は、commit とファイル、内容、直し方を標準エラー出力へ出し、終了コード 1 で止まります。同期が未設定の project では検査しません。別の project から `external_projects` で起票した commit も、同じブランチへ入るため同じ検査を通ります。pre-push の hook は `tools/check-register-push.mjs`、CI は同じコマンドを `--commit "$GITHUB_SHA" --base "<push 前の sha>" --remote-ref "$GITHUB_REF"` で流します。

#### 1.7.4. register branch-push

`register branch-push` は、設定した `remote` の専用ブランチへだけ push します。push の先を変える引数はありません。ブランチの状態ごとの動作は次のとおりです。

| 手元 | リモート | 動作                                                                                                                                                              |
| ---- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 無い | 無い     | リモートの統合ブランチ（`integration_branch`、省略時は `project/<project-id>/develop`）の先端から作って push する。手元にしかない統合ブランチの commit は含めない |
| 無い | ある     | 手元のブランチを作るだけで、push しない                                                                                                                           |
| ある | 無い     | 手元のブランチをそのまま push する                                                                                                                                |
| ある | ある     | 復旧として、止まった rebase を続け、`pull --rebase` から push までを流し直す（再 push の上限は登録簿運用ガイドの「同期の失敗から復旧する」を参照）                |

- 検査: push の前に `register branch-check` と同じ検査を流し、違反があれば push しません。
- リモートに統合ブランチが無い場合: 手元の統合ブランチの先端から作り、その旨を案内します。リモートに無い commit が範囲の外として止まれば、先に統合ブランチを push してください。
- 専用 worktree: 無ければ作ります。既存の worktree が設定の置き場と違うときは、`Worktree:` の行に置き場と `git worktree remove` のコマンドを添えます。置き場は [[specdojo:specdojo-config-reference|設定リファレンス]] の「同期ブランチの専用 worktree の置き場」を参照してください。
- 終了コード 1 で止まる場合: 同期が無効、検査の違反、衝突、未 commit の変更です。理由か、対象のファイルと直し方を出します。記帳済みのファイルとローカルの commit は消しません。`--dry-run` も、実際の実行が止まる場合（検査の違反・衝突・未 commit）は終了コード 1 を返します。
- 出力: `sync` の project では、各ブランチの出力の前に `[<ブランチ名>]` の行を出します。

#### 1.7.5. register branch-refresh

`register branch-refresh` は、リモートの統合ブランチ（`<remote>/<integration_branch>`）を専用ブランチへ `--no-ff` で merge して push します（件名は `chore(register): merge <integration_branch> into <sync-branch>`）。専用ブランチは develop へ一方向に取り込むだけのため、develop で変えた workflow や設定のファイルはこのコマンドで届けます。

専用ブランチのロックの中で、先に `register branch-push` と同じ処理で手元の記帳を公開し、統合ブランチを fetch してリモート追跡の ref（`refs/remotes/<remote>/<integration_branch>`）を更新してから merge します。すでに含んでいれば何もしません。取り込みの後の `register branch-merge` は、手元の develop がリモートの develop を含んでいれば、記帳の差だけを取り込みます。

次の場合は終了コード 1 で止まります。

- 専用ブランチがまだ無い場合と、リモートに統合ブランチが無い場合です。routine の報告ブランチだけは、まだ無ければ飛ばします。
- merge が衝突した場合です。merge を中止し、統合ブランチで同期するファイルを直接変えたことを原因として案内します。
- `register branch-check` と同じ検査に違反がある場合と、push が拒まれた場合です。merge を手元から外します。push の拒否では再実行を促します（取り込みの merge は `pull --rebase` で平らにしません）。

### 1.8. register scaffold

```sh
specdojo register scaffold --project prj-0001
```

### 1.9. register views

各書き込みコマンドは現在値を個票へ、event を項目別イベントファイルへ反映します。同じ現在値になる操作の再実行では event を追加しません。`register build` は個票とイベントファイルの対応、event の schema、ID 一意性、時刻順、直前イベント参照、状態連鎖、最新 event と現在値の一致を検証します。

設定の `output_locale` を `en` にすると、一覧と派生ビューの見出し・表の列・説明、`register` の画面の表示とエラーを英語で書きます（[[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]]）。件名などのデータは訳しません。新しい個票も英語の雛形から作ります（`kata_locale` には従いません）。`orchestrator handoff`・`notice apply` などが起票する個票も同じです。すでにある個票の見出しは書き換えません。章と「作業内容」の表は日本語と英語のどちらの名前でも読み書きするため、両方の言語の個票が混ざっていても使えます。`--input` で足す章の見出しは、その個票の言語に合わせます。雛形を利用リポジトリに取り出しているときは、英語版（`docs/en/specdojo/templates/`）も取り出すか用意してください。日本語版だけがあれば、それを使います。

```sh
specdojo build --only register --project prj-0001
```

### 1.10. register renumber

`renumber` による ID 重複の復旧手順、登録の判断、type の選び方、状態遷移、個票の作成などの台帳運用は [登録簿運用ガイド](../guides/register-operation-guide.md) を参照します。

```sh
specdojo register renumber --project prj-0001 --id PJR-0137 --to PJR-0140
```

### 1.11. register log

`register log [--project <id>] [--since <日付>] [--until <日付>] [--status <状態...>] [--limit <件数>] [--json]` は、記帳の commit を除き、期間内に変わった登録項目を 1 項目 1 行で新しい順に出します。1 行に、日付・ID・種類・今の状態・commit（`<リポジトリ>:<短縮 hash>`、最大 3 件）・件名・結論が並びます。続けて、登録項目の無い commit の一覧と、除いた commit の件数を出します。読み取り専用で、`git fetch` もしません。使い分けは [[specdojo:register-operation-guide|登録簿運用ガイド]] の「台帳の変更を追う」を参照してください。

| オプション             | 用途                                                                                                                         |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `--since` / `--until`  | 期間（`YYYY-MM-DD`、両端を含む、`run.register_date_timezone` の暦日）。`--since` の既定は `--until` か今日の 30 日前         |
| `--status <status...>` | 今の状態で項目を絞る（空白かカンマ区切り）。登録項目の無い commit は絞らない                                                 |
| `--limit <count>`      | 項目と、登録項目の無い commit の、それぞれの表示の上限（既定 50）。総数は見出しと JSON の `counts` に出る                    |
| `--json`               | JSON で出す。`items`（`commits` は全件）・`unregistered`・`counts`・`repositories`（読んだ ref と commit、読めなかった理由） |

- 載せる項目は、期間内に起票か状態の変化があったものと、成果物の commit があったものです。欄の書き換えだけの項目は載せません。日付は、期間内で最後に状態か成果物が変わった日です。選んだ項目の commit は、期間より前のものも出します。
- 項目の値と event は、`register changes` と同じ Git の refs（統合ブランチと、`sync` を有効にした project の register のブランチ）から読みます。どれも無ければ今の `HEAD` を読みます。commit していない記帳は出ません。
- commit は、プロジェクトのリポジトリ（`project` と表示）と `repos` のプロダクトリポジトリの統合ブランチから読みます。ブランチが無ければ `HEAD` を読みます。統合前の commit は出ません。
- 記帳かどうかは題名でなく、変えたパスで決めます。同じリポジトリの project の `project_register_path` と `execution_path` だけを変えた commit が記帳です。記帳しか無い項目の commit の欄は `-` です。merge は、merge 自身が成果物を変えたときだけ出します。
- 項目との対応は、`Refs:`、`Refs:` のある merge が取り込んだ範囲、個票・event・実行記録のパス、題名の中の ID の順に決めます。付け替え前の ID は今の ID に読み替えます。別の project か、別のリポジトリの値を指す `Refs:` の commit は、件数だけを数えます（読める形は [[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] の `commit_subject_template` の説明）。
- 終了コードは、すべて読めたら 0、読めないプロダクトリポジトリがあれば 2（残りの結果は出す）、引数や設定の誤りは 1 です。

### 1.12. register show

`register show --id <PJR-ID> [--project <id>] [--section <章の名前>]... [--diff] [--json]` は、1 つの項目の最新の個票と、その項目を `Refs:` で指す commit をまとめて出します。統合の前に実行の結果を確かめるときや、閉じる前に見直すときに使います。読み取り専用で、`git fetch` もしません。executor・reporter の環境でも使えます。

```sh
# 個票の全部の章と、commit・変えたファイルの一覧を見る
specdojo register show --project prj-0001 --id PJR-0012

# 完了条件と対応結果だけに絞り、差分の全文も見る
specdojo register show --project prj-0001 --id PJR-0012 --section 完了条件 --section 対応結果 --diff
```

| オプション         | 用途                                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `--id <PJR-ID>`    | 項目の ID（必須）。小文字でもよい                                                                                                    |
| `--section <name>` | 出す章の名前（見出し番号を除いた名前、繰り返し可）。日本語と英語のどちらの名前でもよい。省くと全部の章を出す                         |
| `--diff`           | commit ごとの差分の全文も出す                                                                                                        |
| `--json`           | JSON で出す。項目の値・`source`（読んだ場所）・`sections`・`repositories`（`commits` ごとに `integrated`・`branches`・`files` など） |

- 個票は、`sync` が有効なら登録簿の専用ブランチから読みます。手元とリモート追跡のうち、新しい方を選びます。無効なら作業ツリーから読み、commit していない変更も出ます。どちらを読んだかは `read from:` の行と `source` に出ます。`sync` が有効でも専用ブランチが無ければ、警告して作業ツリーから読みます。
- commit は、`repos` のプロダクトリポジトリと、プロジェクトのリポジトリ（`project` と表示）の、手元とリモート追跡の全部のブランチから古い順に出します。統合ブランチに入っていれば `in <統合ブランチ>`、入っていなければ `NOT in <統合ブランチ>; on <commit を含むブランチ>` と示します。統合ブランチは設定の `integration_branch` で、プロダクトリポジトリで省いていれば今のブランチです。見つからないときは、入っているかを判定しません。
- 対応は commit の本文の `Refs:` だけで決めます。題名や個票のパスからは推測しません（`register log` とは違います）。読める形は `register log` と同じで、別のリポジトリの値が付いた commit は出しません。付け替え前の ID を指す commit も出しますが、その ID を今は別の項目が使っていれば出しません。
- 取り込んだだけの merge と、プロジェクトのリポジトリで登録簿と実行記録だけを変えた commit は出さず、`left out` に件数を出します。成果物も変えた commit では、登録簿と実行記録のファイルを一覧と差分から除きます。
- 画面には、commit ごとに 30 ファイルまで出します。`--json` には全部が入ります。
- 終了コードは、すべて読めたら 0、読めないリポジトリがあれば 2（残りの結果は出す）、無い ID・無い章・引数や設定の誤りは 1 です。無い ID では、近い ID と探し方を示します。

## 2. 関連ガイド

| 詳細                     | 参照先                                                    |
| ------------------------ | --------------------------------------------------------- |
| 登録簿運用               | [登録簿運用ガイド](../guides/register-operation-guide.md) |
| exec運用（経路の選び方） | [exec運用ガイド](../guides/exec-operation-guide.md)       |
