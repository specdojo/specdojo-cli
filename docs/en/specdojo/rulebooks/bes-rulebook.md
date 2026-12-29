---
specdojo:
  id: specdojo:bes-rulebook
  type: rulebook
  deliverable_type: requirement
  status: draft
  target_format: markdown
  recipe: specdojo:bes-recipe
  sample:
    - specdojo:bes-sample
    - specdojo:kinuya-accounting-bes-journal-file-issued-sample
    - specdojo:kinuya-accounting-bes-import-reconciled-sample
    - specdojo:kinuya-accounting-bes-advisor-report-sent-sample
  template: specdojo:bes-template
  translated_from:
    locale: ja
    source_hash: e6cb4e2fdd6691880422c466fe2d0be1920e47681cc36dd9b7432a9f7d2f226e
    date: "2026-12-28"
---

# Business Event Specification Rulebook

These rules are for defining, as facts that occurred, the events that are open to different interpretations when described only by one row of the business event list. They make the boundary of occurrence, point in time, parties, conditions, and factual data clear, and provide input to business approval, event processing, and test design.

## 1. General policy

- One BES covers one business event. Detail an event when any of its boundary (such as finalization or reception), point in time, starting point, conditions, or data cannot be judged from the list alone.
- At the beginning, briefly place the business confusion that this definition resolves, the scope, and the criteria for judging that the definition can be used. The higher-level document is the authoritative source for the purpose of the business as a whole; do not restate it in full.
- When combining requests from people, systems, and the outside into the same event, show the boundary at which the same fact is established and the unit of events that arise from one request. Distinguish what is out of scope from what has not been judged for applicability.
- Separate confirmed facts from unresolved matters, and show the impact that undecided boundaries, conditions, and correlation information have on the use of the definition.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters to the register. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance check of the business.

## 2. Position in the documentation and term definitions

- The business event list (BES Index) provides completeness and the entry point to individual specifications, and is the authoritative source for the common scope and terms. BES details one fact whose interpretation is divided in the list, and its observation boundary.
- Leave the steps, assignment of owners, notifications, and recovery after an event is received to the business process specification (BPS), and the rules for selection, calculation, and eligibility decisions to the business rules (BR). The status definition is the authoritative source for the meaning and transitions of statuses, and the data model, schemas, and references are the authoritative sources for the structure, values, and syntax of items.
- Correlation information is business identifying information that associates multiple events arising from the same request or transaction. Distinguish it from the identifiers of individual events and of a single execution.

### 2.1. When a reference does not exist yet

- A BES may be created even when the list, status definition, or data model has not been created. Where they are referenced, write the planned ID in inline code, and do not fill in and finalize list rows, status names, or item structures in the BES. Write the conditions for occurrence with observable business facts instead of status names. Do not write IDs that have not been created in `based_on`.
- When the references become available, compare them in the order of list, status definition, and data model. This is because the conditions cannot be decided until the boundary of the event is decided, and the items cannot be decided until the conditions are decided. Align the BPS that refers to the BES after that.
- For discrepancies, make the BES match the authoritative sources shown above. When the boundary of occurrence or the point in time differs, confirm it with the people in charge of the business, and then correct whichever of the BES and the list needs it. Replace IDs that have been compared with links, and remove the corresponding unresolved matters.

## 3. File naming and IDs

- Make the filename `bes-<event>.md`, and make `<event>` a slug of lowercase letters that distinguishes the event.
- The document ID is basically `bes-<event>`; under a project, add the authority of that project. The [[specdojo:docs-structure-guide|Documentation Structure Guide]] is the authoritative source for the common rules on naming and location.
- When the event list exists, link from the corresponding row to the individual BES, and make the corresponding event in the list identifiable from the BES as well. If there is no list, leave in the unresolved matters that the correspondence has not been compared.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                   | Required | Description                               |
| ---------- | ----------------------- | -------- | ----------------------------------------- |
| `type`     | `requirement`           | Yes      | Represents a business event specification |
| `rulebook` | `specdojo:bes-rulebook` | Yes      | Declares the ID of this rulebook          |

## 5. Content requirements

The template is the authoritative source for the order of headings, tables, and the skeleton of entry fields. The following are the semantic requirements of each section; also place optional subsections within the range of the section they belong to.

