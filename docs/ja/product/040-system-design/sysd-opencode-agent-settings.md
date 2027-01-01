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

SpecDojo CLI と OpenCode を組み合わせ、Ollama のローカルLLMでマルチエージェント実行を行うための設定・構成を定義する。OpenCode を導入・設定する開発者と、`exec run` を運用する人が、設定、実行前の確認、失敗時の対処で使う。Ollama 本体の導入と派生モデルの作成は対象外とし、[[tsd-ollama]] に委ねる。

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

モデルは Qwen、Gemma、本体だけが持つ Muse を実体 member で使い分ける。全 agent は同じ `opencode` provider を使い、`max_concurrency: 1` で同時の推論を防ぐ。ただし使い終えたモデルは保持時間の間メモリに残るため、executor と reporter でモデルが異なると 2 モデル分のメモリを使いうる。保持時間とロード数の上限は [[tsd-ollama]] の「メモリ安定化設定」を正とする。

コンテキスト長は 64k とする。磨き込みのタスクは型、依存成果物、対象成果物をまとめて読むため、32k では収まらず、agent が result 未記入のまま exit 0 で終了する事象が確認された。KV キャッシュのメモリは 32k のおおよそ倍になる。合格条件は、派生モデルを [[tsd-ollama]] の Modelfile（`num_ctx 65536`）から作成し、同書の「動作確認」で本文が返ることである。必要なメモリの下限は確かめていない。

- **モデルと役割を分離する**: agent 定義は役割で選ぶ。Qwen は汎用・コード寄り、Gemma は文書作成・レビュー寄りに使う。expert agent だけが `reasoningEffort: high` を指定し、thinking 用の派生タグは作らない。
- **limit 情報は provider 非依存に共通化しない**: OpenCode 自身の session limit を前提にせず、失敗要因は Ollama のロード待ち、メモリ不足、接続タイムアウトを主として扱う。

## 2. 責務分担

層の分担と共通責務は親設計に従う。OpenCode agent は、OpenCode 固有の permission、モデル、agent 定義を使用して plan を処理する。Ollama はモデルのロード、推論、OpenAI 互換 API の提供だけを担い、タスク管理やファイル編集は行わない。

## 3. 全体フロー

```text
specdojo exec run
   → providers.opencode の command template から解決した opencode run --agent <role> --model <model> を起動
   → plan を標準入力で渡す
   → executor が成果物を編集・検証する（review は読み取りと検証だけ）
   → 親 runner の検証後、reporter が構造化結果を返し、runner が result へ反映する
```

## 4. ディレクトリ構成

```text
repo-root/
├─ opencode.json                       # provider・モデル・プロジェクト設定
├─ AGENTS.md                           # OpenCodeを含む共通プロジェクトルール（推奨）
├─ .opencode/
│  ├─ AGENTS.md                        # instructions で明示して使うOpenCode固有ルール
│  └─ agents/
│     └─ *.md                          # 役割ごとの定義（「エージェント一覧」を参照）
```

OpenCode の設定は複数箇所からマージされる。主な優先順は remote config、global config、`OPENCODE_CONFIG`、project root の `opencode.json`、`.opencode/`、`OPENCODE_CONFIG_CONTENT` の順で、後の設定が競合キーを上書きする。

## 5. `opencode.json` 設定

### 5.1. 現在の実設定

provider、利用モデル、グローバルデフォルトモデルの正本は、プロジェクト直下の `opencode.json` である。本書には設定値の意図だけを記載する。

### 5.2. provider 設計

標準の `ollama-local` は次のとおりとする。

| 項目     | 設定値                                 | 意図                                         |
| -------- | -------------------------------------- | -------------------------------------------- |
| provider | `ollama-local`                         | 外部 provider と区別するプロジェクト内識別子 |
| npm      | `@ai-sdk/openai-compatible`            | Ollama の OpenAI互換 API を利用              |
| baseURL  | `http://host.docker.internal:11434/v1` | devcontainer からホスト側 Ollama に接続      |
| apiKey   | `not-needed`                           | SDKの必須項目を満たすダミー値                |
| model    | 本体は正本の値、配布原本は指定なし     | agent 未指定時のデフォルト                   |

