---
name: specdojo-onboarding
description: orchestrator brief の段階 0〜2 に合わせ、統括を使うかの確認、project の設定、main の最初の commit、統合ブランチ・登録簿・同期の準備、最初の起票を 1 問ずつ案内する。段階 3 では注意の扱いを本文へ返し、必要になった設定だけを補う。 Use to set up SpecDojo in a repository (orchestrator brief stages 0 to 2). Guides the user one question at a time through choosing one project or a coordinator with several projects, adding the project settings, the first commit on main, preparing the integration branch, register and sync, and filing the first register item, and adds missing settings later when they are needed.
---

# SpecDojo の導入と設定を整える

対話の `init` は言語・provider・ニックネームだけを聞き、project は作らない。一括設定のオプションを使った場合も、済んだ準備は聞き直さない。設定キーは `docs/ja/specdojo/references/specdojo-config-reference.md`、操作は `docs/ja/specdojo/references/command-reference.md`（コマンドの一覧から群ごとのファイルへ進む）を正とする。

会話と記録の言語は、オーケストレーター本文の「言語の決め方」（設定の `output_locale`、無ければ `ja`。利用者が別の言語で話しかけたら会話だけ合わせる）に従う。

## 段階を読む

本文が読んだ `npx specdojo orchestrator brief --project <project-id> --format json` を使い、`stage.number` に当たる手順だけを進める。対象未定・project 未作成なら `--project` を省く。各段階の操作後に読み直し、返った段階へ進む。設定エラーや未知の project は、既存の設定と対象を確かめてから修正を提案する。エラーを初期化で消さない。

質問は、会話と設定から答えが分からない項目だけを 1 問ずつ聞く。変更前に中身・変わるファイル・commit の先を本文の「承認の聞き方」で示す。設定変更は差分と答えの根拠を示し、承認後に書く。内容を変えたら承認を取り直す。

## 段階 0: project を設定に足す

project の設定は `main` の `.specdojo/specdojo.config.json` 1 つに置き、project の文書と登録簿は統合ブランチに置く。設定がそろうまで `main` の最初の commit を案内しない。

1. 段階の番号や「未設定」などの内部の言い方を使わず、このリポジトリにまだ project の初期設定が無いことを伝え、「扱う project は 1 つだけですか、複数の project を統括でまとめますか」と 1 問で聞く。迷うときは 1 つだけを勧め、統括は後から足せると伝える。複数をまとめると答えたときだけ「統括でまとめる」へ進み、ほかでは統括の話を以後出さない。すでに project があるなら対象を選び、作り直さない。
2. ID を確かめてから名前を聞く。ID は `prj-` に 4 桁以上の数字を続けた形で、お勧めは `prj-0001`。名前は会話の言語の分かりやすい名前でよい。ID は記録に入るため後から変えられず、名前は後から変えられる。別のリポジトリの登録簿がすでに使っている ID は、commit の `Refs` がどちらを指すか分からなくなるため避ける。
3. 変更するプロダクトのリポジトリが決まっていれば、名前・場所・統合先のブランチを聞く。決まっていなければ後で足す。
4. 「公開の範囲を決める」で、`--sync` か `--no-sync` かを決める。
5. `npx specdojo project add --project <project-id> --name "<name>" <--sync か --no-sync> [--repo <name>=<path> --repo-branch <name>=<branch>] --dry-run` で差分を示し、承認後に `--dry-run` を外す。
6. 「`main` に最初の commit をする」へ進む。

`main` が無く、今のブランチが `develop` のリポジトリでは、`npx specdojo config init --project <project-id> --name "<name>"` で作り、`develop` をそのまま統合ブランチとして使う。

保存済みの `user.nickname` が無ければ、ニックネームを 1 問だけ聞き、`project prepare`（`develop` で始めたときは `config init`）に `--nickname <nickname>` を添える。名簿がまだ無い間、`config set-user` は使わない。

### 公開の範囲を決める

登録簿をリモートへ同期（`sync`）するのを標準とする。聞くのは 1 回だけで、統括でまとめるときも同じ答えをすべての project に使う。

1. 内容を公開するかを 1 問で聞く。公開なら public、非公開なら private のリポジトリを使う。迷うときは private を勧める。リモートが登録済みなら、それが public か private かも確かめる。答えは `--sync` にする（リモートの名前が `origin` でなければ `--sync <remote>`）。
2. public のときは、次を伝えて、それでよいかを確かめる。登録簿の内容（課題・リスク・判断の経緯・担当者名など）が、起票のたびに公開されること。後で非公開にしても、公開した間に写された内容は取り消しきれないこと。登録簿を公開したくなければ、project を private のプロジェクトリポジトリに置き、公開するプロダクトを `repos` でつなぐ方法があること。
3. 手元だけで開発したいと利用者が言ったときと、リモートをすぐに用意できないときは `--no-sync` にする。後から有効にでき、手順は `docs/ja/specdojo/guides/register-operation-guide.md` の「同期を導入する」にあると伝える。この選択肢を、こちらから並べて勧めない。

