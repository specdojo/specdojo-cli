---
specdojo:
  id: specdojo:cdfd-d2-rulebook
  type: rulebook
  deliverable_type: flow
  status: draft
  target_format: markdown
  recipe: not-needed
  sample: not-needed
  template: not-needed
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: 2f83365c6a3c39943a4206692ba36795baf463bb4fa15fab49a7fe4f6e04cbed
    date: "2026-12-28"
---

# Conceptual Data Flow Diagram (Overview) Rulebook Using D2

These are notation rules for representing the processes, events, data stores, external parties, and handovers of a CDFD in D2. They are applied from `includes` of the main rulebook of the CDFD overview. The sequence diagrams of CDFDs by process group and CDFDs by use case follow the [[specdojo:cdfd-d2-sequence-rulebook|D2 Sequence Diagram Notation Rulebook]]. The approach to shapes, emoji, edge labels, and legends, and “Rules for colors and lines”, are placed in this document as the authoritative source common to the three CDFDs drawn in D2. For product-specific assignments, use “Legend (common to this product)” of the CDFD overview; if there is no common legend, use the default legend of this document.

## 1. General policy

- Use ELK as the layout engine, the same as the documentation site. Draw with `direction: down` (`direction: right` is also allowed for a CDFD overview that suits a wide layout), and follow “How to draw each type of diagram” for how to represent enclosures. Arrows show handovers of information, goods, and execution requests, and do not mean the execution order or that they are passed every time.
- When it is hard to follow the relationships on one screen, divide the diagram according to “Legend and readability”. The including rulebook defines the division unit and the guideline for the number of nodes.
- Assign one meaning to one symbol, so that processes, events, data stores, and external parties can be distinguished by node shape alone.
- Distinguish the flow of information, the flow of goods, revisions, and starting events by line thickness and dotted lines, and label every edge with a noun that represents its content.
- Distinguish the concepts needed for business agreement by shape and line type, and make color a supporting expression that follows “Rules for colors and lines”. Do not use physical names or detailed operations.
- **Common operation**: Follow the member definitions of the adopting project for roles, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Check the syntax of code blocks by confirming that `npx specdojo-docs-lint d2`, which covers the D2 code blocks of the whole repository, ends with exit code 0, and do not include this in the acceptance check of the business. If it fails, correct the code block in the file and line shown in the output, and run it again. To check rendering, the orchestrator runs the build of the documentation site (`npx specdojo-docs-site build .`).

| Concept                                   | D2 expression                                                                                                                                                   | Display example                                                                  |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Process group                             | Rounded rectangle (`shape: rectangle`, `style.border-radius: 8`) (representative node)                                                                          | `sales: "Sales\nP-03 to P-04" { class: process_sales }`                          |
| Business grouping                         | Container `{ ... }` (`area` class; in the CDFD overview, encloses two or more representative nodes and the data stores that they mainly read and write)         | `goods_flow: "Flow of goods" { class: area }`                                    |
| Data store                                | Cylinder (`shape: cylinder`)                                                                                                                                    | `sales_record: "Sales record" { class: store_transaction }`                      |
| Physical storage                          | Rectangle with large rounded corners (`shape: rectangle`, `style.border-radius: 20`) (where physical items are stored; uses the same color as transaction data) | `display_shelf: "Display shelf" { class: physical_store }`                       |
| External party                            | Rectangle (`shape: rectangle`)                                                                                                                                  | `customer: "Customer" { class: actor }`                                          |
| Event                                     | Hexagon (`shape: hexagon`). Used for the start and end occurrences in CDFDs by use case                                                                         | `start: "Inventory fell below\nthe replenishment criteria" { class: event }`     |
| Flow of information or execution requests | Labeled directed edge `->` (a return arrow is `<-`)                                                                                                             | `sales -> sales_record: "Sales information" { class: flow_sales }`               |
| Reading from a data store                 | Labeled thin edge                                                                                                                                               | `sales_record -> inventory: "Quantity sold" { class: read_flow }`                |
| Flow of goods                             | Labeled thick edge                                                                                                                                              | `display_shelf -> sales: "Goods" { class: material_flow }`                       |
| Revision                                  | Labeled dotted edge                                                                                                                                             | `closing -> product_master: "Revision of selling prices" { class: review_flow }` |
| Starting event                            | Labeled dotted edge (used only in sequence diagrams)                                                                                                            | `start -> inventory: "Start condition" { class: event_flow }`                    |

## 2. Term definitions

