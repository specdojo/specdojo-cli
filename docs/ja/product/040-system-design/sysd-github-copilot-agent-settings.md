---
specdojo:
  id: sysd-github-copilot-agent-settings
  type: architecture
  status: draft
  rulebook: specdojo:sysd-rulebook
  part_of:
    - sysd-agent-settings
---

# GitHub Copilot エージェント設定

SpecDojo の実行で GitHub Copilot を使うための、固有の設定と構成を定義する。自分のプロジェクトで Copilot を設定する利用者と、配布する設定や CLI を保守する開発者が使う。

対象は Copilot CLI の非対話実行と、Copilot が読むリポジトリの指示・agent 定義とする。全 provider に共通する責務・実行フロー・割り当て・失敗処理・worktree は [エージェント共通設定](sysd-agent-settings.md)、対話型オーケストレーターは [オーケストレーターエージェント設定](sysd-orchestrator-agent-settings.md) に従い、本書の対象外とする。

## 1. 設計方針

Copilot を provider に加えるのは、特定の生成 AI 製品に過度に依存しない前提（[[prj-0001:prj-overview|プロジェクト概要]] の「前提条件」）を保ち、Copilot を契約している利用者が、同じ plan と task の状態のまま作業を任せられるようにするためである。ほかの provider が利用制限に達したときの切り替え先にもなる。

exec で使うのは、Web 検索が要らず、モデルの選択を Copilot に任せてよいタスクとする。Web 検索やモデルの指定が要るタスクは [Claude Code](sysd-claude-agent-settings.md) や [Codex](sysd-codex-agent-settings.md) を、入力を外部へ送れない作業は [OpenCode](sysd-opencode-agent-settings.md) のローカルモデルを使う。

- **非対話実行は `copilot -p`**: TUI を起動せず、応答後に終了する。`--no-ask-user` で追加質問を待たない。
- **モデルは自動選択に任せる**: command template は `--model auto` とし、member に `model` を持たせない。
- **指示は `.github/` で共有する**: Copilot CLI、Chat、cloud agent、code review が同じリポジトリ指示を読む。exec は、共通指示（`copilot-instructions.md` / `AGENTS.md`）と plan だけで動かす。
- **権限は command で最小化する**: 許可と拒否を command template に集約する（「起動コマンドの設計」を参照）。

## 2. 責務分担

3層の共通責務は親設計に従う。Copilot agent は、Copilot 固有の指示、モデル、ツール許可を使用して plan を処理する。claim、complete、reopen、block、並列起動、worktree 管理は行わない。

## 3. 全体フロー

```text
specdojo exec run
   -> providers.copilot の command template から解決した copilot -p "$(cat)" ... を起動
   -> plan を標準入力で渡す
   -> executor が成果物を編集・検証する（review は読み取りと検証だけ）
   -> 親 runner の検証後、reporter が構造化結果を返し、runner が result へ反映する
```

edit / review の選択と終了後の状態遷移は親設計に従う。

## 4. ディレクトリ構成

```text
repo-root/
├─ AGENTS.md                           # AI agent 共通プロジェクトルール
├─ .github/
│  ├─ copilot-instructions.md          # Copilot リポジトリ共通指示
│  ├─ instructions/
│  │  └─ *.instructions.md             # パス別指示
│  └─ agents/                          # custom agent の定義
│     ├─ copilot-edit-agent.md
│     ├─ copilot-review-agent.md
│     ├─ copilot-expert-edit-agent.md
│     ├─ copilot-expert-review-agent.md
│     └─ specdojo-orchestrator.md      # 対話型オーケストレーター用（本書の対象外）
```

個人設定、認証情報、保存済み権限、session は `~/.copilot/`（`config.json`、`permissions-config.json` など）に置く。リポジトリ配下に個人上書きを置く場合は `.github/copilot/settings.local.json` を使い、gitignore で除外する。どちらもコミットしない。

## 5. 認証・モデル設定

### 5.1. 認証方法

