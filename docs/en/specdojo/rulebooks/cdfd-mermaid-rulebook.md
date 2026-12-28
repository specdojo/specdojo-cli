---
specdojo:
  id: specdojo:cdfd-mermaid-rulebook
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
    source_hash: b7b49cbc64ab1d75968020df364b422fc27d31041b90e3db6ff32c32993b3bc8
    date: "2026-12-28"
---

# Conceptual Data Flow Diagram (Overview) Rulebook Using Mermaid

These are notation rules for representing the processes, events, data stores, external parties, and handovers of a CDFD in Mermaid. They are applied from `includes` of the main rulebook of the CDFD overview. The sequence diagrams of CDFDs by process group and CDFDs by use case follow the [[specdojo:cdfd-mermaid-sequence-rulebook|Mermaid Sequence Diagram Notation Rulebook]], and this document is the common authoritative source for the distinction of concepts and the approach to emoji, edge labels, and legends. For product-specific assignments, use “Legend (common to this product)” of the CDFD overview; if there is no common legend, use the default legend of this document. Keep the structure of the diagrams and the meaning of the handovers consistent with the [[specdojo:cdfd-d2-rulebook|D2 Notation Rulebook]]. For the appearance of colors and lines, follow “Edges” and “Minimal styles for a clean appearance” of this document; for sequence diagrams, give priority to the style section of the same name and “Handover arrows” in the Mermaid Sequence Diagram Notation Rulebook.

## 1. General policy

- Draw with `flowchart TB` (`flowchart LR` is also allowed for a CDFD overview that suits a wide layout), and follow “How to draw each type of diagram” for how to represent enclosures. Arrows show handovers of information, goods, and execution requests, and do not mean the execution order or that they are passed every time.
- Mermaid in the documentation site uses ELK as the layout engine (`packages/docs-site/mermaid-config.json`).
- When it is hard to follow the relationships on one screen, divide the diagram according to “Legend and readability”. The including rulebook defines the division unit and the guideline for the number of nodes.
- Assign one meaning to one symbol, so that processes, events, data stores, and external parties can be distinguished by node shape alone.
- Follow “Edges” for line types and labels.
- Distinguish the concepts needed for business agreement by shape and line type, and make color a supporting expression that follows “Minimal styles for a clean appearance”. Do not use physical names or detailed operations.
- **Common operation**: Follow the member definitions of the adopting project for roles, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Check the syntax of code blocks by confirming that `npx specdojo-docs-lint mermaid`, which covers the Mermaid code blocks of the whole repository, ends with exit code 0, and do not include this in the acceptance check of the business. If it fails, correct the code block in the file and line shown in the output, and run it again. To check rendering (SVG generation), the orchestrator runs the build of the documentation site (`npx specdojo-docs-site build .`), and diagrams that fail to render are corrected by the same procedure.

| Concept                                   | Mermaid expression                                                                                               | Display example                                               |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Process group                             | Rounded rectangle `("...")` (representative node)                                                                | `sales("Sales<br>P-03 to P-04")`                              |
| Business grouping                         | `subgraph ... end` (`area` class; see “How to draw each type of diagram” for the conditions for belonging to it) | `subgraph goods_flow["Flow of goods"]`                        |
| Data store                                | Cylinder `[(...)]`                                                                                               | `sales_record[("Sales record")]`                              |
| Physical storage                          | Stadium shape `(["..."])` (where physical items are stored; uses the same color as transaction data)             | `display_shelf(["Display shelf"])`                            |
| External party                            | Rectangle `[...]`                                                                                                | `customer["Customer"]`                                        |
| Event                                     | Hexagon `{{...}}`                                                                                                | `purchase_request{{"A customer asked to buy a product"}}`     |
| Flow of information or execution requests | Labeled `-->\|"..."\|`                                                                                           | `sales -->\|"Sales information"\| sales_record`               |
| Flow of goods                             | Labeled `==>\|"..."\|`                                                                                           | `display_shelf ==>\|"Goods"\| sales`                          |
| Revision                                  | Labeled `-.->\|"..."\|`                                                                                          | `closing -.->\|"Revision of selling prices"\| product_ledger` |

