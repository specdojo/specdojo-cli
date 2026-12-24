---
specdojo:
  id: specdojo:cdfd-uc-rulebook
  type: rulebook
  deliverable_type: flow
  status: draft
  target_format: markdown
  recipe: specdojo:cdfd-uc-recipe
  sample: specdojo:cdfd-uc-sample
  template: specdojo:cdfd-uc-template
  includes:
    - specdojo:cdfd-mermaid-sequence-rulebook
    - specdojo:cdfd-d2-sequence-rulebook
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: 7ccbac43e7a4e8f3ece027fdb1ec8b1c6c89a22b966aa6821569374e65ea1408
    date: "2026-12-24"
---

# Conceptual Data Flow Diagram (by Use Case) Rulebook

These rules are for showing, for one use case or stream selected in the CDFD overview, the flow from start to end and the information and goods handed over, in tables and conceptual data flow diagrams (Mermaid or D2).

## 1. General policy

- One document details one case ID in “List of detailed CDFDs” of the CDFD overview, and its use case or stream. Follow “Choosing the drawing style” for the unit to draw and the boundary of detailing.
- Follow “Process areas” for the authoritative sources of the cross-group order, the handovers, and the responsibilities, and for comparison with the tables.
- The CDFD overview is the authoritative source for the common principles, such as the division of responsibilities between humans and AI agents, and for the legend, and STSD for the definitions and transitions of statuses; do not redefine them in this document.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, carrying over unresolved matters to the register, and not referring to `deprecated` documents; do not rephrase them in this document or in the deliverables. Handle the formatting and lint of documents in the validation of the repository, and do not include them in “Judging completion”.

## 2. Position in the documentation

The CDFD overview (`cdfd-overview`) selects the case ID (`C-<nn>`), the business purpose, and the scope, and this document works out the flow. Follow “Position in the documentation and term definitions” in the [[specdojo:cdfd-overview-rulebook|CDFD Overview Rulebook]] for which CDFD to create. The CDFD overview is the authoritative source for the division into areas, names, owners, and starting events. Follow this rulebook for decisions on the structure, required items, and prohibited content, and give priority to these content requirements even when they contradict the skeleton or the procedure for creating the document.

## 3. File naming and IDs

- Place the document in the data flow directory under the business specifications of the target product.
- Make the filename and the deliverable ID `cdfd-uc-<topic>`, and add `.md` only to the filename. `<topic>` is a slug of lowercase letters, digits, and hyphens that represents the use case or stream in the CDFD overview.
- Do not add a project ID or authority to the ID of a product deliverable. Example: filename `cdfd-uc-replenishment.md`, ID `cdfd-uc-replenishment`.
- Inherit `C-<nn>` of the CDFD overview for the case ID, and do not assign a new ID or reuse the ID of another case.
- Make the area IDs, process group names or category names, and data store names match the CDFD overview. Use the same ID and name for the same target even when the diagram is divided, and do not assign IDs made only for connection.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required; do not redefine them in this document.

| Field      | Value                                     | Required | Description                                                                                                                                                           |
| ---------- | ----------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `flow`                                    | Yes      | The deliverable type follows `deliverable_type` of this rulebook                                                                                                      |
| `rulebook` | `specdojo:cdfd-uc-rulebook`               | Yes      | Declares the ID of this rulebook                                                                                                                                      |
| `based_on` | IDs of the deliverables used as the basis | Optional | Also use the product deliverable ID when listing the CDFD overview, and list only bases included in the transitive closure of `depends_on` in the deliverable catalog |

Define the case ID, the use case name, and the start and end in the body, and do not add undefined frontmatter fields.

## 5. Content requirements

The template is the authoritative source for the order of the headings and the skeleton of the tables and entry fields; this section does not duplicate them, and defines the information needed for decisions.

- **Identification and boundary of the business (required)**: Show the case ID and business name in the opening sentence, the reason the business exists and its outcome in the purpose, and the scope and what is out of scope in the scope of application.
- **Responsibilities and use of authoritative sources (required)**: Show the responsibilities of the participating units and the boundary of detailing in the process areas, and the use of the authoritative sources selected from the CDFD overview in the data stores.
- **Agreement on the flow (required)**: Show the start and end, the participating units, the related data stores, and the handovers of information and goods in the conceptual data flow.
- **Making pending decisions visible (conditional)**: Only when there are undecided open questions on boundaries, names, responsibilities, or decision makers, place the unresolved matters as the last section.

