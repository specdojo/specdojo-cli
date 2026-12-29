---
specdojo:
  id: specdojo:nfr-operations-rulebook
  type: rulebook
  deliverable_type: requirement
  status: draft
  recipe: specdojo:nfr-recipe
  sample: specdojo:nfr-operations-sample
  template: specdojo:nfr-operations-template
  translated_from:
    locale: ja
    source_hash: 513f46db7fad8dfe3fdde865b1f886bbdaef96a25793792ccdf63718c4a896fb
    date: "2026-12-29"
---

# Non-Functional Requirements / Operations Rulebook

This rulebook defines the rules for creating `nfr-operations`, which defines operations (monitoring, backup, procedures, and team structure) among the non-functional requirements. `nfr-operations` is a document for deciding whether monitoring in normal times and the response in abnormal situations can be continued, and for aligning the criteria of the operations policy, the operations procedures, and the acceptance assessment.

## 1. General policy

- Define operations as requirements for which pass or fail can be judged, covering the ability to monitor, notification, the conditions for manual intervention, and the ability to recover.
- Write in this document only the operational results to be met (achievement criteria). Place the means of achieving them (the selection and settings of monitoring products and notification tools) in `opd-*`, and the execution procedures in `opr-*`.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters to the register; do not restate them in this document or in the deliverables. Handle the formatting and lint of documents in the validation of the repository, and do not include them in “Measurement and verification methods”.

## 2. Position in the documentation

Connect the verification of the NFRs to the “Quality of service” rows of `cbt-contracts` and the tests of those rows, following “Links to related documents” in the [[specdojo:nfr-index-rulebook|Non-Functional Requirements Index Rulebook]].

This is a document for deciding the achievement criteria of operations, and for deciding whether the operations policy, procedures, and acceptance assessment meet them. It connects to the following documents.

| Document                                 | Relationship                                                                                                         | When to refer to it                                           |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `nfr-index`                              | The entry point to all the NFRs. This document belongs to it as a separate volume through `part_of`                  | When positioning the operations criteria among all the NFRs   |
| `opd-*`                                  | Takes the criteria of this document into `based_on`, and designs the methods of monitoring, notification, and backup | When deciding the means that meet the criteria                |
| `opr-*`                                  | The execution procedures in line with `opd-*` (runbooks, incident response, and backup)                              | When checking whether the procedures meet the criteria        |
| `cbt-contracts`                          | The quality of service contracts, and the index to the tests, drills, and inspections                                | When tracing the verification destination of each requirement |
| `sac-*`                                  | The pass/fail assessment criteria for each requirement ID of this document                                           | When judging the operations requirements at acceptance        |
| `decision` items in the project register | Design decisions on the criterion values and what is out of scope                                                    | When tracing the basis of the criterion values                |

- Create this document first, and have the `opd-*`, `opr-*`, `sac-*`, and the relevant rows of `cbt-contracts` refer to the requirement IDs of this document. While they have not been created, put placeholders for them in backticks in the navigation links of the body.
- When you change a criterion value or the scope, revise the assessment criteria in the `sac-*`, the relevant rows of `cbt-contracts` and their tests, the methods in `opd-*`, and the procedures in `opr-*` that refer to the requirement ID concerned.

## 3. File naming and IDs

- Make the location `docs/ja/product/060-non-functional-requirements/nfr-operations.md`, following the [[specdojo:docs-structure-guide|Documentation Structure Guide]].
- Make the document ID `nfr-operations`. Because it is a product document, do not add a namespace.
- Make requirement IDs `nfr-ops-<sequence number>` (e.g. `nfr-ops-001`). Leave the numbers of retired or merged requirement IDs as gaps, and do not reuse them.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                              | Required | Description                                                                                                                                                                                                                |
| ---------- | ---------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `requirement`                      | Yes      | Shows that it is a requirement deliverable                                                                                                                                                                                 |
| `rulebook` | `specdojo:nfr-operations-rulebook` | Yes      | Declares the ID of this rulebook                                                                                                                                                                                           |
| `part_of`  | `[nfr-index]` (array)              | Optional | Shows in an array the entry point to which it belongs as a separate volume                                                                                                                                                 |
| `based_on` | Basis documents                    | Optional | List documents that are the basis for the criterion values, such as the business hours and team structure. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

Place the following sections in `nfr-operations` in this fixed order, and use the section names as they are for the headings.

| Order | Section                                          | Required | Purpose and content                                                                                                                        |
| ----- | ------------------------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 1     | Overview (target and purpose)                    | Yes      | Shows the business operations to protect, and the business impact when the operations requirements cannot be met                           |
| 2     | Scope of application and team structure premises | Yes      | Shows the target system and what is out of scope, the monitoring hours, the on-call team structure, and the notifications and their stages |
| 3     | List of operations requirements                  | Yes      | Lists the requirements of the 4 areas, together with criteria with which pass or fail can be judged                                        |
| 4     | Measurement and verification methods             | Yes      | Shows, for each requirement ID, the measurement method, the assessment timing, who judges, and the handling when it is not met             |
| 5     | Links to related documents                       | Yes      | Makes it possible to trace to the documents in “Position in the documentation” by type, document ID, and purpose                           |

