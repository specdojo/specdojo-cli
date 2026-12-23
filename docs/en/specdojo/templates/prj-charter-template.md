---
specdojo:
  id: specdojo:prj-charter-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:prj-charter
      type: project
      status: draft
      rulebook: specdojo:prj-charter-rulebook
      based_on:
        - _PROJECT_ID_:prj-overview
        - _PROJECT_ID_:prj-stakeholder-register
      supersedes: []
  translated_from:
    locale: ja
    source_hash: 0bfe77529307897b0fce358d000fe322b8c296c2856084b71d223160591d239c
    date: "2026-12-24"
---

# Project Charter: _PROJECT_NAME_

_TODO_: Describe in two or three sentences that this is a record of the authorization to initiate and the delegation of authority, and what is not approved.

## 1. What is authorized

| Item                        | Content                |
| --------------------------- | ---------------------- |
| Project name                | _PROJECT_NAME_         |
| Project ID                  | `_PROJECT_ID_`         |
| What is authorized          | _AUTHORIZED_SCOPE_     |
| What is not authorized      | _NOT_AUTHORIZED_SCOPE_ |
| Direct basis                | _BASIS_DOCUMENTS_      |
| Accountability for approval | _APPROVER_ROLE_        |

<!-- Only when the approval has a condition, add the row “Authorization condition” at the end of the table and write the condition. When it has no condition, do not place the row. -->

## 2. Project purpose

_TODO_: Summarize in one or two sentences the purpose needed for the authorization decision.

| Viewpoint         | Expected benefit to check in the authorization decision |
| ----------------- | ------------------------------------------------------- |
| _VALUE_VIEWPOINT_ | _EXPECTED_EFFECT_                                       |
| _VALUE_VIEWPOINT_ | _EXPECTED_EFFECT_                                       |

For the viewpoints for judging success and the acceptance criteria, `prj-success-criteria-and-acceptance-criteria` is authoritative.

## 3. High-level scope

| Category     | Content             | Where it is detailed |
| ------------ | ------------------- | -------------------- |
| In scope     | _IN_SCOPE_ITEM_     | `prj-scope`          |
| In scope     | _IN_SCOPE_ITEM_     | `prj-scope`          |
| Out of scope | _OUT_OF_SCOPE_ITEM_ | `prj-scope`          |
| Undecided    | _UNDECIDED_ITEM_    | Unresolved matters   |

_TODO_: When AI Agents are used, describe the activities they support and the range delegated to them.

For the set of deliverables and the list of documents to be created or detailed after the charter is approved, the deliverable catalog (`dct-index`) is authoritative.

## 4. Initial stakeholders

| ID                      | Stakeholder        | Involvement category  | Corresponding role code | Main responsibility in the authorization decision |
| ----------------------- | ------------------ | --------------------- | ----------------------- | ------------------------------------------------- |
| `STH-_STAKEHOLDER_KEY_` | _STAKEHOLDER_NAME_ | _ENGAGEMENT_CATEGORY_ | _ROLE_CODE_OR_NONE_     | _RESPONSIBILITY_FOR_AUTHORIZATION_                |
| `STH-_STAKEHOLDER_KEY_` | _STAKEHOLDER_NAME_ | _ENGAGEMENT_CATEGORY_ | _ROLE_CODE_OR_NONE_     | _RESPONSIBILITY_FOR_AUTHORIZATION_                |

_TODO_: Describe the stakeholder register that is the authoritative source for the details.

## 5. Delegation of authority

| Item                      | Approving authority | Responsible party  | Party to consult | Evidence   |
| ------------------------- | ------------------- | ------------------ | ---------------- | ---------- |
| Authorization to initiate | _DECISION_OWNER_    | _ACCOUNTABLE_ROLE_ | _CONSULTED_ROLE_ | _EVIDENCE_ |
| Detailed planning         | _DECISION_OWNER_    | _ACCOUNTABLE_ROLE_ | _CONSULTED_ROLE_ | _EVIDENCE_ |
| Start of full execution   | _DECISION_OWNER_    | _ACCOUNTABLE_ROLE_ | _CONSULTED_ROLE_ | _EVIDENCE_ |

_TODO_: Describe the decisions reserved for the accountable approver (setting, deciding, or increasing the budget limit; whether to publish; the license policy; major scope changes; and the GO / Not GO decision).

## 6. Key premises and constraints

_TODO_: List only matters that directly bear on the authorization decision.

| Category   | Content                         | Where it is detailed                       |
| ---------- | ------------------------------- | ------------------------------------------ |
| Premise    | _ASSUMPTION_ITEM_               | `prj-assumptions-constraints-dependencies` |
| Constraint | _CONSTRAINT_ITEM_               | `prj-assumptions-constraints-dependencies` |
| Constraint | _BUDGET_BOUNDARY_OR_UNDECIDED_  | Unresolved matters                         |
| Constraint | _PUBLICATION_SUITABILITY_       | `prj-assumptions-constraints-dependencies` |
| Constraint | _HUMAN_DECISION_RESPONSIBILITY_ | `prj-assumptions-constraints-dependencies` |

## 7. GO / Not GO decision on starting full execution

| Decision viewpoint           | What to check         | Pass criteria    | Where to record     |
| ---------------------------- | --------------------- | ---------------- | ------------------- |
| Consistency with the purpose | _CONFIRMATION_DETAIL_ | _PASS_CONDITION_ | _EVIDENCE_LOCATION_ |
| Suitability for publication  | _CONFIRMATION_DETAIL_ | _PASS_CONDITION_ | _EVIDENCE_LOCATION_ |
| Budget limit                 | _CONFIRMATION_DETAIL_ | _PASS_CONDITION_ | _EVIDENCE_LOCATION_ |
| Team structure               | _CONFIRMATION_DETAIL_ | _PASS_CONDITION_ | _EVIDENCE_LOCATION_ |
| Quality                      | _CONFIRMATION_DETAIL_ | _PASS_CONDITION_ | _EVIDENCE_LOCATION_ |

## 8. Approval

| Approval date | Approver        | Approval target  | Evidence link |
| ------------- | --------------- | ---------------- | ------------- |
| _UNDECIDED_   | _APPROVER_ROLE_ | _APPROVAL_SCOPE_ | _UNDECIDED_   |

_TODO_: Describe the handling when it is not approved.

## 9. Unresolved matters

| Open question | Impact   | Interim handling   |
| ------------- | -------- | ------------------ |
| _OPEN_ITEM_   | _IMPACT_ | _INTERIM_HANDLING_ |
| _OPEN_ITEM_   | _IMPACT_ | _INTERIM_HANDLING_ |
