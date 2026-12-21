---
specdojo:
  id: sysd-opencode-agent-settings
  type: architecture
  status: draft
  rulebook: specdojo:sysd-rulebook
  part_of:
    - sysd-agent-settings
  based_on:
    - tsd-ollama-opencode
---

# OpenCode エージェント設定（Ollama）

SpecDojo CLI と OpenCode を組み合わせ、Ollama のローカルLLMでマルチエージェント実行を行うための設定・構成を定義する。

## 1. 設計方針

共通の責務分担、実行フロー、割り当て、失敗処理、worktree は [エージェント共通設定](sysd-agent-settings.md) に従う。本書では OpenCode と Ollama 固有の設定だけを定義する。

本設計では OpenCode の標準の接続先を、ホスト側 Ollama の `ollama-local` とする。API key と外部クラウドLLMを必要としないため、次の条件をそろえれば、入力を外部へ送れない作業に使える。一方、Ollama の稼働状態、モデルロード時間、メモリ容量が制約になる。本体のプロジェクトは grade などの試行用に oMLX の `omlx` も定義するが、配布原本には含めない。

入力を外部へ送れない作業では、既定のままだと自動選択や利用制限・接続不能の切り替えで外部 provider が選ばれ、executor は Web 検索・取得もできる。次をすべて満たしてから実行する。

| 条件                       | 設定                                                                                                                                               | 合格の確認                                                                        |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 両段をローカルに固定する   | `--executor-by` と `--reporter-by` の両方に、`model` がローカル provider の OpenCode member を指名する                                             | `specdojo exec run … --dry-run` の両段の `--model` が `ollama-local/` で始まる    |
| 他 provider へ切り替えない | `--on-rate-limit stop` を付け、fallback の flag を付けない。`rate_limit_policy.pinned` と `routing` に外部 provider の fallback agent を設定しない | `.specdojo/exec-defaults.yaml` の fallback の指定に外部 provider の member がない |
| Web へ送らない             | 使う agent 定義の `websearch` と `webfetch` を `deny` にする（配布原本の executor と review executor は `allow`）                                  | `opencode debug agent <name>` で両方が `deny` と表示される                        |

permission は通信そのものを遮断しない。許可した `npm run` などのコマンドが外部へ通信しうるため、送信を確実に防ぐ必要がある場合は、実行環境のネットワークで外向きの通信を止める。

OpenCode は Qwen 3.8 と Gemma 4 を実体 member で使い分ける。ただし全 agent は同じ `opencode` provider を使い、`max_concurrency: 1` により同時実行を1件へ制限して、異なるモデルの同時ロードを防ぐ。

コンテキスト長は 64k とする。fully-guided の磨き込みタスクは rulebook / recipe と `depends_on` 成果物、対象成果物をまとめて読み込むため、32k では作業セットが収まらず agent がツール呼び出しに至らないまま終了（result 未記入のまま exit 0）する事象が確認された。64k にして作業セットに余裕を持たせる。ただし KV キャッシュは 32k 比でおおよそ倍のメモリを消費するため、ホスト側 Ollama の空きメモリを前提として確認する。

- **非対話実行は `opencode run`**: TUI を起動せず、SpecDojo が生成した plan を標準入力で渡す。
- **provider とモデル一覧は `opencode.json`**: 実際に利用可能なローカルモデルをプロジェクト設定として共有する。
- **agent 定義は `.opencode/agents/*.md`**: 役割ごとの primary / subagent、permission、最小限の実行契約を定義する。モデルは member の `model` を起動時の `--model` へ渡し、タスク固有の指示は edit / review plan を正本とする。
- **共通ルールは project root の `AGENTS.md` を基本とする**: `.opencode/AGENTS.md` を使う場合は `opencode.json` の `instructions` に明示する。
- **permission を安全境界とする**: edit agent は必要な編集操作だけを許可し、review executor と reporter は編集を全面禁止する。
- **モデルと役割を分離する**: Qwen は汎用・コード寄り、Gemma は文書作成・レビュー寄りに使うが、モデルは実体 member で選び、agent 定義は役割で選ぶ。expert agent は `reasoningEffort: high` を指定し、通常の役割定義では指定しない。thinking 用の派生タグは作らない。
- **limit 情報は provider 非依存に共通化しない**: OpenCode 自身の session limit を前提にせず、失敗要因は Ollama のロード待ち、メモリ不足、接続タイムアウトを主として扱う。

