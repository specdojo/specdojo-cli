---
specdojo:
  id: specdojo:imp-interface-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  recipe: not-needed
  sample: specdojo:imp-interface-sample
  template: specdojo:imp-interface-template
  translated_from:
    locale: ja
    source_hash: e676e9b3e0d247d0846ef2b38e961b537a9563e8ed04fe63c4201922d8d58284
    date: "2027-01-02"
---

# Impact Analysis (Interface) Rulebook

These rules define the criteria for organizing the impact of a change request on interfaces and for deciding the need for change, the degree of impact, the response, and the unresolved matters. Skipping this decision leads to integration stops because an integration partner was not ready to accept the change, or to missed delivery dates because compatibility work is added just before the switchover, so record the agreement on the range of impact and the response before starting.

## 1. General policy

- This document is for deciding, before the change starts, which interfaces to change and how far, and how to coordinate with the integration partners.
- Write the detailed impact per interface (such as an API, file, or message), with one row per interface even when there are multiple integration methods. Do not cover the detailing of the implementation design.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository.

## 2. Position in the documentation

- Input: the change request in the project register (a ticket with `item_type: change-request`; [[specdojo:pjr-rulebook|Project Register Rulebook]]), and `imp-business`, which decided its business impact (if created).
- What is decided: the impact on contracts with integration partners, compatibility, failure propagation, and users, and the response to it.
- Reflected in: Reflect the results of the decision in the interface list that follows the [[specdojo:ifx-index-rulebook|External System Interface List Rulebook]] and in each interface specification (`ifx-*`), and show the deliverable IDs in the catalog of the adopting project in the notes of “Detailed impact list”.
- Parallel documents: The impact on data and operations is decided in `imp-data` and `imp-operations`, and this document only gives an overview and refers to the conclusion. Handle the impact on tests as a revision of the rows of counterpart contracts in the contract list (`cbt-contracts`) and of the tests.

## 3. File naming and IDs

Separate the document IDs and filenames by the situation in which the impact is analyzed. The locations are shown as paths relative to `docs/ja/projects/<project-id>/`.

| Situation                                   | Location                                | Recommended filename        | Document ID                           | Document ID of a supplementary document      |
| ------------------------------------------- | --------------------------------------- | --------------------------- | ------------------------------------- | -------------------------------------------- |
| Introduction or change of the whole project | Directly under `050-impact-analysis/`   | `imp-interface.md`          | `<project-id>:imp-interface`          | `<project-id>:imp-interface-<term>`          |
| Individual change request                   | `050-impact-analysis/pjr-xxxx-<topic>/` | `imp-interface-pjr-xxxx.md` | `<project-id>:imp-interface-pjr-xxxx` | `<project-id>:imp-interface-pjr-xxxx-<term>` |

- Make `pjr-xxxx-<topic>` the filename of the ticket of the input change request, without its extension.
- Do not start the `<term>` of a supplementary document for the whole project with `pjr-`, so that it can be told apart from the documents of individual change requests.
- Follow the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]] for the common rules, and `Change requests and impact analysis` in the [[specdojo:pjr-rulebook|Project Register Rulebook]] for the guideline on splitting documents and the relationship with the ticket of the change request.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required; validate them with the frontmatter check in the `Validation` section of the [[specdojo:document-metadata-standard|Document Metadata Standard]].

| Field      | Value                                                                                                                                                     | Required | Description                             |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------- |
| `type`     | `project`                                                                                                                                                 | Yes      | Type of the impact analysis deliverable |
| `rulebook` | `specdojo:imp-interface-rulebook`                                                                                                                         | Yes      | Declares the ID of this rulebook        |
| `based_on` | ID of the ticket of the input change request, and ID of the created impact analysis (business). If there is neither, ID of the document used as the basis | Yes      | Lists the direct basis of this document |

- Write the ticket of the change request with its formal ID including the topic (`<project-id>:pjr-xxxx-<topic>`; `<project-id>:` may be omitted within the same project). Do not use `pjr-xxxx` without the topic, because the document index cannot resolve it. In the body, write `PJR-XXXX`.
- For the impact analysis (business), write the document for the same situation as this document: `<project-id>:imp-business` for the whole project, and `<project-id>:imp-business-pjr-xxxx` of the same change request for an individual change request. If it has not been created, write only the ticket.
- When there is no input ticket in the situation of the whole project, write only `<project-id>:imp-business`, and show that ID in the body as well, in place of the ID of the change request. If the impact analysis (business) has not been created either, write the ID of the project definition document that is the basis of the range of the change (e.g. `<project-id>:prj-scope`), and show that ID in the body in the same way. When you use a catalog, first add that document to `depends_on` of `imp-interface`, and keep `based_on` within the transitive closure.

