---
specdojo:
  id: specdojo:command-reference-grade
  type: reference
  status: draft
  part_of:
    - specdojo:command-reference
---

# CLIコマンドリファレンス（grade）

CLI Command Reference: Grade

`grade` の用途、代表例、主要オプションを説明します。

**対象範囲**

- `grade` の各サブコマンド（内部用のものを含む）

**ここで引けるもの**

- サブコマンドごとの用途と実行例、対象の選択条件、終了コード、評価結果の保存先と記録する項目

**詳細の参照先**

- 共通オプション、安定度の区分、ほかのコマンドの置き場は [[specdojo:command-reference|CLIコマンドリファレンス]] を参照してください。
- 運用上の判断と手順は「関連ガイド」に挙げた各ガイドを参照してください。

## 1. grade

`grade` は kata（rulebook / recipe / sample / template）または成果物を、review と同じ共通 viewpoint・category rubric で継続評価します。agent に直接ファイル探索やスコア計算をさせず、plan 生成と反映を分離します。

評価できるのは Markdown と YAML（`.yaml`・`.yml`）の文書です。YAML は、ルートか `x-spec-meta` に `id`・`type`・`status`・`rulebook` を持つものを評価し、持たないものは警告して飛ばします。JSON などほかの形式を `--path` で指定するとエラーにします。guide・philosophy・standard・reference は `--target deliverable` で評価します。成果物カタログに載せれば自動探索で選ばれ、`--doc-type` で種類ごとにまとめて選べます（「対象の選択」を参照）。

評価結果の正本は YAML サイドカーに保存します。本リポジトリの文書は `<execution_path>/grade/results/<文書 ID>.yaml`、`project.repos` に宣言したリポジトリの文書は `<execution_path>/grade/results/<repo 名>/<文書 ID>.yaml` です。ファイル名では ID の `:` を `.` に置き換え、`<repo 名>` には `repos[].name`（`--source <repo>:<path>` と同じ名前）を使います。同じ ID の文書が別のリポジトリにあっても、保存先と前回結果の読み込みを分離します。`grade plan`、`apply`、`run` の再開、結果表示・検証・翻訳、dashboard はこの配置を使います。カタログの成果物が `<repo>:<path>` の場合も、探索した文書をそのリポジトリで読み、結果は同じリポジトリ別の保存先に記録します。`--path` も `<repo>:<path>` を受け付けます。本リポジトリの既存結果は従来の場所で読み取れます。旧配置の直下に保存されたプロダクトリポジトリの結果は自動では流用せず、再評価してリポジトリ別の結果を作成します。

| コマンド      | 用途                                                     |
| ------------- | -------------------------------------------------------- |
| `grade list`  | 選択した文書のパスを1行1件で出力し、plan は保存しない    |
| `grade run`   | 文書ごとに評価と反映を実行し、同じ run を再開する        |
| `grade prune` | 廃止・改名した文書の評価の記録を一覧し、確かめてから消す |

次のコマンドは `grade run`・runner・job・orchestrator が部品として呼ぶ内部用のコマンドです。help の一覧には表示しませんが、呼び出しは従来どおり動きます。

| コマンド                 | 用途                                                           |
| ------------------------ | -------------------------------------------------------------- |
| `grade plan`             | 1文書ごとに executor / reporter の評価 plan を保存する         |
| `grade apply`            | executor の申告を GradeSubmission へ機械変換して正本を反映する |
| `grade translation-plan` | 英語の正本の finding から日本語表示用の翻訳 plan を作る        |
| `grade localize`         | 訳文を件別検証し、合格した finding の `message_ja` を更新する  |
| `grade validate`         | サイドカーの内容ハッシュと finding 件数を検証する              |
| `grade result`           | 保存済み grade result を文書のパスで表示する                   |
| `grade state`            | 文書ごとの pipeline state を表示・記録する（`--exhausted`）    |

設定の `output_locale` を `en` にすると、CLI が付ける指摘（構造の検査、`_TODO_` などの残り、大きさの指標）の文と、`grade run --kata` の結果の一覧を英語で書きます（[[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]]）。サイドカーの項目名と値の形は変わりません。採点者への指示（plan）も同じ言語で書き、判定の根拠と指摘の文をその言語で書くよう求めます。すでにある結果の文は、次に採点したときに切り替わります。大きさの指標の指摘は、どちらの言語で書いた記録でも前回の結果として読みます。

### 1.1. 対象の選択

`grade list`・`grade run` などの対象選択は、`--path`・`--kata` を指定せずにカタログ（`--target deliverable`）または `docs/ja/specdojo/` の型（`--target kata`。`base_path` が `docs/<locale>/projects/` の下なら `docs/<locale>/specdojo/` を優先）から探した対象が 0 件の場合、終了コード 1 で停止します。カタログのパスが解決しない、宣言したリポジトリが手元に無いなどの設定の誤りを、評価する文書が無い成功と区別するためです。`--changed-only` などの絞り込みで 0 件になる場合は従来どおり成功です。カタログから探すときは、SpecDojo のメタ情報（frontmatter の `specdojo:`）を持たない文書（カタログに載せた `.github/instructions/*.md` など）を `grade: skipped <path>: ...` と標準エラーに出して飛ばし、残りを選びます。絞り込みに使う grade の結果が読めない文書も、同じ形で理由を出して飛ばします。飛ばした文書があれば、最後に件数を出します。`--path` で明示した場合は従来どおりエラーで止まります。読めないカタログ（YAML が壊れている、`groups` が無い）があれば、件数・ファイル名・理由を出して終了コード 1 で止まります。対象や完了条件が欠けたまま評価しないためです。

宣言済み `project.repos` 配下の文書は、プロジェクトリポジトリから `../product/docs/document.md` のように指定できます。宣言外のリポジトリや symlink による範囲外への参照は拒否します。

`--kata <name>` は `--target kata` 専用で、繰り返し指定できます。指定するのは型の名前（rulebook の接頭辞。`pjr`・`sld` など）で、完全に一致するものだけを選びます。途中までの文字列による前方一致はしません。指定した型ごとに、対応する rulebook と sample の組を 1 回の実行で順に評価します。`--kind` を一緒に指定すると、その種類（`rulebook` / `recipe` / `sample` / `template`）だけを評価し、`all` は 4 種類すべてを評価します。recipe と template は rulebook の frontmatter 宣言（なければ `<名前>-recipe` などのファイル名）で解決し、型に無い種類（`not-needed` など）は評価せず、標準エラーにその旨を出します。存在しない型の名前は実行前にまとめてエラーにします。1 つの型の失敗や rate limit で残りの型をスキップせず、終了時に型ごとの結果（完了・失敗・未実行）を一覧表示します。完了と失敗が混在すると終了コード 2、rate limit に当たった場合は終了コード 75 を返します。`--path` とは併用できません。

`--target` は `kata` または `deliverable` です。`--path` は繰り返し指定でき、明示した文書だけを対象にします。ただし、パス要素に `generated` を含む生成文書と `trash` を含む退避済み文書は自動探索から除外し、`--path` で明示した場合も入力エラーとして拒否します。`--changed-only` は grade result サイドカーの `content_hash` と現在の成果物ファイル全体の SHA-256 を比較します。`grade apply` はサイドカーだけを更新するため、評価結果の書き込み自体で成果物が変更扱いになることはありません。

文書自身の状態（Markdown の frontmatter の `specdojo.status`、YAML のトップレベルまたは `x-spec-meta.status`）だけが `draft`・`ready`・`deprecated` の間で変わった場合は、変更に数えず、以前の評価を使います。`kata confirm`・成果物の確定・手での変更に共通で、既存のサイドカーを書き換える必要はありません。`content_hash` の形式は従来どおりで、比較時に状態の値だけを置き換えて照合します。本文、ほかのメタ情報、雛形や項目内の `status`、コメント・書式の変更は従来どおり検出します。この比較は `--unreviewed`、結果の検査、review 前の再利用、一覧・集計にも適用します。ファイル単位の突き合わせ先・依存先・rulebook・書き方の標準も、状態だけの変更では採点し直しません。カタログ項目と schedule ディレクトリの集約ハッシュは従来どおり比較し、非推奨の文書を選択から除く規則も変わりません。

`--target kata` では、`status: deprecated` の文書（YAML の型を含む）を、`--path` か `--kata` で名指ししない限り選びません。非推奨の型は手本に使わず、直さないためです。`--kind` や `--changed-only`・`--verdict` などの絞り込みだけの指定は、名指しに当たりません。外した文書があれば、絞り込みの前の件数と名指しの方法を標準エラーに 1 行で出します。非推奨の文書を外して 0 件になる場合は成功です。

`--changed-only` は、対象文書の本文が変わった文書に加えて、突き合わせ先が変わった文書も選びます。突き合わせ先は、対象文書に適用される継続評価の観点が `comparison_sources` で宣言したものです。`grade apply` は評価時点の突き合わせ先の SHA-256 をサイドカーの `source_hashes` へ記録し、`--changed-only` は記録と現在の値が 1 つでも異なる文書を選びます。宣言できる突き合わせ先と、`source_hashes` のキーは次のとおりです。

