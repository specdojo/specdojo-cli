---
specdojo:
  id: specdojo:exec-worktree-guide
  type: guide
  status: ready
---

# exec worktree運用ガイド

Exec Worktree Guide

`specdojo exec worktree` による隔離実行の分割手順と安全条件を説明します。自動実行や通常の手動実行は [[specdojo:schedule-operation-guide|Schedule実行運用ガイド]]、project `develop`・feature・exec のブランチ全体フローは [[specdojo:branch-workflow-guide|ブランチワークフローガイド]] を参照します。ブランチ命名と統合方向の規範は [[specdojo:git-branching-standard|Git ブランチ運用標準]] を正本とします。

**対象読者**

- task worktree の準備、agent 実行、commit、merge、削除を段階ごとに確認して操作する開発者、運用者

**この文書で分かること**

- worktree 分割コマンドの責務、標準手順、ブランチ導出、安全条件、complete・block の記録方法

**次に読む文書**

- ブランチ全体の運用は [[specdojo:branch-workflow-guide|ブランチワークフローガイド]]、自動実行との使い分けは [[specdojo:schedule-operation-guide|Schedule実行運用ガイド]] を参照してください。

## 1. worktree分割コマンドの概要

分割コマンドの責務、標準的な進め方、共通の導出ルールを示します。

### 1.1. 分割コマンドの役割

`exec run --worktree` と `exec run --auto` は、worktree 準備、agent 起動、commit、merge、状態更新を一括で行います。各段階を人が確認しながら進める場合は `exec worktree` 配下の分割コマンドを使います。

| コマンド           | 責務                                                                             | Git変更   | イベント変更 |
| ------------------ | -------------------------------------------------------------------------------- | --------- | ------------ |
| `worktree prepare` | task worktree を準備し、実行管理ファイルを exec branch へ checkpoint commit する | あり      | なし         |
| `worktree status`  | worktree、result、Git差分の状態を確認する                                        | なし      | なし         |
| `worktree agent`   | worktree内で agent command を1回実行する                                         | agent次第 | なし         |
| `worktree commit`  | result と成果物変更を exec branch へ commit する                                 | あり      | なし         |
| `worktree merge`   | exec branch を現在のブランチへ merge する                                        | あり      | なし         |
| `worktree remove`  | 統合済み worktree を削除する                                                     | あり      | なし         |
| `worktree prune`   | worktree のない project 配下の exec branch を監査・整理する                      | 条件付き  | なし         |

分割コマンドは `claim`、`complete`、`block` を暗黙には実行しません。対象タスクは事前に `doing` である必要があります。

### 1.2. 標準手順

この文書では、分割コマンドを起動して統合先ブランチを checkout している作業ツリーを「統合先の作業ツリー」、タスク用の worktree を「task worktree」、タスク用のブランチを「exec branch」と呼びます。

```bash
REPO_ROOT="$(git rev-parse --show-toplevel)"

specdojo exec claim \
  --project <project-id> \
  --task <task-id> \
  --by <actor>

specdojo exec worktree prepare --project <project-id> --task <task-id>

# prepare が表示した path へ移動する
cd <worktree-path>
specdojo exec worktree status --project <project-id> --task <task-id>
specdojo exec worktree agent --project <project-id> --task <task-id>
specdojo exec worktree commit --project <project-id> --task <task-id>

# 統合先の作業ツリーへ戻り、現在ブランチが統合先であることを確かめる
cd "${REPO_ROOT}"
git branch --show-current
specdojo exec worktree merge --project <project-id> --task <task-id>
specdojo exec worktree remove --project <project-id> --task <task-id> --delete-branch

specdojo exec complete \
  --project <project-id> \
  --task <task-id> \
  --by <actor>
```

`worktree merge` は現在ブランチをそのまま統合先にするため、実行前に現在ブランチが次の統合先であることを確かめます。

- 単独で運用する場合: 対象 project の `develop`
- 複数人・複数 actor で運用する場合: 対象 project の `develop` から切った feature ブランチ

`complete` が書いたイベントの commit の担い手は、同期の設定で変わります（「complete / blockの記録」を参照）。途中で問題が見つかった場合は、worktree を削除せず `agent` から再実行します。

### 1.3. 共通の導出ルール

`exec worktree` は独自の JSON や状態ファイルを作りません。必要な情報は毎回既存情報から導出します。

worktree の配置は `--worktree-base`、project 設定の `run.worktree_base`、既定値 `../worktrees` の順で決まります。設定値と既定値の相対パスは主の作業ツリー（`git worktree add` の元になったリポジトリ本体）を基準に解決するため、Job worktree 内からの起動でも同じ配置になります。明示的な `--worktree-base` の相対パスは起動元の作業ツリーが基準で、絶対パスはそのまま使います。統合先は起動元のブランチです。

| 情報                | 導出元                                                     |
| ------------------- | ---------------------------------------------------------- |
| worktree名 / branch | project 修飾 task ID から `<slug>` と `exec/<slug>` を導出 |
| worktreeパス        | `git worktree list --porcelain` から exec branch を検索    |
| plan / result パス  | project 設定と task ID から導出                            |
| claim actor         | `exec/events/` の claim event から導出                     |
| 比較起点 commit     | `git merge-base HEAD <exec-branch>` で導出                 |
| merge先             | `worktree merge` を実行した現在ブランチ                    |

