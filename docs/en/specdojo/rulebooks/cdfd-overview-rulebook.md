---
specdojo:
  id: specdojo:cdfd-overview-rulebook
  type: rulebook
  deliverable_type: flow
  status: draft
  target_format: markdown
  recipe: specdojo:cdfd-overview-recipe
  sample:
    - specdojo:cdfd-overview-sample
    - specdojo:kinuya-accounting-cdfd-overview-sample
  template: specdojo:cdfd-overview-template
  includes:
    - specdojo:cdfd-mermaid-rulebook
    - specdojo:cdfd-d2-rulebook
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: e6905b92c848b946b6ff0adf19d7c56c6d26ea53a75d77ba1918d211f7f3f70f
    date: "2026-12-28"
---

# Conceptual Data Flow Diagram (Overview) Rulebook

These rules are for showing the big picture of a business or an operation as the relationship between sets of process areas and the data that they read and write. They define the level of detail and the responsibility boundaries of the CDFD overview and the detailed CDFDs.

## 1. General policy

- Make the CDFD overview a conceptual specification that shows the division into process areas, the categories of data stores, and the handovers. The tables in “Process areas” are the authoritative source for the definitions of areas, the tables in “Data stores” are the authoritative source for the definitions of stores, and the diagrams are the authoritative source for handovers and for requests between groups and between categories.
- Gather the area tables, the data store tables, and the common legend in the CDFD overview. Leave the processing and exception paths inside the areas to the detailed CDFDs of the selected style, and the definitions and transitions of statuses to the status definitions that follow the [[specdojo:stsd-rulebook|STSD Rulebook]].
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance check of the business.

## 2. Position in the documentation and term definitions

When you are asked only to “create a CDFD”, choose the document from what you want to decide, using the following table. If there is no CDFD overview yet, start with the CDFD overview.

| What you want to decide                                                                          | Document to create                | Condition for creating it                                                                                              |
| ------------------------------------------------------------------------------------------------ | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| How to divide the areas, the data stores, and the handovers with the outside of the scope        | CDFD overview (`cdfd-overview`)   | Always create it. Do not omit it even when there is only one group                                                     |
| The processes, order, and exceptions inside one group                                            | By process group (`cdfd-<group>`) | Each group in the process-group style. When there is only one group, decide whether it is needed by the criteria below |
| The order and handover across multiple groups, or the flow of a stream in the stream-based style | By use case (`cdfd-uc-<topic>`)   | When there is business that spans groups, or a stream. Do not create it for business that closes within a single group |

For a small product with only one group, divide the documents as follows.

- If you need to decide any of the order of the processes in the areas, the conditional processes, or the key exceptions, create a CDFD by process group. The CDFD overview covers only the definitions of the areas, the data stores, and the handovers between the group and the outside, and the CDFD by process group covers only the inside of the group.
- If you do not need to decide any of them, create only the CDFD overview, keep the row of the group in “List of detailed CDFDs”, and write “Not created” and the reason in the CDFD ID column.

Choose one of the following structure styles. When there is no declaration in the legend or at the beginning of “Conceptual data flow (overview)”, the default is the process-group style.

| Style               | Representative nodes                                                                                                                       | Where it is detailed                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Process-group style | Process groups, each of which combines areas whose business is of a similar nature                                                         | The inside of a group in the CDFD by process group; the order and handover conditions across multiple groups in the CDFD by use case |
| Stream-based style  | Categories that combine areas by the nature of the business, such as streams, execution cycles, configuration management, and coordinators | The flow of each stream is detailed in units of process areas in the CDFD by use case                                                |

The detailed CDFDs inherit the area IDs, group names or category names, and data store names of the CDFD overview.

- **Process area**: A set of responsibilities that has its own business purpose, main owner, and starting event.
- **Representative node**: A rounded node that represents one group or category. Distinguish it from a `subgraph` or container that encloses areas.
- **Orchestrator**: A coordinator that receives the intent of the user or of automatic execution, and routes requests to each group or category. When you adopt it, define its responsibilities in the target business operations and its input sources.
- **Auxiliary operation**: An operation that supports other areas without producing an independent business outcome, such as listing, searching, referring to a status, validation, and dry-run.

## 3. File naming and IDs

