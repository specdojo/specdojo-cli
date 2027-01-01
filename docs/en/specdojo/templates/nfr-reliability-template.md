---
specdojo:
  id: specdojo:nfr-reliability-template
  type: template
  status: draft
  rulebook: specdojo:nfr-reliability-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:nfr-reliability-rulebook
      part_of:
        - nfr-index
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: fbf39fafa1a0af03a20fe7a5602b97be5ddc4d55eeaf5cdfa039de8e6978f296
    date: "2027-01-02"
---

# _DELIVERABLE_NAME_

<!-- Write roles as Role codes, and do not write names of individuals. Add `_UNDECIDED_` to values that are not decided, and `_ASSUMPTION_` to provisional values without a basis, with who decides and when. -->

## 1. Overview (target and purpose)

_TODO_: Based on the following overview, write the target business operations and the purpose of defining reliability, in 1 to 3 lines: _DELIVERABLE_OVERVIEW_

If the requirements are not met, the following business impact occurs.

- _BUSINESS_IMPACT_

The strictness of the criterion values is decided from this business impact and the following document: _CRITERION_BASIS_LINK_

How much stopping is allowed and by when to recover are defined in `nfr-availability`, and missing and duplicate records among those that remain in `nfr-integrity`; this document does not cover them.

## 2. Scope of application and premises

The following table defines what the requirements cover and what they exclude.

<!-- Add a row for each condition that changes how things are counted. Make the numerator and denominator of ratio indicators follow from this table. -->

| Category                                 | Condition                                        | Handling in the aggregation of the failure rate and success rate |
| ---------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------- |
| Target processing                        | _TARGET_PROCESSING_                              | Included in the denominator                                      |
| Processing out of scope                  | _EXCLUDED_PROCESSING_                            | Not included. _EXCLUSION_REASON_                                 |
| Target hours                             | _TARGET_HOURS_                                   | Included                                                         |
| During a planned stop                    | _PLANNED_STOP_HOURS_                             | Not included                                                     |
| While the system is stopped              | The time counted as a stop in `nfr-availability` | Not included. Handled in `nfr-availability`                      |
| Cancellation of an operation by the user | _USER_CANCELLATION_CONDITION_                    | _COUNTING_RULE_                                                  |

- Technical premises: _TECHNICAL_PREMISES_

## 3. List of reliability requirements

<!-- Put one indicator in each row, and add a row for each requirement. Write ratios as the formula “numerator ÷ denominator (aggregation period)”, and write in “Notes” how a period with a denominator of 0 is handled. Write criteria with a number, a unit, and a direction of comparison. Do not write settings such as the number of retries. For a requirement whose criterion is undecided, write in “Notes” how it is assessed until it is decided. Do not reuse the ID of a retired requirement. -->

| Requirement ID | Content               | Indicator               | Criterion             | Notes               |
| -------------- | --------------------- | ----------------------- | --------------------- | ------------------- |
| `nfr-rel-001`  | _REQUIREMENT_CONTENT_ | _INDICATOR_AND_FORMULA_ | _CRITERION_WITH_UNIT_ | _REQUIREMENT_NOTES_ |

## 4. Measurement and verification methods

The following table shows the measurement method, assessment timing, judging role, and verification destination of each requirement. Pass or fail is decided by the criteria in “List of reliability requirements”.

<!-- Add a row for each requirement ID, and do not copy the criterion values. Choose “Method” from monitoring, test, and review, and make at least one of them a test. The one who judges is the Role code of a person; do not write an agent. -->

| Requirement ID | Method              | How it is measured   | Assessment timing   | Role code of who judges | Verification destination   |
| -------------- | ------------------- | -------------------- | ------------------- | ----------------------- | -------------------------- |
| `nfr-rel-001`  | _VERIFICATION_TYPE_ | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _ASSESSOR_ROLE_         | _VERIFICATION_DESTINATION_ |

- Where to record a missed criterion or a serious failure: _FAILURE_RECORD_DESTINATION_
- What triggers a revision of the requirements and criteria: _CRITERION_REVIEW_TRIGGER_

## 5. Links to related documents

When a criterion value is changed, revise the acceptance criteria, contracts and tests, operations policy, and operations procedure in the following table.

<!-- Include the requirement IDs in “Purpose”. For a document that does not exist yet, use code notation instead of a link. Keep the acceptance criteria only when they are set, and the decision record only when there is a decision. -->

| Type                        | Document ID             | Purpose                                                                                              |
| --------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------- |
| Contracts and tests         | _CBT_CONTRACTS_LINK_    | The “Quality of service” rows of _TARGET_REQUIREMENT_IDS_ and their tests                            |
| Entry point to all the NFRs | _NFR_INDEX_LINK_        | The position relative to the other non-functional requirements                                       |
| Availability                | _NFR_AVAILABILITY_LINK_ | Allowed stops and RTO/RPO. The recovery objectives of failures that automatic recovery cannot handle |
| Integrity                   | _NFR_INTEGRITY_LINK_    | Missing and duplicate records among those that remain                                                |
| Acceptance criteria         | _SAC_LINK_              | The pass/fail assessment of _TARGET_REQUIREMENT_IDS_                                                 |
| Operations policy           | _OPD_LINK_              | _REFERENCE_PURPOSE_                                                                                  |
| Operations procedure        | _OPR_LINK_              | _REFERENCE_PURPOSE_                                                                                  |
| Decision record             | _DECISION_RECORD_       | The decisions on the criterion values and exclusion conditions of _TARGET_REQUIREMENT_IDS_           |