project が解決できる場合、branch 名は project ID を含めます。例として `prj-0001:T-LAUNCH-prj-scope-010` は `exec/prj-0001-T-LAUNCH-prj-scope-010` になります。

### 1.4. プロダクトリポジトリを宣言した project

`specdojo.config.json` の project に `repos` を宣言すると、分割コマンドはタスクの全リポジトリの worktree を扱います。宣言しない project の動作は前節までと同じです。

| コマンド           | `repos` を宣言した project での動作                                                                                                    |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `worktree prepare` | `<worktree_base>/<task-id>/project/` と、宣言したリポジトリごとの `<worktree_base>/<task-id>/<name>/` を作り、すべての path を表示する |
| `worktree status`  | プロダクト worktree の path・branch・未 commit 変更（`<name>:<path>`）と、欠けている worktree を表示する                               |
| `worktree agent`   | `SPECDOJO_REPO_<NAME>` と provider の追加ディレクトリを付けて agent を起動し、全 worktree で保護設定と Git 状態を検査する              |
| `worktree commit`  | プロダクト側を commit・統合しない。プロダクト worktree に変更が残る場合は、プロジェクト側も commit せずに停止する                      |
| `worktree remove`  | 全リポジトリの worktree が撤去できることを確かめてから、まとめて撤去する                                                               |
| `worktree prune`   | プロダクトリポジトリに残った孤立した exec branch も対象にする                                                                          |

プロダクト側を含む commit と統合は `exec run --worktree`（register 項目は `exec run --register ... --worktree`）だけが行います。統合の順序、失敗時の部分状態、再開の扱いは [[specdojo:multi-repository-guide|複数リポジトリの運用ガイド]] の「複数リポジトリの worktree と統合順序」と「複数リポジトリの統合の失敗と再開」を参照してください。

## 2. 分割コマンドの詳細

各分割コマンドの役割、入出力、安全条件を示します。

### 2.1. prepare

`prepare` は claim 済みタスク専用の worktree を作成します。

```bash
specdojo exec worktree prepare \
  --project <project-id> \
  --task <task-id>
```

主な処理:

1. task state が `doing` であることを確認します。
2. プロジェクトロックを取得します。
3. plan、result、claim event を確認します。
4. plan がなければ `exec plan` 相当で生成します。
5. 統合先の作業ツリーの index にある stage 済み変更が checkpoint 対象と重複しないことを確認します。
6. 現在の統合先 HEAD から exec branch と worktree を作成します。
7. task worktree の root と、tracked `package-lock.json` を持つ独立 package で `npm ci` を実行します。
8. worktree 内で `specdojo build --only <category>` を順に実行し、検証に要る生成物を用意します。人が見る dashboard は作りません。
9. plan、result、claim event を worktree へ複製し、exec branch へ checkpoint commit します。

統合先の作業ツリーにある無関係な未commit変更は checkpoint commit に含めません。stage 済み変更はパスを警告へ表示して保持し、plan、result、claim event などの checkpoint 対象と重複する場合だけ停止します。checkpoint commit が hook などで失敗した場合は、checkpoint 対象だけを unstage し、無関係な stage 済み変更は変更しません。

checkpoint は exec branch だけに置かれるため、統合先の first-parent に `prepare execution` commit は増えません。統合先の作業ツリー側の plan、result、claim event は未commitのまま残り、task が `doing` であることは統合先からも見えます。

これらの複製は `worktree merge` が統合の直前に解放し（HEAD の状態へ戻し）、merge が exec branch の commit 済み内容を持ち込みます。merge が失敗した場合は複製を元に戻します。

task worktree を新しく作成したときと、`exec run` が中断した準備を再開するときは、tracked `package-lock.json` ごとに `npm ci --include=dev --prefer-offline --no-audit --no-fund` を実行し、root と独立 package の `node_modules` を worktree 内へ実体として配置します。依存関係を元 worktree と共有しないため、agent の sandbox は task worktree 内だけへの書き込みで build、typecheck、依存更新を実行できます。lock から入る依存は主の作業ツリーと同じになるため、npm cache にある tarball を再検証せずに使い、準備に要らない audit と fund の問い合わせは省きます。

`prepare` で既存の task worktree を再利用する場合は、生成物だけを作り直し、`npm ci` と checkpoint commit は実行しません。このため、途中で失敗した `prepare` は再実行では直りません。原因を直し、次の操作で撤去してから `prepare` をやり直します。

| 失敗した処理                         | 撤去の操作                                                                                                       |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| 依存の install・`specdojo build`     | `remove --delete-branch`                                                                                         |
| checkpoint commit（hook の失敗など） | `remove --force --delete-branch`。複製した result などが未commitで残り、`--force` なしの `remove` は停止するため |

`repos` を宣言した project でプロダクト worktree が未作成のため `remove` が停止する場合は、`git worktree remove --force <worktree-path>` と `git branch -d <exec-branch>` で撤去します。

npm link などで主の作業ツリーの `node_modules/<name>` が symlink・junction になっている依存は lock に残らず、`npm ci` だけでは worktree が公開版になって、runner 本体と worktree の中の `specdojo build`・`exec validate` の版が混ざります。そこで `npm ci` の後に、link 先の公開されるファイル一式（`npm pack --dry-run` と同じ規則で `package.json` の `files` などから決まる範囲）を worktree の `node_modules/<name>` へ実体のディレクトリとして写します。project の worktree と `repos` の worktree の両方が対象です。

