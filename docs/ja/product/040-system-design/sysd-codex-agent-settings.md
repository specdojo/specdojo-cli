---
specdojo:
  id: sysd-codex-agent-settings
  type: architecture
  status: draft
  rulebook: specdojo:sysd-rulebook
  part_of:
    - sysd-agent-settings
---

# Codex エージェント設定

SpecDojo CLI と Codex CLI を組み合わせてマルチエージェント実行を行うための設定・構成を定義する。

## 1. 設計方針

共通の責務分担、実行フロー、割り当て、失敗処理、worktree は [エージェント共通設定](sysd-agent-settings.md) に従う。本書では Codex CLI 固有の設定だけを定義する。

Codex CLI は非対話実行、sandbox、reasoning effort、構造化出力を組み合わせられるため、自動化・CI・複雑な実装タスクに適する。

- **非対話実行は `codex exec`**: TUI を起動せず、タスクプロンプトを渡して応答後に終了する。`approval_policy="never"` を指定し、sandbox 外の操作は承認待ちにせず失敗としてrunnerへ返す。
- **用途別モデル分担**: 標準作業を高速・低コストモデル、複雑な設計判断を高性能モデルで分担する。モデルは実体 member の `model`、reasoning effort は `proficiency` で決める。
- **制限情報は実行結果から扱う**: token usage は JSONL から取得できるが、session limit や quota 残量を返す専用 status API を前提にしない。
- **共有設定は `.codex/config.toml`**: trusted project で読み込まれるプロジェクトデフォルトを定義する。
- **プロジェクト共通ルールは `AGENTS.md`**: セッション開始時に自動読み込みされる。
- **custom agent は `.codex/agents/*.toml`**: 親 Codex が明示的に spawn する subagent の定義に使用する。SpecDojo が直接起動する worker とは分離する。
- **権限は最小化する**: 全 worker を `workspace-write`・ネットワーク無効で起動する。`danger-full-access` と `--yolo` は使用しない。パス単位で書き込みを絞れないため、review と reporter の「成果物・result を変更しない」は plan の指示と、runner の commit 許可リストで守る（[[specdojo:exec-config-guide|exec設定ガイド]] の「provider 別の権限設定」）。

## 2. 責務分担

3層の共通責務は親設計に従う。Codex agent は、Codex 固有の sandbox、reasoning effort、モデル、構造化出力を使用して plan を処理する。claim、complete、reopen、block、並列起動、worktree 管理は行わない。

## 3. 全体フロー

```text
specdojo exec run
   → providers.codex の command template から解決した codex exec --ephemeral ... を起動
   → plan を標準入力で渡す
   → executor が成果物を編集・検証する（review は読み取りと検証だけ）
   → 親 runner の検証後、reporter が構造化結果を返し、runner が result へ反映する
```

edit / review の選択と終了後の状態遷移は親設計に従う。

## 4. ディレクトリ構成

```text
repo-root/
├─ AGENTS.md                          # プロジェクト共通ルール
├─ .codex/
│  ├─ config.toml                     # プロジェクト共通設定
│  └─ agents/
│     ├─ codex-executor.toml                # 必要時に親 Codex が spawn する pipeline executor（edit）subagent
│     ├─ codex-expert-executor.toml         # 複雑な作業用の expert pipeline executor（edit）subagent
│     ├─ codex-review-executor.toml         # 必要時に親 Codex が spawn する pipeline executor（review）subagent
│     └─ codex-expert-review-executor.toml  # 複雑なレビュー用の expert pipeline executor（review）subagent
```

個人設定・認証情報・CLI profile は `~/.codex/` に置き、リポジトリへコミットしない。

SpecDojo の project management 配下と worktree の共通構成は親設計を参照する。

## 5. 認証・モデル設定

### 5.1. 認証方法

| 方式               | 用途                          | 設定方法                                    |
| ------------------ | ----------------------------- | ------------------------------------------- |
| ChatGPT サインイン | 個人開発・対話利用            | `codex login` / `codex login --device-auth` |
| OpenAI API key     | CI/CD・自動化・利用量課金     | API key を使用して `codex login`            |
| `CODEX_API_KEY`    | 単一の `codex exec` 自動実行  | 実行プロセスだけに環境変数を注入            |
| Codex access token | Enterprise の信頼済み自動実行 | 管理者が許可した trusted runner で使用      |

