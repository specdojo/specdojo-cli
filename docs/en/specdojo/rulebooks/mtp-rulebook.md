---
specdojo:
  id: specdojo:mtp-rulebook
  type: rulebook
  deliverable_type: test
  status: draft
  recipe: specdojo:mtp-recipe
  sample: specdojo:mtp-sample
  template: specdojo:mtp-template
  translated_from:
    locale: ja
    source_hash: dc64fac684a546b4e9ddb08a9c188a1ee0e9f1a66971b040b197012ba42fd233
    date: "2026-12-28"
---

# Migration Test Plan Rulebook

The migration test plan (`mtp-index` / `mtp-<term>`) is a document for checking the validity of the migration procedure and its results in advance with rehearsals, and for collecting the basis for deciding GO/NO-GO. This rulebook defines the criteria for creating it.

## 1. General policy

- **Level of description**: Write the number of rehearsals, dates, viewpoints, pass/fail criteria, handling of discrepancies, and report items at a level of detail at which the rehearsal can be reproduced, and at which pass or fail and GO, conditional GO, or NO-GO can be decided from the results.
- **Whole plan and separate volumes**: As a rule, put the overall plan together in `mtp-index`. Add an `mtp-<term>` only when there is a division into waves or a demarcation of responsibilities, or the target is highly independent; `mtp-index` is authoritative for the common policy, the overall schedule, the pass/fail criteria, and the GO/NO-GO decision process.
- **Separation of results and management records**: Record the results of the rehearsal where “Result report format” says they are reported, and do not add them to this document. Define the conditions for copying to the management records in “Handling of discrepancies (accept / correct / rerun)”.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Define in “Position in the documentation” which documents' changes this document specifically must follow.

## 2. Position in the documentation

| Deliverable               | Relationship with `mtp-index`                                                                                           | What to revise in the MTP when it changes                                                          |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `mip-index`               | Takes the success conditions, allowable downtime, and decision points from it                                           | Pass/fail criteria, GO/NO-GO decision process                                                      |
| `dmd-index`, `dmd-<term>` | Takes the mapping, conversion, and verification (counts / key values / tolerances) from them                            | Verification viewpoints, tolerances in the pass/fail criteria, test environment / data preparation |
| `cop-index`, `cop-<term>` | Takes the procedure and decision points of the day from them as what the rehearsal checks                               | Number of rehearsals and schedule, decision points in the verification viewpoints                  |
| `otp-index`, `otp-<term>` | Passes the check of monitoring and contact points after the switchover of operations to the viewpoints of the rehearsal | Verification viewpoints (business scenarios)                                                       |

- When a deliverable in the table above changes, QE checks what to revise in the same row, and corrects the affected sections. PM files the revision work as a register ticket and tracks it.
- When you change the pass/fail criteria or decision points of this document, check in the same ticket that they do not contradict the decision conditions of `cop-*` and the success conditions of `mip-index`.

## 3. File naming and IDs

- Make the local part of the `id` `mtp-index` or `mtp-<term>` (kebab-case, e.g. `mtp-cutover-rehearsal`), and make it match the declaration in the deliverable catalog.
- `mtp-index.md` / `mtp-<term>.md` is recommended for the filename. The `id` and the filename are independent, and the filename may be changed as long as it is unique within the project.
- Use a lowercase kebab-case noun phrase describing the target for `<term>`. If the glossary contains the same concept, follow its terminology. The display name in the H1 may be in Japanese.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                          | Required | Description                                                                                                                     |
| ---------- | -------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `test`                                                         | Yes      | Shows that it is a migration test plan                                                                                          |
| `rulebook` | `specdojo:mtp-rulebook`                                        | Yes      | Declares the ID of this rulebook                                                                                                |
| `based_on` | Created deliverables used directly for the migration decisions | Optional | List only those used directly. When the deliverable catalog has `depends_on`, limit them to those within its transitive closure |

Do not place a `title`. After editing, compare the frontmatter with the declaration of the rulebook and check the notation of the body, using the checks in the `Validation` section of the [[specdojo:document-metadata-standard|Document Metadata Standard]]. Both pass with exit code 0; correct errors to match the declared values and rules shown.

## 5. Content requirements

Place the following nine sections in `mtp-index` / `mtp-<term>` in this order; all of them are required.