- Use `cdfd-overview.md` and `cdfd-overview` as the basic filename and ID. Do not qualify the ID of a product document; use `<project-id>:cdfd-overview` only when you place a project-specific analysis of the current state under the project documents. The basic location is the data flow directory of the business specifications.
- Make the area ID the form `P-01`, unique within the document, and make it match between the tables, the representative nodes, and the list of detailed CDFDs. Do not give business meaning to the numbering order, and keep the ID after a name change if the responsibility is the same. When you add an area, give it a number that has never been used; when you remove one, leave its number missing. Do not renumber, and do not use a missing number for another area.
- Write a range of area IDs with “to” for consecutive numbers and with “,” where they break (e.g. `P-01 to P-02, P-04 to P-05`). Do not include missing numbers in a range. Use the same way of writing in the section headings, the representative nodes, the list of detailed CDFDs, and the detailed CDFDs.
- Make group names and category names short noun phrases (e.g. Plan, Sales, register stream), and add the range of area IDs that they contain to the representative nodes (e.g. `P-02 to P-06`).
- Make the ID of a detailed CDFD `cdfd-<group>` for CDFDs by process group and `cdfd-uc-<topic>` for CDFDs by use case. `<group>` is the group name in lowercase letters, and `<topic>` is a slug of lowercase letters that represents the use case.
- Make the case ID the form `C-01`, unique within the document.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required. Make `id` the document ID in “File naming and IDs”.

| Field      | Value                             | Required | Description                                                                                                                                                                                                                                                                                                  |
| ---------- | --------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `type`     | `flow`                            | Yes      | Represents a conceptual data flow diagram                                                                                                                                                                                                                                                                    |
| `rulebook` | `specdojo:cdfd-overview-rulebook` | Yes      | Declares the ID of this rulebook                                                                                                                                                                                                                                                                             |
| `based_on` | IDs of preceding deliverables     | Optional | The IDs of the preceding deliverables used as the direct basis for the purpose, scope, and business needs. Do not mechanically copy common background documents or elements in the diagrams. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

Define the purpose and the scope in the body.

## 5. Content requirements

The template is the authoritative source for the order of the headings and the skeleton of the tables and entry fields; follow this rulebook for the content requirements. When you change the requirements in this rulebook, compare, in the same change, the corresponding places in the skeleton of the template, the questions and checks of the recipe, the completed example of the sample, and the included notation rules (Mermaid and D2), and leave no inconsistencies.

| Heading                         | Required    | Content and acceptance criteria                                                                                                                                                                     |
| ------------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opening sentence                | Yes         | Defines the target business or operation in one sentence                                                                                                                                            |
| Purpose                         | Yes         | The sets of areas and the relationship of the data to show as the big picture (one or two sentences)                                                                                                |
| Scope of application            | Yes         | Shows the scope and what is out of scope in one line each, and identifies where it is detailed                                                                                                      |
| Process areas                   | Yes         | A section and an area table for each group or category                                                                                                                                              |
| Data stores                     | Yes         | Two tables, for master and configuration data and for transaction data. Follow the writing guidance in “Data stores” for listing physical storage with them                                         |
| Conceptual data flow (overview) | Yes         | Diagrams of the relationship between the representative nodes of the groups or categories and the stores (Mermaid or D2). Each diagram has a title in business terms and a one-sentence explanation |
| List of detailed CDFDs          | Yes         | The mapping between the areas and the documents that detail them in the selected style                                                                                                              |
| Legend (common to this product) | Conditional | The adopted notation, and a sample diagram and mapping table for shapes, colors, and emoji. Follow the writing guidance for the condition for placing it. Place it only in the CDFD overview        |
| Unresolved matters              | Conditional | Place it as the last section only when there are undecided open questions and impacts                                                                                                               |

- When you omit the legend, close the gap in the section numbers.
- Create the sections `5.1.`, `5.2.`, … only when you divide the conceptual data flow into multiple diagrams.

## 6. Writing guidance

### 6.1. Opening sentence

Define in one sentence what the target business or operation covers. Do not list detailed effects, indicators, or implementation methods.

### 6.2. Purpose

Describe in one or two sentences the business or operation to show as the big picture, and the relationship between the sets of areas and the data.

Example: “As the big picture of shop operations, this document shows the relationship between the purchasing, sales, inventory, customer, and closing groups and the data that they read and write.”

### 6.3. Scope of application

- State the scope and what is out of scope explicitly in one line (one sentence) each.
- Limit the scope to business that is repeated. Treat work that is done only once for the product, such as migration and initial setup before going live, as out of scope, and leave it to the [[specdojo:mip-index-rulebook|Migration Plan]] (`mip-index`) and the [[specdojo:dmd-rulebook|Data Migration Design by Target]] (`dmd-<term>`). Setup done each time a target is added, such as registering a new shop, is business that is repeated.
- State explicitly that the operation steps inside the areas, updates per file, processing branches, processing that changes a status and its starting events, and recovery from exceptions are left to the detailed CDFDs of the selected style. Also identify the authoritative source for the definitions and transitions of statuses. If the STSD has not been created, show the planned `stsd-<term>` in inline code.
- Place policies common to the target business operations, such as the handling of auxiliary operations, in one place, and do not rephrase them for each area.

