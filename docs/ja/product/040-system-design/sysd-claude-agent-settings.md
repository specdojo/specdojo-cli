---
specdojo:
  id: sysd-claude-agent-settings
  type: architecture
  status: draft
  rulebook: specdojo:sysd-rulebook
  part_of:
    - sysd-agent-settings
---

# Claude Code エージェント設定

SpecDojo CLI と Claude Code を組み合わせてマルチエージェント実行を行うための設定・構成を定義する。

## 1. 設計方針

共通の責務分担、実行フロー、割り当て、失敗処理、worktree は [エージェント共通設定](sysd-agent-settings.md) に従う。本書では Claude Code 固有の設定だけを定義する。

Claude Code は Anthropic のクラウドモデルを使用する。Web 検索が必要なタスクや、権限をパス・コマンド単位で絞りたい無人実行に適する。入力を外部へ送れない作業は [OpenCode](sysd-opencode-agent-settings.md) のローカルモデルを使う。

- **認証**: `claude auth login` または `ANTHROPIC_API_KEY` を使う（「認証方法」を参照）。
- **用途別モデル分担**: 標準作業（edit/review）を `sonnet`、複雑な設計判断・詳細分析を `opus` で分担する。`opus` より上の段は、名簿に `proficiency: frontier` の member を足した場合だけ、明示の要求で使う（`scp-SEL-001`）。
- **エージェント定義は `.claude/agents/*.md`**: YAML frontmatter で役割ごとのツールを設定し、本文には最小限の実行契約を記述する。モデルは member の `model` を起動時の `--model` へ渡し、タスク固有の指示は edit / review plan を正本とする。
- **非対話モード（print mode）**: `claude -p --agent <name>` で TUI を起動せず、タスクプロンプトを渡して応答後に終了する。自動化・CI 用途の標準方式。
- **制限情報は print mode の結果で扱う**: JSON / stream-json 出力、認証 status、予算上限は利用できるが、provider quota の残量や reset 時刻を返す専用 status API は前提にしない。
- **プロジェクト共通ルールは `CLAUDE.md`**: セッション開始時に自動読み込みされる。エージェント固有の指示は `.claude/agents/` に分離する。

## 2. 責務分担

3層の共通責務は親設計に従う。Claude Code agent は、Claude 固有の Web ツール、権限モード、モデル、agent 定義を使用して plan を処理する。claim、complete、reopen、block、並列起動、worktree 管理は行わない。

## 3. 全体フロー

```text
specdojo exec run
   → providers.claude の command template から解決した claude -p --agent <role> --model <model> を起動
   → plan を標準入力で渡す
   → executor が成果物を編集・検証する（review は読み取りと検証だけ）
   → 親 runner の検証後、reporter が構造化結果を返し、runner が result へ反映する
```

edit / review の選択と終了後の状態遷移は親設計に従う。

## 4. ディレクトリ構成

```text
repo-root/
├─ CLAUDE.md                          # プロジェクト共通ルール（全エージェント共有）
├─ .specdojo/
│  └─ claude/
│     ├─ settings.edit.json           # edit executor 用権限
│     ├─ settings.orchestrator.json   # 対話型 orchestrator 用権限
│     ├─ settings.review.json         # review executor 用権限
│     └─ settings.report.json         # reporter 用の読み取り専用権限
├─ .claude/
│  ├─ settings.json                   # 権限のデフォルト（チーム共有）
│  ├─ settings.local.json             # 個人ローカル設定（gitignore）
│  ├─ rules/
│  │  └─ *.md                         # パス別ルール（既存）
│  └─ agents/
│     ├─ claude-executor.md        # pipeline executor（edit）定義
│     ├─ claude-review-executor.md # pipeline executor（review）定義
│     └─ claude-reporter.md        # pipeline reporter 定義
```

SpecDojo の project management 配下と worktree の共通構成は親設計を参照する。

## 5. 認証・API設定

### 5.1. 認証方法

利用場面に応じて次から選ぶ。

