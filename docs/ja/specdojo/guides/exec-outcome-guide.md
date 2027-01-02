---
specdojo:
  id: specdojo:exec-outcome-guide
  type: guide
  status: draft
---

# exec結果の判定・再開ガイド

exec Outcome Guide

executor / reporter pipeline の実行結果を、runner がどう記録・判定し、どの条件で止め、どこから再開するかを説明します。run が blocked や未完了で止まった理由を調べるときと、result を確かめるときに読みます。

**対象読者**

- pipeline の実行結果を確かめ、止まった run の原因を調べて再開する開発者、運用者

**この文書で分かること**

- evidence とログに残る情報と秘匿の範囲、検証結果の判定、未完了として止める条件、result の作り方、executor・reporter の再開の動き

**次に読む文書**

- 失敗した段ごとの対処と再開のコマンドは [[specdojo:exec-operation-guide|exec運用ガイド]] を参照してください。
- pipeline の構成と親検証の設定は [[specdojo:exec-config-guide|exec設定ガイド]] を参照してください。

## 1. evidence とログの引き渡し方針

executor の出力は、そのまま reporter へ渡さずに run 単位の evidence へ整形して保存します。保存先とファイルごとの内容は、[[specdojo:exec-operation-guide|exec運用ガイド]] の「executor / reporter pipelineの実行と復旧」を正本とします。失敗した親検証の stdout / stderr は、同じディレクトリの `parent-validation-attempt-<n>-<id>.log` に残ります。

### 1.1. reporter へ渡す情報

- reporter へ渡すのは、plan と `evidence.json` の内容と出力 JSON Schema だけです。ログ本文・生 diff は渡しません。runner の判定は reporter 専用の `runner_context` で渡します。`runner_managed_attempt_changes` は executor の試行中に実際に変わった runner 管理記録のパスと状態で、reporter は executor の最終メッセージがその変更に触れたのに `changed_files` にないという理由だけで確認を求めません。`mechanically_not_applicable` は runner が適用外と確定した検証で、reporter は同じ検証の実行を申し送りで求めません。
- ログは `evidence.json` の `log_refs` に参照（パス・バイト数・切り詰めの有無）としてだけ現れます。ログ本文を読むのは人です。

### 1.2. ログの保存と秘匿

- executor と reporter の stderr は、終了コードによらず実行の記録に残します。executor の stderr は stdout と合わせて `executor.log` に、成功した reporter の stderr は空でない回だけ `reporter-attempt-<n>.stderr.log` に、evidence と同じ秘匿処理と大きさの上限を適用して保存します。
- 保存前に上限を適用します。`executor.log` は全体で 64KiB、失敗した reporter のログは stdout / stderr の各ファイルを 64KiB とします。失敗した親検証は stdout / stderr をそれぞれ 1MiB まで取得し、両方を 1 つのログへ保存します。1MiB を超えたストリームは先頭と末尾を残して中間を省略します。最終メッセージと diff サマリは各 4,000 文字、検証結果は 50 件、変更ファイルは 1,000 件までです。超過分を切り詰めた事実は `log_refs.truncated` に残します。
- 保存前に秘匿値を伏せ字化します。対象は `Bearer`、OpenAI・Anthropic・GitHub（fine-grained を含む）・AWS・Google・Slack のキーやトークン、JWT、秘密鍵の PEM ブロック全体、URL の認証情報、`api_key` / `access_token` / `password` / `secret` / `token` などの名前付きの値です。`DB_PASSWORD` や `client_secret` のように接頭辞の付いた名前も含みます。`token` の値は 8 文字以上のときだけ対象とし、`${NAME}` や `<value>` などの参照・仮の値と、実行記録のロックの照合値は対象外です。evidence と、executor・reporter・親検証・統合のログに適用します。端末の色や位置を指定する制御コードは伏せ字の前に取り除くため、保存した記録には残りません。途中で切れた秘密鍵は、出力の終わりまでを伏せることがあります。
- reporter が非ゼロ終了または形式エラーで失敗した場合、同じ reporter stage 内の各形式試行を `reporter-attempt-<n>.stdout.log` と `reporter-attempt-<n>.stderr.log` に保存します。同じ run を resume して再度失敗した場合は、直近の失敗内容でこれらのファイルと `log_refs` を置き換えます。
- 親検証は失敗時だけ出力を保存し、成功時は要約と時間だけを記録します。失敗ログは `parent-validation-output` として `log_refs` から参照します。同じ run の resume や統合段の再検証では attempt 番号を増やして新しいログを追加し、以前の失敗ログを上書きしません。親検証の要約は 1,000 文字以内で先頭と末尾を残すため、末尾に出る失敗ケース名と件数を evidence から確認できます。
- ログ（`*.log`）と計測（`parent-validation-metrics.jsonl`）は commit に入らず、実行した環境の手元にだけ残ります。`.gitignore` に行が無くても同じです。`log_refs` の指すファイルは、別の clone や別の環境にはありません。
- worktree を消す前（統合の後、`exec worktree remove`、`--force-restart` などのやり直し、trial の採用と破棄）に、ログと計測を統合先の同じ場所へ写します。統合先に同じ名前で中身の違うログがあれば、末尾へ追記します。写せないときは標準エラーに `could not keep` で始まる理由を含む警告を出し、統合は失敗にしません。
- 0.23.1 より前に始めた run などで、すでに Git が追跡しているログは、これまでどおり commit に入ります。外し方は [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]] の「ログと計測を Git の管理から外す」を参照してください。
- 既知パターンは保存前に秘匿しますが、未知形式の秘密が残る可能性を考慮し、ログを外部共有する前に内容を確認します。

