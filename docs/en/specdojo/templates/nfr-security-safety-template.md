---
specdojo:
  id: specdojo:nfr-security-safety-template
  type: template
  status: draft
  rulebook: specdojo:nfr-security-safety-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:nfr-security-safety-rulebook
      part_of:
        - nfr-index
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: ffe4bbe442d1943d5572e540cd1577e38febb31026ed368e0aa70dcde73e5424
    date: "2027-01-02"
---

# _DELIVERABLE_NAME_

<!-- Write roles as Role codes, and do not write names of individuals. Add `_UNDECIDED_` to values that are not decided, and `_ASSUMPTION_` to provisional values without a basis, with who decides and when. -->

## 1. Overview (target and purpose)

_TODO_: Based on the following overview, write which information and operations are protected from which events (leakage, tampering, unauthorized operation), in 2 to 3 sentences: _DELIVERABLE_OVERVIEW_

If the requirements are not met, the following business impact occurs.

- _BUSINESS_IMPACT_

The strictness of the criterion values is decided from this business impact and the following document: _CRITERION_BASIS_LINK_

## 2. Scope of application and threat premises

| Item                   | Description              |
| ---------------------- | ------------------------ |
| Assumed threats        | _ASSUMED_THREATS_        |
| Target boundary        | _TARGET_BOUNDARY_        |
| Applicable regulations | _APPLICABLE_REGULATIONS_ |
| Out of scope           | _OUT_OF_SCOPE_           |

The unauthorized operations in “List of security and safety requirements” refer to “Operations not permitted” in the following table.

<!-- Add a row for each user category, operator, and external system. Always write “Operations not permitted”. -->

| Subject          | Permitted operations   | Operations not permitted |
| ---------------- | ---------------------- | ------------------------ |
| _ACCESS_SUBJECT_ | _PERMITTED_OPERATIONS_ | _PROHIBITED_OPERATIONS_  |

## 3. List of security and safety requirements

<!-- Put one indicator in each row, and add a row for each requirement. Use separate rows for authentication, authorization, information protection, and audit, and write the category at the start of “Notes”. For a ratio indicator, write in “Notes” the population (target and deadline) and how a period with no targets is handled. Write criteria as a count, ratio, or deadline. For a requirement whose criterion is undecided, write in “Notes” how it is assessed until it is decided. Do not reuse the ID of a retired requirement. -->

| Requirement ID | Description           | Indicator        | Criterion             | Notes                                       |
| -------------- | --------------------- | ---------------- | --------------------- | ------------------------------------------- |
| `nfr-sec-001`  | _REQUIREMENT_CONTENT_ | _INDICATOR_NAME_ | _CRITERION_WITH_UNIT_ | Authentication. _REQUIREMENT_NOTES_         |
| `nfr-sec-002`  | _REQUIREMENT_CONTENT_ | _INDICATOR_NAME_ | _CRITERION_WITH_UNIT_ | Authorization. _REQUIREMENT_NOTES_          |
| `nfr-sec-003`  | _REQUIREMENT_CONTENT_ | _INDICATOR_NAME_ | _CRITERION_WITH_UNIT_ | Information protection. _REQUIREMENT_NOTES_ |
| `nfr-sec-004`  | _REQUIREMENT_CONTENT_ | _INDICATOR_NAME_ | _CRITERION_WITH_UNIT_ | Audit. _REQUIREMENT_NOTES_                  |

## 4. Measurement and verification methods

The following table shows the measurement method and assessment timing of each requirement, and the verification destination where the result is recorded. Pass or fail is decided by the criteria in “List of security and safety requirements”.

<!-- Add a row for each requirement ID, and do not copy the criterion values. Choose the verification destination from the test results of the relevant row of `cbt-contracts`, the assessment record of the acceptance criteria, and the inspection record of the operations procedure. The role that performs the check is decided at the verification destination; do not write it here. For a requirement with an exception, also write what is used to check it during the exception. -->

| Requirement ID | Measurement method   | Assessment timing   | Verification destination   |
| -------------- | -------------------- | ------------------- | -------------------------- |
| `nfr-sec-001`  | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _VERIFICATION_DESTINATION_ |
| `nfr-sec-002`  | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _VERIFICATION_DESTINATION_ |
| `nfr-sec-003`  | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _VERIFICATION_DESTINATION_ |
| `nfr-sec-004`  | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _VERIFICATION_DESTINATION_ |

- Where to record a missed criterion: _FAILURE_RECORD_DESTINATION_
- What triggers a revision of the requirements and criteria: _CRITERION_REVIEW_TRIGGER_

## 5. Exception management

An exception past its deadline is treated as not meeting the requirement.

<!-- Add a row for each exception. If there are no exceptions, write “None” and delete the sentence above and the table. Write “Deadline” as a date. “Approver” is the person with the business authority to allow the exception. -->

| Exception ID     | Target requirement      | Reason             | Compensating control   | Deadline             | Approver                  |
| ---------------- | ----------------------- | ------------------ | ---------------------- | -------------------- | ------------------------- |
| `nfr-sec-ex-001` | _TARGET_REQUIREMENT_ID_ | _EXCEPTION_REASON_ | _COMPENSATING_CONTROL_ | _EXCEPTION_DEADLINE_ | _EXCEPTION_APPROVER_ROLE_ |

## 6. Links to related documents

When a criterion value is changed, revise the acceptance criteria, contracts and tests, operations policy, and operations procedure in the following table.

<!-- Include the requirement IDs in “Purpose”. For a document that does not exist yet, use code notation instead of a link. Keep the security policy and the decision record only when they exist. -->

| Type                        | Document ID            | Purpose                                                                   |
| --------------------------- | ---------------------- | ------------------------------------------------------------------------- |
| Contracts and tests         | _CBT_CONTRACTS_LINK_   | The “Quality of service” rows of _TARGET_REQUIREMENT_IDS_ and their tests |
| Entry point to all the NFRs | _NFR_INDEX_LINK_       | The position relative to the other non-functional requirements            |
| Security policy             | _SECURITY_POLICY_LINK_ | _REFERENCE_PURPOSE_                                                       |
| Acceptance criteria         | _SAC_LINK_             | The pass/fail assessment of _TARGET_REQUIREMENT_IDS_                      |
| Operations policy           | _OPD_LINK_             | _REFERENCE_PURPOSE_                                                       |
| Operations procedure        | _OPR_LINK_             | The procedures for inspecting and recording _TARGET_REQUIREMENT_IDS_      |
| Decision record             | _DECISION_RECORD_      | The decisions on the criterion values of _TARGET_REQUIREMENT_IDS_         |
