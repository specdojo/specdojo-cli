---
specdojo:
  id: specdojo:prj-scope-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:prj-scope
      type: project
      status: draft
      rulebook: specdojo:prj-scope-rulebook
      based_on:
        - _PROJECT_ID_:prj-overview
      supersedes: []
  translated_from:
    locale: ja
    source_hash: 46bed6b38a7b5800fd5283fbf0783cde01adbad7b301585bd2afa4de3886c781
    date: "2026-12-23"
---

# Project Scope: _PROJECT_NAME_

_TODO_: (Optional) On the basis of the project overview, describe in one sentence which boundaries this document defines.

## 1. Target business operations

_TODO_: Describe the target business operations or areas of activity, together with the intended audience, usage situation, and impact on users.

- _TODO_: Target business operation or area of activity 1
- _TODO_: Target business operation or area of activity 2
- _TODO_: Target business operation or area of activity 3

## 2. Target system

_TODO_: Describe the systems, deliverables, documentation system, infrastructure, and range of external integration that support the target business operations, one per row. Make it readable from the content or boundary which target business operation each row supports.

| Target | Content | Boundary |
| ------ | ------- | -------- |
| _TODO_ | _TODO_  | _TODO_   |
| _TODO_ | _TODO_  | _TODO_   |

## 3. Target period

_TODO_: Describe the initial target period, the decision event, and the separation from continuous improvement.

- _TODO_: Initial target period
- _TODO_: What is included before the initial release or first publication
- _TODO_: What is handled after the initial release or first publication
- _UNDECIDED_: If the specific date is undecided, describe when it will be decided.

## 4. Out of scope

_TODO_: Describe what is not handled this time, together with the reason for excluding it and the condition for handling it later.

| Target (Out) | Reason | Notes  |
| ------------ | ------ | ------ |
| _TODO_       | _TODO_ | _TODO_ |
| _TODO_       | _TODO_ | _TODO_ |

## 5. Criteria for deciding boundaries

_TODO_: (Optional) Describe the decision principles for when it is unclear whether to include or exclude something, in order of priority.

1. _TODO_: Decision criterion 1
2. _TODO_: Decision criterion 2
3. _TODO_: Decision criterion 3

## 6. Scope change policy

_TODO_: (Optional) Describe where a change starts, the impact assessment, the approver, and where to record, for when something is added to, removed from, or changed in the scope.

| Item                    | Content                                                 |
| ----------------------- | ------------------------------------------------------- |
| Where to start a change | _TODO_                                                  |
| Impact assessment       | _TODO_                                                  |
| Approver                | _TODO_                                                  |
| Where to record         | _TODO_: Where to record, and the IDs of adopted changes |

_TODO_: Describe the policy for checking trade-offs when the scope is added to before the initial release.
