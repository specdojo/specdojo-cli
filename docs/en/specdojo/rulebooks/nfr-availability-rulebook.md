---
specdojo:
  id: specdojo:nfr-availability-rulebook
  type: rulebook
  deliverable_type: requirement
  status: draft
  recipe: specdojo:nfr-recipe
  sample: specdojo:nfr-availability-sample
  template: specdojo:nfr-availability-template
  translated_from:
    locale: ja
    source_hash: a65410f3e4c785408691e2432d19af57d36fcf792be49905bbee012121278b19
    date: "2027-01-02"
---

# Non-Functional Requirements / Availability Rulebook

This rulebook defines the rules for creating `nfr-availability`, which defines availability (allowable stops and recovery objectives) among the non-functional requirements. `nfr-availability` is a document for deciding how much downtime and data loss are allowed when a failure occurs, and for aligning the assessment criteria of acceptance, testing, and operation.

## 1. General policy

- Define availability quantitatively with the operating rate, the allowable downtime, and RTO/RPO.
- Derive the criterion values from basis documents that show the important business hours and the business impact of a stop, and make it possible to trace the basis for each requirement.
- State the target hours and the exclusion conditions (such as planned stops) explicitly, and make them requirements linked to monitoring and recovery decisions.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters to the register; do not restate them in this document or in the deliverables. Handle the formatting and lint of documents in the validation of the repository, and do not include them in “Measurement and verification methods”.

## 2. Position in the documentation and term definitions

Connect the verification of the NFRs to the “Quality of service” rows of `cbt-contracts` and the tests of those rows, following “Links to related documents” in the [[specdojo:nfr-index-rulebook|Non-Functional Requirements Index Rulebook]].

### 2.1. Position in the documentation

- `nfr-index`: The entry point to all the NFRs
- `sac-*` / `cbt-contracts`: The acceptance criteria of the availability requirements, and the index to the quality of service contracts and recovery tests
- `opd-*` / `opr-*`: Incident response and recovery procedures
- When you change a criterion value, revise the assessment criteria in `sac-*`, the relevant rows of `cbt-contracts` and their tests, and the recovery procedures in `opr-*`.

### 2.2. Term definitions

| Term           | Definition                                                                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Operating rate | The percentage of time during which the service could be provided, out of the target time minus the excluded time                                 |
| RTO            | The time allowed from the detection of a failure until the business is returned to a state in which it can resume (recovery time objective)       |
| RPO            | The range of data that may be lost after recovery, expressed as the time going back from the occurrence of the failure (recovery point objective) |

## 3. File naming and IDs

- The ID of the rule document is `specdojo:nfr-availability-rulebook`.
- Make the ID of the document to generate `nfr-availability`.
- Make requirement IDs `nfr-avl-<sequence number>`. Leave the numbers of retired or merged requirement IDs as gaps, and do not reuse them.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                | Required | Description                                                                                                                                                                                                                                                                                       |
| ---------- | ------------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `requirement`                        | Yes      | Shows that it is a requirement deliverable                                                                                                                                                                                                                                                        |
| `rulebook` | `specdojo:nfr-availability-rulebook` | Yes      | Declares the ID of this rulebook                                                                                                                                                                                                                                                                  |
| `part_of`  | `[nfr-index]` (array)                | Optional | Shows in an array the entry point to which it belongs as a separate volume                                                                                                                                                                                                                        |
| `based_on` | Basis documents                      | Optional | List the basis documents for the important business hours (business hours and closing times) and the business impact of a stop, and align them with the target hours in the body. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

Place the following sections in `nfr-availability` in this fixed order.

| Order | Section                                       | Required    | Content                                                                                                                                    |
| ----- | --------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 1     | Overview (target and purpose)                 | Yes         | The target business operations, the business impact of a stop, and who is in charge of recovery decisions                                  |
| 2     | Scope of application and exclusion conditions | Yes         | The target hours, planned stops, and the handling of stops of external dependencies and their SLAs                                         |
| 3     | List of availability requirements             | Yes         | The requirement ID, scope, indicator, criterion value, basis, and technical premises                                                       |
| 4     | Measurement and verification methods          | Yes         | The calculation formula, the measurement period, the starting and end points of RTO/RPO, the measurement method, and the assessment timing |
| 5     | Links to related documents                    | Yes         | The documents for the verification destinations, recovery procedures, and design decisions                                                 |
| 6     | Unresolved matters                            | Conditional | Place it only when there are undetermined criterion values, external SLAs, or technical premises                                           |

## 6. Writing guidance

Each subsection corresponds to the section of the same name in “Content requirements”.

### 6.1. Overview (target and purpose)

