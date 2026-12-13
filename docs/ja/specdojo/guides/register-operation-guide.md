---
specdojo:
  id: specdojo:register-operation-guide
  type: guide
  status: ready
---

# 登録簿運用ガイド

Register Operation Guide

プロジェクト登録簿の使い方を説明します。登録の判断、type の選び方、状態遷移、個票の作成、完了時の記録、派生ビューの扱い、台帳の変更の追跡、agent 実行・定期実行との連携を扱います。登録簿の記述ルール（構造・列・値の定義）は [[specdojo:pjr-rulebook|プロジェクト登録簿 作成ルール]] を、コマンドの一覧は [[specdojo:command-reference|CLIコマンドリファレンス]] を正本とします。

**対象読者**

- プロジェクトの課題、リスク、変更要求、意思決定などを登録・更新・実行するプロジェクト管理者、担当者

**この文書で分かること**

- 登録簿へ記録する判断基準、type と状態遷移、個票・派生ビュー、台帳の変更履歴の追い方、agent・routine との連携

**次に読む文書**

- 登録項目の実行経路は [[specdojo:exec-operation-guide|exec運用ガイド]]、コマンド詳細は [[specdojo:command-reference|CLIコマンドリファレンス]] を参照してください。

## 1. 登録簿の基本

登録簿が何を管理するか、いつ登録するか、type をどう選ぶかを示します。

### 1.1. 登録簿の位置づけ

プロジェクト登録簿は、プロジェクト立ち上げ時または進行中に発生する TODO、要確認事項、リスク、課題、変更要求、決定事項、備忘を一元管理する台帳です。

- 正本は各個票（`pjr-XXXX-<topic>.md`）です。登録項目一覧（`generated/pjr-index.md`）は個票から生成される一覧ビューです。
- 個票の Frontmatter は現在値、`events/pjr-XXXX.yaml` は変更履歴の正本です。Git は両者の保存・配布・レビューを担いますが、コミット粒度を業務イベントの粒度として扱いません。
- 文書 ID `<project-id>:pjr-index` の解決先は `project-register/generated/pjr-index.md` です。`controls/**/generated/` はdoc-indexの限定的な走査対象であり、一覧自身を `[[id]]` で参照できます。
- 一覧と、状態別・優先度別・担当者別などの派生ビューは `generated/` 配下に生成される派生物であり、直接編集しません。
- 立ち上げ時は、未整理の問題・判断を `issue` / `question` / `decision` で記録し、track ごとの `epic` を起票して子 todo でカタログや strategy を作成できます。
- register が起点と完了の判断を持ち、途中の進み具合は schedule が持ちます。成果物タスクの進捗は schedule の依存グラフで管理し、個々の成果物タスクを登録簿に二重管理しません。進行中に発生した計画外の単発対応・調査・判断は、引き続き登録簿で追跡します（[[specdojo:exec-operation-guide|exec運用ガイド]] の `実行経路の使い分け` を参照してください）。

関連ドキュメントの関係は次のとおりです。

```mermaid
flowchart LR
  PJR_ITEM["pjr-XXXX-&lt;topic&gt;<br>個別登録項目（正本）"]
  PJR_IDX["project-register/generated<br>pjr-index 登録項目一覧"]
  PJR_GEN["project-register/generated<br>登録簿内の補助一覧"]
  PM_GEN["controls/generated<br>controls 全体の派生管理ビュー"]

  PJR_ITEM --> PJR_IDX
  PJR_ITEM --> PJR_GEN
  PJR_ITEM --> PM_GEN

  classDef target stroke-width:4px
  class PJR_ITEM target
```

登録簿の初期生成には `register scaffold` を使います。

```bash
specdojo register scaffold --project <project-id>
```

### 1.2. 登録の判断基準

次のいずれかに当てはまる事項は、その場で処理せず登録簿に登録します。

- 会議、レビュー指摘、作業中の気づき、外部からの依頼のうち、後で対応・確認・判断が必要なもの
- プロジェクト立ち上げ時に、目的・スコープ・対象成果物を決めるために調査または判断が必要なもの
- 「誰かが覚えている」状態になっており、担当と期限を付けて追跡したいもの
- すぐに結論が出ず、経緯や判断理由を後から参照する可能性があるもの

逆に、次の事項は登録しません。

- schedule に展開された個々の成果物タスク（途中の進み具合は schedule で管理し、登録簿には二重管理しない。track 全体の着手承認と完了判断は `epic` で管理する）
- その場で完了し、後から追跡する必要がないもの

登録は `register add` で行います。ID は省略すると自動採番されます。

```bash
specdojo register add --project <project-id> --type todo \
  --title "在庫初期データの登録" --topic inventory-seed
```

別の project の作業ツリーから起票する場合は、対象 project と `--commit` を明示します。

```bash
specdojo register add --project prj-0002 --type todo \
  --title "共通 API の変更を追跡する" --topic shared-api-change \
  --from prj-0001:PJR-AB12 --commit
```

対象 project の `sync.enabled`（または `register_sync.enabled`）が有効なら、後述の register の専用ブランチへ記帳して push します。未設定なら `integration_branch`（省略時は `project/<project-id>/develop`）を開いている worktree を使い、無ければ一時 worktree を作ります。対象 project の名簿で `--by` を検証し、`register lifecycle` 枠の内側で起票、派生ビュー再生成、1 件の commit を行います。対象登録簿に未 commit 変更がある場合、または記帳先のブランチが存在しない場合は書き込みません。`--commit` のない別 project への起票と、別 project の項目に対する状態遷移は行えません。状態遷移は対象 project の作業ツリーで実行してください。

別リポジトリの project へ起票する場合は、`specdojo.config.json` のトップレベルに別名を宣言し、その別名を `--project` に指定します。

```json
{
  "external_projects": {
    "customer": { "path": "../customer-specdojo", "project_id": "prj-0002" }
  }
}
```

```bash
specdojo register add --project customer --type todo \
  --title "相手側で追跡する" --topic remote-follow-up \
  --from customer:PJR-AB12 --commit
```

呼び出し元は相手の登録簿を直接編集せず、相手にインストールされた SpecDojo 0.4.2 以上へ処理を渡します。`--from customer:PJR-AB12` は相手の実 project ID に置き換えて検証・記録されます。相手のリポジトリや CLI がない場合、版が古い場合、`--commit` がない場合は起票前に停止します。相手への状態遷移は、相手のリポジトリへ移動して実行します。

相手のリポジトリに呼び出し元と同じ ID の project がある場合（たとえば両方に `prj-0001` がある場合）は、次のように区別します。

- 起票元: add event に、起票元の project（`origin_project`）と、起票元のリポジトリの名前（`origin_repository`、主の作業ツリーのディレクトリ名）を残します。相手が同じ ID でも、別のリポジトリから来た項目として受信箱に載ります。相手の CLI が `--origin-repository` を持たない版のときは、警告して起票元のリポジトリを渡さずに続けます。この場合、同じ ID の起票元は受信箱に載りません。
- 起票元の項目への `--from`・`--depends-on`: 呼び出し元の項目を `<project-id>:PJR-XXXX` で書くと、相手の `external_projects` で呼び出し元のリポジトリを指す別名に置き換えて渡します。たとえば `--from prj-0001:PJR-AB12` は `lessons:PJR-AB12` になります。相手の項目は `<呼び出し元の別名>:PJR-XXXX`（`customer:PJR-AB12`）で書きます。相手が呼び出し元のリポジトリを `external_projects` に宣言していない場合は、相手の項目と取り違えるため、起票前に停止します。相手の設定に別名を足してから起票し直してください。

SpecDojo 自身のリポジトリへ起票する場合も、同じように別名を宣言できます。相手で `npm install` と `npm run build` を実行しておきます。相手に `node_modules/.bin/specdojo` がなく、`package.json` の `name` が `specdojo` なら、呼び出し元と同じ Node.js で `node <相手>/dist/specdojo.js` を起動します。未ビルドの場合は `npm run build` を案内して停止し、版の条件（0.4.2 以上）も引き続き確認します。

タイトルが日本語の場合は、内容を表す英語の `--topic` を小文字・ハイフン区切りで指定します。省略して `item` や日本語タイトル中の英単語だけが topic になった場合、`register add` は作成を続けたうえで警告します。警告後も、`register update --topic` で個票名と文書 ID を変更できます。成果物や kata（型）を作成・修正する todo では、`--approach <approach> --target <doc-id>` を指定して進め方と対象を宣言できます（詳細は [[specdojo:exec-operation-guide|exec運用ガイド]] の「register の todo から approach で成果物・kata を作る・直す手順」を参照してください）。

複数の項目を起票・更新するときは、項目を 1 件ずつ記帳せず `--batch <file>`（YAML）で 1 回の記帳と 1 件の commit にまとめます。起票と更新のたびに commit が増えず、履歴が記帳で埋まりません。1 件でも検査に落ちた場合はどの項目も書きません。書式は [[specdojo:command-reference|コマンドリファレンス]] の `register add --batch` を参照してください。

対話で確かめた前提・制約・調査を任せる範囲は、`--input <text>` を繰り返して個票本文の `入力` 節へ記録します。完了条件は別に記載します。

```bash
specdojo register add --project prj-0001 --type todo \
  --title "技術案を作る" --topic technology-proposal \
  --input "対象は社内向けの利用者100名" \
  --input "認証方式の調査と選定を任せる"
```

`register update --input` は入力一覧を置き換えます。追記したい場合も既存分を含めてすべて指定し、全削除は `--input -` 単独で行います。未指定なら保持し、空文字や削除と他の入力の混在は拒否します。節のない既存個票には更新時に節を追加します。変更は event の `input` に変更前後の JSON 配列（未入力は `-`）で残ります。同じ値への再更新は event を増やしません。

register 経由の plan では、approach がある成果物の plan と approach がない edit / investigate plan のどちらにも、入力がある場合だけ「個票の入力（前提）」が載ります。前提を読む範囲と完了を判定する条件を区別できます。

`--priority` は次の目安で付けます（省略時は `medium`）。

| priority | 目安                             |
| -------- | -------------------------------- |
| `high`   | 放置すると他の作業や判断が止まる |
| `medium` | 期限までに対応が必要             |
| `low`    | 影響が限定的で、後回しにできる   |

### 1.3. type の選び方

