---
specdojo:
  id: specdojo:job-definition-standard
  type: standard
  status: ready
---

# Job 定義標準

Job Definition Standard

`job-*.yaml` が担う責務の境界と、`task` の記述・agent 指名・検証の規約を定義します。Job は runner が直接実行する決定論的コマンド、または agent へ委譲する判断を定義します。

## 1. 目的・適用範囲

- 対象: プロジェクトの `jobs_path` 配下に置くすべての `job-*.yaml`。
- 目的: 決定論的な実行と agent に委譲する判断を分け、コマンドの組み立てへ agent の判断力を使わせないこと。
- 位置づけ: 本標準は Job Definition（`job-*.yaml`）の規範を定める。実行モデル（job run、冪等性、checkpoint）の設計は [[sysd-job-execution|Job実行設計]]、運用手順は [[specdojo:routine-operation-guide|routine運用ガイド]] と [[specdojo:command-reference|CLI コマンドリファレンス]] に委譲する。
- 用語: Job Definition の入力と template 値を解決し、1回限りの実行単位である job run（以下 Run）を作ることを materialize と呼ぶ。Run は解決後の内容を保持し、後で Job Definition を変えても変わらない（凍結）。evidence は runner が残すコマンドと結果の記録、checkpoint は成功した Run が次の Run へ渡す値を指す。
- 機械検証: 必須項目、型、書式、値の範囲、許されるキーは `docs/specdojo/schemas/v1/job.schema.yaml` を SSOT とし、本文では二重定義しない。

## 2. 基本方針

- 手順は runner に、判断は agent に受け持たせる。切り分けは「判断と手順の切り分け基準」に従う。runner が実行する Job は `mode: command` とし（以下 command Job）、入口を `task.command` に、複数の入口を順に実行する場合は `task.steps` に書く。
- `task.command` は materialize 時に解決して Run へ凍結し、runner が agent の sandbox 外で直接実行する。
- 対象選択を伴う command Job は任意の `task.precondition` で選択を先に評価できる。skip 条件を満たした場合は Run と付随成果物を作らない。
- command Job が同じプロジェクトの `specdojo exec` を子プロセスとして呼ぶ場合、runner が保持する project 実行 lock の token を子へ継承する。子は owner token の一致を検証した場合だけ再取得を省略し、Job 全体の排他範囲を維持する。
- 判断（観測した結果の解釈、失敗の切り分け、次の行動の提案）が必要な command Job だけ、`task.analysis` で reporter agent と判断内容を指定する。
- `edit` / `review` Job は agent に作業を委譲し、`task.description` で指示する。
- 委譲先の agent は nickname で指名する。`capabilities` / `proficiency` による間接指定は、指名が不要な場合に限る。
- `task.proficiency` は `low` / `normal` / `high` / `expert` / `frontier` を受け付ける。最上位の `frontier` は、`task.agent` で指名するか `task.proficiency: frontier` を明示した場合だけ候補にする。provider の起動設定は [[specdojo:exec-config-guide|exec 設定ガイド]] に従う。
- 同じ論理実行に対して同じ Run を作れるよう、template で参照できる値は次の表に限る。

| template 値                                                                                                         | 参照できる場所                                                             |
| ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `inputs.<name>`、`job_id`、`project_id`、`scheduled_at`、`checkpoint.<key>`、`specdojo`（runner と同じ CLI の入口） | `task`、`run.idempotency_key`、`checkpoint`                                |
| `repo`（名前）、`repo_root`（ルートの絶対パス）                                                                     | 同上。最上位に `repo` を書いた Job だけで使える                            |
| `job_run_id`                                                                                                        | `task`、`checkpoint`。Run ID の導出元である `run.idempotency_key` では不可 |

### 2.1. 判断と手順の切り分け基準

次の表で「手順」に該当する記述は `task.description` へ書かず、`task.steps` または script / CLI へ移す。

