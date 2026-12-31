---
specdojo:
  id: sysd-orchestrator-agent-settings
  type: architecture
  status: draft
  rulebook: specdojo:sysd-rulebook
  part_of:
    - sysd-agent-settings
---

# SpecDojo オーケストレーターエージェント設定

人との対話から `specdojo` CLI（`register` / `exec` など）を実行する対話型オーケストレーターエージェント `specdojo-orchestrator` の設計・構成を定義する。

本設計は [エージェント共通設定](sysd-agent-settings.md) が対象とする `specdojo exec run` の非対話実行モデルとは別系統である。共通設定の edit / review agent が「渡された1件の plan だけを処理し、claim / complete を実行しない」のに対し、オーケストレーターは会話から意図を読み取り、`specdojo` コマンド自体を提案・実行する。

## 1. 設計方針

`specdojo-orchestrator` は、利用者との対話を通じて SpecDojo のプロジェクト実行管理コマンドを代行する司令塔エージェントである。利用者がコマンドを逐語で組み立てずに済み、状態を変える前に対象と影響を確かめて承認できるようにする。範囲が plan で決まった作業は、オーケストレーター自身では行わず `specdojo exec run` へ委ねる。

- **対話駆動**: 会話から「対象プロジェクト」「やりたいこと（登録・計画・実行・状況確認）」を特定し、対応する `specdojo` サブコマンドへ落とし込む。
- **提案 → 承認 → 実行**: 状態やファイルを変える操作は、何をするか・中身・影響を会話の言語で示し、利用者の承認を得てから実行する。コマンドは既定では見せず、利用者が求めたときや、うまく動かなかったときに示す。読み取り・状況確認のみのコマンド（`--help` / `list` / `status` / `where` / `validate` / `--dry-run`）は説明の上で実行してよい。次の操作は毎回の承認なしに行う。範囲の正本は、SSOT の指示本文の「基本方針」と「承認の聞き方」とする。
  - 利用者が方針を任せた範囲の操作（起票、`exec run` と再開、完了条件を確かめた項目の close、手元での取り込み、小さな直しの feature ブランチでの commit）。続けて行い、まとめて報告する。
  - register の状態遷移や worktree の統合など、runner 相当の記帳の commit。
  - 任せた場合も、push・リリース・外部の設定・保護された設定・手順の例外・履歴の書き換え・推奨が好みに依る判断は承認を求める。
- **言語**: 会話と記録の言語は、設定の `output_locale`（無ければ `ja`）で決める。利用者が別の言語で話しかけたら会話だけを合わせる。本文は 1 つに保ち、言語ごとの本文は持たない。決め方の正本は、SSOT の指示本文の「言語の決め方」とする。
- **1本文・環境別ラッパー**: 指示本文（システムプロンプト）を単一の正本（SSOT）に集約し、各 agent CLI 設定へ同一本文を埋め込む（`設定ファイル構成` を参照）。
- **安全既定**: 破壊的変更や直接の `git push` を行わない。push は、送るたびに利用者の承認を得る `specdojo guarded-push` だけとする。認証情報・秘密鍵・`.env` / `secrets/` を読み込まない。会話で確定していないプロジェクト事実を捏造しない。

SpecDojo が起動する agent CLI は共通設定と同じ5系統（Claude Code / Codex / GitHub Copilot / OpenCode / Antigravity）である。個別 CLI の認証・provider・非対話起動の詳細は共通設定の各子設計に従う。

## 2. 責務分担

| 主体                    | 責務                                                                                               | 責務外                                           |
| ----------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 利用者                  | 目的の提示、操作の承認または範囲を決めた委任、確定していない事実の判断                             | コマンドの逐語的な組み立て                       |
| `specdojo-orchestrator` | 意図の特定、コマンドへのマッピング、影響範囲の提示、承認された範囲・任された範囲の実行、結果の要約 | その範囲を超える状態変更、破壊的操作、事実の捏造 |
| `specdojo` CLI          | タスク状態・依存関係・登録簿・生成物の管理                                                         | 対話の意図解釈                                   |

共通設定の edit / review agent との違いは次のとおりである。

| 観点             | edit / review agent（共通設定） | `specdojo-orchestrator`（本設計）   |
| ---------------- | ------------------------------- | ----------------------------------- |
| 起動             | `specdojo exec run` から非対話  | 利用者との対話                      |
| 入力             | 標準入力で渡される1件の plan    | 会話（自由入力）                    |
| 実行対象         | 成果物の編集・検証、レビュー    | `specdojo` サブコマンドの実行       |
| claim / complete | 実行しない                      | `specdojo` コマンドとして実行しうる |
| 対象 CLI         | 1 CLI（子設計ごと）             | 同一本文を各 CLI で利用             |

