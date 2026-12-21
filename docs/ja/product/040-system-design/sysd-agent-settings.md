---
specdojo:
  id: sysd-agent-settings
  type: architecture
  status: draft
  rulebook: specdojo:sysd-rulebook
  part_of:
    - sysd-index
---

# エージェント実行・共通設計

SpecDojo CLIと外部エージェントCLIを組み合わせた実行モデルの入口を定義する。本書は共通の目的・責務境界と子設計への導線を保持し、横断的な必須ルールは`sysd-cross-cutting-policy`を正本とする。

## 1. 目的・適用範囲

対象は`specdojo exec run`による非対話実行と、対話型オーケストレーターからSpecDojoを操作する構成である。provider固有の認証・モデル・権限・agent定義は子設計、CLI更新操作は`opr-agent-cli-update`へ委ねる。

## 2. 設計方針・責務境界

| 層                  | 責務                                                    | 責務外                         |
| ------------------- | ------------------------------------------------------- | ------------------------------ |
| SpecDojo CLI        | task状態、依存、plan・result・eventを管理する           | 成果物内容の判断・編集         |
| agent               | 渡されたplanを解釈し、editまたはreviewを実行する        | claim、並列起動、統合制御      |
| `specdojo exec run` | member選択、phase、並列数、worktree、失敗処理を制御する | 成果物内容の判断・編集         |
| orchestrator        | 人との対話から対象とコマンドを提案し、承認後に実行する  | 非対話executorの代替、最終承認 |

非対話の runner と対話の orchestrator を併用するのは、範囲が plan で決まる作業は無人で進め、対象の選定や承認が要る操作には人の判断を残すためである。どちらも内容の判断と排他・統合の制御を分け、provider を差し替えても task の状態を一貫させる（`scp-EXE-001`）。プロジェクトの価値との対応は [[sysd-cross-cutting-policy|システム設計横断ルール]] の「概要（適用範囲・優先順位）」を参照する。

規範は同書の Rule ID を正とする: 責務分離 `scp-EXE-001`・`scp-EXE-002`、member 選択 `scp-SEL-001`、設定解決 `scp-CFG-001`〜`scp-CFG-003`、利用制限 `scp-RET-001`〜`scp-RET-003`、イベント `scp-STA-001`・`scp-STA-002`、worktree `scp-GIT-001`〜`scp-GIT-004`、保護 `scp-SEC-001`・`scp-SEC-002`。事故予防が必要な順序と失敗経路は [[sysd-critical-flows|システム設計重要フロー]] を参照する。

## 3. 共通実行モデル

```text
schedule / register item
  → plan生成・claim
  → phase要件に適合するmember選択
  → 必要なworktreeを割当
  → agentがeditまたはreview
  → 検証・result確定
  → commit・直列統合・complete、またはblockして再開条件を保持
```

設定の一次情報は `.specdojo/exec-defaults.yaml` と `.specdojo/agent-members.yaml`、人間名簿の一次情報は project 配下の `pm-members.yaml`、実行状態の一次情報は project 配下の plan・result・append-only event である。設定のキーと変更手順は [[specdojo:exec-config-guide|exec設定ガイド]] を参照する。

register pipeline は、個票の `difficulty` と `.specdojo/exec-defaults.yaml` の `routing` がそろう場合、難易度別に executor・reporter・rate limit 対応を解決する。CLI の段別指定を最優先し、難易度または表がない場合は `stage_role` と `priority` による従来の自動選択へ戻す。夜間 orchestrator も独自選択を持たず、同じ `exec run --register` の解決を使用する。

provider 共通の保護は `scp-SEC-002`（親が実行する設定の差分検査）と `scp-GIT-004`（Git 環境の隔離と状態の比較）に従い、通常実行・in-place・trial・分割した worktree コマンドのすべてへ適用する。違反した run は親検証・reporter・統合へ進めず block し、branch と worktree を保持する。provider 固有の permission / sandbox は第一層として維持するが、この判定の入力には使わない。

### 3.1. 1 段の所要時間を減らす処理

pipeline の 1 段（worktree の準備、executor、親の検証、reporter、統合）のうち、結果を変えずに省ける処理を次のように省く（PJR-T01P）。どれも設定が無ければ従来どおり動く。

| 処理            | 省き方                                                                                                                                   | 省かない条件                                                                                                                          |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 親の検証        | `pipeline.parent_validations` の要素に `paths` を書いた検証は、executor が変えたファイルが合わなければ流さず `not_applicable` を記録する | `paths` が無い、変更一覧が無いか上限で切れた、統合先を取り込んだ後の再検証                                                            |
| 統合の commit   | `pipeline.commit_hook_skips` の hook を、`covered_by` の親の検証がすべて `passed` のときだけ `LEFTHOOK_EXCLUDE` で外す                   | 親の検証が `not_applicable`・失敗・未記録、手動の commit、別のリポジトリの検証、検証の後に内容が変わったプロダクトリポジトリの commit |
| reporter        | `pipeline.mechanical_result` が `true` のとき、edit result を executor の報告と証跡から runner が作る                                    | review、完了でない結果、`final_message` が空、描画の失敗                                                                              |
| worktree の準備 | `npm ci` を `--prefer-offline --no-audit --no-fund` で流す                                                                               | なし（lock が同じなら入る依存は同じ）                                                                                                 |