## 2. 責務分担

3層の共通責務は親設計に従う。OpenCode agent は、OpenCode 固有の permission、モデル、agent 定義を使用して plan を処理する。Ollama はモデルのロード、推論、OpenAI 互換 API の提供だけを担い、タスク管理やファイル編集は行わない。

## 3. 全体フロー

```text
specdojo exec run
   → providers.opencode の command template から解決した opencode run --agent <role> --model <model> を起動
   → plan を標準入力で渡す
   → executor が成果物を編集・検証する（review は読み取りと検証だけ）
   → 親 runner の検証後、reporter が構造化結果を返し、runner が result へ反映する
```

edit / review の選択と終了後の状態遷移は親設計に従う。

## 4. ディレクトリ構成

```text
repo-root/
├─ opencode.json                       # provider・モデル・プロジェクト設定
├─ AGENTS.md                           # OpenCodeを含む共通プロジェクトルール（推奨）
├─ .opencode/
│  ├─ AGENTS.md                        # instructions で明示して使うOpenCode固有ルール
│  └─ agents/
│     ├─ opencode-executor.md          # pipeline executor（edit）
│     ├─ opencode-review-executor.md   # pipeline executor（review）
│     ├─ opencode-reporter.md          # pipeline reporter
│     ├─ specdojo-orchestrator.md      # 対話型オーケストレーター
│     └─ ...                           # expert・grade・translator（「エージェント一覧」を参照）
```

OpenCode の設定は複数箇所からマージされる。主な優先順は remote config、global config、`OPENCODE_CONFIG`、project root の `opencode.json`、`.opencode/`、`OPENCODE_CONFIG_CONTENT` の順で、後の設定が競合キーを上書きする。

SpecDojo の project management 配下と worktree の共通構成は親設計を参照する。

## 5. `opencode.json` 設定

### 5.1. 現在の実設定

プロジェクト直下の `opencode.json` を provider、利用モデル、グローバルデフォルトモデルの正本とする。本書には設定値の意図だけを記載し、JSON 全文は重複させない。

実際のファイル: `opencode.json`

### 5.2. provider 設計

標準の `ollama-local` は次のとおりとする。`model` は本体のプロジェクトの値で、配布原本は `ollama-local/gemma4:31b-mlx-work-64k` とする。

| 項目     | 設定値                                  | 意図                                         |
| -------- | --------------------------------------- | -------------------------------------------- |
| provider | `ollama-local`                          | 外部 provider と区別するプロジェクト内識別子 |
| npm      | `@ai-sdk/openai-compatible`             | Ollama の OpenAI互換 API を利用              |
| baseURL  | `http://host.docker.internal:11434/v1`  | devcontainer からホスト側 Ollama に接続      |
| apiKey   | `not-needed`                            | SDKの必須項目を満たすダミー値                |
| model    | `ollama-local/qwen3.8:27b-mlx-work-64k` | agent 未指定時のデフォルト                   |

ホスト外や Linux ホストで実行する場合は、`host.docker.internal` の名前解決と Ollama の listen address を別途確認する。

### 5.3. 使用モデル

`opencode.json` に定義したモデルのうち、`.specdojo/agent-members.yaml` の実体 member が `model` で選んだものを使う。「配布」は配布原本の `opencode.json` にもあるもので、ほかは本体のプロジェクトだけが持つ。

