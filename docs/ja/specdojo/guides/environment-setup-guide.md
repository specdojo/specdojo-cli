---
specdojo:
  id: specdojo:environment-setup-guide
  type: guide
  status: draft
---

# 環境の準備ガイド

Environment Setup Guide

SpecDojo を動かす前に要る道具を、環境ごとに上から順に導入します。使う環境の章と「共通の設定と確かめ」を済ませると、`npx specdojo init` を流せる状態になります。

**対象読者**

- SpecDojo を初めて使い、手元の macOS・Linux・Windows か Dev Container に、必要な道具をこれから入れる人

**この文書で分かること**

- 環境の選び方、環境ごとの道具（Git、Node.js と npm、agent の CLI、必要なときだけの tmux・Docker・Dev Container CLI）の入れ方と確かめ方、つまずきやすい所

**次に読む文書**

- 準備が済んだら、[[specdojo:quick-start-guide|Quick Start ガイド]] の「導入とオーケストレーターの起動」へ進みます。
- Dev Container を常時稼働のホストで使う場合は、[[specdojo:remote-host-development-guide|常時稼働ホスト運用ガイド]] を参照してください。

## 1. 環境を選ぶ

| 環境                | 向く場合                                                              | コマンドを打つ端末                   | 進む章              |
| ------------------- | --------------------------------------------------------------------- | ------------------------------------ | ------------------- |
| macOS               | Mac でそのまま使う                                                    | ターミナル                           | macOS               |
| Linux               | Linux でそのまま使う                                                  | Linux の端末                         | Linux               |
| WSL                 | Windows で、tmux や Claude Code の sandbox も使う                     | 準備は PowerShell、以後は WSL の端末 | WSL                 |
| Windows（Git Bash） | WSL を入れられない、または Windows 用の道具やリポジトリをそのまま使う | 導入は PowerShell、以後は Git Bash   | Windows（Git Bash） |
| Dev Container       | agent の実行環境を手元から分ける、チームで道具の版をそろえる          | ホストの端末と、コンテナの中の端末   | Dev Container       |

Windows で迷ったら WSL を選びます。Git Bash では tmux を使えず、Claude Code の sandbox は WSL 2 だけで使えます（Windows のネイティブと WSL 1 では使えません）。WSL と Git Bash は別の環境なので、片方に入れた Node.js・Git の設定・agent のログインは、もう片方では使えません。

Dev Container は必須ではありません。使う場合も、最初の `init` をホストで流すため、ホストの準備から始めます。ホストの OS の章、「共通の設定と確かめ」の Git と agent の CLI の節、「Dev Container」の章の順に進めます。

> [!NOTE]
> 導入のコマンドは、公式の手順を 2026-12-25 に確かめて書きました（Claude Code・WSL・Dev Container CLI。Codex と OpenCode は 2026-12-04、Copilot と Antigravity は 2026-12-28）。実機で確かめたのは、Linux（arm64）での Dev Container CLI の npm での導入と、Linux のコンテナの中での `npx specdojo doctor` だけです。macOS・WSL・Windows（Git Bash）の手順と、Linux のほかの手順は、本書の順に実機で通して確かめていません。

## 2. macOS

コマンドは、すべてターミナルで打ちます。

### 2.1. 前提

- macOS 13 以上（Claude Code の要件）。
- Homebrew（<https://brew.sh/>）。導入の途中で管理者のパスワードを求められることがあります。

### 2.2. 導入する

1. Git を入れます。

   ```bash
   brew install git
   ```

2. Node.js 22.17 以上と npm を入れます。<https://nodejs.org/en/download> で macOS と nvm を選び、表示された手順に従います。
3. agent の CLI を入れます。次は Claude Code の例です。ほかの CLI は「agent の CLI を入れてログインする」を参照してください。

   ```bash
   curl -fsSL https://claude.ai/install.sh | bash
   ```

4. 端末を閉じてもセッションを残したい場合だけ、tmux を入れます。

   ```bash
   brew install tmux
   ```

### 2.3. 確かめる

ターミナルを開き直してから打ちます。

