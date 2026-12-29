---
specdojo:
  id: specdojo:opd-index-template
  type: template
  status: draft
  rulebook: specdojo:opd-index-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: operations
      status: draft
      rulebook: specdojo:opd-index-rulebook
      based_on: _BASED_ON_
      supersedes: []
  translated_from:
    locale: ja
    source_hash: 2d2180fb9ae13520b3c27c0aaeb307d391cc05ce052a4546d2da89bc567a9139
    date: "2026-12-29"
---

# _SYSTEM_NAME_ Operations Policy and Design (Overall Structure)

<!-- Keep a section without applicable operation as well, and write “Out of scope” and the reason. In a section whose policy is written in a separate document (a document starting with `opd-`), write the main points of the section and a reference to the separate document. -->

## 1. Overview (index)

_TODO_: Write the target operations, the roles that use this document, and the purpose of the operations in 1 to 3 lines.

This document is the authoritative source for the policy and controls of steady-state operation. The execution procedures and evidence are placed in the operations procedure (`opr-index`): _OPR_INDEX_LINK_

The following table shows the unresolved matters in operations, and how they are handled until decided.

<!-- If there are no unresolved matters, write “None” and delete the table. -->

| Unresolved matter               | Decision maker        | Handling until decided | Affected section         |
| ------------------------------- | --------------------- | ---------------------- | ------------------------ |
| _UNDECIDED_: _UNDECIDED_MATTER_ | _DECISION_MAKER_ROLE_ | _INTERIM_HANDLING_     | _AFFECTED_SECTION_TITLE_ |

## 2. Scope and premises of operations

| Item                                | Description             |
| ----------------------------------- | ----------------------- |
| Target system                       | _TARGET_SYSTEM_         |
| Functions in scope                  | _IN_SCOPE_              |
| Out of scope                        | _OUT_OF_SCOPE_          |
| Operating hours                     | _OPERATION_HOURS_       |
| Owner of operations                 | _OPERATION_OWNER_ROLE_  |
| External elements taken as premises | _EXTERNAL_DEPENDENCIES_ |

_TODO_: Write the higher-level documents taken as premises (such as the project overview and the non-functional requirements), and the conditions for revising this document when target values change.

<!-- In every section, write owners, decision makers, approvers, and notification destinations as Role names or contact point names. Do not write names or contact details of individuals. -->

## 3. SLO, SLA, and KPI

<!-- Add a row for each indicator. An SLO is an internal target of the operations side, an SLA is a promise agreed with external parties, and a KPI is a management indicator for improvement. For a category without an applicable indicator, write “Out of scope” and the reason in “Indicator”. Write target values as numbers. -->

| Category | Indicator        | Target value   | Measurement period   | Measurement method   | Evidence        | Assessor        |
| -------- | ---------------- | -------------- | -------------------- | -------------------- | --------------- | --------------- |
| SLO      | _INDICATOR_NAME_ | _TARGET_VALUE_ | _MEASUREMENT_PERIOD_ | _MEASUREMENT_METHOD_ | _EVIDENCE_NAME_ | _ASSESSOR_ROLE_ |
| SLA      | _INDICATOR_NAME_ | _TARGET_VALUE_ | _MEASUREMENT_PERIOD_ | _MEASUREMENT_METHOD_ | _EVIDENCE_NAME_ | _ASSESSOR_ROLE_ |
| KPI      | _INDICATOR_NAME_ | _TARGET_VALUE_ | _MEASUREMENT_PERIOD_ | _MEASUREMENT_METHOD_ | _EVIDENCE_NAME_ | _ASSESSOR_ROLE_ |

_TODO_: Write the role that reports when a target is missed, to whom it reports, and the approver for changing a target value.

## 4. Organization and demarcation of responsibilities (RACI, on-call duty, and escalation)

The following table shows the assignment of responsibilities for each piece of work, as Responsible (R), Accountable (A), Consulted (C), and Informed (I).

<!-- Add or remove the role columns to match the member definitions, and add a row for each piece of work. Use “-” for a role that is not involved. -->

| Work                                           | `PO`   | `OPS`  | `DEV`  | _BUSINESS_ROLE_ | Remarks            |
| ---------------------------------------------- | ------ | ------ | ------ | --------------- | ------------------ |
| Isolating the cause of incidents and recovery  | _RACI_ | _RACI_ | _RACI_ | _RACI_          | _ASSIGNMENT_NOTES_ |
| Decision to stop or resume business operations | _RACI_ | _RACI_ | _RACI_ | _RACI_          | _ASSIGNMENT_NOTES_ |
| Applying changes                               | _RACI_ | _RACI_ | _RACI_ | _RACI_          | _ASSIGNMENT_NOTES_ |
| Granting and revoking permissions              | _RACI_ | _RACI_ | _RACI_ | _RACI_          | _ASSIGNMENT_NOTES_ |

_TODO_: Write the hours with on-call duty and the role on duty, and the handling in the hours without on-call duty.

The following table shows the conditions for making contact by priority.

<!-- Add a row for each priority level. -->

| Priority | Condition            | Contact        | Deadline           |
| -------- | -------------------- | -------------- | ------------------ |
| P1       | _PRIORITY_CONDITION_ | _CONTACT_ROLE_ | _CONTACT_DEADLINE_ |
| P2       | _PRIORITY_CONDITION_ | _CONTACT_ROLE_ | _CONTACT_DEADLINE_ |

