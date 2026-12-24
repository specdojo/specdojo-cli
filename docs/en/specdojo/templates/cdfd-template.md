---
specdojo:
  id: specdojo:cdfd-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: cdfd-_GROUP_ID_
      type: flow
      status: draft
      rulebook: specdojo:cdfd-rulebook
      based_on:
        - cdfd-overview
      supersedes: []
  translated_from:
    locale: ja
    source_hash: 9ce9a9cc5b2608dff86d273480e45596a314dfe41cbb5e2b9c224ab8e2aea4e7
    date: "2026-12-22"
---

# Conceptual Data Flow Diagram (by Process Group): _GROUP_NAME_

_TODO_: Show in one sentence which process group (_AREA_ID_RANGE_) of the CDFD overview (`cdfd-overview`) this document details.

## 1. Purpose

_TODO_: Write in one or two sentences in which situation of use (such as agreeing on business boundaries, or input to subsequent design) and for deciding what the document is used, regarding the internal flow of the target group, the handovers between areas, the key exceptions, and the delegation outside the group. Do not write the assignment of roles that create, check, or approve the document.

## 2. Scope of application

- **Scope**: The _GROUP_NAME_ group (_AREA_ID_RANGE_) from _START_EVENT_ to _END_EVENT_. _TODO_: Write the target period and the organization and system boundary in one line.
- **Out of scope**: _TODO_: Show in one line the auxiliary operations and implementation details, the responsibilities of other groups (`cdfd-_OTHER_GROUP_`), the cross-group use cases (`cdfd-uc-_TOPIC_`), and the STSD that status definitions and transitions are left to; refer to the CDFD overview for common principles such as the division of responsibilities between humans and AI agents.

## 3. Process areas

The _GROUP_NAME_ group inherits _AREA_COUNT_ areas from the CDFD overview. The CDFD overview is the authoritative source for area IDs, names, business purposes, main owners, and starting events, and the conceptual data flow is the authoritative source for handovers; this section defines the processes of each area.

<!-- Repeat a 3.n section for each area that belongs to the target group. Place only the process table in each section; do not place a summary sentence of the area or bullet lists of main inputs, main outputs, or data stores. -->

### 3.1. _AREA_NAME_ (_AREA_ID_)

| Process ID     | Process        | Business purpose   | Main owner   | Start condition   | Completion condition   | Requirement level |
| -------------- | -------------- | ------------------ | ------------ | ----------------- | ---------------------- | ----------------- |
| `_PROCESS_ID_` | _PROCESS_NAME_ | _BUSINESS_PURPOSE_ | _OWNER_ROLE_ | _START_CONDITION_ | _COMPLETION_CONDITION_ | _REQUIREMENT_     |

### 3.2. _AREA_NAME_ (_AREA_ID_)

| Process ID     | Process        | Business purpose   | Main owner   | Start condition   | Completion condition   | Requirement level |
| -------------- | -------------- | ------------------ | ------------ | ----------------- | ---------------------- | ----------------- |
| `_PROCESS_ID_` | _PROCESS_NAME_ | _BUSINESS_PURPOSE_ | _OWNER_ROLE_ | _START_CONDITION_ | _COMPLETION_CONDITION_ | _REQUIREMENT_     |

<!-- Make the process ID the form P-01-01, which adds a two-digit branch number to the ID of the area it belongs to. Place at least one process in each area, and add every process one row at a time. For the completion condition, write a fact that can be judged yes / no from the finalization of the main output or the authoritative source. Choose the requirement level from Required / Conditional / Optional; for conditional and optional processes, also write the normal handling when not started in the same cell. When a required process ends normally with 0 items, also write the completion for 0 items in the completion condition. For a group with a single area, delete section 3.2. -->

## 4. Data stores

From “Data stores” in the CDFD overview, show only the rows that the _GROUP_NAME_ group reads or writes, with the same names and categories. Each row corresponds to the node of the same name in the conceptual data flow.

### 4.1. Master and configuration data

| Data store        | Read/write                  | Use in this group |
| ----------------- | --------------------------- | ----------------- |
| _DATA_STORE_NAME_ | _READ_WRITE_CLASSIFICATION_ | _USAGE_           |

### 4.2. Transaction data

| Data store        | Read/write                  | Use in this group |
| ----------------- | --------------------------- | ----------------- |
| _DATA_STORE_NAME_ | _READ_WRITE_CLASSIFICATION_ | _USAGE_           |

