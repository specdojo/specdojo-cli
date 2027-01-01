---
specdojo:
  id: specdojo:nfr-maintainability-rulebook
  type: rulebook
  deliverable_type: requirement
  status: draft
  recipe: specdojo:nfr-recipe
  sample: specdojo:nfr-maintainability-sample
  template: specdojo:nfr-maintainability-template
  translated_from:
    locale: ja
    source_hash: a10a4fa39d62bba657fb17465d087eec8f8fc0051b1786a2e18026f0c87d100d
    date: "2027-01-02"
---

# Non-Functional Requirements / Maintainability Rulebook

This rulebook defines the rules for creating `nfr-maintainability`, which defines maintainability (the ease of change and the ease of failure analysis) among the non-functional requirements. `nfr-maintainability` is a document with which the acceptance assessment (`sac-*`) and the operations design and procedures (`opd-*` / `opr-*`) judge the efficiency of changes and incident response with the same thresholds.

## 1. General policy

- Write maintainability as requirements in which the time and effort taken for changes and incident response can be judged with indicators and thresholds. Write the work efficiency to be achieved, not how it is implemented.
- Do not leave the core requirements of maintainability (isolating a failure, rolling back, and applying a minor change) unresolved. Do not fill in by guessing the thresholds that the user decides; leave them as `_UNDECIDED_`, and add who decides and when, following “Context markers” in the [[specdojo:document-metadata-standard|Document Metadata Standard]].
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters to the register; do not restate them in this document or in the deliverables. Handle the formatting and lint of documents in the validation of the repository, and do not include them in “Measurement and verification methods”.

## 2. Position in the documentation and term definitions

Connect the verification of the NFRs to the “Quality of service” rows of `cbt-contracts` and the tests of those rows, following “Links to related documents” in the [[specdojo:nfr-index-rulebook|Non-Functional Requirements Index Rulebook]].

### 2.1. Position in the documentation

This is a document for deciding the thresholds of the efficiency of changes and incident response, and it connects to the following documents. When you change a threshold, revise the documents at the same time as shown in the column “What changing a threshold affects”.

| Document                                 | Relationship                                                                                              | What changing a threshold affects                                                    |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `nfr-index`                              | The entry point to all the NFRs. This document belongs to it as a separate volume through `part_of`       | None                                                                                 |
| `nfr-availability`                       | The authoritative source for allowable stops and RTO/RPO. This document covers only work efficiency       | Check whether the times of the first isolation and the rollback fit within the RTO   |
| `cbt-contracts`                          | The quality of service contracts, and the index to the tests, drills, and monthly inspections             | Check whether the relevant rows and verification methods refer to the same threshold |
| `sac-*`                                  | Refers to the thresholds in the acceptance assessment of the maintainability requirements                 | Correct the assessment criteria to the same value                                    |
| `opd-*` / `opr-*`                        | Builds the procedures for incident response and changes on the premise of the thresholds in this document | Correct the time required for the procedures and the criteria of the drills          |
| `decision` items in the project register | The record of the decisions that set or revised the thresholds and measurement methods                    | Leave the decision on the revision in a new `decision` item                          |

### 2.2. Term definitions

| Term                 | Definition                                                                                                           |
| -------------------- | -------------------------------------------------------------------------------------------------------------------- |
| MTTR                 | The average time taken from the detection of a failure until the business resumes                                    |
| Change lead time     | The time from receiving the request for a change until it is applied to production                                   |
| First isolation time | The time from the detection of a failure until the range of the cause (app, data, device, or external) is identified |
| Rollback time        | The time from deciding on a rollback until the business resumes with the last normal version                         |

## 3. File naming and IDs

- Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the location and filename, and make the document ID `nfr-maintainability`.
- Make requirement IDs `nfr-mnt-<sequence number>` (3 digits, e.g. `nfr-mnt-001`). Leave the numbers of retired or merged requirement IDs as gaps, and do not reuse them.
- When you retire or revise a requirement ID, make the consequential updates in the same change to the descriptions in the `sac-*`, the relevant rows of `cbt-contracts` and their tests, and the `opr-*` that refer to that ID.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                   | Required | Description                                                                                                                                                                                                                              |
| ---------- | --------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `requirement`                           | Yes      | Make it the same value as `deliverable_type` of this document (`lint:fm` compares them)                                                                                                                                                  |
| `rulebook` | `specdojo:nfr-maintainability-rulebook` | Yes      | Declares the ID of this rulebook                                                                                                                                                                                                         |
| `part_of`  | `[nfr-index]` (array)                   | Optional | Shows in an array the entry point to which it belongs as a separate volume                                                                                                                                                               |
| `based_on` | IDs of created documents                | Optional | Write the IDs of created documents that were actually read as the basis for the level of monitoring, logs, and runbooks. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

Place the following sections in `nfr-maintainability` in this **fixed order**. Use the numbers and headings as they are for the headings of the generated body.