| provider       | モデルID                   | 配布 | 用途                       | 実体の例                                                                                               |
| -------------- | -------------------------- | ---- | -------------------------- | ------------------------------------------------------------------------------------------------------ |
| `ollama-local` | `qwen3.8:27b-mlx-work-64k` | ○    | 汎用作業・コード寄りタスク | `qwen-*`                                                                                               |
| `ollama-local` | `gemma4:31b-mlx-work-64k`  | ○    | 文書作成・編集・レビュー   | `gemma-executor`、`gemma-review-executor`。本体では `gemma-reporter` も                                |
| `ollama-local` | `gemma4:26b-mlx-work-64k`  | ○    | 構造化結果の作成・翻訳     | 配布の名簿では `gemma-reporter`。本体では `gemma26-executor`、`gemma26-reporter`、`gemma26-translator` |
| `ollama-local` | `gemma4:26b-mlx-work-128k` | -    | 64k との比較               | `gemma26-128k-executor`                                                                                |
| `ollama-local` | `gemma4:e4b-mlx`           | -    | 定義だけ                   | なし                                                                                                   |
| `omlx`         | `ornith-1.5-35b`           | -    | 評価用                     | `ornith-executor`、`ornith-expert-executor`、`ornith-reporter`（いずれも無効）                         |
| `omlx`         | `qwen3.6-35b-a3b`          | -    | 評価用                     | `qwen36-expert-executor`（無効）                                                                       |

### 5.4. 追加設定方針

利用可能 provider をローカル Ollama に限定する場合は、`opencode.json` の `enabled_providers` に `ollama-local` を指定する。共有無効化、更新通知、追加 instruction ファイルの読込も同ファイルで管理する。

`.opencode/AGENTS.md` は自動読込対象ではないため、使用する場合は `instructions` に明示する。現在は project root の `AGENTS.md` を共通ルールの正本とする。

## 6. 共通指示の設計

OpenCode は project root から上位方向に `AGENTS.md` を探索する。project root に `AGENTS.md` がある場合は、それをプロジェクト共通ルールの正本とする。

OpenCode 固有ルールを `.opencode/AGENTS.md` に分離する場合は、`opencode.json` の `instructions` で明示的に読み込む。`instructions` で指定したファイルは `AGENTS.md` と結合される。

共通指示は次の内容に限定する。

- 言語、命名、Markdown frontmatter の規則
- 変更前に読むべき設計書と既存パターン
- 渡された plan だけを実行する SpecDojo ワークフロー
- `.env`、secrets、破壊的操作、`git push` の禁止

モデルは agent member、permission は agent 定義、SpecDojo exec の具体的な処理手順は edit / review plan に置く。`AGENTS.md` や agent 定義へタスク固有の手順を重複記載しない。

## 7. `.opencode/agents/` エージェント定義

OpenCode の project agent は `.opencode/agents/<name>.md` に定義する。ファイル名が `--agent` で指定する agent 名になる。YAML frontmatter に agent 設定、本文にシステムプロンプトを記述する。

本文は、標準入力で渡された plan に従うこと、agent 自身で claim / complete / reopen / block を行わないこと、事実を捏造しないことだけを定める。対象成果物、owner 観点、検証、正常・異常終了条件は plan に記載する。

### 7.1. frontmatter フィールド

| フィールド    | 必須 | 説明                                                                                  |
| ------------- | ---- | ------------------------------------------------------------------------------------- |
| `description` | ○    | agent の用途と選択条件                                                                |
| `mode`        | -    | `primary` / `subagent` / `all`。SpecDojo 直接起動では `primary`                       |
| `model`       | -    | pipeline の役割定義では指定しない。agent member の `model` を CLI の `--model` で渡す |
| `temperature` | -    | 出力のランダム性                                                                      |
| `permission`  | -    | `allow` / `ask` / `deny` またはコマンド別パターン                                     |
| `steps`       | -    | agent の最大ステップ数                                                                |

`tools` は非推奨のため、新規設定では `permission` を使用する。

