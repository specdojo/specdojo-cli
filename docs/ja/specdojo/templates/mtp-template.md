---
specdojo:
  id: specdojo:mtp-template
  type: template
  status: ready
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: test
      status: draft
      rulebook: specdojo:mtp-rulebook
      based_on: _BASED_ON_
      supersedes: []
---

# 移行テスト計画: _PROJECT_NAME_

## 1. 概要（index）

_TODO_: 何を移行し、何をリハーサルで事前に確かめるかを 1〜3 行で記述する。`mtp-<term>` では、見出しの `index` を `<term>` に替え、対象に含むもの・含まないものも書く。

## 2. リハーサル回数とスケジュール

| 回数   | 予定日 | 目的   | 完了条件 |
| ------ | ------ | ------ | -------- |
| _TODO_ | _TODO_ | _TODO_ | _TODO_   |

## 3. テスト環境/データ準備

_TODO_: 環境と前提設定、データセット ID、初期化と後始末、データ準備の担当 Role code と手順の参照先を記述する。

## 4. 検証観点（件数/差分/業務シナリオ）

| 観点   | 方法   | 期待値 |
| ------ | ------ | ------ |
| _TODO_ | _TODO_ | _TODO_ |

## 5. 合否基準

| 項目   | 基準   | 判定者 |
| ------ | ------ | ------ |
| _TODO_ | _TODO_ | _TODO_ |

## 6. 差異発生時の扱い（許容/修正/再実行）

| 区分     | 扱い   | 判定者 | 管理記録への転記 |
| -------- | ------ | ------ | ---------------- |
| 許容差内 | _TODO_ | _TODO_ | _TODO_           |
| 許容差超 | _TODO_ | _TODO_ | _TODO_           |
| 重大障害 | _TODO_ | _TODO_ | _TODO_           |

_TODO_: 再実行の上限（回数と期限）と判定者を記述する。

## 7. 結果報告フォーマット

_TODO_: 報告先を記述する。

| 項目   | 記載内容 |
| ------ | -------- |
| _TODO_ | _TODO_   |

## 8. GO/NO-GO判断プロセス

_TODO_: 判定者、参照する証跡、GO・条件付き GO・NO-GO の判断条件を記述する。

## 9. 関連ドキュメント

- _TODO_: `mtp-index` では各 `mtp-<term>` へ、`mtp-<term>` では `mtp-index` への導線を `[[doc-id]]` 形式で記述する。分冊がなければ `（本書のみ）` と書く。
