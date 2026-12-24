---
specdojo:
  id: specdojo:cdfd-overview-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: cdfd-overview
      type: flow
      status: draft
      rulebook: specdojo:cdfd-overview-rulebook
      based_on: []
      supersedes: []
  translated_from:
    locale: ja
    source_hash: 92372485ae161b00398102524f383a31186e911504c28999fa6fc4e106468762
    date: "2026-12-23"
---

# Conceptual Data Flow Diagram (Overview): _TARGET_NAME_

_TODO_: Define in one sentence what the target business or operation covers.

## 1. Purpose

As the big picture of the business or operation of _TARGET_NAME_, _TODO_: show in one or two sentences the relationship between the sets of process areas and the data that they read and write.

## 2. Scope of application

- The scope is _TODO_: write the start point, the end point, the target business operations, and the organization or system boundary.
- This document covers the division into process areas and the handovers between areas and data stores. The inside of each area (_TODO_: such as the operation steps, the content of updates, the processing branches, the processing that changes a status and its starting events, and the recovery steps for exceptions) is out of scope, and is detailed in the detailed CDFDs of the selected style. _TODO_: If there is work that is done only once, such as migration, write the documents that it is left to (`mip-index`, `dmd-_TERM_`). The Status Definition (STSD, `specdojo:stsd-rulebook`) is the authoritative source for the definitions and transitions of statuses, and the detailed CDFDs only refer to it.
- _TODO_: List the auxiliary operations, such as listing, searching, referring to a status, and validation, and write that they are not included as independent business flows and are treated as operations that support each area.
- For the division of responsibilities between humans and AI agents, _TODO_: refer to the corresponding policy document if there is one, as in `[[_AUTHORITY_:prj-overview|Project Overview]]`; otherwise write the principle in one sentence, such as “Humans are responsible for approval and completion decisions; creation and evaluation are done by people and can also be delegated to AI agents”.

## 3. Process areas

The business combines _AREA_COUNT_ process areas into _GROUP_COUNT_ process groups or categories. The tables in this document are the authoritative source for the definitions of areas, the diagrams in this document for the handovers, and the detailed CDFDs of the selected style for the inside of the areas.

<!-- Repeat a 3.n section for each process group in the process-group style, or for each category in the stream-based style. Keep them to 8 or fewer, and place only the area table in each section. PDCA (Plan, Do, Check, Action, Overall, and so on) can be added as an optional column. When the area IDs are not consecutive, write the range according to “File naming and IDs” in the rulebook. -->

### 3.1. _PROCESS_GROUP_NAME_ (_PROCESS_AREA_ID_ to _PROCESS_AREA_ID_)

<!-- prettier-ignore -->
| Area ID | Process area | Business purpose | Main owner | Starting event |
| --- | --- | --- | --- | --- |
| `_PROCESS_AREA_ID_` | _PROCESS_AREA_NAME_ | _BUSINESS_PURPOSE_ | _OWNER_ROLE_ | _START_EVENT_ |
| `_PROCESS_AREA_ID_` | _PROCESS_AREA_NAME_ | _BUSINESS_PURPOSE_ | _OWNER_ROLE_ | _START_EVENT_ |

### 3.2. _PROCESS_GROUP_NAME_ (_PROCESS_AREA_ID_)

<!-- prettier-ignore -->
| Area ID | Process area | Business purpose | Main owner | Starting event |
| --- | --- | --- | --- | --- |
| `_PROCESS_AREA_ID_` | _PROCESS_AREA_NAME_ | _BUSINESS_PURPOSE_ | _OWNER_ROLE_ | _START_EVENT_ |

## 4. Data stores

_TODO_: Write one sentence each for the meaning of the categories, the abbreviations of paths (e.g. the range that `<project-id>` refers to), and what is not treated as a data store (such as the repository infrastructure and the settings of the development environment). When multiple data stores share or contain a storage location, write the logical boundary and what it is shared with. When you place physical storage in a diagram, write that it is listed as an exception at the end of the transaction data table and does not belong to the transaction data.

<!-- The “Main storage location” column is conditional. It is required when the implementation already exists; during design, when there are candidates, place it and write _UNDECIDED_ in the undecided cells; at the conceptual stage, delete the whole column. In rows that share or contain a storage location, note the logical boundary and what it is shared with in the cell (e.g. “YY field of the XX notebook (shares the medium with ZZ)”). -->

### 4.1. Master and configuration data