値の一覧と個票 frontmatter の定義は [[specdojo:pjr-rulebook|プロジェクト登録簿 作成ルール]] と `register-item-frontmatter.schema.yaml` を正本とします。各 type の意味と、迷ったときの判断基準は次のとおりです。

| type             | 意味                                   | 迷ったとき                                                                                                  |
| ---------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `epic`           | track ごとの大きな仕事と着手・完了判断 | 具体的な作業は `--from` でつなぐ子 todo にする。epic 自体は実行しない                                       |
| `todo`           | 実施が決まっている作業                 | 変更判断を伴うなら `change-request`、外部待ちは `todo`/`issue` に登録し `register wait` で `waiting` にする |
| `question`       | 回答・確認が必要な事項                 | 共有だけでよいなら `note`、選択肢を決める判断なら `decision`                                                |
| `risk`           | まだ顕在化していない懸念               | すでに発生している問題なら `issue`                                                                          |
| `issue`          | 顕在化している問題                     | 未発生の懸念なら `risk`                                                                                     |
| `change-request` | 成果物・仕様・計画に対する変更の要望   | 実施が確定済みの作業なら `todo`                                                                             |
| `decision`       | 記録・追跡する意思決定                 | 判断材料が足りず確認が先なら `question`                                                                     |
| `note`           | 共有・備忘のための記録                 | 回答や結論が必要なら `question`                                                                             |
| `handoff`        | セッション・LLM の切り替えの引き継ぎ   | 利用者の返事を待つことは `question` に分け、長く効く決まりは playbook や個票の入力へ移す                    |

外部の対応・提供物への依存（外部待ち）には専用 type を設けない。対応が必要なら `todo` / `issue` として登録し、外部待ちで止まっている状態は `register wait` の `waiting` ステータスで表す。計画上の前提・制約・依存関係は `prj-assumptions-constraints-dependencies` 成果物へ整理する。

type は派生ビューの生成と `exec run --register` の挙動（`agent実行・定期実行との連携` を参照）に影響するため、内容が変質した場合は `register update` で見直します。

### 1.4. track の仕事を epic と子 todo で管理する

epic は track ごとの全体計画の正本です。順序は epic 間の `depends_on`、範囲は `domains`、期間は予定開始日 `start_on`・着手・完了の記録と `due_on` で管理します。未着手の計画も `open` の epic として起票し、epic がない track は全体計画に出しません。子 todo と schedule の進捗を材料に、人が完了を判断します。

```bash
specdojo register add --type epic --title "業務の仕様整備" --topic business-specs \
  --track business --domain business-model --start-on 2026-11-09 --due 2026-11-30
specdojo register add --type todo --title "カタログを作成する" --topic business-catalog --from PJR-AB12
specdojo register update --id PJR-AB12 --track business --domain business-model
specdojo build --only register
specdojo build --only dashboard
```

`PJR-AB12` は作成した epic の ID に置き換えます。`--track` は epic で必須で、`update` では別の識別子に置換できます。削除（`--track -`）とほかの type への指定は拒否します。track の重複は add・update・build で、epic 間の依存循環は build で拒否します。旧 timeline への track 登録は不要です。

`--domain` は epic にだけ繰り返し指定でき、`update` では一覧を置き換えます。`--domain -` 単独で削除できます。domain の一部だけを対象にする場合は個票の範囲の章に境界を書き、strategy の `scope.catalogs[].local_ids` で限定します。strategy と未作成カタログの範囲は既存 strategy の scope、epic の `domains`、互換用 timeline の順で解決し、空の scope や `domains: []` も明示指定として扱います。変更は event に記録します。

`--start-on` は epic にだけ指定できる予定開始日です。実在する暦日を `YYYY-MM-DD` で指定し、未定なら省略します。`update` では未指定なら保持し、`--start-on -` で削除します。ほかの type への指定と不正な日付は、個票・event を書く前に拒否します。

`build --only register` は `generated/pjr-epic-items.md` に、epic ごとの直接の子項目とその type・現在の状態を表示します。別 project の子も project 修飾 ID で表示し、子がない epic も残します。孫は再帰的に表示しません。子の状態から epic を自動 close せず、完了基準を満たしたことを人が確認して `register close --id <epic-id> --conclusion "判断の根拠"` で `done` にします。`reject` / `defer` / `reopen` も todo と同じように使用できます。

### 1.5. セッションの引き継ぎを handoff で受け渡す

オーケストレーターがセッションや LLM を切り替えるときは、引き継ぎを `handoff` として起票します。git で管理されるため、ほかのマシンや LLM からも同じ手順で読めます。開いている handoff は、まだ読まれていない引き継ぎを表します。

```bash
specdojo orchestrator handoff --title "夜のセッションから朝のセッションへ" --topic night-to-morning --dry-run
specdojo orchestrator handoff --title "夜のセッションから朝のセッションへ" --topic night-to-morning --commit
specdojo register close --id PJR-AB12 --by <受け取った主体>
```

- 終えるセッションは `orchestrator handoff` で起票します。「進行中」と「判断待ち」の章は登録簿と exec の状態から組み立てるため書き写しません。引き継ぎ元と先・有効な承認の範囲・注意点は `_TODO_` のまま起票されるので、起票の後に `register update --section` で書きます。章を手で全部書く場合は `register add --type handoff` も使えます。
- 始めるセッションは、`generated/pjr-handoffs.md` で開いている handoff を探して読み、受け取った主体を `--by` にして close します。開いている handoff があるまま `orchestrator handoff` を流すと、その ID を標準エラー出力に示します。

- 個票の章（引き継ぎ元と先・有効な承認の範囲・進行中・判断待ち・注意点）の書き方は [[specdojo:pjr-rulebook|プロジェクト登録簿 作成ルール]] に従います。利用者の返事を待っていることは `question` として別に起票し、判断待ちの章には参照だけを書きます。
- 状態は `open`（受け取り待ち）と `done`（受け取った）だけです。次のセッションが読んだら、受け取った主体を `--by` にして `register close` します。`start` / `wait` / `review` / `reject` / `defer` はエラー終了します。
- `build --only register` は `generated/pjr-handoffs.md` に、受け取り待ちと受け取り済みの handoff を分けて表示します。
- `exec run --register` と夜間 orchestrator の対象にはなりません。

### 1.6. 全体計画を確認する

`build --only dashboard` は epic の依存順に全体計画の表とガントを `execution/generated/` へ出力します。カレンダーは `sch-defaults.yaml` を使います。

開始日は `start_on`、epic 自身の最初の着手 event、先行 epic の最も遅い終了日の翌稼働日の順に使います。どれも求められなければ未定です。子 todo の着手や起票日からは補いません。

終了日は完了した epic なら `completed_at`、未完了なら `due_on` を使います。開始日と終了日がそろえば稼働日数とガントの期間を表示します。期限のない未完了 epic の終了日は未定です。先行 epic の終了日が未定でも、後続自身の予定開始日や着手記録があれば開始日に使います。`start_on` が `due_on` より後なら `build --only register` が警告し、開始日が終了日より後になる場合も含めて期間は未定とし、後続への終了日の引き継ぎも止めます。`derived_from` は起票の由来であり、全体計画の順序には使いません。

`execution/generated/catalog-scaffold.md` には未作成の domain のカタログと作成コマンドを出力します。旧 timeline の移行は [[specdojo:timeline-design-guide|Timeline からの移行ガイド]] を参照してください。

## 2. 登録項目のライフサイクル

登録から完了までの状態遷移、個票の扱い、完了時の記録、派生ビューを示します。

### 2.1. 状態遷移とコマンド

登録項目の状態はコマンドで遷移させます。手で status セルを書き換えるより、遷移ガードの効くコマンドを優先します。

| 場面                     | コマンド          | 遷移後の状態                                                                |
| ------------------------ | ----------------- | --------------------------------------------------------------------------- |
| 登録する                 | `register add`    | `open`                                                                      |
| 着手する                 | `register start`  | `in-progress`                                                               |
| 他者・外部の対応を待つ   | `register wait`   | `waiting`                                                                   |
| 確認・レビューに回す     | `register review` | `review`                                                                    |
| 完了する                 | `register close`  | `done`（`decision` / `question` は `decided`。`note` は `conclusion` 必須） |
| 対応しないと判断する     | `register reject` | `rejected`（`note` と `handoff` は拒否）                                    |
| 延期する                 | `register defer`  | `deferred`（`note` と `handoff` は拒否）                                    |
| 終了済み項目を再開する   | `register reopen` | `open`                                                                      |
| 担当・期限などを変更する | `register update` | （状態は変えずフィールドを更新）                                            |

- 担当や期限が未定のまま登録する場合は、空欄ではなく _TODO_ のままにしておき、決まり次第 `register update` で埋めます。
- 起票と完了は「日付」ではなく「瞬間」として記録します。個票 Frontmatter の `registered_at` / `completed_at` に UTC の RFC 3339・秒精度（例: `2026-08-09T14:08:51Z`）で保存し、`register add` / `register close` / `register reject` が実行時刻を自動記入します。`register reopen` は `completed_at` を削除します。
- 一覧の「登録日」「完了日」は、保存した日時を config の `run.register_date_timezone`（IANA タイムゾーン名、既定 `UTC`）へ変換して導出する表示値です。個票側に日付を持たないため、表示タイムゾーンを変えても記録は書き換わりません。ID が乱数化され採番順から起票順を追えないため、登録日時は起票順を辿る手がかりになります。過去の項目で時刻が不明な場合は値を推測せず、キーを省略します。
- 「期限」（`due_on`）は瞬間ではなく同タイムゾーン上の暦日そのものなので、`YYYY-MM-DD` のまま扱います。
- 日時の計算は OS / コンテナの `TZ` 環境変数に依存させません。日本時間で表示・運用する場合は次のように設定します。

```json
{
  "projects": {
    "prj-0001": {
      "run": { "register_date_timezone": "Asia/Tokyo" }
    }
  }
}
```

#### actor の指定

`register add`・`update`・`renumber` と状態遷移コマンドの `--by` は、次の名前だけを受け付けます。未知の名前を警告だけで記録する互換設定はありません。監査記録の追跡不能を残さないため、書き込み前にエラーで停止します。

