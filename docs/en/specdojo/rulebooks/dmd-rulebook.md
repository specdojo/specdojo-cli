---
specdojo:
  id: specdojo:dmd-rulebook
  type: rulebook
  deliverable_type: data
  status: draft
  recipe: specdojo:dmd-recipe
  sample:
    - specdojo:dmd-sample
    - specdojo:kinuya-accounting-dmd-opening-balance-sample
  template: specdojo:dmd-template
  translated_from:
    locale: ja
    source_hash: 2047762db25b023fdf113baa5ca280f4436e33dcd1797c0f6117e8d4608dacdf
    date: "2026-12-28"
---

# Data Migration Design Rulebook

This document defines the criteria for defining, in a data migration design by target (`dmd-<term>`), the migration of data from old to new so that it is reproducible, and for confirming its accuracy and completeness.

## 1. General policy

- **Purpose and unit**: Make `dmd-<term>` the individual SSOT for each data area (e.g. orders, billing, inventory) or each data set.
- **Division with the higher level**: `dmd-index` is authoritative for the handling of the extraction method, the `run_id` conventions, idempotency, and the types of verification; write only the values specific to the target in `dmd-<term>`. In a migration for which `dmd-index` is not created, write these in `dmd-<term>` as well.
- **Reproducibility**: Write “what is moved, from where, to where, and under which conditions” and the conversion and exclusion rules in a form that gives the same result even when executed again, and make it possible to judge pass or fail of the verification with pass criteria (difference of 0 / tolerance ε).
- **Common operation**: Follow the member definitions of the adopting project for role assignment, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for promotion of `status` and approval, revision and retirement, and carrying over unresolved matters to the register. Do not restate them in this document or in the deliverable. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the verification of the migration.

## 2. Position in the documentation

- `mip-index`: SSOT for the agreement and decisions on the migration (including the success conditions and the skeleton of the cutover)
- `dmd-index`: Entry point of the data migration (common policy, `run_id` conventions, and common verification policy)
- **`dmd-<term>`: Detailed design of the data migration by target (mapping / conversion / verification)**
- `mtp-index` / `mtp-<term>`: Rehearsal plan and verification design (viewpoints / procedure / evidence)
- `cop-index` / `cop-<term>`: Detailed procedure for execution on the day (Runbook)
- `otp-index` / `otp-<term>`: Details of the switch of operations (monitoring settings / operations procedures / contact points)

Write the procedures and exceptions of the migration in separate documents as follows. A migration is performed only once, so do not create a business process specification (`bps-*`).

- **`dmd-<term>`**: How to enter the data, and how to correct the exceptions that occur on the way (such as incomplete input and comparisons that do not match) and the conditions for resuming
- **`mip-index`**: The decisions on starting and on the switch, and the invocation conditions and decision makers of the exceptions that change how the business proceeds (postponement, rollback, and alternative procedures)

When you change the mapping, conversions, exclusions, or migration procedure, revise the verification viewpoints in `mtp-<term>` and the procedure on the day in `cop-<term>`.

## 3. File naming and IDs

- **Filename**: Make it `dmd-<term>.md`. Use a lowercase kebab-case noun phrase describing the target for `<term>` (e.g. `order-data`). If the glossary contains the same concept, follow its terminology.
- **Document ID**: Make it `dmd-<term>` for a deliverable of the product specifications, and `<project-id>:dmd-<term>` for a deliverable specific to a project, and match it with the declaration in the deliverable catalog.
- **Document title (H1)**: Make it `# Data Migration Design: <target name>`; the target name may be in Japanese (in a document in another language, follow [[specdojo:document-metadata-standard|Document language and substitutions]]).

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                         | Required | Description                                                                                                                                                                                                                                                                                             |
| ---------- | ----------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `data`                        | Yes      | Represents a data migration design                                                                                                                                                                                                                                                                      |
| `rulebook` | `specdojo:dmd-rulebook`       | Yes      | Declares the ID of this rulebook                                                                                                                                                                                                                                                                        |
| `based_on` | IDs of preceding deliverables | Optional | List only the IDs of deliverables that have been created and were used directly for the migration decisions (e.g. `mip-index` / `br-*` / `nfr-*`, and `pjr-*` tickets in the register). Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

In the body, place all of the following headings in a fixed order as required, and write each heading as `## <number>. <heading>` with the wording in the table as is (replace `<term>` with the target term).

