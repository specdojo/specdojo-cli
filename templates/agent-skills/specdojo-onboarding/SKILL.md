---
name: specdojo-onboarding
description: orchestrator brief の段階 0〜2 に合わせ、project の作成、統合ブランチの準備、リモートと同期の準備、最初の起票を 1 問ずつ案内する。段階 3 では注意の扱いを本文へ返し、必要になった設定だけを補う。 Use to set up SpecDojo in a repository (orchestrator brief stages 0 to 2). Guides the user one question at a time through creating the project, preparing the integration branch, preparing a remote and enabling sync, and filing the first register item, and adds missing settings later when they are needed.
---

# SpecDojo の導入と設定を整える

対話の `init` は言語・provider・ニックネームだけを聞き、project は作らない。一括設定のオプションを使った場合も、済んだ準備は聞き直さない。設定キーは `docs/ja/specdojo/references/specdojo-config-reference.md`、操作は `docs/ja/specdojo/references/command-reference.md`（コマンドの一覧から群ごとのファイルへ進む）を正とする。

会話と記録の言語は、オーケストレーター本文の「言語の決め方」（設定の `output_locale`、無ければ `ja`。利用者が別の言語で話しかけたら会話だけ合わせる）に従う。

## 段階を読む

本文が読んだ `npx specdojo orchestrator brief --project <project-id> --format json` を使い、`stage.number` に当たる手順だけを進める。対象未定・project 未作成なら `--project` を省く。各段階の操作後に読み直し、返った段階へ進む。設定エラーや未知の project は、既存の設定と対象を確かめてから修正を提案する。エラーを初期化で消さない。

質問は、会話と設定から答えが分からない項目だけを 1 問ずつ聞く。変更前に中身・変わるファイル・commit の先を本文の「承認の聞き方」で示す。設定変更は差分と答えの根拠を示し、承認後に書く。内容を変えたら承認を取り直す。

## 段階 0: project を作る

1. 段階の番号や「未設定」などの内部の言い方を使わず、次の 4 点を 1 つの返しで伝え、ID を確かめてから名前を聞く。このリポジトリに、まだ project の初期設定が無いこと。ID は `prj-` に 4 桁以上の数字を続けた形で、お勧めは `prj-0001` であること。名前は会話の言語の分かりやすい名前でよいこと。ID は記録に入るため後から変えられないこと、名前は人の名簿（設定の `members_path` のファイル）の `title` に入り、そこを書き換えて変えられること。複数の既存 project があるなら対象を選び、既存の project を作り直さない。
2. 保存済みの `user.nickname` を使う。無ければニックネームを 1 問だけ聞き、次の project 作成のコマンドに `--nickname <nickname>` を添える。名簿がまだ無い間、`config set-user` は使わない。project 作成時に最初の人と手元の名前を保存する。名簿がある場合は人の nickname・別名を使う。
3. `npx specdojo config init --project <project-id> --name "<name>" --dry-run` で差分を示し、承認後に `--dry-run` を外す。PJR-MENW の既存コマンドで設定・登録簿・人の名簿を作る。保存済みニックネームで最初の人を登録するため、別の名前を推測しない。`--force` で既存設定を上書きしない。
4. `npx specdojo config show --project <project-id>` と `brief` で対象と段階を確かめる。ローカル設定は commit しない。

## 段階 1: 統合ブランチを準備する

`config show` で project リポジトリの `integration_branch`（既定 `project/<project-id>/develop`）を読み、現在ブランチ・作業ツリー・起点の commit を確かめる。プロダクトの統合ブランチとは区別する。

起点は `brief` が案内するコマンドに従う。今の commit が手元の `main` に含まれるときは `main`（`git switch -c <integration-branch> main`）、含まれないときや `main` が無いときは今の commit とする。作るブランチと起点を示して承認を得て、`npx specdojo git --project <project-id> -- switch -c <integration-branch> <start-point>` で作って切り替える。ほかの project の統合ブランチを起点にしない。段階 0 で作った project の設定は未 commit のまま統合ブランチへ移るので、切り替えた後に対象・ブランチ・メッセージを示して承認を得てから、統合ブランチへ commit する。履歴の書き換えや強制切り替えはしない。commit がまだ無く、今のブランチが `main` のときは、土台の commit のコマンド（`git add . && git commit -m "chore: initialize SpecDojo"`）を示して利用者に行ってもらい、済むまで待つ。`main` には commit しない。`main` 以外のブランチで commit が無いときは、初回 commit の対象・ブランチ・メッセージを示して承認を得てから本文の Git 方針で準備する。リモート追跡にあるブランチは `brief` が既存として扱うため、重ねて作らない。

## 段階 2: リモートと同期を用意し、最初の項目を起票する

設定が作った登録簿を使い、未作成の場合だけ `npx specdojo register scaffold --project <project-id>` を提案し、できたファイルを統合ブランチへ commit する。

### リモートと同期を用意する

リモートのリポジトリを用意し、最初の起票の前に `sync` を有効にするのを標準とする。`brief` の `next` が起票（`register add`）を案内しているときは、準備が済んでいるか、手元だけと決めてあるので、次の「最初の項目を起票する」へ進む。途中まで済んでいれば、残りの手順だけを行う。