### 1.3. 証跡から時間と失敗の原因を読む

ログや計測のファイルが手元に無くても、親検証にかかった時間と失敗の原因は `evidence.json` で追えます。`validations` のうち `source: runner` の結果に、次の項目があります。

| 項目           | 読み方                                                                                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `started_at`   | 検証を始めた UTC の時刻                                                                                                                                             |
| `duration_ms`  | 検証の実行時間（ミリ秒）。枠を待った時間は含みません                                                                                                                |
| `gate_wait_ms` | 枠を待った時間（ミリ秒）。まとめて流す検証の全体の待ち時間で、同じ回の検証はすべて同じ値です。足し合わせません                                                      |
| `output_tail`  | 失敗した検証（時間切れを含む）の `stdout` と `stderr` の末尾。それぞれ 4KiB までで、秘匿値を伏せてから切り詰めます。先頭の `…` は、それより前を省いたことを示します |

時間のかかった順に並べる例と、失敗した検証の出力を読む例です。

```sh
jq -r '.validations[] | select(.duration_ms) | [.duration_ms, .gate_wait_ms, .repo // "project", .id, .status] | @tsv' evidence.json | sort -rn
jq -r '((.superseded_failures // []) + .validations)[] | select(.output_tail) | "## \(.id) \(.started_at)", .summary, .output_tail.stdout // empty, .output_tail.stderr // empty' evidence.json
```

- `paths` により流さなかった検証など、実行しなかった検証と、これらの項目ができる前の証跡には、項目がありません。何も出力せずに失敗した検証には `output_tail` がないため、`summary` を読みます。
- reporter や統合の段からの再開で検証を流し直すと、それまでの失敗は `superseded_failures` へ移ります。新しいほうから 20 件まで残し、判定と reporter には使いません。executor の段から再開した場合は、前の試行の証跡が `evidence.attempt-<n>.json` に残ります。
- 末尾だけで原因が分からないときは、`log_refs` の失敗ログを読みます。テストファイルごとの時間や負荷は、[[specdojo:exec-operation-guide|exec運用ガイド]] の「実行中の register worktree 実行へ後から合流する」にある `parent-validation-metrics.jsonl` で確かめます。

## 2. executor の報告

- executor が構造化した最終報告を返す場合は、標準出力に `<specdojo_executor_evidence>` タグで JSON（`final_message`・`validations`・省略可能な `completion_status`・`handoff`）を出します。`validations[].status` は `passed` / `failed` / `not_run` / `not_applicable` / `requires_human` のいずれかです。`not_applicable` はリポジトリが検査の適用条件を満たさない場合に使い、`reason` へ理由を必ず記録します。`requires_human` は、実 agent CLI の起動、利用枠や課金を伴う操作、認証情報やホスト側の操作など、agent の sandbox から実行できない確認だけに使います。実行できるが省略した検証には使わず、`not_run` として記録します。タグが無い場合は標準出力の残りを最終メッセージとして扱います。

## 3. 検証結果の判定

executor prompt には、親検証に設定済みの ID と対応コマンドを明示します。executor はそのコマンドや対象限定版を sandbox 内で実行せず、validations にも含めなくてよいものとします。親検証の結果は、`source: runner` と許可リストの `id` を付けて同じ `validations` 配列へ保存します。