| Number | Heading                                                                          |
| ------ | -------------------------------------------------------------------------------- |
| 1      | Overview (`<term>`)                                                              |
| 2      | Target data details (tables / period / extraction conditions / estimated counts) |
| 3      | Data mapping                                                                     |
| 4      | Conversion rules                                                                 |
| 5      | Exclusion rules                                                                  |
| 6      | Migration procedure (manual / batch / tool)                                      |
| 7      | Performance / time estimates                                                     |
| 8      | Logs / re-executability                                                          |
| 9      | Verification method (count comparison / sample comparison / key values)          |
| 10     | Related documents                                                                |

## 6. Writing guidance

Refer to the sample declared in `sample` of the frontmatter for the whole picture of a completed example.

### 6.1. Overview (`<term>`)

- Show in 1 to 3 lines what the target data is and which range of the migration is covered
- State briefly the premises it depends on (the migration method, migration period, and higher-level success conditions)

### 6.2. Target data details (tables / period / extraction conditions / estimated counts)

- State explicitly the target tables / collections, the migration period / extraction conditions, and the extraction method and increment basis
- Show the estimated counts at a level of detail at which the basis of the estimate is clear
- If the estimated counts or the increment basis are undetermined, do not write guessed values; mark them explicitly as `_UNDECIDED_`, and carry them over as unresolved matters
- **Good example**: “orders / 2024-01-01 and later / incremental / `updated_at` / about 2,300,000 (estimated from the results of fiscal 2025)”.
- **Bad example**: “The whole set of order data / whole period / about 2 million records” (the target tables, the increment basis, and the basis of the count are unclear).

Recommended format (table):

| Target | Period / extraction conditions | Method (full / incremental) | Increment basis (column / key / reference time) | Estimated count | Notes |
| ------ | ------------------------------ | --------------------------- | ----------------------------------------------- | --------------- | ----- |

### 6.3. Data mapping

- Show the old → new correspondence clearly, and describe one-to-many / many-to-one relationships together with the conversion rules
- State explicitly the handling of primary keys / referential integrity (equivalent to FKs): keep / renumber / conversion table, and the premises of the loading order

Recommended format (table):

| Old data | New data | Conversion / additional information |
| -------- | -------- | ----------------------------------- |

### 6.4. Conversion rules

- List the conversion rules (such as normalization, code conversion, rounding, and character type conversion)
- When there is a basis for the conversion (a reference table / specification ID), link to it

### 6.5. Exclusion rules

- List the conditions under which data is not migrated and the reasons for exclusion (such as not needed for the business, expired, and poor quality)
- Add the impact of the exclusion (reference only / no impact on the business / an alternative means exists) as necessary

### 6.6. Migration procedure (manual / batch / tool)

- For each step, show the condition for starting it and the handling when it cannot proceed (the step to return to after correction, or the decision point of `mip-index` to follow)
- Describe the steps so that the execution order and dependencies, the inputs and outputs (format / location), and the unit of execution (job name / command / tool name) are clear (the details may be links)

Recommended format (table):

| Step | Content | Input | Output | Unit of execution (job / command) | Notes |
| ---- | ------- | ----- | ------ | --------------------------------- | ----- |

### 6.7. Performance / time estimates

- Show the estimate of the time required and its premises (the counts, degree of parallelism, and throughput), and the value of the target time if there is one. Do not fill in undetermined values with guesses; mark them explicitly as `_UNDECIDED_`
- When a bottleneck is expected, you may write provisional measures (parallelization / splitting / migrating part in advance) as a policy

### 6.8. Logs / re-executability

- Show where the execution logs are saved and the identification key (e.g. `run_id`), and the conditions for re-execution (the range that can be loaded again)
- State explicitly the method of idempotency (e.g. `upsert` / `isolation by run_id` / `truncate before reloading` / `applying differences`)

Recommended format (table):

| Item                             | Policy                                                                     |
| -------------------------------- | -------------------------------------------------------------------------- |
| Identification key               | `run_id`                                                                   |
| Where logs are saved             | (e.g. S3 / log platform / DB)                                              |
| Method of idempotency            | `upsert` / `isolation by run_id` / …                                       |
| Whether re-execution is possible | (e.g. not possible with the same `run_id`, possible with another `run_id`) |
| Invalidation of data             | (e.g. isolation / flag by `run_id`)                                        |

### 6.9. Verification method (count comparison / sample comparison / key values)