| 方式              | 用途                                     | 設定方法                     |
| ----------------- | ---------------------------------------- | ---------------------------- |
| Claude サブスク   | 個人開発・試験運用                       | `claude auth login`          |
| Anthropic API Key | CI/CD・自動化・チーム共有環境            | `ANTHROPIC_API_KEY` 環境変数 |
| 長期 OAuth Token  | CI スクリプト（サブスク経由の API 利用） | `claude setup-token` で生成  |

CI で API key を使う場合は、実行環境の secret から環境変数へ注入し、リポジトリへ保存しない。

### 5.2. モデル選択

モデルのエイリアスまたはフルモデル ID は `.specdojo/agent-members.yaml` の実体 member の `model` に指定し、起動時に `--model` で渡す。agent 定義はモデルを持たないため、同じ役割の定義を Sonnet と Opus で共有できる。

| エイリアス | 用途                                     |
| ---------- | ---------------------------------------- |
| `sonnet`   | 標準的な文書作成・実装・レビュー（推奨） |
| `opus`     | 複雑な分析・アーキテクチャ判断           |
| `haiku`    | 軽量な確認・整形処理                     |

エイリアスの解決先は Claude Code 側で決まるため、モデル更新時も名簿と agent 定義を変えなくてよい。版を固定する場合だけフルモデル ID を書く。

## 6. `.claude/settings.json` 設定

`.claude/settings.json` はプロジェクト全体で共有する設定ファイル。`allow`（specdojo/git/npm/Read/Web）と `deny`（.env/secrets/git push 等）でセッションレベルの権限デフォルトを定義し、モデルは持たない。`disableBypassPermissionsMode: "disable"` で `bypassPermissions` での起動も拒否する。無人実行の権限は `--settings` で渡す役割別の設定（「起動コマンドの設計」）が加わる。

実際のファイル: `.claude/settings.json`

## 7. `CLAUDE.md` 設計

`CLAUDE.md` はリポジトリルートに置き、コンテキストに関わらず常に読み込まれる。そのため、リポジトリ内のどの作業にも共通する最小限のルールに限定し、特定ディレクトリ・特定ワークフローにしか適用されない指示を混在させない。

- **`CLAUDE.md`（リポジトリルート）**: Language・Project Policy・Safetyなど、SpecDojo ツール自体の開発作業を含むあらゆる作業に共通するルールのみを記述する。100行以内を目安にする。
- **SpecDojo exec ワークフロー固有の指示**: `claim` 手順、exec plan・result ファイルの参照・記入手順など、SpecDojo exec タスク実行時にのみ必要な指示は `CLAUDE.md` に含めない。`.claude/rules/*.md` に `paths` frontmatter（例: `docs/ja/projects/**`）でスコープを限定したルールファイルとして分離し、対象ディレクトリ配下を扱う場合にのみ読み込まれるようにする。`.claude/rules/markdown.md` の構成（パス限定 + 参照リンクのみの薄いラッパー）を踏襲する。
- **エージェント固有の指示**: 役割ごとのツールと最小実行契約は `.claude/agents/*.md` に置く。モデルは agent member に置き、対象成果物、owner 観点、検証、終了条件は edit / review plan に置いて重複記載しない。

こうすることで、SpecDojo ツール自体のソースコード実装（`src/`、`tests/` 等）のように exec ワークフローと無関係な作業でも、不要なワークフロー指示が常に読み込まれる事態を避けられる。

実際のファイル: `CLAUDE.md`

## 8. エージェント定義ファイル設計

エージェントは `.claude/agents/<name>.md` に YAML frontmatter とシステムプロンプトで定義する。`name` フィールドが `--agent` フラグで参照される識別子になる。

システムプロンプトは、標準入力で渡された plan に従うこと、agent 自身で claim / complete / reopen / block を行わないこと、事実を捏造しないことだけを定める。タスク固有の実行手順と判定基準は plan を正本とする。

### 8.1. frontmatter フィールド一覧

