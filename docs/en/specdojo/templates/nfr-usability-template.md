---
specdojo:
  id: specdojo:nfr-usability-template
  type: template
  status: draft
  rulebook: specdojo:nfr-usability-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:nfr-usability-rulebook
      part_of:
        - nfr-index
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: 483e9c3447dee88b962547cb757f69d700e78f67e0ba8514026f72774169b1b0
    date: "2027-01-02"
---

# _DELIVERABLE_NAME_

<!-- Write roles as Role codes, and do not write names of individuals. Add `_UNDECIDED_` to values that are not decided, and `_ASSUMPTION_` to provisional values without a basis, with who decides and when. -->

## 1. Overview (target and purpose)

_TODO_: Based on the following overview, write whose operation in which business task is covered, and what (hesitation, operation errors, slow learning) is prevented, in 2 to 3 sentences: _DELIVERABLE_OVERVIEW_

If the requirements are not met, the following business impact occurs.

- _BUSINESS_IMPACT_

The strictness of the criterion values is decided from this business impact and the following document: _CRITERION_BASIS_LINK_

## 2. Scope of application and user premises

The following table shows the business operations and screens that are in scope and out of scope.

<!-- Add a row for each business operation. In an out-of-scope row, also write the reason. -->

| Category     | Business operation | Screen                      |
| ------------ | ------------------ | --------------------------- |
| In scope     | _BUSINESS_TASK_    | _SCREEN_SPECIFICATION_LINK_ |
| Out of scope | _BUSINESS_TASK_    | _EXCLUSION_REASON_          |

Test participants are chosen by the following user attributes.

<!-- Add a row for each user category that changes the criteria. Write “Corresponding person in charge” as a role. -->

| User category   | Corresponding person in charge | Business knowledge   | Experience with the system | Frequency of use  |
| --------------- | ------------------------------ | -------------------- | -------------------------- | ----------------- |
| _USER_CATEGORY_ | _USER_ROLE_                    | _BUSINESS_KNOWLEDGE_ | _SYSTEM_EXPERIENCE_        | _USAGE_FREQUENCY_ |

- Usage environment (device, place, and posture): _USAGE_ENVIRONMENT_

## 3. List of usability requirements

<!-- Put one indicator in each row, and add a row for each requirement. Write rate indicators as the formula “numerator ÷ denominator”, and make it clear whether the denominator is operations, tasks, or users. Write criteria with a number and a unit, or `100%`. In “Notes”, write the target user category and operation. For a requirement whose criterion is undecided, also write in “Notes” how it is assessed until it is decided. Do not reuse the ID of a retired requirement. -->

| Requirement ID | Description           | Indicator               | Criterion             | Notes                         |
| -------------- | --------------------- | ----------------------- | --------------------- | ----------------------------- |
| `nfr-usb-001`  | _REQUIREMENT_CONTENT_ | _INDICATOR_AND_FORMULA_ | _CRITERION_WITH_UNIT_ | _TARGET_USERS_AND_OPERATIONS_ |

## 4. Measurement and verification methods

The following table shows the measurement method, assessment timing, and assessor of each requirement. Pass or fail is decided by the criteria in “List of usability requirements”.

<!-- Add a row for each requirement ID, and do not copy the criterion values. Choose the measurement method from a usability test, the aggregation of operation logs, and a review, and write the category and number of test participants, the number of trials per person, and how many people or trials must meet the criterion to pass. The assessor is the Role code of a person; do not write an agent. -->

| Requirement ID | Measurement method                | Assessment timing   | Assessor        |
| -------------- | --------------------------------- | ------------------- | --------------- |
| `nfr-usb-001`  | _MEASUREMENT_METHOD_AND_SUBJECTS_ | _ASSESSMENT_TIMING_ | _ASSESSOR_ROLE_ |

- Where to record a missed criterion: _FAILURE_RECORD_DESTINATION_
- What triggers a revision of the requirements and criteria: _CRITERION_REVIEW_TRIGGER_

## 5. Links to related documents

When a criterion value is changed, revise the acceptance criteria and the contracts and tests in the following table. When the operations or error display of a screen are changed, measure the related requirements again.

<!-- Include the requirement IDs in “Purpose”. For a document that does not exist yet, use code notation instead of a link. Add a row of the UI specification for each screen. Keep the decision record only when there is a decision. -->

| Type                        | Document ID          | Purpose                                                                                      |
| --------------------------- | -------------------- | -------------------------------------------------------------------------------------------- |
| Contracts and tests         | _CBT_CONTRACTS_LINK_ | The “Quality of service” rows of _TARGET_REQUIREMENT_IDS_ and their tests                    |
| Entry point to all the NFRs | _NFR_INDEX_LINK_     | The position relative to the other non-functional requirements                               |
| Acceptance criteria         | _SAC_LINK_           | The pass/fail assessment of _TARGET_REQUIREMENT_IDS_                                         |
| UI specification            | _UIS_LINK_           | The authoritative source of the operation procedures and error display of the target screens |
| Decision record             | _DECISION_RECORD_    | The decisions on the criterion values of _TARGET_REQUIREMENT_IDS_                            |