## 3. 実行フロー

```text
利用者の要望
   ↓
意図の特定（対象プロジェクト・やりたいこと）。曖昧なら質問して絞り込む
   ↓
specdojo サブコマンドと引数へマッピング（必要なら --help で確認）
   ↓
何をするか・中身・影響を会話の言語で提示
   ↓
状態を変える操作は承認を得てから実行（影響が大きい場合は --dry-run を先行提案）。
任された範囲と runner 相当の記帳は、提示と承認を省いて実行し、まとめて報告
   ↓
結果（生成物・イベント・次の作業）を要約し、必要なら検証コマンドを案内・実行
```

対象 project の解決順序は CLI 共通で `--project <id>` → 環境変数 `SPECDOJO_PROJECT` → 今のブランチの名前（統合ブランチ、`project/<id>/`・`feature/<id>/`・`exec/<id>-`） → `specdojo.config.json` の `current_project` → `projects` 先頭、の順とする。会話で対象を特定できない場合は利用者に確認する。

## 4. 設定ファイル構成

指示本文の正本を1ファイルに集約し、各 agent CLI の設定は同一本文を埋め込む薄いラッパーとする。環境ごとの設定形式（配置先・frontmatter キー・OpenCode の権限・Codex の TOML）は非互換のため、「本文の SSOT ＋ 環境別ラッパー」構成を採る。

| 役割               | パス                                       | 形式・要点                                                            |
| ------------------ | ------------------------------------------ | --------------------------------------------------------------------- |
| 本文の正本（SSOT） | `.agents/specdojo-orchestrator.agent.md`   | システムプロンプトの唯一の正本                                        |
| Claude Code        | `.claude/agents/specdojo-orchestrator.md`  | frontmatter に `tools` / `model`、本文は SSOT と同一                  |
| GitHub Copilot     | `.github/agents/specdojo-orchestrator.md`  | frontmatter に `target: github-copilot` / `tools` / `model`           |
| Codex              | `.codex/agents/specdojo-orchestrator.toml` | `developer_instructions` に SSOT 本文、`approval_policy` を宣言       |
| OpenCode / Qwen    | `.opencode/agents/qwen-orchestrator.md`    | frontmatter に `mode: primary` と `permission`、本文は SSOT と同一    |
| OpenCode / Gemma   | `.opencode/agents/gemma-orchestrator.md`   | frontmatter に `mode: primary` と `permission`、本文は SSOT と同一    |
| Antigravity（agy） | `templates/antigravity/orchestrator.md`    | ファイル全体が SSOT と同一。権限は隣接の `settings.orchestrator.json` |

各ラッパーの本文は SSOT とバイト単位で一致させる。個別 CLI の認証・provider・モデル選択・非対話起動の詳細は共通設定の各子設計に従う。

## 5. 安全と権限

「提案 → 承認 → 実行」を各 CLI の権限機構でも多重に担保する。

- **Claude Code / GitHub Copilot**: 状態変更コマンドはハーネスの承認フローを通す。破壊的操作と `git push` は本文で禁止する。
- **Codex**: `approval_policy = "on-request"` とし、状態変更コマンドの実行時に承認を求める。`sandbox_mode = "workspace-write"` でリポジトリ外への書き込みを避ける。
- **OpenCode**: `permission.bash` を許可リスト方式とし、読み取り系 `specdojo`（`--help` / `project list` / `exec status` / `where exec` / `exec validate` / `* --help` / `* --dry-run`）は `allow`、その他の `specdojo *` は `ask` とする。`guarded-push` は `ask`、送信できない `push-range` は `npx specdojo` の形も `allow` とする。`.env` / `secrets/` の読み取りは `deny` する。規則はコマンドの文字列で照合するため、SSOT が提示する `npx specdojo` の形は `guarded-push` と `push-range` を除いてどの規則にも合わず、既定の `deny` で止まる（未充足の制約）。定義に `npx specdojo` の規則を足すまでは、`npm run orch:opencode` など `node_modules/.bin` が `PATH` に入る起動で `specdojo` の形を使う。また OpenCode は最後に合った規則を使うため、今の並び（`specdojo *` の `ask` が読み取り系の `allow` より後）では、読み取り系にも確認が出うる。
- **Antigravity（agy）**: `agentMode: ""`・`toolPermission: "request-review"` と編集の `ask` を指定し、`git push`・主要な秘密パスを `deny` にする。セッション別権限と起動の手順は [[specdojo:orchestrator-operation-guide|オーケストレーター運用ガイド]] に従う。

共通の禁止事項は次のとおりとする。

