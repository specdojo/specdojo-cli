---
specdojo:
  id: specdojo:command-reference
  type: reference
  status: draft
  supersedes:
    - command-reference-guide
---

# CLIコマンドリファレンス

CLI Command Reference

`specdojo` CLI の主要コマンドを、用途、代表例、主要オプションに絞って説明します。背景や運用手順は各専門ガイドを参照します。

**対象範囲**

- `specdojo` CLI の主要コマンド（init / config / project / doctor / kata / playbook / catalog / deliverable / schedule / register / exec / job / agent / orchestrator / coordinator / grade / index / watch / build / where / routine / devcontainer / git / guarded-push / update / notice / test-docs / trace）

**ここで引けるもの**

- コマンドごとの用途と実行例、全体で共通のオプション、コマンド別の主要オプション

**詳細の参照先**

- CLI 全体の流れは [[specdojo:waza-guide|技の全体ガイド]]、運用上の判断と手順は各コマンド節からリンクした専門ガイドを参照してください。

## 1. 共通オプション

| オプション        | 用途                                               | 主な対象                                   |
| ----------------- | -------------------------------------------------- | ------------------------------------------ |
| `--project <id>`  | 対象 project を明示する                            | project に紐づくコマンド、`orchestrator`   |
| `--dry-run`       | 書き込みや実行を行わず予定内容を表示する           | scaffold / build / run / worktree / kata   |
| `--force`         | 既存ファイルの上書きや通常拒否される操作を明示する | scaffold / schedule build / release / kata |
| `--only <区分>`   | build の対象区分を絞る                             | `build`                                    |
| `--scope <scope>` | watch の対象範囲を絞る                             | `watch`                                    |

project の解決順序と設定は [[specdojo:waza-guide|技の全体ガイド]] を参照します。

### 1.1. 保存先の確認（where）

`specdojo where <種類> --project <id>` で、設定から解決した保存先を表示します。種類は `exec`・`catalog`・`schedule`・`timeline`・`job`・`routine`・`playbook` の7つです。表示内容と project の解決は各種類の従来の処理を使い、定義や生成物は書き換えません。`schedule` は strategy / track のファイル一覧、`routine` は定義ファイル一覧も表示します。`playbook` はオーケストレーターの運用メモのパスを表示し、ファイルがなければ `(does not exist)` を付けて終了コード 0 で終わります。パスは `playbook_path`（`base_path` からの相対。既定は `030-project-management/pm-orchestrator-playbook.md`）で変えられます。ローカル設定がある場合、`exec` はそのパス（`local-config:`）とローカルで上書きした項目（`local-override:`）も表示します。

```bash
specdojo where exec --project prj-0001
specdojo where routine --project prj-0001
specdojo where playbook --project prj-0001
```

### 1.2. 運用メモの雛形（playbook scaffold）

`specdojo playbook scaffold --project <id>` は、`where playbook` が表示するパスへ、運用メモの template（`pm-orchestrator-playbook-template`）から雛形を作ります。`_PROJECT_ID_` と `_PROJECT_NAME_` はプロジェクト ID に置き換え、残りの `_TODO_` は利用者が埋めます。既存のファイルは上書きせず失敗します。`--dry-run` で書かずに内容を表示します。章立ての決まりは [[specdojo:pm-orchestrator-playbook-rulebook|運用メモの rulebook]] を参照します。

### 1.3. 安定度の区分（stable / experimental）

利用するリポジトリが頼る約束ごと（設定・文書の形・記録・CLI・索引・型）を、安定度で 2 つに分けます。

- stable: 互換を壊す変更には、必ず移行の道（移行のお知らせ・移行のコマンド）を付けます。stable にするのは、形を機械で確かめる手段と移行の道の両方が今の実装にあるものだけです。
- experimental: 形がまだ動いているため、次の版で名前・キー・オプション・出力が移行の道なしに変わることがあります。使っても警告は出しません。

移行の道の共通の入口は、`specdojo update` の後と `doctor` が示す移行のお知らせ（「移行のお知らせ（notice）」を参照）です。記録の置き場の移行は、お知らせが案内する `node node_modules/specdojo/dist/migrations/migrate-records.js` で行います。

#### 1.3.1. 約束ごとの一覧

区分を個別に書いていないキーや項目は、その行の区分に従います。

| 約束ごと                                                                                                                                 | 区分         | 形を確かめる手段                                                                                                       | 移行の道                                                     | 正本                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| 設定 `specdojo.config.json`・`specdojo.local.config.json` の基本キー（トップレベル、project のパスキー・非パスキー。次の行のキーを除く） | stable       | `docs/specdojo/schemas/v1/specdojo-config.schema.yaml`、設定の読み込み時の検証                                         | お知らせ（例: `register-sync-removal-0-19`）                 | [[specdojo:specdojo-config-reference\|SpecDojo設定リファレンス]]                          |
| 設定の `sync`・`run`・`repos`・`coordinator`・`coordinated_by`・`references`・`agent_members_path`・`kata_locale`                        | experimental | 同上                                                                                                                   | お知らせ（例: `legacy-agent-settings-0-19`）                 | 同上                                                                                      |
| `.specdojo/exec-defaults.yaml`・`agent-members.yaml`                                                                                     | experimental | `exec-defaults.schema.yaml`・`agent-members.schema.yaml`                                                               | お知らせ（例: `legacy-agent-settings-0-19`）                 | [[specdojo:exec-config-guide\|exec設定ガイド]]                                            |
| 文書の frontmatter の `specdojo.id`・`type`・`status`・`part_of`                                                                         | stable       | `common-frontmatter.schema.yaml`・`deliverable-frontmatter.schema.yaml`（`@specdojo/docs-lint` の frontmatter の検査） | schema の版の規則とお知らせ                                  | [[specdojo:schema-versioning-standard\|Schema 版管理標準]]                                |
| 文書の種類ごとに足す frontmatter のキー                                                                                                  | experimental | 種類ごとの `*-frontmatter.schema.yaml`                                                                                 | 同上                                                         | 同上                                                                                      |
| 登録簿の個票の frontmatter                                                                                                               | stable       | `register-item-frontmatter.schema.yaml`、`register build`                                                              | お知らせ                                                     | [[specdojo:pjr-rulebook\|プロジェクト登録簿 作成ルール]]                                  |
| 登録簿の個票の本文の節の見出し                                                                                                           | experimental | なし                                                                                                                   | なし                                                         | 同上                                                                                      |
| exec のイベントと登録簿の event（`v: 1`）                                                                                                | stable       | `exec-event.schema.yaml`・`register-events.schema.yaml`、`exec validate --records-only`・`register branch-check`       | 版を上げる規則、`migrate-records.js` の段、お知らせ          | [[specdojo:record-event-versioning-guide\|記録のイベントの版と移行ガイド]]                |
| 実行記録の置き場（`execution/runs/<origin>/<item>/<run>/` の plan・result・evidence・`pipeline-state.json`）                             | stable       | `exec validate --records-only`                                                                                         | `migrate-records.js`、お知らせ `records-migration-0-15`      | [[specdojo:directory-layout-reference\|ディレクトリレイアウトリファレンス]]               |
| 実行記録の中身（evidence・`pipeline-state.json` のキー）                                                                                 | experimental | `exec-evidence.schema.yaml`・`pipeline-state.schema.yaml`                                                              | なし                                                         | `docs/specdojo/schemas/v1/`                                                               |
| CLI のコマンドとオプション                                                                                                               | コマンド別   | `--help` の印、コマンドの区分の表とのテスト                                                                            | お知らせ、`update`                                           | 「コマンドの区分」                                                                        |
| `.specdojo/doc-index.json`                                                                                                               | stable       | `doc-index.schema.yaml`（`build --only index` が書く前に検査する）                                                     | `version` を上げ、`build --only index` で作り直す            | [[specdojo:docs-structure-guide\|ドキュメント構成ガイド]] の「doc-index.json の約束ごと」 |
| 型（kata）の ID と、`kata eject` が写す相対パス                                                                                          | stable       | `rulebook-frontmatter.schema.yaml` ほか種類ごとの schema、`kata status`                                                | `kata eject`・`kata status`、お知らせ                        | [[specdojo:kata-guide\|型の活用ガイド]]                                                   |
| 型の本文と章の構成                                                                                                                       | experimental | frontmatter の schema だけ                                                                                             | `kata status` で同梱との差を示すだけ                         | 同上                                                                                      |
| schema の置き場 `docs/specdojo/schemas/v1/`                                                                                              | stable       | YAML の modeline と frontmatter の検査が `v1` の schema を指す                                                         | `v2` を出す規則（`v1` を 2 つ後の minor まで同梱）とお知らせ | [[specdojo:schema-versioning-standard\|Schema 版管理標準]]                                |

#### 1.3.2. コマンドの区分

`--help` のコマンド一覧と各コマンドの説明の末尾に `[stable]` か `[experimental]` を付けます。表にサブコマンドの経路がないものは、親のコマンドと同じ区分です。オプションは、属するコマンドと同じ区分とし、異なるものだけを正本（`src/shared/command-stability.ts` の `optionStability`）に書いて、そのオプションの説明にも印を付けます。現在、区分が異なるオプションはありません。

この表は `src/shared/command-stability.ts` の `commandStability` と一致することをテストで確かめます。

| コマンド              | 区分         |
| --------------------- | ------------ |
| `build`               | stable       |
| `catalog validate`    | stable       |
| `exec run`            | stable       |
| `init`                | stable       |
| `kata`                | stable       |
| `register`            | stable       |
| `update`              | stable       |
| `agent`               | experimental |
| `catalog`             | experimental |
| `config`              | experimental |
| `coordinator`         | experimental |
| `dashboard`           | experimental |
| `deliverable`         | experimental |
| `devcontainer`        | experimental |
| `doctor`              | experimental |
| `exec`                | experimental |
| `git`                 | experimental |
| `grade`               | experimental |
| `guarded-push`        | experimental |
| `index`               | experimental |
| `job`                 | experimental |
| `notice`              | experimental |
| `orchestrator`        | experimental |
| `orchestrator attach` | experimental |
| `playbook`            | experimental |
| `project`             | experimental |
| `register changes`    | experimental |
| `routine`             | experimental |
| `schedule`            | experimental |
| `test-docs`           | experimental |
| `trace`               | experimental |
| `watch`               | experimental |
| `where`               | experimental |
| `yaml-pages`          | experimental |

## 2. init / config / project

| コマンド          | 用途                                                                                                                | 例                                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `init`            | provider とニックネームを聞き、オーケストレーターの入口を作る                                                       | `specdojo init`                             |
| `config init`     | `specdojo.config.json` と `.gitignore` を個別に用意する                                                             | `specdojo config init`                      |
| `config show`     | 有効な `repos`、`references` と、ローカル設定に由来する値を表示する                                                 | `specdojo config show --project prj-0001`   |
| `config set-user` | ローカル設定に、このチェックアウトを使う人のニックネーム（`user.nickname`）を書く                                   | `specdojo config set-user --nickname indie` |
| `config scaffold` | provider、レビュー観点の差分、VS Code ワークスペース、Git hook、GitHub Actions の workflow、Slidev を個別に配置する | `specdojo config scaffold --slidev`         |
| `project list`    | 登録済み project を表示する                                                                                         | `specdojo project list`                     |
| `doctor`          | 使う環境のパターンに合わせて導入の前提を確かめる                                                                    | `specdojo doctor --tmux`                    |
| `project move`    | 別リポジトリへ移す前に、読むだけの点検をする                                                                        | `specdojo project move prj-0002 --check`    |

`init` は対話できる端末で、オーケストレーターの provider（複数指定可）と人のニックネームの 2 問だけを聞きます。各回答を検証し、不正ならその質問だけをやり直します。provider は少なくとも 1 つ選びます。project は作らず、共有設定を `projects: {}` で作り、ニックネームを Git 管理外のローカル設定の `user.nickname` に保存します。この初期保存時だけ人の名簿との照合を省きます。provider の本文・skill と起動スクリプトを配り、最後に起動コマンドと `orchestrator brief` の段階 0 から設定を進める案内を出します。

起動後は `config init --project <id> --name <name> [--nickname <nickname>]` で最初の project・登録簿・人の名簿を作れます。ニックネームを省略すると保存済みの `user.nickname` を使います。既に project がある設定ではこの形式を拒否します。引数なしの `config init` は従来のテンプレート作成です。

`--yes` または `--project` を付けた `init` は質問せず、従来どおり project・登録簿・名簿を作ります。非対話環境も従来の既定値を使います。`--exec`・`--catalog`・`--devcontainer`・`--lefthook` などの一括設定は維持します。既存ファイルは上書きせず、スキップしたパスを表示します。`--dry-run` は予定だけを表示し、ファイルや `package.json` を変更しません。

Antigravity（`agy`）provider を復元しました。`init`・`config scaffold`・`devcontainer scaffold` に `antigravity` を指定できます。`orchestrator launch --provider antigravity` と、非対話用の `agent launch --provider antigravity --role <edit|review|report>` がセッション別の権限を生成します。利用条件と移行手順は [[specdojo:orchestrator-operation-guide|オーケストレーター運用ガイド]] を参照してください。user-level 設定生成（`--global`）は引き続き非対応です。

非対話環境では質問せず、次の主要オプションと既定値を使います。

| オプション                     | 用途                                                                       | 既定値                                            |
| ------------------------------ | -------------------------------------------------------------------------- | ------------------------------------------------- |
| `--yes`                        | 質問せず既定値と指定済みオプションで実行する                               | -                                                 |
| `--project <id>`               | project ID                                                                 | `prj-0001`                                        |
| `--name <name>`                | project の表示名                                                           | `My Project`                                      |
| `--kata-locale <ja\|en>`       | 設定の `kata_locale` に書く kata の言語                                    | `ja`                                              |
| `--no-register`                | register を作らない                                                        | register を作る                                   |
| `--nickname <nickname>`        | 人の名簿に書く nickname                                                    | `owner`                                           |
| `--display-name <name>`        | 人の名簿に書く表示名                                                       | `Project Owner`                                   |
| `--provider <names>`           | provider をカンマ区切りで指定する                                          | `codex`                                           |
| `--exec`                       | executor / reporter の名簿と起動設定を作る                                 | 作らない                                          |
| `--catalog <size>`             | `small` / `medium` / `large` の成果物カタログを作る（対話では質問しない）  | 作らない                                          |
| `--devcontainer`               | 選んだ provider の Dev Container を作る                                    | 作らない                                          |
| `--lefthook`                   | commit 前と push 前の文書・SpecDojo 検査を行う Git hook を作る             | 作らない                                          |
| `--protect-main`               | Git hook の pre-push に main への push を拒む検査を足す（Git hook が要る） | 足さない                                          |
| `--github-actions`             | GitHub Actions の workflow を作る（対話では質問しない）                    | 作らない                                          |
| `--slidev`                     | Slidev 本体と kata 用の整形・検査設定を追加する                            | `full` の場合だけ追加                             |
| `--no-slidev`                  | `full` を選んだ場合も Slidev の追加を解除する                              | -                                                 |
| `--devcontainer-preset <name>` | Dev Container の preset（`minimal` / `recommended` / `full`）を選ぶ        | `recommended`                                     |
| `--tmux` / `--no-tmux`         | tmux でセッションを保つ（Dev Container ならホストの本体スクリプトも作る）  | `recommended` と `full` の Dev Container だけ使う |
| `--workspace-name <name>`      | Dev Container 内で使う親ディレクトリ名                                     | ホスト側の親名                                    |
| `--dry-run`                    | 作成・変更予定だけを表示する                                               | 書き込む                                          |

`--devcontainer-preset none` と `-` は非推奨です。この版では `minimal` と同じ構成として受け付け、標準エラーに `--devcontainer-preset minimal` への置き換え例を出します。`minimal` を指定してください。
`init --yes --devcontainer --devcontainer-preset full` は Slidev も追加します。Dev Container の
`full` は VS Code 拡張 `antfu.slidev` も含み、`minimal` / `recommended` は含みません。
拡張の選択とリポジトリの npm・整形設定は独立しているため、`--no-slidev` は拡張を外しません。
`devcontainer scaffold --preset full` 単体では npm・整形設定を変更しません。

`--tmux` は、Dev Container を作る場合は Dev Container の tmux と常時稼働ホストで使う本体スクリプト（`.specdojo/host/devcontainer-tmux.sh`）を作り、Dev Container を作らない場合は手元で tmux のセッションを作るか入るスクリプト（`.specdojo/host/local-tmux.sh`）を作ります。最後の案内には、選んだパターンの次の手順だけを出します。

`doctor` は、Node.js（`engines` の版）、Git とその `user.name`・`user.email`、agent の CLI（claude・codex・opencode・copilot・agy のどれか）を確かめます。`--devcontainer` では Docker と Dev Container CLI（Dev Container の中では省く）、`--tmux` では tmux も確かめます。WSL で作業ツリーが `/mnt/` の下にある場合は警告します。必須のものが足りないと、入れ方を表示して終了コード 1 で終わります。あわせて、設定の各 project に当てはまる移行のお知らせ（本書の「移行のお知らせ（notice）」）を `[!!] notice <project-id>` の警告として示します。お知らせは終了コードを変えません。配ったファイル（skill・agent 定義・`lefthook.yml` など）が入っている版の原本と違うときは、`[!!] distributed files` の 1 行で、違う数と由来ごとの内訳（配ったまま手を加えていない・手を加えた・由来の分からない。本書の「配った写しの記録」）と、`npx specdojo update --files-only`（手を加えていない写しがあれば `--apply-unmodified` も）を示します。無いファイルは数えず、終了コードも変えません。各 project の受信箱（`generated/pjr-inbox.md` と同じ判定）に未仕分けの項目があるときは、`[!!] inbox <project-id>` の 1 行で件数と読み方を示します。0 件の project は出さず、終了コードも変えません。

`init` が作る `.specdojo/agent-members.yaml` と `.specdojo/exec-defaults.yaml` は、選択した
provider だけを含みます。親 runner の検証は、対応する `package.json` の npm script が存在する
ID だけを `pipeline.parent_validations` へ設定し、該当する script がなければこの設定を省略します。
採用した ID と省略理由は実行時に表示します。最後にオーケストレーターの起動コマンド、最初の起票、
オーケストレーターを使わない `--executor-by` / `--reporter-by` の実行例、作成ファイルの commit を
次の一歩として表示します（カタログを作らなかった場合は、後から `catalog scaffold` で追加する案内も含みます）。`run.worktree_base` は `../<リポジトリ名>-worktrees` です。個別に設定する
場合は、以下の `config init`、`config scaffold`、`register scaffold` などを利用します。

`config init` は、register 単体で始められる `prj-0001` の最小設定を作成し、設定確認、任意の
provider 設定、登録簿作成の順に次のコマンドを案内します。`run.worktree_base` は実行した
リポジトリのディレクトリ名から `../<リポジトリ名>-worktrees` として設定します。あわせて、依存の
`node_modules/`、生成物（`generated/` 配下、`.specdojo/doc-index.json`、exec の実行ロック）、ローカル設定（`.specdojo/specdojo.local.config.json`）を除外する行を
`.gitignore` へ追記します。既存の行は変更せず、足りない行だけを追記するため、何度実行しても結果は
変わりません。`node_modules`、`/node_modules`、`**/node_modules` など同じ意味の行が既にある場合、
`node_modules/` は追記しません。設定ファイルが既にある場合も `.gitignore` の確認だけは行います。
追記した行と飛ばした行を表示し、追記があった場合は管理済みの `node_modules/` や生成物を
`git rm -r --cached` で外す手順を案内します。`config init --dry-run` は設定と `.gitignore` を
書き込まず、予定の内容だけを表示します。`config scaffold` の `--provider` には
`claude`、`codex`、`copilot`、`opencode`、`antigravity` を指定でき、`--dry-run` と `--force` も利用できます。どの provider でも、配る skill（`specdojo-exec-in-session`・`specdojo-exec-recover`・`specdojo-close-check`・`specdojo-onboarding`・`specdojo-criteria-writing`）の正本を `.agents/skills/<name>/SKILL.md` へ置きます。`.agents/skills` を読まない Claude Code には、正本を読ませるラッパーを `.claude/skills/<name>/SKILL.md` へ置きます。既にあるファイルは `--force` なしでは上書きしません。生成先はリポジトリ内で、利用者の設定（user-level）の生成には対応していません。