| 区分 | 判定基準                                                   | 記述場所                                              | 例                                               |
| ---- | ---------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------ |
| 手順 | 実行前に条件と順序が確定し、結果が入力から一意に決まる     | `task.steps` または script / CLI と `task.command`    | 対象文書の列挙、段の順序制御、1件ごとの CLI 実行 |
| 手順 | 同じ操作を対象ごとに繰り返す                               | script / CLI と `task.command`                        | 全件ループ、対象0件時の分岐                      |
| 判断 | 観測した結果を解釈し、複数の説明のどれが妥当かを選ぶ       | `task.analysis.description` または `task.description` | 失敗が rate limit か agent の失敗かの切り分け    |
| 判断 | 事実から次の行動（再開・見直し・エスカレーション）を決める | `task.analysis.description` または `task.description` | 閾値の見直し要否、再開可否の判断                 |
| 委譲 | どの agent に任せるか                                      | `task.analysis.agent` または `task.agent`             | reporter / executor の nickname 指名             |

## 3. 規範本体

### 3.1. task.description の規約

- `task.description` には、agent が下すべき判断と、判断の根拠にする入力（コマンドの出力、生成ファイル）を書く。
- 判断できない事象について、推測で埋めず、観測した事実と未確認範囲を分けて報告することを求める。
- 対象が0件の場合の扱い（no-op）を記述する。

### 3.2. agent 指名の規約

- `task.agent.executor` に、成果物の編集・検証・コマンド実行を担当する agent の nickname を書く。
- result を executor が書かない構成（stage_role を持つ pipeline member）では、`task.agent.reporter` に reporter の nickname を書く。両方を指名した Run は executor → reporter の2段で実行され、result は reporter が書く。
- `task.agent.reporter` を省略した場合、executor が Run の result まで記入する。result を書かない agent を単独で指名してはならない。
- nickname は `.specdojo/agent-members.yaml` に登録済みのメンバーと完全一致させる。`job validate` は書式のみを検査するため、登録の有無は「運用・見直しルール」の方法で確かめる。
- `exec run --by` は単一 agent 実行としての単発の差し替え、`--executor-by` / `--reporter-by` は段ごとの差し替えとして、いずれも Job の指名より優先する。段ごとの差し替えは、指定と `task.agent` を合わせて executor と reporter の両方が決まる場合だけ効き、`--by` と併用した場合は効かない。`task.review` を宣言した Job では `--executor-by` が Run に渡らないため、executor を差し替えるには `task.agent.executor` を変える。
- command Job で判断が必要な場合は `task.analysis.agent` に `stage_role: reporter` の nickname を指定する。`--reporter-by` で差し替えられるが、runner 実行を `--by` / `--executor-by` で agent に置き換えることはできない。

### 3.3. command mode の規約

- `task.command` が呼び出す入口（script または CLI）は1つに限り、その引数は「基本方針」に挙げた template 値から解決する。引数の組み立てのほかの手順（対象の選択、繰り返し、結果の加工）は、入口の script / CLI へ移す。
- `task.precondition` は command Job だけで使用できる。runner は `job_run_id` を含む template 値を解決した後、初回の Run を保存する前に precondition を実行する。
- `skip_when: empty-output` は終了コード 0 かつ、前後の空白を除いた stdout が空の場合に skip とする。`skip_when` に整数を指定した場合は、その終了コードを skip とする。それ以外の非 0 終了は precondition の失敗として扱う。
- precondition による skip では Run、plan、result、evidence を作らず、analysis reporter と `task.command` も起動しない。routine 起動では routine に `skipped` を返し、routine 側だけが `last_run` / `last_result` を更新する。
- 既存の Run の retry は保存済みの対象と再開状態を維持するため precondition を再実行しない。`--dry-run` は precondition を実行せず、`task.review` を宣言しない Job では解決済みコマンドと skip 条件を表示する。
- command から対象プロジェクトを指定するときは template 値 `{{project_id}}` を使い、同じ CLI を子プロセスで呼ぶときは `{{specdojo}}` を使う。`specdojo` という PATH 上の別 checkout を直接呼ばない。
- script が中断再開用の ID を要求するときは `{{job_run_id}}` を渡す。期間などの `inputs` から再開キーを組み立てない。
- runner は POSIX 環境では `/bin/sh -eu` でコマンドを実行する。終了コード0は`succeeded`、`task.partial_exit_code`に明示した非0は`partial`、それ以外の非0は`failed`とする。
- `task.partial_exit_code`は、完了した処理と再試行可能な失敗が同じ Run に混在してreviewへ委ねる必要がある command Jobだけが指定する。command 内の前処理などが偶然同じ終了コードを返さないように正規化し、汎用的なエラー終了を部分成功へ読み替えてはならない。
- runner はコマンド、終了コード、標準出力、標準エラーを、秘密情報を伏せて evidence に保存する。stdout / stderr の上限は各 64 KiB で、超過分は先頭側を残して切り捨て、evidence に `truncated: true` を記録する。この内容は監査用ログと evidence 本体の両方に入る。
- `task.analysis` は任意である。省略時は終了コードだけで状態を確定し、指定時は`succeeded`または`partial`のコマンド後に evidence を reporter agent へ渡す。
- analysis の根拠にする生成ファイルは、上限に収まる量で command が stdout へ出力する。reporter は evidence 本体の stdout / stderr だけを読み、参照先ログや作業ツリーのファイルを追加で検査しない。

