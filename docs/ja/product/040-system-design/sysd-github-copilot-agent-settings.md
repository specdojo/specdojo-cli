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

SpecDojo CLI と GitHub Copilot CLI / Copilot cloud agent を組み合わせてマルチエージェント実行を行うための設定・構成を定義する。

## 1. 設計方針

共通の責務分担、実行フロー、割り当て、失敗処理、worktree は [エージェント共通設定](sysd-agent-settings.md) に従う。本書では GitHub Copilot 固有の設定だけを定義する。

GitHub Copilot は GitHub アカウント、Copilot CLI、GitHub.com の cloud agent、Copilot code review、リポジトリ custom instructions を組み合わせて利用できる。SpecDojo の自動実行では Copilot CLI の非対話実行を使用し、GitHub.com 上の cloud agent / code review でも同じリポジトリ指示を参照できるようにする。exec で使うのは、Web 検索が要らず、モデルの選択を Copilot に任せてよいタスクとする。Web 検索やモデルの指定が要るタスクは [Claude Code](sysd-claude-agent-settings.md) や [Codex](sysd-codex-agent-settings.md) を、入力を外部へ送れない作業は [OpenCode](sysd-opencode-agent-settings.md) のローカルモデルを使う。

- **非対話実行は `copilot -p`**: TUI を起動せず、タスクプロンプトを渡して応答後に終了する。`--no-ask-user` を指定し、追加質問を待たずに自動実行する。
- **モデルは自動選択に任せる**: 無人実行の command template は `--model auto` とし、member に `model` を持たせない。
- **usage と quota は分けて扱う**: JSONL、`/usage`、OTel で usage / cost / AIU は観測できるが、premium request の残量や reset 時刻を共通 API として前提にしない。
- **リポジトリ共通指示は `.github/copilot-instructions.md`**: Copilot Chat、Copilot CLI、cloud agent、code review が共有するプロジェクト概要、検証コマンド、安全規則を定義する。
- **パス別指示は `.github/instructions/*.instructions.md`**: Markdown、TypeScript、Vitest、SpecDojo exec workflow など、対象ファイルに応じたルールを定義する。
- **custom agent は `.github/agents/*.md`**: Copilot CLI / cloud agent で明示的に選択する agent profile として使用する。exec の無人実行では `--agent` を指定せず、共通指示（`copilot-instructions.md` / `AGENTS.md`）と plan だけで動作させる。
- **権限は command で最小化する**: `--allow-tool` と `--deny-tool` を `.specdojo/exec-defaults.yaml` の command template に定義する。`--allow-all`、`--allow-all-tools`、`--allow-all-paths`、`--yolo` は通常運用で使用しない。
- **CLI 設定は個人設定を優先する**: 共有可能な指示と agent profile は `.github/` に置く。認証、保存済み権限、session、個人設定は `~/.copilot/` または `.github/copilot/settings.local.json` に置き、リポジトリへコミットしない。

## 2. 責務分担