`config show` は、`specdojo.config.json` とローカル設定 `.specdojo/specdojo.local.config.json` のパス、ローカルで上書きした項目、project ごとの `repos` を表示します。各リポジトリには `shared`（共有の設定）、`local; shared: <path>`（パスの差し替え）、`local; added`（ローカルで追加）のいずれかを付けます。`references` は別名・設定パス・解決した実パス・`read-only`・設定の由来を表示します。`--project <id>` で project を絞っても、全 project 共通の参照先は表示します。ローカル設定に `user.nickname` があれば `local-user: nickname = <nickname>` を表示します。ローカル設定の許可キーと優先順位は [[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] の「ローカル設定」を参照してください。

`config set-user --nickname <name>` は、主の作業ツリーの `.specdojo/specdojo.local.config.json` に `user.nickname` を書きます。ファイルが無ければ作り、ほかのキーは残します。名前は、設定の各 project の人の名簿（`members_path`）にある nickname か別名でなければならず、agent の名簿（`agent-members.yaml`）の nickname を含む該当しない名前は書かずに終了コード 1 で終わります（誤りの文には人の nickname だけを示します）。名簿は検査せずに読んだ共有の設定から引くため、ローカル設定に誤った名前が残っていても書き換えられます。`--dry-run` は書かずに対象のファイルを表示します。オーケストレーターは起動時に `orchestrator brief` でこの値の有無を見て、無ければ名簿のどなたかを聞き、答えをこのコマンドで覚えます。

通常の `init` と `config init` は、markdownlint の設定がなければリポジトリ直下に
`.markdownlint.yaml` を作成します。SpecDojo の文書規約に合わせて MD013（行長）、MD024（見出しの重複）、
MD033（HTML）、MD036（強調だけの行）、MD041（先頭の H1）、MD060（表の列幅）を無効にします。
それ以外は markdownlint の既定の規則を使います。既存の `.markdownlint.*`・`.markdownlintrc`・
`.markdownlint-cli2.*` は保持し、競合する設定は追加しません。`--dry-run` は設定を書き込みません。
`init --lefthook` / `--slidev` では、後述の `.markdownlintrc` と CLI2 設定の配置を使います。

既存リポジトリでは `specdojo config init --dry-run` を確認してから `specdojo config init` を再実行すると、
SpecDojo の設定ファイルが既にあっても markdownlint の不足設定を追加できます。既存の規則を変更する場合は
利用側で編集してください。特に MD013 が有効な場合、長い行を許容するには `MD013: false` を設定します。
exec の result の commit 前検査は markdownlint-cli が読む利用リポジトリの設定（親ディレクトリの
`.markdownlintrc` を含む）を優先し、設定がなければ上記の6規則だけをコマンド引数で無効にします。
フォールバック用ファイルは利用リポジトリに作りません。CLI2 専用設定はこの検査では読みません。

`package.json` がある場合、provider ごとのオーケストレーター起動スクリプトも追加します。Claude Code は `orch:opus`・`orch:sonnet`、Codex は `orch:sol`（`gpt-6.1-sol`）・`orch:luna`（`gpt-6-luna`）、Antigravity は `orch:agy`・`orch:agy-neon`、OpenCode は `orch:opencode`、GitHub Copilot は `orch:copilot` です。既存のスクリプトは `--force` を付けても上書きしません。

`config scaffold --slidev` は、`@slidev/cli`・`prettier-plugin-slidev`・`prettier` の不足する
devDependencies を表示してから `package.json` へ追加し、未作成なら `.prettierrc` と
`.markdownlintignore`、基本設定の `.markdownlintrc`、VS Code 向けの `.markdownlint-cli2.yaml` を作ります。
既存の dependencies / devDependencies の同名項目は維持し、
`package.json` がない場合は追加例だけを表示します。依存のインストールは利用者が `npm install` で行います。

```bash
specdojo init --yes --slidev
# 初期設定済みのリポジトリに追加する場合
specdojo config scaffold --slidev --dry-run
specdojo config scaffold --slidev
npm install
```

CLI2 の設定は次の形です。既存の設定へ手で統合するときもこの形に合わせます。

```yaml
config:
  extends: .markdownlintrc
overrides:
  - filter:
      - docs/ja/specdojo/samples/**/*-slidev-sample.md
      - docs/ja/specdojo/templates/**/*-slidev-template.md
    combine: merge
    config:
      MD001: false
      MD022: false
      MD025: false
      MD031: false
      MD032: false
```

`.prettierrc`（別拡張子や `prettier.config.*`、`package.json` の `prettier` 設定を含む）と
`.markdownlintignore`、既存の `.markdownlint.*`・`.markdownlintrc`・`.markdownlint-cli2.*` は
`--force` を付けても保持し、手で統合する設定例を表示します。既存の設定と競合する場合は新規設定も
自動作成せず、不足する設定と移行方法を表示します。
`--lefthook --slidev` の同時指定では、新規の ignore に agent 定義とスライドの両方の除外を含めます。
`--dry-run` は内容を表示するだけで書き込みません。指定しなければ Slidev の依存・設定は追加しません。

対象になる命名、別名のスライドを足す箇所、override の順序と外す規則の理由、sample のビルド、テーマ・部品の用意は、
[[specdojo:kata-guide|型の活用ガイド]] の「Slidev の kata を検証する」を参照してください。

`config scaffold --lefthook`（`init --lefthook` も同様）は、利用リポジトリに `lefthook.yml`、
`.markdownlintrc`、`.markdownlint-cli2.yaml`、`.markdownlintignore`、
依存なしで起動できる `tools/install-lefthook.mjs`・`tools/specdojo-pre-commit.mjs`・
`tools/specdojo-pre-push.mjs`・`tools/specdojo-evidence-scan.mjs` を生成します。pre-commit では staged の Markdown と YAML だけを
Prettier で整形し、staged の Markdown だけを markdownlint で検査します。
また、`.specdojo/specdojo.config.json` の `project_register_path` 配下に staged の変更がある project では
`specdojo register build`、`catalog_path` 配下に変更がある project では `specdojo catalog validate` を
実行します。ただし登録簿の専用ブランチ（`sync` の `branches`。既定名を含む）への commit では、CLI が commit の前に検査を済ませているため、この 2 つを飛ばして 1 行の案内を出します。設定を読めない場合や detached HEAD では飛ばしません。`catalog_path` がない構成には catalog の command を生成せず、テストは hook に含めません。

pre-commit では次の 2 つも流します。

- `evidence-secret-scan`: 各 project の `base_path` と `execution_path`（既定 `execution`）の配下にある staged の実行記録から、認証情報（秘密鍵・トークン・URL の認証情報など）を探し、見つかれば commit を止めます。出力はファイル・行・種類だけで、値は出しません。SpecDojo の設定を読めない場合は何もしません。
- `register-branch-guard`: `sync` を使う project で、専用ブランチの外で個票と実行イベントを直接変える commit を止めます（`specdojo register branch-guard --staged`）。専用ブランチの上では通します。`sync` を使わない project では何もしません。

pre-push では `tools/specdojo-pre-push.mjs` が、Git が渡す push の対象を読み、次を流します。削除の push は検査しません。

- project ごとに、push する各 commit の実行記録の配置（`specdojo exec validate --records-only --commit <commit>`）。作業ツリーにしかない未 commit の run では失敗しません。
- `sync` を使う project で、その専用ブランチへの push だけ、範囲の外のファイルと個票の形（`specdojo register branch-check`）。
- `--protect-main` を付けて生成したときだけ、`refs/heads/main` への push を拒みます。既定では入れません。後から足す場合は `config scaffold --lefthook --protect-main --force` で作り直すか、`lefthook.yml` の `specdojo-checks` の `run` に `--protect-main` を足します。

hook の入口は Node 標準だけで動きます。今の作業ツリーに `node_modules` がなければ主の作業ツリーの道具を使い、specdojo の CLI が見つからない場合や設定を読めない場合は、1 行の案内を出して検査を飛ばします。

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
GitHub Copilot、OpenCode の agent 定義を検査対象から外します。既存の markdownlint 設定と ignore は
`--force` を付けても上書きしません。既存の `lefthook.yml` と `tools/` のファイルは `--force` なしでは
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

以前の scaffold が生成した `.markdownlint.jsonc` などが残っていると、VS Code で CLI2 の
`overrides` が効きません。既存リポジトリは次の手順で移行してください。

1. `.markdownlint.jsonc` / `.json` / `.yaml` / `.yml` の既存規則を `.markdownlintrc` に移します。
   YAML は JSON に変換し、コメントを除いて、ファイルの先頭を `{` にします。
   既存の `.markdownlintrc` があれば規則を統合します。
2. 移した旧 `.markdownlint.*` を取り除きます。対象ファイルの親ディレクトリにある設定も確認してください。
3. 既存の `.markdownlint-cli2.*` があればそのファイルへ、なければ `.markdownlint-cli2.yaml` へ、
   上例の `config.extends: .markdownlintrc` を設定します。相対パスは CLI2 設定ファイルからの位置に合わせます。
   `--slidev` が表示した override は先頭に統合します。
4. Prettier の Slidev override は末尾へ置き、`.markdownlintignore` と CLI2 の `filter` を同じ glob にそろえます。
   VS Code でスライドと通常の文書を開き、hook と result 検査でも基本設定が効くことを確認してください。

scaffold は `--force` でもこの移行を自動実行しません。Slidev のビルド・表示の検証手順は
[[specdojo:kata-guide|型の活用ガイド]] を参照してください。

`config scaffold --workspace` は、`.specdojo/specdojo.config.json` の `repos` 宣言から VS Code のマルチルートワークスペース（`<project-id>.code-workspace`）をリポジトリルートに生成します。`folders` にはプロジェクトリポジトリ（`.`）と各プロダクトリポジトリ（`repos[].path`）を宣言順に並べ、別リポジトリ構成でも 1 つの VS Code ウィンドウでプロジェクトとプロダクトを同時に開けます。`--project <id>` で対象 project を指定でき、省略時は `current_project` を使います。既存のファイルは `--force` を指定しない限り上書きしません。`repos` が宣言されていない project ではエラーになります。`--dry-run` は書き込まず予定の内容だけを表示します。

```bash
specdojo config scaffold --workspace
specdojo config scaffold --workspace --project prj-0002 --dry-run
specdojo config scaffold --workspace --force
```

`current_project` を設定しておくと、多くのコマンドで `--project` を省略できます。

`project move <project-id> --check` は、project を別のリポジトリへ移す前に、移す前に片付けるものと、移すときに写す・書き換えるものを一覧にします。ファイル・Git の refs・登録簿は書き換えません。移すこと自体はまだ自動化していないため、`--check` は必須です。付けないとエラーになります。`--json` を付けると同じ結果を JSON で出します。

| 点検                   | 見るもの                                                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `register-items`       | 状態が `in-progress` または `waiting` の登録簿の項目                                                                      |
| `schedule-tasks`       | 状態が `doing` または `blocked` の schedule タスク                                                                        |
| `exec-worktrees`       | プロジェクトのリポジトリと各 `repos` の exec ブランチ（`exec/<project-id>-*`、または `branch_template`）と、その worktree |
| `integration-branches` | project と `repos` の `integration_branch` があるか                                                                       |
| `routines`             | `routines_path` の有効な routine                                                                                          |
| `cross-project-links`  | 移す project とほかの project の間の wikilink と、frontmatter の `<project-id>:` 付きの参照                               |
| `config`               | 写す設定（`specdojo.config.json` の project の項目、`repos` の相対パス、名簿、`exec-defaults`、ローカル設定）             |
| `kata`                 | 参照する kata の数と、kata の出所（このリポジトリの `docs/ja/specdojo` か、`package.json` の `specdojo` の版）            |

点検ごとに `ok`（問題なし）、`needs-cleanup`（移す前に片付けが要る）、`check-manually`（手で確かめる）のどれかを出します。`needs-cleanup` が 1 つでもあると終了コード 1 で終わります。

```bash
specdojo project move prj-0002 --check
specdojo project move prj-0002 --check --json
```

### 2.1. kata

`kata` は、利用リポジトリで作成・上書きした型（Kata）と npm package から参照中の型を確認・取得します。対象種別は rulebook / standard / recipe / sample / template です。同じ正準パスにファイルがある場合は利用リポジトリ側を優先します。`kata_authority` の kata は `docs/ja/specdojo/<種類>s/<kata_authority>/` から解決し、`kata list` と `kata show` にも表示します。旧 `docs/ja/kata/<種類>s/` も読み、新配置への移動案内を標準エラーへ出します。新旧に同じ ID があれば新配置を優先します。

rulebook / standard / recipe / sample / template は、設定の `kata_locale` で選んだ言語の variant（`docs/<locale>/specdojo/<種類>s/`）を先に探し、無ければ `ja` に戻ります。解決順は「利用リポジトリの選んだ言語 → 利用リポジトリの `ja` → package の選んだ言語 → package の `ja`」で、eject した利用リポジトリの kata が package より優先される順は変わりません。exec plan などが示す rulebook・recipe・sample・template のパスも同じ順で解決します。`kata eject` と `kata install` は解決した言語の置き場所へコピーします。`kata list` の最後の `LOCALE` 列は解決した文書の言語を示し、英語を選んで日本語へ戻った文書は `ja (fallback)` と表示します。登録簿の個票・一覧・派生ビューの template は、個票の節を日本語の見出しで読み書きするため、`kata_locale` に関わらず `ja` を使います。

project の `repos` に SpecDojo 本体のリポジトリ（型のディレクトリを持つリポジトリ）を宣言すると、利用リポジトリと package のあいだに本体の作業版を挟み、公開前の型を npm 同梱版より優先します。`kata list` の `SOURCE` 列は `repo:<name>` になり、`kata eject` と `kata install` は作業版を利用リポジトリへコピーします。exec plan は作業版を `<repo>:<path>` で参照し、型の保守の plan はその値を `targets` にします。grade は利用リポジトリと作業版の型を評価対象・参考資料にし、npm 同梱の型は使いません。npm 同梱の型（`node_modules/specdojo`）を対象にする保守の plan は作成を止めます。宣言できる本体のリポジトリは 1 つです。

| コマンド         | 用途                                             | 例                                               |
| ---------------- | ------------------------------------------------ | ------------------------------------------------ |
| `kata list`      | kata を解決元と eject 可否つきで一覧表示         | `specdojo kata list --all`                       |
| `kata show <id>` | 解決順序に従って kata の内容を表示               | `specdojo kata show specdojo:pjr-rulebook`       |
| `kata status`    | 参照中 / eject 済みと package 原本との差分を表示 | `specdojo kata status --kind template`           |
| `kata eject`     | package の kata と付属ファイルを正準パスへコピー | `specdojo kata eject --id specdojo:pjr-rulebook` |
| `kata install`   | eject 可能な全種別を利用リポジトリへコピー       | `specdojo kata install --all --dry-run`          |

主要オプション:

| オプション       | 用途                                                                                                                                                     |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--kind <kind>`  | `list` / `show` / `status` を対象種別で絞る                                                                                                              |
| `--project <id>` | `repos` から本体の作業版を探す project を指定する。省略時は `SPECDOJO_PROJECT`、`current_project` の順に使う                                             |
| `--dry-run`      | `eject` / `install` でコピー予定だけを表示する                                                                                                           |
| `--force`        | `eject` / `install --all` で既存ファイルを上書きする                                                                                                     |
| `--all`          | `list` で eject できない `exec-template` / `schema` も表示する。`install` では rulebook / standard / recipe / sample / template の全ファイルを対象にする |

`list` / `show` / `status` の `--dry-run` は働きがないため、指定すると非推奨の警告を出します。次の互換性を変えられる版で外す予定です。呼び出しからこの指定を外してください。

`status` の `ejected` は利用リポジトリ側を参照している状態、`referenced` は package 側を参照している状態です。eject 済みのファイルは package 原本と比較し、`same` / `modified` / `package-missing` を表示します。

`list` は既定で eject できる種別だけを表示します。`EJECTABLE` 列が `no` の `exec-template` と `schema` は `--all` または `--kind exec-template` のように種別を指定したときに表示します。これらの ID は frontmatter を持たないためファイル名由来（`xep-template`、`dct-plan.schema`）になり、`specdojo:` の接頭辞が付きません。`show` は種別を問わず参照できます。

`eject` と `install --all` は既存ファイルを `--force` なしで上書きせず、`skip` として表示します。CLI と同じバージョンで使う必要がある `exec-templates` と `schemas` は個別 eject の対象外で、指定すると参照固定である旨を表示して終了コード 1 で終わります。`install --all` は docs サイト配信やオフライン運用向けの明示的な全量取得であり、通常のセットアップ導線では使用しません。

付属ファイルは一覧の kata に数えず、`eject`・`install --all` で本体と一緒にコピーします。
付属ファイルだけの差分も、eject 済みの親 kata の `modified` に含めます。対象形式と付属ファイルの
命名・配置・dry-run の詳細は [[specdojo:kata-guide|型の活用ガイド]] の「kata の付属ファイル」を参照してください。

## 3. catalog / deliverable

`catalog` は成果物カタログ（`dct-*.yaml`）を扱います。

| コマンド                     | 用途                                                                                       | 例                                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `catalog scaffold`           | テンプレートから `dct-*.yaml` を生成する                                                   | `specdojo catalog scaffold --project prj-0001`                                                   |
| `where catalog`              | catalog 関連パスを表示する                                                                 | `specdojo where catalog --project prj-0001`                                                      |
| `catalog validate`           | `dct-*.yaml` を検証する                                                                    | `specdojo catalog validate --project prj-0001`                                                   |
| `catalog rewrite-repo-paths` | カタログのパスを `<repo>:<path>` へ書き換え、grade の結果を `grade/results/<repo>/` へ移す | `specdojo catalog rewrite-repo-paths --project prj-0001 --map '/docs/ja/product/=cli' --dry-run` |
| `build --only catalog`       | `generated/dct-*.md` を生成する                                                            | `specdojo build --only catalog --project prj-0001`                                               |

`catalog validate` は、各成果物の `done_criteria[].viewpoint` を project の観点定義（`viewpoints_path` の継承を解決した結果。未設定なら共通の観点定義）と突き合わせます。観点定義に無い観点はエラーにし、ファイル・`local_id`・観点 ID を表示します。成果物として採点する項目で `grade_targets` が `deliverable` を含まない観点（例: `grade_targets: [kata]` の `vp-qe-kata-conformance`）も、成果物の採点で使えないためエラーにします。`grade_targets` を省いた観点は通します。型の置き場（`docs/ja/specdojo/` の `rulebooks`・`recipes`・`samples`・`templates`）と `trash` の項目は成果物として採点しないため、観点の存在だけを確かめます。`viewpoints_path` を指定していてファイルが無い project では、観点の検査を飛ばして警告を 1 件出します。

`catalog rewrite-repo-paths` は、リポジトリを分ける日に一度だけ流す移行の道具です。`--map <prefix>=<repo>[:<replacement>]`（繰り返し可）で対応表を渡します。`<repo>` は `repos` の名前で、`cli`・`vscode` は決め打ちしません。`<replacement>` を省くと接頭辞を含むパスをそのまま `<repo>:` の後ろに残し、空（`vscode:`）にすると接頭辞を取り除きます。長い接頭辞を優先します。

- カタログの `base_path`・`path`・`trash`・`trash_path`（`evidence_refs[].path` を含む）のうち、接頭辞に当たる値を `<repo>:<path>` へ書き換えます。コメントと書式は保ちます。対応表に当たらない値と、すでに対応表の repo で修飾された値は変えません。対応表にない `<name>:` の接頭辞は変えず、`skipped` に出します。
- `execution/grade/results/` 直下の結果のうち、`path` が対応表に当たるものを `grade/results/<repo>/` へ移し、1 行目の `$schema=` の相対パスを 1 階層深く直します。あわせて結果の本文の `path` を、`repos` で宣言した `path` を起点にした project root からの相対パス（例: `../specdojo-cli/docs/ja/specdojo/samples/bdd-sample.yaml`）へ書き換えます。grade の読み手（`grade validate`・結果の一覧・再評価の選び方など）はこの形で照合するためです。文書の内容のハッシュ（`content_hash`）とほかの項目は変えません。
- 対応表の repo が `repos` で宣言されていない結果は、本文の `path` を作れないため移さず、`skipped` に出します。先に `repos` を宣言します。
- `grade/results/<repo>/` に移し終えていて、本文の `path` が古い形のまま残る結果（以前の版の道具で移したもの）は、その場で本文の `path` だけを直します。
- カタログの計画（`plans/dct-plan-*.yaml`）は対象外です。計画の `inputs[].path`・`template.path` は判定したときに読んだ入力の記録で、計画からカタログを作る `catalog scaffold`・`catalog plan validate` はこれらのパスを開かないため、履歴として当時の形のまま残します。
- `--dry-run` は、書き換え・移動の件数と対象を JSON で出し、ファイルは変えません。`gradeResultMoves` は移す件数、`gradeResultPathRewrites` は本文の `path` を書き換える件数で、`gradeResults[]` の各要素に `pathFrom`・`pathTo` を出します。2 回目は 0 件です。移す先に同名のファイルがあるときは、何も変えずに終了コード 1 で止まります。stage と commit はしません。

`deliverable` はカタログが指す、人が編集する成果物ファイル本体を扱います。

| コマンド               | 用途                                                                    | 例                                                                          |
| ---------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `deliverable scaffold` | `dct-*.yaml` が指す成果物ファイル本体を生成する                         | `specdojo deliverable scaffold --project prj-0001`                          |
| `deliverable trash`    | 非推奨化した成果物ファイルを `trash` ディレクトリへ移動する（idは不変） | `specdojo deliverable trash --project prj-0001 --local-id cdfd-deprecation` |

主要オプション:

| オプション                     | 用途                                                                               |
| ------------------------------ | ---------------------------------------------------------------------------------- |
| `--size <size>`                | `small` / `medium` / `large` の成果物セットを選ぶ                                  |
| `--project-id <id>`            | 生成ファイルに埋め込む project ID を上書きする                                     |
| `--domain <domain>`            | `catalog scaffold` の対象をtemplateの`domain`で絞る（反復・カンマ区切り）          |
| `--var <NAME=value>`           | `catalog scaffold` で`_NAME_` placeholderを置換する（反復可能）                    |
| `--plan`                       | 保存済みの `dct-plan-<domain>.yaml` から決定論的に生成する                         |
| `--dry-run`                    | `--plan` の生成結果と既存ファイルとの差分を、書き込まずに表示する                  |
| `--dct <name>`                 | `deliverable scaffold` の対象を特定の `dct-*.yaml` に絞る（後述）                  |
| `--target <doc-id>`            | `deliverable scaffold` で特定の成果物 1 件だけを雛形にする（`--dct` との併用不可） |
| `--target-path <path>`         | カタログにない成果物の配置パス（`--target` と `--target-rulebook` と併用）         |
| `--target-rulebook <rulebook>` | カタログにない成果物の rulebook 文書 ID（`--target` と `--target-path` と併用）    |
| `--force`                      | 既存ファイルを上書きする                                                           |

`catalog scaffold`は、`--domain`を省略すると従来どおりすべてのDCT templateを対象にします。指定した場合は、ファイル名ではなくtemplate内の`domain`が一致するものだけを生成します。存在しないdomainを指定した場合は、部分的な生成を行わずエラーで終了します。

`--var`はtemplate内の文字列に含まれる`_NAME_`を置換します。`local_id`、`path`、`depends_on`、名称、概要、注記も同じ値で展開されます。`PROJECT_ID`は予約済みであり、project IDの上書きには`--project-id`を使用します。変数指定後もplaceholderが残る成果物は従来どおり生成対象から除外し、除外した`local_id`を警告します。

```bash
specdojo catalog scaffold \
  --project prj-0001 \
  --size large \
  --domain data-flow,data-model \
  --domain business-model \
  --var TERM=specdojo \
  --var DOMAIN=specdojo
```

`--dct <name>` で対象を特定の `dct-*.yaml` に絞れます。`name` は `dct-` プレフィックスや `.yaml` の有無を問わず、ドメイン名（例: `project-definition`）でも一致します。カンマ区切りまたは複数回指定で複数のカタログを対象にできます。指定名に一致する `dct-*.yaml` がない場合はエラーで終了します。

`deliverable scaffold` が使用する template は、各成果物の `rulebook` を辿り、rulebook frontmatter の `template` 文書 ID から解決します。同じ rulebook を参照する成果物は template を共有できます。`template: not-needed`、`template: undecided`、項目省略では template を使用せず、最小雛形を生成します。`local_id` と同名の template を暗黙には探索しません。

```bash
specdojo deliverable scaffold --project prj-0001 --dct project-definition
specdojo deliverable scaffold --project prj-0001 --dct dct-project-definition.yaml,dct-project-management.yaml
```

`--target <doc-id>` で成果物を 1 件だけ指定して雛形を作成できます（`--dct` とは併用できません）。カタログに登録されている成果物は、カタログの配置・rulebook・template の情報から 1 件だけ雛形を生成します。

カタログにない成果物は `--target-path <path>` と `--target-rulebook <rulebook>` をあわせて指定することで雛形を作成できます。パスの検証（リポジトリの中か、ファイル名か、ほかの文書が使っていないか）は register の `--target-path` と同じ規則で行われます。

`--dry-run` を指定するとファイルへの書き込みを行わず、作成予定（`Would create: <path>`）のみを表示します。既存ファイルがある場合は、`--force` が指定されていない限りスキップされます。

```bash
# カタログにある成果物を 1 件だけ雛形にする
specdojo deliverable scaffold --project prj-0001 --target prj-charter

# カタログにない成果物を雛形にする
specdojo deliverable scaffold --project prj-0001 --target my-spec \
  --target-path docs/ja/product/my-spec.md \
  --target-rulebook specdojo:cdfd-rulebook
```

`deliverable scaffold` の生成方針と `specdojo build` に含めない理由は [[specdojo:waza-guide|技の全体ガイド]] の `deliverable scaffold の生成方針`、生成系動詞の使い分けは同ガイドの `生成系動詞の標準`、成果物カタログから Schedule への展開は [Schedule設計ガイド](../guides/schedule-design-guide.md) の `成果物カタログとの責務分担` を参照します。

### 3.1. catalog plan（成果物インスタンスの判定）

`catalog plan` は、data-flow 等の上流成果物からどの成果物インスタンスが必要かを agent が判定した結果（`dct-plan-<domain>.yaml`）を扱います。判定結果はカタログディレクトリ配下の `plans/` に保存し、後続の決定論的ジェネレーターの入力にします。

| コマンド                | 用途                                                          | 例                                                                     |
| ----------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `catalog plan prompt`   | agent へ渡す判定指示（入力文書・出力規約）を出力する          | `specdojo catalog plan prompt --project prj-0001 --domain data-flow`   |
| `catalog plan scaffold` | 判定計画の骨組みを作る、または agent の判定結果を検証保存する | `specdojo catalog plan scaffold --project prj-0001 --domain data-flow` |
| `catalog plan validate` | 保存済みの `dct-plan-*.yaml` を検証する                       | `specdojo catalog plan validate --project prj-0001`                    |

主要オプション:

| オプション          | 用途                                                       |
| ------------------- | ---------------------------------------------------------- |
| `--domain <domain>` | 対象ドメインを指定する（`prompt` / `scaffold` は必須）     |
| `--input <path>`    | data-flow 以外の上流成果物を入力として明示する（反復可能） |
| `--from <path>`     | agent が出力した判定計画を検証して正準パスへ保存する       |
| `--out <path>`      | `catalog plan prompt` の出力をファイルへ書き出す           |
| `--dry-run`         | 書き込まずに差分を表示する                                 |
| `--force`           | 既存の判定計画を上書きする                                 |

運用手順は次のとおりです。

```bash
specdojo catalog plan prompt --project prj-0001 --domain data-flow --out logs/dct-plan-prompt.md
# 上記の指示で agent に判定させ、出力 YAML を保存先候補へ書き出す
specdojo catalog plan scaffold --project prj-0001 --domain data-flow --from <agent-output>.yaml
specdojo catalog plan validate --project prj-0001 --domain data-flow
specdojo catalog scaffold --project prj-0001 --domain data-flow --plan --dry-run
specdojo catalog scaffold --project prj-0001 --domain data-flow --plan
```

`catalog plan scaffold` は、`--from` を省略すると入力文書と未確定事項だけを埋めた骨組みを作ります。既存の判定計画がある場合は上書きせず、差分を表示して終了します。上書きは `--force` で明示します。

判定に使う data-flow 成果物が 1 件も無いドメインでは、`--input` で上流成果物を明示しない限りエラーで終了します。`trash/` へ移動した非推奨成果物は入力に含めません。既に `dct-<domain>.yaml` があるドメインでは、既存カタログを基準線として入力に記録し、差分レビューを促す警告を出します。

検証では、スキーマ適合に加えて、template との対応、placeholder の解決、パターンA / パターンBの整合、`local_id` の重複、`depends_on` の解決を確認します。未解決の placeholder や根拠の無い判断はエラーになり、`open_questions` へ移すよう促されます。

`catalog scaffold --plan` は判定済み plan と同じ `domain` の template をすべて読み、通常の scaffold と同じ `min_size`・placeholder・`part_of`・group・base path 規則で `dct-<domain>.yaml` を生成します。物理分割 template は `dct-<domain>-<part>.yaml` のまま生成します。検証エラーや既存ファイル競合が一件でもあれば、その domain のファイルは一件も書き込みません。既存内容を変更する場合は、`--dry-run` の差分を確認してから `--force` を指定します。

判定計画をスキーマ単体で検証する場合は次を実行します。

```bash
npm run validate:schema:file -- \
  --schema docs/specdojo/schemas/v1/dct-plan.schema.yaml \
  --data "docs/ja/**/plans/dct-plan-*.yaml" --allow-empty
```

## 4. schedule

`schedule` は `sch-strategy-<track>.yaml` から `sch-track-<track>.yaml` を生成します。

| コマンド                | 用途                                    | 例                                                                         |
| ----------------------- | --------------------------------------- | -------------------------------------------------------------------------- |
| `build --only schedule` | strategy から track schedule を生成する | `specdojo build --only schedule --project prj-0001 --track launch --force` |
| `where schedule`        | schedule 関連パスを表示する             | `specdojo where schedule --project prj-0001`                               |

主要オプション:

| オプション        | 用途                                         |
| ----------------- | -------------------------------------------- |
| `--track <track>` | 生成対象 track を指定する                    |
| `--force`         | 既存の `sch-track-<track>.yaml` を上書きする |
| `--dry-run`       | 生成予定を確認する                           |

`--track` で指定した `sch-track-<track>.yaml` だけを生成・上書きします。プロジェクト共通の `sch-milestones.yaml` は、同じ `schedule_path` にある全 `sch-strategy-*.yaml` から再構築するため、指定外 track のマイルストーンも保持されます。既存 ID の表示順は維持し、新規 ID は末尾へ追加します。全 strategy のいずれかが不正、project ID が不一致、またはマイルストーン ID が重複している場合は、生成物を書き込まずに停止します。strategy の `scope.catalogs` と `include_kinds` から成果物が 1 件も出ない場合も、空の track を書かずに終了コード 1 で停止します。

Schedule設計の詳細は [Schedule設計ガイド](../guides/schedule-design-guide.md) を参照します。

### 4.1. schedule strategy（決定論的な strategy 生成）

`schedule strategy generate` は、DCT、epic、strategy の `approach_rules`、Kata の保存済み grade、標準 strategy profile から `sch-strategy-<track>.yaml` を生成します。grade の記録が無い配布物の Kata（eject していないもの）は利用可能とみなし、`WARN:` に示します。範囲は既存 strategy の scope、対象 track の epic の `domains`、互換用 `tml-index.yaml` の順に解決します。先に strategy へ scope と成果物別 intent を宣言してください。

```bash
specdojo schedule strategy generate \
  --project prj-0001 \
  --track data-model \
  --default-owner ARC \
  --gate-owner PM \
  --milestone-owner PM \
  --dry-run
specdojo schedule strategy generate \
  --project prj-0001 \
  --track data-model \
  --default-owner ARC \
  --gate-owner PM \
  --milestone-owner PM
```

主要オプション:

| オプション                 | 用途                                                               |
| -------------------------- | ------------------------------------------------------------------ |
| `--owner <local_id=ROLE>`  | 一成果物の主担当を明示する（反復可能）                             |
| `--default-owner <ROLE>`   | 既存 strategy から解決できない成果物の既定主担当                   |
| `--gate-owner <ROLE>`      | 生成する phase gate の owner                                       |
| `--milestone-owner <ROLE>` | 生成する group milestone の owner                                  |
| `--pass-owner <ROLE>`      | owner が複数にまたがる横断 pass の主担当                           |
| `--no-bootstrap-ordering`  | 非 bootstrap 成果物を代表 bootstrap の後へ置く既定動作を無効にする |
| `--dry-run` / `--force`    | 差分だけを表示する / 確認済みの差分で既存 strategy を上書きする    |

主担当の解決順は `--owner`、既存 strategy の `owner_rules`、`--default-owner` です。DCT の `done_criteria.roles` はレビュー担当であり、主担当として複製しません。主担当、gate / milestone / pass owner を決定できない場合、または `pm-roles.yaml` に存在しない場合は推測せず停止します。

書き込み前に intent の網羅・重複、追加パラメータ、都度収集した facts、必要な grade、scope で選択した全 `kind: work` の網羅、`scope.catalogs[].local_ids` の実在、strategy schema、project ID、参照、milestone ID 重複、`schedule build --dry-run` 相当を検証します。catalog の `local_ids` を省略した場合は従来どおり対象 kind の全成果物、指定した場合はその部分集合だけを生成します。不足時は暫定値で進めず停止します。既存 strategy は `--force` なしで保護し、同一内容の再生成は `Unchanged` として書き込みません。生成後は `schedule build --track <track> --force`、`exec refresh` の順に既存コマンドを実行します。

## 5. timeline（非推奨）

`tml-index.yaml`・`timeline_path` は非推奨であり、`timeline build` と `timeline where` は 0.10.0 で削除しました。全体計画は epic で管理し、`dashboard build` で `execution/generated/` に表とガント、未作成カタログを生成します。保存先確認には `specdojo where timeline` を使用します。epic のない track は全体計画に出しません。期間と範囲の扱いは [[specdojo:register-operation-guide|登録簿運用ガイド]]、移行手順は [[specdojo:timeline-design-guide|Timeline からの移行ガイド]] を参照してください。

| コマンド                 | 用途                                             | 例                                                   |
| ------------------------ | ------------------------------------------------ | ---------------------------------------------------- |
| `build --only dashboard` | epic に基づく全体計画を含む dashboard を生成する | `specdojo build --only dashboard --project prj-0001` |
| `where timeline`         | 互換用 timeline の関連パスを表示する             | `specdojo where timeline --project prj-0001`         |

## 6. register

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
| `register branch-merge`   | 専用ブランチを現在のブランチへ一方向に取り込む | `specdojo register branch-merge --project prj-0001`                         |
| `register branch-guard`   | 同期するファイルの直接の変更を検出する         | `specdojo register branch-guard --project prj-0001 --staged`                |
| `register branch-check`   | 専用ブランチへ push する commit を検査する     | `specdojo register branch-check --project prj-0001 --commit <sha>`          |
| `register branch-push`    | 専用ブランチを作成・push・復旧する             | `specdojo register branch-push --project prj-0001`                          |
| `register branch-refresh` | 統合ブランチを専用ブランチへ取り込む           | `specdojo register branch-refresh --project prj-0001`                       |

`register add` は ID を省略すると自動採番し、現在の project では現在の作業ツリーに type 別の個票を作成します。別 project を `--project` で指定して `--commit` を付けると、対象 project の統合ブランチを開いている worktree、または CLI が作る一時 worktree で起票・再生成・commit を完了します。ID は乱数部分を持ち、曖昧文字（`I` / `L` / `O` / `U`）を除いた英大文字+数字の 32 文字セットによる 4 桁（例: `PJR-4B7K`）です。個票 Frontmatter が分類、処理状態、優先度、担当、日付、結論の正本であり、`register build` は個票から一覧と派生ビューを生成します。`register` 系コマンドはすべて、成功時の通常出力を標準出力へ、エラーメッセージを標準エラー出力へ書きます。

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

`--start-on` は epic の `start_on` に予定開始日を記録します。epic 以外への指定や不正な日付は記帳前に拒否します。`update` で未指定なら保持し、`-` で削除します。`start_on` が `due_on` より後でも記録は保持しますが、`register build` は警告し、全体計画の期間を未定として扱います。開始日の優先順位は [[specdojo:register-operation-guide|登録簿運用ガイド]] を参照してください。

`register` の `--by` は、project の `pm-members.yaml` にある人の nickname、`.specdojo/agent-members.yaml` にある agent の nickname または alias、予約 actor の `SpecDojo`・`specdojo-orchestrator`・`night-orchestrator`・`coordinator-orchestrator` だけを受け付けます。`coordinator-orchestrator` は許す操作が絞られ、他の project への `add`（todo・question・note）、`update` の `--autopilot approved` と `--autopilot -`（と `--approval-ref`）だけの更新、統括の project（設定に `coordinator` を持つ project）の中の epic・decision・todo の `add` と `update` だけを通します。close・reject・defer・reopen などは記帳の前に終了コード 1 で拒否します。他の予約 actor は全部の操作を許します。agent alias は実体名で event に記録し、未知の値は書き込み前に拒否します。省略時は `SpecDojo` です。決定・承認では `PO` などの Role code や予約 actor ではなく、本人の nickname を指定します。

承認つきの autopilot: `register update --autopilot approved --approval-ref <project>:PJR-XXXX` は、統括の承認済みの実行計画（`coordinator plan approve` で `decided` にした decision）を根拠に autopilot を付け、参照を update event の `approval_ref` に残します。`--by coordinator-orchestrator` で `--autopilot approved` を付けるときは必須です。`--approval-ref` は `--autopilot approved`・`--by`・`--reason`・commit の指定とだけ組み合わせられます。`<project>` は対象の project から見た統括で、設定の `coordinated_by.project` と同じ値（同じリポジトリなら project ID、別のリポジトリなら `external_projects` の別名）でなければなりません。記帳の前に次を確かめ、どれかに当たれば理由をまとめて終了コード 1 で拒否します。

- 対象が todo・issue で `open`、依存が止めていない。
- 対象の project の設定に `coordinated_by` があり、参照の `<project>` がそれと同じ。
- 参照先が計画の decision で `decided`、close の主体が統括の project の名簿の人、`--reason` の先頭の要約値が今の「決定内容」の表と一致、題の日付の終わりまでの期限内。
- 計画の表に、統括から見た対象の `ref`（`<manages の値>:PJR-XXXX`）と `repository` の行がある。同じ ID の別のリポジトリの project は、リポジトリが違うため取り違えません。

参照先の計画は、`coordinated_by` の宣言から統括の登録簿の Git の refs（統合ブランチと register のブランチ）を引いて読みます。同じリポジトリでも別のリポジトリでも同じ形です。`--project` で別の project を指す `update` は、`--by coordinator-orchestrator` の autopilot だけの更新（`--commit` 必須）に限って受け付けます。同じリポジトリなら対象の統合ブランチで記帳し、別のリポジトリ（`external_projects` の別名）なら `register add` と同じく相手の CLI に委ねます。参照の `<project>` は相手の `external_projects` のうち呼び出し元のリポジトリの統括を指す別名へ書き換えて渡し、その別名が無ければ止めます。相手の CLI が `--approval-ref` を持たないときは、警告して付与そのものを渡さず、終了コード 1 にします（`coordinator grant` ではその項目が `refused`）。ほかの `update` は今までどおり拒否します。

`--input <text>` は、対話で得た前提・制約・委任範囲を個票本文の `入力` 節へ指定順に記録します。`update` で未指定なら保持し、指定すれば一覧を置換します。追記するときは既存分も含めて再指定し、`--input -` 単独で全削除します。add での `-`、空文字、削除と他の値の混在は拒否します。既存個票に節がなければ更新時に追加します。event の `input` は変更前後の JSON 配列を保持し、空は `-` で表します。register から生成する plan は approach の有無によらず、入力がある場合だけ完了条件とは別の「個票の入力（前提）」へ載せます。

`--commit-type <type>` と `--commit-scope <scope>` は、個票 Frontmatter の `commit_type` と `commit_scope` に Conventional Commits の type と scope を記録します。`update` では未指定なら保持し、`-` で削除します。`commit_type` に指定できる値は Conventional Commits の type（`feat`・`fix`・`docs`・`refactor`・`test`・`chore`・`perf`・`build`・`ci`・`style`・`revert`）です。`commit_scope` は英小文字・数字・ハイフン（`^[a-z0-9][a-z0-9-]*$`）を指定します。register の worktree 実行は、解決した値をプロダクトリポジトリの作業ブランチ名と commit・merge のメッセージのテンプレートにある `{type}`・`{scope}` へ入れます。SpecDojo の記録のリポジトリの記帳には使いません。

`commit_type` を省いた項目の type は利用時に設定と既定対応から解決し、個票へは書き込みません。優先順位・既定対応・テンプレートの書き方は [[specdojo:specdojo-config-reference|設定リファレンス]] の「`repos`のキー」を参照してください。

`--approach` を指定する場合、通常は `--target` が 1 件だけ必須です。成果物を作成・修正する approach の対象は、成果物カタログを優先して doc id を解決します。カタログがなくても、既存文書は文書索引と frontmatter から、新規文書は明示したパスと rulebook から解決できます。kata maintenance の対象は文書索引で解決し、approach に対応する kata 種別との一致も書き込み前に検証します。kata authoring は `--target` を新しい kata ID、`--source` を 0 件以上の読み取り専用の手本とします。2 個目以降の `--target` を手本として扱う旧入力は非推奨です。この版では `--source` と同じ手本として受け付け、標準エラーに `--source` への置き換え例を出します。

`sample-maintenance` は `type` を見ず、対象 `id` の末尾が `-sample` かどうかで判定します。利用者の authority の sample も同じ規則です。recipe・template・rulebook の maintenance は従来どおり `type` の一致を検証します。sample の `type` の規約は [[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] を参照してください。

カタログなしで使える成果物の approach は `fully-guided`・`condense`・`recipe-guided`・`freeform`・`retrofit`・`bootstrap`・`finalize`・`bootstrap-finalize` です。`cross-deliverable-dedup` はカタログが必要です。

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

project 間の受信箱: `register add --project <別の project>` は、起票した側の project を add event の `origin_project` に自動で残します（`--origin-project <id>` で明示も可。受け手自身の ID は残しません）。外部の project への起票では、相手の SpecDojo が 0.17.0 以上のときだけ渡し、古い相手には渡さずに警告します。相手が別のリポジトリなら、起票元のリポジトリの名前も `origin_repository` に残します（`--origin-repository <name>` で明示も可）。`origin_repository` のある起票は、受け手と同じ ID の project からでも起票元として残ります。相手の CLI が `--origin-repository` を持たないときは、警告して渡しません。`register build` は、`origin_project` か、`derived_from` が別の project の項目（`<project>:PJR-XXXX`）を指す `open` の項目のうち、`triage` event の無いものを `generated/pjr-inbox.md` に起票の古い順で表示します。`register triage --id <ID> --note <text> [--priority-proposal high|medium|low] [--created <ID>:question|handoff] --by <actor>` は、個票の `入力` 節へ仕分けの 1 行（優先度の案・理由・起票した項目）を足し、`triage` event を残します。状態・`priority`・autopilot は変えません。受信箱に無い項目（よそから来ていない・`open` でない・仕分け済み）は終了コード 1 で拒否します。別 project の `--project` は指定できず、受け手の作業場所で実行します。agent を起こす仕分けは「orchestrator」の `orchestrator inbox-triage` を参照してください。

`register changes --project <id> [--format table|json] [--only requests] [--no-ack]` は、前に読んだ位置（カーソル）より後の登録簿の変化を数えて一覧にします。数えるのは、新しい項目（`add` の event）、状態の遷移（`start`・`wait`・`review`・`close`・`reject`・`defer`・`reopen` の event と、状態を変える `update`）、受信箱に新たに載った項目です。欄の書き換えだけの `update`・`triage` などは数えません。作業ツリーではなく、`coordinator collect` と同じ Git の refs（統合ブランチと、`sync` を有効にした project の register のブランチのローカルとリモート追跡）から読み、`git fetch` はしません。ref の commit がカーソルと同じ project は event を読みません。`--project` が `coordinator.manages` を持つ統括の project なら、管理する全 project を `coordinator collect` と同じ鍵（`(project_id, repository)`）とラベル（`<label>:PJR-XXXX`）で読みます。

- カーソルは `<git-common-dir>/specdojo/register-changes/<project_id>.json` に置き、worktree をまたいで 1 つです。commit されず、`.specdojo/` には書きません。カーソルが無い初回と、カーソルに位置の無い project は、今の位置を覚えるだけで変化を数えません。
- `--no-ack` を付けなければ、読んだ位置までカーソルを進めます。`--no-ack` は変化を見るだけで、カーソルを書きません。
- 環境変数 `SPECDOJO_REGISTER_CHANGES_CURSOR` にカーソルのファイルのパスを渡すと、`--commit` 付きの `register` のコマンドは自分が commit した event をそのカーソルに既読として書きます。`register changes` はそれらを数えません（オーケストレーター自身の起票や遷移を通知しないため）。
- 終了コードは、すべて読めたら変化の有無によらず 0、読めない project があれば 2（理由を `unreadable` として出し、その project のカーソルの位置は残す）、宣言や引数の誤りは 1 です。JSON は `counts`（`total`・`new`・`transition`・`inbox`）・`projects`（project ごとの状態と読んだ ref の commit）・`changes`（変化ごとの `ref`・`kind`・event）を持ちます。
- `--only requests` は、依頼だけを一覧にし、ほかの変化は件数だけを 1 行で示します。依頼は、受信箱に新しく載った項目（ほかの project からの起票）と、同じ project へほかの人が新しく起票した項目です。`source` の列が、受信箱（`inbox from <起票元>`）かほかの人の起票（`other author`）かを示します。両方に当てはまる項目は 1 件で、件数は `inbox` に数えます。カーソルは一覧に出さなかった変化の分も進むため、後で見たいときは `--no-ack` を付けます。
- ほかの人の起票は、個票を足した commit の作成者（author）のメールが、手元の Git の `user.email` と違うことで見分けます。自分の手元で動く agent の起票は自分の起票とみなします。自分でも別のメールで commit すれば（ホスティングの画面での編集など）、ほかの人とみなします。`user.email` が無いときは、stderr に 1 行案内して受信箱の項目だけを数えます。メールと名前は、出力にもカーソルにも残しません。
- `--only requests` の JSON は `only`・`counts`（`total`・`inbox`・`other_author`）・`other_changes`（`total`・`new`・`transition`）・`projects`（`author_check` は、ほかの人の起票を見分けられたか）・`requests`（項目ごとの `ref`・`sources`・`origins` など）を持ちます。
- 設計は [[specdojo:coordinator-orchestrator-guide|統括オーケストレーターのガイド]] の「register の変化の通知」を参照してください。

`item_type: note` の `open` は継続して更新できる記録を表します。使い終わった note は `register close --id <id> --conclusion <text>` で `done` にします。`--conclusion` は必須で、移した先または古くなった理由を書きます。`--status` を省いた場合も `done` になり、`decided` など他の状態や結論の省略は終了コード 1 で拒否します。`register reject` / `register defer` も終了コード 1 で拒否し、使い終わった note は close で done にするよう案内します。`register build` の状態別一覧では done の note は open の一覧から外れ、必要になれば `register reopen` で `open` に戻せます。対応・回答・判断が必要な場合は `todo` / `question` / `decision` など目的に合う別の `item_type` で起票します。本文の追記や修正には `register update` を使用できます。

`--registered` / `--completed` にはタイムゾーン付きの RFC 3339 値（`2026-08-09T14:08:51Z` または `2026-08-09T23:08:51+09:00`）を指定し、保存時に UTC へ正規化します。タイムゾーンを含まない値は解釈が実行環境に依存するため受け付けません。期限（`--due`）は瞬間ではなく暦日のため `YYYY-MM-DD` のままです。

`register update --topic <slug>` は個票のファイル名と Frontmatter の文書 ID を同時に変更し、`docs/ja` 配下の旧文書 ID 参照を更新してから生成ビューを再生成します。変更は `action: update` の event に文書 ID の変更として記録されます。形式は英小文字・数字・単一ハイフン区切りに限り、変更先ファイルが存在する場合は書き込み前に停止します。

`register update --section <章の名前> --section-file <path>` は、個票の 1 つの章の本文を指定した Markdown ファイルの内容で差し替えます。章は見出しの番号を除いた名前（`完了条件`、`作業内容` など）で指定します。指定した章の見出し行（`## 3. 完了条件` など）はそのまま残し、次の同じ深さ（またはそれより浅い）見出しまでの本文だけを置き換えます。ほかの章や Frontmatter は変更しません。章の本文には、章より 1 段深い小節の見出し（`###`）を含められます。章の見出し（`##` 以浅）や `####` 以深の見出しを含むファイルは拒みます。個票に存在しない章名、読み込めないファイル、または `###` 以外の Markdown 見出しを含むファイルを指定した場合はエラーになり、個票は変更されません。変更は `action: update` の event に `field: section` として記録され、`--commit` と併用した場合は変更された個票とイベントファイルのみが commit されます。

`register update` は、個票の「作業内容」の表の行と章の末尾への追記も扱えます。表の列は見出しの名前（`No`・`作業`・`担当`・`状態`・`メモ`。英語の個票は `Work item`・`Owner`・`State`・`Notes`）で探すため、列の並びが違っても使えます。セルの中の `\|` は列の区切りとして扱いません。

- `--work-row <No>` は指した行を更新します。列は `--work-title`・`--work-owner`・`--work-status`・`--work-memo` で指定し、少なくとも 1 つが必要です。
- `--work-add <作業>` は表の末尾へ行を足します。No は既存の最大の No の次で、`--work-owner`・`--work-status`（既定は `open`）・`--work-memo`（既定は `-`）を同時に指定できます。
- `--section <章の名前> --append <text>`（または `--append-file <path>`）は、章の本文を消さずに末尾へ段落を足します。`--section-file`（丸ごとの差し替え）とは同時に指定できません。
- 指した行・列・章が無いとき、`--work-row` と `--work-add` を同時に指定したとき、`--topic` と同時に指定したときは、個票を書き換えずにエラーで止まります。
- 書き換えた表は列幅をそろえて書き、ほかの行と章は変えません。`--dry-run` は変わる行を `-`/`+` で示して書きません。変えた行や追記した章は、`action: update` の event に `field: section`（`作業内容 row 1: 状態`、`対応結果 appended` など）として記録され、`register history` で読めます。
- `--batch` の項目では、`work_rows`（`no` と `title`・`owner`・`status`・`memo`）、`work_adds`（`title` と `owner`・`status`・`memo`）、`appends`（章の名前から追記する本文への対応）で同じ指定ができます。

```sh
specdojo register update --project prj-0001 --id PJR-AB12 \
  --work-row 1 --work-status done --work-memo "実装済み"
specdojo register update --project prj-0001 --id PJR-AB12 \
  --work-add "確かめ" --work-owner specdojo-orchestrator
specdojo register update --project prj-0001 --id PJR-AB12 \
  --section 対応結果 --append-file tmp/result-note.md
```

`register add --batch <file>` と `register update --batch <file>` は、複数の項目を 1 回の記帳（ロックと `register build`）と 1 件の commit にまとめます。`<file>` は YAML で、`items` に項目を並べます。書式は次のとおりで、schema に合わない場合は全件分の不備をまとめて報告して何も書きません。

- 共通のキー: `title`、`description`、`topic`、`priority`、`difficulty`、`owner`、`due`、`start_on`、`track`、`domain`、`approach`、`target`、`source`、`target_path`、`target_rulebook`、`commit_type`、`commit_scope`、`from`、`depends_on`、`input`、`id`。`domain`・`target`・`source`・`from`・`depends_on`・`input` は文字列の配列です。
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

`register add` でも `--section` と `--section-file` を指定でき、template から作った個票の章を起票と同時に埋めます。どちらも繰り返し指定でき、指定した順に組にします。数が合わない場合や、template にない章名・読み込めないファイル・Markdown 見出しを含むファイルを指定した場合は、個票を作らずにエラーになります。外部 project への `register add` では使えません。

`register add --from <ID>` は、起票の元になった登録項目を個票 Frontmatter の `derived_from` へ記録します。`--from` は複数回指定でき、同じ project の項目は `PJR-XXXX`、別 project の項目は `<project-id>:PJR-XXXX` を使います。自己参照、未設定の project、存在しない項目は書き込み前に拒否します。別 project の項目は、その project の `integration_branch`（省略時は `project/<project-id>/develop`）の Git tree を読んで存在を確認します。その project が `sync` を有効にしているときは、取り込み前の個票も確かめられるよう、登録簿の専用ブランチ（ローカルと remote-tracking）も合わせて読みます。同じリポジトリの project も `external_projects` の project も同じ読み方です。`external_projects` の別名または `project_id` の項目は、`register add --project <別名>` と同じ解決（手元の設定の `path` の差し替えを含む）で相手のリポジトリを求め、相手の設定を読みます。作業ツリーはどのブランチを開いているか分からないため読みません。`register add` / `update` の `--from` では、別 project の項目が無いとき、同じリポジトリの project で読むブランチが 1 つも無いときに拒否します。相手のリポジトリが無い、設定が読めない、などで `external_projects` の項目を確かめられないときは、拒否せずに項目と `derived_from` を示す警告を出します。`register build`（一覧の作成）では、別 project の項目が見つからない・読めないときは `WARN:` を 1 件ずつ出して一覧の作成を続けます。同じ project の項目が無いとき、設定に無い project（`external_projects` にも無いもの）を指すときは、これまでどおりエラーで止まります。`register update --from <ID>` は一覧を置換し、`--from -` で削除します。`register build` は `generated/pjr-derived-items.md` を生成し、元の項目から派生先を逆引きできるようにします。decision から todo を起票するときも、この関係を追跡先として使います。

`register add` / `update` の `--depends-on <ID>` は、起票の由来を示す `derived_from` と区別して、先行項目を `depends_on` に記録します。反復指定で一覧を設定・置換し、`--depends-on -` 単独で削除します。書式と別 project の存在確認（統合ブランチと登録簿の専用ブランチを読む）は `--from` と同じです。存在しない ID、自己参照、project 間を含む循環を記帳前と `register build` で拒否し、変更を event に記録します。ただし `register build` では、別 project の項目が見つからない・読めないときは `WARN:` を出してその先行項目を飛ばし、一覧の作成を続けます。設定に無い project を指すときは `register build` でもエラーです。実行はすべての先行項目が `done` / `decided` の場合だけ許可し、`rejected` / `deferred` では進めません。直接の `exec run --register` は未完了の先行 ID と状態を表示して停止し、routine の sweep（`--register-filter`）と夜間 queue は対象を飛ばして理由を出力します。夜間の理由は朝報告にも残し、状態を自動で `waiting` に変えません。スキップは件数上限に数えません。先行完了後の再選択は次回の実行で行います。`generated/pjr-index.md` の `depends_on` 列と、逆引きビュー `generated/pjr-dependent-items.md` で関係を確認できます。

`external_projects` に宣言した別名を `register add --project <別名> --commit` へ渡すと、相手のリポジトリの `node_modules/.bin/specdojo` を起動し、宣言した実 project ID で起票します。相手の登録簿の形式、名簿、`integration_branch`、commit は相手の CLI に任せ、呼び出し元は相手のファイルを直接変更しません。`--from <別名>:PJR-XXXX` は相手へ `<実 project ID>:PJR-XXXX` として渡すため、相手の CLI が存在を検証し、`derived_from` にも実 project ID が残ります。別 project への起票で `--source` を使う場合、相手の SpecDojo は 0.4.5 以上である必要があります。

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

`register add --approach <approach> --target <doc-id>` は、個票 Frontmatter に進め方と対象を書きます。成果物を作成・修正する進め方は成果物カタログにある文書を、`rulebook-maintenance` などの保守の進め方は名前に対応する kata 種別を対象にし、対象は 1 件だけです。`rulebook-authoring` / `recipe-authoring` / `sample-authoring` / `template-authoring` は `--target` に新しい kata ID、繰り返し可能な `--source` に手本を指定し、個票 Frontmatter の `sources` へ保存します。

`--source` は次の順で解釈します。コロンの前が対象 project の `repos[].name` と一致すれば `<repo>:<path>`、一致せず値に `/` または拡張子があればプロジェクトリポジトリのパス、残りは文書索引で解決する doc id です。パスはファイル、ディレクトリ、glob を受け付けます。ディレクトリと glob はファイルへ展開し、重複を除いた合計が 100 件を超えると停止します。この上限は広すぎるパターンによる読み取り範囲と plan の肥大化を防ぐためです。プロダクトリポジトリの手本は plan に `$SPECDOJO_REPO_<NAME>/<path>` として載ります。カタログは必須ではなく、いずれの形も見つからなければ起票時と実行時に理由を示して停止します。

新しい ID の authority、種類別の末尾、既存 ID との重複も起票時と実行時に検証します。既存 ID には対応する `*-maintenance` を使います。手本がカタログ成果物で、該当参照が `undecided` または未記入なら同じ実行で新 ID へ更新します。別 ID または `not-needed` なら上書きせず result へ申し送り、カタログ外とプロダクトリポジトリの手本は変更も参照更新もしません。新しい kata ID に続く 2 個目以降の `--target` を手本とする旧入力は非推奨です（警告を出して受け付けます）。手本は `--source` で指定してください。保存済みの個票の旧形式は警告なしで読み取ります。`approach` を指定しない `--target` は複数回指定でき、従来どおり変更網羅検証の対象宣言として使えます。`register update` でも同じ検証を行います。

kata authoring は register 専用です。Schedule の task は対象成果物を起点にするため、「新しい kata ID + 0 件以上の手本」という target 契約を損なわずに表現できません。strategy の phase に指定した場合は plan 生成時に停止します。

記帳系コマンドの `--commit` は、register の worktree 実行と同じ project の `register lifecycle` 枠を取得してから、記帳、`register build` 相当の検証・派生ビュー再生成、pathspec を限定した commit を行います。commit 対象はコマンドが新たに変更した個票・event・参照文書だけで、開始前からあるほかの変更を含めません。対象個票・event・参照文書に開始前の未 commit 変更がある場合は、既存差分との混在を避けるため記帳前に停止します。既定件名は `docs(register PJR-XXXX): <command> <title>` で、`-m` / `--message` により上書きできます。`git commit -m` と同じく `-m` は繰り返せ、各値を空行で区切った段落にします（1 つ目が件名、2 つ目以降が本文）。commit が hook などで失敗した場合は、原因と記帳済みで未 commit のファイルを標準エラー出力へ書き、終了コード 1 で終わります。commit の hook が整形して stage したファイルは、commit の後に index から HEAD へ戻し、staged のまま残しません。schedule の task の統合も同じ枠を取るため、記帳の commit の途中に始まった統合は、記帳の staged のファイルで失敗せずに commit の終わりを待ちます。`--dry-run --commit` は変更予定だけを表示し、枠の取得と commit は行いません。`--commit` では、項目ごとの書き込みのたびに派生ビューを作り直さず、commit の前の 1 回の再生成にまとめます。この再生成の検証と派生ビューは、個票の読み込みを 1 回で共有します。

状態遷移の `close`・`reject`・`defer`・`reopen`・`start`・`wait`・`review` は、`--id` の繰り返しまたはカンマ区切り（`--id PJR-AAAA,PJR-BBBB`）で複数の項目を受け取ります。ほかのオプションは全項目に同じ値を使い、同じ ID を 2 回指定すると書き込まずに終了コード 1 で止まります。`--commit` では全項目を 1 回の commit（同期を有効にした project では 1 回の push）に入れ、既定の件名は `docs(register): <command> PJR-AAAA, PJR-BBBB`、本文は 1 行ずつ `- <ID>: <title>` です。`-m` の `{id}` はカンマで区切った ID の並びに置き換えます。どれかの項目の検証・書き込み・再生成が失敗した場合は、書き込んだ個票と event を HEAD へ戻し、どの項目も commit せずに終了コード 1 で止まります。`--commit` が無い場合は指定の順に書き、最初の失敗で止まります。`wait` の旧 `--conclusion` は `--reason` の非推奨の別名です。この版では受け付け、標準エラーに `--reason` への置き換え例を出します。`close` などの終端コマンドの `--conclusion` は正規の指定です。

別 project への `register add` は `--commit` が必須です。対象 project の登録簿に未 commit 変更がある場合、または統合ブランチがローカルに存在しない場合は、何も書き込まず終了コード 1 で停止します。元の worktree とブランチは変更しません。`close`、`reject` など別 project の状態遷移は受け付けず、対象 project の worktree での実行を案内します。

別リポジトリへの起票も `--commit` が必須です。起動する CLI は相手の `node_modules/.bin/specdojo` を優先します。これがなく、相手の `package.json` の `name` が `specdojo` の場合は、呼び出し元と同じ Node.js で `node <相手>/dist/specdojo.js` を起動します。SpecDojo 自身の clone では、先に `npm install` と `npm run build` を実行してください。`dist/specdojo.js` がない場合は `npm run build` を案内して停止します。相手のリポジトリ、起動する CLI、0.4.2 以上の版のいずれかを確認できない場合は、相手を変更せず停止します。相手の起票が失敗した場合は相手の標準出力・標準エラー出力と終了コードをそのまま引き継ぎ、push は行いません。外部 project の `close` などの状態遷移は委譲しないため、案内された相手のリポジトリで実行してください。

一覧・派生ビューの「登録日」「完了日」は、保存した日時を config の `run.register_date_timezone`（IANA タイムゾーン名、既定 `UTC`）へ変換して導出する表示値です。

`register history` は `events/pjr-XXXX.yaml` を読み、個票単位の追加（`added`）と変更（`updated`）を発生順に出力します。event 導入前または未移行の期間だけ Git 履歴を読み、削除（`removed`）を含む従来の履歴と統合します。event は発生日時・actor・action・reason・遷移前後状態・変更フィールドを保持するため、複数遷移を1コミットへまとめても粒度を失いません。比較対象は登録項目一覧の列と `block_reason`、`approach`、`targets`、`sources`、`target_path`、`target_rulebook`、`derived_from`、`depends_on` です。

各書き込みコマンドは現在値を個票へ、event を項目別イベントファイルへ反映します。同じ現在値になる操作の再実行では event を追加しません。`register build` は個票とイベントファイルの対応、event の schema、ID 一意性、時刻順、直前イベント参照、状態連鎖、最新 event と現在値の一致を検証します。

登録項目を agent に実行させるには `exec run --register` を使います（`exec` の章を参照）。

`renumber` による ID 重複の復旧手順、登録の判断、type の選び方、状態遷移、個票の作成などの台帳運用は [登録簿運用ガイド](../guides/register-operation-guide.md) を参照します。

### 6.1. 専用ブランチの操作

`sync.enabled: true` の project では、`--commit` は現在の作業ツリーではなく登録簿の専用ブランチへ記帳して push し、schedule の実行イベントは exec-events のブランチへ同期します。0.19.0 で廃止した `register_sync` を設定に残していると、設定の読み込みが移行手順を示すエラーで止まります（[[specdojo:specdojo-config-reference|設定リファレンス]] の「`register_sync` の廃止」）。別 project への起票と `external_projects` 経由の起票も、対象 project の設定に従います。`--commit` のない register 操作と `--dry-run --commit` は同期しません。ブランチ名と範囲は [[specdojo:specdojo-config-reference|設定リファレンス]] の「`sync` のキー」、ロックは [[specdojo:register-operation-guide|登録簿運用ガイド]] の「専用ブランチへの同期」、再 push の上限と失敗時の復旧は同じガイドの「同期の失敗から復旧する」を参照してください。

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

#### 6.1.1. register branch-merge

`register branch-merge` は、`sync` のリモートブランチを register、exec-events、routine の報告ブランチ（`<branches.routine.branch>-reports`）の順に fetch し、現在のブランチへ `--no-ff` で取り込みます。lease のブランチは取り込まないため、lease commit は統合履歴と統合ブランチの push 範囲に入りません。報告ブランチは無ければ飛ばし、公開済みと同じ作業ツリーの写しを片づけてから merge します。未公開の写しと衝突するときは報告の取り込みだけを見送り（`deferred`、終了コード 0）、日次公開後に再実行します。

取り込み済みのブランチ、専用ブランチ上、同期が無効な場合は何もしません。staged の変更・進行中の merge・同期範囲の未 commit 変更、detached HEAD、ブランチの範囲外の変更は終了コード 1 で止め、後の取り込みへ進みません。衝突は中止しますが、報告の衝突（add/add を含む）だけは同期側の版で解き、`Resolved conflicts with the <sync-branch> version ...` に示します。統合済みの旧 `routines/leases/`・`watch/`・`runs/job/` の記録は保持し、履歴を書き換えません。lease、日次公開、導入時の未統合報告の移し方は本書の `routine` を参照してください。

同期が有効な project では、次のコマンドがタスクや個票を読む前に、同じ取り込みを自動で行います。

| コマンド                                                    | 取り込む時点                                                             |
| ----------------------------------------------------------- | ------------------------------------------------------------------------ |
| `exec run --register`（in-place）                           | 実行の開始時                                                             |
| `exec run --register --worktree`（`--resume` を含む）       | 実行の開始時、項目ごとの worktree の作成前（再開の前）、成功した統合の後 |
| `exec run --task`・`exec run --auto`（`--parallel` を含む） | 実行の開始時。`--loop` ではさらに次の回を始めるたび                      |
| `exec resume`・`exec cycle`・`exec plan`                    | 開始時                                                                   |

- 失敗したときは、agent の起動も claim もせずに終了コード 1 で止まり、原因と直し方を示します。リモートへ届かないときも同じです。`--loop` の 2 回目以降で失敗したときは、新しいタスクを始めず、実行中のタスクの終了を待って止まります。
- 取り込みに関係しない未 commit の変更は、そのまま残します。
- `--dry-run` は取り込まず、取り込む予定のブランチだけを示します（`exec plan` を除く）。`exec run --register <ID> --dry-run` は、手元にない項目を登録簿の専用ブランチから探し（fetch だけを行います）、あれば取り込めば見つかることを示します。その項目の agent と plan は表示しません。どちらにもない項目は `Register item not found` で止まります。
- `exec plan` は、同じ作業ツリーで別の実行（`exec run --register --worktree` を除く）が動いている間は取り込まず、今のファイルを読みます。agent が呼び出した exec のコマンドも取り込みません。どちらも、実行中の作業ツリーの HEAD を動かさないためです。
- `exec run` の `--deliverable`・`--plan`・`--job` と、`exec status` や `register list` などの参照のコマンドは取り込みません。最新の記帳が要るときは、先に `register branch-merge` を実行してください。

#### 6.1.2. register branch-guard

`register branch-guard` は、専用ブランチの外で同期するファイル（`project_register_path`、`execution_path/exec/events/`、作成済み報告ブランチの `execution_path/reports/`）を直接変えた変更を検出し、終了コード 1 で一覧を出します。変更は、merge で取り込んだ親が専用ブランチから受け取った内容と一致する場合だけ許します。専用ブランチ自身の commit と、develop を経由して feature に入った取り込みも許します。`--range` では、履歴に routine のブランチの取り込み（routine のブランチ自身の commit を merge の 2 つ目以降の親に持つ merge）を含まない commit、つまり routine のブランチが初めて取り込まれるより前に入った commit の、routine の範囲のファイルを違反にしません。境目は commit の時刻ではなく履歴で決めるため、routine のブランチが最初の記録を受け取った後に手で commit した記録も外れます。取り込みの後の commit の直接の変更は違反です。どれかの専用ブランチ上での `--staged` は何もせず、範囲は `register branch-check` が調べます。同期が未設定の project では検査しません。

#### 6.1.3. register branch-check

`register branch-check` は、専用ブランチへ push する commit について次の 2 つを検査します。

- 範囲: `--base` から `--commit` までの各 commit が、そのブランチの範囲（register のブランチは `project_register_path`、exec-events のブランチは `execution_path/exec/events/`、routine の報告ブランチは `execution_path/reports/`）の外のファイルを含まないことです。ただし、`register branch-refresh` による統合ブランチの取り込みは許します。リモートの統合ブランチ（手元の `refs/remotes/<remote>/<integration_branch>`）にある commit は調べず、2 つ目の親がそこにある merge は、2 つ目の親との差で調べます。merge で範囲の外を書き換えていれば、そのファイルを違反にします。
- 形: register のブランチで、先端の tree の個票とイベントの形（個票とイベントの対応、event の schema、ID 一意性、状態連鎖、個票の ID とファイル名の対応）が `register build` と同じ検証に通ることです。

違反は、commit とファイル、内容、直し方を標準エラー出力へ出し、終了コード 1 で止まります。同期が未設定の project では検査しません。別の project から `external_projects` で起票した commit も、同じブランチへ入るため同じ検査を通ります。pre-push の hook は `tools/check-register-push.mjs`、CI は同じコマンドを `--commit "$GITHUB_SHA" --base "<push 前の sha>" --remote-ref "$GITHUB_REF"` で流します。

#### 6.1.4. register branch-push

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

#### 6.1.5. register branch-refresh

`register branch-refresh` は、リモートの統合ブランチ（`<remote>/<integration_branch>`）を専用ブランチへ `--no-ff` で merge して push します（件名は `chore(register): merge <integration_branch> into <sync-branch>`）。専用ブランチは develop へ一方向に取り込むだけのため、develop で変えた workflow や設定のファイルはこのコマンドで届けます。

専用ブランチのロックの中で、先に `register branch-push` と同じ処理で手元の記帳を公開し、統合ブランチを fetch してリモート追跡の ref（`refs/remotes/<remote>/<integration_branch>`）を更新してから merge します。すでに含んでいれば何もしません。取り込みの後の `register branch-merge` は、手元の develop がリモートの develop を含んでいれば、記帳の差だけを取り込みます。

次の場合は終了コード 1 で止まります。

- 専用ブランチがまだ無い場合と、リモートに統合ブランチが無い場合です。routine の報告ブランチだけは、まだ無ければ飛ばします。
- merge が衝突した場合です。merge を中止し、統合ブランチで同期するファイルを直接変えたことを原因として案内します。
- `register branch-check` と同じ検査に違反がある場合と、push が拒まれた場合です。merge を手元から外します。push の拒否では再実行を促します（取り込みの merge は `pull --rebase` で平らにしません）。

## 7. exec

`exec` は schedule に基づいたタスクの実行、状態追跡、plan/result 生成、worktree 隔離実行を扱います。

| コマンド                | 用途                                                                                                                                                                                                                                                                                              | 例                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `where exec`            | execution 関連パスを表示する                                                                                                                                                                                                                                                                      | `specdojo where exec --project prj-0001`                                                                |
| `exec validate`         | schedule・event・実行記録の配置と lock の Git 除外を検証する（`--records-only` は配置と exec のイベントの schema・ファイル名のみ、`--schedule-only` は schedule・event のみ。併用不可）                                                                                                           | `specdojo exec validate --project prj-0001`                                                             |
| `exec refresh`          | state、Ready、CPM、gantt-chart を再計算する                                                                                                                                                                                                                                                       | `specdojo exec refresh --project prj-0001`                                                              |
| `exec claim`            | タスクを `doing` にする。`execution: human` のタスクと plan のないタスクには result を `runs/<出どころ>/<項目 ID>/fixed/result.md` に作り、claim し直すと同じ result を使い直す。作る result のパスがリポジトリのルートから 160 文字を超えるときは、イベントも記録も書かずに終了コード 1 で止まる | `specdojo exec claim --project prj-0001 --task <task-id> --by agent-1`                                  |
| `exec complete`         | タスクを `done` にする（actor の `doing` が1件なら `--task` 省略可）                                                                                                                                                                                                                              | `specdojo exec complete --project prj-0001 --by agent-1`                                                |
| `exec reopen`           | 誤って完了したタスクを `done` から `todo` に戻す                                                                                                                                                                                                                                                  | `specdojo exec reopen --project prj-0001 --task <task-id> --by indie --msg "completion criteria unmet"` |
| `exec block`            | タスクを `blocked` にする                                                                                                                                                                                                                                                                         | `specdojo exec block --project prj-0001 --task <task-id> --by agent-1 --msg "waiting"`                  |
| `exec unblock`          | `blocked` を `doing` に戻す                                                                                                                                                                                                                                                                       | `specdojo exec unblock --project prj-0001 --task <task-id> --by agent-1 --msg "resume"`                 |
| `exec release`          | `doing` / `blocked` を `todo` に戻す                                                                                                                                                                                                                                                              | `specdojo exec release --project prj-0001 --task <task-id> --by agent-1`                                |
| `exec cancel`           | `todo` を `cancelled` にする                                                                                                                                                                                                                                                                      | `specdojo exec cancel --project prj-0001 --task <task-id> --by agent-1 --msg "scope removed"`           |
| `exec run`              | plan を生成してエージェントを実行する                                                                                                                                                                                                                                                             | `specdojo exec run --project prj-0001 --task <task-id>`                                                 |
| `exec handoff`          | block された保護設定の提案差分を確認し、統合先へ適用して commit する                                                                                                                                                                                                                              | `specdojo exec handoff apply --project prj-0001 --register PJR-0012`                                    |
| `exec resume`           | `doing`、reporter・統合段で停止した task、または due な利用制限延期 task を既存 worktree で再開する                                                                                                                                                                                               | `specdojo exec resume --project prj-0001 --due`                                                         |
| `exec cycle`            | 延期 task 再開・doc-index 再構築・古い track の再生成・状態再計算・`--auto` loop を単一ロック内で順次実行する                                                                                                                                                                                     | `specdojo exec cycle --project prj-0001 --loop`                                                         |
| `exec status`           | 実行状態を表示する                                                                                                                                                                                                                                                                                | `specdojo exec status --project prj-0001 --state blocked`                                               |
| `exec queue`            | grade・`exec run`・統合の後の処理を混ぜた順番を予約し、順に流す（「実行の予約（exec queue）」を参照）                                                                                                                                                                                             | `specdojo exec queue add 20261206-nightly --project prj-0001 --step "exec run --register PJR-XXXX"`     |
| `exec stop`             | 走っている `exec run --auto`・`exec cycle`・予約の列を、走っているタスクや段を終えてから止める。`grade run` は評価中の agent を中断し、終わった評価を取り込んで止める（「走っている run を区切りで止める（exec stop）」を参照）                                                                   | `specdojo exec stop --project prj-0001 --msg "exec-defaults を変える"`                                  |
| `exec watch`            | 見張りの記録に指定した種類のイベントが新しく足されるまで待ち、内容を出して終わる（「見張りのイベントを待つ（exec watch）」を参照）                                                                                                                                                                | `specdojo exec watch --project prj-0001 --event stalled --timeout 2h`                                   |
| `exec plan`             | plan だけを生成する                                                                                                                                                                                                                                                                               | `specdojo exec plan --project prj-0001 --task <task-id>`                                                |
| `exec archive`          | `--delete` で plan を削除する。保存操作（`--delete` なし）は非推奨・無作用                                                                                                                                                                                                                        | `specdojo exec archive --project prj-0001 --task <task-id> --delete`                                    |
| `exec shorten-run-dirs` | 項目 ID を繰り返す旧い run のディレクトリ名を短い形へ移し、記録の中のパスを書き換える（`--dry-run` で件数と最長のパスを示す）                                                                                                                                                                     | `specdojo exec shorten-run-dirs --project prj-0001 --dry-run`                                           |
| `exec move-events`      | `exec/events/` の直下にある昔の名前のイベントを `exec/events/<task_id>/` へ移し、stage する（commit はしない。`--dry-run` で移す元と先を示す）                                                                                                                                                    | `specdojo exec move-events --project prj-0001 --dry-run`                                                |

`exec shorten-run-dirs` と `exec move-events` は、版を上げたときに記録の移行の入口 `migrate-records.js` の段として流します。専用ブランチを有効にした project での手順は [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]] の「既存記録の移行」、イベントの名前の規則は [[specdojo:record-event-versioning-guide|記録のイベントの版と移行ガイド]] を参照してください。

