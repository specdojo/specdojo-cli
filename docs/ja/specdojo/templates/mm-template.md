---
specdojo:
  id: specdojo:mm-template
  type: template
  status: draft
  rulebook: specdojo:mm-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: project
      status: draft
      rulebook: specdojo:mm-rulebook
---

# _DELIVERABLE_NAME_

<!-- ファイル名は `mm-` に開催日（yyyy-mm-dd）と同日内の 2 桁の連番を `-` でつないで続け、Frontmatter の `id` もファイル名に合わせる。該当がない章は省かず「なし」と書く。 -->

_TODO_: 次の概要を基に、どの目的の会議の記録かを 1〜2 文で記入する: _DELIVERABLE_OVERVIEW_

## 1. 会議情報

- 会議名: _MEETING_NAME_
- 日時: _MEETING_DATE_ _START_TIME_-_END_TIME_
- 参加者: _PARTICIPANT_ROLES_

## 2. 議題

- _AGENDA_ITEM_

## 3. 決定事項

<!-- 読んだ人が同じ行動を取れる一文で書く。結論が出ていないものは「保留事項」に書く。 -->

| No. | 決定事項   | 決定者                |
| --- | ---------- | --------------------- |
| 1   | _DECISION_ | _DECISION_MAKER_ROLE_ |

## 4. アクションアイテム

<!-- 担当者と期限（yyyy-mm-dd）を必ず書く。「完了条件」と「関連する個票 ID」は任意の列で、使わない場合は列ごと削除する。 -->

| No. | 内容             | 担当者       | 期限       | 完了条件        | 関連する個票 ID |
| --- | ---------------- | ------------ | ---------- | --------------- | --------------- |
| 1   | _ACTION_CONTENT_ | _OWNER_ROLE_ | _DUE_DATE_ | _DONE_CRITERIA_ | _TICKET_ID_     |

## 5. 保留事項

<!-- この章は任意。使わない場合は章ごと削除する。 -->

| No. | 保留事項         | 保留の理由       | 次回確認日        |
| --- | ---------------- | ---------------- | ----------------- |
| 1   | _PENDING_MATTER_ | _PENDING_REASON_ | _NEXT_CHECK_DATE_ |
