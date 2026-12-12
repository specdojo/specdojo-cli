---
specdojo:
  id: specdojo:branch-workflow-guide
  type: guide
  status: ready
  based_on:
    - specdojo:git-branching-standard
---

# ブランチワークフローガイド

Branch Workflow Guide

[[specdojo:git-branching-standard|Git ブランチ運用標準]] に従い、project `develop`、feature、exec worktree を作成・同期・統合・終了する手順を説明します。対象読者は、複数の `prj-xxxx` と Git worktree を同じリポジトリで運用する開発者・運用者です。

**対象読者**

- project、feature、exec の各ブランチと Git worktree を運用する開発者、実行管理者

**この文書で分かること**

- 標準ブランチ構成、project `develop` の準備、feature・exec の開始から統合・終了までの手順

**次に読む文書**

- exec の実行経路は [[specdojo:exec-operation-guide|exec運用ガイド]]、worktree の分割操作は [[specdojo:exec-worktree-guide|exec worktree運用ガイド]] を参照してください。

## 1. 前提と全体像

作業を始める前に、対象 project ID、現在ブランチ、作業ツリーの状態を確認します。

```bash
git branch --show-current
git status --short
```

標準の変更経路は次のとおりです。

```text
main
└─ project/prj-0001/develop
   ├─ feature/prj-0001/<topic>
   └─ exec/prj-0001-<task-id>
```

| ブランチ                   | 主な用途                      | 主な操作主体     |
| -------------------------- | ----------------------------- | ---------------- |
| `main`                     | 安定した共有状態              | リポジトリ管理者 |
| `project/prj-0001/develop` | prj-0001 の変更統合と検証     | プロジェクト     |
| `feature/prj-0001/<topic>` | 人が行う目的別の変更          | 開発者           |
| `exec/prj-0001-<task-id>`  | task 単位の隔離された自動変更 | SpecDojo CLI     |

以降の例では project ID に `prj-0001` を使用します。

以降の `git push` は、人が手で push する手順です。対話型オーケストレーターは `git push` を使わず、`specdojo guarded-push --project <project-id>` で project の統合ブランチと `feature/<project-id>/*` だけに送ります（プロダクトリポジトリは `--repo <name>` で指し、`feature/<topic>` と `hotfix/*` も送れます）。先に `--dry-run` で送るブランチ・remote・commit の範囲と件数を示し、送るたびに利用者の承認を得ます。詳細は [[specdojo:orchestrator-operation-guide|オーケストレーター運用ガイド]] と [[specdojo:command-reference|CLI コマンドリファレンス]] の guarded-push 節を参照してください。登録簿の同期専用ブランチは `register branch-push` で送ります。

## 2. project developを準備する

新しい project の統合ブランチを作る場合は、更新済みの `main` を起点にします。

```bash
git switch main
git pull --ff-only origin main
git switch -c project/prj-0001/develop
git push -u origin project/prj-0001/develop
```

既存の project `develop` で作業を再開する場合は、ブランチと同期状態を確認します。

```bash
git switch project/prj-0001/develop
git status --short
git fetch origin
git merge origin/main
```

共有中の project `develop` では rebase せず、`main` を merge して履歴を維持します。リモートを使用しない環境では、取得済みのローカル `main` を merge 対象にします。

## 3. featureブランチで作業する

### 3.1. 通常の作業ツリーで開始する

対象 project の `develop` を起点に、project ID を含む feature を作成します。複数人・複数 actor 運用では、先にリモートの更新を取り込み、ローカルの `develop` を push します。push 後の先端がリモートと一致することを確認してから feature を切ります。これにより、ローカルの `develop` にだけ存在する無関係な commit が Pull Request の差分へ混入することを防ぎます。

```bash
git switch project/prj-0001/develop
git status --short
git fetch origin
git merge --ff-only origin/project/prj-0001/develop
git push origin project/prj-0001/develop
git rev-parse HEAD
git rev-parse origin/project/prj-0001/develop
git switch -c feature/prj-0001/branch-policy
```

2つの `git rev-parse` が同じ SHA を返さない場合は feature を切らず、未 push commit、リモートの更新、誤った分岐を確認します。リモートや Pull Request を使わない単独運用では fetch、push、リモートとの SHA 比較を省略できます。

