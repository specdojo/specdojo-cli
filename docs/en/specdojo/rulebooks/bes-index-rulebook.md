---
specdojo:
  id: specdojo:bes-index-rulebook
  type: rulebook
  deliverable_type: requirement
  status: draft
  target_format: markdown
  recipe: not-needed
  sample: specdojo:bes-index-sample
  template: not-needed
  translated_from:
    locale: ja
    source_hash: 29b789ddff88acb8332c8b8e27152a0e317cd47addbd1713dbcbba9a26ea1001
    date: "2026-12-28"
---

# Business Event List (BES Index) Rulebook

These rules are for creating an entry-point document that lists the occurrences that start each process area of the business, so that business process specifications, event processing design, and test design can refer to the same units of occurrence. They define the range the list covers, the level of detail of its rows, and how to decide when to detail an event in an individual business event specification (BES).

## 1. General policy

- Have exactly one authoritative business event list per system or agreed scope. The range is the process areas defined by the higher-level conceptual data flow diagram (overview), and the rows of the list are created from the starting events of those areas.
- Judge completeness against the higher-level process areas. Aim for a state in which every area has one or more corresponding rows, and every row can be traced to one area. Do not add occurrences that arise inside an area to the list unless they are starting events in the higher-level document.
- One row represents one business occurrence, in the past tense, as a fact that happened. Do not cover processing steps, screen operations, or implementation-level messages.
- Detail an occurrence in an individual BES when any of its boundary of occurrence, point in time, starting point, conditions for occurrence, factual data, or correlation cannot be judged from one row. The [[specdojo:bes-rulebook|Business Event Specification Rulebook]] is the authoritative source for how to write the individual specifications.
- Separate what was confirmed from the higher-level document from what is inferred or unresolved.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository.

## 2. Position in the documentation

The list is the entry point from which BPS, UI, event processing, and test design refer to the same occurrences. Leave the start relationships between events and processes and the processing steps to BPS, decision rules to BR, the meaning and transitions of statuses to the status definition, and the structure, values, and syntax of factual data to the data model and schemas.

## 3. File naming and IDs

- The filename is basically `bes-index.md` and the document ID is basically `bes-index`; under a project, add the authority of that project. The [[specdojo:docs-structure-guide|Documentation Structure Guide]] is the authoritative source for the common rules on naming and location.
- Make the event IDs in the list `bes-<event>`, where `<event>` is a slug of lowercase letters, digits, and hyphens that distinguishes the occurrence (e.g. `bes-cash-sale-confirmed`). Each ID must conform to `^bes-[a-z0-9][a-z0-9-]*$` and be unique in the list, including retired rows.
- When an individual BES details the whole of a row, make the document ID of the individual BES match the event ID of the row. When it details only some of the ways in which the row's event is established, give the individual BES a different ID, and show the correspondence in the table of “Detailing in individual specifications”. For a sample, distinguish its document ID from that of the real document following the Document Metadata Standard, and show the correspondence with the event ID in the detailing table.
- Link from the detailing table to the individual BES, and make the list and the event ID of the corresponding row identifiable from the individual BES as well.
- Even when an individual BES exists first, create the row from the starting event in the higher-level document, and then map the BES to the row. If a BES has no corresponding row because a starting event is missing from the higher-level document, correct the higher-level document and then add the row. If it is an occurrence inside an area, do not add a row; write in the introduction of the BES that it is out of scope of the list.

### 3.1. Managing additions, changes, and retirement

