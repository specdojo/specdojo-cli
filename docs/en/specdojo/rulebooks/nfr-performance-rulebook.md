---
specdojo:
  id: specdojo:nfr-performance-rulebook
  type: rulebook
  deliverable_type: requirement
  status: draft
  recipe: specdojo:nfr-recipe
  sample: specdojo:nfr-performance-sample
  template: specdojo:nfr-performance-template
  translated_from:
    locale: ja
    source_hash: 5649c776679f0625c956343d54baee117e9fc09668ed286df57cd5ac4537346a
    date: "2027-01-02"
---

# Non-Functional Requirements / Performance Rulebook

This rulebook defines the rules for creating `nfr-performance`, which defines performance (responsiveness, processing capacity, and resource efficiency) among the non-functional requirements. `nfr-performance` is a document for deciding what response time and throughput processing must meet under the load conditions of normal and peak times, and for aligning the assessment criteria of acceptance, testing, and operations monitoring.

## 1. General policy

- Define performance from the viewpoints of response time, throughput, and concurrency.
- State the load conditions (concurrent connections, RPS, amount of data, and hours) and their basis explicitly, so that the measurement can be reproduced.
- Evaluate with percentiles such as P95/P99 in preference to averages.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters to the register; do not restate them in this document or in the deliverables. Handle the formatting and lint of documents in the validation of the repository, and do not include them in “Measurement and verification methods”.

## 2. Position in the documentation

Connect the verification of the NFRs to the “Quality of service” rows of `cbt-contracts` and the tests of those rows, following “Links to related documents” in the [[specdojo:nfr-index-rulebook|Non-Functional Requirements Index Rulebook]].

| Document                                 | Relationship                                                                                        | Navigation link from the body             |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `nfr-index`                              | The entry point to all the NFRs. This document belongs to it as a separate volume through `part_of` | Required                                  |
| `sac-*`                                  | The acceptance criteria of the performance requirements                                             | Required when acceptance criteria are set |
| `cbt-contracts`                          | The index to the quality of service contracts and tests                                             | Required                                  |
| `opd-*`                                  | The monitoring thresholds during operation                                                          | Required                                  |
| `decision` items in the project register | Design decisions that set the criterion values, load conditions, and means of measurement           | Optional                                  |

- When you change a criterion value or load condition, revise the acceptance criteria in `sac-*`, the relevant rows of `cbt-contracts` and the load conditions of their tests, and the monitoring thresholds in `opd-*`.

## 3. File naming and IDs

- Make the location `docs/ja/product/060-non-functional-requirements/nfr-performance.md`, following the [[specdojo:docs-structure-guide|Documentation Structure Guide]].
- Make the document ID `nfr-performance`. Because it is a product document, do not add a namespace.
- Make requirement IDs `nfr-perf-<sequence number>` (e.g. `nfr-perf-001`). Leave the numbers of retired or merged requirement IDs as gaps, and do not reuse them.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                               | Required | Description                                                                                                                                                                                                                                |
| ---------- | ----------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `type`     | `requirement`                       | Yes      | Shows that it is a requirement deliverable                                                                                                                                                                                                 |
| `rulebook` | `specdojo:nfr-performance-rulebook` | Yes      | Declares the ID of this rulebook                                                                                                                                                                                                           |
| `part_of`  | `[nfr-index]` (array)               | Optional | Shows in an array the entry point to which it belongs as a separate volume                                                                                                                                                                 |
| `based_on` | Basis documents                     | Optional | List the documents used as the basis for the peak conditions (such as sales results, promotion plans, and business flows). Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

Place the following sections in `nfr-performance` in this fixed order. Use the numbers and section names as they are for the headings.

| Order | Section                                  | Required    | Content                                                                                                                |
| ----- | ---------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------- |
| 1     | Overview (target and purpose)            | Yes         | The target processing, and the business impact when it is delayed                                                      |
| 2     | Scope of application and load conditions | Yes         | The load conditions of normal and peak times and their basis, and the handling of external dependencies                |
| 3     | List of performance requirements         | Yes         | The requirement ID, content, indicator, criterion, and notes                                                           |
| 4     | Measurement and verification methods     | Yes         | The measurement method, measurement environment, measurement conditions, and assessment timing for each requirement ID |
| 5     | Links to related documents               | Yes         | The navigation links to the documents in “Position in the documentation”                                               |
| 6     | Unresolved matters                       | Conditional | Place it only when there are undetermined load conditions, criterion values, or means of measurement                   |

