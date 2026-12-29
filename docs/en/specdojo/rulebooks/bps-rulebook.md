---
specdojo:
  id: specdojo:bps-rulebook
  type: rulebook
  deliverable_type: flow
  status: draft
  target_format: markdown
  recipe: specdojo:bps-recipe
  sample:
    - specdojo:bps-sample
    - specdojo:kinuya-accounting-bps-monthly-journal-file-sample
    - specdojo:kinuya-accounting-bps-import-reconciliation-sample
    - specdojo:kinuya-accounting-bps-advisor-report-sample
  template: specdojo:bps-template
  translated_from:
    locale: ja
    source_hash: 87583d8df969c6da8480e28882fbda435b100917d2c4f2c516ea09981607c071
    date: "2026-12-28"
---

# Business Process Specification Rulebook

These rules are for defining, from the business point of view, the triggers, premises, inputs and outputs, processing, exceptions, and verification conditions of a flow that has a common starting point and business outcome, within the process areas defined in the conceptual data flow.

## 1. General policy

- One document covers a flow that belongs to one process area of the CDFD and has a common starting point and business outcome. Even in the same area, divide flows with different starting points or outcomes into separate BPS.
- It is not necessary to cover every process of an area with a BPS. For each pair of starting point and outcome, create a BPS for a flow in which any of whether it can start, the handovers between owners, or the handling of exceptions cannot be determined from the description in the CDFD alone; do not create one for a flow for which the CDFD is sufficient.
- Cover only business that is repeated. Business done once a year is included, but do not create a BPS for work done only once, such as a migration; leave it to the [[specdojo:mip-index-rulebook|Migration Plan]] (`mip-index`) and the [[specdojo:dmd-rulebook|Data Migration Design]] (`dmd-<term>`).
- Work the individual processes of the CDFD out into processing steps. To change the boundaries of an area, process IDs, main inputs and outputs, or data store names, update the CDFD first.
- Use a level of detail at which the people in charge of the business can confirm the start conditions, decisions, responsibilities, and completion conditions, and at which designers and test staff can use the document as input to functional design and acceptance scenarios.
- The corresponding specifications are the authoritative sources for business rules, business events, status definitions, and data definitions. In the BPS, write only the conditions referred to in the flow and their purpose of use.
- The CDFD by use case is the authoritative source for the order and handover conditions that span multiple process areas or process groups; in the BPS, write only the entry point and exit of the flow that the document itself is responsible for.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters to the register.

## 2. Position in the documentation

A BPS is a document for deciding whether one flow can start, who is responsible for the processing, its business outcomes, and how exceptions are handled. The related specifications and how they are used in a BPS are as follows. In the rest of this document, they are referred to by their abbreviations.

| Abbreviation | Specification                                                               | How it is used in a BPS                                                                                                         |
| ------------ | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| CDFD         | [[specdojo:cdfd-rulebook\|Conceptual Data Flow Diagram (by Process Group)]] | Authoritative source against which process areas, individual process IDs, inputs and outputs, and data store names are compared |
| BES          | [[specdojo:bes-rulebook\|Business Event Specification]]                     | Refer to the IDs and contracts of the triggers and of the business events issued                                                |
| BR           | [[specdojo:br-rulebook\|Business Rule]]                                     | Refer to the IDs of decisions and calculations, and the results used                                                            |
| STSD         | [[specdojo:stsd-rulebook\|Status Definition]]                               | Refer to the status names and transitions of outputs                                                                            |
| BDD          | [[specdojo:bdd-rulebook\|Business Data Dictionary]]                         | Refer to the meaning of the data items of inputs and outputs                                                                    |
| CDSD         | [[specdojo:cdsd-rulebook\|Conceptual Data Store Definition]]                | Refer to the meaning of the information kept in the data stores                                                                 |

### 2.1. When a reference does not exist yet

- A BPS may be created even when the BES, STSD, BDD, or CDSD has not been created. Where they are referenced, write the planned ID in inline code, and do not fill in and finalize the contracts of events, status names, or meanings of items in the BPS.
- Place the open question and its impact in the unresolved matters only when whether the flow can start, its completion, or an exception cannot be judged because the definition is missing.
- When the references become available, align the BPS last. For the BES, compare it beforehand in the order given in “When a reference does not exist yet” in the [[specdojo:bes-rulebook|Business Event Specification Rulebook]]. For discrepancies, treat the reference as authoritative and correct the BPS; if it turns out that the business flow is the correct side, correct the reference and then make the BPS match it. Replace IDs that have been compared with links, and remove the corresponding unresolved matters.

## 3. File naming and IDs

- Make the filename `bps-<term>.md`, and make the ID of a product deliverable `bps-<term>`, without a project ID or authority. `<term>` is a slug of lowercase letters, digits, and hyphens that represents the flow or the business outcome (e.g. `bps-replenishment-request.md`).
- Do not include numbers, temporary organization names, or implementation names in `<term>`. As long as the same business responsibility is maintained, keep the ID even if the processing order or the organization in charge changes.
- When the starting point or outcome is changed or approved independently, divide it into a separate `bps-<term>`.
- Use the form `T-01` for trigger IDs, `S-01` for processing step IDs, and `E-01` for key exception IDs, and make each unique in the document. Map the individual process IDs of the CDFD in the “CDFD process” column of the processing table.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required. Follow “File naming and IDs” for `id`.

