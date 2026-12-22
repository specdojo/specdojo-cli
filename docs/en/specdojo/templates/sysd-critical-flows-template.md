---
specdojo:
  id: specdojo:sysd-critical-flows-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: architecture
      status: draft
      owner: ARC
      rulebook: specdojo:sysd-critical-flows-rulebook
      part_of: _PART_OF_
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: 2eaa05674eefb380f830af66964031101fd610a958f9237f6a330e2d9928c877
    date: "2026-12-23"
---

# _DELIVERABLE_NAME_

## 1. Overview

- **Scope and out of scope**: _SCOPE_ENTRY_EXIT_AND_EXCLUSIONS_
- **Policy for managing at most five flows**: _FLOW_SELECTION_CONSOLIDATION_AND_REPLACEMENT_POLICY_
- **Where the design index and status terms are defined**: _DESIGN_INDEX_AND_STATE_DEFINITION_SOURCE_
- **Range of publication and excluded information**: _PUBLICATION_SCOPE_AND_EXCLUSIONS_

## 2. Critical flow list

| ID          | Name        | Accident concern   | Affected people  | Business impact   | Expected effect and reason for selection |
| ----------- | ----------- | ------------------ | ---------------- | ----------------- | ---------------------------------------- |
| `_FLOW_ID_` | _FLOW_NAME_ | _ACCIDENT_CONCERN_ | _AFFECTED_ROLES_ | _BUSINESS_IMPACT_ | _EXPECTED_EFFECT_AND_PRIORITY_REASON_    |

<!-- Use the same set of IDs in the list and the details, and keep the total to at most five. In the affected people, fill in the users and operators who are affected; in the business impact, the loss if it is left alone; and in the reason for selection, why it has priority over normal processing. -->

## 3. Flow details

_TODO_: Fill in the legend for the arrows, synchronous / asynchronous, and the boundaries in the diagrams. Duplicate the following subsection for each flow, and number the headings consecutively.

### 3.1. _FLOW_ID_: _FLOW_NAME_

- **Purpose and trigger**: _PURPOSE_AND_TRIGGER_
- **Range, inputs, and outputs**: _SCOPE_INPUT_OUTPUT_AND_EXCLUSIONS_
- **Diagram**: _TODO_: Fill in a diagram that shows the inside and outside of the system, the services / processes and storage locations, the main identifiers, and the distinction between synchronous and asynchronous. Separate the acceptance of a request from the completion of the business activity.
- **Persistence points and determination of success**: _PERSISTENCE_AND_SUCCESS_CONFIRMATION_
- **Consistency, idempotency, and re-execution**: _CONSISTENCY_IDEMPOTENCY_AND_REPLAY_CONDITIONS_
- **Failure, retention, compensation, and resumption**: _FAILURE_RETENTION_COMPENSATION_AND_RESUME_CONDITIONS_
- **Acceptance criteria**: `_ACCEPTANCE_ID_`: _USER_OBSERVABLE_ACCEPTANCE_

## 4. Observability and operational integration

### 4.1. Detection and responsibilities

_TODO_: Fill in the common required records and the trace policy. In the table below, fill in the propagation range for each flow, or the reason for not adopting tracing and the alternative tracking method.

| Flow ID     | Correlation key and tracking range   | Authoritative source of the detection condition and threshold | Implemented behavior | First response by humans and contact for inquiries |
| ----------- | ------------------------------------ | ------------------------------------------------------------- | -------------------- | -------------------------------------------------- |
| `_FLOW_ID_` | _CORRELATION_SCOPE_AND_TRACE_POLICY_ | _DETECTION_AND_THRESHOLD_SOURCE_                              | _AUTOMATED_BEHAVIOR_ | _HUMAN_RESPONSE_AND_ESCALATION_                    |

### 4.2. Handover to management records

| Condition and target | Record type   | Response policy of the person in charge | Where to report or decide        |
| -------------------- | ------------- | --------------------------------------- | -------------------------------- |
| _CONTROL_TRIGGER_    | _RECORD_TYPE_ | _RESPONSE_POLICY_                       | _REPORT_OR_DECISION_DESTINATION_ |

## 5. Links to related documents

### 5.1. Authoritative sources and impact of changes

| Flow ID     | Unique reference to the implementation and settings | Contracts, schemas, generated files, CLI, and compatibility at a change | Navigation links to operations and decisions |
| ----------- | --------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------- |
| `_FLOW_ID_` | _IMPLEMENTATION_AND_CONFIG_SOURCE_                  | _CHANGE_IMPACT_                                                         | _OPERATIONS_AND_DECISION_SOURCE_             |

### 5.2. Handover to verification

| Verification ID / flow / acceptance criterion ID      | Existing place to check and how to execute | Target condition | Expected result and judgment of failure | Check status and where gaps are resolved              |
| ----------------------------------------------------- | ------------------------------------------ | ---------------- | --------------------------------------- | ----------------------------------------------------- |
| `_VERIFICATION_ID_` / `_FLOW_ID_` / `_ACCEPTANCE_ID_` | _TEST_REFERENCE_AND_COMMAND_               | _TEST_CONDITION_ | _PASS_AND_FAIL_CRITERIA_                | _LOCATION_COVERAGE_EXECUTION_STATUS_AND_GAP_TRACKING_ |

<!-- The place to check is an existing test path or test ID. Follow the division into internal contracts and external contracts in the contract list (`cbt-contracts`). Distinguish the location, the coverage, and the execution result, and connect gaps to an ID in “Unresolved matters and follow-up work”. -->

### 5.3. Unresolved matters and follow-up work

| ID / target                     | Unmet item, dependency, and impact on the schedule | Impact on acceptance and operation | Interim handling       | Unit of work and order of dependency | Done criteria, decision timing, and where it is registered |
| ------------------------------- | -------------------------------------------------- | ---------------------------------- | ---------------------- | ------------------------------------ | ---------------------------------------------------------- |
| `_UNRESOLVED_ID_` / `_FLOW_ID_` | _GAP_DEPENDENCY_AND_SCHEDULE_IMPACT_               | _ACCEPTANCE_AND_OPS_IMPACT_        | _PROVISIONAL_HANDLING_ | _WORK_SEQUENCE_                      | _CLOSURE_TIMING_AND_TRACKING_DESTINATION_                  |

<!-- If there are no unresolved matters, delete the row, and write the range checked and “None”. Do not omit “Impact on acceptance and operation” and “Interim handling”. Do not make a reference that has not been created a wikilink; write its ID as code and attach a tracking ID. -->
