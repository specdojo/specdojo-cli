---
specdojo:
  id: specdojo:mip-index-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  recipe: specdojo:mip-index-recipe
  sample:
    - specdojo:mip-index-sample
    - specdojo:kinuya-accounting-mip-index-sample
  template: specdojo:mip-index-template
  translated_from:
    locale: ja
    source_hash: 57ddbf21fce52d67b3d244ba435812e55d82459a1abf567b58165d08156886bd
    date: "2026-12-28"
---

# Migration Plan Rulebook

The migration plan (`mip-index`) is a document that fixes the scope, method, success conditions, and switchover decisions of a migration, and is used to agree on the migration and to decide on GO/NO-GO. This document defines the criteria for writing it.

## 1. General policy

- Always include the information needed for the decisions (allowed downtime, tolerance, and GO/NO-GO criteria).
- For the cutover, write only the framework (milestones, decision points, and rollback policy), and put the procedure to the minute in `cop-*`.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the verification of the migration work.

## 2. Position in the documentation

`mip-index` is the authoritative source for the agreement and decisions on the migration; delegate the details to the following documents.

| Deliverable               | Relationship with `mip-index`                                                                                          | Owner of the consequential update |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `dmd-index`, `dmd-<term>` | Takes the migration targets and success conditions from it, and designs the mapping, conversion, and comparison        | ARC and DEV                       |
| `mtp-index`, `mtp-<term>` | Takes the success conditions and decision points from it, and defines the viewpoints and pass or fail of the rehearsal | QE                                |
| `cop-index`, `cop-<term>` | Takes the framework of the cutover, the decision points, and the rollback policy from it                               | OPS                               |
| `otp-index`, `otp-<term>` | Takes the hypercare policy from it, and defines the monitoring, contact points, and transition of operations           | OPS                               |

- **Consequential updates on revision**: When you change the scope, success conditions, decision points, rollback policy, or hypercare policy, list the affected downstream deliverables in the table above in the navigation links of “Post-migration hypercare policy”, and have each owner revise them. PM files the revision work in tickets of the register and tracks it.
- When an upstream deliverable (one listed in `based_on`) changes, revise the relevant section of this document first, and then carry the change over to the downstream.
- **Division of procedures and exceptions**: Follow “Position in the documentation” in the [[specdojo:dmd-rulebook|Data Migration Design Rulebook]] for the division between this document and `dmd-<term>`.

### 2.1. Migrations that do not create downstream deliverables

In a small migration, downstream deliverables that meet the following conditions may be left uncreated. For those that are not created, write the ID and the reason in the navigation links of “Post-migration hypercare policy”, and place the content in “Where to write it instead”. Do not omit any of the 9 sections of this document, and for matters that do not apply, write “None” and the reason.

| Deliverable not created   | Condition                                                                                                        | Where to write it instead                                                     |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `dmd-index`               | One `dmd-<term>` is enough for the design by target                                                              | That `dmd-<term>`                                                             |
| `mtp-index`, `mtp-<term>` | Every `dmd-<term>` meets “Conditions for not creating a verification plan” in the Data Migration Design Rulebook | “Verification method” in `dmd-<term>`                                         |
| `cop-index`, `cop-<term>` | There are no arrangements to the minute and no handovers between the people in charge on the day                 | “Cutover overview” in this document and “Migration procedure” in `dmd-<term>` |
| `otp-index`, `otp-<term>` | No monitoring or operations procedure is newly set up for the migration                                          | “Post-migration hypercare policy” in this document                            |

## 3. File naming and IDs

- Fix the local ID to `mip-index`, and make the full ID `<project-id>:mip-index`. Do not create `mip-<term>`.
- The filename `mip-index.md` is recommended. The `id` and the filename are independent, and the filename may be changed.
- For a sample, follow the [[specdojo:document-metadata-standard|Document Metadata Standard]], and use an ID and filename that are distinguished from those of the deliverable.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                                   | Required | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------- | ----------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `type`     | `project`                                                               | Yes      | Indicates a management document of the project                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `rulebook` | `specdojo:mip-index-rulebook`                                           | Yes      | Declares the ID of this rulebook                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `based_on` | Created upstream deliverables used directly for the migration decisions | Optional | Examples: `prj-scope`, which decided what is in and out of scope; `nfr-*` (availability, integrity, and operations), the basis for the allowed downtime and tolerance; `bac-*` and `sac-*`, the criteria for acceptance; and `opd-index`, which defines the configuration and operations of the migration destination. When the deliverable catalog has `depends_on`, limit them to those within its transitive closure. To use a deliverable outside that range as a basis, first add it to `depends_on` of the catalog |

