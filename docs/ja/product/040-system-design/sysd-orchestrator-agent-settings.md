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

本設計は [エージェント共通設定](sysd-agent-settings.md) が対象とする `specdojo exec run` の非対話実行モデルとは別系統である（違いは「責務分担」を参照）。

## 1. 設計方針

`specdojo-orchestrator` は、利用者との対話を通じて SpecDojo のプロジェクト実行管理コマンドを代行する司令塔エージェントである。利用者がコマンドを逐語で組み立てずに済み、状態を変える前に対象と影響を確かめて承認できるようにする。範囲が plan で決まった作業は、オーケストレーター自身では行わず `specdojo exec run` へ委ねる。

- **提案 → 承認 → 実行**: 状態やファイルを変える操作は、何をするか・中身・影響を会話の言語で示し、利用者の承認を得てから実行する。コマンドは既定では見せず、利用者が求めたときや、うまく動かなかったときに示す。読み取り・状況確認のみのコマンド（`--help` / `list` / `status` / `where` / `validate` / `--dry-run`）は説明の上で実行してよい。
- **承認の省略**: 利用者が方針を任せた範囲の操作と、runner 相当の記帳の commit は、毎回の承認なしに行い、任された範囲の結果はまとめて報告する。任された場合も、push・リリース・外部の設定・保護された設定・手順の例外・履歴の書き換え・推奨が好みに依る判断は承認を求める。省ける操作の一覧は、SSOT の指示本文の「基本方針」と「承認の聞き方」を正本とする。
- **言語**: 会話と記録の言語は、設定の `output_locale`（無ければ `ja`）で決める。利用者が別の言語で話しかけたら会話だけを合わせる。本文は 1 つに保ち、言語ごとの本文は持たない。決め方の正本は、SSOT の指示本文の「言語の決め方」とする。
- **1本文・環境別ラッパー**: 指示本文（システムプロンプト）の正本（SSOT）は 1 つに保つ。構成は「設定ファイル構成」を参照する。
- **安全既定**: 履歴の書き換えなどの破壊的変更や、直接の `git push` を行わない。push は、送るたびに利用者の承認を得る `specdojo guarded-push` だけとする。認証情報・秘密鍵・`.env` / `secrets/` を読み込まない。会話で確定していないプロジェクト事実（担当・期日・結論など）を捏造しない。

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
意図の特定（対象プロジェクトと、登録・計画・実行・状況確認のどれか）。曖昧なら質問して絞り込む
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

次の場合は、このフローを先へ進めない。

- **承認が得られない、または実行の前に取り消された**: 状態を変える操作を実行しない。
- **コマンドが失敗した、または権限の機構に拒否された**: 成功として扱わず、動かなかったコマンドと理由を示す。再開は、原因を確かめてから [[specdojo:orchestrator-operation-guide|オーケストレーター運用ガイド]] と [[specdojo:exec-operation-guide|exec運用ガイド]] に従う。

対象 project の解決順序は CLI 共通で `--project <id>` → 環境変数 `SPECDOJO_PROJECT` → 今のブランチの名前（統合ブランチ、`project/<id>/`・`feature/<id>/`・`exec/<id>-`） → `specdojo.config.json` の `current_project` → `projects` 先頭、の順とする。会話で対象を特定できない場合は利用者に確認する。

## 4. 設定ファイル構成

環境ごとの設定形式（配置先・frontmatter キー・OpenCode の権限・Codex の TOML）は非互換のため、各 agent CLI の設定は、SSOT とバイト単位で同じ本文を埋め込む薄いラッパーとする。

| 役割               | パス                                                 | 形式・要点                                                                                                      |
| ------------------ | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 本文の正本（SSOT） | `.agents/specdojo-orchestrator.agent.md`             | システムプロンプトの唯一の正本                                                                                  |
| Claude Code        | `.claude/agents/specdojo-orchestrator.md`            | frontmatter に `tools` / `model`                                                                                |
| GitHub Copilot     | `.github/agents/specdojo-orchestrator.md`            | frontmatter に `target: github-copilot` / `tools` / `model`                                                     |
| Codex              | `.codex/agents/specdojo-orchestrator.toml`           | `developer_instructions` に SSOT 本文、`approval_policy` を宣言                                                 |
| OpenCode（配布）   | `templates/opencode/agents/specdojo-orchestrator.md` | `config scaffold` が利用リポジトリの `.opencode/agents/` へ置く。frontmatter に `mode: primary` と `permission` |
| OpenCode / Qwen    | `.opencode/agents/qwen-orchestrator.md`              | CLI のリポジトリ用。形式は配布の定義と同じ                                                                      |
| OpenCode / Gemma   | `.opencode/agents/gemma-orchestrator.md`             | CLI のリポジトリ用。形式は配布の定義と同じ                                                                      |
| Antigravity（agy） | `templates/antigravity/orchestrator.md`              | ファイル全体が SSOT と同一。権限は隣接の `settings.orchestrator.json`                                           |

