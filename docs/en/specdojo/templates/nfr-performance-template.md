---
specdojo:
  id: specdojo:nfr-performance-template
  type: template
  status: draft
  rulebook: specdojo:nfr-performance-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:nfr-performance-rulebook
      part_of:
        - nfr-index
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: b75910ea973a4f4f9e7319052b4c207f2c537f3c467989f0f6f887d9bec15b5d
    date: "2027-01-02"
---

# _DELIVERABLE_NAME_

<!-- Write roles as Role codes, and do not write names of individuals. Add `_UNDECIDED_` to values that are not decided, and `_ASSUMPTION_` to provisional values without a basis, with who decides and when. -->

## 1. Overview (target and purpose)

_TODO_: Based on the following overview, write the target processing and the purpose of defining performance, in 1 to 3 lines: _DELIVERABLE_OVERVIEW_

If the processing is delayed, the following business impact occurs.

- _BUSINESS_IMPACT_

The strictness of the criterion values is decided from this business impact and the following document: _CRITERION_BASIS_LINK_

## 2. Scope of application and load conditions

The following table defines the load conditions and their basis.

<!-- Add a row for each period with a different load. In “Number processed”, also write the unit of time (1 second, 1 hour, and so on). In “Basis”, write the document of the results or plan. -->

| Category    | Hours        | Number of concurrent operations | Number processed            | Amount of data | Basis        |
| ----------- | ------------ | ------------------------------- | --------------------------- | -------------- | ------------ |
| Peak time   | _LOAD_HOURS_ | _CONCURRENT_OPERATIONS_         | _PROCESSING_COUNT_PER_TIME_ | _DATA_VOLUME_  | _LOAD_BASIS_ |
| Normal time | _LOAD_HOURS_ | _CONCURRENT_OPERATIONS_         | _PROCESSING_COUNT_PER_TIME_ | _DATA_VOLUME_  | _LOAD_BASIS_ |

- Start and end points of the response time: _RESPONSE_TIME_START_AND_END_
- Handling of delays of external dependencies: _EXTERNAL_DELAY_HANDLING_

<!-- In “Handling of delays of external dependencies”, write for each external service whether its delay is included in or excluded from the measurement. -->

## 3. List of performance requirements

<!-- Put one indicator in each row, and add a row for each requirement. Write response times with a percentile such as P95 or P99, not an average. Write criteria with a number, a unit, and a direction of comparison (or more, within). In “Notes”, write the load condition to apply (peak time or normal time). For a requirement whose criterion is undecided, also write how it is assessed until it is decided. Do not reuse the ID of a retired requirement. -->

| Requirement ID | Content               | Indicator           | Criterion             | Notes                      |
| -------------- | --------------------- | ------------------- | --------------------- | -------------------------- |
| `nfr-perf-001` | _REQUIREMENT_CONTENT_ | Response time (P95) | _CRITERION_WITH_UNIT_ | _LOAD_CONDITION_AND_NOTES_ |
| `nfr-perf-002` | _REQUIREMENT_CONTENT_ | Number processed    | _CRITERION_WITH_UNIT_ | _LOAD_CONDITION_AND_NOTES_ |

## 4. Measurement and verification methods

The following table shows the measurement method, measurement conditions, and assessment timing of each requirement, and the condition that passes when it is met. The criterion values follow “List of performance requirements”.

<!-- Add a row for each requirement ID. In “Measurement environment and conditions”, write whether it is equivalent to production, whether external dependencies are stubbed, the measurement time, and the number of trials. In “Pass criterion”, write whether all trials, the worst trial, or a percentile decides when it is measured multiple times, and write “within the criterion” without copying the criterion value. -->

| Requirement ID | Measurement method   | Measurement environment and conditions   | Assessment timing   | Pass criterion   |
| -------------- | -------------------- | ---------------------------------------- | ------------------- | ---------------- |
| `nfr-perf-001` | _MEASUREMENT_METHOD_ | _MEASUREMENT_ENVIRONMENT_AND_CONDITIONS_ | _ASSESSMENT_TIMING_ | _PASS_CONDITION_ |
| `nfr-perf-002` | _MEASUREMENT_METHOD_ | _MEASUREMENT_ENVIRONMENT_AND_CONDITIONS_ | _ASSESSMENT_TIMING_ | _PASS_CONDITION_ |

- Where to record a missed criterion: _FAILURE_RECORD_DESTINATION_
- What triggers a revision of the requirements and criteria: _CRITERION_REVIEW_TRIGGER_

## 5. Links to related documents

When a criterion value or load condition is changed, revise the acceptance criteria, contracts and tests, and operations monitoring in the following table.

<!-- Include the requirement IDs in “Purpose”. For a document that does not exist yet, use code notation instead of a link. Keep the acceptance criteria only when they are set, and the decision record only when there is a decision. -->

| Type                        | Document ID          | Purpose                                                                                                      |
| --------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------ |
| Contracts and tests         | _CBT_CONTRACTS_LINK_ | The “Quality of service” rows of _TARGET_REQUIREMENT_IDS_ and their tests                                    |
| Entry point to all the NFRs | _NFR_INDEX_LINK_     | The position relative to the other non-functional requirements                                               |
| Acceptance criteria         | _SAC_LINK_           | The pass/fail assessment of _TARGET_REQUIREMENT_IDS_                                                         |
| Operations monitoring       | _OPD_LINK_           | The monitoring thresholds of _TARGET_REQUIREMENT_IDS_ during operation                                       |
| Decision record             | _DECISION_RECORD_    | The decisions on the criterion values, load conditions, and means of measurement of _TARGET_REQUIREMENT_IDS_ |

## 6. Unresolved matters

<!-- Add a row for each load condition, criterion value, and means of measurement that is not decided. If there are none, delete this section. Include who decides and when in the text of “Interim handling”, and do not add columns. -->

| Open question                   | Interim handling   | Requirement IDs to correct when it is decided |
| ------------------------------- | ------------------ | --------------------------------------------- |
| _UNDECIDED_: _UNDECIDED_MATTER_ | _INTERIM_HANDLING_ | _TARGET_REQUIREMENT_IDS_                      |
