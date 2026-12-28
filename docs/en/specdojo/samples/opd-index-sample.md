---
specdojo:
  id: specdojo:opd-index-sample
  type: operations
  status: draft
  rulebook: specdojo:opd-index-rulebook
  based_on: []
  supersedes: []
  translated_from:
    locale: ja
    source_hash: eafd28179152ca56c8eaaec27e109d288e97435576197cf873b1e9cefbdf0247
    date: "2026-12-29"
---

# Kinuya Candy Shop Sales Management System: Operations Policy and Design (Overall Structure)

## 1. Overview (index)

This document is the authoritative source for the operations policy by which the shopkeeper on duty can keep the Kinuya Candy Shop sales management system running after the initial release with the same decisions, even when the shop representative is away. The purpose of operation is to keep the records of sales, inventory, and sales on credit without omission for every business day, and to have the records needed for the final decisions of the shop representative ready. The differences for monitoring, incident response, and permissions are placed in the separate documents [[specdojo:opd-monitoring-sample|Monitoring]], [[specdojo:opd-incident-management-sample|Incident Response]], and [[specdojo:opd-access-control-sample|Permissions and Accounts]], and the work procedures are placed in `opr-*`.

The following table shows the unresolved matters of operation that the `PO` (Project Owner) decides, and how they are handled until they are decided. Until they are decided, whether the targets in the applicable rows are met is not assessed.

| Unresolved matter                                                                                           | Decision maker | Handling until decided                                                                                                                                       | Affected section                                                           |
| ----------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| _UNDECIDED_: How to record while offline                                                                    | `PO`           | While communication is not possible, write on paper shop copies, and after recovery copy them into the system together with the developer (Developer, `DEV`) | Scope and premises of operations, incident response policy                 |
| _UNDECIDED_: Target for the uptime rate within business hours                                               | `PO`           | Only record the occurrence and length of stops, and do not assess whether the target is met                                                                  | SLO, SLA, and KPI                                                          |
| _UNDECIDED_: Recovery time objective (RTO), recovery point objective (RPO), and retention period of backups | `PO`           | Take a backup every day after the shop closes, and check restoration monthly                                                                                 | Backup and restore policy                                                  |
| _UNDECIDED_: Means of emergency contact outside business hours                                              | `PO`           | For an incident outside business hours, make contact before opening the next morning                                                                         | Organization and demarcation of responsibilities, incident response policy |
| _UNDECIDED_: Response target for requests about permissions or settings                                     | `PO`           | Finish by moving the accepted request to a request for granting or revoking permissions, or for change management                                            | Inquiry handling policy                                                    |

## 2. Scope and premises of operations

The scope of operation is the functions for recording sales, inventory, and sales on credit used on the one tablet in the shop, and the hosting environment that stores those records.

| Item                                | Description                                                                                                                                                              |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Functions in scope                  | Recording over-the-counter sales, checking and adjusting inventory, recording and checking outstanding credit balances, and the daily closing after the shop closes      |
| Out of scope                        | Multiple shops, electronic commerce (EC), full-scale accounting, integration with suppliers, cashless payment, and unattended checkout                                   |
| Operating hours                     | Business hours are 10:00 to 18:00. The daily closing and the check of the backup are done after the shop closes                                                          |
| Shopkeeper on duty                  | The shop representative or the family user representative. Whichever of them is on duty records with the same procedure                                                  |
| External elements taken as premises | The communication line of the shop and the hosting environment. _ASSUMPTION_: The authoritative source of the records is kept in the database of the hosting environment |

Follow the purpose and premises of the [[specdojo:prj-overview-sample|Project Overview]] for decisions on operation. The higher-level non-functional requirements ([[specdojo:nfr-availability-sample|Non-Functional Requirements / Availability]] and [[specdojo:nfr-operations-sample|Non-Functional Requirements / Operations]]) are taken as premises. When the target values of the uptime rate, RTO, and RPO are decided in the higher-level requirements, align the values of the corresponding `_UNDECIDED_` entries in this document.

## 3. SLO, SLA, and KPI

