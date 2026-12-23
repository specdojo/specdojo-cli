---
specdojo:
  id: specdojo:opr-batch-sample
  type: operations
  status: draft
  rulebook: specdojo:opr-rulebook
  based_on:
    - specdojo:opd-index-sample
    - specdojo:opr-index-sample
  supersedes: []
  translated_from:
    locale: ja
    source_hash: bb1146a3da92793776d251bb639f1ee541f062b01acb3dac5e25f977f8e939f1
    date: "2026-12-23"
---

# Kinuya Candy Shop Sales Management System: Operations Procedure (Batch Re-Execution)

## 1. Overview

As a difference from the [[specdojo:opr-index-sample|Operations Procedure (Overall Structure)]] (`opr-index`), this document defines the detection, the re-execution, and the handling on reaching the limit when the nightly backup, which is a periodic batch, failed or did not run. Its purpose is to take the backup again within the day, and to keep a state in which it is possible to go back to the previous day's closing time when a restoration is needed. Follow `opr-index` for the common conventions on evidence, priority, and approval, and the [[specdojo:opd-index-sample|Operations Policy and Design (Overall Structure)]] for the decision criteria.

The following table shows which procedures of this document are affected by the unresolved values, and how they are handled until they are decided. When a value is decided, replace the completion conditions in the applicable section.

| Unresolved matter                                                                                           | Handling in the procedures until decided                                                                                               | Affected section                                      |
| ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| _UNDECIDED_: Recovery time objective (RTO), recovery point objective (RPO), and retention period of backups | It is a pass if the generation of the previous day's closing time has succeeded by closing time on the current day                     | Batch re-execution and handling of failures, evidence |
| _UNDECIDED_: Start time and time required of the nightly backup                                             | Even while it is running, follow “Failure detection”, and decide whether to re-execute after waiting for it to end                     | Batch re-execution and handling of failures           |
| _UNDECIDED_: Means of emergency contact outside business hours                                              | Handle a failure notification at night in the inspection before opening the next morning, and do not re-execute outside business hours | Scope of application and premises of the procedures   |

## 2. Scope of application and premises of the procedures

The following table shows the scope covered by the procedures of this document, and the premises for re-execution.

| Item                 | Description                                                                                                                                                                                                                                                    |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| In scope             | The nightly backup of the database that is the authoritative source of the records (automatically once a day, after the daily closing that follows closing time), and its manual re-execution                                                                  |
| Out of scope         | Redoing the daily closing (the daily inspection of `opr-index`), restoration from a backup (the backup check and restore procedure of `opr-index`), and ordering for purchasing                                                                                |
| Hours                | Manual re-execution is from when the failure is found in the inspection before opening until closing time that day                                                                                                                                             |
| Permissions required | Re-execution is done by development (`DEV`) with the administrator permission for the hosting environment. The shopkeeper on duty uses only viewing of the success display, and operations / release management (`OPS`) uses only viewing of the execution log |
| Means used           | The backup records and execution log of the hosting environment, the change history of the database, the command for taking a backup, the incident record in the issue management of the project, and the inspection notebook in the shop                      |
| Contacts             | The shopkeeper on duty contacts `OPS`, and `OPS` contacts `DEV` (to request re-execution) and the person responsible for the project (`PO`; to report reaching the limit, a skip, or P1)                                                                       |

_ASSUMPTION_: Taking a backup only reads the database, and sales, inventory, and sales on credit can still be recorded in the shop while it is being taken. If it turns out that recording stops while a backup is being taken, skip the manual re-execution.

_ASSUMPTION_: The hosting environment keeps the change history of the database at least from the backup date until closing time on the day of the re-execution, and a manual backup can specify a point in the past and extract the state at that point. It is this function that makes it possible to create the generation of the previous day's closing time in a re-execution the next morning, so do not take a backup without specifying the point.

## 3. Daily, weekly, and monthly inspection procedures

For the check of the success display before opening, and for not having a weekly inspection, see `opr-index`. The following table shows the monthly inspections that this document adds, and the conditions for judging that an inspection is finished.

| Frequency | Procedure                                                                                                                                  | Carried out by | Completion condition                                                                                                       | Evidence                         |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------------- | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Monthly   | From the incident records, count the failures, non-executions, re-executions, reached limits, and skips of the nightly backup in the month | `OPS`          | Every day with a failure or a non-execution has the `run_id` and result of a re-execution, or the reason for the skip      | Record of the monthly inspection |
| Monthly   | Check whether there are 2 or more failures with the same cause in the month                                                                | `OPS`          | If there are, an issue for permanent handling was registered and reported to the `PO`. If there are none, this was written | Record of the monthly inspection |

