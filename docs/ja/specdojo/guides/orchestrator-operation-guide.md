---
specdojo:
  id: specdojo:orchestrator-operation-guide
  type: guide
  status: ready
---

# オーケストレーター運用ガイド

Orchestrator Operation Guide

会話から `specdojo` CLI を実行する対話型オーケストレーターエージェント `specdojo-orchestrator` の使い方を説明します。起動方法、対話の進め方、承認を伴う実行、安全上の制約、設定ファイルの構成を扱います。個別コマンドの詳細は [[specdojo:command-reference|CLIコマンドリファレンス]] を、CLI 全体像は [[specdojo:waza-guide|技の全体ガイド]] を参照します。

**対象読者**

- `specdojo` のプロジェクト実行管理（登録・計画・実行・状況確認）を、CLI を直接叩く代わりに対話で進めたい利用者
- オーケストレーターの指示本文・skill の配布原本を変更する SpecDojo 本体の保守者（`設定ファイルの構成` だけが対象）

**この文書で分かること**

- オーケストレーターの位置づけ、起動用スクリプト、VS Code からの使い方、対話フロー、承認と安全の扱い、設定ファイルの構成

**次に読む文書**

- タスク実行の運用は [[specdojo:exec-operation-guide|exec運用ガイド]]、登録簿の運用は [[specdojo:register-operation-guide|登録簿運用ガイド]] を参照してください。
- 夜間の運用（`orchestrator night`）は [[specdojo:register-operation-guide|登録簿運用ガイド]]、見張りの運用（`watch-*`）は [[specdojo:exec-watch-guide|実行の見張りガイド]] を参照してください。
- skill を使う場面と変更手順は [[specdojo:orchestrator-skill-guide|オーケストレーターの skill 活用ガイド]] を参照してください。

## 1. オーケストレーターの位置づけ

`specdojo-orchestrator` は、利用者との対話から意図を読み取り、対応する `specdojo` サブコマンド（`register` / `exec` / `catalog` / `schedule` / `routine` など）を組み立てて実行する司令塔エージェントです。

`specdojo exec run` が起動する edit / review agent とは役割が異なります。

| 観点             | edit / review agent            | `specdojo-orchestrator`             |
| ---------------- | ------------------------------ | ----------------------------------- |
| 起動             | `specdojo exec run` から非対話 | 利用者との対話                      |
| 入力             | 標準入力で渡される1件の plan   | 会話（自由入力）                    |
| 実行対象         | 成果物または result の編集     | `specdojo` サブコマンドの実行       |
| claim / complete | 実行しない                     | `specdojo` コマンドとして実行しうる |

CLI を直接操作する場合の代表フローは [[specdojo:waza-guide|技の全体ガイド]] の `代表フロー` を参照します。オーケストレーターは、この代表フローを会話で組み立てて実行する用途に向きます。

## 2. 起動方法

最初に `利用リポジトリへ設定を配置する` の手順で、provider の設定と npm script を配置してください。配置すると、選んだ provider に応じて `package.json` に次の npm script が加わります。

| スクリプト           | CLI            | モデル                             |
| -------------------- | -------------- | ---------------------------------- |
| `orch:sonnet`        | Claude Code    | `sonnet`                           |
| `orch:opus`          | Claude Code    | `opus`                             |
| `orch:sonnet:attach` | Claude Code    | `sonnet`（`attach`、experimental） |
| `orch:opus:attach`   | Claude Code    | `opus`（`attach`、experimental）   |
| `orch:luna`          | Codex          | `gpt-6-luna`                       |
| `orch:sol`           | Codex          | `gpt-6.1-sol`                      |
| `orch:agy`           | Antigravity    | `gemini-pro-orchestrator`          |
| `orch:agy-neon`      | Antigravity    | `gemini-pro-orchestrator-neon`     |
| `orch:opencode`      | OpenCode       | 配置した agent の定義の `model`    |
| `orch:copilot`       | GitHub Copilot | 起動コマンドでは指定しない         |

