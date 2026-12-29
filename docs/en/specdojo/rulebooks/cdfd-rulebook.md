---
specdojo:
  id: specdojo:cdfd-rulebook
  type: rulebook
  deliverable_type: flow
  status: draft
  target_format: markdown
  recipe: specdojo:cdfd-recipe
  sample:
    - specdojo:cdfd-sample
    - specdojo:kinuya-accounting-cdfd-bridge-sample
  template: specdojo:cdfd-template
  includes:
    - specdojo:cdfd-mermaid-sequence-rulebook
    - specdojo:cdfd-d2-sequence-rulebook
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: b5245e7f2d52c066541a228c665cb3f69fb3d2593a867a813e6dfeafc0174b9e
    date: "2026-12-28"
---

# Conceptual Data Flow Diagram (by Process Group) Rulebook

These rules are for agreeing, for one process group of the CDFD overview, on the internal processes of all areas, the handovers between areas, the key exceptions, and the delegation outside the group, using tables and conceptual data flow diagrams (sequence diagrams in Mermaid or D2).

## 1. General policy

- Follow “Process areas” for the unit that one document details.
- “Process areas” is the authoritative source for the business purpose, owner, start condition, completion condition, and requirement level of processes; the diagram is the authoritative source for handovers; “Main inputs and outputs of individual processes” is the authoritative source for the inputs and outputs of each process.
- Make one node a process that has one business purpose and one completion condition. Avoid mechanically splitting a process operation by operation, and avoid packing multiple decisions, updates, or generation steps into one.
- Follow “Conceptual data flow” for the boundary between the internal flow and delegation outside the group.
- Show only the processes that change a status and their starting events; STSD is the authoritative source for status names, conditions for being in a status, source statuses, target statuses, events, and transition conditions.
- Cover the key exceptions that change the business result; do not list all logs and internal errors.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Confirm that the frontmatter check in the `Validation` section of the [[specdojo:document-metadata-standard|Document Metadata Standard]], and `npx specdojo-docs-lint mermaid` or `npx specdojo-docs-lint d2` for the diagrams according to the adopted notation, end with exit code 0; do not include this in the acceptance check of the business content.
- **What to update at revision**: “Position in the documentation and term definitions” defines the sections to revisit when a document that this document depends on changes, and the Role code that checks them.

## 2. Position in the documentation and term definitions

The CDFD overview defines the division into areas and groups and the handovers between groups and data stores; this document defines the inside of one group; the use-case CDFD defines the order across multiple groups and the conditions for handing over. Follow “Position in the documentation and term definitions” in the [[specdojo:cdfd-overview-rulebook|CDFD Overview Rulebook]] for which of them to create and how to divide them when there is only one group. When one of the following documents changes, `BA` must update the corresponding places in this document and `ARC` must check the consistency of tables, diagrams, and IDs.

| Changed document                                                       | Places to revisit in this document                                                                                 |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Division into areas and groups in the CDFD overview                    | Sections of process areas, process IDs and exception IDs, division units of the conceptual data flow               |
| Data stores in the CDFD overview                                       | Data stores, nodes of the conceptual data flow, data stores in the main inputs and outputs of individual processes |
| Legend in the CDFD overview, or the adopted notation rules             | Diagrams of the conceptual data flow and the notes directly after them                                             |
| STSD                                                                   | References to status transitions                                                                                   |
| Process-group CDFDs and use-case CDFDs that this document delegates to | Key exceptions and delegation outside the group, delegation target nodes of the conceptual data flow               |

| Term          | Meaning to distinguish                                                                                                             |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Process group | A set of areas whose business is of a similar nature. The unit of one document                                                     |
| Process area  | A set of responsibilities whose ID, name, business purpose, owner, and starting event are defined in the CDFD overview             |
| Process       | A unit of processing that runs when its start condition is met, receives inputs, and produces one business output or status change |

## 3. File naming and IDs