## 4. Incident response procedure

Follow `opr-index` for the conditions of the priorities and the first response targets. The following table shows the conditions that this document adds and where to go next.

| Priority | Applicable conditions in this document                                                                                                                                                                                | Response                                                                                                                  | Decision maker |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------- |
| P1       | Any of the following applies: there is no success record for the backup date after one that reached the limit or was skipped either, data inconsistency is possible, or sales cannot be recorded after a re-execution | `OPS` reports to the `PO`, and switches to the [[specdojo:opr-incident-sample\|Operations Procedure (Incident Response)]] | `PO`           |
| P2       | What “Failure detection” and “Completion conditions” make P2                                                                                                                                                          | Follow the same subsections                                                                                               | `OPS`          |
| P3       | None (a backup failure bears directly on restoring the records, so it is not made P3)                                                                                                                                 | None                                                                                                                      | -              |

Data inconsistency is possible when any of the following applies.

- The daily closing record of the previous day has an unexplained difference between the totals of the sales records and the cash.
- The execution log has a database error during the backup.
- The number of sales of the previous day in production does not match the daily closing record of the previous day. This applies even if the number in the generation matches.

On a day when the daily closing was carried over to the next morning, compare with the record of the closing done before opening. If the closing cannot be done, follow the incident response procedure of `opr-index` and make it P1.

## 5. Alert handling procedure

Follow `opr-index` for the conditions of the nightly backup notification and the flow of handling. The following table shows where to go next in this document.

| Stage                | Procedure                                                                                                                                                                               | Completion condition                                                                                            | Evidence        |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | --------------- |
| Check                | `OPS` looks at the state of the backup of the same backup date in the execution log                                                                                                     | It was determined to be one of the states in “Failure detection”, or a success (delay in the display)           | Incident record |
| Provisional handling | If it is not a success, follow “Failure detection”                                                                                                                                      | The request to `DEV` or the switch to P1 was finished                                                           | Incident record |
| Permanent handling   | `DEV` corrects a cause that re-execution does not fix in “Operational change work”                                                                                                      | The completion conditions of that section were met                                                              | Change record   |
| False detection      | `OPS` writes “false detection” and the cause and ends it. Follow the [[specdojo:opr-monitoring-sample\|Operations Procedure (Alert Handling)]] for threshold adjustment and suppression | There is a success record, and the backup date of the generation matches the `closing_date` of the previous day | Incident record |

## 6. Backup check and restore procedure

See `opr-index`. A generation taken again by re-execution is also subject to the monthly restoration drill in the same way as a normal generation, and this document adds no procedures.

## 7. Batch re-execution and handling of failures

### 7.1. Failure detection

If there is no success record from after closing the previous day before opening, make it P2 even if a backup is still running, and proceed to re-execution while continuing to record in the shop. If the shopkeeper on duty notices this in the inspection before opening, the shopkeeper writes it in the daily inspection record and contacts `OPS`; on receiving this contact or the notification, `OPS` looks at the execution log.

`OPS` opens an incident record, writes which of the following states applies, passes the `ticket_id` to `DEV`, and requests re-execution. If the previous backup date ended with the limit reached or a skip, make it P1 without making the request.

- Failed: There is a `run_id` of the automatic backup, and the result is a failure. Count the automatic backup as 1.
- Not executed: There is no `run_id` of the automatic backup at all, and no backup is running. Count the automatic backup as 0.
- Running: The result of the automatic backup has not come out yet. Count it when it ends.

### 7.2. Checking the premises of re-execution

`DEV` checks everything in the following table, and proceeds to the re-execution operation if it is a pass.

| What to check                                                 | Pass criterion                                                                                                                                                                                                 | If it is not a pass                                                                                                                                                                         |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No execution for the same backup date is running              | It is failed or not executed                                                                                                                                                                                   | If it is running, wait until closing time that day. If it succeeds, end it as a false detection; if it fails, check this table from the beginning. If it does not end by closing time, skip |
| Manual backups have not reached the limit                     | There are 0 `run_id`s of manual backups for the same backup date                                                                                                                                               | Treat it as the limit reached                                                                                                                                                               |
| There is no cause that prevents a manual backup               | If it failed, the error is a communication disconnection or a temporary lack of response. If it was not executed, the hosting environment responds, and there is nothing wrong with capacity or authentication | Skip, and correct the cause in “Operational change work”                                                                                                                                    |
| The state at the previous day's closing time can be extracted | The change history of the database can be traced back to the point to extract (0:00 on the day after the backup date)                                                                                          | Skip                                                                                                                                                                                        |
| Data inconsistency is not possible                            | Reconcile the number of sales of the previous day in production with the daily closing record; none of the conditions listed in “Incident response procedure” applies                                          | Make it P1 without re-executing                                                                                                                                                             |

