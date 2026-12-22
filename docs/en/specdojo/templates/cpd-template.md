---
specdojo:
  id: specdojo:cpd-template
  type: template
  status: draft
  rulebook: specdojo:cpd-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: architecture
      status: draft
      owner: ARC
      rulebook: specdojo:cpd-rulebook
      part_of: []
      based_on: _BASED_ON_
      supersedes: []
  translated_from:
    locale: ja
    source_hash: 2a5152839a89e09fa509fd7f4ea3625efc12e749c8abf2ed9148ddf18656dedb
    date: "2026-12-23"
---

# _DELIVERABLE_NAME_

## 1. Overview

_TODO_: Fill in the reference to the higher-level container diagram, the target container, the purpose of the division and its use as design input, and what is out of scope. For the business issues of the intended audience, the impact of leaving them unaddressed, and the expected value and success criteria, refer to the corresponding places in the higher-level needs and purpose.

_TODO_: Distinguish a proposed design from a confirmed structure of the implementation. Mark an unconfirmed division as _ASSUMPTION_:, and fill in its impact and where to confirm it in “Notes / future issues”.

_TODO_: Fill in in which usage situation, and for deciding what about dividing and integrating components, the document is used, and to whom, in which medium, and in what range it is published.

## 2. C4 component diagram (Mermaid)

<!-- Add and remove elements and relationships to match the target. Do not reuse the connections in the following diagram as a finalized design. Match whether stores and external systems are inside or outside to the boundary in the higher-level diagram. -->

```mermaid
flowchart LR
  person["👤 _PERSON_ROLE_"]
  subgraph boundary["_CONTAINER_NAME_"]
    entry("_ENTRY_COMPONENT_")
    domain("_DOMAIN_COMPONENT_")
    adapter("_ADAPTER_COMPONENT_")
  end
  store[("_STORE_NAME_")]
  external["_EXTERNAL_NAME_"]

  person -->|"REL-01 _USE_LABEL_"| entry
  entry -->|"REL-02 _REQUEST_LABEL_"| domain
  domain -->|"REL-03 _DEPENDENCY_LABEL_"| adapter
  domain -->|"REL-04 _STORE_LABEL_"| store
  adapter -->|"REL-05 _EXTERNAL_LABEL_"| external

  classDef person fill:#fff3bf,stroke:#f08c00,color:#000;
  classDef system fill:#d0ebff,stroke:#1c7ed6,color:#000;
  classDef external fill:#e9ecef,stroke:#495057,color:#000;
  class person person;
  class entry,domain,adapter system;
  class store,external external;
  style boundary fill:#ffffff,fill-opacity:0,stroke:#868e96,stroke-width:1px,stroke-dasharray: 5 5;
```

_TODO_: Fill in the meaning of the arrows, the handling of responses, and the reason for choosing the main paths and the range omitted.

## 3. Definitions of elements and boundaries

### 3.1. Target container boundary and users

_TODO_: Fill in the responsibilities included in the boundary, the other containers, stores, and external systems that remain outside the boundary, and the correspondence with the higher-level diagram.

| Person in the higher-level diagram | Point of contact in this diagram and results checked |
| ---------------------------------- | ---------------------------------------------------- |
| _PERSON_ROLE_                      | _CONTACT_AND_RESULT_                                 |

<!-- When no Person applies, delete the table and write the reason. -->

### 3.2. Components and logical placement

| Component        | Own responsibility | Main input → output | Logical placement and boundary |
| ---------------- | ------------------ | ------------------- | ------------------------------ |
| _COMPONENT_NAME_ | _RESPONSIBILITY_   | _INPUT_ → _OUTPUT_  | _LOGICAL_PLACEMENT_            |

_TODO_: Fill in the rationale for adopting the main divisions, sharing, and dependencies, mapped to the higher-level business purpose or technical constraints. When you show the correspondence with the implementation placement, fill in the basis for confirming it, and leave unconfirmed correspondences in “Notes / future issues”.

### 3.3. Stores and external dependencies

| Element and category    | Content held or responsibility left to it | Conditions for use and impact of failure |
| ----------------------- | ----------------------------------------- | ---------------------------------------- |
| _ELEMENT_NAME_AND_KIND_ | _CONTENTS_OR_RESPONSIBILITY_              | _CONDITION_AND_FAILURE_IMPACT_           |

<!-- When stores or external dependencies do not apply, write the reason. -->

### 3.4. Relationships and authoritative sources for details

| Relationship ID | Starting point → End point               | Information exchanged and conditions   | Authoritative source for details |
| --------------- | ---------------------------------------- | -------------------------------------- | -------------------------------- |
| `REL-01`        | _PERSON_ROLE_ → _ENTRY_COMPONENT_        | _USE_INFORMATION_AND_CONDITION_        | _USE_DETAIL_SOURCE_              |
| `REL-02`        | _ENTRY_COMPONENT_ → _DOMAIN_COMPONENT_   | _REQUEST_INFORMATION_AND_CONDITION_    | _REQUEST_DETAIL_SOURCE_          |
| `REL-03`        | _DOMAIN_COMPONENT_ → _ADAPTER_COMPONENT_ | _DEPENDENCY_INFORMATION_AND_CONDITION_ | _ADAPTER_DETAIL_SOURCE_          |
| `REL-04`        | _DOMAIN_COMPONENT_ → _STORE_NAME_        | _STORE_INFORMATION_AND_CONDITION_      | _STORE_DETAIL_SOURCE_            |
| `REL-05`        | _ADAPTER_COMPONENT_ → _EXTERNAL_NAME_    | _EXTERNAL_INFORMATION_AND_CONDITION_   | _EXTERNAL_DETAIL_SOURCE_         |

<!-- Add and remove rows to match the diagram, and map the IDs and end points of all relationships. Leave values, syntax, and structures to the authoritative sources for details; use a link by document ID if the document exists, and a provisional reference in backticks if it has not been created. -->

## 4. Technical premises, constraints, and verification viewpoints

### 4.1. Technical premises and constraints

- _DEPENDENCY_CONSTRAINT_
- _PERSISTENCE_AND_DERIVED_DATA_BOUNDARY_
- _EXTERNAL_CALL_CONSTRAINT_

_TODO_: Fill in the range of subsequent deliverables, implementation, and verification that must be updated on a change, mapped to the affected elements and relationship IDs.

### 4.2. Verification targets between components

<!-- Map to the relationship IDs the conditions for the normal case and for failures and missing responses, and the observed results from which pass / fail can be judged. Leave the results of carrying them out in the execution record. -->

| Target relationship | Condition                    | Result to observe   |
| ------------------- | ---------------------------- | ------------------- |
| `_RELATION_ID_`     | _INPUT_OR_FAILURE_CONDITION_ | _OBSERVABLE_RESULT_ |

_TODO_: Refer to the evidence of the document checks and the rendering check.

## 5. Notes / future issues

<!-- When there are no assumptions or unconfirmed matters, omit the section. Distinguish open questions from determined facts with the common labels, and map them to the corresponding places in the diagram, relationships, and constraints. -->

| Target and category  | Impact and subsequent deliverables | Next action and resolution condition | Handed over to |
| -------------------- | ---------------------------------- | ------------------------------------ | -------------- |
| _TOPIC_AND_CATEGORY_ | _IMPACT_AND_DOWNSTREAM_DOCS_       | _NEXT_ACTION_AND_RESOLUTION_         | _DESTINATION_  |

_TODO_: Fill in the PJR references of the open questions to keep tracking, and the impact on whether follow-up work can start. Track the decision maker and the progress of approval in the PJR ticket.