| `comparison_sources` の値 | `source_hashes` のキー   | hash の対象                                           |
| ------------------------- | ------------------------ | ----------------------------------------------------- |
| `catalog-entry`           | `catalog-entry`          | 成果物カタログのうち対象文書自身の項目                |
| `dependencies`            | `dependency:<local_id>`  | `depends_on` のうちカタログの評価できる成果物への依存 |
| `schedule`                | `schedule`               | `schedule_path` 配下のファイル（`generated` を除く）  |
| `members`                 | `members`                | `members_path` のファイル                             |
| `roles`                   | `roles`                  | `roles_path` のファイル                               |
| `deliverable:<local_id>`  | `deliverable:<local_id>` | 指定したカタログ成果物のファイル                      |

`--changed-only` が検出しないものは次のとおりです。これらの変更で評価を更新する場合は、`--path` で対象を明示するか、フィルタなしの全件再評価を実行します。

- 観点の `check` や `comparison_sources` に宣言していない文書の変更。
- 評価に使うルーブリックや観点定義そのものの変更。rulebook の変更は `--rulebook-changed`、ルーブリックの版の変更は `--rubric-outdated` が扱います。`grade apply` は、文書に適用される観点とルーブリックの SHA-256 も `source_hashes` の `viewpoints` に記録しますが、`grade list` の判定には使わず、review の前の鮮度の判定（[[specdojo:review-guide|レビューガイド]]）だけが使います。
- 書き方の標準（`<type>-authoring-standard.md`）の変更。guide などは `rulebook` を宣言しないため、`--rulebook-changed` も選びません。`--standard-changed` が扱います。
- 生成物（`generated`）の変更。生成物は生成元の変更として検出します。

`source_hashes` を持たないサイドカー（突き合わせ先の記録を導入する前の評価）は、突き合わせ先を宣言した観点が適用される場合に変更扱いとなり、次回の `--changed-only` で一度だけ選ばれます。

`--dependency-changed` は成果物だけを対象に、`depends_on` 先の現在の内容が `source_hashes` の `dependency:<local_id>` と異なる文書を選びます。依存先の評価日時は判定に使わないため、依存先を再評価しただけでは選びません。`grade apply` は突き合わせ先の宣言に関係なく、成果物の依存先の hash を記録します。

`--rulebook-changed` は、frontmatter の `rulebook` で宣言した rulebook の内容が、評価の後に変わった文書を選びます。`grade apply` は評価の時点の rulebook の SHA-256 をサイドカーの `source_hashes` の `rulebook` に記録し、今の内容と比べます。rulebook を再評価しただけでは選びません。rulebook は、利用リポジトリのもの、なければ宣言した本体のリポジトリのものを使い、npm package に同梱した rulebook は対象にしません。どちらのリポジトリでも、`base_path` が `docs/<locale>/projects/` の下なら `docs/<locale>/specdojo/` を `docs/ja/specdojo/` より優先します。記録のない結果（記録を始める前の評価）は、従来どおり rulebook の評価日時が文書の評価日時より新しければ選びます。記録した rulebook の SHA-256 は、`--changed-only` の判定には使いません。

`--doc-type <type>` は成果物だけを対象に、`specdojo.type` が指定した種類の文書だけを選びます。繰り返しかカンマ区切りで複数を指定でき、`status: deprecated` の文書は選びません。ほかの選択条件と AND で組み合わせ、たとえば `--doc-type guide,standard,reference,philosophy --changed-only` は、これらの種類のうち本文が変わった文書と評価の記録のない文書を、1 件ずつ `--path` で並べずに選びます。

`--standard-changed` は成果物だけを対象に、guide・philosophy・standard・reference のうち、評価の後に書き方の標準（利用リポジトリ、なければ宣言した本体のリポジトリの `docs/ja/specdojo/standards/<type>-authoring-standard.md`。`base_path` が `docs/<locale>/projects/` の下なら、`--rulebook-changed` と同じく `docs/<locale>/specdojo/` を優先）の内容が変わった文書を選びます。`grade apply` はこれらの種類の文書で、評価の時点の標準の SHA-256 をサイドカーの `source_hashes` の `authoring-standard` に記録します。記録のない結果（記録を始める前の評価）は鮮度を確かめられないため、初回は変更として選びます。評価の記録のない文書、非推奨の文書、標準そのもの（自身の変更は `--changed-only` が扱います）は選びません。記録した標準の SHA-256 は、`--changed-only` の判定には使いません。

`--rubric-outdated` は、grade result サイドカーの `rubric` が、解決済みの観点定義にある `grade_rubric.id`（既定は `grade-rubric-v3`）と異なる文書を選びます。`rubric` が空の結果は、どの版で付けたか確かめられないため旧版として選びます。サイドカーがない文書は選ばず、`--ungraded` が扱います。そのため `--ungraded` との併用は入力エラーです。版の異なる結果は category と観点の構成が違い、score を比べられません。ルーブリックを改めたときは、この条件で旧版の結果を列挙して評価し直します。`grade list --rubric-outdated` の出力行数が、旧版の結果が残る文書の件数です。観点定義に `grade_rubric.id` がない場合は入力エラーとして終了します。

保存済みの判定結果では、`--verdict <pass|needs-work|fail>` で最新 verdict、`--min-score <score>` で総合 score が指定値以上、`--max-findings <count>` で全 severity の finding 合計が指定件数以下の文書に絞れます。score は 0 から 100 の整数で指定します。`--ungraded` は grade result サイドカーが存在しない文書だけ、`--incomplete` は同じ本文に対する設定済み段数の評価が未完了で連続失敗上限に達していない文書だけを選びます。`--unreviewed` は schedule タスクが割り当てられていない文書のうち、未評価または grade result サイドカーの `content_hash` が現在の内容と一致しない文書だけを選びます。schedule は設定の `schedule_path` から読みます。schedule がなければ割り当てなしとして扱い、読めない schedule があればファイル名と理由を出して止まります。複数の選択条件は AND で適用され、`--path` や `--changed-only` とも併用できます。保存済み grade を前提とする `--verdict`、`--min-score`、`--max-findings` のいずれかと `--ungraded` の併用は入力エラーです。`grade list` はこの選択規則を plan の生成や文書更新なしで利用するための機械可読な入口で、標準出力にはリポジトリ相対パスだけを辞書順で出力します。

`grade list` と `grade run` は、次のオプションで条件の和集合と件数の上限を指定できます。同じ指定なら、両者は同じ文書を選びます。変更済み・未評価・段未完了・旧 rubric をまとめて選ぶ定期の再評価は、この指定で 1 回の呼び出しにできます。

| オプション        | 動き                                                                                                                                                                                                                                                                        |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--any`           | `--changed-only`・`--dependency-changed`・`--rulebook-changed`・`--unreviewed`・`--ungraded`・`--incomplete`・`--rubric-outdated`・`--standard-changed` のうち、指定した条件のどれかに当たる文書を選びます。条件を 1 つも指定しなければ、範囲の全件を選びます               |
| `--exhausted`     | `--any` と一緒に指定し、連続失敗の上限に達した文書（`grade state --exhausted` が返す文書）も選択に加えます。`grade list` はほかの文書と同じ形で出力します。`grade run` は評価せずに `retry exhausted: <path>` と報告し、終了コードを変えません。`--kata` とは併用できません |
| `--limit <count>` | 選択の先頭から指定した件数までに絞ります。0 は上限なしです。`--exhausted` で加わった文書も件数に数えます                                                                                                                                                                    |

- `--any` でも、`--path`・`--kata`・`--kind`・`--doc-type` は範囲の指定として働き、その範囲の中で和集合を取ります。`--verdict`・`--min-score`・`--max-findings` との併用は入力エラーです。`--ungraded` と `--rubric-outdated` は、`--any` を付けたときだけ併用できます。
- `--any` の並びは、出力するパスのバイト順（`LC_ALL=C sort` と同じ）です。宣言したリポジトリの文書（`../<repo>/...`）は、本リポジトリの `docs/...` より前に並びます。`--limit` はこの並びに適用します。
- `--exhausted` は、`--path` も `--doc-type` も指定しないとき、非推奨の型など自動では選ばない文書も、上限に達していれば加えます。
- `--kata` を指定した `grade list` では、`--limit` は入力エラーです。`grade run` は `--kata` で指定した型をすべて評価し、`--limit` を適用しません。

### 1.2. grade list

```bash
specdojo grade list --target kata --changed-only --project prj-0001
specdojo grade list --target deliverable --changed-only --project prj-0001
# 書き方の標準が変わった guide などを数える
specdojo grade list --target deliverable --standard-changed --project prj-0001 | wc -l
# 現在の rubric 以外で付けた結果が残る文書を数える
specdojo grade list --target kata --rubric-outdated --project prj-0001 | wc -l
# 変更済み・未評価・段未完了・旧 rubric のどれかに当たる型と、連続失敗の上限に達した型を、最大 15 件選ぶ
specdojo grade list --target kata --project prj-0001 \
  --any --changed-only --ungraded --incomplete --rubric-outdated --exhausted --limit 15