### 3.4. 責務境界と粒度

- 1つの Job は1つの委譲単位に対応させる。同じ処理を条件違いで繰り返すために Job を分割してはならない。条件差は `inputs` で表す。
- 実行順序を Job の分割で表現してはならない。順序は `task.steps` または script / CLI が持ち、routine の `action` 配列は独立した委譲単位の並びにだけ使う。
- Job は起動時刻を持たない。時刻条件は routine または外部スケジューラが持つ。
- Job は agent 実行エンジンを持たない。plan 生成、agent 選択、result、worktree、commit は `exec` 実行基盤へ委ねる。

### 3.5. 統合前 review の宣言と review agent の規約

- Run の出力を統合前に review するかは Job の出力の性質で決まるため、Job の `task.review` で宣言する。routine の `action.commit` には書かない。
- `task.review` を持つ Job は、起動元（routine・手動の `exec run --job`）によらず、exec の worktree での実行、runner による commit、review、verdict による統合の流れで動く。Job は宣言だけを持ち、worktree・commit・review・統合は `exec` 実行基盤が担う。
- `task.review` はどの mode でも書ける。空の mapping（`review: {}`）は、review agent を指名せずに宣言だけを行う。
- review agent は `task.review.agent.executor`（review executor）と `task.review.agent.reporter`（reporter）に nickname で指名する。
- review agent の解決順は、`exec run` の `--review-by` / `--reporter-by` → `task.review.agent` → 自動選択とする。review タスクは能力要件を持たないため、自動選択では利用者の意図した agent にならない場合がある。review の品質を固定したい Job は指名する。
- `task.review.agent` は Run 自体の agent（`task.agent` / `task.analysis.agent`）とは独立している。`--reporter-by` は従来どおり Run の reporter と review の reporter の両方を差し替える。
- routine の `action.commit: true` は互換として読み、`task.review` を宣言していない Job でも同じ流れで実行する。Job が `task.review` を宣言している場合は Job を優先し、`action.commit` の有無や値によらず review を経て統合する。

### 3.6. inputs と冪等性

- `inputs` には、実行内容または表示内容を決める値（期間、対象種別、上限件数）だけを置く。
- string / integer / boolean は `enum` で許容値を、list は `enum` で各要素の許容値を制限できる。integer の範囲は `minimum` / `maximum` で制限する。既定値にも同じ制約を適用する。
- 入れ子の mapping は入力にせず、独立に検証できる flat な入力へ分ける。たとえば登録簿 filter は `types` / `priorities` / `statuses` の list と `limit` の integer で表す。
- `run.idempotency_key` には、同じ論理実行を判別できる実行条件を含める。実行枠ごとに処理する Job は `scheduled_at` を含め、同じ実行枠の重複起動を同じ Run、次の実行枠を別 Run にする。
- 表示専用の `period` は冪等キーや再開キーに使わない。実行内容を変える `inputs` は冪等キーに含める。
- 同じ `scheduled_at` を明示した手動・routine 起動は同じ実行枠として重複排除する。`scheduled_at` を省略した手動起動は起動ごとに新しい実行枠とする。
- 前回からの差分を処理する Job は、次の Run へ渡す値を `checkpoint.values` に `<key>: <template>` の形で書き、入力の `from_checkpoint: <key>` で受け取る。checkpoint は `checkpoint.advance_on` に挙げた状態（省略時は `succeeded` と `noop`）で Run が終わったときだけ進み、`partial` と `failed` では進まない。

