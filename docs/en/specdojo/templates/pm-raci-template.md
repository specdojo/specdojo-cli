---
specdojo:
  id: specdojo:pm-raci-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:pm-raci
      type: project
      status: draft
      rulebook: specdojo:pm-raci-rulebook
      based_on:
        - specdojo:people-and-organization-definition-standard
        - _PROJECT_ID_:pm-organization
      supersedes: []
  translated_from:
    locale: ja
    source_hash: b5df384bee568702d32400c8655b3de1489d9acc564f3ccd13a75325cceaba32
    date: "2026-12-23"
---

# RACI: _PROJECT_NAME_

## 1. Application policy

_TODO_: Describe the main deliverables and decisions covered, the omitted range, the role codes used, and the handling of holding multiple roles and of agent support.

Follow the [[specdojo:people-and-organization-definition-standard|People and Organization Definition Standard]] for the meaning of the symbols.

## 2. RACI by deliverable

_TODO_: Replace `_ROLE_CODE_` with the adopted roles, and increase or decrease the columns to the number needed. In a row with more than one `R`, note the main owner and the range of responsibility for each piece of target work.

| Deliverable | `_ROLE_CODE_` |
| ----------- | ------------- |
| _TODO_      | _TODO_        |

## 3. RACI by decision and process

| Decision and process | `_ROLE_CODE_` |
| -------------------- | ------------- |
| _TODO_               | _TODO_        |

## 4. Mapping to the schedule and executing parties

### 4.1. Main owner and what to compare against

_TODO_: Show the authoritative sources of the WBS and schedule, and the main owners. Follow “Expanding owners into the schedule” in the [[specdojo:people-and-organization-definition-standard|People and Organization Definition Standard]] for the priority order of `owner` and the handling of approval, review, and external waiting.

| Target work | Main owner and `owner` | Corresponding row and what to compare |
| ----------- | ---------------------- | ------------------------------------- |
| _TODO_      | _TODO_                 | _TODO_                                |

_TODO_: Describe the authoritative sources for the assignment of members, of multiple roles held by one person, and of agent support.

### 4.2. What to update on a mismatch

| Cause and specific example of the mismatch | Authoritative source to update and checks |
| ------------------------------------------ | ----------------------------------------- |
| _TODO_                                     | _TODO_                                    |

## 5. Revision triggers

| Trigger | What to check |
| ------- | ------------- |
| _TODO_  | _TODO_        |
