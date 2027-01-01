---
specdojo:
  id: specdojo:nfr-availability-template
  type: template
  status: draft
  rulebook: specdojo:nfr-availability-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:nfr-availability-rulebook
      part_of:
        - nfr-index
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: 89bc8b6cb071fb8701d7607a7cdb52014f577016023c9b2c36c4c0183540b86b
    date: "2027-01-02"
---

# _DELIVERABLE_NAME_

<!-- Write roles as Role codes, and do not write names of individuals. Add `_UNDECIDED_` to values that are not decided, and `_ASSUMPTION_` to provisional values without a basis, with who decides and when. -->

## 1. Overview (target and purpose)

_TODO_: Based on the following overview, write the target business operations and the purpose of defining availability, in 1 to 3 lines: _DELIVERABLE_OVERVIEW_

If the requirements are not met, the following business impact occurs.

- _BUSINESS_IMPACT_

The strictness of the criterion values is decided from this business impact and the following document: _CRITERION_BASIS_LINK_

- Role that decides on recovery in a failure: _RECOVERY_DECIDER_ROLE_

## 2. Scope of application and exclusion conditions

The following table defines under which conditions a stop is covered by the requirements.

<!-- Add a row for each cause of a stop. Use one row for each external service, and write its SLA. If the SLA is below the criterion, also write it in “Unresolved matters”. -->

| Category                        | Condition                            | Handling in the calculation of the operating rate |
| ------------------------------- | ------------------------------------ | ------------------------------------------------- |
| Target hours                    | _TARGET_HOURS_                       | Included in the target time                       |
| Hours out of scope              | _EXCLUDED_HOURS_                     | Not included in the target time                   |
| Planned stop                    | _PLANNED_STOP_HOURS_                 | _COUNTING_RULE_                                   |
| Stop of _EXTERNAL_SERVICE_NAME_ | _EXTERNAL_SERVICE_SLA_AND_CONDITION_ | _COUNTING_RULE_                                   |

## 3. List of availability requirements

<!-- Put one indicator in each row, and add a row for each requirement. Always include the operating rate, RTO, and RPO. Write criteria with a number, a unit, and a direction of comparison (or more, within). For a requirement whose criterion is undecided, also write how it is assessed until it is decided. In “Technical premises”, write the redundancy, backup, and monitoring that support the criterion, and the design document or decision record. Do not reuse the ID of a retired requirement. -->

| Requirement ID | Scope               | Indicator                      | Criterion             | Basis and business impact | Technical premises   |
| -------------- | ------------------- | ------------------------------ | --------------------- | ------------------------- | -------------------- |
| `nfr-avl-001`  | _REQUIREMENT_SCOPE_ | Monthly operating rate         | _CRITERION_WITH_UNIT_ | _BASIS_AND_IMPACT_        | _TECHNICAL_PREMISES_ |
| `nfr-avl-002`  | _REQUIREMENT_SCOPE_ | Recovery time objective (RTO)  | _CRITERION_WITH_UNIT_ | _BASIS_AND_IMPACT_        | _TECHNICAL_PREMISES_ |
| `nfr-avl-003`  | _REQUIREMENT_SCOPE_ | Recovery point objective (RPO) | _CRITERION_WITH_UNIT_ | _BASIS_AND_IMPACT_        | _TECHNICAL_PREMISES_ |

## 4. Measurement and verification methods

The following table shows the measurement method and assessment timing of each requirement. Pass or fail is decided by the criteria in “List of availability requirements”.

<!-- Add a row for each requirement ID, and do not copy the criterion values. For the start and end points, write specifically which time in which record is used. For a value that cannot be measured before acceptance, also write what is checked in a drill or test. -->

| Requirement ID | Method of calculation and measurement                                                                          | Measurement period   | Assessment timing   | Where to record      |
| -------------- | -------------------------------------------------------------------------------------------------------------- | -------------------- | ------------------- | -------------------- |
| `nfr-avl-001`  | Operating rate = (target time − stop time) ÷ target time. How the stop time is measured: _MEASUREMENT_METHOD_  | _MEASUREMENT_PERIOD_ | _ASSESSMENT_TIMING_ | _MEASUREMENT_RECORD_ |
| `nfr-avl-002`  | Start point (detection of the failure): _RTO_START_POINT_. End point (resumption of business): _RTO_END_POINT_ | _MEASUREMENT_PERIOD_ | _ASSESSMENT_TIMING_ | _MEASUREMENT_RECORD_ |
| `nfr-avl-003`  | How to check the range going back from the start point (the time the failure occurred): _MEASUREMENT_METHOD_   | _MEASUREMENT_PERIOD_ | _ASSESSMENT_TIMING_ | _MEASUREMENT_RECORD_ |

- Where to record a missed criterion: _FAILURE_RECORD_DESTINATION_
- What triggers a revision of the requirements and criteria: _CRITERION_REVIEW_TRIGGER_

## 5. Links to related documents

When a criterion value is changed, revise the acceptance criteria, contracts and tests, and operations procedure in the following table.

<!-- Include the requirement IDs in “Purpose”. For a document that does not exist yet, use code notation instead of a link. Keep the decision record only when there is a decision. -->

| Type                        | Document ID          | Purpose                                                                                  |
| --------------------------- | -------------------- | ---------------------------------------------------------------------------------------- |
| Contracts and tests         | _CBT_CONTRACTS_LINK_ | The “Quality of service” rows of _TARGET_REQUIREMENT_IDS_ and their tests                |
| Entry point to all the NFRs | _NFR_INDEX_LINK_     | The position relative to the other non-functional requirements                           |
| Acceptance criteria         | _SAC_LINK_           | The pass/fail assessment of _TARGET_REQUIREMENT_IDS_                                     |
| Operations policy           | _OPD_LINK_           | _REFERENCE_PURPOSE_                                                                      |
| Operations procedure        | _OPR_LINK_           | The recovery procedure of _TARGET_REQUIREMENT_IDS_                                       |
| Decision record             | _DECISION_RECORD_    | The decisions on the criterion values and technical premises of _TARGET_REQUIREMENT_IDS_ |

## 6. Unresolved matters

<!-- Add a row for each criterion value, external SLA, and technical premise that is not decided. If there are none, delete this section. Include who decides and when in the text of “Interim handling”, and do not add columns. -->

| Open question                   | Interim handling   | Requirement IDs to correct when it is decided |
| ------------------------------- | ------------------ | --------------------------------------------- |
| _UNDECIDED_: _UNDECIDED_MATTER_ | _INTERIM_HANDLING_ | _TARGET_REQUIREMENT_IDS_                      |