作業・検証・commitを終えたら、project `develop` へ統合します。共有リポジトリでは Pull Request を使い、ローカル統合する場合も統合前に差分と検証結果を確認します。

```bash
git switch project/prj-0001/develop
git merge --no-ff feature/prj-0001/branch-policy
git branch -d feature/prj-0001/branch-policy
```

### 3.2. feature用worktreeを作る

main worktree を project `develop` に置いたまま並行作業する場合は、feature 専用 worktree を作成できます。

```bash
git worktree add \
  ../worktrees/prj-0001-branch-policy \
  -b feature/prj-0001/branch-policy \
  project/prj-0001/develop
```

worktree 内でベースの最新変更を確認・取り込みするときは、project `develop` を明示して `git` で取り込みます。

```bash
git fetch origin
git log --oneline HEAD..origin/project/prj-0001/develop
git merge origin/project/prj-0001/develop
```

リモートを使わない環境では、`origin/project/prj-0001/develop` をローカルの `project/prj-0001/develop` に読み替えます。SpecDojo 本体のリポジトリには同期用の script（`npm run worktree:sync`）がありますが、配布物には含まれないため、利用者の環境では使えません。

統合後に worktree と branch を片付けます。

```bash
git worktree remove ../worktrees/prj-0001-branch-policy
git branch -d feature/prj-0001/branch-policy
```

### 3.3. Pull Requestの差分表示が更新されない場合

Pull Request の作成後に base の project `develop` を push しても、画面の Files changed がすぐに再計算されない場合があります。画面だけで判断せず、GitHub の compare API で base と head の実差分を確認します。次の `<owner>`、`<repo>`、branch 名、`<pr-number>` は対象に置き換えます。branch 名に含まれる `/` は compare API のパスでは `%2F` として指定します。

```bash
gh api \
  "/repos/<owner>/<repo>/compare/project%2Fprj-0001%2Fdevelop...feature%2Fprj-0001%2Fbranch-policy" \
  --jq '{status, ahead_by, files: [.files[].filename]}'
gh pr view <pr-number> --json files --jq '.files[].path'
```

compare API のファイル一覧が期待どおりで、Pull Request の Files changed だけが古い場合は、レビュー中の操作がないことを確認してから Pull Request を close / reopen し、表示の再計算を促します。

```bash
gh pr close <pr-number>
gh pr reopen <pr-number>
```

再度 Files changed を確認し、compare API の一覧と一致するまで merge しません。close / reopen 後は、必須 CI、review、conversation の状態も再確認します。compare API にも無関係な差分がある場合は表示の問題ではないため、base の push 状態と feature の分岐元を修正します。

## 4. SpecDojo execを実行する

SpecDojo exec は task ID から `exec/<project-id>-<task-id>` を作成します。作成元と統合先を一致させるため、実行前に main worktree を対象 project の `develop` に切り替えます。

```bash
git switch project/prj-0001/develop
git branch --show-current
git status --short
```

自動実行では、SpecDojo が worktree の準備、agent 実行、commit、現在ブランチへの統合、状態更新を行います。

`projects.<project-id>.sync.enabled` が `true` の project（専用ブランチへの同期）では、経路が次のように変わります。登録簿の個票とイベントは `project/<project-id>/sync/register`、schedule の実行イベントは `project/<project-id>/sync/exec-events` に載り、exec の commit には含まれません。これらは `specdojo register branch-merge --project <project-id>` の merge commit で develop へ入ります。develop や feature の作業の前に実行してください（`exec run --register --worktree` は worktree を作る前に自動で取り込みます）。develop では個票とイベントを直接変えないでください。設定と運用は [[specdojo:register-operation-guide|登録簿運用ガイド]] の `専用ブランチへの同期（v0.10.0）` を参照してください。以下の記述は、同期を使わない project の経路です。