## 6. Writing guidance

Each subsection corresponds to the section of the same name in “Content requirements”.

### 6.1. Overview (target and purpose)

- Write the target processing for which performance is defined, and the business impact that occurs when it is delayed.

Decision criterion: The reason for the strictness of the criterion values can be explained from the business impact.

- Good example: “If the checkout finalization is delayed, the wait at the cash register grows at the busy time in the evening, so the checkout finalization API is the target.”
- Bad example: “Make the system run fast.” (there is no target processing or business impact)

### 6.2. Scope of application and load conditions

- Separate normal and peak times, and write the concurrent connections, RPS (requests processed per second), amount of data, and hours of each.
- Show the basis of the peak conditions (the results and plans listed in `based_on`). Add `_ASSUMPTION_` to values without a basis. For how to add who decides and when, follow “Context markers” in the [[specdojo:document-metadata-standard|Document Metadata Standard]].
- Write whether delays of external dependencies (such as payment services) are included in the requirements or separated from them.

Decision criterion: The load conditions and their basis can be checked later, and the measurement can be repeated under the same conditions.

- Good example: “The peak time is 16:00 to 18:00, with 50 concurrent connections and 100 RPS. The basis is the maximum value in last year's sales results. The response time of the payment service is excluded from the measurement.”
- Bad example: “The load is high at the peak time.” (there are no conditions or basis)

### 6.3. List of performance requirements

- Describe them in a table (`Requirement ID` / `Content` / `Indicator` / `Criterion` / `Notes`).
- Examples of indicators are P95, P99, RPS, and the completion time of a batch. Add a unit and a direction of comparison (or more / within) to `Criterion`.
- Write the load condition to apply (normal or peak time) in `Notes`.

Decision criterion: Pass / fail can be judged unambiguously from the criterion alone.

- Good example: “`nfr-perf-002` / Checkout finalization API / Response time (P95) / Within 800 ms / Peak time”
- Bad example: “Checkout / Response / Fast” (there is no indicator, unit, or load condition)

### 6.4. Measurement and verification methods

- With the same `Requirement ID` column as “List of performance requirements”, put the measurement method, assessment timing, and pass criterion in a table, in a form that can be judged with both load tests and operations monitoring.
- Write the measurement environment (whether it is equivalent to production, and whether external dependencies are stubbed), and the measurement time and number of trials.
- For the pass criterion, refer to the criterion in “List of performance requirements”, and do not restate the criterion value.

Decision criterion: When the measurement is repeated in the same environment and under the same conditions, the assessment is the same.

- Good example: “`nfr-perf-002`: In an environment equivalent to production, payment is stubbed, the peak load is applied 3 times for 30 minutes each, and P95 is measured. It is judged in the test before release.”
- Bad example: “Check it with a load test.” (there is no environment, measurement time, or number of trials)

### 6.5. Links to related documents

- Place navigation links to the documents in the table of “Position in the documentation”, and also follow that table for whether they are required or optional. For documents that have not been created, put a placeholder in backticks.

### 6.6. Unresolved matters

- Do not settle undetermined items by guessing; add `_UNDECIDED_`, and write the open question and its impact (the interim handling, and the requirement IDs to correct when it is decided). Do not add the columns of a management ledger (category, owner, and decision timing); write who decides and when in “Interim handling” or in the sentence before the table. A marker in the list of requirements does not need them again when the same requirement ID is listed here.
- Good example: “`_UNDECIDED_`: The number of concurrent connections at the peak time (the scale of the promotion is undetermined). For the time being, test with 5 times that of normal times, and when it is decided, revise the criterion of `nfr-perf-002`. Decided by: `PO`; decided when: the promotion plan is approved.”
- Bad example: Writing an undetermined peak condition as a determined criterion while it is still a guessed value.

## 7. Prohibited content

| Prohibited content                               | Reason                                                    |
| ------------------------------------------------ | --------------------------------------------------------- |
| Writing only a threshold without load conditions | Because it cannot be reproduced                           |
| Evaluating with only the average                 | Because the performance that users perceive is overlooked |
| Writing a numeric value without a unit           | Because it cannot be judged                               |