旧版が作った `orch:codex`（0.4.0 以前）と `orch:terra`（0.4.5 以前。後継は `orch:luna`）は、自動では削除・上書きされません。`config scaffold --provider codex` を再実行して新しいスクリプトを追加し、新しい名前で起動できることを確認してから、旧スクリプトを `package.json` から削除してください。既存の `orch:sol` のモデルの直し方は [[specdojo:exec-config-guide|exec設定ガイド]] の「agent の名簿の 2 段構成と移行」を参照してください。

用途に応じて使い分けます。

```bash
# 通常の対話（既定モデル）
npm run orch:sonnet

# 込み入った判断が必要なときは frontier モデル
npm run orch:opus
```

frontier モデルは Claude Code が `opus`、Codex が `gpt-6.1-sol` に対応します。通常運用はそれぞれ既定の `sonnet` / `gpt-6-luna` を使います。

起動すると、オーケストレーターは利用者の入力を待たずにプロジェクトの状況を確かめ、短い挨拶と次の一手を 1 つ話します。specdojo が起動時に渡す 1 行の指示によるもので、利用者の承認とは扱われず、オーケストレーターは読み取りだけを行います。provider CLI への引数で最初の指示を渡したときと、`--continue` などで前の会話を続けるときは出ません。常に出したくないときは、`package.json` の `orch:*` の `--` より前に `--no-greeting` を足します。渡し方と出ない条件は [[specdojo:command-reference-orchestrator|CLIコマンドリファレンス（オーケストレーター）]] の `orchestrator launch` を参照してください。

登録簿の変化を対話中に知らせてほしい場合は、`specdojo orchestrator launch` の代わりに `specdojo orchestrator attach`（experimental）で起動します。`launch` は provider CLI を起動するだけで、`attach` は起動した TUI を PTY で包み、変化を 1 行で知らせます。通知には任意の依存の `node-pty` が必要です。Claude Code では `npm run orch:opus:attach` か `npm run orch:sonnet:attach` を使えます。ほかの provider の `attach` の script は、実機での確かめが残っているため追加しません。通常の project では、ほかの project とほかの人からの起票だけを知らせます。自分の記帳や、ほかの人の着手・完了も知らせてほしいときは `--notify all` を付けます。ほかの人の起票は、手元の Git の `user.email` と commit の作成者のメールを比べて見分けるため、`user.email` を設定しておいてください。登録簿の `sync` が有効なら、専用ブランチを 5 分ごとにリモートから取ります。引数と通知の内容は [[specdojo:command-reference-orchestrator|CLIコマンドリファレンス（オーケストレーター）]] の `orchestrator` を参照してください。

`claude` を `attach` で起動すると、利用上限のリセットの後も止まったままのときに、再開の合図が 1 行入ります。Claude Code の標準の自動継続が先に働けば、合図は入りません。合図は承認ではなく、オーケストレーターが続けてよいのは承認済みの作業だけです。push・リリースなどは、今までどおり利用者の承認を待ちます。席を外している間に利用枠を使わせたくないときは `--no-resume-after-limit` を付けます。標準の自動継続は別の設定のため、Claude Code の側で止めてください。

固定名の worktree を作って起動する `tools/worktree/open-agent-worktree.sh` は SpecDojo 本体（specdojo-cli）のリポジトリにだけあり、npm package には含まれません。このスクリプトで起動した場合も、project 設定と `repos[].path` は主 worktree を基準に解決します。主 worktree の解決の仕組みだけは [[sysd-orchestrator-agent-settings|SpecDojo オーケストレーターエージェント設定]] の `npm スクリプト` を参照してください。スクリプト名とモデルは、上の表を正とします。

v0.10.0 から、読むだけのコードや文書は `specdojo.config.json` のトップレベルの `references` に、例として `"references": { "library": { "path": "../shared-library" } }` のように宣言します。マシンごとの置き場は `specdojo.local.config.json` の同じ別名の `path` で差し替えられ、local だけの別名も追加できます。`specdojo config show` で解決したパスと `read-only` 表示を確かめてから起動してください。参照先のパスも主 worktree が基準です。

`references` は編集・起票の対象にはなりません。provider ごとの読み取り範囲・編集拒否と shell 経由の制約は [[specdojo:specdojo-config-reference|設定リファレンス]] の「`references`のキー」を参照してください。

### 2.1. 利用リポジトリへ設定を配置する

