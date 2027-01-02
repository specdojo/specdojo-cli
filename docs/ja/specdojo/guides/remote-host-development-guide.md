---
specdojo:
  id: specdojo:remote-host-development-guide
  type: guide
  status: draft
---

# 常時稼働ホスト運用ガイド

Remote Host Development Guide

agent の実行を止めずに開発を続けるため、常時稼働するホストへリモート接続して作業する構成例を示します。この文書は特定の製品構成を推奨するものではなく、**構成例**です。

**対象読者**

- `routine` の定期実行や長時間の `exec run` を、作業端末の状態に依存せず継続したい開発者
- SpecDojo 本体の開発者（「生成した Dev Container をホストで実地確認する」だけ）

**この文書で分かること**

- なぜ常時稼働ホストが要るか、どの部分がどの機能に対応するか、コンテナへの接続、切断と再接続の扱い、cron による定期実行

**次に読む文書**

- 定期実行の設定は [[specdojo:routine-operation-guide|routine運用ガイド]]、agent の実行設定は [[specdojo:exec-config-guide|exec設定ガイド]] を参照してください。

## 1. なぜ常時稼働ホストが要るか

SpecDojo は自律実行を前提とします。次の 2 つが作業端末の状態に依存します。

| 機能                             | 依存                                                         |
| -------------------------------- | ------------------------------------------------------------ |
| `routine`（`routine run --due`） | cron などの定期実行。ホストが動いていないと起動しない        |
| `exec run`                       | 1 回あたり数分から数十分。完了前に端末が切断されると中断する |

ノート PC で作業する場合、蓋を閉じる、スリープする、移動する、といった操作で実行が止まります。作業端末とは別に、**動き続けるホストで実行する**構成にすると、この依存が切れます。

`exec run --worktree` は worktree を保持するため、中断しても再開できます（コマンドは「切断された実行の扱い」を参照）。既定では再開の操作を人が行うため、夜間の `routine` では翌朝まで止まります。exec-defaults の `watch.remedies` で選んだ種類だけは、見張り（routine `rtn-exec-watch-scan`）が再開を自動で打ちます。詳しくは [[specdojo:exec-watch-guide|実行の見張りガイド]] の「止まった実行に手当てを打つ」を参照してください。

## 2. 構成の要素

次の 4 つを組み合わせます。いずれも SpecDojo の機能ではなく、一般的なツールです。

| 要素                 | 役割                       | 代替                                           |
| -------------------- | -------------------------- | ---------------------------------------------- |
| 常時稼働ホスト       | 実行の場所                 | 手元のデスクトップ、自宅サーバ、クラウドの VM  |
| ネットワーク到達手段 | 外出先からホストへ接続する | Tailscale、WireGuard、VPN、ポート開放 + 鍵認証 |
| 端末多重化           | 切断しても shell を保つ    | tmux、GNU Screen、Zellij                       |
| 実行環境             | 依存とツールを固定する     | devcontainer、ローカルの Node.js 環境          |

この文書では Tailscale + SSH + tmux + devcontainer の組み合わせを例にしますが、役割が満たせれば置き換えて構いません。

### 2.1. Dev Container を生成する（任意）

Docker や Dev Container CLI の入れ方は [[specdojo:environment-setup-guide|環境の準備ガイド]] の「Dev Container」を参照してください。導入前の前提は、ホストで `npx specdojo doctor --devcontainer` を実行して確かめます。Dev Container CLI の不足は警告として出ますが、コンテナを端末から起動する本書の構成では必要です。tmux はコンテナの中で使うため、ホストへの導入は要りません。詳細は [[specdojo:command-reference-setup|CLIコマンドリファレンス（導入と設定）]] の `doctor` を参照してください。

#### 2.1.1. preset と provider を選ぶ

利用リポジトリに `.devcontainer/` がない場合は、dry-run で対象を確認してから生成します。`--provider` には、実際に使う provider をカンマ区切りで指定します。

```bash
npx specdojo devcontainer scaffold --provider claude --preset recommended --dry-run
npx specdojo devcontainer scaffold --provider claude --preset recommended
```

本書の構成では、次の基準で選びます。preset の内容、全オプション、既存の `.devcontainer/` の置き換え、認証情報の保存先は [[specdojo:command-reference-setup|CLIコマンドリファレンス（導入と設定）]] の `devcontainer` を参照してください。

