---
specdojo:
  id: specdojo:imp-business-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  recipe: not-needed
  sample: specdojo:imp-business-sample
  template: specdojo:imp-business-template
  translated_from:
    locale: ja
    source_hash: 665f8df3b19b698be94a25d78f77ab641ea2230a63b48b6312f78d342636b1e2
    date: "2027-01-02"
---

# Impact Analysis (Business) Rulebook

These rules define the criteria for organizing the impact of a change request on the business and for deciding the need for change, the degree of impact, the response, and the unresolved matters.

## 1. General policy

- Write the detailed impact per business operation. For the impact that spreads to processes, data, and test specifications, show only an overview and the decision, and delegate the details to each specification.
- **Common operation**: Follow the member definitions of the adopting project for roles, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository.

## 2. Position in the documentation

This document is for deciding the impact on business processes, rules, and operations procedures and the response to it, when an introduction or change of the whole project, or an individual change request (including needs and issues already filed), is received. Do not cover the detailing of the implementation design.

## 3. File naming and IDs

Separate the document IDs and filenames by the situation in which the impact is analyzed. The locations are shown as paths relative to `docs/ja/projects/<project-id>/`.

| Situation                                   | Location                                | Recommended filename       | Document ID                          | Document ID of a supplementary document     |
| ------------------------------------------- | --------------------------------------- | -------------------------- | ------------------------------------ | ------------------------------------------- |
| Introduction or change of the whole project | Directly under `050-impact-analysis/`   | `imp-business.md`          | `<project-id>:imp-business`          | `<project-id>:imp-business-<term>`          |
| Individual change request                   | `050-impact-analysis/pjr-xxxx-<topic>/` | `imp-business-pjr-xxxx.md` | `<project-id>:imp-business-pjr-xxxx` | `<project-id>:imp-business-pjr-xxxx-<term>` |

- Make `pjr-xxxx-<topic>` the filename of the ticket of the input change request, without its extension.
- Do not start the `<term>` of a supplementary document for the whole project with `pjr-`, so that it can be told apart from the documents of individual change requests.
- Follow the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]] for the common rules, and `Change requests and impact analysis` in the [[specdojo:pjr-rulebook|Project Register Rulebook]] for the guideline on splitting documents and the relationship with the ticket of the change request.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                                                                         | Required | Description                             |
| ---------- | ------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------- |
| `type`     | `project`                                                                                                     | Yes      | Type of the impact analysis deliverable |
| `rulebook` | `specdojo:imp-business-rulebook`                                                                              | Yes      | Declares the ID of this rulebook        |
| `based_on` | ID of the ticket of the input change request. If there is no ticket, the ID of the document used as the basis | Yes      | Lists the direct basis of this document |

- Write the ticket of the change request with its formal ID including the topic (`<project-id>:pjr-xxxx-<topic>`; `<project-id>:` may be omitted within the same project). Do not use `pjr-xxxx` without the topic, because the document index cannot resolve it. In the body, write `PJR-XXXX`.
- When there is no input ticket in the situation of the whole project, write the ID of the project definition document that is the basis of the range of the change (e.g. `<project-id>:prj-scope`), and show that ID in the body as well, in place of the ID of the change request. When you use a catalog, first add that document to `depends_on` of `imp-business`, and keep `based_on` within the transitive closure.

## 5. Content requirements

Place the following 6 sections in the body in this order; all of them are required.

| Section | Heading                          | Purpose                                                                                                                |
| ------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 1       | Purpose and scope of application | Shows what is decided, the target business areas, and the target period                                                |
| 2       | Overview of the change request   | Shows the background and aim of the change, the main points of the request, and the success conditions                 |
| 3       | Impact analysis summary          | The scale and aggregation rule for the degree of impact, and the count and priority response for each degree of impact |
| 4       | Detailed impact list             | Records the need for change, the degree of impact, and the basis for each affected business operation                  |
| 5       | Response                         | The due date, owner, premises, and done criteria of each response item                                                 |
| 6       | Unresolved matters               | Shows pending decisions and insufficient investigation, with their decision deadlines and owners                       |

In the sections that contain a table, the following columns are required. Use the column names exactly as shown, and do not use other names (e.g. “Priority”).

| Section                 | Required columns                                                                                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Impact analysis summary | Degree of impact, Count, Main affected business operations, Priority response (`Needed` / `Not needed`)                                                       |
| Detailed impact list    | Affected business operation, Need for change (`Needed` / `Not needed`), Degree of impact (`High` / `Medium` / `Low`), Response, Basis for the decision, Notes |
| Response                | Degree of impact, Response item, Due date, Owner, Premises, Done criteria                                                                                     |
| Unresolved matters      | Open question, Missing information, Impact on decisions and responses, Interim handling, Decision deadline, Owner, Register item copied to                    |

## 6. Writing guidance

This section shows the decision criteria for each section, with good and bad examples. See the sample declared in `sample` in the frontmatter for the completed example.

### 6.1. Purpose and scope of application

