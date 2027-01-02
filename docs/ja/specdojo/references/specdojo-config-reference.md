---
specdojo:
  id: specdojo:specdojo-config-reference
  type: reference
  status: draft
---

# SpecDojo設定リファレンス

SpecDojo Configuration Reference

`.specdojo/specdojo.config.json` のキー、既定値、パスの基準、利用するコマンドを一覧します。設定の型とパス解決の正本は CLI 実装です。

**対象範囲**

- `.specdojo/specdojo.config.json` のトップレベル、project、`run`、`repos`、`external_projects`、`references` の設定キー
- `.specdojo/specdojo.local.config.json` で上書きできるキーと優先順位

**ここで引けるもの**

- 各キーの役割、既定値、パスの基準、必要とする主なコマンド
- register だけの最小構成から catalog / schedule / exec へ進むときに追加するキー

**詳細の参照先**

- 初期導入の手順は [[specdojo:quick-start-guide|Quick Startガイド]]、agent と provider の設定は [[specdojo:exec-config-guide|exec設定ガイド]] を参照してください。
- 標準配置は [[specdojo:directory-layout-reference|ディレクトリレイアウトリファレンス]]、個別コマンドは [[specdojo:command-reference|CLIコマンドリファレンス]] を参照してください。

## 1. 最小構成

`npx specdojo config init` は、register を開始できる次の最小構成を生成します。catalog や schedule の未使用キーは生成しません。

あわせて、markdownlint の設定がなければリポジトリ直下に `.markdownlint.yaml` を生成します。
MD013・MD024・MD033・MD036・MD041・MD060 を無効にし、日本語の長い行や SpecDojo の文書構成を許容します。
既存設定は上書きしません。既存リポジトリでは `config init --dry-run` で確認してから再実行すると追加できます。
exec の result の commit 前検査にも、利用リポジトリに設定がないときは同じ基本規則が適用されます。
設定の優先順位と hook / CLI2 の配置は [[specdojo:command-reference-setup|CLIコマンドリファレンス（導入と設定）]] を参照してください。

```json
{
  "version": 1,
  "current_project": "prj-0001",
  "projects": {
    "prj-0001": {
      "base_path": "docs/ja/projects/prj-0001",
      "project_register_path": "controls/project-register",
      "project_context": ["prj-overview"],
      "run": {
        "worktree_base": "../app1-specdojo-worktrees"
      }
    }
  }
}
```

この構成では `config init`、`register scaffold` / `add` / `build`、`dashboard build`、`exec plan --register` を利用できます。catalog へ進むときは `catalog_path`、schedule へ進むときは後述の関連キーを段階的に追加します。

最小構成は `repos` を含みません。プロダクトリポジトリ（既定の別リポジトリ構成では `../app1`）をタスクの変更対象にする場合は、`config init` の次の手順の案内に従い、後述の「`repos`のキー」を追加します。生成時に存在しないリポジトリを宣言すると設定の読み込みがエラーになるため、雛形には書き込みません。

## 2. トップレベルのキー

| キー                 | 必須 | 既定値                         | 役割・利用箇所                                                                                                       |
| -------------------- | ---- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `version`            | 必須 | なし。現行値は `1`             | 設定形式のバージョンです。すべての config 利用コマンドが検証します。                                                 |
| `current_project`    | 任意 | `projects` の先頭              | `--project` と `SPECDOJO_PROJECT` を省略し、今のブランチからも決まらないときの対象 project です。                    |
| `agent_members_path` | 任意 | `.specdojo/agent-members.yaml` | 全 project が共有する保護済み agent 定義です。`.specdojo/` 配下の YAML だけを指定できます。                          |
| `kata_authority`     | 任意 | リポジトリのディレクトリ名     | 利用者が新しく作る kata のリポジトリ単位の authority です。英小文字・数字・ハイフンで指定します。                    |
| `kata_locale`        | 任意 | `ja`                           | SpecDojo の kata（rulebook・standard・recipe・sample・template）の言語です。`ja` か `en` を指定します。              |
| `output_locale`      | 任意 | `ja`                           | CLI が作る文と文書の言語です。`ja` か `en` を指定します。英語になる範囲は後述します。                                |
| `repository_name`    | 任意 | リポジトリのディレクトリ名     | 別のリポジトリの project へ起票するとき、起票元として記録する名前です。公開しないリポジトリでは書いておきます。      |
| `projects`           | 必須 | なし                           | project ID をキー、project 設定を値とするオブジェクトです。複数 project を1ファイルで扱えます。                      |
| `external_projects`  | 任意 | なし                           | 別リポジトリの project をローカルの別名で宣言します。`register add`・`orchestrator launch`・文書サイトが使用します。 |
| `references`         | 任意 | なし                           | 読むだけのディレクトリを別名で宣言します。`orchestrator launch` が使用します。                                       |

対象 project は次の順で決めます。

1. `--project <id>`
2. 環境変数 `SPECDOJO_PROJECT`
3. 今のブランチの名前
4. `current_project`
5. `projects` の先頭

今のブランチの名前からは、`projects` で宣言した project だけを、次の順で選びます。

1. ブランチが、ある project の `integration_branch`（省略時は `project/<project-id>/develop`）と一致すれば、その project を選びます。
2. ブランチが `project/<project-id>/`・`feature/<project-id>/`・`exec/<project-id>-` のどれかで始まれば、その project を選びます。複数の ID に当てはまるときは、長い ID を選びます。

次の場合は、ブランチからは決めず、エラーにもせずに `current_project` へ進みます。

- 2 つ以上の project が、今のブランチを `integration_branch` にしている（`develop` 1 本を共有する構成など）。
- `main` や `feature/<topic>` のように、宣言した project の ID がブランチの名前に無い。
- detached HEAD（rebase の途中や CI の checkout など）、commit がまだ無いブランチ、Git 管理外のディレクトリである。

判定に使うのは、コマンドが設定と文書を読む作業ツリーのブランチです。`specdojo git -- -C <path>` のように別の作業ツリーの設定を読むときは、読む先のブランチで決めます。cron・CI・スクリプトのようにブランチが変わりうる場所で対象を固定するときは、`--project` か `SPECDOJO_PROJECT` を指定してください。

`kata_authority` は project ごとではなくリポジトリ全体で共有します。省略時は元リポジトリのディレクトリ名を小文字・ハイフン形式へ正規化した値です。worktree でも元リポジトリの名前を使います。利用者の kata は `docs/ja/specdojo/<種類>s/<kata_authority>/` 配下に置かれ、この authority の ID だけを利用者リポジトリから解決します。値は英小文字から始め、英小文字・数字・ハイフンだけを使います。project ID と区別するため `prj-` で始めず、SpecDojo 本体専用の `specdojo` も使いません。0.4.4 のあいだは旧 `docs/ja/kata/` も移行元として読みます。

`kata_locale` もリポジトリ全体で共有します。kata の解決では選んだ言語の variant（`docs/<locale>/specdojo/` 配下の同じ id・同じ相対パスの文書）を先に探し、無ければ `ja` に戻ります。eject した利用リポジトリの kata が package 同梱より優先される順は変わりません。CLI の出力（次の `output_locale` で選びます）、オーケストレーターの案内、project の文書の置き場所（`docs/ja/projects/`）の言語は切り替えません。登録簿の個票・一覧・派生ビューと成果物カタログの索引の template は、CLI が書く文と言語をそろえるため `output_locale` で選びます。`ja` と `en` 以外の値は設定の読み込みと kata の解決でエラーになります。`init` では `--kata-locale <ja|en>` で指定し、`output_locale` も同じ言語になります。

`output_locale` は、CLI が作る文書の見出し・表の列・説明の文の言語を、リポジトリ全体で選びます。`kata_locale` とは独立していて、`kata_locale` だけを `en` にしても CLI の出力は `ja` のままです。環境変数と、コマンドごとに切り替えるオプションはありません。対話の `init` の最初の質問の答えと `init --kata-locale en` は両方をその言語にし、別々に決めるときは `--output-locale <ja|en>` を足します。`init` と `config init` は、すでにある `output_locale` を上書きしません。切り替えた後は `specdojo build` で生成物を作り直してください。`ja` と `en` 以外の値は設定の読み込みでエラーになります。

- `en` で英語になるのは、いまは次のものです。ほかの文は日本語のまま出ます。
  - `build --only dashboard` が作る 3 つの文書（`dashboard.md`・`exec-records.md`・`catalog-scaffold.md`）
  - `build --only yaml-pages` が作る YAML の表示ページの見出し・表の列・注記。YAML の中身は訳しません。
  - `build --only catalog` が作る成果物カタログの表示ページと索引、`catalog` の画面の表示とエラー。`catalog plan prompt` が出す agent への指示。
  - `build --only register` が作る登録簿の一覧と派生ビュー、`register` の画面の表示とエラー。`register add` などが新しく作る個票（英語の雛形から作ります）。すでにある個票の見出しは書き換えず、日本語と英語の個票が混ざっていても同じに扱います。
  - 専用ブランチの同期（`sync`）で、リモートとの通信が時間の上限で止まったときと認証に失敗したときの案内、記帳の同期に失敗したときの復旧の案内。Git 自身の出力は訳しません。`register branch-push`・`branch-refresh` のそのほかの画面の表示は、どの設定でも英語です。
  - `build --only exec`（`exec refresh`）と `exec claim` が作るガントチャート（`gantt-chart*.md`・`gantt-chart*.svg`）の題・表の列・進捗サマリー。`exec` の記録と状態のコマンドの画面の表示は、どの設定でも英語です。
  - `exec run` が result に書く見出し・表の列・注記・引き継ぎ（保護機構の停止、最上位の新規ファイル、トレーサビリティなど）と、検証が該当しない理由、job と review の判定の文。`exec smoke` が起票する待ちの理由。
  - `exec plan`・`exec run` が作る plan・result・review の文書。選んだ言語の雛形（`docs/<locale>/specdojo/exec-templates/`）を使い、CLI が差し込む文と、plan に載せる共通のレビュー観点の題名・確認内容も同じ言語にそろえます。その言語の雛形が無い文書は日本語の雛形で作り、`[output_locale] <雛形>: no 'en' version; using the 'ja' version` と標準エラー出力に知らせます。英語の雛形は、package が持つすべての雛形にあります。利用リポジトリに置いた雛形は、日本語だけでも package の英語の雛形より優先します。
  - `exec run` は、設定によらずどちらの言語の plan・result・個票も読みます。途中で設定を切り替えても、前に作った文書のまま再開できます。
  - `orchestrator watch-scan` の朝報告・見張りの記録の文・画面の種類の名前。朝報告は、前の言語で書いた記録の決まった文も選んだ言語に直して載せます。診断の agent への指示も選んだ言語で書きます。
  - `trace specs` が作る対応表と検査の表示、`trace stale --report` が書く朝報告。対応表は `build` では作り直されないため、切り替えた後に `trace specs` を流します。
  - `test-docs generate` が作る派生レポート（`cbt-report.md`）と旧形式の文書、画面の診断とエラー。これも `build` では作り直されないため、切り替えた後に `test-docs generate` を流します。
  - `schedule strategy generate` が作る strategy の題名・段や節目の名前・注記と、画面のエラーと警告。`build --only schedule` が作る track の題名と完了済みの task の名前。段の `description`（agent への指示）。どちらも一括の `build` では作り直されないため、切り替えた後に `schedule strategy generate --force`、`build --only schedule --force` の順に流します。
  - `grade run`・`grade apply` が採点の記録に付ける、機械の検査と大きさの指標の指摘の文、`grade run --kata` の結果の一覧、採点者への指示（plan）。記録の文は、次に採点したときに切り替わります。
  - `coordinator dashboard` の表と、`coordinator plan draft` が起票する計画の題・表・入力。`notice apply` が起票する項目に CLI が付ける文。`init`・`config init` が書くメンバー名簿と成果物カタログの索引の題名・説明と、`init`・`config init --project` の画面の表示（`init` で英語を選んだときと、`output_locale` を `en` にした設定がすでにあるとき）。オプションの値の誤りは、どの設定でも英語で示します。`exec run` が review の前の採点を実行しない理由の表示。お知らせの本文と、カタログの雛形から取る領域の表示名は日本語のままです。
  - `orchestrator handoff` が起票する項目の題と、「進行中」・「判断待ち」の章の中身。`orchestrator night` の朝報告と、起票する承認待ちの題・説明。`orchestrator integration-tests` の朝報告、`orchestrator inbox-triage` が案を拒否した理由。`orchestrator attach` が会話に入れる `[specdojo]` の行と、仕分けの agent への指示。
  - `init`・`config init` が `.gitignore` と `.gitattributes` に足す見出しのコメント、`config scaffold --viewpoints` が書くレビュー観点の題名、廃止した `register_sync` のエラーに出る手順の案内（同じ言語のガイドを示します）。すでに書いたコメントは、切り替えても書き直しません。コマンドの `--help` は、どの設定でも英語です。
  - `devcontainer scaffold` と `init` が書く `ssh-config.sample` のコメントと、`devcontainer scaffold`・`devcontainer host-script` の画面の表示。雛形から写すスクリプトと provider の設定例のコメントは、どの設定でも英語です。agent と skill への指示文は日本語のままです。`config scaffold` と、`--project` を付けない `config init` の画面の案内は英語です。