| 目的                                     | 指定                                                                 |
| ---------------------------------------- | -------------------------------------------------------------------- |
| コンテナ内の tmux でセッションを維持する | `--preset recommended`、または `--preset minimal` に `--tmux` を足す |
| さらにコンテナ内の cron で定期実行する   | `--preset full`、または上の指定に `--cron` を足す                    |

- **codex を含める場合**: コンテナ全体の syscall の制限（seccomp）が外れ、隔離が弱まります。外部から到達できるホストでは、必要なときだけ含めてください。理由と範囲も同じ `devcontainer` の章にあります。
- **GitHub へのログイン**: 必要なときだけ、コンテナ内で `gh auth login` を実行します。認証は名前付き volume に残り、同じ利用者で動く agent からも見えます。このため配布する agent 権限は `git push` と `gh` の書き込みを拒否します。役割と provider ごとの違いは [[specdojo:exec-config-guide|exec設定ガイド]] の「provider 別の権限設定」を参照してください。

#### 2.1.2. マウントと volume の注意

生成する `devcontainer.json` は、利用リポジトリ単体ではなく、その親ディレクトリをホスト側と同じ名前の `/workspaces/<親名>` へマウントします。例えば `app1-workspace/app1-specdojo` の作業ディレクトリは `/workspaces/app1-workspace/app1-specdojo` です。別リポジトリ構成では `repos` の参照先（例: `../app1`）と `worktree_base`（例: `../app1-specdojo-worktrees`）が利用リポジトリの外にあるためです。これらの Git リポジトリと worktree は `safe.directory` の対象になります。一方、同じ親ディレクトリに置いたその他のファイルもコンテナから見えるため、秘密情報などコンテナへ公開しないファイルは別の場所へ置いてください。

親ディレクトリの bind mount はファイルの読み書きが遅いため、exec の worktree の置き場（設定の `worktree_base`。登録簿の同期ブランチの専用 worktree も既定でその下の `.sync/` に置きます）と利用リポジトリの `node_modules` は、リポジトリ名を接頭辞にした名前付き volume（`<リポジトリ名>-specdojo-worktrees`・`<リポジトリ名>-specdojo-node-modules`）に置きます。`worktree_base` は生成時の `.specdojo/specdojo.config.json`（`init` では書き込む値）から読みます。project がまだ無ければ、後で `init` や `config init` が最初の project に書く値と同じ `../<リポジトリ名>-worktrees` を使います。project があって `worktree_base` が無ければ、`exec run` の既定と同じ `../worktrees` を使います。絶対パスなど親ディレクトリの外を指す場合は、警告を出して volume に置きません。

- `post-create.sh` は、volume の置き場（中身は辿らない）の持ち主をコンテナの利用者にそろえ、`package-lock.json` があって `node_modules` の volume が空のときに `npm ci` を流します。作り直しでは volume が残るため、依存を更新するときは手で `npm ci` を流します。
- volume の中の worktree はホストから見えません。ホストの `git gc` が worktree の記録を消さないよう、`post-create.sh` はリポジトリの `gc.worktreePruneExpire` を `never` にします。
- volume の中身は、ホストから直接 `specdojo` を動かすときには使われません。ホストではホストの `worktree_base` と `node_modules` を使います。
- `devcontainer.json` の `initializeCommand` は、コンテナを作る前に、`worktree_base` のディレクトリをホスト側に利用者の権限で作ります。無いままだと Docker が root で作り、ホストで直接動かした `exec run --worktree` が書き込めないためです。すでに root で作られている場合は、`exec run --worktree` と `doctor` が示す `chown` のコマンドで直します。
- `worktree_base` を後から変えた場合や、volume を持たない以前の生成物を使っている場合は、`devcontainer scaffold --force` で作り直すか、`devcontainer.json` の `mounts`・`initializeCommand` と `post-create.sh` の `WORKTREE_DIR` を合わせて直します。コンテナの作り直しの前に、ホストの `worktree_base` の下にある未統合の worktree を統合・撤去しておきます。volume の置き場を mount すると、コンテナからはホストの同じディレクトリの中身が見えなくなるためです。

コンテナ内で作成した Git worktree は絶対パスを記録します。ホスト側の親ディレクトリ名を変えて `.devcontainer/` を作り直す場合は、`--workspace-name` に以前の名前を指定し、コンテナ内のパスを維持してください。

#### 2.1.3. エディタ・tmux・コンテナの既定の設定

`recommended` / `full` は、次の VS Code 拡張と設定を追加します。既存の設定は上書きしません。