```

### 1.3. grade run

`grade run` は npm package から利用でき、`list` と同じ対象選択、文書ごとの plan 生成、agent 実行、marker の機械変換と `apply` を単段で実行します。成果物を `--target deliverable` で評価するには、対象 project に `catalog_path` を設定する必要があります。`viewpoints_path` 未設定時は同梱の `specdojo:pm-review-viewpoints` を使います。

`--parallel <n>` は同時に評価する文書数の上限です。`--by <nickname>` を繰り返すと、指定順に worker へ評価役を割り当て、空いた worker が次の未完了文書を受け取ります。同じ nickname の繰り返しで枠数を指定できます。`--parallel` を省くと `--by` の指定数（指定がなければ 1）を使います。`--parallel` が指定数より大きい場合は評価役の並びを繰り返して割り当て、小さい場合は開始前にエラーにします。評価役未指定時は自動選択した評価役を各 worker に割り当てます。たとえば次は claude 3・codex 1・agy 1 の 5 枠です（nickname は実際の名簿に合わせます）。

```bash
specdojo grade run --target kata --run-id mixed-graders --parallel 5 \
  --by claude-grader --by claude-grader --by claude-grader \
  --by codex-grader --by agy-grader
```

並べるのは agent の評価です。結果・完了条件・再試行状態の反映と commit は直列に行い、project の `grade/generated/run.lock` は run 全体を保護します。別の run は引き続き busy になり、`--if-busy wait` で待てます。`.specdojo/exec-defaults.yaml` の `providers.<provider>.max_concurrency` は nickname をまたいで適用し、上限を超える worker は空き枠を待ちます。fallback の評価役にも同じ上限を適用します。たとえば agy の上限が 1 のとき、agy を 2 枠指定しても同時には 1 件だけ評価します。上限の設定を変更する必要はありません。

`grade run` は、完了した文書と失敗した文書が混在すると終了コード 2、完了した文書がなく失敗した場合は 1 で終わります。agent が rate limit を返した場合は、新しい文書の評価を止め、評価中の他の文書の結果を取り込んでから終了コード 75 で止まり、同じ `--run-id` の再実行で再開します。`--fallback-by <nickname>` を指定すると、`--by`（未指定時は自動選択）の評価者が rate limit になった時点で、同じ run ID のまま、その worker の当該文書と以後の文書を代わりの評価者で続けます。他の worker の評価役は変わりません。代わりの評価者は有効な executor の member で、指定したすべての元の評価者と異なる必要があり、違反や不明な nickname はエラーです。代わりの評価者も rate limit になった場合は、新しい評価を止め、評価中の他の文書の結果を取り込んで終了コード 75 で止めます。`--kata` を指定した run は従来どおり他の文書の評価を続け、最後に 75 を返します。どの評価者が評価したかは、grade の結果の `graded_by` と run 記録（`run.json`）の文書ごとの `actor` に残ります。`exec-defaults.yaml` からの既定は引かず、明示指定のみです。`--target kata --reference-per-kind` は、各文書を同じ種別の `prj-overview-<種別>` 文書と比較します（`--reference` とは併用できません）。定期の job（`job-grade-kata`・`job-grade-deliverable`）はこの経路で評価します。

複数対象は、指定した並列数で executor plan を処理し、executor 応答を保存してから直列に `grade apply --path <document> --analysis-from <executor-output>` 相当の処理で反映します。`grade run` がこの連携を担い、後続文書が失敗しても適用済みの grade を保持します。部品ごとに実行する場合は、`agent run` で起動した agent の応答の保存と受け渡しを呼び出し側が担います。保存済み executor plan は `exec trial` などで同じ入力を複数 agent へ渡す用途にも利用できます。

```bash
specdojo grade run --target kata --kind rulebook --run-id quality-check --dry-run
specdojo grade run --target kata --path <document.md> --run-id quality-check --by <executor-nickname>
# rate limit のときに代わりの評価者へ切り替える
specdojo grade run --target kata --path <document.md> --run-id quality-check --by <executor-nickname> --fallback-by <fallback-nickname>
# 型の名前の一覧を指定し、rulebook と sample の組をまとめて順に評価する
specdojo grade run --target kata --kata pjr --kata sld --run-id kata-batch
# 同じコマンドを再実行すると完了済み文書を飛ばし、未完了文書から再開する
specdojo grade run --target deliverable --project prj-0001 --changed-only --run-id deliverable-check
# guide などのうち本文が変わったものと未評価のものを、最大 10 件評価する
specdojo grade run --target deliverable --project prj-0001 --run-id framework-docs \
  --doc-type guide,standard,reference,philosophy --changed-only --limit 10
# 変更済み・未評価・段未完了・旧 rubric のどれかに当たる成果物を最大 10 件評価し、上限に達した成果物は報告だけにする
specdojo grade run --target deliverable --project prj-0001 --run-id nightly-recheck \
  --any --changed-only --ungraded --incomplete --rubric-outdated --exhausted --limit 10
