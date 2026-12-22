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
    source_hash: a717f91157d6e92386b590e24c357e66ae1a520f66b63aefd2c28358537313ed
    date: "2026-12-23"
---

# Project Register

> This file is a list view generated from each `pjr-XXXX-<topic>.md` (ticket). The ticket frontmatter is the authoritative source, and manual edits to this file are lost at the next `specdojo register build`.

This document is the project register of the project _PROJECT_ID_.

It lists what has to be managed while the project is in progress, such as todos, questions, risks, issues, change requests, decisions, and notes.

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

- [[pjr-views-by-status|Register View (by Status)]]
- [[pjr-views-by-priority|Register View (by Priority)]]
- [[pjr-views-by-owner|Register View (by Owner)]]
- [[pjr-derived-items|Derivation of Register Items]]
- [[_PROJECT_ID_:pjr-dependent-items|Execution Dependencies of Register Items]]
- [[_PROJECT_ID_:pjr-epic-items|Child Items by Epic]]
- [[_PROJECT_ID_:pjr-handoffs|List of Handoffs]]
- [[_PROJECT_ID_:pjr-inbox|Inbox (untriaged items from other projects)]]

### 2.2. Derived management views of all controls

- [[pm-risk-register|Risk Register]]
- [[pm-issue-log|Issue Log]]
- [[pm-change-request-log|Change Request Log]]
- [[pm-decision-log|Decision Log]]
