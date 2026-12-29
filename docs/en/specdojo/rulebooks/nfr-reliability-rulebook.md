---
specdojo:
  id: specdojo:nfr-reliability-rulebook
  type: rulebook
  deliverable_type: requirement
  status: draft
  recipe: specdojo:nfr-recipe
  sample: specdojo:nfr-reliability-sample
  template: specdojo:nfr-reliability-template
  translated_from:
    locale: ja
    source_hash: b0b4a71e9fe6d4f1f11580b483621c0fc667ee86d3b295a069ca7d4ee56c8aa3
    date: "2026-12-29"
---

# Non-Functional Requirements / Reliability Rulebook

This rulebook defines the rules for creating `nfr-reliability`, which defines reliability (suppressing the occurrence of failures, preventing malfunctions, and automatic recovery) among the non-functional requirements. Reliability covers “how well failures are kept from occurring, and whether the system can recover automatically even when they occur”; write how much downtime is allowed and by when to recover in availability (`nfr-availability`).

## 1. General policy

- State the target, condition, indicator, and criterion of each requirement explicitly, and make it possible to judge pass or fail.
- Write quality criteria to be met as a result, not design or implementation procedures.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters to the register; do not restate them in this document or in the deliverables. Handle the formatting and lint of documents in the validation of the repository, and do not include them in “Measurement and verification methods”.

## 2. Position in the documentation

Connect the verification of the NFRs to the “Quality of service” rows of `cbt-contracts` and the tests of those rows, following “Links to related documents” in the [[specdojo:nfr-index-rulebook|Non-Functional Requirements Index Rulebook]].

This is a document used for the criterion values of reliability and for decisions on failures, and it connects to the following documents.

| Document                                 | Relationship                                                                                                                                                               | Navigation link from the body             |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `nfr-index`                              | The entry point to all the NFRs. This document belongs to it as a separate volume through `part_of`                                                                        | Required                                  |
| `nfr-availability`                       | The authoritative source for allowable stops and RTO/RPO. When you change the recovery objectives of failures that automatic recovery cannot handle, revise both documents | Required                                  |
| `sac-*`                                  | The acceptance criteria of the reliability requirements                                                                                                                    | Required when acceptance criteria are set |
| `cbt-contracts`                          | The index to the quality of service contracts and tests                                                                                                                    | Required                                  |
| `opd-*` / `opr-*`                        | The operations policy and procedures at a failure                                                                                                                          | Required                                  |
| `decision` items in the project register | Design decisions on the criterion values and exclusion conditions                                                                                                          | Optional                                  |

## 3. File naming and IDs

- Make the location `docs/ja/product/060-non-functional-requirements/nfr-reliability.md`, following the [[specdojo:docs-structure-guide|Documentation Structure Guide]].
- Make the document ID `nfr-reliability`. Because it is a product document, do not add a namespace.
- Make requirement IDs `nfr-rel-<sequence number>` (e.g. `nfr-rel-001`). Leave the numbers of retired or merged requirement IDs as gaps, and do not reuse them.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                               | Required | Description                                                                                                                                                                                      |
| ---------- | ----------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `type`     | `requirement`                       | Yes      | Shows that it is a requirement deliverable                                                                                                                                                       |
| `rulebook` | `specdojo:nfr-reliability-rulebook` | Yes      | Declares the ID of this rulebook                                                                                                                                                                 |
| `part_of`  | `[nfr-index]` (array)               | Optional | Shows in an array the entry point to which it belongs as a separate volume                                                                                                                       |
| `based_on` | Basis documents                     | Optional | List documents that show the failure history and the importance of the business. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

Place the following heading structure in `nfr-reliability` in this **fixed order**. Use the numbers and headings as they are for the headings of the generated body.

| No. | Heading                              | Required |
| --- | ------------------------------------ | -------- |
| 1   | Overview (target and purpose)        | Yes      |
| 2   | Scope of application and premises    | Yes      |
| 3   | List of reliability requirements     | Yes      |
| 4   | Measurement and verification methods | Yes      |
| 5   | Links to related documents           | Yes      |

## 6. Writing guidance

### 6.1. Overview (target and purpose)

- Write the target business operations, the business impact when a failure occurs, and the purpose of the reliability requirements. Judge by whether the basis of the criterion values can be traced from the business impact.
- Good example: “If the checkout processing at the cash register fails, customers are kept waiting and sales are lost, so failures of the checkout processing are kept low”.
- Bad example: “Operate the system stably” (the target business operations and impact are unclear).

### 6.2. Scope of application and premises

- Write the target system, the target hours, and the exclusion conditions (such as planned stops).

### 6.3. List of reliability requirements

- Make the columns of the table `Requirement ID` / `Content` / `Indicator` / `Criterion` / `Notes`.
- Examples of indicators are the failure rate (the percentage of failed processing and abnormal terminations), MTBF (mean time between failures), and the processing success rate including retries.
- For indicators of percentages, define the numerator and denominator (the target processing and the aggregation period), and judge by whether pass/fail can be judged unambiguously from the criterion alone.
- Good example: “Failure rate = number of failed checkout processings ÷ total number of checkout processings (monthly), 0.1% or less”.
- Bad example: “Failure rate, monthly, 0.1% or less” (the denominator is unclear), and “Retry up to 3 times” (it is a setting value of the implementation, not a quality criterion).

### 6.4. Measurement and verification methods

- For each requirement ID, write with which of monitoring, tests, and reviews it is judged, when, and by which Role code. Make who judges the Role code of a person, and do not make an agent the one who judges.
- Judge at least 1 requirement with a test, and show the corresponding row of `cbt-contracts` and the location of the test (when acceptance criteria are set, also show the `sac-*`).
- Write where to record it when a criterion is not met or a serious failure occurs (such as an issue or a register ticket), and the triggers for revising the requirements and criteria.

### 6.5. Links to related documents

- Place navigation links to the documents in the table of “Position in the documentation”, and also follow that table for whether they are required or optional.

## 7. Prohibited content

| Prohibited content                                                                                          | Reason                                                              |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Writing only “it operates stably” without a criterion                                                       | Because pass or fail cannot be judged                               |
| Writing a setting value of the implementation, such as the number of retries, as a requirement or criterion | Because it depends on the implementation and becomes unmaintainable |
| Defining allowable stops or RTO/RPO in this document                                                        | Because it becomes duplicate maintenance with `nfr-availability`    |
| Omitting the verification method                                                                            | Because the requirements are not put into operation                 |
