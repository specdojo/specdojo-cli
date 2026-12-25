---
specdojo:
  id: specdojo:nfr-maintainability-sample
  type: requirement
  status: draft
  rulebook: specdojo:nfr-maintainability-rulebook
  part_of:
    - specdojo:nfr-index-sample
  based_on:
    - specdojo:opd-index-sample
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 42f72a693ad8904ecc1b1f17ba66287eb857b6c3137f9c57ceca99059e2f344d
    date: "2026-12-25"
---

# Kinuya Candy Shop Sales Management System Non-Functional Requirements / Maintainability

## 1. Overview (target and purpose)

The aim is that the family can keep minding the shop even on days when the shop representative is absent. To this end, when sales or sales on credit can no longer be recorded on the tablet used in place of a cash register, `OPS` and `DEV` finish the isolation and rollback before switching to the paper shop copy of the sale. If the isolation or rollback takes long, the sales and sales on credit in the meantime are written on paper and copied later, and missed entries and the effort of reconciliation increase. The requirements in this document serve the purposes “Continue shop operations without depending only on the experience and memory of the shop representative” and “Keep recording on 90% or more of business days”.

## 2. Scope of application and premises

| Item                                    | Content                                                                                                                                                                                                                                                                                 |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Target system                           | The functions for recording sales, inventory, and sales on credit (the screens on the tablet, and the app and database in the hosting environment)                                                                                                                                      |
| Target maintenance work                 | The first isolation of a failure, correction, rollback, and changes to the product master and prices                                                                                                                                                                                    |
| Target hours                            | Incident response is during the business hours of 10:00 to 18:00. Changes and rollbacks are from the close of business until the opening of the next business day. Changes and rollbacks needed for recovery from a P1 are also made during business hours                              |
| Roles in charge of maintenance work     | `DEV` does the isolation, and `OPS` is responsible for the decisions. `DEV` does the correction and rollback, and `PO` decides on switching to the paper shop copy of the sale. The shopkeeper on duty only reports abnormalities and checks that recording has resumed                 |
| Records that measurement is premised on | Incident records (the times of detection, completion of isolation, and resumption, and the range of the cause), change records (the request date, the date and time applied, and whether it was rolled back), and notifications from the liveness monitoring of the hosting environment |
| Out of scope                            | Allowable stops and RTO/RPO (`nfr-availability`), response times of the screens (`nfr-performance`), e-commerce, full-scale accounting, and multiple shops                                                                                                                              |

_ASSUMPTION_: `OPS` writes the times by hand in the incident records and change records. The initial release has no mechanism that collects the times automatically, and a failure whose record is missing is treated as one that cannot be judged, and is handled in `nfr-mnt-005`.

## 3. List of maintainability requirements

The following table shows the indicator of each type of maintenance work and the criterion that decides pass / fail. The aggregation method and aggregation period are written together in the criterion.