- 拡張: Git Graph、markdownlint、YAML、Prettier、remark、Markdown All in One、Code Spell Checker、EditorConfig、Error Lens、Even Better TOML と、選択した provider の拡張。同じ拡張を `.vscode/extensions.json` の recommendation にも追加します。
- 設定: Markdown と YAML を保存時に Prettier で整形し、主要な SpecDojo YAML を `docs/specdojo/schemas/v1/` の schema へ関連付けます。

Emacs を含める構成（`--editor emacs`、または `recommended` 以上）で生成される `.devcontainer/emacs/init.el` は、`~/.emacs`、`~/.emacs.el`、`~/.emacs.d/init.el`、`~/.config/emacs/init.el` のいずれも無い場合だけコピーされます。`~/.emacs.d` があればその中の `init.el` へ、なければ `~/.config/emacs/init.el` へ配置し、配置先を出力します。初回作成前の既定値は生成されたテンプレートで変更でき、作成後は出力されたコピー先を編集します。

tmux を含める構成（`--tmux`、または `recommended` 以上）では、マウス操作（`set -g mouse on`）、クリップボード（`set -g set-clipboard on`）、256 色（`set -g default-terminal "tmux-256color"` と `set -as terminal-overrides ',*:Tc'`）を設定した `.devcontainer/tmux.conf` を生成します。コンテナ作成時に `post-create.sh` がこのファイルを `~/.tmux.conf` へシンボリックリンク（`ln -sfn`）します。利用者が既に独自の `~/.tmux.conf`（シンボリックリンクでない通常ファイル）を持っている場合は上書きせず、既存の設定を保護します。

毎回の起動時には `post-start.sh` が Git・agent の設定 volume の作成・所有者・権限と、ホスト Git 設定の include を整えます。接続時には、接続中のプロセスを残して VS Code Server の残骸を整理し、cron を含む構成なら未起動のサービスを開始します。既定では ptyHost とその子孫、agent CLI（`claude`・`codex`・`agy`・`copilot`・`opencode`。Node.js での起動も含む）とその子孫を保護対象として表示します。ptyHost 配下のシェルに実行中の子があれば旧 server も残し、子が無い場合や tmux クライアントだけの場合は停止します。親を失った言語サーバーなど、agent 以外の拡張プロセスは停止対象です。停止候補と保護対象は `bash .devcontainer/kill-stale-vscode.sh --dry-run`、全体の一覧は `--list` で確認できます。ターミナル・CLI を含めて停止する場合だけ `--include-terminals` を付けます（`--dry-run` と併用可）。接続状態の確認ができない環境では停止を見送ります。

文書サイトは `appPort` でコンテナの 5173 を公開します。ホスト側の番号は、コンテナを作るときに起動スクリプトが選びます（「ホストを経由してコンテナへ接続する」を参照）。外からの接続を受け付ける前に、利用リポジトリの `package.json`（最上位）で Vite を差し替えて `npm install` を実行し、`npm ls vite` で確かめます。

```json
"overrides": {
  "vitepress": {
    "vite": "^6.4.6"
  }
}
```