- Place `cdfd-<group>.md` in the data flow directory of the business specifications of the target product. `<group>` is a slug of lowercase letters, digits, and hyphens that represents the group name in the CDFD overview.
- Make the product deliverable ID the unqualified `cdfd-<group>` (e.g. `cdfd-sales`). `cdfd-overview` for the CDFD overview and `cdfd-uc-<topic>` for use cases are out of scope.
- Make the process ID `P-<nn>-<nn>` (e.g. `P-03-02`), which adds a two-digit branch number to the area ID `P-<nn>`; do not use the form `P-01` that is unique only within the document.
- Make the exception ID `E-<nn>-<nn>`; when an exception spans multiple areas, use the number of the area that detects it first.
- Keep the ID of the same process or exception after its name changes, and make it match between tables and diagrams.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required. Follow “File naming and IDs” for `id`, and write the title and the purpose of use in the H1 and “Purpose”.

| Field      | Value                                         | Required | Description                                                                                                                                                                                                                                             |
| ---------- | --------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `flow`                                        | Yes      | Represents a conceptual data flow diagram                                                                                                                                                                                                               |
| `rulebook` | `specdojo:cdfd-rulebook`                      | Yes      | Declares the ID of this rulebook                                                                                                                                                                                                                        |
| `based_on` | IDs of the documents used as the direct basis | Optional | Use the documents actually used as the direct basis, such as the CDFD overview, limited to those within the transitive closure of `depends_on` in the deliverable catalog. For product documents, also use unqualified IDs for the referenced documents |

## 5. Content requirements

Use the template declared in the frontmatter for the order and skeleton of the sections, and accept each section on the following conditions.

| Heading                                         | Required | Content                                                                                                                                                                |
| ----------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Purpose                                         | Yes      | Shows in one or two sentences the situation in which the document is used and what it is used to decide                                                                |
| Scope of application                            | Yes      | Shows the scope and what is out of scope in one line each                                                                                                              |
| Process areas                                   | Yes      | Contains only a process table for each area                                                                                                                            |
| Data stores                                     | Yes      | Shows a subset of the CDFD overview with the same names and categories, and distinguishes reads from writes                                                            |
| Conceptual data flow                            | Yes      | A sequence diagram with one process per vertical line, and an explanation and notes of one or two sentences                                                            |
| Main inputs and outputs of individual processes | Yes      | An input/output table per process that corresponds to the division units of the diagrams                                                                               |
| References to status transitions                | Yes      | The correspondence between the processes that change a status and STSD. Even when none applies, state the fact and the basis for confirming it                         |
| Key exceptions and delegation outside the group | Yes      | Detection, stopping range, handling, and resumption, and the delegation boundaries. Even when a category has 0 entries, state the fact and the basis for confirming it |
| Unresolved matters                              | Optional | Open questions, and the areas, processes, exceptions, and delegations they affect                                                                                      |

## 6. Writing guidance

### 6.1. Purpose and scope of application

- For the purpose, show the situation of use (such as agreeing on business boundaries, or input to subsequent design) in which the document is used to make decisions about the internal flow, the handovers between areas, the key exceptions, and the delegation. Do not write the assignment of roles that create, check, or approve the document.
  - Good example: “This document is for agreeing on the internal flow of the purchasing group and its delegation boundaries with inventory and sales, and for use as input to subsequent design”
  - Bad example: “The shop representative approves it, the developer uses it for design, and the reviewer checks it”
- For the scope in the scope of application, show the group, period, organization, system boundary, start, and end; for out of scope, show the responsibilities of other groups, cross-group use cases, and the documents that hold the details. Follow “Scope of application” in the [[specdojo:cdfd-overview-rulebook|CDFD Overview Rulebook]] and treat work done only once, such as migration, as out of scope; do not make it a process.
- For common principles such as the division of responsibilities between humans and AI agents, refer to the CDFD overview or the project policy.

### 6.2. Process areas

- Detail all areas belonging to one process group in one document, and make each area belong to exactly one document. Use the same structure for a group with a single area. At the beginning, show the group name, the number of areas, and which facts the CDFD overview is the authoritative source for; inherit the IDs and names of the areas that belong to the group, and do not add, delete, or move areas.
- Create a section named “area name (area ID)” for each area and place only the process table in it. Do not copy the business purpose, owner, and starting event of the area from the CDFD overview.
- Place at least one process in each area, and make one row correspond to one node.

