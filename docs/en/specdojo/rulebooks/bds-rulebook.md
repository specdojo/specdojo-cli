---
specdojo:
  id: specdojo:bds-rulebook
  type: rulebook
  deliverable_type: ui
  status: draft
  target_format: markdown
  recipe: not-needed
  sample: specdojo:bds-sample
  template: specdojo:bds-template
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: e4049d202b4f819608d1f33f160735979e61185866481e21440d251957f572de
    date: "2026-12-29"
---

# Business Document Specification (BDS) Rulebook

These rules define the criteria for specifying, in business terms, the purpose of use, readers, output timing, display items, source records, and calculation rules of the outputs used in the business (such as reports, lists, summary tables, and file outputs).

## 1. General policy

- Make one file cover one business document. Combine outputs produced for the same readers, purpose, and timing into one business document, and separate them if the readers or timing differ.
- Decide first the judgments that the readers make from the business document, and limit the display items to those needed for these judgments.
- Make each display item traceable to its source records and calculation rules. A draft may state that the source or how to verify a value is not finalized, but resolve this before the acceptance check of the business.
- If there is a rulebook that defines the body structure of the output itself, or a schema for the records or files, it is the authoritative source; the business document specification holds the meaning and source of the items and the judgments they are used for.
- The higher-level index is the authoritative source for common matters; show the differences and references in the individual specification.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance check of the business.

## 2. Position in the documentation

The business document specification belongs to `user-interface-model` in the business specifications, and defines the readers of the output and the boundary on the output side based on the business processes and business events. The [[specdojo:deliverables-reference|Deliverables Reference]] is the authoritative source for its position as a deliverable.

- It has the same type `ui` as the UI specification (`uis`), but the UI specification covers the dialogue in which users operate to carry out the business, whereas the business document specification covers outputs received without operation and the sources of their values.
- Even for a list that is only displayed on a screen, write it in the business document specification if it is an output that is produced regularly and read back later, and in the UI specification if it is a screen that involves operations and transitions by users; refer from one to the other.

```mermaid
graph TD
    BPS["Business processes and business events"] --> BDS["Business document specification (bds)<br/>Readers, purpose of use, output timing, display items, source records"]
    BDS -.->|"Authoritative source for the body structure"| DOC["Rulebook of the output itself<br/>e.g. progress report"]
    BDS -.->|"Authoritative source for the structure"| REC["Specification of the source records<br/>Schemas, design documents"]
    BDS -.->|"Authoritative source for the trigger"| TRG["Specification of the output trigger<br/>Scheduled execution, manual operation"]
```

## 3. File naming and IDs

Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the common principles of naming.

- Make the filename `bds-<kebab-case of the business document name>.md`. Example: `bds-progress-report.md`.
- Make the ID of a product document `bds-<kebab-case>`, and that of a project document `<project-id>:bds-<kebab-case>`.
- Write the business document name in the H1 at the beginning of the body, and make it a name identifiable by “target + viewpoint + level of detail”. Examples: “Weekly progress report”, “Daily sales summary”.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                                                  | Required | Description                                                                                                                                                              |
| ---------- | -------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `type`     | `ui`                                                                                   | Yes      | Corresponds to the `deliverable_type` of this rulebook                                                                                                                   |
| `rulebook` | `specdojo:bds-rulebook`                                                                | Yes      | Declares the ID of this rulebook                                                                                                                                         |
| `part_of`  | The index it belongs to                                                                | Optional | Use when there is an index it belongs to                                                                                                                                 |
| `based_on` | IDs of the business processes, business events, and design documents used as the basis | Optional | Shows the preceding deliverables confirmed as the basis. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

Record indexes that have not been created and bases that cannot be connected in “Notes / future issues”.

## 5. Content requirements

Structure the document in the following order.

