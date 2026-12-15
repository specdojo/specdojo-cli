---
specdojo:
  id: coordinator-templates
  type: guide
  status: draft
---

# 統括オーケストレーター テンプレート

## 1. 目的

統括オーケストレーター（`coordinator-orchestrator`）の配布原本です。設計は [[specdojo:coordinator-orchestrator-guide|統括オーケストレーター設計ガイド]] を参照します。このディレクトリは `config scaffold` の自動コピー対象ではありません。保護された設定（`.agents/skills/`・`.claude/` など）を含む配置は、人が行います。

## 2. 構成

| パス                                       | 配置先の案                                 | 説明                                                                                    |
| ------------------------------------------ | ------------------------------------------ | --------------------------------------------------------------------------------------- |
| `skills/coordinator-orchestrator/SKILL.md` | `.agents/skills/coordinator-orchestrator/` | 統括の本文。環境ごとのラッパー（`.claude/skills/` など）は既存の skill と同じ形で作る   |
| `claude/settings.coordinator.json`         | `.specdojo/claude/`                        | 統括の agent の permission。書き込みを統括の project の `base_path` に限り、Bash を絞る |
| `codex/coordinator.rules`                  | `.codex/rules/`                            | codex の command rule の案                                                              |
| `pm-coordinator-playbook-template.md`      | 運用メモ（`where playbook` のパス）        | 統括の運用メモの雛形。章立ては運用メモの rulebook に合わせる                            |

## 3. 環境ごとの表し方

| 絞り込み                                                                                                  | claude                                        | codex                                             |
| --------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------- |
| 書き込みを統括の project の `base_path` に限る                                                            | `permissions.allow` の `Edit`・`Write` のパス | sandbox の `writable_roots` を `base_path` に限る |
| `git push`・`guarded-push`・`git tag`・`npm publish`・`register close`・`coordinator plan approve` を拒否 | `permissions.deny` の `Bash(...)`             | `prefix_rule` の `decision = "forbidden"`         |

`<project-id>` に合わせて、`settings.coordinator.json` の `prj-0000` を統括の project の `base_path` に書き換えます。agent 起動は統括の project のリポジトリで行い、`--settings` に上の設定を渡します。上限は統括の設定 `coordinator.limits` が正で、agent の設定では絞りません。