| 方式                        | 用途                            | 設定方法                                    |
| --------------------------- | ------------------------------- | ------------------------------------------- |
| GitHub サインイン           | 個人開発・対話利用              | `copilot` の `/login` または CLI 認証       |
| `COPILOT_GITHUB_TOKEN`      | CI/CD・自動化                   | 実行プロセスだけに環境変数を注入            |
| `GH_TOKEN` / `GITHUB_TOKEN` | GitHub CLI / Actions 連携       | `COPILOT_GITHUB_TOKEN` が未指定の場合に利用 |
| Copilot cloud agent         | GitHub.com 上の issue / PR 作業 | GitHub の Copilot plan と repository access |

token はジョブ全体の常設環境変数にせず、`copilot -p` 実行時だけ注入する。

### 5.2. モデル選択

exec は「設計方針」のとおり自動選択とする。custom agent のモデルは frontmatter の `model` で指定する（「エージェント一覧」を参照）。

## 6. `.github/copilot-instructions.md` 設計

Copilot の全機能の共通入口になるため、対象を限定しない次の内容だけを置く。

- SpecDojo が TypeScript 製 CLI、schema、ドキュメント体系であること。
- 変更前に関連設計書と既存パターンを読むこと。
- `src/`、`tests/`、`docs/` の主要な検証コマンド。
- `.env`、`secrets/`、認証情報、破壊的 Git 操作、`git push` の禁止。
- タスク固有手順は issue、PR、exec plan を正本とすること。

`AGENTS.md` も Copilot CLI が読み込むため、同じ安全規則を矛盾なく保つ。`copilot-instructions.md` はビルド・検証・リポジトリ構造を補足し、`AGENTS.md` を置き換えない。

## 7. `.github/instructions/*.instructions.md` 設計

パス別の指示は `NAME.instructions.md` に置き、frontmatter の `applyTo` で適用対象を指定する。SpecDojo CLI のリポジトリは、Markdown、rulebook、sample、exec workflow、TypeScript、Vitest の 6 つを持ち、適用対象は各ファイルの `applyTo` を正とする。利用プロジェクトは、自身の対象に合うものだけを置く。

この指示は cloud agent と code review の双方で使われる。レビューに適用したくない指示を追加する場合は、frontmatter の `excludeAgent` を検討する。

## 8. `.github/agents/*.md` エージェント定義

本章の 4 つの custom agent は、Copilot Chat / cloud agent で人が選ぶ用途である。exec の command template は `--agent` を指定しないため、`specdojo exec run` の member 選択にも、executor / reporter の役割分担にも関与しない。

定義は `.github/agents/<name>.md` の YAML frontmatter と prompt 本文に書く。ファイル名から `.md` を除いた値が、`--agent <name>` の指定名になる。

### 8.1. frontmatter フィールド

フィールドの一覧と既定値は「公式仕様参照」の Custom agents configuration を正とする。4 定義は、必須の `description` のほか、`name`、`target: github-copilot`、`tools`、`model` を指定する。`tools` は使えるツールの絞り込みであり、実行時の自動許可ではない。手動選択だけに限る `disable-model-invocation` は指定しておらず、自動呼び出しを禁じていない。

本文には、人が Chat の入力や cloud agent への依頼文で渡した plan に従うこと、「責務分担」で禁じる状態遷移を行わないこと、事実を捏造しないことだけを定める。今の 4 定義の文面は、plan の渡し方を「標準入力」としたままである。対象成果物、owner 観点、検証、正常・異常終了条件は edit / review plan を正本とする。

### 8.2. `copilot-edit-agent.md`

標準 edit agent は、渡された plan に従って成果物を更新する。

### 8.3. `copilot-review-agent.md`

標準 review agent は、成果物を変更せずに検証し、所見と判定をまとめる。

### 8.4. `copilot-expert-edit-agent.md`

高性能 edit agent は複雑な分析・アーキテクチャ判断・詳細設計が必要な作業を担当する。

### 8.5. `copilot-expert-review-agent.md`

