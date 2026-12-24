---
specdojo:
  id: specdojo:sac-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:sac-rulebook
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: f6fd5e6fb5920752563a4912383052af05440f2b92110f20ca32a9ceba062878
    date: "2026-12-23"
---

# _DELIVERABLE_NAME_

_DELIVERABLE_OVERVIEW_

## 1. Overview

_TODO_: Write what counts as a pass (the exit criteria) in 1 to 3 sentences.

- Scope: _TODO_
- Out of scope: _TODO_ (when it is covered by another SAC or BAC, add a reference to it)
- Basis: _TODO_ (keep it consistent with the NFRs and BACs in `based_on`)

<!-- Use this when there are 2 or more acceptance criteria. Delete it if there is only one. The basis is the authoritative source for the thresholds; do not redefine them here. -->

| Acceptance criterion ID | What counts as a pass | Basis requirement ID | Criterion used for the assessment |
| ----------------------- | --------------------- | -------------------- | --------------------------------- |
| _SAC_ID_                | _TODO_                | _TODO_               | _TODO_                            |

## 2. Acceptance criteria

### 2.1. _SAC_ID_ _CONDITION_NAME_

#### 2.1.1. Premises

- _TODO_: Initial state, test environment, load conditions, and data volume

#### 2.1.2. Operation

_TODO_: Summary of the inputs, operations, and events

#### 2.1.3. Expected results

<!-- When the same operation is repeated with only the conditions or inputs changed, replace this section with a “Case list” table. Delete the table if it is not needed. -->

- _TODO_: Observation points, measured values, and thresholds (values and units)

| Case ID   | Premises (conditions, load, data volume) | Expected results (observation points, criteria) |
| --------- | ---------------------------------------- | ----------------------------------------------- |
| _CASE_ID_ | _TODO_                                   | _TODO_                                          |

#### 2.1.4. Assessment method

_TODO_: Where to observe, and the boundary between pass and fail (example: it passes if the P95 in the test report is within the criterion)

## 3. Notes / future issues

<!-- When nothing is unresolved, replace the table with “None”. -->

| Open question   | Affected acceptance criteria | Interim handling |
| --------------- | ---------------------------- | ---------------- |
| _TODO_: _ISSUE_ | _TODO_                       | _TODO_           |
