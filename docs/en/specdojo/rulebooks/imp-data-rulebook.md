---
specdojo:
  id: specdojo:imp-data-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  recipe: not-needed
  sample: specdojo:imp-data-sample
  template: specdojo:imp-data-template
  translated_from:
    locale: ja
    source_hash: d319773ae32b5f4087614858cf43ebf9fcfe287a81e859fbe7a5f19f9972c3da
    date: "2027-01-02"
---

# Impact Analysis (Data) Rulebook

These rules define the criteria for organizing the impact of a change request on data and for deciding the need for change, the degree of impact, the response, and the unresolved matters. Skipping this decision leads to missing data and inconsistent totals after the migration, or to downtime over the limit because steps are added just before the migration, so record the agreement on the range of impact and the response before starting.

## 1. General policy

- This document is for deciding, before the change starts, which data to change and how far, and how to proceed with migration and correction.
- Write the detailed impact per data target (entity, field, or storage location), and do not cover the detailing of the implementation design.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository.

## 2. Position in the documentation

- Input: the change request in the project register (a ticket with `item_type: change-request`), and `imp-business`, which decided its business impact (if created).
- What is decided: the impact on data structures, consistency, and migration, and the response to it.
- Reflected in: Delegate the details of the impact that spreads to interfaces, tests, and operations to the interface specifications (`ifx-*`) for interfaces, the contract list ([[specdojo:cbt-contracts-rulebook|Contract List (Contract-Based Testing) Rulebook]]) for tests, and the operations design (`opd-*`) for operations, and show the deliverable IDs in the catalog of the adopting project in the notes of “Detailed impact list”.

## 3. File naming and IDs

Separate the document IDs and filenames by the situation in which the impact is analyzed. The locations are shown as paths relative to `docs/ja/projects/<project-id>/`.

| Situation                                   | Location                                | Recommended filename   | Document ID                      | Document ID of a supplementary document |
| ------------------------------------------- | --------------------------------------- | ---------------------- | -------------------------------- | --------------------------------------- |
| Introduction or change of the whole project | Directly under `050-impact-analysis/`   | `imp-data.md`          | `<project-id>:imp-data`          | `<project-id>:imp-data-<term>`          |
| Individual change request                   | `050-impact-analysis/pjr-xxxx-<topic>/` | `imp-data-pjr-xxxx.md` | `<project-id>:imp-data-pjr-xxxx` | `<project-id>:imp-data-pjr-xxxx-<term>` |

- Make `pjr-xxxx-<topic>` the filename of the ticket of the input change request, without its extension.
- Do not start the `<term>` of a supplementary document for the whole project with `pjr-`, so that it can be told apart from the documents of individual change requests.
- Follow the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]] for the common rules, and `Change requests and impact analysis` in the [[specdojo:pjr-rulebook|Project Register Rulebook]] for the guideline on splitting documents and the relationship with the ticket of the change request.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                                                                                                                     | Required | Description                             |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------- |
| `type`     | `project`                                                                                                                                                 | Yes      | Type of the impact analysis deliverable |
| `rulebook` | `specdojo:imp-data-rulebook`                                                                                                                              | Yes      | Declares the ID of this rulebook        |
| `based_on` | ID of the created impact analysis (business), and ID of the ticket of the input change request. If there is neither, ID of the document used as the basis | Yes      | Lists the direct basis of this document |

- Write the ticket of the change request with its formal ID including the topic (`<project-id>:pjr-xxxx-<topic>`; `<project-id>:` may be omitted within the same project). Do not use `pjr-xxxx` without the topic, because the document index cannot resolve it. In the body, write `PJR-XXXX`.
- For the impact analysis (business), write the document for the same situation as this document: `<project-id>:imp-business` for the whole project, and `<project-id>:imp-business-pjr-xxxx` of the same change request for an individual change request. If it has not been created, write only the ticket.
- When there is no input ticket in the situation of the whole project, write only `<project-id>:imp-business`, and show that ID in the body as well, in place of the ID of the change request. If the impact analysis (business) has not been created either, write the ID of the project definition document that is the basis of the range of the change (e.g. `<project-id>:prj-scope`), and show that ID in the body in the same way. When you use a catalog, first add that document to `depends_on` of `imp-data`, and keep `based_on` within the transitive closure.

## 5. Content requirements

Place the following 6 sections in the body in this order; all of them are required.

| Section | Heading                          | Purpose                                                                                                                                   |
| ------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 1       | Purpose and scope of application | Shows the change request, the data areas in and out of scope, and the target period                                                       |
| 2       | Overview of the change request   | Shows the background, request, and aim, and success conditions that can be judged                                                         |
| 3       | Impact analysis summary          | The scale of the degree of impact and the boundary values of the case, and the count and priority response for each degree of impact      |
| 4       | Detailed impact list             | Records the need for change, the degree of impact, and the basis for each data target                                                     |
| 5       | Response                         | Shows the due date, owner, premises, and done criteria of each response item, and the acceptance check                                    |
| 6       | Unresolved matters               | Shows pending decisions and insufficient investigation, with their decision deadlines, owners, and the register items they were copied to |

In the sections that contain a table, the following columns are required. Use the column names exactly as shown.

| Section                 | Required columns                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Impact analysis summary | Degree of impact, Count, Main affected data, Priority response (`Needed` / `Not needed`)                                                   |
| Detailed impact list    | Affected data, Need for change, Degree of impact, Response, Basis for the decision, Notes                                                  |
| Response                | Degree of impact, Response item, Due date, Owner, Premises, Done criteria                                                                  |
| Unresolved matters      | Open question, Missing information, Impact on decisions and responses, Interim handling, Decision deadline, Owner, Register item copied to |