高性能 review agent は精度が重要な多観点レビューを担当し、成果物を変更しない。

### 8.6. エージェント一覧

| ファイル名                       | モデル              | tools                                      |
| -------------------------------- | ------------------- | ------------------------------------------ |
| `copilot-edit-agent.md`          | `claude-sonnet-4.6` | `read`, `edit`, `search`, `execute`, `web` |
| `copilot-review-agent.md`        | `claude-sonnet-4.6` | `read`, `search`, `execute`, `web`         |
| `copilot-expert-edit-agent.md`   | `gpt-5.4`           | `read`, `edit`, `search`, `execute`, `web` |
| `copilot-expert-review-agent.md` | `gpt-5.4`           | `read`, `search`, `execute`, `web`         |

review agent には `edit` を含めない。`tools` は権限の境界ではないため、実行コマンドでも成果物変更を許可しない方針を併用する。

## 9. エージェント割り当て設定

### 9.1. 起動コマンドの設計

起動コマンドは [[sysd-cross-cutting-policy|システム設計横断ルール]] の `scp-CFG-001` に従い、`.specdojo/exec-defaults.yaml` の `providers.copilot` で定義する。`.specdojo/agent-members.yaml` の member には `command` を書かない。executor / reporter とも同一の許可リスト構成のため、プレースホルダは使わない。`command_params` は、`proficiency: frontier` の member の起動に要る空の宣言（`by_proficiency.frontier: {}`）だけを配布原本に置く。権限設計の根拠は [specdojo:exec-config-guide](../../specdojo/guides/exec-config-guide.md) の `agent 権限とプロンプトインジェクション対策` を正本とする。

次は要点だけを示す。引数の全文は配布原本 `templates/init-exec-defaults.yaml` と実際の `.specdojo/exec-defaults.yaml` を正とする。

```yaml
providers:
  copilot:
    command_template: >-
      copilot -p "$(cat)" --no-color --no-ask-user --model auto
      --sync-session=off --disable-builtin-mcps
      --allow-tool write
      --allow-tool 'shell(git status)' --allow-tool 'shell(git status:*)'
      ...
      --deny-tool 'shell(git push)' --deny-tool 'shell(git push:*)'
      ...
```

- `-p "$(cat)"`: `-p` は引数必須のため、標準入力で渡される plan を `$(cat)` で受ける。plan 全体が 1 つの引数になり、frontmatter の `---` はオプションと誤認されない。POSIX の shell が要るため、Windows では Git for Windows の `bash.exe` で動く。長い plan は Windows のコマンド行の上限で起動に失敗することがある（同ガイドの「Windows での起動」）。
- `--allow-tool write`: write はパス単位に絞れないため review でも許可し、成果物変更の境界は specdojo CLI の commit 許可リスト（review は result のみ）で作る。
- `--allow-tool 'shell(...)'`: `git status`、`npm run`、`npm test`、`specdojo` だけを許可する。`npm run` は任意の script を、`specdojo` は状態を変えるサブコマンドも通すため、読み取りと検証だけには絞れていない。状態遷移の禁止は plan の指示で、保護設定と Git 状態の変更は runner の検査（`scp-SEC-002`・`scp-GIT-004`）で補う。
- `--deny-tool`: git の変更系（`git add` / `git commit` / `git push` / `git reset`）と `guarded-push` を、deny 優先の保険として拒否する。引数付きのコマンドにも当たるよう、素の形と `:*` 付きの形を並べる。
- `--sync-session=off --disable-builtin-mcps`: セッション履歴の同期と組み込み GitHub MCP server の外部アクションを無効化し、外部送信面を閉じる。
- URL アクセスは許可しない（`--allow-url` を追加しない）ため、member に `web_search` capability を持たせない。
- `--allow-all`、`--allow-all-tools`、`--allow-all-paths`、`--yolo`、環境変数 `COPILOT_ALLOW_ALL` は権限を広げすぎるため使用しない。

