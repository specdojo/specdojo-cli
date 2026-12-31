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

[[specdojo:git-branching-standard|Git ブランチ運用標準]] に従い、project `develop`、feature、exec worktree を作成・同期・統合・終了する手順を説明します。

**対象読者**

- project、feature、exec の各ブランチと Git worktree を運用する開発者、実行管理者

**この文書で分かること**

- 標準ブランチ構成、project `develop` の準備、feature・exec の開始から統合・終了までの手順
- 複数人で運用するときの Pull Request による統合と、GitHub の保護の設定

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
   │  └─ exec/prj-0001-<task-id>   （複数人・複数 actor 運用）
   └─ exec/prj-0001-<task-id>      （単独運用）
```

| ブランチ                   | 主な用途                      | 主な操作主体     |
| -------------------------- | ----------------------------- | ---------------- |
| `main`                     | 安定した共有状態              | リポジトリ管理者 |
| `project/prj-0001/develop` | prj-0001 の変更統合と検証     | プロジェクト     |
| `feature/prj-0001/<topic>` | 人が行う目的別の変更          | 開発者           |
| `exec/prj-0001-<task-id>`  | task 単位の隔離された自動変更 | SpecDojo CLI     |

以降の例では project ID に `prj-0001` を使用します。リポジトリ本体の checkout（`git worktree add` の元）を「本体の作業ツリー」と呼びます。

ホスティングサービスの手順は GitHub を正式なものとして書きます。ほかのサービスでは、標準の「運用規模ごとの必須条件」を満たす設定に読み替えてください。

手順の一部は運用規模で変わります。

| 運用                    | project `develop` への入れ方                                                       |
| ----------------------- | ---------------------------------------------------------------------------------- |
| 単独運用                | 手元で merge し、リモートがあれば push する                                        |
| 複数人・複数 actor 運用 | 誰も直接 push せず、feature・exec・`main` の取り込みのどれも Pull Request で入れる |

以降の `git push` は、人が手で push する手順です。対話型オーケストレーターは `git push` を使わず、次のコマンドで送ります。

- project のブランチ: `specdojo guarded-push --project <project-id>`。送れるのは project の統合ブランチと `feature/<project-id>/*` だけです。
- プロダクトリポジトリのブランチ: 上記に `--repo <name>` を足します。`feature/<topic>`・`release/*`・`hotfix/*` も送れます。`repos[].preview_branch` を宣言していれば、統合ブランチの先端をその公開用のブランチへ送れます。
- 登録簿などの同期専用ブランチ: `specdojo register branch-push`。

先に、同じ引数の `specdojo push-range` で送るブランチ・remote・commit の範囲と件数を示し、送るたびに利用者の承認を得ます。詳細は [[specdojo:orchestrator-operation-guide|オーケストレーター運用ガイド]] と [[specdojo:command-reference-orchestrator|CLIコマンドリファレンス（オーケストレーター）]] の guarded-push 節と push-range 節を参照してください。

## 2. project developを準備する

新しい project の統合ブランチを作る場合は、更新済みの `main` を起点にします。`develop` の保護は、この push の後に「CODEOWNERS と branch protection を設定する」に従って設定します。

```bash
git switch main
git pull --ff-only origin main
git switch -c project/prj-0001/develop
git push -u origin project/prj-0001/develop
```

設定にすでにほかの project があるときは、統合ブランチを手で作らず、「2つ目以降のprojectを足す」に従います。

既存の project `develop` で作業を再開する場合は、ほかの利用者の更新を取り込みます。

```bash
git switch project/prj-0001/develop
git status --short
git fetch origin
git merge origin/project/prj-0001/develop
```

共有中の project `develop` では rebase せず、merge して履歴を維持します。`main` の更新は「mainの更新を取り込む」に従って取り込みます。

## 3. featureブランチで作業する

### 3.1. 通常の作業ツリーで開始する

対象 project の `develop` を起点に、project ID を含む feature を作成します。

複数人・複数 actor 運用では、リモートの `develop` と sync ブランチを取り込み、手元だけにある commit を確かめてから feature を切ります。無関係な commit が Pull Request の差分へ混入することを防ぐためです。

```bash
git switch project/prj-0001/develop
git status --short
git fetch origin
git merge origin/project/prj-0001/develop
specdojo register branch-merge --project prj-0001
git log --first-parent --oneline origin/project/prj-0001/develop..HEAD
git switch -c feature/prj-0001/branch-policy
```

`git log` に出てよいのは、sync ブランチの取り込み（`chore(register): merge project/prj-0001/sync/... into ...`）と、リモートの `develop` の取り込みの merge commit だけです。これらは feature の Pull Request と一緒にリモートへ入ります。ほかの commit が出た場合は feature を切らず、未 push の変更か誤った分岐かを確認します。

単独運用では `register branch-merge` と `git log` の確認を省けます。リモートを使わない場合は fetch と merge も省けます。

作業・検証・commit を終えたら、project `develop` へ統合します。複数人・複数 actor 運用では feature を push し、`develop` を base にした Pull Request を作ります。

```bash
git push -u origin feature/prj-0001/branch-policy
gh pr create \
  --base project/prj-0001/develop \
  --head feature/prj-0001/branch-policy \
  --title "ブランチ方針の改訂" \
  --body "対象個票: prj-0001:pjr-xxxx-topic"
```

レビューと必須 CI が通った後、「Create a merge commit」で統合します。squash や rebase で統合すると sync ブランチとの祖先関係が失われ、`register branch-guard` が取り込んだ記帳を直接の変更とみなします。統合後は手元の `develop` を更新してから feature を削除します。

```bash
git switch project/prj-0001/develop
git fetch origin
git merge origin/project/prj-0001/develop
git branch -d feature/prj-0001/branch-policy
```

単独運用では、差分と検証結果を確認してから手元で統合します。

```bash
git switch project/prj-0001/develop
git merge --no-ff feature/prj-0001/branch-policy
git branch -d feature/prj-0001/branch-policy
```

### 3.2. feature用worktreeを作る

本体の作業ツリーを project `develop` に置いたまま並行作業する場合は、feature 専用 worktree を作成できます。

```bash
git worktree add \
  ../worktrees/prj-0001-branch-policy \
  -b feature/prj-0001/branch-policy \
  project/prj-0001/develop
```

worktree 内でベースの最新変更を取り込むときは、現在ブランチからの推測に任せず、対象 project の `develop` を明示して merge します。exec worktree と、複数 project の worktree が並ぶ場合も同じです。

```bash
git fetch origin
git log --oneline HEAD..origin/project/prj-0001/develop
git merge origin/project/prj-0001/develop
```

リモートを使わない環境では、`origin/project/prj-0001/develop` をローカルの `project/prj-0001/develop` に読み替えます。SpecDojo 本体のリポジトリには同期用の `npm run worktree:sync -- --base <branch>`（環境変数 `SPECDOJO_WORKTREE_BASE_BRANCH` でも指定可）がありますが、配布物には含まれません。

統合後に worktree と branch を片付けます。

```bash
git worktree remove ../worktrees/prj-0001-branch-policy
git branch -d feature/prj-0001/branch-policy
```

### 3.3. Pull Requestの差分表示が更新されない場合

Pull Request の作成後に base の project `develop` が更新されても、画面の Files changed がすぐに再計算されない場合があります。画面だけで判断せず、GitHub の compare API で base と head の実差分を確認します。次の `<owner>`、`<repo>`、branch 名、`<pr-number>` は対象に置き換えます。branch 名に含まれる `/` は compare API のパスでは `%2F` として指定します。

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

再度 Files changed を確認し、compare API の一覧と一致するまで merge しません。close / reopen 後は、必須 CI、review、conversation の状態も再確認します。compare API にも無関係な差分がある場合は表示の問題ではないため、feature の分岐元と混入した commit を確認します。

## 4. SpecDojo execを実行する

SpecDojo exec は task ID から `exec/<project-id>-<task-id>` を作成します。runner は、起動した作業ツリーの現在ブランチから exec ブランチを作り、同じ現在ブランチへ統合します。push と Pull Request の作成はしません。

実行前に、単独運用では対象 project の `develop`、複数人・複数 actor 運用ではそこから切った feature にいることを確認します。runner は統合の時点の現在ブランチへ merge するため、実行が終わるまでブランチを切り替えません。

```bash
git branch --show-current
git status --short
specdojo exec run \
  --project prj-0001 \
  --task <task-id> \
  --worktree
```

runner は worktree の準備、agent 実行、commit、統合、状態更新を行います。現在ブランチの first-parent に増える commit は次のとおりです。

| 場合                                           | 増える commit                                                                    |
| ---------------------------------------------- | -------------------------------------------------------------------------------- |
| Schedule タスクの成功（再開後の成功を含む）    | task ごとに、親が 1 つの統合の commit 1 件（fast-forward で進む）                |
| register 項目の成功（再開後の成功を含む）      | 項目ごとに、親が 1 つの統合の commit 1 件（fast-forward で進む）                 |
| register 項目の失敗                            | `waiting` への遷移と記録をまとめた `wait` commit 1 件。worktree は再開のため残る |
| Schedule の run の終わり                       | runner が書いた記録をまとめた記帳の commit。記録がなければ増えない               |
| `sync` を有効にした project の register の実行 | 上記に加えて、sync ブランチの取り込みの merge commit（run の終わりに 1 件）      |

runner は、exec ブランチの途中の commit をまとめ、統合先の先端に載せた 1 件の commit として入れます。Schedule タスクと register 項目のどちらも、merge commit を作りません（競合の解決が要る場合などは merge commit になります）。統合先の既存の commit は書き換えず、rebase と squash merge は使いません。subject の形、畳み方、失敗時の扱いは [[specdojo:exec-worktree-guide|exec worktree運用ガイド]] の「merge」、記帳の commit は [[specdojo:schedule-operation-guide|Schedule実行運用ガイド]] の「実行記録の記帳」を参照してください。

段階ごとに確認する場合は [[specdojo:exec-worktree-guide|exec worktree運用ガイド]] の分割手順を使います。`worktree merge` も現在ブランチを統合先にするため、直前に統合先を再確認します。

```bash
git branch --show-current
specdojo exec worktree merge \
  --project prj-0001 \
  --task <task-id>
```

### 4.1. 複数人の運用で exec の成果を Pull Request で統合する

保護した `develop` には、runner の成果も直接 push できません。feature の上で exec を流し、その feature を Pull Request で統合します。register 項目の例で示します。

1. 「通常の作業ツリーで開始する」の複数人の手順で、最新の `develop` と sync ブランチを取り込んだ feature を切ります。

2. feature の上で実行します。`git branch --show-current` が feature を示すことを確かめてから流します。1 つの Pull Request でレビューできる範囲であれば、複数の項目を同じ feature に流せます。

   ```bash
   git branch --show-current
   specdojo exec run --project prj-0001 --register PJR-XXXX --worktree
   ```

3. `review` になった項目の差分と result を確かめます。失敗して `waiting` になった場合は、同じ feature の上で `--resume` を付けて再開します。

   ```bash
   git diff --stat origin/project/prj-0001/develop...HEAD
   ```

4. feature を push し、「通常の作業ツリーで開始する」と同じく `develop` を base にした Pull Request を作って、「Create a merge commit」で統合します。

5. 手元の `develop` へリモートの更新を取り込み、成果が入ったことを確かめてから項目を close します。

   ```bash
   git switch project/prj-0001/develop
   git fetch origin
   git merge origin/project/prj-0001/develop
   specdojo register close --project prj-0001 --id PJR-XXXX --by <actor> --commit
   ```

誤って手元の `develop` で実行した場合は、push せずに `git switch -c feature/prj-0001/<topic>` で先端から feature を切り、手順 4 へ進みます。Pull Request を merge commit で統合すれば、手元の `develop` は履歴を書き換えずにリモートへ追いつきます。

記帳は sync ブランチへすぐに共有され、成果より先にほかの利用者へ見えます。次の点に注意します。

- `--post-review`（または `run.register_post_review: true`）は、条件を満たした `todo`・`issue` を Pull Request の統合より前に `done` にします。統合の後に close する場合は使いません。
- Schedule のタスクは、feature への統合の直後に `complete` が共有されます。後続のタスクは、先行タスクの Pull Request が統合され、その成果を含むブランチにいることを確かめてから流します。

プロダクトリポジトリも変える register 項目では、プロダクト側にも feature を作り、その run の統合先に指定します。指定しないと、runner は `repos[].integration_branch` の手元のブランチへ統合します。

```bash
git -C ../app1 fetch origin
git -C ../app1 branch --no-track feature/prj-0001/login origin/develop
specdojo exec run --project prj-0001 --register PJR-XXXX --worktree \
  --integration-branch core=feature/prj-0001/login
git -C ../app1 push -u origin feature/prj-0001/login
```

プロダクトの Pull Request を先に、プロジェクトの Pull Request を後に統合します。`--integration-branch` は register の worktree 実行だけで使えます。Schedule のタスクを含めて常に Pull Request で統合するプロダクトには、`repos[].integration_strategy` の `branch-only` を使います（[[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] の「`repos`のキー」）。

### 4.2. 専用ブランチの記帳を取り込む

この節は `projects.<project-id>.sync.enabled` が `true` の project だけに当てはまります。有効にするのが標準で、複数人・複数 actor 運用では必須です。記帳は exec の commit に含まれず、次の専用ブランチへ push されます。

| ブランチ                                    | 載るもの                               |
| ------------------------------------------- | -------------------------------------- |
| `project/<project-id>/sync/register`        | 登録簿の個票とイベント                 |
| `project/<project-id>/sync/exec-events`     | Schedule の実行イベント                |
| `project/<project-id>/sync/routine-reports` | routine の日次報告（公開した場合だけ） |

取り込みは手元の現在ブランチへの merge で、人の承認は要りません。GitHub の自動 merge は使いません。

| 場面                                                                                                     | 取り込み方                                                                                                                   |
| -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `exec run --register --worktree`（`--resume` を含む）                                                    | 始めるとき、項目ごとの worktree を作る前（再開の前）、run の終わりに自動で取り込む。始めるときに失敗したら何も始めずに止まる |
| in-place の `exec run --register`、`exec run --task`・`--auto`、`exec resume`・`exec cycle`・`exec plan` | 始めるときに自動で取り込む。`--loop` は次の回を始めるたびにも取り込む。失敗したら何も始めずに止まる                          |
| `exec run` の `--deliverable`・`--plan`・`--job`、`develop` や feature の作業                            | 始める前に `register branch-merge` を自分で実行する                                                                          |

```bash
git branch --show-current
specdojo register branch-merge --project prj-0001
```

取り込みの merge commit だけをリモートの `develop` へ送る必要はありません。次の Pull Request と一緒に入ります。それまでリモートの `develop` の記帳は遅れるため、最新の記帳が要る CI は処理の前に取り込みます。`register branch-merge` は detached HEAD では止まるため、一時的なブランチを作ります。履歴をすべて取得し、merge commit の作成者（`user.name`・`user.email`）を設定しておきます。

```bash
git switch -c ci/register-intake
specdojo register branch-merge --project prj-0001
```

`develop` や feature では個票とイベントを直接変えません。設定、検査、復旧の手順は [[specdojo:register-operation-guide|登録簿運用ガイド]] の「専用ブランチへの同期（v0.10.0）」を参照してください。

## 5. mainの更新を取り込む

`main` の更新は、少なくとも `main` への昇格の前と、昇格後も project `develop` を使い続けるときの次の作業の前に取り込みます。

単独運用では project `develop` へ直接 merge し、リモートがあれば push します。

```bash
git fetch origin
git switch project/prj-0001/develop
git status --short
git merge origin/main
git push origin project/prj-0001/develop
```

複数人・複数 actor 運用では、「通常の作業ツリーで開始する」の手順で feature を切り、その上で `main` を merge して、`develop` への Pull Request で入れます。

```bash
git switch -c feature/prj-0001/merge-main
git merge origin/main
git push -u origin feature/prj-0001/merge-main
```

取り込み後は、統合先の必須 CI と同じ検査を手元で実行します。リポジトリの test、build、lint は `package.json` の scripts を使い、SpecDojo の記録とカタログは次で検証します（`catalog validate` は `catalog_path` を設定した project だけ）。生成物を持つ構成では、必要に応じて再生成も行います。

```bash
specdojo exec validate --project prj-0001
specdojo catalog validate --project prj-0001
```

## 6. project developをmainへ統合する

project の変更が受入可能になったら、次の順序で `main` への統合を準備します。

1. project `develop` に未統合の feature / exec がないか確認します。
2. 「mainの更新を取り込む」に従い、最新の `main` をリモートの project `develop` まで入れます。`sync` を有効にした project では、その前に `specdojo register branch-merge --project <project-id>` を実行し、記帳も一緒に入れます。
3. project 全体に、「mainの更新を取り込む」に示した検査を実行します。
4. project register、exec result、未解決事項を確認します。
5. project `develop` から `main` への Pull Request を作成します。
6. レビューと CI が成功した後、merge commit を作る方式で統合します。squash merge と rebase merge は選びません。単独運用で独立した承認者がいない間は、レビューの代わりに「独立した承認者がいない期間を扱う」の本人の確認で進めます。

Pull Request の head はリモートの `develop` です。作成前に、手元の `develop` に未 push の commit が残っていないことを確かめ、リモートの先端 SHA を記録します。次の `<promoted-develop-sha>` にはこの値を使います。

```bash
git fetch origin
git log --oneline origin/project/prj-0001/develop..project/prj-0001/develop
git merge-base --is-ancestor origin/main origin/project/prj-0001/develop
git rev-parse origin/project/prj-0001/develop
git log --oneline origin/main..origin/project/prj-0001/develop
git diff --stat origin/main...origin/project/prj-0001/develop
git branch --all --no-merged origin/project/prj-0001/develop
```

- 最初の `git log` に commit が出る場合は、リモートの `develop` へ入れるか、次回の昇格へ回すかを決めます。出た commit は今回の昇格に含まれません。
- `git merge-base --is-ancestor` が終了コード 0 にならない場合は、`main` の取り込みがリモートに入っていないため、手順 2 へ戻ります。
- 最後の一覧に `sync/register`・`sync/exec-events` が出る場合は、昇格に含めたい記帳が残っていないか確認します。`sync/routine` は統合しないブランチのため、残っていて構いません。

```bash
gh pr create \
  --base main \
  --head project/prj-0001/develop \
  --title "prj-0001 の変更を main へ昇格" \
  --body "検証結果・承認・未解決事項"
```

一時ブランチで commit を並べ替えたり、squash や rebase で履歴を作り直したりしません。実行の記帳は、exec の commit、run ごとの記帳の commit、sync ブランチの取り込みのどれで入った場合も `develop` の履歴の一部であり、昇格時に除外する commit はありません。統合後は `main` を取得し、昇格した `develop` の先端が祖先になったことと、first-parent 上で昇格が1件の merge commit として見えることを確認します。

```bash
git fetch origin
git merge-base --is-ancestor <promoted-develop-sha> origin/main
git log --first-parent --oneline origin/main
```

`git merge-base --is-ancestor` が終了コード0にならない場合、squash merge または rebase merge により祖先関係が失われた可能性があります。次の昇格を進めず、使用した merge 方式と Pull Request を確認します。push 済み履歴を rebase や force-push で直してはいけません。

first-parent の確認対象は、本手順で行った昇格だけです。それ以前の区間に詳細 commit が並ぶ理由は、標準の「昇格方式の適用開始」を参照してください。

project `develop` を引き続き使う場合は、「mainの更新を取り込む」に従って昇格後の `main` を取り込みます。複数人・複数 actor 運用でもここは Pull Request で入れます。取り込みの直後は、次のコマンドの出力が取り込みの merge commit だけになり、過去の昇格済み commit は再表示されません。

```bash
git log --oneline origin/main..project/prj-0001/develop
```

project 完了後に `develop` を削除する場合は、祖先確認と未退避作業の確認を終えてから行います。

## 7. 承認方式を使い分ける

登録項目の承認は、既定で commit（register の状態遷移とチケット個票の承認節）で残し、PR 承認は強制する 3 ケースに限定します。判定条件は [[specdojo:git-branching-standard|Git ブランチ運用標準]] の `承認ゲートと PR 強制条件` を参照します。type 別の承認方式・承認者・承認節への書き戻しは [[specdojo:register-operation-guide|登録簿運用ガイド]] の「承認フローと承認者」「PO 留保事項の PR 承認運用」を正本とします。

この承認方式は register 項目の正式な承認証跡を選ぶものです。feature や exec の成果を Pull Request で統合する経路とは別に判定します。PR 強制3ケース以外では、Pull Request でレビューした変更でも、register 項目の正式承認は commit とチケット個票へ残します。

PR 強制ケースの差分は、`project/<project-id>/develop` から切った feature ブランチで作り、develop を base にした Pull Request にします。承認者の強制は、次の `CODEOWNERS` と branch protection で行います。

```bash
git switch project/prj-0001/develop
git switch -c feature/prj-0001/schema-change
# 変更を commit し、feature を push した後に PR を作成する
gh pr create --base project/prj-0001/develop --title "PJR-XXXX schema 破壊的変更" --body "対象個票: prj-0001:pjr-xxxx-topic"
```

### 7.1. CODEOWNERS と branch protection を設定する

`CODEOWNERS` は PR の base branch にあるファイルが評価されます。保護ルールを有効にする前に、`.github/CODEOWNERS` を `main` と保護対象の `project/<project-id>/develop` へ反映し、指定した user または team にリポジトリへの明示的な write 権限があることを確認します。

リポジトリ管理者は、`Settings` → `General` の Pull Requests で「Allow merge commits」だけを有効にします。続いて `Settings` → `Branches` で、`main` と `project/<project-id>/develop` に次の branch protection rule を設定します。`develop` は、単独運用の間は設定を省けます。独立した承認者がいない間の `main` の承認の設定は、「独立した承認者がいない期間を扱う」に従います。

| 設定                                                             | 値                                                   |
| ---------------------------------------------------------------- | ---------------------------------------------------- |
| Require a pull request before merging                            | 有効                                                 |
| Require approvals                                                | 1 以上                                               |
| Dismiss stale pull request approvals when new commits are pushed | 有効                                                 |
| Require review from Code Owners                                  | 有効                                                 |
| Require status checks to pass before merging                     | 有効。リポジトリの test・lint などを必須の検査に選ぶ |
| Require conversation resolution before merging                   | 有効                                                 |
| Do not allow bypassing the above settings                        | 有効。管理者にも同じ条件を適用する                   |
| Require linear history                                           | 無効。有効にすると merge commit で統合できない       |
| Allow force pushes / Allow deletions                             | 無効                                                 |

- **例外を置かない**: Pull Request の必須を迂回できる actor や、ruleset の bypass list には、誰も登録しません。exec の成果も「複数人の運用で exec の成果を Pull Request で統合する」の手順で入れます。
- **対象を絞る**: パターンで指定する場合は `project/*/develop` とします。`project/**/*` のような広い指定は、直接 push で記帳を共有する `project/<project-id>/sync/*` まで止めます。
- **記帳の検査を足す**: `sync` を有効にした project では、`develop` への Pull Request の CI で `specdojo register branch-guard --project <project-id> --range origin/project/<project-id>/develop..HEAD` を流し、必須の検査に選びます。履歴と sync ブランチの ref を取得しておきます。

ruleset を使う場合も同等の条件を設定します。

設定後、管理者は次を確認します。

1. `main` を base にした PR で `<code-owner>`（`CODEOWNERS` に指定した user または team）が Code Owner として review request される。
2. `main` と `project/<project-id>/develop` のどちらを base にした PR も、未承認、作成者自身の操作だけ、古い承認、未成功の必須 CI の各状態では merge できない。`main` の承認の必須を外している間は、未成功の必須 CI の状態だけを確認する。
3. 管理者を含む誰も、`main` と `project/<project-id>/develop` へ直接 push できない。
4. exec の成果を含む feature の PR にも、ほかの PR と同じ条件が適用される。
5. `sync` を有効にした project では、`specdojo register branch-push --project <project-id>` による sync ブランチへの push が止まらない。

### 7.2. 独立した承認者がいない期間を扱う

PR の作成者と独立した Code Owner がいない間は、PR 強制 3 ケースのうち `main` への昇格と、残りの 2 ケースで扱いが違います。

`main` への昇格は、単独運用に限り、本人の確認で進められます。条件は [[specdojo:git-branching-standard|Git ブランチ運用標準]] の「単独運用でのmainへの昇格」を正本とし、GitHub では次の順に行います。

1. `main` の保護で「Require approvals」と「Require review from Code Owners」だけを外します。Pull Request の必須、必須の検査、force-push と削除の禁止、「Do not allow bypassing the above settings」は残します。
2. 必須の検査がすべて合格したことを確かめます。
3. 昇格する本人が、変更範囲・検証結果・未解決事項を確認し、確認した日と一緒に「本人の確認」として Pull Request に残します。agent の確認では代えません。
4. 「Create a merge commit」で統合します。
5. 独立した承認者が加わったら、手順 1 で外した 2 つの設定を戻します。次の昇格からは、作成者以外の承認を必須にします。

残りの 2 ケース（`change-request` の承認と、不可逆・高リスク・framework schema の破壊的変更）は「承認待ち」とし、作成者自身の approve や管理者権限による merge を承認として記録しません。独立した承認者が参加して approve するまで merge と承認対象チケットの close を保留します。

緊急対応でも保護を迂回しません。残りの 2 ケースで承認者を確保できない場合は、対象、理由、影響、次に承認を依頼する相手を project register に記録し、承認を待ちます。

## 8. 複数projectを並行する

同じリポジトリで複数の project の run を並べて実行するときは、その端末で主に扱う project を本体の作業ツリーに置き、ほかを `../<repo>-<project-id>` の worktree に置いて `project/<project-id>/develop` を checkout します（規範は [[specdojo:git-branching-standard|Git ブランチ運用標準]] の「project ごとの常設の作業ツリー」を参照）。

### 8.1. 2つ目以降のprojectを足す

project の設定は、`main` の `.specdojo/specdojo.config.json` 1 つにまとめます。各 project の統合ブランチは `main` から分けるため、先に `main` の設定を直し、その後に統合ブランチと作業ツリーを用意します。`main` へ直接は commit せず、`main` から切ったブランチで直して、利用者が取り込みます。まだ `main` に最初の commit をしていない導入の途中なら、ブランチを切らずに使う project をすべて足し、利用者が土台と一緒に `main` へ commit して 3 へ進みます。

前からある project の設定が、その統合ブランチだけにあって `main` に無いときは、先にその設定を `main` へ取り込みます。取り込まずに足すと、`main` と統合ブランチで設定が食い違います。

1. `main` から切ったブランチで、設定に project を足します。`project add` は今のブランチのファイルを書くだけで、commit も push もしません。

   ```bash
   git switch -c feature/prj-0002/add-project main
   npx specdojo project add --project prj-0002 --name "在庫管理の刷新" --repo app=../app --repo-branch app=develop --dry-run
   npx specdojo project add --project prj-0002 --name "在庫管理の刷新" --repo app=../app --repo-branch app=develop
   git diff
   git add .specdojo/specdojo.config.json .gitignore .gitattributes
   git commit -m "chore: add prj-0002 to the SpecDojo config"
   ```

2. 利用者が、このブランチを `main` へ取り込みます。リモートがあり、`main` を保護しているときは Pull Request で取り込み、手元の `main` を更新します。

3. 用意するものを確かめてから作ります。作業ツリーは `../<repo>-prj-0002` にできます。

   ```bash
   git switch main
   npx specdojo project prepare --project prj-0002 --dry-run
   npx specdojo project prepare --project prj-0002
   ```

4. 最後に表示される「次の手順」に従い、作業ツリーで名簿とロール定義を commit します。`sync` が有効なら、利用者の承認を得て `main` と統合ブランチを送った後に、`register branch-push` を実行します。

5. 作業ツリーへ移り、`npx specdojo orchestrator brief` で残りの準備を確かめます。作業ツリーでは今のブランチから project が決まるため、`--project` を付けずに起票できます。

作業ツリーと元のブランチは、次のように選べます。

| したいこと                                               | `project prepare` に付ける物                                                       |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 作業ツリーを別の場所に置く                               | `--worktree-path <path>`                                                           |
| 作業ツリーを増やさず、本体で統合ブランチに切り替えて使う | `--no-worktree`。切り替えた後に同じコマンドを流し直すと、名簿と登録簿を作る        |
| `main` のほかのブランチに置いた設定から分ける            | `--start-point <ref>`。ほかの project の統合ブランチを渡すと、その途中の記録も入る |

前からある project の統合ブランチへは、「mainの更新を取り込む」の手順で新しい設定を取り込みます。前からある project だけを使う間は、取り込みを急ぐ必要はありません。途中で止まったときは、原因を除いて同じコマンドを流し直します。できているものは飛ばします。オプションと止まる条件は [[specdojo:command-reference-setup|CLIコマンドリファレンス（導入と設定）]] の「project add」と「project prepare」を参照してください。

### 8.2. 作業ツリーを使い分ける

統合ブランチがすでにある project の作業ツリーだけを、別の端末などで作るときも `project prepare` を使えます。リモートの統合ブランチだけがあるときは、それを引き継ぎます。手で作るときは次のとおりです。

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

| 状況                                                | 対応                                                                      |
| --------------------------------------------------- | ------------------------------------------------------------------------- |
| exec を実行する                                     | 対象 project の作業ツリーから起動し、実行前に現在ブランチを確認する       |
| feature や exec の worktree へ `develop` を取り込む | 「feature用worktreeを作る」の手順で、対象 project の `develop` を明示する |
| 複数 project が同じ共通ファイルを変更する           | 統合順序を決め、共通変更を `main` 経由で同期する                          |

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

別リポジトリ構成では、プロダクトリポジトリは `develop` 1 本を推奨します。プロダクト側にブランチの決まり（GitHub flow・git flow など）がある場合は、その決まりに従い、統合先を `repos[].integration_branch` に指定します。その場合、ブランチ名に project ID を入れる必要はなく、`main` への取り込み方と merge の方式もプロダクト側の決まりに従います。

### 10.1. GitHub flow と git flow での `integration_branch` の選び方

| プロダクト側の運用                         | `repos[].integration_branch` の指定例         | 解説                                                                                                                          |
| ------------------------------------------ | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 決まりがない（推奨）、git flow             | `develop`                                     | feature を `develop` に統合し、`develop` から `main` へ取り込む                                                               |
| GitHub flow で `main` への PR を必須にする | `main`                                        | `repos[].integration_strategy` を `branch-only` にする。runner は統合せずに作業ブランチを残し、利用者が `main` への PR を作る |
| GitHub flow でトピックのブランチへ統合する | トピックのブランチ名（例: `feature/<topic>`） | トピックのブランチへ統合し、最終的に `main` へは PR で取り込む                                                                |

register の worktree 実行ごとにトピックを変える場合は、`exec run --integration-branch <repo>=<branch>` で設定ファイルを書き換えずに統合先を指定できます。指定がない場合は `repos[].integration_branch`、それも省略した場合はそのリポジトリの現在のブランチを使います。

`guarded-push --repo` は、`repos[].integration_branch` が `develop` か `project/<project-id>/develop`（または省略）のリポジトリにだけ使えます。`main` やトピックのブランチを宣言したリポジトリでは `feature/<topic>` も送れないため、人が `git push` で送ります。

### 10.2. merge の方式と `Refs:` による追跡

プロダクト側の exec branch 上の commit と merge commit には trace key `Refs: <project-id>:<item-id>` が付き、追跡は SHA ではなくこの trace key で行います。merge の方式ごとの `Refs:` と記録した SHA の残り方、squash merge で `Refs:` を残す設定、`git log --grep` による確認は [[specdojo:multi-repository-guide|複数リポジトリの運用ガイド]] の「result によるトレーサビリティ」を正本とします。

プロダクト側の作業ブランチは既定で `feature/<topic>`、commit の 1 行目は `feat: <その回の変更の要約>` のような Conventional Commits の形（要約は executor が書く。`repos[].commit_subject_source`）、merge commit は `Merge branch '<作業ブランチ>' into <統合先>` です。executor が書いた変更の理由も、既定で commit の本文に入ります（`repos[].commit_body`）。上流へ PR を出すリポジトリでは、流し直しの commit を PR の前に畳める形にする `repos[].rerun_commit` も使えます。動作と設定、以前の形へ戻す設定は [[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] の「`repos`のキー」を参照してください。

### 10.3. 両方のリポジトリを develop 1 本で運用する

`git init -b develop` で始めたプロジェクトリポジトリでは、全 project とプロダクトリポジトリの統合先を `develop` にして運用できます。新しく始めるプロジェクトリポジトリは、[[specdojo:git-branching-standard|Git ブランチ運用標準]] の「別リポジトリ構成のブランチ」に沿って `main` で始め、project ごとの `project/<project-id>/develop` を使います。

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

この構成では、本書の例の `project/prj-0001/develop` を `develop` に読み替えます。プロジェクトリポジトリの feature・exec・sync の名前は project ID を含む従来の形のままです。プロダクトリポジトリの変更を含まない run は、プロダクトリポジトリに commit も branch も残しません。

公開した版への急ぎの修正は、プロダクトリポジトリの `main` から `hotfix/<topic>` を切り、`main` への Pull Request で取り込んで版を付けた後、`develop` へも merge します。

```bash
git -C ../app1 switch -c hotfix/fix-crash main
# 修正を commit した後、オーケストレーターは範囲を示し、承認を得て送る（approved_tip は表示された Tip の SHA）
specdojo push-range --project prj-0001 --repo core --branch hotfix/fix-crash
specdojo guarded-push --project prj-0001 --repo core --branch hotfix/fix-crash --expect "$approved_tip"
```

マイナーの公開の準備の間も `develop` で次の版の変更を続けるときは、公開の準備を始めるときにプロダクトリポジトリの `develop` から `release/<版>` を切ります。公開の前の不具合の直し、版の番号、変更履歴だけを入れ、`main` への Pull Request で取り込んで版を付けます。公開した後に `main` を `develop` へ merge し、`release/<版>` を消します。入れてよい変更と `hotfix/<版>` との使い分けは、[[specdojo:git-branching-standard|Git ブランチ運用標準]] の「マイナーとパッチのリリースのブランチ」に従います。

```bash
git -C ../app1 switch -c release/0.23.0 develop
# 直しと版の番号を commit した後、オーケストレーターは範囲を示し、承認を得て送る
specdojo push-range --project prj-0001 --repo core --branch release/0.23.0
specdojo guarded-push --project prj-0001 --repo core --branch release/0.23.0 --expect "$approved_tip"
# 公開した後、main を develop へ取り込む。release/0.23.0 の削除は人が行う
git -C ../app1 switch develop
git -C ../app1 merge origin/main
```

## 11. 作業前後のチェックリスト

| 時点                 | 確認内容                                                                                                        |
| -------------------- | --------------------------------------------------------------------------------------------------------------- |
| 分岐前               | 対象 project ID、現在ブランチ、未commit変更、分岐元の同期状態                                                   |
| worktree作成後       | branch 名、worktree パス、ベース commit                                                                         |
| 同期前               | worktree が clean であること、取り込み元 branch                                                                 |
| feature / exec統合前 | 統合先（feature は対象 project の `develop`、exec は実行時の `develop` または feature）、検証結果、未commit変更 |
| main統合前           | 最新 `main` を含む `develop` がリモートにあること、project全体の検証、レビュー対象、未解決事項                  |
| 削除前               | 統合済みであること、未退避のcommit・変更・resultがないこと                                                      |

誤ったブランチから作業を始めた場合は、そのまま統合せず、現在の commit と正しいベースとの差分を確認します。修正方法を決められない場合は branch と worktree を保持し、変更を失う操作を行わずにレビューを依頼します。
