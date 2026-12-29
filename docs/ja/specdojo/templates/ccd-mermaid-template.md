---
specdojo:
  id: specdojo:ccd-mermaid-template
  type: template
  status: draft
  rulebook: specdojo:ccd-mermaid-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: data
      status: draft
      rulebook: specdojo:ccd-mermaid-rulebook
---

# _DELIVERABLE_NAME_

<!-- 業務データ辞書を読んで直接の根拠にした場合だけ、Frontmatter に `based_on` を足す。 -->

## 1. 目的と適用範囲

_TODO_: 次の概要を基に、誰が何の判断に使う図かを記入する: _DELIVERABLE_OVERVIEW_

- 対象: _TARGET_DOMAIN_AND_POINT_IN_TIME_
- 対象外: _OUT_OF_SCOPE_

## 2. 概念クラス図

<!-- 属性は主キーだけを書く。全ての線に役割名を付け、親子と参照の両端には多重度を付ける。キーを継承する下位概念は空の属性ブロックにする。使わない線は削除する。 -->

```mermaid
classDiagram

class _PARENT_CONCEPT_NAME_ {
  _PARENT_KEY_NAME_: PK
}

class _CHILD_CONCEPT_NAME_ {
  _PARENT_KEY_NAME_: PK
  _CHILD_KEY_NAME_: PK
}

class _REFERENCED_CONCEPT_NAME_ {
  _REFERENCED_KEY_NAME_: PK
}

_PARENT_CONCEPT_NAME_ "1" *-- "0..*" _CHILD_CONCEPT_NAME_ : _COMPOSITION_ROLE_NAME_
_CHILD_CONCEPT_NAME_ "0..*" --> "1" _REFERENCED_CONCEPT_NAME_ : _REFERENCE_ROLE_NAME_
```

_TODO_: 継承したキーや抽象概念など、図だけでは誤解する点を補足する。

## 3. 関連定義と多重度の根拠

### 3.1. 関連ごとの成立条件

<!-- 図の全関連を一行ずつ書く。多重度は起点側・先側の順に書き、継承は「—」とする。 -->

| 関連（起点 - 先）                        | 関係種別            | 多重度                                              | 役割名      | 業務上の理由・根拠 |
| ---------------------------------------- | ------------------- | --------------------------------------------------- | ----------- | ------------------ |
| _SOURCE_CONCEPT_ - _DESTINATION_CONCEPT_ | _RELATIONSHIP_TYPE_ | _SOURCE_MULTIPLICITY_ 対 _DESTINATION_MULTIPLICITY_ | _ROLE_NAME_ | _BUSINESS_REASON_  |

### 3.2. 図だけでは表せない整合性条件

- _TODO_: 一意性の範囲、参照先の存在、循環の可否など、線だけでは示せない条件を記入する。

## 4. 参照業務データ辞書

<!-- 図の全クラスを照合する。キーを継承する下位概念はまとめてよい。作成していない辞書は、予定 ID をコード表記にして「未作成」と書く。 -->

| エンティティ  | 主キーの対応                                      | 参照先業務データ辞書 |
| ------------- | ------------------------------------------------- | -------------------- |
| _ENTITY_NAME_ | _KEY_NAME_ → _DICTIONARY_FIELD_。_IDENTITY_SCOPE_ | _DICTIONARY_LINK_    |

## 5. 未解決事項

<!-- 未作成の辞書・根拠不足・文書間の矛盾がある場合は行を足す。無い場合は表を削除して「なし」と書く。 -->

| 論点            | 影響・現在の扱い              | 解消の条件と直す箇所           |
| --------------- | ----------------------------- | ------------------------------ |
| _OPEN_QUESTION_ | _IMPACT_AND_CURRENT_HANDLING_ | _RESOLUTION_AND_PLACES_TO_FIX_ |
