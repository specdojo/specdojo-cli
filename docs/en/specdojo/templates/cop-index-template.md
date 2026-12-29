---
specdojo:
  id: specdojo:cop-index-template
  type: template
  status: draft
  rulebook: specdojo:cop-index-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: operations
      status: draft
      rulebook: specdojo:cop-index-rulebook
      based_on: _BASED_ON_
      supersedes: []
  translated_from:
    locale: ja
    source_hash: 4e4885c68852f653743692e7d6ba0b697c0072f23fef054612f598cbe13881bf
    date: "2026-12-29"
---

# Cutover Plan (Overall): _SYSTEM_NAME_

<!-- When there are separate volumes (documents starting with `cop-`), write only the events and decision points that span the targets and the common conditions, and make target-specific work a reference to the separate volume. When there are no separate volumes, write everything in this document. -->

## 1. Overview (index)

_TODO_: Write the target and purpose of the switchover, and the systems, business operations, and work that are out of scope, in 1 to 3 lines.

The times in this document and the separate volumes are written relative to the following reference.

- Point in time that T refers to: _TIME_REFERENCE_POINT_
- Format of the times: _RELATIVE_TIME_FORMAT_

## 2. Timeline of the day

<!-- Add a row for each event, in time order and to the minute. Use “-” in a row without a decision point. Match the times and conditions of the decision points with the table in “Switchover decision points (GO/NO-GO)”. -->

| Time (relative) | Event        | Completion condition   | Decision point      |
| --------------- | ------------ | ---------------------- | ------------------- |
| _RELATIVE_TIME_ | _EVENT_NAME_ | _COMPLETION_CONDITION_ | _DECISION_POINT_ID_ |

## 3. Work procedure checklist

<!-- Add rows in the order they are performed. Also make steps of the decisions, the copying to the register, and the end report. -->

| Step | Work               | Performed by     | Evidence        | Notes        |
| ---- | ------------------ | ---------------- | --------------- | ------------ |
| 1    | _WORK_DESCRIPTION_ | _PERFORMER_ROLE_ | _EVIDENCE_NAME_ | _STEP_NOTES_ |

## 4. Owners / contact chain

<!-- Add a row for each role. Write owners as Role names and contacts as contact points (a business phone or a chat channel), and write the contact for when they are not reachable in “Notes”. Do not write names or contact details of individuals; write only the name of the place where they are kept. -->

| Role                                  | Owner        | Contact         | Notes           |
| ------------------------------------- | ------------ | --------------- | --------------- |
| Person responsible for the switchover | _OWNER_ROLE_ | _CONTACT_POINT_ | _CONTACT_NOTES_ |
| Performing the switchover             | _OWNER_ROLE_ | _CONTACT_POINT_ | _CONTACT_NOTES_ |
| Escalation contact                    | _OWNER_ROLE_ | _CONTACT_POINT_ | _CONTACT_NOTES_ |
| Contact for inquiries                 | _OWNER_ROLE_ | _CONTACT_POINT_ | _CONTACT_NOTES_ |

## 5. Execution conditions (conditions to complete in advance)

<!-- Add a row for each condition. In “Handling when not met”, write either postponement or alternative procedure, and its content. -->

| Condition to complete in advance | When to check  | Handling when not met | Decision maker        |
| -------------------------------- | -------------- | --------------------- | --------------------- |
| _ADVANCE_COMPLETION_CONDITION_   | _CHECK_TIMING_ | _UNMET_HANDLING_      | _DECISION_MAKER_ROLE_ |

## 6. Switchover decision points (GO/NO-GO)

<!-- Add a row for each decision point. Write conditions with the time of the decision, what is compared, and the threshold. In “Handling on failure”, write one of rollback, postponement, or alternative procedure, and its content. -->

| Decision point | Condition            | Decision maker        | Handling on failure |
| -------------- | -------------------- | --------------------- | ------------------- |
| GO1            | _DECISION_CONDITION_ | _DECISION_MAKER_ROLE_ | _FAILURE_HANDLING_  |

