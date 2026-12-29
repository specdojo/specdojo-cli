---
specdojo:
  id: specdojo:sf-template
  type: template
  status: draft
  rulebook: specdojo:sf-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:sf-rulebook
      part_of:
        - sf-index
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: 631b2b7971426a4d84b253fb4930db35b2bb83bcc57ae8303b33a79749b3f952
    date: "2026-12-29"
---

# _DELIVERABLE_NAME_

## 1. Purpose and overview

_TODO_: Based on the following overview, write which problem of whom is improved by which outcome, and the corresponding higher-level purpose and needs. Also show the IDs of the acceptance viewpoints that check the outcome: _DELIVERABLE_OVERVIEW_

_TODO_: Write the corresponding function ID and function name in `sf-index`.

The following table shows what this function covers and does not cover.

| Category     | Range          |
| ------------ | -------------- |
| In scope     | _IN_SCOPE_     |
| Out of scope | _OUT_OF_SCOPE_ |

_TODO_: Write the users and usage situations, and the readers who use this document for design and verification.

## 2. Mapping to business processes and screens

_TODO_: Write the corresponding business process specification (BPS). If it has not been created, write the basis that was checked and the provisional range, and leave it in "Unresolved matters".

| Source specification and step | Responsibility of this function | Corresponding requirements, inputs, and outputs |
| ----------------------------- | ------------------------------- | ----------------------------------------------- |
| _SOURCE_AND_STEP_             | _FUNCTION_RESPONSIBILITY_       | _REQUIREMENT_AND_IN_OUT_                        |

_TODO_: Write the points of contact. If there is none, give the reason and delete the next table.

| Point of contact | Trigger and handover   | Responsibility boundary   |
| ---------------- | ---------------------- | ------------------------- |
| _CONTACT_POINT_  | _TRIGGER_AND_HANDOVER_ | _RESPONSIBILITY_BOUNDARY_ |

## 3. Inputs, outputs, and premises

### 3.1. Inputs and outputs

The following table shows, for each piece of information that the function receives and returns, where it comes from and goes to, when it is required, and the authoritative specification.

<!-- Write data by logical business names, and refer to the authoritative source for types and code values. -->

| Category | Information   | From / to     | Requirement level and finalization conditions | Authoritative specification | Corresponding requirement |
| -------- | ------------- | ------------- | --------------------------------------------- | --------------------------- | ------------------------- |
| Input    | _INPUT_DATA_  | _SOURCE_      | _REQUIRED_CONDITION_                          | _AUTHORITY_DOC_             | `FR-01`                   |
| Output   | _OUTPUT_DATA_ | _DESTINATION_ | _FIXED_CONDITION_                             | _AUTHORITY_DOC_             | `FR-01`                   |

### 3.2. Preconditions and postconditions

- Start condition: _START_CONDITION_
- Postcondition: _POSTCONDITION_

<!-- Separate the postconditions of normal end, failure, and cancellation, and also write the information that is kept or not changed at a failure. -->

## 4. Processing requirements and functional behavior

### 4.1. Normal processing

The following table shows, for each requirement, the condition that starts the processing, the result that this function finalizes, and the authoritative source of the decision.

| Requirement ID | Start condition | Processing responsibility and finalized result | Authoritative source of the decision |
| -------------- | --------------- | ---------------------------------------------- | ------------------------------------ |
| `FR-01`        | _START_TRIGGER_ | _PROCESSING_AND_RESULT_                        | _DECISION_AUTHORITY_                 |

### 4.2. Exceptions and recovery conditions

The following table shows, for each condition under which the result cannot be finalized, the information to notify and keep, and the condition for resuming.

| Condition             | Notification and information kept | Condition for recovery or resumption |
| --------------------- | --------------------------------- | ------------------------------------ |
| _EXCEPTION_CONDITION_ | _NOTICE_AND_KEPT_STATE_           | _RESUME_CONDITION_                   |

## 5. Non-functional and technical constraints

The following table shows the constraints by viewpoint, with their authoritative source or the acceptance viewpoint used to judge them.

<!-- Make a row for each applicable viewpoint among performance, availability, permissions, confidentiality, external dependencies, and compatibility. Do not write an undecided value as a default value. -->

| Viewpoint         | Constraint and scope of application | Authoritative source and judgment method |
| ----------------- | ----------------------------------- | ---------------------------------------- |
| _CONSTRAINT_VIEW_ | _CONSTRAINT_AND_SCOPE_              | _AUTHORITY_AND_METHOD_                   |

## 6. Operating procedure and command references

The following table shows the references that have the details of operation, and the purpose of each reference.

<!-- If there is no operation, write the reason and where to check, and delete the table. -->

| Reference       | Type             | Purpose of reference |
| --------------- | ---------------- | -------------------- |
| _REFERENCE_DOC_ | _REFERENCE_TYPE_ | _REFERENCE_PURPOSE_  |

_TODO_: Write the role that gives the first response to a failure, and the condition under which it is handed over to which role.

## 7. Verification and acceptance viewpoints

_TODO_: Write the data and evidence used for verification, and the conditions for acceptance.

<!-- For each main requirement, map normal, abnormal, and boundary conditions. Give the reason for any that do not apply. -->

| Viewpoint ID | Target requirement | Target condition | Expected result to observe | Verification method and evidence | Role that checks |
| ------------ | ------------------ | ---------------- | -------------------------- | -------------------------------- | ---------------- |
| `V-01`       | `FR-01`            | _TEST_CONDITION_ | _EXPECTED_RESULT_          | _METHOD_AND_EVIDENCE_            | _CHECKER_ROLE_   |

## 8. Unresolved matters

<!-- Delete this section if there are no unresolved matters, assumptions, or matters to investigate. -->

The following table shows, for each open question, the impact and interim handling, and the places to revisit after the decision.

| Open question          | Impact and interim handling   | Places to revisit after the decision |
| ---------------------- | ----------------------------- | ------------------------------------ |
| `Q-01` _OPEN_QUESTION_ | _IMPACT_AND_INTERIM_HANDLING_ | _SECTIONS_TO_REVIEW_                 |
