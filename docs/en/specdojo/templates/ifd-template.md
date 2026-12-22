---
specdojo:
  id: specdojo:ifd-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: architecture
      status: draft
      owner: ARC
      rulebook: specdojo:ifd-mermaid-rulebook
      part_of: []
      based_on: _BASED_ON_
      supersedes: []
  translated_from:
    locale: ja
    source_hash: 08e463b2590f6ec974deef2476cad46232daf854f8dcd867e2e62c34cfc43780
    date: "2026-12-23"
---

# _DELIVERABLE_NAME_

## 1. Overview

_TODO_: Fill in the reference to the higher-level structure diagram, the target environment, what is decided with this diagram, what is out of scope, and where the details are delegated.

_TODO_: When a revision or retirement changes the boundaries or paths, fill in what has to be updated and the impact: the higher-level structure and the integration design (ARC), the verification targets (QE), the monitoring and operation references (OPS), and the publication decision (PO).

## 2. Infrastructure diagram (Mermaid)

<!-- Add or remove boundaries, processes, and storage locations as the target needs. Also show paths that are assumptions near the diagram. -->

```mermaid
flowchart LR
  subgraph local["_EXECUTION_ENVIRONMENT_"]
    client["_PROCESS_ROLE_"]
    records("_RECORD_STORE_ROLE_")
  end
  subgraph external["_EXTERNAL_ZONE_"]
    service["_SERVICE_ROLE_"]
  end
  client -->|"PATH-01: _LOCAL_PURPOSE_"| records
  client -->|"PATH-02: _EXTERNAL_PURPOSE_"| service
```

_TODO_: Fill in the meaning of the frames, the direction of the arrows and the omission of responses, the meaning of the line types, and the assumptions. For a path that omits a relay, state the relay and the reachability conditions explicitly.

## 3. Definitions of placement and boundaries

| Environment and element in the diagram       | Higher-level element    | Managing party       | Information and reachability conditions |
| -------------------------------------------- | ----------------------- | -------------------- | --------------------------------------- |
| `_EXECUTION_ENVIRONMENT_` / `_PROCESS_ROLE_` | `_UPSTREAM_ELEMENT_`    | `_MANAGER_ROLE_`     | `_LOCAL_INFORMATION_AND_ACCESS_`        |
| `_RECORD_STORE_ROLE_`                        | `_UPSTREAM_STORE_`      | `_STORE_MANAGER_`    | `_RECORD_SCOPE_`                        |
| `_EXTERNAL_ZONE_` / `_SERVICE_ROLE_`         | `_UPSTREAM_DEPENDENCY_` | `_EXTERNAL_MANAGER_` | `_EXTERNAL_INFORMATION_AND_ACCESS_`     |

_TODO_: Fill in the higher-level elements left out of the diagram and the reasons, and, if there is an alternative placement, the conditions under which it applies and the elements it replaces.

## 4. Communication paths and information boundaries

| Path ID   | Starting point → end point               | Purpose and information  | Conditions of use and where details are delegated |
| --------- | ---------------------------------------- | ------------------------ | ------------------------------------------------- |
| `PATH-01` | `_PROCESS_ROLE_` → `_RECORD_STORE_ROLE_` | `_LOCAL_INFORMATION_`    | `_LOCAL_CONDITION_AND_SOURCE_`                    |
| `PATH-02` | `_PROCESS_ROLE_` → `_SERVICE_ROLE_`      | `_EXTERNAL_INFORMATION_` | `_EXTERNAL_CONDITION_AND_SOURCE_`                 |

## 5. Technical premises, constraints, and verification viewpoints

### 5.1. Technical premises and constraints

- _TODO_: Fill in the execution location, the range that can be written, and whether each external dependency is required.
- _TODO_: Fill in the premises for taking information from one managing party to another, for publication, and for authentication.
- _TODO_: Fill in the authoritative sources of the detailed settings, interaction contracts, and operations procedures, or where they are handed over if they are not yet in place.

### 5.2. Verification targets for boundaries and failures

_TODO_: Distinguish the range planned for verification from the range already verified, and when it has been verified, fill in the reference to the evidence.

| Target path or boundary | Failure condition and impact | Result to observe and what to isolate | Main role that checks |
| ----------------------- | ---------------------------- | ------------------------------------- | --------------------- |
| `_PATH_OR_BOUNDARY_`    | `_FAILURE_AND_IMPACT_`       | `_OBSERVABLE_RESULT_`                 | `_CHECK_ROLE_`        |

_TODO_: Fill in what is monitored, and the authoritative source that manages the thresholds, notification destinations, and recovery procedures, or where they are handed over.

## 6. Notes / future issues

<!-- Delete this section if there are no assumptions or unresolved matters. Attach a common label to each open question. Do not link to a delegated document that has not been created; write its reference name as code. -->

| Target and open question | Impact     | Owner          | Resolution condition and handover destination |
| ------------------------ | ---------- | -------------- | --------------------------------------------- |
| `_OPEN_TOPIC_`           | `_IMPACT_` | `_OWNER_ROLE_` | `_RESOLUTION_AND_DESTINATION_`                |
