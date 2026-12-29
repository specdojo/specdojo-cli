---
specdojo:
  id: specdojo:opr-change-sample
  type: operations
  status: draft
  rulebook: specdojo:opr-rulebook
  based_on:
    - specdojo:opd-index-sample
    - specdojo:opr-index-sample
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 0ad391c03e83a5bc615286eaaffa2bc218e491d7058b9a7c74f510b9a8b6a4b6
    date: "2026-12-25"
---

# Kinuya Candy Shop Sales Management System: Operations Procedure (Operational Changes)

## 1. Overview (change)

This document is `opr-change`, which elaborates the operational change work of the [[specdojo:opr-index-sample|Operations Procedure (Overall Structure)]] (`opr-index`), and follows `opr-index` for the conventions on evidence, priority, and approval. It covers updates of the app version, bulk changes of the product master and prices, and display corrections in the Kinuya Candy Shop sales management system. With the procedures of this document, these changes can be applied without stopping the recording of sales, inventory, and sales on credit on the next business day, and can be reverted before opening if there is a problem. For the approvers of changes and the criteria for reverting, follow change management in the [[specdojo:opd-index-sample|Operations Policy and Design (Overall Structure)]]; this document describes only the procedures.

The following table shows which procedures of this document are affected by the unresolved values of operational changes, and how they are handled until they are decided. When a value is decided, replace the conditions for carrying out the work and the completion conditions in the applicable section.

| Unresolved matter                                                    | Handling in the procedures until decided                                                                    | Affected section                                    |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| _UNDECIDED_: Freeze period for changes (handling of the busy season) | Have no freeze period, and allow changes as long as the shop has closed                                     | Scope of application and premises of the procedures |
| _UNDECIDED_: Target time for completing a rollback                   | It is a pass if the change can be reverted by the check before opening on the next business day (from 9:45) | Operational change work                             |
| _UNDECIDED_: Retention period of change records                      | Do not delete change records                                                                                | Evidence                                            |

## 2. Scope of application and premises of the procedures

The following table shows the changes covered by the procedures of this document, and the premises for carrying them out.

| Item                 | Description                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| In scope             | Updates of the app version in production, bulk changes of the product master and prices, display corrections that do not affect records, and emergency changes needed for the recovery from a P1 incident                                                                                                                                                                                                                                             |
| Out of scope         | Changes of permissions and accounts (covered in the [[specdojo:opr-access-control-sample\|Operations Procedure (Permissions and Accounts)]]), and correcting prices one product at a time in the shop                                                                                                                                                                                                                                                 |
| Hours                | Apply after the shop closes (18:00 or later), and finish completing or reverting by the check before opening on the next business day (from 9:45)                                                                                                                                                                                                                                                                                                     |
| Freeze period        | Follow the table of unresolved matters in the overview                                                                                                                                                                                                                                                                                                                                                                                                |
| Permissions required | `DEV` applies and reverts changes with the administrator permission for the hosting environment, which is separate from the maintenance category of the sales management system. The maintenance category cannot change records in production, so the check that makes records in production after application and the price comparison before opening are done by the shopkeeper on duty with the shopkeeping category. Shared accounts are not used |
| Means used           | The production hosting environment, the verification environment, the issue management of the project (change records), and the notices and operation notes in the shop                                                                                                                                                                                                                                                                               |
| Contacts             | For an abnormality during application, from `DEV` to `OPS`; if `OPS` does not respond within 15 minutes, the `PO`                                                                                                                                                                                                                                                                                                                                     |

When a procedure is newly written or revised, simulate an update of the app version and a rollback once each in the verification environment, and check that the items of the change record are kept as in the evidence column of the table of change types, approval, and conditions for carrying them out. Keep the result in the record of the procedure check in the evidence section.

Before acceptance, carry out a rollback drill in the verification environment in the following order.

1. `DEV` applies a version, writes the time the rollback was decided in the change record, and returns to the previous version.
2. The shopkeeper on duty makes 1 record each of a sale, inventory, and a sale on credit, and `DEV` writes the time at which it was confirmed that recording had resumed in the change record.
3. `OPS` judges the time at which it was confirmed that recording had resumed with the criterion of `nfr-mnt-002` in the [[specdojo:nfr-maintainability-sample|maintainability requirements]], and keeps the result in the record of the procedure check.

## 3. Daily, weekly, and monthly inspection procedures

See `opr-index`.

## 4. Incident response procedures

See `opr-index`. The handling of incidents caused by changes is written in the table in the subsection on rollback and escalation.

## 5. Alert handling procedures

See `opr-index`. Apply corrections made in the permanent response of an alert with the procedure in the operational change work of this document.

## 6. Backup check and restore procedures

See `opr-index`. This document writes only the manual backup taken before a version update that changes the form of the data, in the procedure of the operational change work.

## 7. Batch reruns and handling of failures