- 状態変更・ファイル生成を伴うコマンドを、承認なしに実行すること（「設計方針」に示した省略の範囲を除く）。
- 直接の `git push` や履歴を書き換える破壊的操作を行うこと。
- 認証情報・秘密・`.env` / `secrets/` の読み取り。
- 会話で確定していないプロジェクト事実（担当・期日・結論など）を勝手に埋めること。

## 6. 起動方法

`specdojo-orchestrator` は各 CLI の agent 選択機構で起動する。設定ファイルの配置は `設定ファイル構成` のとおりで、非対話起動の具体的なフラグは共通設定の各子設計（[Claude Code エージェント設定](sysd-claude-agent-settings.md) / [Codex エージェント設定](sysd-codex-agent-settings.md) / [GitHub Copilot エージェント設定](sysd-github-copilot-agent-settings.md) / [OpenCode エージェント設定（Ollama）](sysd-opencode-agent-settings.md)）に従う。edit / review agent と異なり、本エージェントは対話セッションで使うことを主用途とする。

利用リポジトリへ `config scaffold` が追加する npm script は `specdojo orchestrator launch` を入口とする（`:attach` 付きは `specdojo orchestrator attach`）。入口は対象 project を共通の解決順序で選び、その project の `repos` に宣言したプロダクトリポジトリ本体と、設定の `external_projects` に宣言した外部 project のルートを、provider の書き込みの許可対象へ加えてから CLI を起動する。`references` のルートは読み取りだけを許す。宣言のないリポジトリは加えない。Claude Code、Codex、GitHub Copilot の引数規則は exec の追加ルートと共通化する。OpenCode は選択 agent の `permission.external_directory` を起動時の inline config で「全拒否、宣言済みルートだけ許可」にし、同じルートの `permission.edit` も許可する。永続設定や agent 定義は変更しない。

agy も `orchestrator launch --provider antigravity` を入口とする。対話用ラッパー・役割別の権限設定・npm script は `config scaffold --provider antigravity` で配置する。追加ルートの権限は起動時に生成する（`保守` を参照）。`.agents/rules/` の規則ラッパーは保護された設定として利用者の承認後に配置する。

### 6.1. npm スクリプト

対話起動用の npm スクリプトは `orch:` 接頭辞で用意する。利用リポジトリの `package.json` へは、`config scaffold` と `init` が、選んだ provider のスクリプトだけを追加する。既存の同名のスクリプトは `--force` でも上書きせず、`package.json` がなければ追加しない。SpecDojo 本体の開発では、プロジェクトリポジトリ（specdojo-specdojo）の `package.json` に手で書いたスクリプトを使う。CLI のリポジトリ（specdojo-cli）には `orch:` のスクリプトを置かない。

| スクリプト           | CLI・モデル                                     | `config scaffold` が追加 | 本体のプロジェクトリポジトリ |
| -------------------- | ----------------------------------------------- | ------------------------ | ---------------------------- |
| `orch:opus`          | Claude Code / `opus`                            | あり                     | あり                         |
| `orch:opus:attach`   | Claude Code / `opus`（`orchestrator attach`）   | あり                     | あり                         |
| `orch:sonnet`        | Claude Code / `sonnet`                          | あり                     | なし                         |
| `orch:sonnet:attach` | Claude Code / `sonnet`（`orchestrator attach`） | あり                     | なし                         |
| `orch:sol`           | Codex / `gpt-6.1-sol`                           | あり                     | あり                         |
| `orch:luna`          | Codex / `gpt-6-luna`                            | あり                     | なし                         |
| `orch:agy`           | Antigravity / `gemini-pro-orchestrator`         | あり                     | あり                         |
| `orch:agy-neon`      | Antigravity / `gemini-pro-orchestrator-neon`    | あり                     | なし                         |
| `orch:opencode`      | OpenCode / 配置した agent の定義の `model`      | あり                     | なし                         |
| `orch:copilot`       | GitHub Copilot / 起動コマンドでは指定しない     | あり                     | あり                         |

固定 worktree で起動する `:work` 付きのスクリプトは、どちらのリポジトリにも scaffold にもない。固定 worktree で起動するときは、CLI のリポジトリだけにある `tools/worktree/open-agent-worktree.sh <name> <command>...` を直接使い、`<command>` に `specdojo orchestrator launch` を渡す。

起動方式の要点は次のとおりとする。

