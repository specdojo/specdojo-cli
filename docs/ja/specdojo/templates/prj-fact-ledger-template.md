---
specdojo:
  id: specdojo:prj-fact-ledger-template
  type: template
  status: draft
  rulebook: specdojo:prj-fact-ledger-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: project
      status: draft
      rulebook: specdojo:prj-fact-ledger-rulebook
---

# 事実の台帳: _SUBJECT_NAME_

_TODO_: 題材と、この台帳を入力にして作る文書の一式を 1〜2 文で書く。

## 1. 題材の範囲

| ID        | 区分         | 事実   | 出どころ    |
| --------- | ------------ | ------ | ----------- |
| _FACT_ID_ | 始まり       | _TODO_ | _SOURCE_ID_ |
| _FACT_ID_ | 終わり       | _TODO_ | _SOURCE_ID_ |
| _FACT_ID_ | 含めるもの   | _TODO_ | _SOURCE_ID_ |
| _FACT_ID_ | 含めないもの | _TODO_ | _SOURCE_ID_ |

## 2. 事業の事実

| ID        | 観点       | 事実   | 出どころ    |
| --------- | ---------- | ------ | ----------- |
| _FACT_ID_ | 事業の形   | _TODO_ | _SOURCE_ID_ |
| _FACT_ID_ | 規模       | _TODO_ | _SOURCE_ID_ |
| _FACT_ID_ | お金の流れ | _TODO_ | _SOURCE_ID_ |
| _FACT_ID_ | きっかけ   | _TODO_ | _SOURCE_ID_ |
| _FACT_ID_ | 期限       | _TODO_ | _SOURCE_ID_ |

## 3. 隣のシステムと相手

| ID        | 隣のシステム・相手 | 持つ事実・渡せるもの | 持たない事実・できないこと | 出どころ    |
| --------- | ------------------ | -------------------- | -------------------------- | ----------- |
| _FACT_ID_ | _TODO_             | _TODO_               | _TODO_                     | _SOURCE_ID_ |

## 4. 対象の種類と状態

| ID        | 対象   | 種類の全部 | 状態の全部 | 扱いの違い | 全部だと確かめた方法 | 出どころ    |
| --------- | ------ | ---------- | ---------- | ---------- | -------------------- | ----------- |
| _FACT_ID_ | _TODO_ | _TODO_     | _TODO_     | _TODO_     | _TODO_               | _SOURCE_ID_ |

## 5. 仕事の区別

区別は「一度きり」か「くり返し」とする。

| ID        | 仕事   | 区別   | 起点・周期 | 担当   | 0 件・休み・周期の境目 | 出どころ    |
| --------- | ------ | ------ | ---------- | ------ | ---------------------- | ----------- |
| _FACT_ID_ | _TODO_ | _TODO_ | _TODO_     | _TODO_ | _TODO_                 | _SOURCE_ID_ |

## 6. 条件と例外

| ID        | 何の条件か | 成り立つ条件（すべて） | 当たらない場合と扱い | 数値・期限 | 出どころ    |
| --------- | ---------- | ---------------------- | -------------------- | ---------- | ----------- |
| _FACT_ID_ | _TODO_     | _TODO_                 | _TODO_               | _TODO_     | _SOURCE_ID_ |

## 7. 足りない事実

扱いは「記録だけ」「仮置き」「`question`（仮置き）」「`question`（待つ）」のどれかとする。

| ID           | 足りない事実 | 左右する文書と中身 | 扱いと仮の値 | 文書での印 | 答えを持つ人・期限 | 追跡先 |
| ------------ | ------------ | ------------------ | ------------ | ---------- | ------------------ | ------ |
| _MISSING_ID_ | _TODO_       | _TODO_             | _TODO_       | _TODO_     | _TODO_             | _TODO_ |

## 8. 出どころ

種別は「人の答え」「文書」「実装」「実物」「外部資料」のどれかとする。

| ID          | 種別   | どこにあるか | 確かめた日・版 |
| ----------- | ------ | ------------ | -------------- |
| _SOURCE_ID_ | _TODO_ | _TODO_       | _TODO_         |