## 5. Content requirements

Place the following 6 sections in the body in this order; all of them are required.

| Section | Heading                          | Purpose                                                                                                                                   |
| ------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 1       | Purpose and scope of application | Shows the change request, the interfaces in and out of scope, and the target period                                                       |
| 2       | Overview of the change request   | Shows the background, request, and aim, and success conditions that can be judged                                                         |
| 3       | Impact analysis summary          | The scale and aggregation rule for the degree of impact, and the count and priority response for each degree of impact                    |
| 4       | Detailed impact list             | Records the need for change, the degree of impact, and the basis for each interface                                                       |
| 5       | Response                         | The due date, owner, party to coordinate with, premises, and done criteria of each response item                                          |
| 6       | Unresolved matters               | Shows pending decisions and insufficient investigation, with their decision deadlines, owners, and the register items they were copied to |

In the sections that contain a table, the following columns are required. Use the column names exactly as shown, and do not use other names (e.g. “Priority”, “Implementation timing”).

| Section                 | Required columns                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Impact analysis summary | Degree of impact, Count, Main affected interfaces, Priority response (`Needed` / `Not needed`)                                             |
| Detailed impact list    | Affected interface, Need for change (`Needed` / `Not needed`), Degree of impact, Response, Basis for the decision, Notes                   |
| Response                | Degree of impact, Response item, Due date, Owner, Party to coordinate with, Premises, Done criteria                                        |
| Unresolved matters      | Open question, Missing information, Impact on decisions and responses, Interim handling, Decision deadline, Owner, Register item copied to |

## 6. Writing guidance

This section shows the decision criteria for each section, with good and bad examples. See the sample declared in `sample` in the frontmatter for the completed example.

### 6.1. Purpose and scope of application

- Write the ID of the change request, the target interfaces, the interfaces out of scope and the reason, and the target period (from the start date to the date on which the acceptance check by the integration partners is completed).
- For what is out of scope, write separately the interfaces that were investigated and judged to have no impact, and the matters that this document does not decide.

| Viewpoint     | Good example                                                                                        | Bad example                       |
| ------------- | --------------------------------------------------------------------------------------------------- | --------------------------------- |
| Out of scope  | “The member point integration is out of scope, because it does not send or receive discount fields” | Do not write what is out of scope |
| Target period | “2026-05-01 to 2026-05-31 (completion date of the acceptance check by the business partner)”        | “Until the next release”          |

### 6.2. Overview of the change request

- Summarize the background, request, and aim, and write the success conditions with what is checked, the indicator, the threshold (or the state to be achieved), and the assessment method.

| Viewpoint         | Good example                                                                                                            | Bad example                                     |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Success condition | “All existing clients pass the compatibility test, and there are 0 integration errors in the week after the switchover” | “Introduce it without stopping the integration” |

### 6.3. Impact analysis summary

- Evaluate from the 3 viewpoints of contract compatibility, failure propagation, and coordination with integration partners, and make the highest assessment among the viewpoints the degree of impact. Total the counts with the same rule.
- Assess each viewpoint with the following table, without being influenced by the assessments of the other viewpoints. Look in the order of high, medium, and low, and make the first one that applies the assessment of that viewpoint.

| Evaluation viewpoint                   | High                                                                                                                                                                 | Medium                                                                                                                                                                                                                                    | Low                                                                                                                        |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Contract compatibility                 | Existing sending and receiving fails, or the meaning of an existing field changes, and correct integration cannot be continued without modification                  | The contract (fields, format, conditions, way of calling, and way of receiving the result) changes, but existing sending and receiving can be continued without modification, for example because optional fields or conditions are added | The contract does not change. This includes cases in which only the values or the number of rows of the data passed change |
| Failure propagation                    | When the integration stops, the target business operation stops, or the target business operation continues with missing or incorrect values                         | The target business operation is affected, but whether the integration stops or values are missing or incorrect, it can be continued with correct values through an alternative procedure such as manual input or comparison              | Neither a stop of the integration nor missing or incorrect values affect the target business operation                     |
| Coordination with integration partners | The new integration cannot be started on the switchover day unless the modification by the integration partner (a change of the program or the contract) is finished | The integration partner has work to do, but a setting change, a phased introduction, or an additional check procedure is enough, or the modification can be left until after the switchover day                                           | The integration partner has no work to do                                                                                  |

- Make the target business operation the operation that must not be stopped or misled by a stop or error of the interface, and write it in the table of the scale in the deliverable with the names of the business operations in the case (e.g. checkout, daily closing). Make the switchover day the day on which integration starts with the new interface.
- For failure propagation, investigate both a stop of the integration and missing or incorrect values (including those that arise when a needed change is deferred), and assess with the more serious one.