### `main` に最初の commit をする

`main` の commit と push は利用者の操作である。変わるファイルと次のコマンドを示し、終わったと返るまで待つ。土台だけがすでに commit 済みのときも同じ手順で設定を commit する。

- 1 つだけのとき: `git add . && git commit -m "chore: initialize SpecDojo project"`。前に `init --project` などで project の文書を作ってあれば、`git add . ":(exclude)<base_path>"` に替える。
- `--sync` のとき: README などを入れない空のリポジトリを作り、`git remote add origin <url>`、`git push -u origin main` を行う。`main` を最初に送るのは、最初に送ったブランチが既定のブランチになるホスティングサービスがあるため。`--protect-main` の hook が拒むときは、最初の 1 回だけ `LEFTHOOK=0 git push -u origin main` を案内する。

`git show main:.specdojo/specdojo.config.json` で、設定が `main` に入ったことを確かめてから段階 1 へ進む。入る前に統合ブランチを作らない。

### 統括でまとめる

複数をまとめると答えたときだけ使う。設定や権限を手で書かない。

1. 管理する project ごとに、ID・名前・変更対象のリポジトリの場所と統合先を 1 つずつ聞く。統括は ID だけを確かめる（お勧めは `prj-0000`）。別の登録簿と同じ ID を避けることを先に伝える。
2. 「公開の範囲を決める」を 1 回だけ行う。
3. 統括、管理する project の順に `project add` を流す。先に `--dry-run` の結果をまとめて示し、承認を得る。
4. `npx specdojo config scaffold --coordinator --project <統括の ID> --manages <id> --manages <id> --provider <claude か codex> --dry-run` で書くものを示し、承認後に `--dry-run` を外す。
5. `npx specdojo orchestrator brief --project <統括の ID>` を読む。以後は、返った次の一手を 1 つずつ進めて読み直す。`main` の commit は統括の文書を除く形で返るので、利用者に頼む。`--sync` のときは、続けて上の手順でリモートの登録と `main` の push を頼む。
6. 案内に従い、本体を統括の統合ブランチへ切り替え、project ごとに `project prepare` を流す。管理する project は隣の `<repo>-<project-id>` に置かれる。できた文書は、それぞれの統合ブランチに承認を得て commit する。
7. `--sync` のときは、統合ブランチを `push-range` で示して承認を得て `guarded-push` で送り、project ごとに `register branch-push` を流す。
8. 残りが無くなったら最初の項目を起票し、`npx specdojo coordinator collect --project <統括の ID>` で、管理するすべての project を読めることを確かめる。統括の起動コマンド（`npm run orch:coordinator:claude` か `npm run orch:coordinator:codex`）を伝える。

途中で止まったときは、同じ `brief` から再開する。

## 段階 1: 統合ブランチと登録簿を準備する

`config show` で project リポジトリの `integration_branch`（既定 `project/<project-id>/develop`）を読み、現在ブランチ・作業ツリー・起点の commit を確かめる。プロダクトの統合ブランチとは区別する。

1. 起点は `brief` が案内するコマンドに従う。今の commit が手元の `main` に含まれるときは `main`、含まれないときや `main` が無いときは今の commit とする。作るブランチと起点を示して承認を得て、`npx specdojo git --project <project-id> -- switch -c <integration-branch> <start-point>` で作って切り替える。ほかの project の統合ブランチを起点にしない。履歴の書き換えや強制切り替えはしない。
2. `npx specdojo project prepare --project <project-id> --dry-run` で書くものを示し、承認後に `--dry-run` を外す。人の名簿・ロール定義・登録簿ができる。すでにあるものは飛ばす。
3. できたファイルを、対象・ブランチ・メッセージを示して承認を得て、統合ブランチへ commit する。

`main` には commit しない。`main` 以外のブランチで commit がまだ無いときは、初回 commit の対象・ブランチ・メッセージを示して承認を得てから準備する。リモート追跡にあるブランチは `brief` が既存として扱うため、重ねて作らない。

## 段階 2: 同期を用意し、最初の項目を起票する

登録簿が未作成の場合だけ `npx specdojo register scaffold --project <project-id>` を提案し、できたファイルを統合ブランチへ commit する。

### 同期を用意する

`brief` の `next` が起票（`register add`）を案内しているときは、準備が済んでいるか、手元だけと決めてあるので、「最初の項目を起票する」へ進む。公開の範囲は段階 0 で聞いてあるので、聞き直さない。