worktree 実行の `prepare execution` / `apply task changes` と実行管理の記帳は exec ブランチに保持されます。成功時に project `develop` の first-parent へ追加されるのは `--no-ff` の merge commit 1件だけで、subject は Schedule タスクなら `exec(<task-id>): <task name>`、register 項目なら `exec(register <PJR-ID>): <title>` です。register 実行では `start → review` の遷移をこの merge commit に同梱し、失敗時は `start → waiting` の遷移、plan、result を `wait` commit 1件にまとめます（worktree は再開のため保持します）。再開後に成功した場合も merge commit 1件です。Schedule の run（`exec run` / `exec resume` / `exec cycle`）の終わりには、統合の後に runner が書いたイベントと run の記録をまとめた記帳の commit（`exec(run): record execution events and run records`）が run ごとに 1 件加わります（[[specdojo:schedule-operation-guide|Schedule実行運用ガイド]] の「実行記録の記帳」）。squash / rebase は使わず、既存履歴は書き換えません。

```bash
specdojo exec run \
  --project prj-0001 \
  --task <task-id> \
  --worktree
```

段階ごとに確認する場合は [[specdojo:exec-worktree-guide|exec worktree運用ガイド]] の分割手順を使います。特に `worktree merge` の直前には、root worktree が対象 project の `develop` であることを再確認します。

```bash
git branch --show-current
specdojo exec worktree merge \
  --project prj-0001 \
  --task <task-id>
```

## 5. mainの更新を取り込む

project の作業期間中は、`main` の更新を project `develop` へ定期的に取り込みます。

```bash
git fetch origin
git switch project/prj-0001/develop
git status --short
git merge origin/main
```

取り込み後は、変更対象に必要な test、build、schema 検証を実行します。生成物を持つ構成では、必要に応じて再生成も行います。

feature または exec worktree 側へ project `develop` の更新を取り込む場合は、worktree 内でベースを明示して merge します。

```bash
git fetch origin
git merge origin/project/prj-0001/develop
```

## 6. project developをmainへ統合する

project の変更が受入可能になったら、次の順序で `main` への統合を準備します。

1. project `develop` に未統合の feature / exec がないか確認します。同期を有効にした project では、先に `specdojo register branch-merge --project <project-id>` で専用ブランチを develop へ取り込み、`git branch --no-merged project/<project-id>/develop` に `sync/register`・`sync/exec-events` が残っていないことを確認します。
2. 最新の `main` を project `develop` へ mergeします。
3. project 全体に必要な test、build、schema 検証を実行します。
4. project register、exec result、未解決事項を確認します。
5. project `develop` から `main` への Pull Request を作成します。
6. レビューとCIが成功した後、merge commit を作る方式で統合します。squash merge と rebase merge は選びません。

昇格前に、最新の `main` を取り込んだ `develop` の先端 SHA を記録します。次の `<promoted-develop-sha>` にはこの値を使います。

```bash
git fetch origin
git switch project/prj-0001/develop
git status --short
git merge origin/main
git rev-parse HEAD
git log --oneline main..project/prj-0001/develop
git diff --stat main...project/prj-0001/develop
git branch --no-merged project/prj-0001/develop
```

Pull Request の head は project `develop`、base は `main` とします。一時ブランチで commit を並べ替えたり、squash や rebase で履歴を作り直したりしません。exec の記帳（register の `start` / `review` 遷移、plan、result）は task ごとの merge commit または `wait` commit に同梱されているため、昇格時に除外する commit はありません。統合後は `main` を取得し、昇格した `develop` の先端が祖先になったことと、first-parent 上で昇格が1件の merge commit として見えることを確認します。

```bash
git fetch origin
git merge-base --is-ancestor <promoted-develop-sha> origin/main
git log --first-parent --oneline origin/main
```

`git merge-base --is-ancestor` が終了コード0にならない場合、squash merge または rebase merge により祖先関係が失われた可能性があります。次の昇格を進めず、使用した merge 方式と Pull Request を確認します。push 済み履歴を rebase や force-push で直してはいけません。

`git log --first-parent --oneline origin/main` の出力に exec / register の遷移 commit が並ぶ区間があっても、本手順の適用前に行った昇格の区間であれば異常ではありません。過去に merge の向きが逆（`develop` 上で `main` を取り込み、`main` を fast-forward）だった場合、その区間の first-parent 系列は `develop` の詳細 commit を辿ります。押し込み済みの履歴は書き換えないため、そのまま残します。確認するのは、**本手順で行った昇格が1件の merge commit として見えているか**です。