- 人が操作・決定・承認した場合: project の `pm-members.yaml` にある本人の nickname
- agent が実行した場合: `.specdojo/agent-members.yaml` の nickname または alias。alias は実体の nickname に解決して event へ記録する
- SpecDojo の機械的な記帳: `SpecDojo`
- 対話型オーケストレーター自身の操作: `specdojo-orchestrator`
- 夜間 runner の操作: `night-orchestrator`
- 統括オーケストレーターの操作: `coordinator-orchestrator`。許す操作は、他の project への `add`（todo・question・note）、`update` の `--autopilot approved` と `--autopilot -` だけの更新、統括の project（設定に `coordinator` を持つ project）の中の epic・decision・todo の `add` と `update` だけで、close・reject・defer・reopen などは記帳の前に終了コード 1 で拒否する。`exec` の `--by` では受け付けない。他の予約名は全部の操作を許す

`PO`・`DEV` などの Role code は責任区分であり、actor ではありません。利用者の決定や承認をオーケストレーターが代行記帳するときも、`specdojo-orchestrator` ではなく、事前に確認した利用者本人の nickname を渡します。`--by` を省略した場合の `SpecDojo` は CLI/runner の既定値であり、人の決定や承認を表すためには使いません。

過去の event は監査記録として書き換えません。このリポジトリで既に使われた旧名を読むときは、次の対応を手掛かりにします。`manual` と Role code の `PO` は実体を一意に決められないため、event の reason と Git 履歴を併せて確認します。

| 過去の actor                           | 現在たどる名前             |
| -------------------------------------- | -------------------------- |
| `orchestrator` / `claude-orchestrator` | `specdojo-orchestrator`    |
| `codex-expert-executor`                | `sol-executor`             |
| `naoji3x`                              | `indie`                    |
| `manual` / `PO`                        | 一意に対応しない（要調査） |

- 状態遷移は `open` から終端まで順に辿る必要はありません。人が対応した項目や、対話型 orchestrator がその場で処理した項目は、`start` を経ずに `close` / `reject` して構いません。着手を記録していない時点の遷移を後から補うと、実際には起きていない事実がイベントログに残ります。詳しい基準は [[specdojo:pjr-rulebook|プロジェクト登録簿 作成ルール]] の `中間状態を経ない終端` を参照します。
- 直接終端させる場合は、誰がどの経路で対応したかを `register close --by <actor> --reason "<経路と根拠>"` で残します。exec 経由でないため plan / result / evidence が生成されず、実施内容と検証結果は個票の対応結果が唯一の記録になります。
- agent へ実行させる項目は `exec run --register` を使います。この経路では runner が `start` と `wait` / `review` を記録し、plan / result / evidence も残ります。着手の記録が要る項目は、この経路を選びます。
- 動いていない `open` や期限切れの項目は放置せず、期限の更新、優先度の見直し、`defer` / `reject` のいずれかへ整理します。`note` の `open` は生きている記録を意味します。使い終わった note は `register close --conclusion <text>` で `done` にし、移した先または古くなった理由を残します。`--status` を省いた場合も `done` になり、`decided` など他の状態は拒否します。`register reject` / `register defer` は使いません。必要になれば `register reopen` で `open` に戻せます。対応・回答・判断が必要な場合は、目的に合う別項目を起票します。
- `waiting` へ移す理由は `register wait --reason "<理由>"` で個票 Frontmatter の `block_reason` に記録します。これは `waiting` 中だけの現在値であり、`start` / `review` / `close` などで別の状態へ遷移すると個票から削除されます。削除前の理由は項目別イベントログに残り、終端時の結論を表す `conclusion` は変更しません。旧 `--conclusion` は非推奨です。この版では受け付けて `block_reason` に記録し、標準エラーに `--reason` への置き換え例を出します。誤った現在値を状態遷移なしで削除する場合は `register update --block-reason -` を使います。

すべての登録項目は個票（`pjr-XXXX-<topic>.md`）を持ちます。`close` / `reject` は処理状態の遷移とあわせて個票 Frontmatter の `status`（文書成熟度）も更新します。処理状態とは別の状態軸であり、遷移基準は [[specdojo:pjr-rulebook|プロジェクト登録簿 作成ルール]] の `個票 status の遷移基準` を正本とします。

| コマンド          | 個票 `status` の遷移 | 条件                                                                       |
| ----------------- | -------------------- | -------------------------------------------------------------------------- |
| `register close`  | `draft` → `ready`    | 必須節に `_TODO_` が残っていないこと（残る場合は昇格せず警告して据え置く） |
| `register reject` | → `deprecated`       | 条件なし                                                                   |

- 変更前に確認したい場合は `--dry-run` を付けると、個票 Frontmatter の変更予定と再生成されるビューを表示します。

記帳と commit を一つの操作として完了させる場合は、`add` / `update` / `renumber` と各状態遷移コマンドに `--commit` を付けます。

```bash
specdojo register close \
  --project <project-id> \
  --id PJR-0005 \
  --conclusion "取消処理で在庫数を戻すよう修正" \
  --commit
```

状態遷移コマンド（`close`・`reject`・`defer`・`reopen`・`start`・`wait`・`review`）は、`--id` を繰り返すか（`--id PJR-0005 --id PJR-0006`）カンマで区切ると（`--id PJR-0005,PJR-0006`）、同じ種類の記帳を複数の項目へまとめて行えます。`--conclusion` などのほかのオプションは全項目に同じ値を使います。`--commit` を付けると、全項目を 1 回の commit と 1 回の push に入れます。1 件でも検証や書き込みで失敗すると、書いた項目も元に戻し、どれも commit しません。既定の件名は `docs(register): <command> PJR-0005, PJR-0006` で、本文に 1 行ずつ ID と題名を書きます。`-m` の `{id}` は、カンマで区切った ID の並びに置き換えます。`--commit` が無い場合は指定の順に書き、最初の失敗で止まります（それまでの項目は書いたまま残ります）。

`--commit` は register の worktree 実行の記帳・統合と同じ `register lifecycle` 枠が空くまで待ち、枠の内側で記帳、`build --only register` 相当の検証・再生成、commit を順に行います。commit 対象はそのコマンドが新たに変更した個票・event・参照文書だけで、開始前からあるほかの未 commit 変更は残します。対象個票やevent自体に開始前の変更がある場合は、既存差分を混ぜないため書き込み前に停止します。既定の件名は `docs(register PJR-XXXX): <command> <title>` で、`-m <message>` または `--message <message>` で上書きできます。`-m` を繰り返すと、`git commit -m` と同じく 1 つ目を件名、2 つ目以降を本文の段落にします。commit に失敗した場合は、記帳済みで未 commit のファイルを示して終了コード 1 で終わります。`--dry-run` と同時に指定した場合は表示だけを行い、枠の取得と commit は行いません。専用ブランチへの同期を有効にした project では、この枠を取りません（「専用ブランチへの同期（v0.10.0）」）。

ほかのファイルがすでに stage されていても、初回 commit と hook 整形後の amend は対象パスだけを記録し、既存の staged 変更を保持します。実行中に別タスクの exec event が増えても対象へ取り込みません。stage 後の検査や commit・amend が失敗した場合、または `SIGINT`・`SIGTERM`・`SIGHUP` で中断された場合は、そのコマンドが stage した対象だけを unstage し、作業ツリーの本文を残します。Git の実行中に届いた中断は Git が戻ってから処理します。初回 commit 後の失敗・中断では commit が残るため、本文と HEAD の差分を確認してから再実行してください。

別 project への起票では、対象登録簿全体が clean であることを追加で確認します。元の作業ツリーのブランチと HEAD は変更しません。

#### 専用ブランチへの同期（v0.10.0）

[[specdojo:specdojo-config-reference|設定リファレンス]] の `projects.<project-id>.sync.enabled` を `true` にすると、`--commit` は専用 worktree で記帳・commit し、設定したリモートへ push します。専用ブランチは種類ごとに 2 本あり、登録簿の個票とイベント（`project_register_path`）は `project/<project-id>/sync/register`、schedule の実行イベント（`execution_path/exec/events/`）は `project/<project-id>/sync/exec-events` に載せます（名前は既定値）。リモートは `origin` です。互換の `register_sync` は両方を 1 本（既定は `project/<project-id>/register`）に載せます。移し替えは「専用ブランチを `register_sync` から `sync` へ移し替える」を参照してください。初回は、設定を含む develop の commit をリモートへ入れたあと、`register branch-push` でブランチを用意します。

```bash
specdojo register branch-push --project prj-0001 --dry-run
specdojo register branch-push --project prj-0001
```

`register branch-push` は、push の先を設定した `remote` と専用ブランチだけに絞った専用のコマンドです。`--sync register` または `--sync exec-events` で 1 本に絞れます。省くと register、exec-events の順に処理します。手元にもリモートにもブランチが無ければ、統合のブランチ（`integration_branch`、省略時は `project/<project-id>/develop`）のリモートの先端から作って push します。手元にしかない統合のブランチの commit は含めません。リモートに統合のブランチが無いときだけ、手元の先端から作り、その旨を案内します。リモートにだけあれば、手元のブランチと専用 worktree を作るだけにします。`--dry-run` は、作るブランチ・push する commit の範囲・検査の結果を示すだけで何も変えません。

ほかの利用者は初回の同期時にリモートからローカルブランチと worktree を作れます。既存の専用 worktree は再利用し、無ければ `<worktree_base>/.sync/` の下（ローカル設定の `sync_worktree_root` があればその下）に作成して保持します。hook が使う依存関係や、追跡外の名簿などが必要な環境では、事前に専用 worktree を用意して必要なセットアップを行ってください。元の worktree の未 commit 変更は専用ブランチへコピーしません。

専用 worktree の置き場は、`sync_worktree_root` を書く・消すときと、以前の既定の置き場（Git 共通ディレクトリの下）から今の既定の置き場（`<worktree_base>/.sync/`）へ移るときに変わります。`specdojo init --devcontainer` が配る Dev Container は `worktree_base` を named volume に置くため、今の既定の置き場へ移ると記帳のファイル走査が bind mount を通らなくなります。`worktree_base` を volume に置かない Dev Container で記帳が遅いときは、`.specdojo/specdojo.local.config.json` の `sync_worktree_root` でコンテナの中の速いディレクトリを指します（置き場とキーの扱いは [[specdojo:specdojo-config-reference|設定リファレンス]] の「同期ブランチの専用 worktree の置き場」）。既存の専用 worktree はどの場合もそのまま使われ続けるので、次の順に移します。古い worktree を消すまでブランチは古い置き場で checkout されたままで、新しい置き場で同じブランチを checkout することはありません。