### 6.4. Process areas

- At the beginning of the section, show the number of areas, the number of groups or categories, and where the authoritative sources are (the tables for areas, the diagrams for handovers, and the detailed CDFDs for the inside).
- Create a section for each group or category, and make the heading “name (range of the area IDs it contains)”. Place only the area table in each section, and do not place bullet lists of main inputs, main outputs, or data stores.
- Keep the number of groups or categories to 8 or fewer. When there are more, combine the sets whose business is of a similar nature. A set with only one area is also allowed.

<!-- prettier-ignore -->
| Column | What to write and assessment criteria |
| --- | --- |
| Area ID | A stable identifier of the form `P-01`. It matches between the tables, the representative nodes, and the list of detailed CDFDs |
| Process area | A short name that makes the business purpose clear. Do not make it only a command name or the name of an implementation part |
| Business purpose | The outcome produced for, or the condition maintained for, the intended audience. Do not make it a list of steps or functions |
| Main owner | The main responsible role. When there are several, also state who is accountable. In the same table, use consistently either the adopted Role codes or the role names in the organization definition, and do not use only personal names or “everyone” |
| PDCA (optional) | Plan, Do, Check, Action, Overall, and so on. Add it only when it is needed as a classification axis separate from the categories of areas |
| Starting event | An event by which the start can be judged. Use expressions such as “The requirements became clear” for areas that define something, and “An instruction was given” or “The time has come” for areas that execute something. Do not use “as needed” or the same sentence as another area in the same group |

An independent area needs its own starting event and business outcome, and inputs, outputs, and stores that can be distinguished from other areas. Do not make an auxiliary operation an area unless it has an independent decision result or update outcome. Do not make work that is done only once an area even when it meets the conditions for an independent area (“Scope of application”). When project management is the target, use the Role codes in `<project-id>:pm-roles` for “Main owner”.

### 6.5. Data stores

- A data store is a logical authoritative source, such as a ledger, document, file, or setting. Divide data stores by update trigger into “Master and configuration data”, which is relatively stable reference information updated by approved changes, and “Transaction data”, which is records, generated files, and destinations of files moved aside, updated each time a business activity takes place.
- At the beginning of the section, show the meaning of the categories, the abbreviations of paths (e.g. the range of `<project-id>`), and what is out of scope (such as the repository infrastructure and the development environment), and place the following columns in the two tables.

<!-- prettier-ignore -->
| Column | What to write and assessment criteria |
| --- | --- |
| Data store | The name of the logical authoritative source. Use the same name as in the diagrams and the detailed CDFDs |
| Main content | The information held. For a generated file, also show the generation source, and for a destination of files moved aside, also show what is moved aside; do not write only “various data” |
| Main storage location (conditional) | The physical location. When there are several, separate them with `,<br>`. When it is shared or contained, note the logical boundary and what it is shared with |

- “Main storage location” is required as implementation evidence when the implementation already exists (retrofit). During design, when there are candidates, place the column and write `_UNDECIDED_` in the undecided cells. At the conceptual stage, where storage locations are not covered, omit the whole column. As a rule, do not let it overlap with the storage range of another store.
- **Physical storage** is a storage location of physical items such as goods and cash, and does not belong to the two categories of data stores, which are authoritative sources of information. When you place it in a diagram, list it, as an exception, at the end of the transaction data table with the same columns. Add a row to that table of the template, and write the name of the place in the “Data store” column, the physical items in “Main content”, and the location and the note “physical storage” in “Main storage location”. When you omit the storage location column, put the note in “Main content”. Explain at the beginning of the section or in the legend that listing it there and using the same color do not mean that it belongs to the category.
- Good example: “Display shelf / the physical goods displayed in the shop / the display shelf in the shop (physical storage)”. Bad example: treating the physical items on the shelf as the same data store as the inventory record, or classifying them as transaction data because the color is the same.

### 6.6. Conceptual data flow (overview)

