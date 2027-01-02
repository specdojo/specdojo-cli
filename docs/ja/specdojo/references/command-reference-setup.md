---
specdojo:
  id: specdojo:command-reference-setup
  type: reference
  status: draft
  part_of:
    - specdojo:command-reference
---

# CLIコマンドリファレンス（導入と設定）

CLI Command Reference: Setup and Configuration

`init`・`config`・`project`・`doctor`・`kata`・`update`・`notice`・`devcontainer` の用途、代表例、主要オプションを説明します。

**対象範囲**

- `init`・`config`・`project`・`doctor`・`kata`・`update`・`notice`・`devcontainer` の各コマンド

**ここで引けるもの**

- コマンドごとの用途と実行例、主要オプション、`update` が扱う配った写しの記録と移行のお知らせ

**詳細の参照先**

- 共通オプション、安定度の区分、ほかのコマンドの置き場は [[specdojo:command-reference|CLIコマンドリファレンス]] を参照してください。
- 運用上の判断と手順は「関連ガイド」に挙げた各ガイドを参照してください。

## 1. init / config / project

| コマンド          | 用途                                                                                                                                | 例                                                                |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `init`            | 言語・provider・ニックネームを聞き、オーケストレーターの入口を作る                                                                  | `specdojo init`                                                   |
| `config init`     | `specdojo.config.json` と `.gitignore` を個別に用意する                                                                             | `specdojo config init`                                            |
| `config show`     | 有効な `repos`、`references` と、ローカル設定に由来する値を表示する                                                                 | `specdojo config show --project prj-0001`                         |
| `config set-user` | ローカル設定に、このチェックアウトを使う人のニックネーム（`user.nickname`）を書く                                                   | `specdojo config set-user --nickname indie`                       |
| `config scaffold` | provider、レビュー観点の差分、VS Code ワークスペース、Git hook、GitHub Actions の workflow、統括の project、Slidev を個別に配置する | `specdojo config scaffold --lefthook`                             |
| `project list`    | 登録済み project を表示する                                                                                                         | `specdojo project list`                                           |
| `project add`     | すでにある設定に project を 1 つ足す                                                                                                | `specdojo project add --project prj-0002 --name "在庫管理の刷新"` |
| `project prepare` | 設定にある project の統合ブランチ・作業ツリー・名簿・登録簿を用意する                                                               | `specdojo project prepare --project prj-0002`                     |
| `doctor`          | 使う環境のパターンに合わせて導入の前提を確かめる                                                                                    | `specdojo doctor --tmux`                                          |
| `project move`    | 別リポジトリへ移す前に、読むだけの点検をする                                                                                        | `specdojo project move prj-0002 --check`                          |