- `orch:opus:attach`・`orch:sonnet:attach` は `specdojo orchestrator attach` を、ほかは `specdojo orchestrator launch` を入口とする。
- Claude Code は `--agent specdojo-orchestrator --model <model>` で起動する。orchestrator の承認フローを維持するため `--permission-mode acceptEdits` は付けない。scaffold のスクリプトだけは `--settings .specdojo/claude/settings.orchestrator.json` も渡す。
- Codex は対話 TUI に agent 選択フラグが無いため、指示本文を初期プロンプトとして渡し、`-m <model>` でモデルを指定する。承認・sandbox は Codex の設定（本体では `.codex/config.toml`）に従う。
- Antigravity は `-i` で指示本文を渡し、`--model` でモデルを指定する。
- Codex と Antigravity に渡す指示本文は、scaffold のスクリプトでは `.specdojo/<provider>/orchestrator.md`、本体のプロジェクトリポジトリでは SSOT 本文（`.agents/specdojo-orchestrator.agent.md`）とする。
- OpenCode と GitHub Copilot は `--agent specdojo-orchestrator` で起動する。
- `open-agent-worktree.sh` はブランチ `worktree/<name>` と配置 `../worktrees/<name>` を対応させ、未作成なら `git worktree add` で作成し、既存の場合は実際のブランチとの一致を検証してから、その worktree 内で agent を起動する。
- 固定 worktree 内での launch は provider の `cwd` を固定 worktree に保つ。一方、設定と `repos[].path` は主 worktree を基準に解決する。`open-agent-worktree.sh` は主 worktree を内部用の `SPECDOJO_ORCHESTRATOR_CONFIG_ROOT` で launch に渡し、launch は provider を起動する前にこの環境変数を除去する。これにより、agent が後から実行する `specdojo` コマンドは固定 worktree を通常のリポジトリルートとして扱う。
- Claude Code の `--worktree` はブランチを `worktree-<name>`、配置を `.claude/worktrees/<name>` に固定し、他の CLI と命名・配置を統一できないため使用しない。
- frontier モデルは Claude が `opus`、Codex が `gpt-6.1-sol` に対応する。利用リポジトリの通常運用はそれぞれ既定の `sonnet` / `gpt-6-luna` を使う。

## 7. 保守

- 本文を変更する場合は SSOT（`.agents/specdojo-orchestrator.agent.md`）を整形してから編集を終え、`npm run orchestrator:sync` で全ラッパー・配布原本（`templates/`）・配布する skill の写しへ反映する。写しは手で直さない。対象の一覧は `tools/validate-orchestrator-sync.mjs` を正とする。
- 同期の結果は `npm run lint:orchestrator-sync` で確かめる。各ラッパーから本文だけを取り出し、SSOT とバイト単位で比較する。対象ファイルを変えた commit では、pre-commit hook が同期して stage まで行う。
- モデル・権限・provider の変更は本文ではなく各ラッパーの frontmatter / TOML 側で行い、共通設定の各子設計と整合させる。

Antigravity は `orchestrator launch --provider antigravity` が宣言済みルートの権限をセッション内に生成する。`references` は読み取り専用とし、user-level 設定は変更しない。詳細は [[sysd-antigravity-agent-settings|Antigravity CLI エージェント設定]] に従う。

## 8. 検証観点・関連文書

| 観点              | 検証先・期待結果                                                                                                            |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 本文の一致        | `npm run lint:orchestrator-sync`、`tests/tools/validate-orchestrator-sync.test.ts`。SSOT との差と写しの欠落・残りを検出する |
| 起動と権限        | `tests/src/orchestrator/launch.test.ts`。宣言済みルートだけを書き込み可能にし、`references` は読み取り専用にする            |
| 固定 worktree     | `tests/tools/open-agent-worktree.integration.test.ts`。ブランチと配置の対応を確かめてから起動する                           |
| 配布              | `tests/src/shared/provider-scaffold.test.ts`。ラッパーと npm script を配置し、既存の同名を上書きしない                      |
| agy の承認        | `tests/src/exec/antigravity-session.test.ts`。`toolPermission` が `request-review` に固定される                             |
| ほかの CLI の承認 | 自動テストはない。次の手順で人が確かめる                                                                                    |

承認の設定を変えたときは、使い捨てのリポジトリで各 CLI のオーケストレーターを起動し、状態を変える操作（例: `register add`）を頼む。次を満たせば合格とする。

- 共通: 何をするかと影響を示して承認を聞き、承認の前は `git status` に差がない。
- Claude Code / GitHub Copilot: 許可していないコマンドで、ハーネスの確認が出る。
- Codex: 定義の `approval_policy` が `on-request`、`sandbox_mode` が `workspace-write` で、sandbox の外への操作で確認が出る。
- OpenCode: `specdojo register add` で確認（`ask`）が出る。

承認の取り方、失敗した操作の確認、再開は [[specdojo:orchestrator-operation-guide|オーケストレーター運用ガイド]] と [[specdojo:exec-operation-guide|exec運用ガイド]]、全体の所在は [[sysd-index|システム設計索引]] を参照する。
