---
specdojo:
  id: specdojo:nfr-operations-template
  type: template
  status: draft
  rulebook: specdojo:nfr-operations-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:nfr-operations-rulebook
      part_of:
        - nfr-index
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: bb5389bb244176007bc9cd991988462ae15d2c098ce1af217b9e7e7e91ff0f0a
    date: "2027-01-02"
---

# _DELIVERABLE_NAME_

<!-- Write roles as Role codes, and do not write names of individuals. Add `_UNDECIDED_` to values that are not decided, and `_ASSUMPTION_` to provisional values without a basis, with who decides and when. -->

## 1. Overview (target and purpose)

_TODO_: Based on the following overview, write the business operations protected by the operations requirements and the purpose, in 1 to 3 lines: _DELIVERABLE_OVERVIEW_

If the requirements are not met, the following business impact occurs.

- _BUSINESS_IMPACT_

The strictness of the criterion values is decided from this business impact and the following document: _CRITERION_BASIS_LINK_

## 2. Scope of application and team structure premises

| Category                     | Content                       |
| ---------------------------- | ----------------------------- |
| In scope                     | _TARGET_SYSTEM_               |
| Out of scope                 | _OUT_OF_SCOPE_                |
| Monitoring hours             | _MONITORING_HOURS_            |
| Outside the monitoring hours | _OUT_OF_HOURS_HANDLING_       |
| Team structure               | _ON_CALL_ROLES_AND_HEADCOUNT_ |
| Technical premises           | _TECHNICAL_PREMISES_          |

An abnormality is reported in the following stages. The point from which the time of each stage is counted: _NOTIFICATION_START_POINT_

<!-- Add a row for each stage. Write means by type, such as “telephone” or “chat”, and do not write product names. Write the condition for raising it to the next stage in minutes. -->

| Stage | Trigger                | Who is notified | Means                | Condition for raising it to the next stage |
| ----- | ---------------------- | --------------- | -------------------- | ------------------------------------------ |
| 1     | _NOTIFICATION_TRIGGER_ | _NOTIFIED_ROLE_ | _NOTIFICATION_MEANS_ | _ESCALATION_CONDITION_                     |
| 2     | _NOTIFICATION_TRIGGER_ | _NOTIFIED_ROLE_ | _NOTIFICATION_MEANS_ | _ESCALATION_CONDITION_                     |

## 3. List of operations requirements

<!-- Put one indicator in each row, and add a row for each requirement. Cover all 4 areas; for an area that is not covered, delete its row and write the reason in “Out of scope” of “Scope of application and team structure premises”. Write criteria with a number, a unit, a direction of comparison, and an aggregation period, and for a ratio, write in “Notes” how a period with a denominator of 0 is handled. For a requirement whose criterion is undecided, write in “Notes” how it is assessed until it is decided. Do not write monitoring products or the full text of procedures. Do not reuse the ID of a retired requirement. -->

| Requirement ID | Area           | Content               | Indicator        | Criterion               | Notes               |
| -------------- | -------------- | --------------------- | ---------------- | ----------------------- | ------------------- |
| `nfr-ops-001`  | Monitoring     | _REQUIREMENT_CONTENT_ | _INDICATOR_NAME_ | _CRITERION_WITH_PERIOD_ | _REQUIREMENT_NOTES_ |
| `nfr-ops-002`  | Backup         | _REQUIREMENT_CONTENT_ | _INDICATOR_NAME_ | _CRITERION_WITH_PERIOD_ | _REQUIREMENT_NOTES_ |
| `nfr-ops-003`  | Procedures     | _REQUIREMENT_CONTENT_ | _INDICATOR_NAME_ | _CRITERION_WITH_PERIOD_ | _REQUIREMENT_NOTES_ |
| `nfr-ops-004`  | Team structure | _REQUIREMENT_CONTENT_ | _INDICATOR_NAME_ | _CRITERION_WITH_PERIOD_ | _REQUIREMENT_NOTES_ |

## 4. Measurement and verification methods

The following table shows the measurement method, assessment timing, and who judges each requirement, and how it is handled when it is not met. Pass or fail is decided by the criteria in “List of operations requirements”.

<!-- Add a row for each requirement ID, and do not copy the criterion values. In the measurement method, write the record to use and the start and end points of times. The one who judges is the Role code of a person; do not write an agent. -->

| Requirement ID | Measurement method   | Assessment timing   | Judged by       | Handling when it is not met |
| -------------- | -------------------- | ------------------- | --------------- | --------------------------- |
| `nfr-ops-001`  | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _ASSESSOR_ROLE_ | _FAILURE_HANDLING_          |
| `nfr-ops-002`  | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _ASSESSOR_ROLE_ | _FAILURE_HANDLING_          |
| `nfr-ops-003`  | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _ASSESSOR_ROLE_ | _FAILURE_HANDLING_          |
| `nfr-ops-004`  | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _ASSESSOR_ROLE_ | _FAILURE_HANDLING_          |

- Where to record a missed criterion: _FAILURE_RECORD_DESTINATION_
- What triggers a revision of the requirements and criteria: _CRITERION_REVIEW_TRIGGER_

The one who judges decides whether to take corrective action or to revise the criterion value, and when the criterion value is revised, keeps the decision in a `decision` item in the register.

## 5. Links to related documents

When a criterion value is changed, revise the acceptance criteria, contracts and tests, operations policy, and operations procedure in the following table.

<!-- Include the requirement IDs in “Purpose”. For a document that does not exist yet, use code notation instead of a link. Add a row for each document of the operations policy and operations procedure. -->

| Type                        | Document ID          | Purpose                                                                                            |
| --------------------------- | -------------------- | -------------------------------------------------------------------------------------------------- |
| Contracts and tests         | _CBT_CONTRACTS_LINK_ | The “Quality of service” rows of _TARGET_REQUIREMENT_IDS_ and their tests, drills, and inspections |
| Entry point to all the NFRs | _NFR_INDEX_LINK_     | The position relative to the other non-functional requirements                                     |
| Acceptance criteria         | _SAC_LINK_           | The pass/fail assessment of _TARGET_REQUIREMENT_IDS_                                               |
| Operations policy           | _OPD_LINK_           | The methods that satisfy _TARGET_REQUIREMENT_IDS_                                                  |
| Operations procedure        | _OPR_LINK_           | The execution procedures of _TARGET_REQUIREMENT_IDS_                                               |
| Decision record             | _DECISION_RECORD_    | The decisions on the criterion values of _TARGET_REQUIREMENT_IDS_ and on what is out of scope      |