| Column               | What to write and assessment criteria                                                                                                                                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Process ID           | Branch number of the area it belongs to. It matches between tables and diagrams                                                                                                                                                                              |
| Process              | A short name that shows one business purpose. Do not pack in multiple processes or sequences of operations                                                                                                                                                   |
| Business purpose     | The outcome produced for, or the condition maintained for, the people concerned. Do not make it a list of steps or transitions                                                                                                                               |
| Main owner           | The main responsible role or external party. Do not use personal names, and state final decisions by humans explicitly                                                                                                                                       |
| Start condition      | An event, completion of a preceding stage, or approval condition that can be judged. Do not leave it at “as needed”                                                                                                                                          |
| Completion condition | A fact that corresponds to the main output or the finalization of the authoritative source and can be judged yes / no. For a process that starts and ends normally even with 0 items to process, also state the completion condition for the case of 0 items |
| Requirement level    | Required / Conditional / Optional. For conditional and optional processes, show the start condition and the normal handling when not started                                                                                                                 |

### 6.3. Data stores

- Place only the rows that this group reads or writes, in the same categories as “Master and configuration data” and “Transaction data” in the CDFD overview. Omit the whole section of a category that has no matching row.
- Make the columns “Data store”, “Read/write”, and “Use in this group”. Make the read/write value “Read”, “Update”, or “Read and update”; for a storage location of physical items, show the handover of the physical items in the use.
- Make names and categories match the CDFD overview, and make table rows and diagram nodes correspond one to one. Keep the name also when the same node appears again in a divided diagram.

### 6.4. Conceptual data flow

- Apply the sequence diagram notation rules for the notation selected in “Legend (common to this product)” of the CDFD overview (the [[specdojo:cdfd-mermaid-sequence-rulebook|Mermaid Sequence Diagram Notation Rulebook]] or the [[specdojo:cdfd-d2-sequence-rulebook|D2 Sequence Diagram Notation Rulebook]]); when no notation is declared, use Mermaid.
- **Rules for colors and lines**: In D2, apply “Rules for colors and lines” in the [[specdojo:cdfd-d2-rulebook|D2 Notation Rulebook]] to all three kinds of CDFD, and place the assignment of colors to groups in “Legend (common to this product)” of the CDFD overview. The same colors, thicknesses, and dotted lines are required only in D2. In Mermaid, keep the meaning of the handovers consistent, and give priority to each set of notation rules for the appearance. Follow “Edges” and “Minimal styles for a clean appearance” in the [[specdojo:cdfd-mermaid-rulebook|Mermaid Notation Rulebook]] for the CDFD overview, and “Handover arrows” and “Minimal styles for a clean appearance” in the [[specdojo:cdfd-mermaid-sequence-rulebook|Mermaid Sequence Diagram Notation Rulebook]] for the two detailed kinds; do not color the sequence diagrams.
- Make the diagram a sequence diagram of the same form as for use cases, and use a vertical lifeline for each process (with the main owner added to its heading), external party, delegation target group, and data store. Make each row of “Process areas” one vertical line, and do not repeat the area representative nodes of the CDFD overview.
- Do not make a starting event a vertical line; use it as the label of a dotted line marked with ⚡ that points to the process it starts. Number the handovers with step numbers, and draw handovers one by one without combining them.
- Treat handovers between areas in the same group as internal flow, and place both processes in the same diagram or in corresponding divided diagrams. Do not treat internal flow as delegation outside the group. For other groups, place only the vertical line of the delegation target group, and leave the internal processing and the cross-group order to the corresponding CDFD.
- Divide by area, or by processes whose business is of a similar nature. For conditional and optional processes, make it possible to follow both the path when they are started and the path that completes normally without starting them. Do the same for the path on which a required process ends normally with 0 items; follow “Handover arrows” in the selected sequence diagram notation rules for how to draw it.
- Following “Legend and readability” in the notation rules, make the note directly after the diagram show, in one or two sentences, where the legend comes from, the line types used, the omitted inputs and outputs and the reason, and the shared vertical lines. Do not restate the assignment of colors and emoji. Do not place a legend in the diagram.

### 6.5. Main inputs and outputs of individual processes

