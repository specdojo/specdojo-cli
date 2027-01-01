---
specdojo:
  id: specdojo:quick-start-guide
  type: guide
  status: ready
---

# Quick Start ガイド

Quick Start Guide

SpecDojo の導入から始め、オーケストレーターとの対話を通して、管理対象リポジトリと Git flow の初期設定、register での起票・AI 実行、epic から始める schedule による成果物作成、routine の登録までを一貫したストーリーで体験します。

本書では、共通の題材として Web サイトのプロダクトリポジトリ `../landing-page` を用います（※掲載している todo・issue・decision はガイド用の例であり、実プロジェクトの事実ではありません）。

各ステップは次の順序で構成されています:

1. **前提**: その操作に必要な準備や前提条件
2. **具体的対話**: 利用者とオーケストレーターの対話（不足事項の確認、提案、承認、実行の流れ）
3. **得られる結果と確認先**: 操作によって生成・更新されるファイルや確認手順
4. **折りたたんだコマンドと設定差分**: `<details>` で折りたたんだ CLI コマンドや設定ファイルの差分

> [!NOTE]
> オーケストレーターは担当者、期限、採択判断などのプロジェクト事実を勝手に確定しません。必ず利用者に確認・提案し、明示的な承認を得てから実行します。

**対象読者**

- SpecDojo を初めて使い、プロジェクトの作業登録から AI 実行、スケジュール、ルーチン運用までを一通り体験したい開発者・運用者

**この文書で分かること**

- プロジェクトリポジトリの導入と、管理対象リポジトリ（`../landing-page`）および Git flow ブランチルールの初期設定
- register を使った機能追加（todo）、不具合調査（issue）、方針比較（decision）の起票と AI による隔離実行
- epic の起票から成果物カタログ（`dct-*.yaml`）・strategy の作成を経た、schedule による成果物の体系的作成
- routine による定期実行の登録と cron / CI への組み込み

**次に読む文書**

- 登録簿の種別と状態遷移は [[specdojo:register-operation-guide|登録簿運用ガイド]] を参照してください。
- オーケストレーターの起動や安全設計は [[specdojo:orchestrator-operation-guide|オーケストレーター運用ガイド]] を参照してください。
- 隔離実行の詳細は [[specdojo:exec-worktree-guide|exec worktree運用ガイド]]、ブランチ運用規則は [[specdojo:branch-workflow-guide|ブランチワークフローガイド]] を参照してください。

## 前提

次がそろっていれば始められます。

- Node.js 22.17 以上と npm、Git
- Git の名前とメール（`user.name`・`user.email`）の設定
- オーケストレーターと executor に使う provider の agent CLI（別の provider を割り当てるなら、それぞれの CLI）と、そのログイン

まだの場合は、[[specdojo:environment-setup-guide|環境の準備ガイド]] で、使う環境（macOS・Linux・WSL・Windows の Git Bash・Dev Container）の章を上から順に進めてください。

## 1. 導入とオーケストレーターの起動

SpecDojo は、成果物の更新、登録簿の状態遷移、実行記録をプロダクトの Git 履歴に混ぜないため、**別リポジトリ構成（Detached Unit）** を基本とします。

```text
landing-page-workspace/
├── landing-page/                    # 既存のプロダクトリポジトリ（Web サイト本体）
├── landing-page-specdojo/           # SpecDojo プロジェクトリポジトリ
└── landing-page-specdojo-worktrees/ # タスクごとの作業ツリー置き場
```

### 1.1. ワークスペースの準備と導入

Windows では clone 先と exec の worktree の配置を浅くし（例: `C:\ws\app`）、長いユーザー名・app 名も含めた絶対パスを確かめてください。実行記録の相対パスは160文字以内を目安に検査しますが、過去の長い記録は残ります。計算と除外条件は [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]]、長いパスを使えるようにする Git と Windows の設定は [[specdojo:environment-setup-guide|環境の準備ガイド]] の「Windows（Git Bash）」を参照してください。

#### 前提

- ワークスペースディレクトリに既存のプロダクトリポジトリ `landing-page/` があること。
- 冒頭の「前提」を満たしていること。次のコマンドの `npm install` の後、`init` の前に `npx specdojo doctor` で確かめられます。

#### 導入と起動コマンド（本文）

プロダクトリポジトリと並べてプロジェクトリポジトリを作成し、SpecDojo を導入して `init` の質問に答えます。

```bash
mkdir -p landing-page-workspace
cd landing-page-workspace
# 既存プロダクト landing-page と並べてプロジェクトリポジトリを作成
mkdir landing-page-specdojo
git -C landing-page-specdojo init -b main
cd landing-page-specdojo
npm init -y
npm install --save-dev specdojo
npx specdojo init
# commit はまだしない。起動後の会話で project の設定を足してから、土台と一緒に main へ commit する
```

対話式 `init` で聞くのは言語・provider・ニックネームの 3 問だけです（`[]` 内は既定値）。言語の既定は端末の言語（`LC_ALL`・`LC_MESSAGES`・`LANG`）で決まり、日本語でなければ `en` です。答えた言語は、以後の質問と画面、型（kata）、CLI が書く文に使います。

```text
言語 / Language (ja / en) [ja]: ja
オーケストレーターの provider (...) [codex]: claude
あなたのニックネーム [owner]: owner
```

この時点では project・登録簿・人の名簿を作りません。共有の設定の `projects` は空で、ニックネームは Git 管理外の `.specdojo/specdojo.local.config.json` の `user.nickname` に保存します。

agent に作業を任せる設定（agent の名簿 `.specdojo/agent-members.yaml`、起動の設定 `.specdojo/exec-defaults.yaml`、agent の定義と権限の設定、skill）は、すべての provider の分を置きます。後から別の provider を使うときに、設定を足し直さずに済むようにするためです。仕事の割り当てと起動スクリプトは、選んだ provider の分だけです。選ばなかった provider の agent は、名前で指定しない限り動かず、その CLI を入れる必要もありません。

オーケストレーターを起動すると、project がまだ無いことを確かめ、次の順に進めます。

1. 扱う project が 1 つだけか、複数の project を統括でまとめるかを聞きます。迷うときは 1 つだけで始めます。統括は後から足せます。複数をまとめるときの続きは [[specdojo:coordinator-orchestrator-guide|統括オーケストレーター設計ガイド]] の「最初の導入から統括を使う」に従います。
2. project の ID と名前、変更するプロダクトのリポジトリ（後でもつなげます）、公開の範囲を聞き、`npx specdojo project add` で設定に足します。書くのは設定だけで、project の文書は作りません。
3. 土台と設定を、利用者が `main` に最初の commit として入れます。オーケストレーターは `main` に commit しません。
4. project の統合ブランチ（登録簿の記帳と作業の結果を集めるブランチ。既定は `project/<project-id>/develop`）を `main` から作って切り替え、`npx specdojo project prepare` で登録簿・人の名簿・ロール定義を作って commit します。

設定は `main` に、project の文書と登録簿は統合ブランチに置きます。人の名簿には保存済みのニックネームを使います。ロール定義（`pm-roles.yaml`）では、標準の 8 ロールをすべて最初の人に割り当てます。使わないロールは後で外せます。agent への委譲や開発環境は、その後の会話で必要に応じて設定します。

手で進めるときは、次を実行します。

```bash
npx specdojo project add --project prj-0001 --name "LP サイト改善プロジェクト" --no-sync
git add . && git commit -m "chore: initialize SpecDojo"
git switch -c project/prj-0001/develop main
npx specdojo project prepare --project prj-0001
git add . && git commit -m "chore: prepare prj-0001"
```

登録簿の記帳は、リモートへ同期（`sync`）するのが標準です。公開の範囲を答えると、`--no-sync` の代わりに `--sync` で設定に書きます。非公開の project なら private、公開する project なら public のリポジトリを使います。リポジトリの作成と `main` の push は、最初の commit の後に、オーケストレーターの案内に従って利用者が行います。手元だけで開発したいときと、リモートをすぐに用意できないときは、そう答えれば同期せずに進められます。手順、public にするときの注意、後から有効にする方法は [[specdojo:register-operation-guide|登録簿運用ガイド]] の「同期を導入する」を参照してください。

