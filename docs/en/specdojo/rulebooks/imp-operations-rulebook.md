---
specdojo:
  id: specdojo:imp-operations-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  recipe: not-needed
  sample: specdojo:imp-operations-sample
  template: not-needed
  translated_from:
    locale: ja
    source_hash: 9ea8f0ac1f1359ec2662eafaa30389ee62e0c89cbb10c2968238089365d0e0ec
    date: "2027-01-02"
---

# Impact Analysis (Operations) Rulebook

These rules define the criteria for organizing the impact of a change request on operations and for deciding the need for change, the degree of impact, the response, and the unresolved matters.

## 1. General policy

- This document is for deciding, before the change starts, which operations to change and how far, and whether to accept the change request from the standpoint of operations.
- Write the detailed impact per operation target (such as monitoring, alerts, procedures, team structure, controls, and SLA operation), and map the assessment, basis, and response to each affected operation in one row. Do not cover the detailing of the actual operations procedures.
- Because the 6 sections and the required columns of each table are determined by the content requirements and the sample, no separate recipe or template is needed, and `recipe` and `template` are `not-needed`.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository.

## 2. Position in the documentation

- Input: the change request in the project register (a ticket with `item_type: change-request`).
- What is decided: the impact on operational quality, incident response, operational load, and users, and the response to it.
- Division with the other impact analyses: The impact analyses of business (`imp-business`), data (`imp-data`), and interfaces (`imp-interface`) cover the same change request in parallel. Assess only the operations side in this document, and do not restate the assessments of the other areas. In a row premised on an assessment of another area, show the ID of that document in the notes.
- Reflected in: Delegate the details to documents such as the data specifications (`bdd-*`), interface specifications (`ifx-*`), testing policy (`cbt-policy`), contract list (`cbt-contracts`), and operations design (`opd-*`), and show the deliverable IDs in the catalog of the adopting project in the notes.
- Consequential updates: When the change request is revised, revise “Detailed impact list”, “Response”, and the other impact analyses and the documents delegated to that are shown in the notes.

## 3. File naming and IDs

Separate the document IDs and filenames by the situation in which the impact is analyzed. The locations are shown as paths relative to `docs/ja/projects/<project-id>/`.

| Situation                                   | Location                                | Recommended filename         | Document ID                            | Document ID of a supplementary document       |
| ------------------------------------------- | --------------------------------------- | ---------------------------- | -------------------------------------- | --------------------------------------------- |
| Introduction or change of the whole project | Directly under `050-impact-analysis/`   | `imp-operations.md`          | `<project-id>:imp-operations`          | `<project-id>:imp-operations-<term>`          |
| Individual change request                   | `050-impact-analysis/pjr-xxxx-<topic>/` | `imp-operations-pjr-xxxx.md` | `<project-id>:imp-operations-pjr-xxxx` | `<project-id>:imp-operations-pjr-xxxx-<term>` |

- Make `pjr-xxxx-<topic>` the filename of the ticket of the input change request, without its extension.
- Do not start the `<term>` of a supplementary document for the whole project with `pjr-`, so that it can be told apart from the documents of individual change requests.
- Follow the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]] for the common rules, and `Change requests and impact analysis` in the [[specdojo:pjr-rulebook|Project Register Rulebook]] for the guideline on splitting documents and the relationship with the ticket of the change request.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                                                                                                                           | Required | Description                             |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------- |
| `type`     | `project`                                                                                                                                                       | Yes      | Type of the impact analysis deliverable |
| `rulebook` | `specdojo:imp-operations-rulebook`                                                                                                                              | Yes      | Declares the ID of this rulebook        |
| `based_on` | ID of the ticket of the input change request, and IDs of the other impact analyses taken as premises. If there is neither, ID of the document used as the basis | Yes      | Lists the direct basis of this document |