| Section                           | Required / optional | Purpose and content requirements                                                                                                                                                                                               |
| --------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Overview                          | Required            | Shows in one to three sentences what the business document shows and what the readers can judge                                                                                                                                |
| Readers and purpose of use        | Required            | Shows the purpose of use and judgments for each reader, and out-of-scope uses and where they are handed over to                                                                                                                |
| Output timing and triggers        | Required            | Shows the output trigger, how the target period is delimited, the handling of missed outputs and re-output, and the time reference                                                                                             |
| Output format and delivery method | Required            | Shows the medium and format, where it is saved or distributed, the unit produced by one output, and the authoritative source for the body structure of the output itself                                                       |
| Scope and source records          | Required            | Shows what is in and out of scope, the use and authoritative source of each source record, and the handling when a record is missing                                                                                           |
| Display items                     | Required            | Shows in a table the meaning of each item, its source records, and how to verify it from the records                                                                                                                           |
| Aggregation and calculation rules | Required            | Shows the assignment to periods, the calculation of counts, totals, and differences, and the handling of duplicates and fractions. For a business document without calculations, write that this does not apply and the reason |
| Exceptions and cautions           | Required            | Shows how the readers and the creator respond in cases such as 0 targets, missing records, re-output, and output failure                                                                                                       |
| Notes / future issues             | Optional            | Shows references that have not been created, behavior that has not been confirmed, and the open questions, impact, and interim handling of unresolved matters. Do not omit it if anything applies                              |

## 6. Writing guidance

This section shows the decision criteria and contrasting examples for each section. The sample declared in the frontmatter is the authoritative source for the completed example.

### 6.1. Overview

- Decision criterion: The target, period, and viewpoint that the business document shows, and what the readers can judge from it, are clear. Do not include explanations of the creation process.
- Good example: “A report that summarizes the completion, progress, issues, and next week's plans of one week of work, from which the PM and PO judge the priorities for the next week.”
- Bad example: “A weekly file created by scheduled processing.” The readers and the judgments are unclear.

### 6.2. Readers and purpose of use

- Decision criterion: The purpose of use and the judgments correspond for each reader.
- When there are out-of-scope uses (such as auditing, accounting, and evaluation), show where they are handed over to.
- The recommended columns are “Reader”, “Purpose of use”, and “What to judge from the business document”.
- Good example: “PO: Judges which deliverables to prioritize in the next week from the difference between what is complete and what is not.”
- Bad example: “All stakeholders understand the situation.” The readers and the judgments cannot be identified.

### 6.3. Output timing and triggers

- Decision criterion: When, on what trigger, and for which period it is created can be read unambiguously. Include the reference for the time and time zone, and the start and end of the period.
- Distinguish the handling of occasions that passed while stopped, re-output of the same period, and whether manual output is allowed. Refer to definition files and design documents as the authoritative source for the setting values of the trigger, and do not reproduce the values in full.
- Good example: “Created every Friday at 17:00 (Japan time) for that ISO week. Weeks that passed while stopped are also created one week at a time, and re-output of the same week does not add a new report.”
- Bad example: “Output once a week.” The day, time, delimitation of the period, and re-output cannot be judged.

### 6.4. Output format and delivery method

- Decision criterion: Where the readers receive what, and how many are produced by one output, are clear.
- Show the format (such as document, CSV, print, and screen), where it is saved or distributed, and the file unit. For machine-readable formats such as CSV, show the character encoding, and whether a header row and a delimiter are needed, as business premises.
- Good example: “Save it as a Markdown document in the report storage location, one per period. Follow the rulebook of the progress report for the section structure of the body.”
- Bad example: “Output it as a file.” The storage location, unit, and authoritative source of the structure are unclear.

### 6.5. Scope and source records

- Decision criterion: Records included in the business document can be distinguished from records that are not, and the authoritative source and use of each record are clear.
- Show the scope by period, target organization or project, status, and exclusion conditions. State explicitly whether items such as cancellations and returns for correction are included.
- Show the source records with “Record”, “Use”, “Authoritative source”, and “Handling when missing”. Distinguish records that the creator cannot refer to, such as records that remain only on a device.
- Good example: “For completed work, count what was completed within the period from the status records of execution. If the records cannot be read, put the report on hold and do not fill it in by guessing.”
- Bad example: “Use the data of the system.” The type of record, authoritative source, and handling when missing are unclear.

