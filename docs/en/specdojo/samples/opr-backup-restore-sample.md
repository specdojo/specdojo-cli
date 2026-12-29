---
specdojo:
  id: specdojo:opr-backup-restore-sample
  type: operations
  status: draft
  rulebook: specdojo:opr-rulebook
  based_on:
    - specdojo:opd-index-sample
    - specdojo:opr-index-sample
  supersedes: []
  translated_from:
    locale: ja
    source_hash: ea560151ebeb783720a2d345cd6eeec57178b171029f2e52de269dceb1aa98a1
    date: "2026-12-23"
---

# Kinuya Candy Shop Sales Management System: Operations Procedure (Backup Check and Restore)

## 1. Overview (backup-restore)

This document, `opr-backup-restore`, defines the procedures for checking the nightly backup of the Kinuya Candy Shop sales management system, restoring it when records are lost, and checking in a monthly drill that it can be restored. This document is a difference from and an elaboration of the [[specdojo:opr-index-sample|Operations Procedure (Overall Structure)]] (`opr-index`), and follows `opr-index` for the common conventions on evidence, priority, and escalation. Its purpose is to recover the records of sales, inventory, and sales on credit up to the previous day's closing time even if something goes wrong with the tablet or the authoritative source of the records, so that the records of business days are not interrupted. If the outstanding credit balances are lost, credit settlement with regular customers becomes impossible, so every drill checks that the records of sales on credit can also be restored. The procedures are carried out by the shopkeeper on duty, development (`DEV`: Developer), and operations / release management (`OPS`: Operations / Release Manager), and the person responsible for the project (`PO`: Project Owner) decides how to handle the results of restorations and drills.

The following table shows which procedures of this document are affected by the values that are unresolved in the operations policy, and how they are assessed until they are decided. When a value is decided, replace the table of assessment criteria for the drill and the table of evidence.

| Unresolved matter                                                          | Handling in the procedures until decided                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Affected section                              |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| _UNDECIDED_: Recovery time objective (RTO)                                 | For an incident in production, follow `nfr-avl-002` in the [[specdojo:nfr-availability-sample\|Availability Requirements]]: measure from the earlier of the monitoring notification and the shopkeeper on duty noticing it to the time at which records could be made in step 7 of the restoration, and it is a pass if this is by opening on the next business day. For a drill, measure only the time required for the restoration and the reconciliation, and it is a pass if this fits between closing time (18:00) and the pre-opening inspection of the next day (9:45) | Backup check and restore procedures           |
| _UNDECIDED_: Recovery point objective (RPO)                                | It is a pass if the records up to the daily closing of the previous day (on the day after a closed day, the most recent business day; the same applies below) are restored. _ASSUMPTION_: The records of the day made before the incident are not restored and are a tolerated loss, and only those written on paper copies from immediately after it was noticed that recording was not possible are copied back                                                                                                                                                             | Backup check and restore procedures           |
| _UNDECIDED_: Retention period of backups and evidence                      | Keep the backup generations and the evidence of this document without deleting them                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Backup check and restore procedures, evidence |
| _UNDECIDED_: Handling of the data restored to the verification environment | _ASSUMPTION_: At the end of the drill, delete the customer data and the data on sales on credit restored to the verification environment                                                                                                                                                                                                                                                                                                                                                                                                                                      | Backup check and restore procedures           |

## 2. Scope of application and premises of the procedures

The following table shows the scope covered by the procedures of this document, and the premises for carrying them out.

| Item                 | Description                                                                                                                                                                                                                                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| In scope             | The nightly backup of the database in the hosting environment, which is the authoritative source of the records (sales, inventory, customers, sales on credit, and daily closing), restoration to production, and the monthly restoration drill                                                                                      |
| Out of scope         | The settings of the tablet itself, the paper inspection notebook and message book in the shop, and the issue management of the project. Switching to paper shop copies and copying them back are covered in the [[specdojo:opr-incident-sample\|Operations Procedure (Incident Response)]] (`opr-incident`)                          |
| Hours                | The check is done in the pre-opening inspection (from 9:45). Restoration to production is done after the shop closes, and also during business hours when the `PO` decides so for a P1 incident. The drill is done on the day of the monthly inspection                                                                              |
| Permissions required | The recording permission of the shopkeeper on duty for the check, the administrator permission of `DEV` for the hosting environment for restorations and drills, the viewing permission of `OPS` for checking the drill results, and the permission of the operations category of `OPS` for reconciling accounts after a restoration |
| Means used           | The backup function and execution log of the hosting environment, the verification environment, and the daily closing screen of the sales management system                                                                                                                                                                          |
| Contacts             | Follow the contacts in the scope of application and premises of the procedures in `opr-index`                                                                                                                                                                                                                                        |