| Section                                                             | Content and acceptance criteria                                                                                                                                                                                              |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview (`index` / `<term>`)                                       | Shows in one to three lines what is migrated, and what is checked in advance with the rehearsal. In `mtp-<term>`, write what the target includes and does not include                                                        |
| Number of rehearsals and schedule                                   | The columns are “Round / Planned date / Purpose / Completion condition”. In `mtp-<term>`, write the relationship with the overall schedule (order of waves and premises)                                                     |
| Test environment / data preparation                                 | The environment and its prerequisite settings, the data set ID, the initialization and cleanup, the Role code of the owner of the data preparation, and the reference to the procedure                                       |
| Verification viewpoints (counts / differences / business scenarios) | The columns are “Viewpoint / Method / Expected value”. Include the count comparison, the detection of differences, and the business scenarios, and make the tolerances match the values in `dmd-*`                           |
| Pass/fail criteria                                                  | The columns are “Item / Criterion / Judged by”. Include the allowable downtime, the tolerance of differences, and serious failures, and write who judges as a Role code                                                      |
| Handling of discrepancies (accept / correct / rerun)                | The handling for each of within the tolerance, over the tolerance, and serious failure; the upper limit of reruns (number of times and deadline) and who judges it; and the conditions for copying to the management records |
| Result report format                                                | The columns are “Item / What to write”. Include the date and time, results, discrepancies, time required, evidence, and the GO/NO-GO proposal and unresolved matters, and write where they are reported                      |
| GO/NO-GO decision process                                           | Who decides, the evidence referred to, and the conditions for deciding GO, conditional GO, and NO-GO. In `mtp-<term>`, write it only when there are specific decision points; otherwise, refer to the main document          |
| Related documents                                                   | `mtp-index` has navigation links to each `mtp-<term>`, and `mtp-<term>` has one to `mtp-index`. If there are no separate volumes, write `(this document only)`                                                               |

## 6. Writing guidance

See the sample declared in `sample` in the frontmatter for the completed example. When a required value is undetermined, do not leave it blank or settle for wording such as “if possible”; write the open question and when it is decided with `_UNDECIDED_:`.

### 6.1. Pass/fail criteria

- **Decision criterion**: Each item has a criterion value that can be measured, and who judges is written as a Role code in the member definitions of the adopting project. The tolerances are the same values as in “Verification viewpoints”.
- **Good example**: “Discrepancy in the counts / 0 records / QE”, “Time required / Within the allowable downtime in `mip-index` (60 minutes) / OPS”, and “Serious failures / 0 / PO”.
- **Bad example**: “The data roughly matches / Business manager” (there is no criterion value, and who judges is not a Role code).

### 6.2. Handling of discrepancies (accept / correct / rerun)

- **Decision criterion**: Each category has its handling and who judges it, and the upper limit of reruns is written as a number of times and a deadline. By the result report of the rehearsal, the person who judges copies discrepancies over the tolerance and discrepancies whose cause is unresolved to `issue` items in the project register, and the decisions on reruns and on the NO-GO proposal to `decision` items.
- **Good example**: “Over the tolerance: Correct the cause, and rerun once at most, by 3 days before production. QE decides, and copies the discrepancy and its cause to an `issue` item in the project register and the decision on the rerun to a `decision` item”.
- **Bad example**: “If there is a discrepancy, rerun as necessary” (there is no upper limit, person who judges, or place it is copied to).

### 6.3. Result report format and GO/NO-GO decision process

- **Decision criterion**: The report items correspond to the evidence referred to in the GO/NO-GO decision, and the conditions for choosing GO, conditional GO, or NO-GO and who decides can be read from the text. For unresolved matters, the open question and its impact on the migration decision are written.
- **Good example**: “QE gathers the result report, the list of discrepancies, and the time required, and PO decides. GO if all criteria are passed; conditional GO if minor discrepancies remain and there is a workaround; NO-GO (postponement) if there is a serious failure or the upper limit of reruns is exceeded”.
- **Bad example**: “The people concerned decide after seeing the results” (there is no evidence, condition, or person who decides).

### 6.4. Separate volumes (`mtp-<term>`)

- **Decision criterion**: A separate volume contains only the viewpoints, decision points, and handling of discrepancies specific to its target, and refers to `mtp-index` for the common pass/fail criteria and decision process.
- **Good example**: “Follow `mtp-index` for the common criteria. This document adds to the decision points that all items of the smoke test after the switchover of connections succeed”.
- **Bad example**: Restating in a separate volume a tolerance that differs from `mtp-index`.

## 7. Prohibited content

| Prohibited content                                                                                              | Reason                                                                                   |
| --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Writing the number of rehearsals or the dates ambiguously                                                       | Because the execution plan becomes unclear                                               |
| Writing pass/fail criteria without a criterion value, or writing who judges as something other than a Role code | Because GO/NO-GO cannot be decided and who judges cannot be identified                   |
| Leaving the handling of discrepancies or the upper limit of reruns undefined                                    | Because decisions on reruns become inconsistent                                          |
| Adding the results of the rehearsal to this document                                                            | Because the plan and the records of the results get mixed, and tracing becomes difficult |
| Duplicating the common policy in `mtp-<term>` and making it contradict `mtp-index`                              | Because the SSOT breaks down, and the basis for decisions is scattered                   |
