---
specdojo:
  id: tsd-home-mac-dev-server-usage
  type: architecture
  status: draft
  rulebook: specdojo:tsd-rulebook
  part_of:
    - tsd-index
  based_on:
    - tsd-home-mac-dev-server
    - sysd-agent-settings
    - sysd-opencode-agent-settings
    - sysd-claude-agent-settings
    - sysd-codex-agent-settings
    - sysd-github-copilot-agent-settings
    - sysd-antigravity-agent-settings
---

# 自宅 MacBook Pro 開発サーバ運用ガイド

[[tsd-home-mac-dev-server|自宅 MacBook Pro 開発サーバ技術スタック定義]] で構築した接続基盤を使い、devcontainer 内で tmux、SpecDojo、agent CLI を運用するための手順を定義する。長時間の処理を devcontainer 内の tmux に置くのは、SSH や VS Code の切断で処理を失わず、どの端末からも同じ作業へ戻るためである。

## 1. 前提と責務

本書は日常の接続、切断復帰、長時間実行、SpecDojo agent 実行を対象とする。Tailscale、Remote Login、SSH、VS Code Remote SSH、devcontainer の初期設定は、先に [[tsd-home-mac-dev-server|自宅 MacBook Pro 開発サーバ技術スタック定義]] の「セットアップ」を完了する。採用技術・版・ライセンスの確認先とテスト・CI の正本は [[tsd-index]] に従い、本書では再掲しない。

| 場所         | tmux session | 使い道                                                                                    |
| ------------ | ------------ | ----------------------------------------------------------------------------------------- |
| devcontainer | `specdojo`   | 編集、build、test、SpecDojo、agent CLI。長時間の処理も必ずここで動かす                    |
| Host Mac     | `host-mac`   | Docker Desktop、Tailscale、Ollama の状態の確認だけ。SpecDojo の編集・test・実行は行わない |

本書では、開発サーバにする自宅の MacBook Pro を「Host Mac」、手元で操作する端末を「接続元端末」と呼ぶ。

## 2. 接続と再接続

### 2.1. VS Code 接続断後の再接続

Host Mac、Docker Desktop、devcontainer が動作している間は、VS Code の Remote SSH を再接続して同じワークスペースを開ける。`shutdownAction: "none"` により、VS Code の切断だけで devcontainer は停止しない。ただし、再接続によって切断時のコマンドや agent の応答が自動で再実行・再開されるわけではない。

VS Code terminal の persistent session は再接続を補助するが、長時間の build、test、agent 実行の完了を保証しない。これらは tmux 内で実行し、再接続後は次で同じ session に戻る。

```bash
tmux new-session -A -s specdojo
```

Claude Code、Codex、GitHub Copilot CLI の会話履歴はそれぞれの CLI が保存する。進行中の応答が切断された場合は、再接続後に必要に応じて Claude Code は `claude --continue` または `claude --resume`、Codex は `codex resume --last`、Copilot CLI は VS Code の Copilot Chat の Sessions view から `Resume in Terminal` を使って明示的に再開する。VS Code 拡張のチャット履歴の復元は拡張ごとに異なり、進行中の応答の自動再開は前提にしない。

## 3. tmux

tmux の導入、`.tmux.conf`、Host Mac の helper、SSH alias は、[[tsd-home-mac-dev-server|初期設定文書]] の「tmux の導入と初期設定」で設定する。

devcontainer の terminal で、標準の session を作成または attach する。

```bash
tmux new-session -A -s specdojo
```

`-A` は同名の session があれば attach し、なければ新規作成する。そのため、再接続時も同じコマンドを使える。

セッション一覧を見る。

```bash
tmux ls
```

`specdojo exec run --auto --loop` は、この session の中で実行する。

```bash
specdojo exec run --auto --loop --parallel 3
```

`home-mbp-tmux` は devcontainer 内の tmux 専用の alias であり、Host Mac 側の `host-mac` には使わない。`host-mac` への接続は「リモートからローカルの tmux に接続し、その後 devcontainer 内 tmux に接続する」に示す。

## 4. tmux の利用ユースケース

以下では「ローカル」を Host Mac を直接操作する状態、「リモート」を Tailscale 経由で接続元端末から接続する状態として区別する。