```

#### 1.3.1. 評価の実行と再開（grade run）

`grade run` の `--run-id` は必須です。選択文書と完了状況を `execution_path/grade/generated/runs/<run-id>/run.json` へ保存し、同じ引数での再実行では完了済み文書を再適用しません。選択は初回に固定するため、`--changed-only` で実行中に文書が選択から外れても再開できます。対象内容、観点、完了条件、突き合わせ先、引数が変わった場合や保存済み結果が置き換わった場合は、新しい run ID を使います。再開時は `--by` を変えずに `--parallel` だけを変更できます（評価役の指定数以上に限ります）。`--work-dir` で保存先を変更できます。`--limit` は初回の選択件数を制限します。`--exhausted` で報告する文書も初回に固定し、再実行のたびに報告します。`--any` で評価する文書がないときは `grade run: no documents to grade run_id=<run-id>` と出し、終了コード 0 で終わります。

`--isolate-pipeline-state` は、文書別の再試行状態を共有の `<execution_path>/grade/pipeline/` から run 保存先の `pipeline/` へ分離します。`--work-dir` を併用すればその配下になります。再開判定では共有 state を使わず、連続失敗回数と再試行上限も run 内だけで管理し、共有 state の更新・削除は行いません。同じ引数と run ID なら失敗段から再開し、成功後は自分の state だけを削除します。Schedule の review 前の grade はこのオプションを常に指定し、他 run の checkpoint を失敗状態の更新で変更しません。分離した状態は `grade state --exhausted` や `grade list --incomplete` の共有状態一覧には含めません。正本の評価結果と完了条件詳細の保存先、および project 単位の grade 排他制御は変わりません。

`--by` を省略すると、名簿の有効な review executor を既存の priority 規則で選びます。該当しなければ旧形式の review agent を選びます。`exec-defaults.yaml` に `auto_select_providers` があれば、並んでいる provider の agent だけから選びます。別名で指定してもサイドカーの `graded_by` と run 記録には実体名を残します。`--exec-defaults` で起動設定を引き継げます。旧 `--stage-1-executor` は `--by` の非推奨の別名です。この版では受け付け、標準エラーに `--by` への置き換え例を出します。両方を指定するとエラーで止まります。`--dry-run` は選択と actor を表示し、agent の起動とファイル更新を行いません。同一 project の grade 実行は排他制御します。

`--path` で指定した文書は、agent を起動する前に `--target` を確かめます。次のどちらかに当たると標準エラーに警告を出し、評価は続けます（`--dry-run` でも警告します）。両方に当たる文書には、前回との違いだけを示します。

- 前回の評価結果の `target` が今回の `--target` と違う。警告には前回と今回の種類を示します。前回の結果がない文書は、この条件では警告しません。
- `--target kata` で、`specdojo.type` が `guide`・`philosophy`・`standard`・`reference` の文書を指定した。`rulebooks`・`recipes`・`samples`・`templates` の下の文書は除きます。

型の置き場にある文書を `--target deliverable` で評価しても、2 つ目の条件に当たる警告は出しません。sample などは成果物カタログに載せて成果物として評価することがあるためです。

`grade run` は agent を起動する前に、評価役と、文書を書いた agent を照合します。書いた agent は、`<execution_path>/runs/` の実行記録（executor の evidence）のうち、その文書を最後に変更して成功した記録から特定します。同じ主体とは名簿の同じ agent のことで、別名は実体の agent とみなし、モデルだけの一致は同じ主体としません。一致すると標準エラーに警告を出して評価を続け、サイドカーの `editor_match`（`editor` と、その exec の `run_id`）に残します。`.specdojo/exec-defaults.yaml` の `run.grade_same_agent` を `stop` にすると、評価役（`--fallback-by` を含む）のいずれかが一致するとき、どの agent も起動せずに、文書と agent を示して終了コード 1 で終わります。その場合は別の `--by` で流し直します。`--dry-run` は一致を表示するだけで止まりません。

人が書いた文書、実行記録のない文書、名簿にない agent が書いた文書は照合しません。実行記録に残らない手作業の編集は判定に入らないため、agent の編集の後に人が直した文書は、記録上の最後の agent と照合します。

`--if-busy fail|wait` は同一 project の grade が実行中の場合の動作を指定します。省略時と `fail` は即時エラー、`wait` は既存 run の lock 解放を待って実行します。待機方針は同じ run ID の再開条件に含めません。Schedule の review 前の grade は `wait` を指定します。

`--commit` は、文書ごとに今回書いた結果と criteria、および完了時に削除したその文書の追跡済み pipeline JSON を同じ commit に含めます。追跡されていない JSON の削除は commit 対象になりません。評価 agent の実行後に登録簿の記帳・run の統合と同じ project の lifecycle 枠を取り、取得待ちの間に評価対象が変わっていないことを確認してから反映・commit・hook の完了まで保持します。別の文書の pipeline JSON や、ほかの stage 済み変更は commit に含めません。省略時は従来どおり作業ツリーへの反映だけです。同じ run ID の再開時にも追加でき、未 commit の結果と削除を評価し直さず記録します。hook などで commit が失敗した場合は、書いた結果と criteria を作業ツリーに残し、今回の stage を外して、同じ run ID で再開できます。生成された plan・応答や、残っている再試行 state はこの commit に含めません。`--dry-run` との併用では commit も行いません。

件名は `chore(grade): record <run-id>` です。Conventional Commits の `chore` type を使うため、利用先で commitlint の標準設定（`@commitlint/config-conventional`）を使っている場合も、独自の `grade` type を追加する必要はありません。

```bash
specdojo grade run --target deliverable --project prj-0001 --path <document.md> --run-id quality-check --commit
```

#### 1.3.2. 前回の指摘の扱い

再評価では、前回の指摘を plan で示し、残っているものを同じ文で再掲させます（示す内容は「grade plan」を参照）。`grade run` は、再掲された指摘を次のように確かめます。

| 再掲の状態                                 | 扱い                                                                                                             |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `QUOTE` の引用が今の本文にある             | 同じ文で引き継ぐ。severity が前回より軽ければ前回値へ戻し、対応する viewpoint level を severity 上限まで補正する |
| `QUOTE` がない、または引用が今の本文にない | 今回の結果に入れない。外した指摘ごとの理由と件数を標準エラーに警告する                                           |
| 指摘の 9 割以上（5 件以上のとき）が再掲    | 標準エラーに警告する。指摘・verdict・score は変えない                                                            |

- 再掲とみなすのは、前回の正本の `message` と `message_ja` のどちらかに一致する finding です。日本語で再掲された指摘はその日本語が新しい正本になり、英語の正本は再評価のたびに日本語へ移ります。
- 行番号だけの再掲は、本文を読んだかを確かめられないため、根拠のない再掲として外します。前回にない新しい指摘は、引用がなくても外しません。
- 指摘の一部を外した観点の level は、次の項の要再確認に当たらなければ、外した指摘が下げていた分だけ、残った指摘の severity 上限まで戻します。外した件数が多い結果は、`pass` でもそのまま信じず、別の評価者で評価し直してください。
- 指摘がすべて外れた観点は、根拠が消えただけで直ったとは言えないため、「要再確認」として残します（後述）。一部だけが外れた観点も、残った指摘より level を低く抑える重い指摘が外れたときは、同じく要再確認とし、level を外す前の値のまま保ちます。
- 確かめられるのは引用が本文にあることまでです。引用した行と指摘の中身が合うかは判定しないため、警告が出たときは本文と照らします。
- 件数は grade result の `previous_findings` に残ります。`shown` は示した前回の指摘、`restated` は同じ文の再掲（外したものを含む）、`dropped` は外した再掲の件数です。観点が適用外のため示さなかった前回の指摘があれば、`not_applicable` に観点ごとの件数を残します。どちらの指摘もなければ記録しません。

要再確認の観点は、grade result の `recheck` に、外す前の `level` と、外した指摘の `severity`・`reason`（`no-quote` は引用なし、`quote-not-found` は引用が本文にない）・`message` を記録します。外した指摘は `findings` と `finding_counts` に数えません。

- level は外す前の値のまま保つため、外れたことで score は上がりません。verdict も、外した指摘が残っていた場合より良くしません（`blocker` があれば `fail`、`major` があれば `pass` にしない）。`minor` と `note` だけなら score しだいで `pass` になりますが、`evidence_baseline` は更新しません。
- 要再確認は、前回の指摘を示さない評価が済むと消えます。`--without-previous-findings` を付けた評価のほか、前回の結果に示す指摘が残っていない評価も当たります。前回の指摘を示した評価では、外す前の level とともに引き継ぎます。
- 要再確認の観点と評価し直すコマンドは、`grade run` と `grade list` の標準エラー、dashboard の「Grade」、review plan、文書サイトの grade の要約に出ます。`grade run` の標準出力の `graded:` の行には `recheck=<観点>` が付きます。
- `recheck` は任意の項目で、ない以前の結果もそのまま読めます。以前の版で level 4 になった観点を、さかのぼって要再確認にはしません。

`--without-previous-findings` は、前回の指摘を示さずに評価します。前回の誤った指摘を引きずっていると疑うときや、評価者を変えて独立に見直すときに使います。plan は初めての評価と同じになり、たまたま同じ文の指摘が出ても severity の引き継ぎ・根拠の確認・警告をしません（`shown` は 0）。付けて始めた run は、再開のときも付けます。

```bash
specdojo grade run --target kata --path <document.md> --run-id independent-check \
  --by <executor-nickname> --without-previous-findings
```

#### 1.3.3. 実行場所と中断

`grade run` の実行場所は、`exec run --register` と同じく `--worktree` / `--in-place` で選びます。どちらも付けないときは `.specdojo/exec-defaults.yaml` の `run.grade_execution`（`worktree` / `in-place`）に従い、未設定時は従来どおり `in-place` です。同時指定はエラーになります。`--dry-run` は選んだ実行場所を `[dry-run] execution=<mode>` で表示し、worktree を作りません。

worktree のときは、現在のブランチから `exec/<project-id>-grade-<run-id>` の worktree を `run.worktree_base` 配下に作り（同じ run ID の再開では残っている worktree を使います）、その中で評価します。`--commit` の有無にかかわらず、文書ごとの結果・criteria・pipeline の記録を worktree のブランチへ commit します。commit しないと worktree を消したときに結果が失われるためです。run の最後に、ブランチの commit を 1 件に畳んで現在のブランチへ 1 回で取り込みます。件名は `chore(grade): record <run-id> (<件数> documents)` で、本文に評価した文書の一覧（20 件を超える分は件数だけ）を書きます。現在のブランチが worktree を作った時点から進んでいなければ fast-forward、進んでいれば同じメッセージの `--no-ff` merge です。流している間、現在の作業ツリーには Git の管理外の run 記録（`run.json` など）と lock 以外を書きません。

途中で止まった場合（agent の失敗・連続失敗の上限・rate limit・中断の合図）も、済んだ文書の分を取り込んでから元の終了コードで止まり、失敗した文書の pipeline の記録も同じ取り込みに含めます。取り込みの後は worktree とブランチを消し、run 記録を現在の作業ツリーに写すため、同じ `--run-id` の再実行で残りから再開できます。統合先で同じ結果が先に変わっていて取り込めない場合や、process が強制終了された場合は、取り込まずに worktree を残します。前者は残した worktree とブランチ、片付けのコマンド（`git worktree remove --force <path> && git branch -D <branch>`）を標準エラーに出して終了コード 1 で止まります。原因を解いてから同じ `--run-id` で再実行すると、残した worktree から取り込みます。

`grade run` は、worktree・in-place のどちらでも、`exec stop`・SIGINT・SIGTERM を受けると新しい文書の評価を止め、評価中のすべての agent と provider の空き枠待ちを中断します。終わった評価の結果は直列に反映・統合してから終了コード 76 で止まります。残りと評価途中の文書は同じ `--run-id` の再実行で続け、完了済み文書は評価し直しません。

| 合図                                     | 走っている評価                                                                      |
| ---------------------------------------- | ----------------------------------------------------------------------------------- |
| `exec stop --grade <run-id> --msg ...`   | 評価中の agent と空き枠待ちを中断し、完了した結果を取り込む                         |
| `exec stop --queue <queue-id> --msg ...` | 同上。予約の列の段として流れているときに届く                                        |
| SIGINT・SIGTERM（1 回目）                | agent の process group を止め、その文書は結果を残さず、再開のときに最初から評価する |
| SIGINT・SIGTERM（2 回目）                | 直ちに 130・143 で終わる。取り込みの途中なら、取り込みを終えてから終わる            |

- 止まった理由と済んだ文書の数は、worktree では取り込みの commit の本文（`Stopped by <理由>` と `Graded <n>, remaining <m>`）に書きます。in-place では `<execution_path>/exec/stops/<日時>-grade-<run-id>.json`（`stopped_by: grade-run`・`graded_documents`・`remaining_documents`）に残します。予約の列への指示は列の runner が記録します。
- project 全体（`exec stop --msg`）と `--track` の指示は `exec run --auto`・`exec cycle` 向けで、`grade run` は止めません。

夜の列で複数の文書を評価するときは、文書ごとに `grade run` を並べず、`--path` を繰り返して 1 回の run で流します。

```bash
specdojo grade run --target kata --worktree --run-id bps-nightly \
  --path docs/ja/specdojo/rulebooks/bps-rulebook.md \
  --path docs/ja/specdojo/samples/bps-sample.md