## 2. Term definitions

- **Node ID**: The ID by which an element is referred to in the code.
- **Display label**: The name shown in the diagram. It is distinguished from the node ID.
- The meaning of a revision is the same as in “Term definitions” in the [[specdojo:cdfd-d2-rulebook|D2 Notation Rulebook]].

## 3. File naming and IDs

- This rulebook does not produce an independent deliverable; apply it to the Mermaid code blocks in `cdfd-*.md`.
- Do not assign an independent document ID to a Mermaid code block; trace it by the ID of the CDFD that contains it and the area IDs.
- Make node IDs short Japanese or alphanumeric names that are unique within the block, and use the same area ID or name for the same target in tables and diagrams. Do not use `end` as an ID, because it is a reserved word.
- When dividing into multiple diagrams, identify the viewpoint of each diagram by the headings in the body of the CDFD that contains them.

## 4. Recommended frontmatter

Because this is a kata for notation, no table is placed. Make `rulebook` of the deliverable the main CDFD rulebook that defines the type of diagram, and do not also list this notation. Do not apply this notation by itself. For the CDFD overview, make it `rulebook: specdojo:cdfd-overview-rulebook`.

## 5. Content requirements

Take the order in the following table as the basis for the code. For the CDFD overview, the group representatives, data stores, and flow of information are required. Place external parties and physical storage only when they exist, and add the note directly after the diagram to every diagram.

| Order | Category                        | Required    | Content                                                                                                                                                                                                 |
| ----- | ------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Diagram declaration             | Yes         | `flowchart TB` (`flowchart LR` is also allowed)                                                                                                                                                         |
| 2     | `classDef` definition           | Conditional | `area` in a diagram that places a `subgraph`; when colors are added, the classes of the broad categories of nodes and of each process group                                                             |
| 3     | Container                       | Conditional | See “How to draw each type of diagram”                                                                                                                                                                  |
| 4     | Process node                    | Yes         | Group representative node                                                                                                                                                                               |
| 5     | External party                  | Optional    | Input sources and output destinations outside the scope                                                                                                                                                 |
| 6     | Data store                      | Conditional | Where the main information that is read and written is stored                                                                                                                                           |
| 7     | Physical storage                | Conditional | Place it only when the storage location of physical items is needed to understand the handover of information or goods, or the boundary                                                                 |
| 8     | Flow of information and goods   | Yes         | See “Edges”                                                                                                                                                                                             |
| 9     | `class` specification           | Conditional | Lines that assign the defined `classDef` to containers and nodes                                                                                                                                        |
| 10    | Note directly after the diagram | Yes         | A reference to the common legend (a statement that the default legend of this rulebook is followed if there is none), the kinds of enclosures, the line types used, the omissions, and the shared nodes |

## 6. Writing guidance

### 6.1. Nodes and containers

- In display labels, write the necessary area IDs together with the business term.
- Basically use the same name for the node ID and the display label, and separate them only when the display has to include spaces, symbols, or notes.
- Make an event a short sentence by which the occurrence can be judged, such as “... was done”, “... has come”, or “... requested ...”.
- Represent a process as a rounded rectangle, an external party as a rectangle, an event as a hexagon, and a data store as a cylinder. When placing the storage location of physical items in a diagram, use a stadium shape as physical storage, and do not use it as a substitute for a process, external party, or data store.
- In the CDFD overview, represent one process group as one representative node, and write in the display label the group name and the range of area IDs that it contains (follow “File naming and IDs” of the including rulebook for how to write it). Do not add the areas or processing in the group as separate nodes.
- Follow “How to draw each type of diagram” for containers.

### 6.2. How to draw each type of diagram

The outermost structure and what can be read from the diagram are the same as in “How to draw each type of diagram” in the [[specdojo:cdfd-d2-rulebook|D2 Notation Rulebook]]. Draw CDFDs by process group and by use case with `sequenceDiagram` in the [[specdojo:cdfd-mermaid-sequence-rulebook|Mermaid Sequence Diagram Notation Rulebook]].