- Write the ticket of the change request with its formal ID including the topic (`<project-id>:pjr-xxxx-<topic>`; `<project-id>:` may be omitted within the same project). Do not use `pjr-xxxx` without the topic, because the document index cannot resolve it. In the body, write `PJR-XXXX`.
- For the other impact analyses, write the documents for the same situation as this document: in the form `<project-id>:imp-business` for the whole project, and in the form `<project-id>:imp-business-pjr-xxxx` of the same change request for an individual change request. If they have not been created, write only the ticket. When you use a catalog in the situation of the whole project, first add that impact analysis to `depends_on` of `imp-operations`, and keep `based_on` within the transitive closure.
- When there is no input ticket in the situation of the whole project, write `<project-id>:imp-business`, and show that ID in the body as well, in place of the ID of the change request. If there is no impact analysis used as a premise either, write the ID of the project definition document that is the basis of the range of the change (e.g. `<project-id>:prj-scope`), and show that ID in the body in the same way. When you use a catalog, first add that document to `depends_on` of `imp-operations`, and keep `based_on` within the transitive closure.

## 5. Content requirements

Place the following 6 sections in the body in this order; all of them are required.

| Section | Heading                          | Purpose                                                                                                                                                                          |
| ------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1       | Purpose and scope of application | Shows the change request, the operations areas in and out of scope, the target period, and the purpose of the decision                                                           |
| 2       | Overview of the change request   | Shows the background, request, and aim, and success conditions that can be judged                                                                                                |
| 3       | Impact analysis summary          | The evaluation viewpoints and the scale of the degree of impact, the count and priority response for each degree of impact, and the conclusion from the standpoint of operations |
| 4       | Detailed impact list             | Records the need for change, the degree of impact, the response, and the basis for each operation target                                                                         |
| 5       | Response                         | Shows the due date, owner, premises, and done criteria of each response item                                                                                                     |
| 6       | Unresolved matters               | Shows pending decisions and missing information, with their impact, decision deadlines, owners, and the register items they were copied to                                       |

In the sections that contain a table, the following columns are required. Use the column names exactly as shown.

| Section                 | Required columns                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Impact analysis summary | Degree of impact, Count, Main affected operations, Priority response (`Needed` / `Not needed`)                                             |
| Detailed impact list    | Affected operation, Need for change (`Needed` / `Not needed`), Degree of impact, Response, Basis for the decision, Notes                   |
| Response                | Degree of impact, Response item, Due date, Owner, Premises, Done criteria                                                                  |
| Unresolved matters      | Open question, Missing information, Impact on decisions and responses, Interim handling, Decision deadline, Owner, Register item copied to |

## 6. Writing guidance

This section shows the decision criteria for each section, with good and bad examples. See the sample declared in `sample` in the frontmatter for the completed example.

### 6.1. Purpose and scope of application

- Write the ID of the change request, the target operations areas, the areas out of scope and the reason, and the target period (from the start date to the date on which the check of operations after the change is completed).

| Viewpoint     | Good example                                                                                                                          | Bad example                       |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| Out of scope  | “The team structure of the contact for inquiries is out of scope, because the reception hours and the number of people do not change” | Do not write what is out of scope |
| Target period | “2026-05-01 to 2026-07-31 (completion date of the monthly operations review after the change)”                                        | “Until the next release”          |

### 6.2. Overview of the change request

- Summarize the background, request, and aim, limited to the main points needed for the decision, and write the success conditions with what is checked, the indicator, the threshold (or the state to be achieved), and the assessment method.

| Viewpoint         | Good example                                                                                                                              | Bad example                    |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| Success condition | “Within 15 minutes from the detection of a discount application error to the start of the first response (checked in the on-call record)” | “Maintain operational quality” |

### 6.3. Impact analysis summary

- Evaluate from the 4 viewpoints of operational quality (monitoring, controls, and audit), incident response capability, operational load, and impact on users, and make the highest assessment among the viewpoints the degree of impact. Total the counts with the same rule.
- Show the boundary values of the case, such as the allowed downtime and the upper limit of what the person on duty can handle, before the table, and then apply the following scale.
  - High: Any of the following exists: a failure cannot be detected or given a first response, a stop longer than the allowed time, or the requirements for controls or audit cannot be met.
  - Medium: High does not apply, and a change of a procedure, monitoring setting, or team structure, or an announcement to users, is needed.
  - Low: Neither high nor medium applies, and the current operations can be continued.