次のコマンドで、provider の設定と npm script を利用リポジトリへ配置します。`specdojo init` で provider を選んだ場合は配置済みです。選ばなかった provider の設定も `init` が置いているため、後から使うときは、このコマンドで npm script と仕事の割り当てを足します（agent の名簿と `exec-defaults.yaml` があるとき）。

```bash
npx specdojo config scaffold --provider <name>
```

オーケストレーターの設定は、provider ごとに次の場所へ置かれます。既にあるファイルは `--force` を付けない限り上書きしません。

| provider      | 指示本文・agent の定義                                                                                       | 権限・接続の設定                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `claude`      | `.claude/agents/specdojo-orchestrator.md`                                                                    | `.specdojo/claude/settings.orchestrator.json`                                      |
| `codex`       | `.specdojo/codex/orchestrator.md`（`orch:*` が起動時に渡す指示）、`.codex/agents/specdojo-orchestrator.toml` | `.codex/rules/specdojo.rules`（役割共通のコマンドの規則）                          |
| `opencode`    | `.opencode/agents/specdojo-orchestrator.md`                                                                  | 権限は agent の定義の `permission`。接続とモデルはリポジトリ直下の `opencode.json` |
| `antigravity` | `.specdojo/antigravity/orchestrator.md`（`orch:*` が起動時に渡す指示）                                       | `.specdojo/antigravity/settings.orchestrator.json`                                 |
| `copilot`     | `.github/agents/specdojo-orchestrator.md`                                                                    | オーケストレーター専用の設定ファイルは置かない                                     |

オーケストレーターが読む skill の一覧は [[specdojo:skill-reference|オーケストレーターの skill リファレンス]] を参照してください。executor・reporter 用を含む配布内容の全体と、skill の置き場は [[specdojo:exec-config-guide|exec設定ガイド]] の「provider 設定の配布と scaffold」を参照してください。

scaffold が追加する `orch:*` は `specdojo orchestrator launch` を経由します。起動時に対象 project の `repos` を解決し、宣言済みのプロダクトリポジトリ本体だけを provider の追加ルートとして許可します。`repos` が無い場合の provider コマンドは従来どおりです。npm script に追加引数を渡す場合は `npm run orch:<name> -- <引数>` とし、その引数は provider CLI へそのまま渡されます。

OpenCode でも、起動時に宣言済みルートだけを許可し、設定ファイルは変更しません。許可の渡し方は [[specdojo:command-reference-orchestrator|CLIコマンドリファレンス（オーケストレーター）]] の `orchestrator` を参照してください。

分離環境が必要な場合は、追加の任意手順として `devcontainer scaffold` を利用できます。既存の `.devcontainer/` は上書きされず、provider の設定ディレクトリは名前付きボリュームへ保存されます。詳細は [[specdojo:command-reference-setup|CLIコマンドリファレンス（導入と設定）]] の `devcontainer` を参照してください。

#### 2.1.1. Windows で使う

`orch:*` は、npm が script を `cmd.exe` で流しても動きます。以前の版が追加した `orch:sol`・`orch:luna`・`orch:agy`・`orch:agy-neon` は `"$(cat …)"` を含み、`cmd.exe` では指示の本文が渡りません。scaffold は既存の script を上書きしないため、次の順に直します。Linux・macOS だけで使う場合、直す必要はありません。

1. `package.json` から、`$(cat` を含む `orch:*` の行を手で消します。
2. `npx specdojo config scaffold --provider codex`（antigravity なら `--provider antigravity`）を流し、`--prompt-file` を使う新しい script を追加します。
3. `npm run orch:sol` などで起動し、オーケストレーターが指示のファイルを読むことを確かめます。

### 2.2. VS Code から使う

VS Code の各種 AI 拡張機能からオーケストレーターを利用することもできます。拡張機能ごとの起動手順は次のとおりです。

- **GitHub Copilot Chat**:
  `npx specdojo config scaffold --provider copilot` を実行して設定を配置した後、VS Code の Copilot Chat パネルで agent の選択肢から `specdojo-orchestrator` を選びます（`.github/agents/specdojo-orchestrator.md` が読み込まれます）。