Follow “Conceptual data flow” for the division of diagrams and the section structure, and “Diagram of returns in exceptions” for the handling of returns.

## 6. Writing guidance

### 6.1. Choosing the drawing style

From the style adopted in the CDFD overview, choose one of the following. Below, the target that one row of a table and one process node of a diagram represent is called a “participating unit”.

| Viewpoint             | Ordinary cross-group use case                                                                                       | Details of the stream-based style                                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Target                | One business that spans two or more process groups. Do not create it for business that closes within a single group | One stream selected in the CDFD overview, and the shared areas it passes through                                                        |
| Participating unit    | Make one process group one representative node, and write its name together with the area IDs it contains           | Make one process area one node, and display `P-xx area name`                                                                            |
| Sets in the tables    | By process group of the CDFD overview                                                                               | By category of the CDFD overview. Do not replace categories with the stages of PDCA                                                     |
| Boundary of detailing | Leave the areas, processes, and key exceptions inside a group to a valid `cdfd-<group>`                             | Show the flow of the target stream and the shared areas in units of areas, and do not depend on deprecated CDFDs by process group       |
| Entry point           | Draw the start occurrence of the case                                                                               | Draw the starting event at the entry point of the stream, and make its wording match the tables in “Process areas” of the CDFD overview |

In either style, draw the inside of a process area (including a set of areas) that multiple streams (use cases) pass through in common in only one place: the CDFD overview or the detailed document of that area. In other detailed documents, place the area as one node, and draw only the lines of the handovers with the area. Show the document that draws the inside in “Reference” of the role table, and do not duplicate the internal processes, the reads and writes of data stores, and the returns in exceptions. Omit, as internal, the data stores that only that area reads and writes, and keep the lines with data stores that other participating units also read and write. Draw the information on exceptions returned from the area to the outside as handovers without omitting it.

Good example: Put the shared execution, evaluation, and completion together in 1 node, and refer to the authoritative source for the inside. Bad example: Redraw the inside of the shared areas for each stream.

### 6.2. Opening sentence and purpose

- In the opening sentence, state explicitly in one sentence the case ID and business name selected in the CDFD overview, and place it before the purpose.
- In the purpose, describe in one or two sentences what the use case or stream is for.
- Do not write in the purpose the approval, design, and checking work of each reader, such as the BA, QE, and approvers.

Good example: The opening sentence is “This document shows the flow of case `C-02`, ‘From stockout to replenishment’”, and the purpose is “To replenish products that ran out, so that they can be sold on the sales floor”. Bad example: The case is not identified, and the purpose is “For the BA to approve and QE to verify”.

### 6.3. Scope of application

- For the scope, show in one line (one sentence) the case ID, the participating units, the start occurrence, the outcome at the end, and the necessary organization and system boundaries.
- For out of scope, show in one line (one sentence) the operation steps, auxiliary operations, implementation details, and so on, and follow “Choosing the drawing style” for the boundary of detailing. If the STSD to which the definitions and transitions of statuses are left has not been created, write the planned ID in inline code.

Good example: Divide the scope as “from inventory falling below the replenishment criteria to sales taking over the products” and out of scope as “the internal ordering steps and status transitions are left to their authoritative sources”. Bad example: Write only “all business concerning replenishment”, and do not decide the boundary with internal processing.

### 6.4. Process areas

- The diagram in “Conceptual data flow” is the authoritative source for the cross-group order from start to end and for the handovers, and the role tables in this section are the authoritative source for the responsibilities. Match the order column and the order passed through at the beginning of the section to the diagram, and when they do not match, correct them on the basis of the diagram. When changing the order, revise the diagram first. At the beginning of the section, also show the case ID and the relationship with the CDFD overview as to which is the authoritative source. Distinguish participating units that take on only conditional plan coordination or completion of missing information from the main path, and show in the order column the situation in which they take part, such as “For plan coordination” or “For filling in missing information”.
- Create a section (`3.1.`, `3.2.`, …) for each of the same sets as in the CDFD overview, and make the heading “group name or category name (area IDs it contains)”. Place only the role table in each section, and do not place bullet lists of inputs, outputs, or data stores.
- The columns of the table are as follows. When the same participating unit appears again, make it a separate row to distinguish the roles.