## 3. Daily, weekly, and monthly inspection procedures

The following table shows the inspections related to backups, and the conditions for judging that an inspection is finished. There is no weekly inspection.

| Frequency              | Procedure                                                                                                                                           | Carried out by     | Completion condition                                                                                              | Evidence                                                   |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Daily (before opening) | See whether there is a success display for the backup with a date and time after closing on the previous day                                        | Shopkeeper on duty | There is a success display. If there was none, the alert handling procedures of `opr-index` were started          | Daily inspection record                                    |
| Monthly                | Carry out the drill in the backup check and restore procedures                                                                                      | `DEV`              | Every row in the table of assessment criteria for the drill has a result, and the rows that failed were escalated | Restoration drill record, record of the monthly inspection |
| Monthly                | In the record of the monthly inspection, see whether the success displays of the previous month's daily inspections are there for all business days | `OPS`              | Each day without a success display has the `ticket_id` of an incident record attached                             | Record of the monthly inspection                           |

If the drill could not be done on the day of the monthly inspection, follow the row for a missed monthly inspection in `opr-index`, and do it on the closed day of the following week.

## 4. Incident response procedures

See `opr-index`. Follow the incident response procedures of `opr-index` for the priority, the initial response target, and escalation. If records are lost in a P1 incident and the `PO` decides on a restoration, go to the restoration in the backup check and restore procedures of this document.

## 5. Alert handling procedures

See `opr-index`. The check, the interim response, and the handling of false detections for the notification of the nightly backup (no success record from after closing the previous day at 9:30) are complete in the alert handling procedures of `opr-index`, and this document changes nothing in them.

## 6. Backup check and restore procedures

The nightly backup is taken automatically once a day after the daily closing and the inventory adjustment that follow closing time (the daily inspection of `opr-index`) are finished (_ASSUMPTION_: When the adjustment is finished, the adjusted inventory quantity of each product is kept in the daily closing record. The basis for comparing inventory is this adjusted inventory quantity, not the inventory quantity at the time of closing). A backup of the same date overwrites the same generation. The check, the restoration, and the drill are as follows.

### 6.1. Check

- Condition for carrying it out: The pre-opening inspection of every business day.
- Procedure: On the backup record screen, the shopkeeper on duty looks for a date and time after closing on the previous day and the display “Success”, and writes this in the daily inspection record.
- Completion condition: There is a success display. If there is no display, or a failure is displayed, go to the nightly backup in the alert handling procedures of `opr-index`.

### 6.2. Restoration

Restoration to production is carried out by `DEV` when records are lost or damaged and the `PO` has decided on a restoration.

1. `DEV` writes in the incident record, under its `ticket_id`, the time at which the restoration was decided, the generation to restore (the latest successful backup), and the time at which taking that generation was completed. If the backup date of the generation is older than the previous day, go to “When it is not possible to go back to the closing of the previous day” below before restoring.
2. The shopkeeper on duty stops new recording in the system, and writes all sales from then on on paper shop copies. The copies being written since immediately after it was noticed are continued as they are (`opr-incident`).
3. `DEV` restores the generation to production, and writes the start and end times in the incident record.
4. `DEV` checks that the target date of the latest daily closing record restored is the previous day or later and that the closing is completed, and compares the number of sales up to the closing, the total of the outstanding credit balances, and the adjusted inventory quantity of each product with the values in that daily closing record.
5. `OPS` reconciles the accounts and permission categories that the restoration took back to the point at which the backup was taken, following “Backup check and restore procedures” in the [[specdojo:opr-access-control-sample|Operations Procedure (Permissions and Accounts)]], redoes the granting and revocation that were undone, and writes the time at which the check was finished in the incident record.
6. The shopkeeper on duty copies into the system all paper copies made after the closing of the restored generation, and `DEV` reconciles the number and the amounts copied.
7. The shopkeeper on duty checks that 1 record each can be made of a sale, inventory, and a sale on credit and resumes recording, and `DEV` writes the time in the incident record.

The conditions for resuming recording are that all values in step 4 and step 6 match, and that the check by `OPS` in step 5 is finished. The completion condition is that, in addition to these, the 3 records in step 7 could be made.

When it is not possible to go back to the closing of the previous day (the latest generation is older than the previous day, or any of the target date, the completion of the closing, or the values do not match in step 4), `DEV` tells the `PO` the day of the most recent closing that can be restored and the business days that would be lost. The `PO` decides on one of the following, and it is kept in the incident record. Recording is not resumed until this is decided. In either branch, stop new recording in the system before starting a restoration.