- Write the ID of the target change request, the target business areas, and the target period, and show in 2 to 4 lines in which usage situation and for which decision the document is used.

| Viewpoint                  | Good example                                                                                                | Bad example                  |
| -------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------- |
| Target business operations | “The 4 operations of over-the-counter sales, inventory replenishment, daily closing, and credit management” | “Shop operations in general” |
| Target period              | “2026-05-01 to 2026-07-31”                                                                                  | “Until the next release”     |

### 6.2. Overview of the change request

- Limit the background, aim, and main points of the request to the range needed for the decision, and show the success conditions with an indicator and a threshold, or with the state to be achieved.

| Viewpoint         | Good example                                                                                     | Bad example            |
| ----------------- | ------------------------------------------------------------------------------------------------ | ---------------------- |
| Success condition | “The average processing time per checkout on weekdays from 16:00 to 18:00 is 90 seconds or less” | “Make checkout faster” |

### 6.3. Impact analysis summary

- Before the table, define the conditions that separate high, medium, and low for each evaluation viewpoint you adopt, such as business continuity, impact on users, and rework. Example of a scale: high = a business stop with no alternative; medium = an alternative exists, but a change of the procedure is needed; low = the current procedure can be continued.
- Define the aggregation rule for when the assessments differ among multiple viewpoints (e.g. adopt the highest degree of impact), and total the counts with the same rule.
- Decide the priority by the degree of impact. Write the range of the degrees of impact for which the priority response is `Needed`, and the reason when you give different ranks to items with the same degree of impact.

| Viewpoint   | Good example                                                                        | Bad example                                     |
| ----------- | ----------------------------------------------------------------------------------- | ----------------------------------------------- |
| Scale       | “Business continuity: high = checkout at peak hours stops without an alternative”   | Use high, medium, and low without defining them |
| Aggregation | “The maximum among the viewpoints is the degree of impact. High 2, medium 1, low 1” | Add up the counts of each viewpoint             |

### 6.4. Detailed impact list

- In the basis for the decision, write the reason for the need for change, and the result of applying the scale and the aggregation rule to the facts for each evaluation viewpoint.
- Make the response one of `Implement` / `Alternative` / `Defer`, and write constraints, premises, and related documents in the notes.

| Viewpoint              | Good example                                                                                                                              | Bad example                 |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| Basis for the decision | “Without an item for the sales total after discounts, a discrepancy with the cash balance appears, and the closing is recalculated. High” | “Affected. Response needed” |

### 6.5. Response

- Write the due date, owner, premises, and done criteria of each response item, in descending order of the degree of impact. Write the owner with the Role code in the member definitions of the adopting project.
- Write the done criteria as a state (a deliverable or a check result) from which completion can be judged in the progress check after the item becomes a task.
- For a deferral or an alternative, always write the re-evaluation condition and the due date of the re-evaluation.

| Viewpoint     | Good example                                                                                                  | Bad example                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Owner         | `BA`                                                                                                          | A personal name, “Person in charge of the business” |
| Done criteria | “The new procedure document has been published, and everyone in charge of the cash register has been trained” | “Apply the new procedure”                           |
| Deferral      | “Re-evaluate when credit checkouts exceed 20 a month (due 2026-07-31)”                                        | “Deferred for the time being”                       |

### 6.6. Unresolved matters

- For each open question, write the missing information, the impact on decisions and responses, the interim handling, the decision deadline, and the owner (Role code). Write “None” if nothing applies.
- When you write `_UNDECIDED_` or `_ASSUMPTION_` outside the table, also add who decides and when, following “Context markers” in the [[specdojo:document-metadata-standard|Document Metadata Standard]].
- Copy matters that meet the following conditions to the project register, and write the ID of the register item they were copied to (`PJR-XXXX`). Track the progress of the decision in the ticket.

| Condition                                                                                      | `item_type` of the register item copied to |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------ |
| The matter cannot be decided by the decision deadline, and needs confirmation or investigation | `question`                                 |
| A delay in the response may affect a success condition or the implementation timing            | `risk`                                     |
| It is already hindering business operation or the response plan                                | `issue`                                    |
| A deferral or an alternative was decided                                                       | `decision`                                 |

| Viewpoint                         | Good example                                                                                                                              | Bad example                                        |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Impact on decisions and responses | “Until this is decided, the procedure for checking discounts in over-the-counter sales cannot be determined, and the training is delayed” | Write only the way of handling, without the impact |

## 7. Prohibited content

| Prohibited content                                                                | Reason                                                                                                |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Writing implementation details (full SQL, class names, API request structures)    | Because the detailing of the implementation design is not covered                                     |
| Writing only “Affected” or “Response needed” without the basis                    | Because the detailed impact list records the basis for the need for change and the degree of impact   |
| Using high, medium, and low without defining the scale of the degree of impact    | Because the impact analysis summary shows the scale and the aggregation rule for the degree of impact |
| Writing the same item under a column name different from the content requirements | -                                                                                                     |
| Writing a personal name or contact details as the owner                           | -                                                                                                     |
