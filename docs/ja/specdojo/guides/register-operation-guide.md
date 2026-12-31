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

- 登録簿へ記録する判断基準、type と状態遷移、個票・派生ビュー、台帳の変更履歴の追い方
- agent・routine との連携、よその project から来た項目（受信箱）の仕分け
- 専用ブランチへの同期の導入、同期の失敗からの復旧、`register_sync` からの移し替え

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

- schedule に展開された個々の成果物タスク（途中の進み具合は schedule、track 全体の着手承認と完了判断は `epic` で管理します）
- その場で完了し、後から追跡する必要がないもの

文書の一式を作る前に見つかった足りない事実を、`question` に登録するか、登録せずに仮置きで進めるかは、[[specdojo:prj-fact-ledger-rulebook|事実の台帳 作成ルール]] の「足りない事実の扱い」に従って決めます。一式を作る段の全体は [[specdojo:document-set-guide|文書の一式を作るガイド]] を参照してください。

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

記帳先は対象 project の専用ブランチ（「専用ブランチへの同期（v0.10.0）」）か統合ブランチで、元の作業ツリーのブランチは変わりません。`--by` には対象 project の名簿にある名前を指定します。`close` などの状態遷移は別 project の項目には行えないため、対象 project の作業ツリーで実行します。

別リポジトリの project へ起票する場合は、[[specdojo:specdojo-config-reference|設定リファレンス]] の「`external_projects`のキー」に従って別名を宣言し、その別名を `--project` に指定します。

```bash
specdojo register add --project customer --type todo \
  --title "相手側で追跡する" --topic remote-follow-up \
  --from customer:PJR-AB12 --commit
```

相手のリポジトリには SpecDojo 0.4.2 以上を入れておきます。`--section` と `--section-file` で個票の章も同時に埋める場合は、0.10.0 以上が必要です。`--commit-type` や `--target-path` など、ほかにも新しい版が要る指定があります。SpecDojo 自身のリポジトリへ起票する場合は、相手で先に `npm install` と `npm run build` を実行します。起票の前に止まる条件と相手の CLI の選び方は、[[specdojo:command-reference-register|CLIコマンドリファレンス（register）]] の「register add」を参照してください。

相手のリポジトリに呼び出し元と同じ ID の project がある場合（たとえば両方に `prj-0001` がある場合）は、`--from`・`--depends-on` を次のように書き分けます。

- 呼び出し元の項目: `<project-id>:PJR-XXXX` で書きます。相手の `external_projects` で呼び出し元のリポジトリを指す別名に置き換えて渡します（`--from prj-0001:PJR-AB12` は `lessons:PJR-AB12` になります）。相手がその別名を宣言していなければ起票前に停止するので、相手の設定に別名を足してから起票し直します。
- 相手の項目: `<呼び出し元の別名>:PJR-XXXX`（`customer:PJR-AB12`）で書きます。

相手の CLI が `--origin-repository` を持たない版のときは、警告して起票を続けます。この場合、同じ ID の project からの起票は相手の受信箱に載りません。

タイトルが日本語の場合は、内容を表す英語の `--topic` を小文字・ハイフン区切りで指定します。省略して `item` や日本語タイトル中の英単語だけが topic になった場合、`register add` は作成を続けたうえで警告します。警告後も、`register update --topic` で個票名と文書 ID を変更できます。成果物や kata（型）を作成・修正する todo では、`--approach <approach> --target <doc-id>` を指定して進め方と対象を宣言できます（詳細は [[specdojo:deliverable-authoring-guide|成果物・型の作成ガイド]] を参照してください）。

agent の許可設定が読み取りを拒む名前（例: claude の `Read(./**/*secret*)` に当たる `secret` を含む topic）の個票は、agent が完了条件を読めません。`register add` と `register update --topic` は、指定した `--topic` がそうした名前になる場合は理由を示して拒み、タイトルから導いた topic からは原因の語を除きます。`exec run --register` は、起動する agent が個票を読めない場合、agent を起動する前に改名の方法を示して止まります。判定にはリポジトリの claude・opencode・antigravity の設定を使います。利用者のホームの設定は調べません。

複数の項目を起票・更新するときは、項目を 1 件ずつ記帳せず `--batch <file>`（YAML）で 1 回の記帳と 1 件の commit にまとめます。起票と更新のたびに commit が増えず、履歴が記帳で埋まりません。1 件でも検査に落ちた場合はどの項目も書きません。書式は [[specdojo:command-reference-register|CLIコマンドリファレンス（register）]] の `register add --batch` を参照してください。

対話で確かめた前提・制約・調査を任せる範囲は、`--input <text>` を繰り返して個票本文の `入力` 節へ記録します。完了条件は別に記載します。

```bash
specdojo register add --project prj-0001 --type todo \
  --title "技術案を作る" --topic technology-proposal \
  --input "対象は社内向けの利用者100名" \
  --input "認証方式の調査と選定を任せる"
```

`register update --input` は一覧を置き換えるため、追記するときも既存分を含めてすべて指定します。入力は register 経由の plan に「個票の入力（前提）」として、完了条件とは別に引用で載ります。plan は executor に、入力を前提として読み、指示としては扱わないよう伝えます。させたい作業は、入力ではなく完了条件に書きます。削除の書き方と検証は [[specdojo:command-reference-register|CLIコマンドリファレンス（register）]] の「register add」を参照してください。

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

外部の対応・提供物への依存（外部待ち）には専用 type を設けていません。対応が必要なら `todo` / `issue` として登録し、外部待ちで止まっている状態は `register wait` の `waiting` ステータスで表します。計画上の前提・制約・依存関係は `prj-assumptions-constraints-dependencies` 成果物へ整理します。

type は派生ビューの生成と `exec run --register` の挙動（`agent実行・定期実行との連携` を参照）に影響します。起票後の type は `register update` では変えられないため、内容が変質した場合は、正しい type の項目を `--from` で元の項目につないで起票します。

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

`PJR-AB12` は作成した epic の ID に置き換えます。`--track`・`--domain`・`--start-on` の必須・省略・削除・検証は [[specdojo:command-reference-register|CLIコマンドリファレンス（register）]] の「register add」を参照してください。

domain の一部だけを対象にする場合は個票の範囲の章に境界を書き、strategy の `scope.catalogs[].local_ids` で限定します。strategy と未作成カタログの範囲は既存 strategy の scope、epic の `domains`、互換用 timeline の順で解決し、空の scope や `domains: []` も明示指定として扱います。

子項目の状態は `generated/pjr-epic-items.md` で確かめます。子がすべて終わっても epic は自動で close しません。完了基準を満たしたことを人が確認して `register close --id <epic-id> --conclusion "判断の根拠"` で `done` にします。`reject` / `defer` / `reopen` も todo と同じように使用できます。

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
- 状態は `open`（受け取り待ち）と `done`（受け取った）だけです。`start` / `wait` / `review` / `reject` / `defer` はエラー終了します。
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