- **Node ID**: The ID by which an element is referred to in the code.
- **Display label**: The name shown in the diagram. It is distinguished from the node ID.
- **Revision**: A handover in which reference information (master and configuration data) is revised and updated from the results of a closing or a retrospective. It is distinguished from the update of daily records.
- **Event**: An occurrence at the start or end in a CDFD by use case.

## 3. File naming and IDs

- This rulebook does not produce an independent deliverable; apply it to the D2 code blocks (` ```d2 `) in `cdfd-*.md`.
- Do not assign an independent document ID to a D2 code block; trace it by the ID of the CDFD that contains it and the area IDs.
- Make node IDs unique within one code block, and use the same area ID or name for the same target in tables and diagrams.
- When dividing into multiple diagrams, identify the viewpoint of each diagram by the headings in the body of the CDFD that contains them.
- Use the class names in “Rules for colors and lines”, and make the classes for each process group `process_<group>` and `flow_<group>`. `<group>` is the same slug as in `cdfd-<group>`.

## 4. Recommended frontmatter

Because this is a kata for notation, no table is placed. Make `rulebook` of the deliverable follow the main CDFD rulebook that defines the type of diagram, and do not also list this notation. Do not apply this notation by itself. For the CDFD overview, make it `rulebook: specdojo:cdfd-overview-rulebook`.

## 5. Content requirements

Take the order in the following table as the basis for the code. For the CDFD overview, the group representatives, data stores, and flow of information are required. Place external parties and physical storage only when they exist, and add the note directly after the diagram to every diagram.

| Order | Category                        | Required    | Content                                                                                                                                                                                         |
| ----- | ------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Direction                       | Yes         | `direction: down` (`direction: right` is also allowed)                                                                                                                                          |
| 2     | `classes` definition            | Yes         | A `classes: { ... }` block that defines, with the names in “Rules for colors and lines”, the classes of the nodes, containers, and lines used in the diagram                                    |
| 3     | Container                       | Conditional | Business grouping (when there is a grouping)                                                                                                                                                    |
| 4     | Process node                    | Yes         | Group representative node                                                                                                                                                                       |
| 5     | External party                  | Optional    | Input sources and output destinations outside the scope                                                                                                                                         |
| 6     | Data store                      | Conditional | Where the main information that is read and written is stored                                                                                                                                   |
| 7     | Physical storage                | Conditional | Place it only when the storage location of physical items is needed to understand the handover of information or goods, or the boundary                                                         |
| 8     | Flow of information and goods   | Yes         | Labeled edges. Add one line class in “Rules for colors and lines” to each edge                                                                                                                  |
| 9     | Note directly after the diagram | Yes         | A reference to the common legend if there is one, or a statement that the default legend of this rulebook is followed if there is not; the line types used; the omissions; and the shared nodes |

## 6. Writing guidance

### 6.1. Nodes and containers

- Represent a process as a rounded rectangle, an external party as a rectangle, an event as a hexagon, and a data store as a cylinder. When placing the storage location of physical items in a diagram, use a rectangle with large rounded corners (`style.border-radius: 20`) as physical storage, and do not use it as a substitute for a process, external party, or data store.
- In the CDFD overview, represent one process group as one representative node, and write in the display label the group name and the range of area IDs that it contains (follow “File naming and IDs” of the including rulebook for how to write it). Do not add the areas or processing in the group as separate nodes.
- Use a container (`container: { ... }`) only for the business groupings decided in “How to draw each type of diagram”. Do not use it to represent a process group or as a substitute for a representative node, and do not put a container inside a container.

### 6.2. How to draw each type of diagram

Because what each type of diagram conveys differs, draw the outermost structure differently as follows.

| Type of diagram  | Outermost structure                                                                              | What can be read from the diagram      |
| ---------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------- |
| CDFD overview    | Containers of business groupings                                                                 | The structure of the whole business    |
| By process group | Sequence diagram ([[specdojo:cdfd-d2-sequence-rulebook\|D2 Sequence Diagram Notation Rulebook]]) | Who hands over what, and in what order |
| By use case      | Sequence diagram (same as above)                                                                 | The order and handovers between groups |

Draw the enclosures of business groupings in the CDFD overview as follows.

- Create a container for each business grouping (e.g. purchasing, sales, and inventory as the “Flow of goods”), add the `area` class, and place the representative nodes of the process groups that belong to it inside. Divide the groupings so that groups with many handovers between them are in the same grouping. This is because most lines then close within a grouping, and long lines that span groupings decrease. Show the names of the groupings, and the groups and data stores they contain, at the beginning of the section of the diagram in the including document.
- Put two or more groups in one grouping, and put one group in only one grouping. Place groups that belong to no grouping, and external parties, outside the containers.
- Place data stores and physical storage in the grouping that has more of the groups that read and write them (if the numbers are equal, the grouping of the group that updates them). Place reference information that most groups use regardless of grouping (e.g. a product ledger that four of five groups use) outside the groupings. This is because, if the data stores are put together at the bottom of the diagram, the lines from the processes that read and write them run vertically across the diagram and cross each other.
- Write an update line as `process -> data store`, so that the data store is placed near the process that updates it. Use `a <- b` only for lines that return to a node above, such as a request to an upstream group, a handover to an external party placed above, and a reference from a data store in a grouping below.
- Do not draw lines for layout control across groupings. This is because the positions of the groupings can then no longer be decided by the handover lines, and lines become long and cross.

```d2
direction: down
classes: {
  area: {
    style: {
      fill: "#fafafa"
      stroke: "#9e9e9e"
    }
  }
  process_purchasing: {
    shape: rectangle
    style.border-radius: 8
  }
  process_sales: {
    shape: rectangle
    style.border-radius: 8
  }
  store_transaction: {
    shape: cylinder
  }
  flow_purchasing: {
    style.stroke-width: 2
  }
  flow_sales: {
    style.stroke-width: 2
  }
}
goods_flow: "Flow of goods" {
  class: area
  purchasing: "Purchasing\nP-01 to P-02" { class: process_purchasing }
  sales: "Sales\nP-03 to P-04" { class: process_sales }
  sales_record: "Sales record" { class: store_transaction }
}
goods_flow.purchasing -> goods_flow.sales: "Received quantity" { class: flow_purchasing }
goods_flow.sales -> goods_flow.sales_record: "Sales information" { class: flow_sales }
```

### 6.3. Emoji icons (optional)

Emoji are optional, considering differences in display and broken widths. Add at most one at the beginning of the display label, and write the name as text with it. Do not add emoji to node IDs. Add ⚡, which shows that it is an occurrence, to the label of the line of a starting event ([[specdojo:cdfd-d2-sequence-rulebook|D2 Sequence Diagram Notation Rulebook]]).

```d2
direction: down
classes: {
  process_sales: {
    shape: rectangle
    style.border-radius: 8
  }
}
sales: "🛒 Sales\nP-03 to P-04" { class: process_sales }
```

Prohibited example (the emoji is added to the node ID, or is not in the display label):

```text
direction: down
🛒sales: "Sales"
```

### 6.4. Edges

- Add one line class in “Rules for colors and lines” to each edge. Information takes `flow_<group>` of the node it leaves (`flow_actor` from an external party), a line reading from a data store takes `read_flow`, goods take `material_flow`, and a revision takes `review_flow`.
- Make edge labels nouns, such as “Sales information”, “Inventory quantity”, and “Execution result”, and do not use words that represent only an action, such as “Process”.
- Do not pack information of different responsibilities into one edge; if the receivers differ, divide the edge.
- When the including rulebook or the common legend of the CDFD overview defines the order of the representative nodes, follow it (if it is not defined, decide the order by the direction of the handover lines). Write return arrows that go against the order (such as a response, a replanning request, and a handover to an upstream data store) as `a <- b` rather than `b -> a`, so that they do not make ELK decide the order (the arrow still points from `b` to `a`, while the layout keeps `a` above).
- In a diagram that has no handovers between processes and in which the order cannot be decided with `a <- b`, you may use a line with an opacity of 0 (`style.opacity: 0`, without a label; e.g. `node_a -> node_b -> node_c: {style.opacity: 0}`) to fix the order. However, do not use it for lines that span groupings (“How to draw each type of diagram”). Because the line is not a business handover, always write directly before it a comment showing that it is not a handover (e.g. `# For layout control (not a handover)`).

```d2
direction: down

classes: {
  process_sales: {
    shape: rectangle
    style.border-radius: 8
  }
  store_transaction: {
    shape: cylinder
  }
  actor: {
    shape: rectangle
  }
  flow_actor: {
    style.stroke-width: 2
  }
  flow_sales: {
    style.stroke-width: 2
  }
  material_flow: {
    style.stroke-width: 4
  }
}

customer: "Customer" {
  class: actor
}
sales: "Sales\nP-03 to P-04" {
  class: process_sales
}
sales_record: "Sales record" {
  class: store_transaction
}

customer -> sales: "Purchase request" { class: flow_actor }
sales -> sales_record: "Sales information" { class: flow_sales }
sales -> customer: "Goods" { class: material_flow }
```

### 6.5. Legend and readability

- Directly after the diagram, show the reference to the common legend, the line types used, the omitted inputs and outputs and the reason, and the nodes shared with other diagrams. If there is no common legend, write “Node shapes, line types, colors, and emoji follow the default legend of `specdojo:cdfd-d2-rulebook`”.
- Follow “Legend (common to this product)” in the [[specdojo:cdfd-overview-rulebook|CDFD Overview Rulebook]] for the condition for placing the common legend and the columns of the mapping table. In the common legend, write, in addition to the nodes and lines, the appearance of business groupings, where data stores are placed, and the assignment of colors to process groups. Follow the [[specdojo:cdfd-d2-sequence-rulebook|D2 Sequence Diagram Notation Rulebook]] for what is specific to sequence diagrams.
- Put the samples that include enclosures and line types in the legend diagram in “Legend (common to this product)” of the CDFD overview, and do not place a legend (`d2-legend` in `vars`, or a container for a legend) in each diagram. This is because a legend in each diagram appears at the edge of the diagram and cannot be read when shrunk to the width of the documentation site, and the samples are duplicated in each diagram.
  - Make the sample of an enclosure a node with the same `area` class as the enclosures in the diagrams, and make its display label “Business grouping”. Using the same class gives the sample and the enclosures in the diagrams the same color.
  - As samples of line types, include, as labeled lines, all the line classes in “Rules for colors and lines” that any of the 3 kinds of CDFD of the product uses. Also include `event_flow`, which the CDFD overview does not use, if the sequence diagrams use it.
  - Keep the legend diagram to a width at which the text can be read even when it is shrunk to the display width of the documentation site (about 700 px).
- Do not restate the assignments of the common legend, and do not use undefined assignments either. If there is no common legend, use “Rules for colors and lines” of this document, and do not add assignments specific to a diagram.
- When the flow of goods is not used, write “`->` is the flow of information or execution requests. The flow of goods is out of scope in this diagram”.
- Follow the including rulebook for the viewpoint by which diagrams are divided and the guideline for the number of nodes. Keep the same area IDs and names between the divided diagrams.
- As a guideline, keep the display label of a node to about 20 full-width characters (40 half-width characters) per line, and when it is longer, break the line with `\n` and keep it to about 2 lines. Keep edge labels to short noun phrases without relying on line breaks.

### 6.6. Rules for colors and lines

The three CDFDs drawn in D2 (the CDFD overview, by process group, and by use case) use the colors and lines in this section in common. This section is the authoritative source, and the [[specdojo:cdfd-d2-sequence-rulebook|D2 Sequence Diagram Notation Rulebook]] and the main rulebooks refer to it without restating it.

- Make color an expression that supports shape and line type, and add it only with `classes` and `class`. Do not specify `style` per node or per edge.
- Give processes a different hue for each process group, and define the colors of the fill and the line in `process_<group>`. The individual processes in a CDFD by process group and the representatives of delegation target groups also use the class of their group. Write in the common legend of the CDFD overview which color is assigned to which group.
- Give an information line the line color of the node it leaves. A line from a group is `flow_<group>`, and a line from an external party is `flow_actor`. Make a line reading from a data store `read_flow` regardless of the node it leaves.
- Give events, data stores, physical storage, external parties, and business groupings the following colors, which do not overlap with the colors of the groups. For data stores, distinguish master and configuration data from transaction data, whose difference in update trigger can be explained, by shades of similar colors.

| class                         | Target                                            | Shape / line                                               | Color (fill / line)                             |
| ----------------------------- | ------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------- |
| `process_<group>` (1st color) | First process group                               | Rounded rectangle (`border-radius: 8`)                     | `#fff3e0` / `#ef6c00`                           |
| `process_<group>` (2nd color) | Second process group                              | Same as above                                              | `#e3f2fd` / `#1565c0`                           |
| `process_<group>` (3rd color) | Third process group                               | Same as above                                              | `#f3e5f5` / `#7b1fa2`                           |
| `process_<group>` (4th color) | Fourth process group                              | Same as above                                              | `#e0f7fa` / `#00838f`                           |
| `process_<group>` (5th color) | Fifth process group                               | Same as above                                              | `#fce4ec` / `#c2185b`                           |
| `event`                       | Event (start and end in CDFDs by use case)        | Hexagon                                                    | `#fffde7` / `#f9a825`                           |
| `store_master`                | Data store (master and configuration data)        | Cylinder                                                   | `#e8f5e9` / `#43a047`                           |
| `store_transaction`           | Data store (transaction data)                     | Cylinder                                                   | `#c8e6c9` / `#2e7d32`                           |
| `physical_store`              | Physical storage                                  | Rectangle with large rounded corners (`border-radius: 20`) | `#c8e6c9` / `#2e7d32`                           |
| `actor`                       | External party                                    | Rectangle                                                  | `#f5f7fa` / `#607d8b`                           |
| `area`                        | Business grouping (CDFD overview)                 | Container                                                  | `#fafafa` / `#9e9e9e`                           |
| `flow_<group>`                | Line of information that leaves a group           | Thickness 2                                                | Line color of the group                         |
| `flow_actor`                  | Line of information that leaves an external party | Thickness 2                                                | `#607d8b`                                       |
| `read_flow`                   | Line reading from a data store                    | Thickness 1                                                | `#78909c`                                       |
| `material_flow`               | Flow of goods                                     | Thickness 4                                                | `#6d4c41`                                       |
| `review_flow`                 | Line of a revision                                | Dotted line of thickness 2 (`stroke-dash: 5`)              | Line color of the group that makes the revision |
| `event_flow`                  | Line of a starting event (sequence diagrams)      | Dotted line of thickness 2 (`stroke-dash: 5`)              | `#f9a825`                                       |

- When there are six or more groups, add in the common legend colors that can be told apart from the other hues. Assign the colors of the groups in the order of the table above, matching the order of the representative nodes in the CDFD overview (from the top, from the left).
- Make all text colors `font-color: "#000000"`.

```d2
direction: down

classes: {
  process_sales: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#e3f2fd"
      stroke: "#1565c0"
      font-color: "#000000"
    }
  }
  process_closing: {
    shape: rectangle
    style: {
      border-radius: 8
      fill: "#fce4ec"
      stroke: "#c2185b"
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
  flow_sales: {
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
  review_flow: {
    style: {
      stroke: "#c2185b"
      stroke-width: 2
      stroke-dash: 5
    }
  }
}

product_master: "Product ledger" { class: store_master }
sales: "Sales\nP-03 to P-04" { class: process_sales }
sales_record: "Sales record" { class: store_transaction }
closing: "Closing\nP-09 to P-10" { class: process_closing }

product_master -> sales: "Selling price" { class: read_flow }
sales -> sales_record: "Sales information" { class: flow_sales }
sales_record -> closing: "Sales of the day" { class: read_flow }
product_master <- closing: "Revision of selling prices" { class: review_flow }
```

### 6.7. How to assign node IDs and display labels

In display labels, write the necessary area IDs together with the business term, and make edge labels the names of the information, goods, or start conditions handed over.

- Avoid Japanese characters and symbols in node IDs, and basically use alphanumeric characters in snake case, such as `sales_record` and `sales_ledger`.
- Specify display labels with `"..."`, and use `\n` when a line break is needed.
- Make an event a short sentence by which the occurrence can be judged, such as “... was done”, “... has come”, or “... requested ...”.

## 7. Prohibited content

| Prohibited content                                                                                                                                                                                    | Reason                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Writing an edge without a label (except a line with an opacity of 0 for fixing the order), or an edge that gives the same line type the meanings of both information and goods                        | Because the content handed over and the meaning of the line type cannot be read                 |
| Using the same node shape for different concepts, such as a process and a data store, or an event and an external party                                                                               | Because concepts can no longer be distinguished by shape alone                                  |
| Expanding the areas or processing in a process group into multiple nodes in the CDFD overview, or representing a process group as a container                                                         | Because the correspondence between the representative node and where it is detailed breaks down |
| Using a container for anything other than a business grouping, putting a container inside a container, or putting one group in multiple groupings                                                     | Because what an enclosure represents can no longer be read                                      |
| Putting data stores and physical storage together in a container at the bottom of the diagram, or drawing lines for layout control across groupings                                                   | Because lines run vertically across the diagram, become long, and cross other lines             |
| Making a diagram a grid with `grid-rows` or `grid-columns`                                                                                                                                            | Because lines that span cells become straight and run across other nodes                        |
| Writing physical tables, physical columns, implementation classes, functions, detailed APIs, or command options in nodes or edges                                                                     | Because it undermines the conceptual level of detail                                            |
| Using original shapes, `style` specified per node or per edge, colors or class names that are not in “Rules for colors and lines”, or the same hue as the color of a group for another broad category | Because the assignments of colors and lines of the three CDFDs become inconsistent              |
| Leaving a node for which neither the starting point nor the destination can be explained, a process that is complete with only a self-loop, or an abbreviation that readers cannot interpret          | Because the handovers can no longer be traced                                                   |
| Using imports of external files (import), or multi-page output with layers, scenarios, or steps                                                                                                       | Because it does not fit the rendering specification of one SVG output per block                 |
