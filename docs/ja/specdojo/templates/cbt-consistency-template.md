---
specdojo:
  id: specdojo:cbt-consistency-template
  type: template
  status: draft
  rulebook: specdojo:cbt-consistency-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: test
      status: draft
      rulebook: specdojo:cbt-consistency-rulebook
      based_on: _BASED_ON_
---

# _DELIVERABLE_NAME_

_DELIVERABLE_OVERVIEW_

## 1. 概要

_TODO_: 対象の契約一覧（文書 ID）、従うテスト方針（文書 ID）、検査を流す場所、確認の記録の置き場を 1〜3 文で書く。

## 2. 確かめ方の一覧

<!-- 1 行に 1 つの突き合わせ。種類は 両立性・詳細化・後方互換・妥当性 のどれか 1 つ。手段は 型検査・schema 検証・schema の差分検査・文書間の照合・トレース・人の確認の記録 のどれか。検査の結果や見つかった食い違いは書かず、CI のレポートと正本に任せる。 -->

次の表は、突き合わせごとに、何の食い違いをどの手段で確かめ、どの結果で合否を決めるかを示す。

| 突き合わせる契約                        | 種類   | 手段   | 合否の決め方 | 流す契機 | 結果の置き場 |
| --------------------------------------- | ------ | ------ | ------------ | -------- | ------------ |
| _CONTRACT_PAIR_: 2 つの正本の ID と項目 | _TODO_ | _TODO_ | _TODO_       | _TODO_   | _TODO_       |

## 3. 人の確認の記録

次の表は、人が確かめる突き合わせごとに、確かめる役割・記録に残すもの・不適合と保留の扱いを示す。

| 突き合わせ         | 確かめる役割 | 記録に残すもの | 不適合と保留の扱い |
| ------------------ | ------------ | -------------- | ------------------ |
| _REVIEWED_PAIRING_ | _TODO_       | _TODO_         | _TODO_             |

## 4. メモ / 将来課題

<!-- 任意の章。未確定の突き合わせがなければ章ごと削除する。_UNDECIDED_ / _ASSUMPTION_ を付けて書く。 -->

次の表は、未確定の突き合わせと、影響する行・決定までの扱いを示す。

| 論点   | 影響する行 | 決定までの扱い |
| ------ | ---------- | -------------- |
| _TODO_ | _TODO_     | _TODO_         |