- At the beginning of the section, declare the adopted style and the relationships to show. Make the title of each diagram business terms such as “Relationship between the PDCA processes and the data”, and write what can be read from it in a one-sentence explanation. Put the drawing conventions together in the legend.
- Make one representative node per group or category, and make its label the name and the range of area IDs. Do not expand it into the internal areas in one diagram, and do not represent a group or category as a `subgraph` or container. Showing the same node again in another diagram is allowed.
- Following “How to draw each type of diagram” in the notation rules, you may enclose two or more representative nodes, together with the data stores and physical storage that they mainly read and write, as a business grouping (a container in D2, a `subgraph` in Mermaid). When you enclose them, show the name of the grouping and the groups and data stores that it contains at the beginning of the section.
- Make the nodes of data stores and physical storage correspond one to one with the rows of “Data stores”, and make the names match. Even when a node appears again in multiple diagrams, treat it as logically one.
- Label the edges with nouns: specific names of data, names of goods, or names of execution requests (such as “Response request”). An update line includes reading before the update, and lines do not mean the execution order or that they are passed every time.
- Participants within the scope are the owners of areas; do not make them external parties. Limit external parties to input sources and output destinations outside the scope. Place starting events in the area tables; in the stream-based style, however, you may show the entry of a stream in the diagram.
- Divide a diagram when the total of representative nodes, data stores, and physical storage in it exceeds 16 (do not count external parties). Divide by data store category or flow of use in the process-group style, and by type of data in the stream-based style. Use the same names in all diagrams.
- In the stream-based style, align the positions of the categories between the data diagrams, and omit from a diagram the categories that have no lines in it. Make sure that each category appears in one of the diagrams, and do not count hidden lines for layout control as handovers.
- In the stream-based style, do not place the Orchestrator in the data diagrams; draw it in a separate diagram of instructions. Draw lines to stores only for direct reads and writes, and draw reads and writes through the CLI from the corresponding category in the data diagrams.
- For shapes, line types, colors, and emoji, follow the [[specdojo:cdfd-mermaid-rulebook|Mermaid Notation Rulebook]] or the [[specdojo:cdfd-d2-rulebook|D2 Notation Rulebook]], whichever is selected in the legend. When no notation is declared, use Mermaid.
- **Rules for colors and lines**: In D2, apply “Rules for colors and lines” in the [[specdojo:cdfd-d2-rulebook|D2 Notation Rulebook]] to all three kinds of CDFD, and place the assignment of colors to groups in “Legend (common to this product)” of the CDFD overview. The same colors, thicknesses, and dotted lines are required only in D2. In Mermaid, keep the meaning of the handovers consistent, and give priority to each set of notation rules for the appearance. Follow “Edges” and “Minimal styles for a clean appearance” in the [[specdojo:cdfd-mermaid-rulebook|Mermaid Notation Rulebook]] for the CDFD overview, and “Handover arrows” and “Minimal styles for a clean appearance” in the [[specdojo:cdfd-mermaid-sequence-rulebook|Mermaid Sequence Diagram Notation Rulebook]] for the two detailed kinds; do not color the sequence diagrams.

### 6.7. List of detailed CDFDs

At the beginning of the section, show the division of detailing in “Position in the documentation and term definitions” and the authoritative source for status definitions. Do not maintain the internal processes in duplicate. Follow the [[specdojo:cdfd-uc-rulebook|CDFD by Use Case Rulebook]] for the structure of CDFDs by use case.

| Table                  | Standard columns                                                                                       | Acceptance criteria                                                                                                                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CDFDs by process group | Process group, areas it contains, CDFD ID                                                              | In the process-group style, list every group in one row each, and map each area to exactly one of them. In the stream-based style, omit the table or use it as a record for a transition period or of deprecated documents |
| CDFDs by use case      | Case ID, use case (stream name), business purpose, groups it spans (target streams and areas), CDFD ID | In the process-group style, list the detailed CDFDs that define the order and handover conditions across multiple groups; in the stream-based style, list the detailed CDFDs that define the flow of each stream           |

When there is only one group, omit the table of CDFDs by use case, and write in one sentence that no business spans groups.

### 6.8. Legend (common to this product)

- Create it when you adopt D2, or when you decide colors or emoji. The same applies even when there is only one detailed CDFD or none is created, because an authoritative source is needed for the declaration of the notation and the color scheme. You may omit it only when you draw all diagrams with just the default legend of Mermaid.
- Declare the adopted notation (Mermaid or D2), and show a sample diagram and a mapping table. You may also declare the structure style. When no notation is declared, use the default legend of Mermaid.
- Give the mapping table the following columns. Include rows only for the nodes, enclosures, and line types (information, lines reading from data stores, goods, revision, starting events) that one of the CDFDs of this product uses, and give processes one row per process group.