The decision maker copies the decision results and the invocation of the rollback to `decision` items in the project register, and the failures of the day and the remaining work to `issue` items. The deadline for copying is the report that the switchover has ended (_END_REPORT_TIME_).

<!-- Do not add the decision results to this document. -->

## 7. Rollback procedure

- Conditions for invoking it: _ROLLBACK_INVOCATION_CONDITION_
- Recovery policy: _RECOVERY_POLICY_

<!-- Match the conditions for invoking it with “Handling on failure” of the decision points and with the table in “Decisions on failure and escalation”. Write the recovery policy, such as returning to the old system or restoring connections, so that the state after returning is clear. -->

<!-- Add rows in the order they are performed. Make the last row a step to confirm that business could be resumed on the old system. -->

| Step | Work                        | Performed by     | Evidence        | Completion condition   |
| ---- | --------------------------- | ---------------- | --------------- | ---------------------- |
| 1    | _ROLLBACK_WORK_DESCRIPTION_ | _PERFORMER_ROLE_ | _EVIDENCE_NAME_ | _COMPLETION_CONDITION_ |
| 2    | _BUSINESS_RESUMPTION_CHECK_ | _PERFORMER_ROLE_ | _EVIDENCE_NAME_ | _COMPLETION_CONDITION_ |

## 8. Decisions on failure and escalation

_TODO_: Write the SLO of the switchover day (the target for the range and length of the downtime).

<!-- Add a row for each severity. Write the decision criterion with the SLO deviation and the expected time to recovery. In “Response”, write which of continuation, postponement, and rollback is chosen. -->

| Severity | Decision criterion (SLO deviation and prospect of recovery) | Response            | Decision maker        |
| -------- | ----------------------------------------------------------- | ------------------- | --------------------- |
| High     | _SEVERITY_CRITERION_                                        | _RESPONSE_DECISION_ | _DECISION_MAKER_ROLE_ |
| Medium   | _SEVERITY_CRITERION_                                        | _RESPONSE_DECISION_ | _DECISION_MAKER_ROLE_ |
| Low      | _SEVERITY_CRITERION_                                        | _RESPONSE_DECISION_ | _DECISION_MAKER_ROLE_ |

The contact path is as follows.

<!-- Match the names of the roles with the table in “Owners / contact chain”. -->

1. Whom the person who noticed it contacts, and what to tell: _FIRST_CONTACT_STEP_
2. Who isolates the cause, and the condition for consulting the next contact: _ISOLATION_AND_CONSULTATION_STEP_
3. The role that decides the response, and the substitute when the means of contact cannot be used: _RESPONSE_DECISION_STEP_

## 9. Announcement (user notice / downtime notice)

<!-- Add a row for each audience. Do not write internal contacts or work procedures. -->

| Who is notified         | Means                | Timing                | Downtime and range of impact | Contact for inquiries | Evidence of delivery |
| ----------------------- | -------------------- | --------------------- | ---------------------------- | --------------------- | -------------------- |
| _NOTIFICATION_AUDIENCE_ | _NOTIFICATION_MEANS_ | _NOTIFICATION_TIMING_ | _DOWNTIME_AND_IMPACT_        | _INQUIRY_CONTACT_     | _DELIVERY_EVIDENCE_  |

Renewed announcement when the plan changes: _RENEWED_ANNOUNCEMENT_POLICY_

## 10. Related documents

<!-- If there are no separate volumes, make the value of the separate volume “(this document only)”. Delete the lines of documents that are not used. For a document that does not exist yet, use code notation instead of a link. -->

Separate volume (`cop-<term>`): _COP_TERM_LINK_

When a decision point, time, or step in this document changes, revise the following deliverables.

- Migration plan (`mip-index`): _MIP_INDEX_LINK_
- Data migration design (`dmd-index`, `dmd-<term>`): _DMD_LINK_
- Migration test plan (`mtp-index`, `mtp-<term>`): _MTP_LINK_
- Operations transition plan (`otp-index`, `otp-<term>`): _OTP_LINK_
