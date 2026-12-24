---
specdojo:
  id: specdojo:cnd-template
  type: template
  status: draft
  rulebook: specdojo:cnd-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: architecture
      status: draft
      rulebook: specdojo:cnd-rulebook
      part_of: []
      based_on: _BASED_ON_
      supersedes: []
  translated_from:
    locale: ja
    source_hash: db590dc949b0621bb960b3def788367e4750450450f4eb1891a6570213fcbcfb
    date: "2026-12-23"
---

# _DELIVERABLE_NAME_

## 1. Overview

_TODO_: Fill in the target system, the correspondence to the higher-level context diagram, the purpose of the division, and what is out of scope. When you add a derived delivery path, explain how the scope differs.

_TODO_: Show the premises of execution and deployment. Write assumptions as `_ASSUMPTION_:`, and fill in the impact and where to confirm it in “Notes / future issues”.

_TODO_: Fill in the usage situation in which the document is used, and what it helps decide about placement and integration.

## 2. C4 container diagram (Mermaid)

<!-- Add and remove elements and relationships according to the target. When no Person, external system, or store applies, write the reason in the definition field. Do not treat the connections of the skeleton themselves as a decided structure. -->

```mermaid
flowchart LR
  person["👤 _PERSON_NAME_"]
  subgraph boundary["_SYSTEM_NAME_"]
    app1("_CONTAINER_ONE_")
    app2("_CONTAINER_TWO_")
    store[("_STORE_NAME_")]
  end
  external["_EXTERNAL_NAME_"]

  person -->|"_USE_LABEL_"| app1
  app1 -->|"_INTERNAL_LABEL_"| app2
  app2 -->|"_STORE_LABEL_"| store
  app2 -->|"_EXTERNAL_LABEL_"| external

  classDef person fill:#fff3bf,stroke:#f08c00,color:#000;
  classDef system fill:#d0ebff,stroke:#1c7ed6,color:#000;
  classDef external fill:#e9ecef,stroke:#495057,color:#000;
  class person person;
  class app1,app2,store system;
  class external external;
  style boundary fill:#ffffff,fill-opacity:0,stroke:#868e96,stroke-width:1px,stroke-dasharray: 5 5;
```

_TODO_: Explain the meaning of the arrows, the omission of responses, relationships that hold only at build time, and optional dependencies.

_TODO_: For the purposes of use and external dependencies in the higher-level diagram, fill in the containers in charge and the paths, and the reason why the paths that are not drawn are out of scope.

## 3. Definitions of elements and boundaries

### 3.1. Target system and system boundary

_TODO_: Fill in, as pairs, the responsibilities included inside the boundary and the processing left to the outside. Distinguish the physical placement from the boundary of responsibilities.

### 3.2. Person (people and roles)

| Person (label in the diagram) | Purpose of use and point of contact |
| ----------------------------- | ----------------------------------- |
| `_PERSON_NAME_`               | `_USE_PURPOSE_`                     |

### 3.3. Container (containers)

| Container (label in the diagram) | Responsibilities       | Technology category and premises of execution and deployment |
| -------------------------------- | ---------------------- | ------------------------------------------------------------ |
| `_CONTAINER_ONE_`                | `_RESPONSIBILITY_ONE_` | `_EXECUTION_ONE_`                                            |
| `_CONTAINER_TWO_`                | `_RESPONSIBILITY_TWO_` | `_EXECUTION_TWO_`                                            |

### 3.4. Data Store (data stores)

| Store (label in the diagram) | Information held and authoritative source | Boundaries of access and generated files |
| ---------------------------- | ----------------------------------------- | ---------------------------------------- |
| `_STORE_NAME_`               | `_PERSISTED_INFORMATION_`                 | `_READERS_WRITERS_AND_DERIVATIVES_`      |

### 3.5. External Software System (external systems)

| External system (label in the diagram) | Conditions of use and demarcation of responsibilities | Impact when absent or failing |
| -------------------------------------- | ----------------------------------------------------- | ----------------------------- |
| `_EXTERNAL_NAME_`                      | `_DEPENDENCY_CONDITION_AND_RESPONSIBILITY_`           | `_FAILURE_IMPACT_`            |

