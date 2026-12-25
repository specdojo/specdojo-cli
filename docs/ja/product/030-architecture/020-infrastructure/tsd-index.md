---
specdojo:
  id: tsd-index
  type: architecture
  status: draft
  rulebook: specdojo:tsd-index-rulebook
---

# SpecDojo 技術スタック定義

SpecDojo が採用する技術の一覧。各技術の担当責務を明示し、設計・実装・運用における前提条件として扱う。採用技術と責務を一か所で確かめられるようにし、技術の調べ直しと重複した導入を減らして、[[prj-0001:prj-overview|プロジェクト概要]] の「低コストな実現」（`BV-02`）と「無理のない継続」（`BV-03`）を支える。

## 1. 技術スタック一覧

| 区分                 | 採用技術                               | 版・正本                 | 適用範囲       | 担当責務                                                                 |
| -------------------- | -------------------------------------- | ------------------------ | -------------- | ------------------------------------------------------------------------ |
| 言語                 | TypeScript                             | 6.x（CLI）               | 必須           | CLI・ドキュメント生成ツールの実装言語                                    |
| ランタイム           | Node.js                                | 22.17 以上（CLI）        | 必須           | CLI の実行環境（開発と CI は 24.x）                                      |
| CLI フレームワーク   | Commander.js                           | 15.x（CLI）              | 必須           | コマンドライン引数解析・サブコマンド管理                                 |
| YAML 処理            | js-yaml                                | 5.x（CLI）               | 必須           | スケジュール定義・設定ファイルの読み書き                                 |
| 環境変数管理         | dotenv                                 | 18.x（CLI）              | 必須           | ローカル開発設定（プロジェクトパス等）の読み込み                         |
| スキーマ検証         | AJV（JSON Schema Draft 2020）          | 8.x（CLI）               | 必須           | YAML / JSON のスキーマバリデーション                                     |
| テスト               | Vitest                                 | 5.x（CLI）               | 開発           | 単体・統合・文書のテスト                                                 |
| 開発コンテナ         | Docker + Dev Container                 | 開発コンテナ             | 開発           | CLI・agent CLI・検査を動かす共通の開発環境                               |
| 静的解析             | ESLint + typescript-eslint             | 10.x（lock）/ 8.x（CLI） | 開発           | TypeScript の規約チェック                                                |
| Markdown lint        | markdownlint-cli                       | 0.50.x（CLI）            | 開発           | Markdown 記法・フォーマット規約チェック                                  |
| Frontmatter 検証     | remark + remark-lint                   | 15.x / 10.x（lint）      | 開発           | Frontmatter スキーマ整合性チェック                                       |
| コードフォーマット   | Prettier                               | 3.x（CLI）               | 開発           | Markdown・TypeScript のフォーマット統一                                  |
| ドキュメントサイト   | VitePress                              | 1.x（site）              | 文書サイト     | 仕様書・設計書の HTML ドキュメントビルド・配信                           |
| 図解生成             | Mermaid CLI、D2                        | 12.x（site）、導入元     | 文書サイト     | Mermaid・D2 記法の SVG 変換                                              |
| Git フック           | lefthook                               | 2.x（CLI）               | 開発           | `pre-commit` / `pre-push` フック管理                                     |
| コミット規約         | commitlint（conventional commits）     | 21.x（CLI）              | 開発           | コミットメッセージの規約チェック                                         |
| AI エージェント実行  | 5 つの agent CLI（「補足」に示す）     | 固定しない               | 使うものを選択 | ドキュメント作成・コード生成の AI エージェント実行                       |
| 自宅開発サーバ       | MacBook Pro + Tailscale + Amphetamine  | 固定しない               | 任意           | ローカル LLM とリモート開発の常時起動ホスト                              |
| ローカル LLM         | Ollama                                 | 固定しない               | 任意           | Host Mac 上でのローカル LLM 実行の基盤                                   |
| ローカル LLM（並列） | oMLX                                   | 固定しない               | 試行だけ       | Host Mac 上で 1 つのモデルを複数の agent から並列に使うローカル LLM 実行 |
| ソースコード管理     | GitHub                                 | サービス                 | 必須           | リポジトリ管理・GitHub Actions による CI/CD                              |
| 文書サイトの公開     | onamae.com + Cloudflare + GitHub Pages | サービス                 | 文書サイト     | `specdojo.org` の登録・DNS と公開の入口・2 つの文書サイトの origin       |
| パッケージ配信       | npm (npmjs.com)                        | サービス                 | 必須           | CLI・文書サイト・lint・更新の道具の 4 つのパッケージの公開・配布         |

「版・正本」の括弧は、版の範囲を決めるファイルを示す。npm の依存の解決済みの版と `license` は `package-lock.json` を正とする。npm の依存でない技術（D2、Ollama、oMLX、agent CLI、Tailscale など）の利用条件は、各提供元の公式の表示で確かめる。

- CLI: `package.json`
- lock: `package-lock.json`。ESLint は直接の依存に書かず、typescript-eslint の peer 依存として入る。
- 開発コンテナ: specdojo-specdojo の `.devcontainer/`。ベースのイメージは `Dockerfile`、Feature の版は `devcontainer-lock.json` で決める。
- lint: `packages/docs-lint/package.json`
- site: `packages/docs-site/package.json`
- 導入元: D2 の版は `.devcontainer/install-d2.sh` で固定する。

## 2. 補足

- Ollama の詳細（モデル定義・チューニング）は [[tsd-ollama]]、opencode からの接続は [[tsd-ollama-opencode]] を参照。
- oMLX の詳細（モデル定義・並列実行）は [[tsd-omlx]]、opencode からの接続は [[tsd-omlx-opencode]] を参照。
- 選定理由は登録簿の `decision` の項目に残す。ローカル LLM の基盤を Ollama とした理由は [[prj-0001:pjr-0zas-local-llm-consolidation]] を、TypeScript と Node.js・AJV・VitePress・GitHub・複数の agent CLI への対応の理由は [[prj-0001:pjr-7qx9-main-technology-selection-reasons]] を参照。残りの技術には選定理由の記録がないものがあり、それらについて一覧は今の採用の事実だけを示す。
- 自宅 MacBook Pro を常時起動の開発サーバとして使う初期設定は [[tsd-home-mac-dev-server]]、tmux と SpecDojo の日常運用は [[tsd-home-mac-dev-server-usage]] を参照。
- agent CLI は Claude Code、Codex、GitHub Copilot CLI、Antigravity CLI、OpenCode から選ぶ。設定は [[sysd-agent-settings]]、更新は [[opr-agent-cli-update]] を参照。
- docs.specdojo.org と projects.specdojo.org を公開する基盤（onamae.com・Cloudflare・GitHub Pages）の構成と初期の準備は [[tsd-docs-site-hosting]] を参照。
- CI で流すテストと検査は `.github/workflows/ci.yml`、commit の時の検査（Markdown lint・整形・コミット規約など）は `lefthook.yml`、個別のコマンドは `package.json` の `scripts` を正とする。
- VitePress と Mermaid CLI は `@specdojo/docs-site` が所有する。`specdojo` CLI はこのパッケージを
  optional dependency にせず、文書サイトを構築する環境だけが明示導入する。
- 採用技術の追加・廃止、または版の範囲の変更は、依存定義の変更と同じ変更で本表へ反映する。