| フィールド       | 必須 | 説明                                                                                                      |
| ---------------- | ---- | --------------------------------------------------------------------------------------------------------- |
| `name`           | ○    | 一意の識別子（英小文字・ハイフンのみ）。`--agent` フラグで参照する                                        |
| `description`    | ○    | Claude が自動委譲を判断するための説明文                                                                   |
| `tools`          | -    | 使用可能なツールのリスト（省略時は全ツールを継承）                                                        |
| `model`          | -    | pipeline の役割定義では指定しない。agent member の `model` を CLI の `--model` で渡す                     |
| `permissionMode` | -    | pipeline の役割定義では指定しない。権限は `--settings` の役割別設定で決め、`bypassPermissions` は使わない |
| `maxTurns`       | -    | エージェントの最大ターン数                                                                                |

member は全員 `stage_role`（`executor` / `reporter`）を持つ pipeline 構成とし、単体で edit/review を完結する legacy 構成は使わない。`stage_role: executor` は成果物の編集・検証だけを行い result を更新せず、`stage_role: reporter` は executor の evidence から構造化 result を作るだけでファイルへは一切書き込まない（Edit/Write ツールを持たない）。executor の edit/review と reporter の report は、起動時の `--settings` プロファイルで権限を分離する。

対話型 orchestrator は pipeline member ではないため、`.specdojo/claude/settings.orchestrator.json` を使う。executor 用の `settings.edit.json` は親 runner・hook・CI・agent 設定などの保護対象を編集できないため、利用者の承認後に設定を変更する orchestrator へ流用しない。orchestrator 用設定は編集対象を制限せず、`git push` と GitHub CLI の書き込み操作を deny し、`specdojo guarded-push` は都度の確認（ask）、`gh pr view` などの読み取りと、送る範囲を表示するだけの `specdojo push-range`、起動時に読むだけの `specdojo orchestrator brief` は allow とする。

### 8.2. `claude-executor.md`

モデルに依存しない pipeline executor（edit）。executor plan を読んで対象成果物の編集と検証だけを行い、result は更新しない。`.specdojo/claude/settings.edit.json` はリポジトリ全体への Edit を許可し、agent の権限や親 runner・hook・CI の実行内容を変更できる保護対象を deny する。runner も終了後に同じ保護対象への書き込みを検査する。

実際のファイル: `.claude/agents/claude-executor.md`

### 8.3. `claude-review-executor.md`

モデルに依存しない pipeline executor（review）。review plan の各観点に従って成果物をレビューするが、成果物・result のいずれにも書き込まない（`tools` に Edit/Write を含まない）。レビュー結果は evidence として reporter へ引き継ぐ。

`.specdojo/claude/settings.review.json` で起動する。設定上は result 配下への Edit を許可するが、review executor 自体の tools に Edit/Write を含めないためファイルは変更しない。

実際のファイル: `.claude/agents/claude-review-executor.md`

### 8.4. `claude-reporter.md`

モデルに依存しない pipeline reporter。渡された evidence だけから指定スキーマの構造化結果を返す。`tools: Read, Glob, Grep` のみでファイルへは一切書き込まない（result への反映は runner が行う）。edit/review どちらの executor の後段にも使う。`.specdojo/claude/settings.report.json` で起動し、Edit/Write と `git add` / `git commit` を明示的に deny する。

実際のファイル: `.claude/agents/claude-reporter.md`

### 8.5. エージェント一覧

| ファイル名                  | `name`                   | モデル指定 | tools（主要）                                  | stage_role | 用途                               |
| --------------------------- | ------------------------ | ---------- | ---------------------------------------------- | ---------- | ---------------------------------- |
| `claude-executor.md`        | `claude-executor`        | CLI        | Read, Edit, Write, Bash, WebSearch/Fetch       | executor   | 文書作成・実装（edit）             |
| `claude-review-executor.md` | `claude-review-executor` | CLI        | Read, Bash, WebSearch/Fetch（Edit/Write なし） | executor   | done_criteria のレビュー（review） |
| `claude-reporter.md`        | `claude-reporter`        | CLI        | Read, Glob, Grep（Edit/Write なし）            | reporter   | evidence からの構造化 result 生成  |