このリポジトリに別の project を足すときは、`main` から切ったブランチで `npx specdojo project add` を実行し、設定の変更を `main` へ取り込んでから、`npx specdojo project prepare` で統合ブランチと作業ツリーを用意します。前の project の途中の記録を含まずに始められます。最初の project の設定が統合ブランチだけにあるときは、先にその設定を `main` へ取り込みます。手順は [[specdojo:branch-workflow-guide|ブランチワークフローガイド]] の「2つ目以降のprojectを足す」を参照してください。`git init -b develop` で始めたリポジトリでは、`init` と `config init` が設定に `"integration_branch": "develop"` を書き、`develop` をそのまま統合ブランチとして使えます。選び方は [[specdojo:git-branching-standard|Git ブランチ運用標準]] の「別リポジトリ構成のブランチ」を参照してください。

後から別の provider にも作業を任せるときは、次のように足します。例は Codex を足す場合です。

```bash
npx specdojo config scaffold --provider codex
```

agent の設定と起動スクリプトのうち足りないものだけを足し、手を加えた名簿と割り当ては変えません。新しい provider の agent は、代わりの agent（`fallback_executor_by`・`fallback_reporter_by`）がまだ書かれていない割り当てに、代わりとして入ります。主に使う agent を替えるときは、`.specdojo/exec-defaults.yaml` の `routing` を直します。詳しくは [[specdojo:exec-config-guide|exec設定ガイド]] の「使う provider を足す」を参照してください。

以前の版の `init` で始めたリポジトリに agent の名簿と `exec-defaults.yaml` が無いときは、`npx specdojo init --exec --provider <name> --project <project-id>` で作ります。`exec run` が `agent nickname not found in agent-members.yaml` で止まる場合にも、この設定を確かめます。すでにある project では、設定を変えずに、設定にある置き場へ足りないファイルだけを作ります。project がまだ無ければ、保存済みのニックネームで project・登録簿・人の名簿も作ります。`init` の最後の案内に出る `claude-executor` は名簿の別名で、`exec run --dry-run` には向き先の agent（`sonnet-executor`）が出ます。

一括で設定する場合は、従来どおり `npx specdojo init --yes --project prj-0001 --name "LP サイト改善プロジェクト" --nickname owner --provider claude` を使えます（`--exec` を付けても結果は同じです）。`--project` または `--yes` は質問せず project を作り、`--nickname` の名前は人の名簿と手元の設定に保存します。統合ブランチがまだ無ければ、最後の「次の手順」が、共有の設定と土台を commit し、統合ブランチを作って切り替え、project の文書をそこへ commit する順を案内します。この場合も `main` に project の文書は入れません。`--catalog`・`--devcontainer`・`--lefthook`・`--kata-locale` などの指定も使えます。

Git hook を作ると、commit の前に文書の整形・検査と実行記録の認証情報の検査を、push の前に実行記録の配置の検査を流します。main への push を拒む検査は `--protect-main` を付けたときだけ足します。GitHub Actions の workflow は質問せず、`--github-actions` を付けたときだけ作ります。後から足す場合は `npx specdojo config scaffold --lefthook` と `npx specdojo config scaffold --github-actions` を使います。詳細は [[specdojo:command-reference-setup|CLIコマンドリファレンス（導入と設定）]] の `config scaffold` を参照してください。

初期化が完了すると、選んだ provider のオーケストレーター起動スクリプトが案内されます。次のコマンドでオーケストレーターを起動します。

```bash
npm run orch:opus
```

provider に応じて `npm run orch:sonnet`、`npm run orch:sol`、`npm run orch:opencode` などが利用できます。`package.json` が無いリポジトリには起動スクリプトを足せないため、`init` は代わりに `npx specdojo orchestrator launch --provider claude -- …` の形の起動コマンドを案内します。詳細は [[specdojo:orchestrator-operation-guide|オーケストレーター運用ガイド]] を参照してください。

Claude Code では `orch:opus:attach`・`orch:sonnet:attach` も追加されます。`launch` を使う `orch:opus`・`orch:sonnet` と違い、`attach`（experimental）は登録簿の依頼などの変化を対話中に知らせます。

#### 具体的対話

起動後、ターミナルでオーケストレーターとのセッションが始まります。

```chat
あなた: SpecDojo の導入ができました。このプロジェクトを進めたいです。

オーケストレーター: このリポジトリには、まだプロジェクトの初期設定がありません。扱うプロジェクトは 1 つだけですか？ それとも、複数のプロジェクトを統括でまとめますか？ 迷うときは 1 つだけをお勧めします。統括は後から足せます。

あなた: 1 つだけです。

オーケストレーター: プロジェクト ID は `prj-` に 4 桁以上の数字を続けた形で、お勧めは `prj-0001` です。名前は日本語の分かりやすい名前で大丈夫です。ID は記録に入るため後から変えず、名前は後から変更できます。ID はこれでよいですか？ 名前と、決まっていれば、変更するプロダクトのリポジトリも教えてください。

あなた: ID はそれで大丈夫です。名前は LP サイト改善プロジェクトです。リポジトリは後でつなぎます。

オーケストレーター: 記録を残すリモートのリポジトリを用意します。このプロジェクトの内容は公開しますか？ 迷うときは、非公開をお勧めします。手元だけで進めることもできます。

あなた: 公開しません。

オーケストレーター: 設定を書きました。内容を確かめて、`main` に最初の commit をしてください。続けて private の空のリポジトリを作り、登録と push をお願いします。終わったら教えてください。
  `git add . && git commit -m "chore: initialize SpecDojo"`
  `git remote add origin <url>`
  `git push -u origin main`

あなた: 終わりました。

オーケストレーター: `main` から統合ブランチ `project/prj-0001/develop` を作って切り替え、保存済みのニックネーム owner で人の名簿と登録簿を作り、そこへ commit します。よいですか？

あなた: はい。

オーケストレーター: commit しました。統合ブランチを送ってから、登録簿の同期用のブランチを作ります。送る範囲をお見せしますので、確かめてください。

あなた: 確かめました。進めてください。

オーケストレーター: 同期の準備ができました。最初に取りかかることを教えてください。
```

プロジェクト名は人の名簿の `title` に入るため、そこを書き換えて変更できます。名簿は設定の `members_path` のファイル（この例では `docs/ja/projects/prj-0001/030-project-management/pm-members.yaml`）です。名前を変更するコマンドと、ID を変更する手段はありません。

#### 得られる結果と確認先

- `docs/ja/projects/prj-0001/controls/project-register/` に登録簿の基本構造が作成されます。
- `package.json` に `orch:opus` などの起動スクリプトが追加されます。
- 統合ブランチ `project/prj-0001/develop` が作られ、以後の記帳と作業の結果はここに集まります。
- オーケストレーターが対話可能になります。

SpecDojo の版を上げるときは、まず `npx @specdojo/update --dry-run` で計画を確かめ、`npx @specdojo/update` で流します。道具は移行のお知らせを読み、古い版で行う段、設定の書き換え、導入、新しい版で行う段、配った写しの確かめを順に進めます。人が行う作業では止まって案内します。0.18.x 以前から上げる最初の 1 回はこの呼び方を使ってください。0.19.0 以降の `npx specdojo update` は同じ道具の最新版へ引数を渡します。

版を上げずに配ったファイルだけを確かめるときは `npx specdojo update --files-only` を使います。`--apply-unmodified` を付けると、配ったまま手を加えていない写しを聞かずに更新し、新しい版で新しく配るファイルを聞かずに足します。更新後は案内に従って動いているオーケストレーターなどを再起動し、`npx specdojo doctor` で残る移行を確かめてください。お知らせは `npx specdojo notice apply --project <project-id> --dry-run` で起票内容を確認してから、`--dry-run` を外して todo にできます。詳細は [[specdojo:command-reference-setup|CLIコマンドリファレンス（導入と設定）]] の `update` を参照してください。