## 6. Writing guidance

Each subsection corresponds to the section of the same name in “Content requirements”. Write who judges and the team structure with the Role codes in the member definitions of the adopting project (e.g. `OPS`).

### 6.1. Overview (target and purpose)

- Write the business operations to protect with the operations requirements (such as the continuation of sales during business hours and the preservation of records).
- Write the business impact when they could not be protected (such as lost sales and missing records).
- Show the documents used as the basis for the criterion values.

Decision criterion: The reason for the strictness of each requirement can be explained from the business operations to protect and the impact.

- Good example: “If a failure of the cash register goes unnoticed during business hours, checkout is impossible and sales are lost. The continuation of sales during business hours is protected.”
- Bad example: “Achieve stable operations.” (there are no business operations to protect or impact)

### 6.2. Scope of application and team structure premises

- Write the target system and what is out of scope (such as the parts whose operations are outsourced).
- Write the monitoring hours and the handling outside them.
- Write the on-call team structure (Role codes and number of people), and the stages of notification and escalation (after how many minutes it is raised to the next stage). Write the means of notification as a type of means, such as “telephone” or “chat”, and place product names in `opd-*`.

Decision criterion: When an abnormality occurs, whom it reaches, in which order, and within how many minutes can be determined unambiguously.

- Good example: “Monitoring is from 10:00 to 19:00 on business days. An abnormality is first notified to `OPS` by chat, and if there is no response for 15 minutes, `PO` is telephoned.”
- Bad example: “Notify with PagerDuty.” (it is only a product name, without stages or times)

### 6.3. List of operations requirements

- Make the columns of the table `Requirement ID` / `Area` / `Content` / `Indicator` / `Criterion` / `Notes`.
- Make `Area` the 4 areas of monitoring, backup, procedures, and team structure, and cover all of them. For an area that is not covered, write it as out of scope with the reason.
- Write `Criterion` with a numeric value, a unit, a direction of comparison, and an aggregation period. Examples of indicators are MTTD, the false detection rate of alerts, the backup success rate, and runbook coverage.

Decision criterion: Pass / fail can be judged unambiguously for each requirement, and none of the 4 areas is missing.

- Good example: “`nfr-ops-002` / Backup / Make the daily backup succeed / Success rate / 99.5% or more per month”
- Bad example: “Take backups appropriately” (there is no indicator, criterion, or period)

### 6.4. Measurement and verification methods

- For each requirement ID, write the measurement method (monitoring dashboard, operations report, or drill results), the assessment timing, and the Role code of who judges. Refer to “List of operations requirements” for the criterion values, and do not restate them.
- Leave results that did not meet a criterion in the test results of the relevant rows of `cbt-contracts` or in the records of inspections and drills, and at acceptance, link them to the assessment record of `sac-*`; the person who judges decides whether to take corrective action or to revise the criterion value. When the criterion value is revised, leave the decision in a `decision` item in the project register.
- Write the triggers for revising a criterion value (such as when it continues to be unmet, or when the team structure or business hours changed).

Decision criterion: Pass / fail, and the next handling when it is not met, can be determined unambiguously from the measurement results.

- Good example: “`nfr-ops-001`: In the post-incident review, the time from occurrence to detection is measured, and `OPS` judges. If it is unmet for 2 months in a row, the criterion value is revised.”
- Bad example: “Check it regularly.” (there is no method, timing, or person who judges)

### 6.5. Links to related documents

- Link the documents in “Position in the documentation” with a table of type, document ID, and purpose.
- Make it clear which `sac-*` / `cbt-contracts` / `opd-*` / `opr-*` to revise when a criterion value is changed.
- For documents that have not been created, put a placeholder in backticks.

Decision criterion: It is possible to trace to where each requirement is judged, and to the policy and procedures that achieve it.

- Good example: “Operations procedure / `opr-backup` / Running the backup, and rerunning it on failure”
- Bad example: “See the related materials.” (the document and purpose cannot be identified)

## 7. Prohibited content

| Prohibited content                                                                  | Reason                                                      |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Restating the full text of a procedure                                              | Because the responsibilities of the documents get mixed     |
| Making who is notified or the assessment conditions ambiguous                       | Because operations become impossible                        |
| Not defining monitoring indicators                                                  | Because quality evaluation cannot continue                  |
| Writing a criterion without a unit or aggregation period                            | Because it cannot be judged                                 |
| Writing the selection of monitoring products or notification tools as a requirement | Because deciding the means is the responsibility of `opd-*` |
