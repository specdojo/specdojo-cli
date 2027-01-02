# Changelog

SpecDojo の利用者に影響する変更を記録します。

## [Unreleased]

### 追加

- **試験的**: 統括と、管理する project のオーケストレーターが、CLI の種類を問わずに指示・問い・返事を送り合う `orchestrator message` を足しました。既定では使えません。統括の設定の `coordinator.messages.enabled` を `true` にすると、`orchestrator brief` が未読・返事待ち・期限切れの件数を返し、`orchestrator attach` が届いた件数を画面に 1 行で知らせます。伝言は手元の受信箱だけに置き、承認の代わりにはなりません。名前と動きは次の版で変わることがあります。配る許可の設定では、このコマンドを確認なしで実行できます。確かめた範囲はコマンドリファレンスを参照してください（PJR-V63J）。
- 複数の project をまとめて見る統括を、`config scaffold --coordinator` でまとめて置けるようにしました。宣言・skill・権限の設定・運用メモ・起動 script を足し、今あるファイルは `--force` のときだけ上書きします（PJR-7JPW）。
- 2 つ目以降の project を足す `project add` と、統合ブランチ・作業ツリー・名簿・登録簿のうち無いものだけを作る `project prepare` を足しました。`--dry-run` で予定を確かめられ、commit と push はしません（PJR-H908）。
- 新しいリポジトリの `init` が、全 provider の agent の定義・権限の設定・名簿・起動の設定を置くようにしました。仕事の割り当てと起動 script は選んだ provider だけで、設定の `auto_select_providers` が自動で選ぶ対象を絞ります。後から足すときは `config scaffold --provider <name>` を使います（PJR-CFMZ）。
- `index broken-refs` を足しました。プロダクト文書とプロジェクト文書の全件で、指す先のない文書の参照（`[[id]]` と Frontmatter の文書 ID）を探し、文書・行・ID と総件数を示します。読み取りだけで、1 件以上あれば終了コード 1 を返すため、リリースの前の確認に使えます。`--json` でも出せます（PJR-N7JH）。
- `exec records audit --base <ref>` を足しました。前回のリリースなどの基準の commit と今の内容を Git で比べ、CLI を通さずに書き換え・削除された個票とイベント、イベントの無い個票の変更、run の記録があるのに着手・停止・完了のイベントが無いタスクを、ID・ファイル・違いとともに示します。変更の件数と記録の欠けた件数も出します。読み取りだけで、違反があれば終了コード 1 を返します。run を伴わないタスクの変更の記録し忘れは見つけられません。`--json` でも出せます（PJR-BT1W）。
- 統括の project で文書サイトの `dev` を流すと、管理するすべての project の文書と、それぞれの `repos` のプロダクト文書をまとめて表示し、編集をその場で反映するようにしました。同じリポジトリの project は統合ブランチの作業ツリーから読みます。公開用の `build` には、管理する project の文書・名前・パスを載せません。`config scaffold --coordinator` は、文書サイトの package が入っていて `docs:dev` が無いときに、npm script `docs:dev` を足します。統括の文書だけを見るときは `--without-managed-projects` を付けます。今まで `build` に載っていた、統括と同じリポジトリの管理する project の文書も載らなくなります。統括の宣言が無い project では変わりません（PJR-SQC0）。

### 変更

- `--project` を省いたとき、`SPECDOJO_PROJECT` の次に、今のブランチの名前から project を選ぶようにしました。決まらなければ、今までどおり `current_project` を使います（PJR-4QFT）。
- オーケストレーターの指示文に「作業の前の起票」を足しました。ファイルや設定を変える作業は、オーケストレーターが自分で行うときも先に登録簿へ起票し、経緯と結果を個票に残します。導入と会話の中での実装の skill からも案内します。既存のプロジェクトには `specdojo update --files-only` で取り込みます（PJR-KRAB）。
- `register add` で `todo` を起票したとき、agent の名簿か `exec-defaults.yaml` が無ければ、足りないファイルと用意するコマンド（`init --exec`）を標準エラー出力に 1 行で案内するようにしました。起票の結果と終了コードは変わりません（PJR-Q29S）。
- `init` と `config scaffold --provider` で選んだ provider に、通常の executor か reporter の定義が名簿に無いとき、その provider を難しさごとの割り当て（`routing`）に入れていないことと、足りない定義・直し方を画面に示すようにしました。最初に選んだ provider が当たるときは、`init` の次の手順に agent で実行する案内が出ない理由も示します。今までどおり止まらず、書き出すファイルの中身は変わりません（PJR-9KDZ）。
- 採点が、決める人と決める時機を書いた `_UNDECIDED_`・`_ASSUMPTION_` を「判断待ち」とし、重い指摘（major）にしないようにしました。判断待ちは grade result の `pending_decisions` に残り、`grade run`・`grade list` の出力、dashboard、review plan で、直す指摘が残る文書と見分けられます。`_TODO_` は今までどおり major です。今まで機械の検査の対象外だった `_UNDECIDED_` も、決める人か決める時機が無ければ、次に採点したときから major になります。この扱いは、文書の `status` が `draft` でも `ready` でも同じです（PJR-CW9C）。
- 印に決める人と決める時機を添える書き方（例:「決める人: `PO`、決める時機: 受入試験の前」）を、ドキュメントメタ情報標準の「文脈の目印」に定めました。非機能要件・受入条件（SAC・BAC）・影響調査の rulebook・recipe・template・sample と、採点の観点 `vp-qe-config-validity` をこの書き方にそろえました。まだ行っていない受入の試行は、印を付けず普通の文で書きます。観点の文が変わったため、評価に使った観点の版を見る review の前の鮮度の判定で、既存の結果が古いと出ることがあります（PJR-CW9C）。
- 配るオーケストレーターの許可の設定（claude・codex・antigravity・opencode）と、統括の許可の設定（claude・codex）で、起動時に読む `orchestrator brief` を確認なしで実行できるようにしました。画面の無い起動で断られるのを防ぐためです。許すのは読むだけの `orchestrator brief` だけで、`orchestrator handoff` などの扱いは変わりません。既存のリポジトリの設定は自動では変わりません。`npx specdojo update --files-only` で差分を確かめて取り込んでください（PJR-1E0P）。
- exec 設定ガイド（日本語・英語）に「無人で動かすときの推奨の環境」を足しました。agent を動かすコンテナと親検証をやり直すコンテナを分け、見せるフォルダ・認証情報・通信を絞る形です。実機で通しての試しは済んでいません（PJR-ZGR2）。
- 文書サイトの `dev` で、`repos` と `SPECDOJO_DOCS_PRODUCT_REPOS` で取り込んだリポジトリの文書の編集・追加・削除が、起動し直さずに表示へ反映されるようにしました。Mermaid と D2 の図も作り直します。`build` の結果は変わりません（PJR-YJH8）。
- 文書サイトの `dev` で、文書の追加・削除や表示名・文書 ID の変更の後、画面をリロードするだけで、サイドバー・上のメニュー・`[[id]]` のリンクが最新になるようにしました。自分のリポジトリ、`repos` のプロダクト文書、統括が管理する project の文書のどれでも同じです。表示している文書への `[[id]]`（`[[specdojo:<id>]]` を含む）は、`.specdojo/doc-index.json` が無いときや古いときもつながります。起動し直しが要るのは、設定を変えたときと、増えた文書を画面の検索に出すときです。`build` の結果は変わりません（PJR-3124）。

- `init --devcontainer` と `devcontainer scaffold` が、文書サイトのホスト側の番号を `devcontainer.json` に書かないようにしました。生成したときに空いていた番号が Git で共有され、後から埋まるとコンテナが起動しないためです。番号は、コンテナを作るときに起動スクリプト（`.specdojo/host/devcontainer-tmux.sh`）が 5173 から空いているものを選び、tmux に入る前に URL を（SSH 越しなら `LocalForward` の行も）示します。環境変数 `SPECDOJO_DOCS_PORT` で指定もできます。停止中のコンテナの番号が埋まっていて起動できないときは、理由と作り直しのコマンドを示します。`--devcontainer-port`・`--host-port` で指定した番号と、既存の `devcontainer.json` の固定の番号は変わりません。切り替え方は環境の準備ガイドの「文書サイトのホスト側の番号」にあります。起動スクリプトは `specdojo update --files-only` で取り込みます（PJR-9TQJ）。

### 不具合修正

- 途中で止めた `exec run` の変更範囲の予約が残り、ほかの項目を待たせ続ける問題を直しました。何も残っていなければ次の run が外して進みます。止まった項目の予約は、実際に変更したファイルに絞ります。`exec slots` で予約と待っている項目を確かめられ、`exec slots --release-scope <項目>` で、schedule から無くなったタスクなどの予約を外せます（PJR-TVPM）。
- 上限で止まったタスクを `exec resume` で再開するときの問題を直しました。引き継ぎ先に元の担当と同じ agent を指定しても再開できます。agent の起動前に止まっても、上限の記録を残して再開できます。claim の持ち主と違う人が `exec unblock` した後も、最後まで進みます。統合の前に担当の食い違いで止まったときは、block と再開の仕方を記録します（PJR-F5R2）。
- 統合前のレビューを通る Job（`task.review` または `--worktree`）が途中で延期したとき（終了コード 75）、終わった段の記録と出力が作業場所ごと消える問題を直しました。処理が始まっていれば作業場所を残し、場所を出力に示します。同じ `--scheduled-at` と入力で再実行すると、その作業場所で続けます。何も始まっていない延期では、今までどおり片付けます（PJR-KCV2）。
- 失敗した agent の出力に「rate limit」などの文言が引用されているだけで、利用制限や接続の失敗とみなし、待つか別の agent へ切り替わる問題を直しました。stdout と stderr それぞれの末尾にある、CLI 自身の通知の形をした行だけを数えます。`stderr_patterns` の書き方は変わりません（PJR-NM7A）。
- 採点の大きさの指標が、要件・シナリオ・規則・遷移などの多い成果物を、重複が無くても超過と判定する問題を直しました。表の行・ID を持つ節・図の関係線を項目として数え、sample より多い分だけ sample との比の上限を上げます。項目の合計が sample 以下の文書の上限は変わりません。項目の数・補正した基準・上限の文字数を、grade result の `size_metrics` と grade plan に示します（PJR-TTX6）。
- 採点の大きさの指標が、「公開のきっかけ」や「scf-001: …の承認」のような業務の章を、見出しの語だけで文書の運用の章に数える問題を直しました。「見直し条件」「承認」のように対象を書かない章と、文書を名指しする章は、今までどおり数えます。どちらの直しも、次に採点したときから記録に反映されます（PJR-TTX6）。
- `sync` が有効な project で、起票した項目を `register branch-merge` で取り込む前に、`orchestrator brief` が登録簿を空（段階 2）と判定する問題を直しました。登録簿の専用ブランチの項目も数えて段階 3 とし、agent の実行の設定が無いことなどの注意を次の一手に出します（PJR-Q29S）。
- schedule の review のタスクで、review result に verdict が無いか、決められた 6 値でないときに、止まらずに完了と記録される問題を直しました。タスクを blocked にし、読めなかった値と次の操作を理由に残します。schedule に無い review の扱いは変わりません（PJR-R9C2）。
- schedule のタスクの統合だけを `exec resume` でやり直すとき、統合先の変更を取り込んだ後の内容を、親の検証で確かめずに統合する問題を直しました。登録項目の再開と同じく検証をすべて流し直し、失敗したら統合せずに、理由と次の操作を残して blocked にします。取り込むものが無ければ、今までどおり流し直しません（PJR-C4YW）。
- ダッシュボードの「人の対応が要るもの」で、元になる記録（個票、登録簿の event、schedule、`ready.json`・`state.json`、カタログ、実行記録）があるのに読めないとき、「ありません」と表示するか生成が止まる問題を直しました。読めなかった記録のパスをその節に示し、ほかの記録の表示は続けます。記録がまだ無いときは、今までどおり「ありません」と表示します（PJR-4ZVF）。
- schedule の review のタスクを worktree を使わずに実行し、止まる理由が重なったとき、後で調べた理由が先の理由を上書きする問題を直しました。worktree の実行と同じく、review の保留（評価の失敗・verdict）、review 中の対象の変更、result の未記入の順で、最初に当たった理由を残します。タスクが blocked になる条件は変わりません（PJR-TQSN）。
- 設定の schema が、project ごとの親の検証（`parent_validations`・`parent_validations_exclude`）に書いた `lint-fm-changed`・`lint-md-changed`・`test-docs` を誤りとする問題を直しました。実行では今までも使えており、動きは変わりません。plan と result の schema の説明も今の置き場に直し、result の schema に `block_reason` を足しました（PJR-YFVA）。
- 登録簿の項目の対象（`--target`）に、YAML の成果物をファイルの `id` で指定すると、成果物カタログに無いと拒まれることがある問題を直しました。Markdown の成果物と同じく、文書に書いた ID で指定できます。
- `index broken-refs` が、記法の説明に使う `[[id]]` を参照切れに数える問題を直しました。

## [0.23.5] - 2027-01-01

Dev Container で文書サイトが起動しない問題と、公開しないリポジトリの名前が別のリポジトリの登録簿に残る問題を直す版です。プロジェクトのデータの移行は要りません。

### 移行の注意

- 0.23.4 以前に作った Dev Container には、文書サイトが使う D2 CLI がありません。`npx specdojo update --files-only` で `.devcontainer/install-d2.sh` と `post-create.sh` の差分を取り込み、`bash .devcontainer/install-d2.sh` を流すか、コンテナを作り直してください。
- 公開しないリポジトリから、別のリポジトリの project へ起票している場合は、起票する側の `.specdojo/specdojo.config.json` の最上位に `repository_name` を書いてください。書くまでは、今までどおりフォルダの名前が起票元として残ります。記録済みの名前は変わりません。

### 追加

- 設定の最上位に `repository_name` を書けるようにしました。別のリポジトリの project へ起票するとき、フォルダの名前の代わりにこの名前を起票元として残します。受け手の受信箱も、この名前から別名を引けます（受け手の更新も要ります）（PJR-G7MZ）。
- `doctor` が、導入済みのリポジトリの `.gitattributes` に改行をそろえる行が足りないことと、`package.json` の `orch:*` が古い形であること（`$(cat …)` を使う、Claude Code の `--settings` が無い）を知らせ、直し方を示すようにしました。ファイルは変えません（PJR-0JC2）。
- `doctor` が、文書サイトを入れたリポジトリで D2 CLI が無いときと版が違うときに、入れ方を示すようにしました（PJR-QMJ9）。

### 変更

- 別のリポジトリの project へ起票するとき、記録する起票元のリポジトリの名前を標準エラー出力に 1 行示すようにしました（PJR-G7MZ）。

### 不具合修正

- `init --devcontainer` と `devcontainer scaffold` が作る Dev Container に D2 CLI が入らず、文書サイトの `dev` と `build` が失敗する問題を直しました（PJR-QMJ9）。
- D2 CLI が無い環境でも、文書サイトの `dev` が起動するようにしました。図の場所には、入れ方の案内を表示します。`build` は今までどおり失敗します（PJR-QMJ9）。
- 版を上げた後の `npx specdojo update --files-only` が、新しい版で増えた `.devcontainer/`・hook・workflow のファイルを足さず、足りないことも知らせない問題を直しました。配ったファイルの記録が無い組では、聞かずには足さず、手元に無いことを一覧で示します（PJR-Q4K0）。

### パッケージ

- `@specdojo/docs-site` を 0.13.4 に上げました。`@specdojo/docs-lint` は 0.10.2、`@specdojo/update` は 0.1.2 のままです。

## [0.23.4] - 2026-12-31

後から足した agent の provider と Copilot の環境が使えない問題など、不具合を直す版です。プロジェクトのデータの移行は要りません。

### 移行の注意

- 0.23.3 以前に Copilot を選んで作った Dev Container には、Copilot CLI とサインインの保存先がありません。環境準備ガイドの「provider を後から足す」の手順で `.devcontainer/` を作り直し、コンテナをリビルドしてください（PJR-AJMP）。
- 0.23.3 以前に `init --exec --provider <name>` で 2 つ目以降の provider を足したリポジトリでは、名簿と実行の設定に agent が入っていません。同じコマンドを流し直すと、足りない分だけが入ります（PJR-KM0Z）。
- `.specdojo/agent-members.yaml` の member に `effort` を書いていた場合、これまでは無視されていましたが、この版から `exec-defaults.yaml` の `command_params` より優先して使われます。`command_params` の値で動かすときは、名簿の `effort` を外すか値を合わせてください（PJR-B1ZM）。

### 不具合修正

- `init --devcontainer` と `devcontainer scaffold` で Copilot を選んでも、Copilot CLI がコンテナに入らない問題を直しました。サインインの情報は volume に置くため、コンテナを作り直しても残ります（PJR-AJMP）。
- すでに `.devcontainer/` があるリポジトリで provider を足したとき、コンテナの設定が変わっていないことと、反映する手順を示すようにしました（PJR-AJMP）。
- `init --exec --provider <name>` を後から別の provider で流しても、agent の名簿と実行の設定に何も足されず、案内された agent を使えない問題を直しました。足りない agent・別名・起動の設定だけを足し、手直しとコメント、難しさごとの割り当て（`routing`）は変えません。足せないときは、何も書かずに手で足す内容を示して止まります（PJR-KM0Z）。
- `.specdojo/agent-members.yaml` の member に書いた `effort` が無視され、`exec-defaults.yaml` の `command_params` の値だけが使われていた問題を直しました。member に `effort` を書いていない構成と、`{effort}` を使わない provider の起動コマンドは変わりません（PJR-B1ZM）。
- `orchestrator launch`・`attach` の起動時の挨拶が、起動した時刻に合わないことがある問題を直しました。起動の合図に現地の日時と曜日を入れます。時間帯は `run.register_date_timezone`、無ければ実行した環境の時間帯です（PJR-T3Y9）。
- agent が流す履歴リンクの検査を、変更したファイルだけに絞りました。無関係な個票の違反で `exec run` が止まりません（PJR-0ARK）。
- 止まった `exec run --register` を再開・統合したときに、止まっている間に登録項目から外した欄（`depends_on`・`autopilot`・`commit_type` など）が、作業中の古い個票の値に戻ることがある問題を直しました。`sources`・`target_path`・`target_rulebook` の変更が統合で失われることがある問題も直しました（PJR-X7RF）。
- README とクイックスタートの、変わったファイルを確かめるコマンドが何も表示しない問題を直しました。取り込みの commit の中身も出すよう、`--first-parent` を付けます（PJR-EJ7S）。

### パッケージ

- `@specdojo/docs-site` は 0.13.3、`@specdojo/docs-lint` は 0.10.2、`@specdojo/update` は 0.1.2 のままです。

## [0.23.3] - 2026-12-31

Dev Container の起動とアタッチの不具合を直す版です。プロジェクトのデータの移行は要りません。

### 移行の注意

- Dev Container の直しは、新しく作る `.devcontainer/` に入ります。生成済みの環境は、アタッチのときに終了コード 127 の表示が出る場合だけ、常時稼働ホスト運用ガイドの「アタッチすると終了コード 127 で失敗する」の手順で直し、コンテナを 1 回リビルドしてください。表示が出ても、接続そのものはできます（PJR-M9PX）。

### 追加

- Claude Code を選んだ `init` と `config scaffold --provider claude` が、登録簿の依頼などを対話中に知らせる `orchestrator attach`（experimental）の起動 script `orch:opus:attach`・`orch:sonnet:attach` も `package.json` に足すようにしました。導入済みのリポジトリでは、`config scaffold --provider claude` を流し直すと足りない script だけが入ります（PJR-ZKH1）。

### 不具合修正

- `init --devcontainer` と `devcontainer scaffold` が、ホストの 5173 番を固定で公開し、2 つ目のリポジトリの Dev Container が起動しないことがある問題を直しました。ホスト側の空いている番号を選んで表示し、`--devcontainer-port`（`init`）と `--host-port`（`scaffold`）で指定もできます。今ある `devcontainer.json` の番号は変わりません（PJR-MCVQ）。
- `init --devcontainer` と `devcontainer scaffold` が作る Dev Container で、VS Code の「Attach to Running Container」でつなぐと、スクリプトが見つからず終了コード 127 の表示が出る問題を直しました。`post-create.sh` も、実行したフォルダではなく自分の置き場からリポジトリを決めます。生成済みの環境は、常時稼働ホスト運用ガイドの「アタッチすると終了コード 127 で失敗する」の手順で直し、コンテナをリビルドしてください（PJR-M9PX）。

## [0.23.2] - 2026-12-30

非公開のリポジトリの中身が公開の記録に写ることと、脆弱な開発用サーバーが外へ公開されることを防ぐ、安全の直しの版です。プロジェクトのデータの移行は要りません。

### 移行の注意

- `specdojo-docs-site dev` は、脆弱な版の Vite（[GHSA-p4f5-76q4-ffq7](https://github.com/advisories/GHSA-p4f5-76q4-ffq7)）のまま、または版が分からないまま、外からの接続を受け付ける指定（`--host` など）をすると起動しないようになりました。外へ公開するときは、利用リポジトリの `package.json` の `overrides` で、`vitepress` の下の `vite` を `^6.4.6` にしてください。自分の端末だけで使う起動は変わりません（PJR-WSK2）。
- 公開しないプロダクトリポジトリを `repos` に書いている project では、そのリポジトリに `private: true` を足してください。足さない場合の動きは変わりません。`private` は新しい設定のため、同じ設定を使う全員が 0.23.2 以降へ上げてから足してください。宣言より前に作った記録は変わらないため、公開する前に中身を確かめてください（PJR-15HW）。

### 追加

- project の設定に `repos[].private` を足しました。`true` にしたプロダクトリポジトリの中身を、`exec run` の実行の記録（agent と検証の出力、`evidence.json`、`result.md`、統合のログ）に残しません。記録か個票に引用が残っているときは統合の前に止まります。画像・要約・言い換え・短い引用などは見つけられないため、毎回警告を出します。`grade` の記録と文書サイトは対象外です（PJR-15HW）。

### 不具合修正

- `@specdojo/docs-site`: 脆弱な版の Vite のまま、認証なしに任意のコードが動くおそれのある起動を止め、直し方を示すようにしました。リモート開発のガイドと README にも、差し替えの方法を足しました（PJR-WSK2）。

### パッケージ

- `@specdojo/docs-site` を 0.13.3 にしました。`@specdojo/docs-lint` は 0.10.2、`@specdojo/update` は 0.1.2 のままです。

## [0.23.1] - 2026-12-30

実行の記録でリポジトリが重くなり続ける問題を直し、停止の案内と検査の不具合を直した版です。すぐに必要な移行の作業はありません。

### 移行の注意

- `exec run` の開始時に、閉じて 7 日以上たった実行の、Git が追跡していない手元のログ（`*.log`）と計測（`parent-validation-metrics.jsonl`）を消すようになりました。消したファイルは戻せません。残すときは、上げる前か、上げた後の最初の `exec run` の前に、`.specdojo/specdojo.config.json` の `projects.<project-id>.run.log_retention_days` を `false` か長い日数にしてください。Git が追跡しているログ、止まったままの実行のログ、`deferred` の項目のログは消しません（PJR-VFGP）。
- 実行のログと計測は、新しい実行から commit に入らず、実行した環境の手元にだけ残ります。ほかの環境でログを読む手順や、commit されたログを読む道具は直してください。検証の結果と失敗の出力の末尾は、commit に入る `evidence.json` で読めます（PJR-WTPW、PJR-A13V）。
- すでに Git が追跡しているログは、自動では管理から外れません。外すときは、`npx specdojo config init` で `.gitignore` に行を足し、plan/result ライフサイクルガイドの「ログと計測を Git の管理から外す」の手順で進めてください。当てはまる project には、移行のお知らせ `run-logs-untracked-0-23-1` が出ます（PJR-WTPW、PJR-2GE9）。

### 追加

- `exec records prune --older-than <days>` を足しました。閉じて指定した日数がたった項目の実行の記録を、作業ツリーと Git の追跡から外します。呼んだときだけ動き、commit はしません。採点・型の改善・再開に要る記録は残し、理由を示します。`--dry-run` で対象を確かめられ、外した記録は Git の履歴から読めます（PJR-N2Q8）。
- 実行の証跡（`evidence.json`）に、親の検証ごとの開始時刻・所要時間・枠を待った時間と、失敗した検証の出力の末尾（伏せ字にして `stdout`・`stderr` それぞれ 4KiB まで）を残すようにしました。再開で検証を流し直しても、以前の失敗は `superseded_failures` に残ります。これまでの証跡はそのまま使えます（PJR-A13V）。
- project の設定 `run.log_retention_days` を足しました。手元のログを消すまでの日数で、既定は 7、`false` で消しません（PJR-VFGP）。

### 変更

- 実行のログと計測を commit に含めず、作業ツリーを消す前に、統合先の同じ場所へ写すようにしました。写せないときは警告を出し、統合は続けます（PJR-WTPW）。
- `exec queue` は、CLI より新しい版の予約の記録を読んだとき、記録が新しいことと CLI を上げる案内を示して止まるようにしました。知らない値のある記録でも、その値と案内を示します。`exec status` は、読めない予約を標準エラーの警告で示します（PJR-TP6W）。

### 不具合修正

- 実行の記録とログで、端末の制御コードを含む出力や途中で切れた秘密鍵も伏せ字にするようにしました。保存するログには制御コードを残しません。直す前に保存した記録は変わりません（PJR-M35W）。
- 製品リポジトリの新しい最上位のフォルダへファイルを足して統合が止まったとき、エラー・ログ・申し送りに、原因と復旧の手順を示すようにしました。事前に `targets` でファイルやフォルダを指定する手順も案内します（PJR-CRHE）。
- 設定した代わりの agent（fallback）が、使う agent と同じときに止まっていた問題を直しました。案内を出し、代わりなしで進めます。コマンドで同じ agent を明示したときは、今までどおり断ります。再開で代わりの agent の指定に誤りがあったとき、`--resume-note` の文だけが plan に残る問題も直しました（PJR-AA2K）。
- `sync` を有効にした project で、登録簿のコマンドの `--dry-run` が、専用ブランチにだけある項目を「見つからない」と誤って判定する問題を直しました（PJR-D0AA）。
- `@specdojo/docs-lint`: HTML コメントの中に書いた `<lang>` のような目印を、山括弧の書き忘れとして誤りにしていた問題を直しました。本文の目印は、これまでどおり誤りにします（PJR-A8ZF）。

### パッケージ

- `@specdojo/docs-lint` を 0.10.2 にしました。`@specdojo/docs-site` は 0.13.2、`@specdojo/update` は 0.1.2 のままです。

## [0.23.0] - 2026-12-29

### 移行の注意

- `register add --read-only` または `register update --read-only` を使うと、登録簿に新しい欄が加わります。0.22.3 までの版は、その登録簿を読めずに止まります。0.22.4 は警告を出して読みますが、`exec run` では読み取り専用の指定に気づかず、ふつうの項目として編集を許して実行します。0.22.5 は、その項目の実行を断ります。同じ登録簿を複数の人や環境で使っている場合は、使い始める前に、全員が 0.22.5 以降へ上げてください。
- `pm-roles.yaml` の Role code に形の誤りや重複があると、`catalog validate`・schedule の生成・`exec claim`・`exec complete` が、場所と直し方を示して止まります。レビュー観点の `role` に、`_` や `-` を含む code か 9 文字以上の code を書いていた場合も、検査でエラーになります。英大文字で始まる、英大文字と数字の 2〜8 文字に直してください（PJR-0RYK）。
- `kata` のコマンドは、誤りを標準出力ではなく標準エラーに出します。出力を読む script は直してください。終了コードは変わりません（PJR-QTPK）。
- schedule のイベントの commit の題名が `docs(exec <task-id>): 着手: <名前>` の形に、登録簿の `register update --commit` の既定の題名が、変えた章と欄の名前を含む形に変わりました。題名で commit を探している手順は、`Refs: <project-id>:<id>` で探す形に直してください（PJR-FF88、PJR-ESD2）。
- `sync` を有効にした project では、登録簿の専用ブランチの取り込みが、run の終わりの 1 回になりました。run の途中は、統合した項目の `review` と対応結果が、統合先の個票にはまだ出ません。途中で確かめるときは `register branch-merge` を実行してください。この取り込みが失敗すると、項目がすべて成功していても、run の終了コードは 1 になります（PJR-KCDX）。
- `wait-checks` と `guarded-push --wait-checks` が使う `gh` の認証は、`specdojo` を起動する側の環境で行ってください。`.env` は読みません。
- 英語版の型の `status` は、人が確定したことを表しません。確定の正は日本語版です。
- run の間に、グローバルの Git の設定や、リポジトリの共有の設定（`user.name`・`user.email`・branch の upstream を除く）を自分で変えると、その run は commit または統合の前で止まります。設定を戻さずに、標準エラーに出たコマンドで再開できます（PJR-WNF1）。
- 範囲の外の変更・`ready` への昇格・review の段のプロダクトの変更で止めたときの文が変わりました。result の申し送りの機構名 `agent-commit-scope` は `commit-scope` になります。これらの文字列を読む道具は直してください（PJR-Q8WC）。
- 用語集（`type: glossary` の YAML）は、文書の `status` が必須になりました。`status` の無い用語集は schema の検査でエラーになります。ルートに `status: draft`（人が確定した用語集は `ready`）を 1 行足してください。用語ごとの `status` とは別の項目です。`status` の無い用語集があると、移行のお知らせ `glossary-status-required-0-23` が出ます（PJR-SMXC）。
- `catalog validate` が、YAML の文書の `based_on` も、Markdown と同じ範囲で検査してエラーにするようになりました。版を上げたら `npx specdojo catalog validate --project <project-id>` を流し、範囲の外と出たものは、エラーが示す `local_id` をカタログのその項目の `depends_on` に足してください。足すと依存が循環するときは、`based_on` から外します。対象になりうるリポジトリには、移行のお知らせ `yaml-based-on-check-0-23` が出ます（PJR-SMXC）。
- worktree で流す job（`task.review` を宣言した job と、`--worktree` で起動した job）は、出力を commit する前に、範囲の外の変更・`ready` への昇格・Git の設定の変化を確かめ、あれば止まります。理由は標準エラーと `job-run.json` の最後の試行の `reason` に残ります。リポジトリに無かった最上位のディレクトリへ新しいファイルを書く job は、Job 定義の `task.paths` にそのパスを書いてください。`review` の job は、その run の実行記録のほかを変えると止まります（PJR-XSE3）。
- 親の検証の前に、run が変えたテストのコードを検査し、外部への通信、ホームの下や認証情報の読み取り、外へ送れるコマンドの起動を見つけると止まります。必要なテストは、人が `.specdojo/exec-defaults.yaml` の `pipeline.test_code_scan.approvals` に書くと通せます。`enabled: false` で検査を止められます（PJR-B229）。
- `orchestrator launch` と `attach` が、起動と同時に、agent へ短い挨拶を求める指示を 1 行渡します。agent が 1 回動くため、その分の利用枠を使います。要らないときは `--no-greeting` を付けてください（PJR-22J4）。

### 追加

- `specdojo guarded-push --repo <name>` と `push-range --repo <name>` が、プロダクトリポジトリの `release/<topic>` を送れるようにしました。マイナーの公開の準備を始めるときに `develop` から `release/<版>` を切ると、公開の候補を固めている間も、`develop` で次の版の変更を続けられます。プロジェクトリポジトリの `release/*` は、今までどおり送りません（PJR-VKDS）。
- project の設定 `finalize.require_approval` を足しました。`true` にすると、人が確定するタスクは、確定用の result の確定判断が承認と読み取れるときだけ `exec complete` で完了を記録できます。差し戻し・未記入・読み取れない語・result なしは、`--force` でも記録せず、理由と直し方を示します。既定は `false` で、今までどおり差し戻しだけで止まります（PJR-67HY）。
- 調べるだけの登録項目を、`register add --read-only` と `register update --read-only` で宣言できるようにしました。個票に書いた場所を変更の範囲と読まないため、同じ場所を読む項目を並べて流せます。製品の変更が無くても止まりません。agent が個票と run の記録のほかのファイルを変えるか、対応結果を書かないと、統合の前に止まります。`--approach`・`--target` とは一緒に使えません（PJR-65DF）。
- `specdojo kata confirm <kata...> --by <name> --ref <id>` を足しました。人が確定した型の rulebook・recipe・sample・template をまとめて `ready` に上げ、確定した人・時刻・根拠・ファイルを `execution/kata/confirmations/` に記録します。下書きへの指示や rulebook の未決、宣言とファイルの食い違いが 1 つでもあれば、何も変えずに理由を示します。`--dry-run` で先に確かめられます（PJR-J54E）。
- `specdojo register show --id <PJR-ID>` を足しました。1 つの登録項目の最新の個票と、その項目を `Refs:` で指す commit を、統合の前のブランチのものも含めてまとめて見られます。章の指定（`--section`）、差分の全文（`--diff`）、JSON（`--json`）に対応し、agent の環境でも使えます（PJR-453M）。
- `specdojo git integrate <branch>` を足しました。手元の作業ブランチを、決まった題名の merge commit で統合ブランチへ取り込みます。始める前に作業ツリー・ブランチ・動いている run を確かめ、衝突や hook の失敗で止まったときは始める前の状態に戻します。`--repo <name>` でプロダクトリポジトリを選び、`--build` で取り込んだ後に組み立て直せます。push はしません（PJR-YWP2、PJR-9KAY）。
- `specdojo wait-checks` と `guarded-push --wait-checks` を足しました。送った commit の GitHub の検査が終わるまで待ち、失敗したジョブと段、秘密の値を伏せたログの要点を示します。検査の失敗は終了コード 7、検査を取得できないときは 8 です。一時的な通信の失敗では待ち続け、新しい成功に置き換えられた古い取り消しは失敗に数えません（PJR-3CQY、PJR-QTPK、PJR-Q576）。
- `exec queue` で、列ごとの agent・代わりの agent・統合先の既定値を決め、1 つの予約の中で複数の列を上限つきで並べて流せるようにしました。動いている予約への段の追加、着手していない段の削除、1 つの列が失敗したときにほかの列を続けるかの選択もできます。従来の予約と再開の方法は変わりません（PJR-2FQZ、PJR-9KAY）。
- `register update` で、複数の章の置き換えと追記、複数の作業行の更新を、1 回の commit にまとめられるようにしました。`--work-row` は繰り返しとカンマ区切りを受け付けます。`register close --complete-work` で、確かめた作業行をまとめて完了にできます（PJR-1QEZ）。
- `pm-roles.yaml` に、標準の 8 つのほかに独自の Role code を書けるようにしました。名簿・成果物カタログの完了条件・schedule と登録簿の `owner`・`exec claim` と `exec scheduler` の `--owner` で使えます（PJR-0RYK）。
- 統合先との衝突が、訳の翻訳元の版の行だけのとき、`exec run` と `exec resume` が、合わさった原文から版を計算し直し、親の検証をやり直してから統合するようにしました。両側で訳が原文に合っていたときに限ります（PJR-J834）。
- `grade prune` を足しました。廃止・削除した文書の採点の記録を一覧し、`--yes` で消します（PJR-KWE8）。
- 運用手順の入口（`opr-index`）の template、非機能要件の 8 つの分冊で共通に使う recipe（`nfr-recipe`）、個別のシステム設計（`sysd`）の sample 2 本を足しました（PJR-HMPA、PJR-GVTC、PJR-TS6K）。
- 型の template を、日本語版と英語版で足しました。運用 5 種、非機能要件 9 種、影響調査 3 種、業務とデータ 7 種、図・議事録・進捗報告 3 種、外部連携・画面・CLI 仕様 5 種、システム機能と技術スタック 4 種です。`deliverable scaffold` でこれらの文書を作ると、章の見出しと記入欄のある雛形ができます。作成済みの文書は変わりません（PJR-E20X、PJR-FAD1、PJR-M5SQ、PJR-KT96、PJR-NEQ8、PJR-0EF1、PJR-JWX6）。
- YAML の template で、生成物の先頭に出すコメントを `leading_comment_template` に書けるようにしました（PJR-0EF1）。
- 成果物カタログの雛形の `full` に、事実台帳、オーケストレーターの運用メモ、ユースケース別の概念データフロー図、コマンドの画面仕様、個別のシステム設計、共通のデザイン、対象別の移行テスト計画・切替計画・運用移行計画を足しました（PJR-JE31）。
- 各 run が、commit と統合の直前に、`.git`・グローバルの設定・共有の設定・`.git/info/attributes` を、最初の agent を起動する前と比べ直すようにしました。並行する run の agent などが書いた設定を、hook や filter が動く前に見つけて止まります（PJR-WNF1）。
- in-place の登録簿の run に `--register-commit` を付けたとき、commit の前に、agent が生じさせた範囲の外の変更と `ready` への昇格を確かめて止めるようにしました。実行の前からあった利用者の変更では止めません（PJR-Q8WC）。
- `ready` への昇格、review の段によるプロダクトの変更で止めたとき、対象のパスと次の操作を result の申し送りに残すようにしました。job の親が止めたときの理由は、job の実行の記録に残ります（PJR-Q8WC）。
- オーケストレーターを起動すると、agent がプロジェクトの状況を読み、2〜3 文の挨拶と次の一手を 1 つ話すようにしました。前の会話の続きと、自分で最初の指示を渡した起動では話しません。`--no-greeting` で止められます（PJR-22J4）。
- 親の検証の前に、run が変えたテストの危険な処理を見つけて止める検査を足しました。文字列の組み立てなどで検査を避ける書き方は防げません（PJR-B229）。
- `grade list` と `grade run` に、条件のどれかに当たる文書を選ぶ `--any` と、連続失敗の上限に達した文書も選ぶ `--exhausted` を足しました。`grade list` も `--limit` を受け付け、どちらも 0 を上限なしと読みます（PJR-B3QG）。
- 実行の守りの受入条件を足し、設定ガイドに、SpecDojo と利用者の受け持ちと、使い方ごとに用意する環境を書きました。`SECURITY.md` に報告の対象と対象外、`CONTRIBUTING.md` に新しい抜け道への対応の基準があります（PJR-0PN1）。

### 変更

- 配布する設定から、claude の `git mv` と opencode の `sed -n` の許可を外しました。`git mv` は移動先に、`sed -n` は書き込みの命令に、ファイルの編集の拒否が効かないためです。agent がファイルを移すときは、移動先へ同じ内容を書いてから元を `git rm` で消し、行の範囲は opencode の read で読みます。配置済みの設定は変わりません。反映するには、`.specdojo/claude/settings.edit.json` の `"Bash(git mv *)"` と、`.opencode/agents/` の executor の `"sed -n *": allow` の行を消してください（PJR-DNM1）。
- Git ブランチ運用標準で、`release/<版>` を使えるようにしました。今までは `release/*` を切ることを禁止していました。入れてよい変更と `hotfix/<版>` との使い分けを書き、常設することと、公開の後も残すことは引き続き禁止します。パッチには、experimental への小さな追加と変更（利用者の移行の作業が要らないもの）も入れてよいことを書きました（PJR-VKDS）。
- `init` と `config init --project` が、標準の 8 ロールを書いた `pm-roles.yaml` を作り、設定に `roles_path` を書いて、最初の人に 8 ロールをすべて割り当てるようにしました。今までは最初の人の `roles` が空でした。使わないロールは後で外せます。すでにある project の設定と名簿は変わりません。前の版で作った project では、設定に `roles_path` を足して `npx specdojo init --project <project-id>` を流すと `pm-roles.yaml` が作られます。名簿の `roles` は手で書き足してください（PJR-CVYM）。
- 人が確定するタスクを `exec complete` で完了にするとき、確定判断が未記入か、確定用の result が無いと警告を出すようにしました。完了は今までどおり記録します（PJR-67HY）。
- オーケストレーターの skill 活用ガイドの会話の例を、各 skill がすることと、利用者に返る結果が分かる内容にしました（PJR-RA2X）。
- 非機能要件の型 9 種（`nfr-*`）と契約テストの型 5 種（`cbt-*`）を確定しました（`status: ready`）。
- 非機能要件の型で、要件一覧と測定の表の ID の列を `要件ID` に、`nfr-index` の見出しを「関連ドキュメント導線」に、その表の列を「判断記録」にそろえました。廃止・統合した要件 ID は欠番のまま残し、再利用しません。前の名前で書いた文書は、列と見出しの名前を変え、`nfr-usability` をプロジェクト文書に置いている場合はプロダクト文書へ移してください（PJR-DYN7）。
- 影響調査の型 4 種で列の名前をそろえました。`imp-business` の「実施時期」は「期限」、`imp-operations` の「運用判断への影響」は「判断・対応への影響」、サマリは「主な影響対象業務」「主な影響対象運用」です。切替計画と運用切替の入口の型（`cop-index`・`otp-index`）の見出しも、分冊の型にそろえました。前の名前で書いた文書は、列と見出しの名前を変えてください（PJR-0RHH）。
- 対象別の文書の `<term>` の決まりを、「用語集の論理名キー」から「対象を表す英小文字の名詞句。用語集に同じ概念の用語があれば合わせる」に直しました。前に付けた ID は変えなくてかまいません（PJR-0RHH）。
- 移行計画の template の体制・役割の表を、役割・担当・責務・連絡/判断の 4 列にしました。前の 3 列で書いた文書は、そのまま使えます（PJR-B1WJ）。
- schedule のタスクの実行で、プロジェクトリポジトリの統合先に入る成果の commit を、登録簿の項目の実行と同じく 1 件にまとめました。題名には、タスクの名前と起きたことが入ります（PJR-FF88）。
- `exec run --register --worktree` が、統合のたびに行っていた登録簿の専用ブランチの取り込みを、run の終わりの 1 回にまとめました。`exec(register): publish response for <file>` の commit は作りません（PJR-KCDX）。
- `register update --commit` の既定の commit の題名に、変えた章と欄の名前が入ります（PJR-ESD2）。
- 名簿と schedule の Role code の上限を 4 文字から 8 文字に広げ、数字も使えるようにしました。`catalog validate` は、完了条件の役割を `pm-roles.yaml` と照合します（PJR-0RYK）。
- `catalog validate` が、廃止した文書を指すカタログの項目を警告するようにしました（PJR-KWE8）。
- `exec run --resume` で、記録と違う統合先を指定したときは、作業を始める前に双方の名前を示して断ります。統合の前の検査が衝突で止まるときは、続け方も示します（PJR-2FQZ、PJR-J834）。
- 型の `recipe`・`sample`・`template` の宣言を見直しました。必要だがまだ無い型は項目を省き、不要な型は `not-needed` と書きます。新しく schedule の strategy を作ると、型がまだ無い成果物で進め方の選択が変わることがあります（PJR-BDKR）。
- 初期増員体制と問い合わせの見出しと列の名前を、「SLA」から「応答目標」に変えました（`otp-index`・`otp`・`mip-index`・`opd-index`）。`dmd-index` の「関連ドキュメント（必須）」は「関連ドキュメント」に変えました。作成済みの文書は、次に直すときに合わせてください（PJR-FCGR、PJR-Q471、PJR-RP62）。
- Git ブランチ運用標準で、独立した承認者のいない単独の運用では、merge commit・必須の検査の合格・本人の確認を条件に、承認なしで `main` へ昇格できることにしました。承認者が加わったら、承認の必須へ戻します（PJR-83A5）。
- 常設の worktree の名前を 5 つに限る決まりをやめました。記述の標準の「次に読む文書」の件数、共通ラベルの置き場、表の前に 1 文を置く対象も決めました（PJR-VXVM、PJR-XZMX、PJR-83A5）。
- 外部接続・規約・用語・図の記法・設計・管理などの型 39 種を確定しました（`status: ready`）（PJR-8JE9、PJR-BBR8、PJR-PTCA）。
- 文書・命名・版・運用・執筆の標準を、CLI の動きと実際の文書に合わせて直しました。コロンを含む ID は、クォートで囲んでも囲まなくてもかまいません。ガイドの導入のブロックの後ろに、任意のブロックを足せます。標準の付録の章は末尾に置けます（PJR-2FRY、PJR-2900、PJR-H3JF）。
- きぬやの会計連携の sample 12 種と、システム設計の sample 2 種を、型の決まりと組の中の整合で直しました（PJR-6JZY、PJR-YVPB）。
- `nfr-recipe` の、分冊ごとに足す列の説明を、確定済みの sample と template に合わせました（PJR-TR0Z）。
- 全体概要ガイドの既存の道具との比較表に、複数の agent の実行を管理する道具の行を足しました（PJR-JXM6）。
- 型の template 80 種、sample 14 種、`nfr-recipe`、標準 13 種を確定しました（`status: ready`）（PJR-66BQ）。
- Schema 版管理標準に、`1.0.0` を出すまでの例外を足しました。直し方が機械的に決まる変更は、minor 版に限り、既存の文書が検査に落ちる変更も `v1` のまま行えます（PJR-66BQ）。
- agent の名簿の template に `model` を足しました（PJR-05QZ）。
- `init` と `config init` が、新しい project の設定に、実行した環境の時間帯を `run.register_date_timezone` として書くようにしました。`init --devcontainer` と `devcontainer scaffold` は、同じ時間帯を `devcontainer.json` の `containerEnv.TZ` に書きます。今までは既定の UTC のままで、日本時間の朝 9 時前に起票・完了した項目の日付が、一覧で前の日になっていました。UTC の環境と読み取れない環境では書かず、変え方を画面に示します。導入済みの設定は変わりません。合わせ方は登録簿運用ガイドにあります（PJR-NEPT）。
- job の出力の review が review の記録のほかを変えたときの理由の文が、`commit-scope: integration blocked; paths=<対象パス>; …` になり、標準エラーにも出ます。統合しない動きは変わりません（PJR-XSE3）。
- 業務データ辞書と用語集の template から作った文書の先頭に、schema の宣言行が出るようにしました（PJR-VDDJ）。

### 不具合修正

- 契約テストの型で、道具の読み方と合わない例と、sample の抜けを直しました。`cbt-contracts` の「正本」の列の文書は wikilink で書き、`cbt-test-code` の tag には短い文書 ID を書きます。`unknown-source` や `unknown-id` が出る行は、この形に直してください（PJR-XVJM）。
- 用語集の型（`gl`）の検査のコマンドを、利用者のリポジトリで動く `npx specdojo-docs-lint` の形に直しました（PJR-B1WJ）。
- 非機能要件・業務・データ・連携・移行・運用の型の、矛盾と抜けを直しました。`dss` のプロダクト成果物の ID、`ifx-cmd` の値の一覧、`mip-index` と `imp-operations` の `based_on` に書ける範囲、`opr` の対象などです（PJR-DYN7・PJR-604Y・PJR-B1WJ・PJR-0RHH）。
- `based_on` に書ける範囲の決まりをドキュメントメタ情報標準に書き、`catalog validate` のエラーの文に、カタログの `depends_on` へ足すものを示すようにしました（PJR-QZ03）。
- 型と標準が挙げる検査のコマンドを、利用者のリポジトリで動く `npx` の形に直しました（PJR-YTRC、PJR-XZMX、PJR-QZ03）。
- `mtp`・`opr` の template で作った文書の ID が、入口の文書と重なる、または project の名前を欠く問題を直しました（PJR-RP62、PJR-FCGR）。
- 図の記法・進捗報告・議事録・影響調査・移行計画・設計・運用などの型で、決まりと例の食い違いを直しました（PJR-BDKR、PJR-RP62、PJR-FCGR、PJR-7FDF）。
- `deliverable scaffold --target` が、メタ情報を `x-spec-meta` に置く YAML のルートへ `id`・`status`・`rulebook` を書き足し、先頭のコメントを落とす問題を直しました（PJR-0EF1）。
- 成果物カタログの雛形の用語集の `path` を `.yaml` に直しました。前の雛形で作ったカタログは、手で直してください（PJR-JE31）。
- in-place の登録簿の run が、設定の変化で止まったことを記録できなかったときに、worktree の再開のコマンドを案内する問題を直しました（PJR-WNF1）。
- 登録簿の一覧（`pjr-index`）から派生ビューへのリンクが開けない問題を直しました。`specdojo register build` で作り直すと反映されます（PJR-05QZ）。
- executor が報告の `completion_status` に `completed` と書いたとき、終わった作業が未完了として止まる問題を直しました。知らない値は未完了のままで、書かれた値と使える値を理由に示します（PJR-D9SZ）。
- `catalog validate` が、SpecDojo に同梱のガイドや標準と、宣言したリポジトリの文書を指す `based_on` を「解決できません」と誤る問題を直しました（PJR-SMXC）。
- きぬやの会計連携とシステム設計の sample で、台帳の ID・契約の正本・テストの置き場の食い違いを直しました（PJR-VDDJ）。

## [0.22.5] - 2026-12-29

カタログ・起票・採点の不具合を直し、この版の知らない指定がある登録簿の項目を、実行の前に断るようにした版です。プロジェクトのデータの移行は要りません。

### 移行の注意

- 0.23.0 では、登録簿の項目に「調べるだけ」などの実行の決まりを書けるようになる予定です。0.22.4 までの版は、その決まりを知らないまま、ファイルを変えてよい作業として実行します。同じ登録簿を複数の人や環境で使っている場合は、0.23.0 を使い始める前に、全員が 0.22.5 以降へ上げてください。
- `register add` と `register update --topic` は、agent の許可の設定が読み取りを拒む名前（`secret` を含む topic など）を受け付けなくなりました。今ある個票がこの名前のときは、`exec run --register` が改名の方法を示して止まります。

### 変更

- 登録簿の項目に、この版の知らない欄があるときは、agent を起動する前に、欄の名前と更新の仕方を示して実行を断ります。表示・一覧・記帳は、今までどおり警告を出して続けます（PJR-M54H）。
- `config init` と `init` が、`.gitignore` に秘密情報と手元の設定の除外（`.env`・`.env.*`・`!.env.example`・`.claude/settings.local.json`・`.github/copilot/settings.local.json`）も足すようにしました。前からある行より前に置くため、利用者が書いた行の働きは変わりません。導入済みのリポジトリでは、`config init` を流し直すと足されます。`.env.production` のようなファイルを commit して共有する場合は、`.gitignore` の末尾に `!<path>` の行を足してください。すでに commit したファイルには効きません（PJR-T9D1）。

### 不具合修正

- 同梱の成果物カタログと雛形をそのまま展開すると、`catalog validate` が `based_on` を解決できないエラーで止まる問題を直しました。成果物カタログの雛形に、概念データフロー図の全体概要（`cdfd-overview`）も足しました。作成済みの文書とカタログは変わりません（PJR-Z80B）。
- agent の許可の設定が拒む名前の個票を作れてしまい、agent がその個票を読めない問題を直しました。題名から導く topic は、原因の語を除きます。採番した ID が原因のときは、ID を引き直します。避けられないときは、当たった規則を示して警告します（PJR-7F1M、PJR-9D8T）。
- 文書自身の `status` だけが変わったとき、`grade --changed-only` などが採点し直しに選ばないようにしました。前の採点の記録をそのまま使い、本文やほかの項目の変更は今までどおり見つけます（PJR-1QP2）。
- `HOME` の無い Windows で、`HOMEDRIVE` と `HOMEPATH` の指すフォルダの `.gitconfig` の変化を見落としていた問題を直しました。Git の設定の変化で止まったときの案内は、run の形（worktree か in-place）に合う続け方と、記録を commit してから再開する順を示します（PJR-0YV8）。
- 統合先で消した知らない欄が、個票の競合した統合で、古い値のまま残る問題を直しました（PJR-0YV8）。

## [0.22.4] - 2026-12-29

agent の実行の守りの穴を 1 つふさぎ、版の違う SpecDojo で同じ登録簿を使えるようにした版です。プロジェクトのデータの移行は要りません。

### 移行の注意

- 0.23.0 では、登録簿の記帳に新しい欄が加わる予定です。0.22.3 までの版は、知らない欄のある登録簿を読めずに止まります。同じ登録簿を複数の人や環境で使っている場合は、0.23.0 を使い始める前に、全員が 0.22.4 以降へ上げてください。
- run が `global-config`・`local-config`・`info` で止まったときに Git を止めるのは、変化を見つけた run と、その run が起動する子のプロセスだけです。設定を確かめて戻すまで、ほかの run・登録簿のコマンド・ふだんの Git も流さないでください。`sync` が有効なときは、止まったことは記録されず、タスクは `doing`、登録簿の項目は `in-progress` のまま残ります。設定を戻した後に、標準エラーに出たコマンドを流してください。

### 変更

- 登録簿の記帳に、この版の知らない欄があっても、止まらずに警告を出して読み書きを続けます。知らない欄は表示と集計から外し、追記や統合をしても値は残します。欄の名前以外の誤りでは、今までどおり止まります（PJR-A0HR、PJR-KQAA）。
- run の間にグローバルの Git の設定が変わったときは、その run はどのリポジトリでも Git を流さずに止まります。共有の Git の設定が変わったときは、同じリポジトリのほかの作業ツリーでも流しません。このとき、保護された設定の差分など、Git を使う記録は残りません。止まった後は、子のプロセスでも Git を流さず、次の agent・検証・新しいタスクも始めません。job を worktree で流すときは、親も設定の変化を確かめ、変化があれば出力を commit しません（PJR-2R1E、PJR-VFCR）。

### 不具合修正

- agent がグローバルの Git の設定に filter などを書くと、run を止めた理由を記録する間に、そのコマンドが動く問題を直しました。agent の終わりの後、ほかの Git を流す前に、グローバルの設定を確かめます。止まったことを記録する `exec block` や登録簿の記帳から動くこともありました。`.git` が同時に変わったときと、`~/.gitconfig` があるときの `~/.config/git/config` の変化も見つけます（PJR-2R1E、PJR-VFCR）。
- 個票に書いたブランチやタグの名前を、変更する場所のパスと読み、同じ名前を書いた項目どうしが「対象が重なる」として始まらない問題を直しました。プロジェクトと、宣言したリポジトリの枝の名前を、どちらにも同じ名前のファイルやフォルダが無いときに限って除きます（PJR-2AE7、PJR-KQAA）。

## [0.22.3] - 2026-12-28

agent の実行の守りを 0.22.2 に続けて強めた版です。`.env` を読み込まなくなりました。プロジェクトのデータの移行は要りません。

### 移行の注意

- リポジトリ直下の `.env` を読み込まなくなりました。agent の API の鍵や `SPECDOJO_PROJECT` などの設定を `.env` に書いていた場合は、`specdojo` を起動する側の環境変数へ移してください。`npx specdojo doctor` が、残っている名前を値を出さずに示します。製品のために置いている `.env` は、そのままで構いません。
- agent の許可の設定を使っているリポジトリでは、`npx specdojo update --files-only` で差分を確かめて取り込んでください。`.specdojo/claude/settings.edit.json` と `.specdojo/antigravity/settings.edit.json` に、`.git`・`.lefthook/`・`.lefthook-local/` への書き込みを拒む行が足されています。取り込まなくても、書き換えた後の検知は働きます。
- run の間に、`npm update` などで直接の依存の package の中身が変わると、run は `agent-config-write:` で止まります。依存の更新は、run の無いときに行ってください。
- in-place の実行の間に、同じ作業ツリーで人が Claude Code を使い、`.claude/settings.local.json` が書き換わると、run は `agent-config-write:` で止まります。原因を確かめて `--resume` で再開するか、`--worktree` で実行してください。
- copilot の許可から素の `git` を外した場合、agent が差分と履歴を読む手段は `specdojo git --` だけになります。`specdojo` を devDependency だけで入れているリポジトリでは、`specdojo` を PATH に置いてください。

### 変更

- どのコマンドも、`.env` の値を環境変数へ取り込まなくなりました。agent が作業ツリーに書いた `.env` の値が、後で起動する agent・親の検証・hook に渡ることと、製品用の値が agent に渡ることを防ぎます。起動する側の環境変数と、project の選択の順は変わりません。依存していた `dotenv` も外しました（PJR-VSDW）。

### 不具合修正

- agent が、作業ツリーで共有する Git の設定に filter や `gpg.program` などを書くと、run を止めた理由を記録する間に、そのコマンドが動く問題を直しました。agent の終わりの後、ほかの Git を流す前に、共有の設定と `.git/info/attributes` を確かめます（PJR-Q1TN）。
- agent が、直接の依存の package（`node_modules/<name>`）の中身と、lefthook の script（`.lefthook/`・`.lefthook-local/`）を書き換えると、統合の前に止まるようにしました。同じ中身の入れ直しと、workspace のリンク先のソースの変更では止まりません（PJR-Q1TN）。
- 作業ツリーの置き場をリポジトリの中にしていて、作業ツリーの `.git` が消えたとき、後のコマンドが主のリポジトリを対象にする問題を直しました。Git を流す前に止まります（PJR-Q1TN）。

### 型と文書

- exec 設定ガイドに、起動の前後で比べる範囲と、比べない範囲（依存が持つ依存、`.gitignore` の対象のフォルダの下の設定など）で利用者が確かめることを書きました（PJR-Q1TN）。

## [0.22.2] - 2026-12-28

agent の実行の守りを強め、0.22.1 までの不具合を直した版です。プロジェクトのデータの移行は要りません。

### 移行の注意

- agent の許可の設定を使っているリポジトリでは、`npx specdojo update --files-only` で差分を確かめて取り込んでください。`.specdojo/claude/`・`.specdojo/antigravity/`・`.opencode/agents/` のファイルに差分が出ます。編集済みのファイルは自動で上書きされないため、自分で足した設定を残して反映します。
- copilot を使っている場合は、`.specdojo/exec-defaults.yaml` の `--allow-tool` から `shell(git diff)`・`shell(git log)`・`shell(git show)` と、それぞれの `:*` の付いた形を手で外してください。
- 自分で足した許可に、素の `git diff`・`git log`・`git show`・`git grep` があれば外してください。これらはファイルへの書き出しや外部のコマンドの起動にも使えます。agent の読み取りには `specdojo git --` を使います。
- `.env` の一部の名前を取り込まなくなりました。`NODE_OPTIONS`・`PATH`・`GIT_*`・`npm_config_*` などを `.env` で渡していた場合は、SpecDojo を起動するシェルの環境変数で渡してください。
- agent が検査の道具・hook・agent の起動の設定を変えると、統合の前に止まるようになりました。これらの変更を agent に任せていた場合は、案を報告させ、人かオーケストレーターが反映してください。

### 変更

- 配布する agent の許可の設定から、素の `git diff`・`git log`・`git show`・`git grep` を外しました。ファイルへの書き出しや外部のコマンドの起動にも使えるためです。差分と履歴は `specdojo git --` で読みます。opencode のレビュー担当にも、`specdojo git --` の読み取りを許しました。lefthook の設定・agent の起動の設定・検査の道具の設定の拒否は、runner が守る範囲にそろえました（PJR-VZNZ）。
- 起動の前からあるブランチの upstream が run の間に変わると、run を `local-config` で止めるようにしました。人が既存のブランチへ `git push -u` を流した場合も止まるため、原因を確かめて `--resume` で再開してください（PJR-A4ZY）。
- executor・reporter の環境の `specdojo git` で、作業ツリーの外のファイルを読める指定を拒むようにしました。対象は、`diff --no-index` と外を指すパスの `diff`、差分の `-O<file>`、`blame` の `--contents`・`--ignore-revs-file`・`-S`、`grep` の `-f`・`--no-index`、`ls-files` の `-X`・`--exclude-from`・`--exclude-per-directory`、`rev-parse --resolve-git-dir`、`/` を含む `help` の名前です。オプションは、作業ツリーの中のファイルを指していても拒みます。代わりの読み方はコマンドリファレンスにあります。人とオーケストレーターの環境の動きは変わりません（PJR-VMSF）。
- `.env` から、Git・Node・npm・シェル・lefthook が起動するプログラムや読む設定を決める名前（`GIT_`・`npm_config_`・`LD_`・`DYLD_`・`LEFTHOOK` で始まる名前、`NODE_OPTIONS`・`PATH`・`HOME` など）を取り込まないようにしました。該当する行があると、件数を警告します。必要な値は、`specdojo` を起動する側の環境変数に設定してください（PJR-TCDM）。

### 不具合修正

- agent が作業ツリーの `.git` を別の置き場へ向け直すと、その後に runner が流す Git が、置き場の設定のコマンドを実行する問題を直しました。Git を流す前に `.git` とその指す先を起動の前と比べ、違えば `agent-git-state-write`（`git-dir`）で止めます。止めた後の再開・commit・merge・片付けでも、その作業ツリーでは Git を流しません（PJR-4XW9）。
- agent が `lefthook-local.yml` など、lefthook が読むほかの設定ファイルを作る・変えると、統合の前に止まるようにしました。今までは `lefthook.yml` と `.lefthook.yml` だけを見ていたため、runner の commit の hook が、agent の書いたコマンドを実行するおそれがありました。人が置いた手元の設定は、起動の前からあって変わらなければ止めません（PJR-CVE5）。
- agent の起動前後の Git の状態の比較が、設定が include するファイルの値、`.git/info/attributes`・`.git/info/exclude`、index の assume-unchanged・skip-worktree の印の変化を見落としていたのを直しました。`gh` が既存の remote に書く記録と、hook の管理ツールが退避する `<name>.old` では止まらなくなります（PJR-A4ZY）。
- `exec queue run` の段として流した `exec run` で、列の ID の環境変数が親の検証へ伝わり、正しい変更でもテストが失敗することがある問題を直しました（PJR-CBX6）。
- executor が報告したプロダクトの検証を、プロジェクトの検証と読み違えることがある問題を直しました。`npm run <script> --prefix <path>` の `<path>` に、本体の checkout の絶対パスと `$SPECDOJO_REPO_<NAME>` を書いた形も、そのプロダクトの検証として判定します。対象を示さないコマンドは、変更したプロダクトにその script があるとき、該当するプロダクトの検証がすべて通らない限り run を止めます（PJR-Z2FK）。
- 複数のリポジトリを扱うタスクで agent に渡す案内を直しました。`git` の例も、空白や `\` を含むパスを引用符で囲み、環境変数 `SPECDOJO_REPO_<NAME>` の使い所を分けて伝えます。worktree の置き場に書き込めないとき、Windows では `sudo chown` の代わりに、アクセス権を確かめる案内を出します（PJR-3D06）。
- `init --devcontainer` で provider を `codex,claude` のような順で選ぶと、導入の直後から `.devcontainer/` のファイルに差分の注意が出る問題を直しました（PJR-YMWR）。
- agent が、検査の道具の設定（`.remarkrc*`・`.prettierrc*`・`.markdownlint-cli2.*` など）と `.gitattributes`（どちらも下の階層を含む）、`.husky/`、`.github/actions/` を変えると、統合の前に止まるようにしました。今までは最上位の決まった名前だけを見ていました。これらを変える作業は、保護された設定の変更として人が反映してください（PJR-QMYP）。
- agent が、次に起動する agent の hook・許可・起動するコマンドを書ける場所を変えると、`agent-config-write:` で止めるようにしました。足したのは、`.github/` の `hooks/`・`extensions/`・`skills/`・`copilot/`・`mcp.json`・`lsp.json`、`.mcp.json`、`opencode.jsonc`、`.agents/` の `plugins/`・`agents/`・`hooks.json`・`mcp_config.json` など、`.agent/`・`.gemini/`、下の階層の `.claude/skills/` です。`.gitignore` の対象の `.claude/settings.local.json` と、opencode が起動時に使う `.opencode/package.json` の依存や `scripts` も見ます。人が前から置いたファイルが変わらなければ止まりません（PJR-H0DQ・PJR-29PN）。
- 作業ツリーに agent が書いた `.env` と、共有の Git の設定の `core.fsmonitor` から、SpecDojo が流す Git や Node が外部のコマンドを実行しうる問題を直しました。SpecDojo が起動する Git では `core.fsmonitor` を使いません（PJR-TCDM）。
- 保護された設定の変更で止めたとき、result に書く差分の、認証情報を含みうる値を `[REDACTED]` に伏せるようにしました。伏せた差分は `exec handoff apply` で適用できないため、残っている作業ツリーで確かめて手で反映します。申し送りに `_TODO_` の文字があると、止めたときの記録で申し送りが消えていた問題も直しました（PJR-QMYP）。
- 本体の作業ツリーで agent を動かすとき、起動前後の保護の確認は、起動の前から `.gitignore` の対象の最上位のフォルダの中で、下の階層の設定を探しません。`tmp/` などの大きいフォルダで遅くなることと、そこへのほかの作業の書き込みで止まることを防ぎます（PJR-9ZYH）。
- クイックスタートと環境の準備ガイドの、手順の誤りと抜けを直しました。クイックスタートでは、agent が作った strategy を上書きしうるコマンドの並びを分け、起票・close・個票の記入を commit する時点と、実行が止まったときの参照先を足しました。環境の準備ガイドでは、Copilot と Antigravity の CLI の導入、Dev Container を使うときに読む順番、Windows で WSL が要る条件を書きました（PJR-G1Z3）。
- `grade` の大きさの指標が、ガイド・リファレンス・標準で、検証や承認を主題として説明する章（「検証結果の判定」など）を、文書そのものの運用・検証の章と数えないようにしました。「見直し条件」「この文書の検証」のように文書そのものを扱う章は、今までどおり数えます（PJR-ZXBD）。
- lefthook を使うリポジトリで run を並べると、別の作業ツリーからの hook の入れ直しを agent の変更と誤り、`agent-git-state-write`（`hooks`）で止まる問題を直しました。hook の中の lefthook の実行ファイルのパスだけが変わり、新しいパスの中身が主の作業ツリーの実行ファイルと同じで、agent の作業ツリーの外にあるときは止めません（PJR-V4KJ）。

## [0.22.1] - 2026-12-28

0.22.0 の不具合を直した版です。プロジェクトのデータの移行は要りません。

### 移行の注意

- Dev Container を使うリポジトリでは、`npx specdojo update --files-only` で `.devcontainer/devcontainer.json` に差分が出ます。取り込むと、次にコンテナを作るときから、ホスト側の worktree の置き場を利用者の権限で作ります。すでに root で作られた置き場は変わらないため、`npx specdojo doctor` が示すコマンドで直してください。取り込みは任意で、取り込まなくても今までどおり動きます（PJR-T7VV）。

### 不具合修正

- executor・reporter の環境の `specdojo git -- -C <path>` が、プロジェクトリポジトリと、対象 project の `repos` に宣言したリポジトリの作業ツリーを読めない問題を直しました。0.22.0 は `-C` を一律に拒むため、agent がほかのリポジトリの履歴を読めずに止まることがありました。通すのは読み取りのコマンドだけで、`external_projects` の作業ツリーと、宣言していないリポジトリは拒みます（PJR-B2PE）。
- executor・reporter の環境の `specdojo git` で、`--` をオプションの値にした書き方（`grep -e -- --open-files-in-pager=<command>`、`diff --no-index -S -- --output=<file>` など）、`blame -- <file> --output=<file>`、数字とつなげた `grep -5O<command>` が、ファイルへの出力と外部のコマンドの起動の禁止をすり抜けていたのを直しました。これらの指定は `--` の後ろでも拒みます。`-` で始まるパスは `./` を付けて書いてください。人とオーケストレーターの環境の動きは変わりません（PJR-C17R）。
- プロダクトリポジトリの script を流すときに、executor が agent の許可の設定で拒まれる書き方を選んで止まることがあったため、通る書き方（`npm run <script> --prefix <path>`）を案内するようにしました。この書き方で task の作業ツリーを指した検証を、そのプロダクトの検証として判定します。許可の設定は変えていません（PJR-78KN）。
- Dev Container を作った後に、ホスト（WSL など）から直接 `exec run --worktree` を流すと、worktree の置き場が root のもので止まることがある問題に対処しました。置き場に書き込めないときは、項目を着手にする前に止まり、原因と直すコマンドを示します。`doctor` には、置き場に書き込めないときだけ `worktree base` の行が出ます（PJR-T7VV）。
- `init --devcontainer` で copilot を選ぶと、導入の直後から `.devcontainer/devcontainer.json` の差分の注意が出て、案内のとおり更新すると Copilot の拡張が外れる問題を直しました。copilot を選んだときの「未知の provider」の注意も出なくなります（PJR-HRN6）。
- `register renumber` と `register update --topic` が書き込みの途中で失敗したとき、個票・イベント・参照を始める前の状態に戻すようにしました。以前は新旧の個票が両方残り、原因を除いてもやり直しが断られました。戻せないファイルがあれば、そのファイルと直し方を示します（PJR-C1GB）。
- `specdojo-onboarding` の skill とクイックスタートが、project の名前を設定の `name` で変えられると案内していたのを直しました。名前は人の名簿の `title` に入ります。skill を取り込むには `npx specdojo update --files-only` で差分を確かめてください（PJR-BWSK）。

### 型と文書

- 環境の準備ガイドに、Dev Container を作った後の扱い（`devcontainer-lock.json` の commit、開発サーバーのポート、新しいサイトの `package.json` の用意）を足しました（PJR-0VMB）。
- クイックスタートに、複数の環境で SpecDojo の版をそろえる理由と手順を、exec の worktree のガイドに、1 件の commit で統合した後の途中の commit の残し方を足しました（PJR-WGPZ）。

## [0.22.0] - 2026-12-27

commit の履歴を読みやすくし、agent の実行の守りと、評価・review の判定を強めた版です。`register log` で、記帳を除いた変更を 1 項目 1 行で追えます。プロダクトの commit の題名は、項目の題名でなく、その回に変えた中身になります。

更新した後の最初の `exec run` の前に、プロダクトのリポジトリ（`repos`）の commit とブランチの形が変わることを確かめてください。プロジェクトのデータの移行は要りません。

`npx specdojo update --files-only` は、最初に 1 回流して差分を確かめれば足ります。下の各項目にある `update` の案内は、その差分の読み方です。何もしなくても動きが変わるのは、「プロダクトのリポジトリ」「commit の履歴を読む手順」「agent の設定と実行」「schedule・評価・定期実行」の項目です。

### 移行の注意

#### すべてのリポジトリ

- 同じリポジトリを使う環境は、SpecDojo の版をそろえてください。0.21.0 は新しい統合の形を読めないため、0.22.0 が統合した run を未統合とみなします。0.22.0 で統合した run の再開と `exec worktree prune` は、0.22.0 で行ってください（PJR-797D）。新しい版で `.devcontainer/` のファイルを「残す」と記録すると、0.21.0 以前の版では見直しの注意が出ます（PJR-B8M4）。新しい `recommended` を取り込んだ Dev Container は、0.21.0 の `update --files-only` が `full` と見誤り、Ollama などを足す差分を出します（PJR-26KJ）。
- 送る範囲の表示で許可を聞かれないようにするには、`npx specdojo update --files-only` で差分を確かめ、オーケストレーター用の設定（claude・codex・antigravity・opencode）と指示文を一緒に更新してください。指示文は新しいコマンド `push-range` を使うため、同じリポジトリを使う環境の SpecDojo を先に更新します（PJR-VDET）。
- オーケストレーターの指示文は、新しい skill `specdojo-commit-message` を参照します。指示文を更新するときは、skill も一緒に足してください。`npx specdojo update --files-only --apply-unmodified` は、手を加えていない写しの更新と一緒に、新しく配るファイルも足します。消したファイルと「置かない」と記録したファイルは戻しません（PJR-68P7、PJR-932S）。

#### プロダクトのリポジトリ（`repos`）を使う場合

- `repos` に `branch_template`・`commit_subject_template`・`merge_message_template`・`commit_body` を書いていないプロダクトのリポジトリでは、更新の後の run から、作業ブランチ・commit・merge commit の形が変わります。以前の形（`exec/<project-id>-<ID>` と `exec(register <ID>): <タイトル>`、本文なし）を保つ場合は、`repos` の要素に次の 5 つを足してください（PJR-7VTQ）。

  ```json
  {
    "branch_template": "exec/{project}-{id}",
    "commit_subject_template": "exec(register {id}): {title}",
    "commit_subject_source": "item",
    "merge_message_template": "exec(register {id}): {title}",
    "commit_body": false
  }
  ```

  更新の前に始めた run は、再開しても同じ作業ブランチを使い続けます。新しい既定の `feature/<topic>` が手で作ったブランチと同じ名前になると、run は作業を始める前に止まります。個票の topic を変えるか、`exec run --branch <repo>=<name>` か `branch_template` で名前を変えてください。CI・ブランチ保護・片付けのスクリプトが `exec/*` を対象にしている場合は、対象を見直してください。

- 上の設定とは別に、更新の後の run から、プロダクトの commit の題名が項目の題名でなく、その回の変更の要約になります。今までの題名を使うには、`repos` の要素に `"commit_subject_source": "item"` を足してください。`commit_subject_template` などで以前の形に戻しているリポジトリにも要ります（PJR-5VSS）。

#### commit の履歴を読む手順やスクリプトがある場合

- プロジェクトリポジトリの記帳の commit の題名が変わります。`git log --grep` などで `docs(register <ID>): start …`・`exec(register <ID>): wait` を探している手順は、本文の `Register-Event:` の行で探すように直してください。以前の commit は変わりません（PJR-797D）。
- `exec run --register --worktree` の統合が、merge commit でない 1 件の commit になります。統合した exec ブランチは統合ブランチの祖先になりません。`HEAD^2` を exec ブランチとみなす手順は、本文の最後の段落にある `Integrated-Exec-Commit:` の行を読むように直し、`git branch --merged` や `git branch -d` で片付ける手順は `exec worktree prune` に替えてください。この commit には `commit-msg` hook が流れません。中身のある `pre-merge-commit` hook があるリポジトリと、Git が 2.38 より前の環境では、今までの 2 件の形になります（PJR-797D、PJR-SQKP）。
- `commit.gpgSign` を有効にしている環境では、1 件の統合の commit にも署名します。署名できないと、統合先を変えずに止まります。端末の無い実行では、署名の道具を入力なしで使えるようにしてください（PJR-SQKP）。
- 同期用のブランチの取り込みの題名を完全一致で見分けている手順は、先頭一致に直してください。`register branch-merge` は、ファイルが変わらないときに `Sync branch brings no file change; no merge commit made.` を出し、merge commit を作りません（PJR-CRMQ）。

#### agent の設定と実行

- claude を使っている場合は、`npx specdojo update --files-only` で `.specdojo/claude/settings.edit.json` を更新し、増えた保護の場所を agent の編集の禁止に加えてください。更新しなくても、runner が統合の前に止めます（PJR-94X6）。
- 増えた保護の場所（`.github/instructions/`・`.devcontainer/`・`opencode.json`・`.npmrc` など。全体は下の「変更」の PJR-94X6 の項）を agent に直させている task は、人が行う形に変えてください。agent が直すと、run が `agent-config-write` で止まります（PJR-94X6）。
- 自作の Job・skill・個票の指示などで、executor・reporter に SpecDojo の書き込みのコマンドを流させている場合は、指示から外してください。agent の環境では、一覧に無いコマンドを終了コード 1 で拒みます。`register add`・`register close`・`exec run`・`exec complete`・`deliverable scaffold`・`grade run`・`config scaffold` などが当たり、`--dry-run` を付けても拒みます。起票・実行・設定の書き出しなどは人かオーケストレーターが流し、run の commit と状態遷移は runner に任せます。通すコマンドの一覧は、オーケストレーターのコマンドリファレンスの「executor・reporter の環境で通すコマンド」にあります（PJR-0ETK）。
- run の間に `git branch -f`・`git fetch origin <branch>:<branch>`・既存の tag の付け替え・global の Git 設定の変更を行うと、走行中の run が統合の前に止まります。止まったときは、原因を確かめて `--resume` で再開してください。VS Code がつなぎ直しで `credential.helper` を書き直す変化では止まりません（PJR-JTFM、PJR-XAPV）。
- cron・CI・裏での実行など端末の無い実行で、画面を出さない askpass（`GIT_ASKPASS` など）に Git の認証を任せていた環境では、credential helper を設定してください。たとえば、VS Code の端末が設定する askpass に頼り、その端末から裏で実行している環境が当たります。`orchestrator attach` の fetch も、端末の有無によらず askpass を使いません（PJR-ACZD）。

#### schedule・評価・定期実行を使う場合

- 人が行うタスク（`execution: human`）を agent の名前や `specdojo-orchestrator` で `exec complete` している手順やスクリプトには、`--msg` で理由を付けてください。理由が無いと記録せずに止まります（PJR-NM1Q）。
- review の後ろに人の確定のタスクが無い schedule では、verdict が `incomplete` の review が完了にならず blocked になります。指摘を直して review をやり直すか、確定の段を足してください（PJR-7TJR）。
- 依存先や rulebook などの記録が無い古い評価結果は、次の review の前に一度だけ採点し直します。その分、agent の実行が増えます（PJR-S7X7）。
- `rtn-*.yaml` を使っている場合は、更新の後に `npx specdojo routine validate` を流し、スキーマに無いキーのエラーが出たら直してください。直すまで、その routine は実行されません（PJR-GCW9）。

#### Dev Container・hook を使う場合

- project を作る前に `init --devcontainer` か `devcontainer scaffold` で Dev Container を作った場合は、`.devcontainer/devcontainer.json` と `.devcontainer/post-create.sh` に差分の注意が出ます。`../worktrees` と `../<リポジトリ名>-worktrees` にある作業中の worktree を統合・撤去してから、`npx specdojo update --files-only` で取り込み、コンテナを作り直してください（PJR-8WGR）。
- Dev Container の `recommended` を使っている場合は、`npx specdojo update --files-only` で `.devcontainer/devcontainer.json` と `.devcontainer/post-create.sh` に差分が出ます。取り込むときは両方を更新し、コンテナを作り直してください。約 50 MB 増えます。要らない場合は、残す理由を記録できます（PJR-26KJ）。
- `full` を選んで Slidev を使っている場合、導入済みの環境ですることはありません。新しく `full` で作る環境と、`devcontainer scaffold --preset full --force` で作り直した環境には Slidev が入らないため、型の活用ガイドの「Slidev を自分で入れる」で足してください。`full` で入った Slidev を外したい場合の手順も、同じガイドにあります（PJR-DRY5）。
- 前の版で `.devcontainer/` のファイルを「残す」と記録し、フォルダ名の違う clone や worktree でも使う場合は、`npx specdojo update --files-only` で記録し直してください。記録したときと同じ名前のフォルダでは、することはありません（PJR-B8M4）。
- 実行記録の検査を hook か GitHub Actions で使っている場合は、`npx specdojo update --files-only` で差分を確かめ、`tools/specdojo-evidence-scan.mjs` を更新してください。`npx specdojo config scaffold --lefthook --force` でも更新できますが、`lefthook.yml` と `tools/` の配布ファイルの手直しを上書きします。`main` への push を拒む設定を使っている場合は、`--protect-main` も付け直さないと外れます（PJR-7FAS）。

### 追加

- commit メッセージの書き方の skill `specdojo-commit-message` を配るようにしました。題名・本文・流し直しの書き分け・リポジトリごとの違いを扱い、リポジトリに独自の決まりがあればそちらを優先します。Git ブランチ運用標準とオーケストレーターの指示文は、この skill を参照します（PJR-68P7）。
- `specdojo register log` を足しました。記帳の commit を除き、登録項目ごとに 1 行で、日付・状態・結論と、変えたリポジトリの commit を表示します。項目の無い commit は別の一覧になります。期間・状態・件数で絞れ、`--json` でも出せます（experimental、PJR-TWKF）。
- `repos[].commit_subject_source` で、プロダクトの commit の題名の元を選べるようにしました。`change`（既定）は変更の要約、`item` は項目の題名です（PJR-5VSS）。
- 統合ブランチに取り込んでいない記帳が手元の同期用のブランチにあるとき、登録簿のビューの作り直しと、統合ブランチの `guarded-push`・`push-range` が警告するようにしました（PJR-CRMQ）。
- `specdojo push-range` を足しました。`guarded-push` が送るブランチ・remote・commit の範囲・件数・先端を、送信せずに表示します。remote への接続と認証は要ります。`guarded-push --dry-run` と同じ結果で、`guarded-push` を必ず聞く権限の設定のまま、範囲の表示だけを許可できます（PJR-VDET）。
- 別のリポジトリの project（`external_projects`）への `register add` でも `--section` / `--section-file` を使えるようにしました。起票と章の記入が 1 件の commit で済みます。相手のリポジトリには SpecDojo 0.10.0 以上が必要です（PJR-EN3C）。

### 変更

- executor が書いた commit の題名を `commit-msg` hook が拒んだときは、項目の題名で 1 度だけやり直し、理由を `integrate.log` に残すようにしました（PJR-SQKP）。
- 統合の直前に統合先が進んだときは、止まらずに、新しい先端の上で commit を作り直すようにしました（PJR-SQKP）。
- 対応結果を退避した直後に実行が落ちても、executor からの再開で、前の対応結果を個票へ戻すようにしました。今の個票と合わせられないときは、両方を残して場所を示します（PJR-SQKP）。
- `update --files-only` が、消したファイルと「置かない」と記録したファイルを、理由と戻し方とともに別の一覧で示すようにしました。配布の記録が無い古いリポジトリでは、無いファイルを新しく配るファイルとして扱います（PJR-932S）。
- executor がプロダクトの commit の本文を書くとき、読み手が疑問に思う別の案を採らなかった場合は、その理由も書くよう指示するようにしました（PJR-68P7）。
- プロダクトのリポジトリの commit の題名に、executor が書いたその回の変更の要約を使うようにしました。同じ項目を流し直しても、同じ題名が並びません。`(run N)` は、題名が前の commit と重なるときと、使える要約が無く項目の題名に戻したときだけ付きます。題名と本文は、そのリポジトリの直近の commit と同じ言語（日本語か英語）で書くよう指示します。`rerun_commit: "fixup"` の流し直しは、今までどおり `fixup! <最初の題名>` です。要約を使えない条件は、設定リファレンスの「`repos` のキー」にあります（PJR-5VSS）。
- `exec run --register --worktree` がプロジェクトリポジトリへ積む commit を減らしました。実行の結果は、同じ題名の merge commit を作らず 1 件で入り、同期を使う project では、対応結果の転記と確認待ちへの遷移も 1 件になります。競合の解決が要るときなどは、今までどおり merge commit になります（PJR-797D）。
- 記帳の commit の題名を `docs(register PJR-XXXX): 確認待ち: <題名>` のように、起きたことを先頭に置く形にしました。語は `output_locale` の言語で書きます。本文に状態の変化・理由・`Register-Event:`・`Refs:` が入ります（PJR-797D）。
- 同期用のブランチの取り込みを減らしました。項目ごとの worktree を作る前は、その項目か依存先の記帳が増えたときだけ取り込み、ファイルが変わらない取り込みでは merge commit を作りません。題名には、取り込んだ項目が載ります（PJR-CRMQ）。
- Git ブランチ運用標準に、マイナーは `develop`、不具合の修正だけのパッチは `main` から切る `hotfix/<版>` から出す使い分けを足しました（PJR-VKB5）。
- 帳票仕様の完成例（`bds-sample`）で、期間内に販売も欠品も無い取扱商品も明細に載せるようにしました。店主代表が、仕入れを見送る商品を報告から判断できます（PJR-V3KD）。
- 概念データストア定義の完成例（`cdsd-sample`）の商品台帳に、ほかの完成例が使う販売状態（販売中・販売停止・終売）を足しました（PJR-80X9）。
- exec の設定と運用のガイドの、繰り返しの説明と詰まった段落を整理しました。統合の段だけを再開する扱いは「統合段だけの再開」にまとめ、配布していない設計書への参照は、配布している文書への参照と説明に替えました。動作は変わりません（PJR-A3VV）。
- 「SpecDojo の考え方」の継続的仕様工学（CSpE）の定義に、対象として要求と要件を加えました。技（Waza）のガイドの英語版で、Spec道の訳を Spec-Dō (the way of specification) にそろえました（PJR-PE0W）。
- agent の実行環境（`SPECDOJO_AGENT_ROLE` がある環境）では、CLI が、読み取り・検査・生成物の作り直しと、計画の todo が使う `catalog plan prompt`・`catalog plan scaffold`・`catalog scaffold`・`schedule strategy generate`・`schedule build` だけを通すようにしました。登録簿の起票と状態遷移、exec の実行と記帳、設定の書き出し、push などは入口で拒みます。`specdojo git` も読み取りだけを通し、`-C`・`-c`・`--git-dir`・`--work-tree` などの指定を拒みます。人とオーケストレーターの操作は変わりません（PJR-0ETK）。
- agent が書き換えると hook や後の agent の動きが変わるファイルを、保護された設定に加えました。対象は `tools/specdojo-*.mjs`・`tools/install-lefthook.mjs`・`.github/instructions/`・`.github/copilot-instructions.md`・`opencode.json`・`.npmrc`・`.remarkrc.yaml`・`.gitattributes`・`.devcontainer/` です。agent がこれらを変えた run は `agent-config-write` で止まり、統合されません。起動の前後の比較は `node_modules/.bin` と `node_modules/@specdojo` も見ます（PJR-94X6）。
- `routine validate` と routine の読み込みで、`rtn-*.yaml` の最上位・`trigger`・`policy` にスキーマに無いキーがあると、検証エラーにするようにしました。該当する routine は、直すまで実行されません（PJR-GCW9）。
- `develop` の上で `init` か `config init --project` が新しい project を作ると、設定に `"integration_branch": "develop"` を書くようにしました。すでにある project の設定と既定値は変わりません（PJR-6JDC）。
- `init` の「次の手順」は commit を先に案内し、既定値の表示に使った値を出すようにしました（PJR-6JDC）。
- 評価不能（review の前の採点が再試行の後も失敗した場合と、verdict が `grade-unavailable` の場合）で review のタスクを止めるとき、止めた範囲（`scope=`）と補完の担当（`owner=`）を理由に残すようにしました。担当は schedule のタスクの `owner` で、無いときは未定と書きます（PJR-VJP2）。
- 「記録のイベントの版と移行ガイド」に、実行証跡（`evidence.json`）と段の状態（`pipeline-state.json`）の版を上げるときの決まりを足しました。動作は変わりません（PJR-CKCH）。
- schedule の review で verdict が `incomplete` のとき、同じ成果物の後ろに人の確定（`execution: human` の finalize）のタスクが無ければ、完了を記録せず blocked にするようにしました。理由に、直す点と起票の案内を残します。確定用の result が差し戻しのタスクは、`exec complete` で完了を記録できません（`--force` でも同じです）。確定判断を承認とも差し戻しとも読み取れないときは、警告を出して完了を記録します（PJR-7TJR）。
- `exec complete` が、担当のロールを持たない主体の完了に警告を出すようにしました。記録は止めません。意図した記録では `--allow-owner-mismatch` を付けると、警告の代わりに event に残します（PJR-NM1Q）。
- `grade run` が、評価役と、文書を最後に書いた agent（exec の実行記録の executor）を評価の前に照合するようにしました。名簿の同じ agent なら警告し、評価結果の `editor_match` に残します。`.specdojo/exec-defaults.yaml` の `run.grade_same_agent: stop` で、評価を始めずに終わらせることもできます（PJR-K609）。
- 登録簿の項目から作る plan で、個票の入力を引用で区切り、指示ではなく前提として読むことを明記しました。入力に見出しや閉じないコードの囲みがあっても、plan の章は崩れません（PJR-1085）。
- agent の起動前後の Git の状態の比較に、ほかの branch と tag の移動、agent の worktree から積まれた stash、hook のファイル、global の設定の変化を加えました。変化があると統合の前に止まります。VS Code が Dev Container へつなぎ直すときの `credential.helper` の書き直しでは止まりません。global の設定の値は記録も表示もしません（PJR-JTFM）。
- Dev Container の `recommended` の preset に ripgrep・fd・fzf・yq・shellcheck・shfmt を足しました。`minimal` の生成物は変わりません（PJR-26KJ）。
- README・Quick Start・Git ブランチ運用標準の案内を、プロジェクトリポジトリを `main` で始め、project ごとの統合ブランチ `project/<project-id>/develop` をオーケストレーターとの対話で作る形に変えました。`develop` で始めたリポジトリは、そのまま使えます（PJR-CCCY）。
- `orchestrator brief` の段階 1 の案内を、作って切り替える `git switch -c <統合ブランチ>`（今の commit がローカルの `main` に含まれるときは `main` から）に変えました。`init` の「次の手順」も、統合ブランチがまだ無いとき、commit の後にこの手順を示します（PJR-CCCY）。
- Dev Container の `full` の preset から Slidev を外しました。`full` は `recommended` に Ollama 接続と cron を足す構成になります。`update` は、導入済みの Slidev の拡張を外す差分を出しません（PJR-DRY5）。
- `init` と `config scaffold` の `--slidev` を非推奨にしました。この版では今までどおり動き、代わりの手順の場所を表示します。その後の版で廃止します（PJR-DRY5）。
- `grade run` の `--path` で指定した文書について、前回の評価と `--target` が違うときと、ガイド・思想・標準・リファレンスを `--target kata` で評価しようとしたときに、評価の前に警告するようにしました。評価は止めません（PJR-QW66）。
- exec 運用ガイドと exec 設定ガイドから章を分け、「成果物・型の作成ガイド」と「exec 結果の判定・再開ガイド」を日英で追加しました（PJR-MFVM）。
- 型・型の適用・技・流の語の定義の正本を、全体概要ガイドから「SpecDojo の考え方」へ移しました。計画と結果のガイドは、「deliverable指定の解決」と「既存記録の移行」を独立した章にしました（PJR-GAHE）。
- プロダクトのリポジトリ（`repos`）に書式の設定が無いときの既定を、一般的な形に変えました。作業ブランチは `feature/{topic}`、commit の 1 行目は `{type}({scope}): {title}`（scope が無ければ括弧ごと省く）、merge commit は `Merge branch '{branch}' into {target}` になり、executor が報告した変更の理由が commit の本文に入ります。末尾の `Refs:` はこれまでどおり付きます。設定に書いた値、SpecDojo の記帳の commit、プロジェクトリポジトリの作業ブランチは変わりません（PJR-7VTQ、決定は PJR-QFTZ）。
- `commit_body_instructions` は、`commit_body` を書かなくても指定できます。`commit_body: false` とは一緒に指定できません（PJR-7VTQ）。
- `@specdojo/docs-site` を 0.13.2 にし、文書サイトのメニューに「成果物・型の作成ガイド」と「exec 結果の判定・再開ガイド」を足しました。`@specdojo/docs-lint` は 0.10.0、`@specdojo/update` は 0.1.2 のままです。

### 不具合修正

- hook が commit を拒んだときに表示する理由に、Git の改行の警告（`LF will be replaced by CRLF` など）が出て、本当の理由が隠れることがあったのを直しました。Windows の既定の設定（`core.autocrlf=true`）で起きていました（PJR-1H73）。
- project を作る前に `init --devcontainer` や `devcontainer scaffold` を流すと、`exec run` の worktree の volume の置き場が、後で作る project の `worktree_base` と食い違い、導入の直後から差分の注意が出る不具合を直しました。project が無いときは、project と同じ `../<リポジトリ名>-worktrees` を使います（PJR-8WGR）。
- 新しい版で新しく配るファイルが、`update --files-only --apply-unmodified` で入らず、`orchestrator brief` の注意と `doctor` の件数にも出ない不具合を直しました（PJR-932S）。
- 別のリポジトリの project（`external_projects`）への `register add` で、`--commit-type`・`--commit-scope`・`--target-path`・`--target-rulebook` が黙って捨てられる不具合を直しました。相手の個票に入ります。相手のリポジトリには、`--target-path`・`--target-rulebook` は SpecDojo 0.4.7 以上、`--commit-type`・`--commit-scope` は 0.6.0 以上が必要で、古い場合は起票の前に止まります。明示した `--origin-repository` が渡らない場合があったのも直しました（PJR-9212）。
- Windows で、specdojo が先に終わると、同期の通信の Git が時間の上限まで残ることがあったのを直しました（PJR-ACZD）。
- `update --files-only` で「残す」と記録した `.devcontainer/` のファイルが、フォルダ名の違う clone や worktree で「source changed」と扱われ、見直しの注意が出る問題を直しました（PJR-B8M4）。
- Windows で、リポジトリや一時ディレクトリを短い名前（8.3 形式、`RUNNER~1` など）のパスで開いたときに、Git が返す長い名前のパスと別の場所とみなす誤りを直しました。task worktree の取り違えを防ぐ検査（`exec worktree remove`・やり直しの前の片付け・`exec handoff apply`）、参照ディレクトリの重なりの検査、採点の記録の置き場、テストの収集（CBT）の場所、端末ごとの状態の置き場、一時ディレクトリの根での `init` の拒否が対象です（PJR-3XEB）。
- 登録簿などの同期を使う project で、ほかの実行と重なって飛ばした routine の回に完了の印が付き、流し直されない不具合を直しました。印を外し、次の `routine run --due` が流します（PJR-GCW9）。
- 1 時間を超える `routine run` のロックが奪われ、routine が並行に流れて状態の記録が消える不具合を直しました。ロックは実行中のプロセスが更新し続け、落ちたプロセスのロックは 30 秒後に回収します（PJR-GCW9）。
- `repos` を宣言した project で、変更の無いプロダクトや `branch-only` のプロダクトがあると、何も統合していない run でも `--resume-from executor` が断られる不具合を直しました。プロダクトの merge の直後に止まった run は、Git の状態で確かめて断ります（PJR-AC7B）。
- schedule の review の間に対象の文書が変わったとき、runner が内容の変化を見つけ、完了を記録せず `changed-during-review` として止めるようにしました。続けるには、`exec release` の後に review を最初から実行します（PJR-XFPZ）。
- 依存先の文書・rulebook・書き方の標準・観点の内容が採点の後に変わったとき、review の前に採点し直すようにしました。これまでは、対象の文書の内容が同じなら古い採点のまま review に進んでいました（PJR-S7X7）。
- 一括の `init` と `config init --project` に渡した `--nickname` が手元の設定に保存されず、`orchestrator brief` が `missing-nickname` を出していたのを直しました（PJR-6JDC）。
- commit が 1 つも無いリポジトリで、`orchestrator brief` が失敗するブランチの作成を案内していたのを、最初の commit の案内に直しました（PJR-6JDC）。
- 再採点の指示に、今の文書に適用しない観点の前回の指摘が混ざり、採点が確定しないことがあったのを直しました。除いた指摘は警告し、観点ごとの件数を評価結果の `previous_findings.not_applicable` に残します（PJR-FCG1）。
- 専用ブランチの同期が時間の上限や認証の失敗で止まったときの案内と、記帳の同期に失敗したときの復旧の案内を、`output_locale` の言語で出すようにしました。これまでは設定によらず英語でした（PJR-F74R）。
- `exec plan` で計画だけを作り、まだ実行していない run に、`exec validate` が result と evidence の欠けを報告しないようにしました。前の版で作った計画だけの run は、`exec plan` をやり直すと対象になります（PJR-V67A）。
- `orchestrator attach` で claude を使うとき、裏で shell や agent が動いている間も、待ち受けなら通知が入るようにしました。`--restart-on-update` の再起動は、裏の処理が終わるまで待ちます（PJR-A7JR）。
- `init` で Slidev（`--slidev`）や Git hook（`--lefthook`）の依存を足したとき、`package-lock.json` にも足すようにしました。直後に Dev Container を作っても `npm ci` が失敗しません。lock を直せないときは元のまま残し、最後の「次の手順」でホストの `npm install` を案内します（PJR-KYX0）。
- 実行記録の伏せ字と commit のときの検査が、`DB_PASSWORD`・`client_secret` のように接頭辞の付いた名前と、`token` への代入を見つけるようにしました。`${NAME}` などの参照と仮の値は対象にしません（PJR-7FAS）。
- 端末の無い実行と `orchestrator attach` の fetch で、`GIT_ASKPASS`・`core.askPass`・`SSH_ASKPASS` が設定されていると認証の入力の画面が出て止まることがあったのを直しました。入力を求めず、認証が要ることを示して失敗します（PJR-ACZD）。
- 完成例 `sld-sample` に、廃棄済みを含む商品の状態と置き場所の対応を足しました。非推奨の試験の完成例で、隣の完成例と合わない受入条件・期限・前提を直しました（PJR-X74G）。
- `update --files-only` が、`lefthook.yml` が無く GitHub Actions の workflow だけを使う環境でも、`tools/specdojo-evidence-scan.mjs` の差分を示すようにしました（PJR-TNS0）。

## [0.21.0] - 2026-12-25

0.20.0 の監査と採点で見つかった不具合と、説明の食い違いを直した版です。端末の無い実行（cron など）が認証の入力を待って止まる問題、統合の途中で落ちたときの控えの扱い、`docs/ja/projects/` の外に置いた project の扱いを直しました。あわせて、環境の準備ガイドと、文書サイトで動く HTML の警告を足しました。

### 移行の注意

- 配布する claude・opencode の agent の設定を変えました。`npx specdojo update --files-only` で差分を確かめて取り込んでください（PJR-XCFD）。
- `cross-deliverable-check` の result の雛形で、章の番号が 1 つずつ繰り下がります。章の番号で result を読む道具があれば直してください（PJR-S6MJ）。
- `grade` で型をまとめて選ぶと、非推奨の型は対象に入りません。採点するときは `--path` か `--kata` で名指ししてください（PJR-0S6X）。

### 追加

- `specdojo-docs-lint active-content` を足しました。文書サイトで動く `script`・イベントの属性・`javascript:` のリンク・Vue の式（`{{ }}`）を警告します。`changed md` でも `docs/` の下の変えた文書に流れます。警告だけで、終了コードは変わりません（PJR-XDVE）。
- 設定 `projects.<project-id>.evidence.exclude` で、ディレクトリを指す根拠（`evidence_refs`）のハッシュと `trace touched` の対象から、`dist` などの生成物の置き場を除けるようにしました。設定しなければ、記録済みの baseline のハッシュは変わりません。設定を足す・変えると、除く範囲が変わった根拠の文書は `trace stale` に出るため、`trace confirm` で baseline を取り直してください（PJR-10A1）。
- `register close`・`register add --status decided`・`coordinator plan approve` は、`question`・`decision` を `decided` にする `--by` の主体が担当のロールを名簿で持たないとき、警告を出します。記帳は止めません。意図した記帳では `--allow-owner-mismatch` を付けると、警告を出さず、event の理由に残します（PJR-S3ZM）。
- 設定 `projects.<project-id>.sync.fetch_timeout_seconds`（既定 600 秒）で、専用ブランチの同期がリモートと通信する時間の上限を決められます。取り込みのほか、記帳・`register branch-push`・`register branch-refresh`・routine の同期の push にも当てます。上限に達すると、子のプロセスごと止めて失敗します（PJR-APTB・PJR-9S0T）。
- 「環境の準備ガイド」を足しました。Git・Node.js・agent の CLI・tmux・Docker・Dev Container CLI の導入と確かめを、macOS・Linux・WSL・Windows（Git Bash）・Dev Container の章に分けています。Quick Start ガイドの「前提」は、最低要件の要約とこのガイドへの参照に縮めました（PJR-X6J1）。

### 変更

- `cross-deliverable-check` の plan に、台帳・状態定義・規則の条件を 1 行ずつ下流の文書に照らす「条件の表」の手順を足しました。result の雛形にも「条件の表」の章が入り、後の章の番号が 1 つずつ繰り下がります。突き合わせは文書を書いた agent と別の agent に任せます。台帳が対象に入っていれば、条件を満たす漏れや誤りをその場で直せます。事実の台帳の recipe には、値ごとに書く・消す・触らない処理を数える手順を足しました（PJR-S6MJ）。
- CLI のコマンドリファレンスの「安定度の区分」に、変更をどの版で出すかの分け方を書きました。stable の不具合の直しは、互換を壊さなければパッチ、壊すならマイナーで出します。experimental の不具合の直し・機能の追加と、名前・オプション・出力・設定や文書のキーの変更は、パッチでも出します（不具合の直しのほかは変更履歴に書きます）。それ以外の stable にかかわる変更と新しい機能は、マイナーで出します（PJR-XRD5・PJR-ZKHB）。
- `specdojo doctor` は、必須の前提が足りない（`[NG]` がある）とき、最後の行で環境の準備ガイドの URL を設定の言語に合わせて案内します。判定と終了コードは変わりません（PJR-PYAG）。
- `grade list`・`grade run` などで型（`--target kata`）をまとめて選ぶとき、非推奨（`status: deprecated`）の文書を対象から外すようにしました。外した件数は標準エラー出力に出ます。採点するときは `--path` か `--kata` で名指ししてください（PJR-0S6X）。
- 成果物カタログのひな形の `full` に `tsd-index`・`ifx-cmd-_TERM_`・`dmd-_TERM_` を加え、非推奨の `atc-index` を外しました。C4 図・データ移行設計・非機能要件などの依存と完了条件を、それぞれの rulebook に合わせました。作成済みのカタログは変わりません（PJR-WDH0）。
- 事実の台帳・成果物カタログ・登録簿・ステークホルダー登録簿・運用メモの型の説明を足しました。事実の台帳では、作る文書の組み合わせや業務の流れが変わる足りない事実を、仮置きにせず答えを待つと決めました（PJR-WDH0）。
- 型と完成例で、課題・決定などの記録先を、非推奨の個別のログや決定記録からプロジェクト登録簿の項目（`issue`・`decision`・`change-request`・`risk`）にそろえました（PJR-H46Y・PJR-Y1WB）。
- 完成例の間の食い違いを直しました。切替・移行・運用の手順と時刻、非機能要件の測り方、補充の判断に使う数量、状態遷移と受入条件、きぬやの会計の橋渡しが主な対象です（PJR-FX4B・PJR-H46Y・PJR-7D61・PJR-W03W・PJR-KHVR・PJR-028X）。
- きぬや会計の事実の台帳の完成例で、登録済みの仕訳の直し方と締めの結果の取り出し方を、店主の答えが出た事実にしました（PJR-ZKHB）。
- ガイドとコマンドリファレンスの説明を今の実装に合わせました。`exec run --register` と `exec validate` の長い説明は箇条書きと表に分け、`exec release`・`exec unblock`・`exec resume` だけのオプションは各コマンドの節へ移しました（PJR-G546・PJR-NK0H）。
- リファレンス作成標準と本文構成の schema の対象に、分割版のリファレンス（`*-reference-<区分>.md`）を加えました。schema の版の標準には、YAML の modeline で公開 URL を使う場合の扱いを加えました（PJR-G546）。
- ダッシュボードの「Grade」の集計（verdict 別の件数・要再確認・点の低い 5 件・全体の表）から、非推奨（`status: deprecated`）の型の結果を外し、外した件数だけを出すようにしました。成果物として採点した型も外します。保存済みの採点の結果は変わりません（PJR-R5G2）。
- 配布する claude・opencode の agent の設定で、`docs/ja/projects/` に固定していた結果のファイルの範囲を `docs/*/projects/` に広げ、`docs/en/projects/` などに置いた project でも効くようにしました（PJR-XCFD）。
- 登録簿・運用・信頼性の rulebook と完成例 10 件の、分冊や方針の文書と合わない指標・手順・導線を直しました。`pjr-rulebook` の推奨 Frontmatter には `sources`・`autopilot`・`commit_type`・`commit_scope` を加えました（PJR-4098）。
- ガイドとコマンドリファレンスの、案内どおりに操作すると失敗する説明を直しました。登録簿の項目の再開のコマンド、agent の名簿と routine の Job の例、agent の設定を作る手順、commit と統合を行う実行場所の条件が主な対象です（PJR-J99H・PJR-HAZP）。
- 採点の大きさの指標で、template の無い型（非機能要件など）も、rulebook の「本文要件」の表が必須とする章（「測定・検証方法」など）を、運用・検証の章に数えないようにしました（PJR-GGN8）。
- exec 設定ガイドの `bypassPermissions` の説明を直しました。起動を拒否するには、利用者が `.claude/settings.json` に `disableBypassPermissionsMode` を書く必要があります（PJR-028X）。
- `@specdojo/docs-lint` を 0.10.0、`@specdojo/docs-site` を 0.13.1 にしました。`@specdojo/update` は 0.1.2 のままです。

### 不具合修正

- `docs/ja/projects/` の外（`docs/en/projects/<project-id>` など）に置いた project が、`history-links` の検査、文書サイトの採点結果、`grade` の型と `--rulebook-changed` の対象から漏れていたのを直しました。設定の `base_path` から探します（PJR-8B9E）。
- 統合の途中で runner が落ちると、利用者が stage していた内容の控えの場所が分からなくなるのを直しました。控えを Git の共通ディレクトリの下に置き、残っているときは次の統合を始める前に止まって、控えの場所と戻し方を示します（PJR-SQKV）。
- 親の検証の `related: true` が、`src/` や文書のディレクトリを走査して規則を確かめるテストを選ばず、違反を見逃すことがあったのを直しました。走査する範囲のファイルを変えると選ばれ、選んだ理由は evidence の `test_selection` に残ります（PJR-XBPW）。
- cron・CI・バックグラウンドなど端末の無い実行で、専用ブランチの取り込み・記帳と routine の同期が認証の入力を待って止まることがあったのを直しました。入力を求めず、認証が要ることを示して失敗します（PJR-APTB・PJR-9S0T）。
- `docs/ja/projects/` の外に置いた project で、採点者に渡す参考の型と書き方の標準、`exec run` の検証の適用範囲、`deliverable trash`、`register renumber`・`register update --topic` の参照の書き換え、文書サイトのメニューが `docs/ja` だけを見ていたのを直しました（PJR-5BCY）。
- 記帳の push が先を越された後の取り直しに失敗すると、手元に commit が残っているのに「何も残っていない」と案内することがあったのを直しました（PJR-9S0T）。
- `trace touched` が、`lib/` や `./lib` のように書いたプロジェクトリポジトリの根拠について、配下の変更を警告しなかったのを直しました（PJR-FB0G）。
- `specdojo init` が tmux 込みの Dev Container の構成で、ホストには要らない tmux まで確かめる `npx specdojo doctor --devcontainer --tmux` を案内していたのを、`npx specdojo doctor --devcontainer` に直しました（PJR-PYAG）。
- `exec run --register <ID> --worktree --resume --resume-from executor` が、統合の段で止まり、どのリポジトリも統合していない run を断っていたのを直しました。worktree の成果を保ったまま executor からやり直せます。統合済みの run と、worktree が merge の途中の run は、次の操作を示して断ります（PJR-TJ56）。
- Windows で、リポジトリの場所が短い名前（`RUNNER~1` の形）で渡されると、`trace touched` が根拠の変更を警告しなかったのを直しました（PJR-WR0Y）。

## [0.20.0] - 2026-12-24

SpecDojo を英語でも使えるようにした版です。設定 `output_locale` と `kata_locale` を `en` にすると、CLI の画面・エラー、生成する文書、agent への指示、登録簿の個票、型（rulebook・recipe・sample・template）とガイドが英語になります。設定していない場合の言語は日本語のままです。あわせて、公開前の監査で見つかった不具合を直しました。

### 移行の注意

- 成果物カタログの規模（`catalog scaffold --size`・`init --catalog`）の `small`・`medium`・`large` を、規模ごとの型の組に変えました。どの規模も前より少ない文書を作ります。これまでの `large` と同じ全部入りは `full` を指定してください。作成済みのカタログは変わりません（PJR-AMVC・PJR-62W3）。
- `schedule build` は、`cross_domain_dependencies` がどのカタログにも無い成果物を指すとエラーになります（PJR-ZSH6）。
- `specdojo-docs-lint` の `yaml-schema --modeline` と `history-links` は、対象が 0 件ならエラーになります。0 件で正しい場合は `--allow-empty` を付けてください。`@specdojo/docs-lint` 0.9.0 からの動きです（PJR-ZSH6）。
- `trace stale`・`trace touched` は、読めないカタログがあると終了コード 1 になります。`grade` は読めないカタログがあると止まります（PJR-ZSH6）。
- 旧形式の `test-docs generate` は、Playwright の知らない `status` と、XML として読めない JUnit の要素をエラーにします（PJR-CAKZ）。
- 予約の列（`exec queue`）で、何も流さなかった `exec run`・`exec resume` の段は失敗（終了コード 75）になります。`--if-busy skip` を使っている段は、`--if-busy wait` か `--step-continue` に変えてください（PJR-JQYA）。
- `doctor` は、`package.json` の `orchestrator launch` の script が使う provider の CLI がすべて無いと、別の CLI があっても終了コード 1 で終わります（PJR-56WX）。
- `repos` を宣言した project では git 2.38 以上が要ります。古い git では、`exec run` と `doctor` が今の版と要る版を示します（PJR-CEG0）。
- `init` の画面が `output_locale` の言語になります。`--yes` と既定の設定では、これまで英語だった画面が日本語になります（PJR-MK71）。
- 以前の `init`・`config init` が `.gitattributes` の末尾に足した `* text=auto eol=lf` は、前からある個別の指定を打ち消すことがあります。個別の指定がある場合は、`*` の行を先頭へ移してください。新しく足すときは先頭に置きます（PJR-MK71）。
- Windows で codex・antigravity のオーケストレーターを使っている場合は、`package.json` の `orch:sol`・`orch:luna`・`orch:agy`・`orch:agy-neon` を消してから `config scaffold --provider <name>` を流し直してください（PJR-GPHK）。
- 配布するオーケストレーターの本文・skill・スクリプト・provider の設定例を変えました。`npx specdojo update --files-only` で差分を確かめて取り込んでください（PJR-WEY8・PJR-MK71・PJR-EER1）。

### 追加

- 設定 `output_locale`（experimental、`ja` か `en`、既定は `ja`）を足しました。CLI の画面とエラー、ダッシュボード・登録簿・カタログ・schedule・YAML の表示ページ・実行の記録・朝報告・トレーサビリティの表・CBT の記録を、選んだ言語で書きます（PJR-W0V1・PJR-67T3・PJR-738D・PJR-91DS・PJR-3G1Q・PJR-F1DQ・PJR-G8NX・PJR-JBHR・PJR-S4J0・PJR-XJ7E・PJR-ZPRW）。
- `output_locale: en` のとき、agent への指示書（plan・result・review）と新しい個票を英語の雛形から作ります。すでにある文書は変わらず、日本語と英語のどちらの文書も設定によらず読み取ります。`register update --section` の章の名前も、どちらの言語でも指定できます（PJR-3FVP・PJR-7SF1・PJR-AB1T・PJR-J5RZ）。
- `output_locale: en` のとき、採点の指示、`orchestrator attach` の合図、`catalog plan prompt`、schedule の段の説明も英語で書きます。`kata list` は、exec の雛形をその言語の版で並べます（PJR-AW40）。
- `index stale-translations` が、YAML と exec の雛形の翻訳も数えます。翻訳元の版は `docs/<locale>/translated-from.yaml` に記録します（PJR-AW40）。
- `ifx-index` の `kind` に `File`・`Message`・`Command`、`format` に `Other` を書けるようにしました（PJR-AW40）。
- 型・ガイド・リファレンス・完成例の英語版を足し、文書サイトの英語版にメニューを足しました。`kata_locale: en` で、CLI が英語の型と雛形を使います（PJR-CYHR・PJR-SPYN・PJR-MJH6）。
- 対話の `init` が、最初に使う言語を聞きます。`init --output-locale` で、型の言語と CLI の文の言語を分けて選べます（PJR-MK71・PJR-7SF1）。
- 文書の一式を作る流れを案内する「文書の一式を作るガイド」と、題材の事実と足りない事実を出どころとともに書き出す「事実の台帳」（`prj-fact-ledger`）の型を足しました（PJR-THS2・PJR-MBE4）。
- 2 件以上の文書を一式で通して読み、文書の間の食い違いを確かめる `approach` の値 `cross-deliverable-check` を足しました。schedule の `cross_deliverable_passes` と、登録簿の todo（`--target` を 2 件以上）から使えます（PJR-XDH9）。
- 成果物カタログの規模 `full` を足しました。名前を決めないと作れない文書は、足すコマンドの例を画面に示します（PJR-AMVC）。
- `update --files-only` と `doctor` が、`.specdojo/host/` のスクリプトも配布の版と比べます。以前の版が作ったものは、最初の比較で「由来の分からない」と出ます（PJR-56WX）。
- `orchestrator launch --prompt-file <path>`（codex と antigravity）を足しました（PJR-GPHK）。
- `specdojo-docs-lint translation-structure` を足しました。英語版と原文の見出し・ID・リンク・コード・表・翻訳元の版を突き合わせます。あわせて翻訳標準を足しました（PJR-PSFY）。
- 日本語以外で書く成果物のために、「日本語名」「です・ます体」などの読み替えの決まりを、ドキュメントメタ情報標準に足しました（PJR-TY7D）。

### 変更

- 配布するオーケストレーターの本文と skill が、`output_locale` の言語で会話し、commit と登録簿を書きます（PJR-WEY8）。
- 失敗で残った worktree と exec ブランチを作り直す前に、commit していない変更と統合していない commit を `exec-backup/` のブランチへ退避します。退避のブランチは自動では消えません（PJR-CEG0）。
- プロダクトの統合先を run の開始時に記録し、途中で主 checkout のブランチや設定が変わっても、その統合先へ統合します（PJR-CEG0）。
- 統合のロックを待つ上限を 10 秒から既定 40 分に延ばし、待っている間は経過と持ち主を示します（PJR-93PN）。
- 採点で、前回と同じ指摘が根拠を失って外れた観点を、満点にせず「要再確認」（`recheck`）として残します（PJR-V6AS・PJR-6J3D）。
- `grade run --rulebook-changed` は、rulebook の内容が変わったものを選びます。`--unreviewed` は `schedule_path` の schedule を読みます（PJR-6J3D）。
- 形の崩れた採点結果（`finding_counts`・`findings`）と、書式の違う `FINDING` を拒否します（PJR-6J3D）。
- project を指定しないときの選び方を、`--project`・`SPECDOJO_PROJECT`・`current_project`・先頭の順にそろえました（PJR-ZSH6）。
- `catalog scaffold --force` は、今のカタログにある文書が消えるファイルを書き直さず、エラーにします（PJR-AMVC）。
- 影響調査（データ・運用）の型で、「対応方針」に「完了条件」の列を必須にしました。既にある文書は、次に改訂するときに足してください（PJR-TY7D）。
- `prj-charter` の雛形から、常設の「認可条件」の行をなくしました（PJR-D78F）。
- `init` は、既にある `.specdojo/host/` のスクリプトを上書きしません。書き直すときは `devcontainer host-script` を使います（PJR-56WX）。
- `config scaffold --lefthook`・`--slidev` は、`init` が作ったままの `.markdownlint.yaml` を `.markdownlintrc` へ置き換えます（PJR-56WX）。
- 設定の JSON が壊れていると、`register-branch-guard` は飛ばさずに commit を止めます（PJR-56WX）。

### 不具合修正

- 対話の `init` の直後に、オーケストレーターの起動と `init --project` による project の追加ができない問題を直しました。途中で止まった `config init --project` は、流し直して続けられます（PJR-MK71）。
- Windows で、agent のコマンドを Git for Windows の `bash.exe` で動かすようにし、オーケストレーターの起動と、`@specdojo/update` が版の指定を変えてしまう問題を直しました。`bash.exe` の場所は `SPECDOJO_GIT_BASH` で指定できます。Linux 上のテストで確かめたもので、Windows の実機では未確認です。動かないときは issue で知らせてください（PJR-GPHK）。
- 人のタスクの worktree を片付けるときに、対象外の commit していない変更が黙って消える問題を直しました。一覧を示して止まります（PJR-CEG0）。
- 統合の途中で、ほかの process がロックを取り上げることがある問題を直しました（PJR-93PN）。
- 端末の sleep からの復帰や、生存確認の一時的な失敗の後に、動いている run のロックを別の run が取り上げることがある問題を直しました（PJR-JQYA）。
- `[`・`*` や先頭の `:` を含むファイル名で、ほかのファイルまで commit する、または commit が失敗する問題を直しました（PJR-JQYA）。
- 列を流している間の `exec queue cancel` が効かないことがある問題を直しました（PJR-JQYA）。
- 登録簿の取り込みが、エディタなどの fetch と重なると失敗することがある問題を直しました（PJR-JQYA）。
- プロダクトのブランチの記録が 1 件壊れている環境や、hard link を使えない環境で、run が始まらない問題を直しました（PJR-JQYA）。
- macOS と Windows で、残った古い `index.lock` を上限まで待つ問題を直しました（PJR-JQYA）。
- 再開の前の同期が、利用者や並行する run の stash を取り込んで消すことがある問題を直しました（PJR-93PN）。
- hook の失敗をロックの取り合いと取り違え、最大 20 分やり直す問題を直しました（PJR-93PN）。
- 並行の作業による追跡ブランチの作成・削除や remote の追加で、run が `agent-git-state-write` で止まる問題を直しました（PJR-CEG0）。
- `exec trial adopt` が、利用者の進行中の merge を取り消す問題を直しました（PJR-CEG0）。
- ダッシュボードと採点・追跡の報告が、読めないファイルを黙って飛ばす問題を直しました。件数・名前・理由を示し、採点の後に本文が変わったものは分けて数えます（PJR-ZSH6・PJR-6J3D）。
- 旧形式の `test-docs generate` が、複数のレポートにある同じテストの失敗を `passed` と示すことがある問題を直しました（PJR-CAKZ）。
- 日本語など ASCII でない名前の Markdown が、`lint:md:changed` と `lint:fm:changed` の対象にならない問題を直しました（PJR-ZSH6）。
- 生成物とファイルの並び順が、実行する環境の言語の設定で変わる問題を直しました（PJR-CAKZ）。
- 文書サイトで、値や id が `constructor` などの組み込みの名前のときに、ページの描画が失敗する問題を直しました（PJR-CAKZ）。
- devcontainer の `kill-stale-vscode.sh` が、一覧の後に入れ替わった process や、接続が付いた server を止めうる問題を直しました（PJR-EER1）。
- 設定が読めないときや agent の CLI が無いときの `config init`・`project list`・`orchestrator launch`・`doctor` の案内を、原因と直し方が分かる文に直しました（PJR-56WX）。
- 注釈や末尾のカンマがある `.vscode/extensions.json` を、書式を保ったまま更新するようにしました（PJR-56WX）。
- 案内する `.gitignore` の手順と、tmux のセッション名の取り違えを直しました（PJR-56WX）。
- `@specdojo/update` が、設定が `package.json` の隣に無い構成で、確かめていないことを知らせるようにしました（PJR-56WX）。
- 型・ガイド・完成例の、章の名前・参照先・説明の誤りと、きぬやの会計の完成例の文書の間の食い違いを直しました（PJR-D78F・PJR-TY7D・PJR-QF2V）。
- カタログの置き場がまだ無いときに、`catalog plan prompt` と `catalog plan scaffold` が ENOENT で止まる問題を直しました（PJR-AW40）。
- `@specdojo/docs-lint` を 0.9.0、`@specdojo/docs-site` を 0.13.0、`@specdojo/update` を 0.1.2 にしました。

## [0.19.2] - 2026-12-23

### 移行の注意

- 配布する pre-commit（`tools/specdojo-pre-commit.mjs`）と devcontainer の `kill-stale-vscode.sh` を直しました。使っているリポジトリでは、0.19.2 に上げた後に `npx specdojo update --files-only` で差分を確かめて取り込んでください（PJR-9JWP・PJR-AP49）。
- `@specdojo/docs-lint` を 0.8.0 に上げると、文書サイトの組み立てを止める HTML のタグを見つける規則 `MD063` が `lint:md` に加わります。依存の範囲が `^0.7.x` のままでは上がりません。これまで通っていた文書でも、地の文に `<name>` のような閉じていないタグがあると指摘されます。タグでない語はコードの書式で囲んでください（PJR-9JWP）。

### 追加

- `@specdojo/docs-lint` 0.8.0 に `MD063`（`no-unbalanced-html-tags`）を足しました。文書サイトの組み立てを止める HTML のタグを `lint:md` で見つけます。配布する pre-commit は、`@specdojo/docs-lint` があれば独自の規則（`MD061`・`MD062`・`MD063`）も流します（PJR-9JWP）。
- `grade run` に `--without-previous-findings` を足しました。前回の指摘を評価役に示さず、独立に採点します。grade の結果には任意の項目 `previous_findings`（`shown`・`restated`・`dropped`）を記録し、指摘が 5 件以上でその 9 割以上が前回と同じ文のときは、`grade run` と `grade apply` が警告します（PJR-BQXF）。
- `pipeline.commit_hook_skips` に、同じ名前の hook をリポジトリごとに書けるようにしました。親の検証の evidence には `content_fingerprint` を記録し、検証の後に内容が変わったプロダクトの commit では hook を外しません（PJR-C7XK）。
- `orchestrator attach`（claude）の状態のファイルに `usage_limit` と `unread_limit_screens` を足しました。利用上限のリセットの時刻、再開の合図を入れなかった理由、上限と読めなかった画面を、後から確かめられます（PJR-F1WQ）。
- 移行計画の `mip-index-recipe`・`mip-index-template` を足しました（PJR-46TA）。
- 小さな個人商店の会計を題材にした通しの sample（駄菓子屋きぬや、17 件、draft）を足しました。プロジェクト概要・業務フロー・業務ルール・業務プロセス・業務イベント・受入条件・移行計画・データ移行設計のつながりを追えます。文書サイトの sample のメニューにも載せました（PJR-R2SE）。
- オーケストレーターの skill の、呼び出される条件と配布先を確かめるリファレンス（`skill-reference`）と、使う場面と自分の運用への合わせ方を案内するガイド（`orchestrator-skill-guide`）を足しました（PJR-2WZ9・PJR-H7KR）。

### 変更

- `pipeline.commit_hook_skips` が、プロダクトリポジトリへの統合の commit にも効くようにしました。`<repo>:<id>` のラベルはそのプロダクトの commit に、`<id>` は project の commit にだけ効きます。複数のリポジトリのラベルを 1 つの要素に混ぜると、どの hook も外しません（PJR-C7XK）。
- 再採点で前回の指摘を再掲するとき、今の本文にある引用（`QUOTE`）が無ければ結果に入れず、外した件数を警告するようにしました（PJR-BQXF）。
- 採点の大きさの指標で、rulebook が宣言する template の本体の見出し（受入条件など）を、運用・検証の章に数えないようにしました（PJR-PNJ3）。
- YAML の schema の互換の方針を、コマンドリファレンスに書きました。公開している schema は最新の stable の版のため、エディタの表示と、導入した版の CLI の検査の結果が異なることがあります（PJR-RNWG）。
- コマンドリファレンスの exec の章を目的別に組み直し、各コマンドの用途・書式・例・詳しい動きの見出しを揃えました（PJR-Z195）。
- CDFD の型に、小さなプロダクトで迷いやすい点（作る CDFD の選び方、一度きりの作業の扱い、領域 ID の欠番、0 件で正常に終わる経路など）の決まりを足しました。プロセスグループ別とユースケース別の CDFD では、未決事項の表を論点と影響の 2 列にしました（PJR-33R7・PJR-NFG6・PJR-K7E8）。
- BR・BPS・BES・BAC の型に、判定例から入力の範囲を確かめる手順、次の周期が使えない境目の扱い、一度しか行わない作業の扱い、参照先が未作成のときの書き方などの決まりを足しました。業務受入条件の新しい ID は、プロダクトの文書では `bac-<subject>` とします（PJR-BS04・PJR-NFG6）。
- プロジェクト概要・スコープ・成功基準と受入条件の型と、ID・ファイル命名標準、sample の標準に、途中の変更の記録の置き場、判定できる時期が違う受入条件の分け方、通しの文書の名前の決め方を足しました（PJR-NS0Y・PJR-NFG6）。
- 移行計画とデータ移行設計の型に、小さな移行の書き方（下流の文書を作らなくてよい条件など）を足しました（PJR-46TA）。
- STSD の型で、遷移元だけが違う遷移を、1 つの遷移 ID と表の 1 行にまとめられるようにしました（PJR-K7E8）。

### 不具合修正

- `register ... --commit` の commit が hook などで失敗・中断すると、書きかけの記帳が残り、ほかの記帳と `exec run` を止めていた問題を直しました。そのコマンドの変更だけを始める前へ戻し、hook の指摘（ファイル・行・規則）を表示します。原因を直して同じコマンドを流し直してください（PJR-HPF7）。
- 途中で止まった register の run を作り直すと、置き換えた run の `result.md` だけが commit され、`exec validate` と push の前の検査が失敗する問題を直しました（PJR-1V39）。
- register の post-review をやり直すと、置き換えた `result.md` が commit されずに作業ツリーに残る問題を直しました（PJR-C7K9）。
- 文書の場所が変わった後に採点すると、前の場所の記録が残って ID が重なり、`specdojo build --only yaml-pages` と作業ツリーの準備が失敗する問題を直しました。採点のときに、同じ文書の前の場所の記録を消します（PJR-93C8）。
- `orchestrator attach` が、同じビルドの更新を繰り返し通知する問題を直しました（PJR-WHMM）。
- devcontainer の `kill-stale-vscode.sh` が、ターミナルで流している実行を止めうる問題を直しました。実行中の子を持つターミナルの server と、agent の CLI（claude・codex・agy・copilot・opencode）とその子孫は、`--include-terminals` を付けたときだけ止めます。`--list` はコマンド行を省略せずに表示します（PJR-AP49）。
- YAML の schema の modeline の移行（`migrate-schema-modelines`）が、git の管理外の YAML まで書き換える問題と、git の表示が英語以外の環境で、git のリポジトリでない場所に対して止まる問題を直しました（PJR-TCJV・PJR-19E6）。
- git の表示が英語以外の環境で、git の一時的な失敗（dubious ownership・not a git repository）を見分けられず、再試行せずに失敗する問題を直しました。SpecDojo が再試行付きで起動する git の表示は英語になります。日本語のファイル名などの文字の扱いは変わりません（PJR-3WFM）。
- Contract-Based Testing の派生レポートと、統括の計画・ダッシュボードで、バックスラッシュに続く縦棒を含む値が Markdown の表の列を崩す問題を直しました（PJR-NJJY）。
- README の始め方と版の上げ方を、今の `init` と `@specdojo/update` の操作に合わせました（PJR-WQPF）。
- 全体概要の CDFD の template と、業務イベント仕様の template・recipe、データ移行設計・業務プロセス仕様の recipe、プロジェクト管理のカタログの template で、rulebook と食い違っていた記述を直しました（PJR-K7E8・PJR-ZGDC・PJR-NFG6）。

## [0.19.1] - 2026-12-20

### 移行の注意

- **YAML の schema の modeline を、文書サイトの URL（`https://docs.specdojo.org/schemas/v1/...`）に移してください。** 利用者のリポジトリには schema のファイルが無いため、これまでの相対パスの modeline では、エディタが schema を読めませんでした。先に `node node_modules/specdojo/dist/migrations/migrate-schema-modelines.js --dry-run` で対象と件数を確かめ、`--dry-run` を外して書き換え、差分を確かめて commit します。独自の schema の modeline と YAML の本文は変えません。移行のお知らせ `yaml-modeline-schema-url-0-19` は、相対の modeline が残るリポジトリでだけ `doctor` と `notice` に出ます（PJR-2SHA・PJR-1EEZ）。
- **`@specdojo/update` を 0.1.1 にしてから上げてください。** 0.1.1 は新しいお知らせの条件を読めます。`npx @specdojo/update@latest` を使っていれば、自動で 0.1.1 になります。

### 追加

- `update --files-only` で、手を加えた配布ファイルや足さないと決めたファイルを、理由付きで「残す」と記録できるようにしました（対話の選択肢 `k`。記録は `.specdojo/distributed-files.json` の `retained`）。`doctor` と `update` は、原本か手元のファイルが変わったときだけ、記録した理由と見直し方を知らせます（PJR-DEDE）。
- `specdojo index kata-column` が、ready の rulebook の recipe・sample・template が ready でない型を指す組を、標準エラーへ警告するようにしました。終了コードは変わりません（PJR-7W4A）。
- `orchestrator attach` が、見張りの状態と、通知を入れられずに待っている理由（入力中・処理中・承認の確認・待ち受けと見分けられない画面・利用上限）を、Git の共通ディレクトリの `specdojo/orchestrator-attach/<project-id>.json` に書くようにしました。通知が届かないときは、端末を見ずにこのファイルで理由を確かめられます（PJR-CYD9）。
- 文書サイトの型（rulebook・recipe・sample・template）と標準・ガイドのページの冒頭に、文書の status（ready・draft・deprecated）と、その意味の説明へのリンクを出すようにしました（PJR-N351）。
- 型を足しました。データ移行設計（対象別）の `dmd-recipe`・`dmd-template`（PJR-89BF）、システム受入条件仕様の `sac-recipe`・`sac-template`（PJR-W2Q3）、移行テスト計画の `mtp-recipe`・`mtp-template`（PJR-72KS）です。
- 移行のお知らせの条件に `files_contain`（glob に合うファイルのうち、どれかの中身が正規表現に合う）を足しました。symlink は辿らず、`node_modules`・`.git` と秘密のファイルは読みません。`@specdojo/update` 0.1.1 も同じ条件を読みます（PJR-1EEZ）。
- 文書サイトの stable の版に、schema を `https://docs.specdojo.org/schemas/v1/` として公開するようにしました。npm の公開と同じリリースで文書サイトも公開します（PJR-2SHA）。

### 変更

- `config`（`init`・`show`・`set-user`・`scaffold`）、`exec status`・`exec validate`・`exec plan`、`where`、`doctor` を stable にしました。stable のコマンドが約束するのは、コマンドの経路・オプション・位置引数・終了コードです。人向けの表示と `--json` の出力は experimental のまま、ファイルの出力は各形式の区分に従います（PJR-B4PG）。
- ダッシュボードから全体計画のガントチャートを外しました。epic の期間は epic の表で、track ごとの予定は schedule のガントで見ます。`dashboard` は experimental です（PJR-6CEY）。
- CLI のコマンドリファレンスを、入口（`command-reference`）とコマンドの群ごとの 6 ファイル（導入と設定・成果物と計画・register・exec・grade・オーケストレーター）に分け、各章にサブコマンドごとの見出しを立てました。入口の「コマンドの一覧」から、説明のあるファイルへ進めます。配布するオーケストレーターの本文と onboarding の skill も、入口から群ごとのファイルへ進むと案内します（PJR-GQHB・PJR-YGB8・PJR-NEF5・PJR-JF1H・PJR-GKBY）。
- プロジェクト管理の成果物カタログの template で、登録簿の状態別などのビューの ID を、`register build` が作るファイルの名前（`pjr-views-by-status` など）に揃えました（PJR-VJ1Z）。
- `devcontainer scaffold` の雛形に、起動のたびに agent と git の設定の置き場を整える処理（ホストの `~/.gitconfig` の読み込みを含む）、接続のたびに cron が動いているかを確かめる処理（`--cron` のとき）と古い VS Code Server の残骸を止める処理、文書サイトの 5173 番のポートの公開、ホストへの接続（`host.docker.internal`）を足しました。足したスクリプトも `update --files-only` の比較の対象です（PJR-12WY）。
- recipe・template が undecided だった rulebook の欄を、not-needed または既存の型への参照に確定しました（PJR-GRWW）。
- stsd の rulebook・template・recipe で、未決の論点を書く章の名前を「未決事項」に揃えました（旧「今後の検討メモ」）（PJR-VWC5）。
- grade の指摘に合わせて型を直しました。非推奨の rulebook（utc・cstd・trc-requirements-to-tests・tsp-index）と tml・bdd・sf-index の記述（PJR-D1AV）、リスク登録簿・コミュニケーション計画の sample と human finalize の recipe（PJR-E3SC）です。
- 文書サイトのメニューに、統括オーケストレーター設計・順次実行 Job の例・記録のイベントの版と移行の guide 3 件と、考え方記述・Schema 版管理・Job 定義・Human Finalize 実行の standard 4 件を載せました。「技で回す」は、オーケストレーター・登録簿・exec・Schedule・定期実行の群に分けました（PJR-8QPR）。
- onboarding の段階 0 で、project ID の形式と名前の付け方を、初めての利用者に分かる言い方で案内するようにしました（PJR-13WN）。
- Quick Start に、AI の実行設定（agent の名簿と `exec-defaults.yaml`）を後から足すコマンド `init --exec --provider <name> --project <project-id>` と、それを提案する場面を書きました（PJR-A8VH）。

### 不具合修正

- linked worktree が主の作業ツリーから引き継いだ手元設定に、その worktree の共有設定が宣言していない project があると、設定の読み込みが止まる問題を直しました。その project の分だけを読み飛ばします（PJR-01H2）。
- `update --files-only` が、コメントや末尾のカンマを含む `.devcontainer/devcontainer.json` を JSONC として読み、原本と比べるようにしました。これまでは「比べられない」と出ていました。JSONC としても読めないときは、位置と手で比べる方法を示します。`jsonc-parser` を直接の依存に足しました（PJR-3Y2J）。
- 利用者のリポジトリで、生成する YAML（init・schedule・grade の結果・登録簿のイベントなど）の modeline が、schema に辿り着けない相対パスになっていた問題を直しました。schema のファイルが無いリポジトリでは URL を書き、CLI の検証は導入した版の schema で行います（PJR-2SHA）。
- schema を、今の CLI の書き方に合わせました。成果物カタログの `base_path` が `<repo>:<path>` の形を、grade の結果の `source_hashes` が `authoring-standard` のキーを受け付けます（PJR-2SHA）。

## [0.19.0] - 2026-12-19

### 移行の注意

- **0.18.x から上げるときは `npx @specdojo/update` を流してください。** 先に `npx @specdojo/update --dry-run` で計画を確かめられます。0.18.x の `specdojo update` は新しい形の移行の段を読めず、入れる前に止まります。古い設定（`register_sync` など）を読む移行を済ませてから新しい版を入れるには、この呼び方が必要です。0.19.0 以降は `npx specdojo update` で同じ道具を呼べます（PJR-PWQJ・PJR-370Y）。
- `register_sync` を使っている project は、0.19.0 を入れる前に専用ブランチを `sync` へ移し替える必要があります。`@specdojo/update` がこの手順を計画に入れ、0.18.x のうちに流します。手で行うときは、登録簿運用ガイドの「専用ブランチを register_sync から sync へ移し替える」に従ってください（PJR-0FSB）。

### 破壊的変更

- `register_sync` を廃止しました。共有の設定・手元の設定のどちらにあっても、設定の読み込みが `sync` への書き換え方と移行の手順の場所を示すエラーで止まります。0.19.0 は古いブランチ `project/<project-id>/register` を読みません。移行: 0.19.0 へ上げる前に、0.18.x のまま (1) 実行中の run を止め、古いブランチへ記帳した各 clone で `specdojo register branch-push --project <project-id> --dry-run` を流して未公開の記帳を公開する、(2) 統合ブランチで `specdojo register branch-merge --project <project-id>` を流す、(3) 統合ブランチの先端から `project/<project-id>/sync/register` と `project/<project-id>/sync/exec-events` を作って push する、(4) 設定の `register_sync` を `sync` に置き換える、(5) `register branch-push` で `sync/routine-reports` を作る。そのうえで 0.19.0 に上げます。上げた後に気づいたときは `npm install -D specdojo@0.18.0` で一度戻して同じ手順を流してください（PJR-0FSB）。
- 旧設定の置き場（`.specdojo/exec-agent.yaml`、`exec-strategy-*.yaml` の `rate_limit_policy`）を読まなくなりました。残っていると exec は既定値で動かずに移す先を示して止まります。移行: 値を `.specdojo/exec-defaults.yaml` へ移し、古いファイルまたはキーを消してください（PJR-0FSB）。
- `exec scaffold` を廃止しました。何も書かず、代わりの `specdojo config scaffold --provider <name>` または `specdojo config scaffold --viewpoints` を示して終了コード 1 で止まります（PJR-0FSB）。
- 対話の `specdojo init` を、オーケストレーターの provider とニックネームの 2 問にしました。project は起動後の会話で設定します。`config init --project <id> --name <name>` で、保存済みのニックネームから最初の project・人の名簿・登録簿を作れます。オプションによる一括の設定は今までどおり使えます（PJR-MENW）。

### 追加

- 更新の道具 `@specdojo/update`（コマンド `specdojo-update`）を足しました。`npx @specdojo/update@latest` で、上げる先の版の移行のお知らせから移行の計画を作って示し、確認してから「入れる前の段（今の版）→ 設定の書き換え → 新しい版を入れる → 入れた後の段（新しい版）→ 配った写しの確かめ」の順に流します。古い版のうちに済ませるお知らせ（`before_update: true`）が当てはまるときは、新しい版を入れる前に流します。`--dry-run` で計画だけを示し、`--yes` で確認を省きます。人が行う段は流さずに止まり、済ませた後に `--done` で流し直します。途中で失敗したときは、流した段と戻し方を示して終了コード 1 で止まります。終わりに、再起動・お知らせの起票・配った写しの確かめの結果など、更新の後にすべきことを `Next steps:` としてまとめて示します（PJR-370Y・PJR-YZEV）。
- `init`・`config scaffold`・`devcontainer scaffold`・`update` が、配ったファイルのハッシュと版を `.specdojo/distributed-files.json` に記録するようになりました。`update` と `doctor` は、同じ版のままでも、配ったまま手を加えていない写しと手を加えた写しを見分けます。記録はリポジトリに commit してください（PJR-YZEV）。
- `specdojo update --files-only` で、版を上げずに配ったファイルだけを確かめられます。`--apply-unmodified` を付けると、手を加えていない写しは聞かずに更新します（PJR-YZEV）。
- `specdojo doctor` が、入っている版の原本と違う写しがあると `[!!] distributed files` の 1 行で知らせます（PJR-YZEV）。
- `specdojo orchestrator brief`（experimental）を足しました。設定・統合ブランチ・登録簿・handoff・受信箱・移行のお知らせ・配った写し・手元の設定を読み、プロジェクトの段階（未設定・統合ブランチが無い・登録簿が空・運用中）と注意、勧める次の一手を返します。`--format json` の形は `docs/specdojo/schemas/v1/orchestrator-brief.schema.yaml` です。読むだけで、ファイル・ブランチ・`register changes` のカーソルを変えず、設定が読めないときも段階 0 と誤りの注意を返します。人の名簿がまだ無い間は、保存済みの `user.nickname` を使います（PJR-EW25・PJR-MENW）。
- 手元の設定 `.specdojo/specdojo.local.config.json` に、このチェックアウトを使う人のニックネーム `user.nickname` を足しました。人の名簿（`members_path`）の nickname か別名でなければエラーにします。`specdojo config set-user --nickname <name>` で書けます（PJR-EW25）。
- 後から参加した人を案内する配布の skill `specdojo-joining` を足しました。設定の `project_context`・開いている `epic`・最近 2 週間の `decision` による概要、目的別の読む文書（最大 3 件）、Contribute の候補（担当未定の `easy`・`medium` の `todo`、未決の `question`、`review` 待ちから最大 5 件）、`pm-members.yaml` と `config set-user` への登録から最初の 1 件の着手までを案内します。`init` と `config scaffold --provider <name>` で配られます（PJR-847G）。
- `specdojo test-docs`（experimental）で、Contract-Based Testing の派生レポートを作れるようにしました。契約一覧（`cbt-contracts`）と導通テストの道筋（`cbt-smoke`）・要求を、テストの収集一覧・実行レポートと突き合わせ、契約のテスト漏れ、表にないテスト、要求の tag の誤りなどを示します。`test-docs collect` が vitest と Playwright のテストの一覧を集め、`test-docs stamp` がレポートごとに環境・commit・CI の run を記録し、`kind: cbt-report` の設定の `test-docs generate` が `cbt-report.json` と `cbt-report.md` を書きます。再実行や CI のやり直しで通ったテストは合格に数えず、`flaky` と示します。終了コードは、検査に通れば 0（テストの失敗は変えません）、診断か `--check` の差分があれば 1、検査できなければ 2 です。設定と CI の手順の例は、コマンドリファレンスの `test-docs` にあります（PJR-M6VJ・PJR-DZ5Q・PJR-ANCB・PJR-FSSB・PJR-XJ16）。
- `grade run` に `--parallel <n>` と `--by <nickname>` の繰り返しを足し、1 つの run 内で複数の評価役へ文書を振り分けて評価できるようにしました。provider ごとの `max_concurrency` を守って空き枠を待ち、結果反映と commit は直列に行います。`--fallback-by` は rate limit に達した worker ごとに切り替わります。`exec stop`・SIGINT・SIGTERM は評価中の agent と空き枠待ちを中断し、完了済み結果を残して同じ `--run-id` で未完了分だけ再開できます（PJR-NBS8）。
- `grade list`・`grade run` などに `--doc-type <type>` を足しました。guide・standard などを種類でまとめて選べます（非推奨の文書は選びません）。`--standard-changed` で、書き方の標準（`<type>-authoring-standard.md`）の変更後に、その種類の文書を採点し直す対象として選べます。`grade apply` は `source_hashes` に `authoring-standard` を記録します（PJR-BAYZ）。
- grade の結果の指摘に、任意の項目 `quote` を足しました。以前の記録はそのまま読めます（PJR-CP3B）。
- `agent launch` に `--reference-dir <path>` と `--project <project-id>` を足しました。宣言していない場所を渡すと、起動せずエラーで止まります（PJR-0EY5）。
- `orchestrator attach`（claude）が、利用上限のリセットの後も止まったままのセッションへ、承認済みの作業を続ける合図を 1 行入れるようにしました。Claude Code の標準の自動継続が先に働けば入れません。上限の間は登録簿の変化の通知を止め、リセットの後にまとめて知らせます。合図は `--no-resume-after-limit` で止められます（PJR-265F）。
- `orchestrator attach` が、起動元の specdojo パッケージの版の更新（同じ版番号でのビルドの更新を含む）を監視の間隔で見つけ、既読のカーソルと会話を保って監視を新しい版で起動し直すようにしました。待ち受けに、更新の前後の版と指示の本文を更新する条件を 1 回知らせます。Claude・OpenCode では `--restart-on-update` で、待ち受けのときだけ agent を `--continue` で起動し直せます（PJR-30PQ）。
- `register changes --only requests` で、依頼だけを一覧にし、ほかの変化は件数だけを示します（PJR-B9YG）。
- CLI コマンドリファレンスの「安定度の区分」に、利用者のリポジトリが頼る約束ごと（設定・frontmatter・登録簿・記録のイベント・実行記録の置き場・CLI・`doc-index.json`・型・schema の置き場）の一覧を足しました。約束ごとごとに stable / experimental の区分、形を確かめる手段、移行の道、正本の場所を示します。stable は、互換を壊す変更に必ず移行の道を付けるという意味です。exec のイベント・登録簿の event と `.specdojo/doc-index.json` は stable としました（PJR-8A9P）。

### 非推奨

- `kind` のない設定の `specdojo test-docs generate`（工程別の試験の文書と `trc-requirements-to-tests` の生成）を非推奨にしました。生成のたびに標準エラーへ案内を出します。出力・診断・終了コードは変わりません。0.21.0 以降の版で外す予定です。`kind: cbt-report` の設定へ切り替えてください。生成した文書に手で書いたケースと対応方針は、自動で移しも消しもしません（PJR-XJ16）。

### 変更

- `specdojo update` は、更新の道具 `@specdojo/update` の最新版へ引数を渡して呼ぶようになりました。配った写しだけを確かめる `--files-only` は本体で動きます（PJR-PWQJ）。
- `specdojo update` の配ったファイルの確かめで、手を加えていない写しを「unchanged since it was distributed」と示すようにしました（記録が無いときは前の版の原本と比べる、今までの見分け方を保ちます）（PJR-YZEV）。
- 移行のお知らせの段（`steps`）に、流す時・流す版と、specdojo のサブコマンド（`run`）・設定のキーの付け替え（`edit_config`）・人が行う段（`manual`）を書けるようにしました。これまでの文字列の段は人が行う段として読みます。移行のお知らせの schema に `before_update` を足しました。`register-sync-removal-0-19` は、記帳の取り込みと設定の書き換えを `@specdojo/update` が流す形にしました（PJR-370Y・PJR-YZEV）。
- `doctor` と `notice list` は、設定が読み込みで止まるときも、当てはまる移行のお知らせと読み込みのエラー（原因と直し方）を示します。移行のお知らせ `register-sync-removal-0-19`・`legacy-agent-settings-0-19` を足しました（PJR-0FSB）。
- `config scaffold --github-actions` が作る workflow は、`project/*/register` を同期ブランチとして push の検査から外さなくなりました（PJR-0FSB）。
- sync（互換の `register_sync`）が有効な project で、`exec run` の `--task`・`--auto`・in-place の `--register`、`exec resume`、`exec cycle`、`exec plan` が、始める前に sync ブランチを現在のブランチへ自動で取り込みます。`--loop` は回ごとに取り込みます。staged の変更・衝突・detached HEAD・オフラインなどで取り込めないときは、何も始めずに終了コード 1 で止まります。`--dry-run` は予定だけを表示します（PJR-CFND）。
- `orchestrator attach`: 通知の既定を、通常の project では「依頼」（受信箱に新しく載ったほかの project からの起票と、同じ project へほかの人が起票した項目）だけにしました。統括の project（`coordinator.manages` を持つ）は今までどおりすべての変化を通知します。今までの通知に戻すには `--notify all` を付けます。ほかの人の起票は、個票を足した commit の作成者のメールと手元の Git の `user.email` を比べて見分けます（PJR-B9YG）。
- `orchestrator attach`: 登録簿の専用ブランチ（`sync`）を、起動のときと `--fetch-interval`（既定 5m、0 で取らない）ごとにリモートから取ります。更新するのはリモート追跡の ref だけで、認証の入力を端末に求めません。`--no-notify` では取りません（PJR-B9YG）。
- 利用上限の通知のリセットの時刻で、曜日つき（`resets Mon 12:00am`）・月日つき（`resets Dec 22, 3pm`）・分の無い時刻（`resets 3pm`）を読むようにしました。`exec run` も週次の上限の再開の時刻を記録します（PJR-265F）。
- `grade run` で agent の出力が読み取れなかった（`$analysis` の marker の誤りなど）とき、その文書だけを 1 回やり直すようにしました。やり直したことと最初の崩れの 1 行は、ログと `run.json` の `retries` に残ります。観点の誤りや agent の失敗・rate limit はやり直しません（PJR-3AZS）。
- 採点の plan は、対象そのものの行と短い引用（`QUOTE`）を求め、`grade apply` は引用を本文と照合して行を直します。再評価の plan は、前回の指摘の今の位置を示します（PJR-CP3B）。
- `specdojo trace specs` は、要求から仕様へのトレース（`trc-requirements-to-specs`）の全体を、要求文書・仕様の文書・設定だけから生成します。前の版の章と `status` は引き継ぎません。目的は設定の `purpose`、対象外とその理由は `out_of_scope`、状態は `status`（既定は `draft`）に書きます。「ギャップと対応方針」は、充足していない要求の理由を示す「ギャップ」に変わり、「変更履歴と更新ルール」はなくなりました。出力先に手で書いた章が残っているときは、書き込まずに終了コード 2 で止まり、移す先を示します。`trc-requirements-to-specs` の rulebook と sample も、手で書く章のない形に改めました（PJR-9195）。
- 影響調査（`imp-business`・`imp-data`・`imp-interface`・`imp-operations`）を、変更要求ごとに作れるようにしました。個別の変更要求の影響調査は `050-impact-analysis/pjr-xxxx-<topic>/` に `imp-business-pjr-xxxx.md` の形で置き、文書 ID は `<project-id>:imp-business-pjr-xxxx` とします。プロジェクト全体の影響調査の置き場と名前は変わりません。`based_on` に書く個票の ID は、topic まで含む形（`<project-id>:pjr-xxxx-<topic>`）に改めました。影響調査を文書に分ける目安は `pjr-rulebook` に足し、成果物カタログの雛形 `dct-impact-analysis-template.yaml` には変更要求ごとの影響調査の行 `imp-change-request` を足しています。既存の project は、必要ならこの行をカタログに写してください（PJR-JHND）。
- 影響調査（I/F）の rulebook（`imp-interface-rulebook`）で、契約互換性・障害波及・連携先調整の 3 観点それぞれに、高・中・低の条件を定めました。既存の互換性を保つが連携先の改修が要る場合と、連携は続くが誤った値が波及する場合の判定も示しています。3 観点の最大値を影響度とする規則は変わりません。影響調査（I/F）の手本の影響度の条件も rulebook に合わせました（PJR-B8JN・PJR-B4EN）。
- テストの型（`cbt-policy`・`cbt-contracts`・`cbt-test-code`）に、セキュリティ・可用性・操作性の契約の例、稼働率のように運用中に測る契約とリリース前の関門の分け方、性能のテストを書く手順を足しました。契約の整合性と非機能要件（機密性・安全性、可用性、操作性）の手本を、契約一覧の手本に足したサービスの品質の行に合わせました。非機能要件の索引の手本では、契約一覧に行がある要件とまだない要件を分けました（PJR-7SKF・PJR-1WZS・PJR-B4EN）。
- 可用性と機密性・安全性の非機能要件の手本で、測定・検証の章から運用手順の再掲と繰り返しを除き、要件ごとの記録先と測り方を読み取りやすくしました（PJR-FZ2B）。
- Contract-Based Testing・非機能要件・運用手順の型を、採点（grade）の指摘で手直ししました。規則の意味は変えていません（PJR-EQ46・PJR-592Z・PJR-4JYK・PJR-CANX）。
- rulebook の「推奨 Frontmatter 項目」の章の形を、rulebook 記述標準にそろえました。`pjr`・`pm-plan`・`prj-overview` の表以外の規則を本文要件・記述ガイドへ移し、`mm`・`pr`・`sch`・`dct-index` と C4 の Mermaid 記法の型 3 件に章を足しています。規則の内容は変えていません（PJR-RSPH）。
- スケジュール作成ルール（`sch-rulebook`）から strategy 生成の仕組みの再掲を外し、Schedule 設計ガイドへの参照に置き換えました。作成者が宣言する規則の意味は変えていません（PJR-1A84）。
- edit の plan の共通規約に、生成された写しは直さず正本を直すことを足しました（PJR-6HDC）。
- 配布の skill `specdojo-exec-recover` に、古いテストで親の検証が落ちたときと `grade run` の出力が崩れたときの再開の仕方を、`specdojo-criteria-writing` に、例外・参照の直し・図の確かめ方を完了条件に書くことを、`specdojo-close-check` に、図を描いて確かめることと、採点のある project では採点し直してから close することを足しました（PJR-FDW3）。
- オーケストレーターの本文とオンボーディングの skill を、起動時に `orchestrator brief` で段階と注意を読む形にしました。project の作成・統合ブランチの準備・最初の起票を順に案内し、運用中は引き継ぎ・受信箱・移行のお知らせ・古い配布の写し・review と waiting を扱い、利用者のニックネームの確認から `specdojo-joining` の案内へつなぎます。すでに配った本文には自動で入らないため、`npx specdojo update --files-only` で更新してください（PJR-2QDY）。
- オーケストレーターの本文（配布の雛形）に、`orchestrator attach` の通知の扱いを足しました。`[specdojo]` で始まる 1 行は利用者の発言ではなく読み取りのきっかけとして扱い、承認や指示とみなしません。
- オーケストレーターの本文に、`guarded-push --repo` でのプロダクトリポジトリへの push と、複数人で運用するときの条件を書きました（PJR-B371）。
- `specdojo catalog validate` が、成果物の `done_criteria[].viewpoint` を project の観点定義と突き合わせるようになりました。観点定義に無い観点と、成果物の採点で使えない観点（`grade_targets` が `deliverable` を含まない観点）をエラーにし、grade が採点の途中で止まる前に見つけます（PJR-CW4R）。
- `README.md` と `README.ja.md` を、概要・始め方・詳しい文書への入口に絞って書き直しました。始め方を specdojo.org と Quick Start ガイドの題材（`landing-page` に FAQ を加える）にそろえ、初期設定の commit の手順を足しました。テンプレートリポジトリとしての導入と v0.3.0 移行ガイドの案内は外しました（PJR-V7BE）。
- `README.md`・`README.ja.md`・`CONTRIBUTING.md`・`.github/PULL_REQUEST_TEMPLATE.md` に、外部からの貢献は Issue だけを受け付け、Pull Request は今は受け付けていない方針とその理由を書きました（PJR-3288）。
- 「SpecDojo の考え方」で、SpecDojo が実践する分野 Continuous Specification Engineering（CSpE）の日本語名を「継続的仕様工学」と定めました。日本語の文書の初出は「継続的仕様工学（Continuous Specification Engineering; CSpE）」と書き、2 回目以降は CSpE と書きます。正式名称（英語）・略称・愛称の Spec道と、分野の定義の意味は変わりません（PJR-RZ44）。
- 全体概要ガイドの構成の章（「プロジェクトリポジトリと二種類の文書」に改題）と「プロジェクトの基本的な流れ」を今の仕組みに合わせました。「SpecDojo Unit」という言葉をやめ、プロダクトリポジトリと分けたプロジェクトリポジトリ（`<app>-specdojo`）に複数の project を置き、各 project が `repos` でプロダクトリポジトリを宣言する形で説明します（ドキュメント構成ガイド・ID とファイル命名の標準・ブランチの標準・ディレクトリレイアウトのリファレンスも同じ言い方に修正。ID が一意である範囲は変えていません）。流れを「登録簿の項目を 1 件ずつ回す」と「epic・カタログ・strategy・schedule で一気に作る」の 2 系統に改めました。ドキュメント構成ガイドから「成果物カタログ・Schedule・実行管理の関係」の章を外し、内容分類軸と実行管理軸の説明を Schedule 設計ガイドへ移しました。あわせて流（Ryu）の導出と型の 4 種・8 種の関係を SpecDojo の考え方とそろえました（PJR-R6XC）。
- 文書サイトのガイドのメニューを「型で作る」「流を選ぶ」「技で回す」に分け、流（進め方）ガイドを「流を選ぶ」に置きました。`approach` の値ごとの流の名前・参照方針・対応テンプレートの一覧は、新しい「approach リファレンス」（`specdojo:approach-reference`）へ移しました。流のガイドの ID と、`approach` の値・動きは変わりません（PJR-MJBS）。
- 複数リポジトリの運用ガイド（`multi-repository-guide`）を新しく置き、ドキュメント構成ガイドの「別リポジトリ構成」から、現行実装の境界、`Refs:` と result による追跡、worktree と統合の順序、統合の失敗と再開を移しました。規則と手順は変わりません（PJR-KXR4）。
- 止まった実行の見張り・手当て・診断案の説明を、登録簿運用ガイドから新しい「実行の見張りガイド」（`exec-watch-guide`）へ分けました。動作は変わりません（PJR-3WRM）。
- 要求から仕様・テストへの対応表が手で作る成果物ではなく生成するビューであることを成果物リファレンスに明記し、推奨の置き場を `controls/generated/traceability/` に揃えました。コマンドリファレンスの `trace specs` の設定の例と、`trc-requirements-to-specs` の rulebook の置き場・文書 ID の説明も合わせています。出力先は今までどおり設定の `out` で変えられ、コマンドの動作は変わりません（PJR-3T94）。
- Git ブランチ運用標準とブランチワークフローガイドを、保護の例外を置かない方式にそろえました。複数人で運用する統合ブランチと `main` は、直接の push の禁止・作成者以外の承認・検査の合格をサーバー側で強制します。`exec` の成果は `develop` から切った feature の上で実行し、Pull Request で統合します。専用の GitHub App や service account を bypass actor にする手順は廃止しました。設定済みの場合は bypass の登録を外してください。プロダクトリポジトリの `develop` 1 本は推奨とし、プロダクト側の決まりがあればそれに従います（PJR-EK56）。
- ガイドの説明を実装に合わせて直しました。文書サイトのビルドには D2 CLI v0.9.0 が要ること、登録簿の項目の実行では commit 対象を `targets` の許可リストで絞らないこと、worktree の統合先（単独運用は `develop`、複数人の運用は feature）、オーケストレーターの設定の provider ごとの置き場、`exec plan --task` が `runs/schedule/<タスク ID>/fixed/plan.md` を上書きすること、自動実行が checkpoint の前に止まったときは `exec resume` ではなく `exec run` をやり直すこと、`exec scheduler` はメンバー定義の `scheduler_strategy` を先に使うこと、`exec stop --grade` と `exec stop --queue` は評価中の文書の終わりを待たずに agent を中断することを書いています（PJR-CT65・PJR-6A5C・PJR-B99P）。
- コマンドリファレンスから削除済みのコマンドの記載を除き、`commit_type`・`commit_scope`、Job の `--worktree`、`grade` が評価する文書の種類の説明を実装に合わせました。登録簿運用ガイドの、見張りの朝報告の公開、報告の専用ブランチ、`register_sync` から `sync` への移し替え、push し直しの上限の説明を直しました。コマンドの安定度の一覧から、存在しない `night-orchestrator` を除きました。コマンドの動作は変わりません（PJR-4SRV）。

### 不具合修正

- `exec run` の統合で、commit の hook が変更を戻して commit の対象のファイルが commit に入らなかったとき（commit が空になったときを含む）、success にせず `waiting` で止め、`block_reason` に入らなかったファイルと hook が戻した見込みであることを書くようにしました（PJR-6HDC・PJR-E360）。
- 全体の `specdojo build` で、今の作業ツリーに登録簿のフォルダが無い project は、理由を示して飛ばし、ほかの生成を続けるようにしました。`--project` を指定したときは今までどおり scaffold を案内して止まります（PJR-21C5）。
- sync（互換の `register_sync`）が有効な project で、起票した直後の項目を `exec run --register <id> --worktree` で実行すると `Register item not found` で止まる不具合を直しました。項目を探す前に sync ブランチを取り込みます。取り込めないときは、何も始めずに終了コード 1 で止まります。`--dry-run` は取り込まず、専用ブランチにだけある項目を、取り込めば見つかるものとして示します（PJR-Y4QA）。
- `grade run --worktree` で、プロダクトリポジトリの文書を採点できなくなっていた不具合（0.17.0 から）を直しました。grader に渡す文書・rulebook・sample のパスと、採点の後の結果の読み取りが worktree から辿れず、すべて失敗していました。記録に残すパスは変わりません（PJR-QQRN）。
- `grade run` の評価者に Antigravity（`agy`）を指定したとき、`repos` で宣言したリポジトリの文書を読めずに評価が止まる不具合を直しました。宣言したリポジトリだけを読み取り専用で渡します（PJR-0EY5）。
- `--target deliverable` の自動の選び方が、カタログにある SpecDojo のメタ情報を持たない文書 1 件で止まらず、警告して飛ばすようにしました（PJR-BAYZ）。
- 採点の指摘が、対象の直前の行や表の罫線を該当箇所として記録していた不具合を直しました（PJR-CP3B）。
- `@specdojo/docs-site`: 文書の前に出す採点の指摘の場所を、今の本文から探し直して、章の見出しとファイルの行番号で示します。見つからない指摘は「採点の後に変わった箇所」と示し、行番号を出しません（PJR-CP3B）。
- 文書サイトで、製品と project のリポジトリを分けた構成のときに grade の要約が出ない不具合を直しました。`external_projects` に宣言した project の記録も読み、文書の `document` と `path` が一致するものだけを出します。要約は折りたたみになり、開くと指摘の重さ・行・該当箇所・説明を見られます。採点の後に変わった文書には「採点後に変更あり」と示します（PJR-GDS0）。
- `specdojo grade` の機械的な検査（`vp-qe-config-validity`）が、インラインコードとコードブロックの中の `_TODO_`・`_ASSUMPTION_` まで未解決の目印と数え、記法を説明する文書に major を付ける不具合を直しました。過去の採点に残るこの検査の指摘は、再評価の plan に前回の指摘として示しません。`register close` の `_TODO_` の判定も同じ処理にそろえ、閉じていないバッククォートの後ろに残る目印を見落とさないようにしました（PJR-DXPV）。
- `specdojo build --only index` が更新する成果物リファレンスの「型」の列に、rulebook が配列で宣言した sample が出ず、未整備の `—` になっていた不具合を直しました。複数の sample は `sa:<名前>` のリンクで並びます。未整備の型は `te:—` のように種類を添えて示します（PJR-6A5C）。
- `specdojo register build` が、`derived_from`・`depends_on` の別の project の項目が見つからないだけでエラーで止まり、文書サイトのビルドが止まる不具合を直しました。同じリポジトリの別の project の項目も、統合ブランチに加えて登録簿の専用ブランチ（ローカルと remote-tracking）から探し、一覧の作成では、設定にある別の project の見つからない・読めない項目を `WARN:` にとどめます。設定に無い project（`external_projects` にも無いもの）は打ち間違いか設定の誤りとして、一覧の作成でもこれまでどおりエラーにします。`register add` / `update` の `--from`・`--depends-on` はこれまでどおり拒否します（PJR-HWRM）。
- `specdojo orchestrator attach` で claude を `--agent` つきで起動したときや、会話に名前を付けたときに、`register` の変化の通知が入らない不具合を直しました。入力欄の上の罫線に名前が付いた画面も待ち受けと見分け、tmux などの端末が自動で返す応答を、打った文字に数えないようにしました（PJR-D639）。
- 登録簿の項目が多い project で `specdojo orchestrator attach` を使うと、まだ読んでいない `register` の変化があるあいだ、文字の入力と画面のスクロールが繰り返し止まる不具合を直しました。変化の確認を別のプロセスで行い、確認の途中でも入力と画面が止まらないようにしました。`register changes` と `attach` の確認は、前に読んだ後に変わった項目だけを読むため、短い時間で終わります（PJR-WWVV）。

## [0.18.0] - 2026-12-15

### 追加

- テストの型を Contract-Based Testing（契約に基づくテスト）の 5 種類で組み直しました。テスト方針（`cbt-policy`）・契約一覧（`cbt-contracts`）・契約の整合性の確認（`cbt-consistency`）・導通テスト（`cbt-smoke`）・テストの実装（`cbt-test-code`）の rulebook・recipe・sample・template を足しています。ケースと具体値はテストコード、結果はテストレポートを正本とし、文書にはケースを写しません。人が行うテストの記録、ケースの選び方、要求の母集団、関門の例外、内部の部品のテストの扱いも含みます。型の status は `draft` です（PJR-ZQB8）。
- 統括オーケストレーター（experimental）を足しました。統括の project の設定 `projects.<id>.coordinator.manages` で管理する project を宣言し、`specdojo coordinator collect`・`coordinator dashboard`・`coordinator plan`・`coordinator grant` で、複数の project の項目の一覧・進み具合・1 日の実行計画の decision と承認・承認つきの autopilot の付与を扱います。統括の予約名 `coordinator-orchestrator` と、統括の本文（skill）と agent の設定の雛形 `templates/coordinator/` も足しました（PJR-PFC7）。
- `specdojo doctor` が、設定の各 project の受信箱（`register build` が `generated/pjr-inbox.md` を作る判定と同じ）に未仕分けの項目があるとき、project ごとに `[!!] inbox <project-id>` の 1 行を出します。0 件の project は出さず、終了コードは変えません。受け手のオーケストレーターはセッションの始めと作業の区切りに受信箱を読み、仕分けの routine（`orchestrator inbox-triage`）は人がしばらく開かない project 向けの任意の手段に位置づけ直しました（PJR-5425）。
- `specdojo orchestrator attach`（experimental）を足しました。TUI を `node-pty` の PTY で包んで起動し、`register` の変化を、入力を待っているときだけ 1 行の通知として注入します。端末の大きさの変更は `SIGWINCH` に加えて標準出力の `resize` でも受けるため、Windows でも表示の幅が追従します。`node-pty` が読めないとき、標準入出力が端末でないときは `orchestrator launch` と同じ起動に切り替えます（PJR-QSYP）。
- `specdojo register changes`（experimental）で、前回の確認から増えた `register` の変化を読み取りだけで数えられます。
- `specdojo doctor` が、`node-pty` を読めるかを確かめて直し方を示します。
- `node-pty` 1.2.0-beta.19 を `optionalDependencies` に足しました。入らない環境でも他の機能は動き、`orchestrator attach` は切り替えの起動になります。

### 非推奨

- 工程別の試験の型 13 種類（`tsp-index`・`utc-index`・`utc`・`itc-index`・`itc`・`etc-index`・`etc`・`stc-index`・`stc`・`atc-index`・`atc`・`trc-requirements-to-tests`・`imp-test`）の rulebook と sample を `deprecated` にし、Contract-Based Testing の 5 種類の型（`cbt-policy`・`cbt-contracts`・`cbt-consistency`・`cbt-smoke`・`cbt-test-code`）へ切り替えました。成果物カタログの雛形 `dct-test-specs-template.yaml` は 5 種類の型で試験の成果物を宣言し、`dct-impact-analysis-template.yaml` から `imp-test` を外しました（テストへの影響は契約一覧の行とテストの見直しとして扱います）。成果物リファレンス・ドキュメントメタ情報標準・ID 命名標準・配置リファレンスの案内も新しい型に合わせました。非推奨のファイルは消さず、既存の文書と `test-docs generate`（experimental）の生成の根拠として残します。`test-docs generate` は今の形のままで、新しい型に合わせた作り直しは別の項目で扱います。既存の project は、カタログの `dct-test-specs.yaml` を雛形に合わせて切り替えてください（PJR-KV9V）。
- `test-document-scope-standard` を `deprecated` にし、冒頭で Contract-Based Testing の型へ案内します。文書サイトのメニューでは、旧試験の型と、この標準を、それぞれの分類の末尾の deprecated の小分類に置きます（PJR-1FYB・PJR-6CK8）。

### 変更

- 非機能要件（`nfr-*`）と影響調査（データ）・重要な処理の流れ（`sysd-critical-flows`）の型の検証先を、旧試験の型から Contract-Based Testing の契約一覧へ切り替えました（PJR-7MZC・PJR-98J1）。
- 要求の tag（`@req:<要求文書ID>:<項目ID>`）の書式と検査の意味の正本を、`cbt-test-code` の rulebook に移しました。書式は変わりません（PJR-PJ44）。

### 不具合修正

- 別のリポジトリにある同じ ID の project から `external_projects` の別名で起票した項目を、受け手の項目と区別できるようにしました。`register add` は起票元のリポジトリの名前を add event の `origin_repository` に残し、受け手の受信箱（`generated/pjr-inbox.md`）に載せます。起票元は受け手の `external_projects` の別名か、`<project-id>@<repository>` で表示します。呼び出し元の項目への `--from <project-id>:PJR-XXXX` は、相手の `external_projects` で呼び出し元を指す別名へ置き換えて渡します。別名が無いときは起票前に止まります。文書サイトの wikilink は `[[<別名>:<id>]]` で相手の文書を引けます。手元と相手の両方にある project 修飾の id には曖昧の警告を出します。`origin_repository` の無い今までの記録は、従来どおり読めます。相手の CLI が `--origin-repository` を持たない版のときは、警告して渡しません（PJR-ERGC）。

## [0.17.1] - 2026-12-13

### 不具合修正

- `notice apply --commit` と、`register add`・`register update` の `--section`・`--section-file`・`--batch` が、表を含む節を prettier の整形どおりの列幅で書くようにしました。日本語を含むセルでも列幅がそろいます。これまでは作業内容の表の列幅がそろわず、pre-commit で `prettier --check` を流すリポジトリでは移行のお知らせの起票の commit が止まっていました（PJR-TDCD）。
- `execution: human` のタスクなどを claim したときの result が `runs/<出どころ>/<タスク ID>/<タスク ID>/` とタスク ID を繰り返し、長いタスク ID で push の前の検査（path-too-long、160 文字）に止まっていた不具合を直しました。固定の名前の run は `runs/<出どころ>/<タスク ID>/fixed/` に作り、文書 ID と claim し直しで同じ result を使い直す扱いは変えません。作る result が 160 文字を超えるときは、claim がイベントも記録も書かずに止まります。昔の `<タスク ID>/<タスク ID>/` はそのまま読め、`exec shorten-run-dirs`（記録の移行の入口の `run-dirs` 段）で `fixed/` へ移せます（PJR-XSZY）。

## [0.17.0] - 2026-12-13

### 追加

- project 間の受信箱を足しました。`register add --project <別の project>` は起票元を add event の `origin_project` に残し、`register build` はよその project から来た未仕分けの `open` の項目を `generated/pjr-inbox.md` に一覧します。`orchestrator inbox-triage` は読み取り専用の agent を非対話で起こし、question・handoff の起票と優先度の案だけを記帳します（autopilot・状態遷移・成果物と `src` の変更は拒否します）。仕分けは `register triage` で個票の入力と `triage` event に残り、同じ項目を二重に仕分けません。配布物に routine の例 `templates/routines/rtn-orchestrator-inbox-triage.yaml`（既定 `enabled: false`）を足しました（PJR-H9JD）。event の action `triage` と `origin_project` は 0.16.0 以前の CLI では読めないため、受信箱は全 clone の CLI をそろえてから使ってください。
- `config init` の既定の `.gitignore` に、見張り・night-orchestrator・trace stale の報告の置き場を足しました。手元の状態の報告は公開せず、`routine publish` は共有の状態の報告に限る扱いを routine 運用ガイド・コマンドリファレンス・設定リファレンスに書きました。すでに追跡している報告は追跡を続けます（PJR-1SK1）。

### 変更

- routine ごとに `policy.lease` で取り合いを選べるようにし、lease の印を統合ブランチへ取り込まない専用ブランチに分けました。Job・見張りの実行の記録は手元に置き、報告は `routine publish` で 1 日 1 commit にまとめて公開します（PJR-EKTN）。移行では、全 clone の CLI を更新し、除外の雛形の適用と既存の記録の追跡の解除、日次の報告の公開を担う clone と起動の設定を確かめてください。旧 routine ブランチの未統合の報告はファイルだけを移し、ブランチ全体を merge しないでください。
- rulebook の章の名前・推奨 Frontmatter 項目の表・禁止事項の表を、rulebook 記述標準にそろえました。2 章の名前は中身に合わせて `位置づけと用語定義`・`位置づけ`・`用語定義` から選びます。規則の内容は変えていません（PJR-5W18・PJR-4TTG）。

### 不具合修正

- `grade run --worktree` が、プロダクトリポジトリの文書の `path`・schema の行・完了条件のファイル名を worktree の場所から数えていたため、in-place と別のファイルができ、yaml-pages build が Duplicate document ID で止まっていた不具合を直しました。元の作業ツリーから数えます（PJR-SNAT）。

## [0.16.0] - 2026-12-12

### 追加

- オーケストレーターの本文に、`guarded-push --dry-run` を単独のコマンドで流して push の範囲を示すこと、記帳をほかのコマンドと混ぜないこと、方針を任されたときは範囲内を聞かずに進め、push・リリースなどは引き続き聞くことを書きました（PJR-G0S6）。
- `specdojo.config.json` の `sync.branches.routine` で、3 つ目の同期の種類 `routine` の専用ブランチ（既定 `project/<project-id>/sync/routine`）を足しました。`sync` が有効な project では、`routine run`（`--due` を含む）が回ごとに「実行中」の印を fast-forward だけの push で取り合い、push が通ったマシンだけが実行して、`execution_path` の `reports/`・`watch/`・`routines/` の記録と「完了」の印を同じブランチへ commit して push します。複数のマシンで同じ回を二重に実行しません。印の期限は routine の `policy.lease_ttl`（既定 `6h`）で、過ぎればほかのマシンが取り直せます。remote に届かない回は実行せず警告を残し、`routine run --force` は取り合いを飛ばして実行したことを記録します。`register branch-merge`・`branch-push`・`branch-refresh`・`branch-guard`・`branch-check` と GitHub Actions・lefthook の雛形も `routine` を扱います。Job の run の記録（`runs/job/`）は含めません。`sync` が無効な project と `register_sync` は従来どおり作業ツリーに書きます（PJR-XZZM）。
- `guarded-push --repo <name> --branch <preview_branch>` で、プロダクトリポジトリの統合ブランチの先端を、`specdojo.config.json` の `repos[].preview_branch`（例: `site/next`）で宣言した公開用のブランチへ fast-forward だけで送れるようにしました。巻き戻し・分岐・統合ブランチ以外を元にした送信（`--from`）は止まります。`--dry-run` は送る元の行（`Source:`）も表示します。`preview_branch` を統合ブランチ・`main` などの予約された名前で宣言した設定は、読み込み時にエラーになります（PJR-J0WP）。
- `exec run --register` がプロダクトへ積む commit に、変更の理由と要点の本文を入れられるようにしました。`specdojo.config.json` の `repos[].commit_body` を `true` にしたリポジトリでは、executor が報告の `commit_bodies` 欄に書いた本文を、1 行目と `Refs:` の行の間に入れます。本文の言語や書き方の決まりは `repos[].commit_body_instructions` で足せます。本文の `Refs:` の行は取り除き、1 行を 100 文字以内に折り返します。設定しないリポジトリと、executor が本文を書かなかった commit は従来どおり 1 行目と `Refs:` の行だけです（PJR-3KWM）。
- `specdojo.config.json` の `repos[].rerun_commit` で、同じ項目を流し直したときにプロダクトへ積む commit の形を選べるようにしました。`fixup` にすると 1 行目を `fixup! <同じ項目の最初の commit の 1 行目>` にし、PR の前に `git rebase -i --autosquash` で最初の commit に畳めます。統合先の履歴は書き換えず、本文と `Refs:` の行は従来どおり入ります。最初の commit が見つからないときは従来の形で commit し、理由を `integrate.log` に記録します。省略時（`numbered`）は従来どおり 1 行目に `(run N)` を付けます（PJR-AHZK）。
- `@specdojo/docs-site` に、project の文書だけを載せるサイトの組み立てを足しました。`SPECDOJO_DOCS_SCOPE=projects` では `docs/<locale>/projects/` だけを載せ、SpecDojo の文書と `repos` のプロダクトの文書は載せません。そこへの wikilink と Markdown のリンクは、製品の文書のサイト（`SPECDOJO_DOCS_PRODUCT_SITE_URL`、既定 `https://docs.specdojo.org/`）か、`SPECDOJO_DOCS_PRODUCT_LINKS` で宣言したリポジトリの URL へ向けます。宣言しないリポジトリの文書へはリンクしません。サイトから外した実行記録の正本の URL は `SPECDOJO_DOCS_SOURCE_REPOSITORY_URL`・`SPECDOJO_DOCS_SOURCE_BRANCH`・`SPECDOJO_DOCS_SOURCE_PROJECT_BRANCHES` で変えられます。この範囲では、id を持たない SpecDojo の文書を `[[specdojo:<ファイル名>]]` で、OpenAPI 形式の YAML を `x-spec-meta` の id で引き、ページの無いものは `SPECDOJO_DOCS_SPECDOJO_SOURCE_URL`（既定は specdojo-cli の GitHub）の正本へ向けます。project の文書に無い project 修飾の id はプロダクトの文書の同じ id へ向け、同じ id が複数のリポジトリにあるときはリンクを書いた文書の project の `repos` を優先します。どれも設定しないときの組み立ては従来どおりです（PJR-56GF）。
- `register update` に、個票の作業内容の表と節を手直しするオプションを足しました。`--work-row <No>` で表の行を選び、`--work-title`・`--work-owner`・`--work-status`・`--work-memo` で担当・状態・メモなどを直し、`--work-add` で行を足せます。対応結果などの節へは `--section <名前> --append <本文>` または `--append-file <path>` で追記できます。節を丸ごと差し替える `--section-file` は、完了条件のように節全体を書き直すときに使います（PJR-5P8Q）。
- `@specdojo/docs-site` に、プロダクトの文書の扱いを変える環境変数を足しました。`SPECDOJO_DOCS_PRODUCT_REPOS` は載せるプロダクトのリポジトリ、`SPECDOJO_DOCS_PRODUCT_LABEL` はサイト上の呼び名、`SPECDOJO_DOCS_PROJECT_SITE_URL` は project の文書のサイトの URL を指定します（PJR-2TQS・PJR-PH4E）。
- `@specdojo/docs-site` の project の文書のサイト（`SPECDOJO_DOCS_SCOPE=projects`）で、サイドバーに登録簿の個票を 1 件ずつ並べず、登録簿の一覧と集計ビューへの入口だけを出すようにしました。個票のページは一覧・wikilink・検索から開けます。サイドバーが全ページに埋め込まれて成果物が大きくなり、GitHub Pages の配置が時間切れになるのを避けるためです。あわせて、`execution/grade/` の grade の結果と `execution/reports/` の報告、生成物の区画（`execution/generated/`・`schedule/generated/`・`010-deliverables-catalog/generated/`・`routines/generated/`・`jobs/generated/`）も、サイドバーでは一覧のページへの入口 1 件にまとめます（一覧のページは組み立てで作ります。ページ自体は公開します）（PJR-YYHB・PJR-KTGQ）。

### 変更

- `specdojo update` が設定の手直しに関わる CHANGELOG の行を示すとき、設定ファイルの名前に加えて、`repos[].`・`projects[].` のように配列の添字つきで書いた設定のキーを含む行も拾うようにしました（PJR-M53W）。

### 不具合修正

- 登録簿の event のファイルの schema のパスが誤っていた不具合を直しました（PJR-VYYF）。
- cli を変えない run でも、specdojo-cli の develop に空の merge が積まれる不具合を直しました（PJR-F8KT）。
- `exec run --register --resume --resume-from executor` で、プロダクトのリポジトリのファイルを直した対象を、executor が `cli:` などの接頭辞なしのパスで報告しても「変わっていない」と判断して止まる不具合を直しました（PJR-5T1G）。
- routine の同期を使い始める前に統合ブランチへ commit した routine の記録で、`register branch-merge` が add/add の衝突で止まり、`register branch-guard --range` が失敗する不具合を直しました。`branch-merge` は routine のブランチの範囲の衝突を routine のブランチの版で解いて取り込み、解いたファイルを出力します。`branch-guard --range` は、routine のブランチが初めて取り込まれるより前に入った commit の routine の範囲のファイルを違反にしません。境目は時刻ではなく履歴（取り込みの merge を含むか）で決めます。register・exec-events の範囲の衝突と、取り込みの後の直接の変更は従来どおり止めます。履歴は書き換えません（PJR-6W0G）。

## [0.15.1] - 2026-12-09

### 追加

- `exec` の worktree の準備で、主の作業ツリーで npm link などの symlink・junction になっている依存を、`npm ci` の後に link 先の公開されるファイル一式の写し（copy-on-write、使えなければ普通の複写）で引き継ぐようにしました。依存が足りなければ準備を止めます。`run.inherit_linked_dependencies`（既定 `true`）で切り替えられます（PJR-D209）。

### 変更

- exec のテンプレートと言語共通の schema を、`repos` で宣言した SpecDojo 本体のリポジトリの作業版ではなく、実行中の CLI のパッケージから読むようにしました（eject したものは従来どおり優先します）。plan の共通規約の写しには、同梱の資源を導入のしかたに依存しない `specdojo:<path>` で書きます（PJR-C9ST）。
- 規約の写しの `specdojo:<path>` を agent・reporter へ渡すとき、絶対パスへ直すのをやめました。作業ディレクトリの `node_modules/specdojo` に同じ中身のファイルがあればそのパス、無ければ本文を文面に載せます（PJR-D209）。
- runner が `execution/` の下へ書く実行記録（evidence・各ログ・`job-run.json`・`exec/events`・`exec/trials`・`watch` の記録など）に、その PC の絶対パスを書かないようにしました。task worktree は `<worktree>`、本体は `<repo>`、`repos` は `<repo:<name>>`、パッケージは `<specdojo>`、ホームは `~` に置き換え、読み戻す値は読むときに今の PC のパスへ解決します。既存の記録はそのまま読めます（PJR-J6YD）。
- `guarded-push --repo <name>` が、プロダクトリポジトリの `feature/<topic>`（`/` を含まない 1 段の名前）も送れるようになりました。`feature/<project-id>/<topic>` も引き続き送れます。project リポジトリの範囲は変わりません（PJR-H3WP）。
- 文書サイトから、使われなくなった `archive/` の旧文書へのリンクの解決を外しました（PJR-4FZY）。

### 不具合修正

- `exec run` が、plan に取り込まれた共通の規約の節や `[[id]]` の展開で入った `<repo>:<path>` を、変更が必要なプロダクトリポジトリと数えていた不具合を直しました。これらのリポジトリを変えないタスクが「no product changes in `<repo>` although the plan targets it」で waiting になっていました（PJR-A9S4）。
- 移行の入口（`migrate-records.js` ほか 3 つ）が、`node_modules/specdojo` が symlink（npm link・pnpm）のとき何も出力せず終了コード 0 で終わる不具合を直しました。入口の判定を実体のパスで比べます（PJR-30W3）。
- `specdojo git -- -C <リポジトリ> ...` が、`-C` の先の設定に project が無いとき（`projects` が空のプロダクトリポジトリ）に `Unknown project` で止まる不具合を直しました。コマンドを打った作業ツリーの設定で lock を取ります（PJR-4FZY）。
- 見張りが、整形で複数行になった `watch/events/` の event を 1 行ずつ読んで `invalid JSON` と警告する不具合を直しました。1 ファイルを 1 件として読みます（PJR-4FZY）。
- `@specdojo/docs-lint`: `changed` が commit の無いリポジトリで止まる不具合を直しました。index にあるファイルを追加として検査します（PJR-4FZY）。
- `specdojo index build`（`specdojo build` の index の段）が、設定の `projects` に無い project（`external_projects` など）の `controls/project-register` にも `generated/pjr-index.md` を求めて止まる不具合を直しました。設定の `projects` にある project の登録簿だけを検査します（PJR-AP0P）。

### 移行の注意

- `cli:docs/...`・`docs/...` で書いた既存の共通規約の写しは、そのまま読めます。新しく作る plan では、同じ規約でも写しの版（SHA-256）が変わります（PJR-C9ST）。

## [0.15.0] - 2026-12-08

### リポジトリの分割

- SpecDojo を 3 つのリポジトリに分けました。CLI・型の文書・`@specdojo/docs-lint`・`@specdojo/docs-site` は [specdojo/specdojo-cli](https://github.com/specdojo/specdojo-cli)、VS Code の拡張は [specdojo/specdojo-vscode](https://github.com/specdojo/specdojo-vscode)、SpecDojo 自身を SpecDojo で運用する project の記録は [specdojo/specdojo-specdojo](https://github.com/specdojo/specdojo-specdojo) にあります。新しいリポジトリは履歴を持たず、旧 [specdojo/specdojo](https://github.com/specdojo/specdojo) の `project/prj-0001/develop` の `16629f3c48` から作りました。0.14.0 までの履歴とタグは旧リポジトリに残ります（PJR-DK3Q・PJR-S3PZ）。
- 文書サイトを [docs.specdojo.org](https://docs.specdojo.org/) に移しました。開発中の版は `/next/` に出ます（PJR-S3PZ）。

### 追加

- `repos` で宣言したリポジトリの成果物（カタログのパスが `<repo>:<path>`）を、schedule・exec・grade が扱えるようにしました。exec plan と result の `targets` は `<repo>:<path>` になり、evidence と commit も同じリポジトリで扱います。`grade list`・`grade run` はその文書を評価し、結果をプロジェクトの `<execution_path>/grade/results/<repo>/` に保存します。`grade` の `--path` も `<repo>:<path>` を受け付けます（PJR-WAXV）。
- project の `repos` に SpecDojo 本体のリポジトリを宣言すると、公開前の型（rulebook・standard・recipe・sample・template）と plan の資源を npm 同梱版より優先して使うようにしました。`kata list`・`show`・`status`・`eject`・`install` に `--project <id>` を足しました（PJR-2H8W）。
- Job の最上位の `repo` で、宣言したリポジトリを調べる対象にできるようにしました。revision の入力はそのリポジトリで解決し、template で `{{repo}}`・`{{repo_root}}` を使えます。`job checkpoint show`・`job checkpoint seed`（`--carry-from` で旧リポジトリの checkpoint を引き継ぐ）と、`orchestrator integration-tests --repo <name>` を足しました（PJR-4GAB）。
- `guarded-push --repo <name>` で、宣言したプロダクトリポジトリの統合ブランチ・`feature/<id>/*`・`hotfix/*` を送れるようにしました（PJR-WW5X）。
- `catalog rewrite-repo-paths` を追加しました。リポジトリを分けるときに、カタログの `base_path`・`path`・`trash`・`evidence_refs[].path` を `--map <接頭辞>=<repo>` に従って `<repo>:<path>` へ書き換え、grade の結果を `grade/results/<repo>/` へ移して本文の `path` と `$schema` を直します。`--dry-run` で件数を確かめられ、2 回目は何もしません（PJR-8FC9・PJR-GH64）。
- `grade run` に `--worktree` / `--in-place` と `exec-defaults.yaml` の `run.grade_execution` を追加しました。worktree では結果を専用のブランチに commit し、run の最後に 1 件の commit で取り込みます。途中で止まっても済んだ文書の分を取り込み、同じ `--run-id` で残りから再開できます（PJR-SG6X）。
- `grade run` が `exec stop --grade <run-id>` と SIGINT・SIGTERM を受けて区切りで止まるようにしました。済んだ文書の分を取り込んでから終了コード 76 で終わります（PJR-GWQJ）。
- `specdojo notice list` / `notice apply` を追加しました。版に付けて配る移行のお知らせのうち、各 project に当てはまるものを `specdojo update` の後と `specdojo doctor` が示し、登録簿へ todo として起票できます（PJR-XDAY）。
- 版を上げたときの記録の移行を 1 つの入口 `dist/migrations/migrate-records.js` にまとめ、0.15.0 の移行のお知らせ `records-migration-0-15` を加えました（PJR-0E58）。
- CLI のコマンドとオプションに stable / experimental の区分を持たせ、`--help` に `[stable]` / `[experimental]` を表示するようにしました（PJR-NN3C）。
- schema の版を上げる規則の標準 `specdojo:schema-versioning-standard` と、`doc-index.json`・exec の event の schema を追加しました（PJR-AYQN・PJR-19VW・PJR-FDSH）。
- `@specdojo/docs-lint`: `changed`（変わった Markdown だけを検査）・`mermaid`・`d2` のサブコマンドを追加しました。mermaid の検査は `mermaid` パッケージの parse だけで行い、ブラウザも `@specdojo/docs-site` も使いません（PJR-T9ZS）。

### 変更

- 実行記録の置き場と名前をそろえました。exec の event は `exec/events/<タスク ID>/<UTC>-<乱数>.json`、Job の run は `runs/job/<job-id>/<UTC>-<hash>/`、朝の報告は `reports/<種類>/<種類>-<UTC>.md`、見張りの記録は `watch/events/<UTC>-<乱数>.json`、比較実験は `exec/trials/<項目 ID>/<UTC>-<乱数>/` です。run ID は register・schedule・Job でそろえました（PJR-G2CC・PJR-NKM7・PJR-HXZ9・PJR-4N8Z）。
- 文書サイトが `trash/` の文書をページ・サイドバー・検索に出さないようにしました。リポジトリ直下の `archive/` の決まりは、`trash/` に置き換えました（PJR-4N8Z）。
- `guarded-push` が送る統合ブランチを、`projects.<id>.integration_branch`（省略時は `project/<id>/develop`）から決めるようにしました（PJR-WW5X）。
- リリースの道具 `tools/release/publish.mjs` が、統合ブランチを `develop` か `project/<id>/develop` から自動で判定するようにしました（PJR-207X）。
- `grade list`・`grade run` で、カタログや型のディレクトリから探した対象が 0 件の場合、終了コード 1 で止まるようにしました。`schedule build` も、成果物が 1 件も出ない場合は止まります（PJR-WAXV）。
- `@specdojo/docs-site`: 上のメニューのプロジェクトの入口を、`external_projects` に宣言した project の概要へ向けるようにしました。既定の base を `/`、stable の URL を `https://docs.specdojo.org/` にしました（PJR-W008・PJR-S3PZ）。
- 文書のツリーにあったコードを `lib/` へ移し、`src/commands` をコマンドの登録だけにしました（PJR-QY7M・PJR-CVP6）。

### 不具合修正

- `catalog validate` と `catalog build`（`specdojo build` の段）が、`<repo>:<path>` のパスを `repos` の宣言で解決せず、実在する文書を「見つからない」と警告したり、宣言済みの repo をエラーにしたりする不具合を直しました。`deliverable generate` の書き出し先と plan を作るときの文書の有無の確かめも直しました（PJR-VNK4・PJR-V0M7）。
- `grade run` が、`grade list` の出す `../<repo>/...` の形のパスを worktree の中で解決できず、評価者もそのリポジトリの文書を読めない不具合を直しました。評価者の agent には、宣言したリポジトリを読み取り専用で渡します（PJR-3VG0）。
- `exec run` の runner が、plan に表示した `npm run <script> (in <repo>)` の形の検証を executor が報告したとき解釈できず、親の検証が通っていても止まる不具合を直しました（PJR-20P2）。
- `grade` の対象の解決が、作業ディレクトリの設定ではなく、渡した root の設定から project を引くようにしました（PJR-AV74）。

### 移行の注意

- 0.14.0 以前の記録は、`node node_modules/specdojo/dist/migrations/migrate-records.js --project <id> --dry-run` で移す先を確かめてから移します。0.15.0 の移行のお知らせ（`specdojo notice list`）に手順があります（PJR-0E58）。
- 文書サイトの URL が `https://specdojo.github.io/specdojo/` から `https://docs.specdojo.org/` に変わりました。

## [0.14.0] - 2026-12-05

### 追加

- npm 配布物に、旧実行記録を移す独立スクリプト `dist/migrations/migrate-run-records.js` を追加しました。`--project` と `--dry-run` で対象を確認し、`execution/exec/plans`・`results`・`evidence` を短い `execution/runs/` の配置へ `git mv` で移せます。plan または result が欠けた組は `moves`・`updates` から外して旧配置に残し、残したファイル一覧と理由を `missing` に出します。`--dry-run` と本実行で同じ組を示します。使い方は [[specdojo:plan-result-lifecycle-guide|plan・result ライフサイクルガイド]] を参照してください（PJR-WG00・PJR-V303）。

### 不具合修正

- `exec validate`（通常・`--records-only`・`--commit`）と pre-push の検査が、段が `blocked` か `failed` で止まり、`running` の段がない未統合の run（plan・result・pipeline-state があり evidence がない記録）を、記録の欠けとして止めないようにしました。成功した run の evidence の欠けや、読めない pipeline-state は引き続き報告します（PJR-FWBW）。
- `@specdojo/docs-lint` が、リポジトリ外の同期用 worktree でも主の作業ツリーの `node_modules` から markdownlint・remark を探し、登録簿の commit を検査できるようにしました（PJR-3ZT2）。
- 本体の pre-commit の Prettier・Mermaid・D2 の検査が、リポジトリ外の同期用 worktree でも主の作業ツリーの依存を見つけて動くようにしました。`lefthook.yml` の `format`・`markdown` は `tools/hook-tool.mjs` から起動します（PJR-4J1Y）。
- Antigravity（agy）の配布スニペット・`init` の既定名簿・オーケストレーター起動スクリプトの model を、廃止された `gemini-3.8-flash-*`・`gemini-4-argon-medium`・`gpt-oss-120b-medium` から、Gemini 4（`gemini-4-neon-*`・`gemini-4-carbon-*`・`gemini-4-hydrogen-*`）と `gemini-pro-orchestrator` 系へ更新しました（PJR-CX0J）。
- `agent launch --provider antigravity` が、Dev Container など agy のターミナルの sandbox が動かない環境（`/proc` の下が覆われている、user namespace が使えない）を起動前に判定し、`--sandbox` を外して起動するようにしました。外したことと理由を標準エラーへ出します。外さずに止めるには `SPECDOJO_AGY_SANDBOX_FALLBACK=fail` を設定してください（PJR-NE6A）。
- `exec run --register` が親の検証などで止まった後、統合先の index に整形前の実行記録が残り、次の run や `register branch-merge` が「Register merge requires no staged changes」で止まる不具合を直しました。実行記録だけのずれを片付け、ほかの staged の変更があれば対象と解除のコマンドを示して止まります（PJR-QKZT）。
- `exec run` のツール権限拒否の検出が、executor の出力に引用された grep 結果やコード・文書の説明行を実際の拒否と誤認し、run を `waiting` にする不具合を直しました。JSON / JSONL はエラー項目と `permission_denials` を判定し、平文はコードや引用などを除いて拒否を検出します（PJR-B9FC）。
- 夜間の統合テスト報告で、失敗メッセージやテスト名にバックスラッシュとパイプが並ぶと表の列が崩れる不具合を直しました（PJR-FY4Q）。
- `register build`・`register add`・`register update` の `derived_from` の確認で、`external_projects` の project（alias または `project_id`）の項目を、相手のリポジトリの統合ブランチと、`sync` が有効なら登録簿の専用ブランチから確かめるようにしました。相手のリポジトリがないなどで確かめられないときは、止めずに警告を出します。確かめられて項目がないときは引き続き誤りにします（PJR-B0R8）。

### 依存関係

- `@specdojo/docs-site` の dompurify を 3.5.1 に更新し、high の脆弱性を修正しました。ルートと `packages/docs-lint`・`packages/docs-site`・`packages/vscode-specdojo` の lockfile の minimatch を 11.0.10 に更新し、`@types/node`・`eslint-config-prettier` も更新しました（登録簿項目なし、`18ffd8ccf9`）。

### 移行の注意

- 0.10.0 の「移行用の 4 コマンドに代わるコマンドはなく、旧記録は `git mv` で移す」への補足として、npm 導入先で `node node_modules/specdojo/dist/migrations/migrate-run-records.js --dry-run` を使えるようになりました。対象 project の実行を止め、残る exec worktree を片付けてから、ガイドに従って移してください。`exec migrate-records` は復活させていません（PJR-WG00）。
- 既存の `orch:flash`・`orch:argon` は自動で上書き・削除されません。`config scaffold --provider antigravity` を再実行し、新しい `orch:agy`・`orch:agy-neon` へ手動で移行してください（PJR-CX0J）。

## [0.13.0] - 2026-12-05

### 追加

- `trace stale` と `trace confirm` を足しました。成果物カタログの `evidence_refs` に任意の `symbol` を書いて根拠を関数・クラスの単位に絞れ、grade の `pass` または `trace confirm`（理由を残す人の確認）で根拠のハッシュを grade の結果に記録します。`trace stale` は記録と今の実装を比べ、根拠が変わった文書と、その後に根拠を変えた commit を一覧にします。TypeScript・JavaScript は構文木で比べるため、整形だけの変更では一覧に出ません。宣言したリポジトリ（`<repo>:<path>`）の根拠にも使えます（PJR-QTTK）。
- `trace touched` を足しました。commit の hook（`--staged`）と CI（`--base <rev>`、`--format github` で GitHub Actions の注記）から呼び、変更が `status: ready` の文書の根拠（`evidence_refs` のファイルと `symbol`）に触れるとき、どの文書の根拠かを警告します。整形だけの変更では警告せず、commit や CI は止めません。`trace stale --report` で根拠が変わった文書の一覧を朝報告に書け、dashboard の「Grade」の章にも件数と一覧を出します（PJR-3D3D）。
- linked worktree ごとに手元の設定（`.specdojo/specdojo.local.config.json`）を置けるようにしました。環境変数 `SPECDOJO_LOCAL_CONFIG` を最優先とし、無ければ主の作業ツリーのファイルの上にその worktree のファイルを重ねて、差し替えたキーだけを上書きします（端末全体で共有する `sync_worktree_root` は主の作業ツリーのファイルだけ）。runner のタスク用 worktree には起動元の有効な設定を環境変数で渡し、タスク内のファイルを読みません。`config show` は読んだファイルと各キーの出どころを示します（PJR-QX7H）。
- 成果物カタログの `evidence_refs[].path`・`base_path`・`path` で、`targets`・`paths` と同じ `<repo>:<path>` を使えるようにしました。`catalog validate` は宣言したリポジトリの中で存在と re-export を確かめ、宣言していないリポジトリ・リポジトリの外へ出るパス・手元に無いリポジトリを誤りにします（PJR-KGZY）。
- `index lookup` と exec の doc id の `targets` が、`repos` で宣言したリポジトリの `docs/` の doc id を `<repo>:<path>` に解決するようにしました。`<repo>:<id>` でリポジトリを選べ、修飾しない id が 2 つ以上のリポジトリにある場合は曖昧として誤りにします（PJR-KGZY）。
- `specdojo git`・`register branch-guard`・`exec validate` に `--all-projects` を足しました。設定にある外部でない project を設定の順にすべて検査します。`--project` とは同時に指定できません（PJR-BPYT）。
- `config scaffold --viewpoints` で、レビュー観点のプロジェクトの差分を生成できるようにしました。`--dry-run` に対応します（PJR-C67R）。
- Antigravity（agy）の provider を戻しました。セッションごとの許可、agent・orchestrator の起動、`init`・`config scaffold`・Dev Container と配布の雛形を復元し、名簿の antigravity の member を受け付けます。利用者自身のログインで、改変していない公式の CLI を使います。user-level の設定の生成（`--global`）は戻していません（PJR-X0TD）。
- Markdown の lint（`lint:md`・pre-commit・result の書く前の検査）に MD062（`no-trailing-attribute-braces`）を足し、文書サイトが markdown-it-attrs の属性と読んでビルドを壊す行末の `{...}` を、コードの書式の外で見つけて止めるようにしました（PJR-ZPT3）。

### 利用者から見て動きが変わる点

- タスク選択の `fifo` を、Ready になった順に変えました。同じ時刻のものは計画の順で選び、ID の比較はロケールによらない文字コードの順にそろえました（PJR-JSSA）。
- edit result の第4章の見出しを「進め方と実践の型の適用」から「進め方と型の適用」に変えました。plan の見出し「新しく作る実践の型」も「新しく作る型」に変えました（PJR-1SN2）。
- 文書サイトは、修飾しない同じ doc id が 2 つ以上の取り込んだリポジトリにある場合、先に出た文書へ解決せず、曖昧として警告し、`<name>:<id>` だけで引くようにしました（PJR-KGZY）。
- `config scaffold`・`exec scaffold` の非対応の `--global` を、ヘルプと案内から外しました。指定すると書き込みの前に失敗し、user-level の設定の生成は非対応であることと、リポジトリの設定を作る `config scaffold --provider <name>` を案内します（PJR-1J3X）。

### セキュリティ

- agy（Antigravity）の edit で、`sed -i`・`sort -o` などの書き換えと、branch・tag・stash など Git metadata を書き換える git のサブコマンドを deny するようにしました。前方一致で止めきれない書き方は、保護された設定と Git の状態の runner の検査で引き続き止めます（PJR-917V）。

### 型と文書

- 文書・用語集・CLI の書き出しの語「実践の型」「遂行の技」「実践の進め方」を「型」「技」「流（進め方）」にそろえました。exec plan が rulebook・recipe・sample・template を基準にすることは「型の適用」と呼びます（PJR-1SN2）。
- 型・型の適用・技・流の語の定義を全体概要ガイドにまとめました。ガイドを「型の活用ガイド」「流（進め方）ガイド」「技の全体ガイド」に改題し、型の構成・使い分け・進め方・CLI の案内の担当を整理しました。ガイドの ID は変わりません（PJR-V6SP）。
- `git-branching-standard` と `branch-workflow-guide` に、同じリポジトリで複数の project を並べるときの project ごとの常設の作業ツリーの置き場・作り方・`external_projects` の設定と、`../worktrees/` を一時の worktree 専用とする理由を書きました（PJR-5BPK）。その端末で主に扱う project を本体の作業ツリーに置き、置き場が既定と違う worktree ではその worktree の手元の設定で `external_projects` の `path` を差し替える形に改めました（PJR-QX7H）。
- 登録簿運用ガイドに、夜間の仕組み（routine・Job・`orchestrator night`）の層と役割、手で流すときと定期の実行の使い分けを足しました（PJR-C19H）。
- 入門ガイドの日本語版・英語版に、OS ごとの前提と agent の CLI の導入・ログインの手順を集め、README と入門ガイドの Node.js の最低の版を 22.17 以上にそろえました（PJR-G6Y7）。

### 非推奨

- CLI の互換の指定（`exec run --agent-config`、`register wait --conclusion`、`build --scope`、`grade run --stage-1-executor`、`init --devcontainer-preset none` / `-`、`*-authoring` の手本を 2 個目以降の `--target` に並べる入力）を非推奨にし、標準エラーに正規の指定への置き換えの例を出すようにしました。この版では引き続き受け付けます。外す版は未定です（PJR-41MS）。
- `exec scaffold` を非推奨にしました。provider を指定したときは `config scaffold --provider <name>`、省略したときは `config scaffold --viewpoints` への移行を警告します。これまでの動きは保ちます（PJR-C67R）。
- `exec run --archive-on-success` と、`exec archive` の保存の操作（`--delete` なし）を非推奨にし、働きが無いことと、実行記録が通常の run のディレクトリに残ることを警告するようにしました。`exec archive --delete` の動きは変わりません（PJR-8R22）。
- `specdojo index kata-column` の `--check` なしの実行を非推奨にし、標準エラーへ警告を出すようにしました。「型」の列は `specdojo build --only index` で更新します。`--check` は鮮度の検査として残します（PJR-53TK）。
- `kata list`・`kata show`・`kata status` の働きの無い `--dry-run` を非推奨にし、ヘルプから隠しました。指定すると警告を出します。次の互換性を変えられる版で外す予定のため、呼び出しから外してください（PJR-1J3X）。
- 古い見出し「進め方と実践の型の適用」「新しく作る実践の型」は引き続き読みますが、非推奨です。外す版は未定です（PJR-1SN2）。

### 不具合修正

- `exec run` で、edit の executor が何も変えず、最後のメッセージも空のまま終了コード 0 で終わった実行を成功とせず、項目を waiting にして理由（agy の「no output produced」など既知の stderr を含む）を `block_reason` に記録するようにしました。executor と reporter の stderr は、終了コードによらず実行の記録に残します（PJR-B0TV）。
- 登録簿の専用ブランチを有効にした project で、waiting の項目を再開すると、runner が worktree に残した個票と実行の記録（`pipeline-state.json`・result・evidence）が統合先とぶつかって止まる不具合を直しました。`--resume` は worktree を統合先と同期する前に登録簿の専用ブランチを取り込み、解けない衝突では衝突したファイルを示して止まります（PJR-XQHG）。
- `grade run --commit` が、完了時に消した対象の文書の追跡済みの pipeline の JSON を、結果と criteria と同じ commit に含めるようにしました。削除が作業ツリーに残りません（PJR-T8EP）。
- 外部の project への `register add --batch` が `pjr-undefined-template` で落ちる不具合を直し、全項目を一括で起票できるようにしました（PJR-SS31）。
- `exec run --auto --strategy` の不正な値を、scheduler と同じ誤りで拒むようにし、名簿の schema から未実装の `dependency-first`・`manual` を外しました（PJR-JSSA）。
- routine の実行履歴の schema（`routine-run.schema.yaml`）に、実装が書き出す任意の項目 `skip_reason`（`busy`・`precondition`）と `retry_pending` を足しました（PJR-B3BV）。
- agy のセッションの Windows の許可のパスを公式の照合の規則（ドライブ文字を除き、区切りを `/` にそろえる）に合わせ、ドライブ直下の作業の場所を正しく渡すようにしました（PJR-GEZE）。
- agy の edit の headless の実行で、許可に無いコマンドで作業全体が打ち切られないよう、コマンドを `command(*)` で広く許し、危ない操作を deny で止める形にしました（既存のプロファイルにも起動時に適用します）。`config scaffold` のヘルプの provider の一覧に antigravity を足しました（PJR-X0TD）。
- 本体の checkout の hook・実行記録の CI の検査・routine・grade が prj-0001 の決め打ちに頼らないようにし、別の project を主にして prj-0001 を外部に置く構成で動くようにしました（PJR-BPYT）。
- `@specdojo/docs-lint` を 0.6.0 に、`@specdojo/docs-site` を 0.9.0 にしました。docs-lint は MD062 の規則を含み、docs-site は worktree ごとの手元の設定の読み込み、曖昧な doc id の扱い、ガイドの改題に合わせたサイドバーの見出しを含みます。

### 依存関係

- `@specdojo/docs-site` の markdown-it を 15.0.3 へ更新しました。D2 の図の抽出の結果は変わりません（PJR-R8Q3）。

## [0.12.0] - 2026-12-03

### 追加

- Windows の Git Bash（Git for Windows）で使えるようにしました。`init` と `config init` は、改行を LF にそろえる `.gitattributes` を置きます（PJR-4RG8）。
- `register add` と `register update` に `--batch <file>` を足しました。複数の項目を 1 回の記帳と 1 件の commit で起票・更新でき、1 件でも検査に落ちた場合は何も書きません（PJR-TTVM）。
- 状態遷移のコマンド（`close`・`reject`・`defer`・`reopen`・`start`・`wait`・`review`）の `--id` に、複数の ID を渡せるようにしました。`--commit` では全項目を 1 回の commit と push にまとめ、1 件でも失敗すればどれも書きません（PJR-8AT2）。
- `register branch-refresh` を足しました。リモートの統合ブランチを登録簿の専用ブランチ（`sync` の register・exec-events、互換の `register_sync`）へ `--no-ff` で取り込んで push し、develop で変えた workflow や設定を専用ブランチへ届けます（PJR-QJ33）。
- `.specdojo/specdojo.local.config.json` の `sync_worktree_root` で、登録簿・exec-events の専用ブランチの専用 worktree を、コンテナの中など速い場所へ置けるようにしました。ロックは Git 共通ディレクトリに残ります（PJR-P05C）。
- `guarded-push --expect <sha>` で、承認した先端を指定できるようにしました。dry-run の `Tip:` の SHA と実行時の先端が違う場合は、差分の件数を示して送らずに止まります（PJR-PME9）。
- `grade run --commit` を足しました。書いた結果と criteria を、登録簿や統合と同じ lifecycle の枠の中で、文書ごとに commit します（PJR-2QBJ）。
- `specdojo test-docs generate` を足しました。JUnit XML・Playwright の JSON レポーターとテストコードの tag（`@req:<要求文書ID>:<項目ID>`・`@p0`〜`@p2`）から、テストの対象別の文書（`<level>-<term>`）とトレースの表（`trc-requirements-to-tests`）を生成し、存在しない ID とテストの無い要求を終了コード 1 で知らせます。`--check` で、生成の結果より古い文書を見つけます（PJR-32BZ）。
- `specdojo trace specs` を足しました。仕様の文書の `relations.satisfies` と本文の `@req:<要求文書ID>:<項目ID>` から、要求から仕様へのトレース（`trc-requirements-to-specs`）を生成し、存在しない要求を指す仕様と、仕様の無い要求を終了コード 1 で知らせます（PJR-9937）。
- `specdojo index history <doc-id>` を足しました。文書の変更の履歴を、名前の変更をたどり、登録簿の記帳の commit を除いて出します（PJR-RCZK）。
- `specdojo index kata-column [--check]` を足し、成果物リファレンスの表に、rulebook の frontmatter から生成する「型」の列（ru・sa・te・re）を足しました。`index build` でも更新します（PJR-PCBA）。
- `specdojo exec shorten-run-dirs` を足しました。項目 ID を繰り返す既存の run のディレクトリを新しい名前へ移し、記録の中のパスを書き換えます。`--dry-run` で、移す件数と最長のパスの長さを示します（PJR-ZXC8）。
- exec の記録・イベントの相対パスが 160 文字を超えないかを検査し、Windows の浅い配置と長いパスの設定を案内するようにしました（PJR-BMYX）。
- `init --lefthook` と `config scaffold --lefthook` が生成する `lefthook.yml` に、検査を足しました。pre-commit には、実行記録の認証情報の検査（`evidence-secret-scan`）と、登録簿の専用ブランチの外で個票・イベントを直接変える commit を止める検査（`register-branch-guard`）を足しました。pre-push には、実行記録の配置と専用ブランチへの push を調べる検査（`tools/specdojo-pre-push.mjs`）を足しました。main への push を拒む検査は、`--protect-main` を付けたときだけ入ります（PJR-M3G0）。
- `config scaffold --github-actions`（`init --github-actions`）で、実行記録の認証情報と配置を検査する GitHub Actions の workflow（`.github/workflows/specdojo-checks.yml`）を生成できるようにしました（PJR-M3G0）。
- オーケストレーターの skill を 4 つ足し、`init` と `config scaffold` で `.agents/skills/` と `.claude/skills/` へ配るようにしました。導入の直後に設定を整える `specdojo-onboarding`（PJR-VTQ2）、完了条件の書き方の `specdojo-criteria-writing`（PJR-V83Z）、run が止まったときの対処の `specdojo-exec-recover` と、close の前の確かめ方の `specdojo-close-check`（PJR-HCYB）です。オーケストレーターの本文の該当する節は、skill を呼ぶ一文と守る要点だけになりました。

### 利用者から見て動きが変わる点

- `exec run --register` と、schedule のタスクの worktree での実行は、統合の直前に exec ブランチの途中の commit を 1 件に畳みます。成功した 1 回の実行で統合先に入る commit は、畳んだ 1 件と merge commit の 2 件になります。`exec(register <ID>): start` などの commit は `git log` に出なくなり、畳んだ commit の本文の `Folded-Exec-Commits:` の行に subject が残ります（PJR-SX7G）。
- 実行記録の run のディレクトリ名から、繰り返していた項目 ID を除き、`runs/<出どころ>/<項目 ID>/<UTC>-<rand>/` にしました。Windows の既定のパスの長さの上限（260 文字）でも clone できます。run ID と plan の文書 ID は変わりません（PJR-ZXC8）。
- 長い schedule の新しいタスク ID を、track 名と 4 桁の乱数に短くしました。作り直すときは ID を引き継ぎ、廃止した ID は使い回しません（PJR-BMYX）。
- 登録簿の専用ブランチの専用 worktree の既定の置き場を、Git 共通ディレクトリの下から `<worktree_base>/.sync/` の下へ移しました。`sync_worktree_root` を設定している場合は変わりません。`.sync` という名前になる task ID は、exec の worktree に使えなくなりました（PJR-37YQ）。
- `init --devcontainer` と `devcontainer scaffold` が生成する Dev Container は、exec の worktree の置き場（`worktree_base`）とリポジトリの `node_modules` を named volume に置き、`post-create.sh` で持ち主をそろえてから、空の volume に `npm ci` を流すようにしました（PJR-37YQ）。
- `specdojo update` が、`init` と `config scaffold` で配った `lefthook.yml`・`.github/workflows/specdojo-checks.yml`・`.devcontainer/` 配下のファイルも新しい版と比べ、手で直していないものと手で直したものを分けて示し、書き換えるかを尋ねるようにしました（PJR-268C）。
- `schedule strategy generate` は、npm package から解決された配布物の kata（eject していないもの）に grade の記録が無くても、使えるものとみなし、そのことを `WARN:` で示すようにしました。導入直後のリポジトリで「grade がない Kata」で止まらなくなります。eject した kata と project が書いた kata は、これまでどおり grade を求めます（PJR-QQYH）。
- 今の `sch-*.yaml` に無いタスクの古いイベントの warning を、件数・タスクの数・例を示す 1 行にまとめました。1 件ずつの一覧は `specdojo exec validate --list-historical-events` で出します（PJR-93XP）。
- `grade` の plan が、guide・philosophy・standard・reference を評価するとき、文書の種類に合う書き方の標準（`<type>-authoring-standard.md`）を参考資料に加え、物差しとして使うよう executor に指示するようにしました（PJR-100S）。
- grade の `content_hash` と翻訳の正本のハッシュは、改行を LF にそろえてから求めます。LF の文書の値は変わりません（PJR-4RG8）。翻訳の鮮度は正本の SHA-256 で判定し、旧い形式は確認が要る翻訳として示します（PJR-K3N0）。
- 個票の英語の見出し（`Inputs`・`Completion criteria`・`Work items`・`Results`・`Related documents`）と、作業内容の表の列（`State`・`Notes`）を、日本語の見出しと同じく扱います。maintenance 系の approach の commit の許可範囲に、`docs/en/specdojo` の型の置き場を加えました（PJR-GS5W）。
- `grade` の `--kata` の説明を、kata の名前と完全に一致するものだけを選ぶ指定だと分かる書き方に直しました（PJR-VW4E）。
- 文書サイトを読みやすくしました。右の目次を本文の上の「On this page」のドロップダウンにまとめ、本文の最大の幅を 1080px に広げました。表の見出しのセルを折り返さず、中身のセルに最小の幅を付けました。日本語のページでは端末の日本語フォントを明示し、行間・字間と見出しの約物の詰めを整えました（PJR-EKEJ）。

### 性能

- 登録簿の専用ブランチへの `register ... --commit` が、run の統合が書く exec-events のブランチの記帳と、主の作業ツリーの `register lifecycle` の枠を待たなくなりました。同期のロックを専用ブランチごとに分け、派生ビューの作り直しを commit の前の 1 回にまとめました（PJR-8AT2）。
- 登録簿の専用ブランチ（`project/*/sync/*`）の commit では、`index-build`・`register-build`・`catalog-validate` の hook を飛ばし、記帳 1 件の時間を減らしました（PJR-25TB）。
- 親の検証の `test-integration` で、関係するテストを選ぶとき、`import type` / `export type` の文を依存として数えないようにしました（PJR-N4R1）。
- `specdojo build --skip-fresh`（`docs:dev` の前段）が、`external_projects` を設定したリポジトリで毎回すべての段を作り直していたのを直しました（PJR-XDTA）。

### 型と文書

- CDFD の 3 つの型（全体概要・プロセスグループ別・ユースケース別）の、D2 での色と線をそろえました。プロセスはプロセスグループごとの色、情報の線は出たグループの色、データストアから読む線は細い灰色、物の流れは茶色の太線、見直しは点線です。決まりの正本は `cdfd-d2-rulebook` の「色と線の決まり」に置きました（PJR-HFR7）。
- CDFD のプロセスグループ別の図を、ユースケース別と同じ形のシーケンス図に変えました。縦の線はプロセス（見出しに担当）・外部主体・委譲先のグループ・データストアで、起点のイベントは ⚡ 付きの点線です（PJR-HFR7）。
- CDFD の Mermaid の記法ルールは、受け渡しの意味を D2 とそろえ、色と線の外観は各記法ルールに従うことを明記しました。シーケンス図には色を付けません（PJR-HFR7）。
- CDFD の D2 記法ルールに、図の種類ごとの描き方を足しました。template と recipe も rulebook の描き方にそろえ、rulebook と全体概要の sample を grade の指摘で手直ししました（PJR-756E・PJR-FBMR・PJR-J1KD）。
- テストの段（utc・itc・etc・stc・atc）の対象別カタログと `trc-requirements-to-tests` の型を、テストコードとテストのレポートから生成するビューに改めました。手で書くのは自動化しないテストのケースだけです。「トレース」の表と `trace_key` はやめました（PJR-0GMT・PJR-JE7C）。
- `trc-requirements-to-specs` の rulebook と sample を、`specdojo trace specs` で生成するビューの形に改めました。項目の単位の対応は、仕様の本文に `@req:<要求文書ID>:<項目ID>` で書きます（PJR-9937）。
- 入門ガイドの「epic から schedule へ展開する」節を、epic の起票からカタログ・strategy の子 todo、`schedule build`、`exec run --auto --track` までの手順に書き直しました（PJR-G434）。英語版の入門ガイドを日本語版から訳し直し、Windows と Git Bash の準備を足しました（PJR-ABQ3）。英語版の `civic-tech-starter-guide` と `pjr-rulebook` も日本語版に合わせました（PJR-V1YB）。
- exec 系と文書・ブランチ・登録簿のガイドで重複していた説明の正本を決め、ほかのガイドは参照に置き換えました（PJR-3BZV）。`branch-workflow-guide` に専用ブランチへの同期と `guarded-push` の運用を（PJR-R85P）、`project-move-guide` に `project move --check` と専用ブランチの運用を反映しました（PJR-5T8B）。

### 非推奨

- 単冊の形の `opd-sample` を非推奨にし、`docs/ja/specdojo/samples/` から外しました。運用方針・設計の sample は、分冊の `opd-index-sample` などを参照してください（PJR-F2HR）。

### 不具合修正

- Windows で、`npm.cmd`・`specdojo.cmd`・`markdownlint.cmd` などの起動が `EINVAL` で失敗していたのを、`cmd.exe` を介して起動するよう直しました。job の段の引用符が崩れていたのも直しました（PJR-4RG8）。
- Windows で、`specdojo-docs-lint` の検査と `markdownlint`・`remark` が起動しない不具合、`register add` の `--target-path` が区切りの `\` を受け付けない不具合、設定のパスが `\` 区切りで返る不具合、plan の共通規約の参照が `\` 区切りや別のドライブで検証に落ちる不具合を直しました（PJR-03EC）。
- Windows で、成果物カタログのファイル名を読み違えて plan の成果物の情報が `_MISSING_` になる不具合、`catalog plan scaffold` が止まる不具合、lock の heartbeat が一時ディレクトリや worktree の削除を妨げる不具合を直しました（PJR-03EC）。
- agent の利用上限の通知にある `resets 2:20am (Asia/Tokyo)` のような IANA のタイムゾーン名を読み、host のタイムゾーンによらず解除の時刻を求めるようにしました（PJR-03EC）。
- register と schedule の worktree の統合で、同時に流れている grade や、利用者が stage した変更・stage していない変更を commit に混ぜず、残すようにしました（PJR-2QBJ）。
- register の worktree での実行が、親の検証や統合で waiting になったとき、保存済みの evidence も wait の commit に含めるようにしました。ほかの変更の push が、実行記録の欠けを見つける検査で止まっていました（PJR-14CE）。
- `exec run --register --force-restart` で、統合に失敗した run を作り直すとき、不完全な旧い実行記録を専用の commit で外し、捨てる evidence とログを先に知らせるようにしました。旧い run の evidence の欠けが、`exec validate --records-only` と push を妨げていました（PJR-3PXM）。
- 明示の ID の無い既存の schedule を作り直しても、旧いタスク ID を保ち、完了の状態と実行記録の対応が切れないようにしました（PJR-BMYX）。
- 登録簿の専用ブランチを有効にした project で、専用 worktree がリポジトリの外にあると、schedule のタスクの準備が `Path is outside repository root` で止まり、claim が取り消される不具合を直しました（PJR-3Z3D）。
- `exec run` の変更範囲の推定が、バッククォートの中のブランチ名・タグ名と `it.fails` のようなコードの語をパスとして予約しなくなり、関係のない項目が順番待ちにならなくなりました（PJR-XCXW）。
- `grade` の結果と done_criteria の YAML を、書き出しの直後に commit の hook と同じ prettier の設定で整えるようにしました。値に `"` を含む finding があると、schedule の review の統合が範囲外の変更で止まっていました（PJR-E338）。
- `grade list` の `--kata` が絞り込みに効かず全件が選ばれる不具合を直し、`--kind` を足しました。`grade run --kata` も `--changed-only` などの絞り込みに従います（PJR-6AAE）。
- 利用者のリポジトリで、rulebook が宣言しない npm package の sample について、`catalog validate`・`exec run`・`exec refresh` のたびに `WARN:` を出していたのを止めました（PJR-790V）。
- plan の共通規約で、project・product・型の文書 ID を区別し、IFX 一覧を生成するときに参照先へ誤った namespace を補わないようにしました（PJR-MGCB）。
- `specdojo git` の書き込みが、`-C` で設定を持たないプロダクトリポジトリを指すと `No config found` で止まる不具合を直しました。指した先に設定が無いときは、コマンドを打った作業ツリーの設定とロックを使います（PJR-9E1F）。
- `repos` の置き場が無いとき、設定の読み込みを警告にとどめ、CI の `exec validate --records-only` など、そのリポジトリを使わない操作を実行できるようにしました（PJR-9M35）。
- `exec run --resume-note` の指示に含まれる山括弧のプレースホルダを、plan へ書く前にインラインコードで囲み、親の検証が落ちないようにしました（PJR-VRWK）。
- `docs:dev` の実行中に、run のロックなどの一時ファイルが写す前に消えると、開発サーバが `ENOENT` で落ちる不具合を直しました（PJR-FKAA）。
- `@specdojo/docs-lint` を 0.5.2 に、`@specdojo/docs-site` を 0.8.0 にしました。docs-lint は Windows での起動を直し、docs-site は上の読みやすさの変更と `docs:dev` の不具合修正を含みます。

### 移行の注意

- 以前の版で生成した `lefthook.yml` と `tools/` は上書きされません。新しい検査を使うには、`npx specdojo config scaffold --lefthook --force` で作り直すか、`specdojo update` の案内に従ってください（PJR-M3G0・PJR-268C）。
- 既に `.git` の下にある登録簿の専用 worktree は、そのまま使い続けます。新しい置き場へ移すには、`specdojo register branch-push --project <project-id> --dry-run` で未公開の記帳が無いことを確かめてから、古い worktree を `git worktree remove` で外します。以前の雛形で作った Dev Container は volume を持たないため、`devcontainer scaffold --force` で作り直すか、`mounts` と `post-create.sh` を手で合わせてください。作り直す前に、ホストの `worktree_base` の下にある未統合の worktree を統合・撤去してください（PJR-37YQ）。
- 旧い名前の run のディレクトリはそのまま読めるので、移さなくても実行・再開・検査は動きます。Windows で clone する場合やパスの長さの上限に近い場合は、run が走っていないときに `specdojo exec shorten-run-dirs --project <project-id> --dry-run` で確かめてから移し、execution 配下を commit してください（PJR-ZXC8）。

## [0.11.0] - 2026-11-29

### 追加

- `register update` の `--section` と `--section-file` を繰り返し指定できるようにし、複数の章を 1 回の記帳と 1 回の commit で差し替えられるようにしました。数が合わない場合や同じ章を重ねた場合は、記帳の前に止まります（PJR-XRR7）。
- 設定の `kata_locale`（`ja` / `en`）で kata の言語を選べるようにしました。選んだ言語の版が無い kata は日本語版を使い、`kata list` の `LOCALE` 列に `ja (fallback)` と出します。`init` は project 名の後に言語を聞き、非対話では `--kata-locale` で指定できます（PJR-3R7V）。
- `specdojo index stale-translations` を足しました。`translated_from.commit` より後に正本が変わった翻訳を一覧にします。`--strict` を付けると、見つかったときに終了コード 1 で終わります（PJR-4N4K）。

### 利用者から見て動きが変わる点

- `kata list` の最後に `LOCALE` 列を足しました。既存の列の位置は変わりません（PJR-3R7V）。
- README を英語の `README.md` と日本語の `README.ja.md` に分け、頭に言語を切り替えるリンクを置きました。npm のパッケージには両方を入れます。README と `package.json` の紹介文は、Continuous Specification Engineering（CSpE）の位置付けに合わせました（PJR-3D50・PJR-3FPD）。

### 性能

- `register` の `--commit` で、専用ブランチの worktree の全体を調べる git status を、1 件あたり 5 回から 2 回に減らしました。commit の対象の確かめは、対象のファイルだけを調べます（PJR-00EK）。
- 利用者に配る pre-commit の入口（`specdojo-pre-commit.mjs`）が、登録簿の専用ブランチへの commit では `register-build` と `catalog-validate` を飛ばすようにしました。CLI が commit の前に同じ検査を済ませているためです（PJR-M1SQ）。

### 型と文書

- 「SpecDojo の考え方」に、理解の負債を解く中心の課題とする章と、SpecDojo が実践する分野 Continuous Specification Engineering（CSpE）の章（定義の文・近い概念との関係・略称の扱い）を足しました。CSpE の愛称を「Spec道（仕様道）」としました（PJR-6V26）。
- 全体概要ガイドの「SpecDojo Unitと二種類の文書」と「プロジェクトの基本的な流れ」を、今の仕組みに合わせました（PJR-R6XC）。
- CDFD の D2 と Mermaid の記法ルールに、図の種類ごとの描き方を足しました。全体概要は業務のまとまりで囲み、プロセスグループ別は担当のレーンと受け渡しの手順番号で描きます。凡例は全体概要の共通の凡例にまとめました。3 つの sample もこの描き方に直しました（PJR-756E・PJR-TE6P）。
- CDFD のユースケース別の図（シーケンス図）の記法を、新しい rulebook の `cdfd-d2-sequence-rulebook` と `cdfd-mermaid-sequence-rulebook` に分けました。`cdfd-d2-rulebook` と `cdfd-mermaid-rulebook` は、ID を変えずに全体概要とプロセスグループ別の記法の冊にしました（PJR-HHSD）。
- ガイドの古い記述を直しました。コマンドの書き方・状態・設定値・実行記録の置き場の誤り、kata の言語の設定、登録簿の同期と `guarded-push`、`project move --check`、routine の grade と cron の説明を、今の実装に合わせました。重複していた説明の正本を決め、文書へのリンクを wikilink にそろえました（PJR-VYS5・PJR-XFCT・PJR-31BQ・PJR-FQSZ・PJR-R85P・PJR-5T8B・PJR-A2N6・PJR-A9PW・PJR-SFZ7・PJR-4D62・PJR-3BZV・PJR-QQA0）。
- v0.3.0 の移行ガイドを非推奨にしました。移行の注意の正本は CHANGELOG の「移行の注意」です（PJR-VKRJ）。
- シビックテック入門ガイドに、用語の説明とリンクを足しました（PJR-AQJE）。

### 不具合修正

- `sync` の専用 worktree などの linked worktree で、`repos[].path` を主の作業ツリーから解決するようにしました。これまでは専用 worktree から解決したため、`repos` を宣言した project で、登録簿の記帳が設定の読み込みで止まっていました。記帳が何も残っていないときに、残っていると案内しないようにもしました（PJR-WVWZ）。
- 利用者に配る pre-commit の入口が、作業ツリーに `node_modules` が無いときは、主の作業ツリーの `node_modules` から道具を探すようにしました。登録簿の専用 worktree で `npm ci` を流さなくても、記帳の commit が通ります（PJR-NTWB）。
- オーケストレーターの指示が、専用ブランチへの push と develop への取り込みの 2 か所で互換の `register_sync` だけを挙げていたため、正規の `sync` も併記しました（PJR-EQ9J）。
- `exec smoke` が、`sync`（`register_sync`）の有効な project で、reopen の後に専用ブランチを取り込んでから `exec run` を始めるようにしました。done のままと判定されて run が止まることがなくなりました。取り込めないときは `[smoke:merge]` で止まります（PJR-8TPF）。
- `exec` の worktree の統合で、旧い置き場（`exec/plans/`・`exec/results/`）にある別の項目の plan・result の変更を黙って捨てず、`runs/` 配下と同じく範囲の外として報告し、統合を止めるようにしました（PJR-FB3D）。
- `@specdojo/docs-site` を 0.7.2 にしました。開発中の版の帯の背景を不透明にし、CDFD のシーケンス図の記法ルールをサイドバーに足しました。0.7.1 は、0.7.0 で `themeConfig` に足した項目（`specdojoChannel`・`specdojoStableUrl`）が型になく、公開の型検査で止まったため出し直した版です。

## [0.10.0] - 2026-11-28

### 移行の注意

- Antigravity CLI（`agy`）の対応を外しました。`.specdojo/agent-members.yaml` に provider が `antigravity` の member が残ると、`disabled: true` でも名簿の読み込みでエラーになります。0.9.x で agy の member を残している場合は、次の順で移してください（PJR-N6FQ）。
  1. `.specdojo/agent-members.yaml` から provider が `antigravity` の member と、それを向き先にする `aliases` を消す。
  2. `.specdojo/exec-defaults.yaml` の `routing`・`fallback_executor`、schedule の strategy の `phase_overrides[].agent`、Job・routine の `--executor-by` / `--reporter-by` にある agy の member を、ほかの member へ替え、`providers.antigravity` を消す。
  3. `package.json` から agy を起動する script（`orch:argon`・`orch:argon:work`・`orch:flash` など）を消し、`.specdojo/antigravity/` を消す。
- 0.9.2 で非推奨にした 9 コマンドと `where` の別名を削除しました。使っている script や手順は、下の「削除」に書いた代わりの操作へ替えてください（PJR-GV43）。
- 単独で書く pm-change-request-log・pm-issue-log・pm-risk-register・pm-decision-log の型は非推奨です。登録簿の change-request・issue・risk・decision を正本とし、一覧は `register build` で作ってください。一覧の生成に使う枠は残ります（PJR-X141、PJR-SJR7）。
- `update` を持たない版（0.9.2 まで）から上げる最初の 1 回は、`npx specdojo@latest update`（版を指定する場合は `npx specdojo@<版> update`）で呼んでください。`--dry-run` で事前に確かめられます。配った skill・agent 定義・rules の差分は確かめてから適用し、設定ファイルは示された CHANGELOG の行を見て自分で直してください。stdin が TTY でないときと `--no-interactive` のときは書き換えません（PJR-MS7X）。
- approach を `--approach - --target - --source -` で外した個票には、authoring の approach を `register update` で戻せません。作成済みの kata を直すときは `*-maintenance` の approach を使ってください。`init --lefthook` が作る markdownlint の構成（`.markdownlintrc` と、それを読む `.markdownlint-cli2.yaml`）は既存の設定を書き換えないため、そのままで使えます。生成物にそろえる場合は `config scaffold --lefthook --slidev --dry-run` の案内に従ってください。markdownlint-cli2 と VS Code の拡張は `.markdownlintignore` を読みません（PJR-XC5P）。
- 同期のブランチを種類ごとに分ける設定 `sync` を足しました。`register_sync` は 1 本のブランチにまとめる互換の形として残り、`sync` と同時には書けません。`sync` へ移すときは、実行中の run がないときに登録簿運用ガイドの手順で新しいブランチを作ってから設定を書き換えてください。`external_projects` で起票する相手の project も同じ版へ上げ、設定をそろえてください（PJR-VKY2、PJR-VM2S）。
- Copilot の executor の起動の雛形から、今の Copilot CLI で廃止された `--no-remote`・`--no-remote-export` を外しました。既存の `.specdojo/exec-defaults.yaml` の `providers.copilot.command_template` は、配布の雛形と同じ形に手で直してください（PJR-DV1R）。
- grade の rubric が `grade-rubric-v3` になりました。v2 で評価した結果は `grade list --rubric-outdated` で選べます（PJR-2Q0G）。

### 削除

- Antigravity（agy）の provider の実装、`init`・`config scaffold`・`devcontainer scaffold`・`orchestrator launch` の `antigravity`、内部用の `agent launch`、`init` が作る名簿と起動設定の agy の部分を消しました。ユーザー設定を持つ provider が無くなったため、`config scaffold --provider <name> --global` はリポジトリへ書き込む前にエラーになります（PJR-N6FQ）。
- `timeline where`・`timeline build`・`exec note`・`exec link`・`exec estimate`・`exec migrate-records`・`grade migrate`・`register migrate`・`config migrate-members` と、`exec`・`catalog`・`schedule`・`job`・`routine` の `where` の別名を削除しました。代わりは `specdojo where <種類>`（`where` の別名）、`dashboard build`（`timeline build`）、個票の対応結果や実行記録（`exec note`）、個票の `depends_on` やカタログ（`exec link`）、個票の `difficulty` と `priority`（`exec estimate`）です。移行用の 4 コマンドに代わるコマンドはなく、旧記録は `git mv` で移し、agent 定義は `.specdojo/agent-members.yaml` へ直接書きます（PJR-GV43）。

### 非推奨

- 単独で書く pm-change-request-log・pm-issue-log・pm-risk-register の rulebook と sample を非推奨にしました。正本は登録簿の項目で、一覧は `register build` が作ります（PJR-X141、PJR-SJR7）。

### 追加

- `specdojo update` を追加しました。入っている版と上げる先の版（`--to <spec>` で版・tag・tarball のパス、省くと npm の `latest`）の間の CHANGELOG を示し、lockfile から決めた package manager（npm・pnpm・yarn）で版の指定の形を保って更新します。`@specdojo/docs-lint`・`@specdojo/docs-site` は入っているときだけ一緒に上げます。`config scaffold` で配ったファイルが新しい版と違うときは、ファイルごとに差分を示して適用するかを聞きます（PJR-MS7X）。
- `register_sync` を有効にした project で、登録簿の記帳（`--commit`・schedule の実行イベント・外部 project からの起票）と `exec run --register` の状態遷移・個票の編集を、register 専用ブランチへ commit・push できるようにしました。`register branch-merge` は専用ブランチを develop へ一方向に取り込み、`register branch-guard` は develop での register のファイルの直接の変更を、`register branch-check` は専用ブランチへ push する commit の範囲と形を検査します（PJR-N5J8、PJR-4VD6、PJR-1JF6、PJR-FBP0）。
- 共有・local 設定の `references` で、読むだけのディレクトリを宣言できるようにしました。参照先は exec の worktree・commit・統合の対象になりません（PJR-77FH）。
- ローカル設定 `.specdojo/specdojo.local.config.json` で `external_projects` を宣言・上書きできるようにしました。共有の alias は `path` を差し替え、新しい alias は `path` と `project_id` を足します（PJR-F6MC）。
- `specdojo init` で使う環境のパターン（Dev Container・手元と tmux の組み合わせ）を選べるようにし、`--tmux`・`--no-tmux` を足しました。導入の前提（Node.js・git の名前とメール・agent の CLI、指定により Docker・Dev Container CLI・tmux）を確かめる `specdojo doctor` を足し、クイックスタートにパターン別の導入手順を足しました（PJR-7EZR、PJR-GA72、PJR-B6M3）。
- オーケストレーターの運用メモ（playbook）の型（`pm-orchestrator-playbook` の rulebook・template・sample）と、場所を設定 `playbook_path` から引く `specdojo where playbook`、雛形を作る `specdojo playbook scaffold` を追加しました（PJR-9170、PJR-G6NT）。
- `register` に新しい種類 `handoff` を追加しました。セッションや LLM を切り替えるときの引き継ぎを起票し、`register build` が受け取り待ちと受け取り済みの一覧を作ります。`specdojo orchestrator handoff` は登録簿と `exec queue`・実行中の run から引き継ぎの個票を起票します（PJR-2Q86、PJR-5N1Q）。
- `register add` に `--section` / `--section-file` を足し、起票と同時に個票の章をファイルの本文で埋められるようにしました（PJR-5N1Q）。
- `specdojo orchestrator watch-scan` と routine `rtn-exec-watch-scan` を追加しました。止まったタスク・項目・列を見つけ、理由の種類に分けてイベントの記録と朝の報告に残します（PJR-40EE）。
- `specdojo orchestrator integration-tests` と routine `rtn-nightly-integration-tests` を追加し、統合テストの全件を毎晩流して朝の報告に残せるようにしました（PJR-EF4Z）。
- `specdojo project move <project-id> --check` を追加しました。project を別のリポジトリへ移す前に、実行中の項目・exec のブランチと worktree・定期実行・project をまたぐ参照などを、何も書き換えずに点検します（PJR-9XEG）。
- `config scaffold --provider`（`init` も同じ）が、会話の中で登録簿の項目を実装する手順の skill `specdojo-exec-in-session` を配るようにしました（PJR-09HA）。
- Claude の edit executor が検証のコマンドを流せるよう、配る `settings.edit.json` の許可を広げ、`providers.claude.allow_commands` を足しました。opencode の executor にも検証のコマンドと `docs/`・`src/`・`tests/` の下の `git rm` を許し、`providers.opencode.allow_commands` を足しました（PJR-7KQT、PJR-YS9M）。
- `providers.<provider>.agent_timeout_seconds` で agent の CLI の 1 回の起動の時間の上限を設定できるようにしました。上限に達すると CLI と子のプロセスを止めて run を block にします。未設定なら上限はありません（PJR-K8F1）。
- `pipeline.parent_validations` に `parallel` と検証 ID `lint-md-changed`・`lint-fm-changed`・`test-docs` を足し、文書だけを変えた run の親の検証を軽くできるようにしました。`test-unit`・`test-integration` に `related: true` を書くと、変更に関係するテストだけを流します（PJR-50RQ、PJR-9X52）。
- `grade run` に `--fallback-by <nickname>` を足し、評価者が rate limit のときに代わりの評価者で続けられるようにしました（PJR-XA6Y）。
- `specdojo build --skip-fresh` を足し、`docs:generate:fresh` は入力が変わった段だけを作り直すようにしました。`specdojo-docs-site generate` と `--skip-if-fresh` も足しました（PJR-E73Z、PJR-BNAV）。
- 文書サイトの公開のパスと版の種類を環境変数（`SPECDOJO_DOCS_BASE`・`SPECDOJO_DOCS_CHANNEL`・`SPECDOJO_DOCS_STABLE_URL`）で変えられるようにしました。開発中の版では帯とリリースの版へのリンクを出し、検索エンジンに載せません（PJR-98HS）。
- SpecDojo の VS Code 拡張の Markdown プレビューで、`chat` の吹き出し表示と `chat tui` の表示に対応しました（PJR-WNQJ）。
- README に英語の短い概要を足しました（PJR-82H2）。実践の型活用ガイドに、kata を agent でレビューする段の組み方を足しました（PJR-F4TG、review 中）。
- project の develop / feature ブランチだけを fast-forward で送る `specdojo guarded-push` を追加しました。送るブランチ・remote・範囲・件数を示す `--dry-run` があり、exec の executor・reporter からの呼び出しを拒みます。配る権限設定とオーケストレーターの指示は、オーケストレーターにだけ毎回の承認つきで許し、executor・reporter には拒む形にしました（PJR-GDMB）。
- agy を利用者が直接起動して対話のオーケストレーターに使うための本文のラッパーと権限設定（`templates/antigravity/`）を戻しました。SpecDojo から agy を起動する provider・launch・scaffold の対応は戻しません（PJR-D5RS）。
- `exec stop` を追加しました。走っている `exec run --auto`（`--loop`）・`exec cycle`・予約の列に、新しいタスクを claim せず、走っているタスクを統合まで終えてから止まるよう指示できます。止まった run は終了コード 76 で終わり、予約の列は同じ `exec queue run` で止めた段から再開します（PJR-32PN）。
- `specdojo register branch-push` を追加しました。登録簿の同期のブランチだけへ push し、初回のブランチの作成と、止まった同期の復旧を受け持ちます。push の前に `register branch-check` と同じ検査を流します（PJR-M120）。
- 同期のブランチを種類ごとに分ける設定 `sync` を足しました。登録簿の記帳は `project/<project-id>/sync/register`、schedule の実行イベントは `project/<project-id>/sync/exec-events` へ載せます。`register branch-push` は `--sync <種類>` で 1 本に絞れます（PJR-EVWA、PJR-VKY2）。
- 見張りの手当てを足しました。exec-defaults の `watch.remedies` で選んだ種類（使用量の上限・負荷による時間切れ・統合先の同期）に、既存の再開のコマンドで手当てを打ちます。`orchestrator watch-scan` に `--exec-defaults`・`--no-remedy`・`--if-busy` を足しました（PJR-3M4M、PJR-T4E0）。
- `specdojo exec watch` と `orchestrator watch-pause`・`watch-resume`・`watch-status` を追加しました。見張りの記録の新しいイベントを待って出力し、見張りを全体または対象ごとに止め・再開できます（PJR-T4E0）。
- 見張りで判断が要る止まりに、設定で選んだヘッドレスの agent の診断の案を朝報告へ載せられるようにしました。既定は無効で、回数・時間の上限と同じ止まりの重複起動の防止を備え、agent は再開や記帳をしません（PJR-YNQG）。
- grade が文書の大きさ（宣言された sample との比・前回からの増え方・運用と検証の章の割合）を LLM を使わずに測って `size_metrics` に記録し、`grade_rubric.size_limits` を超えると `vp-arc-conciseness` に指摘を付けるようにしました（PJR-2Q0G）。
- exec の reporter の出力に任意の欄 `findings` を足し、runner が result の実施内容の後に指摘の表として描くようにしました（PJR-ANF0）。
- `exec queue` の段に `exec resume --task <task-id>` を置けるようにしました（PJR-XEKV）。
- 文書サイトが、project の `repos` で宣言したプロダクトのリポジトリの `docs/ja/product/` を取り込み、`external_projects` の `source_url` で別のリポジトリの project の wikilink を相手の URL へ解決するようにしました。開発中の版（`/specdojo/next/`）に prj-0002 の文書を出し、文書のある project が複数あるときは「プロジェクト」のメニューをドロップダウンにします（PJR-FZQA、PJR-66ER、PJR-6XG2）。
- 英語のクイックスタート、シビックテック入門ガイド、最初に使う 5 つの型の英語版を文書サイトに足し、翻訳文書の frontmatter に翻訳元を記録する `translated_from` を足しました（PJR-F4MG）。
- シビックテックの小さなチーム向けに、最初に使う 5 つの型と、理解の負債を減らすために残す順番・確認状態の目印の使い方を示す「シビックテック入門ガイド」を足しました（PJR-BXYM）。
- dashboard の「人の対応が要るもの」の表に「内容」の列を足しました（PJR-G5DY）。

### 利用者から見て動きが変わる点

- `docs:dev` は実行記録のページ（`execution/` の下の `runs/`・`exec/` など）を読まずに起動します。含めるときは `--with-exec-records` を付けます。`docs:build` は変わりません（PJR-BBTW）。
- 文書サイトと VS Code の `chat` の対話表示で、発言の間や続き行の間の空行を読み飛ばすようにしました（PJR-WNQJ）。
- exec の review の段で、agent に渡すプロダクトの worktree を読み取りだけにしました。読み取りだけにできない provider は、review の後にプロダクトへ変更が出ていたら runner が止めます（PJR-N0P1、review 中）。
- `exec claim`・`release`・`block`・`unblock`・`complete`・`reopen`・`cancel` の `--by` が、`register` と同じ予約 actor（`SpecDojo`・`specdojo-orchestrator`・`night-orchestrator`）を受け付けます。名簿にも予約名にもない名前のエラーには予約名も並べます（PJR-ESE7、PJR-KZZM）。
- grade の機械的な検査は、`--target kata` では `_TODO_` だけを major にし、`_ASSUMPTION_`・`_UNDECIDED_` を指摘しません。`--target deliverable` は変わりません（PJR-7C9X）。
- 親の検証の記録（`parent-validation-metrics.jsonl`）に、テストのファイルごとの時間を残すようにしました（PJR-EZ4Z）。
- CLI の出力とエラーの「Job Run」を「job run」にそろえました（PJR-2RHB）。
- 導入のパターン（Linux の Dev Container と macOS）を CI で確かめ、WSL のリリース前の確認を足しました（PJR-F636、review 中）。
- `register close` で、使い終わった note を `done` にできるようにしました。移した先または古くなった理由を `--conclusion` に必須とし、`register reopen` で戻せます。note の reject・defer は引き続き拒みます（PJR-CA6G、PJR-AVCB）。
- `exec release --force` は、claim した runner が止まっていると CLI が確かめられる場合に限り、`specdojo-orchestrator` からも使えるようにしました。止まったことを確かめた PID と元の持ち主を release の event に残します（PJR-ZFCA）。
- exec のイベントの書き込みは、同期のブランチが使用中でもすぐ失敗せず、最大 120 秒待ってから書きます（PJR-7VTZ）。
- `orchestrator watch-scan` は、手で付けた印・人やオーケストレーターの claim・動いているプロセスに当たる対象を見張りの対象外とし、朝報告の「見張りの対象外」に載せます。朝報告の「手当て」以降の章番号が 1 つずつ下がります（PJR-T4E0）。
- `register update` / `register add` の `--section-file` で、章の本文に `###` の小節の見出しを含められるようにしました（PJR-XEKV）。
- 配るオーケストレーターの指示に、別の project への起票、再開の前の追加の指示（`--resume-note`）、close の前の確かめ方、完了条件の書き方を足しました（PJR-69ZX）。
- `register add --dry-run` の ID が仮であることを出力に示し、`--commit -m` の `{id}` を実際の項目の ID に置き換えるようにしました（PJR-V8ND）。

### 性能

- `dashboard build` が run の記録を項目ごとに全走査せず、1 回の生成で 1 回だけ読むようにしました（PJR-BEQ8）。
- `docs:dev` の起動で、閲覧用のツリーへの複製を差分にし、サイトに出さない `execution/` の log・json・plan・result、更新時刻の端数による型の毎回の複製、検索の索引でのコードブロックの色付けを省きました（PJR-BNAV、PJR-XHS8）。

### セキュリティ

- Dependabot が示した依存の脆弱性を、`vite`・`esbuild`・`minimatch`・`glob`・`katex` の更新で解消しました（PJR-PXNQ、review 中）。
- `specdojo git` が `push`・`send-pack` などの送信の操作を、git を起動する前に拒むようにしました。global option を前に置いた呼び出しも拒み、alias・外部コマンドを経た迂回を防ぐため、実行できるコマンドを許した組み込みのコマンドに限りました（PJR-HPAW）。
- Copilot の executor の雛形の `shell(...)` の許可と拒否を、素の形と `:*` 付きの形の両方にし、引数付きのコマンドにも当たるようにしました（PJR-DV1R）。

### 型と文書

- 実践の型の rulebook・sample・recipe・template から、文書の役割の割り当て・承認の進み具合・Frontmatter の項目表など共通の運用の記述を外し、ドキュメントメタ情報標準への参照にしました。対象は ifx-api・ifx-msg・dec・mm・pr・sld・prj-charter とテストの型 13 種類です。作成標準と共通レビュー観点も、文書の役割の割り当てを本文に求めないようにしました（PJR-0VPB、PJR-QWG7、PJR-8S4T、PJR-7M9J、PJR-SV9G、PJR-30PT、PJR-325Y）。
- ifx-api・ifx-msg の rulebook を標準の章構成に組み直し、タイトルから略語を外しました。ifx-api では `info.version` と各操作の `responses` を必須にし、sample を本部への売上登録の API に替えました（PJR-AEKE）。
- `cdt`・`ifx-file` の rulebook と `ifx-index`・`ifx-cmd` の template で、プロダクト文書の id を名前空間なしの形にしました（PJR-PHY7）。
- sample の作成標準に、表の前に何を示す表かを 1 文で書く決まりと、列名を中身の分かる言葉にする決まりを足し、最終チェックから `docs:build` を外しました（PJR-C7WD、PJR-RPNF）。
- `sysd-critical-flows-template` の未決事項と後続作業の表に「受入や運用への影響」「当面の扱い」の列を足しました（PJR-QHES）。
- Git CLI と GitHub CLI の外部コマンド連携仕様（`ifx-cmd-git-cli`・`ifx-cmd-github-cli`）を足し、`git-branching-standard` を register 専用ブランチの方式へ改訂しました。SpecDojo のプロダクト文書 7 件の id から名前空間を外しました（PJR-CJMN、PJR-SJC7、PJR-E4MW）。
- `prj-overview` の rulebook・template・recipe で、AI Agent の役割を業務の中で AI Agent を使う場合だけ書く条件付きにし、sample から AI Agent の記述を外しました（PJR-EJFF）。
- ifx-file の sample を Markdown から YAML に改め、rulebook の参照キー・照合先・検証コマンド・追従対象の記述を整えました（PJR-QR23）。
- 外部結合テストカタログの sample で、保全・復元の経路と内部結合テストとの分担を明示しました（PJR-22XE）。

### 不具合修正

- exec run の準備と統合:
  - `exec run --auto --dry-run` が plan のファイルを残さず、予定のパスを表示するようにしました（PJR-XSRF）。
  - 準備で失敗した run と、reject・done にした項目の変更範囲の予約が残り、後続を止める問題を直しました。未着手で worktree と lock のない古い予約も回収します（PJR-YQ32、PJR-B6NS）。
  - 個票の本文の `docs/`・`src/` などをディレクトリ全体の予約と読み、並べて流せなかった問題を直しました。広すぎる予約は予約の前に警告します（PJR-C11R）。
  - `exec run --auto --loop` が、待ちの解けたタスクを次の回に選ぶようにしました。`exec cycle` と `exec run --auto` は `--edit-by` / `--review-by` の指定時に人のタスクを拾わず、人のタスクだけが残ったときは終了コード 0 で終えます（PJR-TAHV、PJR-0JVB）。
  - `exec resume` がタスクの指定なしでも、reporter や統合の段で止まったタスクを再開するようにしました。`exec resume --task` で統合だけをやり直すときは、commit の前に統合先を取り込みます（PJR-2X6K、PJR-DF5Z）。
  - `exec run --register --resume` で executor が対象を申告しきれなかったとき、executor の段を failed にせず blocked にし、`--resume-from executor` で作業を捨てずに再開できるようにしました（PJR-FGKB）。
  - 長い task ID の run の commit が、commitlint の見出しの上限で準備に失敗しないようにしました（PJR-7TVA）。
  - `external_projects` の `path` を linked worktree でも主の作業ツリーから解決し、worktree の準備が止まらないようにしました（PJR-EKGQ）。
  - `disabled` の member を名前で指定すると、起動の前にエラーにするようにしました（PJR-77JB）。
  - `exec run --task` が、流せないタスクに先行のタスク ID や done であることを示して止まるようにしました（PJR-R8DM）。
  - `exec queue add` が、`exec queue status` と同じ `specdojo` を先頭に付けた段の書き方を受け付けるようにしました（PJR-YCMR）。
- 親の検証と commit:
  - 並べて流したときに、親の検証（とくに `validate-schema`）が出力の書き込みで止まって時間切れになる問題を直しました（PJR-6690）。
  - 並べて流したタスクの checkpoint が、ほかの文書の grade の結果を取り込んで統合で衝突する問題を直しました（PJR-A54F、PJR-NRWJ）。
  - 親の検証の前に、変えた YAML の表示のページを作り直して lint の対象にするようにしました（PJR-TF6F）。
  - `specdojo-schema: validate=false` または `none` の YAML だけを変えた task に、schema の検査を求めないようにしました（PJR-1S74）。
  - agent の run の ready への昇格の検査で、テストの fixture など成果物でないファイルを外しました（PJR-TN64）。
  - kata などほかの名前空間で修飾した成果物を、commit の許可リストで引けるようにしました（PJR-5T0Q）。
  - hook やテストの失敗の要約を、FAIL の行と失敗したテストの名前から始めるようにしました（PJR-EEWP）。
  - 統合の後の検査のログ（`post-integration.log`）が git の管理外に残らないようにしました（PJR-EF7M）。
  - プロダクトへの commit の 1 行目に、2 回目以降の run では `(run N)` を付けるようにしました（PJR-N4D0）。
  - `exec run --register` の要約の `commit=` に、その run のものでない commit が出ることがある問題を直しました（PJR-VQK2）。
  - `Register item:` の行と `--dry-run` の行で、項目のタイトルの `_` などがエスケープされて出る問題を直しました（PJR-TJZM）。
  - `pipeline-state.schema.yaml` に runner が記録する `artifacts` を足しました（PJR-YY0P）。
- reporter と result:
  - reporter の出力の形式のやり直しを使い切ったとき、`fallback_reporter_by` の reporter で 1 回やり直すようにしました（PJR-Q723）。
  - reporter が書いた result を書き込む前に markdownlint の規則で検査し、違反があれば書き直させるようにしました。エスケープされたバッククォートは戻してから書きます（PJR-WB78、PJR-G3TT）。
- grade:
  - `grade run --target kata` が YAML の sample の古い表示のページを評価する問題を直しました（PJR-1RJP）。
  - `--kata` と `--kind` を一緒に指定すると `--kind` が無視される問題と、rulebook に複数並べた sample の一部しか選ばない問題を直しました（PJR-22N9、PJR-N5D2）。
  - 型の schedule の review の段で、sample の grade の鮮度が対象の種別の食い違いで常に最新でないと出て止まる問題を直しました（PJR-PP4X）。
- そのほか:
  - Claude の edit executor の既定の設定に、作業場所を保つ設定と git の読み取り・`git rm`・`git mv` の許可を足しました（PJR-1HJH）。
  - `catalog generate` が雛形の `based_on` と自分の id に、プロダクト文書の名前空間を付けないようにしました（PJR-KYG4）。
  - 外部の project への `register add --commit -m` で、複数の段落をカンマでつながないようにしました。commit-msg hook の失敗の理由をエラーの出力に含めます（PJR-QTZ7）。
- 見張りと同期:
  - 同期のブランチへ記帳を commit するとき、同期用の worktree に登録簿の一覧が無いと pre-commit の `index build` で止まる問題を直しました（PJR-MACP）。
  - 見張りの診断の途中でプロセスが落ちた記録を中断として回復し、同じ止まりを晩ごとの上限内で 1 回だけ診断し直せるようにしました（PJR-0WE7）。
  - 見張りの報告の診断の章が、引用の間に空行を入れて markdownlint の MD028 に当たる問題を直しました（PJR-ZF6Q）。
  - `exec run` が claude の 5 時間の利用枠の上限を session limit として検出し、`--on-rate-limit fallback` で代わりの agent に切り替えるようにしました（PJR-AEGN）。
  - `external_projects` の置き場がないとき、設定の読み込みを警告にとどめ、外部の project を使わないコマンドを流せるようにしました（PJR-PS0R）。
  - `register_sync` を有効にした project で、`--section-file` の相対パスを、記帳の場所へ移る前に呼び出し元の cwd から解決するようにしました（PJR-MWKE）。
- exec run と予約の列:
  - `exec stop` の前に失敗したタスクがあっても、止めた段を止めた扱いにし、同じ `exec queue run` で再開できるようにしました（PJR-1TYG）。
  - worktree の準備で止まった run の `--resume` が、統合済みの前の run を拾わず、同じ run を準備からやり直すようにしました（PJR-AEWP）。
  - `exec run --parallel` の統合の段で、commit の hook の間も runner が止まらず、親の検証の枠を長く持ち続けないようにしました（PJR-P8SX）。
  - kata のレビューの段で、表に移した指摘が申し送りに重ならないようにしました（PJR-QCJ5）。
  - reporter の出力の bare URL と、空白で始まるコードの書式で、書式のやり直しを使い切って止まる問題を直しました（PJR-5C3M）。
  - `exec queue status` と `exec status` の出力を `head` で切っても EPIPE で落ちないようにしました（PJR-XEKV）。
  - `guarded-push` で remote にまだないブランチを示すとき、件数を remote のどのブランチにもない commit の数にしました（PJR-AG0C）。
- 文書:
  - 文書サイトのビルドが、長い名前の grade の作業ディレクトリのページで `ENAMETOOLONG` により止まる問題を直しました（PJR-NM7E）。
  - 文書サイトの開発中の版で、広い画面でも帯がメニューに隠れないようにしました（PJR-86RK）。
  - frontmatter の型の照合で言語を見て、同じ ID の日英の rulebook を参照の競合として扱わないようにしました（PJR-F4MG）。

## [0.9.2] - 2026-11-21

同梱パッケージ（`@specdojo/docs-lint` 0.5.0、`@specdojo/docs-site` 0.6.0）は変わらないため、公開しません。

### 利用者から見て動きが変わる点

- Antigravity CLI（`agy`）を起動しなくなりました。consumer plan では、他社の agent や application の中から agy を起動することを Antigravity の FAQ（<https://antigravity.google/docs/faq>）が対象外とし、Additional Terms の Section 6（<https://antigravity.google/terms>）が契約違反としており、アカウントの停止につながるおそれがあるためです。exec・grade・trial、`agent launch`、`orchestrator launch` は、provider が `antigravity` の指定を agy の起動前にエラーで止めます。自動選択と代わりの agent の選択では、agy の member を候補から外します。`init`・`config scaffold`・`devcontainer scaffold` でも antigravity を選べません。agy の対応は 0.10.0 で外します（PJR-NJE4）。
- 0.9.1 までの `init` で antigravity を選んでいた場合、0.9.2 に上げると agy の member を使う `exec run` などがエラーで止まります。`.specdojo/agent-members.yaml` で agy の member に `disabled: true` を付けるか消し、`.specdojo/exec-defaults.yaml` の `routing` で agy の member を指している箇所を、ほかの provider の member に替えてください。`package.json` の `orch:argon`・`orch:flash` などのスクリプトも使えないため消してください（PJR-NJE4）。
- 使われていない・移行用の 9 コマンド（`timeline where`・`timeline build`、`exec note`・`exec link`・`exec estimate`・`exec migrate-records`、`grade migrate`、`register migrate`、`config migrate-members`）を非推奨にしました。help と実行時に、代わりの操作と、0.10.0 で消すことを表示します。各コマンドの `where` の別名の警告も、消す版（0.10.0）を示すようにしました（PJR-BSCK）。
- 実践の型の決定記録（dec）と移行テスト計画（ntp）を非推奨にしました。決定は登録簿の decision に、移行テストの計画は `mtp-rulebook` に記録してください（PJR-HVQZ）。

### 追加

- `grade run --target kata` に `--kata <name>`（繰り返し指定できる）を足しました。型の名前を並べると、その型の rulebook と sample を 1 回で順に評価し、終わったときに型ごとの結果を一覧にします。`--kata` のときは、rate limit が起きても残りの型を続けます（PJR-SW7T）。
- `exec run --register <ID> --resume --resume-from executor` に `--resume-note <text>`（繰り返し指定できる）を足しました。再開の前に、run の plan へ再開の指示の節を足し、指示と日時を `pipeline-state.json` の `resume_notes` に残します（PJR-5F1Y）。
- `register update` に `--section <章の名前>` と `--section-file <path>` を足しました。個票の 1 つの章の本文を、ファイルの中身で差し替えます。`--dry-run` でも、個票に無い章・読めないファイル・見出しを含むファイルはエラーになります（PJR-7KXW）。
- オーケストレーターの本体に、型を整えるときの grade、人の確定の記録、裏での完了の待ち方、実行中の run の状態のファイルを commit に混ぜないこと、YAML の文字列の型の確かめ方を足しました。`init` が配る provider ごとのテンプレートにも反映されます（PJR-70SS）。

### 不具合修正

- executor が編集を拒まれたまま、またはプロダクトリポジトリを変えないまま「完了」と報告すると、runner が成功として review へ進めていた問題を修正しました。edit の executor の出力にツールの権限による拒否がある場合と、プロダクトを対象にする項目でプロダクトの worktree に変更が無い場合は、項目を `waiting` にして `block_reason` に理由を残します。「プロダクトの変更なし」は runner の要約と `exec status` に警告として出ます（PJR-QQRH）。
- 親の検証が時間切れになったとき、vitest などの子孫のプロセスまで止め、出力の pipe を持つプロセスが残っても、runner が止まらずに次の検証へ進むようにしました（PJR-V277）。

## [0.9.1] - 2026-11-20

同梱パッケージ（`@specdojo/docs-lint` 0.5.0、`@specdojo/docs-site` 0.6.0）は変わらないため、公開しません。

### 利用者から見て動きが変わる点

- `repos` を宣言した project で opencode の agent を exec から起動するとき、`exec-defaults.yaml` の opencode の `command_template` に `--agent <name>` が必要になりました。許可を渡す agent を決めるためで、無い場合は起動の前に止まります。`specdojo init` が作る雛形には入っています（PJR-08EK）。

### 不具合修正

- `repos` を宣言した project で、exec の opencode の executor がプロダクトリポジトリの worktree を編集できなかった問題を修正しました。runner は起動時の `OPENCODE_CONFIG_CONTENT` で、その run のプロダクトの worktree だけに `external_directory` と `edit` の許可を渡します。agent の定義や `opencode.json` を書き換える必要はありません。`orchestrator launch` の `edit` の許可も、起動場所からの相対パスにそろえました（PJR-08EK）。
- CodeQL が指摘した 5 か所を直しました。`deliverable trash` は、記号を含む `local_id` でも別の成果物の `path:` を書き換えません。exec の変更範囲の推定は、長い個票の本文でも遅くなりません。プロダクトリポジトリの統合の記録と dashboard の表は、`\` で終わるセルでも列がずれません（PJR-A77M）。

## [0.9.0] - 2026-11-20

同梱パッケージは `@specdojo/docs-lint` 0.5.0 と `@specdojo/docs-site` 0.6.0 を同時に公開します。動作に必要な Node.js は 22.17 以上です。

### 利用者から見て動きが変わる点

- 動作に必要な Node.js を 22.17 以上にしました。ファイル検索を `tinyglobby` から Node.js 組み込みの `fs.globSync` へ移したためです。`@specdojo/docs-lint` も 22.13 から 22.17 へ引き上げました（PJR-5CTM）。
- `@specdojo/docs-lint` の `**` による検索は、ディレクトリへのシンボリックリンクの中へ入らなくなりました。ファイルへのシンボリックリンクは今までどおり対象です（PJR-5CTM）。
- `@specdojo/docs-lint` の markdownlint-cli を 0.50 へ上げました。ファイルの末尾に空行が続く Markdown を MD012 として検出するようになります（PJR-A5FY）。
- `<kind> where` は 1 版の移行期間の互換の入口になりました。`specdojo where <kind>` を使ってください。旧構文は標準エラーへ新構文と削除予定を警告します（PJR-JKQX）。
- schedule のタスクの agent は、track に書いた値ではなく strategy の `owner_rules[].phase_overrides[].agent`・phase の `agent` から決まります。track を直接編集すると `exec validate` と `exec run --auto` が警告します（PJR-YGZF）。

### 追加機能

- `specdojo exec queue` を追加しました。grade・`exec run`（register・schedule）・`post-integration build-dist` を混ぜた順番を `execution/queues/<queue-id>.json` に予約し、前の段の終わりを待って順に流します。段ごとに失敗時の停止・継続を指定でき、止まった段から再開できます。進み具合は `exec queue status` と `exec status` で確かめられます（PJR-1565）。
- `specdojo exec smoke` を追加しました。統合済みの項目を確認用の個票へ記帳し、開き直して worktree で流し、今回の start と review の event と実体の actor を確かめるところまでを 1 つのコマンドで行います。`--dry-run` に対応します（PJR-8NB8）。
- `specdojo git -- <Git の引数>` を追加しました。Git の書き込みを runner と同じ lifecycle ロックに並べ、hook の実行中も排他します。読み取りはロックを待ちません。lefthook の scaffold は、run 中のロックのない commit を警告します（PJR-30SA）。
- `specdojo where <kind>` で exec・catalog・schedule・timeline・job・routine の保存先を確かめられるようにしました（PJR-JKQX）。
- git で管理しないローカル設定 `.specdojo/specdojo.local.config.json` で、`repos[].path` の差し替えとローカルのリポジトリの追加をできるようにしました。`specdojo config show` を追加し、`where exec` と executor の evidence の `local_config_overrides` でローカル由来の値を示します。`config init` は `.gitignore` にこのファイルを足します（PJR-NC9R）。
- `exec run` の worktree 実行で、統合した変更が `paths` に当たるときだけ、統合の後に `pipeline.post_integration` の固定の処理（`build-dist` = `npm run build`）を流せるようにしました。失敗しても統合は戻さず、次の `exec` は dist の鮮度の判定で止まります（PJR-8KXJ）。
- 1 段の時間を短くする設定を追加しました。`pipeline.parent_validations` の要素の `paths` で、executor が変えたファイルに合う検証だけを流します。`pipeline.commit_hook_skips` で、親の検証で済んだ検査の hook を統合の commit で流し直さないようにできます。`pipeline.mechanical_result: true` で、決まった形の edit の result を reporter の agent を起こさずに runner が作ります。worktree の準備の `npm ci` には `--prefer-offline --no-audit --no-fund` を付けました（PJR-T01P）。
- register の並べた実行・join と schedule の自動実行で、変更範囲が重なる項目を、先の項目の統合の後まで待たせるようにしました。推定できない範囲は `--unknown-scope parallel|serialize` で扱いを選べます（PJR-MJ8V）。
- command Job の `task.steps` で、exec・grade・build を順に流せるようにしました。段ごとの停止・継続、終了コードと状態ファイルによる完了の判定、ロックの有限の待機、実行時間の上限、試行ごとの段の結果を記録し、routine や cron から起動できます（PJR-V0FQ）。
- `routine status` を追加しました。routine の状態、busy で skip した回の流し直し待ち、skip の内訳つきの直近の実行履歴を表示します（PJR-KVWH）。
- agent の習熟度に最上位の `frontier` を追加しました。名前指定か `proficiency: frontier` を明示したときだけ使い、自動選択や rate limit の代わりの候補には含めません。provider の `by_proficiency.frontier` の設定が必要です（PJR-DGRZ）。
- 親の検証の記録（`parent-validation-metrics.jsonl`）に、検証ごとの待ち時間と所要時間、同時に動いている run と executor の数、Linux の負荷、時間切れのときに実行中だったテストのファイルを残すようにしました（PJR-C07H）。
- `grade run` は、完了と失敗の文書が混ざると終了コード 2、rate limit で 75 を返します。`--reference-per-kind` で、kata の各文書を同じ種別の `prj-overview` の文書と比べられます（PJR-R7BQ）。
- `specdojo yaml-pages build` が、外部システムI/F一覧（`ifx-index*.yaml`）から表形式の表示ページを生成するようになりました。連携の一覧・連携ごとの詳細・注記を表示します（PJR-QJ41）。
- 実装の段の型として、agent 向けのコーディング規約（言語別の instructions）の型 `cdr` の rulebook・sample・template を追加しました（PJR-981V）。
- VS Code 拡張の「SpecDojo: Open Document by ID」の画面仕様（`uis-open-document-by-id`）を追加しました（PJR-3MTS）。
- `@specdojo/docs-site` は、利用リポジトリに `docs/index.md` がないとき、SpecDojo の文書と project ごとのトップへのリンクを置いたトップのページを用意するようになりました。今までは `/<base>/` が 404 になっていました。`docs/` の下の project のトップ（`/ja/projects/<project-id>/`）に `index.md` がないときも、登録簿の一覧・派生ビュー・管理ログへのリンクを置いたページを用意します（PJR-PEJS）。

### 変更

- 実践の型の rulebook と recipe から、どの成果物にも共通する文書の運用（役割の表、status の昇格と承認、公開の条件、改訂と廃止の手順、未決事項の管理台帳の列など）と、rulebook と同じ判断の言い直しを外し、ドキュメントメタ情報標準とメンバー定義への参照にしました。型ごとの判断の基準・良い例と悪い例・禁止事項・受入の確認は残しています。変えた rulebook と recipe の 137 ファイルで、空白を除いた文字数を約 24% 減らしました（kata-slim-2）。
- 区分ごとの生成を `build --only <区分>` にまとめました。index・catalog・schedule・register・dashboard・yaml-pages を選べます。今までの個別の build と `build --scope` は内部の互換用として残します（PJR-C4J1）。
- `grade` の `plan`・`apply`・`translation-plan`・`localize`・`state`・`result`・`validate`、`agent launch`・`agent run`、`exec trial`・`exec slots`・`exec scheduler` を、内部用として help の一覧から外しました。コマンドは今までどおり実行できます。定期の job（`job-grade-kata`・`job-grade-deliverable`）は `grade run` で評価します（PJR-R7BQ）。
- 画面仕様（uis）の rulebook と sample から共通の運用の記述を外し、ファイル名の規則を `uis-<term>.md` に改めました（PJR-3MTS）。
- 概念クラス図（ccd）の向きを上から下を既定にし、ccd-mermaid-rulebook に向きの決まりを足しました（PJR-K3Z2）。
- 移行計画の sample（`mip-index-sample`）を rulebook の章の構成で書き直しました。`docs/ja/index.md` の表から古い駄菓子屋の sample（`sample-gcs-projects/`・`sample-gcs-product/`）の行を外しました（PJR-QTB6）。
- exec の設定の `rate_limit_policy.on_non_critical` が互換用の必須項目で、実行時には使われないことを、schema・設定ガイド・初期設定の例に書きました。受け付ける形式と動きは変えていません（PJR-DH8E）。
- 配る依存の npm audit の high と moderate をなくしました。`tinyglobby` を依存から外し（PJR-5CTM）、`@specdojo/docs-lint` の markdownlint-cli を 0.50 へ上げました。`glob`・`minimatch` 起因の moderate は上流の修正を待ちます（PJR-A5FY）。
- YAML を正本とする業務データ辞書・ロールとメンバーの定義・レビュー観点・外部コマンドとファイルの連携仕様・旧トラック順序計画・成果物カタログ・マイルストーンの表示ページを表形式にし、YAML の正本を折りたたんで添えるようにしました（PJR-2HT5）。
- 用語集の YAML の表示ページを分類ごとの表にし、関連用語へのページ内リンクと YAML の正本の折りたたみを足しました（PJR-4YS7）。

### 不具合修正

- `register ... --commit` の `-m` を繰り返せるようにし、`git commit -m` と同じく件名と本文の段落にしました。今までは 2 つ目の `-m` だけが message になり、commitlint に拒まれて記帳だけが残っていました。commit に失敗したときは、記帳済みで未 commit のファイルを示して終了コード 1 で終わります（PJR-Y3XS）。
- schedule のタスクの統合が、`register ... --commit` と同じ lifecycle ロックを取るようにしました。記帳の commit の途中に始まった統合が `Staged changes in integration target` で止まらなくなります（PJR-Y3XS）。
- `register ... --commit` と `specdojo git -- commit ... -- <pathspec>` の後に、commit の hook が整形して stage したファイルが index に残らないようにしました（PJR-Y3XS）。
- 完了条件の「保護された設定は変えない」「`CHANGELOG.md` は変えず」などの文のパスを変更範囲に含め、関係のない項目を順番待ちや未統合のエラーにしていた誤判定を直しました。kata を扱う run も、変更を許すディレクトリ全体ではなく個別の対象ファイルで範囲を判定します（PJR-9JN6）。
- 変更範囲の推定から、生成した plan の共通の手順と生成物を外しました。範囲の重ならない項目が、共通の文の `pjr-index.md` で順番待ちになっていました（PJR-MJ8V）。
- `kind: generated` の成果物がカタログで rulebook を宣言しているとき、rulebook-maintenance などの型の整備の段の plan が、編集対象の型を `_MISSING_`（unresolved）にせず宣言どおりに解決するようにしました（PJR-DM9B）。
- pjr の rulebook など、登録簿の個票ではない `pjr-*.md` だけを変えた run で、executor が `npm run validate:history-links` を `not_applicable` と報告すると runner が拒んで止まる不具合を直しました（PJR-8Z71）。
- `exec run` の register の再開で、wait の commit を結果なしでやり直した後や記帳を手で commit した後でも、executor が個票に書いた対応結果が再開の前の同期で消えないようにしました（PJR-EWZG）。
- executor の commit の対象外の変更で止まったときの理由に、4 件目以降のパスも含めるようにしました（PJR-1Y1M）。
- `routine` で、別の run がロックを持っていて skip した回を、済んだ回として記録しないようにしました。cron の routine は `missed_run` が `latest`・`all` のとき空いた次の `routine run --due` でその回を流し直し、interval の routine は次の回で due になります。busy の skip が 24 回を超えて続いたら、その回を済んだ回として扱います（PJR-KVWH）。
- 夜間の job の worktree の中で止まった register の子の run を、主の作業ツリーから `exec run --register <id> --resume` で再開できるようにしました（PJR-97KE）。
- `exec run` の worktree 実行で、統合の後の worktree と exec ブランチの撤去を lifecycle ロックの外で行うようにしました。撤去に時間がかかっても、別の項目の記帳と `specdojo git` が待たされません（PJR-NHT7）。
- `exec run --register` で、指名した agent が難易度別の振り分けの代わりの agent と重なるとき、start の記帳や worktree の作成の前に終了コード 1 で止まるようにしました。今までは start の後に止まり、終了コード 0 で終わっていました（PJR-A61W）。
- 文書サイトのビルドの対象から run 単位の plan と result を外し、実行記録の一覧などのリンクを GitHub の正本へ向けました。`docs:build` のメモリ不足を直しました（PJR-T4X7）。
- reporter の停止・再開と統合の停止が同じ秒に記録されたとき、イベントの並び順によって統合の再開で reporter を余分に起動していた問題を直しました（PJR-ZK3T）。
- runner が executor の condense の記録と `block_reason` を result の frontmatter へ書き写すとき、山括弧の語をコードの書式で包むようにしました。今までは lint-fm を落としていました（PJR-V141）。

## [0.8.0] - 2026-11-16

同梱パッケージは `@specdojo/docs-site` 0.5.0 と `@specdojo/docs-lint` 0.4.1 を同時に公開します。docs-site 0.5.0 は、対話のコードブロックの描画（`chat`・`chat tui`、PJR-GZ42）と、型の文書から作るメニュー（PJR-C8J8）を含みます。docs-lint 0.4.1 は、remark の無視対象の扱い（PJR-FTRC）と履歴リンクの検査の対象の更新（PJR-C4KF）を含みます。

### 追加機能

- epic の予定開始日 `start_on` と `register add` / `update --start-on` を追加しました。全体計画の開始日は予定開始日、epic 自身の着手記録、先行 epic の終了日の翌稼働日の順に使います。予定開始日が期限を超えると `register build` が警告し、期間を未定として表示します（PJR-74QP）。

- `catalog validate` が、JavaScript / TypeScript の re-export だけのファイルを指す `evidence_refs` を警告するようになりました。警告で終了コードは変わりません。`catalog-planning` に状態遷移・判定・検証の本体の参照を確認する手順を追加しました（PJR-ABBM）。

- 1 文書の冗長さを直す edit approach `condense` を追加しました。修正・保持の箇所と原因を result のリストと表に記録し、Kata が原因の記録を手入れの plan へ渡します。新規生成する標準フローでは磨き込みと review の間に `condense-pass`（080、normal）を置きます。register からカタログなしでも既存成果物を指定できます（PJR-1BRQ）。

- すべての edit plan に、5種類の冗長な記述を避け、削る・まとめる・参照に置き換える規則を載せました。判断に要る背景・制約・例外・完了条件は残し、長さだけでは削りません。判定の正本である `vp-arc-conciseness` の種類と下限の言葉もそろえました。コピー済みの `xep-common-conventions-template.md` と `pm-review-viewpoints.yaml` がある場合は同期してください（PJR-0MR5）。

- grade の指摘に任意の原因 `cause`（文書または種類・箇所を示した Kata）を追加しました。Kata の手入れ plan は、宣言された Kata が原因の成果物の指摘を最新の評価から取り込みます。`fully-guided` の磨き込み plan はすべての指摘に原因を添え、原因のない旧結果も文書の指摘として扱います（PJR-SJBV）。

- docs-site に `chat` 言語コードブロックの対話描画機能（吹き出し表示および `chat tui` による TUI 風表示）を追加しました。`あなた:` で始まる利用者の発言を右側、`オーケストレーター:` などの相手側の発言を左側にアイコン付きで配置し、続き行の字下げやインラインコードを保持して表示します。`chat tui` では等幅フォント・暗い背景・プロンプト記号（利用者 `>`, 相手側 `●`）で描画します。あわせて Quick Start ガイドの対話コードブロックを `chat` に更新しました（PJR-GZ42）。

- devcontainer の構成で tmux を含める場合（`--tmux`、または preset が `recommended` 以上、`init --devcontainer` を含む）に、`.devcontainer/tmux.conf` を生成し、生成する `post-create.sh` で `~/.tmux.conf` へリンク（`ln -sfn`）するようにしました。マウス操作・クリップボード・256 色の設定を含み、利用者が既に独自の `~/.tmux.conf`（通常ファイル）を持っている場合は上書きしません。tmux を含めない構成では `tmux.conf` もリンク処理も生成しません（PJR-8TDX）。

- `exec unblock --take-over` を追加しました。人だけが使え、unblock した人が claim の持ち主になります。人が引き取って自分で `exec complete` するときに使います（PJR-M495）。

- `exec resume --task <id> --resume-from executor` が、統合の段（commit・検査・merge）で止まった schedule のタスクも受け付けるようになりました。executor を起動する前に統合先を exec branch と worktree へ取り込み、成果と run の記録を保ったまま executor → reporter → 統合をやり直します。統合が成功済み・一部統合済み・merge 済みの run と、worktree が merge の途中の run は断ります（PJR-ED0K）。

- `grade list|plan|run|apply|result` が YAML の成果物と sample に対応しました。最上位または `x-spec-meta` のメタ情報を読み、元の YAML の内容ハッシュと行番号で評価結果をサイドカーに保存します（PJR-CBV6）。

- `grade run --if-busy fail|wait` で、同じ project の grade の終了を待つかを選べるようになりました（PJR-E4R5）。

- CLI 仕様（clis）の型を新設しました。コマンドリファレンスを参照して、操作の流れ、出力と生成ファイルの要点、終了コード、エラー表示と利用者の次の手、入力情報・出力情報（ファイル、標準入力、環境変数、対話、API 連携、外部コマンドの起動）を書きます。`specdojo:clis-rulebook`・`specdojo:clis-sample`（PJR-VMXK・6AQF・1K77・1D1X）。

- GUI の色・文字・余白、部品、レイアウト、状態表示、アクセシビリティを定めるデザインシステム（DSS）の型と、駄菓子屋の販売管理 GUI の完成例を追加しました（PJR-JB6S）。

- pre-push で、push する commit の実行記録の配置（CI の Check execution record layout と同じ `exec validate --records-only`）を検査するようにしました。`exec validate --records-only --commit <rev>` で任意の commit を検査できます（PJR-1ZQK）。

- project を別のリポジトリへ移す手順と安全確認をまとめたガイドを追加しました（PJR-7RZ4）。

### 変更

- 外部コマンド連携仕様（ifx-cmd）の型を手入れし、引数・オプションの表は持たずに正本（コマンドリファレンス、exec-defaults.yaml の command_template と exec-config-guide.md、外部公式ドキュメント等）を参照（`command.reference`）し、仕様書には入出力の約束（渡すもの・受け取るもの・終了コードの意味・作るファイル・副作用・失敗の扱い）に絞って記述する規則に変更しました。あわせて `ifx-cmd.schema.yaml`、`ifx-cmd-recipe`、`ifx-cmd-sample`、`ifx-cmd-template` を新規則に合わせ、`files`・`side_effects` プロパティや終了カテゴリ `rate_limit` を追加しつつ、従来の引数定義を含む既存文書の後方互換性を維持しています（PJR-4N3R）。

- システム化機能（sf）の型を手入れし、個別機能仕様（`sf-<term>`）は機能の目的と業務プロセス仕様（BPS）・画面仕様（UIS）との対応に絞り、コマンドの使い方やオプション、操作手順はコマンドリファレンスや各種ガイドを参照する規則に変更しました。あわせて `sf-rulebook` と `sf-sample` を新規則に対応させ、`rulebook-authoring-standard` に準拠した標準章構成（目的と概要、業務プロセス・画面との対応、入出力と前提条件、処理要件、非機能制約、操作手順・コマンド参照、検証・受入観点、未決事項）へ揃えました。なお、全体構成を扱う `sf-index` の型および schema は変更していません（PJR-C1RG）。

- 業務データ辞書（BDD）の型を手入れし、スキーマがあるエンティティは正本スキーマを参照（`schema_ref`）して `fields` にはスキーマから読めない業務上の意味のみを記載し、型や制約の重複を排除する規則に変更しました。スキーマのないエンティティは、開発フェーズや正本の所在に応じてスタンドアロン定義（今の形）または TypeScript の型参照（`type_ref`）を選択する選定基準を明記しました。あわせて `bdd.schema.yaml` と `bdd-sample` を新規則に対応させ、既存のスタンドアロン記述との後方互換性を維持しています（PJR-MECY）。

- 分類一覧（CDT）の型を手入れし、schema の enum や TypeScript の union 型を正本として参照（`schema_ref` / `type_ref`）し、分類一覧には値そのものの機械的な列挙を繰り返さず、値ごとの業務上の意味と使い分け・選定基準に絞って記述する規則に変更しました。実装に型定義が存在しない業務上の分類（人が判断する区分など）は、スタンドアロン形式で値の一覧と成立条件を記述する選定基準を明記しました。あわせて `cdt-rulebook` を Rulebook 記述標準に準拠させ、`cdt-sample` を新規則に適合させました（PJR-7FXC）。

- 概念クラス図（CCD）の型 `specdojo:ccd-mermaid-rulebook` と `specdojo:ccd-sample` を手入れしました。クラス属性は主キーのみとし、そのほかの属性は業務データ辞書（bdd）を参照する規則へ変更しました。Mermaid 図と本文は関係の意味（役割名）・多重度・関係の種類に絞り、関連ごとに多重度の業務上の根拠を記述する形式に統一しました（PJR-M7KD）。

- 分類一覧（Classification List）の略号を cld から cdt（code table）に変え、新しい型 `specdojo:cdt-rulebook`・`specdojo:cdt-sample`・`specdojo:dct-data-model-cdt-template` を追加しました。旧 ID（`cld-rulebook`、`cld-sample`、`dct-data-model-cld-template`）は非推奨とし、移行の案内のみを残しています。prj-0001 のカタログ `dct-data-model-cld.yaml` を `dct-data-model-cdt.yaml` へ更新し、成果物の略号を `cdt-*` に揃えました（PJR-HMV6）。

- `exec validate` に実行記録の配置、plan・result・evidence の欠落、Git に無視されていない lock の検査を追加しました。`--records-only` は配置のみ、`--schedule-only` は schedule・event のみを検査します。`exec run`・`exec cycle` の事前検証は後者を使い、生成途中や中断中の記録があっても実行・再開できます。2 ガイドの構成図を配置モジュールと照合するテストを強化し、派生ビューと lock の配置説明を現行実装にそろえました（PJR-JT5J）。

- 旧配置の実行記録を `git mv` で run ごとのディレクトリへ移す `exec migrate-records`（`--dry-run` 対応）を追加しました。参照パスを更新し、通常の読み取りを `execution/runs/` に統一しました。完了した plan は同じ run に保持します。移行には Git index に書き込める環境と、対象 run の worktree の撤去が必要です（PJR-9BY9）。

- 保存する exec plan の共通規約を SHA-256 の版への参照にし、規約本体は `execution/conventions/` に版ごとに一度だけ保存するようにしました。agent・reporter への prompt では従来の全文を復元します。再開と `exec run --plan` に対応し、旧 plan もそのまま読めます。参照先の欠落やハッシュの不一致は、原因を示して停止します（PJR-BVS9）。

- 新しい実行の plan・result・evidence・ログを `execution/runs/<出どころ>/<項目 ID>/<run ID>/` にまとめ、配置の決定と旧記録の探索を共通モジュールに集約しました。register・schedule・job と再開処理に適用し、既存の `exec/plans`・`exec/results`・`exec/evidence` は移動せず読み取ります（PJR-Z0XR）。

- routine の状態・履歴・lock を端末側の状態ディレクトリへ移し、旧 `generated/` の状態を初回利用時に引き継ぎます。dashboard も同じ記録を参照します。Job Run のない失敗だけを Git に残し、成功・skip や成果物を変更しなかった Job の実行記録は commit しません（PJR-PZBP）。

- prj-0001 の廃止済みプロダクト文書22件を `docs/` 外の `archive/ja/product/trash/` へ移し、文書サイトと doc index の対象から外しました。既存の wikilink はサイトから archive のソースへ解決します。週報の出力先を `reporting/progress-reports/` にそろえ、初回保存時に作成されることと、週報 routine が無効なサンプルであることをガイドに明記しました（PJR-XD12）。

- tml の Kata と Timeline 設計ガイドを非推奨にし、ガイドとリファレンスを epic による全体計画へ更新しました。prj-0001 の 3 件の epic に `domains` を記録し、旧 `tml-index` をカタログから外しました。旧ファイルは互換用に保持します（PJR-JM29）。

- 全体計画を epic から生成するようにしました。`register add --type epic --track <track> --domain <domain>`（`--domain` は繰り返し可）で対象 domain を記録し、epic の `depends_on`、着手・完了履歴、`due_on` を使って `dashboard build` がガントと未作成カタログを `execution/generated/` へ出力します。strategy の範囲は既存 scope、epic の domains、旧 timeline の順で解決します。`tml-index.yaml`・`timeline build`・`timeline_path` は非推奨となり、互換読み込みと警告を残しています。移行時は track ごとに epic を一つ作り、domain と epic 間の依存・期限を移してください。期限のない epic の終了日は未定と表示します。strategy-planning の起票には対象 track を担う epic が必要です（PJR-PE19）。

- opr の template で H1 直下の概要の段落をなくし、「1. 概要」の章の中へ一本化しました。bps は導入文と概要の役割が分かれているため現状を維持します（PJR-9CVE）。

- grade の executor に、判定の根拠と finding を最初から日本語で書かせるようにしました。英語の既存の finding は英語・日本語の両方で照合して引き継ぎ、日本語を新しい正本にします。英語の finding が残った場合だけ翻訳の段を流します（PJR-YYDS。PJR-27Y0 の英語を正本にする方式を改めました）。

- Schedule の `exec run`・`exec resume`・`exec cycle` は、run の終わりに、統合の後に runner が書いたイベントと run の記録を記帳の commit 1 件にまとめるようになりました。作業ツリーに実行記録が残らず、develop には run ごとに記帳の commit が 1 件加わります。記帳の commit は、plan・result・evidence がそろわない run を外して知らせます（PJR-DVNV・1ZQK）。

- `exec status` の `by` 列と `--by` の絞り込みは、最後に event を書いた actor ではなく claim の持ち主を表すようになりました。人が `exec unblock` しても claim の持ち主は変わりません（PJR-M495）。

- exec plan の共通規約に、個票の作業内容の表の各行の状態とメモを実績に合わせる指示を足しました。executor が実行できない行は理由をメモに書いて open のまま残します（PJR-N6GK）。親の検証を evidence に書く場合は、検査ごとに 1 行ずつ書くよう求めます（PJR-Q2AT）。

- `schedule strategy generate` の `bootstrap-kata-set` と `improve-kata` が、rulebook・recipe・sample・template を順に同期する段を作るようになりました。型を整備する schedule の review は、代表の成果物に加えて型一式を自動で grade し、型の最新の grade がすべて pass になるまで完了を保留します（PJR-N2CP・E4R5・X05N）。

- 外部システムI/F一覧の schema を `docs/specdojo/schemas/v1/ifx-index.schema.yaml` に改名しました。古い名前は非推奨の別名として残り、今後削除します。YAML 先頭の modeline と `validate:schema:file --schema` の指定を新しい名前に書き換えてください。あわせて、一覧の `id` に許す形を `ifx-index`・`ifx-index-...` に限りました（PJR-SBNB）。

- `@specdojo/docs-site`：ルール・レシピ・サンプル・テンプレートのメニューを、`docs/ja/specdojo/` の型の文書（rulebook の frontmatter の `recipe`・`sample`・`template`・`includes` と `deliverable_type`）から自動で作るようにしました。利用者のリポジトリで足した型も同じ仕組みでメニューに出ます。サンプルの「運用」のグループ分けをなくし、個別の sample を各項目の下に並べます（PJR-C8J8）。

- `@specdojo/docs-lint`：`specdojo-docs-lint remark` が `--silently-ignore` を自動で付け、`.remarkignore` の無視対象をエラーにせずに飛ばすようになりました（PJR-FTRC）。`validate:history-links` の対象に、現行の実行記録の配置（`execution/runs/<origin>/<item>/<run>/` の `plan.md`・`result.md`）を含めました（PJR-C4KF）。

- 型（Kata）を手入れしました。
  - 画面仕様（uis）を GUI の画面仕様だけの規則にし、標準の章構成、章別の判断基準、入力境界・会計結果の確認・回復操作を含む GUI 販売登録画面の完成例を整えました（PJR-X3T8・0YNQ・VZT1）。
  - 状態遷移（stsd）の型を、目的・状態の判定・状態遷移の章立てにし、遷移 ID、分割した図の初期点・終了点、表示名（状態名と値）の決まりを足しました。
  - 概念データフロー（cdfd）の詳細の sample と template を、全体概要で採用した D2 にそろえました（PJR-AWW3・T123）。ユースケース別 CDFD に共通の領域・例外の図の分け方と絵文字の決まりを足しました（PJR-87KE）。
  - 業務仕様の型（BES・BR・BDD）とドキュメントメタ情報標準に、改訂・置き換え（`supersedes`）・廃止（`deprecated`）のときの波及の追い方を足しました（PJR-8E7Z）。ifx-cmd・bes・sf・cdt・ccd の記述の不整合を直しました（PJR-8BSV）。
  - プロジェクトの型 7 種類の recipe・template を rulebook に合わせ、プロジェクト文書向けの rulebook の成果物 ID の規則をドキュメント ID 標準に合わせました（PJR-KBRM・80F5）。
  - br・bes・bac・opr の template の `frontmatter_template` の `id` を `_LOCAL_ID_` にしました（PJR-8ZX8）。
  - 受入基準（bac）、データモデル（sld）、画面の作業の流れ（bds）、外部ファイル連携（ifx-file）、成果物カタログの索引（dct-index）、システム設計（sysd）、コンテキスト図（cxd）、コンポーネント配置（cpd）、外部 I/F 定義（ifd）・外部システム I/F 一覧（ifx-index）の型を確定しました。bds・sld・ifx-file の sample と cdfd の sample・template は、0.8.0 の前の手直しで grade が pass になりました（PJR-D948・C6BA・KV37・AWW3・T123）。

- 用語集の見出しをガイドと CLI で使う呼び名にそろえ、日本語の旧称を別名として残しました（PJR-EBN6）。オーケストレーターは、確認で直す点が出たとき同じ目的・同じファイルの手直しを新しく起票せず、元の todo に直す点を足して流し直します（PJR-BFW0）。CHANGELOG に書く決まりは、プロジェクトの運用メモに従います（PJR-KSGC）。

- 用語集の型（gl）を確定した用語集の実績に合わせ、英語の表記・注記・領域の分け方・ID を変えない決まり・参照の範囲を定め、駄菓子屋の完成例を広げました（PJR-BNK5）。

### 不具合修正

- `register --commit` が、実行中に別タスクの記録した block event などを stage・commit に巻き込む問題を修正しました。更新するパスだけを対象とし、失敗と中断時は自分の stage だけを解除します。worktree 統合では無関係な stage 済み変更も merge 前に検出し、対象パスと解除手順を表示します（PJR-HQVE）。

- 保存する plan の共通規約への参照を、ハッシュとルート相対パスのインラインコードに変更しました。末尾の参照だけを復元し、本文の記法例による誤検出を防ぎます。旧形式も読み取り、`validate:history-links` は新配置の plan・result も検査します。旧形式の末尾の規約リンクだけは互換用に許容します（PJR-G1W9）。

- executor から同じ run を再開するとき、前回のログを `*.attempt-N.*` へ移すようにしました。成功した再開に前回の親検証の失敗ログが元の名前で残る問題を修正し、退避した evidence の参照先も更新します。reporter から再開するときは、引き継ぐ evidence が参照する executor のログを元の名前で保持します（PJR-8YH0）。

- `exec validate` が evidence 導入前の run、移行で plan・result を別 run に集約した先行試行、旧配置の記録を欠落・配置違反として扱う問題を修正しました。残る一部だけの記録は通常は警告、`--records-only` ではエラーにします。grade の生成物と空の lock のディレクトリも検査から除外します。検査のための `exec migrate-records` は不要ですが、旧記録の通常の探索には移行が必要です（PJR-KC0T）。

- register の worktree 統合で許可外の追加などが残ると、commit・merge を止めて項目を `waiting` にし、worktree を保持するようにしました。移動元の削除だけが統合されることを防ぎ、停止理由にログの場所と代表パス、最後の要約に未 commit の件数を表示します。承認後に対象を手動 commit して `--resume` する手順を運用ガイドへ追加しました（PJR-BRN4）。

- 旧配置で開始した run を再開すると evidence・ログが別のディレクトリに書かれ、統合時に失われる問題を修正しました。再開後も元の run ID と保存先を維持し、result の配置にかかわらず同じ run の記録と退避した試行を commit 対象に含めます。除外した別 run の記録は標準出力と `integrate.log` に表示します（PJR-TA6W）。

- 実行記録の保存前の伏せ字を AWS・Google・Slack・GitHub fine-grained token・Anthropic・JWT・秘密鍵 PEM・URL の認証情報へ広げました。依存なしで実行できる `node tools/check-evidence-secrets.mjs` を追加し、指定ファイル、ステージ上の実行記録（`--staged`）、追跡中の実行記録（`--tracked`）を値を表示せず検査できます。hook / CI への登録は承認後に反映する設定案として記録しました（PJR-FMA4）。

- `draft`・`fully-guided`・`recipe-guided` の edit plan に、カタログの `evidence_refs` を読み取り専用の実装の根拠として展開するようにしました。未指定・カタログなしでも停止せず、未作成の `depends_on` は「未作成」と示し、内容を仮置きして進めます。実装・書き方・意図の根拠の使い分けも明記しました（PJR-H2V8）。

- `exec resume --task <task-id> --resume-from executor` および `exec run --register <PJR-ID> --resume --resume-from executor` で worktree の plan を編集してから再開したとき、統合時に直した plan が破棄されて元の plan で上書きされる問題を修正しました。executor から再開した run の統合では worktree の直した plan をコミット対象に含め、統合の commit に履歴として残るようにしました。あわせて登録簿の executor 再開で worktree 内の編集済み plan を読み込むようにしました（PJR-Z807）。

- schedule の `exec resume` で executor 段から再開するとき（`--resume-from executor` を含む）に `--executor-by` で元の claim の持ち主と別の agent を指定すると、claim が元の agent のまま残って統合前の完了確認（completion preflight）で止まる問題を修正しました。元の actor の `release` イベントと新しい executor の `claim` イベントを記録して claim を新しい executor へ移し、`complete` イベントも新しい executor で記録するようにしました。あわせて同一秒内に記録された `release` と再 `claim` のイベント順序を状態遷移に沿って解決するようにしました（PJR-FYN5）。

- プロダクトの文書（`docs/ja/product/` など）だけを変更したタスクで、executor が `npm run validate:history-links` や `npm run validate:catalog`（`specdojo catalog validate` を含む）を `not_applicable`（または `not_run`）と報告したときに、runner が書く `exec/plans/`・`exec/results/` などの実行管理ファイルを理由に `blocked` になっていた問題を修正しました。検査の適用範囲の判定では runner が書く `exec/` 配下の記録を除外し、`validate:history-links` は履歴蓄積ファイル（`pjr-*.md`（`pjr-index.md` を除く）、または executor 自身が変更した既存の `exec/plans/**/*.md`・`exec/results/**/*.md`）の変更がある場合だけ、`validate:catalog` は `docs/ja/projects/` 配下の成果物・カタログの変更がある場合だけ求めるようにしました。executor 自身が履歴蓄積ファイルやカタログ・プロジェクト文書を変更した場合は従来どおり検査を求めます（PJR-MERV）。

- schedule の review で、review の前の grade が失敗したとき、合計 3 回まで再試行するようにしました。それでも失敗した場合と、verdict が `grade-stale`・`grade-unavailable`・`changed-during-review` の場合は、タスクを done にせず blocked にして理由と次の操作を残します（PJR-M18B）。

- pipeline の executor が親の検証を 1 行にまとめて `not_run` と報告したとき、親の検証がすべて通っていても止まっていた問題を直しました（PJR-Q2AT）。

- claim した agent と別の agent（fallback・`--executor-by`・`--reporter-by`）が段を進めて失敗したとき、block が拒否されてタスクが doing のまま残る問題を直しました。block イベントの meta に `claim_actor` と `stage_actor` を残します（PJR-T4G3）。

- 人が `exec unblock` した後、agent の run を `exec resume` で再開すると、完了の確認が「task is being worked on by another actor」で止まる問題を直しました（PJR-M495）。

- `condense` の pipeline で executor が `condense_records` を出さないか形式が正しくない場合、reporter ではなく executor の段の失敗として止め、再開の操作を残すようにしました。schedule の `--resume-from executor` はこの状態のタスクも受け付けます（PJR-1GCD）。

- schedule の executor の再開で、統合先に commit 済みのそのタスク自身の run の記録と worktree 側の記録が衝突して止まる問題を直しました（PJR-9MWH）。失敗・延期の後に記帳した plan・result が、再開後の統合で exec branch 側と競合しても止まりません（PJR-DVNV）。

- executor が commit の対象外の変更を残した場合、schedule のタスクでも統合と worktree の片付けを止め、対象のパスと次の操作を result とログに残すようにしました（PJR-160D）。検査の対象外の判断が runner と executor で食い違う問題を直しました（PJR-MERV）。

- `schedule strategy generate` が `--force` で書き直すと、先頭の `# yaml-language-server: $schema=` の modeline が消える問題を直しました（PJR-V2GH）。

- 夜間の register の実行で子の worktree が入れ子になり、Job の環境が子の統合テストへ漏れて review・merge を飛ばす問題と、朝報告が文書の検査で止まる問題を直しました（PJR-0X0S・A7CR・RX14・MJEH）。schedule の `--auto --parallel` の統合が index に残った記録のファイルで止まる問題を直しました（PJR-HQVE）。

- `docs:build` が既定のメモリの上限で止まる問題を直しました（PJR-2SRR）。

- runner の統合・記帳の git 操作が、別のプロセスの `index.lock` を既定で 20 分まで待つようにしました。待ち時間は exec-defaults の `run.git_index_lock_wait_seconds` で変えられます。待っている間は 30 秒ごとに経過を出力し、lock が残っているのに git のプロセスが動いていない古い lock では上限を待たずに失敗します（PJR-964D）。

- schedule の review を再開するとき（reporter・executor からの再開）、runner が agent の前に grade を確かめ、最新の評価結果を exec branch に取り込むようにしました。統合の段から再開したときの完了の前の確認を、claim の持ち主で判定します（PJR-ZSRD）。

- schedule の review の前に流す grade の再試行の状態を run ごとに分け、並べて流した review どうしが grade の共有ファイルを取り合って統合の前に止まる問題を直しました（PJR-X04G）。

- `validate:schema:file`・strategy の読み込み・テストで YAML の読み方（YAML 1.1 互換）をそろえ、引用符のない `task_suffix: 090` を同じように読むようにしました（PJR-5QJ5）。

- テストと検証が `/tmp` の直下に `init` の出力を残し、ほかのテストを落とす問題を直しました（PJR-2ZN4）。

## [0.7.0] - 2026-11-03

同梱パッケージは `@specdojo/docs-site` 0.4.0 を同時に公開します。docs-site 0.4.0 は、D2 コードブロックの SVG 生成と配信（`specdojo-docs-site d2`、PJR-6NEM）と、サイドメニューへの Kata（rulebook・recipe・sample・template）の掲載（PJR-PQG3）を含みます。`@specdojo/docs-lint` は変更がないため 0.4.0 のままです。

この版に破壊的変更はありません。

### 追加機能

- `exec run --auto --track <track>` を追加しました。`--parallel`・`--loop`・`--dry-run` と併用でき、失敗後や次の枠の補充でも指定した track だけから選びます。存在しない track は claim 前にエラーで停止し、省略時は全 track から選ぶ従来の動作を維持します（PJR-561Q）。

- Antigravity 向けの対話型オーケストレーター起動スクリプトとして `orch:argon`（`gemini-4-argon-medium`）と `orch:argon:work`（worktree `argon-work`）を追加しました。`specdojo init` と `config scaffold` が Antigravity 選択時に配布します。既存の `orch:flash`・`orch:flash:work`（`gemini-3.8-flash-high`）も維持されます（PJR-EWHQ）。

- schedule の `exec resume --task <task-id> --resume-from executor` を追加しました。executor が成功し reporter で止まった `blocked`／中断した `doing` の pipeline を、既存 worktree と変更、worktree で編集した plan を引き継いで executor から再実行できます（PJR-RKHR）。

- docs-site に D2 コードブロックの SVG 生成と配信、`specdojo-docs-site d2` を追加しました。D2 CLI v0.9.0 と既定 ELK を使い、構文検査 `node tools/lint-d2.mjs` と親検証 ID `lint-d2` を用意しました。Dev Container の CLI 導入は版と SHA-256 を固定します。`lint:d2`・`check`・commit hook・親検証設定および CI への組み込みは、保護された設定の承認後に反映します（PJR-6NEM）。

- `devcontainer host-script` コマンドを追加しました。常時稼働ホストから devcontainer 内の tmux セッションへ入るためのスクリプト本体（`devcontainer-tmux.sh`）を workspace の `.specdojo/host/` へ書き出します。ホスト側のスクリプト（`specdojo-tmux.sh`）は workspace のパスを渡して本体を呼び出す数行のみとなり、稼働中または停止中のコンテナへの接続ではホスト側に Node.js が不要になります。コンテナ未作成時のみ `devcontainer up` を動かし、`SPECDOJO_NODE_BIN` による PATH 上書きやログインシェル経由の起動に対応します。対応 OS は macOS、Linux、Windows の WSL2 です（PJR-Q8KP）。

### 変更

- exec plan の規約を edit / review 共通（`xp-common-conventions-template.md`）、edit 専用（`xep-common-conventions-template.md`）、review 専用（`xrp-common-conventions-template.md`）に分けました。生成時は共通と mode に対応する規約を組み合わせます。規則の文言は変えず、review の詳細から編集専用の指示を除きました。コピー済みの規約がある場合は3ファイルを同期してください（PJR-Y431）。

- 概念データフロー図の Kata を見直しました。全体概要（`cdfd-overview`）の rulebook・recipe・sample・template は、目的を全体像として書き、プロセス領域の区分を代表ノードとする図（区分の位置をそろえる、線のない区分を置かない、調整役の指示の図を分ける、区分の間の実行要求の線を認める、業務の言葉の題）を定め、sample と template の図を D2 の縦の流れにしました（PJR-6QTK・PJR-BC45）。ユースケース別（`cdfd-uc`）の Kata は、「引き渡し」と「例外時の戻り先」の章をなくして渡す情報を図の線で表し、図から調整役を外し、イベントを 1 ノード 1 出来事の短い文にし、deprecated の文書を参照しないことを定め、sample と template の図を D2 の縦の流れにしました（PJR-PRYZ）。eject している場合は、差分を確かめて取り込んでください。

- docs-site のサイドメニューに、非推奨でない Kata（rulebook・recipe・sample・template）をすべて載せました。「サンプル」と「テンプレート」のメニューを新設し、載っていない Kata を検出するテストを追加しました（PJR-PQG3）。

- agy 1.4.12 のセッション別権限に対応する `agent launch --provider antigravity --role <edit|review|report>` と、対話型 orchestrator の専用設定を追加しました。scaffold は役割別プロファイルを配置し、宣言済みプロダクト worktree の編集許可と各リポジトリの保護ルールを一つの `--settings` JSON にまとめます。通常導入ではグローバル設定を書き換えません。既存の起動設定は配布スニペットへ移行し、設定マージ・許可／拒否の実機確認後に適用してください（PJR-B0B8）。

- `devcontainer scaffold` が生成する `specdojo-tmux.sh.sample` を、`.specdojo/host/devcontainer-tmux.sh` を呼び出す数行のラッパースクリプトへ置き換えました。あわせて `ssh-config.sample` の接続説明を新しい起動方式に合わせて更新しました（PJR-Q8KP）。

### 不具合修正

- checkpoint の stage 後の検査失敗と、`register --commit` の commit・amend 失敗時に、処理対象だけを unstage するようにしました。作業ツリーの内容と無関係な staged 変更を保持し、register の初回 commit と amend は対象パスだけを記録します（PJR-W7YX）。

- schedule の phase の説明に含まれる Markdown の誤りを、checkpoint commit より前の plan 生成時に検出するようにしました。`exec plan --task` と `exec run --auto`（`--dry-run` を含む）が markdownlint の違反をタスク ID・plan のパス・行番号とともに報告し、既存 plan の上書き前に停止します。検査には利用リポジトリまたは SpecDojo 側の markdownlint が必要です（PJR-FVRZ）。

- SSH 経由の非対話シェルで `devcontainer-tmux.sh` が Docker を見つけられない問題を修正しました。`SPECDOJO_DOCKER_BIN`、現在の PATH、ログインシェル、代表的な配置先の順に探索し、見つかった場所を `devcontainer up` にも引き継ぎます。Docker が見つからない場合や `docker info` に失敗した場合は、macOS・WSL2・Linux に合った対処方法を表示して停止します（PJR-DWHZ）。

- ホストから devcontainer 内の tmux セッションへ入るスクリプト本体（`devcontainer-tmux.sh`）で、`docker inspect` のマウント情報のうち `bind` マウントのみを対象とし、ホスト側のディレクトリパスを正規化してからワークスペースパスと照合するように修正しました。Docker Desktop for Mac などでマウント元のパスが `<親>/<repo>/..` の形式で返る環境でもコンテナ内の作業ディレクトリを正しく特定できるようにします。あわせてマウントパスの前方一致判定における変数展開のクォート漏れ（SC2295）および未使用変数（SC2034）を修正し、サンプルのラッパースクリプト（`specdojo-tmux.sh.sample`）では本体スクリプトの実行権限の有無に関わらず起動できるよう `bash` 経由で呼び出すようにしました（PJR-NV5T）。

## [0.6.0] - 2026-10-31

同梱パッケージは `@specdojo/docs-lint` 0.4.0 を同時に公開します。docs-lint 0.4.0 は、成果物の文脈の目印 `_CONTEXT_:` の検出（`status: ready` の文書ではエラー、それ以外は情報。PJR-JRSY・PJR-D0GB）を含みます。`remark/md-content` を options なしで読み込むと失敗する問題の修正（PJR-5EN3）と、0.3.1（2026-10-29 公開）の rulebook 一覧のキャッシュ（PJR-SC8T）も含みます。`@specdojo/docs-site` は変更がないため 0.3.0 のままです。

### 利用者から見て動きが変わる点

この版に破壊的変更はありません。ただし、次の 2 点は既存の使い方で結果が変わります。

- schedule の strategy の `guided-pass`（草案作成）の approach が、`fully-guided` から `draft` に変わりました。既存の schedule を作り直すと、草案の段の plan が `draft` の雛形で作られます（PJR-3MY5・PJR-E45K）。
- `fully-guided` は、既存成果物の磨き込み専用になりました。参照するのは宣言された文書（rulebook・recipe・sample、`based_on`、個票の `入力`、カタログの `brief` など）だけで、template から本文を新しく作ることはしません。文脈から下書きを作る場合は `draft` を使います（PJR-3MY5）。

### 追加機能

- 本リポジトリの開発用に `node tools/lint-mermaid.mjs '<Markdown のパスまたは glob>'` を追加しました。docs-site と同じ Mermaid で、ブラウザを使わずに図の構文を検査し、エラーの文書・開始行・図の種類と未検査の件数を報告します。引数なしでは `docs/` 全体を検査します。本リポジトリでは `npm run lint:mermaid` として `npm run check` と commit 時の hook（変更した Markdown）に組み込みました（PJR-B5TY）。

- exec の親の検証に `lint-mermaid`（`npm run lint:mermaid`）を追加しました。`pipeline.parent_validations` に指定でき、利用するリポジトリに `lint:mermaid` script が必要です（PJR-B5TY）。

- プロダクトの作業ブランチ名を `repos[].branch_template` と `exec run --branch <repo>=<name>` で選べるようにしました。項目とブランチの対応を runner が記録し、再開・片付けに使います。別項目との名前の重なりは開始前に停止します。`integration_strategy: ff` は merge commit を作らず早送りだけで統合し、分岐した履歴では停止します。未設定時の名前と `merge`・`branch-only` の動作は従来どおりです（PJR-M1DH）。

- プロダクトリポジトリの `repos[].commit_subject_template` と `repos[].merge_message_template` で、register の exec が作る commit と merge commit の書式を選べるようにしました。8 種類の変数と空 scope の括弧除去に対応し、本文末尾の `Refs:` は常に付けます。未設定時の書式と SpecDojo の記帳は従来どおりです（PJR-Z7GX）。

- 個票に `commit_type` と `commit_scope` を追加し、`register add` / `update` に `--commit-type` と `--commit-scope` を追加しました。Conventional Commits の type・scope を個票ごとに指定でき、`update` では `-` で削除できます。未指定時は項目の type から既定の対応（`issue` は `fix`、`todo`・`change-request` は `feat` など）で解決し、`specdojo.config.json` の `projects.<project-id>.commit_types` や `repos[].commit_types` で対応を上書きできます（PJR-TC62）。

- `deliverable scaffold` に `--target <doc-id>` を追加しました。成果物を 1 つだけ指定して雛形を作成できます（`--dct` との併用は不可）。カタログにない成果物は `--target-path` と `--target-rulebook` を指定して作成できます。template のない rulebook でも最小構成の雛形を生成します（PJR-S23T）。

- 文脈を渡して成果物を作成する流れ（scaffold・文脈記入・`draft`・`fully-guided`・`finalize`）と、文脈の置き場所（成果物内の `_CONTEXT_:`、個票の `入力` / `--input`、カタログの `brief`）の使い分けを `exec-operation-guide` と `ryu-guide` にまとめました。あわせて `tsd-recipe` の「作成前に集める情報」に文脈の置き場所の対応を追加し、静的サイト向け TSD の技術選定を指示して作成する例を掲載しました（PJR-6A2B）。

- schedule に `draft` profile を追加しました。`strategy-planning` で `intent: draft-with-context` を宣言すると、雛形作成・文脈記入（human）→ draft → refine → review → finalize（human）を生成します。human は claim / complete で記録し、文脈記入用の result に雛形作成と `_CONTEXT_:` の案内を表示します（PJR-E45K）。

- `register add` / `update` に繰り返し指定できる `--input` を追加しました。対話で得た前提を個票の `入力` 節と event に記録し、register 経由の plan へ完了条件とは別に渡します。update は一覧置換、`--input -` は全削除です（PJR-6DD7）。

- 成果物内の文脈の目印 `_CONTEXT_:` を定めました。`draft` で反映した指示を result に記録し、`fully-guided` では未反映の指示を論点として残します。finalize の確認と文書 lint で残りを検出し、lint は `ready` で error、それ以外で warning とします（PJR-JRSY）。
- `draft` approach を追加しました。文脈で任された範囲を調べて下書きし、選定値を提案として示して出典と選定理由を記録します。register・schedule・plan で使えます（PJR-3MY5）。

- 成果物カタログ（dct）の成果物に `brief` を追加しました。成果物の外から継続して渡す前提（技術スタックや制約など）を記載でき、schedule の task の plan および register 経由の plan に「前提」として反映します。`brief` が無い場合は plan に載せません。複数成果物で共有する場合は YAML アンカーを利用できます（PJR-YKMA）。

### 変更

- `schedule-design-guide`・`xer-human-draft-template`・`plans-planning.ts` に残っていた雛形作成の案内を、成果物を 1 つだけ作成する `deliverable scaffold --project <project-id> --target <doc-id>` の形にそろえました。これに伴い、カタログ全体の未作成成果物も生成される旨の注意事項を案内から削除しました（PJR-73KT）。

- strategy の `guided-pass`（草案作成）の approach を `fully-guided` から `draft` に変更しました。型がそろった未作成成果物を、文脈の記入がなくても template から下書きできます。調査・選定の委任がない範囲は保留し、後続の refine で `fully-guided` による磨き込みを行います。既存 strategy へは再生成時に反映されます（PJR-E45K）。

- `@specdojo/docs-lint` の `_CONTEXT_:` の検出において、`status: ready` 以外の文書では warning ではなく情報（info）として報告するように変更しました。下書き時に `_CONTEXT_:` を残したまま実行しても `--frail` 付きの `npm run lint:fm` が失敗せず、親の検証を妨げません。`status: ready` の文書では従来どおり error として失敗させます（PJR-D0GB）。

- 配布するオーケストレーターの指示に、対話で得た前提・制約・委任範囲を `--input` で個票の `入力` へ記録し、完了条件と分ける扱いを書き足しました（PJR-6DD7）。

- `fully-guided` を既存成果物の磨き込み専用に整理しました。参照は宣言された文書だけとし、対象成果物の `based_on`、個票の `入力`、カタログの `brief` を参照範囲に加えました。`入力`・`brief` の差し込み口は、値が無ければ「なし」と表示します（PJR-3MY5）。

### 不具合修正

- `specdojo-tmux.sh.sample` の `find_container` で、ラベル `devcontainer.local_folder` が一致するコンテナが見つからない場合に `vsc-` で始まる別のコンテナへ誤って接続していた問題を修正しました。ラベルの一致するコンテナだけを検索対象とし、見つからない場合は `devcontainer up` を呼び出して起動するようにしました。あわせて `docker exec` の前にコンテナ内の作業ディレクトリの存在を確認し、存在しない場合は明示的なメッセージで停止するようにしました（PJR-P9ZC）。

- `decision`・`note`・`epic` など `入力` の章がない種類の個票へ `--input` を指定した際に、末尾に番号のない `## 入力` が追加されて章番号の連続性規約に違反していた問題を修正しました。最初の章の直後に `## 2. 入力` として挿入し、以降の章番号を 1 つずつ繰り下げます。既存の個票に番号のない `## 入力` がある場合も、同様に番号付きの章として適切な位置へ移動します（PJR-790T）。

- `deliverable scaffold` の一括生成と `--target` において、template のない rulebook の最小の雛形の `type` を rulebook の frontmatter で宣言された `deliverable_type` に合わせるように修正しました（未宣言時は従来どおり `project`）。これにより、template のない rulebook を指定して生成した雛形が docs-lint の `frontmatter-deliverable-type` で警告にならず、コミット時ガードを通過します（PJR-YKYK）。

- `@specdojo/docs-lint` の Markdown / YAML frontmatter 検証において、rulebook 一覧の生成をプロセス内でワークスペースごとに 1 回だけ行いキャッシュするように修正しました。remark のファイルごとのプラグイン読み込みで rulebook 一覧が毎回再生成されて `lint:fm` が著しく低速化していた問題を解消します。本修正は `@specdojo/docs-lint` 0.3.1 で公開済みです（PJR-SC8T）。

- `@specdojo/docs-lint` の `remark/md-content` を options なしで読み込んだ場合に `TypeError` で失敗する問題を修正しました。options が渡されないときは空の options として扱い、`schemas` は空、`workspaceRoot` は `process.cwd()` として動作します。これにより options なしでも `_CONTEXT_:` の検出が動作します（PJR-5EN3）。

## [0.5.0] - 2026-10-29

同梱パッケージは `@specdojo/docs-lint` 0.3.0 と `@specdojo/docs-site` 0.3.0 を同時に公開します。docs-lint 0.3.0 は、rulebook の `deliverable_type` と成果物の `type` の照合、YAML 成果物の旧 type のエラー化（下記の破壊的変更の PJR-484B・PJR-0D0T）を含みます。下記の移行手順の検査には docs-lint 0.3.0 が必要です。docs-site 0.3.0 は、生成物の `.vitepress/` への集約（PJR-9ZN5）と、Mermaid の構文エラーで生成を止めない変更（PJR-N9JC）を含みます。

### 破壊的変更

成果物の `type` を rulebook の宣言と照合するようにし、宣言と違う値や旧値は移行期間なしでエラーになります。次の順で移行してください。詳細は下記の各項目を参照してください。

1. `specdojo` を 0.5.0、`@specdojo/docs-lint` を 0.3.0 に更新する（docs-site を使う場合は `@specdojo/docs-site` も 0.3.0 に更新する）。
2. eject した rulebook に `specdojo.deliverable_type` を追加する。
3. Markdown 成果物・sample・テンプレートの生成物 Frontmatter の `type` を宣言値に書き換え、`lint:fm` を通す。
4. YAML 成果物の旧 type（`domain` / `command` / `message`）を置き換え、`validate:schema:yaml` を通す。
5. `specdojo yaml-pages build` で表示ページを再生成する。

- 成果物の `type` に `requirement`（機能・非機能要件・受入基準）と `glossary`（用語集）を追加し、`project` はプロジェクトの管理文書に限定しました。各 rulebook の `specdojo.deliverable_type` を必須とし、Markdown 成果物・sample・テンプレートの生成物 Frontmatter と `lint:fm` で照合します（PJR-484B）。
- 既存の rulebook には、扱う成果物の `type` を `specdojo.deliverable_type` として追加してください。次に、その rulebook を参照する成果物・sample の `specdojo.type` と、テンプレートの `specdojo.frontmatter_template.specdojo.type` を宣言値に書き換えてください。テンプレート自身の `specdojo.type` は `template` のままにします。`lint:fm` を実行し、エラーに表示される宣言値にそろえてください。移行期間は設けず、従来の `project` や `sample` も宣言と違えばエラーにします。
- YAML 成果物も rulebook の宣言と照合します（PJR-0D0T）。既存の bdd は `type: domain` を `data`、ifx-cmd は `command` を `api`、ifx-msg の `x-spec-meta.type` は `message` を `api` に変更してください。gl には `type: glossary` と `rulebook: specdojo:gl-rulebook` を追加し、OpenAPI / AsyncAPI の `x-spec-meta` と IF 一覧にも対応する `rulebook` を記載してください。YAML テンプレートの `metadata_template.type` も宣言値に合わせ、自身の `type: template` は維持します。`npm run validate:schema:yaml` を実行し、エラーに示された置き換え先へ修正してください。旧値は即時エラーとなり、`specdojo-schema: none` / `validate=false` でもメタ情報は検証します。最後に `specdojo yaml-pages build` で表示ページを再生成してください。表示ページは元 YAML の `type` を引き継ぎます。

### 追加機能

- `repos[].integration_strategy` に `branch-only` を指定すると、プロダクトをローカルで merge せず、commit 済みの exec branch を残してプロダクト側の PR レビューへ渡せるようにしました。既定は従来どおり `merge` です。成功後は worktree を撤去し、プロジェクト側は `review` へ進んで result に未統合・branch 名・trace key を記録します。push と PR 作成は行いません（PJR-EXH2）。

- register の子 todo からカタログの判定・生成を行う `catalog-planning` と、scope・intent の宣言から strategy・track を生成する `strategy-planning` を追加しました。対象は `domain:<domain>` / `track:<track>` で指定します。`timeline build` と strategy 生成は、カタログ作成 todo の完了から `catalog_status` を導き、手書き計画との差を警告します（PJR-WAGY）。

- register に track ごとの仕事を管理する `epic` type と個票テンプレートを追加しました。`add` / `update --track` で担当 track を記録・検証し、`--from` でつないだ子項目と状態を epic 別ビューに表示します。epic 自体は `exec run --register`・filter・夜間 queue の実行対象から外し、完了は子項目と schedule を材料に人が判断します（PJR-B4Y4）。

- 登録項目の実行順序を `depends_on` と `register add` / `update --depends-on` で指定できるようにしました。参照先・自己参照・循環を検証し、先行項目が `done` / `decided` になるまで直接実行を停止、sweep・夜間 queue を理由付きでスキップします。一覧の依存列と後続項目の逆引きビューも追加しました（PJR-6RVJ）。

### 変更

- 配布するオーケストレーターの指示（`templates/` の各環境向け）の type の表に `epic` を加え、track を指定して起票し、子 todo へ分解し、epic 自体は実行しない扱いを書き足しました。
- 配布するオーケストレーターの指示に、`--depends-on` で順番のある項目の先行を記録し、`--from` の由来とは区別する扱いを書き足しました。
- `@specdojo/docs-site` が生成するファイルを `.vitepress/` の下にまとめました。Mermaid の SVG と manifest は `.vitepress/mermaid/`、kata のステージングは `.vitepress/kata-staging/` に出力し、ビルド結果には SVG だけを含めます。利用者の `public/` は変更しません。package 同梱の文書は `/ja/specdojo/...` で公開し、eject 済みの文書は利用リポジトリ側を優先します。`config init` が生成する `.gitignore` に `/.vitepress/dist/`・`/.vitepress/cache/`・`/.vitepress/mermaid/`・`/.vitepress/kata-staging/` を追加しました。旧配置の `public/mermaid/` と `specdojo-kata-staging/` は自動では削除しないため、不要になったら削除してください（PJR-9ZN5）。
- 技術領域別の TSD を作成する `specdojo:tsd-recipe` を追加し、`tsd-rulebook` から参照するようにしました。一冊・分冊の判断、採用値と未決事項の整理、段階的な動作確認、秘密情報の扱いを作業順に辿れます（PJR-05GN）。
- `specdojo:tsd-sample` を新しい `tsd-rulebook` に合わせて見直しました。駄菓子屋きぬや販売管理システムのデータベース詳細定義（PostgreSQL / Prisma）を題材とし、対象環境・前提条件、採用設定、導入手順、動作確認、制約・トラブルシュートを満たす完成例に再構成しました（PJR-EVAE）。
- `specdojo:tsd-index-sample` を新しい `tsd-index-rulebook` に合わせて見直しました。技術スタック一覧に版・正本と適用範囲の列を設け、開発・検証・文書化・運用の技術区分と必須・任意の区別を追加し、詳細 TSD サンプルへのリンクを整備しました（PJR-9SXH）。
- sample の `type` は見本にする成果物の種類とし、sample の識別は `id` とファイル名の `-sample` で行う原則を明文化しました。同梱 sample 5 件の `type` を揃え、既存の `type: sample` は互換性のためスキーマで許容します（PJR-XSM8）。

### 不具合修正

- markdownlint の設定がない利用リポジトリで、result の commit 前検査が日本語の長い行（MD013）を拒否する問題を修正しました。設定がない場合は SpecDojo の基本規則を使い、既存設定は優先します。通常の `init` と `config init` は不足する `.markdownlint.yaml` を上書きせずに生成します（PJR-0QW0）。
- plan に展開する grade の finding の `anchor` と本文を、バッククォートを含む場合も壊れないインラインコードで囲むようにしました。引用元に Markdown リンクがあっても、生成した plan が `validate:history-links` に失敗しません（PJR-H988）。
- `@specdojo/docs-site` の Mermaid 図に構文エラーがあっても、`dev` は対象文書とエラーを警告してほかの図とページの生成を続けるようにしました。`build` と `mermaid` は全図を処理し、失敗した図をまとめて報告してから失敗します。失敗した図の SVG を cache に残さず、修正後の変更検知で再生成します（PJR-N9JC）。
- `register add` / `update` の `sample-maintenance` が成果物の `type` を持つ sample を拒否する問題を修正しました。索引で対象を解決し、`id` の末尾 `-sample` で判定します（PJR-XSM8）。
- `project.repos` の文書の grade 結果を `results/<repo 名>/<文書 ID>.yaml` に分離し、別リポジトリの同じ ID による上書きと前回結果の誤参照を修正しました。plan・apply・run の再開・dashboard なども同じ配置を使い、本リポジトリの既存結果の保存先は維持します（PJR-8NWR）。

## [0.4.7] - 2026-10-26

### 追加機能

- カタログのない project でも、既存文書の索引・frontmatter、または個票の `--target-path`・`--target-rulebook` から成果物の approach plan を作れるようにしました。`fully-guided` などの kata 不足は起票時に検証し、`bootstrap` の未作成 kata と `finalize` 系の個票からのチェック表にも対応します。`cross-deliverable-dedup` は引き続きカタログが必要です（PJR-6WQY）。

- `projects.<id>.run.parent_validations_exclude` で、共有 `exec-defaults.yaml` の親検証から ID と実行先が一致する検証を project ごとに除外できるようにしました。除外後に既存の `parent_validations` を追記し、指定のない project の検証は維持します。未知の ID、共有一覧にない組の除外、重複する組は agent 起動前にエラーになります（PJR-P14M）。

- npm package に `specdojo grade run` を追加しました。文書の選択、評価 plan、名簿に基づく agent 実行、marker の機械変換とサイドカー反映を単段で実行し、同じ `--run-id` で未完了の文書だけを再開します。`--by` の別名は実体名で記録し、`--dry-run` で選択と actor を確認できます（PJR-K87Y）。

### 不具合修正

- review 前の grade を CLI 本体で実行し、開発用の `tools/grade/run-per-document.sh` への依存を解消しました。宣言済み `project.repos` の相対パスを grade で扱い、grade 結果・完了条件サイドカーを worktree 分岐前の checkpoint に含めます。`exec scaffold --project` の共通観点を `defaults/` から解決し、観点未設定時は同梱定義を使います。review plan の完了条件表を MD060 に適合させました（PJR-K87Y）。
- OpenCode の scaffold でローカル Ollama の接続・モデル設定を含む `opencode.json`（provider: `ollama-local`）をリポジトリ直下に配置するようにしました。配布する名簿の雛形・agent 定義・接続設定のモデル指定を整合させ、Gemma および Qwen は文脈長 64k を確保するローカル派生タグ（`*-mlx-work-64k`）を標準としました。派生タグ作成手順、接続先設定手順、既存環境の修正手順を OpenCode テンプレートの README および設定ガイドに追記しました（PJR-MB92）。
- `devcontainer scaffold` で生成する `devcontainer.json` の雛形に `shutdownAction: "none"` を追加し、VS Code などのクライアント切断時にコンテナが停止しないようにしました。既存環境の修正手順を常時稼働ホスト運用ガイドに追記しました（PJR-TVGA）。

## [0.4.6] - 2026-10-25

### 追加機能

- `init --slidev` と `config scaffold --slidev` で、Slidev 本体・Prettier plugin と kata 用の整形・markdownlint 除外設定を追加できるようにしました。既存設定・依存は保持し、追加内容を表示します。`init` の Dev Container preset が `full` の場合は Slidev 導入を既定で選び、`--no-slidev` で解除できます。`full` の VS Code 拡張に `antfu.slidev` を追加しました（PJR-84F7）。

### 変更

- 同梱のオーケストレーターの本文で、register の完了条件の記録の書き先を「個票の対応結果」と報告の `handoff` にし、close の前に result だけでなく個票の対応結果も確かめるようにしました（PJR-R1FB）。
- `specdojo init --exec` が書く agent の名簿の雛形を、GPT-6 の系統と normal・expert の 2 段にそろえました。codex の normal は `gpt-6-luna` の `luna-executor`・`luna-review-executor`・`luna-reporter`、expert は `gpt-6.1-sol` の `sol-executor`・`sol-review-executor` です。claude には expert の `opus-executor`・`opus-review-executor` を加えました。別名 `claude-expert-executor`・`claude-expert-review-executor`・`codex-expert-executor`・`codex-expert-review-executor` を加え、`codex-executor` などの既存の別名は `luna-*` を指します。振り分けの表（`routing`）は hard を expert の別名、medium と easy と reporter を normal の別名にします。`init` と `config scaffold` が加える codex の起動スクリプトは `orch:sol`（`gpt-6.1-sol`）と `orch:luna`（`gpt-6-luna`）になり、`orch:terra` は作りません（PJR-9482）。
- 配布する `templates/codex/agents/*.toml` のモデルを名簿の雛形と同じ GPT-6 の系統へ引き上げました。`codex-executor`・`codex-review-executor` は `gpt-6-luna`（`medium`）、`codex-expert-executor`・`codex-expert-review-executor` は `gpt-6.1-sol`（`high`）、`specdojo-orchestrator` は `gpt-6.1-sol`（`medium`）です。既存の `.codex/agents/*.toml` は上書きされないため、移行する場合は `specdojo config scaffold --provider codex --force` で再配置するか、各ファイルの `model` を手動で書き換えます（PJR-EVAQ）。
- 既存の `.specdojo/agent-members.yaml`・`.specdojo/exec-defaults.yaml`・`package.json` は書き換えません。新しい名前へそろえる場合は、名簿の `terra-*` を `luna-*`（`model: gpt-6-luna`）へ、`sol-*` の `model` を `gpt-6.1-sol` へ変え、`aliases` の向き先を合わせます。`package.json` の `orch:terra` は `orch:luna`（`-m gpt-6-luna`）へ、`orch:sol` は `-m gpt-6.1-sol` へ手で直します。手順は exec 設定ガイドの `agent の名簿の 2 段構成と移行` にあります。

### 不具合修正

- 登録簿に項目が 1 件もないとき、`register build` が生成する担当者別と状態別の派生ビューの空の章で空行が連続し、markdownlint の `MD012` に当たる問題を直しました。項目のない章には「該当なし」を書きます。項目がある場合の生成物は変わりません（PJR-ZG0A）。
- `init --lefthook` と `config scaffold --lefthook` の基本設定を `.markdownlintrc` に変更し、これを読み込む `.markdownlint-cli2.yaml` も生成するようにしました。VS Code で CLI2 のファイル別 overrides が効き、`--slidev` は kata の glob に Slidev 用の規則を当てます。commit hook と result 検査は markdownlint-cli を使い続けます。既存設定は保持し、追加例と移行手順を案内します（PJR-50YH）。
- executor の報告に省略可能な `completion_status`（`complete` / `incomplete`）を追加しました。未完了を申告した register 項目は終了コード 0 でも `waiting` となり、理由と残作業、worktree を保持して統合を止めます。`--resume --resume-from executor` で再開でき、欄のない既存報告は従来どおり扱います（PJR-XTE6）。
- `kata list`・`kata status` の kata 候補と `kata eject` の ID 選択を `.md`・`.mdx`・`.yaml`・`.yml`・`.json` にそろえ、同名 CSS などを別の kata として扱わないようにしました。`kata eject`・`kata install --all` は同名の付属ファイルと同名ディレクトリ内の画像などもコピーし、`--dry-run`・`--force` をファイルごとに適用します。付属ファイルだけの差分も親 kata の `modified` に含めます（PJR-6HS2）。
- `register update` で approach・target・source を変更しない場合、記録済みの組み合わせを再検証しないようにしました。authoring の kata が作成された後も、担当・期限・優先度などの更新を続けられます。approach 関連の値を変更する場合と `register add` では従来どおり検証します（PJR-JJBY）。
- executor の報告に省略可能な `handoff`（申し送り）を追加し、reporter の処理後に runner が edit result の申し送りへ確実に転記するようにしました。register の plan も、result への記載を求める完了条件を個票の対応結果と報告の `handoff` に記録するようにしました。`handoff` のない既存の報告も引き続き受け付けます（PJR-R1FB）。
- `external_projects` で SpecDojo 自身のリポジトリへ起票できるようにしました。相手に `node_modules/.bin/specdojo` がなく、`package.json` の `name` が `specdojo` の場合は `node <相手>/dist/specdojo.js` を使います。未ビルドの場合は `npm run build` を案内して停止します（PJR-PM2R）。
- 着手の checkpoint・待ち状態の記帳・統合の commit が hook で失敗したとき、空白を含む step 名（`lint Markdown documentation` など）でも、成功した Prettier の step ではなく、失敗印の付いた step と最初の error の行を要約するようにしました。checkpoint の失敗要約を補足説明より前に置き、`block_reason` にも原因を残します（PJR-68KR）。
- owner の role に当てはまるレビュー観点がないとき（カタログや `pm-roles.yaml`・`pm-review-viewpoints.yaml` がない project など）、edit plan のレビュー観点の欄を `_MISSING_` だけの段落ではなく箇条書きの 1 項目（`- _MISSING_`）にしました。`rulebook-maintenance` などの kata の見直しの plan が、着手の checkpoint の commit で hook の markdownlint（MD036）に止められていました（PJR-SS72）。

## [0.4.5] - 2026-10-24

### 追加機能

- kata authoring の手本を `register add` / `register update` の繰り返し可能な `--source` で指定できるようにしました。文書索引の doc id、プロジェクトリポジトリのファイル・ディレクトリ・glob、`repos` で宣言したプロダクトリポジトリの `<repo>:<path>` を使え、カタログがない project でも authoring plan を生成できます（PJR-ZV60）。

## [0.4.4] - 2026-10-24

### 変更

- 利用者が作る kata の配置を `docs/ja/kata/<種類>s/` から `docs/ja/specdojo/<種類>s/<kata_authority>/` へ変更しました。0.4.4 のあいだは旧配置も警告付きで読み、新旧に同じ ID がある場合は新配置を優先します（PJR-EKRW）。

### 不具合修正

- `init --catalog small` が生成する、成果物がまだない領域の空の `groups` を `catalog build`・`catalog validate`・`specdojo build` が受理するようにしました。`groups` の省略や配列以外の値は引き続きエラーにします（PJR-C95G）。
- `register build` が生成する登録簿一覧・派生ビュー・PM ログで、自由記述セルの素の HTTP(S) URL を autolink にするようにしました。全角の括弧や句読点、半角の閉じ括弧は URL の外へ残し、既存の autolink・Markdown link・コードスパンは保持するため、markdownlint（MD034）で止まりません（PJR-4J4A）。
- 同梱のオーケストレーターの本文の冒頭に、この文書そのものが指示の全体であり、同じ名前の Skill や agent の定義のファイルを別に探さないことを加えました。codex で起動したときに、存在しない `SKILL.md` を読もうとして警告が出ていました（PJR-YYSD）。

## [0.4.3] - 2026-10-23

### 追加機能

- 既存成果物を手本に kata だけを新規作成する `rulebook-authoring` / `recipe-authoring` / `sample-authoring` / `template-authoring` approach を追加しました。利用者の kata はリポジトリ単位の `kata_authority` と `docs/ja/kata/` 配置で同梱 kata から分離し、手本の未決参照は同じ実行で新しい ID へ更新します（PJR-CT6G）。
- Dev Container の preset に、provider の CLI と最低限だけを入れる `minimal` と、推奨構成に開発ツール・Ollama 接続・cron を加える `full` を追加しました。`specdojo init` では `minimal` / `recommended` / `full` を選択でき、既定は従来どおり `recommended`、従来の `none` は `minimal` の別名として利用できます（PJR-47S6）。
- Dev Container の推奨 preset に GitHub CLI（`gh`）を加え、コンテナ内で行ったログインをリポジトリ別の名前付き volume に保存するようにしました。ホストの認証情報はマウントせず、自動ログインもしません。共有された認証を agent が使ってリモートを書き換えないよう、Claude Code・Codex・OpenCode・Antigravity の配布権限では `git push` と `gh` の書き込みを拒否します。pipeline executor と reporter は全 `gh` を拒否し、Claude Code と OpenCode の対話型オーケストレーターだけは専用権限で読み取りを許可します（PJR-ZH7Q）。
- `specdojo.config.json` の `external_projects` で別リポジトリの project を別名付きで宣言し、`register add --project <別名> --commit` から相手にインストールされた SpecDojo へ起票を委譲できるようにしました。`--from <別名>:PJR-XXXX` は相手の実 project ID へ変換し、`orchestrator launch` は宣言した外部リポジトリにも編集許可を付けます（PJR-5B42）。

### 変更

- ドキュメントサイトの Mermaid 12 で既定のレイアウトを Dagre から ELK へ切り替え、複雑な図を層状・直角配線で描くようにしました。日本語と絵文字のフォントを描画環境へ揃え、図中の絵文字が欠けないようにしました。文書編集ガイドには、辺が多い図の分割、中心へ矢印を集める `architecture` 図、格子状に並べる `block` 図の書き方を追加しました（PJR-QF45）。

### 文書

- Quick Start ガイドを register のユースケース別の実行例を中心に組み替え、`difficulty` と approach、統合後 review、夜間実行、再開、別 project への起票を「こんなとき」「チャットでの頼み方」「コマンド」の順で追加しました。成果物カタログ、Schedule、worktree、routine は発展手順として後段にまとめました（PJR-98SQ）。

## [0.4.2] - 2026-10-22

### 追加機能

- `specdojo init --lefthook` と `specdojo config scaffold --lefthook` で、利用リポジトリ向けの `lefthook.yml`、SpecDojo 文書向けの markdownlint 設定と agent 定義の除外、依存なしの入口スクリプトを生成できるようにしました。pre-commit は staged の Markdown・YAML に対する Prettier、Markdown に対する markdownlint、設定済みパスの変更に対する `register build`・`catalog validate` を実行します。既存ファイル・npm script・依存は上書きせず、package への追加内容を先に表示します（PJR-7H7N）。
- 別 project の作業ツリーから `register add --project <project-id> --commit` を実行し、対象 project の統合ブランチへ直接起票できるようにしました。統合ブランチは project の `integration_branch` で指定でき、省略時は `project/<project-id>/develop` です。project 修飾した `--from` は参照先 project の統合ブランチから存在を確認します（PJR-W93C）。

### 変更

- ドキュメントサイトでは exec の plan / result をページ生成の対象から外し、実行記録一覧などからのリンクを GitHub 上の正本へ置き換えるようにしました。元の実行記録と dead link 検査は維持したまま、ページ数とビルド時のメモリ使用量を削減します（PJR-98P8）。
- `templates/init-agent-members.yaml` で配布する OpenCode の `gemma-reporter` の既定モデルを 26b（`ollama-local/gemma4:26b`）にし、`gemma-executor`・`gemma-review-executor` および対話型オーケストレーターのモデル名からローカル固有のタグ（`-mlx-work-64k`）を除いて利用者が `ollama pull` で取得できるタグ名（`ollama-local/gemma4:31b`）に改めました。また `templates/opencode/README.md` に文脈長拡張のための Modelfile 手順と既存名簿の書き換え案内を追記しました（PJR-2ASZ）。

### 不具合修正

- plan / result の stem、アーカイブ済み plan、実行 event の乱数部分を2バイトから4バイトへ広げ、同じ slug・UTC秒・乱数が重複した場合は連番で別名にするようにしました。event は排他的な新規作成で既存履歴を上書きせず、旧形式の plan 名も引き続き読み取れます（PJR-CNNT）。
- `templates/lefthook/tools/specdojo-pre-commit.mjs` で、commit したファイルが `.markdownlintignore` や `.prettierignore` で除外されて検査対象がなくなった場合に、markdownlint や Prettier を呼ばずに成功で終えるようにしました。除外ファイルのみを commit したときに markdownlint の使い方の説明（Usage）が出力される問題を解消します（PJR-62T2）。
- `register build` が生成する登録簿一覧・派生ビュー・PM ログで、自由記述セルのアスタリスクとアンダースコアをエスケープするようにしました。既存のコードスパンとエスケープ済みの記号は保持し、`orch:*` のような記述が複数ある場合も markdownlint（MD037）で止まりません（PJR-6SQH）。

### 文書

- `templates/opencode/README.md` に、Mac の Apple シリコン向けに Ollama の公式 mlx 版（`gemma4:26b-mlx`・`gemma4:31b-mlx`）を利用する場合の指定方法と Modelfile での文脈拡張の案内を追記しました（PJR-STB4）。

## [0.4.1] - 2026-10-21

### 追加機能

- `.specdojo/specdojo.config.json` の `projects.<id>.run.parent_validations` で、共有 `exec-defaults.yaml` の `pipeline.parent_validations` に project 固有の親検証を追加できるようにしました。`{ id, repo }` も指定でき、プロダクトリポジトリを持つ project だけに検証を加えても、同じ defaults を使うほかの project には影響しません（PJR-HE9R）。
- `specdojo config scaffold --workspace` で、`repos` の設定から VS Code のマルチルートワークスペース（`<project-id>.code-workspace`）を生成できるようにしました。プロジェクトリポジトリ自身と `repos` で宣言された各プロダクトリポジトリを `folders` に宣言順で並べ、別リポジトリ構成でも 1 つのウィンドウで開発できます。`--project` で対象 project を指定でき（省略時は `current_project`）、既存のワークスペースファイルは `--force` を指定しない限り上書きしません（PJR-87XS）。
- `exec run --register --worktree` に、プロダクトリポジトリの統合先を run ごとに上書きする繰り返し可能な `--integration-branch <repo>=<branch>` を追加しました。指定は `repos[].integration_branch` より優先し、指定がなければ従来どおり設定値または現在のブランチを使います。並列実行では各 item run に適用し、再開時は checkpoint に保存した値を再利用して途中変更を拒否します（PJR-XRAB）。
- register 個票に `difficulty`（`hard` / `medium` / `easy`）を追加し、`exec-defaults.yaml` の `routing` で難易度ごとの executor・reporter・rate limit 対応・fallback を選べるようにしました。`exec run --register` と夜間 orchestrator が同じ表を使い、CLI 指定は表より優先し、難易度または表がない既存個票は従来の `priority` 自動選択を維持します。`specdojo init --exec` も選択した provider に合う表を生成します（PJR-5HYP）。

- `devcontainer scaffold --preset recommended` を追加しました。端末版 Emacs と Vim、tmux、SpecDojo の文書作業向け VS Code 拡張・保存時整形・YAML schema 関連付けをまとめて設定し、同じ拡張を `.vscode/extensions.json` にも推薦します。個別の `--editor`・`--tmux` と併用でき、既存のエディタ設定は上書きしません。`specdojo init` では Dev Container を選んだ場合だけ推奨 preset の利用を質問し、`--yes --devcontainer` では利用します（PJR-EN6M）。

- 親 runner の検証（`pipeline.parent_validations`）の固定許可リストに `build`（`npm run build`）と `format-check`（`npm run format:check`）を追加しました。別リポジトリ構成などでプロダクトリポジトリのビルドと整形の検証を親 runner に委譲できます（PJR-NS8Y）。
- `exec run --register --post-review`（または `exec-defaults.yaml` の `register_post_review: true`）で、統合の後に review の agent が完了条件・result・差分・検証の結果を照らして判定するようにしました。`complete`・`complete-with-findings` なら todo と issue を close し、`incomplete` なら `waiting` に戻します。decision と question、SpecDojo 自身のコードを変えた項目は自動では close しません（PJR-T46Y）。
- `register update --autopilot approved` で夜間に流してよい個票に印を付け、`specdojo orchestrator night` が印のある `open` の todo と issue だけを、worktree・統合後の review・並行で流すようにしました。1 晩の件数・並行数・連続した失敗での停止・rate limit のときの切り替えを指定でき、close したもの・`waiting` に戻したもの・新しく起票した承認待ちを朝の報告にまとめます（PJR-6DHY）。

### 変更

- `specdojo init` と `config scaffold` が追加するオーケストレーター起動スクリプトをモデルの系統名へ揃えました。Codex は `orch:sol`（`gpt-5.6-sol`）と `orch:terra`（`gpt-5.6-terra`）、Antigravity は `orch:flash`（`gemini-3.8-flash-high`）を追加し、旧 `orch:codex`・`orch:agy` は作りません。既存の `package.json` のスクリプトは上書き・削除しないため、scaffold の再実行後に新しい名前で起動を確認してから旧スクリプトを手動で削除してください。Claude Code と、利用環境ごとにモデルが異なる OpenCode の名前は変わりません（PJR-16S0）。
- 同梱のオーケストレーターの本文に、承認の聞き方（コマンドではなく、何をするか・中身・影響を日本語で示す）、実行の運び方、close の前の確かめ方、止まったときの対処の表、完了条件の書き方、agent の選び方を加えました（PJR-C50G）。

### 不具合修正

- `register` の `--by` を人・agent の名簿と予約 actor の一覧に照合し、agent alias は実体名へ解決して event に記録するようにしました。未知の名前や `PO` などの Role code は書き込み前に拒否し、省略時は予約 actor の `SpecDojo` を使います。対話型オーケストレーターの名前は `specdojo-orchestrator` に統一しました（PJR-3K1X）。
- exec の result へ executor / reporter の自由記述を描くとき、アスタリスクやアンダースコアを含む ASCII トークンをコードの書式にして、Markdown の強調と誤解釈されないようにしました。既にコードの書式で囲まれた部分は保持します。検証の適用外理由に `*.yaml` と `*.yml` を並べても markdownlint（MD037）で統合前に止まりません（PJR-A6PV）。
- ローカル LLM や provider API へ接続できず、`Cannot connect to API`・`ECONNREFUSED` などで指名した executor / reporter が失敗した場合に、`--fallback-executor-by` / `--fallback-reporter-by` で指定した agent へ切り替えるようにしました。接続不能の文言は provider ごとの `connection_error_detection` で設定し、`--on-rate-limit` の値とは独立して1回だけ fallback します。切替履歴は rate limit と同じく pipeline state・evidence・result に記録します（PJR-DKD8）。
- devcontainer の scaffold で生成する `post-create.sh` で、volume のマウント先の親（`~/.local`・`~/.local/share`・`~/.config`）の所有者をコンテナの利用者へ戻し、`~/.local/bin` を作成して `PATH` に加えるようにしました。Docker が親ディレクトリを root 所有で作成した環境でも Claude Code などのインストーラが失敗しないようにします。また、常時稼働ホスト接続サンプル `specdojo-tmux.sh.sample` の `docker exec` に `-u` で利用者（`devcontainer.json` の `remoteUser`、既定は `node`）を渡し、コンテナの既定の root で入らないようにしました（PJR-GHBP）。
- devcontainer の scaffold で生成する `devcontainer.json` に `remoteEnv` を設定し、`/home/<remoteUser>/.local/bin`（既定は `/home/node/.local/bin`）を `PATH` の先頭に追加するようにしました。コンテナ作成後に開く端末や VS Code のターミナルで `~/.local/bin` が `PATH` に入らず、Claude Code などの CLI が見つからない問題を解消します。常時稼働ホスト運用ガイドに既存環境の修正手順を追記しました（PJR-5JRJ）。
- 常時稼働ホスト接続サンプル `specdojo-tmux.sh.sample` で、`node_bin_dir` を設けて `/opt/homebrew/bin`・`/usr/local/bin` とともに既定で `PATH` の先頭へ追加し、冒頭コメントに `dirname "$(command -v devcontainer)"` による確かめ方と Homebrew・nvm・mise の例を記載しました。また、`devcontainer` と `docker` が見つからない際のエラー案内にその時点の `PATH` と置き場所の確かめ方を表示し、`ssh-config.sample` と常時稼働ホスト運用ガイドに `RemoteCommand` では端末の `PATH` 設定が読み込まれない注意と `ssh <host> 'command -v devcontainer'` による確認方法を記載しました（PJR-EJ4F）。

- `validate:schema:file`・Prettier・markdownlint の `not_applicable` を、script や依存 package の有無だけでなく executor が変更したファイルの種類も含めて判定するようにしました。対象種類の変更がない run は適用外として受理し、対象変更がある run の誤申告は従来どおり拒否します（PJR-8WBN）。
- executor が親検証と同じコマンドを `not_applicable` または `not_run` と報告しても、同じリポジトリで親 runner が実行した結果を正とするようにしました。親検証が成功している run が executor の重複報告によって `waiting` で止まる問題を解消し、親検証でない誤った `not_applicable` は従来どおり拒否します（PJR-7AW0）。
- exec の雛形を展開するときに、2 行以上続く空行を 1 行にまとめるようにしました。夜間の承認の印（autopilot）がない個票の register の plan では制約の段落が空に展開されて空行が重なり、plan を commit する hook の markdownlint（MD012）で `exec run --register` が止まっていました。agent の Job の plan や保守系の plan など、ほかの雛形で段落が空に展開される場合も同じくまとめます（PJR-283N）。
- runner の git の操作が `.git/index.lock` の取り合い（`Unable to create '...index.lock': File exists`、日本語のメッセージを含む）で失敗した場合のやり直しを、合計 0.75 秒ほどから 1.5 秒間隔で最大 10 回へ広げ、やり直すたびに警告を出すようにしました。並行の run の統合や記帳と重なっただけで統合が止まり run が `waiting` になる問題を減らします。上限に達した場合は従来どおり失敗として報告し、残っていたロックのファイルのパスをメッセージの先頭に含めます。ロックのファイルは消しません（PJR-G90K）。
- result（edit・review・post-review）で reporter が返した文を箇条書きに描くとき、文の先頭の `1.`・`1)`・`-` などのリスト記号を外すようにしました。review の agent が判断の根拠に自分で番号を付けると `- 1. ...` が入れ子の番号付きリストになり、post-review の記帳の commit が hook の markdownlint（MD029）で失敗して、close の記帳が作業ツリーに残っていました（PJR-0EFN）。
- commit の失敗を hook の出力から要約するとき、最初に出力された step ではなく、lefthook の summary で失敗の印が付いた step と、その出力のうち error を含む最初の行を報告するようにしました。post-review の記帳の commit が失敗したときは、失敗した hook の名前・最初のエラーの行・作業ツリーに残った記帳のファイル・hook の全出力のログ（`post-review-commit.log`）を runner のログに出します（PJR-0EFN）。
- `not_applicable` の判定で、プロダクトリポジトリを `$SPECDOJO_REPO_<NAME>`・`${SPECDOJO_REPO_<NAME>}` で指すコマンドを、そのリポジトリのコマンドとして扱うようにしました（PJR-E412）。

### 文書

- README・ドキュメントサイトのトップ・全体概要ガイド・遂行の技活用ガイドで、呼び方の表記を「Spec道（仕様道）の道場」に揃えました（PJR-EVAX）。
- Quick Start ガイドの導入手順で、Dev Container を作成し推奨 preset（tmux・Emacs・Vim・推奨の VS Code 拡張と設定・`.vscode/extensions.json`）を適用する対話例と、`devcontainer scaffold --preset recommended` の例に揃えました。コンテナを開く方法や、Dev Container を使わずに進める手順、`init --yes --devcontainer` で推奨 preset が入る説明も補記しました（PJR-SVHF）。
- README の「会話で操作する」の例で、オーケストレーターの発言をコマンドの提示から、何をするか・中身・影響を日本語で示して承認を求める形に改めました。コマンドは既定では見せず求めたときに見せる説明に合わせました（PJR-7P27）。

## [0.4.0] - 2026-10-18

同梱パッケージは `@specdojo/docs-lint` 0.2.1 を同時に公開します。docs-lint は 0.2.0 以降の変更（js-yaml の 5.4.3 への更新。引用符なしの日付と merge key は 4 系と同じ規則で読み込みます。PJR-RCVS）を含みます。`@specdojo/docs-site` は、この版では公開しません。

### 追加機能

- devcontainer の scaffold（`specdojo init --devcontainer` を含む）で、常時稼働ホスト接続用のサンプルスクリプト（`specdojo-tmux.sh.sample`）と接続元 SSH 設定サンプル（`ssh-config.sample`）を `.devcontainer/remote-host/` に生成するようにしました。`devcontainer.json` に設定された公開ポート（`appPort`・`forwardPorts`）に応じた `LocalForward` も含め、scaffold 完了時に置き場所とコピー先を案内します。`init --devcontainer` ではスクリプトの前提となるコンテナ内 tmux も自動で有効化します（PJR-CCXN）。
- agent 名簿の alias を `--by`・`--executor-by`・`--reporter-by`・fallback の指定、Schedule / Job / routine の指名で実体へ解決し、実体の `model` を provider の `command_template` の `{model}` へ渡すようにしました。event と result の actor には実体名を記録します（PJR-YK1C）。
- 登録項目の起票元を個票 Frontmatter の `derived_from` に記録できるようにし、`register add` / `update` の繰り返し指定可能な `--from`、元項目から派生先を辿る生成ビュー、`register history` の変更履歴に対応しました。decision から起票した todo の追跡にも同じ関係を使えます（PJR-7WME）。
- 指名した agent が rate limit になったとき、`--on-rate-limit wait|fallback|stop` と executor / reporter 別の fallback 指定で、同じ agent の再開待ちまたは代替 agent への切替を選べるようにしました。`exec-defaults.yaml` の `rate_limit_policy.pinned` でも既定を設定でき、従来互換の既定は `stop` です（PJR-BHMH）。
- `register add` / `update` に `--approach` と繰り返し指定できる `--target` を追加しました。個票で進め方と対象文書を宣言でき、成果物はカタログ、kata は文書索引で解決します。解決できない対象、成果物と kata の種別違い、`approach` と複数対象の組み合わせは書き込み前に拒否します（PJR-ZJXQ）。
- `exec run --register` は、個票に `approach` があれば、schedule のタスクと同じ plan の作り方（approach のテンプレート、kata の参照、DCT の `done_criteria`）を使うようにしました。個票の完了条件は追加の条件として plan に載り、owner には個票の `owner` を使います（PJR-H06F）。
- agent 名簿（`agent-members.yaml`）に、実体の `model`・`effort` と、実体を指す別名（`aliases`・`alias_of`）を書けるようにしました。別名の循環、存在しない実体や無効な実体を指す別名は、名簿の読み込み時にファイルと名前を示してエラーにします。今の 1 段の名簿もそのまま使えます（PJR-EANK）。
- Job Run で、Job 定義の `partial_exit_code` に一致する終了を部分成功（`partial`）として記録し、review の判定が `complete-with-findings` なら評価できた分を統合するようにしました。grade の Job は、一部の文書の評価が失敗したときに 2 で終わります。全件の失敗・上限・中断は従来どおり `waiting` で止まります。`routine list` にも `partial` が表示されます（PJR-VGNG）。

### 変更

- 対話式の `specdojo init` から成果物カタログの質問を除き、`--catalog <size>` を明示した場合にだけ作成するように変更しました。導入直後の混乱を防ぎ、成果物が定まってから `catalog scaffold` で追加できるようにします。初期化の最後の案内でも `catalog scaffold` と `catalog_path` の設定手順を示します（PJR-G5AB）。
- approach のない実行（register の todo・issue など）の result で、第 4 章の見出しを「4. 進め方」にし、記入の指示をどう進めたか・根拠にした文書や規約に改めました。approach のある実行（schedule のタスク、approach を持つ個票）は「4. 進め方と実践の型の適用」のままです（PJR-S9QF）。
- `specdojo init --exec` と `config scaffold` が配布する agent の名簿と定義を、実体と別名の 2 段構成に改めました。実体は model の系統と役割で名付け（`sonnet-executor`・`terra-executor`・`gemma-executor`・`flash-executor` など）、`model` を持ちます。従来の名前（`claude-executor`・`codex-executor`・`opencode-executor`・`agy-executor` など）は `aliases` の別名として残し、init は選んだ provider の別名だけを書きます。claude と opencode の agent の定義は役割ごとの 1 ファイルにまとめて `model` を外し、`command_template` は `--agent {agent} --model {model}` と `command_params.by_mode` で組み立てます（`claude-expert-review-executor.md` は配布しません）。codex と antigravity の `command_params` からも `model` を外しました（PJR-8TGQ）。
- 既存の 1 段の名簿と `--agent {nickname}` の `command_template` は変更しなくても動きます。init は既存の名簿を上書きせず、scaffold も `--force` なしでは既存の定義を上書きしません。`--force` で役割ごとの定義に置き換える場合は、exec 設定ガイドの「agent の名簿の 2 段構成と移行」の手順（実体の名前と `model` を加える、従来の名前を `aliases` へ移す、`command_params` の `model` を外す、`command_template` を改める、`--dry-run` で確かめる）で 2 段へ移してください（PJR-8TGQ）。
- exec の plan で、共通の規約（記法・成果物規約）の全文を本文に差し込むのをやめ、守らないと失敗に直結する要点だけを残すようにしました。詳細は plan に記したパス（npm で導入した場合は `node_modules/specdojo/docs/ja/specdojo/exec-templates/xep-common-conventions-template.md`）を作業前に読むよう指示します。要点は同じファイルの `plan-essentials` マーカーの間から取り出します。既存の plan は書き換えません（PJR-2219）。要点には検査の扱い（`package.json` と hook の設定を読んで適用条件から実行する検査を決める、当てはまらない検査は `not_applicable` と理由を報告する、`not_run` は実行できたのに実行しなかった検査だけに使う）も含めます。npm script も Markdown の lint もない新しいリポジトリで、executor が詳細を読まずに `not_run` と報告し、最初の実行が止まる問題を防ぎます（PJR-Z104）。

### 不具合修正

- `devcontainer scaffold` が親ディレクトリを常に `/workspaces/specdojo-workspace` としていた問題を修正し、ホスト側の親名を反映するようにしました。`--workspace-name` で明示的に固定でき、`specdojo init --devcontainer` からも指定できます。既に生成済みの `.devcontainer/` は、`--force` で作り直すまで従来のままです（PJR-8GQ4）。
- 対話式の `specdojo init` で provider などの入力を誤ると、最初から入力し直しになっていた問題を修正しました。答えを質問ごとに確かめ、誤りがあればその質問だけを聞き直します。非対話（`--yes` や引数での指定）では、従来どおり誤りの理由を出して終えます。Claude Code を選んだときの最後の案内も、`npm run orch:opus` に揃えました（PJR-B3XQ）。
- exec の worktree を作るときに、git が一時的なエラー（dubious ownership など）を返しても実際には作成できていた場合、再試行が「branch がすでにある」で失敗していた問題を修正しました。再試行の前に目的の状態を確かめます（PJR-DT3Q）。
- exec の checkpoint の確認で git が失敗したときに、原因が記録されなかった問題を修正しました。終了コードと stderr を失敗のログとエラーのメッセージに含めます（PJR-CY80）。
- exec の result で、reporter が変更ファイルごとの説明を返さなかった場合に、定型文（「reporter の説明がないため、変更差分を参照。」）の代わりに Git の変更情報（追加・変更・削除・名前の変更、行数）を記録するようにしました。変更ファイルが 50 件を超える場合は、ディレクトリごとに集約して記録します（PJR-8TS6）。
- `register build` が生成する一覧（`pjr-index.md` と派生ビュー）で、個票のタイトル・説明・結論などのセルに含まれるパイプ文字（`|`）と改行をエスケープするようにしました。セル内のパイプ文字で表の列がずれ、markdownlint（MD056）で失敗する問題を解消します（PJR-FXPH）。
- register の plan テンプレート（`xep-register-template`・`xep-register-investigate-template`）の対象項目からサイズが大きくパスも古かった登録簿一覧（`pjr-index.md`）を外し、進め方の最初を個票のみを読む指示に改めました。文脈長の小さい agent が一覧を読んで文脈を消費し停止する問題を防ぎます（PJR-SJ0G）。
- `routine run` の実行中に、`routine list` などが前回の結果と理由をそのまま表示していた問題を修正しました。開始時に `last_result` を `running` にし、終了時に今回の結果で上書きします（PJR-2CQR）。
- `exec run --on-rate-limit wait` で、codex の usage limit（`try again at 11:17 PM`）の解除まで待たずに止まっていた問題を修正しました。agent の出力の全体（codex が表示した設定ファイルなどの内容を含む）から最初に見つかった時刻を使っていたため、設定ファイルの例の `resets 4:10am (UTC)` を解除の時刻と読んでいました。解除の時刻は出力の末尾の行から読みます。agy の `Resets in 4h36m50s` のような相対の形も読みます。待機を飛ばすときのログは、解除の時刻を読めない場合（元の出力の行を表示）、過ぎている場合、上限を超える場合で分けました（PJR-NJ6J）。

- `npm init` が `package.json` に入れる仮の `test` script（`echo "Error: no test specified" && exit 1`）があるリポジトリで、executor が `npm test` を `not_applicable` と報告しても runner が退け、最初の実行が `waiting` で止まっていた問題を修正しました。仮の `test` script（引用符や空白だけが違う変種を含む）は script がないものとみなし、共通の規約の検査の表にも同じ扱いを書きました。本物の test script がある場合は従来どおり退けます。`specdojo init` は利用者の `package.json` を書き換えません（PJR-6EF8）。

### 文書

- README の始め方を、ランディングページ（<https://specdojo.org/>）と同じ `npx specdojo init` の手順と `<アプリ>-workspace/<アプリ>-specdojo` の構成に揃え、specdojo.org へのリンクを加えました（PJR-Y79W）。
- exec 運用ガイドに、登録簿（register）の todo から approach を使って成果物や kata（実践の型）を作成・修正する手順を追加しました。個票での approach と target の指定方法、kata 保守の approach の選び方、plan 生成内容、組み合わせ検証、および `exec run --deliverable` との違いと推奨経路を記載しました（PJR-4Z6N）。
- オーケストレーター運用ガイドに、Claude Code などの plan モードの plan と register の使い分けと、plan の下書きを decision と todo へ書き写す流れを加えました（PJR-YFBW）。

### 内部の変更

- `src/` を機能ごとのサブディレクトリ（`exec/`・`register/`・`grade/`・`shared/` など）へ分け、機能の間の依存の向きを ESLint で検査するようにしました。CLI の動作と出力は変わりません（PJR-V23P・PJR-X8Y9 ほか）。

## [0.3.1] - 2026-10-16

同梱パッケージの `@specdojo/docs-lint` と `@specdojo/docs-site` は、この版では公開しません（docs-lint の js-yaml の更新は次の docs-lint の版で公開します）。

### 不具合修正

- `specdojo init` と Antigravity 向け配布雛形・ガイドが、agy 1.3.5 で提供されないモデル ID を指定し、expert agent が `invalid model selection` で起動できない問題を修正しました。利用可能な ID は `agy models` で確認できます（PJR-X60A）。
- exec の result の frontmatter で、改行を含む `block_reason` が字下げされずに書かれ、YAML として不正になる問題を修正しました。値は YAML として正しく引用して書きます（PJR-TMAW）。
- 未追跡のファイルが多い作業場所で、`register --commit` などが原因の分からない `git status failed` で止まる問題を修正しました。git の出力を 1 MiB を超えても受け取り、出力の上限超過や signal による失敗はエラーのメッセージに原因を含めます（PJR-RY4C）。

### 依存関係

- SpecDojo 本体の js-yaml を 5.4.3 へ更新しました。既存文書との互換性のため、引用符なしの日付と merge key は 4 系と同じ規則で読み込みます（PJR-RCVS）。

### 内部の変更

- 大きくなったソースファイル（`exec-run.ts`・`grade.ts`・`register.ts` など）を責務ごとのモジュールへ分けました。CLI の動作と出力は変わりません（PJR-QCMP・PJR-K6KB・PJR-3W2N・PJR-2JFM・PJR-GBPX・PJR-Y8P9）。

## [0.3.0] - 2026-10-14

同梱パッケージは `@specdojo/docs-lint` 0.2.0 と `@specdojo/docs-site` 0.2.1 を同時に公開します。docs-lint は 0.1.0 以降の変更（下記の lint の追加、依存の更新、脆弱性の修正）を含みます。docs-site 0.2.1 は、先に公開した 0.2.0 の導入時の不具合 2 件（下記の不具合修正の PJR-EA20・PJR-CA0S）を直した版です。

### 破壊的変更

- agent の定義を project ごとの `pm-members.yaml` から repository 共通の保護設定 `.specdojo/agent-members.yaml` へ分離しました。`pm-members.yaml` は人間だけを受け付け、agent が残る場合は `specdojo config migrate-members --dry-run` を案内して読み込みを停止します。移行後は人間名簿を通常成果物として agent が編集でき、agent 定義は `.specdojo/**` の既存保護境界に残ります（PJR-2T63）。

- SpecDojo 本体および同梱の docs-site、docs-lint の実行に Node 22.13 以上が必要になりました。
  puppeteer 25 と mermaid-cli 12 への更新に伴う変更です（PJR-XMMA）。
- レビュー観点の `evaluation` を、判定主体ではなく判定規準の所在を表す
  `deterministic` / `referential` / `discretionary` に変更しました。旧値の `agent` と
  `human` は読み込み時にエラーになります（PJR-WPWB）。
- レビュー観点の `continuous` を廃止し、文書種別に適用される 28 観点すべてを grade
  の対象にしました。rubric は 9 category の `grade-rubric-v2`、`pass_score` は 75
  になり、v1 の score とは比較できません（PJR-K351）。
- review の完了可否を `complete` / `complete-with-findings` / `incomplete` /
  `grade-stale` / `grade-unavailable` / `changed-during-review` の 6 値に統一しました。
  旧 `verdict_definitions` と旧 reporter 出力は、移行先を示すエラーになります
  （PJR-XTAN）。
- review は成果物を観点ごとに再評価せず、最新の grade を入力としてタスクの完了可否を
  判断する方式になりました。`xrp-*` / `xrr-*` を改訂し、観点別詳細テンプレートを
  削除しました（PJR-N22N、PJR-KCMH）。

- `register close` / `reject` / `defer` は、type が `note` の項目を拒否するようになりました。
  `note` は終端させず `open` のまま追記する記録であり、対応や判断が必要な場合は別の type で
  起票します（PJR-T2M6）。

詳細な対応表と手順は
[v0.3.0 移行ガイド](docs/ja/specdojo/guides/release-v0-3-0-migration-guide.md)を参照してください。

### 追加機能

- `specdojo orchestrator launch` を追加し、対象 project の `repos` に宣言したプロダクトリポジトリだけを対話型オーケストレーターから参照・変更できるようにしました。`config scaffold` が追加する `orch:*` はこの入口を使います。Claude Code、Codex、Antigravity、GitHub Copilot は exec と同じ追加ルート引数を、OpenCode は実行時の `permission.external_directory` を利用します。起動中の `SIGINT` / `SIGQUIT` では子の終了を待ち、`SIGTERM` / `SIGHUP` は子へ転送します（PJR-ZGJ4、PJR-4Y48）。
- 質問に答えるだけで project、register、人の名簿、provider のオーケストレーター設定、agent
  実行設定、任意の成果物カタログと Dev Container を用意する `specdojo init` を追加しました。
  非対話オプション、既存ファイルの非上書き、`--dry-run` にも対応します。親検証は利用先の
  `package.json` に対応 script があるものだけを設定し、worktree 既定先はリポジトリ名から作ります
  （PJR-6QDA）。
- 人の名簿を設定しない project でも `.specdojo/agent-members.yaml` から agent を読み込めるようにし、
  provider の scaffold が示す配置先とスニペット名を新しい agent 名簿へ統一しました。exec plan の
  共通規約は、利用先に依存・npm script・project 設定がある検査だけを求めるようになりました
  （PJR-WZYW、PJR-44J9）。
- 1 つの登録簿項目で、プロジェクトリポジトリと N 個のプロダクトリポジトリを変更できるように
  しました。`specdojo.config.json` の project に `repos` を宣言すると、`exec run --worktree` が
  リポジトリごとの worktree を作り、`targets`・`paths` の `<repo>:<path>` を解決し、親検証を
  `{ id, repo }` でリポジトリへ割り当てます。統合は事前検査の後に宣言順のプロダクト、最後に
  プロジェクトの順で行い、途中で失敗した場合は統合済みのリポジトリを飛ばして再開します
  （PJR-5822、PJR-HQBK、PJR-98G4、PJR-V96B、PJR-0WAA、PJR-69VP）。
- runner が付ける commit の `Refs:` trailer を `<project-id>:<item-id>` に修飾し、プロダクト側の
  commit と merge commit にも付けるようにしました。統合後の commit snapshot は result の
  トレーサビリティ表に記録します（PJR-1SXK、PJR-30SW）。
- `exec run --register --worktree --join` で実行中の run へ項目を追加し、
  `run.max_concurrent_runs` の範囲で並行実行できるようにしました。`exec slots` で実行枠を
  確認でき、項目ごとの executor 指定にも対応しました（PJR-4HBG、PJR-K332）。
- plan / deliverable の実行で executor と reporter を分離でき、review 前には grade の鮮度を
  確認して結果を plan へ提示するようにしました（PJR-E2Q3、PJR-KCMH）。
- grade の再評価対象を内容・依存先・rulebook・rubric の変化から選べるようにしました。
  旧 rubric の結果は `--rubric-outdated` で抽出できます
  （PJR-N03W、PJR-2F3Y、PJR-Z47X、PJR-BVPS）。
- grade の reporter の既定を executor の marker の機械変換にし、`grade plan --embed-documents` で
  評価対象と参考資料を行番号付きで埋め込めるようにしました（PJR-E9H3、PJR-26K4）。finding は
  英語の `message` を正本、日本語の `message_ja` を表示用として保存し、severity 上限を超える
  level は下方向だけに補正して記録します。翻訳は各件の仮名とインラインコードを点検し、不合格の
  件だけを再試行します。既定の翻訳 agent は `gemma26-translator` です
  （PJR-27Y0、PJR-JWXK、PJR-WAFC、PJR-PZPA）。
- `exec run --resume --resume-from executor` を追加しました。既存の worktree と未 commit の成果を
  保持して executor 段へ戻り、直前の block 理由や失敗した親検証を prompt へ引き継ぎます。
  executor・reporter・統合のどの段から再開するときも、起動前に統合先の最新を取り込みます
  （PJR-PG6W）。
- executor evidence の検証状態に `requires_human` を追加しました。実 agent CLI、利用枠・課金、
  認証情報、ホスト側の操作など sandbox から実行できない確認を、機械判定で block せず result の
  申し送りへ残せます（PJR-BK4K）。失敗した親検証の stdout / stderr は秘匿処理後に evidence へ
  保存され、要約には出力の先頭と末尾が残ります（PJR-R8WR）。
- executor evidence の検証状態に、理由必須の `not_applicable` を追加しました。適用外の検査は
  result の申し送りへ残しつつ block せず、存在する npm script や導入済み package に対する
  誤申告は機械的に block します。SpecDojo サブコマンドは package の有無ではなく project 設定の
  適用条件で判定し、未導入 package・未定義 npm script・設定上適用外のコマンドを `not_run` とした
  場合も runner が適用外として result へ記録します（PJR-A0NE、PJR-755T）。
- `exec run --register` の実行場所を `run.register_execution` で設定できるようにし、`--in-place` を
  追加しました。設定がない既存 project の既定は従来どおり in-place です（PJR-D0KF）。
- `register` の記帳コマンドに `--commit` を追加しました。記帳用の実行枠を取得し、対象を
  限定して commit します（PJR-9XG4）。
- `config init` が生成物を除外する `.gitignore` を作成・追記するようになりました
  （PJR-HG98）。
- `config scaffold` が provider 別の起動スクリプトを `package.json` へ追加します。
  Antigravity では、差分確認とバックアップを伴う `--global` により、読み取り専用 Git
  コマンドの permission rule を設定できます（PJR-RPSX、PJR-0FK2）。
- 試験的な機能として `devcontainer scaffold` を追加しました。provider の CLI、Ollama、cron、
  tmux を選び、利用リポジトリごとに設定・認証情報を分離した環境を生成できます。Codex の
  sandbox 用 seccomp 設定、OpenCode と GitHub CLI の named volume、既存 dotfiles を上書きしない
  Emacs・Eglot のテンプレートにも対応しました。空の `~/.emacs.d` がある場合も Emacs が読み込む
  `~/.emacs.d/init.el` へテンプレートを配置します。Codex は公式 installer（失敗時は npm）、OpenCode
  は `opencode-ai` で導入します。Codex sandbox と Emacs は生成物の unit test まで完了していますが、
  生成した Dev Container での実機確認は公開前の人の確認事項です
  （PJR-2H5F、PJR-KEQQ、PJR-EZAF、PJR-J7WE、PJR-XBDB）。
- docs サイトは実行記録をナビゲーションと検索の対象外にし、パス単位でサイドバーを
  分割しました。package 内の kata を一時配置して、eject していない文書も表示します
  （PJR-E8FY、PJR-QQXP、PJR-SJ3X）。
- register 由来の plan で変更対象の網羅性を検証し、関連文書の未解決 grade finding を
  計画へ展開するようにしました（PJR-6WFA、PJR-PPYF、PJR-1JJD）。

- fully-guided の edit plan が、rulebook に対応する sample を形式の参考として参照するように
  しました（PJR-AY1R）。
- 用語集（`gl-*.yaml`）の schema を追加し、`validate:schema` で検証できるようにしました
  （PJR-Y06Y）。
- 親 runner の検証（`pipeline.parent_validations`）に `lint-ts`・`lint-fm`・`lint-md` を
  追加し、`npm run lint:ts`・`lint:fm`・`lint:md` を agent の段階で実行できるようにしました
  （PJR-K1Z5）。
- 用語集の `category` と `relatedTerms` が同じ用語集の中の用語 ID を指すことと、用語 ID の
  重複がないことを検証する `glossary-references` を docs-lint に追加し、`validate:schema` に
  組み込みました（PJR-CF15）。
- 日本語文書へ混入した、日本語と字形の異なる簡体字 20 字を検出する markdownlint の
  `MD061`（`no-chinese-glyphs`）を追加しました。コード、URL、明示的に除外した箇所は対象外です
  （PJR-86JE）。
- rulebook に埋め込まれていたサンプル章を sample へ外出ししました。sample を持たなかった
  `tml-rulebook` と `ifx-index-rulebook` には sample を新設しました（PJR-GWYJ）。
- 同梱のオーケストレーター定義に、起票時の対話支援（不足項目の確認と、個票の `_TODO_` の
  内容案の提示）と、記帳の `--commit` を使う手順を加えました（PJR-N8AW、PJR-NJRH）。
- SpecDojo の呼び方を「仕様道（Spec-Dō）の道場」に改め、記帳・実戦・評定・講評の技と、
  `approach` に対応する流の名前を利用者向け文書へ加えました。標語は「決めて、書いて、
  鍛え続ける。」です（PJR-QGP4、PJR-0WYM、PJR-J29X）。
- Quick Start に、`specdojo init` から question・decision の記帳、設計書の更新、change-request、
  決定ログの確認までを 10 分で体験する「仕様の判断台帳」の手順を追加しました（PJR-XMQH）。
- routine が起動する Job Run を、本体の作業場所ではなく exec の worktree
  （`exec/<project-id>-<run-id>`）で実行できるようにしました。runner が Run の出力だけを
  `chore(routine): …` で exec ブランチへ commit し、`mode: review` の plan・result による review を
  経て、Run が成功し verdict が `complete` / `complete-with-findings` の場合だけ統合先へ `--no-ff` で
  merge します。それ以外は worktree を残して統合せず、理由を Job Run、review result、routine の
  記録へ残します。Job の実行中に本体の作業場所の HEAD は動きません（PJR-VQZA）。
- Job Definition に、統合前 review を宣言する `task.review` を追加しました。宣言した Job は routine
  と手動の `exec run --job` のどちらから起動しても、worktree での実行、runner の commit、review、
  verdict による統合の流れで動きます。review agent は `task.review.agent.executor`（必須）と
  `task.review.agent.reporter`（任意）で nickname 指名でき、`--review-by` / `--reporter-by`、Job の
  指名、自動選択の順に解決します。`exec run --job --dry-run` と `routine run --dry-run` は解決した
  review agent を表示します。routine の `action.commit: true` は互換として読みますが新たには
  推奨せず、Job が `task.review` を宣言している場合は Job を優先します（PJR-MD3C）。
- `agent-config-write` の保護で block された設定変更（プロダクトリポジトリの `package.json` など）を、
  result の申し送りに自動記録された提案差分から統合先へ適用・commit する
  `specdojo exec handoff apply --project <project-id> --register <PJR-ID>` を追加しました。差分を
  表示してから確認を求め、非対話実行では `--yes` がない限り変更しません。保護対象外のパス、
  未宣言のリポジトリ、切り詰められた差分や適用できない差分は commit 前に拒否します。
  `package.json` を適用した場合は lock ファイルの再生成と、続けて実行する `--resume` のコマンドを
  案内します（PJR-BJH6）。

- 文書の用語を整理しました。成果物体系・実践体系・遂行体系の 3 つの体系を、成果物・型（Kata）・技（Waza）に
  改め、流（Ryu、`approach`）をそれらをつなぐ属性として説明します。技は PDCA と register・schedule・
  routine + Job の表で説明します。あわせて標語を「記して、形にして、磨き続ける。」に、プロダクト文書を指す
  「設計書」を「仕様書」に、別リポジトリ構成の親ディレクトリの例を `app1-workspace/` に改めました。
  文書の id は変わりません（PJR-9G9Y、PJR-34F2）。

### 不具合修正

- docs-site の `build` と `dev` が、`docs/en` のないリポジトリでサイドバーの走査に失敗して止まる問題を
  修正しました。`config init` は `docs/ja` だけを作るため、README の手順どおりに導入すると最初の
  ビルドで失敗していました。`docs/<locale>` のない言語は走査しません（PJR-EA20）。
- docs-site のビルド結果と cache が package の中（`node_modules/@specdojo/docs-site/.vitepress/`）へ
  出力され、`npm ci` で消える問題を修正しました。出力先は VitePress の既定と同じ、利用リポジトリ直下の
  `.vitepress/dist` と `.vitepress/cache` です。利用リポジトリの `.gitignore` へ `/.vitepress/dist` と
  `/.vitepress/cache` を加えてください（PJR-CA0S）。
- `npm test` が単体テストと統合テストを同時に実行すると負荷で時間切れになる問題を、
  既存の unit / integration 設定を 2 workers で実行し、統合テストには 30 秒の上限を適用する
  project 構成にして修正しました（PJR-W2EB）。
- `devcontainer scaffold` が利用リポジトリの親ディレクトリをマウントし、別リポジトリ構成の
  `repos` と `worktree_base` をコンテナから利用できるようにしました。親配下の Git リポジトリと
  worktree も `safe.directory` の対象になります（PJR-P08H）。
- 日本語主体のタイトルで `register add` の `--topic` を省略したとき、`item` や混在する英単語だけの意味の薄い topic が作られる場合に警告し、起票時の指定方法と `register update --topic` による変更方法を案内するようにしました。日本語タイトルには英語の topic を指定する運用もガイドに明記しました（PJR-17HH）。

- pre-commit hook が生成コマンドと全テストを並列実行したとき、実リポジトリの生成済み登録簿を
  読むテストが書き換えと競合して一時的に失敗する問題を、テスト fixture へ隔離して修正しました。
  checkpoint と統合段の commit / merge が失敗した場合は、秘匿処理した stdout / stderr の全文を
  run の `integrate.log` へ保存し、短い失敗理由にも Vitest の `FAIL`・集計行を残します（PJR-Q7GJ）。
- `exec run` の worktree checkpoint が、root に無関係な staged 変更があるだけで停止する問題を修正しました。checkpoint 対象と重なる場合だけ停止し、commit hook などで checkpoint または register の runner commit が失敗した場合は、runner 対象だけを unstage して既存の staged 変更を保持します（PJR-PJBN）。
- Claude の edit executor がルート直下の成果物や `app/`・`lib/` などを編集できない問題を修正しました。既定でリポジトリ全体への編集を許可し、agent 設定・CI 設定・`package.json` などの保護対象は Claude の deny と runner の検査で拒否します（PJR-TM1B）。
- `exec run --resume` で reporter 段または統合段から再開するとき、統合先で直した不具合が
  親検証に反映されない問題を、親検証の前に統合先の最新を worktree へ取り込む形で修正しました
  （PJR-GENJ）。
- waiting からの再開時に develop の変更を消す可能性がある merge と、複数回の waiting 後に
  記帳競合が未解決のまま残る問題を修正しました（PJR-R0XA、PJR-CTV4）。
- 並行実行時の親検証と遷移・統合をプロセス間で直列化し、イベント競合は両側の和集合で
  解決するようにしました。一部の項目が失敗しても遷移を項目ごとに記録し、ほかの項目の統合を
  妨げません（PJR-3HHW、PJR-36CN、PJR-7MF6）。
- resume 後の executor が plan の残作業を引き継がない問題と、rate limit 後に executor が
  再起動しない問題を修正しました（PJR-1Y9P、PJR-TDB0）。
- 再開前の同期で未 commit の成果と統合先の変更が重なる場合に成果を退避・復元し、統合済みの
  product repository は再度取り込まないようにしました。Git の一時的な
  `dubious ownership`、`Not a git repository`、index lock は、対象に `.git` がある場合だけ
  同じ上限で再試行します（PJR-H9R2、PJR-6RN3、PJR-GHKD、PJR-VX97）。
- executor が親 runner へ委ねた `not_run` は、project で同じコマンドが成功していれば満たされた
  ものと扱います。`npm run check` のような合成コマンドも、その構成要素が runner または executor
  で成功していれば block しないようにしました（PJR-979N、PJR-SDWF）。
- reporter が説明した変更ファイルの件数や順序に依存せず、変更パス、outcome、`block_reason` を
  evidence から機械生成するようにしました（PJR-GBEV、PJR-0ECY）。
- runner が適用外と判定した検証と、executor が変更した runner 管理記録を reporter へ明示し、
  矛盾する確認依頼を防ぎました。引数付きの `npm run` も、script が存在すれば適用外の申告を
  反証します（PJR-2GFH）。
- grade が未完了または途中で打ち切られたときに成功扱いになる問題を修正しました
  （PJR-QJAD、PJR-9PZ7）。
- agent の一時ファイルが commit や統合前検査へ混入する問題を、commit 対象を限定して
  修正しました（PJR-FFPK）。
- 統合段の dubious ownership を一度だけ再試行するようにしました（PJR-BX79）。
- CDFD / BPS の不整合、存在しない参照、オーケストレーターの `note` の状態説明を修正しました
  （PJR-5RS9、PJR-6V3D、PJR-XW9M）。

- grade の reporter の出力が、finding の severity による level の上限に反した場合に、違反内容を
  添えて 1 回だけ出し直させるようにしました（PJR-AVSR）。
- 保護設定の検査が、利用上限で止まった直後に再生成可能な生成物を誤検知する問題を修正
  しました。利用上限で止まった場合も検査は行い、止まった理由として利用上限を記録します
  （PJR-GRB5）。OpenCode の導入ファイルは Git で無視されている場合だけ検査対象から除外します
  （PJR-K1ZD）。
- executor の sandbox で `docs:build` が `tsx` の IPC で失敗する問題を、`docs:generate` を
  `node --import tsx` で実行する形にして回避しました（PJR-M8NA）。
- 個票のタイトルに Markdown のエスケープ（`\*` など）が含まれると、plan・result・job の
  frontmatter の `name` が不正な YAML になる問題を修正しました（PJR-C44H）。
- `register add` / `update` のタイトルと説明にある山括弧のプレースホルダを自動でインライン
  コード化しました。waiting 以外への遷移では古い `block_reason` を消し、自動 commit の subject は
  commitlint の長さの上限内に収めます（PJR-A9NC、PJR-SMET、PJR-DAW8）。
- 文書サイトの mermaid の SVG キャッシュが、mermaid-cli の版と `mermaid-config.json` の変更を
  判定に含めず、更新後も古い SVG を使い回す問題を修正しました（PJR-XMMA）。
- 利用者の環境に入る依存のうち、修正版を利用できる脆弱性に対応しました。`js-yaml` を 4.3.2 以上、`dotenv` を 18 に
  上げ、docs-site を puppeteer 25 と mermaid-cli 12 に上げました（PJR-6TKA、PJR-XMMA）。
  docs-lint は `markdownlint-cli` を 0.49 に上げ、使われていなかった
  `remark-lint-frontmatter-schema` を依存から外しました（PJR-7GAK）。
- `fast-glob` を、本体では Node 標準 API による再帰走査、docs-lint では `tinyglobby` に置き換え、
  `micromatch` 経由の `braces` の high の脆弱性を本体の実行時依存から除きました（PJR-HQKV）。
- `repos` を宣言した project の `exec run --worktree` で、`project/` の worktree の `specdojo build` が
  兄弟のプロダクト worktree より先に設定を読み、`repos[].path` の存在検査で失敗する問題を修正
  しました。プロダクト worktree を作成（または再利用）してから build します（PJR-NN43）。
- `--project` なしの `specdojo build` が `current_project` の登録簿しか生成せず、project が複数ある
  生成物のない worktree で index build が失敗する問題を修正しました。`project_register_path` を
  持つすべての project の登録簿を生成してから index build へ進みます（PJR-WJ83）。
- `exec run --register` で agent を指定しない場合に、pipeline 用でない agent（翻訳専用の agent など）が
  owner・role から自動選択される問題を修正しました。既定は pipeline 実行とし、`stage_role` が
  executor・reporter の agent から `priority` 順に選びます。該当する agent がない段は明示の指定を
  求めるエラーになります（PJR-ADZ6）。
- `not_applicable` の判定で、`<repo>:<path>` を引数に含むコマンドと `--prefix <repo>` 付きの
  コマンドをプロダクトリポジトリの `package.json` で判定するようにしました。
  `specdojo catalog validate` は `--project`、run の対象 project、`current_project` の順に対象を
  決めて `catalog_path` を判定します（PJR-WP44）。
- executor がプロダクトリポジトリの検証（`npm --prefix <repo> run <script>`）を `not_run` とした
  場合、同じリポジトリに割り当てた同じコマンドの親検証が成功したときだけ満たされたものと扱う
  ようにしました。project リポジトリや別のプロダクトリポジトリの成功では代用しません
  （PJR-2GZE）。
- プロダクト worktree の作成時に、追跡されている `package-lock.json` がないため依存を導入しな
  かったことが分からない問題に対応し、`Skipping worktree dependencies: …` をログへ出すように
  しました。lock を持つプロダクト worktree では従来どおり `npm ci` を実行します（PJR-86Q5）。
- `--resume` の同期で、統合先に入った内容と同じ未追跡ファイルが worktree に残ると再開を拒否する
  問題を修正しました。同じ内容なら解消して再開し、内容が異なる場合はパスを示して拒否し、元の
  worktree を復元します（PJR-B2EC）。
- register 由来のタスクで、worktree の最上位に新規作成したファイル（`.gitignore`、設定、README
  など）が `targets` なしでは commit されず統合前検査で止まる問題を修正しました。最上位の新規
  ファイルを commit 対象に含め、run の `integrate.log` と result の申し送りへ記録します。`tmp/`
  配下は `.gitignore` の有無によらず commit 対象と統合前検査から除外し、exec plan の共通規約は
  作業用のファイルを `tmp/` かリポジトリ外へ置くよう指示します（PJR-GBVM）。
- `config init` が `.gitignore` に `node_modules/` を追記するようにしました。既存の `.gitignore` に
  同じ意味の行がある場合は追記しません（PJR-J2AS）。
- executor が実行できない `specdojo index build` を `not_run` と記録すると、index を runner が
  再生成していても run が止まる問題を直しました。index build は runner が担う検証として扱い、
  executor には実行も記録もしないよう指示します。あわせて、`specdojo catalog validate` の適用を、
  exec plan の共通規約と同じく変更範囲でも判定し、`docs/ja/projects/` 配下を変えない run の
  `not_applicable` を受理します（PJR-HJ99）。

### 既知の問題

- v0.3.0 の grade は試験的な機能です。npm package では `grade list` / `plan` / `apply` /
  `validate` / `result` などの部品を利用できますが、通しの実行に使う SpecDojo 本体リポジトリの
  開発用スクリプト `tools/grade/run-per-document.sh` は package に含まれません。成果物の grade
  には project の `catalog_path` が必要です（PJR-DJFT）。
- docs-site に high 1 件、moderate 1 件の脆弱性が残っています。mermaid 12 が依存する chevrotain 11 が `lodash-es` 4.17.23 を固定している問題と、vite 経由の `esbuild` に起因するものであり、いずれも上流の対応待ちです（PJR-XMMA）。
- docs-lint に moderate 1 件の脆弱性が残っています。`markdownlint-cli` 0.49.1 が `js-yaml` を
  `~5.2.1` に固定しているためで、上流の対応待ちです（PJR-7GAK）。
- 試験的な `devcontainer scaffold` が生成するコンテナは、利用リポジトリの親フォルダを利用者の
  フォルダ名によらず `/workspaces/specdojo-workspace` にマウントします。また、`--tmux` などの
  任意機能は指定しないと入らず、完了時の案内にも表示されません（PJR-PV5B）。

[0.3.0]: https://github.com/specdojo/specdojo/compare/v0.2.1...v0.3.0