API key はジョブ全体の環境変数に設定せず、`codex exec` 実行時だけ注入する。`~/.codex/auth.json` は秘密情報として扱い、コミットしない。

### 5.2. モデル選択

worker のモデルは `.specdojo/agent-members.yaml` の実体 member の `model` を正本とし、`codex exec --model` へ渡す。`.codex/config.toml` の `model` は対話セッションの既定で、worker には使わない。次は配布する名簿（`templates/init-agent-members.yaml`）の割当で、`frontier` の使い方は [[specdojo:exec-config-guide|exec設定ガイド]] を参照する。

| 用途                          | モデル        | reasoning effort | 方針                               |
| ----------------------------- | ------------- | ---------------- | ---------------------------------- |
| 標準 edit / review / reporter | `gpt-6-luna`  | `medium`         | 高速・低コストな通常作業           |
| expert edit / review          | `gpt-6.1-sol` | `high`           | 複雑な分析・設計判断・重要レビュー |

## 6. `.codex/config.toml` 設計

`.codex/config.toml` は trusted project で読み込まれるプロジェクト共通設定である。認証・provider・個人 profile は置かず、チームで共有可能な実行デフォルト（モデル、reasoning effort、`approval_policy = "on-request"`、`sandbox_mode = "workspace-write"`、`web_search`、subagent の並列上限）のみ定義する。値は実際のファイル `.codex/config.toml` を正とする。

自動実行では `.specdojo/exec-defaults.yaml` の command template で sandbox を明示する。CLI flag と `-c key=value` は `.codex/config.toml` より優先される。`--profile` は `~/.codex/<profile-name>.config.toml` を読み込む個人設定であり、プロジェクト共有設定としては使用しない。

## 7. `AGENTS.md` 設計

リポジトリルートの `AGENTS.md` は、すべての Codex セッションが読み込む共通ルールを記述する。Language・Project Policy・Safety の3セクションで構成する。

Codex は Git root から現在の作業ディレクトリまで `AGENTS.md` を探索し、より近いディレクトリの指示を後から適用する。局所ルールは対象ディレクトリの `AGENTS.md`、一時的な上書きは `AGENTS.override.md` に記述する。

SpecDojo のタスク実行手順は exec plan ファイル自体に記載されるため、`AGENTS.md` には含めない。

## 8. Codex worker と custom agent の設計

worker は全員 `stage_role`（`executor` / `reporter`）を持つ pipeline 構成とし、単体で edit/review を完結する legacy 構成は使わない。`stage_role: executor` は成果物の編集・検証だけを行い result を更新せず、`mode: edit` は成果物への書き込みを許可し、`mode: review` は成果物・result のいずれへの書き込みも `developer_instructions` と plan の指示で禁止する（Codex の sandbox はパス単位の書き込み制御を持たないため、この境界はプロンプトと specdojo CLI の commit 許可リストで作る）。`stage_role: reporter` は executor の evidence から構造化 result を作るだけで、ファイルへは一切書き込まない。

### 8.1. SpecDojo worker

`specdojo exec run` が直接起動する Codex プロセスを worker と呼ぶ。worker は渡された plan を1件だけ実行する。モデルと effort は「モデル選択」、起動引数は「起動コマンドの設計」に示す。

| 実体                   | 別名                           | mode   | stage_role | proficiency | 用途                               |
| ---------------------- | ------------------------------ | ------ | ---------- | ----------- | ---------------------------------- |
| `luna-executor`        | `codex-executor`               | edit   | executor   | `normal`    | 標準的な文書作成・実装             |
| `sol-executor`         | `codex-expert-executor`        | edit   | executor   | `expert`    | 複雑な設計判断・詳細分析を伴う実装 |
| `luna-review-executor` | `codex-review-executor`        | review | executor   | `normal`    | done_criteria の多観点レビュー     |
| `sol-review-executor`  | `codex-expert-review-executor` | review | executor   | `expert`    | 高品質な多観点レビュー             |
| `luna-reporter`        | `codex-reporter`               | -      | reporter   | `normal`    | evidence からの構造化 result 生成  |