If it was not executed, `DEV` investigates why the automatic backup did not run (such as an error in the start settings or a stop of the environment), and corrects it in “Operational change work” by the next automatic backup.

### 7.3. Re-execution operation

1. Decide the inputs. The target is the sales management database, and the backup date is the `closing_date` of the previous day's daily closing. The backup date is the name of the generation, and does not represent the point to extract. The point to extract, `<as_of>`, is 0:00 on the day after the backup date; it includes the daily closing and the inventory adjustment after closing time, and does not include the sales of the current day.
2. Execute the backup command once (for example, `backup run --target sales-db --date <closing_date> --as-of <as_of>`. For the 11/24 backup, the backup date is 11/24, and the point to extract is 0:00 on 11/25). _ASSUMPTION_: The hosting environment has a manual backup command in this form. The procedure manual of the environment is authoritative for the actual arguments.
3. Write the `run_id` output, the point extracted, and the start and end times in the incident record.
4. `DEV` has the shopkeeper on duty check that 1 sale can be recorded after the backup ends.

### 7.4. Completion conditions

When all of the following conditions are met, `OPS` completes the incident record.

- In the execution log, the result of the `run_id` of the re-execution is a success.
- In the backup records, there is exactly one generation whose backup date is the `closing_date` of the previous day.
- The generation has the completed daily closing record of the previous day and the adjusted inventory quantities.
- The number of sales of the previous day matches between the generation, production, and the daily closing record, and the generation does not include the sales of the current day. Sales copied from paper copies after the point extracted are excluded from the number compared with the generation.
- After the re-execution, the shopkeeper on duty was able to record 1 sale.

The following table shows the priority and where to go next for each condition that is not met. Do not take the backup again in any of the rows, and if more than one row applies, follow the higher priority.

| Condition not met                                                                                                                                                                                 | Priority | Owner and where to go next                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The result of the re-execution is a failure                                                                                                                                                       | P2       | `OPS` treats it as the limit reached                                                                                                                                                              |
| There is no generation, there are 2 or more, the backup date is different, the sales of the current day are included, or only the number of sales in the generation does not match                | P2       | `DEV` writes “not to be used for restoration” for that generation in the incident record and investigates the cause, and `OPS` treats it as the limit reached                                     |
| The generation does not have the completed closing record of the previous day or the adjusted inventory quantities (such as on a day when the daily closing was carried over to the next morning) | P2       | `DEV` writes “cannot go back to the closing of the previous day” for that generation in the incident record, and `OPS` treats it as the limit reached                                             |
| The number of sales of the previous day in production does not match the daily closing record                                                                                                     | P1       | If the number in the generation does not match either, `DEV` writes “not to be used for restoration” in the incident record, and `OPS` reports to the `PO` that data inconsistency is possible    |
| The shopkeeper on duty cannot record 1 sale                                                                                                                                                       | P1       | The shopkeeper on duty writes on paper shop copies from immediately after noticing it and contacts `OPS`, and `OPS` reports to the `PO`. `DEV` investigates whether it is an effect of the backup |

### 7.5. Re-execution limit and when it is reached

Follow `opr-index` for the maximum number of times. Even if the automatic backup was not executed, manual backups are limited to 1, and the limit is reached when 1 manual backup has been taken. For the backup date to wait for and the point at which it is raised to P1, follow the example with dates in “Batch re-execution and handling of failures” of `opr-index`.

- Limit reached: The state in which there is no generation that meets the completion conditions even after 1 manual backup. Keep it as P2, and wait for the automatic backup of the next backup date. `OPS` reports to the `PO`, and completes the incident record after confirming the success record of the next backup date.
- Skip: Giving up the backup of that backup date without taking a manual backup. Write 0 manual backups and the reason for the skip in the incident record, and after that handle it in the same way as the limit reached.
- When a restoration becomes necessary while waiting: Do not choose a generation for which “not to be used for restoration” was written. For the decision on whether to accept the loss and go back, and for what to copy back, follow “When it is not possible to go back to the closing of the previous day” in “Restoration” of the [[specdojo:opr-backup-restore-sample|Operations Procedure (Backup Check and Restore)]].