- 対話型オーケストレーターと統括オーケストレーターも、この設定の言語で会話し、commit のメッセージと起票する項目の題・説明・本文を書きます。別の言語で話しかけると、会話だけがその言語になります（[[specdojo:orchestrator-operation-guide|オーケストレーター運用ガイド]]）。
- 登録簿の件名や task 名など、project のデータは訳しません。ID・設定のキー・コマンド名・状態の値も、どちらの言語でも同じです。
- 日付（`YYYY-MM-DD`）・時刻・数の書き方は、どちらの言語でも同じです。

### 2.1. `external_projects`のキー

別リポジトリの登録簿へ起票する場合は、トップレベルの `external_projects` に、呼び出し元だけで使う別名をキーとして、相手のリポジトリと project ID を宣言します。

```json
{
  "external_projects": {
    "customer": {
      "path": "../customer-specdojo",
      "project_id": "prj-0002",
      "source_url": "https://github.com/example/customer-specdojo/blob/main"
    }
  }
}
```

| キー         | 必須 | 役割                                                                                                                          |
| ------------ | ---- | ----------------------------------------------------------------------------------------------------------------------------- |
| `path`       | 必須 | このリポジトリのルートから相手のリポジトリへの相対パスです。                                                                  |
| `project_id` | 必須 | 相手の `specdojo.config.json` の `projects` にある実際の project ID です。                                                    |
| `source_url` | 任意 | 相手のリポジトリ相対のパスを後ろに足すと文書の URL になる基点です。`http://` か `https://` で始めます。文書サイトが使います。 |

別名は `[a-z0-9-]+` とし、ローカルの `projects` の ID と重ねられません。`path` が空・絶対パス・ディレクトリでないファイルの場合は、設定の読み込み時にエラーにします。存在しないパスは、ローカル設定の上書き後に標準エラーへ警告を出し、設定の読み込みを続けます。同じ宣言と解決先への警告は、CLI のプロセス内で 1 回だけです。外部 project を使わない `register branch-check` や `exec validate --records-only` は、相手を checkout していなくても実行できます。

`project_id` には、ローカルの `projects` と同じ ID（別のリポジトリにある同じ ID の project）も宣言できます。この別名は、起票元と参照で 2 つの project を区別するときに使います。

- 起票: 相手が別のリポジトリなら、add event に起票元の project とリポジトリの名前（`origin_repository`）を残します。呼び出し元の項目への `--from <project-id>:PJR-XXXX` は、相手の `external_projects` で呼び出し元を指す別名へ置き換えます。手順は [[specdojo:register-operation-guide|登録簿運用ガイド]] の「登録の判断基準」を参照してください。
- 起票元の名前: `origin_repository` には、明示した `--origin-repository`、起票元の設定のトップレベルの `repository_name`、主の作業ツリーのディレクトリ名の順で、最初にある名前を残します。記録する名前は、起票のとき（`--dry-run` を含む）に標準エラー出力へ 1 行示します。
- 公開しないリポジトリ: 相手の登録簿が公開なら、起票元の名前も公開されます。公開しないリポジトリから起票する前に、公開してよい名前を `repository_name` に書いておくことを勧めます（例: `"repository_name": "partner-a"`）。英数字で始まり、英数字・`.`・`_`・`-` だけの 100 文字までの名前を書けます。ほかの値は設定の読み込みでエラーになります。ローカル設定では上書きできません。書く前に記録した名前は変わりません。
- 受信箱: 受け手は、`project_id` が一致し、`path` のディレクトリ名か相手の設定の `repository_name` が `origin_repository` と一致する別名で、起票元を表示します。
- `derived_from`: `<別名>:PJR-XXXX` は、その別名の相手のリポジトリの項目を指します。同じ ID の `<project-id>:PJR-XXXX` は手元の project の項目です。
- wikilink: 後述の「リポジトリをまたぐ wikilink」の別名の形で引きます。

相手を使う操作では、置き場がなければ別名・`project_id`・設定の `path`・解決した絶対パスを含むエラーで止まります。起票時は相手の `node_modules/.bin/specdojo` を使うため、相手に SpecDojo 0.4.2 以上が必要です。`orchestrator launch` は宣言したすべての外部リポジトリを使うため、それらが存在する必要があります。`repos` に加えて各外部リポジトリへ provider 別の編集許可を付けます。文書サイトの wikilink は後述の警告と未解決表示の扱いに従います。

linked worktree（`exec run --worktree` の作業場所など）では、`path` を worktree ではなく、その worktree を持つ主の作業ツリーのルートから解決します。相手のリポジトリは主の作業ツリーの隣にあり、task の worktree の隣にはないためです。主の作業ツリーでの解決は変わりません。

相手に `node_modules/.bin/specdojo` がなく、相手の `package.json` の `name` が `specdojo` の場合は、呼び出し元と同じ Node.js で `node <相手>/dist/specdojo.js` を起動します。SpecDojo 自身のリポジトリを指定する場合は、相手で `npm install` と `npm run build` を実行してください。`dist/specdojo.js` がなければ `npm run build` を案内して停止します。CLI の版はこの起動方法でも 0.4.2 以上が必要です。

#### 2.1.1. リポジトリをまたぐ wikilink

相手の project の文書へは、手元の文書と同じく project 修飾の doc id で `[[prj-0002:pjr-xxxx-topic|表示名]]` と書きます。別名（`customer:`）は付けません。別名は呼び出し元ごとに違ううえ、project を移しても doc id は変わらないため、移した後もリンクを書き換えずに済みます。

相手の `project_id` が手元の project と同じ ID の場合だけ、接頭辞を別名に替えた `[[<別名>:<id>]]`（例: `[[lessons:prj-overview]]`）で相手の文書を引きます。project 修飾の id は手元の文書を優先するためです。同じ id の文書が手元と相手の両方にある project 修飾の wikilink は、手元の文書へリンクしたうえで、文書と id の組ごとに 1 回、別名の形を示す警告（`[external-links] ambiguous wikilink ...`）を出します。手元に無い id は、従来どおり相手の文書へリンクします。

文書サイトは、手元の doc index に無い id のうち、接頭辞が `external_projects` の `project_id` に一致するものを、相手のリポジトリの `.specdojo/doc-index.json`（無ければ相手の `projects.<project_id>.base_path` 配下の Markdown の frontmatter）で引き、`source_url` の後ろにファイルのパスを足した URL へ置き換えて新しいタブで開きます。YAML の行番号付きのエントリは `#L<行番号>` を付けます。手元の doc index にある id は手元の文書を優先します。`source_url` が無い別名、`path` に相手のリポジトリが無い場合（CI で checkout していないなど）、相手の索引に無い id は、`[[...]]` のまま表示し、文書サイトのビルドは止めません。このとき修飾付きの id（`<namespace>:<id>` の形）は、文書と id の組ごとに 1 回、id と文書のパスを含む警告（`[external-links] unresolved wikilink ...`）を出します。`path` はローカル設定の差し替えと linked worktree の規則に従います。

文書サイトの上のメニューのプロジェクトの入口は、手元に文書（`docs/ja/projects/<project-id>/` か `base_path`）が無い project について、`external_projects` の相手の索引にある `<project-id>:prj-overview` の URL へ向けます。概要を引けない project は入口に出さず、`[project-nav] skip external project ...` の警告を出します。project の文書を持たないプロダクトリポジトリのサイトでは、これで project の入口を相手のリポジトリへ向けます。

### 2.2. `references`のキー

v0.10.0 から、コード・文書などを読むだけのディレクトリをトップレベルの `references` に宣言できます。全 project の対話型オーケストレーターで共有します。Git リポジトリや SpecDojo の導入は不要です。

```json
{
  "references": {
    "library": { "path": "../shared-library" },
    "manuals": { "path": "../vendor-docs" }
  }
}
```

別名は `[a-z0-9-]+`、各値のキーは必須の `path` だけです。`path` は主の作業ツリーのルートからの相対パスで、linked worktree でも基準を変えません。存在しないパス、ファイル、絶対パスは設定の読み込み時にエラーにします。local の上書きがある場合は上書き後に検証します。

参照先を実パスに解決したうえで、プロジェクトリポジトリ、全 project の `repos`、`external_projects` との一致・親子関係を拒否します。symlink 経由でも同じです。書ける範囲と読むだけの範囲を重ねないためです。`references` は `targets` のリポジトリ接頭辞にはならず、exec の executor・reviewer へ追加公開せず、worktree・setup・commit・統合の対象にもなりません。

`orchestrator launch` は次の指定を加えます。

| provider      | 参照先の扱い                                                                                                                                                                                                                          |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `claude`      | `--add-dir` で読み取り範囲を追加し、`--disallowedTools 'Edit(//<path>/**)'` で編集を拒否します。`Edit` のパス規則は Write・NotebookEdit にも適用されます。                                                                            |
| `codex`       | `--sandbox workspace-write` を指定し、既存の外部読み取り範囲を使います。書き込みを許す `--add-dir` に参照先を渡しません。追加の `sandbox_workspace_write.writable_roots` と、一時ディレクトリの暗黙の書き込み許可も起動時に外します。 |
| `copilot`     | `--add-dir` と `--deny-tool 'write(<path>/**)'` を指定します。パスの glob を扱える CLI が必要です。                                                                                                                                   |
| `antigravity` | セッションの `read_file(<path>/)` の許可と `write_file(<path>/)` の deny を生成し、参照先を読み取り専用にします。                                                                                                                     |
| `opencode`    | 既存の V1 権限注入と同じ形式で、選択 agent の `external_directory` に参照先を追加し、相対パスの `edit` を `deny` にします。                                                                                                           |