### 8.2. `.codex/agents/*.toml`

custom agent は親 Codex セッションが明示的に spawn する subagent である。SpecDojo が複数 worker を起動する仕組みとは別であり、1つの複雑な plan 内で探索・レビューなどを委譲する場合だけ使用する。名称は worker の別名に揃えているが、`codex-reporter` はファイルへ一切書き込まない役割のため subagent 定義を持たない。

必須フィールドは `name`・`description`・`developer_instructions`。モデル、reasoning effort、sandbox などは親セッションから継承するか、agent ファイルで上書きする。本文には最小限の実行契約だけを置き、タスク固有の手順は edit / review plan を正本とする。

配布原本は `templates/codex/agents/` 配下に置く。利用プロジェクトの `.codex/agents/` へは `specdojo config scaffold --provider codex` で配置する。sandbox はどれも `workspace-write`、モデルと effort は worker の同じ段にそろえる。

| ファイル名                          | モデル        | reasoning effort | 委譲する作業                                           |
| ----------------------------------- | ------------- | ---------------- | ------------------------------------------------------ |
| `codex-executor.toml`               | `gpt-6-luna`  | `medium`         | 標準の edit（成果物の編集・検証。result は更新しない） |
| `codex-expert-executor.toml`        | `gpt-6.1-sol` | `high`           | 複雑な分析・設計判断を伴う edit                        |
| `codex-review-executor.toml`        | `gpt-6-luna`  | `medium`         | 標準の review（成果物・result とも変更しない）         |
| `codex-expert-review-executor.toml` | `gpt-6.1-sol` | `high`           | 複雑な多観点 review                                    |

並列 write は競合しやすいため、親セッションからsubagentをspawnする場合も同一ファイルを複数agentへ割り当てない。

### 8.3. agent 選択の仕組み

Codex連携には、SpecDojo workerの選択とCodex custom subagentの選択という2段階がある。command lineの引数だけで `.codex/agents/*.toml` を選択する仕組みではない。

```text
sch-strategy の phase 要件
   ↓
SpecDojo が .specdojo/agent-members.yaml から worker を選択
   ↓
providers.codex の command template を worker 属性で展開して codex exec を起動
   ↓
Codex が AGENTS.md と標準入力の plan を読み込む
   ↓
必要な場合だけ、親 Codex が .codex/agents/*.toml の custom subagent を spawn
```

#### SpecDojo workerの選択

`specdojo exec run` は、taskのphase要件と `.specdojo/agent-members.yaml` の各memberを次の順で照合する。

1. `type: agent` であり、起動コマンドを解決できる（provider に command template があるか、member に `command` 上書きがある）memberだけを候補にする。
2. taskのagent_pipeline stage（`executor` / `reporter`）とmemberの `stage_role` が一致する候補だけを残す。
3. memberが `mode` を持つ場合は、taskの `mode` と一致する候補だけを残す（`mode` を持たない member は edit/review どちらのtaskにもマッチする）。`reporter` stageの選定ではtaskの `mode` そのものを比較条件に使わない（reporterの役割はedit/reviewで変わらないため）。
4. taskが要求する `capabilities` をすべて持つ候補だけを残す。
5. taskに `proficiency` が指定されている場合は、同じ値の候補だけを残す。未指定なら `frontier` を除外する。明示要求と起動設定の共通契約は [[sysd-cross-cutting-policy|システム設計横断ルール]] の `scp-SEL-001` / `scp-CFG-001` に従う。
6. `priority` の数値が小さい候補を優先する。
7. `priority` が同じ場合は、task要件に対する余分なcapabilityが少ない候補を優先する。

並べ替え後の先頭候補が通常の実行workerになる。critical path上でrate limitが発生し、fallback方針が `try_next` の場合は、同じ条件に適合する後続候補を順に試す。

たとえば、phaseが `mode: edit`、`stage_role: executor`、`proficiency: expert`、`capabilities: [web_search]` を要求する場合、`sol-executor` がCodex候補になり、「起動コマンドの設計」のテンプレートが `--model gpt-6.1-sol`、`model_reasoning_effort="high"` で展開される。