```

ネイティブ経路の対応範囲は次のとおりです。

- `--stages 1` と機械 reporter を扱います。開発用シェルの実験的な 3 段構成は CLI の対象外です。
- `--reference` と `--embed-documents` は plan に反映し、`--kind` は kata の `rulebook` / `recipe` / `sample` / `template` / `all`（既定）を選びます。
- 翻訳の段を持ちません。finding は日本語の正本で書かれるため通常は翻訳が要らず、旧結果の英語の正本が再掲された場合だけ、必要に応じて `translation-plan` / `localize` で表示用の `message_ja` を作ります。

失敗した文書と理由は run 記録に残し、`--max-stage-failures`（既定 3）に達するまでは未完了段を再開できます。終了コードは、「grade run」の、完了した文書と失敗した文書が混在するときの説明を参照してください。

agent の出力が読み取れなかった（`$analysis` の marker の誤りなど、出力の形の崩れ）ときは、その文書だけを同じ評価者でその場で 1 回やり直します。

- 回数は 1 回に固定で、設定はありません。やり直しても読み取れなければ、1 回の失敗として数えます。
- やり直したことと最初の崩れの 1 行は、ログ（`grade run: retry <path> (1/1) after unreadable output from <actor>: <reason>`）と run 記録の文書ごとの `retries` に残り、最初の出力は段のディレクトリの `executor-output.attempt-1.txt` に残ります。
- 読み取れた出力の観点の誤り（`unknown or non-applicable viewpoint` など）、agent の失敗・時間切れ・rate limit はやり直しません。
- `--worktree`・`--in-place` のどちらでも同じです。`--parallel` ではその worker だけがやり直し、ほかの文書の評価は続きます。

### 1.4. grade plan

`grade plan` は対象ごとに executor plan と reporter plan の2ファイルを生成し、既定では `<execution_path>/grade/generated/plans/<target>/` へ保存します。`generated/` 配下は再生成可能な派生生成物の置き場で、git 管理と文書索引の対象外です。`--out <directory>` で保存先を変更できます。ファイル名は対象パスから決定され、同じ対象の再生成は同じファイルを上書きするため履歴を増やしません。executor plan は評価対象を1件だけリポジトリ相対パスで示し、Kata の `rulebook` / `recipe` / `sample` / `template` 参照と逆参照から解決した対応文書も参考資料のパスとして列挙します。評価対象の `specdojo.type` が `guide` / `philosophy` / `standard` / `reference` の場合は、`--standard-changed` と同じ順に探した `<type>-authoring-standard.md` を参考資料に加え、章構成・記述・Frontmatter・禁止事項の物差しとして使うよう executor に指示します。標準そのものを評価する場合は自身を加えません。どこにも標準がない場合は加えません。`--random-reference` を指定した場合は、同じ種別で `status: ready` の別文書から良い実例を1件無作為に選び、記載水準を比較するリファレンスとして記録します。Kata は同じ rulebook / recipe / sample / template 種別、成果物は同じ `specdojo.type` を候補範囲とします。実例は評価対象ではなく、`ready` も品質保証ではありません。再生成のたびに候補集合から選び直すため、同じ対象の plan でも実例だけが変わることがあります。`--random-reference` も `--reference` も指定しなければリファレンスは付けません。reporter plan は対象の固定 facts と GradeSubmission テンプレートだけを持ち、評価資料は持ちません。既定の pipeline は reporter plan を使わず、LLM reporter を明示指定して書き写しの精度を比較する場合にだけ使います。

既定では対象・参考資料・実例の本文を plan に埋め込みません。`--embed-documents` を指定した場合だけ、executor plan の「埋め込み資料」へ plan 生成時点の内容を格納します。Markdown の Frontmatter は行番号の対象外として本文と分離し、本文には Frontmatter を除く1始まりの行番号を付けます。この番号は finding の `line` と同じ基準で、通常は H1 が1行目です。埋め込み部分の上限は100,000文字です。評価対象・参考資料・実例を行番号付きで描画した合計が上限を超える場合は、CLI が警告し、当該 plan だけをパス参照へフォールバックします。上限内では、executor にファイル読み取りツールと検索ツールを使わず、埋め込み資料だけで判定するよう指示します。埋め込みは plan のサイズ増加と対象更新時の陳腐化を伴うため、既定値はパス参照のままです。

成果物の plan は、成果物カタログの `done_criteria` を `DC-001` から順に列挙し、条件文、担当 Role code、viewpoint を executor へ渡します。executor は各条件を `satisfied` / `unsatisfied` として score とは独立に申告し、`grade apply` はその判定と不足理由を `[DONE_CRITERIA]` ブロックからそのまま GradeSubmission の `done_criteria` へ変換します。`grade apply --target deliverable` は過不足を検証し、grade result サイドカーの要約と `<execution_path>/grade/criteria/` の詳細 YAML を同時に更新します。詳細は成果物ごとに1ファイルで、再評価では同じファイルを上書きします。文書を移した後は「文書の場所が変わったとき」のとおり扱います。

再評価時は、grade result サイドカーの `findings[]` から `rule`、`severity`、`line`、`message` を前回の指摘として plan へ含めます。

- `line` は、記録した文を今の本文から探し直した位置です。その行の文は示しません。示すと、本文を読まずに引用へ写せるためです。見つからない指摘は `line` を示さず、`location: changed-after-previous-grade` と前回の時点の文（`previous_anchor`）を示します。
- `message` には表示用の `message_ja` があればそれを、なければ正本の `message` を示します。英語を正本にした旧記録は、日本語訳があれば日本語で示されます。
- 前回の level、score、verdict や解消履歴は plan に引き継ぎません。
- `--target kata` では、旧い機械的な検査が `_ASSUMPTION_` まで major にした指摘（message が「未解決の `_TODO_` / `_ASSUMPTION_` が残っています。」）を前回の指摘として示しません。`vp-qe-config-validity` の機械的な検査が付けた指摘は、どの対象でも示しません。現在も残る目印は、`grade apply` の検査が改めて指摘します。
- 示すのは、今回 agent が評価する観点の指摘だけです。今の文書に適用しない観点の指摘は除き、`grade plan`・`grade apply`・`grade run` が、観点・severity・`message` を標準エラーに警告します（`left out a previous finding`）。同じ文の指摘が別の観点で出ても、再掲とはみなしません。文書の構造など CLI が機械的に検査する観点の指摘も示しませんが、検査が改めて指摘するため警告しません。

agent は、前回の指摘を次のように扱います。返した再掲の確かめ方は「前回の指摘の扱い」を参照してください。

- 各指摘が現在も未解消かを確認し、未解消なら示された `message` を一字一句変えず（英語で示された場合も訳さず）、前回と同等以上の severity と、今の本文からの `QUOTE` を付けて今回の finding に含めます。
- 前回の問題が解消され、別の軽微な問題だけが残る場合は、新しい finding の `message` に引き下げの根拠を含めます。
- 前回の観点割り当てに判定を引きずられないよう各 viewpoint を現在の根拠から独立に評価し、前回指摘にない問題も検出します。

適用結果は最新サイドカーへ上書きされ、成果物本文は変更しません。

パス参照の executor は判定前に、plan が示す評価対象、すべての参考資料、選定された良い実例をファイル読み取りツールで全文読み、実行ログに各パスの読み取り操作を残します。埋め込みを使う executor は、plan に埋め込まれた同じ範囲だけを読みます。参考資料は成果物間整合、良い実例は章ごとの具体性・根拠の密度・過不足を比較する材料であり、どちらも評価対象にはしません。実例の表現や欠点を機械的に転用せず、rubric と viewpoint を最終的な判定基準にします。必要な資料を読み取れない場合は、内容を推測せず異常終了します。grade plan の Frontmatter と「このタスクで行うこと / 対象項目 / 進め方 / 完了手順 / 異常終了の条件」の章構成は exec plan に準拠します。`vp-qe-config-validity` の機械的な検査は、`--target deliverable` では本文に残る目印のうち書き手が埋めるべき抜けだけを major にし（次の「判断待ちの目印」）、`--target kata` では `_TODO_` だけを major にします。sample の標準が未確定の事項を `_ASSUMPTION_` / `_UNDECIDED_` で明示するよう求めるためです。どちらの対象でも、インラインコードとコードブロックの中の目印は記法の説明とみなし、数えません。

判断待ちの目印: `--target deliverable` の検査は、本文に残る目印を次のように分けます。書き方の正本は [[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] の「文脈の目印」です。

| 本文に残る目印                                                             | 採点での扱い                                                                                                  |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `_TODO_`                                                                   | `major`。行をまとめて 1 件の指摘にします                                                                      |
| 決める人か決める時機が書かれていない `_UNDECIDED_`・`_ASSUMPTION_`         | `major`。`_TODO_` と同じ 1 件の指摘にまとめ、足りない目印と行を示します                                       |
| 決める人と決める時機が書いてある `_UNDECIDED_`・`_ASSUMPTION_`（判断待ち） | 指摘にせず、score と verdict を下げません。grade result の `pending_decisions` に目印・行・本文の行を残します |

- この扱いは、文書の `status` が `draft` でも `ready` でも同じです。
- 判断待ちが残る文書は、`graded:` の行の `pending=<件数>`、`grade list` の標準エラーの `pending-decisions: <path>: <目印ごとの件数>; verdict=<verdict>`、dashboard の「Grade」、review plan に出ます。verdict が `pass` なら残りは判断だけで、`needs-work` なら直す指摘も残っています。
- `pending_decisions` は任意の項目で、判断待ちがない結果と、以前の結果にはありません。既存の結果は、次に採点したときに新しい扱いへ切り替わります。

executor plan は JSON 契約を持ちません。各 viewpoint を `[VIEWPOINT <id>]` と `[END VIEWPOINT]` で囲み、`LEVEL: <0-4>` と、必要な `FINDING <severity> line=<line>: <message>` を申告します。判定根拠と新しい finding の `message` は設定の `output_locale` の言語で記述し、固有名詞・識別子・引用は原文を保ってよいとします。marker 間の根拠と検討過程は自由記述です。この軽量な申告形式により、JSON を安定して生成できない agent でも分析を完了できます。

finding の `line` は、指摘の対象そのものの行です（対象の直前の行ではありません）。Markdown では Frontmatter とその直後の空行を除く本文の 1 始まり、YAML では元のファイルの 1 始まりで数えます。対象の行がない欠落の指摘は足すべき章の見出し（YAML では親のキー）の行、文書全体の指摘は H1（YAML では文書の `id`）の行を示します。

```bash
specdojo grade plan --target kata --changed-only --project prj-0001
# 評価対象・参考資料・比較リファレンスを plan へ埋め込む
specdojo grade plan --target kata --changed-only --embed-documents --project prj-0001
specdojo grade plan --target kata --verdict pass --min-score 96 --max-findings 1 --project prj-0001
specdojo grade plan --target kata --ungraded --project prj-0001
specdojo grade plan --target deliverable --changed-only --project prj-0001
```

### 1.5. grade apply

`FINDING` の次の行には、対象の行から写した短い引用を `QUOTE: <引用>` で申告します。引用は任意で、ない応答も受理します。ただし、前回の指摘の再掲は、引用がなければ結果に入れません。`grade apply` は引用を本文と照合し、次のとおり記録の `line` と `anchor`（その行の文）を決めます。

| 引用の照合の結果           | 記録する位置                                                                  |
| -------------------------- | ----------------------------------------------------------------------------- |
| 1 行だけにある             | その行。申告の `line` とずれていれば直す                                      |
| 複数の行にある             | 申告の `line` に最も近い行                                                    |
| 本文にない、または引用なし | 申告の `line`。引用が本文にない場合は標準エラー出力へ警告し、引用を記録しない |

申告の `line` が空行・表の罫線・コードの囲みのときは、同じ章の後ろにある最も近い内容のある行、なければ手前の内容のある行（章の見出しを含む）を記録します。照合できた引用は任意の項目 `quote` に残します。`quote` のない以前の記録もそのまま読めます。

`grade apply --analysis-from <executor-output>` を `--from` なしで実行すると、executor の最終応答の marker を解析して GradeSubmission を機械的に生成し、既存の GradeSubmission 検証を通してから反映します。LLM の reporter は起動しません。severity、line、引用、message、done_criteria の status と reason は申告のまま写し、level だけは severity 上限を超える場合に下方向へ補正します。書き写しの誤りや JSON の構文破損は起こりません。`--submission-out <path>` を指定すると、生成した GradeSubmission をリポジトリ内のパスへ保存します（`--dry-run` では保存しません）。判定主体は executor なので、`--by <executor-nickname>` が `.specdojo/agent-members.yaml` に存在する nickname を検証してサイドカーの `graded_by` へ記録します。

executor の応答が契約を満たさない場合は、従来の忠実性検証と同じ parse と検証の条件で拒否し、理由を `$analysis` で始まるパスとともにエラーへ示します。拒否する条件は、`VIEWPOINT` / `END VIEWPOINT` / `DONE_CRITERIA` の欠落・入れ子・重複、`LEVEL` の欠落・重複・書式不正、`FINDING` の書式不正、適用されない viewpoint や viewpoint の欠落・重複、level 3 以下で finding がないこと、done_criteria の欠落・重複・未知の ID、および不足内容のない `unsatisfied` です。severity 上限だけは拒否せず level を下げます。拒否された応答は変換し直しても結果が変わらないため、再試行は executor の再実行で行います。

marker 行の書式の軽微な揺れは、正規化して受理します。対象は、行頭の空白、ブロッククオート `>`、リスト記号（`-` / `*` / `+` と空白）、および marker・`LEVEL`・`FINDING`・`QUOTE`・`CAUSE`・`DC-NNN` の見出し部分を囲む `**` です。executor が Markdown として整形しても判定内容は同じであり、拒否して再実行する費用に見合わないためです。message と reason の本文は正規化せず、`**` などの装飾も含めてそのまま記録します。文中に埋もれた `FINDING` は申告とみなしません。行頭以外の位置を許すと、根拠の説明に現れた語を申告と誤認するためです。一方、行頭の `Finding major line=3:`・`[FINDING] major line=3:`・`FINDING[major]` のように書式の違う申告は、黙って落とさず、`FINDING` の書式不正として拒否します。

`--from <grade-result.json>` を併用すると、LLM reporter が返した JSON を executor marker と機械照合し、不一致、欠落、追加を拒否してから反映します。reporter の書き写しの精度を比較・検証するための経路です。

finding の忠実性照合では、message に限り、Unicode の正準等価（NFC）、連続・前後の空白、句読点周辺の空白、および `、。！？：；`（全角の `，．` を含む）と対応する ASCII 句読点を正規化します。これは reporter が内容を保ったまま起こす表記差だけを許容する境界です。英字の大小、英数字の全角・半角、括弧・ダッシュ、単語や文の言い換えは正規化しません。severity、line、引用は常に完全一致が必要です。拒否時は、変更された severity、line、引用、正規化後も異なる message の原文をエラーへ示します。

移行期間中は `--analysis-from` を省略し `--from` だけを指定する従来の1段構成も受理します。既存の保存済み plan や GradeSubmission を適用するための互換経路であり、新しく生成した plan では `--analysis-from` を指定します。旧 GradeSubmission の `graded_by` も入力互換性のため受理しますが、記録には使いません。

finding の任意項目 `cause` は原因を表します。成果物の grade plan は、各 finding の `QUOTE` の次の行に `CAUSE: <JSON>` を1行で申告させ、`grade apply` はその JSON を finding の `cause` へ保存します。Kata そのものの grade では申告しません。原因の共通定義は `src/shared/finding-cause.ts` の `FindingCause` と `docs/specdojo/schemas/v1/finding-cause.schema.yaml` であり、edit の記録でも再利用できます。

| 原因     | `cause` の形                                                                   | 判定根拠                                                     |
| -------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| この文書 | `{"type":"document"}`                                                          | Kata の問題箇所を示せない場合も含む                          |
| Kata     | `{"type":"kata","kind":"recipe","location":"## 2. 深掘りの問い、3行目の引用"}` | 宣言された Kata の見出し・行・引用で原因箇所を示せる場合だけ |

`kind` は `rulebook` / `recipe` / `sample` / `template` のいずれかで、`location` は空にできません。原因のない旧結果は `document` として扱います。原因は冗長さに限らず全観点で付け、score・verdict・severity による level 上限・前の指摘の引き継ぎ・日本語訳には影響しません。reporter 経由でも原因の追加・省略・変更を検査します。手入れの edit plan は、宣言された該当 Kata が原因の指摘を、成果物が評価後に変わっていない最新サイドカーから展開します。`fully-guided` の plan は原因を添えてすべての指摘を残します。運用は [[specdojo:ryu-guide]] の「型メンテナンスの進め方」を参照してください。

`apply` は、評価者の申告の level 3 以下に finding を要求し（記録では、要再確認の観点だけが finding のない level 3 以下になります）、`blocker` は level 0、`major` は最大 level 2、`minor` は最大 level 3 に制限します。executor marker の機械変換では上限超過を下方向だけに補正します。手書きの GradeSubmission は補正せず検証エラーにします。category score は viewpoint score（`level × 25`）の平均、総合 score は対象種別ごとの重み付き平均です。verdict は `blocker` があれば `fail`、`major` があるか総合 score が現行 rubric の `pass_score`（`grade-rubric-v3` では 75）未満なら `needs-work`、それ以外を `pass` とします。

`apply` は Markdown の文書の大きさを LLM を使わずに測り、grade result の `size_metrics` に記録します。記録するのは本文の文字数（空白・表の区切り行・finding コメントを除く）、成果物が宣言した sample との比、前回の grade の時点からの増え方、文書の運用・検証の章の割合です。前回の結果に `size_metrics` がない場合は増え方を記録しません。指標が `grade_rubric.size_limits` の上限を超えると `vp-arc-conciseness` に finding を付けます。executor が同じ観点で削れる箇所を minor 以上の finding で示さなかった場合、指標の finding は note になり減点しません。`size_metrics` を持たない旧い結果もそのまま読み込めます。

sample との比の上限は、sample より項目の多い文書では項目の数に合わせて上げます。項目として数えるのは次の 3 種類で、型ごとの設定はありません。

| 種類           | 数えるもの                                                                                              | `size_metrics` の項目 |
| -------------- | ------------------------------------------------------------------------------------------------------- | --------------------- |
| 表の行         | 2 つ以上の欄に中身がある表のデータ行。同じ行の繰り返しは 1 件                                           | `item_rows`           |
| ID を持つ節    | `BAC-01`・`SAC-SEC-01` のような ID で始まるか、末尾の括弧に ID を持つ見出しの節。本文のない節は数えない | `item_blocks`         |
| 図の関係線の行 | Mermaid と D2 の図で、関係や遷移を表す線を含む行                                                        | `item_edges`          |

項目の合計が sample より多いときは、種類ごとに、増えた件数へ sample の 1 件の平均の文字数を掛けて、sample の文字数に足します。足すのは実際に増えた文字数までで、基準は sample の文字数の 8 倍を超えません。sample にない種類の項目は足しません。補正した基準と比（`adjusted_sample_characters`・`adjusted_sample_ratio`）、sample の項目の数（`sample_item_rows` など）、上限の文字数（`sample_limit_minor_characters`・`sample_limit_major_characters`）も記録し、grade plan に示します。項目の合計が sample 以下の文書では、基準も上限も変わりません。

運用・検証の章の集計では、文書が宣言する rulebook の `template` から本体の見出しを取得し、章番号と空白を除いて一致する節を除外します。たとえば成功基準と受入条件の「受入条件」は数えません。template を宣言しない型（`template: not-needed` など）では、rulebook の「本文要件」の章にある表から、必須（`○` または `必須`）の行の章名を本体の見出しとします。たとえば非機能要件の「測定・検証方法」は数えません。読み取るのは、章名の列（`章タイトル`・`見出し`・`章` のいずれか）と必須の列（`必須`・`必須・任意`・`必須/任意` のいずれか）を持つ表だけです。template や本文要件の表にあっても、見直し・改訂・廃止・変更管理・変更影響・確認事項・未決事項・承認・公開、または文書の検証・検査・品質を表す見出しは、除外の対象にしません。各行は最も深い見出しで判定するため、本体の下に追加した文書の検証節も集計対象です。rulebook または宣言された template を解決できない場合と、本文要件の表から章名を読み取れない場合は、従来の見出し語による集計を保ちます。しきい値と過去の採点記録は変更しません。

どの `type` の文書でも、検証や承認などを主題や業務の内容として説明する章は数えません。数えるのは、「見直し条件」「運用・見直しルール」のように対象を書かない見出しの章、「この文書の検証」のように文書を名指しする見出しの章と、それらの下で見出し語を含む小節です。「検証結果の判定」「公開のきっかけ」のように別の対象を書いた見出しの章と、「scf-001: 昇格の承認」のように ID を持つ項目の節とその配下は、主題とみなします。

```bash
# executor の最終応答の marker を GradeSubmission へ機械変換して反映する
specdojo grade apply --target kata --path <document.md> \
  --analysis-from <executor-output.txt> --by <executor-nickname>