1. `sync_worktree_root` で移すときは、ローカル設定に書きます。以前の既定の置き場から今の既定の置き場へ移るときは、設定を変えずに次へ進みます。
2. `specdojo register branch-push --project <project-id> --dry-run` で、各ブランチの専用 worktree に未 commit の変更・止まった rebase・未公開の commit が無いことを確かめます。古い置き場を使っているブランチには、`Worktree:` の行に新しい置き場と `git worktree remove` のコマンドが出ます。残りがあれば `--dry-run` を外して公開します。
3. 表示された古い worktree を `git worktree remove <古い worktree>` で消します。未 commit の変更が残っていると Git が拒否するので、`--force` は付けません。ブランチと commit は消えません。
4. 次の記帳（または `register branch-push`）が新しい置き場に worktree を作ります。

`sync_worktree_root` を消して同じ手順を流すと、既定の置き場（`<worktree_base>/.sync/`）へ戻ります。

同期は fetch と `pull --rebase` の後に記帳し、non-fast-forward なら再び `pull --rebase` して push し直します。push は最大 3 回です。

同期のロックは専用ブランチごとに分かれています。同じ専用ブランチへの同期は、そのブランチのロックで直列化します。register のブランチへの記帳は、run の統合が書く exec-events のブランチの記帳や、root の作業ツリーの `register lifecycle` 枠を待ちません。専用 worktree は develop を触らず、同じ worktree へ書くのはそのブランチのロックを持つ処理だけのため、分けても記帳が混ざりません。リポジトリに 1 つの共通のロックは、元の worktree の `FETCH_HEAD` へ fetch する間と、ブランチ・専用 worktree を作る間だけ持ちます。`register branch-push` は専用ブランチを作り直す処理のため、ブランチのロックと共通のロックの両方を最後まで持ちます。develop への取り込み（`register branch-merge` と run の統合の中の取り込み）は develop を書くため、今までどおり `register lifecycle` 枠の内側で行い、fetch の間だけ共通のロックを持ちます。待つ間は、待っているロックを表示します。schedule の同期処理が busy になった場合は、処理の終了後にコマンドを再実行してください。

schedule の claim・complete なども、`execution_path/exec/events/` のイベントだけを exec-events のブランチの専用 worktree へ commit・push します。イベントの読み取りもそのブランチを参照し、既に claim されたタスクへの claim を拒否します。

1 回の操作が両方のブランチへ書く場合は、register のブランチを先に、exec-events のブランチを後に、1 本ずつロックを取り直して commit・push します。片方の中でもう片方を書く入れ子にはしません。register のブランチで失敗したときは exec-events のブランチへ書かずに止まります。register のブランチの push の後に exec-events のブランチで失敗したときは、register の記帳は公開済みのまま残し、exec-events の記帳を表示された worktree に残して止まります。取り消しは行いません。`specdojo register branch-push --project <project-id> --sync exec-events` で公開してから、操作を再実行してください。現在の作りでは両方へ書く操作はありません（`exec run --register` は register のブランチだけ、schedule の task の実行は exec-events のブランチだけへ書きます）。run の記録・grade・成果物は元の実行経路に残ります。`external_projects` 経由の起票では相手側を v0.10.0 以上に更新し、相手の project で同期を有効にしてください。

専用ブランチは develop へ一方向に取り込みます。develop（や feature）の作業の前に `specdojo register branch-merge --project <project-id>` を実行してください。register、exec-events の順に 1 本ずつ merge し、途中で止まったときは後のブランチを取り込みません。`exec run --register --worktree` は worktree を作る前に自動で取り込みます。取り込みの merge の commit は、通常の PR で develop へ入ります。develop では個票・イベントと exec のイベントを直接変えないでください。`specdojo register branch-guard --project <project-id> --staged` を pre-commit の hook に、`--range <base>..<head>` を pre-push の hook や CI に置くと、直接の変更を止められます。`init --lefthook`・`config scaffold --lefthook` が配る pre-commit の `register-branch-guard` は、`sync`（または `register_sync`）を使う project ごとに `--staged` を流します。

専用ブランチは develop を取り込まないため、develop で変えた workflow や設定のファイルが古いまま残ります。develop の変更を専用ブランチへ届けるときは、リモートの develop を更新した後に次を実行します。

```sh
specdojo register branch-refresh --project prj-0001 --dry-run
specdojo register branch-refresh --project prj-0001
```

`register branch-refresh` は、専用ブランチのロックの中で手元の記帳を先に公開し、リモートの develop を `--no-ff` で merge して push します。`--sync <種類>` の扱いは `register branch-push` と同じです。取り込んだ merge と develop の commit は `register branch-check` と pre-push の検査で許します。専用ブランチの上で範囲の外のファイルを変える commit と、merge で範囲の外を develop と違う内容にした commit は今までどおり止まります。専用ブランチへ develop を手で merge しないでください。リモートにない commit が入ると検査で止まり、取り込みの merge は後の同期の `pull --rebase` で平らになります。取り込みの後に `register branch-merge` で develop へ戻すと、記帳の差だけが入ります。

`specdojo init` が配る pre-commit の入口（`tools/specdojo-pre-commit.mjs`）は、markdownlint や prettier などの道具を、今の作業ツリーの `node_modules` から探します。専用 worktree のように `node_modules` が無いときは、主の作業ツリー（`git rev-parse --git-common-dir` の親）の `node_modules` を使います。`sync_worktree_root` で置き場を変えた専用 worktree でも同じです。そのため専用 worktree で `npm ci` を流す必要はありません。検査するファイルは今の作業ツリーのままで、どちらにも `node_modules` が無いときは、飛ばしたことを 1 行で出力して飛ばします。

専用ブランチへの push は `specdojo register branch-check --project <project-id> --commit <sha> --base <push 前の sha> --remote-ref refs/heads/<sync-branch>` で検査します。そのブランチの範囲の外のファイルを含む commit（たとえば exec-events のブランチに載った個票）と、register のブランチでは個票とイベントの形の違反を止め、どのファイルのどこが違うかと直し方を出します。`init --lefthook`・`config scaffold --lefthook` が配る pre-push の入口（`tools/specdojo-pre-push.mjs`）が、専用ブランチへの push のときだけ自動で流します。CI でも同じコマンドを流せます。別の project から `external_projects` で起票した commit も、同じブランチへ入るため同じ検査を通ります。

失敗すると終了コード 1 で原因・worktree・ブランチ・復旧手順を表示します。記帳済みファイルやローカル commit は削除しません。次の順に復旧してください。

1. 通信・権限を直します。衝突で止まった場合は、表示された worktree で衝突したファイルを直して `git add` します。rebase を取り消す場合は `git rebase --abort` で元のローカル commit に戻れます。
2. 未 commit の記帳があれば、表示された worktree で内容を確認して commit します。並行 claim で停止した場合は、採用する claim を確認し、未公開の重複 claim を解消します。
3. `specdojo register branch-push --project <project-id>`（表示に `--sync <種類>` があればそれも付ける）で共有します。止まった rebase を続け、`pull --rebase` から push までを流し直します。衝突が残っていれば、ファイルと直し方を出して終了コード 1 で止まります。失敗した `add` を push の代わりに再実行しないでください。

`register branch-push` は、push の前に `register branch-check` と同じ検査（そのブランチの範囲の外のファイル、個票とイベントの形）を流し、違反があれば push しません。同期と同じロックの中で動くため、同期中の別の記帳と取り合いません。

未解消の記帳がある間は後続の同期を停止します。復旧後、worktree が clean でローカル HEAD がリモートに含まれることを次の同期が確認し、再開します。

`exec run --register` も、start・review・waiting と post-review の close を register のブランチへ commit・push します。executor は従来どおり実行中の worktree で個票を編集し、runner が検証後・exec の commit 前にその編集を専用ブランチへ転送します。転送は共通のロック内で最新を取得し、状態欄を専用ブランチの値に揃えて本文を三方向でマージします。重ならない編集は両方保持し、競合や push の失敗では元の編集を残して停止します。失敗した run の未検証の本文は転送せず、再開用 worktree に保持します。exec の commit には個票・イベントを含めません。

worktree 実行の成功後は、専用ブランチを呼び出し元へ一方向に取り込んでから post-review へ進みます。in-place 実行では、最新の個票を見る前に `register branch-merge` してください。文書サイトや `exec plan` も取り込んだ個票を読みます。hook・CI の移行準備は [[specdojo:git-branching-standard|Git ブランチ運用標準]] に従って行います。参照文書を register の外で書き換える改名・再採番は、専用ブランチでは書き込み前に停止するため、通常の feature と PR で扱ってください。

### 2.2. 個票の作成

すべての登録項目は、type 別のテンプレート（`pjr-todo-template.md` など `pjr-<type>-template.md`）から作る個票です。`register add` は個票の Frontmatter に構造化フィールドを書き込み、H1 と本文にタイトル・説明を置きます。

```bash
specdojo register add \
  --project <project-id> \
  --type risk \
  --title "タブレット故障時の営業継続" \
  --topic tablet-failure-fallback
```

個票を作成後、タイトル・説明・構造化フィールドを変更する場合も個票を正本として扱います。生成一覧へ直接追記・修正しません。

### 2.3. 完了時の記録

`close` / `reject` / `defer` するときは、完了日時と結論を残します。結論は「何をどう判断したか」が 1 文で分かる形にします。

```bash
specdojo register close \
  --project <project-id> \
  --id PJR-0005 \
  --conclusion "取消処理で在庫数を戻すよう修正"
```

- `done` / `decided`: 対応内容または決定内容を書きます。
- `rejected`: 却下の理由を書きます。
- `deferred`: 再開の条件または再評価のタイミングを書きます。

`--completed` を省略すると実行時刻を UTC で記録します。後追いで登録する場合だけ、タイムゾーン付きの RFC 3339 で明示します（内部では UTC へ正規化して保存します）。

```bash
specdojo register close \
  --project <project-id> \
  --id PJR-0005 \
  --completed 2026-08-09T23:08:51+09:00 \
  --conclusion "取消処理で在庫数を戻すよう修正"
```

タイムゾーンを含まない値（`2026-08-09` や `2026-08-09T23:08:51`）は、解釈が実行環境に依存するため受け付けません。

結論が残っていない終了項目は、後から経緯を追えなくなるため、close 前に埋めます。

状態を変えずに結論だけを補正するときは、個票を直接編集せず次を使います。`-` を指定すると既存の `conclusion` を削除できます。