| What is described                                            | Required / optional                                                        | Assessment criterion                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------ | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Introduction                                                 | Required                                                                   | The confusion resolved, the scope, the criteria for judging that it can be used, and the correspondence with the higher-level list are clear                                                                                                                                                          |
| Boundary of the fact in “What happened”                      | Required                                                                   | It shows the target and the finalized fact in the past tense. The unit of one occurrence, similar events that are not included, and the boundary of the target business can be distinguished                                                                                                          |
| Point of observation in “When it happened”                   | Required                                                                   | It can be judged whether it is the point of the request, reception, finalization, or post-processing. When there are repetitions or bulk requests, the point of occurrence of each event can be explained                                                                                             |
| Parties in “Who / what”                                      | Required                                                                   | The party that requests is distinguished from the party that establishes the fact. The responsibility of each system name is defined                                                                                                                                                                  |
| Occurrence and non-occurrence in “Conditions for occurrence” | Required                                                                   | It shows the common conditions and the differences by starting point. Cases in which the event does not occur, such as no candidates or unmet conditions, can be judged. Decision logic is left to BR, and statuses to the status definition                                                          |
| Content of “Factual data”                                    | Required                                                                   | It shows the business meaning of each item and the condition under which it is needed. For cases such as bulk and parallel processing, it shows the unit of the correlation information and what to compare it against. Do not treat results of future processing as facts at the point of occurrence |
| Confirmation examples for judging occurrence and correlation | Required when the interpretation of the boundary or correlation is divided | The presence or absence of an occurrence, the number of occurrences, and attribution to the same request can be judged from the same conditions. Test implementations and exhaustive sets of cases are not brought in                                                                                 |
| Unresolved matters                                           | Required when there are unresolved matters                                 | It places the open question and the impact on use in the related section, and shows the interim handling and the boundaries, conditions, and data to revisit when it is decided                                                                                                                       |

## 6. Writing guidance

Refer to the higher-level list for the common business scope and terms, and work out only the individual differences in each BES.

### 6.1. Introduction

- Decision criterion: Make it possible for the reader to explain which confusion the definition prevents and how far it allows judgment.
- Good example: “To avoid confusing input in progress with sales, define the finalization of an over-the-counter cash checkout. Confirm that what to record can be judged from representative examples of occurrence and non-occurrence.”
- Bad example: “Explain the important events of the system.” Neither the target nor the assessment criterion for use is clear.

### 6.2. What happened

- Decision criterion: Show the target, the unit of one occurrence, and the boundary with adjacent events. Do not treat a business activity whose applicability has not been judged as a confirmed target or as permanently out of scope.
- Good example: “The cash checkout of one transaction was finalized. Adding line items and finalizing the daily closing are not included.”
- Bad example: “Perform the checkout processing.” It cannot be judged whether an event occurred or whether this is a processing step.

### 6.3. When it happened

- Decision criterion: Choose the observable point at which the event occurs, and distinguish it from the time of the request and the completion of post-processing. Do not make multiple facts into one merely on the basis that they are executed at the same time.
- Good example: “The point at which the shopkeeper on duty checked the amount and the receipt of cash and finalized the checkout. It does not wait for the printing of the shop copy to complete.”
- Bad example: “At checkout.” It is unclear whether this is input, finalization, or printing.

### 6.4. Who / what

- Decision criterion: When there are multiple starting points, line up the starting point category, requester, party that establishes the fact, and differences in a table.
- Good example: “The shopkeeper on duty requests the finalization, and the sales management system records the finalization.”
- Bad example: “The person in charge or the system.” It is unclear which of them does what.

### 6.5. Conditions for occurrence

- Decision criterion: Show the conditions under which the event occurs and does not occur in pairs. Leave a scope of application that is not in the basis unresolved, and show the impact on use and the interim handling.
- Good example: “It occurs when the amount received is equal to or greater than the amount due and an unfinalized transaction is finalized. It does not occur on confirmation of the amount alone.”
- Bad example: “It occurs if checkout is possible.” There is no basis for the judgment, and the boundary at which it does not occur is also unclear.

### 6.6. Factual data

- Decision criterion: Show the item, its meaning, and the condition under which it is needed in a table. For correlation, separate the request unit, transaction unit, and event unit, and add the correspondence with the authoritative source and confirmation examples. Do not finalize physical item names by guessing.
- Good example: “The transaction number identifies what is finalized. The line items belong to the same transaction number. If bulk requests need separate identification, check the correspondence in the data model.”
- Bad example: “ID, line items, and so on.” It is unclear what the ID identifies and what is regarded as the same unit.

## 7. Prohibited content

| Prohibited content                                                                                                                       | Reason                                                                       |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Adding a scope of application that is not in the list as if it had been agreed on                                                        | Because it finalizes the boundary of what the event covers by mistake        |
| Expanding the detailed steps of starting work, notification, post-processing, and recovery from exceptions in the BES                    | Because it overlaps with the responsibility of the process specification     |
| Duplicating the ranking and calculation formulas of BR, or status transition tables                                                      | Because changes to the authoritative source can no longer be followed        |
| Writing physical tables and columns, SQL, implementation classes and functions, detailed APIs, or CLI syntax as the authoritative source | Because it confuses conceptual facts with implementation contracts           |
| Making final counts and results that are known only after the occurrence finalized data as of the point of occurrence                    | Because the point of observation and the fact contradict each other          |
| Asserting without a basis that an execution ID or a time can substitute for correlation information                                      | Because it leads to wrong attribution of multiple events to the same request |