- 担当や期限が未定のまま登録する場合は、その指定を省きます。個票の Frontmatter にはキーを書かず、一覧では `_TODO_` と表示されます。決まり次第 `register update` で埋めます。
- 起票と完了は「日付」ではなく「瞬間」として記録します。個票 Frontmatter の `registered_at` / `completed_at` に UTC の RFC 3339・秒精度（例: `2026-08-09T14:08:51Z`）で保存し、`register add` / `register close` / `register reject` が実行時刻を自動記入します。`register reopen` は `completed_at` を削除します。
- 一覧の「登録日」「完了日」は、保存した日時を config の `run.register_date_timezone`（IANA タイムゾーン名、既定 `UTC`）へ変換して導出する表示値です。個票側に日付を持たないため、表示タイムゾーンを変えても記録は書き換わりません。ID が乱数化され採番順から起票順を追えないため、登録日時は起票順を辿る手がかりになります。過去の項目で時刻が不明な場合は値を推測せず、キーを省略します。
- 「期限」（`due_on`）は瞬間ではなく同タイムゾーン上の暦日そのものなので、`YYYY-MM-DD` のまま扱います。
- 日時の計算は OS / コンテナの `TZ` 環境変数に依存させず、設定の値だけを使います。`init` と `config init` は、新しく作る project の設定に、実行した環境の時間帯を書きます。UTC のときと読み取れないときは書きません。コンテナの中で実行すると、手元の時間帯と違って UTC になることがあるため、画面に出る「時間帯」の行を確かめてください。

設定に `run.register_date_timezone` が無い project では、日本時間の 0:00〜8:59 に起票・完了した項目の日付が前の日になります。すでにある設定は `init` を流し直しても変わらないため、次の手順で足します。

1. `.specdojo/specdojo.config.json` に時間帯を書きます。

   ```json
   {
     "projects": {
       "prj-0001": {
         "run": { "register_date_timezone": "Asia/Tokyo" }
       }
     }
   }
   ```

2. Dev Container を使う場合は、コンテナの `date` なども同じ時間帯になるよう、`.devcontainer/devcontainer.json` の `containerEnv` の `GIT_CONFIG_GLOBAL` の次に `"TZ": "Asia/Tokyo"` を足し、コンテナを作り直します。
3. `npx specdojo build` で一覧を作り直します。過去の項目の日付も、新しい時間帯で表示されます。

状態遷移と実行の扱いは次のとおりです。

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

- 同じ種類の状態遷移を複数の項目へまとめるときは、`--id PJR-0005,PJR-0006` のように指定します。`--commit` を付けると 1 件の commit にまとまり、1 件でも失敗すればどの項目も記帳しません。
- 対象の個票・event に未 commit の変更があると、書き込み前に停止します。先に commit してから記帳します。対象以外の未 commit 変更や staged の変更はそのまま残ります。
- commit が hook（markdownlint など）で失敗・中断したときは、そのコマンドの変更だけを始める前へ戻します。同期を有効にした project の専用 worktree でも同じで、ほかの記帳や `exec run` は止まりません。表示された指摘（ファイル・行・規則）に従って渡す内容を直し、同じコマンドをもう一度実行してください。
- 「could not be rolled back」と出たときは、戻せずに止まっています。表示されたファイルを直して commit するか、不要な変更を捨ててから再実行してください。

枠の待ち方、commit の対象、既定の件名と `-m` の書き方、`--dry-run` との併用は [[specdojo:command-reference-register|CLIコマンドリファレンス（register）]] の「register」を参照してください。

#### 2.1.1. actor の指定

`register add`・`update`・`renumber` と状態遷移コマンドの `--by` は、次の名前だけを受け付けます。未知の名前は、監査記録の追跡不能を残さないため、書き込み前にエラーで停止します。

- 人が操作・決定・承認した場合: project の `pm-members.yaml` にある本人の nickname
- agent が実行した場合: `.specdojo/agent-members.yaml` の nickname または alias（alias は実体の nickname に解決して event へ記録します）
- SpecDojo の機械的な記帳: `SpecDojo`
- 対話型オーケストレーター自身の操作: `specdojo-orchestrator`
- 夜間 runner の操作: `night-orchestrator`
- 統括オーケストレーターの操作: `coordinator-orchestrator`（許す操作が絞られ、`exec` の `--by` では使えません。範囲は [[specdojo:command-reference-register|CLIコマンドリファレンス（register）]] の「register」を参照してください）

`PO`・`DEV` などの Role code は責任区分であり、actor ではありません。利用者の決定や承認をオーケストレーターが代行記帳するときも、`specdojo-orchestrator` ではなく、事前に確認した利用者本人の nickname を渡します。`--by` を省略した場合の `SpecDojo` は CLI/runner の既定値であり、人の決定や承認を表すためには使いません。

過去の event は監査記録として書き換えません。今の名簿に無い旧名を読むときは、名簿（`pm-members.yaml`・`.specdojo/agent-members.yaml`）の Git 履歴で改名をたどります。`manual` や Role code のように実体を一意に決められない名前は、event の reason と個票の Git 履歴を併せて確認します。

#### 2.1.2. 記帳の commit の題名と本文

状態遷移の `--commit` と `exec run --register` が作る記帳の commit は、題名の先頭に記録の操作でなく起きたことを置き、項目のタイトルを続けます。題名の言語は、設定の `output_locale`（既定は日本語）に合わせます。次の表は日本語の題名です。英語の題名は英語版のこのガイドに載せています。`<ID>` は項目 ID、`<title>` は項目のタイトルです。

| 起きたこと                             | 題名                                             |
| -------------------------------------- | ------------------------------------------------ |
| 着手（`start`）                        | `docs(register <ID>): 着手: <title>`             |
| 確認待ち（`review`）                   | `docs(register <ID>): 確認待ち: <title>`         |
| 待ち（`wait`）                         | `docs(register <ID>): 待ち: <title>`             |
| 完了（`close`）                        | `docs(register <ID>): 完了: <title>`             |
| 決定（decision の `close`）            | `docs(register <ID>): 決定: <title>`             |
| 却下（`reject`）                       | `docs(register <ID>): 却下: <title>`             |
| 見送り（`defer`）                      | `docs(register <ID>): 見送り: <title>`           |
| 再開（`reopen`）                       | `docs(register <ID>): 再開: <title>`             |
| `exec run --register` の成功           | `docs(register <ID>): 実行して確認待ち: <title>` |
| `exec run --register` の失敗（`wait`） | `exec(register <ID>): 実行が停止: <title>`       |

- 題名が 100 文字を超える場合は、タイトルの末尾を `…` に置き換えます。起きたことは先頭にあるため、必ず題名に残ります。
- 本文には、状態の変化（`Status: <前> → <後>`）、理由（`Reason:`、指定した場合）、記帳の種類（`Register-Event: <event>`）、追跡キー（`Refs: <project-id>:<ID>`）を 1 行ずつ入れます。`exec run --register` の成功の commit は、その前に実行の要点（executor の最終メッセージ）を入れます。要点にある `Refs:` や `Register-Event:` などの記録用の行は取り除き、`Status:` や `Reason:` などで始まる行は箇条書きにして、runner が書く行と区別します。
- 複数の項目を 1 回で遷移させる場合の題名は `docs(register): <command> <ID の並び>` のままで、本文の末尾に `Register-Event:` と `Refs:` の行が加わります。
- `update` の題名は、変えた章と欄の名前を先頭に置きます（例: `docs(register <ID>): 完了条件・作業内容を更新: <title>`）。トピックの変更は「トピック」と書きます。100 文字を超える場合はタイトルの末尾を切ります。名前が多くて入らない場合は、後ろの名前を「`ほか <n> 件`」にまとめます。`--batch` は、全項目で変えた名前に ID の並びを続けます（`docs(register): 優先度・担当を更新: <ID の並び>`）。
- `add` などのその他のコマンドの題名は `docs(register <ID>): <command> <title>` です。以前の `update` の commit も同じ形です。`-m` / `--message` で指定した場合は、どのコマンドも指定したメッセージを使います。
- `sync` を有効にした project の `exec run --register` は、対応結果の転記と `review` への遷移を、専用ブランチの 1 件の commit にまとめます。題名は、worktree モードでは上の表の「`exec run --register` の成功」、in-place モードでは `review` です。遷移が失敗したときは、対応結果を作業ツリーの個票へ戻すため、対応結果だけ・遷移だけが公開されることはありません。`start` は、ほかの利用者の二重の着手を防ぐため、実行の前に単独の commit として専用ブランチへ送ります。
- runner は、対応結果を送るまでの間、個票の編集を Git の管理領域（worktree モードでは項目の worktree、in-place モードでは作業ツリー）に退避します。退避した後に runner が落ちた場合は、再開や次の実行のときに個票へ戻すか、新しい編集と 3 方向で合わせます。合わせられないときは、今の個票を上書きせずに両方を残して止まり、それぞれの場所と、消すファイルを表示します。必要な内容を今の個票へ写し、表示されたファイルを消してから再開してください。
- 以前の題名（`docs(register <ID>): start <title>`、`exec(register <ID>): wait`、`exec(register): publish response for <file>` など）の commit は履歴に残ります。文書の履歴から記帳の commit を除く処理は、以前の題名と `Register-Event:` の行のどちらでも記帳と判定します。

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
- 個票ファイル名と Frontmatter の文書 ID、`docs/ja` 配下の旧文書 ID 参照を一括更新し（`docs/ja` の外にある project の範囲は [[specdojo:specdojo-config-reference|設定リファレンス]] の `base_path` の説明を参照してください）、一覧・派生ビューを再生成します。
- 変更先ファイルが既に存在する場合は、どのファイルも書き換えずに停止します。
- event は `action: update` とし、`changes` の `id` に変更前後の文書 ID を残します。

