---
specdojo:
  id: specdojo:imp-business-template
  type: template
  status: draft
  rulebook: specdojo:imp-business-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: project
      status: draft
      rulebook: specdojo:imp-business-rulebook
      based_on: _BASED_ON_
---

# _DELIVERABLE_NAME_

## 1. 目的と適用範囲

<!-- 対象の変更要求の ID（`PJR-XXXX`。個票がない場合は根拠にした文書の ID）、対象業務領域、対象期間を 2〜4 行で書く。個票は `based_on` にも書く。 -->

_TODO_: 次の概要を基に、何を判断する文書かを、対象の変更要求・業務領域・期間とともに記入する: _DELIVERABLE_OVERVIEW_

## 2. 変更要求の概要

- 背景: _CHANGE_BACKGROUND_
- 要求内容: _CHANGE_REQUEST_CONTENT_
- 狙い: _CHANGE_AIM_

次の表は、成功条件とその判定の方法を示す。

<!-- 成功条件は、指標と閾値、または達成状態で書く。 -->

| 成功条件            | 現状値          | 計測方法             |
| ------------------- | --------------- | -------------------- |
| _SUCCESS_CONDITION_ | _CURRENT_VALUE_ | _MEASUREMENT_METHOD_ |

## 3. 影響分析サマリ

次の表は、評価観点ごとに高・中・低を分ける条件を示す。

<!-- 採用する評価観点ごとに行を足す。 -->

| 評価観点               | 高               | 中                 | 低              |
| ---------------------- | ---------------- | ------------------ | --------------- |
| _EVALUATION_VIEWPOINT_ | _HIGH_CONDITION_ | _MEDIUM_CONDITION_ | _LOW_CONDITION_ |

集約規則: _AGGREGATION_RULE_

次の表は、影響度ごとの件数と優先対応を示す。件数は「影響詳細一覧」の行を数える。

<!-- 「優先対応」は `要` / `否` のどちらかを書く。 -->

| 影響度 | 件数    | 主な影響対象業務 | 優先対応            |
| ------ | ------- | ---------------- | ------------------- |
| 高     | _COUNT_ | _MAIN_TARGETS_   | _PRIORITY_RESPONSE_ |
| 中     | _COUNT_ | _MAIN_TARGETS_   | _PRIORITY_RESPONSE_ |
| 低     | _COUNT_ | _MAIN_TARGETS_   | _PRIORITY_RESPONSE_ |

_TODO_: 着手の順番を記入する。同じ影響度で順位を分ける場合は理由も書く。

## 4. 影響詳細一覧

次の表は、業務ごとの変更要否・影響度・対応方針と判断根拠を示す。

<!-- 業務ごとに行を足す。「変更要否」は `要` / `否`、「影響度」は `高` / `中` / `低`、「対応方針」は `実施` / `代替` / `見送り`。「判断根拠」には、変更要否の理由と、観点ごとの事実に尺度・集約規則を当てはめた結果を書く。「備考」には制約・前提・関連文書と波及の概要を書く。 -->

| 影響対象業務      | 変更要否      | 影響度         | 対応方針          | 判断根拠         | 備考    |
| ----------------- | ------------- | -------------- | ----------------- | ---------------- | ------- |
| _TARGET_BUSINESS_ | _CHANGE_NEED_ | _IMPACT_LEVEL_ | _RESPONSE_POLICY_ | _DECISION_BASIS_ | _NOTES_ |

## 5. 対応方針

次の表は、影響度の高い順に、対応項目と着手の前提条件・完了条件を示す。

<!-- 担当は Role code で書く。完了条件は、成果物や確認結果で完了を判定できる状態で書く。 -->

| 影響度         | 対応項目        | 期限       | 担当         | 前提条件   | 完了条件        |
| -------------- | --------------- | ---------- | ------------ | ---------- | --------------- |
| _IMPACT_LEVEL_ | _RESPONSE_ITEM_ | _DUE_DATE_ | _OWNER_ROLE_ | _PREMISES_ | _DONE_CRITERIA_ |

<!-- 見送り・代替ごとに行を足す。該当がなければ、次の行を削除する。 -->

- _TARGET_BUSINESS_ の見送り・代替: _REEVALUATION_CONDITION_（再評価の期限: _REEVALUATION_DUE_DATE_）

## 6. 未解決事項

次の表は、判断・対応に要る情報が欠けている論点と、決定までの扱いを示す。

<!-- 担当は Role code で書く。登録簿へ転記する条件は rulebook に従う。該当がなければ、表を削除して「なし」と書く。 -->

| 論点            | 不足情報              | 判断・対応への影響 | 当面の扱い         | 決定期限            | 担当         | 転記先の登録項目 |
| --------------- | --------------------- | ------------------ | ------------------ | ------------------- | ------------ | ---------------- |
| _OPEN_QUESTION_ | _MISSING_INFORMATION_ | _DECISION_IMPACT_  | _INTERIM_HANDLING_ | _DECISION_DEADLINE_ | _OWNER_ROLE_ | _REGISTER_ITEM_  |