カタログの成果物を対象にする plan（`exec plan --task`・`exec run` の schedule のタスク）は、`local_id` がカタログで見つからない場合、plan を書かずに終了コード 1 で停止します。`repos` で宣言したリポジトリの成果物（カタログのパスが `<repo>:<path>`）は、plan と result の `targets` を `<repo>:<path>` にし、evidence と commit も同じリポジトリで扱います（[[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] の `repos` を参照）。

`exec archive`（`--delete` なし）と `exec run --archive-on-success` は、無作用であることと、指定しなくても実行記録が通常の run ディレクトリに残ることを標準エラー出力で警告します。引数の受け付けと既存の処理結果は維持します。`exec archive --delete` は警告なしで plan だけを削除し、result は残ります。記録の保管期間は変わりません。

`exec claim`・`release`・`block`・`unblock`・`complete`・`reopen`・`cancel` などの記帳コマンドの `--by` は、名簿の人と agent に加え、`register` と同じ予約 actor（`SpecDojo`・`specdojo-orchestrator`・`night-orchestrator`）を受け付けます。`coordinator-orchestrator` は実行の主体にならないため、`exec` の `--by` では拒否します。予約 actor で記帳した event も `exec refresh`・`exec status` はそのまま読みます。名簿にも予約 actor にもない名前は、記帳の前にエラーで止まります。`reopen` と `--take-over` は人の actor に限ります。

他の actor の claim に対する `--force` は人に限ります。ただし `exec release --by specdojo-orchestrator --force` は、claim に記録された runner PID の終了を CLI が確認できる場合にも使えます。現在の project の run lock に生存 PID がある場合は task と PID を示して拒否し、PID・lock の記録不足や読み取り失敗などで判定できない場合も理由を示して拒否します。その場合は人が `--force` で解除できます。旧 claim や runner を伴わない手動 claim には判定情報がないため、この例外を使えません。

解除時は run lock を取得して新規実行・再開との競合を防ぎます。終了した run の lock がまだ新しい場合は、既存の stale 判定を満たすまで拒否します。成功した release event の `meta.release_stopped_claim_run` に確認した PID と lock token、`meta.release_claim_owner` に元の所有者を記録します。`--all-blocked` でも task ごとに同じ条件を確認します。`--reset-worktree` と `--all-blocked` をオーケストレーターが使う場合は、利用者の承認を得る運用を続けます。

次のコマンドは runner・job・orchestrator が部品として呼ぶ内部用のコマンドです。help の一覧には表示しませんが、呼び出しは従来どおり動きます。

| コマンド         | 用途                                                                                            | 例                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `exec scheduler` | 次のタスクを自動選択して claim する（`--dry-run` で選択のみ）                                   | `specdojo exec scheduler --project prj-0001 --by agent-1`                          |
| `exec slots`     | 同じ project の exec run が共有する枠（`--join`・provider・親検証など）の上限と使用数を表示する | `specdojo exec slots --project prj-0001`                                           |
| `exec trial`     | 同一planを複数agentで隔離試行し、比較・評価・採否を管理する                                     | `specdojo exec trial run --project prj-0001 --plan <path> --agent agent-a agent-b` |

`exec validate --all-projects --records-only` は、設定の `projects` を順に検査し、いずれかに違反があれば終了コード 1 を返します。`--commit <rev>` も指定できます。`external_projects` は対象外で、`--project` との併用はできません。

`exec validate` は、一部だけの run 記録を通常は `WARN:` で報告し、欠落だけなら終了コード 0 を返します。`--records-only` は同じ欠落を `ERROR:` と終了コード 1 にします。両モードとも、plan・result がそろい state・evidence のない evidence 導入前の run、state・evidence のみがあり同じ出どころ・項目の別 run に plan・result の対がある移行後の先行試行、plan・result・state がそろい evidence がなく、state のいずれかの段が `blocked` か `failed` で `running` の段がない止まった run（state が読めない・形が違う場合は除外しません）、旧 `exec/plans/`・`results/`・`evidence/` の記録はエラー・警告にしません。`execution/grade/generated/` と空の lock のディレクトリも配置の検査から外します。これら以外の配置違反、Git に無視されない lock、Git 確認失敗は通常時もエラーです。`--schedule-only` は従来どおり schedule・event だけを検査します。`--records-only --commit <rev>` は作業ツリーではなく `<rev>` の tree の記録を検査し、未 commit の run や空のディレクトリを対象にしません（pre-push の検査で使います）。

通常時と `--records-only` は実行記録と exec のイベントのパス長も検査し、リポジトリの根から160文字を超えたパスを `[path-too-long]` と終了コード 1 で報告します。過去の記録の除外条件と Windows の配置の計算は [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]] を参照してください。

`--records-only` は、`execution_path/exec/events/` の各 `*.json` を `docs/specdojo/schemas/v1/exec-event.schema.yaml` で検査し、違反を `[invalid-event]`、`task_id` のディレクトリと `ts` に合わない置き場・ファイル名を `[event-filename]` として終了コード 1 で報告します。`exec/events/` の直下の昔の名前（`ts`・`by`・`task_id`・`type` を含む名前）も通します。`--commit <rev>` では `<rev>` の tree にあるイベントの内容を検査します。形・ファイル名の規則・昔の形の読み替えは [[specdojo:record-event-versioning-guide|記録のイベントの版と移行ガイド]] を参照してください。

今の `sch-*.yaml` に無いタスクの古いイベントは、状態を作るときに読み飛ばし、イベントの件数・タスクの数・タスクの例を数件だけ示す 1 行の警告にまとめます。1 件ずつの一覧は `specdojo exec validate --list-historical-events` で出します。

schedule の `exec resume` は `--task` を省略すると、`doing` と pipeline の状態参照を持つ reporter・統合段の `blocked` task を選び、`--parallel` の上限で再開します。executor 段の `blocked` task は自動選択せず、個別に指定します。`--due` は期限に達した利用制限延期 task のみを選びます。

schedule の `exec resume --task <task-id> --resume-from executor` は、executor が成功した後の段で止まった pipeline などを、既存 worktree・変更・同じ run を引き継いで executor → reporter → 統合の順に再実行します。`--task` は必須で、`--due` とは併用できず、`executor` 以外の値は拒否します。対象の状態、拒否の条件、plan を編集してから再開する手順は [[specdojo:exec-operation-guide|exec運用ガイド]] の「blockedタスクの復帰」を参照してください。

`config scaffold --viewpoints --project <project-id>` は、対象 project の `viewpoints_path` へ `extends: specdojo:pm-review-viewpoints` を持つ空の差分ファイルを生成します。共通正本は [[specdojo:pm-review-viewpoints|共通レビュー観点一覧]] であり、scaffold 時点の全量コピーは作りません。そのため、共通側の更新は次回の review plan 生成時に継承 project へ反映されます。既存ファイルは既定で保持し、`--force` の指定時だけ差分雛形で置き換えます。`--dry-run` は書き込まず、予定のパスだけを表示します。`--project` を省いた場合は `SPECDOJO_PROJECT`、`current_project`、先頭の project の順に選びます。`viewpoints_path` のない project では何も生成せず、同梱の共通観点を使う旨を表示します。

プロジェクト差分の upsert、無効化、独自ロールの宣言規則は [[specdojo:review-guide|レビューガイド]] を参照してください。`exec scaffold` は非推奨の互換入口です。`--provider <name>` 付きは `config scaffold --provider <name>`、省略時は `config scaffold --viewpoints` と同じファイルを生成し、標準エラー出力へ移行先を示す警告を出します。provider を省いた `exec scaffold` は `--dry-run` を無視して書き込むため、確認には `config scaffold --viewpoints --dry-run` を使ってください。

状態イベントの `--msg` は、イベント種別によって必須・省略可が分かれます。

| コマンド                                  | `--msg` | 省略時に記録される固定メッセージ                |
| ----------------------------------------- | ------- | ----------------------------------------------- |
| `claim` / `complete` / `release`          | 省略可  | `claim task` / `complete task` / `release task` |
| `block` / `unblock` / `reopen` / `cancel` | 必須    | -（理由・再開根拠をメッセージ自体が表すため）   |

主要オプション:

| オプション                              | 用途                                                                                                     | 対象                                                                                                |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `--task <task-id>`                      | 対象タスクを指定する                                                                                     | 状態遷移系 / `run` / `plan`                                                                         |
| `--by <actor>`                          | 実行 actor / agent の nickname を指定する（手動ターゲットの agent 選択も兼ねる）                         | 状態遷移系 / `run` / `resume` / `worktree agent`                                                    |
| `--exec-defaults <path>`                | 読む exec-defaults を指定する。旧 `--agent-config` は非推奨（併用時はこちらを優先）                      | `run`                                                                                               |
| `--edit-by <nickname>`                  | `--auto` バッチで edit タスクに使う agent nickname                                                       | `run --auto` / `resume`                                                                             |
| `--review-by <nickname>`                | `--auto` の review タスク、または register の統合後 review に使う agent nickname                         | `run --auto` / `run --register --post-review` / `resume`                                            |
| `--strategy <name>`                     | 選択戦略を切り替える（`critical-first` 既定 / Ready になった順の `fifo`）                                | `scheduler` / `run --auto`                                                                          |
| `--auto` / `--loop`                     | Ready タスクを自動選択する / Ready がなくなるまで繰り返す                                                | `run`                                                                                               |
| `--track <track>`                       | `--auto` の選択を 1 つの track に限定する。存在しない track は claim 前にエラー。省略時は全 track が対象 | `run --auto`（`--parallel` / `--loop` / `--dry-run` と併用可能）                                    |
| `--parallel <n>`                        | 同時に走らせる agent 数の上限を指定する                                                                  | `run --auto` / register の worktree モード                                                          |
| `--unknown-scope <parallel\|serialize>` | 推定できない変更範囲の扱い。既定は `parallel`。重複が分かる項目はどちらでも統合後まで順番待ちにする      | `run --auto` / register の worktree モード                                                          |
| `--worktree`                            | worktree に隔離して実行する                                                                              | `run --task` / `run --register` / `run --job`                                                       |
| `--in-place`                            | register 項目を現在の作業ツリーで実行する（`run.register_execution` を上書き）                           | `run --register`                                                                                    |
| `--track-state`                         | claim / complete の状態イベントを記録する                                                                | `run --task`                                                                                        |
| `--reset-worktree`                      | 解除した task の exec worktree とブランチを、未 commit・未統合の変更ごと破棄する                         | `release`                                                                                           |
| `--all-blocked`                         | project のすべての `blocked` task を `todo` へ戻す（`--task` は無視）                                    | `release`                                                                                           |
| `--take-over`                           | 解除と同時に claim の持ち主になる（人の actor だけ）                                                     | `unblock`                                                                                           |
| `--archive-on-success`                  | 非推奨・無作用。指定しなくても実行記録は通常の run ディレクトリに残る                                    | `run`                                                                                               |
| `--register <PJR-ID>`                   | 登録簿の項目を実行する（空白・カンマ区切りで複数可。場所の既定は `run.register_execution`）              | `run` / `plan`                                                                                      |
| `--register-filter`                     | 登録簿項目を type / priority / status / limit の条件で決定論的に選ぶ                                     | `run`                                                                                               |
| `--register-commit`                     | 成功したIDごとに、その実行で生じた変更を1コミットにまとめる（worktree モードでは常に commit のため無視） | `run --register`                                                                                    |
| `--post-review`                         | worktree 統合後に完了 review を行い、todo / issue を verdict に応じて close または waiting にする        | `run --register --worktree`                                                                         |
| `--on-failure <stop\|continue>`         | 途中失敗時に残りのIDを停止するか継続するか（既定は `stop`）                                              | `run --register`                                                                                    |
| `--branch <repo>=<name>`                | run ごとのプロダクト作業ブランチ名（繰り返し可）を指定する                                               | register の worktree モード                                                                         |
| `--integration-branch <repo>=<branch>`  | run ごとのプロダクトリポジトリの統合先（繰り返し可）を指定する                                           | register の worktree モード                                                                         |
| `--resume`                              | run が止まった段（executor / reporter / 統合）を既存 worktree と checkpoint で再開する                   | register の worktree モード                                                                         |
| `--resume-from executor`                | reporter 段から再開可能な run を、既存成果を保持したまま executor 段から再開する                         | register の worktree モード（`--resume` と併用）、schedule の `resume --task`（`--due` と併用不可） |
| `--resume-note <text>`                  | executor から再開する前に、run の plan の共通規約の参照の前へ再開の指示を足す（繰り返し可）              | `run --register <PJR-ID> --resume --resume-from executor`（ID は1件）                               |
| `--force-restart`                       | 再開可能な run の成果があっても、worktree を破棄して項目全体を再実行する                                 | register の worktree モード                                                                         |
| `--join`                                | 実行中の register worktree 実行の終了を待たずに合流して並行実行する（上限は `run.max_concurrent_runs`）  | register の worktree モード                                                                         |
| `--executor-by <nickname>`              | executor 段の agent。register では `PJR-ID=nickname,...` による項目別指定も可能                          | `run --auto` / `resume` / `run --register` / `run --plan` / `run --deliverable`                     |
| `--reporter-by <nickname>`              | executor/reporter パイプラインの reporter 段に使う agent nickname                                        | `run --auto` / `resume` / `run --register` / `run --plan` / `run --deliverable`                     |
| `--on-rate-limit <action>`              | 指名した agent の上限時の扱い。`stop` / `wait` / `fallback`                                              | `run` / `resume`                                                                                    |
| `--fallback-executor-by <name>`         | rate limit の `fallback` または接続不能時に executor 段を1回だけ引き継ぐ agent                           | `run` / `resume`                                                                                    |
| `--fallback-reporter-by <name>`         | rate limit の `fallback` または接続不能時に reporter 段を1回だけ引き継ぐ agent                           | `run` / `resume`                                                                                    |
| `--due`                                 | 再開時刻を迎えた利用制限延期 task を対象にする                                                           | `resume`                                                                                            |

変更範囲の予約では、本文の `docs/`・`src/`・`./` のような広すぎる語を警告して除外します。範囲が空なら `--unknown-scope` に従います。全体を予約する明示的な `targets` / `target_path` や glob は維持し、予約前に広い範囲であることを警告します。準備失敗時は新たに取得した予約を解放し、再実行前からある未統合予約は保持します。schedule の自動選択では同じ run 内の待ち合わせを保ち、run 終了時に解放します。次の予約判定では、未着手（schedule の `todo`、register の `open`）で exec worktree と予約 lock のない古い予約を回収します。詳しい推定・回収規則は [[specdojo:exec-operation-guide|exec運用ガイド]] の「変更範囲が重なる項目の順番待ち」を参照します。

`--plan` と `--deliverable` も Schedule のパイプライン宣言を持たないため、`--executor-by` / `--reporter-by` の少なくとも一方を指定したときだけ executor/reporter 2段階で実行します。指定しなかった段は `stage_role` による自動選択で決まります。`--plan` では reporter が scaffold 済みの result を記入するため、frontmatter に `task_id` を持つ plan が必要です。`--by` との併用はエラーです。`--by` に `stage_role` を持つ pipeline 用 agent を指定すると、result 未記入の blocked にはせず、`--executor-by` / `--reporter-by` を使うよう案内するエラーで実行前に拒否します。

指名した agent の rate limit は既定では `stop` です。`wait` は provider の reset / retry-after、次に `rate_limit_policy.cooldown_seconds` を使い、`rate_limit_policy.pinned.max_wait_seconds`（既定8時間）以内なら同じ段を同じ agent で再開します。`fallback` は対応する fallback flag または `rate_limit_policy.pinned.fallback_executor_by` / `fallback_reporter_by` の agent へ1回だけ切り替えます。fallback 未指定時と fallback agent も上限になった場合は停止します。CLI が `exec-defaults.yaml` より優先します。待機中は project の実行ロックを保持します。

`connection_error_detection` に一致する接続不能は `--on-rate-limit` の値とは独立して扱い、対応する fallback flag または設定上の fallback agent があれば1回だけ切り替えます。fallback 未指定時は通常の失敗として停止し、同じ agent の再開待ちは行いません。切替元・切替先・時刻・原因は rate limit の切替と同じ pipeline state、evidence、result の経路へ記録します。

agent の指定は repository 共通 roster nickname（`.specdojo/agent-members.yaml`）へ一本化します。手動ターゲット（`--task` / `--register` など）では `--by <nickname>`、`--auto` バッチでは mode 別に `--edit-by` / `--review-by` を使い、バッチ起動は `--auto` に一本化します。解決の優先順位は「単体指定（`--by`）＞ mode 別指定（`--edit-by` / `--review-by`）＞ 自動選択」です。

`--register` は、`--by` を指定しない限り、Schedule タスクの `agent_pipeline`（`sch-strategy-<track>.yaml` の phase 設定）と同じ executor/reporter 2段階で実行します。`stage_role: executor` の agent が成果物を編集・検証し、`stage_role: reporter` の agent が evidence から result を描画します。owner・role からは agent を選びません。agent は個票ごとに次の順で決まります。

1. `--executor-by` / `--reporter-by` で指定した段は、その agent を使います。
2. 個票の `difficulty` に対応する `routing` が `.specdojo/exec-defaults.yaml` にあれば、指定のない段の agent、上限時の扱い、fallback を補います。書式は [[specdojo:exec-config-guide|exec設定ガイド]] の「register の難易度別振り分け」を参照してください。
3. どちらの段も決まらなければ、`stage_role: executor`（`mode: edit` または `mode` 未指定）と `stage_role: reporter` の agent から `priority` 順に自動で選びます。`stage_role` を持たない agent（翻訳専用など）は候補に入りません。

