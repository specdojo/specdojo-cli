---
specdojo:
  id: specdojo:opr-index-template
  type: template
  status: draft
  rulebook: specdojo:opr-index-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: operations
      status: draft
      rulebook: specdojo:opr-index-rulebook
      based_on: _BASED_ON_
      supersedes: []
  translated_from:
    locale: ja
    source_hash: 75ec999e7cc2a56ad71a4c13c5b1017953a4700a1862125676c556fad3ba52ca
    date: "2026-12-28"
---

# _SYSTEM_NAME_ Operations Procedure (Overall Structure)

<!-- Keep a section without corresponding work as well, and write “Out of scope” and the reason. In a section whose procedures are written in a separate volume (a document starting with `opr-`), write the main points of the section and a reference to the separate volume. -->

## 1. Overview (index)

_TODO_: Write the target operations, the roles that use this document, and the purpose in 1 to 3 lines.

This document is the authoritative source for the common procedures and for the conventions on evidence, priority, and approval. Follow the operations policy (`opd-index`) for the decision criteria and target values: _OPD_INDEX_LINK_

Use this document in the following situations.

- _USAGE_SITUATION_

The following table shows which sections the unresolved matters affect, and how they are handled until decided.

<!-- If there are no unresolved matters, write “None” and delete the table. -->

| Unresolved matter               | Handling in the procedures until decided | Affected section         |
| ------------------------------- | ---------------------------------------- | ------------------------ |
| _UNDECIDED_: _UNDECIDED_MATTER_ | _INTERIM_HANDLING_                       | _AFFECTED_SECTION_TITLE_ |

## 2. Scope and premises of the procedures

| Item         | Description            |
| ------------ | ---------------------- |
| In scope     | _IN_SCOPE_             |
| Out of scope | _OUT_OF_SCOPE_         |
| Time slot    | _OPERATION_HOURS_      |
| Permissions  | _REQUIRED_PERMISSIONS_ |
| Environment  | _TARGET_ENVIRONMENT_   |
| Contact      | _CONTACT_POINT_        |

<!-- In every section, write who performs the work, approvers, and contacts as Role names or contact point names. Do not write names or contact details of individuals. -->

## 3. Daily/weekly/monthly inspection procedures

<!-- Add a row for each inspection. For a frequency that is not performed, delete the row, and write before the table that it is not performed and the reason. -->

| Frequency | Performed by     | Input conditions  | Operation   | Completion condition   | Evidence        |
| --------- | ---------------- | ----------------- | ----------- | ---------------------- | --------------- |
| Daily     | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| Weekly    | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| Monthly   | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |

## 4. Incident response procedures (P1/P2…, isolation, first response, recovery)

_TODO_: Write the items that the person who notices an incident records before making contact, and where to record them.

<!-- Add rows to match the priority levels in the operations policy. In “Contact and deadline”, also write the deadline of the initial action and the next contact if there is no answer. For isolation and first response, also write the role that performs them. -->

| Priority | Condition            | Contact and deadline   | Isolation        | First response   | Completion condition of recovery |
| -------- | -------------------- | ---------------------- | ---------------- | ---------------- | -------------------------------- |
| P1       | _PRIORITY_CONDITION_ | _CONTACT_AND_DEADLINE_ | _ISOLATION_STEP_ | _FIRST_RESPONSE_ | _RECOVERY_COMPLETION_CONDITION_  |
| P2       | _PRIORITY_CONDITION_ | _CONTACT_AND_DEADLINE_ | _ISOLATION_STEP_ | _FIRST_RESPONSE_ | _RECOVERY_COMPLETION_CONDITION_  |

_TODO_: Write the role that records the cause, impact, and recurrence prevention after recovery, and to whom it reports.

## 5. Alert handling procedures (check → interim response → permanent response)

<!-- In “Alert”, also write the condition of the notification. For the check, interim response, and permanent response, also write the role that performs them. -->

| Alert                 | Check        | Interim response   | Permanent response   | Condition for ending as a false positive |
| --------------------- | ------------ | ------------------ | -------------------- | ---------------------------------------- |
| _ALERT_AND_CONDITION_ | _CHECK_STEP_ | _INTERIM_RESPONSE_ | _PERMANENT_RESPONSE_ | _FALSE_POSITIVE_CLOSING_CONDITION_       |