多くのコマンドで `--project` を省略できます。省略時は `SPECDOJO_PROJECT`、今のブランチの名前、`current_project`、`projects` の先頭の順に対象の project を選びます。ブランチからの選び方は [[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] の「トップレベルのキー」を参照してください。

### 1.1. init

`init` は対話できる端末で、言語（`ja` か `en`）、オーケストレーターの provider（複数指定可）、人のニックネームの 3 問だけを聞きます。言語は `kata_locale` と `output_locale` の両方に使い、以後の質問と画面もその言語で出します。言語の既定は、`LC_ALL`・`LC_MESSAGES`・`LANG` の順に最初の空でない値が日本語なら `ja`、ほかは `en` です。`--kata-locale` を渡したときと、設定がすでにあるときは、言語を聞きません。各回答を検証し、不正ならその質問だけをやり直します。provider は少なくとも 1 つ選びます。project は作らず、共有設定を `projects: {}` で作り、ニックネームを Git 管理外のローカル設定の `user.nickname` に保存します。この初期保存時だけ人の名簿との照合を省きます。agent の定義・権限の設定・skill・agent の名簿・`exec-defaults.yaml` は全 provider の分を置き、起動スクリプトと仕事の割り当ては選んだ provider の分だけを作ります。最後に起動コマンドと `orchestrator brief` の段階 0 から設定を進める案内を出します。`main` への最初の commit は、project の設定を足した後に土台と一緒に 1 回で行うよう案内します。

起動後は、`project add` で設定だけを足すか、`config init --project <id> --name <name> [--nickname <nickname>]` で最初の project・登録簿・人の名簿を作れます。ニックネームを省略すると保存済みの `user.nickname` を使います。`init --project <id>`（`--exec`・`--provider` 付きも）でも同じように空の `projects` に project を足して続けられます。途中で止まったときは、原因を除いて同じコマンドを流し直すと、足りないファイルを作って続けます。引数なしの `config init` は従来のテンプレート作成です。

`--yes` または `--project` を付けた `init` は質問せず、従来どおり project・登録簿・名簿を作ります。非対話環境も従来の既定値を使います。`--exec`・`--catalog`・`--devcontainer`・`--lefthook` などの一括設定は維持します。既存ファイルは上書きせず、スキップしたパスを表示します。ただし `--exec` は、すでにある agent の名簿と実行の設定に、選んだ provider の足りない分を足します。`--dry-run` は予定だけを表示し、ファイルや `package.json` を変更しません。

project を作るとき、今のブランチが `develop` なら、設定に `"integration_branch": "develop"` を書きます（最初の commit の前でも同じ）。ほかのブランチや Git のリポジトリでない場所では書かず、既定の `project/<project-id>/develop` を使います。このブランチがまだ無いとき、最後の「次の手順」は、commit の後に `git switch -c project/<project-id>/develop` で作って切り替えることを案内します。今のブランチが `main` なら、最初の commit から project の `base_path` を除き、切り替えた後にそこへ commit するよう案内します。`--nickname` を渡すと、その名前をローカル設定の `user.nickname` にも保存し、ほかの値は残します。渡さずに既定の `owner` を使ったときは保存しません。

人の名簿と同じ場所にロール定義（`pm-roles.yaml`）も作り、設定に `roles_path` を書きます。ロール定義には標準の 8 ロールを書き、最初の人にすべて割り当てます。`pm-roles.yaml` がすでにあれば上書きせず、そこにあるロールだけを割り当てます。

project を作るとき、実行した環境の時間帯（IANA の名前）を読み、設定の `run.register_date_timezone` に書きます。`--devcontainer` で作る `devcontainer.json` の `containerEnv.TZ` も同じ値にします。UTC と読めたときは、コンテナの既定の UTC と区別できないため、読み取れないときと同じく書かずに既定の UTC のままとします。使った値か書かなかった理由と、変える場所を画面に示します。`config init` も同じです。

既に project がある設定で `init` か `config init --project` を流し直すと、設定は書き換えず、設定にある project と配置（`base_path`・`members_path`・`roles_path`・`project_register_path`・`catalog_path` など）で足りないファイルを作ります。対象は `--project`、`SPECDOJO_PROJECT`、今のブランチの名前、`current_project`、`projects` の先頭の順で決めます。

- `--project` の値が設定に無い場合は、何も書く前に止まり、設定にある project と直し方を表示します。2 つ目以降の project は `project add` で足します。
- `members_path`・`roles_path`・`project_register_path` のうち設定に無いものは、対応する名簿・ロール定義・登録簿を作らず、足りないキーを表示します。`--catalog` を付けて `catalog_path` が無ければ、何も書く前に止まります。
- 設定ファイルを JSON として読めないか `projects` が無い場合も、何も書く前に止まります。
- 保存済みの `user.nickname` が人の名簿に無ければ、`config set-user --nickname <name>` で選び直すか名簿に足すように案内します。`--nickname` の名前が人の名簿に無ければ、保存せずに警告を出して続けます。

Antigravity（`agy`）provider を復元しました。`init`・`config scaffold`・`devcontainer scaffold` に `antigravity` を指定できます。`orchestrator launch --provider antigravity` と、非対話用の `agent launch --provider antigravity --role <edit|review|report>` がセッション別の権限を生成します。利用条件と移行手順は [[specdojo:orchestrator-operation-guide|オーケストレーター運用ガイド]] を参照してください。user-level 設定生成（`--global`）は引き続き非対応です。

非対話環境では質問せず、次の主要オプションと既定値を使います。

| オプション                     | 用途                                                                                               | 既定値                                            |
| ------------------------------ | -------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `--yes`                        | 質問せず既定値と指定済みオプションで実行する                                                       | -                                                 |
| `--project <id>`               | project ID                                                                                         | 設定にある project、無ければ `prj-0001`           |
| `--name <name>`                | project の表示名                                                                                   | `My Project`                                      |
| `--kata-locale <ja\|en>`       | kata と CLI が書く文の言語（`kata_locale` と `output_locale` に書く）                              | `ja`                                              |
| `--output-locale <ja\|en>`     | CLI が書く文の言語を kata と別にする（`output_locale` だけに書く）                                 | `--kata-locale` と同じ                            |
| `--no-register`                | register を作らない                                                                                | register を作る                                   |
| `--nickname <nickname>`        | 人の名簿に書き、ローカル設定に保存する nickname                                                    | `owner`                                           |
| `--display-name <name>`        | 人の名簿に書く表示名                                                                               | `Project Owner`                                   |
| `--provider <names>`           | provider をカンマ区切りで指定する                                                                  | `codex`                                           |
| `--exec`                       | 設定がすでにあるリポジトリに、agent の名簿と起動の設定を足す。新しいリポジトリでは付けなくても作る | 新しいリポジトリだけに作る                        |
| `--catalog <size>`             | `small` / `medium` / `large` / `full` の成果物カタログを作る（対話では質問しない。選び方は後述）   | 作らない                                          |
| `--devcontainer`               | 選んだ provider の Dev Container を作る                                                            | 作らない                                          |
| `--lefthook`                   | commit 前と push 前の文書・SpecDojo 検査を行う Git hook を作る                                     | 作らない                                          |
| `--protect-main`               | Git hook の pre-push に main への push を拒む検査を足す（Git hook が要る）                         | 足さない                                          |
| `--github-actions`             | GitHub Actions の workflow を作る（対話では質問しない）                                            | 作らない                                          |
| `--slidev`                     | 非推奨。Slidev 本体と kata 用の整形・検査設定を追加する                                            | 追加しない                                        |
| `--no-slidev`                  | Slidev を追加しない（既定と同じ）                                                                  | -                                                 |
| `--devcontainer-preset <name>` | Dev Container の preset（`minimal` / `recommended` / `full`）を選ぶ                                | `recommended`                                     |
| `--devcontainer-port <port>`   | Dev Container の文書サイトのホスト側のポートを固定する（`--devcontainer` が要る）                  | 固定しない（コンテナを作るときに決まる）          |
| `--tmux` / `--no-tmux`         | tmux でセッションを保つ（Dev Container ならホストの本体スクリプトも作る）                          | `recommended` と `full` の Dev Container だけ使う |
| `--workspace-name <name>`      | Dev Container 内で使う親ディレクトリ名                                                             | ホスト側の親名                                    |
| `--dry-run`                    | 作成・変更予定だけを表示する                                                                       | 書き込む                                          |

`--catalog` の規模の選び方は [[specdojo:dct-index-rulebook|成果物カタログ（インデックス）作成ルール]] の「メタ情報と規模の決め方」を参照してください。名前を決めないと作れない成果物は、足すコマンドの例を画面に示します。

英語で使うときは、対話の `init` の最初の質問に `en` と答えるか、`--kata-locale en` を付けます。選んだ言語を設定に書き、後の `config init --project` と `init --project` が引き継ぎます。`ja` を選んだときは、`output_locale` を書きません（既定が `ja` のため）。`--yes` と非対話環境では言語を聞かず、端末の言語によらず `ja` を使います。すでにある `output_locale` は上書きしません。画面と、`init` が作るファイルの注釈・題名は、この言語で書きます。画面で案内する SpecDojo の文書は、公開の文書サイトの URL で示します。

`--devcontainer-preset none` と `-` は非推奨です。この版では `minimal` と同じ構成として受け付け、標準エラーに `--devcontainer-preset minimal` への置き換え例を出します。`minimal` を指定してください。

`--slidev`（`config scaffold` も同じ）は非推奨で、その後の版で廃止します。この版では今までどおり動き、標準エラーに代わりの手順の場所を出します。どの preset も Slidev を追加しません。スライドを使う場合は、[[specdojo:kata-guide|型の活用ガイド]] の「Slidev を自分で入れる」に従ってください。

Slidev か Git hook の依存を `package.json` に足したとき、`package-lock.json` があれば、`init` は `npm install --package-lock-only --ignore-scripts` で lock にも足します（通信が要ります。`node_modules` には入れません）。合わない lock のままでは、Dev Container を作るときの `npm ci` が失敗するためです。足した件数を表示し、既存の項目の版と取得元は変えません。既存の項目が変わる場合、通信できない場合、旧形式（`lockfileVersion` 1）の場合は、lock を元のまま残して理由を表示し、最後の「次の手順」でホストの `npm install` を案内します。`config scaffold` は lock を更新しないため、続けて `npm install` を実行してください。

`--tmux` は、Dev Container を作る場合は Dev Container の tmux と常時稼働ホストで使う本体スクリプト（`.specdojo/host/devcontainer-tmux.sh`）を作り、Dev Container を作らない場合は手元で tmux のセッションを作るか入るスクリプト（`.specdojo/host/local-tmux.sh`）を作ります。どちらのスクリプトも、既にあれば手を加えた内容を残すため書き換えません。入っている版の内容へ更新するときは `update --files-only` で差分を確かめて選びます。最後の案内には、選んだパターンの次の手順だけを出します。

`init` が作る `.specdojo/agent-members.yaml` と `.specdojo/exec-defaults.yaml` は、全 provider の
agent と起動の設定を含みます。仕事の割り当て（`routing`）と、自動で選ぶ対象（`auto_select_providers`）は、
選択した provider だけです。`--provider none` では割り当てを作らず、最初の provider を足したときに作ります。
設定がすでにあるリポジトリでは、`--exec` を付けたときだけ 2 つのファイルを扱います。どちらも無ければ同じ形で作り、
すでにあるファイルには、選択した provider の足りない分だけを足します（「使う provider と親の検証を足す」）。

親 runner の検証は、対応する `package.json` の npm script が存在する
ID だけを `pipeline.parent_validations` へ設定し、該当する script がなければこの設定を省略します。
採用した ID と省略理由は実行時に表示します。script を後から足したときは
`config scaffold --parent-validations` で反映します。最後にオーケストレーターの起動コマンド、最初の起票、
オーケストレーターを使わない `--executor-by` / `--reporter-by` の実行例、作成ファイルの commit を
次の一歩として表示します（カタログを作らなかった場合は、後から `catalog scaffold` で追加する案内も含みます）。`run.worktree_base` は `../<リポジトリ名>-worktrees` です。個別に設定する
場合は、以下の `config init`、`config scaffold`、`register scaffold` などを利用します。

### 1.2. config init

`config init` は、register 単体で始められる `prj-0001` の最小設定を作成し、設定確認、任意の
provider 設定、登録簿作成の順に次のコマンドを案内します。`run.worktree_base` は実行した
リポジトリのディレクトリ名から `../<リポジトリ名>-worktrees` として設定します。あわせて、依存の
`node_modules/`、生成物（`generated/` 配下、`.specdojo/doc-index.json`、exec の実行ロック）、実行のログと計測（`runs/` と `exec/trials/` の下の `*.log` と `parent-validation-metrics.jsonl`）、ローカル設定（`.specdojo/specdojo.local.config.json`）を除外する行を
`.gitignore` へ追記します。秘密情報と手元の設定の行（`.env`、`.env.*`、`!.env.example`、`.claude/settings.local.json`、`.github/copilot/settings.local.json`）も足します。この行は、利用者の行（`!.env` や `.env*` など）の働きを変えないように、前からある行より前に置きます。`.gitignore` の除外は、すでに commit したファイルには効きません。追跡から外しても履歴には残るため、commit や push をした秘密情報は無効にして作り直してください。既存の行は変更せず、足りない行だけを足すため、何度実行しても結果は
変わりません。`node_modules`、`/node_modules`、`**/node_modules` など同じ意味の行が既にある場合、
`node_modules/` は追記しません。設定ファイルが既にある場合も `.gitignore` の確認だけは行います。改行をそろえる `.gitattributes` の行も同じように足りない分だけ足します。`*` の行は前からある行より前に置き、個別の指定（`*.sln text eol=crlf` など）の働きを変えません。
追記した行と飛ばした行を表示し、追記があった場合は管理済みの `node_modules/`・生成物・`.env` などを
追跡から外す手順を案内します。先に `git ls-files -ci --exclude-standard` で外す対象の一覧を確かめ、自分で管理しているファイル（`generated/` に置いた API クライアントなど）があれば `.gitignore` の末尾に `!<path>` の行を足して除外を外し、残りを `git rm -r --cached` で外します。`config init --dry-run` は設定と `.gitignore` を
書き込まず、予定の内容だけを表示します。`specdojo.config.json` が JSON として読めないときは、`config init` と `project list` はファイルのパスと理由を 1 行で示して終了コード 1 で終わります。`config scaffold` の `--provider` には
`claude`、`codex`、`copilot`、`opencode`、`antigravity` を指定でき、`--dry-run` と `--force` も利用できます。どの provider でも、配る skill（`specdojo-exec-in-session`・`specdojo-exec-recover`・`specdojo-close-check`・`specdojo-onboarding`・`specdojo-joining`・`specdojo-criteria-writing`・`specdojo-commit-message`）の正本を `.agents/skills/<name>/SKILL.md` へ置きます。`.agents/skills` を読まない Claude Code には、正本を読ませるラッパーを `.claude/skills/<name>/SKILL.md` へ置きます。既にあるファイルは `--force` なしでは上書きしません。生成先はリポジトリ内で、利用者の設定（user-level）の生成には対応していません。

通常の `init` と `config init` は、markdownlint の設定がなければリポジトリ直下に
`.markdownlint.yaml` を作成します。SpecDojo の文書規約に合わせて MD013（行長）、MD024（見出しの重複）、
MD033（HTML）、MD036（強調だけの行）、MD041（先頭の H1）、MD060（表の列幅）を無効にします。
それ以外は markdownlint の既定の規則を使います。`--dry-run` は設定を書き込みません。
`init --lefthook` / `--slidev` では、後述の `.markdownlintrc` と CLI2 設定の配置を使います。
既存の設定がある場合と、後から `config scaffold --lefthook` / `--slidev` を流す場合は、
「config scaffold」の「既存の markdownlint の設定の扱い」を参照してください。

既存リポジトリでは `specdojo config init --dry-run` を確認してから `specdojo config init` を再実行すると、
SpecDojo の設定ファイルが既にあっても markdownlint の不足設定を追加できます。既存の規則を変更する場合は
利用側で編集してください。特に MD013 が有効な場合、長い行を許容するには `MD013: false` を設定します。
exec の result の commit 前検査は markdownlint-cli が読む利用リポジトリの設定（親ディレクトリの
`.markdownlintrc` を含む）を優先し、設定がなければ上記の6規則だけをコマンド引数で無効にします。
フォールバック用ファイルは利用リポジトリに作りません。CLI2 専用設定はこの検査では読みません。

`package.json` がある場合、provider ごとのオーケストレーター起動スクリプトも追加します。Claude Code は `orch:opus`・`orch:sonnet`・`orch:opus:attach`・`orch:sonnet:attach`、Codex は `orch:sol`（`gpt-6.1-sol`）・`orch:luna`（`gpt-6-luna`）、Antigravity は `orch:agy`・`orch:agy-neon`、OpenCode は `orch:opencode`、GitHub Copilot は `orch:copilot` です。`:attach` 付きは `launch` の代わりに `orchestrator attach`（experimental。登録簿の変化を対話中に知らせる）で起動し、渡す設定は同じです。既存のスクリプトは `--force` を付けても上書きせず、流し直すと足りないものだけを追加します。

### 1.3. config show

`config show` は、`specdojo.config.json` とローカル設定 `.specdojo/specdojo.local.config.json` のパス、ローカルで上書きした項目、project ごとの `repos` を表示します。各リポジトリには `shared`（共有の設定）、`local; shared: <path>`（パスの差し替え）、`local; added`（ローカルで追加）のいずれかを付けます。`references` は別名・設定パス・解決した実パス・`read-only`・設定の由来を表示します。`--project <id>` で project を絞っても、全 project 共通の参照先は表示します。ローカル設定に `user.nickname` があれば `local-user: nickname = <nickname>` を表示します。ローカル設定の許可キーと優先順位は [[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] の「ローカル設定」を参照してください。

### 1.4. config set-user

`config set-user --nickname <name>` は、主の作業ツリーの `.specdojo/specdojo.local.config.json` に `user.nickname` を書きます。ファイルが無ければ作り、ほかのキーは残します。名前は、設定の各 project の人の名簿（`members_path`）にある nickname か別名でなければならず、agent の名簿（`agent-members.yaml`）の nickname を含む該当しない名前は書かずに終了コード 1 で終わります（誤りの文には人の nickname だけを示します）。名簿は検査せずに読んだ共有の設定から引くため、ローカル設定に誤った名前が残っていても書き換えられます。主の作業ツリーに人の名簿が無いとき（`main` を置いたままにする構成など）は、コマンドを実行した作業ツリーの名簿から引きます。`--dry-run` は書かずに対象のファイルを表示します。オーケストレーターは起動時に `orchestrator brief` でこの値の有無を見て、無ければ名簿のどなたかを聞き、答えをこのコマンドで覚えます。

### 1.5. config scaffold

#### 1.5.1. 使う provider と親の検証を足す

`config scaffold --provider <name>` は、agent の定義・権限の設定・skill のうち無いファイルと、オーケストレーターの起動スクリプトを足します。`agent-members.yaml` と `exec-defaults.yaml` がそろっていれば、続けてその provider を仕事の割り当てに加えます。手を加えた名簿・割り当てとコメントは残し、同じコマンドを何度流しても結果は変わりません。足す内容の一覧は [[specdojo:exec-config-guide|exec設定ガイド]] の「使う provider を足す」を参照してください。

```bash
specdojo config scaffold --provider codex --dry-run
specdojo config scaffold --provider codex
```

| オプション             | 内容                                                                                                                                                       |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--files-only`         | `--provider` と使う。配布されるファイルだけを置き、割り当てと起動スクリプトは変えない                                                                      |
| `--parent-validations` | `package.json` に script があり、まだ書かれていない検証を `pipeline.parent_validations` に足す。すでにある指定は変えない。単独でも `--provider` とも使える |

2 つのファイルのどちらかが無いときはファイルを置くだけで、割り当ては作りません。`init --exec --provider <name>` で作ってください。

#### 1.5.2. Git hook・GitHub Actions などを足す

`config scaffold --slidev`（非推奨）は、`@slidev/cli`・`prettier-plugin-slidev`・`prettier` の不足する
devDependencies を表示してから `package.json` へ追加し、未作成なら `.prettierrc` と
`.markdownlintignore`、基本設定の `.markdownlintrc`、VS Code 向けの `.markdownlint-cli2.yaml` を作ります。
既存の dependencies / devDependencies の同名項目は維持し、
`package.json` がない場合は追加例だけを表示します。依存のインストールは利用者が `npm install` で行います。
作る設定の中身は、[[specdojo:kata-guide|型の活用ガイド]] の「Slidev を自分で入れる」と同じです。

既存の `.prettierrc`（別拡張子や `prettier.config.*`、`package.json` の `prettier` 設定を含む）は
`--force` を付けても保持し、手で統合する設定例を表示します。markdownlint の設定と ignore は、
後述の「既存の markdownlint の設定の扱い」に従います。
`--lefthook --slidev` の同時指定では、新規の ignore に agent 定義とスライドの両方の除外を含めます。
`--dry-run` は内容を表示するだけで書き込みません。指定しなければ Slidev の依存・設定は追加しません。

`config scaffold --lefthook`（`init --lefthook` も同様）は、利用リポジトリに `lefthook.yml`、
`.markdownlintrc`、`.markdownlint-cli2.yaml`、`.markdownlintignore`、
依存なしで起動できる `tools/install-lefthook.mjs`・`tools/specdojo-pre-commit.mjs`・
`tools/specdojo-pre-push.mjs`・`tools/specdojo-evidence-scan.mjs` を生成します。pre-commit では staged の Markdown と YAML だけを
Prettier で整形し、staged の Markdown だけを markdownlint で検査します。`@specdojo/docs-lint` があれば、
文書サイトの組み立てを止めるタグ（MD063）など、`specdojo-docs-lint markdownlint` の独自の規則も加えます。
また、`.specdojo/specdojo.config.json` の `project_register_path` 配下に staged の変更がある project では
`specdojo register build`、`catalog_path` 配下に変更がある project では `specdojo catalog validate` を
実行します。ただし登録簿の専用ブランチ（`sync` の `branches`。既定名を含む）への commit では、CLI が commit の前に検査を済ませているため、この 2 つを飛ばして 1 行の案内を出します。detached HEAD では飛ばしません。`.specdojo/specdojo.config.json` が JSON として読めない場合は、この 2 つと後述の `register-branch-guard` は、直すファイルと理由を 1 行で示して commit を止めます。`catalog_path` がない構成には catalog の command を生成せず、テストは hook に含めません。

pre-commit では次の 2 つも流します。

- `evidence-secret-scan`: 各 project の `base_path` と `execution_path`（既定 `execution`）の配下にある staged の実行記録から、認証情報（秘密鍵・トークン・URL の認証情報など）を探し、見つかれば commit を止めます。出力はファイル・行・種類だけで、値は出しません。SpecDojo の設定を読めない場合は何もしません。
- `register-branch-guard`: `sync` を使う project で、専用ブランチの外で個票と実行イベントを直接変える commit を止めます（`specdojo register branch-guard --staged`）。専用ブランチの上では通します。`sync` を使わない project では何もしません。

pre-push では `tools/specdojo-pre-push.mjs` が、Git が渡す push の対象を読み、次を流します。削除の push は検査しません。

- project ごとに、push する各 commit の実行記録の配置（`specdojo exec validate --records-only --commit <commit>`）。作業ツリーにしかない未 commit の run では失敗しません。
- `sync` を使う project で、その専用ブランチへの push だけ、範囲の外のファイルと個票の形（`specdojo register branch-check`）。
- `--protect-main` を付けて生成したときだけ、`refs/heads/main` への push を拒みます。既定では入れません。後から足す場合は `config scaffold --lefthook --protect-main --force` で作り直すか、`lefthook.yml` の `specdojo-checks` の `run` に `--protect-main` を足します。

hook の入口は Node 標準だけで動きます。今の作業ツリーに `node_modules` がなければ主の作業ツリーの道具を使い、specdojo の CLI が見つからない場合は、1 行の案内を出して検査を飛ばします。pre-push は、設定を読めない場合も同じように飛ばします。

```bash
specdojo config scaffold --lefthook --dry-run
specdojo config scaffold --lefthook
npm install
```

`config scaffold --github-actions` は、選んだ利用者にだけ `.github/workflows/specdojo-checks.yml` と、workflow が使う `tools/specdojo-evidence-scan.mjs` を生成します。`init --github-actions` も同じものを作ります。workflow は次の 2 つの job を持ちます。

- `evidence-secret-scan`: 追跡中の実行記録を `node tools/specdojo-evidence-scan.mjs --tracked` で検査します。依存はインストールしません。
- `run-record-layout`: `npm ci` の後、project ごとに `npx --no-install specdojo exec validate --project <id> --records-only` を流します。`package-lock.json` と devDependencies の `specdojo` が要ります。

push のすべてのブランチ、pull request、手での起動で動きます。登録簿の専用ブランチ（`project/*/sync/**`、`project/*/register`、設定で名前を変えたブランチ）の push では動かさず、中身は統合ブランチへ取り込んだ push と pull request で確かめます。既にある workflow とスクリプトは `--force` なしでは上書きしません。`--dry-run` は書き込まず予定だけを表示します。

```bash
specdojo config scaffold --github-actions --dry-run
specdojo config scaffold --github-actions
```

生成する markdownlint 設定は SpecDojo の文書向けに行長などの規則を調整し、ignore は Claude Code、
GitHub Copilot、OpenCode の agent 定義を検査対象から外します。既存の `lefthook.yml` と `tools/` のファイルは `--force` なしでは
上書きしません。以前の版で生成した `lefthook.yml` を残した場合、pre-push と追加の検査は入りません。`--force` で作り直し、手で直していた箇所はその後に戻してください。必要な
`lefthook`・`prettier`・`markdownlint-cli` の devDependencies と `prepare`・`pre-commit` npm script は、
不足している項目を `package.json` の変更前に表示してから追加します。同名の script、dependencies、
devDependencies は `--force` を指定しても保持します。`package.json` がない場合は必要な JSON を表示する
だけで、ファイルを新規作成しません。installer は linked worktree と `node_modules/lefthook` がない環境を
成功扱いで skip します。primary worktree で `npm install`、または既存の `prepare` を保持した場合は
`node tools/install-lefthook.mjs` を実行してください。hook 内から Git を呼ぶ入口は `GIT_DIR` などの
repository-local 環境変数を除いてから staged files を調べます。

生成する設定と道具の対応は次のとおりです。CLI2 本体は開発依存に追加しません。

| 設定                      | 読む道具と役割                                                                                                                    |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `.markdownlintrc`         | markdownlint-cli（commit hook と exec run の result 検査）が読む基本設定。`MD013: false` などを指定した、先頭が `{` の JSON       |
| `.markdownlint-cli2.yaml` | VS Code の markdownlint 拡張と markdownlint-cli2 用。`config.extends` で `.markdownlintrc` を読み、`overrides` でファイル別に調整 |
| `.markdownlintignore`     | markdownlint-cli 用。agent 定義や Slidev の kata を hook・result 検査の対象外にする。CLI2 と VS Code の拡張は読まない             |

**既存の markdownlint の設定の扱い**

`init` と `config init` は、既存の `.markdownlint.*`・`.markdownlintrc`・`.markdownlint-cli2.*` があれば
残し、`.markdownlint.yaml` を追加しません。`--lefthook` と `--slidev` は、次のように扱います。

- 既存の設定と `.markdownlintignore` は、`--force` を付けても上書きせずに残し、手で統合する設定例を表示します。`.markdownlintignore` に足す行を表示するのは、`--slidev` を付けたときだけです。
- 既存の設定と競合する場合は、足りない設定ファイルも自動作成せず、不足する設定を表示します。`.markdownlint.*` を残した場合は移行方法も表示します。下の移行手順は `--force` でも自動実行しません。
- 例外として、markdownlint の設定が `init` か `config init` の作ったままの `.markdownlint.yaml` だけなら、同じ規則の `.markdownlintrc` と、`.markdownlint-cli2.yaml` を作り、元のファイルを消して知らせます。注釈や規則を変えたもの、ほかの markdownlint の設定と並ぶものは残します。

以前の scaffold が生成した `.markdownlint.jsonc` などが残っていると、VS Code で CLI2 の
`overrides` が効きません。既存リポジトリは次の手順で移行してください。

1. `.markdownlint.jsonc` / `.json` / `.yaml` / `.yml` の既存規則を `.markdownlintrc` に移します。
   YAML は JSON に変換し、コメントを除いて、ファイルの先頭を `{` にします。
   既存の `.markdownlintrc` があれば規則を統合します。
2. 移した旧 `.markdownlint.*` を取り除きます。対象ファイルの親ディレクトリにある設定も確認してください。
3. 既存の `.markdownlint-cli2.*` があればそのファイルへ、なければ `.markdownlint-cli2.yaml` へ、
   `config.extends: .markdownlintrc` を設定します。相対パスは CLI2 設定ファイルからの位置に合わせます。
   Slidev を使う場合は、その override を先頭に統合します。
4. Prettier の Slidev override は末尾へ置き、`.markdownlintignore` と CLI2 の `filter` を同じ glob にそろえます。
   VS Code でスライドと通常の文書を開き、hook と result 検査でも基本設定が効くことを確認してください。

自動で置き換える例外は、上の「既存の markdownlint の設定の扱い」を参照してください。Slidev のビルド・表示の検証手順は
[[specdojo:kata-guide|型の活用ガイド]] の「Slidev の kata を検証する」を参照してください。

`config scaffold --workspace` は、`.specdojo/specdojo.config.json` の `repos` 宣言から VS Code のマルチルートワークスペース（`<project-id>.code-workspace`）をリポジトリルートに生成します。`folders` にはプロジェクトリポジトリ（`.`）と各プロダクトリポジトリ（`repos[].path`）を宣言順に並べ、別リポジトリ構成でも 1 つの VS Code ウィンドウでプロジェクトとプロダクトを同時に開けます。`--project <id>` で対象 project を指定でき、省略時は `SPECDOJO_PROJECT`、今のブランチの名前、`current_project`、`projects` の先頭の順に選びます。既存のファイルは `--force` を指定しない限り上書きしません。`repos` が宣言されていない project ではエラーになります。`--dry-run` は書き込まず予定の内容だけを表示します。

```bash
specdojo config scaffold --workspace
specdojo config scaffold --workspace --project prj-0002 --dry-run
specdojo config scaffold --workspace --force
```

`config scaffold --coordinator` は、設定にある project の 1 つを、複数の project をまとめて見る統括の project にします。統括を使わない場合は要りません。全体の手順は [[specdojo:coordinator-orchestrator-guide|統括オーケストレーター設計ガイド]] の「統括の project を置く」を参照してください。

```bash
specdojo config scaffold --coordinator --project prj-0000 \
  --manages prj-0001 --manages prj-0002 --provider claude --dry-run
specdojo config scaffold --coordinator --project prj-0000 \
  --manages prj-0001 --manages prj-0002 --provider claude
```

| オプション        | 役割                                                                                                                         |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `--project <id>`  | 統括にする project。省略できるのは、設定に統括が 1 つだけあるときです。今のブランチや `current_project` からは選びません     |
| `--manages <id>`  | 管理する project。繰り返し指定でき、今の宣言へ足します。別のリポジトリの project は `external_projects` の別名で渡します     |
| `--provider <id>` | 統括を起動する provider（`claude` か `codex`）。両方で起動するなら、1 つずつ 2 回流します                                    |
| `--dry-run`       | 書くファイルと `package.json` の script、設定の差分を示し、何も書きません                                                    |
| `--force`         | 置いてある skill・agent 定義・権限設定を、原本から作り直した内容で上書きします。運用メモと、同じ名前の npm script は残します |

書くものは次のとおりです。統括の project の ID と `base_path` は差し込み済みです。

| 書くもの   | `claude`                                                                                          | `codex`                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 宣言       | 統括の `coordinator.manages` と、同じリポジトリで管理する各 project の `coordinated_by`           | 左と同じ                                                                 |
| skill      | `.agents/skills/coordinator-orchestrator/` と、それを読む `.claude/skills/` の同名の skill        | `.agents/skills/coordinator-orchestrator/`                               |
| 入口の本文 | `.claude/agents/coordinator-orchestrator.md`                                                      | `.specdojo/codex/coordinator.md`                                         |
| 権限設定   | `.specdojo/claude/settings.coordinator.json`                                                      | `<base_path>/.codex/rules/coordinator.rules` と、起動時の sandbox の指定 |
| 運用メモ   | 統括の `playbook_path`（既定は `<base_path>/030-project-management/pm-orchestrator-playbook.md`） | 左と同じ                                                                 |
| 起動       | npm script `orch:coordinator:claude`                                                              | npm script `orch:coordinator:codex`                                      |

provider によらず、文書サイトの package（`@specdojo/docs-site`）が入っていれば、管理する project の文書をまとめて見る npm script `docs:dev`（`specdojo-docs-site dev .`）も足します。入っていないときは足さず、入れ方を案内します。`docs:dev` がすでにあるときは、`--force` を付けても変えません。

次のときは、理由を示して何も書かずに終了コード 1 で止まります。

- provider が `claude` と `codex` のどちらでもない。統括の権限を絞る設定の雛形が無いためです。
- 別の project がすでに統括である。統括はリポジトリに 1 つだけ置けます。
- 管理する project が、別の統括を `coordinated_by` で指している。
- 別のリポジトリの project が、この統括を `coordinated_by` で指していない。相手の設定は書き換えないため、相手に足す JSON を示します。
- 統括の `base_path` がリポジトリの最上位か外を指す、または文字・数字・空白・`.`・`_`・`-`・`/` 以外を含む。

同じリポジトリの project がこの統括を `coordinated_by` で指しているのに `manages` に無いときは、`manages` に足して両方の宣言をそろえます。

### 1.6. doctor

`doctor` は、導入と設定の状態を項目ごとに 1 行で示します。行の頭の印は、`[ok]` が問題なし、`[NG]` が必須の不足、`[!!]` が警告、`[--]` が実行環境の情報です。`[NG]` が 1 つでもあれば終了コード 1、無ければ 0 で終わります。警告は終了コードを変えません。必須のものが足りないと、OS に合わせた入れ方（Linux は Debian・Ubuntu の例）や直し方を表示し、最後の行で [[specdojo:environment-setup-guide|環境の準備ガイド]] の URL を案内します。

| 確認項目                                              | 確かめる条件                                                                                                                            | 問題があるときの判定                               |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Node.js（`engines` の版）                             | 常に                                                                                                                                    | 必須の不足                                         |
| Git とその `user.name`・`user.email`                  | 常に                                                                                                                                    | 必須の不足                                         |
| agent の CLI（claude・codex・opencode・copilot・agy） | 常に                                                                                                                                    | 必須の不足か警告（下の「agent の CLI の判定」）    |
| `config`                                              | `.specdojo/specdojo.config.json` を読み込めないか、検査で止まるときだけ行を出す                                                         | 必須の不足                                         |
| `agent settings`                                      | 読まなくなった置き場（`.specdojo/exec-agent.yaml`、exec strategy の `rate_limit_policy`）に設定が残るときだけ行を出す                   | 必須の不足（移す先を示す）                         |
| `git for repos`                                       | `repos` を宣言した project があり、Git が 2.38 より古いときだけ行を出す                                                                 | 必須の不足（必要な版と今の版を示す）               |
| `worktree base`                                       | project の `worktree_base` に書き込めないときだけ行を出す（Dev Container を作ったときに root で作られたなど）                           | 警告（直すコマンドを示す）                         |
| `.env`                                                | リポジトリ直下の `.env` に、`SPECDOJO_` で始まる名前か agent の CLI の API の鍵の名前があるときだけ行を出す                             | 警告（名前だけを示す）                             |
| `.gitattributes`                                      | `.specdojo/specdojo.config.json` があり、`.gitattributes` に `config init` の求める行が無い（ファイルが無い場合を含む）ときだけ行を出す | 警告（`config init` で足せることを示す）           |
| `orch scripts`                                        | `package.json` にある雛形と同じ名前の `orch:*` が、`$(cat …)` を含むか、今の雛形にある `--settings` を持たないときだけ行を出す          | 警告（置き換える今の雛形の行を示す）               |
| `Git Bash`                                            | Windows。agent のコマンドを動かす Git for Windows の `bash.exe` を探す                                                                  | 必須の不足                                         |
| Docker                                                | `--devcontainer`（Dev Container の中では省く）                                                                                          | 必須の不足                                         |
| Dev Container CLI                                     | `--devcontainer`（Dev Container の中では省く）                                                                                          | 警告。`--tmux` も付けたときは必須の不足            |
| tmux                                                  | `--tmux`（`--devcontainer` も付けて Dev Container の中で流すときは省く）                                                                | 必須の不足                                         |
| `WSL path`                                            | WSL で作業ツリーが `/mnt/` の下にあるときだけ行を出す                                                                                   | 警告                                               |
| `node-pty`                                            | 常に                                                                                                                                    | 警告（`orchestrator attach` が変化を通知できない） |
| `D2 CLI`                                              | リポジトリの `node_modules` に `@specdojo/docs-site` があり、D2 CLI が無いか版が違うときだけ行を出す                                    | 警告（入れ方を示す）                               |
| `notice <project-id>`                                 | 移行のお知らせが当てはまるときだけ行を出す                                                                                              | 警告                                               |
| `distributed files`                                   | 配ったファイルが入っている版の原本と違うか、新しく配るファイルが足りないときだけ行を出す                                                | 警告                                               |
| `inbox <project-id>`                                  | 受信箱に未仕分けの項目があるときだけ行を出す                                                                                            | 警告                                               |

`Git Bash` を探す順は [[specdojo:exec-config-guide|exec設定ガイド]] の「Windows での起動」を参照してください。

agent の CLI の判定は次のとおりです。求めるのは、`package.json` の script が `orchestrator launch --provider <name>` で使う CLI です。`init` は全 provider の設定ファイルを置きますが、script は選んだ provider の分だけなので、選んでいない provider の CLI が無くても警告しません。

- そのような script が無ければ、どれか 1 つがあれば足ります。1 つも無ければ必須の不足です。
- 使うもののすべてが無ければ必須の不足、一部だけ無ければ警告です。
- `--devcontainer` をホストで流すときは、別の CLI があれば警告にとどめます（CLI はコンテナの中で動かすため）。

警告の行が示す内容は次のとおりです。

- `.env`: SpecDojo が取り込まない `.env` に残っている、`SPECDOJO_` の設定と API の鍵・token（`ANTHROPIC_API_KEY`・`OPENAI_API_KEY` など）の名前。要るものは `specdojo` を起動する側の環境変数へ移します。値は出しません。
- `notice <project-id>`: 設定の各 project に当てはまる移行のお知らせ（本書の「移行のお知らせ（notice）」）。
- `distributed files`: 配ったファイル（skill・agent 定義・`lefthook.yml` など）のうち原本と違う数と足りない新しく配るファイルの数、由来ごとの内訳（配ったまま手を加えていない・手を加えた・新しく配るがまだ無い・由来の分からない。本書の「配った写しの記録」）、`npx specdojo update --files-only`（手を加えていない写しか新しく配るファイルがあれば `--apply-unmodified` も）。無いファイルのうち、利用者が消したものと「置かない」と記録したものは数えません。残す判断の後で原本や手元が変わったものは理由と見直し方を添えて知らせます（本書の「意図して残す差分」）。
- `inbox <project-id>`: 各 project の受信箱（`generated/pjr-inbox.md` と同じ判定）にある未仕分けの項目の件数と読み方。0 件の project は出しません。

### 1.7. project move

`project move <project-id> --check` は、project を別のリポジトリへ移す前に、移す前に片付けるものと、移すときに写す・書き換えるものを一覧にします。ファイル・Git の refs・登録簿は書き換えません。移すこと自体はまだ自動化していないため、`--check` は必須です。付けないとエラーになります。`--json` を付けると同じ結果を JSON で出します。

| 点検                   | 見るもの                                                                                                                                                                                |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `register-items`       | 状態が `in-progress` または `waiting` の登録簿の項目                                                                                                                                    |
| `schedule-tasks`       | 状態が `doing` または `blocked` の schedule タスク                                                                                                                                      |
| `exec-worktrees`       | プロジェクトのリポジトリの exec ブランチ（`exec/<project-id>-*`）、各 `repos` の runner が記録した作業ブランチと `exec/<project-id>-*`・`branch_template` に合うブランチ、その worktree |
| `integration-branches` | project と `repos` の `integration_branch` があるか                                                                                                                                     |
| `routines`             | `routines_path` の有効な routine                                                                                                                                                        |
| `cross-project-links`  | 移す project とほかの project の間の wikilink と、frontmatter の `<project-id>:` 付きの参照                                                                                             |
| `config`               | 写す設定（`specdojo.config.json` の project の項目、`repos` の相対パス、名簿、`exec-defaults`、ローカル設定）                                                                           |
| `kata`                 | 参照する kata の数と、kata の出所（このリポジトリの `docs/ja/specdojo` か、`package.json` の `specdojo` の版）                                                                          |

点検ごとに `ok`（問題なし）、`needs-cleanup`（移す前に片付けが要る）、`check-manually`（手で確かめる）のどれかを出します。`needs-cleanup` が 1 つでもあると終了コード 1 で終わります。

```bash
specdojo project move prj-0002 --check
specdojo project move prj-0002 --check --json
```

### 1.8. project add

`project add` は、すでにある設定（`.specdojo/specdojo.config.json`）の `projects` に project を 1 つ足します。前からある内容は変えません。書くのは今のブランチの作業ツリーだけで、commit も push もしません。足した後の流れは [[specdojo:branch-workflow-guide|ブランチワークフローガイド]] の「2つ目以降のprojectを足す」を参照してください。

```bash
specdojo project add --project prj-0002 --name "在庫管理の刷新" --dry-run
specdojo project add --project prj-0002 --name "在庫管理の刷新" \
  --repo app=../app --repo-branch app=develop
```

| オプション                    | 用途                                                                                                                                                        |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--project <id>`              | 足す project の ID。必須                                                                                                                                    |
| `--name <name>`               | project の名前。必須。設定の `name` に書き、`project prepare` が作る文書の題名に使う                                                                        |
| `--repo <name=path>`          | 変更対象のリポジトリの名前と、SpecDojo のルートからの相対パス。繰り返せる                                                                                   |
| `--repo-branch <name=branch>` | そのリポジトリの統合先のブランチ。`--repo` で渡した名前だけに使える。繰り返せる。渡さないリポジトリは、実行のたびにその時のブランチへ統合することを知らせる |
| `--sync [remote]`             | 登録簿の記帳をリモートへ同期する。`sync.enabled: true` を書き、`origin` 以外のリモートを渡せば `sync.remote` も書く                                         |
| `--no-sync`                   | 手元だけで進める。`sync.enabled: false` を書く。どちらも渡さなければ `sync` を書かず、`orchestrator brief` が起票の前に決めるよう案内する                   |
| `--dry-run`                   | 足す内容と書くファイルを示すだけで、何も書かない                                                                                                            |

- 登録簿・名簿・成果物カタログなどの置き場は、`config init --project` と同じ既定です。`develop` の上で実行しても `integration_branch` は書かず、既定の `project/<project-id>/develop` を使います。
- `.gitignore` と `.gitattributes` も、`config init` と同じく足りない行だけを足します。
- 次のときは、理由を標準エラーに出し、何も書かずに終了コード 1 で終わります。
  - 設定が無いか読めない。ID が設定にすでにあるか、`external_projects` の別名と重なる。ID や名前の形が正しくない。
  - 渡したリポジトリのパスが無いか、Git のリポジトリの最上位でない。渡した統合先のブランチが、そのリポジトリの手元に無い。
- 同じ設定の `external_projects` の先に同じ ID の project があるときは、commit の `Refs: <project-id>:PJR-XXXX` がどちらを指すか分からなくなるため、標準エラーに警告を出します。設定は書き、終了コードは 0 のままです。`external_projects` に無いリポジトリとの重なりは調べません。
- 成功すると、書いたファイルと次の手順（commit、`main` への取り込み、`project prepare`）を標準出力に示し、終了コード 0 で終わります。

### 1.9. project prepare

`project prepare` は、設定にある project の統合ブランチ・作業ツリー・ロール定義・人の名簿・登録簿を用意します。すでにあるものは飛ばし、上書きしません。途中で止まったときは、原因を除いて同じコマンドを流し直すと、残りだけを作ります。commit と push はしません。

```bash
specdojo project prepare --project prj-0002 --dry-run
specdojo project prepare --project prj-0002
```

| オプション               | 用途                                                                                              | 既定値                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `--project <id>`         | 用意する project の ID。必須                                                                      | -                                            |
| `--worktree-path <path>` | 作業ツリーの置き場。相対パスは、コマンドを実行した場所から数える                                  | 本体の作業ツリーの隣の `<repo>-<project-id>` |
| `--no-worktree`          | 作業ツリーを作らない                                                                              | 作る                                         |
| `--start-point <ref>`    | 統合ブランチを新しく作るときの元                                                                  | `main`。無ければ今の commit                  |
| `--nickname <nickname>`  | 人の名簿に書く、最初の人のニックネーム。手元の設定に `user.nickname` が無ければ、そこにも保存する | 保存済みの `user.nickname`                   |
| `--dry-run`              | 作るブランチ・作業ツリー・ファイルを示すだけで、何も作らない                                      | 作る                                         |

- **統合ブランチ**: 手元にあればそのまま使います。リモートの追跡ブランチだけがあれば、それを引き継ぎます。どちらも無ければ `main` から作ります。`main` が無いリポジトリでは、`orchestrator brief` の段階 1 と同じく今の commit から作ります。
- **作業ツリー**: 統合ブランチがどこかの作業ツリーに出ていれば、そこを使います。`--no-worktree` を付けて、どこにも出ていないときは、ブランチだけを作り、切り替えてから同じコマンドを流し直すように案内します。このときも終了コードは 0 です。
- **名簿と登録簿**: 置き場は、統合ブランチに入っている設定で決めます。その設定に無いキー（`members_path` など）のファイルは作らず、足りないキーを示します。
- **同期**: `sync` が有効でも、送信と `register branch-push` は行わず、次の手順として示します。

次のときは、理由を標準エラーに出し、何も作らずに終了コード 1 で終わります。

- project が設定に無い。Git のリポジトリでないか、commit がまだ無い。
- 元になる `main`（または `--start-point` の先）か、すでにある統合ブランチの設定に、その project が無い。先に設定の変更を取り込みます。
- 作業ツリーの置き場に別のものがある。登録された作業ツリーのフォルダが無い。
- 人の名簿を作るのに、ニックネームが決まっていないか、`--nickname` が保存済みの `user.nickname` と違う。

成功すると、段ごとに「作った」「すでにある」と、次の手順を標準出力に示し、終了コード 0 で終わります。

### 1.10. kata

`kata` は、利用リポジトリで作成・上書きした型（Kata）と npm package から参照中の型を確認・取得します。対象種別は rulebook / standard / recipe / sample / template です。同じ正準パスにファイルがある場合は利用リポジトリ側を優先します。`kata_authority` の kata は `docs/ja/specdojo/<種類>s/<kata_authority>/` から解決し、`kata list` と `kata show` にも表示します。旧 `docs/ja/kata/<種類>s/` も読み、新配置への移動案内を標準エラーへ出します。新旧に同じ ID があれば新配置を優先します。

rulebook / standard / recipe / sample / template は、設定の `kata_locale` で選んだ言語の variant（`docs/<locale>/specdojo/<種類>s/`）を先に探し、無ければ `ja` に戻ります。解決順は「利用リポジトリの選んだ言語 → 利用リポジトリの `ja` → package の選んだ言語 → package の `ja`」で、eject した利用リポジトリの kata が package より優先される順は変わりません。exec plan などが示す rulebook・recipe・sample・template のパスも同じ順で解決します。`kata eject` と `kata install` は解決した言語の置き場所へコピーします。`kata list` の最後の `LOCALE` 列は解決した文書の言語を示し、英語を選んで日本語へ戻った文書は `ja (fallback)` と表示します。登録簿の個票・一覧・派生ビューと成果物カタログの索引の template は、`kata_locale` ではなく `output_locale` で選んだ言語を使います。plan・result の雛形（`exec-templates`）の言語も `output_locale` で選び、`kata list` もその言語の雛形を示します。

project の `repos` に SpecDojo 本体のリポジトリ（型のディレクトリを持つリポジトリ）を宣言すると、利用リポジトリと package のあいだに本体の作業版を挟み、公開前の型を npm 同梱版より優先します。`kata list` の `SOURCE` 列は `repo:<name>` になり、`kata eject` と `kata install` は作業版を利用リポジトリへコピーします。exec plan は作業版を `<repo>:<path>` で参照し、型の保守の plan はその値を `targets` にします。grade は利用リポジトリと作業版の型を評価対象・参考資料にし、npm 同梱の型は使いません。npm 同梱の型（`node_modules/specdojo`）を対象にする保守の plan は作成を止めます。宣言できる本体のリポジトリは 1 つです。

| コマンド                 | 用途                                             | 例                                                        |
| ------------------------ | ------------------------------------------------ | --------------------------------------------------------- |
| `kata list`              | kata を解決元と eject 可否つきで一覧表示         | `specdojo kata list --all`                                |
| `kata show <id>`         | 解決順序に従って kata の内容を表示               | `specdojo kata show specdojo:pjr-rulebook`                |
| `kata status`            | 参照中 / eject 済みと package 原本との差分を表示 | `specdojo kata status --kind template`                    |
| `kata eject`             | package の kata と付属ファイルを正準パスへコピー | `specdojo kata eject --id specdojo:pjr-rulebook`          |
| `kata install`           | eject 可能な全種別を利用リポジトリへコピー       | `specdojo kata install --all --dry-run`                   |
| `kata confirm <kata...>` | 人が確定した型を `ready` に上げて記録する        | `specdojo kata confirm cxd br --by <name> --ref PJR-XXXX` |

主要オプション:

| オプション       | 用途                                                                                                                                                     |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--kind <kind>`  | `list` / `show` / `status` を対象種別で絞る                                                                                                              |
| `--project <id>` | `repos` から本体の作業版を探す project を指定する。省略時は `SPECDOJO_PROJECT`、今のブランチの名前、`current_project`、`projects` の先頭の順に選ぶ       |
| `--dry-run`      | `eject` / `install` でコピー予定だけを表示する。`confirm` では上げるファイルと止まる理由だけを表示する                                                   |
| `--by <name>`    | `confirm` で必須。確定を判断した人。名簿の人（`type: human`）に限る                                                                                      |
| `--ref <id>`     | `confirm` で必須。判断の根拠になる登録簿の項目（`PJR-XXXX`）                                                                                             |
| `--force`        | `eject` / `install --all` で既存ファイルを上書きする                                                                                                     |
| `--all`          | `list` で eject できない `exec-template` / `schema` も表示する。`install` では rulebook / standard / recipe / sample / template の全ファイルを対象にする |

`list` / `show` / `status` の `--dry-run` は働きがないため、指定すると非推奨の警告を出します。次の互換性を変えられる版で外す予定です。呼び出しからこの指定を外してください。

`status` の `ejected` は利用リポジトリ側を参照している状態、`referenced` は package 側を参照している状態です。eject 済みのファイルは package 原本と比較し、`same` / `modified` / `package-missing` を表示します。

`list` は既定で eject できる種別だけを表示します。`EJECTABLE` 列が `no` の `exec-template` と `schema` は `--all` または `--kind exec-template` のように種別を指定したときに表示します。これらの ID は frontmatter を持たないためファイル名由来（`xep-template`、`dct-plan.schema`）になり、`specdojo:` の接頭辞が付きません。`show` は種別を問わず参照できます。

`eject` と `install --all` は既存ファイルを `--force` なしで上書きせず、`skip` として表示します。CLI と同じバージョンで使う必要がある `exec-templates` と `schemas` は個別 eject の対象外で、指定すると参照固定である旨を表示して終了コード 1 で終わります。`install --all` は docs サイト配信やオフライン運用向けの明示的な全量取得であり、通常のセットアップ導線では使用しません。

付属ファイルは一覧の kata に数えず、`eject`・`install --all` で本体と一緒にコピーします。
付属ファイルだけの差分も、eject 済みの親 kata の `modified` に含めます。対象形式と付属ファイルの
命名・配置・dry-run の詳細は [[specdojo:kata-guide|型の活用ガイド]] の「kata の付属ファイル」を参照してください。

`confirm` は、人が確定すると決めた型の `status` を `ready` に上げ、その判断を記録します。確定してよいかの判断はしません。型の名前（`-rulebook` を除いた名前）を 1 つ以上渡すと、rulebook と、rulebook が Frontmatter で宣言する recipe・sample・template のうち `draft` のものを上げます。型がプロダクトのリポジトリにあるときは、`repos` で宣言した作業版を変えます。正本の `docs/ja/specdojo/` を先に探し、そこに無い文書は、設定の `kata_locale` の置き場（`en` なら `docs/en/specdojo/`）のものを変えます。npm 同梱の型は対象外です。agent の実行の環境（`SPECDOJO_AGENT_ROLE` がある環境）からは使えません。

次のどれかがあると、理由とファイルを `STOP` で示し、渡した型を 1 つも上げずに終了コード 1 で終わります（`--dry-run` も同じ）。承認は渡した組に対するものなので、一部だけを上げることはしません。残りだけを確定するときは、止まった型を外して渡し直します。

- 段落か箇条書きの先頭に `_CONTEXT_:` が残っている。rulebook では、`_UNDECIDED_:` と `_TODO_:` も型そのものの未決として止める。recipe・sample・template の `_UNDECIDED_` と `_TODO_` は、例の内容や記入欄なので止めない。コードの中と、文の途中の目印は数えない。
- `status` が `draft` でも `ready` でもない（廃止した型など）。
- 宣言したファイルが無い、宣言とファイルの ID が違う、または名前の規則に合うファイルが宣言に無い。

採点が合格でない、採点の後に内容が変わった、宣言が `undecided` のままである場合は、`WARN` を出して続けます。

確定の記録は、project の `<execution_path>/kata/confirmations/<UTC>-<乱数>.json` に 1 回 1 ファイルで残します。確定した人・時刻・根拠・ファイルの一覧・変更の前後の内容のハッシュ・出した警告を持つので、型の名前やパスでこのディレクトリを検索すると、いつ誰が確定したかを引けます。commit はしません。変わったファイルと記録を、それぞれのリポジトリで commit してください。記録は型のファイルより先に書きます。途中で強制終了したときは、同じ引数で流し直すと残りの `draft` を上げ、記録をもう 1 件作ります。両方の記録を commit してください。確定をやめるときは、上がったファイルを戻し、記録を消します。

引数と設定の誤りは標準エラー出力に出します。`kata` のほかのコマンドも同じです。

日本語の正本がある翻訳の `status` は変えません。翻訳は別に確かめるためです。直前まで原文と合っていた翻訳だけは、`translated_from` の `source_hash` を変更後の原文に合わせます。古くなっている翻訳のハッシュは変えません。

## 2. update

`specdojo update` は `npx --yes @specdojo/update@latest` に引数をそのまま渡します。更新の手順は独立した道具の最新版が担います。`--files-only` を付けたときだけ本体で配った写しを確かめます。

0.18.x 以前から上げる最初の 1 回は、道具を直接呼んでください。古い版の `specdojo update` は道具へ委譲しません。

```bash
npx @specdojo/update --dry-run
npx @specdojo/update
# 0.19.0 以降
npx specdojo update --dry-run
npx specdojo update --to 0.19.0 --yes
npx specdojo update --to ../specdojo-0.19.0.tgz
```

| 道具へ渡すオプション | 用途                                                    |
| -------------------- | ------------------------------------------------------- |
| `--to <spec>`        | 上げる先の版・dist-tag・tarball のパス。既定は `latest` |
| `--dry-run`          | 計画だけを示し、コマンドの実行も書き換えもしない        |
| `--yes`, `-y`        | 計画を流す確認を省く。人が行う段では止まる              |
| `--done <id>`        | 済ませた人が行う段を指定する。繰り返し指定できる        |

道具は版の比較、CHANGELOG の表示、お知らせに基づく計画の提示と確認を行い、入れる前の段（古い版のコマンド・人が行う作業）、設定の書き換え、導入、入れた後の段、配った写しの確かめの順に進めます。package manager は lockfile から決め、版指定の形を保ちます。宣言済みの `@specdojo/docs-lint`・`@specdojo/docs-site` も更新します。`git commit`・`git push` は行いません。

道具は、`package.json` と同じディレクトリにある `.specdojo/` だけを確かめます。`package.json` の隣に設定が無いときは、移行のお知らせと配った写しを確かめていないことを、両方の場所とともに `WARN` で示します。その場合は CHANGELOG を読み、手で確かめてください。

終了コードは道具の値（0: 完了、1: 失敗、2: 人が行う段や確認待ちで停止）を返します。ネットワーク障害などで道具を取得・起動できないときは、理由と手で流すコマンドを示して終了コード 1 で止まります。

### 2.1. 配った写しだけを確かめる

```bash
npx specdojo update --files-only
npx specdojo update --files-only --dry-run --no-interactive
npx specdojo update --files-only --apply-unmodified
```

この処理は npm に問い合わせず、入っている版の原本と配布物を比べます。`--to` とは併用できません。

- 対象は使用中の provider の agent 定義・skill・rules と、既存の `lefthook.yml`・workflow・`.devcontainer/`・`.specdojo/host/` のスクリプトおよび hook の入口です。workflow が使う `tools/specdojo-evidence-scan.mjs` は、`lefthook.yml` が無く workflow だけを使う環境でも比べます。生成する配布物は利用リポジトリの設定を使い、条件を読めないものは理由を示して比較を省きます。利用者の内容と混ぜる `.vscode/extensions.json` は比べません。
- `config scaffold --coordinator` で置いた統括のファイルも比べます。統括を置いていないリポジトリでは、足りないファイルとして出しません。手で写し、配った写しの記録に無い統括のファイルは比べません。
- 対話では差分を示し、`y`（適用）・`n`（省略）・`a`（残りすべて適用）・`k`（手元を残す／追加しない）を聞きます。`k` では空でない理由を入力します。`n` は今回だけ省略し、判断を記録しません。既定は省略です。TTY でないときと `--no-interactive` は一覧を示します。
- `--apply-unmodified` は、残す判断の見直し対象を自動上書きせず、記録上、配ったままの写しを聞かずに更新し、新しく配るファイル（手元にも記録にも無いファイル）を聞かずに足します。手を加えた写しと由来の分からない写しは対話か一覧に残します。`--dry-run` は記録を含め何も書き換えません。
- 無いファイルは由来で分けて示します。新しく配るファイルは差分の一覧に `new distributed file` と示し、対話の `y` か `--apply-unmodified` で足します。記録があるのに無いファイル（利用者が消したもの）と「置かない」と記録したファイルは足さず、別の一覧に理由とともに示します。戻すときは `npx specdojo config scaffold --provider <name>` を使います。既存のファイルを上書きせず、その provider の無いファイルをすべて足します。仕事を任せていない provider では、割り当てに加えないよう `--files-only` を付けたコマンドを案内します。手元に 1 つもファイルが無い provider は確かめる対象にせず、`update` が新しく足すこともありません。統括のファイルは `npx specdojo config scaffold --coordinator --provider <name>` で戻します。
- 最後に変更ファイル、配布物の残りと由来の内訳、手で比べる対象、該当する移行のお知らせを示します。

### 2.2. 配った写しの記録

`init`・`config scaffold`（`--provider`・`--lefthook`・`--github-actions`・`--coordinator`）・`devcontainer scaffold`・`devcontainer host-script`・`update --files-only` は、配ったファイルのパスと中身の SHA-256 と配った版を `.specdojo/distributed-files.json` に記録します。記録はリポジトリに commit し、別の clone でも同じ判定になるようにします。

```json
{
  "version": 1,
  "files": {
    ".agents/skills/specdojo-onboarding/SKILL.md": {
      "sha256": "<64 桁の小文字の 16 進>",
      "specdojo_version": "0.19.0"
    }
  }
}
```

- 記録するのは、配ったファイルと、配る中身と同じ中身の既存のファイルだけです。配る中身と違う既存のファイルは、手を加えたかが分からないため記録しません。`.vscode/extensions.json` は利用者の内容と混ぜて書くため記録しません。統括の運用メモも、利用者が書き足していく文書のため記録しません。
- `update` と `doctor` は、今の中身が記録のハッシュと同じなら「配ったまま手を加えていない写し」、違えば「手を加えた写し」とします。記録は、前の版の原本との比べ方より優先します。このため、同じ版のまま（`--files-only`）でも見分けられます。
- 版を上げる前の写しの記録は更新の道具が扱い、最後の `update --files-only` が新しい版と同じ中身の写しを記録します。`--files-only` だけで比べる場合、記録の無い差分は由来の分からない写し（`unknown`）として扱います。
- 手元に無いファイルは、記録にも無ければ新しく配るファイル、記録にあれば利用者が消したファイルとします。記録そのものが無い古いリポジトリでは見分けられないため、無いファイルをすべて新しく配るファイルとして扱います。足しても既存のファイルを上書きせず、同じ実行で記録ができて次からは同じ扱いになるためです。置かないファイルは対話の `k` で記録してください。
- `lefthook.yml`・workflow・`.devcontainer/` のように設定から生成する配布物は、同じ組のファイルの記録が 1 つも無いときだけ扱いが違います。無いファイルを聞かずには足さず、差分の一覧に `not in this repository` と示します。足すときは対話で `y` を選びます。同じ組の記録ができた後は、上と同じく新しく配るファイルとして扱います。
- 中身が同じまま書き直しても、記録の版は最初に配った版のまま変えません。

#### 2.2.1. 意図して残す差分

`npx specdojo update --files-only` の対話で `k` を選び、理由（例: 「共有の agent 定義を使う」）を入力します。無いファイルにも同じ選択で「追加しない」と記録できます。JSON を手で編集する必要はありません。

判断は `version: 1` の省略可能なトップレベルの `retained` に、パスごとの `local_sha256`（無い場合は `null`）・`source_sha256`・`specdojo_version`・`reason` として保存します。配布時の `files` とは別に記録するため、残した手直しを未編集の写しとは扱いません。

原本と手元が記録時のままなら、`doctor` と `update --files-only` は差分や未追加の候補に数えません。原本または手元が変わる（削除・追加を含む）と、記録した理由と `npx specdojo update --files-only` での見直しを示します。版番号だけが変わっても原本が同じなら知らせません。`.devcontainer/` の生成物に入る作業フォルダとその親の名前は `source_sha256` に含めないため、名前や場所の違う clone・worktree でも判断は有効です（この計算を使う前の版の記録は、記録したときと同じ名前のフォルダで有効です）。見直しでは `y` で原本を適用して判断を解除するか、`k` で理由と hash を記録し直します。`--dry-run` と非対話の一覧表示では判断を記録しません。

従来の `version: 1` の記録も読めます。旧版 CLI は追加の `retained` を無視して従来どおり読み込みますが、差分を抑制せず、記録を書き直すと判断が失われる場合があります。判断を保存する操作には対応版を使ってください。

### 2.3. 移行のお知らせ（notice）

利用リポジトリの project に、版を上げた後の移行の作業（古い置き場の記録を移すなど）を伝える仕組みです。お知らせは npm の package の `templates/notices/<id>.yaml` に入り、`docs/specdojo/schemas/v1/notice.schema.yaml` で形を決めています。`specdojo update` の後と `specdojo doctor` が、設定の各 project について当てはまるお知らせを示し、`notice apply` が自分の登録簿へ todo として起票します。

| コマンド       | 用途                                                                       | 例                                                   |
| -------------- | -------------------------------------------------------------------------- | ---------------------------------------------------- |
| `notice list`  | 当てはまり、まだ起票していないお知らせを project ごとに示す                | `specdojo notice list`                               |
| `notice apply` | 当てはまるお知らせを、その project の登録簿へ todo として 1 回だけ起票する | `specdojo notice apply --project prj-0001 --dry-run` |

```bash
npx specdojo notice list --all
npx specdojo notice apply --project prj-0001 --dry-run
npx specdojo notice apply --project prj-0001 --commit
```

| オプション              | 対象    | 用途                                                                                                                                                     |
| ----------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--project <projectId>` | 両方    | 対象の project。`list` は省くと設定の全 project、`apply` は省くと `SPECDOJO_PROJECT`、今のブランチの名前、`current_project`、`projects` の先頭の順に選ぶ |
| `--all`                 | `list`  | 起票済み・当てはまらない・版の範囲外のお知らせも状態とともに示す                                                                                         |
| `--id <noticeId>`       | `apply` | このお知らせだけを起票する（繰り返し可）                                                                                                                 |
| `--dry-run`             | `apply` | 起票する個票と register のイベントを示し、何も書かない                                                                                                   |
| `--commit` / `--by`     | `apply` | `register add` へ渡す（commit する、同期を使う project では専用ブランチへ push する）                                                                    |

- お知らせの定義は、ID・題・対象の版の範囲（`versions.min` 以上、`versions.below` 未満）・当てはまるかの判定（`applies_when`）・すること（`steps`）・完了の確かめ方（`verification`）・起票する todo の題と完了条件の雛形（`todo`）からなります。
- 判定は宣言的な条件だけで書きます。`path_exists`・`path_missing`・`dir_has_files`（下のどこかにファイルが 1 つ以上ある）・`dir_has_direct_files`（直下にファイルがある）・`files_match`（名前の形に合うファイルがある。区切りごとの `*`・`?`・`[...]` と、任意の深さの `**`）・`files_contain`（`glob` に合うファイルの内容を `pattern` の JavaScript 正規表現（`u` フラグ）で判定。symlink・`node_modules`・`.git`・`secrets/`・`.env`・`.env.*` は除外）・`config_key_present`・`config_key_missing`（設定の project の項目）を `all` か `any` で組みます。パスでは `{base_path}`・`{execution_path}`・`{project_register_path}`・`{project_id}` を project の値へ置き換えます。リポジトリの外を指すパスと symlink は辿りません。任意のコマンドを流す判定はありません。
- 起票した個票の「入力」に `` `notice:<id>` `` の印を残します。この印が登録簿の個票（同期を使う project ではローカルの同期ブランチと、`git fetch` で取り込んだその追跡ブランチの登録簿も）にあるお知らせは、起票済みとして示さず、2 回は起票しません。判定に当てはまらなくなった（移行を終えた）お知らせも示しません。
- 起票は `register add --batch` の 1 回の記帳で行い、概要・完了条件（`todo.done_criteria` と `verification`）・作業内容の表（`steps`）を埋めます。CLI が付ける文と表の列は、設定の `output_locale` で選んだ言語で書きます（[[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]]）。お知らせの本文は訳しません。
- 設定が読み込みで止まるとき（0.19.0 で廃止した `register_sync` が残っているなど）も、`notice list` と `doctor` は検証前の設定でお知らせを判定して示し、続けて読み込みのエラー（原因と直し方）を出して終了コード 1 で終わります。`notice apply` は設定を読めないと起票できないため、先に設定を直します。

- `before_update: true` のお知らせは、`update` が新しい版を入れる前にも評価します（本書の「update」の「入れる前の段」）。

| お知らせの ID                   | 版        | 当てはまる条件                                                                                                                                                                                                                                 | すること                                                                                                                                                                                                                                                                                        |
| ------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `records-migration-0-15`        | 0.15.0 〜 | 0.10 の形（`exec/plans`・`results`・`evidence`）か 0.14 の形（項目 ID を繰り返す run・項目 ID をそのまま名前にした run、`JBR-` の Job の run、直下の event、`jobs/runs`、昔の名前の reports・routines・stops・watch、古い trials）の記録がある | 全員の CLI の版をそろえ、`node node_modules/specdojo/dist/migrations/migrate-records.js --project <id> --dry-run` から移す。段ごとに移して stage し、commit はしない。exec-events の専用ブランチを有効にした project では、`events` 段だけを専用ブランチの worktree で流す（`deferred` の手順） |
| `register-sync-removal-0-19`    | 0.19.0 〜 | 設定の project に `register_sync` がある                                                                                                                                                                                                       | 0.18.0 に戻し、全 clone で `register branch-push` を流して公開してから `register branch-merge` で統合ブランチへ取り込む。`sync` の 2 本を統合ブランチから作り、設定を `sync` に書き換えてから 0.19.0 に上げる                                                                                   |
| `legacy-agent-settings-0-19`    | 0.19.0 〜 | `.specdojo/exec-agent.yaml` がある                                                                                                                                                                                                             | 値を `.specdojo/exec-defaults.yaml` へ移して古いファイルを消す。`exec-strategy-*.yaml` の `rate_limit_policy` は `doctor` の `agent settings` の行に従う                                                                                                                                        |
| `yaml-modeline-schema-url-0-19` | 0.19.0 〜 | リポジトリに `docs/specdojo/schemas/v1` が無く、project の `base_path` の下の YAML に、`specdojo/schemas/v1/` の schema を相対パスで指す modeline がある                                                                                       | 移行スクリプト（`node_modules/specdojo/dist/migrations/migrate-schema-modelines.js`）で、modeline を公開 URL に書き替える。先に `--dry-run` で対象と件数を確かめる                                                                                                                              |
| `glossary-status-required-0-23` | 0.23.0 〜 | `docs/` か project の `base_path` の下に、ルートに `status` の無い用語集（`type: glossary` の YAML）がある                                                                                                                                     | ルートに `status: draft` を足す（人が確定した用語集だけは `ready`）。プロダクトリポジトリの用語集は判定に入らないため、手順で確かめる                                                                                                                                                           |
| `yaml-based-on-check-0-23`      | 0.23.0 〜 | 設定に `catalog_path` があり、`docs/` の下に、ルートか `x-spec-meta` に空でない `based_on` を持つ YAML がある（範囲の外を指すかは判定しない）                                                                                                  | `specdojo catalog validate` を流し、`based_on` のエラーが出た文書を、カタログの `depends_on` へ足すか `based_on` から外して直す                                                                                                                                                                 |
| `run-logs-untracked-0-23-1`     | 0.23.1 〜 | project の `runs/` の下に実行のログ（`*.log`）があり、`.gitignore` に `config init` が足すログの行（`runs/**/*.log`）が無い（Git が追跡しているかは判定しない）                                                                                | `config init` で `.gitignore` に行を足し、追跡しているログと計測を `git rm --cached` で外す（[[specdojo:plan-result-lifecycle-guide\|plan/resultライフサイクルガイド]] の「ログと計測を Git の管理から外す」）                                                                                  |

## 3. devcontainer

`devcontainer` は、利用リポジトリの `.devcontainer/` 環境を構築するためのサブコマンドです。VS Code Dev Container などで、オーケストレーターを起動するための分離されたコンテナ環境を生成します。

| コマンド                   | 用途                                                                    |
| -------------------------- | ----------------------------------------------------------------------- |
| `devcontainer scaffold`    | `.devcontainer/` の設定ファイル群を生成する                             |
| `devcontainer host-script` | ホストから tmux へ接続するスクリプト本体を `.specdojo/host/` に書き出す |

### 3.1. devcontainer scaffold

`devcontainer scaffold` は、指定された provider の CLI と、要求された追加機能を組み込んだ `devcontainer.json` と `post-create.sh` を生成します。あわせて、常時稼働ホストへの接続と tmux セッション維持のためのサンプルスクリプト（`.devcontainer/remote-host/specdojo-tmux.sh.sample`）と接続元 SSH 設定サンプル（`.devcontainer/remote-host/ssh-config.sample`）も生成します。provider は `claude`、`codex`、`copilot`、`opencode`、`antigravity` を指定できます。`--editor emacs` / `--editor vim` を指定した場合は、それぞれ Emacs 用の `emacs/init.el` / Vim 用の `vim/vimrc` も生成します。Dev Container は任意の実行環境であり、既存の Node.js 環境を置き換える必須手順ではありません。

主要オプション:

| オプション                | 用途                                                          |
| ------------------------- | ------------------------------------------------------------- |
| `--preset <name>`         | `minimal` / `recommended` / `full` の構成をまとめて適用する。 |
| `--provider <names>`      | `claude,codex` のようにカンマ区切りで provider を指定する。   |
| `--editor <names>`        | `emacs,vim` のようにエディタと初期設定を追加する。            |
| `--ollama`                | Ollama への接続設定（環境変数）を追加する。                   |
| `--cron`                  | cron をインストールし、接続時にサービスの稼働を確かめる。     |
| `--tmux`                  | tmux をインストールする。                                     |
| `--workspace-name <name>` | Dev Container 内で使う親ディレクトリ名を上書きする。          |
| `--host-port <port>`      | 文書サイトを公開するホスト側のポートを固定する。              |
| `--force`                 | `.devcontainer/` が既に存在する場合に上書きする。             |
| `--dry-run`               | 実際にファイルを作成せず、作成予定のファイルを表示する。      |

preset の違いは次のとおりです。preset は provider とは別に選び、個別の `--ollama`・`--cron`・`--tmux`・`--editor` を追加指定できます。

| preset        | 内容                                                                                                                                                                                    |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `minimal`     | 選んだ provider の CLI と SpecDojo の動作に必要な最小構成。preset を省略した場合と同じ。                                                                                                |
| `recommended` | `minimal` に `gh`、Emacs、Vim、tmux、ripgrep、fd、fzf、yq、shellcheck、shfmt、文書作業向けの VS Code 拡張・設定を追加する。fd は `fd-find` package から `fd` コマンドとして利用できる。 |
| `full`        | `recommended` に Ollama 接続と cron を追加する。                                                                                                                                        |

```bash
# claude と codex 用の CLI を含む Dev Container を生成する
npx specdojo devcontainer scaffold --provider claude,codex

# SpecDojo の文書作業向けの推奨設定をまとめて追加する
npx specdojo devcontainer scaffold --provider claude,codex --preset recommended

# ローカル LLM や routine を含む開発用の構成を追加する
npx specdojo devcontainer scaffold --provider claude,codex --preset full

# 追加オプションを指定する
npx specdojo devcontainer scaffold --provider claude --ollama --tmux

# 端末版 Emacs と、すぐ使える組み込み機能だけの設定を追加する
npx specdojo devcontainer scaffold --provider claude --editor emacs

# ホスト側の親名を変えた後も、コンテナ内の従来パスを保つ
npx specdojo devcontainer scaffold --workspace-name app1-workspace
```

`.devcontainer/` が既に存在する場合は何も書き込まず、置き換える場合だけ `--force` を指定します。上書き前や初回生成前は `--dry-run` で対象ファイルを確認してください。

`.devcontainer/` を作った後で `init`・`config scaffold --provider`・`devcontainer scaffold` に別の provider を指定しても、コンテナの設定は変わりません。その provider の設定が `devcontainer.json` に無いときは、作り直すコマンドを含む反映の手順を表示します。

生成設定は provider の設定ディレクトリを名前付きボリュームへ保存してコンテナ再作成後も利用できるようにし、ホストの認証情報・秘密鍵・`.env` を直接マウントしません。認証は生成したコンテナ内で利用者が必要なときに行い、自動ログインはしません。

コンテナの時間帯（`containerEnv.TZ`）には、project の設定の `run.register_date_timezone` を使います。設定に無ければ書かず、コンテナは UTC のままです。project がまだ無ければ、実行した環境の時間帯を使います（UTC のときは書きません）。`update` は、手で変えた `TZ` を戻す差分も、`TZ` の無い `devcontainer.json` に足す差分も出しません。

生成する `devcontainer.json` は、利用リポジトリの親ディレクトリを `/workspaces/<親名>` へマウントします。親ディレクトリ内のほかのファイルもコンテナから見えるため、コンテナへ公開しないファイルは同じ親ディレクトリに置かないでください。親名に使えるのは英数字・`.`・`_`・`-` だけで、ほかの文字を含む場合はエラーにします。その場合は `--workspace-name <name>` で有効な名前を指定します（`specdojo init --devcontainer` でも同じ）。マウントの理由、`safe.directory` と `shutdownAction` の設定、親名を変えて作り直すときの注意は、[[specdojo:remote-host-development-guide|常時稼働ホスト運用ガイド]] の「Dev Container を生成する（任意）」を参照してください。

`codex` provider を指定した場合だけ、生成する `devcontainer.json` の `runArgs` に `--security-opt=seccomp=unconfined` を追加します。Docker の既定 seccomp profile は Codex 同梱の bubblewrap が sandbox 作成時に使う user namespace の作成を拒否するためです。この設定は devcontainer 全体の syscall filter を無効にしてコンテナの隔離を弱めますが、追加の Linux capability は付与せず、Docker が保護する `/proc` や `/sys` の system path も公開しません。`--security-opt=systempaths=unconfined` は、保護を外す範囲をさらに広げるため使用しません。

また、ベースイメージ `mcr.microsoft.com/devcontainers/typescript-node:22` にはシステムの bubblewrap が含まれています。Codex は PATH 上の `bwrap` を同梱版より優先しますが、システム版では Docker が保護する `/proc` の mount に失敗したときに Codex の回避処理が働かず、sandbox を開始できません（`bwrap: Can't mount proc on /proc: Operation not permitted` で止まります。システム版のエラー文が Codex の想定する `/newroot/proc` と異なるためです）。このため `codex` provider の post-create 処理は、`bubblewrap` package が導入済みの場合に限って削除し、Codex 同梱の bwrap を使わせます。削除に失敗した場合は警告を表示して残りの post-create 処理を続けます。

Codex 自身の sandbox は引き続き使用し、`workspace-write` で許可範囲外への書き込みが拒否されることを確認してください。`codex` 以外の provider だけを指定した場合は、bubblewrap の削除処理と seccomp の変更を追加せず、Docker の既定 seccomp profile を維持します。

名前付きボリュームは `<repository>-specdojo-*` という名前で生成します。`<repository>` は scaffold の対象ディレクトリ名を Docker volume 名に使える小文字へ正規化した値です。本体リポジトリや別の利用リポジトリとは共有せず、同じリポジトリの Dev Container を作り直した場合だけ再利用します。固定名を共有すればログインを使い回せますが、プロジェクトごとのアカウントを分けられず、`safe.directory` などのコンテナ固有 Git 設定も混在するため、分離を既定とします。volume 名は scaffold を実行した時点のディレクトリ名から決まり、生成した `devcontainer.json` に固定されます。後でディレクトリ名を変えても volume は変わりません。一方、別の場所にある同じディレクトリ名のリポジトリ（例: 別組織の `app`）を scaffold すると同じ volume 名になり、認証情報を共有します。分離したい場合は、生成後に `devcontainer.json` の `mounts` の `source` を一意な名前へ書き換えてください。

保存先は次のとおりです。「常時」は provider の指定にかかわらず mount します。`worktree_base` が親ディレクトリの外を指す場合は、警告を出して worktree を volume に置きません。worktree と `node_modules` を volume に置く理由と、依存の更新・作り直しの注意は [[specdojo:remote-host-development-guide|常時稼働ホスト運用ガイド]] の「Dev Container を生成する（任意）」を参照してください。

| 対象                          | コンテナ内の保存先                 | volume 名                             | 条件                   |
| ----------------------------- | ---------------------------------- | ------------------------------------- | ---------------------- |
| コンテナ固有の Git 設定       | `/home/node/.config/git`           | `<repository>-specdojo-git`           | 常時                   |
| exec の worktree              | `worktree_base` が指すディレクトリ | `<repository>-specdojo-worktrees`     | 常時                   |
| 利用リポジトリの依存          | 利用リポジトリの `node_modules`    | `<repository>-specdojo-node-modules`  | 常時                   |
| GitHub CLI の設定・認証       | `/home/node/.config/gh`            | `<repository>-specdojo-gh`            | `recommended` / `full` |
| Claude Code の設定・認証      | `/home/node/.claude`               | `<repository>-specdojo-claude`        | `claude` provider      |
| Codex の設定・認証            | `/home/node/.codex`                | `<repository>-specdojo-codex`         | `codex` provider       |
| Copilot の設定・認証          | `/home/node/.copilot`              | `<repository>-specdojo-copilot`       | `copilot` provider     |
| OpenCode の設定               | `/home/node/.config/opencode`      | `<repository>-specdojo-opencode`      | `opencode` provider    |
| OpenCode の認証・アプリデータ | `/home/node/.local/share/opencode` | `<repository>-specdojo-opencode-data` | `opencode` provider    |
| Antigravity の設定            | `/home/node/.config/antigravity`   | `<repository>-specdojo-antigravity`   | `antigravity` provider |
| Antigravity の設定・認証      | `/home/node/.gemini`               | `<repository>-specdojo-gemini`        | `antigravity` provider |

OpenCode の API key は `/home/node/.local/share/opencode/auth.json` に入り、設定とは別の `opencode-data` volume に残ります。

`post-create.sh` と毎回の起動時の `post-start.sh` は、共通の `prepare-agent-dirs.sh` を呼びます。選んだ構成で volume にする Git・agent の設定ディレクトリを作り、所有者をコンテナユーザー、権限を 700 に整えます。global Git config は 600 にし、Dev Containers がコピーした `~/.gitconfig` の include は重複なく先頭へ加えます。ホスト上のファイル自体は mount しません。

接続時の `postAttachCommand` は `kill-stale-vscode.sh` で旧 VS Code Server・既知の拡張ホスト・file watcher と、親を失った言語サーバーなどを整理します。ptyHost とその子孫、および実行ファイル名が `claude`・`codex`・`agy`・`copilot`・`opencode` の agent CLI とその子孫は、停止せず保護対象として表示します（Node.js で起動した同名のエントリーポイントも含む）。ptyHost 配下のシェルに実行中の子プロセスがある旧 server も保護します。子が無い場合や tmux クライアントだけの場合は旧 server を停止します。最新の server と接続中のプロセスツリーは残し、接続状態を調べられない場合は停止を見送ります。停止の直前にも起動時刻と接続を確かめ直し、一覧の後に入れ替わったものや接続が付いたものは停止しません。ターミナルや CLI まで停止する場合だけ、手動で `bash .devcontainer/kill-stale-vscode.sh --include-terminals` を使います（`--dry-run` と併用可）。手動で `bash .devcontainer/kill-stale-vscode.sh --list`（一覧）または `--dry-run`（停止候補）も使えます。cron を含む構成だけ `ensure-cron.sh` も生成し、接続時に未起動なら開始します。cron が未導入なら何もしません。

`post-create.sh` は、文書サイトが使う D2 CLI を `install-d2.sh` で `~/.local/bin` に入れます。正しい版があれば入れ直しません。失敗したときの扱いと、既存の `.devcontainer/` への足し方は [[specdojo:remote-host-development-guide|常時稼働ホスト運用ガイド]] の「エディタ・tmux・コンテナの既定の設定」を参照してください。

文書サイト用に `appPort` と `portsAttributes` のラベルを設定します。コンテナの中の番号は `npm run docs:dev` の既定の 5173 で固定し、ホスト側の番号は次の順で決めて、決まり方を表示します。`--dry-run` でも同じ判定を表示します。

1. `--host-port`（`init` では `--devcontainer-port`）の指定。その番号を固定して書きます。使用中なら警告します（コンテナの中で実行した場合は、ホストの使用状況を確かめられません）。
2. 今の `.devcontainer/devcontainer.json` が 5173 に割り当てている固定の番号（`--force` で作り直すときに変えないため）。
3. どちらも無ければ、番号を書きません。コンテナを作るときに、起動スクリプト（`devcontainer host-script`）が空いている番号を選びます。

| ホスト側の番号 | `appPort` の値                                                    |
| -------------- | ----------------------------------------------------------------- |
| 固定しない     | `["127.0.0.1:${localEnv:SPECDOJO_DOCS_PORT:5173}:5173"]`          |
| 5173 に固定    | `[5173]`                                                          |
| ほかの番号     | `["127.0.0.1:<port>:5173"]`（`portsAttributes` の表示名にも書く） |

公開先はどれも `127.0.0.1` だけです。SSH 設定サンプルの `LocalForward` は、固定した番号だけを書きます。同じ番号を使い続ける方法と、番号を固定した既存の project の切り替え方は、[[specdojo:environment-setup-guide|環境の準備ガイド]] の「文書サイトのホスト側の番号」を参照してください。

コンテナからホストへ接続するため、全構成の `runArgs` に `--add-host=host.docker.internal:host-gateway` を含めます。追加スクリプトも配布記録と `update --files-only` の比較対象です。

エディタや shell の個人設定は既定では scaffold の出力へ埋め込みません。VS Code の Dev Containers を実行する側の User Settings に `dotfiles.repository`、必要に応じて `dotfiles.targetPath` と `dotfiles.installCommand` を設定すると、コンテナ作成時に dotfiles が自動導入されます。個人のリポジトリ URL は生成される `devcontainer.json` へ記録されません。

`--editor emacs` を指定すると、端末版 Emacs、ripgrep、TypeScript・Markdown・YAML・Bash 用の LSP サーバーと `.devcontainer/emacs/init.el` を追加します。初期設定は Emacs 組み込み機能だけを使い、`C-h` の後退、UTF-8、行番号、対応する括弧、端末マウス、作業ツリー外のバックアップ・自動保存、対応ファイルでの Eglot 自動接続を設定します。

post-create は、利用者の設定が無い場合だけ雛形を配置し、dotfiles などが先に置いた設定は上書きしません。Vim の雛形（`.devcontainer/vim/vimrc`）は、`~/.vimrc` と `~/.vim/vimrc` のどちらも無い場合だけ `~/.vimrc` へコピーします。Emacs の配置条件・配置先・既定値の変え方は [[specdojo:remote-host-development-guide|常時稼働ホスト運用ガイド]] の「Dev Container を生成する（任意）」を参照してください。コピー先を削除しない限り、再度 post-create を実行しても雛形の変更は反映されません。

`recommended` / `full` preset が追加する VS Code 拡張と、整形・schema の関連付けも同じ章を参照してください。`.vscode/extensions.json` の既存の recommendation は保持し、注釈や末尾のカンマがあるファイルには足りない id だけを挿し込みます。読めないときは書き換えず、手で足す id の一覧を警告として出し、ほかのファイルは作ります。個別の `--editor`・`--tmux` と一緒に指定した場合は両方を重複なく適用します。

### 3.2. devcontainer host-script

`devcontainer host-script` は、常時稼働ホストから devcontainer 内の tmux セッションへ入るためのスクリプト本体（`.specdojo/host/devcontainer-tmux.sh`）をワークスペースへ書き出します。

```bash
npx specdojo devcontainer host-script
```

主要オプション:

| オプション  | 用途                                                     |
| ----------- | -------------------------------------------------------- |
| `--dry-run` | 実際にファイルを作成せず、作成予定のファイルを表示する。 |

スクリプトは実行権限（`0o755`）付きで書き出され、同じ版で複数回実行しても内容は変わりません。既にあるスクリプトは上書きするため、手を加えた内容は残りません。残したいときは `update --files-only` で差分を確かめてください。実行すると、ラベル `devcontainer.local_folder` が一致するコンテナを探して tmux へ入り、コンテナが無いときだけ `devcontainer up` を動かします。文書サイトのホスト側の番号を固定していなければ、このときに `SPECDOJO_DOCS_PORT` の番号か、5173 から 5199 までの空いている番号を渡します。tmux に入る前に、文書サイトの URL と、SSH 越しなら `LocalForward` の行を示します。番号が埋まっていて停止中のコンテナを起動できないときは、理由と作り直しのコマンドを示して終わります。作業ディレクトリか実行ユーザーを求められないときは、原因を stderr に出力して終了します。対応 OS、ホスト側のラッパー、`SPECDOJO_NODE_BIN` の指定は [[specdojo:remote-host-development-guide|常時稼働ホスト運用ガイド]] の「Dev Container を生成する（任意）」を参照してください。

## 4. 関連ガイド

| 詳細                | 参照先                                                 |
| ------------------- | ------------------------------------------------------ |
| 導入の前に要る道具  | [[specdojo:environment-setup-guide\|環境の準備ガイド]] |
| CLI全体像と初期設定 | [[specdojo:waza-guide\|技の全体ガイド]]                |
| エージェント設定    | [exec設定ガイド](../guides/exec-config-guide.md)       |