親検証が 1 件でも `failed` なら、run は blocked です。edit の executor が記録した検証は次の表で判定し、1 件でも blocked に当たれば run は blocked です。

| executor の記録              | 条件                                                                                | 判定                                                                                                                                                                                            |
| ---------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `failed`                     | なし                                                                                | blocked。親検証の成功や適用外の判定では打ち消さない                                                                                                                                             |
| `requires_human`             | なし                                                                                | block しない。申し送りへ「人の確認が必要」としてコマンドと要約を追記する。項目は review へ進み、人が確認してから close する                                                                     |
| `not_run` / `not_applicable` | 同じリポジトリの同じコマンドの親検証が成功した、または `paths` により流されなかった | 満たす。親検証の結果を正とする                                                                                                                                                                  |
| `not_run` / `not_applicable` | `specdojo index build`（起動形を問わない）                                          | 満たす。`.specdojo/doc-index.json` は agent が書き込めず、runner が worktree の準備と統合の前に再生成する（失敗すれば run は止まる）。`not_run` は申し送りへ「runner が担う検証」として追記する |
| `not_run`                    | 合成コマンドで、構成する各コマンドが通っている                                      | 満たす                                                                                                                                                                                          |
| `not_run`                    | runner が適用外と確定できる                                                         | block しない。申し送りへ「適用外の検証（runner の判定）」として追記する                                                                                                                         |
| `not_run`                    | 上のどれにも当たらない                                                              | blocked                                                                                                                                                                                         |
| `not_applicable`             | 理由があり、適用されると runner が確定できない                                      | block しない。申し送りへ「適用外の検証」としてコマンドと理由を追記する                                                                                                                          |
| `not_applicable`             | 理由がない、または適用されると runner が確定できる                                  | 誤申告として blocked                                                                                                                                                                            |

review は verdict で完了を判断するため、executor の `not_run` と `not_applicable` を block の理由にしません。

runner が適用外と確定する条件は次のとおりです。`typecheck` など、変更の種類の条件がない検査は、script の有無だけで判定します。