## 9. エージェント割り当て設定

エージェント割り当てのより詳細な設計は [specdojo:exec-config-guide](../../specdojo/guides/exec-config-guide.md) を参照。

### 9.1. 起動コマンドの設計

起動コマンドは [[sysd-cross-cutting-policy|システム設計横断ルール]] の `scp-CFG-001` に従い、`.specdojo/exec-defaults.yaml` の `providers.claude.command_template` で定義する。`.specdojo/agent-members.yaml` の member には `command` を書かない。

```yaml
providers:
  claude:
    command_template: "claude -p --verbose --agent {agent} --model {model} --settings .specdojo/claude/settings.{mode}.json"
    command_params:
      by_mode:
        edit: { agent: claude-executor }
        review: { agent: claude-review-executor }
        report: { agent: claude-reporter }
```

- `{agent}` は `command_params.by_mode` から役割別の agent 定義を選ぶ。モデル系統を含む member の nickname と agent 定義のファイル名は一致させない。
- `{model}` は実体 member の `model` に展開され、同じ役割ファイルを使う member 間でモデルだけを切り替える。
- `{mode}` は member の `mode` に展開され、edit / review / report 別の permission 設定 `.specdojo/claude/settings.<mode>.json` を選択する。executor（edit）は `mode: edit`、executor（review）は `mode: review`、reporter は `mode: report` を持つ。
- 役割別設定の許可範囲は「エージェント定義ファイル設計」の各定義、許可コマンドは [[specdojo:exec-config-guide|exec設定ガイド]] の「claude の edit executor に許すコマンド」を参照する。
- reporter の候補選定と `--reporter-by` の検証は `stage_role: reporter` で行う。`mode: report` は `{mode}` の展開にだけ使い、edit/review task との適格性判定には使わない。

`-p`（print mode）では権限の確認に応答できず、allow に無い操作は拒まれる。`--permission-mode bypassPermissions` で回避しない。

`.specdojo/agent-members.yaml` は、モデルを持つ実体（`members`）と従来の名前（`aliases`）の 2 段で構成する。配布する名簿の対応は次のとおりで、属性の全文は `templates/init-agent-members.yaml` を正とする。

| 実体                     | 別名                            | mode     | stage_role | proficiency | `model`  |
| ------------------------ | ------------------------------- | -------- | ---------- | ----------- | -------- |
| `sonnet-executor`        | `claude-executor`               | `edit`   | `executor` | `normal`    | `sonnet` |
| `sonnet-review-executor` | `claude-review-executor`        | `review` | `executor` | `normal`    | `sonnet` |
| `opus-executor`          | `claude-expert-executor`        | `edit`   | `executor` | `expert`    | `opus`   |
| `opus-review-executor`   | `claude-expert-review-executor` | `review` | `executor` | `expert`    | `opus`   |
| `sonnet-reporter`        | `claude-reporter`               | `report` | `reporter` | `normal`    | `sonnet` |

### 9.2. `sch-strategy-<track>.yaml`

phase の共通契約は親設計に従う。Claude Code を必要とする phase は `capabilities: [web_search]` を指定し、複雑な設計判断が必要な場合は `proficiency: expert` を指定する。

### 9.3. `.specdojo/exec-defaults.yaml`

共通の retry / fallback / block 方針とグローバル既定 / provider 別上書きの2層構造は親設計に従う。Claude 固有の検出条件は `providers.claude.rate_limit_detection` に置き、`.specdojo/agent-members.yaml` で `provider: claude` の member に適用する。

```yaml
providers:
  claude:
    rate_limit_detection:
      stderr_patterns:
        - "rate limit"
        - "429"
        - "overloaded"
        - "session limit"
```

`429 Too Many Requests` が Anthropic API の rate limit シグナル、`overloaded` はモデル負荷が高い場合に返るメッセージである。`session limit` は実行ログ（`logs/exec-auto.log`）で `You've hit your session limit · resets 4:10am (UTC)` として観測した実文言で、`rate limit` / `429` を含まない。exit 1 は agent 自身の失敗と区別できないため、汎用的な `exit_codes: [1]` は使わず、stderr の文言で検出する。