member は `copilot-executor`（`mode: edit`）、`copilot-review-executor`（`mode: review`）、`copilot-reporter`（`stage_role: reporter`）の 3 つで、モデル系統を持たないため別名を設けない。属性の全文は `templates/init-agent-members.yaml` を正とする。`templates/copilot/agent-members-snippet.yaml` の 2 member（`copilot-edit-agent`・`copilot-review-agent`）は `stage_role` を持たない参照例で、executor / reporter の段には使えない。

`disabled: true` の member は自動選択の候補から外れ、名前で指定しても起動しない。SpecDojo 本体のプロジェクトは運用検証が済んでいないため、3 つとも `disabled: true` にしている。一方、`init` や `config scaffold` が導入先の名簿に書く 3 つは有効である。確認が済むまで起動させない導入先は、名簿に `disabled: true` を書き、「検証観点・関連文書」の有効化の手順を済ませてから外す。

_UNDECIDED_: 本体のプロジェクトで `disabled` を外す条件（確認する範囲、課金の上限、判断者）は決まっていない。決まるまで本体では Copilot を実行できず、利用制限の実文言も確かめられない。有効化を提案するときに、プロジェクトの登録簿に起票して決める。

### 9.2. `sch-strategy-<track>.yaml`

phase の共通契約は親設計に従う。copilot member は `capabilities: []` であるため、`capabilities: [web_search]` を要求する phase の候補にならない。

### 9.3. `.specdojo/exec-defaults.yaml`

共通の retry / fallback / block 方針とグローバル既定 / provider 別上書きの2層構造は親設計に従う。Copilot 固有の検出条件は `providers.copilot.rate_limit_detection` に置き、`stderr_patterns` は `rate limit`・`429`・`quota`・`premium request` とする。kind への正規化は `src/exec/limit.ts`、回復の手順は [[specdojo:exec-operation-guide|exec運用ガイド]] の「レートリミット対応」を正とする。

| limit                        | 概要                                                 | reset まで | kind              | 扱い                                                        |
| ---------------------------- | ---------------------------------------------------- | ---------- | ----------------- | ----------------------------------------------------------- |
| rate limit                   | 高需要時の公平利用のためのスロットリング             | 秒〜分     | `rate_limit`      | 別候補への切り替えか、待機して再試行                        |
| premium request 月次クォータ | 消費量ベースの月次枠。枠の大きさは契約プランで決まる | 月次       | `quota_exhausted` | run 内で待たない。明示の reset 時刻が無ければ人の判断で再開 |

premium request の超過後も Copilot 側で別モデルに切り替わって継続する場合があり、その run は失敗しない限り制限として扱わない。自動制御は stderr の文言だけで判定し、汎用的な `exit_codes: [1]` は使わない。`/usage`・JSONL・OpenTelemetry で観測できる token usage や cost は、premium request の残量や reset 時刻の真値ではないため、人が確認する補助情報にとどめる。

Copilot の制限の実文言は未観測である。`quota` や `429` は制限以外の出力にも当たりうるため、制限と判定された run は次のとおり切り分ける。最初に観測した制限でも同じ確認をする。

1. run のログの stderr と、block の event の `limit_kind`・`limit_raw_message` を見る。
2. 制限の通知でなければ、誤検出として失敗の原因を調べ、`stderr_patterns` を実際の通知の文言へ絞る。
3. 制限の通知なのに `limit_kind` が上の表と違えば、`src/exec/limit.ts` の判定を見直す。

### 9.4. `exec run` による実行

共通の実行コマンドと自動選択は親設計を参照する。member を明示する場合は、段ごとに nickname を指定する。`stage_role` を持つ member を `--by` に渡すと拒否される。

```bash
specdojo exec run --executor-by copilot-executor --reporter-by copilot-reporter --task <task-id>
```

## 10. 非対話実行と出力

`--no-color` は装飾出力を抑え、標準出力をログで扱いやすくする。`--output-format=json` を指定すると JSONL 出力を利用できる。

