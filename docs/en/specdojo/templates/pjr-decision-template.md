---
specdojo:
  id: specdojo:pjr-decision-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _PJR_DOCUMENT_ID_
      type: project
      status: draft
      rulebook: specdojo:pjr-rulebook
      part_of:
        - _PROJECT_ID_:pjr-index
      item_type: decision
      item_status: open
      priority: medium
  translated_from:
    locale: ja
    source_hash: 6afbcaca2eee52ed95e7508a69d0bdf01e056a347a88a4640a588624e625473e
    date: "2026-12-23"
---

# _PJR-XXXX_ _DECISION_TITLE_

## 1. Background

_TODO_: Describe the background that made the decision necessary, the constraints, and the decision deadline.

## 2. Options considered

| Option | Content | Benefits | Concerns |
| ------ | ------- | -------- | -------- |
| A      | _TODO_  | _TODO_   | _TODO_   |

## 3. Decision

_TODO_: Describe clearly what was adopted.

## 4. Rationale for adoption

- _TODO_: Describe the basis for the decision.

## 5. Approval

| Item            | Content |
| --------------- | ------- |
| Decision maker  | _TODO_  |
| Decision date   | _TODO_  |
| Approval method | _TODO_  |
| Evidence        | _TODO_  |

- Write `commit` or `PR` as the approval method. For `PR`, write the PR URL and the merge SHA in the evidence as body text.
- Approve a decision by the `PR` method when it is irreversible, high-risk, or a breaking change to the framework schema.

## 6. Impact and follow-up

| Item                       | Content |
| -------------------------- | ------- |
| Range of impact            | _TODO_  |
| Necessary response         | _TODO_  |
| Where follow-up is tracked | _TODO_  |

## 7. Related documents

- _TODO_: Write the basis, the affected documents, and where follow-up is tracked in the form `[[doc-id]]`.