| コマンド           | 期待する結果                            |
| ------------------ | --------------------------------------- |
| `git --version`    | 版が出る                                |
| `node --version`   | `v22.17.0` 以上                         |
| `npm --version`    | 版が出る                                |
| `claude --version` | 版が出る（例: `2.1.211 (Claude Code)`） |
| `tmux -V`          | 版が出る（tmux を入れた場合だけ）       |

続けて「共通の設定と確かめ」へ進みます。

### 2.4. つまずきやすい所

- `command not found: claude` と出る場合は、端末を開き直します。直らなければ、導入先が `PATH` にありません。[公式の直し方](https://code.claude.com/docs/en/troubleshoot-install#verify-your-path) に従います。
- `npm install -g` が `EACCES`（権限の不足）で失敗しても、`sudo` は付けません。nvm で入れた Node.js を使うか、[npm の公式の直し方](https://docs.npmjs.com/resolving-eacces-permissions-errors-when-installing-packages-globally) に従います。

## 3. Linux

コマンドは、すべて Linux の端末で打ちます。`apt` は Ubuntu・Debian の例です。ほかのディストリビューションでは、対応するパッケージ管理を使います。

### 3.1. 前提

- Ubuntu 20.04 以上か Debian 10 以上など、[Claude Code が対応する環境](https://code.claude.com/docs/en/setup#system-requirements)。
- `sudo` を使える利用者。

### 3.2. 導入する

1. Git と、導入に使う `curl` を入れます（管理者の権限が要ります）。

   ```bash
   sudo apt update
   sudo apt install git curl
   ```

2. Node.js 22.17 以上と npm を入れます。<https://nodejs.org/en/download> で Linux と nvm を選び、表示された手順に従います。
3. agent の CLI を入れます。次は Claude Code の例です。ほかの CLI は「agent の CLI を入れてログインする」を参照してください。

   ```bash
   curl -fsSL https://claude.ai/install.sh | bash
   ```

4. 端末を閉じてもセッションを残したい場合だけ、tmux を入れます。

   ```bash
   sudo apt install tmux
   ```

### 3.3. 確かめる

端末を開き直してから打ちます。

| コマンド           | 期待する結果                            |
| ------------------ | --------------------------------------- |
| `git --version`    | 版が出る                                |
| `node --version`   | `v22.17.0` 以上                         |
| `npm --version`    | 版が出る                                |
| `claude --version` | 版が出る（例: `2.1.211 (Claude Code)`） |
| `tmux -V`          | 版が出る（tmux を入れた場合だけ）       |

続けて「共通の設定と確かめ」へ進みます。

### 3.4. つまずきやすい所

- `apt` で入る Node.js は、22.17 より古いことがあります。`node --version` が古い場合は、公式ページの nvm の手順で入れ直します。
- プロダクトのリポジトリを SpecDojo につなぐ場合は、Git 2.38 以上が要ります。`git --version` が古い場合は、[Git の公式ページ](https://git-scm.com/downloads/linux) の手順で新しい版を入れます。
- `claude: command not found` と `npm install -g` の `EACCES` は、macOS の「つまずきやすい所」と同じ方法で直します。

## 4. WSL

WSL の中で Linux として使います。最初の 1 回だけ Windows の PowerShell を使い、その後は WSL の端末で打ちます。

### 4.1. 前提

- Windows 10 バージョン 2004（ビルド 19041）以上か、Windows 11。
- Windows の管理者の権限と、再起動できる時間。

### 4.2. WSL を入れる

1. PowerShell を右クリックして「管理者として実行」で開き、次を打ちます。既定では Ubuntu が WSL 2 で入ります。

   ```powershell
   wsl --install
   ```

2. Windows を再起動します。
3. スタートメニューから Ubuntu を開き、画面の案内に従って Linux の利用者名とパスワードを決めます。このパスワードは、後の `sudo` で使います。
4. PowerShell（管理者でなくてよい）で版を確かめます。Ubuntu の行の `VERSION` が `2` なら完了です。

   ```powershell
   wsl -l -v
   ```

### 4.3. 道具を入れる

ここからは、WSL（Ubuntu）の端末で打ちます。Windows 側に入れた Git・Node.js・agent の CLI は使いません。

1. Git と、導入に使う `curl` を入れます。

   ```bash
   sudo apt update
   sudo apt install git curl
   ```

2. Node.js 22.17 以上と npm を入れます。<https://nodejs.org/en/download> で Linux と nvm を選び、表示された手順に従います。
3. agent の CLI を入れます。次は Claude Code の例です。ほかの CLI は「agent の CLI を入れてログインする」を参照してください。

   ```bash
   curl -fsSL https://claude.ai/install.sh | bash
   ```

4. 端末を閉じてもセッションを残したい場合だけ、tmux を入れます。

   ```bash
   sudo apt install tmux
   ```

5. 作業ツリーを置くディレクトリを、Linux 側のホームに作ります。

   ```bash
   mkdir -p ~/src
   ```

### 4.4. 確かめる

WSL の端末を開き直してから打ちます。

| コマンド           | 期待する結果                                      |
| ------------------ | ------------------------------------------------- |
| `git --version`    | 版が出る                                          |
| `node --version`   | `v22.17.0` 以上                                   |
| `npm --version`    | 版が出る                                          |
| `which node npm`   | どちらも `/mnt/c/` で始まらない（Linux 側の道具） |
| `claude --version` | 版が出る（例: `2.1.211 (Claude Code)`）           |
| `tmux -V`          | 版が出る（tmux を入れた場合だけ）                 |

続けて「共通の設定と確かめ」へ進みます。

### 4.5. つまずきやすい所

- `wsl --install` で使い方の説明だけが出る場合は、WSL がすでに入っています。`wsl --list --online` で名前を確かめ、`wsl --install -d <DistroName>` でディストリビューションを入れます。0.0% で止まる場合は `wsl --install --web-download -d <DistroName>` を使います（[公式の手順](https://learn.microsoft.com/en-us/windows/wsl/install)）。
- `VERSION` が `1` の場合は、PowerShell で `wsl --set-version <Distro> 2` を打ちます。WSL 1 では Claude Code の sandbox を使えません。
- 作業ツリーは `/mnt/c` の下（Windows 側）に置きません。遅く、ファイルの権限で詰まりやすいためです。`doctor` も警告します。
- `which node` が `/mnt/c/` で始まる場合は、Windows 側の Node.js を使っています。WSL の中で Node.js を入れ直します。
- Git の版、`claude: command not found`、`npm install -g` の `EACCES` は、Linux の「つまずきやすい所」と同じです。

## 5. Windows（Git Bash）

WSL を入れずに、Git for Windows に付く Git Bash で使います。Claude Code の導入だけ PowerShell で行い、ほかのコマンドは Git Bash で打ちます。

### 5.1. 前提

- Windows 10 バージョン 1809 以上（Claude Code の要件）。
- インストーラーを実行できる利用者。Git と Node.js のインストーラーは、管理者の許可を求めることがあります。
- tmux は使えません。セッションを残したい場合は WSL を選びます。

### 5.2. 導入する

1. <https://gitforwindows.org/> から Git for Windows を入れます。Git Bash も一緒に入ります。
2. <https://nodejs.org/en/download> から Windows 用のインストーラーで Node.js 22.17 以上を入れます。npm も一緒に入ります。
3. agent の CLI を入れます。次は Claude Code の例で、**PowerShell** で打ちます（管理者でなくてよい）。ほかの CLI は「agent の CLI を入れてログインする」を参照してください。

   ```powershell
   irm https://claude.ai/install.ps1 | iex
   ```

4. **Git Bash** を新しく開き、長いパスと改行の設定をします。既存のリポジトリを clone する前に 1 回だけ流します。

   ```bash
   git config --global core.longpaths true
   git config --global core.autocrlf false
   ```

   改行は、`init` が置く `.gitattributes` に任せます。

### 5.3. 確かめる

Git Bash で打ちます。

| コマンド                             | 期待する結果                            |
| ------------------------------------ | --------------------------------------- |
| `git --version`                      | 版が出る                                |
| `node --version`                     | `v22.17.0` 以上                         |
| `npm --version`                      | 版が出る                                |
| `claude --version`                   | 版が出る（例: `2.1.211 (Claude Code)`） |
| `git config --global core.longpaths` | `true`                                  |
| `git config --global core.autocrlf`  | `false`                                 |

続けて「共通の設定と確かめ」へ進みます。

### 5.4. つまずきやすい所

- `'irm' is not recognized` と出る場合は、PowerShell ではなくコマンドプロンプト（CMD）で打っています。PowerShell を開き直します。
- 入れた直後にコマンドが見つからない場合は、導入の前から開いていた端末を閉じ、Git Bash を開き直します。
- Git for Windows を既定以外の場所に入れると、`doctor` が `Git Bash` の行で `bash.exe` を使えないと示すことがあります。環境変数 `SPECDOJO_GIT_BASH` に `bash.exe` の絶対パスを設定します。探す順は [[specdojo:exec-config-guide|exec設定ガイド]] の「Windows での起動」を参照してください。
- リポジトリと worktree は、浅い場所（例: `C:\ws\app`）に置きます。パスが長いとファイルを作れないことがあるためです。

`core.longpaths` は Git だけの設定です（[Git for Windows FAQ](https://github.com/git-for-windows/git-for-windows.github.io/blob/main/content/faq.md)）。過去の長い実行記録を含むリポジトリで exec の worktree を作る場合にも要ります。それでもパスの長さで失敗する場合は、Windows の設定も変えます。**管理者の権限**が要り、再起動が必要な場合があります。次のどちらかを行います。

- レジストリ `HKEY_LOCAL_MACHINE\SYSTEM\CurrentControlSet\Control\FileSystem` の `LongPathsEnabled`（DWORD）を `1` にします。
- グループポリシーの「コンピューターの構成 → 管理用テンプレート → システム → ファイルシステム → Win32 の長いパスを有効にする」を有効にします。

アプリも長いパスに対応している必要があるため、Git で取得できても、エディターなどが開けない場合があります（[Microsoft のパス長の説明](https://learn.microsoft.com/en-us/windows/win32/fileio/maximum-file-path-limitation)）。管理者の権限がない場合は、浅い配置と短い track 名で避けます。track 名は schedule のタスク ID に入り、実行記録のパスに含まれます。28 文字を超える新しいタスク ID は自動で短縮されます（[[specdojo:schedule-design-guide|Schedule設計ガイド]] の「タスクID」）。

## 6. Dev Container

ホストで `init` を流して `.devcontainer/` を作り、その後の作業をコンテナの中で行います。

### 6.1. 前提

- ホストの OS の章（macOS・Linux・WSL・Windows）と、「共通の設定と確かめ」の Git と agent の CLI の節を済ませていること。`doctor` は、ホストの Node.js・Git・agent の CLI も確かめます。
- Windows のホストには WSL を勧めますが、必須ではありません。端末からコンテナの tmux に入るスクリプトを使う場合だけ、WSL 2 が要ります（対応は macOS・Linux・WSL 2）。VS Code で開くだけなら、Git Bash のホストも選べます。

### 6.2. ホストに道具を入れる

1. Docker を <https://docs.docker.com/get-docker/> の手順で入れます。導入には管理者の権限が要り、再起動を求められることがあります。
   - macOS・Windows: Docker Desktop を入れて起動します。WSL から使う場合は、Docker Desktop の設定で、使うディストリビューションの WSL integration を有効にします。
   - Linux: Docker Engine を入れ、自分の利用者を `docker` グループに加えます（[公式の手順](https://docs.docker.com/engine/install/linux-postinstall/)）。
2. コンテナの開き方に合わせて、どちらかを入れます。
   - VS Code で開く場合: VS Code（<https://code.visualstudio.com/>）と、拡張機能の Dev Containers を入れます。
   - 端末から起動する場合: ホストの端末で Dev Container CLI を入れます。

     ```bash
     npm install -g @devcontainers/cli
     ```

### 6.3. ホストで確かめる

ホストの端末で打ちます。

| コマンド                 | 期待する結果                                   |
| ------------------------ | ---------------------------------------------- |
| `docker --version`       | 版が出る                                       |
| `docker info`            | エラーにならず、`Server` の情報が出る          |
| `devcontainer --version` | 版が出る（Dev Container CLI を入れた場合だけ） |

SpecDojo を入れた後は、`npx specdojo doctor --devcontainer` でまとめて確かめます。Dev Container CLI が無いと警告（`[!!]`）になりますが、VS Code だけで開くならそのまま進めます。

「doctor で確かめる」をホストで済ませると、ホストから `npx specdojo init` を流せます。`.devcontainer/` を作るオプションとコンテナの開き方は、[[specdojo:quick-start-guide|Quick Start ガイド]] の「使う環境のパターン」を参照してください。

### 6.4. コンテナの中で確かめる

`init` が作るコンテナには、Node.js・Git と、選んだ provider の CLI（Claude Code・Codex・Copilot・OpenCode・Antigravity）が入ります。agent のログインはホストと別なので、コンテナを開いたら、**コンテナの中の端末**で次を行います。

1. 「共通の設定と確かめ」の Git の名前とメールを確かめ、無ければ設定します。
2. agent の CLI を起動してログインします。ログインは名前付き volume に残り、コンテナを作り直しても使えます。CLI が見つからないときは、`npx specdojo doctor` が示す導入のコマンドで入れます（コンテナの中の npm では先頭に `sudo` を付けます）。
3. `npx specdojo doctor` を流します。

### 6.5. コンテナを作った後の扱い

#### 6.5.1. devcontainer-lock.json は commit する

`.devcontainer/devcontainer-lock.json` は、`devcontainer.json` の Features ごとに、解決した版・取得先・チェックサムを記録する [lock ファイル](https://github.com/devcontainers/spec/blob/main/docs/specs/devcontainer-lockfile.md) です。Dev Container CLI は 0.87.0 から、`build` と `up` で既定で作ります。コンテナを作り直しても同じ版の Features を使えるように、`devcontainer.json` と一緒に commit します。

#### 6.5.2. プロダクトの開発サーバーをコンテナの外のブラウザで見る

`init` が作る `devcontainer.json` が公開するコンテナのポートは 5173 だけです（ホスト側の番号は「文書サイトのホスト側の番号」を参照）。Astro の既定の 4321 などは、そのままではホストのブラウザで開けないことがあります。次のどちらかを使います。どちらも、サーバーは `--host` で起動します。

- 公開済みの 5173 を使う（Astro や Vite の例）。SpecDojo の文書サイトも 5173 を使うため、同時には起動できません。

  ```bash
  npm run dev -- --host --port 5173
  ```

- `.devcontainer/devcontainer.json` の `appPort` にポートを足し、コンテナを作り直します（VS Code は「Dev Containers: Rebuild Container」、CLI は `devcontainer up --workspace-folder . --remove-existing-container`）。

  ```json
  "appPort": ["127.0.0.1:${localEnv:SPECDOJO_DOCS_PORT:5173}:5173", 4321]
  ```

ポートを足した `devcontainer.json` は、`update` と `doctor` が「手を加えた写し」の差分として示します。残す場合は、[[specdojo:command-reference-setup|CLIコマンドリファレンス（導入と設定）]] の「意図して残す差分」の手順で理由を記録します。

#### 6.5.3. 新しいサイトの package.json は先に用意する

`package.json` は、`exec run` の executor が作成も変更もできない保護されたファイルです。そのため、新しいサイトの土台作りは `exec run` だけでは終わりません。先にオーケストレーター（または自分）が `package.json` を用意して commit し、残りを `exec run` に任せます。Dev Container を使わない場合も同じです。保護の範囲は、[[specdojo:exec-config-guide|exec設定ガイド]] の「親 runner が実行する設定と Git 状態の変更ガード」を参照してください。

#### 6.5.4. 文書サイトのホスト側の番号

生成する `devcontainer.json` には、ホスト側の番号を書きません。番号はコンテナを作るときに決まり、作り直すまで変わりません。コンテナの中は 5173 のままで、公開先は `127.0.0.1` だけです。

```json
"appPort": ["127.0.0.1:${localEnv:SPECDOJO_DOCS_PORT:5173}:5173"]
```

| コンテナの作り方                                        | ホスト側の番号                                                     |
| ------------------------------------------------------- | ------------------------------------------------------------------ |
| 起動スクリプト（`.specdojo/host/devcontainer-tmux.sh`） | 環境変数 `SPECDOJO_DOCS_PORT`。無ければ、5173 から空いている番号   |
| `devcontainer up` や VS Code で直接作る                 | 環境変数 `SPECDOJO_DOCS_PORT`。無ければ 5173（空きは確かめません） |

起動スクリプトは、tmux を含む構成の `init --devcontainer` か、`npx specdojo devcontainer host-script` が書き出します。ホストで次を流すと、番号を選んでコンテナを作り、開く URL を示してからコンテナの tmux に入ります。表示は、tmux を抜ける（`Ctrl-b d`）と読み返せます。

```bash
bash .specdojo/host/devcontainer-tmux.sh .
```

いつも同じ番号にしたいとき（SSH の転送など）は、次のどちらかにします。どちらも、次にコンテナを作るときから効きます。

- 自分のホストだけで決める: ホスト側のラッパー（`~/bin/specdojo-tmux.sh`）に `export SPECDOJO_DOCS_PORT=5183` を書くか、コマンドの前に `SPECDOJO_DOCS_PORT=5183` を付けます。シェルの共通の設定に書くと、すべてのリポジトリが同じ番号になって重なります。
- リポジトリで共有する: `appPort` を `["127.0.0.1:5183:5173"]` のように固定します。新しく作るときは `--devcontainer-port`（`init`）か `--host-port`（`devcontainer scaffold`）でも指定できます。

0.23.5 以前に作った `devcontainer.json` は番号が固定されていて、版を上げても変わりません。空いている番号を選ぶ形に切り替える手順は次のとおりです。

1. `npx specdojo update --files-only` で、起動スクリプトを新しい版にします。
2. `.devcontainer/devcontainer.json` の `appPort` のうち、コンテナの 5173 を公開する値を上の形に書き換えます。`portsAttributes` の表示名の終わりに `(host port <番号>)` があれば、その前の空白とともに消します。
3. 中の作業が終わっていることを確かめ、`docker rm -f <コンテナの ID>` でコンテナを消します（ID は `docker ps -a` で調べます）。コンテナの中だけにあるファイルは消えます。リポジトリと名前付き volume は残ります。
4. 起動スクリプトでコンテナを作ります。SSH の `LocalForward` を使っている場合は、表示された行に合わせます。

#### 6.5.5. ホストのポートが重なって起動しない

ホストの番号がほかで使われていると、コンテナの起動が次のようなエラーで失敗します。番号を固定している場合、直接作った場合、停止している間に番号が埋まった場合に起きます。

```text
Bind for 127.0.0.1:5173 failed: port is already allocated
```

番号を使っているものを止めるか、次の手順で作り直します。

1. 番号を固定している場合は、`appPort` を空いている番号か、「文書サイトのホスト側の番号」の形に書き換えます。
2. 起動スクリプトを使う場合は、表示されたコマンドでコンテナを消してから、もう一度流します。スクリプトは、自分ではコンテナを消しません。
3. 起動スクリプトを使わない場合は、CLI では `SPECDOJO_DOCS_PORT=5183 devcontainer up --workspace-folder . --remove-existing-container` のように空いている番号を渡します。VS Code では「Dev Containers: Rebuild Container」です。

#### 6.5.6. provider を後から足す

`.devcontainer/` がすでにあると、`init` や `config scaffold` で provider を足しても、コンテナの設定は変わりません。0.23.3 以前に Copilot を選んで作ったコンテナも、CLI とログインの保存先が入っていないため、同じ手順で反映します。

1. 今の `.devcontainer/` と `.vscode/extensions.json` を commit します。次の手順で上書きするためです。
2. 使う provider をすべて並べて作り直します。`--preset` などは、前に選んだものを付けます（`init --devcontainer` の既定は `recommended`）。

   ```bash
   npx specdojo devcontainer scaffold --force --provider claude,copilot --preset recommended
   ```

3. `git diff` で確かめ、手を加えていた内容を戻します。
4. コンテナをリビルドします。VS Code は「Dev Containers: Rebuild Container」、CLI は `devcontainer up --workspace-folder . --remove-existing-container` です。

### 6.6. つまずきやすい所

- ホストのポートが重なって起動しない場合は、次の「ホストのポートが重なって起動しない」を参照します。
- `docker --version` が動いても `docker info` が失敗する場合は、Docker が起動していないか、利用者に権限がありません。Docker Desktop を起動します。Linux では `docker` グループに加えた後、ログインし直します。
- WSL で `docker` が見つからない場合は、Docker Desktop の WSL integration を確かめます。
- Dev Container CLI が npm で入らない場合は、Linux・macOS では [公式の README](https://github.com/devcontainers/cli) の導入スクリプトを使えます。
- リポジトリの親ディレクトリがコンテナに見えます。コンテナに見せたくないファイルは、同じ親ディレクトリに置きません。
- tmux はコンテナの中で動くため、ホストには要りません。ホストの tmux も使う場合だけ、ホストの OS の章で入れ、`npx specdojo doctor --devcontainer --tmux` で確かめます。

## 7. 共通の設定と確かめ

どの環境でも、作業する環境の端末（WSL なら WSL の中、Windows なら Git Bash、Dev Container ならホストとコンテナの中のそれぞれ）で行います。

### 7.1. Git の名前とメールを設定する

例の名前とメールは、自分の値に置き換えます。

```bash
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
```

`git config --get user.name` と `git config --get user.email` で、設定した値が出れば完了です。

### 7.2. agent の CLI を入れてログインする

オーケストレーターと executor に使う provider の CLI を、少なくとも 1 つ入れます。Claude Code を各章の手順で入れた場合は、ログインだけを行います。

| CLI         | npm での導入                                      | ログイン                                                                                         | 公式の手順                                                                                                     |
| ----------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Claude Code | `npm install -g @anthropic-ai/claude-code@latest` | `claude` を起動し、案内に従ってブラウザーでログインする。再ログインはセッション内の `/login`     | <https://code.claude.com/docs/en/setup>、<https://code.claude.com/docs/en/quickstart>                          |
| Codex       | `npm install -g @openai/codex`                    | `codex` を起動して「Sign in with ChatGPT」を選び、案内に従ってログインする                       | <https://github.com/openai/codex#installing-and-running-codex-cli>、<https://developers.openai.com/codex/cli/> |
| OpenCode    | `npm install -g opencode-ai`                      | `opencode` を起動し、`/connect` で provider を選んで、その認証の手順（API キーの入力など）に従う | <https://opencode.ai/docs/>                                                                                    |
| Copilot     | `npm install -g @github/copilot`                  | `copilot` を起動し、`/login` の案内に従う                                                        | <https://docs.github.com/en/copilot/how-tos/set-up/install-copilot-cli>                                        |
| Antigravity | なし（公式の手順の導入スクリプトを使う）          | `agy` を起動し、案内に従ってブラウザーでログインする                                             | <https://antigravity.google/docs/getting-started>、<https://antigravity.google/docs/cli/install>               |

- npm の導入に `sudo` は使いません（Dev Container のコンテナの中を除く）。
- npm 12 で Claude Code を入れて `claude` が動かない場合は、各章の導入スクリプトに切り替えるか、[公式の直し方](https://code.claude.com/docs/en/troubleshoot-install#fix-an-npm-12-install) に従います。

Dev Container のホストを準備している場合は、ここで「Dev Container」の章へ進み、「ホストで確かめる」まで済ませてから、次の `doctor` へ戻ります。

### 7.3. doctor で確かめる

`doctor` は、[[specdojo:quick-start-guide|Quick Start ガイド]] の「ワークスペースの準備と導入」で `npm install --save-dev specdojo` まで進めた後、`npx specdojo init` の前に、プロジェクトリポジトリで流します。

| 環境                             | コマンド                             |
| -------------------------------- | ------------------------------------ |
| tmux も Dev Container も使わない | `npx specdojo doctor`                |
| macOS・Linux・WSL で tmux を使う | `npx specdojo doctor --tmux`         |
| Dev Container のホスト           | `npx specdojo doctor --devcontainer` |
| Dev Container のコンテナの中     | `npx specdojo doctor`                |

最後の行が次のとおりなら、`init` へ進めます。

```text
All required prerequisites are in place.
```

`[NG]` の行は必須の不足です。その下の `->` の案内に従って直し、もう一度流します。`[!!]` は警告で、`init` は流せます。`[--]` は使っている環境などの参考の行で、対応は要りません。

`doctor` は agent のログインと API の利用可否を確かめません。`init` の前に、選んだ CLI を起動してログインを済ませてください。
