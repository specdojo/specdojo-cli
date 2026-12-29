---
specdojo:
  id: specdojo:pr-template
  type: template
  status: ready
  rulebook: specdojo:pr-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: project
      status: draft
      rulebook: specdojo:pr-rulebook
---

# _DELIVERABLE_NAME_

<!-- ファイル名は `pr-` に報告期間の終了日（yyyy-mm-dd）と同日内の 2 桁の連番を `-` でつないで続け、Frontmatter の `id` もファイル名に合わせる。該当がない章は削らず「なし」と書く。 -->

_TODO_: 次の概要を基に、対象のプロジェクトと報告の周期を 1〜2 文で記入する: _DELIVERABLE_OVERVIEW_

## 1. 報告期間

<!-- 前回報告の終了日の翌日から始める。 -->

- _START_DATE_ から _END_DATE_

## 2. 完了事項

<!-- 根拠 ID は、参照先の `specdojo.id`、登録簿の `PJR-XXXX`、schedule のタスク ID のいずれかを書く。 -->

| No. | 内容             | 根拠 ID    |
| --- | ---------------- | ---------- |
| 1   | _COMPLETED_WORK_ | _BASIS_ID_ |

## 3. 進行中事項

<!-- 進み具合は、完了した節・件数など確かめられる量で書き、遅れの有無を添える。 -->

| No. | 内容                                                  | 根拠 ID    |
| --- | ----------------------------------------------------- | ---------- |
| 1   | _ONGOING_WORK_（_PROGRESS_EVIDENCE_）。_DELAY_STATUS_ | _BASIS_ID_ |

## 4. リスク・課題

<!-- 区分は「リスク」「課題」「変更要求」、影響度は「高」（期日か範囲を守れない）・「中」（期日内に回復できるが対応が要る）・「低」（監視のみ）のいずれか。新たに見つけた事項は、先に登録簿へ起票する。 -->

| 区分       | 内容                   | 影響度         | 対応方針          | 個票 ID     |
| ---------- | ---------------------- | -------------- | ----------------- | ----------- |
| _CATEGORY_ | _RISK_OR_ISSUE_DETAIL_ | _IMPACT_LEVEL_ | _RESPONSE_POLICY_ | _TICKET_ID_ |

## 5. 次期予定

<!-- 担当は Role code で書く。判断を求める事項は、個票 ID を内容に書く。 -->

| No. | 内容           | 担当         | 期日       |
| --- | -------------- | ------------ | ---------- |
| 1   | _PLANNED_WORK_ | _OWNER_ROLE_ | _DUE_DATE_ |