<!-- Make “Read/write” one of Read / Update / Read and update. Delete the whole section of a category that has no matching row. Place a storage location of goods in the same category as in the CDFD overview, and write in the use that it is a handover of physical items. -->

## 5. Conceptual data flow

_TODO_: Make each table row in “Process areas” one vertical line for the process, and connect the handovers between areas in the same group, the starting events, each row of “Data stores”, the necessary external parties, and the delegation targets outside the group. For conditional and optional processes, make it possible to follow both the path on which they are started and the path that completes normally without starting them. Divide the diagrams by area, or by processes whose business is of a similar nature. Also divide a diagram when it has more than 15 processes. Write the handovers from the top in the order they occur, and add a step number to the beginning of each label, so that who hands over what, and in what order, can be read.

### 5.1. _FLOW_SCOPE_NAME_ (_AREA_ID_RANGE_)

<!-- The following is an example in D2. Follow the declaration in “Legend (common to this product)” of the CDFD overview for the notation. When the legend declares D2, follow specdojo:cdfd-d2-sequence-rulebook; when the legend declares Mermaid, when no notation is declared, or when there is no legend, replace this diagram with a Mermaid sequenceDiagram that follows specdojo:cdfd-mermaid-sequence-rulebook. For the classes of colors and lines, use the names in “Rules for colors and lines” of specdojo:cdfd-d2-rulebook, replace GROUP in process_GROUP and flow_GROUP with the slugs of the target group and the delegation target groups, and match the colors to the assignment in the legend of the CDFD overview. Delete the vertical lines, lines, and classes of the template that the target group does not use; use the material_flow class for lines that hand over goods, and the physical_store class for storage locations of physical items. -->

<!-- Conventions for vertical lines and numbers: declare the external parties and delegation target groups that are sources of input at the left end, then the processes in the order in which they first appear in the steps, then the data stores and physical storage, and at the right end the external parties and delegation target groups that only receive output. Make the process heading “emoji process name\nprocess ID (main owner)”. Do not make a starting event a vertical line; make it an event_flow dotted line from the party that caused the event to the process it starts, named “number. ⚡ sentence of the occurrence”. Make the lines of information and goods that went into the event lines to the process it starts. Number from 1 in each diagram, one by one in the order the handovers occur; also count reads and updates of data stores and the dotted lines of starting events, and do not combine handovers. When paths branch on a condition, number continuously up to the branch, and after the branch give continuing numbers path by path, beginning with the path written first. Follow the adopted sequence diagram notation rules for events that no party caused, for numbers after a merge, and for paths that end normally with 0 items. Write returns with -> from the giving side to the receiving side as well, and do not use groups, spans, or lines for layout control. -->

```d2
shape: sequence_diagram

classes: {
  process_GROUP: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fff3e0"
      stroke: "#ef6c00"
      font-color: "#000000"
    }
  }
  store_master: {
    shape: cylinder
    style: {
      fill: "#e8f5e9"
      stroke: "#43a047"
      font-color: "#000000"
    }
  }
  store_transaction: {
    shape: cylinder
    style: {
      fill: "#c8e6c9"
      stroke: "#2e7d32"
      font-color: "#000000"
    }
  }
  physical_store: {
    shape: rectangle
    style: {
      border-radius: 20
      fill: "#c8e6c9"
      stroke: "#2e7d32"
      font-color: "#000000"
    }
  }
  actor: {
    shape: rectangle
    style: {
      fill: "#f5f7fa"
      stroke: "#607d8b"
      font-color: "#000000"
    }
  }
  flow_GROUP: {
    style: {
      stroke: "#ef6c00"
      stroke-width: 2
    }
  }
  flow_actor: {
    style: {
      stroke: "#607d8b"
      stroke-width: 2
    }
  }
  read_flow: {
    style: {
      stroke: "#78909c"
      stroke-width: 1
    }
  }
  material_flow: {
    style: {
      stroke: "#6d4c41"
      stroke-width: 4
    }
  }
  event_flow: {
    style: {
      stroke: "#f9a825"
      stroke-width: 2
      stroke-dash: 5
    }
  }
}

external: "_EXTERNAL_NAME_" { class: actor }
process: "_PROCESS_NAME_\n_PROCESS_ID_ (_OWNER_ROLE_)" { class: process_GROUP }
master_store: "_MASTER_STORE_NAME_" { class: store_master }
transaction_store: "_TRANSACTION_STORE_NAME_" { class: store_transaction }

external -> process: "1. _EVENT_INPUT_LABEL_" { class: flow_actor }
external -> process: "2. ⚡ _START_EVENT_" { class: event_flow }
master_store -> process: "3. _REFERENCE_LABEL_" { class: read_flow }
process -> transaction_store: "4. _OUTPUT_LABEL_" { class: flow_GROUP }
```

