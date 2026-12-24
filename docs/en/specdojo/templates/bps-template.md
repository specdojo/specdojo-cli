---
specdojo:
  id: specdojo:bps-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: flow
      status: draft
      rulebook: specdojo:bps-rulebook
      based_on: _BASED_ON_
      supersedes: []
  translated_from:
    locale: ja
    source_hash: fbb23c982c40a9e2f10fbf7935048b27bc1f43a8e9af24753f60cb7f30231593
    date: "2026-12-23"
---

# _DELIVERABLE_NAME_

_TODO_: Based on `_DELIVERABLE_OVERVIEW_`, describe in one sentence the observable starting point, the target flow, and the business outcome to be finalized.

## 1. Overview

- Business purpose: _TODO_: Describe the business value that this flow protects and the outcome obtained at completion.
- Process area: _TODO_: Describe the same area ID and name as in the CDFD.
- Intended audience: _TODO_: Describe who decides and carries out the flow, and who uses the outcome.
- Main owner: _TODO_: Describe the role responsible for completing the flow as a whole.
- Start point: _TODO_: Describe the point at which the first trigger is received.
- End point: _TODO_: Describe the point at which it can be judged that the business outcome has been finalized.
- Out of scope: _TODO_: Describe the matters this document does not cover, such as the flows before and after, flows in the same area for which no BPS is created (process ID and reason), cross-cutting flows, and implementation methods, and where they are delegated.

## 2. Triggers

| Trigger ID     | Occurrence   | Source   | Information received   | Start condition   | Handling when it does not hold |
| -------------- | ------------ | -------- | ---------------------- | ----------------- | ------------------------------ |
| `_TRIGGER_ID_` | _EVENT_NAME_ | _SOURCE_ | _RECEIVED_INFORMATION_ | _START_CONDITION_ | _NON_START_HANDLING_           |

<!-- Add one row per trigger. Make the start condition a fact that can be judged yes / no, and for when it does not hold, show non-start, sending back, or an exception ID. Do not add to the same document a starting point that leads to an independent business outcome; divide it into a separate BPS. -->

## 3. Premises

- _TODO_: Describe the business conditions checked before starting, and, for when they do not hold, non-start, sending back, or an exception ID.
- _TODO_: Describe the conditions that affect whether the flow can start, such as the authoritative sources of the inputs, the decision authority of the owner, and whether there is duplicate processing.

## 4. Inputs

| Input        | Where it is obtained | Purpose of use | Required   | Authoritative source |
| ------------ | -------------------- | -------------- | ---------- | -------------------- |
| _INPUT_NAME_ | _INPUT_SOURCE_       | _PURPOSE_      | _REQUIRED_ | _SOURCE_OF_TRUTH_    |

<!-- Describe inputs by their business logical names. In the required column, enter Yes or Conditional; if it is Conditional, describe the condition and the handling when the input is missing in the same cell. -->

## 5. Processing

| Step ID     | CDFD process   | Owner        | Input        | Activity / decision    | Output / completion condition | Exception        |
| ----------- | -------------- | ------------ | ------------ | ---------------------- | ----------------------------- | ---------------- |
| `_STEP_ID_` | `_PROCESS_ID_` | _OWNER_ROLE_ | _STEP_INPUT_ | _ACTIVITY_OR_DECISION_ | _OUTPUT_AND_COMPLETION_       | `_EXCEPTION_ID_` |

<!-- Add one row at a time from S-01 in the normal order. For a branch, add in the body the condition and where it merges or ends. For a row without an exception, enter “-”. -->

## 6. Outputs

| Output        | Recipient   | Condition for finalization | Authoritative source | Subsequent processing |
| ------------- | ----------- | -------------------------- | -------------------- | --------------------- |
| _OUTPUT_NAME_ | _RECIPIENT_ | _CONFIRMATION_CONDITION_   | _SOURCE_OF_TRUTH_    | _NEXT_PROCESS_        |

<!-- When normal completion and conditional completion have different business outcomes, use one row for each. For status changes and business events, describe only the ID of the reference and the conditions for finalizing or issuing that this flow is responsible for. -->

## 7. Exceptions and alternative paths

| Exception ID     | Target step | Detection condition   | Stopping range   | Owner        | Handling   | Condition to resume / alternative outcome |
| ---------------- | ----------- | --------------------- | ---------------- | ------------ | ---------- | ----------------------------------------- |
| `_EXCEPTION_ID_` | `_STEP_ID_` | _DETECTION_CONDITION_ | _STOPPING_SCOPE_ | _OWNER_ROLE_ | _HANDLING_ | _RESUME_OR_ALTERNATIVE_OUTCOME_           |

<!-- Add only key exceptions that change the business outcome or subsequent processing. If there are no key exceptions, delete the table, and describe the range checked and the conclusion “No exceptions that change the business outcome”. -->

## 8. Verification and acceptance viewpoints

| Viewpoint   | Input condition   | Expected business outcome   | Verifiable record   |
| ----------- | ----------------- | --------------------------- | ------------------- |
| _VIEWPOINT_ | _INPUT_CONDITION_ | _EXPECTED_BUSINESS_OUTCOME_ | _VERIFIABLE_RECORD_ |

<!-- Cover the normal case and conditional processing with at least one row each, and if there are key exceptions, add one row per exception. If there are no key exceptions, place a row that checks the range for which it was concluded that there are no exceptions (such as missing inputs and failure to finalize the output). Describe conditions under which a third party can accept the business outcome. -->

<!-- Add the following section only when there are unresolved matters. If there are none, delete the whole section.
Replace _ISSUE_LABEL_ at the beginning of the open question with the same label as the undecided label placed in the body (_TODO_ for a missing entry, _UNDECIDED_ for a pending decision, and _ASSUMPTION_ for a matter that proceeded on an assumption).
In the interim handling, describe whether the flow can start until the decision, the business outcomes that cannot be finalized, and the conditions to correct after the decision. Track who decides and the deadline in the register ticket, and do not write them in the body.

## 9. Unresolved matters

| Open question            | Affected sections and steps | Interim handling   |
| ------------------------ | --------------------------- | ------------------ |
| _ISSUE_LABEL_: _ISSUE_   | _IMPACTED_SECTION_OR_ID_    | _INTERIM_HANDLING_ |

-->