3層の共通責務は親設計に従う。Copilot agent は、Copilot 固有の custom instructions、custom agent、モデル、ツール許可を使用して plan を処理する。claim、complete、reopen、block、並列起動、worktree 管理は行わない。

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
│  └─ agents/                          # Chat / cloud agent 用（exec は使わない）
│     ├─ copilot-edit-agent.md
│     ├─ copilot-review-agent.md
│     ├─ copilot-expert-edit-agent.md
│     └─ copilot-expert-review-agent.md
```

個人設定、認証情報、保存済み権限、session は `~/.copilot/` に置き、リポジトリへコミットしない。リポジトリ配下に個人上書きを置く場合は `.github/copilot/settings.local.json` を使用し、gitignore で除外する。

SpecDojo の project management 配下と worktree の共通構成は親設計を参照する。

## 5. 認証・モデル設定

### 5.1. 認証方法

| 方式                        | 用途                            | 設定方法                                    |
| --------------------------- | ------------------------------- | ------------------------------------------- |
| GitHub サインイン           | 個人開発・対話利用              | `copilot` の `/login` または CLI 認証       |
| `COPILOT_GITHUB_TOKEN`      | CI/CD・自動化                   | 実行プロセスだけに環境変数を注入            |
| `GH_TOKEN` / `GITHUB_TOKEN` | GitHub CLI / Actions 連携       | `COPILOT_GITHUB_TOKEN` が未指定の場合に利用 |
| Copilot cloud agent         | GitHub.com 上の issue / PR 作業 | GitHub の Copilot plan と repository access |

token はジョブ全体の常設環境変数にせず、`copilot -p` 実行時だけ注入する。`~/.copilot/config.json` と `~/.copilot/permissions-config.json` は個人環境の状態として扱い、コミットしない。

### 5.2. モデル選択

exec は `--model auto` で起動し、モデルの選択を Copilot に任せる。Copilot Chat / cloud agent で使う custom agent は frontmatter の `model` で指定する（「エージェント一覧」を参照）。custom agent のモデル名は Copilot の更新に合わせて見直す。

## 6. `.github/copilot-instructions.md` 設計

`.github/copilot-instructions.md` は repository-wide custom instructions である。GitHub.com、Copilot CLI、Copilot Chat、cloud agent、code review の共通入口になるため、対象を限定しないプロジェクト概要、基本方針、検証コマンド、安全規則だけを置く。

実際のファイル: `.github/copilot-instructions.md`

記述内容は次に限定する。

- SpecDojo が TypeScript 製 CLI、schema、ドキュメント体系であること。
- 変更前に関連設計書と既存パターンを読むこと。
- `src/`、`tests/`、`docs/` の主要な検証コマンド。
- `.env`、`secrets/`、認証情報、破壊的 Git 操作、`git push` の禁止。
- タスク固有手順は issue、PR、exec plan を正本とすること。

`AGENTS.md` も Copilot CLI の agent instructions として読み込まれるため、同じ安全規則を矛盾なく保つ。`.github/copilot-instructions.md` は Copilot 向けにビルド・検証・リポジトリ構造を補足する位置づけとし、`AGENTS.md` を置き換えない。

## 7. `.github/instructions/*.instructions.md` 設計

path-specific custom instructions は `.github/instructions` 配下の `NAME.instructions.md` に置き、frontmatter の `applyTo` で適用対象を指定する。

SpecDojo CLI のリポジトリが持つファイルは次のとおり。利用プロジェクトは、自身の対象に合うものだけを置く。

| ファイル名                               | 適用対象                                      | 用途                        |
| ---------------------------------------- | --------------------------------------------- | --------------------------- |
| `markdown.instructions.md`               | `docs/**/*.md`                                | Markdown 共通記述ルール     |
| `rulebook.instructions.md`               | `docs/ja/specdojo/rulebooks/**/*-rulebook.md` | rulebook 作成・更新手順     |
| `sample.instructions.md`                 | `docs/ja/specdojo/samples/**/*-sample.md`     | sample 作成・更新手順       |
| `specdojo-exec-workflow.instructions.md` | `docs/ja/projects/` 配下の exec 作業で参照    | exec plan / result 実行手順 |
| `typescript.instructions.md`             | `{src,tools,tests,scripts}/**/*.ts`           | TypeScript 実装ルール       |
| `vitest.instructions.md`                 | `tests/**/*.test.ts`                          | Vitest テスト記述ルール     |

path-specific instructions は cloud agent と code review の双方で使われる。レビューに適用したくない指示を追加する場合は、frontmatter の `excludeAgent` を検討する。

## 8. `.github/agents/*.md` エージェント定義

Copilot custom agent は `.github/agents/<name>.md` に YAML frontmatter と prompt 本文で定義する。`description` は必須、`name` は表示名である。ファイル名から `.md` を除いた値が、`copilot -p --agent <name>` の指定名になる。

frontmatter では `tools` と `model` を指定できる。`tools` は agent が利用可能なツールの絞り込みであり、実行時の自動許可ではない。自動実行時の許可・拒否は `.specdojo/exec-defaults.yaml` の command template に `--allow-tool` / `--deny-tool` として定義する。

本節の custom agent は Copilot Chat / cloud agent で人が選ぶ用途である。exec の command template は `--agent` を指定しないため、`specdojo exec run` の worker 選択にも、executor / reporter の役割分担にも関与しない。

### 8.1. frontmatter フィールド

| フィールド                 | 必須 | 説明                                                                    |
| -------------------------- | ---- | ----------------------------------------------------------------------- |
| `name`                     | -    | 表示名。省略時はファイル名が使われる                                    |
| `description`              | ○    | agent の用途と能力                                                      |
| `target`                   | -    | `vscode` / `github-copilot`。省略時は両方に適用                         |
| `tools`                    | -    | `read`、`edit`、`search`、`execute`、`web` など                         |
| `model`                    | -    | 使用モデル。省略時は既定モデルを継承                                    |
| `disable-model-invocation` | -    | 自動呼び出しを無効にし、手動選択だけにする。今の 4 定義は指定していない |
| `user-invocable`           | -    | ユーザーが手動選択できるかを制御する                                    |

本文には、標準入力で渡された plan に従うこと、agent 自身で claim / complete / reopen / block を行わないこと、事実を捏造しないことだけを定める。対象成果物、owner 観点、検証、正常・異常終了条件は edit / review plan を正本とする。

### 8.2. `copilot-edit-agent.md`

標準 edit agent は、人が Chat / cloud agent で渡した plan に従って成果物を更新する。

### 8.3. `copilot-review-agent.md`

標準 review agent は、成果物を変更せずに検証し、所見と判定をまとめる。

### 8.4. `copilot-expert-edit-agent.md`

高性能 edit agent は複雑な分析・アーキテクチャ判断・詳細設計が必要な作業を担当する。

### 8.5. `copilot-expert-review-agent.md`

高性能 review agent は精度が重要な多観点レビューを担当し、成果物を変更しない。

### 8.6. エージェント一覧

実際のファイルは `.github/agents/` 配下にある。

| ファイル名                       | `--agent` 指定名              | モデル              | tools                                      | 用途          |
| -------------------------------- | ----------------------------- | ------------------- | ------------------------------------------ | ------------- |
| `copilot-edit-agent.md`          | `copilot-edit-agent`          | `claude-sonnet-4.6` | `read`, `edit`, `search`, `execute`, `web` | 標準 edit     |
| `copilot-review-agent.md`        | `copilot-review-agent`        | `claude-sonnet-4.6` | `read`, `search`, `execute`, `web`         | 標準 review   |
| `copilot-expert-edit-agent.md`   | `copilot-expert-edit-agent`   | `gpt-5.4`           | `read`, `edit`, `search`, `execute`, `web` | expert edit   |
| `copilot-expert-review-agent.md` | `copilot-expert-review-agent` | `gpt-5.4`           | `read`, `search`, `execute`, `web`         | expert review |

review agent には `edit` tool を含めない。ただし CLI の tool filter は権限境界ではなく利用可能ツールの制御であるため、実行コマンドでも成果物変更を許可しない方針を併用する。

## 9. エージェント割り当て設定

### 9.1. 起動コマンドの設計

起動コマンドは [[sysd-cross-cutting-policy|システム設計横断ルール]] の `scp-CFG-001` に従い、`.specdojo/exec-defaults.yaml` の `providers.copilot` で定義する。`.specdojo/agent-members.yaml` の member には `command` を書かない。executor / reporter とも同一の許可リスト構成のため、プレースホルダと `command_params` は使わない。権限設計の根拠は [specdojo:exec-config-guide](../../specdojo/guides/exec-config-guide.md) の `agent 権限とプロンプトインジェクション対策` を正本とする。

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

- `-p "$(cat)"`: `-p` は引数必須のため、標準入力で渡される plan を `$(cat)` で受ける。
- `--allow-tool write`: write はパス単位に絞れないため review でも許可し、成果物変更の境界は specdojo CLI の commit 許可リスト（review は result のみ）で作る。
- shell は読み取り系・検証系のみの許可リストとし、git の変更系（`git add` / `git commit` / `git push` / `git reset`）と `guarded-push` は deny 優先の保険として明示 deny する。引数付きのコマンドにも当たるよう、素の形と `:*` 付きの形を並べる。
- `--sync-session=off --disable-builtin-mcps`: セッション履歴の同期と組み込み GitHub MCP server の外部アクションを無効化し、外部送信面を閉じる。
- URL アクセスは許可しない（`--allow-url` を追加しない）ため、member に `web_search` capability を持たせない。
- `--allow-all`、`--allow-all-tools`、`--allow-all-paths`、`--yolo`、環境変数 `COPILOT_ALLOW_ALL` は権限を広げすぎるため使用しない。

member は `copilot-executor`（`mode: edit`）、`copilot-review-executor`（`mode: review`）、`copilot-reporter`（`stage_role: reporter`）の 3 つで、モデル系統を持たないため別名を設けない。属性の全文は `templates/init-agent-members.yaml` を正とする。

`disabled: true` の member は自動選択の候補から外れ、名前で指定しても起動しない。SpecDojo 本体のプロジェクトは、運用検証が済むまで 3 つとも `disabled: true` にしている。

_UNDECIDED_: 本体のプロジェクトで `disabled` を外す条件（確認する範囲、課金の上限、判断者）は決まっていない。

### 9.2. `sch-strategy-<track>.yaml`

phase の共通契約は親設計に従う。copilot member は URL アクセスを許可しないため `capabilities: []` であり、`capabilities: [web_search]` を要求する phase の候補にならない。Web 検索が必要な phase は他 provider（claude / codex / opencode）の agent が担当する。

### 9.3. `.specdojo/exec-defaults.yaml`

共通の retry / fallback / block 方針とグローバル既定 / provider 別上書きの2層構造は親設計に従う。Copilot 固有の検出条件は `providers.copilot.rate_limit_detection` に置き、`.specdojo/agent-members.yaml` で `provider: copilot` の member に適用する。

```yaml
providers:
  copilot:
    rate_limit_detection:
      stderr_patterns:
        - "rate limit"
        - "429"
        - "quota"
        - "premium request"
```

Copilot の limit は、消費量ベースの premium request クォータと、需要調整の rate limit で考え方が異なる。kind への正規化は `src/exec/limit.ts`、回復の手順は [[specdojo:exec-operation-guide|exec運用ガイド]] の「レートリミット対応」を正とする。

| limit                        | 概要                                                 | reset まで | kind              | 扱い                                                        |
| ---------------------------- | ---------------------------------------------------- | ---------- | ----------------- | ----------------------------------------------------------- |
| rate limit                   | 高需要時の公平利用のためのスロットリング             | 秒〜分     | `rate_limit`      | 別候補への切り替えか、待機して再試行                        |
| premium request 月次クォータ | 消費量ベースの月次枠。枠の大きさは契約プランで決まる | 月次       | `quota_exhausted` | run 内で待たない。明示の reset 時刻が無ければ人の判断で再開 |

premium request の超過後も Copilot 側で別モデルに切り替わって継続する場合があり、その run は失敗しない限り制限として扱わない。残量は `/usage` を人が確認する補助情報とする。自動制御は stderr の文言だけで判定し、汎用的な `exit_codes: [1]` は使わない。

_ASSUMPTION_: `quota`・`premium request` の実文言は、本体のプロジェクトで Copilot を無効にしているため未観測である。有効化の後、最初に観測した stderr で pattern を確かめる。

実際のファイル: `.specdojo/exec-defaults.yaml`

### 9.4. `exec run` による実行

共通の実行コマンドは親設計を参照する。Copilot member は phase の `capabilities` / `proficiency` と `.specdojo/agent-members.yaml` の属性により自動選択される。

memberを明示して実行する場合は、段ごとに nickname を指定する。`stage_role` を持つ member を `--by` に渡すと拒否される。

```bash
specdojo exec run --executor-by copilot-executor --reporter-by copilot-reporter --task <task-id>
```

## 10. 非対話実行と出力

`copilot -p` は prompt mode で実行し、完了後に終了する。`--no-color` は装飾出力を抑制し、標準出力をログで扱いやすくする。`--output-format=json` を指定すると JSONL 出力を利用できる。

Copilot CLI には `/usage` と OpenTelemetry monitoring があり、token usage、cost、AIU、session shutdown 時の集計値を観測できる。これらは実績値の可観測性として扱い、残り quota や premium request 残数の真値とは分離する。

「起動コマンドの設計」の渡し方では plan 全体が引用済みの単一引数になるため、YAML frontmatter の `---` がコマンドラインオプションとして誤認されない。

非対話実行では新しい承認要求や質問に応答できない。必要な操作が許可範囲を超える場合は、許可を広げて再実行せず非0で終了し、runner に block 判断を戻す。

## 11. worktree 分離セットアップ

worktree のライフサイクル、配置、ブランチ名、イベントファイル名は親設計に従う。edit worker の並列実行では worktree を使用する。review worker と reporter は成果物・result とも変更しないため、成果物競合防止を目的とした worktree 分離は不要とする。

## 12. 公式仕様参照

- [Adding repository custom instructions for GitHub Copilot](https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/add-custom-instructions/add-repository-instructions)
- [Adding custom instructions for GitHub Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-custom-instructions)
- [Running GitHub Copilot CLI programmatically](https://docs.github.com/en/copilot/how-tos/copilot-cli/automate-copilot-cli/run-cli-programmatically)
- [GitHub Copilot CLI command reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference)
- [Custom agents configuration](https://docs.github.com/en/copilot/reference/custom-agents-configuration)
- [GitHub Copilot CLI configuration directory](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-config-dir-reference)

## 13. 検証観点・関連文書

| 観点             | 検証先・期待結果                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------ |
| 無効化           | `tests/src/exec/agent-config-command.test.ts`。`disabled` の member を名前指定でも候補切り替えでも起動しない |
| 段の指定         | `tests/src/exec/run/resolve-command.test.ts`。`--by` での段の取り違えを拒む                                  |
| 配布             | `tests/src/shared/provider-scaffold.test.ts`。スニペットと orchestrator を配置し、既存ファイルを上書きしない |
| 有効化の前の確認 | 次の手順。`disabled: true` のままでは dry-run もコマンドの解決で止まり、起動引数を確かめられない             |

有効化は次の順で確かめ、期待結果を満たさなければ `disabled: true` に戻す。

1. feature ブランチの `.specdojo/agent-members.yaml` で、使う executor と reporter の `disabled` を外す。
2. `specdojo exec run --executor-by copilot-executor --reporter-by copilot-reporter --task <task-id> --dry-run` を流す。両段の起動引数が `.specdojo/exec-defaults.yaml` の `--allow-tool` / `--deny-tool` と一致し、`--allow-all` 系と `--allow-url` がなければ合格とする。
3. 影響の小さい 1 タスクを `--worktree` で実行する。許可していない操作が実行されたログがなく、runner の保護設定・Git 状態の検査を通り、親検証・reporter・統合まで進めば合格とする。

全体の所在は [[sysd-index|システム設計索引]]、失敗と再開の順序は [[sysd-critical-flows|システム設計重要フロー]]、CLI の更新は [[opr-agent-cli-update|外部エージェントCLI更新]] を参照する。