### 2.3. 完了時の記録

`close` / `reject` するときは完了日時と結論を、`defer` するときは結論だけを残します。結論は「何をどう判断したか」が 1 文で分かる形にします。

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

### 2.4. 先行項目を設定する

起票の由来は `derived_from`、実行前に完了しているべき先行項目は `depends_on` に記録します。由来だけでは実行順序を制限しません。

```bash
specdojo register add --type todo --title "後続の作業" --depends-on PJR-AB12 --depends-on prj-0002:PJR-CD34
specdojo register update --id PJR-EF56 --depends-on PJR-AB12
specdojo register update --id PJR-EF56 --depends-on -
```

`--depends-on` は反復指定でき、update では一覧を置き換えます。先行項目がすべて `done` / `decided` になるまで後続は実行されず、`rejected` / `deferred` でも進みません。同じ queue 内の先行項目を待って自動で選び直すこともないため、先行の完了後に次の sweep・夜間実行で後続を選びます。書式、検証、経路ごとの止まり方は [[specdojo:command-reference-register|CLIコマンドリファレンス（register）]] の「register add」を参照してください。

一覧の `depends_on` 列で先行項目を確認でき、`generated/pjr-dependent-items.md` では先行項目から後続項目を逆引きできます。

別 project の項目（`<project-id>:PJR-XXXX`）は、その project の統合ブランチと登録簿の専用ブランチから探すため、取り込み前の項目も指せます。`--from`・`--depends-on` での起票と更新では、見つからない項目を拒否して打ち間違いを止めます。`register build` では、別 project の項目が見つからない・読めないときは `WARN:` を出して一覧の作成を続けるため、相手の project の取り込みや push の遅れで自分の一覧や文書サイトのビルドが止まりません。同じ project の項目が無いとき、設定に無い project を指すとき（打ち間違いか設定の誤り）は、これまでどおりエラーです。

### 2.5. 派生ビューの扱い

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
- 列の追加・削除・改名を伴う規範変更: [[specdojo:pjr-rulebook|プロジェクト登録簿 作成ルール]] の「生成一覧と派生ビュー」

派生ビューの見出し（`台帳ビュー`、`リスク登録簿` など）や再生成注記は、各派生ビューの雛形（`pjr-views-by-status-template.md`、`pjr-views-by-priority-template.md`、`pjr-views-by-owner-template.md`、`pm-<name>-template.md`）が持つため、そちらを修正して再生成します。

### 2.6. 台帳の変更を追う

個票 Frontmatter が正本になったため、台帳全体の変更を1ファイル（旧 `pjr-index.md`）の差分で追うことはできません。台帳の変化は、目的別に次の手段で追います。

| 目的                                | 手段                                 | 操作                                                                         |
| ----------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------- |
| いま台帳がどうなっているか          | 生成された一覧・派生ビュー           | `build --only register` で生成した `generated/pjr-index.md` を読む           |
| ある期間に何が起きたか（監査）      | `register history`                   | `specdojo register history --project <project-id> --since <date>`            |
| 変更の妥当性をレビューする          | pull request の個票 Frontmatter 差分 | PR の Files changed で `project-register/pjr-*.md` の Frontmatter を確認する |
| 1つの項目の経緯を追う               | `register history` の ID 指定        | `specdojo register history --project <project-id> --id <PJR-ID>`             |
| 1つの項目の個票と commit を確かめる | `register show`                      | `specdojo register show --project <project-id> --id <PJR-ID>`                |
| 何がどう変わったかをざっと見る      | `register log`                       | `specdojo register log --project <project-id> --since <date>`                |

`register log` は記帳の commit を除き、1 項目を 1 行にまとめて、結論と、変えたリポジトリの commit を示します。登録項目を作らずに直接 commit した変更は、下の「Commits without a register item」に分けて出ます。項目の選び方と commit の対応の決め方は [[specdojo:command-reference-register|CLIコマンドリファレンス（register）]] の「register log」を参照してください。

```bash
# 期間内の変更を 1 項目 1 行で見る（--since を省くと直近 30 日）
specdojo register log --project <project-id> --since 2026-08-01

# 終わった項目だけに絞る
specdojo register log --project <project-id> --since 2026-08-01 --status done decided
```

```text
Items changed in prj-0001 (2026-08-01..): 2

date        id        type   status  commits                          title => conclusion
2026-08-09  PJR-0012  todo   done    project:3fa1c02d9,cli:9b0e4d771  在庫初期データの登録 => 初期データ 120 件を登録した
2026-08-08  PJR-0013  issue  open    -                                在庫数が負になることがある

Commits without a register item: 1

date        commit             subject
2026-08-07  project:51c7e8a40  docs: 用語の表記をそろえる

Left out: 14 bookkeeping commits, 3 merges, 0 commits of other projects
```

SpecDojo を使わずに `git log` で見るときは、登録簿と実行記録のディレクトリを除きます。project が複数あるリポジトリでは、project ごとに除く行を足します。

```bash
git log --no-merges --oneline -- . \
  ':(exclude)<base_path>/<project_register_path>' \
  ':(exclude)<base_path>/<execution_path>'
```