| Column                    | What to write                                                                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Order                     | The order in which the normal flow passes through it, or the situation in which it takes part conditionally, according to the beginning of this section |
| Process group or category | The name by which areas are combined in the CDFD overview                                                                                               |
| Areas it contains         | The same area IDs as in the CDFD overview. In rows in units of areas, also write the area name; the column may be named “Process area”                  |
| PDCA (optional)           | The position in the CDFD overview, such as Plan, Do, Check, Action, or Overall. It is a classification axis separate from “Process group or category”   |
| Role across groups        | The business responsibility taken on in this case                                                                                                       |
| Reference                 | The CDFD overview or a valid detailed document. For a document that has not been created, put its ID provisionally in inline code                       |

### 6.5. Data stores

- Divide them into the same sections as in the CDFD overview, “Master and configuration data” and “Transaction data”, and show only the rows read or updated in the target case, with the same names and categories. Omit the whole section of a category that has no matching row.
- Make the columns of the table “Data store”, “Related participating units”, and “Use across groups”. Show the related participating units by name or area ID.
- Make each row correspond to the node of the same name in the diagram. Follow the categories of the CDFD overview for physical storage, and do not expand it into the details of the storage location or physical items.

Good example: Select “Product ledger” of the CDFD overview with the same category, and show its use as “Inventory refers to the replenishment criteria”. Bad example: Reproduce all columns of the product ledger and its storage path.

### 6.6. Conceptual data flow

- For nodes, line types, colors, and emoji, follow the notation rules selected in “Legend (common to this product)” of the CDFD overview (the [[specdojo:cdfd-mermaid-sequence-rulebook|Mermaid Sequence Diagram Notation Rulebook]] or the [[specdojo:cdfd-d2-sequence-rulebook|D2 Sequence Diagram Notation Rulebook]]). When no notation is declared, use Mermaid; the sample and template are examples in D2. When the requirements for participating units, direction, or events differ from the notation rules included, give priority to this document.
- **Rules for colors and lines**: In D2, apply “Rules for colors and lines” in the [[specdojo:cdfd-d2-rulebook|D2 Notation Rulebook]] to all three kinds of CDFD, and place the assignment of colors to groups in “Legend (common to this product)” of the CDFD overview. The same colors, thicknesses, and dotted lines are required only in D2. In Mermaid, keep the meaning of the handovers consistent, and give priority to each set of notation rules for the appearance. Follow “Edges” and “Minimal styles for a clean appearance” in the [[specdojo:cdfd-mermaid-rulebook|Mermaid Notation Rulebook]] for the CDFD overview, and “Handover arrows” and “Minimal styles for a clean appearance” in the [[specdojo:cdfd-mermaid-sequence-rulebook|Mermaid Sequence Diagram Notation Rulebook]] for the two detailed kinds; do not color the sequence diagrams.
- For whether emoji are added to the labels of nodes, follow the policy in the legend of the CDFD overview, and keep it consistent across all diagrams in the document and between streams. When adding them, follow the assignment in the legend, and use the same emoji for the same target. Do not add, remove, or change them only in the detailed document.
- Make it possible to follow the normal flow from top to bottom. Following the notation rules, draw with `shape: sequence_diagram` in D2 and `sequenceDiagram` in Mermaid, and make the start occurrence the leftmost vertical line and the end occurrence the rightmost.
- Make the process nodes correspond to the rows of the role tables, and draw the start occurrence and the end occurrence within the normal flow taken as a whole (they need not appear again in divided diagrams and diagrams of returns). Make an event one occurrence per node, and a short sentence by which the occurrence can be judged. If it is long, break the line, and do not reword the original. When a starting event in the CDFD overview lists multiple occurrences, keep the wording of each occurrence and divide the nodes.
- Connect participating units with each other, or a participating unit with a data store, directly, and label the line with a noun for the information or goods handed over. Represent a necessary approval as the nature of the outcome, as in “Approved replenishment request”, and do not place an event that judges a handover condition.
- Do not draw the Orchestrator and its coordination requests and responses; refer to the diagram of instructions in the CDFD overview. Do not add owner roles within the scope as external parties.
- Give the diagram a title in business terms, such as “From stockout to shelf replenishment” or “From filing to the completion record”. In the explanation, write in one sentence the flow or relationships that can be read from the diagram. Put the reference to the legend in a separate short note, and do not redefine the legend.
- Do not create sections for “Handover” or “Where exceptions are returned”. For divided diagrams, create the sections `5.1.`, `5.2.`, … in “Conceptual data flow”. As a guideline, divide when one diagram has more than 15 handover lines, or when a total of 10 or more input and output lines gather at one node, and divide the diagram by consecutive business stage. Count each line of information, goods, start, completion, return, and presenting again as 1, and do not include hidden lines for layout control and lines of the legend. Even within the guideline, divide the diagram if the connections are hard to follow because of crossing lines or crowded labels.
- Even after division, do not omit necessary lines, and show the connecting participating units and data stores again with the same ID and name. In each diagram, briefly note the shared nodes and the range left to other diagrams and references, so that the connection from start to end can be followed.