project `develop` を引き続き使う場合は、昇格後の `main` を取り込みます。fast-forward になる場合も、分岐して merge commit が作られる場合もあります。

```bash
git switch project/prj-0001/develop
git merge origin/main
git log --oneline origin/main..project/prj-0001/develop
```

同期直後の最後のコマンドは出力なしになります。その後の出力は次回昇格の新しい commit だけであり、過去の昇格済み commit は再表示されません。project 完了後に `develop` を削除する場合は、祖先確認と未退避作業の確認を終えてから行います。

## 7. 承認方式を使い分ける

登録項目の承認は、既定で commit（register の状態遷移とチケット個票の承認節）で残し、PR 承認は強制する 3 ケースに限定します。判定条件は [[specdojo:git-branching-standard|Git ブランチ運用標準]] の `承認ゲートと PR 強制条件` を参照します。type 別の承認方式・承認者・承認節への書き戻しは [[specdojo:register-operation-guide|登録簿運用ガイド]] の「承認フローと承認者」「PO 留保事項の PR 承認運用」を正本とします。

この承認方式は register 項目の正式な承認証跡を選ぶものです。人または対話型 agent が内容を書いた変更を feature Pull Request で事前レビューする経路とは別に判定します。PR 強制3ケース以外でも内容変更は feature Pull Request で統合し、register 項目の正式承認は commit とチケット個票へ残します。

PR 強制ケースの差分は、`project/<project-id>/develop` から切った feature ブランチで作り、develop を base にした Pull Request にします。承認者の強制は、次の `CODEOWNERS` と branch protection で行います。

```bash
git switch project/prj-0001/develop
git switch -c feature/prj-0001/schema-change
# 変更を commit した後に PR を作成する
gh pr create --base project/prj-0001/develop --title "PJR-XXXX schema 破壊的変更" --body "対象個票: prj-0001:pjr-xxxx-topic"
```

### 7.1. CODEOWNERS と branch protection を設定する

`CODEOWNERS` は PR の base branch にあるファイルが評価されます。保護ルールを有効にする前に、`.github/CODEOWNERS` を `main` と保護対象の `project/<project-id>/develop` へ反映し、指定した user または team にリポジトリへの明示的な write 権限があることを確認します。

リポジトリ管理者は GitHub の `Settings` → `Branches` で、次の branch protection rule を設定します。ruleset を使う場合も、同等の条件を設定します。