非対話実行では新しい承認要求や質問に応答できない。必要な操作が許可範囲を超える場合は、許可を広げて再実行せず非0で終了し、runner に block 判断を戻す。

## 11. worktree 分離セットアップ

worktree の共通の扱いは親設計に従う。`copilot-executor` の並列実行では worktree を使用する。`copilot-review-executor` と `copilot-reporter` は成果物・result とも変更しないため、競合防止のための分離は不要とする。

## 12. 公式仕様参照

- [Adding repository custom instructions for GitHub Copilot](https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/add-custom-instructions/add-repository-instructions)
- [Adding custom instructions for GitHub Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-custom-instructions)
- [Running GitHub Copilot CLI programmatically](https://docs.github.com/en/copilot/how-tos/copilot-cli/automate-copilot-cli/run-cli-programmatically)
- [GitHub Copilot CLI command reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference)
- [Custom agents configuration](https://docs.github.com/en/copilot/reference/custom-agents-configuration)
- [GitHub Copilot CLI configuration directory](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-config-dir-reference)

## 13. 検証観点・関連文書

テストは `npm run test:unit` で流し、該当ケースの成功を合格とする。共通の制約の検証は親設計の検証表に従う。

| 観点             | 検証先・期待結果                                                                                                                   |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 無効化           | `tests/src/exec/agent-config-command.test.ts`。`disabled` の member を名前指定でも候補切り替えでも起動しない                       |
| 段の指定         | `tests/src/exec/run/resolve-command.test.ts`。`--by` での段の取り違えを拒む                                                        |
| 配布             | `tests/src/shared/provider-scaffold.test.ts`。スニペットと orchestrator を配置し、既存ファイルを上書きしない                       |
| 許可リストの一致 | `tests/src/exec/agent-config-allow-commands.test.ts`。配布原本・スニペット・exec設定ガイドの shell の許可が一致する                |
| 利用制限の判定   | `tests/src/exec/limit.test.ts`。`rate limit` を `rate_limit` とする。`premium request` を `quota_exhausted` とするケースはまだない |
| 有効化の前の確認 | 次の手順。`disabled: true` のままでは dry-run もコマンドの解決で止まり、起動引数を確かめられない                                   |

有効化は次の順で確かめ、期待結果を満たさなければ `disabled: true` に戻す。

1. feature ブランチの `.specdojo/agent-members.yaml` で、使う executor と reporter の `disabled` を外す。
2. `specdojo exec run --executor-by copilot-executor --reporter-by copilot-reporter --task <task-id> --dry-run` を流す。両段の起動引数が `.specdojo/exec-defaults.yaml` の `--allow-tool` / `--deny-tool` と一致し、`--allow-all` 系と `--allow-url` がなければ合格とする。
3. 影響の小さい 1 タスクを `--worktree` で実行する。許可していない操作が実行されたログがなく、runner の保護設定・Git 状態の検査を通り、親検証・reporter・統合まで進めば合格とする。

Copilot CLI を更新したときは、有効な member で次に実行する前に、起動引数・モデル名・制限の文言の変更を公式仕様で調べ、手順 2・3 で確かめ直す。更新の手順と記録先は [[opr-agent-cli-update|外部エージェントCLI更新]] に従う。直すときは次をそろえる。

| 変わるもの                       | 合わせて直す先                                                                                                                                                                         |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 起動引数・許可リスト・制限の文言 | `templates/init-exec-defaults.yaml`、`templates/copilot/exec-defaults-snippet.yaml`（今は `--model auto` がない）、exec設定ガイド、利用するリポジトリの `.specdojo/exec-defaults.yaml` |
| 制限の `kind`                    | `src/exec/limit.ts`、`tests/src/exec/limit.test.ts`                                                                                                                                    |
| custom agent のモデル名          | `.github/agents/copilot-*.md`、「エージェント一覧」                                                                                                                                    |

全体の所在は [[sysd-index|システム設計索引]]、失敗と再開の順序は [[sysd-critical-flows|システム設計重要フロー]] を参照する。