tmux を detach するときは、session 内で `Ctrl-b`、続けて `d` を入力する。SSH や VS Code の terminal をそのまま閉じても session は残るが、長時間実行を意図して離席する前には明示的に detach する。複数の端末から同じ session に同時 attach することもできるが、同じ shell と pane を共有するため、通常は先の端末で detach してから引き継ぐ。

### 4.1. リモートから devcontainer 内 tmux に接続し、切断後に再接続する

外出先などのリモート端末から長時間の build、test、`specdojo exec run` を開始し、ネットワーク切断や端末の移動後に同じ作業へ戻るケースである。

1. 接続元端末を Tailscale に接続し、devcontainer 内 tmux 専用 alias で Host Mac へ入る。

   ```bash
   ssh home-mbp-tmux
   ```

   alias を設定していない場合は、同等の helper を明示して実行する。

   ```bash
   ssh -t home-mbp ~/bin/specdojo-tmux
   ```

2. helper は、停止中の devcontainer があれば起動し、なければ作成して、container 内で `tmux new-session -A -s specdojo` を実行する。既存 session がある場合はそのまま attach されるため、必要なコマンドを開始または状態を確認する。

   ```bash
   specdojo exec run --auto --loop --parallel 3
   ```

3. 離席前は `Ctrl-b`、`d` で detach してから SSH を終了する。通信が不意に切れた場合も tmux session とその中のプロセスは devcontainer 内に残る。
4. 再接続後、同じ `ssh home-mbp-tmux` を実行する。helper が既存の `specdojo` session に attach するため、実行中の出力、終了結果、ログを確認できる。進行中だった対話型 agent 応答そのものが自動再開するわけではないため、必要に応じて各 CLI の resume 機能を使う。

### 4.2. ローカルで devcontainer の tmux に接続し、その後リモートから再接続する

Host Mac の前で作業を開始し、外出後に別端末から同じ session を引き継ぐケースである。

1. Host Mac 上で VS Code から対象リポジトリを開き、`Dev Containers: Reopen in Container` を実行する。
2. VS Code の devcontainer terminal で session を作成または attach する。

   ```bash
   tmux new-session -A -s specdojo
   ```

3. build、test、agent 実行などを開始する。リモートへ引き継ぐ前に `Ctrl-b`、`d` で session を detach する。devcontainer の再作成や Docker Desktop の再起動をしない限り、session は残る。
4. リモート端末を Tailscale に接続し、`ssh home-mbp-tmux` を実行する。helper が同じ devcontainer を見つけ、既存の `specdojo` session に attach する。
5. リモート側で作業を終えたら、同様に detach する。Host Mac に戻った後は、devcontainer terminal で `tmux new-session -A -s specdojo` を実行すれば再び同じ session に戻れる。

### 4.3. リモートからローカルの tmux に接続し、その後 devcontainer 内 tmux に接続する

Docker Desktop、Tailscale、Ollama など Host Mac 側の状態を調べてから、実際の SpecDojo 作業を devcontainer で行うケースである。この経路では Host Mac 側と devcontainer 側で別々の tmux session を使う。

1. リモート端末から Host Mac 側の運用確認用 session へ接続する。

   ```bash
   ssh -t home-mbp
   tmux new-session -A -s host-mac
   ```

2. `host-mac` session で Docker Desktop や Tailscale の状態を確認する。

   ```bash
   docker info
   tailscale status
   ```

3. Host Mac 側の確認が済んだら、`host-mac` session の shell から helper を直接実行する。

   ```bash
   ~/bin/specdojo-tmux
   ```

4. helper は devcontainer を起動済みならその container を使い、停止中なら起動してから `specdojo` session に attach する。これは Host Mac 側の `host-mac` tmux の pane 内に devcontainer 側の `specdojo` tmux を attach する二段構成になる。
5. devcontainer 側の作業を離れるときは、`Ctrl-b` を 2 回続けて入力してから `d` を入力し、内側の `specdojo` session を detach して `host-mac` の shell へ戻る。1 回目の `Ctrl-b` は外側の tmux が受け取り、2 回目で内側へ渡るためである。続けて `Ctrl-b`、`d` で外側の `host-mac` session を detach し、SSH を終了する。SSH が不意に切れた場合も両方の session は残る。