1. リモートが未登録か、`main` をまだ送っていなければ、「`main` に最初の commit をする」のリモートの手順を利用者に頼む。`main` が無いリポジトリでは、統合ブランチを最初に送ることと、既定のブランチがそれになることを伝える。
2. 本文の Git 方針に従い、`push-range` で範囲を示して承認を得てから、`guarded-push` で統合ブランチを送る。専用ブランチはリモートの統合ブランチから作られるため、この順を変えない。直接送れないときは、利用者に取り込みを頼んで待つ。
3. `npx specdojo register branch-push --project <project-id> --dry-run` で作るブランチを示し、承認後に `--dry-run` を外す。

`sync` が設定に無い project（前からあるものなど）では、「公開の範囲を決める」を行い、「必要になった設定を足す」の手順で答えを書く。途中で止まったときは、原因を直して続ける。すぐに直せなければ、手元だけ（`"sync": { "enabled": false }`）に切り替えてよいかを聞く。

### 最初の項目を起票する

利用者が解決したい課題は `issue`、決めたいことは `decision`、やることは `todo` として、最初の 1 件を提案する。

本文の「登録簿（register）の使い方」に従い、タイトル・説明・種類・優先度・担当・期限を会話から読み、足りない値だけを聞く。承認後に `npx specdojo register add --project <project-id> --type <type> --title "<title>" --description "<description>" --topic <topic> --by specdojo-orchestrator --commit` で起票する。合意した優先度・担当・期限も渡し、個票の入力・完了条件・作業内容を整える。catalog や schedule の設定を最初の起票の前提にしない。

`sync` が有効なときは、起票が専用ブランチに入り、今の作業ツリーにはまだ無い。`npx specdojo register branch-merge --project <project-id>` で取り込んでから `brief` を読み直す。取り込む前の `brief` は段階 2 のままなので、同じ項目を重ねて起票しない。

## 段階 3: 本文へ返す

段階 3 になったら、注意と次の一手の扱いを本文の「セッションの始めと終わり」へ返す。handoff・受信箱・移行のお知らせをこの skill で重ねて調べない。`doctor` を開始の条件にしない。

最初の 1 件を起票した後の作業も、始める前に起票し、経緯と結果を個票に残す。本文の「作業の前の起票」に従い、利用者にも「頼まれた作業は起票してから進めます」と 1 文で伝える。

## 必要になった設定を足す

運用中は、当面の作業に足りない設定だけを聞く。設定を足しても段階を戻さない。

設定は `main` に置くため、`main` から切ったブランチ（`feature/<project-id>/<topic>`）で直して commit し、`main` への取り込みを利用者に頼む。取り込まれたら、`main` を使う project の統合ブランチへ取り込む。設定を統合ブランチに置いている既存のリポジトリでは、その置き方のまま直す。

- コードを変える todo に `repos` が無い、または注意が path の不在を示すときは、名前（`project` は予約名）とパスを順に聞き、実在を確かめる。リポジトリごとのブランチの流れは `docs/ja/specdojo/guides/branch-workflow-guide.md` に従って `integration_branch`・`integration_strategy` を選ぶ。ローカルにそのブランチがあることも確かめる。
- worktree での依存導入・build が要るときだけ `setup.install`・`setup.build` を聞く。人ごとのパスの違いは `.specdojo/specdojo.local.config.json` に置き、commit しない。
- 別の project を足すときは、`main` から切ったブランチで `project add` を流し、利用者が `main` へ取り込んだ後に `project prepare` を流す。手順は `docs/ja/specdojo/guides/branch-workflow-guide.md` の「2つ目以降のprojectを足す」にある。
- 複数の project をまとめたいと利用者が言ったときは、`docs/ja/specdojo/guides/coordinator-orchestrator-guide.md` の「運用中に統括を足す」に従う。今の project のフォルダは動かさず、統括を隣に置ける。
- 成果物が定まったら `catalog_path` と `catalog scaffold`、別 project へ起票するなら `external_projects` を相談する。
- 手元だけで始めた project でリモートを使えるようになったら、`docs/ja/specdojo/guides/register-operation-guide.md` の「同期を導入する」に従って `sync` を有効にする。
- agent に委任する provider を足すときは、`npx specdojo config scaffold --provider <name>` を `--dry-run` で確かめて提案する。名簿と割り当ては手直しを残して足され、新しい provider は代わりの agent に入る。主に使う agent は `exec-defaults.yaml` の `routing` で相談する。以前の版で始めて名簿か `exec-defaults.yaml` が無いときだけ、`init --exec --provider <name> --project <project-id>` を提案する。検査の npm script を後から足したときは `npx specdojo config scaffold --parent-validations` で親の検証に加える。保護設定は executor に書かせず、承認のもとで整える。

設定の差分を承認後に反映し、`npx specdojo config show --project <project-id>` と `brief` で答えどおりか確かめる。agent 実行の設定を整えた場合は `npx specdojo exec validate --project <project-id>` も流す。失敗したら原因と修正差分を示し直す。

## してはいけないこと

- 承認の前に設定を書く、答えを推測する、一度に複数の項目を聞く。
- 認証情報・秘密鍵・`.env`・`secrets/` を読む。
