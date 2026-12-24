---
specdojo:
  id: specdojo:pm-organization-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:pm-organization
      type: project
      status: draft
      rulebook: specdojo:pm-organization-rulebook
      based_on:
        - _PROJECT_ID_:prj-overview
        - _PROJECT_ID_:prj-stakeholder-register
      supersedes: []
  translated_from:
    locale: ja
    source_hash: dc8eb2a56be00d173f6cb50fdddf111d497a4f5e46f2a8270ab58eb4acb69027
    date: "2026-12-23"
---

# Organization Definition: _PROJECT_NAME_

## 1. Organization model

_TODO_: Describe the size of the project, the policy on holding multiple roles, the confirmation by the parties concerned and the users, and the boundary between humans and AI Agents.

| Area of responsibility | Design policy | Final decision | Execution and checks |
| ---------------------- | ------------- | -------------- | -------------------- |
| _TODO_                 | _TODO_        | _TODO_         | _TODO_               |

## 2. Role and owner policy

| Role code     | Adopted / Not adopted | Reason for the decision and handling in the project | Alternative when not adopted |
| ------------- | --------------------- | --------------------------------------------------- | ---------------------------- |
| `_ROLE_CODE_` | _TODO_                | _TODO_                                              | _TODO_                       |

_TODO_: Fill in the adoption decision for each standard role, and for each role of your own if there is any. If every role is adopted, write “None” for the roles not adopted.

`owner` values that can be used: _TODO_: List the Role codes in the adopted set that can be used in the schedule.

_TODO_: Show how the adopted and omitted columns of the RACI are handled, and the member definition that manages the executing parties, the multiple roles they hold, and agent support.

## 3. Authoritative sources and responsibility boundaries

| Information | Authoritative source | What this document handles |
| ----------- | -------------------- | -------------------------- |
| _TODO_      | _TODO_               | _TODO_                     |

## 4. Revision triggers

| Trigger | What to check | What to update | Decision maker |
| ------- | ------------- | -------------- | -------------- |
| _TODO_  | _TODO_        | _TODO_         | _TODO_         |
