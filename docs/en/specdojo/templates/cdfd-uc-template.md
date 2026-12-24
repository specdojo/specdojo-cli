---
specdojo:
  id: specdojo:cdfd-uc-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: cdfd-uc-_TOPIC_
      type: flow
      status: draft
      rulebook: specdojo:cdfd-uc-rulebook
      based_on:
        - cdfd-overview
      supersedes: []
  translated_from:
    locale: ja
    source_hash: 72f1ab35a2c117312239bbe53ffdcd86f72e40aa4d202736d64e225379b258a0
    date: "2026-12-23"
---

# Conceptual Data Flow Diagram (by Use Case): _USE_CASE_NAME_

_TODO_: Show in one sentence the use case or stream that case `_CASE_ID_` of the CDFD overview covers.

## 1. Purpose

_TODO_: Write in one or two sentences what the business is for, and what it accomplishes, from which occurrence through to which outcome. Do not write the approval, design, or checking work of the readers.

## 2. Scope of application

- **Scope**: Case `_CASE_ID_` “_USE_CASE_NAME_”, from _START_EVENT_ to _END_EVENT_. _TODO_: Write the participating units and the necessary organization and system boundary in one line.
- **Out of scope**: _TODO_: Show in one line what is out of scope according to “Choosing the drawing style” in the rulebook, the auxiliary operations and implementation details, and the STSD that status definitions and transitions are left to; refer to the CDFD overview for the common division of responsibilities.

<!-- In based_on and the body, refer to the CDFD overview or successor documents that are in effect, and do not refer to deprecated documents. Use the specdojo.id of the document as is for the reference ID; in the body, use a wikilink for an existing document and the ID in inline code for a document that has not been created. -->

## 3. Process areas

_TODO_: Show the order of the normal path of case `_CASE_ID_`. The CDFD overview is the authoritative source for the names and the division into areas, the tables in this section for the roles, and the diagrams for the handovers.

<!-- Follow “Choosing the drawing style” in the rulebook, and place a section for each of the same groups or categories as in the CDFD overview. Place only the role table in each section, and do not place bullet lists of main inputs or main outputs. The following is an example with representative nodes of groups. When the unit is an area, change “Areas it contains” to “Process area”, and write the P-xx area name. Add PDCA as a separate column only when necessary, and do not put it in the group or category column. -->

<!-- Draw the inside of an area that multiple streams pass through in common in only one place: the CDFD overview or the detailed document of that area. In the other detailed documents, draw only one node and the handover lines, and show the authoritative source for the inside in “Reference” of the role table. For a set of areas as well, write the name in the CDFD overview together with the IDs of the areas it contains. -->

### 3.1. _GROUP_OR_CATEGORY_NAME_ (_AREA_ID_RANGE_)

| Order | Process group or category | Areas it contains | Role across the use case | Reference                   |
| ----- | ------------------------- | ----------------- | ------------------------ | --------------------------- |
| 1     | _GROUP_OR_CATEGORY_NAME_  | `_AREA_ID_RANGE_` | _RESPONSIBILITY_         | _TODO_: Reference in effect |

### 3.2. _GROUP_OR_CATEGORY_NAME_ (_AREA_ID_RANGE_)

| Order | Process group or category | Areas it contains | Role across the use case | Reference                   |
| ----- | ------------------------- | ----------------- | ------------------------ | --------------------------- |
| 2     | _GROUP_OR_CATEGORY_NAME_  | `_AREA_ID_RANGE_` | _RESPONSIBILITY_         | _TODO_: Reference in effect |

## 4. Data stores

From the CDFD overview, show only the authoritative sources that this case refers to or updates, with the same names and categories.

### 4.1. Master and configuration data

| Data store          | Related participating units   | Use across the use case |
| ------------------- | ----------------------------- | ----------------------- |
| _MASTER_STORE_NAME_ | _PARTICIPANT_NAME_OR_AREA_ID_ | _USAGE_                 |

### 4.2. Transaction data

| Data store               | Related participating units   | Use across the use case |
| ------------------------ | ----------------------------- | ----------------------- |
| _TRANSACTION_STORE_NAME_ | _PARTICIPANT_NAME_OR_AREA_ID_ | _USAGE_                 |

<!-- Delete the whole section of a category that has no matching row. Make the rows correspond to the data stores in the diagrams, and do not add new names or categories only to this document. -->

## 5. Conceptual data flow

### 5.1. _BUSINESS_FLOW_TITLE_

_TODO_: Write in one sentence the flow or relationship that can be read from the diagram. Word the title in business terms, such as “From filing to the completion record”.

<!-- Draw it as a sequence diagram (specdojo:cdfd-d2-sequence-rulebook; when Mermaid is declared or no notation is declared, replace it with a sequenceDiagram that follows specdojo:cdfd-mermaid-sequence-rulebook). Write shape: sequence_diagram at the beginning, and do not write direction. Declare the vertical lines in this order: the starting occurrence (leftmost), the participating units (in the order the normal path passes them), the external parties, the data stores and physical storage, and the ending occurrence (rightmost). Write the handovers from the top in the order they occur. Only the top-to-bottom arrangement of the arrows shows the order, so do not add step numbers; write returns with -> from the giving side to the receiving side as well, not with a <- b; and do not use lines for layout control, groups, or spans. In classes, define only the classes of the vertical lines and lines that are used, with the names in “Rules for colors and lines” of specdojo:cdfd-d2-rulebook, and replace GROUP in process_GROUP and flow_GROUP with the slug of the group of the participating unit. Do not place an area or a legend. Make each event a short sentence with one occurrence per node, and if it is long, keep the original wording and break the line. Use the same wording as the tables in the CDFD overview for the entry of a stream, and separate multiple occurrences. Do not place events for handover conditions, handover IDs, or an Orchestrator. Match the actual colors to the legend of the CDFD overview. -->