Host Mac 上の `host-mac` と devcontainer 内の `specdojo` は実行場所もファイルシステムも異なる。`host-mac` に attach したまま `tmux attach -t specdojo` を実行しても devcontainer 側の session には到達できないため、必ず `~/bin/specdojo-tmux` を経由する。

### 4.4. tmux で VitePress 開発サーバを継続実行する

`.devcontainer/devcontainer.json` は、開発サーバの固定ポートを `appPort` で公開している。

| ポート | 用途                                        | 起動例                                      |
| ------ | ------------------------------------------- | ------------------------------------------- |
| 5173   | VitePress（文書サイト）                     | `../specdojo-cli` で `npm run docs:dev`     |
| 4321   | Astro（`specdojo-lp` のランディングページ） | `../specdojo-lp` で `npm run dev -- --host` |

`appPort` は Docker レベルでコンテナ起動時に固定的にポートを公開するため、コマンドを起動した terminal の種類（devcontainer 内 tmux か VS Code 統合 terminal か）に依存しない。初回適用時または設定変更後は VS Code で Dev Container を rebuild する。rebuild すると devcontainer 内の tmux session と実行中の処理は失われるため、先に処理の終了を確認する。

devcontainer 内の tmux session で開発サーバを起動する。

```bash
tmux new-session -A -s specdojo
npm --prefix ../specdojo-cli run docs:dev
```

`docs:dev` は `0.0.0.0:5173` で待ち受ける。

Host Mac 自身のブラウザからは、そのまま次で確認できる。

```text
http://localhost:5173
```

接続元端末（Windows / 別 Mac）から使う場合は、VS Code の Ports パネルによる自動転送（`forwardPorts`）ではなく、SSH local forwarding を使う。Remote SSH 越しに Dev Container を開くネスト構成では、VS Code 主導のポート転送は接続元 VS Code の起動有無に転送が依存し、複数クライアントから同じ devcontainer へ接続すると Host Mac 側のセッションが再接続される問題があるため使用しない。

`LocalForward` はその設定を持つ SSH 接続自体にだけ有効なため、tmux から `docs:dev` を使う運用では、通常のログイン接続 `Host home-mbp` ではなく、[[tsd-home-mac-dev-server|初期設定文書]] で作る tmux 接続用エイリアス（`Host home-mbp-tmux`）へ追加する。

```ssh-config
Host home-mbp-tmux
  HostName home-mbp
  User <mac-login-user>
  ForwardAgent no
  RequestTTY force
  RemoteCommand ~/bin/specdojo-tmux
  LocalForward 5173 127.0.0.1:5173
  LocalForward 4321 127.0.0.1:4321
```

`LocalForward` は 1 行につき 1 ポートだけを転送する。`appPort` へポートを追加したときは、同じポートの `LocalForward` もこのエイリアスへ追加する。追加していないポートは、Host Mac 自身のブラウザからは開けても、接続元端末からは開けない。設定の変更は次の SSH 接続から反映されるため、接続し直す。

新しく SSH 接続した後、接続元端末のブラウザから確認する。

```text
http://localhost:5173
```

SSH local forwarding は VS Code の起動と独立して機能するため、接続元端末で VS Code を起動していなくても、SSH 接続が張られている間はアクセスできる。

## 5. SpecDojo agent 実行

devcontainer 内の `specdojo` session で開始する。`--loop` を付けなければ、今動かせるタスクを処理して終わる。

```bash
specdojo exec run --auto --parallel 3
```

agent の責務分担、`.specdojo/agent-members.yaml`、実行コマンド、モデル、認証、権限は次を正本とする。認証状態は devcontainer の named volume に保存し、API key や token をリポジトリや設定ファイルに記載しない。

- [[sysd-agent-settings|エージェント共通設定]]
- [[sysd-opencode-agent-settings|OpenCode エージェント設定]]
- [[sysd-claude-agent-settings|Claude Code エージェント設定]]
- [[sysd-codex-agent-settings|Codex エージェント設定]]
- [[sysd-github-copilot-agent-settings|GitHub Copilot エージェント設定]]
- [[sysd-antigravity-agent-settings|Antigravity エージェント設定]]
- [[tsd-ollama|Ollama 構成]]

## 6. 動作確認