- Go back to an older generation: Treat the records of the lost business days as a tolerated loss, write that generation again in step 1, finish stopping recording in step 2, and then carry out step 3 (the condition on the backup date is not applied). For the target date in step 4, check that it matches the day of the closing told to the `PO`, not that it is the previous day or later, and compare the values (including the adjusted inventory quantities) with the daily closing record of that day. For the lost business days, copy back in step 6 only what is on paper copies. Record the RPO as not met. If step 4 does not match even with the restored generation, return to the decision of the `PO`.
- Do not go back: Continue business with paper shop copies, and `DEV` investigates how to correct the records and reports to the `PO`.

_ASSUMPTION_: Whether to accept the range of lost business days goes beyond the interim response of the RPO, which is up to the closing of the previous day, so the `PO` decides it each time. A generation in which the daily closing was carried over to the next morning, and which has no record of a completed closing, is also treated as a case in which it is not possible to go back to the closing of the previous day.

### 6.3. Drill

On the day of the monthly inspection, `DEV` restores the backup of the previous day to the verification environment, and compares it with production. The drill overwrites the verification environment, so before the drill `OPS` checks that `DEV` is not in the middle of checking an operational change in the verification environment. If such a check is in progress, `OPS` moves the drill to after the check. _ASSUMPTION_: If the daily closing of the previous day was carried over and the generation of the previous day has no record of a completed closing, do not carry out the drill, and follow the case in “Daily, weekly, and monthly inspection procedures” in which the drill could not be done.

The following table shows what is checked in the drill, and what must be met for a pass. The RTO row measures only from the start of the restoration to the end of the reconciliation, and does not measure the time for detection, the decision to restore, the check of permissions, copying, and resumption. Therefore, passing the drill alone does not count as having met `nfr-avl-002`.

| What to check                                        | How to measure                                                                                                                                                               | Pass criterion                                                                                                                                                                               |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sales records are restored                           | Compare the number of sales up to the daily closing of the previous day between the restored data and production                                                             | The numbers match                                                                                                                                                                            |
| Outstanding credit balances are restored             | Compare the total of the outstanding credit balances of each customer between the restored data and production                                                               | The totals match                                                                                                                                                                             |
| Inventory quantities are restored                    | Compare the inventory quantity of each product in the restored data with the adjusted inventory quantity in the daily closing record of the previous day                     | They match for all products                                                                                                                                                                  |
| The range of records lost is within the target (RPO) | See the target date and the completion state of the latest daily closing record restored. Write the time at which taking the generation was completed from the execution log | The target date is the previous day or later, the closing is completed, and the 3 rows above are a pass (until the RPO is decided). A day with 0 sales is assessed under the same conditions |
| The restoration time is within the target (RTO)      | Measure the time from the start of the restoration to the end of the reconciliation of the 4 rows above                                                                      | It is within the 15 hours 45 minutes from closing time to the pre-opening inspection of the next day (until the RTO is decided)                                                              |
| Records can be made with the restored data           | Make 1 record each of a sale, inventory, and a sale on credit in the verification environment                                                                                | All 3 can be recorded                                                                                                                                                                        |

`DEV` writes the results in the restoration drill record, and `OPS` checks the results of all rows in the monthly inspection. After the drill, `DEV` clears away the data restored to the verification environment as in the handling in the table of unresolved matters in the overview.

### 6.4. Decisions and escalation when the drill does not meet the target

The following table shows, for each type of failure in the drill, to whom it is escalated, and who decides what.

| Type of failure                                                                                                                    | First handling                                                                                                                       | Escalation condition                                                      | Decision maker and what is decided                                                                         |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Any of the number of sales, the total of the outstanding credit balances, or the inventory quantity of each product does not match | Register it in the incident record as P2; `DEV` investigates the cause, and the drill is redone on the closed day of the same week   | It does not match even in the redone drill                                | `PO`. Decides whether to also keep paper copies after the shop closes while the backup cannot be relied on |
| The target date of the latest daily closing record restored is before the previous day, or the closing is not completed            | Register it in the incident record as P2, and check the order of the time at which the nightly backup is taken and the daily closing | The result is the same in the drill of the next month                     | `PO`. Decides whether to submit a change request to change the time or frequency of the backup             |
| The time required exceeds the target                                                                                               | Write the excess time and the steps that took time in the restoration drill record                                                   | It is exceeded 2 months in a row                                          | `PO`. Decides on revising the RTO value or the restoration procedure                                       |
| Records cannot be made in the verification environment                                                                             | Register it in the incident record as P2, and `DEV` revises the restoration procedure                                                | Records cannot be made in the drill after the procedure is revised either | `PO`. Decides whether to consider that restoration to production can be done according to the procedure    |

