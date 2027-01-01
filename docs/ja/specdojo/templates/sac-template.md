---
specdojo:
  id: specdojo:sac-template
  type: template
  status: ready
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:sac-rulebook
      based_on: _BASED_ON_
---

# _DELIVERABLE_NAME_

_DELIVERABLE_OVERVIEW_

## 1. 概要

_TODO_: 何を合格とするか（出口条件）を 1〜3 文で書く。

- 対象: _TODO_
- 対象外: _TODO_（別の SAC・BAC で扱う場合は参照先を添える）
- 根拠: _TODO_（`based_on` の NFR・BAC と整合させる）

<!-- 受入条件が 2 件以上ある場合に使用する。1 件なら削除する。閾値は根拠を正本とし、ここへ再定義しない。 -->

| 受入条件 ID | 合格とする内容 | 根拠の要件 ID | 判定に使う基準 |
| ----------- | -------------- | ------------- | -------------- |
| _SAC_ID_    | _TODO_         | _TODO_        | _TODO_         |

## 2. 受入条件

### 2.1. _SAC_ID_ _CONDITION_NAME_

#### 2.1.1. 前提

- _TODO_: 前提状態、試験環境、負荷条件、データ量

#### 2.1.2. 操作

_TODO_: 入力・操作・イベントの要約

#### 2.1.3. 期待結果

<!-- 条件・入力だけ変えて同じ操作を反復する場合は、この章を「ケース一覧」の表に置き換える。不要なら表を削除する。 -->

- _TODO_: 観測点、計測値、閾値（数値と単位）

| ケース ID | 前提（条件・負荷・データ量） | 期待結果（観測点・基準） |
| --------- | ---------------------------- | ------------------------ |
| _CASE_ID_ | _TODO_                       | _TODO_                   |

#### 2.1.4. 判定方法

_TODO_: 観測先と合否の境界（例: 試験レポートの P95 が基準以内なら合格）

## 3. メモ / 将来課題

<!-- 未決がない場合は表を「なし」に置き換える。意思決定待ちは論点の `_TODO_` を `_UNDECIDED_` に、仮置きは `_ASSUMPTION_` に変え、決める人と決める時機を「当面の扱い」に書く。 -->

| 論点            | 影響する受入条件 | 当面の扱い |
| --------------- | ---------------- | ---------- |
| _TODO_: _ISSUE_ | _TODO_           | _TODO_     |