Claude Code・Copilot・OpenCode の編集拒否は provider のファイルツールの規則です。任意の shell・MCP 経由の書き込みを OS レベルで隔離するものではありません。参照先の変更を許可する追加設定や、sandbox を解除するオプションを併用しないでください。厳密な隔離が必要な環境では参照先を読み取り専用でマウントします。規則の詳細は [Claude Code の権限](https://code.claude.com/docs/en/permissions)と [Copilot CLI の権限](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference)を参照してください。

`config show` は別名・設定したパス・解決した実パス・`read-only`・共有/local の由来を表示します。

## 3. projectのパスキー

`projects.<project-id>` に指定するキーです。`base_path` 以外の表中のパスは、`base_path` があればそこからの相対パス、無ければリポジトリルートからの相対パスとして解決します。

| キー                    | 既定値                                               | 主な役割                                                       | 必要とする主なコマンド                                                                              |
| ----------------------- | ---------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `base_path`             | リポジトリルート                                     | project 文書に共通するパス接頭辞                               | project に紐づく各コマンド                                                                          |
| `project_register_path` | なし                                                 | 個票、event、登録簿の配置先                                    | `register *`、`exec plan/run --register`                                                            |
| `catalog_path`          | なし                                                 | `dct-*.yaml` と生成ビューの配置先                              | `catalog *`、`deliverable scaffold`、catalog を使う grade 等                                        |
| `schedule_path`         | `schedule`                                           | strategy、track、Schedule の配置先                             | `schedule *`、schedule 対象の `exec *`                                                              |
| `execution_path`        | `execution`                                          | plan、result、実行状態、grade / job run の配置先               | `exec *`、`grade *`、`job *`、`dashboard build`                                                     |
| `timeline_path`         | `timeline`                                           | 非推奨。旧 timeline の互換読み込み・生成物の配置先             | 旧 `timeline *` と範囲解決の互換処理                                                                |
| `members_path`          | なし                                                 | 人間と対応 Role code を定義する `pm-members.yaml`              | actor 検証、owner 検証、合成名簿の project 側入力                                                   |
| `roles_path`            | なし                                                 | role 定義ファイルの配置先。未設定なら標準ロールだけを使える    | `schedule strategy generate`、`catalog validate`、`exec` の `--owner`、owner を解決する `exec plan` |
| `viewpoints_path`       | なし                                                 | review / grade 観点ファイルの配置先                            | `grade *`、review plan、`config scaffold --viewpoints`                                              |
| `routines_path`         | なし                                                 | `rtn-*.yaml` と routine 状態の配置先                           | `routine *`、routine を集約する `dashboard build`                                                   |
| `jobs_path`             | なし                                                 | `job-*.yaml` の配置先                                          | `job *`、`exec run --job`                                                                           |
| `playbook_path`         | `030-project-management/pm-orchestrator-playbook.md` | オーケストレーター運用メモのファイル（`base_path` からの相対） | `where playbook`、`playbook scaffold`                                                               |

`schedule_path` と `execution_path` は解決時の既定値があります。ただし `schedule` コマンドや一括 `build` の対象判定ではキーの明示が必要なため、catalog から Schedule と exec へ進む構成では省略しないでください。

`base_path` は、`docs/en/projects/<project-id>` のように `docs/ja/projects/` の外にも置けます。1 つの project の置き場は 1 か所です。次の処理は、`docs/ja/projects/` の外の project を `base_path` から見つけます。

- `specdojo-docs-lint history-links`: glob を省略すると、`docs/ja/projects/` の下と、各 project の `base_path` の下の履歴ファイルを検査します。リポジトリの最上位や外を指す `base_path` は対象にしません。
- 文書サイトの採点結果: `docs/ja/projects/<project-id>/execution/` と、各 project の `base_path` の下の `execution_path` から探します。
- 文書サイトの上のメニュー: `docs/ja/projects/` の下に加えて、`docs/` の下の `base_path` にある project を入口に出します。
- `grade`: 対象の型、採点者に渡す参考の型と書き方の標準、`--rulebook-changed` が見る rulebook を、`base_path` が `docs/<locale>/projects/` の下なら `docs/<locale>/specdojo/` から先に探し、無ければ `docs/ja/specdojo/` から探します。この順は `kata_locale` では変わりません。
- `exec run` の検証の適用範囲: `catalog validate` は対象の project の `base_path`（`docs/ja/projects/` の中にあるときは `docs/ja/projects/` 全体）の下の変更に、`validate:history-links` は `docs/ja/projects/` と各 project の `base_path` の下の履歴ファイルの変更に適用します。executor への指示にも同じ範囲を書きます。
- `deliverable trash`: `base_path` の下の文書を `<base_path>/trash/` へ移します。`base_path` が `docs/<locale>/projects/` の下なら、`docs/<locale>/product/` の文書も `docs/<locale>/product/trash/` へ移せます。
- `register renumber` と `register update --topic`: `docs/ja/` に加えて、どれかの project の `base_path` が `docs/<locale>/projects/` の下なら `docs/<locale>/`、それ以外の場所ならその `base_path` の下の参照も書き換えます。

設定が無いか読めないときは、どの処理も `docs/ja/` の下の既定の置き場だけを使います。

全体計画は `project_register_path` の epic を正本とし、`dashboard build` が `execution_path` 配下の `generated/` へ生成します。`timeline_path` の明示指定と旧 `tml-index.yaml` の読み込みは非推奨の警告を出します。未指定でも互換読み込み先は `timeline/` です。新規構成で `timeline_path` は不要です。移行手順は [[specdojo:timeline-design-guide|Timeline からの移行ガイド]] を参照してください。

## 4. projectの非パスキー

| キー                 | 既定値                         | 役割・利用箇所                                                                                                                                                                           |
| -------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`               | project の ID                  | project の名前です。`project add` が書き、`project prepare` が作るロール定義と人の名簿の題名に使います。                                                                                 |
| `integration_branch` | `project/<project-id>/develop` | 別 project の作業ツリーから `register add --project <project-id> --commit` で直接記帳する統合ブランチです。`--project` を省いたときに、今のブランチから project を選ぶ判定にも使います。 |
| `sync`               | `{ "enabled": false }`         | 登録簿の記帳と schedule の実行イベントを、種類ごとの専用ブランチへ同期します。有効にするのが標準です。詳細は「`sync` のキー」を参照してください。                                        |
| `register_sync`      | なし（0.19.0 で廃止）          | 書くと設定の読み込みがエラーで止まります。`sync` への書き換えは「`register_sync` の廃止」を参照してください。                                                                            |
| `project_context`    | `["prj-overview"]`             | edit / review plan へ常に渡す project 共通文書のローカル ID です。空配列 `[]` で無効化できます。`depends_on` や成果物の `based_on` は変更しません。                                      |
| `commit_types`       | なし                           | 登録項目 type（`todo`・`issue` 等）から Conventional Commits type への対応マッピングです。                                                                                               |
| `run`                | `{}`                           | agent 実行、worktree、登録日の表示に関する project 単位の設定です。                                                                                                                      |
| `repos`              | なし                           | project のタスクが変更するプロダクトリポジトリの宣言です。詳細は「`repos`のキー」を参照してください。                                                                                    |
| `evidence`           | なし                           | 成果物の根拠（`evidence_refs`）のハッシュから除く置き場です。詳細は「`evidence` のキー」を参照してください。                                                                             |
| `finalize`           | なし                           | 人の確定のタスクの完了を、承認と読み取れなければ止めるかを選びます。詳細は「`finalize` のキー」を参照してください。                                                                      |
| `coordinator`        | なし                           | この project を統括の project とし、管理する project を宣言します。詳細は「`coordinator` と `coordinated_by` のキー」を参照してください。                                                |
| `coordinated_by`     | なし                           | この project を管理する統括の project を宣言します。詳細は「`coordinator` と `coordinated_by` のキー」を参照してください。                                                               |

project の `integration_branch` は、`repos[].integration_branch` とは別の設定です。前者は project リポジトリ内の登録簿へ直接記帳するブランチ、後者は exec が各プロダクトリポジトリへ変更を統合するブランチを表します。指定した project の統合ブランチはローカルに存在していなければなりません。

### 4.1. `sync` のキー

`projects.<project-id>.sync` は、導入のときに有効にするのが標準の設定です（v0.10.0 から）。リモートの無い環境で記帳が止まらないよう、`enabled` の既定値は `false` にしてあります。手元だけで開発する project には `{ "enabled": false }` と書きます。登録簿が空の間、`orchestrator brief` は、`enabled` が書かれていない project を「まだ決めていない」とみなし、起票より先に準備を案内します。導入の手順と、public のリポジトリでの注意は [[specdojo:register-operation-guide|登録簿運用ガイド]] の「同期を導入する」を参照してください。

専用ブランチは種類ごとに分け、`branches` の下に種類ごとの置き場を書きます。

| キー                          | 既定値                                  | 役割                                                                                                                                   |
| ----------------------------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`                     | `false`                                 | `true` なら register の `--commit` と schedule のイベントを専用 worktree に書き、commit・push します。未設定・`false` は従来動作です。 |
| `remote`                      | `origin`                                | fetch・pull・push に使う登録済みのリモート名です。URL とオプション形式は指定できません。                                               |
| `fetch_timeout_seconds`       | `600`                                   | 専用ブランチの取り込みと記帳で、リモートと通信する Git 1 回（push も含む）の時間の上限（秒）です。1〜86400 の整数を指定します。        |
| `branches.register.branch`    | `project/<project-id>/sync/register`    | 登録簿の個票とイベント（`project_register_path` の配下）を記帳する Git ブランチ名です。                                                |
| `branches.exec-events.branch` | `project/<project-id>/sync/exec-events` | schedule の実行イベント（`execution_path/exec/events/` の配下）を記帳する Git ブランチ名です。                                         |
| `branches.routine.branch`     | `project/<project-id>/sync/routine`     | 統合しない lease のブランチ名。日次報告は、この名前に `-reports` を付けた別ブランチへ送ります。                                        |

```json
{
  "sync": {
    "enabled": true,
    "remote": "origin",
    "fetch_timeout_seconds": 600,
    "branches": {
      "register": { "branch": "project/prj-0001/sync/register" },
      "exec-events": { "branch": "project/prj-0001/sync/exec-events" },
      "routine": { "branch": "project/prj-0001/sync/routine" }
    }
  }
}
```

`branches` とその中の種類は省略でき、省略した種類は既定の名前を使います。2 つの種類に同じブランチは指定できません。`branches` に書ける種類は `register`・`exec-events`・`routine` だけです。

専用ブランチの取り込み（`register branch-merge` と、exec の開始時・統合時の自動の取り込み）と、専用ブランチへの記帳（`--commit`、schedule のイベント、`register branch-push`・`branch-refresh`、routine の lease と報告）は、`fetch_timeout_seconds` に達すると Git とその子プロセスを止め、秒数と設定のキーを示して失敗します。push の時間には pre-push の hook も含みます。止めた push の後の扱いは [[specdojo:register-operation-guide|登録簿運用ガイド]] の「同期の失敗から復旧する」を参照してください。端末の無い実行（cron・CI・バックグラウンドなど）では、認証の入力を端末にも入力の画面（`GIT_ASKPASS`・`core.askPass`・`SSH_ASKPASS` のプログラム）にも求めず、認証が要ることを示して失敗します。credential helper や ssh-agent など、入力の要らない認証を用意してください。端末で前面に動かすときは、Git と ssh の入力にそのまま答えられます。環境変数 `CI` があるときは、端末があっても入力を求めません。

有効時は `integration_branch` よりこの同期先を優先します。`external_projects` 経由の起票も、相手の CLI と project の設定に従います。相手も v0.10.0 以上に更新してください。`--commit` のない register 操作は現在の worktree に書き、`--dry-run --commit` は同期しません。

同期範囲は、register が `project_register_path`、exec-events が `execution_path/exec/events/`、routine の報告ブランチ（`<branches.routine.branch>-reports`）が `execution_path/reports/` です。`register branch-merge`・`branch-push|branch-refresh --sync routine` と guard は報告ブランチを扱います。`branches.routine.branch` 自体は lease の取得・完了の印（`execution_path/routines/leases/`）だけを新たに送る置き場で、統合ブランチへ取り込みません。既存の routine ブランチを lease の置き場として継続し、報告ブランチは統合ブランチから別に作るため、未統合の旧 lease commit も統合履歴に入りません。

routine ごとの取り合いは定義の `policy.lease`（既定 `true`）で選びます。`false` なら lease の commit・push はありません。Job の実行・review 記録、見張りの記録、routine の失敗記録は手元へ保存し、Git に入れません。共有の状態の報告は `routine publish` で UTC の日付ごとに 1 commit へまとめます。見張り・`night-orchestrator`・`trace stale` の報告は手元の状態の報告で、`.gitignore` で外して公開しません。公開済みと同じ写しは取り込み時に片づけ、未公開の写しと衝突するときは報告の取り込みを見送ります。詳細・導入手順は [[specdojo:command-reference-exec|CLIコマンドリファレンス（exec）]] の `routine` を参照してください。

専用 worktree は既存のものを再利用し、無ければ `<worktree_base>/.sync/` の下（ローカル設定の `sync_worktree_root` があればその下）へ作成します。ロックはブランチごとに持ち、元の worktree の fetch とブランチ・worktree の作成だけを共通ロックで直列にします。設定とパスは専用ブランチ上でも解決できる状態にしてください。schedule のイベント読み取りは exec-events のブランチを更新するため通信が必要です。登録簿とイベントの初期作成・復旧は [[specdojo:register-operation-guide|登録簿運用ガイド]] に従います。

### 4.2. `register_sync` の廃止

`projects.<project-id>.register_sync` は `sync` の前の形で、登録簿の記帳と schedule の実行イベントを 1 本の専用ブランチへ同期していました。0.19.0 で廃止し、共有の設定とローカル設定のどちらに書いても設定の読み込みがエラーで止まります。エラーは置き換える `sync` の書き方と移行手順の場所を示します。`doctor` と `notice list` は設定がエラーでも原因と直し方を表示します。

0.19.0 は旧ブランチ（既定 `project/<project-id>/register`）を読みません。未公開・未統合の記帳を失わないよう、移し替えは 0.18.x のうちに終えてから更新してください。手順は [[specdojo:register-operation-guide|登録簿運用ガイド]] の「専用ブランチを `register_sync` から `sync` へ移し替える」です。`register_sync` の期間に書いた登録簿の個票とイベントは、そのまま読めます。

### 4.3. `coordinator` と `coordinated_by` のキー

`projects.<project-id>.coordinator` は、その project を統括の project とし、`coordinator collect` で読む project を宣言します。`projects.<project-id>.coordinated_by` は、管理される側から統括を指します。同じリポジトリの project なら、`config scaffold --coordinator` が両方の宣言をまとめて書きます。設計は [[specdojo:coordinator-orchestrator-guide|統括オーケストレーター設計ガイド]] を参照してください。

| キー                                 | 既定値  | 役割                                                                                                                                                                                                                   |
| ------------------------------------ | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `coordinator.manages`                | なし    | 管理する project の並び（1 つ以上）。値は同じリポジトリの `projects` の ID か、`external_projects` の別名です。                                                                                                        |
| `coordinator.limits.daily_autopilot` | `10`    | 1 日の上限（正の整数）。`coordinator plan draft` の計画 1 つの項目の数と、`coordinator grant` がその日に管理する全 project で autopilot を付ける数の上限です。                                                         |
| `coordinator.messages.enabled`       | `false` | 試験的。統括と、管理する project のオーケストレーターの間の伝言を使うか（真偽値）。                                                                                                                                    |
| `coordinated_by.project`             | なし    | 統括の project。同じリポジトリなら project の ID、別のリポジトリなら統括のリポジトリを指す `external_projects` の別名です。`register update --approval-ref` の参照はこの値で書き、参照先の計画はこの宣言から引きます。 |

```json
{
  "external_projects": {
    "prj-0002": { "path": "../specdojo-prj-0002", "project_id": "prj-0002" }
  },
  "projects": {
    "prj-0000": {
      "coordinator": {
        "manages": ["prj-0001", "prj-0002"],
        "limits": { "daily_autopilot": 10 }
      }
    },
    "prj-0001": { "coordinated_by": { "project": "prj-0000" } }
  }
}
```

設定の読み込みは、どちらの値も `projects` の ID でも `external_projects` の別名でもない値、自分自身を指す値、`manages` の同じ値の重複、正の整数でない `daily_autopilot`、真偽値でない `messages.enabled`、知らないキーを理由とともにエラーにします。`coordinator collect` は、読む前に各値を `(project_id, repository)` へ解決し、2 つの値が同じ鍵になる設定（例: 同じリポジトリを `path: "."` で指す別名と、その project の ID）を拒否します。リポジトリは主の作業ツリーの実パスで比べます。同じ ID でもリポジトリが違う project は別の鍵です。

`coordinator.messages` は試験的な機能の設定で、名前と動きは次の版で変わることがあります。`true` にすると `orchestrator message` で伝言を送れます（[[specdojo:command-reference-orchestrator|CLIコマンドリファレンス（オーケストレーター）]]）。`orchestrator brief` は伝言の件数を返し、`orchestrator attach` は届いた伝言の件数を待ち受けの画面に 1 行で入れるようになります。ほかのコマンドの動きは変わりません。この設定を知らない版の `specdojo` は知らないキーとしてエラーにするため、書く前に、統括の設定を読むすべてのリポジトリの `specdojo` を対応する版に上げてください。

### 4.4. `evidence` のキー

`projects.<project-id>.evidence.exclude` は、カタログの `evidence_refs` がディレクトリを指すときに読まない、`dist` などの生成物の置き場の並びです。grade と `trace stale`・`trace confirm` の根拠のハッシュと、`trace touched` の対象から除きます。

```json
{
  "repos": [{ "name": "app1", "path": "../app1" }],
  "evidence": { "exclude": ["dist", "app1:packages/ui/dist"] }
}
```

- 値は `evidence_refs[].path` と同じ書き方のパスです。プロジェクトリポジトリの中はルートからの相対パス、宣言したリポジトリの中は `<repo>:<path>` で書きます。`base_path` の影響は受けません。書いたパスとその配下だけを除き、ほかの場所にある同じ名前のディレクトリは除きません。glob は使えません。
- 既定では何も除きません（`dist` も読みます）。`node_modules`・`.git`・`generated` という名前のディレクトリは、この設定によらず常に除きます。
- 根拠が、除く置き場そのものや、その中のファイル・ディレクトリを直接指すときは除きません。
- 設定を足す・変えると、除く範囲が変わったディレクトリの根拠はハッシュが変わり、実装が同じでも `trace stale` の一覧に出ます。baseline の取り直し方は [[specdojo:command-reference-deliverables|CLIコマンドリファレンス（成果物と計画）]] の「trace stale / trace confirm」を参照してください。
- 知らないキー、配列でない値、空・絶対パス・リポジトリの外へ出るパス、リポジトリのルート、宣言していないリポジトリ名、glob（`*`・`?`）、同じパスの重複は、設定の読み込みでエラーになります。環境ごとにハッシュが変わらないよう、ローカル設定には書けません。

### 4.5. `finalize` のキー

`projects.<project-id>.finalize.require_approval` は、人の確定のタスク（`execution: human` で、`approach` が `finalize` か `bootstrap-finalize`）の完了を、確定用の result の確定判断が承認と読み取れるときだけ記録するかを選びます。

```json
{
  "finalize": { "require_approval": true }
}
```

| 確定用の result の状態         | 既定（`false`）        | `true` |
| ------------------------------ | ---------------------- | ------ |
| 確定判断が承認                 | 完了を記録する         | 同じ   |
| 確定判断が差し戻し             | 止める                 | 同じ   |
| 確定判断が読み取れない語       | 警告して完了を記録する | 止める |
| 確定判断が未記入（雛形のまま） | 警告して完了を記録する | 止める |
| result が無い                  | 警告して完了を記録する | 止める |

- 止めるときは、`exec complete` が完了を記録せず、理由と直し方を示して終了コード 1 で終わります。`--force` でも記録しません。
- 承認・差し戻しと読み取る語は [[specdojo:exec-human-finalize-standard|Human Finalize 実行標準]] の「本文」に従います。
- 人の確定でないタスクの完了は、この設定で変わりません。
- 既定を `false` にしているのは、確定用の result を書かずに完了を記録してきた project の流れを変えないためです。企業や公共の重要な成果物のように、承認の記録なしに完了させたくない project で `true` にします。
- `true`・`false` 以外の値と知らないキーは、設定の読み込みでエラーになります。環境ごとに判定が変わらないよう、ローカル設定には書けません。

## 5. `run`のキー

`projects.<project-id>.run` に指定します。これらのパスは `base_path` の影響を受けず、リポジトリルート基準です。

| キー                          | 既定値         | 役割・利用箇所                                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `exec_defaults`               | なし           | provider、権限、リトライなどを定義する exec defaults ファイルです。agent を起動する `exec run` が参照します。                                                                                                                                                                                                                                                  |
| `agent_config`                | なし           | `exec_defaults` の旧キーです。互換目的でのみ利用し、新しい設定では `exec_defaults` を使います。                                                                                                                                                                                                                                                                |
| `parent_validations`          | `[]`           | この project だけで追加する親 runner の検証です。`exec_defaults` の `pipeline.parent_validations` の後ろへ指定順に加えます。                                                                                                                                                                                                                                   |
| `parent_validations_exclude`  | `[]`           | 共有の `pipeline.parent_validations` から除外する ID と実行先の組です。除外後に `parent_validations` を追記します。                                                                                                                                                                                                                                            |
| `worktree_base`               | `../worktrees` | `exec run --worktree` / `--auto` と `exec trial` が作る worktree の親です。リポジトリ外を指定します。同期ブランチの専用 worktree も既定でその下の `.sync/` に置きます。                                                                                                                                                                                        |
| `inherit_linked_dependencies` | `true`         | 主の作業ツリーで npm link などの symlink・junction になっている依存を、`npm ci` の後に link 先の公開されるファイル一式の写しで worktree へ引き継ぎます。`false` では lock の公開版のままです。詳細は [[specdojo:exec-worktree-guide\|exec worktree運用ガイド]] を参照してください。                                                                            |
| `register_date_timezone`      | `UTC`          | 登録簿の「登録日」「完了日」を日時から暦日へ変換する IANA タイムゾーン名です。例は `Asia/Tokyo` です。`init` と `config init` は、新しい project に実行した環境の時間帯を書きます（UTC のときと読み取れないときは書きません）。すでにある設定への足し方は [[specdojo:register-operation-guide\|登録簿運用ガイド]] の「状態遷移とコマンド」を参照してください。 |
| `log_retention_days`          | `7`            | 項目が閉じてから実行のログと計測を手元に残す日数です。0 以上の整数か、消さない `false` を指定します。詳細は [[specdojo:plan-result-lifecycle-guide\|plan/resultライフサイクルガイド]] の「閉じた項目のログと計測の削除」を参照してください。                                                                                                                   |

`exec_defaults` のファイルには、provider ごとの `providers.<provider>.agent_timeout_seconds` で agent の CLI の 1 回の起動の時間の上限（秒）を書けます。未指定なら上限はありません。上限に達すると、runner は CLI のプロセスグループを SIGTERM、10 秒後に SIGKILL で止め、run を block にして理由にこのキーを残します。書き方と動きは [[specdojo:exec-config-guide|exec設定ガイド]] の「exec-defaults」を参照してください。

Windows では、`exec_defaults` の `command_template` などの agent のコマンドを Git for Windows の `bash.exe` で動かします。`bash.exe` の場所は設定ファイルではなく、環境変数 `SPECDOJO_GIT_BASH` に絶対パスで指定します。指定しなければ、`git` の場所と既定の導入先から探します。詳細は [[specdojo:exec-config-guide|exec設定ガイド]] の「Windows での起動」を参照してください。

`parent_validations` の要素は、共有 defaults と同じく検証 ID、または `{ "id": "<id>", "repo": "<repo>" }` です。共有 defaults を複製せず、プロダクトリポジトリを持つ project だけに検証を追加できます。たとえば `prj-0002` だけで `specdojo-lp` の型と lint を検査する設定は次のとおりです。

```json
{
  "projects": {
    "prj-0002": {
      "repos": [{ "name": "specdojo-lp", "path": "../specdojo-lp" }],
      "run": {
        "exec_defaults": ".specdojo/exec-defaults.yaml",
        "parent_validations": [
          { "id": "typecheck", "repo": "specdojo-lp" },
          { "id": "lint-ts", "repo": "specdojo-lp" }
        ]
      }
    }
  }
}
```

除外を指定しない場合、有効な一覧は「共有 defaults の `pipeline.parent_validations` → project の `run.parent_validations`」の順です。同じ ID と実行先の組が両方にある場合は重複として agent 起動前にエラーになります。追加も除外も省略した project には共有 defaults だけが適用されるため、`repos` を持たない別 project はプロダクトリポジトリ向けの追加検証に影響されません。許可される ID は [[specdojo:exec-config-guide|exec設定ガイド]]、実行結果の記録は [[specdojo:exec-outcome-guide|exec結果の判定・再開ガイド]] を参照してください。

共有検証を減らす場合は `run.parent_validations_exclude` を指定します。要素の形式は `parent_validations` と同じです。有効な一覧は「共有の `pipeline.parent_validations` から除外 → `run.parent_validations` を追記」の順になり、共有一覧の残りと追記分の順序を保ちます。除外を省略するか `[]` にした project は従来どおりです。共有 defaults のほかの設定や、別 project の検証は変わりません。

たとえば共有一覧が `lint-fm`・`lint-md`・`lint-ts`・`typecheck`・`test-unit`・`test-integration`・`validate-schema` の場合、`prj-0002` の `run` を次のようにすると、`lint-fm`・`lint-md` と `specdojo-lp` の `typecheck` だけが有効になります。`repos` は上の例と同じ宣言を使います。

```json
{
  "exec_defaults": ".specdojo/exec-defaults.yaml",
  "parent_validations_exclude": [
    "lint-ts",
    "typecheck",
    "test-unit",
    "test-integration",
    "validate-schema"
  ],
  "parent_validations": [{ "id": "typecheck", "repo": "specdojo-lp" }]
}
```

除外の ID だけの指定は `{ "id": "<id>", "repo": "project" }` と同じで、同じ ID の別リポジトリ向け検証には一致しません。未知の ID、不正な要素、共有一覧に存在しない ID と実行先の組の除外、除外一覧内または最終一覧内の組の重複は agent 起動前に設定エラーになります。除外前の共有一覧自体も検証します。除外は project の追加分には適用せず、除外した組を `parent_validations` で末尾に戻すことはできます。共有 defaults に新しく追加された検証は、除外に指定しない限り継承します。

`config init` は一般既定の `../worktrees` ではなく、実行したリポジトリのディレクトリ名から作る `../<リポジトリ名>-worktrees` を `worktree_base` へ明示します。例えば `app1-specdojo/` で実行した場合は `../app1-specdojo-worktrees` です。

`config init` は、設定した配置から生成物を除外する `.gitignore` の行も導きます。既定の行は `node_modules/`、`.specdojo/doc-index.json`、`docs/**/generated/*`、`!docs/**/generated/.gitkeep`、`docs/**/execution/exec/.locks/`、`docs/**/execution/runs/**/*.log` などです。秘密情報と手元の設定の行も足します（[[specdojo:command-reference-setup|CLIコマンドリファレンス（導入・設定）]]）。`base_path` が `docs/` の外にある場合は `<base_path>/**/generated/*` などを追加し、`base_path` が無い場合は各パス設定から導いた行を追加します。リポジトリ外を指すパスは対象にしません。配置を変えた後は `config init` を再実行すると、足りない行だけが追記されます。

## 6. `repos`のキー

`projects.<project-id>.repos` は、プロジェクトリポジトリとは別のプロダクトリポジトリを配列で宣言します。プロジェクトリポジトリ自身は宣言しません。キーを省略した project（または空配列）は、従来どおりプロジェクトリポジトリ 1 つだけを扱います。

| キー                       | 必須 | 既定値                                  | 役割・利用箇所                                                                                                                                                     |
| -------------------------- | ---- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `name`                     | 必須 | なし                                    | `targets`・`paths` の接頭辞に使うリポジトリ名です。`[a-z0-9-]` だけを使い、project 内で一意です。`project` は予約名で使えません。                                  |
| `path`                     | 必須 | なし                                    | リポジトリのルートです。SpecDojo ルートからの相対パスで書きます。利用時には実在するディレクトリが必要です。                                                        |
| `integration_branch`       | 任意 | そのリポジトリの現在のブランチ          | exec が変更を統合する先のブランチです。exec branch もこのブランチの先端から作ります。                                                                              |
| `preview_branch`           | 任意 | なし                                    | `guarded-push --repo` が統合ブランチの先端を fast-forward だけで送ってよい公開用のブランチ（例: `site/next`）です。                                                |
| `integration_strategy`     | 任意 | `merge`                                 | `merge` は merge commit、`ff` は早送りだけで統合します。`branch-only` は作業ブランチを保持してプロダクト側の PR レビューに渡します。                               |
| `branch_template`          | 任意 | `feature/{topic}`                       | プロダクトの作業ブランチ名です。`{id}` または `{topic}` を含めます。                                                                                               |
| `setup`                    | 任意 | 両方 `true`                             | worktree 作成時の準備の有無です。`install`（依存導入）と `build`（生成物の build）を真偽値で指定します。                                                           |
| `private`                  | 任意 | `false`                                 | 公開しないリポジトリであることの宣言です。`true` にすると、exec がその中身を実行の記録に残しません。範囲は「非公開のリポジトリの宣言」を参照してください。         |
| `commit_types`             | 任意 | なし                                    | このリポジトリ固有の登録項目 type から Conventional Commits type への対応マッピングです。project の指定より優先されます。                                          |
| `commit_subject_template`  | 任意 | `{type}({scope}): {title}`              | register の exec がプロダクトへ積む commit の 1 行目を指定します。                                                                                                 |
| `commit_subject_source`    | 任意 | `change`                                | commit の 1 行目の `{title}` に入れる文です。`change` は executor が報告したその回の変更の要約、`item` は項目のタイトルを使います。                                |
| `merge_message_template`   | 任意 | `Merge branch '{branch}' into {target}` | register の exec がプロダクトへ積む merge commit のメッセージを指定します。改行で本文も指定できます。                                                              |
| `commit_body`              | 任意 | `true`                                  | executor が報告した変更の理由と要点を、register の exec がプロダクトへ積む commit の本文に入れます。`false` にすると入れません。                                   |
| `commit_body_instructions` | 任意 | なし                                    | 本文の言語や書き方の決まりです。言語の指定は題名にも使います。executor への指示に足します。`commit_body` が `false` のときは指定できません。                       |
| `rerun_commit`             | 任意 | `numbered`                              | 同じ項目を流し直したときの commit の形です。`numbered` は新しい commit を積み、1 行目が重なるときに `(run N)` を付けます。`fixup` は `fixup!` の commit にします。 |

register の worktree 実行では、`exec run --integration-branch <repo>=<branch>` により `integration_branch` を run ごとに上書きできます。統合先の優先順位は「run の指定 → `repos[].integration_branch` → そのリポジトリの現在のブランチ」です。統合先は run の開始時に記録するため、実行中に `integration_branch` や現在のブランチを変えても、その run の統合先は変わりません。指定方法、ローカルブランチの検査、並列実行と再開時の扱いは [[specdojo:command-reference-exec]] を参照してください。

`preview_branch` は、文書サイトの開発中の版のように、統合ブランチの内容をそのまま公開するブランチを宣言します。宣言したリポジトリでだけ、`specdojo guarded-push --repo <name> --branch <preview_branch>` が統合ブランチ（`integration_branch`、省略時は `develop`）の先端を送ります。送り方と表示は [[specdojo:command-reference-orchestrator]] の `guarded-push` を参照してください。統合ブランチと同じ名前、`main`・`master`・`develop`・`HEAD`、`main/`・`master/`・`develop/`・`release/`・`exec/`・`feature/`・`hotfix/`・`project/`・`refs/`・`tags/` で始まる名前、Git のブランチ名として不正な名前は宣言できません。

`commit_types` は項目の type ごとに既定の commit type を上書きします。値は個票の `commit_type` と同じ 11 種類（`feat`・`fix`・`docs`・`refactor`・`test`・`chore`・`perf`・`build`・`ci`・`style`・`revert`）です。空文字や一覧外の値は設定読み込み時にエラーになります。未指定のキーは「個票の `commit_type` → `repos[].commit_types` → `projects.<project-id>.commit_types` → 既定対応」の順に解決します。`commit_scope` は個票で指定した場合だけ使います。

既定対応は `issue` が `fix`、`todo`・`change-request`・`epic` が `feat`、`decision`・`note`・`handoff`・`question`・`risk` が `docs` です。未知の type は `chore` にフォールバックします。たとえば、project に `"commit_types": { "todo": "chore", "issue": "fix" }`、ドキュメント用の repo に `"commit_types": { "todo": "docs" }` を設定すると、その repo の todo は `docs`、他の repo の todo は `chore` になります。個票で `commit_type` を明示すれば、設定より優先されます。

`commit_subject_template` と `merge_message_template` はプロダクトリポジトリごとに独立して指定できます。設定がない場合、commit の 1 行目は `feat: 機能追加` のような Conventional Commits の形、merge commit は Git の標準の `Merge branch '<作業ブランチ>' into <統合先>` になります。SpecDojo の記録のリポジトリの start・review・wait・merge などの記帳には適用しません。

作業ブランチ・commit・merge commit を以前の既定（`exec/<project-id>-<ID>` と `exec(register <ID>): <タイトル>`、本文なし）へ戻すには、`repos` の要素に次の 5 つを足します。

```json
{
  "branch_template": "exec/{project}-{id}",
  "commit_subject_template": "exec(register {id}): {title}",
  "commit_subject_source": "item",
  "merge_message_template": "exec(register {id}): {title}",
  "commit_body": false
}
```

使える変数は次の 8 種類です。未知の変数、対応しない波括弧、空白だけのテンプレートは設定エラーです。値の中の波括弧は再展開しません。

| 変数        | 値                                                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `{id}`      | 登録項目の ID（例: `PJR-AB12`）                                                                                                 |
| `{project}` | project ID（例: `prj-0001`）                                                                                                    |
| `{topic}`   | 個票ファイル名 `pjr-ab12-<topic>.md` の topic 部分。個票パスがない場合は小文字の項目 ID                                         |
| `{type}`    | 個票・repo・project・既定対応の優先順で解決した commit type                                                                     |
| `{scope}`   | 個票の `commit_scope`。未指定なら空文字                                                                                         |
| `{title}`   | commit では executor が報告した変更の要約（`commit_subject_source`）、merge では項目のタイトル。改行などの空白は 1 つにまとめる |
| `{branch}`  | そのプロダクトの実際の作業ブランチ名                                                                                            |
| `{target}`  | run の上書きを含む、そのプロダクトの実際の統合先                                                                                |

commit／merge の scope が空のときは、テンプレートに書いた `({scope})` を括弧ごと取り除きます。たとえば `{type}({scope}): {title}` は `feat: 機能追加` になります。commit のテンプレートは空白と改行を 1 つの空白にまとめて 1 行にします。merge のテンプレートは本文の改行を保ちます。どちらも 1 行目は従来どおり最大 100 文字（超過時は末尾を `…` にして切り詰める）です。本文の末尾には設定にかかわらず `Refs: <project-id>:<ID>` を付けます。テンプレート自身に同じ `Refs:` 行があっても、末尾に 1 回だけ置きます。

同じ項目の commit を探すとき（流し直しの数え方、題名の言語の判定、`register log`・`register show` など）は、次の 3 つの形の `Refs:` を読みます。

| 形                                   | 例                               | 自分の項目として数える条件                   |
| ------------------------------------ | -------------------------------- | -------------------------------------------- |
| `<ID>`                               | `Refs: PJR-AB12`                 | ID が同じ                                    |
| `<project-id>:<ID>`                  | `Refs: prj-0001:PJR-AB12`        | project ID と ID が同じ                      |
| `<リポジトリの値>/<project-id>:<ID>` | `Refs: a1b2c3/prj-0001:PJR-AB12` | 上に加えて、値が自分のリポジトリのものと同じ |

リポジトリの値は、同じ project ID を使う別々のプロジェクトリポジトリを見分ける 6 桁の英数字です。この版は、値の付いた形を読むだけで書きません。自分の値は、プロジェクトリポジトリの手元とリモート追跡のブランチにある、値の付いた最も新しい記帳の commit（登録簿と実行の記帳）から知ります。そのような commit が無ければ、値の付いた commit はどれも自分の項目として数えません。

commit の `{title}` には、executor が報告の `commit_subjects` 欄（`{"repo":"<name>","subject":"<題名>"}` の配列）に、変えたリポジトリごとに書いた、その回の変更の要約を使います。type と scope は runner が付けます。同じ項目を流し直すときは、executor への指示に前回までの 1 行目を渡し、前回との違いを書くよう求めます。

題名と本文の言語は、リポジトリごとに次の順で決まります。runner は、使う言語を executor への指示に書きます。

1. `commit_body_instructions` に言語の指定があれば、題名にもその言語を使います。
2. 作業 worktree の履歴にある直近の commit の 1 行目（最大 10 件）の過半数が日本語か英語なら、その言語を使います。この 1 行目は、書き方の例としても executor に渡します。merge、SpecDojo の記帳、bot の commit、同じ項目の commit と、`Initial commit` やバージョン番号だけのものは除きます。
3. 履歴がないか、どちらとも決まらないときは `output_locale` を使います。日本語と英語以外で書くリポジトリでは、`commit_body_instructions` に言語を書いてください。

題名の扱いは次のとおりです。

- runner は、重ねて書いた type の接頭辞、`fixup!` などの接頭辞、括弧や行頭の登録簿の ID、`(run N)`、文末の句点を取り除きます。
- 報告がない、空、複数行である、登録簿の ID や SpecDojo の内部の用語が残る、1 行目が 100 文字を超える、のどれかに当たるときは、項目のタイトルを使います。理由は run の `integrate.log` と標準出力に記録し、run は止めません。内部の用語の検査は `SpecDojo` や `plan.md` のような明らかなものに限り、項目のタイトルか、そのリポジトリの既存の commit（merge を除く）の 1 行目にもある用語は通します。登録簿の ID は、履歴にあっても通しません。
- executor への指示では、題名の書き出し（大文字・小文字を含む）を、そのリポジトリの直近の題名に合わせるよう求めます。それでも `commit-msg` hook が題名を拒んだときは、項目のタイトルで 1 度だけ commit をやり直し、理由を `integrate.log` と標準出力に記録します。項目のタイトルも拒まれるか、ほかの hook が失敗したときは、やり直さずに止まります。
- 作業 worktree の履歴に、同じ項目の `Refs:` を持ち 1 行目が同じ commit（merge を除く）があるときは、末尾に空白と `(run N)`（N は 2 回目以降の通番）を付けます。項目のタイトルを使うときは、同じ項目の commit があれば必ず付けます。1 行目が 100 文字を超える場合は、番号を残して題名の側を切り詰めます。
- 前の作業ブランチを統合先へ入れていないときは、その commit を数えません。積む先の履歴に同じ 1 行目がなく、手元に残るブランチによって番号が変わるのを避けるためです。
- `--resume` で再開した executor が報告しなかったリポジトリには、同じ run の前の試行の報告を使います。
- `commit_body` が `false` でも同じように働きます。executor/reporter の pipeline を使わない run には報告がないため、項目のタイトルを使います。
- `commit_subject_source` を `item` にすると、executor に題名を求めず、いつも項目のタイトルを使います。`commit_subject_template` に `{title}` がないときも同じです。

git-flow で develop へローカル統合する場合の `repos` 要素の例です。作業ブランチ（`feature/{topic}`）と commit・merge commit の形は既定のままで、`ff` で早送りだけを許可します。

```json
{
  "name": "app1",
  "path": "../app1",
  "integration_branch": "develop",
  "integration_strategy": "ff"
}
```

GitHub flow で作業ブランチを保持して PR レビューへ渡す場合の例です。`branch-only` では runner が merge commit を作らないため、`merge_message_template` は使いません。作業ブランチ名には項目の commit type と topic を使います。

```json
{
  "name": "app1",
  "path": "../app1",
  "integration_branch": "main",
  "integration_strategy": "branch-only",
  "branch_template": "{type}/{topic}",
  "commit_subject_template": "{type}: {title}"
}
```

`commit_body` を `false` にしていないリポジトリでは、上流の読み手に向けた変更の理由と要点を commit の本文に入れます。本文は executor が報告の `commit_bodies` 欄（`{"repo":"<name>","body":"<本文>"}` の配列）に、変えたリポジトリごとに書きます。runner は本文を 1 行目と `Refs:` の行の間に置き、merge commit には入れません。統合方式（`merge`・`ff`・`branch-only`）によらず同じ形です。

```text
fix: 日付の境界を正しく扱う

月末をまたぐ集計で翌月の初日が抜けていたため、
終端の比較を「以下」に改めた。

Refs: prj-0001:PJR-AB12
```

- executor への指示は、skill `specdojo-commit-message` のプロダクトリポジトリ向けの書き方と同じ決まりを渡します。リポジトリ固有の言語や書き方は `commit_body_instructions` で足し、そちらを優先します（例: `"Write the body in English."`）。
- runner は、本文にある runner の記録用の行（`Refs:`・`Register-Event:`・`Integrated-Exec-Commit:`・`Folded-Exec-Commits:` で始まる行）を取り除きます。`Transition:`・`Status:`・`Reason:`・`Executor:`・`Reporter:` で始まる行は、内容を残して箇条書きにします。文の途中にあるこれらの語は変えず、折り返しで行頭に来ることもありません。
- runner は行末の空白と連続する空行を整え、1 行を 100 文字以内に折り返します（commitlint の `body-max-line-length`）。`Refs: <project-id>:<item-id>` の行は、どの設定でも最後に 1 行だけ残ります。
- executor が本文を書かなかったリポジトリ、`commit_body` を `false` にしたリポジトリ、executor/reporter の pipeline を使わない run の commit は、1 行目と `Refs:` の行だけです。

`rerun_commit` を `fixup` にしたリポジトリでは、同じ項目を流し直したときの commit の 1 行目を `fixup! <同じ項目の最初の commit の 1 行目>` にします。PR の前に `git rebase -i --autosquash` で最初の commit に畳めます。runner は統合先の履歴を書き換えません。前の commit に畳む（amend する）形は用意していません。流し直しで報告された題名は使いません。

- 最初の commit は、作業 worktree の履歴にある同じ項目の `Refs:` を持つ merge でない commit のうち、1 行目が `fixup!` で始まらない最も古いものです。`fixup!` の 1 行目は autosquash が一致を探せるよう、100 文字を超えても切り詰めません。
- 本文（`commit_body`）と `Refs:` の行は `numbered` と同じ形で入ります。流し直しの数え方も同じで、`fixup!` の commit も同じ項目の commit として数えます。autosquash の `fixup` は畳まれる側の commit のメッセージだけを残すため、畳んだ後の commit には最初の commit の本文と `Refs:` の行が残り、`fixup!` の commit の本文は残りません。
- 最初の commit が見つからない場合（`fixup!` の commit だけが残っている場合など）は、`numbered` の形で commit し、理由を run の `integrate.log` と標準出力に記録します。
- 統合方式との組み合わせは次のとおりです。`ff` では `fixup!` の commit が統合先に直に並び、`merge` では統合ごとの merge commit の間に並びます。どちらも `--rebase-merges` を付けずに rebase すると merge commit を除いて直線に並べ直し、`fixup!` の commit を最初の commit に畳みます。`branch-only` で保持した作業ブランチの上で再開した commit も同じく畳めます。保持した作業ブランチを統合先へ入れずに新しく流した run は、統合先から前の commit が見えないため 1 回目の形になります。

PR の前に畳む手順の例です。`<base>` は PR の統合先（例: `upstream/main`）です。

```sh
git switch -c pr/<topic> develop
git rebase -i --autosquash <base>
```

`git config rebase.autoSquash true` にすると `--autosquash` を省けます。統合先の `develop` 自体は書き換えず、PR 用のブランチの上で畳みます。

`branch_template` の変数は上表の `{project}`・`{id}`・`{topic}`・`{type}`・`{scope}`・`{title}` の 6 個です。`{branch}`・`{target}` は使えません。`{id}` も `{topic}` も含まない値、未知の変数、不正な波括弧、空白や `..` など Git のブランチ名に使えない文字を含む値は設定エラーです。展開後の名前も開始時に Git で検証し、空の scope や空白を含む title で不正になった場合は停止します。名前の自動修正・連番付与は行いません。register 以外のタスクでは `{topic}` は task ID の小文字、`{title}` は task ID、`{type}` は `feat`、`{scope}` は空文字です。タイトルが空の項目の `{title}` は項目の ID です。

`branch_template` を指定しない場合の `feature/{topic}` だけは、topic のうちブランチ名に使えない文字を `-` に置き換え、空になるときは小文字の ID を使います。そのため、topic の無い個票や schedule のタスクでも `feature/pjr-ab12` のような有効な名前になります。

名前の優先順位は、再開時の runner 記録 → `exec run --branch <repo>=<name>` → `branch_template` → 既定値です。別項目の記録や、手で作ったブランチなど既存の管理外ブランチと名前が重なる場合は、register の start より前に停止し、topic の変更、`--branch`、`branch_template` の設定を案内します。同じ項目の再開では、設定や topic や既定値が変わっても記録された名前を使い、異なる `--branch` は拒否します。既定値が `exec/{project}-{id}` だった版で始めた run も、再開では `exec/` の名前を使い続けます。SpecDojo の記帳用リポジトリの `exec/{project}-{id}` は変更しません。

対応記録は各プロダクトの Git 共通管理ディレクトリの `specdojo/product-branches/` に置き、項目の修飾 ID・ブランチ名・開始 commit を保存します。全 worktree とプロジェクトで共有し、名前の予約は排他的に作成します。再開と片付けはこの記録を参照し、`exec/` 以外の名前でも動きます。旧 run の記録がない場合だけ、従来の名前を互換用に探索します。

`ff` は統合先を作業ブランチの先端へ進め、merge commit を作りません。統合先が作業ブランチの祖先でない場合は、どのリポジトリも統合する前に理由を示して停止します。統合直前にも祖先関係を確かめ、checkout されていない統合先は比較交換で更新します。再開時にも `ff` の worktree へ統合先を自動 merge せず、rebase もしません。利用者が履歴を整理してから同じ run を再開します。`merge` の既定動作は変わりません。

GitHub flow などで PR レビューを必須にするリポジトリには、`"integration_strategy": "branch-only"` を指定します。`integration_branch` は exec branch の作成元と、プロダクト側で PR を作る際の統合先の目安です。runner は統合先へ merge せず、push・PR 作成（`gh` を含む）も行いません。プロダクトの commit とプロジェクトの記帳が成功すると、プロジェクト側は通常どおり `review` へ進み、result に `branch-only`（未統合）、exec branch 名、trace key を残します。プロダクト側のレビューやリリースが完了したことは意味しません。

成功後は全 worktree を撤去し、`branch-only` の exec branch だけを残します。利用者はその branch を必要な承認のもと push し、プロダクト側の手順で PR を作成します。squash merge でも追跡できるよう、commit メッセージの `Refs: <project-id>:<item-id>` を保持してください。失敗時は worktree と branch を残して `--resume` で再開し、`branch-only` の worktree へ統合先を自動で取り込みません。同じ項目を新規実行する際に保持済み branch があると停止するため、既存 run を再開するか、プロダクト側の作業を終えて branch を退避・削除してから実行します。`exec worktree prune` は未統合の branch を削除しません。

```json
{
  "base_path": "docs/ja/projects/prj-0001",
  "project_register_path": "controls/project-register",
  "repos": [
    {
      "name": "app1",
      "path": "../app1",
      "integration_branch": "main",
      "integration_strategy": "branch-only",
      "setup": { "install": true, "build": false }
    }
  ]
}
```

`targets`（個票・job）、`paths`（job）、成果物カタログの `base_path`・`path`・`evidence_refs[].path` では、`<repo>:<path>`（例: `app1:src/auth/token.ts`）でプロダクトリポジトリ内のパスを指定します。どれも同じ解決（`src/shared/repo-resolver.ts`）を通り、値の区別は次の規則に従います。

- `:` より前の接頭辞が宣言済みのリポジトリ名なら、そのリポジトリのルートからの相対パスとして扱います。空のパス、絶対パス、リポジトリの外へ出るパス（`..` を含むもの、symlink でリポジトリの外を指すもの）はエラーです。
- それ以外の値は従来どおりです。`targets` では doc id（例: `prj-0001:pjr-index`、`ifx-cmd`）、`paths` ではプロジェクトリポジトリ内のパスとして扱います。
- カタログの `base_path`・`path`・`evidence_refs[].path` は doc id を書く場所ではないため、宣言していないリポジトリ名（`[a-z0-9-]` の接頭辞）を `<name>:` で書くと `catalog validate` のエラーになります。
- カタログの `<repo>:` の `base_path` の下にある相対の `base_path`・`path` は、同じリポジトリの中に解決します。先頭が `/` の値は従来どおりプロジェクトリポジトリのルートに戻ります。
- `evidence_refs[].path` の存在と re-export だけのファイルの検査は、宣言したリポジトリの中で行います。
- プロダクトリポジトリの文書の doc id は `.specdojo/doc-index.json` に入りません。`index lookup` と exec の doc id の `targets` は、プロジェクトの索引に無い id を宣言したリポジトリの `docs/` から探し、`<repo>:<path>` に解決します。`<repo>:<id>` はそのリポジトリだけを探します。プロジェクトの索引にある id はプロジェクト側を優先します。修飾しない id が 2 つ以上のリポジトリにある場合は曖昧としてエラーにし（exec では変更範囲を不明として扱います）、`<repo>:<id>` で書くよう求めます。文書サイトの wikilink も同じ規則です（「文書サイトへの取り込み」を参照）。
- カタログの成果物が `<repo>:<path>` に解決される場合、schedule のタスクの exec plan と result の `targets` はその `<repo>:<path>` になります。commit はそのリポジトリの task worktree で行い、evidence の変更も同じ `<repo>:<path>` で記録します。plan と result はプロジェクトリポジトリの `execution_path` に置きます。
- `grade list`・`grade run` のカタログ探索は、宣言したリポジトリの成果物をそのリポジトリで読みます。評価結果（指摘と最新の grade）はプロジェクトの `<execution_path>/grade/results/<repo>/` に保存し、宣言したリポジトリには書きません。手元に無いリポジトリの成果物は探索から落とさずエラーにします。

解決は、リポジトリの識別（プロジェクトリポジトリ・`repos`・`external_projects`）、参照する版（実行中の exec の task worktree か、統合先の本体の作業ツリーか）、読み書きの権限（読むだけか、exec が変えてよいか）を返します。カタログ・wikilink・`evidence_refs` の参照は読むだけで、別の checkout を変えません。exec が変えてよいのは、プロジェクトリポジトリと、実行中のタスクの worktree に含まれる宣言済みリポジトリ（worktree を使わない実行では本体）だけです。`external_projects` は常に読むだけです。

リポジトリが手元に無い（clone していない、`path` が違う）場合、その中のファイルを読む・確かめる操作は、リポジトリ名と解決先を示してエラーにします。`evidence_refs` では「パスが無い」とは別の「手元に無い」として報告します。確かめられない参照を通すと、実装を指さない根拠を見逃すためです。設定の読み込みと、そのリポジトリを使わない操作は止めません。

`setup` の `install` は追跡済みの `package-lock.json` ごとの `npm ci`、`build` はリポジトリに `.specdojo/specdojo.config.json` がある場合の `specdojo build` です。対象が無いリポジトリでは、`true` でも何も実行しません。

`repos` を宣言した project の `exec run --worktree` と `exec worktree prepare` は、タスクごとに次の worktree を作ります。宣言の無い project は従来どおり `<worktree_base>/<task-id>/` の直下に 1 つだけ作ります。

- `<worktree_base>/<task-id>/project/`: プロジェクトリポジトリの worktree です。agent の作業ディレクトリ（`cwd`）になります。`project` が予約名なのはこのためです。
- `<worktree_base>/<task-id>/<name>/`: 宣言した各リポジトリの worktree です。exec branch は run の `--integration-branch`、`integration_branch`、現在のブランチの順で解決した統合先の先端から作ります。

agent には、各 worktree の絶対パスを次の環境変数で渡します。

| 環境変数                | 値                                                    |
| ----------------------- | ----------------------------------------------------- |
| `SPECDOJO_REPO_PROJECT` | プロジェクトリポジトリの worktree                     |
| `SPECDOJO_REPO_<NAME>`  | `<name>` の worktree。`<NAME>` は大文字で、`-` は `_` |
| `SPECDOJO_REPO_NAMES`   | 宣言したリポジトリ名を宣言順にカンマで区切ったもの    |

agent の起動コマンドには、provider ごとにプロダクト worktree への書き込み許可を runner が付け足します。`exec-defaults.yaml` の `command_template` を変える必要はありません。

| provider      | 付け足す引数                                                     | 制約                                                                                                           |
| ------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `claude`      | `--add-dir <path>...` と `--allowedTools 'Edit(//<path>/**)'...` | mode 別 settings の `Edit` 許可は作業ディレクトリ相対のため、絶対パスの許可を別に渡す                          |
| `codex`       | `--add-dir <path>`（リポジトリの数だけ）                         | `--sandbox workspace-write` の書き込みルートに加わる。`.git` は codex の仕様で読み取り専用のまま               |
| `antigravity` | `--add-dir <path>` と単一の `--settings` JSON                    | `agent launch` が役割と宣言済み worktree から生成する。review / report は書き込みと command / MCP を拒否する。 |
| `copilot`     | `--add-dir <path>`（リポジトリの数だけ）                         | 書き込みはテンプレートの `--allow-tool write` に従う                                                           |
| `opencode`    | なし（`OPENCODE_CONFIG_CONTENT` を起動コマンドの前に付ける）     | 下記の inline config で許可する。`command_template` に `--agent <name>` が無いと起動前に止まる                 |

OpenCode は起動引数に追加ルートの指定を持たないため、runner は `OPENCODE_CONFIG_CONTENT` で、起動コマンドの `--agent` が選ぶ agent の `permission.external_directory` を「全拒否、プロダクト worktree だけ許可」に差し替え、同じ worktree の `permission.edit` を許可に加えます。`external_directory` は絶対パス（`<path>/**`）、`edit` は作業ディレクトリ（プロジェクトの worktree）からの相対パス（`../<name>/**`）で照合されるため、それぞれの形で渡します。inline config は agent 定義の frontmatter より後に読まれるため上書きされません。継承した `OPENCODE_CONFIG_CONTENT` の他項目は保持します。

対話型オーケストレーターは `specdojo orchestrator launch` が同じ `repos` を読み、プロダクトリポジトリ本体のルートを許可します。Claude Code、Codex、GitHub Copilot は上表と同じ引数規則です。OpenCode は起動時の inline config で、exec と同じ形で、選択 agent の `permission.external_directory` を「全拒否、宣言済みルートだけ許可」に差し替え、宣言済みルートの `permission.edit` を起動場所からの相対パスで許可します。この設定はオーケストレーターのプロセスだけに適用され、agent 定義や利用者の設定ファイルは書き換えません。`repos` を省略した project では追加の引数・設定を渡しません。

agent 実行の前後で行う保護設定（`package.json`、CI 設定など）と Git 状態（HEAD・ローカル設定・branch・tag・stash・hook・global の設定）の検査は、プロダクト worktree にも同じ一覧で行います。evidence の変更ファイルは、プロダクト側を `<name>:<path>` で記録します。

プロダクトリポジトリの変更は、`exec run --worktree` の統合段で runner がリポジトリごとに commit し、宣言順にプロダクトの設定方式を処理し、最後にプロジェクトを統合します。統合の順序、失敗時の部分状態、再開は [[specdojo:multi-repository-guide|複数リポジトリの運用ガイド]] の「複数リポジトリの worktree と統合順序」と「複数リポジトリの統合の失敗と再開」を参照してください。`exec worktree commit` はプロダクト側を統合しないため、プロダクト worktree に未 commit の変更か exec branch の commit が残るタスクは、プロジェクト側の commit の前に停止します。撤去は、全リポジトリの worktree が撤去できることを確かめてからまとめて行います。

exec worktree の中で設定を読む場合（agent が worktree で `specdojo` を実行する場合など）、`path` の代わりに同じタスクの `<worktree_base>/<task-id>/<name>/` へ解決します。

`repos` を宣言した project では、`specdojo config scaffold --workspace` を実行すると、リポジトリルートに VS Code のマルチルートワークスペース（`<project-id>.code-workspace`）を生成できます。ワークスペースの `folders` にはプロジェクトリポジトリ（`.`）と宣言した各プロダクトリポジトリ（`repos[].path`）が宣言順に並び、VS Code で 1 つのウィンドウから両リポジトリを同時に操作できます。既存のワークスペースファイルは `--force` を付けない限り上書きしません。

設定の読み込み時に、次の誤りを対象（`projects.<project-id>.repos[<n>]`）と原因を示すエラーにします。誤りは全 project 分をまとめて表示します。

- `name` が `[a-z0-9-]` 以外の文字を含む、または同じ project 内で重複している。
- `name` がいずれかの project ID と同じである。`<name>:<...>` が doc id とリポジトリのパスのどちらか区別できなくなるためです。
- `name` が予約名 `project` である。プロジェクトリポジトリの worktree のディレクトリ名と重なるためです。
- `path` が空、絶対パス、または実在するファイルなどディレクトリでないものを指す。
- 宣言に無いキーがある、`integration_branch` が空文字、`integration_strategy` が `merge` / `branch-only` / `ff` 以外、`setup` の値が真偽値でない。
- `preview_branch` が統合ブランチと同じ名前、予約された名前、または Git のブランチ名として不正である。

未配置の `path` は設定読み込みを止めず、project ID・リポジトリ名・設定の `path`・解決先を標準エラーに警告します。共有設定とローカル設定を合成した後に判定し、同じ宣言と解決先への警告はプロセス内で 1 回だけ出します。`exec validate --records-only` など、そのリポジトリを使わない操作は実行できます。worktree の準備・統合や `<repo>:<path>` の実パス解決など、利用する操作では未配置のリポジトリと解決先を示して停止します。

設定の形は `docs/specdojo/schemas/v1/specdojo-config.schema.yaml` でも検証できます。リポジトリ名と project ID の重複や、実在する `path` がディレクトリかどうかは schema で表せないため、CLI の読み込み時の検証が正本です。

### 6.1. 文書サイトへの取り込み

`@specdojo/docs-site` の `build` と `dev` は、全 project の `repos` を読み、宣言したリポジトリの `docs/ja/product/` を `/ja/product/<name>/` に取り込みます。使うキーは `name` と `path` だけです。CI での checkout の例と公開時の注意は [[specdojo:docs-editing-guide|ドキュメント編集ガイド]] の「プロダクトのリポジトリの文書を取り込む」を参照してください。

今の作業ツリーの project に `coordinator.manages` があるときは、`dev` だけが、管理する project の文書を `/ja/projects/<manages の値>/` に、それぞれの `repos` の文書を `/ja/product/<name>/` に取り込みます。project は、環境変数 `SPECDOJO_PROJECT`、ブランチの名前、`current_project` の順に選びます。`build` と `dev --without-managed-projects` では、管理する project の文書と、その project だけが使う `repos` の文書を載せません。環境変数 `SPECDOJO_DOCS_SCOPE` が `projects` のときは、`dev` でもこれらの文書を載せません。統括の宣言が無い project では変わりません。読む場所と注意は [[specdojo:coordinator-orchestrator-guide|統括オーケストレーター設計ガイド]] の「管理する project の文書をまとめて見る」を参照してください。

- `path` は CLI と同じ規則で解決します。ローカル設定の `repos[]` の差し替えと追加を反映し、複数リポジトリの exec の project worktree では隣の `<worktree_base>/<task-id>/<name>/` を使います。
- 同じ `name` を複数の project が宣言した場合は、project ID の順で先に出た宣言を使います。
- 取り込んだ文書の id は `.specdojo/doc-index.json` に入れず、サイトのビルド時に取り込んだ Markdown の frontmatter から読みます。宣言どおりの id に加え、`:` を含まない id は `<name>:<id>` でも引けます。project の索引に同じ id がある場合は project 側を優先し、警告します。修飾しない同じ id が 2 つ以上のリポジトリにある場合は曖昧として修飾しない id では引かず、警告します（`<name>:<id>` では引けます）。
- `docs/ja/product/` に `index.md` が無いリポジトリには、節の入口のページを閲覧用ツリーにだけ置きます。

次の場合は警告を出してそのリポジトリを飛ばし、ビルドは続けます。設定の読み込みの検証（前述）と違い、文書サイトは checkout していないリポジトリがあっても止めません。

- `path` が指すリポジトリ、またはその `docs/ja/product/` が無い。
- project のリポジトリ自身に `docs/ja/product/<name>/` がある。project 側の文書を優先します。
- `name` が `[a-z0-9-]` 以外の文字を含む。

`repos` を宣言した project が無い場合、サイトの出力は変わりません。

### 6.2. 非公開のリポジトリの宣言

プロジェクトリポジトリを公開し、プロダクトリポジトリを公開しない場合は、そのリポジトリに `private: true` を書きます。exec の実行の記録はプロジェクトリポジトリの側に残るため、宣言が無いと、agent が読んだファイルの中身が記録に写ります。

```json
"repos": [{ "name": "app1", "path": "../app1", "private": true }]
```

宣言した project の run では、次を省きます。省いた箇所には、`private` の宣言により省いたことを示す英語の一文が残ります。

| 対象                                                                                            | 省き方                                                       |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| agent の出力（`executor.log`、reporter のログ、報告の無い executor の出力）                     | 中身を問わず、全部を省きます。                               |
| 宣言したリポジトリで流した親の検証の出力（`evidence.json` の要約と末尾、失敗のログ、計測）      | 全部を省きます。終了コード、時間切れ、所要時間は残ります。   |
| そのほかの検証・Job・Git と hook の出力、`evidence.json` の文、`result.md` の本文、block の理由 | 宣言したリポジトリのテキストと照合し、引用した行を省きます。 |

- agent の出力は、宣言の無いリポジトリだけを変えた run でも省きます。agent は同じ project の宣言済みリポジトリをどれも読めるためです。
- 照合は、作業ツリーのファイル（`node_modules` を除き、Git の追跡外を含む）と、未 commit の変更で消えた行に対して行います。空白・エスケープ・行番号・差分の記号の違いは無視します。
- 空白を除いて 24 文字（全角を 6 文字以上含む部分は 12 文字）に満たない短い行は、省いた行に続く場合だけ省きます。

統合の commit の前に、`<execution_path>` の記録と個票をもう一度照合します。引用が残っていれば統合を止め、ファイルと行を示します。成果物は公開するために作ることがあるため、引用があっても止めず、標準出力と `integrate.log` に警告します。

この照合では、一致した部分が統合先の公開側のファイルにすでにあれば、引用とみなしません。

- 公開側のファイルは、プロジェクトリポジトリで Git が追跡するテキストの、run の変更を入れる前の版です。run が足した文は含みません。
- 公開側に無い部分が 1 つでも一致すれば引用とみなします。公開済みの製品名と非公開の文の引用が混じる行でも、統合を止めます。
- 公開側のファイルを読めないときは、どの一致も引用とみなします。

統合を止めたときに一致した言葉を示すのは、標準出力が対話の端末の場合だけです。端末でない出力、`integrate.log`、登録簿、実行の記録には、一致した言葉を残しません。

次は省けません。統合の前に毎回警告を出すので、送る前に変更したファイルを人が確かめてください。

- 画像などテキストでないもの、要約・言い換え・翻訳、短い引用、commit 済みの過去の版だけにある文。
- リポジトリ名、ファイルのパス、変更した行数、コマンド。
- 5 MB を超えるなどの理由で照合に読めなかったファイルの中身（件数を警告します）。
- 宣言より前に作った記録。

調査に要る出力も残らないため、失敗の原因は保持された worktree で同じ検査を流して確かめます。両方のリポジトリに同じ文がある場合は、公開済みの文でも記録から省かれることがあります。宣言を省略した project では、記録の中身は変わりません。

## 7. ローカル設定

`.specdojo/specdojo.local.config.json` は、git で管理しない環境ごとの設定です。`specdojo.config.json` を読んだ後に読み、許可したキーだけを上書きします。`config init` は `.gitignore` にこのファイルを足します。

| 許可するキー                            | 扱い                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`                               | `1` 固定です。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `projects.<project-id>.repos[]`（既存） | 共有の設定と同じ `name` の要素は、`path` だけを差し替えます。`name`・`path` 以外のキーはエラーです。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `projects.<project-id>.repos[]`（追加） | 共有の設定に無い `name` の要素は、ローカルのリポジトリとして末尾に足します。キーは `repos` のキーと同じです。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `external_projects.<alias>`（既存）     | 共有の設定に同じ別名があるときだけ、その `path` を差し替えます。`project_id` は共有から引き継ぎ、ローカルで書き換えられません。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `external_projects.<alias>`（追加）     | 共有の設定に無い別名は、新規の外部 project として足します。`path` と `project_id` の両方を local に書きます。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `references.<alias>`（既存・追加）      | 同じ別名の `path` を差し替え、共有に無い別名は追加します。許可するキーは `path` だけです。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `sync_worktree_root`（ローカルだけ）    | 同期ブランチの専用 worktree を置くディレクトリの絶対パスです。主の作業ツリーのファイル（および `SPECDOJO_LOCAL_CONFIG`）だけで受け付け、共有の設定や linked worktree のファイルには書けません。                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `user.nickname`（ローカルだけ）         | このチェックアウトを使う人のニックネームです。人の名簿（`members_path`）が存在する設定では、その nickname・別名でなければエラーです（agent の名簿の nickname は受け付けません）。対話の `init` は project を作らずニックネームを先に保存するため、設定の読み込みと `orchestrator brief` は、名簿がまだ無い間（`projects` が空、`members_path` が未設定、または名簿ファイルが無い場合）は照合を省き、保存済みの名前を使います。初期保存時も照合を省きます。`sync_worktree_root` と同じく主の作業ツリーのファイル（および `SPECDOJO_LOCAL_CONFIG`）だけで受け付けます。`config set-user --nickname <name>` で書き、`orchestrator brief` が起動時に有無を見ます。 |

上書きの後の `repos`・`external_projects`・`references` は、共有の設定と同じ検証を受けます。共有の設定に無い project、許可していないキー、型の誤りは、ローカル設定のファイルとキーを示してエラーにします。ローカルで足したリポジトリも `repos` で宣言したリポジトリとして扱い、`<name>:<path>` の解決、プロダクト worktree の作成、commit の許可範囲の対象になります。ローカルで足した外部 project も共有一体となり、`register add --project <別名> --commit` や `orchestrator launch` が引けます。

```json
{
  "version": 1,
  "projects": {
    "prj-0001": {
      "repos": [
        { "name": "app1", "path": "../app1-local" },
        { "name": "tools", "path": "../tools" }
      ]
    }
  },
  "external_projects": {
    "customer": { "path": "../customer-specdojo" },
    "specdojo-upstream": { "path": "../specdojo", "project_id": "prj-0001" }
  },
  "references": {
    "library": { "path": "../shared-library-local" },
    "manuals": { "path": "../vendor-docs" }
  }
}
```

読むファイルは次の順序で決めます。

1. 主の作業ツリーでは、そのリポジトリの `.specdojo/specdojo.local.config.json` を読みます。環境変数 `SPECDOJO_LOCAL_CONFIG` は使いません。
2. linked worktree では、環境変数 `SPECDOJO_LOCAL_CONFIG` があれば最優先で使い、その worktree と主の作業ツリーのファイルは読みません（絶対パス、複数重ねる場合は OS のパス区切り文字で左から順に連結、`none` でローカル設定なし）。runner はタスク用の worktree の子のプロセス（build・agent・job）へ、起動した作業ツリーで実際に効いている設定を `SPECDOJO_LOCAL_CONFIG` で渡すため、タスク用の worktree の中に置かれたファイルは読まれません。
3. linked worktree で環境変数が無ければ、主の作業ツリーの `.specdojo/specdojo.local.config.json` を読んだ上に、その worktree の `.specdojo/specdojo.local.config.json` を重ねて読み、差し替えたキーだけを上書きします。worktree にファイルが無ければ主の作業ツリーのファイルだけを読みます。

主の作業ツリーから引き継いだ手元設定の `projects` に、その worktree の共有設定が宣言していない project があるときは、誤りにせずその project の分だけを読み飛ばします（共有設定にある project は検査します）。主の作業ツリー自身で読む手元設定、worktree の中の手元設定、`SPECDOJO_LOCAL_CONFIG` で渡した手元設定は、宣言の無い project を誤りにします。

ローカル設定はタスク用の worktree へコピーしません。agent の保護対象（`.specdojo/` 配下）に含まれ、executor が書き換えると統合の前に止まります。`config show` と `where exec` は、主の作業ツリー、または worktree にファイルが無く環境変数も無い場合は `local-config: <パス>` と `local` を表示し、worktree のファイルを読んだ場合または `SPECDOJO_LOCAL_CONFIG` を使った場合は、読んだファイルごとに `(main)`・`(worktree)`・`(env)` を付け、差し替えた各キーの出どころを `local: main`・`local: worktree`・`local: env` として表示します。`exec run` の executor evidence の `local_config_overrides` には、差し替えた `repos`（`path`・`added`）、`external_projects`（`external-path`・`external-added`）、`references`（`reference-path`・`reference-added`）を記録します。`sync_worktree_root` は `config show` に表示し、`local_config_overrides` には記録しません。

### 7.1. 同期ブランチの専用 worktree の置き場

`sync` の専用 worktree は、既定では project の `run.worktree_base` の下の `<worktree_base>/.sync/<リポジトリの識別子>/sync/<種類>/<識別子>/worktree` に作ります。ローカル設定の `sync_worktree_root` を設定すると、`<worktree_base>/.sync` の代わりに `<sync_worktree_root>` の下に作ります。リポジトリの識別子は Git 共通ディレクトリのパスから作るので、同じディレクトリを複数のリポジトリで共有できます。

- exec の worktree は `<worktree_base>/<task-id>/` に作り、`.sync` という名前の task ID は受け付けません。exec の worktree の片付け（`exec worktree remove`・統合の後の撤去・`exec worktree prune`）は exec のブランチの worktree だけを消すため、`.sync/` の下の専用 worktree は消しません。
- 既にブランチを checkout している worktree があれば、置き場が変わってもそれを使い続け、同じブランチを 2 か所で checkout しません。以前の既定の置き場（Git 共通ディレクトリの `specdojo/sync/<種類>/<識別子>/worktree`）の worktree も同じです。新しい置き場へ移す手順は [[specdojo:register-operation-guide|登録簿運用ガイド]] を参照してください。

`sync_worktree_root` の扱いは次のとおりです。

- ローカル設定のうち、主の作業ツリーのファイル（および `SPECDOJO_LOCAL_CONFIG`）だけで受け付けます。速い置き場はマシンのファイルシステムで決まり、専用 worktree も Git 共通ディレクトリ単位でリポジトリ全体で 1 つ共有するため、共有の設定や linked worktree の `.specdojo/specdojo.local.config.json` に書くとエラーにします（主の作業ツリーの値は linked worktree にも引き継がれます）。
- 絶対パスだけを受け付けます。主の作業ツリーの中は、主の作業ツリーに未追跡のファイルとして現れるためエラーにします。
- ロックは置き場にかかわらず Git 共通ディレクトリの下に残します。ローカル設定の読み違いがあっても、同じリポジトリのプロセスは同じロックを取ります。

`specdojo init --devcontainer` が配る Dev Container は `worktree_base` を named volume に置くため、既定の置き場のままで専用 worktree のファイル走査が bind mount を通りません。`worktree_base` を volume に置かない Dev Container でリポジトリがホストの bind mount の上にあるときは、コンテナの中のディレクトリ（例: `/home/node/.cache/specdojo-sync`）を `sync_worktree_root` に指すと、専用 worktree での `git status` などのファイル走査が bind mount を通らなくなります。オブジェクトと worktree の管理情報は Git 共通ディレクトリに残ります。コンテナを作り直すと置き場は消えますが、次の同期がブランチから作り直します。

```json
{
  "version": 1,
  "sync_worktree_root": "/home/node/.cache/specdojo-sync"
}
```

## 8. catalog・schedule・execへ進む設定例

register の最小構成から成果物カタログと Schedule へ進む場合は、対象 project へ必要なキーを追加します。次は Quick Start の代表例です。

agent 実行を使う場合は、この project オブジェクトとは別にトップレベルへ `"agent_members_path": ".specdojo/agent-members.yaml"` を指定できます。省略時も同じパスが既定です。

```json
{
  "base_path": "docs/ja/projects/prj-0001",
  "catalog_path": "010-deliverables-catalog",
  "schedule_path": "schedule",
  "execution_path": "execution",
  "members_path": "030-project-management/pm-members.yaml",
  "roles_path": "030-project-management/pm-roles.yaml",
  "viewpoints_path": "030-project-management/pm-review-viewpoints.yaml",
  "project_register_path": "controls/project-register",
  "project_context": ["prj-overview"],
  "run": {
    "exec_defaults": ".specdojo/exec-defaults.yaml",
    "worktree_base": "../app1-specdojo-worktrees"
  }
}
```

routine / Job を使う段階で、同じ project 設定へ `routines_path` と `jobs_path` を追加します。未使用のキーまで最初から埋める必要はありません。

## 9. 設定不足時の確認順序

1. エラーに表示されたキーが対象 project にあるか確認します。
2. `base_path` と対象パスを連結した先が意図した配置か確認します。
3. 複数 project では `npx specdojo <command> --project <project-id>` のように対象を明示します。
4. `npx specdojo project list` で project と解決された Schedule / execution のパスを確認します。

`catalog_path not set` は、`config init` が register 用の最小構成だけを生成するために表示されます。`catalog_path` を追加してから `catalog scaffold` を再実行してください。