## 5. 安全と権限

禁止事項は「設計方針」の「提案 → 承認 → 実行」「承認の省略」「安全既定」のとおりとし、各 CLI の権限機構でも多重に担保する。agent の権限と秘密情報の横断規則は [[sysd-cross-cutting-policy|システム設計横断ルール]] の `scp-SEC-001` と `scp-CFG-002`、保護された設定を変える条件は `scp-SEC-002` に従う。

- **Claude Code / GitHub Copilot**: 状態変更コマンドはハーネスの承認フローを通す。破壊的操作と `git push` は本文で禁止する。
- **Codex**: `approval_policy = "on-request"` とし、状態変更コマンドの実行時に承認を求める。`sandbox_mode = "workspace-write"` でリポジトリ外への書き込みを避ける。対話の起動は agent の定義を選ばないため、効くのは `.codex/agents/` の値ではなく、起動時に有効な Codex の設定（本体では `.codex/config.toml`。起動時の引数での上書きが優先）である。
- **OpenCode**: `permission.bash` を許可リスト方式とする。読み取り系の `specdojo`（`--help`・`exec status`・`where`・`* --dry-run` など）と、送信しない `push-range`・読むだけの `orchestrator brief` は `allow`、`guarded-push` とその他の `specdojo *` は `ask`、`.env` / `secrets/` の読み取りは `deny` とする。
- **Antigravity（agy）**: `agentMode: ""`・`toolPermission: "request-review"` と編集の `ask` を指定し、`git push`・主要な秘密パスを `deny` にする。

OpenCode の配布の定義には、次の未充足の制約がある。規則を足して並べ替える案は、登録簿の PJR-R92J の対応結果にある。

- 規則はコマンドの文字列で照合するため、SSOT が提示する `npx specdojo` の形は、`guarded-push`・`push-range`・`orchestrator brief` を除いて既定の `deny` で止まる。規則を足すまでは、`npm run orch:opencode` など `node_modules/.bin` が `PATH` に入る起動で `specdojo` の形を使う。
- 最後に合った規則が使われるため、`specdojo *` の `ask` が読み取り系の `allow` より後にある今の並びでは、読み取り系にも確認が出うる。

## 6. 起動方法

個別 CLI の認証・provider・モデル選択・非対話起動の詳細は、共通設定の各子設計（[Claude Code](sysd-claude-agent-settings.md) / [Codex](sysd-codex-agent-settings.md) / [GitHub Copilot](sysd-github-copilot-agent-settings.md) / [OpenCode](sysd-opencode-agent-settings.md) / [Antigravity](sysd-antigravity-agent-settings.md)）に従う。

入口は `specdojo orchestrator launch` とする。`:attach` 付きの npm script は `specdojo orchestrator attach` を使い、同じ組み立てに加えて、登録簿の変化の通知と、利用上限のリセットの後の再開の合図を対話へ入れる。その仕様は [[specdojo:command-reference-orchestrator|CLIコマンドリファレンス（オーケストレーター）]] の「orchestrator attach」に従う。

入口は対象 project を共通の解決順序で選び、その project の `repos` に宣言したプロダクトリポジトリ本体と、設定の `external_projects` に宣言した外部 project のルートを、provider の書き込みの許可対象へ加えてから CLI を起動する。`references` のルートは読み取りだけを許す。宣言のないリポジトリは加えない。Claude Code、Codex、GitHub Copilot の引数規則は exec の追加ルートと共通化する。OpenCode は選択 agent の `permission.external_directory` を起動時の inline config で「全拒否、宣言済みルートだけ許可」にし、同じルートの `permission.edit` も許可する。Antigravity は、宣言済みルートの権限を起動時にセッション内だけに生成する。どの CLI でも、永続設定・user-level 設定・agent 定義は変更しない。

agy の対話用ラッパー・役割別の権限設定・npm script は `config scaffold --provider antigravity` で配置し、手順は [[specdojo:orchestrator-operation-guide|オーケストレーター運用ガイド]] に従う。`.agents/rules/` の規則ラッパーは保護された設定として利用者の承認後に配置する。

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

固定 worktree で起動する npm スクリプトはない。CLI のリポジトリだけにある `tools/worktree/open-agent-worktree.sh <name> <command>...` を直接使い、`<command>` に `specdojo orchestrator launch` を渡す。

起動方式の要点は次のとおりとする。