<!-- prettier-ignore -->
| Data store | Main content | Main storage location |
| --- | --- | --- |
| _DATA_STORE_NAME_ | _TODO_: kinds of information held | _TODO_: when there are several, separate them with `,<br>` |
| _DATA_STORE_NAME_ | _TODO_ | _TODO_ |

### 4.2. Transaction data

<!-- prettier-ignore -->
| Data store | Main content | Main storage location |
| --- | --- | --- |
| _DATA_STORE_NAME_ | _TODO_: for a generated file, also write the generation source; for a destination of files moved aside, also write what is moved aside | _TODO_ |
| _DATA_STORE_NAME_ | _TODO_ | _TODO_ |
| _PHYSICAL_STORE_NAME_ | _TODO_: physical items stored | _TODO_: location (physical storage) |

<!-- The last row lists physical storage as an exception; keep it only when you place physical storage in a diagram. Otherwise delete the whole row. Make it correspond one to one with the physical storage node in the diagram. When you omit the “Main storage location” column, add the note “(physical storage)” to “Main content”. -->

## 5. Conceptual data flow (overview)

_TODO_: Write in one or two sentences the structure style you adopt (the process-group style or the stream-based style) and the relationships that this section shows.

<!-- The following is a template of a single diagram in the process-group style, as an example in D2. When you do not declare D2 in “Legend (common to this product)”, replace it with a Mermaid diagram that follows specdojo:cdfd-mermaid-rulebook. When it exceeds 16 nodes, divide it into sections by data store category or flow of use. In the stream-based style, make the categories the representative nodes, align their positions between the diagrams divided by type of data, and omit the categories that have no handover lines. Make sure that each category appears in one of the diagrams. Do not place the coordinator (Orchestrator) in the data diagrams; if necessary, place a separate diagram of instructions. Connect the coordinator only to the stores that it reads and writes directly, and draw reads and writes through the CLI from the corresponding category in the data diagrams. Execution requests between categories may be drawn with noun labels. Use the same names in all diagrams, and the same store may appear again. -->

<!-- When there are multiple diagrams, give them titles in business terms, for example “5.1. Relationship between the PDCA processes and the data”, “5.2. Flow of settings and configuration information that run the processes”, and “5.3. Coordination of the PDCA by the Orchestrator”, and place in each section a diagram and one sentence on what can be read from it. -->

<!-- When you enclose two or more representative nodes, together with the data stores and physical storage that they mainly read and write, in a container for a business grouping (area class), show the name of the grouping and the groups and data stores that it contains at the beginning of the section. When you do not enclose them, remove the container and the area class from the following example. Put one group in only one grouping, and place outside the containers the groups that do not belong to any grouping, external parties, and reference information that many groups use regardless of the grouping. Do not draw lines for layout control across groupings. Write update lines as `process -> data store`, and use `a <- b` only for lines that return to a node above. -->

_TODO_: Write the title of the diagram in business terms.

```d2
direction: down

classes: {
  area: {
    style: {
      fill: "#fafafa"
      stroke: "#9e9e9e"
      font-color: "#000000"
    }
  }
  process_GROUP: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fff3e0"
      stroke: "#ef6c00"
      font-color: "#000000"
    }
  }
  process_NEXT_GROUP: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#e3f2fd"
      stroke: "#1565c0"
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
  flow_GROUP: {
    style: {
      stroke: "#ef6c00"
      stroke-width: 2
    }
  }
  flow_NEXT_GROUP: {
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
}

master_store: "_DATA_STORE_NAME_" {
  class: store_master
}
business_area: "_BUSINESS_AREA_NAME_" {
  class: area
  process_group: "_PROCESS_GROUP_NAME_\n_PROCESS_AREA_ID_ to _PROCESS_AREA_ID_" {
    class: process_GROUP
  }
  next_process_group: "_PROCESS_GROUP_NAME_\n_PROCESS_AREA_ID_ to _PROCESS_AREA_ID_" {
    class: process_NEXT_GROUP
  }
  transaction_store: "_DATA_STORE_NAME_" {
    class: store_transaction
  }
}

master_store -> business_area.process_group: "_INPUT_LABEL_" { class: read_flow }
business_area.process_group -> business_area.next_process_group: "_HANDOFF_LABEL_" { class: flow_GROUP }
business_area.next_process_group -> business_area.transaction_store: "_OUTPUT_LABEL_" { class: flow_NEXT_GROUP }
```

_TODO_: Write in one sentence the business relationship that can be read from this diagram. Put the drawing conventions together in the legend, and do not place a legend in the diagram. In the note directly after the diagram, write the reference to the common legend, the line types used, the kinds of enclosures (when you enclose nodes), and the shared nodes. When you omit from the diagram main inputs received directly from participants within the scope, list the omitted inputs directly after the diagram.