### 6.6. Display items

- Decision criterion: The meaning and source of each item are clear, and the value can be verified by reproducing it from the records.
- The recommended columns are as follows. For a business document that does not need categories, “Category” may be omitted.

| Column                         | What to write                                                                             |
| ------------------------------ | ----------------------------------------------------------------------------------------- |
| No                             | Serial number of the item                                                                 |
| Category                       | Such as heading, line item, aggregation, and note                                         |
| Item name                      | Name on the business document. If there is a glossary, match the notation of the glossary |
| Meaning and definition         | What the item represents, and its unit and format                                         |
| Source record                  | Record name in “Scope and source records”. If there are multiple, list them               |
| How to verify from the records | Steps for reproducing the value from the records, or the conditions to compare            |

- Good example: “Completed items: Task IDs completed within the period. The source record is the status record of execution. Confirm by comparison that they match the tasks that transitioned to complete within the period.”
- Bad example: “Completed items: What was completed.” There is no judgment of the period and nothing to compare against.

### 6.7. Aggregation and calculation rules

- Decision criterion: The value is the same no matter who calculates it from the same records.
- Show the time reference used to assign records to periods, the aggregation unit, the formulas for counts, totals, and differences, how duplicates are removed, and the handling of fractions.
- When giving a ratio or progress rate, define the denominator and numerator.
- Good example: “Number completed = number of tasks that transitioned to complete within the period. When the same task is completed again, count it as one.”
- Bad example: “Display the progress rate.” The denominator, numerator, and point of judgment are unclear.

### 6.8. Exceptions and cautions

- Decision criterion: In situations that differ from normal, whether the business document is created, what is displayed, and who does what are clear.
- Cover those that apply among 0 targets, missing or inconsistent records, occasions that passed while stopped, re-output of the same period, output failure, and differences before and after closing.
- Good example: “Create the report even when nothing was completed in the target period, and write that nothing applies in the completed items.”
- Bad example: “Respond appropriately on error.” Whether it is created and who responds are unclear.

### 6.9. Notes / future issues

- Decision criterion: Finalized specifications can be distinguished from matters that are not finalized, and the affected items and boundaries and the interim handling are clear.
- The recommended columns are “Item” and “Matters not yet in place and their impact”.
- Good example: “The end of the period is not finalized. Until it is decided, the handling of weekend records is excluded from what is accepted.”
- Bad example: “Consider in the future.” The open question and the impact are unclear.

## 7. Prohibited content

| Prohibited content                                                                                                                           | Reason                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Specifying appearance such as layout, coordinates, and fonts                                                                                 | It is excessive at the stage of needs and hinders judgments about the display items    |
| Treating display items as finalized specifications without stating that the source records or how to verify them are not finalized           | Because it moves on to acceptance while the correctness of the values cannot be judged |
| Restating the authoritative sources for the body structure of the output, the structure of the records, or the setting values of the trigger | It causes duplicate maintenance, and one of them is left behind                        |
| Ratios and progress rates without a basis, and vague expressions such as “output correctly”                                                  | They cannot be verified                                                                |

## 8. Maintenance rules

Carry out the acceptance check of the business with the following steps.

1. Against the requirements of the required sections, confirm that the items needed for the judgments of the readers, the output timing, and the delivery method are all present.
2. Reproduce each display item from its source records and calculation rules, and compare it using how to verify in “Display items”. The pass criterion is that everything matches and nothing about the sources or how to verify is left unfinalized.
3. Compare the situations that apply among the period boundary, 0 targets, missing records, re-output, and failure, and confirm that whether it is created, what is displayed, and the response match “Exceptions and cautions”. For undecided boundaries, state explicitly in “Notes / future issues” that they are excluded from what is accepted, and the impact.