_TODO_: Write where the legend comes from. When the CDFD overview has “Legend (common to this product)”, refer to that section; otherwise write “Node shapes, line types, colors, and emoji follow the default legend of `specdojo:cdfd-mermaid-rulebook`”. Then write, in one or two sentences, the line types used (the line classes for D2; `->>`, `-->>`, and `--)` for Mermaid), the omitted inputs and outputs and the reason, the vertical lines shared with other diagrams, and that the internal processing of other groups is omitted. For a diagram whose paths branch on a condition, also write the range of numbers for each path. Do not line up status names as nodes, and do not draw transitions between statuses.

<!-- When one diagram is enough, delete the heading of 5.1 and place the diagram directly under the section. When dividing into multiple diagrams, repeat the same “heading + diagram + note directly after it” as 5.2 and later. -->

## 6. Main inputs and outputs of individual processes

### 6.1. _PROCESS_SCOPE_NAME_ (_AREA_ID_RANGE_)

_TODO_: Summarize in one sentence the areas or business grouping that this table covers. Do not duplicate the business purpose, main owner, start condition, or requirement level in the tables of “Process areas”.

| Process ID     | Process        | Main inputs   | Main outputs   | Data store    |
| -------------- | -------------- | ------------- | -------------- | ------------- |
| `_PROCESS_ID_` | _PROCESS_NAME_ | _MAIN_INPUTS_ | _MAIN_OUTPUTS_ | _DATA_STORES_ |

<!-- Create the same sections as the units into which the conceptual data flow is divided, and add every process to exactly one of the tables, one row at a time. -->

## 7. References to status transitions

_TODO_: When there are processes that change a status, fill in the following table. Do not write status names, status descriptions, source and target statuses, or transition conditions in the CDFD. When there is no process that changes a status, write that fact and the basis for confirming it in one sentence, and delete the table. If the STSD has not been created, write the planned ID in backticks and keep the table.

| Target         | Process that changes the status | Status definition (STSD) |
| -------------- | ------------------------------- | ------------------------ |
| _STATE_TARGET_ | `_PROCESS_ID_`                  | `stsd-_TERM_`            |

## 8. Key exceptions and delegation outside the group

### 8.1. Key exceptions

| Exception ID     | Target process | Detection condition   | Stopping range   | Handling in this group | Condition to continue or resume |
| ---------------- | -------------- | --------------------- | ---------------- | ---------------------- | ------------------------------- |
| `_EXCEPTION_ID_` | `_PROCESS_ID_` | _DETECTION_CONDITION_ | _STOPPING_SCOPE_ | _EXCEPTION_HANDLING_   | _RESUME_OR_HANDOFF_CONDITION_   |

<!-- Make the exception ID the form E-01-01, using the number of the area that detects it first, and add the key exceptions one row at a time. In the stopping range, write the subsequent processes, outputs, and delegations that must not be finalized or started. When there are 0 key exceptions, delete the table and leave one sentence with the range in which the normal path, conditional processes, and update failures were checked and the conclusion that nothing applies. -->

### 8.2. Delegation outside the group

| Delegated to         | Matter delegated           | Information handed over | Condition for returning to this group |
| -------------------- | -------------------------- | ----------------------- | ------------------------------------- |
| `cdfd-_OTHER_GROUP_` | _DELEGATED_RESPONSIBILITY_ | _HANDOFF_INFORMATION_   | _RETURN_CONDITION_                    |
| `cdfd-uc-_TOPIC_`    | _CROSS_GROUP_SEQUENCE_     | _HANDOFF_INFORMATION_   | _RETURN_CONDITION_                    |

<!-- Do not place handovers between areas in the same group in this table; draw them in the conceptual data flow. Show the ID in backticks also when the delegation target has not been created, and do not expand the internal processes of other groups. When there are 0 delegations outside the group, delete the table and leave one sentence with the range in which the out-of-scope responsibilities of other groups and cross-group use cases were checked and the conclusion that nothing applies. -->

<!-- Add the following section only when there are unresolved matters. When you add it, make the section number 9. When there are none, delete the whole section.

## 9. Unresolved matters

| Open question       | Affected areas, processes, exceptions, and delegations |
| ------------------- | ------------------------------------------------------ |
| _UNDECIDED_: _TODO_ | _IMPACTED_IDS_OR_TARGETS_                              |

-->