```bash
specdojo register update \
  --project <project-id> \
  --id PJR-0005 \
  --conclusion "取消処理で在庫数を戻すよう修正"
```

項目の主題が変わり、個票名の topic が実態と合わなくなった場合も、個票を直接移動せず `register update --topic` を使います。まず dry-run で、個票の移動先と旧文書 ID を参照している更新対象を確認します。

```bash
specdojo register update \
  --project <project-id> \
  --id PJR-0005 \
  --topic inventory-cancellation \
  --reason "取消処理へ主題を変更" \
  --dry-run

specdojo register update \
  --project <project-id> \
  --id PJR-0005 \
  --topic inventory-cancellation \
  --reason "取消処理へ主題を変更"
```

- topic は英小文字・数字を単一ハイフンで区切った slug にします。
- 個票ファイル名と Frontmatter の文書 ID、`docs/ja` 配下の旧文書 ID 参照を一括更新し、一覧・派生ビューを再生成します。
- 変更先ファイルが既に存在する場合は、どのファイルも書き換えずに停止します。
- event は `action: update` とし、`changes` の `id` に変更前後の文書 ID を残します。

### 2.4. 派生ビューの扱い

起票の由来は `derived_from`、実行前に完了しているべき先行項目は `depends_on` に記録します。由来だけでは実行順序を制限しません。

```bash
specdojo register add --type todo --title "後続の作業" --depends-on PJR-AB12 --depends-on prj-0002:PJR-CD34
specdojo register update --id PJR-EF56 --depends-on PJR-AB12
specdojo register update --id PJR-EF56 --depends-on -
```

`--depends-on` は反復指定でき、update では一覧を置換します。`-` 単独で削除し、変更は event に残ります。参照の書式と project 間の存在確認は `derived_from` と同じで、別 project は設定とローカル統合ブランチを必要とします。記帳前と `build --only register` で存在しない ID、自己参照、循環（project 間も含む）を拒否します。

先行項目がすべて `done` / `decided` になるまで、直接の `exec run --register` は先行 ID と状態を表示して停止します。`rejected` / `deferred` でも進めません。routine の sweep（`--register-filter`）は理由を出力して飛ばし、夜間 orchestrator はスキップ理由を朝報告にも記録します。スキップは件数上限を消費せず、個票を自動で `waiting` へ変更しません。同じ queue 内の先行項目を待って自動再選択はしないため、先行の完了後に次の sweep / 夜間実行で後続を選びます。

一覧の `depends_on` 列で先行項目を確認でき、`generated/pjr-dependent-items.md` では先行項目から後続項目を逆引きできます。

登録項目一覧と派生ビューは、個票を入力として `build --only register` で生成します。

```bash
specdojo build --only register --project <project-id>
```

- `project-register/generated/` には登録項目一覧（`pjr-index.md`）と登録簿内の補助一覧（状態別・優先度別・担当者別、受け取り待ちと受け取り済みの handoff）が生成されます。
- 個票の `part_of` と本文のwikilinkが参照する `<project-id>:pjr-index` は、生成された `project-register/generated/pjr-index.md` へ解決されます。
- `controls/generated/` には controls 全体の type 別管理ビュー（リスク登録簿、課題ログ、変更要求ログ、決定記録）が生成されます。
- `generated/` 配下は追跡対象外の生成物です。生成ファイルを手編集しても次回の `build --only register` で失われるため、内容を直したい場合は個票を修正して再生成します。
- doc-indexは通常の `generated/` を除外しますが、`controls/**/generated/` だけは文書IDの解決対象に含めます。このため `build --only index` は `build --only register` の後に実行します。生成一覧が無い状態で `build --only index` を単独実行すると、未解決IDを残さず明示エラーになります。
- 行の並びは表示 ID の昇順に固定されます。同じ個票の集合からは常に同じ内容が生成されます。

一覧・派生ビューのテーブルのタイトル行（列名の行）は、コードではなく `pjr-index-template.md` の「登録項目一覧」テーブルのタイトル行をそのまま継承します。列名を変更したい場合は、生成ファイルを直接編集せず、次を修正してから `build --only register` で再生成します。

- 列名の実値: `pjr-index-template.md` のタイトル行
- 列の追加・削除・改名を伴う規範変更: [[specdojo:pjr-rulebook|プロジェクト登録簿 作成ルール]] の「登録項目一覧の標準列」

派生ビューの見出し（`台帳ビュー`、`リスク登録簿` など）や再生成注記は、各派生ビューの雛形（`pjr-views-by-status-template.md`、`pjr-views-by-priority-template.md`、`pjr-views-by-owner-template.md`、`pm-<name>-template.md`）が持つため、そちらを修正して再生成します。

### 2.5. 台帳の変更を追う

個票 Frontmatter が正本になったため、台帳全体の変更を1ファイル（旧 `pjr-index.md`）の差分で追うことはできません。台帳の変化は、目的別に次の手段で追います。

| 目的                           | 手段                                 | 操作                                                                         |
| ------------------------------ | ------------------------------------ | ---------------------------------------------------------------------------- |
| いま台帳がどうなっているか     | 生成された一覧・派生ビュー           | `build --only register` で生成した `generated/pjr-index.md` を読む           |
| ある期間に何が起きたか（監査） | `register history`                   | `specdojo register history --project <project-id> --since <date>`            |
| 変更の妥当性をレビューする     | pull request の個票 Frontmatter 差分 | PR の Files changed で `project-register/pjr-*.md` の Frontmatter を確認する |
| 1つの項目の経緯を追う          | `register history` の ID 指定        | `specdojo register history --project <project-id> --id <PJR-ID>`             |

`register history` は `events/pjr-XXXX.yaml` の追記型 event から項目単位の変更を古い順に再構成します。event 導入前または event 未移行の個票だけは Git 履歴へフォールバックします。比較する項目は登録項目一覧の列（ステータス・タイトル・説明・分類・優先度・担当・登録日・期限・完了日・結論）と `block_reason` です。登録日・完了日は保存された日時を `run.register_date_timezone` の暦日へ変換した表示値で比較します。

```bash
# 期間を指定して台帳の変化を一覧する
specdojo register history --project <project-id> --since 2026-08-01 --until 2026-08-31

# 追加・削除・状態遷移だけに絞る（月次レビューや監査向け）
specdojo register history --project <project-id> --since 2026-08-01 --status-only

# 特定の項目の経緯だけを追う
specdojo register history --project <project-id> --id PJR-0012 PJR-0013

# 集計・証跡化する場合は JSON で出力する
specdojo register history --project <project-id> --since 2026-08-01 --json
```

出力は「発生日時・短縮イベント ID・項目 ID・種別（`added` / `updated`）・変更内容・action / actor / reason」を並べた 1 行 1 イベントです。Git 互換履歴は従来どおり短縮 commit と commit 件名を表示し、削除済み個票を `removed` として扱います。

```text
2026-08-01T00:00:00Z  reg_ab1  PJR-0012  added    status=open, title=在庫初期データの登録, type=todo, priority=high, owner=PM  # add by PM: item added
2026-08-09T08:20:00Z  reg_cd2  PJR-0012  updated  status: review -> done; completed: - -> 2026-08-09  # close by PO: accepted
```

- `register add`、状態遷移、`register update`、`register renumber` は、現在値を個票へ、event を項目別イベントファイルへ書き込みます。`--by` と `--reason` を指定すると actor と理由を明示できます。記帳と再生成を `register lifecycle` 枠の内側で commit まで完了させる場合は `--commit` を付けます。
- 入力は一覧に出なくても `input` の変更として event に記録します。それ以外の一覧の列に現れない変更（対応結果本文の追記、個票 `status` の昇格など）は event になりません。個票の全差分が必要な場合は `git log -p` を使います。
- `--status-only` は追加・削除・状態遷移だけを残し、変更内容も遷移に関わる項目（`status` / `type` / `completed` / `conclusion`）へ絞ります。
- `renumber` による ID 付け替えは、`id` の変更を含む `updated` イベントとして現れます。
- 複数の遷移を1コミットへまとめたり squash したりしても、項目別イベントファイルに残る各 event の発生日時・actor・変更内容は失われません。`register start` を含む遷移時の commit policy は別の運用判断です。
- 個票とイベントログはそれぞれ一時ファイルを同一ディレクトリで完成させてから置換します。同じ現在値への再実行は event を増やさず、`build --only register` がファイルの 1 対 1 対応、イベント ID・直前参照・状態連鎖・最新状態を検証するため、中断による片側だけの更新も検出できます。
- 異なる項目の並行実行は別の個票とイベントファイルへ書くため共有ログ競合を起こしません。同じ項目を複数 worktree で変更してイベントファイルが競合した場合は、統合時に両側のイベントの和集合で解決します。
- exec event と共通化するのは UTC 秒精度、version、actor、reason、追記・検証の原則です。exec は task state の SSOT で 1 event 1 JSON、Register は現在値を個票に維持し項目別 YAML 配列を監査履歴とするため、保存形式と fold 処理は共通化しません。
- 生成物（`generated/` 配下）は追跡対象外のため、PR の差分にも Git 履歴にも現れません。レビュー対象は個票と `events/` 配下の項目別ログです。
- 既存プロジェクトは移行前でも動作し、event のない個票は Git 履歴から再構成します。旧形式の登録簿データを移す `register migrate` は 0.10.0 で削除しました（個別個票ファイルと外部イベントファイルが標準形式のため移行は不要です）。浅い clone などで履歴が不足する場合は無理に合成せず Git フォールバックを維持します。
- 分離前の CLI は `events/` を読まないため、ロールバック時も項目別ログを削除せず、分離対応版の CLI を再適用して履歴を維持します。
- 個票へ移行する前（`pjr-index.md` の表が正本だった期間）の履歴は、削除済みの一覧ファイルの履歴に残ります。`git log -p --follow -- <登録簿ディレクトリ>/pjr-index.md` で参照します。

### 2.6. 承認フローと承認者

承認を要する type（`change-request` / `decision` / `risk` / `question` / `issue`）について、承認の種類・状態遷移・承認方式・承認者を次のとおり運用します。

まず承認には 2 種類があり、混同しません。

- 成果物レビュー: agent 生成物の妥当性確認です。exec の `review` 状態と review result、`register close` で成立します。
- 内容承認: 権限者が判断・変更・対応方針そのものを承認する行為です。チケット個票の「審査・決定」「採択理由」「対応方針」「承認」節が担います。本節が対象とするのは主に内容承認です。