ホスト外や Linux ホストで実行する場合は、`host.docker.internal` の名前解決と Ollama の listen address を別途確認する。

### 5.3. 使用モデル

`opencode.json` に定義したモデルのうち、`.specdojo/agent-members.yaml` の実体 member が `model` で選んだものを使う。「配布」は配布原本の `opencode.json` にもあるもので、ほかは本体のプロジェクトだけが持つ。

| provider       | モデルID                            | 配布 | 用途                           | 実体の例                                                                                                          |
| -------------- | ----------------------------------- | ---- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `ollama-local` | `qwen3.8:27b-mlx-work-64k`          | ○    | 汎用作業・コード寄りタスク     | `qwen-*`（本体ではすべて無効）                                                                                    |
| `ollama-local` | `gemma4:31b-mlx-work-64k`           | ○    | 文書作成・編集・レビュー       | `gemma-executor`、`gemma-review-executor`。本体では `gemma-reporter` も                                           |
| `ollama-local` | `gemma4:26b-mlx-work-64k`           | ○    | 構造化結果の作成・翻訳         | 配布の名簿では `gemma-reporter`。本体では `gemma26-reporter`、`gemma26-translator`、`gemma26-executor`（無効）    |
| `ollama-local` | `muse-glimmer-1.5:30b-mlx-work-64k` | -    | executor の評価、本体の report | `muse-executor`、`muse-expert-executor`、`muse-reporter`（本体の `routing` は全難易度の reporter に指名している） |
| `ollama-local` | `gemma4:26b-mlx-work-128k`          | -    | 64k との比較                   | `gemma26-128k-executor`（無効）                                                                                   |
| `ollama-local` | `gemma4:e4b-mlx`                    | -    | 定義だけ                       | なし                                                                                                              |
| `omlx`         | `ornith-1.5-35b`                    | -    | 評価用                         | `ornith-executor`、`ornith-expert-executor`、`ornith-reporter`（いずれも無効）                                    |
| `omlx`         | `qwen3.6-35b-a3b`                   | -    | 評価用                         | `qwen36-expert-executor`（無効）                                                                                  |

「無効」は名簿の `disabled: true` を指す。無効の member は自動選択に入らず、指名しても起動できないため、使うときは保護設定を変更できる人が `disabled` を外す。

### 5.4. 追加設定方針

利用可能 provider をローカル Ollama に限定する場合は、`opencode.json` の `enabled_providers` に `ollama-local` を指定する。共有無効化、更新通知、追加 instruction ファイルの読込も同ファイルで管理する。

## 6. 共通指示の設計

OpenCode が project root から上位方向に探索する `AGENTS.md` を、プロジェクト共通ルールの正本とする。

OpenCode 固有ルールを `.opencode/AGENTS.md` に分離する場合、このファイルは自動読込の対象ではないため、`opencode.json` の `instructions` で明示的に読み込む。指定したファイルは `AGENTS.md` と結合される。

共通指示は、言語・命名・Markdown frontmatter の規則、変更前に読むべき設計書と既存パターン、渡された plan だけを実行する SpecDojo ワークフロー、`.env`・secrets・破壊的操作・`git push` の禁止に限定する。`AGENTS.md` や agent 定義へタスク固有の手順を書かない。

## 7. `.opencode/agents/` エージェント定義

OpenCode の project agent は `.opencode/agents/<name>.md` に定義し、YAML frontmatter に agent 設定、本文にシステムプロンプトを書く。

本文は、標準入力で渡された plan に従うこと、事実を捏造しないことを共通の契約とする。対象成果物、owner 観点、検証、正常・異常終了条件は plan に記載する。executor と review executor は、いずれも `.env` と `secrets` の読み取り、外部ディレクトリ、subagent、agent 自身による claim / complete / reopen / block を禁止し、Web 検索と検索結果の参照を許可する。

### 7.1. frontmatter フィールド

