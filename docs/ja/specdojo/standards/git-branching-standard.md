---
specdojo:
  id: specdojo:git-branching-standard
  type: standard
  status: ready
---

# Git ブランチ運用標準

Git Branching Standard

プロジェクトドキュメントと型をまとめて管理するプロジェクトリポジトリで、プロジェクト単位の変更と task 単位の自動実行を安全に統合するためのブランチ構成、命名、統合方向、保護条件を定義します。具体的な操作は [branch-workflow-guide.md](../guides/branch-workflow-guide.md) を参照してください。

## 1. 目的・適用範囲

- 一つのリポジトリで `prj-xxxx` 単位のプロジェクトを管理し、プロジェクトごとに feature 作業または SpecDojo exec を実行する場合に適用します。
- `main`、プロジェクト統合ブランチ、feature ブランチ、exec ブランチの責務と統合方向を規定します。
- Git worktree を使わない作業にも命名と統合方向を適用し、worktree を使う場合はベースブランチの解決条件を追加で適用します。
- これらのブランチに積む commit のメッセージ規約も規定します。

## 2. 基本方針

- `main` はリポジトリ全体で共有する安定した統合点とし、プロジェクト進行中の未統合変更を直接蓄積しません。
- 各プロジェクトは `project/<project-id>/develop` を中核の統合ブランチとし、そのプロジェクトの feature と exec の分岐元・統合先を一つにします。
- 人が管理する feature、SpecDojo が管理する exec、対話型 agent の常設 worktree を名前空間とライフサイクルで分離します。
- 統合方向を固定し、task ブランチから `main` へ直接変更が流入する経路を作りません。
- 決まりは特定のホスティングサービスに依存しない言葉で書きます。「レビュー単位」は、作成者以外がレビューし、検査の合格を確かめてから merge する変更のまとまりを指します（GitHub では Pull Request）。レビュー単位で作成者以外のレビューを省けるのは、`単独運用でのmainへの昇格` の条件を満たす昇格だけです。設定の手順は [[specdojo:branch-workflow-guide|ブランチワークフローガイド]] を参照してください。

## 3. ブランチの種類と命名

| 種類             | 命名パターン                                    | 必須                            | 分岐元                    | 統合先                                                                  | 管理主体         |
| ---------------- | ----------------------------------------------- | ------------------------------- | ------------------------- | ----------------------------------------------------------------------- | ---------------- |
| 安定統合         | `main`                                          | ○                               | -                         | -                                                                       | リポジトリ管理者 |
| プロジェクト統合 | `develop` または `project/<project-id>/develop` | ○                               | `main`                    | `main`                                                                  | プロジェクト     |
| feature          | `feature/<project-id>/<topic>`                  | ○                               | 対象 project の `develop` | 対象 project の `develop`                                               | 人               |
| exec             | `exec/<project-id>-<task-id>`                   | ○                               | 実行時の統合先            | 単独運用は対象 project の `develop`。複数人運用はそこから切った feature | SpecDojo CLI     |
| sync             | `project/<project-id>/sync/<kind>`              | 複数人運用で○。単独運用では標準 | `develop`                 | `develop`（一方向。lease は統合しない）                                 | SpecDojo CLI     |
| release          | `release/<版>`                                  | 任意                            | `develop`                 | `main`。公開の後に `main` を `develop` へ merge する                    | プロダクト管理者 |
| hotfix           | `hotfix/<topic>`                                | 任意                            | `main`                    | `main` と `develop`                                                     | プロダクト管理者 |

- `<project-id>` は対象プロジェクトの ID と一致させます。
- プロジェクト統合ブランチの名前は `projects.<project-id>.integration_branch` で決めます（省略時は `project/<project-id>/develop`）。名前の選び方は `別リポジトリ構成のブランチ` に従います。
- `release/<版>` は、プロダクトリポジトリでマイナーの公開の準備をする間だけ使います。常設のブランチにはしません。切らない場合は `develop` を `main` へ取り込みます。どちらの場合も、`main` の上で版を付けます。
- `<topic>` は英小文字、数字、ハイフンを使い、変更の目的を識別できる名前にします。`release` と、パッチのリリース用の `hotfix` だけは、出す版をそのまま使います（例: `release/0.23.0`、`hotfix/0.22.1`）。
- `<task-id>` は対象 schedule task の ID から機械的に導出します。
- sync ブランチは、記帳をリモートで共有するための専用ブランチです。単独運用でも使うのを標準とし、手元だけで開発する場合に限って省きます。`<kind>` は `register`・`exec-events`・`routine` と、routine の報告を公開する `routine-reports` で、将来ほかのものを共有するときは `sync/` の下に足します。以前の設定 `register_sync` が使った 1 本の `project/<project-id>/register` は 0.19.0 で廃止しました。移し替えは [[specdojo:register-operation-guide|登録簿運用ガイド]] に従います。置くもの、書き手、統合の有無は `developへ入る3層の変更経路` と `運用規模ごとの必須条件` に従います。
- 新規作成する feature には project ID を含めます。既存の `feature/<topic>` は進行中の作業が完了するまで使用できます。ただし、別リポジトリ構成のプロダクトリポジトリでは `feature/<topic>` を新規にも使えます。

### 3.1. 対話型 agent の常設 worktree

対話型オーケストレーターを隔離して起動する常設 worktree は、ブランチを `worktree/<name>`、配置を `../worktrees/<name>` とします。`<name>` は英小文字、数字、ハイフンを使い、どの agent のものか分かる名前にします（例: `claude-work`、`codex-work`）。