member は全員 `stage_role`（`executor` / `reporter`）を持つ pipeline 構成とし、単体で edit/review を完結する legacy 構成は使わない。

### 7.2. 役割別 executor

pipeline executor（edit）は executor plan に従って成果物の編集と検証だけを行い、result は更新しない。`docs/ja/projects/**/execution/exec/results/**` は明示的に deny する。変更ファイルと検証結果は runner が evidence として収集できるよう、ツール出力と最終応答へ残す。

実際のファイル: `.opencode/agents/opencode-executor.md`、`.opencode/agents/opencode-expert-executor.md`、`.opencode/agents/opencode-grade-executor.md`。

主な安全境界は次のとおり。

- `.env` と `secrets` の読み取りを禁止する。
- Edit ツールは文書成果物の `docs/**`、実装成果物の `src/**`、自動テストの `tests/**` だけを許可し、`docs/ja/projects/**/execution/exec/results/**` は deny する。
- bash は deny を基点とする許可リストとし、`git reset --hard`・`git clean` など未列挙のコマンドを拒む。`git push`、`rm -rf`、全 `gh` は明示して deny する。差分に残る削除のため、`docs/`・`src/`・`tests/` 配下の `git rm` だけを許可する。
- Web 検索と検索結果の参照を許可し、外部ディレクトリとsubagentの利用を禁止する。
- agent 自身による claim、complete、reopen、block を禁止する。

### 7.3. 役割別 review executor

pipeline executor（review）は review plan の各観点に従って成果物を多観点でレビューするが、成果物・result のいずれにも書き込まない（`edit` を全面 deny する）。レビュー結果はツール出力と最終応答へ残し、reporter が evidence として引き継ぐ。

実際のファイル: `.opencode/agents/opencode-review-executor.md`、`.opencode/agents/opencode-expert-review-executor.md`。

主な安全境界は次のとおり。

- `edit` を全面禁止する（成果物・result のいずれも変更しない）。
- bash は Git の参照系コマンド、Markdown・frontmatter の lint、schema の検査、`specdojo exec validate` だけを許可する。
- `.env` と `secrets` の読み取りを禁止する。Web 検索と検索結果の参照を許可し、外部ディレクトリとsubagentの利用を禁止する。
- 全基準を確認できない場合は pass または approve と判定しない。

### 7.4. reporter

pipeline reporter は標準入力で渡された plan、executor evidence、出力スキーマだけから構造化結果を返す。read / glob / grep / list / bash / edit / Web / subagent をすべて deny とし、成果物や result を直接変更できないようにする。応答には指定スキーマ外の説明やコードフェンスを加えない。edit/review どちらの executor の後段にも使う。

実際のファイル: `.opencode/agents/opencode-reporter.md`。

対話型オーケストレーターは pipeline role と別の `.opencode/agents/specdojo-orchestrator.md` を使うため、`permission.edit` と `permission.bash` を分離する。利用者の承認後に `.specdojo/` や `package.json` なども変更できるよう、orchestrator の `edit` はリポジトリ全体で allow する。`gh` は `gh pr view` などの読み取りだけを allow し、`git push`、`gh api`、書き込みサブコマンドは明示 deny する。操作の境界は [オーケストレーターエージェント設定](sysd-orchestrator-agent-settings.md) を正とする。

### 7.5. エージェント一覧

`--agent` にはファイル名から `.md` を除いた名前を指定する。`mode` はすべて `primary` とする。「配布」は `templates/opencode/agents/` に原本があるもので、ほかは本体のプロジェクトだけが持つ。