- Compare a row to be added with the starting events in the higher-level document and with the existing rows. A change to columns or IDs affects the individual BES, BPS, BR, UI, data model, event contracts, implementation, test specifications, and acceptance criteria. Update the valid referring documents so that they point to the successor or the alternative.
- When the event itself is retired or replaced, keep the row, add “(retired)” to the event name, and state in the conditions for occurrence the reason, the time, and the successor ID (or the alternative operation if there is none). Do not include retired rows in the completeness count of the current areas, and do not reuse event IDs. This document is authoritative for whether rows are kept or removed.
- Even if only the individual BES is retired, keep the row of the list valid as long as the occurrence continues to exist. In the detailing table, switch to the successor specification, or remove the detailing correspondence if the event can be judged from the list alone. If there is no successor and detailing is still needed, leave it in the unresolved matters.
- Do not put row IDs, which are not documents, in `supersedes` of the frontmatter; show the correspondence between the old and new rows in the body.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field        | Value                                             | Required    | Description                                                                                                                                                                   |
| ------------ | ------------------------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`       | `requirement`                                     | Yes         | Represents a business event list                                                                                                                                              |
| `rulebook`   | `specdojo:bes-index-rulebook`                     | Yes         | Declares the ID of this rulebook                                                                                                                                              |
| `based_on`   | ID of the conceptual data flow diagram (overview) | Recommended | Shows the document used as the source of the starting events. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |
| `supersedes` | Array of old document IDs                         | Conditional | Used when an existing business event list is replaced                                                                                                                         |

## 5. Content requirements

Because no template is provided, the following is the standard for the structure of the body.

| What is described                              | Required / optional                          | Assessment criterion                                                                                                                                     |
| ---------------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview at the beginning                      | Required                                     | The scope, the source of the starting events, the users of the list, and where matters are delegated (BES, BPS, BR, and status definition) are clear     |
| Business event list                            | Required                                     | Every starting event in the higher-level document corresponds to a row, and each row satisfies the columns in the table below                            |
| Detailing in individual specifications         | When an individual BES exists or is planned  | It maps the row to be detailed, the individual specification, the range to be detailed, and the reason to each other                                     |
| Unresolved matters and conditions for approval | When there is unresolved or inferred content | It shows the open question, the current handling, the impact on use, and the range and conditions under which the list can be treated as finalized input |

“Detailing in individual specifications” and “Unresolved matters and conditions for approval” may be omitted when there is no applicable content. Put the purpose and scope of application together in the overview at the beginning; adding them as an independent section is optional. Sections that describe the details of processing steps, syntax, or data structures are not needed; refer to the respective authoritative sources.

### 5.1. Columns of the business event list

Fix the order of the columns to the order of the following table.

| Column name               | Required | What to write                                                                                                                                                                               |
| ------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Event ID                  | Yes      | Unique ID that follows “File naming and IDs”                                                                                                                                                |
| Event name                | Yes      | Japanese name in the past tense that business users can understand (in a document in another language, follow [[specdojo:document-metadata-standard\|Document language and substitutions]]) |
| Starting area             | Yes      | Area ID of the process area that is started                                                                                                                                                 |
| What happened             | Yes      | Describe in one sentence the business fact that was established                                                                                                                             |
| When it happened          | Yes      | The point observed as the time of occurrence. Show the distinction between the request, finalization, and post-processing                                                                   |
| Who / what                | Yes      | The person, system, or outside party that causes the occurrence, or the passage of time                                                                                                     |
| Conditions for occurrence | Yes      | Outline of the conditions needed for the event to be established. If it can be established in more than one way, distinguish them                                                           |
| Factual data              | Yes      | Business conceptual names of the information that can be observed at the point of occurrence                                                                                                |

### 5.2. Columns of the detailing in individual specifications

| Column name              | Required | What to write                                                                                                                                                  |
| ------------------------ | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Event ID                 | Yes      | Row of the list to be detailed                                                                                                                                 |
| Individual specification | Yes      | Link to the individual BES. If it has not been created, place its document ID as a placeholder and state so                                                    |
| Range to be detailed     | Yes      | Whether it is the whole of the row or only some of the ways in which the event of the row is established                                                       |
| Reason for detailing     | Yes      | Identify the boundary of occurrence, point in time, starting point, conditions for occurrence, factual data, or correlation that cannot be judged from one row |

## 6. Writing guidance

Simply copy the area IDs, area names, and wording of the starting events from the higher-level document, and add in the list the information needed to judge the occurrence. The list is the authoritative source for the common scope and terms, and the individual BES details only the differences.

### 6.1. Overview at the beginning

- Decision criterion: Make it possible for readers to explain what the list covers completely, what it does not cover, and where that is delegated.
- Good example: “List the starting events of the 10 areas in the conceptual data flow diagram (overview). The steps after an event is received are left to BPS, and the calculation of amounts to BR.”
- Bad example: “Summarize the events that occur in the system.” Neither the range nor the criterion for completeness is clear.

### 6.2. Dividing into rows

- Decision criterion: When a starting event in the higher-level document lists separate occurrences with “,”, divide them into rows; when it lists the ways in which the same occurrence is established with “or”, use one row and distinguish them in the conditions for occurrence. Even when the same occurrence is written in more than one area, if it cannot be judged whether they are the same fact, use separate rows and list the question in the unresolved matters.
- Good example: “Make ‘The shop closed for the day’ and ‘The closing at the end of the month was finalized’ separate rows.”
- Bad example: “Put the occurrences related to closing together in one row.” Neither the point of occurrence nor the starting area can be fixed to one.

### 6.3. What happened and event name

- Decision criterion: Write the established fact in the past tense, and do not make it the name of processing or an operation. Make it distinguishable from adjacent occurrences by the name alone.
- Good example: “An over-the-counter cash checkout was finalized”
- Bad example: “Checkout processing” It cannot be judged whether this is an occurrence or a procedure.

### 6.4. When it happened

- Decision criterion: Show which of the request, reception, finalization, and completion of post-processing is the point of occurrence. For an occurrence that arrives periodically, use the point at which the defined period is reached.
- Good example: “The point at which the shopkeeper on duty confirmed receipt and finalized the checkout. It does not wait for the printing of the shop copy to complete.”
- Bad example: “At checkout” It is unclear whether this is input, finalization, or printing.

### 6.5. Who / what

- Decision criterion: Write the party that causes the occurrence as a role code, a role name, or the name of the responsibility of a system. For an occurrence that arises from the passage of time, say so, and do not assign a person in charge. Separate the responsibility for approval from the party that causes the occurrence.
- Good example: “Shopkeeper on duty (accountable: shop representative)”, “Passage of time (closing time)”
- Bad example: “The person in charge or the system” It is unclear which of them causes it.

### 6.6. Conditions for occurrence

- Decision criterion: Write the outline of the conditions needed for the event to be established, and refer to BR for the decision rules themselves and to the status definition for status transitions. If typical cases in which the event does not occur are needed for the judgment, write them so that they can be read as the negation of the conditions.
- Good example: “The amount received is equal to or greater than the amount due, and the transaction is not finalized.”
- Bad example: “When checkout is possible” There is no basis for the judgment.

### 6.7. Factual data

- Decision criterion: List, by business conceptual names, only the information that can be observed at the point of occurrence. Do not include results that are known only after the occurrence. If the data has not been compared with the authoritative data model, leave that in the unresolved matters.
- Good example: “Transaction number, finalization time, finalized by, amount due”
- Bad example: “`sales_tbl.amt`, processing result” A physical name and a result after the occurrence are mixed in.

### 6.8. Detailing in individual specifications

- Decision criterion: Follow “General policy” for whether detailing is needed, and write what cannot be judged as the reason. When only part of a row is detailed, show the range, and apply the definition in the list to the rest.
- Good example: “Detail the acceptance of a credit sale in an individual specification, because interpretations are divided on whether it is established by acceptance or by approval when the limit is exceeded.”
- Bad example: “Create an individual specification because it is important.” It is unclear what cannot be judged from one row.

### 6.9. Unresolved matters and conditions for approval

- Decision criterion: For columns filled in by inference, boundaries that cannot be judged from the higher-level document, and content not yet compared with the authoritative source, show the open question and the impact on use (the interim handling, and the rows to correct when it is decided).
- Good example: “The factual data has not been compared with the data model of the sales record. Until it is compared, do not use the factual data column as finalized input to design, and if there is a discrepancy, correct the applicable rows.”
- Bad example: “The details will be considered in the future.” The undecided columns and the impact on use are unclear.

### 6.10. Verification and handover

- Decision criterion: Compare all the areas and starting events of the higher-level document with the valid rows, and confirm that there are 0 rows without a source, 0 omissions, and 0 blanks in required columns. Extract the IDs from the list, and check that there are 0 violations of the format in “File naming and IDs” and 0 duplicates, including retired rows; that occurrence and non-occurrence can be judged from each row; and that the range covered by the individual BES and the cross-references match. Decide whether the list can be used apart from the range affected by unresolved matters, and record the comparison results.
- Good example: “16 valid rows correspond to 14 areas, and there are 0 rows without a source, omissions, blanks, ID format violations, and duplicates. Occurrence and non-occurrence can be judged for all rows, and the detailing correspondence also matches. The factual data column is not used as finalized input because it has not been compared.”
- Bad example: “The table is filled in, so it is complete.” Neither the correspondence with the source nor whether the events occur has been checked.

## 7. Prohibited content

| Prohibited content                                                                                                                                                                    | Reason                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Adding to the list, without a basis, areas or starting events that are not in the higher-level document                                                                               | Because the criterion for completeness breaks down and the wrong range is finalized                |
| Omitting the row that corresponds to a starting event in the higher-level document                                                                                                    | Because the downstream BPS and test design miss the occurrence                                     |
| Writing processing steps, screen operations, or recovery from exceptions in the list                                                                                                  | Because it overlaps with the responsibilities of BPS and the UI specification                      |
| Duplicating the decision rules of BR or status transition tables in the list                                                                                                          | Because changes to the authoritative source can no longer be followed                              |
| Abbreviating conditions for occurrence or factual data with “other”, “as appropriate”, or “and so on”, so that the conditions that must hold or the target items cannot be identified | Because whether the event occurs and whether the needed information is sufficient cannot be judged |
| Writing physical tables and columns, SQL, implementation classes and functions, APIs, or command syntax                                                                               | Because it confuses conceptual occurrences with implementation contracts                           |
| Making results that are known only after the occurrence factual data                                                                                                                  | Because the point of observation and the fact contradict each other                                |
| Reusing a retired event ID for another occurrence                                                                                                                                     | Because the BPS and tests that refer to it end up pointing to a different occurrence               |
