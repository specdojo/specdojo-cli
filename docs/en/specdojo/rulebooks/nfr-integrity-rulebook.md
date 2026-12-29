---
specdojo:
  id: specdojo:nfr-integrity-rulebook
  type: rulebook
  deliverable_type: requirement
  status: draft
  recipe: specdojo:nfr-recipe
  sample: specdojo:nfr-integrity-sample
  template: specdojo:nfr-integrity-template
  translated_from:
    locale: ja
    source_hash: dbd827f58c9929afbce40aa5e0df418a5872ad506fe080655a4612db0a9842bd
    date: "2026-12-29"
---

# Non-Functional Requirements / Integrity Rulebook

This rulebook defines the rules for creating `nfr-integrity`, which defines integrity (the accuracy and consistency of business data, the detection of tampering, and the traceability of the change history) among the non-functional requirements.

## 1. General policy

- State the target data, consistency boundary, indicator, and criterion of each requirement explicitly, and make it possible to judge pass or fail.
- Write quality criteria to be met as a result, which do not allow missing or inconsistent records that are important for the business.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters to the register; do not restate them in this document or in the deliverables. Handle the formatting and lint of documents in the validation of the repository, and do not include them in “Measurement and verification methods”.

## 2. Position in the documentation

Connect the verification of the NFRs to the “Quality of service” rows of `cbt-contracts` and the tests of those rows, following “Links to related documents” in the [[specdojo:nfr-index-rulebook|Non-Functional Requirements Index Rulebook]].

This is a document used for the criterion values of integrity and for decisions on data inconsistency and tampering, and it connects to the following documents.

| Document                                 | Relationship                                                                                                                                                                                               | Navigation link from the body             |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `nfr-index`                              | The entry point to all the NFRs. This document belongs to it as a separate volume through `part_of`                                                                                                        | Required                                  |
| `nfr-security-safety`                    | The authoritative source for authentication, authorization, and access audits. The permission control that prevents tampering is written there, and the detection of tampering is written in this document | Required                                  |
| `sac-*`                                  | The acceptance criteria of the integrity requirements                                                                                                                                                      | Required when acceptance criteria are set |
| `cbt-contracts`                          | The index to the quality of service contracts and tests                                                                                                                                                    | Required                                  |
| `opd-*` / `opr-*`                        | The operations policy and procedures for the consistency check and the storage of the audit trail                                                                                                          | Required                                  |
| `decision` items in the project register | Design decisions on the criterion values and exclusion conditions                                                                                                                                          | Optional                                  |

## 3. File naming and IDs

- Make the location `docs/ja/product/060-non-functional-requirements/nfr-integrity.md`, following the [[specdojo:docs-structure-guide|Documentation Structure Guide]].
- Make the document ID `nfr-integrity`. Because it is a product document, do not add a namespace.
- Make requirement IDs `nfr-int-<sequence number>` (e.g. `nfr-int-001`). Leave the numbers of retired or merged requirement IDs as gaps, and do not reuse them.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                             | Required | Description                                                                                                                                                                                                                                                                  |
| ---------- | --------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `requirement`                     | Yes      | Shows that it is a requirement deliverable                                                                                                                                                                                                                                   |
| `rulebook` | `specdojo:nfr-integrity-rulebook` | Yes      | Declares the ID of this rulebook                                                                                                                                                                                                                                             |
| `part_of`  | `[nfr-index]` (array)             | Optional | Shows in an array the entry point to which it belongs as a separate volume                                                                                                                                                                                                   |
| `based_on` | Basis documents                   | Optional | List documents that show the laws, audit standards, and business regulations that are the basis for matters such as the retention period of the audit trail. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

Place the following heading structure in `nfr-integrity` in this **fixed order**. Use the numbers and headings as they are for the headings of the generated body.

| No. | Heading                              | Required |
| --- | ------------------------------------ | -------- |
| 1   | Overview (target and purpose)        | Yes      |
| 2   | Scope of application and premises    | Yes      |
| 3   | List of integrity requirements       | Yes      |
| 4   | Measurement and verification methods | Yes      |
| 5   | Links to related documents           | Yes      |

## 6. Writing guidance

### 6.1. Overview (target and purpose)

- Write the business data whose accuracy is ensured, the business impact when integrity is lost, and the criterion by which they were chosen as important records. Judge by whether the priority of each requirement can be traced from the business impact.
- Good example: “If sales transaction records are missing, the daily sales aggregation and purchasing decisions go wrong, so the records of sales and inventory are made important records”.
- Bad example: “Ensure the accuracy of data” (the target data and impact are unclear).

### 6.2. Scope of application and premises

- Write the target data, the consistency boundary (between which data a match is kept), the exclusion conditions, and the retention period of the audit trail and its basis.
- Good example: “The consistency boundary is the sales records and the inventory quantities. The audit trail is retained for 7 years (the basis is the regulation on keeping books in `based_on`)”.
- Bad example: “The audit trail is retained for the necessary period” (there is no period or basis).

### 6.3. List of integrity requirements

- Make the columns of the table `Requirement ID` / `Content` / `Indicator` / `Criterion` / `Notes`.
- Examples of indicators are the number of consistency violations, the missing rate of the audit trail, the number of undetected cases of tampering, and the number of duplicate records.
- Write `Criterion` with a numeric value, a unit, and an aggregation period, and for indicators of percentages, define the numerator and denominator. Judge by whether pass/fail can be judged unambiguously from the criterion alone.
- Good example: “Missing rate of the audit trail = number of changes to sales transaction records without a change history ÷ total number of changes to sales transaction records (monthly), 0%”.
- Bad example: “As a rule, there are no consistency violations” (it cannot be judged), and “Sign with HMAC” (it is a means of implementation, not a quality criterion).

### 6.4. Measurement and verification methods

- For each requirement ID, write in a table the means of measurement (consistency check, audit review, or test), the assessment timing, the pass/fail condition, and the Role code of who judges. Make who judges a Role code in the member definitions, and do not make a job title (such as DBA) or an agent the one who judges.
- Unify the term as “consistency check”, and do not bring in paraphrases such as “daily matching check”.
- Judge at least 1 of the requirements on the detection of tampering by a test, and show the corresponding row of `cbt-contracts` and the location of the test (when acceptance criteria are set, also show the `sac-*`).
- Write where to record it when a criterion is not met or tampering is detected (such as an issue or a register ticket), and the triggers for revising the requirements and criteria.

### 6.5. Links to related documents

- Place navigation links to the documents in the table of “Position in the documentation”, and also follow that table for whether they are required or optional.

## 7. Prohibited content

| Prohibited content                                                                                                            | Reason                                                                |
| ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Settling for “as a rule, none” for consistency violations                                                                     | Because pass or fail cannot be judged and auditing becomes impossible |
| Having no verification method for a requirement on the detection of tampering                                                 | Because its effectiveness cannot be ensured                           |
| Omitting the retention period of the audit trail and its basis                                                                | Because tracing becomes impossible                                    |
| Defining in this document content for which the table of “Position in the documentation” makes another document authoritative | Because it becomes duplicate maintenance                              |
| Writing a means of implementation as a requirement or criterion (the bad example in “List of integrity requirements”)         | Because it depends on the implementation and becomes unmaintainable   |