承認は register の状態遷移に沿って進めます。`review` で承認に回し、`close`（`done` / `decided`）・`reject`・`defer`・`wait` のいずれかで終端または保留します。

| type             | 承認方式（既定）             | 承認の状態遷移                           | 承認者（RACI の A）      |
| ---------------- | ---------------------------- | ---------------------------------------- | ------------------------ |
| `change-request` | PR ベース                    | `review` → PR approve → `close`          | 変更承認権限者（PO/CCB） |
| `decision`       | commit ベース                | 決定者を承認節に記入し `close`→`decided` | 意思決定者               |
| `risk`           | commit ベース                | 対応方針を記入し `close` / `defer`       | リスクオーナー           |
| `question`       | commit ベース                | 回答者を承認節に記入し `close`→`decided` | 回答権限者               |
| `issue`          | commit ベース（exec review） | exec `review` → `close`                  | 課題リード               |
| `todo`           | commit ベース（exec review） | exec `review` → `close`                  | -                        |
| 全 type 共通     | PR ベース                    | `develop → main` 昇格                    | リポジトリ管理者         |

- 承認方式は既定 commit とし、PR を強制するのは `develop → main` 昇格 / `change-request` 承認 / 不可逆・高リスク・framework schema 破壊的変更（`todo` / `issue` / `decision` の一部）の 3 ケースに限定します。判定条件は [[specdojo:git-branching-standard|Git ブランチ運用標準]] の `承認ゲートと PR 強制条件` を正本とします。
- 承認者ロール（RACI の A）は pm-raci と整合させ、`change-request` は変更承認権限者（PO/CCB）、`decision` / `question` は当該領域の意思決定者・回答権限者を割り当てます。
- PR 強制ケースの承認者強制は `main` / `develop` の branch protection と `CODEOWNERS` で担保します（設定は [[specdojo:branch-workflow-guide|ブランチワークフローガイド]] の「CODEOWNERS と branch protection を設定する」）。作成者自身の approve は承認に数えず、merge 後に承認者・承認日・承認対象・証跡（PR URL・merge SHA）を個票の承認節へ書き戻します。commit ベースの承認は `decision` / `question` 個票の承認節（決定者・決定日 / 回答者・回答日）で承認者と承認日を残します。
- PR 承認を併用する具体的な運用手順は `PO 留保事項の PR 承認運用` を参照します。

## 3. agent実行・定期実行との連携

### 3.1. 通常の agent 実行

登録項目は `exec run --register` で agent に実行させられます。

```bash
specdojo exec run --project <project-id> --register PJR-0012

# 複数項目を指定順に直列実行する（成功IDごとにcommit、途中失敗でも継続）
specdojo exec run --project <project-id> --register PJR-0012 PJR-0013 --register-commit --on-failure continue

# 設定に関係なく、現在の作業ツリーで明示的に実行する
specdojo exec run --project <project-id> --register PJR-0012 --in-place

# worktree 隔離のまま複数項目を並列実行する
specdojo exec run --project <project-id> --register PJR-0012 PJR-0013 --worktree --parallel 2
```

- type が `todo` / `issue` / `change-request` の項目は成果物・実装を変更する対応、`question` / `risk` の項目は調査して結論案を result に記録する対応になります。`epic` / `decision` / `note` / `handoff` は実行対象外です。
- 状態は register の遷移（`in-progress` / `review` / `waiting`）で追跡され、agent は項目を終端化しません。成功後は人が内容を確認して `register close` します。
- todo 個票に `approach` と `targets` を指定した場合、成果物カタログの `done_criteria` や kata 参照を取り込んだ schedule と共通の plan が生成されます（詳細は [[specdojo:exec-operation-guide|exec運用ガイド]] の「register の todo から approach で成果物・kata を作る・直す手順」を参照してください）。
- 個票 Frontmatter の `targets` に宣言した変更対象文書は、plan 生成時に直近の自動評価（grade）結果があれば `_GRADE_FINDINGS_` として plan に展開されます。`targets` がない場合は finding を展開しません。「関連ドキュメント」は根拠や参考への導線であり、そこに wikilink があるだけでは解消対象になりません。表示は最大10文書・各20件までに制限され、超過分はサイドカーを参照するよう促します。サイドカーがない場合は「finding なし」と表示されます。
- `--register` には複数の PJR-ID を空白区切り・カンマ区切り（またはその混在）で渡せます。指定順に1件ずつ実行し、各IDが plan/result 生成・開始・agent実行・状態遷移まで完結してから次へ進みます。重複したIDは最初の1件だけを実行します。
- 全ID処理後にID別の成否・状態遷移・commit 結果を一覧表示します。いずれかが失敗した場合は終了コード 1 で終了します。
- `--register-commit` を付けると成功IDごとに、その実行で生じた変更だけをcommitします（実行前から作業ツリーにある利用者の変更は含めません）。commit subject は `exec(register <PJR-ID>): <title>` とし、commitlint の100文字上限を超える場合は末尾を `…` に置き換えて100文字へ切り詰めます。`--on-failure`（`stop` 既定 / `continue`）で途中失敗時に停止するか継続するかを選びます。`stop` では失敗以降のIDが skipped として記録されます。
- 実行場所は `run.register_execution` か CLI の `--worktree` / `--in-place` で選びます。既定と優先順位は [[specdojo:exec-config-guide|exec設定ガイド]] の「register の難易度別振り分け」にある `run.register_execution` の説明を正本とします。
- worktree モードでは、成果物の変更を git worktree に隔離して実行し、成功時に統合ブランチへ merge back します。task worktree では root と package-lock 付き独立 package ごとに `npm ci` を実行し、書き込み可能な独立 `node_modules` を準備してから agent を起動します。成功時の `start → review`、plan、result、成果物は `exec(register <PJR-ID>): <title>` の merge commit に同梱され、統合ブランチの first-parent には1項目1commitだけが増えます。失敗時は `start → waiting` と plan / result を `exec(register <PJR-ID>): wait` commit 1件にまとめ、worktree を保持します。`--resume` で再開した場合の `start` 遷移も exec branch 側に記録され、成功時は merge commit 1件、再び失敗した場合は `wait` commit 1件になります。worktree モードは常に commit するため `--register-commit` は無視されます（指定すると注記を表示します）。
- worktree の準備時間が見合わない小さな作業で、失敗差分を現在の作業ツリーで直ちに整理できる場合だけ `--in-place` を明示します。in-place は直列実行で、変更を作業ツリーへ残します。`--register-commit` を付けると成功IDごとに commit しますが、`--resume` / `--force-restart` / `--join` と `--parallel` は使えません。
- worktree モードに限り `--parallel <n>` で複数項目を並列実行できます。状態遷移は直列化され、成果物は項目ごとの worktree に隔離されます。親 runner の検証（`pipeline.parent_validations`）も既定では 1 項目ずつ直列に実行され、executor と reporter だけが並列に動きます（同時数は `pipeline.parent_validation_concurrency` で変更できます）。in-place モードで `--parallel` を指定するとエラーになります。失敗時は当該項目の worktree を保持します（調査・再実行のため）。
- `--worktree` の実行中に別の項目を後から並行させる場合は、後から起動する run に `--join` を付けます（例: `exec run --register <PJR-ID> --worktree --join`）。状態遷移・統合・生成物の再生成、provider の `max_concurrency`、親検証の枠は、合流した run を跨いで統制されます。同時に動かせる run の数は `run.max_concurrent_runs`（既定 4）で、使用中の枠は `exec slots` で確認できます。詳細は [[specdojo:exec-operation-guide|exec運用ガイド]] の「実行中の register worktree 実行へ後から合流する」を参照してください。
- 実行せずに plan の内容だけ確認したい場合は `exec plan --register <PJR-ID>` を使います。
- open な項目の定期スイープなど、時刻条件で繰り返す場合は routine（`rtn-*.yaml`）を使います。

`--register-commit` は、登録簿の状態遷移・派生ビュー・当該IDの plan/result を runner 管理パスとして commit 対象に含めます。pre-commit hook が対象ファイルを整形した場合は、同じ commit へ収束するまで amend します。収束後も対象差分が残る場合は `incomplete` の失敗として一覧と終了コードへ反映します。既定は無効で、変更は作業ツリーに残ります。

実行前に、過去の register 実行が残した未 commit の plan/result を検出した場合は、現在のIDへ暗黙に混ぜず警告します。警告されたファイルを確認・整理してから再実行してください。

実行フローの詳細は [[specdojo:exec-operation-guide|exec運用ガイド]] を参照します。

### 3.2. 完了条件を承認して夜間 queue に入れる

夜間実行の層と呼び出しの関係は次のとおりです。

| 層                   | 役割と呼び出し                                                                                                             |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| routine              | いつ実行するかを定め、定期起動時に Job を呼ぶ。                                                                            |
| Job                  | 何を実行するかと記録・commit・review・統合を扱う。`job-night-approved-register` のコマンドは `orchestrator night` を呼ぶ。 |
| `orchestrator night` | 承認済みの登録項目を選んで実行し、朝報告を書く。Job を介さず手動でも起動できる。                                           |

手で一晩流す場合、承認済み項目の選択と朝報告が必要なら `orchestrator night`、実行したい段を自分で指定して順に予約するなら `exec queue` を使います。`exec queue` は許可されたコマンドの段を順に実行し、停止した段から再開できます。定期的に実行する場合は routine を使います。予約の手順は [[specdojo:exec-operation-guide|exec運用ガイド]] を参照してください。

人が個票の完了条件と変更範囲を確認した todo または issue だけ、次のコマンドで夜間実行を承認します。個票を手編集せず、event に承認者と理由を残します。

```bash
specdojo register update --project <project-id> --id PJR-0012 \
  --autopilot approved --by <approver> --reason "完了条件と変更範囲を承認"

# 承認を取り消す
specdojo register update --project <project-id> --id PJR-0012 \
  --autopilot - --by <approver> --reason "夜間 queue から除外"
```

`autopilot: approved` は「現在の個票に書かれた完了条件」の承認です。夜間 orchestrator は印のある `open` の todo・issue だけを ID 順に選びます。epic、decision、handoff、印のない項目、`waiting` の項目は実行しません。完了条件を変更した場合は一度承認を取り消し、変更後の条件を再確認して承認します。