このcommandの `--model`、`--sandbox`、`model_reasoning_effort` は、選択済みworkerの実行設定であり、worker名を選択する引数ではない。`codex exec` にはOpenCodeやClaude Codeの `--agent <name>` に相当する直接worker選択オプションはない。

memberを明示して実行する場合は、段ごとに実体名か別名を指定する。`stage_role` を持つ member を `--by` に渡すと拒否される。event と result の actor には実体名を記録する。

```bash
specdojo exec run --executor-by codex-expert-executor --reporter-by codex-reporter --task <task-id>
```

#### Codex custom subagentの選択

`.codex/agents/*.toml` は、起動済みの親Codexが内部で追加agentへ委譲する場合の定義である。SpecDojoと `codex exec` のcommand lineは、このファイルを直接選択しない。

親Codexはsubagentのnameとdescriptionを参照し、必要な場合に明示的にspawnする。spawnしない場合、`.codex/agents/*.toml` はworker実行へ影響せず、workerは `AGENTS.md`、command template から解決した起動コマンド、標準入力のplanだけで動作する。

workerの別名とcustom subagentのnameは同じだが、Codex CLIが自動的に両者を関連付けるわけではない。たとえば `.specdojo/agent-members.yaml` で `codex-expert-executor`（実体は `sol-executor`）が選ばれても、`.codex/agents/codex-expert-executor.toml` が自動適用されることはない。

## 9. エージェント割り当て設定

### 9.1. 起動コマンドの設計

起動コマンドは [[sysd-cross-cutting-policy|システム設計横断ルール]] の `scp-CFG-001` に従い、`.specdojo/exec-defaults.yaml` の `providers.codex` で定義する。`.specdojo/agent-members.yaml` の member には `command` を書かない。`codex exec` には worker 名を選択するオプションがないため、テンプレートに `{nickname}` は含めず、`{model}` は member の `model`、`{effort}` は `command_params.by_proficiency` から展開する。

```yaml
providers:
  codex:
    command_template: 'codex exec --ephemeral --sandbox workspace-write -c approval_policy="never" -c sandbox_workspace_write.network_access=false --model {model} -c model_reasoning_effort="{effort}"'
    command_params:
      by_proficiency:
        normal: { effort: medium }
        expert: { effort: high }
```

`--ephemeral` はセッション rollout ファイルを保存しない。実行履歴の正本は SpecDojo の event・plan・result とする。モデルを新しい世代へ替えるときは、名簿の実体の `model` と `.codex/agents/*.toml` を合わせて変え、配布原本（`templates/init-agent-members.yaml`、`templates/codex/agents/`）との差を確認する。

### 9.2. `sch-strategy-<track>.yaml`

phase の共通契約は親設計に従う。Codex の Web 検索が必要な phase は `capabilities: [web_search]` を指定し、複雑な実装や設計判断が必要な場合は `proficiency: expert` を指定する。

### 9.3. `.specdojo/exec-defaults.yaml`

共通の retry / fallback / block 方針とグローバル既定 / provider 別上書きの2層構造は親設計に従う。Codex 固有の検出条件は `providers.codex.rate_limit_detection` に置き、`.specdojo/agent-members.yaml` で `provider: codex` の member に適用する。

単体・統合テスト、型検査、lint など `pipeline.parent_validations` に挙げた検証は親 runner が sandbox の外で実行し、worker は流さない。実 Git・worktree・CLI 子プロセスを使う検証のために sandbox を広げないためである。

```yaml
providers:
  codex:
    rate_limit_detection:
      stderr_patterns:
        - "rate limit"
        - "429"
        - "session limit"
        - "weekly limit"
        - "usage limit"
```

親検証は固定の ID で解決し、Codex の出力に書かれた command は実行しない。結果は `source: runner` 付きで evidence へ追記され、reporter の判定の根拠になる。

Codex は API 利用と ChatGPT プラン利用で limit の考え方が異なり、複数の limit がスタックする。kind への正規化は `src/exec/limit.ts`、回復の手順は [[specdojo:exec-operation-guide|exec運用ガイド]] の「レートリミット対応」を正とする。