_TODO_: Write the evidence in which to keep the result of the check and, when it ended as a false positive, the cause.

## 6. Backup check and restore procedures (including drills)

<!-- Write the frequency of the drill in “Input conditions”. -->

| Work              | Performed by     | Input conditions  | Operation   | Completion condition   | Evidence        |
| ----------------- | ---------------- | ----------------- | ----------- | ---------------------- | --------------- |
| Backup check      | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| Restoration       | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| Restoration drill | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |

_TODO_: Write how to assess that the recovery targets (RTO and RPO) are achieved.

## 7. Batch reruns and handling of failures

_TODO_: Write the target batches.

<!-- If the conditions differ by batch, use a separate table for each batch. In “Operation of a rerun”, also write who performs it and the evidence. -->

| Item                        | Procedure                |
| --------------------------- | ------------------------ |
| Condition for a rerun       | _RERUN_CONDITION_        |
| Operation of a rerun        | _RERUN_OPERATION_        |
| Maximum number of runs      | _MAXIMUM_RUNS_           |
| Idempotency                 | _IDEMPOTENCY_            |
| When the maximum is reached | _MAXIMUM_REACHED_ACTION_ |

## 8. Operational change work (setting changes, deployment, rollback)

<!-- Write the approver in “Performed by” of “Approval”, and the conditions for rolling back in “Input conditions” of “Rollback”. -->

| Stage                   | Performed by     | Input conditions  | Operation   | Completion condition   | Evidence        |
| ----------------------- | ---------------- | ----------------- | ----------- | ---------------------- | --------------- |
| Advance check           | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| Approval                | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| Application             | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| Check after application | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| Rollback                | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |

## 9. Procedures for granting and revoking accounts

<!-- Write accounts to be granted as the type of permission. If there is an emergency deactivation or an emergency permission, write it after the table as a case that does not proceed in the normal order. -->

| Stage                       | Performed by     | Input conditions  | Operation   | Completion condition   | Evidence        |
| --------------------------- | ---------------- | ----------------- | ----------- | ---------------------- | --------------- |
| Request                     | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| Approval                    | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| Granting                    | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| Revoking                    | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| Verification of permissions | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| Account inventory           | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |

## 10. First-response procedures for inquiries (templates, knowledge)

_TODO_: Write the contact point for inquiries, the means of accepting them, and the evidence in which to keep the answers.

| Classification     | Example answer   | Knowledge to refer to | Response target   | Handoff condition and destination   |
| ------------------ | ---------------- | --------------------- | ----------------- | ----------------------------------- |
| _INQUIRY_CATEGORY_ | _EXAMPLE_ANSWER_ | _KNOWLEDGE_REFERENCE_ | _RESPONSE_TARGET_ | _HANDOFF_CONDITION_AND_DESTINATION_ |

## 11. Evidence (logs, tickets, checklists, records of execution)

<!-- Add a row for every type of evidence used in the sections. For identifiers, write ones that can be matched later, such as the `ticket_id` of a ticket and the `run_id` of an execution log. -->

| Type of evidence | Storage location   | Retention period   | Who may view it      | Minimum identifiers to keep |
| ---------------- | ------------------ | ------------------ | -------------------- | --------------------------- |
| _EVIDENCE_NAME_  | _STORAGE_LOCATION_ | _RETENTION_PERIOD_ | _VIEWER_PERMISSIONS_ | _EVIDENCE_IDENTIFIERS_      |

_TODO_: Write when to check the procedures by running or rehearsing them in the verification environment, and the evidence in which to keep the result.

## 12. Links to related documents (see `opd-index`)

<!-- Add a row for each policy and separate volume. If there are no separate volumes, write “None” and the reason in the “Separate volume” row. For a document that does not exist yet, use code notation instead of a link. -->

| Type            | Document ID      | When to read it     | State            |
| --------------- | ---------------- | ------------------- | ---------------- |
| Policy          | _OPD_INDEX_LINK_ | _READING_SITUATION_ | _DOCUMENT_STATE_ |
| Separate volume | _OPR_TERM_LINK_  | _READING_SITUATION_ | _DOCUMENT_STATE_ |

_TODO_: Write the role that revises this document and the separate volumes when the operations policy or a common convention in this document changes, and when to do so.