An SLO (service level objective) is a numerical target of the operations side, and an SLA (service level agreement) is a promise to external parties. A KPI (key performance indicator) is a management indicator for improvement, and uses the common expected benefits as they are. `OPS` as an assessor means the Operations / Release Manager.

The following table maps the indicators tracked in operation to the conditions for assessing whether they are met.

| Category | Indicator                                   | Target value                                                                               | Measurement period | Measurement method                                                                                                                                                           | Evidence                             | Assessor |
| -------- | ------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | -------- |
| KPI      | Continuity of records                       | There are records of sales, inventory, and sales on credit on 90% or more of business days | Monthly            | Aggregate the results of checking at the daily closing whether there are records                                                                                             | Daily closing records                | `PO`     |
| KPI      | Time to check an outstanding credit balance | Within 1 minute                                                                            | Monthly            | Measure the time from searching for the customer to displaying the balance, 3 times a month                                                                                  | Monthly inspection record            | `PO`     |
| KPI      | Stockouts of popular products               | Reduce the monthly number of stockouts by 50% from before the introduction                 | Monthly            | Aggregate the daily number of stockouts over the month with the same target products and exclusion conditions, and compare it with the baseline from before the introduction | Stockout records                     | `PO`     |
| SLO      | Operation within business hours             | _UNDECIDED_                                                                                | Monthly            | Aggregate the downtime in the monitoring and incident records without duplication, and calculate the uptime rate relative to business hours                                  | Monitoring records, incident records | `OPS`    |
| SLO      | Initial contact for an incident             | P1 within 15 minutes, P2 by closing time that day, P3 at the next monthly inspection       | Monthly            | Aggregate the difference between the occurrence time and the contact time in the incident records                                                                            | Incident records                     | `OPS`    |
| SLA      | Promise to external parties                 | Out of scope (there is no promise agreed with external users or contractors)               | -                  | -                                                                                                                                                                            | -                                    | -        |

The baseline for stockouts is the total of the daily stockout records that the `PO` kept by hand for the 1 month before operation starts. Fix the target products and the exclusion conditions before the recording starts, and also record the number of visitors, the purchasing conditions, and the seasonal factors. If the baseline is 0, if 1 full month of records is not available, or if how to handle the comparison is unresolved because of seasonal factors, the reduction rate is impossible to assess, and the `PO` revises how to handle the comparison. The monthly inspection tracks the progress of the improvement, and success is assessed in the 6th month after operation starts, following SC-04 in the [[specdojo:prj-success-criteria-and-acceptance-criteria-sample|Success Criteria and Acceptance Criteria]].

For a month below the target, `OPS` reports it to the `PO` in the monthly inspection, and registers the cause and the countermeasure as an issue in the issue management of the project. To change the target value itself, obtain the approval of the `PO` as a change request.

## 4. Organization and demarcation of responsibilities (RACI, on-call duty, and escalation)

The following table shows who carries out each piece of operations work, and who is responsible for the decision. The organization definition decides which member also serves as `OPS`; this document does not consider whether the role is held concurrently.

RACI stands for the division of responsibility into Responsible (R, carrying out the work), Accountable (A, answering for the result), Consulted (C, being asked for advice), and Informed (I, being kept informed).

| Work                                             | `PO` | `OPS` | `DEV` | Shopkeeper on duty | Remarks                                                                     |
| ------------------------------------------------ | ---- | ----- | ----- | ------------------ | --------------------------------------------------------------------------- |
| Recording in the shop and noticing abnormalities | I    | A     | -     | R                  | Write abnormalities in the incident record, and follow the escalation table |
| Isolating the cause of incidents and recovery    | I    | A     | R     | C                  | Follow the incident response policy for the decision to stop                |
| Decision to stop or resume business operations   | A    | R     | C     | I                  | Includes switching to paper shop copies                                     |
| Applying changes                                 | A    | R     | R     | I                  | Follow change management for the range of approval                          |
| Granting and revoking permissions                | A    | R     | C     | I                  | Follow permission and account operations for the account audit              |

The shopkeeper on duty during business hours is on call, and there is no on-call duty outside business hours. When the shopkeeper on duty notices an abnormality, the shopkeeper makes contact under the following conditions.