次の場合は実行前にエラーで止まります。

- 1 と 2 を合わせても片方の段しか決まらない場合です。該当する `routing` がない個票での片方だけの指定も含みます。
- 自動選択で、どちらかの段に該当する agent がいない場合です。
- 指定した agent の `stage_role` が段と一致しない場合です。

複数項目では `--executor-by PJR-0001=exec-a,PJR-0002=exec-b` のような項目別指定も使用できます。項目別指定は選択した全項目を含む必要があり、対象外 ID と指定漏れは実行前にエラーになります。`--resume` では、指定のない段は run に記録された agent を引き継ぎます。

`exec scheduler` の claim 保護と選択戦略、`--auto --loop --parallel` の枠管理は [Schedule実行運用ガイド](../guides/schedule-operation-guide.md)、`exec reopen` の実行条件は [exec運用ガイド](../guides/exec-operation-guide.md) を参照します。

代表的な `exec run`:

```bash
# カレントリポジトリで単発実行する
specdojo exec run --project prj-0001 --task <task-id>

# claim/complete まで記録する
specdojo exec run --project prj-0001 --task <task-id> --by agent-1 --track-state

# worktree 隔離で単発実行する
specdojo exec run --project prj-0001 --task <task-id> --worktree

# Ready タスクを自動実行する
specdojo exec run --project prj-0001 --auto --parallel 5

# Ready がなくなるまで連続実行する
specdojo exec run --project prj-0001 --auto --loop --parallel 5

# 指定した track だけを連続実行する
specdojo exec run --project prj-0001 --auto --track data-flow-uc-rewrite --loop --parallel 3

# 登録簿の項目を実行する（開始で in-progress、成功で review、失敗で waiting へ遷移）
specdojo exec run --project prj-0001 --register PJR-0012

# 複数の項目を明示的に in-place で直列実行し、成功IDごとにcommitする
specdojo exec run --project prj-0001 --register PJR-0012 PJR-0013 --in-place --register-commit

# 途中で失敗しても残りの項目を続行する（既定は失敗時に停止）
specdojo exec run --project prj-0001 --register PJR-0012,PJR-0013 --on-failure continue

# 登録簿を flat な条件で絞り込み、ID 昇順に実行する
specdojo exec run --project prj-0001 --register-filter --register-types todo --register-priorities high --register-statuses open --register-limit 3

# 成果物を worktree に隔離して実行し、統合ブランチへ merge back する
specdojo exec run --project prj-0001 --register PJR-0012 --worktree

# app1 の統合先を、この run だけローカルの feature/login にする
specdojo exec run --project prj-0001 --register PJR-0012 --worktree --integration-branch app1=feature/login

# 統合後に読み取り専用 review を行い、完了した todo / issue を自動 close する
specdojo exec run --project prj-0001 --register PJR-0012 --worktree --post-review

# 保護設定で block された提案差分を表示し、確認後に統合先へ commit する
specdojo exec handoff apply --project prj-0001 --register PJR-0012

# worktree 隔離のまま複数項目を並列実行する
specdojo exec run --project prj-0001 --register PJR-0012 PJR-0013 --worktree --parallel 2

# executor/reporter パイプラインの agent を両方の段とも明示して実行する
specdojo exec run --project prj-0001 --register PJR-0012 --executor-by claude-expert-executor --reporter-by claude-reporter --worktree

# 項目ごとに executor を分け、解決結果を確認してから並列実行する
specdojo exec run --project prj-0001 --register PJR-0012 PJR-0013 --executor-by PJR-0012=codex-expert-executor,PJR-0013=claude-expert-executor --reporter-by gemma-reporter --worktree --parallel 2 --dry-run

# 途中で止まった項目を、止まった段（executor、reporter、または統合）から再開する
specdojo exec run --project prj-0001 --register PJR-0012 --worktree --resume

# 親検証の失敗を成果物側で直すため、既存 worktree の executor から再開する
specdojo exec run --project prj-0001 --register PJR-0012 --worktree --resume --resume-from executor

# 再開の指示を plan へ足してから、既存 worktree の executor から再開する
specdojo exec run --project prj-0001 --register PJR-0012 --worktree --resume --resume-from executor --resume-note "個票の完了条件 3 の文書を先に直す"

# Job Definitionから期間ごとのRunを生成して実行する
specdojo exec run --project prj-0001 --job job-weekly-report --input period=2026-W32
```

`--register` は指定した個票の項目を実行します。`--register-filter` は `--register-types` / `--register-priorities` / `--register-statuses` のカンマ区切り条件と、正の整数の `--register-limit` で項目を選びます。条件省略時は open かつ実行可能な type が対象です。いずれも実行対象になる type は `todo` / `issue` / `change-request` / `question` / `risk` で、`epic` / `decision` / `note` / `handoff` は対象外です。実行場所の既定は `.specdojo/exec-defaults.yaml` の `run.register_execution`（`worktree` / `in-place`）で選び、未設定時は互換性のため in-place です。`--worktree` / `--in-place` は設定を上書きし、同時指定はエラーになります。worktree モードは成果物の変更を隔離し、状態遷移（`start` / `review` / `waiting`）を直列化したうえで、成功時に merge back します。merge back の直前に、exec branch の途中の commit（`start` の checkpoint・成果物・`review` など）を 1 件の commit へ畳むため、成功した 1 回の実行で統合先に入る commit は畳んだ 1 件と merge commit の 2 件です。schedule のタスクの worktree 実行（`--auto`・`--track`・`--task`）も同じく畳みます（[[specdojo:exec-worktree-guide|exec worktree ガイド]] の `merge` を参照）。`--post-review` または `run.register_post_review: true` を指定すると、merge back の後に完了判定を行い、todo / issue を自動 close できます。`--parallel <n>` は worktree モードでのみ指定できます。

`--branch <repo>=<name>` は、register の worktree モードでプロダクトの作業ブランチ名を上書きします。たとえば `specdojo exec run --project prj-0001 --register PJR-0012 --worktree --branch app1=feature/login` と指定します。複数のリポジトリにはオプションを繰り返します。宣言にないリポジトリ、同じリポジトリの重複、空の値、不正な Git ブランチ名は拒否します。別項目のブランチと重なると start 前に停止するため、topic を変えるかこの指定で解消します。自動の連番は付けません。SpecDojo の記帳用のブランチには適用しません。`--resume` では記録済みの名前を使うため指定の繰り返しは不要で、別名への変更は拒否します。

`sync.enabled: true` の場合、`exec run --register` の start・review・waiting と post-review の close は register のブランチへ commit・push します。executor の個票編集は検証後・exec の commit 前に転送し、exec の commit には個票・イベントを含めません。専用ブランチの commit は統合の後の取り込みの merge commit 1 件で統合先へ入るため、統合先で作る commit は成功した 1 回の実行で 3 件です。同期の失敗では編集を保持して停止します。設定・復旧は [[specdojo:register-operation-guide|登録簿運用ガイド]] を参照してください。未設定の場合は従来動作です。

作業ブランチ名の既定値は `exec/{project}-{id}` です。`repos[].branch_template` に git-flow の `feature/{topic}`、GitHub flow の `{type}/{topic}` などを設定できます。統合の形は `repos[].integration_strategy` の `merge`（既定）・`ff`・`branch-only` で選びます。`ff` は早送りできるときだけ統合し、分岐していれば停止します。自動の rebase や同期 merge は行いません。

`--integration-branch <repo>=<branch>` は、register の worktree モードで、その run に限ってプロダクトリポジトリ `<repo>` の統合先を上書きします。複数リポジトリにはオプションを繰り返します。`<repo>` は `repos[].name` に宣言済みで、`<branch>` はそのリポジトリに存在する有効なローカルブランチでなければならず、リモートブランチの取得やローカルブランチの作成は行いません。同じ `<repo>` の重複、宣言にないリポジトリ、空の値は register の状態を変える前に拒否します。統合先の優先順位は「run の指定 → `repos[].integration_branch` → そのリポジトリの現在のブランチ」です。指定しない run の挙動は従来と変わりません。

複数項目を `--parallel` で実行する場合、指定は選択された各 item run に同じように適用されます。中断した run を `--resume` するときは、開始時の指定を `pipeline-state.json` から再利用するため、オプションを繰り返す必要はありません。再開時に値を再指定する場合、その値は開始時の指定と一致する必要があり、run の途中で統合先を変更・追加する指定は拒否します。result の複数リポジトリ trace には、実際に使った統合先ブランチと統合後の commit snapshot が記録されます。

`exec handoff apply --register <PJR-ID>` は、worktree 実行が `agent-config-write` で waiting になった項目の最新 result から提案差分を読み、統合先へ適用して commit します。コマンドは差分を必ず表示し、対話では `y` / `yes`、非対話実行では `--yes` による明示確認がなければ何も変更しません。提案差分がない、切り詰められている、申し送りの対象パスと一致しない、保護対象外のパスを含む、統合先へ適用できない、対象パスに既存変更がある場合は commit 前に停止します。複数リポジトリでは `# repo: <name>` で区切られた差分を、宣言済みの各統合先へ限定 commit します。`package.json` を適用した場合は、依存定義を変更したか確認して対応する lock ファイルを再生成・commit し、その後に表示された `exec run --register ... --worktree --resume` を実行します。

`--resume` は register の worktree モードの pipeline 専用で、途中で止まった最新の run を、既存 worktree と未コミット成果を保ったまま止まった段から再開します。再開する段は `pipeline-state.json` の記録で決まります。親検証の失敗を成果物側で直すときは `--resume-from executor` を併用し、reporter 段から再開可能な run を executor 段へ戻します。統合段から executor へ戻す指定、`--resume` を伴わない指定、`executor` 以外の値は拒否します。

`--resume-note <text>` は、`--resume --resume-from executor` で戻すときに、再開の指示を run の plan へ足します。指示の中の山括弧を含む語（`reporter-attempt-<n>` など）は、自動でインラインコードに囲みます。`--resume-from executor` を伴わない指定、`--register` の ID が 1 件でない指定、`--register-filter` との併用、空の文字列は、register の状態を変える前にエラーで止めます。

再開に必要な記録が足りない場合と、再開前の統合先の取り込みが競合した場合は、register の状態と worktree の成果を変えずに終了コード 1 で止まります。再開可能な成果が残っている項目を `--resume` なしで実行した場合も、未統合の成果を守るために止まります。破棄して最初からやり直す場合は `--force-restart` を指定します。段の決まり方、evidence の再利用、統合先の取り込み、状況別の扱いは [[specdojo:exec-operation-guide|exec運用ガイド]] の「register実行の再開」を参照してください。

`.specdojo/exec-defaults.yaml` の `pipeline.post_integration` を設定すると、worktree 実行（register・schedule・job）の統合の commit の後に、親 runner が exec のロックを持ったまま固定の処理を流します。指定できる ID は `build-dist`（`npm run build`）だけで、各要素は `{ id, paths }` です。統合の commit の差分（削除と名前の変更の前後を含む）が `paths` の glob に当たるときだけ実行します。失敗しても統合は戻さず、`dist/.specdojo-build-failed` を置いて次の `exec` を dist-freshness の判定で止めます。成功すると印を消します。結果（`passed` / `failed` / `skipped`）は run の記録の `post-integration.log`（JSON Lines）と標準出力の `[post-integration]` 行に残り、統合段の再開では記録済みの処理を繰り返しません。設定の書き方は [exec設定ガイド](../guides/exec-config-guide.md) を参照します。

`--by` を指定した場合は、単一 agent が成果物編集と result 記入を1回の実行で完結します。

register 実行の対応内容、状態追跡、commit の扱いは [登録簿運用ガイド](../guides/register-operation-guide.md)、実行フロー全体は [exec運用ガイド](../guides/exec-operation-guide.md) を参照します。

### 7.1. agent比較trial

`exec trial`は、同一タスクの既存planを複数agentへ同じ内容で渡し、agent名を含む独立worktreeとbranchで試行します。Schedule eventとregister状態は変更しません。

| サブコマンド | 用途                                                            |
| ------------ | --------------------------------------------------------------- |
| `run`        | 2つ以上のagentで試行し、客観指標を中央の比較記録へ集約する      |
| `status`     | plan/promptハッシュとagent別指標を表示する                      |
| `rate`       | 判断・文章・範囲遵守の人手評価（1〜5）と注記を記録する          |
| `adopt`      | 成功trialを現在branchへmergeし、残りのworktree/branchを破棄する |
| `discard`    | 成果を採用せず全worktree/branchを破棄し、比較記録だけを残す     |

```bash
specdojo exec trial run \
  --project prj-0001 \
  --plan docs/ja/projects/prj-0001/execution/runs/schedule/<task-id>/<run-id>/plan.md \
  --base <commit-before-completed-work> \
  --agent agent-a agent-b \
  --reporter-by reporter-a \
  --parallel 2

# executorとreporterを組で比較する場合
specdojo exec trial run \
  --project prj-0001 \
  --plan docs/ja/projects/prj-0001/execution/runs/schedule/<task-id>/<run-id>/plan.md \
  --base <commit-before-completed-work> \
  --pair executor-a=reporter-a executor-b=reporter-b

specdojo exec trial status --project prj-0001 --comparison <comparison-id>
specdojo exec trial rate --project prj-0001 --comparison <comparison-id> --trial agent-a --judgment-quality 4 --writing-quality 4 --scope-adherence 5
specdojo exec trial adopt --project prj-0001 --comparison <comparison-id> --trial agent-a
```

`run` は plan frontmatter の `task_id` / `mode` / `project_id` を要求します。`--base` は worktree の起点となる commit-ish で、省略時は HEAD です。plan 自体が起点に存在しなくても、指定した現在の plan 内容を全 trial へ共通で渡します。

`--agent` と任意の `--reporter-by` では、reporter なしまたは全 trial 共通の reporter で比較します。`--pair <executor>=<reporter>...` は 2 組以上を指定し、executor と reporter を一組として比較します。`--pair` は `--agent` / `--reporter-by` と併用できません。reporter の失敗分類のうち `evidence_blocked` は、reporter の申告ではなく、executor evidence から runner が機械判定した blocked を表します。

`--base` の互換性確認、比較記録の項目、親検証の扱い、採用前の確認は [[specdojo:exec-operation-guide|exec運用ガイド]] の「同一planによるagent比較」を参照してください。`pipeline.parent_validations` に指定できる ID と検査内容は [[specdojo:exec-config-guide|exec設定ガイド]] の「exec-defaults」にあります。

記録先は`execution_path/exec/trials/<項目 ID>/<comparison-id>/`で、`<comparison-id>`は`<UTC>-<乱数>`の形です。`status`・`rate`・`adopt`・`discard`の`--comparison`には、`<comparison-id>`、`<項目 ID>/<comparison-id>`、旧形式の ID のどれかを渡します。agent選定への反映は自動化せず、人が複数比較を確認して `.specdojo/agent-members.yaml` を更新します。

### 7.2. 統合後の runner 動作確認

`exec smoke` は、統合済み項目の確認を、project 固有の動作確認用個票で一括実行します。

```bash
specdojo exec smoke --project prj-0001 --register PJR-AB12 \
  --targets PJR-CD34 --executor-by claude-executor --reporter-by gemma26-reporter
```

| オプション                 | 内容                                                                |
| -------------------------- | ------------------------------------------------------------------- |
| `--project <id>`           | 対象 project。省略時は register と同じ解決規則                      |
| `--register <id>`          | 確認用個票の ID（必須。project ごとに指定）                         |
| `--targets <ids>`          | 確認対象の項目 ID（必須。カンマ区切り。review / done の個票が必要） |
| `--executor-by <nickname>` | executor（必須。alias 指定可）                                      |
| `--reporter-by <nickname>` | reporter（必須。alias 指定可）                                      |
| `--by <actor>`             | 対象追記・reopen の actor。既定 `specdojo-orchestrator`             |
| `--worktree-base <path>`   | exec run へ渡す worktree の基準ディレクトリ                         |
| `--dry-run`                | 入力を検証して手順を表示。書き込み・commit・agent 起動は行わない    |

確認用個票の本文に、次のような対象一覧を 1 か所用意してください。空の一覧も使えます。`（PJR-XXXX・PJR-YYYY）のうち` という書式も読みます。

```markdown
<!-- specdojo:smoke-targets -->

PJR-XXXX・PJR-YYYY
<!-- /specdojo:smoke-targets -->
```

実行順は対象 ID の追記と commit、確認用個票の reopen と commit、記帳の専用ブランチの取り込み、`exec run --register --worktree`、今回追加された start / review event と最終状態の確認です。対象追記・commit は既存の register lifecycle ロック内で行い、同一 project の smoke は直列化します。既存 ID は重複追記しません。確認用個票は edit タスクで done / open / review のいずれかを要求し、open / review では reopen を省略します。既存の未 commit 変更が個票・event にある場合は、上書きせず停止します。

取り込みの段（`[smoke:merge]`）は、`sync` が有効な project だけで動きます。reopen は専用ブランチへ commit され、`exec run` は現在のブランチの個票を読むため、`register branch-merge` と同じ処理で専用ブランチを現在のブランチへ取り込んでから `exec run` を始めます。無効な project ではこの段を飛ばし、`--dry-run` にも表示しません。取り込めないときは `exec run` を始めずに止まります。

成功時は終了コード 0 と、対象 ID・実体 actor・start / review event ID を表示します。actor は alias の解決先となる executor nickname と両 event で一致する必要があります。レートリミットは `stop` を指定して実行します。失敗時は終了コード 1 と `[smoke:preflight|targets|reopen|merge|run|verify]`、理由を出力し、それ以降の段を実行しません。途中の記帳 commit は残ります。waiting / in-progress になった確認用個票は、run の記録を調べ、通常の `exec run --resume` などで解決してから再実行してください。

close は人が各項目の完了条件を確認して `register close --commit` で行います。runner 本体を変更した場合は、統合後に build し直し、新しいプロセスで smoke を実行してください。

### 7.3. 実行の予約（exec queue）

`exec queue` は、grade・`exec run`（register・schedule）・統合の後の処理を混ぜた順番を予約ファイルに残し、runner が前の段の終わりを待って順に流します。予約は `<execution_path>/queues/<queue-id>.json` に残り、orchestrator のセッションが終わっても消えません。Git の管理下にあるため、記帳の commit と同じく利用者か orchestrator が commit します。

| コマンド                                     | 内容                                                            |
| -------------------------------------------- | --------------------------------------------------------------- |
| `exec queue add <queue-id> --step <spec>...` | 予約を作る。既にある ID は拒否する。ID の付け方は下を参照する   |
| `exec queue run <queue-id>`                  | 予約を順に流す。止まった予約は止まった段から再開する            |
| `exec queue status [queue-id]`               | 予約の一覧、または 1 件の各段の状態・終了コード・理由を表示する |
| `exec queue cancel <queue-id> --msg <text>`  | 予約を取り消す。流れている予約は次の段を始める前に止まる        |

新しい予約の ID は `<YYYYMMDD>-<topic>`（例: `20261206-nightly`）にします。日付を頭に置くと、`queues/` のファイルが作った日の順に並びます。`exec queue add` は形に合わない ID でも予約を作り、日付を頭に付けた ID を標準エラーで案内します。既存の予約の ID はそのまま使えます。

段は `--step <spec>`（失敗したら予約を止める）と `--step-continue <spec>`（失敗しても次の段へ進む）で、指定した順に並べます。`<spec>` は次の許可リストのどれかで、空白だけで区切ります。引用符とバックスラッシュは拒否し、シェルを通さず specdojo の CLI へ argv として渡します。`--project` を書かない段には予約の project を足します。

| `<spec>` の形                      | 実行する内容                                                                                                                                   |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `grade run ...`                    | `specdojo grade run ...`                                                                                                                       |
| `exec run ...`                     | `specdojo exec run ...`。`--register`・`--register-filter`・`--auto`・`--task` のどれかが要る。`--job`・`--plan` は拒否する                    |
| `exec resume --task <task-id> ...` | `specdojo exec resume --task <task-id> ...`。schedule のタスクの再開を列の段に置ける。`--task` が要り、`--due`・`--dry-run` は拒否する         |
| `post-integration build-dist`      | 統合の後の処理の `build-dist`（`npm run build` の固定 argv）を、project の exec のロックを待って取ってから流す。失敗時の印も統合の後と同じ扱い |

```bash
specdojo exec queue add 20261206-nightly --project prj-0001 \
  --step "exec run --register PJR-AAAA PJR-BBBB" \
  --step-continue "grade run --kind rulebook --if-busy wait" \
  --step "post-integration build-dist"
specdojo exec queue run 20261206-nightly --project prj-0001
specdojo exec queue status 20261206-nightly --project prj-0001
```

runner は自分が起動した子プロセスの終了を待ってから次の段を始めます。プロセス名の検索で待つことはしません。各段の状態（`pending`・`running`・`succeeded`・`failed`）・開始と終了の時刻・終了コードは段ごとに予約ファイルへ書きます。予約の状態は `succeeded`・`completed_with_failures`（`--step-continue` の段だけが失敗）・`stopped`（`stopped_step` と `reason` を記録）・`cancelled` のどれかで終わり、`exec queue run` は `succeeded` のときだけ終了コード 0 を返します。同じ予約は `exec/.locks/queue-<queue-id>.lock` で 1 つの runner だけが流します。runner が落ちて `running` のまま残った予約は、`status` に `running (runner not alive)` と出て、`exec queue run` で途中の段からやり直します。終わっていない予約は `exec status` の末尾の `queues:` にも 1 行ずつ出ます。`exec queue status` と `exec status` の出力を `head` などで途中で切っても、EPIPE の例外を出さずに終了コード 0 で終わります。

`exec queue cancel` は流れている段を止めません。走っている段を区切りまで流してから止め、後で同じ予約を続けるときは `exec stop --queue <queue-id>` を使います（「走っている run を区切りで止める（exec stop）」を参照）。

### 7.4. 走っている run を区切りで止める（exec stop）

`exec stop` は、走っている `exec run --auto`（`--loop` を含む）・`exec cycle` に、新しいタスクを claim せず、走っているタスクを統合（reporter と記帳を含む）まで終えてから抜けるよう指示します。設定の変更・feature ブランチの統合・dist の作り直しを、タスクを途中で切らずに区切りで行うために使います。SIGTERM で止めた場合と違い、`exec resume` での手当ては要りません。

| コマンド                                                                         | 内容                                                                                                    |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `exec stop --msg <text>`                                                         | project のすべての auto run に止める指示を出す                                                          |
| `exec stop --track <track> --msg <text>`                                         | `--track <track>` で起動した auto run だけに指示を出す                                                  |
| `exec stop --queue <queue-id> --msg <text>`                                      | 予約の列と、その列の段として走っている auto run・`grade run` に指示を出す                               |
| `exec stop --grade <run-id> --msg <text>`                                        | `--run-id <run-id>` で流している `grade run` に指示を出す（「grade」の `grade run` の中断の説明を参照） |
| `exec stop --cancel [--track <track> \| --queue <queue-id> \| --grade <run-id>]` | 指示を取り消す。まだ抜けていない run は、次のタスクが終わった区切りから claim を再開する                |

- 指示は `exec/.locks/stop-requests/` に置かれ、run は各タスクが終わるたび（と、タスクを準備する前）に読みます。指示を見た run は `[run] stop requested ...` を出し、走っているタスクが終わるのを待ちます。
- 止まった run は、止めた記録を `<execution_path>/exec/stops/<対象>/<UTC>-<乱数>.json`（対象・理由・指示と停止の時刻）に残し、`[run] stopped by exec stop ...` を出して終了コード 76 で終わります。先に失敗したタスクがあっても終了コードは 76 で、タスクの失敗記録は残ります。`exec cycle` は要約に `auto=stopped` を出し、同じく 76 で終わります。記録は run の終わりの記帳の commit に含めます。
- 予約の列への指示は、走っている段が終わった区切りで列を `stopped` にします（`reason` は `stopped by exec stop: <text>`）。終了コード 76 で抜けた段は失敗とせず `pending` に戻すため、`--step-continue` の段でも飛ばされません。同じ `exec queue run <queue-id>` で、止めた段から再開します。project や track への指示で段の auto run が止まった場合も、列は同じくその段で止まります。
- `exec status` の末尾の `stop requests:` と、`exec queue status` の `stop=requested (<text>)` に、開いている指示が出ます。run が指示を見た後は `draining: no new tasks; waiting for <n> running task(s) (<task-id>...)` と、終わりを待っているタスクを示します。
- 走っている auto run（予約の列なら列の runner）がない対象への指示は `Nothing to stop: ...` で、同じ対象への二重の指示は `A stop request ... already exists` で拒否し、どちらも終了コード 1 で終わります。指示のない対象の `--cancel` も `No stop request for ...` で終了コード 1 です。
- `exec-defaults` は run の起動時に 1 度だけ読まれます。設定を変えたら、止まった run の後に新しく起動し直してください。

```bash
specdojo exec stop --project prj-0001 --msg "exec-defaults の providers を変える"
specdojo exec status --project prj-0001
# 抜ける前なら取り消せる
specdojo exec stop --project prj-0001 --cancel
# 予約の列を区切りで止め、作業の後に同じ列を続ける
specdojo exec stop --project prj-0001 --queue nightly --msg "feature を統合する"
specdojo exec queue run nightly --project prj-0001
```

### 7.5. 見張りのイベントを待つ（exec watch）

`exec watch` は、見張り（`orchestrator watch-scan`）の記録 `execution/watch/events/`（昔の `execution/watch/watch-events.jsonl` も）を読み、指定した種類のイベントが新しく足されるまで待ちます。当たった行を出して終了コード 0 で終わります。記録を読むだけで、記録・状態・worktree を変えません。待ち始めた後に足された行だけを見るため、前に起きたイベントも拾う場合は `--since` を付けます。イベントは見張りが動いた回に足されるため、待つ時間の細かさは見張りの間隔で決まります。見張りの記録は [[specdojo:exec-watch-guide|実行の見張りガイド]] の「止まった実行を見張る」、オーケストレーターの使い方は同じガイドの「立ち上げたままのオーケストレーターと共存する」に従います。