- Show the methods and evidence of the count comparison, sample comparison, and key value comparison. Limit the evidence to a reference to its storage location
- State explicitly whether the pass criterion is “difference of 0” or “tolerance (ε)”, with a one-line reason
- When you adopt a tolerance ε, write the value and unit of ε (count, rate, or amount) and what is compared, so that pass or fail can be judged mechanically. Because ε is a decision on acceptance, show where the agreement is recorded (the success conditions in `mip-index` or a `decision` item in the project register)
- Define the procedure for checking the comparison results and the way of taking evidence in `mtp-<term>`, and write what is compared and the pass criteria in this document. When you do not create `mtp-*`, follow “Conditions for not creating a verification plan”
- **Good example**: “Key value comparison / total sales by period / comparison of old / new aggregated values / tolerance ε = less than 1 yen (difference from rounding, agreed on in the success conditions of `mip-index`) / comparison report (stored in the migration log platform by `run_id`)”.
- **Bad example**: “Check the sales with samples, and accept if they roughly match” (what is compared, the value of ε, and the evidence are unclear).

Recommended format (table):

| Type of verification | Verification item | Method | Pass criterion (difference of 0 / tolerance ε) | Evidence |
| -------------------- | ----------------- | ------ | ---------------------------------------------- | -------- |

#### 6.9.1. Conditions for not creating a verification plan

In a migration that meets all of the following, you may finish with the comparison in this section, without creating `mtp-index` / `mtp-<term>`.

- After loading, a person can compare all the migrated values with the migration source
- When the comparison does not match, the data can be entered again without exceeding the allowable downtime
- What is not known without trying in advance (such as whether entering the data again replaces the previous values) can be checked in a step before the production values are entered

In this case, also write in this section when and by whom the comparison is done, who decides pass or fail, the step to return to when it does not match, and how the evidence is left.

### 6.10. Related documents

- Always write a navigation link to `dmd-index` (the entry point SSOT), and list the basis of the migration decisions (such as `mip-index`) and the `mtp-<term>` that covers the verification
- When you do not create `dmd-index` or `mtp-<term>`, write that it is not created and the reason, instead of the navigation link

### 6.11. How to write the fields in a migration by manual entry

Even in a migration in which a person enters the values of a paper notebook or a screen, do not omit the sections or the columns of the tables. Interpret the fields that presuppose tables or jobs as follows.

| Field                                          | How to write it                                                                                                                                                                   |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Target (table)                                 | Write the set of values to move so that the notebook or document of the migration source is clear (e.g. the balance of an ordinary deposit; the migration source is the bankbook) |
| Method and increment basis                     | If everything is entered at one time, use “Full”, and make the increment basis “None” with the reason (e.g. it is a paper notebook and has no update date and time)               |
| Estimated count                                | The number of values to enter, and what they were counted from                                                                                                                    |
| Unit of execution (job / command)              | “Manual”, with the person who does it and when                                                                                                                                    |
| Premises of the time required                  | The time per record and the count, instead of the degree of parallelism and the throughput                                                                                        |
| Identification key (`run_id`)                  | A name that distinguishes the round of entry (e.g. `opening-2027-01`). If `dmd-index` has conventions, follow them                                                                |
| Where logs are saved                           | The location of the record that keeps, for each round, the values of the migration source, the values entered, and the results of the comparison                                  |
| Method of idempotency and invalidation of data | How to enter the data again (e.g. overwrite, or cancel and then enter) and the handling of the record of an incorrect round (e.g. leave “Invalid” and the reason)                 |

## 7. Prohibited content

| Prohibited content                                                                                                   | Reason                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Writing the range of the target data (period / extraction conditions / count / method) ambiguously                   | Reproducibility and quality cannot be ensured                                                                                      |
| Leaving the conversion rules or exclusion rules unwritten                                                            | The migration result cannot be reproduced, and unintended omissions occur                                                          |
| Writing the means of the migration procedure (manual / batch / tool) or the inputs and outputs ambiguously           | The execution plan cannot be determined                                                                                            |
| Writing the verification method without a pass criterion, such as “check”                                            | Pass or fail cannot be judged                                                                                                      |
| Pasting implementation code of a migration tool or lengthy SQL into the body                                         | Diff management breaks down and causes inconsistent updates (use reference links instead)                                          |
| Writing a common policy that contradicts `dmd-index` (run_id / idempotency / type of verification)                   | The decision criteria split between documents                                                                                      |
| Including the running of formatting or lint of documents in the verification method of the migration                 | The validation of the repository and the comparison of the migration results are mixed, and the judgment of pass or fail is buried |
| Placing values of actual records, personal information, or connection information in the body or the evidence fields | Information leaks when the document is published or distributed (limit the evidence to a reference to its storage location)        |