初期設定の後と、Host Mac・devcontainer・接続元端末の構成を変えた後に、上から順に確かめる。前の行が期待結果にならないときは次へ進まない。

| 確認対象            | 実行場所と操作                                                                                                               | 期待結果                                                                 | 違う場合の確認先                                 |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------ |
| helper での接続     | 接続元端末で `ssh home-mbp-tmux`                                                                                             | devcontainer 内の `specdojo` session に入る                              | tmux helper による devcontainer 起動に失敗する   |
| 切断後の処理の継続  | session で `for i in $(seq 60); do date; sleep 5; done` を始めて SSH の terminal を閉じ、1 分後に `ssh home-mbp-tmux` を実行 | 同じ session に戻り、切断中の時刻も途切れずに出ている                    | tmux session に戻れない                          |
| 文書サイトへの到達  | session で `docs:dev` を起動し、接続元端末のブラウザで `http://localhost:5173` を開く                                        | 文書サイトが表示される                                                   | tmux で VitePress 開発サーバを継続実行する       |
| agent CLI の認証    | session で、使う agent CLI を起動する                                                                                        | ログインを求められない                                                   | agent CLI の認証が毎回消える                     |
| SpecDojo の実行準備 | session で `specdojo exec run --project <project-id> --auto --dry-run`                                                       | エラーなく終わり、動かせるタスクがあれば対象が表示される（実行はしない） | [[sysd-agent-settings]] の割り当てと起動コマンド |

「違う場合の確認先」は、リンクを除き本書の節の名前である。この表の通しの確認は、実施した環境と日付の記録がない。

## 7. 運用時のトラブルシュート

### 7.1. tmux helper による devcontainer 起動に失敗する

`ssh home-mbp-tmux` による自動起動が失敗する場合は、Host Mac で `devcontainer --version` と `docker info` を確認する。どちらかが失敗する場合は、それぞれ Dev Container CLI の導入または Docker Desktop の起動を先に行う。

通常 terminal では `devcontainer --version` が成功するのに helper からは CLI が見つからない場合は、通常 terminal で `dirname "$(command -v devcontainer)"` を実行し、`~/bin/specdojo-tmux` の `exec` の前に `export SPECDOJO_NODE_BIN="<表示されたディレクトリ>"` を足す。Node.js も同じディレクトリにあることを確認する。

`Workspace directory not found` または `devcontainer.json was not found` と表示された場合は、`workspace_dir` をリポジトリの配置先に合わせる。

### 7.2. tmux session に戻れない

devcontainer を再作成した場合、コンテナ内の tmux session は消える。VS Code の再接続だけであれば session は残るが、container rebuild / recreate / Docker restart では残らない。

まず session 一覧を確認する。

```bash
tmux ls
```

session がない場合は新しく作る。

```bash
tmux new -s specdojo
```

### 7.3. agent CLI の認証が毎回消える

設定・認証情報の保存先と named volume の完全な一覧は、[[tsd-home-mac-dev-server|自宅 MacBook Pro 開発サーバ技術スタック定義]] の「設定と認証情報の保存先」を正本とする。`.devcontainer/devcontainer.json` の `mounts` が正本どおりか確認し、対象 volume を削除していないか調べる。OpenCode の API key は `specdojo-opencode-data` に mount した `/home/node/.local/share/opencode/auth.json` に保存される。

volume が存在するのに認証が消える場合は、CLI が正本と異なる保存先を使っていないか確認する。volume を削除した場合だけ対象 CLI で再ログインし、API key や token はリポジトリへ保存しない。

## 8. 運用上のセキュリティ

API key、SSH 秘密鍵、個人の tailnet 名を tmux pane の scrollback やコマンド履歴へ残さない。devcontainer の named volume に保存される CLI 認証状態を秘密情報として扱う。

Copilot CLI の `--allow-all-tools`、Claude Code の bypass 系権限、OpenCode の `--dangerously-skip-permissions`、Codex の `danger-full-access` は通常運用で使わない。agent の `git push`、破壊的削除、秘密情報読み取りは、個別設定の deny 方針と実行 plan の両方で禁止する。ネットワーク公開、SSH、Host Mac の基盤設定に関するセキュリティ方針は、[[tsd-home-mac-dev-server|自宅 MacBook Pro 開発サーバ技術スタック定義]] の「セキュリティ方針」を正本とする。