夜間実行は `specdojo orchestrator night` が担います。worktree 隔離、post-review、自動 close / `waiting` への復帰を必須とし、件数、並列数、連続失敗停止、rate limit 時の fallback をオプションで制限します。承認範囲外の操作が必要になった失敗は、元項目を `derived_from` に持つ issue として起票します。結果は `execution/reports/night-orchestrator/` の朝報告 1 文書へ集約します。

親の検証は変えたファイルに関係する統合テストだけを流すため、毎晩 4 時の routine `rtn-nightly-integration-tests` が統合テストの全件を流し、結果を `execution/reports/nightly-integration-tests/` の朝報告へ残します。失敗した朝は、報告の失敗テストの表から登録簿へ項目を起票して直します。

朝報告は `type: project`・`status: draft`・`rulebook: none` の管理文書として生成し、番号付きの「1. 集計」「2. 実行結果」を記録します。Job の review 前に、通常の成果物と同じ frontmatter・Markdown 検査の対象になります。

merge に commit-msg hook を使うリポジトリでは、Git が hook に渡すメッセージファイルを検査してください。Lefthook の設定例は `run: npx commitlint --edit "{1}"` です。`$1` は Lefthook の引数置換ではないため、ファイル名が渡らず `COMMIT_EDITMSG` を検査する場合があります。merge で渡される `MERGE_MSG` と異なり、linked worktree では未作成、主の作業ツリーでは古い内容が残っていることがあります。検査を省略せず、両方の作業ツリーで有効な merge メッセージの受理と無効なメッセージの拒否を確かめてください。

定期起動は Job `job-night-approved-register` と routine `rtn-night-approved-register` を使います。サンプル routine は保護された運用設定を勝手に有効化しないため `enabled: false` です。人が 2 時（Asia/Tokyo）、一晩 10 件、並列 2、連続失敗 2 件、fallback executor を確認してから有効化してください。

### 3.3. 止まった実行を見張る

routine `rtn-exec-watch-scan` が 30 分ごとに `specdojo orchestrator watch-scan` を起動し、止まったものを見つけて理由の種類に分けます。見張りは記録と報告を書き、exec-defaults の `watch` で選んだ種類にだけ手当てを打ちます（「止まった実行に手当てを打つ」）。選ばなければ claim・再開・release はせず、どの場合も commit はしません。cron と routine だけで動き、オーケストレーターの agent の種類に頼りません。exec の実行ロックを取らない `action.kind: specdojo` のため、夜間の run の間も止まらずに見ます。見る間隔は routine の `interval` で変えます。

見る対象は次のとおりです。`--stale-after`（既定 `2h`）は、実行ロックがないときに実行中の状態を中断と見なすまでの時間です。

| 対象              | 止まったと見なす状態                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------ |
| schedule のタスク | `blocked`（利用制限による延期は `deferred` と表示）、実行ロックがなく更新が `--stale-after` より古い `doing` |
| register 項目     | `waiting`・`review`、実行ロックがなく最後の event が `--stale-after` より古い `in-progress`                  |
| 列（queue）       | `stopped`、列のロックがなく更新が `--stale-after` より古い `running`                                         |

理由は、event の limit の meta、状態に入った記録の文言（block event の `msg`、register event の `reason`、列の止まった段）、run のログの順に見て分けます。run のログは、親の検証の失敗した最後の試行と `integrate.log` だけを読みます。`executor.log` は plan や成果物の本文を含み、文言で誤って分けるため読みません。使用量の上限と負荷の文言（`overloaded` など）は、テストの名前で誤って分けないよう記録の文言だけに当てます。判断が要る失敗と時間切れが別のログに出ていれば、流し直しで直らない判断が要る方を採ります。

| 理由の種類（`category`） | 詳細（`detail`）の例                                                                                                         | 分ける元の文言の例                                                                     |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `usage_limit`            | `quota_exhausted`・`rate_limit`・`session_limit`                                                                             | meta の `limit_kind`、`rate limit reached`                                             |
| `load_timeout`           | `load_timeout`・`git_index_lock`・`overloaded`                                                                               | `timed out: yes`、`Test timed out in 5000ms`、`index.lock`                             |
| `needs_target_sync`      | `target_ahead`                                                                                                               | hook の `unknown option '--reserve'`（統合先の新しい commit が要る）                   |
| `needs_decision`         | `kata_rule`・`protected_config`・`out_of_commit_scope`・`git_state`・`merge_conflict`・`manual_block`・`review_pending` など | `sidebar kata menus`、`agent-config-write`、`commit-scope: skipped non-target changes` |
| `interrupted`            | `stale_doing`・`stale_in-progress`・`stale_running`                                                                          | 実行ロックがなく更新が古い                                                             |
| `unknown`                | `unknown`                                                                                                                    | どの規則にも当たらない                                                                 |

見つけたことは `execution/watch/events/<UTC>-<乱数>[-<連番>].json` に 1 件 1 ファイルの JSON で足していきます（PJR-NKM7 より前の `execution/watch/watch-events.jsonl` の行も、その前の記録として読みます）。同じ止まりは、対象の種類・ID・状態・状態に入った時刻を合わせた `key` で見分け、開いている間は足し直しません。止まりが見えなくなった回に `cleared` の行を 1 行足します。新しい event で同じ対象がまた止まれば、別の `key` として足します。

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

朝報告は、夜間実行の朝報告と同じ `execution/reports/` の下の `watch-scan/watch-scan-<その日の始まりの UTC>.md`（例: 時間帯が `Asia/Tokyo` の 2026-12-06 は `watch-scan-20261205T150000Z.md`）に、登録簿の日付と同じ時間帯の 1 日 1 文書として毎回書き直します。「1. 集計」に種類ごとの件数、「2. 止まっているもの」に種類ごとの対象・状態・理由・根拠・次にすべきこと・最初に見つけた時刻、「3. 見張りの対象外」に触らなかった対象と理由、「4. 手当て」にこの日に打った手当て・止めた手当て・上限の解除を待っているもの、「5. この日に解けたもの」、「6. 読めなかった記録」を載せます。朝は判断が要るものと手当てを止めたものから読み、次にすべきことに従って再開・手直しの起票・close を決めます。見張りの記録は手元に保存して Git に入れません。報告は `routine publish` で 1 日 1 回まとめて公開し、`register branch-merge` で取り込みます（[[specdojo:command-reference|コマンドリファレンス]] の `routine`）。

### 3.4. 止まった実行に手当てを打つ

exec-defaults の `watch.remedies` で手当てを選んだ種類だけ、見張りが既存の再開のコマンドを固定の引数で起動します。設定のキーは [[specdojo:exec-config-guide|exec設定ガイド]] の「見張りの手当て」に書きます。判断が要るもの（`needs_decision`）・中断・分けられなかったもの・列には手を打ちません。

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

### 3.5. 立ち上げたままのオーケストレーターと共存する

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

- 後ろで流して通知で起きる: agent の後ろの処理として `exec watch --event stalled,cleared,remedy_stopped --timeout 8h` を流し、終わりの通知で会話を再開して出力を読む。終了コード 124 は上限まで何も起きなかったことを表す。
- 前で流して待つ: 区切りまで待つときは `exec watch --target <ID> --event stalled,cleared --state waiting,done --timeout 2h` を前で流し、終わったら出力に従って次の手を決める。
- 手で直すときは、先に `orchestrator watch-pause --id <ID>` で印を付け、直し終えたら `orchestrator watch-resume --id <ID>` で外す。

### 3.6. 判断が要る止まりの診断案

`watch.diagnosis.by` を設定すると、見張りの対象外を除いた `needs_decision` のうち、止まった時刻が古いものから 1 回の見張りにつき 1 件を診断します。設定・上限・権限の準備は [[specdojo:exec-config-guide|exec設定ガイド]] の「判断が要る止まりの診断」に従います。cron と既存の routine から動き、MCP や立ち上げたままのオーケストレーターを必要としません。別の run が実行ロックを持つ間も、`--if-busy scan` では読み取り専用の診断を行えます。

playbook（`where playbook` の出力先）と、止まった理由・根拠・次にすべきことを標準入力で渡します。agent は診断・根拠・次の手の案・人が決める点を標準出力に返し、見張りが朝報告の「7. agent の診断案」へ引用として転記します。claim・再開・release・commit・設定変更・登録簿への記帳は行いません。報告の再描画では既存の診断節を保持し、agent の起動前にも保存済みの案と今回の「診断中」を書きます。報告は一時ファイルから置き換えるため、書き込み途中で中断しても直前の報告が残ります。

起動前に `execution/watch/diagnoses/<止まりの鍵の SHA-256>.json` を排他的に作り、鍵・対象・晩の日付・担当・起動時刻・状態・案を記録します。診断用の別ロックで同時起動を防ぎ、ロックを取れない回は待たずに保存済みの記録を報告します。ロックの心拍が 30 秒途絶えると次の見張りが取得し直せます。取得後に残っている `running` は、前の持ち主の診断が終了または中断した記録として `interrupted` へ変えます。PID の再利用に影響されず、所有者の情報が無い既存の記録も扱えます。

初回が `interrupted` の止まりは 1 回だけ再診断でき、`<止まりの鍵の SHA-256>.retry.json` に別の起動記録を残します。初回と再診断は、それぞれ起動した晩の上限に数えます。上限に達していれば次の晩まで待ちます。再診断も中断した場合は、人が記録を確認してください。成功・失敗・時間切れには再依頼せず、同じ鍵では初回と再診断の計 2 回を超えて起動しません。記録を消すと重複防止と回数の根拠が失われるため、運用中は保持してください。

当晩に試みた診断と、現在も止まっている対象の過去の案は、朝報告を書き直しても引き継ぎます。回数の上限・設定不備・playbook 不在は報告と標準エラーへ残し、診断だけを見送ります。`--no-diagnosis` は設定があっても起動を止めますが、中断した記録の状態と報告は更新します。`--dry-run` と全体の見張り停止では記録も起動も行いません。`--no-remedy` は決まった手当てだけを止めるため、診断も止める場合は両方を付けます。

### 3.7. よその project から来た項目を仕分ける（受信箱）

別の project から起票された項目は、受け手が気づくまで open のまま埋もれがちです。受信箱は、そうした項目を一覧にします。主な経路は、受け手のオーケストレーターが動くときに受信箱を読むことです。セッションの始めに `specdojo doctor` を流すと、受信箱に項目のある project が `[!!] inbox <project-id>` の 1 行で出ます。長いセッションでは、項目の close や run の終わりなど作業の区切りにも件数を見ます。読んだ項目は、優先度を決めて着手する、question を起票する、却下するのどれかにします。仕分けで許すのは question・handoff の起票と優先度の案だけで、実行の判断（autopilot・priority の変更・close）はセッションで行います。