<!-- The following example has no emoji. Match whether nodes have emoji, and which emoji are assigned, to the legend of the CDFD overview, and keep them consistent in all diagrams of the normal path and the returns and across streams. When the policy in the legend is to add emoji, apply them to all target nodes in both diagrams, and use the same emoji for the same target. -->

```d2
shape: sequence_diagram

classes: {
  process_SOURCE_GROUP: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fff3e0"
      stroke: "#ef6c00"
      font-color: "#000000"
    }
  }
  process_TARGET_GROUP: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#e3f2fd"
      stroke: "#1565c0"
      font-color: "#000000"
    }
  }
  event: {
    shape: hexagon
    style: {
      fill: "#fffde7"
      stroke: "#f9a825"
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
  flow_SOURCE_GROUP: {
    style: {
      stroke: "#ef6c00"
      stroke-width: 2
    }
  }
  flow_TARGET_GROUP: {
    style: {
      stroke: "#1565c0"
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

start: "_START_EVENT_" { class: event }
source: "_SOURCE_GROUP_NAME_\n_SOURCE_AREA_ID_RANGE_" { class: process_SOURCE_GROUP }
target: "_TARGET_GROUP_NAME_\n_TARGET_AREA_ID_RANGE_" { class: process_TARGET_GROUP }
master_store: "_MASTER_STORE_NAME_" { class: store_master }
transaction_store: "_TRANSACTION_STORE_NAME_" { class: store_transaction }
end: "_END_EVENT_" { class: event }

start -> source: "Start condition" { class: event_flow }
master_store -> source: "_REFERENCE_INFORMATION_" { class: read_flow }
source -> target: "_TRANSFER_INFORMATION_" { class: flow_SOURCE_GROUP }
target -> transaction_store: "_RESULT_INFORMATION_" { class: flow_TARGET_GROUP }
target -> end: "_COMPLETION_INFORMATION_" { class: flow_TARGET_GROUP }
```

_TODO_: Write a short note that refers to “Legend (common to this product)” in the CDFD overview, the line types used, the range left to other diagrams or to the authoritative source for the inside, and, when you divide the diagram, the shared nodes.

<!-- When the unit is an area, replace the labels of source / target with the P-xx area names. Apply the material_flow class to lines that hand over goods, and use the physical_store class for storage locations of physical items. Delete the nodes, lines, and classes of the template that the target case does not use. Divide the diagram by consecutive business stage according to the guideline for division in the rulebook (more than 15 lines in one diagram, or a total of 10 or more inputs and outputs at one node) and how hard it is to read; do not remove necessary lines, and make the connection traceable through shared nodes with the same name and area IDs. Do not create handover IDs. -->

<!-- Draw all the returns on exceptions within the scope in the following section, without narrowing them down by importance. Delete the whole section only when there are no returns. Leave the inside of an area that is passed through in common to its single authoritative source, but draw the information returned from the area to the outside. Do not create “Handover” or “Where exceptions return to” sections, or condition tables. -->

### 5.2. Returns on exceptions

_TODO_: Write in one sentence what can be read from the diagram about where a shortage or mismatch is returned.

```d2
shape: sequence_diagram

classes: {
  process_SOURCE_GROUP: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fff3e0"
      stroke: "#ef6c00"
      font-color: "#000000"
    }
  }
  process_TARGET_GROUP: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#e3f2fd"
      stroke: "#1565c0"
      font-color: "#000000"
    }
  }
  flow_SOURCE_GROUP: {
    style: {
      stroke: "#ef6c00"
      stroke-width: 2
    }
  }
  flow_TARGET_GROUP: {
    style: {
      stroke: "#1565c0"
      stroke-width: 2
    }
  }
}

source: "_SOURCE_GROUP_NAME_\n_SOURCE_AREA_ID_RANGE_" { class: process_SOURCE_GROUP }
target: "_TARGET_GROUP_NAME_\n_TARGET_AREA_ID_RANGE_" { class: process_TARGET_GROUP }

target -> source: "_RETURN_INFORMATION_" { class: flow_TARGET_GROUP }
source -> target: "_CORRECTED_INFORMATION_" { class: flow_SOURCE_GROUP }
```

_TODO_: Refer to the legend of the CDFD overview, and note briefly the participating units shared with the normal diagram and the other return diagrams, and the range left to other diagrams or to the authoritative source for the inside. When you do not use flows of goods, write “`->` is a flow of information or execution requests. Flows of goods are out of scope in this diagram”.

<!-- Point a return to the participating unit responsible for completing the information or deciding again, and make the information returned and the information presented again the noun labels of the lines. When there are many lines, follow the guideline for division in the rulebook, divide the diagrams of this section by where they return to or by business stage, and do not remove necessary returns. Give each diagram a title that shows what is returned and a one-sentence explanation, and make the connection traceable through shared nodes. Do not place condition events or internal retry procedures. -->

<!-- Use the following section only when there are unresolved matters, and delete the whole section when there are none. -->

## 6. Unresolved matters

| Open question       | Affected cases and participating units      |
| ------------------- | ------------------------------------------- |
| _UNDECIDED_: _TODO_ | `_CASE_ID_` / _PARTICIPANT_NAME_OR_AREA_ID_ |