Change work does not include periodic batches, so this is out of scope of this document.

## 8. Operational change work

### 8.1. Change types, approval, and conditions for carrying them out

The following table shows the approver for each type of change, and the conditions for application, completion, and reverting.

| Change type                                                 | Approver | Conditions for carrying it out                                                                                                                                                                                                                                    | Completion condition                                                                                             | Rollback condition                                                                | Evidence                                           |
| ----------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------- |
| Update of the app version                                   | `PO`     | After the shop closes. For a version that changes how records are operated, a prior announcement was made at closing time on the previous day. For a version that changes the form of the data, the success of the manual backup before application was confirmed | 1 record each of a sale, inventory, and a sale on credit was made in production and could be canceled            | In the check after application, any of the 3 records cannot be made               | Change record (diff, approval, and implementation) |
| Bulk change of the product master or prices                 | `PO`     | After the shop closes. A notice was posted in the shop at closing time on the previous day                                                                                                                                                                        | Before opening the next morning, the shopkeeper on duty compared the prices of 3 products with the change record | In the check before opening, a price that differs from the change record is found | Change record (diff, approval, and implementation) |
| Display correction that does not affect records             | `OPS`    | After the shop closes                                                                                                                                                                                                                                             | 1 record could be made on the corrected screen                                                                   | Records cannot be operated because of a broken display                            | Change record (diff, approval, and implementation) |
| Emergency change needed for the recovery from a P1 incident | `PO`     | Also possible during business hours if the form of the data does not change. The `PO` approves by telephone, and it is written in the record afterward                                                                                                            | The recovery conditions for P1 (the incident response procedures of `opr-index`) were met                        | The P1 state continues or gets worse even after application                       | Change record (diff, approval, and implementation) |

### 8.2. Determining the range of impact

After filing a change, `DEV` goes through “What to check” in the following table from the top, and determines the range of impact and the change type. If even one item is judged to have an impact, do not treat it as a display correction, and ask for the approval of the `PO`.

| What to check                                                                                | Condition for treating it as having an impact                                | What is determined                                                    |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Whether the screens or operations for recording sales, inventory, and sales on credit change | The operating procedure, the position of buttons, or the input fields change | Update of the app version; a prior announcement is needed             |
| Whether the form of the saved records (adding or removing fields) changes                    | Fields of the records are added or removed, or change in meaning             | A manual backup before application is needed                          |
| Whether the calculation of the amounts or counts of the daily closing changes                | How the totals or differences of the closing are calculated changes          | Add the comparison of the daily closing to the check the next morning |
| Whether product prices or names come to differ from the price tags in the shop               | The price or name of even 1 product changes                                  | Bulk change of the product master or prices                           |

### 8.3. Application procedure

1. Filing: `DEV` files a change record, and writes the request date of the change, its purpose, the diff, the determination of the range of impact, and how to revert it.
2. Verification: `DEV` applies the change to the verification environment, checks that 1 record each can be made of a sale, inventory, and a sale on credit and that the change can be undone in the way written for reverting it, and writes the result in the change record.
3. Approval: The approver in the table of change types looks at the diff, the determination, and the result of the verification in the change record, decides whether the change may be applied, and writes this in the change record with the date.
4. Prior announcement: Post a notice in the shop at closing time on the previous day. For a version that changes operations, post the updated operation notes of the shop; for a bulk change of prices, post the list of price tags to replace.
5. Application: `DEV` applies the change after the shop closes, and writes the start and end times and the version in the change record. For a version that changes the form of the data, finish the manual backup below before application.
6. Check: Immediately after application, the shopkeeper on duty does in production the operations in the completion conditions of the table of change types, and `DEV` checks the result and writes it in the change record. Only for a bulk change of prices, the shopkeeper on duty does the comparison before opening the next morning.
7. Completion: If the completion conditions are met, `DEV` completes the change record. If they are not met, go to the rollback.

For a version that changes the form of the data, `DEV` takes a manual backup before application, in the following order. Backups with the same acquisition date overwrite the same generation ([[specdojo:opr-backup-restore-sample|Operations Procedure (Backup Check and Restore)]]), so take the manual backup after the nightly backup of the day. If it is taken earlier, the nightly backup after application erases the state before application.

1. Confirm in the execution log that the nightly backup of the day succeeded.
2. Take one manual backup with the day as the acquisition date. Confirm its success in the execution log, and write the `run_id` and the time the backup was completed in the change record.
3. Apply the change after confirming that both of the above succeeded and that the `run_id` in the change record matches the execution log.

If either backup failed or was not run, do not apply the change on that day, and start over from step 1 after the shop closes on another business day. For a failure of the nightly backup, follow the batch rerun and failure handling in `opr-index`.

_ASSUMPTION_: Even for an emergency change needed for the recovery from a P1 incident, if the form of the data changes, do not skip this order, and apply the change after the shop closes. This is because, if it is applied during business hours, the generation before application is overwritten by the nightly backup of the day.