| Field      | Value                                                                      | Required | Description                                                                               |
| ---------- | -------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------- |
| `type`     | `flow`                                                                     | Yes      | Represents a business process specification                                               |
| `rulebook` | `specdojo:bps-rulebook`                                                    | Yes      | Declares the ID of this rulebook                                                          |
| `based_on` | IDs of preceding deliverables confirmed as the direct basis of the content | Optional | Limited to those within the transitive closure of `depends_on` in the deliverable catalog |

## 5. Content requirements

The template declared in the frontmatter is the authoritative source for the order of headings, the columns of tables, and the entry fields. Meet the following semantic requirements.

| Requirement group                       | Required    | Purpose and what must be stated                                                                                                                                                           |
| --------------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Starting point, purpose, and boundaries | Yes         | Define the target flow, the observable starting point, the business outcome to be finalized, the intended audience, the main owner, the start and end, and what is out of scope           |
| Whether the flow can start              | Yes         | Define the source, information received, and start conditions of the triggers, the conditions to check before starting, and the handling when they do not hold                            |
| Inputs and authoritative sources        | Yes         | Define the input information, where it is obtained, its purpose of use, its requirement level, and the business authoritative source                                                      |
| Processing and responsibilities         | Yes         | Define the processing steps, owners, activities or decisions, inputs and outputs, completion conditions, and the correspondence with the CDFD processes                                   |
| Business outcomes and handover          | Yes         | Define the outcomes of normal and conditional completion, the recipients, the conditions for finalization, the authoritative sources, and the subsequent processing                       |
| Key exceptions                          | Yes         | For exceptions that change the business outcome or subsequent processing, define the detection condition, stopping range, owner, handling, and condition to resume or alternative outcome |
| Verifiability                           | Yes         | For the normal, conditional, and exception cases, define input conditions, expected business outcomes, and verifiable records from which a third party can judge the result               |
| Tracing of open questions               | Conditional | Only when there are unresolved matters, state the open questions, the affected sections and steps, and the interim handling                                                               |

## 6. Writing guidance

### 6.1. Opening sentence and overview

- Show the starting point, target, and business outcome in one opening sentence, such as “In response to the sellable quantity falling below the replenishment criteria (reorder point), decide the products to replenish and the request quantities, and finalize the replenishment request”.
- In “Overview”, show the business purpose, intended audience, scope, out of scope, main owner, start point, and end point in a bullet list or table. In the out of scope, state the processes before and after, cross-cutting flows, and implementation methods.
- Show the name of the CDFD process area and the target flow, and explain the boundary with other flows in the same area. Do not change the division into areas itself in the BPS.
- If there is a flow in the same area for which no BPS is created, write its CDFD process ID and the reason for not creating one in the out of scope of the BPS that exchanges handovers with it. When using the outcome of that flow, also place in the premises that the outcome has been finalized. Good example: “No BPS is created for `P-03-01`, because it is completed by one owner and the description in the CDFD is sufficient”.

### 6.2. Triggers and premises

- Describe a trigger not as “it became necessary” but as an occurrence whose point of occurrence can be observed. When there is a BES, write both the business event ID and the name; the BES is the authoritative source for the event contract.
- When multiple triggers start the same flow, confirm that they all converge on the same business outcome. If the outcomes differ, divide the BPS.
- Make the premises sentences that can be judged yes / no, and show, for when they do not hold, which applies: the flow is not started, it is sent back, or “Exceptions and alternative paths” applies.
- In the information received, write only the information used to decide on starting. Good example: “Product ID, sellable quantity, replenishment criteria”. Bad example: “The full set of inventory data”.

### 6.3. Inputs

- Write inputs by their business logical names, and show where they are obtained, their purpose of use, requirement level, and authoritative source. Do not expand them into physical table names, column names inside files, or detailed API items.
- The BES is the authoritative source for the information attached to events, the BDD or CDSD for the meaning of data items, and the BR for the conditions used in decisions; in the BPS, show the range used in this flow.
- Map whether processing cannot start when an input is missing, or whether a default value or alternative information can be used, to the premises or key exceptions.

### 6.4. Processing

- Line up the processing steps from `S-01` in the normal order. For a branch, state the branch condition and where it merges or ends, and for a conditional step, show the requirement level.
- In one step, place an activity or decision whose completion can be judged by one person or one responsible party. Divide approvals and handovers between multiple parties into separate steps.
- When the BR is the authoritative source for a decision or calculation formula, write only the BR ID and the result used, and do not duplicate the text of the rule. Do not copy the case distinctions of the BR into the completion condition of a step that applies it either; write it in a form such as “All results returned by the applied rule are available”.
- When there is an individual process ID in the CDFD, map each step to it. When one CDFD process is divided into multiple steps, write the corresponding ID in each row as well.
- Make outputs and completion conditions such that it can be judged that the next step was able to receive them. Good example: “The request quantity was finalized, and the BR ID that is its basis was recorded”. Bad example: “Consider the quantity”.