In the monthly inspection of the month in which an escalation condition is met, `OPS` reports to the `PO` with the restoration drill record and the `ticket_id` of the incident record attached. The decision of the `PO` is kept in the record of the monthly inspection, and if a procedure is changed, follow the operational change work of `opr-index`.

## 7. Batch reruns and handling of failures

See `opr-index`. The detection of failures of the nightly backup, the rerun limit (2 times for the same backup date), and the prevention of duplication are defined in the batch reruns and handling of failures of `opr-index`. If the check in this document finds a failure, go to that procedure.

## 8. Operational change work

See `opr-index`. When the RTO, the RPO, or the retention period is decided and the backup frequency or the storage settings are changed, follow the operational change work of `opr-index`. Treat the change type as “Update of the app version” in the [[specdojo:opr-change-sample|Operations Procedure (Operational Changes)]], and add the success display of the first nightly backup after the change to the completion conditions.

## 9. Procedures for granting and revoking accounts

Out of scope of this document. There is no dedicated account for backup and restoration, and they are done with the administrator account of `DEV` for the hosting environment, so this document adds no granting or revocation. Redoing the permissions taken back by a restoration is done in step 5 of the restoration.

## 10. First-response procedures for inquiries

See `opr-index`. An inquiry that may involve a restoration, such as “yesterday's records have disappeared”, is treated as one that amounts to an incident in the first-response procedures for inquiries of `opr-index`.

## 11. Evidence

The following table shows where the evidence of the procedures of this document is kept, and by which identifiers it is reconciled.

| Evidence type            | Stored in                                 | Retention period                                     | Viewing permissions       | Minimum identifiers to keep                                                                                                                                                                                                                                            |
| ------------------------ | ----------------------------------------- | ---------------------------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Daily inspection record  | Inspection notebook in the shop (paper)   | _UNDECIDED_                                          | Shopkeeper on duty, `OPS` | Inspection date, role that did the inspection, and date and time of the success display                                                                                                                                                                                |
| Execution log            | Backup records of the hosting environment | _UNDECIDED_: Same as the retention period of backups | `OPS`, `DEV`              | `run_id`, date and time of execution, time at which the backup was completed, and date of the generation                                                                                                                                                               |
| Incident record          | Issue management of the project           | _UNDECIDED_                                          | `OPS`, `DEV`, `PO`        | `ticket_id`, time the incident occurred, times of the monitoring notification and of noticing it, generation restored, start and end times, result of the reconciliation, time at which the check of permissions was finished, and time at which recording was resumed |
| Restoration drill record | Issue management of the project           | _UNDECIDED_                                          | `OPS`, `DEV`, `PO`        | The same `ticket_id` as the record of the monthly inspection, date of the drill, time required, and result of each row of the assessment criteria                                                                                                                      |

Attach the `run_id` of the generation restored to the restoration drill record, so that which backup was restored can be reconciled with the execution log. Follow the table of unresolved matters in the overview for the handling of the unresolved retention periods.

For the simulation when the procedures of this document are newly written or revised, follow the evidence of `opr-index`. `DEV` also simulates once each, in the verification environment, steps 2 and 5 to 7 of the restoration, which the monthly drill does not go through, and the branch that returns to the decision of the `PO` when it is not possible to go back to the closing of the previous day. Keep the result in the record of the monthly inspection, with the check date, the check environment, the `run_id` of the generation restored, and pass or fail.

## 12. Links to related documents

The following table shows the decision criteria for the procedures of this document, and the procedures to which this document refers.

| Type        | Document ID                                                                             | Purpose                                                                                      | Notes   |
| ----------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------- |
| Policy      | [[specdojo:opd-index-sample\|Operations Policy and Design (Overall Structure)]]         | Check the policy on RTO/RPO, the retention period, and the check of restoration              | Created |
| Procedure   | [[specdojo:opr-index-sample\|Operations Procedure (Overall Structure)]]                 | Refer to the common conventions on evidence, priority, escalation, and change work           | Created |
| Procedure   | [[specdojo:opr-incident-sample\|Operations Procedure (Incident Response)]]              | Switch to paper shop copies during the restoration, and copy them back after the restoration | Created |
| Requirement | [[specdojo:nfr-availability-sample\|Availability Requirements]]                         | Check the start and end points of the RTO and RPO and their provisional assessment           | Created |
| Procedure   | [[specdojo:opr-access-control-sample\|Operations Procedure (Permissions and Accounts)]] | Redo the permissions taken back by the restoration                                           | Created |
| Plan        | (None)                                                                                  | The procedures in this document do not refer to migration or switchover plans                | -       |
