---
specdojo:
  id: specdojo:otp-index-template
  type: template
  status: draft
  rulebook: specdojo:otp-index-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: operations
      status: draft
      rulebook: specdojo:otp-index-rulebook
      based_on: _BASED_ON_
      supersedes: []
  translated_from:
    locale: ja
    source_hash: e1471cd2fe0beeff2d5df8ae079bb101084c422cc9e04c06604ed9117dc44069
    date: "2026-12-29"
---

# Operations Transition Plan: Overview (_SYSTEM_NAME_)

<!-- Place the details of each target in a separate volume (a document starting with `otp-`), and write only the common policy in this document. Mark provisional values with _ASSUMPTION_, and values not agreed on with _UNDECIDED_. -->

## 1. Overview (index)

_TODO_: Write the purpose of stabilizing operations, and the business operations, systems, and period it applies to, in 1 to 3 lines.

The details of each target are placed in the separate volumes (`otp-<term>`): _OTP_TERM_LINK_

<!-- If there are no separate volumes, replace the line above with “The details of each target are also written in this document”. -->

## 2. Monitoring/alerts

<!-- Add a row for each monitoring target. Write thresholds as numbers, and in “Initial action rule” also write the role that acts and the deadline. -->

| Monitoring target   | Indicator/threshold       | Notification destination   | Initial action rule   | Notes              |
| ------------------- | ------------------------- | -------------------------- | --------------------- | ------------------ |
| _MONITORING_TARGET_ | _INDICATOR_AND_THRESHOLD_ | _NOTIFICATION_DESTINATION_ | _INITIAL_ACTION_RULE_ | _MONITORING_NOTES_ |

## 3. Backup/restore

- Frequency: _BACKUP_FREQUENCY_
- Storage location: _BACKUP_STORAGE_LOCATION_
- Retention period: _BACKUP_RETENTION_PERIOD_
- Person responsible for restores: _RESTORE_OWNER_ROLE_
- Verification of restores: _RESTORE_VERIFICATION_METHOD_

<!-- In “Person responsible for restores”, write the role that decides on a restore and the role that performs it. In “Verification of restores”, write the timing and the passing condition. Do not write names or contact details of individuals in any section. -->

## 4. Permission/account migration

| Role        | Old              | New              | Difference              |
| ----------- | ---------------- | ---------------- | ----------------------- |
| _ROLE_NAME_ | _OLD_PERMISSION_ | _NEW_PERMISSION_ | _PERMISSION_DIFFERENCE_ |

- Migration timing: _PERMISSION_MIGRATION_TIMING_
- Verification method: _PERMISSION_VERIFICATION_METHOD_

<!-- In “Verification method”, also write the passing condition and the handling if it does not pass. -->

## 5. Changes to operations procedures

<!-- Add a row for each procedure that changes. Place the detailed procedure in the document given in “Reference”. -->

| Procedure        | Old             | New             | Reason for the change | Impact          | Reference             |
| ---------------- | --------------- | --------------- | --------------------- | --------------- | --------------------- |
| _PROCEDURE_NAME_ | _OLD_PROCEDURE_ | _NEW_PROCEDURE_ | _CHANGE_REASON_       | _CHANGE_IMPACT_ | _PROCEDURE_REFERENCE_ |

## 6. Contact for inquiries/first response

- Reception hours and channel: _RECEPTION_HOURS_AND_CHANNEL_
- First response: _FIRST_RESPONSE_OWNER_AND_RANGE_
- Priority classification: As in the following table.

<!-- Add a row for each priority level. In “Escalation condition”, write the deadline as a number. -->

| Priority | Criterion for the classification | Example           | Escalation condition   | Escalation contact        |
| -------- | -------------------------------- | ----------------- | ---------------------- | ------------------------- |
| P1       | _PRIORITY_CRITERION_             | _INQUIRY_EXAMPLE_ | _ESCALATION_CONDITION_ | _ESCALATION_CONTACT_ROLE_ |
| P2       | _PRIORITY_CRITERION_             | _INQUIRY_EXAMPLE_ | _ESCALATION_CONDITION_ | _ESCALATION_CONTACT_ROLE_ |
| P3       | _PRIORITY_CRITERION_             | _INQUIRY_EXAMPLE_ | _ESCALATION_CONDITION_ | _ESCALATION_CONTACT_ROLE_ |

_TODO_: Write the period in which this classification is used, and the definition of priorities to switch to after closing (such as `opd-index`).

## 7. Incident response flow

_TODO_: Write the role that takes command, and what that role decides.

| Stage    | What to do      | Role in charge     | Condition for going on |
| -------- | --------------- | ------------------ | ---------------------- |
| Decision | _STAGE_ACTIONS_ | _STAGE_OWNER_ROLE_ | _PROCEED_CONDITION_    |
| Contact  | _STAGE_ACTIONS_ | _STAGE_OWNER_ROLE_ | _PROCEED_CONDITION_    |
| Recovery | _STAGE_ACTIONS_ | _STAGE_OWNER_ROLE_ | _PROCEED_CONDITION_    |
| Report   | _STAGE_ACTIONS_ | _STAGE_OWNER_ROLE_ | _PROCEED_CONDITION_    |

## 8. Initial reinforced staffing (period, duty roster, response targets)

<!-- Add a row for each period in which the team structure differs. In “Decision maker”, write the role that decides on the end and the extension of the period. Response targets are internal guidelines, and are distinguished from an SLA, which is a promise to external parties. -->

| Period             | Team structure (on duty/time slot) | Response target   | Decision maker            | Notes            |
| ------------------ | ---------------------------------- | ----------------- | ------------------------- | ---------------- |
| _HYPERCARE_PERIOD_ | _DUTY_ROSTER_AND_TIME_SLOT_        | _RESPONSE_TARGET_ | _PERIOD_END_DECIDER_ROLE_ | _STAFFING_NOTES_ |

## 9. Stop/reference policy for the old system

- When it is stopped: _OLD_SYSTEM_STOP_TIMING_
- Whether and for how long it can be referred to: _OLD_SYSTEM_REFERENCE_POLICY_
- Archive policy: _ARCHIVE_POLICY_

## 10. Conditions for closing after the migration is complete

The operations transition may be ended when all of the following conditions are met.

<!-- Add a line for each condition. Write numbers such as days and counts, and the records to check. -->

- _MEASURABLE_CLOSING_CONDITION_

Closing decision:

- Who decides on closing: _CLOSING_DECIDER_ROLE_
- When it is decided: _CLOSING_DECISION_TIMING_
- Handling when the conditions are not met: _CLOSING_FAILURE_HANDLING_
- Final report: _FINAL_REPORT_

## 11. Related documents

<!-- Add a line for each separate volume. If there are no separate volumes, replace the line of the separate volume with “(this document only)”. Delete the lines of documents that are not used. For a document that does not exist yet, use code notation instead of a link. -->

- Separate volume (`otp-<term>`): _OTP_TERM_LINK_
- Migration plan (`mip-index`): _MIP_INDEX_LINK_
- Cutover plan (`cop-index`): _COP_INDEX_LINK_
- Operations policy (`opd-index`): _OPD_INDEX_LINK_
- Operations procedure (`opr-index`): _OPR_INDEX_LINK_