- worktree に link は張りません。Windows で worktree を消し損ねた後に、junction をたどって link 先の作業ツリーを消す恐れを無くすためです。
- 写しは copy-on-write の複写（Node の `COPYFILE_FICLONE`）で作り、使えないファイルシステムでは普通の複写に戻ります。写した依存・ファイル数・複写の方式・かかった時間を `Inherited linked dependency: ...` として run のログに出します。link が無ければ何も変えません。
- link 先の `package.json` の `dependencies` が worktree に入っていない場合は、依存の名前と直し方を示すエラーで準備を止めます。`package-lock.json` と `package.json` は書き換えません。npm workspaces のように lock に記録された link は `npm ci` が作るため、写しません。
- 引き継ぎは project の `run.inherit_linked_dependencies`（既定 `true`）で切り替えます（[[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] の「`run`のキー」）。
- 写すのは主の作業ツリーの link 先の今の中身です。同じタスクで依存のリポジトリにも worktree を作った場合でも、その worktree の途中の変更は写しに反映しません。

依存の導入、生成、checkpoint commit は順に非同期で待ちます。同じ runner の別タスクでは、その間も親の検証の終了を処理できます。プロダクトリポジトリも宣言順に準備します。

過去のバージョンが作成した `node_modules` シンボリックリンクを検出した場合は、リンク先へ変更を加えずリンクだけを削除してから `npm ci` で置き換えます。install に失敗した場合は agent を起動せず、調査できるよう task worktree を保持したままエラー終了します。依存取得に必要な registry と npm cache は、`exec run` を起動する環境から利用できる必要があります。

依存の install に続けて、`docs/**/generated` と `.specdojo/doc-index.json` の生成物を worktree 内で作り直します。これらは `.gitignore` の対象で worktree の checkout に含まれないため、生成物の存在を前提とするテストや検証が、タスクの成果物と無関係に失敗するからです。生成は worktree 内の CLI（SpecDojo 自身のリポジトリでは `src/specdojo.ts`、依存として利用するリポジトリでは `node_modules/.bin/specdojo`）を worktree を作業ディレクトリとして実行し、scope を絞らず全ステップを通します。生成対象が増えても準備処理側の追従は不要です。

再利用のときも生成をやり直すのは、生成物が依存と違って前回実行時のまま古くなり、生成段階を持たない版が作成した worktree には存在しないためです。`.specdojo/specdojo.config.json` を持たないリポジトリ、または worktree 内に CLI が無い場合は生成をスキップします。生成に失敗した場合は `Worktree preparation failed: specdojo build ...` として、成果物の失敗ではなく準備の失敗と分かる形でエラー終了します。

### 2.2. status

`status` は分割実行の現在地を確認する読み取り専用コマンドです。

```bash
specdojo exec worktree status \
  --project <project-id> \
  --task <task-id>
```

表示する主な情報:

| 情報          | 内容                                      |
| ------------- | ----------------------------------------- |
| task state    | `doing` / `blocked` など                  |
| claim actor   | 現在の実行主体                            |
| worktree      | path と branch                            |
| plan / result | 存在有無と変更状態                        |
| Git差分       | 未commit変更、stage済み変更               |
| 統合状態      | exec branch が現在ブランチへ merge 済みか |

worktree が未準備の場合も、削除や作成はせず `not prepared` として確認できます。

### 2.3. agent

`agent` は準備済み worktree をカレントディレクトリとして agent command を1回起動します。`agent` と次の `commit` は、task worktree のディレクトリ内で実行します。ほかの場所で実行すると `Run this command inside the task worktree` で停止します。

```bash
specdojo exec worktree agent \
  --project <project-id> \
  --task <task-id>
```

既定では claim actor の nickname を使い、member 属性と `.specdojo/exec-defaults.yaml` の `providers.<provider>.command_template` から command を解決します。plan 内の `[[id]]` は `index replace --format path --missing keep` 相当で展開し、agent の標準入力へ渡します。

別の登録済み agent を明示する場合は `--by <nickname>` を使います。生の command 文字列は指定できません。

```bash
specdojo exec worktree agent \
  --project <project-id> \
  --task <task-id> \
  --by opencode-executor
```

`agent` は retry、fallback、commit、merge、event 更新を行いません。終了コードは agent command の終了コードを返します。ただし、保護対象の設定または Git 状態の変更を検知した場合は、agent command が 0 で終わっても終了コード 1 になり、理由を result の申し送りに残します。

### 2.4. commit

`commit` は agent が更新した result と成果物を exec branch へ commit します。

```bash
specdojo exec worktree commit \
  --project <project-id> \
  --task <task-id>
```

commit 対象から除外する主なパスは次のとおりです。この表を除外の一覧の正本とします。

| 除外対象                          | 理由                                                                            |
| --------------------------------- | ------------------------------------------------------------------------------- |
| `tmp/`                            | agent の作業用一時ファイルは commit に含めない                                  |
| `plan.md`                         | plan は実行入力であり agent の成果物ではない                                    |
| 対象 run 以外の `execution/runs/` | 他タスク・他 run の記録を混ぜない。変更が残ると止まる（下記）                   |
| `exec/events/`                    | event は統合先の作業ツリー側の状態管理で扱う                                    |
| `generated/`                      | 再生成物を task 成果物に混ぜない                                                |
| `.specdojo/doc-index.json`        | 統合先の作業ツリーと task worktree の双方で再生成するため、merge で衝突させない |

対象 task の result は成果物変更と同じ commit に含めます。変更がない場合は commit を作成しません。

対象 run 以外の `execution/runs/`（旧来の `exec/plans/`・`exec/results/` を含む）に変更が残っている場合、agent の実行では commit と統合を止めます。human の schedule タスクでは、commit から除くだけで止めません。

上表の除外に加え、プロンプトインジェクション対策として commit 対象を mode 別の許可リストで絞り、許可リスト外の変更が残っていれば commit と統合を止めます。許可するパス、停止時の出力と記録先は [[specdojo:exec-config-guide|exec 設定ガイド]] の「commit 対象の許可リスト」を参照します。

登録簿由来（`origin: register`）のタスクは許可リストを使わず、上表の除外だけを適用して作業ツリーの差分を commit します。HEAD に無い新規ファイルは、リポジトリ最上位、既知の成果物ディレクトリ（`docs/`、`src/`、`tests/`、`tools/`、`scripts/`、`packages/`）、HEAD で追跡済みの最上位ディレクトリ、対象 task の result と evidence、plan の `targets` から解決した成果物に置かれたものを commit します。`tmp/` 配下のファイルは常に commit 対象から除外します。それ以外の未追跡ディレクトリに置かれた新規ファイルは、上記の停止ガードの対象です。最上位に追加した新規ファイルを commit した場合は、統合ログと result の申し送りに「最上位に追加したファイル」として列挙します。既存ファイルの変更と削除、人間の作業（`execution: human`）は従来どおり commit します。`ready` への昇格検査は commit 対象のパスだけに適用するため、`tmp/` 配下の一時ファイルの `ready` は統合を止めません。

製品リポジトリの新しい最上位フォルダに成果物を作るときは、開始前に項目の `targets` へ `app1:presentations/deck.md` のようにファイルを指定します。複数ファイルを作る必要がある場合は `app1:presentations/` でその配下を許可できます。許可は指定したリポジトリとパスに限られ、`tmp/` の除外は維持します。判定は agent 起動前に checkpoint した HEAD の `targets` を使うため、task worktree の plan だけを書き換えても許可は増えません。

指定せずに新しい最上位フォルダへ作成して止まった場合は、標準エラー・統合エラー・`integrate.log`・result の申し送りに原因と直し方が出ます。必要な成果物なら、人間またはオーケストレーターが製品リポジトリの統合先ブランチでそのフォルダの README などを commit し、その commit を task worktree に取り込んでから統合を再開します。Git は空のフォルダを追跡しません。一時ファイルなら `tmp/` に移すか不要なものを除きます。事前の `targets` 指定でやり直す場合は、項目を更新して新しい run を始めます。

### 2.5. merge

`merge` は exec branch の commit を、コマンドを実行した現在ブランチへ統合します。

```bash
specdojo exec worktree merge \
  --project <project-id> \
  --task <task-id>
```

安全条件:

| 条件                                             | 意味                            |
| ------------------------------------------------ | ------------------------------- |
| exec branch 側に未統合 commit がある             | merge する差分が存在する        |
| task worktree に commit 対象の未commit変更がない | result / 成果物を取りこぼさない |
| 現在ブランチが exec branch ではない              | 自分自身へ merge しない         |
| 現在の未commit変更と merge 対象パスが重複しない  | 手作業の変更を壊さない          |

`prepare` が統合先の作業ツリーに残した複製は、重複判定の前に解放します（「prepare」を参照）。それ以外の未commit変更が merge 対象パスと重複する場合は停止します。

merge 対象と重ならない stage 済み変更は、index の差分を一時保存して merge 後に戻します。部分 stage とバイナリも保持し、作業中のファイルは書き換えません。統合 commit に入るのは exec branch の変更と runner の記録だけで、別の grade が書いた未 commit の結果・criteria は作業ツリーに残ります。複数リポジトリの統合先にも同じ規則を適用します。merge が失敗した場合も stage を戻します。外部の Git 操作との競合で復元できないとき、または前の統合が途中で落ちて控えが残っているときは、控えの場所と戻し方を示して停止します（「stage の控えが残って止まった場合」を参照）。

merge とその後の dist 更新も非同期で待ち、完了まで scheduler lock とタスク統合の排他を保持します。lock の取得待ちも event loop を止めません。処理別の所要時間は runner の標準エラーへ JSON の `worktree-operation-timing` として記録します。`operation` は `npm-ci`・`specdojo-build`・`yaml-pages-build`・`root-merge`・`product-merge`・`build-if-stale`、`at` は開始時刻、`duration_ms` は所要時間、`event_loop_delay_max_ms` は待機中の最長の停止時間です。

scheduler lock は、持ち主のプロセスが動いている間は heartbeat で更新され、hook や dist 更新が長引いても取り上げられません。持ち主が異常終了すると、約 30 秒後に次の処理が引き継ぎます（heartbeat を持たない旧版が残した lock は 5 分後）。runner の統合・記帳は、既定で最大 40 分待ち、30 秒ごとに経過と持ち主を標準エラーへ出します。`exec claim` などの状態遷移は `--lock-timeout-ms`（既定 10 秒）で待ちを打ち切ります。統合の途中に手で実行するときは、この値を延ばしてください。

#### 2.5.1. 手動の merge

`exec worktree merge` が扱うのは Schedule タスクだけです。`git merge --no-ff` 相当で統合し、exec branch の commit は畳みません。`--ff-only` 指定時は fast-forward 可能な場合だけ統合します。

run の終わりの記帳 commit が先に統合先へ入れた plan・result・claim event と、exec branch 側の同じファイルが両側の追加として競合した場合は、その task の run の記録（`runs/schedule/<task-id>/` 配下）と checkpoint の複製に限って exec branch 側の内容で解決します（[[specdojo:schedule-operation-guide|Schedule実行運用ガイド]] の「実行記録の記帳」を参照）。この解決は自動実行の merge にも適用します。

それ以外の競合または commit hook の失敗で merge commit を作れなかった場合は、`git merge --abort` で統合先を開始前の状態へ戻し、エラーで終了します。手動の実行は task の状態を変えないため、task は `doing` のまま、exec branch と worktree も残ります。原因を解消してから `worktree merge` を再実行します。競合は task worktree で統合先を取り込んで解消し、commit してから再実行します（「ベースブランチの取り込み」を参照）。続けられない場合は `exec block` を記録します。

#### 2.5.2. 自動実行の merge

以下は `exec run` などの runner が統合する場合の動作で、手動の `exec worktree merge` には当てはまりません。

`exec run --register`・`--auto`・`--track`・`--task` と夜間の実行では `exec(<task-id>): <task name>` を統合の commit の subject に使い、統合先の first-parent を1タスク1commitにします。Schedule タスクの `<task name>` には、task の名前に成果物の名前を添えます（[[specdojo:schedule-operation-guide|Schedule実行運用ガイド]] の「実行記録の記帳」を参照）。

Schedule タスク（`--auto`・`--track`・`--task` と夜間の実行）と register 項目（`exec run --register`）は、同じ処理で、プロジェクトリポジトリの統合先へ入れる commit を 1 件にします。runner は、統合先の先端と exec branch の先端を merge した木を求め、統合先の先端だけを親にした commit を作って、統合先を fast-forward で進めます。同じ題名の commit と merge commit の組は作りません。

- 統合先は fast-forward で進むだけで、既存の commit を書き換えません。rebase と squash merge は使いません。exec branch と task worktree も統合の間は変えません。
- commit の本文には、実行の要点（executor の最終メッセージ）、状態遷移（register 項目だけ）、executor・reporter、途中の commit の subject（`Folded-Exec-Commits:`）、統合した exec branch の先端（`Integrated-Exec-Commit: <sha>`）、`Refs:` が入ります。
- exec branch の先端は統合先の祖先になりません。統合済みかどうかは `Integrated-Exec-Commit:` の行で判定し、worktree の撤去、残ったブランチの掃除（`exec worktree prune`）、流し直し、`--resume` はこの行を読みます。読むのは、本文の最後の段落で末尾の `Refs:` の直前にあり、値が exec branch の先端と行全体で一致する行だけです。`Refs:` の項目がその exec branch の項目と違う commit と、記帳の commit（`Register-Event:` を持つもの）は数えません。要約や待ちの理由に同じ形の文があっても、統合済みとはみなしません。統合後の exec branch は、この判定のもとで `git branch -D` で消します。
- `commit.gpgSign` が有効なら、統合の commit に署名します。署名できない場合は、統合先を変えずに理由を示して止まります。署名の道具を入力なしで使える状態にしてから再開してください。
- commit を作ってから統合先を進めるまでの間に別の commit が統合先へ入った場合は、新しい先端の上で commit を作り直します。最初を含めて 3 回まで試し、それでも進められなければ失敗として止まります。
- この形の commit では `commit-msg` hook を実行しません。
- 次の場合は、途中の commit を、木を先端のまま親を統合先との merge-base にした 1 件へ畳んで `--no-ff` の merge commit を作ります（統合先に入る commit は 2 件）。畳む前の先端は exec branch の reflog に残り、merge が失敗した場合は exec branch を畳む前の先端へ戻すため、再開は畳む前と同じ履歴で進みます。
  - 統合先のリポジトリに、実行できる `pre-merge-commit` hook がある場合。この hook には作業ツリーのファイルを読むものが多いため、Git の merge に任せ、hook が統合後の index と作業ツリーを見られるようにします。hook の場所は `core.hooksPath` に従います。lefthook・husky の入口のファイルだけがあり、`pre-merge-commit` の定義がない場合は、hook がないものとして 1 件の commit にします。
  - 統合先との間で競合し、記帳ファイル（register 項目は後述、Schedule タスクは「手動の merge」の run の記録）の解決が要る場合。専用ブランチを使わない Schedule タスクを失敗の後に再開したときは、記帳済みの run の記録と競合して、この形になることがあります。
  - exec branch が、統合先にまだ無い commit を merge で取り込んでいる場合（祖先関係を残すため）。
  - Git が `git merge-tree --write-tree`（Git 2.38 以降）を使えない場合。

1 件の commit で統合した後は、途中の commit の実体が消えうることに注意してください。exec branch を消すと、途中の commit はほかのブランチや tag から辿れなければ、後の `git gc` で削除されます。統合先には、取り込んだ内容、途中の commit の subject（`Folded-Exec-Commits:`）、先端の ID（`Integrated-Exec-Commit:`）が残りますが、途中の commit ごとの差分は残りません。

途中の commit を残す場合は、削除される前に、統合の commit の `Integrated-Exec-Commit:` の ID へ tag かブランチを付けます。

```bash
git log -1 --format=%B <統合の commit>
git tag exec-keep/<ID> <Integrated-Exec-Commit の ID>
```

tag は手元にだけ作られます。ほかの clone でも残すには、tag を push してください。

プロダクトリポジトリの commit と merge の形は変わりません（`repos[].integration_strategy` に従います）。

`sync.enabled: true` の場合、個票・イベントと exec のイベントは専用ブランチへ書き、exec の commit から除きます。統合先には、exec の統合の commit のほかに専用ブランチの取り込みの merge commit が増えます（commit の内訳は [[specdojo:command-reference-exec|CLIコマンドリファレンス（exec）]] の `exec run` を参照）。転送と復旧は [[specdojo:register-operation-guide|登録簿運用ガイド]] に従います。以下の個票・イベントの競合解決は専用ブランチを使わない場合の処理です。

register 項目の統合で競合したのが項目自身の記帳ファイル（個票・イベント・plan・result）だけの場合は、記帳ファイルを次のように解決して merge commit を作ります。`waiting` を複数回経た項目では、wait 時の同期 merge の後も統合先と exec branch の双方で記帳ファイルが変わるためです。解決後の commit は通常の `git merge` と同じく pre-commit hook を実行しません。

- イベント（`events/pjr-<id>.yaml`）は、両側のイベントの和集合で解決します。同じ id のイベントは 1 件にまとめ、時刻順に並べて `previous_event_id` の連鎖を張り直します。`waiting` の間に統合先で追記されたイベント（`register update` など）も統合後に残ります。
- 統合先だけにある状態を変えないイベントは、並べ替え後の直前の状態を引き継ぎます。統合先だけに状態遷移があるなど、和集合で状態の連続性を保てない場合は、従来どおり exec branch 側で解決し、統合ログにその旨を出力します。
- 個票は exec branch 側を基準にし、統合先だけにあるイベントが変えた `type` / `priority` / `owner` / `due` をイベントから再構築します。同じフィールドを後から exec branch 側のイベントが変えている場合は、exec branch 側を残します。タイトル・説明（本文）、状態遷移に伴うフィールド、登録日時はイベントから元の値を復元できないため再構築しません。
- plan・result・登録簿（`pjr-index.md`）は exec branch 側（再開後の最新の記帳）の内容で解決します。

統合先との競合が翻訳元の版の行だけの場合は、runner が統合の前に解きます。翻訳元の版は、訳の frontmatter の `translated_from.source_hash` と `date`、および `docs/<locale>/translated-from.yaml` の同じ値です。同じ原文を直す項目を並べて流すと、原文と訳の本文は自動で合わさり、この行だけが競合します。プロダクトリポジトリとプロジェクトリポジトリの両方で解きます。

- runner は統合先を exec branch へ取り込み、合わさった原文の SHA-256 を `source_hash` に、両側の新しいほうの日付を `date` に書いて、取り込みの commit を作ります。
- 計算し直すのは、exec branch と統合先のそれぞれで、訳の `source_hash` がその側の原文と一致していた場合だけです。どちらかの側で訳が原文より古ければ、解かずに止まります。
- 原文か訳の本文、またはほかのファイルに競合がある場合も、解かずに止まります。理由には、競合したファイル、計算し直さなかった訳ごとの原因、統合先を取り込む worktree と続け方が入ります。
- 解いた後は、親の検証をすべてやり直し、通った場合だけ統合へ進みます。失敗した場合は統合せずに止まり、取り込みの commit は exec branch に残ります。親の検証を設定しているのに executor の evidence が無い run では、確かめる手段が無いため解きません。
- 解いた訳のファイルは、exec branch の取り込みの commit、プロダクトの merge commit、プロジェクトの統合の commit の本文と、標準出力の `[integrate]` 行、run の `integrate.log` に残ります。プロジェクトの統合の commit は、プロダクトのファイルを `<repo>:<path>` の形で示します。
- 再開の前の統合先の取り込み（`exec run --register ... --resume`、`exec resume`）でも、同じ規則で解きます。

記帳ファイルの解決と翻訳元の版の計算し直しで扱えない競合、または commit hook の失敗で merge commit を作れなかった場合は、runner が `git merge --abort` を実行して統合先を開始前の状態へ戻します。1 件の commit で統合する場合は、途中で失敗しても統合先を変えていないため、abort は行いません（`integrate.log` に記録がある場合の abort 結果は `not required`）。Schedule タスクは `blocked`、register 項目は `waiting` へ遷移し、再開に使う exec branch と worktree は保持します。register の `wait` commit は abort 後に作るため、統合先へ `MERGE_HEAD` を残したまま部分 commit を試みません。block reason には hook の罫線や色を除いた失敗ステップ名、最初のエラー行、Vitest の末尾にある `FAIL`・`Test Files`・`Tests` の集計行を記録します。executor/reporter pipeline では checkpoint と統合段の commit / merge が失敗したときの stdout / stderr 全文と abort 結果を秘匿処理し、同じ run の `integrate.log` に保存します。

register 項目を `waiting` へ遷移したあとは、`wait` commit と、その時点までに統合先へ入った変更を exec branch へ通常 merge します。統合先の `wait` commit に保存済みの個票・イベント・plan・result は、worktree に残る同内容の未 commit 変更を解放してから merge し、これらの記帳パスの競合だけを `wait` commit 側で解決します。それ以外の競合は自動解決せずに同期 merge を中断します。これにより、再開時の merge-base を進めながら、別項目が統合先へ追加した成果を exec branch 側の削除として扱わないようにします。

原因を直した後は、Schedule タスクでは `specdojo exec resume --project <project-id> --task <task-id>`、register 項目では元の `exec run --register ... --worktree --resume` を実行します。成果物を executor に直させる場合は `--resume-from executor` を付けます。runner が統合先を取り込むため、worktree で手動 merge しません。再開の条件と動作は [[specdojo:exec-operation-guide|exec 運用ガイド]] の「blockedタスクの復帰」と「register実行の再開」を参照します。

#### 2.5.3. merge --abort が失敗した場合

`git merge --abort` の前には `git update-index -q --refresh` を実行します。同じ作業ツリーで動く routine などがファイルの stat だけを変えた場合でも、`not uptodate` で abort が失敗しないようにするためです。手動・自動のどちらでも、`git merge --abort` 自体が失敗した場合は、標準エラーに手動復旧の案内が出ます。案内された作業ツリーで状態と失敗原因を確認し、ロックファイルや Git プロセスなどの原因を解消してから次を実行してください。abort が完了するまでは commit や統合再開を行いません。

```bash
git status
git merge --abort
```

#### 2.5.4. stage の控えが残って止まった場合

統合の間、stage していた内容の控えは、統合先のリポジトリの Git の共通ディレクトリの下（`specdojo/merge-staged/` の中の `staged.patch`）にあり、戻し終えると消えます。統合の途中で runner が落ちると控えが残り、同じ作業ツリーへの次の統合は、始める前に止まって控えの場所と戻し方を示します。落ちた後に stage した内容と混ざるおそれがあるため、自動では戻しません。動いている run の控えと、別の作業ツリーの控えでは止まりません。

案内された作業ツリーで、次の順に戻します。`<patch>` は案内に出た `staged.patch` のパスです。

1. 途中の merge が残っているかを確かめます。commit の ID が出れば残っています。

   ```bash
   git rev-parse --verify --quiet MERGE_HEAD
   ```

2. 残っていれば、控えを戻す前に merge を終えます。`git status` を見て競合を直し、落ちた後に自分で stage したものがあれば stage から外してから、次を実行します。merge の取り消しは、落ちた後の変更も失うことがあるため勧めません。

   ```bash
   git merge --continue
   ```

3. 今の stage を見ます。控えと同じ内容がもう stage されていれば、手順 4 は要りません。

   ```bash
   git diff --cached
   ```

4. 控えを当てられるかを確かめてから戻します。当てられないときは index は変わらないため、控えの中身を見て手で stage し直します。

   ```bash
   git apply --cached --check <patch>
   git apply --cached <patch>
   ```

5. 戻ったことを `git diff --cached` で確かめてから、`staged.patch` の入ったフォルダーを消し、統合を再開します。手順 2 で終えた merge がその task のものなら、再開は merge をやり直さずに残りの処理へ進みます。

### 2.6. remove

`remove` は不要になった task worktree を削除します。

```bash
specdojo exec worktree remove \
  --project <project-id> \
  --task <task-id> \
  --delete-branch
```

既定では exec branch を残します。`--delete-branch` を付けた場合だけ、merge 済み branch を `git branch -d` 相当で削除します。

`--force` を付けない `remove` は、次の場合に停止して worktree を残します。プロダクトリポジトリの worktree にも同じ検査を行います。

- commit 対象の未commit変更、または「commit」の停止ガードに当たる変更が残っている。`generated/` などの再生成できるファイルの変更だけなら、破棄して撤去します。
- human タスクの worktree に、commit 対象外の未commit変更が残っている。人が編集したファイルを消さないため、一覧を示して止まります。自動の撤去でも同じです。
- exec branch が現在の HEAD へ未統合である。

`--force` はこれらの検査をすべて飛ばすため、未commit変更が失われ、未統合の worktree も撤去されます。必要な変更が無いことを `status` で確かめてから使ってください。`remove` と `prune` は、exec branch の削除に `-D` 相当の強制削除を使いません。

worktree の削除とブランチの削除は Git 上で1つの原子的な操作にはできません。ブランチ削除に失敗した場合は、worktree が削除済みで exec branch だけが残ったことと Git の失敗理由をエラーへ出力します。自動実行では成果物の統合と task の完了を取り消さず、警告と後述の復旧コマンドを出力します。

#### 2.6.1. 破棄前の退避

失敗で残った worktree と exec branch は、次の実行が作り直す前に破棄します。未commitの変更または統合先に無い commit があるときは、先に `exec-backup/<task>/<UTC>-<乱数>` の形のブランチへ退避し、ブランチ名と確かめ方を表示します。

- 未commitの変更は、未追跡のファイルも含めて、退避のブランチの先頭の commit に入ります。`.gitignore` の対象は入りません。
- run のログと計測も退避のブランチには入らず、統合先の同じ場所へ写します（[[specdojo:exec-outcome-guide|exec結果の判定・再開ガイド]] の「ログの保存と秘匿」）。
- `repos` を宣言した project では、リポジトリごとに退避します。1 つでも退避できないと、どの worktree も破棄せずに止まります。
- 退避のブランチは自動では消えません。内容を確かめ、不要なら `git branch -D <退避のブランチ>` で消してください。
- 退避せずに捨てるのは、`exec run --register` の `--force-restart` と、`remove` の `--force` だけです。

### 2.7. prune

`prune` は、対象 project の exec branch のうち、どの登録済み worktree にも使われていないものを監査します。統合先の作業ツリーで実行してください。

```bash
# 削除せず、孤立したブランチと統合状態だけを確認する
specdojo exec worktree prune --project <project-id> --dry-run

# 現在の HEAD に統合済みの孤立ブランチだけを削除する
specdojo exec worktree prune --project <project-id>
```

判定と削除の安全条件は次のとおりです。

| 状態                                        | 処理                                        |
| ------------------------------------------- | ------------------------------------------- |
| worktree に checkout されている exec branch | 孤立とみなさず、表示・削除の対象外          |
| worktree がなく、現在の HEAD に統合済み     | `--dry-run` では表示のみ、通常実行では削除  |
| worktree がなく、現在の HEAD に未統合       | `kept (not merged)` と表示し、常に保持      |
| `git branch -d` が失敗                      | Git の理由を出力し、終了コード1で停止       |
| exec branch 上から実行                      | merge 先を誤認しないよう、終了コード1で拒否 |

失敗・中断直後の実行は、未統合成果の調査と再開に必要なため worktree とブランチを対で保持します。人が worktree だけを撤去した場合や、撤去とブランチ削除の間でプロセスが中断した場合は `prune --dry-run` で孤立を確認し、統合済みのものだけを整理します。

### 2.8. Git の一時的な失敗の再試行

worktree の checkpoint・commit・merge などで実行する Git コマンドが `fatal: detected dubious ownership` で失敗した場合、共通の Git 実行層は 2 秒、5 秒、10 秒と間隔を広げながら最大 3 回まで待って同じコマンドを再試行し、待ち時間・回数・理由を警告ログへ記録します。作業ディレクトリに `.git` があるにもかかわらず `Not a git repository` で失敗した場合も、一時的な ownership 判定の失敗として同じ間隔と上限を共有します。これらの失敗は所有者が一致していても一時的に起き、すぐの再試行では収まらないことがあるためです。作業ディレクトリに `.git` がない場合や、3 回とも失敗した場合は従来どおり失敗として報告し、それ以外の Git エラーをこの条件では再試行しません。

`git worktree add` は、worktree と branch を作成した後で一時的な失敗を返す場合があるため、同じコマンドを再実行する前に作成結果を照合します。目的の path・branch・分岐元 commit がそろっていれば作成済みとして続行します。branch だけが同じ分岐元 commit に作られた部分状態は、その branch と未登録 path を片付けてから再試行します。branch が異なる commit を指す場合や別の worktree で使われている場合は削除せず、競合を報告して停止します。

## 3. complete / blockの記録

分割コマンドは状態 event を更新しないため、成果物確認後に人が明示的に `complete` または `block` を実行します。

`sync.enabled: true` の project では、`complete` と `block` がイベントを専用ブランチへ commit・push するため、人の commit は要りません。

同期を使わない project では、人が書いたイベントは、書いた人が成果物と合わせて commit します。runner の記帳 commit（`exec run` / `exec resume` / `exec cycle` の終わり）が拾うのは、`by` が `.specdojo/agent-members.yaml` の agent のイベントだけです。

```bash
specdojo exec complete \
  --project <project-id> \
  --task <task-id> \
  --by <actor> \
  --msg "worktree result verified"  # --msg は省略可（省略時は "complete task"）
```

完了条件を満たせない場合は result に状況を記録し、`block` を使います。

```bash
specdojo exec block \
  --project <project-id> \
  --task <task-id> \
  --by <actor> \
  --msg "waiting for clarification"
```

## 4. ベースブランチの取り込み

`worktree merge` は exec branch を現在のブランチへ統合する一方向のコマンドです。逆に task worktree 側へベースブランチ（統合先ブランチ）の最新を取り込む操作は Git の標準機能で行います。worktree はリポジトリの ref を共有するため、ローカルブランチの取り込みに `fetch` は不要です。

task worktree のディレクトリ内で、未 commit の変更が無いことを確かめてから、取り込む commit を確認して merge します。

```bash
git status --short
git log --oneline HEAD..<base-branch>
git merge <base-branch>
```

取り込み後は生成物が取り込み前の状態のままなので、作業を続ける前に `specdojo build` で再生成します。

SpecDojo 本体のリポジトリを開発する場合は、同期用の script `npm run worktree:sync` も使えます。配布物には含まれないため、利用者の環境では使えません。ベースブランチは主の作業ツリーが checkout しているブランチから自動判定し、`--base <branch>` または環境変数 `SPECDOJO_WORKTREE_BASE_BRANCH` で指定できます。ほかのオプションは `npm run worktree:sync -- --help` で確認します。本体の再生成には `npm run build && npm run docs:generate` を使います。
