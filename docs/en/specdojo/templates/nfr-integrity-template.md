---
specdojo:
  id: specdojo:nfr-integrity-template
  type: template
  status: draft
  rulebook: specdojo:nfr-integrity-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:nfr-integrity-rulebook
      part_of:
        - nfr-index
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: 7a22d13f8fb0c7f6f1e5164e40da60dbf8c638a33839257cfd2f241baf2f1a81
    date: "2027-01-02"
---

# _DELIVERABLE_NAME_

<!-- Write roles as Role codes, and do not write names of individuals. Add `_UNDECIDED_` to values that are not decided, and `_ASSUMPTION_` to provisional values without a basis, with who decides and when. -->

## 1. Overview (target and purpose)

_TODO_: Based on the following overview, write the business data whose accuracy is ensured and the purpose, in 1 to 3 lines: _DELIVERABLE_OVERVIEW_

- Criterion for selecting the important records: _IMPORTANT_RECORD_SELECTION_CRITERION_

If the requirements are not met, the following business impact occurs.

<!-- Add a row for each important record. Put at least one corresponding requirement in every row. -->

| Target                  | Business impact when integrity is lost | Corresponding requirements |
| ----------------------- | -------------------------------------- | -------------------------- |
| _IMPORTANT_RECORD_NAME_ | _BUSINESS_IMPACT_                      | _TARGET_REQUIREMENT_IDS_   |

## 2. Scope of application and premises

- Target data: _TARGET_DATA_
- Exclusion conditions: _EXCLUSION_CONDITIONS_
- Items kept in the audit trail: _AUDIT_TRAIL_ITEMS_
- Retention period of the audit trail and its basis: _RETENTION_PERIOD_AND_BASIS_

Authentication, authorization, and the audit of access are defined in `nfr-security-safety`, and this document defines that changes to records are kept in the history without omission, and that changes made without going through the history can be detected.

The following table shows the pairs of data that are kept consistent (consistency boundaries).

<!-- Add a row for each pair of data. Write what matches what, and in which unit (for each product, for each customer, and so on). -->

| Consistency boundary          | What is made to match |
| ----------------------------- | --------------------- |
| _DATA_NAME_A_ ↔ _DATA_NAME_B_ | _CONSISTENCY_RULE_    |

## 3. List of integrity requirements

<!-- Put one indicator in each row, and add a row for each requirement. Always keep the 3 rows for consistency, the audit trail, and the detection of tampering. For a ratio, define the numerator and denominator in “Notes”, and also write how a period with a denominator of 0 is handled. Write criteria with a number, a unit, and an aggregation period, and do not write means of implementation such as a signature method. For a requirement whose criterion is undecided, write in “Notes” how it is assessed until it is decided. Do not reuse the ID of a retired requirement. -->

| Requirement ID | Content               | Indicator                               | Criterion               | Notes               |
| -------------- | --------------------- | --------------------------------------- | ----------------------- | ------------------- |
| `nfr-int-001`  | _REQUIREMENT_CONTENT_ | Number of consistency violations        | _CRITERION_WITH_PERIOD_ | _REQUIREMENT_NOTES_ |
| `nfr-int-002`  | _REQUIREMENT_CONTENT_ | Missing rate of the audit trail         | _CRITERION_WITH_PERIOD_ | _REQUIREMENT_NOTES_ |
| `nfr-int-003`  | _REQUIREMENT_CONTENT_ | Number of undetected cases of tampering | _CRITERION_WITH_PERIOD_ | _REQUIREMENT_NOTES_ |

## 4. Measurement and verification methods

_TODO_: Write the records reconciled in the consistency check, and the range that is reconciled (that day only, or all past records).

The following table shows the means of measurement and assessment timing of each requirement, and the condition that passes when it is met. The criterion values follow “List of integrity requirements”.

<!-- Add a row for each requirement ID. Choose the means of measurement from a consistency check, an audit review, and a test. Judge at least one case of detecting tampering with a test, and show the row of `cbt-contracts`. The one who judges is the Role code of a person; do not write a job title or an agent. -->

| Requirement ID | Means of measurement | Assessment timing   | Pass/fail condition | Role code of who judges |
| -------------- | -------------------- | ------------------- | ------------------- | ----------------------- |
| `nfr-int-001`  | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _PASS_CONDITION_    | _ASSESSOR_ROLE_         |
| `nfr-int-002`  | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _PASS_CONDITION_    | _ASSESSOR_ROLE_         |
| `nfr-int-003`  | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _PASS_CONDITION_    | _ASSESSOR_ROLE_         |

- Where to record a missed criterion or suspected tampering: _FAILURE_RECORD_DESTINATION_
- What triggers a revision of the requirements and criteria: _CRITERION_REVIEW_TRIGGER_

## 5. Links to related documents

When a criterion value is changed, revise the contracts and tests, acceptance criteria, operations policy, and operations procedure in the following table.

<!-- Include the requirement IDs in “What to check”. For a document that does not exist yet, use code notation instead of a link. Keep the acceptance criteria only when they are set, and the decision record only when there is a decision. -->

| Document                                                        | What to check                                                                              | Required / optional |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------- |
| Contracts and tests: _CBT_CONTRACTS_LINK_                       | The “Quality of service” rows of _TARGET_REQUIREMENT_IDS_ and their tests                  | Required            |
| Entry point to all the NFRs: _NFR_INDEX_LINK_                   | The position relative to the other non-functional requirements                             | Required            |
| Security and safety: _NFR_SECURITY_SAFETY_LINK_                 | The restriction of who can operate on the records, and the audit of access                 | Required            |
| Acceptance criteria: _SAC_LINK_                                 | The pass/fail assessment of _TARGET_REQUIREMENT_IDS_                                       | Required            |
| Operations policy and operations procedure: _OPD_AND_OPR_LINKS_ | Running the consistency check, and storing the audit trail                                 | Required            |
| Decision record: _DECISION_RECORD_                              | The decisions on the criterion values and exclusion conditions of _TARGET_REQUIREMENT_IDS_ | Optional            |