| ファイル名                           | モデル指定  | 配布 | 用途                           |
| ------------------------------------ | ----------- | ---- | ------------------------------ |
| `opencode-executor.md`               | CLI         | ○    | 通常 executor（edit）          |
| `opencode-review-executor.md`        | CLI         | ○    | 通常 executor（review）        |
| `opencode-reporter.md`               | CLI         | ○    | reporter                       |
| `opencode-expert-executor.md`        | CLI         | -    | expert executor（edit）        |
| `opencode-expert-review-executor.md` | CLI         | -    | expert executor（review）      |
| `opencode-grade-executor.md`         | CLI         | -    | grade 用 executor              |
| `gemma26-translator.md`              | frontmatter | -    | grade finding の翻訳           |
| `specdojo-orchestrator.md`           | frontmatter | ○    | 対話型オーケストレーター       |
| `qwen-orchestrator.md`               | frontmatter | -    | Qwen 対話型オーケストレーター  |
| `gemma-orchestrator.md`              | frontmatter | -    | Gemma 対話型オーケストレーター |

## 8. エージェント割り当て設定

### 8.1. `.specdojo/agent-members.yaml`

起動コマンドは [[sysd-cross-cutting-policy|システム設計横断ルール]] の `scp-CFG-001` に従い、`.specdojo/exec-defaults.yaml` の `providers.opencode.command_template` で定義する。`{agent}` は `command_params` から役割ファイルを選び、`{model}` は実体 member のモデルを渡すため、member の nickname と agent 定義のファイル名は一致させない。

```yaml
providers:
  opencode:
    command_template: "opencode run --agent {agent} --model {model}"
    command_params:
      by_mode:
        edit: { agent: opencode-executor }
        review: { agent: opencode-review-executor }
        report: { agent: opencode-reporter }
      by_nickname: # 本体のプロジェクトの追加（抜粋）
        gemma-expert-executor: { agent: opencode-expert-executor }
        gemma-expert-review-executor: { agent: opencode-expert-review-executor }
```

同じ変数は `by_nickname`、`by_proficiency`、`by_mode` の順に優先される。expert の割当を `by_proficiency` に書くと edit と review を区別できないため、`mode` と `proficiency` だけでは決まらない役割は、実体の nickname をキーに `by_nickname` で明示する。

`.specdojo/agent-members.yaml` の member は `model` と選択属性を持ち、`command` を書かない。配布する名簿は `gemma-*` と `qwen-*` の executor・review-executor・reporter を実体とし、従来の `opencode-executor`・`opencode-review-executor`・`opencode-reporter` を `gemma-*` の別名にする。属性の全文は `templates/init-agent-members.yaml` を正とする。

OpenCode の executor（edit / review）は `websearch` と `webfetch` を利用できるため、`capabilities: [web_search]` とする。reporter は渡された evidence だけを扱うため capability を持たせない。配布する `priority` は 3 で、codex（1）と claude（2）が適合する間はその後の候補になる。個票の `difficulty` と `routing` で担当を決める場合は、routing の指名が優先する。

### 8.2. `sch-strategy-<track>.yaml`

phase の共通契約は親設計に従う。外部Web検索が必要なphaseは `capabilities: [web_search]` とし、OpenCode agentも候補に含める。`proficiency` は役割を、実体 member の `model` はモデルを選ぶため、同じ役割定義を異なるモデルで使用できる。

### 8.3. `.specdojo/exec-defaults.yaml`

共通の retry / fallback / block 方針とグローバル既定 / provider 別上書きの2層構造は親設計に従う。Ollama では API rate limit より、モデルロード待ち、メモリ不足、接続タイムアウトが主な失敗要因になるため、OpenCode 固有の検出条件とポリシーを `providers.opencode` に置き、`.specdojo/agent-members.yaml` で `provider: opencode` の member に適用する。

```yaml
providers:
  opencode:
    rate_limit_detection:
      exit_codes: [] # ローカル実行では exit 1 は実失敗。stderr で判定する
      stderr_patterns:
        - "timeout"
        - "out of memory"
        - "model is loading"
    connection_error_detection: # 接続できない失敗は制限と分けて検出する
      stderr_patterns: ["Cannot connect to API", "ECONNREFUSED", "connection refused"]
    rate_limit_policy: # 本体のプロジェクトの追加（配布原本にはない）
      on_critical:
        action: try_next
        retry:
          max_attempts: 3
          initial_wait_seconds: 120 # モデル再ロード/メモリ解放に時間がかかるため長め
          backoff_multiplier: 2
          max_wait_seconds: 600
        on_exhausted: block
```

