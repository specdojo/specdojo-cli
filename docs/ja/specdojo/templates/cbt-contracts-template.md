---
specdojo:
  id: specdojo:cbt-contracts-template
  type: template
  status: draft
  rulebook: specdojo:cbt-contracts-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: test
      status: draft
      rulebook: specdojo:cbt-contracts-rulebook
      based_on: _BASED_ON_
---

# _DELIVERABLE_NAME_

_DELIVERABLE_OVERVIEW_

## 1. 概要

_TODO_: 一覧の範囲（保証する部品と前提とする相手）、従うテスト方針（文書 ID）、テストコードを置くディレクトリを 1〜3 文で書く。

## 2. 契約一覧

<!-- 1 行に 1 つの契約。行は保証か前提か → 階層の順に並べる。具体値・ケースはテストコードに、約束の中身は正本に任せる。 -->

次の表は、契約ごとに、正本の箇所と確かめることの要約、それを確かめる段とテストの置き場を示す。

| 契約            | 保証か前提か | 階層   | 正本                             | 確かめること | 段     | テストの置き場 |
| --------------- | ------------ | ------ | -------------------------------- | ------------ | ------ | -------------- |
| _CONTRACT_NAME_ | _TODO_       | _TODO_ | _TODO_: 正本の ID と見出し・要件 | _TODO_       | _TODO_ | _TODO_         |

## 3. 該当なしの組

<!-- 4 階層と保証・前提の組のうち行がない組を、正本や構成から確かめられる理由とともに書く。全組に行があれば「なし」と書く。 -->

- _TODO_: _LEVEL_・_GUARANTEE_OR_ASSUMPTION_（相手）: 理由

## 4. メモ / 将来課題

<!-- 任意の章。正本が未確定の契約がなければ章ごと削除する。_UNDECIDED_ / _ASSUMPTION_ を付けて書く。 -->

次の表は、正本が決まっていない契約ごとに、影響する行と決定までの扱いを示す。

| 論点   | 影響する行 | 決定までの扱い |
| ------ | ---------- | -------------- |
| _TODO_ | _TODO_     | _TODO_         |
