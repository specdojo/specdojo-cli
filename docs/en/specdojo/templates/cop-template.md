---
specdojo:
  id: specdojo:cop-template
  type: template
  status: draft
  rulebook: specdojo:cop-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: operations
      status: draft
      rulebook: specdojo:cop-rulebook
      based_on: _BASED_ON_
      supersedes: []
  translated_from:
    locale: ja
    source_hash: 6302ed7b2bbc56db9c3240b637bca280c200f29e55a3dc6f0fcb69360d71cedb
    date: "2026-12-29"
---

# _DELIVERABLE_NAME_

<!-- For items that are the same as the common content (`cop-index`), do not copy the values, and write “Follow `cop-index`”. Write only target-specific work and additions in this document. Delete a table that has nothing to add, and write “There are no additions”. -->

## 1. Overview (_TERM_)

<!-- Put the part of the document ID after `cop-` in the parentheses of the heading. -->

_TODO_: Based on the following overview, write the target and purpose of the switchover, and what is out of scope and the boundary of responsibilities, in 1 to 3 lines: _DELIVERABLE_OVERVIEW_

<!-- If there are no undecided open questions, delete the following line. -->

_UNDECIDED_: _UNDECIDED_MATTER_AND_IMPACT_

## 2. Timeline of the day

Follow `cop-index` for the reference for the times and their format.

<!-- Add a row for each piece of work, in time order and to the minute. For the decision points of `cop-index`, place rows with the same time and number so that their place in the work is clear. Use “-” in a row without a decision point. -->

| Time (relative) | Event        | Completion condition   | Decision point      |
| --------------- | ------------ | ---------------------- | ------------------- |
| _RELATIVE_TIME_ | _EVENT_NAME_ | _COMPLETION_CONDITION_ | _DECISION_POINT_ID_ |

## 3. Work procedure checklist

<!-- Add rows in the order they are performed. Write who performs each step with the roles in the member definitions. -->

| Step | Work               | Performed by     | Evidence        | Notes        |
| ---- | ------------------ | ---------------- | --------------- | ------------ |
| 1    | _WORK_DESCRIPTION_ | _PERFORMER_ROLE_ | _EVIDENCE_NAME_ | _STEP_NOTES_ |

## 4. Owners / contact chain

Follow `cop-index` for the common owners and contacts and the escalation contact. The following table shows the roles added for the work of this document.

<!-- Write contacts as channels or on-call schedules. Do not write names or contact details of individuals. -->

| Role        | Owner        | Contact         | Notes           |
| ----------- | ------------ | --------------- | --------------- |
| _ROLE_NAME_ | _OWNER_ROLE_ | _CONTACT_POINT_ | _CONTACT_NOTES_ |

- Where to report the decision results and progress: _REPORT_DESTINATION_
- Where to record: Record the decision results in `decision` items in the project register, and the issues of the day and unresolved matters in `issue` items, with the Role code of the decision maker or the person who responds.

## 5. Execution conditions (conditions to complete in advance)

Follow `cop-index` for the common conditions. The following table shows the conditions added for the work of this document.

<!-- Add a row for each condition. Also make conditions of the dependencies on the work of other teams and on later plans. In “Handling when not met”, write either postponement or alternative procedure, and its content. -->

| Condition to complete in advance | How to check   | Handling when not met | Decision maker        |
| -------------------------------- | -------------- | --------------------- | --------------------- |
| _ADVANCE_COMPLETION_CONDITION_   | _CHECK_METHOD_ | _UNMET_HANDLING_      | _DECISION_MAKER_ROLE_ |

## 6. Switchover decision points (GO/NO-GO)

<!-- For the decision points of `cop-index`, make the condition “Follow `cop-index`”, followed by the evidence checked in this document. For a decision point specific to this document, write the condition with what is compared, the threshold, and the evidence, and in “Handling on failure” write one of rollback, postponement, or alternative procedure, and its content. -->

| Decision point      | Condition                                         | Decision maker        | Handling on failure |
| ------------------- | ------------------------------------------------- | --------------------- | ------------------- |
| GO1                 | Follow `cop-index`. Check with _CHECKED_EVIDENCE_ | Follow `cop-index`    | Follow `cop-index`  |
| _DECISION_POINT_ID_ | _DECISION_CONDITION_AND_EVIDENCE_                 | _DECISION_MAKER_ROLE_ | _FAILURE_HANDLING_  |

## 7. Rollback procedure

- Conditions for invoking it (decision point and event): _ROLLBACK_INVOCATION_CONDITION_
- Recovery policy: _RECOVERY_POLICY_

<!-- Write the recovery policy, such as returning to the old system, restoring connections, or invalidating loaded data, so that the state after returning is clear. Add rows for the steps in the order they are performed. -->

| Step | Content                     | Performed by     | Evidence        | Completion condition   |
| ---- | --------------------------- | ---------------- | --------------- | ---------------------- |
| 1    | _ROLLBACK_WORK_DESCRIPTION_ | _PERFORMER_ROLE_ | _EVIDENCE_NAME_ | _COMPLETION_CONDITION_ |

_TODO_: Write the point at which the steps in this document start, and the step of `cop-index` to return to when they are finished.

## 8. Decisions on failure and escalation

Follow `cop-index` for the severity categories, the response, and the contact path. The following table shows the events added for the work of this document.

<!-- Add a row for each event. Write the decision criterion with times and counts from which the SLO deviation is clear. -->

| Severity         | Decision criterion   | Judging the prospect of recovery | Contact path   |
| ---------------- | -------------------- | -------------------------------- | -------------- |
| _SEVERITY_LEVEL_ | _SEVERITY_CRITERION_ | _RECOVERY_PROSPECT_DECISION_     | _CONTACT_PATH_ |

## 9. Announcement (user notice / downtime notice)

Follow `cop-index` for the common announcements. The following table shows the announcements added in this document.

<!-- Add a row for each audience. In “Content”, write the downtime, range of impact, and contact for inquiries. Do not write internal contacts or work procedures. -->

| Who is notified         | Means                | Timing                | Content                | Evidence            |
| ----------------------- | -------------------- | --------------------- | ---------------------- | ------------------- |
| _NOTIFICATION_AUDIENCE_ | _NOTIFICATION_MEANS_ | _NOTIFICATION_TIMING_ | _NOTIFICATION_CONTENT_ | _DELIVERY_EVIDENCE_ |

## 10. Related documents

<!-- Always keep the navigation link to `cop-index`. Of the others, keep only the lines of documents used in this document. For a document that does not exist yet, use code notation instead of a link. -->

- Overall cutover plan (`cop-index`): _COP_INDEX_LINK_
- Migration plan (`mip-index`): _MIP_INDEX_LINK_
- Migration test plan (`mtp-index`): _MTP_INDEX_LINK_
- Data migration design (`dmd-index`, `dmd-<term>`): _DMD_LINK_
- Operations transition plan (`otp-index`, `otp-<term>`): _OTP_LINK_