| No. | Heading                              | Required | Acceptance criteria                                                                                                                              |
| --- | ------------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Overview (target and purpose)        | Yes      | The target changes and incident response, the business impact, and the purpose of the project that it serves are clear                           |
| 2   | Scope of application and premises    | Yes      | The target system, hours, roles in charge of maintenance work, platforms that measurement is premised on, and what is out of scope are all there |
| 3   | List of maintainability requirements | Yes      | All requirements are in the 5 standard columns, and pass / fail can be judged unambiguously from the criteria                                    |
| 4   | Measurement and verification methods | Yes      | All requirement IDs have a measurement method, an assessment timing, and who judges                                                              |
| 5   | Links to related documents           | Yes      | There are navigation links to the documents in the table of “Position in the documentation”                                                      |

- Make the columns of “List of maintainability requirements” `Requirement ID` / `Content` / `Indicator` / `Criterion` / `Notes`, in this order.
- Make the columns of “Measurement and verification methods” `Requirement ID` / `Measurement method` / `Assessment timing` / `Judged by`, in this order.

## 6. Writing guidance

For the completed example as a whole, see the sample declared in `sample` in the frontmatter.

### 6.1. Overview (target and purpose)

- **Decision criterion**: It is clear in 2 to 3 sentences which changes and incident response have their efficiency ensured, how the business stops when the efficiency drops (business downtime and the impact of waiting for changes), and which purpose of the project it serves. The basis of the thresholds can be traced from this business impact.
- **Good example**: “So that the family can keep minding the shop even on days when the shop representative is absent, finish the isolation and rollback in a short time when the cash register stops, and limit interruptions of the sales records”
- **Bad example**: “Make the system easy to maintain” (neither the target work nor the business impact is clear)

### 6.2. Scope of application and premises

- **Decision criterion**: Write, item by item, the target system, the target hours, the Role codes of the roles in charge of maintenance work (isolation, correction, and rollback), and the external dependencies that measurement is premised on (the monitoring and log platform, incident records, and CI).
- As what is out of scope, write the boundaries with the other NFRs. Place allowable stops and RTO/RPO in `nfr-availability` and processing times in `nfr-performance`, and do not define them again in this document.
- **Good example**: “Premise of measurement: The detection time and resumption time of a failure are left in the incident record”
- **Bad example**: “Monitoring is prepared separately” (it is unclear whether there are records that measurement is premised on)

### 6.3. List of maintainability requirements

- **Decision criterion**: The threshold, the aggregation method (average, maximum, or percentile), and the aggregation period are written together in the criterion, and pass / fail can be judged unambiguously from the criterion alone. Examples of indicators are MTTR, change lead time, first isolation time, and rollback time.
- **Good example**: “First isolation time / Maximum of 15 minutes or less for each failure (judged per failure)” and “Change lead time / Within 3 business days at the 90th percentile of standard changes (aggregated monthly)”
- **Bad example**: “MTTR 60 minutes” (it is unclear whether it is the average or the maximum, and over which period it is aggregated)

### 6.4. Measurement and verification methods

- **Decision criterion**: For each requirement ID, write the measurement method (such as monitoring records, incident reports, drills, or measurement in CI), the assessment timing, and who judges. Make who judges the Role code of a person, and let agents go only as far as assisting in aggregating the measured values.
- Distinguish where to record what is found in the assessment. Carry over thresholds that have not been decided to the register as `_UNDECIDED_`, leave unmet criteria in a register ticket as issues, and leave decisions to change a threshold or measurement method in a `decision` item.
- Write the triggers for revising a threshold (the criterion continues to be unmet, a platform that measurement is premised on changes, or the business hours change), leave the result of the revision in a `decision` item, and correct the affected documents in the table of “Position in the documentation”.
- **Good example**: “`nfr-mnt-003` / Difference between the detection time and the time the isolation was completed in the incident report / Post-incident review / `OPS`”
- **Bad example**: “Judged by: SRE / PM” (they are not Role codes, and who judges is not determined unambiguously)

### 6.5. Links to related documents

- Place navigation links to the documents in the table of “Position in the documentation”, in a table of type, document ID, and purpose. For documents that do not exist yet, put a placeholder in backticks.

## 7. Prohibited content

| Prohibited content                                                                      | Reason                                                                        |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Writing only “easy to maintain” without showing a threshold                             | Because it cannot be judged                                                   |
| Writing a criterion without an aggregation method or aggregation period                 | Because pass or fail varies with who judges                                   |
| Making a temporary operation that depends on the team structure a permanent requirement | Because it is not reproducible                                                |
| Not writing how the measurement data is obtained                                        | Because it cannot be evaluated continuously                                   |
| Defining allowable stops or RTO/RPO in this document                                    | Because it becomes duplicate maintenance with `nfr-availability`              |
| Writing who judges as a job title or an agent                                           | Because the responsibility for the assessment is not determined unambiguously |