項目の仕様は [OpenCode Agents](https://opencode.ai/docs/agents/) を正とする。SpecDojo では次のように使う。

- `description`（必須）に用途と選択条件を書き、直接起動する定義の `mode` は `primary` にする。
- pipeline の役割定義には `model` を指定せず、agent member の `model` を `--model` で渡す。
- 権限は、非推奨の `tools` ではなく `permission`（`allow` / `ask` / `deny` またはコマンド別パターン）で定義する。

pipeline の member は全員 `stage_role`（`executor` / `reporter`）を持ち、単体で edit/review を完結する legacy 構成は使わない。例外は本体の翻訳専用 `gemma26-translator` で、`stage_role` と `mode` を持たず、pipeline の段に入らずに `agent run --by` で使う。

### 7.2. 役割別 executor

pipeline executor（edit）は executor plan に従って成果物の編集と検証だけを行い、result は更新しない。`docs/ja/projects/**/execution/exec/results/**` は明示的に deny する。変更ファイルと検証結果は runner が evidence として収集できるよう、ツール出力と最終応答へ残す。

固有の安全境界は次のとおり。

- Edit ツールは文書成果物の `docs/**`、実装成果物の `src/**`、自動テストの `tests/**` だけを許可し、`docs/ja/projects/**/execution/exec/results/**` は deny する。
- bash は deny を基点とする許可リストとし、`git reset --hard`・`git clean`・`git push`・`rm -rf`・`gh` など未列挙のコマンドを拒む。`opencode-executor.md` は `git push`・`rm -rf`・全 `gh` の明示 deny も持つ。差分に残る削除のための `docs/`・`src/`・`tests/` 配下の `git rm` は、通常と expert の executor だけに許可する。

### 7.3. 役割別 review executor

pipeline executor（review）は review plan の各観点に従って成果物を多観点でレビューするが、成果物・result のいずれにも書き込まない（`edit` を全面 deny する）。レビュー結果はツール出力と最終応答へ残し、reporter が evidence として引き継ぐ。

bash は Git の参照系コマンド、Markdown・frontmatter の lint、schema の検査、`specdojo exec validate` だけを許可する。全基準を確認できない場合は pass または approve と判定しない。

### 7.4. reporter

pipeline reporter は標準入力で渡された plan、executor evidence、出力スキーマだけから構造化結果を返す。read / glob / grep / list / bash / edit / Web / subagent をすべて deny とし、成果物や result を直接変更できないようにする。応答には指定スキーマ外の説明やコードフェンスを加えない。edit/review どちらの executor の後段にも使う。

対話型オーケストレーターは pipeline role と別の `.opencode/agents/specdojo-orchestrator.md` を使う。利用者の承認後に `.specdojo/` や `package.json` なども変更できるよう `edit` はリポジトリ全体で allow し、`gh` は読み取りだけを allow して `git push` と書き込みは deny する。操作の境界は [オーケストレーターエージェント設定](sysd-orchestrator-agent-settings.md) を正とする。

### 7.5. エージェント一覧

`--agent` にはファイル名から `.md` を除いた名前を指定する。`mode` はすべて `primary` とする。「配布」は `templates/opencode/agents/` に原本があるもので、ほかは本体のプロジェクトだけが持つ。

| ファイル名                           | モデル指定  | 配布 | 用途                                |
| ------------------------------------ | ----------- | ---- | ----------------------------------- |
| `opencode-executor.md`               | CLI         | ○    | 通常 executor（edit）               |
| `opencode-review-executor.md`        | CLI         | ○    | 通常 executor（review）             |
| `opencode-reporter.md`               | CLI         | ○    | reporter                            |
| `opencode-expert-executor.md`        | CLI         | -    | expert executor（edit）             |
| `opencode-expert-review-executor.md` | CLI         | -    | expert executor（review）           |
| `opencode-grade-executor.md`         | CLI         | -    | grade 用 executor（自動では未使用） |
| `gemma26-translator.md`              | frontmatter | -    | grade finding の翻訳                |
| `specdojo-orchestrator.md`           | frontmatter | ○    | 対話型オーケストレーター            |
| `qwen-orchestrator.md`               | frontmatter | -    | Qwen 対話型オーケストレーター       |
| `gemma-orchestrator.md`              | frontmatter | -    | Gemma 対話型オーケストレーター      |

`opencode-grade-executor.md` は `command_params` のどの割当にも指定していないため、使う場合は割当を追加する。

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

同じ変数は `by_nickname`、`by_proficiency`、`by_mode` の順に優先される。`by_proficiency` では expert の edit と review を区別できないため、該当する役割は `by_nickname` で指定する。

`.specdojo/agent-members.yaml` の member は `model` と選択属性を持ち、`command` を書かない。配布する名簿は `gemma-*` と `qwen-*` の executor・review-executor・reporter を実体とし、従来の `opencode-executor`・`opencode-review-executor`・`opencode-reporter` を `gemma-*` の別名にする。属性の全文は `templates/init-agent-members.yaml` を正とする。

executor は Web を利用できるため、配布の名簿では `capabilities: [web_search]` とする。reporter は渡された evidence だけを扱うため `web_search` を持たせない。配布する `priority` は 3 で、codex（1）と claude（2）が適合する間はその後の候補になる。個票の `difficulty` と `routing` で担当を決める場合は、routing の指名が優先する。

### 8.2. `sch-strategy-<track>.yaml`

phase の共通契約は親設計に従う。外部Web検索が必要なphaseは `capabilities: [web_search]` とし、OpenCode agentも候補に含める。

### 8.3. `.specdojo/exec-defaults.yaml`

共通の retry / fallback / block 方針とグローバル既定 / provider 別上書きの2層構造は親設計に従う。OpenCode 固有の検出条件とポリシーは `providers.opencode` に置き、`.specdojo/agent-members.yaml` で `provider: opencode` の member に適用する。

- 制限の検出は、ローカル実行の exit 1 が実失敗であるため `exit_codes` を空にし、stderr の `timeout`、`out of memory`、`model is loading` で判定する。
- 接続できない失敗は、`connection_error_detection`（`Cannot connect to API`、`ECONNREFUSED`、`connection refused`）で制限と分ける。
- 本体だけが持つ `rate_limit_policy.on_critical.retry` は、モデルの再ロードとメモリ解放を待てるよう、初回 120 秒・倍率 2・`max_attempts: 3` とする。

この `retry` が働くのは、member を指名しない自動選択の実行だけである。同一ホストの資源を共有するため、別 opencode member への `try_next` では復旧しにくい。`max_attempts: 3` は初回を含むため、待機は 120 秒と 240 秒の 2 回になる。member を指名した実行（`routing` や「設計方針」の条件での指名を含む）では `rate_limit_policy.pinned` と `--on-rate-limit`（既定は `stop`）に従う。`stop` では再試行せずに止まるため、運用者がモデルのロードと空きメモリを確かめて再開する。

配布原本 `templates/init-exec-defaults.yaml` は OpenCode の `rate_limit_policy` を持たず、グローバル既定（待機は 60 秒と 180 秒）で動く。モデルの再ロードが間に合わない場合は、上の上書きを足す。stderr pattern は、誤検出の範囲を確認してから追加・調整する。

失敗要因と扱いは次のとおりで、kind への正規化は `src/exec/limit.ts` を正とする。OpenCode は provider 抽象化層であるため、quota 残量、session limit、reset 時刻のような利用枠情報は前提にしない。必要なら接続先 provider 固有の診断方法を採用する。

| 失敗要因           | 概要                                      | kind         | 扱い                                                      |
| ------------------ | ----------------------------------------- | ------------ | --------------------------------------------------------- |
| モデルロード待ち   | 初回ロードやアンロード後の再ロード        | `rate_limit` | `model is loading` は専用の kind を持たない。待機・再試行 |
| メモリ不足         | KV キャッシュ等でホストの空きメモリが不足 | `oom`        | 一時的な失敗として待機・再試行                            |
| 応答タイムアウト   | ホスト側 Ollama の応答遅延                | `timeout`    | 一時的な失敗として待機・再試行                            |
| 接続不可           | Ollama の停止・名前解決の失敗             | -            | 待機・再試行をしない（下記）                              |
| コンテキスト長超過 | 作業セットが設定コンテキスト長を超える    | -            | 通常の失敗として block し、入力か文脈長を見直す           |

表の「待機・再試行」は自動選択の実行の場合である。接続不可は、指名した実行に fallback が設定されていれば `--on-rate-limit` にかかわらずその member へ 1 回だけ切り替え、それ以外は失敗として止まる。運用者は [[tsd-ollama-opencode]] の「接続確認」で疎通を確かめてから再開する。

### 8.4. 実行コマンド

共通の実行コマンドは親設計に従う。OpenCode agent を明示する場合は、実体 nickname か別名を指定する。

## 9. 非対話実行とセッション

非対話実行は TUI を起動しない `opencode run` を使う。`--dangerously-skip-permissions` は明示的に deny していない permission を自動承認するため、SpecDojo の通常運用では使用しない。

## 10. `opencode serve` 常駐モード

`opencode run` は実行ごとにローカル backend と MCP server を起動する。起動コストを削減する場合は `opencode serve` を常駐させ、`opencode run --attach` で接続する（指定方法は [OpenCode CLI](https://opencode.ai/docs/cli/)）。常駐 server は loopback に限定し、共有環境では `OPENCODE_SERVER_PASSWORD` を設定する。モデル本体の保持・アンロードは Ollama 側の設定にも依存する。

## 11. worktree 分離セットアップ

worktree の扱いは親設計に従う。OpenCode の edit agent を並列実行する場合は worktree を使用し、review agent では不要とする。

## 12. 現状差分と導入順序

実体・別名の 2 段の名簿と、`{agent}`・`--model {model}` の command template は、本体のプロジェクトと配布原本へ適用済みである。残る差分は、本体だけが次を持つことである。

- `opencode.json`: 配布しないモデル（「使用モデル」の表）と、既定の `model`。
- `.specdojo/exec-defaults.yaml` の `providers.opencode`: `rate_limit_policy`、`by_nickname` の割当、`agent_timeout_seconds`。

`enabled_providers` による制限はどちらにも入れていないため、global config や認証情報で使える他の provider も OpenCode から利用できる。実行時の provider は `--model` が決める。利用できる provider 自体を限定する場合は「追加設定方針」に従う。

新しく導入するプロジェクトは、`templates/opencode/README.md` の「導入手順」で設定を配置し、[[tsd-ollama]] の「モデルのダウンロードとチューニング」で `*-mlx-work-64k` 派生モデルを作成してから、次の順で確かめる。期待結果を満たさなければ次へ進まず、「`.specdojo/exec-defaults.yaml`」の失敗要因の表と [[specdojo:exec-operation-guide|exec運用ガイド]] の「blockedタスクの復帰」を確認する。

| 順  | 確認                                                   | 期待結果                                                     |
| --- | ------------------------------------------------------ | ------------------------------------------------------------ |
| 1   | `opencode debug agent <name>`                          | 役割の定義と permission が読み込まれる                       |
| 2   | `specdojo exec run --task <task-id> --dry-run`         | 意図した実体・`--agent`・`--model` が表示される              |
| 3   | `specdojo exec run --task <task-id>`                   | executor・親検証・reporter の証跡が残り、保護違反がない      |
| 4   | `specdojo exec run --project <id> --auto --parallel 2` | `max_concurrency: 1` により OpenCode の起動が 1 件ずつになる |

## 13. 公式仕様参照

- [OpenCode Config](https://opencode.ai/docs/config/)
- [OpenCode Agents](https://opencode.ai/docs/agents/)
- [OpenCode Rules](https://opencode.ai/docs/rules/)
- [OpenCode CLI](https://opencode.ai/docs/cli/)

## 14. 検証観点・関連文書

次のテストは親設計の `npm run test:unit` で成功することを合格とする。`.specdojo/exec-defaults.yaml` か `.specdojo/agent-members.yaml` を変えた場合は、[[specdojo:exec-config-guide|exec設定ガイド]] の「変更手順」で schema を検査する。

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