- In the CDFD overview, use a `subgraph` only for a business grouping, and do not use it for a process group, as a substitute for a representative node, or for a legend. To keep the meaning of enclosures unique, do not put a `subgraph` inside a `subgraph`.
- Create a `subgraph` for each business grouping (e.g. purchasing, sales, and inventory as the “Flow of goods”), add the `area` class, and place the representative nodes of the process groups that belong to it inside. Put groups with many handovers between them in the same grouping, and show the names of the groupings, and the groups and data stores they contain, at the beginning of the section of the diagram in the including document.
- Put two or more groups in one grouping, and put one group in only one grouping. Place groups that belong to no grouping, and external parties, outside the `subgraph`.
- Place data stores and physical storage in the grouping that has more of the groups that read and write them (if the numbers are equal, the grouping of the group that updates them). Place reference information that most groups use outside the groupings.

```mermaid
flowchart TB
  classDef area fill:#fafafa,stroke:#9e9e9e,color:#000

  subgraph goods_flow["Flow of goods"]
    purchasing("Purchasing<br>P-01 to P-02")
    sales("Sales<br>P-03 to P-04")
    sales_record[("Sales record")]
  end

  purchasing -->|"Received quantity"| sales
  sales -->|"Sales information"| sales_record

  class goods_flow area
```

### 6.3. Emoji icons (optional)

Emoji are optional, considering differences in display and broken widths. Add at most one at the beginning of the display label, and write the name as text with it. Do not add emoji to node IDs.

```mermaid
flowchart TB
  sales("🛒 Sales<br>P-03 to P-04")
```

Prohibited example (the emoji is added to the node ID, or is not in the display label):

```text
flowchart TB
🛒sales("Sales")
```

### 6.4. Edges

- Use `-->` for information, `==>` for goods, and `-.->` for a revision.
- Add to every edge a label that represents the name of the information, goods, or start condition handed over, except the lines for layout control described below. So that the content handed over can be read, make it a short noun phrase such as “Sales information”, “Inventory quantity”, or “Execution result”, and do not use line breaks or words that represent only an action, such as “Process”.
- Do not pack information of different responsibilities into one edge; if the receivers differ, divide the edge.
- Because `flowchart` in Mermaid has no way of writing that corresponds to `a <- b`, also write a line that returns to a node above as `b --> a` from the giving side. Decide the arrangement by the order of declaration and the handover lines, and leave it to ELK.
- Only when there are no handovers and the order cannot be decided, you may use the invisible line for layout control `~~~` (without a label). Do not use it for lines that span groupings. Always write the comment `%% For layout control (not a handover)` directly before it.

```mermaid
flowchart TB
  customer["Customer"] -->|"Purchase request"| sales("Sales<br>P-03 to P-04")
  sales -->|"Sales information"| sales_record[("Sales record")]
  sales ==>|"Goods"| customer
```

### 6.5. Legend and readability

- Directly after the diagram, show the reference to the common legend, the line types used, the omitted inputs and outputs and the reason, and the nodes shared with other diagrams. If there is no common legend, write “Node shapes, line types, colors, and emoji follow the default legend of `specdojo:cdfd-mermaid-rulebook`”.
- Follow “Legend (common to this product)” in the [[specdojo:cdfd-overview-rulebook|CDFD Overview Rulebook]] for the condition for placing the common legend and the columns of the mapping table. In the common legend, write, in addition to the nodes and lines, the appearance of a `subgraph` (business grouping), where data stores are placed, and the assignment of colors to process groups. Follow the [[specdojo:cdfd-mermaid-sequence-rulebook|Mermaid Sequence Diagram Notation Rulebook]] for what is specific to sequence diagrams.
- Because Mermaid does not add colors to lines, write the kinds of enclosures and the line types used in the note directly after the diagram (e.g. “A gray enclosure is a business grouping. `-->` is information, `==>` is goods, and `-.->` is a revision”). Do not place nodes for a legend inside each diagram (except the sample diagram of “Legend (common to this product)” in the CDFD overview).
- Do not restate the assignments of the common legend, and do not use undefined assignments either. If there is no common legend, use the mapping table and “Minimal styles for a clean appearance” of this document, and do not add assignments specific to a diagram.
- When the flow of goods is not used, write “`-->` is the flow of information or execution requests. The flow of goods is out of scope in this diagram”.
- Follow the including rulebook for the viewpoint by which diagrams are divided and the guideline for the number of nodes. Keep the same area IDs and names between the divided diagrams.
- Keep display labels to about 20 full-width characters (40 half-width characters) per line, and if they are long, to about two lines with `<br>`. In `flowchart LR`, the length of a line becomes the node width, so avoid long text in events and data stores.