人がしばらく開かない project には、受け手の agent を非対話で起こして仕分けだけをさせる任意の手段として、`orchestrator inbox-triage` と routine があります。

```bash
specdojo register build                                          # generated/pjr-inbox.md を作る
specdojo orchestrator inbox-triage --dry-run                     # 今回仕分ける項目を見る
specdojo orchestrator inbox-triage --by <review-agent> --max-items 3
```

- 受信箱に載る項目: よそから来た、`open` の、まだ仕分けていない項目です。
  - よそから来た: add event の `origin_project` が受け手と違う project を指す項目と、`origin_repository` を持つ項目（受け手と同じ ID の、別のリポジトリの project から来た項目）。`register add --project <別の project>` が起票した側の project を自動で残し、外部の project（`external_projects`）への起票では起票元のリポジトリも残します（`--origin-project <id>`・`--origin-repository <name>` で明示もできます）。外部の project への起票は、相手の SpecDojo が 0.17.0 以上のときだけ残ります。記録の無い古い起票のため、`derived_from` が別の project の項目（`<project>:PJR-XXXX`）を指す項目も含めます。`origin_repository` の無い今までの記録は、従来どおり project ID だけで判定します。
  - 起票元の表示: `origin_repository` のある起票元は、受け手の `external_projects` にそのリポジトリ（`path` のディレクトリ名）とその project を指す別名があれば別名で、無ければ `<project-id>@<repository>` で表示します。
  - 仕分け済み: event に `triage` が 1 件でもある項目。次の回の受信箱に出ません。
- `orchestrator inbox-triage` は受信箱の古い順に `--max-items`（既定 3、上限 20）件を選び、項目ごとに `--by` の agent を起こします。agent は名簿の読み取り専用の agent（`mode: review`）に限り、個票を標準入力で受け取って、仕分けの案を `<inbox-triage>` の JSON で標準出力に返します。登録簿へ書くのはコマンドだけです。
- 許す操作は次の 3 つです。コマンドは案を `register add --type question|handoff --from <項目> --commit` と `register triage --commit` に変えて記帳します。
  - question の起票（3 件まで）
  - handoff の起票（3 件まで）
  - 優先度の案を個票の「入力」に書くこと（frontmatter の `priority` は変えない）
- 案に autopilot・状態遷移（`close` など）・`priority`・成果物や `src` の変更・コマンドの実行、または知らない操作が含まれると、その項目の案を丸ごと拒否して記帳しません。agent の実行中に作業ツリーのファイルが変わったときは、何も記帳せずに残りの項目も止めます。拒否・失敗した項目は受信箱に残り、コマンドは終了コード 2 で終わります。
- `register triage --id <ID> --note <理由> [--priority-proposal high|medium|low] [--created <ID>:question] --by <actor>` は、個票の「入力」へ `仕分け（日付、担当）: 優先度の案は …（今は …）。理由: …。起票: …` の 1 行を足し、`triage` event を残します。状態・`priority`・autopilot は変えません。受信箱に無い項目（よそから来ていない・`open` でない・仕分け済み）は拒否するため、同じ項目を二重に仕分けません。手で仕分けた場合も、このコマンドで記録すると受信箱から外れます。
- 仕分けの後、優先度の案を採るか、autopilot を付けるか、close するかは人が決めます。起票された question・handoff は通常の項目として扱います。

定期実行は、人がしばらく開かない project 向けの任意の手段です。例は SpecDojo の配布物の `templates/routines/rtn-orchestrator-inbox-triage.yaml` にあります。`action.kind: specdojo` で毎朝 `orchestrator inbox-triage` を起こす定義で、既定は `enabled: false` です。使う project の routines ディレクトリへ写し、`--by` を名簿の読み取り専用の agent に置き換えてから、有効にするかを人が決めます。agent の利用枠を使うため、`--max-items` で 1 回の件数を抑えます。

## 4. 例外対応と特殊な運用

ID 重複の復旧と PO 留保事項の承認運用など、通常運用から外れる場面を扱います。

### 4.1. PJR-ID 重複の検知と復旧

`register add` は既存個票の ID を避けてランダムに採番します。並行起票、rebase、cherry-pick などで重複が混入した場合は、個票の検証と `build --only register` が検出します。

重複は検証で必ず落ちます。次の検証は VSCode のリアルタイム検証と CI の両方で機能します。

```bash
npx specdojo build --only register --project <project-id>
```

- 個票の表示 ID が重複した場合、重複 ID と該当ファイルを示してエラーになります。
- 個票の Frontmatter ID とファイル名 `pjr-XXXX-<topic>.md` の対応が取れていない場合もエラーになります。

重複や衝突を検出したら、`register renumber` で片方の項目を未使用の PJR-ID へ移します。

```bash
# まず変更対象を確認する
specdojo register renumber --project <project-id> --id PJR-0137 --to PJR-0140 --dry-run

# 問題なければ適用する
specdojo register renumber --project <project-id> --id PJR-0137 --to PJR-0140
```

- 個票ファイル名・個票 Frontmatter の `id`・他文書からの参照リンク・exec plan / result の `targets` を同時に付け替え、一覧・派生ビューを再生成します。
- 移動先 ID が既に使われている場合は何も書き換えずにエラー終了するため、部分適用は残りません。
- 付け替え後は派生ビューも再生成されます。移動先 ID は任意の未使用 ID を選べます。自動採番は既存 ID を避けて再抽選するため、以後の採番と衝突する心配はありません。

### 4.2. PO 留保事項の PR 承認運用

プロジェクト憲章の権限委譲章で PO の承認を要する事項（PO 留保事項）は、decision 個票の起票だけでなく pull request のレビュー承認を併用します。個票のセル文字列だけでは作成者と承認者が分離されず自己承認になりうるため、承認者・承認日時・承認対象差分を platform 側で担保します。

- decision 個票は決定内容の SSOT（背景・選択肢・決定・理由）として、リポジトリ内に恒久保持します。
- pull request は承認イベント（誰がいつ何を承認したか）の担保に用います。
- 相互リンク: 個票の承認章に PR URL と merge SHA を本文テキストで記録し、PR 説明には対象 decision 個票の `id` を記載します。PR URL と merge SHA を本文へ転記することで、platform に依存せずリポジトリ内だけで承認事実を追跡できます。

承認フローは次の順で行います。

1. 決定内容を decision 個票へ記録します。
2. 承認対象の差分を pull request として作成し、PR 説明に対象個票の `id` を書きます。
3. PO が PR をレビューして approve します。作成者自身の承認は職務分離のため承認としてカウントしません。
4. merge 後、個票または憲章の承認章へ承認日・承認者・承認対象・証跡リンク（PR URL・merge SHA）を書き戻します。

PR 承認が必要な決定範囲（憲章の PO 留保事項）、branch 保護 / CODEOWNERS 方針の詳細は、当該プロジェクトの登録項目（例: `pjr-0126-pr-based-po-approval`）で定義します。schedule 上の計画済みタスクによる通常の成果物更新や日常の agent コミットは、PR 承認の対象外です。

### 4.3. PJR-ID の採番

- PJR-ID の乱数部分は、曖昧文字（`I` / `L` / `O` / `U`）を除いた英大文字+数字の 32 文字セットによる 4 桁のランダム値である。例: `PJR-4B7K`。
- `register add` は現在の作業ツリーに個票を作成し、既存 ID または簡易な不適切語ブロックリストに一致した候補は再抽選する。
- 統合ブランチへの自動ルーティング、予約起票、同期用オプションは廃止済みである。廃止済みのオプションを指定した場合は未知オプションとしてエラー終了する。

### 4.4. 専用ブランチを `register_sync` から `sync` へ移し替える

`register_sync` の 1 本（`project/<project-id>/register`）から、`sync` の 2 本（`project/<project-id>/sync/register` と `project/<project-id>/sync/exec-events`）へ移す手順です。移す間に記帳が古いブランチへ入らないよう、実行中の run・queue・routine が無いときに行います。

1. 実行中の run が無いことを確かめます（`exec run`・`exec queue run`・routine のプロセスが残っていないこと）。止まった同期があれば、先に `specdojo register branch-push --project <project-id>` で古いブランチへ公開します。
2. develop で `specdojo register branch-merge --project <project-id>` を実行し、古いブランチの記帳をすべて develop へ取り込みます。取り込みの commit をリモートの develop へ入れます。
3. 新しい 2 本を、取り込み済みの develop の先端から作って push します。どちらも記帳の範囲の外の commit を持たないため、検査を通ります。

   ```bash
   git branch project/<project-id>/sync/register project/<project-id>/develop
   git branch project/<project-id>/sync/exec-events project/<project-id>/develop
   git push origin project/<project-id>/sync/register project/<project-id>/sync/exec-events
   ```

4. `.specdojo/specdojo.config.json` の `register_sync` を `sync` に置き換えます（`{ "enabled": true }` なら `"sync": { "enabled": true }`）。`register_sync.branch` を独自の名前にしていた場合は、`sync.branches` に種類ごとの名前を書きます。この変更は feature ブランチで develop へ入れます。2 つを同時には書けません。
5. 新しい設定で `specdojo register branch-push --project <project-id> --dry-run` を流し、2 本とも「already on」になることを確かめます。古いブランチの専用 worktree（Git 共通ディレクトリの `specdojo/register/<識別子>/worktree`）は `git worktree remove` で外します。
6. 古いブランチ `project/<project-id>/register` は、ほかの利用者が新しい設定に揃うまで残します。揃ったら手元とリモートから消します。CI の push の検査は、新旧のブランチ名の両方を対象にしておきます。

移し替えの後に、古い設定のままの利用者が古いブランチへ記帳した場合は、その commit を範囲ごとに新しいブランチへ移します。個票・イベントの commit は `sync/register` の専用 worktree で、exec のイベントの commit は `sync/exec-events` の専用 worktree で `git cherry-pick` し、`specdojo register branch-push --project <project-id> --sync <種類>` で公開します。両方の範囲を含む commit は範囲ごとに分けてから移します。新しいブランチへ develop を手で merge しないでください。develop の取り込みは `register branch-refresh` で行います。