- `worktree/` は常設の agent 作業ブランチを表す名前空間です。task ごとに作成・削除する `exec/` と区別し、`git branch --list "worktree/*"` で一括列挙できるようにします。
- 起動スクリプトは、既存 worktree の実際のブランチが `worktree/<name>` と一致することを確認します。不一致の場合は agent を起動せず、先に未コミット変更と独自 commit を確認して移行します。起動スクリプト（`tools/worktree/open-agent-worktree.sh`）は SpecDojo 本体のリポジトリにだけあり、npm package には含まれません。
- Claude Code の `--worktree` は、ブランチを `worktree-<name>`、配置を `.claude/worktrees/<name>` に固定して他の agent と揃えられないため使用しません。全 agent で `git worktree add` を使用します。

### 3.2. project ごとの常設の作業ツリー

同じリポジトリで複数の project の run を並べて実行するときは、project ごとに常設の作業ツリーを用意します。`exec run` は実行時に checkout しているブランチを統合先とするため、project ごとにその `develop` を checkout した作業ツリーが必要になります。

- **配置と対象ブランチ**: その端末で主に扱う project を本体の作業ツリー（`<repo>`）に置き、ほかの project を `../<repo>-<project-id>` の worktree に置いて `project/<project-id>/develop` を checkout します。統括（`coordinator`）を使うときは統括を本体に置きます。運用中に統括を足すときは、本体の project を動かさず、統括を隣の `../<repo>-<project-id>` に置く形も使えます。置き場が既定と違う worktree では、その worktree の手元の設定（`.specdojo/specdojo.local.config.json`）で `external_projects` の `path` を差し替えます（詳細は [[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] の「ローカル設定」を参照）。
- **命名**: 隣に置く別のリポジトリ（例: `<repo>-lp` など）と区別するため、ディレクトリ名の末尾は必ず `<project-id>` とします。
- **対話型 agent の常設 worktree との違い**: 「対話型 agent の常設 worktree」はエージェント隔離用の `worktree/<name>` ブランチを `../worktrees/<name>` に置くものであり、project の統合先 `project/<project-id>/develop` を常設する本節の作業ツリーとは目的・ブランチ・配置が異なります。
- **`../worktrees/` に置かない理由**: `../worktrees/` は feature・exec など作っては消す worktree 専用とします。SpecDojo が作る Dev Container の構成（`init --devcontainer`・`devcontainer scaffold` が書く `devcontainer.json` の mount）では、リポジトリの親ディレクトリ（`..`）を bind mount する一方、`worktree_base`（既定 `../worktrees`）は名前付きの volume に mount されるため、ホストから見えず volume を削除すると中身も消えます。常設する project の作業ツリーは bind mount 範囲の `../<repo>-<project-id>` に置きます。

### 3.3. 別リポジトリ構成のブランチ

プロジェクトリポジトリとプロダクトリポジトリを分けた構成（[[specdojo:docs-structure-guide|ドキュメント構成ガイド]] の「別リポジトリ構成」）では、プロジェクトリポジトリを `main` で始め、`main` には共通の土台（SpecDojo の導入と初期設定）と、全 project の設定（`.specdojo/specdojo.config.json` の 1 ファイル）を置きます。project の文書と登録簿は `main` に置かず、統合ブランチに置きます。project の統合ブランチは既定の `project/<project-id>/develop` とし、`main` から分けます。プロダクトリポジトリは `develop` 1 本を推奨します。プロダクト側にブランチの決まり（GitHub flow など）がある場合は、推奨よりその決まりを優先し、決まりに合う統合先を `repos[].integration_branch` で宣言します。

| リポジトリ                         | 統合ブランチ                                                                             | 作業ブランチ                                                                                                                                               |
| ---------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| プロジェクトリポジトリ             | project ごとの `project/<project-id>/develop`（既定。設定に書かない）。`main` から分ける | `feature/<project-id>/<topic>`・`exec/<project-id>-<task-id>`・`project/<project-id>/sync/<kind>`                                                          |
| プロダクトリポジトリ（推奨の構成） | `develop`。`repos[].integration_branch: "develop"` で宣言する                            | `feature/<project-id>/<topic>`・`feature/<topic>`（exec の既定の作業ブランチも同じ形）・公開の準備の `release/<版>`・公開後の急ぎの修正の `hotfix/<topic>` |

- `main` への最初の commit は、使う project の設定をすべて足した後、土台と一緒に利用者が 1 回で行います。project の文書ができているときは、その `base_path` を除いて commit します。対話型オーケストレーターは `main` に commit せず、利用者の承認を得て統合ブランチを作って切り替え、project の文書をそこへ commit します。
- 運用中の設定の変更は、`main` から切ったブランチで commit し、利用者が `main` へ取り込みます。その後、使う project の統合ブランチへ `main` を取り込みます。設定を統合ブランチに置いている既存のリポジトリは、そのまま使えます。統括や 2 つ目の project を足すときに、先に設定を `main` へ取り込みます。
- 2 つ目以降の project も `main` から分けます。先に、`main` から切ったブランチで `specdojo project add` を実行して共有の設定に project を足し、利用者が `main` へ取り込みます。その後に `specdojo project prepare` で統合ブランチと作業ツリーを用意します。全 project の設定を `main` の 1 つのファイルにまとめ、統合ブランチごとに設定が分かれないようにするためです。手順は [[specdojo:branch-workflow-guide|ブランチワークフローガイド]] の「2つ目以降のprojectを足す」に従います。run を並べて実行するときは、`project ごとの常設の作業ツリー` に従って作業ツリーを分けます。ほかの project の統合ブランチからは分けません。その project の途中の記録が入るためです。
- `develop` 1 本で運用しているリポジトリ（`git init -b develop` で始めたもの）は、そのまま使えます。`init` と `config init` は、`develop` の上で作った project の設定に `"integration_branch": "develop"` を書きます。`project add` はこの値を書かないため、足した project にも同じブランチを使うときは、足す側の設定に同じ値を手で書いて共有します。この構成では、足した project が前の project の記録を含み、同じブランチを 2 つの作業ツリーで開けないため、project ごとに run を並べて実行できません。project ごとのブランチへの移行は必須としません。
- プロダクトリポジトリの `feature/<topic>`・`release/<版>`・`hotfix/<topic>` を除き、作業ブランチと sync ブランチの名前には project ID を残します。変更の所属と記帳の書き先を project ごとに分けるためです。プロダクトリポジトリでは、SpecDojo exec も既定で `feature/<topic>`（topic は個票のファイル名から取る）を作業ブランチにします。手で作った同じ名前のブランチがあると exec は開始前に止まるため、topic を変えるか `repos[].branch_template` で名前の形を変えます（[[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] の「`repos`のキー」）。
- `hotfix/<topic>` は公開した版の `main` から切り、`main` へレビュー単位で取り込んで版を付けた後、`develop` へも merge します。`release/<版>` と `hotfix/<topic>` は、プロジェクトリポジトリでは切りません。使い分けは `マイナーとパッチのリリースのブランチ` に従います。
- 同じリポジトリにプロダクトと project を置く構成（同一リポジトリ構成）でも、project ごとの `project/<project-id>/develop` を使います。

### 3.4. マイナーとパッチのリリースのブランチ

プロダクトの版を、まとめて出すマイナーと、不具合の修正を中心に出すパッチに分けるときは、次の 2 つを使い分けます。常設の統合ブランチは `develop` の 1 本のままにします。

| 項目                | `release/<版>`（例: `release/0.23.0`）                  | `hotfix/<版>`（例: `hotfix/0.22.1`）                                                                                        |
| ------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 出すもの            | マイナー                                                | パッチ                                                                                                                      |
| 切る時点            | 公開の準備を始めるとき                                  | パッチを出すと決めたとき                                                                                                    |
| 切る元              | `develop`                                               | 公開した版の `main`                                                                                                         |
| 入れてよい変更      | 公開の前の不具合の直し、版の番号、変更履歴              | 公開した版の不具合の修正と、experimental への小さな追加・変更（どちらも利用者の移行の作業が要らない物）、版の番号、変更履歴 |
| 入れない変更        | 新機能、動きの変更。`develop` で次の版へ入れる          | 未公開の変更。`develop` を merge しない                                                                                     |
| `main` への取り込み | レビュー単位で昇格し、`main` の上で版を付ける           | 同じ                                                                                                                        |
| 公開の後            | `main` を `develop` へ merge し、その後にブランチを消す | 同じ                                                                                                                        |

マイナーのブランチ（`release/<版>`）は次のように使います。

- マイナーに入れる変更（新機能、動きの変更、利用者の移行の作業が要る変更）は `develop` にまとめます。公開の準備を始めるときに `develop` から `release/<版>` を切ると、その後に `develop` へ入れた変更は次の版に入ります。公開の候補を固めている間も、`develop` で次の版の変更を続けられます。
- 公開の準備の間に `develop` の変更を止められるときは、`release/<版>` を切らずに `develop` から昇格できます。
- 公開の前に見つかった不具合は、`release/<版>` で直します。先に `develop` で直した修正を入れるときは、その commit だけを `git cherry-pick -x` で写します。`develop` を `release/<版>` へ merge しません。次の版の変更が混ざるためです。
- 公開した後、`main` を `develop` へ merge します。`release/<版>` での直し、版の番号、変更履歴は、この merge で `develop` へ入ります。その後に `release/<版>` を消します。次のマイナーでは、`develop` から切り直します。
- 公開まで長引き、`release/<版>` での直しを `develop` でも先に使いたいときは、途中で `release/<版>` を `develop` へ merge できます。向きはこの一方向だけです。版の番号と変更履歴が衝突したときは、`develop` 側に次の版の未公開の節を残します。途中で取り込んだ場合も、公開の後の `main` から `develop` への merge は省きません。昇格の merge commit を `develop` の祖先にするためです。

パッチのブランチ（`hotfix/<版>`）は次のように使います。

- パッチのブランチは、出すと決めた時点で `main` から切ります。1 つの版に複数の修正をまとめられます。`develop` からは切りません。未公開の変更が混ざるためです。
- 不具合の修正のほかに入れてよいのは、experimental の機能への小さな追加と変更で、利用者の移行の作業が要らないものだけです。変更履歴に書きます。安定度の区分と、変更をどの版で出すかは、[[specdojo:command-reference|CLIコマンドリファレンス]] の「安定度の区分（stable / experimental）」に従います。それだけのためにパッチを出すことは勧めません。
- 公開した版にもある不具合は、先にパッチのブランチで直します。`main` へ取り込んで公開した後、`main` を `develop` へ merge します。同じ直しを 2 回書かないためです。
- 先に `develop` で直した修正をパッチにも入れるときは、その commit だけを `git cherry-pick -x` でパッチのブランチへ写します。`develop` を merge しません。
- `develop` への取り込みを終えたら、パッチのブランチを消します。次のパッチは、新しい `main` から切り直します。
- 公開した版に無い不具合（`develop` で入れたもの）は、`develop` で直します。マイナーの公開の準備中にその版で見つかったものは、`release/<版>` で直します。
- パッチ用の常設のブランチは作りません。取り込み忘れで `develop` とずれやすいためです。前のメジャーの保守と次のメジャーの開発を並べる時期になったら、常設のブランチを足すかを決めます。

## 4. 分岐・統合の規範

標準の変更経路は次のとおりです。

```text
main
└─ project/<project-id>/develop
   ├─ feature/<project-id>/<topic>
   │  └─ exec/<project-id>-<task-id>   （複数人運用）
   └─ exec/<project-id>-<task-id>      （単独運用）

project/<project-id>/sync/register        ──(一方向 merge)──> project/<project-id>/develop
project/<project-id>/sync/exec-events     ──(一方向 merge)──> project/<project-id>/develop
project/<project-id>/sync/routine-reports ──(一方向 merge)──> project/<project-id>/develop
project/<project-id>/sync/routine         （lease の置き場。統合しない）
```

| 操作                                     | 判定基準                                                                                                                    |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| project `develop` の作成                 | `main` の確認済み commit から分岐している                                                                                   |
| feature の作成と統合                     | 対象 project の `develop` の commit から分岐し、その `develop` に統合している。別 project や `main` へ直接統合しない        |
| exec の作成と統合                        | 対象 project の `develop`、または複数人運用ではそこから切った feature から分岐し、同じブランチに統合している                |
| project `develop` の `main` への統合     | 必要な検証とレビュー（`単独運用でのmainへの昇格` に当たる間は本人の確認）が成功し、変更範囲と未解決事項を確認している       |
| `main` の project `develop` への取り込み | 共有中の `develop` の履歴を書き換えず、merge で取り込んでいる                                                               |
| `release/<版>` の作成と統合              | プロダクトリポジトリの `develop` から分岐し、`main` へ統合している。公開の後に `main` を `develop` へ merge している        |
| `hotfix/<topic>` の作成と統合            | プロダクトリポジトリの公開した版の `main` から分岐し、`main` へ統合している。その後に `main` を `develop` へ merge している |

- `exec run --worktree` と `exec worktree merge` は、実行した現在ブランチを統合先とします。実行前に、単独運用では対象 project の `develop`、複数人運用ではそこから切った feature であることを確認します。
- 宣言したプロダクトリポジトリの統合先は、`exec run` の `--integration-branch <repo>=<branch>`、`repos[].integration_branch`、そのリポジトリで checkout しているブランチの順に決まります。`repos[].integration_branch` を書かない場合は、実行前にそのリポジトリの現在ブランチも確認します。
- feature または exec の統合後も project の完了判断までは `develop` を保持します。
- project `develop`、`release/<版>`、`hotfix/<topic>` から `main` への統合はレビュー単位で行います。`release/<版>` と `hotfix/<topic>` に入れてよい変更は `マイナーとパッチのリリースのブランチ` に従います。

### 4.1. developへ入る3層の変更経路

project `develop` へ入る変更は、変更の作成主体と事前レビューの要否により次の3層へ分けます。

| 層  | 変更の種類                                                    | 作業ブランチ                                                                        | `develop` への統合方法                                                                                                                                     |
| --- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | SpecDojo exec が task 単位で自動実行する変更                  | `exec/<project-id>-<task-id>`                                                       | 単独運用は runner が 1 件の commit で統合する。複数人運用は runner が feature へ 1 件の commit で統合し、その feature をレビュー単位で統合する             |
| 2   | 人または対話型 agent が内容を書いた実装、設定、規範・設計文書 | `feature/<project-id>/<topic>`                                                      | 差分のレビューを経て merge する（方法は `運用規模ごとの必須条件` を参照）                                                                                  |
| 3   | register の起票・close・状態遷移と、schedule の実行のイベント | `project/<project-id>/sync/<kind>`。`sync` を無効にした単独運用は project `develop` | `sync` を無効にした単独運用は直接 commit する。ほかは sync ブランチへ push し、手元で一方向に merge する。リモートへは層1・層2のレビュー単位と一緒に入れる |

層1の実行（Schedule タスクと、`exec run --register` の register 項目）では、runner が merge 後の内容を統合先の先端に載せた 1 件の commit を作り、統合先を fast-forward で進めます。統合先の既存の commit は書き換えず、rebase と squash merge は使いません。競合の解決が要る場合などは `--no-ff` の merge commit になります（[[specdojo:exec-worktree-guide|exec worktree運用ガイド]] の「自動実行の merge」）。

層2と層3の境界は、変更内容に事前レビューの価値があるかで判断します。実装、設定、本文、判断内容のようにレビューで誤りを発見できる変更は、コマンドで生成・記録した場合でも層2です。層3は、既に決まった実行事実を register へ記帳するだけで、内容の判断を伴わない変更に限定します。記帳と内容変更が同じ作業に含まれる場合は、全体を層2として扱います。

sync ブランチ（名前は既定値）に置くものと統合の有無は次のとおりです。

| ブランチ                                    | 置くもの                                                                      | `develop` への統合 |
| ------------------------------------------- | ----------------------------------------------------------------------------- | ------------------ |
| `project/<project-id>/sync/register`        | 登録簿の個票とイベント（`controls/project-register/`）                        | 一方向に merge     |
| `project/<project-id>/sync/exec-events`     | schedule の実行のイベント（`execution/exec/events/` の claim・complete など） | 一方向に merge     |
| `project/<project-id>/sync/routine-reports` | routine の日次報告（`execution/reports/`）                                    | 一方向に merge     |
| `project/<project-id>/sync/routine`         | routine の lease の取得・完了の印（`execution/routines/leases/`）             | 統合しない         |

- sync ブランチはリモートを正本とします。push のたびに、自分の範囲の外のファイルを含む commit と、`sync/register` では形や schema に反する記録を、CI の検査で止めます。
- sync ブランチは、人の承認なしで手元の統合ブランチ（または、そこから切った feature）へ自動で取り込みます。ホスティングサービスの自動 merge には頼りません。CLI が自動で取り込まない場面では、作業の前に `specdojo register branch-merge` を実行します。
- リモートの統合ブランチへは、取り込みの merge commit だけを送らず、次にレビューを経て統合する変更と一緒に入れます。その間、リモートの統合ブランチの記帳は sync ブランチより遅れます。最新の記帳が要る CI は、処理の前に `specdojo register branch-merge` を実行します。
- run の記録と grade の結果は exec の成果と組で生まれるため、sync ブランチに置かず `develop` 側に残します。
- runner は register の状態遷移と対応結果を `sync/register` へ push し、exec ブランチには個票の変更を含めません。
- `develop` では、sync ブランチに置くファイルを直接変えません（hook と CI で止めます）。
- 別のプロジェクトから `external_projects` で起票する場合も `sync/register` へ push し、`develop` へ直接 push しません。

有効にする設定は [[specdojo:specdojo-config-reference|設定リファレンス]] の `sync`、作成・同期・取り込み・検査・復旧の手順は [[specdojo:register-operation-guide|登録簿運用ガイド]] の「専用ブランチへの同期（v0.10.0）」を参照してください。

層3を例外にできるのは、register ID が連番ではなく乱数で採番され、index と view の生成物が `.gitignore` で Git 管理対象外になっており、Git 管理する実体が項目単位の個票と event に分かれているためです。これらの前提が成立しない register や、同じ正本ファイルを複数人が更新する記帳には例外を適用せず、層2として扱います。

exec に流す `todo` の個票と実行に必要な記帳は、実行前に project `develop` へ統合するか、sync ブランチへ公開して実行するブランチに取り込んでおかなければなりません。`exec run --worktree` は現在ブランチの commit を起点に worktree を作ります。どちらの経路にもなく、feature にだけ存在する `todo` は実行対象にしません。

### 4.2. 運用規模ごとの必須条件

3層の分類、feature の分岐元・統合先、および exec 対象の記帳を事前に共有する制約は、運用規模にかかわらず適用します。運用基盤に関する条件は次のように区別します。

| 条件                                        | 単独運用                                                                                                                                                        | 複数人・複数 actor 運用                                                                                                                                         |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 層1・層2の統合レビュー                      | 層1は不要。層2は、作成者と独立した承認者が参加していない期間は、ローカルの差分確認と `--no-ff` merge をレビュー単位の代替にできる。リモートの有無では判断しない | レビュー単位を必須とする                                                                                                                                        |
| `main` への昇格の承認                       | 独立した承認者がいない間は、`単独運用でのmainへの昇格` の条件を満たせば本人の確認で昇格できる                                                                   | 作成者以外の 1 名以上の承認を必須とする                                                                                                                         |
| project `develop` のサーバー側の保護        | 省略できる                                                                                                                                                      | 必須。下記の条件をサーバー側で強制する                                                                                                                          |
| sync ブランチ                               | 標準とするが、必須ではない。手元だけで開発する場合は `sync` を無効にし、層3の記帳を project `develop` へ直接 commit してよい                                    | 必須。層3の記帳に使う。直接の push は各 sync ブランチの範囲に限る                                                                                               |
| feature を切る前の project `develop` の同期 | リモートを使わない場合は省略できる                                                                                                                              | 必須。リモートの `develop` を取り込み、手元だけにある commit が sync ブランチの取り込みとリモートの取り込みの merge だけであることを確認してから feature を切る |

複数人・複数 actor 運用の統合ブランチと `main` では、次をすべてサーバー側で強制します。強制できないホスティングサービスやプランのリポジトリは、この運用に使いません。

- 直接の push、force-push、ブランチの削除を、管理者を含む全員に禁止する。
- 作成者以外の 1 名以上の承認がなければ merge できない。
- 必須の検査が合格しなければ merge できない。
- 保護の例外（bypass）を誰にも許可しない。exec の成果を統合する actor や CI も例外にしない。

手元の hook と CLI の検査は、誤りを早く見つける補助です。迂回でき、導入していない環境では動かないため、サーバー側の強制の代わりになりません。GitHub では、この条件を branch protection または ruleset で設定します。

複数人・複数 actor 運用へ移る前に、次をすべて準備します。

- project `develop` と `main` に、上記のサーバー側の保護を設定している。
- `sync` を有効にし、sync ブランチをリモートに作成している。
- sync ブランチへの push を `register branch-check` で、`develop` での直接の変更を `register branch-guard` で検査する hook と CI がある。SpecDojo が配る workflow はこの 2 つを含まないため、CI へは各リポジトリで組み込みます。

準備できない猶予期間は単独運用の条件を複数人運用へ流用せず、対象、理由、期間、復帰条件を project register に記録します。

### 4.3. developからmainへの昇格方式

project `develop` から `main` への昇格は、`develop` の先端を第2 parent とする merge commit を必ず作ります。ローカルで再現する場合は `git merge --no-ff`、ホスティングサービス上で統合する場合は merge commit を作る方式を選びます。squash merge、rebase merge、一時ブランチでの rebase / cherry-pick、特定 commit の除外は、元の `develop` との祖先関係を記録しないため使用しません。`release/<版>` または `hotfix/<topic>` から昇格するときも、そのブランチの先端を第2 parent とする同じ方式を使い、公開の後に `main` を `develop` へ merge します。

この方式で「まとめる」対象は物理的な commit 数ではなく、`main` の first-parent 履歴です。`develop` の細かな commit は監査と `register history` のために DAG へ保持し、プロダクト変更を追うときは次の表示を正規の履歴とします。

```bash
git log --first-parent --oneline main
```

昇格 merge commit の subject は昇格した変更範囲を要約し、レビュー単位から検証結果、承認、未解決事項を追跡できるようにします。通常の `git log` では `develop` の詳細 commit も表示されます。first-parent 表示で1昇格を1行に集約しながら、次の性質を維持することが採用理由です。

- 昇格済みの `develop` commit がすべて `main` の祖先となり、次回の昇格で再び未マージ扱いになりません。
- `main` の更新を共有中の `develop` へ通常の merge で取り込めます。fast-forward できる場合も履歴を書き換えません。
- push 済み commit の ID と到達可能性を保ち、Git 履歴へフォールバックする監査情報を失いません。

昇格後は、昇格対象だった `develop` の先端が `main` の祖先であることを `git merge-base --is-ancestor` で確認します。

#### 4.3.1. 昇格方式の適用開始

本方式は、**本規約の適用後に行う昇格から有効になります**。それ以前に作られた `main` の first-parent 履歴は集約されません。

`develop` を第2 parent とする merge commit を `main` 上で作らず、`main` 上へ取り込む merge を `develop` 側で実行して `main` を fast-forward した場合、`main` の first-parent 系列は `develop` の詳細 commit を辿ります。過去にこの形で昇格した区間では、`git log --first-parent main` に exec / register の遷移 commit がそのまま現れます。

既存の first-parent 系列を集約するには push 済み履歴の書き換えが必要であり、本規約は書き換えを禁止します。したがって過去区間はそのまま残します。読み手は、集約された first-parent 表示が得られるのは本規約適用後の区間である、と理解して利用します。

昇格を行う担当者は、merge の向きが逆にならないよう次を確認します。`main` を checkout した状態で `develop` を merge する、またはレビュー単位の統合先を `main`、統合元を `develop` として merge commit を作る方式を選びます。

#### 4.3.2. 単独運用でのmainへの昇格

作成者と独立した承認者が参加していない単独運用の間は、次の条件をすべて守れば、作成者以外の承認がなくても本人の確認で `main` へ昇格できます。`release/<版>` と `hotfix/<topic>` からの昇格も同じです。

- **merge commit**: `developからmainへの昇格方式` に従い、レビュー単位を merge commit で統合します。
- **必須の検査の合格**: 必須の検査がすべて合格してから統合します。検査の必須は外しません。
- **本人の確認**: 昇格する人が、変更範囲・検証結果・未解決事項を確認し、確認した日と一緒にレビュー単位へ残します。作成者以外の承認とは区別し、「本人の確認」と書きます。agent の確認では代えません。
- **承認者が加わったら戻す**: 独立した承認者が加わった時点で、作成者以外の 1 名以上の承認を必須に戻します。次の昇格からは本人の確認では昇格できません。

外せるのは `main` のサーバー側の保護のうち承認の必須だけです。直接の push、force-push、ブランチの削除の禁止は続けます。複数人・複数 actor 運用と、`承認ゲートと PR 強制条件` の残りの 2 ケースには、この条件を使いません。

## 5. 同期・履歴・保護

- `main` と共有中の project `develop` では force-push と履歴を書き換える rebase を禁止します。
- 公開済みで他の作業者が参照する feature では、合意なく force-push または rebase を行いません。
- `main` の更新は、少なくとも `main` への昇格の前と、昇格後も project `develop` を使い続けるときの次の作業の前に、project `develop` へ merge します。
- feature worktree は対象 project の `develop` を明示的なベースとして同期します。
- 複数プロジェクトを並行する場合、main worktree の現在ブランチによるベース自動判定だけに依存せず、対象 project の `develop` を指定します。
- `main` は運用規模によらずサーバー側で保護し、直接の push を禁止し、レビュー単位と最低 1 名の承認、必須の検査の合格を merge 条件にします。承認の必須だけは、`単独運用でのmainへの昇格` に当たる間は外せます。複数人・複数 actor 運用で強制する条件は `運用規模ごとの必須条件` に従います。
- リポジトリの統合方式は merge commit を作る方式だけを許可します。`main` では `developからmainへの昇格方式` を守るため、統合ブランチでは sync ブランチとの祖先関係を保つためです。祖先関係が失われると、`register branch-guard` が取り込んだ記帳を直接の変更とみなします。
- 承認者はパスごとに宣言し、その承認をサーバー側で必須にします（GitHub では `CODEOWNERS` と Code Owners のレビュー必須の設定）。`main` はリポジトリ管理者、各 project の承認対象は当該 project の承認権限者（PO / CCB）を割り当てます。

### 5.1. mainへの直接pushを防ぐ防護柵

`main` への push を拒む検査を入れた Lefthook の `pre-push`（`config scaffold --lefthook --protect-main` などで生成）は、Git が標準入力へ渡す各更新の remote ref を検査し、リモート名にかかわらず `refs/heads/main` への更新を拒否します。`project/<project-id>/develop`、feature、exec など他の remote ref への push は、この検査では妨げません。拒否されたら、`developからmainへの昇格方式` に従ってレビュー単位で昇格します。

このフックはローカルの誤操作を早期に止める防護柵であり、アクセス制御の境界ではありません。`--no-verify` で迂回でき、Lefthook を導入していない環境では実行されません。実際の境界は `main` のサーバー側の保護です。

実際に push せず判定を確認するには、Git の `pre-push` 入力と同じ4フィールドをスクリプトへ渡します。次のコマンドは終了コード1で拒否メッセージを表示します。

```bash
printf '%s\n' 'refs/heads/local LOCAL refs/heads/main REMOTE' \
  | node tools/specdojo-pre-push.mjs --protect-main
```

SpecDojo 本体のリポジトリでは、入口が `tools/protect-main-push.mjs`（引数なし）です。

### 5.2. 対話型オーケストレーターの push の範囲

対話型オーケストレーターは `git push` を使わず、`specdojo guarded-push` で次のブランチだけを送ります。`main`・`exec/*`・sync ブランチ・タグ・他 project の作業ブランチと、プロジェクトリポジトリの `release/*`・`hotfix/*` は送りません。sync ブランチは `register branch-push` などの SpecDojo のコマンドが送ります。

送る前に `specdojo push-range` でブランチ・remote・commit の範囲と件数を示し、送るたびに利用者の承認を得ます。手順は [[specdojo:orchestrator-operation-guide|オーケストレーター運用ガイド]] を参照してください。

| 送り先                                          | 送れるブランチ                                                                                                                             |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| プロジェクトリポジトリ                          | 設定した統合ブランチ（`develop` または `project/<project-id>/develop`）、`feature/<project-id>/<topic>`                                    |
| 宣言したプロダクトリポジトリ（`--repo <name>`） | `repos[].integration_branch`（省略時は `develop`）、`feature/<project-id>/<topic>`、`feature/<topic>`、`release/<topic>`、`hotfix/<topic>` |

統合ブランチを直接送るのは単独運用に限ります。複数人・複数 actor 運用では feature だけを送り、統合ブランチへはレビュー単位で入れます。

統合ブランチの名前が `develop` と `project/<project-id>/develop` のどちらでもない設定では送りません。プロダクトリポジトリの `feature/<topic>` の `<topic>` は `/` を含まない 1 段の名前に限り、project ID と同じ名前は除きます。`feature/<other-project-id>/<topic>` を他 project の作業ブランチとして送らないためです。

プロダクトリポジトリが `repos[].preview_branch`（例: 文書サイトの開発中の版を出す `site/next`）を宣言している場合に限り、そのリポジトリの統合ブランチの先端を公開用のブランチへも送れます。`release/*` は公開用のブランチとして宣言できません。リモートの公開用のブランチが統合ブランチの祖先である fast-forward だけを許し、統合ブランチ以外を元にした送信は送りません。stable（タグ・`main`）の公開は引き続き利用者が行います。

## 6. ブランチの完了・削除

| ブランチ          | 削除できる条件                                                                               | 保持する条件                                    |
| ----------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| feature           | 変更が project `develop` に統合され、未退避の作業がない                                      | レビュー中、競合解消中、未統合 commit がある    |
| exec              | SpecDojo の結果が実行時の統合先に統合され、task の記録が完了した                             | block 中、再実行予定、未commit変更が残っている  |
| project `develop` | project の変更が `main` に統合され、追加対応と監査上の保持理由がない                         | project が進行中、リリース後対応が残っている    |
| release           | 変更が `main` に統合され、公開の後の `main` が `develop` に merge されている                 | 公開の準備中、どちらかに未統合の commit がある  |
| hotfix            | 変更が `main` と `develop` の両方に統合されている                                            | どちらかに未統合の commit がある                |
| sync              | `sync` の利用をやめ、lease 以外の記帳が `develop` に統合され、ほかの利用者も設定を切り替えた | `sync` を有効にしている間（常設）               |
| `worktree/<name>` | その agent の常設 worktree を廃止し、未commit変更と未統合の独自 commit がない                | その agent を常設 worktree で起動する間（常設） |

- worktree に関連付いたブランチは、先に worktree の状態と未commit変更を確認してから削除します。
- exec ブランチは原則として SpecDojo CLI の安全確認付き削除を使用します。
- 統合確認のためにブランチを恒久保存せず、必要な履歴は commit、レビュー単位、exec result、event に残します。

## 7. 複数プロジェクトと共通基盤

- project 固有の変更と、`src/**`、共通 template、共通 schema など複数 project に影響する変更を区別します。
- 共通基盤の変更を複数の project `develop` で独立に長期間保持しません。共通変更の統合順序を決め、`main` を経由して各 project `develop` へ同期します。
- 同一ファイルを複数 project が並行変更する場合は、統合順序、依存関係、担当を project register または同等の管理記録に残します。
- project 間の依存が解消されるまで、依存先の未統合 commit を別 project の正本として扱いません。

## 8. 承認ゲートと PR 強制条件

変更の承認は既定で commit（register 状態遷移＋チケットの承認節）で残し、人による強制ゲート（PR 承認）は次の 3 ケースに限定します。type 別の承認フローと承認者ロールは [register-operation-guide.md](../guides/register-operation-guide.md) を正本とします。

この章の「PR」はレビュー単位を指します。ここでいう承認ゲートは、register 項目を承認済みとする正式な証跡です。feature や exec の成果を統合する PR は統合の経路であり、承認ゲートではありません。3ケース以外では、その review を register 項目の正式承認へ読み替えず、正式承認は commit とチケットの承認節に残します。

| ケース                                        | 境界                             | 承認者                   | 強制手段                                |
| --------------------------------------------- | -------------------------------- | ------------------------ | --------------------------------------- |
| `develop → main` 昇格                         | 変更が `main` に載る境界         | リポジトリ管理者         | `main` のサーバー側の保護と承認者の宣言 |
| `change-request` の承認                       | 変更要求の実施承認               | 変更承認権限者（PO/CCB） | 承認対象差分の PR approve               |
| 不可逆・高リスク・framework schema 破壊的変更 | `todo`/`issue`/`decision` の一部 | 当該 type の承認権限者   | 承認対象差分の PR approve               |

- 上記以外の承認（`decision` / `risk` / `question` / `issue` / `todo` の通常運用）は commit ベースで残し、PR を正式承認の証跡にすることを必須にしません。schedule 上の計画済みタスクによる成果物更新や日常の agent commit も、正式承認ゲートの対象外です。
- PR 承認を強制しない理由は、可逆性（記録のみか実装を伴うか）、職務分離（自己承認の回避が platform 強制でなくても成立するか）、自動化整合（承認ゲートを自動 `exec → develop` の内側に置かない）の 3 点で判断します。
- 3 ケースに該当する承認は自己承認をカウントせず、作成者と承認者を分離します。`develop → main` 昇格だけは、`単独運用でのmainへの昇格` の条件を満たせば、承認の代わりに本人の確認で進められます。承認事実（承認者・承認日・対象差分）は PR で担保し、決定内容の SSOT はチケット個票に恒久保持します。

## 9. commit メッセージ規約

- 人・オーケストレーターが書く commit の題名と本文は、skill `specdojo-commit-message`（`.agents/skills/specdojo-commit-message/SKILL.md`。未配布のリポジトリでは package の `templates/agent-skills/` にある同名の skill）に従います。言語、長さ、`Refs:` の書き方も skill を正本とします。
- `type` は、`commitlint.config.cjs` があるリポジトリでは、その `type-enum` に定義された値だけを使います。
- runner がプロダクトへ積む commit の動きと設定は、[[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] を正本とします。
- `exec` 実行に伴う runner の自動 commit（register 状態遷移、worktree の統合など）は、既存の生成規則をそのまま用います。人が書く commit と形式を揃えるために書き換えません。
- register の状態遷移の commit は、subject の先頭に記録の操作でなく起きたこと（例: `docs(register PJR-XXXX): 確認待ち: <title>`）を置き、body に状態の変化、`Register-Event:`、`Refs:` を入れます。形の一覧は [[specdojo:register-operation-guide|登録簿運用ガイド]] の「記帳の commit の題名と本文」を参照してください。

## 10. 禁止事項

| 禁止事項                                                                                            | 理由                                               |
| --------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| feature / exec を `main` へ直接統合する                                                             | project 単位の検証・レビューを迂回するため         |
| 別 project の `develop` へ統合する                                                                  | 変更の所属と追跡先が不明になるため                 |
| `main` または共有中の `develop` を force-pushする                                                   | 他の branch と worktree の比較起点を破壊するため   |
| `develop → main` 昇格で squash / rebase merge を使う                                                | `develop` の祖先関係と Git fallback 履歴を失うため |
| 統合先を確認せず `exec worktree merge` を実行する                                                   | 現在ブランチがそのまま統合先になるため             |
| 未commit変更を確認せず worktree または branch を削除する                                            | 成果物と result を失う可能性があるため             |
| `feature/<project-id>` という終端ブランチを作る                                                     | 同名を親に持つ feature 階層を作成できなくなるため  |
| `release/*` を常設する、または公開の後も残す                                                        | `develop` と `main` の間に統合点が増えるため       |
| `develop` を `release/<版>` または `hotfix/<版>` へ merge する                                      | 公開する版に次の版の変更が混ざるため               |
| runner による exec の自動統合に承認ゲートを課す（複数人運用で統合に使うレビュー単位は当たらない）   | 自動実行を止め、承認境界を過剰に内側へ広げるため   |
| PR 強制 3 ケースの承認を作成者が自己承認する（`単独運用でのmainへの昇格` の本人の確認は当たらない） | 職務分離が崩れ、承認の実効性が失われるため         |

## 11. 運用・見直しルール

- ブランチ命名を変更するときは、SpecDojo の branch 導出、worktree 検索、テスト、関連 guide を同時に確認します。
- exec の分岐元または統合先の挙動を変更するときは、[exec-worktree-guide.md](../guides/exec-worktree-guide.md) と CLI 実装の整合を確認します。
- 複数プロジェクト運用で競合や誤統合が繰り返される場合は、ベースブランチの明示を自動実行設定へ昇格させます。
- 例外運用は対象、理由、期間、復帰条件を project register または同等の管理記録に残します。