Good example: Draw the line that passes “Received quantity and acceptance result” from purchasing to sales, and make the title “From stockout to shelf replenishment”. Bad example: Give only the title “Processing flow”, and do not put the names of information on the handover lines.

### 6.7. Diagram of returns in exceptions

- When the scope has a flow that returns a shortage or mismatch to a participating unit that fills in what is missing or decides again, add a diagram of “Returns in exceptions” to “Conceptual data flow”, and draw all of them without narrowing them down by importance (follow “Choosing the drawing style” for the inside of shared areas). Do not create a table that covers all handovers.
- On the line that returns to the participating unit responsible for filling in what is missing or deciding again, put the information returned, such as “Missing items” or “Discrepancy between the record and the accepted goods”. Use the same names and area IDs as in the normal diagram.
- Also when showing that something is presented again, represent it as a line of information such as “Corrected and approved replenishment request”, and do not create columns or condition events for return conditions or conditions to resume. Do not draw internal retries, logs, or operation steps.
- When there are many lines, follow the guideline for division in “Conceptual data flow”, divide the diagram by where they are returned to or by business stage, and show in the title what is returned, as in “Filling in the replenishment request”. Do not remove necessary returns for readability.

Good example: Purchasing returns the missing items to inventory, and inventory presents the corrected and reapproved replenishment request again. Bad example: Draw “Error” without a destination, or remove returns because the lines increased.

### 6.8. Unresolved matters

- Create the section only when a boundary, name, responsibility, or decision maker (the role responsible for the business decisions of this case) is undecided, and omit the whole section when there are none.
- Give the table two columns: “Open question” and “Affected cases and participating units”, and make each open question correspond to an `_UNDECIDED_` mark in the body. Track who decides an open question and when in the register ticket, and do not add columns to the table. Do not keep resolved open questions or an empty table without open questions.

Good example: Show “The authoritative source for the inside of the shared areas is undecided. It affects the nodes and references of the shared areas in `C-01` to `C-03`”. Bad example: Write only “Details will be considered later”.

### 6.9. Judging completion

Check the content on all of the following items.

- The case ID, business name, purpose, scope, area IDs and names, names and categories of data stores, and the assignment of emoji have been compared with the CDFD overview, and there are no discrepancies.
- The participating units and the boundary of detailing follow “Choosing the drawing style”, and the document that draws the inside of each shared area is fixed in one place.
- The rules in each of the sections “Opening sentence and purpose”, “Scope of application”, “Process areas”, and “Data stores” are met.
- With the diagram compared as the authoritative source, the order column of the role tables, the order passed through at the beginning of the section, all participating units, and each row of the tables of data stores match the diagram.
- Each diagram meets the rules in “Conceptual data flow”, and from the diagram alone, the flow can be followed from start to end while the main path and conditional paths are distinguished. The same applies when the diagram is divided.
- All returns in exceptions within the scope are drawn according to “Diagram of returns in exceptions”, and the information returned and the participating units responsible for filling in what is missing or deciding again can be read. The diagram is omitted only when there are no returns.

## 7. Prohibited content

| Prohibited content                                                                                                        | Reason                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Violating the rules in “Process areas”, or writing long notes that retell the diagram                                     | Because it duplicates the maintenance of the diagram, and discrepancies arise at revision                                          |
| Restating a legend or defining a duplicate one in the detailed CDFD                                                       | Because the meaning of symbols becomes inconsistent between streams                                                                |
| Creating cases or divisions into areas that are not in the CDFD overview, or violating the rules in “File naming and IDs” | Because the flow can no longer be traced from the CDFD overview                                                                    |
| Violating the rules in “Choosing the drawing style”                                                                       | Because the inside of the same area is drawn in multiple documents, and it can no longer be decided which is correct               |
| Violating the rules in “Conceptual data flow” and “Diagram of returns in exceptions”, or creating a table of handovers    | Because an authoritative source for handovers arises other than the diagram, and the cross-group flow can no longer be read as one |
| Duplicating status definitions, transition tables, or status transition diagrams                                          | Because it duplicates the maintenance of the STSD                                                                                  |
| Writing physical tables, columns, SQL, implementation classes, detailed APIs, or screen operations                        | Because each change to the implementation would require correcting even the document that records the business agreement           |
