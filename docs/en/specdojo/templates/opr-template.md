---
specdojo:
  id: specdojo:opr-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: operations
      status: draft
      rulebook: specdojo:opr-rulebook
      based_on: _BASED_ON_
      supersedes: []
  translated_from:
    locale: ja
    source_hash: 2d9f418e9a6207f3600592702176d99835f162a98f698d81fec2bb91af005f86
    date: "2026-12-23"
---

# _DELIVERABLE_NAME_

## 1. Overview

_TODO_: Based on `_DELIVERABLE_OVERVIEW_`, describe the operations work covered and the results that this procedure makes reproducible. For `opr-<term>`, state explicitly which common conventions of `opr-index` it refers to and what the document elaborates. If a value is unresolved in the operations policy, show how it is handled in the procedures until it is decided, and the affected sections.

_TODO_: In `opr-<term>`, do not omit sections that have no applicable work; write one of `None`, `See opr-index`, or `Out of scope of this document`, together with the reason.

## 2. Scope of application and premises of the procedures

| Item                 | Description |
| -------------------- | ----------- |
| In scope             | _TODO_      |
| Out of scope         | _TODO_      |
| Hours                | _TODO_      |
| Permissions required | _TODO_      |
| Means used           | _TODO_      |
| Contacts             | _TODO_      |

## 3. Daily, weekly, and monthly inspection procedures

| Frequency | Procedure | Carried out by | Completion condition | Evidence |
| --------- | --------- | -------------- | -------------------- | -------- |
| _TODO_    | _TODO_    | _TODO_         | _TODO_               | _TODO_   |

## 4. Incident response procedure

| Priority | First response target | Isolating the cause | First-line handling | Recovery | Escalation |
| -------- | --------------------- | ------------------- | ------------------- | -------- | ---------- |
| _TODO_   | _TODO_                | _TODO_              | _TODO_              | _TODO_   | _TODO_     |

_TODO_: In “Escalation”, write the escalation conditions and the decision maker. For a priority that involves a stop decision or a rollback, write its decision conditions and approver.

## 5. Alert handling procedure

| Stage                | Procedure | Completion condition | Evidence |
| -------------------- | --------- | -------------------- | -------- |
| Check                | _TODO_    | _TODO_               | _TODO_   |
| Provisional handling | _TODO_    | _TODO_               | _TODO_   |
| Permanent handling   | _TODO_    | _TODO_               | _TODO_   |
| False detection      | _TODO_    | _TODO_               | _TODO_   |

_TODO_: In the “False detection” row, write the closing conditions, and the conditions for adjusting the threshold or suppressing the alert.

## 6. Backup check and restore procedure

_TODO_: In the order of backup check, restore, and drill, describe the conditions for carrying out the work, the completion conditions, and the evidence. For the drill, state the frequency explicitly, and keep the result and the time required in the evidence. If there is an RTO / RPO, include how to assess whether it can be met.

## 7. Batch re-execution and handling of failures

_TODO_: Describe how failures are detected, the re-execution conditions, the re-execution limit, the conditions for preventing duplicate execution, and the escalation contact.

## 8. Operational change work

| Change type | Approver | Conditions for carrying it out | Completion condition | Rollback condition | Evidence |
| ----------- | -------- | ------------------------------ | -------------------- | ------------------ | -------- |
| _TODO_      | _TODO_   | _TODO_                         | _TODO_               | _TODO_             | _TODO_   |

_TODO_: Write the procedure for carrying out a change (the check before application, the application, and the rollback operation). For major changes, write whether a prior announcement is needed and by which means.

## 9. Account granting and revocation procedure

_TODO_: Describe the flow of request, approval, implementation, verification, and recording. If there is a periodic account audit or emergency access, also include its procedure and evidence.

## 10. First-line inquiry handling procedure

_TODO_: Describe the classification of inquiries, first-line handling, referring to knowledge, and the conditions for handing off to development, business, and operations.

## 11. Evidence

| Evidence type | Stored in | Retention period | Viewing permissions | Minimum identifiers to keep |
| ------------- | --------- | ---------------- | ------------------- | --------------------------- |
| _TODO_        | _TODO_    | _TODO_           | _TODO_              | _TODO_                      |

## 12. Links to related documents

| Type   | Document ID                                  | Purpose | Notes  |
| ------ | -------------------------------------------- | ------- | ------ |
| Policy | _TODO_: `opd-index` (`opd-<term>` as needed) | _TODO_  | _TODO_ |
| _TODO_ | _TODO_                                       | _TODO_  | _TODO_ |

_TODO_: Always keep the navigation link to `opd-index`. Add rows for `mip-*` / `otp-*` / `cop-*` only when needed. If there are no separate documents, write `(This document only)` or `(None)`. For references already described in, for example, “Scope of application and premises of the procedures”, use a reference to the section title and do not restate them.