## 6. List of detailed CDFDs

_TODO_: Show concisely where the overview is detailed in the adopted style. The STSD is the authoritative source for the definitions and transitions of statuses, and the detailed CDFDs only refer to it.

<!-- In the process-group style, use the following two tables. A CDFD by process group defines the processes, starting events, exceptions, recovery, and reads and writes of stores inside a group, and a CDFD by use case defines only the order and handover conditions across multiple groups. In the stream-based style, omit the table in 6.1 or use it as a record for a transition period or of deprecated documents, and replace the table in 6.2 with a list that details the flow of each stream in units of areas. Make its columns the case ID, use case (stream name), business purpose, target streams and areas, and CDFD by use case. When there is only one group, fill in the ID column in section 6.1 and write section 6.2 according to “Position in the documentation and term definitions” and “List of detailed CDFDs” in the rulebook. -->

### 6.1. CDFDs by process group

<!-- prettier-ignore -->
| Process group | Areas it contains | CDFD by process group |
| --- | --- | --- |
| _PROCESS_GROUP_NAME_ | `_PROCESS_AREA_ID_` to `_PROCESS_AREA_ID_` | `cdfd-_GROUP_` |
| _PROCESS_GROUP_NAME_ | `_PROCESS_AREA_ID_` | `cdfd-_GROUP_` |

### 6.2. CDFDs by use case

_TODO_: In the process-group style, write that these cover the order and handover conditions across multiple groups. In the stream-based style, write that these define the entry, handover, and end events of each stream and the reads and writes of stores in units of areas.

<!-- prettier-ignore -->
| Case ID | Use case | Business purpose | Process groups it spans | CDFD by use case |
| --- | --- | --- | --- | --- |
| `_USE_CASE_ID_` | _USE_CASE_NAME_ | _TODO_ | _PROCESS_GROUP_NAME_ → _PROCESS_GROUP_NAME_ | `cdfd-uc-_TOPIC_` |

## 7. Legend (common to this product)

<!-- Follow “Legend (common to this product)” in the rulebook for the condition for placing this section. When the condition does not apply, delete the whole section, and close the gap in the numbers of the following sections. For _NOTATION_ and _NOTATION_RULEBOOK_ID_, enter Mermaid (specdojo:cdfd-mermaid-rulebook) or D2 (specdojo:cdfd-d2-rulebook). The diagram and table are examples in D2; when you declare Mermaid, replace them according to the Mermaid Notation Rulebook. -->

This section shows the correspondence of node shapes, colors, and emoji that all CDFDs of this product refer to in common. The individual CDFDs do not restate the following definitions, and only refer to this section.

_NOTATION_ (`_NOTATION_RULEBOOK_ID_`) is adopted as the notation of the diagrams. The overview is laid out vertically, and the CDFDs by process group and by use case are drawn as sequence diagrams. Colors and lines follow the adopted notation rules, and this section fixes the assignment of colors to process groups and the emoji. Arrows are handovers of information or execution requests, and in the overview they do not mean the execution order or that they are passed every time. An update line includes reading before the update. Hidden lines for layout control do not represent handovers. The following samples and table define the appearance of the enclosure of a business grouping, where data stores are placed, that the top-to-bottom arrangement of a sequence diagram represents the order, and that the step numbers and the dotted lines with ⚡ in a CDFD by process group represent the steps and the starting events.

_TODO_: Write whether you place external parties and starting events in the overview diagram or omit them, and the reason. Arrange multiple representative nodes in an order that can be read from top to bottom, and in D2 write returning lines with `<-`. When you use a hidden line that fixes the arrangement, add the comment “For layout control (not a handover)” directly before it.

<!-- Make the sample of the enclosure a node with the same area class as the enclosures in the diagrams, and make its display label “Business grouping”. Keep the width of the legend diagram within the display width of the documentation site (about 700 px). When you do not use enclosures, remove the area class and the sample. Replace GROUP in process_GROUP, process_NEXT_GROUP, and flow_GROUP with the slugs of the groups used for the samples of the legend, and make the revision line the color of the group that makes the revision. -->

