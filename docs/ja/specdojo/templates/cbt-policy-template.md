---
specdojo:
  id: specdojo:cbt-policy-template
  type: template
  status: draft
  rulebook: specdojo:cbt-policy-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: test
      status: draft
      rulebook: specdojo:cbt-policy-rulebook
      based_on: _BASED_ON_
---

# _DELIVERABLE_NAME_

_DELIVERABLE_OVERVIEW_

## 1. 概要

_TODO_: 対象、守る品質、テストの道具とテストコードの置き場、契約の正本（文書 ID）を 1〜3 文で書く。

## 2. 契約の分け方

<!-- 手の内でない相手ごとに「相手に前提とする契約」の列を足す。契約がない升は「該当なし（理由）」、未調査の升は _TODO_ にする。 -->

| 階層           | 自分が保証する契約（_OWN_COMPONENT_NAME_） | 相手に前提とする契約（_COUNTERPART_NAME_） |
| -------------- | ------------------------------------------ | ------------------------------------------ |
| 構文           | _TODO_: 契約の例（正本の ID）              | _TODO_: 契約の例（正本の ID）              |
| 振る舞い       | _TODO_: 契約の例（正本の ID）              | _TODO_: 契約の例（正本の ID）              |
| 同期           | _TODO_: 契約の例（正本の ID）              | _TODO_: 契約の例（正本の ID）              |
| サービスの品質 | _TODO_: 契約の例（正本の ID）              | _TODO_: 契約の例（正本の ID）              |

## 3. 段と関門

| 段                           | 確かめること | 道具・置き場 | 関門の条件 | 流す頻度 |
| ---------------------------- | ------------ | ------------ | ---------- | -------- |
| 契約の整合                   | _TODO_       | _TODO_       | _TODO_     | _TODO_   |
| 自分が保証する契約のテスト   | _TODO_       | _TODO_       | _TODO_     | _TODO_   |
| 相手に前提とする契約のテスト | _TODO_       | _TODO_       | _TODO_     | _TODO_   |
| シナリオの契約のテスト       | _TODO_       | _TODO_       | _TODO_     | _TODO_   |
| smoke                        | _TODO_       | _TODO_       | _TODO_     | _TODO_   |

## 4. テストダブルと環境

- _TODO_: 自分が保証する契約のテストで、テストダブルにする自分の部品。
- _TODO_: 相手に前提とする契約の記録と、テストダブルと実物をその記録で確かめる環境・頻度。
- _TODO_: 環境ごとに実物につなぐものと代役にするもの、本番のデータに触れない手段。
- _TODO_: 試験データの見分け方と片付け方。

## 5. 人が確かめるもの

| 対象           | 自動化しない理由 | 見つかったことの行き先 |
| -------------- | ---------------- | ---------------------- |
| _CHECK_TARGET_ | _TODO_           | _TODO_                 |

## 6. メモ / 将来課題

<!-- 任意の章。未確定の前提がなければ章ごと削除する。_UNDECIDED_ / _ASSUMPTION_ を付けて書く。 -->

| 論点   | 影響する章 | 決定までの扱い |
| ------ | ---------- | -------------- |
| _TODO_ | _TODO_     | _TODO_         |
