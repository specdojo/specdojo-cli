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

### OS ごとの準備

SpecDojo の最低要件は Node.js 22.17 以上です。npm を含めて <https://nodejs.org/en/download> から導入し、`node --version` と `npm --version` で確かめます。Linux・WSL では、同ページの nvm などの手順で要件を満たす版を選びます。

| 環境                | 入れておくもの                                                                                                                                                          | 入れ方の例                                                                                                                                                                                                                                                                                                               | 確かめ方（SpecDojo 導入後）                                                                                                                                     |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| macOS               | Node.js と npm、Git、agent CLI。セッションを保つ場合は tmux                                                                                                             | Node.js は上の公式ページから。Homebrew（<https://brew.sh/>）を入れた端末で `brew install git`。tmux を使う場合は `brew install tmux`。Git の設定と agent CLI は下記                                                                                                                                                      | `npx specdojo doctor`。tmux を使う場合は `npx specdojo doctor --tmux`                                                                                           |
| Windows ＋ Git Bash | Windows 版の Node.js と npm、Git for Windows（Git Bash を含む）、agent CLI                                                                                              | Node.js は上の公式ページ、Git は <https://gitforwindows.org/> から導入し、Git Bash を開く。Git の設定と agent CLI は下記。長いパスと改行は「Windows と Git Bash で使う」を参照                                                                                                                                           | Git Bash で `npx specdojo doctor`。tmux は使わない                                                                                                              |
| Linux・WSL          | Linux 側の Node.js と npm、Git、agent CLI。セッションを保つ場合は tmux                                                                                                  | Ubuntu・Debian の例は `sudo apt install git`、tmux を使う場合は `sudo apt install tmux`。ほかのディストリビューションは対応するパッケージ管理を使う。Git の設定と agent CLI も Linux 側で行う                                                                                                                            | Linux・WSL の端末で `npx specdojo doctor`。tmux を使う場合は `npx specdojo doctor --tmux`                                                                       |
| Dev Container       | 初期導入・doctor 用のホストの Node.js と npm・Git・agent CLI、Docker。コンテナ内の Node.js と npm・Git・agent CLI。ホストで tmux を使う場合は tmux と Dev Container CLI | macOS・Windows は Docker Desktop（WSL では WSL 連携を有効化）、Linux は Docker Engine を導入する（<https://docs.docker.com/get-docker/>）。Dev Container CLI は `npm install -g @devcontainers/cli`。VS Code で開くだけなら CLI は省略できる。`init` が生成するコンテナには Node.js・Git と選んだ provider の CLI が入る | ホストで `npx specdojo doctor --devcontainer`、ホストの tmux も使うなら `npx specdojo doctor --devcontainer --tmux`。コンテナに入った後は `npx specdojo doctor` |

Dev Container のホスト用 tmux は macOS・Linux・WSL で使います。導入例は各 OS の行を参照してください。CLI の詳細は <https://github.com/devcontainers/cli>、コンテナの構成と入り方は [[specdojo:remote-host-development-guide|常時稼働ホストでの開発ガイド]] を参照してください。コンテナ内でも、次の Git 設定と agent のログインを確かめます。

### Git の名前とメール

commit を作る利用者が、作業する環境の端末で設定します。例の名前とメールは自分の値に置き換えてください。

```bash
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
```

### agent CLI の導入とログイン

オーケストレーターと executor に選ぶ provider の CLI を、実行する環境に少なくとも 1 つ導入します。別の provider を割り当てる場合は、その CLI も必要です。次は doctor の案内に合わせた npm での導入例です（公式手順を 2026-12-04 に確認）。

| CLI         | 導入例                                     | ログイン                                                                                           | 公式手順                                                                                                       |
| ----------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Claude Code | `npm install -g @anthropic-ai/claude-code` | `claude` を起動し、初回の案内に従ってブラウザーでログインする。再ログインはセッション内の `/login` | <https://code.claude.com/docs/en/setup#install-with-npm>、<https://code.claude.com/docs/en/quickstart>         |
| Codex       | `npm install -g @openai/codex`             | `codex` を起動して「Sign in with ChatGPT」を選び、案内に従ってログインする                         | <https://github.com/openai/codex#installing-and-running-codex-cli>、<https://developers.openai.com/codex/cli/> |
| OpenCode    | `npm install -g opencode-ai`               | `opencode` を起動し、`/connect` で provider を選んで、その認証手順（API キーの入力など）に従う     | <https://opencode.ai/docs/>                                                                                    |