| オプション                | 内容                                                                                                                                                                                                                |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--event <kinds>`         | 待つイベントの種類（`,` 区切り）。`stalled`（止まった）・`cleared`（止まりが解けた）・`remedy`・`remedy_stopped`（手当てを打った・回数の上限で止めた）・`paused`・`resumed`（見張りの停止と再開）。既定は `stalled` |
| `--state <states>`        | 状態で絞る。`stalled` は止まった状態（`blocked`・`deferred`・`waiting`・`review`・`stopped` など）、`cleared` は解けた後の状態（`done` など）                                                                       |
| `--category <categories>` | `stalled`・`remedy`・`remedy_stopped` の理由の種類で絞る（例: `needs_decision`）                                                                                                                                    |
| `--target <ids>`          | タスク・register 項目・列の ID で絞る                                                                                                                                                                               |
| `--since <time>`          | この時刻（ISO 8601）以降に足された行も対象にする                                                                                                                                                                    |
| `--timeout <duration>`    | 待つ上限。`<正の整数><s\|m\|h\|d>`。上限まで当たらなければ終了コード 124 で終わる                                                                                                                                   |
| `--interval <duration>`   | 記録を読む間隔。既定は `5s`                                                                                                                                                                                         |
| `--json`                  | 当たった行を記録の JSON のまま出す                                                                                                                                                                                  |

当たった行は標準出力、待ち始めと上限の知らせは標準エラー出力に出します。引数の誤りなどの異常は終了コード 1 です。

```bash
# 止まったものか、終わったものが出るまで待つ（後ろで流して終わりの通知で起きる）
specdojo exec watch --project prj-0001 --event stalled,cleared --timeout 8h
# 手で流した register 項目が waiting になるか、done で解けるまで前で待つ
specdojo exec watch --project prj-0001 --event stalled,cleared --state waiting,done --target PJR-XXXX --timeout 2h
```

## 8. grade

`grade` は kata（rulebook / recipe / sample / template）または成果物を、review と同じ共通 viewpoint・category rubric で継続評価します。agent に直接ファイル探索やスコア計算をさせず、plan 生成と反映を分離します。

評価できるのは Markdown と YAML（`.yaml`・`.yml`）の文書です。YAML は、ルートか `x-spec-meta` に `id`・`type`・`status`・`rulebook` を持つものを評価し、持たないものは警告して飛ばします。JSON などほかの形式を `--path` で指定するとエラーにします。guide・philosophy・standard・reference は `--target deliverable` で評価します。成果物カタログに載せれば自動探索で選ばれ、`--doc-type` で種類ごとにまとめて選べます（「対象の選択」を参照）。

評価結果の正本は YAML サイドカーに保存します。本リポジトリの文書は `<execution_path>/grade/results/<文書 ID>.yaml`、`project.repos` に宣言したリポジトリの文書は `<execution_path>/grade/results/<repo 名>/<文書 ID>.yaml` です。ファイル名では ID の `:` を `.` に置き換え、`<repo 名>` には `repos[].name`（`--source <repo>:<path>` と同じ名前）を使います。同じ ID の文書が別のリポジトリにあっても、保存先と前回結果の読み込みを分離します。`grade plan`、`apply`、`run` の再開、結果表示・検証・翻訳、dashboard はこの配置を使います。カタログの成果物が `<repo>:<path>` の場合も、探索した文書をそのリポジトリで読み、結果は同じリポジトリ別の保存先に記録します。`--path` も `<repo>:<path>` を受け付けます。本リポジトリの既存結果は従来の場所で読み取れます。旧配置の直下に保存されたプロダクトリポジトリの結果は自動では流用せず、再評価してリポジトリ別の結果を作成します。

`grade run` は npm package から利用でき、`list` と同じ対象選択、文書ごとの plan 生成、agent 実行、marker の機械変換と `apply` を単段で実行します。成果物を `--target deliverable` で評価するには、対象 project に `catalog_path` を設定する必要があります。`viewpoints_path` 未設定時は同梱の `specdojo:pm-review-viewpoints` を使います。

| コマンド     | 用途                                                  |
| ------------ | ----------------------------------------------------- |
| `grade list` | 選択した文書のパスを1行1件で出力し、plan は保存しない |
| `grade run`  | 文書ごとに評価と反映を実行し、同じ run を再開する     |

`grade list`・`grade run` などの対象選択は、`--path`・`--kata` を指定せずにカタログ（`--target deliverable`）または `docs/ja/specdojo/` の型（`--target kata`）から探した対象が 0 件の場合、終了コード 1 で停止します。カタログのパスが解決しない、宣言したリポジトリが手元に無いなどの設定の誤りを、評価する文書が無い成功と区別するためです。`--changed-only` などの絞り込みで 0 件になる場合は従来どおり成功です。カタログから探すときは、SpecDojo のメタ情報（frontmatter の `specdojo:`）を持たない文書（カタログに載せた `.github/instructions/*.md` など）を `grade: skipped <path>: ...` と標準エラーに出して飛ばし、残りを選びます。`--path` で明示した場合は従来どおりエラーで止まります。

`--parallel <n>` は同時に評価する文書数の上限です。`--by <nickname>` を繰り返すと、指定順に worker へ評価役を割り当て、空いた worker が次の未完了文書を受け取ります。同じ nickname の繰り返しで枠数を指定できます。`--parallel` を省くと `--by` の指定数（指定がなければ 1）を使います。`--parallel` が指定数より大きい場合は評価役の並びを繰り返して割り当て、小さい場合は開始前にエラーにします。評価役未指定時は自動選択した評価役を各 worker に割り当てます。たとえば次は claude 3・codex 1・agy 1 の 5 枠です（nickname は実際の名簿に合わせます）。

```bash
specdojo grade run --target kata --run-id mixed-graders --parallel 5 \
  --by claude-grader --by claude-grader --by claude-grader \
  --by codex-grader --by agy-grader
```

並べるのは agent の評価です。結果・完了条件・再試行状態の反映と commit は直列に行い、project の `grade/generated/run.lock` は run 全体を保護します。別の run は引き続き busy になり、`--if-busy wait` で待てます。`.specdojo/exec-defaults.yaml` の `providers.<provider>.max_concurrency` は nickname をまたいで適用し、上限を超える worker は空き枠を待ちます。fallback の評価役にも同じ上限を適用します。たとえば agy の上限が 1 のとき、agy を 2 枠指定しても同時には 1 件だけ評価します。上限の設定を変更する必要はありません。

`grade run` は、完了した文書と失敗した文書が混在すると終了コード 2、完了した文書がなく失敗した場合は 1 で終わります。agent が rate limit を返した場合は、新しい文書の評価を止め、評価中の他の文書の結果を取り込んでから終了コード 75 で止まり、同じ `--run-id` の再実行で再開します。`--fallback-by <nickname>` を指定すると、`--by`（未指定時は自動選択）の評価者が rate limit になった時点で、同じ run ID のまま、その worker の当該文書と以後の文書を代わりの評価者で続けます。他の worker の評価役は変わりません。代わりの評価者は有効な executor の member で、指定したすべての元の評価者と異なる必要があり、違反や不明な nickname はエラーです。代わりの評価者も rate limit になった場合は、新しい評価を止め、評価中の他の文書の結果を取り込んで終了コード 75 で止めます。`--kata` を指定した run は従来どおり他の文書の評価を続け、最後に 75 を返します。どの評価者が評価したかは、grade の結果の `graded_by` と run 記録（`run.json`）の文書ごとの `actor` に残ります。`exec-defaults.yaml` からの既定は引かず、明示指定のみです。`--target kata --reference-per-kind` は、各文書を同じ種別の `prj-overview-<種別>` 文書と比較します（`--reference` とは併用できません）。定期の job（`job-grade-kata`・`job-grade-deliverable`）はこの経路で評価します。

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

```bash
specdojo grade run --target kata --kind rulebook --run-id quality-check --dry-run
specdojo grade run --target kata --path <document.md> --run-id quality-check --by <executor-nickname>
# rate limit のときに代わりの評価者へ切り替える
specdojo grade run --target kata --path <document.md> --run-id quality-check --by <executor-nickname> --fallback-by <fallback-nickname>
# 型の名前の一覧を指定し、rulebook と sample の組をまとめて順に評価する
specdojo grade run --target kata --kata pjr --kata sld --run-id kata-batch
# 同じコマンドを再実行すると完了済み文書を飛ばし、未完了文書から再開する
specdojo grade run --target deliverable --project prj-0001 --changed-only --run-id deliverable-check
specdojo grade plan --target kata --changed-only --project prj-0001
# 評価対象・参考資料・比較リファレンスを plan へ埋め込む
specdojo grade plan --target kata --changed-only --embed-documents --project prj-0001
specdojo grade list --target kata --changed-only --project prj-0001
specdojo grade plan --target kata --verdict pass --min-score 96 --max-findings 1 --project prj-0001
specdojo grade plan --target kata --ungraded --project prj-0001
specdojo grade list --target deliverable --changed-only --project prj-0001
specdojo grade plan --target deliverable --changed-only --project prj-0001
# guide などのうち本文が変わったものと未評価のものを、最大 10 件評価する
specdojo grade run --target deliverable --project prj-0001 --run-id framework-docs \
  --doc-type guide,standard,reference,philosophy --changed-only --limit 10
# 書き方の標準が変わった guide などを数える
specdojo grade list --target deliverable --standard-changed --project prj-0001 | wc -l
# 現在の rubric 以外で付けた結果が残る文書を数える
specdojo grade list --target kata --rubric-outdated --project prj-0001 | wc -l
# executor の最終応答の marker を GradeSubmission へ機械変換して反映する
specdojo grade apply --target kata --path <document.md> \
  --analysis-from <executor-output.txt> --by <executor-nickname>
specdojo grade validate --target kata --project prj-0001
```

### 8.1. 評価の実行と再開（grade run）

`grade run` の `--run-id` は必須です。選択文書と完了状況を `execution_path/grade/generated/runs/<run-id>/run.json` へ保存し、同じ引数での再実行では完了済み文書を再適用しません。選択は初回に固定するため、`--changed-only` で実行中に文書が選択から外れても再開できます。対象内容、観点、完了条件、突き合わせ先、引数が変わった場合や保存済み結果が置き換わった場合は、新しい run ID を使います。再開時は `--by` を変えずに `--parallel` だけを変更できます（評価役の指定数以上に限ります）。`--work-dir` で保存先を変更できます。`--limit` は初回の選択件数を制限します。

`--isolate-pipeline-state` は、文書別の再試行状態を共有の `<execution_path>/grade/pipeline/` から run 保存先の `pipeline/` へ分離します。`--work-dir` を併用すればその配下になります。再開判定では共有 state を使わず、連続失敗回数と再試行上限も run 内だけで管理し、共有 state の更新・削除は行いません。同じ引数と run ID なら失敗段から再開し、成功後は自分の state だけを削除します。Schedule の review 前の grade はこのオプションを常に指定し、他 run の checkpoint を失敗状態の更新で変更しません。分離した状態は `grade state --exhausted` や `grade list --incomplete` の共有状態一覧には含めません。正本の評価結果と完了条件詳細の保存先、および project 単位の grade 排他制御は変わりません。

`--by` を省略すると、名簿の有効な review executor を既存の priority 規則で選びます。該当しなければ旧形式の review agent を選びます。別名で指定してもサイドカーの `graded_by` と run 記録には実体名を残します。`--exec-defaults` で起動設定を引き継げます。旧 `--stage-1-executor` は `--by` の非推奨の別名です。この版では受け付け、標準エラーに `--by` への置き換え例を出します。両方を指定するとエラーで止まります。`--dry-run` は選択と actor を表示し、agent の起動とファイル更新を行いません。同一 project の grade 実行は排他制御します。

`--if-busy fail|wait` は同一 project の grade が実行中の場合の動作を指定します。省略時と `fail` は即時エラー、`wait` は既存 run の lock 解放を待って実行します。待機方針は同じ run ID の再開条件に含めません。Schedule の review 前の grade は `wait` を指定します。

`--commit` は、文書ごとに今回書いた結果と criteria、および完了時に削除したその文書の追跡済み pipeline JSON を同じ commit に含めます。追跡されていない JSON の削除は commit 対象になりません。評価 agent の実行後に登録簿の記帳・run の統合と同じ project の lifecycle 枠を取り、取得待ちの間に評価対象が変わっていないことを確認してから反映・commit・hook の完了まで保持します。別の文書の pipeline JSON や、ほかの stage 済み変更は commit に含めません。省略時は従来どおり作業ツリーへの反映だけです。同じ run ID の再開時にも追加でき、未 commit の結果と削除を評価し直さず記録します。hook などで commit が失敗した場合は、書いた結果と criteria を作業ツリーに残し、今回の stage を外して、同じ run ID で再開できます。生成された plan・応答や、残っている再試行 state はこの commit に含めません。`--dry-run` との併用では commit も行いません。

件名は `chore(grade): record <run-id>` です。Conventional Commits の `chore` type を使うため、利用先で commitlint の標準設定（`@commitlint/config-conventional`）を使っている場合も、独自の `grade` type を追加する必要はありません。

```bash
specdojo grade run --target deliverable --project prj-0001 --path <document.md> --run-id quality-check --commit
```

### 8.2. 実行場所と中断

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

ネイティブ経路は `--stages 1` と機械 reporter を扱います。`--reference` と `--embed-documents` は plan に反映し、`--kind` は kata の `rulebook` / `recipe` / `sample` / `template` / `all`（既定）を選びます。失敗した文書と理由は run 記録に残し、終了コード 1 を返します。agent の出力が読み取れなかった（`$analysis` の marker の誤りなど、出力の形の崩れ）ときは、その文書だけを同じ評価者でその場で 1 回やり直します。回数は 1 回に固定で、設定はありません。やり直したことと最初の崩れの 1 行は、ログ（`grade run: retry <path> (1/1) after unreadable output from <actor>: <reason>`）と run 記録の文書ごとの `retries` に残り、最初の出力は段のディレクトリの `executor-output.attempt-1.txt` に残ります。やり直しても読み取れなければ、1 回の失敗として数えます。読み取れた出力の観点の誤り（`unknown or non-applicable viewpoint` など）、agent の失敗・時間切れ・rate limit はやり直しません。`--worktree`・`--in-place` のどちらでも同じで、`--parallel` ではその worker だけがやり直し、ほかの文書の評価は続きます。`--max-stage-failures`（既定 3）に達するまでは未完了段を再開できます。`grade run` は翻訳の段を持ちません。finding は日本語の正本で書かれるため通常は翻訳が要らず、旧結果の英語の正本が再掲された場合だけ、必要に応じて `translation-plan` / `localize` で表示用の `message_ja` を作ります。開発用シェルの実験的な 3 段構成は CLI の対象外です。

### 8.3. 対象の選択

宣言済み `project.repos` 配下の文書は、プロジェクトリポジトリから `../product/docs/document.md` のように指定できます。宣言外のリポジトリや symlink による範囲外への参照は拒否します。

`--kata <name>` は `--target kata` 専用で、繰り返し指定できます。指定するのは型の名前（rulebook の接頭辞。`pjr`・`sld` など）で、完全に一致するものだけを選びます。途中までの文字列による前方一致はしません。指定した型ごとに、対応する rulebook と sample の組を 1 回の実行で順に評価します。`--kind` を一緒に指定すると、その種類（`rulebook` / `recipe` / `sample` / `template`）だけを評価し、`all` は 4 種類すべてを評価します。recipe と template は rulebook の frontmatter 宣言（なければ `<名前>-recipe` などのファイル名）で解決し、型に無い種類（`not-needed` など）は評価せず、標準エラーにその旨を出します。存在しない型の名前は実行前にまとめてエラーにします。1 つの型の失敗や rate limit で残りの型をスキップせず、終了時に型ごとの結果（完了・失敗・未実行）を一覧表示します。完了と失敗が混在すると終了コード 2、rate limit に当たった場合は終了コード 75 を返します。`--path` とは併用できません。

`--target` は `kata` または `deliverable` です。`--path` は繰り返し指定でき、明示した文書だけを対象にします。ただし、パス要素に `generated` を含む生成文書と `trash` を含む退避済み文書は自動探索から除外し、`--path` で明示した場合も入力エラーとして拒否します。`--changed-only` は grade result サイドカーの `content_hash` と現在の成果物ファイル全体の SHA-256 を比較します。`grade apply` はサイドカーだけを更新するため、評価結果の書き込み自体で成果物が変更扱いになることはありません。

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
- 評価に使うルーブリックや観点定義そのものの変更。rulebook の変更は `--rulebook-changed`、ルーブリックの版の変更は `--rubric-outdated` が扱います。
- 書き方の標準（`<type>-authoring-standard.md`）の変更。guide などは `rulebook` を宣言しないため、`--rulebook-changed` も選びません。`--standard-changed` が扱います。
- 生成物（`generated`）の変更。生成物は生成元の変更として検出します。

`source_hashes` を持たないサイドカー（突き合わせ先の記録を導入する前の評価）は、突き合わせ先を宣言した観点が適用される場合に変更扱いとなり、次回の `--changed-only` で一度だけ選ばれます。

`--dependency-changed` は成果物だけを対象に、`depends_on` 先の現在の内容が `source_hashes` の `dependency:<local_id>` と異なる文書を選びます。依存先の評価日時は判定に使わないため、依存先を再評価しただけでは選びません。`grade apply` は突き合わせ先の宣言に関係なく、成果物の依存先の hash を記録します。

`--doc-type <type>` は成果物だけを対象に、`specdojo.type` が指定した種類の文書だけを選びます。繰り返しかカンマ区切りで複数を指定でき、`status: deprecated` の文書は選びません。ほかの選択条件と AND で組み合わせ、たとえば `--doc-type guide,standard,reference,philosophy --changed-only` は、これらの種類のうち本文が変わった文書と評価の記録のない文書を、1 件ずつ `--path` で並べずに選びます。

`--standard-changed` は成果物だけを対象に、guide・philosophy・standard・reference のうち、評価の後に書き方の標準（利用リポジトリ、なければ宣言した本体のリポジトリの `docs/ja/specdojo/standards/<type>-authoring-standard.md`）の内容が変わった文書を選びます。`grade apply` はこれらの種類の文書で、評価の時点の標準の SHA-256 をサイドカーの `source_hashes` の `authoring-standard` に記録します。記録のない結果（記録を始める前の評価）は鮮度を確かめられないため、初回は変更として選びます。評価の記録のない文書、非推奨の文書、標準そのもの（自身の変更は `--changed-only` が扱います）は選びません。`--changed-only` の判定には使いません。

`--rubric-outdated` は、grade result サイドカーの `rubric` が、解決済みの観点定義にある `grade_rubric.id`（既定は `grade-rubric-v3`）と異なる文書を選びます。`rubric` が空の結果は、どの版で付けたか確かめられないため旧版として選びます。サイドカーがない文書は選ばず、`--ungraded` が扱います。そのため `--ungraded` との併用は入力エラーです。版の異なる結果は category と観点の構成が違い、score を比べられません。ルーブリックを改めたときは、この条件で旧版の結果を列挙して評価し直します。`grade list --rubric-outdated` の出力行数が、旧版の結果が残る文書の件数です。観点定義に `grade_rubric.id` がない場合は入力エラーとして終了します。

保存済みの判定結果では、`--verdict <pass|needs-work|fail>` で最新 verdict、`--min-score <score>` で総合 score が指定値以上、`--max-findings <count>` で全 severity の finding 合計が指定件数以下の文書に絞れます。score は 0 から 100 の整数で指定します。`--ungraded` は grade result サイドカーが存在しない文書だけ、`--incomplete` は同じ本文に対する設定済み段数の評価が未完了で連続失敗上限に達していない文書だけを選びます。`--unreviewed` は schedule タスクが割り当てられていない文書のうち、未評価または grade result サイドカーの `content_hash` が現在の内容と一致しない文書だけを選びます。複数の選択条件は AND で適用され、`--path` や `--changed-only` とも併用できます。保存済み grade を前提とする `--verdict`、`--min-score`、`--max-findings` のいずれかと `--ungraded` の併用は入力エラーです。`grade list` はこの選択規則を plan の生成や文書更新なしで利用するための機械可読な入口で、標準出力にはリポジトリ相対パスだけを辞書順で出力します。定期再評価の呼び出し側は変更済み、未評価、段未完了、旧 rubric を別々に列挙して和集合を取ります。

段の到達状況は `<execution_path>/grade/pipeline/` の文書別 JSON に保存します。`stage_completed`、`stage_failed`、`stage_total`、`consecutive_failures`、`max_failures` から再開段と上限到達を判定し、`content_hash` が現在本文と異なる古い state は再開に使いません。`grade state --target <target> --project <id> --path <document>` は現在本文に有効な state を JSON で返し、`--exhausted` は上限到達文書のパスを返します。state の更新は文書単位の実行 script が担い、pipeline 完了時にファイルを削除します。

### 8.4. 評価の plan と反映

`grade plan` は対象ごとに executor plan と reporter plan の2ファイルを生成し、既定では `<execution_path>/grade/generated/plans/<target>/` へ保存します。`generated/` 配下は再生成可能な派生生成物の置き場で、git 管理と文書索引の対象外です。`--out <directory>` で保存先を変更できます。ファイル名は対象パスから決定され、同じ対象の再生成は同じファイルを上書きするため履歴を増やしません。executor plan は評価対象を1件だけリポジトリ相対パスで示し、Kata の `rulebook` / `recipe` / `sample` / `template` 参照と逆参照から解決した対応文書も参考資料のパスとして列挙します。評価対象の `specdojo.type` が `guide` / `philosophy` / `standard` / `reference` の場合は、利用リポジトリの `docs/ja/specdojo/standards/<type>-authoring-standard.md` を参考資料に加え、章構成・記述・Frontmatter・禁止事項の物差しとして使うよう executor に指示します。標準そのものを評価する場合は自身を加えません。利用リポジトリに標準がない場合は加えません。`--random-reference` を指定した場合は、同じ種別で `status: ready` の別文書から良い実例を1件無作為に選び、記載水準を比較するリファレンスとして記録します。Kata は同じ rulebook / recipe / sample / template 種別、成果物は同じ `specdojo.type` を候補範囲とします。実例は評価対象ではなく、`ready` も品質保証ではありません。再生成のたびに候補集合から選び直すため、同じ対象の plan でも実例だけが変わることがあります。`--random-reference` も `--reference` も指定しなければリファレンスは付けません。reporter plan は対象の固定 facts と GradeSubmission テンプレートだけを持ち、評価資料は持ちません。既定の pipeline は reporter plan を使わず、LLM reporter を明示指定して書き写しの精度を比較する場合にだけ使います。

既定では対象・参考資料・実例の本文を plan に埋め込みません。`--embed-documents` を指定した場合だけ、executor plan の「埋め込み資料」へ plan 生成時点の内容を格納します。Markdown の Frontmatter は行番号の対象外として本文と分離し、本文には Frontmatter を除く1始まりの行番号を付けます。この番号は finding の `line` と同じ基準で、通常は H1 が1行目です。埋め込み部分の上限は100,000文字です。評価対象・参考資料・実例を行番号付きで描画した合計が上限を超える場合は、CLI が警告し、当該 plan だけをパス参照へフォールバックします。上限内では、executor にファイル読み取りツールと検索ツールを使わず、埋め込み資料だけで判定するよう指示します。埋め込みは plan のサイズ増加と対象更新時の陳腐化を伴うため、既定値はパス参照のままです。

成果物の plan は、成果物カタログの `done_criteria` を `DC-001` から順に列挙し、条件文、担当 Role code、viewpoint を executor へ渡します。executor は各条件を `satisfied` / `unsatisfied` として score とは独立に申告し、`grade apply` はその判定と不足理由を `[DONE_CRITERIA]` ブロックからそのまま GradeSubmission の `done_criteria` へ変換します。`grade apply --target deliverable` は過不足を検証し、grade result サイドカーの要約と `<execution_path>/grade/criteria/` の詳細 YAML を同時に更新します。詳細は成果物ごとに1ファイルで、再評価では同じファイルを上書きします。

再評価時は、grade result サイドカーの `findings[]` から `rule`、`severity`、`line`、`anchor`、`message` を前回の指摘として plan へ含めます。`line` と `anchor` は、記録した文を今の本文から探し直した位置です。見つからない指摘は `line` を示さず、`location: changed-after-previous-grade` と前回の時点の文（`previous_anchor`）を示します。`message` には表示用の `message_ja` があればそれを、なければ正本の `message` を示します。英語を正本にした旧記録は、日本語訳があれば日本語で示されます。agent は各指摘が現在も未解消かを確認し、未解消なら示された `message` を一字一句変えず（英語で示された場合も訳さず）、前回と同等以上の severity で今回の finding に含めます。`grade apply` は前回の正本 `message` と `message_ja` のどちらかに一致する finding を未解消と扱い、提出された severity が前回より軽ければ前回値へ戻し、対応する viewpoint level を severity 上限まで補正します。日本語で再掲された指摘はその日本語が新しい正本になり、英語の正本は再評価のたびに日本語へ移ります。前回の問題が解消され、別の軽微な問題だけが残る場合は、新しい finding の `message` に引き下げの根拠を含めます。前回の観点割り当てに判定を引きずられないよう各 viewpoint を現在の根拠から独立に評価し、前回指摘にない問題も検出します。前回の level、score、verdict や解消履歴は plan に引き継ぎません。`--target kata` では、旧い機械的な検査が `_ASSUMPTION_` まで major にした指摘（message が「未解決の `_TODO_` / `_ASSUMPTION_` が残っています。」）を前回の指摘として示しません。`vp-qe-config-validity` の機械的な検査が付けた指摘は、どの対象でも示しません。現在も残る目印は、`grade apply` の検査が改めて指摘します。適用結果は最新サイドカーへ上書きされ、成果物本文は変更しません。

パス参照の executor は判定前に、plan が示す評価対象、すべての参考資料、選定された良い実例をファイル読み取りツールで全文読み、実行ログに各パスの読み取り操作を残します。埋め込みを使う executor は、plan に埋め込まれた同じ範囲だけを読みます。参考資料は成果物間整合、良い実例は章ごとの具体性・根拠の密度・過不足を比較する材料であり、どちらも評価対象にはしません。実例の表現や欠点を機械的に転用せず、rubric と viewpoint を最終的な判定基準にします。必要な資料を読み取れない場合は、内容を推測せず異常終了します。grade plan の Frontmatter と「このタスクで行うこと / 対象項目 / 進め方 / 完了手順 / 異常終了の条件」の章構成は exec plan に準拠します。`vp-qe-config-validity` の機械的な検査は、`--target deliverable` では本文の `_TODO_` / `_ASSUMPTION_` を major にしますが、`--target kata` では `_TODO_` だけを major にします。sample の標準が未確定の事項を `_ASSUMPTION_` / `_UNDECIDED_` で明示するよう求めるためです。どちらの対象でも、インラインコードとコードブロックの中の目印は記法の説明とみなし、数えません。

executor plan は JSON 契約を持ちません。各 viewpoint を `[VIEWPOINT <id>]` と `[END VIEWPOINT]` で囲み、`LEVEL: <0-4>` と、必要な `FINDING <severity> line=<line>: <message>` を申告します。判定根拠と新しい finding の `message` は日本語で記述し、固有名詞・識別子・引用は原文を保ってよいとします。marker 間の根拠と検討過程は自由記述です。この軽量な申告形式により、JSON を安定して生成できない agent でも分析を完了できます。

finding の `line` は、指摘の対象そのものの行です（対象の直前の行ではありません）。Markdown では Frontmatter とその直後の空行を除く本文の 1 始まり、YAML では元のファイルの 1 始まりで数えます。対象の行がない欠落の指摘は足すべき章の見出し（YAML では親のキー）の行、文書全体の指摘は H1（YAML では文書の `id`）の行を示します。

`FINDING` の次の行には、対象の行から写した短い引用を `QUOTE: <引用>` で申告します。引用は任意で、ない応答も受理します。`grade apply` は引用を本文と照合し、次のとおり記録の `line` と `anchor`（その行の文）を決めます。

| 引用の照合の結果           | 記録する位置                                                                  |
| -------------------------- | ----------------------------------------------------------------------------- |
| 1 行だけにある             | その行。申告の `line` とずれていれば直す                                      |
| 複数の行にある             | 申告の `line` に最も近い行                                                    |
| 本文にない、または引用なし | 申告の `line`。引用が本文にない場合は標準エラー出力へ警告し、引用を記録しない |

申告の `line` が空行・表の罫線・コードの囲みのときは、同じ章の後ろにある最も近い内容のある行、なければ手前の内容のある行（章の見出しを含む）を記録します。照合できた引用は任意の項目 `quote` に残します。`quote` のない以前の記録もそのまま読めます。

`grade apply --analysis-from <executor-output>` を `--from` なしで実行すると、executor の最終応答の marker を解析して GradeSubmission を機械的に生成し、既存の GradeSubmission 検証を通してから反映します。LLM の reporter は起動しません。severity、line、引用、message、done_criteria の status と reason は申告のまま写し、level だけは severity 上限を超える場合に下方向へ補正します。書き写しの誤りや JSON の構文破損は起こりません。`--submission-out <path>` を指定すると、生成した GradeSubmission をリポジトリ内のパスへ保存します（`--dry-run` では保存しません）。判定主体は executor なので、`--by <executor-nickname>` が `.specdojo/agent-members.yaml` に存在する nickname を検証してサイドカーの `graded_by` へ記録します。

executor の応答が契約を満たさない場合は、従来の忠実性検証と同じ parse と検証の条件で拒否し、理由を `$analysis` で始まるパスとともにエラーへ示します。拒否する条件は、`VIEWPOINT` / `END VIEWPOINT` / `DONE_CRITERIA` の欠落・入れ子・重複、`LEVEL` の欠落・重複・書式不正、`FINDING` の書式不正、適用されない viewpoint や viewpoint の欠落・重複、level 3 以下で finding がないこと、done_criteria の欠落・重複・未知の ID、および不足内容のない `unsatisfied` です。severity 上限だけは拒否せず level を下げます。拒否された応答は変換し直しても結果が変わらないため、再試行は executor の再実行で行います。

marker 行の書式の軽微な揺れは、正規化して受理します。対象は、行頭の空白、ブロッククオート `>`、リスト記号（`-` / `*` / `+` と空白）、および marker・`LEVEL`・`FINDING`・`QUOTE`・`CAUSE`・`DC-NNN` の見出し部分を囲む `**` です。executor が Markdown として整形しても判定内容は同じであり、拒否して再実行する費用に見合わないためです。message と reason の本文は正規化せず、`**` などの装飾も含めてそのまま記録します。文中に埋もれた `FINDING` は申告とみなしません。行頭以外の位置を許すと、根拠の説明に現れた語を申告と誤認するためです。

`--from <grade-result.json>` を併用すると、LLM reporter が返した JSON を executor marker と機械照合し、不一致、欠落、追加を拒否してから反映します。reporter の書き写しの精度を比較・検証するための経路です。

finding の忠実性照合では、message に限り、Unicode の正準等価（NFC）、連続・前後の空白、句読点周辺の空白、および `、。！？：；`（全角の `，．` を含む）と対応する ASCII 句読点を正規化します。これは reporter が内容を保ったまま起こす表記差だけを許容する境界です。英字の大小、英数字の全角・半角、括弧・ダッシュ、単語や文の言い換えは正規化しません。severity、line、引用は常に完全一致が必要です。拒否時は、変更された severity、line、引用、正規化後も異なる message の原文をエラーへ示します。

移行期間中は `--analysis-from` を省略し `--from` だけを指定する従来の1段構成も受理します。既存の保存済み plan や GradeSubmission を適用するための互換経路であり、新しく生成した plan では `--analysis-from` を指定します。旧 GradeSubmission の `graded_by` も入力互換性のため受理しますが、記録には使いません。

複数対象は、指定した並列数で executor plan を処理し、executor 応答を保存してから直列に `grade apply --path <document> --analysis-from <executor-output>` 相当の処理で反映します。`grade run` がこの連携を担い、後続文書が失敗しても適用済みの grade を保持します。部品ごとに実行する場合は、`agent run` で起動した応答の保存と受け渡しを呼び出し側が担います。保存済み executor plan は `exec trial` などで同じ入力を複数 agent へ渡す用途にも利用できます。

finding の任意項目 `cause` は原因を表します。成果物の grade plan は、各 finding の `QUOTE` の次の行に `CAUSE: <JSON>` を1行で申告させ、`grade apply` はその JSON を finding の `cause` へ保存します。Kata そのものの grade では申告しません。原因の共通定義は `src/shared/finding-cause.ts` の `FindingCause` と `docs/specdojo/schemas/v1/finding-cause.schema.yaml` であり、edit の記録でも再利用できます。

| 原因     | `cause` の形                                                                   | 判定根拠                                                     |
| -------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| この文書 | `{"type":"document"}`                                                          | Kata の問題箇所を示せない場合も含む                          |
| Kata     | `{"type":"kata","kind":"recipe","location":"## 2. 深掘りの問い、3行目の引用"}` | 宣言された Kata の見出し・行・引用で原因箇所を示せる場合だけ |

`kind` は `rulebook` / `recipe` / `sample` / `template` のいずれかで、`location` は空にできません。原因のない旧結果は `document` として扱います。原因は冗長さに限らず全観点で付け、score・verdict・severity による level 上限・前の指摘の引き継ぎ・日本語訳には影響しません。reporter 経由でも原因の追加・省略・変更を検査します。手入れの edit plan は、宣言された該当 Kata が原因の指摘を、成果物が評価後に変わっていない最新サイドカーから展開します。`fully-guided` の plan は原因を添えてすべての指摘を残します。運用は [[specdojo:ryu-guide]] の「型メンテナンスの進め方」を参照してください。

`apply` は level 3 以下に finding を要求し、`blocker` は level 0、`major` は最大 level 2、`minor` は最大 level 3 に制限します。executor marker の機械変換では上限超過を下方向だけに補正します。手書きの GradeSubmission は補正せず検証エラーにします。category score は viewpoint score（`level × 25`）の平均、総合 score は対象種別ごとの重み付き平均です。verdict は `blocker` があれば `fail`、`major` があるか総合 score が現行 rubric の `pass_score`（`grade-rubric-v3` では 75）未満なら `needs-work`、それ以外を `pass` とします。

`apply` は Markdown の文書の大きさを LLM を使わずに測り、grade result の `size_metrics` に記録します。記録するのは本文の文字数（空白・表の区切り行・finding コメントを除く）、成果物が宣言した sample との比、前回の grade の時点からの増え方、文書の運用・検証の章の割合です。前回の結果に `size_metrics` がない場合は増え方を記録しません。指標が `grade_rubric.size_limits` の上限を超えると `vp-arc-conciseness` に finding を付けます。executor が同じ観点で削れる箇所を minor 以上の finding で示さなかった場合、指標の finding は note になり減点しません。`size_metrics` を持たない旧い結果もそのまま読み込めます。

### 8.5. npm package で 1 文書を評価する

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

### 8.6. SpecDojo 本体リポジトリの文書単位 grade pipeline

この節は npm package の利用手順ではなく、SpecDojo 本体リポジトリを保守する開発者向けです。`tools/grade/run-per-document.sh` は npm package の `files` に含まれないため、公開物の利用者は実行できません。本体リポジトリで文書ごとに grade pipeline を実行する場合は、リポジトリルートからこのスクリプトを実行します。既定の `--stages 1` は codex 単段、`--stages 3` は互換用の従来構成です。`--target kata` では `--kind` に `rulebook` / `recipe` / `sample` / `template` のいずれか、または `all` を指定します。`--target deliverable` では成果物カタログの成果物を対象にし、`--kind` は使いません。`--path` を繰り返すと明示した文書だけを処理できます。`--embed-documents` を指定すると、各段の `grade plan` に同名のオプションを渡します。選択値は Run state に保存するため、同じ `run-id` の再開時に切り替えることはできません。`--changed-only`、`--dependency-changed`、`--rulebook-changed`、`--unreviewed`、`--ungraded`、`--incomplete`、`--rubric-outdated` は `grade list` の選択結果を利用し、複数指定時は各結果の和集合を処理します。いずれも指定しない場合だけ、対象範囲の全件を処理します。既定 target は `kata`、既定 kind は `rulebook` です。

```bash
# 対象と agent / reference の確認だけを行う
tools/grade/run-per-document.sh --run-id 20260901-rulebooks --limit 3 --dry-run

# rulebook を codex 単段で評価する。同じ run-id で再実行すると中断箇所から再開する
tools/grade/run-per-document.sh --run-id 20260901-rulebooks --stages 1 --kind rulebook

# 評価対象と参考資料を plan に埋め込み、埋め込み資料だけで評価する
tools/grade/run-per-document.sh --run-id 20261004-embedded --stages 1 --kind rulebook \
  --embed-documents

# 変更済み、未評価、段未完了、または旧 rubric の4種別を最大15件再評価する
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

## 9. exec worktree

`exec worktree` は、claim 済みタスクを段階ごとに確認しながら隔離実行するための分割コマンドです。

| サブコマンド | 用途                                                                          |
| ------------ | ----------------------------------------------------------------------------- |
| `prepare`    | plan、result、claim event を checkpoint commit し、task worktree を作成する   |
| `status`     | task state、actor、worktree、差分、統合状態を表示する                         |
| `agent`      | task worktree 内で agent command を1回実行する                                |
| `commit`     | 対象 result と成果物変更を exec ブランチへ commit する                        |
| `merge`      | exec ブランチを現在のブランチへ merge する                                    |
| `remove`     | 統合済み task worktree を削除する                                             |
| `prune`      | worktree のない exec ブランチを監査し、現在の HEAD に統合済みのものだけを削除 |

```bash
specdojo exec worktree prepare --project prj-0001 --task <task-id>
cd <worktree-path>
specdojo exec worktree agent --project prj-0001 --task <task-id>
specdojo exec worktree commit --project prj-0001 --task <task-id>
cd <merge-target-worktree>
specdojo exec worktree merge --project prj-0001 --task <task-id>
specdojo exec worktree remove --project prj-0001 --task <task-id> --delete-branch

# 孤立ブランチを確認してから、安全に削除する
specdojo exec worktree prune --project prj-0001 --dry-run
specdojo exec worktree prune --project prj-0001
```

`prepare` は root と tracked `package-lock.json` を持つ独立 package で `npm ci` を実行し、task worktree 内に書き込み可能な `node_modules` を準備します。過去の共有シンボリックリンクがある場合は、リンク先を変更せず実体ディレクトリへ置き換えます。install に失敗した場合、agent は起動されず task worktree が保持されます。

`prune` は登録済み worktree が使うブランチを対象外にし、孤立していても未統合のブランチは `kept (not merged)` として保持します。削除には `git branch -d` 相当だけを使います。

詳細な安全条件は [exec worktree運用ガイド](../guides/exec-worktree-guide.md) を参照します。

## 10. index

`index` は frontmatter の `id` とファイルパスのインデックスを扱います。

`.specdojo/index-config.yaml` の `nested_id_files[].file` は、リポジトリルートからの相対パスまたは glob を受け付けます。例: `docs/ja/projects/*/030-project-management/pm-review-viewpoints.yaml`。一致する各ファイルへ同じ `collect_from` を適用し、一致するファイルが無ければ収集しません。

| コマンド                    | 用途                                                                                                             | 例                                                      |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `build --only index`        | `.specdojo/doc-index.json` を生成する（書く前に `doc-index.schema.yaml` で検査し、通らない形は書かずに失敗する） | `specdojo build --only index`                           |
| `index kata-column --check` | 成果物リファレンスの「型」の列の鮮度を検査する                                                                   | `specdojo index kata-column --check`                    |
| `index lookup`              | ID からパスを返す                                                                                                | `specdojo index lookup specdojo:prj-overview-rulebook`  |
| `index replace`             | `[[id]]` を Markdown リンクまたは path に展開する                                                                | `specdojo index replace --format path <plan-path>`      |
| `index stale-translations`  | 正本より古くなった翻訳を一覧にする                                                                               | `specdojo index stale-translations`                     |
| `index history`             | doc id から文書の変更の履歴を出す                                                                                | `specdojo index history specdojo:prj-overview-rulebook` |

`build --only index` は索引と合わせて、成果物リファレンス（`docs/ja/specdojo/references/deliverables-reference.md`）の「型」の列を rulebook の frontmatter から更新します。`index kata-column --check` は列を書き換えず、古ければ終了コード 1 で `build --only index` の実行を案内します（`npm run check:kata-column`）。`--check` なしの `index kata-column` は従来どおり列を書き込みますが非推奨で、標準エラーへ警告を出します。

`index lookup <id>` は、索引に無い ID を project の `repos` で宣言したリポジトリの `docs/` から探し、`<repo>:<path>` で返します（`--project <id>` で project を選びます）。修飾しない ID が 2 つ以上のリポジトリにある場合は曖昧として誤りにし、`<repo>:<id>` で書くよう案内します。手元に無いリポジトリを `<repo>:<id>` で指した場合も誤りです。

`index history <id>` は、doc id の文書について `git log --follow` で名前の変更をたどり、commit の日付・短縮 hash・subject・commit の文の `Refs:` にある登録簿の項目 ID（例 `PJR-AB12`）を新しい順に出します。名前を変えた commit には変更前のパスも出します。登録簿の記帳の commit（`start`・`review`・`close` などの状態遷移、応答の公開、`chore(register)` の専用ブランチからの merge）は既定で除き、`--include-register` で含めます。`--limit <n>` で件数を絞り、`--json` で機械可読の出力にします。履歴は git から都度作り、生成物は保存しません。ID が索引に無ければ終了コード 1 です。

`index stale-translations` は翻訳の `specdojo.translated_from.source_hash` と正本（`docs/<locale>/` の同じパス、`locale` の既定は `ja`）の現在のファイル全体の SHA-256 を比べます。翻訳時に `sha256sum <正本のパス>` で求めた値と翻訳日 `date`（引用符付き `YYYY-MM-DD`）を記録してください。frontmatter も含むため grade の `content_hash` と同じ範囲です。古い場合は `git log -p --since=<翻訳日> -- <正本のパス>` で変更を確認できます。未コミットの変更は `git diff -- <正本のパス>` でも確認してください。

- `missing-translated-from`: 有効な `source_hash` または `date` がありません。旧形式の `commit` のみの場合も、翻訳内容を確認してから記録を更新します。
- `source-missing`: 正本のファイルがありません。

既定では一覧を出すだけで終了コード 0 の警告です。`--strict` を付けると、新しい翻訳以外が 1 件でもあれば終了コード 1 にします。翻訳の自動書き換えや直しの起票は行いません。

`exec run` は agent に plan を渡す直前に `index replace --format path --missing keep` 相当の処理を行います。

## 11. watch / build

| コマンド              | 用途                                        | 例                                                 |
| --------------------- | ------------------------------------------- | -------------------------------------------------- |
| `watch`               | ファイル変更を監視して対象 build を実行する | `specdojo watch --project prj-0001 --scope exec`   |
| `build`               | 設定に応じた生成物を順に再生成する          | `specdojo build --project prj-0001`                |
| `build --only <区分>` | 指定した区分だけを生成する                  | `specdojo build --only catalog --project prj-0001` |

`build` は `exec refresh` → catalog → register → yaml-pages → dashboard → index の順に、設定された段を実行します。`--project` を省略した場合、register は登録簿を持つ全 project を対象にします。ただし、今の作業ツリーに `project_register_path` のフォルダがない project は、register 段の省略を理由とともに 1 行で表示して続行します（`--only register`・`--dry-run`・`--skip-fresh` でも同様）。`--project <id>` を明示した場合は、フォルダがなければ `register scaffold` を案内し、終了コード 1 で停止します。`--only` で選んだ区分では、その段だけを実行し、前提となる生成物を自動生成しません。失敗すると後続の段を止め、終了コード 1 を返します。

| `--only` の区分 | 生成内容                                     | 固有オプション                                                                       |
| --------------- | -------------------------------------------- | ------------------------------------------------------------------------------------ |
| `catalog`       | カタログの Markdown ビュー                   | なし                                                                                 |
| `schedule`      | strategy から track YAML と milestone を生成 | `--track <track>`（必須）、`--force`（既存 track の上書き）                          |
| `register`      | 登録簿の一覧・派生ビュー                     | `--register-scope register\|controls\|all`（既定 `all`）                             |
| `dashboard`     | dashboard・全体計画ガント・未作成カタログ    | なし                                                                                 |
| `yaml-pages`    | YAML の表示ページ                            | `--root <path>`（既定 `docs`）                                                       |
| `index`         | 文書 ID インデックス                         | `--root <path>`（既定 `docs`）、`--output <path>`（既定 `.specdojo/doc-index.json`） |
| `exec`          | `exec refresh` による実行状態の再計算        | なし                                                                                 |

schedule は track の明示と上書きの判断が必要なため、一括 `build` に含めません。`specdojo build --only schedule --project prj-0001 --track launch --force` で生成し、実行状態も更新する場合は続けて `exec refresh` を実行します。

`--dry-run` は全区分で子コマンドの実行予定だけを表示し、ファイルを書き込みません。固有オプションは対応する `--only` と組み合わせます。旧 `build --scope <区分>` と `--scope all` は非推奨です。この版では受け付け、標準エラーに置き換え例を出します。`--scope <区分>` は `--only <区分>` に置き換え、`--scope all` は指定を省いてください。`--only` と `--scope` は併用できません。

`build --skip-fresh` は既定の段のうち、前回 `--skip-fresh` で成功した時から入力が変わった段だけを実行します。`docs:dev` の前段の `specdojo-docs-site generate --skip-if-fresh` が使います。段ごとの入力ファイルのパス・サイズ・更新時刻、CLI の実装、`.specdojo/` の設定、`SPECDOJO_*` 環境変数、依存する前段の判定から鍵を作り、`node_modules/.cache/specdojo/build-steps.json` に記録した鍵と比べます。`generated/` の生成物は入力に数えません。exec・register・dashboard は日付が変わっても作り直します。記録した出力が欠けた段、依存する前段を作り直す段、`repos` があり入力を repo の中で数えられない場合は作り直します。既定の段は `external_projects` の別リポジトリを読まないため、`external_projects` があっても判定します。`--only` とは併用できません。`--skip-fresh` を付けない `build` は従来どおり全段を実行します。

`build --only dashboard --project <id>` は `execution/generated/dashboard.md`、全体計画ガントチャート SVG、未作成カタログを再生成します。ダッシュボードは人の対応が要るもの（review、判断待ち、waiting、human タスク。表は種別・項目・内容・次にすることの列で、内容は登録簿の項目では個票のタイトル、schedule の task では対象の文書の名前を、task 定義の成果物名、成果物カタログのファイル名、`local_id` の順に選び、どれもなければ task 名、`-` とする。task 名は「次にすること」と重なるときは出さない）、おすすめの登録項目（先行項目充足済み上位 10 件）、実行中の epic（開始日・終了日・稼働日数、段ごとの進捗と次に流せるタスク）を先頭に表示し、終わった epic（開始日・終了日・稼働日数一覧）、routine 定義一覧、Grade 全体表、全体の集計（Schedule 進捗・登録簿集計・ガントチャート）を `::: details` で折りたたみ表示します。各項目には文書サイトで開ける相対リンクを付与し、項目がない章は「ありません」を表示します。

watch の `--scope` は `exec`、`catalog`、`register`、`index`、`all` を指定します。

### 11.1. 内部互換用の build 入口

`index build`・`catalog build`・`schedule build`・`register build`・`dashboard build`・`yaml-pages build` は、hook・job・routine・watch・runner と既存スクリプト用に引数・動作を維持します。ヘルプのコマンド一覧には表示せず、利用者は `build --only <区分>` を使います。内部入口の `--help` は引き続き表示できます。`register build --scope <scope>` は `build --only register --register-scope <scope>` に対応します。内部入口の `--dry-run` は従来どおりで、root の `build --dry-run` の実行予定表示とは異なります。

## 12. job

複数の exec・grade・検査を順次実行するには、command Job の `task.command` の代わりに `task.steps` を指定し、同じ `exec run --job` で起動します。各段に `on_failure: stop|continue`（既定 stop）と任意の状態ファイル判定 `completion` を指定できます。`task.lock_wait_seconds`（既定 3600 秒）は project lock の待機上限で、この Job の外側の `--if-busy` より優先します。段の結果は Run JSON の `attempts[].steps` に残り、失敗を含めば終了コード 1、延期だけなら 75、全段成功なら 0 です。retry は同じ実行枠の新 attempt で先頭から実行します。書式は [[specdojo:job-definition-standard|Job 定義標準]]、定義と cron 起動は [[specdojo:job-sequence-guide|順次実行 Job の例]] を参照してください。

`job`は再利用可能な`job-*.yaml`と、その定義からmaterializeされたjob runを扱います。実行自体は`exec run --job`を使います。

| コマンド              | 用途                                                   | 例                                                                                                    |
| --------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `job list`            | Job Definitionと最終Runを表示する                      | `specdojo job list --project prj-0001`                                                                |
| `job validate`        | `job-*.yaml`を検証する                                 | `specdojo job validate --project prj-0001`                                                            |
| `job checkpoint show` | 最新の checkpoint と、それが属するリポジトリを表示する | `specdojo job checkpoint show job-translate-updated-docs --project prj-0001`                          |
| `job checkpoint seed` | 調べるリポジトリの checkpoint を記録する               | `specdojo job checkpoint seed job-translate-updated-docs --project prj-0001 --carry-from ../specdojo` |
| `where job`           | Job Definition・Run・stateのパスを表示する             | `specdojo where job --project prj-0001`                                                               |

Job の最上位に `repo: <name>` を書くと、`projects.<id>.repos` で宣言したそのリポジトリを調べます。`resolve: git_head` と `git_revision: true` の入力はそのリポジトリの Git で解決し、template では `{{repo}}`（名前）と `{{repo_root}}`（ルートの絶対パス）を参照できます。Run JSON と checkpoint はリポジトリを `repo` に記録し、Job の `repo` と最新の checkpoint のリポジトリが違う場合は Run を作らずに止まります。

`job checkpoint seed <job-id>` は、checkpoint から Git の revision を読む入力（`from_checkpoint` と `git_revision: true`）のキーを、調べるリポジトリの `--revision`（既定 `HEAD`）に設定した checkpoint を `<execution-path>/jobs/seeds/` に記録します。`--carry-from <path>` を付けると、そのリポジトリにある今の checkpoint の revision（または `--carry-revision`）から、`--path`（省略時は `task.paths` の宣言したリポジトリの部分）の内容を取り出し、基点の tree に重ねた親なしの commit を調べるリポジトリに作ります。その commit を checkpoint にするため、次の Run の差分は旧 checkpoint から移した時点までの未処理の変更と、その後の変更を合わせたものになります。commit は `refs/specdojo/job-checkpoints/<job-id>/<key>` から参照し、ブランチ・index・作業ツリーは変えません。`--dry-run` は記録も commit も作らずに内容を表示します。

`exec run --job`の`--input <key=value...>`はJob入力を指定し、`--scheduled-at`はroutineやCIが論理実行枠を渡す場合に使います。入力定義の `enum` は string / integer / boolean の値、または list の各要素を制限し、integer の `minimum` / `maximum` は値域を制限します。command template では `{{project_id}}` で解決済みプロジェクトIDを、`{{specdojo}}` で現在のrunnerと同じCLI entryを、`{{job_run_id}}` で確定済みjob run IDを参照できます。`job_run_id`は`run.idempotency_key`では参照できません。同じidempotency keyの完了済みRunは再実行せず、失敗済みRunは同じRun IDの次attemptとして実行します。job run は既定で現在の作業ツリーで実行します。`--worktree` を付けるか Job が `task.review` を宣言していれば、worktree で実行して commit し、review の verdict が受理された場合だけ統合します。

委譲先のagentは`task.agent.executor`（および必要なら`task.agent.reporter`）にnicknameで指名します。両方を指名したRunはexecutor→reporterの2段で実行し、resultはreporterが書きます。`--by`は単一agent実行としての差し替え、`--executor-by` / `--reporter-by`は段ごとの差し替えとして、いずれも指名より優先します。`job validate`はnicknameの書式だけを検査するため、実在確認は`--dry-run`で行います。責務境界と記述規約は [Job定義標準](../standards/job-definition-standard.md) を参照します。

`task.mode: command`では、materialize済みの`task.command`をrunnerが直接実行します。終了コード、標準出力、標準エラーはcommand evidenceへ記録され、終了コードが0以外ならagentを起動せずRunをfailedにします。stdout / stderr はredact・64 KiB上限付きログへの参照と同じbounded内容がevidence本体にも入り、判断が必要なJobでは成功時に`task.analysis.agent`へ渡されます。analysis reporterは参照先ログや作業ツリーを追加で読まず、このevidence本体から判断します。commandのrunner実行を`--by` / `--executor-by`でagent実行へ差し替えることはできません。analysis agentだけは`--reporter-by`で差し替えられます。

```bash
# 解決された runner command / analysis reporter を確認する（実行しない）
specdojo exec run --job job-grade-kata --project prj-0001 --input period=2026-W37 --dry-run
```

## 13. routine

`routine` は `rtn-*.yaml` の定義に基づき、schedule の依存グラフとは独立にタスクを定期実行します。CLI は常駐せず、外部スケジューラ（cron / CI の scheduled workflow）から `routine run --due` を冪等に呼び出します。

| コマンド           | 用途                                                     | 例                                              |
| ------------------ | -------------------------------------------------------- | ----------------------------------------------- |
| `routine list`     | 定義・due 状態・最終実行を表示する                       | `specdojo routine list --project prj-0001`      |
| `routine status`   | 状態・busy skip の流し直し待ち・直近の実行履歴を表示する | `specdojo routine status --project prj-0001`    |
| `routine validate` | `rtn-*.yaml` を検証する                                  | `specdojo routine validate --project prj-0001`  |
| `routine publish`  | 手元の報告を UTC 日付ごとに 1 commit で公開する          | `specdojo routine publish --project prj-0001`   |
| `routine run`      | due な routine を実行し、`last_run` を記録する           | `specdojo routine run --project prj-0001 --due` |
| `where routine`    | routine 関連パスを表示する                               | `specdojo where routine --project prj-0001`     |

主要オプション:

| オプション  | 用途                                            |
| ----------- | ----------------------------------------------- |
| `--due`     | due と判定された routine だけを対象にする       |
| `--id <id>` | due 判定と無関係に特定の routine を即時実行する |
| `--dry-run` | 実行も `last_run` 記録も行わず、対象を表示する  |
| `--force`   | sync/routine の取り合いを飛ばして実行する       |

`action` は単一オブジェクト、または先頭から順に実行する1件以上の配列を受け付けます。単一オブジェクトの `action.kind`、配列の各要素の `kind` は `job` または `specdojo` を受け付けます。`job` は実行内容と入力検証を参照先の Job Definition に委ね、`exec run --job` 経由で実行ロックに従います。`specdojo` は `args` に書いた specdojo サブコマンド（例: `[dashboard, build]`）へ `--project` を付けて直接起動し、実行ロックを取りません（agent を呼ばない読み取り・派生生成専用。`exec` と `--project` は `args` に書けません）。`register` / `exec-auto` / `exec-resume` / `exec-cycle` の旧 kind は廃止済みです。定義ファイルの配置、`interval`または`trigger.cron`の書式、複数 action の失敗方針、due判定は [routine運用ガイド](../guides/routine-operation-guide.md) を参照します。

各 routine の実行完了時には、端末側の `routine-state.json` の最新状態とは別に、同じ保存先の `routine-runs.jsonl` へ `routine_id`、`scheduled_for`、開始・終了時刻、結果、job run ID（`specdojo` action・無変更の Job では空）を1実行1行で追記します。この履歴が dashboard の「routine 実行状況（昨日・本日）」の正本です。保存先は `$XDG_STATE_HOME/specdojo/`（未設定時は `~/.local/state/specdojo/`）以下で、`where routine` から確認できます。旧 `generated/` のファイルは初回利用時にコピーし、新しい状態を優先します。job run のない失敗は `<execution-path>/routines/failures/` に手元の診断として保存し、commit しません。成功した Job が何も変更しなかった場合も Run 記録を commit せず、端末側の `noop` 記録で冪等性と checkpoint を保ちます。

```bash
# due な routine をまとめて実行する（cron / CI から呼ぶ想定）
specdojo routine run --project prj-0001 --due