| 対象 branch                    | 必須設定                                                                                                                                                                   |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main`                         | Pull Request 経由、承認 1 件以上、Code Owners のレビュー、新規 commit 時の古い承認無効化、未解決 conversation の解消、必須 CI、管理者を含む bypass・force-push・削除の禁止 |
| `project/<project-id>/develop` | Pull Request 経由、承認 1 件以上、Code Owners のレビュー、新規 commit 時の古い承認無効化、未解決 conversation の解消、統合専用 actor 以外の bypass・force-push・削除の禁止 |

`project/<project-id>/develop` では通常の自動 `exec → develop` 統合を止めないように、SpecDojo の統合専用 GitHub App または service account だけを bypass actor に指定します。人の管理者や承認者へ広い bypass を付与してはいけません。統合専用 actor を分離できない間は develop の保護を有効化せず、その未設定期間を project register で追跡します。`main` の保護は自動統合の bypass 対象にしません。

設定後、管理者は次を確認します。

1. `main` を base にした PR で `<code-owner>`（`CODEOWNERS` に指定した user または team）が Code Owner として review request される。
2. 未承認、作成者自身の操作、古い承認、未成功の必須 CI の各状態では `main` へ merge できない。
3. PR 強制ケースの差分を base にした `project/<project-id>/develop` 向け PR で、Code Owner の承認なしに merge できない。
4. 統合専用 actor による通常の `exec → develop` だけが bypass でき、人の変更は bypass できない。

### 7.2. 独立した承認者がいない期間を扱う

PR の作成者と独立した Code Owner がいない場合、PR 強制 3 ケースは「承認待ち」とし、作成者自身の approve、管理者権限、または bypass を承認として記録しません。独立した承認者が参加して approve するまで merge と承認対象チケットの close を保留します。

緊急対応で管理者 bypass による merge が不可避な場合は、承認済みとは扱わず、例外として対象、理由、実施者、期間、PR URL、merge SHA、復帰条件を project register に記録します。独立した承認者が参加した後に差分を遡及レビューし、その結果を同じ登録項目へ追記します。

## 8. 複数projectを並行する

同じリポジトリで複数の project の run を並べて実行するときは、その端末で主に扱う project を本体の作業ツリーに置き、ほかを `../<repo>-<project-id>` の worktree に置いて `project/<project-id>/develop` を checkout します（規範は [[specdojo:git-branching-standard|Git ブランチ運用標準]] の「project ごとの常設の作業ツリー」を参照）。

```bash
git worktree add ../<repo>-<project-id> project/<project-id>/develop
```

別の project の登録簿へ起票したり参照したりする場合は、`.specdojo/specdojo.config.json` のトップレベル `external_projects` に別名を宣言し、`path` に既定の作業ツリーの相対パス（`../<repo>-<project-id>`）、`project_id` に相手の project ID を指定します。端末ごとに本体の作業ツリーへ置く project を変えた結果、相手の project の置き場が既定と違う worktree（たとえば本体 `<repo>` に `prj-0002` を置き、`../<repo>-prj-0001` の worktree から本体を指す場合）では、その worktree の手元の設定（`.specdojo/specdojo.local.config.json`）で `external_projects` の `path` を `../<repo>` へ差し替えます（キーと重ね合わせの規則は [[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] の「`external_projects`のキー」および「ローカル設定」を参照）。

```json
{
  "version": 1,
  "external_projects": {
    "prj-0002": {
      "path": "../<repo>"
    }
  }
}
```

複数 project の worktree が同時に存在する場合は、取り込み元を暗黙の現在ブランチに任せず、対象 project の `develop` を毎回明示して merge します。

```bash
git fetch origin
git merge origin/project/prj-0001/develop
```

| 状況                                      | 対応                                              |
| ----------------------------------------- | ------------------------------------------------- |
| main worktree が対象 project の `develop` | 実行前に現在ブランチを確認する                    |
| main worktree が別 project の `develop`   | `project/<project-id>/develop` を明示して取り込む |
| 複数 project が同じ共通ファイルを変更する | 統合順序を決め、共通変更を `main` 経由で同期する  |

SpecDojo 本体のリポジトリでは `npm run worktree:sync -- --base <branch>` と環境変数 `SPECDOJO_WORKTREE_BASE_BRANCH` も使えます。これは本体の開発者向けで、配布物には含まれません。

## 9. 既存featureブランチを移行する

未公開または単独作業中の `feature/<topic>` は、project ID を含む名前へ変更できます。

```bash
git branch -m \
  feature/branch-policy \
  feature/prj-0001/branch-policy