同一ホストの資源を共有するため、別 opencode member への `try_next` では復旧しにくい。主な復旧手段は待機後の再試行であり、初回待機をモデル再ロード/メモリ解放にかかる時間に合わせて長めに取る。`max_attempts: 3` は初回を含むため、待機は 120 秒と 240 秒の 2 回になる。配布原本 `templates/init-exec-defaults.yaml` は OpenCode の `rate_limit_policy` を持たず、導入先はグローバル既定（初回 60 秒・倍率 3、待機は 60 秒と 180 秒）で動く。モデルの再ロードが間に合わない場合は、上の上書きを足す。グローバルの `rate limit` / `429` パターンは Ollama の主たる失敗要因と一致しないため、上書きで OpenCode 固有のシグナルに置き換える。誤検出範囲を確認してから stderr pattern を追加・調整する。

ローカル Ollama を provider とする本構成では、アカウントベースの limit という考え方が他 provider と根本的に異なる。クラウド provider のような rate limit（秒〜分で回復）、session limit（5時間枠など）、quota（週次・月次の利用枠）は存在しない。失敗要因はローカル資源で、回復までの長さは秒〜分とみて待機後に再試行する。kind への正規化は `src/exec/limit.ts` を正とする。

| 失敗要因           | 概要                                      | kind         | 扱い                                                      |
| ------------------ | ----------------------------------------- | ------------ | --------------------------------------------------------- |
| モデルロード待ち   | 初回ロードやアンロード後の再ロード        | `rate_limit` | `model is loading` は専用の kind を持たない。待機・再試行 |
| メモリ不足         | KV キャッシュ等でホストの空きメモリが不足 | `oom`        | 一時的な失敗として待機・再試行                            |
| 応答タイムアウト   | ホスト側 Ollama の応答遅延                | `timeout`    | 一時的な失敗として待機・再試行                            |
| 接続不可           | Ollama の停止・名前解決の失敗             | -            | `connection_error_detection` で制限と分ける               |
| コンテキスト長超過 | 作業セットが設定コンテキスト長を超える    | -            | 通常の失敗として block し、入力か文脈長を見直す           |

OpenCode は provider 抽象化層であるため、quota 残量、session limit、reset 時刻のような利用枠情報を OpenCode 共通仕様として前提にしない。必要なら OpenCode 自体の event 出力とは別に、接続先 provider 固有の診断方法を採用する。

実際のファイル: `.specdojo/exec-defaults.yaml`

### 8.4. 実行コマンド

共通の実行コマンドは親設計を参照する。OpenCode agent を明示する場合は、モデル系統と役割を表す実体 nickname または互換用の別名を使用する。`--agent` に渡す役割ファイル名は command template が解決する。

## 9. 非対話実行とセッション

`opencode run [message..]` は非対話実行用コマンドである。`--agent` で primary agent、`--model` で一時的なモデル、`--format json` で raw JSON event 出力を指定できる。

`opencode stats` と `session list --format json` により、利用済み token や cost、session 一覧の観測はできる。ただしこれらは履歴統計であり、次のリクエストで利用できる残量や rate limit reset を保証する API ではない。

`--dangerously-skip-permissions` は明示的に deny していない permission を自動承認するため、SpecDojo の通常運用では使用しない。必要な操作は agent 定義の `permission` で allow / deny を明確にする。

## 10. `opencode serve` 常駐モード

`opencode run` は実行ごとにローカル backend と MCP server を起動する。起動コストを削減する場合は `opencode serve` を常駐させ、`opencode run --attach` で接続する。