- **Claude Code 拡張**:
  設定（settings）の `agent` キーに `specdojo-orchestrator` を設定すると、セッションがオーケストレーターとして開始されます。共有の `.claude/settings.json` に書くとそのリポジトリを利用する全員のすべてのセッションが対象になるため、各自のローカル設定である `.claude/settings.local.json` に記述することを推奨します。

  ```json
  {
    "agent": "specdojo-orchestrator"
  }
  ```

- **Codex 拡張**:
  Codex の VS Code 拡張（`Codex – OpenAI's coding agent`）で名前付きの agent の定義を選ぶ仕組みは、公式の文書では確かめられていません（2026-10 時点で未確認）。そのため、会話開始時に、`config scaffold --provider codex` が配置する `.specdojo/codex/orchestrator.md` の本文を最初の指示（プロンプト）として渡して対話を開始します。

### 2.3. Antigravity（agy）を起動する

[Antigravity の FAQ](https://antigravity.google/docs/faq)（2026-12-04 確認）に従い、改変していない公式 CLI を、利用者自身のログインで使ってください。認められる使い方と禁止事項の要約は [[sysd-antigravity-agent-settings|Antigravity CLI エージェント設定]] にあります。

agy 1.4.12 以上と、設定を生成した版と同じ版の `specdojo` が PATH に必要です。利用者が公式 CLI でログインした後、リポジトリ内の設定を生成して起動します。

```bash
npx specdojo config scaffold --provider antigravity --dry-run
npx specdojo config scaffold --provider antigravity
npm run orch:agy
# または
specdojo orchestrator launch --provider antigravity \
  --prompt-file .specdojo/antigravity/orchestrator.md -- --model gemini-pro-orchestrator
```

`--prompt-file` の指示は、初期指示を渡して対話を続ける agy の引数 `-i` で渡ります。起動処理は orchestrator プロファイルと宣言済み repository を一つの `--settings` JSON へまとめ、cwd とともに `--add-dir` へ渡します。`references` は読み取りだけを許可します。`agentMode: ""`・`toolPermission: "request-review"` と編集の確認制を維持し、秘密情報・Git metadata・直接の push を拒否します。

非対話の executor / reporter は `specdojo agent launch --provider antigravity --role <edit|review|report> -- <agy 引数>` を使います。対応する member と command template は `init` が作り、すでにあるファイルに無ければ `config scaffold --provider antigravity` が足します。`devcontainer scaffold --provider antigravity` は公式 CLI の導入と設定の永続化を用意します。モデルは利用者自身の `agy models` で確認してください。

user-level（全リポジトリ共通）の設定を生成する `--global` には対応していません。必要な場合は `node_modules/specdojo/templates/antigravity/README.md` の手動手順に従います。

旧版の npm script（`agy` を直接起動するもの、`--dangerously-skip-permissions` を付けたもの、旧名の `orch:flash`・`orch:argon`）を使っている場合は、次の順に移行します。scaffold は既存の npm script を上書き・削除しません。

1. `config scaffold --provider antigravity` を再実行し、`orch:agy`・`orch:agy-neon` を追加します。
2. 追加されたスクリプトで起動できることを確かめます。
3. 旧スクリプトを `package.json` から手で削除します。

既存設定との配列マージ・優先順位、shell 経由の拒否範囲は実機で確認が必要です。無害なファイルによる役割別の検証手順と制約は [[sysd-antigravity-agent-settings|Antigravity CLI エージェント設定]] に従います。

## 3. 対話の進め方

オーケストレーターは「提案 → 承認 → 実行」を基本とします。

1. 要望から「対象プロジェクト」「やりたいこと（登録・計画・実行・状況確認）」を特定します。曖昧な場合は質問で絞り込みます。
2. 対応する `specdojo` サブコマンドと引数へマッピングします。必要なら該当コマンドの `--help` を先に確認します。
3. 何をするか、中身、影響（変わるファイルと commit の先）を示します。コマンドは既定では見せず、利用者が求めたときや、うまく動かなかったときに示します。
4. 状態を変える操作（起票・close・`exec run` など）は承認を得てから実行します。影響が大きい場合は、先に `--dry-run` を提案します。
5. 実行後は結果（生成物・イベント・次の作業）を要約し、必要なら検証コマンド（`specdojo exec validate` など）を案内・実行します。

読み取り・状況確認のみのコマンド（`--help` / `list` / `status` / `where` / `validate` / `--dry-run`）は、説明の上でそのまま実行します。

「推奨で」「進めて」のように方針を任せた場合は、任された範囲（起票、`exec run`、完了条件を確かめた項目の close など）を毎回の承認なしに続けて行い、まとめて報告します。push・リリース・外部の設定・保護された設定・手順の例外・履歴の書き換え・推奨が好みに依る判断は、任せた場合も承認を求めます。

オーケストレーターは、ファイルや設定などを変える作業を自分で行うときも、始める前に登録簿へ起票し、終えたら経緯と結果を個票に残します。起票の承認は、作業の承認と 1 回でまとめて求めます。質問への回答や状況の確認だけなら起票しません。起票せずに作業を進めているときは、「起票してから進めて」と伝えてください。

会話と記録（commit のメッセージと、起票する項目の題・説明・本文）の言語は、設定の `output_locale`（無ければ `ja`）に従います。別の言語で話しかけると、会話だけがその言語になり、記録の言語は変わりません。型の言語は別の設定 `kata_locale` で決まります。設定の詳細は [[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] を参照してください。

対象 project の決まり方は [[specdojo:waza-guide|技の全体ガイド]] の `プロジェクト解決順序` を参照してください。会話で対象を特定できない場合は確認します。

### 3.1. plan モードと register の使い分け

Claude Code などの AI ツールが備える plan モード（計画モード）と、`specdojo` のプロジェクト登録簿（register）は、目的とライフサイクルが異なります。オーケストレーターとの対話では、両者の役割を理解して適切に使い分けることが重要です。

#### 3.1.1. plan モードと register の性質の違い

plan モードで作成される plan は、会話の中でアイデアを整理し、作業手順の当たりをつけるための「使い捨ての下書き（ドラフト）」です。Claude Code では既定で `~/.claude/plans/` 配下に保存され、`plansDirectory` 設定で保存先を変更できます。Codex や OpenCode など、他の AI ツールの計画モードも同じ位置づけです。

一方、register は、プロジェクト進行中の意思決定、課題、作業を体系的に記録・追跡する「リポジトリの正本台帳」です（詳細は [[specdojo:register-operation-guide|登録簿運用ガイド]] を参照してください）。

両者の違いを次の観点で対比します。

| 観点                      | plan モードの plan（会話の下書き）                          | プロジェクト登録簿（register）                                                                                                                                                              |
| :------------------------ | :---------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **識別**                  | ランダムな名前（UUID 等）。会話外や後からの参照は困難       | `PJR-<id>` の恒久的な ID。コミットログや他文書から `Refs:` で追跡可能                                                                                                                       |
| **種類**                  | 種別の区別なし（Markdown の自由記述）                       | 明確な種別区分（`decision`・`todo`・`issue`・`question`・`risk`・`note` など）                                                                                                              |
| **状態の遷移とイベント**  | 状態管理なし                                                | 明示的な状態遷移（`open` → `in-progress` → `review` → `done` / `decided` 等。詳細は [[specdojo:register-operation-guide\|登録簿運用ガイド]]）と `events/pjr-<id>.yaml` による変更履歴の追跡 |
| **exec・commit との接続** | exec の plan / result や Git コミットとの体系的な紐付けなし | `specdojo exec` の plan / result への接続（[[specdojo:exec-operation-guide\|exec運用ガイド]] 参照）、統合コミットとの紐付け                                                                 |
| **意思決定の記録**        | 決定内容や合意の経緯が会話ログに埋もれて散逸する            | `decision` による決定者・決定日・承認方式（合意・レビュー・委任等）の確実な記録                                                                                                             |
| **履歴の永続性**          | 一定期間（Claude Code の既定は約 30 日）で自動削除される    | リポジトリ内の個票（`pjr-<id>-<topic>.md`）として Git 履歴とともに永続管理                                                                                                                  |
| **一覧での見渡し**        | 会話横断での俯瞰や残課題の一覧化は困難                      | 生成される一覧（`generated/pjr-index.md`）や派生ビューにより、全体の状況や残課題を一覧で見渡し可能                                                                                          |

#### 3.1.2. 運用の流れ

オーケストレーターと対話しながら進める場合、次のように plan モードから register へ情報を昇格させる運用を推奨します。

1. **会話の中での検討・下書き（plan モード）**: オーケストレーターと対話しながらアプローチを検討する段階では、AI ツールの plan モードを使って自由に方針や作業手順を下書きします。この plan は使い捨てのドラフトとして扱います。手元にログを残したい場合でも、`plansDirectory` を `tmp/plans` などの Git コミット対象外のディレクトリに指定し、リポジトリにコミットしません。
2. **残す判断の記録（register: decision）**: 会話や plan モードで合意した設計方針・重要な判断は、plan モード内に放置せず、`decision` 種別の個票として登録簿に書き写します。決定者、決定日、承認方式を記録することで、後から経緯を検証可能にします。
3. **作業範囲と完了条件の確定（register: todo）**: 実行すべき作業範囲は、`todo` 種別の個票として登録簿に登録し、plan モードで検討した具体的な作業項目や検証条件を「完了条件」セクションへ書き写します。
4. **タスクの実行と追跡（exec）**: 登録された todo に対して `specdojo exec` を実行し、exec plan と result を通じて成果物の変更と検証を進めます。

### 3.2. 使う言語の違う人が 1 つの project で働く

日本語の人と英語の人のように、使う言語の違う人が 1 つの project で働くときは、記録の言語を 1 つに決め、会話だけを各自の言語にします。

1. 記録の言語を話し合って決め、リポジトリの設定の `output_locale` に `ja` か `en` を書いて commit します。`output_locale` はリポジトリ全体の設定で、個人の設定（`.specdojo/specdojo.local.config.json`）では変えられません。
2. 各自が、自分の言語でオーケストレーターに話しかけます。会話だけがその言語になり、commit のメッセージと起票する項目は、決めた言語のままです。
3. 決めた言語の記録が読みにくい人は、オーケストレーターに自分の言語での要約を頼みます。記録そのものは書き換わりません。

たとえば `output_locale` が `ja` の project で、英語の人が個票の要約を頼むと、次のようになります。

```chat
あなた: Please summarize PJR-7K2M in English.

オーケストレーター: PJR-7K2M asks us to add a retry to the payment API call.
  It is in review, and one done criterion is still open: the timeout test.
  The ticket itself stays in Japanese.
```

project の文書の置き場（`base_path`）も 1 か所のままにします。1 つの project を `docs/ja/` と `docs/en/` に分けて置くことはできません。

## 4. 安全と権限

状態やファイルを変える操作の承認は `対話の進め方` に従い、CLI 側の権限機構でも多重に担保します。

- 破壊的変更や直接の `git push` は行いません。
- `git commit` は、register の状態遷移や worktree の統合など runner 相当の記帳なら承認なしに行います。自分で書いた変更（実装・設定・規範文書など）は、対象ファイルと commit メッセージを示し、承認を得てから commit します。任された範囲の小さな直しは、feature ブランチへ聞かずに commit して報告します。`main` では commit しません。
- 認証情報・秘密鍵・`.env` / `secrets/` は読み込みません。
- 会話で確定していないプロジェクト事実（担当・期日・結論など）を勝手に埋めません。
- Codex は `approval_policy` により状態変更時に承認を求めます。OpenCode は読み取り系の `specdojo` のみ許可し、その他の `specdojo` 実行は都度確認します。

push の入口は `npx specdojo guarded-push --project <id> [--repo <name>] [--branch <branch>] [--remote <name>]` です。まず同じ引数の `npx specdojo push-range` でブランチ・remote・commit の範囲と件数を提示し、その送信ごとに承認を得てから、表示された `Tip` の SHA を `--expect` に付けて `guarded-push` を実行します。`push-range` は表示だけで送信しないため、権限の設定で許可しておけば確認なしに流せます。`guarded-push` は、`--dry-run` を付けても確認の対象です。承認後にブランチの先端や送信先・範囲が変わった場合は、表示と承認をやり直します。`git push` の deny と executor・reporter の禁止は維持します。

送れるブランチの範囲は [[specdojo:git-branching-standard|Git ブランチ運用標準]] の `対話型オーケストレーターの push の範囲` を、引数と検査の詳細は [[specdojo:command-reference-orchestrator|CLIコマンドリファレンス（オーケストレーター）]] の `guarded-push（範囲を守る push）` と `push-range（送る範囲の表示）` を参照してください。

現在の指示本文と、Claude Code・Codex・OpenCode・Antigravity の配布設定は、プロジェクトリポジトリの push と、`--repo` を付けるプロダクトリポジトリの push の両方で、この入口に対応済みです。対応前の設定を使い続けている既存リポジトリに限り、利用者の承認のもと指示本文と権限設定を更新するまで、push を利用者へ引き渡してください。

他の agent が claim したまま停止した task は、`exec release --by specdojo-orchestrator --force` で戻せます。CLI が claim の runner PID の終了を確認し、現在の project の run lock を検査してから解除します。動作中または判定不能の場合は拒否理由に従い、人の `--force` に引き継ぎます。`--by` に人の名前を代用しません。`--reset-worktree` と `--all-blocked` は、引き続き利用者の承認を得てから使います。判定情報のない旧 claim などの制約は [[specdojo:command-reference-exec|CLIコマンドリファレンス（exec）]] を参照してください。

## 5. 設定ファイルの構成

この章は SpecDojo 本体（specdojo-cli）の保守者向けです。パスとコマンドは specdojo-cli のリポジトリのもので、利用リポジトリでの操作には要りません。

指示本文（システムプロンプト）の正本を1ファイルに集約し、各 agent CLI の設定はその本文を埋め込む薄いラッパーとしています。環境ごとの設定形式は非互換のため、単一のネイティブ設定ファイルを共有することはできません。リポジトリ内で使うラッパーと `config scaffold` の provider テンプレートに加え、利用者が agy を直接起動するための配布本文も同じ正本から生成します。正本と各ラッパーのパスは [[sysd-orchestrator-agent-settings|SpecDojo オーケストレーターエージェント設定]] の `設定ファイル構成` を参照してください。

本文を変更する場合は、次の手順で全環境を同期します。

1. SSOT の `.agents/specdojo-orchestrator.agent.md` を編集します。
2. `npm run orchestrator:sync` を実行し、環境別ラッパーと配布テンプレートへ本文を生成します。
3. `npm run lint:orchestrator-sync` を実行し、すべての同期対象が SSOT とバイト単位で一致することを確認します。

skill の正本 `.agents/skills/<name>/` と Claude Code のラッパー `.claude/skills/<name>/` も、同じ `npm run orchestrator:sync` でファイル全体を `templates/agent-skills/` と `templates/claude/skills/` の配布原本へ写します。写す対象は一覧に書かず、両方の置き場の `specdojo-` で始まるディレクトリを走査して決めるため、skill を足すときは正本とラッパーを対で置くだけで済みます。`specdojo-` で始まらない skill（例: prj-0001 だけで使う `prj-0001-` の skill）は配りません。配布原本は手で直しません。`npm run lint:orchestrator-sync` は次を検出します。

- 写し漏れと正本との食い違い
- 正本から消えた skill の写し（`orchestrator:sync` が配布原本から消します）
- 正本とラッパーの片方しかない skill
- 本文が skill を呼ぶ行に、skill の名前と正本のパス（`.agents/skills/<name>/SKILL.md`）の両方が無いこと、または配らない skill・正本の無い skill を呼んでいること

skill の `description` は、どちらの言語で話しかけられても選ばれるよう、日本語の後に英語でも書きます。合わせて 1024 文字（Agent Skills の仕様の上限）以内に収め、正本とラッパーで同じ文にします。

本文の呼び出しの一文は「skill `<name>`（`.agents/skills/<name>/SKILL.md`）に従う」の形で書きます。native の仕組みで skill が出てこない環境（native の一覧に出ない場合など）でも、パスを読めば同じ手順を参照できます。同期と検査の実装は `tools/validate-orchestrator-sync.mjs` を正本とします。pre-commit hook は対象ファイルの変更時に `npm run orchestrator:sync` を実行し、本文の反映漏れを自動で補います。モデル・権限・provider の変更は本文ではなく、各ラッパーの frontmatter / TOML 側で行います。