| Column               | Required    | What to write                                                                                                                                                                                                                                        |
| -------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Concept              | Yes         | What the node, enclosure, or line represents                                                                                                                                                                                                         |
| Shape / line         | Yes         | The shape, line type, and thickness in the notation rules. For Mermaid sequence diagrams, the kinds of participants and arrows                                                                                                                       |
| Class and color      | Conditional | The class name, and the colors of the fill and the line. Omit the column when you do not use colors in Mermaid                                                                                                                                       |
| Diagrams that use it | Optional    | CDFD overview, by process group, by use case, or all. When you omit the column, add the kind of diagram to “Concept” or “Shape / line” in the rows used only in some diagrams (such as the line of a starting event, used only in sequence diagrams) |
| Example emoji        | Conditional | The emoji to assign. Omit the column when you do not use emoji                                                                                                                                                                                       |

- The detailed CDFDs refer to this section and do not restate the legend. Also place the samples of enclosures and line types in the legend diagram of this section, and do not place a legend in the individual diagrams. The kinds of enclosures and the line types used, which the Mermaid Notation Rulebook requires in the note directly after a diagram, do not count as a restatement.

### 6.9. Unresolved matters

Create the section only when a boundary, name, responsibility, decision maker, or storage location is undecided, and give the table two columns: “Open question” and “Impact”. Track who decides, when, and the progress of resolution in the register ticket, and do not add columns to the table. Make the `_UNDECIDED_` marks in the body correspond to the open questions, and write in the impact the areas, stores, diagrams, and detailed documents that the decision changes.

### 6.10. Judging completion

On the premise that the frontmatter check in the `Validation` section of the [[specdojo:document-metadata-standard|Document Metadata Standard]], and `npx specdojo-docs-lint mermaid` or `npx specdojo-docs-lint d2` according to the adopted notation, end with exit code 0, compare the business content in the following order. The done criteria require all items to pass.

1. Read the opening sentence, the purpose, and the scope of application, and check that the target business operations, the relationships to show, what is out of scope, and where it is detailed can be identified under the conditions in “Content requirements” and each part of the writing guidance.
2. Compare the area tables with the representative nodes and the list of detailed CDFDs, and check that they meet the required columns, the way of writing owners, and the conditions for independent areas in “Process areas”, and the way of writing ranges in “File naming and IDs”, and that each area belongs to one group or category. Check that there are 8 or fewer groups or categories.
3. Compare the store list and the diagrams in both directions, and check that they meet the categories, standard columns, and storage location conditions in “Data stores”, and that all rows and nodes correspond one to one by name. Check that physical storage is listed according to the exception in the same section and can be distinguished from the two categories of data.
4. Trace the lines of each diagram from the start point to the end point, and check that they meet the representative units, labels, external parties, and division condition of 16 nodes or fewer in “Conceptual data flow (overview)”, and that no handover needed for the business outcomes is missing. For the stream-based style, also check the placement and coverage of the categories, and the distinction between direct reads and writes by the coordinator and those through the CLI.
5. Read the detailed documents, the legend, and the unresolved matters, and check that the division of roles and the references that follow each part of the writing guidance can be identified, and that the undecided open questions and the impacts correspond.

## 7. Prohibited content

| Prohibited content                                                                                                                                                  | Reason                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Adding bullet lists of main inputs, main outputs, or stores to the area tables                                                                                      | It duplicates the maintenance of the diagrams, which are the authoritative source for handovers            |
| Representing a group or category as a `subgraph` or container (except the enclosure of a business grouping), or expanding it into the internal areas in one diagram | The correspondence between the representative nodes and the area tables and detailed documents breaks down |
| Combining areas whose business is of a different nature into one group without a reason                                                                             | The boundaries of detailing, and overlaps and gaps, can no longer be checked                               |
| Writing internal operations, exception branches, physical tables, columns, SQL, implementation classes, detailed APIs, or command options in the CDFD overview      | It undermines the delegation to the detailed CDFDs and the conceptual level of detail                      |
| Making the CDFD the authoritative source for status definitions or transition tables                                                                                | It duplicates the maintenance of the STSD                                                                  |
| Making an auxiliary operation without a business outcome an independent area                                                                                        | It makes a supporting operation look like a business outcome                                               |
| Using different names for the same target in tables, diagrams, and detailed documents, or leaving edges and nodes without a label or a corresponding row            | The handovers and correspondences cannot be read                                                           |
| Drawing an owner within the scope as an external party                                                                                                              | It shows the business boundary and where the responsibility lies incorrectly                               |
| Classifying physical storage as the same concept as data stores of information                                                                                      | The handovers of physical items and of their records can no longer be distinguished                        |