- Create sections by the same division units as the diagrams, and list every process exactly once. Do not omit the table even when there is only one process.
- Make the columns “Process ID”, “Process”, “Main inputs”, “Main outputs”, and “Data store”. Do not duplicate the business purpose, owner, start condition, or requirement level.
- Make the names and categories of the data stores match “Data stores” and the CDFD overview.

### 6.6. References to status transitions

Make the columns “Target”, “Process that changes the status”, and “Status definition (STSD)”. When no process applies, write the fact and the basis for confirming it in one sentence, and omit the table.

Do not omit the table even when the STSD has not been created; write the planned `stsd-<term>` in inline code. Do not add status names or transition conditions in this document. When the start condition or completion condition of a process cannot be judged until the status categories are decided, place the creation of the STSD in “Unresolved matters”.

### 6.7. Key exceptions and delegation outside the group

- Make the columns for key exceptions “Exception ID”, “Target process”, “Detection condition”, “Stopping range”, “Handling in this group”, and “Condition to continue or resume”. In the stopping range, show the subsequent processes, outputs, and delegations that must not be started or finalized.
- Make the columns for delegation “Delegated to”, “Matter delegated”, “Information handed over”, and “Condition for returning to this group”.
- Even when a category has 0 entries, keep the section, write the range checked and the conclusion that nothing applies in one sentence, and omit the table.

### 6.8. Unresolved matters

- Place the section only when there are open questions, and give the table two columns: “Open question” and “Affected areas, processes, exceptions, and delegations”. Track who decides and when in the register ticket, and do not add columns to the table.
- Start an open question with `_UNDECIDED_:`, and show what it affects by ID.
- Once an open question is decided, reflect it in the body and delete its row; follow the [[specdojo:document-metadata-standard|Document Metadata Standard]] for tracking the remaining open questions.

### 6.9. Judging completion

Check all required conditions using “Content requirements” and “Writing guidance” together with the selected notation rules and the prohibited content specific to this kata. Go through the tables and diagrams in the following order, and judge pass / fail for each condition. When a conditional requirement does not apply, check the basis for that. The document fails if any required condition is missing or inconsistent.

1. Read the purpose and scope of application, and check that there is one section for each of the areas that belong to the group in the CDFD overview.
2. Trace each process from its start to its main output and the finalization of the authoritative source, and check the completion condition, the case where a conditional or optional process is not started, and normal completion when a required process has 0 items. Check the IDs and names in the tables, diagrams, and input/output tables, that each process is listed only once in the input/output tables, and the names, categories, and read/write values of the data stores.
3. Check the internal flow between areas and the notes directly after the diagrams, and identify the STSD from every process that changes a status.
4. Using all columns of the tables, check each key exception from detection to stopping, handling, and resumption, and each delegation for the receiver, responsibility, information, and return condition. For categories with 0 entries, also read the basis for confirming that.

## 7. Prohibited content

| Prohibited content                                                                                                                                                        | Reason                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Placing bullet lists of main inputs, main outputs, or data stores in process areas, or writing long notes that retell the diagram in prose                                | The diagram is the authoritative source for handovers, and the main inputs and outputs of individual processes is the authoritative source for the inputs and outputs of each process |
| Restating a legend or defining a separate one in the detailed CDFD                                                                                                        | The CDFD overview is the authoritative source for the legend                                                                                                                          |
| Violating the rules in “Process areas” on the unit of one document and on which document each area belongs to                                                             | -                                                                                                                                                                                     |
| Writing physical tables, columns, SQL, implementation classes, or detailed APIs in the conceptual flow                                                                    | -                                                                                                                                                                                     |
| Defining status names or meanings in the CDFD, or duplicating tables of source statuses, target statuses, and conditions or transition diagrams with statuses as vertices | STSD is the authoritative source for the definitions and transitions of statuses                                                                                                      |
| Violating the rules in “Conceptual data flow” on the internal flow and the delegation boundary                                                                            | -                                                                                                                                                                                     |
| Making auxiliary operations without a business outcome of their own, such as listing, searching, referring to a status, validation, and dry-run, independent processes    | One node is a process that has one business purpose and one completion condition                                                                                                      |
| Writing the same fact redundantly across the process tables, input/output tables, notes directly after diagrams, and exception tables                                     | Each table and diagram is the authoritative source for its own part                                                                                                                   |