When assessments are likely to differ, apply the scale as follows.

| Case                                                                                   | Assessment                                                                                                                                                                                                                                                                         |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Existing compatibility is kept, but the integration partner has to make a modification | Coordination with integration partners is high (and so is the degree of impact) if the modification is needed by the switchover day, and medium if it can be left until after the switchover day. Contract compatibility is medium if the contract changes, and low if it does not |
| The integration continues, but incorrect values spread                                 | Failure propagation is high (and so is the degree of impact) if the target business operation continues with the incorrect values, and medium if it can be continued with correct values through an alternative procedure                                                          |

| Viewpoint | Good example                                                                                                       | Bad example                                               |
| --------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| Scale     | Before the table of counts, show the conditions for high, medium, and low of each of the 3 viewpoints in a table   | Pack the conditions of the 3 viewpoints into one sentence |
| Viewpoint | Assess all 3 viewpoints of contract compatibility, failure propagation, and coordination with integration partners | Use another viewpoint, such as “development effort”       |

### 6.4. Detailed impact list

- In the basis for the decision, write the reason for the need for change, and the result of applying the scale to the facts for each evaluation viewpoint.
- Make the response one of `Implement` / `Alternative` / `Defer`, and write constraints, premises, and the IDs of the affected deliverables in the notes.

| Viewpoint              | Good example                                                                                                                                                                                                                                                                                                                                                | Bad example                 |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| Basis for the decision | “Contract compatibility: medium (the discount amount is added as an optional field, and existing registrations are also accepted). Failure propagation: high (the daily closing continues with a difference). Coordination with integration partners: high (the modification by headquarters is a premise of the switchover). High, because of the maximum” | “Affected. Response needed” |
| Notes                  | “Affected document: `ifx-pos-sales-api`”                                                                                                                                                                                                                                                                                                                    | “See related materials”     |

### 6.5. Response

- Write the due date, owner, integration partner to coordinate with, premises, and done criteria of each response item, in descending order of the degree of impact. Write the owner with the Role code in the member definitions of the adopting project.
- Write the done criteria as a state from which achievement can be judged, such as passing the compatibility test or the acceptance check by the integration partner.
- For a deferral or an alternative, always write the re-evaluation condition and the due date of the re-evaluation.

| Viewpoint     | Good example                                                                                    | Bad example                      |
| ------------- | ----------------------------------------------------------------------------------------------- | -------------------------------- |
| Owner         | `DEV`                                                                                           | A personal name, contact details |
| Done criteria | “The acceptance tests of the 2 main business partners pass”                                     | “Response completed”             |
| Deferral      | “The webhook is deferred. Re-evaluate when monitoring alerts exceed 5 a month (due 2026-07-31)” | “Deferred for the time being”    |

### 6.6. Unresolved matters

- For each open question, write the missing information, the impact on decisions and responses, the interim handling, the decision deadline, and the owner (Role code). Write “None” if nothing applies.
- When you write `_UNDECIDED_` or `_ASSUMPTION_` outside the table, also add who decides and when, following “Context markers” in the [[specdojo:document-metadata-standard|Document Metadata Standard]].
- Copy matters that meet the following conditions to the project register, and write the ID of the register item they were copied to (`PJR-XXXX`).

| Condition                                                                                      | `item_type` of the register item copied to |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------ |
| The matter cannot be decided by the decision deadline, and needs confirmation or investigation | `question`                                 |
| A delay in the response may affect acceptance by the integration partner or the delivery date  | `risk`                                     |
| It is already hindering the plan or the coordination with the integration partner              | `issue`                                    |
| A deferral or an alternative was decided                                                       | `decision`                                 |

## 7. Prohibited content

| Prohibited content                                                                                                                                                                                                                | Reason                                                                                                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Writing implementation details (full SQL, class names, API request structures)                                                                                                                                                    | Because the detailing of the implementation design is not covered                                            |
| Making an assessment with only “Affected” or “Response needed”                                                                                                                                                                    | Because the facts and conditions that determined the degree of impact cannot be checked later                |
| Mixing in assessments that differ from the scale and viewpoints of “Impact analysis summary”                                                                                                                                      | Because the comparison of degrees of impact and the totaling of counts no longer hold                        |
| Writing the same item under a column name different from the content requirements (e.g. “Priority” instead of “Degree of impact”)                                                                                                 | Because the same item can no longer be compared between documents                                            |
| Writing a personal name or contact details as the owner or the party to coordinate with (write the Role code for the owner, and the organization name or system name of the integration partner for the party to coordinate with) | To keep personal information out of the document, and to keep it readable after the person in charge changes |