- Write the target business operations for which availability is defined, and the business impact that occurs when they stop (such as lost sales and missed entries).
- Show the documents used as the basis for the criterion values (such as business hours and business flows).
- Show, as a Role code, the operator who takes charge of recovery decisions at a failure. Do not write who creates or approves the document.

Decision criterion: The reason for the strictness of the criterion values can be explained from the target business operations and the impact of a stop.

- Good example: “If checkout in the shop stops, no sales record remains. The target is checkout during business hours, and OPS makes the recovery decisions.”
- Bad example: “Operate the system stably.” (there are no target business operations or impact of a stop)

### 6.2. Scope of application and exclusion conditions

- Write the target hours (such as the business hours and the times of closing processing).
- Write the hours of planned stops, and whether they are excluded from the calculation of the operating rate.
- For each external service depended on (such as payment and cloud), show its SLA, and check whether it is consistent with the criterion value of your own system. If it is not, write it as a risk in “Unresolved matters”.

Decision criterion: Under which conditions a stop is covered by a requirement can be determined unambiguously.

- Good example: “The target is 10:00 to 19:00 on business days. Planned stops are excluded from the operating rate only when they take place after the close of business. The SLA of the payment service, 99.5%, is below the criterion for checkout, 99.9%, so it is described in the unresolved matters.”
- Bad example: “Maintenance is excluded.” (there are no hours or handling of external dependencies)

### 6.3. List of availability requirements

- Describe them in a table (`Requirement ID` / `Scope` / `Indicator` / `Criterion` / `Basis and business impact` / `Technical premises`).
- In `Scope`, state explicitly which of the system, a function, or a component it is. Indicators are, for example, the monthly operating rate, RTO, and RPO.
- Add a unit and a direction of comparison (or more / within) to `Criterion`. Add `_ASSUMPTION_` to the values of initial hypotheses, to distinguish them from determined values. For how to add who decides and when, follow “Context markers” in the [[specdojo:document-metadata-standard|Document Metadata Standard]].
- In `Technical premises`, write the premises of redundancy, backup, and monitoring that support the criterion value, and the corresponding design document or `decision` item in the project register.

Decision criterion: Each requirement has a target, a criterion, a basis, and a mechanism that supports it, and it is clear whether it is determined or a hypothesis.

- Good example: “`nfr-avl-002` / Checkout function / RPO / Within 15 minutes / Prevention of missing checkout records / Backup every 15 minutes (`PJR-A3D1`)”
- Bad example: “RPO / Short / Because it is important” (there is no target, unit, direction of comparison, or technical premise)

### 6.4. Measurement and verification methods

- For each requirement ID, define the measurement method, using monitored values, incident drills, or recovery tests, and the assessment timing.
- For the operating rate, show the calculation formula (the handling of the target time and the excluded time) and the measurement period.
- For RTO, show the starting point (the detection of the failure) and the end point (the resumption of the business), and for RPO, show how to check the range of the lost data. Refer to “List of availability requirements” for the criterion values, and do not restate them.

Decision criterion: Pass / fail can be judged unambiguously from the measurement results.

- Good example: “`nfr-avl-001`: The percentage of the time during which the service was provided out of the monthly (target time − planned stops) is calculated with external monitoring, and judged in the monthly operations review.”
- Bad example: “Check it regularly.” (there is no calculation formula, period, or assessment timing)

### 6.5. Links to related documents

- Link the documents in “Position in the documentation” and the `decision` items in the project register that record design decisions with a table of type, document ID, and purpose.
- Make it clear which `sac-*` / `cbt-contracts` / `opr-*` to revise when a criterion value is changed.
- For documents that have not been created, put a placeholder in backticks.

Decision criterion: It is possible to trace to the verification destination and recovery procedure of each requirement.

- Good example: “Acceptance criteria / `sac-availability` / Pass/fail assessment of the operating rate and RTO”
- Bad example: “See the related materials.” (the document and purpose cannot be identified)

### 6.6. Unresolved matters

- Do not settle undetermined criterion values, external SLAs, or technical premises by guessing; add `_UNDECIDED_`, and write the open question and its impact (the interim handling, and the requirement IDs to correct when it is decided). Write who decides and when in “Interim handling” or in the sentence before the table, without adding columns. A marker in the list of requirements does not need them again when the same requirement ID is listed here.

## 7. Prohibited content

| Prohibited content                                            | Reason                                    |
| ------------------------------------------------------------- | ----------------------------------------- |
| Not showing the target time of the operating rate             | Because the indicators cannot be compared |
| Not defining RTO/RPO                                          | Because recovery decisions cannot be made |
| Ambiguous expressions such as “recover as far as possible”    | Because they cannot be verified           |
| Writing a criterion without a unit or direction of comparison | Because it cannot be judged               |