実際のファイル: [exec-defaults.yaml](../../../../.specdojo/exec-defaults.yaml)

Claude Code の limit は reset までの長さが異なるため、kind ごとに回復の扱いを変える。kind への正規化は `src/exec/limit.ts`、回復の手順は [[specdojo:exec-operation-guide|exec運用ガイド]] の「レートリミット対応」を正とする。

| limit               | 概要                                                           | reset まで | kind              | 扱い                                                                     |
| ------------------- | -------------------------------------------------------------- | ---------- | ----------------- | ------------------------------------------------------------------------ |
| rate limit（`429`） | API リクエスト過多による一時制限                               | 秒〜分     | `rate_limit`      | 別候補への切り替えか、待機して再試行                                     |
| `overloaded`        | モデル負荷が高い場合のメッセージ                               | 秒〜分     | `overloaded`      | 一時的な失敗として待機・再試行                                           |
| 5時間枠（session）  | 最初のメッセージからのローリング枠。stderr に reset 時刻を含む | 時間       | `session_limit`   | run 内で待たない。別候補が無ければ block し、読み取った reset 時刻で再開 |
| 週次上限            | 5時間枠とは別に数えるローリング7日の上限                       | 日〜週     | `quota_exhausted` | run 内で待たない。明示の reset 時刻が無ければ人の判断で再開              |

`claude auth status` で認証状態は JSON で取得できるが、provider quota の残量、session limit、reset 時刻を返す共通 CLI は前提にしない。残量や reset 時刻は `claude /usage` / `/status` で人が確認する補助情報とし、自動制御は error message と exit code に基づく正規化で行う。

### 9.4. `exec run` による実行

共通の実行コマンドは親設計を参照する。Claude Code の member は phase の `capabilities` / `proficiency` と `.specdojo/agent-members.yaml` の属性により自動選択される。

## 10. バックグラウンドセッションによる並列実行

`specdojo exec run` の並列制御と組み合わせることで、複数タスクを同時進行できる。コスト管理には `--max-budget-usd` でセッションごとの API 利用上限を設定できる（print mode のみ）。

`--output-format json` または `--output-format stream-json` を使うと、自動実行で機械可読なイベント列を取得できる。ここから turn 単位の結果や補助診断は得られるが、`--max-budget-usd` は Claude Code 側の停止条件であり、Anthropic 側 quota の残量を表すものではない。

これらを使う場合は `providers.claude.command_template` へ引数を足し、並列数とモデルに応じて1タスクあたりの上限を決める。配布する既定では指定しない。

## 11. worktree 分離セットアップ

worktree のライフサイクル、配置、ブランチ名、イベントファイル名は親設計に従う。edit executor の並列実行では worktree を使用し、成果物を変更しない review executor / reporter では不要とする。

## 12. 検証観点・関連文書

| 観点               | 検証先・期待結果                                                                                            |
| ------------------ | ----------------------------------------------------------------------------------------------------------- |
| 起動コマンド       | `tests/src/exec/agent-config-command.test.ts`。実体の `model` と `mode` ごとの agent 定義・設定が展開される |
| 許可コマンドの追加 | `tests/src/exec/agent-config-allow-commands.test.ts`。`allow_commands` が edit だけに加わる                 |
| 配布               | `tests/src/shared/provider-scaffold.test.ts`。agent 定義と役割別設定が配置され、既存ファイルを上書きしない  |
| 制限の検出         | `tests/src/exec/limit.test.ts`。通常の失敗を制限と扱わず、kind と reset 時刻を読み取る                      |
| 設定変更後の解決   | `specdojo exec run --task <task-id> --dry-run`。意図した実体・`--model`・`--settings` が表示される          |

全体の所在は [[sysd-index|システム設計索引]]、失敗と再開の順序は [[sysd-critical-flows|システム設計重要フロー]]、CLI の更新は [[opr-agent-cli-update|外部エージェントCLI更新]] を参照する。