### 7.6. Prevention of duplication

For why the number of generations does not increase, see `opr-index`. Taking a backup only reads the database and does not rewrite the records of sales, inventory, and sales on credit, so re-execution does not cause duplicate records.

## 8. Operational change work

See `opr-index`. The completion condition for correcting a cause that re-execution does not fix (such as insufficient capacity, expired authentication, or an error in the backup settings) is that there is a success display in the inspection before opening the next morning.

## 9. Account granting and revocation procedure

See `opr-index`. Re-execution uses the administrator account of `DEV` for the hosting environment, and there is no dedicated account for batches.

## 10. First-line inquiry handling procedure

See `opr-index`. An inquiry from the shopkeeper on duty that says “the success display is not shown” is handled as “Failure detection”.

## 11. Evidence

The following table shows where the evidence of the procedures of this document is kept, and by which identifiers it is reconciled. The storage location and the viewing permissions are aligned with the evidence of `opr-index`.

| Evidence type                    | Stored in                                 | Retention period                                     | Viewing permissions       | Minimum identifiers to keep                                                                                                                                                      |
| -------------------------------- | ----------------------------------------- | ---------------------------------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Execution log                    | Backup records of the hosting environment | _UNDECIDED_: Same as the retention period of backups | `OPS`, `DEV`              | `run_id`, whether automatic or manual, backup date (`closing_date`), and result                                                                                                  |
| Incident record                  | Issue management of the project           | _UNDECIDED_                                          | `OPS`, `DEV`, `PO`        | `ticket_id`, priority, whether failed or not executed, `run_id` of the re-execution and the point extracted, number of automatic and of manual executions, and reason for a skip |
| Daily inspection record          | Inspection notebook in the shop (paper)   | _UNDECIDED_                                          | Shopkeeper on duty, `OPS` | Inspection date, and whether there was a success display                                                                                                                         |
| Record of the monthly inspection | Issue management of the project           | _UNDECIDED_                                          | `OPS`, `PO`               | `ticket_id`, target month, and numbers of failures, non-executions, re-executions, reached limits, and skips                                                                     |

When this document is newly written or revised, simulate the following situations once each in the verification environment, and keep the check date, the check environment, the `run_id` of the simulation, and pass or fail in the record of the monthly inspection.

- Re-execution of a failed backup and reaching the limit: 1 sale can be recorded while the backup is being taken.
- Re-execution from a state in which the automatic backup was not executed: It is not judged as the limit reached, and 1 manual backup can be taken.
- Re-execution after 1 sale is recorded later than the point to extract: The sale is not included in the generation, and the number matches the number at the point to extract.
- When the re-execution succeeded but only the number in the generation, only the number in production, or the closing record in the generation does not meet the conditions: The priority and where to go next can be determined as in the table in “Completion conditions”.

## 12. Links to related documents

The following table shows the decision criteria of this document, and the procedures that come before and after it.

| Type      | Document ID                                                                             | Purpose                                                                                         | Notes   |
| --------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------- |
| Policy    | [[specdojo:opd-index-sample\|Operations Policy and Design (Overall Structure)]]         | Check the handling on failure of the nightly backup, and the RTO and RPO                        | Created |
| Policy    | [[specdojo:opd-monitoring-sample\|Operations Policy and Design (Monitoring)]]           | Check the threshold and the notification destination of the nightly backup notification         | Created |
| Procedure | [[specdojo:opr-index-sample\|Operations Procedure (Overall Structure)]]                 | Refer to the common procedures for priority, evidence, operational change work, and restoration | Created |
| Procedure | [[specdojo:opr-monitoring-sample\|Operations Procedure (Alert Handling)]]               | Check the nightly backup notification, and hand it off to the re-execution in this document     | Created |
| Procedure | [[specdojo:opr-incident-sample\|Operations Procedure (Incident Response)]]              | Switch to paper shop copies in a P1 incident, and copy them back after recovery                 | Created |
| Procedure | [[specdojo:opr-backup-restore-sample\|Operations Procedure (Backup Check and Restore)]] | Check the restoration drill for generations taken again, and the restoration procedure for P1   | Created |
| Plan      | (None)                                                                                  | Migration and switchover plans are not covered in the initial release                           | -       |