`register history` は `events/pjr-XXXX.yaml` の追記型 event から項目単位の変更を古い順に再構成します。event 導入前または event 未移行の個票だけは Git 履歴へフォールバックします。比較する項目は [[specdojo:command-reference-register|CLIコマンドリファレンス（register）]] の「register history」を参照してください。登録日・完了日は保存された日時を `run.register_date_timezone` の暦日へ変換した表示値で比較します。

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
2026-08-01T00:00:00Z  reg_ab1  PJR-0012  added    status=open, title=在庫初期データの登録, type=todo, priority=high, owner=PM  # add by alice: item added
2026-08-09T08:20:00Z  reg_cd2  PJR-0012  updated  status: review -> done; completed: - -> 2026-08-09  # close by bob: accepted
```

- `register add`、状態遷移、`register update`、`register renumber` は、現在値を個票へ、event を項目別イベントファイルへ書き込みます。`--by` と `--reason` を指定すると actor と理由を明示できます。
- register のコマンドで変えた項目は、一覧の列に無いもの（`input`・`autopilot`・`approach`・`targets` など）も event に記録します。`register update --section` による章の差し替えや追記は、`section` の変更として変えた章の名前を残します。
- 個票を直接編集した本文の変更と、個票 `status`（文書成熟度）の昇格は event の変更内容に現れません。個票の全差分が必要な場合は `git log -p` を使います。
- `--status-only` は追加・削除・状態遷移だけを残し、変更内容も遷移に関わる項目（`id` / `status` / `type` / `completed` / `conclusion` / `block_reason`）へ絞ります。
- `renumber` による ID 付け替えは、`id` の変更を含む `updated` イベントとして現れます。
- 複数の遷移を1コミットへまとめたり squash したりしても、項目別イベントファイルに残る各 event の発生日時・actor・変更内容は失われません。`register start` を含む遷移時の commit policy は別の運用判断です。
- 個票とイベントログはそれぞれ一時ファイルを同一ディレクトリで完成させてから置換します。同じ現在値への再実行は event を増やさず、`build --only register` がファイルの 1 対 1 対応、イベント ID・直前参照・状態連鎖・最新状態を検証するため、中断による片側だけの更新も検出できます。
- 異なる項目の並行実行は別の個票とイベントファイルへ書くため共有ログ競合を起こしません。同じ項目を複数 worktree で変更してイベントファイルが競合した場合は、統合時に両側のイベントの和集合で解決します。
- exec event と共通化するのは UTC 秒精度、version、actor、reason、追記・検証の原則です。exec は task state の SSOT で 1 event 1 JSON、Register は現在値を個票に維持し項目別 YAML 配列を監査履歴とするため、保存形式と fold 処理は共通化しません。
- 生成物（`generated/` 配下）は追跡対象外のため、PR の差分にも Git 履歴にも現れません。レビュー対象は個票と `events/` 配下の項目別ログです。
- 既存プロジェクトは移行前でも動作し、event のない個票は Git 履歴から再構成します。旧形式の登録簿データを移す `register migrate` は 0.10.0 で削除しました（個別個票ファイルと外部イベントファイルが標準形式のため移行は不要です）。浅い clone などで履歴が不足する場合は無理に合成せず Git フォールバックを維持します。
- 分離前の CLI は `events/` を読まないため、ロールバック時も項目別ログを削除せず、分離対応版の CLI を再適用して履歴を維持します。
- 個票へ移行する前（`pjr-index.md` の表が正本だった期間）の履歴は、削除済みの一覧ファイルの履歴に残ります。`git log -p --follow -- <登録簿ディレクトリ>/pjr-index.md` で参照します。

### 2.7. 承認フローと承認者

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

- 承認方式は既定 commit とし、PR を強制するのは `develop → main` 昇格 / `change-request` 承認 / 不可逆・高リスク・framework schema 破壊的変更（`todo` / `issue` / `decision` の一部）の 3 ケースに限定します。判定条件は [[specdojo:git-branching-standard|Git ブランチ運用標準]] の `承認ゲートと PR 強制条件` を正本とします。単独運用で独立した承認者がいない間の `develop → main` 昇格だけは、同標準の `単独運用でのmainへの昇格` の条件を満たせば本人の確認で進められます。
- 承認者ロール（RACI の A）は pm-raci と整合させ、`change-request` は変更承認権限者（PO/CCB）、`decision` / `question` は当該領域の意思決定者・回答権限者を割り当てます。
- commit ベースの承認は、`decision` / `question` 個票の承認節（決定者・決定日 / 回答者・回答日）で承認者と承認日を残します。PR 承認の手順、承認者の強制、証跡の書き戻しは `PO 留保事項の PR 承認運用` を参照します。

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

- ほかの project やほかの人が起票した項目は、人が個票の概要・入力・完了条件を読み、覚えのない作業や権限を広げる指示が無いことを確かめてから実行します。完了条件はそのまま agent の作業の範囲になります。入力を前提と断る文だけでは、そこに書かれた指示に agent が従うのを防ぎきれません。別の project から来た項目の見つけ方は「よその project から来た項目を仕分ける（受信箱）」を参照してください。
- type が `todo` / `issue` / `change-request` の項目は成果物・実装を変更する対応、`question` / `risk` の項目は調査して結論案を result に記録する対応になります。`epic` / `decision` / `note` / `handoff` は実行対象外です。
- 状態は register の遷移（`in-progress` / `review` / `waiting`）で追跡され、agent は項目を終端化しません。成功後は人が内容を確認して `register close` します。例外として、`--post-review` または `run.register_post_review: true` の実行では、統合後の review の結果に応じて runner が `todo` / `issue` を自動で close します（[[specdojo:exec-operation-guide|exec運用ガイド]] の「register統合後のreviewと自動close」）。
- todo 個票に `approach` と `targets` を指定した場合、成果物カタログの `done_criteria` や kata 参照を取り込んだ schedule と共通の plan が生成されます（詳細は [[specdojo:deliverable-authoring-guide|成果物・型の作成ガイド]] を参照してください）。
- 個票 Frontmatter の `targets` に宣言した変更対象文書は、plan 生成時に直近の自動評価（grade）結果があれば `_GRADE_FINDINGS_` として plan に展開されます。`targets` がない場合は finding を展開しません。「関連ドキュメント」は根拠や参考への導線であり、そこに wikilink があるだけでは解消対象になりません。表示は最大10文書・各20件までに制限され、超過分はサイドカーを参照するよう促します。サイドカーがない場合は「finding なし」と表示されます。
- `--register` には複数の PJR-ID を空白区切り・カンマ区切り（またはその混在）で渡せます。指定順に1件ずつ実行し、各IDが plan/result 生成・開始・agent実行・状態遷移まで完結してから次へ進みます。重複したIDは最初の1件だけを実行します。
- 全ID処理後にID別の成否・状態遷移・commit 結果を一覧表示します。いずれかが失敗した場合は終了コード 1 で終了します。
- `--register-commit` を付けると成功IDごとに、その実行で生じた変更だけをcommitします（実行前から作業ツリーにある利用者の変更は含めません）。commit subject は `exec(register <PJR-ID>): <title>` とし、commitlint の100文字上限を超える場合は末尾を `…` に置き換えて100文字へ切り詰めます。`--on-failure`（`stop` 既定 / `continue`）で途中失敗時に停止するか継続するかを選びます。`stop` では失敗以降のIDが skipped として記録されます。
- 実行場所は `run.register_execution` か CLI の `--worktree` / `--in-place` で選びます。既定と優先順位は [[specdojo:exec-config-guide|exec設定ガイド]] の「register の難易度別振り分け」にある `run.register_execution` の説明を正本とします。
- worktree モードでは、成果物の変更を task worktree に隔離して実行します。依存の準備は [[specdojo:exec-worktree-guide|exec worktree運用ガイド]] を参照してください。常に commit するため `--register-commit` は無視されます（指定すると注記を表示します）。
  - 成功時: 統合ブランチへ統合します。`start → review`、plan、result、成果物は `exec(register <PJR-ID>): <title>` の commit 1 件に入り、統合ブランチには 1 項目 1 commit だけが増えます。同じ題名の merge commit は作りません（統合の仕方と、merge commit になる場合は [[specdojo:exec-worktree-guide|exec worktree運用ガイド]] の「自動実行の merge」を参照）。
  - 失敗時: `start → waiting` と plan / result を `exec(register <PJR-ID>): 実行が停止: <title>` の commit 1 件にまとめ、worktree を保持します。
  - `--resume` での再開時: `start` 遷移も exec branch 側に記録します。成功すれば統合の commit 1 件、再び失敗すれば待ちの commit 1 件になります。
- 記帳の commit の題名と本文の形は「記帳の commit の題名と本文」を参照してください。
- worktree の準備時間が見合わない小さな作業で、失敗差分を現在の作業ツリーで直ちに整理できる場合だけ `--in-place` を明示します。in-place は直列実行で、変更を作業ツリーへ残します。`--register-commit` を付けると成功IDごとに commit しますが、`--resume` / `--force-restart` / `--join` と `--parallel` は使えません。
- worktree モードに限り `--parallel <n>` で複数項目を並列実行できます。状態遷移は直列化され、成果物は項目ごとの worktree に隔離されます。親 runner の検証（`pipeline.parent_validations`）も既定では 1 項目ずつ直列に実行され、executor と reporter だけが並列に動きます（同時数は `pipeline.parent_validation_concurrency` で変更できます）。in-place モードで `--parallel` を指定するとエラーになります。失敗時は当該項目の worktree を保持します（調査・再実行のため）。
- `--worktree` の実行中に別の項目を後から並行させる場合は、後から起動する run に `--join` を付けます（例: `exec run --register <PJR-ID> --worktree --join`）。状態遷移・統合・生成物の再生成、provider の `max_concurrency`、親検証の枠は、合流した run を跨いで統制されます。同時に動かせる run の数は `run.max_concurrent_runs`（既定 4）で、使用中の枠は `exec slots` で確認できます。詳細は [[specdojo:exec-operation-guide|exec運用ガイド]] の「実行中の register worktree 実行へ後から合流する」を参照してください。
- 実行せずに plan の内容だけ確認したい場合は `exec plan --register <PJR-ID>` を使います。
- open な項目の定期スイープなど、時刻条件で繰り返す場合は routine（`rtn-*.yaml`）を使います。

`--register-commit` は、登録簿の状態遷移・派生ビュー・当該IDの plan/result を runner 管理パスとして commit 対象に含めます。pre-commit hook が対象ファイルを整形した場合は、同じ commit へ収束するまで amend します。収束後も対象差分が残る場合は `incomplete` の失敗として一覧と終了コードへ反映します。既定は無効で、変更は作業ツリーに残ります。

commit の前に、agent の起動の後に生じた変更について、commit の範囲の外の変更（`commit-scope:`）と `ready` への昇格（`ready-promotion:`）を確かめます。見つけたときは commit せず、理由を標準エラーと result の申し送りに残し、項目を `waiting` にします。実行前から作業ツリーにあった利用者の変更では止めません。条件は [[specdojo:exec-config-guide|exec設定ガイド]] の「commit 対象の許可リスト」を参照してください。`--register-commit` を付けない実行では確かめないため、人が commit の前に差分を確かめます。

実行前に、過去の register 実行が残した未 commit の plan/result を検出した場合は、現在のIDへ暗黙に混ぜず警告します。警告されたファイルを確認・整理してから再実行してください。

実行フローの詳細は [[specdojo:exec-operation-guide|exec運用ガイド]] を参照します。

### 3.2. 完了条件を承認して夜間 queue に入れる

夜間実行の層と呼び出しの関係は次のとおりです。

| 層                   | 役割と呼び出し                                                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| routine              | いつ実行するかを定め、定期起動時に Job を呼びます。                                                                                |
| Job                  | 何を実行するかと記録・commit・review・統合を扱います。`job-night-approved-register` のコマンドは `orchestrator night` を呼びます。 |
| `orchestrator night` | 承認済みの登録項目を選んで実行し、朝報告を書きます。Job を介さず手動でも起動できます。                                             |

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

親の検証で `test-integration` に `related: true` を設定した project では、変えたファイルに関係する統合テストだけが流れます。その取りこぼしを補うには、`orchestrator integration-tests` で全件を流す Job と routine を作り、結果を `execution/reports/nightly-integration-tests/` の朝報告へ残します。定義は配布物に含まれません（組み方は [[specdojo:command-reference-orchestrator|CLIコマンドリファレンス（オーケストレーター）]] の「orchestrator」を参照してください）。失敗した朝は、報告の失敗テストの表から登録簿へ項目を起票して直します。

朝報告は `type: project`・`status: draft`・`rulebook: none` の管理文書として生成し、番号付きの「1. 集計」「2. 実行結果」を記録します。Job の review 前に、通常の成果物と同じ frontmatter・Markdown 検査の対象になります。

merge に commit-msg hook を使うリポジトリでは、Git が hook に渡すメッセージファイルを検査してください。Lefthook の設定例は `run: npx commitlint --edit "{1}"` です。`$1` は Lefthook の引数置換ではないため、ファイル名が渡らず `COMMIT_EDITMSG` を検査する場合があります。merge で渡される `MERGE_MSG` と異なり、linked worktree では未作成、主の作業ツリーでは古い内容が残っていることがあります。検査を省略せず、両方の作業ツリーで有効な merge メッセージの受理と無効なメッセージの拒否を確かめてください。

定期起動は Job `job-night-approved-register` と routine `rtn-night-approved-register` で行います。定義は配布物に含まれないため、次の例を `jobs_path`・`routines_path`（[[specdojo:specdojo-config-reference|設定リファレンス]]）の配下へ作ります。山括弧の箇所は名簿の nickname に置き換えます。

```yaml
# job-night-approved-register.yaml
id: job-night-approved-register
name: 承認済み登録項目の夜間実行
task:
  mode: command
  owner: ARC
  partial_exit_code: 2
  command: >-
    {{specdojo}} orchestrator night --project "{{project_id}}"
    --scheduled-at "{{scheduled_at}}" --max-items 10 --parallel 2
    --max-consecutive-failures 2 --on-rate-limit fallback
    --fallback-executor-by "<fallback-executor>"
  review:
    agent:
      executor: "<review-executor>"
      reporter: "<reporter>"