| id            | Content                                                                                  | Indicator                                                 | Criterion                                                                                                                                          | Notes                                                                                                                                                                |
| ------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nfr-mnt-001` | In a P1 failure, narrow down the range of the cause (app, data, device, or external)     | First isolation time                                      | Maximum of 30 minutes or less for each P1 failure (judged per failure)                                                                             | Aligned with the time at which switching to the paper shop copy of the sale is decided (30 minutes from the detection of the P1)                                     |
| `nfr-mnt-002` | Return a change applied after the close of business to the last normal version           | Rollback time                                             | For every change for which a rollback was decided, recording resumes by 10:00 on the business day after the day it was applied (judged per change) | Premised on always keeping one last normal version. A rollback of a P1 made during business hours is handled in `nfr-mnt-003`                                        |
| `nfr-mnt-003` | Resume the business after a P1 failure                                                   | MTTR                                                      | _UNDECIDED_ (average of P1 failures, aggregated monthly)                                                                                           | The upper limit is decided at a value that does not exceed the RTO of availability                                                                                   |
| `nfr-mnt-004` | Apply changes to the product master and prices                                           | Change lead time                                          | All are applied by 10:00 on the second business day after the request date (judged per change, and aggregated monthly)                             | They are applied only after the close of business. The deadline includes the time for the notice posted at closing time on the day before application (`opr-change`) |
| `nfr-mnt-005` | Leave the times and the range of the cause needed for the analysis of P1 and P2 failures | Completeness of the required items of the incident record | 100% of P1 and P2 failures have the times of detection, completion of isolation, and resumption, and the range of the cause (aggregated monthly)   | It is a fail if even one is missing, and that failure is excluded from the assessment of `nfr-mnt-001` and `003`                                                     |

Thresholds are decided for the core requirements, which are the first isolation, the rollback, and the application of changes to the product master and prices (`nfr-mnt-001`, `002`, and `004`). The other thresholds that need a business decision by the shop representative are unresolved, as in the following table. Until they are decided, follow “Handling until it is decided”, and do not judge pass / fail for the requirements concerned.

| Unresolved matter                                       | Decision maker | Handling until it is decided                                                   | Affected requirements and documents                                   |
| ------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| _UNDECIDED_: The upper limit of the MTTR of P1 failures | `PO`           | The monthly average is aggregated from the incident records, and only reported | `nfr-mnt-003`, the RTO of availability, and the acceptance assessment |

## 4. Measurement and verification methods

The following table shows, for each requirement, with which records it is measured, and when and by whom pass / fail is decided. An agent only assists in the aggregation from the incident records and change records, and does not judge.

| Requirement ID | Measurement method                                                                                                                                                                                                                                                                                                                             | Assessment timing                                                            | Judged by |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | --------- |
| `nfr-mnt-001`  | The difference between the detection time and the time the isolation was completed in the incident record. Before acceptance, it is timed in a drill that simulates a loss of communication                                                                                                                                                    | Follow-up check after the failure is resolved, and a drill before acceptance | `OPS`     |
| `nfr-mnt-002`  | From the time the rollback was decided in the change record and the time at which the shopkeeper on duty confirmed that recording had resumed, whether recording resumed at or before 10:00 on the business day after the day it was applied is compared. Rollbacks of a P1 made during business hours are not included                        | At each rollback, and a rollback drill before acceptance                     | `OPS`     |
| `nfr-mnt-003`  | The difference between the detection time and the resumption time in the incident record is averaged for P1 failures for each month                                                                                                                                                                                                            | Monthly inspection                                                           | `PO`      |
| `nfr-mnt-004`  | For each change in the change record, 10:00 on the second business day after the request date is the deadline, and whether the date and time applied is at or before the deadline is compared. It is a fail if even one exceeds the deadline within the month, and it is also a fail if one was applied other than after the close of business | Monthly inspection                                                           | `PO`      |
| `nfr-mnt-005`  | The percentage of the P1 and P2 incident records in the month in which the 4 required items are all there                                                                                                                                                                                                                                      | Monthly inspection                                                           | `OPS`     |

What is found in the assessment is kept as follows.

- A requirement whose threshold is `_UNDECIDED_` follows the handling in the table of unresolved matters in “List of maintainability requirements”, and is carried over to the register as an unresolved matter.
- For an unmet criterion, the requirement ID, the failure or change concerned, and the measured value are left in a register ticket as an issue.
- When a threshold or measurement method is changed, the decision is recorded as a decision in the register, and the availability requirements, the acceptance assessment, the relevant rows of the contract list and their verification methods, and the relevant parts of the operations procedures are corrected at the same time.

The triggers for revising a threshold are when `nfr-mnt-001` or `nfr-mnt-002` is unmet for 2 months in a row, when the business hours change, and when the storage location of the records or the method of recording the times changes.

## 5. Links to related documents

The `cbt-contracts` for this system is an example of a verification destination that has not been created, and the authoritative source of each row is this document and the requirement ID. Follow the [[specdojo:nfr-index-rulebook|verification links common to the NFRs]] for the identification of rows and the handling of checks by people, and the [[specdojo:cbt-test-code-rulebook|Test Implementation (Contract-Based Testing) Rulebook]] for the test names and the records of results.

The following table shows the navigation links to the documents that refer to the thresholds in this document or that hold the premises of the thresholds.

| Type                        | Document ID                                                                     | Purpose                                                                                                                                                                                                                                         |
| --------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contracts and tests         | `cbt-contracts` (not created)                                                   | The “Quality of service” rows of `nfr-mnt-001` to `nfr-mnt-005`. An example of the location of automated verification is `tests/quality/maintainability/`; keep checks by people in the records shown in “Measurement and verification methods” |
| Non-functional requirements | [[specdojo:nfr-availability-sample\|Availability Requirements]]                 | The authoritative source for RTO/RPO. Check whether the times of the first isolation and the rollback fit within the RTO                                                                                                                        |
| Acceptance assessment       | `sac-*`                                                                         | No acceptance criteria for maintainability are placed, and the drills and monthly inspections are traced from the contract list. When they are placed in the future, they refer to the same thresholds                                          |
| Operations policy           | [[specdojo:opd-index-sample\|Operations Policy and Design (Overall Structure)]] | The authoritative source for the priorities, the time at which switching is decided, and the hours for changes                                                                                                                                  |
| Operations procedure        | [[specdojo:opr-incident-sample\|Operations Procedure (Incident Response)]]      | The procedure of the first isolation and the criterion of the drill for the time required                                                                                                                                                       |
| Operations procedure        | [[specdojo:opr-change-sample\|Operations Procedure (Operational Changes)]]      | The procedures of changes and rollbacks after the close of business                                                                                                                                                                             |
| Decision record             | A decision in the register                                                      | Keeps the decisions that set or revised the thresholds and measurement methods                                                                                                                                                                  |