### 3.7. command Job の順次実行

`task.command` の代わりに非空の `task.steps` を指定すると、runner は各段のプロセス終了を待ってから次を実行する。各段の `id` は Job 内で一意にする。`command` は `task.command` と同じく materialize 時に解決して Run へ凍結する。

- 各段の `on_failure` は自身の失敗・延期後の `stop`（既定）または `continue`。続行しても既に発生した失敗を成功へ読み替えない。
- 段は終了コード 0 で成功、75 で延期、それ以外（signal・起動不能を含む）で失敗とする。未実行の後続段も理由付きの `deferred` として `attempts[].steps` に保存する。全段が成功した場合だけ Run は `succeeded`、失敗・延期があれば `failed`。CLI は失敗を含めば 1、延期だけなら 75 を返す。
- 終了コードだけでは完了を表せないコマンドには `completion` を必ず指定する。`path` は repository 内の相対パス（JSON、YAML、Markdown frontmatter）、`field` はドット区切りのキー、`succeeded` は成功状態のリスト、任意の `deferred` は延期状態のリスト。終了コード 0 に加え、そのフィールドが成功状態に一致する場合だけ成功とする。ファイル欠落・不正、キー欠落、未指定の状態は失敗とする。CLI が最新状態を生成する必要があれば、同じ段の command の最後で refresh する。ログの文言から完了を判定しない。
- `task.steps` を使う Job は project 実行 lock を排他的に取得するまで待つ。`task.lock_wait_seconds` は待機上限の秒数（既定 3600、0 は即時判定）。この Job の外側の `--if-busy` より定義を優先する。上限超過では precondition・段・analysis を実行せず、全段を延期として記録する。
- lock は全段の終了まで保持し、同一 project の子 exec は検証済み token を継承する。先行プロセスのログや `pgrep` は監視しない。同じ Run の同時起動は別の guard で拒否し、待機中の記録を上書きしない。
- 各段の任意の `timeout_seconds` は lock 待機を含む command 全体の上限。超過は延期とし、POSIX では command のプロセス群を停止してから後続へ進む。grade 独自の lock を待つ場合は `grade run --if-busy wait` と併用する。
- 各段の状態を直ちに保存し、実行済み段には終了コード・時刻・command evidence 参照を残す。同じ実行枠の retry は新しい attempt として全段を先頭から実行する。段のコマンドには冪等な操作、既存の resume、grade の再開機能を使う。

例と routine / cron の接続は [[specdojo:job-sequence-guide|順次実行 Job の例]] を参照する。

### 3.8. 調べるリポジトリと checkpoint

- プロダクトがプロジェクトリポジトリと別のリポジトリにある場合、そのリポジトリを調べる Job は最上位の `repo` に `projects.<id>.repos` で宣言した名前を書く。リポジトリのパスを command や description に直接書かない。
- `repo` を書いた Job では、`resolve: git_head` と `git_revision: true` の入力はそのリポジトリの Git で解決する。宣言のない名前、手元に無いリポジトリは Run を作る前に誤りにする。`repo` を書かない Job で `{{repo}}` を参照しても誤りにする。
- Run は調べたリポジトリを `repo` に記録し、checkpoint はそのリポジトリに属する。Job の `repo` と最新の checkpoint のリポジトリが違う場合、Run を作らずに止める。古い revision を別のリポジトリで読み替えたり、入力の既定値から始め直したりして未処理の分を落とさないためである。
- リポジトリを移した Job は `specdojo job checkpoint seed` で新しい checkpoint を記録してから再開する。移す前の checkpoint から未処理の分を引き継ぐ場合は `--carry-from` を付ける。引数と動作は [[specdojo:command-reference-exec|CLIコマンドリファレンス（exec）]] の `job` を参照する。
- 定期の grade の Job は、`grade list` が出すパス（宣言したリポジトリの文書は `../<repo>/...`）をそのまま `--path` に渡す。種別などでパスを絞る場合は、利用リポジトリのパスと `../<repo>/` で始まるパスの両方を通す。

## 4. 値制約・判定基準

次の表は、schema では検査できない判定基準だけを示す。