# 特定の routine を due 判定と無関係に即時実行する
specdojo routine run --project prj-0001 --id rtn-daily-register-sweep

# 実行内容を確認する（実行も last_run 記録もしない）
specdojo routine run --project prj-0001 --due --dry-run
```

`sync` が有効な project では、routine 定義の `policy.lease`（boolean、既定 `true`）で回ごとの取り合いを選びます。dashboard の再生成や見張りなど、clone 間で重複してもよい routine には `false` を指定します。この routine は lease の取得・完了の印を commit・push せず、remote に届かなくても実行します。同じ clone の routine 実行ロックは引き続き使います。

- lease の置き場: `sync.branches.routine.branch`（既定 `project/<project-id>/sync/routine`）です。最初の lease 付き実行がリモートの統合ブランチから作ります。ここへ新たに送る commit は `<execution-path>/routines/leases/<routine-id>/<回>.json` の取得と完了の印だけです。`register branch-merge`・`branch-refresh` の対象には入りません。
- 取り合い: 印を fetch し、実行中の印を commit して force なしの push が通った clone だけが実行します。競合した clone は読み直し、取得済みなら skip します。回は cron の予定時刻、interval の区切りの始まり（Unix 時刻 0 起点）です。手動の `--id` も直近の回を取ります。
- 期限: 実行中の印は `policy.lease_ttl`（既定 `6h`）を過ぎると取り直せます。完了の印は期限で削除せず、古い回も二重実行を防ぎます。取得を失った clone は別の clone の完了を上書きできません。
- 通信失敗: 取得できない回は `warning:` と端末側履歴の `skip_reason: lease`・`retry_pending: true` を残し、終了コード 0 で次の確認へ回します。完了の push が失敗した場合は警告を残し、lease の期限後に取り直せます。`--force` は取得を飛ばし、完了の印と履歴に `forced: true` を残します（`policy.lease: false` なら印は作りません）。

Job の実行・review 記録（`runs/job/`）、見張りの events・diagnoses・制御記録（`watch/`）、routine の失敗記録は作業ツリーへ保存し、Git に入れません。読み返し・`exec watch`・Job の idempotency と checkpoint はこの手元の記録を読みます。review 付き Job は成果物だけを commit・review し、受理した実行の記録を呼び出し元へ写してから worktree を撤去します。新しい clone へは記録を共有しないため、clone 間の二重実行防止には routine の lease を使います。

報告は `routine publish --project <id> [--date YYYY-MM-DD]` が、手元の `reports/` の未公開ファイルのうち、共有の状態の報告だけをまとめて commit・push します。見張り・`night-orchestrator`・`trace stale --report` の報告は手元の状態の報告で、`.gitignore`（`config init` の既定の除外）で外すため、git status に出ず公開されません。すでに追跡している報告は `register branch-guard` の範囲のため index から外さず、追跡を続けます。日付は UTC の当日が既定で、報告本文の対象日とは別の公開枠です。外部スケジューラから夜間処理の最後などに 1 日 1 回呼びます。

- 公開先は lease ブランチ名に `-reports` を付けた別ブランチ（既定 `project/<project-id>/sync/routine-reports`）です。統合ブランチから新しく作るため、旧 routine ブランチの未統合 lease commit も取り込みません。
- 報告と `reports/.published/<UTC日付>.json` を同じ commit に入れ、同日中の再実行・別 clone からの実行は追加 commit を作りません。公開後に増えた報告は次の日の公開へ回します。変更が無ければ commit しません。複数 clone で競合したときは先に公開した snapshot を採用します。必要な報告は公開を担当する clone へ集めてから実行してください。
- `register branch-merge` は報告ブランチを取り込みます。未公開の写しと衝突する場合は `deferred` になり、次の日の公開後に再実行します。`register branch-push|branch-refresh --sync routine` と guard の routine の範囲もこの報告ブランチです。
- 導入時は `config init` が示す `.gitignore` に合わせ、追跡済みの `watch/`・`runs/job/`・`routines/failures/` を履歴を書き換えず index から外します。旧 routine ブランチだけに残る未統合の報告は、報告ファイルだけを手元へ写して日次公開します。旧ブランチ全体を merge しません。統合済みの旧 lease・watch・Job 記録は取り込みと range guard を妨げません。

schedule / register / job / routine の使い分けの基準は [exec運用ガイド](../guides/exec-operation-guide.md) の `実行経路の使い分け` を参照します。

## 14. agent

`agent run` は、保存済みの plan を指定した1つの agent へ渡し、その標準出力を取得します。agent の選択は `.specdojo/agent-members.yaml` の nickname で一意に決まるため、実行のたびに担当が変わりません。決定論的な手順を shell script や CLI 側に置き、agent には判断だけを委ねるための最小の部品です。

`agent` のコマンドは、`grade run`・runner・exec-defaults の command template が部品として呼ぶ内部用のコマンドです。help の一覧には表示しませんが、呼び出しは従来どおり動きます。

| コマンド       | 用途                                                             |
| -------------- | ---------------------------------------------------------------- |
| `agent run`    | plan を stdin で agent へ渡し、標準出力をファイルへ保存する      |
| `agent launch` | Antigravity の `agy` を、pipeline の役割に合わせた権限で起動する |

```bash
specdojo agent run --plan <plan.md> --by <nickname> --out <response.txt>
specdojo agent run --plan <plan.md> --by <nickname> --dry-run
```

`--plan` は agent へ標準入力で渡すファイルです。存在しない場合と内容が空の場合は、空のプロンプトを送らずにエラーにします。`--by` は `.specdojo/agent-members.yaml` の agent nickname で、重複、`type: agent` 以外、`disabled: true` の member は拒否します。`capabilities` や `proficiency` による間接的な絞り込みは行わないため、候補が複数になって担当が揺れることがありません。

`--out` を指定すると標準出力をそのファイルへ書き、親プロセスの標準出力には保存先だけを表示します。指定しない場合は agent の出力をそのまま端末へ流します。`--out` の親ディレクトリは必要に応じて作成します。`--dry-run` は解決したコマンドを表示するだけで agent を起動しません。

終了コードは、成功が `0`、agent の失敗が `1`、rate limit の検出が `75` です。rate limit は通常の失敗と区別する必要があります。呼び出し側は、対象を評価済みとして記録せずに中断し、後で再開できます。検出条件と cooldown は `exec run` と同じ `exec-defaults.yaml` の設定を provider ごとに解決して使います。

`exec run` と違い、`agent run` は claim や result の記帳を行いません。状態遷移を伴う実行は `exec run` を使い、`agent run` は plan と応答だけを扱う用途に限定します。

`agent launch --provider antigravity --role <edit|review|report> -- <agy 引数>` は、役割と宣言済みの worktree から作ったセッション別の権限で `agy` を起動します。`--provider` に指定できるのは `antigravity` だけで、`--role` とともに必須です。権限の内容と `--sandbox` が動かない環境での扱いは [[specdojo:exec-config-guide|exec設定ガイド]] の「Antigravity（agy）provider」を参照してください。

`--reference-dir <path>` は、読み取りだけを許すリポジトリを agy に渡します（繰り返し指定可）。渡した場所への書き込みと、`.env`・`secrets/`・鍵などの読み取りは拒みます。指定できるのは、`--project <project-id>`（省略時は `current_project`、`projects` の先頭の順）の `repos` で宣言し、作業ツリーの外にあるリポジトリのルートだけです。それ以外の場所は、`agy` を起動せずエラー（終了コード 1）で止めます。どちらのオプションも `--` より前に書きます。`grade run` は、評価者の起動コマンドが `agent launch` を通る場合にこの引数を自動で付けるため、宣言したリポジトリの文書も評価できます。

## 15. orchestrator

`orchestrator launch` は、対象 project の `repos` に宣言したプロダクトリポジトリを provider CLI の許可対象に加えて、対話型オーケストレーターを起動します。`config scaffold` が追加する `orch:*` npm script はこの入口を使うため、scaffold 時点の絶対パスを `package.json` へ書き込みません。

```bash
specdojo orchestrator launch --provider claude --project prj-0001 -- \
  --agent specdojo-orchestrator --model sonnet