```

#### 1.5.1. 文書の場所が変わったとき

文書を別の場所へ移してから評価すると、同じ文書の前の場所の記録を消し、新しい場所の記録だけを残します。同じ文書かどうかは文書の ID で見分けます。`grade run` の `--commit` と `--worktree` では、削除も新しい記録と同じ commit に入ります。

| 記録                                | 消す記録                                                                                                                                     |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 完了条件の詳細（`grade/criteria/`） | 同じ文書 ID で、記録した場所に文書がなくなったもの                                                                                           |
| 評価結果（`grade/results/`）        | 同上。リポジトリをまたいで移したときだけ残る。前の結果の指摘は引き継がない                                                                   |
| 段の到達状況（`grade/pipeline/`）   | 同上。評価が完了したときに消す（失敗では消さない）。`document_id` のない以前の記録は、内容のハッシュが今の文書と同じ場合だけ同じ文書とみなす |

次の場合は、別の文書の記録とみなして消さず、上書きもしません。

- 同じ ID の文書が、記録した場所に今もある場合（別のリポジトリや別の言語の文書など）。このとき新しく書く完了条件の詳細の `id` は、重ならないように `<文書 ID>-grade-criteria` ではなくパスから作ります。
- 記録した場所のリポジトリが手元になく、文書の有無を確かめられない場合。`id` の扱いは同じです。
- 書き込み先の完了条件の詳細が、違う ID の文書のものである場合。新しい詳細は、パスと文書 ID から作った別の名前で書きます。

文書に ID がないときは、評価結果を保存できないためエラーで止まり、どの記録も変えません。評価していない文書の古い記録は消しません。

### 1.6. grade validate

```bash
specdojo grade validate --target kata --project prj-0001
```

### 1.7. grade state

段の到達状況は `<execution_path>/grade/pipeline/` の文書別 JSON に保存します。`stage_completed`、`stage_failed`、`stage_total`、`consecutive_failures`、`max_failures` から再開段と上限到達を判定し、`content_hash` が現在本文と異なる古い state は再開に使いません。`grade state --target <target> --project <id> --path <document>` は現在本文に有効な state を JSON で返し、`--exhausted` は上限到達文書のパスを返します。state の更新は文書単位の実行 script が担い、pipeline 完了時にファイルを削除します。

### 1.8. npm package で 1 文書を評価する

通常は `grade run --path <document.md>` で評価します。この節は、内部用のコマンドを部品として組み合わせる場合の手順です。部品だけで 1 文書を評価する最小手順は、plan の生成、executor agent の実行、marker の反映です。先に `.specdojo/agent-members.yaml` と agent の実行設定を用意してください。`grade plan` の出力に表示された executor plan のパスを `<executor-plan.md>` に指定し、同じ executor nickname を `agent run` と `grade apply` の `--by` に渡します。

```bash
# 1. 1 文書だけを対象に executor plan を生成する
npx specdojo grade plan --target deliverable --project <project-id> \
  --path <document.md>