Write the document name “Migration Plan: Overview (target name)” in the H1.

## 5. Content requirements

Place the following 9 sections in the body in this order; all of them are required.

| Section                                                                    | Content and acceptance criteria                                                                                                                                                                                                                     |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Background / purpose of the migration                                      | Shows the reason why the migration is needed in 1 to 3 lines, and gives the scope and the expected results                                                                                                                                          |
| Premises and constraints                                                   | The target environment, the time slots in which stopping is possible, and the resources that can be used; and the legal, security, contract, and external dependency constraints                                                                    |
| Migration method and period (method / phases / timeline)                   | The method (such as all at once or in parallel), and a table in time order with the columns “Phase / Period / Purpose / Deliverable/completion condition”                                                                                           |
| List of migration targets (scope / out of scope)                           | The columns are “Category / Target / Notes”. Include the business operations, functions, interfaces, data types, and what is out of scope, and delegate the details of tables, fields, and conversion to `dmd-*`                                    |
| Success conditions and acceptance criteria                                 | The columns are “Item / Criterion / What is measured (target data/period/business operation) / Measurement/evidence / Assessed by / Handling on failure (rollback/postponement/alternative procedure)”, together with the minimum conditions for GO |
| Team structure and roles (including the GO decision)                       | The division of performing the migration, comparison, switchover decisions, and post-migration support; who decides on GO/NO-GO and the success conditions they refer to; and the escalation contact                                                |
| Migration risks and countermeasures                                        | The columns are “Risk / Impact / Countermeasure / Detection/decision”. For serious risks, write the role that decides and the time of the decision                                                                                                  |
| Cutover overview (timeline of the day / decision points / rollback policy) | The columns are “Time (relative) / Event / Completion condition / Decision point / Handling on failure”, together with the conditions for invoking the rollback and the recovery policy. Delegate the detailed procedure to `cop-*`                 |
| Post-migration hypercare policy                                            | The monitoring period, team structure, range of the response, contact point, and response target; the handling of the old system (reference period/stop/archive); and the navigation links to `dmd-*`, `mtp-*`, `cop-*`, and `otp-*`                |

## 6. Writing guidance

See the sample declared in `sample` in the frontmatter for the completed example.

### 6.1. Success conditions and acceptance criteria

- **Decision criterion**: Each criterion is tied to what is measured, the measurement method, the evidence, who assesses it, and the handling on failure, and what is measured is made concrete in at least 2 of data type, period, and business scenario.
- **Good example**: “All order and billing data from 2024 onward is compared, with 0 discrepancies in the counts. The evidence is the comparison report of all records, the person responsible for the business assesses it, and on a fail the switchover is postponed”.
- **Bad example**: “GO when the data migration is completed without problems” (what is measured, the tolerance, and the evidence cannot be identified).

### 6.2. Team structure and roles (including the GO decision)

- **Decision criterion**: The division of responsibilities for the migration work and who decides on GO/NO-GO can be read. Do not write the roles that create and approve this document.
- **Good example**: “The person responsible for the business decides on GO/NO-GO from all criteria of the success conditions and the results of the business smoke test. Serious failures are reported to the person responsible for the business immediately”.
- **Bad example**: “The stakeholders discuss and decide” (there is no decision maker or criterion).

### 6.3. Cutover overview (timeline of the day / decision points / rollback policy)

- **Decision criterion**: Each decision point has a completion condition and a handling on failure (one of rollback, postponement, or alternative procedure), and does not contradict the table of the success conditions.
- **Good example**: “T-60 minutes / Load into the new DB and compare / Passes the count and amount criteria of the success conditions / GO3 / Invalidate the loaded data per migration run ID, and continue with the old system”.
- **Bad example**: Line up a work checklist to the minute, without decision points or a handling on failure.

## 7. Prohibited content

| Prohibited content                                                                          | Reason                                                                                                            |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Writing the scope (in scope/out of scope) ambiguously                                       | Because agreement and execution decisions become impossible                                                       |
| Not writing the success conditions and acceptance criteria or who decides on GO             | Because the reference point and the responsibility for the GO decision are lost                                   |
| Omitting the cutover overview (decision points/rollback policy)                             | Because the decisions on the day and the response on failure become unclear                                       |
| Writing the mapping or conversion logic at the table/field level in detail in this document | Because it becomes duplicate maintenance with the lower-level documents and causes inconsistent updates           |
| Writing a work checklist to the minute or a procedure document in full in this document     | Because it intrudes on the responsibilities of the runbook, and people refer to different places during operation |
