---
specdojo:
  id: specdojo:nfr-maintainability-template
  type: template
  status: draft
  rulebook: specdojo:nfr-maintainability-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:nfr-maintainability-rulebook
      part_of:
        - nfr-index
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: 6f137fba07d15e6ad017e1d19a656a48cd3ef02d31f840322cc9d506daf63f42
    date: "2027-01-02"
---

# _DELIVERABLE_NAME_

<!-- Write roles as Role codes, and do not write names of individuals. Add `_UNDECIDED_` to values that are not decided, and `_ASSUMPTION_` to provisional values without a basis, with who decides and when. -->

## 1. Overview (target and purpose)

_TODO_: Based on the following overview, write the changes and failure responses whose efficiency is ensured, and the project objective they serve, in 1 to 3 lines: _DELIVERABLE_OVERVIEW_

If the requirements are not met, the following business impact occurs.

- _BUSINESS_IMPACT_

The strictness of the criterion values is decided from this business impact and the following document: _CRITERION_BASIS_LINK_

## 2. Scope of application and premises

| Item                                    | Content                                                                                             |
| --------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Target system                           | _TARGET_SYSTEM_                                                                                     |
| Target maintenance work                 | _TARGET_MAINTENANCE_WORK_                                                                           |
| Target hours                            | _TARGET_HOURS_                                                                                      |
| Roles in charge of maintenance work     | _MAINTENANCE_ROLES_                                                                                 |
| Records that measurement is premised on | _MEASUREMENT_RECORDS_                                                                               |
| Out of scope                            | Allowed stops and RTO/RPO (`nfr-availability`), processing time (`nfr-performance`), _OUT_OF_SCOPE_ |

<!-- Write “Roles in charge of maintenance work” separately for isolating the cause, correcting, and rolling back. In “Records that measurement is premised on”, write in which record the times of detection, completion of isolation, resumption, and the request and application of a change are kept. -->

## 3. List of maintainability requirements

<!-- Put one indicator in each row, and add a row for each requirement. Always keep the 3 rows for isolation, rollback, and the application of minor changes, and do not leave their criteria undecided. In the criterion, write the threshold together with the aggregation method (maximum, average, percentile) and the aggregation period. For another requirement whose criterion is undecided, write in “Notes” how it is assessed until it is decided. Do not reuse the ID of a retired requirement. -->

| Requirement ID | Content               | Indicator            | Criterion                    | Notes               |
| -------------- | --------------------- | -------------------- | ---------------------------- | ------------------- |
| `nfr-mnt-001`  | _REQUIREMENT_CONTENT_ | First isolation time | _CRITERION_WITH_AGGREGATION_ | _REQUIREMENT_NOTES_ |
| `nfr-mnt-002`  | _REQUIREMENT_CONTENT_ | Rollback time        | _CRITERION_WITH_AGGREGATION_ | _REQUIREMENT_NOTES_ |
| `nfr-mnt-003`  | _REQUIREMENT_CONTENT_ | Change lead time     | _CRITERION_WITH_AGGREGATION_ | _REQUIREMENT_NOTES_ |

## 4. Measurement and verification methods

The following table shows the measurement method, assessment timing, and who judges each requirement. Pass or fail is decided by the criteria in “List of maintainability requirements”.

<!-- Add a row for each requirement ID, and do not copy the criterion values. In the measurement method, write which time in which record is used for the start and end points. The one who judges is the Role code of a person; do not write a job title or an agent. -->

| Requirement ID | Measurement method   | Assessment timing   | Judged by       |
| -------------- | -------------------- | ------------------- | --------------- |
| `nfr-mnt-001`  | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _ASSESSOR_ROLE_ |
| `nfr-mnt-002`  | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _ASSESSOR_ROLE_ |
| `nfr-mnt-003`  | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _ASSESSOR_ROLE_ |

- Where to record a missed criterion: _FAILURE_RECORD_DESTINATION_
- What triggers a revision of the requirements and criteria: _CRITERION_REVIEW_TRIGGER_

When a threshold or measurement method is changed, keep the decision in a `decision` item in the register, and correct the documents in “Links to related documents” at the same time.

## 5. Links to related documents

The following table shows the documents that refer to the thresholds of this document, and the documents that hold the premises of the thresholds.

<!-- Include the requirement IDs in “Purpose”. For a document that does not exist yet, use code notation instead of a link. -->

| Type                        | Document ID             | Purpose                                                                                             |
| --------------------------- | ----------------------- | --------------------------------------------------------------------------------------------------- |
| Contracts and tests         | _CBT_CONTRACTS_LINK_    | The “Quality of service” rows of _TARGET_REQUIREMENT_IDS_ and their tests, drills, and inspections  |
| Entry point to all the NFRs | _NFR_INDEX_LINK_        | The position relative to the other non-functional requirements                                      |
| Availability                | _NFR_AVAILABILITY_LINK_ | The authoritative source of RTO/RPO. Check that the isolation and rollback times fit within the RTO |
| Acceptance criteria         | _SAC_LINK_              | The pass/fail assessment of _TARGET_REQUIREMENT_IDS_                                                |
| Operations policy           | _OPD_LINK_              | _REFERENCE_PURPOSE_                                                                                 |
| Operations procedure        | _OPR_LINK_              | _REFERENCE_PURPOSE_                                                                                 |
| Decision record             | _DECISION_RECORD_       | The decisions that set or revised the thresholds and measurement methods                            |