# 2. 表示された executor plan を agent に渡し、marker を含む最終応答を保存する
npx specdojo agent run --project <project-id> --plan <executor-plan.md> \
  --by <executor-nickname> --out <executor-output.txt>

# 3. marker を GradeSubmission へ機械変換して grade result に反映する
npx specdojo grade apply --target deliverable --project <project-id> \
  --path <document.md> --analysis-from <executor-output.txt> \
  --by <executor-nickname>

# 4. 保存結果の内容ハッシュと finding 件数を検証する
npx specdojo grade validate --target deliverable --project <project-id>
```

成果物を扱うこの例では project の `catalog_path` が必要です。Kata を評価する場合は、各コマンドの `--target deliverable` を `--target kata` に置き換えます。複数文書の列挙、再試行、翻訳、途中状態の管理は利用者側で組み合わせる必要があります。

### 1.9. SpecDojo 本体リポジトリの文書単位 grade pipeline

この節は npm package の利用手順ではなく、SpecDojo 本体リポジトリを保守する開発者向けです。`tools/grade/run-per-document.sh` は npm package の `files` に含まれないため、公開物の利用者は実行できません。本体リポジトリで文書ごとに grade pipeline を実行する場合は、リポジトリルートからこのスクリプトを実行します。既定の `--stages 1` は codex 単段、`--stages 3` は互換用の従来構成です。`--target kata` では `--kind` に `rulebook` / `recipe` / `sample` / `template` のいずれか、または `all` を指定します。`--target deliverable` では成果物カタログの成果物を対象にし、`--kind` は使いません。`--path` を繰り返すと明示した文書だけを処理できます。`--embed-documents` を指定すると、各段の `grade plan` に同名のオプションを渡します。選択値は Run state に保存するため、同じ `run-id` の再開時に切り替えることはできません。`--changed-only`、`--dependency-changed`、`--rulebook-changed`、`--unreviewed`、`--ungraded`、`--incomplete`、`--rubric-outdated` は `grade list` の選択結果を利用し、複数指定時は各結果の和集合を処理します。いずれも指定しない場合だけ、対象範囲の全件を処理します。既定 target は `kata`、既定 kind は `rulebook` です。

```bash
# 対象と agent / reference の確認だけを行う
tools/grade/run-per-document.sh --run-id 20260901-rulebooks --limit 3 --dry-run

# rulebook を codex 単段で評価する。同じ run-id で再実行すると中断箇所から再開する
tools/grade/run-per-document.sh --run-id 20260901-rulebooks --stages 1 --kind rulebook