### 3.6. Relationship (relationships and interaction contracts)

<!-- Map the table to all relationships in the diagram, and make the endpoints and labels match. For the authoritative source for details, use a wikilink if the document exists, and write the ID or filename in inline code if it has not been created. Leave syntax, values, and data structures to the references. -->

| Relationship ID | Starting point → End point            | Label in the diagram | Method, conditions, and main points of the information | Authoritative source for details |
| --------------- | ------------------------------------- | -------------------- | ------------------------------------------------------ | -------------------------------- |
| `REL-01`        | `_PERSON_NAME_` → `_CONTAINER_ONE_`   | `_USE_LABEL_`        | `_USER_CHANNEL_AND_INFORMATION_`                       | `_USER_SPEC_REFERENCE_`          |
| `REL-02`        | `_CONTAINER_ONE_` → `_CONTAINER_TWO_` | `_INTERNAL_LABEL_`   | `_INTERNAL_CHANNEL_AND_TIMING_`                        | `_INTERNAL_SPEC_REFERENCE_`      |
| `REL-03`        | `_CONTAINER_TWO_` → `_STORE_NAME_`    | `_STORE_LABEL_`      | `_STORE_ACCESS_AND_TIMING_`                            | `_DATA_SPEC_REFERENCE_`          |
| `REL-04`        | `_CONTAINER_TWO_` → `_EXTERNAL_NAME_` | `_EXTERNAL_LABEL_`   | `_EXTERNAL_CHANNEL_AND_CONDITION_`                     | `_EXTERNAL_SPEC_REFERENCE_`      |

## 4. Technical premises, constraints, and verification viewpoints

### 4.1. Technical premises and constraints

- `_EXECUTION_AND_DEPLOYMENT_PRECONDITION_`
- `_BUILD_TIME_AND_RUNTIME_BOUNDARY_`
- `_LOCAL_REMOTE_AND_READ_WRITE_BOUNDARIES_`
- `_TRUST_AND_APPROVAL_CONSTRAINT_`

_TODO_: Of the input needed for the design of the placement, show what is not decided (such as the host, hosting destination, and connection method) separately from decided matters, and fill in the impact and resolution condition in “Notes / future issues”.

### 4.2. Verification targets between containers and for external dependencies

<!-- For the normal case, map the rows to all paths passed to the downstream integration verification. For save destinations and external dependencies, also distinguish the statuses when they are absent, fail, or have an unknown result. Add and remove rows for each target, and carry undetermined expected results over to “Notes / future issues”. -->

_TODO_: Fill in the conditions for judging the result of each row as Pass / Fail / not judged yet. Do not treat expected results that have not been confirmed on actual devices as verified.

| Check category             | Target relationship and boundary   | Result to observe                       |
| -------------------------- | ---------------------------------- | --------------------------------------- |
| Normal case                | `_RELATIONSHIP_OR_BOUNDARY_`       | `_NORMAL_RESULT_`                       |
| When absent or failing     | `_STORE_OR_EXTERNAL_RELATIONSHIP_` | `_UNAVAILABLE_OR_FAILED_RESULT_`        |
| When the result is unknown | `_STORE_OR_EXTERNAL_RELATIONSHIP_` | `_UNKNOWN_RESULT_AND_RETAINED_RECORDS_` |

_TODO_: According to “Verification and pre-approval check” in the rulebook, compare the rendered diagram with the definition tables, the relationship table, and this table, and fill in the check result (match, mismatch, or not judged yet, and the reason) for each of the scope and paths, the elements and boundaries, and the integration targets.

## 5. Notes / future issues

<!-- Delete the whole section only when there are no assumptions or undetermined matters. In the last column, fill in the resolution condition and the record it is transferred to, such as a PJR. Track the decision maker and the progress of approval in the register ticket it is transferred to. -->

| Target and open question | Range of impact | Resolution condition and where it is handed off |
| ------------------------ | --------------- | ----------------------------------------------- |
| `_OPEN_TOPIC_`           | `_IMPACT_`      | `_RESOLUTION_AND_RECORD_`                       |
