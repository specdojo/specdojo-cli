---
specdojo:
  id: coordinator-templates
  type: guide
  status: draft
---

# 統括オーケストレーター テンプレート

## 1. 目的

統括オーケストレーター（`coordinator-orchestrator`）の配布原本です。設計は [[specdojo:coordinator-orchestrator-guide|統括オーケストレーター設計ガイド]] を参照します。

`config scaffold --coordinator` が、統括の project の ID と `base_path` を差し込んで配置します。手で写す必要はありません。

```bash
npx specdojo config scaffold --coordinator --project prj-0000 \
  --manages prj-0001 --manages prj-0002 --provider claude --dry-run
```

## 2. 構成

| パス                                                                                    | 配置先                                                      | 説明                                                                             |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `skills/coordinator-orchestrator/SKILL.md`                                              | `.agents/skills/coordinator-orchestrator/`                  | 統括の手順の本文                                                                 |
| `claude/agents/coordinator-orchestrator.md`                                             | `.claude/agents/`                                           | 起動 script が `--agent` で選ぶ入口。本文を読ませる                              |
| `claude/skills/coordinator-orchestrator/SKILL.md`                                       | `.claude/skills/coordinator-orchestrator/`                  | `.agents/skills` を読まない Claude Code のためのラッパー                         |
| `claude/settings.coordinator.json`                                                      | `.specdojo/claude/`                                         | 統括の agent の permission。書き込みを `base_path` と `tmp/` に限り、Bash を絞る |
| `codex/coordinator.md`                                                                  | `.specdojo/codex/`                                          | 起動 script が `--prompt-file` で渡す入口。本文を読ませる                        |
| `codex/coordinator.rules`                                                               | `<base_path>/.codex/rules/`                                 | codex の command rule                                                            |
| `pm-coordinator-playbook-template.md`・`pm-coordinator-playbook-template.en.md`（英語） | 運用メモ（`where playbook` のパス）。`output_locale` で選ぶ | 統括の運用メモの雛形。章立ては運用メモの rulebook に合わせる                     |

`claude/` と `codex/` のファイルは、`--provider` で選んだ方だけを置きます。

差し込む場所は `_PROJECT_ID_`・`_PROJECT_BASE_PATH_`・`_PROJECT_NAME_`（運用メモだけ）です。

## 3. 環境ごとの表し方

| 絞り込み                                                                                                  | claude                                        | codex                                                                                 |
| --------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------- |
| 書き込みを統括の project の `base_path` に限る                                                            | `permissions.allow` の `Edit`・`Write` のパス | `-C <base_path>` で作業フォルダにし、sandbox（`workspace-write`）の書き込み範囲を絞る |
| `git push`・`guarded-push`・`git tag`・`npm publish`・`register close`・`coordinator plan approve` を拒否 | `permissions.deny` の `Bash(...)`             | `prefix_rule` の `decision = "forbidden"`                                             |

codex の rule を最上位の `.codex/rules/` に置くと、同じリポジトリのほかの project のオーケストレーターまで `guarded-push` と `register close` を拒まれます。このため、統括の作業フォルダの `.codex/` に置きます。

上限は統括の設定 `coordinator.limits` が正で、agent の設定では絞りません。
