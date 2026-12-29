---
specdojo:
  id: specdojo:tsd-index-template
  type: template
  status: ready
  rulebook: specdojo:tsd-index-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: architecture
      status: draft
      rulebook: specdojo:tsd-index-rulebook
      based_on: _BASED_ON_
---

# _SYSTEM_NAME_ 技術スタック一覧（TSD Index）

_TODO_: 次の概要を基に、対象システム、環境、一覧の利用目的と対象範囲を 1〜3 文で記入する: _DELIVERABLE_OVERVIEW_

## 1. 技術スタック一覧

次の表は、採用済みの技術ごとの責務・版の正本・適用範囲を示す。

<!-- 採用済みの技術ごとに行を足す。未採択の候補は載せない。「版・正本」の列は、固定する版や依存定義がある技術がなければ削除する。「適用範囲」の列は、環境で採否が異なる技術も任意の技術もなければ削除する。 -->

| 区分       | 採用技術     | 担当責務         | 版・正本                | 適用範囲           | 詳細・備考 |
| ---------- | ------------ | ---------------- | ----------------------- | ------------------ | ---------- |
| _CATEGORY_ | _TECHNOLOGY_ | _RESPONSIBILITY_ | _VERSION_AND_AUTHORITY_ | _APPLICABLE_SCOPE_ | _NOTES_    |

<!-- 採否が決まっていない領域がある場合は次の行に書く。なければ削除する。 -->

- _UNDECIDED_: _UNDECIDED_TECHNOLOGY_AREA_

## 2. 補足・詳細への導線

<!-- 詳細 TSD や設定の正本がない場合は、この章を削除する。 -->

### 2.1. 全体の共通条件

- _COMMON_CONDITION_

### 2.2. 参照先の役割と適用条件

次の表は、詳細を委ねる文書ごとに、定義する内容と参照する場面を示す。

<!-- まだ無い文書は、リンクにせずコード表記にし、作成までの正本を書く。 -->

| 参照先          | 定義する内容      | 参照する場面         |
| --------------- | ----------------- | -------------------- |
| _REFERENCE_DOC_ | _DEFINED_CONTENT_ | _REFERENCE_OCCASION_ |

_TODO_: 一覧を見直す契機と、見直す役割を記入する。