```

対象 project は `--project`、`SPECDOJO_PROJECT`、`current_project`、`projects` の先頭の順で解決します。`--` より後ろの引数は provider CLI へそのまま渡します。`repos`・`external_projects`・`references` が無い場合、provider CLI へ渡すコマンドと引数は従来と変わりません。

provider CLI の実行中、起動元は `SIGINT` と `SIGQUIT` を無視して子プロセスの終了を待ちます。端末での Ctrl-C は provider CLI に直接届くため、入力の取り消しとして扱う CLI が起動元だけを終了させることはありません。`SIGTERM` と `SIGHUP` は子プロセスへ転送し、子の終了後に同じ終了コードを返します。子がシグナルで終了した場合は `128 + シグナル番号` を返します。

Claude Code、Codex、GitHub Copilot には exec と同じ追加ルート引数を渡します。OpenCode は、起動時の `OPENCODE_CONFIG_CONTENT` に選択 agent の `permission.external_directory` を注入し、全外部ディレクトリを拒否したうえで宣言済みのリポジトリだけを許可します。外部パスへ既存の `permission.edit` が一致しないため、同じ宣言済みルートの編集許可を起動場所からの相対パス（例: `../<repo>/**`）で注入します。既存の inline config の他項目は保持します。未宣言のリポジトリは、どの provider でも許可対象になりません。

`references`（v0.10.0 以降）は読み取り専用の参照先です。Claude Code・Copilot・OpenCode には参照先のファイル編集を拒否する規則を加えます。Codex は `workspace-write` の外部読み取りを使い、参照先を `--add-dir` に渡しません。exec の executor・reviewer へは追加公開しません。パス検証・権限の制約は [[specdojo:specdojo-config-reference|設定リファレンス]] の「`references`のキー」を参照してください。

`orchestrator attach` は、`orchestrator launch` と同じ組み立て（対象 project の解決・宣言したリポジトリの許可・`--` の後の引数）で provider CLI を起動し、起動だけを PTY（`node-pty`）へ替えます。`--interval`（既定 `30s`）ごとに `register changes` と同じ部品で register の変化を数え、`--coalesce`（既定 `60s`）のあいだの変化を 1 回にまとめて、TUI が待ち受けのときだけ `[specdojo]` で始まる決まった 1 行を注入します。文面は件数・ラベル・確かめるコマンドだけで、項目の題・本文・主体は入れません。カーソルは進めず、進めるのは通知を受けて読む `register changes` です。`--no-notify` を付けると、通知も後に述べる再開の合図も入れず、リモートからも取らずに、PTY で包むだけにします。

```bash
specdojo orchestrator attach --provider claude --project prj-0001 -- \
  --agent specdojo-orchestrator
```

通知する範囲は `--notify <requests|all>` で選びます。

| 値         | 通知する変化                                                                                                 | 省いたときの既定                                   |
| ---------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| `requests` | 依頼（受信箱に新しく載った項目と、ほかの人の起票）だけ。見分け方は `register changes --only requests` と同じ | 通常の project                                     |
| `all`      | `register changes` が数えるすべての変化                                                                      | 統括の project（`coordinator.manages` を持つもの） |

`requests` では、依頼ではない変化（自分の記帳や、ほかの人の着手・完了など）だけのときは何も入れず、`--coalesce` も依頼を見つけてから数えます。ほかの値と、`--no-notify` と `--notify` の両方を渡したときは、TUI を起動せずに終了コード 1 で止まります。

ほかの人の起票に気づけるよう、起動のときと `--fetch-interval`（既定 `5m`、`0` で取らない）ごとに、登録簿を載せる専用ブランチ（`sync`、互換の `register_sync`）をリモートから取ります。統括の project では、管理する各 project の専用ブランチを取ります。`sync` が無効な project では取りません。

- 更新するのはリモート追跡の ref だけです。作業ツリー・手元のブランチ・`FETCH_HEAD` は変えません。記帳や取り込みと重なったときは、その終わりを待ってから ref を進めます。
- 認証の入力は端末に求めません。1 回の上限は 60 秒です。認証が要るリモートでは、credential helper や ssh-agent など、入力の要らない方法を用意してください。
- 失敗しても TUI と通知は止めず、手元にある分で確かめ続けます。案内は、続けて失敗する間に stderr へ 1 回だけ出します。

`--interval` ごとに、監視の子プロセスで、attach 自身が読み込まれたパッケージの同じパスにある `package.json` の版とビルド時刻を起動時と比較します。作業ツリーの `node_modules` や `PATH` にある別の install は探しません。同じ版番号で `dist` を作り直した場合も検出し、新しい版の監視を起動し直します。中継と会話は続け、既読カーソルと通知済みの記録を保持します。インストールやビルドの途中でファイルを読めない場合は次の間隔で再確認します。更新後、待ち受けに次のような通知を 1 回入れます。

```text
[specdojo] specdojo 0.18.0 → 0.19.0（同じ版番号ならビルド更新）。監視を更新しました。本文（agent の指示）は会話を始め直すまで古いままです。
```

既定では agent を起動し直しません。`--restart-on-update` を付けたときだけ、待ち受けを続けて 2 回確認してから agent を終了し、同じ引数に `--continue` を加えて起動し直します。通知は再起動後の待ち受けに届けます。このオプションは Claude・OpenCode に対応し、ほかの provider では起動前に終了コード 1 で止まります。処理中・入力中・承認確認中は起動し直しません。`--no-notify`、未対応の画面、PTY を使えない環境では更新の監視と再起動も行いません。

`claude` では、利用上限の表示とリセットの時刻を画面から読み、上限の間は通知を止めます。リセットから 2 分たっても待ち受けのまま止まっているときだけ、次の 1 行を 1 回入れ、その後にたまった変化を 1 回の通知で知らせます。

```text
[specdojo] 利用上限がリセットされました。承認済みの範囲の作業を続けてください。
```

Claude Code には、リセットの後に自分で続ける標準の自動継続（<https://code.claude.com/docs/en/interactive-mode.md#wait-for-a-usage-limit-to-reset>）があり、そちらを優先します。合図は、24 時間より先のリセットや PC のスリープなどで標準の自動継続が働かなかったときの補いです。次のときは合図を入れません。

- すでに再開している。標準の自動継続が待っている表示が出ている。
- 入力中か、書きかけの入力がある。承認の確認や選択の画面（上限のときに開く選択のメニューを含む）が出ている。
- リセットの時刻を読み取れない。この場合は、利用者が操作するか上限の表示が消えるまで通知も止めます。
- 利用者が標準の自動継続を取り消した表示が出ている。
- 利用者の入力がないまま、合図を 3 回入れた。利用者が入力すると数え直します。

合図だけを止めるには `--no-resume-after-limit` を付けます。上限の間に通知を止める動きは残ります。

待ち受けの見分け方は、入力中でない・出力が静か・画面が待ち受けの 3 つで、画面の型があるのは `claude`・`codex`・`opencode` です。型の無いプロバイダー（`antigravity`・`copilot`）は PTY で包んで起動しますが注入せず、起動のときに stderr へ 1 行出します。`node-pty` を読めないときと、標準入出力が端末でないときは、stderr に理由（`node-pty` を読めないときは直し方も）を出して `orchestrator launch` と同じ起動に切り替えます。端末の大きさ（`SIGWINCH`）・`SIGTERM`・`SIGHUP`・終了コードの扱いは `orchestrator launch` と同じです。監視が失敗しても TUI は止めず、stderr に 1 行出して通知だけを止めます。設計は [[specdojo:coordinator-orchestrator-guide|統括オーケストレーター設計ガイド]] の「register の変化の通知」を参照してください。

`orchestrator night` は `autopilot: approved` の付いた `open` todo・issue だけを夜間 queue として実行します。

```bash
specdojo orchestrator night --project prj-0001 \
  --max-items 10 --parallel 2 --max-consecutive-failures 2 \
  --on-rate-limit fallback --fallback-executor-by codex-executor
```

各 wave は worktree と post-review を必須にし、成功は close、未完了は `waiting` にします。`--max-items` は一晩の件数、`--parallel` は wave の同時数、`--max-consecutive-failures` は次の wave を止める閾値です。`--on-rate-limit fallback` では fallback executor の指定が必須です。失敗を含む朝報告を保存できた場合は部分成功を表す終了コード 2、コマンド自体の異常は 1 を返します。

`orchestrator integration-tests` は統合テストの全件（`npm run test:integration`）を固定の引数で流し、結果を `execution/reports/nightly-integration-tests/` の朝報告 1 文書へ残します。親の検証の `test-integration` は変えたファイルに関係するテストだけを流すため、その取りこぼしを毎晩 1 回の全件実行で補います。報告には成功・失敗の件数と、失敗したテストのファイル・名前・メッセージの要約を表で残します。Vitest の JSON 報告を読めない場合は出力の末尾を残します。全件成功は終了コード 0、失敗・異常は 1 を返します。`--repo <name>` を付けると、`projects.<id>.repos` で宣言したそのリポジトリで全件を流し、朝報告に対象のリポジトリを書きます。報告の置き場所はプロジェクト側のままです。宣言していない名前は誤りにします。

```bash
specdojo orchestrator integration-tests --project prj-0001
# プロジェクトリポジトリと分けた本体のテストを流す
specdojo orchestrator integration-tests --project prj-0001 --repo cli
```

`orchestrator watch-scan` は、止まったものを見つけて理由の種類に分け、見張りのイベントの記録と朝報告に残します。exec-defaults の `watch.remedies` で手当てを選んだ種類（使用量の上限・負荷による時間切れ・統合先の同期）だけ、再開のコマンドを切り離して 1 件起動します。既定は手を打たず、commit はしません。見る対象・分け方・記録の項目・報告の形は [[specdojo:exec-watch-guide|実行の見張りガイド]] の「止まった実行を見張る」、手当ては同じガイドの「止まった実行に手当てを打つ」、見張りの対象外の見分け方と停止・再開は「立ち上げたままのオーケストレーターと共存する」に従います。見張りの対象外には記録も手当ても行いません。見張りは exec の実行ロックを取らないため、実行中の run を待たずに動きます。別の run が実行ロックを持つ間は手当てを次の回に回します。

`watch.diagnosis.by` を設定すると、判断が要る止まりの診断 agent を 1 件起動し、playbook と理由を渡して、案を朝報告へ転記します。既定では起動しません。回数と時間には上限があり、失敗しても見張りと報告は続きます。権限の準備と設定は [[specdojo:exec-config-guide|exec設定ガイド]] の「判断が要る止まりの診断」、記録は [[specdojo:exec-watch-guide|実行の見張りガイド]] の「判断が要る止まりの診断案」を参照してください。

```bash
specdojo orchestrator watch-scan --project prj-0001
specdojo orchestrator watch-scan --project prj-0001 --stale-after 3h --dry-run
```

| オプション                 | 内容                                                                                                                                                  |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--stale-after <duration>` | 実行ロックがないとき、更新がこれより古い `doing`・`in-progress`・`running` を中断と見なす。`<正の整数><m\|h\|d>`。既定は `2h`                         |
| `--if-busy <policy>`       | 別の run が実行ロックを持っているとき。`scan`（既定）は読み取りと記録を続け、`skip` は何もせず `[watch-scan] skipped: exec busy` を出して次の回に回す |
| `--exec-defaults <path>`   | 手当ての設定を読む exec-defaults。既定は `.specdojo/exec-defaults.yaml`                                                                               |
| `--no-remedy`              | 設定があっても決まった手当てを起動しない。診断は別に制御する                                                                                          |
| `--no-diagnosis`           | `watch.diagnosis.by` があっても診断 agent を起動しない。過去の診断案は報告に引き継ぐ                                                                  |
| `--dry-run`                | 記録と報告を書かず、手当て・診断 agent も起動せずに、足す行・起動する手当て・件数だけを表示する                                                       |

読めなかった記録は警告として標準エラー出力と報告に残し、ほかの対象の見張りは続けます。成功は終了コード 0、コマンド自体の異常は 1 を返します。見張りを止めているときと、`--if-busy skip` で別の run がロックを持っているときは、記録も手当てもせずに終わります。routine から起動したときは終了コード 75 を返し、busy の回は routine が次の回に流し直します。

`orchestrator watch-pause` と `orchestrator watch-resume` は、見張りをプロジェクト全体で、または `--id` に指定した対象ごとに止め・再開します。対象ごとの停止が、手で付ける「見張りの対象外」の印です。印は `execution/watch/watch-control.json` に置き、止めた・再開したことを見張りの記録へ `paused`・`resumed` の行として残します。既に止めている対象を止める、止めていない対象を再開するときは何もしません。`orchestrator watch-status` は、全体の停止と対象外の印を表示します。

```bash
specdojo orchestrator watch-pause --project prj-0001 --reason "feature を統合する"
specdojo orchestrator watch-pause --project prj-0001 --id PJR-XXXX --reason "型のメニューを手で直す"
specdojo orchestrator watch-resume --project prj-0001 --id PJR-XXXX
specdojo orchestrator watch-status --project prj-0001
```

| オプション        | 内容                                                                                |
| ----------------- | ----------------------------------------------------------------------------------- |
| `--id <ids>`      | 対象のタスク・register 項目・列の ID（繰り返しか `,` 区切り）。省略すると見張り全体 |
| `--by <actor>`    | 止める・再開する主体。名簿の人と agent、予約 actor。既定は `specdojo-orchestrator`  |
| `--reason <text>` | 理由。印と記録に残す                                                                |

`orchestrator brief` は、オーケストレーターが起動時に読む、プロジェクトの段階と注意と勧める次の一手を返します。設定・統合ブランチ・登録簿・handoff・受信箱・移行のお知らせ・配った写し・手元の設定を読むだけで、ファイル・ブランチ・`register changes` のカーソルを変えません。設定が読めないとき（外した `register_sync` が残るなど）も止まらず、段階 0 と誤りの注意を返して終了コード 0 で終わります。対象の project は `--project`・`SPECDOJO_PROJECT`・設定の `current_project`・設定の先頭の順に決めます。

```bash
specdojo orchestrator brief --project prj-0001
specdojo orchestrator brief --project prj-0001 --format json
```

| オプション              | 内容                                      |
| ----------------------- | ----------------------------------------- |
| `--project <id>`        | 対象の project                            |
| `--format <text\|json>` | 出力の形。既定は `text`（人が読む行の形） |

段階は次の 4 つで、上から順に最初に当たるものを返します。

| 番号 | `key`            | 当たる条件                                                                                                         | 次の一手                                                                            |
| ---- | ---------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| 0    | `unconfigured`   | 設定ファイルが無い、`projects` が空、設定が読めない、指定した project が設定に無い                                 | `init`（project の ID と名前を聞く）、`doctor`（読めないとき）、`project list` など |
| 1    | `no-branch`      | 対象 project の統合ブランチ（`integration_branch`、既定 `project/<id>/develop`）がローカルにもリモート追跡にも無い | `git branch <統合ブランチ>`                                                         |
| 2    | `empty-register` | 登録簿に項目が 1 件も無い（`project_register_path` が無い・登録簿のディレクトリが無い場合を含む）                  | `register scaffold`、作ってあれば最初の項目の `register add`                        |
| 3    | `operating`      | 上のどれでもない                                                                                                   | 注意の先頭のコマンド。注意が無ければ `register changes`                             |

注意は段階とは別に、次の順で並べ、それぞれに勧めるコマンドを 1 つ付けます。

| `kind`                  | 当たる条件                                                                                                 | 勧めるコマンド                                                             |
| ----------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `config-error`          | 設定（ローカル設定を含む）が検査で止まる                                                                   | `doctor`                                                                   |
| `missing-nickname`      | 手元の設定に `user.nickname` が無い                                                                        | `config set-user --nickname <nickname>`                                    |
| `open-handoff`          | `open` の handoff がある                                                                                   | 先頭の handoff の `register close`（読んだ後に受け取った主体で閉じる）     |
| `inbox`                 | 受信箱（`generated/pjr-inbox.md` と同じ判定）に未仕分けの項目がある                                        | `register build`                                                           |
| `notice`                | 対象 project に当てはまる移行のお知らせがある（お知らせごとに 1 件）                                       | `notice apply --dry-run`                                                   |
| `review`                | `review` の項目がある                                                                                      | 一覧のファイル（`<project_register_path>/generated/pjr-index.md`）         |
| `waiting`               | `waiting` の項目がある                                                                                     | `register build`                                                           |
| `distributed-files`     | 配った写しが入っている版の原本と違う（`doctor` の `distributed files` と同じ判定）                         | `update --files-only`（手を加えていない写しがあれば `--apply-unmodified`） |
| `missing-repo`          | `repos` に宣言したプロダクトのリポジトリの `path` が無い（リポジトリごとに 1 件）                          | `config show`                                                              |
| `missing-exec-settings` | agent の実行の設定（`run.exec_defaults`、既定 `.specdojo/exec-defaults.yaml`・`agent_members_path`）が無い | `init --exec --provider <name>`                                            |

`user.nickname` は、人の名簿（`members_path`）がまだ無い間は保存済みの値を使い、`missing-nickname` にしません。名簿が存在する場合は、人の nickname・別名と照合します。

`--format json` の形は `docs/specdojo/schemas/v1/orchestrator-brief.schema.yaml` が正本です。`version`（`1`）、`project`（対象の project、決まらなければ `null`）、`stage`（`number`・`key`・`label`）、`cautions`（`kind`・`message`・`command`、件数のある注意は `count`、項目を指す注意は `items` の `id`・`title`）、`next`（`source` が `stage` か `caution`、注意から選んだときは `kind`、`message`・`command`）を持ちます。

```json
{
  "version": 1,
  "project": "prj-0001",
  "stage": { "number": 3, "key": "operating", "label": "operating" },
  "cautions": [
    {
      "kind": "open-handoff",
      "message": "1 open handoff(s) to read and close: PJR-XXXX",
      "command": "npx specdojo register close --project prj-0001 --id PJR-XXXX --by indie",
      "count": 1,
      "items": [{ "id": "PJR-XXXX", "title": "オーケストレーターの引き継ぎ" }]
    }
  ],
  "next": {
    "source": "caution",
    "kind": "open-handoff",
    "message": "1 open handoff(s) to read and close: PJR-XXXX",
    "command": "npx specdojo register close --project prj-0001 --id PJR-XXXX --by indie"
  }
}
```

`orchestrator handoff` は、セッションや LLM を切り替えるときの引き継ぎを `handoff` の個票として起票します。「進行中」の章は、流している `exec queue` の列（`running`・`pending`）と前回の handoff の起票より後（handoff がなければ直近 24 時間）に止まった列、exec run のロックを持つ実行中の run、`in-progress`・`review`・`waiting` の register 項目から組み立てます。それより前に止まった列は件数だけを 1 行で示します。「判断待ち」の章には、開いている `question` と `waiting` の項目への参照を入れます。引き継ぎ元と先・有効な承認の範囲・注意点の章は `_TODO_` のまま残すため、起票した後に手で書きます。

```bash
specdojo orchestrator handoff --project prj-0001 --dry-run
specdojo orchestrator handoff --project prj-0001 --by specdojo-orchestrator --commit
```

| オプション                | 内容                                                                                            |
| ------------------------- | ----------------------------------------------------------------------------------------------- |
| `--id <id>`               | 個票の ID。省略時はコマンドが採番する。`--dry-run` で示した ID を本番の起票に使う場合に指定する |
| `--title <title>`         | 題。省略時は `オーケストレーターの引き継ぎ（YYYY-MM-DD HH:MM UTC）`                             |
| `--topic <topic>`         | 個票ファイル名の論点部分。省略時は `orchestrator-handoff-YYYYMMDD-HHMM`（UTC）                  |
| `--owner <owner>`         | 担当                                                                                            |
| `--priority <priority>`   | 優先度。既定は `medium`                                                                         |
| `--by <actor>`            | event に記録する actor                                                                          |
| `--reason <text>`         | event の理由                                                                                    |
| `--dry-run`               | 書き込まずに個票の中身を表示する                                                                |
| `--commit`                | `register add --commit` と同じく、register lifecycle 枠内で起票・再生成・commit する            |
| `-m, --message <message>` | `--commit` の commit メッセージを上書きする（繰り返し可）                                       |

起票は `register add --type handoff` に組み立てた章を `--section` / `--section-file` で渡して行うため、event・生成ビュー・commit の扱いは `register add` と同じです。ID はコマンドが 1 回だけ決めて `--id` で渡すため、`--dry-run` でも個票と event のファイル名は同じ ID を示します。開いている（受け取り待ちの）handoff がほかにあるときは、その ID と題を標準エラー出力に示してから起票します。受け取った側は、読んだ後に受け取った主体を `--by` にして `register close` します。

`orchestrator inbox-triage` は、受信箱（`generated/pjr-inbox.md` と同じ判定の、よその project から来た未仕分けの `open` の項目）について、受け手のオーケストレーターの agent を非対話で起こし、仕分けだけを記帳します。agent は読み取り専用で、個票を標準入力で受け取り、仕分けの案を `<inbox-triage>` の JSON で標準出力に返します。コマンドは案のうち question・handoff の起票（各 3 件まで、`register add --from <項目> --commit`）と優先度の案（`register triage --commit`）だけを記帳します。autopilot・状態遷移・`priority`・成果物や `src` の変更・コマンドの実行・知らない操作を含む案は、その項目ごと拒否します。agent の実行中に作業ツリーのファイルが変わったときは、何も記帳せずに残りの項目も止めます。判定と記録の詳細は [[specdojo:register-operation-guide|登録簿運用ガイド]] の「よその project から来た項目を仕分ける（受信箱）」を参照してください。

```bash
specdojo orchestrator inbox-triage --project prj-0001 --dry-run
specdojo orchestrator inbox-triage --project prj-0001 --by <review-agent> --max-items 3
```

| オプション               | 内容                                                                                    |
| ------------------------ | --------------------------------------------------------------------------------------- |
| `--by <nickname>`        | 仕分けの案を出す agent。名簿の読み取り専用の agent（`mode: review`）に限る              |
| `--max-items <n>`        | 1 回に仕分ける件数の上限（1〜20）。既定は 3。受信箱の古い順に選ぶ                       |
| `--timeout-seconds <n>`  | agent 1 回の時間の上限（1〜3600 秒）。既定は 600                                        |
| `--exec-defaults <path>` | agent の起動コマンド（`command_template`）を読む exec-defaults                          |
| `--dry-run`              | agent を起こさず、今回仕分ける項目だけを表示する。`--by` を付けると名簿と起動も確かめる |

すべて仕分けたときは終了コード 0、拒否・失敗した項目があるときは 2、コマンド自体の異常は 1 を返します。拒否・失敗した項目は受信箱に残ります。別の仕分けが走っている間は何もせずに終わります。routine の例は配布物の `templates/routines/rtn-orchestrator-inbox-triage.yaml`（`action.kind: specdojo`、既定 `enabled: false`）です。

`orchestrator integration-tests` を定期に流すときは、`task.steps` でこのコマンドを呼ぶ Job を定義し、routine から起動します。任意のシェルのコマンドを流せる routine の action は用意していません。ロック待ちの上限（`task.lock_wait_seconds`）は [[specdojo:job-definition-standard|Job定義標準]]、routine の書き方は [[specdojo:routine-operation-guide|routine運用ガイド]] を参照してください。

Job worktree 内から起動しても、子 run の worktree は主の作業ツリーから起動した場合と同じ場所へ作られます。子の plan・result・実行記録は Job のブランチへ統合されます。Job の worktree 再起動用の内部印と Git の repository 固有環境変数は子の処理へ引き継がれません。配置の指定方法は [[specdojo:exec-worktree-guide|exec worktree運用ガイド]] を参照してください。

## 16. devcontainer

`devcontainer` は、利用リポジトリの `.devcontainer/` 環境を構築するためのサブコマンドです。VS Code Dev Container などで、オーケストレーターを起動するための分離されたコンテナ環境を生成します。

| コマンド                   | 用途                                                                    |
| -------------------------- | ----------------------------------------------------------------------- |
| `devcontainer scaffold`    | `.devcontainer/` の設定ファイル群を生成する                             |
| `devcontainer host-script` | ホストから tmux へ接続するスクリプト本体を `.specdojo/host/` に書き出す |

`devcontainer scaffold` は、指定された provider の CLI と、要求された追加機能を組み込んだ `devcontainer.json` と `post-create.sh` を生成します。あわせて、常時稼働ホストへの接続と tmux セッション維持のためのサンプルスクリプト（`.devcontainer/remote-host/specdojo-tmux.sh.sample`）と接続元 SSH 設定サンプル（`.devcontainer/remote-host/ssh-config.sample`）も生成します。provider は `claude`、`codex`、`opencode`、`antigravity` を指定できます。`--editor emacs` / `--editor vim` を指定した場合は、それぞれ Emacs 用の `emacs/init.el` / Vim 用の `vim/vimrc` も生成します。Dev Container は任意の実行環境であり、既存の Node.js 環境を置き換える必須手順ではありません。

主要オプション:

| オプション                | 用途                                                          |
| ------------------------- | ------------------------------------------------------------- |
| `--preset <name>`         | `minimal` / `recommended` / `full` の構成をまとめて適用する。 |
| `--provider <names>`      | `claude,codex` のようにカンマ区切りで provider を指定する。   |
| `--editor <names>`        | `emacs,vim` のようにエディタと初期設定を追加する。            |
| `--ollama`                | Ollama への接続設定（環境変数）を追加する。                   |
| `--cron`                  | cron をインストールし、起動時にサービスを開始する。           |
| `--tmux`                  | tmux をインストールする。                                     |
| `--workspace-name <name>` | Dev Container 内で使う親ディレクトリ名を上書きする。          |
| `--force`                 | `.devcontainer/` が既に存在する場合に上書きする。             |
| `--dry-run`               | 実際にファイルを作成せず、作成予定のファイルを表示する。      |

preset の違いは次のとおりです。preset は provider とは別に選び、個別の `--ollama`・`--cron`・`--tmux`・`--editor` を追加指定できます。

| preset        | 内容                                                                                                                                                 |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `minimal`     | 選んだ provider の CLI と SpecDojo の動作に必要な最小構成。preset を省略した場合と同じ。                                                             |
| `recommended` | `minimal` に `gh`、Emacs、Vim、tmux、文書作業向けの VS Code 拡張・設定を追加する。                                                                   |
| `full`        | `recommended` に ripgrep、fd、fzf、yq、shellcheck、shfmt、Ollama 接続、cron を追加する。fd は `fd-find` package から `fd` コマンドとして利用できる。 |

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

`.devcontainer/` が既に存在する場合は何も書き込まず、置き換える場合だけ `--force` を指定します。上書き前や初回生成前は `--dry-run` で対象ファイルを確認してください。生成設定は provider の設定ディレクトリを名前付きボリュームへ保存してコンテナ再作成後も利用できるようにし、ホストの認証情報・秘密鍵・`.env` を直接マウントしません。認証は生成したコンテナ内で利用者が必要なときに行い、自動ログインはしません。

生成する `devcontainer.json` は、利用リポジトリの親ディレクトリを `/workspaces/<親名>` へマウントします。親ディレクトリ内のほかのファイルもコンテナから見えるため、コンテナへ公開しないファイルは同じ親ディレクトリに置かないでください。親名に使えるのは英数字・`.`・`_`・`-` だけで、ほかの文字を含む場合はエラーにします。その場合は `--workspace-name <name>` で有効な名前を指定します（`specdojo init --devcontainer` でも同じ）。マウントの理由、`safe.directory` と `shutdownAction` の設定、親名を変えて作り直すときの注意は、[[specdojo:remote-host-development-guide|常時稼働ホスト運用ガイド]] の「Dev Container を生成する（任意）」を参照してください。

`codex` provider を指定した場合だけ、生成する `devcontainer.json` の `runArgs` に `--security-opt=seccomp=unconfined` を追加します。Docker の既定 seccomp profile は Codex 同梱の bubblewrap が sandbox 作成時に使う user namespace の作成を拒否するためです。この設定は devcontainer 全体の syscall filter を無効にしてコンテナの隔離を弱めますが、追加の Linux capability は付与せず、Docker が保護する `/proc` や `/sys` の system path も公開しません。`--security-opt=systempaths=unconfined` は保護範囲をさらに広げるため使用しません。

また、ベースイメージ `mcr.microsoft.com/devcontainers/typescript-node:22` にはシステムの bubblewrap が含まれています。Codex は PATH 上の `bwrap` を同梱版より優先しますが、システム版では Docker が保護する `/proc` の mount に失敗したときに Codex の回避処理が働かず、sandbox を開始できません（`bwrap: Can't mount proc on /proc: Operation not permitted` で止まります。システム版のエラー文が Codex の想定する `/newroot/proc` と異なるためです）。このため `codex` provider の post-create 処理は、`bubblewrap` package が導入済みの場合に限って削除し、Codex 同梱の bwrap を使わせます。削除に失敗した場合は警告を表示して残りの post-create 処理を続けます。

Codex 自身の sandbox は引き続き使用し、`workspace-write` で許可範囲外への書き込みが拒否されることを確認してください。`codex` 以外の provider だけを指定した場合は、bubblewrap の削除処理と `runArgs` を追加せず、Docker の既定 seccomp profile を維持します。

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
| OpenCode の設定               | `/home/node/.config/opencode`      | `<repository>-specdojo-opencode`      | `opencode` provider    |
| OpenCode の認証・アプリデータ | `/home/node/.local/share/opencode` | `<repository>-specdojo-opencode-data` | `opencode` provider    |
| Antigravity の設定            | `/home/node/.config/antigravity`   | `<repository>-specdojo-antigravity`   | `antigravity` provider |
| Antigravity の設定・認証      | `/home/node/.gemini`               | `<repository>-specdojo-gemini`        | `antigravity` provider |

OpenCode の API key は `/home/node/.local/share/opencode/auth.json` に入り、設定とは別の `opencode-data` volume に残ります。`post-create.sh` は mount 先をコンテナユーザーが読み書きできる所有者へ整えます。Git 設定は volume 内の global config から、Dev Containers がホストからコピーした `~/.gitconfig` を include しますが、ホスト上のファイル自体を mount しません。

エディタや shell の個人設定は既定では scaffold の出力へ埋め込みません。VS Code の Dev Containers を実行する側の User Settings に `dotfiles.repository`、必要に応じて `dotfiles.targetPath` と `dotfiles.installCommand` を設定すると、コンテナ作成時に dotfiles が自動導入されます。個人のリポジトリ URL は生成される `devcontainer.json` へ記録されません。

`--editor emacs` を指定すると、端末版 Emacs、ripgrep、TypeScript・Markdown・YAML・Bash 用の LSP サーバーと `.devcontainer/emacs/init.el` を追加します。初期設定は Emacs 組み込み機能だけを使い、`C-h` の後退、UTF-8、行番号、対応する括弧、端末マウス、作業ツリー外のバックアップ・自動保存、対応ファイルでの Eglot 自動接続を設定します。

post-create は、利用者の設定が無い場合だけ雛形を配置し、dotfiles などが先に置いた設定は上書きしません。Vim の雛形（`.devcontainer/vim/vimrc`）は、`~/.vimrc` と `~/.vim/vimrc` のどちらも無い場合だけ `~/.vimrc` へコピーします。Emacs の配置条件・配置先・既定値の変え方は [[specdojo:remote-host-development-guide|常時稼働ホスト運用ガイド]] の「Dev Container を生成する（任意）」を参照してください。コピー先を削除しない限り、再度 post-create を実行しても雛形の変更は反映されません。

`recommended` / `full` preset が追加する VS Code 拡張と、整形・schema の関連付けも同じ章を参照してください。`.vscode/extensions.json` の既存の recommendation は保持します。個別の `--editor`・`--tmux` と一緒に指定した場合は両方を重複なく適用します。

### 16.1. devcontainer host-script

`devcontainer host-script` は、常時稼働ホストから devcontainer 内の tmux セッションへ入るためのスクリプト本体（`.specdojo/host/devcontainer-tmux.sh`）をワークスペースへ書き出します。

```bash
npx specdojo devcontainer host-script
```

主要オプション:

| オプション  | 用途                                                     |
| ----------- | -------------------------------------------------------- |
| `--dry-run` | 実際にファイルを作成せず、作成予定のファイルを表示する。 |

スクリプトは実行権限（`0o755`）付きで書き出され、同じ版で複数回実行しても内容は変わりません。実行すると、ラベル `devcontainer.local_folder` が一致するコンテナを探して tmux へ入り、コンテナが無いときだけ `devcontainer up` を動かします。作業ディレクトリか実行ユーザーを求められないときは、原因を stderr に出力して終了します。対応 OS、ホスト側のラッパー、`SPECDOJO_NODE_BIN` の指定は [[specdojo:remote-host-development-guide|常時稼働ホスト運用ガイド]] の「Dev Container を生成する（任意）」を参照してください。

## 17. git

`specdojo git [--project <id>] -- <Git の引数>` は、commit・merge・add・rm・restore・checkout などを runner・register と同じ project の `exec-lifecycle` ロックで直列化します。競合時は取得まで待ち、Git の hook が終了してから解放します。標準入出力と終了コードは Git から引き継ぎます。`commit ... -- <pathspec>` が成功した後は、pre-commit の hook が整形して stage した対象のうち、作業ツリーが HEAD と一致するパスを index でも HEAD へ戻します（pathspec 付きの commit は一時 index で行われ、hook の stage は本来の index へ反映されないため）。

```bash
specdojo git --project prj-0001 -- add docs/
specdojo git --project prj-0001 -- commit -m "docs: update guide"
specdojo git --project prj-0001 -- merge feature/prj-0001/update-guide
specdojo git -- status --short
```

`push`・`send-pack`・`http-push`・`receive-pack` は、Git を起動する前にエラーで拒否します。`-C`・`-c`・`--config-env` などのグローバルオプションを前に置いても同じです。push には下記の `specdojo guarded-push` を使います。登録簿などの同期専用ブランチは引き続き専用コマンドに任せます。

実行できるのは明示的に許可した組み込みコマンドです。commit・merge などの上記の操作や、fetch・pull・branch・tag・stash・worktree などは引き続き利用できます。alias は内容によらず拒否し、未知のサブコマンド・外部の `git-*` コマンド・`--exec-path` による実行先の差し替えも拒否します。alias の連鎖やシェル alias からの push を防ぐため、`-c alias.publish=push publish` のような形も通りません。任意のコマンドを実行できる `bisect`・`submodule`・`for-each-repo` も許可対象外です。必要な処理は許可された組み込みコマンドを直接指定してください。

`status`・`log`・`diff`・`show` などの読み取りはロックも project 設定も不要です。index の任意更新を避けるため `GIT_OPTIONAL_LOCKS=0` を渡します。`--output` によるファイル出力、`-c` / `--config-env` を伴う呼び出しは書き込みとして扱います。追加依存はなく、既存の heartbeat 付きロックを使います。所有プロセスが落ちた場合、heartbeat が止まってから30秒で後続が取り直せます。

書き込みには `.specdojo/specdojo.config.json` が必要です。project の選択順は `--project` → `SPECDOJO_PROJECT` → `current_project` → `projects` の先頭です。Git の `-C`・`--git-dir`・`--work-tree` で指した先に設定があれば、その設定でロックの対象を解決します（同じリポジトリの worktree を指す使い方）。指した先に設定が無い場合（設定を持たないプロダクトリポジトリなど）は、コマンドを打った作業ツリーの設定とロックを使い、Git の操作だけを指した先で行います。プロダクトリポジトリを分けた構成では、プロジェクトリポジトリから `specdojo git --project <id> -- -C <プロダクトリポジトリ> add ...` のように実行します。bare repository と未知の Git グローバルオプションは実行前に拒否します。`.env` はロードせず、Git のリポジトリ固有環境変数は既存の隔離規約に従って除きます。

この拒否はコマンドの入口に対する制限です。許可した commit などから起動する hook、pager、外部 diff、通信 helper などの設定されたプログラムは隔離しません。それらの設定・実行権限は別途管理してください。

`specdojo git --all-projects --warn-unlocked` は、設定の `projects` 全件の実行中の run を調べます。`external_projects` と `SPECDOJO_PROJECT` による絞り込みは適用せず、`--project` との併用はできません。`--all-projects` は警告チェック専用です。

`specdojo git --project <id> --warn-unlocked` は pre-commit 用の警告チェックです。選択 project の primary / join run が実行中で、Git に渡された token が有効な lifecycle ロックと一致しない場合に警告します。commit は止めません。runner と `specdojo git` は保持中の token を Git 子プロセスへ渡すため警告対象になりません。新規の lefthook scaffold はこのチェックを含みます。既存リポジトリでは pre-commit への追加が必要です。生の Git コマンドや別 project のロックとは直列化されません。

### 17.1. guarded-push（範囲を守る push）

```bash
specdojo guarded-push --project prj-0001 --dry-run
# Tip: の SHA を approved_tip に控え、表示した範囲の承認後に実行
specdojo guarded-push --project prj-0001 --expect "$approved_tip"
# 宣言したプロダクトリポジトリ core の develop を送る
specdojo guarded-push --project prj-0001 --repo core --branch develop --dry-run
# core の統合ブランチ develop の先端を、宣言した公開用のブランチ site/next へ送る
specdojo guarded-push --project prj-0001 --repo core --branch site/next --dry-run
```

`--project <id>` は必須です。`--branch` の既定は現在のブランチ、`--remote` の既定は `origin` です。ローカルと送信先のブランチ名は同じで、project の統合ブランチ（`projects.<id>.integration_branch`、省略時は `project/<id>/develop`）または `feature/<id>/*` のみを通します。統合ブランチの名前は `develop` か `project/<id>/develop` に限り、設定がほかの名前なら送りません。main、`release/*`、`exec/*`、他 project、同期専用ブランチ、タグ、任意の refspec は拒否します。

`--repo <name>` は、`projects.<id>.repos` に宣言したプロダクトリポジトリのブランチを送ります。そのリポジトリの `repos[].integration_branch`（省略時は `develop`）、`feature/<id>/*`、`feature/<topic>`、`hotfix/*` を通し、`--branch` の既定はそのリポジトリの現在のブランチです。宣言していない名前は拒否します。ロックは `--project` の project のものを使います。ブランチの範囲の規範は [[specdojo:git-branching-standard|Git ブランチ運用標準]] の「対話型オーケストレーターの push の範囲」を参照してください。`--force`・`--force-with-lease`・`--all`・`--mirror`・`--delete` を含む任意の Git 引数は受け付けません。detached HEAD では `--branch` が必要です。

`--repo <name>` で `--branch` にそのリポジトリの `repos[].preview_branch`（例: `site/next`）を指定すると、公開用のブランチへの送信になります。送る元はローカルの統合ブランチの先端で、送り先は同じ remote の公開用のブランチです。リモートの公開用のブランチが統合ブランチの先端の祖先である fast-forward（まだ無ければ新規作成）だけを送り、巻き戻しや分岐は送りません。`--from <branch>` で送る元を明示できますが、統合ブランチ以外を指定すると止まります。`--from` は公開用のブランチへの送信でだけ使え、ほかの送信と `--repo` なしでは拒否します。`preview_branch` を宣言していないリポジトリ、宣言と違う名前、project のリポジトリ（`--repo` なし）では、公開用のブランチは範囲の外です。表示には送る元の行（`Source: <統合ブランチ> <commit>`）が加わり、`--expect` は送る元の先端と照合します。

送信前にブランチ・remote 名・commit の範囲・件数を表示します（`--repo` ではリポジトリ名も表示します）。送信先は指定 remote の push URL で、複数の push URL は拒否します。送信先の実際の先端を取得して fast-forward を検査し、追跡ブランチや upstream の設定には依存しません。送信先が新規なら、そのブランチからたどれる全 commit を件数として表示します。既存ブランチなら先端からの差分です。表示は実際の pack の転送件数ではありません。

`--dry-run` は同じ検査と表示だけを行い、push は起動しません。検査には remote への読み取りと先端の object の fetch を伴いますが、ローカルのブランチ・追跡 ref・`FETCH_HEAD` は更新しません。通常実行では、検査した commit ID を同名の ref 一つ（公開用のブランチへの送信では、その ref 一つ）へ送ります。remote の mirror・push refspec 設定に依存せず、タグの追随送信と submodule の push を無効にします。検査後に remote が競合する更新を受けた場合も、通常の Git の fast-forward 検査で止まります。

`--expect <sha>` は、送ってよいローカルの先端を固定する任意のオプションです。`--dry-run` の `Tip: <sha>` に出る完全な小文字の SHA（40 桁、SHA-256 リポジトリでは 64 桁）をそのまま渡します。短縮 SHA・ブランチ名・`HEAD` は受け付けません。ロック取得後に送信対象ブランチの先端と照合し、不一致なら push を起動せず終了コード 1 で止まり、指定値・現在の先端・両者の commit の対称差の件数（片方だけから到達できる commit 数）を表示します。指定 commit がローカルにない、または commit 以外の object なら、件数は算出不能と表示します。`--dry-run` と併用した場合も照合します。省略時は従来どおり実行時の先端を送ります。

承認後の実行では dry-run と同じ project・branch・remote に `--expect` を付けます。不一致で止まったら dry-run で範囲を再表示し、承認を得直します。照合した SHA を push に渡すため、照合後にローカルのブランチが動いても後続 commit は送りません。

検査から Git と hook の終了まで、`specdojo git`・runner と同じ project の `exec-lifecycle` ロックを保持します。exec と trial の executor・reporter には起動時に `SPECDOJO_AGENT_ROLE` を渡し、この変数が存在する呼び出しは Git 起動前に拒否します。環境変数を消す操作や改変した CLI まで隔離する仕組みではないため、executor の権限設定でもこの入口を拒否する必要があります。hook・通信 helper などの設定されたプログラムは信頼する境界に含まれます。

CLI は人の承認を代行しません。オーケストレーターでは、[[specdojo:orchestrator-operation-guide|オーケストレーター運用ガイド]] のとおり入口だけを毎回の承認対象にし、`git push` の deny を維持します。既存設定と指示の更新が承認・反映されるまでは、従来の push 禁止を維持してください。

## 18. update

`specdojo update` は、利用リポジトリの SpecDojo の版を上げ、上げた後の手直しを案内します。次の順に進めます。

1. `node_modules` に入っている `specdojo` の版と、上げる先の版を比べて示します。同じ版か、上げる先が古いとき、`--files-only` のときは版の更新を飛ばし、手順 5 から行います。
2. 上げる先の版のパッケージを一時ディレクトリへ取り出し、その `CHANGELOG.md` から、今の版より新しく上げる先の版までの節を古い順に示します。設定ファイル（`specdojo.config.json`・`exec-defaults.yaml`・`agent-members.yaml` など）に触れる行は、手で見直す点として別に示します。設定ファイルは書き換えません。
3. 上げる先の版の移行のお知らせのうち、古い版のうちに済ませるもの（`before_update: true`）が設定の project に当てはまるときは、新しい版を入れずに止まります（「入れる前の移行の確かめ」）。
4. lockfile（`pnpm-lock.yaml`・`yarn.lock`・`package-lock.json`）から package manager を決めて更新します。lockfile が無いときは npm を使います。`package.json` の版の指定の形（`^`・`~`・固定）は保ちます。`@specdojo/docs-lint`・`@specdojo/docs-site` は、`package.json` にあるときだけ同じ回で npm の `latest` へ上げます。
5. `config scaffold` で配ったファイル（skill・agent 定義・rules など）を、使っている provider の分だけ、上げる先の版の原本と比べます。あわせて、`init` と `config scaffold` が設定から生成して配る `lefthook.yml`・`.github/workflows/specdojo-checks.yml`・`.devcontainer/` 配下のファイル（`devcontainer.json`・`post-create.sh` など）と、lefthook と一緒に配る hook の入口のファイル（`tools/install-lefthook.mjs`・`tools/specdojo-pre-commit.mjs`・`tools/specdojo-pre-push.mjs`・`tools/specdojo-evidence-scan.mjs`）も、利用リポジトリの設定から上げる先の版で生成し直して（入口のファイルは原本を取り出して）比べます。違うファイルと、新しい版で増えたファイルが手直しの候補になります。
6. 上げる先の版の移行のお知らせのうち、設定の project に当てはまるものを示し（「移行のお知らせ（notice）」）、最後に更新の後にすべきことを `Next steps:` としてまとめて示します。

```bash
npx specdojo update --dry-run
npx specdojo update
npx specdojo update --to 0.10.0
npx specdojo update --to ../specdojo-0.10.0.tgz --no-interactive
npx specdojo update --files-only
npx specdojo update --files-only --apply-unmodified
```

`update` を持たない版（0.9.2 まで）が入っているリポジトリでは、`npx specdojo update` が `unknown command 'update'` で止まります。この版から上げる最初の 1 回は、`update` を持つ版を npx に取りに行かせて呼びます。2 回目からは `npx specdojo update` で呼べます。

```bash
npx specdojo@latest update
npx specdojo@<版> update
```

| オプション           | 用途                                                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `--to <spec>`        | 上げる先の版・範囲・tag、または tarball のパス。省くと npm の `latest`                                                   |
| `--dry-run`          | 何も書き換えず、実行するはずの更新のコマンドと手直しの候補を示す                                                         |
| `--no-interactive`   | 手直しを聞かず、候補と、配布物ごとの上書きコマンド（`config scaffold --provider <name> --force` など）の案内だけを出す   |
| `--files-only`       | 版を上げず、npm にも問い合わせず、入っている版の原本と配ったファイルだけを比べる。`--to` とは併用できない                |
| `--apply-unmodified` | 配ったまま手を加えていない写しは聞かずに更新する。手を加えた写しと由来の分からない写しは、これまでどおり聞くか一覧に出す |

- 手直しは候補ごとに、差分と関係する `CHANGELOG.md` の行を示し、`y`（適用する）・`n`（飛ばす）・`a`（残り全部に適用する）を聞きます。何も入力しないときは飛ばします。手を加えた写しは、そのことを示してから聞きます。
- stdin が TTY でないときと `--no-interactive` のときは、何も書き換えず一覧だけを出します。`--apply-unmodified` を付けたときだけ、手を加えていない写しを書き換えます。手を加えた写しを聞かずに上書きするオプションはありません。
- 前の版にもあったのに利用リポジトリに無いファイルと、配った写しの記録にあるのに無いファイルは、利用者が消したものとして候補にしません。
- `lefthook.yml`・workflow・`.devcontainer/` は、そのファイル（`.devcontainer/` は `devcontainer.json`）が利用リポジトリにあるときだけ比べます。原本のファイルが無く設定から生成するため、`.specdojo/specdojo.config.json` と既存のファイルから生成の条件（`lefthook.yml` の `--protect-main`、`.devcontainer/` の preset・provider・editor・tmux など）を読み取って、前の版と上げる先の版のそれぞれで生成し、今のファイルと比べます。配った写しの記録が無いときは、前の版の生成結果のままなら「手で直していない」、違えば「手で直した」として分け、手で直したものは尋ねても既定では上書きしません。
- 生成の条件を読み取れない配布物（設定ファイルが無い、`devcontainer.json` を読めないなど）は比べず、理由を付けて「比べなかった配布物」として示します。
- `.vscode/extensions.json` は利用者の内容と混ぜて書くため、比べません。
- tarball から入れると、`package.json` には版の範囲ではなく tarball のパスが記録されます。
- `git commit` と `git push` はしません。終わりに変わったファイルの一覧を示すので、確かめてから commit してください。
- `Next steps:` には、当てはまるものだけを並べます。版を上げたときはオーケストレーターと動いている `exec run`・`exec queue run`・routine を再起動すること、移行のお知らせが出たときは `notice apply` で todo として起票すること、手で見直す設定があるときはその見直し、配ったファイルの確かめの結果（更新した数、残した数と由来ごとの内訳）、比べなかった配布物があるときは手で比べることです。

### 18.1. 入れる前の移行の確かめ

移行のお知らせに `before_update: true` が付いていると、`update` は新しい版を入れる前にそのお知らせを評価します。上げる先の版でお知らせの版の範囲に入り（今の版では範囲の外）、設定の project に当てはまるときは、お知らせの説明・手順・確かめ方を project ごとに示し、何も入れずに終了コード 1 で止まります。`--dry-run` でも同じ所で止まります。

- 起票済みでも、当てはまる（移行を終えていない）間は止まります。手順を終えて当てはまらなくなると、もう一度の `npx specdojo update` が先へ進みます。
- 何も入れていないため、戻す作業は要りません。別の手段で既に新しい版を入れていたときに戻すコマンド（例: `npm install --save-dev specdojo@^0.18.0`）を、止まったときに示します。
- 設定が検査で止まるとき（`register_sync` が残っているなど）も、検査せずに読んだ設定で判定します。
- 確かめるのは、動いている `update` です。`before_update` を知らない版（0.18.0 まで）の `update` は確かめません。0.18.0 から上げるときは、`npx specdojo@0.19.0 update --dry-run` のように上げる先の版の `update` を npx で呼ぶと、入れる前に確かめられます。

| お知らせの ID                | `before_update` | 理由                                                                                                                             |
| ---------------------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `register-sync-removal-0-19` | `true`          | 古いブランチの記帳の取り込み（`register branch-push`・`register branch-merge`）は `register_sync` を読める 0.18.x でしかできない |
| `legacy-agent-settings-0-19` | 付けない        | 設定を `.specdojo/exec-defaults.yaml` へ移す作業は 0.19.0 を入れた後でもでき、`doctor` の `agent settings` の行が案内する        |
| `records-migration-0-15`     | 付けない        | 移行の道具（`migrate-records.js`）は新しい版に入っている                                                                         |

### 18.2. 配った写しの記録

`init`・`config scaffold`（`--provider`・`--lefthook`・`--github-actions`）・`devcontainer scaffold`・`update` は、配ったファイルのパスと中身の SHA-256 と配った版を `.specdojo/distributed-files.json` に記録します。記録はリポジトリに commit し、別の clone でも同じ判定になるようにします。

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

- 記録するのは、配ったファイルと、配る中身と同じ中身の既存のファイルだけです。配る中身と違う既存のファイルは、手を加えたかが分からないため記録しません。`.vscode/extensions.json` は利用者の内容と混ぜて書くため記録しません。
- `update` と `doctor` は、今の中身が記録のハッシュと同じなら「配ったまま手を加えていない写し」、違えば「手を加えた写し」とします。記録は、前の版の原本との比べ方より優先します。このため、同じ版のまま（`--files-only`）でも見分けられます。
- 記録の無いファイルは、これまでどおり、版を上げるときは前の版の原本と比べ、同じ版では由来の分からない写し（`unknown`）として扱います。記録の無い既存のリポジトリは、次の `update` で記録を作ります。上げる先の版と同じ中身の写しは上げる先の版で、前の版の原本のままと分かった写しは前の版で記録します。
- 中身が同じまま書き直しても、記録の版は最初に配った版のまま変えません。

### 18.3. 移行のお知らせ（notice）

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

| オプション              | 対象    | 用途                                                                                  |
| ----------------------- | ------- | ------------------------------------------------------------------------------------- |
| `--project <projectId>` | 両方    | 対象の project。`list` は省くと設定の全 project、`apply` は省くと `current_project`   |
| `--all`                 | `list`  | 起票済み・当てはまらない・版の範囲外のお知らせも状態とともに示す                      |
| `--id <noticeId>`       | `apply` | このお知らせだけを起票する（繰り返し可）                                              |
| `--dry-run`             | `apply` | 起票する個票と register のイベントを示し、何も書かない                                |
| `--commit` / `--by`     | `apply` | `register add` へ渡す（commit する、同期を使う project では専用ブランチへ push する） |

- お知らせの定義は、ID・題・対象の版の範囲（`versions.min` 以上、`versions.below` 未満）・当てはまるかの判定（`applies_when`）・すること（`steps`）・完了の確かめ方（`verification`）・起票する todo の題と完了条件の雛形（`todo`）からなります。
- 判定は宣言的な条件だけで書きます。`path_exists`・`path_missing`・`dir_has_files`（下のどこかにファイルが 1 つ以上ある）・`dir_has_direct_files`（直下にファイルがある）・`files_match`（名前の形に合うファイルがある。区切りごとの `*`・`?`・`[...]` と、任意の深さの `**`）・`config_key_present`・`config_key_missing`（設定の project の項目）を `all` か `any` で組みます。パスでは `{base_path}`・`{execution_path}`・`{project_register_path}`・`{project_id}` を project の値へ置き換えます。リポジトリの外を指すパスと symlink は辿りません。任意のコマンドを流す判定はありません。
- 起票した個票の「入力」に `` `notice:<id>` `` の印を残します。この印が登録簿の個票（同期を使う project ではローカルの同期ブランチと、`git fetch` で取り込んだその追跡ブランチの登録簿も）にあるお知らせは、起票済みとして示さず、2 回は起票しません。判定に当てはまらなくなった（移行を終えた）お知らせも示しません。
- 起票は `register add --batch` の 1 回の記帳で行い、概要・完了条件（`todo.done_criteria` と `verification`）・作業内容の表（`steps`）を埋めます。
- 設定が読み込みで止まるとき（0.19.0 で廃止した `register_sync` が残っているなど）も、`notice list` と `doctor` は検証前の設定でお知らせを判定して示し、続けて読み込みのエラー（原因と直し方）を出して終了コード 1 で終わります。`notice apply` は設定を読めないと起票できないため、先に設定を直します。

- `before_update: true` のお知らせは、`update` が新しい版を入れる前にも評価します（本書の「入れる前の移行の確かめ」）。

| お知らせの ID                | 版        | 当てはまる条件                                                                                                                                                                                                                                 | すること                                                                                                                                                                                                                                                                                        |
| ---------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `records-migration-0-15`     | 0.15.0 〜 | 0.10 の形（`exec/plans`・`results`・`evidence`）か 0.14 の形（項目 ID を繰り返す run・項目 ID をそのまま名前にした run、`JBR-` の Job の run、直下の event、`jobs/runs`、昔の名前の reports・routines・stops・watch、古い trials）の記録がある | 全員の CLI の版をそろえ、`node node_modules/specdojo/dist/migrations/migrate-records.js --project <id> --dry-run` から移す。段ごとに移して stage し、commit はしない。exec-events の専用ブランチを有効にした project では、`events` 段だけを専用ブランチの worktree で流す（`deferred` の手順） |
| `register-sync-removal-0-19` | 0.19.0 〜 | 設定の project に `register_sync` がある                                                                                                                                                                                                       | 0.18.0 に戻し、全 clone で `register branch-push` を流して公開してから `register branch-merge` で統合ブランチへ取り込む。`sync` の 2 本を統合ブランチから作り、設定を `sync` に書き換えてから 0.19.0 に上げる                                                                                   |
| `legacy-agent-settings-0-19` | 0.19.0 〜 | `.specdojo/exec-agent.yaml` がある                                                                                                                                                                                                             | 値を `.specdojo/exec-defaults.yaml` へ移して古いファイルを消す。`exec-strategy-*.yaml` の `rate_limit_policy` は `doctor` の `agent settings` の行に従う                                                                                                                                        |

## 19. test-docs

`test-docs`（experimental）は、人が書く契約一覧（`cbt-contracts`）と導通テストの道筋の表（`cbt-smoke`）を、テストの収集一覧・実行レポートと突き合わせ、CI の派生レポートを作ります。対象の型は [[specdojo:cbt-policy-rulebook|テスト方針（Contract-Based Testing）作成ルール]] から辿れます。

| コマンド   | 役割                                                             | 流す時                             |
| ---------- | ---------------------------------------------------------------- | ---------------------------------- |
| `collect`  | 流すべきテストの一覧（収集一覧）を、道具によらない JSON に集める | テストの前。テストと同じ commit で |
| `stamp`    | レポートごとに、何をどこで流したか（実行の記録）を JSON に残す   | テストの直後。失敗したときも       |
| `generate` | 契約・道筋・要求と収集一覧・結果を突き合わせ、レポートを書く     | すべての記録がそろった後           |

### 19.1. test-docs generate

```bash
npx specdojo test-docs generate --config test-docs.yaml --commit "$(git rev-parse HEAD)"
npx specdojo test-docs generate --config test-docs.yaml --check
```

| オプション          | 用途                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------- |
| `--config <path>`   | 設定（YAML）。設定の中のパスは、現在のディレクトリからの相対パスで書く                         |
| `--commit <sha>`    | 収集一覧とすべての実行の記録が、この commit（省略しない形）のものであることを確かめる          |
| `--check`           | 書き込まず、作り直した内容と今の出力を比べる。違えば `outdated` と示す                         |
| `--fail-on <kinds>` | 終了コード 1 にする診断の種別をカンマで並べる。既定は下の表のとおり。`none` で診断では止めない |

設定は、最上位に `kind: cbt-report` を書きます。`kind` のない設定は、非推奨の旧形式として扱います（「旧形式の設定」）。

```yaml
kind: cbt-report
version: 1
contracts: docs/ja/product/cbt-contracts.md
smoke: docs/ja/product/cbt-smoke.md
documents: [docs/ja/product/]
requirements:
  - path: docs/ja/product/bac-checkout.md
test_files: ["tests/**/*.test.ts"]
inventories:
  - path: reports/inventory/vitest.json
suites:
  - name: own
    stage: 自分の契約のテスト
    environments: [ci]
    runs: reports/own/
  - name: scenario-release
    stage: シナリオの契約のテスト
    frequency: リリース前
    in_scope: false
  - name: consistency
    stage: 契約の整合
    evidence: external
  - name: smoke
    stage: 導通テスト
    environments: [store]
    runs: reports/smoke/
manual_records: records/manual-tests/
internal_tests: tests/internal/
out_dir: reports/cbt/
```

| 項目                       | 内容                                                                                                                                                                         |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `contracts`・`smoke`       | 契約一覧と導通テストの文書。`smoke` は、段が `導通テスト` の `suites` がなければ省ける                                                                                       |
| `documents`                | 正本の文書 ID が存在するかを調べる範囲（ファイルかディレクトリ）                                                                                                             |
| `requirements`             | 要求文書。`path` のほかに `id`（tag に書く短縮 ID）と `item_pattern`（項目 ID の形の正規表現。`SAC-PERF-01` のような形で要る）を書ける。母集団は契約一覧の「概要」の表に書く |
| `test_files`               | 全テストの範囲（glob）。合うのに収集一覧にないファイルを見つける                                                                                                             |
| `inventories`              | `collect` が書いた収集一覧                                                                                                                                                   |
| `suites[].stage`           | 契約一覧の「段」の括弧の前。括弧の中は `frequency` に書く。段と頻度が同じ `suites` は 1 つだけ置ける                                                                         |
| `suites[].environments`    | 結果をそろえる環境。1 つでも記録がなければ検査不能にする                                                                                                                     |
| `suites[].runs`            | `stamp` が書いた実行の記録を読むディレクトリ                                                                                                                                 |
| `suites[].in_scope: false` | この run で流さない段。行は「この run の対象外」と示す                                                                                                                       |
| `suites[].evidence`        | 型検査など、テストでない検査で確かめる段は `external` と書く。行は「別の検査」と示す                                                                                         |
| `manual_records`           | 人が行うテストの記録の置き場。ここを置き場とする契約の行は、記録のファイル 1 つを指す                                                                                        |
| `internal_tests`           | 照合の外に置く、内部の部品のテストの置き場                                                                                                                                   |
| `out_dir`                  | 出力先。Git で管理しない（`.gitignore` に入れる）                                                                                                                            |

`out_dir` に次の 2 ファイルを書きます。同じ名前で、このコマンドの出力でないファイルがあれば、上書きせずに検査不能とします。

- `cbt-report.json`: 正の出力。形は `docs/specdojo/schemas/v1/cbt-report.schema.yaml` を正本とします。
- `cbt-report.md`: JSON の内容だけから描いた表示です。
- 生成日時・絶対パス・失敗の文面は入れません。テスト名は収集一覧のとおりに載るため、表駆動のテストの名前には、出してはならない値を入れないでください。

標準出力には、診断に続けて次の 3 行を示します。検査の成否とテストの結果は別のもので、テストの失敗は終了コードを変えません。

```text
output: unchanged (reports/cbt/cbt-report.json, reports/cbt/cbt-report.md)
check: pass (errors 0, warnings 1)
results: passed 12, failed 1, skipped 0, flaky 0, retry_unknown 0, not_run 0
```

| 終了コード | 意味                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------ |
| 0          | 検査に通った。テストの結果に失敗があっても 0                                               |
| 1          | `--fail-on` の種別に当たる診断がある、または `--check` で出力が古い                        |
| 2          | 検査不能（設定・表・入力の誤り、記録や分割の不足、commit や SHA-256 の違い）。何も書かない |

結果は、契約と道筋の行の、テストと環境の組ごとに示します。

| 結果            | 意味                                                                               |
| --------------- | ---------------------------------------------------------------------------------- |
| `passed`        | 1 回で通った                                                                       |
| `failed`        | 失敗した                                                                           |
| `skipped`       | 飛ばした                                                                           |
| `flaky`         | 道具の再実行か、CI のやり直しで通った。前の回の失敗は消さない                      |
| `retry_unknown` | 通ったが、収集一覧の `retry` が 1 以上で、JUnit XML からは再実行の有無が分からない |
| `not_run`       | 収集一覧にあるが、レポートに結果がない                                             |

- 行の `all_passed` は、正本が確定し、テストが 1 件以上あり、対象のすべての環境で `passed` のときだけ真です。関門の合否は、この値だけでなくテスト方針の条件で決めます。
- 同じファイルに、テストに結べない失敗（ファイルや `beforeAll`・`afterAll` の失敗など）があれば、テストがすべて通っていても `all_passed` を偽にし、`unbound_failure_files` にファイルを示します。
- 人が行うテストの記録は「記録あり」「記録なし」だけを示します。記録の中の合否は読まず（JSON の `result_read` は常に `false`）、合格に数えません。
- 件数には、どの行にも結ばれないテスト（`internal_tests` のテストなど）は入りません。

診断の種別は次のとおりです。

| 種別                   | 検出するもの                                                                          | 既定で失敗 |
| ---------------------- | ------------------------------------------------------------------------------------- | ---------- |
| `unknown-source`       | 契約の正本の文書 ID が `documents` にない（正本が `_UNDECIDED_` の行を除く）          | ○          |
| `unknown-id`           | 書式に合わない、または存在しない要求を指す tag・正本                                  | ○          |
| `contract-untested`    | 収集一覧にテストがない契約、記録がない人が確かめる契約                                | ○          |
| `journey-untested`     | 収集一覧にテストがない道筋                                                            | ○          |
| `unlisted-test`        | 照合先の表にない `describe`、`describe` の外のテスト、どの行も指さない記録            | ○          |
| `misplaced-test`       | `describe` は表にあるが、置き場が違うテスト                                           | ○          |
| `ambiguous-contract`   | 複数の行に当たる対応                                                                  | ○          |
| `journey-name-missing` | 最上位の `describe` の名前がない道筋の行                                              | ○          |
| `no-suite`             | 段と頻度がどの `suites` にも合わない行                                                | ○          |
| `duplicate-test`       | 同じファイル・project に、同じ名前のテストが 2 件以上ある                             | ○          |
| `duplicate-result`     | 同じ回・環境で、同じテストの結果が 2 つある                                           | ○          |
| `uncollected-file`     | `test_files` に合うが、収集一覧にないファイル                                         | ○          |
| `uncollected-test`     | レポートにあるが、収集一覧にないテスト（`beforeAll` などの失敗を含む）                | ○          |
| `missing-attempt`      | 同じ CI の run で、後の回の記録があるのに前の回の記録がない                           | ○          |
| `run-error`            | Playwright のレポート全体の `errors`、vitest の捕まえられなかった誤り。文面は出さない | ○          |
| `requirement-untested` | 母集団の要求に、シナリオの契約の行も tag を持つテストもない                           | ○          |
| `req-tag-misplaced`    | シナリオの契約でないテストに付いた要求の tag                                          | ○          |
| `req-tag-mismatch`     | tag の要求が、結んだ契約の行の正本と違う                                              | -          |
| `out-of-population`    | 存在するが母集団の外の要求を指す tag                                                  | -          |
| `undecided-source`     | 正本が `_UNDECIDED_` の行                                                             | -          |
| `requirement-unlisted` | 母集団の表に、母集団とも外すとも書かれていない要求の項目                              | -          |

- 入れ子の置き場（`tests/a/` と `tests/a/b/`）に同じ契約名の行があると、両方に当たるテストは `ambiguous-contract` になり、どちらの行にも結びません。内側の行にほかのテストがなければ、`contract-untested` も出ます。
- 道筋の行は、`frequency` のない `導通テスト` の `suites` とだけ結びます。
- `--check` は `--fail-on` の値と、文書のあるリポジトリの commit も比べます。出力を作ったときと同じ引数で、同じ版に対して流します。

### 19.2. test-docs collect

```bash
npx specdojo test-docs collect --tool vitest --output reports/inventory/vitest.json
npx playwright test --list --forbid-only --reporter=json > reports/playwright-list.json
npx specdojo test-docs collect --tool playwright --input reports/playwright-list.json \
  --output reports/inventory/playwright.json
