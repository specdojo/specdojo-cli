---
specdojo:
  id: specdojo:skill-reference
  type: reference
  status: draft
---

# オーケストレーターの skill リファレンス

Skill Reference

**対象範囲**

- オーケストレーターが呼び出す配布済みの skill

**ここで引けるもの**

- skill ごとの呼び出し条件、扱う範囲、置き場、配布先
- skill の呼び出しと変更時の扱い

**詳細の参照先**

- 運用方法は [[specdojo:orchestrator-operation-guide|オーケストレーター運用ガイド]] を参照してください。

## 1. 配布する skill

オーケストレーター本文が呼ぶ skill を示します。置き場の `<name>` は表の名前です。正本は `.agents/skills/<name>/SKILL.md`、配布原本は `templates/agent-skills/<name>/SKILL.md` と Claude Code のラッパー `templates/claude/skills/<name>/SKILL.md` です。利用先では全 provider に `.agents/skills/<name>/SKILL.md` を置き、Claude Code にはさらに `.claude/skills/<name>/SKILL.md` を置きます。配布 provider は Claude Code、Codex、Copilot、OpenCode、Antigravity です。

| 名前                        | 呼ばれる条件                                                      | 扱う範囲                                                                                         | 置き場   | 配る provider |
| --------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------- | ------------- |
| `specdojo-onboarding`       | 開始時の段階 0〜2、または運用中に設定不足が分かったとき           | 統括を使うかの確認、project 作成、統合ブランチ、リモートと `sync` の準備、最初の起票と必要な設定 | 上記共通 | 上記 5 種     |
| `specdojo-joining`          | 段階 3 でニックネームが未設定、名簿にない人、または案内を求めた人 | 参加者への概要、名簿と設定、最初の着手の案内                                                     | 上記共通 | 上記 5 種     |
| `specdojo-criteria-writing` | 個票の完了条件を書く・直すとき                                    | 検証可能な完了条件と検査、保護設定、未決事項                                                     | 上記共通 | 上記 5 種     |
| `specdojo-close-check`      | 項目を close する前                                               | 完了条件と差分・個票・result の照合、統合後の確認                                                | 上記共通 | 上記 5 種     |
| `specdojo-exec-recover`     | run が待機・失敗で止まったとき、または claim が残ったとき         | 原因の判別と再開                                                                                 | 上記共通 | 上記 5 種     |
| `specdojo-exec-in-session`  | 自分または subagent で項目を実装するとき                          | 会話内での登録簿項目の edit、検査から統合まで                                                    | 上記共通 | 上記 5 種     |
| `specdojo-commit-message`   | commit メッセージを書く・直すとき                                 | 題名・本文・流し直しの書き分け・リポジトリごとの違い・`Refs:`                                    | 上記共通 | 上記 5 種     |

## 2. 呼び出しと変更

本文の呼び出しは「skill `<name>`（`.agents/skills/<name>/SKILL.md`）に従う」の形です。配布済みのファイルを変更したい場合は `npx specdojo update --files-only` で原本と比較し、対話で `k` を選ぶと手元の内容を残す判断が記録されます。詳細は [[specdojo:command-reference-setup|CLIコマンドリファレンス（導入と設定）]] を参照してください。
