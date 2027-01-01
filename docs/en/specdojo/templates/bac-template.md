---
specdojo:
  id: specdojo:bac-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:bac-rulebook
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: c9dc61c7f674e2f53cf752e262ddfb793c5c7de01977a395a6e84514f6358e79
    date: "2027-01-02"
---

# _DELIVERABLE_NAME_

_DELIVERABLE_OVERVIEW_

## 1. Overview

- Acceptance target: _TODO_
- Intended audience and business problem: _TODO_
- Business value and corresponding scenario IDs: _TODO_
- Usage situation and scope (starting point and end point): _TODO_
- Out of scope and delegated to: _TODO_
- Basis: _TODO_

| Role             | What to confirm and agree on |
| ---------------- | ---------------------------- |
| _CONFIRMER_ROLE_ | _TODO_                       |
| _APPROVER_ROLE_  | _TODO_                       |

## 2. Acceptance criteria

Common premises: _TODO_

### 2.1. BAC-01 _SCENARIO_NAME_

Basis (document and item ID of the business specification): _TODO_

#### 2.1.1. Premises

- Start state: _TODO_
- Inputs: _TODO_
- Person in charge and permissions: _TODO_
- Differences from the common premises: _TODO_

#### 2.1.2. Operation

- Person in charge and business action: _TODO_

#### 2.1.3. Expected results

- Changes in states and records: _TODO_
- What is not finalized at a stop: _TODO_
- Handoff destination, content, and condition to resume: _TODO_

<!-- Use the case table when there are differences in conditions. Delete it if it is not needed. -->

| Case ID   | Conditions and inputs | Expected result (observation point) |
| --------- | --------------------- | ----------------------------------- |
| _CASE_ID_ | _TODO_                | _TODO_                              |

#### 2.1.4. Assessment method

| Corresponding expected result / case ID | Verifier | When to check | Where to observe (evidence) | What to compare against |
| --------------------------------------- | -------- | ------------- | --------------------------- | ----------------------- |
| _TODO_                                  | _TODO_   | _TODO_        | _TODO_                      | _TODO_                  |

## 3. Notes / future issues

<!-- When there are no unresolved matters, replace the table with “None”. Change `_TODO_` in the open question to `_UNDECIDED_` for a matter waiting for a decision and to `_ASSUMPTION_` for a provisional value, and always fill in the decision maker and the decision timing. -->

| Open question   | Affected scenario IDs and impact on acceptance | Owner and decision maker | Decision timing and resolution condition | Where it is tracked |
| --------------- | ---------------------------------------------- | ------------------------ | ---------------------------------------- | ------------------- |
| _TODO_: _ISSUE_ | _TODO_                                         | _TODO_                   | _TODO_                                   | _TODO_              |