`doctor` は Node.js の版、Git の名前とメール、agent CLI の `--version` などを確かめます。agent のログイン状態や API の利用可否までは確かめないため、利用者が選んだ CLI を起動して認証を済ませてください。

## 1. 導入とオーケストレーターの起動

SpecDojo は、成果物の更新、登録簿の状態遷移、実行記録をプロダクトの Git 履歴に混ぜないため、**別リポジトリ構成（Detached Unit）** を基本とします。

```text
landing-page-workspace/
├── landing-page/                    # 既存のプロダクトリポジトリ（Web サイト本体）
├── landing-page-specdojo/           # SpecDojo プロジェクトリポジトリ
└── landing-page-specdojo-worktrees/ # タスクごとの作業ツリー置き場
```

### 1.1. ワークスペースの準備と導入

Windows では clone 先と exec の worktree の配置を浅くし（例: `C:\ws\app`）、長いユーザー名・app 名も含めた絶対パスを確かめてください。実行記録の相対パスは160文字以内を目安に検査しますが、過去の長い記録は残ります。計算と除外条件は [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]] を参照してください。

Git for Windows の長いパスの扱いは、利用者の権限で `git config --global core.longpaths true` を設定できます（[Git for Windows FAQ](https://github.com/git-for-windows/git-for-windows.github.io/blob/main/content/faq.md)）。既存リポジトリを clone する前に設定してください。古い実行記録の名前は変更しないため、それらを含む prj-0001 の exec worktree を Windows で作る場合にも、この設定が必要です。

OS 側の設定は管理者の権限が必要です。レジストリ `HKEY_LOCAL_MACHINE\SYSTEM\CurrentControlSet\Control\FileSystem` の `LongPathsEnabled`（DWORD）を `1` にするか、グループポリシーの「コンピューターの構成 → 管理用テンプレート → システム → ファイルシステム → Win32 の長いパスを有効にする」を有効にします。再起動が必要な場合があります。アプリ側も長いパスへの対応が必要なので、Git で取得できてもエディターや他の道具が開けない場合があります（[Microsoft のパス長の説明](https://learn.microsoft.com/en-us/windows/win32/fileio/maximum-file-path-limitation)）。管理者の権限がない場合は、浅い配置と ID の短縮を使ってください。

#### 前提

- ワークスペースディレクトリに既存のプロダクトリポジトリ `landing-page/` があること。
- 冒頭の「前提」に従い、使う OS の準備・Git の設定・agent CLI のログインを済ませていること。SpecDojo 導入後に同節の doctor コマンドで確かめます。

#### 導入と起動コマンド（本文）

プロダクトリポジトリと並べてプロジェクトリポジトリを作成し、SpecDojo を導入して `init` の質問に答えます。

```bash
mkdir -p landing-page-workspace
cd landing-page-workspace
# 既存プロダクト landing-page と並べてプロジェクトリポジトリを作成
mkdir landing-page-specdojo
git -C landing-page-specdojo init -b develop
cd landing-page-specdojo
npm init -y
npm install --save-dev specdojo
npx specdojo init
# 初期設定を Git に記録してから、exec 用設定を追加・commitする
git add . && git commit -m "chore: initialize SpecDojo project"
```

対話式 `init` で聞くのは言語・provider・ニックネームの 3 問だけです（`[]` 内は既定値）。言語の既定は端末の言語（`LC_ALL`・`LC_MESSAGES`・`LANG`）で決まり、日本語でなければ `en` です。答えた言語は、以後の質問と画面、型（kata）、CLI が書く文に使います。

```text
言語 / Language (ja / en) [ja]: ja
オーケストレーターの provider (...) [codex]: claude
あなたのニックネーム [owner]: owner
```

この時点では project・登録簿・名簿を作りません。共有の設定の `projects` は空で、ニックネームは Git 管理外の `.specdojo/specdojo.local.config.json` の `user.nickname` に保存します。選んだ provider のオーケストレーター本文・skill と起動スクリプトを配置します。

オーケストレーターを起動すると、`orchestrator brief` の段階 0 から project の ID と名前を聞き、`npx specdojo config init --project prj-0001 --name "LP サイト改善プロジェクト"` で設定・登録簿・人の名簿を作ります。人の名簿には保存済みのニックネームを使います。agent への委譲や開発環境は、その後の会話で必要に応じて設定します。

AI に作業を任せる前には、例えば次のようにオーケストレーターが提案します。

```chat
オーケストレーター: agent の名簿と `exec-defaults.yaml` を追加するため、`npx specdojo init --exec --provider claude --project prj-0001` を実行しましょう。`exec run` が `agent nickname not found in agent-members.yaml` で止まる場合にも、この設定を確認します。
```

一般形は `npx specdojo init --exec --provider <name> --project <project-id>` です。project がまだ無ければ、保存済みのニックネームで project・登録簿・人の名簿も作ります。すでにある project では、設定を変えずに、設定にある置き場へ足りないファイルだけを作ります。`config scaffold --provider` は provider の設定ファイルを置きますが、agent の名簿は作りません。

一括で設定する場合は、従来どおり `npx specdojo init --yes --project prj-0001 --name "LP サイト改善プロジェクト" --provider claude --exec` を使えます。`--project` または `--yes` は質問せず project を作り、`--catalog`・`--devcontainer`・`--lefthook`・`--kata-locale`・`--slidev` などの指定も使えます。

Git hook を作ると、commit の前に文書の整形・検査と実行記録の認証情報の検査を、push の前に実行記録の配置の検査を流します。main への push を拒む検査は `--protect-main` を付けたときだけ足します。GitHub Actions の workflow は質問せず、`--github-actions` を付けたときだけ作ります。後から足す場合は `npx specdojo config scaffold --lefthook` と `npx specdojo config scaffold --github-actions` を使います。詳細は [[specdojo:command-reference-setup|CLIコマンドリファレンス（導入と設定）]] の `config scaffold` を参照してください。

初期化が完了すると、選んだ provider のオーケストレーター起動スクリプトが案内されます。次のコマンドでオーケストレーターを起動します。

```bash
npm run orch:opus
```

provider に応じて `npm run orch:sonnet`、`npm run orch:sol`、`npm run orch:opencode` などが利用できます。`package.json` が無いリポジトリには起動スクリプトを足せないため、`init` は代わりに `npx specdojo orchestrator launch --provider claude -- …` の形の起動コマンドを案内します。詳細は [[specdojo:orchestrator-operation-guide|オーケストレーター運用ガイド]] を参照してください。

#### 具体的対話

起動後、ターミナルでオーケストレーターとのセッションが始まります。

```chat
あなた: SpecDojo の導入ができました。このプロジェクトを進めたいです。

オーケストレーター: このリポジトリには、まだプロジェクトの初期設定がありません。プロジェクト ID は `prj-` に 4 桁以上の数字を続けた形で、お勧めは `prj-0001` です。名前は日本語の分かりやすい名前で大丈夫です。ID は記録に入るため後から変えず、名前は後から設定で変更できます。ID は `prj-0001` でよいですか？

あなた: はい。

オーケストレーター: プロジェクトの名前を教えてください。

あなた: LP サイト改善プロジェクトです。

オーケストレーター: 保存済みのニックネーム owner で人の名簿と登録簿を作ります。その後、プロダクトリポジトリとブランチの設定を進めます。
```

プロジェクト名は `.specdojo/specdojo.config.json` の project の `name` を書き換えて変更できます。名前を変更するコマンドと、ID を変更する手段はありません。

#### 得られる結果と確認先

- `docs/ja/projects/prj-0001/controls/project-register/` に登録簿の基本構造が作成されます。
- `package.json` に `orch:<provider>` スクリプトが追加されます。
- オーケストレーターが対話可能になります。

SpecDojo の版を上げるときは、まず `npx @specdojo/update --dry-run` で計画を確かめ、`npx @specdojo/update` で流します。道具は移行のお知らせを読み、古い版で行う段、設定の書き換え、導入、新しい版で行う段、配った写しの確かめを順に進めます。人が行う作業では止まって案内します。0.18.x 以前から上げる最初の 1 回はこの呼び方を使ってください。0.19.0 以降の `npx specdojo update` は同じ道具の最新版へ引数を渡します。

版を上げずに配ったファイルだけを確かめるときは `npx specdojo update --files-only` を使います。配ったまま手を加えていない写しは `--apply-unmodified` で聞かずに更新できます。更新後は案内に従って動いているオーケストレーターなどを再起動し、`npx specdojo doctor` で残る移行を確かめてください。お知らせは `npx specdojo notice apply --project <project-id> --dry-run` で起票内容を確認してから、`--dry-run` を外して todo にできます。詳細は [[specdojo:command-reference-setup|CLIコマンドリファレンス（導入と設定）]] の `update` を参照してください。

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
│   ├── specdojo.config.json
│   ├── agent-members.yaml
│   └── exec-defaults.yaml
├── docs/ja/projects/prj-0001/
│   ├── 030-project-management/
│   │   └── pm-members.yaml
│   └── controls/
│       └── project-register/
│           ├── generated/
│           └── events/
└── package.json
```

</details>

### 1.2. 使う環境のパターン

Dev Container と tmux は起動後の会話で設定します。一括設定では `init --yes` に以下のオプションを付けます。組み合わせは次の 7 つです。必要な道具の導入と doctor による確認は、冒頭の「前提」を参照してください。

| パターン              | `init` の答え・オプション                            | 作られるもの・入り方                                                                                                                                           |
| --------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dev Container         | `--devcontainer --devcontainer-preset minimal`       | `.devcontainer/`。VS Code の「Dev Containers: Reopen in Container」で開く                                                                                      |
| Dev Container ＋ tmux | `--devcontainer`（recommended と full は tmux 込み） | `.devcontainer/` と `.specdojo/host/devcontainer-tmux.sh`。常時稼働ホストでの使い方は [[specdojo:remote-host-development-guide\|常時稼働ホストでの開発ガイド]] |
| macOS                 | 既定（Dev Container・tmux とも使わない）             | 手元の端末でそのまま使う                                                                                                                                       |
| macOS ＋ tmux         | `--tmux`                                             | `.specdojo/host/local-tmux.sh`。`bash .specdojo/host/local-tmux.sh` でセッションに入る                                                                         |
| WSL                   | 既定                                                 | WSL の端末でそのまま使う                                                                                                                                       |
| WSL ＋ tmux           | `--tmux`                                             | `.specdojo/host/local-tmux.sh`。`bash .specdojo/host/local-tmux.sh` でセッションに入る                                                                         |
| Windows ＋ Git Bash   | `--no-tmux`                                          | Git Bash の端末でそのまま使う。手順と注意は「Windows と Git Bash で使う」                                                                                      |

どのパターンでも、最初の 10 分の目標は「最初の todo を起票し、agent に 1 件流す」ことです。

```bash
npx specdojo init --tmux            # 起動後の会話でも設定できる
bash .specdojo/host/local-tmux.sh   # tmux のパターンだけ。抜けるときは Ctrl-b d
npm run orch:opus                   # オーケストレーターに「最初の todo を起票して流して」と頼む
```

- tmux のパターンでは、端末を閉じたり接続が切れたりしても、セッションの中で流したオーケストレーターや `exec run` が続きます。入り直すときは同じスクリプトを流します。
- WSL では、作業ツリーを Windows 側（`/mnt/c` の下）ではなく Linux 側のホーム（例: `~/src`）に置きます。`/mnt/c` の下は遅く、ファイルの権限で詰まりやすいためです。`doctor` はこれを警告します。

### 1.3. Windows と Git Bash で使う

WSL を入れずに、Git for Windows に付く Git Bash で使えます。導入する道具と確かめ方は、冒頭の「前提」の Windows の行を参照してください。

```bash
git config --global core.longpaths true   # clone の前に 1 回だけ
git config --global core.autocrlf false   # 改行は .gitattributes に任せる
npx specdojo init --yes --no-tmux         # tmux は Git Bash に無いため使わない
```

- `init`（と `config init`）は、作業ツリーの改行を LF にそろえる `.gitattributes` を置きます（`*.cmd`・`*.bat`・`*.ps1` だけ CRLF）。すでに `.gitattributes` があれば、`*` の行を前からある行より前に足すため、`*.sln text eol=crlf` のような個別の指定はそのまま効きます。すでに CRLF で checkout したファイルがある場合は、表示に従って `git add --renormalize .` を 1 回流して commit します。
- 長いパスに備えて、clone 先と worktree の置き場は浅くします（「ワークスペースの準備と導入」を参照）。
- SpecDojo が `npm`・`specdojo`・`markdownlint` などの `.cmd` を起動するときは、Windows では `cmd.exe` を介します。改行を含む引数は `cmd.exe` で渡せないため、複数行の本文は `register add --section-file` などでファイルから渡します。
- agent の `command_template` は、PowerShell や `cmd.exe` から `specdojo` を起動しても Git for Windows の `bash.exe` で動きます。一重引用符・コマンドの前の環境変数・`"$(cat)"` は Linux・macOS と同じ書き方で使えます。`bash.exe` は `git` の場所と既定の導入先から探し、見つからなければ `doctor` と `exec run` が導入を案内して止まります。別の場所に入れた場合は、環境変数 `SPECDOJO_GIT_BASH` に `bash.exe` の絶対パスを設定します。詳細は [[specdojo:exec-config-guide|exec設定ガイド]] の「Windows での起動」を参照してください。
- job と routine の段は、agent のコマンドと違い、Windows では `cmd.exe` で動きます。段の書き方の注意は [[specdojo:job-sequence-guide|ジョブシーケンスガイド]] を参照してください。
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

`install: true` は追跡済み `package-lock.json` ごとに `npm ci` を行います。変更後の `.specdojo/specdojo.config.json` は、exec 実行前にプロジェクトの `develop` に commit してください。

対応する手動確認・ワークスペース生成コマンド:

```bash
# プロジェクト設定と repos の確認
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
  ・再現条件のメモを個票の「問題」セクションに記載します
  起票を実行してよろしいですか？

あなた: はい、起票してください。

オーケストレーター: 個票 PJR-NV02（例）を作成しました。
  課題ログ（docs/ja/projects/prj-0001/controls/generated/pm-issue-log.md）にも登録されました。
  調査結果や修正方針が定まったら、個票の「原因」「影響」「対応結果」に記録します。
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

- 3.1 で起票した FAQ 追加の todo（`PJR-FA01`）の個票に完了条件が書かれていること。
- `.specdojo/exec-defaults.yaml` にagent ルーティングが設定され、必要な agent CLI / provider が利用可能であること。初期化で作られた設定を実行前に確認します。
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
- `docs/ja/projects/prj-0001/execution/runs/register/PJR-FA01/<run ID>/` に `result.md` が生成され、変更ファイル一覧や検証記録が保存されます。
- 個票 `PJR-FA01` のステータスが `review` から `done` に遷移します。`register close` は、個票に `_TODO_` が残っていると止まり、残る章を示します。作業内容の表などに agent が埋めなかった所があれば、書いて commit してから流し直します。

### 折りたたんだコマンドと設定差分

<details>
<summary>AI 実行と確認の手動 CLI コマンド（クリックで展開）</summary>

手動で実行する場合のコマンド:

```bash
# 1 タスクを worktree で隔離実行
npx specdojo exec run \
  --project prj-0001 \
  --register PJR-FA01 \
  --worktree

# プロダクトリポジトリの統合コミットを確認
git -C ../landing-page log -1 --stat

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
4. 5.4 で `schedule build` により track を生成し、Ready タスクを確かめる。
5. 5.5 で `exec run --auto --track` により Ready タスクを実行する。

### 5.1. epic を起票する

#### 前提

- `.specdojo/specdojo.config.json` の `projects.prj-0001` に `catalog_path`（例: `010-deliverables-catalog`）、`schedule_path`、`execution_path`、`roles_path`、`members_path` が設定されていること。
- `pm-roles.yaml` に ROLE code `BA` があり、`pm-members.yaml` の担当者（nickname `owner`）の `roles` に `BA` が割り当てられていること。利用者の承認を得て割り当て、設定の変更を commit してから進めます。
  - `pm-members.yaml` は `init` が作ります（`roles` は空）。`pm-roles.yaml` は `deliverable scaffold` で雛形から作ります。どちらも `title`・`rulebook` が必須で、雛形から作れば入ります。
- epic の範囲（domain）は、カタログの雛形がある domain から選びます。雛形の無い domain では、5.2 の `exec plan` が「No catalog template found for domain」で止まります。この例では `glossary`（用語集）を使います。

#### 具体的対話

```chat
あなた: LP の仕様書や設計ドキュメントを体系的に揃えたいです。何から始めればよいですか？

オーケストレーター: まず track ごとに epic を起票します。epic は全体計画の正本で、範囲（domain）と期間を持ちます。確認事項です:
  ・track 名: 立ち上げの launch でよろしいですか？
  ・範囲（domain）: カタログの雛形がある domain から選びます。まず用語集の glossary の 1 つでよろしいですか？
  ・予定開始日と期限: 未定なら省略できます。
  設定（`catalog_path` など）と pm-roles.yaml が未作成の場合は、差分を示してから追加します。

あなた: track は launch、domain は glossary で、期限は 2026-12-31 です。設定と名簿の準備も進めてください。

オーケストレーター: epic PJR-AB12 を起票しました。続けて、子 todo としてカタログ作成と strategy 作成を起票してよろしいですか？
```

#### 得られる結果と確認先

- 登録簿に epic の項目と個票が追加されます。
- `generated/pjr-epic-items.md` で epic と子項目を、`execution/generated/` の全体計画で epic の範囲を確かめられます。

#### 折りたたんだコマンドと設定差分

<details>
<summary>epic の起票コマンドと project 設定差分（クリックで展開）</summary>

`projects.prj-0001` に追加する設定キーの例です。`base_path` からの相対パスで解決されます。

```json
{
  "catalog_path": "010-deliverables-catalog",
  "schedule_path": "schedule",
  "execution_path": "execution",
  "members_path": "030-project-management/pm-members.yaml",
  "roles_path": "030-project-management/pm-roles.yaml",
  "routines_path": "routines",
  "jobs_path": "jobs"
}
```

```bash
# 雛形のある domain を確かめる（template の domain 項目が domain 名）
npx specdojo kata list --kind template | grep dct-
npx specdojo kata show specdojo:dct-glossary-template | grep '^domain:'

# pm-roles.yaml を雛形から作る（pm-members.yaml は init が作成済み）
npx specdojo deliverable scaffold --project prj-0001 --target prj-0001:pm-roles \
  --target-path docs/ja/projects/prj-0001/030-project-management/pm-roles.yaml \
  --target-rulebook specdojo:pm-roles-rulebook
# 採用しないロールを pm-roles.yaml から削り、pm-members.yaml の owner の roles に BA を足す

# track と範囲（domain）を持つ epic を起票する
npx specdojo register add --type epic --title "用語集の整備" --topic launch-glossary \
  --track launch --domain glossary --due 2026-12-31

# 全体計画を更新して確認する
npx specdojo build --only register
npx specdojo build --only dashboard
```

`PJR-AB12` は起票した epic の ID に置き換えます。

</details>

### 5.2. 成果物カタログを作成する

#### 前提

- epic が起票されていること。
- agent で実行する場合は `.specdojo/exec-defaults.yaml` などの実行設定が整っていること。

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
  --approach catalog-planning --target domain:glossary

# agent で実行する（個票の完了条件が基準になる）
npx specdojo exec run --register PJR-AB13

# 確認後に close する
npx specdojo register close --id PJR-AB13 --conclusion "カタログを作成し検証済み"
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
  --input "主担当は ROLE code BA。schedule strategy generate に --default-owner BA --gate-owner BA --milestone-owner BA を渡す"

# agent で実行する
npx specdojo exec run --register PJR-AB14

# 子 todo の中で流す strategy の生成
# scope と approach_rules を先に書いた strategy があるため、--dry-run で差分を確かめてから --force で書く
npx specdojo schedule strategy generate --project prj-0001 --track launch \
  --default-owner BA --gate-owner BA --milestone-owner BA --dry-run
npx specdojo schedule strategy generate --project prj-0001 --track launch \
  --default-owner BA --gate-owner BA --milestone-owner BA --force

# 確認後に close する
npx specdojo register close --id PJR-AB14 --conclusion "strategy を作成し検証済み"
```

</details>

### 5.4. Schedule を生成する

#### 前提

- カタログと strategy（`approach_rules` を含む）が存在すること。

#### 具体的対話

```chat
あなた: スケジュールを生成して、今すぐ着手できるタスクを確認したいです。

オーケストレーター: track launch の strategy を確認しました。`schedule build` と `exec refresh` を実行してよろしいですか？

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
npx specdojo schedule build --project prj-0001 --track launch --force

# Ready タスクと CPM の更新
npx specdojo exec refresh --project prj-0001
```

</details>

### 5.5. Ready タスクを実行する

#### 前提

- `exec refresh` 後に実際の Ready タスクがあること。task ID と成果物の配置先は生成結果で確認します。
- agent の名簿（`.specdojo/agent-members.yaml`）に executor と reporter の agent が居ること。居ないと `exec run --auto` は「No agents found」で実行に進みません。名簿は `init --yes --exec --provider claude` のように一括で設定したときに、選んだ provider の agent で作られます。`init --yes` だけでは作られません。
- `init` を後から流し直すと、既にあるファイル（`.specdojo/specdojo.config.json` など）は「変更していません（すでにあります）」と示して書き換えません。`.gitignore`・`.gitattributes` と `package.json` には、足りない行と起動スクリプトだけを足します。雛形は設定にすでにある project と配置で作り、設定に無い project を `--project` に渡すと何も書かずに止まります。先に `npx specdojo init --yes --exec --provider claude --dry-run` で書かれるファイルを確かめます。オプションは `npx specdojo init --help` で確かめます。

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
- `jobs_path` に定義済み Job があり、routine から渡す入力、実行コマンド、権限、副作用を検証済みであること。無ければ routine の前に Job の設計・承認・作成が必要です。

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

オーケストレーター: routine validate に合格し、dry-run で対象の todo が正しく抽出されることを確認しました。
  継続運用では、cron や CI（GitHub Actions の scheduled workflow 等）から定期的に実行コマンドを呼び出します。設定例を確認しますか？

あなた: cron の設定例を教えてください。

オーケストレーター: cron の設定例を提示します。平日の朝 9 時に due なルーチンを実行する例です:
  0 9 * * 1-5 cd /path/to/landing-page-specdojo && npx specdojo routine run --project prj-0001 --due
```

### 得られる結果と確認先

- `docs/ja/projects/prj-0001/routines/rtn-daily-register-sweep.yaml`（`routines_path` が既定値の場合） が作成されます。
- `npx specdojo routine list` でルーチンの一覧、有効/無効状態、前回実行日時が確認できます。
- cron や CI による無人定期運用が可能になります。

### 折りたたんだコマンドと設定差分

<details>
<summary>ルーチン定義ファイルと CLI コマンド（クリックで展開）</summary>

次は schema に沿った例です。保存前に `job-register-sweep` が `jobs_path` に存在し、入力仕様と副作用が確認済みであることを確かめます。存在しない場合は実在 Job の ID と入力に置き換え、Job を別途設計・承認・作成してから検証してください。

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

# dry-run で実行対象を確認
npx specdojo routine run --project prj-0001 --id rtn-daily-register-sweep --dry-run

# 期限が到来した（due）ルーチンを一括実行
npx specdojo routine run --project prj-0001 --due
```

</details>
