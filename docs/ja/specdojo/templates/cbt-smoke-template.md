---
specdojo:
  id: specdojo:cbt-smoke-template
  type: template
  status: ready
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: test
      status: draft
      rulebook: specdojo:cbt-smoke-rulebook
      based_on: _BASED_ON_
---

# _DELIVERABLE_NAME_

_DELIVERABLE_OVERVIEW_

## 1. 概要

_TODO_: 配置先の環境、従うテスト方針、導通テストのテストコードの置き場、流す契機と所要時間の上限を 1〜3 文で書く。

## 2. 道筋

次の表は、道筋ごとに通る部品と相手、合否を決める観測、根拠の契約、テストの置き場を示す。

| 道筋            | 通る部品と相手 | 観測点 | 根拠の契約 | テストの置き場                               |
| --------------- | -------------- | ------ | ---------- | -------------------------------------------- |
| _ROUTE_SUMMARY_ | _TODO_         | _TODO_ | _TODO_     | _TODO_: ファイルと最上位の `describe` の名前 |

## 3. 関門の条件

- 合否: _TODO_
- 失敗したとき: _TODO_
- 証跡: _TODO_

## 4. 環境とテストのデータ

- 版: _TODO_
- 接続先: _TODO_
- 準備: _TODO_
- 隔離と後始末: _TODO_

## 5. メモ / 将来課題

<!-- 任意の章。未確定の事項がなければ章ごと削除する。_UNDECIDED_ / _ASSUMPTION_ を付けて書く。 -->

次の表は、未確定の事項と、影響する章・道筋・決まるまでの扱いを示す。

| 論点            | 影響する章・道筋 | 決定までの扱い |
| --------------- | ---------------- | -------------- |
| _TODO_: _ISSUE_ | _TODO_           | _TODO_         |
