---
specdojo:
  id: specdojo:otp-template
  type: template
  status: draft
  rulebook: specdojo:otp-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: operations
      status: draft
      rulebook: specdojo:otp-rulebook
      based_on: _BASED_ON_
      supersedes: []
  translated_from:
    locale: ja
    source_hash: 6df14d40a0b0931207d38aa8b61dde32b96e4daf3f2979bb2aa5e48f4d2ceb61
    date: "2026-12-29"
---

# _DELIVERABLE_NAME_

<!-- For items that follow the common policy (`otp-index`), do not copy the value, and write “Follow `otp-index`”. Write the value and the reason only for items that override it. Write owners and contact points as Role codes and channel names, and do not write names or contact details of individuals. -->

## 1. Overview (_TERM_)

<!-- Put the part of the document ID after `otp-` in the parentheses of the heading. -->

_TODO_: Based on the following overview, write the purpose of stabilizing operations, the scope (operations area, team, service), and what is out of scope, in 1 to 3 lines: _DELIVERABLE_OVERVIEW_

The common policy on the hypercare period, response targets, priority classification, and closing conditions is left to `otp-index`, and the procedures of the day to `cop-index` and its separate volumes.

## 2. Monitoring/alerts

Follow `otp-index` for the common monitoring targets. The following table shows the monitoring targets added in this document.

<!-- Add a row for each monitoring target. Write thresholds as numbers, and in “Initial action rule” also write the deadline for the first response and the escalation condition. -->

| Monitoring target   | Indicator/threshold       | Notification destination   | Initial action rule   | Notes              |
| ------------------- | ------------------------- | -------------------------- | --------------------- | ------------------ |
| _MONITORING_TARGET_ | _INDICATOR_AND_THRESHOLD_ | _NOTIFICATION_DESTINATION_ | _INITIAL_ACTION_RULE_ | _MONITORING_NOTES_ |

## 3. Backup/restore

- Frequency, storage location, and retention period: _BACKUP_POLICY_
- Person responsible for restores, and the decision: _RESTORE_OWNER_AND_DECIDER_ROLES_
- Procedure of a restore: _RESTORE_PROCEDURE_REFERENCE_
- Completion criterion of a restore: _RESTORE_COMPLETION_CRITERION_
- RTO/RPO: _RECOVERY_OBJECTIVES_

<!-- In “Completion criterion of a restore”, write how the integrity is checked. “RTO/RPO” is optional; delete the line if it is not written. -->

## 4. Permission/account migration

| Role        | Old              | New              | Difference              |
| ----------- | ---------------- | ---------------- | ----------------------- |
| _ROLE_NAME_ | _OLD_PERMISSION_ | _NEW_PERMISSION_ | _PERMISSION_DIFFERENCE_ |

- Migration timing and the handling on the switchover day: _PERMISSION_MIGRATION_TIMING_
- Verification method: _PERMISSION_VERIFICATION_METHOD_

<!-- In “Verification method”, write the operations checked with the main roles and the passing condition. If emergency permissions are granted, add an item. -->

## 5. Changes to operations procedures

<!-- Add a row for each procedure that changes. Place the detailed procedure in the document given in “Reference”. -->

| Procedure        | Old             | New             | Reason for the change | Impact          | Reference             |
| ---------------- | --------------- | --------------- | --------------------- | --------------- | --------------------- |
| _PROCEDURE_NAME_ | _OLD_PROCEDURE_ | _NEW_PROCEDURE_ | _CHANGE_REASON_       | _CHANGE_IMPACT_ | _PROCEDURE_REFERENCE_ |

## 6. Contact for inquiries/first response

- Contact point, reception hours, and channel: _RECEPTION_CONTACT_POINT_
- Priority classification: _PRIORITY_DIFFERENCE_
- Range of the first response: _FIRST_RESPONSE_RANGE_
- Escalation condition: _ESCALATION_CONDITION_

<!-- In “Priority classification”, write only the differences from `otp-index`. If there are none, write “Follow `otp-index`; there are no differences”. -->

## 7. Incident response flow

_TODO_: Write the flow of decision, contact, recovery, and reporting, and the chain of command in a serious incident. If the common flow applies as it is, write “Follow `otp-index`”.

The following table shows the criteria for deciding whether to escalate.

<!-- Add a row for each criterion. Write conditions with times, counts, and ranges. -->

| Decision criterion   | Condition              | Escalation contact        | What to decide     |
| -------------------- | ---------------------- | ------------------------- | ------------------ |
| Severity             | _ESCALATION_THRESHOLD_ | _ESCALATION_CONTACT_ROLE_ | _MATTER_TO_DECIDE_ |
| Range of impact      | _ESCALATION_THRESHOLD_ | _ESCALATION_CONTACT_ROLE_ | _MATTER_TO_DECIDE_ |
| Prospect of recovery | _ESCALATION_THRESHOLD_ | _ESCALATION_CONTACT_ROLE_ | _MATTER_TO_DECIDE_ |

## 8. Initial reinforced staffing (period, duty roster, response targets)

<!-- Add a row for each period in which the team structure differs. Always write who is on duty, and the “Decision maker” who decides on the end. When overriding the period or the response target, write the reason in “Notes”. -->

| Period             | Team structure (on duty/time slot) | Response target   | Decision maker            | Notes                               |
| ------------------ | ---------------------------------- | ----------------- | ------------------------- | ----------------------------------- |
| _HYPERCARE_PERIOD_ | _DUTY_ROSTER_AND_TIME_SLOT_        | _RESPONSE_TARGET_ | _PERIOD_END_DECIDER_ROLE_ | _STAFFING_NOTES_OR_OVERRIDE_REASON_ |

## 9. Stop/reference policy for the old system

- When it is stopped: _OLD_SYSTEM_STOP_TIMING_
- Whether and for how long it can be referred to: _OLD_SYSTEM_REFERENCE_POLICY_
- Data retention and archive: _DATA_RETENTION_AND_ARCHIVE_POLICY_
- Contact for inquiries after it is stopped: _POST_STOP_CONTACT_POINT_

<!-- In “Contact for inquiries after it is stopped”, also write what can be seen where. -->

## 10. Conditions for closing after the migration is complete

Follow `otp-index` for the common closing conditions. The following table shows the conditions measured in this document, and the conditions added in this document.

<!-- Add a row for each condition. When a condition in `otp-index` is measured with the records of this document, write “Follow `otp-index`” in “Assessment value”. -->

| Completion condition | Assessment value   | Measurement method              |
| -------------------- | ------------------ | ------------------------------- |
| _CLOSING_CONDITION_  | _ASSESSMENT_VALUE_ | _MEASUREMENT_METHOD_AND_RECORD_ |

- Who decides on closing: _CLOSING_DECIDER_ROLE_
- Final report: _FINAL_REPORT_

<!-- In “Final report”, write what this document passes on out of the retrospective, the handoff to operations, and the remaining issues. -->

## 11. Related documents

<!-- Always keep the navigation link to `otp-index`. Of the others, keep only the lines of documents used in this document. For a document that does not exist yet, use code notation instead of a link. -->

- Common policy of the operations transition plan (`otp-index`): _OTP_INDEX_LINK_
- Migration plan (`mip-index`): _MIP_INDEX_LINK_
- Cutover plan (`cop-index`, `cop-<term>`): _COP_LINK_
- Data migration design (`dmd-index`, `dmd-<term>`): _DMD_LINK_
- Operations procedure (`opr-index`, `opr-<term>`): _OPR_LINK_