| limit               | 概要                                                                        | reset まで | kind              | 扱い                                                                     |
| ------------------- | --------------------------------------------------------------------------- | ---------- | ----------------- | ------------------------------------------------------------------------ |
| rate limit（`429`） | API リクエスト過多による一時制限                                            | 秒〜分     | `rate_limit`      | 別候補への切り替えか、待機して再試行                                     |
| 5時間枠（session）  | ChatGPT プランのローリング5時間枠。ローカルメッセージとクラウドタスクで共有 | 時間       | `session_limit`   | run 内で待たない。別候補が無ければ block し、読み取った reset 時刻で再開 |
| 週次上限            | 5時間枠とは別にスタックする上限。5時間枠の reset では回復しない             | 日〜週     | `quota_exhausted` | run 内で待たない。明示の reset 時刻が無ければ人の判断で再開              |

汎用的な `exit_codes: [1]` は使わず stderr で判定する。残量と reset 時刻は `codex` の `/status` で人が確認する補助情報とする。stderr の実文言は CLI バージョンで変わりうるため、新しい文言を観測したら pattern と `tests/src/exec/limit.test.ts` の事例を合わせて更新する。

実際のファイル: `.specdojo/exec-defaults.yaml`

### 9.4. `exec run` による実行

共通の実行コマンドは親設計を参照する。Codex member は phase の `capabilities` / `proficiency` と `.specdojo/agent-members.yaml` の属性により自動選択される。

## 10. 非対話実行と出力

`codex exec` は進捗を stderr、最終メッセージを stdout に出力する。`--json` を指定すると JSONL イベントを stdout に出力できる。SpecDojo の判定を構造化出力へ拡張する場合は、`--output-schema` と `--output-last-message` の利用を検討する。

`--json` の `turn.completed` event には usage 情報を含められるため、input token、cached input token、output token などの実測値は取得できる。一方で、残り quota、残り session 枠、reset 時刻を返す documented な共通 status コマンドは前提にしない。`codex login status` は認証状態の確認用であり、利用残量 API ではない。

`specdojo exec run` との統合では、plan の内容は**引数ではなく stdin** 経由で渡す。YAML frontmatter の `---` がコマンドラインオプションとして誤認されるのを防ぐためである。

非対話実行では新しい承認要求に応答できない。必要な操作が sandbox の範囲を超える場合は、権限を広げて再実行せず非0で終了し、runner に block 判断を戻す。

## 11. worktree 分離セットアップ

worktree のライフサイクル、配置、ブランチ名、イベントファイル名は親設計に従う。edit worker の並列実行ではworktreeを使用する。review workerとreporterは成果物・resultとも変更しないため、成果物競合防止を目的としたworktree分離は不要とする。

## 12. 公式仕様参照

- [Codex configuration](https://developers.openai.com/codex/config-basic)
- [Codex CLI reference](https://developers.openai.com/codex/cli/reference)
- [Codex non-interactive mode](https://developers.openai.com/codex/noninteractive)
- [Custom instructions with AGENTS.md](https://developers.openai.com/codex/guides/agents-md)
- [Codex subagents](https://developers.openai.com/codex/subagents)

## 13. 検証観点・関連文書

| 観点                 | 検証先・期待結果                                                                                                                                         |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 起動コマンド・段指定 | `tests/src/exec/agent-config-command.test.ts`、`tests/src/exec/run/resolve-command.test.ts`。`model` と effort が展開され、`--by` での段の取り違えを拒む |
| 制限の検出           | `tests/src/exec/limit.test.ts`。通常の失敗を制限と扱わず、kind と解除時刻を読み取る                                                                      |
| 書き込みの境界       | `tests/src/exec/worktree-ops.integration.test.ts`。許可リスト外の変更を統合しない                                                                        |
| 配布                 | `tests/src/shared/provider-scaffold.test.ts`。agent 定義を配置し、既存ファイルを上書きしない                                                             |
| 設定変更後の解決     | `specdojo exec run --task <task-id> --dry-run`。意図した実体・モデル・effort・sandbox が表示される                                                       |

全体の所在は [[sysd-index|システム設計索引]]、失敗と再開の順序は [[sysd-critical-flows|システム設計重要フロー]]、CLI の更新は [[opr-agent-cli-update|外部エージェントCLI更新]] を参照する。
