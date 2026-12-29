---
specdojo:
  id: specdojo:cdt-template
  type: template
  status: draft
  rulebook: specdojo:cdt-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: data
      status: draft
      rulebook: specdojo:cdt-rulebook
---

# _DELIVERABLE_NAME_

_TODO_: 次の概要を基に、誰が何を選ぶための分類かを 1 文で記入する: _DELIVERABLE_OVERVIEW_

## 1. 概要

- 業務目的: _BUSINESS_PURPOSE_
- 対象エンティティ: _ENTITY_LOGICAL_NAME_（_ENTITY_PHYSICAL_NAME_）
- 適用範囲: _APPLICATION_SCOPE_
- 利用者と判断: _USER_AND_DECISION_
- 責務の境界: _OUT_OF_SCOPE_DECISIONS_AND_REFERENCES_

## 2. 分類定義

<!-- 分類軸ごとに節を足す。種別は「業務分類」「コード表」「動的分類」のいずれか。正本参照（SSOT）には、schema は `schema_ref:` に続けてパスと定義位置、型は `type_ref:` に続けてパスと型識別子、動的分類は管理元、実装に値の定義がない区分は「なし（スタンドアロン定義）」を書く。 -->

### 2.1. _CLASSIFICATION_NAME_

| 定義項目         | 内容                                                     |
| ---------------- | -------------------------------------------------------- |
| 対象エンティティ | _ENTITY_LOGICAL_NAME_（_ENTITY_PHYSICAL_NAME_）          |
| 分類定義名       | _CLASSIFICATION_NAME_（_CLASSIFICATION_ATTRIBUTE_NAME_） |
| 種別             | _CLASSIFICATION_TYPE_                                    |
| 正本参照（SSOT） | _SOURCE_OF_TRUTH_                                        |
| 説明             | _BUSINESS_DECISION_AND_PURPOSE_                          |

## 3. 値の業務的意味と使い分け

<!-- 分類軸ごとに、定義方式に合う節を 1 つ選んで使い、使わない節は削除して番号を振り直す。 -->

### 3.1. _CLASSIFICATION_NAME_ の選定（正本参照あり）

<!-- 正本の値ごとに行を足し、過不足なく対応させる。名称の言い換えでなく、選ぶ条件と、混同しやすい値との境界を書く。許容値は再定義しない。 -->

| 値             | 分類名       | 業務上の意味と使い分け             |
| -------------- | ------------ | ---------------------------------- |
| _SOURCE_VALUE_ | _VALUE_NAME_ | _SELECTION_CONDITION_AND_BOUNDARY_ |

### 3.2. _CLASSIFICATION_NAME_ の選定（スタンドアロン定義）

<!-- 値ごとに行を足す。表示名が分類名と同じ場合は、その旨を表の後に書く。 -->

| 値           | 分類名       | 表示名         | 説明・成立条件                     |
| ------------ | ------------ | -------------- | ---------------------------------- |
| _VALUE_CODE_ | _VALUE_NAME_ | _DISPLAY_NAME_ | _SELECTION_CONDITION_AND_BOUNDARY_ |

_TODO_: 条件が重なる場合の優先順位と例外、どの値にも当てはまらない場合の扱いを記入する。

### 3.3. _CLASSIFICATION_NAME_ の管理（動的分類）

<!-- 現在の値は並べない。属性と参照の構造は、業務データ辞書に書く。 -->

| 管理項目         | 規約                      |
| ---------------- | ------------------------- |
| 管理元           | _MANAGEMENT_SOURCE_       |
| 作成・変更権限   | _CREATE_CHANGE_AUTHORITY_ |
| 命名規約         | _NAMING_CONVENTION_       |
| 削除・アーカイブ | _DELETE_ARCHIVE_HANDLING_ |

### 3.4. 判断境界の具体例

<!-- 迷いやすい場面ごとに行を足す。動的分類だけの場合は、節ごと削除する。 -->

| 場面                 | 選定結果・次の判断                 | 境界の根拠       |
| -------------------- | ---------------------------------- | ---------------- |
| _BOUNDARY_SITUATION_ | _SELECTED_VALUE_AND_NEXT_DECISION_ | _BOUNDARY_BASIS_ |

## 4. 関連仕様との関係

<!-- この章は任意。概要などで明らかな場合は、章ごと削除する。 -->

次の表は、関連仕様ごとに、本書の分類のどこと対応し、変更するときに何を確認するかを示す。

| 関連仕様            | 分類との関係・変更時に確認すること |
| ------------------- | ---------------------------------- |
| _RELATED_SPEC_LINK_ | _RELATION_AND_CHANGE_CHECKS_       |
