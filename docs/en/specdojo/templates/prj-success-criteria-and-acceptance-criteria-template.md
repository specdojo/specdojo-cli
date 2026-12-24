---
specdojo:
  id: specdojo:prj-success-criteria-and-acceptance-criteria-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:prj-success-criteria-and-acceptance-criteria
      type: project
      status: draft
      rulebook: specdojo:prj-success-criteria-and-acceptance-criteria-rulebook
      based_on:
        - _PROJECT_ID_:prj-overview
        - _PROJECT_ID_:prj-scope
      supersedes: []
  translated_from:
    locale: ja
    source_hash: e0da0673b1829f6bea0fc3e81053b4a9e917e5e94d4e3cebff790577b93170da
    date: "2026-12-23"
---

# Success Criteria and Acceptance Criteria: _PROJECT_NAME_

## 1. Assessment target and scope of application

_TODO_: Describe the assessment target, what is out of scope, the IDs of the acceptance criteria required for initial acceptance, and the IDs of the success criteria assessed after operation starts. If there are acceptance criteria not included in initial acceptance, add their IDs, their assessment timing, and the reason why provision may start without assessing them.

| Business value ID | Business value   | Main assessment stage |
| ----------------- | ---------------- | --------------------- |
| _BV_ID_           | _BUSINESS_VALUE_ | _DECISION_STAGE_      |

## 2. Success criteria

| ID      | Corresponding business value | Condition           | Assessment criterion | Measurement method   | Assessment timing | Verifier        |
| ------- | ---------------------------- | ------------------- | -------------------- | -------------------- | ----------------- | --------------- |
| _SC_ID_ | _BV_ID_                      | _SUCCESS_CONDITION_ | _PASSING_CRITERIA_   | _MEASUREMENT_METHOD_ | _DECISION_TIMING_ | _VERIFIER_ROLE_ |

## 3. Acceptance criteria

| ID      | Corresponding business value | Type              | Condition              | Pass criteria      | Evidence   | Verifier        | Approver        |
| ------- | ---------------------------- | ----------------- | ---------------------- | ------------------ | ---------- | --------------- | --------------- |
| _AC_ID_ | _BV_ID_                      | _ACCEPTANCE_TYPE_ | _ACCEPTANCE_CONDITION_ | _PASSING_CRITERIA_ | _EVIDENCE_ | _VERIFIER_ROLE_ | _APPROVER_ROLE_ |

## 4. Assessment procedure and evidence

_TODO_: Describe where the evidence is stored and the range in which it is published.

1. _TODO_: Describe the order of checking, the verifier, and the assessment timing for each condition ID.
2. _TODO_: Describe the procedure for comparing the evidence with the pass criteria and recording the result.
3. _TODO_: Describe the corrective action after a rejection, the condition IDs to recheck, and the reassessment timing.
4. _TODO_: Describe the procedure by which the approver decides on acceptance and records it.
5. _TODO_: Describe the procedure for assessing, at their assessment timing, the acceptance criteria not included in initial acceptance and the success criteria after operation starts, and for recording the results.

## 5. Exception conditions and unresolved matters

| Open question | Impact on the assessment | Interim handling    |
| ------------- | ------------------------ | ------------------- |
| _ISSUE_       | _AFFECTED_CONDITIONS_    | _UNDECIDED_: _TODO_ |
