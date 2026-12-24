---
specdojo:
  id: specdojo:pjr-question-template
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
      item_type: question
      item_status: open
      priority: medium
  translated_from:
    locale: ja
    source_hash: 0696f688b79e22a5a8747284ffc55048b8d8b3b26d4b244ebe3845797949c6ca
    date: "2026-12-23"
---

# _PJR-XXXX_ _QUESTION_TITLE_

## 1. Matters to confirm

_TODO_: Describe the open question to confirm, at a level of detail at which the respondent can decide.

## 2. Inputs

<!-- Record the premises, constraints, and delegated scope obtained in a dialogue. Keep them separate from the conditions for judging completion or an answer. -->

-

## 3. Background

_TODO_: Describe the background that made this confirmation necessary, the premises, and the constraints.

## 4. Candidate answers

| Candidate | Content | Benefits | Concerns |
| --------- | ------- | -------- | -------- |
| A         | _TODO_  | _TODO_   | _TODO_   |

## 5. Answer and conclusion

_TODO_: Describe the answer or the policy that was adopted. If not answered, write `-`.

## 6. Approval

| Item            | Content |
| --------------- | ------- |
| Respondent      | _TODO_  |
| Answer date     | _TODO_  |
| Approval method | _TODO_  |
| Evidence        | _TODO_  |

- By default, use `commit` as the approval method (`register close` moves the item to `decided`).
- When the answer involves an irreversible or high-risk change or a breaking change to the framework schema, approve it by the `PR` method, and write the PR URL and the merge SHA in the evidence.

## 7. Related documents

- _TODO_: Write the basis, the affected documents, and where follow-up is tracked in the form `[[doc-id]]`.
