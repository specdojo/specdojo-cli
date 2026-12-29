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
  translated_from:
    locale: ja
    source_hash: 3d8cd832500000980b88e26349d72b146935d1149797bc8e4b7927943a1572a5
    date: "2026-12-29"
---

# _DELIVERABLE_NAME_

<!-- Make the filename `mm-` followed by the meeting date (yyyy-mm-dd) and a 2-digit sequence number within the same day, joined with `-`, and match the `id` in the frontmatter to the filename. Do not omit a section that has nothing to record; write “None”. -->

_TODO_: Based on the following overview, write in 1 or 2 sentences what the meeting recorded here is for: _DELIVERABLE_OVERVIEW_

## 1. Meeting information

- Meeting name: _MEETING_NAME_
- Date and time: _MEETING_DATE_ _START_TIME_-_END_TIME_
- Participants: _PARTICIPANT_ROLES_

## 2. Agenda

- _AGENDA_ITEM_

## 3. Decisions

<!-- Write a decision in one sentence from which everyone who reads it takes the same action. Write matters without a conclusion in “Pending matters”. -->

| No. | Decision   | Decision maker        |
| --- | ---------- | --------------------- |
| 1   | _DECISION_ | _DECISION_MAKER_ROLE_ |

## 4. Action items

<!-- Always write the person in charge and the due date (yyyy-mm-dd). “Done criteria” and “Related ticket ID” are optional columns; delete a column you do not use. -->

| No. | Content          | Person in charge | Due date   | Done criteria   | Related ticket ID |
| --- | ---------------- | ---------------- | ---------- | --------------- | ----------------- |
| 1   | _ACTION_CONTENT_ | _OWNER_ROLE_     | _DUE_DATE_ | _DONE_CRITERIA_ | _TICKET_ID_       |

## 5. Pending matters

<!-- This section is optional. Delete the whole section if you do not use it. -->

| No. | Pending matter   | Reason for pending | Next check date   |
| --- | ---------------- | ------------------ | ----------------- |
| 1   | _PENDING_MATTER_ | _PENDING_REASON_   | _NEXT_CHECK_DATE_ |