```bash
export OPENCODE_SERVER_PASSWORD='<secret>'
opencode serve --hostname 127.0.0.1 --port 4096

opencode run \
  --attach http://127.0.0.1:4096 \
  --username opencode \
  --password "${OPENCODE_SERVER_PASSWORD}" \
  --agent opencode-executor \
  --model ollama-local/qwen3.8:27b-mlx-work-64k \
  "SpecDojo plan を実行してください"
```

常駐 server は loopback に限定し、共有環境では `OPENCODE_SERVER_PASSWORD` を設定する。モデル本体の保持・アンロードは Ollama 側の設定にも依存する。

## 11. worktree 分離セットアップ

worktree のライフサイクル、配置、ブランチ名、イベントファイル名は親設計に従う。OpenCode の edit agent を並列実行する場合は worktree を使用し、成果物を変更しない review agent では不要とする。

## 12. 現状差分と導入順序

実体・別名の 2 段の名簿と、`{agent}`・`--model {model}` の command template は、本体のプロジェクトと配布原本へ適用済みである。残る差分は、本体だけが次を持つことである。

- `opencode.json`: 配布しないモデル（「使用モデル」の表）と、異なる既定の `model`。
- `.specdojo/exec-defaults.yaml` の `providers.opencode`: `rate_limit_policy`、`by_nickname` の割当、`agent_timeout_seconds`。

`enabled_providers` による制限はどちらにも入れていない。

新しく導入するプロジェクトは次の順で確かめ、期待結果を満たさなければ次へ進まない。

| 順  | 確認                                           | 期待結果                                                     |
| --- | ---------------------------------------------- | ------------------------------------------------------------ |
| 1   | `opencode debug agent <name>`                  | 役割の定義と permission が読み込まれる                       |
| 2   | `specdojo exec run --task <task-id> --dry-run` | 意図した実体・`--agent`・`--model` が表示される              |
| 3   | 単一タスクの実行                               | executor・親検証・reporter の証跡が残り、保護違反がない      |
| 4   | 複数タスクの実行                               | `max_concurrency: 1` により OpenCode の起動が 1 件ずつになる |

## 13. 公式仕様参照

- [OpenCode Config](https://opencode.ai/docs/config/)
- [OpenCode Agents](https://opencode.ai/docs/agents/)
- [OpenCode Rules](https://opencode.ai/docs/rules/)
- [OpenCode CLI](https://opencode.ai/docs/cli/)

## 14. 検証観点・関連文書

| 観点                   | 検証先・期待結果                                                                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| executor の権限        | `tests/src/exec/agent-config-allow-commands.test.ts`。配布原本の許可コマンドがあり、`git push`・`rm -rf`・`gh` を拒む。`allow_commands` は edit だけに加わる |
| review executor の権限 | `tests/src/shared/provider-scaffold.test.ts`。配布原本が `git push` と `gh` を拒む                                                                           |
| 編集の禁止             | 自動テストはない。`opencode debug agent <name>` で、review executor と reporter の `edit` が `deny` と表示される                                             |
| 追加リポジトリの権限   | `tests/src/exec/opencode-permissions.test.ts`。追加ルートのパターンを作り、不正な継承設定を拒む                                                              |
| 起動コマンド           | `tests/src/exec/agent-config-command.test.ts`。実体の `model` と `mode` ごとの agent が展開される                                                            |
| 制限の検出             | `tests/src/exec/limit.test.ts`。通常の失敗を制限と扱わず、kind を読み取る                                                                                    |
| 配布                   | `tests/src/shared/provider-scaffold.test.ts`。agent 定義と `opencode.json` を配置し、既存ファイルを上書きしない                                              |

全体の所在は [[sysd-index|システム設計索引]]、失敗と再開の順序は [[sysd-critical-flows|システム設計重要フロー]]、許可コマンドの一覧は [[specdojo:exec-config-guide|exec設定ガイド]]、CLI の更新は [[opr-agent-cli-update|外部エージェントCLI更新]] を参照する。
