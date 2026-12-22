---
specdojo:
  id: specdojo:pjr-risk-template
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
      item_type: risk
      item_status: open
      priority: medium
  translated_from:
    locale: ja
    source_hash: 3d7f4e58ecaf303f9a176b9fdff9f5696e19a6c95cbee6083607ed556d8fb605
    date: "2026-12-23"
---

# _PJR-XXXX_ _RISK_TITLE_

## 1. Risk

_TODO_: Describe the uncertain event that may occur in the future, and its causes.

## 2. Inputs

<!-- Record the premises, constraints, and delegated scope obtained in a dialogue. Keep them separate from the conditions for judging completion or an answer. -->

-

## 3. Impact assessment

| Item            | Assessment          |
| --------------- | ------------------- |
| Probability     | high / medium / low |
| Severity        | high / medium / low |
| Range of impact | _TODO_              |
| Signs           | _TODO_              |

## 4. Response

| Item              | Content                              |
| ----------------- | ------------------------------------ |
| Policy            | Avoid / Mitigate / Transfer / Accept |
| Measures          | _TODO_                               |
| Trigger           | _TODO_                               |
| Where to escalate | _TODO_                               |

## 5. Monitoring

_TODO_: Describe the monitoring cycle, how to check, and the conditions for updating the status.

## 6. Related documents

- _TODO_: Write the basis, the affected documents, and where follow-up is tracked in the form `[[doc-id]]`.
