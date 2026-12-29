---
specdojo:
  id: specdojo:pr-template
  type: template
  status: draft
  rulebook: specdojo:pr-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: project
      status: draft
      rulebook: specdojo:pr-rulebook
  translated_from:
    locale: ja
    source_hash: 29078df7ca6c6ac27c84772667d666c28daec35be5c515019559b87f81a1d5a5
    date: "2026-12-29"
---

# _DELIVERABLE_NAME_

<!-- Make the filename `pr-` followed by the last day of the reporting period (yyyy-mm-dd) and a 2-digit sequence number within the same day, joined with `-`, and match the `id` in the frontmatter to the filename. Do not remove a section that has nothing to report; write “None”. -->

_TODO_: Based on the following overview, write the project covered and the reporting cycle in 1 or 2 sentences: _DELIVERABLE_OVERVIEW_

## 1. Reporting period

<!-- Start on the day after the end date of the previous report. -->

- _START_DATE_ to _END_DATE_

## 2. Completed items

<!-- Write the basis ID as one of the following: the `specdojo.id` of the referenced document, the `PJR-XXXX` of the register, or a schedule task ID. -->

| No. | Content          | Basis ID   |
| --- | ---------------- | ---------- |
| 1   | _COMPLETED_WORK_ | _BASIS_ID_ |

## 3. Items in progress

<!-- Write the progress as an amount that can be checked, such as the number of sections or items completed, and add whether it is delayed. -->

| No. | Content                                              | Basis ID   |
| --- | ---------------------------------------------------- | ---------- |
| 1   | _ONGOING_WORK_ (_PROGRESS_EVIDENCE_). _DELAY_STATUS_ | _BASIS_ID_ |

## 4. Risks and issues

<!-- The category is one of “Risk”, “Issue”, and “Change request”. The influence is one of “High” (the due date or the scope cannot be kept), “Medium” (recovery is possible within the due date, but a response is needed), and “Low” (monitoring only). File newly found matters in the register first. -->

| Category   | Content                | Influence      | Response          | Ticket ID   |
| ---------- | ---------------------- | -------------- | ----------------- | ----------- |
| _CATEGORY_ | _RISK_OR_ISSUE_DETAIL_ | _IMPACT_LEVEL_ | _RESPONSE_POLICY_ | _TICKET_ID_ |

## 5. Next period plan

<!-- Write the owner with a role code. For a matter that needs a decision, write the ticket ID in the content. -->

| No. | Content        | Owner        | Due date   |
| --- | -------------- | ------------ | ---------- |
| 1   | _PLANNED_WORK_ | _OWNER_ROLE_ | _DUE_DATE_ |