VitePress が使う Vite 5 系には、[外へ公開した開発用サーバーで認証なしに任意のコードが動く脆弱性](https://github.com/advisories/GHSA-p4f5-76q4-ffq7)の修正版がありません。`@specdojo/docs-site` の中の `overrides` は利用者に効かないため、差し替えは利用リポジトリに書きます。pnpm や Yarn では、それぞれの差し替えの指定を使います。脆弱な版のまま、または版が分からないまま外からの接続を受け付ける指定をすると、`specdojo-docs-site dev` は起動せずに止まります。

差し替えた後に `npx specdojo-docs-site dev . --host 0.0.0.0 --port 5173` をコンテナの中で起動し、作業端末では、本体スクリプトが示す `LocalForward` の行を SSH の設定に足して閲覧できます。`runArgs` には `host.docker.internal` をホストの gateway へ解決する設定も入ります。動作の詳細は [[specdojo:command-reference-setup|CLIコマンドリファレンス（導入と設定）]] の `devcontainer scaffold` を参照してください。

文書サイトには D2 CLI v0.9.0 も必要です。package 同梱の型に D2 の図があるため、利用リポジトリに D2 の図が無くても要ります。生成した `.devcontainer/` では、`post-create.sh` が `install-d2.sh` を呼び、版と SHA-256 を確かめて `~/.local/bin` に入れます（Linux の amd64 と arm64）。取得に失敗してもコンテナの作成は続き、手で入れる方法を警告に示します。

- D2 CLI が無いとき、`dev` は起動し、図の場所に代わりの表示を出して端末で 1 回警告します。入れてから `dev` を起動し直すと図が出ます。`build` は、図の欠けたサイトを公開しないよう失敗します。
- 版が違うときと図の構文が誤っているときは、`dev` も `build` も失敗します。

`install-d2.sh` の無い既存の `.devcontainer/` には、次の手順で足します。

1. `npx specdojo update --files-only` を流し、`install-d2.sh` の追加と `post-create.sh` の差分を確かめて適用します。`post-create.sh` に手を加えていて適用しない場合は、`git config --global core.autocrlf input` の行の後に `bash "${SCRIPT_DIR}/install-d2.sh" || true` を足します。
2. 今のコンテナの中で `bash .devcontainer/install-d2.sh` を流します。次にコンテナを作り直すときは自動で入ります。
3. `npx specdojo doctor` に `D2 CLI` の警告が出ないことを確かめます。

生成される `devcontainer.json` は `remoteEnv` で `/home/node/.local/bin`（利用者が別の場合は `/home/<remoteUser>/.local/bin`）を `PATH` の先頭に追加するため、コンテナ作成後に開く端末や VS Code のターミナルでも `~/.local/bin` に入った Claude Code などの CLI がそのまま利用できます。また、`shutdownAction: "none"` を設定しているため、VS Code などのクライアントを切断したりウィンドウを閉じたりしてもコンテナが停止せず、tmux セッションやバックグラウンド処理を維持できます。

#### 2.1.4. ホストを経由してコンテナへ接続する

作業端末からコンテナ内の tmux へ直接入れるようにします。使うのは、scaffold が `.devcontainer/remote-host/` に生成するサンプルと、`host-script` が書き出す本体スクリプトです。対応するホストの OS は macOS、Linux、Windows の WSL2 です。

1. 利用リポジトリで本体スクリプト（`.specdojo/host/devcontainer-tmux.sh`）を書き出します。ホスト以外で生成した場合は、`.devcontainer/` とともに commit し、常時稼働ホストの利用リポジトリへ取り込みます。

   ```bash
   npx specdojo devcontainer host-script
   ```

2. 常時稼働ホストの利用リポジトリで、本体スクリプトを呼び出すラッパーをコピーし、実行権限を付けます。コピーした `~/bin/specdojo-tmux.sh` の `workspace_dir` の既定値は、利用リポジトリの実際のパスへ書き換えます。

   ```bash
   mkdir -p ~/bin
   cp .devcontainer/remote-host/specdojo-tmux.sh.sample ~/bin/specdojo-tmux.sh
   chmod +x ~/bin/specdojo-tmux.sh
   ```

3. 作業端末の `~/.ssh/config` へ `.devcontainer/remote-host/ssh-config.sample` の内容を追加し、`<host>` と `<user>` を置き換えます。ホストへの通常の接続用と、tmux へ直接入る `<host>-tmux` の 2 つのエイリアスが入ります。
4. 作業端末から接続します。コンテナ内の tmux セッション `specdojo` が開けば完了です。

   ```bash
   ssh <host>-tmux
   ```

本体スクリプトは、稼働中のコンテナにはそのまま入り、停止中なら `docker start` で起こします。どちらの場合もホスト側に Node.js は要りません。コンテナが無いときだけ、Dev Container CLI の `devcontainer up` を利用者のログインシェル（`"$SHELL" -lic`）経由で動かします。CLI が見つからない場合は、CLI と Node.js があるディレクトリをホスト側の環境変数 `SPECDOJO_NODE_BIN` に設定します。mise では shims のディレクトリ（例: `~/.local/share/mise/shims`）です。

文書サイトのホスト側の番号は、本体スクリプトが次のように扱います。

- コンテナを作るとき、`SPECDOJO_DOCS_PORT` があればその番号を、無ければ 5173 から 5199 までで、待ち受けもほかのコンテナ（停止中を含む）の割り当ても無い最初の番号を使います。番号を固定した `devcontainer.json` では選びません。`ss` も `netstat` も使えず空きを調べられないときは、その旨を示して 5173 で続けます。
- tmux に入る前に、Docker が実際に公開している番号で、開く URL を示します。SSH で接続しているときは、作業端末の `~/.ssh/config` に足す `LocalForward` の行も示します。表示は、tmux を抜ける（`Ctrl-b d`）と読み返せます。
- 停止中のコンテナの番号が埋まっていて起動できないときは、理由と作り直しのコマンドを示して終わります。コンテナの削除と作り直しは自分で行います。

`LocalForward` を書き直さずに済むよう同じ番号を使い続けるときは、コンテナを作る前に、ラッパー（`~/bin/specdojo-tmux.sh`）の `export SPECDOJO_DOCS_PORT=5183` の行の `#` を外し、空いている番号にします。既存の project の切り替え方は、[[specdojo:environment-setup-guide|環境の準備ガイド]] の「文書サイトのホスト側の番号」を参照してください。

コンテナ内の作業ディレクトリはマウント情報から、実行ユーザーは `devcontainer.json` の `remoteUser` から自動で求めます。開発サーバなどのポートの転送は「入れ子のリモート接続でポート転送が届かない」を参照してください。

### 2.2. 生成した Dev Container をホストで実地確認する

この節は SpecDojo 本体のリポジトリの開発者向けです（利用リポジトリには `tools/e2e/` がありません）。Docker daemon と Dev Container CLI を利用できる Mac のホストで、次の E2E を実行できます。ホストとコンテナで `node_modules` を共有しているため `tsx` は使えません。スクリプトは Node の標準ライブラリだけを使っており、Node 22.18 以上（型を外して直接動かせる版）が必要です。

```bash
node tools/e2e/devcontainer-host-e2e.ts
```

このスクリプトは、手元のソースを npm tarball にし、新しい一時リポジトリで `specdojo init --yes --provider claude --devcontainer` と `devcontainer up` を実行します。作成したコンテナでは、利用者、`~/.local/bin` の所有者、tmux、Vim、Emacs、Claude Code CLI の配置を項目ごとに検査します。また、agent にホストの権限を渡さない前提を守るため、開発用コンテナに Docker CLI がないことも検査します。

通常は、検査の成否にかかわらず一時ディレクトリ、コンテナ、テスト用の名前付き volume、テストで新しく作られた container image を最後に削除します。失敗状態を調べる場合は `--keep` を付けて残し、表示された一時ディレクトリと Docker resource を調査後に手動で削除してください。

```bash
node tools/e2e/devcontainer-host-e2e.ts --keep
```

Docker または Dev Container CLI を利用できない場合、スクリプトは確認コマンドと Dev Container CLI の導入方法を表示し、終了コード 1 で終了します。Dev Container CLI は次のコマンドで導入できます。

```bash
npm install --global @devcontainers/cli
```

## 3. 構成例

```text
作業端末（任意の場所）
  └─ SSH（Tailscale などの到達手段）
       └─ 常時稼働ホスト
            └─ devcontainer
                 ├─ tmux セッション
                 │    └─ specdojo exec run（手動の実行）
                 └─ cron
                      └─ specdojo routine run --due（定期実行）
```

要点は、**手動の実行をコンテナ内の tmux セッションの中で開始する**ことです。SSH が切れても tmux のセッションは残り、再接続して同じ状態へ戻れます。本書の手順と配布スクリプトは、tmux をコンテナ内だけで動かす前提です。ホスト側の tmux からさらに入ると二重になるため、重ねないでください。

## 4. 切断と再接続

### 4.1. セッションへ入る

作業端末から、「ホストを経由してコンテナへ接続する」で用意したエイリアスで入ります。再接続も同じコマンドです。

```bash
ssh <host>-tmux
```

エディタの統合ターミナルなど、すでにコンテナの中にいる場合は、次のコマンドで同じセッションへ入ります。`-A` は「あれば attach、なければ作成」です。

```bash
tmux new-session -A -s specdojo
```

### 4.2. 実行はセッションの中で始める

コンテナ内の tmux セッションに入ってから実行します。

```bash
npx specdojo exec run --project <project-id> --register <PJR-XXXX> --worktree
```

エディタの統合ターミナルで直接実行すると、エディタの接続が切れた時点で終了する場合があります。長時間の実行は tmux の中で始めます。

### 4.3. 切断された実行の扱い

再接続しても、実行中だった処理が自動で再開されるわけではありません。

| 対象                                         | 再開方法                                                                            |
| -------------------------------------------- | ----------------------------------------------------------------------------------- |
| 登録簿の項目（`exec run --register`）        | `exec run --project <project-id> --register <PJR-XXXX> --worktree --resume`         |
| schedule のタスク（`--auto`・`--task` など） | `exec resume --project <project-id> --task <task-id>`                               |
| agent CLI の対話セッション                   | CLI ごとの再開機能（会話履歴は各 CLI が保持する）                                   |
| `routine`                                    | 次の起動時刻を待つか、`routine run --project <project-id> --id <id>` で明示実行する |

登録簿の項目と schedule のタスクは、worktree モードで実行していれば worktree と pipeline の状態が残ります。executor が完了していれば、reporter 段から再開できます。再開できる条件は [[specdojo:exec-operation-guide|exec運用ガイド]] の「中断・訂正・再実行」を参照してください。

### 4.4. セッションが消える場合

実行環境を作り直すとセッションも消えます。

| 操作                     | tmux セッション |
| ------------------------ | --------------- |
| SSH の切断・再接続       | 残る            |
| エディタの再接続         | 残る            |
| コンテナの再起動・再作成 | **消える**      |

コンテナを作り直す前に、実行中の処理がないことを確認します。定期実行の戻し方は「コンテナの再起動・再作成の後に戻す」を参照してください。

## 5. 定期実行

`routine` の CLI は常駐しないため、コンテナ内の cron から `routine run --due` を呼びます。コンテナが止まっている間は定期実行も止まります。取りこぼした実行枠（`missed_run`）と重複起動（`overlap`）の扱いは routine 定義で指定します。定義の書き方は [[specdojo:routine-operation-guide|routine運用ガイド]] を参照してください。

### 5.1. cron を登録する

cron を含む構成（`--cron`、または `--preset full`）で生成したコンテナの中で、一般利用者（`node`）のまま登録します。

1. 登録内容を `.devcontainer/specdojo-routine.crontab` として保存します。scaffold は生成しないため、手で作ります。`<親名>` と `<リポジトリ名>` は実際の名前に置き換えます。

   ```cron
   PATH=/home/node/.local/bin:/usr/local/bin:/usr/bin:/bin
   GIT_CONFIG_GLOBAL=/home/node/.config/git/config
   CLAUDE_CONFIG_DIR=/home/node/.claude

   0 * * * * cd /workspaces/<親名>/<リポジトリ名> && npx specdojo routine run --due >> logs/specdojo-routine.log 2>&1
   ```

   cron のジョブには端末の環境変数が渡りません。`npx` と agent の CLI が見つかる `PATH` と、`devcontainer.json` の `containerEnv` にある変数をここに書きます。`CLAUDE_CONFIG_DIR` は claude を使う場合だけ要ります。

2. 利用リポジトリの最上位でログの置き場を作り、登録して cron を起動します。`logs/` は `.gitignore` に加えます。`/var/log` は一般利用者では書き込めず、ログを開けないと `routine run` も起動しないため使いません。

   ```bash
   mkdir -p logs
   crontab .devcontainer/specdojo-routine.crontab
   sudo service cron start
   ```

この手順は利用者の crontab を使うため、実行ユーザーの欄がありません。`crontab <ファイル>` は既存の登録を置き換えるので、ほかの登録がある場合は同じファイルにまとめます。routine運用ガイドの「devcontainerでのcron設定」は、SpecDojo のリポジトリ自身が使う `/etc/cron.d` 形式（実行ユーザーの欄がある）の例です。両方には登録しないでください。

### 5.2. 動いていることを確かめる

```bash
# cron が動いているか
sudo service cron status

# 登録内容
crontab -l

# 今の時点で実行対象になる routine（実行も記録もしない）
npx specdojo routine run --due --dry-run

# 次の毎時 0 分を過ぎた後の出力（初回の実行前はファイルがない）
tail -n 100 logs/specdojo-routine.log
```

### 5.3. コンテナの再起動・再作成の後に戻す

生成した構成が cron を起動するのは、VS Code などがコンテナへ接続したとき（`postAttachCommand`）です。接続用の本体スクリプトが停止中のコンテナを `docker start` で起こした場合は、tmux に入れても cron は止まったままです。コンテナ内で次の操作をし、「動いていることを確かめる」の手順で確認します。

| 起きたこと       | コンテナ内で行う操作                                     |
| ---------------- | -------------------------------------------------------- |
| コンテナの再起動 | `sudo service cron start` を実行する                     |
| コンテナの再作成 | 登録も消えるため、「cron を登録する」の手順 2 をやり直す |

## 6. 既知の制限

### 6.1. 入れ子のリモート接続でポート転送が届かない

「作業端末 → SSH → ホスト → コンテナ」という入れ子構成では、エディタが動的に張るポート転送が作業端末まで届かないことがあります。エディタ側の転送機能は、エディタを起動している接続にのみ有効なためです。

対処として、コンテナのポートを `appPort` で公開し、SSH の local forwarding で転送します。次は、ホスト側の番号が 5173 のときの例です。

```text
# ~/.ssh/config
Host <host>-tmux
  LocalForward 5173 127.0.0.1:5173
```

`LocalForward` は 1 行につき 1 ポートを転送し、その設定を持つ SSH 接続にだけ有効です。`appPort` や `forwardPorts` に固定した番号がある場合、`ssh-config.sample` の `<host>-tmux` にはその行が入ります。文書サイトの番号を固定していない場合は行が入らないため、本体スクリプトが示す行を足し、接続し直します。後からポートを増やしたときは、公開したポートごとに 1 行ずつ手で追加します。この方式は SSH 接続が張られている間有効で、エディタの起動有無に依存しません。

### 6.2. 実行環境の起動に失敗する

SSH 経由の非対話シェル（`RemoteCommand` など）では、ログインシェルや対話端末で読み込まれる `~/.zshrc` などの `PATH` の設定が読み込まれず、Docker や起動用コマンドが見つからない場合があります。本体スクリプトは、最初に Docker を呼ぶ前に次の順序で実行ファイルを探します。

1. `SPECDOJO_DOCKER_BIN` が指定されていれば、そのディレクトリの `docker` を使用する。
2. 現在の `PATH` で探す。
3. ログインシェル（`"$SHELL" -lc`。`SHELL` が未設定なら `/bin/bash`）に `command -v docker` を問い合わせる。起動時のメッセージは無視し、実行できるファイルのパスだけを採る。
4. `/usr/local/bin`、`/opt/homebrew/bin`、`$HOME/.docker/bin`、`/Applications/Docker.app/Contents/Resources/bin`、`/snap/bin`、`/usr/bin` の順に探す。

見つかったディレクトリを `PATH` の先頭へ追加し、以降の Docker 呼び出しと `devcontainer up` に引き継ぎます。`SPECDOJO_DOCKER_BIN` に指定するのは実行ファイル自体ではなく、`docker` があるディレクトリです。明示指定が無効な場合は、ほかの場所に切り替えずエラーで停止します。SSH の接続先で、例えば次のように指定できます。

```bash
SPECDOJO_DOCKER_BIN=/opt/homebrew/bin bash .specdojo/host/devcontainer-tmux.sh /path/to/workspace
```

Docker が見つからない場合は、探索した場所と OS ごとの対処方法を標準エラーへ出して終了コード 1 で停止します。見つかっても `docker info` に失敗すれば、コンテナを探す前に同様に停止します。

| ホスト       | Docker が見つからないとき                                                          | `docker info` が失敗するとき                                               |
| ------------ | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| macOS        | Docker Desktop を導入する                                                          | Docker Desktop を起動し、Docker context を確認する                         |
| Windows WSL2 | Docker Desktop を起動し、対象ディストリビューションの WSL integration を有効にする | Docker Desktop の起動と WSL integration を確認する                         |
| Linux        | Docker Engine を導入する                                                           | docker サービスを起動し、`docker` グループへの所属を確認してログインし直す |

既存の workspace へ本体スクリプトの更新を反映するには、更新後の SpecDojo で `npx specdojo devcontainer host-script` を再実行します。ホスト側のラッパーはそのまま使えます。

コンテナ未作成時の Dev Container CLI の探索は、接続元から次を実行して確認します。

```bash
ssh <host> 'command -v devcontainer'
```

見つからない場合の `SPECDOJO_NODE_BIN` の設定は「ホストを経由してコンテナへ接続する」を参照してください。詳細な `PATH` を確認する場合は次を実行します。

```bash
ssh <host> 'printf "PATH=%s\n" "$PATH"; command -v node || true; command -v devcontainer || true'
```

### 6.3. コンテナ内の端末で ~/.local/bin の CLI が見つからない

現在の `devcontainer scaffold` は `remoteEnv` を出力するため、この節は v0.4.0 などの旧版で生成した環境向けです。旧版で生成した Dev Container 環境では、`devcontainer.json` に `remoteEnv` がないため、コンテナ作成後に開く端末や VS Code のターミナルで `~/.local/bin` が `PATH` に入らず、Claude Code などの CLI が見つからない場合があります。

既存の環境を修正するには、`.devcontainer/devcontainer.json` に `remoteEnv` を追加（または既存の `remoteEnv` に `PATH` を追加）し、コンテナをリビルドしてください。

```json
  "remoteEnv": {
    "PATH": "/home/node/.local/bin:${containerEnv:PATH}"
  }
```

コンテナ内の利用者が `node` 以外の場合は、`/home/<remoteUser>/.local/bin` に合わせてください。

### 6.4. クライアント切断時にコンテナが停止する

現在の `devcontainer scaffold` は `shutdownAction: "none"` を出力するため、この節も旧版向けです。以前のバージョンで生成した Dev Container 環境では、`devcontainer.json` に `shutdownAction` が指定されていないため、VS Code などのクライアントを切断した際にコンテナが自動的に停止し、コンテナ内で実行中の tmux セッションやバックグラウンド処理が中断することがあります。

既存の環境を修正するには、`.devcontainer/devcontainer.json` に `"shutdownAction": "none"` を追加してください。

```json
  "workspaceFolder": "/workspaces/<親名>/<リポジトリ名>",
  "shutdownAction": "none",
  "init": true,
```

設定の反映には Dev Container の再起動（VS Code で「Rebuild Container」または `devcontainer up`）を行ってください。なお、切断後もコンテナが停止しない実際の動作確認は、Docker daemon が稼働しているホスト環境（または Dev Container CLI が動作する実環境）で行う必要があります。

### 6.5. アタッチすると終了コード 127 で失敗する

VS Code の「Attach to Running Container」で接続すると、コマンドはリポジトリとは別のフォルダから実行されます。旧版で生成した `devcontainer.json` はスクリプトを相対パスで指定するため、`bash .devcontainer/kill-stale-vscode.sh` などが `No such file or directory`（終了コード 127）になります。接続自体はできています。

`.devcontainer/devcontainer.json` の `containerEnv` に `SPECDOJO_DEVCONTAINER_DIR` を足し、3 つのコマンドがこの環境変数を使うように直します。`<親名>` は `workspaceFolder` と同じ名前にします。

```json
  "containerEnv": {
    "SPECDOJO_DEVCONTAINER_DIR": "/workspaces/<親名>/${localWorkspaceFolderBasename}/.devcontainer"
  },
  "postCreateCommand": "bash \"$SPECDOJO_DEVCONTAINER_DIR/post-create.sh\"",
  "postStartCommand": "bash \"$SPECDOJO_DEVCONTAINER_DIR/post-start.sh\"",
  "postAttachCommand": "bash \"$SPECDOJO_DEVCONTAINER_DIR/kill-stale-vscode.sh\"",
```

`containerEnv` の既存の変数は残します。`postAttachCommand` が `ensure-cron.sh` も呼ぶ場合は、次のようにします。

```json
  "postAttachCommand": "bash \"$SPECDOJO_DEVCONTAINER_DIR/ensure-cron.sh\" && bash \"$SPECDOJO_DEVCONTAINER_DIR/kill-stale-vscode.sh\"",
```

あわせて `.devcontainer/post-create.sh` も新しい版にします。`WORKSPACE_DIR` を決める行を `WORKSPACE_DIR="$(dirname "$SCRIPT_DIR")"` に変え、`cp .devcontainer/...` の行があればコピー元を `"${SCRIPT_DIR}/..."` にします。

環境変数はコンテナを作るときに決まるため、直した後はコンテナをリビルドしてください。リビルドしないままだと、コマンドはスクリプトを見つけられません。

## 7. 運用上のセキュリティ

この構成は、常時稼働ホストを外部から到達可能にします。次を守ります。

- ネットワーク到達手段は認証付きのものを使う。SSH を公開する場合は鍵認証のみとし、パスワード認証を無効にする。
- API key、SSH 秘密鍵、tailnet 名などをターミナルの scrollback やコマンド履歴へ残さない。
- agent の認証状態は秘密情報として扱う。リポジトリや設定ファイルへ書かない。
- agent の権限を広げる指定（全ツール許可、権限確認の省略、完全アクセス）は通常運用で使わない。境界は worktree、保護設定、commit 許可リストで作る。詳細は [[specdojo:exec-config-guide|exec設定ガイド]] を参照してください。

常時稼働させる以上、ホスト自体の更新と監視は利用者の責任範囲です。

## 8. この構成を採らない選択

常時稼働ホストは必須ではありません。次の場合は不要です。

- `routine` を使わず、`exec run` を都度実行する
- 実行のたびに完了まで端末を開いたままにできる
- `register` だけを使い、agent 実行を行わない

`register` の起票・状態遷移・生成物の再構築はいずれも短時間で完了するため、この構成を前提としません。