統合の commit で hook を外してよいのは、親の検証が同じ worktree の同じ変更に対して同じ検査を流し、その結果が evidence に `source: runner`・`passed` として残っているからである。親の検証の後に変わるのは、reporter・runner が書く result・個票・event と、hook（`stage_fixed`）による整形だけで、型や振る舞いは変わらない。根拠の evidence を読めない場合と、ファイルを書き換える整形の hook は外さない。

プロダクトリポジトリの commit でも同じ設定を使い、`covered_by` のラベルのリポジトリと commit 先が一致する要素だけを効かせる（PJR-C7XK）。プロダクトには runner が書く記録が入らないため、内容が変わらないことを厳密に確かめる。runner は親の検証を始める前に、worktree の内容（`HEAD` の tree と未 commit のファイル）の指紋を、プロダクトの検証の `content_fingerprint` として evidence に記録し、commit の直前に計算し直して一致したときだけ hook を外す。統合の段の再試行で統合先を取り込んだ場合や、指紋の無い古い evidence では外さない。

reporter なしで作る result の項目は次のとおりで、要約や判断が要る review の verdict、block の説明は従来どおり reporter が書く。pipeline state の reporter の actor には、register の遷移と再開で実行者として使うため割り当てた reporter を記録し、runner が書いたことは result の「進め方」とログに残す。

- 実施内容: executor の `final_message` の各行。
- 変更ファイル: evidence の変更一覧と git の行数（従来から runner が作る）。
- 申し送り: executor の `handoff` と runner が導く検証の注記（従来から runner が作る）。
- 進め方: runner が作ったことを示す固定の文。

## 4. 子設計一覧

| 子設計                                                                    | 対象               | 固有責務                                | 選択条件                   |
| ------------------------------------------------------------------------- | ------------------ | --------------------------------------- | -------------------------- |
| [Claude Codeエージェント設定](sysd-claude-agent-settings.md)              | Claude Code        | 認証、モデル、agent定義、起動設定       | `provider: claude`         |
| [Codexエージェント設定](sysd-codex-agent-settings.md)                     | Codex              | sandbox、モデル、custom agent、起動設定 | `provider: codex`          |
| [OpenCodeエージェント設定](sysd-opencode-agent-settings.md)               | OpenCode / Ollama  | ローカルLLM、agent定義、起動設定        | `provider: opencode`       |
| [GitHub Copilotエージェント設定](sysd-github-copilot-agent-settings.md)   | GitHub Copilot CLI | 認証、agent定義、非対話実行             | `provider: copilot`        |
| [Antigravity CLIエージェント設定](sysd-antigravity-agent-settings.md)     | Antigravity CLI    | 認証、モデル、指示読込、起動設定        | `provider: antigravity`    |
| [オーケストレーターエージェント設定](sysd-orchestrator-agent-settings.md) | 対話型orchestrator | 提案・承認・実行境界、固定worktree起動  | 人との対話から操作する場合 |

`provider: custom`は共通の上書き拡張点であり、固有の標準provider設計は持たない。採用する場合は独立した子設計を追加する。

## 5. 検証観点・関連文書

| 種別       | 参照先                                                               | 確認事項                                  |
| ---------- | -------------------------------------------------------------------- | ----------------------------------------- |
| 全体入口   | [システム設計](sysd-index.md)                                        | 設定・実装SSOTの所在                      |
| 横断ルール | [システム設計横断ルール](sysd-cross-cutting-policy.md)               | 責務、設定、失敗、worktreeの必須事項      |
| 重要フロー | [システム設計重要フロー](sysd-critical-flows.md)                     | 並列・統合・ID・PR・延期再開              |
| Job        | [Job実行設計](sysd-job-execution.md)                                 | job runからexec基盤への委譲               |
| 運用手順   | [外部エージェントCLI更新](../090-operations/opr-agent-cli-update.md) | CLI更新と証跡                             |
| 運用手順   | [[specdojo:exec-operation-guide\|exec運用ガイド]]                    | block・利用制限・保護違反の後の確認と再開 |

制約ごとの検証先は次のとおりとし、`npm run test:unit` / `npm run test:integration` で該当ケースが成功することを合格とする。パスは `tests/src/exec/` からの相対で示す。

| 制約              | 検証先                                                                                                    | 期待結果                                                         |
| ----------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| member 選択・起動 | `agent-config.test.ts`、`agent-config-command.test.ts`、`frontier.test.ts`、`run/resolve-command.test.ts` | 適合する候補だけを選び、未解決の変数と段の取り違えを起動前に拒む |
| 保護              | `agent-protected-config.test.ts`、`agent-git-state.integration.test.ts`                                   | 保護設定・HEAD・local config の変更を検知する                    |
| worktree・統合    | `worktree-ops.integration.test.ts`                                                                        | 競合・違反では統合しない                                         |
| 利用制限・再開    | `limit.test.ts`、`run/pinned-rate-limit.test.ts`、`run/resume.test.ts`                                    | 通常の失敗と区別し、根拠のある時刻で再開する                     |
| 段の処理の省略    | `commit-hook-skips.test.ts`、`parent-validation.test.ts`、`mechanical-result.test.ts`                     | 条件を満たさなければ省かない                                     |