- After the table, recommend one of `Accept` / `Accept conditionally` / `Defer` as the conclusion on the change request from the standpoint of operations; for conditional acceptance show the conditions, and for a deferral show the reason.

| Viewpoint      | Good example                                                                                 | Bad example                                             |
| -------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Boundary value | “Allowed downtime: within 10 minutes during business hours”                                  | Use high and medium without showing the boundary values |
| Viewpoint      | Evaluate from the 4 viewpoints in the content requirements                                   | Use only some of the viewpoints, or add another one     |
| Conclusion     | “Accept conditionally. The addition of the monitoring items is to be finished by 2026-05-15” | Show only the counts without writing the conclusion     |

### 6.4. Detailed impact list

- Make the response one of `Implement` / `Alternative` / `Defer`, and in the basis for the decision, write the reason for the assessment of the degree of impact along the viewpoints of “Impact analysis summary”. For a viewpoint without impact, leave the reason as well.
- In the notes, write constraints and premises, and the IDs of the documents delegated to and of the other impact analyses taken as premises.

| Viewpoint              | Good example                                                                                                                                        | Bad example                 |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| Basis for the decision | “Incident response capability: there is no monitoring of discount application errors, and a sales discrepancy cannot be detected until the closing” | “Affected. Response needed” |
| Notes                  | “Delegated to: `opd-monitoring`. Premise: the change of the closing aggregation in `imp-data`”                                                      | “See related materials”     |

### 6.5. Response

- Write the due date, owner (Role code), premises, and done criteria of each response item, in descending order of the degree of impact.
- Write the done criteria as a state from which achievement can be judged, such as passing the drill or the approval of the revised procedure.
- For a deferral or an alternative, always write the re-evaluation condition and its due date.

| Viewpoint     | Good example                                                                                                            | Bad example                      |
| ------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Owner         | `OPS`                                                                                                                   | A personal name, contact details |
| Deferral      | “The revision of the inquiry template is deferred. Re-evaluate when related inquiries exceed 5 a week (due 2026-07-31)” | “Deferred for the time being”    |
| Done criteria | “Every shopkeeper performs the closing once with the revised procedure, and can finish up to recording the difference”  | “Response completed”             |

### 6.6. Unresolved matters

- For each open question, write the missing information, the impact on decisions and responses, the interim handling, the decision deadline, and the owner (Role code). Write “None” if nothing applies.
- When you write `_UNDECIDED_` or `_ASSUMPTION_` outside the table, also add who decides and when, following “Context markers” in the [[specdojo:document-metadata-standard|Document Metadata Standard]].
- Copy matters that meet the following conditions to the project register, and write the ID of the register item they were copied to (`PJR-XXXX`). For a matter that is not copied, write “None” in “Register item copied to”.

| Condition                                                                                                 | `item_type` of the register item copied to |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| The matter cannot be decided by the decision deadline, and needs confirmation or investigation            | `question`                                 |
| A delay in the response may affect the start of operations, the acceptance decision, or the delivery date | `risk`                                     |
| It is already hindering operations or the plan                                                            | `issue`                                    |
| A deferral or an alternative was decided                                                                  | `decision`                                 |

## 7. Prohibited content

| Prohibited content                                                                                                                                                        | Reason                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Making an assessment with only “Affected” or “Response needed”                                                                                                            | -                                                                        |
| Mixing in assessments that differ from the scale and viewpoints of “Impact analysis summary”                                                                              | -                                                                        |
| Writing the same item under a column name different from the content requirements (e.g. “Priority” or “Importance” instead of “Degree of impact”)                         | -                                                                        |
| Writing a personal name or contact details as the owner (write the Role code)                                                                                             | -                                                                        |
| Writing a deferral or an alternative without a re-evaluation condition and a due date                                                                                     | -                                                                        |
| Writing the details of the actual operations procedures, such as monitoring setting values or the operation steps of a procedure (send them to the document delegated to) | Because the detailing of the actual operations procedures is not covered |