run:
  idempotency_key: "{{job_id}}:{{scheduled_at}}"
```

```yaml
# rtn-night-approved-register.yaml
id: rtn-night-approved-register
name: 承認済み登録項目の夜間実行
enabled: false
trigger:
  cron: "0 2 * * *"
  timezone: Asia/Tokyo
action:
  kind: job
  job: job-night-approved-register
policy:
  missed_run: skip
  overlap: skip
```

`specdojo job validate` と `specdojo routine validate` で定義を確かめます。実行時刻、一晩の件数、並列数、連続失敗の上限、fallback executor を人が確認してから、`enabled: true` にします。

### 3.3. 止まった実行の見張り

`orchestrator watch-scan` は、`waiting`・`review` のまま止まった登録項目や中断した実行を定期に見つけ、理由を分けて朝報告に載せます。設定で選んだ種類には、再開などの手当ても打ちます。使い方は [[specdojo:exec-watch-guide|実行の見張りガイド]] を参照してください。

### 3.4. よその project から来た項目を仕分ける（受信箱）

別の project から起票された項目は、受け手が気づくまで open のまま埋もれがちです。受信箱は、そうした項目を一覧にします。主な経路は、受け手のオーケストレーターが動くときに受信箱を読むことです。セッションの始めに `specdojo doctor` を流すと、受信箱に項目のある project が `[!!] inbox <project-id>` の 1 行で出ます。長いセッションでは、項目の close や run の終わりなど作業の区切りにも件数を見ます。読んだ項目は、優先度を決めて着手する、question を起票する、却下するのどれかにします。仕分けで許すのは question・handoff の起票と優先度の案だけで、実行の判断（autopilot・priority の変更・close）はセッションで行います。

人がしばらく開かない project には、受け手の agent を非対話で起こして仕分けだけをさせる任意の手段として、`orchestrator inbox-triage` と routine があります。

```bash
specdojo build --only register                                   # generated/pjr-inbox.md を作る
specdojo orchestrator inbox-triage --dry-run                     # 今回仕分ける項目を見る
specdojo orchestrator inbox-triage --by <review-agent> --max-items 3
```

- 受信箱に載る項目: よそから来た、`open` の、まだ仕分けていない項目です。
  - よそから来た: add event の `origin_project` か `origin_repository` が、受け手と違う project またはリポジトリを示す項目です。`register add --project <別の project>` が自動で残します。記録の無い古い起票のため、`derived_from` が別の project の項目を指す項目も含めます。
  - 起票元の表示: 別のリポジトリから来た項目は、受け手の `external_projects` にその起票元を指す別名があれば別名で、無ければ `<project-id>@<repository>` で表示します。
  - 仕分け済み: event に `triage` が 1 件でもある項目です。次の回の受信箱に出ません。
- 仕分けを頼む agent は、名簿の読み取り専用の agent（`mode: review`）に限ります。agent は案を返すだけで、登録簿へ書くのはコマンドです。
- 許す操作は、question の起票（3 件まで）、handoff の起票（3 件まで）、優先度の案を個票の「入力」に書くこと（frontmatter の `priority` は変えません）の 3 つです。
- 案に autopilot・状態遷移（`close` など）・`priority`・成果物や `src` の変更・コマンドの実行、または知らない操作が含まれると、その項目の案を丸ごと拒否して記帳しません。拒否・失敗した項目は受信箱に残ります。
- 手で仕分けた場合も、`register triage` で記録すると受信箱から外れます。状態・`priority`・autopilot は変わりません。
- 仕分けの後、優先度の案を採るか、autopilot を付けるか、close するかは人が決めます。実行する前に、「通常の agent 実行」のとおり人が個票の中身を確かめます。起票された question・handoff は通常の項目として扱います。

オプション、終了コード、起票元の記録に要る版は [[specdojo:command-reference-register|CLIコマンドリファレンス（register）]] の「register triage」と [[specdojo:command-reference-orchestrator|CLIコマンドリファレンス（オーケストレーター）]] の「orchestrator」を参照してください。

定期実行は、人がしばらく開かない project 向けの任意の手段です。例は SpecDojo の配布物の `templates/routines/rtn-orchestrator-inbox-triage.yaml` にあります。`action.kind: specdojo` で毎朝 `orchestrator inbox-triage` を起こす定義で、既定は `enabled: false` です。使う project の routines ディレクトリへ写し、`--by` を名簿の読み取り専用の agent に置き換えてから、有効にするかを人が決めます。agent の利用枠を使うため、`--max-items` で 1 回の件数を抑えます。

## 4. 例外対応と特殊な運用

ID 重複の復旧と PO 留保事項の承認運用など、通常運用から外れる場面を扱います。

### 4.1. PJR-ID 重複の検知と復旧

並行起票、rebase、cherry-pick などで重複が混入した場合は、個票の検証と `build --only register` が検出します。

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
- 書き込みの途中で失敗した場合は、個票・イベント・参照を始める前の状態に戻します。示された原因を除けば、同じコマンドをやり直せます。戻せないファイルがあれば、そのファイルと直し方を示して止まります。`register update --topic` の改名も同じです。プロセスの強制終了や電源断では戻らないため、`git status` で残った変更を確かめてください。
- 移動先 ID は任意の未使用 ID を選べます。以後の自動採番とは衝突しません（「PJR-ID の採番」を参照）。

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

PR 承認の判定条件は [[specdojo:git-branching-standard|Git ブランチ運用標準]] の `承認ゲートと PR 強制条件`、branch protection と `CODEOWNERS` の設定は [[specdojo:branch-workflow-guide|ブランチワークフローガイド]] の「CODEOWNERS と branch protection を設定する」を参照してください。PO 留保事項の範囲と、branch 保護・`CODEOWNERS` の方針（保護する branch、承認する user または team）は、当該プロジェクトの憲章と登録項目で定義します。schedule 上の計画済みタスクによる通常の成果物更新や日常の agent コミットは、PR 承認の対象外です。

### 4.3. PJR-ID の採番

- PJR-ID の乱数部分は、曖昧文字（`I` / `L` / `O` / `U`）を除いた英大文字+数字の 32 文字セットによる 4 桁のランダム値です。例: `PJR-4B7K`。
- `register add` は現在の作業ツリーに個票を作成し、既存 ID または簡易な不適切語ブロックリストに一致した候補は再抽選します。
- 統合ブランチへの自動ルーティング、予約起票、同期用オプションは廃止済みです。廃止済みのオプションを指定した場合は未知オプションとしてエラー終了します。

## 5. 専用ブランチの運用

記帳を専用ブランチへ同期する設定の導入、日々の取り込み、失敗からの復旧、旧設定からの移し替えを示します。主にリポジトリの管理者が、設定時と障害時に読む章です。

### 5.1. 専用ブランチへの同期（v0.10.0）

`sync` による同期は、project の標準の進め方です。導入のときにリモートのリポジトリを用意し、最初の項目を起票する前に有効にします。リモートを使わず手元だけで開発したいときと、リモートをすぐに用意できないときだけ、無効のまま進めます。設定の既定値は `false` のため、有効にするには設定に書きます。

[[specdojo:specdojo-config-reference|設定リファレンス]] の `projects.<project-id>.sync.enabled` を `true` にすると、`--commit` は専用 worktree で記帳・commit し、設定したリモートへ push します。記帳の専用ブランチは種類ごとに 2 本あり、登録簿の個票とイベントは `project/<project-id>/sync/register`、schedule の実行イベントは `project/<project-id>/sync/exec-events` に載せます（名前は既定値）。このほかに、`routine publish` の報告を載せる `project/<project-id>/sync/routine-reports` があります。以前の `register_sync`（両方を 1 本に載せる形）は 0.19.0 で廃止しました。移し替えは「専用ブランチを `register_sync` から `sync` へ移し替える」に従います。`external_projects` 経由の起票では相手側を v0.10.0 以上に更新し、相手の project で同期を有効にしてください。

`register branch-push`・`branch-refresh`・`branch-merge`・`branch-guard`・`branch-check` の引数、検査の内容、`--dry-run` の出力は [[specdojo:command-reference-register|CLIコマンドリファレンス（register）]] の「専用ブランチの操作」を正本とします。

#### 5.1.1. 同期を導入する

リポジトリは、公開しない project なら private、公開する project なら public で作ります。迷うときは private にします。

public のリポジトリで `sync` を有効にすると、登録簿の内容（課題・リスク・判断の経緯・担当者名など）が、起票のたびに公開されます。後で非公開にしても、公開した間に写された内容は取り消せません。登録簿を公開しない場合は、project を private のプロジェクトリポジトリに置き、公開するプロダクトのリポジトリを `repos` でつなぎます。

次の順に進めます。途中から有効にする場合も同じで、手元だけで起票した項目は develop と一緒にリモートへ入ります。途中から有効にするときは、実行中の run を終え、個票の未 commit の変更を commit してから始めます。

1. 空のリポジトリを作り、リモートに登録して、`main` を最初に push します。最初に push したブランチを既定のブランチにするホスティングサービスがあるためです。リポジトリの作成と `main` の push は、オーケストレーターではなく利用者が行います。

   ```bash
   git remote add origin <url>
   git push -u origin main
   ```

2. `.specdojo/specdojo.config.json` の `projects.<project-id>` に `"sync": { "enabled": true }` があることを確かめます。最初の導入では、`project add --sync` が書き、`main` の最初の commit に入っています。途中から有効にするときは、`main` から切ったブランチで書いて（手元だけと決めた `false` は `true` に変えて）commit し、利用者が `main` へ取り込んだ後、統合ブランチ（以下 develop）へも取り込みます。設定を develop に置いているリポジトリでは、develop で書いて commit します。
3. develop をリモートへ入れます。専用ブランチは、リモートの develop から作られます。
4. `register branch-push` で専用ブランチを作ります。

   ```bash
   specdojo register branch-push --project prj-0001 --dry-run
   specdojo register branch-push --project prj-0001
   ```

同じリポジトリに project が複数あるときは、2 を全 project の分まとめて行い、3〜4 を project ごとに行います。手元だけで進めると決めた project には `"sync": { "enabled": false }` と書きます（`project add --no-sync` も同じ値を書きます）。登録簿が空の間、`orchestrator brief` は、`sync` の設定が無い project に、起票より先にこの準備を案内します。

ほかの利用者は初回の同期時にリモートからローカルブランチと worktree を作れます。既存の専用 worktree は再利用し、無ければ作成して保持します。追跡外の名簿などが必要な環境では、事前に専用 worktree を用意して必要なセットアップを行ってください。元の worktree の未 commit 変更は専用ブランチへコピーしません。

専用 worktree で `npm ci` を流す必要はありません。`specdojo init` が配る pre-commit の入口（`tools/specdojo-pre-commit.mjs`）は、今の作業ツリーに `node_modules` が無ければ主の作業ツリーの `node_modules` から markdownlint や prettier などの道具を探します。検査するファイルは今の作業ツリーのままで、どちらにも `node_modules` が無いときは、飛ばしたことを 1 行で出力して飛ばします。

#### 5.1.2. 日々の取り込みと更新

専用ブランチは develop へ一方向に取り込みます。develop（や feature）の作業の前に `specdojo register branch-merge --project <project-id>` を実行してください。取り込みの merge の commit は、通常の PR で develop へ入ります。文書サイトも取り込んだ個票を読みます。

- `exec run --register`、`exec run --task`・`--auto`、`exec resume`、`exec cycle`、`exec plan` は、個票やタスクを読む前に自動で取り込みます。`--auto --loop` は次の回を始めるたびにも取り込みます。起票した直後の項目も、先に `register branch-merge` を流さずに実行できます。
- worktree 実行（`exec run --register --worktree`）は、項目ごとの worktree を作る前と再開の前に、その項目か依存先の記帳が増えたときだけ取り込みます。成功した統合の後の取り込みは、run の終わりに 1 回だけ行い、その run で統合した項目の記帳をまとめて入れます。post-review を使う run は、post-review が統合先の個票を読むため、統合のたびに取り込みます。
- run の途中は、統合した項目の `review` と対応結果が専用ブランチにだけあり、統合先の個票は run の終わりの取り込みまで前の状態のままです。途中で確かめるときは `register branch-merge` を実行します。run の終わりの取り込みに失敗したときは、終了コード 1 で原因を示します。項目は統合済みで、記帳は専用ブランチに残るため、原因を直して `register branch-merge` を実行します。
- 取り込みの merge commit の題名は、取り込んだ記帳の項目を挙げます。取り込み忘れは、登録簿のビューの作り直しと統合ブランチの `guarded-push` が警告します。
- 自動の取り込みに失敗したとき（衝突、staged の変更、オフラインなど）は、何も始めずに終了コード 1 で止まります。表示された原因を直し、`register branch-merge` で確かめてから、同じコマンドをもう一度実行します。
- ほかのコマンドの範囲と、取り込みを飛ばす場合は [[specdojo:command-reference-register|CLIコマンドリファレンス（register）]] の「register branch-merge」を参照してください。
- develop では個票・イベントと exec のイベントを直接変えないでください。`register branch-guard` を pre-commit・pre-push の hook や CI に置くと、直接の変更を止められます。`init --lefthook`・`config scaffold --lefthook` は、この検査を pre-commit の `register-branch-guard` として配ります。
- 専用ブランチへの push は `register branch-check` で検査します。同じ scaffold が配る pre-push の入口（`tools/specdojo-pre-push.mjs`）が、専用ブランチへの push のときだけ自動で流します。CI でも同じコマンドを流せます。
- 参照文書を register の外で書き換える改名・再採番は、専用ブランチでは書き込み前に停止するため、通常の feature と PR で扱ってください。

hook・CI の移行準備は [[specdojo:git-branching-standard|Git ブランチ運用標準]] に従って行います。

専用ブランチは develop を取り込まないため、develop で変えた workflow や設定のファイルが古いまま残ります。develop の変更を専用ブランチへ届けるときは、リモートの develop を更新した後に次を実行します。

```sh
specdojo register branch-refresh --project prj-0001 --dry-run
specdojo register branch-refresh --project prj-0001
```

専用ブランチへ develop を手で merge しないでください。リモートにない commit が入ると検査で止まり、取り込みの merge は後の同期の `pull --rebase` で平らになります。取り込みの後に `register branch-merge` で develop へ戻すと、記帳の差だけが入ります。

#### 5.1.3. 操作ごとの記帳先とロック

ロックは専用ブランチごとに分かれます。操作ごとに取るロックは次のとおりで、待つ間は待っているロックを表示します。

| 操作                                                       | 取るロック                                                         |
| ---------------------------------------------------------- | ------------------------------------------------------------------ |
| register の `--commit`、`exec run --register`              | register のブランチのロック（`register lifecycle` 枠は待ちません） |
| schedule の claim・complete など                           | exec-events のブランチのロック                                     |
| `register branch-push`                                     | 対象のブランチのロックと共通のロック（両方を最後まで）             |
| `register branch-merge`、exec の開始時と統合の中の取り込み | `register lifecycle` 枠（fetch の間だけ共通のロックも）            |
| 元の worktree への fetch、専用 worktree の作成             | リポジトリに 1 つの共通のロック（その間だけ）                      |

schedule の同期処理が busy になった場合は、処理の終了後にコマンドを再実行してください。

schedule の claim・complete なども、`execution_path/exec/events/` のイベントだけを exec-events のブランチの専用 worktree へ commit・push します。イベントの読み取りもそのブランチを参照し、既に claim されたタスクへの claim を拒否します。commit の題名の形は [[specdojo:schedule-operation-guide|Schedule実行運用ガイド]] の「実行記録の記帳」を参照してください。

`exec run --register` も、start・review・waiting と post-review の close を register のブランチへ commit・push します。executor は従来どおり実行中の worktree で個票を編集し、runner が検証後・exec の commit 前にその編集を専用ブランチへ転送します。転送は最新を取得し、状態欄を専用ブランチの値に揃えて本文を三方向でマージします。重ならない編集は両方保持し、競合や push の失敗では元の編集を残して停止します。失敗した run の未検証の本文は転送せず、再開用 worktree に保持します。exec の commit には個票・イベントを含めません。run の記録・grade・成果物は元の実行経路に残ります。

現在の作りでは、1 回の操作で両方のブランチへ書くものはありません。書く場合は register、exec-events の順に 1 本ずつ公開し、取り消しは行いません。exec-events で失敗したときは `specdojo register branch-push --project <project-id> --sync exec-events` で公開してから、操作を再実行してください。

#### 5.1.4. 専用 worktree の置き場を移す

専用 worktree の置き場は、`sync_worktree_root` を書く・消すときと、以前の既定の置き場（Git 共通ディレクトリの下）から今の既定の置き場（`<worktree_base>/.sync/`）へ移るときに変わります。Dev Container で記帳が遅いときなど、置き場を選ぶ基準とキーの扱いは [[specdojo:specdojo-config-reference|設定リファレンス]] の「同期ブランチの専用 worktree の置き場」を参照してください。既存の専用 worktree はどの場合もそのまま使われ続けるので、次の順に移します。

1. `sync_worktree_root` で移すときは、ローカル設定に書きます。以前の既定の置き場から今の既定の置き場へ移るときは、設定を変えずに次へ進みます。
2. `specdojo register branch-push --project <project-id> --dry-run` で、各ブランチの専用 worktree に未 commit の変更・止まった rebase・未公開の commit が無いことを確かめます。古い置き場を使っているブランチには、`Worktree:` の行に新しい置き場と `git worktree remove` のコマンドが出ます。残りがあれば `--dry-run` を外して公開します。
3. 表示された古い worktree を `git worktree remove <古い worktree>` で消します。未 commit の変更が残っていると Git が拒否するので、`--force` は付けません。ブランチと commit は消えません。
4. 次の記帳（または `register branch-push`）が新しい置き場に worktree を作ります。

`sync_worktree_root` を消して同じ手順を流すと、既定の置き場へ戻ります。

#### 5.1.5. 同期の失敗から復旧する

ほかの push に先を越されて拒否されたときは、`pull --rebase` して push し直します。push は最初の 1 回を含めて最大 3 回で、それでも拒否されれば失敗として止まります。権限や通信などほかの理由で拒否されたときは、再試行せずに止まります。

commit が hook で失敗し、変更を戻せたとき（「The register changes were rolled back」）は、復旧は要りません。原因を直して同じコマンドを再実行します。

それ以外の失敗では、終了コード 1 で原因・worktree・ブランチ・復旧手順を表示します。記帳済みファイルやローカル commit は削除しません。次の順に復旧してください。

1. 通信・権限を直します。衝突で止まった場合は、表示された worktree で衝突したファイルを直して `git add` します。rebase を取り消す場合は `git rebase --abort` で元のローカル commit に戻れます。
2. 未 commit の記帳があれば、表示された worktree で内容を確認し、commit するか不要な変更を捨てます。並行 claim で停止した場合は、採用する claim を確認し、未公開の重複 claim を解消します。
3. `specdojo register branch-push --project <project-id>`（表示に `--sync <種類>` があればそれも付ける）で共有します。止まった rebase を続け、`pull --rebase` から push までを流し直します。衝突が残っていれば、ファイルと直し方を出して終了コード 1 で止まります。失敗した `add` を push の代わりに再実行しないでください。

未解消の記帳がある間は後続の同期を停止します。復旧後、worktree が clean でローカル HEAD がリモートに含まれることを次の同期が確認し、再開します。

時間の上限（`sync.fetch_timeout_seconds`）で止めた push は、リモートに届いていることも、届いていないこともあります。どちらでもローカル commit は残ります。届いていれば次の同期が上の確認で気づいて再開し、届いていなければ手順 3 で送ります。

### 5.2. 専用ブランチを `register_sync` から `sync` へ移し替える

`register_sync` の 1 本（`project/<project-id>/register`）から、`sync` の 2 本（`project/<project-id>/sync/register` と `project/<project-id>/sync/exec-events`）へ移す手順です。移す間に記帳が古いブランチへ入らないよう、実行中の run・queue・routine が無いときに行います。

`register_sync` は 0.19.0 で廃止しました。0.19.0 は設定に `register_sync` があると読み込みで止まり、古いブランチも読みません。手順 1〜5 は、古いブランチを扱える 0.18.x（0.10.0 以上）で、0.19.0 へ上げる前に終えてください。hook も入っている CLI を呼ぶため、移し終えるまで全員の CLI を 0.18.x にそろえます。0.19.0 へ上げた後で気づいたときは、`npm install -D specdojo@0.18.0` で一度戻してから同じ手順を流し、終わってから上げ直します。0.19.0 の `doctor` と `notice list` は、設定が読めなくてもこの移し替えのお知らせ（`register-sync-removal-0-19`）と読み込みのエラーを示します。

1. 実行中の run が無いことを確かめます（`exec run`・`exec queue run`・routine のプロセスが残っていないこと）。次に、古いブランチへ記帳したことのある clone（利用者・環境）ごとに `specdojo register branch-push --project <project-id> --dry-run` を流し、専用 worktree に未 commit の記帳・止まった rebase・未公開の commit が無いことを確かめます。残っていれば、表示に従って commit し、`--dry-run` を外して古いブランチへ公開します。手元にだけある記帳は、ここで公開しないと 0.19.0 からは取り出せません。
2. develop で `specdojo register branch-merge --project <project-id>` を実行し、古いブランチの記帳をすべて develop へ取り込み、取り込みの commit をリモートの develop へ入れます。develop を保護している場合は、develop から切った feature ブランチで実行し、Pull Request で develop へ入れてから手元の develop を更新します（[[specdojo:branch-workflow-guide|ブランチワークフローガイド]] の「通常の作業ツリーで開始する」）。
3. 新しい 2 本を、取り込み済みの develop の先端から作って push します。どちらも記帳の範囲の外の commit を持たないため、検査を通ります。

   ```bash
   git branch project/<project-id>/sync/register project/<project-id>/develop
   git branch project/<project-id>/sync/exec-events project/<project-id>/develop
   git push origin project/<project-id>/sync/register project/<project-id>/sync/exec-events
   ```

4. `.specdojo/specdojo.config.json` の `register_sync` を `sync` に置き換えます（`{ "enabled": true }` なら `"sync": { "enabled": true }`）。`register_sync.branch` を独自の名前にしていた場合は、`sync.branches` に種類ごとの名前を書きます。この変更も feature ブランチから develop へ入れ（保護した develop では Pull Request を使います）、手元の develop を更新します。`register_sync` は消してください。2 つを同時には書けず、0.19.0 では `register_sync` が残っているだけで止まります。
5. 新しい設定で `specdojo register branch-push --project <project-id> --dry-run` を流し、手順 3 で作った 2 本が「already on」になることを確かめます。3 本目の `sync/routine-reports` は「Would create branch」と出るので、`--dry-run` を外して実行し、作成します。古いブランチの専用 worktree は、`git worktree list` で場所を確かめて `git worktree remove` で外します。`git branch -r --contains origin/project/<project-id>/register` に develop が出ることも確かめます（古いブランチの記帳がすべて取り込み済み）。
6. ここで 0.19.0 へ上げます。上げた後に `specdojo config show` が止まらないこと、`specdojo register branch-push --project <project-id> --dry-run` で 3 本とも「already on」であることを確かめます。
7. 古いブランチ `project/<project-id>/register` は、ほかの利用者が新しい設定に揃うまで残します。揃ったら手元とリモートから消します。CI の push の検査は、新旧のブランチ名の両方を対象にしておきます。0.19.0 の `config scaffold --github-actions` が作る workflow は、古いブランチ名を同期ブランチとして push の検査から外しません。

移し替えの後に、古い設定のままの利用者が古いブランチへ記帳した場合は、その commit を範囲ごとに新しいブランチへ移します。個票・イベントの commit は `sync/register` の専用 worktree で、exec のイベントの commit は `sync/exec-events` の専用 worktree で `git cherry-pick` し、`specdojo register branch-push --project <project-id> --sync <種類>` で公開します。両方の範囲を含む commit は範囲ごとに分けてから移します。新しいブランチへ develop を手で merge しないでください。develop の取り込みは `register branch-refresh` で行います。