### 6.6. Minimal styles for a clean appearance (optional)

- If the meaning can be read from shapes and line types, colors are not needed. When adding colors, use only `classDef` and `class`, and do not specify `style` per node.
- Make the colors of nodes and the class names the same as in “Rules for colors and lines” in the [[specdojo:cdfd-d2-rulebook|D2 Notation Rulebook]]. Processes take `process_<group>` for each process group, and the others take `event`, `store_master`, `store_transaction`, `physical_store`, `actor`, and `area`.
- Do not add colors and thicknesses to lines. This is because `linkStyle` is specified by the number in the order in which the lines are written, so the assignments shift when a line is added. Distinguish lines only by the line types `-->`, `==>`, and `-.->`, and also write lines reading from data stores with `-->`.

```mermaid
flowchart TB
  classDef process_sales fill:#e3f2fd,stroke:#1565c0,color:#000
  classDef process_closing fill:#fce4ec,stroke:#c2185b,color:#000
  classDef store_master fill:#e8f5e9,stroke:#43a047,color:#000
  classDef store_transaction fill:#c8e6c9,stroke:#2e7d32,color:#000
  classDef actor fill:#f5f7fa,stroke:#607d8b,color:#000

  customer["Customer"]
  sales("Sales<br>P-03 to P-04")
  closing("Closing<br>P-09 to P-10")
  product_ledger[("Product ledger")]
  sales_record[("Sales record")]

  customer -->|"Purchase request"| sales
  product_ledger -->|"Selling price"| sales
  sales -->|"Sales information"| sales_record
  sales_record -->|"Sales of the day"| closing
  closing -.->|"Revision of selling prices"| product_ledger

  class customer actor
  class sales process_sales
  class closing process_closing
  class product_ledger store_master
  class sales_record store_transaction
```

## 7. Prohibited content

| Prohibited content                                                                                                                                                                           | Reason                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Writing lines or labels that violate the rules in “Edges”                                                                                                                                    | Because the content handed over and the meaning of the line type cannot be read                 |
| Using the same node shape for different concepts, such as a process and a data store, or an event and an external party                                                                      | Because concepts can no longer be distinguished by shape alone                                  |
| Placing nodes that violate the rules in “Nodes and containers”                                                                                                                               | Because the correspondence between the representative node and where it is detailed breaks down |
| Placing enclosures that violate the limits on use, membership, and nesting in “How to draw each type of diagram”                                                                             | Because what an enclosure represents can no longer be read                                      |
| Drawing lines for layout control across groupings                                                                                                                                            | Because lines become long and cross other lines                                                 |
| Writing physical tables, physical columns, implementation classes, functions, detailed APIs, or command options in nodes or edges                                                            | Because it undermines the conceptual level of detail                                            |
| Using original shapes, `style` specified per node, `linkStyle`, or colors or class names different from “Rules for colors and lines” in the D2 Notation Rulebook                             | Because the assignments of colors of the three CDFDs become inconsistent                        |
| Leaving a node for which neither the starting point nor the destination can be explained, a process that is complete with only a self-loop, or an abbreviation that readers cannot interpret | Because the handovers can no longer be traced                                                   |
