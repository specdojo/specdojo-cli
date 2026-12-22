---
specdojo:
  id: specdojo:cxd-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: architecture
      status: draft
      rulebook: specdojo:cxd-rulebook
      part_of: []
      based_on: _BASED_ON_
      supersedes: []
  translated_from:
    locale: ja
    source_hash: 5b1ba6d4b49bb3337051fe417dd4ff8a54a226ffd1790309ca262836f81f0b16
    date: "2026-12-23"
---

# _DELIVERABLE_NAME_

## 1. Overview

_TODO_: Fill in the purpose of the target system, the value it provides, and the scope of the diagram in one to three sentences.

| Intended audience | Issues and concerns | What to check in this diagram |
| ----------------- | ------------------- | ----------------------------- |
| _STAKEHOLDER_     | _CONCERN_           | _CONFIRMATION_                |

_TODO_: Show what is out of scope in this diagram, and where the details of the internal structure, operation, and integration are left.

## 2. C4 context diagram (Mermaid)

<!-- Add and remove Persons, external systems, and relationships according to the target, and map them to the tables. When no party applies, fill in the reason in the body. -->

```mermaid
flowchart LR
  person["👤 _PERSON_NAME_"]
  subgraph boundary["Target system"]
    target("_SYSTEM_NAME_")
  end
  external["_EXTERNAL_SYSTEM_NAME_"]

  person -->|"_USE_LABEL_"| target
  target -->|"_DEPENDENCY_LABEL_"| external

  classDef person fill:#fff3bf,stroke:#f08c00,color:#000;
  classDef system fill:#d0ebff,stroke:#1c7ed6,color:#000;
  classDef external fill:#e9ecef,stroke:#495057,color:#000;
  class person person;
  class target system;
  class external external;
  style boundary fill:#ffffff,fill-opacity:0,stroke:#868e96,stroke-width:1px,stroke-dasharray: 5 5;
```

_TODO_: Fill in, in one to three sentences, the notes necessary for reading the diagram, such as the direction of the arrows and the omission of responses.

## 3. Definitions of elements and boundaries

### 3.1. Target system and system boundary

| Item                                                            | Content                     |
| --------------------------------------------------------------- | --------------------------- |
| System name                                                     | _SYSTEM_NAME_               |
| Core responsibilities provided                                  | _CORE_RESPONSIBILITY_       |
| Range included in the boundary                                  | _IN_SCOPE_                  |
| Range left outside the boundary (out of scope and delegated to) | _OUT_OF_SCOPE_AND_DELEGATE_ |

### 3.2. Person (people and roles)

| Person (label in the diagram) | Corresponding role   | Purpose of use and main involvement | Point of contact at the boundary |
| ----------------------------- | -------------------- | ----------------------------------- | -------------------------------- |
| _PERSON_NAME_                 | _ROLE_OR_USER_GROUP_ | _USE_PURPOSE_                       | _BOUNDARY_TOUCHPOINT_            |

### 3.3. External Software System (external systems)

| External system (label in the diagram) | Category and position  | Demarcation of responsibilities with the target system | Impact and handling when absent or failing |
| -------------------------------------- | ---------------------- | ------------------------------------------------------ | ------------------------------------------ |
| _EXTERNAL_SYSTEM_NAME_                 | _DEPENDENCY_CONDITION_ | _RESPONSIBILITY_BOUNDARY_                              | _FAILURE_IMPACT_                           |

### 3.4. Relationship (relationships and interaction contracts)

| Relationship ID | Starting point → End point             | Label in the diagram | Main points of the information and control exchanged | Integration method and boundary | Authoritative source and related specifications |
| --------------- | -------------------------------------- | -------------------- | ---------------------------------------------------- | ------------------------------- | ----------------------------------------------- |
| `REL-01`        | _PERSON_NAME_ → _SYSTEM_NAME_          | _USE_LABEL_          | _USER_INPUT_OUTPUT_                                  | _USER_CHANNEL_                  | _USER_SPEC_REFERENCE_                           |
| `REL-02`        | _SYSTEM_NAME_ → _EXTERNAL_SYSTEM_NAME_ | _DEPENDENCY_LABEL_   | _EXTERNAL_INPUT_OUTPUT_                              | _INTEGRATION_CHANNEL_           | _INTERFACE_SPEC_REFERENCE_                      |

## 4. Technical premises, constraints, and verification viewpoints

### 4.1. Technical premises and constraints

- _EXECUTION_OR_COMMUNICATION_CONSTRAINT_
- _TRUST_OR_APPROVAL_CONSTRAINT_
- _EXTERNAL_DEPENDENCY_PRECONDITION_

### 4.2. Verification viewpoints for the system boundary and external dependencies

| Check category   | Target relationship and boundary | Verification viewpoint |
| ---------------- | -------------------------------- | ---------------------- |
| _CHECK_CATEGORY_ | _RELATIONSHIP_OR_BOUNDARY_       | _OBSERVABLE_CHECK_     |

## 5. Notes / future issues

<!-- When there are no references that have not been created, undecided boundaries, or future issues, delete this section. -->

| Target and open question | Range of impact | Resolution condition and where it is handed over |
| ------------------------ | --------------- | ------------------------------------------------ |
| _OPEN_TOPIC_             | _IMPACT_        | _RESOLUTION_AND_DESTINATION_                     |
