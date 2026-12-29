---
specdojo:
  id: specdojo:pjr-index-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:pjr-index
      type: project
      status: ready
      rulebook: specdojo:pjr-rulebook
  translated_from:
    locale: ja
    source_hash: ce23809a9e65e4332eb17219236635ef0acdaecce43d9dcb44cfc1f2c01cb4e3
    date: "2026-12-29"
---

# Project Register

> This file is a list view generated from each `pjr-XXXX-<topic>.md` (ticket). The ticket frontmatter is the authoritative source, and manual edits to this file are lost at the next `specdojo register build`.

This document is the project register of the project _PROJECT_ID_.

It lists what has to be managed while the project is in progress, such as epics, todos, questions, risks, issues, change requests, decisions, notes, and handoffs.

Follow [[specdojo:pjr-rulebook]] for the writing rules, the definitions of the fields, and the definitions of type, status, and priority.
See [[specdojo:register-operation-guide]] for how to use the register, such as deciding whether to register an item, status transitions, and creating tickets.

## 1. List of register items

<!-- prettier-ignore -->
| ID | Status | Title | Description | Type | Priority | Owner | Registered date | Due date | Completed date | Conclusion | Ticket | `depends_on` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

## 2. Derived views

The following files are auxiliary lists generated from the tickets.
Each `pjr-XXXX-<topic>.md` is the authoritative source, and the derived views follow the content of the authoritative sources.

### 2.1. Auxiliary lists in the register

- [[_PROJECT_ID_:pjr-views-by-status|Ledger View (by Status)]]
- [[_PROJECT_ID_:pjr-views-by-priority|Ledger View (by Priority)]]
- [[_PROJECT_ID_:pjr-views-by-owner|Ledger View (by Owner)]]
- [[_PROJECT_ID_:pjr-derived-items|Derivation of Register Items]]
- [[_PROJECT_ID_:pjr-dependent-items|Execution Dependencies of Register Items]]
- [[_PROJECT_ID_:pjr-epic-items|Child Items by Epic]]
- [[_PROJECT_ID_:pjr-handoffs|List of Handoffs]]
- [[_PROJECT_ID_:pjr-inbox|Inbox (untriaged items from other projects)]]

### 2.2. Derived management views of all controls

- [[_PROJECT_ID_:pm-risk-register|Risk Register]]
- [[_PROJECT_ID_:pm-issue-log|Issue Log]]
- [[_PROJECT_ID_:pm-change-request-log|Change Request Log]]
- [[_PROJECT_ID_:pm-decision-log|Decision Log]]