| 項目                                                     | 判定基準                                                        |
| -------------------------------------------------------- | --------------------------------------------------------------- |
| `id`                                                     | ファイル名の拡張子を除いた部分と一致する                        |
| `repo`                                                   | `projects.<id>.repos` で宣言したリポジトリ名である              |
| `task.description`                                       | 「判断と手順の切り分け基準」で「手順」に当たる記述を含まない    |
| `task.command`                                           | template 値の解決後も空にならない                               |
| `task.steps`                                             | 「command Job の順次実行」に従う                                |
| `task.partial_exit_code`                                 | 部分成功だけを表し、汎用的なエラー終了と重ならない              |
| `task.agent`、`task.analysis.agent`、`task.review.agent` | `.specdojo/agent-members.yaml` に登録済みの nickname を指名する |
| `task.agent.reporter`                                    | executor が result を書かない構成では必ず指名する               |
| `inputs.*`                                               | `minimum <= maximum` であり、既定値が許容値と範囲に収まる       |
| `run.idempotency_key`                                    | 空文字へ解決されず、同じ論理実行を一意に判別できる              |
| `checkpoint.values`                                      | 入力の `from_checkpoint` が読むキーを含む                       |

## 5. 記述例

次の grade Job は `grade run` で変更済みの Kata を評価する例です。成果物の grade には project の `catalog_path` が必要です。

```yaml
id: job-grade-kata
name: Kata の定期評価
task:
  mode: command
  owner: ARC
  precondition:
    command: "{{specdojo}} grade list --target kata --changed-only --project {{project_id}}"
    skip_when: empty-output
  command: |
    {{specdojo}} grade run --in-place --run-id {{job_run_id}} --target kata --changed-only --project {{project_id}}
  analysis:
    agent: sonnet-reporter
    description: |
      command evidence と grade run の出力から未完了の文書の有無、失敗の切り分け、
      閾値の見直し要否を判断して報告する。
  paths:
    - docs/ja/specdojo/rulebooks
  review:
    agent:
      executor: opus-review-executor
      reporter: sonnet-reporter
run:
  idempotency_key: "{{job_id}}:{{scheduled_at}}"
```

この例は `task.review` で統合前 review を宣言し、review agent を指名しています。routine から起動しても手動で `exec run --job` を実行しても、Run の出力は worktree で commit され、`opus-review-executor` と `sonnet-reporter` の review を経て、verdict が `complete` / `complete-with-findings` の場合だけ統合されます。`grade run` の `--in-place` は、`run.grade_execution: worktree` の環境で grade がさらに別の worktree を作るのを防ぎます。

## 6. 禁止事項

- 「判断と手順の切り分け基準」で「手順」に当たる記述を `task.description` へ書かない。
- 実行順序を表すためだけに Job を分割しない（例: 1段目・2段目・3段目を別 Job にする）。
- `task.agent` を省略したまま、`capabilities` の間接指定だけで pipeline member を選ばせない。auto 選択の対象は stage_role を持たない agent に限られるため、指名なしでは解決できない。
- result を更新しない agent を `task.agent.reporter` なしで指名しない。Run が常に未記入 result で失敗する。
- `task.description` へ認証情報、秘密鍵、token を書かない。
- 検証済みでない外部入力（環境変数、任意コード実行）をテンプレート式で展開しない。

## 7. 運用・見直しルール

- `job-*.yaml` を変更した場合は `specdojo job validate --project <project-id>` を実行する。
- agent の指名を変更した場合は `specdojo exec run --job <job-id> --dry-run` で、解決された nickname とコマンドを確認する。`task.review` を宣言した Job の dry-run が agent について表示するのは、review executor / reporter の nickname と解決元（`--review-by` / `--reporter-by`・`task.review.agent.*`・`auto`）だけである。`task.agent` と `task.analysis.agent` の nickname は `.specdojo/agent-members.yaml` の登録と照合する。
- Job を統廃合した場合は、参照する routine の `action` と運用ガイドの記述を同じ変更で更新する。
- script または CLI へ手順を移した場合は、移し先の入口と引数を `command-reference` に記載し、Job からはその入口だけを呼ぶ。
- `task.precondition` を追加・変更した場合は、選択 0 件の skip と 1 件以上の通常 materialize の両方をテストする。
