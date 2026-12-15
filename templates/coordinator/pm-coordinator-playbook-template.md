---
specdojo:
  id: _PROJECT_ID_:pm-orchestrator-playbook
  type: project
  status: draft
  rulebook: specdojo:pm-orchestrator-playbook-rulebook
  supersedes: []
---

# _PROJECT_NAME_ の統括オーケストレーター運用メモ

## 1. 目的と適用範囲

_TODO_: 統括の project と管理する project（`coordinator.manages`）を書く。配布した skill `coordinator-orchestrator` に従う範囲と、本書が加える範囲を分ける。skill と設計ガイドの手順は再掲しない。

- _TODO_: 記述の根拠にした運用の期間か版と、書き直す条件を書く。

## 2. agent の使い分けと癖

_TODO_: 計画の案を作る agent と起動の頻度（1 日 1 回）、使わない agent とその理由を書く。

| agent            | 癖・制約 | 対応   |
| ---------------- | -------- | ------ |
| _AGENT_NICKNAME_ | _TODO_   | _TODO_ |

## 3. 実行の運び方

_TODO_: 計画の案の routine と付与の routine の起動時刻、利用者が承認を行う経路（`coordinator plan approve --by <人>`）を書く。

```bash
_TODO_
```

- _TODO_: 1 日の上限（`coordinator.limits`）を決めた根拠と、各 project の夜間実行の有効・無効を書く。

## 4. 止まったときの再開

| 止まり方                 | 原因の例                                        | 再開の仕方 |
| ------------------------ | ----------------------------------------------- | ---------- |
| `collect` が終了コード 2 | 管理する project の refs が読めない             | _TODO_     |
| `grant` が `refused`     | 期限切れ・要約値の不一致・相手の CLI の版が古い | _TODO_     |

## 5. close の前の確かめ方

_TODO_: 計画の項目が各 project の夜間実行で close まで進んだかを、翌朝の `collect` で確かめる手順を書く。

## 6. 保護された設定の扱い

_TODO_: 統括の agent の設定（`.specdojo/claude/settings.coordinator.json` など）と `coordinated_by`・`coordinator` の宣言は保護された設定のため、変更案の置き場所と、人が反映する経路を書く。

## 7. 落とし穴

- _TODO_: 任意。起きた事例と避け方を書く。なければ章を消す。
