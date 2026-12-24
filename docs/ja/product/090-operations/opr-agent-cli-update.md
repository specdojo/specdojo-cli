---
specdojo:
  id: opr-agent-cli-update
  type: operations
  status: draft
  rulebook: specdojo:opr-rulebook
  based_on:
    - sysd-agent-settings
---

# 運用手順: 外部エージェントCLI更新

## 1. 概要（agent-cli-update）

devcontainer内のClaude Code、Codex、GitHub Copilot CLI、Antigravity CLI、OpenCodeを更新し、更新後の版と起動を確かめる手順である。実行中のコンテナだけの更新と、コンテナ再作成をともなう更新を分け、agentの実行中に版が変わることを防ぐ。

## 2. 手順適用範囲・前提

| 項目     | 内容                                                                                              |
| -------- | ------------------------------------------------------------------------------------------------- |
| 対象     | devcontainer内の上記5つのCLI                                                                      |
| 対象外   | Host Mac、接続元端末へのCLI導入・更新                                                             |
| 時間帯   | 定めない。事前条件を満たす時に行う                                                                |
| 必要権限 | devcontainer内の`sudo`、再作成時はHost Mac上のdevcontainer操作権限                                |
| 使用手段 | SSH、tmux、更新スクリプト、Dev Container CLI                                                      |
| 事前条件 | `specdojo exec run`、build、test、対話中agent CLIが停止していること                               |
| 参照環境 | [[tsd-home-mac-dev-server]]で定義したSSH・tmux・devcontainer構成                                  |
| 連絡先   | 障害は`PM`、変更の可否は`PO`。`opr-index`（未作成）の整備までの暫定で、「障害対応手順」の表に示す |

## 3. 日次/週次/月次点検手順

定期点検は本書の範囲外とし、更新要求または脆弱性対応時に本手順を起動する。

## 4. 障害対応手順（P1/P2…、切り分け、一次対応、復旧）

更新後に起動できない場合は、新規agent実行を停止し、「実行中devcontainerの更新」の表で導入元を確認する。実行中の会話やtaskを更新途中から再開しない。

`opr-index`（未作成）を整備するまで、優先度・連絡先・判断者は次の暫定の表に従う。連絡先と判断者は[[prj-0001:pm-raci|RACI]]の「判断・プロセス別 RACI」で、課題の管理と変更要求の採否に`A`を持つRoleとする。初動目標の時間は未定とする。

| 優先度 | 状態                                                   | 一次対応                                         | 連絡先と判断者                                          |
| ------ | ------------------------------------------------------ | ------------------------------------------------ | ------------------------------------------------------- |
| P1     | 使用するCLIがすべて起動せず、agentの作業を続けられない | 新規agent実行を止めたまま、下の手順で1つずつ戻す | `PM`。作業の停止・再開と着手順を判断する                |
| P2     | 一部のCLIだけが起動しない                              | 該当のCLIを下の手順で戻す                        | `PM`。起動するCLIで作業を再開するかと、着手順を判断する |

どちらも登録簿に`issue`として記録する。導入scriptや設定の変更が要るときは、案を`change-request`として起票し、`PO`が可否を判断する。

- 1つのCLIだけが起動しない: 導入元の手段で入れ直す。
- 最新版そのものの不具合: 作成時の導入は最新版を取るため、コンテナ再作成では前の版へ戻らない。次の表で、記録した更新前の版を指定して入れ直し、直るまで再作成しない。
- Copilot CLIのFeature更新で壊れた: `devcontainer-lock.json`の差分を取り消して再作成する。

`<version>`は、実施記録の更新前の版（例: `1.2.3`）に置き換える。

| CLI                | 前の版へ戻す操作                                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude Code        | `curl -fsSL https://claude.ai/install.sh \| bash -s <version>`                                                                                                            |
| Codex              | `curl -fsSL https://chatgpt.com/codex/install.sh \| CODEX_NON_INTERACTIVE=1 sh -s -- --release <version>`。npmで入れた場合は`sudo npm install -g @openai/codex@<version>` |
| GitHub Copilot CLI | `curl -fsSL https://gh.io/copilot-install \| sudo VERSION="v<version>" bash`                                                                                              |
| Antigravity CLI    | 公式インストーラーに版の指定がなく、戻せない（2026-12-22確認）。修正版が出るまで、ほかのproviderのagentを使う                                                             |
| OpenCode           | `sudo npm install -g opencode-ai@<version>`                                                                                                                               |

戻した後は「実行中devcontainerの更新」の「版の確認」で、指定した版が表示され起動できることを確かめる。Claude Codeは起動時に自動更新するため、直るまで環境変数`DISABLE_AUTOUPDATER=1`を付けて起動する。

## 5. アラート対応手順（確認→暫定対応→恒久対応）

自動アラートは設けない。CLIの起動失敗、認証失敗、version不一致を検知した場合は、provider別システム設計と公式リリース情報を確認し、設定変更が必要なら別の変更としてレビューする。

## 6. バックアップ確認・リストア手順（演習含む）