| コマンド                                                                                                     | 適用外と確定する条件                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run <name>`・`npm test`                                                                                 | 対応する script がない。`npm init` が作る仮の `test` script は、ないものとみなす                                                                                               |
| `npx <package>`                                                                                              | package が `dependencies` / `devDependencies` にない                                                                                                                           |
| `npm run validate:schema:file`                                                                               | `*.yaml` / `*.yml` の変更がない。schema 検査を飛ばす印のある YAML は数えない                                                                                                   |
| Prettier                                                                                                     | `*.md` / `*.ts` / `*.js` / `*.json` / `*.yaml` / `*.yml` の変更がない                                                                                                          |
| `npm run lint:md`・markdownlint（`markdownlint-cli2` を含む）                                                | `*.md` の変更がない                                                                                                                                                            |
| `validate:history-links`（`specdojo-docs-lint history-links` を含む）                                        | 履歴蓄積ファイルの変更がない。対象は個票（`pjr-index.md` を除く `pjr-*.md`）と、executor 自身が変更した `plan.md`・`result.md`（旧来の `exec/plans/`・`exec/results/` を含む） |
| `specdojo catalog validate`（`npm run validate:catalog`、`tools/catalog-validate-if-configured.mjs` を含む） | 対象 project に `catalog_path` がない、または変更が `docs/ja/projects/` 配下に及ばない                                                                                         |

判定に使う範囲は次のとおりに決めます。

- 変更の範囲: runner が生成・更新する `exec/` 配下などの管理記録を除きます。rename は変更前後の両方を見ます。プロダクトリポジトリのコマンドは、そのリポジトリの変更だけで判定します。
- 対象リポジトリ: `<repo>:<path>` の引数、`--prefix <value>`（リポジトリ名、設定の `path` かそれを解決した絶対パス、task worktree の絶対パスか `../<repo>`、`$SPECDOJO_REPO_<NAME>`）、`$SPECDOJO_REPO_<NAME>` / `${SPECDOJO_REPO_<NAME>}` のどれかを含むコマンドは、対象 project の `repos` で宣言したそのリポジトリの `package.json` で判定します。
- 対象を示さないコマンド: プロジェクトリポジトリに script や package があれば、プロジェクトのものとして判定します。プロジェクトになく、run が変更したプロダクトリポジトリにあるときは、対象を確定しません。このときの `not_run` は、該当するプロダクトのすべてで親検証が満たした場合だけ満たし、それ以外は blocked になります。
- 対象 project: コマンドの `--project <id>`、run の対象 project の順に決めます。どちらも無いときは、`--project` を省いたコマンドと同じ順（`SPECDOJO_PROJECT`、今のブランチの名前、`current_project`、`projects` の先頭）で選びます。
- SpecDojo のサブコマンド: `specdojo`、`npx specdojo`、ソースまたは配布済み CLI の直接起動を同じものとして扱います。package の有無では判定しません。
- 確定できない場合: 設定が読めない、対象 project を特定できない、または適用条件が未定義のサブコマンドは、適用の有無を確定しません。`not_run` は blocked になり、理由付きの `not_applicable` は executor の申告に従います。

合成コマンドは、`npm run check` のように npm script を `&&` でつないだだけの script です。対象リポジトリの `package.json` から展開し、構成する各コマンドが同じリポジトリの親検証か executor 自身の検証で通っていれば満たします。`npm test` は、`npm run test:unit` と `npm run test:integration` の両方で満たします。構成するコマンドの script の中身を executor が直接実行して通した場合も満たします（`tsx` の起動の書き方の違いはそろえて比べます）。任意のシェルを含む script は展開しません。

## 4. 未完了として止める条件

executor は計画の作業を終えられなかった場合、省略可能な欄 `completion_status`（`complete` / `incomplete`）を `incomplete` とし、理由を `final_message`、残作業を `handoff` に書きます。欄のない既存の報告は `complete` として扱い、この 2 値に合わない値は安全側に倒して `incomplete` として保存します。

runner は、終了コード 0 や親検証の成功にかかわらず、次のどれかに当たる run を未完了として止めます。

schedule・register・Job のどの実行にも当てはまる条件は次のとおりです。

- 未完了の申告: `completion_status` が `incomplete` である。`block_reason` には、秘匿処理・文字数制限を適用した `final_message` の要旨を記録します。
- approach が報告に求める項目の不足: `condense` の edit が求める `condense_records` が欠けている、または形式が正しくない。現在の対象はこの項目だけです。`block_reason` と result に、理由と再開の操作を残します。
- 再開した executor の対象の申告の不足: executor の段から再開した run で、報告の `target_coverage` に対象の欠落、累積の worktree 差分にない変更の申告、理由のない未変更の申告のどれかがある。`block_reason` に足りない対象が残ります。新しい run には `target_coverage` を求めません。検査する対象の決め方は [[specdojo:exec-operation-guide|exec運用ガイド]] の「register実行の再開」を正本とします。
- 何もしなかった edit: この試行で変更したファイルが無く、`final_message` も空である。`block_reason` は `executor produced no changes and no output` で始まり、provider が「出力が無い」ことを示す既知の stderr（agy の `no output produced` など）があればその行を含めます。変える必要が無かったと `final_message` で報告した場合は、reporter へ進みます。

次の 2 つは register と Job の pipeline だけで検査し、schedule のタスクには適用しません。

- プロダクトの変更がない edit: プロダクトリポジトリを対象にする項目なのに、そのプロダクトの worktree に未 commit の変更も exec branch の commit も無い。対象とみなすのは、plan の `targets`・個票の `target_path` / `targets` に `<repo>:<path>` がある場合と、approach の無い plan の本文が `<repo>:<path>` を参照する場合です。`block_reason` は `no product changes in <repo>` で始まり、runner の要約と `exec status` の末尾の `warnings (no product changes):` にも出ます。調べるだけと宣言した register の項目（個票の `read_only: true`）には適用しません。
- ツールの権限による拒否がある edit: executor の出力（報告のタグの中を除く）に、opencode の permission rule の `deny` や Claude Code の `Permission to use ... has been denied` などがある。シェルの `Permission denied` は対象にしません。

調べるだけと宣言した register の項目（個票の `read_only: true`）では、次の 2 つも検査します。worktree 実行でも in-place 実行でも同じです。

- 個票と run の記録のほかの変更: agent が、この項目の個票・登録簿の記録・この項目の run の記録のほかのファイルを、project かプロダクトの worktree で変えた、または commit した。executor と reporter の後と、worktree 実行の統合の直前に検査します。`block_reason` は `read-only item changed files outside its ticket and run records` で始まり、変えたファイルを最大 50 件示します。in-place 実行では、run を始める前からある変更を数えません。
- 対応結果の未記入: `todo`・`issue`・`change-request` の個票の対応結果に `_TODO_` が残る、または本文が無い。`block_reason` は `read-only item did not write the results in its ticket` で始まります。

止めた run の状態は次のとおりです。

- evidence は `completion_status: incomplete`、pipeline の executor は `blocked` とします。evidence の `stage.status` と `exit_code` は、実際のプロセス結果のままです。
- register の項目は `waiting` にします。worktree 実行では変更と evidence を残し、統合しません。

再開は executor の段から始めます。前回の理由と `handoff`、途中の変更を executor に引き継ぎ、完了を申告し直して必要な検証を通過してから review・統合へ進みます。

- schedule: `exec resume --task <id> --resume-from executor`
- register: `exec run --register <id> --worktree --resume --resume-from executor`
- agent を替える場合は `--executor-by` を加えます。
- `condense_records` の検査より前に記録され、reporter の段で止まった run も、再開時に同じ検査で executor の段へ戻します。

## 5. 申し送りと result の作成

- `handoff` は executor が申し送る判断の理由、保護された設定の変更案、次のアクションなどの文字列配列です。先頭 100 件、各 4,000 文字までを秘匿処理して evidence に保存し、空文字列や文字列以外の要素は除外します。省略した既存の報告・evidence も有効です。reporter にはこの欄も渡し、edit result の「申し送り」には runner が reporter の補足と合わせて機械的に転記します。同一の文字列は重複させず、reporter が省略しても executor の記録は残します。register の完了条件が result への記録を求める場合、pipeline の executor は個票の対応結果と報告の `handoff` の両方に書きます。close の前には個票の対応結果と result の両方を確認します。
- reporter の出力は JSON Schema で厳格に検証します。形式不正のときは同じ plan と evidence のまま reporter だけを最大 3 回再実行し、executor は再実行しません。
- result の frontmatter は runner が scaffold した内容を保ち、本文は検証済みの reporter 文章と evidence 由来の事実を組み合わせて runner が描画します。reporter はファイルを書きません。
- result の `changed_files` のパスは、evidence の `changes` から runner 管理記録（execution の evidence、project register とその派生ビュー、当該 result）を除いて runner が機械生成します。
- edit の変更説明は、除外後の変更一覧のパスと対にして reporter から受け取ります。runner はパスで突き合わせるため、説明の順序は問いません。一覧にないパスの説明は捨てます。説明が不足したパスには Git の変更メタデータ（追加・変更・削除・名前の変更、行数）を記録し、変更ファイルが多い場合（50 件超）はディレクトリごとに集約します。
- `outcome` と `block_reason` は、stage の状態・終了コード・保護機構が保存した理由・検証結果の判定から機械生成します。reporter の JSON Schema は文章項目と対応づけ用のパスだけを受け付けるため、reporter の文章では判定は変わりません。

## 6. reporter の再開と親検証

reporter の段から再開する run は、保存済みの executor evidence を使い、executor を再実行しません。保存済みの親検証をそのまま使うか流し直すかは、この章を正本とします。schedule と register で同じ扱いです。

| 保存済みの親検証の状態                                                                      | 扱い                                                         |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 現在の設定と同じ並びでそろい、すべて成功か、`paths` により流さなかった記録である            | 流し直さず、そのまま reporter へ渡す                         |
| 失敗がある                                                                                  | 現在の設定の親検証を流し直す                                 |
| 設定の変更や中断で、現在の設定と ID・リポジトリの組・並びが合わない、または結果が欠けている | 現在の設定の親検証を流し直す                                 |
| register の再開で、統合先の取り込みにより新しい commit が入った                             | 成功済みでも、変更の種類で絞らずに現在の設定をすべて流し直す |

- 流し直しは、各リポジトリの worktree を `cwd` にして、固定許可リストの検証を現在の設定の割り当てで実行します。
- evidence では `source: runner` の結果をすべて新しい結果へ置き換えます。executor 由来の検証は再実行も置換もしません。置き換わった失敗の残し方は「証跡から時間と失敗の原因を読む」、失敗ログの残し方は「ログの保存と秘匿」のとおりです。
- 流し直した結果も「検証結果の判定」で判定します。
- `integrate` の段からの再開でも、統合の前に検証し直します。統合先の取り込みで新しい commit が入った場合の扱いは、schedule も register と同じです。

設定の変更や親検証の結果の欠落を理由に、executor からやり直したり再開を拒否したりはしません。executor evidence そのものが欠けている、または run と合わない場合の扱いと、統合先を取り込む順は、[[specdojo:exec-operation-guide|exec運用ガイド]] の「executor / reporter pipelineの実行と復旧」と「register実行の再開」を参照してください。