- Claude Code は `--agent specdojo-orchestrator --model <model>` で起動する。orchestrator の承認フローを維持するため `--permission-mode acceptEdits` は付けない。scaffold のスクリプトだけは `--settings .specdojo/claude/settings.orchestrator.json` も渡す。
- Codex（対話 TUI に agent 選択フラグが無い）と Antigravity は、`.specdojo/<provider>/orchestrator.md`（配布原本の写し）の指示本文を最初の指示として渡す。Codex は初期プロンプトと `-m <model>`、Antigravity は `-i` と `--model` を使う。
- OpenCode と GitHub Copilot は `--agent specdojo-orchestrator` で起動する。
- `open-agent-worktree.sh` はブランチ `worktree/<name>` と配置 `../worktrees/<name>` を対応させ、未作成なら `git worktree add` で作成し、その worktree 内で agent を起動する。既存の worktree のブランチが一致しないとき、または配置先が別のリポジトリや worktree でないときは、起動せず、理由とパスを標準エラーに示して終了コード 1 で止まる。自動では直さないため、そこに残る変更を確かめてブランチを戻すか、別の `<name>` で起動する。
- 固定 worktree 内での launch は provider の `cwd` を固定 worktree に保つ。一方、設定と `repos[].path` は主 worktree を基準に解決する。`open-agent-worktree.sh` は主 worktree を内部用の `SPECDOJO_ORCHESTRATOR_CONFIG_ROOT` で launch に渡し、launch は provider を起動する前にこの環境変数を除去する。これにより、agent が後から実行する `specdojo` コマンドは固定 worktree を通常のリポジトリルートとして扱う。
- Claude Code の `--worktree` はブランチを `worktree-<name>`、配置を `.claude/worktrees/<name>` に固定し、他の CLI と命名・配置を統一できないため使用しない。
- 利用リポジトリの通常運用は `sonnet` / `gpt-6-luna` を使い、`opus` / `gpt-6.1-sol` は frontier モデルとして使う。

## 7. 保守

- 本文を変更する場合は SSOT（`.agents/specdojo-orchestrator.agent.md`）を整形してから編集を終え、`npm run orchestrator:sync` で全ラッパー・配布原本（`templates/`）・配布する skill の写しへ反映する。写しは手で直さない。対象の一覧は `tools/validate-orchestrator-sync.mjs` を正とする。
- 同期の結果は `npm run lint:orchestrator-sync` で確かめる。対象ファイルを変えた commit では、pre-commit hook が同期して stage まで行う。
- モデル・権限・provider の変更は本文ではなく各ラッパーの frontmatter / TOML 側で行い、共通設定の各子設計と整合させる。Codex の承認・sandbox は例外で、「安全と権限」に示した、起動時に有効な設定と上書きも確かめて直す。

## 8. 検証観点・関連文書

表のテストは CLI のリポジトリで流す。`*.integration.test.ts` は `npm run test:integration`、ほかの `*.test.ts` は `npm run test:unit` に含まれ、該当するケースの成功を合格とする。

| 観点              | 検証先・期待結果                                                                                                            |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 本文の一致        | `npm run lint:orchestrator-sync`、`tests/tools/validate-orchestrator-sync.test.ts`。SSOT との差と写しの欠落・残りを検出する |
| 起動と権限        | `tests/src/orchestrator/launch.test.ts`。宣言済みルートだけを書き込み可能にし、`references` は読み取り専用にする            |
| 固定 worktree     | `tests/tools/open-agent-worktree.integration.test.ts`。ブランチと配置の対応を確かめてから起動する                           |
| 配布              | `tests/src/shared/provider-scaffold.test.ts`。ラッパーと npm script を配置し、既存の同名を上書きしない                      |
| agy の承認        | `tests/src/exec/antigravity-session.test.ts`。`toolPermission` が `request-review` に固定される                             |
| 起動時の読み取り  | `tests/src/orchestrator/brief-permissions.test.ts`。配る許可の設定が `orchestrator brief` だけを確認なしで許す              |
| ほかの CLI の承認 | 自動テストはない。次の手順で人が確かめる                                                                                    |

承認の設定を変えたときは、使い捨てのリポジトリで各 CLI のオーケストレーターを起動し、状態を変える操作（例: `register add`）を頼む。次を満たせば合格とする。

- 共通: 何をするかと影響を示して承認を聞き、承認の前は `git status` に差がない。
- Claude Code / GitHub Copilot: 許可していないコマンドで、ハーネスの確認が出る。
- Codex: 起動時に有効な設定（設定ファイルと起動時の上書き）の `approval_policy` が `on-request`、`sandbox_mode` が `workspace-write` で、sandbox の外への操作で確認が出る。
- OpenCode: `specdojo register add` で確認（`ask`）が出る。

承認の取り方は [[specdojo:orchestrator-operation-guide|オーケストレーター運用ガイド]]、横断規則は [[sysd-cross-cutting-policy|システム設計横断ルール]]、全体の所在は [[sysd-index|システム設計索引]] を参照する。