同じリポジトリを複数の環境（別の端末、コンテナ、CI など）で使う場合は、SpecDojo の版をそろえてください。新しい版が作った記録や commit の形を、古い版が読めないことがあります。版ごとの影響は [CHANGELOG](https://github.com/specdojo/specdojo-cli/blob/main/CHANGELOG.md) の「移行の注意」で確かめます。そろえる手順は次のとおりです。

1. 走行中の run を終えます。
2. 1 つの環境で上の手順により版を上げ、`package.json`・lockfile・配ったファイルの変更を commit して共有します。
3. ほかの環境は変更を取り込んで `npm ci` を実行し、`npx specdojo --version` で版が同じことを確かめます。

#### 折りたたんだコマンドと設定差分

<details>
<summary>初期設定の確認コマンドとディレクトリ構造（クリックで展開）</summary>

```bash
# プロジェクト一覧の確認
npx specdojo project list

# 作成された登録簿の確認
ls -l docs/ja/projects/prj-0001/controls/project-register/
```

生成された初期ディレクトリ構成:

```text
landing-page-specdojo/
├── .specdojo/
│   ├── agent-members.yaml
│   ├── exec-defaults.yaml
│   └── specdojo.config.json
├── docs/ja/projects/prj-0001/
│   ├── 030-project-management/
│   │   ├── pm-members.yaml
│   │   └── pm-roles.yaml
│   └── controls/
│       └── project-register/
│           └── generated/
└── package.json
```

provider ごとの agent の定義（`.claude/`・`.codex/`・`.opencode/`・`.github/agents/`・`opencode.json`）と権限の設定（`.specdojo/claude/` など）は省いています。最初の項目を起票すると、`project-register/` に個票と `events/` が加わります。

</details>

### 1.2. 使う環境のパターン

Dev Container と tmux は起動後の会話で設定します。一括設定では `init --yes` に以下のオプションを付けます。組み合わせは次の 7 つです。必要な道具の導入と doctor による確認は、[[specdojo:environment-setup-guide|環境の準備ガイド]] を参照してください。

| パターン              | `init` の答え・オプション                            | 作られるもの・入り方                                                                                                                                       |
| --------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dev Container         | `--devcontainer --devcontainer-preset minimal`       | `.devcontainer/`。VS Code の「Dev Containers: Reopen in Container」で開く                                                                                  |
| Dev Container ＋ tmux | `--devcontainer`（recommended と full は tmux 込み） | `.devcontainer/` と `.specdojo/host/devcontainer-tmux.sh`。常時稼働ホストでの使い方は [[specdojo:remote-host-development-guide\|常時稼働ホスト運用ガイド]] |
| macOS                 | 既定（Dev Container・tmux とも使わない）             | 手元の端末でそのまま使う                                                                                                                                   |
| macOS ＋ tmux         | `--tmux`                                             | `.specdojo/host/local-tmux.sh`。`bash .specdojo/host/local-tmux.sh` でセッションに入る                                                                     |
| WSL                   | 既定                                                 | WSL の端末でそのまま使う                                                                                                                                   |
| WSL ＋ tmux           | `--tmux`                                             | `.specdojo/host/local-tmux.sh`。`bash .specdojo/host/local-tmux.sh` でセッションに入る                                                                     |
| Windows ＋ Git Bash   | `--no-tmux`                                          | Git Bash の端末でそのまま使う。手順と注意は「Windows と Git Bash で使う」                                                                                  |

どのパターンでも、最初の 10 分の目標は「最初の todo を起票し、agent に 1 件流す」ことです。

```bash
npx specdojo init --tmux            # 起動後の会話でも設定できる
bash .specdojo/host/local-tmux.sh   # tmux のパターンだけ。抜けるときは Ctrl-b d
npm run orch:opus                   # オーケストレーターに「最初の todo を起票して流して」と頼む
```

- tmux のパターンでは、端末を閉じたり接続が切れたりしても、セッションの中で流したオーケストレーターや `exec run` が続きます。入り直すときは同じスクリプトを流します。
- WSL では、作業ツリーを Linux 側のホーム（例: `~/src`）に置きます。

### 1.3. Windows と Git Bash で使う

WSL を入れずに、Git for Windows に付く Git Bash で使えます。道具の導入と、長いパス・改行の Git の設定は、先に [[specdojo:environment-setup-guide|環境の準備ガイド]] の「Windows（Git Bash）」で済ませます。

```bash
npx specdojo init --yes --no-tmux   # tmux は Git Bash に無いため使わない
```

- `init`（と `config init`）は、作業ツリーの改行を LF にそろえる `.gitattributes` を置きます（`*.cmd`・`*.bat`・`*.ps1` だけ CRLF）。すでに `.gitattributes` があれば、`*` の行を前からある行より前に足すため、`*.sln text eol=crlf` のような個別の指定はそのまま効きます。すでに CRLF で checkout したファイルがある場合は、表示に従って `git add --renormalize .` を 1 回流して commit します。
- 長いパスに備えて、clone 先と worktree の置き場は浅くします（「ワークスペースの準備と導入」を参照）。
- SpecDojo が `npm`・`specdojo`・`markdownlint` などの `.cmd` を起動するときは、Windows では `cmd.exe` を介します。改行を含む引数は `cmd.exe` で渡せないため、複数行の本文は `register add --section-file` などでファイルから渡します。
- agent の `command_template` は、PowerShell や `cmd.exe` から `specdojo` を起動しても Git for Windows の `bash.exe` で動きます。一重引用符・コマンドの前の環境変数・`"$(cat)"` は Linux・macOS と同じ書き方で使えます。`bash.exe` は `git` の場所と既定の導入先から探し、見つからなければ `doctor` と `exec run` が導入を案内して止まります。別の場所に入れた場合は、環境変数 `SPECDOJO_GIT_BASH` に `bash.exe` の絶対パスを設定します。詳細は [[specdojo:exec-config-guide|exec設定ガイド]] の「Windows での起動」を参照してください。
- job と routine の段は、agent のコマンドと違い、Windows では `cmd.exe` で動きます。段の書き方の注意は [[specdojo:job-sequence-guide|順次実行 Job の例]] を参照してください。
- 以前の版が `package.json` に追加した `orch:sol`・`orch:luna`・`orch:agy`・`orch:agy-neon` は `"$(cat …)"` を含むため、Windows では指示が渡りません。直し方は [[specdojo:orchestrator-operation-guide|オーケストレーター運用ガイド]] の「Windows で使う」を参照してください。
- Claude Code と codex の sandbox の効き方は、Windows では Linux・macOS と違います。agent に任せる前に、実機で `npx specdojo exec run --register <id>` を 1 件流し、agent が作業ツリーの外へ書けないことと、検証が通ることを確かめます。

## 2. 管理対象リポジトリと Git flow の設定

### 前提

- オーケストレーターと対話中であること。
- プロダクトリポジトリ `../landing-page` が Git で初期化されており、`main` および `develop` ブランチが存在すること。

### 具体的対話

オーケストレーターにプロダクトリポジトリの接続と Git flow ルールの設定を依頼します。オーケストレーターはブランチ名や統合方式の不足事項を確認し、利用者が選択した後に設定を適用します。

```chat
あなた: 隣にある ../landing-page を管理対象リポジトリに追加して、Git flow のブランチルールで運用したいです。

オーケストレーター: ../landing-page をプロダクトリポジトリ（repos）として接続し、Git flow のブランチ運用ルールを設定します。以下の運用設定について確認させてください:
  1. 統合先ブランチ（integration_branch）: develop でよろしいですか？（本番用の main と日々の開発統合用の develop を分ける Git flow 構成）
  2. 作業ブランチ命名規則（branch_template）: feature/{topic} でよろしいですか？（例: feature/add-faq-section）
  3. 統合方式（integration_strategy）: ff（Fast-Forward 早送り統合）にしますか、それとも merge（マージコミット作成）にしますか？（推奨は履歴が直線的になる ff です）
  4. コミット件名規則（commit_subject_template）: Conventional Commits 形式 {type}({scope}): {title} で統一しますか？
  5. 依存解決（setup）: 隔離作業ツリーで追跡済み package-lock.json ごとに npm ci を実行（install: true）しますか？

あなた: 統合先は develop、作業ブランチは feature/{topic}、統合方式は ff、コミット件名は提案どおりの Conventional Commits、依存解決は install: true でお願いします。

オーケストレーター: 承知しました。以下の設定を .specdojo/specdojo.config.json の projects.prj-0001.repos に追加します:
  ・リポジトリ名: landing-page
  ・パス: ../landing-page
  ・統合先ブランチ: develop
  ・作業ブランチ規則: feature/{topic}
  ・統合方式: ff
  ・コミット件名: {type}({scope}): {title}
  ・setup: { "install": true, "build": false }
  この変更を適用してよろしいですか？

あなた: はい、適用してください。

オーケストレーター: 設定を更新しました。landing-page が管理対象として認識されました。
  VS Code でプロジェクトリポジトリとプロダクトリポジトリを同時に開くマルチルートワークスペース（prj-0001.code-workspace）を生成できますが、作成しますか？

あなた: はい、作成してください。

オーケストレーター: prj-0001.code-workspace を生成しました。VS Code で「ファイル > ワークスペースを開く」から開くことで、両リポジトリを 1 つのウィンドウで操作できます。
```

### 得られる結果と確認先

- `.specdojo/specdojo.config.json` に `repos` 定義が保存され、`../landing-page` がプロジェクトの管理下に入ります。
- `npx specdojo project list` で project ID と解決済み schedule / execution パスを確認します。repos 一覧は表示されません。
- `prj-0001.code-workspace` が作成され、VS Code で 2 つのリポジトリを同時に開けます。

### 折りたたんだコマンドと設定差分

<details>
<summary>repos 設定差分と CLI コマンド（クリックで展開）</summary>

`.specdojo/specdojo.config.json` の設定差分:

```json
{
  "projects": {
    "prj-0001": {
      "base_path": "docs/ja/projects/prj-0001",
      "project_register_path": "controls/project-register",
      "catalog_path": "010-deliverables-catalog",
      "schedule_path": "schedule",
      "execution_path": "execution",
      "members_path": "030-project-management/pm-members.yaml",
      "roles_path": "030-project-management/pm-roles.yaml",
      "routines_path": "routines",
      "jobs_path": "jobs",
      "repos": [
        {
          "name": "landing-page",
          "path": "../landing-page",
          "integration_branch": "develop",
          "branch_template": "feature/{topic}",
          "integration_strategy": "ff",
          "commit_subject_template": "{type}({scope}): {title}",
          "merge_message_template": "Merge branch '{branch}' into {target}",
          "setup": {
            "install": true,
            "build": false
          }
        }
      ]
    }
  }
}
```

`install: true` は追跡済み `package-lock.json` ごとに `npm ci` を行います。project の設定は `main` に置くため、変更は `main` から切ったブランチで commit し、利用者が `main` へ取り込みます。exec は統合ブランチの設定を読むので、実行の前に `main` を統合ブランチ（`project/prj-0001/develop`）へ取り込んでください。

対応する手動確認・ワークスペース生成コマンド:

```bash
# project ID と schedule・execution のパスの確認（repos は設定ファイルで確かめる）
npx specdojo project list

# VS Code マルチルートワークスペースの生成
npx specdojo config scaffold --workspace --project prj-0001
```

</details>

## 3. registerをユースケース別に使う

register（登録簿）は、問題・判断・作業を個票として残し、追跡する入口です。
ここでは `../landing-page` を題材に、初学者がよく直面する 3 つのユースケース（機能追加の todo、不具合の issue、方針決定の decision）を対話で進めます。

> [!NOTE]
> 掲載している FAQ 追加、メニュー不具合、問い合わせフォーム方針の各事例は、ガイド用のサンプルであり実プロジェクトの事実ではありません。

### 3.1. 機能追加を起票する（todo）

#### 前提

- LP にユーザーから寄せられる疑問に答える「よくある質問（FAQ）」セクションをページ下部に追加したい。
- 目的と完了条件を定めて作業を追跡したい。

#### 具体的対話

```chat
あなた: LP によくある質問（FAQ）セクションを追加したいので、todo を起票してほしいです。

オーケストレーター: FAQ セクション追加の todo を起票します。登録項目について確認させてください:
  ・タイトル: 「よくある質問（FAQ）セクションを追加する」
  ・topic（個票ファイル名や作業ブランチ名に使われます）: add-faq-section
  ・優先度: medium（通常）でよろしいですか？
  ・完了期日（due_on）: 目安の日付はありますか？（未定なら空欄にします）
  ・難しさ（difficulty）: 既存のコンポーネント構成に沿った追加のため medium を推奨します。
  ・担当者（owner）: 名簿から選べる nickname を割り当てますか？

あなた: 優先度は medium、担当は owner、期日は 2026-11-30、難しさは medium でお願いします。

オーケストレーター: 承知しました。以下の内容で todo を起票し、登録簿へコミットします:
  ・種別: todo
  ・タイトル: 「よくある質問（FAQ）セクションを追加する」
  ・topic: add-faq-section
  ・優先度: medium、担当: owner、期日: 2026-11-30、難しさ: medium
  ・入力: FAQ の質問項目と掲載方針は未確定。実装前に利用者へ確認する
  起票を実行してよろしいですか？

あなた: はい、実行してください。

オーケストレーター: 個票 PJR-FA01（例）を作成し、登録簿へコミットしました。
  個票ファイル docs/ja/projects/prj-0001/controls/project-register/pjr-fa01-add-faq-section.md を確認してください。
  個票の「完了条件」に、掲載する質問項目、アコーディオン UI の動作、モバイル表示での検証条件などを記載しておくと、後の AI 実行がスムーズになります。
```

#### 得られる結果と確認先

- 個票ファイル `docs/ja/projects/prj-0001/controls/project-register/pjr-fa01-add-faq-section.md` が作成されます。
- `docs/ja/projects/prj-0001/controls/project-register/generated/pjr-index.md`（登録簿一覧）に項目が追加されます。
- 個票に章立て（概要、完了条件、作業内容、対応結果）が用意されます。

#### 折りたたんだコマンドと設定差分

<details>
<summary>CLI コマンドと作成された個票の例（クリックで展開）</summary>

対応する CLI コマンド:

```bash
npx specdojo register add \
  --project prj-0001 \
  --type todo \
  --title "よくある質問（FAQ）セクションを追加する" \
  --topic add-faq-section \
  --description "LP のページ下部に FAQ セクションを追加し、質問と回答、アコーディオン UI、モバイル表示を整える。" \
  --priority medium \
  --owner owner \
  --due 2026-11-30 \
  --difficulty medium \
  --input "FAQ の質問項目と掲載方針は実装前に利用者へ確認する" \
  --commit-type feat \
  --commit-scope add-faq-section \
  --by specdojo-orchestrator \
  --commit
```

作成される個票の Frontmatter:

```yaml
---
specdojo:
  id: prj-0001:pjr-fa01-add-faq-section
  type: project
  status: draft
  rulebook: specdojo:pjr-rulebook
  part_of:
    - prj-0001:pjr-index
  item_type: todo
  item_status: open
  priority: medium
  owner: owner
  due_on: "2026-11-30"
---
```

</details>

### 3.2. 不具合を調べて直す（issue）

#### 前提

- スマートフォンで LP を閲覧中、ナビゲーションメニューを開いてリンクをタップしてもメニューオーバーレイが閉じない問題が報告された。
- 症状と再現条件を記録し、原因調査と修正を進めたい。

#### 具体的対話

```chat
あなた: スマホ表示でナビゲーションメニューを開いた後、リンクをタップしてもメニューが閉じない不具合があります。issue を起票して調査したいです。

オーケストレーター: ナビゲーションメニュー不具合の issue を起票します。以下の内容を確認させてください:
  ・タイトル: 「スマホ表示でナビゲーションメニューが閉じない不具合の調査と修正」
  ・topic: fix-mobile-nav-close
  ・優先度: モバイル利用者の閲覧に影響するため high を推奨しますが、いかがでしょうか？
  ・担当者: owner でよろしいですか？
  ・難しさ（difficulty）: 原因調査と修正が必要なため medium に設定しますか？
  ・再現条件: 現時点で分かっている再現手順や環境はありますか？

あなた: 優先度は high、担当は owner、難しさは medium でお願いします。再現条件は画面幅 768px 以下の環境で、メニュー内のアンカーリンクをクリックした際にオーバーレイの閉じる処理が発火していません。

オーケストレーター: 承知しました。以下の内容で issue を起票します:
  ・種別: issue
  ・タイトル: 「スマホ表示でナビゲーションメニューが閉じない不具合の調査と修正」
  ・topic: fix-mobile-nav-close
  ・優先度: high、担当: owner、難しさ: medium
  ・再現条件のメモを個票の「入力」セクションに記載します
  起票を実行してよろしいですか？

あなた: はい、起票してください。

オーケストレーター: 個票 PJR-NV02（例）を作成しました。
  課題ログ（docs/ja/projects/prj-0001/controls/generated/pm-issue-log.md）にも登録されました。
  調査結果や修正方針が定まったら、個票の「影響範囲」「対応方針」「対応結果」に記録します。
```

#### 得られる結果と確認先

- 個票ファイル `docs/ja/projects/prj-0001/controls/project-register/pjr-nv02-fix-mobile-nav-close.md` が作成されます。
- `docs/ja/projects/prj-0001/controls/generated/pm-issue-log.md`（課題ログ）に登録されます。

#### 折りたたんだコマンドと設定差分

<details>
<summary>CLI コマンドと課題ログの反映例（クリックで展開）</summary>

対応する CLI コマンド:

```bash
npx specdojo register add \
  --project prj-0001 \
  --type issue \
  --title "スマホ表示でナビゲーションメニューが閉じない不具合の調査と修正" \
  --topic fix-mobile-nav-close \
  --description "画面幅768px以下でメニュー内リンクを選んでもナビゲーションオーバーレイが閉じない。原因調査と修正を行う。" \
  --input "再現条件: 画面幅768px以下でメニューを開き、アンカーリンクを選択する" \
  --priority high \
  --owner owner \
  --difficulty medium \
  --by specdojo-orchestrator \
  --commit
```

生成される課題ログの例:

```markdown
| ID       | ステータス | タイトル                                                       | 優先度 | 担当  |
| -------- | ---------- | -------------------------------------------------------------- | ------ | ----- |
| PJR-NV02 | open       | スマホ表示でナビゲーションメニューが閉じない不具合の調査と修正 | high   | owner |
```

</details>

### 3.3. 実装方針を比較して決める（decision）

#### 前提

- LP に問い合わせフォームを設置するにあたり、複数の選択肢（外部フォームサービス、自前サーバーレス関数、mailto リンクなど）があり、トレードオフを比較して決定したい。

#### 具体的対話

```chat
あなた: 問い合わせフォームの実装方針をいくつか比較して決めたいので、decision を起票して相談したいです。

オーケストレーター: 問い合わせフォーム実装方針の decision を起票します。確認事項です:
  ・タイトル: 「問い合わせフォームの実装方針を比較・決定する」
  ・topic: contact-form-strategy
  ・担当者: 名簿から選べる nickname を割り当てますか？
  ・比較検討する選択肢の候補として、以下を個票に整理してよろしいでしょうか:
    - 案 A: 外部フォームサービス（Formspree や Google Forms 等）の埋め込み連携
    - 案 B: サーバーレス関数（API エンドポイント）による自前送信処理の実装
    - 案 C: mailto リンクまたは問い合わせメールアドレスの掲示のみ

あなた: 担当は owner、選択肢はその 3 つで比較を作成してください。

オーケストレーター: 以下の内容で decision を起票します:
  ・種別: decision
  ・タイトル: 「問い合わせフォームの実装方針を比較・決定する」
  ・topic: contact-form-strategy
  ・担当: owner
  起票を実行してよろしいですか？

あなた: お願いします。

オーケストレーター: 個票 PJR-CF03（例）を作成しました。各選択肢の長所・短所を個票に整理しました:
  - 案 A: 導入が迅速でサーバー保守不要。外部サービスの利用規約や制限がトレードオフ。
  - 案 B: デザインと挙動を完全制御できるが、スパム対策やバックエンド保守が必要。
  - 案 C: 実装工数ゼロだが、メールクライアント起動の手間とアドレス収集スパムのリスク。
  初期リリースとしてはどの方針を採用しますか？採択理由と合わせてご指示ください（オーケストレーターが勝手に採択案を決定することはありません）。

あなた: 保守負荷を抑えて最短で安全に開始したいため、案 A（外部フォームサービス連携）を採用します。

オーケストレーター: 承知しました。以下の内容で個票を更新し、decision を完了（decided）にしてよろしいですか？
  ・決定内容: 「案 A: 外部フォームサービスの埋め込み連携を採用」
  ・採択理由: 「保守工数の削減とスパム対策の両立」

あなた: はい、完了してください。

オーケストレーター: decision PJR-CF03 を完了（decided）としてクローズしました。
  決定ログ（docs/ja/projects/prj-0001/controls/generated/pm-decision-log.md）に記録されました。
```

#### 得られる結果と確認先

- 個票ファイル `docs/ja/projects/prj-0001/controls/project-register/pjr-cf03-contact-form-strategy.md` に選択肢・決定内容・採択理由が記録され、ステータスが `decided` になります。
- `docs/ja/projects/prj-0001/controls/generated/pm-decision-log.md`（決定ログ）に反映されます。

#### 折りたたんだコマンドと設定差分

<details>
<summary>CLI コマンドと決定ログの反映例（クリックで展開）</summary>

起票と完了の CLI コマンド:

```bash
# decision の起票
npx specdojo register add \
  --project prj-0001 \
  --type decision \
  --title "問い合わせフォームの実装方針を比較・決定する" \
  --topic contact-form-strategy \
  --description "問い合わせフォームの方式を比較し、選択肢・トレードオフ・採択理由を記録する。" \
  --input "候補: 外部フォームサービス、自前サーバーレス関数、mailtoリンク" \
  --owner owner \
  --by specdojo-orchestrator \
  --commit

# 選択肢・決定内容・採択理由を個票に書いたら、先に commit する
# （個票に未 commit の変更があると、次の register close --commit は記帳せずに止まる）
git add docs/ja/projects/prj-0001/controls/project-register/pjr-cf03-contact-form-strategy.md
git commit -m "docs: record contact form decision"

# 個票編集後のクローズ（decided への遷移）
npx specdojo register close \
  --project prj-0001 \
  --id PJR-CF03 \
  --status decided \
  --by owner \
  --conclusion "案 A: 外部フォームサービスの埋め込み連携を採用（保守工数削減とスパム対策両立）" \
  --commit
```

</details>

### 3.4. その他の種別と運用ガイド

register には上記のほか、以下の種別があります。目的に応じて使い分けてください。詳しい種別の選び方と状態遷移は [[specdojo:register-operation-guide|登録簿運用ガイド]] を参照してください。

| 種別             | 主な用途                                   | 完了時の状態                  |
| ---------------- | ------------------------------------------ | ----------------------------- |
| `todo`           | 完了条件を定義して実行する作業項目         | `done`                        |
| `issue`          | 症状・原因・影響を調査して解決する問題     | `done`                        |
| `decision`       | 選択肢を比較し理由を残して下す意思決定     | `decided`                     |
| `question`       | まだ答えの出ていない論点や確認事項         | `decided`                     |
| `change-request` | 合意済みの仕様やスコープを変更する要求     | `done`                        |
| `risk`           | 発生前に備える潜在的な危険・不確実性       | `done`                        |
| `note`           | 後から参照するための観察記録・メモ         | `done`（`conclusion` を残す） |
| `epic`           | 複数の作業を束ねるトラック単位の大括り     | `done`（人が判断）            |
| `handoff`        | セッション・LLM を切り替えるときの引き継ぎ | `done`（受け取った）          |

## 4. 発展: worktreeで1タスクを隔離実行する

登録した作業は、AI エージェント（executor / reporter）に委任して実行できます。
手元の作業ツリーを保護するため、SpecDojo は Git worktree による**隔離実行**を行います。

### 前提

- 3.1 で起票した FAQ 追加の todo（`PJR-FA01`）の個票に完了条件が書かれ、commit されていること。
- agent の名簿（`.specdojo/agent-members.yaml`）と agent ルーティング（`.specdojo/exec-defaults.yaml`）があり、必要な agent CLI / provider が利用可能であること。2 つのファイルは `init` が作ります。以前の版で始めて無ければ、`npx specdojo init --exec --provider claude --project prj-0001` で作り（provider は使うものに替えます）、内容を確かめて、作られたファイルを commit します。隔離実行は commit 済みの内容から作業ツリーを作るため、commit しないと provider の設定が agent に届きません。
- プロダクトリポジトリ `../landing-page` の `develop` ブランチが作業可能な状態であること。

### 具体的対話

オーケストレーターに起票済みタスクの隔離実行を依頼します。オーケストレーターは実行方式（worktree）、作業ブランチ名、統合先ブランチを提示して承認を得てから実行します。

```chat
あなた: 起票した FAQ 追加の todo（PJR-FA01）を AI に実行させたいです。安全に進めてください。

オーケストレーター: PJR-FA01 の AI 実行（exec run）を準備します。以下の計画を確認させてください:
  ・隔離実行: ../landing-page-specdojo-worktrees/<実際に割り当てられる task ID>/ に専用の作業環境を隔離作成します。
  ・Git flow 規則の適用: 設定済みのブランチ規則に従い、プロダクト側（../landing-page）に作業ブランチ feature/add-faq-section を作成します。
  ・実行 agent: 設定済み routing から選ばれる executor と reporter を割り当てます。
  ・統合方式: 設定された統合方式で処理します。exec 開始前に実際の統合先と統合手順を確認します。
  この計画で AI 実行を開始してよろしいですか？

あなた: はい、実行を開始してください。

オーケストレーター: 実行を開始しました。
  [1/4] worktree を準備し、プロダクト側に feature/add-faq-section を作成しました。
  [2/4] executor が承認された完了条件に沿って実行し、適用された検証結果を記録しました。
  [3/4] reporter が実行結果（evidence / result）を作成しました。
  [4/4] 設定された方式で統合し、実行記録に統合結果を残しました。
  個票 PJR-FA01 のステータスが review（人間の講評待ち）になりました。以下の確認をお願いします:
  1. プロダクト側（../landing-page）のコミットログ（git log -1）と変更差分
  2. 実行結果ファイル（docs/ja/projects/prj-0001/execution/runs/register/PJR-FA01/.../result.md）
  3. ローカル開発サーバーでの FAQ 表示とアコーディオン動作
  確認後、問題がなければ完了（close）をご指示ください。

あなた: プロダクトのコミットとローカル表示を確認しました。FAQ が期待通り動作しています。完了してください。

オーケストレーター: 完了条件の達成を確認しました。PJR-FA01 を完了（done）としてクローズし、登録簿へコミットします。よろしいですか？

あなた: はい、クローズしてください。

オーケストレーター: PJR-FA01 を完了としてクローズしました。お疲れ様でした！
```

### 得られる結果と確認先

- 成功時は設定された統合先に変更が統合されます。コミット件名の scope は未指定なら空です。`feat(add-faq-section): ...` を使う場合は登録時に `--commit-scope add-faq-section` を指定します。
- 失敗や待機（`waiting`）で止まったときは、[[specdojo:exec-operation-guide|exec運用ガイド]] の「中断・訂正・再実行」で原因の調べ方と再開の方法を確かめます。登録簿の項目は「register実行の再開」の手順で、止まった段から続けられます。
- `docs/ja/projects/prj-0001/execution/runs/register/PJR-FA01/<run ID>/` に `result.md` が生成され、変更ファイル一覧や検証記録が保存されます。
- 個票 `PJR-FA01` のステータスが `review` から `done` に遷移します。`register close` は、個票の「作業内容」の表に、`_TODO_` が残る行か、`done` でなく理由が「メモ」にない行があると止まり、その行を示します。書いて commit してから流し直します。ほかの章に残る `_TODO_` は警告だけで、close は進みます。このとき個票の frontmatter の `status` は `draft` のままです。

### 折りたたんだコマンドと設定差分

<details>
<summary>AI 実行と確認の手動 CLI コマンド（クリックで展開）</summary>

手動で実行する場合のコマンド:

```bash
# 個票に書いた完了条件を commit する（隔離実行は commit 済みの内容を使う）
git add docs/ja/projects/prj-0001/controls/project-register/pjr-fa01-add-faq-section.md
git commit -m "docs: define done criteria for the FAQ section"

# 1 タスクを worktree で隔離実行
npx specdojo exec run \
  --project prj-0001 \
  --register PJR-FA01 \
  --worktree

# プロダクトリポジトリの統合コミットを確認
git -C ../landing-page log -1 --stat --first-parent

# 個票の完了クローズ
npx specdojo register close \
  --project prj-0001 \
  --id PJR-FA01 \
  --conclusion "FAQ セクションの実装とローカルでの表示・動作確認を完了" \
  --commit
```

</details>

## 5. 発展: epic から schedule へ展開する

個別の todo / issue 管理から進み、LP の仕様書・設計書群（要件定義、画面設計、運用手順など）を体系的に計画し、依存関係に沿って段階的に作成する経路です。起点は epic で、成果物カタログも strategy も、epic の子 todo として登録簿の流れで作ります。epic を経ずに `schedule strategy generate` を流すと、範囲と `approach_rules` が決まらず止まります。

流れは次のとおりです。

1. 5.1 で track と範囲を持つ epic を起票する。
2. 5.2 で子 todo の `catalog-planning` が成果物カタログを作る。
3. 5.3 で子 todo の `strategy-planning` が strategy（`approach_rules` を含む）を作る。
4. 5.4 で `build --only schedule` により track を生成し、Ready タスクを確かめる。
5. 5.5 で `exec run --auto --track` により Ready タスクを実行する。

### 5.1. epic を起票する

#### 前提

- `.specdojo/specdojo.config.json` の `projects.prj-0001` に `catalog_path`（例: `010-deliverables-catalog`）、`schedule_path`、`execution_path`、`roles_path`、`members_path` が設定されていること。
- `pm-roles.yaml` に ROLE code `BA` があり、`pm-members.yaml` の担当者（nickname `owner`）の `roles` に `BA` が割り当てられていること。`init` と `config init` で作った project は、最初からこの状態です。
  - 以前の版で作った project に `pm-roles.yaml` が無いときは、設定に `roles_path` を足して `npx specdojo init --project prj-0001` を流すと、`pm-roles.yaml` だけが足されます。名簿は書き換わらないため、`roles` は利用者の承認を得て書き足し、commit してから進めます。
- epic の範囲（domain）は、カタログの雛形がある domain から選びます。雛形の無い domain では、5.2 の `exec plan` が「No catalog template found for domain」で止まります。この例では `glossary`（用語集）を使います。

#### 具体的対話

```chat
あなた: LP の仕様書や設計ドキュメントを体系的に揃えたいです。何から始めればよいですか？

オーケストレーター: まず track ごとに epic を起票します。epic は全体計画の正本で、範囲（domain）と期間を持ちます。確認事項です:
  ・track 名: 立ち上げの launch でよろしいですか？
  ・範囲（domain）: カタログの雛形がある domain から選びます。まず用語集の glossary の 1 つでよろしいですか？
  ・予定開始日と期限: 未定なら省略できます。
  設定（`catalog_path` など）が足りない場合は、差分を示してから追加します。

あなた: track は launch、domain は glossary で、期限は 2026-12-31 です。設定の準備も進めてください。

オーケストレーター: epic PJR-AB12 を起票しました。続けて、子 todo としてカタログ作成と strategy 作成を起票してよろしいですか？
```

#### 得られる結果と確認先

- 登録簿に epic の項目と個票が追加されます。
- `generated/pjr-epic-items.md` で epic と子項目を、`execution/generated/` の全体計画で epic の範囲を確かめられます。

#### 折りたたんだコマンドと設定差分

<details>
<summary>epic の起票コマンドと project 設定差分（クリックで展開）</summary>

`projects.prj-0001` に追加する設定キーの例です。`base_path` からの相対パスで解決されます。`members_path` と `roles_path` は `init` が書いています。

```json
{
  "catalog_path": "010-deliverables-catalog",
  "schedule_path": "schedule",
  "execution_path": "execution",
  "routines_path": "routines",
  "jobs_path": "jobs"
}
```

```bash
# 雛形のある domain を確かめる（template の domain 項目が domain 名）
npx specdojo kata list --kind template | grep dct-
npx specdojo kata show specdojo:dct-glossary-template | grep '^domain:'

# track と範囲（domain）を持つ epic を起票する
npx specdojo register add --type epic --title "用語集の整備" --topic launch-glossary \
  --track launch --domain glossary --due 2026-12-31 --commit

# 全体計画を更新して確認する
npx specdojo build --only register
npx specdojo build --only dashboard
```

`PJR-AB12` は起票した epic の ID に置き換えます。

</details>

### 5.2. 成果物カタログを作成する

#### 前提

- epic が起票されていること。
- agent で実行する場合は、agent の名簿と `.specdojo/exec-defaults.yaml` があること。無ければ「発展: worktreeで1タスクを隔離実行する」の前提にある `init --exec` で作り、commit します。

#### 具体的対話

```chat
あなた: epic の範囲のカタログを作ってください。

オーケストレーター: epic PJR-AB12 の子 todo として、`catalog-planning`（対象 domain glossary）を起票し、`exec run --register` で実行します。実行の中で入力文書から成果物の判定計画を作り、`catalog scaffold --plan` でカタログ（dct-glossary.yaml）を生成し、`dct-index.yaml` に登録して `catalog validate` を通します。起票してよろしいですか？

あなた: はい、進めてください。

オーケストレーター: 子 todo PJR-AB13 を実行しました。dct-glossary.yaml と判定計画を確認してください。問題なければ close します。
```

#### 得られる結果と確認先

- `docs/ja/projects/prj-0001/010-deliverables-catalog/dct-glossary.yaml` が作成されます。
- 子 todo は review になり、確認後に `register close` します。カタログ計画の todo がすべて `done` になると、その track が `catalog_status: primary` になります。

#### 折りたたんだコマンドと設定差分

<details>
<summary>カタログ作成の子 todo のコマンド（クリックで展開）</summary>

```bash
# epic の子 todo としてカタログ計画を起票する
npx specdojo register add --type todo --title "用語集のカタログを作成する" \
  --topic glossary-catalog --from PJR-AB12 \
  --approach catalog-planning --target domain:glossary --commit

# agent で実行する（個票の完了条件が基準になる。個票に書き足したら、先に commit する）
npx specdojo exec run --register PJR-AB13

# 確認後に close する
npx specdojo register close --id PJR-AB13 --conclusion "カタログを作成し検証済み" --commit
```

</details>

### 5.3. strategy を作成する

#### 前提

- カタログ計画の子 todo が `done` であること。
- 担当ロール `BA` が名簿で人に割り当てられていること。

#### 具体的対話

```chat
あなた: カタログの成果物を作るための strategy を作りたいです。

オーケストレーター: 子 todo として `strategy-planning`（対象 track launch）を起票します。実行の中で `sch-strategy-launch.yaml` に `scope.catalogs`・`include_kinds`・`approach_rules` を宣言し、主担当を決めてから `schedule strategy generate` を流します。確認事項です:
  ・作成担当（default-owner）: ROLE code BA を指定しますか？
  ・ゲート・マイルストーン担当: 同じく BA に設定しますか？

あなた: 担当ロールはすべて BA でお願いします。

オーケストレーター: 主担当は個票の入力に「--default-owner BA を渡す」と書いて起票します。書かないと、agent の流す `schedule strategy generate` が主担当のロールを決められず止まります。
  子 todo PJR-AB14 を実行しました。sch-strategy-launch.yaml の内容（task ID・成果物パス・依存・owner）を確認してください。
```

#### 得られる結果と確認先

- `docs/ja/projects/prj-0001/schedule/sch-strategy-launch.yaml` が生成されます。
- 先に `scope`・`approach_rules` を書いた `sch-strategy-launch.yaml` があるため、`--force` を付けない `schedule strategy generate` は「already exists; use --force to overwrite」で書きません。`--dry-run` で差分を確かめてから `--force` で書きます。
- 手順の途中で `schedule strategy generate` が `approach_rules` の不足で止まったときは、不足する成果物の `local_id` を `approach_rules` に宣言します。「主担当ロールを決定できない成果物がある」で止まったときは、担当を `owner_rules` か `--owner <local_id>=<ROLE>`・`--default-owner <ROLE>` で補います。

#### 折りたたんだコマンドと設定差分

<details>
<summary>strategy 作成の子 todo のコマンド（クリックで展開）</summary>

```bash
# epic の子 todo として strategy 計画を起票する
npx specdojo register add --type todo --title "launch の strategy を作成する" \
  --topic launch-strategy --from PJR-AB12 --depends-on PJR-AB13 \
  --approach strategy-planning --target track:launch \
  --input "主担当は ROLE code BA。schedule strategy generate に --default-owner BA --gate-owner BA --milestone-owner BA を渡す" \
  --commit

# agent で実行する（個票に書き足したら、先に commit する）
npx specdojo exec run --register PJR-AB14

# 確認後に close する
npx specdojo register close --id PJR-AB14 --conclusion "strategy を作成し検証済み" --commit
```

次の生成は、子 todo の中で agent が流します。agent で実行した後に続けて流すと、`--force` が agent の作った strategy を上書きすることがあります。自分で流すのは、agent に任せずに `scope` と `approach_rules` を書いた場合だけです。

```bash
# --dry-run で差分を確かめてから --force で書く
npx specdojo schedule strategy generate --project prj-0001 --track launch \
  --default-owner BA --gate-owner BA --milestone-owner BA --dry-run
npx specdojo schedule strategy generate --project prj-0001 --track launch \
  --default-owner BA --gate-owner BA --milestone-owner BA --force
```

</details>

### 5.4. Schedule を生成する

#### 前提

- カタログと strategy（`approach_rules` を含む）が存在すること。

#### 具体的対話

```chat
あなた: スケジュールを生成して、今すぐ着手できるタスクを確認したいです。

オーケストレーター: track launch の strategy を確認しました。`build --only schedule` と `exec refresh` を実行してよろしいですか？

あなた: はい、実行してください。

オーケストレーター: スケジュール（sch-track-launch.yaml）を生成し、exec refresh を実行しました。
  生成結果から Ready の task ID、成果物パス、owner、execution mode を読み上げます。例示 ID や固定パスを前提にせず、実際の生成内容を確認してください。
```

#### 得られる結果と確認先

- `docs/ja/projects/prj-0001/schedule/sch-track-launch.yaml`
- `docs/ja/projects/prj-0001/execution/generated/ready.json`（着手可能タスク一覧）

#### 折りたたんだコマンドと設定差分

<details>
<summary>スケジュールビルドの CLI コマンド（クリックで展開）</summary>

```bash
# track の生成
npx specdojo build --only schedule --project prj-0001 --track launch --force

# Ready タスクと CPM の更新
npx specdojo exec refresh --project prj-0001
```

</details>

### 5.5. Ready タスクを実行する

#### 前提

- `exec refresh` 後に実際の Ready タスクがあること。task ID と成果物の配置先は生成結果で確認します。
- agent の名簿（`.specdojo/agent-members.yaml`）に executor と reporter の agent が居ること。居ないと `exec run --auto` は「No agents found」で実行に進みません。名簿は `init` が作ります。自動で選ばれるのは、`.specdojo/exec-defaults.yaml` の `auto_select_providers` に並ぶ provider の agent だけです。以前の版で始めて名簿が無ければ「発展: worktreeで1タスクを隔離実行する」の前提にある `init --exec` で作り、commit します。
- `init` を後から流し直すと、既にあるファイル（`.specdojo/specdojo.config.json` など）は「変更していません（すでにあります）」と示して書き換えません。`.gitignore`・`.gitattributes` と `package.json` には、足りない行と起動スクリプトだけを足します。`--exec` を付けると、agent の名簿と `exec-defaults.yaml` にも、選んだ provider の足りない分だけを足します。雛形は設定にすでにある project と配置で作り、設定に無い project を `--project` に渡すと何も書かずに止まります。先に `npx specdojo init --yes --exec --provider claude --dry-run` で書かれるファイルを確かめます。オプションは `npx specdojo init --help` で確かめます。

#### 具体的対話

```chat
あなた: Ready のタスクを進めたいです。まず何が実行されるか確認させてください。

オーケストレーター: `exec run --auto --track launch --dry-run` で、選ばれるタスクの task ID・成果物パス・owner・execution mode を示します。内容を確認してください。
  ・このまま実行してよろしいですか？

あなた: はい、実行してください。

オーケストレーター: 実行しました。成果物ファイルと `result.md` の場所を示します。後続のタスクは `exec refresh` で Ready に繰り上がります。1 件だけ実行する場合は `--task <task-id>` を使います。
```

#### 得られる結果と確認先

- 成果物ファイルおよび `<execution_path>/runs/schedule/<task-id>/<run-id>/` の `result.md` が記録されます。
- 後続のタスクが Ready に繰り上がります。

#### 折りたたんだコマンドと設定差分

`<task-id>` は Ready 一覧に表示された実際の task ID に、山括弧ごと置き換えて実行します。人が担当するタスクは、`exec claim` で着手し、成果物を編集してから `exec complete` で完了を記録します。`--by` には `pm-members.yaml` の nickname（この例では `owner`）を指定します。担当ロール `BA` は strategy の担当引数に使う ROLE code です。

<details>
<summary>タスク実行の CLI コマンド（クリックで展開）</summary>

```bash
# 実行されるタスクを確認
npx specdojo exec run --project prj-0001 --auto --track launch --dry-run

# Ready 順に自動実行
npx specdojo exec run --project prj-0001 --auto --track launch

# 1 件だけ実行する場合
npx specdojo exec run --project prj-0001 --task <task-id>

# 人が担当するタスクの着手と完了
npx specdojo exec claim --project prj-0001 --task <task-id> --by owner
npx specdojo exec complete --project prj-0001 --task <task-id> --by owner
```

</details>

## 6. 発展: routineで定期実行する

日次の未処理 todo スイープや定期確認作業など、決まった間隔で繰り返し実行したいジョブを `routine` として定義・自動化します。

### 前提

- `.specdojo/specdojo.config.json` に `routines_path`（例: `routines`）および `jobs_path` が設定されていること。
- `jobs_path` に定義済み Job があり、routine から渡す入力、実行コマンド、権限、副作用を検証済みであること。無ければ routine の前に Job の設計・承認・作成が必要です。最小の Job の例は、この章の「折りたたんだコマンドと設定差分」にあります。Job の書き方は [[specdojo:job-sequence-guide|順次実行 Job の例]]、routine の運用は [[specdojo:routine-operation-guide|routine運用ガイド]] を参照してください。

### 具体的対話

オーケストレーターに定期実行ルーチンの登録を相談します。オーケストレーターは実行頻度や対象条件を確認し、定義を作成して検証します。

```chat
あなた: オープンな高優先度 todo を毎日確認して処理する仕組み（routine）を作りたいです。

オーケストレーター: 定期実行ルーチン（routine）を設定します。以下の設定内容を確認させてください:
  ・ルーチン ID: rtn-daily-register-sweep（既存定義と重複しないことを確認）
  ・実行頻度（interval）: 毎日 1 回の 1d でよろしいですか？
  ・対象条件: 状態が open かつ優先度が high の todo を対象にしますか？
  ・処理件数上限（limit）: 安全のため 1 回あたり最大 3 件までに制限しますか？
  ・呼び出し Job: `jobs_path` に実在し入力仕様を確認した Job を選びます。Job がなければ、定義・権限・副作用を相談して別途準備し、存在を仮定しません。
  実行頻度や抽出条件を Job が受け取れるか、入力 schema と副作用を確認します。routine 定義の保存先は `routines_path` の解決先です。この内容で作成してよろしいですか？

あなた: はい、その設定で作成してください。

オーケストレーター: 定義ファイルを作成しました。定義の構文検証と dry-run（試行実行）を行ってよろしいですか？

あなた: はい、検証と dry-run をお願いします。

オーケストレーター: routine validate に合格し、dry-run で実行する予定のコマンドを確認しました。
  継続運用では、cron や CI（GitHub Actions の scheduled workflow 等）から定期的に実行コマンドを呼び出します。設定例を確認しますか？

あなた: cron の設定例を教えてください。

オーケストレーター: cron の設定例を提示します。毎日の朝 9 時に due なルーチンを実行する例です:
  0 9 * * * cd /path/to/landing-page-specdojo && npx specdojo routine run --project prj-0001 --due
```

### 得られる結果と確認先

- `docs/ja/projects/prj-0001/routines/rtn-daily-register-sweep.yaml`（`routines_path` が既定値の場合） が作成されます。
- `npx specdojo routine list` でルーチンの一覧、有効/無効状態、前回実行日時が確認できます。
- cron や CI による無人定期運用が可能になります。

### 折りたたんだコマンドと設定差分

<details>
<summary>ルーチン定義ファイルと CLI コマンド（クリックで展開）</summary>

次は schema に沿った例です。先に、routine から呼ぶ Job を用意します。`job-register-sweep` が `jobs_path` にない場合は、次の最小の Job を置きます。この Job は、条件に合う todo を `exec run` で実際に実行し、成果物を変更します。保存する前に、対象の条件と件数の上限を確かめて承認してください。別の Job を使う場合は、routine の `job` と `inputs` をその Job の ID と入力に置き換えます。

`jobs/job-register-sweep.yaml` の内容:

```yaml
id: job-register-sweep
name: 登録簿項目のスイープ実行
inputs:
  types:
    type: list
    enum: [todo]
  priorities:
    type: list
    enum: [high, medium, low]
  statuses:
    type: list
    enum: [open]
  limit:
    type: integer
    minimum: 1
task:
  mode: command
  command: |
    {{specdojo}} exec run --project "{{project_id}}" --register-filter \
      --register-types "{{inputs.types}}" \
      --register-priorities "{{inputs.priorities}}" \
      --register-statuses "{{inputs.statuses}}" \
      --register-limit "{{inputs.limit}}" \
      --on-failure continue --if-busy skip
run:
  idempotency_key: "{{job_id}}:{{scheduled_at}}"
```

Job の定義を検証します。

```bash
npx specdojo job validate --project prj-0001
```

`routines/rtn-daily-register-sweep.yaml` の内容:

```yaml
id: rtn-daily-register-sweep
name: 登録簿 open todo の日次スイープ
enabled: true
interval: 1d
action:
  kind: job
  job: job-register-sweep
  inputs:
    types: todo
    priorities: high
    statuses: open
    limit: "3"
```

対応する CLI コマンド:

```bash
# ルーチン定義の構文検証
npx specdojo routine validate --project prj-0001

# ルーチン一覧の確認
npx specdojo routine list --project prj-0001

# 予定のコマンドを確認（対象の todo は抽出しない）
npx specdojo routine run --project prj-0001 --id rtn-daily-register-sweep --dry-run

# 抽出される todo を確認
npx specdojo exec run --project prj-0001 --register-filter \
  --register-types todo --register-priorities high --register-statuses open \
  --register-limit 3 --dry-run

# 期限が到来した（due）ルーチンを一括実行
npx specdojo routine run --project prj-0001 --due
```

</details>