1. この project の内容を公開するかを 1 問で聞く。公開なら public、非公開なら private のリポジトリを案内し、迷うときは private を勧める。リモートが登録済みのときも、そのリポジトリが public か private かを確かめる。手元だけで開発したいと利用者が言ったときと、リモートをすぐに用意できないときは、「手元だけで始める」へ進む。手元だけの選択肢を、こちらから並べて勧めない。
2. public のときは、`sync` を有効にする前に次を伝え、それでよいかを確かめる。登録簿の内容（課題・リスク・判断の経緯・担当者名など）が、起票のたびに公開されること。後で非公開にしても、公開した間に写された内容は取り消しきれないこと。登録簿を公開したくなければ、project を private のプロジェクトリポジトリに置き、公開するプロダクトのリポジトリを `repos` でつなぐ方法があること。
3. リポジトリの作成と `main` の push は利用者の操作である。次を示し、終わったと返るまで待つ。README などを入れない空のリポジトリを作る。`git remote add origin <url>` で登録する。`git push -u origin main` で `main` を最初に送る（最初に送ったブランチが既定のブランチになるホスティングサービスがあるため）。済んでいる操作は省く。`main` が無いリポジトリでは、統合ブランチを最初に送ることと、既定のブランチがそれになることを伝える。`--protect-main` の hook が `main` の push を拒むときは、最初の 1 回だけ `LEFTHOOK=0 git push -u origin main` で送るよう利用者に案内する。
4. 統合ブランチにいることを確かめ、`.specdojo/specdojo.config.json` の `projects.<project-id>` に `"sync": { "enabled": true }` を足す差分を示し、承認後に書いて commit する。リモートの名前が `origin` でなければ `"remote"` も書く。
5. 本文の Git 方針に従い、`push-range` で範囲を示して承認を得てから、`guarded-push` で統合ブランチを送る。専用ブランチはリモートの統合ブランチから作られるため、この順を変えない。統合ブランチが保護されているなど直接送れないときは、利用者に取り込みを頼んで待つ。
6. `npx specdojo register branch-push --project <project-id> --dry-run` で作るブランチを示し、承認後に `--dry-run` を外す。

途中で止まったときは、原因を示して直してから同じ手順を続ける。すぐに直せなければ「手元だけで始める」へ切り替えてよいかを聞く。

### 手元だけで始める

統合ブランチの設定の `projects.<project-id>` に `"sync": { "enabled": false }` を書く差分を示し、承認後に書いて commit し、最初の起票へ進む。後から有効にできること、その手順は `docs/ja/specdojo/guides/register-operation-guide.md` の「同期を導入する」にあることを伝える。リモートを用意できなかっただけのときは、用意できたら知らせてもらい、上の手順で有効にする。

### 最初の項目を起票する

利用者が解決したい課題は `issue`、決めたいことは `decision`、やることは `todo` として、最初の 1 件を提案する。

本文の「登録簿（register）の使い方」に従い、タイトル・説明・種類・優先度・担当・期限を会話から読み、足りない値だけを聞く。承認後に `npx specdojo register add --project <project-id> --type <type> --title "<title>" --description "<description>" --topic <topic> --by specdojo-orchestrator --commit` で起票する。合意した優先度・担当・期限も渡し、個票の入力・完了条件・作業内容を整える。catalog や schedule の設定を最初の起票の前提にしない。

`sync` が有効なときは、起票が専用ブランチに入り、今の作業ツリーにはまだ無い。`npx specdojo register branch-merge --project <project-id>` で取り込んでから `brief` を読み直す。取り込む前の `brief` は段階 2 のままなので、同じ項目を重ねて起票しない。

## 段階 3: 本文へ返す

段階 3 になったら、注意と次の一手の扱いを本文の「セッションの始めと終わり」へ返す。handoff・受信箱・移行のお知らせをこの skill で重ねて調べない。`doctor` を開始の条件にしない。

## 必要になった設定を足す

運用中は、当面の作業に足りない設定だけを聞く。設定を足しても段階を戻さない。

- コードを変える todo に `repos` が無い、または注意が path の不在を示すときは、名前（`project` は予約名）とパスを順に聞き、実在を確かめる。リポジトリごとのブランチの流れは `docs/ja/specdojo/guides/branch-workflow-guide.md` に従って `integration_branch`・`integration_strategy` を選ぶ。ローカルにそのブランチがあることも確かめる。
- worktree での依存導入・build が要るときだけ `setup.install`・`setup.build` を聞く。人ごとのパスの違いは `.specdojo/specdojo.local.config.json` に置き、commit しない。
- 成果物が定まったら `catalog_path` と `catalog scaffold`、別 project へ起票するなら `external_projects` を相談する。
- 手元だけで始めた project でリモートを使えるようになったら、`docs/ja/specdojo/guides/register-operation-guide.md` の「同期を導入する」に従って `sync` を有効にする。
- agent に委任する場合に provider・名簿・`exec-defaults.yaml` が足りなければ、`npx specdojo config scaffold --provider <name>` や `init --exec --provider <name> --project <project-id>` の差分を提案する。保護設定は executor に書かせず、承認のもとで整える。

設定の差分を承認後に反映し、`npx specdojo config show --project <project-id>` と `brief` で答えどおりか確かめる。agent 実行の設定を整えた場合は `npx specdojo exec validate --project <project-id>` も流す。失敗したら原因と修正差分を示し直す。

## してはいけないこと

- 承認の前に設定を書く、答えを推測する、一度に複数の項目を聞く。
- 認証情報・秘密鍵・`.env`・`secrets/` を読む。