```

| オプション               | 用途                                                                             |
| ------------------------ | -------------------------------------------------------------------------------- |
| `--tool <tool>`          | `vitest` か `playwright`。ほかの道具は、同じ形の JSON を自分で作る               |
| `--output <path>`        | 収集一覧の書き出し先。形は `docs/specdojo/schemas/v1/test-inventory.schema.yaml` |
| `--input <path>`         | Playwright の一覧の JSON（`playwright` のときだけ）                              |
| `--vitest-config <path>` | 既定でない vitest の設定（`vitest` のときだけ）                                  |

すべてのテストを集めます。絞り込み・分割・`.only`・読み込みの失敗があるとき、1 件も集まらないときは、終了コード 2 で止まり、何も書きません。

- vitest: テストは流しませんが、テストのファイル・setup・globalSetup を読み込みます。読み込むだけで外へ接続する処理を、そこに置かないでください。
- vitest で要求の tag を使うには、設定の `test.tags` に `{ name: "@req:bac-checkout:BAC-01" }` の形で、使う tag をすべて宣言します。宣言のない tag は、vitest の既定（`strictTags`）でエラーになります。
- Playwright: `--forbid-only` が必ず要ります。一覧の JSON には `test.only` の印が残らないため、付いていない出力は受け付けません。
- Playwright の一覧には commit が残りません。一覧の作成と `collect` は、同じ commit で続けて流します。
- 見分けられないもの: Playwright の設定ファイルに 1 つの正規表現で書いた `grep` と、`test.describe.configure` で変えた `retries` は、一覧の JSON に残りません。使わないでください。
- 再実行の回数は、設定ファイルの値だけを使います。`vitest run --retry=2` や `playwright test --retries=2` のようにコマンドの引数で上書きすると、収集一覧に残らず、再実行で通ったテストが `passed` に見えます。vitest は `retry` を 0 にすると `retry_unknown` が出ません。
- 収集一覧・レポート・実行の記録・`out_dir` は `.gitignore` に入れます。commit していないファイルがあると `dirty` が真になり、`generate` が検査不能にします。

### 19.3. test-docs stamp

```bash
npx specdojo test-docs stamp --suite own --environment ci \
  --report reports/own/junit-1.xml --format junit --started-at "$started" \
  --run-id "$GITHUB_RUN_ID" --attempt "$GITHUB_RUN_ATTEMPT" --output reports/own/run-1.json
```

| オプション                     | 用途                                                                                                                                        |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `--suite`・`--environment`     | 設定の `suites` の名前と環境                                                                                                                |
| `--report`・`--format`         | レポートと形式。vitest は `junit`、Playwright は `playwright`（JSON レポーター）                                                            |
| `--run-id`・`--attempt`        | CI の run と、やり直しの回（1 から）                                                                                                        |
| `--shard <index/total>`        | テストを分割したとき（`2/4` など）                                                                                                          |
| `--started-at <date-time>`     | 開始日時。JUnit XML には残らないため `junit` で必須。Playwright はレポートから読む                                                          |
| `--deployed-version <version>` | 導通テストで配置した版。`導通テスト` の段で必須。タグなら、指す commit が今の commit と同じことを確かめる。タグでなければ `--commit` も渡す |
| `--path-prefix <path>`         | レポートのファイルのパスを、リポジトリの根からの相対にする接頭辞。省くと自動で決める                                                        |
| `--output <path>`              | 実行の記録の書き出し先。既にあるファイルには書かない。形は `docs/specdojo/schemas/v1/test-run.schema.yaml`                                  |

- テストが失敗しても流します。記録とレポートは、回と分割ごとに別のファイルに残します。前の回の記録がないと `missing-attempt` になります。
- 記録は、レポートを記録からの相対パスで指します。移すときは一緒に移します。
- 分割したテストは、やり直しの回ごとにすべての分割の記録が要ります。失敗した分割だけをやり直すと検査不能になるため、すべての分割をやり直します。
- vitest で同じテストを複数の project で流すときは、JUnit のレポーターに `suiteNameTemplate: "{displayName}"` を設定します。JUnit XML に project が残らないためです。

### 19.4. CI の手順の例

GitHub Actions の例です。テストのジョブが収集・実行・記録を行い、レポートのジョブが前の回の成果物も集めて生成します。成果物の名前に回を入れると、やり直しても前の回が残ります。

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - run: npx specdojo test-docs collect --tool vitest --output reports/inventory/vitest.json
      - name: 自分の契約のテスト
        run: |
          base="reports/own/$GITHUB_RUN_ATTEMPT"
          started=$(date -u +%Y-%m-%dT%H:%M:%SZ)
          status=0
          npx vitest run tests/own/ --reporter=junit --outputFile="$base/junit.xml" || status=$?
          npx specdojo test-docs stamp --suite own --environment ci \
            --report "$base/junit.xml" --format junit --started-at "$started" \
            --run-id "$GITHUB_RUN_ID" --attempt "$GITHUB_RUN_ATTEMPT" --output "$base/run.json"
          exit "$status"
      - uses: actions/upload-artifact@v4
        if: ${{ !cancelled() }}
        with:
          name: test-results-${{ github.run_attempt }}
          path: reports/
  report:
    needs: test
    if: ${{ !cancelled() }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - uses: actions/download-artifact@v4
        with:
          pattern: test-results-*
          merge-multiple: true
          path: reports/
      - run: npx specdojo test-docs generate --config test-docs.yaml --commit "$(git rev-parse HEAD)"
      - uses: actions/upload-artifact@v4
        if: ${{ !cancelled() }}
        with:
          name: cbt-report-${{ github.run_attempt }}
          path: reports/cbt/
```

- 成果物の残し方: 通常の run は CI の既定の保存期間のままにします。リリースに使った run だけ、派生レポート・元のレポート・収集一覧・実行の記録を、配置の記録と同じ場所へ残します。
- 夜間やリリース前だけ流すテストは、commit ごとのレポートに合わせず、run ごとに別のレポートにします。設定のファイルも run の種類ごとに分け、流さない段を `in_scope: false` と書きます。別の時点の結果を 1 つの合否に見せないためです。

### 19.5. 旧形式の設定（非推奨）

`kind` のない設定では、テストのレポート（JUnit XML・Playwright の JSON レポーター）と、テストコードの tag・annotation から、テストの対象別の文書（`<level>-<term>`。例: `atc-cash-sale`）とトレースの表（`trc-requirements-to-tests`）を生成します。生成する文書の章と列は、各段の rulebook（`atc-rulebook` など）と `trc-requirements-to-tests-rulebook` に従います。

これらの rulebook が非推奨（`status: deprecated`）になったため、旧形式の設定も非推奨です。生成のたびに標準エラーへ案内を出します。出力・診断・終了コード（設定の誤りも 1）は変わりません。0.21.0 以降の版で外す予定です。生成した文書に手で書いたケースと対応方針は自動で移しも消しもしないため、必要なものは人が移してください。

```bash
npx specdojo test-docs generate --config test-docs.yaml
npx specdojo test-docs generate --config test-docs.yaml --check
npx specdojo test-docs generate --config test-docs.yaml --fail-on unknown-id
```

| オプション          | 用途                                                                                               |
| ------------------- | -------------------------------------------------------------------------------------------------- |
| `--config <path>`   | 生成の設定（YAML）。設定の中のパスは、現在のディレクトリからの相対パスで書く                       |
| `--check`           | 書き込まず、生成した結果が既存の文書と違えば `outdated` と示して終了コード 1 にする（CI での確認） |
| `--fail-on <kinds>` | 終了コード 1 にする検査の種別をカンマで並べる。既定は `unknown-id,untested`、`none` で止めない     |

設定は次の形で書きます。`catalogs` は段（`level`）ごとに 1 つ置きます。

```yaml
requirements:
  - path: docs/ja/projects/prj-0001/bac-cash-sale.md
  - path: docs/ja/projects/prj-0001/prj-success-criteria-and-acceptance-criteria.md
    items: [SC-01, AC-01, AC-02]
catalogs:
  - level: atc
    index: docs/ja/projects/prj-0001/atc-index.md
    out_dir: docs/ja/projects/prj-0001/atc
    based_on: [tsp-index, atc-index]
    reports:
      - path: reports/at/results.json
        format: playwright
        path_prefix: tests/acceptance/
    context:
      リリース候補版: "`v1.0.0-rc2`"
    targets:
      - term: cash-sale
        title: 店頭の現金販売
  - level: utc
    index: docs/ja/projects/prj-0001/utc-index.md
    out_dir: docs/ja/projects/prj-0001/utc
    reports:
      - path: reports/unit/junit.xml
        format: junit
trace:
  out: docs/ja/projects/prj-0001/trc-requirements-to-tests.md
  levels: [atc, stc]
```

| 項目                                  | 内容                                                                                                                                                            |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `requirements[].path`                 | 要求文書。見出しの先頭と表の先頭列にある項目 ID（既定の形は `BAC-01` のような英大文字 2 字以上・ハイフン・数字）を母集団にする                                  |
| `requirements[].item_pattern`         | 項目 ID の形（正規表現）。既定の形で拾えない、または拾いすぎる文書で指定する                                                                                    |
| `requirements[].items`                | 母集団に入れる項目 ID。ほかの項目は存在する要求として扱い、母集団には入れない（母集団外）                                                                       |
| `requirements[].population`           | `false` にすると文書の全項目を母集団外にする                                                                                                                    |
| `requirements[].id`                   | tag に書く要求文書 ID。省くと frontmatter の `id` の名前空間を除いた部分（`specdojo:bac-sample` なら `bac-sample`）                                             |
| `catalogs[].index`                    | カタログ概要（`<level>-index`）。`テストコードの場所` の列を持つ対象の表から、term・概要・確かめる要求項目・根拠仕様を読む                                      |
| `catalogs[].targets`                  | 対象の表の行の上書き（`title`・`id`・`requirements`・`test_paths`）と、表にない対象の追加                                                                       |
| `catalogs[].reports`                  | レポート。`format` は `playwright` か `junit`。`path_prefix` はレポートのファイルパスの前に足す（Playwright の `testDir` からの相対パスをリポジトリ相対にする） |
| `catalogs[].traceable`                | 要求の項目単位で結ぶ段か。既定は `atc`・`stc` だけ `true`（要求・優先度の列と要求の検査を出す）                                                                 |
| `catalogs[].context`・`trace.context` | 「生成の前提」に足す行（版・実施期間・受入確認記録など）                                                                                                        |
| `trace`                               | トレースの表の出力先。`levels` を省くと `traceable` の段を走査する                                                                                              |

- tag の書式の正本は [[specdojo:cbt-test-code-rulebook|テストの実装（Contract-Based Testing）作成ルール]] の「テストの名前と契約」です。tag は `@req:<要求文書ID>:<項目ID>`、優先度は `@p0`・`@p1`・`@p2` と書きます。Playwright は tag と annotation（`type: "req"` の説明に `<要求文書ID>:<項目ID>`）を読みます。JUnit XML は、テスト名に埋め込んだ tag と、`<property name="tags">`・`<property name="req">` を読みます。テスト名の describe との区切りは `›`（Playwright）と `>`（Vitest）です。
- テストは、対象の表の `テストコードの場所` の下にあるファイルの記載順に並べ、同じ観点（最上位の describe）の行を続けます。レポートに結果のないテスト（`playwright test --list --reporter=json` のレポートなど）は `未実行` にします。複数のレポートを並べると、同じテストは後のレポートの結果で埋めます。
- 手で書く部分は前の版の文書から引き継ぎます。対象別の文書は「自動化しないテストのケース」の章を、トレースの表は「目的と適用範囲」「ギャップと対応方針」「変更履歴と更新ルール」の章を残します。自動化しないケースの表の `case_id`・要求・優先度・結果の列は、サマリの件数、`relations.verifies`、トレースの表に数えます。生成した章を手で直すと、次の生成で消えます。
- frontmatter の `status` は前の版の値を残し、新しく作る文書は `draft` にします。出力は prettier で整形します。

検査の種別は次のとおりです。生成した文書のサマリにも、該当するテストと要求項目を示します。

| 種別                 | 検出するもの                                                                               | 既定で止める |
| -------------------- | ------------------------------------------------------------------------------------------ | ------------ |
| `unknown-id`         | 要求文書に存在しない ID を指す tag・自動化しないケース・対象の表の要求項目                 | ○            |
| `untested`           | 母集団の要求項目のうち、どの段にもテストも自動化しないケースもないもの（テストの無い要求） | ○            |
| `out-of-population`  | 存在するが母集団外の要求を指す tag                                                         | -            |
| `unassigned-in-term` | 対象の表でその term に割り当てていない要求を指す tag（`traceable` の段だけ）               | -            |
| `missing-in-term`    | その term に割り当てた要求項目で、有効なテストも自動化しないケースもないもの               | -            |
| `unmapped-test`      | どの対象の `テストコードの場所` にも入らないテスト                                         | -            |

## 20. trace

### 20.1. trace specs

`trace specs` は、仕様の文書の frontmatter の `relations.satisfies` と、本文に書いた要求の項目 ID（`@req:<要求文書ID>:<項目ID>`）、要求文書、生成の設定から、要求→仕様のトレース（`trc-requirements-to-specs`）の全体を生成します。手で書く章はなく、出力先の前の版は結果に影響しません。生成する文書の章と列、対応の書き方は `trc-requirements-to-specs-rulebook` に従います。

```bash
npx specdojo trace specs --config docs/ja/specs/trace/trc-requirements-to-specs.yaml
npx specdojo trace specs --config docs/ja/specs/trace/trc-requirements-to-specs.yaml --check
```

| オプション          | 用途                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------- |
| `--config <path>`   | 生成の設定（YAML）。設定の中のパスは、現在のディレクトリからの相対パスで書く                      |
| `--check`           | 書き込まず、生成した結果が既存の文書と違えば `outdated` と示して終了コード 1 にする               |
| `--fail-on <kinds>` | 終了コード 1 にする検査の種別をカンマで並べる。既定は `unknown-id,unsatisfied`、`none` で止めない |

設定は次の形で書きます。`requirements` の項目は `test-docs generate` の旧形式の設定と同じです（`path`・`item_pattern`・`items`・`population`・`id`）。`trc-requirements-to-specs-sample` は、この例から生成した文書です（frontmatter の `id` だけが違います）。

`out` は、プロジェクト直下の `controls/generated/traceability/` を推奨します。ここに置く対応表はプロジェクト固有の文書のため、`id` に `<project-id>:` を付けた値を書きます（例ではコメントにしています）。出力先は `out` で変えられます。設定のファイルは手で書くため、例では `generated/` の外に置いています。

```yaml
requirements:
  - path: docs/ja/specs/req-2026-r1.md
    items: [REQ-001, REQ-002, REQ-003, REQ-004]
specs:
  - path: docs/ja/specs/sales/
    id_pattern: "^(sf|bes|ifx)-"
  - docs/ja/specs/common/bes-audit-log.md
out: docs/ja/projects/prj-0001/controls/generated/traceability/trc-requirements-to-specs.md
# id: prj-0001:trc-requirements-to-specs
title: 駄菓子屋きぬや 要求と仕様の対応（初期リリース）
status: draft
purpose: |
  初期リリースで扱う会計・在庫・値引き・監査の要求と、それを充足する仕様の対応を示す。仕様レビューで要求漏れと仕様漏れを見つけ、要求や仕様を変えるときに影響する相手を確かめるために使う。

  仕様がない要求を残したまま作り始めると、店主不在の店番で会計や在庫の記録が食い違っても気づけず、店主の記憶に頼る運用へ戻ってしまう。
out_of_scope:
  - target: 次期リリースの要求（仕入れ改善と分析）
    reason: 初期リリースの範囲確認に使わず、要求もまだ固まっていないため
  - target: つけ管理の要求
    reason: つけ販売・精算の仕様と合わせて、分冊 `trc-requirements-to-specs-credit` で扱うため
  - target: 非機能要求の数値目標（`nfr-*`）
    reason: 母集団の `req-2026-r1` は機能要求だけを持ち、数値目標の充足は各 `nfr-*` で扱うため
context:
  生成元の版: "`main` の `7c41e9d`"
```

| 項目                 | 内容                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------ |
| `specs[]`            | 仕様の文書のファイル、またはその下の `*.md` を再帰的に読むディレクトリ。`specdojo.id` のない文書は読まない   |
| `specs[].id_pattern` | 仕様とする文書の id（名前空間を除いた部分）の正規表現                                                        |
| `out`                | 出力先。要求文書と出力先は仕様の抽出から除く                                                                 |
| `id`・`title`        | 出力する文書の id と H1。既定は `trc-requirements-to-specs` と `トレーサビリティ（要求→仕様）`               |
| `status`             | frontmatter の `status`（`draft`・`ready`・`deprecated`）。既定は `draft`                                    |
| `purpose`            | 「目的と適用範囲」に書く目的（Markdown）。書かなければ、要求文書と仕様の抽出範囲から定型の文を作る           |
| `out_of_scope[]`     | 「目的と適用範囲」に書く対象外の範囲（`target`）と理由（`reason`）。どちらも必須。母集団と抽出範囲は変えない |
| `based_on`           | frontmatter の `based_on` に足す ID。母集団の要求文書と、対応した仕様は自動で入る                            |
| `context`            | 「トレース対象の前提」に足す行（生成元の版など）                                                             |

- 項目に数えるのは、要求文書を `relations.satisfies` で宣言し、本文に `@req:` を書いた組です。項目 ID が ID 参照の形に合う要求文書では、`relations.satisfies` に項目 ID を直接書いた仕様もその項目に数えます。
- 充足状況は、対応仕様がすべて `ready` で、本文に `_UNDECIDED_`・`_TODO_` が残っていなければ `充足` です。「ギャップ」の章には、`充足` でない要求とその理由を出します。
- 出力は prettier で整形します。

出力先に、以前の形で手で書いた章（「目的と適用範囲」「ギャップと対応方針」「変更履歴と更新ルール」。`_TODO_` の仮置きだけの章は除く）が残っていると、書き込まずに終了コード 2 で止まり、残っている章と移す先を標準エラー出力に示します。`--check` でも同じです。次の順に移します。

1. 目的は設定の `purpose`、対象外とその理由は `out_of_scope` に書きます。`draft` 以外の `status` を残すなら、設定の `status` に書きます。
2. 対応方針（直し方・担当・期限）は登録簿の項目に書きます。変更履歴は Git に残るため移しません。
3. 前の文書から、示された章を消して流し直します。

| 種別                  | 検出するもの                                                          | 既定で止める |
| --------------------- | --------------------------------------------------------------------- | ------------ |
| `unknown-id`          | 存在しない要求文書・項目を指す `relations.satisfies` と本文の `@req:` | ○            |
| `unsatisfied`         | 対応する仕様が 1 件もない母集団の要求項目（仕様の無い要求）           | ○            |
| `out-of-population`   | 存在するが母集団外の要求項目を指す仕様                                | -            |
| `undeclared-relation` | 本文の `@req:` の要求文書が `relations.satisfies` にない（数えない）  | -            |
| `document-only`       | 要求文書を宣言したが、本文にその文書の項目 ID を書いていない仕様      | -            |
| `unmapped-spec`       | どの母集団の要求項目にも対応しない仕様                                | -            |

### 20.2. trace stale / trace confirm

成果物カタログの `evidence_refs` で実装を根拠にした文書について、照らした版の記録（baseline）と今の実装を比べ、根拠が変わった文書を一覧にします。`evidence_refs` と `symbol` の書き方は `dct-rulebook` に従います。

```bash
npx specdojo trace stale
npx specdojo trace stale --json
npx specdojo trace confirm docs/ja/product/040-system-design/sysd-job-execution.md --by naoji --reason "変わったのはログの文言だけで、設計の記述に影響しない"
```

baseline は文書の grade の結果（`<execution_path>/grade/results/` の YAML）の `evidence_baseline` に持ちます。照らした時点の判定と同じ場所に置き、文書ごとのファイルを増やさないためです。

| 項目           | 内容                                                                                               |
| -------------- | -------------------------------------------------------------------------------------------------- |
| `recorded_at`  | 照らした時刻                                                                                       |
| `method`       | `grade`（grade の `pass`）か `confirm`（人の確認）                                                 |
| `run_id`・`by` | grade の run id と評価者、または確認した人                                                         |
| `reason`       | 文書を直さなくてよい理由（`confirm` で必須）                                                       |
| `content_hash` | 照らしたときの文書の `content_hash`                                                                |
| `refs[]`       | `evidence_refs` ごとの `path`・`symbol` と根拠のハッシュ（`<repo>:<path>` はそのリポジトリで取る） |

- grade が `pass` を出すと、その時点の根拠で baseline を記録します。`pass` 以外では前の baseline を残します。根拠のリポジトリが手元に無いときは警告を出して前の baseline を残し、grade の結果は書きます。
- `trace confirm <path>` は、根拠が変わっても文書を直さなくてよいと人が判断したときに、理由と確認した人を残して baseline を今の根拠で更新します。`<path>` はカタログの `path`（宣言したリポジトリの文書は `<repo>:<path>`）です。grade の結果が無い文書は、先に grade します。
- 根拠のハッシュは、`symbol` があればその宣言だけ、TypeScript・JavaScript のファイルは構文木、ディレクトリは配下のファイルごと、それ以外のファイルは全体（改行を LF にそろえる）から取ります。構文木で比べるため、空白・改行・コメント・引用符・末尾のカンマ・セミコロン・余分な括弧の違いだけでは一覧に出ません。

`trace stale` の出力は、文書ごとに次を示します。

- 変わった根拠（`changed`）、baseline の後にカタログへ足した根拠（`added`）、カタログから外した根拠（`removed`）を、ファイルと `symbol` で示します。
- baseline の時刻と手段、その後に根拠のファイルを変えた commit（根拠のリポジトリの `git log --since`）を示します。commit はファイルの単位で、`symbol` に関係しない commit も含みます。commit が無ければ、変更が未 commit であることを示します。
- `Summary` の行に、比べた文書（`checked`）、根拠が変わった文書（`stale`）、baseline の無い文書（`no-baseline`）、まだ書かれていない文書（`not-created`）、根拠や文書のリポジトリが手元に無く比べられない文書（`unavailable`）を数えます。

| オプション        | 用途                                                                                     |
| ----------------- | ---------------------------------------------------------------------------------------- |
| `--project <id>`  | 対象の project（既定は `current_project`）                                               |
| `--json`          | 一覧を JSON で出す（baseline の無い文書の一覧を含む）                                    |
| `--verbose`       | baseline の無い文書も一覧にする                                                          |
| `--fail-on-stale` | 根拠が変わった文書があれば終了コード 1 にする                                            |
| `--report`        | 一覧を朝報告として `<execution_path>/reports/trace-stale/trace-stale-<時刻>.md` にも書く |

`trace confirm` は `--reason <text>`（理由）と `--by <name>`（確認した人）が必須です。`--project <id>` も使えます。

### 20.3. trace touched

変更が `status: ready` の文書の根拠（`evidence_refs` のファイルと `symbol`）に触れるとき、どの文書の根拠かを警告します。commit の hook と CI から呼び、警告だけで止めません（コマンドが失敗したときだけ終了コード 1）。

```bash
npx specdojo trace touched --staged
npx specdojo trace touched --base origin/project/prj-0001/develop --format github
```

- `--staged` は index と `HEAD` を、`--base <rev>` は `<rev>` と `HEAD` の merge base と `HEAD` を比べます。どちらか 1 つを指定します。
- 比べ方は `trace stale` の根拠のハッシュと同じです。整形だけの変更や、`symbol` の宣言に届かない変更は警告しません。ファイルを消した変更は警告します。
- 対象は、実行したリポジトリにある根拠だけです。宣言したリポジトリ（`<repo>:<path>`）の根拠は、そのリポジトリで実行したときに確かめます。
- `--format github` は GitHub Actions の注記（`::warning file=...::`）を変更したファイルごとに出します。`--json` は結果を JSON で出します。

警告が出たら、文書を読み、次のどちらかで記録を更新します。

1. 文書を直す必要があれば、直して grade します。grade の `pass` で baseline が今の根拠に更新されます。
2. 直さなくてよければ、commit の後に `trace confirm <path> --reason <text> --by <name>` で理由を残します。

記録を更新するまで、その文書は `trace stale` の一覧（dashboard の「Grade」の小節と朝報告）に残ります。

## 21. coordinator

`coordinator` は、複数の project をまとめて扱う統括の project のコマンドです。設計と今後足すコマンドは [[specdojo:coordinator-orchestrator-guide|統括オーケストレーター設計ガイド]] を参照してください。

### 21.1. coordinator collect

`coordinator collect` は、統括の project の `coordinator.manages` が挙げる project の項目を 1 つの一覧にします。同じリポジトリの project も `external_projects` の project も、作業ツリーではなく Git の refs（統合ブランチと、`sync` を有効にした project の register のブランチのローカルとリモート追跡）から同じ形で読みます。作業ツリーの途中の変更や、他の run の worktree の状態に左右されません。宣言の書き方は [[specdojo:specdojo-config-reference|設定リファレンス]] の「`coordinator` と `coordinated_by` のキー」を参照してください。

```bash
specdojo coordinator collect --project prj-0000
specdojo coordinator collect --project prj-0000 --status open,waiting --format json
```

| オプション               | 内容                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------ |
| `--project <id>`         | `coordinator.manages` を宣言した統括の project（必須）                                     |
| `--status <statuses>`    | 出す項目の状態（`,` 区切り）。既定は `open,in-progress,waiting,review`。知らない状態は誤り |
| `--format <table\|json>` | 出力の形。既定は `table`                                                                   |

- 表示の ID（`ref`）は `<label>:PJR-XXXX` です。`label` は `manages` に書いた値で、同じリポジトリなら project ID、別のリポジトリなら `external_projects` の別名です。同じ ID の project が 2 つのリポジトリにあっても、別の行として読みます。
- 複数の ref に同じ項目があるときは、event の記録が長い方（新しい方）を使います。
- 依存が止めているか（`depends_on.blocked`）は `exec run --register` と同じ判定、受信箱に載っているか（`inbox.listed`）は `generated/pjr-inbox.md` と同じ判定です。
- JSON は `coordinator`・`collected_at`・`statuses`・`projects`（project ごとの読んだ ref と commit、または `unreadable` と理由）・`rows` を持ちます。`rows` の各行の列は設計ガイドの「出力の列」のとおりで、`autopilot.approval_ref` は今の autopilot を付けた update event の `approval_ref`（無ければ `null`）です。
- 読めない project（リポジトリが無い、設定に project が無い、読む ref が 1 つも無いなど）は `status: "unreadable"` と `reason` の行を出し、標準エラー出力にも警告を出して、他の project を読み続けます。

`manages` の値が `projects` の ID でも `external_projects` の別名でもないとき、2 つの値が同じ `(project_id, repository)` に解決されるときは、何も読まずに理由を出して終了コード 1 で止まります。すべて読めたときは 0、読めない project があったときは 2 を返します。

### 21.2. coordinator plan

`coordinator plan` は、1 日分の実行計画を統括の project の decision として起票し（`draft`）、利用者の承認を記録します（`approve`）。起票と承認は `register add`・`register close` を呼ぶため、予約名の許す操作・個票の書式・`--commit` は登録簿のコマンドと同じです。

```bash
specdojo coordinator plan draft --project prj-0000 --date 2026-12-14 --input plan-input.yaml --dry-run
specdojo coordinator plan draft --project prj-0000 --date 2026-12-14 --input plan-input.yaml --commit
specdojo coordinator plan approve --project prj-0000 --id PJR-XXXX --by <人> --reason "確認した" --commit
```

`--input` の YAML は、統括が選んだ項目を並べた順に書きます。

```yaml
items:
  - ref: prj-0001:PJR-AAAA
    reason: 期限が近い
```

| コマンド  | オプション                                                                                                                                                    |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `draft`   | `--project <id>`・`--date <YYYY-MM-DD>`・`--input <file>`（必須）、`--epic <PJR-ID>`（既定は open の epic が 1 つのときのその epic）、`--dry-run`、`--commit` |
| `approve` | `--project <id>`・`--id <計画の PJR-ID>`・`--by <人>`・`--reason <text>`（必須）、`--dry-run`、`--commit`                                                     |

`draft` の振る舞いは次のとおりです。

- 題が「`<YYYY-MM-DD>` の実行計画」の decision を起票します。`derived_from` は統括の epic、`due_on` は計画の日付、起票の主体は `coordinator-orchestrator` です。
- 「決定内容」の章に、列が `順`・`ref`・`repository`・`理由`・`難しさ` の表を書きます。`repository` と `難しさ` は `coordinator collect` の値で、難しさが無い項目は `-` です。
- 「入力」に、collect の実行時刻と各 project の読んだ ref と commit を書きます。
- 次の案は、何も書かずに理由をまとめて出して終了コード 1 で拒否します: collect に無い項目、`open` でない項目、依存が止めている項目、todo・issue でない項目、同じ項目の重複、項目が 0 件または上限を超える案、実在しない日付、同じ日付の計画（`open` か `decided`）がすでにある場合。
- 計画の上限は統括の設定 `coordinator.limits.daily_autopilot`（既定 10）です。project ごとの同時件数では数えず、夜間実行の並列数（`--parallel`）に任せます。
- `--dry-run` は検査を行い、起票する内容を出力して、何も書きません。

`approve` の振る舞いは次のとおりです。

- `--by` は project の名簿（`pm-members.yaml`）の人でなければなりません。`coordinator-orchestrator` などの予約名と、名簿にない名前、agent は終了コード 1 で拒否します。
- 「決定内容」の表を正規化（各セルの空白を整え、行を `順`・`ref`・`repository`・`理由`・`難しさ` の順に並べた文字列）して sha256 を計算し、`plan-digest=sha256:<hex>` を `--reason` の先頭に入れて `register close`（`decided`）します。表の列幅の整形では値は変わらず、行の値や並びを書き換えると変わります。
- 計画は題の日付の終わり（`run.register_date_timezone` の翌日 0 時）まで有効です。期限を過ぎた計画、`open` でない計画（承認済みを含む）は拒否します。承認を取り消すときは `register reopen` で開き直します。

承認後の付与（`coordinator grant`）と相手の側の `register update --approval-ref` は、同じ書式の `plan-digest=sha256:<hex>` を `--reason` から読み、表を計算し直して一致を確かめます。

### 21.3. coordinator grant

`coordinator grant` は、承認済みの計画の各項目に、項目のある project の `register update --autopilot approved --approval-ref <統括>:<計画の PJR-ID> --by coordinator-orchestrator --commit` を 1 件ずつ委ねます。agent は起こしません。

```bash
specdojo coordinator grant --project prj-0000 --plan PJR-XXXX --dry-run
specdojo coordinator grant --project prj-0000 --plan PJR-XXXX
```

| オプション       | 内容                                                   |
| ---------------- | ------------------------------------------------------ |
| `--project <id>` | 統括の project（必須）                                 |
| `--plan <id>`    | 承認済みの計画の decision の PJR-ID（必須）            |
| `--dry-run`      | 委ねる前の検査と上限まで行い、結果を出して何も書かない |

- 計画は統括の登録簿の Git の refs から読みます。計画の decision でない、`decided` でない、close の主体が名簿の人でない、要約値が一致しない、期限を過ぎた計画では、何も委ねずに理由を出して終了コード 1 で止まります。
- 項目ごとに `granted`・`skipped`・`refused` と理由を表で出し、最後に件数と上限を出します。すでに autopilot が `approved` の項目は `skipped`、collect の値で `open` でない・todo と issue でない・依存が止めている・計画の `repository` と違う項目、相手の `register update` が拒否した項目は `refused` です。相手の側の検査が正で、統括の側の検査は無駄な委譲を避けるための先回りです。
- 1 日の上限は統括の設定 `coordinator.limits.daily_autopilot`（既定 10）です。計画の日付（`run.register_date_timezone` の日付）に `coordinator-orchestrator` が autopilot を `approved` にした event を、管理する全 project の refs から数え、上限に届いたら残りの項目を `refused` にします。読めない project があると数え切れないため、委ねずに `refused` にします。同時の数の上限は設けません。
- 終了コードは、拒否が無ければ 0、`refused` の項目があれば 2、計画を使えないときとコマンドの誤りは 1 です。

### 21.4. coordinator dashboard

`coordinator dashboard` は、`coordinator collect` の結果を project ごとに数え直し、管理する project をまたいだ進み具合を 1 つの表にします。読み方と判定は collect と同じで（Git の refs、依存・受信箱の判定を含む）、この節のコマンドは何も書き込みません。

```bash
specdojo coordinator dashboard --project prj-0000
specdojo coordinator dashboard --project prj-0000 --today 2026-12-14 --format json
```

| オプション               | 内容                                                                      |
| ------------------------ | ------------------------------------------------------------------------- |
| `--project <id>`         | `coordinator.manages` を宣言した統括の project（必須）                    |
| `--today <YYYY-MM-DD>`   | 期限超過を判定する基準日。既定は実行時の UTC の日付                       |
| `--format <table\|json>` | 出力の形。`table` は Markdown の表（既定）、`json` は同じ数え方の構造化値 |

- 行は `manages` の値（`label`）ごとです。同じ ID の project が別のリポジトリにあっても、`repository` を変えた別の行になります。
- 列は、`open`・`in-progress`・`waiting`・`review` の件数、期限（`due_on`）が基準日より前の項目（期限超過）、依存で止まっている項目、autopilot が `approved` の項目、受信箱に載っている未仕分けの件数です。項目の列は件数と ref を併記します。
- 読めない project は理由を行に出し、標準エラー出力にも警告を出します。終了コードは `collect` と同じで、すべて読めたときは 0、読めない project があったときは 2、誤りは 1 です。

## 22. 関連ガイド

| 詳細                     | 参照先                                                                      |
| ------------------------ | --------------------------------------------------------------------------- |
| CLI全体像と初期設定      | [[specdojo:waza-guide\|技の全体ガイド]]                                     |
| Schedule設計             | [Schedule設計ガイド](../guides/schedule-design-guide.md)                    |
| exec運用（経路の選び方） | [exec運用ガイド](../guides/exec-operation-guide.md)                         |
| Schedule実行運用         | [Schedule実行運用ガイド](../guides/schedule-operation-guide.md)             |
| routine運用              | [routine運用ガイド](../guides/routine-operation-guide.md)                   |
| 登録簿運用               | [登録簿運用ガイド](../guides/register-operation-guide.md)                   |
| worktree隔離実行         | [exec worktree運用ガイド](../guides/exec-worktree-guide.md)                 |
| plan/result              | [plan/resultライフサイクルガイド](../guides/plan-result-lifecycle-guide.md) |
| エージェント設定         | [exec設定ガイド](../guides/exec-config-guide.md)                            |