## 6. Writing guidance

This section shows the decision criteria for each section, with good and bad examples. See the sample declared in `sample` in the frontmatter for the completed example.

### 6.1. Purpose and scope of application

- Write the ID of the change request, the target data areas, the areas out of scope and the reason, and the target period (from the start date to the date on which the check after the migration is completed).

| Viewpoint     | Good example                                                                             | Bad example                       |
| ------------- | ---------------------------------------------------------------------------------------- | --------------------------------- |
| Out of scope  | “Customer data is out of scope, because this change does not alter its fields or counts” | Do not write what is out of scope |
| Target period | “2026-05-01 to 2026-07-31 (completion date of the monthly audit after the migration)”    | “Until the next release”          |

### 6.2. Overview of the change request

- Summarize the background, request, and aim, and write the success conditions with what is checked, the indicator, the threshold (or the state to be achieved), and the assessment method.

| Viewpoint         | Good example                                                                                                         | Bad example            |
| ----------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| Success condition | “The difference in the daily sales total before and after the migration is 0 yen (compared with the closing report)” | “Improve data quality” |

### 6.3. Impact analysis summary

- Evaluate from the 4 viewpoints of consistency, availability, migration difficulty, and impact on users, and make the highest assessment among the viewpoints the degree of impact. Total the counts with the same rule.
- Show the boundary values of the case, such as the allowed downtime, before the table, and then apply the following scale.
  - High: Any of the following exists: missing data or an inconsistency that cannot be resolved even by correction or that misleads business decisions, a stop longer than the allowed time, a migration that cannot be recovered from, or a business stop with no alternative.
  - Medium: High does not apply, and either there is an inconsistency that can be resolved by correction, or a migration procedure or a change in how users operate is needed.
  - Low: Neither high nor medium applies, and the current data and operation can be continued.

| Viewpoint      | Good example                                                   | Bad example                                             |
| -------------- | -------------------------------------------------------------- | ------------------------------------------------------- |
| Boundary value | “Allowed downtime: within 2 hours after the close of business” | Use high and medium without showing the boundary values |
| Viewpoint      | Evaluate from the 4 viewpoints in the content requirements     | Use another viewpoint, such as “operational load”       |

### 6.4. Detailed impact list

- In the basis for the decision, always write the impact on structure and consistency, on data verification and migration tests, and on implementation changes. For a viewpoint without impact, leave the reason as well.
- Make the response one of `Implement` / `Alternative` / `Defer`, and write constraints, premises, and the IDs of the affected deliverables in the notes.

| Viewpoint              | Good example                                                                                                                                                                                   | Bad example                 |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| Basis for the decision | “Structure: add a discount reason code column. Migration test: compare the correction results of the existing 3 months. Implementation: change the aggregation formula of the closing process” | “Affected. Response needed” |
| Notes                  | “Affected document: `cbt-contracts`”                                                                                                                                                           | “See related materials”     |

### 6.5. Response

- Write the due date, owner (Role code), premises, and done criteria of each response item, in descending order of the degree of impact. For a deferral or an alternative, add the re-evaluation condition and its due date.
- Write the done criteria as a state from which achievement can be judged, such as matching results in the comparison before and after the migration.
- As the acceptance check, show that every target of the business impact has a counterpart in “Detailed impact list” without omission, and that the check procedure and pass criteria (the success conditions in “Overview of the change request”) of the data verification and migration tests can be identified.

| Viewpoint     | Good example                                                                                                               | Bad example                      |
| ------------- | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Owner         | `DEV`                                                                                                                      | A personal name, contact details |
| Deferral      | “The structural change of the price history is deferred. Re-evaluate when discrepancies exceed 3 a month (due 2026-07-31)” | “Deferred for the time being”    |
| Done criteria | “The daily sales totals before and after the migration match on all business days”                                         | “Response completed”             |

### 6.6. Unresolved matters

- For each open question, write the missing information, the impact on decisions and responses, the interim handling, the decision deadline, and the owner (Role code). Write “None” if nothing applies.
- When you write `_UNDECIDED_` or `_ASSUMPTION_` outside the table, also add who decides and when, following “Context markers” in the [[specdojo:document-metadata-standard|Document Metadata Standard]].
- Copy matters that meet the following conditions to the project register, and write the ID of the register item they were copied to (`PJR-XXXX`).

| Condition                                                                                       | `item_type` of the register item copied to |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------ |
| The matter cannot be decided by the decision deadline, and needs confirmation or investigation  | `question`                                 |
| A delay in the response may affect the migration, the acceptance decision, or the delivery date | `risk`                                     |
| It is already hindering the plan or the migration                                               | `issue`                                    |
| A deferral or an alternative was decided                                                        | `decision`                                 |

## 7. Prohibited content

| Prohibited content                                                                                                                | Reason                                                            |
| --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Writing implementation details (full SQL, class names, API request structures)                                                    | Because the detailing of the implementation design is not covered |
| Making an assessment with only “Affected” or “Response needed”                                                                    | -                                                                 |
| Mixing in assessments that differ from the scale and viewpoints of “Impact analysis summary”                                      | -                                                                 |
| Writing the same item under a column name different from the content requirements (e.g. “Priority” instead of “Degree of impact”) | -                                                                 |
| Writing a personal name or contact details as the owner (write the Role code)                                                     | -                                                                 |