```

現在 checkout 中の branch を変更する場合:

```bash
git branch -m feature/prj-0001/branch-policy
```

リモート公開済みの場合は、新しい名前を公開して追跡先を設定した後、利用者と Pull Request への影響を確認して旧名を削除します。

```bash
git push -u origin feature/prj-0001/branch-policy
git push origin --delete feature/branch-policy
```

レビュー中または共同作業中の branch は無理に改名せず、完了後に新しい命名へ切り替える方が安全です。

## 10. プロダクトリポジトリの統合先を指定する

別リポジトリ構成では、SpecDojo はプロダクトリポジトリにブランチ戦略を求めません。求めるのは、プロダクト側のルール（GitHub flow・git flow など）で決めた統合先を `repos[].integration_branch` に指定することだけで、ブランチ名に project ID を入れる必要はありません。`main` への取り込み方と merge の方式は、プロダクト側のルールに任せます。

### 10.1. GitHub flow と git flow での `integration_branch` の選び方

| プロダクト側の運用 | `repos[].integration_branch` の指定例         | 解説                                                                                                                       |
| ------------------ | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| GitHub flow        | トピックのブランチ名（例: `feature/<topic>`） | トピックのブランチから統合先へ統合し、最終的に `main` へは PR で取り込む。トピックごとに書き換える場合もある               |
| git flow           | `develop`                                     | feature を `develop` に統合し、`develop` から `main` へ release する。既存の `project/<id>/develop` の仕組みと同じ型で動く |

GitHub flow で register の worktree 実行ごとにトピックを変える場合は、`exec run --integration-branch <repo>=<branch>` で設定ファイルを書き換えずに統合先を指定できます。指定がない場合は `repos[].integration_branch`、それも省略した場合はそのリポジトリの現在のブランチを使います。

### 10.2. merge の方式と `Refs:` による追跡

プロダクト側の exec branch 上の commit と merge commit には trace key `Refs: <project-id>:<item-id>` が付き、追跡は SHA ではなくこの trace key で行います。merge の方式ごとの `Refs:` と記録した SHA の残り方、squash merge で `Refs:` を残す設定、`git log --grep` による確認は [[specdojo:docs-structure-guide|ドキュメント構成ガイド]] の「result によるトレーサビリティ」を正本とします。

上流へ PR を出すリポジトリでは、`repos[].commit_body` を `true` にすると、executor が書いた変更の理由と要点が commit の本文に入り、push の前に本文を書き直さずに PR へ出せます。本文には登録簿の ID を書かず、ID は最後の `Refs:` の行だけに残ります。設定と本文の整え方は [[specdojo:specdojo-config-reference]] の「`repos`のキー」を参照してください。

review の項目を流し直すと、同じ項目の commit が統合先に積み重なります。`repos[].rerun_commit` を `fixup` にすると、流し直しの commit が `fixup! <最初の commit の 1 行目>` になり、PR 用のブランチの上で `git rebase -i --autosquash <base>` を実行すれば最初の commit に畳めます。統合先の履歴は書き換えず、`merge` の統合でも merge commit を除いて畳めます。設定と統合方式ごとの扱いは同じく「`repos`のキー」を参照してください。

### 10.3. 両方のリポジトリを develop 1 本で運用する

[[specdojo:git-branching-standard|Git ブランチ運用標準]] の「別リポジトリ構成のブランチ」に沿って、プロジェクトリポジトリの全 project とプロダクトリポジトリの統合先を `develop` にします。

```json
{
  "projects": {
    "prj-0001": {
      "integration_branch": "develop",
      "repos": [{ "name": "core", "path": "../app1", "integration_branch": "develop" }],
      "sync": { "enabled": true }
    },
    "prj-0002": { "integration_branch": "develop", "sync": { "enabled": true } }
  }
}
```

feature・exec・sync の名前は project ID を含む従来の形のままです。exec の worktree はプロジェクトリポジトリの `develop` を checkout した作業ツリーから作ります。プロダクトリポジトリの変更を含まない run は、プロダクトリポジトリに commit も branch も残しません。

公開した版への急ぎの修正は、プロダクトリポジトリの `main` から `hotfix/<topic>` を切り、`main` への Pull Request で取り込んで版を付けた後、`develop` へも merge します。

```bash
git -C ../app1 switch -c hotfix/fix-crash main
# 修正を commit した後、オーケストレーターは承認を得て送る
specdojo guarded-push --project prj-0001 --repo core --branch hotfix/fix-crash --dry-run
```

## 11. 作業前後のチェックリスト

| 時点                 | 確認内容                                                             |
| -------------------- | -------------------------------------------------------------------- |
| 分岐前               | 対象 project ID、現在ブランチ、未commit変更、分岐元の同期状態        |
| worktree作成後       | branch 名、worktree パス、ベース commit                              |
| 同期前               | worktree が clean であること、取り込み元 branch                      |
| feature / exec統合前 | 統合先が対象 project の `develop` であること、検証結果、未commit変更 |
| main統合前           | 最新 `main` の取り込み、project全体の検証、レビュー対象、未解決事項  |
| 削除前               | 統合済みであること、未退避のcommit・変更・resultがないこと           |

誤ったブランチから作業を始めた場合は、そのまま統合せず、現在の commit と正しいベースとの差分を確認します。修正方法を決められない場合は branch と worktree を保持し、変更を失う操作を行わずにレビューを依頼します。