### 6.5. Outputs

- Write outputs as records, status changes, notifications, decision results, or handovers to the next business activity, and show the recipient, condition for finalization, and authoritative source.
- When there is a status change, refer to the status names and transitions in the STSD, and do not redefine the meaning of statuses or the allowed transitions in the BPS.
- When issuing a business event, show the ID of the BES, and write only the condition for issuing it and the responsibility of this process. The BES is the authoritative source for the item definitions and subscribers of the event.

### 6.6. Exceptions and alternative paths

- Limit key exceptions to those that change the business outcome or subsequent processing. Do not exhaustively list internal errors, log messages, or technical exception classes.
- For the stopping range, distinguish whether only that step stops, the whole flow stops, or the subsequent business stops, and pair it with a condition to resume or an alternative outcome.
- For handling that defers a correction to the next cycle, also show the handling at a boundary where the next cycle cannot be used, such as the end of the fiscal year. If it has not been decided, place it in the unresolved matters.
- When deciding operational values such as the number of retries in the BPS, show the business basis. Leave technical retry methods and monitoring settings to the operations design or external interface specifications.
- Even when there are no key exceptions, keep the section, and state the range checked (the normal case, conditional processing, missing inputs, and failure to finalize the output) and the conclusion that there are no exceptions that change the business outcome.

### 6.7. Verification and acceptance viewpoints

- For the normal case, conditional processing, and key exceptions, map the input conditions, expected business outcomes, and verifiable records to each other.
- Describe conditions that can be judged, not “It is processed correctly” but, for example, “One replenishment request for the target product is finalized, and the basis of the request quantity and the ID of the rule used for the decision can be confirmed”.
- Even when the details are left to business acceptance criteria or test specifications, do not leave the completion conditions of the BPS itself empty; keep the business outcomes that subsequent documents have to check.

### 6.8. Unresolved matters

- Place this section only when there are unresolved matters, and show the open questions that correspond to the undecided labels in the body, and the affected sections and steps.
- As the interim handling, show whether the flow can start until the decision, the business outcomes that cannot be finalized, and the conditions to correct after the decision. Track who decides and the deadline in the register ticket, and do not write them in the body.

### 6.9. Judging completion

- Compare the areas, process IDs, names, main inputs and outputs, and data store names with the CDFD, and check the required and conditional requirements in “Content requirements”.
- Trace all steps in order from the trigger through the branches, exceptions, and points at which to resume, and confirm that there are no breaks from the start to the business outcome or alternative outcome.
- Apply the input conditions of the normal, conditional, and key exception cases; it passes if the outcomes and records match the expected results in “Verification and acceptance viewpoints”.
- Check the format with the checks in the `Validation` section of the [[specdojo:document-metadata-standard|Document Metadata Standard]] for Markdown notation (format of headings and tables) and frontmatter (comparison with the rulebook declaration). Do not include the format checks in the acceptance check of the business.

## 7. Prohibited content

| Prohibited content                                                                                                                                                                                                  | Reason                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mixing multiple process areas in one BPS, or putting independent starting points or business outcomes together in one document merely “because they are related”                                                    | Because one document covers a flow that belongs to one process area and has a common starting point and business outcome                                                                                                      |
| Adding, removing, or renaming process areas, process IDs, or data store names of the CDFD only in the BPS                                                                                                           | Because the CDFD is the authoritative source against which areas, process IDs, inputs and outputs, and data store names are compared                                                                                          |
| Duplicating the decision formulas of the BR, the event contracts of the BES, the data definitions of the BDD and CDSD, or the status definitions and transition tables of the STSD                                  | Because the corresponding specifications are the authoritative sources for business rules, business events, status definitions, and data definitions                                                                          |
| Writing the processing steps as the order of clicks on a screen, a sequence of CLI commands, the order of API calls, or the order of calls to classes and functions                                                 | Because the processing steps show the processing from the business viewpoint, and should not change when the screens or implementation change                                                                                 |
| Writing physical tables, physical columns, SQL, detailed API items, implementation classes, or log messages                                                                                                         | Because the design documents and the implementation are the authoritative sources for the details of the physical design and implementation, and the people in charge of the business do not need them for their confirmation |
| Leaving the owner, completion condition, branch destination, or condition to resume blank, or settling for expressions that cannot be judged, such as “process appropriately” and “complete if there is no problem” | To use a level of detail at which the people in charge of the business can confirm the start conditions, decisions, responsibilities, and completion conditions                                                               |
| Treating normal non-start conditions as key exceptions, or exhaustively listing internal errors that do not change the business outcome                                                                             | Because key exceptions are limited to those that change the business outcome or subsequent processing                                                                                                                         |