認証、設定、会話履歴はnamed volumeに保持する。更新時も復旧時もvolumeを削除しない。保存先は[[tsd-home-mac-dev-server]]の「設定と認証情報の保存先」を参照する。

## 7. バッチ再実行・失敗時対応

本書の範囲外。更新は手動で行い、定期バッチを持たないため。

## 8. 運用変更作業（設定変更・デプロイ・ロールバック）

### 8.1. 実行中devcontainerの更新

| CLI                | 導入元（コンテナ作成時）                         | 更新コマンド       | 版の確認             |
| ------------------ | ------------------------------------------------ | ------------------ | -------------------- |
| Claude Code        | 公式インストーラー                               | `claude update`    | `claude --version`   |
| Codex              | 公式インストーラー（失敗時だけnpm）              | `codex update`     | `codex --version`    |
| GitHub Copilot CLI | Dev Container Feature                            | `copilot update`   | `copilot --version`  |
| Antigravity CLI    | 公式インストーラー                               | `agy update`       | `agy --version`      |
| OpenCode           | npm global install（自動更新は環境変数で無効化） | `opencode upgrade` | `opencode --version` |

1. 接続元端末から`ssh home-mbp-tmux`でtmux sessionへ入る。
2. repositoryのルートで、5つをまとめて更新する。1つだけ更新する場合は表の更新コマンドを使う。

   ```bash
   npm --prefix ../specdojo-cli run update:agents
   ```

3. 最後に出る表で、更新前後の版と状態を確認して記録する。1つが失敗しても残りは続行し、失敗があれば終了コードは1になる。

合格条件は、終了コードが0で`FAILED`がなく、表の「版の確認」が使用する全CLIで成功することである。`not installed`は未導入を示すので、使用するCLIなら導入元の手段で入れる。

### 8.2. コンテナ再作成後も維持する更新

再作成すると、8.1で更新した実行ファイルは引き継がれない。`.devcontainer/post-create.sh`がClaude Code、Codex、Antigravity CLI、OpenCodeの最新版を入れ直し、Copilot CLIはFeatureが入れる。lockfileが固定するのはFeatureの版だけである。CLIを特定の版に固定するには導入scriptの変更が必要なので、別の変更としてレビューする。

1. Host Macへ接続してrepositoryへ移動する。

   ```bash
   ssh -t home-mbp
   cd ~/workspaces/specdojo-workspace/specdojo-specdojo
   ```

2. Feature更新対象を確認し、lockfileを更新する。

   ```bash
   devcontainer outdated --workspace-folder .
   devcontainer upgrade --workspace-folder .
   ```

3. `.devcontainer/devcontainer-lock.json`の差分をレビューする。
4. 実行中処理がないことを再確認し、コンテナを再作成する。tmux sessionは終了するが、named volumeは残る。

   ```bash
   devcontainer up --workspace-folder . --remove-existing-container
   ```

5. tmux sessionへ入り直し、8.1の「版の確認」を全CLIで行う。全CLIが起動し、再認証を求められなければ合格とする。

## 9. アカウント付与/剥奪手順

本書の範囲外。更新を理由に再認証や認証情報の再発行を行わない。

## 10. 問い合わせ一次対応手順（テンプレ・ナレッジ）

更新失敗時は、対象CLI、更新前後version、更新方式（8.1または8.2）、エラー概要を記録し、provider別システム設計の公式仕様参照から切り分ける。

## 11. 証跡（ログ、チケット、チェックリスト、実施記録）

保管期間と参照権限は、保存先のrepositoryの履歴と権限に従う。認証情報は記録しない。

| 証跡     | 保存先                         | 最低限残す内容                               |
| -------- | ------------------------------ | -------------------------------------------- |
| 更新差分 | Git commit / PR                | commit SHA、lockfile・導入script・設定の差分 |
| 実施記録 | 対応する登録項目または変更記録 | 項目ID、実施日時、実施者、対象CLI、更新方式  |
| 検証結果 | 実施記録                       | 対象CLIの更新前後の版、合格条件の判定        |
| 障害記録 | 登録項目                       | 項目ID、エラー概要、停止範囲、復旧内容       |

## 12. 関連ドキュメント導線（`opd` 参照、`mip` / `otp` / `cop` 連携）

| 種別         | ドキュメント                           | 目的                             |
| ------------ | -------------------------------------- | -------------------------------- |
| システム設計 | [[sysd-agent-settings]]                | agent実行共通設計への入口        |
| provider設計 | [[sysd-claude-agent-settings]]         | Claude Codeの設定・公式仕様      |
| provider設計 | [[sysd-codex-agent-settings]]          | Codexの設定・公式仕様            |
| provider設計 | [[sysd-github-copilot-agent-settings]] | Copilot CLIの設定・公式仕様      |
| provider設計 | [[sysd-antigravity-agent-settings]]    | Antigravity CLIの設定・公式仕様  |
| provider設計 | [[sysd-opencode-agent-settings]]       | OpenCodeの設定・公式仕様         |
| 技術スタック | [[tsd-home-mac-dev-server]]            | SSH・tmux・devcontainer構成      |
| 運用方針     | `opd-index`                            | （未作成。運用方針整備時に接続） |