# 評価対象と参考資料を plan に埋め込み、埋め込み資料だけで評価する
tools/grade/run-per-document.sh --run-id 20261004-embedded --stages 1 --kind rulebook \
  --embed-documents

# 変更済み、未評価、段未完了、または旧 rubric の型（4種別）を最大15件再評価する
tools/grade/run-per-document.sh --run-id 20260908-recheck --kind all \
  --stages 1 --changed-only --ungraded --incomplete --rubric-outdated --limit 15

# 変更済み、未評価、段未完了、または旧 rubric の成果物を最大10件再評価する
tools/grade/run-per-document.sh --run-id 20260912-deliverables --target deliverable \
  --stages 1 --changed-only --ungraded --incomplete --rubric-outdated --limit 10

# 旧 rubric で評価された成果物を最大10件評価し直す
tools/grade/run-per-document.sh --run-id 20260928-rubric-v2 --target deliverable \
  --stages 1 --rubric-outdated --limit 10
```

`--stages 1` では stage 1 の既定を `codex-expert-executor` / 機械変換（`machine`）/ リファレンスなしとし、stage 2・3は実行しません。定期実行する `job-grade-kata` と `job-grade-deliverable` はこのスクリプトではなく `grade run` を使います。

reporter の既定はすべての段で `machine` です。`machine` の段は reporter agent を起動せず、`grade apply --analysis-from <executor-output> --submission-out <grade-submission.json>` で executor の marker を変換して反映します。finding の severity が許す level 上限を executor の申告が超えた場合は、機械変換が level を上限まで下げ、補正前後を grade result の `level_corrections` に記録します。`grade apply` が応答を拒否した場合は、拒否された応答を `executor-output.rejected.txt`、理由を `apply-rejection.log` として段のディレクトリへ残し、executor を1回だけ再実行して変換し直します。`--stage-<n>-reporter <nickname>` で agent の nickname を指定した段だけ、従来どおり LLM reporter を起動して `--from` の忠実性照合を行い、拒否時は reporter を1回だけ再実行します。LLM reporter は書き写しの精度を比較する用途に限ります。

正本の grade result を保存した後、script は `grade translation-plan` で英語 finding の文だけからなる配列を作ります。finding は日本語の正本で書かれるため、英語 finding は旧結果から再掲された英語の正本などに限られます。0件なら翻訳の段（翻訳 agent と `grade localize`）を流しません。1件以上ある場合だけ既定の `gemma26-translator`（`--translation-by` で変更可）へ渡します。plan は、同じ件数・同じ順序の訳文だけの JSON 文字列配列を返し、元のインラインコードを一字一句変えず、元にないインラインコードやバッククォートを加えないよう求めます。インラインコード以外の英語の語句は、固有名詞・識別子を除いて日本語へ訳します。

`grade localize` は件数が一致しなければ全項目を不合格とします。件数が一致する場合は、各要素が空でない文字列であること、平仮名または片仮名を含むこと、元の文と訳文のインラインコードの多重集合が一致することを検証し、合格項目だけを `message_ja` へ反映します。元のインラインコードが欠けた項目は `missing-inline-code`、元にないインラインコードが増えた項目は `extra-inline-code` で不合格にします。必須の `--rejections-out <path>` には、不合格項目の 0 始まりの `translation_index`、finding ID、理由を JSON で出力します。script はこの index ごとに `grade translation-plan --translation-index <index>` と `grade localize --translation-index <index>` を使って1回だけ再翻訳し、再び不合格なら正本の `message` を表示用にも保存します。翻訳 agent や JSON の失敗も同じフォールバックに入り、翻訳段階は viewpoint、level、severity、line、score、verdict を変更しません。

互換用の `--stages 3` では、各段の executor と reporter を個別に指定できます。1段目の比較リファレンスは `--kind` に応じて `docs/ja/specdojo/<種別ディレクトリ>/prj-overview-<kind>.md` を既定とします。たとえば `--kind recipe` では `docs/ja/specdojo/recipes/prj-overview-recipe.md` です。対応する既定文書が存在しない場合は警告し、1段目もリファレンスなしで続行します。`--stage-1-reference` の明示指定は既定値より優先しますが、選択した種別のディレクトリにある `prj-overview` 系 Markdown だけを受理し、異なる種別や `none` は入力エラーとします。2段目はリファレンスなし、3段目は `codex-expert-executor` によるリファレンスなしの確認が既定です。2段目が `pass`、score 96以上、finding 1件以下の3条件をすべて満たす場合だけ3段目を実行します。解決した構成は `--dry-run` の `stage=<n>` 行で確認できます。

Run 内の実行 state は既定で `logs/grade/runs/per-document/<run-id>/documents/` に文書・段ごとに保存し、保存先を変える場合は `--work-dir` で指定します。初回に選択した文書は同じ Run の `selection.txt` へ固定し、再開時に grade の更新で選択結果が変わっても、未完了の段を同じ対象で継続します。Run をまたぐ到達状況は前述の文書別 JSON に保存し、新しい Run は `stage_failed`、または `stage_completed + 1` から再開します。保存済み state の `stage_total` が今回の段数と異なる場合は、古い評価を完了済みへ移行せず state を削除し、現在の構成で1段目から再評価します。`content_hash` が現在本文と異なる state は `grade state` が返さないため、このリセット処理の対象になりません。`logs/` へ plan を置くのは、段ごとの plan が同じ文書 ID を持ち、`docs/` 配下では `index build` が重複 ID で失敗するためです。agent が rate limit を返した場合は終了コード75で中断し、その段を失敗回数には数えません。同じ引数と `--run-id` で再実行すると、完了済みの段を再適用せず未完了の段から続行します。設定が保存済み Run state と異なる場合は、別条件の結果を混在させず、新しい `--run-id` を要求します。

正常終了では、選択件数と訪問件数を照合した後に `grade pipeline complete:` の集計行を出します。集計行へ到達しない終了は、rate limit、signal、失敗したコマンド、処理中の文書、未着手文書を標準エラーへ出し、0以外で終了します。出力を `tail` などへパイプする場合、パイプの既定終了コードは末尾コマンドのものになるため、Bash の `pipefail` と `PIPESTATUS` で grade 側の終了コードを保存してください。

```bash
set -o pipefail
tools/grade/run-per-document.sh --run-id 20260901-rulebooks --kind rulebook | tail -20
grade_status=${PIPESTATUS[0]}
exit "$grade_status"
```

各段の status、所要秒数、verdict、score、finding 件数、executor、reporter、reference、連続失敗回数は同ディレクトリの `results.tsv` で確認できます。通常の agent / apply 失敗はその段で文書処理を止め、成功済みの前段を残して次回同じ段から再試行します。既定の連続失敗上限は3回で、`--max-stage-failures` で変更できます。上限到達文書は処理対象から外れますが、`retry_exhausted` 行として `results.tsv` に含め、reporter が人手対応を促せるようにします。

### 1.10. grade prune

`grade prune` は、文書を廃止・削除・改名して残った評価の記録（`grade/results/`・`grade/criteria/`・`grade/pipeline/`）を片付けます。既定（`--dry-run` も同じ）は一覧を示すだけで、`--yes` を付けたときだけ消します。消した後の commit はしないため、差分を確かめて commit してください。executor・reporter の環境では `--yes` を拒否します。

```bash
specdojo grade prune --project prj-0001        # 一覧を確かめる
specdojo grade prune --project prj-0001 --yes  # 一覧の記録を消す
```

消す記録は標準出力に `<理由>`・記録のファイル・記録した文書のパスをタブ区切りで出します。

| 理由         | 状態                                                                               |
| ------------ | ---------------------------------------------------------------------------------- |
| `missing`    | 記録した場所に文書がなく、同じ ID の文書も今の作業ツリーと宣言したリポジトリにない |
| `deprecated` | 文書が `status: deprecated` か `trash` の下にある                                  |

次の記録は消さず、`kept:` を付けて標準エラーに出します。

| 理由                   | 状態                                                                                               |
| ---------------------- | -------------------------------------------------------------------------------------------------- |
| `moved`                | 同じ ID の有効な文書が別の場所にある。次の評価で片付く（「文書の場所が変わったとき」を参照）       |
| `other-checkout`       | ほかのブランチか作業ツリーにだけ文書がある。今の履歴で消した文書が、遅れたブランチに残る場合は除く |
| `repository-not-found` | リポジトリが手元にないか、`repos` に宣言していない                                                 |
| `unreadable`           | 記録を読めない                                                                                     |

fetch していないブランチは確かめられないため、消す前に必要なブランチを手元に取り込んでください。

## 2. 関連ガイド

| 詳細                     | 参照先                                                    |
| ------------------------ | --------------------------------------------------------- |
| exec運用（経路の選び方） | [exec運用ガイド](../guides/exec-operation-guide.md)       |
| routine運用              | [routine運用ガイド](../guides/routine-operation-guide.md) |
| エージェント設定         | [exec設定ガイド](../guides/exec-config-guide.md)          |