### 8.4. Rollback and escalation

If a rollback condition is met, `DEV` writes the time the rollback was decided in the change record, and returns to the previous version or to the prices before the change before investigating the cause. After reverting, do the same operations as in “Check” of the application procedure with the same division of work. If records can be made as before the change, the reverting is complete, and `DEV` writes the time at which it was confirmed that recording had resumed and the reason for reverting in the change record. If a version that changes the form of the data cannot be reverted, check the generation with the `run_id` in the change record, and restore from the manual backup taken before application.

The following table shows, for each thing that can happen while reverting, where to report it and by when.

| What happened                                                                       | Report to        | Deadline                        | Handling afterward                                                                                |
| ----------------------------------------------------------------------------------- | ---------------- | ------------------------------- | ------------------------------------------------------------------------------------------------- |
| Reverting was completed                                                             | `OPS`            | Before opening the next morning | Redo the change with the cause corrected, starting from filing                                    |
| Reverting is not finished at the time of the check before opening                   | `OPS`, then `PO` | Within 15 minutes of noticing   | Go to the incident response procedures of `opr-index` as P1                                       |
| Any of sales, inventory, or sales on credit cannot be recorded even after reverting | `OPS`, then `PO` | Within 15 minutes of noticing   | Go to the incident response procedures as P1, and write the course of events in the change record |

In the monthly inspection of `opr-index`, `OPS` aggregates from the change records the number of changes in the month and the number of rollbacks with their reasons, and reports them to the `PO`.

## 9. Procedures for granting and revoking accounts

Changes of permissions and accounts are handled with the procedures in the [[specdojo:opr-access-control-sample|Operations Procedure (Permissions and Accounts)]], so this is out of scope of this document.

## 10. First-response procedures for inquiries

See `opr-index`. For questions about operation that increase after a version update, `OPS` adds to the operation notes in the shop with the procedure of `opr-index`.

## 11. Evidence

The following table shows where the evidence of each stage of a change is kept, and by which identifiers it is reconciled.

| Evidence type                 | Stored in                                 | Retention period                           | Viewing permissions | Minimum identifiers to keep                                                |
| ----------------------------- | ----------------------------------------- | ------------------------------------------ | ------------------- | -------------------------------------------------------------------------- |
| Change record                 | Issue management of the project           | See the unresolved matters in the overview | `OPS`, `DEV`, `PO`  | `ticket_id`, request date of the change, change type, and version to apply |
| Diff                          | Repository of the project                 | See the unresolved matters in the overview | `OPS`, `DEV`, `PO`  | Identifier of the change in which the `ticket_id` is written               |
| Record of approval            | Approval field of the change record       | Same as the change record                  | `OPS`, `DEV`, `PO`  | `ticket_id`, role that approved, and approval date                         |
| Implementation log            | Implementation field of the change record | Same as the change record                  | `OPS`, `DEV`, `PO`  | `ticket_id`, start and end times, and result of the check                  |
| Manual backup                 | Backup records of the hosting environment | See `opr-index`                            | `OPS`, `DEV`        | `run_id`, `ticket_id`                                                      |
| Record of the procedure check | Record of the monthly inspection          | See `opr-index`                            | `OPS`, `PO`         | `ticket_id`, check date, check environment, and pass or fail               |

For a change that was reverted, `DEV` keeps the time the rollback was decided, the time at which it was confirmed that recording had resumed, and the reason in the implementation log with the same `ticket_id` as when it was applied.

## 12. Links to related documents

The following table shows the decision criteria for the procedures of this document, and the documents that share the procedures with this document.

| Type      | Document ID                                                                             | Purpose                                                                        | Notes   |
| --------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------- |
| Policy    | [[specdojo:opd-index-sample\|Operations Policy and Design (Overall Structure)]]         | Check the approver and the conditions for reverting for each type of change    | Created |
| Procedure | [[specdojo:opr-index-sample\|Operations Procedure (Overall Structure)]]                 | Check the common procedures for evidence, priority, and the monthly inspection | Created |
| Procedure | [[specdojo:opr-access-control-sample\|Operations Procedure (Permissions and Accounts)]] | Change permissions and accounts                                                | Created |
| Procedure | [[specdojo:opr-incident-sample\|Operations Procedure (Incident Response)]]              | Carry out the switching and recovery procedures when reverting leads to P1     | Created |
| Procedure | [[specdojo:opr-backup-restore-sample\|Operations Procedure (Backup Check and Restore)]] | Check how generations of manual backups are handled, and the restore procedure | Created |
| Plan      | (None)                                                                                  | The procedures in this document do not refer to migration or switchover plans  | -       |

If the approvers or the conditions for reverting in change management of the operations policy change, revise the table of change types, approval, and conditions for carrying them out in this document at the same time.