| Priority | Condition                                                                 | Contact          | Deadline                      |
| -------- | ------------------------------------------------------------------------- | ---------------- | ----------------------------- |
| P1       | Either sales or sales on credit cannot be recorded                        | `OPS`, then `PO` | Within 15 minutes of noticing |
| P2       | Recording is possible, but checking inventory or the daily closing is not | `OPS`            | By closing time that day      |
| P3       | Recording can continue with a workaround, such as for a broken display    | `OPS`            | Next monthly inspection       |

In a P1 incident, if `OPS` does not respond within 15 minutes, the shopkeeper on duty contacts the `PO` directly. Follow “Incident response policy” for the decision to switch to paper shop copies.

## 5. Monitoring and alert policy (indicators, thresholds, notification destinations, and initial response)

Automatic monitoring is limited to the up/down status of the hosting environment and the result of the nightly backup. The shopkeeper on duty notices and reports abnormalities in the shop. The elaboration is placed in the [[specdojo:opd-monitoring-sample|Operations Policy and Design (Monitoring)]].

| Monitoring target                         | Threshold                                                                                   | Notification destination | Initial response                                                                           |
| ----------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------ |
| Up/down status of the hosting environment | No response for 5 consecutive minutes during business hours                                 | `OPS`                    | Check with the shopkeeper on duty whether recording can continue. If it cannot, make it P1 |
| Nightly backup                            | At opening the next morning, there is no success record from after closing the previous day | `OPS`                    | Ask `DEV` to take the backup again, as P2                                                  |
| Discrepancy in the daily closing          | The difference between cash and the sales records is 1 yen or more                          | `PO`                     | Reconcile the sales records of the day, and keep the cause in the daily closing record     |

## 6. Incident response policy (priority, stop decisions, and announcements)

The priority is determined by the conditions in the table under organization and demarcation of responsibilities. The elaboration is placed in the [[specdojo:opd-incident-management-sample|Operations Policy and Design (Incident Response)]].

- If recording cannot be resumed 30 minutes after a P1 incident is noticed, the `PO` decides to switch to paper shop copies. Business itself is not stopped.
- After recovery, the shopkeeper on duty copies the records written on paper shop copies after the switch into the system, and `DEV` reconciles the number and the amounts.
- Announcements to visitors are made verbally in the shop, only when there is a wait for checkout. While outstanding credit balances cannot be checked, new sales on credit are not accepted.
- Once the incident is over, `OPS` keeps the cause, the impact, and the prevention of recurrence in the incident record, and reports them to the `PO` in the monthly inspection.

## 7. Change management (releases, configuration changes, approval, and rollback)

The following table shows, for each type of change, who approves it and the conditions for reverting it.

| Type of change                                                   | Approver | Time of application   | Rollback condition                                                                                                   |
| ---------------------------------------------------------------- | -------- | --------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Update of the app version                                        | `PO`     | After the shop closes | In the check after application, not even one record can be made of any of sales, inventory, or sales on credit       |
| Bulk change of the product master or prices                      | `PO`     | After the shop closes | In the check before opening the next morning, a product is found whose price differs from the approved change record |
| Change of permissions or accounts                                | `PO`     | At any time           | The shopkeeper on duty cannot get into the recording screen                                                          |
| Correction that does not affect records, such as display wording | `OPS`    | After the shop closes | Records cannot be operated because of a broken display                                                               |

`DEV` carries out the rollback, and keeps the reason for reverting in the change record. Changes during business hours are made with the approval of the `PO`, only when they are needed for the recovery from a P1 incident.

## 8. Backup and restore policy (RTO/RPO)

The following table shows the policy for the backup and restoration of the database, which is the authoritative source of the records.

| Item                 | Policy                                                                                                          |
| -------------------- | --------------------------------------------------------------------------------------------------------------- |
| Backup frequency     | Once every day, after the daily closing that follows closing time                                               |
| RTO                  | _UNDECIDED_: Until it is decided, restore and resume recording by opening on the next business day              |
| RPO                  | _UNDECIDED_: Until it is decided, going back to the previous day's closing time is tolerated                    |
| Retention period     | _UNDECIDED_                                                                                                     |
| Check of restoration | Monthly, restore to the verification environment and check that the number of sales of the previous day matches |
| Verifier             | `OPS`. If restoration was not possible, treat it as P2                                                          |