```d2
direction: down

classes: {
  area: {
    style: {
      fill: "#fafafa"
      stroke: "#9e9e9e"
      font-color: "#000000"
    }
  }
  process_GROUP: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fff3e0"
      stroke: "#ef6c00"
      font-color: "#000000"
    }
  }
  process_NEXT_GROUP: {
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
  review_flow: {
    style: {
      stroke: "#1565c0"
      stroke-width: 2
      stroke-dash: 5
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

actor_node: "🧑 External party" {
  class: actor
}
event_node: "⚡ Starting event" {
  class: event
}
process_node: "⚙️ Process (color of _GROUP_NAME_)" {
  class: process_GROUP
}
review_node: "⚙️ Process (color of _NEXT_GROUP_NAME_)" {
  class: process_NEXT_GROUP
}
master_store: "🗄️ Master and configuration data" {
  class: store_master
}
transaction_store: "🗄️ Transaction data" {
  class: store_transaction
}
physical_store_node: "🏬 Physical storage" {
  class: physical_store
}
area_node: "Business grouping" {
  class: area
}

actor_node -> process_node: "Information from external party" { class: flow_actor }
event_node -> process_node: "Starting event" { class: event_flow }
process_node -> transaction_store: "Information (color of source group)" { class: flow_GROUP }
process_node -> physical_store_node: "Flow of goods" { class: material_flow }
transaction_store -> review_node: "Read from data store" { class: read_flow }
review_node -> master_store: "Revision" { class: review_flow }
# For layout control (not a handover). Place the sample of the enclosure on the bottom row to limit the width of the diagram
physical_store_node -> area_node: {style.opacity: 0}
```

<!-- prettier-ignore -->
| Concept | Shape / line | Class and color (fill / line) | Example emoji |
| --- | --- | --- | --- |
| Process (_GROUP_NAME_) | Rounded rectangle (`style.border-radius: 8`) | `process_<group>`, _COLOR_NAME_ (`_FILL_` / `_STROKE_`) | Emoji that conveys the business (e.g. ⚙️) |
| Starting event (start and end in CDFDs by use case) | Hexagon (`shape: hexagon`) | `event`, yellow (`#fffde7` / `#f9a825`) | ⚡ |
| Data store (master and configuration data) | Cylinder (`shape: cylinder`) | `store_master`, light green (`#e8f5e9` / `#43a047`) | Emoji that conveys what is stored (e.g. 📐) |
| Data store (transaction data) | Cylinder (`shape: cylinder`) | `store_transaction`, medium green (`#c8e6c9` / `#2e7d32`) | Emoji that conveys what is stored (e.g. 📒) |
| Physical storage | Rectangle with large rounded corners (`style.border-radius: 20`) | `physical_store`, medium green (same as transaction data) | Emoji that conveys the storage place (e.g. 🏬) |
| External party | Rectangle (`shape: rectangle`) | `actor`, gray (`#f5f7fa` / `#607d8b`) | Emoji that conveys the party (e.g. 👤) |
| Business grouping (overview) | Container. Encloses two or more representative nodes and the data stores that they mainly read and write | `area`, light gray (`#fafafa` / `#9e9e9e`) | — |
| Flow of information | Labeled line (thickness 2). Returns in the overview are `<-` | `flow_<group>` of the group it leaves; `flow_actor` (`#607d8b`) from an external party | — |
| Line reading from a data store | Labeled thin line (thickness 1) | `read_flow` (`#78909c`) | — |
| Flow of goods | Labeled thick line (thickness 4) | `material_flow` (`#6d4c41`) | — |
| Revision | Dotted line that revises reference information (thickness 2) | `review_flow`, color of the lines of the group that makes the revision | — |
| Line of a starting event | Dotted line to the process it starts, in CDFDs by process group (thickness 2). A number and ⚡ at the beginning of the name | `event_flow` (`#f9a825`) | ⚡ |

<!-- Add one process row for each process group, and assign colors in the order of the table in “Rules for colors and lines” of the D2 Notation Rulebook. Delete the rows that no diagram of this product uses, together with the elements and classes of the sample diagram. When you place the “Diagrams that use it” column, add it to the right of “Class and color”. -->

The color coding of data stores represents business subcategories within the broad category “data store”. Master and configuration data means relatively stable reference information that other processes refer to. Transaction data means records updated each time a business activity takes place. Physical storage is a storage location of physical items and does not belong to either category of data stores. Listing it in the transaction data table of “Data stores” and using the same color as transaction data are exceptions made to place it in a diagram, and do not mean that it belongs to the category.

<!-- Add the following section only when there are unresolved matters. When there are none, delete the whole section. Mark the undecided places in the body with _UNDECIDED_, and make them correspond to the open questions in the table. Track who decides, when, and the progress of resolution in the register ticket, and do not add columns to the table.

## 8. Unresolved matters

| Open question | Impact |
| --- | --- |
| _UNDECIDED_: _TODO_ | _IMPACT_ |

-->
