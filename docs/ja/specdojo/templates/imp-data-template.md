---
specdojo:
  id: specdojo:imp-data-template
  type: template
  status: ready
  rulebook: specdojo:imp-data-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: project
      status: draft
      rulebook: specdojo:imp-data-rulebook
      based_on: _BASED_ON_
---

# _DELIVERABLE_NAME_

## 1. 目的と適用範囲

<!-- 変更要求の ID は `PJR-XXXX` で書く。個票がない場合は、根拠にした文書の ID を書く。根拠は `based_on` にも書く。 -->

_TODO_: 次の概要を基に、何を判断する文書かを、対象の変更要求とともに記入する: _DELIVERABLE_OVERVIEW_

- 対象のデータ領域: _TARGET_DATA_AREAS_
- 対象外のデータ領域: _OUT_OF_SCOPE_DATA_AREAS_AND_REASONS_
- 対象期間: _TARGET_PERIOD_

<!-- 「対象期間」は、着手日から移行後の確認完了日まで。 -->

## 2. 変更要求の概要

- 背景: _CHANGE_BACKGROUND_
- 要求の要点: _CHANGE_REQUEST_POINTS_
- 狙い: _CHANGE_AIM_

次の表は、成功条件とその判定の方法を示す。

<!-- 成功条件は、指標と閾値、または達成状態で書く。 -->

| 成功条件            | 確認対象         | 判定方法            |
| ------------------- | ---------------- | ------------------- |
| _SUCCESS_CONDITION_ | _CHECKED_OBJECT_ | _ASSESSMENT_METHOD_ |

## 3. 影響分析サマリ

影響度は、次の境界値を当てはめてから判定する。

- 許容停止時間: _ALLOWED_DOWNTIME_
- _BOUNDARY_ITEM_: _BOUNDARY_VALUE_

次の表は、評価観点ごとに高・中・低を分ける条件を示す。

<!-- 4 観点は固定とする。条件は、rulebook の `影響分析サマリ` の尺度を案件に当てはめて書く。 -->

| 評価観点   | 高               | 中                 | 低              |
| ---------- | ---------------- | ------------------ | --------------- |
| 整合性     | _HIGH_CONDITION_ | _MEDIUM_CONDITION_ | _LOW_CONDITION_ |
| 可用性     | _HIGH_CONDITION_ | _MEDIUM_CONDITION_ | _LOW_CONDITION_ |
| 移行難易度 | _HIGH_CONDITION_ | _MEDIUM_CONDITION_ | _LOW_CONDITION_ |
| 利用者影響 | _HIGH_CONDITION_ | _MEDIUM_CONDITION_ | _LOW_CONDITION_ |

集約規則: 観点ごとの判定のうち最も高いものを、その行の影響度とする。件数は「影響詳細一覧」の行を同じ規則で集計する。

次の表は、影響度ごとの件数と優先対応を示す。

<!-- 「優先対応」は `要` / `否` のどちらかを書く。 -->

| 影響度 | 件数    | 主な影響対象データ | 優先対応            |
| ------ | ------- | ------------------ | ------------------- |
| 高     | _COUNT_ | _MAIN_TARGETS_     | _PRIORITY_RESPONSE_ |
| 中     | _COUNT_ | _MAIN_TARGETS_     | _PRIORITY_RESPONSE_ |
| 低     | _COUNT_ | _MAIN_TARGETS_     | _PRIORITY_RESPONSE_ |

## 4. 影響詳細一覧

次の表は、データ対象ごとの変更要否・影響度・対応方針と判断根拠を示す。

<!-- データ対象（エンティティ・項目・格納先）ごとに行を足す。「変更要否」は `要` / `否`、「影響度」は `高` / `中` / `低`、「対応方針」は `実施` / `代替` / `見送り`。「判断根拠」には、構造・整合性、データ検証・移行テスト、実装変更への影響を書き、影響がない観点も理由を残す。「備考」には制約・前提と波及先の成果物 ID を書く。 -->

| 影響対象データ | 変更要否      | 影響度         | 対応方針          | 判断根拠         | 備考    |
| -------------- | ------------- | -------------- | ----------------- | ---------------- | ------- |
| _TARGET_DATA_  | _CHANGE_NEED_ | _IMPACT_LEVEL_ | _RESPONSE_POLICY_ | _DECISION_BASIS_ | _NOTES_ |

## 5. 対応方針

次の表は、影響度の高い順に、対応項目と着手の前提条件・完了条件を示す。

<!-- 担当は Role code で書く。完了条件は、移行前後の照合の一致など、達成を判定できる状態で書く。 -->

| 影響度         | 対応項目        | 期限       | 担当         | 前提条件   | 完了条件        |
| -------------- | --------------- | ---------- | ------------ | ---------- | --------------- |
| _IMPACT_LEVEL_ | _RESPONSE_ITEM_ | _DUE_DATE_ | _OWNER_ROLE_ | _PREMISES_ | _DONE_CRITERIA_ |

<!-- 見送り・代替ごとに行を足す。該当がなければ、次の行を削除する。 -->

- _TARGET_DATA_ の見送り・代替: _REEVALUATION_CONDITION_（再評価の期限: _REEVALUATION_DUE_DATE_）

次の表は、受入確認の手順と合格条件を示す。

<!-- 業務影響の各対象が「影響詳細一覧」に欠落なく対応することと、「変更要求の概要」の成功条件を確かめる行を置く。 -->

| 確かめること | 確認手順          | 合格条件         |
| ------------ | ----------------- | ---------------- |
| _CHECK_ITEM_ | _CHECK_PROCEDURE_ | _PASS_CRITERION_ |

## 6. 未解決事項

次の表は、判断・対応に要る情報が欠けている論点と、決定までの扱いを示す。

<!-- 担当は Role code で書く。登録簿へ転記する条件は rulebook に従う。該当がなければ、表を削除して「なし」と書く。 -->

| 論点            | 不足情報              | 判断・対応への影響 | 当面の扱い         | 決定期限            | 担当         | 転記先の登録項目 |
| --------------- | --------------------- | ------------------ | ------------------ | ------------------- | ------------ | ---------------- |
| _OPEN_QUESTION_ | _MISSING_INFORMATION_ | _DECISION_IMPACT_  | _INTERIM_HANDLING_ | _DECISION_DEADLINE_ | _OWNER_ROLE_ | _REGISTER_ITEM_  |