Even when the daily closing is carried over to the next morning, take the backup after the shop closes without waiting for the closing to be redone. While the RPO is the previous day's closing time, of the current day's records lost in a restoration, only those written on paper shop copies from immediately after the incident was noticed are copied back. _ASSUMPTION_: Transactions of the day made before the incident are not restored, and are treated as a tolerated loss.

## 9. Permission and account operations (account audit and audit logs)

Accounts are limited to the shopkeepers on duty and `DEV`, and no shared accounts are created. The elaboration is placed in the [[specdojo:opd-access-control-sample|Operations Policy and Design (Permissions and Accounts)]].

The following table shows the policy for granting and revoking accounts, the account audit, and the audit log.

| Item                                | Policy                                                                                                 |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Approver of granting and revocation | `PO`                                                                                                   |
| Timing of revocation                | Revoke within the day the person stopped shopkeeping                                                   |
| Frequency of the account audit      | In the monthly inspection, check that the active accounts match the list of shopkeepers on duty        |
| Audit log                           | Keep logins, changes to outstanding credit balances, and price changes. The retention period is 1 year |

## 10. Periodic operations policy (batches and inspections)

The following table shows the cycle, the handling on failure, and the verifier for each piece of periodic work.

| Work               | Cycle                                                        | Handling on failure                                                                                                                    | Verifier |
| ------------------ | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Daily closing      | Every business day after the shop closes                     | If a discrepancy cannot be resolved, the `PO` checks it before opening the next morning                                                | `PO`     |
| Nightly backup     | Every day, after the daily closing that follows closing time | Follow the row for the nightly backup in the monitoring and alert policy                                                               | `OPS`    |
| Monthly inspection | The first closed day of every month                          | If any of the aggregation of KPIs and SLOs, the account audit, or the check of restoration cannot be done, do it in the following week | `OPS`    |

## 11. Inquiry handling policy (contact point, classification, and response targets)

`OPS` is the single contact point, and the shopkeeper on duty makes inquiries verbally or through the message book in the shop.

| Class                                 | Example                                                                                            | Response target                                                     |
| ------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Question about operation              | Does not know how to find a product on the inventory screen                                        | By closing time that day                                            |
| Request to correct a record           | Recorded a sale on credit by mistake, or entered the wrong quantity for a sale on the previous day | By opening on the next business day                                 |
| Request about permissions or settings | Wants to add a person who minds the shop only on Saturdays                                         | _UNDECIDED_ (follow the table in the overview)                      |
| Feature request                       | Wants to see a list of the products with many stockouts                                            | The `PO` decides whether to adopt it at the next monthly inspection |

If recording was possible but the content is wrong, it is a “Request to correct a record”; if the operation of recording is not possible, it is an incident. An inquiry that amounts to an incident is handled with the escalation table under organization and demarcation of responsibilities.

## 12. Links to related documents (`opr-index` and others)

The following table shows the separate documents that elaborate the policy of this document, and the documents in which the procedures are placed.

| Type      | Document ID                                                                                     | Role                                                                                                      | Status  |
| --------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------- |
| Policy    | [[specdojo:opd-monitoring-sample\|Operations Policy and Design (Monitoring)]]                   | Elaboration of the monitoring thresholds and the initial response                                         | Created |
| Policy    | [[specdojo:opd-incident-management-sample\|Operations Policy and Design (Incident Response)]]   | Elaboration of stop decisions and announcements by priority                                               | Created |
| Policy    | [[specdojo:opd-access-control-sample\|Operations Policy and Design (Permissions and Accounts)]] | Elaboration of granting and revocation and of the account audit                                           | Created |
| Procedure | [[specdojo:opr-index-sample\|Operations Procedure (Overall Structure)]]                         | Entry point to the procedures for the daily closing, the monthly inspection, and the check of restoration | Created |
| Procedure | [[specdojo:opr-incident-sample\|Operations Procedure (Incident Response)]]                      | Procedures for switching to paper shop copies and copying them back                                       | Created |

The policies for backup, periodic operations, and inquiries are complete in this document, and have no separate documents.