_TODO_: Write the next contact for when the contact does not answer by the deadline.

## 5. Monitoring and alert policy (indicators, thresholds, notification destinations, and initial response)

<!-- In “Monitoring target”, also write the indicator that is watched. In “Initial response”, write what to do, and also the condition for treating it as an incident and the decision maker. -->

| Monitoring target      | Threshold             | Notification destination   | Initial response          |
| ---------------------- | --------------------- | -------------------------- | ------------------------- |
| _TARGET_AND_INDICATOR_ | _THRESHOLD_CONDITION_ | _NOTIFICATION_DESTINATION_ | _INITIAL_RESPONSE_POLICY_ |

## 6. Incident response policy (priority, stop decisions, and announcements)

Decide the priority with the conditions in the table in “Organization and demarcation of responsibilities (RACI, on-call duty, and escalation)”.

- Conditions for stopping or switching to alternative means: _STOP_CONDITION_
- Decision maker for stopping and resuming: _STOP_DECISION_MAKER_ROLE_
- Alternative means during the stop, and how to bring the records back after recovery: _ALTERNATIVE_MEANS_AND_RECOVERY_
- Conditions, audience, and means of announcements: _ANNOUNCEMENT_POLICY_
- Records after recovery, and to whom to report: _POST_INCIDENT_REPORT_POLICY_

## 7. Change management (releases, configuration changes, approval, and rollback)

<!-- Add a row for each type of change. Also make a row for a change that does not need approval, and write “Not needed” and the reason in “Approver”. -->

| Type of change       | Approver        | Time of application  | Rollback condition   |
| -------------------- | --------------- | -------------------- | -------------------- |
| Release              | _APPROVER_ROLE_ | _APPLICATION_WINDOW_ | _ROLLBACK_CONDITION_ |
| Configuration change | _APPROVER_ROLE_ | _APPLICATION_WINDOW_ | _ROLLBACK_CONDITION_ |
| _OTHER_CHANGE_       | _APPROVER_ROLE_ | _APPLICATION_WINDOW_ | _ROLLBACK_CONDITION_ |

_TODO_: Write the role that decides on a rollback, the role that performs it, the notification destination, and the handling of emergency changes.

## 8. Backup and restore policy (RTO/RPO)

<!-- If the policy differs by target data, use a separate table for each kind of data. -->

| Item                 | Policy                        |
| -------------------- | ----------------------------- |
| Target               | _BACKUP_TARGET_               |
| Backup frequency     | _BACKUP_FREQUENCY_            |
| RTO                  | _RECOVERY_TIME_OBJECTIVE_     |
| RPO                  | _RECOVERY_POINT_OBJECTIVE_    |
| Retention period     | _BACKUP_RETENTION_PERIOD_     |
| Check of restoration | _RESTORE_VERIFICATION_POLICY_ |
| Verifier             | _VERIFIER_ROLE_               |

<!-- In “Check of restoration”, write the frequency and the condition for judging that restoration succeeded. -->

## 9. Permission and account operations (account audit and audit logs)

| Item                                | Policy                    |
| ----------------------------------- | ------------------------- |
| Who is granted an account           | _ACCOUNT_HOLDERS_         |
| Approver of granting and revocation | _APPROVER_ROLE_           |
| Timing of revocation                | _REVOCATION_TIMING_       |
| Frequency of the account audit      | _ACCOUNT_AUDIT_FREQUENCY_ |
| Audit log                           | _AUDIT_LOG_AND_RETENTION_ |

<!-- In “Audit log”, write the operations to keep and the retention period. -->

## 10. Periodic operations policy (batches and inspections)

<!-- Add a row for each batch and inspection. -->

| Work              | Cycle        | Handling on failure | Verifier        |
| ----------------- | ------------ | ------------------- | --------------- |
| _BATCH_NAME_      | _WORK_CYCLE_ | _FAILURE_HANDLING_  | _VERIFIER_ROLE_ |
| _INSPECTION_NAME_ | _WORK_CYCLE_ | _FAILURE_HANDLING_  | _VERIFIER_ROLE_ |

## 11. Inquiry handling policy (contact point, classification, and response targets)

_TODO_: Write the contact point for inquiries, the means of accepting them, and the handling of inquiries that are incidents.

<!-- Add a row for each class. Call only targets agreed with external parties an SLA. -->

| Class              | Example           | Response target   |
| ------------------ | ----------------- | ----------------- |
| _INQUIRY_CATEGORY_ | _INQUIRY_EXAMPLE_ | _RESPONSE_TARGET_ |

## 12. Links to related documents (`opr-index` and others)

<!-- Add a row for each separate document and procedure. If there are no separate documents, write “None” and the reason in the “Policy” row. For a document that does not exist yet, use code notation instead of a link. -->

| Type      | Document ID      | Role            | Status           |
| --------- | ---------------- | --------------- | ---------------- |
| Policy    | _OPD_TERM_LINK_  | _DOCUMENT_ROLE_ | _DOCUMENT_STATE_ |
| Procedure | _OPR_INDEX_LINK_ | _DOCUMENT_ROLE_ | _DOCUMENT_STATE_ |
